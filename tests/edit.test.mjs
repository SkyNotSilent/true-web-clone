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
import { inspectView } from '../skills/true-web-clone/scripts/discover.mjs';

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

test('review an altered standalone server without executing code from the delivered folder', async t => {
  const { out, apply } = await setup(t);
  await apply([{ selector: 'h1', text: 'Preview' }]);
  await writeFile(join(out, 'serve.mjs'), 'throw new Error("must never run")');
  await assert.rejects(exec(process.execPath, [edit, '--verify', out]), e => e.code === 2);
  const report = JSON.parse(await readFile(join(out, 'EDIT-REPORT.json'), 'utf8'));
  assert.ok(report.issues.some(issue => issue.includes('standalone server')));
  assert.ok(report.local.states['mobile-1']);
});

test('ambiguous, nested and absent text targets require review', async t => {
  const { out, apply } = await setup(t);
  await assert.rejects(apply(['p','body','.missing'].map(selector => ({ selector, text: 'Changed' }))), e => e.code === 2);
  const { issues } = JSON.parse(await readFile(join(out, 'EDIT-REPORT.json'), 'utf8'));
  for (const issue of ['matched 2', 'text not applied', 'matched 0']) assert.ok(issues.some(s => s.includes(issue)));
});

test('a text color can be protected outside its target at each width and after input', async t => {
  const { base, out, apply } = await setup(t);
  const markup = `<meta name="viewport" content="width=device-width">
    <style>h1{font-size:24px}#wall{position:fixed;inset:58% 0 0;background:blue}
      @media(max-width:640px){#wall{inset:70% 0 0}}</style>
    <body><h1>North</h1><div id="wall"></div><section hidden id="panel">View</section>
    <button id="open" onclick="document.querySelector('#panel').hidden=false;
      document.querySelector('#wall').style.backgroundColor=getComputedStyle(document.querySelector('h1')).color">Open</button>`;
  await writeFile(join(base, 'index.html'), markup);
  const keepColorOut = { desktop: [0, .6, 1, .3], mobile: [.1, .72, .8, .18] };
  await assert.rejects(apply([{ selector: 'h1', style: { color: '#a03040' }, after: [0, 1], keepColorOut }]),
    e => e.code === 2);
  const report = JSON.parse(await readFile(join(out, 'EDIT-REPORT.json')));
  for (const view of ['desktop', 'mobile']) {
    const before = report.local.states[view + '-0'].ink[0];
    assert.equal(before.protectedPixels, 0);
    assert.equal(before.flatColor, '#ffffff');
    assert.ok(before.estimatedContrast > 4.5);
    assert.ok(report.local.states[view + '-1'].ink[0].protectedPixels > 1000);
    assert.ok(report.issues.some(s => s.includes(view + '-1') && s.includes('protected region')));
  }
});

test('faint text on a flat background gets advice without changing the requested color', async t => {
  const { base, out, apply } = await setup(t);
  await writeFile(join(base, 'index.html'), html.replace('<head>', '<head><meta name="viewport" content="width=device-width">'));
  const rule = { selector: 'h1', style: { color: '#ffd966' }, keepColorOut: [.1, .7, .8, .1] };
  for (const keepColorOut of [[0,0,1,0], [.2,0,.9,1], [0,0,.1], {desktop:[.1,.1,.1,.1]}, null]) {
    await assert.rejects(apply([{ ...rule, keepColorOut }]), /keepColorOut/);
  }
  await assert.rejects(apply([{ selector: 'h1', text: 'Next', keepColorOut: rule.keepColorOut }]), /keepColorOut/);
  await apply([rule]);
  const report = JSON.parse(await readFile(join(out, 'EDIT-REPORT.json')));
  assert.equal(report.advice.length, 2, JSON.stringify(Object.values(report.local.states).map(s => s.ink)));
  const ink = report.local.states['desktop-0'].ink[0];
  assert.equal(ink.requested, '#ffd966');
  assert.equal(ink.flatColor, '#ffffff');
  assert.ok(ink.estimatedContrast > 1.3 && ink.estimatedContrast < 1.5);
});

