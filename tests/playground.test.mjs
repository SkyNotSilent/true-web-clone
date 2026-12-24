import { test } from 'node:test';
import assert from 'node:assert/strict';
import { createServer } from 'node:http';
import { readFile } from 'node:fs/promises';
import { fileURLToPath } from 'node:url';
import { extname, resolve, sep } from 'node:path';
import { chromium } from '../skills/true-web-clone/node_modules/playwright/index.mjs';

const docs = fileURLToPath(new URL('../docs/', import.meta.url));
const types = {
  '.html': 'text/html', '.css': 'text/css', '.js': 'text/javascript', '.webp': 'image/webp',
  '.jpg': 'image/jpeg', '.json': 'application/json', '.svg': 'image/svg+xml', '.vtt': 'text/vtt',
  '.mp4': 'video/mp4'
};

// Use the same URL prefix as the public site. No remote services are needed.
async function openSite(t) {
  const server = createServer(async (req, res) => {
    try {
      const pathname = new URL(req.url, 'http://localhost').pathname;
      const file = resolve(docs, pathname.slice('/true-web-clone/'.length) + (pathname.endsWith('/') ? 'index.html' : ''));
      const type = types[extname(file)];
      if (!pathname.startsWith('/true-web-clone/') || !type || !file.startsWith(resolve(docs) + sep)) {
        return res.writeHead(404).end();
      }
      const data = await readFile(file);
      const range = /^bytes=(\d+)-(\d*)$/.exec(req.headers.range);
      if (range && type === 'video/mp4') {
        const start = Number(range[1]);
        const end = Math.min(Number(range[2] || data.length - 1), data.length - 1);
        if (start > end) return res.writeHead(416).end();
        return res.writeHead(206, {
          'Content-Type': type, 'Accept-Ranges': 'bytes', 'Content-Length': end - start + 1,
          'Content-Range': `bytes ${start}-${end}/${data.length}`
        }).end(data.subarray(start, end + 1));
      }
      res.writeHead(200, { 'Content-Type': type }).end(data);
    } catch {
      res.writeHead(404).end();
    }
  });
  await new Promise(done => server.listen(0, '127.0.0.1', done));
  t.after(() => server.close());
  const origin = 'http://127.0.0.1:' + server.address().port;
  const browser = await chromium.launch();
  t.after(() => browser.close());
  return async (width, path = '') => {
    const touch = width < 600;
    const page = await browser.newPage({
      viewport: { width, height: touch ? 844 : 900 }, isMobile: touch, hasTouch: touch,
      acceptDownloads: true, reducedMotion: 'reduce', serviceWorkers: 'block'
    });
    page.setDefaultTimeout(8000);
    const errors = [];
    page.on('pageerror', e => errors.push(e.message));
    page.on('response', response => {
      if (response.status() >= 400) errors.push(response.status() + ' ' + response.url());
    });
    await page.route('**/*', r => {
      const request = r.request();
      if (new URL(request.url()).origin === origin && request.method() === 'GET') return r.continue();
      errors.push(request.url());
      return r.abort();
    });
    await page.goto(origin + '/true-web-clone/' + path);
    const select = locator => touch ? locator.tap() : locator.click();
    const sample = async (scene, index) => {
      await select(page.locator('#samples button').nth(index));
      const locator = '#stage:not([aria-busy]) iframe[data-scene="' + scene + '"]';
      await page.locator(locator).waitFor();
      assert.ok(await page.evaluate(() => document.documentElement.scrollWidth <= innerWidth + 1));
      return page.frameLocator(locator);
    };
    const download = async (selector, name) => {
      const [file] = await Promise.all([page.waitForEvent('download'), select(page.locator(selector))]);
      assert.equal(file.suggestedFilename(), name);
      return readFile(await file.path());
    };
    return { page, select, sample, download, errors };
  };
}

