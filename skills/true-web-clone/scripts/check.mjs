import { lstat, readFile, writeFile } from 'node:fs/promises';
import { join } from 'node:path';
import pixelmatch from 'pixelmatch';
import { PNG } from 'pngjs';
import { checkControl, chooseSteps, inspectView, settle } from './discover.mjs';
import { incidental } from './serve.mjs';
import { gesture, observeTextures, responseIssues, traceInput } from './experience.mjs';
import { baseView, profiles } from './profiles.mjs';

export const views = {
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

async function exercise(page, step, discovered, cdp, mobile, progress) {
  const options = discovered ? { timeout: 3500 } : {};
  if (step.click) {
    let target = page.locator(step.click).filter({ visible: true }).first();
    if (discovered && cdp && ['details', 'disclosure'].includes(step.kind)) {
      // A selector can resolve to a different button after the first click.
      // Keep the actual element and check its semantics again before closing.
      if (!step.close) progress.opener = await target.elementHandle(options);
      const control = progress.opener;
      if (!control || !await control.evaluate((el, { click, kind, panel, close }) => {
        if (!el.isConnected || document.querySelector(click) !== el || el.form ||
            el.closest('form,[inert],[aria-disabled=true],:disabled,[contenteditable]') ||
            el.matches('[formaction],[download]') || el.querySelector('a,button,input,select,textarea')) return false;
        if (kind === 'details') return el.matches('details > summary') && el.parentElement.open === !!close;
        const region = document.getElementById(el.getAttribute('aria-controls'));
        return el.localName === 'button' && el.getAttribute('aria-expanded') === String(!!close) &&
          region?.matches('nav,ul,[role=navigation],[role=menu],[role=region]') && document.querySelector(panel) === region;
      }, step)) return 'disclosure changed or is no longer safe to toggle';
      target = control;
    }
    if (step.at) {
      options.position = await target.evaluate((el, [x, y]) => ({
        x: Math.max(0, (el.clientWidth - 1) * x), y: Math.max(0, (el.clientHeight - 1) * y)
      }), step.at);
    }
    if (cdp && mobile) await target.tap(options);
    else await target.click(options);
  }
  else if (step.hover) await page.locator(step.hover).filter({ visible: true }).first().hover(options);
  else if (step.scroll !== undefined) await page.evaluate(y => window.scrollTo(0, y), step.scroll);
  else if (cdp && step.repeat) {
    for (let n = 0; n < step.repeat; n++) {
      await gesture(page, cdp, step, mobile);
      progress.inputs = n + 1;
      await page.waitForTimeout(step.wheel ? 480 : 320);
      const y = await page.evaluate(() => scrollY);
      if (y < step.minY || y > step.maxY) continue;
      if (!step.exposed || await exposed(page, step.exposed)) break;
    }
  } else if (cdp) await gesture(page, cdp, step, mobile);
  if (step.expect) await page.locator(step.expect).filter({ visible: true }).first().waitFor({ state: 'visible' });
  if (step.gone) await page.locator(step.gone).filter({ visible: true }).first().waitFor({ state: 'hidden' });
  if (!step.repeat && step.minY) await page.waitForFunction(y => scrollY >= y, step.minY);
  if (!step.repeat && step.maxY !== undefined) await page.waitForFunction(y => scrollY <= y, step.maxY);
  await page.waitForTimeout(step.waitMs ?? 600);
  if (discovered && (step.click || step.hover)) return checkControl(page, step);
}

function exposed(page, selector) {
  return page.locator(selector).evaluateAll(nodes => nodes.some(node => {
    const r = node.getBoundingClientRect();
    const x = (Math.max(0, r.left) + Math.min(innerWidth, r.right)) / 2;
    const y = (Math.max(0, r.top) + Math.min(innerHeight, r.bottom)) / 2;
    return r.width && r.height && r.left < innerWidth && r.right > 0 && r.top < innerHeight && r.bottom > 0 &&
      node.checkVisibility({ opacityProperty: true, visibilityProperty: true }) &&
      node.contains(document.elementFromPoint(x, y));
  }));
}

// A successful wait can be followed by an error screen or a reopened overlay.
// Recheck the requested state at the end of the recording, without another wait.
async function settledGaps(page, step, y) {
  const gaps = [];
  const rendered = selector => page.locator(selector).filter({ visible: true }).count();
  if (step.expect && !await rendered(step.expect)) gaps.push('expected target disappeared');
  if (step.gone && await rendered(step.gone)) gaps.push('hidden target reappeared');
  if (y < step.minY || y > step.maxY) gaps.push('scroll position outside the requested range');
  if (step.exposed && !await exposed(page, step.exposed)) gaps.push('target not exposed in viewport');
  if (step.dismissed && await exposed(page, step.dismissed)) gaps.push('target still exposed after dismissal');
  return gaps;
}

// Use the installed server. Never import code from a folder under review.
export async function matchesServer(dir) {
  const shipped = join(dir, 'serve.mjs');
  const installed = await readFile(new URL('./serve.mjs', import.meta.url));
  const info = await lstat(shipped).catch(() => null);
  return !!info?.isFile() && info.size === installed.length && installed.equals(await readFile(shipped));
}

export async function observe(browser, dir, plan, url, capture, sourceSkips = [], inspectStep, inspectOnly = false) {
  const mode = capture ? 'source' : 'local';
  const result = { states: {}, errors: [], warnings: [], failed: [], gaps: [], views: {}, missing: [], excluded: [] };
  if (!capture && !await matchesServer(dir)) {
    result.gaps.push('The standalone server is missing or differs from this installation. Only the installed server was tested.');
  }
  const targets = {};
  // CSP can reject a tracker before Playwright dispatches a route. Preserve the
  // exclusion only when the source capture deliberately blocked that service too.
  const excluded = target => incidental(target) && sourceSkips.includes('incidental ' + target.origin);
  for (const { id: view, dpr } of profiles(plan)) {
    const device = baseView(view);
    const touch = device === 'mobile';
    const context = await browser.newContext({
      viewport: views[device], isMobile: touch, hasTouch: touch, deviceScaleFactor: dpr,
      serviceWorkers: 'block', acceptDownloads: false
    });
    if (plan.steps.some(step => step.textureVideo && (!step.view || step.view === device))) {
      await context.addInitScript(observeTextures);
    }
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
      const cdp = plan.experience && !inspectOnly && await context.newCDPSession(page);
      async function ready() {
        // Full-screen fixed children can be visible while body has zero height.
        const selector = plan.ready === 'body' && !await page.locator('body').isVisible()
          ? 'body, body *' : plan.ready;
        await page.locator(selector).filter({ visible: true }).first().waitFor({ state: 'visible' });
        if (plan.hidden) await page.locator(plan.hidden).filter({ visible: true }).first().waitFor({ state: 'hidden' });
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
      }
      let entrance;
      if (cdp && plan.entranceMs) {
        entrance = await traceInput(page, cdp, dir, mode + '-' + view + '-0', { waitMs: plan.entranceMs },
          async () => { await Promise.all([ready(), page.waitForTimeout(plan.entranceMs)]); }, true);
        if (entrance.gap) throw new Error('Could not reach initial state. ' + entrance.gap);
      } else await ready();
      if (capture) {
        const signals = await page.evaluate(inspectView);
        result.views[view] = signals;
        if (plan.discover && !inspectOnly && dpr === 1) {
          plan.steps.push(...chooseSteps(device, signals, plan.focus?.[device], plan.experience));
        }
      }
      const steps = inspectOnly ? [{}] : [{}, ...plan.steps.filter(s => !s.view || s.view === device)];
      const progress = {};
      for (const [index, step] of steps.entries()) {
        const id = view + '-' + index;
        let trace;
        if (step.dismissed && !await exposed(page, step.dismissed)) {
          result.gaps.push(id + ' target not exposed before dismissal');
        }
        if (cdp) {
          progress.inputs = 0;
          const sample = !index && entrance ? entrance :
            await traceInput(page, cdp, dir, mode + '-' + id, step,
              () => exercise(page, step, plan.discover, cdp, touch, progress));
          trace = sample.trace;
          if (step.repeat) trace.inputs = progress.inputs || 0;
          if (sample.gap) result.gaps.push(id + ' ' + sample.gap);
          if (step.during && !trace.frames.some(f => f.ms >= 0 && f.observed)) {
            result.gaps.push(id + ' target never exposed during sampled action');
          }
          if (step.caption?.when === 'during') {
            if (!trace.frames.some(f => f.ms >= 0 && f.caption)) result.gaps.push(id + ' caption never visible during sampled action');
          } else if (step.caption && !trace.frames.at(-1).caption) {
            result.gaps.push(id + ' caption not visible at the end');
          }
          if (step.still && Math.max(trace.peak, trace.idle) >= .001) {
            result.gaps.push(id + ' region not still during observation');
          }
          if (step.whileHeld) {
            if (trace.frames.some(f => f.ms < 0 && f.heldState)) result.gaps.push(id + ' whileHeld already visible');
            if (!trace.frames.some(f => f.pointer?.down && f.heldState)) result.gaps.push(id + ' whileHeld missing during press');
            if (trace.frames.at(-1).heldState) result.gaps.push(id + ' whileHeld still visible after release');
          }
          if (step.motion && trace.peak < .001) result.gaps.push(id + ' no motion response in region');
          if (trace.travel) {
            const { axis, minimum, delta } = trace.travel;
            if (delta === undefined) result.gaps.push(id + ' travel needs one rendered target before and after');
            else if (delta / minimum < 1) {
              result.gaps.push(id + ' travel on ' + axis + ' expected ' + minimum + 'px or farther, saw ' + delta.toFixed(1) + 'px');
            }
          }
          if (step.video && trace.playingAtEnd < Number(step.video)) {
            result.gaps.push(id + ' expected ' + Number(step.video) + ' advancing videos at the end, saw ' + trace.playingAtEnd);
          }
          if (step.textureVideo && !(trace.textures?.advancing >= Number(step.textureVideo))) {
            result.gaps.push(id + ' expected ' + Number(step.textureVideo) + ' advancing video textures, saw ' +
              (trace.textures?.advancing ?? 'unknown'));
          }
        } else if (index) {
          try {
            const gap = await exercise(page, step, plan.discover);
            if (gap) result.gaps.push(id + ' ' + gap);
          } catch (error) {
            result.gaps.push(id + ' action failed ' + error.message.split('\n')[0].slice(0, 160));
          }
        }
        const state = await measure(page, dir, mode + '-' + id, !index && (plan.motion || plan.discover));
        if (index) {
          const gaps = await settledGaps(page, step, state.y).catch(error =>
            ['cannot check settled state ' + error.message.split('\n')[0].slice(0, 140)]);
          for (const gap of gaps) result.gaps.push(id + ' ' + gap);
        }
        if (trace) state.trace = trace;
        result.states[id] = state;
        if (capture && (plan.experience || inspectOnly)) targets[id] = (await page.evaluate(inspectView, true)).targets;
        if (inspectStep) await inspectStep(page, view, result, index, index === steps.length - 1, state, cdp);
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
  if (capture && (plan.experience || inspectOnly)) await writeFile(join(dir, 'TARGETS.json'), JSON.stringify(targets, null, 2) + '\n');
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
    issues.push(...responseIssues(id, a.trace, b.trace));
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
