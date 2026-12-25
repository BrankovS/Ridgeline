const {chromium}=require("playwright"),assert=require("node:assert/strict");
(async()=>{
 const browser=await chromium.launch({executablePath:"/usr/bin/chromium",args:["--no-sandbox"]});
 try {
 const p=await browser.newPage({viewport:{width:390,height:844},isMobile:true,hasTouch:true});
 const errors=[];p.on("pageerror",e=>errors.push(e.message));p.setDefaultTimeout(15000);
 await p.goto("http://127.0.0.1:3132/#map");
 const click=s=>p.locator(s).first().click();
 await p.waitForSelector(".map-drawing");
 await click(".fine-position summary");
 await p.check("#smart-replay");
 await click("[data-action=replay-toggle]");
 await p.waitForTimeout(300);
 await click("[data-action=replay-toggle]");
 await click("[data-id=offline]");
 await click("[data-action=offline-manager]");
 await click("[data-action=offline-preview]");
 await p.waitForSelector("figure svg");
 await p.screenshot({path:"build/manager42.png"});
 await click("[data-action=offline-show]");
 await p.reload();
 await p.waitForSelector(".map-drawing");
 assert(await p.isChecked("#smart-replay"));
 assert.deepEqual(errors,[]);
 console.log("Offline manager and smart playback UI passed");
 }finally{await browser.close()}
})()
