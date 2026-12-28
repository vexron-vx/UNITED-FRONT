// Pure game logic: state, economy, needs, unrest, battles, AI
import {NEEDS,BUILD,UNITS,UNIT_ORDER,LVL_COV,LVL_COST,MONTHS,fa,fmtB} from './defs.js';
export const G={W:null,S:null,listeners:[]};
let rnd=Math.random;
export function emit(type,data){for(const f of G.listeners)f(type,data)}
export const P=i=>G.W.prov[i];
export const C=c=>G.S.c[c];

export function slotCount(p){return Math.round(14+Math.min(12,p.p/1e6*1.4))}
export function buildCost(t,lvl){return BUILD[t].cost*LVL_COST[lvl]}
function emptyUnits(){const u={};for(const k of UNIT_ORDER)u[k]=0;return u}

export function newGame(W,player){
  G.W=W;
  const S={v:2,player,month:0,c:{},pr:[],wars:{},log:[],over:null,tax:25};
  // provinces by country
  const byC={};
  W.prov.forEach((p,i)=>{(byC[p.c]=byC[p.c]||[]).push(i)});
  for(const cc in byC){
    const ci=W.countries[cc]||{fa:cc,pop:1e5,gdp:200};
    const gdp=Math.max(0.2,(ci.gdp||200)/1000);
    const ids=byC[cc];
    const cap=ids.reduce((a,b)=>W.prov[b].p>W.prov[a].p?b:a,ids[0]);
    const pc=(ci.gdp||200)*1e6/Math.max(1,ci.pop); // gdp per capita $
    const dev=Math.min(1,Math.max(0.15,Math.log10(Math.max(300,pc))/4.8-0.45)); //0.15..1
    S.c[cc]={money:5+Math.sqrt(gdp)*1.5,gdp,dev,unrest:Math.max(0,22-dev*25+rndr(-4,4)),tax:25,cap,alive:true,sat:60,inc:0,ai:cc!==player,aggr:(ci.pop||0)<3e5?0:Math.random(),lastWar:-99};
  }
  W.prov.forEach((p,i)=>{
    const n=slotCount(p);const c=S.c[p.c];const b=new Array(n).fill(null);
    // initial buildings to reach dev-based coverage
    let k=0;const put=(t,l=1)=>{if(k<n)b[k++]=[t,l,0]};
    if(i===c.cap){put('hall');}
    const target=0.22+c.dev*0.42;
    const plan=[['farm'],['house','apart'],['factory','office'],['hospital'],['police'],['power']];
    for(const opts of plan){let cov=0;const nd=BUILD[opts[0]].need;if(i===c.cap&&nd==='security')cov+=0.2;
      let guard=0;while(cov<target&&k<n-3&&guard++<5){const t=c.dev>0.6&&opts[1]&&Math.random()<0.5?opts[1]:opts[0];const l=c.dev>0.75&&Math.random()<0.4?2:1;put(t,l);cov+=BUILD[t].cov*LVL_COV[l]}}
    if(i===c.cap){put('barracks');if(c.gdp>15)put('base');if(c.gdp>60)put('airbase')}
    S.pr[i]={o:p.c,b,u:emptyUnits(),dmg:0};
  });
  // ports in most populous coastal province; initial armies
  for(const cc in byC){
    const c=S.c[cc];const ids=byC[cc];
    const coast=ids.filter(i=>W.prov[i].co).sort((a,b)=>W.prov[b].p-W.prov[a].p);
    if(coast.length&&c.gdp>20){const pr=S.pr[coast[0]];const k=pr.b.indexOf(null);if(k>=0)pr.b[k]=['port',1,0]}
    const s=Math.sqrt(c.gdp);
    const army={inf:Math.round(4+s*1.6),ifv:Math.round(s*0.5),tank:Math.round(s*0.8),art:Math.round(s*0.35),drone:Math.round(s*0.2),heli:Math.round(s*0.15),jet:Math.round(s*0.25),ship:coast.length?Math.round(s*0.08):0,sub:coast.length?Math.round(s*0.04):0,carrier:coast.length&&c.gdp>2000?Math.round(s/60):0};
    // distribute: border provinces get more
    const border=ids.filter(i=>W.prov[i].adj.some(j=>W.prov[j].c!==cc));
    const pool=(border.length?border:ids);
    for(const k of UNIT_ORDER){let n=army[k];
      if(UNITS[k].kind==='sea'){if(coast.length)S.pr[coast[0]].u[k]+=n;continue}
      if(UNITS[k].kind==='air'){S.pr[c.cap].u[k]+=n;continue}
      const capShare=Math.round(n*0.25);S.pr[c.cap].u[k]+=capShare;n-=capShare;
      for(let j=0;j<n;j++)S.pr[pool[j%pool.length]].u[k]++;}
  }
  G.S=S;cpCache=null;recomputeAll();
  return S;
}
function rndr(a,b){return a+Math.random()*(b-a)}

