"use strict";

function pisteGeometry(pack,track){
  const meters=Terrain.projection(pack,[]).meters;
  const dem=Array.isArray(pack.dem)&&pack.dem.length===141*141&&pack.dem.every(h=>Number.isFinite(h)&&Math.abs(h)<10000);
  let length=0,high=-Infinity,low=Infinity,steep=0,profile=[];
  for(const segment of track.segments){
    let prev,anchor,along=0;
    const samples=[];
    for(const [x,y] of segment.coordinates){
      const [u,v]=prev||[x,y];
      const step=meters*Math.hypot(x-u,y-v);
      if(dem){
        const n=Math.min(300,Math.max(1,Math.ceil(step/20)));
        for(let i=1;i<=n;i++){
          const alt=ground(pack,u+(x-u)*i/n,v+(y-v)*i/n),d=along+step*i/n;
          high=Math.max(high,alt);low=Math.min(low,alt);
          samples.push({alt,d});
          if(!anchor) anchor={alt,d};
          if(d-anchor.d>=50){
            steep=Math.max(steep,Math.atan2(Math.abs(alt-anchor.alt),d-anchor.d)*180/Math.PI);
            anchor={alt,d};
          }
        }
      }
      along+=step;
      prev=[x,y];
    }
    length+=along;
    if(samples.length&&along>(profile.at(-1)?.d||0)) profile=samples;
  }
  if(profile.length&&profile[0].alt<profile.at(-1).alt){
    const end=profile.at(-1).d;
    profile=profile.reverse().map(p=>({alt:p.alt,d:end-p.d}));
  }
  return {length,profile,drop:dem?high-low:null,pitch:dem&&length?Math.atan2(high-low,length)*180/Math.PI:null,steep:dem&&profile.length&&profile.at(-1).d>=50?steep:null};
}

async function pisteInfo(pack,track){
  const g=pisteGeometry(pack,track);
  const angle=v=>v==null?"—":Math.round(v)+"°";
  reviewDialog("Piste details",'<section class="surface"><h3>'+Terrain.escape(SkiMaps.describe(track))+'</h3><p>'+Terrain.escape(pack.name)+'</p>'+
    '<dl class="trip-details">'+tripField("Mapped length",measured(g.length,"distance"))+tripField("Vertical range",measured(g.drop,"height"))+
    tripField("Mean pitch",angle(g.pitch))+tripField("Steepest sample",angle(g.steep))+'</dl>'+
    (g.profile.length?RouteReview.chart(g.profile,"alt","d")+'<p>Longest mapped section · high end first</p>':'<p>Elevation data unavailable for this map.</p>')+
    '<p>Estimates from offline terrain and mapped lines. Length includes branches. Pitch uses the vertical range over mapped length. Steepest samples cover at least 50 m.</p></section>'+
    '<h3>Your piste history</h3><div id="piste-visits" class="history-list">Checking saved runs…</div>');
  const host=dialog.querySelector("#piste-visits"),rows=[];
  const matcher=pisteMatcher(pack,true);
  for(const entry of history.filter(e=>!e.sample)){
    await waitFrame();
    if(!host.isConnected||!dialog.open)return;
    const {points,parts}=RouteReview.route(openSession(entry));
    for(const run of parts.filter(p=>p.kind==="ski")){
      const result=analyseRun(points,run,[matcher]);
      const match=result?.pistes.find(([candidate])=>candidate===track);
      if(match) rows.push(button(formatDate(entry.start)+" · Run "+run.number+" · "+measured(match[1].distance,"distance")+" matched",
        "secondary history-link","","record-open",'data-id="'+Terrain.escape(entry.id)+'" data-run="'+run.number+'"'));
    }
  }
  host.innerHTML=rows.length?'<p>'+rows.length+' matching runs · Tap to inspect</p>'+rows.join(""):"No saved runs confidently matched this piste.";
}

