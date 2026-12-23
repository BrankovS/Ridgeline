"use strict";

const compare = { own: null, route: null, imports: null, candidate: null, elapsed: 0, rate: 60, mode: "elapsed", playing: false, frame: 0 };
const maxGpxSize = 6 * 1024 * 1024;
const compareClock = new Intl.DateTimeFormat(undefined, { hour: "2-digit", minute: "2-digit", second: "2-digit", hourCycle: "h23" });

function comparisonDistance(first, second) {
  const rad = Math.PI / 180;
  const lat = (second.lat - first.lat) * rad / 2;
  const lon = (second.lon - first.lon) * rad / 2;
  const arc = Math.sin(lat) ** 2 + Math.cos(first.lat * rad) * Math.cos(second.lat * rad) * Math.sin(lon) ** 2;
  return 12742000 * Math.asin(Math.sqrt(Math.min(1, arc)));
}

function parseComparisonFile(contents) {
  if (contents.length > maxGpxSize) throw new Error("Choose a GPX file under 6 MB.");
  const document = new DOMParser().parseFromString(contents, "application/xml");
  const root = document.documentElement;
  if (document.doctype || root.localName !== "gpx") throw new Error("Choose a valid GPX file.");
  const children = (node, tag) => [...node.children].filter(element => element.localName === tag);
  const number = (text) => text?.trim() ? Number(text) : NaN;
  const tracks = children(root, "trk");
  const routes = children(root, "rte");
  const segments = tracks.flatMap(track => children(track, "trkseg").map(segment => children(segment, "trkpt")));
  if (!segments.length) segments.push(...routes.map(route => children(route, "rtept")));
  const path = [];
  let distance = 0;
  let observed = 0;
  for (const segment of segments) {
    let split = true;
    for (const node of segment) {
      if (++observed > 70000) throw new Error("This GPX has more than 70,000 points.");
      const read = key => children(node, key)[0]?.textContent;
      const lat = number(node.getAttribute("lat")), lon = number(node.getAttribute("lon"));
      const t = Date.parse(read("time")), alt = number(read("ele"));
      const previous = path.at(-1);
      if (!Number.isFinite(t) || t <= 0 || !Number.isFinite(lat) || Math.abs(lat) > 90 ||
        !Number.isFinite(lon) || Math.abs(lon) > 180) { split = true; continue; }
      if (previous && t <= previous.t) continue;
      const point = { lat, lon, t, mode: "ready" };
      if (Number.isFinite(alt) && alt >= -500 && alt <= 10000) point.alt = alt;
      if (split) point.break = true;
      path.push(point);
      split = false;
    }
  }
  if (path.length < 2) throw new Error("GPX replay needs at least two valid positions with timestamps.");
  const intervals = path.flatMap((point, index) => {
    const seconds = index && !point.break ? (point.t - path[index - 1].t) / 1000 : 0;
    return seconds > 0 && seconds <= 120 ? [seconds] : [];
  }).sort((a, b) => a - b);
  const median = intervals[Math.floor(intervals.length / 2)] ?? 0;
  const maxGap = Math.min(120, Math.max(15, median * 3));
  path.forEach((point, index) => {
    const previous = path[index - 1];
    if (previous && !point.break) {
      const elapsed = (point.t - previous.t) / 1000;
      const step = comparisonDistance(previous, point);
      if (elapsed > maxGap || step > elapsed * 58) point.break = true;
      else distance += step;
    }
    point.d = distance;
  });
  if (!path.some(point => !point.break)) throw new Error("This GPX needs consecutive GPS readings for replay.");
  const name = children(tracks[0] ?? routes[0] ?? root, "name")[0]?.textContent?.trim().slice(0, 60) || "";
  const bytes = crypto.getRandomValues(new Uint8Array(16));
  bytes[6] = 0x40 | (bytes[6] & 15);
  bytes[8] = 0x80 | (bytes[8] & 63);
  const hex = [...bytes].map(byte => byte.toString(16).padStart(2, "0")).join("");
  const id = [hex.slice(0, 8), hex.slice(8, 12), hex.slice(12, 16), hex.slice(16, 20), hex.slice(20)].join("-");
  return { id, name, start: path[0].t, count: path.length, path };
}