test('passive text above a canvas is visible but a covered label and an inert button are not exposed', async t => {
  const { base, apply, out } = await setup(t);
  await writeFile(join(base, 'index.html'), `<meta name="viewport" content="width=device-width">
    <style>canvas{position:fixed;inset:0;width:100%;height:100%;background:white}
      main{position:relative;pointer-events:none}p{margin:0;height:80px}
      #cover{position:absolute;inset:80px 0 auto;height:80px;background:#888;pointer-events:none}
      #open{position:relative}</style>
    <canvas></canvas><main><p id="title">One</p><p id="caption">Two</p><div id="cover"></div>
    <button id="inert">Three</button></main><button id="open" onclick="document.querySelector('#panel').hidden=false">Open</button>
    <section hidden id="panel">Panel</section>
    <script>
      new MutationObserver(()=>{throw Error('Probe changed a passive caption')})
        .observe(document.querySelector('#title'),{attributes:true,attributeFilter:['style']});
    </script>`);
  const rules = ['#title', '#caption', '#inert'].map(selector => ({selector, text: 'Now', after: 1}));
  await assert.rejects(apply(rules), e => e.code === 2);
  const { issues } = JSON.parse(await readFile(join(out, 'EDIT-REPORT.json')));
  for (const view of ['desktop', 'mobile']) {
    assert.ok(issues.includes(view + '-1 #caption is not exposed after step 1'));
    assert.ok(issues.includes(view + '-1 #inert is not exposed after step 1'));
  }
  assert.ok(!issues.some(s => s.includes('#title')), JSON.stringify(issues));
  assert.ok(!issues.some(s => s.includes('Probe changed')), JSON.stringify(issues));
});

test('the same word edit preserves animation layers, accessible text and theme changes', async t => {
  const { base, out, apply } = await setup(t);
  const layers = ['Read', 'the', 'room'].map(word =>
    `<span class="segment"><i aria-hidden="true">` + word +
    `</i><b aria-hidden="true">` + word + `</b></span>`).join(' ');
  const source = `<!doctype html><html data-scheme="night"><body>
    <style>h1{color:#283747}h1 i{position:absolute;opacity:0}</style>
    <h1 aria-label="Read the room">` + layers + `</h1>
    <button id="open" onclick="document.documentElement.dataset.scheme='day'">Day</button>
    <button id="back" onclick="document.documentElement.dataset.scheme='night'">Night</button>
    <script>window.first = document.querySelector('h1 i')</script>`;
  await writeFile(join(base, 'index.html'), source);
  const manifest = JSON.parse(await readFile(join(base, 'ASSETS.json')));
  manifest.plan.steps = [{ click: '#open', waitMs: 160 }, { click: '#back', waitMs: 160 }];
  await writeFile(join(base, 'ASSETS.json'), JSON.stringify(manifest));
  const rule = { selector: 'h1', wordSelector: '.segment', matchText: 'Read the room',
    text: 'Field notes', style: { color: '#136a48' }, colorWhen: 'html[data-scheme="night"]', after: [0, 1, 2] };
  assert.equal(JSON.parse((await apply([rule])).stdout).status, 'PASS');
  const { local } = JSON.parse(await readFile(join(out, 'EDIT-REPORT.json')));
  for (const view of ['desktop', 'mobile']) {
    const states = [0, 1, 2].map(step => local.states[view + '-' + step]);
    assert.deepEqual(states.map(s => s.conditionalColors[0].active), [true, false, true]);
    assert.equal(states[1].conditionalColors[0].computed, 'rgb(40, 55, 71)');
    assert.ok(states[2].ink[0].matchingPixels > 3);
  }
  assert.equal(await readFile(join(out, 'index.html'), 'utf8'), source);
  const { server, url } = await serve(out);
  t.after(() => server.close());
  const browser = await chromium.launch();
  t.after(() => browser.close());
  const page = await browser.newPage();
  await page.goto(url);
  await page.getByRole('heading', { name: 'Field notes', exact: true }).waitFor({ timeout: 2400 });
  assert.equal(await page.evaluate(() => window.first === document.querySelector('h1 i')), true);
  assert.deepEqual(await page.locator('h1 i, h1 b').allTextContents(), ['Field','Field','notes','notes','','']);
  await page.locator('#open').click();
  assert.equal(await page.locator('h1').evaluate(n => getComputedStyle(n).color), 'rgb(40, 55, 71)');
  await page.locator('#back').click();
  assert.equal(await page.locator('h1').evaluate(n => getComputedStyle(n).color), 'rgb(19, 106, 72)');
});

