"use strict";

const replay = { item: null, route: null, scope: null, time: null, rate: 120, playing: false, frame: 0 };
let reviewItem = null;
let reviewTrip = null;
let reviewFilter = "all";
let routeReturn = null;
const mapLabelChoices = [
  ["distance", "Distance"], ["clock", "Clock time"], ["elapsed", "Elapsed time"], ["altitude", "Altitude"], ["none", "Off"]
];
let mapLabels = "distance";
let mapSpeedColors = true;
const mapClock = new Intl.DateTimeFormat(undefined, { hour: "2-digit", minute: "2-digit", hourCycle: "h23" });

function stopReplay() {
  cancelAnimationFrame(replay.frame);
  replay.playing = false;
}

function prepareReplay(item) {
  if (replay.item === item) return;
  const same = replay.item?.id === item.id;
  if (!same) {
    stopReplay();
    replay.scope = null;
    replay.time = null;
  }
  replay.intervals = null;
  replay.item = item;
  replay.route = RouteReview.route(item);
  if (!Number.isFinite(replay.time)) replay.time = replay.route.points[0]?.t;
}

function replayBounds() {
  const { points } = replay.route;
  return [points[replay.scope?.from ?? 0], points[replay.scope?.to ?? points.length - 1]];
}

function fineSeek(){
 return '<div class="review-links">'+[-10000,-1000,1000,10000].map(ms=>button((ms>0?"+":"")+ms/1000+" s","secondary","","nudge",'data-ms="'+ms+'"')).join("")+'</div>';
}
const replayClock = new Intl.DateTimeFormat(undefined,{hour:"2-digit",minute:"2-digit",second:"2-digit",hourCycle:"h23"});
const replayStamp = new Intl.DateTimeFormat(undefined,{month:"short",day:"numeric",year:"numeric",hour:"2-digit",minute:"2-digit",second:"2-digit",timeZoneName:"short"});
function routeReplayControls(item) {
  prepareReplay(item);
  const [first, last] = replayBounds();
  if (!first || first === last) return "";
  const controls = '<div class="replay-actions">' +
    button("Play", "primary replay-play", "play", "replay-toggle") +
    '<label><span class="sr-only">Replay speed</span><select id="replay-rate" aria-label="Replay speed">' +
    [30, 60, 120, 300].map(rate => '<option value="' + rate + '"' + (rate === replay.rate ? ' selected' : '') + '>' + rate + '×</option>').join("") +
    '</select></label>' + button("Charts", "secondary", "stats", "review-charts") +
    button("Runs", "secondary", "ski", "review-trips") + '</div>';
  return '<section class="replay-panel" aria-label="Route replay"><div class="replay-heading"><div><h2>' +
    (replay.scope ? tripName(replay.scope) : "Session replay") + '</h2></div><span data-replay-clock></span>' +
    (replay.scope ? button("Full route", "secondary", "", "replay-full") : "") + '</div>' +
    '<label class="replay-scrub"><span class="sr-only">Route position</span><input id="replay-seek" aria-label="Route position" type="range" min="0" max="' +
    (last.t - first.t) + '" step="any"></label><dl class="replay-readings"><div><dt>Duration</dt><dd data-replay-duration></dd></div>' +
    '<div><dt>Distance</dt><dd data-replay-distance></dd></div><div><dt>Altitude</dt><dd data-replay-alt></dd></div>' +
    '<div><dt>Speed</dt><dd data-replay-speed></dd></div></dl>'+controls+
    '<details class="fine-position"><summary>Replay details</summary><label class="smart-choice"><input type="checkbox" id="smart-replay" '+(settings.smartReplay?"checked":"")+'><span>Smart replay<small>Skip stops of 30 seconds or more. Play lifts at 4× the selected speed.</small></span></label><p data-replay-stamp></p>'+fineSeek()+'</details></section>';
}

function setPlaybackButton() {
  const control = screen.querySelector(".replay-play");
  if (control) control.innerHTML = icon(replay.playing ? "pause" : "play") + (replay.playing ? "Pause" : "Play");
}

