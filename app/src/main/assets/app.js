"use strict";

// Lucide icons, bundled for offline use. See lucide-license.txt.
const paths = {
  mountain: '<path d="m8 3 4 8 5-5 5 15H2L8 3z"/><path d="M4.14 15.08c2.62-1.57 5.24-1.43 7.86.42 2.74 1.94 5.49 2 8.23.19"/>',
  snow: '<path d="M22 12h-2.48a2 2 0 0 0-1.93 1.46l-2.35 8.36a.25.25 0 0 1-.48 0L9.24 2.18a.25.25 0 0 0-.48 0l-2.35 8.36A2 2 0 0 1 4.49 12H2"/>',
  gps: '<line x1="2" x2="5" y1="12" y2="12"/><line x1="19" x2="22" y1="12" y2="12"/><line x1="12" x2="12" y1="2" y2="5"/><line x1="12" x2="12" y1="19" y2="22"/><circle cx="12" cy="12" r="7"/><circle cx="12" cy="12" r="3"/>',
  ski: '<path d="m8 3 4 8 5-5 5 15H2L8 3z"/>',
  sessions: '<path d="M8 2v4"/><path d="M16 2v4"/><rect width="18" height="18" x="3" y="4" rx="2"/><path d="M3 10h18"/><path d="M8 14h.01"/><path d="M12 14h.01"/><path d="M16 14h.01"/><path d="M8 18h.01"/><path d="M12 18h.01"/><path d="M16 18h.01"/>',
  map: '<path d="M14.106 5.553a2 2 0 0 0 1.788 0l3.659-1.83A1 1 0 0 1 21 4.619v12.764a1 1 0 0 1-.553.894l-4.553 2.277a2 2 0 0 1-1.788 0l-4.212-2.106a2 2 0 0 0-1.788 0l-3.659 1.83A1 1 0 0 1 3 19.381V6.618a1 1 0 0 1 .553-.894l4.553-2.277a2 2 0 0 1 1.788 0z"/><path d="M15 5.764v15"/><path d="M9 3.236v15"/>',
  stats: '<path d="M5 21v-6"/><path d="M12 21V9"/><path d="M19 21V3"/>',
  settings: '<path d="M9.671 4.136a2.34 2.34 0 0 1 4.659 0 2.34 2.34 0 0 0 3.319 1.915 2.34 2.34 0 0 1 2.33 4.033 2.34 2.34 0 0 0 0 3.831 2.34 2.34 0 0 1-2.33 4.033 2.34 2.34 0 0 0-3.319 1.915 2.34 2.34 0 0 1-4.659 0 2.34 2.34 0 0 0-3.32-1.915 2.34 2.34 0 0 1-2.33-4.033 2.34 2.34 0 0 0 0-3.831A2.34 2.34 0 0 1 6.35 6.051a2.34 2.34 0 0 0 3.319-1.915"/><circle cx="12" cy="12" r="3"/>',
  play: '<path d="M5 5a2 2 0 0 1 3.008-1.728l11.997 6.998a2 2 0 0 1 .003 3.458l-12 7A2 2 0 0 1 5 19z"/>',
  video: '<path d="m16 13 5.223 3.482a.5.5 0 0 0 .777-.416V7.87a.5.5 0 0 0-.752-.432L16 10.5"/><rect x="2" y="6" width="14" height="12" rx="2"/>',
  pause: '<rect x="14" y="3" width="5" height="18" rx="1"/><rect x="5" y="3" width="5" height="18" rx="1"/>',
  stop: '<rect width="18" height="18" x="3" y="3" rx="2"/>',
  share: '<path d="M12 2v13"/><path d="m16 6-4-4-4 4"/><path d="M4 12v8a2 2 0 0 0 2 2h12a2 2 0 0 0 2-2v-8"/>',
  chevron: '<path d="m9 18 6-6-6-6"/>',
  back: '<path d="m12 19-7-7 7-7"/><path d="M19 12H5"/>',
  lift: '<path d="M10 3h.01"/><path d="M14 2h.01"/><path d="m2 9 20-5"/><path d="M12 12V6.5"/><rect width="16" height="10" x="4" y="12" rx="3"/><path d="M9 12v5"/><path d="M15 12v5"/><path d="M4 17h16"/>',
  clock: '<circle cx="12" cy="12" r="10"/><path d="M12 6v6l4 2"/>',
  speed: '<path d="m12 14 4-4"/><path d="M3.34 19a10 10 0 1 1 17.32 0"/>',
  distance: '<circle cx="6" cy="19" r="3"/><path d="M9 19h8.5a3.5 3.5 0 0 0 0-7h-11a3.5 3.5 0 0 1 0-7H15"/><circle cx="18" cy="5" r="3"/>',
  vertical: '<path d="M12 17V3"/><path d="m6 11 6 6 6-6"/><path d="M19 21H5"/>',
  runs: '<path d="M4 22V4a1 1 0 0 1 .4-.8A6 6 0 0 1 8 2c3 0 5 2 7.333 2q2 0 3.067-.8A1 1 0 0 1 20 4v10a1 1 0 0 1-.4.8A6 6 0 0 1 16 16c-3 0-5-2-8-2a6 6 0 0 0-4 1.528"/>',
  slope: '<path d="M22 18a2 2 0 0 1-2 2H3c-1.1 0-1.3-.6-.4-1.3L20.4 4.3c.9-.7 1.6-.4 1.6.7Z"/>',
  timer: '<line x1="10" x2="14" y1="2" y2="2"/><line x1="12" x2="15" y1="14" y2="11"/><circle cx="12" cy="14" r="8"/>',
  compare: '<circle cx="5" cy="6" r="3"/><path d="M12 6h5a2 2 0 0 1 2 2v7"/><path d="m15 9-3-3 3-3"/><circle cx="19" cy="18" r="3"/><path d="M12 18H7a2 2 0 0 1-2-2V9"/><path d="m9 15 3 3-3 3"/>',
  download: '<path d="M12 15V3"/><path d="M21 15v4a2 2 0 0 1-2 2H5a2 2 0 0 1-2-2v-4"/><path d="m7 10 5 5 5-5"/>',
  plus: '<path d="M5 12h14"/><path d="M12 5v14"/>',
  minus: '<path d="M5 12h14"/>',
  fit: '<path d="M3 7V5a2 2 0 0 1 2-2h2"/><path d="M17 3h2a2 2 0 0 1 2 2v2"/><path d="M21 17v2a2 2 0 0 1-2 2h-2"/><path d="M7 21H5a2 2 0 0 1-2-2v-2"/>',
  expand: '<path d="M15 3h6v6"/><path d="m21 3-7 7"/><path d="m3 21 7-7"/><path d="M9 21H3v-6"/>',
  collapse: '<path d="m14 10 7-7"/><path d="M20 10h-6V4"/><path d="m3 21 7-7"/><path d="M4 14h6v6"/>'
};
const icon = name => '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.75" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true">' + paths[name] + '</svg>';
const android = window.Ridgeline;
if (android) document.documentElement.classList.add("native-app");
const screen = document.querySelector("#screen");
const dialog = document.querySelector("#dialog");
const tabs = document.querySelector("#tabs");
const toast = document.querySelector("#toast");
const pages = { track: ["snow", "Track"], sessions: ["sessions", "Sessions"], map: ["map", "Map"], stats: ["stats", "Stats"], settings: ["settings", "Settings"] };
const defaults = { light: false, imperial: false, auto: true, scale: "100", animations: true, theme: "glacier" };
const displayOptions = {
  scale: { "90": "90%", "100": "100%", "110": "110%", "120": "120%" },
  theme: { glacier: "Glacier", twilight: "Twilight", ember: "Ember", pine: "Pine", alpenglow: "Alpenglow", polar: "Polar", aurora: "Aurora", midnight: "Midnight", contrast: "High contrast" }
};

