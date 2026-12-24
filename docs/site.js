for (const button of document.querySelectorAll('[data-copy]')) {
  button.addEventListener('click', async () => {
    const block = document.getElementById(button.dataset.copy);
    try {
      await navigator.clipboard.writeText(block.textContent);
      button.textContent = 'Copied';
    } catch {
      const range = document.createRange();
      range.selectNodeContents(block);
      const selection = window.getSelection();
      selection.removeAllRanges();
      selection.addRange(range);
      button.textContent = 'Selected';
    }
    setTimeout(() => { button.textContent = 'Copy'; }, 2000);
  });
}

const film = document.querySelector('#film video');
if (film) {
  const panel = document.querySelector('#chapters');
  const chapters = [...panel.querySelectorAll('button')];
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
