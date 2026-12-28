import * as THREE from 'three';
import {G} from './game.js';
import {BUILD,UNITS,UNIT_ORDER,DECOR,DECOR_HD,MIL_PROPS,LVL_COV} from './defs.js';
import {instance,instanced,getModel,animInstance} from './assets.js';
import {countryColor} from './map.js';
import {WY,R as TR,loadElev,buildField,makeHeight,buildTerrainMesh,buildWater,forestMask} from './terrain.js';
export const PV={i:-1,walkers:[],infYaw:Math.PI,vehYaw:0,jetYaw:0};
const L=420;
const texCache={};
const BIOME_COL={desert:['#d9b77c','#c9a066','#e6c995'],steppe:['#a89c62','#8f8a52','#bdb07a'],savanna:['#b0a058','#8d8a45','#c6b56c'],forest:['#5d7a3a','#4a6630','#6f8a45'],green:['#6a8f3e','#577d33','#86a552'],jungle:['#3f6b2c','#335a22','#4f7d35'],taiga:['#5a6e45','#475a38','#7a8a62'],snow:['#e8eef2','#cfd9e0','#f6f9fb']};
function groundTex(b){
  if(texCache[b])return texCache[b];
  const N=512,c=document.createElement('canvas');c.width=c.height=N;const x=c.getContext('2d');const col=BIOME_COL[b]||BIOME_COL.green;
  x.fillStyle=col[0];x.fillRect(0,0,N,N);
  for(let i=0;i<2600;i++){const r=Math.random()*26+2;x.globalAlpha=Math.random()*0.18;x.fillStyle=col[1+(i%2)];x.beginPath();const px=Math.random()*N,py=Math.random()*N;for(const dx of [-N,0,N])for(const dy of [-N,0,N]){x.moveTo(px+dx+r,py+dy);x.arc(px+dx,py+dy,r,0,7)}x.fill()}
  x.globalAlpha=0.35;for(let i=0;i<9000;i++){x.fillStyle=Math.random()<.5?'#00000022':'#ffffff22';x.fillRect(Math.random()*N,Math.random()*N,1.5,1.5)}
  if(b==='desert'){x.globalAlpha=0.12;x.strokeStyle='#8a6a3a';x.lineWidth=3;for(let k=0;k<14;k++){x.beginPath();for(let t=0;t<=N;t+=8)x.lineTo(t,k*N/14+Math.sin(t/40+k)*8);x.stroke()}}
  x.globalAlpha=1;const t=new THREE.CanvasTexture(c);t.wrapS=t.wrapT=THREE.RepeatWrapping;t.colorSpace=THREE.SRGBColorSpace;t.anisotropy=4;texCache[b]=t;return t;
}
const BIOME_TEX={desert:'sand',steppe:'dry',savanna:'savanna',forest:'meadow',green:'grass',jungle:'grass',taiga:'meadow',snow:'snow'};
const BIOME_TINT={jungle:0x9fc79a,taiga:0xd4dccb,savanna:0xffe8c0};
const tl=new THREE.TextureLoader();const pbr={};
function pbrTex(name,rep=1){const hd=(PV.q??1)>=3&&PV.hdTex&&name!=='road';const key=name+'|'+rep+'|'+hd;if(pbr[key])return pbr[key];
  const base=hd?'tex/hd/':'tex/';const c=tl.load(base+name+'_c.jpg'),n=tl.load(base+name+'_n.jpg');c.colorSpace=THREE.SRGBColorSpace;const r=hd?tl.load(base+name+'_r.jpg'):null;
  const an=Math.min(16,PV.renderer?PV.renderer.capabilities.getMaxAnisotropy():8);
  for(const t of [c,n,r]){if(!t)continue;t.wrapS=t.wrapT=THREE.RepeatWrapping;t.anisotropy=an;t.repeat.set(rep,rep)}return pbr[key]={map:c,normalMap:n,roughnessMap:r}}
