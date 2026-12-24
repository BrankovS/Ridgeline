const assert = require("node:assert/strict");
const { chromium } = require("playwright");

(async () => {
  const browser = await chromium.launch({executablePath:process.env.CHROMIUM || "/usr/bin/chromium", args:["--no-sandbox"]});
  try {
    const page = await browser.newPage({isMobile:true,hasTouch:true});
    const errors = [];
    page.on("pageerror", e => errors.push(e.message));
    await page.addInitScript(() => {
      const days = Array.from({length:15}, (_,i) => ({
        id:"session"+i, start:Date.UTC(2026,11,22-i*3,11), status:"finished",
        activityName:i===0?"Long day in the mountains with friends":undefined,
        elapsed:20000, skiTime:9000, runs:12, ski:28000, descent:3240, maxSpeed:22, maxSlope:31,
        path:[{lat:47,lon:9,t:1000,alt:1800,d:0},{lat:47.001,lon:9,t:12000,alt:1760,d:111}]
      }));
      window.Ridgeline = {
        snapshot:()=>"{}",mapCatalog:()=>"[]",sessionVideos:()=>"[]",
        history:()=>JSON.stringify(days),session:id=>JSON.stringify(days.find(d=>d.id===id)),
        correctSection:()=>true,trimSession:()=>true,mountainWeather:()=>true
      };
    });
    await page.goto("http://127.0.0.1:3132/");
    await page.locator('nav [data-action="tab-sessions"]').click();
    const scroll = () => page.evaluate(()=>screen.scrollTop);
    const fits = async () => assert.equal(await page.evaluate(()=>screen.scrollWidth-screen.clientWidth),0);
    for(const width of [320,390,768]){
      await page.setViewportSize({width,height:640});
      await page.evaluate(()=>{settings.scale="120";settings.imperial=true;applyDisplay();render()});
      assert.equal(await page.locator(".log-month").count(),2);
      await fits();
      const last = page.locator(".log-row").last();
      await last.scrollIntoViewIfNeeded();
      const offset = await scroll();
      assert(offset>0);
      await last.click();
      assert.equal(await page.locator(".day-link:visible").count(),0);
      assert.match(await page.locator(".day-summary").innerText(),/mph/);
      for(const id of ["metrics","analysis","tools","media"]){
        await page.locator('.day-menu [data-id="'+id+'"]').click();
        assert(await page.locator("#"+id).isVisible());
        await fits();
      }
      for(const action of ["route","review-trips","review-charts","day-timeline","verify-lifts","session-delete","summary-card","export"]){
        assert(await page.locator('.day-view [data-action="'+action+'"]').isVisible(),action);
      }
      await page.locator(".day-view .topbar button").click();
      assert.equal(await scroll(),offset);
    }
    assert.deepEqual(errors,[]);
    console.log("Session groups, tools, layout and back navigation passed");
  } finally { await browser.close(); }
})();
