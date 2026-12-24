"use strict";

const toolMap = new Terrain.Viewport();
let liveTimer, flightView, flightResize;
const validFix = p => Number.isFinite(p?.lat) && Number.isFinite(p.lon);
const insidePack = (pack, p) => validFix(p) && p.lon >= pack.bounds[0] && p.lon <= pack.bounds[2] &&
  p.lat >= pack.bounds[1] && p.lat <= pack.bounds[3];
const gradeRank = new Map([["novice",0],["easy",1],["intermediate",2],["advanced",3],["expert",3]]);
const toolText = Terrain.escape;
const waitFrame = () => new Promise(resolve => setTimeout(resolve, 0));

function clearExplore() {
  clearInterval(liveTimer);
  toolMap.detach();
  if (flightView) {
    stopReplay();
    setPlaybackButton();
    flightResize?.disconnect();
    flightResize = null;
    flightView.dispose?.();
    flightView = null;
  }
}
dialog.addEventListener("close", () => { if (!dialog.open) clearExplore(); });

function toolPanel(title, html) {
  clearExplore();
  reviewDialog(title, '<section class="explore-body">' + html + '</section>');
  dialog.scrollTop = 0;
  return dialog.querySelector(".explore-body");
}

function exploreMenu() {
  stopReplay();
  setPlaybackButton();
  const options = [["directions","gps","Navigate","Plan a route between pistes and lifts"],
    ["heat","map","Ski heatmap","See where you ski most often"],
    ["flight","play","3D replay","Follow your route over the mountains"],
    ["difficulty","slope","Piste difficulty","Distance and time by rating"]];
  toolPanel("Map tools", options.map(([key,glyph,name,copy]) =>
    button('<span><b>' + name + '</b><small>' + copy + '</small></span>' + icon("chevron"),
      "secondary explore-link", glyph, key)).join(""));
}

function exploreAction(action, item, control) {
  const commands = { explore: exploreMenu, directions: () => withTerrain("directions"),
    flight: () => withTerrain("flight"), heat: () => heatmap(),
    difficulty: () => difficultyStats(), "difficulty-day": () => difficultyStats(item),
    "grid-fetch": () => {
      control.disabled = true;
      control.textContent = "Downloading elevations…";
      android.addElevation(mapArea);
    }
  };
  if (!Object.hasOwn(commands,action)) return false;
  Promise.resolve(commands[action]()).catch(() => toolPanel("Map tools","<p>Could not read the selected route or offline area.</p>"));
  return true;
}

async function withTerrain(mode) {
  const id = mapArea;
  const panel = toolPanel(mode === "flight" ? "3D replay" : "Navigate", '<p>Loading offline terrain…</p>');
  panel.dataset.terrain = mode;
  panel.dataset.area = id;
  let pack = mapCache.get(id);
  if (!pack) {
    const raw = android?.mapPack ? JSON.parse(android.mapPack(id)) : await (await fetch("maps/faschina.json")).json();
    pack = Terrain.validate(raw);
    mapCache.set(id, pack);
  }
  if (!panel.isConnected || !dialog.open) return;
  if (!Array.isArray(pack.dem) || pack.dem.length !== 141*141 || !pack.dem.every(h => Number.isFinite(h) && Math.abs(h)<10000)) {
    const canFetch = android?.addElevation && mapJobsState.download?.state !== "working";
    panel.innerHTML = '<p>This area needs elevation data. Keep your saved plan and add the heights online.</p>' +
      (canFetch ? button("Download elevations","primary","download","grid-fetch") : '<p>Finish downloading the region first.</p>');
    return;
  }
  if (mode === "flight") startFlight(panel, pack);
  else routePlanner(panel, pack);
}

function elevationEvent(event) {
  if (typeof event !== "string" || !event.startsWith("elevation-")) return false;
  const panel = dialog.querySelector("[data-terrain]");
  if (event === "elevation-error") {
    notify("Elevation download failed. Check your connection.");
    const retry = dialog.querySelector('[data-action="grid-fetch"]');
    if (retry) { retry.disabled = false; retry.textContent = "Try again"; }
  } else {
    const id = event.split(":")[1];
    invalidateTerrain(id);
    if (dialog.open && panel?.dataset.area === id && mapArea === id) exploreAction(panel.dataset.terrain);
    else notify("Elevation data saved.");
  }
  return true;
}

