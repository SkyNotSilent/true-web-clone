import { test } from 'node:test';
import assert from 'node:assert/strict';
import { execFile } from 'node:child_process';
import { createServer } from 'node:http';
import { mkdtemp, readFile, writeFile, rm } from 'node:fs/promises';
import { tmpdir } from 'node:os';
import { fileURLToPath } from 'node:url';
import { join } from 'node:path';
import { promisify } from 'node:util';
import { serve } from '../skills/true-web-clone/scripts/serve.mjs';

const scripts = fileURLToPath(new URL('../skills/true-web-clone/scripts/', import.meta.url));
const cli = async (name, ...args) => {
  const run = promisify(execFile);
  try {
    return { ...await run(process.execPath, [join(scripts, name + '.mjs'), ...args]), code: 0 };
  } catch (error) {
    return error;
  }
};
const json = async path => JSON.parse(await readFile(path, 'utf8'));
const put = (path, value) => writeFile(path, JSON.stringify(value));
async function temp(t) {
  const root = await mkdtemp(join(tmpdir(), 'twc-motion-'));
  t.after(() => rm(root, { recursive: true, force: true }));
  return root;
}
async function source(t, html, settings) {
  const root = await temp(t);
  const server = createServer((req, res) => {
    if (req.url === '/') res.writeHead(200, { 'Content-Type': 'text/html' }).end(html);
    else res.writeHead(404).end();
  });
  await new Promise(resolve => server.listen(0, '127.0.0.1', resolve));
  t.after(() => server.close());
  const plan = join(root, 'plan.json'), out = join(root, 'capture');
  const url = 'http://127.0.0.1:' + server.address().port + '/';
  await put(plan, { url, timeoutMs: 3000, settleMs: 150, ...settings });
  return { root, plan, out, server };
}

test('keep byte-counted React data intact across script chunks while mapping real URLs', async t => {
  const root = await temp(t);
  const url = 'https://illustration.test/';
  const stream = '6:T' + Buffer.byteLength('Title→' + url + url + 'image').toString(16) + ',Title→' + url;
  const opaque = '<script nonce="demo">self.__next_f.push([1,' + JSON.stringify(stream) + '])</script>' +
    '<script>self.__next_f.push([1,"' + url + 'image"])</script>';
  const copy = '<p>See [' + url + 'help] for details</p>' +
    '<textarea>Example <img src="' + url + 'a"></textarea>';
  const html = '<head><title>' + url + 'press</title></head><body><img title="1 > 0" src="' + url + 'a">' +
    copy + opaque + '<script>fetch("' + url + 'b")</script><style>.bg{background:url(' + url + 'c)}</style></body>';
  await put(join(root, 'ASSETS.json'), { plan: { url, origins: [] }, assets: [
    { file: 'index.html', url, type: 'text/html' }
  ] });
  await writeFile(join(root, 'index.html'), html);
  const preview = await serve(root);
  t.after(() => preview.server.close());
  const body = await (await fetch(preview.url)).text();
  assert.ok(body.includes(opaque), 'serialized payload was rewritten');
  assert.ok(body.includes(copy), 'rewriting displayed links makes hydration text differ');
  assert.ok(body.includes('<title>' + url + 'press</title>'));
  assert.ok(body.includes('src="' + preview.url + 'a"'));
  assert.ok(body.includes('fetch("' + preview.url + 'b")'));
  assert.ok(body.includes('background:url(' + preview.url + 'c)'));
});

test('wait for the rendered target, then capture and edit the visible responsive copy', async t => {
  const text = 'New issue';
  const { root, out, plan, server } = await source(t, `<!doctype html>
    <meta name="viewport" content="width=device-width">
    <style>.small{display:none}@media(max-width:650px){.small{display:block}.wide{display:none}}</style>
    <p class="small">Original</p><p class="wide">Original</p>
    <button onclick="document.querySelector('aside').hidden=false">Open</button>
    <aside hidden><h2>Headline</h2></aside>`, {
    ready: 'p', steps: [{ click: 'button', expect: 'aside', waitMs: 200 }]
  });
  const original = await cli('clone', plan, '--out', out);
  assert.equal(original.code, 0, original.stderr + original.stdout);
  server.close();
  const rules = join(root, 'edits.json'), variant = join(root, 'new-version');
  await put(rules, [
    { selector: 'p', visibleOnly: true, text, style: { color: '#107040' } },
    { selector: 'aside h2', after: 1, text: 'Inside' }
  ]);
  const edit = await cli('edit', out, rules, '--out', variant);
  assert.equal(edit.code, 0, edit.stderr + edit.stdout);
  const report = await json(join(variant, 'EDIT-REPORT.json'));
  assert.equal(report.local.states['desktop-1'].text, report.local.states['mobile-1'].text);
  // Chromium inserts a blank line after the paragraph in innerText.
  assert.equal(report.local.states['mobile-1'].text, (text + '\n\nOpen\nInside').length);
  assert.equal(report.local.states['mobile-0'].text, (text + '\n\nOpen').length);
});

test('a virtual scene must respond to wheel and touch even when scrollY stays zero', async t => {
  const { plan, out, server } = await source(t, `<!doctype html>
    <meta name="viewport" content="width=device-width"><style>
    body { overflow:hidden; touch-action:none; margin:0 }
    main { width:100vw; height:100vh; background:#ffa300; }
    main.show { background:#2845fe }
    </style>
    <main>Archive</main><script>
    for(const event of ['wheel','touchmove'])addEventListener(event,()=>document.querySelector('main').classList.add('show'));
    </script>`, { experience: true, steps: [
      { wheel: 430, view: 'desktop', expect: '.show', waitMs: 300 },
      { swipe: [.5, .8, .5, .22], view: 'mobile', expect: '.show', waitMs: 300 }
    ] });
  const result = await cli('clone', plan, '--out', out);
  assert.equal(result.code, 0, result.stderr + result.stdout);
  server.close();
  const report = await json(join(out, 'VERIFY.json'));
  for (const id of ['desktop-1', 'mobile-1']) {
    const { source, local } = report.states.find(s => s.id === id);
    assert.equal(local.y, 0);
    assert.ok(source.trace.frames.length >= 3);
    assert.ok(local.trace.peak > .9);
  }
  assert.match(await readFile(join(out, 'experience.html'), 'utf8'), /Replay/);
  const html = join(out, 'index.html');
  await writeFile(html, (await readFile(html, 'utf8')).replace("['wheel','touchmove']", '[]'));
  const frozen = await cli('clone', '--verify', out);
  assert.equal(frozen.code, 2);
  assert.ok((await json(join(out, 'VERIFY.json'))).issues.some(s => /response|motion|action failed/.test(s)));
});

test('edit a leaf before animation splitting, then verify the animated words and late panel', async t => {
  const { root, out, plan, server } = await source(t, `<!doctype html>
    <meta name="viewport" content="width=device-width">
    <h2>Morning news</h2><h2>Other</h2><button>Open</button>
    <script>
      document.addEventListener('DOMContentLoaded', () => {
        const title = document.querySelector('h2');
        const parts = title.textContent.split(' ');
        title.textContent = '';
        for (const part of parts) {
          const span = document.createElement('span');
          span.textContent = part + ' ';
          title.append(span);
        }
      });
      document.querySelector('button').onclick = () => setTimeout(() => {
        document.body.insertAdjacentHTML('beforeend','<aside><h3>Title</h3></aside>');
      }, 80);
    </script>`, {
    steps: [{ view: 'desktop', hover: 'button', waitMs: 50 }, { click: 'button', expect: 'aside h3', waitMs: 180 }]
  });
  const original = await cli('clone', plan, '--out', out);
  assert.equal(original.code, 0, original.stderr + original.stdout);
  server.close();
  const rules = join(root, 'edits.json'), variant = join(root, 'update');
  await put(rules, [
    { selector: 'h2', matchText: 'Morning news', timing: 'before', text: 'Late edition', style: { color: '#123456' } },
    { selector: 'aside h3', after: { desktop: 2, mobile: 1 }, text: 'Details' }
  ]);
  const edit = await cli('edit', out, rules, '--out', variant);
  assert.equal(edit.code, 0, edit.stderr + edit.stdout);
  const report = await json(join(variant, 'EDIT-REPORT.json'));
  assert.equal(report.local.states['desktop-2'].text, report.local.states['mobile-1'].text);
  const wrong = join(root, 'early');
  await put(rules, [{ selector: 'aside h3', text: 'Details', after: 9 }]);
  const missing = await cli('edit', out, rules, '--out', wrong);
  assert.equal(missing.code, 2);
  assert.ok((await json(join(wrong, 'EDIT-REPORT.json'))).issues.some(v => v.includes('never reached')));
});

