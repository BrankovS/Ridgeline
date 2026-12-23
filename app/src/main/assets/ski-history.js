"use strict";

const namedIndex = new WeakMap(), gradedIndex = new WeakMap();
const matchRadius = 30;

function pisteMatcher(pack, graded = false) {
  const pisteIndex = graded ? gradedIndex : namedIndex;
  if (pisteIndex.has(pack)) return pisteIndex.get(pack);
  const projection = Terrain.projection(pack, []);
  const size = matchRadius / projection.meters;
  const cells = new Map();
  const cellKey = (x, y) => x + "," + y;
  const tracks = skiMapNetwork(pack).items.filter(track => track.kind === "piste" && (graded || track.ref || track.name));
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
    const evidence = pistes.reduce((sum, [, track]) => sum + track.distance, 0);
    results.push({ map, covered, evidence, pistes });
  }
  // Prefer confirmed piste coverage when multiple offline areas overlap.
  return results.sort((a, b) => b.evidence - a.evidence || b.covered - a.covered)[0];
}

async function resortHistory() {
  const entries = history.filter(entry => !entry.sample);
  reviewDialog("Resort & piste history", '<p role="status">Matching saved runs to offline maps…</p>');
  const status = dialog.querySelector("[role=status]");
  const packs = await installedPacks();
  return showResortHistory(packs, entries, status);
}

async function installedPacks() {
  return Promise.all(loadMapCatalog().map(async ({ id }) => {
    try {
      if (mapCache.get(id)) return mapCache.get(id);
      const data = android?.mapPack ? JSON.parse(android.mapPack(id))
        : id === "faschina" ? await (await fetch("maps/faschina.json")).json() : null;
      return data ? Terrain.validate(data) : null;
    } catch (_) { return null; }
  }));
}

async function showResortHistory(packs, entries, status) {
  const maps = packs.filter(Boolean).map(pack => pisteMatcher(pack));
  const areas = new Map();
  let unmatched = 0;
  let unidentified = 0;
  for (const entry of entries) {
    if (!status.isConnected || !dialog.open) return;
    const item = openSession(entry);
    const { points, parts } = RouteReview.route(item);
    for (const run of parts.filter(part => part.kind === "ski")) {
      const result = analyseRun(points, run, maps);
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
  reviewDialog("Resort & piste history", '<p>Based on saved downhill runs and installed offline maps. Piste names are GPS estimates.</p>' +
    (cards || '<p>No matched runs yet. Record a descent and download the map for that area.</p>') +
    (unmatched ? '<p>' + unmatched + ' runs without offline map coverage.</p>' : '') +
    (unidentified ? '<p>' + unidentified + ' mapped runs without a confident piste match.</p>' : ''));
}

function pisteHistoryAction(action) {
  if (action !== "piste-history") return false;
  resortHistory().catch(() => {
    if (dialog.open && dialog.querySelector("[role=status]")) reviewDialog("Resort & piste history", "<p>Could not read the saved run history.</p>");
  });
  return true;
}
