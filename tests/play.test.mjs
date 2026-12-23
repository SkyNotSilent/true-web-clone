import { test } from 'node:test';
import assert from 'node:assert/strict';
import { createServer } from 'node:http';
import { mkdtemp, readdir, rm, writeFile } from 'node:fs/promises';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { openReplay } from '../skills/true-web-clone/scripts/play.mjs';

test('hands-on replay isolates the capture and catches a late missing resource on both inputs', async t => {
  const root = await mkdtemp(join(tmpdir(), 'twc-hands-on-'));
  t.after(() => rm(root, { recursive: true, force: true }));
  let calls = 0;
  const other = createServer((_req, res) => { calls++; res.end('should stay offline'); });
  await new Promise(resolve => other.listen(0, '127.0.0.1', resolve));
  t.after(() => other.close());
  const url = 'https://sample.test/demo';
  await writeFile(join(root, 'ASSETS.json'), JSON.stringify({
    plan: { url, origins: [], edited: true }, assets: [{ file: 'index.html', url, type: 'text/html' }]
  }));
  await writeFile(join(root, 'CHANGES.json'), JSON.stringify([{ selector: 'h1', text: 'Version B' }]));
  await writeFile(join(root, 'serve.mjs'), 'throw new Error("never execute me")');
  await writeFile(join(root, 'index.html'), '<head><meta name="viewport" content="width=device-width"></head>' +
    '<body><h1>Version A</h1><button onclick="reveal()">Open</button><div hidden>Visible</div>' +
    '<script>function reveal(){document.querySelector("div").hidden=false;' +
    'fetch("/late.jpg?do-not-log-this");fetch("/update",{method:"POST"}).catch(()=>{});' +
    'setTimeout(()=>{throw new Error("private message")},30)}</script></body>');
  const files = await readdir(root);
  for (const touch of [false, true]) {
    const run = await openReplay(root, { touch, headless: true });
    try {
      const { page, stats } = run;
      assert.equal(page.viewportSize().width, touch ? 390 : 1440);
      assert.equal(await page.evaluate(() => navigator.maxTouchPoints > 0), touch);
      assert.equal(stats.matchesServer, false);
      await page.getByText('Version B').waitFor({ timeout: 2500 });
      const button = page.getByRole('button');
      const error = page.waitForEvent('pageerror', { timeout: 2500 });
      const late = page.waitForResponse(r => r.url().includes('late.jpg'), { timeout: 2500 });
      await (touch ? button.tap() : button.click());
      await page.getByText('Visible').waitFor({ timeout: 1500 });
      await Promise.all([error, late]);
      await page.goto('http://127.0.0.1:' + other.address().port + '/private').catch(() => {});
      assert.equal(calls, 0);
      assert.ok(stats.blocked >= 2);
      assert.ok(stats.missing >= 1);
      assert.ok(stats.exceptions >= 1);
      assert.doesNotMatch(JSON.stringify(stats), /do-not-log-this|private/);
    } finally {
      await run.close();
      await run.close();
    }
  }
  assert.deepEqual(await readdir(root), files);
});
