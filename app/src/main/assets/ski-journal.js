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

async function showPassport() {
  const entries=history.filter(h=>!h.sample);
  reviewDialog("Ski passport",'<p id="passport-load">Reading saved ski days…</p>');
  const status=dialog.querySelector("#passport-load");
  if (!entries.length) {status.textContent="Save a ski day to start collecting stamps.";return;}
  const world=await passportCountries();
  const countries=new Map(),resorts=new Map(),pistes=new Map(),peaks=new Map(),visits=[];
  const stamp=(group,name,item)=>{if (!group.has(name)) group.set(name,{id:item.id,start:item.start});};
  for (const entry of entries.slice().sort((a,b)=>a.start-b.start)) {
    if (!status.isConnected || !dialog.open) return;
    const item=openSession(entry);
    if (!item?.path?.length) continue;
    const {points,parts}=RouteReview.route(item);
    const fixes=points.filter(p=>validFix(p)&&p.mode==="ski"&&!p.split);
    if (!fixes.length) continue;
    visits.push(fixes[Math.floor(fixes.length/2)]);
    const votes=new Map();
    for (let i=0;i<fixes.length;i+=Math.max(1,Math.floor(fixes.length/90))) {
      const country=countryAt(world,fixes[i]);
      if (country) votes.set(country,1+(votes.get(country)||0));
    }
    for (const [country,count] of votes) if (count>=Math.min(3,fixes.length)) stamp(countries,country,item);
    const packs=(await installedPacks(fixes)).filter(Boolean);
    const matches=matchTrips(item,packs);
    for (const trip of parts) {
      if (trip.kind!=="ski") continue;
      const match=matches.get(trip);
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
  const group=(title,rows)=>'<details class="journal"><summary>'+title+' · '+rows.size+'</summary>'+
    ([...rows].map(([name,visit])=>button(Terrain.escape(name)+'<small>'+Terrain.escape(formatDate(visit.start))+'</small>',
      "stamp","", "record-open",'data-id="'+Terrain.escape(visit.id)+'"')).join("") || '<p>No stamps yet.</p>')+'</details>';
  const badges=[[visits.length,"First tracks"],[countries.size>=2,"Across borders"],[resorts.size>=3,"Resort hopper"],
    [peaks.size,"Peak spotter"],[pistes.size>=10,"Ten pistes"]].filter(([earned])=>earned);
  reviewDialog("Ski passport",'<div class="passport"><canvas width="1080" height="540" aria-label="World map of recorded ski days"></canvas>'+
    '<div class="stamps">'+badges.map(([,text])=>'<span>'+icon("mountain")+text+'</span>').join("")+'</div></div>'+
    group("Countries",countries)+group("Resorts",resorts)+group("Pistes",pistes)+group("Near peaks",peaks)+
    '<p class="page-copy">Tap a stamp for its first session. Download resort maps for piste matches and peaks within 100 m. Border estimates use Natural Earth data. Overlapping map areas can have different names.</p>');
  passportGlobe(dialog.querySelector("canvas"),world,countries,visits);
}