const tripKey="ridgeline-holidays";
function holidayList(){
  const trips=readLocal(tripKey,[]);
  reviewDialog("Ski holidays",'<div class="history-list"><button id="new-trip" class="primary">Create holiday</button>'+
    trips.map((trip,i)=>'<button class="secondary history-link" data-trip="'+i+'">'+Terrain.escape(trip.name)+'</button>').join("")+
    '</div><p class="page-copy">Collections are saved on this device. Removing a collection keeps your recordings.</p>');
  dialog.querySelector("#new-trip").onclick=()=>editHoliday(trips,-1);
  dialog.querySelectorAll("[data-trip]").forEach(b=>b.onclick=()=>holidayDetail(trips,+b.dataset.trip));
}
function saveHolidays(trips){
  try{localStorage.setItem(tripKey,JSON.stringify(trips));return true;}
  catch{notify("Could not save this collection.");return false;}
}
function editHoliday(trips,index){
  const trip=trips[index]||{name:"",ids:[]};
  const entries=history.filter(e=>!e.sample);
  reviewDialog(index<0?"Create holiday":"Edit holiday",'<form class="trip-form"><input aria-label="Holiday name" required maxlength="60" placeholder="Holiday name">'+
    '<p>Choose sessions</p>'+entries.map((e,i)=>'<label><input type="checkbox" value="'+i+'" '+(trip.ids.includes(e.id)?"checked":"")+'>'+
    formatDate(e.start)+' · '+RouteReview.clock(e.start)+' · '+measured(e.ski,"distance")+'</label>').join("")+
    '<p role="status">'+(entries.length?"":"Save a ski session first.")+'</p><button class="primary">Save holiday</button>'+
    (index>=0?'<button type="button" class="danger">Remove collection</button>':"")+'</form>');
  const form=dialog.querySelector("form");
  form.elements[0].value=trip.name;
  form.onsubmit=e=>{
    e.preventDefault();
    const name=form.elements[0].value.trim(),ids=[...form.querySelectorAll(":checked")].map(b=>entries[b.value].id);
    if(!name||!ids.length){form.querySelector("p[role]").textContent="Enter a name and choose at least one session.";return;}
    const i=index<0?trips.length:index;
    trips[i]={name,ids};
    if(saveHolidays(trips)) holidayDetail(trips,i);
  };
  if(index>=0)form.querySelector(".danger").onclick=e=>{
    if(!e.target.dataset.confirm){e.target.dataset.confirm="yes";e.target.textContent="Confirm removal";return;}
    trips.splice(index,1);
    if(saveHolidays(trips))holidayList();
  };
}
function holidayDetail(trips,index){
  const trip=trips[index];
  const entries=history.filter(e=>!e.sample&&trip.ids.includes(e.id)).sort((a,b)=>a.start-b.start);
  const holiday={name:trip.name,entries};
  const sum=f=>entries.reduce((s,e)=>s+(f(e)||0),0);
  const dates=entries.length ? [...new Set([formatDate(entries[0].start),formatDate(entries.at(-1).start)])].join(" – ") : "";
  const sessions=entries.map(e=>button('<span>'+formatDate(e.start)+' · '+RouteReview.clock(e.start)+'</span><b>'+measured(e.ski,"distance")+'</b>',
    "secondary record-entry","","record-open",'data-id="'+Terrain.escape(e.id)+'"')).join("");
  reviewDialog(Terrain.escape(trip.name),'<div class="holiday-view">'+
    '<div class="holiday-date">'+dates+'<button id="trip-edit">Edit</button></div>'+
    (entries.length?'<dl class="trip-details">'+
      tripField("Ski distance",measured(sum(e=>e.ski),"distance"))+tripField("Vertical",measured(sum(e=>e.descent),"height"))+
      tripField("Runs",sum(runCount))+tripField("Ski time",timeLabel(sum(skiSeconds)))+'</dl>'+
      '<div class="holiday-actions"><button class="primary" id="trip-recap">'+icon("mountain")+'Holiday Wrapped</button>'+
      '<button class="secondary" id="trip-map">'+icon("map")+'Route map</button><button class="secondary" id="trip-pass">'+icon("runs")+'Passport</button></div>'+
      '<div class="holiday-more">'+disclosure("holiday-sessions","Sessions · "+entries.length,"sessions",sessions)+
      disclosure("holiday-records","Personal records","stats",personalRecords(entries))+'</div>':'<p>No recordings left. Edit to add sessions.</p>')+'</div>');
  const heading=dialog.querySelector(".review-heading");
  heading.insertAdjacentHTML("afterbegin",'<button id="trip-all" aria-label="All holidays">'+icon("back")+'</button>');
  const close=heading.querySelector('[data-action="close"]');
  close.setAttribute("aria-label","Close");
  close.textContent="×";
  dialog.scrollTop=0;
  dialog.querySelectorAll('[data-action="record-open"]').forEach(b=>b.onclick=()=>{holidayOrigin={index,offset:dialog.scrollTop}});
  dialog.querySelector("#trip-all").onclick=holidayList;
  dialog.querySelector("#trip-edit").onclick=()=>editHoliday(trips,index);
  if(!entries.length)return;
  dialog.querySelector("#trip-recap").onclick=()=>showRecap(null,holiday);
  dialog.querySelector("#trip-pass").onclick=()=>showPassport(false,holiday);
  dialog.querySelector("#trip-map").onclick=()=>holidayMap(holiday);
}