const scenes = [
  ['alloy', '#title', 'Alloy', 'Flux', '#next', '#number', '02'],
  ['pulse', '#word', 'WAVE', 'ECHO', '#line', '#line[aria-pressed=true]', 'Lines'],
  ['trail', '#lead', 'Ridge run.', 'Dusk ride.', '#flip', '#count', '02'],
  ['vinyl', '#album', 'Night Shift', 'Day Break', '#toggle', '#toggle[aria-expanded=true]', 'Explore tracks']
];

test('the landing page preserves the active state when comparing all four examples', async t => {
  const open = await openSite(t);
  for (const width of [1440, 390]) {
    const { page, select, sample, errors } = await open(width);
    assert.equal(await page.locator('#chapters button').count(), 7);
    for (const [index, [scene, title, original, edited, action, state, value]] of scenes.entries()) {
      const example = await sample(scene, index);
      await select(page.locator('[data-version=original]'));
      assert.equal(await example.locator(title).textContent(), original);
      await select(example.locator(action));
      await select(page.locator('[data-version=edited]'));
      assert.equal(await example.locator(title).textContent(), edited);
      assert.equal(await example.locator(state).textContent(), value);
      assert.match(await page.locator('#customize').getAttribute('href'), new RegExp('/play/#' + scene + '$'));
    }
    assert.deepEqual(errors, []);
    await page.close();
  }
});

test('edited presets, custom text, colors, widths and actual JSON downloads agree', async t => {
  const open = await openSite(t);
  for (const width of [1440, 390]) {
    const { page, select, sample, download, errors } = await open(width, 'play/#pulse');
    for (const [index, [scene, title, original, edited]] of scenes.entries()) {
      const example = await sample(scene, index);
      assert.equal(await example.locator(title).textContent(), edited);
      const path = scene === 'vinyl' ? 'vinyl.json' : scene + '/edits.json';
      const rules = JSON.parse(await readFile(resolve(docs, 'play', path), 'utf8'));
      assert.deepEqual(JSON.parse(await download('#download', 'edits.json')), rules);
      await select(page.locator('[data-version=original]'));
      assert.equal(await example.locator(title).textContent(), original);
      await page.locator('#heading').fill('<新>Nova');
      const input = page.locator('#colors input').first();
      await input.evaluate(node => {
        node.value = '#01a377';
        node.dispatchEvent(new Event('input', { bubbles: true }));
      });
      assert.equal(await example.locator(title).textContent(), '<新>Nova');
      assert.equal(await example.locator(title + ' *').count(), 0);
      await select(page.locator('[data-width=phone]'));
      const changed = JSON.parse(await download('#download', 'edits.json'));
      assert.equal(changed.find(r => r.selector === title).text, '<新>Nova');
      assert.equal(Object.values(changed.find(r => r.style).style)[0], '#01a377');
      assert.deepEqual(changed, JSON.parse(await page.locator('#json').textContent()));
      await select(page.locator('[data-width=wide]'));
      assert.equal(await example.locator(title).textContent(), '<新>Nova');
      await select(page.locator('#reset'));
      assert.deepEqual(JSON.parse(await download('#download', 'edits.json')), rules);
    }
    assert.deepEqual(errors, []);
    await page.close();
  }
});

test('a replacement photo stays local and exports beside the edits with an accurate file type', async t => {
  const open = await openSite(t);
  const { page, sample, select, download, errors } = await open(390, 'play/#trail');
  const preview = await sample('trail', 2);
  const file = page.locator('#file');
  const src = resolve(docs, 'play/trail/drift.webp');
  const data = await readFile(src);
  const asset = () => page.locator('#asset').getAttribute('download');
  await file.setInputFiles({ name: 'wrong.png', mimeType: 'image/png', buffer: data });
  await page.locator('#error:not(:empty)').waitFor();
  assert.equal(await asset(), 'sunset.webp');
  await file.setInputFiles(src);
  await page.locator('#asset[download="cover.webp"]').waitFor();
  assert.equal(await preview.locator('#cover').evaluate(el => el.src.startsWith('blob:')), true);
  await select(page.locator('[data-version=original]'));
  assert.equal(await preview.locator('#cover').evaluate(el => el.src.endsWith('/ridge.webp')), true);
  await sample('pulse', 1);
  await sample('trail', 2);
  await select(page.locator('[data-version=edited]'));
  assert.equal(await asset(), 'cover.webp');
  assert.deepEqual(await download('#asset', 'cover.webp'), data);
  const rules = JSON.parse(await download('#download', 'edits.json'));
  assert.equal(rules.find(r => r.image).image, 'cover.webp');
  await select(page.locator('#reset'));
  assert.equal(await asset(), 'sunset.webp');
  assert.deepEqual(errors, []);
});

