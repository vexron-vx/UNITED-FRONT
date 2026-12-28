import * as THREE from 'three';
import {G,newGame,load,save,nextMonth,build,upgrade,repair,demolish,canBuild,upgradeCost,repairCost,trainable,recruit,moveUnits,attack,attackTargets,airTargets,proposePeace,atWar,cname,countryProvs,provNeeds,dateStr,recomputeCountry,armyPower} from './game.js';
import {NEEDS,BUILD,BUILD_ORDER,UNITS,UNIT_ORDER,BIOME_FA,fmtPop,fmtB,fa,LVL_COST} from './defs.js';
import {initLoader,loadTex,loadBin} from './assets.js';
import {M,initMap,refreshOwners,selectProvince,pick,flyTo,pan,zoom,refreshMarkers,explosion,attackAnim,strikeAnim,shells,tickMap,resizeMap} from './map.js';
import {PV,initProvince,openProvince,refreshSlot,refreshUnits,pickSlot,selectSlot,focusSlot,orbitRotate,orbitZoom,orbitPan,tickProvince,resizeProvince,setQuality,markBuilt} from './province.js';
import {unlock,sfx,setSound,ambience,radio} from './audio.js';
const $=id=>document.getElementById(id);
let renderer,W,geo,view='map',selP=-1,selSlot=-1,tmode=null,auto=false,autoT=0,quality=+(localStorage.getItem('wg_q')??1),sound=localStorage.getItem('wg_snd')!=='0';
const prog=(p,m)=>{$('lfill').style.width=(p*100)+'%';if(m)$('lmsg').textContent=m};
async function boot(){
  const cv=$('c');
  renderer=new THREE.WebGLRenderer({canvas:cv,antialias:quality>1,powerPreference:'high-performance'});
  renderer.outputColorSpace=THREE.SRGBColorSpace;renderer.toneMapping=THREE.ACESFilmicToneMapping;renderer.toneMappingExposure=1.05;
  applyQuality();renderer.setSize(innerWidth,innerHeight);
  initLoader(renderer);
  prog(.05,'بارگذاری نقشهٔ جهان…');
  W=await (await fetch('world.json')).json();prog(.25,'بارگذاری مرز کشورها و استان‌ها…');
  geo=await loadBin('geo.bin');const cb=await loadBin('cborder.bin');prog(.5,'بارگذاری تصویر ماهواره‌ای زمین…');
  const tex=await loadTex('earth.jpg');prog(.8,'ساخت نقشه…');
  G.W=W;
  const saved=localStorage.getItem('wg_save');
  prog(1,'آماده');
  const go=async()=>{prog(.9);await initMap(renderer,W,geo,cb,tex);initProvince(renderer);setQuality(quality);startGame()};
  $('loading').classList.add('hide');mainMenu(!!saved,go);
}
// ---------- cinematic helpers ----------
function embers(el,n){el.innerHTML='';for(let k=0;k<n;k++){const i=document.createElement('i');i.style.left=(Math.random()*100)+'%';i.style.animationDuration=(5+Math.random()*7)+'s';i.style.animationDelay=(-Math.random()*10)+'s';const z=1+Math.random()*2.5;i.style.width=i.style.height=z+'px';el.appendChild(i)}}
const TIPS=['اگر نیازهای مردم زیر ۵۰٪ بماند، اول اعتراض، بعد اغتشاش و در آخر انقلاب می‌شود.','ساختمان‌های سالم استانِ فتح‌شده مال تو می‌شوند؛ ویرانه‌ها را بازسازی کن.','ناو جنگی می‌تواند به استان‌های ساحلی دور حمله کند.','پادگان بساز تا بتوانی سرباز آموزش بدهی.','مالیات بالا پول بیشتر می‌دهد ولی مردم را عصبانی می‌کند.','با دو انگشت زوم کن؛ با «ورود و ساخت‌وساز» وارد نمای سه‌بعدی استان شو.','هدف: ۳۰٪ جمعیت جهان را زیر فرمان بگیر.'];
let tipT=0;function tips(on){clearInterval(tipT);if(!on)return;const f=()=>{$('ltip').textContent='💡 '+TIPS[Math.floor(Math.random()*TIPS.length)]};f();tipT=setInterval(f,3500)}
tips(true);
function mainMenu(hasSave,go){
  tips(false);const m=$('menuScr');m.classList.remove('hide');embers(m.querySelector('.embers'),28);
  const items=[];
  if(hasSave)items.push(['cont','big','▶ ادامهٔ نبرد','بازی ذخیره‌شده را ادامه بده']);
  items.push(['new',hasSave?'':'big','⚔ نبرد جدید','یک کشور انتخاب کن و فرمانده شو']);
  items.push(['opt','','⚙ تنظیمات','کیفیت گرافیک و صدا']);
  items.push(['help','','❔ راهنما','چطور بازی کنم']);
  $('mmenu').innerHTML=items.map(([id,c,t,d])=>`<button id="mm_${id}" class="${c}">${t}<small>${d}</small></button>`).join('');
  const leave=()=>{m.classList.add('hide')};
  if(hasSave)$('mm_cont').onclick=()=>{unlock();sfx('big');if(!load(W)){toast('ذخیره قابل بارگذاری نیست');return}leave();loadingAgain();setTimeout(go,30)};
  $('mm_new').onclick=()=>{unlock();sfx('click');leave();chooseCountry(go,()=>mainMenu(hasSave,go))};
  $('mm_opt').onclick=()=>{unlock();sfx('click');optPanel()};
  $('mm_help').onclick=()=>{unlock();sfx('click');modal(`<h2>❔ راهنما</h2>${HELP}<div class="row"><button id="mc">بستن</button></div>`);$('mc').onclick=closeModal};
}
function optPanel(){modal(`<h2>⚙ تنظیمات</h2><p>کیفیت گرافیک (اگر لگ داشت پایین بیار). «فوق‌العاده» مدل‌ها و بافت‌های HD را روشن می‌کند و برای گوشی سنگین‌تر است:</p><div class="row">${['پایین','متوسط','بالا','فوق‌العاده'].map((t,k)=>`<button data-q="${k}" class="${k===quality?'big':''}">${t}</button>`).join('')}</div><div class="row"><button id="ms">${sound?'🔊 صدا روشن':'🔇 صدا خاموش'}</button><button id="mc">بستن</button></div>`);
  $('modalBox').querySelectorAll('button[data-q]').forEach(b=>b.onclick=()=>{quality=+b.dataset.q;localStorage.setItem('wg_q',quality);applyQuality();renderer.setSize(innerWidth,innerHeight);optPanel()});
  $('ms').onclick=()=>{sound=!sound;localStorage.setItem('wg_snd',sound?'1':'0');setSound(sound);optPanel()};$('mc').onclick=closeModal}
