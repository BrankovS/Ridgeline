"use strict";

const paths = {
  mountain: '<path d="m2 19 7-11 4 6 3-4 6 9H2Z"/><path d="m6.8 11.5 2.2 2 2-2M16 5h.01"/>',
  snow: '<path d="M12 2v20M3.3 7l17.4 10M3.3 17 20.7 7M9 4.5l3 2 3-2M9 19.5l3-2 3 2M4.2 10.6l.1-3.1L7 6M17 18l2.7-1.5.1-3.1M7 18l-2.7-1.5-.1-3.1M19.8 10.6l-.1-3.1L17 6"/>',
  gps: '<circle cx="12" cy="12" r="6"/><circle cx="12" cy="12" r="2"/><path d="M12 2v4m0 12v4M2 12h4m12 0h4"/>',
  ski: '<circle cx="16.5" cy="4.3" r="1.7"/><path d="m7 6 5 4 3-3 3 4m-6-1-2 4 4 3m-9-6 15 9M3 17l8 5m5-9 4-2"/>',
  sessions: '<rect x="4" y="5" width="16" height="16" rx="3"/><path d="M8 3v4m8-4v4M4 10h16m-12 5h3m2 0h3m-8 3h3"/>',
  map: '<path d="M19 9c0 5-7 10-7 10S5 14 5 9a7 7 0 1 1 14 0Z"/><circle cx="12" cy="9" r="2.3"/><path d="m5 17-2 4h18l-2-4"/>',
  stats: '<path d="M4 20h16M6 16v-4m4 4V8m4 8V4m4 12V9"/>',
  settings: '<path d="M4 7h16M4 12h16M4 17h16"/><circle cx="8" cy="7" r="2" fill="#171f43"/><circle cx="15" cy="12" r="2" fill="#171f43"/><circle cx="10" cy="17" r="2" fill="#171f43"/>',
  play: '<path d="m8 5 12 7-12 7V5Z" fill="currentColor" stroke="none"/>',
  video: '<rect x="3" y="6" width="13" height="12" rx="2"/><path d="m16 10 5-3v10l-5-3"/>',
  pause: '<path d="M9 5v14m6-14v14" stroke-width="3"/>',
  stop: '<rect x="6" y="6" width="12" height="12" rx="2" fill="currentColor" stroke="none"/>',
  share: '<path d="M12 15V3m-4 4 4-4 4 4M6 11H4v9h16v-9h-2"/>',
  chevron: '<path d="m9 6 6 6-6 6"/>',
  back: '<path d="m14 6-6 6 6 6"/>',
  lift: '<path d="M5 4l14-2M12 3v6m-4 0v9h9m-6-4h5l2 5m-10 2h12"/><circle cx="11.5" cy="11" r="1.5"/>',
  clock: '<circle cx="12" cy="12" r="8"/><path d="M12 7v5l3 2"/>'
};
const icon = name => '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.75" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true">' + paths[name] + '</svg>';
const android = window.Ridgeline;
const screen = document.querySelector("#screen");
const dialog = document.querySelector("#dialog");
const tabs = document.querySelector("#tabs");
const toast = document.querySelector("#toast");
const pages = { track: ["snow", "Track"], sessions: ["sessions", "Sessions"], map: ["map", "Map"], stats: ["stats", "Stats"], settings: ["settings", "Settings"] };
const defaults = { imperial: false, auto: true };
const blank = { status: "idle", path: [], ski: 0, up: 0, total: 0, descent: 0, climb: 0, maxSpeed: 0, skiAvg: 0, avg: 0, altitude: null, maxAlt: null, minAlt: null, runs: 0, slope: null, elapsed: 0, skiTime: 0 };
let settings;
let tab = !android && location.hash === "#map" ? "map" : "track";
let selected = null;
let mapSource = null;
const viewport = new Terrain.Viewport();
const mapCache = new Map();
const pendingMaps = new Set();
const previewPacks = [];
let mapCatalog;
let mapArea = readLocal("ridgeline-map-area", "faschina");
let mapLayer = "auto";
let mapFullscreen = false;
let mapScrollY = 0;
let mapJobsState = {};
let mapJobFrame = "";
let lastDownloadedMap = readLocal("ridgeline-last-downloaded-map", "");
let downloadPlaces = [];
let downloadPlace = null;
let coordinatesSelected = false;
let toastTimer;
let identity = "";
let lastNativeSample = null;
let history = [];
let active = blank;
let demo = !android;
let demoState = "example";
const demoStart = Date.now() - 2467000;
let demoSample;

function readLocal(key, fallback) {
  try { return JSON.parse(localStorage.getItem(key)) ?? fallback; } catch (_) { return fallback; }
}
settings = { ...defaults, ...readLocal("ridgeline-settings", {}) };
if (!android) history = readLocal("ridgeline-preview-sessions", []);