test('wide custom headings stay within the sculpture preview on small screens', async t => {
  const open = await openSite(t);
  const { page, sample, select, errors } = await open(320, 'play/');
  const example = await sample('alloy', 0);
  await page.locator('#heading').fill('WWWWWWWW');
  for (const mode of ['phone', 'wide']) {
    await select(page.locator('[data-width=' + mode + ']'));
    await page.waitForFunction(() => {
      const frame = document.querySelector('#stage iframe');
      return frame.contentWindow.innerWidth === Math.round(parseFloat(frame.style.width));
    });
    const fit = await example.locator('#title').evaluate(h => {
      const box = h.getBoundingClientRect();
      return box.left >= -1 && box.right <= innerWidth + 1;
    });
    assert.equal(fit, true, mode);
  }
  assert.deepEqual(errors, []);
});

test('the film keeps the award case separate from the demo and copies the two real prompts in either language', async t => {
  const open = await openSite(t);
  for (const width of [390, 1440]) {
    const { page, select, errors } = await open(width, '?lang=zh#award');
    const card = page.locator('#award');
    assert.equal(await card.count(), 1);
    assert.equal(await card.evaluate(el => el.open), true);
    await select(card.locator('summary'));
    await select(card.locator('summary'));
    assert.match(await card.innerText(), /REVIEW/);
    assert.match(await card.innerText(), /2\.60%/);
    await page.evaluate(() => {
      Object.defineProperty(navigator, 'clipboard', { value: { writeText(text) { window.lastPrompt = text; } } });
    });
    for (const lang of ['zh', 'en', 'zh']) {
      await select(page.locator('[data-lang=' + lang + ']'));
      const first = card.locator('[data-copy=award-url]');
      const edit = card.locator('[data-copy=award-edit]');
      await select(first);
      const prompt = await page.evaluate(() => window.lastPrompt);
      assert.match(prompt, /^\$true-web-clone https:\/\/animejs\.com\/\n/);
      assert.match(prompt, lang === 'zh' ? /断网.*Learn more.*首屏/ : /offline.*Learn more.*top/);
      await select(edit);
      const followup = await page.evaluate(() => window.lastPrompt);
      assert.match(followup, /上海动效节.*看工作坊.*拆解动画引擎/);
      assert.match(followup, lang === 'zh' ? /保留原来的动效/ : /animation/);
      assert.doesNotMatch(followup, /Day Break/);
      assert.equal(await edit.innerText(), lang === 'zh' ? '已复制' : 'Copied');
      assert.ok(await page.evaluate(() => document.documentElement.scrollWidth <= innerWidth));
    }
    assert.deepEqual(errors, []);
    await page.close();
  }
});

