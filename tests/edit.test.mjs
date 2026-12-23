import { test } from 'node:test';
import assert from 'node:assert/strict';
import { mkdir, readFile, mkdtemp, writeFile, symlink, rm } from 'node:fs/promises';
import { join } from 'node:path';
import { tmpdir } from 'node:os';
import { fileURLToPath } from 'node:url';
import { execFile } from 'node:child_process';
import { promisify } from 'node:util';
import { chromium } from '../skills/true-web-clone/node_modules/playwright/index.mjs';
import { serve } from '../skills/true-web-clone/scripts/serve.mjs';

const exec = promisify(execFile);
const edit = fileURLToPath(new URL('../skills/true-web-clone/scripts/edit.mjs', import.meta.url));
const html = '<!doctype html><head><title>Demo</title></head><body><h1>Original</h1><p>A</p><p>B</p><img id="cover" alt="Cover"><button id="open" onclick="document.querySelector(\'#panel\').hidden=false">Open</button><section id="panel" hidden>Panel</section></body>';
async function setup(t) {
  const root = await mkdtemp(join(tmpdir(), 'twc edit-'));
  t.after(() => rm(root, { force: true, recursive: true }));
  const base = join(root, 'original');
  const out = join(root, 'variant');
  const file = join(root, 'edits.json');
  await mkdir(base);
  const url = 'https://example.org/';
  const plan = {
    url, origins: [], timeoutMs: 3500, settleMs: 80, ready: 'body', required: [],
    steps: [{ click: '#open', expect: '#panel', waitMs: 20 }]
  };
  const manifest = { plan, assets: [{ url, file: 'index.html', type: 'text/html' }], bytes: html.length, skipped: [] };
  await writeFile(join(base, 'index.html'), html);
  await writeFile(join(base, 'ASSETS.json'), JSON.stringify(manifest));
  async function apply(changes, dir = out) {
    await writeFile(file, JSON.stringify(changes));
    return exec(process.execPath, [edit, base, file, '--out', dir]);
  }
  return { root, base, out, file, apply };
}

test('edits keep text literal, replace an image and replay the panel at both widths', async t => {
  const { root, base, out, apply } = await setup(t);
  await writeFile(join(root, 'cover.png'), Buffer.from('iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAYAAAAfFcSJAAAADUlEQVR42mP8z8BQDwAEhQGAhKmMIQAAAABJRU5ErkJggg==', 'base64'));
  const rules = [
    { selector: 'h1', text: '</script><script>throw Error("unsafe")</script>', style: { color: '#345678', 'font-size': '2rem' } },
    { selector: '#cover', image: 'cover.png' },
    { selector: 'body', style: { '--paper': '#ffff00' } }
  ];
  assert.equal(JSON.parse((await apply(rules)).stdout).status, 'PASS');
  assert.equal(await readFile(join(base, 'index.html'), 'utf8'), html);
  const report = JSON.parse(await readFile(join(out, 'EDIT-REPORT.json'), 'utf8'));
  assert.deepEqual(Object.keys(report.local.states), ['desktop-0', 'desktop-1', 'mobile-0', 'mobile-1']);
  assert.equal(report.local.states['mobile-0'].images, 1);
  assert.equal(JSON.parse((await exec(process.execPath, [edit, '--verify', out])).stdout).status, 'PASS');
  await assert.rejects(apply(rules), /EEXIST/);
});

test('ambiguous, nested and absent text targets require review', async t => {
  const { out, apply } = await setup(t);
  await assert.rejects(apply(['p','body','.missing'].map(selector => ({ selector, text: 'Changed' }))), e => e.code === 2);
  const { issues } = JSON.parse(await readFile(join(out, 'EDIT-REPORT.json'), 'utf8'));
  for (const issue of ['matched 2', 'text not applied', 'matched 0']) assert.ok(issues.some(s => s.includes(issue)));
});

test('reject unsupported CSS, image traversal, symlink escape and nested output', async t => {
  const { apply, base, root } = await setup(t);
  await assert.rejects(apply([{selector:'h1', style:{background:'url(https://example.org)'}}]), /Unsupported style/);
  await assert.rejects(apply([{selector:'#cover', image:'../a.png'}]), /adjacent/);
  await symlink(edit, join(root, 'escape.png'));
  await assert.rejects(apply([{selector:'#cover', image:'escape.png'}]), /File escapes/);
  await assert.rejects(apply([{selector:'h1', text:'Bad'}], join(base, 'nested')), /outside/);
  await symlink(base, join(root, 'alias'));
  await assert.rejects(apply([{selector:'h1', text:'Bad'}], join(root, 'alias', 'nested')), /outside/);
});

test('Studio can undo, export JSON and switch to interaction preview', async t => {
  const { base } = await setup(t);
  const studio = await readFile(new URL('../skills/true-web-clone/assets/studio.js', import.meta.url), 'utf8');
  const { server, url } = await serve(base, { studio });
  t.after(() => server.close());
  const browser = await chromium.launch();
  t.after(() => browser.close());
  const page = await browser.newPage();
  page.setDefaultTimeout(4000);
  await page.goto(url);
  await page.locator('h1').click();
  const field = page.getByRole('textbox', { name: 'Text', exact: true });
  await field.fill('New');
  await page.getByRole('button', {name:'Undo'}).click();
  assert.equal(await page.locator('h1').textContent(), 'Original');
  await field.fill('Second');
  const download = page.waitForEvent('download');
  await page.getByRole('button', {name:'Export edits'}).click();
  const [rule] = JSON.parse(await readFile(await (await download).path(), 'utf8'));
  assert.equal(rule.text, 'Second');
  assert.equal(await page.locator(rule.selector).textContent(), rule.text);
  await page.getByRole('button', {name:'Pick an element'}).click();
  await page.locator('#open').click();
  assert.ok(await page.locator('#panel').isVisible());
});
