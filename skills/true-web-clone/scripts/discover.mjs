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
export function inspectView(includeTargets = false) {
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
  // List custom controls without activating them. An agent can inspect a
  // sampled state instead of guessing at the markup or writing a scraper.
  const targets = [];
  if (includeTargets) {
    const normalize = value => value.trim().replace(/\s+/g, ' ');
    const plain = el => [...el.childNodes].filter(n => n.nodeType === Node.TEXT_NODE && n.data.trim());
    // Try a common class on leaves, then on the wrapper shared by a
    // foreground and highlight. An accessible label must agree with them.
    function wordHint(el, rows) {
      const matchText = normalize(el.getAttribute('aria-label') || el.textContent);
      const words = matchText.split(' ');
      if (words.length < 2 || words.length > 64 || rows.length < words.length ||
          el.querySelector('[aria-label]') || !rows[0]) return;
      for (const start of [rows[0], rows[0].parentElement]) {
        if (start === el) continue;
        for (const name of start.classList) {
          const wordSelector = '.' + CSS.escape(name);
          const groups = [...el.querySelectorAll(wordSelector)];
          if (groups.length !== words.length) continue;
          const layers = groups.map(g => rows.filter(n => g.contains(n)));
          if (layers.flat().length === rows.length && layers.every((copies, i) => copies.length && copies.length <= 4 &&
              copies.every(n => n.textContent.trim() === words[i]))) return { wordSelector, matchText };
        }
      }
    }
    // Derive a hint from the rendered structure, without mutating the page.
    // Individual line numbers will differ at other viewport widths.
    function editHint(el) {
      const direct = plain(el);
      if (!window.__next_f && direct.length && el.textContent.length <= 800 &&
          el.matches('h1,h2,h3,h4,h5,h6,p') && !el.closest('a,button,form,[contenteditable],[role=button],[role=link]') &&
          el.children.length && [...el.childNodes].every(n => n.nodeType === Node.TEXT_NODE ||
            (n.nodeName === 'BR' && !n.attributes.length))) {
        return { matchText: normalize([...el.childNodes].map(n => n.textContent).join(' ')), timing: 'before' };
      }
      if (direct.length === 1 && direct[0].length <= 600) {
        const matchText = normalize(direct[0].data);
        return el.children.length ? { matchText, preserveChildren: true } : { matchText };
      }
      if (direct.length || el.textContent.length > 800 || el.closest('button,a,[role=button]') ||
          el.querySelector('button,a,svg,script,style,input,select,textarea,[role=button]')) return;
      const rows = [...el.querySelectorAll('*')].filter(n => !n.children.length && plain(n).length === 1);
      if (!rows.length || rows.length > 128 ||
          normalize(rows.map(n => n.textContent).join('')).replace(/\s/g, '') !== el.textContent.replace(/\s/g, '')) return;
      const boxes = rows.map(n => n.getBoundingClientRect());
      if (boxes.some((box, i) => !box.width || !box.height || (i && box.y < boxes[i - 1].y + boxes[i - 1].height * .5))) {
        return wordHint(el, rows);
      }
      if (rows.length > 32) return;
      const first = rows[0];
      const candidates = [
        ...first.getAttributeNames().filter(k => k.startsWith('data-')).map(k => '[' + CSS.escape(k) + ']'),
        ...[...first.classList].map(k => '.' + CSS.escape(k)), CSS.escape(first.localName)
      ];
      const lineSelector = candidates.find(sel => {
        const found = el.querySelectorAll(sel);
        return found.length === rows.length && rows.every((row, i) => row === found[i]);
      });
      if (lineSelector) return { matchText: normalize(el.textContent), lineSelector };
    }
    const main = 'button,summary,[role=button],a[href],h1,h2,h3,h4,h5,h6,p';
    const elements = [...document.querySelectorAll(main)];
    const groups = [];
    // Include non-semantic line groups and short labels below the controls.
    for (const el of document.querySelectorAll('div,span')) {
      if (el.closest(main) || el.textContent.length > 800) continue;
      if (el.children.length === 1 && el.firstElementChild.children.length) continue;
      if (!el.children.length || el.children.length <= 32 && !el.querySelector(main)) elements.push(el);
      if (elements.length > 1400) break;
    }
    for (const el of elements) {
      if (targets.length >= 36) break;
      if (groups.some(n => n.contains(el)) || el.closest('form,[inert],:disabled,[contenteditable]') || el.form) continue;
      const hit = exposed(el);
      if (!hit && (getComputedStyle(el).pointerEvents !== 'none' || !el.checkVisibility({
        opacityProperty: true, visibilityProperty: true
      }) || !el.getClientRects().length || !el.matches('h1,h2,h3,p,div,span') ||
          el.closest('button,a,[role=button]'))) continue;
      const aria = el.getAttribute('aria-label');
      const label = (aria || el.innerText || el.title || '').trim().replace(/\s+/g, ' ').slice(0, 160);
      if (!label) continue;
      const edit = editHint(el);
      if (!hit && !edit?.wordSelector) continue;
      if (!el.matches(main) && !edit) continue;
      if (edit?.lineSelector || edit?.wordSelector) groups.push(el);
      const attr = aria && !edit?.wordSelector && !edit?.timing && el.localName + '[aria-label="' + CSS.escape(aria) + '"]';
      const selector = attr && document.querySelectorAll(attr).length === 1 ? attr :
        el.localName === 'h1' && document.querySelectorAll('h1').length === 1 ? 'h1' : path(el);
      targets.push({ tag: el.localName, label, selector, leaf: !el.children.length, ...(edit && { edit }) });
    }
  }
  return {
    ...(includeTargets && { targets }),
    width: innerWidth, height: innerHeight, maxY: Math.max(0, document.scrollingElement.scrollHeight - innerHeight),
    controls: [...controls.filter(c => c.kind !== 'hover').slice(0, 10),
      ...controls.filter(c => c.kind === 'hover').slice(0, 5)],
    canvas: document.querySelectorAll('canvas').length, video: document.querySelectorAll('video').length,
    animations: document.getAnimations().filter(a => a.playState === 'running').length
  };
}

