"use strict";

let memoryView = null;
let trimDraft = null;

function openTrim(item) {
  if (!item || item.sample || !android?.trimSource) return;
  const source = JSON.parse(android.trimSource(item.id));
  const points = RouteReview.route({ path: source.path ?? [] }).points;
  if (points.length < 2) { notify("This session has too few recorded points to trim."); return; }
  trimDraft = { id: item.id, points };
  const max = points.length - 1;
  const from = Math.max(0, points.findIndex(point => point.t === item.trim?.[0]));
  const last = points.findIndex(point => point.t === item.trim?.[1]);
  reviewDialog("Trim recording",
    '<p>Choose the first and last points to keep. You can restore the full recording later.</p>' +
    '<label class="replay-scrub"><span>Start</span><input id="trim-start" type="range" min="0" max="' +
    (max - 1) + '" value="' + from + '"></label>' +
    '<label class="replay-scrub"><span>End</span><input id="trim-end" type="range" min="1" max="' +
    max + '" value="' + (last < 0 ? max : last) + '"></label><p><output id="trim-readout"></output></p>' +
    RouteReview.chart(points, "alt", "t", true) +
    '<div class="review-links">' + button("Cancel", "secondary", "", "close") +
    (item.trim ? button("Restore original", "secondary", "", "trim-restore") : "") +
    button("Keep selected range", "primary", "", "trim-save") + '</div>');
  const start = dialog.querySelector("#trim-start"), end = dialog.querySelector("#trim-end");
  const graph = dialog.querySelector("[data-review-chart]");
  graph?.querySelector("[data-chart-cursor]")?.remove();
  if (graph) graph.insertAdjacentHTML("beforeend", '<line data-trim-start y1="10" y2="144" stroke="var(--ice)" stroke-width="2"/>' +
    '<line data-trim-end y1="10" y2="144" stroke="var(--ice)" stroke-width="2"/>');
  const update = event => {
    if (start.valueAsNumber >= end.valueAsNumber) {
      if (event?.target === start) end.value = start.valueAsNumber + 1;
      else start.value = end.valueAsNumber - 1;
    }
    const a = points[start.valueAsNumber], b = points[end.valueAsNumber];
    const zero = points[0].t, duration = points.at(-1).t - zero;
    dialog.querySelector("#trim-readout").textContent = timeLabel((a.t - zero) / 1000) + " to " +
      timeLabel((b.t - zero) / 1000) + " from first GPS point · " + measured(b.d - a.d, "distance") + " kept";
    const fmt=(l,r)=>localMoment(l.t)+" – "+localMoment(r.t)+" · "+timeLabel((r.t-l.t)/1000);
    dialog.querySelector("#trim-readout").innerHTML+="<br>Original · "+fmt(points[0],points.at(-1))+"<br>Keep · "+fmt(a,b)+"<br>Removed · "+timeLabel((duration-b.t+a.t)/1000)+routeSketch([points,points.slice(start.valueAsNumber,end.valueAsNumber+1)]);
    for (const [name, point] of [["start", a], ["end", b]]) {
      const cursor = graph?.querySelector("[data-trim-" + name + "]");
      const x = 39 + 295 * (point.t - zero) / duration;
      cursor?.setAttribute("x1", x);
      cursor?.setAttribute("x2", x);
    }
  };
  for(const slider of [start,end]){
    const steps=document.createElement("div");steps.className="review-links";
    for(const delta of [-1,1]){
      const b=document.createElement("button");b.className="secondary";b.textContent=delta<0?"−1 point":"+1 point";
      b.onclick=()=>{slider.value=slider.valueAsNumber+delta;slider.dispatchEvent(new Event("input"))};steps.append(b)
    }
    slider.parentElement.after(steps)
  }
  start.addEventListener("input", update);
  end.addEventListener("input", update);
  update();
}

function saveTrim(restore) {
  if (!trimDraft) return;
  const { id, points } = trimDraft;
  const start = dialog.querySelector("#trim-start").valueAsNumber;
  const end = dialog.querySelector("#trim-end").valueAsNumber;
  const keepAll = restore || (start === 0 && end === points.length - 1);
  const first = keepAll ? 0 : points[start].t;
  const last = keepAll ? 0 : points[end].t;
  if (!android.trimSession(id, first, last)) {
    notify("Could not save this trim. Keep at least one continuous recorded segment.");
    return;
  }
  trimDraft = null;
  dialog.close();
  loadHistory();
  navigate("sessions");
  selected = openSession(history.find(entry => entry.id === id));
  render();
  notify(keepAll ? "Original recording restored." : "Recording trimmed.");
}

