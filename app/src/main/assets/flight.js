"use strict";

// Project the elevation mesh in metres. Rows are drawn from far to near.
// Slowly orbit independently of GPS heading so switchbacks never whip the camera.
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
    '</select><button class="secondary">Overview</button></div><p><label><input type="checkbox" checked> Cinematic camera</label> · Mapzen terrain · © OpenStreetMap contributors. Heights are exaggerated for visibility. The route is drawn over the terrain.</p>';
  const canvas=panel.querySelector("canvas"),ctx=canvas.getContext("2d");
  const [play,view]=panel.querySelectorAll("button"),slider=panel.querySelector("input[type=range]"),rate=panel.querySelector("select");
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
  const orbit=panel.querySelector("input[type=checkbox]");
  orbit.checked=settings.animations && !matchMedia("(prefers-reduced-motion: reduce)").matches;
  const lines=flightLines(pack,m);
  const texture=new Image();
  texture.onload=()=>{
    if(!panel.isConnected || flightView!==paint) return;
    const tile=document.createElement("canvas");
    tile.width=tile.height=renderSurface?1024:140;
    const c=tile.getContext("2d");
    c.drawImage(texture,0,0,tile.width,tile.height);
    if(renderSurface) renderSurface.texture(tile);
    else {
      const rgb=c.getImageData(0,0,140,140).data;
      for(let i=0;i<shades.length;i++) shades[i]='rgb('+rgb[i*4]+','+rgb[i*4+1]+','+rgb[i*4+2]+')';
    }
    redraw();
  };
  texture.src="data:image/webp;base64,"+pack.relief;
  let overview=false, lastDraw=0;
  let focus=[70*dx,70*dy,(max+min)/2];
  const format=p=>RouteReview.clock(replay.time)+"   ·   "+measured(p.speed,"speed")+"   ·   "+measured(p.alt,"height");
  function paint(point,force=false) {
    if(!panel.isConnected) return;
    play.textContent=replay.playing && replay.time<last.t?"Pause":"Play";
    slider.value=replay.time-first.t;
    const now=performance.now();
    if(!force && replay.playing && replay.time<last.t && now-lastDraw<40) return;
    const ease=!lastDraw||force||!replay.playing||replay.time>=last.t?1:1-Math.exp((lastDraw-now)/145);
    lastDraw=now;
    const angle=orbit.checked?.67*Math.sin(2*Math.PI*(replay.time-first.t)/Math.max(1,last.t-first.t)):0;
    const cos=Math.cos(angle),sin=Math.sin(angle);
    const w=canvas.width,h=canvas.height;
    if (!w || !h || !canvas.clientWidth) return;
    const onMap=insidePack(pack,point);
    let cursor;
    if(onMap) {
      const [x,y]=projection.locate(point);
      cursor=[x*m,y*m,ground(pack,x,y)];
      focus=cursor.map((n,i)=>focus[i]+ease*(n-focus[i]));
    }
    note.textContent=point.gap?"Recording gap":onMap?"":"Outside this resort";
    dataLabel.textContent=format(point);
    const [cx,cy,cz]=overview?[70*dx,70*dy,(max+min)/2]:focus;
    const span=overview?Math.max(dx*172,dy*150*w/h):Math.min(2600,dx*75);
    const focal=Math.max(h,w)*1.4, range=span*focal/w;
    const zfactor=1.28;
    function project(x,y,z) {
      const offset=(z-cz)*zfactor;
      const rx=(x-cx)*cos-(y-cy)*sin,ry=(x-cx)*sin+(y-cy)*cos;
      const scale=focal/Math.max(range*.2,range-ry*.66-offset*.75);
      return [w/2+rx*scale,h*.52+(ry*.75-offset*.66)*scale];
    }
    const sky=ctx.createLinearGradient(0,0,0,h);
    sky.addColorStop(0,"#457ea6");sky.addColorStop(.37,"#c6ebfc");sky.addColorStop(1,"#51758b");
    ctx.fillStyle=sky;ctx.fillRect(0,0,w,h);
    if (!renderSurface?.(ctx,w,h,focal,range,cx,cy,cz,cos,sin)) {
      let prev=[];
      const step=overview?2:1;
      const left=0,right=140;
      for(let j=0;j<=140;j+=step) {
        const row=[];
        for(let i=left;i<=right;i+=step) {
          const d=row[i]=project(i*dx,j*dy,pack.dem[j*141+i]);
          if(!j||i===left) continue;
          const a=prev[i-step],b=prev[i],c=row[i-step];
          if(Math.max(a[1],b[1],c[1],d[1])<0||Math.min(a[1],b[1],c[1],d[1])>h||Math.max(a[0],b[0],c[0],d[0])<0||Math.min(a[0],b[0],c[0],d[0])>w) continue;
          ctx.beginPath();ctx.moveTo(...a);ctx.lineTo(...b);ctx.lineTo(...d);ctx.lineTo(...c);ctx.closePath();
          ctx.strokeStyle=ctx.fillStyle=shades[(j-step)*140+i-step];
          ctx.lineWidth=1;ctx.stroke();ctx.fill();
        }
        prev=row;
      }
    }
    ctx.lineJoin=ctx.lineCap="round";
    const scale=canvas.width/canvas.clientWidth;
    drawFlightLines(ctx,lines,project,scale,w,h,cx,cy,span);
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
    texture.onload=null;
    renderSurface?.dispose();
    canvas.width=canvas.height=0;
  };
  orbit.onchange=redraw;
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
    uniform vec2 rotation;
    uniform vec2 extent;
    varying vec2 uv;
    uniform vec4 lens;
    varying vec3 N;
    varying float altitude;
    varying float haze;
    void main() {
      vec3 offset=pos-center;
      uv=pos.xy/extent;
      offset.xy=mat2(rotation.x,rotation.y,-rotation.y,rotation.x)*offset.xy;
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
    uniform sampler2D relief;
    varying vec2 uv;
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
      vec4 tile=texture2D(relief,uv);
      color=mix(color,tile.rgb,.48*tile.a);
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
  gl.uniform2f(gl.getUniformLocation(program,"extent"),140*dx,140*dy);
  const rotation=gl.getUniformLocation(program,"rotation");
  gl.bindTexture(gl.TEXTURE_2D,gl.createTexture());
  gl.texParameteri(gl.TEXTURE_2D,gl.TEXTURE_MIN_FILTER,gl.LINEAR);
  for(const param of [gl.TEXTURE_WRAP_S,gl.TEXTURE_WRAP_T]) gl.texParameteri(gl.TEXTURE_2D,param,gl.CLAMP_TO_EDGE);
  gl.texImage2D(gl.TEXTURE_2D,0,gl.RGBA,1,1,0,gl.RGBA,gl.UNSIGNED_BYTE,new Uint8Array(4));
  const render=(ctx,w,height,focal,range,x,y,z,cos,sin)=>{
    if(gl.isContextLost() || !w || !height) return false;
    if(surface.width!==w || surface.height!==height) {
      surface.width=w;surface.height=height;
      gl.viewport(0,0,w,height);
    }
    gl.clear(gl.COLOR_BUFFER_BIT|gl.DEPTH_BUFFER_BIT);
    gl.uniform2f(rotation,cos,sin);
    gl.uniform4f(lens,w,height,focal,range);
    gl.uniform3f(center,x,y,z);
    gl.drawElements(gl.TRIANGLES,indices.length,gl.UNSIGNED_SHORT,0);
    ctx.drawImage(surface,0,0);
    return true;
  };
  render.texture=tile=>gl.texImage2D(gl.TEXTURE_2D,0,gl.RGBA,gl.RGBA,gl.UNSIGNED_BYTE,tile);
  render.dispose=()=>gl.getExtension("WEBGL_lose_context")?.loseContext();
  return render;
}