export function chooseSteps(view, signals, focus, experience = false) {
  const steps = [];
  const { controls, maxY, height } = signals;
  const hover = controls.find(c => c.kind === 'hover');
  const click = controls.find(c => c.kind !== 'hover' && (!focus || c.selector === focus));
  if (focus && !click) throw new Error('Requested control is unavailable on ' + view);
  if (view === 'desktop' && hover) steps.push({ hover: hover.selector });
  if (experience && (maxY > 32 || signals.canvas)) {
    if (view === 'desktop' && signals.canvas) steps.push({ move: [.72, .58] });
    if (view === 'desktop') {
      steps.push({ wheel: Math.round(height * .8), motion: true }, { wheel: -height, motion: true });
    } else {
      steps.push({ swipe: [.5, .75, .5, .22], motion: true }, { swipe: [.5, .22, .5, .8], motion: true });
    }
  }
  if (maxY > 32) {
    const first = Math.round(height * 0.85);
    if (maxY > first + 128) steps.push({ scroll: first });
    // Jumping straight to the footer skips intersection-triggered modules.
    if (experience && maxY > 4 * height) {
      for (const fraction of [.33, .55, .77]) steps.push({ scroll: Math.round(maxY * fraction), waitMs: 950 });
    }
    steps.push({ scroll: maxY });
    if (click) steps.push({ scroll: 0 });
  }
  if (click) {
    const open = { click: click.selector, kind: click.kind, panel: click.panel };
    steps.push(open);
    if (experience && ['details', 'disclosure'].includes(click.kind)) {
      steps.push({ ...open, name: 'Close ' + click.kind, close: true, waitMs: 1600 });
    }
  }
  return steps.map(step => ({ view, ...step }));
}

export async function checkControl(page, step) {
  const trigger = page.locator(step.click || step.hover);
  if (await trigger.count() !== 1) return 'control disappeared or became ambiguous after interaction';
  if (step.hover) return await trigger.evaluate(el => el.matches(':hover')) ? null : 'hover not active';
  if (step.kind === 'details') {
    const open = await trigger.evaluate(el => el.parentElement.open);
    if (step.close) return open === false ? null : 'details did not close';
    return open ? null : 'details did not open';
  }
  if (step.panel) {
    const attr = step.kind === 'tab' ? 'aria-selected' : 'aria-expanded';
    if (step.close) {
      if (await trigger.getAttribute(attr) !== 'false') return 'aria-expanded did not return to false';
      return await page.locator(step.panel).isVisible() ? 'controlled panel still visible after close' : null;
    }
    if (await trigger.getAttribute(attr) !== 'true') return attr + ' did not change to true';
    if (!await page.locator(step.panel).isVisible()) return 'controlled panel is hidden';
  }
  return null;
}