test('a transient effect can disappear despite an identical final frame and unrelated background motion', async t => {
  const { out, plan, server } = await source(t, `<!doctype html>
    <meta name="viewport" content="width=device-width">
    <style>
      body{margin:0}
      button{border:0;background:#ff9401;width:100vw;height:45vh;display:block}
      aside{height:46vh;animation:blink 550ms infinite alternate linear}
      @keyframes blink{from{background:#222}to{background:#eee}}
    </style>
    <button>Preview</button><aside></aside><script>
      document.querySelector('button').onclick = e => {
        e.target.style.background='#2138ff';
        setTimeout(()=> e.target.style.background='', 650);
      };
    </script>`, { steps: [{ click: 'button', region: [.02, .02, .94, .34], motion: true, waitMs: 1250 }] });
  await cli('clone', plan, '--out', out);
  server.close();
  const first = await json(join(out, 'VERIFY.json'));
  assert.equal(first.states.find(s => s.id === 'desktop-1').source.trace.end, 0);
  assert.ok(first.states.find(s => s.id === 'mobile-1').source.trace.peak > .9);
  const html = join(out, 'index.html');
  await writeFile(html, (await readFile(html, 'utf8')).replace('#2138ff', '#ff9401'));
  const frozen = await cli('clone', '--verify', out);
  assert.equal(frozen.code, 2);
  const report = await json(join(out, 'VERIFY.json'));
  for (const view of ['desktop','mobile']) assert.ok(report.issues.some(s => s.includes(view + '-1') && s.includes('motion')));
  assert.equal(report.local.states['desktop-1'].trace.peak, 0);
});

test('a computed color alone cannot pass when blending changes the visible ink', async t => {
  const { root, out, plan, server } = await source(t, '<!doctype html>' +
    '<meta name="viewport" content="width=device-width"><style>body{background:white}h1{color:white;mix-blend-mode:difference;font-size:52px}</style>' +
    '<h1>Edition</h1>', { steps: [] });
  const result = await cli('clone', plan, '--out', out);
  assert.equal(result.code, 0, result.stderr + result.stdout);
  server.close();
  const rules = join(root, 'edits.json'), variant = join(root, 'alternative');
  await put(rules, [{ selector: 'h1', text: 'Reprint', style: { color: '#3366bb' } }]);
  const edit = await cli('edit', out, rules, '--out', variant);
  assert.equal(edit.code, 2);
  const report = await json(join(variant, 'EDIT-REPORT.json'));
  assert.ok(report.issues.some(s => s.includes('painted')));
  for (const view of ['desktop', 'mobile']) {
    const probe = report.local.states[view + '-0'].ink[0];
    assert.equal(probe.computed, 'rgb(51, 102, 187)');
    assert.equal(probe.matchingPixels, 0);
    assert.ok(probe.effects.includes('difference'));
    assert.equal(probe.backgroundHint, '#ffffff');
  }
  const corrected = join(root, 'corrected');
  await put(rules, [{ selector: 'h1', text: 'Reprint', style: { color: '#3366bb' }, differenceBackdrop: '#ffffff' }]);
  const retry = await cli('edit', out, rules, '--out', corrected);
  assert.equal(retry.code, 0, retry.stderr + retry.stdout);
  const painted = await json(join(corrected, 'EDIT-REPORT.json'));
  assert.ok(painted.local.states['desktop-0'].ink[0].matchingPixels > 100);
  assert.ok(painted.local.states['mobile-0'].ink[0].matchingPixels > 100);
});

test('reject unknown or unexercised input instead of recording a silent wait', async () => {
  const { validateSteps } = await import('../skills/true-web-clone/scripts/experience.mjs');
  for (const step of [
    { swipe: [0,0,0,1] }, { wheeel: 400 }, { wheel: 0 }, { drag: [0,-1,1,1] },
    { move: [0,1,2] }, { waitMs: -4 }, { click: 'a', scroll: 6 }, { motion: 'yes' },
    { region: [0,.7,.3,.35] }, { exposed: '' }, { view: 'laptop', click: 'button' },
    { still:'true' }, { still:true, click:'button' }, { still:true, motion:true }, { during:'' }
  ]) assert.throws(() => validateSteps({ steps: [step] }));
  assert.throws(() => validateSteps({ declaredMedia: 'no', steps: [] }));
  assert.throws(() => validateSteps({ recoverMedia: 'no', steps: [] }));
  assert.throws(() => validateSteps({ entranceMs: -3, steps: [] }));
  for (const caption of [null, {}, '.title', { selector:' ' }, { selector:'p', when:'start' },
    { selector:'h1', force:true }]) {
    assert.throws(() => validateSteps({ steps: [{ caption }] }));
  }
  for (const travel of [null, { x: 5 }, { selector: '.hero', x: 0 }, { selector: '#id', x: 1, y: 2 },
    { selector: '#id', x: 1, center: 'yes' }, { selector: '#id', x: 1, from: 5 }]) {
    assert.throws(() => validateSteps({ steps: [{ wheel: 320, travel }] }));
  }
  validateSteps({ steps: [{ click: 'button', travel: { selector: '#card', x: 24, center: true } }] });
  for (const step of [{ hold: [.4,.5,80] }, { hold: [2,.5,500] }, { videoSelector: 'video' },
    { video: 2, videoSelector: '' }, { textureVideo: -1 }, {textureVideo: 'true'},
    { click:'div', whileHeld:'div' }, { startOn:'div' }, { hold:[.2,.2,500], whileHeld:'' }]) {
    assert.throws(() => validateSteps({ steps: [step] }));
  }
  const plan = { steps: [{ move: [0.5,0.7] }, { swipe: [.7,.5,.3,.5], view:'mobile' }] };
  validateSteps(plan);
  assert.equal(plan.experience, true);
});

test('caption checks see passive text without changing styles or treating a label as an input', async t => {
  const { plan, out } = await source(t, `<!doctype html><meta name="viewport" content="width=device-width">
    <style>
      body{margin:0}canvas{position:fixed;inset:0;width:100%;height:100%;background:#236}
      main{position:relative;pointer-events:none;color:white}
      p{margin:0;height:48px;line-height:48px}button{position:relative}
      .over{position:absolute;top:48px;left:0;width:100%;height:48px;background:#486}
      .stack{position:absolute;inset:0}.stack p{opacity:0}
      .mask{height:36px;overflow:hidden}.mask p{transform:translateY(-100%)}
    </style><canvas></canvas>
    <main><p id="visible"><span>A passive heading</span></p><p id="blocked">Covered</p>
      <div class="over"></div><button id="inert">Pretend action</button>
      <p id="short" hidden>One moment</p>
      <div class="stack"><p><span>Faded out</span></p></div>
      <div class="mask"><p id="clipped">Not visible</p></div></main>
    <button id="go">Reveal</button>
    <script>
      new MutationObserver(()=>{throw Error('Caption probe changed the page')})
        .observe(document.querySelector('main'),{subtree:true,attributes:true,attributeFilter:['style']});
      document.querySelector('#go').onclick=()=>{
        const node=document.querySelector('#short');
        node.hidden=false;setTimeout(()=>node.hidden=true,720);
      }
    </script>`, { steps: [
      { click:'#go', caption:{selector:'#short',when:'during'}, waitMs:1000 },
      { caption:{selector:'#visible'}, exposed:'#visible', waitMs:100 },
      { caption:{selector:'#blocked'}, waitMs:100 },
      { caption:{selector:'#inert',when:'during'}, waitMs:120 },
      { caption:{selector:'#clipped'}, waitMs:120 }
    ] });
  const result = await cli('clone', plan, '--out', out);
  assert.equal(result.code, 2, result.stderr + result.stdout);
  const report = await json(join(out, 'VERIFY.json'));
  for (const side of [report.source, report.local]) {
    assert.deepEqual(side.errors, []);
    for (const view of ['desktop', 'mobile']) {
      const frames = side.states[view + '-1'].trace.frames;
      assert.ok(frames.some(f => f.ms >= 0 && f.caption));
      assert.equal(frames.at(-1).caption, false);
      assert.equal(side.states[view + '-2'].trace.frames.at(-1).caption, true);
      assert.deepEqual(side.gaps.filter(g => g.startsWith(view)), [
        view + '-2 target not exposed in viewport',
        view + '-3 caption not visible at the end',
        view + '-4 caption never visible during sampled action',
        view + '-5 caption not visible at the end'
      ]);
    }
  }
});

