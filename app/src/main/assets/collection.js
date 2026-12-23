"use strict";
const recordGoals = [
    ["Speed club", "speed", "speed", 50 / 3.6, "speed", "#88dfff"],
    ["Steep terrain", "slope", "slope", 30, "slope", "#f7bd83"],
    ["Big drop", "vertical", "mountain", 500, "height", "#bcb0ff"],
    ["Long descent", "distance", "distance", 5000, "distance", "#78e4bc"],
    ["Double digits", "runs", "runs", 10, null, "#ffadc9"]
  ];
function badgeCollection(entries,places,records) {
  const badges=[];
  function add(name,glyph,current,goal,label,measure,tint="#82dfce"){
    const format=v=>measure?measured(v,measure):String(Math.floor(v));
    const near=current<goal&&format(current)===format(goal);
    badges.push({name,glyph,current,goal,label,earned:current>=goal,tint,
      progress:near?"Under "+format(goal):format(Math.min(current,goal))+" / "+format(goal)});
  }
  const descriptions={speed:"Peak speed",slope:"Pitch in degrees",vertical:"Vertical in one run",distance:"Single run",runs:"Runs in one day"};
  for(const [name,key,glyph,goal,unit,tint] of recordGoals)
    add(name,glyph,records[key]?.amount||0,goal,descriptions[key],unit==="slope"?null:unit,tint);
  const sum=f=>entries.reduce((total,e)=>total+(f(e)||0),0);
  const distance=sum(e=>e.ski),vertical=sum(e=>e.descent),runs=sum(runCount);
  const travel=(name,icon,group,goal,label)=>add(name,icon,places[group].size,goal,label,null,"#ffcf89");
  travel("First tracks","snow","days",1,"Ski days");
  travel("Across borders","map","countries",2,"Countries");
  travel("Resort hopper","gps","resorts",3,"Resorts");
  travel("Peak spotter","mountain","peaks",1,"Nearby peaks");
  travel("Ten pistes","runs","pistes",10,"Distinct pistes");
  travel("Range finder","ski","ranges",2,"Mountain ranges");
  travel("Frequent flyer","map","countries",5,"Countries");
  travel("Trail collector","distance","pistes",50,"Distinct pistes");
  travel("Week on snow","sessions","days",7,"Ski days");
  travel("Winter regular","snow","days",30,"Ski days");
  add("Everest","mountain",vertical,8848.86,"Cumulative descent","height");
  add("Ten Everests","vertical",vertical,88488.6,"Cumulative descent","height");
  add("Marathon","distance",distance,42195,"Downhill distance","distance");
  add("Century tour","map",distance,100000,"Downhill distance","distance");
  add("Thousand club","gps",distance,1000000,"Downhill distance","distance");
  add("Lap counter","runs",runs,50,"Downhill runs");
  add("Five hundred","stats",runs,500,"Downhill runs");
  add("Full day","clock",sum(skiSeconds)/3600,24,"Moving ski hours");
  add("Endurance","timer",(records.duration?.amount||0)/3600,3,"Moving ski hours in a day");
  add("High altitude","slope",entries.reduce((v,e)=>Math.max(v,e.maxAlt||0),0),3000,"Highest altitude","height");
  return badges;
}

function showCollection(badges,holiday){
  const count=badges.filter(b=>b.earned).length;
  reviewDialog("Badge collection",'<p>'+count+' of '+badges.length+' earned · '+Terrain.escape(holiday||'All saved ski days')+'</p>'+
    '<div class="stats-switch badge-tabs">'+["All","Earned","Locked"].map((label,i)=>'<button aria-pressed="'+(!i)+'">'+label+'</button>').join("")+'</div>'+
    '<div class="badge-list"></div><p class="page-copy">Resort, piste and peak matches use downloaded maps. Progress updates when you edit or delete sessions.</p>');
  const tabs=[...dialog.querySelectorAll(".badge-tabs button")];
  const list=dialog.querySelector(".badge-list");
  function paint(i){
    tabs.forEach((tab,k)=>tab.setAttribute("aria-pressed",k===i));
    list.innerHTML=badges.filter(b=>!i||b.earned===(i===1)).map(b=>
      '<article class="badge-row '+(b.earned?"earned":"locked")+'"><span class="medal" style="--metal:'+(b.earned?b.tint:"var(--muted)")+'">'+icon(b.glyph)+
      '</span><div><strong>'+b.name+'</strong><small>'+b.label+' · '+b.progress+'</small>'+
      '<progress max="'+b.goal+'" value="'+Math.min(b.goal,b.current)+'" aria-label="'+b.name+'"></progress></div><small>'+
      (b.earned?"Earned":"Locked")+'</small></article>').join("")||'<p>'+(i===1?"Record your first ski day to earn a badge.":"All badges earned.")+'</p>';
  }
  tabs.forEach((tab,i)=>tab.onclick=()=>paint(i));
  paint(0);
}

