import assert from 'node:assert/strict';
import { test } from 'node:test';
import { mkdtemp, mkdir, writeFile, symlink } from 'node:fs/promises';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { localize, serve } from '../skills/true-web-clone/scripts/serve.mjs';
import { publicUrl } from '../skills/true-web-clone/scripts/capture.mjs';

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
});

test('serve only registered files, remove excluded scripts and honor byte ranges', async t => {
  const root = await mkdtemp(join(tmpdir(), 'twc-'));
  const dir = join(root, 'site');
  await mkdir(join(dir, 'assets'), { recursive: true });
  const url = 'https://site.test/';
  const assets = [
    { url, file: 'index.html', type: 'text/html' },
    { url: url + 'a.mp4', file: 'assets/a.mp4', type: 'video/mp4' },
    { url: url + 'original.css', file: 'assets/original.css', type: 'text/css' },
    { url: url + 'elsewhere', file: 'assets/link', type: 'text/plain' }
  ];
  await writeFile(join(dir, 'ASSETS.json'), JSON.stringify({ assets, plan: { url, origins: [] } }));
  const css = 'body {background: url(https://site.test/picture.webp)}';
  await writeFile(join(dir, 'assets/original.css'), css);
  await writeFile(join(dir, 'index.html'), '<head><link href="/original.css" integrity="example"><script src="//cdn.carbonads.com/a.js"></script><script src="/main.js"></script></head>');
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
  assert.equal(await (await fetch(preview.url + 'original.css')).text(), css);
  const range = await fetch(preview.url + 'a.mp4', { headers: { Range: 'bytes=2-4' } });
  assert.equal(range.status, 206);
  assert.equal(range.headers.get('content-range'), 'bytes 2-4/6');
  assert.equal(await range.text(), '234');
  assert.equal((await fetch(preview.url + 'ASSETS.json')).status, 404);
  assert.equal((await fetch(preview.url + 'elsewhere')).status, 403);
  assert.equal((await fetch(preview.url, { method: 'POST' })).status, 403);
});

test('discover public static origins without granting access to arbitrary endpoints', async () => {
  const { assetAllowed } = await import('../skills/true-web-clone/scripts/capture.mjs');
  const allow = (url, type, addresses = ['203.1.2.3']) =>
    assetAllowed(new URL(url), type, async () => addresses.map(address => ({ address })));
  assert(await allow('https://new.cdn.test/a.css?v=3', 'stylesheet'));
  assert(await allow('https://new.cdn.test/picture', 'image'));
  assert(await allow('https://new.cdn.test/scene.glb', 'fetch'));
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
