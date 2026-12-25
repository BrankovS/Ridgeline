const assert=require("node:assert/strict"),fs=require("fs"),vm=require("vm");
const {smartIntervals,advanceSmart}=vm.runInNewContext(fs.readFileSync("app/src/main/assets/smart-replay.js","utf8")+";({smartIntervals,advanceSmart})");
const pts=[{t:0,d:0},{t:1000,d:5,speed:5},...Array.from({length:35},(_,i)=>({t:2000+i*1000,d:5,speed:0})),
  {t:46000,d:35,mode:"lift"},{t:47000,d:44,speed:9},{t:147000,d:44,split:true}];
const spans=smartIntervals(pts);
assert.equal(advanceSmart(0,2000,spans),40000);
assert.equal(advanceSmart(0,4500,spans),47000);
assert.equal(advanceSmart(47000,1,spans),47001);
assert.equal(advanceSmart(0,2000,smartIntervals(pts.slice(0,20))),2000);
console.log("Smart replay preserves descent pace, skips long stops, accelerates lifts and retains unknown gaps.");
