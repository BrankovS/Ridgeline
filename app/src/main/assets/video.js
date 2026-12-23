"use strict";

const clipLists = new Map();
let videoSession = null;
let chosenClip = null;
let videoSync = null;
let hudStatus = {};
let hudFrame = "";

function canLinkVideo(item) {
  return Boolean(android?.sessionVideos && item && !item.sample && item.status === "finished" && item.id);
}

function videoClips(item, reload = false) {
  if (!canLinkVideo(item)) return [];
  if (reload || !clipLists.has(item.id)) {
    try { clipLists.set(item.id, JSON.parse(android.sessionVideos(item.id))); }
    catch (_) { clipLists.set(item.id, []); }
  }
  return clipLists.get(item.id);
}

function currentClip() {
  return videoClips(videoSession).find(clip => clip.id === chosenClip) ?? null;
}

function renderVideoMenu(item) {
  if (!canLinkVideo(item)) return;
  videoSession = item;
  const clips = videoClips(item);
  if (!clips.some(clip => clip.id === chosenClip)) chosenClip = clips.at(-1)?.id ?? null;
  const clip = currentClip();
  const options = clips.map(entry => '<option value="' + Terrain.escape(entry.id) + '"' +
    (entry.id === chosenClip ? " selected" : "") + '>' + Terrain.escape(entry.name) + '</option>').join("");
  const displayedOffset = clip ? clip.offset / 1000 : 0;
  let inputs = "";
  if (clip) {
    inputs = '<label class="video-field" for="video-clip">Gekoppelde video<select id="video-clip">' + options +
      '</select></label><p class="video-detail">Duur ' + timeLabel(Math.floor(clip.duration / 1000)) + '</p>' +
      '<label class="video-field" for="video-offset">Start van de video · seconden vanaf sessiestart' +
      '<input id="video-offset" type="number" step=".001" min="-172800" max="172800" required value="' + displayedOffset + '"></label>' +
      '<p class="video-detail">Gebruik een negatieve waarde als de camera eerder begon dan Ridgeline.</p>' +
      '<div class="video-actions">' +
      button("Starttijd opslaan", "secondary", "", "video-align") +
      button("Kies startpunt op kaart", "secondary", "map", "video-align-map") +
      button("Bekijk clip met HUD", "secondary", "play", "video-play") +
      button("Bekijk op kaart", "secondary", "map", "video-route") +
      button("Ontkoppel", "secondary", "", "video-unlink") +
      '</div>';
  }
  modal("Video’s bij deze sessie",
    clip ? "Stem de clip af op je GPS-route voor afspelen en exporteren."
      : "Koppel een cameravideo om die op de route af te spelen of met GPS-HUD te exporteren.",
    '<div class="video-menu">' + inputs + '<p id="video-feedback" class="video-detail" role="status"></p><div id="hud-job" class="video-job"></div></div>' +
    button("Sluiten", "secondary", "", "close") +
    button("Video koppelen", clip ? "secondary" : "primary", "video", "video-attach") +
    (clip ? button("Exporteer met HUD", "primary", "share", "video-export", 'id="video-export-start"') : ""));
  refreshHudUi();
}

function videoNotice(message) {
  const status = dialog.open && dialog.querySelector("#video-feedback");
  if (status) status.textContent = message;
  else notify(message);
}

function videoMapControls(item) {
  if (!canLinkVideo(item)) return "";
  const sync = videoSync?.session === item.id;
  const copy = sync ? "Tik op de route waar de video begint." : videoClips(item).length ? "Tik op de route om daar de video te starten." : "";
  return '<div class="map-video-bar">' + button("Video’s", "secondary", "video", "video-menu") +
    (copy ? '<span role="status">' + copy + '</span>' : "") +
    (sync ? button("Annuleren", "secondary", "", "video-sync-cancel") : "") + '</div>';
}

function saveVideoAlignment() {
  const clip = currentClip();
  const input = dialog.querySelector("#video-offset");
  if (!clip || !input || !input.reportValidity()) return false;
  const offset = Math.round(input.valueAsNumber * 1000);
  if (offset !== clip.offset) {
    if (!android.alignVideo(videoSession.id, clip.id, offset)) {
      videoNotice("Starttijd kon niet worden opgeslagen.");
      return false;
    }
    videoClips(videoSession, true);
  }
  return true;
}

function gotoVideoMap(item, clipToSync = null) {
  dialog.close();
  stopReplay();
  replay.item = null;
  if (tab !== "map") routeReturn = { tab, selected };
  tab = "map";
  mapSource = item;
  selected = null;
  mapLayer = "auto";
  videoSync = clipToSync ? { session: item.id, clip: clipToSync.id } : null;
  render();
  screen.scrollTo(0, 0);
}

