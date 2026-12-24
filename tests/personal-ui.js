const assert=require("node:assert/strict"),{chromium}=require("playwright");
(async()=>{
 const browser=await chromium.launch({executablePath:process.env.CHROMIUM||"/usr/bin/chromium",args:["--no-sandbox"]});
 try{
 const page=await browser.newPage({viewport:{width:360,height:900},isMobile:true,hasTouch:true});
 const errors=[];
 page.on("pageerror",e=>{errors.push(e.message);console.error(e)});
 page.setDefaultTimeout(9000);
 await page.addInitScript(()=>{
 const all=JSON.parse(localStorage.test||"[]");
 const calc=path=>({status:"finished",path,start:path[0].t,runs:1,elapsed:path.length,total:path.length*5,descent:100,climb:0,up:0,ski:path.length*5,maxSpeed:5});
 window.Ridgeline={snapshot:()=>"{}",mapCatalog:()=>"[]",sessionVideos:()=>"[]",
 trimSource:id=>JSON.stringify(all.find(o=>o.id===id)),trimSession:()=>true,correctSection:()=>true,history:()=>JSON.stringify(all),session:id=>JSON.stringify(all.find(o=>o.id===id)),forecast:p=>JSON.stringify(calc(JSON.parse(p))),
 personal:(id,expected,hash,label,payload)=>{
 const old=all.find(h=>h.id===id);
 if(!payload)all.splice(all.indexOf(old),1,old.priorSession);
 else{
 const item={...calc(JSON.parse(payload).map((p,i)=>({...p,d:i*5,mode:"ski"}))),activityName:label,id:id||"s"+all.length,imports:[...old?.imports||[],hash],priorSession:old};
 if(id)all.splice(all.indexOf(old),1,item);else all.push(item)
 }
 localStorage.test=JSON.stringify(all);return true
 }}
 });
 await page.goto("http://127.0.0.1:3132/");
 const tap=s=>page.locator(s).first().click(),action=s=>tap('[data-action="'+s+'"]');
 const file=(offset,name="trip.gpx")=>({name,mimeType:"application/gpx+xml",buffer:Buffer.from('<gpx><trk><trkseg>'+Array.from({length:100},(_,i)=>'<trkpt lat="'+(45+i*.00005)+'" lon="8"><time>'+new Date(1700000000000+1000*(offset+i)).toISOString()+'</time><ele>'+(2000-i)+'</ele></trkpt>').join("")+'</trkseg></trk></gpx>')});
 const pick=async files=>{if(await page.locator("[data-id=tools][aria-expanded=false]").count())await tap("[data-id=tools]");await action("personal");await page.setInputFiles('input[type=file]',files)};
 page.on("dialog",d=>d.accept());
 await action("tab-sessions");await pick([file(0),file(0,"repeat.gpx")]);await tap("#queue .primary");
 await page.getByText(/Duplicate skipped/).waitFor();await tap("#queue .primary");
 await pick([file(200)]);await tap("#queue .primary");await tap("#queue .primary");
 const count=()=>page.evaluate(()=>JSON.parse(localStorage.test)[0].path.length);
 assert.equal(await count(),200);
 await action("undo-import");assert.equal(await count(),100);
 await page.reload();await action("tab-sessions");await action("session");
 assert.equal(await count(),100);
 await tap("[data-id=tools]");await action("verify-lifts");await action("close");
 await tap("[data-id=metrics]");await action("review-charts");
 await tap('dialog [data-ms="10000"]');assert.match(await page.locator("[data-chart-time]").innerText(),/00:00:10/);await action("close");
 await tap("[data-id=analysis]");
 for(const a of ["day-timeline","repeat-runs","edit-section","trim-open"]){
   await action(a);await page.waitForSelector("dialog[open]");
   if(a==="trim-open"){
     await tap("dialog .review-links button:nth-child(2)");
     assert.equal(await page.inputValue("#trim-start"),"1");
     await page.screenshot({path:"build/trim40.png"});
   }
   await action("close")
 }
 await action("tab-stats");await action("season-film");await tap("#film button");await action("close");
 await page.evaluate(()=>{const path=RouteReview.route(openSession(history[0])).points;ghost({rows:[1,2].map(n=>({start:path[0].t,path:path.map(p=>({...p,t:p.t*n})),number:n,seconds:100*n}))})});
 await tap("#race button");await page.waitForTimeout(500);await action("close");
 assert.deepEqual(errors,[]);console.log("Personal GPX browser flow, ghost and season passed");
 }finally{await browser.close()}
})()
