// Each observation is scoped to one viewport. The preview only replays recorded steps.
function coveringLoader() {
  for (let node = document.elementFromPoint(innerWidth / 2, innerHeight / 2); node; node = node.parentElement) {
    const { width, height } = node.getBoundingClientRect();
    if (width * height < innerWidth * innerHeight * 0.45 || getComputedStyle(node).opacity === '0') continue;
    if (node.matches('[aria-busy="true"], [role=progressbar]') ||
        /(?:^|[-_ ])(?:pre[-_]?)?load(?:er|ing)(?:$|[-_ ])/i.test(node.id + ' ' + node.className)) return true;
    if (getComputedStyle(node).position === 'fixed' && width >= innerWidth * 0.9 && height >= innerHeight * 0.9 &&
        node.textContent.trim().length < 80 && !node.querySelector('a,button,input')) return true;
  }
  return false;
}

export async function settle(page, plan, pending) {
  await page.waitForTimeout(plan.settleMs);
  const start = Date.now();
  const end = start + Math.min(30000, plan.timeoutMs);
  let quietSince = Date.now();
  do {
    const covered = await page.evaluate(coveringLoader);
    if (covered && Date.now() - start >= 8000) return false;
    if (pending.size || await page.evaluate(() => document.fonts.status === 'loading') || covered) {
      quietSince = Date.now();
    } else if (Date.now() - quietSince >= 300) {
      return true;
    }
    await page.waitForTimeout(100);
  } while (Date.now() < end);
  return !(await page.evaluate(coveringLoader));
}

// This function runs in Chromium. Use browser semantics, never page-provided instructions.
export function inspectView() {
  function exposed(el) {
    const rect = el.getBoundingClientRect();
    const x = rect.left + rect.width / 2, y = rect.top + rect.height / 2;
    return rect.width > 0 && rect.height > 0 && el.checkVisibility({ opacityProperty: true }) &&
      x >= 0 && x < innerWidth && y >= 0 && y < innerHeight && el.contains(document.elementFromPoint(x, y));
  }

  function path(el) {
    const parts = [];
    for (let node = el; node; node = node.parentElement) {
      if (node.id && document.querySelectorAll('#' + CSS.escape(node.id)).length === 1) {
        parts.unshift('#' + CSS.escape(node.id));
        break;
      }
      let index = 1;
      for (let prev = node.previousElementSibling; prev; prev = prev.previousElementSibling) {
        if (prev.localName === node.localName) index++;
      }
      parts.unshift(node.localName + ':nth-of-type(' + index + ')');
    }
    return parts.join(' > ');
  }

  const controls = [];
  for (const el of document.querySelectorAll('details:not([open]) > summary, button[aria-controls], a[href]')) {
    if (el.closest('form, [inert], [aria-disabled=true], :disabled, [contenteditable]') ||
        el.form || !exposed(el)) continue;
    const label = (el.getAttribute('aria-label') || el.innerText || el.title || '').trim().slice(0, 80);
    const control = { selector: path(el), label };
    if (el.localName === 'summary' && !el.querySelector('a, button, input')) {
      controls.push({ ...control, kind: 'details' });
    } else if (el.localName === 'a') {
      controls.push({ ...control, kind: 'hover' });
    } else {
      const panel = document.getElementById(el.getAttribute('aria-controls'));
      if (!panel || panel.checkVisibility() || el.hasAttribute('formaction') || el.hasAttribute('download')) continue;
      const tab = el.matches('[role=tab][aria-selected=false]') && panel.matches('[role=tabpanel]');
      const disclosure = el.matches('[aria-expanded=false]') &&
        panel.matches('nav, ul, [role=navigation], [role=menu], [role=region]');
      if (tab || disclosure) controls.push({ ...control, kind: tab ? 'tab' : 'disclosure', panel: path(panel) });
    }
  }
  return {
    width: innerWidth, height: innerHeight, maxY: Math.max(0, document.scrollingElement.scrollHeight - innerHeight),
    controls: [...controls.filter(c => c.kind !== 'hover').slice(0, 10),
      ...controls.filter(c => c.kind === 'hover').slice(0, 5)],
    canvas: document.querySelectorAll('canvas').length, video: document.querySelectorAll('video').length,
    animations: document.getAnimations().filter(a => a.playState === 'running').length
  };
}

export function chooseSteps(view, signals, focus) {
  const steps = [];
  const { controls, maxY, height } = signals;
  const hover = controls.find(c => c.kind === 'hover');
  const click = controls.find(c => c.kind !== 'hover' && (!focus || c.selector === focus));
  if (focus && !click) throw new Error('Requested control is unavailable on ' + view);
  if (view === 'desktop' && hover) steps.push({ hover: hover.selector });
  if (maxY > 32) {
    const first = Math.round(height * 0.85);
    if (maxY > first + 128) steps.push({ scroll: first });
    steps.push({ scroll: maxY });
    if (click) steps.push({ scroll: 0 });
  }
  if (click) steps.push({ click: click.selector, kind: click.kind, panel: click.panel });
  return steps.map(step => ({ view, ...step }));
}

export async function checkControl(page, step) {
  const trigger = page.locator(step.click || step.hover);
  if (await trigger.count() !== 1) return 'control disappeared or became ambiguous after interaction';
  if (step.hover) return await trigger.evaluate(el => el.matches(':hover')) ? null : 'hover not active';
  if (step.kind === 'details') {
    return await trigger.evaluate(el => el.parentElement.open) ? null : 'details did not open';
  }
  if (step.panel) {
    const attr = step.kind === 'tab' ? 'aria-selected' : 'aria-expanded';
    if (await trigger.getAttribute(attr) !== 'true') return attr + ' did not change to true';
    if (!await page.locator(step.panel).isVisible()) return 'controlled panel is hidden';
  }
  return null;
}