// Sample long lift spans on the mesh once, outside the playback loop.
function flightLines(pack,m) {
  const lines=[];
  if(!pack.skiTracks?.length) return lines;
  let budget=45000;
  for(const track of skiMapNetwork(pack).items) {
    if(track.kind==="connection") continue;
    for(const {coordinates} of track.segments) {
      const points=[];
      let left=Infinity,top=Infinity,right=-Infinity,bottom=-Infinity;
      for(let i=0;i<coordinates.length;i++) {
        const [x,y]=coordinates[i],[a,b]=coordinates[i-1]||coordinates[i];
        const steps=Math.max(1,Math.min(50,Math.ceil(m*Math.hypot(x-a,y-b)/60)));
        for(let k=1;k<=steps;k++){
          if(--budget<0) return lines;
          const u=a+(x-a)*k/steps,v=b+(y-b)*k/steps;
          points.push([u*m,v*m,ground(pack,u,v)]);
          left=Math.min(left,u*m);right=Math.max(right,u*m);
          top=Math.min(top,v*m);bottom=Math.max(bottom,v*m);
        }
      }
      lines.push({points,left,right,top,bottom,color:SkiMaps.color(track),
        lift:track.kind==="lift",label:track.kind==="piste"?track.ref:""});
    }
  }
  return lines;
}
function drawFlightLines(ctx,lines,project,s,w,h,x,y,span) {
  const labels=[],used=new Set();
  ctx.save();
  ctx.font="bold "+11*s+"px sans-serif";
  ctx.textAlign="center";ctx.textBaseline="middle";
  const extent=span*Math.max(1,h/w)*2;
  for(const line of lines) {
    if(line.right<x-extent||line.left>x+extent||line.bottom<y-extent||line.top>y+extent) continue;
    ctx.beginPath();
    for(const p of line.points) ctx.lineTo(...project(...p));
    ctx.setLineDash(line.lift?[5*s,3*s]:[]);
    ctx.strokeStyle=line.lift?"#312444":line.color;
    ctx.lineWidth=(line.lift?2:1.5)*s;
    ctx.stroke();
    if(!line.label || line.label.length>8 || used.has(line.label) || labels.length>=14) continue;
    const [u,v]=project(...line.points[Math.floor(line.points.length/2)]);
    const width=ctx.measureText(line.label).width+10*s;
    if(u<width/2||u>w-width/2||v<30*s||v>h-20*s||
      labels.some(b=>Math.abs(u-b.u)<(width+b.width)/2+8*s && Math.abs(v-b.v)<26*s)) continue;
    labels.push({u,v,width,line});used.add(line.label);
  }
  ctx.setLineDash([]);
  for(const {u,v,width,line} of labels) {
    ctx.fillStyle=line.color;
    ctx.fillRect(u-width/2,v-8*s,width,16*s);
    ctx.strokeStyle=ctx.fillStyle="white";ctx.lineWidth=s;
    ctx.strokeRect(u-width/2,v-8*s,width,16*s);
    ctx.fillText(line.label,u,v);
  }
  ctx.restore();
}