function updateReplay() {
  if (!replay.route) return;
  const [first, last] = replayBounds();
  if (!first || !last) return;
  const point = RouteReview.at(replay.route.points, replay.time);
  if (!point) return;
  if (flightView) flightView(point);
  if (tab === "map") {
    viewport.showReplay(point.gap || !Number.isFinite(point.lat) || !Number.isFinite(point.lon) ? null : point);
    const read = (field, text) => {
      const fieldNode = screen.querySelector('[data-replay-' + field + ']');
      if (fieldNode) fieldNode.textContent = text;
    };
    read("clock", (point.gap?"GPS gap · ":"")+replayClock.format(replay.time));
    read("duration", timeLabel((replay.time - first.t) / 1000));
    read("distance", measured(point.d-first.d,"distance"));
    if (screen.querySelector(".fine-position[open]")) {
      read("stamp", replayStamp.format(replay.time)+" · "+RouteReview.clock(first.t)+"–"+RouteReview.clock(last.t)+
        " · "+timeLabel((last.t-first.t)/1000)+" · "+measured(last.d-first.d,"distance"));
    }
    read("alt", measured(point.alt, "height"));
    read("speed", measured(point.speed, "speed"));
    const slider = screen.querySelector("#replay-seek");
    if (slider) slider.value = replay.time - first.t;
  }
  const charts = dialog.querySelectorAll("[data-review-chart]");
  if (charts.length) {
    const [start, end] = chartInterval();
    for (const chart of charts) {
      const axis = chart.dataset.reviewChart;
      const reading = axis === "t" ? replay.time : point.d;
      const portion = (reading - start?.[axis]) / (end?.[axis] - start?.[axis]);
      const cursor = chart.querySelector("[data-chart-cursor]");
      cursor.setAttribute("visibility", portion >= 0 && portion <= 1 ? "visible" : "hidden");
      if (portion >= 0 && portion <= 1) {
        cursor.setAttribute("x1", 39 + 295 * portion);
        cursor.setAttribute("x2", 39 + 295 * portion);
      }
    }
    const label = dialog.querySelector("[data-chart-readout]");
    if (label) {
      dialog.querySelector("[data-chart-time]").textContent = localMoment(replay.time)+" · Elapsed "+timeLabel((replay.time - start.t) / 1000);
      const readings = point.gap ? ["No recorded point", "", "", ""] :
        [measured(point.alt, "height"), measured(point.speed, "speed"), measured(point.slope, "slope"), measured(point.g, "g")];
      label.classList.toggle("no-fix", Boolean(point.gap));
      readings.forEach((text, i) => { label.children[i].textContent = text; });
    }
    const scrub = dialog.querySelector("#chart-position");
    if (scrub && start) scrub.value = replay.time - start.t;
  }
}

function togglePlayback() {
  if (replay.playing) {
    stopReplay();
    setPlaybackButton();
    return;
  }
  const [first, last] = replayBounds();
  if (!first || first === last) return;
  if (replay.time >= last.t) replay.time = first.t;
  replay.playing = true;
  setPlaybackButton();
  let previous = performance.now();
  function step(now) {
    if (tab !== "map" || !replay.playing) return;
    const budget = Math.max(0,Math.min(now-previous,80))*replay.rate;
    replay.time = Math.min(last.t, settings.smartReplay ?
      advanceSmart(replay.time,budget,replay.intervals ??= smartIntervals(replay.route.points)) :
      replay.time+budget);
    previous = now;
    updateReplay();
    if (replay.time >= last.t) {
      stopReplay();
      setPlaybackButton();
    } else replay.frame = requestAnimationFrame(step);
  }
  replay.frame = requestAnimationFrame(step);
}

function routeMapPick(x, y, tripIndex) {
  const item = shownRoute();
  if (Number.isInteger(tripIndex) && !videoSync) {
    reviewItem = item;
    stopReplay();
    setPlaybackButton();
    showTrip(tripIndex);
    return;
  }
  if (videoSync || (canLinkVideo(item) && videoClips(item).length && !replay.playing)) {
    mapVideoPick(x, y);
    return;
  }
  prepareReplay(item);
  const points = replay.scope ? reviewMapPoints(item) : replay.route.points;
  const time = viewport.routeTimeAt(points, x, y, item.sample || item.compactRoute);
  if (Number.isFinite(time)) seekReplay(time);
}

function seekReplay(time) {
  const [first, last] = replayBounds();
  if (!last) return;
  stopReplay();
  setPlaybackButton();
  replay.time = Math.max(first.t, Math.min(last.t, time));
  updateReplay();
}

function tripName(trip) { return (trip.kind === "ski" ? "Ski run " : "Ski lift ") + trip.number; }

function measured(number, measure) {
  return Number.isFinite(number) ? value(number, measure) + " " + unit(measure) : "—";
}

function reviewMapPoints(item) {
  const { points } = RouteReview.route(item);
  return replay.scope && replay.item === item ? points.slice(replay.scope.from, replay.scope.to + 1) : points;
}

