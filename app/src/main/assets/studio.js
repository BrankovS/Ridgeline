"use strict";
const layoutKey="ridge-layouts";
const styles40=["Minimal","Advanced","Classic"];
function presets(i){
  return (i===2?[7,1,2,3,4,6]:[0,1,2,3,4,5,6]).map(k=>[k,i===1,k===7]);
}
function deck(item){
 const m=(n,k)=>value(n,k)+" "+unit(k),h=n=>m(n,"height"),d=n=>m(n,"distance"),s=n=>m(n,"speed");
 return [
 ["Max speed",s(item.maxSpeed),"Ski avg "+s(item.skiAvg)],
 ["Ski distance",d(item.ski),"Total "+d(item.total)],
 ["Vertical",h(item.descent),"Climbed "+h(item.climb)],
 ["Altitude",h(item.altitude),"High "+h(item.maxAlt)],
 ["Runs",runCount(item)??0,"Ski time "+timeLabel(skiSeconds(item))],
 ["Slope",item.slope==null?"—":item.slope+"°","Peak "+(item.maxSlope??"—")+"°"],
 ["Duration",timeLabel(item.elapsed),"Trip avg "+s(item.avg)],
 ["Speedometer",s(item.status==="paused"?0:item.path.at(-1)?.speed),"Peak "+s(item.maxSpeed)],
 ["Moving ski time",timeLabel(skiSeconds(item)),d(item.ski)],
 ["Total distance",d(item.total),"Lift "+d(item.up)],
 ["Ski average",s(item.skiAvg),"Trip "+s(item.avg)],
 ["Ascent",h(item.climb),d(item.up)],
 ["Highest point",h(item.maxAlt),"Low "+h(item.minAlt)]];
}
function dial(speed){
 const max=settings.imperial?60:100;
 const a=Math.min(1,(parseFloat(speed)||0)/max)*180-90;
 return '<svg viewBox="0 0 200 112" aria-hidden="true"><path d="M12 102 A88 88 0 0 1 188 102" fill="none" stroke="var(--selected)" stroke-width="12"/>'+
 Array.from({length:21},(_,i)=>'<path d="M100 8v'+(i%5?7:15)+'" transform="rotate('+(i*9-90)+' 100 102)" stroke="var(--ice)" stroke-width="2"/>').join("")+
 '<path d="M96 102 L100 32 104 102Z" fill="var(--ice)" transform="rotate('+a+' 100 102)"/><circle cx="100" cy="102" r="6" fill="currentColor"/><text x="100" y="51" fill="currentColor" text-anchor="middle" font-size="12">'+max/2+'</text></svg>';
}
function drawDeck(item,rows){
 const values=deck(item);
 return '<div class="deck">'+rows.map(([k,detail,wide])=>{
 const [label,v,sub]=values[k];
 return '<section class="'+(wide?'wide':'')+'">'+label+(k===7?dial(v):"")+'<b>'+v+'</b>'+(detail?'<small>'+sub+'</small>':'')+'</section>';
 }).join("")+'</div>';
}
function board(item,original){
 const {active,custom}=readLocal(layoutKey,{active:0,custom:[]});
 return (active===0?original:drawDeck(item,active<3?presets(active):custom[active-3].rows));
}
function studio(){
 const db=readLocal(layoutKey,{active:0,custom:[]});
 let idx=db.active;
 const load=()=>idx<3?presets(idx):structuredClone(db.custom[idx-3].rows);
 let rows=load(),name="",dirty=false;
 function show(){
 const opts=styles40.concat(db.custom.map(c=>c.name));
 const labels=deck(data()).map(m=>m[0]);
 reviewDialog("Dashboard",'<div class="studio"><label>Style<select id="choose">'+opts.map((n,i)=>'<option '+(i===idx?'selected':'')+' value="'+i+'">'+Terrain.escape(n)+'</option>').join("")+'</select></label>'+
 '<input maxlength="36" placeholder="Custom layout name" aria-label="Layout name">'+
 '<div class="review-links"><button class="primary" id="use">Save & use</button><button class="secondary" id="copy">Save copy</button></div>'+
 drawDeck(data(),rows)+'<div class="review-links"><select aria-label="New tile">'+labels.map(n=>'<option>'+n+'</option>').join("")+'</select><button class="secondary" id="plus">Add tile</button></div>'+
 rows.map(([k,d,w],i)=>'<div class="tile-edit"><b>'+(i+1)+' · '+labels[k]+'</b><div class="review-links">'+["↑","↓",d?"Detailed":"Simple",w?"Full":"Half","Reset","Remove"].map((n,j)=>'<button class="secondary" data-row="'+i+'" data-op="'+j+'" '+((!i&&!j||i===rows.length-1&&j===1)?'disabled':'')+'>'+n+'</button>').join("")+'</div></div>').join("")+
 '<div class="review-links"><button class="secondary" id="reset-board">Restore Minimal</button>'+(idx>=3?'<button class="danger" id="erase">Delete layout</button>':'')+'</div></div>');
 const q=s=>dialog.querySelector(s),field=q("input");
 field.value=name;field.oninput=()=>{name=field.value;dirty=true};
 const discard=()=>!dirty||confirm("Discard unsaved layout changes?");
 q("#choose").onchange=e=>{if(!discard()){e.target.value=idx;return}idx=+e.target.value;rows=load();name=opts[idx];dirty=false;show()};
 q("#reset-board").onclick=()=>{rows=presets(0);dirty=true;show()};
 const modify=fn=>{const y=dialog.scrollTop;fn();dirty=true;show();dialog.scrollTop=y};
 q("#plus").onclick=()=>modify(()=>rows.push([q(".review-links select").selectedIndex,false,false]));
 q(".studio").onclick=e=>{
 const i=+e.target.dataset.row,j=+e.target.dataset.op;
 if(!Number.isInteger(i))return;
 modify(()=>{
 if(j<2){const n=i+(j?1:-1);[rows[i],rows[n]]=[rows[n],rows[i]]}
 else if(j<4)rows[i][j-1]=!rows[i][j-1];
 else if(j===4)rows[i]=[rows[i][0],false,rows[i][0]===7];
 else rows.splice(i,1);
 })};
 function commit(active){
 try{localStorage.setItem(layoutKey,JSON.stringify({...db,active}))}catch{return notify("Could not save layout")}
 dialog.close();render()}
 if(idx>=3)q("#erase").onclick=()=>{if(confirm("Delete this saved layout?")){db.custom.splice(idx-3,1);commit(0)}};
 function save(copy){
 if(!dirty&&!copy)return commit(idx);
 const n=name.trim();
 if(!n||opts.some((v,i)=>v===n&&(copy||idx<3||i!==idx))){field.focus();return notify("Choose a unique custom name")}
 const dest=copy||idx<3?db.custom.length:idx-3;
 db.custom[dest]={name:n,rows};commit(dest+3)}
 q("#use").onclick=()=>save(false);q("#copy").onclick=()=>save(true);
 q('[data-action="close"]').onclick=e=>{if(!discard())e.stopPropagation()};
 }
 name=idx<3?styles40[idx]:db.custom[idx-3].name;show()
}