function sample() {
  if (demoSample?.status === demoState) return demoSample;
  const shape = [1936, 1925, 1903, 1886, 1867, 1849, 1839, 1819, 1812, 1793, 1774, 1762, 1735, 1720, 1702, 1689, 1675, 1665, 1677, 1708, 1734, 1756, 1774, 1802, 1836, 1848, 1868, 1893, 1943, 1913, 1891, 1878, 1860, 1843, 1823, 1804, 1786, 1778, 1764, 1743, 1727, 1712, 1686, 1672, 1665, 1682, 1706, 1738, 1768, 1798, 1821, 1851, 1881, 1911, 1936];
  const start = demoStart;
  const path = shape.map((alt, i) => {
    const portion = i / (shape.length - 1);
    const skiing = i < 17 || (i >= 28 && i < 44);
    const speed = skiing ? (3 + 40.4 * Math.abs(Math.sin(i * .49))) / 3.6 : 2.8;
    return { alt, speed, lat: 47.269 + Math.sin(portion * 6.28) * .004 + portion * .003, lon: 9.860 + Math.cos(portion * 12.56) * .003 + portion * .014, d: 5400 * portion, t: start + 2467000 * portion, mode: i < 17 || (i >= 28 && i < 44) ? "ski" : "lift" };
  });
  const point = path[path.length - 1];
  return demoSample = { ...blank, id: "sample", sample: true, start, lat: point.lat, lon: point.lon, status: demoState, ski: 3300, up: 2100, total: 5400, descent: 547, climb: 547, maxSpeed: 43.4 / 3.6, skiAvg: 11.2 / 3.6, avg: 8.1 / 3.6, altitude: 1936, maxAlt: 1943, minAlt: 1665, runs: 2, slope: 21, maxSlope: 21, elapsed: 2467, skiTime: 1061, path };
}

