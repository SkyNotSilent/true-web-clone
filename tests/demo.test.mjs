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