test('caption visibility respects inset clips on a cover, its ancestors and the text itself', async t => {
  const { captionVisible, launch } = await import('../skills/true-web-clone/scripts/experience.mjs');
  const browser = await launch({});
  t.after(() => browser.close());
  const page = await browser.newPage({ viewport: { width: 390, height: 844 }, isMobile: true });
  const cdp = await page.context().newCDPSession(page);
  await page.setContent(`<meta name="viewport" content="width=device-width">
    <style>
      body{margin:0}p{margin:0;line-height:60px;pointer-events:none}
      aside,aside div{position:fixed;inset:0;pointer-events:none}
      aside div{background:black}
    </style>
    <p>New season</p><aside><div></div></aside>`);
  const probe = () => captionVisible(page, cdp, 'p');
  const clip = (selector, value) => page.locator(selector).evaluate((n, value) => n.style.clipPath = value, value);
  assert.equal(await probe(), false);
  await clip('aside', 'inset(0 0 100% 0)');
  assert.equal(await probe(), true);
  await clip('aside', 'inset(0 0 10%)');
  assert.equal(await probe(), false);
  await clip('aside div', 'inset(0 40%)');
  assert.equal(await probe(), true);
  await clip('p', 'inset(40px)');
  assert.equal(await probe(), false);
  await clip('p', 'inset(2px 3px 4px 1%)');
  assert.equal(await probe(), true);
});

test('sample more than one word through faint decoration but reject a solid cover', async t => {
  const { captionVisible, launch } = await import('../skills/true-web-clone/scripts/experience.mjs');
  const browser = await launch({});
  t.after(() => browser.close());
  const page = await browser.newPage();
  const cdp = await page.context().newCDPSession(page);
  await page.setContent(`<style>
    body,p{margin:0}p{pointer-events:none}span{display:inline-block;width:130px;line-height:50px}
    canvas,aside{position:fixed;inset:0;pointer-events:none;background:#000}
    canvas{width:100%;height:100%;opacity:.08}aside{width:128px}
  </style><p><span>Local</span><span>studio</span><span>guide</span></p><canvas></canvas><aside></aside>`);
  const visible = () => captionVisible(page, cdp, 'p');
  assert.equal(await visible(), true);
  await page.locator('aside').evaluate(n => n.style.width = '100%');
  assert.equal(await visible(), false);
  await page.locator('aside').evaluate(n => n.remove());
  await page.locator('canvas').evaluate(n => n.style.opacity = '0.96');
  assert.equal(await visible(), false);
  await page.locator('canvas').evaluate(n => n.style.cssText = 'opacity:0.08;backdrop-filter:blur(20px)');
  assert.equal(await visible(), false);
});

test('suggest word groups for stacked labels and inline reveals without guessing at controls', async t => {
  const { launch } = await import('../skills/true-web-clone/scripts/experience.mjs');
  const { inspectView } = await import('../skills/true-web-clone/scripts/discover.mjs');
  const browser = await launch({});
  t.after(() => browser.close());
  const page = await browser.newPage();
  const stacked = '<span class="piece"><i>Cold</i><b>Cold</b></span> <span class="piece"><i>air</i><b>air</b></span>';
  await page.setContent(`<style>i{position:absolute;opacity:0}</style>
    <h1 id="label" aria-label="Cold air">` + stacked + `</h1>
    <p id="passive" style="pointer-events:none"><span><b class="slice">First</b></span> <span><b class="slice">light</b></span></p>
    <button aria-label="Cold air">` + stacked + `</button>
    <p id="bad" aria-label="Cold air">` + stacked.replace('Cold', 'Warm') + `</p>`);
  const { targets } = await page.evaluate(inspectView, true);
  const words = targets.filter(n => n.edit?.wordSelector);
  assert.deepEqual(words.map(n => n.edit), [
    { wordSelector: '.piece', matchText: 'Cold air' }, { wordSelector: '.slice', matchText: 'First light' }
  ]);
  assert.ok(words.every(n => !n.selector.includes('aria-label')), 'selector must survive accessible-name changes');
});

test('check a paused area separately from a changing label and a covered intermediate state', async t => {
  const { plan, out } = await source(t, `<!doctype html><meta name="viewport" content="width=device-width">
    <style>body{margin:0}main{height:55vh;background:#123;animation:change .38s infinite alternate}
    @keyframes change{to{background:#def}}.paused{animation-play-state:paused}
    aside{height:25vh;overflow:hidden}span:not([hidden]){display:block;width:max-content}#masked{transform:translateY(40vh)}</style>
    <main></main><button>Pause</button><aside><span id="message" hidden>Stopped</span><span id="masked">Hidden</span></aside>
    <script>document.querySelector('button').onclick=()=>{
      document.querySelector('button').textContent='Paused';
      if (innerWidth > 600) document.querySelector('main').classList.add('paused');
      const badge=document.querySelector('#message');
      setTimeout(()=>badge.hidden=false,80);
      setTimeout(()=>badge.hidden=true,810)
    }</script>`, { steps: [
      { view:'desktop', click:'button', during:'#message', waitMs:1100 },
      { view:'desktop', still:true, region:[.05,.05,.9,.4], waitMs:680 },
      { view:'mobile', click:'button', expect:'button:text-is("Paused")', waitMs:1100 },
      { view:'mobile', still:true, during:'#masked', region:[.05,.05,.9,.4], waitMs:680 }
    ] });
  const result = await cli('clone', plan, '--out', out);
  assert.equal(result.code, 2, result.stderr + result.stdout);
  const report = await json(join(out, 'VERIFY.json'));
  for (const side of [report.source, report.local]) {
    assert.deepEqual(side.gaps.filter(g => g.startsWith('desktop-')), []);
    assert.ok(side.states['desktop-1'].trace.frames.some(f => f.observed));
    assert.equal(side.states['desktop-1'].trace.frames.at(-1).observed, false);
    assert.ok(!side.gaps.some(g => g.startsWith('mobile-1')));
    assert.ok(side.gaps.some(g => g.includes('mobile-2') && g.includes('not still')));
    assert.ok(side.gaps.some(g => g.includes('mobile-2') && g.includes('during')));
  }
});

test('diagnose split words on an animated label without flattening nodes or guessing at links', async t => {
  const { plan, out, root, server } = await source(t, `<!doctype html><meta name="viewport" content="width=device-width">
    <h1><span class="word">New ideas</span><span class="word">Old concepts</span></h1><a href="#other">More ideas</a>
    <script>document.addEventListener('DOMContentLoaded',()=>{
      for(const el of document.querySelectorAll('.word,a')){
        el.ariaLabel=el.textContent;
        el.innerHTML=el.textContent.split(' ').map(x=>'<i aria-hidden="true">'+x+'</i>').join(' ');
      }
    })</script>`, { steps:[] });
  const result = await cli('clone', plan, '--out', out);
  assert.equal(result.code, 0, result.stderr + result.stdout);
  server.close();
  const rules = join(root, 'rules.json'), failed = join(root, 'try'), done = join(root, 'corrected');
  const change = {selector:'.word', matchText:'New ideas', text:'One more thought'};
  await put(rules, [change, {selector:'a', matchText:'More ideas', text:'Read on'}]);
  assert.equal((await cli('edit', out, rules, '--out', failed)).code, 2);
  const { suggestions } = await json(join(failed, 'EDIT-REPORT.json'));
  assert.ok(suggestions.some(s => s.selector === '.word' && s.timing === 'before' && s.matchText === 'New ideas'));
  assert.ok(!suggestions.some(s => s.selector === 'a' && s.timing));
  await put(rules, [{ ...change, timing:'before' }]);
  const updated = await cli('edit', out, rules, '--out', done);
  assert.equal(updated.code, 0, updated.stderr + updated.stdout);
});

