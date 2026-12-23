"use strict";

// Keep the video local. The offscreen route is drawn once, then composited
// with the moving trace and readings on a portrait canvas.
function moviePainter(canvas,item) {
  const ctx=canvas.getContext("2d");
  const route=RouteReview.route(item).points.filter(validFix);
  const pts=[];
  let x0=Infinity,x1=-Infinity,y0=Infinity,y1=-Infinity,lo=Infinity,hi=-Infinity;
  const cos=Math.cos(route[0].lat*Math.PI/180);
  for (const p of route) {
    const x=(p.lon-route[0].lon)*cos, y=route[0].lat-p.lat;
    if (Number.isFinite(p.alt)) {lo=Math.min(lo,p.alt);hi=Math.max(hi,p.alt);}
    x0=Math.min(x,x0);x1=Math.max(x,x1);y0=Math.min(y,y0);y1=Math.max(y,y1);
    pts.push({p,x,y});
  }
  const scale=Math.min(552/Math.max(.00001,x1-x0),505/Math.max(.00001,y1-y0));
  const dist=Math.max(1,route.at(-1).d-route[0].d);
  const base=document.createElement("canvas");
  base.width=720;base.height=1280;
  const b=base.getContext("2d");
  const accent=getComputedStyle(document.documentElement).getPropertyValue("--ice").trim()||"#71e2ce";
  function label(c,text,x,y,size,color="#f5fbff",align="left",limit=620) {
    c.font="bold "+size+"px sans-serif";c.textAlign=align;c.fillStyle=color;c.fillText(text,x,y,limit);
  }
  const bg=b.createLinearGradient(0,0,500,1280);
  bg.addColorStop(0,"#153953");bg.addColorStop(1,"#071221");b.fillStyle=bg;b.fillRect(0,0,720,1280);
  label(b,"R I D G E L I N E",46,67,23,accent);
  label(b,formatDate(item.start),46,132,48);
  label(b,"N  ↑",664,124,23,"#adcbd9","right");
  b.fillStyle="#091d30";b.fillRect(40,168,640,604);
  b.strokeStyle="#ffffff0c";b.lineWidth=1;
  for(let i=0;i<16;i++){
    b.beginPath();b.moveTo(40+i*40,168);b.lineTo(40+i*40,772);b.moveTo(40,168+i*40);b.lineTo(680,168+i*40);b.stroke();
  }
  for(const q of pts) {
    q.x=360+(q.x-(x0+x1)/2)*scale;
    q.y=470+(q.y-(y0+y1)/2)*scale;
    q.f=(q.p.d-route[0].d)/dist;
  }
  b.lineCap=b.lineJoin="round";b.beginPath();
  for(const q of pts)b.lineTo(q.x,q.y);
  b.strokeStyle="#45667e";b.lineWidth=8;b.stroke();
  b.beginPath();
  for(const q of pts) if(Number.isFinite(q.p.alt)) b.lineTo(52+616*q.f,1000-(q.p.alt-lo)*88/Math.max(1,hi-lo));
  b.strokeStyle=accent;b.lineWidth=4;b.stroke();
  const stats=[["SKI DISTANCE",measured(item.ski,"distance")],["VERTICAL",measured(item.descent,"height")],
    ["TOP SPEED",measured(item.maxSpeed,"speed")],["RUNS",String(runCount(item))],["SKI TIME",timeLabel(skiSeconds(item))]];
  stats.forEach(([title,val],i)=>{
    const x=i<3?48+i*217:48+(i-3)*325,y=i<3?1064:1186;
    label(b,title,x,y,20,"#a3bccf");label(b,val,x,y+51,38,"white","left",i<3?194:290);
  });
  const trace=document.createElement("canvas"); trace.width=720;trace.height=780;
  const pen=trace.getContext("2d");pen.lineWidth=7;pen.lineCap="round";
  let index=0;
  return progress=>{
    const f=Math.min(1,progress/.91);
    if(f<pts[index].f){index=0;pen.clearRect(0,0,720,780);}
    while(index+1<pts.length && pts[index+1].f<=f){
      const a=pts[index++],c=pts[index];
      pen.beginPath();pen.moveTo(a.x,a.y);pen.lineTo(c.x,c.y);
      pen.strokeStyle=c.p.mode==="lift"?"#ffc478":accent;pen.stroke();
    }
    const a=pts[index],c=pts[index+1]||a;
    const k=c.f>a.f?(f-a.f)/(c.f-a.f):0;
    const x=a.x+k*(c.x-a.x),y=a.y+k*(c.y-a.y);
    ctx.drawImage(base,0,0);ctx.drawImage(trace,0,0);
    ctx.fillStyle="#fff";ctx.beginPath();ctx.arc(x,y,13,0,Math.PI*2);ctx.fill();
    ctx.fillStyle="#1376ed";ctx.beginPath();ctx.arc(x,y,9,0,Math.PI*2);ctx.fill();
    label(ctx,"SPEED",48,814,20,accent);label(ctx,measured(a.p.speed,"speed"),48,867,44);
    label(ctx,"ALTITUDE",380,814,20,accent);label(ctx,measured(a.p.alt,"height"),380,867,44);
    ctx.fillStyle="white";ctx.fillRect(50+616*f,900,4,110);
  };
}

