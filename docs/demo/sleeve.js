const svg = document.querySelector('#art');
const ns = 'http://www.w3.org/2000/svg';
for (let i = 0; i < 58; i++) {
  const a = i / 57;
  const ring = document.createElementNS(ns, 'ellipse');
  ring.setAttribute('cx', 230 + 39 * Math.sin(a * 5));
  ring.setAttribute('cy', 227 + 34 * Math.cos(a * 4));
  ring.setAttribute('rx', 154 + 58 * Math.sin(a * 3));
  ring.setAttribute('ry', 18 + a * 105);
  ring.setAttribute('transform', 'rotate(' + (a * 153 - 38) + ' 240 240)');
  ring.setAttribute('fill', 'none');
  ring.setAttribute('stroke', 'var(--paper)');
  ring.setAttribute('stroke-width', 1.75);
  svg.append(ring);
}
const disc = document.createElementNS(ns, 'circle');
disc.setAttribute('cx', 270);
disc.setAttribute('cy', 214);
disc.setAttribute('r', 65);
disc.setAttribute('fill', 'var(--accent)');
svg.append(disc);
const toggle = document.querySelector('#toggle');
const songs = document.querySelector('#songs');
toggle.addEventListener('click', () => {
  songs.hidden = !songs.hidden;
  toggle.setAttribute('aria-expanded', String(!songs.hidden));
});

// The normal URL stays a clean reference. The interactive demo loads the
// editor from the skill archive, copied verbatim by tests/package.py.
if (new URLSearchParams(location.search).get('studio') === '1') {
  const script = document.createElement('script');
  script.src = 'studio.js';
  document.body.append(script);
}