test('a sustained press changes the scene and releases on desktop and touch', async t => {
  const { plan, out } = await source(t, `<!doctype html><meta name="viewport" content="width=device-width">
    <style>body{margin:0}main{height:95vh;background:#e89;touch-action:none;user-select:none}</style>
    <main>Hold<span hidden>Playing</span></main><script>
    const surface=document.querySelector('main');
    let timer;
    const statusLabel=document.querySelector('span');
    surface.onpointerdown = () => { timer=setTimeout(()=>{surface.style.background='navy';statusLabel.hidden=false},200); };
    surface.onpointerup = () => { clearTimeout(timer);surface.style.background='';statusLabel.hidden=true };
    </script>`, { steps: [{ hold: [.4, .6, 1050], startOn:'main', whileHeld:'span', motion: true, waitMs: 300 }] });
  const result = await cli('clone', plan, '--out', out);
  assert.equal(result.code, 0, result.stderr + result.stdout);
  const report = await json(join(out, 'VERIFY.json'));
  for (const side of [report.source, report.local]) for (const view of ['desktop','mobile']) {
    const { trace } = side.states[view + '-1'];
    assert.equal(trace.action, 'hold');
    const held = trace.frames.find(f => f.pointer?.down);
    assert.ok(held, 'the press must be visible in the sampled trace');
    assert.ok(Math.abs(held.pointer.x - .4) < .01 && Math.abs(held.pointer.y - .6) < .01);
    assert.equal(trace.frames.at(-1).pointer?.down ?? false, false);
    assert.ok(!trace.frames.some(f => f.ms < 0 && f.pointer));
    assert.ok(trace.frames.some(f => f.pointer?.down && f.heldState));
    assert.equal(trace.frames.at(-1).heldState, false);
    assert.ok(trace.peak > .8);
    assert.equal(trace.end, 0);
  }
});

test('a moving background cannot stand in for a pressed state or authorize a covered gesture', async t => {
  const { plan, out } = await source(t, `<!doctype html><meta name="viewport" content="width=device-width">
    <style>main,aside{position:fixed;inset:0}aside{background:orange;animation:fade .2s infinite alternate}
    @keyframes fade{to{background:navy}}</style>
    <main>Press here</main><aside>Overlay</aside><span hidden>Never shown</span>
    <script>document.onpointerdown=()=>document.querySelector('main').remove()</script>`, { steps: [
      { view:'desktop', hold:[.4,.5,500], startOn:'main', expect:'main', waitMs:100 },
      { view:'mobile', hold:[.4,.5,650], whileHeld:'span', waitMs:120 }
    ] });
  const result = await cli('clone', plan, '--out', out);
  assert.equal(result.code, 2, result.stderr + result.stdout);
  const report = await json(join(out, 'VERIFY.json'));
  for (const side of [report.source, report.local]) {
    assert.ok(side.gaps.some(g => /desktop-1 .*startOn/.test(g)));
    assert.ok(!side.states['desktop-1'].trace.frames.some(f => f.pointer?.down));
    assert.ok(side.gaps.some(g => /mobile-1 .*whileHeld/.test(g)));
  }
});

test('video clocks can be restricted to the requested panel and exclude an active background', async t => {
  const { plan, out, server } = await source(t, `<!doctype html><meta name="viewport" content="width=device-width">
    <style>video{width:60px;height:60px}</style>
    <video muted autoplay playsinline></video>
    <section>Gallery<video muted autoplay playsinline></video><video muted autoplay playsinline></video></section>
    <script>
      const c=document.createElement('canvas'), ctx=c.getContext('2d');
      ctx.fillStyle='#724012';
      setInterval(()=>ctx.fillRect(0,0,300,150),40);
      for(const player of document.querySelectorAll('video')) player.srcObject=c.captureStream(20);
    </script>`, { settleMs: 650, steps: [{ video: 2, videoSelector: 'section video', waitMs: 1350 }] });
  const result = await cli('clone', plan, '--out', out);
  assert.equal(result.code, 0, result.stderr + result.stdout);
  server.close();
  const report = await json(join(out, 'VERIFY.json'));
  assert.equal(report.local.states['desktop-0'].trace.playing, 3);
  assert.equal(report.local.states['desktop-1'].trace.playing, 2);
  const html = join(out, 'index.html');
  await writeFile(html, (await readFile(html, 'utf8')).replace("querySelectorAll('video')", "querySelectorAll('video:not(section video:last-child)')"));
  assert.equal((await cli('clone', '--verify', out)).code, 2);
  const broken = await json(join(out, 'VERIFY.json'));
  assert.equal(broken.local.states['desktop-0'].trace.playing, 2);
  assert.ok(broken.issues.some(s => s.includes('expected 2 advancing videos at the end, saw 1')));
});

test('count a detached video drawn onto canvas and catch a moving substitute without video frames', async t => {
  const { plan, out, server } = await source(t, `<!doctype html><meta name="viewport" content="width=device-width">
    <p>Installation</p><canvas></canvas>
    <script>
      const surface = document.querySelector('canvas').getContext('2d');
      const art = document.createElement('canvas'), paint = art.getContext('2d');
      const player = document.createElement('video');
      player.muted = true; player.playsInline = true;
      paint.fillStyle = '#294e97';
      setInterval(() => {
        paint.fillRect(0,0,300,150);
        if (player.readyState >= 2) surface.drawImage(player,0,0);
      }, 42);
      player.srcObject = art.captureStream(24); player.play();
    </script>`, { settleMs: 600, steps: [{ textureVideo: true, waitMs: 1100 }] });
  const first = await cli('clone', plan, '--out', out);
  assert.equal(first.code, 0, first.stderr + first.stdout);
  server.close();
  const report = await json(join(out, 'VERIFY.json'));
  for (const side of [report.source, report.local]) for (const view of ['desktop','mobile']) {
    const { trace } = side.states[view + '-1'];
    assert.equal(trace.playing, 0);
    assert.equal(trace.textures.advancing, 1);
    assert.ok(trace.textures.calls.drawImage > 1);
  }
  const html = join(out, 'index.html');
  await writeFile(html, (await readFile(html, 'utf8')).replace('drawImage(player', 'drawImage(art'));
  assert.equal((await cli('clone', '--verify', out)).code, 2);
  const broken = await json(join(out, 'VERIFY.json'));
  assert.ok(broken.issues.some(s => s.includes('expected 1 advancing video texture')));
});

test('capture an entrance before readiness and verify direction even with a moving distraction', async t => {
  const { plan, out, server } = await source(t, `<!doctype html>
    <meta name="viewport" content="width=device-width">
    <style>html{overflow:hidden}main{height:40vh;background:tomato}
    header{position:fixed;inset:0;background:#163780;z-index:5}aside{height:8vh}
    </style><main>Volume 1</main><aside></aside><header>Opening</header><script>
    setTimeout(() => document.querySelector('header').hidden=true, 1050);
    let offset=0;
    window.addEventListener('wheel', e => {
      offset -= Math.sign(e.deltaY)*120;
      document.querySelector('main').style.transform='translateY('+offset+'px)';
      document.querySelector('aside').style.background=offset?'navy':'';
    });
    </script>`, { hidden: 'header', entranceMs: 1450, steps: [
      { view: 'desktop', wheel: 300, motion: true, travel: { selector: 'main', y: -100 } },
      { view: 'desktop', wheel: -300, motion: true, travel: { selector: 'main', y: 100 } }
    ] });
  const saved = await cli('clone', plan, '--out', out);
  assert.equal(saved.code, 0, saved.stderr + saved.stdout);
  server.close();
  const report = await json(join(out, 'VERIFY.json'));
  for (const side of [report.source, report.local]) {
    assert.ok(side.states['desktop-0'].trace.peak > .85);
    assert.equal(side.states['desktop-0'].trace.action, 'entrance');
    assert.equal(side.states['desktop-1'].trace.travel.delta, -120);
    assert.equal(side.states['desktop-2'].trace.travel.delta, 120);
    assert.equal(side.states['desktop-2'].y, 0);
  }
  const html = join(out, 'index.html');
  await writeFile(html, (await readFile(html, 'utf8')).replace('offset -=', 'offset +=').replace('<header>', '<header hidden>'));
  const broken = await cli('clone', '--verify', out);
  assert.equal(broken.code, 2);
  const trial = await json(join(out, 'VERIFY.json'));
  assert.ok(trial.issues.some(s => s.includes('desktop-0') && s.includes('weaker motion')));
  assert.ok(trial.issues.some(s => s.includes('desktop-1') && s.includes('travel')));
  assert.ok(trial.local.states['desktop-1'].trace.peak > .03);
});

