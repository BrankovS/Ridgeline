const assert = require("node:assert/strict");
const fs = require("node:fs");
const terrain = require("node:vm").runInNewContext(
  fs.readFileSync("app/src/main/assets/terrain.js", "utf8") + ";Terrain",
  { ResizeObserver: class {}, icon: () => "" });
const viewport = new terrain.Viewport();
const points = Array.from({length: 10000}, (_, i) => ({
  lat: 47 + i / 100000, lon: 10, speed: i % 16,
  mode: i % 7 ? "ski" : "lift", split: i % 127 === 0
}));
const build = other => viewport.create(null, points, "test", false, [], true, false, other);
const paths = html => Array.from(html.matchAll(/class="route-line [^"]+" d="([^"]+)"/g), match => match[1]);
const segments = path => path.split("L").length - 1;
const drawn = paths(build(null));
assert.ok(drawn.length <= 8);
assert.equal(drawn.reduce((sum, path) => sum + segments(path), 0), points.length - 1);
assert.deepEqual(paths(build(points)).map(segments), [9999, 9999]);
assert.equal(points[127].split, true);
console.log("All 9999 route segments connected on single and comparison maps.");
const saved = colors => viewport.create(null, points, "saved", false, [], colors, false, null, null, true);
assert.deepEqual(paths(saved(true)), drawn);
assert.deepEqual(paths(saved(true)), drawn);
assert.deepEqual(paths(saved(false)), paths(viewport.create(null,points,"uncached",false,[],false,false)));
assert.deepEqual(paths(saved(true)), drawn);
console.log("Reused geometry and speed colour changes match uncached paths.");
