"use strict";

const liftIndex = new WeakMap();
const namedIndex = new WeakMap(), gradedIndex = new WeakMap();
const matchRadius = 30;

function pisteMatcher(pack, graded = false, lifts = false) {
  const pisteIndex = lifts ? liftIndex : graded ? gradedIndex : namedIndex;
  if (pisteIndex.has(pack)) return pisteIndex.get(pack);
  const projection = Terrain.projection(pack, []);
  const size = matchRadius / projection.meters;
  const cells = new Map();
  const cellKey = (x, y) => x + "," + y;
  const tracks = skiMapNetwork(pack).items.filter(track => track.kind === (lifts ? "lift" : "piste") && (graded || track.ref || track.name));
  for (const track of tracks) {
    for (const segment of track.segments) {
      for (let i = 1; i < segment.coordinates.length; i++) {
        const [ax, ay] = segment.coordinates[i - 1], [bx, by] = segment.coordinates[i];
        const dx = bx - ax, dy = by - ay, length = Math.hypot(dx, dy);
        // Ignore degenerate or out-of-area edges in imported map packs.
        if (!length || length / size > 200) continue;
        const edge = { track, ax, ay, dx, dy, length };
        const steps = Math.ceil(length / size);
        const occupied = new Set();
        for (let j = 0; j <= steps; j++) {
          const key = cellKey(Math.floor((ax + dx * j / steps) / size), Math.floor((ay + dy * j / steps) / size));
          if (occupied.has(key)) continue;
          occupied.add(key);
          if (!cells.has(key)) cells.set(key, []);
          cells.get(key).push(edge);
        }
      }
    }
  }

  function match(a, b) {
    const [ax, ay] = projection.locate(a), [bx, by] = projection.locate(b);
    const x = (ax + bx) / 2, y = (ay + by) / 2;
    if (x < 0 || y < 0 || x > pack.width || y > pack.height) return { inside: false };
    const dx = bx - ax, dy = by - ay, length = Math.hypot(dx, dy);
    if (!length) return { inside: true };
    const col = Math.floor(x / size), row = Math.floor(y / size);
    const byTrack = new Map();
    const inspected = new Set();
    for (let xx = col - 1; xx <= col + 1; xx++) {
      for (let yy = row - 1; yy <= row + 1; yy++) {
        for (const edge of cells.get(cellKey(xx, yy)) ?? []) {
          if (inspected.has(edge)) continue;
          inspected.add(edge);
          const alignment = Math.abs(dx * edge.dx + dy * edge.dy) / (length * edge.length);
          if (alignment < .72) continue;
          const fraction = Math.max(0, Math.min(1, ((x - edge.ax) * edge.dx + (y - edge.ay) * edge.dy) / edge.length ** 2));
          const distance = Math.hypot(x - edge.ax - edge.dx * fraction, y - edge.ay - edge.dy * fraction) * projection.meters;
          const score = distance + (1 - alignment) * 12;
          if (distance <= matchRadius && score < (byTrack.get(edge.track) ?? Infinity)) byTrack.set(edge.track, score);
        }
      }
    }
    const [best, alternative] = [...byTrack].sort((a, b) => a[1] - b[1]);
    return { inside: true, track: best && (!alternative || alternative[1] - best[1] >= 5) ? best[0] : null };
  }
  const matcher = { pack, match };
  pisteIndex.set(pack, matcher);
  return matcher;
}

function analyseRun(points, run, maps) {
  const results = [];
  for (const map of maps) {
    let covered = 0;
    const support = new Map();
    for (let i = run.from + 1; i <= run.to; i++) {
      const a = points[i - 1], b = points[i];
      if (b.split || b.mode !== "ski" || ![a.lat, a.lon, b.lat, b.lon].every(Number.isFinite)) continue;
      const distance = b.d - a.d;
      if (!(distance > 0) || distance > 100) continue;
      const matched = map.match(a, b);
      if (matched.inside) covered += distance;
      if (!matched.track) continue;
      const track = support.get(matched.track) ?? { distance: 0, fixes: 0 };
      track.distance += distance;
      track.fixes++;
      support.set(matched.track, track);
    }
    if (covered < Math.min(60, run.distance * .6)) continue;
    const pistes = [...support].filter(([, track]) => track.distance >= 60 && track.fixes >= 3);
    pistes.sort((a,b)=>b[1].distance-a[1].distance);
    const evidence = pistes.reduce((sum, [, track]) => sum + track.distance, 0);
    results.push({ map, covered, evidence, pistes });
  }
  // Prefer confirmed piste coverage when multiple offline areas overlap.
  return results.sort((a, b) => b.evidence - a.evidence || b.covered - a.covered)[0];
}

