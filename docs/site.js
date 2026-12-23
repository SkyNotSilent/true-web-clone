const shot = document.querySelector('#shot');
const labels = {
  before: ['original / Night Shift', 'Night Shift album page with a blue sleeve and Tracklist button'],
  after: ['variant / Day Break', 'Day Break album page with a red sleeve and Explore tracks button']
};
const modes = document.querySelectorAll('[data-mode]');
for (const button of modes) {
  button.addEventListener('click', () => {
    const key = button.dataset.mode;
    shot.src = 'media/' + key + '.jpg';
    shot.alt = labels[key][1];
    document.querySelector('#file').textContent = labels[key][0];
    for (const item of modes) item.setAttribute('aria-pressed', String(item === button));
  });
}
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
