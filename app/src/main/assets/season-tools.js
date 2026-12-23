"use strict";

// Compare intermediate positions too, so different trails sharing stations
// don't become personal bests for one another.
function runTrace(points,run) {
  const path=points.slice(run.from,run.to+1), start=path[0], end=path.at(-1);
  const length=end.d-start.d;
  if(length<100 || path.length<6 || path.some((p,i)=>!validFix(p) || i && p.split)) return null;
  let i=1;
  const samples=Array.from({length:21},(_,n)=>{
    const d=start.d+length*n/20;
    while(i<path.length-1 && path[i].d<d) i++;
    const a=path[i-1],b=path[i],f=(d-a.d)/(b.d-a.d||1);
    return {lat:a.lat+(b.lat-a.lat)*f,lon:a.lon+(b.lon-a.lon)*f};
  });
  return {length,samples};
}
function sameDescent(a,b) {
  if(!a || !b || Math.min(a.length,b.length)<.8*Math.max(a.length,b.length)) return false;
  const errors=a.samples.map((p,i)=>111195*Math.hypot(p.lat-b.samples[i].lat,
    (p.lon-b.samples[i].lon)*Math.cos(p.lat*Math.PI/180)));
  const tolerance=Math.min(60,Math.max(20,a.length*.065));
  return Math.max(...errors)<tolerance*1.7 && errors[0]<tolerance && errors.at(-1)<tolerance &&
    errors.reduce((a,b)=>a+b)/errors.length<tolerance*.7;
}
async function repeatedRuns(item) {
  reviewDialog("Personal bests",'<div id="repeat-list">Checking saved runs…</div>');
  const list=dialog.querySelector("#repeat-list");
  const route=RouteReview.route(item);
  const groups=[];
  for(const run of route.parts.filter(r=>r.kind==="ski")) {
    const trace=runTrace(route.points,run);
    if(trace && !groups.some(g=>sameDescent(g.trace,trace))) groups.push({trace,run,rows:[]});
  }
  for(const entry of history.filter(x=>!x.sample)) {
    await waitFrame();
    if(!dialog.open || !list.isConnected) return;
    const {points,parts}=entry.id===item.id?route:RouteReview.route(openSession(entry));
    for(const run of parts.filter(r=>r.kind==="ski")) {
      const trace=runTrace(points,run);
      const group=groups.find(g=>sameDescent(g.trace,trace));
      if(!group) continue;
      const turns=turnsForRun(points,run);
      const radius=turns.length?turns.reduce((sum,t)=>sum+t.radius,0)/turns.length:null;
      group.rows.push({path:points.slice(run.from,run.to+1),id:entry.id,number:run.number,start:points[run.from].t,
        seconds:(points[run.to].t-points[run.from].t)/1000,speed:run.speed,turns:turns.length,radius});
    }
  }
  const matches=groups.filter(g=>g.rows.length>1);
  list.innerHTML=(matches.length?'':'<h3>No matching descents yet</h3>')+
    '<p>Matches follow a similar GPS line for at least 100 m without recording gaps. Times include stops. Turn counts and average radii are GPS estimates.</p>'+
    matches.map(({run,rows},index)=>{
      rows.sort((a,b)=>a.seconds-b.seconds);
      return '<section class="surface"><h3>Route of run '+run.number+'</h3><button class="primary" data-race="'+index+'">Ghost racing</button>'+rows.map(r=>
        button('<span>'+formatDate(r.start)+' · Run '+r.number+(r.id===item.id?' · This session':'')+
          '</span><strong>'+timeLabel(r.seconds)+' · '+(r.seconds===rows[0].seconds?'Personal best':'+'+(r.seconds-rows[0].seconds).toFixed(1)+' s')+
          '</strong><span>Peak '+measured(r.speed,"speed")+' · '+(r.turns?r.turns+' turns · '+measured(r.radius,"height")+' radius':'Turn data unavailable')+'</span>',
          'secondary repeat-row','','record-open','data-id="'+Terrain.escape(r.id)+'" data-run="'+r.number+'"')).join("")+'</section>';
    }).join("");
  list.querySelectorAll("[data-race]").forEach(b=>b.onclick=()=>ghost(matches[+b.dataset.race]));
}

