"use strict";

const skiSeconds = item => item.movingSkiTime ?? item.skiTime ?? 0;
const recordCache = new WeakMap();

function recordsFor(entries) {
  let records = recordCache.get(entries);
  if (!records) {
    const best = {};
    const days = new Map();
    const update = (key, amount, item, trip) => {
      if (Number.isFinite(amount) && amount > (best[key]?.amount ?? 0)) best[key] = { amount, item, trip };
    };
    for (const entry of entries.filter(item => !item.sample)) {
      const item = openSession(entry);
      if (!item) continue;
      update("speed", item.maxSpeed, item);
      update("slope", item.maxSlope, item);
      const key = new Date(item.start).toDateString();
      const day = days.get(key) ?? { time: 0, runs: 0, item };
      day.time += skiSeconds(item);
      day.runs += runCount(item) || 0;
      days.set(key, day);
      if (!item.path?.length) continue;
      for (const trip of RouteReview.route(item).parts.filter(part => part.kind === "ski")) {
        update("vertical", trip.vertical, item, trip);
        update("distance", trip.distance, item, trip);
      }
    }
    for (const day of days.values()) {
      update("duration", day.time, day.item);
      update("runs", day.runs, day.item);
    }
    records = best;
    recordCache.set(entries, records);
  }
  return records;
}

function personalRecords(entriesSource=history, compact=false) {
  const records = recordsFor(entriesSource);
  const specs = [
    ["speed", "Fastest speed", v => measured(v, "speed")],
    ["slope", "Steepest pitch", v => Math.round(v) + "°"],
    ["vertical", "Biggest vertical run", v => measured(v, "height")],
    ["distance", "Longest single run", v => measured(v, "distance")],
    ["duration", "Longest ski day", timeLabel],
    ["runs", "Most runs in a day", String]
  ];
  const entries = specs.map(([key, title, display]) => {
    const record = records[key];
    if (!record) return "";
    const { item, trip, amount } = record;
    return button('<span><strong>' + title + '</strong><small>' + formatDate(item.start) +
      (trip ? " · " + tripName(trip) : "") + '</small></span><b>' + display(amount) + '</b>',
      "secondary record-entry", "", "record-open", 'data-id="' + Terrain.escape(item.id) +
      '" data-run="' + (trip?.number ?? "") + '"');
  }).join("");
  if (compact) {
    const badges = milestoneBadges(records, "");
    return '<section class="day-menu best-list" aria-label="Personal records">' +
      (entries || '<p>Save a session to see your personal records.</p>') + '</section>' +
      '<div class="day-menu lifetime-links">' +
      button('<span>Badge collection</span>'+icon("chevron"), "day-link", "runs", "badges") +
      (badges ? disclosure("milestone-list","Milestone badges","mountain",badges) : "") + '</div>';
  }
  return '<section class="surface personal-records"><h3>Personal Records</h3>' +
    (entries || '<p>Save a session to see your personal records.</p>') +
    (entriesSource===history?button("Badge collection","secondary history-link","runs","badges"):"") + milestoneBadges(records, "Milestone badges") + '</section>';
}

function milestoneBadges(records, heading) {
  const milestones = recordGoals;
  const badges = milestones.map(([title, key, glyph, threshold, measure, tint]) => {
    const record = records[key];
    if (!record || record.amount < threshold) return "";
    const target = key === "runs" ? "10 runs in a day" : key === "slope" ? "30° pitch" :
      Number(value(threshold, measure)) + " " + unit(measure) + (key === "vertical" ? " vertical in one run" : key === "distance" ? " in one run" : "");
    return button('<span class="medal" style="--metal:' + tint + '">' + icon(glyph) +
      '</span><span><strong>' + title + '</strong><small>' + target + '</small></span>' + icon("chevron"),
      "secondary earned-badge", "", "record-open", 'data-id="' + Terrain.escape(record.item.id) +
      '" data-run="' + (record.trip?.number ?? "") + '"');
  }).join("");
  return badges ?  '<div class="milestones">' + (heading ? '<h3>' + heading + '</h3>' : '') + '<div class="record-badges">' + badges + '</div></div>' : "";
}