function groundMat(b,rep=1){const t=pbrTex(BIOME_TEX[b]||'grass',rep);const m=new THREE.MeshStandardMaterial({map:t.map,normalMap:t.normalMap,normalScale:new THREE.Vector2(1.2,1.2),roughness:0.95,color:BIOME_TINT[b]??0xffffff});if(t.roughnessMap){m.roughnessMap=t.roughnessMap;m.roughness=1;m.normalScale.set(1.6,1.6)}return m}
export function markBuilt(k){PV.justBuilt=k}
function noise2(x,z){const s=Math.sin(x*0.0061+1.3)*Math.cos(z*0.0047-0.7)+Math.sin(x*0.013+z*0.011)*0.5+Math.sin((x-z)*0.0029)*0.8;return s}
function skyTex(){const c=document.createElement('canvas');c.width=2;c.height=256;const x=c.getContext('2d');const g=x.createLinearGradient(0,0,0,256);g.addColorStop(0,'#5d8fc9');g.addColorStop(.55,'#a9c8e6');g.addColorStop(1,'#c9d6e0');x.fillStyle=g;x.fillRect(0,0,2,256);const t=new THREE.CanvasTexture(c);t.colorSpace=THREE.SRGBColorSpace;return t}
export function initProvince(renderer){
  const s=new THREE.Scene();PV.scene=s;s.background=skyTex();s.fog=new THREE.Fog(0xc9d6e0,650,2300);
  PV.cam=new THREE.PerspectiveCamera(45,innerWidth/innerHeight,1,4500);
  PV.renderer=renderer;PV.skyGrad=s.background;PV.hemi=new THREE.HemisphereLight(0xcfe3ff,0x6b5a40,1.6);s.add(PV.hemi);
  fetch('tex/hd/ok').then(r=>{PV.hdTex=r.ok}).catch(()=>{PV.hdTex=false});
  const sun=new THREE.DirectionalLight(0xfff1d6,3.2);sun.position.set(-180,300,140);sun.castShadow=true;
  const sc=sun.shadow.camera;sc.left=-300;sc.right=300;sc.top=300;sc.bottom=-300;sc.near=10;sc.far=900;sun.shadow.bias=-0.0006;sun.shadow.normalBias=0.6;
  s.add(sun);s.add(sun.target);PV.sun=sun;PV.orbit={az:0.7,pol:0.85,r:520,tx:0,tz:0};
  PV.root=new THREE.Group();s.add(PV.root);
}
function realSky(on){const s=PV.scene;
  if(!on){s.background=PV.skyGrad;s.environment=null;PV.hemi.intensity=1.6;s.fog.color.set(0xc9d6e0);return}
  if(!PV.skyTex){PV.skyTex=tl.load('tex/sky.jpg',t=>{const pm=new THREE.PMREMGenerator(PV.renderer);PV.env=pm.fromEquirectangular(t).texture;pm.dispose();if(PV.q>=2)PV.scene.environment=PV.env});PV.skyTex.mapping=THREE.EquirectangularReflectionMapping;PV.skyTex.colorSpace=THREE.SRGBColorSpace}
  s.background=PV.skyTex;if(PV.env)s.environment=PV.env;PV.hemi.intensity=0.7;s.fog.color.set(0x9ea4b2)}
