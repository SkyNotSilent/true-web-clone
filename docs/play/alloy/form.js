// Original study for the public demo. Build the surface locally so the page
// needs no model download, environment map or external rendering library.
(() => {
  const canvas = document.querySelector('#model');
  const title = document.querySelector('#title');
  const play = document.querySelector('#play');
  const number = document.querySelector('#number');
  const reduce = matchMedia('(prefers-reduced-motion: reduce)');
  const tau = 2 * Math.PI;
  const { sin, cos, sqrt, min, max, hypot } = Math;
  const cross = ([x, y, z], [a, b, c]) => [y*c-z*b, z*a-x*c, x*b-y*a];
  const diff = (a, b) => a.map((x, i) => x - b[i]);
  const norm = v => { const l = hypot(...v); return v.map(x => x/l); };
  const rows = 240, columns = 48;

  // Carry a local frame along each closed curve. A rotating oval cross section
  // makes the ridges sweep around the form as it turns.
  function mesh(shape) {
    function center(t) {
      if (shape === 1) {
        const r = 2.05 + .65*cos(4*t);
        return [r*cos(t), r*sin(t), 1.27*sin(4*t)];
      }
      if (shape === 2) return [2.47*cos(t), 1.59*sin(2*t), 1.18*sin(t)];
      return [sin(t)+2*sin(2*t), cos(t)-2*cos(2*t), -1.07*sin(3*t)];
    }
    const rings = [];
    for (let i = 0; i < rows; i++) {
      const t = tau*i/rows;
      const o = center(t);
      const tangent = norm(diff(center(t+.001), center(t-.001)));
      const u = norm(cross(tangent, [0,0,1]));
      const v = cross(tangent, u);
      const twist = t*(shape===0 ? 3 : 2) + .3;
      const width = [.79,.66,.94][shape];
      const ring = [];
      for (let j = 0; j < columns; j++) {
        const a = j*tau/columns;
        const s = width*cos(a), h = width*.77*sin(a);
        const x = s*cos(twist)-h*sin(twist), y = h*cos(twist)+s*sin(twist);
        ring.push(o.map((p, k) => p+x*u[k]+y*v[k]));
      }
      rings.push(ring);
    }
    const vertices = new Float32Array((rows+1)*(columns+1)*10);
    const cells = new Uint16Array(rows*columns*6);
    let offset = 0, face = 0;
    for (let i = 0; i <= rows; i++) {
      for (let j = 0; j <= columns; j++) {
        const row = rings[i%rows], p = row[j%columns];
        const along = norm(diff(rings[(i+1)%rows][j%columns], rings[(i+rows-1)%rows][j%columns]));
        const side = norm(diff(row[(j+1)%columns], row[(j+columns-1)%columns]));
        const n = norm(cross(side, along));
        vertices.set([...p, ...n, ...along, i/rows], offset);
        offset += 10;
        if (i === rows || j === columns) continue;
        const a = i*(columns+1)+j, b = a+columns+1;
        cells.set([a,a+1,b, b,a+1,b+1], face);
        face += 6;
      }
    }
    return {vertices, cells};
  }

  function metal(gl) {
    const program = gl.createProgram();
    function compile(type, code) {
      const shader = gl.createShader(type);
      gl.shaderSource(shader, code);
      gl.compileShader(shader);
      if (!gl.getShaderParameter(shader, gl.COMPILE_STATUS)) throw Error(gl.getShaderInfoLog(shader));
      gl.attachShader(program, shader);
      gl.deleteShader(shader);
    }
    compile(gl.VERTEX_SHADER, `#version 300 es
      in vec3 pos, normal, tangent;
      in float arc;
      uniform vec3 angles;
      uniform vec3 scale;
      out vec3 p, n, t;
      out float u;
      vec3 tilt(vec3 v) {
        vec3 c=cos(angles), s=sin(angles);
        v.yz=mat2(c.x,s.x,-s.x,c.x)*v.yz;
        v.xz=mat2(c.y,s.y,-s.y,c.y)*v.xz;
        v.xy=mat2(c.z,s.z,-s.z,c.z)*v.xy;
        return v;
      }
      void main() {
        p=tilt(pos);
        t=tilt(tangent);
        n=tilt(normal);
        u=arc;
        float w=1.0-p.z*.042;
        gl_Position=vec4(p.xy*scale.xy+vec2(0.,scale.z*w),-p.z*.105,w);
      }`);
    compile(gl.FRAGMENT_SHADER, `#version 300 es
      precision highp float;
      in vec3 p,n,t;
      in float u;
      uniform vec3 tint;
      out vec4 pixel;
      float panel(float x, float w, float blur) {
        return 1.-smoothstep(w,w+blur,abs(x));
      }
      void main() {
        // Analytic studio lights in a reflected direction. Fade the grooves
        // below a pixel instead of letting the ridges alias during a drag.
        float phase=u*188.;
        float detail=1.-smoothstep(.21,.67,fwidth(phase));
        float groove=.5+.5*cos(phase*6.2831853);
        vec3 N=normalize(n+t*(sin(phase*6.2831853)*.072*detail));
        vec3 view=normalize(vec3(0.,0.,23.81)-p);
        vec3 r=reflect(-view,N);
        float rim=pow(1.-abs(dot(view,N)),3.);
        float key=panel(r.y+.23*r.x-.67,.145,.106);
        float strip=panel(r.x+.34*r.y+.5,.074,.04);
        float bar=panel(r.x+.36*r.y-.57,.018,.07);
        float floorLight=panel(r.y+.84,.035,.16);
        float shelf=panel(r.z+.2*r.y-.48,.052,.15);
        float bounce=.12+.88*smoothstep(-.7,.45,r.z-.25*r.x);
        float shadow=.13+.87*smoothstep(-3.4,1.,p.z+.35*p.y);
        vec3 ink=vec3(.013,.009,.011);
        vec3 color=ink+tint*(.19+1.1*bounce)*smoothstep(-.53,.28,r.y+.42*r.z);
        color += tint*.5*pow(.5+.5*r.z,3.);
        color *= 1.-.98*panel(r.y-r.z*.23+.04,.11,.18);
        color += (vec3(.9,.91,1.)*.86+tint*.32)*(key+.85*strip)*bounce;
        color += mix(tint,vec3(1.),.42)*(bar*.8+.86*floorLight+.21*shelf);
        color += rim*vec3(.63,.61,.7);
        color *= shadow*(1.-.37*pow(groove,6.)*detail);
        pixel=vec4(pow(max(color,vec3(0.)),vec3(.64)),1.);
      }`);
    gl.linkProgram(program);
    if (!gl.getProgramParameter(program, gl.LINK_STATUS)) throw Error(gl.getProgramInfoLog(program));
    gl.useProgram(program);
    const uniforms = ['angles','scale','tint'].map(s => gl.getUniformLocation(program,s));
    gl.enable(gl.DEPTH_TEST);
    gl.bindBuffer(gl.ARRAY_BUFFER, gl.createBuffer());
    gl.bindBuffer(gl.ELEMENT_ARRAY_BUFFER,gl.createBuffer());
    let offset = 0;
    for (const [name, size] of [['pos',3],['normal',3],['tangent',3],['arc',1]]) {
      const id = gl.getAttribLocation(program,name);
      gl.vertexAttribPointer(id,size,gl.FLOAT,false,40,offset);
      gl.enableVertexAttribArray(id);
      offset += size*4;
    }
    let last;
    return (model,angles,scale,tint) => {
      if (last !== model) {
        gl.bufferData(gl.ARRAY_BUFFER,model.vertices,gl.STATIC_DRAW);
        gl.bufferData(gl.ELEMENT_ARRAY_BUFFER,model.cells,gl.STATIC_DRAW);
        last = model;
      }
      gl.viewport(0,0,canvas.width,canvas.height);
      gl.clear(gl.COLOR_BUFFER_BIT|gl.DEPTH_BUFFER_BIT);
      gl.uniform3fv(uniforms[0],angles);
      gl.uniform3fv(uniforms[1],scale);
      gl.uniform3fv(uniforms[2],tint);
      gl.drawElements(gl.TRIANGLES,model.cells.length,gl.UNSIGNED_SHORT,0);
    };
  }

  // A visibly different, still manipulable wire model for devices without GL.
  function wire(ctx) {
    canvas.dataset.renderer = 'wireframe';
    return ({vertices},angles,scale,tint) => {
      const {width:w,height:h} = canvas;
      const [a,b,c] = angles;
      ctx.clearRect(0,0,w,h);
      ctx.strokeStyle = 'rgb(' + tint.map(x=>Math.round(x*255)).join(',') + ')';
      ctx.lineWidth = max(1,w*.001);
      ctx.beginPath();
      for (let i=0; i<rows; i+=2) {
        for (let j=0;j<=columns;j+=2) {
          const index=(i*(columns+1)+j)*10;
          let x=vertices[index],y=vertices[index+1],z=vertices[index+2];
          [y,z]=[y*cos(a)-z*sin(a),y*sin(a)+z*cos(a)];
          [x,z]=[x*cos(b)-z*sin(b),x*sin(b)+z*cos(b)];
          const r=1-z*.042;
          const px=w*(1+(x*cos(c)-y*sin(c))*scale[0]/r)/2;
          const py=h*(1-(y*cos(c)+x*sin(c))*scale[1]/r-scale[2])/2;
          if (!j) ctx.moveTo(px,py);
          else ctx.lineTo(px,py);
        }
      }
      ctx.stroke();
    };
  }

  const gl = canvas.getContext('webgl2', {antialias:true,alpha:true});
  let render = gl ? metal(gl) : wire(canvas.getContext('2d'));
  if (gl) canvas.dataset.renderer='webgl2';
  let shape = 0, tint, scale;
  let model = mesh(shape);
  let angle = [-.26,.32,.18], velocity = [0,0];
  let holding = null, previous, frame, changeStart;
  let running = !reduce.matches, active = true;
  function resize() {
    title.style.transform = '';
    const fit = min(1.25,innerWidth*.92/title.getBoundingClientRect().width);
    title.style.transform = 'scale('+fit+','+min(1,fit*1.45)+')';
    const color = getComputedStyle(document.body).getPropertyValue('--metal').trim();
    tint = [1,3,5].map(i=>(parseInt(color.slice(i,i+2),16)/255)**1.8);
    const ratio = min(devicePixelRatio,2,2200/max(innerWidth,innerHeight));
    if (canvas.width !== Math.round(innerWidth*ratio)) canvas.width = Math.round(innerWidth*ratio);
    if (canvas.height !== Math.round(innerHeight*ratio)) canvas.height = Math.round(innerHeight*ratio);
    const portrait = innerWidth/innerHeight < .92;
    const radius = portrait ? min(innerWidth*.457,innerHeight*.295) : min(innerWidth*.32,innerHeight*.382);
    scale = [radius/innerWidth/1.79,radius/innerHeight/1.79,portrait?-.13:.022];
    draw();
  }
  function draw(k=1,extra=0) {
    render(model,[angle[0],angle[1]+extra,angle[2]], [scale[0]*k,scale[1]*k,scale[2]],tint);
  }
  function request() {
    if (!frame && active) frame=requestAnimationFrame(animate);
  }
  function animate(now) {
    frame = null;
    const dt = min(.05, (now-(previous??now))/1000);
    previous = now;
    if (!holding) {
      if (running) { angle[1] += dt*.41; angle[2] -= dt*.086; }
      for (let i=0;i<2;i++) {
        angle[i] += velocity[i]*dt;
        velocity[i] *= Math.exp(-4.6*dt);
      }
    }
    const r = changeStart ? min(1,max(0,(now-changeStart)/480)) : 1;
    draw(1-.28*(1-r)**3, (1-r)**3*1.3);
    if ((running && !holding) || hypot(...velocity)>.008 || r<1) request();
  }
  function setRunning(enabled) {
    running = enabled;
    play.setAttribute('aria-label',running?'Pause rotation':'Play rotation');
    velocity=[0,0];
    previous=null;
    request();
  }
  function change(step) {
    shape=(shape+step+3)%3;
    model=mesh(shape);
    number.textContent='0'+(shape+1);
    canvas.dataset.form = String(shape+1);
    changeStart=reduce.matches?null:performance.now();
    request();
  }
  canvas.addEventListener('pointerdown', e=>{
    if (e.button || holding) return;
    holding=e;
    velocity=[0,0];
    canvas.setPointerCapture(e.pointerId);
  });
  canvas.addEventListener('pointermove', e=>{
    if (!holding || holding.pointerId !== e.pointerId) return;
    const speed=5/min(innerWidth,innerHeight);
    const delta=[(e.clientY-holding.clientY)*speed,(e.clientX-holding.clientX)*speed];
    const dt=max(12,e.timeStamp-holding.timeStamp)/1000;
    for (let i=0;i<2;i++) {
      angle[i]+=delta[i];
      if (!reduce.matches) velocity[i]=min(6,max(-6,delta[i]/dt));
    }
    holding=e;
    request();
  });
  canvas.addEventListener('lostpointercapture',()=>{
    holding=null;
    if (!running) velocity=[0,0];
    previous=null;
    request();
  });
  canvas.addEventListener('keydown',e=>{
    const turn = {ArrowRight:[0,.35],ArrowLeft:[0,-.35],ArrowUp:[-.35,0],ArrowDown:[.35,0]}[e.key];
    if (turn) {
      e.preventDefault();
      angle[0]+=turn[0]; angle[1]+=turn[1]; request();
    }
  });
  play.addEventListener('click',()=>setRunning(!running));
  document.querySelector('#previous').addEventListener('click',()=>change(-1));
  document.querySelector('#next').addEventListener('click',()=>change(1));
  window.addEventListener('resize',resize);
  new MutationObserver(resize).observe(title,{childList:true,characterData:true,subtree:true});
  new MutationObserver(resize).observe(document.body,{attributes:true,attributeFilter:['style']});
  new IntersectionObserver(([entry])=>{
    active=entry.isIntersecting;
    previous=null;
    if (active) request();
  }).observe(canvas);
  canvas.addEventListener('webglcontextlost',e=>e.preventDefault());
  canvas.addEventListener('webglcontextrestored',()=>{render=metal(gl); resize(); request();});
  reduce.addEventListener('change',()=>setRunning(!reduce.matches));
  resize();
  setRunning(running);
})();
