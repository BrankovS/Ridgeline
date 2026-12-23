"use strict";

// Project the elevation mesh in metres. Rows are drawn from far to near.
// A fixed north-up camera avoids abrupt turns on switchbacks.
function startFlight(panel,pack) {
  const points=reviewMapPoints(shownRoute());
  const first=points[0],last=points.at(-1);
  if(points.length<2 || !points.some(p=>insidePack(pack,p))) {
    panel.innerHTML="<p>Open a recorded route and select a resort covering it. The 3D view uses that resort’s saved elevations.</p>";
    return;
  }
  panel.innerHTML='<div class="fly-scene"><canvas aria-label="Perspective terrain with recorded ski route"></canvas>'+
    '<span class="fly-title">'+toolText(pack.name)+'</span><span class="fly-note"></span></div>'+
    '<div class="fly-data"></div><input aria-label="3D replay position" type="range" min="0" max="'+(last.t-first.t)+'" step="any">'+
    '<div class="fly-controls"><button class="primary"></button><select aria-label="Playback speed">'+
    [10,30,60,120,300].map(rate=>'<option value="'+rate+'" '+(rate===replay.rate?"selected":"")+'>'+rate+'×</option>').join("")+
    '</select><button class="secondary">Overview</button></div><p>North up · Terrain by Mapzen. Heights are exaggerated for visibility. The route is drawn over the terrain.</p>';
  const canvas=panel.querySelector("canvas"),ctx=canvas.getContext("2d");
  const [play,view]=panel.querySelectorAll("button"),slider=panel.querySelector("input"),rate=panel.querySelector("select");
  const note=panel.querySelector(".fly-note"),dataLabel=panel.querySelector(".fly-data");
  const projection=Terrain.projection(pack,[]), m=projection.meters;
  const dx=pack.width*m/140,dy=pack.height*m/140;
  const route=points.map(p=>{
    if(!insidePack(pack,p)) return null;
    const [x,y]=projection.locate(p);
    return [x*m,y*m,ground(pack,x,y),p.mode==="lift"];
  });
  const min=Math.min(...pack.dem),max=Math.max(...pack.dem);
  const relief=Math.max(1,max-min), shades=[];
  for(let j=0;j<140;j++) for(let i=0;i<140;i++) {
    const k=j*141+i,h=pack.dem[k],slope=(pack.dem[k+1]-h)/dx+(pack.dem[k+141]-h)/dy;
    const snow=Math.min(1,Math.max(0,((h-min)/relief-.21)*1.6));
    const light=Math.max(-36,Math.min(25,slope*30));
    shades.push('hsl('+(178+30*snow)+', '+(22+20*snow)+'%, '+Math.max(19,Math.min(96,36+snow*48+light))+'%)');
  }
  const renderSurface=terrainRenderer(pack,dx,dy,min,relief);
  let overview=false, lastDraw=0;
  let focus=[70*dx,70*dy,(max+min)/2];
  const format=p=>RouteReview.clock(replay.time)+"   ·   "+measured(p.speed,"speed")+"   ·   "+measured(p.alt,"height");
  function paint(point,force=false) {
    if(!panel.isConnected) return;
    play.textContent=replay.playing && replay.time<last.t?"Pause":"Play";
    slider.value=replay.time-first.t;
    const now=performance.now();
    if(!force && replay.playing && replay.time<last.t && now-lastDraw<40) return;
    lastDraw=now;
    const w=canvas.width,h=canvas.height;
    if (!w || !h || !canvas.clientWidth) return;
    const onMap=insidePack(pack,point);
    let cursor;
    if(onMap) {
      const [x,y]=projection.locate(point);
      cursor=[x*m,y*m,ground(pack,x,y)];
      focus=cursor;
    }
    note.textContent=point.gap?"Recording gap":onMap?"":"Outside this resort";
    dataLabel.textContent=format(point);
    const [cx,cy,cz]=overview?[70*dx,70*dy,(max+min)/2]:focus;
    const span=overview?Math.max(dx*172,dy*150*w/h):Math.min(2600,dx*75);
    const focal=Math.max(h,w)*1.4, range=span*focal/w;
    const zfactor=1.28;
    function project(x,y,z) {
      const offset=(z-cz)*zfactor;
      const scale=focal/Math.max(range*.2,range-(y-cy)*.66-offset*.75);
      return [w/2+(x-cx)*scale,h*.52+((y-cy)*.75-offset*.66)*scale];
    }
    const sky=ctx.createLinearGradient(0,0,0,h);
    sky.addColorStop(0,"#457ea6");sky.addColorStop(.37,"#c6ebfc");sky.addColorStop(1,"#51758b");
    ctx.fillStyle=sky;ctx.fillRect(0,0,w,h);
    if (!renderSurface?.(ctx,w,h,focal,range,cx,cy,cz)) {
      let prev=[];
      const step=overview?2:1;
      const left=Math.max(0,Math.floor((cx-span*1.1)/dx)), right=Math.min(140,Math.ceil((cx+span*1.1)/dx));
      for(let j=0;j<=140;j+=step) {
        const row=[];
        for(let i=left;i<=right;i+=step) {
          const d=row[i]=project(i*dx,j*dy,pack.dem[j*141+i]);
          if(!j||i===left) continue;
          const a=prev[i-step],b=prev[i],c=row[i-step];
          if(Math.max(a[1],b[1],c[1],d[1])<0||Math.min(a[1],b[1],c[1],d[1])>h||b[0]<0&&d[0]<0||a[0]>w&&c[0]>w) continue;
          ctx.beginPath();ctx.moveTo(...a);ctx.lineTo(...b);ctx.lineTo(...d);ctx.lineTo(...c);ctx.closePath();
          ctx.strokeStyle=ctx.fillStyle=shades[(j-step)*140+i-step];
          ctx.lineWidth=1;ctx.stroke();ctx.fill();
        }
        prev=row;
      }
    }
    ctx.lineJoin=ctx.lineCap="round";
    const scale=canvas.width/canvas.clientWidth;
    for(const lift of [true,false]) {
      ctx.beginPath();
      let previous=null;
      for(const q of route) {
        if(!q){previous=null;continue;}
        const here=project(q[0],q[1],q[2]);
        if(previous && q[3]===lift) ctx.lineTo(...here);
        else ctx.moveTo(...here);
        previous=here;
      }
      ctx.strokeStyle="#102d4dbb";ctx.lineWidth=5*scale;ctx.stroke();
      ctx.strokeStyle=lift?"#ffd16a":"#ff435f";ctx.lineWidth=3*scale;ctx.stroke();
    }
    if(cursor) {
      const [x,y]=project(...cursor);
      ctx.beginPath();ctx.arc(x,y,7*scale,0,Math.PI*2);
      ctx.fillStyle="#086ffc";ctx.fill();ctx.strokeStyle="white";ctx.lineWidth=3*scale;ctx.stroke();
    }
  }
  const redraw=()=>paint(RouteReview.at(replay.route.points,replay.time),true);
  paint.dispose=()=>{
    renderSurface?.dispose();
    canvas.width=canvas.height=0;
  };
  flightView=paint;
  flightResize=new ResizeObserver(()=>{
    const ratio=Math.min(devicePixelRatio,2,Math.sqrt(1500000/Math.max(1,canvas.clientWidth*canvas.clientHeight)));
    canvas.width=Math.round(canvas.clientWidth*ratio);canvas.height=Math.round(canvas.clientHeight*ratio);
    redraw();
  });
  flightResize.observe(canvas);
  play.onclick=()=>{togglePlayback();redraw();};
  slider.oninput=()=>seekReplay(first.t+slider.valueAsNumber);
  rate.onchange=()=>{replay.rate=+rate.value;const field=screen.querySelector("#replay-rate");if(field)field.value=rate.value;};
  view.onclick=()=>{overview=!overview;view.textContent=overview?"Follow":"Overview";redraw();};
  redraw();
}

