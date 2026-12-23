"use strict";

const recap = { day: null, season: null, index: 0 };
let recentlySavedDay = null;

function recapEntries() {
  const saved = history.filter(entry => !entry.sample && Number.isFinite(entry.start));
  return saved.length || android ? saved : [sample()];
}

function recapCard(day = null) {
  return '<button class="recap-entry" data-action="' + (day == null ? "recap-season" : "recap-day") + '"' +
    (day == null ? "" : ' data-id="' + day + '"') + '><span class="recap-symbol">' + icon(day == null ? "mountain" : "snow") +
    '</span><span><strong>' + (day == null ? "Season Recap" : "Ski Day Recap") + '</strong><small>' +
    (day == null ? "Your winter in highlights" : formatDate(day)) + '</small></span>' + icon("chevron") + '</button>';
}

function showRecap(day,holiday=null) {
  recap.holiday=holiday;
  recap.day = Number.isFinite(day) ? day : null;
  recap.season = null;
  recap.records = null;
  recap.index = 0;
  renderRecap();
}

function recapData() {
  const entries = recap.holiday?.entries || recapEntries();
  const seasons = [...new Set(entries.map(entry => season(entry.start)))].sort().reverse();
  if (!seasons.includes(recap.season)) recap.season = seasons[0];
  const dayKey = t => new Date(t).toDateString();
  const selected = recap.holiday ? entries : entries.filter(entry => recap.day == null ? season(entry.start) === recap.season
    : dayKey(entry.start) === dayKey(recap.day));
  const totals = { ski: 0, descent: 0, runs: 0, skiTime: 0 };
  const peaks = {};
  const days = new Map();
  for (const entry of selected) {
    for (const key of ["ski", "descent"]) if (Number.isFinite(entry[key])) totals[key] += entry[key];
    totals.skiTime += skiSeconds(entry);
    const runs = runCount(entry);
    if (Number.isFinite(runs)) totals.runs += runs;
    for (const key of ["maxSpeed", "maxAlt", "maxSlope"]) {
      if (Number.isFinite(entry[key]) && (peaks[key] == null || entry[key] > peaks[key])) peaks[key] = entry[key];
    }
    const key = dayKey(entry.start);
    const day = days.get(key) ?? { start: entry.start, ski: 0 };
    if (Number.isFinite(entry.ski)) day.ski += entry.ski;
    days.set(key, day);
  }
  let longest = null;
  for (const day of days.values()) if (day.ski > (longest?.ski ?? 0)) longest = day;
  if (!recap.records || recap.source !== history) {
    recap.source = history;
    recap.records = recordsFor(selected);
  }
  return { seasons, selected, totals, peaks, days: days.size, longest, records: recap.records };
}

function recapDuration(seconds) {
  const minutes = Math.floor(seconds / 60);
  if (minutes === 0) return seconds > 0 ? Math.floor(seconds) + " sec" : "0 min";
  return minutes >= 60 ? Math.floor(minutes / 60) + " h " + minutes % 60 + " min" : minutes + " min";
}

function recapSlides(data) {
  const { totals, peaks, days, longest, records } = data;
  const seasonView = recap.day == null;
  const first = data.selected.reduce((a,b) => a.start < b.start ? a : b);
  const start = new Date(first.start).toLocaleTimeString(undefined, {hour:"numeric", minute:"2-digit"});
  const shortDate = time => new Date(time).toLocaleDateString(undefined, {month:"short",day:"numeric"});
  const fastest = records.speed?.item;
  const run = records.distance;
  const highlight = seasonView && days > 1
    ? "You started on " + shortDate(first.start) + " and averaged " + measured(totals.ski / days, "distance") + " downhill per ski day."
    : "Your first recording started at " + start + ". You spent " + recapDuration(totals.skiTime) + " skiing.";
  const drop = records.vertical;
  const vertical = drop ? "Your biggest drop was " + measured(drop.amount, "height") + " on run " +
    drop.trip.number + (seasonView ? " on " + shortDate(drop.item.start) : "") + "." :
    totals.runs ? "You averaged " + measured(totals.descent / totals.runs, "height") + " of descent per run." : "Your recorded elevation highlights.";
  const speed = fastest ? (seasonView ? "You hit your season high on " + formatDate(fastest.start) + "." :
    "Your fastest session started at " + new Date(fastest.start).toLocaleTimeString(undefined, {hour:"numeric",minute:"2-digit"}) + ".") :
    peaks.maxSpeed == null ? "No speed was recorded." : "Your highest recorded speed.";

  return [
    { name: "Downhill distance", amount: value(totals.ski, "distance"), unit: unit("distance"), color: "ice", glyph: "ski", story: highlight,
      details: [["Downhill runs", totals.runs], [recap.day == null ? "Ski days" : "Time skiing", recap.day == null ? days : recapDuration(totals.skiTime)]] },
    { name: "Vertical descent", amount: value(totals.descent, "height"), unit: unit("height"), color: "mint", glyph: "mountain", story: vertical,
      details: [["Highest altitude", measured(peaks.maxAlt, "height")], ["Steepest slope", Number.isFinite(peaks.maxSlope) ? peaks.maxSlope + "°" : "—"]] },
    { name: "Top speed", amount: value(peaks.maxSpeed, "speed"), unit: peaks.maxSpeed == null ? "" : unit("speed"), color: "plum", glyph: "speed", story: speed,
      details: [["Time skiing", recapDuration(totals.skiTime)], ["Sessions", data.selected.length]] },
    ...(recap.day == null && longest ? [{ name: "Longest ski day", amount: value(longest.ski, "distance"), unit: unit("distance"),
      color: "ember", glyph: "sessions",
      story: days > 1 ? "You skied " + Math.round(100 * longest.ski / totals.ski) + "% of your season’s distance on this day." :
        "Your first ski day of the season, down to the last run.", details: [["Date", formatDate(longest.start)], recap.holiday?["Ski days",days]:["Season", recap.season]],
      action: recap.holiday?"":button("View this ski day", "secondary", "", "recap-day", 'data-id="' + longest.start + '"') }] : []),
    ...(run ? [{ name: "Longest run", amount: value(run.amount, "distance"), unit: unit("distance"),
      color: "gold", glyph: "runs", story: "Run " + run.trip.number + " on " + shortDate(run.item.start) +
        " was your longest descent " + (seasonView ? "this season." : "of the day."),
      details: [["Vertical", measured(run.trip.vertical, "height")], ["Top speed", measured(run.trip.speed, "speed")]],
      action: button("Open run " + run.trip.number, "secondary", "ski", "record-open",
        'data-id="' + Terrain.escape(run.item.id) + '" data-run="' + run.trip.number + '"') }] : [])
  ];
}