function comparisonLibrary(refresh = false) {
  if (compare.imports && !refresh) return compare.imports;
  try {
    const imports = android?.comparisonRoutes ? JSON.parse(android.comparisonRoutes()) : readLocal("ridgeline-comparison-routes", []);
    compare.imports = imports.sort((a, b) => b.start - a.start);
  } catch (_) { compare.imports = []; }
  return compare.imports;
}

function readComparison(id) {
  try {
    const entry = android?.comparisonRoute ? JSON.parse(android.comparisonRoute(id)) : comparisonLibrary().find(route => route.id === id);
    return entry?.path?.length >= 2 ? { ...entry, compactRoute: true } : null;
  } catch (_) { return null; }
}

function writeComparison(entry, name) {
  if (android?.saveComparisonRoute) {
    if (!android.saveComparisonRoute(entry.id, name, entry.start, JSON.stringify(entry.path))) return false;
  } else {
    const values = comparisonLibrary().filter(route => route.id !== entry.id);
    localStorage.setItem("ridgeline-comparison-routes", JSON.stringify([...values, { ...entry, name }]));
  }
  comparisonLibrary(true);
  return true;
}

function chooseComparisonFile() {
  stopComparison();
  if (android?.importComparisonRoute) { android.importComparisonRoute(); return; }
  const input = document.createElement("input");
  input.type = "file";
  input.accept = ".gpx,application/gpx+xml,application/xml,text/xml";
  input.addEventListener("change", async () => {
    const file = input.files[0];
    if (!file) return;
    if (file.size > maxGpxSize) { notify("Choose a GPX file under 6 MB."); return; }
    try { window.onComparisonFile(await file.text()); }
    catch (_) { notify("Could not read the GPX file."); }
  }, { once: true });
  input.click();
}

window.onComparisonFile = contents => {
  if (tab !== "compare") return;
  try { showComparisonName(parseComparisonFile(contents)); }
  catch (error) { notify(error.message || "Could not import this GPX."); }
};

function showComparisonName(entry) {
  compare.candidate = entry;
  modal("Name this route", formatDate(entry.start) + " · " + entry.count + " GPS points",
    '<form id="comparison-name-form"><label>Route name<input id="comparison-name" required maxlength="60" placeholder="Name, e.g. Alex" value="' +
    Terrain.escape(entry.name) + '"></label><div class="review-links">' + button("Cancel", "secondary", "", "close", 'type="button"') +
    '<button type="submit" class="primary">Save route</button></div><p data-comparison-notice role="status"></p></form>');
  dialog.querySelector("#comparison-name").select();
}

function loadOwnComparison(id, item) {
  const historical = history.find(entry => entry.id === id);
  compare.own = item || (id === "sample" && demo ? sample() : openSession(historical));
  if (!compare.own?.path?.length && comparisonLibrary().some(entry => entry.id === id)) {
    const imported = readComparison(id);
    if (imported) compare.own = { ...imported, imported: true };
  }
  if (!compare.own?.path?.length) compare.own = null;
}

function openComparison(item) {
  stopComparison();
  compare.returnSession = tab === "sessions" ? selected : null;
  compare.returnTab = tab;
  const choice = item?.path?.length ? item : compare.own;
  if (choice) loadOwnComparison(choice.id, choice);
  else {
    const first = history.find(entry => !entry.sample);
    if (first) loadOwnComparison(first.id);
    else if (demo) loadOwnComparison("sample");
  }
  if (!compare.route) {
    const entry = comparisonLibrary().find(route => route.id !== compare.own?.id);
    if (entry) compare.route = readComparison(entry.id);
  }
  stopReplay();
  setMapFullscreen(false);
  tab = "compare";
  render();
  screen.scrollTo(0, 0);
}