let cineT=0;
function cine(img,k,h,info,btns,autoMs){
  const c=$('cine');clearTimeout(cineT);c.querySelector('.bg').style.backgroundImage=`url(img/${img}.jpg)`;
  $('cineK').textContent=k;$('cineH').textContent=h;
  $('cineI').innerHTML=(info||'')+`<div class="row" style="margin-top:10px">${(btns||[]).map((b,j)=>`<button id="cb${j}" class="${b[2]||''}">${b[0]}</button>`).join('')}<button id="cbX">ادامه ›</button></div>`;
  c.classList.remove('hide','shake');void c.offsetWidth;c.querySelectorAll('.bg,.flash,.k,.h,.info,.bars').forEach(e=>{e.style.animation='none';void e.offsetWidth;e.style.animation=''});
  if(img==='battle'||img==='air'||img==='defeat')c.classList.add('shake');
  embers(c.querySelector('.embers'),img==='victory'?10:22);
  const close=()=>{c.classList.add('hide');clearTimeout(cineT)};
  (btns||[]).forEach((b,j)=>$('cb'+j).onclick=()=>{close();b[1]()});$('cbX').onclick=close;
  if(autoMs)cineT=setTimeout(close,autoMs);
}
function applyQuality(){const d=devicePixelRatio||1;renderer.setPixelRatio([1,Math.min(1.5,d),Math.min(2,d),Math.min(2,d)][quality]);renderer.shadowMap.enabled=quality>0;renderer.shadowMap.type=THREE.PCFSoftShadowMap}
// ---------- country selection ----------
function chooseCountry(done,back){
  const scr=$('selScr');scr.classList.remove('hide');
  const list=Object.entries(W.countries).filter(([cc,c])=>c.pop>2e5&&W.prov.some(p=>p.c===cc)).sort((a,b)=>b[1].pop-a[1].pop);
  const render=q=>{$('cl').innerHTML=list.filter(([cc,c])=>!q||c.fa.includes(q)||c.name.toLowerCase().includes(q.toLowerCase())).slice(0,150).map(([cc,c],j)=>`<div class="citem" data-c="${cc}"><span><small style="color:#f2a516;margin-left:6px">${fa(j+1)}</small><b>${c.fa}</b></span><small>👥 ${fmtPop(c.pop)} · 💵 ${fa(Math.round(c.gdp/1000))} میلیارد</small></div>`).join('')};
  render('');$('cs').value='';$('cs').oninput=e=>render(e.target.value.trim());
  $('selBack').onclick=()=>{sfx('click');scr.classList.add('hide');back()};
  $('cl').onclick=e=>{const it=e.target.closest('.citem');if(!it)return;unlock();sfx('big');it.classList.add('on');setTimeout(()=>{scr.classList.add('hide');loadingAgain();setTimeout(async()=>{newGame(W,it.dataset.c);await done()},30)},250)};
}
function loadingAgain(){$('loading').classList.remove('hide');tips(true);prog(.9,'آماده‌سازی جهان و ارتش‌ها…')}
function startGame(){
  setSound(sound);tips(false);$('loading').classList.add('hide');$('hud').classList.remove('hide');
  const c=G.S.c[G.S.player];const cap=W.prov[c.cap];M.t.x=cap.x;M.t.z=-cap.y;M.t.d=Math.max(12,Math.min(70,Math.sqrt(countryProvs(G.S.player).reduce((a,i)=>a+W.prov[i].a,0))/45));
  refreshOwners();refreshMarkers();updateHud();
  G.listeners.push(onEvent);
  setupInput();requestAnimationFrame(loop);
  cine('battle','OPERATION START',`فرماندهٔ ${cname(G.S.player)}`,`<p style="margin:0;font-size:13.5px;line-height:1.8">کشور در دست توست. نیازهای مردم را برآورده کن، ارتش بساز و مرزهایت را گسترش بده.</p>`,[],6000);
}
// ---------- events ----------
const battleQueue=[];
function onEvent(t,d){
  if(t==='news'&&d.important&&/اغتشاش در|انقلاب/.test(d.t)&&G.S.month-(G.lastRiotCine??-99)>=6){G.lastRiotCine=G.S.month;sfx('alarm');cine('riot','CIVIL UNREST','اغتشاش در کشور!',`<p style="margin:0;font-size:13.5px">${d.t}</p><p style="font-size:12px;color:#fca">نیازهای مردم را برآورده کن یا مالیات را کم کن.</p>`,[['🏛️ دولت',()=>govPanel()]],auto?4000:0)}
  if(t==='news'&&d.important){const n=document.createElement('div');n.textContent=d.t;$('news').prepend(n);setTimeout(()=>n.remove(),7000);while($('news').children.length>5)$('news').lastChild.remove()}
  if(t==='battle'){const pl=G.S.player;const p=W.prov[d.to];const near=Math.abs(p.x-M.t.x)<M.t.d*1.2&&Math.abs(-p.y-M.t.z)<M.t.d;if(d.att===pl||d.def===pl||near)battleQueue.push(d)}
  if(t==='war'||t==='battle'||t==='month'){refreshOwners()}
  if(t==='build'&&view==='prov'&&d.i===PV.i){refreshSlot(d.slot)}
  if(t==='units'&&view==='prov'&&d.i===PV.i)refreshUnits();
  if(t==='move'&&view==='map'){sfx('march')}
  markersDirty=true;
}
let animBusy=0;
function runBattles(){
  if(view!=='map'||animBusy>1||!battleQueue.length)return;
  const d=battleQueue.shift();animBusy++;
  const pl=G.S.player;const u=G.S.pr[d.to].u;
  let kind=d.air?(d.lostA.jet!==undefined?'jet':d.lostA.heli!==undefined?'heli':'drone'):d.mode==='sea'?'ship':'tank';
  const me=d.att===pl,them=d.def===pl;const p=W.prov[d.to];
  const finish=()=>setTimeout(()=>{animBusy--;markersDirty=true;if(me||them)battleReport(d)},1100);
  const boomAt=()=>{const s=Math.max(0.5,M.t.d*0.04);for(let k=0;k<6;k++)explosion(p.x+(Math.random()-.5)*s*3,-p.y+(Math.random()-.5)*s*3,s*(1+Math.random()),k*0.18);sfx('big');setTimeout(()=>sfx('boom'),500);if(me||them)M.shake=0.6};
  if(d.air){
    const down=Object.values(d.lostA||{}).some(v=>v>0);
    if(them){sfx('siren');radio('r_incoming')}else if(me)radio('r_jets');
    sfx('jet');
    strikeAnim(d.from,d.to,kind,{down,
      onLaunch(){sfx('missile');if(me)setTimeout(()=>radio('r_launch'),200)},
      onSam(){sfx('aa');setTimeout(()=>sfx('gun'),300)},
      onIntercept(){sfx('boom');if(me)radio('r_down');else if(them)radio('r_intercept')},
      onCrash(){sfx('boom')},
      onHit(){boomAt();if(me)setTimeout(()=>radio('r_hit'),900)},
      onEnd:finish});
    return}
  if(me)radio('r_attack');if(them)sfx('siren');
  sfx(d.mode==='sea'?'big':'tank');
  shells(d.from,d.to,4,k=>{if(k===0)sfx('art')});
  setTimeout(()=>attackAnim(d.from,d.to,kind,()=>{boomAt();setTimeout(()=>sfx('gun'),200);
    if(me)setTimeout(()=>radio(d.win?'r_capture':'r_retreat'),900);else if(them)setTimeout(()=>radio(d.win?'r_retreat':'r_capture'),900);
    finish()}),700);
}
function lossStr(o){return Object.entries(o).filter(([k,v])=>v>0).map(([k,v])=>`${UNITS[k].ic}${fa(v)}`).join(' ')||'—'}
function battleReport(d){const pl=G.S.player;const me=d.att===pl;const good=me?d.win:!d.win;
  const title=d.air?(me?'بمباران انجام شد':'دشمن ما را بمباران کرد'):good?(me?'پیروزی! استان تصرف شد':'دفاع موفق'):(me?'حمله شکست خورد':'استان از دست رفت');
  const img=d.air?'air':good?(me?'victory':'battle'):'defeat';
  const k=d.air?'AIR STRIKE':good?(me?'VICTORY':'DEFENSE HELD'):(me?'ATTACK FAILED':'TERRITORY LOST');
  if(document.querySelector('#modal:not(.hide)'))return;
  cine(img,k,title,`<div class="kv"><span>استان</span><span>${W.prov[d.to].fa}</span><span>مهاجم</span><span>${cname(d.att)}</span><span>مدافع</span><span>${cname(d.def)}</span><span>تلفات مهاجم</span><span>${lossStr(d.lostA)}</span><span>تلفات مدافع</span><span>${lossStr(d.lostD)}</span><span>ساختمان ویران‌شده</span><span>${fa(d.ruined)}</span></div>`,[['🔍 دیدن استان',()=>enterProvince(d.to)]],auto?3500:0)}
