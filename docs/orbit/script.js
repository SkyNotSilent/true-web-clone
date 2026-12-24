(() => {
  const $ = selector => document.querySelector(selector);
  const zh = new URLSearchParams(location.search).get('lang') === 'zh';
  if (zh) {
    document.documentElement.lang = 'zh-CN';
    document.title = 'ORBIT 灯具互动展厅 | True Web Clone';
    for (const node of document.querySelectorAll('[data-zh]')) node.textContent = node.dataset.zh;
    Object.assign($('#lang'), { textContent: 'EN', href: './', lang: 'en' });
    for (const [selector, label] of [['#stage','台灯旋转角度'],['.controls','灯光控制'],['.segmented','场景'],['#power-btn','台灯开关']]) {
      $(selector).setAttribute('aria-label',label);
    }
  }
  const stage = $('#stage'), canvas = $('#lamp'), fallback = $('#fallback');
  const day = $('#day-btn'), night = $('#night-btn'), power = $('#power-btn');
  const reduce = matchMedia('(prefers-reduced-motion: reduce)');
  let angle = 0, nightMix = 0, lightMix = 0, pending = 0, drag;
  let render;
  function paint() {
    const rad = angle * Math.PI / 180;
    if (render) render(rad,nightMix,lightMix);
    else {
      fallback.style.setProperty('--tilt', (13*Math.cos(rad)-8*Math.sin(rad))+'deg');
      fallback.style.setProperty('--shift', (18*Math.cos(rad)+10*Math.sin(rad))+'%');
      fallback.style.setProperty('--bend', (-10*Math.cos(rad)-5*Math.sin(rad))+'deg');
      fallback.style.setProperty('--on',lightMix);
    }
    stage.setAttribute('aria-valuenow', (Math.round(angle)%360+360)%360);
  }
  function prepare() {
    try { render = makeOrbitLamp(canvas); } catch { render = null; }
    fallback.hidden = !!render;
    canvas.hidden = !render;
    paint();
  }
  canvas.addEventListener('webglcontextlost', event => {
    event.preventDefault();
    render = null;
    canvas.hidden = true;
    fallback.hidden = false;
    paint();
  });
  canvas.addEventListener('webglcontextrestored',prepare);
  prepare();
  new ResizeObserver(paint).observe(stage);

  function illuminate() {
    const dark = Number(document.body.dataset.time === 'night');
    const on = Number(document.body.dataset.lamp === 'on');
    day.setAttribute('aria-pressed',!dark);
    night.setAttribute('aria-pressed',!!dark);
    power.setAttribute('aria-checked',!!on);
    $('#power-status').textContent = zh ? (on ? '已点亮' : '已熄灭') : (on ? 'On' : 'Off');
    $('meta[name="theme-color"]').content = dark ? '#171b20' : '#f2efe7';
    cancelAnimationFrame(pending);
    const start=performance.now(), fromNight=nightMix, fromLight=lightMix;
    function step(now) {
      const t=reduce.matches ? 1 : Math.min(1,Math.max(0,(now-start)/520));
      const eased=t*t*(3-2*t);
      nightMix=fromNight+(dark-fromNight)*eased;
      lightMix=fromLight+(on-fromLight)*eased;
      paint();
      if(t<1) pending=requestAnimationFrame(step);
    }
    step(start);
  }
  day.onclick = () => { document.body.dataset.time='day'; illuminate(); };
  night.onclick = () => { document.body.dataset.time='night'; illuminate(); };
  power.onclick = () => {
    document.body.dataset.lamp=document.body.dataset.lamp==='on' ? 'off' : 'on';
    illuminate();
  };
  $('#reset-btn').onclick = () => { angle=0; paint(); };
  stage.addEventListener('pointerdown', event => {
    if (!event.isPrimary || event.button!==0) return;
    drag = { id:event.pointerId, x:event.clientX, angle };
    stage.setPointerCapture(event.pointerId);
  });
  stage.addEventListener('pointermove', event => {
    if (drag?.id!==event.pointerId) return;
    angle=drag.angle+(event.clientX-drag.x)*280/stage.clientWidth;
    paint();
  });
  stage.addEventListener('lostpointercapture', () => { drag=null; });
  stage.addEventListener('keydown', event => {
    if (event.key==='Home') angle=0;
    else if (event.key==='End') angle=359;
    else if (['ArrowLeft','ArrowDown'].includes(event.key)) angle-=12;
    else if (['ArrowRight','ArrowUp'].includes(event.key)) angle+=12;
    else return;
    event.preventDefault();
    paint();
  });
  illuminate();
})();