// Each chapter uses a different ridge and sun position.
function alpineScene(index) {
  const ridges = [
    "0,95 42,58 63,69 130,15 169,51 186,43 244,92 300,62 360,91",
    "0,80 59,53 98,76 191,8 248,68 267,57 310,84 360,61",
    "0,102 69,83 118,49 149,63 219,28 241,40 273,18 360,80",
    "0,55 48,72 128,29 203,77 272,42 360,85",
    "0,95 83,50 114,72 173,33 196,43 234,21 360,80"
  ];
  return '<svg class="alpine" viewBox="0 0 360 136" preserveAspectRatio="none" aria-hidden="true">' +
    '<circle cx="' + [269,75,95,214,116][index] + '" cy="53" r="36" fill="currentColor"/>' +
    '<polygon points="' + ridges[index] + ' 360,136 0,136" fill="var(--recap-tone)"/>' +
    '<polyline points="' + ridges[index] + '" stroke="currentColor" stroke-width="2" fill="none"/>' +
    '<path d="M0 68L45 80 96 99 155 81 181 88 250 64 278 79 340 48 360 56V136H0Z" fill="var(--recap-deep)"/>' +
    '<path d="M0 103Q110 81 185 106T360 82V136H0Z" fill="#081426" opacity=".8"/>' +
    '<path d="M0 117Q146 91 206 115T360 95" stroke="currentColor" opacity=".4" fill="none"/></svg>';
}

function renderRecap() {
  const data = recapData();
  const heading = recap.holiday ? "Holiday recap" : recap.day == null ? "Season Recap" : "Ski Day Recap";
  const demo = data.selected.some(entry => entry.sample);
  dialog.setAttribute("aria-labelledby", "recap-title");
  const period = recap.holiday ? "<span>"+Terrain.escape(recap.holiday.name)+"</span>" : recap.day == null && data.seasons.length > 1
    ? '<label class="sr-only" for="recap-season">Ski season</label><select id="recap-season">' +
      data.seasons.map(item => '<option' + (item === recap.season ? ' selected' : '') + '>' + item + '</option>').join("") + '</select>'
    : '<span>' + (recap.day == null ? recap.season ?? "" : formatDate(recap.day)) + '</span>';
  const header = '<header class="recap-header"><div><h2 id="recap-title">' + heading + '</h2><div class="recap-period">' +
    period + (demo ? '<span class="chip">Sample</span>' : '') + '</div></div>' +
    button("Close", "secondary", "", "close") + '</header>';
  if (!data.selected.length) {
    dialog.innerHTML = header + '<p>Save a ski session to see your highlights here.</p>';
  } else {
    const slides = recapSlides(data);
    recap.index = Math.min(recap.index, slides.length - 1);
    const slide = slides[recap.index];
    if(recap.holiday) slide.story=slide.story.replaceAll("season","holiday");
    const progress = slides.map((card, index) => button("", "recap-step", "", "recap-jump",
      'data-step="' + index + '" aria-label="' + card.name + '" aria-current="' + (index === recap.index) + '"')).join("");
    const stats = slide.details.map(([label, amount]) => '<div><dt>' + label + '</dt><dd>' + amount + '</dd></div>').join("");
    dialog.innerHTML = header + '<div class="recap-progress" aria-label="Highlights">' + progress +
      '</div><section class="recap-slide ' + slide.color + '" aria-label="' + slide.name + '"><div class="chapter">' +
      icon(slide.glyph) + slide.name + '<span>' + (recap.index + 1) + ' / ' + slides.length + '</span></div>' +
      '<strong class="recap-number">' + slide.amount + (slide.unit ? '<span> ' + slide.unit + '</span>' : '') +
      '</strong><p aria-live="polite">' + slide.story + '</p>' + alpineScene(recap.index) + '<dl>' + stats + '</dl>' +
      (slide.action || "") + '</section><footer class="recap-controls">' +
      button("Previous", "secondary", "back", "recap-prev", recap.index === 0 ? "disabled" : "") +
      button("Next", "primary", "chevron", "recap-next", recap.index === slides.length - 1 ? "disabled" : "") +
      (!demo ? button("Share recap", "secondary", "share", "recap-share") +
        button("Share summary card", "secondary", "share", "recap-summary-card") : "") +
      '</footer>' + milestoneBadges(data.records, recap.holiday ? "Holiday badges" : recap.day == null ? "Your season badges" : "Your badges today") +
      (!demo && !recap.holiday && recap.day == null ? '<details class="all-records"><summary>All-time records & badges</summary>' + personalRecords() + '</details>' : "");
  }
  if (!dialog.open) dialog.showModal();
  dialog.scrollTop = 0;
}

