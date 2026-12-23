"use strict";

// Integrate consecutive changes of heading on distance-spaced GPS chords.
// The accelerometer records magnitude only, so it cannot tell left from right.
function turnsForRun(points, trip) {
  const turns=[];
  let anchor=null, heading=null, arc=null;
  function finish() {
    if (arc && arc.angle >= .49 && arc.angle < 3.5 && arc.length >= 9 && arc.length <= 135) {
      const radius=arc.length/arc.angle;
      if (radius>=4 && radius<=120) turns.push({...arc,radius});
    }
    arc=null;
  }
  for (let i=trip.from+1;i<=trip.to;i++) {
    const p=points[i], a=points[i-1];
    if (p.split || !Number.isFinite(p.speed) || p.mode!=="ski" || !validFix(p) || !validFix(a) || p.t-a.t>5000 ||
        p.speed<2.5 || p.d<=a.d) {
      finish(); anchor=heading=null; continue;
    }
    anchor ??= a;
    const dx=(p.lon-anchor.lon)*111195*Math.cos(p.lat*Math.PI/180), dy=(p.lat-anchor.lat)*111195;
    const length=Math.hypot(dx,dy);
    if (length<9) continue;
    const next=Math.atan2(dx,dy);
    if (heading!==null) {
      const delta=Math.atan2(Math.sin(next-heading),Math.cos(next-heading));
      const angle=Math.abs(delta), side=delta>0?"Right":"Left";
      if (angle<.095 || angle>1.8 || length>50 || p.t-anchor.t>6000) finish();
      else {
        if (arc?.side!==side) finish();
        arc ??= {side,angle:0,length:0,g:null};
        arc.angle+=angle; arc.length+=length;
        if (Number.isFinite(p.g) && p.g>0 && p.g<5) arc.g=Math.max(arc.g||0,p.g);
      }
    }
    heading=next; anchor=p;
  }
  finish();
  return turns;
}

function techniqueCard(turns) {
  if (!turns.length) return '<p>No clear turns in this GPS track. Short turns and widely spaced fixes can be missed.</p>';
  const left=turns.filter(t=>t.side==="Left").length;
  const median=values=>{
    const sorted=values.slice().sort((a,b)=>a-b), mid=Math.floor(values.length/2);
    return (sorted[mid]+sorted[sorted.length-1-mid])/2;
  };
  const radius=median(turns.map(t=>t.radius));
  const steady=turns.filter(t=>Math.abs(t.radius-radius)<=radius*.25).length;
  const g=turns.filter(t=>t.g!=null).map(t=>t.g);
  return '<dl class="trip-details">'+tripField("Detected turns",turns.length)+
    tripField("Median radius",measured(radius,"height"))+
    tripField("Turn consistency",turns.length>=5?Math.round(100*steady/turns.length)+"%":"Need 5 turns")+
    tripField("Median turn peak",g.length?median(g).toFixed(2)+" g":"No G data")+
    '</dl><div class="turn-balance"><span>Left · '+left+'</span><span>'+ (turns.length-left)+' · Right</span></div>'+
    '<div class="turn-meter"><div style="width:'+100*left/turns.length+'%"></div></div>'+
    '<p>GPS estimates. Balance counts turns in each direction. Consistency is the share within 25% of your median radius. Phone G readings include gravity. These estimates can’t measure edge grip or weight distribution.</p>';
}

function showTechnique(item) {
  const {points,parts}=RouteReview.route(item);
  const runs=parts.filter(t=>t.kind==="ski").map(t=>({trip:t,turns:turnsForRun(points,t)}));
  reviewDialog("Technique",'<section class="journal">'+techniqueCard(runs.flatMap(r=>r.turns))+'</section>'+
    runs.map(({trip,turns})=>'<details class="journal"><summary>'+tripName(trip)+' · '+turns.length+
      ' turns</summary>'+techniqueCard(turns)+'</details>').join(""));
}

