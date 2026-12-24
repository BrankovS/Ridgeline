const assert = require("node:assert/strict");
const fs = require("node:fs");
const { chromium } = require("playwright");
(async()=>{
  const browser = await chromium.launch({executablePath:"/usr/bin/chromium",args:["--no-sandbox"]});
  try {
    const page = await browser.newPage({viewport:{width:390,height:844},isMobile:true,hasTouch:true});
    const errors = [];
    page.on("pageerror", e=>errors.push(e.message));
    const pack = JSON.parse(fs.readFileSync("app/src/main/assets/maps/faschina.json"));
    await page.addInitScript(pack=>{
      const start = Date.parse("2026-12-22T11:00:00Z");
      const item = {id:"test-session",start,status:"finished",elapsed:1800,skiTime:400,runs:2,ski:1100,descent:620,maxSpeed:15,maxSlope:31,path:
        Array.from({length:71},(_,i)=>({t:start+i*3000,d:i*10,lat:47.27+i*.00009,lon:9.877,speed:5,
          alt:(i<=30)?1960-i*4:(i<=40)?1840+(i-30)*8:1920-(i-40)*4,mode:i===0?"ready":"flat"}))};
      const [west,south,east,north]=pack.bounds;
      const my=lat=>Math.asinh(Math.tan(lat*Math.PI/180));
      const coordinate=p=>[((p.lon-west)/(east-west)*pack.width).toFixed(2),((my(north)-my(p.lat))/(my(north)-my(south))*pack.height).toFixed(2)];
      pack.skiTracks=[{kind:"lift",ref:"23A",name:"Test slope",difficulty:"easy",path:"M"+coordinate(item.path[0]).join(",")+" "+coordinate(item.path.at(-1)).join(",")}];
      window.Ridgeline = {correctSection:(...args)=>{window.saved=args;return true},snapshot:()=>"{}",history:()=>JSON.stringify([item]),session:()=>JSON.stringify(item),
        sessionVideos:()=>"[]",mapCatalog:()=>"[]",mapPack:()=>JSON.stringify(pack),
        editRuns:(id,payload)=>{ const ranges=JSON.parse(payload);
          if (ranges.length) item.runRanges=ranges; else delete item.runRanges;
          return id===item.id;
        }};
    },pack);
    await page.goto("http://127.0.0.1:3132/",{waitUntil:"networkidle"});
    const button = name=>page.getByRole("button",{name,exact:true});
    const nav = name=>page.getByRole("navigation").getByRole("button",{name,exact:true});
    page.setDefaultTimeout(12000);
    page.on("pageerror",console.log);
    await nav("Sessions").click();
    await page.locator('[data-action="session"]').first().click();
    await page.locator("[data-id=tools]").click();
    await button("Check lifts").click();
    await page.waitForSelector("#rides button");
    page.on("dialog",d=>d.accept());
    await page.locator("#rides button").first().click();
    const saved=await page.evaluate(()=>window.saved);
    assert.equal(saved[1],"lift");
    assert.equal(saved[3]-saved[2],30000);
    assert.deepEqual(errors,[]);
    console.log("Mapped ascent confirmation passed");
  } finally {await browser.close()}
})()