test('the two prompts adapt to the address without visiting it, including from the Chinese film', async t => {
  const open = await openSite(t);
  const { page, select, errors } = await open(390, '?lang=zh#film');
  await page.locator('#stage:not([aria-busy]) iframe[data-scene=vinyl]').waitFor();
  const address = page.locator('#sample-url');
  assert.match(await page.locator('#prompt').innerText(), /Tracklist offline/);
  assert.match(await page.locator('#followup').innerText(), /Day Break/);
  assert.match(await page.locator('#idea').innerText(), /Awwwards.*ORBIT/);
  assert.match(await page.locator('#film video source').first().getAttribute('src'), /stream-zh\.mp4/);
  assert.match(await page.locator('#film h2').innerText(), /一句话改版/);
  await select(page.locator('[data-lang=en]'));
  assert.equal(new URL(page.url()).searchParams.get('lang'), null);
  assert.match(await page.locator('#film video source').first().getAttribute('src'), /stream\.mp4/);
  assert.equal(await page.locator('#film-brief').getAttribute('href'), 'orbit/');
  await address.fill('https://example.org/another-site');
  assert.match(await page.locator('#prompt').innerText(), /another-site\nClone/);
  assert.doesNotMatch(await page.locator('#followup').innerText(), /Day Break|track|sleeve/);
  for (const value of ['', 'mailto:a@example.org', 'https://reader@example.org/']) {
    await address.fill(value);
    assert.equal(await page.locator('[data-copy=prompt]').isDisabled(), true);
    assert.equal(await page.locator('[data-copy=followup]').isDisabled(), true);
    assert.doesNotMatch(await page.locator('#prompt').innerText(), /example\.org/);
  }
  await address.fill('https://skynotsilent.github.io/true-web-clone/demo/');
  assert.match(await page.locator('#followup').innerText(), /Day Break/);
  assert.equal(await page.locator('[data-copy=prompt]').isEnabled(), true);
  assert.deepEqual(errors, []);
});

test('the original showroom rotates by mouse or touch, lights up and returns to day', async t => {
  const open = await openSite(t);
  for (const width of [1440,390]) {
    const touch = width === 390;
    const { page, select, errors } = await open(width, 'orbit/' + (touch ? '?lang=zh' : ''));
    const stage = page.locator('#stage');
    const power = page.locator('#power-btn');
    assert.equal(await page.locator('html').getAttribute('lang'), touch ? 'zh-CN' : 'en');
    const box = await stage.boundingBox();
    const buttons = await power.boundingBox();
    assert.ok(buttons.y + buttons.height <= page.viewportSize().height);
    assert.ok(await page.evaluate(() => document.documentElement.scrollWidth <= innerWidth));
    await select(page.locator('#night-btn'));
    assert.equal(await page.locator('body').getAttribute('data-time'), 'night');
    const off = await stage.screenshot();
    await select(power);
    assert.equal(await power.getAttribute('aria-checked'), 'true');
    const lit = await stage.screenshot();
    assert.ok(!lit.equals(off));
    const x = box.x + box.width * .24;
    const y = box.y + box.height * .5;
    if (touch) {
      const cdp = await page.context().newCDPSession(page);
      const dispatch = (type, px) => cdp.send('Input.dispatchTouchEvent', {
        type, touchPoints: px === undefined ? [] : [{ x: px, y }]
      });
      await dispatch('touchStart', x);
      for (let i = 1; i <= 8; i++) await dispatch('touchMove', x + i * box.width * .055);
      await dispatch('touchEnd');
    } else {
      await page.mouse.move(x,y);
      await page.mouse.down();
      await page.mouse.move(x + box.width * .44,y,{ steps: 8 });
      await page.mouse.up();
    }
    assert.ok(Number(await stage.getAttribute('aria-valuenow')) > 40);
    assert.ok(!lit.equals(await stage.screenshot()));
    await select(page.locator('#reset-btn'));
    assert.equal(await stage.getAttribute('aria-valuenow'), '0');
    await stage.press('ArrowLeft');
    assert.equal(await stage.getAttribute('aria-valuenow'), '348');
    await stage.press('Home');
    assert.equal(await stage.getAttribute('aria-valuenow'), '0');
    await select(power);
    await select(page.locator('#day-btn'));
    assert.equal(await power.getAttribute('aria-checked'), 'false');
    assert.equal(await page.locator('body').getAttribute('data-time'), 'day');
    assert.deepEqual(errors, []);
    await page.close();
  }
});