// A short original arpeggio with a soft bass pulse. No microphone or file access.
function soundtrack(audio,out) {
  const start=audio.currentTime+.05;
  for(let i=0;i<60;i++){
    const t=start+i*.25, root=[146.83,110,130.81,98][Math.floor(i/8)%4];
    const tone=(freq,level,duration)=>{
      const osc=audio.createOscillator(),gain=audio.createGain();
      osc.type="triangle";osc.frequency.value=freq;
      gain.gain.setValueAtTime(.0001,t);gain.gain.linearRampToValueAtTime(level*Math.min(1,(60-i)/8),t+.02);
      gain.gain.exponentialRampToValueAtTime(.0001,t+duration);
      osc.connect(gain);gain.connect(out);osc.start(t);osc.stop(t+duration);
    };
    tone(root*[2,3,4,3,6,4,3,4][i%8],.125,.61);
    if(i%2===0)tone(root,.17,.48);
  }
}

async function movieSave(blob,ext) {
  if (!android) {
    const link=document.createElement("a");
    link.download="Ridgeline-recap."+ext;link.href=URL.createObjectURL(blob);
    link.click();setTimeout(()=>URL.revokeObjectURL(link.href),30000);return;
  }
  if (!android.beginMovie(ext)) throw Error("Another video is being saved.");
  try {
    for(let i=0;i<blob.size;i+=196608) {
      const encoded=await new Promise((resolve,reject)=>{
        const reader=new FileReader();reader.onerror=()=>reject(Error("Read failed"));
        reader.onload=()=>resolve(reader.result.split(",")[1]);
        reader.readAsDataURL(blob.slice(i,i+196608));
      });
      if(!android.movieChunk(encoded))throw Error("Check available storage.");
    }
    android.finishMovie();
  } catch(e) {android.abortMovie();throw e;}
}

function showMovie(item) {
  const points=RouteReview.route(item).points.filter(validFix);
  if(points.length<2 || !(points.at(-1).d>points[0].d)) return notify("A recorded GPS route is needed.");
  reviewDialog("Video recap",'<div class="movie"><canvas width="720" height="1280"></canvas>'+
    '<label><input type="checkbox" checked> Include music</label><p role="status">15 seconds · 720 × 1280 · Route by distance</p>'+
    '<div class="support"><button class="secondary">Preview</button><button class="primary">Export video</button></div></div>');
  const panel=dialog.querySelector(".movie"),canvas=panel.querySelector("canvas");
  const draw=moviePainter(canvas,item);
  const [preview,save]=panel.querySelectorAll("button"),music=panel.querySelector("input"),note=panel.querySelector("p");
  draw(1);
  async function play(exporting) {
    preview.disabled=save.disabled=music.disabled=true;
    let audio,stream,rec,frame,stopDrawing,closed=false;
    const chunks=[];
    const cancel=()=>{closed=true;cancelAnimationFrame(frame);stopDrawing?.();if(rec?.state==="recording")rec.stop();if(audio?.state==="running")audio.close();};
    dialog.addEventListener("close",cancel,{once:true});
    try {
      draw(0);
      if(music.checked) {
        audio=new AudioContext();
        await audio.resume();
        if(closed)return;
      }
      let ext="webm",result;
      if(exporting) {
        if(!window.MediaRecorder || !canvas.captureStream)throw Error("Video recording needs a newer Android System WebView.");
        stream=canvas.captureStream(24);
        if(audio) {
          const out=audio.createMediaStreamDestination();
          stream.addTrack(out.stream.getAudioTracks()[0]);soundtrack(audio,out);
        }
        const mime=["video/mp4;codecs=avc1.42E01F"+(audio?",mp4a.40.2":""),"video/mp4","video/webm;codecs=vp8"+(audio?",opus":""),"video/webm"].find(t=>MediaRecorder.isTypeSupported(t));
        if(!mime)throw Error("No compatible video encoder found.");
        ext=mime.includes("mp4")?"mp4":"webm";
        rec=new MediaRecorder(stream,{mimeType:mime,videoBitsPerSecond:3500000});
        result=new Promise(resolve=>{
          rec.ondataavailable=e=>{if(e.data.size)chunks.push(e.data);};
          rec.onerror=()=>resolve(false);
          rec.onstop=()=>resolve(true);
        });
        rec.start();
      } else if(audio) soundtrack(audio,audio.destination);
      const start=performance.now();
      let lastPaint=-Infinity;
      await new Promise(resolve=>{
        stopDrawing=resolve;
        const tick=now=>{
          if(closed||!panel.isConnected||!dialog.open){resolve();return;}
          const f=Math.min(1,Math.max(0,(now-start)/15000));
          if(now-lastPaint<32 && f<1){frame=requestAnimationFrame(tick);return;}
          lastPaint=now;draw(f);note.textContent=(exporting?"Recording · keep open ":"Preview ")+Math.round(f*100)+"%";
          if(f>=1)resolve();else frame=requestAnimationFrame(tick);
        };
        tick(start);
      });
      if(closed || !dialog.open || !panel.isConnected)return;
      if(exporting) {
        if(rec.state==="recording")rec.stop();
        if(!await result || !chunks.length)throw Error("Encoding failed. Try without music.");
        if(closed)return;
        await movieSave(new Blob(chunks,{type:rec.mimeType}),ext);
        note.textContent="Recap ready · "+ext.toUpperCase();
      } else note.textContent="Preview complete";
    } catch(e) {note.textContent=e.message||"Video export failed";}
    finally {
      dialog.removeEventListener("close",cancel);
      stream?.getTracks().forEach(track=>track.stop());
      if(audio && audio.state!=="closed")audio.close();
      preview.disabled=save.disabled=music.disabled=false;
    }
  }
  preview.onclick=()=>play(false);save.onclick=()=>play(true);
}
