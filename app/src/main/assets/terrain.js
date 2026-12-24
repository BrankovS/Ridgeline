"use strict";

const Terrain = (() => {
  const defaultRatio = 350 / 395;
  const closestViewMeters = 12;
  const earth = 40075016.686;
  const layerOrder = ["forest", "water", "stream", "contour", "indexContour", "road", "piste", "pisteEasy", "pisteHard", "pisteExpert", "lift"];
  const speedBands = [
    { kmh: 0, color: "#53b86c" }, { kmh: 12, color: "#b1d348" }, { kmh: 24, color: "#ffe14a" },
    { kmh: 34, color: "#ff963f" }, { kmh: 40, color: "#e5434f" }
  ];
  const routeColors = terrain => terrain
    ? { ski: "#087fbe", lift: "#563881", other: "#687580" }
    : { ski: "#71d4ff", lift: "#c5a6ff", other: "#a5b3cc" };

  function escape(value) {
    return String(value).replace(/[&<>"']/g, character => ({
      "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;"
    })[character]);
  }

  function mercator(lon, lat) {
    const clamped = Math.max(-85, Math.min(85, lat));
    return [(lon + 180) / 360, (1 - Math.asinh(Math.tan(clamped * Math.PI / 180)) / Math.PI) / 2];
  }

  function validate(pack) {
    if (pack?.format !== "ridgeline-terrain-1" || typeof pack.name !== "string"
      || !pack.name.trim() || pack.name.length > 120 || !Array.isArray(pack.bounds) || pack.bounds.length !== 4
      || !pack.bounds.every(Number.isFinite) || !Number.isInteger(pack.width) || !Number.isInteger(pack.height)
      || pack.width < 10 || pack.height < 10 || pack.width > 4096 || pack.height > 4096
      || typeof pack.relief !== "string" || pack.relief.length > 6000000 || !/^UklGR[A-Za-z0-9+/]+=*$/.test(pack.relief)
      || !pack.paths || !Array.isArray(pack.labels) || pack.labels.length > 500) throw new Error("Invalid terrain pack");
    const [west, south, east, north] = pack.bounds;
    if (west < -180 || east > 180 || south < -80 || north > 80 || west >= east || south >= north) {
      throw new Error("Invalid terrain bounds");
    }
    const paths = {};
    for (const kind of layerOrder) {
      const geometry = pack.paths[kind];
      if (geometry == null || geometry === "") continue;
      if (typeof geometry !== "string" || !/^[MZ0-9,. \-]+$/.test(geometry)) throw new Error("Invalid map paths");
      paths[kind] = geometry;
    }
    const labels = pack.labels.filter(label => label && ["place", "peak", "hut"].includes(label.kind)
      && Number.isFinite(label.x) && Number.isFinite(label.y) && label.x >= 0 && label.x <= pack.width
      && label.y >= 0 && label.y <= pack.height && typeof label.name === "string" && label.name.length <= 90);
    return { ...pack, paths, labels, skiTracks: SkiMaps.validate(pack.skiTracks) };
  }

  function projection(pack, points) {
    if (pack) {
      const [west, south, east, north] = pack.bounds;
      const [x0, y0] = mercator(west, north);
      const [x1, y1] = mercator(east, south);
      return {
        locate(point) {
          const [x, y] = mercator(point.lon, point.lat);
          return [(x - x0) / (x1 - x0) * pack.width, (y - y0) / (y1 - y0) * pack.height];
        },
        meters: (x1 - x0) * earth * Math.cos((south + north) * Math.PI / 360) / pack.width
      };
    }
    const origin = points[0] ?? { lat: 0, lon: 0 };
    const [x0, y0] = mercator(origin.lon, origin.lat);
    const scale = earth * Math.cos(origin.lat * Math.PI / 180);
    return {
      locate(point) {
        const [x, y] = mercator(point.lon, point.lat);
        return [((x - x0 + 1.5) % 1 - .5) * scale, (y - y0) * scale];
      },
      meters: 1
    };
  }

  function frameFor(points, pack, ratio) {
    const heightPadding = 1.24;
    if (!points.length && pack) {
      const width = Math.max(pack.width, pack.height * ratio) * 1.025;
      return { x: (pack.width - width) / 2, y: (pack.height - width / ratio) / 2, width };
    }
    if (!points.length) return { x: -175, y: -175 / ratio, width: 350 };
    let [minX, minY] = points[0];
    let [maxX, maxY] = points[0];
    for (const [x, y] of points) {
      minX = Math.min(minX, x);
      minY = Math.min(minY, y);
      maxX = Math.max(maxX, x);
      maxY = Math.max(maxY, y);
    }
    const width = Math.max(maxX - minX, (maxY - minY) * ratio, pack ? 180 : 120) * heightPadding;
    return { x: (minX + maxX - width) / 2, y: (minY + maxY - width / ratio) / 2, width };
  }

  // Colour only the middle of a continuous downhill stretch. Never change
  // modes or feed these inferences back into run statistics.
  function descentLinks(points) {
    const links = new Uint8Array(points.length);
    for (let i = 1; i < points.length; i++) {
      if (points[i].mode !== "flat" || points[i].split || points[i-1].mode !== "ski") continue;
      let end = i;
      while (end < points.length && points[end].mode === "flat" && !points[end].split) end++;
      const a = points[i-1], b = points[end-1], next = points[end];
      if (!next || next.mode !== "ski" || next.split || a.split || !points[i-2]) continue;
      const dt = (b.t-a.t)/1000;
      if (!(dt>0 && dt<=40) || !Number.isFinite(a.alt) || !Number.isFinite(b.alt)) continue;
      const chord = (u,v) => Math.hypot((u.lat-v.lat)*111195,
        (u.lon-v.lon)*111195*Math.cos(u.lat*Math.PI/180));
      // Doppler speeds are absent on older tracks. Require consistent progress
      // over several fixes before trusting the displacement of slow sections.
      let moving=true, low=a.alt, anchor=a;
      for (let k=i;k<end;k++) {
        const p=points[k], prev=points[k-1];
        if (!Number.isFinite(p.alt) || p.alt>low+2 || p.t-prev.t>6000) moving=false;
        low=Math.min(low,p.alt);
        const span=(p.t-anchor.t)/1000;
        if (span>=6 && b.t-p.t>=4000 || k===end-1) {
          const measured=(p.d-anchor.d)/span;
          const gps=chord(anchor,p)/span;
          const entry=points[i-2];
          const aligned = chord(entry,next) >= .85*(chord(entry,a)+chord(a,b)+chord(b,next));
          const shortGlide=span<6 && gps>=1.45 && aligned && next.speed>=2 && a.speed>=2;
          if (!(measured>=1.5 && measured<=35 || gps<=25 && (span>=4 && gps>=1.5 || shortGlide))) moving=false;
          anchor=p;
        }
      }
      let left=i-1,right=end;
      while(left>0 && points[left].mode==="ski" && !points[left].split && a.t-points[left].t<8000) left--;
      while(points[right+1]?.mode==="ski" && !points[right+1].split && points[right].t-b.t<8000) right++;
      const before=points[left], after=points[right];
      // A brief level traverse can belong to a descent. Never bridge uphill
      // motion, a standstill, missing elevation, a lift or a recording break.
      if (moving && before.alt-a.alt>=.5 && b.alt-after.alt>=.5 &&
          a.alt-b.alt>=-0.5 && before.alt-after.alt>=3 &&
          (dt<=12 || a.alt-b.alt>=1.5)) links.fill(1,i,end);
      i=end-1;
    }
    return links;
  }

  function course(points, positions, types, speedColors) {
    if (!points.length) return "";
    const start = positions[0], end = positions.at(-1);
    // Batch disjoint subpaths by colour. Even a long ski day with thousands
    // of speed changes needs only a handful of SVG elements.
    const groups = new Map();
    const inferred = descentLinks(points);
    const coords = positions.map(([x,y]) => x.toFixed(2) + "," + y.toFixed(2));
    for (let index = 1; index < points.length; index++) {
      const point = points[index];
      if(point.disconnected)continue;
      const kind = !point.split && (point.mode === "ski" || point.mode === "lift") ? point.mode : "other";
      let color = inferred[index] ? "#ffd43b" : types[kind];
      if (kind === "ski" && speedColors && Number.isFinite(point.speed)) {
        for (const band of speedBands) if (point.speed * 3.6 >= band.kmh) color = band.color;
      }
      const key = kind + color;
      if (!groups.has(key)) groups.set(key, {kind, color, commands: []});
      const group = groups.get(key);
      if (group.end !== index - 1) group.commands.push("M" + coords[index - 1]);
      group.commands.push("L" + coords[index]);
      group.end = index;
    }
    let casing = "", lines = "";
    for (const {kind,color,commands} of groups.values()) {
      const path = commands.join("");
      casing += '<path class="route-casing route-' + kind + '" d="' + path + '"/>';
      lines += '<path class="route-line route-' + kind + '" d="' + path + '" stroke="' + color + '"/>';
    }
    return casing + lines + '<g data-route-marks data-start="' + start.join(",") + '" data-end="' + end.join(",") + '"></g>';
  }

  function comparisonCourse(points, locate, kind) {
    const commands = [];

    for (const point of points) {
      if (!Number.isFinite(point.lat) || !Number.isFinite(point.lon)) continue;
      const [x, y] = locate(point);
      commands.push((commands.length ? "L" : "M") + x.toFixed(2) + " " + y.toFixed(2));

    }
    const route = commands.join("");
    return '<path class="route-casing" d="' + route + '"/><path class="route-line compare-' + kind + '" d="' + route + '"/>';
  }

  function formatScale(meters, imperial) {
    const base = meters * (imperial ? 3.28084 : 1);
    const size = 10 ** Math.floor(Math.log10(base));
    const nice = ([5, 2, 1].find(value => value * size <= base) || 1) * size;
    const label = imperial
      ? nice >= 5280 ? (nice / 5280).toFixed(1) + " mi" : Math.round(nice) + " ft"
      : nice >= 1000 ? (nice / 1000).toFixed(nice % 1000 ? 1 : 0) + " km" : Math.round(nice) + " m";
    return { width: nice / base, label };
  }

  class Viewport {
    constructor() {
      this.camera = null;
      this.ratio = defaultRatio;
      this.resizeObserver = new ResizeObserver(() => this.resize());
      this.pointers = new Map();
      this.savedGeometry = new WeakMap();
    }

    get dragging() { return this.pointers.size > 0; }

    create(pack, points, key, imperial, markers, speedColors, interactiveMarkers, comparison = null, ski = null, saved = false) {
      this.ski = ski;
      // Only finalized, immutable replay arrays can reuse the projected SVG.
      // Live tracks and comparison routes always use the current coordinates.
      const cacheable = saved && !comparison && !ski;
      const previous = cacheable ? this.savedGeometry.get(points) : null;
      const cached = previous && previous.pack === pack ? previous : null;
      const usable = cached?.usable ?? points.filter(point => Number.isFinite(point.lat) && Number.isFinite(point.lon));
      const projectionForMap = cached?.projectionForMap ?? projection(pack, usable);
      const allPositions = cached?.allPositions ?? usable.map(projectionForMap.locate);
      const fitPositions = comparison ? allPositions.concat(comparison
        .filter(point => Number.isFinite(point.lat) && Number.isFinite(point.lon)).map(projectionForMap.locate)) : allPositions;
      const within = pack ? fitPositions.filter(([x, y]) => x >= 0 && x <= pack.width && y >= 0 && y <= pack.height) : fitPositions;
      this.framePoints = within;
      const fit = frameFor(within, pack, this.ratio);
      const nextKey = key + ":" + Boolean(within.length);
      if (this.key !== nextKey || !this.camera) {
        this.camera = { ...fit };
        this.needsFit = true;
      }
      this.key = nextKey;
      this.fit = fit;
      this.pack = pack;
      this.project = projectionForMap;
      this.hasRoute = usable.length > 0;
      this.hasOverlay = within.length > 0;
      this.units = projectionForMap.meters;
      this.imperial = imperial;
      this.markers = markers;
      this.interactiveMarkers = interactiveMarkers;
      this.replayPoint = null;
      this.comparisonPoint = null;
      const types = routeColors(pack);
      const background = pack
        ? '<defs><clipPath id="ridgeline-map-edge"><rect width="' + pack.width + '" height="' + pack.height + '"/></clipPath></defs>' +
          '<g clip-path="url(#ridgeline-map-edge)"><image width="' + pack.width + '" height="' + pack.height + '" href="data:image/webp;base64,' + pack.relief + '"/>' +
          layerOrder.map(kind => (!ski?.network.items.length || !/^(?:piste|lift)/.test(kind)) && pack.paths[kind] ? '<path class="map-' + kind + '" d="' + pack.paths[kind] + '"/>' : "").join("") +
          (ski?.network.items.length ? SkiMaps.drawing(ski.network, ski.chosen) : "") +
          '</g><g data-map-labels></g>' 
        : '<defs><pattern id="grid" width="60" height="60" patternUnits="userSpaceOnUse"><path d="M60 0H0V60" vector-effect="non-scaling-stroke" fill="none" stroke="#33416b" stroke-width=".7"/></pattern></defs><rect x="-5000000" y="-5000000" width="10000000" height="10000000" fill="url(#grid)"/>';
      const label = ski ? "Ski tracks and lift network" : comparison ? "Two GPS routes on the same map" : usable.length && (!pack || within.length)
        ? "North-up GPS route with marked start and end" : pack ? "North-up ski terrain map" : "Empty route map";
      const shape = comparison
        ? comparisonCourse(usable, this.project.locate, "own") + comparisonCourse(comparison, this.project.locate, "guest")
        : cached && cached.speedColors === speedColors ? cached.shape
        : within.length ? course(usable, allPositions, types, speedColors) : "";
      if (cacheable) this.savedGeometry.set(points, {pack, usable, projectionForMap, allPositions, speedColors, shape});
      const note = pack && usable.length && !within.length
        ? '<div class="map-notice">Route is outside this map. Use Track or import its area.</div>'
        : !pack && !usable.length ? '<div class="map-notice">Record a session to see your route.</div>' : "";
      const viewBox = this.camera.x + " " + this.camera.y + " " + this.camera.width + " " + this.camera.width / this.ratio;
      return '<section class="map-viewport ' + (pack ? 'is-terrain' : 'is-track') + '">' +
        '<svg class="map-drawing" viewBox="' + viewBox + '" role="img" aria-label="' + label + '">' + background +
        '<g data-map-course>' + shape + '</g><circle class="map-replay-dot" visibility="hidden"/>' +
        (comparison ? '<circle class="map-comparison-dot" visibility="hidden"/>' : '') + '</svg>' +
        '<div class="map-scale"><span></span><i></i></div>' +
        '<div class="map-compass" aria-label="North up"><svg viewBox="0 0 24 24" aria-hidden="true"><path d="m12 2 6 14-6-3-6 3z" fill="#087db8"/><path d="m12 2 6 14-6-3z" fill="#abc7d4"/></svg><b>N</b></div>' +
        '<div class="map-zoom"><button class="map-expand" data-action="map-fullscreen" aria-label="Fullscreen map">' + icon("expand") +
        '</button><button data-action="map-zoom-in" aria-label="Zoom in">' + icon("plus") +
        '</button><button data-action="map-zoom-out" aria-label="Zoom out">' + icon("minus") +
        '</button><button data-action="map-fit" aria-label="Fit map">' + icon("fit") + '</button></div>' +
        (usable.length > 1 ? '<button class="map-center" data-action="map-replay-center" aria-label="Center on replay marker">' + icon("gps") + '</button>' : '') +
        note + '</section>';
    }

    refreshCourse(pack, points, key, markers, speedColors) {
      // Keep the decoded relief image, terrain geometry, gesture handlers and
      // zoom position alive across native location updates.
      if (!this.drawing?.isConnected || this.pack !== pack || this.key !== key + ":true" ||
          !this.hasOverlay || points.length < 2) return false;
      const usable = points.filter(p => Number.isFinite(p.lat) && Number.isFinite(p.lon));
      if (usable.length < 2) return false;
      const positions = usable.map(this.project.locate);
      const within = pack ? positions.filter(([x,y]) =>
        x >= 0 && x <= pack.width && y >= 0 && y <= pack.height) : positions;
      if (!within.length) return false;
      this.framePoints = within;
      this.fit = frameFor(within, pack, this.ratio);
      this.drawing.querySelector("[data-map-course]").innerHTML =
        course(usable, positions, routeColors(pack), speedColors);
      this.setMarkers(markers);
      return true;
    }

    scheduleUpdate() {
      if (this.pendingFrame) return;
      this.pendingFrame = requestAnimationFrame(() => {
        this.pendingFrame = 0;
        if (this.drawing?.isConnected) this.update();
      });
    }

    bind(element, onPick, onSkiPick) {
      this.drawing = element.querySelector(".map-drawing");
      this.replayDot = element.querySelector(".map-replay-dot");
      this.compareDot = element.querySelector(".map-comparison-dot");
      this.scale = element.querySelector(".map-scale");
      this.labelView = null;
      this.resize();
      this.resizeObserver.observe(this.drawing);
      const svg = this.drawing;
      let tap = null;
      svg.addEventListener("pointerdown", event => {
        if (event.button !== 0) return;
        svg.setPointerCapture(event.pointerId);
        tap = this.pointers.size ? null : {
          id: event.pointerId, x: event.clientX, y: event.clientY, marker: event.target.closest("[data-map-trip]"), feature: event.target.closest("[data-ski-feature]")
        };
        this.pointers.set(event.pointerId, [event.clientX, event.clientY]);
      });
      svg.addEventListener("pointermove", event => {
        const before = this.pointers.get(event.pointerId);
        if (!before) return;
        if (tap?.id === event.pointerId) {
          if (Math.hypot(event.clientX - tap.x, event.clientY - tap.y) < 6) return;
          tap = null;
        }
        const bounds = svg.getBoundingClientRect();
        if (!bounds.width || !bounds.height) return;
        const after = [event.clientX, event.clientY];
        const other = [...this.pointers].find(([id]) => id !== event.pointerId)?.[1];
        if (other) {
          const distanceBefore = Math.hypot(before[0] - other[0], before[1] - other[1]);
          const distanceAfter = Math.hypot(after[0] - other[0], after[1] - other[1]);
          if (distanceBefore > 0 && distanceAfter > 0) {
            this.zoom(distanceBefore / distanceAfter, (before[0] + other[0]) / 2 - bounds.left,
              (before[1] + other[1]) / 2 - bounds.top);
          }
        }
        const drag = this.camera.width / bounds.width / (other ? 2 : 1);
        this.camera.x -= (after[0] - before[0]) * drag;
        this.camera.y -= (after[1] - before[1]) * drag;
        this.pointers.set(event.pointerId, after);
        this.scheduleUpdate();
      });
      for (const type of ["pointerup", "pointercancel", "lostpointercapture"]) {
        svg.addEventListener(type, event => {
          this.pointers.delete(event.pointerId);
          if (tap?.id !== event.pointerId) return;
          const picked = tap;
          tap = null;
          if (type === "pointerup" && Math.hypot(event.clientX - picked.x, event.clientY - picked.y) <= 6) {
            if (picked.feature) onSkiPick?.(Number(picked.feature.dataset.skiFeature));
            else onPick?.(event.clientX, event.clientY, picked.marker ? Number(picked.marker.dataset.mapTrip) : undefined);
          }
        });
      }
      svg.addEventListener("keydown", event => {
        if (event.key !== "Enter" && event.key !== " ") return;
        const marker = event.target.closest("[data-map-trip]");
        if (!marker) return;
        event.preventDefault();
        onPick?.(null, null, Number(marker.dataset.mapTrip));
      });
      svg.addEventListener("wheel", event => {
        event.preventDefault();
        const bounds = svg.getBoundingClientRect();
        this.zoom(event.deltaY > 0 ? 1.18 : .85, event.clientX - bounds.left, event.clientY - bounds.top);
      }, { passive: false });
    }

    routeTimeAt(points, clientX, clientY, sparse = false) {
      if (!this.hasOverlay || !this.drawing?.isConnected) return null;
      const screen = this.drawing.getScreenCTM();
      if (!screen) return null;
      const coordinate = new DOMPoint(clientX, clientY).matrixTransform(screen.inverse());
      let distance = (21 / Math.hypot(screen.a, screen.b)) ** 2;
      let time = null;
      let previous = null;
      for (const point of points) {
        if (!Number.isFinite(point.lat) || !Number.isFinite(point.lon) || !Number.isFinite(point.t)) {
          previous = null;
          continue;
        }
        const [x, y] = this.project.locate(point);
        if (previous && !point.break && !point.split && point.t > previous.time && (sparse || point.t - previous.time <= 15000)) {
          const dx = x - previous.x, dy = y - previous.y;
          const fraction = Math.max(0, Math.min(1,
            ((coordinate.x - previous.x) * dx + (coordinate.y - previous.y) * dy) / (dx * dx + dy * dy || 1)));
          const error = (coordinate.x - previous.x - dx * fraction) ** 2 + (coordinate.y - previous.y - dy * fraction) ** 2;
          if (error <= distance) {
            distance = error;
            time = Math.round(previous.time + fraction * (point.t - previous.time));
          }
        } else {
          const error = (coordinate.x - x) ** 2 + (coordinate.y - y) ** 2;
          if (error <= distance) { distance = error; time = point.t; }
        }
        previous = { x, y, time: point.t };
      }
      return time;
    }

    // Place each downloaded rectangle in the same Mercator space as the GPS lines.
    // Keep detail layers out of the DOM until their area enters the viewport.
    setAtlas(packs) {
      this.drawing.querySelectorAll("[data-atlas],[data-map-labels]").forEach(node=>node.remove());
      const course=this.drawing.querySelector("[data-map-course]");
      this.drawing.querySelector('rect[fill="url(#grid)"]')?.remove();
      course.insertAdjacentHTML("beforebegin",'<g data-atlas></g><g data-map-labels></g>');
      this.atlas=packs.map(pack=>{
        const [west,south,east,north]=pack.bounds;
        const [x,y]=this.project.locate({lon:west,lat:north});
        const [right,bottom]=this.project.locate({lon:east,lat:south});
        const w=right-x,h=bottom-y;
        return {pack,x,y,w,h,labels:pack.labels.map(l=>({...l,x:x+w*l.x/pack.width,y:y+h*l.y/pack.height}))};
      }).filter(r=>r.w>0&&r.h>0).sort((a,b)=>b.w*b.h-a.w*a.h);
      this.labelView=null;
      this.update();
    }

    drawAtlas(x,y,width,height) {
      const host=this.drawing.querySelector("[data-atlas]");
      const names=[],seen=new Set();
      for(const r of this.atlas) {
        const {pack}=r;
        const visible=r.x<x+width && r.y<y+height && r.x+r.w>x && r.y+r.h>y;
        const detail=!visible?0:r.w/width<.14?1:2;
        if(detail!==r.detail) {
          r.node?.remove();
          r.detail=detail;
          if(!detail) {r.node=null;continue;}
          const node=r.node=document.createElementNS("http://www.w3.org/2000/svg","svg");
          for(const [key,value] of Object.entries({x:r.x,y:r.y,width:r.w,height:r.h,
            viewBox:"0 0 "+pack.width+" "+pack.height,preserveAspectRatio:"none",overflow:"hidden"}))
            node.setAttribute(key,value);
          node.innerHTML='<image width="'+pack.width+'" height="'+pack.height+'" href="data:image/webp;base64,'+pack.relief+'"/>'+
            (detail===2?layerOrder.map(k=>pack.paths[k]?'<path class="map-'+k+'" d="'+pack.paths[k]+'"/>':"").join(""):"");
          host.append(node);
        }
        if(!visible) continue;
        for(const label of r.labels) {
          if(detail===1&&!label.major) continue;
          if(label.x<x||label.x>x+width||label.y<y||label.y>y+height) continue;
          const key=label.name+":"+Math.round(label.x/100)+":"+Math.round(label.y/100);
          if(!seen.has(key)){seen.add(key);names.push(label);}
        }
      }
      // Smaller, more detailed regions take precedence in overlapping areas.
      let next=null;
      for(let i=this.atlas.length-1;i>=0;i--){
        const node=this.atlas[i].node;
        if(!node) continue;
        if(node.nextSibling!==next) host.insertBefore(node,next);
        next=node;
      }
      return names;
    }

    detach() {
      this.atlas=null;
      cancelAnimationFrame(this.pendingFrame);
      this.pendingFrame = 0;
      this.replayDot = this.compareDot = this.scale = null;
      this.resizeObserver.disconnect();
      this.pointers.clear();
      this.drawing = null;
    }

    resize() {
      if (!this.drawing?.isConnected) return;
      const bounds = this.drawing.getBoundingClientRect();
      if (!bounds.width || !bounds.height) return;
      const ratio = bounds.width / bounds.height;
      if (ratio !== this.ratio || this.needsFit) {
        this.fit = frameFor(this.framePoints, this.pack, ratio);
        if (this.needsFit) this.camera = { ...this.fit };
        else this.camera.y += (this.camera.width / this.ratio - this.camera.width / ratio) / 2;
        this.ratio = ratio;
        this.needsFit = false;
      }
      this.update();
    }

    zoom(factor, x, y) {
      if (!this.drawing) return;
      const bounds = this.drawing.getBoundingClientRect();
      if (!bounds.width || !bounds.height) return;
      const before = this.camera.width;
      const max = this.pack ? Math.max(this.pack.width, this.pack.height * this.ratio) * 1.7 : Math.max(1000, this.fit.width * 4);
      const after = Math.max(closestViewMeters / this.units, Math.min(max, before * factor));
      this.camera.x += (before - after) * (x ?? bounds.width / 2) / bounds.width;
      this.camera.y += (before - after) * (y ?? bounds.height / 2) / bounds.width;
      this.camera.width = after;
      this.scheduleUpdate();
    }

    focusSkiTrack(track) {
      const points = track.segments.flatMap(segment => segment.coordinates)
        .filter(([x, y]) => x >= 0 && y >= 0 && x <= this.pack.width && y <= this.pack.height);
      if (!points.length) return;
      this.camera = frameFor(points, this.pack, this.ratio);
      this.update();
    }

    reset() {
      this.camera = { ...this.fit };
      this.update();
    }

    update() {
      const { x, y, width } = this.camera;
      const height = width / this.ratio;
      const viewBox = [x, y, width, height].join(" ");
      if (this.drawing.getAttribute("viewBox") !== viewBox) this.drawing.setAttribute("viewBox", viewBox);
      const scaleAtTarget = width * .235 * this.units;
      const scale = formatScale(scaleAtTarget, this.imperial);
      this.scale.querySelector("span").textContent = scale.label;
      this.scale.style.width = (scale.width * 23.5) + "%";
      const labels = this.drawing.querySelector("[data-map-labels]");
      if (labels && this.labelView !== viewBox) {
        const boxes = [];
        const symbols = this.drawing.querySelector("[data-ski-decorations]");
        if (symbols) symbols.innerHTML = SkiMaps.decorations(this.ski.network, x, y, width, height, this.ski.chosen, boxes);
        labels.innerHTML = this.labels(width, height, boxes, this.atlas ? this.drawAtlas(x,y,width,height) : this.pack.labels);
        this.labelView = viewBox;
      }
      const marks = this.drawing.querySelector("[data-route-marks]");
      if (marks) {
        const [sx, sy] = marks.dataset.start.split(",").map(Number);
        const [ex, ey] = marks.dataset.end.split(",").map(Number);
        const r = width / 75;
        const locations = [];
        const numbered = this.markers.map(marker => {
          const [mx, my] = this.project.locate(marker.point);
          if (!Number.isFinite(mx) || !Number.isFinite(my) || mx < x || mx > x + width || my < y || my > y + height) return "";
          const caption = marker.kind === "label";
          const half = caption ? r * Math.max(2.1, marker.label.length * .46) : r * (marker.kind === "lift" ? 2.4 : 1.65);
          const positions = caption ? [[0, 0], [0, -3.2], [0, 3.2], [-3.6, 0], [3.6, 0]] : [[0, 0]];
          const placement = positions.find(([dx, dy]) => {
            const cx = mx + dx * r, cy = my + dy * r;
            const box = [cx - half - r * .38, cy - r * 1.55, cx + half + r * .38, cy + r * 1.55];
            if (caption && (box[0] < x || box[1] < y || box[2] > x + width || box[3] > y + height)) return false;
            if (locations.some(other => box[0] < other[2] && box[2] > other[0] && box[1] < other[3] && box[3] > other[1])) return false;
            locations.push(box);
            return true;
          });
          if (!placement) return "";
          const attrs = !caption && this.interactiveMarkers
            ? ' role="button" tabindex="0" aria-label="' + escape(marker.name) + '" data-map-trip="' + marker.index + '"' : "";
          const path = marker.kind === "lift"
            ? '<rect x="' + (mx - half) + '" y="' + (my - r * 1.55) + '" width="' + (half * 2) + '" height="' + (r * 3.1) +
              '" rx="' + (r * .7) + '"/><path class="map-lift-glyph" d="M1 3l10-2M6 2v3M4 5v5h6M5 8h4l1 3" transform="translate(' +
              (mx - 1.95 * r) + ' ' + (my - 1.03 * r) + ') scale(' + r / 5.8 + ')"/>' : caption ? "" :
              '<circle cx="' + mx + '" cy="' + my + '" r="' + (r * 1.55) + '"/>';
          const textX = mx + r * (marker.kind === "lift" ? .78 : placement[0]);
          const textY = my + r * placement[1];
          const displaced = caption && (placement[0] || placement[1]);
          const leader = displaced ? '<line class="map-label-leader" x1="' + mx + '" y1="' + my +
            '" x2="' + textX + '" y2="' + textY + '"/>' : "";
          return '<g class="map-marker ' + marker.kind + '"' + attrs + '>' + path + leader + '<text x="' + textX +
            '" y="' + textY + '" font-size="' + (r * (caption ? 1.55 : 1.85)) +
            '" dominant-baseline="central" text-anchor="middle" stroke-width="' + (r * .62) + '">' + escape(marker.label) + '</text></g>';
        }).join("");
        marks.innerHTML = '<circle class="map-start" cx="' + sx + '" cy="' + sy + '" r="' + r + '"/>' +
          '<circle class="map-end" cx="' + ex + '" cy="' + ey + '" r="' + r + '"/>' + numbered;
      }
      this.showReplay(this.replayPoint, this.comparisonPoint);
    }

    setMarkers(markers) {
      this.markers = markers;
      if (this.drawing?.isConnected) this.update();
    }

    centerReplay() {
      const point = this.replayPoint ?? this.comparisonPoint;
      if (!point || !this.hasOverlay) return;
      const [x, y] = this.project.locate(point);
      this.camera.x = x - this.camera.width / 2;
      this.camera.y = y - this.camera.width / (2 * this.ratio);
      this.update();
    }

    showReplay(point, comparison = null) {
      this.replayPoint = point;
      this.comparisonPoint = comparison;
      this.placeMarker(this.replayDot, point, 51);
      this.placeMarker(this.compareDot, comparison, 65);
    }

    placeMarker(dot, point, size) {
      if (!dot) return;
      dot.setAttribute("visibility", point && this.hasOverlay ? "visible" : "hidden");
      if (point && this.hasOverlay) {
        const [x, y] = this.project.locate(point);
        dot.setAttribute("cx", x);
        dot.setAttribute("cy", y);
        dot.setAttribute("r", this.camera.width / size);
      }
    }

    labels(width, height, boxes = [], source = this.pack.labels) {
      const { x, y } = this.camera;
      const unit = width / 350;
      const locations = source.filter(label => label.x > x + 24 * unit && label.y > y + 23 * unit
        && label.x < x + width - 24 * unit && label.y < y + height - 23 * unit);
      const priority = item => item.major ? 0 : item.kind === "peak" && item.height ? 1 :
        item.kind === "place" ? 2 : 3;
      const center = item => Math.hypot(item.x-x-width/2,item.y-y-height/2);
      locations.sort((a,b) => priority(a)-priority(b) ||
        (a.kind==="peak" && b.kind==="peak" ? Number(b.height)-Number(a.height) : 0) || center(a)-center(b));
      // Leave space for the compass, zoom buttons and scale bar.
      boxes.push([x+width-55*unit,y,x+width,y+195*unit],[x,y+height-40*unit,x+100*unit,y+height]);
      const visible = [];
      for (const item of locations) {
        const size = (item.major ? 13 : item.kind === "place" ? 11 : 10) * unit;
        const glyph = item.kind === "peak" ? "▲" : item.kind === "hut" ? "▪" : "•";
        const elevation = typeof item.height === "string" && /^[0-9., ]{1,10}$/.test(item.height) ? " " + (this.imperial && Number.isFinite(+item.height) ? Math.round(+item.height*3.28084)+" ft" : item.height+" m") : "";
        const name = item.name.length > 32 ? item.name.slice(0, 31) + "…" : item.name;
        const caption = glyph + " " + name + elevation;
        const radius = Math.max(19 * unit, caption.length * size * .33);
        const labelX = Math.min(x + width - radius - 7 * unit, Math.max(x + radius + 7 * unit, item.x));
        const baseline = [item.y,item.y-size*1.35,item.y+size*1.35].find(by => {
          const box = [labelX-radius,by-size*1.15,labelX+radius,by+size*.5];
          if (boxes.some(other => box[0] < other[2] && box[2] > other[0] && box[1] < other[3] && box[3] > other[1])) return false;
          boxes.push(box);
          return true;
        });
        if (baseline == null) continue;
        visible.push('<text class="map-label map-label-' + item.kind + '" text-anchor="middle" x="' + labelX + '" y="' + baseline +
          '" font-size="' + size + '" stroke-width="' + 2.4 * unit + '">' + escape(caption) + '</text>');
      }
      return visible.join("");
    }
  }

  return { Viewport, descentLinks, validate, escape, speedBands, routeColors, projection };
})();
