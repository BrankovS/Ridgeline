const fs = require("node:fs"), assert = require("node:assert/strict");
const review = require("node:vm").runInNewContext(fs.readFileSync("app/src/main/assets/route-review.js","utf8")+";RouteReview");
for (const line of fs.readFileSync(0,"utf8").trim().split("\n")) {
  const day = JSON.parse(line);
  const {parts} = review.route(day);
  console.log(parts.map(t=>[t.kind,t.number,Math.round(t.distance),Math.round(t.vertical)]));
  assert.equal(parts.map(t=>t.kind).join(","), "ski,lift,ski,lift,ski");
  assert.ok(parts[1].distance >= 175 && parts[1].vertical < 25);
}