async function resortHistory() {
  const entries = history.filter(entry => !entry.sample);
  reviewDialog("Resorts, pistes & lifts", '<p role="status">Matching saved runs to offline maps…</p>');
  const status = dialog.querySelector("[role=status]");
  const packs = await installedPacks();
  return showResortHistory(packs, entries, status);
}

async function installedPacks(points) {
  return Promise.all(loadMapCatalog().filter(entry => !points || !Array.isArray(entry.bounds) ||
    points.some(point => insidePack(entry,point))).map(async ({ id }) => {
    try {
      if (mapCache.get(id)) return mapCache.get(id);
      const data = android?.mapPack ? JSON.parse(android.mapPack(id))
        : id === "faschina" ? await (await fetch("maps/faschina.json")).json() : null;
      if (!data) return null;
      const pack = Terrain.validate(data);
      mapCache.set(id, pack);
      return pack;
    } catch (_) { return null; }
  }));
}

async function showResortHistory(packs, entries, status) {
  const liftHistory = [];
  const areas = new Map();
  let unmatched = 0;
  let unidentified = 0;
  for (const entry of entries) {
    if (!status.isConnected || !dialog.open) return;
    const item = openSession(entry);
    if (!item) continue;
    const { parts } = RouteReview.route(item);
    const matches = matchTrips(item, packs);
    for (const part of parts) {
      if (part.kind === "lift") liftHistory.push(matches.get(part));
    }
    for (const run of parts.filter(part => part.kind === "ski")) {
      const result = matches.get(run);
      if (!result) { unmatched++; continue; }
      const area = areas.get(result.map.pack) ?? { days: new Set(), sessions: new Map(), runs: 0, pistes: new Map() };
      area.days.add(new Date(item.start).toDateString());
      area.sessions.set(item.id, item.start);
      area.runs++;
      if (!result.pistes.length) unidentified++;
      for (const [track, match] of result.pistes) {
        const visits = area.pistes.get(track) ?? [];
        visits.push({ id: item.id, start: item.start, run: run.number, distance: match.distance });
        area.pistes.set(track, visits);
      }
      areas.set(result.map.pack, area);
    }
    await new Promise(resolve => setTimeout(resolve, 0));
  }
  if (!status.isConnected || !dialog.open) return;
  const linked = (label, id, run = "") => button(label, "secondary history-link", "", "record-open",
    'data-id="' + Terrain.escape(id) + '" data-run="' + run + '"');
  const cards = [...areas].sort(([, a], [, b]) => b.runs - a.runs).map(([pack, area]) =>
    '<details class="surface history-area"><summary><strong>' + Terrain.escape(pack.name) + '</strong> · ' +
    area.days.size + ' day' + (area.days.size === 1 ? '' : 's') + ' · ' + area.runs + ' runs</summary>' +
    '<p>' + area.sessions.size + ' sessions</p><div class="history-list">' +
    [...area.sessions].map(([id, start]) => linked(Terrain.escape(formatDate(start)), id)).join("") + '</div>' +
    (area.pistes.size ? [...area.pistes].sort(([, a], [, b]) => b.length - a.length).map(([track, visits]) =>
      '<details class="history-piste"><summary>' + Terrain.escape(SkiMaps.describe(track)) + ' · ' + visits.length +
      (visits.length === 1 ? ' run' : ' runs') + '</summary><div class="history-list">' + visits.map(visit =>
        linked(Terrain.escape(formatDate(visit.start)) + ' · Run ' + visit.run + ' · ' +
          measured(visit.distance, "distance") + ' matched', visit.id, visit.run)).join("") + '</div></details>').join("")
      : '<p>No individual pistes could be matched in this area.</p>') + '</details>').join("");
  reviewDialog("Resorts, pistes & lifts", '<p>Piste and lift names are estimated from saved GPS routes and installed offline maps.</p>' +
    liftSummary(liftHistory, true) +
    (cards || '<p>No matched runs yet. Record a descent and download the map for that area.</p>') +
    (unmatched ? '<p>' + unmatched + ' runs without offline map coverage.</p>' : '') +
    (unidentified ? '<p>' + unidentified + ' mapped runs without a confident piste match.</p>' : ''));
}