export function setQuality(q){PV.q=q;realSky(q>=2);PV.sun.castShadow=q>0;const ms=q>=3?Math.min(4096,PV.renderer.capabilities.maxTextureSize):q>1?2048:1024;PV.sun.shadow.mapSize.set(ms,ms);if(PV.sun.shadow.map){PV.sun.shadow.map.dispose();PV.sun.shadow.map=null}}
function inTri(px,pz,a,b,c){const d=(b[1]-c[1])*(a[0]-c[0])+(c[0]-b[0])*(a[1]-c[1]);const l1=((b[1]-c[1])*(px-c[0])+(c[0]-b[0])*(pz-c[1]))/d;const l2=((c[1]-a[1])*(px-c[0])+(a[0]-c[0])*(pz-c[1]))/d;return l1>=0&&l2>=0&&1-l1-l2>=0}
export async function openProvince(i,geo){
  PV.i=i;const W=G.W,p=W.prov[i];
  while(PV.root.children.length){const o=PV.root.children[0];PV.root.remove(o)}
  const V16=new Int16Array(geo,0,W.nv*2),I=new Uint32Array(geo,W.nv*4,W.ni),B=new Uint32Array(geo,W.nv*4+W.ni*4,W.nb);
  const cos=Math.cos(p.y*Math.PI/180);
  let mnx=1e9,mxx=-1e9,mnz=1e9,mxz=-1e9;
  const loc=v=>[V16[v*2]/W.S*cos,-V16[v*2+1]/W.S];
  for(let k=p.v[0];k<p.v[0]+p.v[1];k++){const [x,z]=loc(k);mnx=Math.min(mnx,x);mxx=Math.max(mxx,x);mnz=Math.min(mnz,z);mxz=Math.max(mxz,z)}
  const sc=L/Math.max(mxx-mnx,mxz-mnz,1e-4),cx=(mnx+mxx)/2,cz=(mnz+mxz)/2;
  const P=v=>{const [x,z]=loc(v);return [(x-cx)*sc,(z-cz)*sc]};
  const tris=[];
  for(let k=p.t[0];k<p.t[0]+p.t[1];k+=3){const a=P(I[k]),b=P(I[k+1]),c=P(I[k+2]);tris.push([a,b,c])}
  const segs=[];for(let k=p.l[0]*2;k<(p.l[0]+p.l[1])*2;k+=2)segs.push([P(B[k]),P(B[k+1])]);
  await loadElev();if(PV.i!==i)return;
  // slots
  const pr=G.S.pr[i];const n=pr.b.length;const inside=(x,z)=>tris.some(t=>inTri(x,z,...t));
  const edgeDist=(x,z)=>{let m=1e9;for(const [a,b] of segs){const dx=b[0]-a[0],dz=b[1]-a[1];const t=Math.max(0,Math.min(1,((x-a[0])*dx+(z-a[1])*dz)/(dx*dx+dz*dz+1e-9)));m=Math.min(m,Math.hypot(x-a[0]-t*dx,z-a[1]-t*dz))}return m};
  let sp=L/3.2,pts=[];
  for(let it=0;it<30;it++){pts=[];for(let x=-L/2;x<=L/2;x+=sp)for(let z=-L/2;z<=L/2;z+=sp){const ox=x+(Math.floor(z/sp)%2)*sp*0.5;if(inside(ox,z)&&edgeDist(ox,z)>sp*0.42)pts.push([ox,z])}if(pts.length>=n+4)break;sp*=0.9}
  let ccx=0,ccz=0;pts.forEach(q=>{ccx+=q[0];ccz+=q[1]});ccx/=pts.length||1;ccz/=pts.length||1;
  pts.sort((a,b)=>Math.hypot(a[0]-ccx,a[1]-ccz)-Math.hypot(b[0]-ccx,b[1]-ccz));
  PV.slots=pts.slice(0,n);PV.extra=pts.slice(n);PV.sp=sp;PV.tris=tris;PV.segs=segs;PV.center=[ccx,ccz];
  while(PV.slots.length<n)PV.slots.push([ccx+(Math.random()-.5)*sp*2,ccz+(Math.random()-.5)*sp*2]);
  PV.slotObj=[];PV.pick=[];
  const ct=pbrTex('concrete',1.4);const padMat=new THREE.MeshStandardMaterial({map:ct.map,normalMap:ct.normalMap,roughness:0.9,alphaMap:softMask(),transparent:true,depthWrite:false,polygonOffset:true,polygonOffsetFactor:-2});
  const padGeo=new THREE.PlaneGeometry(sp*0.9,sp*0.9);padGeo.rotateX(-Math.PI/2);
  const pickGeo=new THREE.CylinderGeometry(sp*0.45,sp*0.45,sp*0.6,10);const pickMat=new THREE.MeshBasicMaterial({visible:false});
  PV.padGeo=padGeo;PV.padMat=padMat;
  // roads between neighbouring slots
  const rd=[],ruv=[];const rw=sp*0.09;PV.adj=PV.slots.map(()=>[]);const roadSegs=[];
  PV.slots.forEach((a,ia)=>PV.slots.forEach((b,ib)=>{if(ib<=ia)return;const d=Math.hypot(a[0]-b[0],a[1]-b[1]);if(d<sp*1.15){PV.adj[ia].push(ib);PV.adj[ib].push(ia);roadSegs.push([a[0],a[1],b[0],b[1],rw*1.7]);const dx=(b[0]-a[0])/d,dz=(b[1]-a[1])/d;const nx=-dz*rw,nz=dx*rw;rd.push(a[0]+nx,0.15,a[1]+nz,b[0]+nx,0.15,b[1]+nz,b[0]-nx,0.15,b[1]-nz,a[0]+nx,0.15,a[1]+nz,b[0]-nx,0.15,b[1]-nz,a[0]-nx,0.15,a[1]-nz);const v=d/(rw*2);ruv.push(0,0,0,v,1,v,0,0,1,v,1,0)}}));
  if(rd.length){const rg=new THREE.BufferGeometry();rg.setAttribute('position',new THREE.Float32BufferAttribute(rd,3));rg.setAttribute('uv',new THREE.Float32BufferAttribute(ruv,2));rg.computeVertexNormals();const na2=rg.attributes.normal;for(let k=0;k<na2.count;k++)na2.setXYZ(k,0,1,0);const rt=pbrTex('road',1);const road=new THREE.Mesh(rg,new THREE.MeshStandardMaterial({map:rt.map,normalMap:rt.normalMap,roughness:0.8,side:THREE.DoubleSide,polygonOffset:true,polygonOffsetFactor:-1}));road.receiveShadow=true;PV.root.add(road)}
  // natural terrain, coasts, rivers, lakes and ocean
  const F=buildField(W,geo,i,{cos,sc,cx,cz},p.b);const flat={pts:[...PV.slots.map(s=>[s[0],s[1],sp*0.5]),...PV.extra.map(e=>[e[0],e[1],sp*0.3])],segs:roadSegs};
  const H=makeHeight(F,flat);PV.H=H;const q0=PV.q??1;
  const L4=n=>pbrTex(n,1);const layers={base:L4(BIOME_TEX[p.b]||'grass'),mud:L4('mud'),rock:L4('rock'),sand:L4(p.b==='desert'?'sand':'beach'),snow:L4('snow'),tint:BIOME_TINT[p.b]};
  PV.root.add(buildTerrainMesh(H,F,q0,layers));
  {const bl=[];for(const [a,b] of segs){const m=Math.max(1,Math.ceil(Math.hypot(b[0]-a[0],b[1]-a[1])/7));for(let t=0;t<m;t++){const x0=a[0]+(b[0]-a[0])*t/m,z0=a[1]+(b[1]-a[1])*t/m,x1=a[0]+(b[0]-a[0])*(t+1)/m,z1=a[1]+(b[1]-a[1])*(t+1)/m;bl.push(x0,Math.max(WY,H(x0,z0))+0.8,z0,x1,Math.max(WY,H(x1,z1))+0.8,z1)}}
    const oc=countryColor(G.S.pr[i].o);const lg=new THREE.BufferGeometry();lg.setAttribute('position',new THREE.Float32BufferAttribute(bl,3));PV.root.add(new THREE.LineSegments(lg,new THREE.LineBasicMaterial({color:new THREE.Color(oc[0]/255,oc[1]/255,oc[2]/255)})))}
  const water=buildWater(H,q0,q0>=2&&PV.skyTex&&PV.skyTex.image?PV.skyTex:null,PV.sun.position);PV.root.add(water);PV.water=water;
  PV.sea=seaSpot(H);
  for(let k=0;k<n;k++){const [x,z]=PV.slots[k];const g=new THREE.Group();g.position.set(x,0,z);PV.root.add(g);PV.slotObj.push(g);
    const pk=new THREE.Mesh(pickGeo,pickMat);pk.position.set(x,sp*0.3,z);pk.userData.slot=k;PV.root.add(pk);PV.pick.push(pk);}
  PV.selRing=new THREE.Mesh(new THREE.RingGeometry(sp*0.47,sp*0.53,40),new THREE.MeshBasicMaterial({color:0xffe14a,side:THREE.DoubleSide}));PV.selRing.rotation.x=-Math.PI/2;PV.selRing.position.y=0.5;PV.selRing.visible=false;PV.root.add(PV.selRing);
  for(let k=0;k<n;k++)refreshSlot(k);
  // decor
  const q=PV.q??1;const nd=[70,160,300,340][q];const list=q>=3?(DECOR_HD[p.b]||DECOR_HD.green):(DECOR[p.b]||DECOR.green);const mats={};
  let tries=0,placed=0;const inf={};const slope=(x,z)=>Math.hypot(H(x+3,z)-H(x-3,z),H(x,z+3)-H(x,z-3))/6;
  const okSpot=(x,z,tree)=>{const h=H(x,z,inf);if(h<WY+1.2||inf.water>0.2||inf.s<(tree?16:6))return null;if(tree&&slope(x,z)>0.75)return null;if(tree&&h>(p.b==='snow'?999:p.b==='taiga'?140:220))return null;return h};
  const forestB=p.b==='forest'||p.b==='taiga'||p.b==='jungle'||p.b==='green';
  while(placed<nd&&tries++<nd*14){const x=(Math.random()-.5)*L,z=(Math.random()-.5)*L;if(!inside(x,z))continue;if(PV.slots.some(s=>Math.hypot(s[0]-x,s[1]-z)<sp*0.62))continue;
    const fm=forestMask(x,z);if(Math.random()>(forestB?0.15+fm*1.4:0.35+fm*0.9))continue;
    const [m,fit]=list[Math.floor(Math.random()*list.length)];const h=okSpot(x,z,fit>5);if(h===null)continue;
    const M4=new THREE.Matrix4().compose(new THREE.Vector3(x,h-0.3,z),new THREE.Quaternion().setFromAxisAngle(new THREE.Vector3(0,1,0),Math.random()*6.28),new THREE.Vector3(1,1,1).multiplyScalar(0.7+Math.random()*0.7));(mats[m+'|'+fit]=mats[m+'|'+fit]||[]).push(M4);placed++}
  // dense natural vegetation on the surrounding land (light models)
  {const lo=DECOR[p.b]||DECOR.green;const omats={};const no=[40,160,340,520][q]*(forestB?1.4:p.b==='desert'?0.5:1);let k2=0,t2=0;
    while(k2<no&&t2++<no*12){const ang=Math.random()*6.283,rr=L*0.55+Math.pow(Math.random(),0.8)*800;const x=PV.center[0]+Math.cos(ang)*rr,z=PV.center[1]+Math.sin(ang)*rr;if(inside(x,z))continue;
      const fm=forestMask(x,z);if(Math.random()>(forestB?fm*1.9-0.35:fm*1.3-0.3))continue;const [m,fit]=lo[Math.floor(Math.random()*lo.length)];const h=okSpot(x,z,fit>5);if(h===null)continue;
      const M4=new THREE.Matrix4().compose(new THREE.Vector3(x,h-0.3,z),new THREE.Quaternion().setFromAxisAngle(new THREE.Vector3(0,1,0),Math.random()*6.28),new THREE.Vector3(1,1,1).multiplyScalar(0.8+Math.random()*0.8));(omats[m+'|'+fit]=omats[m+'|'+fit]||[]).push(M4);k2++}
    for(const key in omats){const [m,fit]=key.split('|');instanced(m,omats[key],+fit*1.6).then(g=>{g.traverse(c=>{c.castShadow=false});if(PV.i===i)PV.root.add(g)})}}
  for(const key in mats){const [m,fit]=key.split('|');instanced(m,mats[key],+fit*1.6).then(g=>{if(PV.i===i)PV.root.add(g)})}
  // units
  PV.unitGroup=new THREE.Group();PV.root.add(PV.unitGroup);refreshUnits();
  PV.orbit={az:0.6,pol:0.92,r:L*1.25,tx:ccx,tz:ccz};
  PV.sun.target.position.set(0,0,0);
}
const RUIN_BIG='ruined-apartment-shell_1',RUIN_SMALL='rubble-heap-medium_1';
const MINT=new Set(['military-barracks-building','army-base','aircraft-carrier','attack-helicopter','black-military-submarine','vintage-battleship','special-forces-soldier','modern-fighter-jet','military-surveillance-drone','army-soldier-in-desert-camouflage']);
function lod(){const q=PV.q??1;return q>=3?'0':q>=1?'1':'2'}
const hdName=m=>(PV.q??1)>=3?m.replace(/_1$/,'_0'):m;
function modelFor(t,lvl,biome){const d=BUILD[t];const m=(d.lvlModel&&d.lvlModel[lvl])||d.model[biome]||d.model.def;return MINT.has(m)?m:m+'_'+lod()}
export async function refreshSlot(k){
  const i=PV.i;const g=PV.slotObj[k];if(!g)return;while(g.children.length)g.remove(g.children[0]);
  const b=G.S.pr[i].b[k];const sp=PV.sp;const biome=G.W.prov[i].b;
  if(!b){const ring=new THREE.Mesh(new THREE.RingGeometry(sp*0.36,sp*0.4,32),new THREE.MeshBasicMaterial({color:0xffffff,transparent:true,opacity:.55,side:THREE.DoubleSide}));ring.rotation.x=-Math.PI/2;ring.position.y=0.4;g.add(ring);
    const pl=new THREE.Mesh(new THREE.PlaneGeometry(sp*0.25,sp*0.05),ring.material);pl.rotation.x=-Math.PI/2;pl.position.y=0.4;g.add(pl);const p2=pl.clone();p2.rotation.z=Math.PI/2;g.add(p2);return}
  const pad=new THREE.Mesh(PV.padGeo,PV.padMat);pad.position.y=0.2;pad.receiveShadow=true;g.add(pad);
  const d=BUILD[b[0]];const fit=sp*(d.farm?0.72:0.8)*(b[2]?0.8:1)*(0.9+b[1]*0.05);
  const name=b[2]?(fit>30?RUIN_BIG:RUIN_SMALL):modelFor(b[0],b[1],biome);
  const o=await instance(name,fit);if(PV.i!==i||G.S.pr[i].b[k]!==b)return;
  o.rotation.y=((k*7)%4)*Math.PI/2;
  // clamp very tall models
  if(o.userData.h>sp*2.4){const f=sp*2.4/o.userData.h;o.scale.multiplyScalar(f)}
  o.position.y=0.25;g.add(o);
  if(PV.justBuilt===k){PV.justBuilt=-1;o.userData.rise={t:0,s:o.scale.clone()};o.scale.y*=0.02;dustBurst(g,sp)}
  if(!b[2]&&d.mil&&(PV.q??1)>=3)milProps(g,k,i,b);
  if(b[2]){const sm=PV.smoke||(PV.smoke=smokeSprite());const s=sm.clone();s.position.y=sp*0.5;s.scale.setScalar(sp*0.9);g.add(s)}
  else if(b[1]>1){const st=starSprite(b[1]);st.position.y=Math.min(sp*2.4,o.userData.h)+8;st.scale.set(sp*0.18*b[1],sp*0.18,1);g.add(st)}
}
async function milProps(g,k,i,b){const sp=PV.sp,H=soldierH();let s=k*9301+49297;const rnd=()=>((s=(s*9301+49297)%233280)/233280);
  const n=5+Math.floor(rnd()*3);for(let j=0;j<n;j++){const [m,f]=MIL_PROPS[Math.floor(rnd()*MIL_PROPS.length)];const o=await instance(m,H*f);if(PV.i!==i||G.S.pr[i].b[k]!==b)return;
    const side=Math.floor(rnd()*4),t=rnd()-.5;const e=sp*0.43;const x=side<2?(side?e:-e):t*sp*0.8,z=side<2?t*sp*0.8:(side===2?e:-e);
    o.position.set(x,0.25,z);o.rotation.y=rnd()*6.28;g.add(o)}}
