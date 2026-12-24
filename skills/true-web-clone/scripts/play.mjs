// Try an unplanned interaction without contacting the source or rewriting its evidence.
import { readFile } from 'node:fs/promises';
import { join, resolve } from 'node:path';
import { pathToFileURL } from 'node:url';
import { parseArgs } from 'node:util';
import { matchesServer, views } from './check.mjs';
import { launch } from './experience.mjs';
import { serve } from './serve.mjs';
import { baseView, profiles } from './profiles.mjs';

export async function openReplay(dir, { touch = false, dpr = 1, browser, headless = false, onIssue } = {}) {
  const { plan } = JSON.parse(await readFile(join(dir, 'ASSETS.json'), 'utf8'));
  const device = touch ? 'mobile' : 'desktop';
  const profile = profiles(plan).find(p => baseView(p.id) === device && p.dpr === Number(dpr));
  if (!profile) throw new Error('Use --touch with a density saved in extraMobileDpr');
  const view = profile.id;
  const stats = { view, matchesServer: await matchesServer(dir), missing: 0, blocked: 0, exceptions: 0 };
  const flag = key => {
    stats[key]++;
    if (stats[key] === 1) onIssue?.(key);
  };
  const { server, url } = await serve(dir);
  let engine, closing;
  const close = () => closing ??= (async () => {
    try { await engine?.close(); }
    finally { server.close(); }
  })();
  try {
    engine = await launch({ browser: browser ?? plan.browser }, headless);
    const ctx = await engine.newContext({ viewport: views[device], hasTouch: touch, isMobile: touch, deviceScaleFactor: profile.dpr,
      serviceWorkers: 'block', acceptDownloads: false });
    const page = await ctx.newPage();
    const home = new URL(url).origin;
    await ctx.routeWebSocket('**/*', socket => { flag('blocked'); socket.close(); });
    await ctx.route('**/*', route => {
      const req = route.request(), target = new URL(req.url());
      if (target.origin === home && !target.username && !target.password &&
          req.method() === 'GET' && !req.headers().authorization) return route.continue().catch(() => {});
      flag('blocked');
      return route.abort().catch(() => {});
    });
    ctx.on('page', other => { if (other !== page) other.close().catch(() => {}); });
    page.on('response', response => { if (response.status() >= 400) flag('missing'); });
    page.on('pageerror', () => flag('exceptions'));
    const done = new Promise(resolve => {
      page.once('close', resolve);
      page.once('crash', () => { flag('exceptions'); resolve(); });
      engine.once('disconnected', resolve);
    });
    const result = await page.goto(url, { waitUntil: 'domcontentloaded', timeout: 60000 });
    if (!result?.ok()) throw new Error('The local replay did not load');
    return { page, stats, done, close };
  } catch (error) {
    await close();
    throw error;
  }
}

async function main() {
  const { positionals, values } = parseArgs({
    options: { touch: { type: 'boolean' }, dpr: { type: 'string' }, browser: { type: 'string' }, help: { type: 'boolean' } },
    allowPositionals: true
  });
  const usage = 'node play.mjs DIR [--touch [--dpr 2]] [--browser chrome|chromium]';
  if (values.help) return console.log(usage);
  if (positionals.length !== 1) throw new Error(usage);
  const run = await openReplay(resolve(positionals[0]), {
    ...values, onIssue: key => console.error('Check the replay for', key)
  });
  if (!run.stats.matchesServer) console.warn('Server mismatch. This window uses the installed server only.');
  console.log('Try the local page. Close the window to print counts for this session.');
  try { await run.done; }
  finally { await run.close(); }
  console.log(JSON.stringify(run.stats));
}

if (process.argv[1] && import.meta.url === pathToFileURL(process.argv[1]).href) {
  main().catch(error => { console.error(error.message); process.exitCode = 1; });
}