function applyDisplay() {
  for (const [key, choices] of Object.entries(displayOptions)) {
    if (!Object.hasOwn(choices, settings[key])) settings[key] = defaults[key];
  }
  const summary=document.getElementById("summary-display");
  if(summary) summary.textContent=appearanceSummary();
  document.documentElement.dataset.theme = settings.theme;
  document.documentElement.dataset.mode = settings.light ? "light" : "dark";
  document.documentElement.dataset.motion = settings.animations ? "on" : "off";
  document.querySelector('meta[name="theme-color"]').content=getComputedStyle(document.documentElement).getPropertyValue("--bg").trim();
  document.querySelectorAll(".theme-sample").forEach(el=>el.setAttribute("aria-pressed",String(el.dataset.theme===settings.theme)));
  document.documentElement.style.setProperty("--scale", Number(settings.scale) / 100);
}

function scenicRidge(){
  return '<svg class="scenic-ridge" aria-hidden="true" viewBox="0 0 320 92" preserveAspectRatio="none">'+
    '<circle cx="248" cy="31" r="20" fill="var(--ice)" opacity=".8"/>'+
    '<path fill="var(--blue)" opacity=".36" d="M0 64 43 42 57 47 102 23 141 49 178 31 208 48 235 31 251 44 290 19 320 38V92H0Z"/>'+
    '<path fill="var(--ice)" opacity=".82" d="M0 79 60 51 84 58 122 39 134 42 183 8 196 23 205 26 233 51 253 54 273 41 320 65V92H0Z"/>'+
    '<path fill="var(--selected)" d="M0 83 63 55 95 64 122 39 118 52 137 47 152 39 183 8 170 34 174 32 160 52 185 32 200 48 197 38 216 55 209 43 240 60 275 45 320 66V92H0Z"/>'+
    '<path fill="var(--panel)" d="M0 69 44 65 70 72 105 63 130 74 157 68 184 75 216 60 240 69 292 46 320 56V92H0Z"/>'+
    '<path fill="none" stroke="var(--ice)" opacity=".45" d="M150 80 190 73 216 60 240 69 292 46 320 56"/></svg>';
}

function appearance(){
  return '<section class="surface display-settings">'+
    '<label class="setting daylight"><strong>Light mode</strong><input type="checkbox" id="light"'+(settings.light?" checked":"")+'></label><h3>Colour theme</h3>'+
    '<div class="theme-gallery" role="group" aria-label="Colour theme">'+Object.entries(displayOptions.theme).map(([id,name])=>
      '<button class="theme-sample" data-action="pick-theme" data-theme="'+id+'" aria-pressed="'+(settings.theme===id)+'">'+scenicRidge()+
      '<span>'+name+'</span></button>').join("")+'</div>'+
    displayPicker("scale","Interface size")+
    '<label class="setting"><div><h3>Animations</h3><p>Tab changes, menus and button feedback. Respects system reduced motion.</p></div>'+
    '<input type="checkbox" id="animations"'+(settings.animations?' checked':'')+'></label>';
}

function enterView(node) {
  if(!node || !settings.animations || matchMedia("(prefers-reduced-motion: reduce)").matches) return;
  node.animate?.([{opacity:.55,transform:"translateY(6px)"},{opacity:1,transform:"translateY(0)"}],
    {duration:185,easing:"cubic-bezier(.2,.8,.2,1)"});
}