// ---------- needs & economy ----------
export function provNeeds(i){
  const pr=G.S.pr[i];const r={};for(const n of NEEDS)r[n.k]=0;
  for(const b of pr.b){if(!b||b[2])continue;const d=BUILD[b[0]];if(d.need)r[d.need]+=d.cov*LVL_COV[b[1]]}
  for(const k in r)r[k]=Math.min(1,r[k]);
  return r;
}
export function provDefense(i){let d=0;for(const b of G.S.pr[i].b){if(!b||b[2])continue;const x=BUILD[b[0]];if(x.def)d+=x.def*LVL_COV[b[1]]}return d}
export function hasBuilding(i,t){return G.S.pr[i].b.some(b=>b&&b[0]===t&&!b[2])}
export function provIncome(i){
  const p=G.W.prov[i],pr=G.S.pr[i],c=G.S.c[pr.o];
  let inc=0;for(const b of pr.b){if(!b||b[2])continue;const d=BUILD[b[0]];if(d.inc){let v=d.inc*LVL_COV[b[1]];if(d.oil&&(p.b==='desert'||p.b==='steppe'))v*=1.6;inc+=v}}
  return inc;
}
let cpCache=null;export function invalidateOwners(){cpCache=null}
export function countryProvs(cc){if(!cpCache){cpCache={};G.S.pr.forEach((p,i)=>{(cpCache[p.o]=cpCache[p.o]||[]).push(i)})}return (cpCache[cc]||[]).slice()}
export function recomputeCountry(cc){
  const c=G.S.c[cc];const ids=countryProvs(cc);
  let pop=0,sat={};for(const n of NEEDS)sat[n.k]=0;let binc=0,bup=0,uup=0;
  for(const i of ids){const p=G.W.prov[i];const pp=G.S.pr[i];pop+=pp.pop??p.p;const nd=provNeeds(i);for(const k in nd)sat[k]+=nd[k]*(pp.pop??p.p);binc+=provIncome(i);
    for(const b of pp.b)if(b&&!b[2])bup+=BUILD[b[0]].cost*LVL_COST[b[1]]*0.012;
    for(const k in pp.u)uup+=pp.u[k]*UNITS[k].up;}
  for(const k in sat)sat[k]=pop?sat[k]/pop:0;
  const avg=NEEDS.reduce((a,n)=>a+sat[n.k],0)/NEEDS.length;
  // base income from real GDP of land owned (proportional to population share of original GDP)
  let base=0;for(const i of ids){const p=G.W.prov[i];const oc=G.S.c[p.c];const ocPop=(G.W.countries[p.c]||{pop:1}).pop||1;base+=(1.2+0.36*Math.sqrt(oc.gdp))*Math.min(1,(G.S.pr[i].pop??p.p)/ocPop)}
  const unrestMul=c.unrest>=75?0.6:c.unrest>=50?0.8:c.unrest>=25?0.95:1;
  const gross=(base*(0.55+0.45*sat.jobs)+binc)*(c.tax/25)*unrestMul;
  Object.assign(c,{pop,needs:sat,sat:avg*100,gross,bup,uup,inc:gross-bup-uup,nprov:ids.length,alive:ids.length>0});
  return c;
}
export function recomputeAll(){for(const cc in G.S.c)recomputeCountry(cc)}
export function armyPower(cc){let a=0;for(const i of countryProvs(cc)){const pr=G.S.pr[i];for(const k in pr.u)a+=pr.u[k]*(UNITS[k].atk+UNITS[k].def)/2}return a}
export function provPower(i,mode){const u=G.S.pr[i].u;let s=0;for(const k in u)s+=u[k]*UNITS[k][mode];return s}

