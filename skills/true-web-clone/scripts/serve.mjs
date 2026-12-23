// Copied into each capture. Preview only the exact routes in its manifest.
import { createServer } from 'node:http';
import { readFile, realpath } from 'node:fs/promises';
import { dirname, join, sep } from 'node:path';
import { fileURLToPath, pathToFileURL } from 'node:url';

function prefix(origin, home) {
  return origin === home ? '' : '/__twc/' + encodeURIComponent(origin);
}

function routeKey(url, home) {
  const { origin, pathname, search } = new URL(url);
  return prefix(origin, home) + pathname + search;
}

// Omit known tracking and advertising scripts on both sides.
export function incidental(url) {
  return /(^|\.)(doubleclick\.net|carbonads\.(com|net)|google-analytics\.com|googletagmanager\.com|cloudflareinsights\.com|usefathom\.com|contentsquare\.net)$/i.test(url.hostname)
    || url.pathname === '/cdn-cgi/rum';
}

function stripScripts(html, home) {
  return html.replace(/<script\b[^>]*?\ssrc=["']([^"']+)["'][^>]*>\s*<\/script>/gi, (tag, src) => {
    if (URL.canParse(src, home) && incidental(new URL(src, home))) return '';
    return tag;
  });
}

// Leave files editable. Map absolute origins at serve time so port changes are safe.
export function localize(text, origins, local) {
  for (const origin of origins) {
    const target = local + prefix(origin, origins[0]);
    const escaped = origin.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
    const pattern = new RegExp(escaped + '(?=[/?#"\'\u0060\\\\\\s]|$)', 'g');
    text = text.replace(pattern, target);
    text = text.replaceAll(origin.replaceAll('/', '\\/') + '\\/', target.replaceAll('/', '\\/') + '\\/');
    // Some loaders prepend location.protocol themselves.
    text = text.replaceAll('//' + new URL(origin).host + '/', target.slice('http:'.length) + '/');
  }
  return text;
}

// Runs in the preview, separate from the original HTML. Never replace nested
// controls or HTML. Frameworks may mount a target after DOMContentLoaded.
function applyChanges(changes) {
  const applied = new WeakSet();
  const apply = () => {
    for (const rule of changes) {
      const nodes = document.querySelectorAll(rule.selector);
      if (nodes.length !== 1) continue;
      const el = nodes[0];
      if (applied.has(el) || !el.closest('body') || el.matches('script,style,iframe,object,embed,link,meta,noscript,template')) continue;
      applied.add(el);
      if (rule.text !== undefined && !el.children.length && el.textContent !== rule.text) el.textContent = rule.text;
      for (const [key, value] of Object.entries(rule.style || {})) el.style.setProperty(key, value, 'important');
      if (rule.src && el instanceof HTMLImageElement) {
        el.removeAttribute('srcset');
        el.src = rule.src;
      }
    }
  };
  const start = () => {
    apply();
    const observer = new MutationObserver(apply);
    observer.observe(document.body, { childList: true, subtree: true });
    setTimeout(() => observer.disconnect(), 4000);
  };
  if (document.readyState === 'loading') document.addEventListener('DOMContentLoaded', start);
  else start();
}

export async function serve(dir, { studio = '' } = {}) {
  const root = await realpath(dir);
  const { assets, plan } = JSON.parse(await readFile(join(root, 'ASSETS.json'), 'utf8'));
  const home = new URL(plan.url).origin;
  const origins = [home, ...plan.origins];
  const routes = new Map(assets.map(asset => [routeKey(asset.url, home), asset]));
  let extra = studio;
  if (plan.edited) {
    const file = await realpath(join(root, 'CHANGES.json'));
    if (!file.startsWith(root + sep)) throw new Error('Changes must be inside the preview folder');
    const json = JSON.stringify(JSON.parse(await readFile(file, 'utf8'))).replaceAll('<', '\\u003c');
    extra = '(' + applyChanges.toString() + ')(' + json + ');\n' + extra;
  }
  // Files covered by subresource integrity must keep their original bytes.
  const exact = new Set();
  const html = await readFile(join(root, 'index.html'), 'utf8');
  for (const [tag] of html.matchAll(/<(?:script|link)\b[^>]*\sintegrity\s*=[^>]*>/gi)) {
    const src = tag.match(/\s(?:src|href)=["']([^"']+)["']/i)?.[1];
    if (src && URL.canParse(src, plan.url)) exact.add(new URL(src.replaceAll('&amp;', '&'), plan.url).href);
  }
  const server = createServer(async (req, res) => {
    const reject = code => res.writeHead(code).end();
    if (req.headers.host !== new URL(local).host || !['GET', 'HEAD'].includes(req.method)) return reject(403);
    const asset = routes.get(req.url);
    if (!asset || !/^(index\.html|assets\/[\w.-]+)$/.test(asset.file)) return reject(404);
    try {
      const file = await realpath(join(root, asset.file));
      if (!file.startsWith(root + sep)) return reject(403);
      let bytes = await readFile(file);
      if (!exact.has(asset.url) && /^text\/|javascript|json|svg\+xml/i.test(asset.type)) {
        bytes = Buffer.from(localize(bytes.toString(), origins, local));
      }
      const headers = {
        'Content-Type': asset.type,
        'Content-Security-Policy': "default-src 'self' data: blob: 'unsafe-inline' 'unsafe-eval'; form-action 'none'; base-uri 'self'; frame-ancestors 'none'; object-src 'none'",
        'Referrer-Policy': 'no-referrer',
        'Cache-Control': 'no-store'
      };
      if (asset.file === 'index.html') {
        const guard = `<script>document.addEventListener('click',e=>{const a=e.target.closest?.('a');if(a&&a.origin!==location.origin)e.preventDefault()},true)</script>`;
        let markup = stripScripts(bytes.toString(), home).replace(/<head(?:\s[^>]*)?>/i, '$&' + guard);
        if (extra) {
          const tag = '<script>' + extra + '</script>';
          markup = /<\/body\s*>/i.test(markup) ? markup.replace(/<\/body\s*>/i, end => tag + end) : markup + tag;
        }
        bytes = Buffer.from(markup);
      }
      if (req.headers.range && /^(video|audio)\//.test(asset.type)) {
        const range = /^bytes=(\d+)-(\d*)$/.exec(req.headers.range);
        if (!range) return reject(416);
        const start = Number(range[1]);
        const end = Math.min(Number(range[2] || bytes.length - 1), bytes.length - 1);
        if (start > end) return reject(416);
        headers['Content-Range'] = 'bytes ' + start + '-' + end + '/' + bytes.length;
        headers['Accept-Ranges'] = 'bytes';
        headers['Content-Length'] = end - start + 1;
        return res.writeHead(206, headers).end(bytes.subarray(start, end + 1));
      }
      headers['Content-Length'] = bytes.length;
      res.writeHead(200, headers).end(bytes);
    } catch {
      reject(404);
    }
  });
  await new Promise((resolve, reject) => server.once('error', reject).listen(0, '127.0.0.1', resolve));
  const local = 'http://127.0.0.1:' + server.address().port;
  return { server, url: local + routeKey(plan.url, home) };
}

if (process.argv[1] && import.meta.url === pathToFileURL(process.argv[1]).href) {
  const { url } = await serve(dirname(fileURLToPath(import.meta.url)));
  console.log(url);
}