let countryLoad;
function passportCountries() {
  if (window.skiCountries) return Promise.resolve(window.skiCountries);
  return countryLoad ??= new Promise((resolve,reject)=>{
    const script=document.createElement("script");
    script.src="world.js";
    script.onload=()=>resolve(window.skiCountries);
    script.onerror=()=>{countryLoad=null;reject(new Error("No boundaries"));};
    document.head.append(script);
  });
}
function countryAt(polygons,{lon:x,lat:y}) {
  for (const [name,w,s,e,n,rings] of polygons) {
    if (x<w || x>e || y<s || y>n) continue;
    let inside=false;
    for (const ring of rings) {
      for (let i=0,j=ring.length-1;i<ring.length;j=i++) {
        const [ax,ay]=ring[i],[bx,by]=ring[j];
        if ((ay>y)!==(by>y) && x<(bx-ax)*(y-ay)/(by-ay)+ax) inside=!inside;
      }
    }
    if (inside) return name;
  }
}

function passportGlobe(canvas,world,countries,visits) {
  const ctx=canvas.getContext("2d");
  ctx.fillStyle="#0a1d30"; ctx.fillRect(0,0,1080,540);
  for (const [name,,,,,rings] of world) {
    ctx.beginPath();
    for (const ring of rings) {
      ring.forEach(([lon,lat],i)=>ctx[i?"lineTo":"moveTo"](540+lon*3,270-lat*3));
      ctx.closePath();
    }
    ctx.fillStyle=countries.has(name)?"#59cbbd":"#35516b";ctx.fill("evenodd");
  }
  for (const p of visits) {
    ctx.beginPath();ctx.arc(540+p.lon*3,270-p.lat*3,7,0,2*Math.PI);
    ctx.fillStyle="#ffcb74";ctx.fill();ctx.strokeStyle="white";ctx.lineWidth=2;ctx.stroke();
  }
}

