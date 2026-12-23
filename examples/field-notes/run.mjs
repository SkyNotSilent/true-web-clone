// Reproduce the demo without an external website. Requires the installed skill dependencies.
import { createServer } from 'node:http';
import { readFile, writeFile, mkdir } from 'node:fs/promises';
import { spawn } from 'node:child_process';
import { join, resolve } from 'node:path';
import { fileURLToPath } from 'node:url';

const here = fileURLToPath(new URL('.', import.meta.url));
const root = resolve(here, '../..');
const out = resolve(process.argv[2] || 'outputs/sideform');
const files = new Map([['/', ['index.html', 'text/html']], ['/sleeve.js', ['sleeve.js', 'text/javascript']], ['/sleeve.css', ['sleeve.css', 'text/css']]]);
const server = createServer(async (req, res) => {
  const file = files.get(req.url);
  if (!file) return res.writeHead(404).end();
  res.setHeader('Content-Type', file[1] + '; charset=utf-8');
  res.end(await readFile(join(root, 'docs/demo', file[0])));
});
function run(script, ...args) {
  const file = join(root, 'skills/true-web-clone/scripts', script);
  return new Promise((done, reject) => {
    const task = spawn(process.execPath, [file, ...args], { stdio: 'inherit' });
    task.on('error', reject);
    task.on('exit', code => code === 0 ? done() : reject(new Error(script + ' exited ' + code)));
  });
}
await mkdir(out, { recursive: true });
const original = join(out, 'original');
const variant = join(out, 'variant');
try {
  await new Promise((done, reject) => server.once('error', reject).listen(0, '127.0.0.1', done));
  const plan = join(out, 'plan.json');
  const journey = JSON.parse(await readFile(join(here, 'journey.json'), 'utf8'));
  const url = 'http://127.0.0.1:' + server.address().port + '/';
  await writeFile(plan, JSON.stringify({ ...journey, url }, null, 2) + '\n', { flag: 'wx' });
  await run('clone.mjs', plan, '--out', original);
} finally {
  server.close();
}
await run('edit.mjs', original, join(here, 'edits.json'), '--out', variant);
console.log('Preview the result with node ' + JSON.stringify(join(variant, 'serve.mjs')));
console.log('Compare interactions in ' + join(variant, 'experience.html'));
