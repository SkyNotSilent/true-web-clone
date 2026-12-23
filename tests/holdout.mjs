// Run once, in order, against a frozen skill. No case data other than URLs.
import { createHash } from 'node:crypto';
import { execFile } from 'node:child_process';
import { mkdir, readFile, readdir, writeFile } from 'node:fs/promises';
import { join, resolve } from 'node:path';
import { promisify } from 'node:util';

const [skill, out, targets] = process.argv.slice(2);
if (!targets) throw new Error('Usage: node tests/holdout.mjs SKILL_DIR NEW_DIR urls.json');
const read = async path => JSON.parse(await readFile(path, 'utf8'));
const urls = await read(targets);
if (!Array.isArray(urls) || !urls.length || urls.some(url => typeof url !== 'string' || !/^https?:\/\//.test(url))) {
  throw new Error('Expected a JSON array of URLs');
}
const fingerprint = createHash('sha256');
for (const dir of ['scripts', 'assets', 'references', 'agents']) {
  for (const file of (await readdir(join(skill, dir))).sort()) {
    if (!file.startsWith('.')) fingerprint.update(dir + '/' + file).update(await readFile(join(skill, dir, file)));
  }
}
for (const file of ['SKILL.md', 'package.json', 'package-lock.json']) {
  fingerprint.update(file).update(await readFile(join(skill, file)));
}
const results = { started: new Date().toISOString(), skillSHA256: fingerprint.digest('hex'), urls, runs: [] };
const save = () => writeFile(join(out, 'results.json'), JSON.stringify(results, null, 2) + '\n');
await mkdir(out);
await save();
const complete = [];
const run = promisify(execFile);
for (const [i, url] of urls.entries()) {
  const dir = resolve(out, String(i + 1));
  console.log('Recording', url);
  const result = await run(process.execPath, [join(skill, 'scripts/clone.mjs'), url, '--out', dir],
    { timeout: 240000 }).catch(error => error);
  await writeFile(join(out, String(i + 1) + '.log'), result.stderr || '');
  const item = { url, status: 'BLOCKED' };
  try {
    const report = await read(join(dir, 'VERIFY.json'));
    const { assets, skipped, failed, plan } = await read(join(dir, 'ASSETS.json'));
    Object.assign(item, { status: report.status, files: assets.length, externalOrigins: plan.origins.length,
      failed: failed.length, skipped: skipped.length, issueCount: report.issues?.length, reason: report.reason });
    if (report.states) {
      item.frames = report.states.map(({ id, source, local, diffRatio }) => {
        const [view, index] = id.split('-');
        const action = plan.steps.filter(s => s.view === view)[index - 1];
        return { id, action: action?.kind ?? (action?.hover ? 'hover' : action ? 'scroll' : 'initial'),
          y: [source.y, local.y], changedPercent: Number((diffRatio * 100).toFixed(3)) };
      });
      complete.push(dir);
    }
  } catch {
    item.reason = result.killed ? 'Time limit reached' : 'Missing run artifacts. Inspect the local log.';
  }
  results.runs.push(item);
  await save();
  console.log(item.status, item.files, item.frames?.length, item.issueCount, item.reason || '');
}
if (complete.length) {
  const { stdout } = await run(process.execPath, [join(skill, 'scripts/report.mjs'), ...complete]);
  await writeFile(join(out, 'comparison.html'), stdout);
}
if (results.runs.some(r => r.status !== 'PASS')) process.exitCode = 2;
