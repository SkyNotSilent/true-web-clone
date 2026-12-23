// Create a standalone local variant. No source network requests or writes to the capture.
import { copyFile, mkdir, readFile, realpath, writeFile } from 'node:fs/promises';
import { basename, dirname, join, resolve, sep } from 'node:path';
import { parseArgs } from 'node:util';
import { chromium } from 'playwright';
import { serve } from './serve.mjs';
import { observe } from './check.mjs';

const usage = 'node edit.mjs CAPTURE edits.json --out NEW_DIR | --studio CAPTURE | --verify VARIANT';
const read = async file => JSON.parse(await readFile(file, 'utf8'));
const save = (file, value) => writeFile(file, JSON.stringify(value, null, 2) + '\n');
const colors = new Set(['color', 'background-color', 'border-color']);
const lengths = new Set(['font-size', 'border-radius', 'letter-spacing']);
const allowed = new Set(['selector', 'text', 'style', 'image']);

function validate(rules) {
  if (!Array.isArray(rules) || !rules.length || rules.length > 100) throw new Error('Supply 1–100 changes');
  const selectors = new Set();
  for (const rule of rules) {
    if (!rule || typeof rule.selector !== 'string' || !rule.selector.trim() || rule.selector.length > 1024 ||
        selectors.has(rule.selector) || Object.keys(rule).some(k => !allowed.has(k))) {
      throw new Error('Each change needs a unique selector and supported fields');
    }
    selectors.add(rule.selector);
    if (rule.text !== undefined && (typeof rule.text !== 'string' || rule.text.length > 10000)) {
      throw new Error('Use plain text up to 10000 characters');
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
  await copyFile(new URL('./serve.mjs', import.meta.url), join(dir, 'serve.mjs'));
  return dir;
}

function checkChanges(rules) {
  const errors = [];
  for (const rule of rules) {
    const els = document.querySelectorAll(rule.selector);
    const el = els[0];
    const fail = reason => errors.push(rule.selector + ' ' + reason);
    if (els.length !== 1) { fail('matched ' + els.length + ' elements'); continue; }
    if (!el.checkVisibility({ opacityProperty: true })) fail('is not visible');
    if (rule.text !== undefined && (el.children.length || el.textContent !== rule.text)) fail('text not applied');
    if (rule.src && (el.tagName !== 'IMG' || !el.naturalWidth || new URL(el.currentSrc).pathname !== rule.src)) {
      fail('replacement image not loaded');
    }
    for (const [key, value] of Object.entries(rule.style || {})) {
      const expected = document.createElement('div').style;
      expected.setProperty(key, value);
      if (el.style.getPropertyValue(key) !== expected.getPropertyValue(key)) fail('style mismatch for ' + key);
    }
  }
  return errors;
}

async function verify(dir) {
  const { plan, skipped } = await read(join(dir, 'ASSETS.json'));
  if (!plan.edited) throw new Error('Expected an edited variant');
  const changes = await read(join(dir, 'CHANGES.json'));
  const browser = await chromium.launch();
  let preview;
  try {
    preview = await serve(dir);
    const check = async (page, view, result) => {
      const errors = await page.evaluate(checkChanges, changes);
      result.gaps.push(...errors.map(e => view + ' ' + e));
    };
    const local = await observe(browser, dir, plan, preview.url, null, skipped, check);
    const issues = [...new Set([...local.gaps, ...local.failed, ...local.errors])];
    return { status: issues.length ? 'REVIEW' : 'PASS', issues, changes, local };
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
  console.log(JSON.stringify({ dir, status: report.status, issues: report.issues?.length, reason: report.reason }));
  process.exitCode = { PASS: 0, REVIEW: 2, BLOCKED: 1 }[report.status];
}
main().catch(e => { console.error(e.message); process.exitCode = 1; });