// Draw a depth-tested terrain surface with interpolated lighting when WebGL
// is available. The same perspective equations drive the Canvas route overlay.
function terrainRenderer(pack, dx, dy, low, spanZ) {
  const surface=document.createElement("canvas");
  const gl=surface.getContext("webgl",{alpha:true,antialias:true});
  if(!gl) return null;
  const program=gl.createProgram();
  function shader(type, source) {
    const s=gl.createShader(type);
    gl.shaderSource(s,source);
    gl.compileShader(s);
    gl.attachShader(program,s);
    gl.deleteShader(s);
  }
  shader(gl.VERTEX_SHADER,`
    attribute vec3 pos;
    attribute vec3 normal;
    uniform vec3 center;
    uniform vec4 lens;
    varying vec3 N;
    varying float altitude;
    varying float haze;
    void main() {
      vec3 offset=pos-center;
      offset.z*=1.28;
      float depth=lens.w-offset.y*.66-offset.z*.75;
      vec2 xy=vec2(offset.x,-offset.y*.75+offset.z*.66);
      gl_Position=vec4(xy*2.*lens.z/lens.xy-vec2(0.,.04*depth),depth-.4*lens.w,depth);
      N=normal;
      altitude=pos.z;
      haze=clamp((depth/lens.w-.95)*.7,0.,.55);
    }`);
  shader(gl.FRAGMENT_SHADER,`
    precision mediump float;
    uniform vec2 levels;
    varying vec3 N;
    varying float altitude;
    varying float haze;
    void main() {
      vec3 n=normalize(N);
      float light=dot(n,normalize(vec3(-.72,-.55,.65)));
      float level=(altitude-levels.x)/levels.y;
      float snow=smoothstep(.15,.55,level+(n.z-1.)*.6);
      vec3 forest=mix(vec3(.045,.17,.22),vec3(.37,.63,.61),light*.5+.5);
      vec3 ice=mix(vec3(.27,.48,.7),vec3(1.,.996,.975),smoothstep(-.4,.91,light));
      vec3 color=mix(forest,ice,snow);
      gl_FragColor=vec4(mix(color,vec3(.74,.87,.96),haze),1.);
    }`);
  gl.linkProgram(program);
  if(!gl.getProgramParameter(program,gl.LINK_STATUS)) return null;
  gl.useProgram(program);
  const vertices=[],indices=[];
  const h=(i,j)=>pack.dem[Math.min(140,Math.max(0,j))*141+Math.min(140,Math.max(0,i))];
  for(let j=0;j<=140;j++) for(let i=0;i<=140;i++) {
    vertices.push(i*dx,j*dy,h(i,j),(h(i-1,j)-h(i+1,j))/(2*dx),(h(i,j-1)-h(i,j+1))/(2*dy),1);
    const k=j*141+i;
    if(i<140 && j<140) indices.push(k,k+1,k+141,k+141,k+1,k+142);
  }
  gl.bindBuffer(gl.ARRAY_BUFFER,gl.createBuffer());
  gl.bufferData(gl.ARRAY_BUFFER,new Float32Array(vertices),gl.STATIC_DRAW);
  gl.bindBuffer(gl.ELEMENT_ARRAY_BUFFER,gl.createBuffer());
  gl.bufferData(gl.ELEMENT_ARRAY_BUFFER,new Uint16Array(indices),gl.STATIC_DRAW);
  for(const [name,offset] of [["pos",0],["normal",12]]) {
    const loc=gl.getAttribLocation(program,name);
    gl.enableVertexAttribArray(loc);
    gl.vertexAttribPointer(loc,3,gl.FLOAT,false,24,offset);
  }
  const lens=gl.getUniformLocation(program,"lens"),center=gl.getUniformLocation(program,"center");
  gl.uniform2f(gl.getUniformLocation(program,"levels"),low,spanZ);
  gl.enable(gl.DEPTH_TEST);
  const render=(ctx,w,height,focal,range,x,y,z)=>{
    if(gl.isContextLost() || !w || !height) return false;
    if(surface.width!==w || surface.height!==height) {
      surface.width=w;surface.height=height;
      gl.viewport(0,0,w,height);
    }
    gl.clear(gl.COLOR_BUFFER_BIT|gl.DEPTH_BUFFER_BIT);
    gl.uniform4f(lens,w,height,focal,range);
    gl.uniform3f(center,x,y,z);
    gl.drawElements(gl.TRIANGLES,indices.length,gl.UNSIGNED_SHORT,0);
    ctx.drawImage(surface,0,0);
    return true;
  };
  render.dispose=()=>gl.getExtension("WEBGL_lose_context")?.loseContext();
  return render;
}
