// Create a standalone local variant. No source network requests or writes to the capture.
import { copyFile, mkdir, readFile, realpath, writeFile } from 'node:fs/promises';
import { basename, dirname, join, resolve, sep } from 'node:path';
import { parseArgs } from 'node:util';
import { PNG } from 'pngjs';
import { baseView, profiles } from './profiles.mjs';
import { serve } from './serve.mjs';
import { inspectView } from './discover.mjs';
import { observe } from './check.mjs';
import { captionVisible, launch, responseIssues, timeline, validRegion } from './experience.mjs';

const usage = 'node edit.mjs CAPTURE edits.json --out NEW_DIR | --studio CAPTURE | --verify VARIANT';
const read = async file => JSON.parse(await readFile(file, 'utf8'));
const save = (file, value) => writeFile(file, JSON.stringify(value, null, 2) + '\n');
const colors = new Set(['color', 'background-color', 'border-color']);
const lengths = new Set(['font-size', 'border-radius', 'letter-spacing']);
const allowed = new Set(['selector', 'text', 'style', 'image', 'visibleOnly', 'after', 'matchText', 'timing',
  'differenceBackdrop', 'preserveChildren', 'lineSelector', 'fitLines', 'keepColorOut', 'wordSelector', 'colorWhen']);
const rgb = hex => hex.slice(1).match(/../g).map(v => parseInt(v, 16));
const hex = channels => '#' + channels.map(n => n.toString(16).padStart(2, '0')).join('');

// Difference compositing uses abs(backdrop - ink) in each channel. Only
// compensate if the author supplied a verified, stable backdrop.
function differenceFill(backdrop, target) {
  const bg = rgb(backdrop);
  return hex(rgb(target).map((v, i) => {
    if (bg[i] >= v) return bg[i] - v;
    if (bg[i] + v <= 255) return bg[i] + v;
    throw new Error('Requested color is unreachable on this difference backdrop');
  }));
}

