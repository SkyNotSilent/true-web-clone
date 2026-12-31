import { createHash } from 'node:crypto';
import { lookup } from 'node:dns/promises';
import { BlockList, isIP } from 'node:net';
import { readFile, writeFile } from 'node:fs/promises';
import { basename, join } from 'node:path';
import { incidental } from './serve.mjs';

const sensitive = /^(?:access_token|token|signature|auth|key|api_key|password|session|x-amz-signature)$/i;
const maxBytes = 128 * 1024 * 1024;

// Automatic cross-origin scope is per request. A font never authorizes an API on that host.
const reserved = new BlockList();
for (const [network, bits] of [
  ['0.0.0.0', 8], ['10.0.0.0', 8], ['100.64.0.0', 10], ['127.0.0.0', 8],
  ['169.254.0.0', 16], ['172.16.0.0', 12], ['192.0.0.0', 24], ['192.168.0.0', 16],
  ['198.18.0.0', 15], ['224.0.0.0', 3]
]) reserved.addSubnet(network, bits);

export async function assetAllowed(url, type, resolve = lookup, source) {
  if (url.protocol !== 'https:' || url.port || !url.hostname.includes('.') || isIP(url.hostname) ||
      /\.(?:local|internal|localhost|invalid|home\.arpa)\.?$/i.test(url.hostname)) return false;
  const icon = type === 'other' && /\.(?:ico|svg|png|webp)$/i.test(url.pathname);
  if (!icon && !['image', 'font', 'media', 'stylesheet', 'script'].includes(type) &&
      !(['fetch', 'xhr'].includes(type) && /\.(?:js|mjs|json|wasm|glb|gltf|riv|sog|buf|bin|ktx2?|basis|hdr|exr|avif|webp|jpe?g|png|svg|woff2?|mp4|webm)$/i.test(url.pathname))) return false;
  const addresses = await resolve(url.hostname, { all: true }).catch(() => []);
  // Some system DNS proxies map every name, including the requested site, into 198.18/15.
  // Keep TLS verification on the original hostname. Never authorize a literal IP this way.
  const mapped = ({ address }) => isIP(address) === 4 && /^198\.1[89]\./.test(address);
  if (source && addresses.length && addresses.every(mapped)) {
    const home = new URL(source);
    if (home.protocol !== 'https:' || isIP(home.hostname)) return false;
    const homeIPs = await resolve(home.hostname, { all: true }).catch(() => []);
    return homeIPs.length > 0 && homeIPs.every(mapped);
  }
  return addresses.length > 0 && addresses.every(({ address }) => isIP(address) === 4
    ? !reserved.check(address)
    : isIP(address) === 6 && /^[23]/i.test(address));
}

// route.fetch can otherwise open a socket for every texture in a scene at once.
function limitConnections(max) {
  const queue = [];
  let free = max;
  return async task => {
    if (free) free--;
    else await new Promise(resolve => queue.push(resolve));
    try {
      return await task();
    } finally {
      if (queue.length) queue.shift()();
      else free++;
    }
  };
}

export function publicUrl(value) {
  const url = new URL(value);
  if (!['http:', 'https:'].includes(url.protocol) || url.username || url.password ||
      [...url.searchParams.keys()].some(key => sensitive.test(key))) {
    throw new Error('Use a public HTTP(S) URL without credentials or signed parameters');
  }
  url.hash = '';
  return url.href;
}

function assetPath(url) {
  const name = basename(new URL(url).pathname).replace(/[^\w.-]/g, '_').slice(-80);
  return 'assets/' + createHash('sha256').update(url).digest('hex').slice(0, 20) + '-' + name;
}