async function showPassport(onlyBadges=false,collection=null) {
  const entries=collection?.entries||history.filter(h=>!h.sample);
  reviewDialog("Ski passport",'<p id="passport-load">Reading saved ski days…</p>');
  const status=dialog.querySelector("#passport-load");
  if (!entries.length && !onlyBadges) {status.textContent="Save a ski day to start collecting stamps.";return;}
  const world=await passportCountries();
  const dna=new SkiProfile(),days=new Set();
  let firstDay;
  const ranges=new Map(),countries=new Map(),resorts=new Map(),pistes=new Map(),peaks=new Map(),visits=[];
  const stamp=(group,name,item)=>{if (!group.has(name)) group.set(name,{id:item.id,start:item.start});};
  for (const entry of entries.slice().sort((a,b)=>a.start-b.start)) {
    if (!status.isConnected || !dialog.open) return;
    const item=openSession(entry);
    if (!item?.path?.length) continue;
    const {points,parts}=RouteReview.route(item);
    const fixes=points.filter(p=>validFix(p)&&p.mode==="ski"&&!p.split);
    if (!fixes.length) continue;
    firstDay??=item.start;
    days.add(new Date(item.start).toDateString());
    visits.push(fixes[Math.floor(fixes.length/2)]);
    const votes=new Map(),rangeVotes=new Map();
    for (let i=0;i<fixes.length;i+=Math.max(1,Math.floor(fixes.length/90))) {
      const range=countryAt(skiRanges,fixes[i]);
      if(range) rangeVotes.set(range,1+(rangeVotes.get(range)||0));
      const country=countryAt(world,fixes[i]);
      if (country) votes.set(country,1+(votes.get(country)||0));
    }
    for(const [range,count] of rangeVotes) if(count>=3) stamp(ranges,range,item);
    for (const [country,count] of votes) if (count>=Math.min(3,fixes.length)) stamp(countries,country,item);
    const packs=(await installedPacks(fixes)).filter(Boolean);
    const matches=matchTrips(item,packs);
    for (const trip of parts) {
      if (trip.kind!=="ski") continue;
      const match=matches.get(trip);
      dna.add(points,trip,match);
      if (!match?.pistes.length) continue;
      const area=match.map.pack.name;
      stamp(resorts,area,item);
      for (const [track] of match.pistes) stamp(pistes,area+" · "+SkiMaps.describe(track),item);
    }
    for (const pack of packs) {
      const projection=Terrain.projection(pack,[]);
      const summits=pack.labels.filter(l=>l.kind==="peak"&&l.name);
      if (!summits.length) continue;
      const nearby=new Map();
      for (const p of points) {
        if (!validFix(p) || !Number.isFinite(p.alt) || p.split) continue;
        const [x,y]=projection.locate(p);
        for (const peak of summits) {
          if (Math.abs(x-peak.x)*projection.meters>100 || Math.hypot(x-peak.x,y-peak.y)*projection.meters>100) continue;
          if (+peak.height>0 && Math.abs(p.alt-Number(peak.height))>55) continue;
          const count=1+(nearby.get(peak)||0);
          nearby.set(peak,count);
          if (count===3) stamp(peaks,peak.name+(+peak.height>0?" · "+measured(+peak.height,"height"):""),item);
        }
      }
    }
    await waitFrame();
  }
  if (!status.isConnected || !dialog.open) return;
  const badges=badgeCollection(entries,{days,countries,ranges,resorts,pistes,peaks},recordsFor(collection?.entries||history));
  if(onlyBadges) return showCollection(badges,collection?.name);
  const earned=badges.filter(b=>b.earned).length;
  const print=(kind,name,visit,front=false)=>{
    const art=stampPrint(kind,name);
    return button(art.svg+'<b>'+Terrain.escape(name)+'</b><small>'+Terrain.escape(formatDate(visit.start))+'</small>',
      front?"entry-seal":"stamp illustrated","","record-open",'style="--ink:'+art.ink+'" data-id="'+Terrain.escape(visit.id)+'"');
  };
  const group=(title,rows)=>'<details class="journal"><summary>'+title+' · '+rows.size+'</summary>'+
    ([...rows].map(([name,visit])=>print(title,name,visit)).join("") || '<p>No stamps yet.</p>')+'</details>';
  const style=dna.card();
  const stamps=[["Countries",countries],["Resorts",resorts],["Mountain ranges",ranges],["Near peaks",peaks]]
    .flatMap(([kind,rows])=>[...rows].reverse().map(([name,visit])=>[kind,name,visit]));
  const featured=[];
  for(const stamp of stamps) if(!featured.some(s=>s[0]===stamp[0])) featured.push(stamp);
  for(const stamp of stamps) if(!featured.includes(stamp)) featured.push(stamp);
  const seal=featured.slice(0,2).map(([kind,name,visit])=>print(kind,name,visit,true)).join("");
  const counts=[[days.size,"Ski days"],[countries.size,"Countries"],[resorts.size,"Resorts"]];
  const cover='<article class="passport-cover"><header>Ridgeline <span>Alpine series</span></header>'+
    '<svg class="passport-crest" aria-hidden="true" viewBox="0 0 128 94" stroke="currentColor" fill="none" stroke-width="1.4">'+
    '<circle cx="64" cy="45" r="41"/><circle cx="64" cy="45" r="37" stroke-dasharray="1 3"/>'+
    '<path d="M25 57 49 25 62 43 75 20 103 58M37 41l10-4 5 5 5-6M64 39l9-5 5 6 6-5M20 61q22-11 44 0t44 0M31 68q16-10 33 0t33 0" stroke-width="2.3" stroke-linejoin="round"/>'+
    '<path d="M5 45h14m-7-7v14m97-7h14m-7-7v14M64 9v8m-4-4h8"/></svg>'+
    '<h3>Ski passport</h3><div class="pass-style">'+dna.style+'</div>'+
    '<div class="pass-counts">'+counts.map(([n,k])=>'<div><b>'+n+'</b>'+k+'</div>').join("")+'</div></article>'+
    (firstDay?'<section class="passport-page"><div>First tracks · '+Terrain.escape(formatDate(firstDay))+'</div>'+
      (seal?'<div class="entry-stamps">'+seal+'</div>':'')+'</section>':'<p>Record a downhill run to collect your first stamp.</p>');
  reviewDialog(collection?"Holiday passport":"My passport",cover+
    '<div class="pass-actions"><button class="secondary" id="pass-badges">'+icon("runs")+'Badges · '+earned+'/'+badges.length+'</button>'+
    (firstDay?'<button class="primary" id="pass-share">'+icon("share")+'Share passport</button>':'')+'</div>'+'<details class="passport-more"><summary>Expanded view</summary>'+
    style+'<div class="passport"><canvas width="1080" height="540" aria-label="World map of recorded ski days"></canvas>'+
    '</div>'+group("Mountain ranges",ranges)+
    group("Countries",countries)+group("Resorts",resorts)+group("Pistes",pistes)+group("Near peaks",peaks)+
    '<p class="page-copy">Tap a stamp for its first session. Download resort maps for piste matches and peaks within 100 m. Country and range estimates use Natural Earth data. Overlapping map areas can have different names.</p></details>');
  dialog.querySelector("#pass-badges").onclick=()=>showCollection(badges,collection?.name);
  const share=dialog.querySelector("#pass-share");
  if(share) share.onclick=()=>sharePassport({counts,firstDay,earned,style:dna.style,stamps:featured});
  passportGlobe(dialog.querySelector("canvas"),world,countries,visits);
}