function pisteHistoryAction(action) {
  if (action !== "piste-history") return false;
  resortHistory().catch(() => {
    if (dialog.open && dialog.querySelector("[role=status]")) reviewDialog("Resorts, pistes & lifts", "<p>Could not read the saved run history.</p>");
  });
  return true;
}

// Recognition is derived from saved GPS and the current set of maps. Keep the
// original run boundaries, distance and speed independent of map coverage.
const tripMatches = new WeakMap();

function matchTrips(item, packs) {
  const available = packs.filter(pack => pack?.skiTracks?.length);
  const old = tripMatches.get(item);
  if (old && old.packs.length === available.length && available.every((p,i) => old.packs[i] === p)) return old.results;
  const { points, parts } = RouteReview.route(item);
  const local = available.filter(pack => points.some(p => insidePack(pack,p)));
  const pistes = local.map(pack => pisteMatcher(pack));
  const lifts = local.map(pack => pisteMatcher(pack,false,true));
  const results = new Map();
  for (const trip of parts) {
    results.set(trip, trip.kind === "ski" ? analyseRun(points,trip,pistes) : identifyLift(points,trip,lifts));
  }
  tripMatches.set(item,{packs:available,results});
  return results;
}

function identifyLift(points, trip, maps) {
  const ride = {seconds:(points[trip.to].t-points[trip.from].t)/1000, wait:null};
  const candidates = [];
  for (const map of maps) {
    const support = new Map();
    for (let i=trip.from+1; i<=trip.to; i++) {
      const a=points[i-1], b=points[i], d=b.d-a.d;
      if (b.split || b.mode!=="lift" || !validFix(a) || !validFix(b) || !(d>0 && d<=110)) continue;
      const {track} = map.match(a,b);
      if (!track) continue;
      const evidence = support.get(track) || {track,map,meters:0,fixes:0};
      evidence.meters+=d;
      evidence.fixes++;
      support.set(track,evidence);
    }
    for (const evidence of support.values()) {
      if (evidence.fixes>=4 && evidence.meters>=Math.max(60,trip.distance*.55)) candidates.push(evidence);
    }
  }
  candidates.sort((a,b)=>b.meters-a.meters);
  const best = candidates[0];
  if (!best) return ride;
  const {track,map} = best;
  // Do not guess if overlapping packs suggest different lifts with similar support.
  if (candidates.some(c => c.meters>=best.meters*.9 && (c.track.name||c.track.ref)!==(track.name||track.ref))) return ride;
  const {pack}=map, projection=Terrain.projection(pack,[]);
  const start=points[trip.from];
  if (!validFix(start)) return ride;
  const [x,y]=projection.locate(start);
  const ends=track.segments.flatMap(s=>[s.coordinates[0],s.coordinates.at(-1)]);
  const distance=([u,v])=>Math.hypot(x-u,y-v)*projection.meters;
  const base=ends.reduce((a,b)=>distance(a)<distance(b)?a:b);
  const [west,south,east,north]=pack.bounds;
  const lon=west+(east-west)*base[0]/pack.width;
  const my=lat=>Math.asinh(Math.tan(lat*Math.PI/180));
  const lat=Math.atan(Math.sinh(my(north)+(my(south)-my(north))*base[1]/pack.height))*180/Math.PI;
  ride.key=JSON.stringify([track.name||track.ref,lat.toFixed(3),lon.toFixed(3)]);
  ride.track=track;
  ride.area=pack.name;
  if (distance(base)<=55) ride.wait=estimateWait(points,trip.from,projection,base);
  return ride;
}

function estimateWait(points, boarding, projection, base) {
  // A stationary phone alone is insufficient. Require a continuous approach
  // and a short, slow cluster at the mapped loading station before ascent.
  let seconds=0;
  for (let i=boarding; i>0; i--) {
    const b=points[i], a=points[i-1], elapsed=(b.t-a.t)/1000;
    if (b.split || elapsed<=0 || elapsed>10 || !validFix(a) || !validFix(b)) return null;
    const [x,y]=projection.locate(a);
    const away=Math.hypot(x-base[0],y-base[1])*projection.meters;
    const speed=Math.max(b.speed||0,(b.d-a.d)/elapsed);
    if (away>60 || speed>1.6 || b.mode==="lift" || Math.abs(a.alt-points[boarding].alt)>8)
      return seconds>=15 ? seconds : null;
    seconds+=elapsed;
    if (seconds>1800) return null;
  }
  return null;
}