function shareSummary(item, period = null) {
  const subject = period ? period.item : item;
  if (!subject) return;
  const stats = period?.stats ?? item;
  const heading = period?.title ?? titleFor(item);
  const date = period?.date ?? formatDate(item.start);
  const canvas = document.createElement("canvas");
  canvas.width = 1200;
  canvas.height = 1400;
  const ctx = canvas.getContext("2d");
  const theme = getComputedStyle(document.documentElement);
  const paint = key => theme.getPropertyValue("--" + key).trim();
  const fill = (color, x, y, w, h) => { ctx.fillStyle = paint(color); ctx.fillRect(x, y, w, h); };
  const write = (value, x, y, size, color, weight = 600) => {
    ctx.fillStyle = paint(color);
    ctx.font = weight + " " + size + "px system-ui, sans-serif";
    ctx.fillText(value, x, y, 1080 - (x - 60));
  };
  fill("bg", 0, 0, 1200, 1400);
  write("RIDGELINE", 60, 82, 32, "ice", 800);
  write(heading, 60, 163, 62, "text", 750);
  write(date, 60, 218, 34, "muted");
  fill("panel", 60, 260, 1080, 510);
  fill("panel", 60, 800, 1080, 174);
  const points = RouteReview.route(subject).points;
  const origin = points.find(point => Number.isFinite(point.lon) && Number.isFinite(point.lat));
  const longitudeScale = origin ? Math.cos(origin.lat * Math.PI / 180) : 1;
  const map = points.map(point => ({ x: (point.lon - origin?.lon) * longitudeScale, y: -point.lat, split: point.split }));
  const elevation = points.map(point => ({ x: point.d, y: -point.alt, split: point.split }));
  function trace(series, x, y, width, height, preserveAspect) {
    const usable = series.filter(point => Number.isFinite(point.x) && Number.isFinite(point.y));
    if (usable.length < 2) { write("No route data", x, y + 40, 30, "muted"); return; }
    let left = Infinity, right = -Infinity, top = Infinity, bottom = -Infinity;
    for (const point of usable) {
      left = Math.min(left, point.x); right = Math.max(right, point.x);
      top = Math.min(top, point.y); bottom = Math.max(bottom, point.y);
    }
    let sx = width / (right - left || 1), sy = height / (bottom - top || 1);
    if (preserveAspect) sx = sy = Math.min(sx, sy);
    const ox = x + (width - (right - left) * sx) / 2;
    const oy = y + (height - (bottom - top) * sy) / 2;
    ctx.beginPath();
    let split = true;
    for (const point of series) {
      if (!Number.isFinite(point.x) || !Number.isFinite(point.y)) { split = true; continue; }
      const px = ox + (point.x - left) * sx, py = oy + (point.y - top) * sy;
      if (split) ctx.moveTo(px, py);
      else ctx.lineTo(px, py);
      split = false;
    }
    ctx.lineJoin = "round";
    ctx.lineCap = "round";
    ctx.lineWidth = preserveAspect ? 10 : 6;
    ctx.strokeStyle = paint("ice");
    ctx.stroke();
  }
  write(period ? "Featured route · " + formatDate(subject.start) : "Route", 98, 318, 28, "muted");
  trace(map, 102, 352, 996, 373, true);
  write("Elevation profile", 98, 843, 27, "muted");
  trace(elevation, 102, 865, 996, 74, false);
  const facts = [
    ["Vertical", measured(stats.descent, "height")], ["Ski distance", measured(stats.ski, "distance")],
    ["Top speed", measured(stats.maxSpeed, "speed")], ["Runs", String(runCount(stats) ?? 0)],
    ["Ski time", timeLabel(skiSeconds(stats))]
  ];
  facts.forEach(([label, amount], index) => {
    const x = 60 + (index % 3) * 370, y = 1042 + Math.floor(index / 3) * 158;
    write(label, x, y, 29, "muted");
    write(amount, x, y + 63, 45, "text", 750);
  });
  const image = canvas.toDataURL("image/png");
  if (android?.shareSummary) android.shareSummary(image.split(",")[1]);
  else {
    const link = document.createElement("a");
    link.href = image;
    link.download = "ridgeline-summary.png";
    link.click();
  }
}

