import { copyFile, mkdir, mkdtemp, readFile, writeFile } from 'node:fs/promises';
import { dirname, join, resolve } from 'node:path';
import { parseArgs } from 'node:util';
import { chromium } from 'playwright';
import { recorder, publicUrl } from './capture.mjs';
import { assess, observe } from './check.mjs';
import { serve } from './serve.mjs';
import { comparison } from './report.mjs';

const read = async path => JSON.parse(await readFile(path, 'utf8'));
const save = (path, data) => writeFile(path, JSON.stringify(data, null, 2) + '\n');
const usage = 'node clone.mjs URL|plan.json [--out NEW_DIR]  or  node clone.mjs --verify DIR';

function coverage(views = {}, steps) {
  return Object.fromEntries(Object.entries(views).map(([view, { controls, ...signals }]) => {
    const actions = steps.filter(s => !s.view || s.view === view);
    const attempted = c => actions.some(a => (c.kind === 'hover' ? a.hover : a.click) === c.selector);
    return [view, { ...signals,
      attemptedControls: controls.filter(attempted),
      untestedControls: controls.filter(c => !attempted(c) && c.kind !== 'hover'),
      otherLinks: controls.filter(c => !attempted(c) && c.kind === 'hover')
    }];
  }));
}

async function getPlan(input) {
  const plan = /^https?:/i.test(input) ? { url: input } : await read(input);
  const url = publicUrl(plan.url);
  const origins = (plan.origins ?? []).map(value => new URL(publicUrl(value)).origin);
  return { ready: 'body', timeoutMs: 30000, settleMs: 1200, steps: [], required: [],
    ...plan, url, origins, discover: plan.steps === undefined, publicAssets: plan.origins === undefined };
}

async function folder(plan, out) {
  if (out) {
    await mkdir(dirname(out), { recursive: true });
    await mkdir(out);
    return resolve(out);
  }
  await mkdir('outputs', { recursive: true });
  return mkdtemp(resolve('outputs', new URL(plan.url).hostname + '-clone-'));
}

async function main() {
  const { positionals, values } = parseArgs({
    options: { out: { type: 'string' }, verify: { type: 'string' }, help: { type: 'boolean' } },
    allowPositionals: true
  });
  if (values.help) return console.log(usage);
  if (values.verify ? (positionals.length || values.out) : positionals.length !== 1) throw new Error(usage);
  let dir, manifest, source;
  if (values.verify) {
    dir = resolve(values.verify);
    manifest = await read(join(dir, 'ASSETS.json'));
    source = await read(join(dir, 'evidence/source.json'));
  } else {
    const plan = await getPlan(positionals[0]);
    dir = await folder(plan, values.out);
    await mkdir(join(dir, 'assets'));
    await mkdir(join(dir, 'evidence'));
    manifest = { plan };
  }
  const { plan } = manifest;
  console.error('Output', dir);
  let browser, preview, report, capture;
  try {
    browser = await chromium.launch();
    if (!values.verify) {
      capture = recorder(dir, plan);
      try {
        source = await observe(browser, dir, plan, plan.url, capture);
      } finally {
        manifest = capture.manifest();
        await save(join(dir, 'ASSETS.json'), manifest);
      }
      await save(join(dir, 'evidence/source.json'), source);
      await copyFile(new URL('./serve.mjs', import.meta.url), join(dir, 'serve.mjs'));
    }
    preview = await serve(dir);
    let local = await observe(browser, dir, plan, preview.url, null, manifest.skipped);
    if (capture && plan.discover && local.missing.length) {
      const changed = await capture.recover(browser, local.missing);
      manifest = capture.manifest();
      await save(join(dir, 'ASSETS.json'), manifest);
      if (changed) {
        await save(join(dir, 'evidence/first-local.json'), local);
        preview.server.close();
        preview = await serve(dir);
        local = await observe(browser, dir, plan, preview.url, null, manifest.skipped);
      }
    }
    report = await assess(dir, manifest, source, local);
    await save(join(dir, 'BRIEF.json'), {
      sampledStatus: report.status, taskCoverage: 'Not assessed. Check the requested action at each viewport.',
      issues: report.issues.slice(0, 12), excluded: manifest.skipped.slice(0, 12),
      views: coverage(source.views, plan.steps), steps: plan.steps, origins: plan.origins, recovered: manifest.recovered,
      frames: report.states.map(({ id, diffRatio, source, local }) => ({
        id, diffRatio, sourceY: source.y, localY: local.y,
        sourceMotion: source.motionRatio, localMotion: local.motionRatio
      }))
    });
    await writeFile(join(dir, 'comparison.html'), await comparison(manifest, report));
    if (report.status !== 'PASS') process.exitCode = 2;
  } catch (e) {
    report = { status: 'BLOCKED', reason: e.message.slice(0, 1500) };
    process.exitCode = 1;
  } finally {
    preview?.server.close();
    await browser?.close();
  }
  await save(join(dir, 'VERIFY.json'), report);
  if (report.reason || report.issues?.length) console.error(report.reason || report.issues[0]);
  console.log(JSON.stringify({
    status: report.status, dir, assets: manifest.assets?.length,
    issueCount: report.issues?.length, skippedCount: manifest.skipped?.length
  }));
}

main().catch(e => { console.error(e.message); process.exitCode = 1; });
