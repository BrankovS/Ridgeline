"use strict";

// Intervals are disjoint, in source time. Unknown GPS gaps are not stops.
function smartIntervals(points) {
  const spans=[];
  let rest=null;
  function add(from,to,rate) {
    const last=spans.at(-1);
    if(last && last.to===from && last.rate===rate) last.to=to;
    else spans.push({from,to,rate});
  }
  function finish() {
    if(rest && rest.to-rest.from>=30000) add(rest.from,rest.to,Infinity);
    rest=null;
  }
  for(let i=1;i<points.length;i++){
    const a=points[i-1],b=points[i],dt=b.t-a.t;
    if(!b.split && b.mode!=="lift" && (b.speed??0)<.8 && b.d-a.d<=dt*.0008){
      if(!rest)rest={from:a.t};
      rest.to=b.t;
      continue;
    }
    finish();
    if(b.afterPause && dt>=30000)add(a.t,b.t,Infinity);
    else if(!b.split && b.mode==="lift")add(a.t,b.t,4);
  }
  finish();
  return spans;
}
function advanceSmart(time,budget,spans) {
  for(const s of spans){
    if(time>=s.to)continue;
    if(time<s.from){
      if(time+budget<s.from)break;
      budget-=s.from-time;
      time=s.from;
    }
    const cost=(s.to-time)/s.rate;
    if(budget<cost)return time+budget*s.rate;
    budget-=cost;
    time=s.to;
  }
  return time+budget;
}