test('edit one direct label without replacing its children or later state, and reject ambiguous labels', async t => {
  const { root, plan, out, server } = await source(t, `<!doctype html>
    <meta name="viewport" content="width=device-width">
    <style>button{font-size:24px}small{color:#222}</style>
    <button><small>3</small>  Browse  <svg width="12" height="12"></svg></button>
    <p>Before <b>and</b> after</p><aside hidden>Done</aside>
    <script>
    const button = document.querySelector('button'), icon = button.lastChild, label = button.childNodes[1];
    icon.addEventListener('click', () => {
      if (button.lastChild === icon && label.parentNode === button && label.data.startsWith('  ')) {
        label.data = ' Close ';
        document.querySelector('aside').hidden = false;
      }
    });
    </script>`, { steps: [{ click: 'svg', exposed: 'aside', waitMs: 300 }] });
  const original = await cli('clone', plan, '--out', out);
  assert.equal(original.code, 0, original.stderr + original.stdout);
  server.close();
  const rules = join(root, 'changes.json'), variant = join(root, 'edition');
  const rule = { selector: 'button', matchText: 'Browse', text: 'Explore', preserveChildren: true,
    style: { color: '#1766aa' } };
  await put(rules, [rule]);
  const edit = await cli('edit', out, rules, '--out', variant);
  assert.equal(edit.code, 0, edit.stderr + edit.stdout);
  const report = await json(join(variant, 'EDIT-REPORT.json'));
  for (const view of ['desktop', 'mobile']) {
    assert.ok(report.local.states[view + '-0'].ink[0].matchingPixels > 0);
    assert.equal(report.local.states[view + '-1'].text, (await json(join(out, 'VERIFY.json'))).local.states[view + '-1'].text);
  }
  await put(rules, [{ selector: 'p', preserveChildren: true, text: 'New' }]);
  const wrong = join(root, 'ambiguous');
  assert.equal((await cli('edit', out, rules, '--out', wrong)).code, 2);
  assert.ok((await json(join(wrong, 'EDIT-REPORT.json'))).issues.some(issue => issue.includes('one direct text node')));
  await put(rules, [{ ...rule, preserveChildren: 'true' }]);
  assert.equal((await cli('edit', out, rules, '--out', join(root, 'invalid'))).code, 1);
});

test('standalone edited replay retains action samples and catches a broken drag after the source is gone', async t => {
  const { root, out, plan, server } = await source(t, `<!doctype html>
    <meta name="viewport" content="width=device-width">
    <style>
    body { margin:0 } main {height:60vh; background:#ffaf55} main.ready {background:#336699}
    aside { position:fixed; left:25%; top:18%; width:50%; padding:24px; background:white }
    </style>
    <main><h2>Archive</h2><button aria-label="See more">More</button></main>
    <aside hidden><h3>Item</h3><button aria-label="Back">Close</button></aside>
    <script>
    const scene=document.querySelector('main'),panel=document.querySelector('aside');
    scene.addEventListener('pointermove',e=>{if(e.buttons===1)scene.classList.add('ready')});
    scene.querySelector('button').onclick=()=>panel.hidden=false;
    panel.querySelector('button').onclick=()=>panel.hidden=true;
    </script>`, { steps: [
      { view: 'desktop', drag: [.15,.24,.65,.32], region: [0,.15,1,.36], motion: true },
      { click:'main button', exposed:'aside h3', waitMs: 300 },
      { click:'aside button', gone:'aside', exposed:'main button', waitMs: 200 }
    ] });
  const original = await cli('clone', plan, '--out', out);
  assert.equal(original.code, 0, original.stderr + original.stdout);
  server.close();
  const targets = await json(join(out, 'TARGETS.json'));
  assert.ok(targets['desktop-0'].some(t => t.label === 'See more'));
  assert.ok(targets['desktop-2'].some(t => t.label === 'Back'));
  const rules = join(root, 'edits.json'), variant = join(root, 'version-two');
  await put(rules, [{ selector: 'aside h3', text: 'Later', after: { desktop: 2, mobile: 1 } }]);
  const edit = await cli('edit', out, rules, '--out', variant);
  assert.equal(edit.code, 0, edit.stderr + edit.stdout);
  const timeline = await json(join(variant, 'EXPERIENCE.json'));
  assert.equal(timeline.edited, true);
  for (const row of timeline.rows) {
    for (const trace of [row.before, row.after]) {
      assert.ok(trace.frames.some(f => f.ms < 0));
      assert.ok(trace.frames.some(f => f.ms > 0));
      for (const frame of trace.frames) assert.ok((await readFile(join(variant, frame.file))).length);
    }
  }
  const html = join(variant, 'index.html');
  await writeFile(html, (await readFile(html, 'utf8')).replace('e.buttons===1', 'false'));
  const missed = await cli('edit', '--verify', variant);
  assert.equal(missed.code, 2);
  const report = await json(join(variant, 'EDIT-REPORT.json'));
  assert.ok(report.issues.some(x => x.includes('desktop-1') && x.includes('weaker motion')));
  assert.equal(report.originalStatus, 'PASS');
});

test('edit animated line wrappers after hydration without flattening, dropping controls or changing the line count', async t => {
  const { root, plan, out, server } = await source(t, `<!doctype html>
    <meta name="viewport" content="width=device-width">
    <style>h1{font-size:25px}h1 i{display:inline-block}.row{display:block}.kicker{text-transform:uppercase}</style>
    <h1>First line second line</h1>
    <p class="kicker"><span class="row">Studio series</span></p>
    <p id="mixed"><a href="#inside" class="row">Inside</a><span class="row">Notes</span></p>
    <button>Check</button><aside hidden>Intact</aside>
    <script>
    const h = document.querySelector('h1');
    setTimeout(() => {
      h.innerHTML = innerWidth<600
        ? '<i><b class="row">First </b><b class="row">line second </b><b class="row">line</b></i>'
        : '<i><b class="row">First line </b><b class="row">second line</b></i>';
      const lines=[...h.querySelectorAll('b')];
      // A shrinking heading can cause an animation library to split it again.
      const box = h.querySelector('i'), width = box.offsetWidth;
      const observer = new ResizeObserver(() => {
        if (box.offsetWidth < width - 1) h.dataset.reset = 'true';
      });
      observer.observe(box);
      lines[0].addEventListener('validate', () => {
        if (!h.dataset.reset && lines.every(line=>h.contains(line)&&line.textContent.trim())) document.querySelector('aside').hidden=false;
      });
      document.querySelector('button').onclick=()=>h.querySelector('b')?.dispatchEvent(new Event('validate'));
    },100);
    </script>`, { ready: 'h1 .row', steps: [{ click: 'button', exposed: 'aside', waitMs: 320 }] });
  const saved = await cli('clone', plan, '--out', out);
  assert.equal(saved.code, 0, saved.stderr + saved.stdout);
  server.close();
  const rules = join(root, 'rules.json'), dest = join(root, 'edition');
  await put(rules, [
    { selector: 'h1', lineSelector: '.row', matchText: 'First line second line', text: 'A new day', style: {color:'#3377bb'} },
    { selector: 'p.kicker', matchText: 'STUDIO SERIES', lineSelector: '.row', text: 'Volume two' }
  ]);
  const edited = await cli('edit', out, rules, '--out', dest);
  assert.equal(edited.code, 0, edited.stderr + edited.stdout);
  const proof = await json(join(dest, 'EDIT-REPORT.json'));
  assert.equal(proof.local.states['desktop-0'].lines[0].count, 2);
  assert.equal(proof.local.states['mobile-0'].lines[0].count, 3);
  await put(rules, [{ selector: '#mixed', text: 'Replace me', lineSelector: '.row' },
    { selector: 'h1', text: 'One', lineSelector: '.row' }]);
  const bad = join(root, 'invalid');
  assert.equal((await cli('edit', out, rules, '--out', bad)).code, 2);
  const { issues, suggestions } = await json(join(bad, 'EDIT-REPORT.json'));
  for (const sel of ['#mixed','h1']) assert.ok(issues.some(s => s.includes(sel) && s.includes('lines')));
  assert.ok(suggestions.some(s => s.selector === 'h1' && s.lineSelector === '.row'));
  assert.ok(!suggestions.some(s => s.selector === '#mixed'));
});

