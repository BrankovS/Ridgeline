const assert = require("node:assert/strict");
const fs = require("node:fs");
const review = require("node:vm").runInNewContext(
  fs.readFileSync("app/src/main/assets/route-review.js","utf8")+";RouteReview", {
    settings:{imperial:false}, measures:{height:[1],speed:[3.6]},
    unit: key=>key, value: v=>v, timeLabel: String
  });
function ride({pause=false, seconds=20, turn=false, offset=60}={}) {
  const path = [];
  let t = 100000, d = 0, alt = 1500, north = 0;
  for (let section=0; section<2; section++) {
    if (section) { t+=seconds*1000; alt+=20; north+=offset; }
    for (let i=0; i<=20; i++) {
      if (i) { t+=2000; d+=6; alt+=2; north+=turn && section ? -6 : 6; }
      path.push({lat:47+north/111195, lon:10, t, d, alt, mode:i?"lift":"ready",
        break:!!section&&!i, afterPause:!!section&&!i&&pause, liftConfirmed:i>=14});
    }
  }
  return review.route({path,metricsVersion:4});
}
const connectors = (p,axis="d",key="alt") =>
  (review.chart(p,key,axis,axis==="t").match(/class="profile-gap"/g)||[]).length;
const {parts,points}=ride();
assert.equal(parts.length,1);
assert.equal(parts[0].distance,240);
assert.equal(connectors(points),1);
for (const axis of ["d", "t"]) {
  const svg = review.chart(points,"alt",axis,axis==="t");
  const bridge = svg.match(/<path class="profile-gap"[^>]+>/)[0];
  const stroke = svg.match(/<polyline [^>]+? (fill="none"[^>]+?)\/>/)[1];
  assert.ok(bridge.includes(stroke));
  assert.doesNotMatch(bridge,/dasharray/);
  assert.doesNotMatch(svg,/gap-key|Dashed line/);
}
assert.equal(connectors(points,"t"),1);
assert.equal(connectors(points,"t","speed"),0);
assert.equal(review.at(points,150000).gap,true);
for (const options of [{seconds:31},{seconds:2400},{pause:true},{offset:1200}]) {
  const result=ride(options);
  assert.equal(result.parts.length,2);
  assert.equal(connectors(result.points),1);
  assert.equal(review.at(result.points,150000).gap,true);
}
assert.equal(ride({turn:true}).parts.length,2);
assert.equal(ride({offset:0}).parts.length,2);
for(const file of process.argv.slice(2)){
  const day=JSON.parse(fs.readFileSync(file,"utf8"));
  const {parts,points}=review.route(day);
  console.log(file, parts.filter(p=>p.kind==="ski").length,"runs",
    parts.filter(p=>p.kind==="lift").length,"rides",connectors(points),"visual joins");
}
console.log("Lift gap checks passed");
