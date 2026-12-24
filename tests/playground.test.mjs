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
  '.jpg': 'image/jpeg', '.json': 'application/json', '.svg': 'image/svg+xml', '.vtt': 'text/vtt'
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