test('fit short copy into fewer masked lines and exercise the same nodes on return', async t => {
  const { root, plan, out, server } = await source(t, `<!doctype html>
    <meta name="viewport" content="width=device-width">
    <style>p{width:420px;font:16px/20px monospace}.part{display:block;overflow:hidden}
      @media(max-width:600px){p{width:205px}}</style>
    <p><span class="part">One two three </span><span class="part">four five six </span><span class="part">seven eight nine </span><span class="part">ten eleven twelve</span></p>
    <button>Try</button><aside hidden>Done</aside><script>
      const slots=[...document.querySelectorAll('.part')];
      slots[3].addEventListener('probe',()=>{if(slots.every(n=>n.isConnected))document.querySelector('aside').hidden=false});
      document.querySelector('button').onclick=()=>document.querySelectorAll('.part')[3].dispatchEvent(new Event('probe'));
    </script>`, { ready:'p', steps:[{ click:'button', exposed:'aside', waitMs:280 }] });
  const saved = await cli('clone', plan, '--out', out);
  assert.equal(saved.code, 0, saved.stderr + saved.stdout);
  server.close();
  const rules = join(root, 'edits.json'), dest = join(root, 'fitted');
  const rule = { selector:'p', lineSelector:'.part', fitLines:true, text:'Find the light beyond the hills', after:[0,1] };
  await put(rules, [rule]);
  const edited = await cli('edit', out, rules, '--out', dest);
  assert.equal(edited.code, 0, edited.stderr + edited.stdout);
  const { local } = await json(join(dest, 'EDIT-REPORT.json'));
  for (const i of [0,1]) {
    const [wide, narrow] = ['desktop','mobile'].map(view => local.states[view + '-' + i].lines[0]);
    assert.equal(wide.slots, 4);
    assert.equal(wide.count, 1);
    assert.equal(narrow.count, 2);
    assert.ok(narrow.boxes.every(b => b.width <= 205 && b.width >= 110));
  }
  await put(rules, [{ ...rule, text:'Overflow'.repeat(20) }]);
  assert.equal((await cli('edit', out, rules, '--out', join(root,'too-long'))).code, 2);
  await put(rules, [{ selector:'p', fitLines:true, text:'New' }]);
  assert.match((await cli('edit', out, rules, '--out', join(root,'no-lines'))).stderr, /lineSelector/);
});

test('an apparent return that collapses moments later must not pass', async t => {
  const { plan, out } = await source(t, `<!doctype html><meta name="viewport" content="width=device-width">
    <main hidden>Home</main><button>Return</button><aside hidden>Retry</aside>
    <script>
    document.querySelector('button').onclick = () => {
      document.querySelector('main').hidden = false;
      setTimeout(() => {
        document.querySelector('main').hidden = true;
        document.querySelector('aside').hidden = false;
      }, 340);
    };
    </script>`, { experience: true, steps: [{ click: 'button', expect: 'main', gone: 'aside', waitMs: 820 }] });
  const result = await cli('clone', plan, '--out', out);
  assert.equal(result.code, 2, result.stderr + result.stdout);
  const proof = await json(join(out, 'VERIFY.json'));
  assert.ok(proof.issues.some(issue => issue.includes('expected target disappeared')));
  assert.ok(proof.issues.some(issue => issue.includes('hidden target reappeared')));
  assert.ok(proof.states.every(s => s.diffRatio === 0));
});

test('inspect an unfamiliar control first, then verify an explicit hit point and the return state', async t => {
  const { root, plan, out } = await source(t, '<!doctype html>' +
    '<meta name="viewport" content="width=device-width"><style>button{width:220px;height:60px}</style>' +
    '<button aria-label="Show info" onclick="if(event.offsetX<70)document.querySelector(\'aside\').hidden=false">Details</button>' +
    '<aside hidden><h2>Catalogue</h2><button onclick="this.parentNode.hidden=true">Return</button></aside>', {});
  const scout = join(root, 'scout');
  const preview = await cli('clone', plan, '--inspect', '--out', scout);
  assert.equal(preview.code, 0, preview.stderr + preview.stdout);
  assert.equal(JSON.parse(preview.stdout).status, 'INSPECTED');
  const targets = await json(join(scout, 'TARGETS.json'));
  assert.equal(targets['mobile-0'].find(t => t.label === 'Show info').tag, 'button');
  assert.ok(!targets['desktop-0'].some(t => t.label === 'Catalogue'));
  await assert.rejects(readFile(join(scout, 'serve.mjs')), { code: 'ENOENT' });
  const next = await json(join(scout, 'plan.json'));
  next.steps = [
    { click: targets['desktop-0'].find(t => t.label === 'Show info').selector, at: [.2,.5], exposed: 'aside h2' },
    { click: 'aside button', gone: 'aside', exposed: '[aria-label="Show info"]' }
  ];
  await put(plan, next);
  const result = await cli('clone', plan, '--out', out);
  assert.equal(result.code, 0, result.stderr + result.stdout);
  const proof = await json(join(out, 'VERIFY.json'));
  assert.equal(proof.states.length, 6);
  assert.ok(proof.local.states['mobile-1'].text > proof.local.states['mobile-2'].text);
});


test('suggest data-only edits for masked rows and a single label without guessing at nearby controls', async t => {
  const { plan, out } = await source(t, `<!doctype html><meta name="viewport" content="width=device-width">
    <h1><span><span style="display:block" data-stanza="1">First </span><span style="display:block" data-stanza="2">second</span></span></h1>
    <div id="description"><div class="row">Longer </div><div class="row">description</div></div>
    <button><i aria-hidden="true">02</i> Archive <span></span></button>
    <p><a href="#home">Go</a> <a href="#more">Back</a></p>
    <div><span>Side</span><span>by side</span></div>`,{});
  const check = await cli('clone', plan, '--inspect', '--out', out);
  assert.equal(check.code, 0, check.stderr + check.stdout);
  const table = await json(join(out, 'TARGETS.json'));
  for (const targets of Object.values(table)) {
    const hint = tag => targets.find(t => t.tag === tag)?.edit;
    assert.equal(hint('h1').lineSelector, '[data-stanza]');
    assert.equal(hint('h1').matchText, 'First second');
    assert.equal(hint('button').preserveChildren, true);
    assert.equal(hint('button').matchText, 'Archive');
    assert.equal(hint('p'), undefined);
    assert.equal(targets.find(t => t.selector === '#description').edit.lineSelector, '.row');
    assert.ok(!targets.some(t => t.label.includes('Side') && t.edit?.lineSelector));
  }
});

test('dismissed checks both sides of a visual exit while the panel stays mounted', async t => {
  const { out, plan, server } = await source(t, `<!doctype html><meta name="viewport" content="width=device-width">
    <button onclick="document.querySelector('aside').style.transform='translateX(-150vw)'">Dismiss</button>
    <aside style="transition:transform .18s linear"><h2>Preview</h2></aside>`,
    { steps: [{ click: 'button', dismissed: 'aside h2', exposed: 'button', waitMs: 450 }] });
  const first = await cli('clone', plan, '--out', out);
  assert.equal(first.code, 0, first.stderr + first.stdout);
  server.close();
  const html = join(out, 'index.html');
  const text = await readFile(html, 'utf8');
  await writeFile(html, text.replace('-150vw','0'));
  assert.equal((await cli('clone','--verify',out)).code, 2);
  const report = await json(join(out, 'VERIFY.json'));
  assert.ok(report.issues.some(i => i.includes('still exposed after dismissal')));
  await writeFile(html, text.replace('<aside ', '<aside hidden '));
  assert.equal((await cli('clone','--verify',out)).code, 2);
  const absent = await json(join(out, 'VERIFY.json'));
  assert.ok(absent.issues.some(i => i.includes('not exposed before dismissal')));
});

