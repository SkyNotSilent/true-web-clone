import assert from 'node:assert/strict';
import { test } from 'node:test';
import { createHash } from 'node:crypto';
import { mkdtemp, mkdir, readFile, writeFile, symlink, rm } from 'node:fs/promises';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { localize, serve } from '../skills/true-web-clone/scripts/serve.mjs';
import { publicUrl } from '../skills/true-web-clone/scripts/capture.mjs';
import { launch } from '../skills/true-web-clone/scripts/experience.mjs';

test('avoid persisting credentials or common signed URL parameters', () => {
  for (const url of ['file:///etc/passwd', 'https://a:b@site.test', 'https://site.test/?access_token=example',
                     'https://site.test/?X-Amz-Signature=example']) {
    assert.throws(() => publicUrl(url), /public HTTP/);
  }
  assert.equal(publicUrl('https://site.test/?v=123#pro'), 'https://site.test/?v=123');
});

test('localize only the correct origin and preserve protocol-relative loader URLs', () => {
  const local = 'http://127.0.0.1:8877';
  const map = text => localize(text, ['https://site.test', 'https://cdn.test'], local);
  assert.equal(map('https://site.test/path?q=1'), local + '/path?q=1');
  assert.equal(map('https://site.test.other/path'), 'https://site.test.other/path');
  assert.equal(map('https:\\/\\/site.test\\/path'), local.replaceAll('/', '\\/') + '\\/path');
  assert.equal('http:' + map('//cdn.test/style.css'), map('https://cdn.test/style.css'));
  assert.notEqual(map('https://cdn.test/image'), map('https://site.test/image'));
  for (const slash of ['\\u002f', '\\u002F']) {
    const encoded = JSON.stringify(['https://cdn.test/photo?size=20', 'https://cdn.test.elsewhere/photo',
      'https://site.test/a', 'opaque/value']).replaceAll('/', slash);
    assert.deepEqual(JSON.parse(map(encoded)), [map('https://cdn.test/photo?size=20'),
      'https://cdn.test.elsewhere/photo', local + '/a', 'opaque/value']);
  }
});

test('serve only registered files, remove excluded scripts and honor byte ranges', async t => {
  const root = await mkdtemp(join(tmpdir(), 'twc-'));
  const dir = join(root, 'site');
  await mkdir(join(dir, 'assets'), { recursive: true });
  const url = 'https://site.test/';
  const assets = [
    { url, file: 'index.html', type: 'text/html' },
    { url: url + 'a.mp4', file: 'assets/a.mp4', type: 'video/mp4' },
    { url: url + 'original.js', file: 'assets/original.js', type: 'text/javascript' },
    { url: url + 'elsewhere', file: 'assets/link', type: 'text/plain' }
  ];
  await writeFile(join(dir, 'ASSETS.json'), JSON.stringify({ assets, plan: { url, origins: [] } }));
  const js = 'new Image().src = "https://site.test/picture.webp"';
  await writeFile(join(dir, 'assets/original.js'), js);
  await writeFile(join(dir, 'index.html'), '<head><script src="/original.js" integrity="example"></script><script src="//cdn.carbonads.com/a.js"></script><script src="/main.js"></script></head>');
  await writeFile(join(dir, 'assets/a.mp4'), '012345');
  await writeFile(join(root, 'elsewhere'), 'outside');
  await symlink(join(root, 'elsewhere'), join(dir, 'assets/link'));
  const preview = await serve(dir);
  t.after(() => preview.server.close());
  const home = await fetch(preview.url);
  assert.match(home.headers.get('content-security-policy'), /form-action 'none'/);
  const html = await home.text();
  assert(!html.includes('carbonads'));
  assert(html.includes('main.js'));
  assert(html.includes('integrity="example"'));
  assert.equal(await (await fetch(preview.url + 'original.js')).text(), js);
  const range = await fetch(preview.url + 'a.mp4', { headers: { Range: 'bytes=2-4' } });
  assert.equal(range.status, 206);
  assert.equal(range.headers.get('content-range'), 'bytes 2-4/6');
  assert.equal(await range.text(), '234');
  assert.equal((await fetch(preview.url + 'ASSETS.json')).status, 404);
  assert.equal((await fetch(preview.url + 'elsewhere')).status, 403);
  assert.equal((await fetch(preview.url, { method: 'POST' })).status, 403);
});

