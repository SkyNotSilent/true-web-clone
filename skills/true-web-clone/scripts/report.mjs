import { readFile } from 'node:fs/promises';
import { basename, join } from 'node:path';
import { pathToFileURL } from 'node:url';
import { baseView } from './profiles.mjs';

const read = async path => JSON.parse(await readFile(path, 'utf8'));

function summary({ plan, assets, skipped }, { status, states, issues, source: baseline }, prefix) {
  const frames = states.map(({ id, source, local, diff, diffRatio }) => {
    const [view, i] = id.split('-');
    const action = plan.steps.filter(s => !s.view || s.view === baseView(view))[i - 1];
    let label = 'Initial';
    const selector = action?.click || action?.hover;
    const name = baseline.views?.[view]?.controls.find(c => c.selector === selector)?.label || selector;
    if (action?.click) label = (action.close ? 'Close ' : 'Click ') + name;
    else if (action?.hover) label = 'Hover ' + name;
    else if (action?.scroll !== undefined) label = 'Scroll ' + local.y + ' px';
    else if (action) label = local.trace?.action || 'Wait';
    return { view, label, source: source.screen, local: local.screen, diff, diffRatio,
      fonts: local.fonts, canvases: local.canvas.length, y: local.y };
  });
  const untested = Object.entries(baseline.views || {}).flatMap(([view, info]) => info.controls
    .filter(c => c.kind !== 'hover' && !plan.steps.some(s => (!s.view || s.view === baseView(view)) && s.click === c.selector))
    .map(c => view + ' · ' + (c.label || c.selector)));
  return { host: new URL(plan.url).host, prefix, status, frames, issues, skipped, untested,
    experience: Boolean(plan.experience), count: assets.length };
}

async function render(cases) {
  const template = await readFile(new URL('../assets/comparison.html', import.meta.url), 'utf8');
  return template.replace('/*CAPTURES*/', () => JSON.stringify(cases).replaceAll('<', '\\u003c'));
}

export function comparison(manifest, report) {
  return render([summary(manifest, report, '')]);
}

// Write stdout to an HTML file alongside the listed capture folders.
if (process.argv[1] && import.meta.url === pathToFileURL(process.argv[1]).href) {
  const cases = [];
  for (const dir of process.argv.slice(2)) {
    const report = await read(join(dir, 'VERIFY.json'));
    if (!report.states) throw new Error('No complete comparison in ' + dir);
    cases.push(summary(await read(join(dir, 'ASSETS.json')), report, encodeURIComponent(basename(dir)) + '/'));
  }
  if (!cases.length) throw new Error('Specify one or more capture folders');
  console.log(await render(cases));
}
