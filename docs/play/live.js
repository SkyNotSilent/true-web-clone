// Both the homepage and the playground embed one original example at a time.
// Stay in the same document for A/B switches so the current interaction survives.
(() => {
  const root = new URL('.', document.currentScript.src);
  const $ = selector => document.querySelector(selector);
  const cases = {
    alloy: { name: '3D', title: 'Forma', path: 'alloy/', hint: 'Drag to rotate. Try the arrows to change shape.', labels: ['Page','Type','Metal'], limit: 8 },
    pulse: { name: 'Type', title: 'Phase', path: 'pulse/', hint: 'Hold the letters, move, then release. Try Lines.', labels: ['Page','Letters','Labels'], limit: 8 },
    trail: { name: 'Photos', title: 'Outpost', path: 'trail/', hint: 'Drag left for the snow cover. Tap the arrow to return.', labels: ['Accent'], limit: 12 },
    vinyl: { name: 'Vinyl', title: 'Sideform', path: '../demo/', hint: 'Open the tracklist and close it to slide the record back.', labels: ['Page','Sleeve','Sticker'], limit: 14 }
  };
  const stage = $('#stage');
  const editor = $('#edit');
  const modes = document.querySelectorAll('[data-version]');
  const entries = new Map();
  const tabs = new Map();
  const mobile = matchMedia('(max-width: 740px)');
  let current, frame, sequence = 0, photoRequest = 0, edited = false;
  const requested = () => Object.hasOwn(cases,location.hash.slice(1)) ? location.hash.slice(1) : 'alloy';
  const url = path => new URL(path, root).href;
  const copy = obj => JSON.parse(JSON.stringify(obj));
  const textRule = rules => rules.find(rule => rule.text !== undefined);
  const imageRule = rules => rules.find(rule => rule.image);
  const styleRule = rules => rules.find(rule => rule.style).style;
  async function photoType(file) {
    const bytes = new Uint8Array(await file.slice(0, 12).arrayBuffer());
    const at = (index, ...expected) => expected.every((byte, i) => bytes[index + i] === byte);
    if (at(0, 137, 80, 78, 71, 13, 10, 26, 10)) return 'image/png';
    if (at(0, 255, 216, 255)) return 'image/jpeg';
    if (at(0, 82, 73, 70, 70) && at(8, 87, 69, 66, 80)) return 'image/webp';
  }
  const updateMode = () => {
    for (const button of modes) {
      button.setAttribute('aria-pressed',String((button.dataset.version==='edited')===edited));
      button.disabled = !current;
    }
  };

  // On a narrow landscape stage the record layout needs room for both columns.
  function size() {
    if (!frame) return;
    const w = stage.clientWidth, h = stage.clientHeight;
    let scale = 1;
    if (frame.dataset.scene==='vinyl') {
      scale = w>h ? Math.min(1,w/1000,h/620) : Math.min(1,w/390,h/720);
    }
    frame.style.width = Math.round(w/scale)+'px';
    frame.style.height = Math.round(h/scale)+'px';
    frame.style.transform = 'scale('+scale+')';
  }
  function setViewport(phone) {
    stage.classList.toggle('phone',phone);
    for (const b of document.querySelectorAll('[data-width]')) {
      b.setAttribute('aria-pressed',String((b.dataset.width==='phone')===phone));
    }
    size();
  }
  function storeDownload() {
    const file = $('#download');
    const rules = current.custom;
    if (current.exportURL) URL.revokeObjectURL(current.exportURL);
    const data = JSON.stringify(rules,null,2)+'\n';
    current.exportURL = URL.createObjectURL(new Blob([data],{type:'application/json'}));
    file.href = current.exportURL;
    file.download = 'edits.json';
    $('#json').textContent = data;
    const asset = imageRule(rules);
    $('#asset').hidden = !asset;
    if (asset) {
      $('#asset').href = current.photo || url(current.info.path + asset.image);
      $('#asset').download = asset.image;
      $('#asset').textContent = 'Save '+asset.image+' ↓';
    }
  }
  function paint() {
    const doc = frame.contentDocument;
    const rules = edited ? current.custom : current.original;
    for (const rule of rules) {
      const node = doc.querySelector(rule.selector);
      if (rule.text!==undefined && node.textContent!==rule.text) node.textContent = rule.text;
      if (rule.image) {
        const src = (edited && current.photo) || url(current.info.path+rule.image);
        if (node.src!==src) node.src=src;
      }
      for (const [key,value] of Object.entries(rule.style||{})) {
        if (node.style.getPropertyValue(key)!==value) node.style.setProperty(key,value);
      }
    }
    updateMode();
    if (editor) storeDownload();
    else $('#customize').href = url('#'+current.id);
  }
  function changeField(fn) {
    if (!current) return;
    const rules = current.custom;
    fn(rules);
    edited = true;
    paint();
  }
  function controls() {
    const {info,custom} = current;
    const title = $('#heading');
    title.maxLength=info.limit;
    title.value=textRule(custom).text;
    $('#colors').replaceChildren();
    Object.entries(styleRule(custom)).forEach(([key,value],i)=>{
      const label = document.createElement('label');
      const input = document.createElement('input');
      input.type = 'color';
      input.value = value;
      label.append(input,info.labels[i]);
      input.addEventListener('input',()=>changeField(rules=>{styleRule(rules)[key]=input.value;}));
      $('#colors').append(label);
    });
    $('#photo').hidden = !imageRule(custom);
    $('#file').value = '';
    $('#error').textContent = '';
    $('#source').href = url(info.path);
    $('#studio-link').hidden = current.id!=='vinyl';
    $('#desk-name').textContent = info.title;
    $('#desk-hint').textContent = info.hint;
  }
  function reset() {
    if (!current) return;
    photoRequest++;
    if (current.photo) URL.revokeObjectURL(current.photo);
    current.photo = null;
    current.custom = copy(current.preset);
    edited = true;
    controls();
    paint();
  }

  async function load(id) {
    const token = ++sequence;
    photoRequest++;
    current = null;
    updateMode();
    if (editor) editor.disabled = true;
    stage.setAttribute('aria-busy','true');
    for (const [key,b] of tabs) b.setAttribute('aria-pressed',String(key===id));
    const info = cases[id];
    const node = document.createElement('iframe');
    node.title = info.title+' interactive preview';
    node.dataset.scene = id;
    const ready = new Promise(resolve=>node.addEventListener('load',resolve,{once:true}));
    node.src = url(info.path);
    const saved = entries.get(id);
    // Only trusted, bundled examples and the documented sample fields are used here.
    const config = saved?.preset || fetch(url(id==='vinyl'?'vinyl.json':info.path+'edits.json'))
      .then(response=>response.json());
    frame = node;
    stage.replaceChildren(node);
    size();
    try {
      const [preset] = await Promise.all([config,ready]);
      if (token!==sequence) return;
      const doc = node.contentDocument;
      const original = preset.map(rule=>{
        const target = doc.querySelector(rule.selector);
        const state = {selector:rule.selector};
        if (rule.text!==undefined) state.text=target.textContent;
        if (rule.image) state.image=target.getAttribute('src');
        if (rule.style) {
          const css = doc.defaultView.getComputedStyle(target);
          state.style=Object.fromEntries(Object.keys(rule.style).map(k=>[k,css.getPropertyValue(k).trim()]));
        }
        return state;
      });
      current = saved || {id,info,preset,original,custom:copy(preset)};
      entries.set(id,current);
      if (editor) {
        editor.disabled = false;
        controls();
      }
      paint();
      if (!editor && $('#live-hint')) {
        $('#live-hint').textContent = id === 'vinyl'
          ? 'Open the tracklist. Switch versions and close it again.'
          : info.hint;
      }
      stage.removeAttribute('aria-busy');
    } catch {
      if (token!==sequence) return;
      const help=document.createElement('a');
      help.textContent='Open the original example ↗';
      help.href=url(info.path);
      stage.replaceChildren(help);
      stage.removeAttribute('aria-busy');
    }
  }
  for (const [key,info] of Object.entries(cases)) {
    const button = document.createElement('button');
    button.type = 'button';
    const thumbnail = new Image();
    thumbnail.src=url('thumbs/'+key+'.webp');
    thumbnail.alt='';
    button.append(thumbnail, info.name);
    button.addEventListener('click',()=>{
      if (current?.id===key) return;
      if (editor) history.replaceState(null,'','#'+key);
      load(key);
    });
    $('#samples').append(button);
    tabs.set(key,button);
  }
  for (const button of modes) button.addEventListener('click',()=>{
    if (!current) return;
    edited = button.dataset.version==='edited';
    paint();
  });
  if (editor) {
    for (const button of document.querySelectorAll('[data-width]')) {
      button.addEventListener('click',()=>setViewport(button.dataset.width==='phone'));
    }
    setViewport(mobile.matches);
    mobile.addEventListener('change',e=>setViewport(e.matches));
    $('#reset').addEventListener('click',reset);
    $('#heading').addEventListener('input',e=>{
      const value=e.target.value.trim();
      if (value) changeField(rules=>{textRule(rules).text=value;});
    });
    $('#heading').addEventListener('change',e=>{if(current) e.target.value=textRule(current.custom).text;});
    $('#file').addEventListener('change',async e=>{
      const file=e.target.files[0];
      if (!file || !current) return;
      const token=++photoRequest;
      $('#error').textContent='';
      const ext=file.name.split('.').pop().toLowerCase();
      const mime={jpg:'image/jpeg',jpeg:'image/jpeg',png:'image/png',webp:'image/webp'};
      if (!Object.hasOwn(mime,ext) || file.type!==mime[ext] || file.size>16*1024*1024) {
        $('#error').textContent='Use a PNG, JPEG or WebP up to 16 MiB.';
        return;
      }
      const src=URL.createObjectURL(file);
      const image=new Image();
      image.src=src;
      try {
        if (await photoType(file) !== file.type) throw new Error('File type mismatch');
        await image.decode();
        if (photoRequest!==token) { URL.revokeObjectURL(src); return; }
        if (current.photo) URL.revokeObjectURL(current.photo);
        current.photo=src;
        changeField(rules=>{imageRule(rules).image='cover.'+ext;});
      } catch {
        URL.revokeObjectURL(src);
        if (photoRequest===token) $('#error').textContent='Check the image format and its extension.';
      }
    });
    window.addEventListener('hashchange',()=>load(requested()));
    edited=true;
  }
  new ResizeObserver(size).observe(stage);
  load(editor ? requested() : 'vinyl');
})();