// ---------- HUD ----------
function updateHud(){
  const S=G.S,c=recomputeCountry(S.player);
  $('cName').textContent=cname(S.player);$('hMoney').textContent=fmtB(c.money);$('hInc').textContent=(c.inc>=0?'+':'')+fmtB(c.inc);$('hInc').style.color=c.inc>=0?'#8f8':'#f88';
  $('hPop').textContent=fmtPop(c.pop);$('hSat').textContent=fa(Math.round(c.sat))+'٪';$('hUnrest').textContent=fa(Math.round(c.unrest))+'٪';
  $('hUnrestChip').style.borderColor=c.unrest>=75?'#f33':c.unrest>=50?'#f80':c.unrest>=25?'#fd4':'#33506a';
  $('hDate').textContent='📅 '+dateStr(S.month);
}
function doNext(){if(G.S.over)return;nextMonth();updateHud();sfx('coin');save();checkOver();if(view==='prov')openSlotPanel(selSlot);else if(selP>=0&&!tmode)provincePanel(selP)}
function checkOver(){const o=G.S.over;if(!o)return;auto=false;$('bAuto').textContent='▶️ خودکار';
  const msg=o==='win'?'🏆 تبریک! ۳۰٪ جمعیت جهان زیر فرمان توست. تو ابرقدرت جهان شدی!':o==='lose-rev'?'🔥 انقلاب شد! مردم از نیازهای برآورده‌نشده خسته شدند و دولتت سقوط کرد.':'🏳️ کشورت به‌طور کامل فتح شد.';
  cine(o==='win'?'victory':o==='lose-rev'?'riot':'defeat',o==='win'?'MISSION COMPLETE':'GAME OVER',o==='win'?'پیروزی':'پایان بازی',`<p style="margin:0;font-size:14px;line-height:1.8">${msg}</p>`,[['⚔ نبرد جدید',()=>{localStorage.removeItem('wg_save');location.reload()},'big']])}