test('verify edited labels again after navigating back and flag a late reset', async t => {
  const { root, plan, out } = await source(t, `<!doctype html><meta name="viewport" content="width=device-width">
    <h1>News</h1><button onclick="document.querySelector('h1').textContent='Other'">Next</button>
    <button onclick="document.querySelector('h1').textContent='Unexpected'">Back</button>`,
    { steps: [{ click: 'button:first-of-type' }, {click: 'button:last-of-type'}] });
  const capture = await cli('clone', plan, '--out', out);
  assert.equal(capture.code, 0, capture.stderr + capture.stdout);
  const rules = join(root, 'edits.json'), next = join(root,'next');
  await put(rules, [{ selector: 'h1', text: 'Edition', after: { desktop: [0,2], mobile: [0,2] } }]);
  const edit = await cli('edit', out, rules, '--out', next);
  assert.equal(edit.code, 2, edit.stderr + edit.stdout);
  const report = await json(join(next,'EDIT-REPORT.json'));
  assert.deepEqual(report.issues, ['desktop-2 h1 text not applied', 'mobile-2 h1 text not applied']);
  for (const after of [[],[0,-1],[1,1],{mobile:[1]}]) {
    await put(rules, [{ selector:'h1', text:'Late', after }]);
    assert.equal((await cli('edit', out, rules, '--out', join(root,'bad'))).code, 1);
  }
});


test('reach a deep control with bounded real scrolling and reverse back to the top', async t => {
  const { validateSteps } = await import('../skills/true-web-clone/scripts/experience.mjs');
  for (const step of [{ repeat: 3, click: 'button' }, { wheel: 550, repeat: 5 },
    { wheel: -610, maxY: 12, repeat: 999 }, { wheel: 350, repeat: 0, exposed: 'button' }]) {
    assert.throws(() => validateSteps({ steps: [step] }));
  }
  const { plan, out } = await source(t, `<!doctype html><meta name="viewport" content="width=device-width">
    <style>main{padding-top:1890px;padding-bottom:360px}</style>
    <h1>Cover</h1><main><button>Spin</button></main>`, { steps: [
      { view: 'desktop', wheel: 530, repeat: 6, exposed: 'button' },
      { view: 'desktop', wheel: -530, repeat: 6, maxY: 16 },
      { view: 'mobile', swipe: [.25,.74,.25,.25], repeat: 8, exposed: 'button' },
      { view: 'mobile', swipe: [.25,.25,.25,.74], repeat: 8, maxY: 16 }
    ] });
  const run = await cli('clone', plan, '--out', out);
  assert.equal(run.code, 0, run.stderr + run.stdout);
  const report = await json(join(out,'VERIFY.json'));
  const brief = await json(join(out,'BRIEF.json'));
  for (const side of [report.source, report.local]) for (const view of ['desktop','mobile']) {
    const front = side.states[view+'-1'], back = side.states[view+'-2'];
    assert.ok(front.y >= 1000);
    assert.ok(front.trace.inputs >= 2 && front.trace.inputs < 6);
    assert.ok(back.trace.inputs >= 2 && back.y <= 16);
    for (const state of [front, back]) {
      const id = view + (state === front ? '-1' : '-2');
      const sampled = brief.frames.find(item => item.id === id);
      assert.equal(sampled[side === report.source ? 'sourceInputs' : 'localInputs'], state.trace.inputs);
    }
  }
});

test('video activity must survive a delayed close failure, a replaced player and a short final sample', async () => {
  const { videoActivity, responseIssues } = await import('../skills/true-web-clone/scripts/experience.mjs');
  const frames = [
    { ms: -20, videos: [220, 220, 220, 220] },
    { ms: 250, videos: [490, 490, 490, 490] },
    { ms: 750, videos: [990, 490, null, 990] },
    { ms: 1300, videos: [1540, 490, null, null, 100] },
    { ms: 1310, videos: [1550, 490, null, null, 110] }
  ];
  const activity = videoActivity(frames, 0);
  assert.deepEqual(activity, { playing: 4, playingAtEnd: 1 });
  const motion = { peak: 0, end: 0, ...activity };
  assert.deepEqual(responseIssues('step', { ...motion, playingAtEnd: 2 }, motion),
    ['step fewer videos still advancing at the end']);
  assert.deepEqual(responseIssues('step', { peak: 0, end: 0, playing: 4 }, motion), []);
});

test('a video playing only briefly after a click cannot satisfy a settled playback check', async t => {
  const { plan, out } = await source(t, `<!doctype html><meta name="viewport" content="width=device-width">
    <button>Close</button><video autoplay muted playsinline></video>
    <script>
      const paint=document.createElement('canvas'), ctx=paint.getContext('2d');
      setInterval(()=>ctx.fillRect(0,0,300,150),35);
      const player=document.querySelector('video');
      player.srcObject=paint.captureStream(24);
      document.querySelector('button').onclick=()=>setTimeout(()=>player.pause(),840);
    </script>`, { settleMs: 650, steps: [{ click: 'button', video: true, waitMs: 1800 }] });
  const first = await cli('clone', plan, '--out', out);
  assert.equal(first.code, 2, first.stderr + first.stdout);
  const report = await json(join(out, 'VERIFY.json'));
  for (const result of [report.source, report.local]) for (const view of ['desktop', 'mobile']) {
    const { trace } = result.states[view + '-1'];
    assert.equal(trace.playing, 1);
    assert.equal(trace.playingAtEnd, 0);
    assert.ok(result.gaps.some(issue => issue.includes(view + '-1 expected 1 advancing videos at the end')));
  }
});

test('automatic motion plans exercise the return path on disclosures but never toggle unrelated controls', async () => {
  const { chooseSteps } = await import('../skills/true-web-clone/scripts/discover.mjs');
  for (const kind of ['details', 'disclosure', 'tab']) {
    const controls = [{ kind, selector: '#toggle', panel: '#panel' }];
    const signals = { height: 820, maxY: 2600, controls };
    const steps = chooseSteps('mobile', signals, undefined, true);
    assert.equal(steps.filter(s => s.click).length, kind === 'tab' ? 1 : 2);
    if (kind !== 'tab') assert.equal(steps.at(-1).close, true);
    assert.equal(chooseSteps('mobile', signals).filter(s => s.click).length, 1);
  }
});

test('automatic replay closes native details and refuses a replacement button on return', async t => {
  const { out, plan } = await source(t, `<!doctype html><meta name="viewport" content="width=device-width">
    <style>@media(min-width:600px){button{display:none}}@media(max-width:599px){details{display:none}}</style>
    <details><summary>Details</summary>Details visible</details>
    <button id="opener" aria-controls="panel" aria-expanded="false">Open</button>
    <nav id="panel" hidden>Options</nav>
    <script>
      const button = document.querySelector('button');
      button.onclick=()=>{
        document.querySelector('nav').hidden=false;
        button.setAttribute('aria-expanded','true');
        const other=button.cloneNode(true);
        other.onclick=()=>document.title='unexpected activation';
        button.replaceWith(other);
      };
    </script>`, {});
  const url = (await json(plan)).url;
  const result = await cli('clone', url, '--experience', '--out', out);
  assert.equal(result.code, 2, result.stderr + result.stdout);
  const report = await json(join(out, 'VERIFY.json'));
  for (const side of [report.source, report.local]) {
    assert.ok(side.gaps.some(g => g.includes('mobile-2') && g.includes('changed')));
    assert.ok(!side.gaps.some(g => g.includes('desktop')));
    assert.equal(side.states['desktop-0'].text, side.states['desktop-2'].text);
    assert.notEqual(side.states['desktop-1'].text, side.states['desktop-2'].text);
    assert.notEqual(side.states['mobile-2'].title, 'unexpected activation');
  }
});

