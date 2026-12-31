import assert from 'node:assert/strict';
import { execFile } from 'node:child_process';
import { mkdtemp, readFile, writeFile } from 'node:fs/promises';
import { createServer } from 'node:http';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { test } from 'node:test';
import { promisify } from 'node:util';
import { fileURLToPath } from 'node:url';

const cli = fileURLToPath(new URL('../skills/true-web-clone/scripts/clone.mjs', import.meta.url));
const json = async path => JSON.parse(await readFile(path, 'utf8'));

async function run(...args) {
  try {
    return { ...(await promisify(execFile)(process.execPath, [cli, ...args])), code: 0 };
  } catch (error) {
    return error;
  }
}

async function fixture(t, handle) {
  const server = createServer(handle);
  await new Promise(resolve => server.listen(0, '127.0.0.1', resolve));
  t.after(() => server.close());
  return { server, url: 'http://127.0.0.1:' + server.address().port };
}

test('clone both widths, click, scroll and replay after disconnecting the source', async t => {
  const root = await mkdtemp(join(tmpdir(), 'twc-'));
  const out = join(root, 'result');
  const requests = [];
  const { server, url } = await fixture(t, (req, res) => {
    requests.push(req.method + ' ' + req.url);
    if (req.url === '/demo/') {
      res.setHeader('Content-Type', 'text/html');
      return res.end(`<!doctype html><meta name="viewport" content="width=device-width">
        <title>Demo</title><link rel="stylesheet" href="${url}/color.css?v=1">
        <link rel="stylesheet" href="/color.css?v=2">
        <button onclick="document.querySelector('main').hidden=false;fetch('/late.json')">Open</button>
        <main hidden>Visible</main>
        <script>fetch('/write',{method:'POST'}).catch(()=>{})</script>`);
    }
    if (req.url.startsWith('/color.css')) {
      res.setHeader('Content-Type', 'text/css');
      return res.end(req.url.endsWith('1') ? 'body{height:300vh}' : 'main{background:teal;height:300px}');
    }
    if (req.url === '/late.json') return res.end('{}');
    res.writeHead(404).end();
  });
  const config = join(root, 'plan.json');
  await writeFile(config, JSON.stringify({
    url: url + '/demo/', ready: 'button', settleMs: 100, required: ['color.css?v=2', 'late.json'],
    steps: [{ click: 'button', expect: 'main:visible' }, { scroll: 600 }]
  }));
  const first = await run(config, '--out', out);
  assert.equal(first.code, 0, first.stderr + first.stdout);
  server.close();
  assert(!requests.some(entry => entry.startsWith('POST')));
  const manifest = await json(join(out, 'ASSETS.json'));
  assert.equal(manifest.assets.length, 4);
  assert.equal(new Set(manifest.assets.map(a => a.file)).size, 4);
  const verify = await json(join(out, 'VERIFY.json'));
  assert.equal(verify.status, 'PASS');
  assert.equal(verify.states.length, 6);
  assert(verify.states.every(s => s.diffRatio === 0));
  assert.equal(verify.states.filter(s => s.local.y === 600).length, 2);
  assert.match(await readFile(join(out, 'comparison.html'), 'utf8'), /mobile/);
  const replay = await run('--verify', out);
  assert.equal(replay.code, 0, replay.stderr + replay.stdout);
  const css = manifest.assets.find(a => a.url.endsWith('v=2'));
  await writeFile(join(out, css.file), 'main{background:red;height:300px}');
  const drift = await run('--verify', out);
  assert.equal(drift.code, 2);
  assert((await json(join(out, 'VERIFY.json'))).states.some(s => s.diffRatio > 0.1));
  assert.notEqual((await run(config, '--out', out)).code, 0);
  assert.match(await readFile(join(out, css.file), 'utf8'), /red/);
});

