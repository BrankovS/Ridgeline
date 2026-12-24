const assert = require("node:assert/strict");
const fs = require("node:fs");
const { chromium } = require("playwright");

(async () => {
  const browser = await chromium.launch({executablePath:process.env.CHROMIUM || "/usr/bin/chromium", args:["--no-sandbox"]});
  try {
    const page = await browser.newPage({viewport:{width:390,height:844},isMobile:true,hasTouch:true});
    const errors = [];
    page.on("pageerror", e => errors.push(e.stack));
    page.setDefaultTimeout(9000);
    await page.addInitScript(pack => {
      const pending = new Map();
      window.reads = [];
      window.Ridgeline = {
        snapshot:()=>"{}",history:()=>'[{"id":"day","start":1700000000000}]',sessionVideos:()=>"[]",
        readMapData(token,kind,id) {
          window.reads.push(kind);
          setTimeout(()=>{
            const data = kind==="catalog" ? "[]" : kind==="terrain" ? pack :
              JSON.stringify({...sample(),compactRoute:true,sample:false,id,status:"finished"});
            pending.set(token,data);
            window.onRidgelineEvent("map-ready:"+token);
          },100);
        },
        takeMapData(token) { const result=pending.get(token);pending.delete(token);return result; }
      };
    },fs.readFileSync("app/src/main/assets/maps/faschina.json","utf8"));
    await page.goto("http://127.0.0.1:3132/");
    const click = action => page.locator('[data-action="'+action+'"]').first().click();
    await page.evaluate(()=>{navigate("map");navigate("track")});
    await page.waitForFunction(()=>latestDay?.item);
    assert.equal(await page.evaluate(()=>tab),"track");
    await click("tab-map");
    await page.waitForSelector(".is-terrain .map-drawing");
    await page.waitForTimeout(300);
    await page.screenshot({path:"build/atlas.png"});
    await click("tab-track");
    await click("tab-map");
    await page.waitForSelector(".map-drawing");
    assert.deepEqual(await page.evaluate(()=>window.reads.sort()),["catalog","session","terrain"]);
    await click("replay-toggle");
    await page.waitForFunction(()=>Number(document.querySelector("#replay-seek").value)>0);
    await click("replay-toggle");
    await page.locator(".fine-position summary").click();
    await page.waitForSelector("[data-replay-stamp]:not(:empty)");
    await page.locator('[data-ms="1000"]').click();
    await page.locator("[data-id=legend]").click();
    for(const mode of ["elapsed","clock","altitude","none","distance"])await page.selectOption("#map-label-mode",mode);
    await page.uncheck("#map-speed-colors");
    await page.locator("[data-id=offline]").click();
    await page.locator("[data-id=map-videos]").click();
    for(const action of ["map-download-open","map-import","export","video-menu"])assert(await page.locator('[data-action="'+action+'"]').isVisible(),action);
    for(const width of [320,390,768]){
      await page.setViewportSize({width,height:720});
      await page.evaluate(()=>{settings.scale="120";settings.imperial=true;applyDisplay();render()});
      assert.equal(await page.evaluate(()=>screen.scrollWidth-screen.clientWidth),0);
      assert.match(await page.locator("[data-replay-distance]").innerText(),/mi/);
    }
    await click("map-pistes");
    await page.waitForSelector(".piste-view");
    await click("map-plan");
    await page.waitForSelector(".plan-tools");
    await click("map-track");
    await page.waitForSelector(".is-track");
    await click("map-terrain");
    await page.waitForSelector(".is-terrain");
    await click("explore");
    for(const action of ["directions","heat","flight","difficulty"])assert(await page.locator('dialog [data-action="'+action+'"]').isVisible());
    await click("close");
    await page.evaluate(()=>{navigate("track");loadHistory();navigate("map")});
    await page.waitForSelector(".replay-panel");
    assert.equal(await page.evaluate(()=>window.reads.filter(r=>r==="session").length),2);
    assert.deepEqual(errors,[]);
    console.log("Async map reads, cache invalidation, layers, replay, labels, menus and scaling passed");
  } finally { await browser.close(); }
})();