function mapVideoPick(x, y) {
  const item = shownRoute();
  if (!canLinkVideo(item) || !videoClips(item).length) return;
  const time = viewport.routeTimeAt(item.path, x, y);
  if (!Number.isFinite(time)) return;
  const elapsed = Math.round(time - item.start);
  if (videoSync?.session === item.id) {
    if (android.alignVideo(item.id, videoSync.clip, elapsed)) {
      videoSync = null;
      videoClips(item, true);
      render();
      notify("Startpunt van de video opgeslagen.");
    } else {
      notify("Startpunt kon niet worden opgeslagen.");
    }
  } else if (!android.playVideoAt(item.id, elapsed, settings.imperial)) {
    notify("Op dit punt is geen video gekoppeld. Controleer de starttijd bij Video’s.");
  }
}

function updateHudStatus() {
  if (!android?.videoExportStatus) return;
  const report = android.videoExportStatus();
  if (report === hudFrame) return;
  let updated;
  try { updated = JSON.parse(report); }
  catch (_) { return; }
  const previous = hudStatus.state;
  hudFrame = report;
  hudStatus = updated;
  refreshHudUi();
  if (hudStatus.state === "ready" && previous === "working" && (!dialog.open || !dialog.querySelector("#hud-job"))) {
    notify("HUD klaar. Open Video’s om de MP4 te bewaren.");
  } else if (hudStatus.state === "saved" && previous === "saving") {
    notify("MP4 met HUD opgeslagen.");
  } else if (hudStatus.state === "error" && previous === "working") {
    notify(hudStatus.message);
  }
}

function refreshHudUi() {
  const job = dialog.querySelector("#hud-job");
  if (!job) return;
  const busy = ["working", "saving", "ready"].includes(hudStatus.state);
  const start = dialog.querySelector("#video-export-start");
  if (start) start.disabled = busy;
  const content = hudStatus.state && hudStatus.state !== "idle" ? '<p role="status">' + Terrain.escape(hudStatus.message) + '</p>' : "";
  const nowWorking = hudStatus.state === "working";
  const progress = nowWorking ? '<progress aria-label="Exportvoortgang" max="100"' +
    (hudStatus.percent >= 0 ? ' value="' + hudStatus.percent + '"' : "") + '></progress>' : "";
  job.innerHTML = content + progress + (nowWorking ? button("Stop export", "secondary", "", "video-export-stop")
    : hudStatus.state === "ready" ? '<div class="video-actions">' +
      button("Bewaar MP4", "primary", "share", "video-export-save") +
      button("Wis exportkopie", "secondary", "", "video-export-stop") + '</div>' : "");
}

function handleVideoEvent(event) {
  if (typeof event !== "string") return false;
  if (event.startsWith("video-linked:")) {
    const id = event.slice("video-linked:".length);
    clipLists.delete(id);
    if (videoSession?.id === id && dialog.querySelector(".video-menu") && dialog.open) {
      chosenClip = videoClips(videoSession).at(-1)?.id ?? null;
      renderVideoMenu(videoSession);
    }
    if (tab === "map" || (tab === "sessions" && selected)) render();
    notify("Video gekoppeld. Controleer het startpunt.");
    return true;
  }
  if (event === "video-link-error") {
    videoNotice("Koppelen lukt niet. Kies een lokaal videobestand, bijvoorbeeld MP4.");
    return true;
  }
  if (event === "video-save-error") {
    videoNotice("Geen opslaglocatie beschikbaar voor deze export.");
    return true;
  }
  return false;
}

function videoAction(action, item) {
  const clip = currentClip();
  switch (action) {
    case "video-menu":
      videoClips(item, true);
      renderVideoMenu(item);
      break;
    case "video-attach":
      if (videoSession) android.attachVideo(videoSession.id);
      break;
    case "video-align":
      if (saveVideoAlignment()) videoNotice("Starttijd opgeslagen.");
      break;
    case "video-align-map":
      if (clip) gotoVideoMap(videoSession, clip);
      break;
    case "video-route":
      if (videoSession) gotoVideoMap(videoSession);
      break;
    case "video-sync-cancel":
      videoSync = null;
      render();
      break;
    case "video-play":
      if (clip && saveVideoAlignment() && !android.playVideo(videoSession.id, clip.id, settings.imperial)) {
        videoNotice("Video kon niet worden geopend.");
      }
      break;
    case "video-export":
      if (clip && saveVideoAlignment()
        && !android.startHudExport(videoSession.id, clip.id, settings.imperial)) {
        videoNotice("Export kon niet starten. Controleer het startpunt en de GPS-data.");
      }
      break;
    case "video-export-save":
      android.saveHudExport();
      break;
    case "video-export-stop":
      android.cancelHudExport();
      break;
    case "video-unlink":
      if (clip) modal("Video ontkoppelen?", "Het originele bestand blijft op je telefoon.",
        button("Terug", "secondary", "", "video-unlink-back") +
        button("Ontkoppel video", "danger", "", "video-unlink-confirm"));
      break;
    case "video-unlink-back":
      renderVideoMenu(videoSession);
      break;
    case "video-unlink-confirm":
      if (clip && android.unlinkVideo(videoSession.id, clip.id)) {
        videoClips(videoSession, true);
        renderVideoMenu(videoSession);
        if (tab === "map" || (tab === "sessions" && selected)) render();
        notify("Video ontkoppeld.");
      } else {
        notify("Ontkoppelen is nu niet mogelijk.");
      }
      break;
    default:
      return false;
  }
  return true;
}
