"use strict";

const SkiMaps = (() => {
  const kinds = ["piste", "connection", "lift"];
  const colors = {
    novice: "#197746", easy: "#1869c9", intermediate: "#c43439",
    advanced: "#252c39", expert: "#252c39", freeride: "#a06513",
    piste: "#51707d", connection: "#0f786f", lift: "#6d487c"
  };
  const names = { novice: "Novice", easy: "Easy", intermediate: "Intermediate",
    advanced: "Advanced", expert: "Expert", freeride: "Freeride" };
  const kindNames = { piste: "Piste", connection: "Connector", lift: "Lift" };
  const collator = new Intl.Collator(undefined, { numeric: true });

  function validate(tracks) {
    if (!Array.isArray(tracks)) return [];
    return tracks.slice(0, 2200).filter(track => track && kinds.includes(track.kind)
      && typeof track.path === "string" && track.path.length <= 40000
      && /^M-?\d{1,7}(?:\.\d{1,2})?,-?\d{1,7}(?:\.\d{1,2})?(?: -?\d{1,7}(?:\.\d{1,2})?,-?\d{1,7}(?:\.\d{1,2})?)+$/.test(track.path)
      && typeof track.ref === "string" && track.ref.length <= 60
      && typeof track.name === "string" && track.name.length <= 100
      && typeof track.difficulty === "string" && track.difficulty.length <= 24);
  }

  function browse(pack) {
    const groups = new Map();
    const nodes = new Map();
    for (const [index, track] of pack.skiTracks.entries()) {
      // Nearby resorts reuse numbers. Keep named pistes and difficulty variants distinct.
      const key = JSON.stringify([track.kind, track.ref, track.name, track.difficulty,
        track.ref || track.name ? null : index]);
      if (!groups.has(key)) groups.set(key, { ...track, segments: [] });
      const group = groups.get(key);
      const coordinates = track.path.slice(1).split(" ").map(point => point.split(",").map(Number));
      group.segments.push({ ...track, coordinates });
      coordinates.forEach(([x, y], i) => {
        if (x < 0 || y < 0 || x > pack.width || y > pack.height) return;
        const id = x + "," + y;
        if (!nodes.has(id)) nodes.set(id, { x, y, groups: new Set(), endpoint: false, station: false });
        const node = nodes.get(id);
        const endpoint = i === 0 || i === coordinates.length - 1;
        node.groups.add(key);
        node.endpoint ||= endpoint;
        node.station ||= endpoint && track.kind === "lift";
      });
    }
    const items = [...groups.values()].sort((a, b) => kinds.indexOf(a.kind) - kinds.indexOf(b.kind)
      || collator.compare(a.ref || a.name, b.ref || b.name));
    const junctions = [...nodes.values()].filter(node => node.station || (node.endpoint && node.groups.size > 1));
    return { items, junctions };
  }

  function color(track) {
    return (track.kind === "piste" && Object.hasOwn(names, track.difficulty) ? colors[track.difficulty] : colors[track.kind]);
  }

  function describe(track) {
    return [kindNames[track.kind] + (track.ref ? " " + track.ref : ""), track.name,
      Object.hasOwn(names, track.difficulty) ? names[track.difficulty] : ""].filter(Boolean).join(" · ");
  }

  function drawing(network, chosen) {
    const paths = network.items.flatMap((group, index) => group.segments.map(segment => {
      const cls = "ski-network-line ski-network-" + group.kind + (index === chosen ? " selected" : "");
      const element = '<path class="' + cls + '" d="' + segment.path + '"';
      return { casing: element + ' data-ski-casing=""/>',
        line: element + ' stroke="' + color(segment) + '"/>',
        hit: '<path class="ski-network-hit" data-ski-feature="' + index + '" d="' + segment.path + '"/>' };
    }));
    return paths.map(path => path.casing).join("") + paths.map(path => path.line).join("")
      + paths.map(path => path.hit).join("") + '<g data-ski-decorations></g>';
  }

  function decorations(network, x, y, width, height, chosen, boxes = []) {
    const unit = width / 350;
    const visible = ([px, py], padding) => px >= x + padding && px <= x + width - padding
      && py >= y + padding && py <= y + height - padding;
    const stations = network.junctions.filter(node => visible([node.x, node.y], 0));
    const occupied = [];
    const items = network.items.map((track, index) => ({ track, index }));
    if (items[chosen]) items.unshift(...items.splice(chosen, 1));
    const badges = items.flatMap(({ track, index }) => {
      const label = track.ref || (index === chosen ? track.name : "");
      if (!label) return [];
      const caption = label.length > 22 ? label.slice(0, 21) + "…" : label;
      const half = Math.max(12, caption.length * 3.65 + 6) * unit;
      const candidates = track.segments.flatMap(segment => {
        const points = segment.coordinates;
        return [.5, .25, .75].map(fraction => points[Math.round((points.length - 1) * fraction)]);
      });
      const point = candidates.find(([px, py]) => visible([px, py], half + 2 * unit)
        && occupied.every(([ox, oy, other]) => Math.abs(py - oy) > 24 * unit || Math.abs(px - ox) > half + other + 6 * unit));
      if (!point) return [];
      const [px, py] = point;
      occupied.push([px, py, half]);
      boxes.push([px-half-3*unit,py-11*unit,px+half+3*unit,py+11*unit]);
      return ['<g class="ski-network-badge" data-ski-feature="' + index + '"><rect x="' + (px - half)
        + '" y="' + (py - 9 * unit) + '" width="' + (2 * half) + '" height="' + (18 * unit)
        + '" rx="' + (5 * unit) + '" fill="' + color(track) + '"/><text x="' + px + '" y="' + py
        + '" font-size="' + 12 * unit + '">' + Terrain.escape(caption) + '</text></g>'];
    });
    return stations.map(node => '<circle class="ski-network-node' + (node.station ? ' station' : '') + '" cx="'
      + node.x + '" cy="' + node.y + '" r="' + (node.station ? 3.7 : 2.5) * unit + '"/>').join("") + badges.join("");
  }

  return { validate, browse, color, describe, drawing, decorations };
})();