function ground(pack, x, y) {
  const u = Math.max(0, Math.min(139.9999, x / pack.width * 140));
  const v = Math.max(0, Math.min(139.9999, y / pack.height * 140));
  const i = Math.floor(u), j = Math.floor(v), k = i + j*141, h = pack.dem;
  const row = a => h[a] + (u-i)*(h[a+1]-h[a]);
  return row(k) + (v-j)*(row(k+141)-row(k));
}

async function difficultyStats(single) {
  const panel = toolPanel("Piste difficulty","<p>Matching downhill GPS points…</p>");
  const entries = single ? [single] : history.filter(e=>!e.sample);
  const maps = (await installedPacks()).filter(Boolean).map(pack=>pisteMatcher(pack,true));
  const totals = Array.from({length:5},()=>({m:0,s:0}));
  for (const entry of entries) {
    if (!panel.isConnected || !dialog.open) return;
    const {points} = RouteReview.route(single || openSession(entry));
    for (let i=1;i<points.length;i++) {
      const a=points[i-1], b=points[i], d=b.d-a.d;
      if (b.split || b.mode!=="ski" || !(d>0)) continue;
      const grades = new Set();
      if (validFix(a) && validFix(b) && d<=100) for (const map of maps) {
        const match = map.match(a,b);
        if (match.track) grades.add(gradeRank.get(match.track.difficulty) ?? 4);
      }
      const total=totals[grades.size===1 ? [...grades][0] : 4];
      total.m+=d;
      total.s+=(b.t-a.t)/1000;
    }
    await waitFrame();
  }
  const sum=totals.reduce((n,t)=>n+t.m,0);
  const labels=["Green · novice","Blue · easy","Red · intermediate","Black · advanced / expert","Unrated or unmatched"];
  const colors=["#54cf99","#60adff","#ff7179","#141725","#99aaba"];
  panel.innerHTML = sum ? '<p>' + (single ? formatDate(single.start) : "All saved sessions") + ' · ' + measured(sum,"distance") + ' downhill</p>' +
    totals.map(({m,s},i)=>'<div class="grade-line"><b>'+labels[i]+'</b><strong>'+Math.round(m/sum*100)+'%</strong>' +
    '<div><i style="width:'+m/sum*100+'%;background:'+colors[i]+'"></i></div><span>'+measured(m,"distance")+'</span><span>'+timeLabel(Math.round(s))+'</span></div>').join("") +
    '<p>Estimated from moving downhill segments and downloaded piste ratings. Colours use European conventions. Missing maps, GPS uncertainty and ungraded trails can leave distance unmatched.</p>' :
    '<p>Record a downhill session to see your breakdown.</p>';
}

// Reuse the regular map projection and gestures. Keep tool controls local to this dialog.
function mountToolMap(host,pack,points,key,network,onPick) {
  toolMap.detach();
  host.innerHTML=toolMap.create(pack,points,key,settings.imperial,[],false,false,null,network ? {network,chosen:-1}:null);
  host.querySelectorAll(".map-expand,.map-center,.map-notice").forEach(el=>el.remove());
  for(const btn of host.querySelectorAll(".map-zoom button")) {
    const action=btn.dataset.action;
    btn.removeAttribute("data-action");
    btn.onclick=()=>action==="map-fit"?toolMap.reset():toolMap.zoom(action==="map-zoom-in"?.7:1.43);
  }
  const course=host.querySelector("[data-map-course]");
  course.replaceChildren();
  toolMap.bind(host.querySelector(".map-viewport"),onPick);
  return course;
}