function mapLabelPicker() {
  return '<div class="map-label-picker"><label class="sr-only" for="map-label-mode">Labels</label><select id="map-label-mode">' +
    mapLabelChoices.map(([key, label]) => '<option value="' + key + '"' + (mapLabels === key ? ' selected' : '') + '>' +
      label + '</option>').join("") + '</select></div>';
}

function mapRouteLegend(terrain) {
  const colors = Terrain.routeColors(terrain);
  const number = kmh => Math.round(settings.imperial ? kmh * .621371 : kmh);
  const bands = Terrain.speedBands.map((band, index) => {
    const next = Terrain.speedBands[index + 1];
    const label = next ? number(band.kmh) + '–' + number(next.kmh) : number(band.kmh) + '+';
    return '<span><i style="background:' + band.color + '"></i>' + label + '</span>';
  }).join("");
  return '<div class="map-route-legend"><div class="map-legend"><span><i class="legend-line lift" style="border-color:' +
    colors.lift + '"></i>Lift</span><span><i style="background:' + colors.other + '"></i>Other movement</span><span><i style="background:#ffd43b"></i>Likely descent</span>' +
    '<label><input id="map-speed-colors" type="checkbox"' + (mapSpeedColors ? ' checked' : '') + '> Speed colors</label></div>' +
    (mapSpeedColors ? '<div class="map-speed-bands" aria-label="Downhill speeds in ' + unit("speed") + '">' + bands +
      '<span>' + unit("speed") + '</span></div>' : '') + '</div>';
}

function replayMarkers(item, shown) {
  const { points, parts } = RouteReview.route(item);
  const markers = [];
  parts.forEach((trip, index) => {
    if (replay.scope && trip !== replay.scope) return;
    markers.push({ point: points[trip.from], kind: trip.kind, index, label: String(trip.number), name: tripName(trip) });
  });
  const first = shown[0], last = shown.at(-1);
  if (!first || first === last || mapLabels === "none") return markers;

  const timed = mapLabels === "clock" || mapLabels === "elapsed";
  const axis = timed ? "t" : "d";
  const base = first[axis];
  const durationMinutes = (last.t - first.t) / 60000;
  const intervalMinutes = [1, 2, 5, 10, 15, 30, 60].find(minutes => durationMinutes / minutes <= 8) ?? 120;
  const distanceUnit = settings.imperial ? 1609.344 : 1000;
  const distanceUnits = (last.d - first.d) / distanceUnit;
  const step = timed ? intervalMinutes * 60000 :
    distanceUnit * ([.1, .25, .5, 1, 2, 5, 10].find(amount => distanceUnits / amount <= 8) ?? Math.ceil(distanceUnits / 8));
  if (last[axis] <= base) return markers;
  const origin = mapLabels === "clock" ? Math.floor(base / step) * step : base;
  let milestone = origin + step;
  for (let index = 1; index < shown.length; index++) {
    const point = shown[index], previous = shown[index - 1];
    while (point[axis] >= milestone) {
      if (!point.split && point[axis] > previous[axis]) {
        const f = (milestone - previous[axis]) / (point[axis] - previous[axis]);
        const lat = previous.lat + f * (point.lat - previous.lat);
        const lon = previous.lon + f * (point.lon - previous.lon);
        const alt = Number.isFinite(previous.alt) && Number.isFinite(point.alt)
          ? previous.alt + f * (point.alt - previous.alt) : null;
        const elapsed = timeLabel((milestone - base) / 1000);
        const label = {
          distance: Number(((milestone - base) / distanceUnit).toFixed(2)) + " " + unit("distance"),
          clock: mapClock.format(milestone),
          elapsed: elapsed.slice(0, 5),
          altitude: Number.isFinite(alt) ? measured(alt, "height") : ""
        }[mapLabels];
        if (label && Number.isFinite(lat) && Number.isFinite(lon)) markers.push({ point: { lat, lon }, kind: "label", label });
      }
      milestone += step;
    }
  }
  return markers;
}

function reviewDialog(title, body) {
  if (dialog.open) dialog.close();
  dialog.innerHTML = '<header class="review-heading"><h2 id="modal-title">' + title + '</h2>' +
    button("Close", "secondary", "", "close") + '</header>' + body;
  dialog.setAttribute("aria-labelledby", "modal-title");
  dialog.showModal();
}

function tripField(label, text) { return '<div><dt>' + label + '</dt><dd>' + text + '</dd></div>'; }

function canEditRuns(item) {
  return item?.status === "finished" && !item.sample && (!android || Boolean(android.editRuns));
}

