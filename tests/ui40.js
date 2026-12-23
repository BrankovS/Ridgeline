const {chromium}=require("playwright");
const assert=require("node:assert/strict");
(async()=>{
 const browser=await chromium.launch({executablePath:process.env.CHROMIUM||"/usr/bin/chromium",args:["--no-sandbox"]});
 try {
 const p=await browser.newPage({viewport:{width:360,height:880},isMobile:true,hasTouch:true});
 const errors=[];p.on('pageerror',e=>{errors.push(e.message);console.error(e)});
 p.setDefaultTimeout(7500);
 await p.goto("http://127.0.0.1:3132/");
 const tap=s=>p.locator(s).first().click();
 await tap('[data-action="studio"]');
 await p.selectOption("#choose","2");await tap("#use");
 await p.reload();await p.waitForSelector(".deck svg");
 await p.screenshot({path:"build/classic.png"});
 await tap('[data-action="studio"]');
 for(const n of [2,3,4,1,5])await tap('[data-row="0"][data-op="'+n+'"]');
 await tap("#plus");await p.fill(".studio input","Mixed");await tap("#copy");
 await p.reload();await p.waitForSelector(".deck");await tap('[data-action="studio"]');
 assert.equal(await p.inputValue(".studio input"),"Mixed");
 p.on("dialog",d=>d.accept());await tap("#erase");
 for(const tab of ["track","settings","stats","sessions","map"]){
 await tap('[data-action="tab-'+tab+'"]');
 for(const f of await p.locator("main .fold-toggle").all()){await f.click();await f.click()}
 }
 await tap('[data-action="tab-sessions"]');
 await tap('[data-action="personal"]');
 await p.evaluate(()=>{
 let all=[];
 window.testForecast=path=>JSON.stringify({elapsed:100,total:200,descent:50,maxSpeed:10,runs:1});
 });
 const xml='<gpx><trk><trkseg>'+Array.from({length:120},(_,i)=>'<trkpt lat="'+(45+i*.00005)+'" lon="8"><time>'+new Date(1700000000000+1000*i).toISOString()+'</time></trkpt>').join("")+'</trkseg></trk></gpx>';
 assert(await p.evaluate(xml=>{
 const a=parsePersonal(xml,"test")[0].path;
 return a.length===120&&!combinePaths(a,a)&&combinePaths(a.slice(0,60),a).length===120
 },xml));
 assert.deepEqual(errors,[]);console.log("Passed")
 }finally{await browser.close()}
})()
