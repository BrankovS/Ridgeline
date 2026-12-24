const assert=require("node:assert/strict"),{chromium}=require("playwright");
(async()=>{
 const browser=await chromium.launch({executablePath:process.env.CHROMIUM||"/usr/bin/chromium",args:["--no-sandbox"]});
 try {
 const page=await browser.newPage({viewport:{width:390,height:844},isMobile:true,hasTouch:true,locale:"nl-NL"});
 const errors=[];page.on("pageerror",e=>errors.push(e.message));page.setDefaultTimeout(15000);
 await page.addInitScript(()=>{window.Ridgeline={snapshot:()=>"{}",history:()=>"[]",syncDisplaySettings:s=>window.payload=JSON.parse(s)}});
 await page.goto("http://127.0.0.1:3132/");
 const click=s=>page.locator(s).first().click(),action=a=>click('[data-action="'+a+'"]:visible'),nav=a=>click('nav [data-action=tab-'+a+']');
 const shot=async n=>{await page.waitForTimeout(330);await page.screenshot({path:"build/"+n+"415.png"})};
 await action("tour-start");await shot("tour");
 assert.equal(await page.locator(".tour").getAttribute("lang"),"nl");
 await action("tour-next");await page.evaluate(()=>ridgeBack());
 assert.equal(await page.locator(".tour-progress .visited").count(),1);
 await action("tour-language");assert.equal(await page.locator(".tour").getAttribute("lang"),"en");
 await action("close");await page.reload();assert.equal(await page.locator(".tour-offer").count(),0);
 await nav("settings");await click("[data-id=pref-display]");await page.check("#light");
 assert(await page.evaluate(()=>window.payload.light));await shot("appearance");
 for(const theme of await page.locator(".theme-sample").all()){
   await theme.click();assert.equal(await page.locator("html").getAttribute("data-mode"),"light");
 }
 await click('[data-theme=glacier].theme-sample');
 await page.reload();assert.equal(await page.locator("html").getAttribute("data-mode"),"light");
 await page.evaluate(()=>{demo=true;render()});await shot("light");
 for(const tab of ["sessions","stats","map","settings"]){
   await nav(tab);if(tab==="map")await page.waitForSelector(".map-drawing");
   await shot(tab);
 }
 await action("tour-start");await shot("light-tour");
 await page.setViewportSize({width:320,height:590});
 await page.evaluate(()=>{settings.scale="120";applyDisplay()});
 for(let i=0;i<5;i++){
   assert.equal(await page.locator(".tour-progress .visited").count(),i+1);
   assert(await page.evaluate(()=>dialog.scrollWidth<=dialog.clientWidth+1));
   await click(".tour footer .primary");
 }
 assert.equal(await page.locator("dialog[open]").count(),0);
 await click("[data-id=pref-display]");await page.uncheck("#light");await page.reload();
 assert.equal(await page.locator("html").getAttribute("data-mode"),"dark");
 assert.deepEqual(errors,[]);console.log("Tutorial, first use, language, light themes and persistence passed");
 }finally{await browser.close()}
})()