function comparisonWindow() {
  const own = compare.own && RouteReview.route(compare.own).points;
  const guest = compare.route && RouteReview.route(compare.route).points;
  if (!own || !guest || own.length < 2 || guest.length < 2) return null;
  const starts = [own[0].t, guest[0].t];
  const ends = [own.at(-1).t, guest.at(-1).t];
  const common = Math.min(...ends) > Math.max(...starts);
  if (!common) compare.mode = "elapsed";
  const clock = compare.mode === "clock";
  const bases = clock ? [Math.max(...starts), Math.max(...starts)] : starts;
  const duration = clock ? Math.min(...ends) - bases[0] : Math.max(ends[0] - starts[0], ends[1] - starts[1]);
  return { points: [own, guest], bases, duration, common };
}

function comparisonPage() {
  const entries = history.filter(entry => !entry.sample || entry.id === compare.own?.id);
  if (compare.own?.sample && !entries.some(entry => entry.id === compare.own.id)) entries.unshift(compare.own);
  const opts = (entries, selection, label, excluded = null) => entries.map(entry => '<option value="' + Terrain.escape(entry.id) + '"' +
    (entry.id === selection?.id ? ' selected' : '') + (entry.id === excluded ? ' disabled' : '') + '>' +
    Terrain.escape(label(entry)) + '</option>').join("");
  const imports = comparisonLibrary();
  const pick = '<section class="surface comparison-pickers"><div><label for="compare-own">First route</label><select id="compare-own">' +
    '<option value="">Choose a route</option>' +
    (entries.length ? '<optgroup label="Your sessions">' + opts(entries, compare.own, entry => formatDate(entry.start) + " · " + titleFor(entry)) + '</optgroup>' : '') +
    (imports.length ? '<optgroup label="Imported routes">' + opts(imports, compare.own, entry => entry.name, compare.route?.id) + '</optgroup>' : '') +
    '</select></div><div><label for="compare-guest">Second route</label><select id="compare-guest"><option value="">Choose an imported route</option>' +
    opts(imports, compare.route, entry => entry.name, compare.own?.id) + '</select></div><div class="comparison-manage">' +
    button("Import GPX", "primary", "", "compare-import") +
    button("Group report","secondary","compare","group-report") +
    (compare.route ? button("Rename", "secondary", "", "compare-rename") + button("Remove", "secondary", "", "compare-remove") : "") +
    '</div></section>';
  const header = '<header class="terrain-heading comparison-heading">' +
    button("", "icon-button", "back", "compare-back", 'aria-label="Back from comparison"') +
    '<div><h1 class="page-title">Compare routes</h1></div></header>';
  const range = comparisonWindow();
  if (!range) return header + pick + '<p class="page-copy">Choose your session or an imported route, then choose a second GPX to replay both together.</p>';
  const points = range.points.flat();
  const catalog = mapCatalog || (mapCatalog = loadMapCatalog());
  const fits = bounds => bounds && points.every(point => point.lon >= bounds[0] && point.lat >= bounds[1] &&
    point.lon <= bounds[2] && point.lat <= bounds[3]);
  const area = catalog.find(entry => fits(mapCache.get(entry.id)?.bounds ?? entry.bounds));
  const mapId = area?.id ?? "faschina";
  loadTerrain(mapId);
  const pack = mapCache.get(mapId);
  const terrain = fits(pack?.bounds) ? pack : null;
  const controls = '<div class="map-toolbar comparison-toolbar"><label for="comparison-sync">Sync</label><select id="comparison-sync">' +
    '<option value="elapsed"' + (compare.mode === "elapsed" ? " selected" : "") + '>From each start</option><option value="clock"' +
    (compare.mode === "clock" ? " selected" : "") + (range.common ? "" : " disabled") + '>Same clock time</option></select></div>';
  const map = viewport.create(terrain, range.points[0], "compare:" + (terrain ? mapId : "grid") + ":" + compare.own.id + ":" + compare.route.id,
    settings.imperial, [], false, false, range.points[1]);
  return header + pick + '<div class="map-stage comparison-stage">' + controls + map + '<div class="comparison-replay">' +
    '<div class="replay-actions">' + button(compare.playing ? "Pause" : "Play", "primary", compare.playing ? "pause" : "play", "compare-play") +
    '<label class="sr-only" for="compare-rate">Comparison replay speed</label><select id="compare-rate">' +
    [1, 30, 60, 120, 300].map(rate => '<option value="' + rate + '"' + (rate === compare.rate ? " selected" : "") + '>' + rate + '×</option>').join("") +
    '</select><span data-compare-time></span></div><label class="sr-only" for="compare-seek">Comparison position</label>' +
    '<input id="compare-seek" type="range" min="0" max="' + range.duration + '" step="any">' +
    '<div class="comparison-readings">' + comparisonReadings("own", compare.own.imported ? compare.own.name : "You") +
    comparisonReadings("guest", compare.route.name) + '</div><div class="comparison-delta">' +
    '<span>Speed Δ <b data-compare-speed></b></span><span>Distance Δ <b data-compare-distance></b></span>' +
    '<span>Apart <b data-compare-apart></b></span></div></div>' +
    (terrain ? '<div class="map-credit">' + button("© OpenStreetMap contributors", "", "", "map-osm-credit") +
      '<span>·</span>' + button("Mapzen Terrain Tiles", "", "", "map-terrain-credit") + '</div>' : '') + '</div>' +
    '<p class="page-copy comparison-note">GPX speed is estimated from GPS points. Differences are first route minus second route. Distance uses each route’s own start.</p>';
}