test('word edits decline mixed content and stale labels, conditional colors require both states', async t => {
  const { base, out, apply } = await setup(t);
  const words = { selector: 'h1', matchText: 'High tide', text: 'Low water', wordSelector: '.word' };
  for (const bad of [{ matchText: '' }, { wordSelector: '' }, { text: 'Too many words' }, { lineSelector: '.line' }]) {
    await assert.rejects(apply([{ ...words, ...bad }]), /wordSelector|matchText/);
  }
  for (const colorWhen of ['.night, body', 'html{}', 'a:visited', '[style]', true]) {
    await assert.rejects(apply([{ selector:'h1', style:{ color:'#112233' }, colorWhen }]), /colorWhen/);
  }
  const block = '<span class="word">High</span> <span class="word">tide</span>';
  await writeFile(join(base, 'index.html'), html.replace('<h1>Original</h1>',
    '<h1>' + block + '<button>Go</button></h1><h2 aria-label="Wind">' + block +
    '</h2><h3><span class="word"><b>High</b><b>Other</b></span> <span class="word">tide</span></h3>'));
  await assert.rejects(apply([words, { ...words, selector: 'h2' }, { ...words, selector: 'h3' },
    { selector:'#open', colorWhen: '.night', style:{ color:'#112233' } }]), e => e.code === 2);
  const { issues } = JSON.parse(await readFile(join(out, 'EDIT-REPORT.json')));
  for (const key of ['h1', 'h2', 'h3', '#open']) assert.ok(issues.some(x => x.includes(key)), key);
  const { server, url } = await serve(out);
  t.after(() => server.close());
  const browser = await chromium.launch();
  t.after(() => browser.close());
  const page = await browser.newPage();
  await page.goto(url);
  await page.waitForTimeout(250);
  assert.deepEqual(await page.locator('h1,h2,h3').allTextContents(), ['High tideGo', 'High tide', 'HighOther tide']);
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
  await page.getByRole('button', {name:'Preview page'}).click();
  await page.locator('#open').click();
  assert.ok(await page.locator('#panel').isVisible());
});


test('Studio edits a direct label and keeps live nested controls and styles', async t => {
  const { base, apply } = await setup(t);
  await writeFile(join(base, 'index.html'), html.replace('>Open</button>', '>  Open  <span>7</span></button>'));
  const studio = await readFile(new URL('../skills/true-web-clone/assets/studio.js', import.meta.url), 'utf8');
  const { server, url } = await serve(base, { studio });
  t.after(() => server.close());
  const browser = await chromium.launch();
  t.after(() => browser.close());
  const page = await browser.newPage();
  page.setDefaultTimeout(3000);
  await page.goto(url);
  await page.locator('#open').click({ position: { x: 9, y: 10 } });
  const field = page.getByRole('textbox', { name: 'Text', exact: true });
  assert.ok(await field.isVisible(), 'direct label should be editable');
  assert.equal(await field.inputValue(), 'Open');
  await field.fill('Browse');
  assert.equal(await page.locator('#open').textContent(), '  Browse  7');
  await page.getByRole('button', { name: 'Undo' }).click();
  assert.equal(await page.locator('#open').textContent(), '  Open  7');
  await field.fill('Explore');
  const download = page.waitForEvent('download');
  await page.getByRole('button', { name: 'Export edits' }).click();
  const rules = JSON.parse(await readFile(await (await download).path(), 'utf8'));
  assert.deepEqual(rules, [{ selector: '#open', preserveChildren: true, matchText: 'Open', text: 'Explore' }]);
  await apply(rules);
});

test('an explicit early heading edit can reflow plain breaks before mobile line animation', async t => {
  const { base, out, apply } = await setup(t);
  const markup = `<!doctype html><meta name="viewport" content="width=device-width">
    <body><h1 aria-label="After the show">After <br>the <br>show</h1><p>Meet<br>again</p>
    <button id="open" onclick="document.querySelector('#panel').hidden=false">Open</button>
    <section hidden id="panel">Panel</section>
    <script type="module">
      const heading = document.querySelector('h1');
      if (innerWidth < 600) {
        const line = document.createElement('span');
        line.textContent = heading.innerText.replace(/\\s+/g, ' ').trim();
        heading.replaceChildren(line);
        heading.dataset.split = 'true';
      }
    </script>`;
  await writeFile(join(base, 'index.html'), markup);
  const rules = [
    { selector: 'h1', matchText: 'After the show', text: 'Night\nmarket', timing: 'before', after: [0,1] },
    { selector: 'p', matchText: 'Meet again', text: '见面 <b>Later</b>', timing: 'before' }
  ];
  await apply(rules);
  const report = JSON.parse(await readFile(join(out, 'EDIT-REPORT.json')));
  assert.deepEqual(report.issues, []);
  assert.equal(report.status, 'PASS');
  assert.equal(await readFile(join(base, 'index.html'), 'utf8'), markup);
  const preview = await serve(out);
  t.after(() => preview.server.close());
  const browser = await chromium.launch();
  t.after(() => browser.close());
  for (const width of [1440,390]) {
    const page = await browser.newPage({ viewport: { width, height: 844 } });
    await page.goto(preview.url);
    assert.equal(await page.locator('h1').innerText(), width === 390 ? 'Night market' : 'Night\nmarket');
    assert.equal(await page.getByRole('heading', { name: 'Night market' }).count(), 1);
    assert.equal(await page.locator('h1 br').count(), width === 390 ? 0 : 1);
    assert.equal(await page.locator('p').innerText(), '见面 <b>Later</b>');
    assert.equal(await page.locator('p b').count(), 0);
    await page.close();
  }
});