function validate(rules) {
  if (!Array.isArray(rules) || !rules.length || rules.length > 100) throw new Error('Supply 1–100 changes');
  const selectors = new Set();
  for (const rule of rules) {
    if (!rule || typeof rule.selector !== 'string' || !rule.selector.trim() || rule.selector.length > 1024 ||
        selectors.has(rule.selector) || Object.keys(rule).some(k => !allowed.has(k))) {
      throw new Error('Each change needs a unique selector and supported fields');
    }
    selectors.add(rule.selector);
    if (rule.visibleOnly !== undefined && typeof rule.visibleOnly !== 'boolean') throw new Error('visibleOnly must be boolean');
    const validStep = n => Number.isSafeInteger(n) && n >= 0;
    const schedule = value => validStep(value) || (Array.isArray(value) && value.length > 0 && value.length <= 64 &&
      value.every(validStep) && new Set(value).size === value.length);
    if (rule.after !== undefined && !schedule(rule.after) &&
        !(rule.after && Object.keys(rule.after).length === 2 && schedule(rule.after.desktop) && schedule(rule.after.mobile))) {
      throw new Error('after needs step indexes or a desktop and mobile pair');
    }
    if (rule.timing !== undefined && rule.timing !== 'before') throw new Error('Unsupported edit timing');
    if (rule.matchText !== undefined && (typeof rule.matchText !== 'string' || !rule.matchText.trim() ||
        rule.matchText.length > 10000)) throw new Error('Use a nonempty matchText');
    if (rule.text !== undefined && (typeof rule.text !== 'string' || rule.text.length > 10000)) {
      throw new Error('Use plain text up to 10000 characters');
    }
    if ((rule.preserveChildren !== undefined && typeof rule.preserveChildren !== 'boolean') ||
        (rule.preserveChildren && !rule.text?.trim())) {
      throw new Error('preserveChildren must be boolean and needs a nonempty text label when enabled');
    }
    if (rule.lineSelector !== undefined && (typeof rule.lineSelector !== 'string' || !rule.lineSelector.trim() ||
        rule.lineSelector.length > 1024 || !rule.text?.trim() || rule.preserveChildren || rule.timing)) {
      throw new Error('Use lineSelector with a text replacement after animation setup, without preserveChildren');
    }
    if (rule.fitLines !== undefined && (typeof rule.fitLines !== 'boolean' || !rule.lineSelector)) {
      throw new Error('fitLines needs a boolean and a lineSelector');
    }
    if (rule.wordSelector !== undefined && (typeof rule.wordSelector !== 'string' || !rule.wordSelector.trim() ||
        rule.wordSelector.length > 1024 || !rule.matchText || !rule.text?.trim() || rule.lineSelector ||
        rule.timing || rule.preserveChildren || rule.text.trim().split(/\s+/).length > rule.matchText.trim().split(/\s+/).length)) {
      throw new Error('wordSelector needs matchText and a replacement that fits the existing words');
    }
    if (rule.image !== undefined && (typeof rule.image !== 'string' || rule.image !== basename(rule.image) ||
        !/^[\w.-]+\.(png|webp|jpe?g)$/i.test(rule.image) || rule.text !== undefined)) {
      throw new Error('Use an adjacent PNG, JPEG or WebP file, without a path');
    }
    if (rule.style !== undefined && (!rule.style || typeof rule.style !== 'object' || Array.isArray(rule.style))) {
      throw new Error('Style must be an object');
    }
    if (rule.image === undefined && rule.text === undefined && !Object.keys(rule.style || {}).length) {
      throw new Error('Specify text, style or image');
    }
    for (const [key, value] of Object.entries(rule.style || {})) {
      const valid = typeof value === 'string' && (
        ((colors.has(key) || /^--[a-z][a-z0-9-]*$/i.test(key)) && /^#[a-f0-9]{6}$/i.test(value)) ||
        (lengths.has(key) && /^\d{1,3}(\.\d{1,2})?(px|rem|em)$/.test(value)) ||
        (key === 'font-weight' && /^[1-9]00$/.test(value))
      );
      if (!valid) throw new Error('Unsupported style ' + key + '. Check references/editing.md');
    }
    if (rule.colorWhen !== undefined && (!rule.style?.color || rule.differenceBackdrop || typeof rule.colorWhen !== 'string' ||
        rule.colorWhen.length > 180 || !/^(?:[a-z][\w-]*)?(?:\.[a-z_][\w-]*|\[data-[\w-]+(?:="[\w-]+")?\])$/i.test(rule.colorWhen))) {
      throw new Error('colorWhen needs a color and one ancestor class or data attribute without a blend override');
    }
    if (rule.differenceBackdrop !== undefined) {
      if (typeof rule.differenceBackdrop !== 'string' || !/^#[a-f0-9]{6}$/i.test(rule.differenceBackdrop) ||
          !rule.style?.color) throw new Error('A difference backdrop needs hex values for the backdrop and text color');
      rule.fill = differenceFill(rule.differenceBackdrop, rule.style.color);
    }
    const area = rule.keepColorOut;
    if (area !== undefined && (!rule.style?.color || !(validRegion(area) || (area && Object.keys(area).length === 2 &&
        validRegion(area.desktop) && validRegion(area.mobile))))) {
      throw new Error('keepColorOut needs style.color and a viewport region or desktop and mobile regions');
    }
  }
}

async function contained(root, file) {
  const path = await realpath(join(root, file));
  if (!path.startsWith(root + sep)) throw new Error('File escapes the input folder');
  return path;
}

// Check the real ancestor before creating even a parent directory. A user can
// reach the same capture via a symlink or an alias such as /tmp on macOS.
async function destination(root, target) {
  const dest = resolve(target);
  let ancestor = dirname(dest);
  while (true) {
    try {
      const parent = await realpath(ancestor);
      const dir = join(parent, dest.slice(ancestor.length));
      if (dir === root || dir.startsWith(root + sep)) throw new Error('Choose a destination outside the original capture');
      return dir;
    } catch (error) {
      if (error.code !== 'ENOENT' || ancestor === dirname(ancestor)) throw error;
      ancestor = dirname(ancestor);
    }
  }
}

async function variant(input, file, dest) {
  const root = await realpath(input);
  const dir = await destination(root, dest);
  const rules = await read(file);
  validate(rules);
  const manifest = await read(await contained(root, 'ASSETS.json'));
  if (manifest.plan.edited) throw new Error('Apply the complete edits file to the original capture');
  const images = [];
  for (const [index, rule] of rules.entries()) {
    if (!rule.image) continue;
    const data = await readFile(await contained(await realpath(dirname(file)), rule.image));
    const ext = rule.image.split('.').pop().toLowerCase().replace('jpg', 'jpeg');
    const header = data.subarray(0, 12);
    const ok = ext === 'png' ? header.toString('hex').startsWith('89504e470d0a1a0a') :
      ext === 'jpeg' ? header.toString('hex').startsWith('ffd8ff') :
      header.toString('ascii', 0, 4) === 'RIFF' && header.toString('ascii', 8) === 'WEBP';
    if (!ok || data.length > 16 * 1024 * 1024) throw new Error('Invalid image or image over 16 MiB');
    const path = '/__twc_change_' + index + '.' + ext;
    const url = new URL(path, manifest.plan.url).href;
    if (manifest.assets.some(a => a.url === url)) throw new Error('Image route already in use');
    images.push({ file: 'assets' + path, url, data, type: 'image/' + ext });
    rule.src = path;
    delete rule.image;
  }
  await mkdir(dirname(dir), { recursive: true });
  await mkdir(dir);
  await mkdir(join(dir, 'assets'));
  await mkdir(join(dir, 'evidence'));
  for (const asset of manifest.assets) {
    if (!/^(index\.html|assets\/[\w.-]+)$/.test(asset.file)) throw new Error('Invalid asset filename');
    await copyFile(await contained(root, asset.file), join(dir, asset.file));
  }
  for (const { data, ...asset } of images) {
    await writeFile(join(dir, asset.file), data, { flag: 'wx' });
    manifest.assets.push({ ...asset, bytes: data.length });
    manifest.bytes += data.length;
  }
  manifest.plan.edited = true;
  await save(join(dir, 'CHANGES.json'), rules);
  await save(join(dir, 'ASSETS.json'), manifest);
  if (manifest.plan.experience) {
    // Preserve the preview as it actually behaved before editing, including
    // failures. A variant can subsequently be verified without its parent.
    const baseline = await read(await contained(root, 'VERIFY.json'));
    const states = {};
    for (const [id, state] of Object.entries(baseline.local?.states || {})) {
      if (!state.trace) continue;
      states[id] = { trace: state.trace };
      for (const frame of state.trace.frames) {
        if (!/^evidence\/local-(desktop|mobile(?:@\d(?:\.\d{1,2})?x)?)-\d+-t\d+\.png$/.test(frame.file)) {
          throw new Error('Invalid trace path');
        }
        const target = frame.file.replace('/local-', '/before-');
        await copyFile(await contained(root, frame.file), join(dir, target));
        frame.file = target;
      }
    }
    await save(join(dir, 'evidence/before.json'), { states, status: baseline.status });
  }
  await copyFile(new URL('./serve.mjs', import.meta.url), join(dir, 'serve.mjs'));
  return dir;
}

function checkChanges({ rules, index, final, view }) {
  const errors = [], ink = [], lines = [], early = [], captions = [], conditionalColors = [];
  const normalize = text => text.trim().replace(/\s+/g, ' ');
  function label(el) {
    const parts = [...el.childNodes].filter(n => n.nodeType === Node.TEXT_NODE && n.data.trim());
    return parts.length === 1 ? parts[0] : null;
  }
  for (const rule of rules) {
    const scheduled = [rule.after?.[view] ?? rule.after ?? 0].flat();
    if (final) for (const n of scheduled) {
      if (n > index) errors.push(rule.selector + ' step ' + n + ' was never reached');
    }
    if (!scheduled.includes(index)) continue;
    let els = [...document.querySelectorAll(rule.selector)];
    const visible = el => el.checkVisibility({ opacityProperty: true, visibilityProperty: true });
    if (rule.visibleOnly) els = els.filter(visible);
    // A word splitter commonly leaves the full phrase as the accessible
    // name. Suggest a pre-split edit only. Verify the raw HTML before use.
    if (!window.__next_f && rule.matchText && rule.text && !rule.timing && !rule.lineSelector &&
        !rule.wordSelector && !rule.preserveChildren) {
      const old = normalize(rule.matchText);
      const original = els.filter(n => normalize(n.getAttribute('aria-label') || '') === old &&
        normalize(n.textContent) === old);
      const n = original[0];
      const protectedNodes = 'a,button,form,input,textarea,select,[role=button],[contenteditable],script,style,svg';
      if (original.length === 1 && n.children.length >= 2 && !n.closest(protectedNodes) &&
          !n.querySelector(protectedNodes) && [...n.children].every(c => c.getAttribute('aria-hidden') === 'true')) {
        early.push({ selector: rule.selector, matchText: rule.matchText, timing: 'before' });
      }
    }
    if (rule.matchText) els = els.filter(n => {
      if (rule.wordSelector) {
        const slots = [...n.querySelectorAll(rule.wordSelector)];
        const words = normalize(rule.text).split(' ');
        if (slots.length !== normalize(rule.matchText).split(' ').length ||
            (n.hasAttribute('aria-label') && normalize(n.getAttribute('aria-label')) !== normalize(rule.text)) ||
            slots.map(s => s.textContent).join('').replace(/\s/g, '') !== n.textContent.replace(/\s/g, '')) return false;
        return slots.every((slot, i) => {
          if (i >= words.length) return !slot.textContent.trim();
          const copies = [slot, ...slot.querySelectorAll('*')].filter(el => !el.children.length && el.textContent.trim());
          return copies.some(visible) && copies.every(el => el.textContent.trim() === words[i]) &&
            slot.textContent.replace(/\s/g, '') === words[i].repeat(copies.length);
        });
      }
      const values = rule.preserveChildren ? [label(n)?.data ?? ''] : [n.textContent, n.innerText || ''];
      return values.some(value => normalize(value) === normalize(rule.text ?? rule.matchText));
    });
    const el = els[0];
    const fail = reason => errors.push(rule.selector + ' ' + reason);
    if (els.length !== 1) { fail('matched ' + els.length + ' elements'); continue; }
    if (rule.text && rule.matchText && normalize(rule.text) !== normalize(rule.matchText) &&
        normalize(el.getAttribute('aria-label') || '') === normalize(rule.matchText)) {
      fail('accessible label still contains the original text');
    }
    if (!visible(el)) fail('is not visible');
    if (index > 0) {
      const r = el.getBoundingClientRect();
      const x = (Math.max(0, r.left) + Math.min(innerWidth, r.right)) / 2;
      const y = (Math.max(0, r.top) + Math.min(innerHeight, r.bottom)) / 2;
      if (r.bottom <= 0 || r.top >= innerHeight || r.right <= 0 || r.left >= innerWidth) {
        fail('is not exposed after step ' + index);
      } else if (getComputedStyle(el).pointerEvents === 'none' || !el.contains(document.elementFromPoint(x, y))) {
        // A transparent scroll layer can intercept input above a legible
        // caption. The paint-order check rejects controls and opaque covers.
        const ordinal = [...document.querySelectorAll(rule.selector)].indexOf(el);
        captions.push({ selector: rule.selector, ordinal });
      }
    }
    const target = rule.preserveChildren ? label(el) : el;
    if (!target) { fail('expected one direct text node'); continue; }
    if (rule.lineSelector) {
      const slots = [...el.querySelectorAll(rule.lineSelector)];
      const rows = rule.fitLines ? slots.filter(n => n.textContent.trim()) : slots;
      const value = normalize(rule.text);
      const texts = rows.map(n => n.textContent);
      if (!rows.length || slots.some((n, i) => n.children.length || (i < rows.length && rows[i] !== n)) ||
          rows.some(n => !label(n) || !visible(n)) ||
          ![texts.join(''), texts.join(' ')].some(v => normalize(v) === value)) fail('lines not applied');
      const boxes = rows.map(n => {
        const r = document.createRange();
        r.selectNodeContents(n);
        const rect = r.getBoundingClientRect();
        if (rule.fitLines && ([...r.getClientRects()].some(b => Math.abs(b.top - rect.top) > 2) ||
            rect.width > n.clientWidth + 2)) fail('text wraps or overflows within an animated line');
        return { width: rect.width, height: rect.height, size: getComputedStyle(n).fontSize };
      });
      const size = rule.style?.['font-size'];
      if (size?.endsWith('px') && boxes.some(b => Math.abs(parseFloat(b.size) - parseFloat(size)) > .25)) {
        fail('lines did not inherit font size');
      }
      if (boxes.some(b => b.width > el.getBoundingClientRect().width + 2)) fail('lines overflow the target');
      lines.push({ selector: rule.selector, count: rows.length, slots: slots.length, boxes });
    } else if (rule.preserveChildren) {
      if (target.data.trim() !== rule.text.trim()) fail('direct label not applied');
    } else if (rule.text !== undefined && !rule.wordSelector) {
      const split = rule.timing === 'before' && [el.textContent, el.innerText || ''].some(str =>
        normalize(str) === normalize(rule.text));
      if (!split && (el.children.length || el.textContent !== rule.text)) fail('text not applied');
    }
    if (rule.src && (el.tagName !== 'IMG' || !el.naturalWidth || new URL(el.currentSrc).pathname !== rule.src)) {
      fail('replacement image not loaded');
    }
    for (const [key, value] of Object.entries(rule.style || {})) {
      const expected = document.createElement('div').style;
      expected.setProperty(key, value);
      if (key === 'color' && rule.colorWhen) {
        const active = !!el.parentElement?.closest(rule.colorWhen);
        const computed = getComputedStyle(el).color;
        conditionalColors.push({ selector: rule.selector, active, computed });
        if (!active) continue;
        if (computed !== expected.color) fail('conditional color mismatch');
      } else if (el.style.getPropertyValue(key) !== expected.getPropertyValue(key)) fail('style mismatch for ' + key);
      if (key !== 'color') continue;
      if (!el.textContent.trim()) {
        if (rule.keepColorOut) fail('keepColorOut requires a text target');
        continue;
      }
      const effects = [];
      for (let node = el; node; node = node.parentElement) {
        const style = getComputedStyle(node);
        if (style.mixBlendMode !== 'normal') effects.push(style.mixBlendMode);
        if (style.opacity !== '1') effects.push('opacity ' + style.opacity);
        if (style.filter !== 'none') effects.push(style.filter);
      }
      if (rule.fill && (effects.length !== 1 || effects[0] !== 'difference')) fail('expected one difference blend');
      const range = document.createRange();
      range.selectNodeContents(target);
      const r = range.getBoundingClientRect();
      ink.push({ selector: rule.selector, requested: value, computed: getComputedStyle(el).color, effects,
        keepColorOut: rule.keepColorOut?.[view] ?? rule.keepColorOut,
        box: [r.left / innerWidth, r.top / innerHeight, r.right / innerWidth, r.bottom / innerHeight] });
    }
  }
  return { errors, ink, lines, early, captions, conditionalColors };
}

// Relative luminance for sRGB. A dominant screenshot color is only a hint
// about the backdrop behind glyphs, especially on a moving page.
function luminance(channels) {
  const [r, g, b] = channels.map(n => n / 255).map(s =>
    s <= .04045 ? s / 12.92 : ((s + .055) / 1.055) ** 2.4);
  return .2126 * r + .7152 * g + .0722 * b;
}

function checkInk(png, probe, errors) {
  const [r, g, b] = rgb(probe.requested);
  const { width, height, data } = png;
  const [left, top, right, bottom] = probe.box.map((v, i) =>
    Math.round(Math.min(1, Math.max(0, v)) * (i % 2 ? height : width)));
  probe.matchingPixels = 0;
  const counts = [0, 1, 2].map(() => new Uint32Array(256));
  const matches = i => Math.max(Math.abs(data[i] - r), Math.abs(data[i + 1] - g), Math.abs(data[i + 2] - b)) <= 24;
  for (let y = top; y < bottom; y++) {
    for (let x = left; x < right; x++) {
      const i = 4 * (y * width + x);
      for (let c = 0; c < 3; c++) counts[c][data[i + c]]++;
      if (matches(i)) probe.matchingPixels++;
    }
  }
  // A color present in most of the box must be the median on every channel.
  // Require the same RGB triple to occur together before reporting contrast.
  const area = (right - left) * (bottom - top);
  if (area > 0) {
    const median = counts.map(channel => {
      let sum = 0;
      return channel.findIndex(n => (sum += n) >= area / 2);
    });
    if (probe.effects.includes('difference') && probe.matchingPixels < 3) probe.backgroundHint = hex(median);
    let flat = 0;
    for (let y = top; y < bottom; y++) {
      for (let i = 4 * (y * width + left); i < 4 * (y * width + right); i += 4) {
        if (data[i] === median[0] && data[i + 1] === median[1] && data[i + 2] === median[2]) flat++;
      }
    }
    if (flat > area / 2 && probe.matchingPixels >= 3) {
      const a = luminance(median), b = luminance(rgb(probe.requested));
      probe.flatColor = hex(median);
      probe.estimatedContrast = Number(((Math.max(a, b) + .05) / (Math.min(a, b) + .05)).toFixed(2));
    }
  }
  if (probe.matchingPixels < 3) errors.push(probe.selector + ' could not confirm painted text color ' + probe.requested);
  if (probe.keepColorOut) {
    if (!validRegion(probe.keepColorOut)) throw new Error('Invalid keepColorOut region in saved changes');
    const [x, y, w, h] = probe.keepColorOut;
    const l = Math.round(x * width), t = Math.round(y * height);
    const endX = Math.round((x + w) * width), endY = Math.round((y + h) * height);
    probe.protectedPixels = 0;
    if ((endX - l) * (endY - t) < 3) errors.push(probe.selector + ' protected region too small to check');
    for (let row = t; row < endY; row++) {
      for (let col = l; col < endX; col++) {
        if (matches(4 * (row * width + col))) probe.protectedPixels++;
      }
    }
    if (probe.protectedPixels >= 3) errors.push(probe.selector + ' found ' + probe.requested + ' in protected region');
  }
}

async function verify(dir) {
  const { plan, skipped } = await read(join(dir, 'ASSETS.json'));
  if (!plan.edited) throw new Error('Expected an edited variant');
  const changes = await read(join(dir, 'CHANGES.json'));
  const browser = await launch(plan);
  let preview;
  try {
    preview = await serve(dir);
    const suggestions = [], advice = [];
    const check = async (page, view, result, index, final, state, cdp) => {
      const { errors, ink, lines, early, captions, conditionalColors } =
        await page.evaluate(checkChanges, { rules: changes, index, final, view: baseView(view) });
      if (conditionalColors.length) state.conditionalColors = conditionalColors;
      if (captions.length) {
        const session = cdp || await page.context().newCDPSession(page);
        try {
          for (const { selector, ordinal } of captions) {
            if (!await captionVisible(page, session, selector, ordinal)) errors.push(selector + ' is not exposed after step ' + index);
          }
        } finally {
          if (!cdp) await session.detach();
        }
      }
      if (lines.length) state.lines = lines;
      if (ink.length) {
        const image = PNG.sync.read(await readFile(join(dir, state.screen)));
        state.ink = ink;
        for (const probe of ink) {
          checkInk(image, probe, errors);
          if (probe.estimatedContrast < 3) {
            advice.push(view + '-' + index + ' ' + probe.selector + ' may be hard to read against ' +
              probe.flatColor + ' (estimated contrast ' + probe.estimatedContrast + ':1). Check the actual text.');
          }
        }
      }
      result.gaps.push(...errors.map(e => view + '-' + index + ' ' + e));
      if (errors.length && suggestions.length < 8) {
        const { targets } = await page.evaluate(inspectView, true);
        const split = early.map(({ selector, ...edit }) => ({ selector, edit }));
        for (const { edit, selector } of [...split, ...targets]) {
          if (!edit?.lineSelector && !edit?.wordSelector && !edit?.preserveChildren && !edit?.timing) continue;
          if (suggestions.some(s => s.selector === selector && s.matchText === edit.matchText)) continue;
          suggestions.push({ view, index, selector, ...edit });
          if (suggestions.length === 8) break;
        }
      }
    };
    const local = await observe(browser, dir, plan, preview.url, null, skipped, check);
    for (const { selector, colorWhen } of changes) {
      if (!colorWhen) continue;
      for (const { id: view } of profiles(plan)) {
        const checks = Object.entries(local.states).filter(([key]) => key.startsWith(view + '-'))
          .flatMap(([, s]) => s.conditionalColors || []).filter(probe => probe.selector === selector);
        if (!checks.some(probe => probe.active)) local.gaps.push(view + ' ' + selector + ' never checked in ' + colorWhen);
        if (!checks.some(probe => !probe.active)) advice.push(view + ' ' + selector + ' also check the other theme.');
      }
    }
    const issues = [...new Set([...local.gaps, ...local.failed, ...local.errors])];
    let originalStatus;
    if (plan.experience) {
      const before = await read(join(dir, 'evidence/before.json'));
      originalStatus = before.status;
      for (const [id, state] of Object.entries(local.states)) {
        const previous = before.states[id]?.trace;
        if (!previous) issues.push(id + ' missing pre-edit response samples');
        else issues.push(...responseIssues(id, previous, state.trace));
      }
      await timeline(dir, plan, before, local, issues, true);
    }
    return { status: issues.length ? 'REVIEW' : 'PASS', originalStatus, issues, advice, changes, suggestions, local };
  } catch (error) {
    return { status: 'BLOCKED', reason: error.message.slice(0, 600) };
  } finally {
    preview?.server.close();
    await browser.close();
  }
}

async function main() {
  const { positionals: args, values } = parseArgs({ allowPositionals: true, options: {
    studio: { type: 'string' }, verify: { type: 'string' }, out: { type: 'string' }, help: { type: 'boolean' }
  } });
  if (values.help) return console.log(usage);
  if (values.studio) {
    if (args.length || values.out || values.verify) throw new Error(usage);
    const studio = await readFile(new URL('../assets/studio.js', import.meta.url), 'utf8');
    const preview = await serve(values.studio, { studio });
    console.log(preview.url);
    return;
  }
  if (values.verify ? args.length || values.out : args.length !== 2 || !values.out) throw new Error(usage);
  const dir = values.verify ? resolve(values.verify) : await variant(...args, values.out);
  const report = await verify(dir);
  await save(join(dir, 'EDIT-REPORT.json'), report);
  if (report.advice?.length) console.error('See advice in EDIT-REPORT.json. ' + report.advice[0]);
  if (report.suggestions?.length) {
    console.error('Check suggestions in EDIT-REPORT.json for nested labels. Use selector, matchText and the suggested ' +
      'lineSelector, wordSelector, preserveChildren or timing only after checking the source markup and both layouts.');
  }
  console.log(JSON.stringify({ dir, status: report.status, issues: report.issues?.length, reason: report.reason }));
  process.exitCode = { PASS: 0, REVIEW: 2, BLOCKED: 1 }[report.status];
}
main().catch(e => { console.error(e.message); process.exitCode = 1; });