async function holidayMap({entries,name}){
  const panel=toolPanel("Holiday map","Reading routes…");
  const routes=[];
  for(const entry of entries){
    await waitFrame();
    if(!panel.isConnected||!dialog.open)return;
    const points=RouteReview.route(openSession(entry)).points.filter(validFix);
    if(points.length)routes.push({points,entry});
  }
  if(!routes.length){panel.textContent="No GPS positions.";return;}
  const packs=(await installedPacks()).filter(Boolean);
  if(!panel.isConnected||!dialog.open)return;
  const colors=["#0787e9","#e34665","#008973","#9654dc","#db7d0a"];
  panel.innerHTML='<p>'+Terrain.escape(name)+'</p><div class="tool-geo"></div><div class="history-list">'+routes.map(({entry},i)=>
    '<button class="secondary history-link" style="border-left:6px solid '+colors[i%colors.length]+'">'+formatDate(entry.start)+' · '+RouteReview.clock(entry.start)+'</button>').join("")+
    '</div><p>Tap a session to zoom. Reset shows all routes. © OpenStreetMap contributors · Mapzen</p>';
  const layer=mountToolMap(panel.querySelector(".tool-geo"),null,[routes[0].points[0]],"holiday");
  toolMap.setAtlas(packs);
  const all=[];
  routes.forEach(({points},i)=>{
    const xy=points.map(toolMap.project.locate);
    for(const p of xy)all.push(p);
    const d=xy.map(([x,y],j)=>(!j||points[j].split?"M":"L")+x.toFixed(1)+" "+y.toFixed(1)).join("");
    layer.insertAdjacentHTML("beforeend",'<path fill="none" stroke="'+colors[i%colors.length]+'" stroke-width="3" vector-effect="non-scaling-stroke" d="'+d+'"/>');
    panel.querySelectorAll(".history-link")[i].onclick=()=>{
      toolMap.framePoints=xy;toolMap.needsFit=true;toolMap.resize();
      toolMap.framePoints=all;
      panel.querySelector(".tool-geo").scrollIntoView({block:"nearest"});
    };
  });
  toolMap.framePoints=all;toolMap.needsFit=true;toolMap.resize();
  const reset=panel.querySelector(".map-zoom button:last-child");
  if(reset)reset.onclick=()=>{toolMap.framePoints=all;toolMap.needsFit=true;toolMap.resize();};
}

function groupPicker(){
  stopComparison();
  const options=comparisonLibrary().filter(e=>e.id!==compare.own?.id);
  if(!compare.own||compare.own.imported||compare.own.sample)
    return reviewDialog("Group report","<p>Choose your saved ski session as the first route.</p>");
  reviewDialog("Group report",'<p>'+formatDate(compare.own.start)+' · Select one GPX per friend. Times must overlap your session.</p>'+
    '<div class="trip-form">'+options.map((e,i)=>'<label><input type="checkbox" value="'+i+'" '+(compare.route?.id===e.id?"checked":"")+'>'+
    Terrain.escape(e.name)+' · '+formatDate(e.start)+'</label>').join("")+
    (options.length?'<button class="primary" id="analyse-group">Build report</button>':'<p>Import a timestamped GPX first.</p>')+
    '<button class="secondary" id="more-gpx">Import GPX</button></div>');
  dialog.querySelector("#more-gpx").onclick=()=>{dialog.close();chooseComparisonFile();};
  const go=dialog.querySelector("#analyse-group");
  if(go)go.onclick=()=>{
    const members=[...dialog.querySelectorAll("input:checked")].map(b=>options[b.value]);
    if(members.length)groupReport(compare.own,members);
    else go.textContent="Select at least one friend";
  };
}