function data() { return demo ? sample() : active; }
function formatDate(time) { return new Date(time).toLocaleDateString(undefined, { month: "short", day: "numeric", year: "numeric" }); }
function season(time = Date.now()) {
  const date = new Date(time);
  const year = date.getFullYear() - (date.getMonth() < 6 ? 1 : 0);
  return year + "/" + String(year + 1).slice(-2);
}
function dayNumber(item) {
  if (item.sample) return 1;
  const time = item.start || Date.now();
  const day = new Date(time).toDateString();
  const earlierDays = history.filter(entry => !entry.sample && entry.start < time && season(entry.start) === season(time))
    .map(entry => new Date(entry.start).toDateString())
    .filter(date => date !== day);
  return 1 + new Set(earlierDays).size;
}
function titleFor(item) { return "Day " + dayNumber(item) + " · " + season(item.start); }
function timeLabel(seconds) {
  return [Math.floor(seconds / 3600), Math.floor(seconds / 60) % 60, seconds % 60].map(value => String(Math.floor(value)).padStart(2, "0")).join(":");
}
function formatCoordinate(number, longitude) {
  if (!Number.isFinite(number)) return "—";
  const centiseconds = Math.round(Math.abs(number) * 360000);
  const degrees = Math.floor(centiseconds / 360000);
  const minutes = Math.floor(centiseconds / 6000) % 60;
  const seconds = ((centiseconds % 6000) / 100).toFixed(2).padStart(5, "0");
  const hemisphere = longitude ? (number < 0 ? "W" : "E") : (number < 0 ? "S" : "N");
  return degrees + "°" + minutes + "′" + seconds + "″" + hemisphere;
}
const measures = {
  speed: [3.6, 2.236936, "km/h", "mph", 1],
  distance: [.001, 1 / 1609.344, "km", "mi", 1],
  height: [1, 3.28084, "m", "ft", 0]
};
function value(number, measure, places) {
  if (!Number.isFinite(number)) return "—";
  const [metric, imperial,,, decimals] = measures[measure];
  return (number * (settings.imperial ? imperial : metric)).toFixed(places ?? decimals);
}
function unit(measure) { return measures[measure][settings.imperial ? 3 : 2]; }
function metric(label, symbol, number, measure, firstLabel, firstValue, secondLabel, secondValue) {
  const alternate = measures[measure][settings.imperial ? 2 : 3];
  return '<section class="metric"><h2 class="metric-title"><span>' + symbol + '</span>' + label +
    '</h2><div class="reading"><strong>' + value(number, measure) + '</strong><button class="units" data-action="units" aria-label="Switch measurement units"><span>' + alternate + '</span><span>' + unit(measure) +
    '</span></button></div><div class="metric-detail"><div><span>' + firstLabel + '</span><strong>' + firstValue +
    '</strong></div><div><span>' + secondLabel + '</span><strong>' + secondValue + '</strong></div></div></section>';
}
function mini(label, symbol, number, action) {
  return '<section class="mini"><h2 class="mini-label">' + (symbol ? '<span>' + symbol + '</span>' : '') + label +
    '</h2><strong>' + number + '</strong>' +
    (action ? button("", "mini-explain", "", action, 'aria-label="How slope is measured"') : "") + '</section>';
}
function button(label, type, glyph, action, attrs = "") {
  return '<button class="' + type + '" data-action="' + action + '" ' + attrs + '>' + (glyph ? icon(glyph) : "") + label + '</button>';
}
function profile(item) {
  return RouteReview.chart(RouteReview.route(item).points, "alt", "d");
}
function runCount(item) { return item.runOverride ?? item.runs; }
function dashboard(item, review = false) {
  const current = item.status;
  const automatic = review ? item.autoPause ?? true : settings.auto;
  const slope = review || current === "paused" ? item.maxSlope : item.slope;
  const altitude = review
    ? metric("Max altitude", "◆", item.maxAlt, "height", "Min", value(item.minAlt, "height"),
      "Range", value(Number.isFinite(item.maxAlt) && Number.isFinite(item.minAlt) ? item.maxAlt - item.minAlt : null, "height"))
    : metric("Altitude", "◆", item.altitude ?? item.path.at(-1)?.alt, "height", "Max", value(item.maxAlt, "height"), "Min", value(item.minAlt, "height"));
  const statuses = { idle: "Ready to track", waiting: "Waiting for GPS", ready: "Tracking · finding direction", ski: "Recording descent", lift: settings.auto ? "Lift detected · ski stats paused" : "Tracking uphill movement", flat: "Tracking · waiting for descent", paused: "Recording paused", example: "Sample descent", finished: "Saved session" };
  const tracked = !review && !["idle", "example"].includes(current);
  const primary = tracked && current !== "paused" ? button("Pause tracking", "primary", "pause", "pause") : button(current === "paused" ? "Resume tracking" : "Start tracking", "primary", "play", current === "paused" ? "resume" : "start");
  const secondary = tracked ? button("Finish", "danger", "stop", "finish") : button("Sessions", "secondary", "sessions", "tab-sessions");
  const completionAction = review ? button("Export GPX", "secondary", "share", "export") : secondary;
  return '<header class="topbar"><button class="icon-button" data-action="' + (review ? "tab-sessions" : "gps") + '" aria-label="' + (review ? "Back to sessions" : "GPS status") + '">' + icon(review ? "back" : "gps") +
    '</button><div><div class="kicker">Ridgeline Ski Tracker</div><h1>' + titleFor(item) + '</h1></div><div class="emblem">' + icon("ski") + '</div></header>' +
    '<div class="status"><div class="status-line"><span class="dot ' + (item.sample && !review ? "demo" : current === "ski" ? "live" : current) + '"></span>' + (review ? formatDate(item.start) : statuses[current]) +
    '</div><span class="chip">' + (item.sample ? "Demo data" : automatic ? "Auto lift pause" : "Manual pause") + '</span></div><div class="grid">' +
    metric("Max speed", "▼", item.maxSpeed, "speed", "Ski avg", value(item.skiAvg, "speed"), "Trip avg", value(item.avg, "speed")) +
    metric("Ski distance", "▼", item.ski, "distance", "Ascent", value(item.up, "distance"), "Total", value(item.total, "distance")) +
    metric("Ski vertical", "▼", item.descent, "height", "Ascent", value(item.climb, "height"), "Total", value(item.climb + item.descent, "height")) +
    altitude + '</div>' +
    '<div class="mini-grid">' + mini("Runs", "▼", runCount(item)) + mini(review || current === "paused" ? "Max slope" : "Slope", "◢", Number.isFinite(slope) ? slope + "°" : "—", "slope-info") + mini("Duration", "", timeLabel(item.elapsed)) +
    '</div><div class="coordinates"><div><span>LAT</span>' + formatCoordinate(item.lat, false) + '</div><div><span>LON</span>' + formatCoordinate(item.lon, true) + '</div></div>' + profile(item) +
    '<div class="actions">' + (review ? button("View route", "primary", "map", "route") : primary) + completionAction + '</div>' +
    (item.path.length > 1 ? '<div class="review-links dashboard-review">' +
      button("Runs & lifts", "secondary", "ski", "review-trips") + button("Altitude & speed", "secondary", "stats", "review-charts") + '</div>' : "") +
    (review ? '<div class="support">' + button("Compare with GPX", "secondary", "map", "compare-open") + '</div>' + recapCard(item.start) : '') +
    (review ? (android && !item.sample ? '<div class="support session-tools">' +
      button("Edit run count", "secondary", "", "edit-runs") +
      (canLinkVideo(item) ? button("Video’s", "secondary", "video", "video-menu") : "") + '</div>' : "")
      : '<div class="quick">' + button("Route", "secondary", "map", "route") + button("Lifetime", "secondary", "stats", "tab-stats") + button("Export GPX", "secondary", "share", "export", item.path.length ? "" : "disabled") + '</div>');
}
function pageIntro(title, copy) {
  return '<h1 class="page-title">' + title + '</h1><p class="page-copy">' + copy + '</p>';
}
function sessionsPage() {
  if (selected) return dashboard(selected, true);
  const list = [...history].sort((a, b) => b.start - a.start).map((item) =>
    '<button class="surface row list-button" data-action="session" data-id="' + item.id + '"><div><h3>' + (item.sample ? "Sample session" : titleFor(item)) + '</h3><p>' + formatDate(item.start) + ' · ' + runCount(item) + ' runs · ' + value(item.ski, "distance") + " " + unit("distance") + '</p></div>' + icon("chevron") + '</button>').join("");
  return pageIntro("Sessions", "Review your ski days, elevation profiles, and routes.") +
    '<div class="comparison-entry">' + button("Compare routes", "secondary", "map", "compare-open") + '</div>' +
    (recentlySavedDay == null ? "" : recapCard(recentlySavedDay)) + (list || '<div class="surface empty"><h3>No saved sessions yet</h3><p>Finish a recording to see it here.</p><div class="support">' + button("Back to tracker", "secondary", "ski", "tab-track") + '</div></div>');
}
function statsPage() {
  const saved = history.filter(item => !item.sample);
  const sum = key => saved.reduce((accumulator, item) => accumulator + (item[key] ?? 0), 0);
  const maximum = key => saved.reduce((result, item) => Number.isFinite(item[key]) ? Math.max(result, item[key]) : result, -Infinity);
  const tile = (label, metricValue) => '<section class="surface stat-tile"><p>' + label + '</p><strong>' + metricValue + '</strong></section>';
  return pageIntro("Lifetime stats", "Totals across all your saved ski sessions.") + recapCard() + '<div class="grid">' +
    tile("Sessions", saved.length) + tile("Downhill runs", saved.reduce((total, item) => total + runCount(item), 0)) +
    tile("Ski distance", value(sum("ski"), "distance") + " " + unit("distance")) + tile("Vertical descent", value(sum("descent"), "height") + " " + unit("height")) +
    tile("Top speed", value(saved.length ? maximum("maxSpeed") : 0, "speed") + " " + unit("speed")) + tile("Time skiing", timeLabel(sum("skiTime"))) +
    tile("Total distance", value(sum("total"), "distance") + " " + unit("distance")) + tile("Highest altitude", saved.length ? value(maximum("maxAlt"), "height") + " " + unit("height") : "—") + '</div>';
}
function openSession(entry) {
  if (!entry || !android || entry.sample) return entry;
  const item = JSON.parse(android.session(entry.id));
  return { ...blank, ...entry, ...item };
}
function shownRoute() {
  const item = data();
  if (mapSource) return mapSource;
  if (item.path.length || active.status !== "idle") return item;
  mapSource = openSession(history.find(entry => !entry.sample)) || null;
  return mapSource || blank;
}
function loadMapCatalog() {
  const builtIn = [{ id: "faschina", name: "Fontanella–Faschina" }];
  if (!android?.mapCatalog) return builtIn.concat(previewPacks);
  try { return builtIn.concat(JSON.parse(android.mapCatalog())); }
  catch (_) { return builtIn; }
}
function loadTerrain(id) {
  if (mapCache.has(id) || pendingMaps.has(id)) return;
  pendingMaps.add(id);
  const source = Promise.resolve().then(() => android?.mapPack
    ? JSON.parse(android.mapPack(id))
    : fetch("maps/faschina.json").then(response => {
      if (!response.ok) throw new Error("Offline map unavailable");
      return response.json();
    }));
  source.then(pack => mapCache.set(id, Terrain.validate(pack)))
    .catch(() => mapCache.set(id, null))
    .finally(() => {
      pendingMaps.delete(id);
      if ((tab === "map" && id === mapArea) || tab === "compare") render();
    });
}
function selectMap(id) {
  mapArea = id;
  mapLayer = "terrain";
  try { localStorage.setItem("ridgeline-map-area", JSON.stringify(id)); } catch (_) {}
  if (tab === "map") render();
}
function importTerrain() {
  if (android?.importMap) { android.importMap(); return; }
  const input = document.createElement("input");
  input.type = "file";
  input.accept = ".json,application/json";
  input.addEventListener("change", async () => {
    const file = input.files[0];
    if (!file) return;
    try {
      if (file.size > 6000000) throw new Error("Offline map is too large");
      const pack = Terrain.validate(JSON.parse(await file.text()));
      const id = "preview-map-" + Date.now();
      previewPacks.push({ id, name: pack.name });
      mapCache.set(id, pack);
      mapCatalog = loadMapCatalog();
      selectMap(id);
      notify("Offline map imported.");
    } catch (_) { notify("Choose a valid Ridgeline map JSON file."); }
  }, { once: true });
  input.click();
}
function mapJobStatus() {
  if (!android?.mapJobs) return;
  const frame = android.mapJobs();
  if (frame === mapJobFrame) return;
  mapJobFrame = frame;
  const previous = mapJobsState;
  mapJobsState = JSON.parse(frame);
  if (!coordinatesSelected && JSON.stringify(previous.search) !== JSON.stringify(mapJobsState.search)) {
    downloadPlaces = mapJobsState.search?.places ?? [];
    showDownloadPlaces();
  }
  const job = mapJobsState.download;
  if (job?.state === "done" && job.id && job.id !== lastDownloadedMap) {
    lastDownloadedMap = job.id;
    try { localStorage.setItem("ridgeline-last-downloaded-map", JSON.stringify(job.id)); } catch (_) {}
    mapCatalog = loadMapCatalog();
    selectMap(job.id);
    if (dialog.querySelector("#map-search") && dialog.open) dialog.close();
    notify(job.message);
  }
  showMapJob();
}
function openMapDownload() {
  if (!android?.downloadMap) {
    modal("Download a ski area", "Search and download maps in the Android app. This preview includes Fontanella–Faschina.",
      button("Done", "primary", "", "close"));
    return;
  }
  modal("Download a ski area", "Search for a place or enter latitude, longitude. Downloaded maps open offline.",
    '<form id="map-search" class="map-search-form"><label for="map-query">Resort or coordinates</label>' +
    '<div class="map-search-line"><input id="map-query" type="search" maxlength="120" required placeholder="Place name or 47.2, 10.1">' +
    '<button type="submit" class="secondary">Search</button></div></form>' +
    '<div id="map-search-status" class="map-job-status" role="status"></div><div id="map-results" class="map-results"></div>' +
    '<div class="map-download-options"><label for="map-size">Coverage</label><select id="map-size">' +
    '<option value="8">8 × 8 km</option><option value="12" selected>12 × 12 km</option><option value="16">16 × 16 km</option></select></div>' +
    '<div id="map-download-status" class="map-job-status" role="status"></div>' +
    button("Close", "secondary", "", "close") +
    button("Download area", "primary", "", "map-download-start", 'id="map-download-start" disabled'));
  showDownloadPlaces();
  showMapJob();
}
function showDownloadPlaces(message) {
  const results = dialog.querySelector("#map-results");
  if (!results) return;
  const search = mapJobsState.search;
  const status = dialog.querySelector("#map-search-status");
  status.textContent = message ?? (search?.state === "done" && !downloadPlaces.length
    ? "No matching areas. Try a nearby village or enter coordinates." : search?.message ?? "");
  results.innerHTML = downloadPlaces.map((place, index) => button(Terrain.escape(place.name), "secondary map-result", "",
    "map-result", 'data-place="' + index + '" aria-pressed="' + Boolean(downloadPlace === place) + '"')).join("");
  refreshMapDownloadButton();
}
function showMapJob() {
  const download = mapJobsState.download;
  const status = dialog.querySelector("#map-download-status");
  if (status) status.textContent = download?.state === "working" || download?.state === "error" ? download.message : "";
  refreshMapDownloadButton();
  const progress = screen.querySelector("[data-map-progress]");
  if (progress) progress.textContent = download?.state === "working" ? download.message : "";
}
function refreshMapDownloadButton() {
  const download = dialog.querySelector("#map-download-start");
  if (download) download.disabled = !downloadPlace || mapJobsState.download?.state === "working";
}
function searchForArea(query) {
  downloadPlace = null;
  downloadPlaces = [];
  const coordinates = query.match(/^([+-]?\d+(?:\.\d+)?)\s*,\s*([+-]?\d+(?:\.\d+)?)$/);
  coordinatesSelected = Boolean(coordinates);
  if (coordinates) {
    const lat = Number(coordinates[1]), lon = Number(coordinates[2]);
    if (Math.abs(lat) > 79 || Math.abs(lon) > 180) {
      showDownloadPlaces("Enter latitude from −79 to 79 and longitude from −180 to 180.");
      return;
    }
    downloadPlace = { name: lat.toFixed(4) + ", " + lon.toFixed(4), lat, lon };
    downloadPlaces = [downloadPlace];
    showDownloadPlaces("Coordinates selected.");
    return;
  }
  mapJobFrame = "";
  if (android.searchMaps(query)) {
    mapJobsState = { ...mapJobsState, search: null };
    showDownloadPlaces("Searching for places…");
    mapJobStatus();
  } else {
    showDownloadPlaces("Please wait a moment and try again.");
  }
}
function startMapDownload() {
  if (!android?.downloadMap || !downloadPlace) return;
  const { name, lat, lon } = downloadPlace;
  const size = Number(dialog.querySelector("#map-size").value);
  if (!android.downloadMap(name, lat, lon, size)) {
    dialog.querySelector("#map-download-status").textContent = "Could not start. Check the area or wait for the current download.";
    return;
  }
  mapJobStatus();
}
function coversRoute(pack, points) {
  const [west, south, east, north] = pack.bounds;
  return points.some(point => point.lat >= south && point.lat <= north && point.lon >= west && point.lon <= east);
}
function mapScene(item) {
  const pack = mapCache.get(mapArea);
  const points = reviewMapPoints(item);
  const covered = pack && coversRoute(pack, points);
  const terrainLayer = mapLayer === "terrain" || mapLayer === "pistes" || (mapLayer === "auto" && (!points.length || covered));
  const visiblePack = terrainLayer && pack ? pack : null;
  const key = (visiblePack ? mapArea : "track") + ":" + (item.id || "empty") + ":" + (replay.scope?.from ?? "all");
  return { points, covered, terrainLayer, visiblePack, key };
}
function mapPage() {
  const item = shownRoute();
  prepareReplay(item);
  const catalog = mapCatalog || (mapCatalog = loadMapCatalog());
  if (!catalog.some(area => area.id === mapArea)) mapArea = "faschina";
  const bounds = mapCache.get(mapArea)?.bounds || catalog.find(area => area.id === mapArea)?.bounds;
  if (mapLayer === "auto" && bounds && !coversRoute({ bounds }, item.path)) {
    const match = catalog.find(area => area.bounds && coversRoute(area, item.path));
    if (match) mapArea = match.id;
  }
  loadTerrain(mapArea);
  const { points, covered, terrainLayer, visiblePack, key } = mapScene(item);
  const hasRoute = points.length > 1;
  const area = catalog.find(entry => entry.id === mapArea);
  const options = catalog.map(entry => '<option value="' + Terrain.escape(entry.id) + '"' +
    (entry.id === mapArea ? ' selected' : '') + '>' + Terrain.escape(entry.name) + '</option>').join("");
  const loading = pendingMaps.has(mapArea);
  const copy = visiblePack ? visiblePack.name + (item.sample ? " · sample route" : "") : loading ? "Loading offline terrain…" : covered || !points.length
    ? "Offline GPS route · north up" : "GPS route · outside the installed terrain";
  const terrainPill = button("Terrain", "map-tab", "mountain", "map-terrain", 'aria-pressed="' + Boolean(terrainLayer && mapLayer !== "pistes") + '"');
  const pistePill = button("Pistes", "map-tab", "ski", "map-pistes", 'aria-pressed="' + (mapLayer === "pistes") + '"');
  const trackPill = button("Track", "map-tab", "map", "map-track", 'aria-pressed="' + !terrainLayer + '"');
  return '<header class="terrain-heading">' + (routeReturn ? button('', 'icon-button route-back', 'back', 'route-back', 'aria-label="Back to session"') : '') + '<div><h1 class="page-title">' + (visiblePack ? "Terrain map" : "Route map") +
    '</h1><p class="page-copy">' + Terrain.escape(copy) + '</p></div>' +
    button("Download map", "secondary map-import", "", "map-download-open") + '</header>' +
    '<div class="map-stage"><div class="map-toolbar"><div class="map-switch" aria-label="Map layer">' + terrainPill + pistePill + trackPill +
    '</div>' + (hasRoute ? mapLabelPicker() : '<span class="offline-tag"><i></i>OFFLINE</span>') + '</div>' +
    '<div class="' + (mapLayer === "pistes" ? "piste-view" : "") + '">' +
    viewport.create(visiblePack, points, key, settings.imperial, replayMarkers(item, reviewMapPoints(item)), mapSpeedColors, !videoSync) + '</div>' +
    '<div class="map-bottom">' + routeReplayControls(item) +
    (hasRoute ? mapRouteLegend(visiblePack) : "") +
    videoMapControls(item) +
    (visiblePack ? '<div class="map-credit">' + button("© OpenStreetMap contributors", "", "", "map-osm-credit") +
      '<span>·</span>' + button("Mapzen Terrain Tiles", "", "", "map-terrain-credit") + '</div>' : "") +
    '</div></div><div class="map-area"><label for="offline-area">Offline area</label><select id="offline-area">' + options +
    '</select></div><div class="map-job-status" data-map-progress role="status">' +
    (mapJobsState.download?.state === "working" ? Terrain.escape(mapJobsState.download.message) : "") + '</div>' +
    (visiblePack?.mappedFeatures === false ? '<p class="map-job-status">Terrain available offline. Pistes and lifts were unavailable during this download.</p>' : "") +
    '<div class="map-footer">' +
    (item.path.length ? button("Export GPX", "secondary", "share", "export") : "") +
    button("Import map", "secondary", "", "map-import") +
    (terrainLayer && !visiblePack && !loading ? '<p class="page-copy">' + Terrain.escape(area.name) + ' could not be loaded.</p>' : "") + '</div>';
}
function settingsPage() {
  return pageIntro("Settings", "Tune tracking for your next ski day.") +
    '<div class="surface"><label class="setting"><div><h3>Units</h3><p>Speed, distance, and elevation</p></div><select id="units"><option value="metric"' + (settings.imperial ? "" : " selected") + '>Metric</option><option value="imperial"' + (settings.imperial ? " selected" : "") + '>Imperial</option></select></label>' +
    '<label class="setting"><div><h3>Automatic lift pause</h3><p>Keep logging the route while uphill travel is excluded from downhill stats.</p></div><input id="auto" type="checkbox"' + (settings.auto ? " checked" : "") + '></label></div>' +
    (android ? '<div class="surface"><h3>Background recording</h3><p>Start a session before locking your screen or switching apps. If your phone interrupts recording, review its battery settings for Ridgeline.</p><div class="support">' + button("Battery settings", "secondary", "settings", "battery") + '</div></div>' : "") +
    '<div class="surface"><h3>Free and offline</h3><p>All features are included. Sessions and location data stay on this device. Sharing a GPX file is optional.</p></div>' +
    '<div class="surface"><h3>Sample dashboard</h3><p>Explore a sample ski day. Sample sessions are excluded from lifetime stats.</p><div class="support">' + button(demo ? "Hide sample" : "Show sample", "secondary", "mountain", "demo", android && active.status !== "idle" ? "disabled" : "") + '</div></div>';
}

