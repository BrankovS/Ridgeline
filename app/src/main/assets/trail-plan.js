"use strict";

function trailPlan(area) {
  const {title, pages} = JSON.parse(android?.planLabel?.(area.id) || "{}");
  const flip = pages > 1 ? button("1 / " + pages, "plan-flip", "", "plan-page",
    'aria-label="Next plan page" data-count="' + pages + '"') : "";
  const job = mapJobsState.poster;
  const busy = job?.state === "working";
  const progress = job?.id === area.id ? Terrain.escape(job.message) : "";
  const name = area.name.split(",")[0].trim();
  const search = '<form id="plan-search"><label for="plan-query">Resort name or SkiMap.org map number</label>' +
    '<div class="map-search-line"><input id="plan-query" type="search" maxlength="120" minlength="2" required placeholder="Lech or #31536" value="' +
    Terrain.escape(/^[0-9+.-]+$/.test(name) ? "" : name) + '">' +
    '<button class="primary" type="submit"' + (busy || !android?.downloadPlan ? " disabled" : "") + '>Download</button></div>' +
    '<p class="page-copy">Search by village or enter # followed by the map number. A successful download replaces this area’s plan.</p></form>';
  const content = title ? '<div class="map-viewport plan-frame"><img alt="Illustrated piste plan" draggable="false" src="https://plans.invalid/' +
    encodeURIComponent(area.id) + '?page=0&v=' + Date.now() + '"><div class="map-zoom">' +
    button("", "map-expand", "expand", "map-fullscreen", 'aria-label="Fullscreen map"') +
    button("", "", "plus", "plan-in", 'aria-label="Zoom in"') + button("", "", "minus", "plan-out", 'aria-label="Zoom out"') +
    button("", "", "fit", "plan-fit", 'aria-label="Fit plan"') + '</div>' + flip + '</div>' +
    '<div class="plan-credit">' + Terrain.escape(title) + '</div>' :
    '<div class="surface empty">' + icon("mountain") + '<h3>No piste plan saved</h3><p>Look up an illustrated map for ' + Terrain.escape(area.name) + '.</p>' +
    (mapFullscreen ? button("Exit fullscreen", "secondary", "collapse", "map-fullscreen") : "") + '</div>';
  return content + '</div><div class="plan-tools"><p class="page-copy" role="status">' + progress + '</p>' +
    (title ? '<p class="page-copy">Illustrated map · not to scale. Check local signs for current connections and closures.</p>' +
      disclosure("replace-plan", "Change piste plan", "download", search) : search) + '</div>';
}

document.addEventListener("submit", event => {
  if (event.target.id !== "plan-search") return;
  event.preventDefault();
  const query = event.target.querySelector("input").value.trim();
  if (!android?.downloadPlan?.(mapArea, query)) return notify("Enter a resort name or wait for the current download.");
  mapJobFrame = "";
  mapJobStatus();
});

let planObserver;
function bindPlan() {
  const frame = screen.querySelector(".plan-frame");
  if (!frame) return;
  const img = frame.querySelector("img");
  const pointers = new Map();
  let zoom = 1, x = 0, y = 0;
  function paint() {
    if (!img.naturalWidth) return;
    const w = frame.clientWidth, h = frame.clientHeight;
    const fit = Math.min(w / img.naturalWidth, h / img.naturalHeight);
    const bound = (v, limit) => Math.sign(v) * Math.min(Math.abs(v), Math.max(0, limit));
    x = bound(x, (img.naturalWidth * fit * zoom - w) / 2);
    y = bound(y, (img.naturalHeight * fit * zoom - h) / 2);
    img.style.transform = "translate(" + x + "px," + y + "px) scale(" + zoom + ")";
  }
  function move(factor, a = {x:0,y:0}, b = a) {
    const next = Math.min(32, Math.max(1, zoom * factor));
    x = b.x + (x - a.x) * next / zoom;
    y = b.y + (y - a.y) * next / zoom;
    zoom = next;
    paint();
  }
  const position = e => {
    const rect = frame.getBoundingClientRect();
    return {x:e.clientX - rect.left - rect.width / 2, y:e.clientY - rect.top - rect.height / 2};
  };
  function gesture() {
    const [a,b] = pointers.values();
    return b ? {x:(a.x+b.x)/2, y:(a.y+b.y)/2, span:Math.max(1, Math.hypot(a.x-b.x,a.y-b.y))} : {...a, span:1};
  }
  frame.onpointerdown = e => {
    if (e.target.closest("button")) return;
    frame.setPointerCapture(e.pointerId);
    pointers.set(e.pointerId, position(e));
  };
  frame.onpointermove = e => {
    if (!pointers.has(e.pointerId)) return;
    const before = gesture();
    pointers.set(e.pointerId, position(e));
    const after = gesture();
    move(after.span / before.span, before, after);
  };
  frame.onlostpointercapture = frame.onpointercancel = frame.onpointerup = e => pointers.delete(e.pointerId);
  frame.ondblclick = e => { if (!e.target.closest("button")) move(zoom >= 8 ? 0 : 2, position(e)); };
  frame.onwheel = e => { e.preventDefault(); move(e.deltaY < 0 ? 1.3 : 1/1.3, position(e)); };
  frame.querySelector('[data-action="plan-in"]').onclick = () => move(1.6);
  frame.querySelector('[data-action="plan-out"]').onclick = () => move(1/1.6);
  frame.querySelector('[data-action="plan-fit"]').onclick = () => move(0);
  const flip = frame.querySelector(".plan-flip");
  if (flip) flip.onclick = () => {
    const url = new URL(img.src);
    const page = (Number(url.searchParams.get("page")) + 1) % Number(flip.dataset.count);
    url.searchParams.set("page", page);
    flip.textContent = (page + 1) + " / " + flip.dataset.count;
    move(0);
    img.src = url.href;
  };
  img.onerror = () => notify("Could not display this plan. Download it again.");
  planObserver = new ResizeObserver(paint);
  planObserver.observe(frame);
}
