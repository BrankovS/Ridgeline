"use strict";

function splitCandidates(points, run) {
  const edges = [];
  for (let i = run.from + 1; i <= run.to; i++) {
    if (!points[i].split && points[i].mode === "ski" && points[i].d > points[i - 1].d) edges.push(i);
  }
  return edges.slice(0, -1);
}

function showSplitRun() {
  const { points } = RouteReview.route(reviewItem);
  const run = reviewTrip;
  const choices = splitCandidates(points, run);
  if (!choices.length) return;
  reviewDialog("Split " + tripName(run).toLowerCase(),
    '<label class="replay-scrub"><span>Split at</span><input id="run-split-point" type="range" min="0" max="' +
    (choices.length - 1) + '" value="' + Math.floor(choices.length / 2) + '"></label>' +
    '<p><output id="run-split-readout"></output></p>' +
    RouteReview.chart(points.slice(run.from, run.to + 1), "alt", "t", true) +
    '<div class="review-links">' + button("Cancel", "secondary", "", "run-edit-back") +
    button("Save split", "primary", "", "split-run-save") + '</div>');
  const slider = dialog.querySelector("#run-split-point");
  const update = () => {
    const index = choices[slider.valueAsNumber];
    const point = points[index];
    const first = RouteReview.editedRun(points, run.from, index);
    const second = RouteReview.editedRun(points, index, run.to);
    dialog.querySelector("#run-split-readout").textContent =
      timeLabel((point.t - points[run.from].t) / 1000) + " into run · " +
      measured(first.distance, "distance") + " + " + measured(second.distance, "distance");
    const cursor = dialog.querySelector("[data-chart-cursor]");
    if (cursor) {
      const portion = (point.t - points[run.from].t) / (points[run.to].t - points[run.from].t);
      cursor.setAttribute("visibility", "visible");
      cursor.setAttribute("x1", 39 + portion * 295);
      cursor.setAttribute("x2", 39 + portion * 295);
    }
  };
  slider.addEventListener("input", update);
  const chart = dialog.querySelector("[data-review-chart]");
  chart?.addEventListener("click", event => {
    const matrix = chart.getScreenCTM();
    if (!matrix) return;
    const coordinate = new DOMPoint(event.clientX, event.clientY).matrixTransform(matrix.inverse());
    const time = points[run.from].t + (coordinate.x - 39) / 295 * (points[run.to].t - points[run.from].t);
    slider.value = choices.reduce((best, index, offset) =>
      Math.abs(points[index].t - time) < Math.abs(points[choices[best]].t - time) ? offset : best, 0);
    update();
  });
  update();
}

function saveRunRanges(item, ranges) {
  if (android) {
    if (!android.editRuns(item.id, JSON.stringify(ranges))) { notify("Could not save your run edits."); return; }
    loadHistory();
  } else {
    history = history.map(session => {
      if (session.id !== item.id) return session;
      const updated = { ...session };
      delete updated.runOverride;
      if (ranges.length) updated.runRanges = ranges;
      else delete updated.runRanges;
      return updated;
    });
    localStorage.setItem("ridgeline-preview-sessions", JSON.stringify(history));
  }
  const session = openSession(history.find(entry => entry.id === item.id));
  dialog.close();
  navigate("sessions");
  selected = session;
  render();
  showTrips(session);
  notify(ranges.length ? "Run edits saved." : "Automatic runs restored.");
}

function runEditAction(action) {
  if (!["split-run", "split-run-save", "merge-run", "merge-run-confirm", "reset-run-edits",
    "reset-run-confirm", "run-edit-back"].includes(action)) return false;
  const item = reviewItem;
  if (!canEditRuns(item)) return true;
  const { points, parts } = RouteReview.route(item);
  const runs = parts.filter(trip => trip.kind === "ski");
  const index = runs.indexOf(reviewTrip);
  const ranges = runs.map(run => [points[run.from].t, points[run.to].t]);
  switch (action) {
    case "split-run":
      if (index >= 0) showSplitRun();
      break;
    case "split-run-save": {
      if (index < 0) break;
      const point = splitCandidates(points, reviewTrip)[dialog.querySelector("#run-split-point")?.valueAsNumber];
      if (point == null) break;
      const [from, to] = ranges[index];
      const time = points[point].t;
      ranges.splice(index, 1, [from, time], [time, to]);
      saveRunRanges(item, ranges);
      break;
    }
    case "merge-run":
      if (index >= 0 && runs[index + 1]) reviewDialog("Merge runs?",
        '<p>Combine ' + tripName(reviewTrip) + ' and ' + tripName(runs[index + 1]) +
        '. Lift rides and pauses between them stay visible.</p><div class="review-links">' +
        button("Cancel", "secondary", "", "run-edit-back") +
        button("Merge runs", "primary", "", "merge-run-confirm") + '</div>');
      break;
    case "merge-run-confirm":
      if (index < 0 || !runs[index + 1]) break;
      ranges.splice(index, 2, [ranges[index][0], ranges[index + 1][1]]);
      saveRunRanges(item, ranges);
      break;
    case "reset-run-edits":
      reviewDialog("Reset run edits?", '<p>Restore the automatically detected runs for this session.</p><div class="review-links">' +
        button("Cancel", "secondary", "", "review-trips-back") +
        button("Restore automatic runs", "primary", "", "reset-run-confirm") + '</div>');
      break;
    case "reset-run-confirm":
      saveRunRanges(item, []);
      break;
    case "run-edit-back":
      if (index >= 0) showTrip(parts.indexOf(reviewTrip));
      break;
  }
  return true;
}