let _mask=null;function softMask(){if(_mask)return _mask;const c=document.createElement('canvas');c.width=c.height=128;const x=c.getContext('2d');x.fillStyle='#000';x.fillRect(0,0,128,128);x.filter='blur(9px)';x.fillStyle='#fff';x.beginPath();x.roundRect(18,18,92,92,22);x.fill();_mask=new THREE.CanvasTexture(c);return _mask}
function dustBurst(g,sp){for(let k=0;k<7;k++){const sm=(PV.smoke||(PV.smoke=smokeSprite())).clone();sm.material=sm.material.clone();sm.material.color=new THREE.Color(0xc8b48c);const a=k/7*6.28;sm.position.set(Math.cos(a)*sp*0.3,sp*0.08,Math.sin(a)*sp*0.3);sm.scale.setScalar(sp*0.3);sm.userData.dust={t:0,a};g.add(sm)}}
function smokeSprite(){const c=document.createElement('canvas');c.width=c.height=128;const x=c.getContext('2d');const gr=x.createRadialGradient(64,64,0,64,64,64);gr.addColorStop(0,'rgba(50,48,45,.75)');gr.addColorStop(1,'rgba(50,48,45,0)');x.fillStyle=gr;x.fillRect(0,0,128,128);const t=new THREE.CanvasTexture(c);return new THREE.Sprite(new THREE.SpriteMaterial({map:t,transparent:true,depthWrite:false}))}
function starSprite(n){const c=document.createElement('canvas');c.width=64*n;c.height=64;const x=c.getContext('2d');x.font='48px sans-serif';x.textBaseline='middle';for(let k=0;k<n;k++)x.fillText('⭐',k*64+6,34);const t=new THREE.CanvasTexture(c);t.colorSpace=THREE.SRGBColorSpace;return new THREE.Sprite(new THREE.SpriteMaterial({map:t,transparent:true,depthTest:false}))}
export async function refreshUnits(){
  const i=PV.i;const g=PV.unitGroup;if(!g)return;while(g.children.length)g.remove(g.children[0]);PV.walkers=[];
  const u=G.S.pr[i].u;const sp=PV.sp;const p=G.W.prov[i];
  // parade ground points: extra grid points or around centre
  const free=(PV.extra.length?PV.extra:[PV.center]).slice();let fi=0;
  const nextSpot=()=>{const s=free[fi%free.length];fi++;return s};
  const caps={inf:16,ifv:5,tank:6,art:4,drone:3,heli:3,jet:4};
  for(const k of ['inf','ifv','tank','art','jet','heli','drone']){
    const n=Math.min(caps[k],u[k]);if(!n)continue;const [x0,z0]=nextSpot();const d=UNITS[k];
    const fit=k==='inf'?2.2:d.sz;const name=hdName(d.model);
    if(k==='inf'){const nn=Math.min(n,[6,10,16,20][PV.q??1]);const H=soldierH();
      for(let j=0;j<nn;j++){let a;try{a=await animInstance('soldier-anim',H)}catch(e){break}if(PV.i!==i)return;
        const guard=j<Math.ceil(nn*0.3);const w={o:a.obj,mixer:a.mixer,kind:'inf',speed:guard?0:(j%3===0?H*2.2:H*0.85)};
        const act=a.actions[guard?'Idle':w.speed>H*1.5?'Run':'Walk'];act.play();act.time=Math.random()*act.getClip().duration;
        if(guard){a.obj.position.set(x0+(j%3-1)*H*1.4,0.2,z0+Math.floor(j/3)*H*1.4);a.obj.rotation.y=Math.random()*6.28}else startWalk(w,j);
        g.add(a.obj);PV.walkers.push(w)}
      continue}
    if((k==='tank'||k==='ifv')&&PV.adj&&PV.adj.some(x=>x.length)){const mv=Math.min(2,n);for(let j=0;j<mv;j++){const o=await instance(name,fit);if(PV.i!==i)return;const w={o,kind:'veh',speed:fit*0.55};startWalk(w,j*3+(k==='tank'?1:2));g.add(o);PV.walkers.push(w)}
      for(let j=mv;j<n;j++){const o=await instance(name,fit);const ang=(j/n)*Math.PI*2;o.position.set(x0+Math.cos(ang)*fit*1.1,0.2,z0+Math.sin(ang)*fit*1.1);o.rotation.y=-ang;if(PV.i===i)g.add(o)}
      continue}
    if(k==='jet'){for(let j=0;j<n;j++){const o=await instance(name,fit*1.4);if(PV.i!==i)return;o.userData.fly={r:L*(0.3+0.08*j),h:70+j*12,ph:j*1.3,sp:0.22};g.add(o)}continue}
    for(let j=0;j<n;j++){const o=await instance(name,fit);const ang=(j/n)*Math.PI*2;const rr=n>1?fit*1.1:0;o.position.set(x0+Math.cos(ang)*rr,d.kind==='air'&&k!=='jet'?18+j*3:0.2,z0+Math.sin(ang)*rr);o.rotation.y=-ang;if(d.kind==='air'&&k!=='jet')o.userData.hover=true;if(PV.i===i)g.add(o)}
  }
  // naval units: on water near coast
  if(PV.sea&&(u.ship||u.sub||u.carrier)){
    if(!PV.sea){ships(i,p);return}const best=PV.sea.p,dir=PV.sea.d;
    let off=60;for(const k of ['carrier','ship','sub']){const n=Math.min(2,u[k]);for(let j=0;j<n;j++){const fit=k==='carrier'?110:k==='ship'?80:55;const o=await instance(UNITS[k].model,fit);o.position.set(best[0]+dir.x*(off+fit*0.4)+(-dir.y)*(j*fit*0.5),-6.2,best[1]+dir.y*(off+fit*0.4)+dir.x*(j*fit*0.5));o.rotation.y=Math.atan2(-dir.y,dir.x);if(PV.i===i)g.add(o)}off+=70}
  }
  ships(i,p);
}
async function ships(i,p){if((PV.q??1)<3||!PV.sea)return;
  const best=PV.sea.p,dir=PV.sea.d;const list=[['ph/ship_pinnace',60,-1],['ph/dutch_ship_large_01',50,1]];
  for(const [m,fit,sd] of list){const o=await instance(m,fit);if(PV.i!==i)return;o.position.set(best[0]+dir.x*40+(-dir.y)*sd*120,-5.5,best[1]+dir.y*40+dir.x*sd*120);o.rotation.y=Math.atan2(-dir.y,dir.x)+sd*0.6;o.userData.bob=Math.random()*6;PV.unitGroup.add(o)}}