function displayPicker(key, title) {
  const options = Object.entries(displayOptions[key]).map(([value, name]) =>
    '<option value="' + value + '"' + (value === settings[key] ? ' selected' : '') + '>' + name + '</option>');
  return '<label class="setting"><strong>' + title + '</strong><select id="' + key + '">' + options.join("") + '</select></label>';
}
const blank = { status: "idle", path: [], ski: 0, up: 0, total: 0, descent: 0, climb: 0, maxSpeed: 0, skiAvg: 0, avg: 0, altitude: null, maxAlt: null, minAlt: null, runs: 0, slope: null, elapsed: 0, skiTime: 0 };
let settings;
let tab = android?.openStats?.() ? "stats" : !android && location.hash === "#map" ? "map" : "track";
let selected = null;
let mapSource = null;
const viewport = new Terrain.Viewport();
const mapCache = new Map();
const pendingMaps = new Map();
const previewPacks = [];
let mapCatalog;
let mapArea = readLocal("ridgeline-map-area", "faschina");
let mapLayer = "auto";
let chosenSkiTrack = -1;
const skiNetworks = new WeakMap();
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
settings = { ...defaults, ...readLocal("ridgeline-settings", {}), ...JSON.parse(android?.backupSettings?.() ?? "{}") };
applyDisplay();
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
function titleFor(item) { if(item.activityName)return Terrain.escape(item.activityName); return "Day " + dayNumber(item) + " · " + season(item.start); }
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
  height: [1, 3.28084, "m", "ft", 0],
  slope: [1, 1, "°", "°", 1],
  g: [1, 1, "g", "g", 2]
};
function value(number, measure, places) {
  if (!Number.isFinite(number)) return "—";
  const [metric, imperial,,, decimals] = measures[measure];
  return (number * (settings.imperial ? imperial : metric)).toFixed(places ?? decimals);
}
function unit(measure) { return measures[measure][settings.imperial ? 3 : 2]; }
function metric(label, symbol, number, measure, firstLabel, firstValue, secondLabel, secondValue) {
  const alternate = measures[measure][settings.imperial ? 2 : 3];
  const card = '<section class="metric"><h2 class="metric-title">' + icon(symbol) + label +
    '</h2><div class="reading"><strong>' + value(number, measure) + '</strong><button class="units" data-action="units" aria-label="Switch measurement units"><span>' + alternate + '</span><span>' + unit(measure) +
    '</span></button></div></section>';
  const breakdown = '<div class="breakdown"><h3>' + label + ' · ' + unit(measure) + '</h3><div class="metric-detail"><div><span>' + firstLabel + '</span><strong>' + firstValue +
    '</strong></div><div><span>' + secondLabel + '</span><strong>' + secondValue + '</strong></div></div></div>';
  return { card, breakdown };
}
function mini(label, symbol, number, action) {
  return '<section class="mini"><h2 class="mini-label">' + (symbol ? icon(symbol) : '') + label +
    '</h2><strong>' + number + '</strong>' +
    (action ? button("", "mini-explain", "", action, 'aria-label="How slope is measured"') : "") + '</section>';
}
function button(label, type, glyph, action, attrs = "") {
  return '<button class="' + type + '" data-action="' + action + '" ' + attrs + '>' + (glyph ? icon(glyph) : "") + label + '</button>';
}
function profile(item) {
  return RouteReview.chart(RouteReview.route(item).points, "alt", "d");
}
function runCount(item) { return item.runOverride ?? item.runRanges?.length ?? item.runs; }
// Keep disclosures open across GPS refreshes without persisting them across pages.
function disclosure(id, title, glyph, content, expanded = false) {
  return '<section class="fold">' + button(icon(glyph) + '<span>' + title + '</span>' + icon("chevron"),
    "fold-toggle", "", "disclose", 'data-id="' + id + '" aria-controls="' + id + '" aria-expanded="' + expanded + '"') +
    '<div class="fold-body" id="' + id + '"' + (expanded ? "" : " hidden") + '>' + content + '</div></section>';
}
function setDisclosure(control, open) {
  control.setAttribute("aria-expanded", String(open));
  control.nextElementSibling.hidden = !open;
}
function dashboard(item, review = false, preview = false) {
  const current = item.status;
  const automatic = review ? item.autoPause ?? true : settings.auto;
  const slope = review || current === "paused" ? item.maxSlope : item.slope;
  const altitude = review
    ? metric("Max altitude", "mountain", item.maxAlt, "height", "Min", value(item.minAlt, "height"),
      "Range", value(Number.isFinite(item.maxAlt) && Number.isFinite(item.minAlt) ? item.maxAlt - item.minAlt : null, "height"))
    : metric("Altitude", "mountain", item.altitude ?? item.path.at(-1)?.alt, "height", "Max", value(item.maxAlt, "height"), "Min", value(item.minAlt, "height"));
  const readings = [
    metric("Max speed", "speed", item.maxSpeed, "speed", "Ski avg", value(item.skiAvg, "speed"), "Trip avg", value(item.avg, "speed")),
    metric("Ski distance", "distance", item.ski, "distance", "Ascent", value(item.up, "distance"), "Total", value(item.total, "distance")),
    metric("Ski vertical", "vertical", item.descent, "height", "Ascent", value(item.climb, "height"), "Total", value(item.climb + item.descent, "height")),
    altitude
  ];
  if(review)return sessionDetail(item,readings,automatic);
  const statuses = { idle: "Ready to track", waiting: "Waiting for GPS", ready: "Tracking · finding direction", ski: "Recording descent", lift: settings.auto ? "Lift detected · ski stats paused" : "Tracking uphill movement", flat: "Tracking · waiting for descent", paused: "Recording paused", example: "Sample descent", finished: "Saved session" };
  const tracked = !["idle", "example"].includes(current);
  const primary = tracked && current !== "paused" ? button("Pause tracking", "primary", "pause", "pause") : button(current === "paused" ? "Resume tracking" : "Start tracking", "primary", "play", current === "paused" ? "resume" : "start");
  const secondary = tracked ? button("Finish", "danger", "stop", "finish") : button("Sessions", "secondary", "sessions", "tab-sessions");
  const minimal = '<div class="track-readings"><div class="grid">' +
    readings.map(r => r.card).join("") + '</div><div class="mini-grid">' +
    mini("Runs", "", runCount(item)) +
    mini(current === "paused" ? "Max slope" : "Slope", "", Number.isFinite(slope) ? slope + "°" : "—", "slope-info") +
    mini("Duration", "", timeLabel(item.elapsed)) + '</div></div>';
  if (preview) return minimal;

  const link = (label, glyph, action, attrs = "") =>
    button('<span>'+label+'</span>'+icon("chevron"), "day-link", glyph, action, attrs);
  const tools = link("Route", "map", "route") + link("Lifetime stats", "stats", "tab-stats") +
    link("Export GPX", "share", "export", item.path.length ? "" : "disabled");
  const values = deck(item);
  const details = (item.path.length > 1 ?
    link("Runs & lifts","ski","review-trips") + link("Session charts","stats","review-charts") : "") +
    drawDeck(item, [[7,false,true]]) +
    '<dl class="track-values">'+values.map(([label, amount], index) => index === 7 ? "" :
      '<div><dt>'+label+'</dt><dd>'+amount+'</dd></div>').join("")+'</dl>' +
    '<div class="grid">'+readings.map(r => r.breakdown).join("")+'</div>' +
    '<div class="coordinates"><div><span>LAT</span>'+formatCoordinate(item.lat,false)+'</div>' +
    '<div><span>LON</span>'+formatCoordinate(item.lon,true)+'</div></div>';
  const state = item.sample ? "demo" : current === "ski" ? "live" : current;
  return '<article class="track-home"><header class="topbar">'+scenicRidge()+
    '<div><div class="kicker">Ridgeline</div><h1>'+titleFor(item)+'</h1></div>' +
    button("", "icon-button", "gps", "gps", 'aria-label="GPS status"')+'</header>' +
    '<div class="status"><div class="status-line"><span class="dot '+state+'"></span>'+statuses[current] +
    '</div><span class="chip">'+(item.sample ? "Demo data" : automatic ? "Auto lift pause" : "Manual pause")+'</span></div>' +
    '<div class="actions">'+primary+secondary+'</div>' +
    tourOffer() + '<section class="track-board" aria-label="Dashboard">'+board(item,minimal)+
    (item.path.length > 1 ? profile(item) : "")+'</section>' +
    '<div class="day-menu">'+disclosure("metrics","Detailed stats & GPS","stats",details)+
    disclosure("tools","Route & export","share",tools)+link("Edit dashboard","settings","studio")+'</div></article>';
}
function pageIntro(title, copy) {
  return '<h1 class="page-title">' + title + '</h1><p class="page-copy">' + copy + '</p>';
}
let sessionListOffset=0;

function sessionsPage() {
  if(selected) return dashboard(selected,true);
  const items=[...history].sort((a,b)=>b.start-a.start);
  const month=new Intl.DateTimeFormat(undefined,{month:"long",year:"numeric"});
  const weekday=new Intl.DateTimeFormat(undefined,{weekday:"short"});
  let group="",list="";
  for(const item of items){
    const stamp=month.format(item.start);
    if(stamp!==group){
      if(group)list+='</div>';
      group=stamp;
      list+='<h2 class="log-month">'+stamp+'</h2><div class="log-list">';
    }
    const runs=runCount(item);
    const date='<span class="log-date">'+weekday.format(item.start)+'<b>'+new Date(item.start).getDate()+'</b></span>';
    const title=item.sample?"Sample session":titleFor(item);
    const body='<span class="log-body"><b>'+title+'</b><small>'+runs+(runs===1?" run":" runs")+' · '+timeLabel(item.elapsed)+'</small></span>';
    list+=button(date+body+'<strong>'+measured(item.ski,"distance")+'</strong>'+icon("chevron"),
      "log-row","","session",'data-id="'+Terrain.escape(item.id)+'"');
  }
  return '<div class="logbook"><header><h1>Sessions</h1>'+button("Import GPX","secondary","download","personal")+'</header>'+
    '<div class="log-switch">'+button("Holidays","","sessions","holidays")+button("Compare routes","","compare","compare-open")+'</div>'+
    (recentlySavedDay==null?"":recapCard(recentlySavedDay))+
    (list?list+'</div>':'<div class="surface empty"><h3>No saved sessions yet</h3><p>Record a ski day or import a GPX file.</p>'+button("Back to tracker","secondary","ski","tab-track")+'</div>')+'</div>';
}