async function heatmap() {
  const panel=toolPanel("Ski heatmap","<p>Combining saved descents…</p>");
  const tracks=[];
  for(const entry of history.filter(e=>!e.sample)) {
    if (!panel.isConnected || !dialog.open) return;
    const {points}=RouteReview.route(openSession(entry));
    const edges=[];
    let lap=0;
    for(let i=1;i<points.length;i++) {
      const a=points[i-1],b=points[i];
      if(b.split||b.mode==="lift") lap++;
      if (!b.split && b.mode==="ski" && b.d>a.d && validFix(a) && validFix(b)) edges.push([a,b,lap]);
    }
    if(edges.length) tracks.push({edges,day:new Date(entry.start).toDateString(),winter:season(entry.start)});
    await waitFrame();
  }
  if(!tracks.length) {panel.innerHTML="<p>Save a session with downhill GPS points to build your heatmap.</p>";return;}
  const packs=(await installedPacks()).filter(Boolean);
  if (!panel.isConnected || !dialog.open) return;
  const winters=[...new Set(tracks.map(t=>t.winter))].sort().reverse();
  panel.innerHTML='<div class="heat-controls"><select aria-label="Heatmap area"><option value="-1">All areas</option>'+
    packs.map((p,i)=>'<option value="'+i+'">'+toolText(p.name)+'</option>').join("")+'</select>'+
    '<select aria-label="Season"><option value="">All seasons</option>'+winters.map(w=>'<option>'+w+'</option>').join("")+'</select>'+
    '<select aria-label="Count by"><option value="passes">Passes</option><option value="days">Ski days</option></select></div>'+
    '<div class="tool-geo"></div><p class="heat-info"></p><div class="heat-scale"></div><div class="heat-pistes"></div>'+
    '<p>Blue to red shows repeats in 25 m cells. Lifts and gaps are excluded. All areas uses saved maps only. Pick one area for favourite pistes and grey lines where there’s no confident match.</p>';
  const [select,winter,countBy]=panel.querySelectorAll("select");
  function paint() {
    const pack=packs[+select.value], days=countBy.value==="days";
    const visible=tracks.filter(t=>!winter.value||winter.value===t.winter).map(({edges,day})=>({
      day,edges:pack?edges.filter(([a,b])=>insidePack(pack,a)&&insidePack(pack,b)):edges
    })).filter(t=>t.edges.length);
    const origin=visible[0]?.edges[0][0];
    const layer=mountToolMap(panel.querySelector(".tool-geo"),pack,origin?[origin]:[],"heat"+select.value+winter.value);
    if(!pack) toolMap.setAtlas(packs);
    const proj=toolMap.project;
    const bins=new Map(), rank=new Map(),fit=[];
    const matcher=pack?.skiTracks?.length?pisteMatcher(pack,true):null;
    const seenDays=new Map();
    for(const {edges,day} of visible) {
      if(!seenDays.has(day)) seenDays.set(day,new Set());
      const visited=seenDays.get(day);
      let prior,pass=new Set();
      for(const [a,b,lap] of edges) {
        if(prior!==lap) pass=new Set();
        const [x,y]=proj.locate(a),[u,v]=proj.locate(b);
        fit.push([x,y],[u,v]);
        const d=b.d-a.d;
        const track=d<=100&&matcher?.match(a,b).track;
        if(track) {
          const result=rank.get(track)||{meters:0,fixes:0};
          result.meters+=d;result.fixes++;rank.set(track,result);
        }
        const n=Math.min(100,Math.max(1,Math.ceil(Math.hypot(u-x,v-y)*proj.meters/12)));
        for(let i=0;i<n;i++) {
          const X=x+(u-x)*i/n,Y=y+(v-y)*i/n;
          const key=Math.floor(X*proj.meters/25)+","+Math.floor(Y*proj.meters/25);
          const bin=bins.get(key)||{count:0,path:""};
          const seen=days?visited:pass;
          if(!seen.has(key)) {bin.count++;seen.add(key);}
          bin.path+='M'+X.toFixed(2)+','+Y.toFixed(2)+'l'+((u-x)/n).toFixed(2)+','+((v-y)/n).toFixed(2);
          bins.set(key,bin);
        }
        prior=lap;
      }
    }
    const paths=["","","",""];
    for(const {count,path} of bins.values()) paths[count>=5?3:count>=3?2:count>=2?1:0]+=path;
    const ranked=[...rank].filter(([,r])=>r.meters>=60&&r.fixes>=3).sort((a,b)=>b[1].meters-a[1].meters);
    const skied=new Set(ranked.map(([t])=>t));
    const remaining=matcher?skiMapNetwork(pack).items.filter(t=>t.kind==="piste"&&!skied.has(t)):[];
    const grey=remaining.flatMap(t=>t.segments.map(s=>s.path)).join(" ");
    layer.innerHTML=(grey?'<path d="'+grey+'" stroke="#657384" opacity=".65" stroke-width="2" fill="none" vector-effect="non-scaling-stroke"/>':"")+
      paths.map((d,i)=>d?'<path d="'+d+'" stroke="'+["#478fff","#00d8ba","#ffb433","#ff394f"][i]+'" stroke-width="'+(3+i)+'" stroke-linecap="round" fill="none" vector-effect="non-scaling-stroke"/>':"").join("");
    if(fit.length) {toolMap.framePoints=fit;toolMap.needsFit=true;toolMap.resize();}
    panel.querySelector(".heat-info").textContent=visible.length+(visible.length===1?" session":" sessions")+" · "+seenDays.size+(seenDays.size===1?" day":" days")+" · 1 / 2 / 3–4 / 5+ "+countBy.value+(packs.length?" · © OpenStreetMap contributors · Mapzen":"");
    panel.querySelector(".heat-pistes").innerHTML=matcher?'<details class="journal"><summary>Favourite pistes · '+skied.size+' matched</summary>'+
      ranked.slice(0,5).map(([track,r])=>'<div class="lift-row"><span>'+toolText(SkiMaps.describe(track))+'</span><b>'+measured(r.meters,"distance")+'</b></div>').join("")+
      '<p>Ranked by estimated distance. '+remaining.length+' mapped pistes without a match of at least 60 m and three fixes in this selection.</p></details>':"";
  }
  select.onchange=winter.onchange=countBy.onchange=paint;
  paint();
}

