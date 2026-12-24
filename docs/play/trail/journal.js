const reel = document.querySelector('#stories');
const controls = document.querySelector('#flip');
const count = document.querySelector('#count');
const cards = document.querySelectorAll('article');
const reduced = matchMedia('(prefers-reduced-motion: reduce)');
const clamp = n => Math.max(0,Math.min(1,n));
let page = 0, frame, drag;
let position = 0;

function paint(x) {
  position = clamp(x);
  reel.style.setProperty('--position',position);
}

function show(value) {
  drag = null;
  page = value;
  count.textContent = '0'+(page+1);
  reel.dataset.page = String(page+1);
  cards.forEach((card,i)=>card.setAttribute('aria-hidden',String(page!==i)));
  cancelAnimationFrame(frame);
  if (reduced.matches) return paint(page);
  const start = position;
  const duration = 300+360*Math.abs(page-start);
  const at = performance.now();
  function slide(now) {
    const t = clamp((now-at)/duration);
    const k = 1-Math.pow(1-t,4)*(1+4*t);
    paint(start+(page-start)*k);
    if (t<1) frame=requestAnimationFrame(slide);
  }
  frame=requestAnimationFrame(slide);
}
reel.addEventListener('pointerdown',e=>{
  if (e.button || drag) return;
  cancelAnimationFrame(frame);
  reel.setPointerCapture(e.pointerId);
  drag={id:e.pointerId, left:e.clientX, start:position};
});
reel.addEventListener('pointermove',e=>{
  if (drag?.id!==e.pointerId) return;
  paint(drag.start+(drag.left-e.clientX)/innerWidth);
});
reel.addEventListener('lostpointercapture',e=>{
  if (drag?.id!==e.pointerId) return;
  show(Math.abs(position-drag.start)>.14 ? Number(position>drag.start) : page);
});
controls.addEventListener('click',()=>show(1-page));
document.addEventListener('keydown',e=>{
  if (e.key==='ArrowRight') show(1);
  if (e.key==='ArrowLeft') show(0);
});