function sessionDetail(item,readings,automatic){
  const personal=!item.sample,trace=item.path.length>1;
  const row=(name,glyph,action,attrs="")=>button('<span>'+name+'</span>'+icon("chevron"),"day-link",glyph,action,attrs);
  const section=(id,title,glyph,body)=>body?disclosure(id,title,glyph,body):"";
  const stat=(label,v)=>'<div><dt>'+label+'</dt><dd>'+v+'</dd></div>';
  const main='<dl class="day-highlights">'+stat("Ski distance",measured(item.ski,"distance"))+
    stat("Vertical",measured(item.descent,"height"))+'</dl><dl class="day-facts">'+
    stat("Runs",runCount(item))+stat("Max speed",measured(item.maxSpeed,"speed"))+stat("Duration",timeLabel(item.elapsed))+'</dl>';
  const extraStats=[
    ["Moving ski time",timeLabel(skiSeconds(item))],
    ["Max altitude",measured(item.maxAlt,"height")],
    ["Final altitude",measured(item.altitude,"height")],
    ["Final speed",measured(item.path.at(-1)?.speed,"speed")],
    ["Final slope",measured(item.slope,"slope")]
  ];
  const details=(trace?row("Session charts","stats","review-charts"):"")+
    row("Units · "+(settings.imperial?"Imperial":"Metric"),"settings","units")+
    row("Max slope · "+measured(item.maxSlope,"slope"),"slope","slope-info")+
    '<div class="day-values">'+extraStats.map(([label,v])=>'<div><span>'+label+'</span><b>'+v+'</b></div>').join("")+'</div>'+
    '<div class="grid">'+readings.map(r=>r.breakdown).join("")+'</div>'+
    '<div class="coordinates"><div><span>LAT</span>'+formatCoordinate(item.lat,false)+'</div><div><span>LON</span>'+formatCoordinate(item.lon,true)+'</div></div>'+
    '<small>'+(automatic?"Auto lift pause":"Manual pause")+(item.imports?' · Personal GPX · '+item.imports.length+' import(s) · GPS estimates':'')+'</small>';
  const analysis=(personal?row("Day timeline","clock","day-timeline")+row("Personal bests","timer","repeat-runs"):"")+
    row("Technique","ski","technique")+row("Piste difficulty","slope","difficulty-day")+
    (personal&&android?.mountainWeather?row("Mountain weather","mountain","day-weather"):"")+
    row("Compare with GPX","compare","compare-open");
  const edits=personal?(
    (android?.correctSection?row("Session editor","settings","edit-section")+row("Check lifts","lift","verify-lifts"):"")+
    (android?.trimSession&&trace?row("Trim recording","timer","trim-open"):"")+
    (android?row("Edit run count","runs","edit-runs"):"")+
    row("Add GPX data","download","personal")+
    (item.priorSession||item.canRestore?row("Undo merge","back","undo-import"):"")+
    row("Delete session","minus","session-delete")):"";
  const media=(canLinkVideo(item)?row("Videos","video","video-menu"):"")+row("Video recap","play","movie")+
    (personal?row("Share summary card","share","summary-card"):"")+row("Export GPX","download","export")+recapCard(item.start);
  const holidays=personal?readLocal(tripKey,[]).map((t,i)=>t.ids.includes(item.id)?
    row(Terrain.escape(t.name),"sessions","holiday-return",'data-id="'+i+'"'):"").join(""):"";
  return '<article class="day-view"><header class="topbar">'+button("","icon-button","back","tab-sessions",'aria-label="Back to sessions"')+
    '<div><small>'+formatDate(item.start)+' · '+RouteReview.clock(item.start)+'</small><h1>'+(item.sample?"Sample session":titleFor(item))+'</h1></div></header>'+
    '<div class="day-summary">'+main+(trace?profile(item):"")+'</div>'+
    '<div class="day-actions">'+button("View route","primary","map","route")+button("Runs & lifts","secondary","ski","review-trips",trace?"":"disabled")+'</div>'+
    '<div class="day-menu">'+section("metrics","Detailed stats & GPS","stats",details)+section("analysis","Run analysis","ski",analysis)+
    section("tools","Edit session","settings",edits)+section("media","Media & sharing","share",media)+holidays+'</div></article>';
}
function statsPage() {
  const saved = history.filter(item => !item.sample);
  const sum = key => saved.reduce((accumulator, item) => accumulator + (item[key] ?? 0), 0);
  const maximum = key => saved.reduce((result, item) => Number.isFinite(item[key]) ? Math.max(result, item[key]) : result, -Infinity);
  const stat = (label, amount) => '<div><dt>'+label+'</dt><dd>'+amount+'</dd></div>';
  const link = (label, glyph, action) =>
    button('<span>'+label+'</span>'+icon("chevron"), "day-link", glyph, action);
  const runs = saved.reduce((total, item) => total + runCount(item), 0);
  const moving = saved.reduce((seconds, item) => seconds + skiSeconds(item), 0);
  const more = '<dl class="lifetime-more">'+
    stat("Recorded time", timeLabel(sum("elapsed"))) +
    stat("Total distance", measured(sum("total"), "distance")) +
    stat("Highest altitude", measured(maximum("maxAlt"), "height")) + '</dl>' +
    '<p>Moving ski time includes descents and short traverses. Recorded time also includes lift rides and stops.</p>';
  return '<article class="lifetime"><h1 class="page-title">Lifetime stats</h1>' +
    '<div class="stats-switch" role="group" aria-label="Statistics">' +
    button("Overview", "", "", "stats-view", 'data-id="overview" aria-pressed="true" aria-controls="overview"') +
    button("Records", "", "", "stats-view", 'data-id="records" aria-pressed="false" aria-controls="records"') + '</div>' +
    '<div id="overview"><section class="day-menu lifetime-card" aria-label="Lifetime totals">' +
    '<dl class="lifetime-grid">'+stat("Ski distance", measured(sum("ski"),"distance")) +
    stat("Vertical descent", measured(sum("descent"),"height")) +
    stat("Sessions", saved.length) + stat("Downhill runs", runs) +
    stat("Top speed", measured(saved.length ? maximum("maxSpeed") : 0,"speed")) +
    stat("Moving ski time", timeLabel(moving)) + '</dl>' +
    disclosure("totals", "More totals & time", "clock", more) + '</section>' +
    recapCard() + '<div class="day-menu lifetime-links">' +
    link("Season map","play","season-film") + link("Ski passport","map","passport") +
    link("Resorts, pistes & lifts","mountain","piste-history") + link("Piste difficulty","slope","difficulty") +
    '</div></div><div id="records" hidden></div></article>';
}
function openSession(entry) {
  if (!entry || !android || entry.sample) return entry;
  const item = JSON.parse(android.session(entry.id));
  return { ...blank, ...entry, ...item };
}
// Retain only the latest saved day. A history refresh replaces the entry
// objects, invalidating both the prepared route and any outstanding read.
const mapReads = new Map();
let readToken = 0, latestDay = null;
function readMapData(kind, id) {
  return new Promise(resolve => {
    const token = ++readToken;
    mapReads.set(token, resolve);
    android.readMapData(token, kind, id);
  });
}
function prepareLatestDay(entry) {
  if (latestDay?.entry === entry) return latestDay;
  const request = latestDay = {entry, item:null};
  readMapData("session", entry.id).then(raw => {
    if (latestDay !== request) return;
    try {
      const session = JSON.parse(raw);
      if (!Array.isArray(session.path)) throw new Error("Missing session");
      request.item = {...blank,...entry,...session};
      RouteReview.route(request.item);
    } catch (_) {
      request.item = blank;
    }
    if (tab === "map" && !mapSource && active.status === "idle" && !demo) render();
  });
  return request;
}
function shownRoute() {
  const item = data();
  if (mapSource) return mapSource;
  if (item.path.length || active.status !== "idle") return item;
  const entry = history.find(entry => !entry.sample);
  mapSource = entry && android?.readMapData ? prepareLatestDay(entry).item : openSession(entry) || null;
  return mapSource || blank;
}
const builtIn = [{ id: "faschina", name: "Fontanella–Faschina" }];
function warmCatalog() {
  readMapData("catalog","").then(raw => {
    if (mapCatalog) return;
    try { mapCatalog = builtIn.concat(JSON.parse(raw)); }
    catch (_) { mapCatalog = builtIn; }
    if (tab === "map") render();
  });
}
function loadMapCatalog() {
  if (!android?.mapCatalog) return builtIn.concat(previewPacks);
  try { return builtIn.concat(JSON.parse(android.mapCatalog())); }
  catch (_) { return builtIn; }
}
function invalidateTerrain(id) {
  pendingMaps.delete(id);
  mapCache.delete(id);
}
function loadTerrain(id) {
  if (mapCache.has(id) || pendingMaps.has(id)) return;

  const source = android?.readMapData ? readMapData("terrain",id).then(JSON.parse)
    : Promise.resolve().then(() => android?.mapPack
    ? JSON.parse(android.mapPack(id))
    : fetch("maps/faschina.json").then(response => {
      if (!response.ok) throw new Error("Offline map unavailable");
      return response.json();
    }));
  pendingMaps.set(id, source);
  source.then(pack => pendingMaps.get(id) === source ? Terrain.validate(pack) : null)
    .catch(() => null)
    .then(pack => {
      if (pendingMaps.get(id) !== source) return;
      mapCache.set(id, pack);
      pendingMaps.delete(id);
      if ((tab === "map" && id === mapArea && mapLayer !== "plan" && mapLayer !== "track") || tab === "compare") render();
    });
}
function selectMap(id) {
  mapArea = id;
  if (mapLayer !== "pistes" && mapLayer !== "plan") mapLayer = "terrain";
  chosenSkiTrack = -1;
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
  if (tab === "map" && mapLayer === "plan" && JSON.stringify(previous.poster) !== JSON.stringify(mapJobsState.poster)) render();
  const update=mapJobsState.update;
  if(update?.id && JSON.stringify(update)!==JSON.stringify(previous.update)){
    if(update.state==="installed"){
      invalidateTerrain(update.id);
      mapCatalog=loadMapCatalog();
      if(tab==="map")render();
    }
    if(dialog.open && dialog.querySelector("#offline-manager"))drawOfflineManager();
    else if(update.state!=="working")notify(update.message);
  }
  const names = mapJobsState.names;
  if (names?.id && JSON.stringify(names) !== JSON.stringify(previous.names)) {
    if (names.state === "done") invalidateTerrain(names.id);
    if (tab === "map" && mapArea === names.id && mapLayer !== "plan") {
      render();
      if (previous.names?.state === "working") notify(names.message);
    }
  }
  const job = mapJobsState.download;
  if (job?.id && job.id !== lastDownloadedMap) {
    lastDownloadedMap = job.id;
    try { localStorage.setItem("ridgeline-last-downloaded-map", JSON.stringify(job.id)); } catch (_) {}
    mapCatalog = loadMapCatalog();
    if (!mapCatalog.some(area => area.id === job.id)) return;
    if (mapLayer === "plan") mapLayer = "terrain";
    selectMap(job.id);
    if (dialog.querySelector("#map-search") && dialog.open) dialog.close();
    notify(job.message);
  } else if (job?.state === "done" && previous.download?.state === "working" && previous.download.id === job.id) {
    invalidateTerrain(job.id);
    if (tab === "map" && mapArea === job.id && mapLayer !== "plan") render();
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
  modal("Download a ski area", "Search for a place or enter latitude, longitude. Terrain and pistes download together. Add an illustrated PDF or image in Plan.",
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
function skiMapNetwork(pack) {
  if (!skiNetworks.has(pack)) skiNetworks.set(pack, SkiMaps.browse(pack));
  return skiNetworks.get(pack);
}
function pickSkiTrack(index, focus = false) {
  const pack = mapCache.get(mapArea);
  const feature = pack && skiMapNetwork(pack).items[index];
  if (!feature) return;
  chosenSkiTrack = index;
  render();
  if (focus) viewport.focusSkiTrack(feature);
  if(feature.kind==="piste") pisteInfo(pack,feature);
}
function openSkiDirectory() {
  const pack = mapCache.get(mapArea);
  if (!pack) return;
  const items = skiMapNetwork(pack).items;
  const entries = items.map((item, index) => {
    const label = Terrain.escape(SkiMaps.describe(item));
    return button('<i style="background:' + SkiMaps.color(item) + '"></i>' + label,
      "secondary ski-directory-entry", "", "ski-find", 'data-id="' + index + '"');
  }).join("");
  modal("Pistes & lifts", Terrain.escape(pack.name),
    '<input class="ski-directory-search" id="ski-directory-search" type="search" aria-label="Find a piste or lift" placeholder="Find a number or name">' +
    '<div class="ski-directory">' + entries + '<p data-ski-no-results hidden>No matching pistes or lifts.</p></div>' +
    button("Close", "secondary", "", "close"));
}
function mapPage() {
  const item = shownRoute();
  prepareReplay(item);
  if (!mapCatalog && android?.readMapData) {
    return '<div class="map-stage atlas"><div class="atlas-wait" role="status">'+
      (routeReturn ? button("Back to session","secondary","back","route-back") : "")+
      'Opening offline maps…</div></div>';
  }
  const catalog = mapCatalog || (mapCatalog = loadMapCatalog());
  if (!catalog.some(area => area.id === mapArea)) mapArea = "faschina";
  let bounds = mapCache.get(mapArea)?.bounds || catalog.find(area => area.id === mapArea)?.bounds;
  if (mapLayer === "auto" && bounds && !coversRoute({ bounds }, item.path)) {
    const match = catalog.find(area => area.bounds && coversRoute(area, item.path));
    if (match) { mapArea = match.id; bounds = match.bounds; }
  }
  const outside = mapLayer === "auto" && item.path.length && bounds && !coversRoute({bounds},item.path);
  if (!outside && mapLayer !== "plan" && mapLayer !== "track") loadTerrain(mapArea);
  const { points, covered, terrainLayer, visiblePack, key } = mapScene(item);
  const plan = mapLayer === "plan";
  const browsing = mapLayer === "pistes";
  const network = browsing && visiblePack ? skiMapNetwork(visiblePack) : null;
  const chosen = network?.items[chosenSkiTrack];
  const hasRoute = !browsing && points.length > 1;
  const directory = network?.items.length
    ? '<div class="ski-map-info"><div><strong>' + Terrain.escape(chosen ? SkiMaps.describe(chosen) : "Pistes & lifts") +
      '</strong><small>' + (chosen ? 'OpenStreetMap' : 'Tap a piste for its profile and your runs') + '</small></div>' +
      button("Browse", "secondary", "", "ski-directory") + '</div>' : "";

  const area = catalog.find(entry => entry.id === mapArea);
  const options = catalog.map(entry => '<option value="' + Terrain.escape(entry.id) + '"' +
    (entry.id === mapArea ? ' selected' : '') + '>' + Terrain.escape(entry.name) + '</option>').join("");
  const loading = pendingMaps.has(mapArea);
  const waiting = item === blank && latestDay && !latestDay.item && !browsing && !plan;
  const terrainSelected = terrainLayer || (mapLayer === "auto" && loading && !outside);
  const terrainPill = button("Terrain", "map-tab", "mountain", "map-terrain", 'aria-pressed="' + Boolean(terrainSelected && !browsing) + '"');
  const pistePill = button("Tracks", "map-tab", "ski", "map-pistes", 'aria-pressed="' + (mapLayer === "pistes") + '"');
  const planPill = button("Plan", "map-tab", "mountain", "map-plan", 'aria-pressed="' + plan + '"');
  const trackPill = button("GPS route", "map-tab", "map", "map-track", 'aria-pressed="' + (!plan && !terrainSelected) + '"');
  const header = '<header class="atlas-head">' +
    (routeReturn ? button("", "icon-button route-back", "back", "route-back", 'aria-label="Back to session"') : "") +
    '<label>'+icon("mountain")+'<select aria-label="Resort" id="offline-area">'+options+'</select></label>'+
    button("Tools","secondary","settings","explore")+'</header>';
  const offline = disclosure("offline", "Offline maps & GPX", "download",
    button("Manage offline maps","secondary history-link","map","offline-manager")+
    '<div class="map-footer">' + button("Download map", "secondary map-import", "download", "map-download-open") +
    (item.path.length ? button("Export GPX", "secondary", "share", "export") : "") +
    button("Import map", "secondary", "", "map-import") +
    (mapArea !== "faschina" && android?.refreshNames ? button(mapJobsState.names?.state === "working" && mapJobsState.names.id === mapArea ?
      "Refreshing names…" : "Refresh place names", "secondary", "", "map-names",
      mapJobsState.names?.state === "working" ? "disabled" : "") : "") +
    (mapArea !== "faschina" ? button("Delete offline map", "danger", "", "map-delete") : "") +
    '</div>');
  const heading = header + '<div class="map-stage atlas"><div class="map-toolbar"><div class="map-switch" aria-label="Map layer">' +
    terrainPill + pistePill + planPill + trackPill + '</div></div>';
  if (plan) return heading + trailPlan(area) + offline;
  if (waiting || (loading && mapLayer !== "track" && (browsing || !points.length || mapLayer === "terrain" ||
      (mapLayer === "auto" && (!bounds || coversRoute({bounds},points)))))) {
    return heading + '<div class="atlas-wait" role="status">'+icon("mountain")+
      (waiting ? "Preparing route…" : "Loading terrain…")+
      (mapFullscreen ? button("Exit fullscreen","secondary","collapse","map-fullscreen") : "")+
      '</div></div>'+offline;
  }
  const routeOptions = hasRoute ? disclosure("legend","Labels & route colours","speed",
    '<div class="atlas-labels">Route labels'+mapLabelPicker()+'</div>'+mapRouteLegend(visiblePack)) : "";
  const videos = browsing ? "" : videoMapControls(item);
  const notice = latestDay?.item === blank && item === blank ? "Could not read the latest session." :
    !browsing && item.sample ? "Sample route" :
    !browsing && !visiblePack && !covered && points.length && mapLayer === "auto" ? "GPS route outside installed terrain" : "";
  return heading + '<div class="' + (mapLayer === "pistes"  ? "piste-view" : "") + '">' +
    viewport.create(visiblePack, browsing ? [] : points, browsing ? key + ":ski" : key, settings.imperial,
      browsing ? [] : replayMarkers(item, points), mapSpeedColors, !videoSync, null,
      network ? { network, chosen: chosenSkiTrack } : null, item.status === "finished" && !browsing) + '</div>' +
    '<div class="map-bottom">' + (notice ? '<small class="atlas-note">'+notice+'</small>' : "") + (browsing ? directory : routeReplayControls(item)) +
    (videos && videoSync ? videos : "") + routeOptions +
    (visiblePack ? '<div class="map-credit">' + button("© OpenStreetMap contributors", "", "", "map-osm-credit") +
      '<span>·</span>' + button("Mapzen Terrain Tiles", "", "", "map-terrain-credit") +
      (visiblePack.geoNames ? '<span>· GeoNames CC BY 4.0</span>' : "") + '</div>'  : "") +
    '</div></div><div class="day-menu atlas-options">'+offline+
    (videos && !videoSync ? disclosure("map-videos","Session videos","video",videos) : "")+
    '</div><div class="map-job-status" data-map-progress role="status">' +
    (mapJobsState.download?.state === "working" ? Terrain.escape(mapJobsState.download.message) : "") + '</div>' +
    (visiblePack?.mappedFeatures === false && !(mapJobsState.download?.id === mapArea && mapJobsState.download.state === "working") ? '<p class="map-job-status">Terrain available offline. Pistes and lifts were unavailable during this download.</p>' : "") +
    (browsing && visiblePack && !network.items.length && visiblePack.mappedFeatures !== false
      ? '<p class="map-job-status">No piste details in this pack. Download the area again for mapped numbers and connectors.</p>' : "") +
    (terrainLayer && !visiblePack && !loading ? '<p class="page-copy">' + Terrain.escape(area.name) + ' could not be loaded.</p>' : "");
}
function appearanceSummary() {
  return displayOptions.theme[settings.theme]+(settings.light?" · Light":"")+" · "+settings.scale+"% · Animations "+(settings.animations?"on":"off");
}

function settingsPage() {
  const section=(id,title,glyph,summary,body)=>disclosure("pref-"+id,
    title+'<small id="summary-'+id+'">'+summary+'</small>',glyph,body);
  const units='<label class="setting"><div><h3>Units</h3><p>Speed, distance and elevation</p></div>'+
    '<select id="units"><option value="metric"'+(!settings.imperial?" selected":"")+'>Metric</option>'+
    '<option value="imperial"'+(settings.imperial?" selected":"")+'>Imperial</option></select></label>';
  const tracking='<label class="setting"><div><h3>Automatic lift pause</h3><p>Keep logging the route while uphill travel is excluded from downhill stats.</p></div>'+
    '<input id="auto" type="checkbox"'+(settings.auto?" checked":"")+'></label>'+
    (android?'<div class="setting"><div><h3>Background recording</h3><p>Start a session before locking your screen or switching apps. If recording stops, check battery settings for Ridgeline.</p>'+
      '<div class="support">'+button("Battery settings","secondary","settings","battery")+'</div></div></div>':"");
  const privacy=(android?.mountainWeather?'<label class="setting"><div><h3>Weather history</h3><p>Automatically look up saved and new sessions. Open-Meteo receives the date and one location rounded to 0.01°. Results stay available offline.</p></div>'+
    '<input id="weather" type="checkbox"'+(settings.weather?" checked":"")+'></label>':"")+
    '<div class="setting"><div><h3>Free and offline</h3><p>All features are included. Your recordings are stored on this device. Weather lookups and GPX sharing are optional.</p></div></div>';
  return pageIntro("Settings","Choose a section to change your preferences.")+'<div class="preferences">'+
    section("display","Appearance","mountain",appearanceSummary(),appearance()+button("Edit dashboard","secondary history-link","settings","studio")+'</section>' )+
    section("tracking","Tracking & units","gps",(settings.imperial?"Imperial":"Metric")+" · Lift pause "+(settings.auto?"on":"off"),
      '<div class="surface">'+units+tracking+'</div>')+
    section("privacy","Weather & privacy","snow",android?.mountainWeather?"Weather history "+(settings.weather?"on":"off"):"Offline storage",
      '<div class="surface">'+privacy+'</div>')+
    (android?.backup?section("backup","Backup & restore","download","Import or export a ZIP file",
      '<div class="surface"><p>Save sessions and settings to a ZIP file, or merge a backup into this device.</p><div class="support review-links">'+
      button("Export backup","secondary","download","backup-export")+button("Import backup","secondary","","backup-import")+'</div></div>'):"")+
    button(icon("snow")+'<span>Tutorial<small>'+(tourDutch?"Rondleiding in 5 stappen":"Five steps to get started")+'</small></span>'+icon("chevron"),"tour-link","", "tour-start", 'aria-haspopup="dialog"')+
    section("sample","Sample dashboard","play",demo?"Sample enabled":"Explore a recorded ski day",
      '<div class="surface"><p>Sample sessions are excluded from lifetime stats.</p><div class="support">'+
      button(demo?"Hide sample":"Show sample","secondary","mountain","demo",android&&active.status!=="idle"?"disabled":"")+'</div></div>')+
    '</div>';
}

function updateFullscreenButton() {
  const button = screen.querySelector(".map-expand");
  if (!button) return;
  const label = mapFullscreen ? "Exit fullscreen map" : "Fullscreen map";
  button.setAttribute("aria-label", label);
  button.title = label;
  button.innerHTML = icon(mapFullscreen ? "collapse" : "expand");
}

function setMapFullscreen(enabled) {
  if (mapFullscreen === enabled) return;
  if (enabled) mapScrollY = screen.scrollTop;
  mapFullscreen = enabled;
  document.body.classList.toggle("map-fullscreen", enabled);
  updateFullscreenButton();
  if (android?.setMapFullscreen) android.setMapFullscreen(enabled);
  viewport.resize();
  if (!enabled) screen.scrollTo(0, mapScrollY);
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
  const precisionOpen = identity === "map" && screen.querySelector(".fine-position[open]");
  const expanded = identity === tab ? [...screen.querySelectorAll('.fold-toggle[aria-expanded="true"]')].map(el => el.dataset.id) : [];
  planObserver?.disconnect();
  viewport.detach();
  screen.innerHTML = { track: () => dashboard(data()), sessions: sessionsPage, map: mapPage, compare: comparisonPage, stats: statsPage, settings: settingsPage }[tab]();
  for (const toggle of screen.querySelectorAll(".fold-toggle")) {
    if (expanded.includes(toggle.dataset.id)) setDisclosure(toggle, true);
  }
  if (tab === "map") {
    if (mapLayer === "plan") {
      bindPlan();
      updateFullscreenButton();
    } else if (screen.querySelector(".map-viewport")) {
      viewport.bind(screen.querySelector(".map-viewport"), mapLayer === "pistes" ? null : routeMapPick, pickSkiTrack);
      updateFullscreenButton();
      if (precisionOpen) screen.querySelector(".fine-position")?.setAttribute("open","");
      updateReplay();
      setPlaybackButton();
    }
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
  if(tab!=="map" && tab!=="compare") enterView(screen);
  identity = tab;
  const highlighted = tab === "compare" ? "sessions" : tab;
  tabs.innerHTML = Object.entries(pages).map(([key, [glyph, label]]) => '<button data-action="tab-' + key + '"' + (highlighted === key ? ' aria-current="page"' : '') + '>' + icon(glyph) + label + '</button>').join("");
}
let holidayOrigin=null;
function sessionBack(){
 if(holidayOrigin){
 const {index,offset}=holidayOrigin;
 holidayOrigin=null;
 navigate("sessions");
 const trips=readLocal(tripKey,[]);
 if(trips[index]){
 holidayDetail(trips,index);
 const fold=dialog.querySelector(".fold-toggle");
 if(fold)setDisclosure(fold,true);
 dialog.scrollTop=offset;
 }
 }else {navigate("sessions");screen.scrollTo(0,sessionListOffset)}
}
window.ridgeBack=()=>{
 if(dialog.open){
   if (dialog.querySelector(".tour") && tourIndex>0) { showTour(tourIndex-1); return true; }
   const close=dialog.querySelector('[data-action="close"]');
   if(close)close.click();else dialog.close();
 }else if(tab==="sessions"&&selected)sessionBack();
 else if(tab==="map"&&routeReturn)screen.querySelector(".route-back")?.click();
 else if(tab==="compare")screen.querySelector('[data-action="compare-back"]')?.click();
 else if(tab!=="track")navigate("track");
 else return false;
 return true
};
function navigate(page, session = null) {
  stopComparison();
  stopReplay();
  replay.item = null;
  routeReturn = null;
  tab = page;
  selected = session;
  mapSource = null;
  videoSync = null;
  render();
  screen.scrollTo(0, 0);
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
  const payload = JSON.stringify(settings);
  localStorage.setItem("ridgeline-settings", payload);
  android?.syncDisplaySettings?.(payload);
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
  if (tab === "map" && mapLayer !== "plan" && !mapSource && !demo && !viewport.dragging && lastPoint !== active.path.at(-1)?.t) {
    if (replay.playing || mapLayer === "pistes") return;
    const slider = screen.querySelector("#replay-seek");
    if (slider && replay.item?.id === active.id && !replay.scope && active.path.length > 1) {
      prepareReplay(active);
      const { visiblePack, points, key } = mapScene(active);
      if (viewport.refreshCourse(visiblePack, points, key, replayMarkers(active, points), mapSpeedColors)) {
        slider.max = points.at(-1).t - points[0].t;
        updateReplay();
        return;
      }
    }
    render();
  }
}
function loadHistory() {
  if (android) history = JSON.parse(android.history());
  latestDay = null;
  const entry = history.find(h => !h.sample);
  if (entry && android?.readMapData) {
    setTimeout(() => {
      if (history.includes(entry) && active.status === "idle" && !demo) prepareLatestDay(entry);
    }, 500);
  }
  nextWeather();
}
window.onRidgelineEvent = event => {
  if (event.startsWith("map-ready:")) {
    const token = Number(event.slice(10));
    const raw = android.takeMapData(token);
    mapReads.get(token)?.(raw);
    mapReads.delete(token);
    return;
  }
  if(event.startsWith("weather-")) return weatherEvent(event);
  if (event.startsWith("movie-")) return notify(event === "movie-saved" ? "Video recap saved" : event === "movie-cancel" ? "Save cancelled" : "Could not save video recap");
  if (elevationEvent(event)) return;
  if (event === "plan-error") { notify("Could not open the plan or file picker."); return; }
  if (memoryEvent(event) || handleExtraEvent(event) || handleVideoEvent(event)) return;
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
document.addEventListener("input", event => {
  if (event.target.id !== "ski-directory-search") return;
  const query = event.target.value.trim().toLocaleLowerCase();
  let matches = 0;
  for (const entry of dialog.querySelectorAll(".ski-directory-entry")) {
    entry.hidden = !entry.textContent.toLocaleLowerCase().includes(query);
    if (!entry.hidden) matches++;
  }
  dialog.querySelector("[data-ski-no-results]").hidden = matches > 0;
});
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
  if(event.target.id==="smart-replay"){
    settings.smartReplay=event.target.checked;
    saveSettings();
    return;
  }
  if(event.target.id==="animations" || event.target.id==="light") {
    settings[event.target.id]=event.target.checked;
    applyDisplay();
    saveSettings();
    return;
  }
  if (Object.hasOwn(displayOptions, event.target.id)) {
    settings[event.target.id] = event.target.value;
    applyDisplay();
    saveSettings();
    return;
  }
  if (event.target.id === "weather") {settings.weather=event.target.checked;nextWeather();}
  else if (event.target.id === "units") settings.imperial = event.target.value === "imperial";
  else if (event.target.id === "auto") {
    settings.auto = event.target.checked;
    if (android) android.setAutoPause(settings.auto);
  }
  else return;
  saveSettings();
  if(tab==="settings") {
    document.getElementById("summary-tracking").textContent=(settings.imperial?"Imperial":"Metric")+" · Lift pause "+(settings.auto?"on":"off");
    if(event.target.id==="weather") document.getElementById("summary-privacy").textContent="Weather history "+(settings.weather?"on":"off");
  } else render();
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
  if(action.startsWith("tour-")) return tourAction(action);
  if(action==="pick-theme") {
    settings.theme=control.dataset.theme;
    applyDisplay();
    saveSettings();
    return;
  }
  // A fold only controls its own adjacent panel, independent of session and dialog state.
  if (action === "disclose") {
    const panel = control.nextElementSibling;
    setDisclosure(control, panel.hidden);
    if (!panel.hidden) enterView(panel);
    return;
  }
  if(action==="tab-sessions"&&selected&&control.closest(".topbar"))return sessionBack();
  if (action.startsWith("tab-")) { holidayOrigin=null; navigate(action.slice(4)); return; }
  const current = tab === "sessions" ? selected : tab === "map" ? shownRoute() : data();
  if(action==="verify-lifts")return verifyLifts(current);
  if(action==="season-film")return seasonFilm();
  if(action==="nudge"){seekReplay(replay.time+Number(control.dataset.ms));return}
  if(action==="personal")return personalPick(selected);
  if(action==="undo-import"){
    if(confirm("Restore the complete pre-merge session? Later edits will be lost.")&&android.personal(selected.id,JSON.stringify(selected.imports),"","","")){
      loadHistory();navigate("sessions",openSession(history.find(h=>h.id===selected.id)))
    }
    return;
  }
  if(action==="holiday-return")return holidayDetail(readLocal(tripKey,[]),+control.dataset.id);
  if(action==="studio")return studio();
  if(action==="holidays") return holidayList();
  if(action==="group-report") return groupPicker();
  if(action==="day-timeline") return dayTimeline(current);
  if(action==="repeat-runs") return repeatedRuns(current);
  if(action==="edit-section") return editSection(current);
  if(action==="day-weather") return showWeather(current);
  if (action === "technique") return showTechnique(current);
  if (action === "movie") return showMovie(current);
  if (action === "passport" || action === "badges") return showPassport(action === "badges").catch(() => { const status=dialog.querySelector("#passport-load"); if(status) status.textContent="Could not read the ski passport."; });
  if (action.startsWith("video-") && videoAction(action, current)) return;
  if (exploreAction(action, current, control)) return;
  if (extraAction(action, current, control)) return;
  if (reviewAction(action, current, control) || handleRecapAction(action, control) || handleComparisonAction(action, current)) return;
  switch (action) {
    case "stats-view":
      // Building the records list reads full tracks. Overview only needs summaries.
      if (control.dataset.id === "records") {
        const panel = screen.querySelector("#records");
        if (!panel.hasChildNodes()) panel.innerHTML = personalRecords(history, true);
      }
      for (const view of screen.querySelectorAll(".lifetime .stats-switch button")) {
        view.setAttribute("aria-pressed", String(view === control));
        document.getElementById(view.dataset.id).hidden = view !== control;
        if(view===control) enterView(document.getElementById(view.dataset.id));
      }
      break;
    case "units":
      settings.imperial = !settings.imperial;
      saveSettings();
      render();
      break;
    case "session":
      sessionListOffset=screen.scrollTop;
      selected = openSession(history.find(item => item.id === control.dataset.id));
      render();
      screen.scrollTo(0, 0);
      enterView(screen);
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
    case "plan-import":
      android?.importPlan(mapArea);
      break;
    case "plan-website":
      android?.planWebsite(control.dataset.url);
      break;
    case "map-plan":
      stopReplay();
      mapLayer = "plan";
      render();
      break;
    case "map-terrain":
    case "map-track":
    case "map-pistes":
      chosenSkiTrack = -1;
      mapLayer = action.slice("map-".length);
      render();
      break;
    case "ski-directory":
      openSkiDirectory();
      break;
    case "ski-find":
      dialog.close();
      pickSkiTrack(Number(control.dataset.id), true);
      screen.querySelector('[data-action="ski-directory"]')?.focus({ preventScroll: true });
      break;
    case "map-names":
      if (android?.refreshNames(mapArea)) mapJobStatus();
      else notify("Wait for the current map download to finish.");
      break;
    case "map-import":
      importTerrain();
      break;
    case "offline-manager":
      reviewDialog("Offline maps",'<div id="offline-manager"></div>');
      drawOfflineManager();
      break;
    case "offline-preview":
      previewOffline(control);
      break;
    case "offline-show":
      dialog.close();
      selectMap(control.dataset.id);
      break;
    case "offline-update":
      if(!android.mapUpdate(control.dataset.id,control.dataset.apply==="true"))notify("Finish the current download first.");
      mapJobStatus();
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
  saveSettings();
  if (android.readMapData) warmCatalog();
  loadHistory();
  refreshNative();
  setInterval(refreshNative, 1000);
}
render();

function drawOfflineManager(){
  const target=dialog.querySelector("#offline-manager");
  const areas=mapCatalog||loadMapCatalog();
  const total=areas.reduce((n,a)=>n+(a.bytes||0),0);
  const size=n=>(n/1048576).toFixed(2)+" MB";
  const update=mapJobsState.update;
  target.innerHTML='<p>'+size(total)+' downloaded terrain · Tap View to open an area. Checks use the internet and send the map bounds.</p>'+
    areas.map(area=>{
      const attrs='data-id="'+Terrain.escape(area.id)+'"';
      const status=update?.id===area.id?update:null;
      const apply=status?.state==="available";
      const b=area.bounds||mapCache.get(area.id)?.bounds;
      const extent=b?'<small>'+measured((b[2]-b[0])*111195*Math.cos((b[1]+b[3])*Math.PI/360),"distance")+
        ' × '+measured((b[3]-b[1])*111195,"distance")+' · '+b.map(n=>n.toFixed(3)).join(", ")+'</small>':"";
      return '<section class="offline-row"><h3>'+Terrain.escape(area.name)+'</h3><small>'+
        (area.id==="faschina"?"Included with app":area.bytes?size(area.bytes)+" · Updated "+formatDate(area.modified):"Imported")+
        '</small>'+extent+(status?'<p role="status">'+Terrain.escape(status.message)+'</p>':"")+
        '<div>'+button("View","secondary","map","offline-show",attrs)+
        button("Coverage","secondary","","offline-preview",attrs)+
        (area.id!=="faschina"?button("Delete","danger","","map-delete",attrs):"")+
        (android?.mapUpdate && area.refreshable?button(apply?"Install update":"Check for updates","secondary","","offline-update",
          attrs+' data-apply="'+apply+'"'+(update?.state==="working"?" disabled":"")):"")+'</div></section>';
    }).join("");
}

async function previewOffline(control){
  const host=control.closest(".offline-row");
  const old=host.querySelector("figure");
  if(old){old.remove();return}
  const figure=document.createElement("figure");
  figure.textContent="Reading saved map…";
  host.append(figure);
  try{
    const id=control.dataset.id;
    const pack=mapCache.get(id) || Terrain.validate(android?.readMapData ?
      JSON.parse(await readMapData("terrain",id)) : android?.mapPack ?
        JSON.parse(android.mapPack(id)) : await (await fetch("maps/faschina.json")).json());
    if(!figure.isConnected)return;
    const [west,south,east,north]=pack.bounds;
    const y=lat=>Math.asinh(Math.tan(lat*Math.PI/180));
    const path=shownRoute().path.filter(validFix);
    let count=0;
    const dots=path.map(p=>{
      if(p.lon<west||p.lon>east||p.lat<south||p.lat>north)return "";
      count++;
      return "M"+((p.lon-west)*pack.width/(east-west)).toFixed(1)+" "+
        ((y(north)-y(p.lat))*pack.height/(y(north)-y(south))).toFixed(1)+"h.1";
    }).join("");
    const lines=Object.entries(pack.paths).filter(([key])=>key.startsWith("piste")||key==="lift")
      .map(([key,d])=>'<path stroke="'+(key==="lift"?"#4a3767":"#19638f")+'" d="'+Terrain.escape(d)+'"/>').join("");
    figure.innerHTML='<svg viewBox="0 0 '+pack.width+' '+pack.height+'" role="img" aria-label="Offline area and route">'+
      '<image width="'+pack.width+'" height="'+pack.height+'" href="data:image/webp;base64,'+pack.relief+'"/>'+
      '<g fill="none" stroke-width="2">'+lines+'<path stroke="#db3721" stroke-width="6" stroke-linecap="round" d="'+dots+'"/></g></svg>'+
      '<figcaption>'+(path.length?Math.round(count*100/path.length)+"% of route points inside this map · red":"Offline terrain · north up")+'</figcaption>';
  }catch(_){figure.textContent="Could not preview this map."}
}
