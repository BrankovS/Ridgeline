const assert=require("node:assert/strict"),{chromium}=require("playwright");
(async()=>{
 const browser=await chromium.launch({executablePath:process.env.CHROMIUM||"/usr/bin/chromium",args:["--no-sandbox"]});
 try{
 const p=await browser.newPage();
 await p.goto("http://127.0.0.1:3132/");
 const result=await p.evaluate(()=>{
 const base=Date.parse("2024-01-01T23:59:58Z");
 const pt=(i,lat=45+i*.00005,time=new Date(base+i*1000).toISOString())=>'<trkpt lat="'+lat+'" lon="8"><time>'+time+'</time></trkpt>';
 const seg=s=>'<trkseg>'+s+'</trkseg>';
 const track=s=>'<trk>'+s+'</trk>';
 const parse=s=>parsePersonal('<gpx xmlns="http://www.topografix.com/GPX/1/1">'+s+'</gpx>',"test");
 const jobs=parse(track(seg(pt(2)+pt(1)+pt(3)+pt(3))+seg(pt(10)+pt(11)))+track(seg(pt(1)+pt(2,45,""))));
 let malformed=false;try{parsePersonal("<broken","test")}catch{malformed=true}
 const filtered=parse(track(seg(pt(0)+pt(1)+pt(2,49)+pt(3)+pt(4,100)+pt(5))))[0];
 const a=Array.from({length:5000},(_,i)=>pt(i));const start=performance.now();
 const big=parse(track(seg(a.join(""))))[0];
 const left=big.path.slice(0,30),right=big.path.slice(60,100);
 const merged=combinePaths([...left,...right],big.path.slice(15,80));
 return [jobs.length,jobs[0].path.length,jobs[0].path[0].t===base+1000,jobs[0].path[3].break,!!jobs[1].error,malformed,filtered.skipped,big.path.length,merged.length,Math.round(performance.now()-start)]
 });
 console.log("5k points including overlap check, ms",result.pop());
 assert.deepEqual(result,[2,5,true,true,true,true,2,5000,100]);console.log("GPX edge cases passed")
 }finally{await browser.close()}
})()
