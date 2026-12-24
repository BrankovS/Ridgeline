const assert = require("node:assert/strict");
const { chromium } = require("playwright");
(async()=>{
  const browser=await chromium.launch({executablePath:process.env.CHROMIUM || "/usr/bin/chromium",args:["--no-sandbox"]});
  try {
    const page=await browser.newPage({viewport:{width:390,height:844},isMobile:true,hasTouch:true});
    const errors=[];
    page.on("pageerror",e=>errors.push(e.message));
    page.setDefaultTimeout(12000);
    await page.goto("http://127.0.0.1:3132/");
    const click=selector=>page.locator(selector).first().click();
    const action=name=>click('[data-action="'+name+'"]:visible');
    const shot=async name=>{await page.waitForTimeout(350);await page.screenshot({path:"build/"+name+".png"})};
    await page.evaluate(()=>{demo=false;render()});
    await shot("ready414");
    await click("[data-id=tools]");
    assert(await page.locator('[data-action="export"]').isDisabled());
    await click("[data-id=tools]");
    await action("gps");await action("close");
    await action("start");
    await action("pause");
    await action("resume");
    await action("finish");await action("close");
    await action("slope-info");await action("close");
    await action("units");
    assert.match(await page.locator(".track-board").innerText(),/mph/);
    await action("units");
    await page.evaluate(()=>{active={...sample(),sample:false,status:"ski",start:Date.UTC(2026,11,22)};demo=false;render()});
    await page.waitForFunction(()=>!toast.classList.contains("show"));
    await shot("home414");
    await click("[data-id=metrics]");
    await action("review-charts");await action("close");
    await action("review-trips");await action("close");
    await click("[data-id=metrics]");
    await click("[data-id=tools]");
    assert(await page.locator('[data-action="export"]').isEnabled());
    await action("route");await page.waitForSelector(".map-drawing");
    await action("route-back");
    await action("studio");
    await page.selectOption("#choose","2");await click("#use");
    await page.waitForSelector(".track-board .deck svg");
    await shot("classic414");
    for(const width of [320,360,412,768]){
      await page.setViewportSize({width,height:700});
      for(const style of [0,1,2,3]){
        const problems=await page.evaluate(style=>{
          settings.imperial=true;settings.scale="120";applyDisplay();
          localStorage.setItem(layoutKey,JSON.stringify({active:style,custom:[{name:"All",rows:deck(active).map((_,k)=>[k,true,k===7])}]}));
          const issues=[];
          for(const status of ["idle","waiting","ready","ski","lift","flat","paused"]){
            active={...active,status};render();
            if(screen.scrollWidth>screen.clientWidth||document.querySelector(".actions").getBoundingClientRect().bottom>innerHeight)issues.push(status);
            if(!document.querySelector(status==="paused"?"[data-action=resume]":status==="idle"?"[data-action=start]":"[data-action=pause]"))issues.push("missing "+status);
          }
          return issues;
        },style);
        assert.deepEqual(problems,[],width+" style "+style);
      }
    }
    assert.deepEqual(errors,[]);
    console.log("Recording controls, dashboard styles, route, charts, units and sizes passed");
  } finally {await browser.close()}
})();