function localMoment(t){return new Date(t).toLocaleString(undefined,{month:"short",day:"numeric",year:"numeric",hour:"2-digit",minute:"2-digit",second:"2-digit",timeZoneName:"short"})}
function routeSketch(paths){
 const all=paths.flat(),x=all.map(p=>p.lon),y=all.map(p=>p.lat);
 if(!all.length)return "";
 const min=a=>a.reduce((b,c)=>Math.min(b,c)),max=a=>a.reduce((b,c)=>Math.max(b,c));
 const west=min(x),north=max(y),ratio=Math.cos(north*Math.PI/180);
 const scale=Math.min(280/((max(x)-west)*ratio||.00001),150/(north-min(y)||.00001));
 return '<svg viewBox="0 0 300 170" width="100%">'+paths.map((path,i)=>'<path fill="none" stroke="'+["var(--muted)","var(--ice)","#ffac50"][i%3]+'" stroke-width="2.6" d="'+path.map((p,j)=>(!j||p.break||p.split||p.t-path[j-1].t>15000?"M":"L")+(10+(p.lon-west)*ratio*scale).toFixed(2)+" "+(10+(north-p.lat)*scale).toFixed(2)).join("")+'"/>').join("")+'</svg>';
}
function parsePersonal(xml,name){
 if(/<!DOCTYPE/i.test(xml))throw Error("Unsupported XML");
 const doc=new DOMParser().parseFromString(xml,"application/xml");
 if(doc.documentElement.localName!=="gpx"||doc.querySelector("parsererror"))throw Error("Invalid GPX");
 const tracks=[...doc.getElementsByTagNameNS("*","trk")];
 if(!tracks.length)throw Error("No tracks");
 return tracks.map((track,i)=>{
 const text=(el,k)=>el.getElementsByTagNameNS("*",k)[0]?.textContent.trim();
 const label=text(track,"name")||name+" "+(i+1);
 try{
 const path=[];let skipped=0;
 for(const seg of track.getElementsByTagNameNS("*","trkseg")){
 let first=true;
 for(const fix of seg.getElementsByTagNameNS("*","trkpt")){
 const time=text(fix,"time"),t=Date.parse(time),lat=Number(fix.getAttribute("lat")?.trim()||NaN),lon=Number(fix.getAttribute("lon")?.trim()||NaN),ele=Number(text(fix,"ele")||NaN);
 if(!(t>0)||!/(Z|[+-]\d\d:\d\d)$/i.test(time))throw Error("Re-export with timestamps and time zone");
 if(!(Math.abs(lat)<=90&&Math.abs(lon)<=180)||Number(text(fix,"hdop"))>12){first=true;skipped++;continue}
 path.push({lat,lon,t,alt:ele>=-500&&ele<9000?ele:undefined,break:first});first=false;
 }}
 const clean=[];
 for(const p of path.sort((a,b)=>a.t-b.t)){
 const last=clean.at(-1),dt=(p.t-last?.t)/1000;
 if(last&&dt<1){skipped++;continue}
 if(last&&dt<=15&&!p.break){
 const speed=111195*Math.hypot(p.lat-last.lat,(p.lon-last.lon)*Math.cos(p.lat*Math.PI/180))/dt;
 if(speed>57){skipped++;continue}
 if(Math.abs(p.alt-last.alt)>20+10*dt)p.alt=undefined;
 }
 clean.push(p)
 }
 if(clean.length<2)throw Error("Too few timed points");
 return {path:clean,label,skipped}
 }catch(e){return {label,error:e.message}}
 })
}
function combinePaths(base,incoming){
 // Only accept samples outside covered intervals or inside genuine breaks.
 let j=0;const extra=[];
 for(const p of incoming){
 while(j<base.length&&base[j].t<p.t)j++;
 const a=base[j-1],b=base[j];
 if(a&&p.t-a.t<1000||b&&b.t-p.t<1000||a&&b&&!b.break&&b.t-a.t<=15000)continue;
 extra.push({...p,break:p.break||extra.at(-1)?.slot!==j,slot:j});
 }
 return extra.length?[...base,...extra].sort((a,b)=>a.t-b.t):null;
}
function personalPick(target){
 reviewDialog(target?"Add GPX data":"Import personal GPX",'<div class="studio"><p>One outing per track. Choose timed GPX files, up to 12 MB each. Times use this device’s zone.</p><input type="file" multiple aria-label="GPX files"><div id="queue"></div></div>');
 const box=dialog.querySelector("#queue");
 dialog.querySelector("input").onchange=async e=>{
 const files=[...e.target.files];e.target.hidden=true;
 box.textContent="Reading tracks…";
 const jobs=[];
 for(const f of files)try{
 if(f.size>12582912)throw Error("File too large");
 jobs.push(...parsePersonal(await f.text(),f.name));
 }catch(err){jobs.push({label:f.name,error:err.message})}
 let saved=null;const results=[];
 async function next(){
 if(!box.isConnected||!dialog.open)return;
 const job=jobs.shift();
 box.innerHTML='<p>'+results.map(Terrain.escape).join("<br>")+'</p>';
 if(!job){
 if(saved){const b=document.createElement("button");b.className="primary";b.textContent="Open saved session";b.onclick=()=>{dialog.close();navigate("sessions",openSession(saved))};box.append(b)}
 return}
 const {path,label,error}=job;
 const skip=reason=>{results.push(label+" · "+reason);next()};
 if(error)return skip(error);
 const fingerprint=JSON.stringify(path.map(p=>[p.t,p.lat,p.lon]));
 const hash=Array.from(new Uint8Array(await crypto.subtle.digest("SHA-256",new TextEncoder().encode(fingerprint))),v=>v.toString(16).padStart(2,"0")).join("");
 if(history.some(h=>h.imports?.includes(hash)))return skip("Duplicate skipped");
 const trips=readLocal(tripKey,[]);
 const entries=history.filter(h=>!h.sample);
 const ui=document.createElement("section");box.append(ui);ui.className="studio";
 ui.innerHTML='<b>'+Terrain.escape(label)+' · '+jobs.length+' remaining</b><label>Destination<select>'+['New personal session',...entries.map(h=>titleFor(h)+" · "+localMoment(h.start))].map((n,i)=>'<option value="'+i+'">'+Terrain.escape(n)+'</option>').join("")+'</select></label><input aria-label="Session name" maxlength="60"><select aria-label="Holiday"><option>No holiday</option>'+trips.map(t=>'<option>'+Terrain.escape(t.name)+'</option>').join("")+'</select><div></div><button class="primary">Save session</button><button class="secondary">Skip track</button>';
 const [dest,holiday]=ui.querySelectorAll("select"),field=ui.querySelector("input"),preview=ui.querySelector("div"),save=ui.querySelector(".primary");
 field.value=label.slice(0,60);dest.selectedIndex=target?1+entries.findIndex(h=>h.id===target.id):0;
 ui.querySelector(".secondary").onclick=()=>skip("Skipped");
 function update(){
 const old=openSession(entries[dest.selectedIndex-1]);
 field.hidden=holiday.hidden=!!old;
 const overlap=entries.some(h=>h.start<=path.at(-1).t&&h.start+h.elapsed*1000>=path[0].t);
 const proposed=old?combinePaths(old.path,path):path;
 save.disabled=true;
 if(!proposed||old?.trim||old?.editCount||old?.runRanges||old?.runOverride!=null){preview.textContent="Already covered or edited. Choose another destination or skip.";return}
 const payload=JSON.stringify(proposed),stats=JSON.parse(android.forecast(payload));
 if(!stats){preview.textContent="No usable continuous track. Check timestamps and GPS quality.";return}
 const summary=h=>timeLabel(h.elapsed)+" · "+measured(h.total,"distance")+" · "+measured(h.descent,"height")+" down · "+measured(h.maxSpeed,"speed")+" · "+h.runs+" runs";
 preview.innerHTML=(old?'<p>Original · '+summary(old)+'<br>Keep existing points. Only uncovered times will be added.</p>':overlap?'<p>Time overlaps saved history. Check destination to avoid counting twice.</p>':'')+
 routeSketch([old?.path||[],proposed.filter(p=>!old||p.slot!=null)])+'<p>'+localMoment(proposed[0].t)+' – '+localMoment(proposed.at(-1).t)+'</p><b>'+summary(stats)+'</b><p>Calculated from GPS · '+job.skipped+' skipped · '+proposed.filter((p,i)=>i&&(p.break||p.t-proposed[i-1].t>15000)).length+' gaps'+(path.some(p=>p.alt==null)?" · Missing elevation, downhill stats incomplete":"")+'</p>';
 save.textContent=old?"Confirm merge":"Save session";save.disabled=false;
 save.onclick=()=>{
 if(!old&&overlap&&!confirm("Save overlapping times as a separate activity?"))return;
 save.disabled=true;
 if(!android.personal(old?.id||"",JSON.stringify(old?.imports??null),hash,field.value.trim(),payload))return skip("Could not save. Check for duplicate or edited data.");
 loadHistory();saved=history.find(h=>h.imports?.includes(hash));
 if(!old&&holiday.selectedIndex&&saved){trips[holiday.selectedIndex-1].ids.push(saved.id);saveHolidays(trips)}
 if(selected)selected=openSession(history.find(h=>h.id===selected.id));render();skip("Saved")
 }}
 dest.onchange=update;update();
 }
 next()
 }
}
function sessionLinks(item){
 const trips=readLocal(tripKey,[]);
 return '<div class="review-links dashboard-review">'+button("Add GPX data","secondary","download","personal")+
 (item.priorSession?button("Undo merge","secondary","","undo-import"):"")+
 trips.map((t,i)=>t.ids.includes(item.id)?button(Terrain.escape(t.name),"secondary","sessions","holiday-return",'data-id="'+i+'"'):"").join("")+'</div>';
}