function updateFullscreenButton() {
  const button = screen.querySelector(".map-expand");
  if (!button) return;
  const label = mapFullscreen ? "Exit fullscreen map" : "Fullscreen map";
  button.setAttribute("aria-label", label);
  button.title = label;
  button.querySelector("path").setAttribute("d", mapFullscreen
    ? "M4 9h5V4m6 0v5h5M4 15h5v5m6 0v-5h5" : "M4 9V4h5m6 0h5v5M4 15v5h5m6 0h5v-5");
}

function setMapFullscreen(enabled) {
  if (mapFullscreen === enabled) return;
  if (enabled) mapScrollY = window.scrollY;
  mapFullscreen = enabled;
  document.body.classList.toggle("map-fullscreen", enabled);
  updateFullscreenButton();
  if (android?.setMapFullscreen) android.setMapFullscreen(enabled);
  viewport.resize();
  if (!enabled) window.scrollTo(0, mapScrollY);
}

window.exitMapFullscreen = () => {
  if (!mapFullscreen) return;
  if (dialog.open) dialog.close();
  else {
    setMapFullscreen(false);
    screen.querySelector(".map-expand")?.focus({ preventScroll: true });
  }
};

document.addEventListener("keydown", event => {
  if (event.key === "Escape" && mapFullscreen && !dialog.open) {
    event.preventDefault();
    window.exitMapFullscreen();
  }
});

