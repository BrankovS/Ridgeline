const assert=require("node:assert/strict"),fs=require("fs"),vm=require("vm");
const scripts=["terrain","world","ski-journal"].map(f=>fs.readFileSync("app/src/main/assets/"+f+".js","utf8"));
const {Terrain,turnsForRun,countryAt,world}=vm.runInNewContext(scripts.join("\n")+
  ";({Terrain,turnsForRun,countryAt,world:window.skiCountries})",{window:{},validFix:p=>!!p});
assert.equal(countryAt(world,{lat:47.27,lon:9.877}),"Austria");
assert.equal(countryAt(world,{lat:46.82,lon:9.84}),"Switzerland");
const route=Array.from({length:10},(_,i)=>({mode:i===4||i===5?"flat":"ski",lat:47+i*.0001,lon:10,t:i*2000,d:i*11,alt:2020-i*2,speed:5.5}));
const json=JSON.stringify(route);
assert.deepEqual([...Terrain.descentLinks(route)],[0,0,0,0,1,1,0,0,0,0]);
assert.equal(JSON.stringify(route),json);
for (const variant of [{split:true},{mode:"lift"},{alt:2070}]) {
 const changed=structuredClone(route);
 Object.assign(changed[4],variant);
 assert.equal(Terrain.descentLinks(changed).some(Boolean),false);
}
const stopped=structuredClone(route);
for(const i of [4,5]) Object.assign(stopped[i],{lat:stopped[3].lat,d:33,speed:0});
assert.equal(Terrain.descentLinks(stopped).some(Boolean),false);
const segment={from:0,to:9};
assert.equal(turnsForRun(route,segment).length,0);
for(const sign of [-1,1]){
 const arc=route.map((p,i)=>({...p,mode:"ski",g:1.2,lat:47+50*Math.sin(.22*i)/111195,
  lon:10-sign*50*Math.cos(.22*i)/75850}));
 const turns=turnsForRun(arc,segment);
 assert.equal(turns.length,1);assert.equal(turns[0].side,sign===1?"Right":"Left");
 assert.ok(Math.abs(turns[0].radius-50)<2);assert.equal(turns[0].g,1.2);
}
console.log("Passed downhill links, stops, gaps, climbs, country lookup and known 50 m turns");

const {timelineRows,SkiProfile}=vm.runInNewContext(scripts[2]+";({timelineRows,SkiProfile})",{
  validFix:()=>true,tripName:t=>t.kind,gradeRank:new Map([["easy",1]]),
  settings:{imperial:false},measured:String,tripField:(k,v)=>k+" "+v
});
const noon=new Date(2026,11,22,12).getTime();
const stops=Array.from({length:92},(_,i)=>({t:noon+i*10000,d:0,speed:0,mode:"flat"}));
assert.equal(timelineRows(stops,[],new Map())[0].kind,"Possible lunch stop");
stops[35].split=true;
assert.deepEqual(Array.from(timelineRows(stops,[],new Map()),r=>r.kind),["Break","Gap","Break"]);
const lift={kind:"lift",from:5,to:8};
const queue=timelineRows(stops.slice(0,9).map((p,i)=>i>5?{...p,mode:"lift"}:p),[lift],new Map([[lift,{wait:30}]]));
assert.equal(queue[1].kind,"Estimated queue");
assert.equal(queue[1].end.t-queue[1].start.t,30000);
const profile=new SkiProfile();
for(let i=0;i<3;i++) profile.add(route,{from:0,to:9},{pistes:[[{difficulty:"easy"},{distance:75}]]});
assert.match(profile.card(),/Consistency 100%/);
assert.match(profile.card(),/Most skied Blue/);
console.log("Timeline and DNA passed");
