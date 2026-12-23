"use strict";

function trailPlan(area) {
  const {title, pages} = JSON.parse(android?.planLabel?.(area.id) || "{}");
  const flip = pages > 1 ? button("1 / " + pages, "plan-flip", "", "plan-page",
    'aria-label="Next plan page" data-count="' + pages + '"') : "";
  const job = mapJobsState.poster;
  const busy = job?.state === "working";
  const progress = job?.id === area.id ? Terrain.escape(job.message) : "";
  const link = (url, label) => button(Terrain.escape(label), "secondary", "share", "plan-website",
    'data-url="' + Terrain.escape(url) + '"');
  let links = "";
  try {
    const site = new URL(area.website);
    if (site.protocol === "https:" && !site.username && !site.password) links += link(site.href, site.hostname);
  } catch (_) { /* Older and coordinate-based packs may have no website. */ }
  const archive = /^\d+$/.test(area.paperId) ? "skiareas/view/" + area.paperId :
    "search/results?query=" + encodeURIComponent(area.name.split(",")[0]);
  links += link("https://skimap.org/" + archive, "SkiMap.org");
  const search = '<div class="plan-import">' +
    button("Import PDF or image", "primary", "download", "plan-import", busy || !android?.importPlan ? "disabled" : "") +
    '<p class="page-copy">Choose a file up to 35 MB. The first four pages are saved offline' +
    (title ? ' and replace your current plan' : '') + '.</p>' +
    (android?.planWebsite ? '<h3>Find a plan online</h3>' + links : '') + '</div>';
  const content = title ? '<div class="map-viewport plan-frame"><img alt="Illustrated piste plan" draggable="false" src="https://plans.invalid/' +
    encodeURIComponent(area.id) + '?page=0&v=' + Date.now() + '"><div class="map-zoom">' +
    button("", "map-expand", "expand", "map-fullscreen", 'aria-label="Fullscreen map"') +
    button("", "", "plus", "plan-in", 'aria-label="Zoom in"') + button("", "", "minus", "plan-out", 'aria-label="Zoom out"') +
    button("", "", "fit", "plan-fit", 'aria-label="Fit plan"') + '</div>' + flip + '</div>' +
    '<div class="plan-credit">' + Terrain.escape(title) + '</div>' :
    '<div class="surface empty">' + icon("mountain") + '<h3>No piste plan saved</h3><p>Add an illustrated map for ' + Terrain.escape(area.name) + '.</p>' +
    (mapFullscreen ? button("Exit fullscreen", "secondary", "collapse", "map-fullscreen") : "") + '</div>';
  return content + '</div><div class="plan-tools"><p class="page-copy" role="status">' + progress + '</p>' +
    (title ? '<p class="page-copy">Illustrated map · not to scale. Check local signs for current connections and closures.</p>' +
      disclosure("replace-plan", "Change piste plan", "download", search) : search) + '</div>';
}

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
