const assert = require("node:assert/strict");
const { chromium } = require("playwright");
(async()=>{
  const browser=await chromium.launch({executablePath:process.env.CHROMIUM||"/usr/bin/chromium",args:["--no-sandbox"]});
  try {
    const page=await browser.newPage({viewport:{width:390,height:844},isMobile:true,hasTouch:true});
    const errors=[];
    page.on("pageerror",e=>{errors.push(e.message);console.error(e)});
    page.setDefaultTimeout(16000);
    await page.goto("http://127.0.0.1:3132/");
    const click=selector=>page.locator(selector).first().click();
    const action=name=>click('[data-action="'+name+'"]');
    const view=name=>click('.stats-switch [data-id="'+name+'"]');
    await click("nav [data-action=tab-stats]");
    assert.equal(await page.locator(".lifetime-grid dd").first().innerText(),"0.0 km");
    await view("records");
    assert.match(await page.locator("#records").innerText(),/Save a session/);
    await page.evaluate(()=>{
      history=[sample(),...Array.from({length:4},(_,i)=>({...sample(),sample:false,compactRoute:true,id:"day"+i,
        start:Date.UTC(2026,11,23-i,10),status:"finished",runs:6,ski:8500,descent:1368,elapsed:4000,
        maxSpeed:15.16,maxSlope:32,movingSkiTime:2040}))];
      navigate("stats");
    });
    const shot=async name=>{await page.waitForTimeout(350);await page.screenshot({path:"build/"+name+".png"})};
    assert.equal(await page.locator("#records").innerHTML(),"");
    const values=await page.locator(".lifetime-grid dd").allTextContents();
    assert.deepEqual(values,["34.0 km","5472 m","4","24","54.6 km/h","02:16:00"]);
    await shot("stats413");
    await click("[data-id=totals]");
    assert.match(await page.locator("#totals").innerText(),/04:26:40/);
    await view("records");
    await shot("records413");
    assert.equal(await page.locator(".best-list .record-entry").count(),6);
    await click("[data-id=milestone-list]");
    assert(await page.locator(".earned-badge").first().isVisible());
    await action("badges");
    await page.waitForSelector("dialog[open] .badge-list");
    await click(".badge-tabs button:nth-child(3)");
    await page.waitForSelector(".badge-row.locked");
    await page.evaluate(()=>dialog.close());
    await click(".record-entry[data-run]:not([data-run=''])");
    await page.waitForSelector("dialog[open] .trip-details");
    await page.evaluate(()=>dialog.close());
    await click("nav [data-action=tab-stats]");
    await view("records");
    await click(".record-entry");
    await page.waitForSelector(".day-view");
    await click("nav [data-action=tab-stats]");
    for(const a of ["recap-season","season-film","passport","piste-history","difficulty"]){
      await action(a);
      await page.waitForSelector("dialog[open]");
      if(a==="passport") await page.waitForSelector(".passport-cover");
      await page.waitForTimeout(300);
      await page.evaluate(()=>dialog.close());
    }
    for(const width of [320,360,412,768]){
      await page.setViewportSize({width,height:700});
      await page.evaluate(()=>{settings.imperial=true;settings.scale="120";applyDisplay();navigate("stats")});
      assert.match(await page.locator(".lifetime-grid").innerText(),/mph/);
      const fits=()=>page.evaluate(()=>screen.scrollWidth<=screen.clientWidth &&
        [...screen.querySelectorAll(".lifetime dd,.lifetime button")].every(e=>e.scrollWidth<=e.clientWidth+1));
      await click("[data-id=totals]");
      assert(await fits(),"overview "+width);
      await view("records");
      await click("[data-id=milestone-list]");
      assert(await fits(),"records "+width);
      await view("overview");
    }
    assert.deepEqual(errors,[]);
    console.log("Stats totals, records, badges, destinations, scaling and units passed");
  } finally {await browser.close()}
})();