// Aggregate runs while the passport already has each full recording in memory.
class SkiProfile {
  speeds=[];
  grades=new Map();
  turns=0;
  turnMeters=0;
  slopeSum=0;
  slopeMeters=0;
  add(points,run,match) {
    let length=0,time=0;
    for(let i=run.from+1;i<=run.to;i++){
      const a=points[i-1],b=points[i],d=b.d-a.d,dt=(b.t-a.t)/1000;
      if(b.split||b.mode!=="ski"||d<=0||d>100||dt<=0||d/dt<1||d/dt>58) continue;
      length+=d;time+=dt;
      if(Number.isFinite(b.slope)){this.slopeSum+=d*b.slope;this.slopeMeters+=d;}
      if(b.speed>=2.5&&dt<=5&&validFix(a)&&validFix(b)) this.turnMeters+=d;
    }
    if(time>=7) this.speeds.push(length/time);
    this.turns+=turnsForRun(points,run).length;
    for(const [track,evidence] of match?.pistes||[]){
      const grade=gradeRank.get(track.difficulty);
      if(grade!=null) this.grades.set(grade,(this.grades.get(grade)||0)+evidence.distance);
    }
  }
  card(){
    const speeds=this.speeds.sort((a,b)=>a-b),n=speeds.length;
    const median=n?(speeds[Math.floor(n/2)]+speeds[Math.floor((n-1)/2)])/2:null;
    const steady=n>=3?speeds.filter(v=>Math.abs(v-median)<=median*.2).length/n:null;
    const pitch=this.slopeMeters?this.slopeSum/this.slopeMeters:null;
    const density=this.turnMeters>=200?1000*this.turns/this.turnMeters:null;
    const [grade]=[...this.grades].sort((a,b)=>b[1]-a[1])[0]||[];
    const style=this.style=n<3?"Finding your rhythm":density>=18?"Turn seeker":pitch>=19||grade===3?"Steep terrain fan":
      median>=9?"Speedster":steady>=.8?"Steady cruiser":"Explorer";
    return '<details class="journal dna"><summary>Skiing DNA · '+style+'</summary>'+
      '<dl class="trip-details">'+tripField("Typical speed",measured(median,"speed"))+
      tripField(settings.imperial?"Turns / mi":"Turns / km",density==null?"—":(density*(settings.imperial?1.609344:1)).toFixed(1))+
      tripField("Mean pitch",pitch==null?"—":pitch.toFixed(1)+"°")+
      tripField("Consistency",steady==null?"—":Math.round(steady*100)+"%")+
      tripField("Most skied",["Green","Blue","Red","Black"][grade]||"Unrated")+
      tripField("Runs sampled",n)+'</dl><p>'+ (n<3?"Record three qualifying runs for a style. ":"")+
      'Consistency counts runs within 20% of your median moving speed. Pitch and turns are GPS estimates. Difficulty uses matched distance on downloaded maps. This is a playful profile, not a skill rating.</p></details>';
  }
}