// ---------- actions ----------
export function canBuild(cc,i,t){
  const p=G.W.prov[i],pr=G.S.pr[i],d=BUILD[t],c=G.S.c[cc];
  if(pr.o!==cc)return 'این استان مال تو نیست';
  if(d.nobuild)return 'قابل ساخت نیست';
  if(d.coast&&!p.co)return 'فقط استان ساحلی';
  if(c.money<d.cost)return 'پول کافی نیست';
  return null;
}
export function build(cc,i,slot,t){
  const e=canBuild(cc,i,t);if(e)return e;const pr=G.S.pr[i];if(pr.b[slot])return 'این زمین پر است';
  G.S.c[cc].money-=BUILD[t].cost;pr.b[slot]=[t,1,0];recomputeCountry(cc);emit('build',{i,slot,t});return null;
}
export function upgrade(cc,i,slot){
  const pr=G.S.pr[i],b=pr.b[slot];if(!b||b[2]||b[1]>=3)return 'امکان ارتقا نیست';
  const cost=buildCost(b[0],b[1]+1)-buildCost(b[0],b[1]);if(G.S.c[cc].money<cost)return 'پول کافی نیست';
  G.S.c[cc].money-=cost;b[1]++;recomputeCountry(cc);emit('build',{i,slot});return null;
}
export function upgradeCost(b){return buildCost(b[0],b[1]+1)-buildCost(b[0],b[1])}
export function repairCost(b){return buildCost(b[0],b[1])*0.5}
export function repair(cc,i,slot){const b=G.S.pr[i].b[slot];if(!b||!b[2])return 'خراب نیست';const k=repairCost(b);if(G.S.c[cc].money<k)return 'پول کافی نیست';G.S.c[cc].money-=k;b[2]=0;recomputeCountry(cc);emit('build',{i,slot});return null}
export function demolish(cc,i,slot){const pr=G.S.pr[i];if(pr.b[slot]?.[0]==='hall')return 'ساختمان دولت قابل تخریب نیست';pr.b[slot]=null;recomputeCountry(cc);emit('build',{i,slot});return null}
export function trainable(i){const s=new Set();for(const b of G.S.pr[i].b){if(!b||b[2])continue;const t=BUILD[b[0]].trains;if(t)t.forEach(x=>s.add(x))}return UNIT_ORDER.filter(k=>s.has(k))}
export function recruit(cc,i,k,n){const c=G.S.c[cc];const cost=UNITS[k].cost*n;if(G.S.pr[i].o!==cc)return 'استان مال تو نیست';if(!trainable(i).includes(k))return 'ساختمان آموزشی لازم است';if(c.money<cost)return 'پول کافی نیست';c.money-=cost;G.S.pr[i].u[k]+=n;recomputeCountry(cc);emit('units',{i});return null}
export function moveUnits(cc,from,to,frac=1){
  const a=G.S.pr[from],b=G.S.pr[to];if(a.o!==cc||b.o!==cc)return 'هر دو استان باید مال تو باشند';
  const near=G.W.prov[from].adj.includes(to);const dist=pdist(from,to);
  let moved=0;for(const k in a.u){const kind=UNITS[k].kind;
    if(kind==='land'&&!near)continue;if(kind==='sea'&&!(G.W.prov[to].co))continue;if(kind==='air'&&dist>40)continue;
    const n=Math.floor(a.u[k]*frac+(frac>=1?0:0.5));a.u[k]-=n;b.u[k]+=n;moved+=n}
  if(!moved)return 'نیرویی قابل انتقال نیست (نیروی زمینی فقط به استان همسایه می‌رود)';
  emit('units',{i:from});emit('move',{from,to,cc});return null;
}
export function pdist(a,b){const A=G.W.prov[a],B=G.W.prov[b];const dx=(A.x-B.x)*Math.cos((A.y+B.y)/2*Math.PI/180);return Math.hypot(dx,A.y-B.y)}
export const warKey=(a,b)=>a<b?a+'|'+b:b+'|'+a;
export const atWar=(a,b)=>!!G.S.wars[warKey(a,b)];
export function declareWar(a,b){if(a===b||atWar(a,b))return;G.S.wars[warKey(a,b)]={since:G.S.month};G.S.c[a].lastWar=G.S.month;news(`⚔️ ${cname(a)} به ${cname(b)} اعلان جنگ کرد`,a===G.S.player||b===G.S.player);emit('war',{a,b})}
export function makePeace(a,b){delete G.S.wars[warKey(a,b)];news(`🕊️ ${cname(a)} و ${cname(b)} صلح کردند`,a===G.S.player||b===G.S.player);emit('war',{a,b})}
export function proposePeace(a,b){
  const w=G.S.wars[warKey(a,b)];if(!w)return 'در جنگ نیستید';
  const pa=armyPower(a),pb=armyPower(b);const len=G.S.month-w.since;
  const chance=0.15+Math.min(0.4,len*0.05)+(pa>pb?0.3:0)-(G.S.c[b].aggr*0.2);
  if(Math.random()<chance){makePeace(a,b);return null}
  return `${cname(b)} پیشنهاد صلح را رد کرد`;
}
export const cname=cc=>(G.W.countries[cc]||{}).fa||cc;
export function news(t,important){G.S.log.unshift({m:G.S.month,t});if(G.S.log.length>60)G.S.log.pop();emit('news',{t,important})}