// nearest open water (deep enough for ships) around the province
function seaSpot(H){const c=PV.center;let best=null;
  for(let r=L*0.35;r<1300&&!best;r+=25)for(let a=0;a<48;a++){const an=a/48*6.2832;const x=c[0]+Math.cos(an)*r,z=c[1]+Math.sin(an)*r;
    if(H(x,z)<WY-3.5&&H(x+Math.cos(an)*140,z+Math.sin(an)*140)<WY-5&&H(x+Math.cos(an)*260,z+Math.sin(an)*260)<WY-5){best={p:[x,z],d:new THREE.Vector2(Math.cos(an),Math.sin(an))};break}}
  return best}
function soldierH(){return Math.max(3,PV.sp*0.035)}
// road-network walking
function lanePos(w){const A=PV.slots[w.a],B=PV.slots[w.b];const dx=B[0]-A[0],dz=B[1]-A[1];const d=Math.hypot(dx,dz)||1;const off=w.kind==='veh'?PV.sp*0.045:PV.sp*0.06*(w.side||1);
  return [A[0]+dx*w.t-dz/d*off,A[1]+dz*w.t+dx/d*off,dx/d,dz/d,d]}
function startWalk(w,seed){const starts=PV.adj.map((x,ii)=>x.length?ii:-1).filter(x=>x>=0);const a=starts[(seed*7+3)%starts.length];w.a=a;w.b=PV.adj[a][seed%PV.adj[a].length];w.t=((seed*0.37)%1);w.side=seed%2?1:-1;w.yaw=null;placeWalk(w,0)}
function placeWalk(w,dt){const [x,z,ux,uz,d]=lanePos(w);w.o.position.set(x,0.2,z);const yaw=Math.atan2(ux,uz)+(w.kind==='veh'?PV.vehYaw:PV.infYaw);
  if(w.yaw==null)w.yaw=yaw;let df=yaw-w.yaw;df=Math.atan2(Math.sin(df),Math.cos(df));w.yaw+=df*Math.min(1,dt*4);w.o.rotation.y=w.yaw;
  w.t+=w.speed*dt/d;if(w.t>=1){const nb=PV.adj[w.b];const opts=nb.filter(x=>x!==w.a);const nx=(opts.length?opts:nb)[Math.floor(Math.random()*(opts.length||nb.length))];w.a=w.b;w.b=nx;w.t=0}}