function showTrips(item) {
  if (!item) return;
  reviewItem = item;
  reviewTrip = null;
  stopReplay();
  setPlaybackButton();
  const { points, parts } = RouteReview.route(item);
  const filters = [["all", "All"], ["ski", "Runs"], ["lift", "Lifts"]].map(([key, label]) =>
    button(label, "map-tab", "", "review-filter", 'data-filter="' + key + '" aria-pressed="' + (reviewFilter === key) + '"')).join("");
  const cards = parts.map((trip, index) => {
    if (reviewFilter !== "all" && trip.kind !== reviewFilter) return "";
    const run = trip.kind === "ski";
    const from = points[trip.from], to = points[trip.to];
    const vertical = trip.vertical == null ? "—" : (run ? "−" : "+") + measured(trip.vertical, "height");
    return '<button class="trip-card ' + trip.kind + '" aria-label="' + tripName(trip) + '" data-action="review-trip" data-trip="' + index +
      '"><span class="trip-symbol">' + icon(run ? "ski" : "lift") + '</span><div class="trip-info"><strong>' + tripName(trip) +
      '</strong><span>' + RouteReview.clock(from.t) + ' · ' + timeLabel((to.t - from.t) / 1000) + '</span></div><div class="trip-highlight"><strong>' +
      vertical + '</strong><span>' + (run ? measured(trip.speed, "speed") : measured(trip.distance, "distance")) +
      '</span></div>' + icon("chevron") + '</button>';
  }).join("");
  reviewDialog("Runs & lifts", '<div class="map-switch review-filters" aria-label="Show trips">' + filters + '</div><div class="trip-list">' +
    (cards || '<p class="page-copy">No confirmed trips in this view.</p>') + '</div>' +
    (canEditRuns(item) && item.runRanges?.length ? '<div class="support">' +
      button("Reset run edits", "secondary", "", "reset-run-edits") + '</div>' : "") +
    (item.runOverride != null ? '<p class="page-copy">This list uses the recorded route. The session total was edited manually.</p>' : ""));
  decorateTrips(item, dialog.querySelector(".trip-list"), null, reviewFilter);

}

function showTrip(index) {
  const { points, parts } = RouteReview.route(reviewItem);
  reviewTrip = parts[index];
  if (!reviewTrip) return;
  const trip = reviewTrip;
  const from = points[trip.from], to = points[trip.to];
  const editable = trip.kind === "ski" && canEditRuns(reviewItem);
  const next = parts.slice(index + 1).find(part => part.kind === "ski");
  const controls = editable ? '<div class="support review-links">' +
    (splitCandidates(points, trip).length ? button("Split run", "secondary", "", "split-run") : "") +
    (next ? button("Merge with next run", "secondary", "", "merge-run") : "") + '</div>' : "";
  reviewDialog(tripName(trip), '<dl class="trip-details">' +
    tripField("Start time", RouteReview.clock(from.t)) + tripField("End time", RouteReview.clock(to.t)) +
    tripField("Duration", timeLabel((to.t - from.t) / 1000)) + tripField("Distance", measured(trip.distance, "distance")) +
    tripField(trip.kind === "ski" ? "Vertical drop" : "Elevation gain", measured(trip.vertical, "height")) +
    tripField("Max speed", measured(trip.speed, "speed")) +
    tripField("Start altitude", measured(from.alt, "height")) + tripField("End altitude", measured(to.alt, "height")) +
    '</dl><div class="review-links">' + button("All trips", "secondary", "back", "review-trips-back") +
    button("Charts", "secondary", "stats", "review-trip-charts") + button("Replay on map", "primary", "play", "review-trip-map") + '</div>' + controls + (trip.kind === "ski" ? '<details class="journal"><summary>Technique</summary>' + techniqueCard(turnsForRun(points, trip)) + '</details>' : '') +
    (trip.kind === "ski" && reviewItem.status === "finished" && !reviewItem.sample && android?.runMemories
      ? '<div class="support">' + button("Notes & photos", "secondary", "", "run-memories") + '</div>' : ""));
  decorateTrips(reviewItem, dialog.querySelector(".trip-details"), trip);

}

function chartInterval() {
  const points = RouteReview.route(reviewItem).points;
  return [points[reviewTrip?.from ?? 0], points[reviewTrip?.to ?? points.length - 1]];
}