function comparisonReadings(kind, name) {
  return '<div class="comparison-reading ' + kind + '"><h2>' + Terrain.escape(name) + '</h2><dl>' +
    [['speed', 'Speed'], ['alt', 'Altitude'], ['distance', 'Distance']].map(([key, label]) =>
      '<div><dt>' + label + '</dt><dd data-compare-' + kind + '-' + key + '></dd></div>').join("") + '</dl></div>';
}

function comparisonReading(points, time) {
  const point = RouteReview.at(points, time);
  if (!point || time < points[0].t) return {};
  if (time > points.at(-1).t) return { ...point, speed: null };
  return point;
}

function paintComparison(range = comparisonWindow()) {
  if (!range || tab !== "compare") return;
  compare.elapsed = Math.min(compare.elapsed, range.duration);
  const readings = range.points.map((points, index) => comparisonReading(points, range.bases[index] + compare.elapsed));
  const positions = readings.map(point => Number.isFinite(point.lat) && Number.isFinite(point.lon) ? point : null);
  viewport.showReplay(...positions);
  function put(field, text) {
    const node = screen.querySelector("[data-compare-" + field + "]");
    if (node) node.textContent = text;
  }
  readings.forEach((point, index) => {
    const prefix = index ? "guest-" : "own-";
    put(prefix + "speed", measured(point.speed, "speed"));
    put(prefix + "alt", measured(point.alt, "height"));
    put(prefix + "distance", Number.isFinite(point.d) ? value(point.d, "distance", 2) + " " + unit("distance") : "—");
  });
  const signed = (amount, measure, places) => Number.isFinite(amount)
    ? (amount > 0 ? "+" : "") + value(amount, measure, places) + " " + unit(measure) : "—";
  const diff = key => readings.every(point => Number.isFinite(point[key])) ? readings[0][key] - readings[1][key] : NaN;
  put("speed", signed(diff("speed"), "speed"));
  put("distance", signed(diff("d"), "distance", 2));
  put("apart", positions.every(Boolean) ? measured(comparisonDistance(...positions), "height") : "—");
  put("time", (compare.mode === "clock" ? compareClock.format(range.bases[0] + compare.elapsed) : timeLabel(compare.elapsed / 1000)) +
    " / " + timeLabel(range.duration / 1000));
  const slider = screen.querySelector("#compare-seek");
  if (slider) slider.value = compare.elapsed;
}