// Graph nodes are shared mapped vertices, never arbitrary line crossings.
// A lift is one directed edge, so boarding halfway along a cable is impossible.
function skiGraph(pack, maxGrade, transfers) {
  const projection=Terrain.projection(pack,[]), meters=projection.meters;
  const nodes=new Map(), stops=[], ends=new Set(), network=skiMapNetwork(pack);
  function node(xy) {
    const key=xy.join(",");
    if (!nodes.has(key)) nodes.set(key,{xy,edges:[],key});
    return nodes.get(key);
  }
  const distance=(a,b)=>Math.hypot(a[0]-b[0],a[1]-b[1])*meters;
  function connect(a,b,track,shape=[a.xy,b.xy]) {
    const length=shape.reduce((s,p,i)=>i?s+distance(shape[i-1],p):0,0);
    if(length>0) a.edges.push({from:a,to:b,track,shape,length});
  }
  for(const track of network.items) {
    const rank=gradeRank.get(track.difficulty);
    if(track.kind!=="lift" && (rank>maxGrade || (rank==null && (track.kind!=="connection" || track.difficulty)))) continue;
    const lift=track.kind==="lift";
    for(const segment of track.segments) {
      const coords=segment.coordinates.slice();
      const inBounds=([x,y])=>x>=0 && y>=0 && x<=pack.width && y<=pack.height;
      if(lift && !coords.every(inBounds)) continue;
      const delta=ground(pack,...coords.at(-1))-ground(pack,...coords[0]);
      if ((lift && delta<0) || (!lift && delta>0)) coords.reverse();
      if(lift) connect(node(coords[0]),node(coords.at(-1)),track,coords);
      else for(let j=1;j<coords.length;j++) {
        if(!inBounds(coords[j-1])||!inBounds(coords[j])) continue;
        const a=node(coords[j-1]),b=node(coords[j]);
        connect(a,b,track);
        if(track.kind==="connection" && Math.abs(delta)<4) connect(b,a,track);
      }
      for(const [index,xy] of [coords[0],coords.at(-1)].entries()) {
        if(!inBounds(xy)) continue;
        const n=node(xy);
        ends.add(n);
        if(!track.name&&!track.ref) continue;
        const label=SkiMaps.describe(track)+" · "+(lift?(index?"top":"base"):(index?"finish":"start"));
        stops.push({n,label,lift});
      }
    }
  }
  if(transfers) {
    const cells=new Map(),size=35/meters;
    for(const n of ends) {
      const [x,y]=n.xy.map(v=>Math.floor(v/size));
      for(let i=x-1;i<=x+1;i++) for(let j=y-1;j<=y+1;j++) for(const other of cells.get(i+","+j)||[]) {
        if(distance(n.xy,other.xy)>35 || Math.abs(ground(pack,...n.xy)-ground(pack,...other.xy))>5) continue;
        connect(n,other,null);connect(other,n,null);
      }
      if(!cells.has(x+","+y)) cells.set(x+","+y,[]);
      cells.get(x+","+y).push(n);
    }
  }
  stops.sort((a,b)=>Number(b.lift)-Number(a.lift));
  // A named run may be split into many ways at intersections. Offer its
  // highest start and lowest finish, leaving other nodes selectable by tap.
  const byName=new Map();
  for(const stop of stops) {
    const current=byName.get(stop.label);
    const high=stop.label.endsWith("start")||stop.label.endsWith("top");
    if(!current || (ground(pack,...stop.n.xy)-ground(pack,...current.n.xy))*(high?1:-1)>0)
      byName.set(stop.label,stop);
  }
  stops.splice(0,stops.length,...byName.values());
  return {nodes,stops,projection,distance,network};
}