// ---------- panels ----------
function modal(h){$('modalBox').innerHTML=h;$('modal').classList.remove('hide')}
function closeModal(){$('modal').classList.add('hide')}
$('modal').addEventListener('pointerdown',e=>{if(e.target.id==='modal'&&G.S)closeModal()});
function sheet(h,bind){$('sheetBody').innerHTML=h;$('sheet').classList.remove('hide');bind&&bind()}
function closeSheet(){$('sheet').classList.add('hide')}
$('sheetX').onclick=()=>{if(tmode){tmode=null}closeSheet()};document.querySelector('#sheet .grab').onclick=closeSheet;
let toastT=0;function toast(t){const e=$('toast');e.textContent=t;e.classList.add('on');clearTimeout(toastT);toastT=setTimeout(()=>e.classList.remove('on'),2200)}
function needBars(nd){return NEEDS.map(n=>{const v=Math.round(nd[n.k]*100);return `<div class="need">${n.ic} ${n.fa} <b style="float:left">${fa(v)}٪</b><div class="bar"><i style="width:${v}%;background:${v<40?'#e44':n.col}"></i></div></div>`}).join('')}
function unitsList(u){const r=UNIT_ORDER.filter(k=>u[k]>0).map(k=>`<span class="tag">${UNITS[k].ic} ${UNITS[k].fa}: ${fa(u[k])}</span>`).join('');return r||'<span class="tag">بدون نیرو</span>'}
function provincePanel(i){
  const S=G.S,p=W.prov[i],pr=S.pr[i],pl=S.player,mine=pr.o===pl;const nd=provNeeds(i);
  const blds=pr.b.filter(Boolean);const ruins=blds.filter(b=>b[2]).length;
  const war=!mine&&atWar(pl,pr.o);
  const canAtk=mine&&attackTargets(i).size>0,canAir=mine&&airTargets(i).length>0,tr=mine?trainable(i):[];
  sheet(`<h3>${p.fa} <small style="color:#9ab">(${cname(pr.o)})</small> ${war?'<span class="war">⚔️ در جنگ</span>':''}</h3>
  <div class="kv"><span>جمعیت</span><span>${fmtPop(pr.pop??p.p)}</span><span>نوع زمین</span><span>${BIOME_FA[p.b]||p.b}${p.co?' · ساحلی':''}</span><span>ساختمان‌ها</span><span>${fa(blds.length)} از ${fa(pr.b.length)}${ruins?` (🏚️ ${fa(ruins)} ویرانه)`:''}</span><span>قدرت دفاعی</span><span>${fa(Math.round(UNIT_ORDER.reduce((a,k)=>a+pr.u[k]*UNITS[k].def,0)))}</span></div>
  <div>${unitsList(pr.u)}</div>
  ${mine?`<details><summary style="margin:6px 0">نیازهای مردم این استان</summary>${needBars(nd)}</details>`:''}
  <div class="row">
   <button class="big" id="pEnter">🏗️ ${mine?'ورود و ساخت‌وساز (۳بعدی)':'دیدن استان (۳بعدی)'}</button>
   ${mine?`<button id="pMove">🚚 انتقال نیرو</button>`:''}
   ${canAtk?`<button class="red" id="pAtk">⚔️ حمله</button>`:''}
   ${canAir?`<button class="red" id="pAir">✈️ حملهٔ هوایی</button>`:''}
   ${tr.length?`<button class="gold" id="pRec">🪖 آموزش نیرو</button>`:''}
   ${war?`<button id="pPeace">🕊️ پیشنهاد صلح</button>`:''}
   ${!mine&&!war?`<button class="red" id="pDecl">اعلان جنگ</button>`:''}
  </div>`,()=>{
    $('pEnter').onclick=()=>enterProvince(i);
    if($('pMove'))$('pMove').onclick=()=>startTarget('move',i);
    if($('pAtk'))$('pAtk').onclick=()=>startTarget('attack',i);
    if($('pAir'))$('pAir').onclick=()=>startTarget('air',i);
    if($('pRec'))$('pRec').onclick=()=>recruitPanel(i);
    if($('pPeace'))$('pPeace').onclick=()=>{const e=proposePeace(pl,pr.o);toast(e||'🕊️ صلح برقرار شد');refreshOwners();provincePanel(i)};
    if($('pDecl'))$('pDecl').onclick=()=>{import('./game.js').then(g=>{g.declareWar(pl,pr.o);refreshOwners();provincePanel(i);sfx('alarm')})};
  });
}
function recruitPanel(i){
  const tr=trainable(i);const c=G.S.c[G.S.player];
  const back=()=>view==='prov'?openSlotPanel(selSlot):provincePanel(i);
  sheet(`<h3>🪖 آموزش نیرو در ${W.prov[i].fa}</h3><p style="font-size:12px;color:#9ab">پول: ${fmtB(c.money)} — نیروهای بیشتر با ساخت پادگان، پایگاه زرهی، هوایی و دریایی باز می‌شوند.</p>
   ${tr.map(k=>{const u=UNITS[k];return `<div class="unitrow"><span>${u.ic} ${u.fa}<br><small style="color:#9ab">حمله ${fa(u.atk)} · دفاع ${fa(u.def)} · ${fmtB(u.cost)}</small></span><span><button data-k="${k}" data-n="1">+۱</button> <button data-k="${k}" data-n="5">+۵</button> <button data-k="${k}" data-n="20">+۲۰</button></span></div>`}).join('')}
   <div class="row"><button id="rb">بازگشت</button></div>`,()=>{
     $('sheetBody').querySelectorAll('button[data-k]').forEach(b=>b.onclick=()=>{const e=recruit(G.S.player,i,b.dataset.k,+b.dataset.n);if(e){toast(e);return}sfx('march');updateHud();markersDirty=true;recruitPanel(i)});$('rb').onclick=back});
}
function startTarget(type,from){
  tmode={type,from};closeSheet();
  const label={move:'یک استان خودی را برای انتقال انتخاب کن',attack:'یک استان دشمن (همسایه یا ساحلی) را انتخاب کن',air:'یک هدف در برد هواپیماها انتخاب کن'}[type];
  sheet(`<h3>${type==='move'?'🚚 انتقال':type==='attack'?'⚔️ حمله':'✈️ حملهٔ هوایی'}</h3><p>${label}</p>${type==='attack'?'<div class="row"><label><input type="radio" name="fr" value="1" checked> همهٔ نیروها</label><label><input type="radio" name="fr" value="0.5"> نصف نیروها</label></div>':''}${type==='move'?'<div class="row"><label><input type="radio" name="fr" value="1" checked> همه</label><label><input type="radio" name="fr" value="0.5"> نصف</label></div>':''}<button id="tc">لغو</button>`,()=>{$('tc').onclick=()=>{tmode=null;M.uni.tgt.value=-1;closeSheet()}});
  toast(label);
}
function doTarget(j){
  const {type,from}=tmode;const pl=G.S.player;const fr=+(document.querySelector('input[name=fr]:checked')?.value||1);
  if(type==='move'){const e=moveUnits(pl,from,j,fr);if(e){toast(e);return}tmode=null;closeSheet();markersDirty=true;toast('✅ نیروها منتقل شدند');return}
  if(type==='attack'){const t=attackTargets(from);if(!t.has(j)){toast('این استان در دسترس حمله نیست');return}const r=attack(from,j,fr,t.get(j));tmode=null;closeSheet();if(r?.err)toast(r.err);updateHud();return}
  if(type==='air'){if(!airTargets(from).includes(j)){toast('خارج از برد');return}import('./game.js').then(g=>{const r=g.airStrike(from,j);if(r?.err)toast(r.err);tmode=null;closeSheet();updateHud()})}
}
function govPanel(){
  const S=G.S,c=recomputeCountry(S.player);const wars=Object.keys(S.wars).filter(k=>k.split('|').includes(S.player)).map(k=>k.split('|').find(x=>x!==S.player));
  modal(`<h2>🏛️ دولت ${cname(S.player)}</h2>
  <div class="kv"><span>درآمد ناخالص</span><span>${fmtB(c.gross)}</span><span>هزینهٔ ساختمان‌ها</span><span>${fmtB(c.bup)}</span><span>هزینهٔ ارتش</span><span>${fmtB(c.uup)}</span><span>درآمد خالص ماهانه</span><span>${fmtB(c.inc)}</span><span>استان‌ها</span><span>${fa(c.nprov)}</span><span>قدرت ارتش</span><span>${fa(Math.round(armyPower(S.player)))}</span></div>
  <div>💸 مالیات: <b id="tv">${fa(c.tax)}٪</b><input type="range" id="tax" min="10" max="50" value="${c.tax}"></div>
  <p style="font-size:12px;color:#9ab">مالیات بیشتر = پول بیشتر ولی ناآرامی بیشتر.</p>
  <h3>نیازهای مردم (کل کشور)</h3>${needBars(c.needs)}
  <div class="need">🔥 ناآرامی: <b>${fa(Math.round(c.unrest))}٪</b> ${c.unrest>=75?'(در آستانهٔ انقلاب!)':c.unrest>=50?'(اغتشاش)':c.unrest>=25?'(اعتراض)':'(آرام)'}<div class="bar"><i style="width:${c.unrest}%;background:#f53"></i></div></div>
  <p style="font-size:12px;color:#9ab">اگر نیازها کمتر از ۵۰٪ باشد ناآرامی بالا می‌رود؛ در ۱۰۰٪ انقلاب می‌شود.</p>
  <h3>جنگ‌ها</h3>${wars.length?wars.map(w=>`<div class="unitrow"><span class="war">⚔️ ${cname(w)}</span><button data-w="${w}">🕊️ صلح</button></div>`).join(''):'<p>در صلح هستی.</p>'}
  <h3>اخبار</h3><div style="font-size:12px;max-height:160px;overflow:auto">${S.log.slice(0,25).map(l=>`<div>• ${dateStr(l.m)}: ${l.t}</div>`).join('')}</div>
  <div class="row"><button id="gc">بستن</button></div>`);
  $('tax').oninput=e=>{c.tax=+e.target.value;$('tv').textContent=fa(c.tax)+'٪';updateHud()};
  $('modalBox').querySelectorAll('button[data-w]').forEach(b=>b.onclick=()=>{const e=proposePeace(S.player,b.dataset.w);toast(e||'🕊️ صلح شد');refreshOwners();govPanel()});
  $('gc').onclick=closeModal;
}
function menuPanel(){
  modal(`<h2>⚙️ تنظیمات</h2>
  <p>کیفیت گرافیک (اگر لگ داشت پایین بیار). «فوق‌العاده» مدل‌ها و بافت‌های HD را روشن می‌کند و برای گوشی سنگین‌تر است:</p><div class="row">${['پایین','متوسط','بالا','فوق‌العاده'].map((t,k)=>`<button data-q="${k}" class="${k===quality?'big':''}">${t}</button>`).join('')}</div>
  <div class="row"><button id="ms">${sound?'🔊 صدا روشن':'🔇 صدا خاموش'}</button><button id="msv">💾 ذخیره</button><button class="red" id="mn">بازی جدید</button></div>
  ${HELP}
  <div class="row"><button id="mc">بستن</button></div>`);
  $('modalBox').querySelectorAll('button[data-q]').forEach(b=>b.onclick=()=>{quality=+b.dataset.q;localStorage.setItem('wg_q',quality);applyQuality();renderer.setSize(innerWidth,innerHeight);setQuality(quality);if(view==='prov')enterProvince(PV.i);menuPanel()});
  $('ms').onclick=()=>{sound=!sound;localStorage.setItem('wg_snd',sound?'1':'0');setSound(sound);menuPanel()};
  $('msv').onclick=()=>toast(save()?'💾 ذخیره شد':'ذخیره نشد');
  $('mn').onclick=()=>{if(confirm('بازی فعلی پاک شود؟')){localStorage.removeItem('wg_save');location.reload()}};
  $('mc').onclick=closeModal;
}
const HELP=`<h3>راهنما</h3><div style="font-size:13px;line-height:1.9">
  • با یک انگشت نقشه را جابه‌جا کن، با دو انگشت زوم کن.<br>• روی استان بزن تا اطلاعاتش بیاید. «ورود و ساخت‌وساز» نمای سه‌بعدی استان را باز می‌کند.<br>
  • روی زمین‌های خالی (دایره +) بزن و ساختمان بساز. ساختمان‌ها نیاز مردم را برآورده می‌کنند.<br>• پادگان و پایگاه‌ها اجازهٔ آموزش نیرو می‌دهند.<br>
  • نیروی زمینی فقط به استان همسایه حمله می‌کند؛ ناو جنگی به استان‌های ساحلی دور؛ جنگنده و پهپاد بمباران می‌کنند.<br>• وقتی استانی را بگیری، ساختمان‌های سالمش مال تو می‌شود و ویرانه‌ها را می‌توانی بازسازی کنی.<br>• هدف: ۳۰٪ جمعیت جهان را تصاحب کن.</div>`;
