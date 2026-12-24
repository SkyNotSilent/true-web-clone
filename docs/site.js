for (const button of document.querySelectorAll('[data-copy]')) {
  const label = (en, zh) => button.lang === 'zh-CN' ? zh : en;
  let timer;
  button.addEventListener('click', async () => {
    clearTimeout(timer);
    const block = document.getElementById(button.dataset.copy);
    try {
      await navigator.clipboard.writeText(block.textContent);
      button.textContent = label('Copied', '已复制');
    } catch {
      const range = document.createRange();
      range.selectNodeContents(block);
      const selection = window.getSelection();
      selection.removeAllRanges();
      selection.addRange(range);
      button.textContent = label('Selected', '已选中');
    }
    timer = setTimeout(() => { button.textContent = label('Copy', '复制'); }, 2000);
  });
}

// The prompt builder never visits the URL. Changing it also removes the
// record-shop assumptions from the follow-up.
const address = document.querySelector('#sample-url');
if (address) {
  const first = document.querySelector('#prompt');
  const next = document.querySelector('#followup');
  const original = [first.textContent, next.textContent];
  const copies = document.querySelectorAll('[data-copy="prompt"],[data-copy="followup"]');
  const refresh = () => {
    let url;
    try { url = new URL(address.value.trim()); } catch {}
    const valid = url && /^https?:$/.test(url.protocol) && !url.username && !url.password;
    address.setCustomValidity(valid ? '' : 'Enter an HTTP or HTTPS page URL without credentials.');
    address.setAttribute('aria-invalid', String(!valid));
    for (const button of copies) {
      button.disabled = !valid;
      button.textContent = 'Copy';
    }
    if (!valid) {
      first.textContent = address.validationMessage;
      next.textContent = 'Choose a page first.';
    } else if (url.href === address.defaultValue) {
      [first.textContent, next.textContent] = original;
    } else {
      first.textContent = '$true-web-clone ' + url.href +
        '\nClone this page locally. Choose a reversible interaction and replay it offline on desktop and touch. Show what happens before, during and after. Keep the original.';
      next.textContent = 'Make a separate version with a new headline and accent color. Replay that interaction and the return trip. Show me any gaps and save edits.json.';
    }
  };
  address.addEventListener('input', refresh);
  refresh();
}

const showroom = document.querySelector('.showroom iframe');
if (showroom) {
  const container = showroom.parentElement;
  new ResizeObserver(() => {
    showroom.style.transform = 'scale(' + container.clientWidth / showroom.width + ')';
  }).observe(container);
  // Native lazy loading may compile the WebGL shaders during the film's
  // first frames. Start the showroom only when the viewer reaches it.
  const show = () => { showroom.src = showroom.dataset.src; };
  if ('IntersectionObserver' in window) {
    const entry = new IntersectionObserver(items => {
      if (items.some(item => item.isIntersecting)) {
        entry.disconnect();
        show();
      }
    });
    entry.observe(container);
  } else show();
}

const film = document.querySelector('#film video');
if (film) {
  if (location.hash === '#award') document.querySelector('#award').open = true;
  const panel = document.querySelector('#chapters');
  const chapters = [...panel.querySelectorAll('button')];
  const language = document.querySelector('#language');
  const choices = [...language.querySelectorAll('button')];
  const copy = [...document.querySelectorAll('#film [data-zh]')].map(el => [el, el.textContent]);
  const labels = {
    en: ['URL', 'Copy', 'Compare', 'Prompt', 'Result', 'Touch', 'No URL'],
    zh: ['输入网址', '复刻', '离线对照', '一句话改版', '查看结果', '触屏', '从零开始']
  };
  const changeLanguage = (lang, updateLink) => {
    const zh = lang === 'zh';
    const stream = zh ? 'media/stream-zh.mp4' : 'media/stream.mp4';
    const time = film.ended ? 0 : film.currentTime;
    const playing = !film.paused;
    const selected = [...film.textTracks].find(track => track.mode === 'showing')?.language;
    for (const b of choices) b.setAttribute('aria-pressed', String(b.dataset.lang === lang));
    film.poster = zh ? 'media/poster-zh.jpg' : 'media/poster.jpg?v=30';
    film.lang = panel.lang = zh ? 'zh-CN' : 'en';
    for (const [node, english] of copy) {
      node.lang = film.lang;
      node.textContent = zh ? node.dataset.zh : english;
    }
    panel.setAttribute('aria-label', zh ? '选择章节' : 'Play a chapter');
    film.setAttribute('aria-label', zh ? '复刻唱片店，一句话改版，再从零制作互动灯具展厅' : 'Clone and edit a record shop, then build a lamp showroom from a brief');
    const link = document.querySelector('#save-film');
    link.href = zh ? stream : 'media/true-web-clone.mp4?v=30';
    link.textContent = zh ? '下载中文 MP4 ↓' : 'Download MP4 ↓';
    document.querySelector('#film-brief').href = zh ? 'orbit/?lang=zh' : 'orbit/';
    chapters.forEach((button, i) => {
      button.lastChild.textContent = ' ' + labels[lang][i];
    });
    const sources = film.querySelectorAll('source');
    sources[0].src = stream + '?v=30';
    sources[1].media = zh ? 'not all' : 'all';
    film.load();
    if (selected) for (const track of film.textTracks) {
      track.mode = track.language === selected ? 'showing' : 'disabled';
    }
    if (time) film.currentTime = time;
    if (playing) film.play().catch(() => film.focus());
    if (updateLink) {
      const url = new URL(location.href);
      if (zh) url.searchParams.set('lang', 'zh');
      else url.searchParams.delete('lang');
      url.hash = 'film';
      history.replaceState(null, '', url);
    }
  };
  for (const b of choices) {
    b.addEventListener('click', () => {
      if (b.getAttribute('aria-pressed') !== 'true') changeLanguage(b.dataset.lang, true);
    });
  }
  if (new URLSearchParams(location.search).get('lang') === 'zh') changeLanguage('zh', false);
  // A first chapter seek needs the MP4 index. Wait for the film to enter
  // the viewport before asking for it, and respect data-saving mode.
  if ('IntersectionObserver' in window && !navigator.connection?.saveData) {
    const visible = new IntersectionObserver(entries => {
      if (entries.some(item => item.isIntersecting)) {
        visible.disconnect();
        if (!film.readyState && film.preload === 'none') film.preload = 'metadata';
      }
    });
    visible.observe(film);
  }
  language.hidden = false;
  const seek = frame => {
    if (film.readyState === 0) film.preload = 'metadata';
    film.currentTime = frame / 60;
    film.play().catch(() => film.focus());
    film.scrollIntoView({ block: 'center', behavior: 'instant' });
  };
  for (const button of chapters) {
    button.addEventListener('click', () => seek(Number(button.dataset.frame)));
  }
  document.querySelector('.watch').addEventListener('click', event => {
    if (event.metaKey || event.ctrlKey || event.altKey || event.shiftKey) return;
    event.preventDefault();
    seek(0);
  });
  const mark = () => {
    const active = film.ended ? null : chapters.findLast(b => Number(b.dataset.frame) <= film.currentTime * 60 + 0.01);
    for (const button of chapters) {
      if (button === active) button.setAttribute('aria-current', 'true');
      else button.removeAttribute('aria-current');
    }
  };
  for (const event of ['play', 'seeked', 'timeupdate', 'ended']) film.addEventListener(event, mark);
  panel.hidden = false;
}