function editSection(item) {
  const {points}=RouteReview.route(item);
  if(points.length<2) return notify("No editable route.");
  reviewDialog("Session editor",'<p>Choose two points around the section. GPS repair draws a straight line between them (up to 60 seconds). Original fixes are kept.</p>'+
    RouteReview.chart(points,"alt","t",true)+
    ["From","To"].map((label,i)=>'<label class="edit-anchor">'+label+' <output></output><input type="range" min="0" max="'+(points.length-1)+'" value="'+(i?points.length-1:0)+'"></label><div class="edit-steps"><button class="secondary" data-step="-1" data-anchor="'+i+'">−1 fix</button><button class="secondary" data-step="1" data-anchor="'+i+'">+1 fix</button></div>').join("")+
    '<select aria-label="Correction"><option value="lift">Mark as lift</option><option value="ski">Mark as skiing</option><option value="flat">Mark as other movement</option><option value="repair">Repair GPS spike</option></select>'+
    '<p id="edit-hint"></p><div class="review-links"><button class="primary" data-op="save">Apply edit</button>'+
    (item.editCount?'<button class="secondary" data-op="undo">Undo last</button><button class="secondary" data-op="reset">Reset all ('+item.editCount+')</button>':'')+
    '</div><p>Split or merge runs in Runs &amp; lifts. Manual run counts and boundaries take priority over automatic detection.</p>');
  const sliders=[...dialog.querySelectorAll(".edit-anchor input")],kind=dialog.querySelector("select");
  const line=dialog.querySelector("[data-chart-cursor]"),other=line?.cloneNode(true);
  if(other) line.after(other);
  const hint=dialog.querySelector("#edit-hint"),save=dialog.querySelector('[data-op="save"]');
  function update(){
    const [a,b]=sliders.map((s,i)=>{
      const p=points[s.valueAsNumber],cursor=i?other:line;
      s.previousElementSibling.textContent=timeLabel((p.t-points[0].t)/1000)+" · "+measured(p.alt,"height")+" · "+measured(p.speed,"speed")+" · "+p.mode;
      const x=39+295*(p.t-points[0].t)/(points.at(-1).t-points[0].t);
      cursor?.setAttribute("visibility","visible");
      for(const key of ["x1","x2"]) cursor?.setAttribute(key,x);
      return s.valueAsNumber;
    });
    const error=b<=a?"End must follow start.":points.slice(a+1,b+1).some(p=>p.split)?"Choose a range without pauses or gaps.":
      kind.value==="repair" && (b-a<2 || points[b].t-points[a].t>60000)?"Select at least one interior fix within 60 seconds.":"";
    save.disabled=!!error;
    hint.textContent=error||measured(points[b].d-points[a].d,"distance")+" · "+timeLabel((points[b].t-points[a].t)/1000);
  }
  for(const step of dialog.querySelectorAll("[data-step]")) step.onclick=()=>{
    const slider=sliders[step.dataset.anchor];
    slider.value=slider.valueAsNumber+Number(step.dataset.step);
    update();
  };
  for(const input of [...sliders,kind]) input.oninput=update;
  for(const el of dialog.querySelectorAll("[data-op]")) el.onclick=()=>{
    const op=el.dataset.op;
    if(op==="reset" && el.textContent!=="Confirm reset"){el.textContent="Confirm reset";return;}
    if(!android.correctSection(item.id,op==="save"?kind.value:op,...sliders.map(s=>points[s.valueAsNumber].t)))
      return notify("Could not save. Check the range or undo an edit.");
    loadHistory();
    dialog.close();
    mapSource=null;
    selected=openSession(history.find(e=>e.id===item.id));
    render();
    notify("Session updated");
  };
  update();
}

const weatherAttempts=new Set();
let weatherBusy=null;
function nextWeather() {
  if(!settings.weather || weatherBusy || !android?.mountainWeather) return;
  const entry=history.find(e=>!e.sample && !e.weather && !weatherAttempts.has(e.id));
  if(!entry) return;
  weatherAttempts.add(entry.id);
  weatherBusy=entry.id;
  android.mountainWeather(entry.id);
}
function weatherEvent(event) {
  const id=event.split(":")[1];
  if(event.startsWith("weather-ready")) {
    const weather=JSON.parse(event.slice(event.indexOf(id)+id.length+1));
    for(const entry of [selected,history.find(e=>e.id===id)]) if(entry?.id===id) entry.weather=weather;
  }
  weatherBusy=null;
  if(dialog.querySelector("#day-weather") && selected?.id===id) showWeather(selected);
  setTimeout(nextWeather,500);
}
function showWeather(item) {
  const w=item.weather, imp=settings.imperial;
  const fmt=(n,f,u)=>Number.isFinite(n)?(n*f).toFixed(1)+" "+u:"—";
  const code=w?.weather_code;
  const sky=!Number.isFinite(code)?"—":code===0?"Clear":code<4?"Cloudy":code<50?"Fog":code>=95?"Thunderstorms":
    code>=71 && code<=77 || code===85 || code===86?"Snow":"Rain or drizzle";
  reviewDialog("Mountain weather",'<div id="day-weather">'+(w?
    '<h3>'+formatDate(w.time)+' · '+RouteReview.clock(w.time)+' · '+sky+'</h3><dl class="trip-details">'+
    tripField("Temperature",fmt(imp?w.temperature_2m*1.8+32:w.temperature_2m,1,imp?"°F":"°C"))+
    tripField("Wind",measured(w.wind_speed_10m/3.6,"speed"))+
    tripField("Snowfall · 1 h",fmt(w.snowfall,imp?1/2.54:1,imp?"in":"cm"))+
    tripField("Snow depth",fmt(w.snow_depth,imp?39.37:100,imp?"in":"cm"))+
    '</dl><p>Hourly model estimate near the middle of your recording. Snow depth is regional and may differ on groomed pistes. Data by Open-Meteo (CC BY 4.0).</p>':
    !settings.weather?'<p>Enable Weather history in Settings to fetch an hourly estimate for this session.</p>':
    weatherBusy===item.id?'<p>Loading weather…</p>':'<p>Weather unavailable or pending. A connection is required.</p><button class="secondary" id="weather-retry">Retry</button>')+'</div>');
  const retry=dialog.querySelector("#weather-retry");
  if(retry) retry.onclick=()=>{weatherAttempts.delete(item.id);nextWeather();showWeather(item);};
}