// A five-second slot is observable only if it is fully covered by a
// continuous section of the recording. Compare wall clocks, never start offsets.
function groupSlots(points,start,count){
  const slots=new Array(count);
  for(let i=1;i<points.length;i++){
    const a=points[i-1],b=points[i];
    if(b.split||!validFix(a)||!validFix(b)) continue;
    const begin=Math.max(0,Math.floor((a.t-start)/5000));
    const end=Math.min(count,Math.ceil((b.t-start)/5000));
    for(let k=begin;k<end;k++){
      const left=start+k*5000;
      const slot=slots[k]??={covered:0};
      slot.covered+=Math.min(left+5000,b.t)-Math.max(left,a.t);
    }
  }
  for(let i=0;i<count;i++)slots[i]=slots[i]?.covered===5000?RouteReview.at(points,start+i*5000+2500):null;
  return slots;
}
function compareSlots(own,guest){
  let overlap=0,together=0,separated=0,near=0,paired=false;
  const splits=[],close=new Set();
  for(let i=0;i<own.length;i++){
    if(!own[i]||!guest[i]){near=separated=0;paired=false;continue;}
    overlap+=5;
    const distance=comparisonDistance(own[i],guest[i]);
    if(distance<=60){
      together+=5;close.add(i);near+=5;
      if(near>=15)paired=true;
    }else near=0;
    separated=distance>120?separated+5:0;
    if(paired&&separated>=30){splits.push(i-5);paired=false;}
  }
  return {overlap,together,splits,close};
}
function groupStats(name,points){
  let distance=0,duration=0,peak=0,previous=0;
  for(let i=1;i<points.length;i++){
    const p=points[i],a=points[i-1];
    if(p.split){previous=0;continue;}
    distance+=Math.max(0,p.d-a.d);duration+=(p.t-a.t)/1000;
    peak=Math.max(peak,Math.min(previous,p.speed||0));previous=p.speed||0;
  }
  return '<h3>'+Terrain.escape(name)+'</h3><dl class="trip-details">'+tripField("Route distance",measured(distance,"distance"))+
    tripField("Peak speed",measured(peak,"speed"))+tripField("Recorded",timeLabel(duration))+'</dl>';
}
async function groupReport(item,members){
  const {points,parts}=RouteReview.route(item);
  if(points.length<2)return reviewDialog("Group report","<p>No GPS coverage.</p>");
  const start=points[0].t,count=Math.floor((points.at(-1).t-start)/5000);
  if(count>150000)return reviewDialog("Group report","<p>Choose a shorter recording.</p>");
  const own=groupSlots(points,start,count);
  const runs=parts.filter(p=>p.kind==="ski").map(run=>{
    const slots=[];
    for(let i=run.from+1;i<=run.to;i++){
      if(points[i].split||points[i].mode!=="ski") continue;
      for(let k=Math.max(0,Math.ceil((points[i-1].t-start-2500)/5000));k<count&&k*5000+2500<points[i].t-start;k++)
        if(own[k])slots.push(k);
    }
    return {run,slots};
  });
  const shared=close=>runs.filter(({slots})=>slots.length>=3&&slots.filter(k=>close.has(k)).length>=slots.length*.6).map(r=>r.run.number);
  reviewDialog("Group report",'<p id="group-summary">Comparing GPS times…</p><div class="surface">'+groupStats("You",points)+'</div><div id="friends"></div>'+
    '<p class="page-copy">Estimated every 5 seconds. Together means within 60 m of you. Shared runs require at least 60% together and three recorded samples. Separation requires 30 seconds beyond 120 m after 15 seconds together. Route stats include lifts. GPX speeds are estimates.</p>');
  const summary=dialog.querySelector("#group-summary"),list=dialog.querySelector("#friends");
  const everyone=new Set(own.keys()),common=new Set(own.keys());
  for(const member of members){
    await waitFrame();
    if(!summary.isConnected||!dialog.open)return;
    const guest=readComparison(member.id);
    if(!guest){everyone.clear();common.clear();list.insertAdjacentHTML("beforeend","<p>Could not load "+Terrain.escape(member.name)+"</p>");continue;}
    const track=RouteReview.route(guest).points;
    const slots=groupSlots(track,start,count);
    const result=compareSlots(own,slots);
    for(const i of everyone)if(!result.close.has(i))everyone.delete(i);
    for(const i of common)if(!slots[i]||!own[i])common.delete(i);
    const numbers=shared(result.close);
    const card=document.createElement("section");card.className="surface";
    card.innerHTML=groupStats(member.name,track)+(result.overlap?
      '<p>Together '+timeLabel(result.together)+' of '+timeLabel(result.overlap)+' overlapping · Shared runs '+(numbers.join(", ")||"none")+'</p>'+
      '<details class="journal"><summary>Separation points · '+result.splits.length+'</summary><div class="history-list">'+
      result.splits.map(k=>'<button class="secondary" data-slot="'+k+'">'+compareClock.format(start+k*5000)+' · '+own[k].lat.toFixed(4)+', '+own[k].lon.toFixed(4)+'</button>').join("")+'</div></details>':
      '<p>No overlapping GPS coverage.</p>');
    card.onclick=e=>{
      const button=e.target.closest("[data-slot]");
      if(!button)return;
      compare.route=readComparison(member.id);compare.mode="clock";
      compare.elapsed=start+Number(button.dataset.slot)*5000+2500-comparisonWindow().bases[0];
      dialog.close();render();viewport.centerReplay();
    };
    list.append(card);
  }
  summary.textContent=common.size?"Everyone together "+timeLabel(everyone.size*5)+" of "+timeLabel(common.size*5)+" overlapping · "+shared(everyone).length+" shared runs":"No common GPS coverage for the full group.";
}
