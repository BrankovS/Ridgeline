"use strict";

const RouteReview = (() => {
  const clock = time => new Date(time).toLocaleTimeString(undefined, { hour: "2-digit", minute: "2-digit" });
  const gap = (left, right, sample) => Boolean(right.break || right.t <= left.t || (!sample && right.t - left.t > 15000));
  const sources = new WeakMap();

  function route(item) {
    if (sources.has(item)) return sources.get(item);
    const points = [];
    for (const point of item.path) {
      if (!Number.isFinite(point.t) || !Number.isFinite(point.d) || point.t <= (points.at(-1)?.t ?? 0)) continue;
      const previous = points.at(-1);
      const split = !previous || gap(previous, point, item.sample || item.compactRoute);
      const distance = split ? 0 : Math.max(0, point.d - previous.d);
      const speed = split ? null : Number.isFinite(point.speed) ? point.speed : distance / ((point.t - previous.t) / 1000);
      points.push({ ...point, speed: speed != null && speed >= 0 && speed <= 58 ? speed : null, split, estimated: !Number.isFinite(point.speed) });
    }
    const estimatedSpeeds = points.map((point, index) => {
      const left = points[index - 1], right = points[index + 1];
      if (!point.estimated || !left || !right || point.split || right.split || !Number.isFinite(point.speed)) return point.speed;
      if (!Number.isFinite(left.speed) || !Number.isFinite(right.speed) || left.mode !== point.mode || right.mode !== point.mode) return point.speed;
      return Math.max(Math.min(left.speed, right.speed), Math.min(Math.max(left.speed, right.speed), point.speed));
    });
    points.forEach((point, index) => { point.speed = estimatedSpeeds[index]; });
    let left = 0;
    for (let i = 1; !item.chartSlope && i < points.length; i++) {
      const current = points[i];
      if (current.split || current.mode !== "ski" || !Number.isFinite(current.alt)) {
        left = i;
        continue;
      }
      while (left + 3 < i && current.d - points[left + 1].d >= 50) left++;
      const first = points[left];
      const length = current.d - first.d;
      if (length < 45 || length > 85 || current.t - first.t > 35000 || i - left < 3) continue;
      const slope = Math.atan2(first.alt - current.alt, length) * 180 / Math.PI;
      if (slope >= 0 && slope <= 65) current.slope = slope;
    }
    const detected = segments(points, item.metricsVersion >= 3);
    const parts = item.runRanges?.length ? applyRunRanges(points, detected, item.runRanges) : detected;
    const result = { points, parts };
    sources.set(item, result);
    return result;
  }

  function displacement(a, b) {
    const east = (b.lon - a.lon) * 111195 * Math.cos(a.lat * Math.PI / 180);
    const north = (b.lat - a.lat) * 111195;
    return { east, north, length: Math.hypot(east, north) };
  }

  function shortBreak(a, b) {
    const dt = (b.t - a.t) / 1000;
    return b.split && !b.afterPause && dt > 15 && dt <= 30 &&
      Number.isFinite(a.alt) && Number.isFinite(b.alt) &&
      Math.abs(b.alt - a.alt) <= dt * 5 && displacement(a, b).length <= dt * 35;
  }

  // Join only independently confirmed rides. Leave the raw split and all
  // distances intact so scrubbing and GPX export still expose missing fixes.
  function sameLift(points, left, right) {
    if (left?.kind !== "lift" || right.kind !== "lift" || left.to >= right.from) return false;
    const a = points[left.to], b = points[right.from];
    if (b.t - a.t > 40000 || !(b.alt >= a.alt - 3)) return false;
    let bridge;
    for (let i = left.to + 1; i <= right.from; i++) {
      const p = points[i];
      if (p.mode === "ski") return false;
      if (!p.split) continue;
      const prev = points[i - 1];
      if (bridge || !shortBreak(prev, p) || p.alt < prev.alt - 3) return false;
      bridge = displacement(prev, p);
      const speed = bridge.length * 1000 / (p.t - prev.t);
      if (speed < .8 || speed > 10) return false;
    }
    const aligned = v => v.length >= 25 &&
      v.east * bridge.east + v.north * bridge.north >= .85 * v.length * bridge.length;
    return bridge && aligned(displacement(points[left.from], a)) && aligned(displacement(b, points[right.to]));
  }

  function segments(points, nativeConfirmation) {
    const parts = [];
    let run = null, lift = null, liftConfirmed = false;
    let runNumber = 0, liftNumber = 0;
    function finish(trip) {
      if (!trip) return;
      if (trip.kind === "lift" && !liftConfirmed) return;
      const vertical = trip.vertical;
      if (trip.kind === "ski" && !(trip.skiTime >= 7 && (vertical >= 10 && trip.distance >= 35
        || vertical >= 6 && trip.distance >= 110 || !Number.isFinite(vertical) && trip.distance >= 160 && trip.skiTime >= 18))) return;
      trip.number = trip.kind === "ski" ? ++runNumber : ++liftNumber;
      trip.vertical = Number.isFinite(vertical) ? vertical : null;
      parts.push(trip);
    }
    function extend(trip, kind, from, to) {
      trip ??= { kind, from, high: -Infinity, low: Infinity, distance: 0, skiTime: 0, speed: null, vertical: NaN };
      const start = points[from], end = points[to];
      for (const point of [start, end]) {
        if (!Number.isFinite(point.alt)) continue;
        trip.high = Math.max(trip.high, point.alt);
        trip.low = Math.min(trip.low, point.alt);
        const change = kind === "ski" ? trip.high - point.alt : point.alt - trip.low;
        trip.vertical = Math.max(trip.vertical || 0, change);
      }
      trip.to = to;
      trip.distance += Math.max(0, end.d - start.d);
      trip.skiTime += (end.t - start.t) / 1000;
      if (Number.isFinite(start.speed) && Number.isFinite(end.speed) && start.mode === kind) {
        trip.speed = Math.max(trip.speed ?? 0, Math.min(start.speed, end.speed));
      }
      return trip;
    }
    for (let index = 1; index < points.length; index++) {
      const point = points[index];
      if (point.split) {
        finish(lift);
        lift = null;
        liftConfirmed = false;
        continue;
      }
      if (point.mode === "lift") {
        lift = extend(lift, "lift", index - 1, index);
        const first = points[lift.from];
        // New recordings carry the tracker's decision, including short lifts.
        const confirmed = point.liftConfirmed || !nativeConfirmation &&
          point.alt - first.alt >= 25 && point.t - first.t >= 20000;
        if (!liftConfirmed && confirmed) {
          finish(run);
          run = null;
          liftConfirmed = true;
        }
      } else if (point.mode === "ski") {
        if (lift && (!Number.isFinite(point.alt) || point.alt <= lift.high - 5)) {
          finish(lift);
          lift = null;
          liftConfirmed = false;
        }
        run = extend(run, "ski", index - 1, index);
      } else if (lift && !liftConfirmed && point.alt < lift.high - 11) {
        lift = null;
      }
    }
    finish(run);
    finish(lift);
    const joined = [];
    let number = 0;
    for (const part of parts.sort((left, right) => left.from - right.from)) {
      const previous = joined.at(-1);
      if (sameLift(points, previous, part)) {
        previous.to = part.to;
        previous.distance += part.distance;
        previous.skiTime += part.skiTime;
        previous.high = Math.max(previous.high, part.high);
        previous.low = Math.min(previous.low, part.low);
        previous.vertical = previous.high - previous.low;
        if (part.speed != null) previous.speed = Math.max(previous.speed ?? 0, part.speed);
      } else {
        if (part.kind === "lift") part.number = ++number;
        joined.push(part);
      }
    }
    return joined;
  }

  function applyRunRanges(points, detected, ranges) {
    const indices = new Map(points.map((point, index) => [point.t, index]));
    const edited = [];
    let prior = 0;
    for (const [start, end] of ranges) {
      const from = indices.get(Number(start)), to = indices.get(Number(end));
      if (from == null || to == null || from < prior || to <= from) return detected;
      const run = editedRun(points, from, to);
      if (!(run.distance > 0) || !(run.skiTime > 0)) return detected;
      run.number = edited.length + 1;
      edited.push(run);
      prior = to;
    }
    return [...edited, ...detected.filter(trip => trip.kind === "lift")].sort((a, b) => a.from - b.from);
  }

  function editedRun(points, from, to) {
    const run = { kind: "ski", from, to, distance: 0, skiTime: 0, speed: null, vertical: null, edited: true };
    let high = -Infinity, drop = 0;
    for (let i = from + 1; i <= to; i++) {
      const a = points[i - 1], b = points[i];
      if (b.split || b.mode === "lift") {
        high = -Infinity;
        drop = 0;
        continue;
      }
      if (b.mode !== "ski" || b.d <= a.d) continue;
      run.distance += b.d - a.d;
      run.skiTime += (b.t - a.t) / 1000;
      if (a.mode === "ski" && Number.isFinite(a.speed) && Number.isFinite(b.speed)) {
        run.speed = Math.max(run.speed ?? 0, Math.min(a.speed, b.speed));
      }
      if (Number.isFinite(a.alt) && Number.isFinite(b.alt)) {
        high = Math.max(high, a.alt, b.alt);
        const nextDrop = Math.max(drop, high - b.alt);
        run.vertical = (run.vertical ?? 0) + nextDrop - drop;
        drop = nextDrop;
      }
    }
    return run;
  }

  function at(points, time) {
    let low = 0, high = points.length - 1;
    while (low < high) {
      const middle = Math.floor((low + high + 1) / 2);
      if (points[middle].t <= time) low = middle;
      else high = middle - 1;
    }
    const first = points[low], next = points[low + 1];
    if (!first || !next || time <= first.t) return first;
    if (next.split) return { gap: true, d: first.d, t: time };
    const f = (time - first.t) / (next.t - first.t);
    const point = { t: time };
    for (const key of ["lat", "lon", "d", "alt", "speed", "slope", "g"]) {
      if (Number.isFinite(first[key]) && Number.isFinite(next[key])) point[key] = first[key] + f * (next[key] - first[key]);
    }
    return point;
  }

  function niceStep(span, count) {
    const power = 10 ** Math.floor(Math.log10(span / count));
    return ([1, 2, 2.5, 5, 10].find(step => step * power >= span / count) ?? 10) * power;
  }

  function chartSamples(section, key, axis) {
    if (section.length <= 440) return section;
    const start = section[0][axis];
    const span = section.at(-1)[axis] - start;
    const bins = new Map();
    section.forEach((point, index) => {
      const column = Math.min(179, Math.floor((point[axis] - start) / span * 180));
      const extremes = bins.get(column) ?? [index, index];
      if (point[key] < section[extremes[0]][key]) extremes[0] = index;
      if (point[key] > section[extremes[1]][key]) extremes[1] = index;
      bins.set(column, extremes);
    });
    const retained = new Set([0, ...[...bins.values()].flat(), section.length - 1]);
    return section.filter((_, index) => retained.has(index));
  }

  function chart(points, key, axis, large = false) {
    const type = key === "alt" ? "height" : key;
    const title = key === "alt" ? (large ? "Elevation" : "Elevation profile") :
      { speed: "Speed", slope: "Slope steepness", g: "Accelerometer G-force" }[key];
    const label = unit(type) + " / " + (axis === "t" ? "time" : unit("distance"));
    const heading = '<div class="profile-head"><h2 class="chart-title">' + title + '</h2><span class="chart-unit">' + label + '</span></div>';
    const factor = measures[type][settings.imperial ? 1 : 0];
    const start = points[0]?.[axis], end = points.at(-1)?.[axis];
    const sections = [], gaps = [];
    if (key === "alt") {
      for (let i = 1; i < points.length; i++) {
        if (shortBreak(points[i-1], points[i])) gaps.push([points[i-1], points[i]]);
      }
    }
    let segment = null, min = Infinity, max = -Infinity;
    for (const point of points) {
      if (point.split || !Number.isFinite(point[key])) segment = null;
      if (!Number.isFinite(point[key])) continue;
      if (!segment) { segment = []; sections.push(segment); }
      const last = segment.at(-1);
      if (last && last[axis] >= point[axis]) continue;
      segment.push(point);
      const reading = point[key] * factor;
      min = Math.min(min, reading);
      max = Math.max(max, reading);
    }
    const empty = '<section class="profile">' + heading + '<div class="chart-placeholder">No ' + title.toLowerCase() + ' data for this interval</div></section>';
    if (!(end > start) || !sections.some(section => section.length > 1)) return empty;
    if (key === "speed" || key === "slope") min = 0;
    const spread = Math.max(key === "alt" ? 20 * factor : key === "g" ? .2 : 5, max - min);
    const step = niceStep(spread, 4);
    const low = Math.floor((key === "alt" || key === "g" ? Math.max(key === "g" ? 0 : -Infinity, min - .08 * spread) : 0) / step) * step;
    const high = Math.max(low + step, Math.ceil((max + .08 * spread) / step) * step);
    const bottom = large ? 144 : 80;
    const x = value => 39 + (value - start) / (end - start) * 295;
    const y = reading => bottom - (reading - low) / (high - low) * (bottom - 10);
    const grid = [];
    for (let i = 0; i <= 4; i++) {
      const tick = x(start + (end - start) * i / 4);
      const elapsed = (end - start) * i / 4000;
      const caption = axis === "t" ? timeLabel(elapsed).replace(/^00:/, "") : value(start + (end - start) * i / 4, "distance");
      grid.push('<path d="M' + tick + ' 10V' + bottom + '"/><text class="chart-label" stroke="none" x="' + tick + '" y="' + (bottom + 15) + '" text-anchor="middle">' + caption + '</text>');
    }
    for (let reading = low; reading <= high + .00001; reading += step) {
      const tick = y(reading);
      grid.push('<path d="M39 ' + tick + 'H334"/><text class="chart-label" stroke="none" x="33" y="' + (tick + 3) + '" text-anchor="end">' + Number(reading.toFixed(1)) + '</text>');
    }
    const color = key === "alt" ? "#71e2ce" : "#f9be7e";
    const gradient = "profile-fill-" + type + (large ? "-detail" : "");
    const connectors = gaps.map(([a,b]) =>
      '<path class="profile-gap" d="M' + x(a[axis]) + ' ' + y(a.alt * factor) +
      'L' + x(b[axis]) + ' ' + y(b.alt * factor) +
      '" fill="none" stroke="#f9be7e" stroke-width="1.8" pathLength="10" stroke-dasharray="2 2">' +
      '<title>' + Math.round((b.t - a.t)/1000) + ' s without samples</title></path>').join("");
    const note = gaps.length ? '<div class="gap-key">Dashed line · missing GPS samples</div>' : "";
    const lines = sections.filter(section => section.length > 1).map(section => {
      const points = chartSamples(section, key, axis);
      const line = points.map(point => x(point[axis]).toFixed(1) + "," + y(point[key] * factor).toFixed(1)).join(" ");
      return '<polygon fill="url(#' + gradient + ')" points="' + x(points[0][axis]) + ',' + bottom + ' ' + line + ' ' +
        x(points.at(-1)[axis]) + ',' + bottom + '"/><polyline points="' + line + '" fill="none" stroke="' + color +
        '" stroke-width="2.2" stroke-linecap="round" stroke-linejoin="round"/>';
    }).join("");
    return '<section class="profile ' + (large ? 'review-chart' : '') + '">' + heading + '<svg viewBox="0 0 350 ' + (bottom + 22) +
      '" role="img" aria-label="' + title + (axis === "t" ? ' over time' : ' over distance') + '" ' +
      (large ? 'data-review-chart="' + axis + '"' : '') + '><defs><linearGradient id="' + gradient +
      '" x2="0%" y2="100%"><stop stop-color="' + color + '" stop-opacity=".36"/><stop offset="1" stop-color="' + color +
      '" stop-opacity=".025"/></linearGradient></defs><g stroke="#476477" stroke-opacity=".5" stroke-dasharray="3 4">' + grid.join("") +
      '</g><path d="M39 10V' + bottom + 'H334" fill="none" stroke="#547184"/>' + lines + connectors +
      (large ? '<line data-chart-cursor x1="39" x2="39" y1="10" y2="' + bottom + '" stroke="#fff" stroke-dasharray="3 2" visibility="hidden"/>' : '') + '</svg>' + note + '</section>';
  }

  return { route, at, chart, clock, editedRun };
})();