// targets an attacker in province i may hit
export function attackTargets(i){
  const pr=G.S.pr[i],p=G.W.prov[i];const res=new Map();
  const u=pr.u;const land=u.inf+u.ifv+u.tank+u.art;const sea=u.ship+u.sub+u.carrier;
  if(land>0)for(const j of p.adj)if(G.S.pr[j].o!==pr.o)res.set(j,'land');
  if(sea>0&&p.co)G.W.prov.forEach((q,j)=>{if(q.co&&G.S.pr[j].o!==pr.o&&!res.has(j)&&pdist(i,j)<(u.carrier?35:20))res.set(j,'sea')});
  return res;
}
export function airTargets(i){
  const pr=G.S.pr[i];const u=pr.u;let range=0;for(const k of ['drone','heli','jet'])if(u[k]>0)range=Math.max(range,UNITS[k].range);
  if(u.carrier>0&&u.jet>0)range+=10;
  const res=[];if(!range)return res;
  G.W.prov.forEach((q,j)=>{if(G.S.pr[j].o!==pr.o&&pdist(i,j)<=range)res.push(j)});return res;
}
// resolve ground/sea attack. frac = share of units sent
export function attack(from,to,frac=1,mode='land'){
  const A=G.S.pr[from],D=G.S.pr[to];const att=A.o,def=D.o;if(att===def)return null;
  if(!atWar(att,def))declareWar(att,def);
  const send={};for(const k in A.u){const kind=UNITS[k].kind;if(kind==='air'&&mode!=='land')continue;if(mode==='land'&&kind==='sea')continue;if(mode==='sea'&&kind==='air')continue;send[k]=Math.floor(A.u[k]*frac+0.5);if(frac>=1)send[k]=A.u[k]}
  // air units nearby support (heli/jets in source)
  let ap=0;for(const k in send)ap+=send[k]*UNITS[k].atk;
  if(ap<=0)return {err:'نیرویی برای حمله نیست'};
  const p=G.W.prov[to];const terrain=(p.b==='forest'||p.b==='jungle'||p.b==='taiga')?1.25:p.b==='snow'?1.3:1;
  const pop=D.pop??p.p;const militia=1.5+Math.sqrt(pop/1e5)*0.8*(G.S.c[def].dev+0.4);
  let dp=(provPower(to,'def')+militia)*(1+provDefense(to))*terrain;
  if(to===G.S.c[def].cap)dp*=1.3;
  const ra=ap*rndr(0.8,1.2),rd=dp*rndr(0.8,1.2);const win=ra>rd;
  const ratio=ra/(ra+rd);
  const aLoss=Math.min(0.85,Math.max(0.05,(1-ratio)*0.8));const dLoss=win?1:Math.min(0.9,Math.max(0.08,ratio*0.75));
  const lostA={},lostD={};
  for(const k in send){const l=Math.round(send[k]*aLoss*rndr(0.7,1.2));const lc=Math.min(send[k],l);lostA[k]=lc;send[k]-=lc;A.u[k]-=lc}
  for(const k in D.u){const l=Math.min(D.u[k],Math.round(D.u[k]*dLoss*rndr(0.8,1.1)));lostD[k]=l;D.u[k]-=l}
  // civilian buildings damage
  let ruined=0;const dmgP=0.1+0.3*Math.min(1,dp/ap)+(send.art||0)*0.01+(send.jet||0)*0.01;
  D.b.forEach(b=>{if(b&&!b[2]&&b[0]!=='hall'&&Math.random()<dmgP){b[2]=1;ruined++}});
  if(win){
    // survivors of defender retreat
    const back=p.adj.find(j=>G.S.pr[j].o===def);
    for(const k in D.u){if(back!==undefined)G.S.pr[back].u[k]+=D.u[k];D.u[k]=0}
    for(const k in send){A.u[k]-=send[k];D.u[k]+=send[k]}
    D.o=att;cpCache=null;D.pop=Math.round((D.pop??p.p)*0.97);
    if(to===G.S.c[def].cap){const left=countryProvs(def);if(left.length){G.S.c[def].cap=left.reduce((a,b)=>G.W.prov[b].p>G.W.prov[a].p?b:a);G.S.c[def].unrest=Math.min(100,G.S.c[def].unrest+15)}}
    G.S.c[def].unrest=Math.min(100,G.S.c[def].unrest+3);
  } else {G.S.c[att].unrest=Math.min(100,G.S.c[att].unrest+1)}
  recomputeCountry(att);recomputeCountry(def);
  if(!countryProvs(def).length){G.S.c[def].alive=false;for(const k in G.S.wars)if(k.split('|').includes(def))delete G.S.wars[k];news(`🏳️ ${cname(def)} به طور کامل فتح شد!`,true)}
  const r={from,to,att,def,win,lostA,lostD,ruined,mode,ap:ra,dp:rd};
  const imp=att===G.S.player||def===G.S.player;
  news(win?`🔥 ${cname(att)} استان ${G.W.prov[to].fa} (${cname(def)}) را تصرف کرد`:`🛡️ حملهٔ ${cname(att)} به ${G.W.prov[to].fa} شکست خورد`,imp);
  emit('battle',r);return r;
}
export function airStrike(from,to){
  const A=G.S.pr[from],D=G.S.pr[to];const att=A.o,def=D.o;if(!atWar(att,def))declareWar(att,def);
  const dist=pdist(from,to);let ap=0;const used={};
  for(const k of ['drone','heli','jet']){if(A.u[k]>0&&UNITS[k].range+(A.u.carrier&&k==='jet'?10:0)>=dist){used[k]=A.u[k];ap+=A.u[k]*UNITS[k].atk}}
  if(!ap)return {err:'هواپیمایی در برد نیست'};
  const aa=(D.u.jet*4+D.u.heli*1+D.u.ship*2+D.u.carrier*5)+provDefense(to)*5+1;
  const lostA={};for(const k in used){const l=Math.min(A.u[k],Math.round(used[k]*Math.min(0.5,aa/(ap+aa)*0.6)*rndr(0.5,1.2)));lostA[k]=l;A.u[k]-=l}
  const dmg=Math.min(0.6,ap/(ap+aa+provPower(to,'def')*0.5)*0.6);const lostD={};
  for(const k in D.u){const l=Math.round(D.u[k]*dmg*rndr(0.6,1.1));lostD[k]=Math.min(D.u[k],l);D.u[k]-=lostD[k]}
  let ruined=0;D.b.forEach(b=>{if(b&&!b[2]&&b[0]!=='hall'&&Math.random()<dmg*0.5){b[2]=1;ruined++}});
  G.S.c[def].unrest=Math.min(100,G.S.c[def].unrest+1.5);
  recomputeCountry(att);recomputeCountry(def);
  const r={from,to,att,def,air:true,lostA,lostD,ruined,win:true};
  news(`✈️ ${cname(att)} استان ${G.W.prov[to].fa} را بمباران کرد (${ruined} ساختمان ویران شد)`,att===G.S.player||def===G.S.player);
  emit('battle',r);return r;
}

