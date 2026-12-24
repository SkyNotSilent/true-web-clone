// Sample the current headline into a grid. The drawing changes when the user
// edits that real text node, including when the edit arrives after startup.
(() => {
  const canvas = document.querySelector('canvas');
  const word = document.querySelector('#word');
  const press = document.querySelector('#press');
  const dot = document.querySelector('#dot');
  const line = document.querySelector('#line');
  const play = document.querySelector('#play');
  const ctx = canvas.getContext('2d');
  const reduce = matchMedia('(prefers-reduced-motion: reduce)');
  const { sin, cos, min, max, exp, hypot } = Math;
  const tau = 2*Math.PI;
  let points, step, w, h, color, marks;
  let running = !reduce.matches, lines = false, active = true, handle, last;
  let clock = 0, time = 0, pointer, grip = 0, lift, sweep = 0;
  let x, y;

  function grid() {
    w = innerWidth; h = innerHeight;
    const ratio = min(devicePixelRatio, 2);
    canvas.width = Math.round(w*ratio);
    canvas.height = Math.round(h*ratio);
    ctx.setTransform(ratio,0,0,ratio,0,0);
    const style = getComputedStyle(document.body);
    color = style.getPropertyValue('--type').trim();
    marks = style.getPropertyValue('--marks').trim();
    const mask = document.createElement('canvas');
    mask.width = w; mask.height = h;
    const g = mask.getContext('2d');
    const text = Array.from(word.textContent.trim().toUpperCase());
    const half = Math.ceil(text.length/2);
    const tall = w/h<.92 && text.length>2;
    const rows = tall ? [text.slice(0,half),text.slice(half)] : [text];
    const height = min(tall ? h*.314 : h*.55, w*(tall ? .58 : .4));
    g.font = '900 200px "Helvetica Neue", Arial, sans-serif';
    rows.forEach((letters, i)=>{
      const value = letters.join('');
      const b = g.measureText(value);
      g.save();
      g.translate(w*.5,h*.5+(i-(rows.length-1)/2)*height*1.09);
      g.scale(w*.915/max(1,b.actualBoundingBoxLeft+b.actualBoundingBoxRight),
        height/max(1,b.actualBoundingBoxAscent+b.actualBoundingBoxDescent));
      g.fillText(value,(b.actualBoundingBoxLeft-b.actualBoundingBoxRight)/2,
        (b.actualBoundingBoxAscent-b.actualBoundingBoxDescent)/2);
      g.restore();
    });
    const pixels = g.getImageData(0,0,w,h).data;
    step = max(3.5, min(w,h)/(tall?59:65),w/164);
    points = [];
    for (let py=h%step/2; py<h; py+=step) {
      for (let px=w%step/2; px<w; px+=step) {
        if (pixels[(Math.floor(py)*w+Math.floor(px))*4+3]>85) points.push([px,py]);
      }
    }
    x=w/2; y=h/2;
    draw();
  }

  function draw() {
    ctx.clearRect(0,0,w,h);
    ctx.fillStyle = ctx.strokeStyle = color;
    ctx.lineWidth = step*.37;
    ctx.lineCap = 'round';
    const size = min(w,h), speed = clock*2.75;
    const wave = lift===undefined ? -1 : (time-lift)*size*1.38;
    ctx.beginPath();
    for (const [px,py] of points) {
      const dx=px-x, dy=py-y;
      const d=hypot(dx,dy);
      const falloff=exp(-3.2*d/size);
      const twist=grip*falloff*(4.6+sin(clock*3+py/size*12));
      const echo=wave<0?0:exp(-((d-wave)**2)/(size*size*.009))*size*.127;
      const radius=1+grip*falloff*1.3+echo/max(1,d);
      const phase=px/w*11+py/h*3+speed;
      const ripple=sin(phase)*cos(py/h*6-speed*.64);
      const bounce=reduce.matches?0:sin(sweep*Math.PI)*cos(phase)*3.4;
      const u=x+(dx*cos(twist)-dy*sin(twist))*radius+step*(ripple*.59+bounce);
      const v=y+(dy*cos(twist)+dx*sin(twist))*radius+step*(sin(px/w*9-speed)*1.45-bounce);
      if (lines) {
        const a=phase*.64+twist*3;
        const sx=cos(a)*step*.48, sy=sin(a)*step*.48;
        ctx.moveTo(u-sx,v-sy); ctx.lineTo(u+sx,v+sy);
      } else {
        const r=step*(.38+.103*ripple);
        ctx.moveTo(u+r,v); ctx.arc(u,v,r,0,tau);
      }
    }
    if (lines) ctx.stroke();
    else ctx.fill();
    if (pointer!=null) {
      ctx.beginPath();
      ctx.strokeStyle = marks;
      ctx.lineWidth = 2;
      ctx.arc(x,y,step*(2.2+grip*1.6),0,tau);
      ctx.stroke();
    }
  }
  function request() {
    if (!handle && active) handle=requestAnimationFrame(frame);
  }
  function frame(now) {
    handle=null;
    const dt = min(.05,(now-(last??now))/1000);
    last=now;
    if (running) clock+=dt;
    time+=dt;
    if (lift!==undefined && time-lift>1.5) lift=undefined;
    const target = pointer==null?0:1;
    grip=reduce.matches?target:grip+(target-grip)*(1-exp(-dt*9));
    if (Math.abs(grip-target)<.001) grip=target;
    sweep=max(0,sweep-dt*2.6);
    draw();
    if (running || grip!==target || lift!==undefined || sweep>0) request();
    else last=null;
  }
  function setRunning(value) {
    running=value;
    play.textContent=running?'Ⅱ':'▶';
    play.setAttribute('aria-label',running?'Pause motion':'Play motion');
    request();
  }
  function mode(useLines) {
    lines=useLines;
    line.setAttribute('aria-pressed',String(lines));
    dot.setAttribute('aria-pressed',String(!lines));
    sweep=reduce.matches?0:1;
    request();
  }
  function start(id,px,py) {
    x=px; y=py;
    pointer=id;
    lift=undefined;
    press.hidden=false;
    request();
  }
  function end(id) {
    if (id!==pointer) return;
    pointer=null;
    if (!reduce.matches) lift=time;
    press.hidden=true;
    request();
  }
  canvas.addEventListener('pointerdown',e=>{
    if (e.button || pointer!=null) return;
    canvas.setPointerCapture(e.pointerId);
    start(e.pointerId,e.clientX,e.clientY);
  });
  canvas.addEventListener('pointermove',e=>{
    if (e.pointerId===pointer) { x=e.clientX; y=e.clientY; request(); }
  });
  canvas.addEventListener('lostpointercapture',e=>end(e.pointerId));
  canvas.addEventListener('keydown',e=>{
    if (e.code!=='Space') return;
    e.preventDefault();
    if (!e.repeat && pointer==null) start('key',w/2,h/2);
  });
  canvas.addEventListener('keyup',e=>{ if (e.code==='Space') end('key'); });
  canvas.addEventListener('blur',()=>end('key'));
  dot.addEventListener('click',()=>mode(false));
  line.addEventListener('click',()=>mode(true));
  play.addEventListener('click',()=>setRunning(!running));
  reduce.addEventListener('change',()=>setRunning(!reduce.matches));
  window.addEventListener('resize',grid);
  new MutationObserver(grid).observe(word,{childList:true,characterData:true,subtree:true});
  new MutationObserver(grid).observe(document.body,{attributes:true,attributeFilter:['style']});
  new IntersectionObserver(([entry])=>{
    active=entry.isIntersecting;
    last=null;
    if (active) request();
  }).observe(canvas);
  grid();
  setRunning(running);
})();