test('follow an asset redirect only through allowed origins', async t => {
  const root = await mkdtemp(join(tmpdir(), 'twc-redirect-'));
  const asked = [];
  const outside = await fixture(t, (req, res) => { asked.push(req.url); res.end('no'); });
  const cdn = await fixture(t, (req, res) => {
    if (req.url === '/lib') return res.writeHead(302, { Location: '/lib@2/main.js' }).end();
    if (req.url === '/lib@2/main.js') return res.writeHead(200, { 'Content-Type': 'text/javascript' })
      .end('document.querySelector("main").hidden = false');
    if (req.url === '/loop.js') return res.writeHead(302, { Location: '/loop.js' }).end();
    res.writeHead(404).end();
  });
  const { url } = await fixture(t, (req, res) => {
    if (req.url === '/away.js') return res.writeHead(302, { Location: outside.url + '/secret.js' }).end();
    if (req.url === '/signed.js') return res.writeHead(302, { Location: cdn.url + '/lib?token=a' }).end();
    res.writeHead(200, { 'Content-Type': 'text/html' }).end(`<h1>Atlas</h1><main hidden>Ready</main>
      <script src="${cdn.url}/lib"></script><script src="${cdn.url}/loop.js"></script>
      <script src="/away.js"></script><script src="/signed.js"></script>`);
  });
  const plan = join(root, 'plan.json');
  const out = join(root, 'result');
  await writeFile(plan, JSON.stringify({ url, origins: [cdn.url], ready: 'main:visible', settleMs: 50, steps: [] }));
  const result = await run(plan, '--out', out);
  assert.equal(result.code, 2, result.stderr + result.stdout);
  const { assets, failed } = await json(join(out, 'ASSETS.json'));
  assert.deepEqual(assets.map(a => a.url).sort(), [url + '/', cdn.url + '/lib'].sort());
  assert.deepEqual(failed.sort(), ['302 ' + url + '/away.js', '302 ' + url + '/signed.js', '302 ' + cdn.url + '/loop.js'].sort());
  assert.deepEqual(asked, []);
});

test('reject a challenge instead of calling two identical error pages a match', async t => {
  const { url } = await fixture(t, (_, res) => res.writeHead(429).end('Security check'));
  const out = join(await mkdtemp(join(tmpdir(), 'twc-')), 'result');
  const result = await run(url, '--out', out);
  assert.equal(result.code, 1);
  const verify = await json(join(out, 'VERIFY.json'));
  assert.equal(verify.status, 'BLOCKED');
  assert.match(verify.reason, /429/);
});