function handleExtraEvent(event) {
  if (typeof event !== "string") return false;
  if (event.startsWith("backup-imported:")) {
    const [, added, skipped] = event.split(":");
    Object.assign(settings, JSON.parse(android.backupSettings()));
    applyDisplay();
    saveSettings();
    loadHistory();
    navigate("settings");
    notify("Backup merged · " + added + " added · " + skipped + " duplicates skipped");
    return true;
  }
  const messages = {
    "backup-exported": "Backup saved.",
    "backup-import-error": "Could not import this Ridgeline backup.",
    "backup-export-error": "Could not save the backup.",
    "backup-picker-error": "Android’s file picker is unavailable.",
    "summary-share-error": "Could not share the summary card."
  };
  if (!Object.hasOwn(messages, event)) return false;
  notify(messages[event]);
  return true;
}

function extraAction(action, item, control) {
  if (keepsakeAction(action, item, control) || runEditAction(action) || pisteHistoryAction(action, control)) return true;
  switch (action) {
    case "session-delete":
      modal("Delete this session?", Terrain.escape(titleFor(item) + " · " + formatDate(item.start)) +
        " will be removed from this device and from your stats.",
        button("Cancel", "secondary", "", "close") + button("Delete session", "danger", "", "session-delete-confirm"));
      break;
    case "session-delete-confirm":
      if (!item || item.sample) return true;
      if (android && !android.deleteSession?.(item.id)) { notify("Could not delete the session."); return true; }
      if (android) loadHistory();
      else {
        history = history.filter(entry => entry.id !== item.id);
        localStorage.setItem("ridgeline-preview-sessions", JSON.stringify(history));
      }
      recentlySavedDay = null;
      dialog.close();
      navigate("sessions");
      notify("Session deleted.");
      break;
    case "map-delete": {
      const area = mapCatalog?.find(entry => entry.id === (control.dataset.id || mapArea));
      if (!area || area.id === "faschina") return true;
      modal("Delete offline map?", Terrain.escape(area.name) + " will be removed from this device.",
        button("Cancel", "secondary", "", "close") +
        button("Delete map", "danger", "", "map-delete-confirm", 'data-id="' + Terrain.escape(area.id) + '"'));
      break;
    }
    case "map-delete-confirm": {
      const id = control.dataset.id;
      if (id === "faschina") return true;
      if (android && !android.deleteMap?.(id)) { notify("Could not delete the map."); return true; }
      if (!android) {
        const index = previewPacks.findIndex(entry => entry.id === id);
        if (index >= 0) previewPacks.splice(index, 1);
      }
      invalidateTerrain(id);
      mapCatalog = loadMapCatalog();
      dialog.close();
      selectMap(mapArea === id ? "faschina" : mapArea);
      notify("Offline map deleted.");
      break;
    }
    case "record-open": {
      const session = openSession(history.find(entry => entry.id === control.dataset.id));
      if (!session) return true;
      if (dialog.open) dialog.close();
      dialog.replaceChildren();
      navigate("sessions", session);
      if (control.dataset.run) {
        const trips = RouteReview.route(session).parts;
        const index = trips.findIndex(trip => trip.kind === "ski" && trip.number === Number(control.dataset.run));
        if (index !== -1) { showTrips(session); showTrip(index); }
      }
      break;
    }
    case "summary-card":
      shareSummary(item);
      break;
    case "recap-summary-card": {
      const data = recapData();
      const featured = data.selected.reduce((best, session) => !best || session.ski > best.ski ? session : best, null);
      if (featured) shareSummary(null, { item: openSession(featured), stats: { ...data.totals, maxSpeed: data.peaks.maxSpeed },
        title: recap.holiday?"Holiday recap":recap.day == null ? "Season Recap" : "Ski Day Recap", date: recap.holiday?recap.holiday.name:recap.day == null ? recap.season : formatDate(recap.day) });
      break;
    }
    case "backup-export":
      saveSettings();
      android.backup(false);
      break;
    case "backup-import":
      modal("Import backup?", "Saved sessions will be merged by ID and your app settings will be restored.",
        button("Cancel", "secondary", "", "close") + button("Choose ZIP", "primary", "", "backup-choose"));
      break;
    case "backup-choose":
      dialog.close();
      android.backup(true);
      break;
    default: return false;
  }
  return true;
}