function showCharts(item, trip = null) {
  if (!item) return;
  reviewItem = item;
  reviewTrip = trip;
  stopReplay();
  setPlaybackButton();
  prepareReplay(item);
  const all = replay.route.points;
  if (trip && (replay.time < all[trip.from].t || replay.time > all[trip.to].t)) replay.time = all[trip.from].t;
  const points = trip ? all.slice(trip.from, trip.to + 1) : all;
  reviewDialog("Session charts", '<div class="review-chart-meta"><span>' + (trip ? tripName(trip) + " · " : "") + formatDate(item.start) +
    '</span><span data-chart-time></span><output data-chart-readout><span></span><span></span><span></span><span></span></output></div>' +
    '<label class="replay-scrub"><span class="sr-only">Chart position</span><input id="chart-position" type="range" min="0" max="' +
    Math.max(0, (points.at(-1)?.t ?? 0) - (points[0]?.t ?? 0)) + '"></label>' + fineSeek()+RouteReview.chart(points, "alt", "t", true) +
    RouteReview.chart(points, "speed", "t", true) +
    RouteReview.chart(points, "slope", "t", true) + RouteReview.chart(points, "g", "t", true) +
    '<p>G-force is measured by the phone, including gravity. Older recordings may have no accelerometer data.</p><div class="review-links">' +
    (trip ? button("All trips", "secondary", "back", "review-trips-back") : "") +
    button("Replay on map", "primary", "play", "review-trip-map") + '</div>');
  for (const graph of dialog.querySelectorAll("[data-review-chart]")) {
    const pick = event => {
      const matrix = graph.getScreenCTM();
      if (!matrix) return;
      const local = new DOMPoint(event.clientX, event.clientY).matrixTransform(matrix.inverse());
      const [first, last] = chartInterval();
      if (first && last) {
        replay.time = first.t + Math.max(0, Math.min(1, (local.x - 39) / 295)) * (last.t - first.t);
        updateReplay();
      }
    };
    graph.addEventListener("pointerdown", event => {
      if (event.button !== 0) return;
      graph.setPointerCapture(event.pointerId);
      pick(event);
    });
    graph.addEventListener("pointermove", event => {
      if (graph.hasPointerCapture(event.pointerId)) pick(event);
    });
  }
  dialog.querySelector("#chart-position").oninput = event => {
    if (points.length) replay.time = points[0].t + event.target.valueAsNumber;
    updateReplay();
  };
  updateReplay();
}

function openRoute(item, trip = null, time = null) {
  if (!item) return;
  if (tab !== "map") routeReturn = { tab, selected };
  dialog.close();
  stopReplay();
  tab = "map";
  selected = null;
  videoSync = null;
  mapLayer = "auto";
  mapSource = item.path.length && (trip || item !== active) ? item : null;
  prepareReplay(item);
  replay.scope = trip;
  replay.time = time ?? replayBounds()[0]?.t;
  render();
  screen.scrollTo(0, 0);
}

function reviewAction(action, item, control) {
  switch (action) {
    case "review-trips": showTrips(item); break;
    case "review-trips-back": showTrips(reviewItem); break;
    case "review-filter": reviewFilter = control.dataset.filter; showTrips(reviewItem); break;
    case "review-trip": showTrip(Number(control.dataset.trip)); break;
    case "review-charts": showCharts(item, tab === "map" ? replay.scope : null); break;
    case "review-trip-charts": showCharts(reviewItem, reviewTrip); break;
    case "review-trip-map": openRoute(reviewItem, reviewTrip, dialog.querySelector("#chart-position") ? replay.time : null); break;
    case "replay-toggle": togglePlayback(); break;
    case "replay-full": openRoute(item); break;
    case "route-back": {
      const target = routeReturn;
      navigate(target?.tab ?? "track");
      if (target?.selected) { selected = target.selected; render(); }
      break;
    }
    default: return false;
  }
  return true;
}

document.addEventListener("input", event => {
  if (event.target.id === "replay-seek") seekReplay(replayBounds()[0].t + event.target.valueAsNumber);
});
document.addEventListener("change", event => {
  if (event.target.id === "replay-rate") replay.rate = Number(event.target.value);
  if (event.target.id === "map-label-mode" && mapLabelChoices.some(([id]) => id === event.target.value)) {
    mapLabels = event.target.value;
    const item = shownRoute();
    viewport.setMarkers(replayMarkers(item, reviewMapPoints(item)));
  }
  if (event.target.id === "map-speed-colors") {
    mapSpeedColors = event.target.checked;
    render();
    screen.querySelector("#map-speed-colors")?.focus({ preventScroll: true });
  }
});
document.addEventListener("visibilitychange", () => {
  if (document.hidden) {
    stopReplay();
    setPlaybackButton();
  }
});

document.addEventListener("toggle", event => {
  if (event.target.matches?.(".fine-position[open]")) updateReplay();
}, true);
