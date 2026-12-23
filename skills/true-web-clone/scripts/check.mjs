import { readFile, writeFile } from 'node:fs/promises';
import { join } from 'node:path';
import pixelmatch from 'pixelmatch';
import { PNG } from 'pngjs';
import { checkControl, chooseSteps, inspectView, settle } from './discover.mjs';
import { incidental } from './serve.mjs';

const views = {
  desktop: { width: 1440, height: 900 },
  mobile: { width: 390, height: 844 }
};

// A finishing request may start a new batch on the next event loop tick.
// A snapshot of pending promises misses that batch and closes the context too soon.
async function drain(pending, timeout) {
  const end = Date.now() + timeout;
  let quietSince = Date.now();
  while (Date.now() < end) {
    if (pending.size) quietSince = Date.now();
    else if (Date.now() - quietSince >= 400) return true;
    await new Promise(resolve => setTimeout(resolve, 80));
  }
  return !pending.size;
}

// Detect nearly flat intro frames even when the DOM behind a canvas is already full.
async function sparseScene(page) {
  if (!await page.locator('canvas,video').count()) return false;
  const { data } = PNG.sync.read(await page.screenshot({ timeout: 12000 }));
  const counts = new Map();
  for (let i = 0; i < data.length; i += 68) {
    const key = data.readUInt32LE(i);
    const count = (counts.get(key) || 0) + 1;
    if (count > 0.92 * Math.ceil(data.length / 68)) return true;
    counts.set(key, count);
  }
  return false;
}

async function compare(first, second, file) {
  const a = PNG.sync.read(first);
  const b = PNG.sync.read(second);
  const { width, height } = a;
  const diff = file && new PNG({ width, height });
  const count = pixelmatch(a.data, b.data, diff?.data, width, height, { threshold: 0.1 });
  if (file) await writeFile(file, PNG.sync.write(diff));
  return count / (width * height);
}

async function measure(page, dir, name, motion) {
  const metrics = await page.evaluate(() => ({
    title: document.title,
    y: Math.round(scrollY),
    height: document.scrollingElement.scrollHeight,
    text: document.body.innerText.trim().length,
    images: [...document.images].filter(i => i.naturalWidth > 0).length,
    fonts: [...document.fonts].filter(f => f.status === 'loaded').length,
    playable: [...document.querySelectorAll('video')].filter(v => v.readyState >= 2 && !v.error).length,
    canvas: [...document.querySelectorAll('canvas')].map(c => [c.width, c.height]),
    libraries: ['gsap', 'ScrollTrigger', 'Swiper', 'lottie', 'lenis', 'THREE', 'rive'].filter(k => window[k])
  }));
  const screen = 'evidence/' + name + '.png';
  const shot = await page.screenshot({ path: join(dir, screen), timeout: 30000 });
  if (name.endsWith('-0')) {
    const { data } = PNG.sync.read(shot);
    metrics.solid = !data.some((channel, i) => channel !== data[i % 4]);
  }
  if (motion) {
    await page.waitForTimeout(450);
    metrics.motionRatio = await compare(shot, await page.screenshot({ path: join(dir, 'evidence/' + name + '-next.png') }));
  }
  return { ...metrics, screen };
}

async function exercise(page, step, discovered) {
  const options = discovered ? { timeout: 3500 } : {};
  if (step.click) await page.locator(step.click).first().click(options);
  else if (step.hover) await page.locator(step.hover).first().hover(options);
  else if (step.scroll !== undefined) await page.evaluate(y => window.scrollTo(0, y), step.scroll);
  if (step.expect) await page.locator(step.expect).first().waitFor({ state: 'visible' });
  if (step.minY) await page.waitForFunction(y => scrollY >= y, step.minY);
  await page.waitForTimeout(step.waitMs ?? 600);
  if (discovered && (step.click || step.hover)) return checkControl(page, step);
}