test('target hints identify plain heading breaks without flattening decorated or hydrated text', async t => {
  const browser = await chromium.launch();
  t.after(() => browser.close());
  const page = await browser.newPage();
  await page.setContent(`<!doctype html>
    <h1 aria-label="After the show">After<br>the show</h1>
    <p>Early<br class="wide">bird</p>
    <h4 id="day">Day<br>two</h4><p id="doors">Doors<br>open</p>`);
  const { targets } = await page.evaluate(inspectView, true);
  assert.deepEqual(targets.filter(x => x.edit?.timing).map(x => [x.selector, x.edit.matchText]), [
    ['h1', 'After the show'],
    ['#day', 'Day two'],
    ['#doors', 'Doors open']
  ]);
  await page.evaluate(() => { window.__next_f = []; });
  assert.ok(!(await page.evaluate(inspectView, true)).targets.some(x => x.edit?.timing));
});

test('an early break edit never flattens links, decorated breaks, controls or a different heading', async t => {
  const { base, out, apply } = await setup(t);
  const markup = `<!doctype html><body>
    <h2>Same<br><a href="/">words</a></h2><p>Same<br class="mobile">words</p>
    <button id="target">Same<br>words</button><h3>Other<br>words</h3>
    <h4>Same<br>words</h4><h5>Same<br>words</h5>
    <button id="open" onclick="document.querySelector('#panel').hidden=false">Open</button>
    <section hidden id="panel">Panel</section>`;
  await writeFile(join(base, 'index.html'), markup);
  const rules = ['h2','p','#target','h3','h4','h5'].map(selector =>
    ({ selector, text:'New heading', matchText:'Same words', timing:'before' }));
  delete rules[4].timing;
  delete rules[5].matchText;
  await assert.rejects(apply(rules), e => e.code === 2);
  const preview = await serve(out);
  t.after(() => preview.server.close());
  const browser = await chromium.launch();
  t.after(() => browser.close());
  const page = await browser.newPage();
  await page.goto(preview.url);
  await page.waitForTimeout(150);
  assert.equal(await page.locator('br').count(), 6);
  assert.equal(await page.locator('h2 a').textContent(), 'words');
  assert.doesNotMatch(await page.locator('body').innerText(), /New heading/);
});

test('a transparent scroll layer can leave passive text visible but still intercept a button', async t => {
  const { root, base, out, apply } = await setup(t);
  const markup = `<!doctype html><meta charset="utf-8">
    <button id="open" onclick="document.querySelector('#panel').hidden=false">Open</button>
    <section id="panel" hidden><h2>Old title</h2><button id="more">Read</button>
    <div id="glass" style="position:fixed;inset:0;z-index:2"></div></section>`;
  await writeFile(join(base, 'index.html'), markup);
  const title = { selector: 'h2', text: 'New title', after: 1 };
  await apply([title]);
  assert.equal(JSON.parse(await readFile(join(out, 'EDIT-REPORT.json'))).status, 'PASS');
  await assert.rejects(apply([{ selector:'#more', text:'Open story', after:1 }], join(root, 'blocked-button')),
    e => e.code === 2);
  await writeFile(join(base, 'index.html'), markup.replace('z-index:2','z-index:2;background:#fff'));
  const blocked = join(root, 'blocked-text');
  await assert.rejects(apply([title], blocked), e => e.code === 2);
  const report = JSON.parse(await readFile(join(blocked, 'EDIT-REPORT.json')));
  assert.ok(report.issues.some(s => s.includes('h2 is not exposed')));
});