test('a hashed stylesheet reaches its captured font and the browser accepts it', async t => {
  const dir = await mkdtemp(join(tmpdir(), 'twc-hash-'));
  t.after(() => rm(dir, { recursive: true, force: true }));
  await mkdir(join(dir, 'assets'));
  const url = 'https://site.test/', cdn = 'https://cdn.test/';
  const css = 'h1 { color: rgb(1, 2, 3); background: url(' + cdn + 'dot.svg) }';
  const hash = 'sha256-' + createHash('sha256').update(css).digest('base64');
  const page = '<head><link rel="stylesheet" integrity="' + hash + '" crossorigin="anonymous" href="' + cdn + 'main.css?a=1&amp;b=2"></head><h1>Shop</h1>';
  await writeFile(join(dir, 'ASSETS.json'), JSON.stringify({ plan: { url, origins: ['https://cdn.test'] }, assets: [
    { url, file: 'index.html', type: 'text/html' },
    { url: cdn + 'main.css?a=1&b=2', file: 'assets/main.css', type: 'text/css; charset=utf-8' },
    { url: cdn + 'dot.svg', file: 'assets/dot.svg', type: 'image/svg+xml' }
  ] }));
  await writeFile(join(dir, 'index.html'), page);
  await writeFile(join(dir, 'assets/main.css'), css);
  await writeFile(join(dir, 'assets/dot.svg'), '<svg xmlns="http://www.w3.org/2000/svg" width="8" height="8"/>');
  const preview = await serve(dir);
  t.after(() => preview.server.close());
  const browser = await launch({});
  t.after(() => browser.close());
  const tab = await browser.newPage();
  const loaded = [];
  tab.on('response', r => loaded.push(r.status() + ' ' + new URL(r.url()).pathname));
  await tab.goto(preview.url, { waitUntil: 'networkidle' });
  assert.equal(await tab.locator('h1').evaluate(el => getComputedStyle(el).color), 'rgb(1, 2, 3)');
  assert(loaded.some(l => l.startsWith('200') && l.endsWith('/dot.svg')), loaded.join());
  assert.equal(await readFile(join(dir, 'index.html'), 'utf8'), page);
  assert.equal(await readFile(join(dir, 'assets/main.css'), 'utf8'), css);
});

test('discover public static origins without granting access to arbitrary endpoints', async () => {
  const { assetAllowed } = await import('../skills/true-web-clone/scripts/capture.mjs');
  const allow = (url, type, addresses = ['203.1.2.3']) =>
    assetAllowed(new URL(url), type, async () => addresses.map(address => ({ address })));
  assert(await allow('https://new.cdn.test/a.css?v=3', 'stylesheet'));
  assert(await allow('https://new.cdn.test/picture', 'image'));
  assert(await allow('https://new.cdn.test/scene.glb', 'fetch'));
  assert(await allow('https://new.cdn.test/site-icon.png?v=4', 'other'));
  assert(!await allow('https://new.cdn.test/unknown.js', 'other'));
  assert(!await allow('https://new.cdn.test/prefs', 'xhr'));
  assert(!await allow('https://new.cdn.test/preview', 'document'));
  assert(!await allow('http://new.cdn.test/script.js', 'script'));
  assert(!await allow('https://new.cdn.test:8080/a.css', 'stylesheet'));
  assert(!await allow('https://new.cdn.test/a.css', 'stylesheet', ['192.168.12.34', '203.1.2.3']));
  assert(!await allow('https://new.cdn.test/a.css', 'stylesheet', ['::ffff:127.0.0.1']));
  assert(!await allow('https://new.cdn.test/a.css', 'stylesheet', ['fd00::1']));
  assert(!await allow('https://localhost/font', 'font'));
  assert(!await allow('https://127.0.0.1/font', 'font'));
});

test('a full asset budget still admits the same page in a second viewport', async () => {
  const { recorder } = await import('../skills/true-web-clone/scripts/capture.mjs');
  const root = await mkdtemp(join(tmpdir(), 'twc-'));
  const url = 'https://sequence.test/';
  await mkdir(join(root, 'assets'));
  const capture = recorder(root, { url, origins: [], timeoutMs: 100 }, { maxFiles: 1 });
  const visits = [];
  const attempt = path => capture.handle({
    request: () => ({ method: () => 'GET', url: () => url + path, headers: () => ({}),
      isNavigationRequest: () => !path }),
    fetch: async () => ({ status: () => 200, headers: () => ({ 'content-type': 'text/html' }),
      body: async () => Buffer.from('Ok'), dispose: () => {} }),
    abort: async () => visits.push('skipped'),
    fulfill: async () => visits.push('ok')
  }, new Set());
  await attempt('');
  await attempt('another');
  await attempt('');
  assert.deepEqual(visits, ['ok', 'skipped', 'ok']);
  assert.equal(capture.manifest().assets.length, 1);
  assert.equal(capture.manifest().bytes, 2);
});

