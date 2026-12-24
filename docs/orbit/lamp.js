// An original lathed lamp. The shade, diffuser, stem and plinth share one
// coordinate system. Only user input, lighting transitions and resize draw frames.
function makeOrbitLamp(canvas) {
  const gl = canvas.getContext('webgl', { alpha: false, antialias: true, preserveDrawingBuffer: true });
  if (!gl) return null;
  const vertex = `
    attribute vec3 position, normal;
    attribute float surface;
    uniform vec2 lens, turn;
    varying vec3 point, N;
    varying float finish;
    vec3 rotate(vec3 p) {
      return vec3(dot(p.xz,turn), p.y, dot(p.zx,turn*vec2(1.,-1.)));
    }
    void main(){
      finish = surface;
      point = rotate(position);
      N = rotate(normal);
      vec3 p = point - vec3(0.,1.26,0.);
      p.yz = mat2(.9864,.1644,-.1644,.9864)*p.yz;
      float w = 8.-p.z;
      gl_Position = vec4(p.xy*lens, w*.72-2.7, w);
      if(finish<.5) gl_Position = vec4(position.xy,.99,1.);
    }`;
  const fragment = `
    precision highp float;
    uniform vec2 viewport, turn, lens;
    uniform float night, light;
    varying float finish;
    varying vec3 point, N;
    const vec3 warm = vec3(1.,.57,.19);
    float sq(float f){return f*f;}
    float bloom(vec2 p){return exp(-dot(p,p));}
    float grain(vec2 p) {
      vec3 p3 = fract(p.xyx*vec3(.1231,.1137,.0819));
      p3 += dot(p3,p3.yzx+23.33);
      return fract((p3.x+p3.y)*p3.z)-.5;
    }
    // Broad softboxes, a narrow white strip and a dark floor reflected
    // in the enamel and brushed metal. Values are in linear light.
    vec3 studio(vec3 r){
      vec3 sky=mix(vec3(.07,.053,.044),vec3(.69,.72,.78),smoothstep(-.17,.28,r.y));
      float card = smoothstep(.965,.983,dot(normalize(r.xz),normalize(vec2(-.52,.78))));
      sky += vec3(1.45,1.37,1.27)*card*smoothstep(-.20,.42,r.y);
      sky += vec3(1.28,1.26,1.22)*smoothstep(.965,.981,dot(r,normalize(vec3(.32,.65,-.72))));
      sky += vec3(.84,.85,1.)*smoothstep(.88,.98,r.x);
      return sky*mix(vec3(1.),vec3(.073,.098,.13),night);
    }
    vec3 shade() {
      vec2 uv = gl_FragCoord.xy/viewport;
      vec2 plane = (uv-.5)*16./lens;
      vec2 aim = vec2(.98*turn.x+.75*turn.y,-.98*turn.y+.75*turn.x);
      vec2 pool = point.xz-aim;
      float sun = 1.-night;
      if(finish < .5) {
        float wash = .52+.55*uv.y-.27*uv.x+.3*bloom((uv-vec2(.28,.76))*2.3);
        vec3 wall=mix(vec3(.84,.77,.66)*wash,vec3(.026,.032,.049)*wash,night);
        vec2 q=(plane-vec2(aim.x*.87,-.36))*vec2(.72,.9);
        float spot=bloom(q)+.22*bloom(q*.55);
        wall += warm*light*spot*(.35+(1.-smoothstep(-.88,.85,aim.y))*.8);
        return wall;
      }
      vec3 n=normalize(N);
      vec3 v=normalize(vec3(0.,2.575,7.892)-point);
      vec3 r=reflect(-v,n);
      vec3 k=normalize(vec3(-.66,1.,.73));
      float rim=pow(1.-clamp(dot(n,v),0.,1.),4.);
      float facing=max(0.,dot(n,k));
      float gloss=pow(max(0.,dot(r,k)),54.);
      vec3 env=studio(r);
      vec3 l=normalize(vec3(aim.x*.18,1.87,aim.y*.18)-point);
      float spill=bloom(pool*.92)+.28*bloom(pool*.52);
      float shine=light*max(0.,dot(n,l))*spill*1.3;
      vec3 key=vec3(.32,.31,.29)+vec3(.68,.65,.59)*facing;
      key*=mix(vec3(1.),vec3(.058,.075,.11),night);
      if(finish < 1.5){
        // The weighted foot meets the plinth at y=0.
        float height=smoothstep(-.54,0.,point.y);
        float contact=smoothstep(.55,.80,length(point.xz));
        float ambient=1.-.4*bloom((point.xz-vec2(.23,-.12))*.92);
        vec3 stone=key*vec3(.87,.81,.70)*(.55+.45*height);
        stone+=warm*shine;
        return stone*mix(.13,ambient,contact);
      }
      if(finish < 2.5){
        // Glazed orange lacquer.
        vec3 tint=vec3(.95,.092,.012)*(.95+.08*n.y);
        vec3 orange=tint*(key+shine*warm*.94)+env*(.035+.22*rim);
        orange += vec3(1.,.77,.58)*gloss*(.66*sun+.025);
        orange += vec3(.74,.099,.017)*light*(.075+.30*pow(1.-abs(n.y),6.));
        return orange;
      }
      if(finish < 3.5){
        // Satin nickel. Thin horizontal variations suggest the brushed finish.
        float brushed=.93+.07*grain(vec2(point.y*781.,.7));
        return (.87*env+key*.14+warm*light*(.13+.42*max(0.,dot(r,l))))*brushed;
      }
      if(finish < 4.5){
        // Opal glass diffuser.
        return mix(key*vec3(.98,.92,.75)+env*.12, vec3(1.6,1.21,.78)+warm*rim,light);
      }
      if(finish < 5.5) return (key*.019+env*.034)+shine*vec3(.04,.02,.01);
      return key*.79+warm*light*(.68+.4*n.y);
    }
    void main(){
      vec3 rgb=pow(max(vec3(0.),shade()),vec3(.454545));
      gl_FragColor=vec4(rgb+grain(gl_FragCoord.xy)*.009,1.);
    }`;
  const program = gl.createProgram();
  for (const [kind, source] of [[gl.VERTEX_SHADER, vertex], [gl.FRAGMENT_SHADER, fragment]]) {
    const shader = gl.createShader(kind);
    gl.shaderSource(shader, source);
    gl.compileShader(shader);
    if (!gl.getShaderParameter(shader, gl.COMPILE_STATUS)) return null;
    gl.attachShader(program, shader);
    gl.deleteShader(shader);
  }
  gl.linkProgram(program);
  if (!gl.getProgramParameter(program, gl.LINK_STATUS)) return null;
  gl.useProgram(program);
  gl.enable(gl.DEPTH_TEST);

  const vertices = [], indices = [];
  const { cos, sin, PI, hypot } = Math;
  function add(position, normal, surface) { vertices.push(...position, ...normal, surface); }
  for (const [x,y] of [[-1,-1],[3,-1],[-1,3]]) add([x,y,0], [0,0,1], 0);
  indices.push(0,1,2);

  // A profile runs from the underside out toward the rim, then up to the crown.
  function lathe(surface, profile, center = [0,0,0], tilt = 0, bank = 0, count = 120) {
    function orient(x,y,z) {
      const a = y*cos(tilt)-z*sin(tilt), b = y*sin(tilt)+z*cos(tilt);
      return [x*cos(bank)-a*sin(bank), x*sin(bank)+a*cos(bank), b];
    }
    profile.forEach(([radius, height, shift = 0], i) => {
      const prev = profile[Math.max(0,i-1)], next = profile[Math.min(i+1,profile.length-1)];
      const dr = next[0]-prev[0], dy = next[1]-prev[1];
      for (let j = 0; j <= count; j++) {
        const t = j*PI*2/count;
        const pos = orient(radius*cos(t)+shift, height, radius*sin(t));
        const normal = orient(dy*cos(t), -dr-((next[2]||0)-(prev[2]||0))*cos(t), dy*sin(t));
        const point = vertices.length/7;
        add(pos.map((v,k) => v+center[k]), normal.map(v => v/hypot(...normal)), surface);
        if (i && j) {
          const p = point-count-1;
          indices.push(p-1,p,point, p-1,point,point-1);
        }
      }
    });
  }

  // Stone display, rubber foot, lacquer base, switch and stem ferrule.
  lathe(1, [[2.54,-.69],[2.54,-.025],[2.536,-.008],[2.525,0],[2.50,0],[0,0]]);
  lathe(5, [[.595,0],[.607,.015],[.608,.067],[.59,.075]]);
  lathe(2, [[.48,.034],[.626,.034],[.65,.046],[.665,.067],[.665,.119],[.64,.154],[.57,.18],[.42,.20],[.15,.207],[0,.207]]);
  lathe(3, [[.061,0],[.064,.052],[.06,.061],[0,.062]], [.23,.189,.31],0,0,44);
  lathe(5, [[.036,0],[.036,.02],[0,.023]], [.23,.246,.31],0,0,44);
  lathe(5, [[.116,.204],[.114,.264],[.106,.28],[0,.28]]);
  lathe(3, [[.086,.25],[.086,.319],[.079,.333],[0,.333]]);
  const stem = [];
  for(let i=0;i<=60;i++){
    const t=i/60;
    stem.push([.061,.31+1.74*t,-.37*sin(t*t*PI)*sin(t*PI*.88)]);
  }
  lathe(3,stem,[0,0,0],0,0,60);
  lathe(3,[[0,-.086],[.079,-.086],[.112,-.055],[.128,-.011],[.123,.043],[.094,.09],[0,.096]],[-.268,1.705,0],0,-.49,48);

  // The inner lip, diffuser and enamel share a single tilted axis.
  const head = [[.10,1.92,.01],-.48,.36];
  lathe(6, [[.73,.14],[.81,.033],[.927,-.008],[1.006,-.012],[1.025,.009]], ...head);
  lathe(4, [[0,-.066],[.27,-.06],[.56,-.036],[.75,.005],[.79,.047],[.796,.138]], ...head);
  lathe(3, [[.786,.051],[.797,.027],[.807,.029],[.82,.05]], ...head);
  const dome = [[.988,-.013],[1.015,-.013],[1.034,-.003],[1.038,.013]];
  for (let i=0; i<=35; i++) {
    const t=i/35*PI*.5;
    dome.push([1.038*cos(t), .025+.833*sin(t)]);
  }
  lathe(2,dome,...head);
  gl.bindBuffer(gl.ARRAY_BUFFER,gl.createBuffer());
  gl.bufferData(gl.ARRAY_BUFFER,new Float32Array(vertices),gl.STATIC_DRAW);
  gl.bindBuffer(gl.ELEMENT_ARRAY_BUFFER,gl.createBuffer());
  gl.bufferData(gl.ELEMENT_ARRAY_BUFFER,new Uint16Array(indices),gl.STATIC_DRAW);
  for(const [attr,size,offset] of [['position',3,0],['normal',3,3],['surface',1,6]]){
    const index=gl.getAttribLocation(program,attr);
    gl.enableVertexAttribArray(index);
    gl.vertexAttribPointer(index,size,gl.FLOAT,false,28,offset*4);
  }
  const uniform = name => gl.getUniformLocation(program,name);
  const lens=uniform('lens'), turn=uniform('turn'), viewport=uniform('viewport');
  const night=uniform('night'),light=uniform('light');
  return (angle, darkness, power) => {
    const scale=Math.min(2,devicePixelRatio,1720/Math.max(canvas.clientWidth,canvas.clientHeight));
    const w=Math.max(1,Math.round(canvas.clientWidth*scale)),h=Math.max(1,Math.round(canvas.clientHeight*scale));
    if(canvas.width!==w||canvas.height!==h){
      canvas.width=w;
      canvas.height=h;
    }
    gl.viewport(0,0,w,h);
    const span=Math.min(4.14*h,5.66*w);
    gl.uniform2f(viewport,w,h);
    gl.uniform2f(lens,span/w,span/h);
    gl.uniform2f(turn,cos(angle),sin(angle));
    gl.uniform1f(night,darkness);
    gl.uniform1f(light,power);
    gl.clear(gl.COLOR_BUFFER_BIT|gl.DEPTH_BUFFER_BIT);
    gl.drawElements(gl.TRIANGLES,indices.length,gl.UNSIGNED_SHORT,0);
  };
}
