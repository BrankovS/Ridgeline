const assert=require("node:assert/strict"),fs=require("fs"),vm=require("vm");
const read=name=>fs.readFileSync("app/src/main/assets/"+name+".js","utf8");
const {groupSlots,compareSlots,pisteGeometry}=vm.runInNewContext([read("route-review"),
  read("compare").split("function parseComparisonFile")[0],read("trips"),
  "({groupSlots,compareSlots,pisteGeometry})"].join("\n"),{
  validFix:p=>Number.isFinite(p.lat),Terrain:{projection:()=>({meters:1})},ground:(pack,x)=>x*.5
});
const route=Array.from({length:16},(_,i)=>({t:i*5000,lat:47,lon:10}));
const own=groupSlots(route,0,15);
assert.equal(compareSlots(own,own).together,75);
const gap=groupSlots(route.map((p,i)=>({...p,split:i===3})),0,15);
assert.equal(compareSlots(own,gap).overlap,70);
const later=groupSlots(route.map(p=>({...p,t:p.t+80000})),0,15);
assert.equal(compareSlots(own,later).overlap,0);
const far=groupSlots(route.map((p,i)=>({...p,lat:i>=5?47.003:47})),0,15);
assert.equal(compareSlots(own,far).splits.length,1);
const track={segments:[{coordinates:[[0,0],[200,0]]}]};
const g=pisteGeometry({dem:Array(141*141).fill(100)},track);
assert.equal(g.length,200);
assert.equal(g.drop,100);
assert.equal(g.profile[0].alt,100);
assert.equal(Math.round(g.pitch),27);
assert.equal(pisteGeometry({},track).pitch,null);
console.log("Time overlap, recording gaps, separation and piste profiles passed");