test('HTTPS assets on a system proxy require the same mapping on the source host', async () => {
  const { assetAllowed } = await import('../skills/true-web-clone/scripts/capture.mjs');
  const hosts = { 'site.test': '198.18.2.5', 'cdn.test': '198.19.0.15', 'private.test': '10.0.0.1' };
  const lookup = async host => [{ address: hosts[host] || '1.1.1.1' }];
  const asset = new URL('https://cdn.test/heading.woff2');
  assert(!await assetAllowed(asset, 'font', lookup, 'https://ordinary.test/'));
  assert(!await assetAllowed(asset, 'font', lookup, 'http://site.test/'));
  assert(await assetAllowed(asset, 'font', lookup, 'https://site.test/'));
  assert(!await assetAllowed(new URL('https://private.test/file.js'), 'script', lookup, 'https://site.test/'));
});

test('preserve third-party pathname lookups when unambiguous, namespace collisions', async t => {
  const root = await mkdtemp(join(tmpdir(), 'twc-path-'));
  t.after(() => rm(root, { recursive: true, force: true }));
  await mkdir(join(root, 'assets'));
  const url = 'https://site.test/';
  const origins = ['https://media.test', 'https://other.test'];
  const assets = [
    { url, file: 'index.html', type: 'text/html' },
    { url: origins[0] + '/tile/photo.webp?w=100', file: 'assets/a', type: 'image/webp' },
    { url: origins[1] + '/cover.webp', file: 'assets/b', type: 'image/webp' },
    { url: url + 'cover.webp', file: 'assets/c', type: 'image/webp' }
  ];
  await writeFile(join(root, 'ASSETS.json'), JSON.stringify({ plan: { url, origins, experience: true }, assets }));
  await writeFile(join(root, 'index.html'), '<script type="application/json">' +
    JSON.stringify(assets.slice(1).map(a => a.url)).replaceAll('/', '\\u002F') + '</script>');
  for (const asset of assets.slice(1)) await writeFile(join(root, asset.file), asset.file);
  const preview = await serve(root);
  t.after(() => preview.server.close());
  const html = await (await fetch(preview.url)).text();
  const [tile, external, cover] = JSON.parse(html.split('json">')[1].split('</script>')[0]);
  assert.equal(new URL(tile).pathname, '/tile/photo.webp');
  assert.equal(cover, preview.url + 'cover.webp');
  assert.notEqual(external, cover);
  for (const [i, href] of [tile, external, cover].entries()) {
    assert.equal(new URL(href).origin, new URL(preview.url).origin);
    assert.equal(await (await fetch(href)).text(), assets[i + 1].file);
  }
});

test('additional video requests require literal public sources and a previously observed clip family', async () => {
  const { declaredClips } = await import('../skills/true-web-clone/scripts/capture.mjs');
  const base = 'https://media.test/';
  const assets = ['green', 'blue'].map(id => ({ url: base + id + '/preview.mp4', type: 'video/mp4' }));
  const data = [
    base + 'green/preview.mp4', base + 'yellow/preview.mp4',
    base + 'red/preview.mp4?token=no', base + 'red/preview.mp4#private', base + 'other/full.mp4',
    base + 'green/preview.mp4#t=2', base + 'purple/preview.mp4#t=0.75,3', base + 'purple/preview.mp4#t=1',
    base + 'teal/preview.mp4#t=3&token=x', base + 'purple/preview.mp4?sig=x#t=1',
    'https://another.test/yellow/preview.mp4', 'https://me@media.test/no/preview.mp4',
    base + 'blue/preview.mp4', base + 'yellow/preview.mp4'
  ];
  const html = '<script type="application/json">' + JSON.stringify(data).replaceAll('/', '\\u002F') +
    '</script><a href="' + base + 'checkout/preview.mp4">More</a>';
  assert.deepEqual(declaredClips(html, assets.slice(0,1)), []);
  assert.deepEqual(declaredClips(html, assets), [base + 'yellow/preview.mp4', base + 'purple/preview.mp4']);
  const many = JSON.stringify(Array.from({ length: 200 }, (_, i) => base + i + '/preview.mp4'));
  assert.equal(declaredClips('<script type="application/json">' + many + '</script>', assets).length, 64);
});