function moveRecap(index, focus) {
  const last = recapSlides(recapData()).length - 1;
  const next = Math.max(0, Math.min(last, index));
  if (next === recap.index) return;
  recap.index = next;
  renderRecap();
  const control = dialog.querySelector('[data-action="' + focus + '"]');
  (control && !control.disabled ? control : dialog.querySelector('[aria-current="true"]'))?.focus({ preventScroll: true });
}

async function shareRecap() {
  const { totals, days, peaks } = recapData();
  const heading = recap.holiday ? recap.holiday.name : recap.day == null ? "Ridgeline · " + recap.season : "Ridgeline · " + formatDate(recap.day);
  const dayCount = recap.day == null ? days + (days === 1 ? " ski day · " : " ski days · ") : "";
  const text = heading + "\n" + dayCount + measured(totals.ski, "distance") + " downhill · " +
    totals.runs + (totals.runs === 1 ? " run" : " runs") + "\n" + measured(totals.descent, "height") + " vertical descent" +
    (Number.isFinite(peaks.maxSpeed) ? " · " + measured(peaks.maxSpeed, "speed") + " top speed" : "");
  try {
    if (android?.shareRecap) android.shareRecap(text);
    else if (navigator.share) await navigator.share({ text });
    else if (navigator.clipboard) {
      await navigator.clipboard.writeText(text);
      notify("Recap copied.");
    } else notify("Sharing is unavailable here.");
  } catch (error) {
    if (error.name !== "AbortError") notify("Could not share the recap.");
  }
}

function handleRecapAction(action, control) {
  switch (action) {
    case "recap-season": showRecap(null); break;
    case "recap-day": showRecap(Number(control.dataset.id)); break;
    case "recap-prev": moveRecap(recap.index - 1, action); break;
    case "recap-next": moveRecap(recap.index + 1, action); break;
    case "recap-jump": moveRecap(Number(control.dataset.step), "recap-current"); break;
    case "recap-share": shareRecap(); break;
    default: return false;
  }
  return true;
}

document.addEventListener("change", event => {
  if (event.target.id !== "recap-season") return;
  recap.season = event.target.value;
  recap.records = null;
  recap.index = 0;
  renderRecap();
  dialog.querySelector("#recap-season")?.focus({ preventScroll: true });
});
document.querySelector("#dialog").addEventListener("keydown", event => {
  if (event.target.tagName === "SELECT" || !event.currentTarget.querySelector(".recap-slide")) return;
  if (event.key === "ArrowRight" || event.key === "ArrowLeft") {
    event.preventDefault();
    moveRecap(recap.index + (event.key === "ArrowRight" ? 1 : -1), "recap-current");
  }
});
let recapTouchStart = null;
document.querySelector("#dialog").addEventListener("touchstart", event => {
  recapTouchStart = event.target.closest(".recap-slide") && !event.target.closest("button") && event.touches.length === 1
    ? event.touches[0] : null;
}, { passive: true });
document.querySelector("#dialog").addEventListener("touchend", event => {
  if (!recapTouchStart) return;
  const { clientX, clientY } = event.changedTouches[0];
  const dx = clientX - recapTouchStart.clientX, dy = clientY - recapTouchStart.clientY;
  recapTouchStart = null;
  if (Math.abs(dx) >= 55 && Math.abs(dx) > 1.5 * Math.abs(dy)) moveRecap(recap.index + (dx < 0 ? 1 : -1), "recap-current");
}, { passive: true });
document.querySelector("#dialog").addEventListener("touchcancel", () => { recapTouchStart = null; });
