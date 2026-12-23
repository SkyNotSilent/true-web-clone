import { test } from 'node:test';
import assert from 'node:assert/strict';
import { readFile } from 'node:fs/promises';
import { chromium } from '../skills/true-web-clone/node_modules/playwright/index.mjs';

test('the public example uses the packaged editor only on request and exports reusable changes', async t => {
  const engine = await chromium.launch();
  t.after(() => engine.close());
  const demo = new URL('../docs/demo/index.html', import.meta.url);
  const editor = new URL('../skills/true-web-clone/assets/studio.js', import.meta.url);
  assert.equal(await readFile(new URL('studio.js', demo), 'utf8'), await readFile(editor, 'utf8'));
  for (const touch of [false, true]) {
    const page = await engine.newPage({ viewport: touch ? { width:390, height:844 } : { width:1440, height:900 },
      hasTouch:touch, isMobile:touch, acceptDownloads:true });
    const errors = [];
    page.setDefaultTimeout(5000);
    page.on('pageerror', error => errors.push(error.message));
    await page.route('**/*', route => {
      if (route.request().url().startsWith('file:')) return route.continue();
      errors.push('Unexpected network request');
      return route.abort();
    });
    const select = locator => touch ? locator.tap() : locator.click();
    await page.goto(demo.href);
    assert.equal(await page.locator('#twc-studio').count(), 0);
    await page.goto(demo.href + '?studio=1');
    const album = page.locator('#album');
    const button = name => page.getByRole('button', { name });
    await button('Preview page').waitFor();
    await select(album);
    await page.getByRole('textbox', { name:'Text', exact:true }).fill('First Light');
    assert.equal(await album.textContent(), 'First Light');
    const action = await button('Export edits').boundingBox();
    const panel = await page.getByLabel('True Web Clone editor').boundingBox();
    assert.ok(action.y + action.height <= panel.y + panel.height, 'export must be visible without scrolling');
    const download = page.waitForEvent('download');
    await select(button('Export edits'));
    const file = await download;
    assert.equal(file.suggestedFilename(), 'edits.json');
    const rules = JSON.parse(await readFile(await file.path(), 'utf8'));
    assert.deepEqual(rules, [{ selector:'#album', text:'First Light' }]);
    await select(button('Preview page'));
    for (const expanded of [true,false]) {
      await select(page.locator('#toggle'));
      assert.equal(await page.locator('#songs').isVisible(), expanded);
      await page.waitForTimeout(550);
    }
    await select(button('Resume editing'));
    await select(button('Undo'));
    assert.equal(await album.textContent(), 'Night Shift');
    assert.deepEqual(errors, []);
    await page.close();
  }
});

test('the contrast example exports a reusable artist edit on desktop and touch', async t => {
  const engine = await chromium.launch();
  t.after(() => engine.close());
  for (const width of [1440, 320]) {
    const touch = width < 600;
    const page = await engine.newPage({ viewport: { width, height: touch ? 740 : 900 },
      isMobile: touch, hasTouch: touch, acceptDownloads: true });
    const errors = [];
    page.setDefaultTimeout(5000);
    page.on('pageerror', e => errors.push(e.message));
    await page.route('**/*', r => r.request().url().startsWith('file:') ? r.continue() : r.abort());
    await page.goto(new URL('../docs/trials.html', import.meta.url).href);
    const activate = target => touch ? target.tap() : target.click();
    const artist = page.getByLabel('Artist name', { exact: true });
    const name = '夜航 & <Studio>';
    await artist.fill(name);
    for (const [label, hex, ratio] of [['On white', '#ffffff', '1.37'], ['Dark label', '#19191a', '12.86']]) {
      await activate(page.getByRole('button', { name: label, exact: true }));
      assert.ok((await page.locator('#contrast').textContent()).includes(ratio));
      assert.equal(await page.locator('#artist-preview').textContent(), name);
      assert.equal(await page.locator('#artist-preview *').count(), 0);
      assert.ok(await page.evaluate(() => document.documentElement.scrollWidth <= innerWidth + 1));
      const [download] = await Promise.all([
        page.waitForEvent('download'), activate(page.locator('#artist-file'))
      ]);
      assert.equal(download.suggestedFilename(), 'artist.json');
      assert.deepEqual(JSON.parse(await readFile(await download.path(), 'utf8')), [
        { selector: '#artist', text: name, style: { color: '#ffd966', 'background-color': hex }, after: [0, 2] }
      ]);
    }
    await artist.fill('   ');
    assert.equal(await page.locator('#artist-file').getAttribute('href'), null);
    assert.deepEqual(errors, []);
    await page.close();
  }
});