test('a missing visible state blocks the baseline even if the page contains canvas', async t => {
  const { url } = await fixture(t, (_, res) => res.end('<canvas></canvas><div hidden id="ready"></div>'));
  const root = await mkdtemp(join(tmpdir(), 'twc-'));
  const out = join(root, 'result');
  const plan = join(root, 'plan.json');
  await writeFile(plan, JSON.stringify({ url, ready: '#ready', timeoutMs: 1200 }));
  const result = await run(plan, '--out', out);
  assert.equal(result.code, 1);
  assert.match((await json(join(out, 'VERIFY.json'))).reason, /#ready/);
});

test('identical solid frames with a skipped stylesheet cannot pass', async t => {
  const { url } = await fixture(t, (_, res) => res.writeHead(200, { 'Content-Type': 'text/html' }).end(
    '<link rel="stylesheet" href="https://cdn.invalid/style.css"><canvas></canvas>'));
  const root = await mkdtemp(join(tmpdir(), 'twc-'));
  const plan = join(root, 'plan.json');
  const out = join(root, 'result');
  await writeFile(plan, JSON.stringify({ url, settleMs: 100 }));
  assert.equal((await run(plan, '--out', out)).code, 2);
  const { states, issues } = await json(join(out, 'VERIFY.json'));
  assert(states.every(s => s.diffRatio === 0));
  assert(issues.some(i => i.includes('solid-color')));
  assert(issues.some(i => i.includes('cdn.invalid')));
});

test('a URL alone discovers per-viewport behavior and replays the frozen actions offline', async t => {
  const root = await mkdtemp(join(tmpdir(), 'twc-'));
  const out = join(root, 'result');
  const nonce = 'n' + Date.now();
  const requests = [];
  const { server, url } = await fixture(t, (req, res) => {
    requests.push(req.url);
    if (req.url === '/') {
      res.setHeader('Content-Type', 'text/html');
      return res.end(`<!doctype html><meta name="viewport" content="width=device-width">
        <style>body{height:245vh}a:hover{background:black;color:white}
        @media(min-width:600px){button[aria-controls]{display:none}}
        @media(max-width:599px){details,a{display:none}}</style>
        <form><button aria-controls="nav" aria-expanded="false">Order</button></form>
        <button onclick="fetch('/unsafe')">Delete</button>
        <nav><a href="/elsewhere">About</a></nav>
        <button type="button" aria-expanded="false" aria-controls="${nonce}">Menu</button>
        <nav hidden id="${nonce}">Contact</nav>
        <details><summary>Hours</summary>Every day</details>
        <div id="loader" style="position:fixed;inset:0;background:black"></div>
        <script>
          setTimeout(()=>document.querySelector('#loader').remove(),1550);
          const trigger=document.querySelector('button[type=button]');
          trigger.onclick=()=>{
            trigger.setAttribute('aria-expanded','true');
            document.getElementById('${nonce}').hidden=false;
            fetch('/panel.json');
          };
          addEventListener('scroll',()=>{if(scrollY>1100)fetch('/deep.json')});
        </script>`);
    }
    if (req.url.endsWith('.json')) return res.end('{}');
    res.writeHead(404).end();
  });
  const capture = await run(url, '--out', out);
  assert.equal(capture.code, 0, capture.stderr + capture.stdout);
  server.close();
  const { plan } = await json(join(out, 'ASSETS.json'));
  assert(requests.includes('/panel.json') && requests.includes('/deep.json'));
  assert(!requests.includes('/unsafe') && !requests.includes('/elsewhere'));
  const desktop = plan.steps.filter(s => s.view === 'desktop');
  const mobile = plan.steps.filter(s => s.view === 'mobile');
  assert(desktop.some(s => s.hover) && !mobile.some(s => s.hover));
  assert(desktop.some(s => s.click) && mobile.some(s => s.click));
  assert(desktop.some(s => s.scroll > 1100) && mobile.some(s => s.scroll > 1100));
  const brief = await json(join(out, 'BRIEF.json'));
  assert(brief.views.mobile.attemptedControls.some(c => c.label === 'Menu'));
  assert(!JSON.stringify(brief.views.mobile).includes('Order'));
  const original = await readFile(join(out, 'evidence/source.json'));
  const file = join(out, 'index.html');
  const html = await readFile(file, 'utf8');
  await writeFile(file, html.replace("trigger.setAttribute('aria-expanded','true');", ''));
  const drift = await run('--verify', out);
  assert.equal(drift.code, 2, drift.stderr + drift.stdout);
  const check = await json(join(out, 'VERIFY.json'));
  assert(check.states.every(s => s.diffRatio === 0));
  assert(check.issues.some(i => i.includes('aria-expanded')));
  assert.deepEqual(await readFile(join(out, 'evidence/source.json')), original);
});

test('a short static page does not manufacture interactions', async t => {
  const { url } = await fixture(t, (_, res) => res.writeHead(200, { 'Content-Type': 'text/html' })
    .end('<meta name="viewport" content="width=device-width"><h1>Archive</h1>'));
  const out = join(await mkdtemp(join(tmpdir(), 'twc-')), 'result');
  const result = await run(url, '--out', out);
  assert.equal(result.code, 0, result.stderr);
  assert.equal((await json(join(out, 'VERIFY.json'))).states.length, 2);
  assert.deepEqual((await json(join(out, 'ASSETS.json'))).plan.steps, []);
});

test('explicit journeys opt into one recovery pass for observed media and replay all actions', async t => {
  const root = await mkdtemp(join(tmpdir(), 'twc-explicit-'));
  const plan = join(root, 'plan.json');
  const requested = [];
  const { url, server } = await fixture(t, (req, res) => {
    requested.push(req.url);
    if (req.url === '/') return res.writeHead(200, { 'Content-Type': 'text/html' }).end(`<!doctype html>
      <button>Open</button><aside hidden>Opened</aside>
      <script>
        document.querySelector('button').onclick=()=>{
          document.querySelector('aside').hidden=false;
          if(location.port !== '` + new URL(url).port + `'){
            new Image().src='/late.svg';
            new Image().src='/api/report.svg';
            new Image().src='/late.svg?private=1';
          }
        }
      </script>`);
    if (req.url === '/late.svg') return res.writeHead(200, { 'Content-Type': 'image/svg+xml' })
      .end('<svg xmlns="http://www.w3.org/2000/svg" width="8" height="8"/>');
    res.writeHead(404).end();
  });
  const input = { url, steps:[{ click:'button', exposed:'aside', waitMs:220 }], settleMs:180 };
  await writeFile(plan, JSON.stringify(input));
  assert.equal((await run(plan, '--out', join(root, 'no-opt-in'))).code, 2);
  assert.ok(!requested.includes('/late.svg'));
  await writeFile(plan, JSON.stringify({ ...input, recoverMedia:true }));
  const out = join(root, 'opt-in');
  const result = await run(plan, '--out', out);
  assert.equal(result.code, 2, result.stderr);
  assert.deepEqual(requested.filter(p => p !== '/'), ['/late.svg']);
  assert.deepEqual((await json(join(out, 'ASSETS.json'))).recovered, [url + '/late.svg']);
  const first = await json(join(out, 'evidence/first-local.json'));
  assert.ok(first.missing.includes('/late.svg'));
  const { local } = await json(join(out, 'VERIFY.json'));
  assert.ok(!local.missing.includes('/late.svg'));
  assert.ok(local.states['desktop-1'] && local.states['mobile-1']);
  assert.ok(local.missing.includes('/api/report.svg'));
  server.close();
});

test('one bounded pass recovers late public media, skips denied assets and stays offline on verify', async t => {
  const out = join(await mkdtemp(join(tmpdir(), 'twc-late-')), 'result');
  const calls = [];
  const { server, url } = await fixture(t, (req, res) => {
    calls.push(req.url);
    if (req.url === '/') {
      res.setHeader('Content-Type', 'text/html');
      return res.end(`<!doctype html><title>Async</title><h1>Studio</h1>
        <img src="/restricted.svg"><script>
        if (location.port !== '${new URL(url).port}') {
          new Image().src = '/art.svg';
          fetch('/api/check').catch(()=>{});
        }
        </script>`);
    }
    if (req.url === '/art.svg') return res.writeHead(200, { 'Content-Type': 'image/svg+xml' })
      .end('<svg xmlns="http://www.w3.org/2000/svg" width="8" height="8"><circle r="4"/></svg>');
    res.writeHead(403).end();
  });
  const first = await run(url, '--out', out);
  assert.equal(first.code, 2, first.stderr);
  const { assets, recovered } = await json(join(out, 'ASSETS.json'));
  assert.equal(calls.filter(path => path === '/restricted.svg').length, 2);
  assert(!calls.includes('/api/check'));
  assert.deepEqual(recovered, [url + '/art.svg']);
  assert.equal(assets.filter(a => a.url === url + '/art.svg').length, 1);
  const check = await json(join(out, 'VERIFY.json'));
  assert(check.issues.every(msg => !msg.includes('art.svg')));
  assert(check.issues.some(msg => msg.includes('403')));
  server.close();
  const replay = await run('--verify', out);
  assert.equal(replay.code, 2, replay.stderr);
  assert.deepEqual((await json(join(out, 'ASSETS.json'))).recovered, recovered);
});

test('record nested requests started while earlier downloads drain', async t => {
  const root = await mkdtemp(join(tmpdir(), 'twc-chain-'));
  const { url } = await fixture(t, (req, res) => {
    if (req.url !== '/') return setTimeout(() => res.end('{}'), 350);
    res.writeHead(200, { 'Content-Type': 'text/html' }).end(`<h1>Atlas</h1>
      <script>fetch('/first.json').then(()=>fetch('/second.json')).then(()=>fetch('/last.json'))</script>`);
  });
  const plan = join(root, 'plan.json');
  await writeFile(plan, JSON.stringify({ url, settleMs: 10, steps: [] }));
  const out = join(root, 'result');
  const first = await run(plan, '--out', out);
  assert.equal(first.code, 0, first.stderr);
  assert((await json(join(out, 'ASSETS.json'))).assets.some(a => a.url.endsWith('/last.json')));
});

test('wait for an unlabelled splash screen before selecting interactions', async t => {
  const { url } = await fixture(t, (_, res) => res.writeHead(200, { 'Content-Type': 'text/html' })
    .end(`<!doctype html><meta name="viewport" content="width=device-width">
      <style>body{background:linear-gradient(45deg,navy,orange);height:90vh}</style>
      <canvas height="10"></canvas><details><summary>Hours</summary>Open</details>
      <div id="start" style="position:fixed;inset:0;display:grid;place-items:center;background:white">A</div>
      <script>setTimeout(()=>document.querySelector('#start').remove(),2500)</script>`));
  const out = join(await mkdtemp(join(tmpdir(), 'twc-intro-')), 'result');
  const first = await run(url, '--out', out);
  assert.equal(first.code, 0, first.stderr);
  const plan = (await json(join(out, 'ASSETS.json'))).plan;
  assert.equal(plan.steps.filter(s => s.kind === 'details').length, 2);
});

test('separate untested controls from attempted ones, then focus on an observed panel', async t => {
  const root = await mkdtemp(join(tmpdir(), 'twc-coverage-'));
  const id = 'answer' + Date.now();
  const { url } = await fixture(t, (_, res) => res.writeHead(200, { 'Content-Type': 'text/html' })
    .end(`<!doctype html><meta name="viewport" content="width=device-width">
     <details><summary>A</summary>First panel</details>
     <details><summary id="${id}">B</summary>Second panel</details>`));
  const config = join(root, 'plan.json');
  const first = join(root, 'first');
  await writeFile(config, JSON.stringify({ url, settleMs: 20 }));
  assert.equal((await run(config, '--out', first)).code, 0);
  const brief = await json(join(first, 'BRIEF.json'));
  assert.equal(brief.sampledStatus, 'PASS');
  assert.deepEqual(brief.views.mobile.attemptedControls.map(c => c.label), ['A']);
  const [target] = brief.views.mobile.untestedControls;
  assert.equal(target.label, 'B');
  const second = join(root, 'second');
  await writeFile(config, JSON.stringify({ url, settleMs: 20, focus: { mobile: target.selector } }));
  assert.equal((await run(config, '--out', second)).code, 0);
  const after = await json(join(second, 'BRIEF.json'));
  assert.deepEqual(after.views.desktop.attemptedControls.map(c => c.label), ['A']);
  assert.deepEqual(after.views.mobile.attemptedControls.map(c => c.label), ['B']);
  assert.deepEqual(after.views.mobile.untestedControls.map(c => c.label), ['A']);
  await writeFile(config, JSON.stringify({ url, settleMs: 20, focus: { desktop: '#not-present' } }));
  assert.equal((await run(config, '--out', join(root, 'missing'))).code, 1);
});

test('a known excluded tracker stays visible in the audit while an unrecorded failure still blocks a pass', async t => {
  const out = join(await mkdtemp(join(tmpdir(), 'twc-track-')), 'result');
  const { server, url } = await fixture(t, (_, res) => {
    res.writeHead(200, { 'Content-Type': 'text/html' });
    res.end(`<h1>Archive</h1><script>
      const script = document.createElement('script');
      script.src = 'https://www.googletagmanager.com/gtm.js';
      document.head.appendChild(script);
    </script>`);
  });
  const first = await run(url, '--out', out);
  assert.equal(first.code, 0, first.stderr);
  server.close();
  const report = await json(join(out, 'VERIFY.json'));
  assert(report.local.excluded.some(e => e.includes('googletagmanager.com')));
  const index = join(out, 'index.html');
  const source = await readFile(index, 'utf8');
  await writeFile(index, source.replace('www.googletagmanager.com', 'static.cloudflareinsights.com'));
  assert.equal((await run('--verify', out)).code, 2);
});
