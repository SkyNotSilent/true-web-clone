// A temporary editing overlay. Export data through a browser download.
// No HTTP write endpoint is exposed to the captured page.
(() => {
  const host = document.createElement('div');
  host.id = 'twc-studio';
  host.style.cssText = 'all:initial!important;position:fixed!important;inset:0!important;z-index:2147483647!important;pointer-events:none!important';
  const ui = host.attachShadow({ mode: 'open' });
  ui.innerHTML = `
    <style>
      *{box-sizing:border-box}aside{pointer-events:auto;position:absolute;right:18px;top:18px;width:min(314px,calc(100vw - 36px));max-height:calc(100dvh - 36px);overflow:auto;background:#1c1d1b;color:#fafaf7;font:14px/1.45 system-ui,sans-serif;padding:19px;border:1px solid #484a45;box-shadow:0 12px 38px #0003;border-radius:15px}
      header,.line,.buttons{display:flex;align-items:center;justify-content:space-between;gap:9px}
      header{font-size:18px;font-weight:650;letter-spacing:-.04em}header b{color:#e4fc61;font-size:24px;margin-right:7px}
      button,input,textarea{font:inherit;color:inherit;border-radius:7px;border:1px solid #535550;background:#30312f;min-width:0}
      button{cursor:pointer;padding:8px 11px;font-weight:550}button:hover{border-color:#e4fc61}button:disabled{opacity:.5;cursor:default}
      #mode,#save{background:#e4fc61;color:#181a15;border:none}
      #mode{width:100%;margin:14px 0 3px}#mode[aria-pressed=false]{background:#353735;color:white}
      #side{padding:4px 9px}#hint{font-size:13px;color:#c3c5bd;margin:10px 0 0}
      #path{font:12px/1.4 ui-monospace,monospace;color:#e4fc61;overflow-wrap:anywhere}
      .line{margin-top:10px}input[type=color]{height:30px;width:54px;padding:1px;cursor:pointer}
      textarea{display:block;resize:vertical;width:100%;padding:9px;margin:7px 0 12px;font-size:16px}
      input[type=number]{padding:4px 6px;width:75px;text-align:right} .buttons{margin-top:16px}
      #save{flex:1}#ring{position:fixed;display:none;outline:2px solid #3579ff;outline-offset:4px;background:#397bff10}
      @media(max-width:640px){
        aside{top:12px;bottom:auto;max-height:50dvh;padding:12px 14px;display:flex;flex-direction:column}
        header,#mode,#hint,.buttons{flex:none}header{font-size:16px}
        #mode{margin:8px 0 0}#hint{margin-top:6px;font-size:12px}
        section{min-height:0;overflow-y:auto;overscroll-behavior:contain;padding:0 3px}
        #path{margin:9px 0 6px}textarea{margin:4px 0;padding:5px}.line{margin-top:5px}
        .buttons{margin-top:8px}
      }
    </style>
    <div id="ring"></div>
    <aside aria-label="True Web Clone editor">
      <header><span><b>◩</b>True Web Clone</span><button id="side" aria-label="Move editor">⇄</button></header>
      <button id="mode" aria-pressed="true">Preview page</button>
      <p id="hint" role="status">Click a heading, button or section in the page.</p>
      <section hidden>
        <p id="path"></p>
        <label id="copy">Text<textarea id="text" rows="2"></textarea></label>
        <label class="line">Text color<input id="color" type="color"></label>
        <label class="line">Background<input id="background-color" type="color"></label>
        <label class="line">Font size · px<input id="font-size" type="number" min="1" max="999"></label>
      </section>
      <div class="buttons"><button id="undo" disabled>Undo</button><button id="save" disabled>Export edits</button></div>
    </aside>`;
  document.body.append(host);
  const get = id => ui.getElementById(id);
  let picking = true, selected = null;
  const changes = new Map(), originals = new Map(), history = [];
  const hex = str => '#' + (str.match(/\d+/g) || ['0','0','0']).slice(0, 3)
    .map(x => Math.min(255, Number(x)).toString(16).padStart(2, '0')).join('');
  function selector(el) {
    const parts = [];
    for (let n = el; n; n = n.parentElement) {
      if (n.id && document.querySelectorAll('#' + CSS.escape(n.id)).length === 1) {
        parts.unshift('#' + CSS.escape(n.id));
        break;
      }
      let i = 1;
      for (let prev = n.previousElementSibling; prev; prev = prev.previousElementSibling) {
        if (prev.localName === n.localName) i++;
      }
      parts.unshift(CSS.escape(n.localName) + ':nth-of-type(' + i + ')');
    }
    return parts.join(' > ');
  }
  function outline(el) {
    const rect = el?.getBoundingClientRect();
    const box = get('ring').style;
    box.display = rect ? 'block' : 'none';
    if (rect) Object.assign(box, { left: rect.left + 'px', top: rect.top + 'px', width: rect.width + 'px', height: rect.height + 'px' });
  }
  function update() {
    get('save').disabled = changes.size === 0;
    get('save').textContent = 'Export edits' + (changes.size ? ' (' + changes.size + ')' : '');
    get('undo').disabled = !history.length;
  }
  function pick(el) {
    selected = el;
    const key = selector(el);
    if (!originals.has(el)) {
      const parts = [...el.childNodes].filter(n => n.nodeType === Node.TEXT_NODE && n.data.trim());
      const label = el.children.length && parts.length === 1 ? parts[0] : null;
      originals.set(el, { key, label, text: label ? label.data : el.children.length ? null : el.textContent,
        style: el.getAttribute('style') });
    }
    const { label, text } = originals.get(el);
    const computed = getComputedStyle(el);
    ui.querySelector('section').hidden = false;
    get('path').textContent = key;
    get('copy').hidden = text === null || (label && label.parentElement !== el) ||
      ['IMG','INPUT','VIDEO','CANVAS','BR','HR'].includes(el.tagName);
    get('text').value = label ? label.data.trim() : el.textContent;
    get('color').value = hex(computed.color);
    get('background-color').value = hex(computed.backgroundColor);
    get('font-size').value = Math.round(parseFloat(computed.fontSize));
    get('hint').textContent = label ? 'Edit the label. Nested elements stay in place.' : 'Edit here or pick another element.';
    outline(el);
  }
  const eligible = e => e.target instanceof HTMLElement && e.target !== host && !e.target.closest('#twc-studio,script,style,iframe');
  window.addEventListener('pointerover', e => { if (picking && eligible(e)) outline(e.target); }, true);
  window.addEventListener('click', e => {
    if (!picking || !eligible(e)) return;
    e.stopImmediatePropagation();
    e.preventDefault();
    pick(e.target);
  }, true);
  window.addEventListener('scroll', () => outline(picking ? selected : null), true);
  get('mode').onclick = () => {
    picking = !picking;
    get('mode').setAttribute('aria-pressed', String(picking));
    get('mode').textContent = picking ? 'Preview page' : 'Resume editing';
    ui.querySelector('section').hidden = !picking || !selected;
    get('hint').textContent = picking ? 'Select an element to edit.' : 'Try the page interactions now.';
    outline(picking ? selected : null);
  };
  get('side').onclick = () => {
    const side = ui.querySelector('aside').style;
    if (matchMedia('(max-width:640px)').matches) {
      const atTop = side.top !== 'auto';
      Object.assign(side, { top: atTop ? 'auto' : '12px', bottom: atTop ? '12px' : 'auto' });
      return;
    }
    const right = side.left === '18px';
    Object.assign(side, { left: right ? 'auto' : '18px', right: right ? '18px' : 'auto' });
  };
  function draw(el, rule) {
    const original = originals.get(el);
    if (original.label?.parentElement === el) {
      original.label.data = rule?.text === undefined ? original.text :
        original.text.replace(/\S(?:[\s\S]*\S)?/, () => rule.text);
    }
    if (original.text !== null && !el.children.length) el.textContent = rule?.text ?? original.text;
    if (original.style === null) el.removeAttribute('style');
    else el.setAttribute('style', original.style);
    for (const [k,v] of Object.entries(rule?.style || {})) el.style.setProperty(k,v,'important');
    outline(el);
    update();
  }
  for (const key of ['text','color','background-color','font-size']) {
    const input = get(key);
    input.addEventListener('input', () => {
      if (!selected || !input.validity.valid || (key === 'font-size' && !input.value)) return;
      const original = originals.get(selected);
      if (key === 'text' && original.label && (!input.value.trim() || original.label.parentElement !== selected)) {
        get('hint').textContent = 'Keep one nonempty label. The last valid value is preserved.';
        return;
      }
      const prev = changes.get(selected);
      if (history.at(-1)?.el !== selected || history.at(-1)?.key !== key) history.push({el:selected,key,prev});
      const rule = structuredClone(prev || { selector: originals.get(selected).key });
      if (key === 'text') {
        if (original.label) {
          rule.preserveChildren = true;
          rule.matchText = original.text.trim().replace(/\s+/g, ' ');
          get('hint').textContent = 'Only the label changes. Nested elements stay in place.';
        }
        rule.text = input.value;
      }
      else (rule.style ||= {})[key] = input.value + (key === 'font-size' ? 'px' : '');
      changes.set(selected, rule);
      draw(selected,rule);
    });
  }
  get('undo').onclick = () => {
    const { el,prev } = history.pop();
    if (prev) changes.set(el,prev); else changes.delete(el);
    draw(el,prev);
    pick(el);
  };
  get('save').onclick = () => {
    const a = document.createElement('a');
    a.href = URL.createObjectURL(new Blob([JSON.stringify([...changes.values()],null,2)+'\n'],{type:'application/json'}));
    a.download = 'edits.json';
    ui.append(a);
    a.click();
    setTimeout(() => { URL.revokeObjectURL(a.href); a.remove(); },1000);
    get('hint').textContent = 'Exported edits.json. Apply it to the original capture with edit.mjs.';
  };
})();