function render() {
  const focused = document.activeElement;
  const action = screen.contains(focused) ? focused.dataset.action : null;
  const id = action ? focused.dataset.id : null;
  if (tab !== "map" && tab !== "compare") setMapFullscreen(false);
  viewport.detach();
  screen.innerHTML = { track: () => dashboard(data()), sessions: sessionsPage, map: mapPage, compare: comparisonPage, stats: statsPage, settings: settingsPage }[tab]();
  if (tab === "map") {
    viewport.bind(screen.querySelector(".map-viewport"), routeMapPick);
    updateFullscreenButton();
    updateReplay();
    setPlaybackButton();
  } else if (tab === "compare") {
    const map = screen.querySelector(".map-viewport");
    if (map) {
      viewport.bind(map);
      updateFullscreenButton();
      paintComparison();
    }
  }
  if (action) {
    const control = [...screen.querySelectorAll("[data-action]")].find(element => element.dataset.action === action && element.dataset.id === id);
    if (control) control.focus({ preventScroll: true });
  }
  if (identity === tab) return;
  identity = tab;
  const highlighted = tab === "compare" ? "sessions" : tab;
  tabs.innerHTML = Object.entries(pages).map(([key, [glyph, label]]) => '<button data-action="tab-' + key + '"' + (highlighted === key ? ' aria-current="page"' : '') + '>' + icon(glyph) + label + '</button>').join("");
}
function navigate(page) {
  stopComparison();
  stopReplay();
  replay.item = null;
  routeReturn = null;
  tab = page;
  selected = null;
  mapSource = null;
  videoSync = null;
  render();
  window.scrollTo(0, 0);
}
function notify(message) {
  toast.textContent = message;
  toast.classList.add("show");
  clearTimeout(toastTimer);
  toastTimer = setTimeout(() => toast.classList.remove("show"), 3200);
}
function modal(title, copy, controls) {
  if (dialog.open) dialog.close();
  dialog.innerHTML = '<h2 id="modal-title">' + title + '</h2><p>' + copy + '</p><div class="row">' + controls + '</div>';
  dialog.setAttribute("aria-labelledby", "modal-title");
  dialog.showModal();
}
function saveSettings() {
  localStorage.setItem("ridgeline-settings", JSON.stringify(settings));
}
function saveRunCount(detected = false) {
  if (!android || !selected) return;
  const input = dialog.querySelector("#run-count");
  if (!detected && !input.reportValidity()) return;
  const id = selected.id;
  if (!android.setSessionRuns(id, detected ? -1 : input.valueAsNumber)) {
    notify("Could not save the run count.");
    return;
  }
  dialog.close();
  loadHistory();
  selected = openSession(history.find(item => item.id === id));
  render();
  notify("Run count updated.");
}
function saveDemo() {
  history = [{ ...sample(), id: "demo-" + Date.now(), status: "finished" }, ...history];
  localStorage.setItem("ridgeline-preview-sessions", JSON.stringify(history));
  recentlySavedDay = history[0].start;
}
function exportGpx(item) {
  if (!item.path.length) { notify("Record a route before exporting."); return; }
  if (android && !item.sample) { android.exportSession(item.id); return; }
  let points = "";
  item.path.forEach((point, index) => {
    if (point.break && index > 0) points += "</trkseg><trkseg>";
    points += '<trkpt lat="' + point.lat.toFixed(7) + '" lon="' + point.lon.toFixed(7) + '">' +
      (Number.isFinite(point.alt) ? '<ele>' + point.alt.toFixed(1) + '</ele>' : '') +
      '<time>' + new Date(point.t).toISOString() + '</time></trkpt>';
  });
  const gpx = '<?xml version="1.0" encoding="UTF-8"?><gpx version="1.1" creator="Ridgeline" xmlns="http://www.topografix.com/GPX/1/1"><trk><name>Ridgeline ski session</name><trkseg>' + points + '</trkseg></trk></gpx>';
  if (android) { android.exportGpx(gpx); return; }
  const link = document.createElement("a");
  link.href = URL.createObjectURL(new Blob([gpx], { type: "application/gpx+xml" }));
  link.download = "ridgeline-ski-session.gpx";
  link.click();
  const url = link.href;
  setTimeout(() => URL.revokeObjectURL(url), 1000);
}
function refreshNative() {
  if (!android) return;
  updateHudStatus();
  mapJobStatus();
  const latest = android.snapshot();
  if (latest === lastNativeSample) return;
  lastNativeSample = latest;
  const lastPoint = active.path.at(-1)?.t;
  active = { ...blank, ...JSON.parse(latest) };
  if (active.status !== "idle") demo = false;
  if (tab === "track" && !demo) render();
  if (tab === "map" && !mapSource && !demo && !viewport.dragging && lastPoint !== active.path.at(-1)?.t) {
    if (!replay.playing) render();
  }
}
function loadHistory() {
  if (android) history = JSON.parse(android.history());
}
window.onRidgelineEvent = event => {
  if (handleVideoEvent(event)) return;
  if (event === "comparison-file-size" || event === "comparison-file-error") {
    notify(event === "comparison-file-size" ? "Choose a GPX file under 6 MB." : "Could not read the GPX file.");
    return;
  }
  if (typeof event === "string" && event.startsWith("map-imported:")) {
    mapCatalog = loadMapCatalog();
    selectMap(event.slice("map-imported:".length));
    notify("Offline map installed.");
  } else if (event === "map-import-error") notify("Choose a valid Ridgeline map JSON file under 6 MB.");
  else if (event === "map-credit-error") notify("OpenStreetMap and Mapzen provide the offline map data.");
  else if (event === "saved") {
    const known = new Set(history.map(item => item.id));
    const savedId = active.id;
    loadHistory();
    recentlySavedDay = (history.find(item => item.id === savedId) ?? history.find(item => !known.has(item.id)))?.start ?? null;
    navigate("sessions");
    notify("Session saved.");
  }
  else if (event === "discarded") { navigate("track"); notify("Session discarded."); }
  else if (event === "empty") notify("No GPS data was recorded. The session was discarded.");
  else if (event === "permission") notify("Allow precise location to record a ski session.");
  else if (event === "gps-off") notify("Turn on device location to start GPS tracking.");
  else if (event === "storage") notify("Storage is unavailable. The session is still open.");
  else if (event === "unavailable") notify("Tracking is unavailable. Check location and try again.");
  else if (event === "export-error") notify("Could not export this route.");
  else if (event === "exported") notify("GPX file saved.");
  refreshNative();
};
document.addEventListener("change", event => {
  if (event.target.id === "video-clip") {
    chosenClip = event.target.value;
    renderVideoMenu(videoSession);
    return;
  }
  if (event.target.id === "offline-area") {
    selectMap(event.target.value);
    return;
  }
  if (event.target.id === "units") settings.imperial = event.target.value === "imperial";
  else if (event.target.id === "auto") {
    settings.auto = event.target.checked;
    if (android) android.setAutoPause(settings.auto);
  }
  else return;
  saveSettings();
  render();
});
document.addEventListener("submit", event => {
  if (event.target.id !== "map-search") return;
  event.preventDefault();
  searchForArea(event.target.querySelector("#map-query").value.trim());
});
document.addEventListener("click", event => {
  const control = event.target.closest("[data-action]");
  if (!control || control.disabled) return;
  const action = control.dataset.action;
  if (action.startsWith("tab-")) { navigate(action.slice(4)); return; }
  const current = tab === "sessions" ? selected : tab === "map" ? shownRoute() : data();
  if (action.startsWith("video-") && videoAction(action, current)) return;
  if (reviewAction(action, current, control) || handleRecapAction(action, control) || handleComparisonAction(action, current)) return;
  switch (action) {
    case "units":
      settings.imperial = !settings.imperial;
      saveSettings();
      render();
      break;
    case "session":
      selected = openSession(history.find(item => item.id === control.dataset.id));
      render();
      window.scrollTo(0, 0);
      break;
    case "edit-runs":
      modal("Edit run count", "This count is also used in Lifetime stats.",
        '<label class="run-count-input">Runs <input id="run-count" type="number" min="0" max="999" step="1" required value="' +
        runCount(current) + '"></label>' +
        button("Cancel", "secondary", "", "close") +
        (current.runOverride == null ? "" : button("Use detected", "secondary", "", "reset-runs")) +
        button("Save count", "primary", "", "save-runs"));
      dialog.querySelector("#run-count").select();
      break;
    case "save-runs":
      saveRunCount();
      break;
    case "reset-runs":
      saveRunCount(true);
      break;
    case "map-terrain":
    case "map-track":
    case "map-pistes":
      mapLayer = action.slice("map-".length);
      render();
      break;
    case "map-import":
      importTerrain();
      break;
    case "map-download-open":
      openMapDownload();
      break;
    case "map-download-start":
      startMapDownload();
      break;
    case "map-result":
      downloadPlace = downloadPlaces[Number(control.dataset.place)] ?? null;
      showDownloadPlaces();
      break;
    case "map-replay-center":
      viewport.centerReplay();
      break;
    case "map-fullscreen":
      setMapFullscreen(!mapFullscreen);
      break;
    case "map-fit":
      viewport.reset();
      break;
    case "map-zoom-in":
    case "map-zoom-out":
      viewport.zoom(action === "map-zoom-in" ? .75 : 1.33);
      break;
    case "map-osm-credit":
    case "map-terrain-credit": {
      const osm = action === "map-osm-credit";
      if (android?.openMapCredits) android.openMapCredits(osm);
      else window.open(osm ? "https://www.openstreetmap.org/copyright" : "https://registry.opendata.aws/terrain-tiles/", "_blank", "noopener");
      break;
    }
    case "slope-info":
      modal("How slope is measured",
        "Slope is the downhill angle along your route, in degrees. It uses roughly 50 m of horizontal travel. Saved sessions show the steepest supported stretch. Short, stopped, or incomplete GPS segments may have no reading.",
        button("Done", "primary", "", "close"));
      break;
    case "route":
      openRoute(current);
      break;
    case "gps":
      modal("Location and altitude",
        android ? "Ridgeline uses precise GPS and your phone’s barometer, when available. Start tracking here to keep recording while the screen is locked or you use another app." : "This preview shows sample measurements. The Android app uses GPS and the phone’s barometer when available.",
        button("Done", "primary", "", "close"));
      break;
    case "battery":
      if (android) android.openBatterySettings();
      break;
    case "demo":
      demo = !demo;
      demoState = "example";
      navigate("track");
      break;
    case "start":
      if (android) { demo = false; render(); android.start(settings.auto); }
      else { demo = true; demoState = "ski"; render(); notify("Sample recording started."); }
      break;
    case "pause":
    case "resume":
      if (android) android.command(action);
      else { demoState = action === "pause" ? "paused" : "ski"; render(); }
      break;
    case "finish":
      modal("Finish this session?", "Save the session to review its stats and route later.", button("Cancel", "secondary", "", "close") + button("Discard", "danger", "", "confirm-discard") + button("Save session", "primary", "", "save"));
      break;
    case "confirm-discard":
      modal("Discard this session?", "The current recording will be permanently deleted.", button("Keep recording", "secondary", "", "close") + button("Discard session", "danger", "", "discard"));
      break;
    case "discard":
    case "save":
      dialog.close();
      if (android) android.command(action);
      else {
        if (action === "save") saveDemo();
        demoState = "example";
        navigate(action === "save" ? "sessions" : "track");
        notify(action === "save" ? "Sample session saved." : "Sample session discarded.");
      }
      break;
    case "export":
      if (current) exportGpx(current);
      break;
    case "close":
      dialog.close();
      break;
  }
});
if (android) {
  loadHistory();
  refreshNative();
  setInterval(refreshNative, 1000);
}
render();