function showRunMemories(item, trip) {
  if (!item || !trip || !android?.runMemories) return;
  const points = RouteReview.route(item).points;
  const from = points[trip.from].t, to = points[trip.to].t;
  const anchor = points[Math.floor((trip.from + trip.to) / 2)].t;
  memoryView = { item, trip, from, to, anchor };
  const entries = JSON.parse(android.runMemories(item.id, from, to));
  if (!entries.some(entry => entry.anchor === anchor)) entries.push({ anchor, note: "", photos: [] });
  const panels = entries.sort((a, b) => a.anchor - b.anchor).map(entry => {
    const keys = 'data-anchor="' + entry.anchor + '"';
    const photos = entry.photos.filter(photo => typeof photo.jpeg === "string" && /^\/9j\/[A-Za-z0-9+/=]+$/.test(photo.jpeg));
    const gallery = photos.map((photo, index) => {
      const id = ' data-photo="' + Terrain.escape(photo.id) + '"';
      return '<figure><button class="memory-image" data-action="run-photo-view" ' + keys + id +
        ' aria-label="View photo ' + (index + 1) + '"><img alt="" src="data:image/jpeg;base64,' + photo.jpeg + '"></button>' +
        button("Remove photo", "secondary", "", "run-photo-remove", keys + id) + '</figure>';
    }).join("");
    return '<section class="surface run-memory" ' + keys + '><label><span>Note · ' + RouteReview.clock(entry.anchor) +
      '</span><textarea rows="3" maxlength="2000">' + Terrain.escape(entry.note) + '</textarea></label>' +
      '<div class="review-links">' + button("Save note", "secondary", "", "run-note-save", keys) +
      button("Add photo", "secondary", "", "run-photo-add", keys) + '</div>' +
      (gallery ? '<div class="memory-gallery">' + gallery + '</div>' : "") + '</section>';
  }).join("");
  reviewDialog("Notes & photos · " + tripName(trip), panels +
    button("Back to run", "secondary", "", "run-memory-back"));
}

function memoryEvent(event) {
  if (typeof event !== "string") return false;
  if (event === "run-photo-error") { notify("Could not add that photo. A session can contain up to 12 photos."); return true; }
  if (!event.startsWith("run-photo-added:")) return false;
  if (dialog.open && dialog.querySelector(".run-memory") && event.slice(16) === memoryView?.item.id) {
    showRunMemories(memoryView.item, memoryView.trip);
  }
  notify("Run photo added.");
  return true;
}

function keepsakeAction(action, item, control) {
  if (action === "trim-open") { openTrim(item); return true; }
  if (action === "trim-save" || action === "trim-restore") { saveTrim(action === "trim-restore"); return true; }
  if (action === "run-memories") { showRunMemories(reviewItem, reviewTrip); return true; }
  if (!["run-memory-back", "run-memory-return", "run-note-save", "run-photo-add", "run-photo-view",
    "run-photo-remove", "run-photo-remove-confirm"].includes(action)) return false;
  if (!memoryView) return true;
  const { item: session, trip, from, to } = memoryView;
  const anchor = Number(control.dataset.anchor);
  const photo = control.dataset.photo;
  if (action === "run-memory-back") {
    showTrip(RouteReview.route(session).parts.indexOf(trip));
  } else if (action === "run-memory-return") {
    showRunMemories(session, trip);
  } else if (action === "run-note-save" || action === "run-photo-add") {
    const note = control.closest(".run-memory")?.querySelector("textarea").value.trim();
    if (note == null || !android.saveRunNote(session.id, anchor, note)) { notify("Could not save this run note."); return true; }
    if (action === "run-photo-add") android.pickRunPhoto(session.id, anchor);
    else notify("Run note saved.");
  } else if (action === "run-photo-view") {
    const entries = JSON.parse(android.runMemories(session.id, from, to));
    const image = entries.find(entry => entry.anchor === anchor)?.photos.find(entry => entry.id === photo)?.jpeg;
    if (typeof image === "string" && /^\/9j\/[A-Za-z0-9+/=]+$/.test(image)) {
      reviewDialog("Run photo", '<img class="run-photo-full" alt="Photo from ' + tripName(trip) +
        '" src="data:image/jpeg;base64,' + image + '">' + button("Back to notes & photos", "secondary", "", "run-memory-return"));
    }
  } else if (action === "run-photo-remove") {
    reviewDialog("Remove run photo?", '<div class="review-links">' +
      button("Cancel", "secondary", "", "run-memory-return") +
      button("Remove photo", "danger", "", "run-photo-remove-confirm", 'data-anchor="' + anchor +
        '" data-photo="' + Terrain.escape(photo) + '"') + '</div>');
  } else if (android.removeRunPhoto(session.id, anchor, photo)) {
    showRunMemories(session, trip);
    notify("Run photo removed.");
  } else notify("Could not remove the photo.");
  return true;
}