// A dynamic grid may activate different previews on each visit. Only accept
// literal JSON values in a family already seen playing on the page. Neither
// link crawling nor generation of URLs from IDs is necessary.
export function declaredClips(html, assets) {
  const family = url => url.origin + '/' + basename(url.pathname);
  const seen = new Set(), counts = new Map(), add = new Set();
  for (const asset of assets) {
    if (!/^video\//i.test(asset.type) || seen.has(asset.url)) continue;
    const url = new URL(asset.url);
    if (url.search || url.hash) continue;
    seen.add(asset.url);
    const key = family(url);
    counts.set(key, (counts.get(key) || 0) + 1);
  }
  if (![...counts.values()].some(n => n >= 2)) return [];
  for (const match of html.matchAll(/<script\b[^>]*\stype=["']application\/json["'][^>]*>([\s\S]*?)<\/script\s*>/gi)) {
    let value;
    try { value = JSON.parse(match[1]); } catch { continue; }
    const queue = [value];
    for (let i = 0; i < queue.length && i < 100000; i++) {
      const item = queue[i];
      if (item && typeof item === 'object') {
        for (const child of Object.values(item)) {
          if (queue.length >= 100000) break;
          queue.push(child);
        }
      }
      if (typeof item !== 'string' || item.length > 2048) continue;
      // The player keeps a numeric start/end fragment. HTTP never sends it.
      const file = item.replace(/#t=\d+(?:\.\d+)?(?:,\d+(?:\.\d+)?)?$/, '');
      if (seen.has(file) || !/^https:\/\/[^?#\\]+\.(mp4|webm)$/i.test(file) || !URL.canParse(file)) continue;
      const url = new URL(file);
      if (url.username || url.password || url.port || url.href !== file || !(counts.get(family(url)) >= 2)) continue;
      add.add(url.href);
      if (add.size >= 64) return [...add];
    }
  }
  return [...add];
}

export function recorder(dir, plan, { maxFiles = 1500 } = {}) {
  const entries = new Map();
  let total = 0;
  const origins = new Set([new URL(plan.url).origin, ...plan.origins]);
  const resolutions = new Map();
  const resolveHost = (host, options) => {
    if (!resolutions.has(host)) resolutions.set(host, lookup(host, options));
    return resolutions.get(host);
  };
  const skipped = new Set();
  const failed = new Set();
  const attempted = new Set();
  const recovered = [];
  const extraClips = [];
  const withSlot = limitConnections(8);

  async function store(url, type, body) {
    if (entries.has(url.href)) return true;
    if (entries.size >= maxFiles || total + body.length > maxBytes) return false;
    const file = url.href === plan.url ? 'index.html' : assetPath(url.href);
    entries.set(url.href, { url: url.href, file, type, bytes: body.length });
    total += body.length;
    await writeFile(join(dir, file), body);
    return true;
  }

  async function handle(route, seen) {
    const req = route.request();
    const url = new URL(req.url());
    attempted.add(url.origin + url.pathname);
    const skip = reason => {
      skipped.add(reason + ' ' + url.origin);
      return route.abort('blockedbyclient');
    };
    if (req.method() !== 'GET') return skip(req.method());
    if (incidental(url)) return skip('incidental');
    if (req.isNavigationRequest() && url.href !== plan.url) return skip('navigation');
    if (req.headers().authorization) return skip('authorization');
    try { publicUrl(url); } catch { return skip('private'); }
    if (!origins.has(url.origin) && !(plan.publicAssets && await assetAllowed(url, req.resourceType(), resolveHost, plan.url))) {
      return skip('external ' + req.resourceType());
    }
    return withSlot(() => collect(route, seen, url, skip));
  }

  // Follow an asset's redirect one hop at a time. Every hop passes the same checks as a
  // direct request before it is contacted. A refused hop leaves the redirect as a failure.
  async function follow(route, response, url, headers) {
    const type = route.request().resourceType();
    for (let hops = 0; hops < 5 && [301, 302, 303, 307, 308].includes(response.status()); hops++) {
      const location = response.headers().location;
      if (!location || !URL.canParse(location, url)) break;
      const next = new URL(location, url);
      try { publicUrl(next); } catch { break; }
      if (incidental(next)) break;
      if (!origins.has(next.origin) && !(plan.publicAssets && await assetAllowed(next, type, resolveHost, plan.url))) break;
      if (next.origin !== url.origin) headers = { ...headers, cookie: '' };
      await response.dispose();
      url = next;
      response = await route.fetch({ url: url.href, maxRedirects: 0, maxRetries: 1, timeout: Math.min(plan.timeoutMs, 30000), headers });
    }
    return { response, url };
  }

  async function collect(route, seen, url, skip) {
    if (!entries.has(url.href) && (entries.size >= maxFiles || total >= maxBytes)) return skip('budget');
    // Observe the public GET once. Never let the client follow a redirect unchecked.
    let response, final = url;
    try {
      const headers = route.request().headers();
      delete headers.range;
      if (!origins.has(url.origin)) headers.cookie = '';
      response = await route.fetch({ maxRedirects: 0, maxRetries: 1, timeout: Math.min(plan.timeoutMs, 30000), headers });
      if (!route.request().isNavigationRequest()) {
        ({ response, url: final } = await follow(route, response, url, headers));
      }
      const status = response.status();
      if (status !== 200) {
        failed.add(status + ' ' + url.origin + url.pathname);
        return await route.fulfill({ status: status >= 300 && status < 400 ? 502 : status, body: '' });
      }
      if (!entries.has(url.href)) {
        const type = response.headers()['content-type'] || 'application/octet-stream';
        const external = !origins.has(url.origin);
        if ((external || !origins.has(final.origin)) && /text\/html|application\/xhtml/i.test(type)) return skip('external HTML');
        if (external && !plan.origins.includes(url.origin)) plan.origins.push(url.origin);
        if (!await store(url, type, await response.body())) return skip('budget');
      }
      seen.add(url.pathname + url.search);
      await route.fulfill({ response });
    } catch (e) {
      failed.add(url.pathname + ' ' + e.message.split('\n')[0].slice(0, 150));
      await route.abort().catch(() => {});
    } finally {
      await response?.dispose();
    }
  }

  // A locally rendered frame can request a different image in a sequence. Only fill
  // actual same-origin static misses, once, without revisiting blocked source paths.
  async function recover(browser, missing) {
    const home = new URL(plan.url).origin;
    const candidates = [...new Set(missing)].filter(path =>
      /^\/(?!\/|__twc\/|api\/)[^?#\\]+[.](?:webp|avif|png|jpe?g|gif|svg|woff2?|ktx2?|glb|riv)$/i.test(path) &&
      !attempted.has(home + path)
    ).slice(0, 24);
    if (!candidates.length || entries.size >= maxFiles || total >= maxBytes) return false;
    const context = await browser.newContext();
    try {
      await Promise.all(candidates.map(path => withSlot(async () => {
        const url = new URL(home + path);
        if (url.origin !== home || url.pathname !== path || incidental(url)) return;
        let response;
        try {
          response = await context.request.get(url.href, { headers: { cookie: '' }, maxRedirects: 0, timeout: 10000 });
          const type = response.headers()['content-type'] || '';
          if (response.status() !== 200 || !/^(image\/|font\/|model\/|application\/octet-stream)/i.test(type)) return;
          if (await store(url, type, await response.body())) recovered.push(url.href);
        } catch {
          failed.add('unresolved media ' + path);
        } finally {
          await response?.dispose();
        }
      })));
    } finally {
      await context.close();
    }
    return recovered.length > 0;
  }

  async function completeClips(browser) {
    if (!plan.declaredMedia || [...failed].some(f => /^(401|403|429) /.test(f))) return;
    const candidates = declaredClips(await readFile(join(dir, 'index.html'), 'utf8'), entries.values());
    if (!candidates.length) return;
    const context = await browser.newContext({ serviceWorkers: 'block' });
    try {
      for (const href of candidates) {
        if (entries.size >= maxFiles || total >= maxBytes) break;
        const url = new URL(href);
        if (attempted.has(href) || incidental(url) || !await assetAllowed(url, 'media', resolveHost, plan.url)) continue;
        attempted.add(href);
        let response;
        try {
          response = await context.request.get(href, { headers: { cookie: '' }, maxRedirects: 0, timeout: 12000 });
          const type = response.headers()['content-type'] || '';
          if (response.status() !== 200 || !/^video\/(mp4|webm)\b/i.test(type)) {
            failed.add(response.status() + ' additional video ' + href);
            if ([401, 403, 429].includes(response.status())) break;
            continue;
          }
          if (!await store(url, type, await response.body())) {
            skipped.add('budget ' + url.origin);
            break;
          }
          extraClips.push(href);
        } catch {
          failed.add('unresolved additional video ' + href);
        } finally {
          await response?.dispose();
        }
      }
    } finally { await context.close(); }
  }

  return {
    handle, recover, completeClips,
    manifest: () => ({ plan, assets: [...entries.values()], bytes: total, recovered, extraClips, failed: [...failed], skipped: [...skipped] })
  };
}