function liftSummary(rides,lifetime) {
  if (!rides.length) return "";
  const ranking=new Map();
  let total=0, matched=0;
  for (const ride of rides) {
    total+=ride.seconds;
    if (!ride.track) continue;
    matched++;
    const row=ranking.get(ride.key) || {ride,count:0,seconds:0,waits:[]};
    row.count++;
    row.seconds+=ride.seconds;
    if (ride.wait!=null) row.waits.push(ride.wait);
    ranking.set(ride.key,row);
  }
  const rows=[...ranking.values()].sort((a,b)=>b.count-a.count || b.seconds-a.seconds);
  const waits=rows.flatMap(row=>row.waits);
  const avg=arr=>timeLabel(Math.round(arr.reduce((a,b)=>a+b,0)/arr.length));
  const line=(label,content)=>'<div class="lift-row"><span>'+label+'</span><b>'+content+'</b></div>';
  return '<details class="lift-report"><summary>'+icon("lift")+'<span><b>'+(lifetime?"Lifetime lifts":"Lift stats")+
    '</b><small>'+rides.length+(rides.length===1?" ride":" rides")+' · '+timeLabel(total)+' riding</small></span>'+icon("chevron")+'</summary>'+
    line("Identified",matched+" / "+rides.length)+
    (waits.length ? line("Est. average wait",avg(waits)) : "")+
    (rows.length?'<h3>Most used lifts</h3>'+rows.map(({ride,count,seconds,waits})=>
      '<section>'+line(Terrain.escape(SkiMaps.describe(ride.track)),count+"×")+
      '<small>'+Terrain.escape(ride.area)+' · '+timeLabel(seconds)+' riding'+
      (waits.length?' · '+avg(waits)+' avg. wait ('+waits.length+')':'')+'</small></section>').join("") :
      '<p>No confident lift matches. Check your offline map coverage.</p>')+
    '<p>Wait estimates use slow movement near a lift before boarding. Breaks can look like queues. Missing estimates are excluded.</p></details>';
}

async function decorateTrips(item, root, selectedTrip, filter) {
  if (!root || !item) return;
  await new Promise(resolve=>setTimeout(resolve,0));
  if (!root.isConnected) return;
  const packs=await installedPacks(RouteReview.route(item).points);
  if (!root.isConnected) return;
  const {parts}=RouteReview.route(item);
  const results=matchTrips(item,packs);
  function label(trip,detail) {
    const result=results.get(trip);
    const tracks=trip.kind==="ski" ? (result?.pistes||[]).map(([track])=>track) : result.track?[result.track]:[];
    const names=tracks.map(track=>Terrain.escape(SkiMaps.describe(track)));
    if (!detail) return names.length ? '<small class="trip-match">'+names[0]+(names.length>1?" +"+(names.length-1):"")+'</small>' : "";
    const place=trip.kind==="ski"?result?.map.pack.name:result.area;
    return '<div class="match-detail">'+(names.length?'<small>GPS match · '+Terrain.escape(place)+'</small><strong>'+names.join("</strong><strong>")+'</strong>':
      '<small>No confident '+(trip.kind==="ski"?"piste":"lift")+' match. Check offline map coverage.</small>')+
      (trip.kind==="lift"?'<p>Estimated wait · '+(result.wait==null?"Unavailable":timeLabel(result.wait)+" near the lift station")+'</p>':"")+'</div>';
  }
  if (selectedTrip) {
    root.insertAdjacentHTML("beforebegin",label(selectedTrip,true));
    return;
  }
  for(const card of root.querySelectorAll("[data-trip]")) {
    const trip=parts[+card.dataset.trip];
    const info=card.querySelector(".trip-info");
    info.querySelector("strong").insertAdjacentHTML("afterend",label(trip,false));

  }
  if (filter==="lift") root.insertAdjacentHTML("beforebegin",liftSummary(parts.filter(t=>t.kind==="lift").map(t=>results.get(t)),false));
}