export async function observe(browser, dir, plan, url, capture, sourceSkips = [], inspectInitial) {
  const mode = capture ? 'source' : 'local';
  const result = { states: {}, errors: [], warnings: [], failed: [], gaps: [], views: {}, missing: [], excluded: [] };
  // CSP can reject a tracker before Playwright dispatches a route. Preserve the
  // exclusion only when the source capture deliberately blocked that service too.
  const excluded = target => incidental(target) && sourceSkips.includes('incidental ' + target.origin);
  for (const [view, viewport] of Object.entries(views)) {
    const context = await browser.newContext({
      viewport, isMobile: view === 'mobile', hasTouch: view === 'mobile',
      serviceWorkers: 'block', acceptDownloads: false
    });
    const page = await context.newPage();
    page.setDefaultTimeout(plan.timeoutMs);
    const seen = new Set();
    const pending = new Set();
    let closing = false;
    const cancelledMedia = new Set();
    try {
      await context.routeWebSocket('**/*', ws => ws.close());
      await context.route('**/*', async route => {
        if (capture) {
          if (closing) return route.abort().catch(() => {});
          const task = capture.handle(route, seen);
          pending.add(task);
          try { await task; } finally { pending.delete(task); }
          return;
        }
        const request = route.request();
        const target = new URL(request.url());
        if (target.origin === new URL(url).origin && request.method() === 'GET') return route.continue();
        if (request.method() === 'GET' && !excluded(target)) result.failed.push(view + ' blocked ' + target.origin);
        await route.abort();
      });
      page.on('pageerror', e => result.errors.push(view + ' ' + e.message.slice(0, 240)));
      page.on('console', msg => {
        if (['warning', 'error'].includes(msg.type()) && result.warnings.length < 50) {
          result.warnings.push(view + ' ' + msg.type() + ' ' + msg.text().slice(0, 220));
        }
      });
      if (!capture) {
        page.on('response', res => {
          const { pathname, search } = new URL(res.url());
          if (res.status() === 404 && res.request().method() === 'GET' && !search) result.missing.push(pathname);
          if (res.ok()) seen.add(pathname + search);
          else result.failed.push(view + ' ' + res.status() + ' ' + pathname);
        });
        page.on('requestfailed', req => {
          const target = new URL(req.url());
          if (excluded(target)) {
            result.excluded.push(view + ' ' + target.origin + target.pathname);
            return;
          }
          if (req.resourceType() === 'media' && req.failure()?.errorText === 'net::ERR_ABORTED') {
            cancelledMedia.add(req.url());
            return;
          }
          if (req.method() === 'GET') result.failed.push(view + ' ' + target.pathname);
        });
      }
      console.error(mode, view, 'loading');
      const response = await page.goto(url, { waitUntil: 'domcontentloaded' });
      if (!response?.ok()) throw new Error('HTTP ' + response?.status() + ' loading ' + mode);
      if (/^(security check|access denied|just a moment|verify you are human)/i.test(await page.title())) {
        throw new Error('Access check in ' + mode);
      }
      await page.locator(plan.ready).first().waitFor({ state: 'visible' });
      if (plan.hidden) await page.locator(plan.hidden).first().waitFor({ state: 'hidden' });
      if (plan.discover) {
        if (!await settle(page, plan, pending)) result.gaps.push(view + ' loading overlay still visible');
        for (let retry = 0; await sparseScene(page); retry++) {
          if (retry === 3) {
            result.gaps.push(view + ' mostly single-color scene, check for a stalled intro');
            break;
          }
          await page.waitForTimeout(1500);
        }
      } else await page.waitForTimeout(plan.settleMs);
      if (capture) {
        const signals = await page.evaluate(inspectView);
        result.views[view] = signals;
        if (plan.discover) plan.steps.push(...chooseSteps(view, signals, plan.focus?.[view]));
      }
      if (inspectInitial) await inspectInitial(page, view, result);
      const steps = [{}, ...plan.steps.filter(s => !s.view || s.view === view)];
      for (const [index, step] of steps.entries()) {
        const id = view + '-' + index;
        if (index) {
          try {
            const gap = await exercise(page, step, plan.discover);
            if (gap) result.gaps.push(id + ' ' + gap);
          } catch (error) {
            result.gaps.push(id + ' action failed ' + error.message.split('\n')[0].slice(0, 160));
          }
        }
        const state = await measure(page, dir, mode + '-' + id, !index && (plan.motion || plan.discover));
        result.states[id] = state;
        if (state.solid) result.gaps.push(id + ' solid-color first frame');
        if (step.scroll && state.y === 0) result.gaps.push(id + ' scroll stayed at top');
        if (plan.motion && state.motionRatio < 0.0005) result.gaps.push(id + ' motion below threshold');
        console.error(mode, id, 'y=' + state.y, 'canvas=' + state.canvas.length);
      }
      if (capture && !await drain(pending, Math.min(plan.timeoutMs * 2, 60000))) {
        result.gaps.push(view + ' outstanding requests at capture time limit');
      }
      // Chromium can cancel a range request after it has buffered a playable video.
      if (cancelledMedia.size) {
        const buffered = await page.evaluate(() => [...document.querySelectorAll('video,audio')]
          .filter(m => m.readyState >= 2 && !m.error).map(m => m.currentSrc));
        for (const src of cancelledMedia) {
          const list = buffered.includes(src) ? result.warnings : result.failed;
          list.push(view + ' media request cancelled ' + new URL(src).pathname);
        }
      }
      for (const required of plan.required) {
        if (![...seen].some(path => path.includes(required))) result.gaps.push(view + ' missing ' + required);
      }
    } finally {
      closing = true;
      await context.close();
      await Promise.allSettled([...pending]);
    }
  }
  return result;
}

export async function assess(dir, manifest, source, local) {
  const issues = [...manifest.failed, ...manifest.skipped.filter(s => !s.startsWith('incidental ') && !s.startsWith('POST '))];
  for (const [side, result] of Object.entries({ source, local })) {
    for (const message of [...result.gaps, ...result.errors, ...result.failed]) issues.push(side + ' ' + message);
  }
  const states = [];
  for (const [id, a] of Object.entries(source.states)) {
    const b = local.states[id];
    const diff = 'evidence/diff-' + id + '.png';
    const diffRatio = await compare(await readFile(join(dir, a.screen)), await readFile(join(dir, b.screen)), join(dir, diff));
    states.push({ id, source: a, local: b, diff, diffRatio });
    if (!a.text && !a.images && !a.canvas.length) issues.push(id + ' no text, images or canvas');
    if (diffRatio > 0.02) issues.push(id + ' pixels differ by ' + (100 * diffRatio).toFixed(2) + '%');
    if (a.title !== b.title || Math.abs(a.y - b.y) > 32 || Math.abs(a.height - b.height) > 32 ||
        a.images > b.images || a.fonts > b.fonts || a.playable > b.playable ||
        (a.motionRatio >= 0.0005 && b.motionRatio < 0.0005) ||
        a.libraries.some(k => !b.libraries.includes(k)) ||
        JSON.stringify(a.canvas) !== JSON.stringify(b.canvas)) issues.push(id + ' runtime mismatch');
  }
  const status = issues.length ? 'REVIEW' : 'PASS';
  return { status, issues: [...new Set(issues)], states, source, local };
}
