// Copied into each capture. Preview only the exact routes in its manifest.
import { createServer } from 'node:http';
import { readFile, realpath } from 'node:fs/promises';
import { dirname, join, sep } from 'node:path';
import { fileURLToPath, pathToFileURL } from 'node:url';

function prefix(origin, home, direct) {
  return origin === home || direct?.has(origin) ? '' : '/__twc/' + encodeURIComponent(origin);
}

function routeKey(url, home, direct) {
  const { origin, pathname, search } = new URL(url);
  return prefix(origin, home, direct) + pathname + search;
}

// Some loaders index compressed textures by URL.pathname. Keep the path
// stable only when that host's entire captured path set is unambiguous.
function directOrigins(assets, plan) {
  const direct = new Set();
  if (!(plan.preservePaths ?? plan.experience)) return direct;
  const seen = new Map(), conflicts = new Set();
  for (const asset of assets) {
    const { origin, pathname } = new URL(asset.url);
    if (pathname.startsWith('/__twc/')) conflicts.add(origin);
    if (seen.has(pathname) && seen.get(pathname) !== origin) {
      conflicts.add(origin);
      conflicts.add(seen.get(pathname));
    }
    seen.set(pathname, origin);
    direct.add(origin);
  }
  for (const origin of conflicts) direct.delete(origin);
  return direct;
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
export function localize(text, origins, local, direct) {
  for (const origin of origins) {
    const target = local + prefix(origin, origins[0], direct);
    const escaped = origin.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
    const pattern = new RegExp(escaped + '(?=[/?#"\'\u0060\\\\\\s]|$)', 'g');
    text = text.replace(pattern, target);
    text = text.replaceAll(origin.replaceAll('/', '\\/') + '\\/', target.replaceAll('/', '\\/') + '\\/');
    // Hydration data often encodes slashes as Unicode escapes. Map only the
    // captured origin, without decoding paths or unrelated strings.
    if (text.includes('\\u002')) {
      const unicode = new RegExp(escaped.replaceAll('/', '\\\\u002[fF]') + '(?=\\\\u002[fF]|[/?#"\']|$)', 'g');
      text = text.replace(unicode, target.replaceAll('/', '\\u002F'));
    }
    // Some loaders prepend location.protocol themselves.
    text = text.replaceAll('//' + new URL(origin).host + '/', target.slice('http:'.length) + '/');
  }
  return text;
}

// React Server Components can stream byte-counted fields across multiple
// script tags. Even a one-byte change to a URL inside can truncate a record.
function localizeDocument(text, origins, local, direct) {
  // A URL printed in text is part of the copy. Changing it can cause the
  // framework to abandon hydration, even when every resource loads.
  const markup = /<!--[\s\S]*?-->|<(script|style|textarea|title)\b(?:[^>"']|"[^"]*"|'[^']*')*>[\s\S]*?<\/\1\s*>|<[a-z](?:[^>"']|"[^"]*"|'[^']*')*>/gi;
  return text.replace(markup, (chunk, tag) => {
    if (!chunk.includes('//') && !chunk.includes('\\/') && !/\\u002f/i.test(chunk)) return chunk;
    if (chunk.startsWith('<!--') || /^(textarea|title)$/i.test(tag)) return chunk;
    if (/^script$/i.test(tag) && /\b__next_f\b/.test(chunk)) return chunk;
    return localize(chunk, origins, local, direct);
  });
}

// Runs in the preview, separate from the original HTML. Never replace nested
// controls or HTML. Frameworks may mount a target after DOMContentLoaded.
function applyChanges(changes) {
  const seen = new WeakMap();
  const normalize = value => value.trim().replace(/\s+/g, ' ');
  function label(el) {
    const parts = [...el.childNodes].filter(n => n.nodeType === Node.TEXT_NODE && n.data.trim());
    return parts.length === 1 ? parts[0] : null;
  }
  // A responsive text splitter may read the desktop markup before replacing
  // it with its own animated lines. Only reflow explicitly matched plain copy.
  function reflowable(el, rule) {
    return rule.timing === 'before' && rule.matchText && rule.text?.trim() &&
      !rule.preserveChildren && !window.__next_f && el.matches('h1,h2,h3,h4,h5,h6,p') &&
      !el.closest('a,button,form,[contenteditable],[role=button],[role=link]') &&
      el.children.length > 0 && [...el.childNodes].every(n => n.nodeType === Node.TEXT_NODE ||
        (n.nodeName === 'BR' && !n.attributes.length));
  }
  // Use the fewest available lines, then balance that many lines. Surplus
  // text nodes stay in the DOM so existing animation targets still work.
  function fit(rows, pieces, widths) {
    const limit = Math.min(...rows.map(n => {
      const css = getComputedStyle(n);
      return n.clientWidth - parseFloat(css.paddingLeft) - parseFloat(css.paddingRight);
    }));
    if (!Number.isFinite(limit) || !limit || widths.some(w => w > limit)) return;
    function wrap(width) {
      const lines = [];
      let total = 0, start = 0;
      for (let i = 0; i < widths.length; i++) {
        if (total + widths[i] > width) {
          lines.push(pieces.slice(start, i).join(''));
          if (lines.length >= rows.length) return;
          start = i;
          total = 0;
        }
        total += widths[i];
      }
      lines.push(pieces.slice(start).join(''));
      return lines;
    }
    let best = wrap(limit);
    if (!best) return;
    let low = Math.max(...widths), high = limit;
    while (high - low > 1) {
      const mid = (high + low) / 2;
      const result = wrap(mid);
      if (result && result.length <= best.length) {
        best = result;
        high = mid;
      } else low = mid;
    }
    return best;
  }
  // Some animation engines turn a paragraph into a different number of
  // masked lines at each width. Edit only their plain text nodes in place.
  function writeLines(el, rule) {
    const rows = [...el.querySelectorAll(rule.lineSelector)];
    if (!rows.length || rows.length > 32 || el.querySelector('a,button,input,textarea,select,[role=button]')) return false;
    const labels = rows.map(row => !row.children.length && label(row));
    if (labels.some(n => !n || n.parentElement.closest('script,style,template,svg,button,a,[role=button]'))) return false;
    const compact = text => text.replace(/\s+/g, '');
    if (compact(labels.map(n => n.data).join('')) !== compact(el.textContent)) return false;
    if ([el.textContent, labels.map(n => n.data).join(' ')].some(v => normalize(v) === normalize(rule.text))) return true;
    if (seen.has(el) && el.textContent !== seen.get(el)) return false;
    const text = normalize(rule.text);
    let pieces = text.match(/\S+\s*/g);
    if (pieces.length < rows.length && !/\s/.test(text) && /[\p{Script=Han}\p{Script=Kana}\p{Script=Hiragana}]/u.test(text)) {
      pieces = [...new Intl.Segmenter().segment(text)].map(s => s.segment);
    }
    if (!rule.fitLines && pieces.length < rows.length) return false;
    // A shorter label can shrink an inline wrapper. Resize-driven splitters
    // then restore the old words indefinitely. Keep its slot at this width
    // but let it shrink with the viewport. Leave CSS minimums alone.
    for (let box = rows[0].parentElement; box && el.contains(box); box = box.parentElement) {
      if (!box.contains(rows.at(-1))) continue;
      const css = getComputedStyle(box);
      if (css.display === 'inline-block' && /^(0px|auto)$/.test(css.minInlineSize) &&
          parseFloat(css.inlineSize) > 0 && !box.style.minInlineSize) {
        box.style.minInlineSize = 'min(100%, ' + css.inlineSize + ')';
      }
    }
    const ctx = document.createElement('canvas').getContext('2d');
    const style = getComputedStyle(rows[0]);
    const px = rule.style?.['font-size'];
    const size = rule.fitLines && px?.endsWith('px') ? px : style.fontSize;
    ctx.font = [style.fontStyle, style.fontWeight, size, style.fontFamily].join(' ');
    if (style.letterSpacing !== 'normal') ctx.letterSpacing = style.letterSpacing;
    const widths = pieces.map(piece => ctx.measureText(piece).width);
    if (rule.fitLines) {
      const lines = fit(rows, pieces, widths);
      if (!lines) return false;
      if (!seen.has(el)) seen.set(el, el.textContent);
      labels.forEach((label, i) => { label.data = lines[i] ?? ''; });
      return true;
    }
    let remaining = widths.reduce((total, width) => total + width, 0), start = 0;
    if (!seen.has(el)) seen.set(el, el.textContent);
    for (let i = 0; i < rows.length; i++) {
      const count = rows.length - i, target = remaining / count;
      let end = start + 1, width = widths[start];
      while (end <= pieces.length - count &&
          (count === 1 || width + widths[end] / 2 <= target)) width += widths[end++];
      labels[i].data = pieces.slice(start, end).join('');
      remaining -= width;
      start = end;
    }
    return true;
  }
  // Some text effects paint each word twice (for example a base and a
  // highlight). Only change complete, unambiguous groups of plain leaves.
  function wordLayers(el, rule) {
    const protectedNodes = 'a,button,form,input,textarea,select,[role=button],[contenteditable],script,style,svg,template';
    if (el.closest(protectedNodes) || el.querySelector(protectedNodes + ',[aria-label]')) return;
    const original = normalize(rule.matchText);
    const words = original.split(' ');
    const slots = [...el.querySelectorAll(rule.wordSelector)];
    if (slots.length !== words.length || slots.length > 64 ||
        (el.hasAttribute('aria-label') && normalize(el.getAttribute('aria-label')) !== original)) return;
    const groups = slots.map(n => [n, ...n.querySelectorAll('*')]
      .filter(node => !node.children.length && node.textContent.trim()).map(label));
    if (groups.some((group, i) => !group.length || group.length > 4 ||
        group.some(node => !node || node.data.trim() !== words[i]))) return;
    const leaves = groups.flat();
    if (new Set(leaves).size !== leaves.length ||
        leaves.map(n => n.data.trim()).join('') !== el.textContent.replace(/\s/g, '')) return;
    return groups;
  }
  // Use a native descendant rule so a theme switch immediately gives the
  // page its own color back, even after the bounded observer has stopped.
  const tints = new Map();
  function tint(el, rule) {
    if (!tints.has(rule)) {
      const attribute = 'data-twc-tint-' + crypto.randomUUID();
      const sheet = new CSSStyleSheet();
      sheet.insertRule(rule.colorWhen + ' [' + attribute + '] { color: ' + rule.style.color + ' !important }');
      document.adoptedStyleSheets.push(sheet);
      tints.set(rule, attribute);
    }
    const attribute = tints.get(rule);
    if (!el.hasAttribute(attribute)) el.setAttribute(attribute, '');
  }
  const matched = new WeakMap();
  const apply = (early = false) => {
    for (const rule of changes) {
      if (early && rule.timing !== 'before') continue;
      let nodes = [...document.querySelectorAll(rule.selector)];
      if (rule.visibleOnly) nodes = nodes.filter(n => n.checkVisibility({ visibilityProperty: true, opacityProperty: true }));
      const target = n => rule.preserveChildren ? label(n) : n;
      if (rule.matchText) nodes = nodes.filter(n => {
        if (rule.wordSelector) return matched.get(n) === rule || wordLayers(n, rule);
        const value = target(n);
        if (!value) return false;
        if (matched.get(value) === rule) return true;
        const candidates = [value.textContent, rule.preserveChildren ? '' : n.innerText || ''];
        if (reflowable(n, rule)) candidates.push([...n.childNodes].map(c => c.textContent).join(' '));
        return candidates.some(v => normalize(v) === normalize(rule.matchText));
      });
      if (nodes.length !== 1) continue;
      const el = nodes[0];
      if (!el.closest('body') || el.matches('script,style,iframe,object,embed,link,meta,noscript,template')) continue;
      const value = target(el);
      if (!value) continue;
      // Restore an edit after hydration, without overwriting later state
      // labels (e.g. an Open button legitimately becoming Close).
      const first = !seen.has(value);
      if (rule.lineSelector && !writeLines(el, rule)) continue;
      if (rule.wordSelector) {
        const groups = wordLayers(el, rule);
        if (!groups) continue;
        const words = normalize(rule.text).split(' ');
        groups.forEach((group, i) => {
          for (const node of group) {
            const next = node.data.replace(/\S+/, () => words[i] ?? '');
            if (next !== node.data) node.data = next;
          }
        });
        if (el.hasAttribute('aria-label')) el.setAttribute('aria-label', normalize(rule.text));
      }
      if (rule.matchText) matched.set(value, rule);
      if (!seen.has(value)) seen.set(value, value.textContent);
      if (early && reflowable(el, rule)) {
        const lines = rule.text.split(/\r?\n/);
        const content = [];
        for (const line of lines) {
          if (content.length) content.push(document.createElement('br'));
          content.push(document.createTextNode(line));
        }
        if (normalize(el.getAttribute('aria-label') || '') === normalize(rule.matchText)) {
          el.setAttribute('aria-label', normalize(rule.text));
        }
        el.replaceChildren(...content);
      }
      if (!rule.lineSelector && !rule.wordSelector && rule.text !== undefined && (rule.preserveChildren || !el.children.length) &&
          value.textContent === seen.get(value)) {
        const replacement = rule.preserveChildren
          ? value.textContent.replace(/\S(?:[\s\S]*\S)?/, () => rule.text)
          : rule.text;
        if (value.textContent !== replacement) value.textContent = replacement;
      }
      for (const [key, value] of Object.entries(rule.style || {})) {
        if (key === 'color' && rule.colorWhen) { tint(el, rule); continue; }
        if (first || el.style.getPropertyPriority(key) !== 'important') el.style.setProperty(key, value, 'important');
      }
      if (rule.fill && (first || el.style.getPropertyPriority('-webkit-text-fill-color') !== 'important')) {
        el.style.setProperty('-webkit-text-fill-color', rule.fill, 'important');
      }
      if (first && rule.src && el instanceof HTMLImageElement) {
        el.removeAttribute('srcset');
        el.src = rule.src;
      }
    }
  };
  const start = () => {
    let pending, end;
    function schedule() {
      if (pending) return;
      pending = setTimeout(() => { pending = null; apply(); }, 45);
    }
    const observer = new MutationObserver(schedule);
    function watch() {
      schedule();
      observer.observe(document.body, { childList: true, subtree: true, characterData: true,
        attributeFilter: ['hidden', 'aria-hidden', 'class'] });
      clearTimeout(end);
      end = setTimeout(() => observer.disconnect(), 5000);
    }
    // A menu or dialog can first mount long after the original page load.
    for (const event of ['load', 'click', 'keydown', 'resize', 'scrollend', 'transitionend']) {
      window.addEventListener(event, watch, { capture: true, passive: true });
    }
    watch();
  };
  // Opt in only for plain markup that will later be split into animated words.
  apply(true);
  // A server-rendered app must hydrate its original markup before ordinary
  // changes. Editing its text during hydration can make it discard the UI.
  if (window.__next_f) {
    const hydrated = () => setTimeout(start, 650);
    if (document.readyState === 'complete') hydrated();
    else window.addEventListener('load', hydrated, { once: true });
  } else if (document.readyState === 'loading') document.addEventListener('DOMContentLoaded', start);
  else start();
}

export async function serve(dir, { studio = '' } = {}) {
  const root = await realpath(dir);
  const { assets, plan } = JSON.parse(await readFile(join(root, 'ASSETS.json'), 'utf8'));
  const home = new URL(plan.url).origin;
  const origins = [home, ...plan.origins];
  const direct = directOrigins(assets, plan);
  const routes = new Map();
  for (const asset of assets) {
    const key = routeKey(asset.url, home, direct);
    if (routes.has(key)) throw new Error('Ambiguous local route. Review the capture origins.');
    routes.set(key, asset);
  }
  let extra = studio;
  if (plan.edited) {
    const file = await realpath(join(root, 'CHANGES.json'));
    if (!file.startsWith(root + sep)) throw new Error('Changes must be inside the preview folder');
    // The captured page may have no charset or use a legacy encoding.
    // Keep the injected JSON ASCII-only without re-encoding its host document.
    const json = JSON.stringify(JSON.parse(await readFile(file, 'utf8')))
      .replace(/[<\u007f-\uffff]/g, ch => '\\u' + ch.charCodeAt(0).toString(16).padStart(4, '0'));
    extra = '(' + applyChanges.toString() + ')(' + json + ');\n' + extra;
  }
  // A script covered by subresource integrity keeps its original bytes. A stylesheet has
  // to point at captured fonts and images, so its tag gives up the hash instead.
  const styles = new Set(assets.filter(a => /^text\/css\b/i.test(a.type)).map(a => a.url));
  const hashed = /<(?:script|link)\b[^>]*\sintegrity\s*=[^>]*>/gi;
  const target = tag => {
    const src = tag.match(/\s(?:src|href)=["']([^"']+)["']/i)?.[1]?.replaceAll('&amp;', '&');
    return src && URL.canParse(src, plan.url) ? new URL(src, plan.url).href : null;
  };
  const releaseStyles = html => html.replace(hashed, tag => styles.has(target(tag))
    ? tag.replace(/\sintegrity\s*=\s*(?:"[^"]*"|'[^']*'|[^\s>]+)/i, '') : tag);
  const exact = new Set();
  const html = await readFile(join(root, 'index.html'), 'utf8');
  for (const [tag] of html.matchAll(hashed)) {
    if (!styles.has(target(tag))) exact.add(target(tag));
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
      if (!exact.has(asset.url) && !/^text\/x-component\b/i.test(asset.type) &&
          /^text\/|javascript|json|svg\+xml/i.test(asset.type)) {
        bytes = Buffer.from(asset.file === 'index.html'
          ? localizeDocument(releaseStyles(bytes.toString()), origins, local, direct)
          : localize(bytes.toString(), origins, local, direct));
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