export function pickSlot(x,y){
  const r=new THREE.Raycaster();r.setFromCamera(new THREE.Vector2(x/innerWidth*2-1,-(y/innerHeight)*2+1),PV.cam);
  const h=r.intersectObjects(PV.pick,false)[0];return h?h.object.userData.slot:-1;
}
export function selectSlot(k){if(k<0){PV.selRing.visible=false;return}const [x,z]=PV.slots[k];PV.selRing.position.set(x,0.5,z);PV.selRing.visible=true}
export function focusSlot(k){const [x,z]=PV.slots[k];PV.goal={tx:x,tz:z,r:Math.max(120,PV.sp*3.2)}}
export function orbitRotate(dx,dy){const o=PV.orbit;o.az-=dx*0.006;o.pol=Math.max(0.3,Math.min(1.3,o.pol-dy*0.005));PV.goal=null}
export function orbitZoom(f){const o=PV.orbit;o.r=Math.max(40,Math.min(L*2.2,o.r*f));PV.goal=null}
export function orbitPan(dx,dy){const o=PV.orbit;const k=o.r/innerHeight*1.2;const c=Math.cos(o.az),sn=Math.sin(o.az);o.tx+=(-dx*c-dy*sn)*k;o.tz+=(dx*sn-dy*c)*k;o.tx=Math.max(-L,Math.min(L,o.tx));o.tz=Math.max(-L,Math.min(L,o.tz));PV.goal=null}
export function tickProvince(dt,time){
  const o=PV.orbit;if(PV.goal){const g=PV.goal,k=Math.min(1,dt*3);o.tx+=(g.tx-o.tx)*k;o.tz+=(g.tz-o.tz)*k;o.r+=(g.r-o.r)*k}
  const sp=Math.sin(o.pol);PV.cam.position.set(o.tx+Math.sin(o.az)*sp*o.r,Math.cos(o.pol)*o.r,o.tz+Math.cos(o.az)*sp*o.r);if(PV.H){const gh=Math.max(WY,PV.H(PV.cam.position.x,PV.cam.position.z))+14;if(PV.cam.position.y<gh)PV.cam.position.y=gh}PV.cam.lookAt(o.tx,0,o.tz);if(PV.water){const wu=PV.water.material.uniforms;wu.time.value=time;if(!wu.hasSky.value&&(PV.q??1)>=2&&PV.skyTex&&PV.skyTex.image){wu.tSky.value=PV.skyTex;wu.hasSky.value=1}}
  if(PV.unitGroup)for(const c of PV.unitGroup.children){if(c.userData.bob!==undefined){c.position.y=-5.5+Math.sin(time*0.8+c.userData.bob)*0.6;c.rotation.z=Math.sin(time*0.6+c.userData.bob)*0.03;continue}if(c.userData.hover){c.position.y=18+Math.sin(time*1.5+c.position.x)*2;c.rotation.y+=dt*0.2}
    const f=c.userData.fly;if(f){const a=time*f.sp+f.ph;c.position.set(PV.center[0]+Math.cos(a)*f.r,f.h+Math.sin(a*2)*4,PV.center[1]+Math.sin(a)*f.r);c.rotation.set(0,-a+PV.jetYaw,0.45)}}
  if(PV.walkers)for(const w of PV.walkers){if(w.mixer)w.mixer.update(dt);if(w.speed>0)placeWalk(w,dt)}
  if(PV.selRing)PV.selRing.material.opacity=0.6+0.4*Math.sin(time*5);
  if(PV.slotObj)for(const g of PV.slotObj)for(let j=g.children.length-1;j>=0;j--){const c=g.children[j];const r=c.userData.rise;
    if(r){r.t+=dt;const k=Math.min(1,r.t/1.4);const e=1-Math.pow(1-k,3);c.scale.set(r.s.x,r.s.y*Math.max(0.02,e),r.s.z);if(k>=1)delete c.userData.rise}
    const du=c.userData.dust;if(du){du.t+=dt;const k=du.t/1.8;c.position.x+=Math.cos(du.a)*dt*PV.sp*0.25;c.position.z+=Math.sin(du.a)*dt*PV.sp*0.25;c.position.y+=dt*PV.sp*0.06;c.scale.setScalar(PV.sp*(0.3+k*0.5));c.material.opacity=Math.max(0,0.8*(1-k));if(k>=1){g.remove(c);c.material.dispose()}}}
}
export function resizeProvince(){PV.cam.aspect=innerWidth/innerHeight;PV.cam.updateProjectionMatrix()}