function stopComparison() {
  cancelAnimationFrame(compare.frame);
  compare.playing = false;
  const control = document.querySelector('[data-action="compare-play"]');
  if (control) control.innerHTML = icon("play") + "Play";
}

function playComparison() {
  if (compare.playing) { stopComparison(); return; }
  const range = comparisonWindow();
  if (!range) return;
  if (compare.elapsed >= range.duration) compare.elapsed = 0;
  compare.playing = true;
  screen.querySelector('[data-action="compare-play"]').innerHTML = icon("pause") + "Pause";
  let prior = performance.now();
  function frame(now) {
    if (tab !== "compare" || !compare.playing) { stopComparison(); return; }
    compare.elapsed = Math.min(range.duration, compare.elapsed + Math.min(now - prior, 100) * compare.rate);
    prior = now;
    paintComparison(range);
    if (compare.elapsed < range.duration) compare.frame = requestAnimationFrame(frame);
    else stopComparison();
  }
  compare.frame = requestAnimationFrame(frame);
}

function handleComparisonAction(action, item) {
  switch (action) {
    case "compare-open": openComparison(item); break;
    case "compare-back": {
      const previous = compare.returnSession;
      navigate(compare.returnTab === "map" ? "map" : "sessions");
      if (previous) { selected = previous; render(); }
      break;
    }
    case "compare-import": chooseComparisonFile(); break;
    case "compare-rename": if (compare.route) { stopComparison(); showComparisonName(compare.route); } break;
    case "compare-remove": if (compare.route) {
      stopComparison();
      modal("Remove imported route?", Terrain.escape(compare.route.name),
        button("Cancel", "secondary", "", "close") + button("Remove route", "danger", "", "compare-confirm-remove"));
    } break;
    case "compare-confirm-remove": {
      if (!compare.route) break;
      try {
        if (android?.deleteComparisonRoute) {
          if (!android.deleteComparisonRoute(compare.route.id)) throw new Error();
        } else localStorage.setItem("ridgeline-comparison-routes", JSON.stringify(comparisonLibrary().filter(route => route.id !== compare.route.id)));
        compare.route = null;
        comparisonLibrary(true);
        dialog.close();
        render();
      } catch (_) { notify("Could not remove this route."); }
      break;
    }
    case "compare-play": playComparison(); break;
    default: return false;
  }
  return true;
}

document.addEventListener("submit", event => {
  if (event.target.id !== "comparison-name-form") return;
  event.preventDefault();
  const input = event.target.querySelector("#comparison-name");
  const name = input.value.trim();
  if (!name || !compare.candidate) { input.focus(); return; }
  try {
    if (!writeComparison(compare.candidate, name)) throw new Error();
    compare.route = readComparison(compare.candidate.id);
    compare.candidate = null;
    compare.elapsed = 0;
    dialog.close();
    toast.classList.remove("show");
    render();
  } catch (_) { event.target.querySelector("[data-comparison-notice]").textContent = "Could not save this route."; }
});
document.addEventListener("change", event => {
  const { id, value } = event.target;
  if (id === "compare-rate") { compare.rate = Number(value); return; }
  if (id === "compare-own") loadOwnComparison(value, compare.own?.id === value ? compare.own : null);
  else if (id === "compare-guest") compare.route = readComparison(value);
  else if (id === "comparison-sync") compare.mode = value;
  else return;
  stopComparison();
  compare.elapsed = 0;
  render();
  screen.querySelector("#" + id)?.focus({ preventScroll: true });
});
document.addEventListener("input", event => {
  if (event.target.id !== "compare-seek") return;
  stopComparison();
  compare.elapsed = event.target.valueAsNumber;
  paintComparison();
});
document.addEventListener("visibilitychange", () => { if (document.hidden) stopComparison(); });