test('file video clocks without fresh frames do not prove a working video texture', async () => {
  const { runInNewContext } = await import('node:vm');
  const { observeTextures } = await import('../skills/true-web-clone/scripts/experience.mjs');
  // Exercise the observer with a deterministic player clock before browser integration tests.
  class Player {
    readyState = 3;
    videoWidth = 500;
    currentTime = 0;
    currentSrc = 'a.webm';
    frames = 1;
    getVideoPlaybackQuality() { return { totalVideoFrames: this.frames }; }
  }
  class Drawing { drawImage() { return true; } }
  const env = { window: {}, HTMLVideoElement: Player, CanvasRenderingContext2D: Drawing };
  runInNewContext('(' + observeTextures.toString() + ')()', env);
  const sample = env.window.__twcTextureSample;
  const player = new Player(), ctx = new Drawing();
  sample(true);
  ctx.drawImage(player);
  player.currentTime = 1;
  ctx.drawImage(player);
  assert.equal(sample(false).advancing, 0);
  sample(true);
  ctx.drawImage(player);
  player.currentTime = 2;
  player.frames++;
  ctx.drawImage(player);
  player.currentSrc = 'b.webm';
  player.currentTime = 3;
  player.frames++;
  ctx.drawImage(player);
  const result = sample(false);
  assert.equal(result.advancing, 1);
  assert.equal(result.calls.drawImage, 3);
});

test('extra touch densities reject duplicate, unsafe or unbounded profiles', async () => {
  const { validateSteps } = await import('../skills/true-web-clone/scripts/experience.mjs');
  for (const extraMobileDpr of [1, null, [1], [0], [2,2], [2.001], [4], [1.5,1.75,2,3], ['2'], ['../']]) {
    assert.throws(() => validateSteps({ steps: [], extraMobileDpr }), /extraMobileDpr/);
  }
  validateSteps({ steps: [], extraMobileDpr: [1.75,2,3] });
});

test('one capture keeps density-selected images, actions and edits on an offline touch replay', async t => {
  const root = await temp(t);
  const server = createServer((req, res) => {
    if (req.url === '/') res.writeHead(200, { 'Content-Type': 'text/html' }).end(`<!doctype html>
      <meta name="viewport" content="width=device-width, initial-scale=1">
      <h1>Field guide</h1>
      <img width="190" height="200" src="a.svg" srcset="a.svg 1x, b.svg 2x, c.svg 3x">
      <button onclick="this.nextElementSibling.hidden=false">Show</button><p hidden>Read more</p>`);
    else if (/^\/[abc]\.svg$/.test(req.url)) {
      const fill = { a: 'salmon', b: 'blue', c: 'green' }[req.url[1]];
      res.writeHead(200, { 'Content-Type':'image/svg+xml' });
      res.end(`<svg xmlns="http://www.w3.org/2000/svg" width="190" height="200"><rect width="190" height="200" fill="`+fill+`"/></svg>`);
    } else res.writeHead(404).end();
  });
  await new Promise(resolve => server.listen(0, '127.0.0.1', resolve));
  t.after(() => server.close());
  const plan = join(root,'plan.json'), out = join(root,'original'), variant = join(root,'variant');
  const url = 'http://127.0.0.1:'+server.address().port+'/';
  await put(plan, {url, experience:true, settleMs:250, extraMobileDpr:[2,3], steps:[
    {view:'mobile', name:'Reveal', click:'button', exposed:'p', waitMs:350}
  ]});
  const capture = await cli('clone',plan,'--out',out);
  assert.equal(capture.code,0,capture.stderr);
  server.close();
  const manifest = await json(join(out,'ASSETS.json'));
  for (const asset of ['a.svg','b.svg','c.svg']) assert.ok(manifest.assets.some(a => a.url === url+asset),asset);
  const original = await json(join(out,'EXPERIENCE.json'));
  const ids = ['mobile-1','mobile@2x-1','mobile@3x-1'];
  for (const id of ids) assert.equal(original.rows.find(r=>r.id===id)?.step.name,'Reveal');
  const edits = join(root,'edits.json');
  await put(edits,[{ selector:'h1', text:'Second edition', after:{desktop:0,mobile:1} }]);
  const change = await cli('edit',out,edits,'--out',variant);
  assert.equal(change.code,0,change.stderr);
  const report = await json(join(variant,'EDIT-REPORT.json'));
  for (const id of ids) assert.ok(report.local.states[id]?.trace);
  const {openReplay} = await import('../skills/true-web-clone/scripts/play.mjs');
  const replay = await openReplay(variant,{headless:true,touch:true,dpr:2});
  try {
    assert.equal(await replay.page.evaluate(()=>devicePixelRatio),2);
    await replay.page.locator('h1').filter({ hasText: 'Second edition' }).waitFor({ timeout: 4000 });
    assert.equal(await replay.page.locator('img').evaluate(el=>new URL(el.currentSrc).pathname),'/b.svg');
    assert.equal(replay.stats.missing,0);
  } finally { await replay.close(); }
  await assert.rejects(openReplay(variant,{headless:true,dpr:2}), /touch/);
  const { chromium } = await import('../skills/true-web-clone/node_modules/playwright/index.mjs');
  const browser = await chromium.launch();
  try {
    const page = await browser.newPage();
    await page.goto(new URL('file://' + join(out,'comparison.html')).href);
    await page.getByRole('button',{name:'Mobile 3×'}).click({timeout:3000});
    assert.match(await page.locator('#screens img').first().getAttribute('src'),/mobile@3x/);
    await page.goto(new URL('file://' + join(variant,'experience.html')).href);
    await page.locator('#view').selectOption('mobile@2x',{timeout:3000});
    assert.match(await page.locator('main img').first().getAttribute('src'),/mobile@2x/);
    assert.match(await page.locator('main time').last().textContent(), /ms · sample \d+ ms/);
  } finally { await browser.close(); }
});

test('large scene changes need an intermediate frame even when a new palette saturates the pixel count', async () => {
  const { responseIssues, motionSummary } = await import('../skills/true-web-clone/scripts/experience.mjs');
  const source = { peak: .86, end: .73, middle: .62, idle: 0 };
  const variant = { peak: .94, end: .94, middle: .64, idle: 0 };
  const missing = ['slide transient motion missing or mistimed'];
  assert.deepEqual(responseIssues('slide', source, variant), []);
  assert.deepEqual(responseIssues('slide', variant, { ...variant, middle: 0 }), missing);
  // Missing legacy samples, moving backgrounds and lost return transitions
  // must not be dismissed as changes to the color of a whole screen.
  assert.deepEqual(responseIssues('slide', source, { ...variant, middle: undefined }), missing);
  assert.deepEqual(responseIssues('slide', source, { ...variant, idle:.25 }), missing);
  assert.deepEqual(responseIssues('slide', { ...source, end:0 }, variant), missing);
  const stripe = pixels => Uint8Array.from([...pixels].flatMap(c => Array(3).fill(c==='1'?255:0)));
  const start = stripe('0000'), half = stripe('1100'), finish = stripe('1111');
  const slide = motionSummary([start,start,half,finish],1);
  const cut = motionSummary([start,start,finish,finish],1);
  assert.deepEqual(slide, { idle:0, peak:1, end:1, middle:.5 });
  assert.equal(cut.middle, 0);
  assert.deepEqual(responseIssues('slide', slide, cut), missing);
});

test('transient warnings distinguish sampling delays from the action duration without clearing the warning', async () => {
  const { responseIssues } = await import('../skills/true-web-clone/scripts/experience.mjs');
  const base = { peak: .95, end: .95, idle: 0 };
  const reference = { ...base, middle: .83, frames: [
    { ms: -710, latency: 705 }, { ms: 42, latency: 82 }, { ms: 201, latency: 58 }
  ] };
  const replay = { ...base, middle: .01, frames: [
    { ms: -102, latency: 100 }, { ms: 44, latency: 590 }, { ms: 635, latency: 60 }
  ] };
  const reason = 'fade transient motion missing or mistimed';
  assert.deepEqual(responseIssues('fade', reference, replay),
    [reason + ' (slowest sample took 82 ms in the reference and 590 ms in the replay)']);
  assert.deepEqual(responseIssues('fade', reference, { ...replay, middle: .52 }), []);
  assert.deepEqual(responseIssues('fade', reference, { ...replay, frames: [{ ms: 0 }] }), [reason]);
  assert.deepEqual(responseIssues('fade', { ...reference, frames: undefined }, replay), [reason]);
});