// ---------- province view ----------
async function enterProvince(i){
  closeSheet();tmode=null;view='prov';selSlot=-1;ambience('province');
  $('hud').querySelector('#bottom').classList.add('hide');$('pview').classList.remove('hide');
  const mine=G.S.pr[i].o===G.S.player;$('pTitle').textContent=`${W.prov[i].fa} · ${cname(G.S.pr[i].o)}`;$('pHint').textContent=mine?'روی زمین‌های خالی (دایره +) بزن تا بسازی · روی ساختمان بزن برای ارتقا':'این استان مال تو نیست — فقط تماشا';
  await openProvince(i,geo);selectSlot(-1);
}
function exitProvince(){view='map';ambience('map');closeSheet();$('pview').classList.add('hide');$('hud').querySelector('#bottom').classList.remove('hide');markersDirty=true;if(selP>=0)provincePanel(selP)}
$('pBack').onclick=()=>{sfx('click');exitProvince()};
function openSlotPanel(k){
  if(view!=='prov')return;const i=PV.i;if(k<0){closeSheet();return}
  const pr=G.S.pr[i],b=pr.b[k],pl=G.S.player,mine=pr.o===pl;const c=G.S.c[pl];
  const tr=mine?trainable(i):[];
  const recBtn=tr.length?`<button class="gold" id="sRec">🪖 آموزش نیرو</button>`:'';
  if(!b){
    if(!mine){sheet(`<h3>زمین خالی</h3><p>این استان مال ${cname(pr.o)} است.</p>`);return}
    sheet(`<h3>🏗️ ساخت در زمین خالی</h3><p style="font-size:12px;color:#9ab">پول: ${fmtB(c.money)}</p><div class="grid">${BUILD_ORDER.map(t=>{const d=BUILD[t];const e=canBuild(pl,i,t);const eff=d.need?`${NEEDS.find(n=>n.k===d.need).ic} +${fa(Math.round(d.cov*100))}٪ ${NEEDS.find(n=>n.k===d.need).fa}`:'';const inc=d.inc?` · 💰+${fmtB(d.inc)}/ماه`:'';const tr2=d.trains?' · آموزش: '+d.trains.map(x=>UNITS[x].ic).join(''):'';
      return `<div class="card ${e?'dis':''}" data-t="${t}"><b>${d.ic} ${d.fa}</b><span class="cost">${fmtB(d.cost)}</span><br><small>${eff}${inc}${tr2}${d.def?' · 🛡️ دفاع':''}</small>${e&&e!=='پول کافی نیست'?`<br><small style="color:#f99">${e}</small>`:''}</div>`}).join('')}</div><div class="row">${recBtn}</div>`,()=>{
      $('sheetBody').querySelectorAll('.card').forEach(el=>el.onclick=()=>{markBuilt(k);const e=build(pl,i,k,el.dataset.t);if(e){markBuilt(-1);toast(e);return}sfx('build');if(Math.random()<0.5)setTimeout(()=>radio('r_build'),400);updateHud();toast('✅ '+BUILD[el.dataset.t].fa+' ساخته شد');openSlotPanel(k)});if($('sRec'))$('sRec').onclick=()=>recruitPanel(i)});
    return}
  const d=BUILD[b[0]];
  const eff=d.need?`${NEEDS.find(n=>n.k===d.need).ic} پوشش ${NEEDS.find(n=>n.k===d.need).fa}: ${fa(Math.round(d.cov*[0,1,1.8,2.5][b[1]]*100))}٪`:'';
  sheet(`<h3>${d.ic} ${d.fa} ${b[2]?'<span class="war">(ویرانه)</span>':'⭐'.repeat(b[1])}</h3><p style="font-size:13px">${b[2]?'این ساختمان در جنگ یا اغتشاش ویران شده و کار نمی‌کند.':eff}${d.inc&&!b[2]?` · 💰 درآمد +${fmtB(d.inc*[0,1,1.8,2.5][b[1]])}/ماه`:''}</p>
   ${mine?`<div class="row">${b[2]?`<button class="big" id="sRep">🔧 بازسازی (${fmtB(repairCost(b))})</button>`:b[1]<3?`<button class="big" id="sUp">⬆️ ارتقا به سطح ${fa(b[1]+1)} (${fmtB(upgradeCost(b))})</button>`:''}${d.nobuild?'':'<button class="red" id="sDem">🧨 تخریب</button>'}${recBtn}</div>`:''}`,()=>{
     if($('sRep'))$('sRep').onclick=()=>{const e=repair(pl,i,k);if(e)return toast(e);sfx('build');updateHud();openSlotPanel(k)};
     if($('sUp'))$('sUp').onclick=()=>{markBuilt(k);const e=upgrade(pl,i,k);if(e){markBuilt(-1);return toast(e)}sfx('build');updateHud();openSlotPanel(k)};
     if($('sDem'))$('sDem').onclick=()=>{demolish(pl,i,k);sfx('boom');updateHud();openSlotPanel(k)};
     if($('sRec'))$('sRec').onclick=()=>recruitPanel(i)});
}
// ---------- buttons ----------
$('bNext').onclick=()=>{sfx('click');doNext()};
$('bAuto').onclick=()=>{auto=!auto;$('bAuto').textContent=auto?'⏸️ توقف':'▶️ خودکار';autoT=0};
$('bHome').onclick=()=>{const c=G.S.c[G.S.player];const p=W.prov[c.cap];flyTo(p.x,-p.y,Math.max(8,Math.min(30,M.t.d)))};
$('bGov').onclick=()=>{sfx('click');govPanel()};
$('bMode').onclick=()=>{M.uni.mode.value=M.uni.mode.value>0.5?0:1;$('bMode').textContent=M.uni.mode.value>0.5?'🗺️ سیاسی':'🛰️ طبیعی'};
$('bMenu').onclick=()=>{sfx('click');menuPanel()};
// ---------- input ----------
const ptrs=new Map();let downInfo=null,pinch=null;let markersDirty=true;
function setupInput(){
  const cv=$('c');
  cv.addEventListener('pointerdown',e=>{cv.setPointerCapture(e.pointerId);ptrs.set(e.pointerId,{x:e.clientX,y:e.clientY});if(ptrs.size===1)downInfo={x:e.clientX,y:e.clientY,t:performance.now(),moved:false};else{downInfo&&(downInfo.moved=true);pinch=null}});
  cv.addEventListener('pointermove',e=>{const p=ptrs.get(e.pointerId);if(!p)return;const dx=e.clientX-p.x,dy=e.clientY-p.y;
    if(ptrs.size===1){if(downInfo&&Math.hypot(e.clientX-downInfo.x,e.clientY-downInfo.y)>8)downInfo.moved=true;if(downInfo?.moved){if(view==='map'){pan(dx,dy);markersDirty=true}else orbitRotate(dx,dy)}}
    p.x=e.clientX;p.y=e.clientY;
    if(ptrs.size===2){const [a,b]=[...ptrs.values()];const d=Math.hypot(a.x-b.x,a.y-b.y),mx=(a.x+b.x)/2,my=(a.y+b.y)/2;
      if(pinch){const f=pinch.d/d;if(view==='map'){zoom(f,mx,my);pan(mx-pinch.mx,my-pinch.my)}else{orbitZoom(f);orbitPan(mx-pinch.mx,my-pinch.my)}markersDirty=true}
      pinch={d,mx,my}}});
  const up=e=>{ptrs.delete(e.pointerId);if(ptrs.size<2)pinch=null;if(ptrs.size===0&&downInfo&&!downInfo.moved&&performance.now()-downInfo.t<450)onTap(e.clientX,e.clientY);if(ptrs.size===0)downInfo=null};
  cv.addEventListener('pointerup',up);cv.addEventListener('pointercancel',e=>{ptrs.delete(e.pointerId);downInfo=null;pinch=null});
  cv.addEventListener('wheel',e=>{e.preventDefault();const f=Math.exp(e.deltaY*0.0015);if(view==='map'){zoom(f,e.clientX,e.clientY);markersDirty=true}else orbitZoom(f)},{passive:false});
  addEventListener('resize',()=>{renderer.setSize(innerWidth,innerHeight);resizeMap();resizeProvince()});
}
function onTap(x,y){
  unlock();
  if(view==='map'){const i=pick(x,y);if(i<0){selP=-1;selectProvince(-1);if(!tmode)closeSheet();return}
    sfx('click');if(tmode){doTarget(i);return}selP=i;selectProvince(i);provincePanel(i)}
  else{const k=pickSlot(x,y);selSlot=k;selectSlot(k);if(k>=0){sfx('click');focusSlot(k)}openSlotPanel(k)}
}
// ---------- loop ----------
let last=performance.now(),fpsN=0,fpsT=0,mkT=0;
function loop(now){
  requestAnimationFrame(loop);const dt=Math.min(0.1,(now-last)/1000);last=now;const time=now/1000;
  fpsN++;fpsT+=dt;if(fpsT>1){$('fps').textContent=fa(fpsN)+' fps';fpsN=0;fpsT=0}
  if(auto&&!G.S.over){autoT+=dt;if(autoT>3){autoT=0;doNext()}}
  if(view==='map'){
    mkT+=dt;if(markersDirty&&mkT>0.4){markersDirty=false;mkT=0;refreshMarkers()}
    runBattles();
    if(tmode){const t=tmode.type==='attack'?[...attackTargets(tmode.from).keys()]:[];M.uni.tgt.value=-1}
    tickMap(dt,time);renderer.render(M.scene,M.cam);
  }else{tickProvince(dt,time);renderer.render(PV.scene,PV.cam)}
}
boot().catch(e=>{console.error(e);$('lmsg').textContent='خطا: '+e.message});

