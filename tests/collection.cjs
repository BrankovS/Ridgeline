const assert=require("node:assert/strict"),fs=require("fs"),vm=require("vm");
const code=["ski-journal","ranges","collection"].map(n=>fs.readFileSync("app/src/main/assets/"+n+".js","utf8")).join("\n");
const {badgeCollection,stampPrint,countryAt,skiRanges}=vm.runInNewContext(code+";({badgeCollection,stampPrint,countryAt,skiRanges})",{
  runCount:item=>item.runs,skiSeconds:item=>item.skiTime,measured:n=>n.toFixed(1)
});
assert.equal(countryAt(skiRanges,{lat:47.27,lon:9.877}),"Alps");
const places={days:[],countries:[],resorts:[],pistes:[],ranges:[],peaks:[]};
for(const key in places) places[key]=new Set();
const empty=badgeCollection([],places,{});
assert.equal(empty.length,25);
assert(empty.every(b=>b.glyph&&!b.earned));
const saved=[{ski:60000,descent:6000,runs:30, skiTime:3600},{ski:40000,descent:3000,runs:20,skiTime:1800}];
const result=badgeCollection(saved,places,{});
for(const title of ["Century tour","Everest","Lap counter"]) assert(result.find(b=>b.name===title).earned);
assert(!result.find(b=>b.name==="Full day").earned);
assert.notEqual(stampPrint("Resorts","Lech").lines,stampPrint("Resorts","Warth").lines);
console.log("25 badge goals, cumulative progress, stamps and range matching passed");
