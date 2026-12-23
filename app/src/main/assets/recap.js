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

function showRecap(day) {
  recap.day = Number.isFinite(day) ? day : null;
  recap.season = null;
  recap.index = 0;
  renderRecap();
}

function recapData() {
  const entries = recapEntries();
  const seasons = [...new Set(entries.map(entry => season(entry.start)))].sort().reverse();
  if (!seasons.includes(recap.season)) recap.season = seasons[0];
  const dayKey = t => new Date(t).toDateString();
  const selected = entries.filter(entry => recap.day == null ? season(entry.start) === recap.season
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
  return { seasons, selected, totals, peaks, days: days.size, longest };
}

function recapDuration(seconds) {
  const minutes = Math.floor(seconds / 60);
  if (minutes === 0) return seconds > 0 ? Math.floor(seconds) + " sec" : "0 min";
  return minutes >= 60 ? Math.floor(minutes / 60) + " h " + minutes % 60 + " min" : minutes + " min";
}

function recapSlides(data) {
  const { totals, peaks, days, longest } = data;
  return [
    { name: "Downhill distance", amount: value(totals.ski, "distance"), unit: unit("distance"), color: "ice", glyph: "ski",
      details: [["Downhill runs", totals.runs], [recap.day == null ? "Ski days" : "Time skiing", recap.day == null ? days : recapDuration(totals.skiTime)]] },
    { name: "Vertical descent", amount: value(totals.descent, "height"), unit: unit("height"), color: "mint", glyph: "mountain",
      details: [["Highest altitude", measured(peaks.maxAlt, "height")], ["Steepest slope", Number.isFinite(peaks.maxSlope) ? peaks.maxSlope + "°" : "—"]] },
    { name: "Top speed", amount: value(peaks.maxSpeed, "speed"), unit: peaks.maxSpeed == null ? "" : unit("speed"), color: "plum", glyph: "clock",
      details: [["Time skiing", recapDuration(totals.skiTime)], ["Sessions", data.selected.length]] },
    ...(recap.day == null && longest ? [{ name: "Longest ski day", amount: value(longest.ski, "distance"), unit: unit("distance"),
      color: "ember", glyph: "sessions", details: [["Date", formatDate(longest.start)], ["Season", recap.season]],
      action: button("View this ski day", "secondary", "", "recap-day", 'data-id="' + longest.start + '"') }] : [])
  ];
}

function renderRecap() {
  const data = recapData();
  const heading = recap.day == null ? "Season Recap" : "Ski Day Recap";
  const demo = data.selected.some(entry => entry.sample);
  dialog.setAttribute("aria-labelledby", "recap-title");
  const period = recap.day == null && data.seasons.length > 1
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
    const progress = slides.map((card, index) => button("", "recap-step", "", "recap-jump",
      'data-step="' + index + '" aria-label="' + card.name + '" aria-current="' + (index === recap.index) + '"')).join("");
    const stats = slide.details.map(([label, amount]) => '<div><dt>' + label + '</dt><dd>' + amount + '</dd></div>').join("");
    dialog.innerHTML = header + '<div class="recap-progress" aria-label="Highlights">' + progress +
      '</div><section class="recap-slide ' + slide.color + '" aria-label="' + slide.name + '"><div class="recap-watermark">' + icon(slide.glyph) +
      '</div><p>' + slide.name + '</p><strong class="recap-number">' + slide.amount +
      (slide.unit ? '<span> ' + slide.unit + '</span>' : '') + '</strong><dl>' + stats + '</dl>' +
      (slide.action || "") + '</section><footer class="recap-controls">' +
      button("Previous", "secondary", "back", "recap-prev", recap.index === 0 ? "disabled" : "") +
      button("Next", "primary", "chevron", "recap-next", recap.index === slides.length - 1 ? "disabled" : "") +
      (!demo ? button("Share recap", "secondary", "share", "recap-share") +
        button("Share summary card", "secondary", "share", "recap-summary-card") : "") +
      '</footer>' + (!demo && recap.day == null ? personalRecords() : "");
  }
  if (!dialog.open) dialog.showModal();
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
  const heading = recap.day == null ? "Ridgeline · " + recap.season : "Ridgeline · " + formatDate(recap.day);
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