// ---------- monthly tick ----------
export function nextMonth(){
  const S=G.S;S.month++;
  for(const cc in S.c){const c=S.c[cc];if(!c.alive)continue;recomputeCountry(cc);if(!c.alive)continue;
    c.money+=c.inc;
    // debt: disband units
    if(c.money<-5){for(const pr of S.pr)if(pr.o===cc)for(const k in pr.u)pr.u[k]=Math.floor(pr.u[k]*0.9);c.unrest+=2;if(cc===S.player)news('💸 بدهی! بخشی از ارتش منحل شد',true)}
    const wars=Object.keys(S.wars).filter(k=>k.split('|').includes(cc)).length;
    const expect=Math.min(78,55+S.month*0.45);let d=(expect-c.sat)*0.09+(c.tax-25)*0.07+wars*0.4-(c.sat>70?1:0);
    if(c.money<0)d+=1;
    c.unrest=Math.max(0,Math.min(100,c.unrest+d));
    // riots damage
    if(c.unrest>=50&&Math.random()<(c.unrest-40)/60){const ids=countryProvs(cc);const i=ids[Math.floor(Math.random()*ids.length)];const pr=S.pr[i];const k=pr.b.findIndex(b=>b&&!b[2]&&b[0]!=='hall'&&Math.random()<0.5);if(k>=0){pr.b[k][2]=1;if(cc===S.player)news(`🔥 اغتشاش در ${G.W.prov[i].fa}: یک ساختمان به آتش کشیده شد`,true)}}
    // population growth
    for(const i of countryProvs(cc)){const pr=S.pr[i],p=G.W.prov[i];const nd=provNeeds(i);const g=0.0006*(nd.food*1.2+nd.health+nd.housing-1.6);pr.pop=Math.max(1000,Math.round((pr.pop??p.p)*(1+g)))}
    if(c.unrest>=100){if(cc===S.player){S.over='lose-rev'}else revolt(cc)}
  }
  // AI
  const ais=Object.keys(S.c).filter(cc=>S.c[cc].alive&&S.c[cc].ai);
  let battles=0;
  for(const cc of ais){aiEconomy(cc)}
  shuffle(ais);
  for(const cc of ais){if(battles>=8)break;if(aiWar(cc))battles++}
  // random AI peace
  for(const k in S.wars){const [a,b]=k.split('|');if(a!==S.player&&b!==S.player&&S.month-S.wars[k].since>6&&Math.random()<0.12)makePeace(a,b)}
  recomputeAll();
  const pc=S.c[S.player];
  if(!pc.alive)S.over='lose';
  else{const wp=G.S.pr.reduce((a,pr,i)=>a+(pr.pop??G.W.prov[i].p),0);if(pc.pop/wp>=0.3)S.over='win'}
  emit('month',{});
}
function revolt(cc){const c=G.S.c[cc];c.unrest=40;c.money=Math.max(0,c.money*0.3);news(`🔥 انقلاب در ${cname(cc)}! دولت سقوط کرد`,false)}
function shuffle(a){for(let i=a.length-1;i>0;i--){const j=Math.floor(Math.random()*(i+1));[a[i],a[j]]=[a[j],a[i]]}}
function aiEconomy(cc){
  const c=G.S.c[cc];if(c.money<0.5)return;
  // lower taxes if unrest high
  c.tax=c.unrest>45?18:c.unrest>25?22:26;
  let tries=3;
  while(tries-->0&&c.money>1){
    const ids=countryProvs(cc);if(!ids.length)return;
    // find worst need weighted by pop
    let best=null,bs=0;
    for(let t=0;t<6;t++){const i=ids[Math.floor(Math.random()*ids.length)];const nd=provNeeds(i);const pop=G.S.pr[i].pop??G.W.prov[i].p;for(const k in nd){const s=(1-nd[k])*Math.sqrt(pop);if(s>bs){bs=s;best=[i,k]}}}
    if(!best)break;const [i,need]=best;const pr=G.S.pr[i];
    const opts=Object.keys(BUILD).filter(t=>BUILD[t].need===need&&!BUILD[t].nobuild&&!BUILD[t].mil&&BUILD[t].cost<=c.money);
    const slot=pr.b.indexOf(null);
    const ruin=pr.b.findIndex(b=>b&&b[2]);
    if(ruin>=0&&repairCost(pr.b[ruin])<=c.money){repair(cc,i,ruin);continue}
    if(slot>=0&&opts.length){build(cc,i,slot,opts[Math.floor(Math.random()*opts.length)]);continue}
    const up=pr.b.findIndex(b=>b&&!b[2]&&b[1]<3&&BUILD[b[0]].need===need);
    if(up>=0&&upgradeCost(pr.b[up])<=c.money){upgrade(cc,i,up);continue}
    break;
  }
  // military spending ~40% of surplus
  if(c.money>2&&c.inc>0){const ids=countryProvs(cc).filter(i=>trainable(i).length);if(ids.length){const i=ids[0];const tr=trainable(i);const k=tr[Math.floor(Math.random()*tr.length)];const n=Math.max(1,Math.floor(c.money*0.35/UNITS[k].cost));if(n>0)recruit(cc,i,k,Math.min(n,20));
    // push units to border provinces
    const border=countryProvs(cc).filter(j=>G.W.prov[j].adj.some(q=>G.S.pr[q].o!==cc));
    if(border.length){const pr=G.S.pr[i];for(const k of ['inf','ifv','tank','art']){const n=Math.floor(pr.u[k]*0.5);if(n>0){const j=border[Math.floor(Math.random()*border.length)];if(G.W.prov[i].adj.includes(j)||true){pr.u[k]-=n;G.S.pr[j].u[k]+=n}}}}}}
}
function aiWar(cc){
  const c=G.S.c[cc];
  const ids=countryProvs(cc);
  // candidate attacks from border provinces
  let best=null,bs=0;
  for(const i of ids){const pr=G.S.pr[i];const ap=provPower(i,'atk');if(ap<4)continue;
    for(const j of G.W.prov[i].adj){const d=G.S.pr[j];if(d.o===cc)continue;const war=atWar(cc,d.o);
      const dp=provPower(j,'def')+3+provDefense(j)*3;const ratio=ap/dp;
      if(!war){if(G.S.month<4||G.S.month-c.lastWar<10||c.aggr<0.55||ratio<2.5||Math.random()>0.04*c.aggr)continue;
        if(d.o===G.S.player&&G.S.month<8)continue}
      if(ratio>1.3&&ratio>bs){bs=ratio;best=[i,j]}}}
  if(!best)return false;
  attack(best[0],best[1],0.8,'land');return true;
}
export function dateStr(m){const mm=m%12,y=1406+Math.floor(m/12);return `${MONTHS[mm]} ${fa(y)}`}

// ---------- save ----------
export function save(){try{localStorage.setItem('wg_save',JSON.stringify(G.S));return true}catch(e){return false}}
export function load(W){const t=localStorage.getItem('wg_save');if(!t)return null;try{const S=JSON.parse(t);if(S.v!==2||S.pr.length!==W.prov.length)return null;G.W=W;G.S=S;cpCache=null;recomputeAll();return S}catch(e){return null}}