function skiPath(start,goal) {
  const cost=new Map([[start,0]]), prev=new Map(),queue=[start];
  while(queue.length) {
    let best=0;
    for(let i=1;i<queue.length;i++) if(cost.get(queue[i])<cost.get(queue[best])) best=i;
    const n=queue.splice(best,1)[0];
    if(n===goal) {
      const path=[];
      for(let v=n;v!==start;v=prev.get(v).from) path.push(prev.get(v));
      return path.reverse();
    }
    for(const edge of n.edges) {
      const next=cost.get(n)+edge.length+(edge.track?0:500);
      if(next>=(cost.get(edge.to)??Infinity)) continue;
      if(!cost.has(edge.to)) queue.push(edge.to);
      cost.set(edge.to,next); prev.set(edge.to,edge);
    }
  }
  return null;
}

function routePlanner(panel,pack) {
  panel.innerHTML='<p>'+toolText(pack.name)+' · Estimated routes only. Check signs, terrain and closures. No live lift status.</p>'+
    '<div class="plan-fields"><label>Maximum difficulty<select id="rating"><option value="1">Blue</option><option value="2">Red</option><option value="3">Black</option></select></label>'+
    '<label>From<select id="origin"></select></label><label>To<select id="target"></select></label></div>'+
    '<label class="walk"><input type="checkbox"> Include possible transfers up to 35 m (unverified)</label>'+
    '<p>Tap the map to set the nearest route point as your destination.</p><div class="tool-geo"></div><div class="directions" role="status"></div><p>© OpenStreetMap contributors · Mapzen. Directions use estimated elevations and mapped connections. Unknown pistes are excluded.</p>';
  const [grade,from,to]=panel.querySelectorAll("select"), walk=panel.querySelector("input"), info=panel.querySelector(".directions");
  let graph,layer,prior;
  function update(force=false) {
    const dest=graph.nodes.get(to.value);
    let source=graph.nodes.get(from.value),fix=null;
    const live=from.value==="live";
    if(live) {
      const last=active.path.at(-1);
      if(validFix(last) && Math.abs(Date.now()-last.t)<30000 && !["idle","paused"].includes(active.status)) {
        fix=graph.projection.locate(last);
        let nearest=40;
        for(const n of graph.nodes.values()) {
          const d=graph.distance(n.xy,fix);
          if(d<nearest && n.edges.length) {source=n;nearest=d;}
        }
      }
    }
    toolMap.showReplay(fix?active.path.at(-1):null);
    if(!force && source && source===prior) return;
    prior=source;
    layer.replaceChildren();
    if(dest) layer.innerHTML='<circle cx="'+dest.xy[0]+'" cy="'+dest.xy[1]+'" r="5" stroke="white" fill="#df2341"/>';
    if(!dest) {info.textContent="No named stops for this rating. Try a different area or rating.";return;}
    if(!source) {info.textContent=fix?"No mapped route start within 40 m. Choose a start manually.":"Start tracking on Track for live guidance, or choose a starting point.";return;}
    const path=skiPath(source,dest);
    if(force && path?.length) {
      // Frame the selected route once. A live update must not undo manual pan/zoom.
      toolMap.framePoints=path.flatMap(edge=>edge.shape);
      toolMap.needsFit=true;
      toolMap.resize();
    }
    const dot=(node,color)=>'<circle cx="'+node.xy[0]+'" cy="'+node.xy[1]+'" r="0.1" stroke="'+color+'" stroke-width="13" vector-effect="non-scaling-stroke"/>';
    const legs=[];
    for(const edge of path||[]) {
      if(legs.at(-1)?.track!==edge.track || !legs.length) legs.push({track:edge.track,m:0,points:[]});
      const leg=legs.at(-1);
      leg.m+=edge.length; leg.points.push(...edge.shape);
    }
    layer.innerHTML=legs.map(leg=>'<polyline points="'+leg.points.join(" ")+'" fill="none" stroke="'+(leg.track?"#00a4ae":"#ed680f")+'" stroke-width="6" vector-effect="non-scaling-stroke" '+(leg.track?"":'stroke-dasharray="4 5"')+'/>').join("")+dot(source,"#155fee")+dot(dest,"#df2341");
    info.innerHTML=!path?"No connected route found at this rating. Check your start and destination." :
      !legs.length?"Start and destination coincide." :
      '<b>'+measured(legs.reduce((s,l)=>s+l.m,0),"distance")+' · '+(live?"Live route":"Planned route")+'</b><ol>'+
      legs.map(leg=>'<li>'+toolText(leg.track?SkiMaps.describe(leg.track):"Unverified gap · check locally")+' · '+measured(leg.m,"height")+'</li>').join("")+'</ol>';
  }
  function configure() {
    const [a,b]=[from.value,to.value];
    graph=skiGraph(pack,+grade.value,walk.checked);
    const opts=graph.stops.map(s=>'<option value="'+s.n.key+'">'+toolText(s.label)+'</option>').join("");
    from.innerHTML='<option value="live">Live GPS</option>'+opts;
    to.innerHTML=opts;
    if(graph.stops.some(s=>s.n.key===a)) from.value=a;
    if(graph.stops.some(s=>s.n.key===b)) to.value=b;
    layer=mountToolMap(panel.querySelector(".tool-geo"),pack,[],"guide"+mapArea,graph.network,(x,y)=>{
      if(x==null) return;
      const pt=new DOMPoint(x,y).matrixTransform(toolMap.drawing.getScreenCTM().inverse());
      let best,limit=toolMap.camera.width*25/toolMap.drawing.clientWidth;
      for(const node of graph.nodes.values()) {
        const d=Math.hypot(node.xy[0]-pt.x,node.xy[1]-pt.y);
        if(d<limit) {best=node;limit=d;}
      }
      if(!best) {info.textContent="Tap closer to a mapped route.";return;}
      to.querySelector("[data-tapped]")?.remove();
      if (![...to.options].some(o=>o.value===best.key)) {
        const option=new Option("Map point · "+measured(ground(pack,...best.xy),"height"),best.key);
        option.dataset.tapped="true";
        to.add(option);
      }
      to.value=best.key;
      update(true);
    });
    toolMap.hasOverlay=true;
    update(true);
  }
  grade.onchange=walk.onchange=configure;
  from.onchange=to.onchange=()=>update(true);
  configure();
  liveTimer=setInterval(()=>{if(dialog.open&&panel.isConnected&&from.value==="live")update();},1500);
}
