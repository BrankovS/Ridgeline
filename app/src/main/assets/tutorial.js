"use strict";

// Examples are illustrations only. No recording or session actions are dispatched.
const tourSteps = [
  ["track", "Je eerste afdaling", "Your first run",
    "Tik buiten op Start tracking en geef toegang tot je precieze locatie. Wacht op GPS. Daarna kun je je scherm vergrendelen. Laat je telefoon aan.",
    "Tap Start tracking outdoors and allow precise location. Wait for GPS, then lock the screen. Keep your phone powered on.",
    "play","Start tracking"],
  ["track","Pauzeren en opslaan","Pause and save",
    "Auto lift pause houdt liftritten op de kaart en telt ze apart. Gebruik Pause tracking voor een pauze en Resume tracking om verder te gaan. Kies aan het eind Finish en dan Save session.",
    "Auto lift pause keeps lifts on the map and counts them separately. Use Pause tracking for a break and Resume tracking to continue. Tap Finish, then Save session at the end of the day.",
    "stop","Finish → Save session"],
  ["sessions","Bekijk je afdalingen","Review your runs",
    "Open een skidag in Sessions. Onder Runs & lifts zie je elke afdaling. Tik op Detailed stats & GPS en daarna op Session charts om door de grafieken te bewegen.",
    "Choose a ski day in Sessions. Open Runs & lifts for individual runs. Under Detailed stats & GPS, open Session charts and drag across a graph to inspect a point.",
    "ski","Runs & lifts"],
  ["map","Bereid je kaart voor","Prepare your map",
    "Open Map en kies Offline maps & GPX en dan Download map terwijl je internet hebt. Kies Tracks voor pistes en liften. Open een opgeslagen route en druk op Play om je dag terug te kijken.",
    "In Map, open Offline maps & GPX and choose Download map while connected. Use Tracks for pistes and lifts. Open a saved route and tap Play to replay your day.",
    "download","Download map"],
  ["stats","Jouw seizoen","Your season",
    "Bekijk je seizoen in Stats en vind je medailles onder Records. Via Settings → Appearance kies je Light mode en je kleurthema. Met Edit dashboard pas je het startscherm aan.",
    "Explore Season Recap in Stats and find badges under Records. In Settings → Appearance, choose Light mode and a colour theme. Use Edit dashboard to customise Track.",
    "mountain","Season Recap"]
];
let tourDutch = navigator.language.toLowerCase().startsWith("nl");
let tourIndex = 0;
function dismissTourOffer() {
  localStorage.setItem("ridgeline-tour-seen","true");
  screen.querySelector(".tour-offer")?.remove();
}
function tourOffer() {
  if (!android || history.length || demo || active.status !== "idle" || readLocal("ridgeline-tour-seen",false)) return "";
  return '<div class="tour-offer">'+button(tourDutch?"Start rondleiding":"Start tutorial","secondary","snow","tour-start")+
    button(tourDutch?"Overslaan":"Skip","tour-skip","","tour-dismiss")+'</div>';
}
function showTour(index) {
  tourIndex = index;
  const [page,nlTitle,enTitle,nlText,enText,glyph,example] = tourSteps[index];
  const [symbol,label] = pages[page];
  const last = index === tourSteps.length-1;
  const t = (nl,en) => tourDutch ? nl : en;
  dialog.setAttribute("aria-labelledby","tour-title");
  dialog.innerHTML = '<section class="tour" lang="'+t("nl","en")+'"><header><b>'+t("Stap ","Step ")+(index+1)+' / '+tourSteps.length+'</b>'+
    button(t("English","Nederlands"),"tour-language","","tour-language")+
    button(last?t("Sluiten","Close"):t("Overslaan","Skip"),"tour-skip","","close")+'</header>'+
    '<div class="tour-progress" aria-hidden="true">'+tourSteps.map((_,i)=>'<i class="'+(i<=index?"visited":"")+'"></i>').join("")+'</div>'+
    '<div class="tour-art" aria-hidden="true">'+scenicRidge()+'<strong>'+icon(symbol)+label+'</strong><span>'+icon(glyph)+example+'</span></div>'+
    '<h2 id="tour-title" tabindex="-1">'+t(nlTitle,enTitle)+'</h2><p>'+t(nlText,enText)+'</p>'+
    '<footer>'+(index?button(t("Terug","Back"),"secondary","back","tour-prev"):"")+
    button(last?t("Klaar","Done"):t("Volgende","Next"),"primary","",last?"close":"tour-next")+'</footer></section>';
  if (!dialog.open) dialog.showModal();
  dialog.scrollTop=0;
  dialog.querySelector("#tour-title").focus({preventScroll:true});
  enterView(dialog.firstElementChild);
}
function tourAction(action) {
  switch(action) {
    case "tour-start": dismissTourOffer(); showTour(0); break;
    case "tour-dismiss": dismissTourOffer(); break;
    case "tour-language": tourDutch=!tourDutch; showTour(tourIndex); break;
    case "tour-next": showTour(tourIndex+1); break;
    case "tour-prev": showTour(tourIndex-1); break;
  }
}