function timelineRows(points,parts,matches) {
  const legs=points.map((p,i)=>({kind:p.split?"Gap":p.mode==="ski"?"Skiing":p.mode==="lift"?"Uphill":"Other movement"}));
  for(const trip of parts){
    const info=matches.get(trip);
    const name=trip.kind==="ski"?info?.pistes?.[0]?.[0]:info?.track;
    const row={kind:tripName(trip),trip,place:name?SkiMaps.describe(name):""};
    for(let i=trip.from+1;i<=trip.to;i++) if(!points[i].split &&
        (trip.kind==="lift"?points[i].mode!=="ski":points[i].mode!=="lift")) legs[i]=row;
    if(info?.wait){
      const queue={kind:"Estimated queue",place:row.place};
      for(let i=trip.from;i>0&&points[i].t>points[trip.from].t-info.wait*1000&&!points[i].split;i--) legs[i]=queue;
    }
  }
  // Only infer a stop from continuous, slow fixes. Never infer lunch from a gap.
  const slow=i=>{
    const a=points[i-1],b=points[i];
    return !b.split&&legs[i].kind!=="Estimated queue"&&b.mode!=="lift"&&
      (b.speed??0)<1.1&&b.d-a.d<1.1*(b.t-a.t)/1000;
  };
  for(let i=1;i<points.length;){
    if(!slow(i)){i++;continue;}
    const start=i-1;
    while(i<points.length&&slow(i)) i++;
    const duration=points[i-1].t-points[start].t;
    if(duration<60000) continue;
    const hour=new Date(points[start].t).getHours();
    const stop={kind:duration>=900000&&hour>=11&&hour<15?"Possible lunch stop":"Break"};
    for(let j=start+1;j<i;j++) legs[j]=stop;
  }
  const rows=[];
  for(let i=1;i<points.length;i++){
    const prev=rows.at(-1),leg=legs[i];
    if(prev&&prev.kind===leg.kind&&prev.place===leg.place) prev.end=points[i];
    else rows.push({...leg,start:points[i-1],end:points[i]});
  }
  return rows;
}

async function dayTimeline(item){
  reviewDialog("Day timeline",'<div id="day-rows">Reading recordings…</div>');
  const host=dialog.querySelector("#day-rows");
  const day=t=>new Date(t).toDateString();
  const entries=history.filter(e=>!e.sample&&day(e.start)===day(item.start)).sort((a,b)=>a.start-b.start);
  const events=[];
  let last;
  for(const entry of entries){
    const session=entry.id===item.id?item:openSession(entry);
    const {points,parts}=RouteReview.route(session);
    if(points.length<2) continue;
    const packs=await installedPacks(points);
    if(!host.isConnected||!dialog.open) return;
    if(last&&points[0].t>last.t) events.push({start:last,end:points[0],kind:"Between recordings"});
    for(const row of timelineRows(points,parts,matchTrips(session,packs))) events.push({...row,id:entry.id});
    if(!last||last.t<points.at(-1).t) last=points.at(-1);
    await waitFrame();
  }
  const clock=new Intl.DateTimeFormat(undefined,{hour:"2-digit",minute:"2-digit",second:"2-digit"});
  host.innerHTML='<p>'+formatDate(item.start)+' · '+entries.length+(entries.length===1?" session":" sessions")+"</p>"+
    (events.sort((a,b)=>a.start.t-b.start.t).map(row=>{
      const {kind,start,end,trip,id}=row;
      const gap=kind==="Gap"||kind==="Between recordings";
      const place=row.place||(!gap&&validFix(start)?start.lat.toFixed(4)+", "+start.lon.toFixed(4):"");
      const content='<span>'+clock.format(start.t)+' – '+clock.format(end.t)+'</span><b>'+kind+'</b>'+
        '<small>'+timeLabel((end.t-start.t)/1000)+(!gap&&end.d>start.d?" · "+measured(end.d-start.d,"distance"):"")+'</small>'+
        (place?'<small>'+Terrain.escape(place)+'</small>':"");
      return trip?.kind==="ski"?button(content,"day-event","","record-open",'data-id="'+Terrain.escape(id)+'" data-run="'+trip.number+'"'):
        '<div class="day-event">'+content+'</div>';
    }).join("")||'<p>No timed route available.</p>')+
    '<p class="page-copy">Tap a run for details. Breaks require a minute of slow movement. Lunch and mapped lift queues are estimates. Gaps have no continuous GPS coverage.</p>';
}