// A repeatable miniature mountain print for each location. The motif identifies
// the stamp category. The skyline is decorative, not a measured silhouette.
function stampPrint(kind,name){
  let seed=17;
  for(const c of kind+name) seed=(Math.imul(seed,31)+c.charCodeAt(0))>>>0;
  const ink=["#185c58","#893e33","#344b83","#693965","#325637"][seed%5];
  const a=18+seed%11,b=44+(seed>>>6)%12,d=72+(seed>>>12)%10;
  const motif=kind==="Countries"?'M12 30V6l14 3-14 5':
    kind==="Resorts"?'M3 11L93 1M71 4v6m-7 0h14l2 10H62zM71 10v10':
    kind==="Pistes"?'M42 35Q63 38 44 41T54 47':'M13 18V4M6 11h14M8 6l10 10M8 16 18 6';
  const lines='M2 34L'+a+' 15 38 29 '+b+' 7 66 26 '+d+' 16 94 34Z M'+(b-7)+' 18l7-3 5 5 4-2 M10 39h21 M65 39h21 '+motif;
  return {ink,lines,svg:'<svg viewBox="0 0 96 48" aria-hidden="true"><path fill="none" stroke="'+ink+'" stroke-width="2.4" stroke-linejoin="round" d="'+lines+'"/></svg>'};
}

function sharePassport(data){
  const canvas=document.createElement("canvas");
  canvas.width=1440;canvas.height=1800;
  const c=canvas.getContext("2d"),gold="#edcf94",ink="#133f41",paper="#faf0d7";
  function write(text,y,size,color=gold,x=720,width=1220,font="sans-serif"){
    c.fillStyle=color;c.textAlign="center";c.font="600 "+size+"px "+font;c.fillText(text,x,y,width);
  }
  const bg=c.createLinearGradient(0,0,1440,1800);
  bg.addColorStop(0,"#245951");bg.addColorStop(1,"#071f2c");
  c.fillStyle=bg;c.fillRect(0,0,1440,1800);
  c.strokeStyle=gold;c.lineWidth=3;c.strokeRect(45,45,1350,1710);c.strokeRect(57,57,1326,1686);
  write("R I D G E L I N E     /     A L P I N E   S E R I E S",165,34);
  c.save();c.translate(480,224);c.scale(5,5);c.lineWidth=1;
  c.stroke(new Path2D(stampPrint("Ranges","Ridgeline").lines));c.restore();
  write("SKI PASSPORT",565,112,gold,720,1200,"serif");
  write(data.style,652,54,paper);
  data.counts.forEach(([n,k],i)=>{
    write(n,835,90,gold,310+i*410,370,"serif");
    write(k.toUpperCase(),895,34,paper,310+i*410,367);
  });
  c.fillStyle=paper;c.fillRect(100,985,1240,635);
  write("FIRST TRACKS   ·   "+formatDate(data.firstDay),1080,37,ink);
  const stamps=data.stamps.slice(0,3);
  stamps.forEach(([kind,name,visit],i)=>{
    const art=stampPrint(kind,name);
    c.save();c.translate(720+(i-(stamps.length-1)/2)*385,1350);c.rotate(i%2?.06:-.06);
    c.strokeStyle=art.ink;c.lineWidth=5;c.strokeRect(-175,-184,350,368);c.lineWidth=2;c.strokeRect(-165,-174,330,348);
    write(kind.toUpperCase(),-118,25,art.ink,0,304);
    c.save();c.translate(-115,-90);c.scale(2.4,2.4);c.lineWidth=2;c.stroke(new Path2D(art.lines));c.restore();
    write(name,85,40,art.ink,0,300,"serif");write(formatDate(visit.start),142,28,art.ink,0,300);c.restore();
  });
  if(!stamps.length) write("First tracks",1370,72,ink);
  write(data.earned+" BADGES EARNED",1710,36);
  const url=canvas.toDataURL("image/png");
  if(android?.shareSummary) android.shareSummary(url.split(",")[1]);
  else {const link=document.createElement("a");link.download="ridgeline-passport.png";link.href=url;link.click();}
}
