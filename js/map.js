import * as THREE from 'three';
import {G,attackTargets,airTargets} from './game.js';
import {UNITS,UNIT_ORDER,fa} from './defs.js';
import {getModel,instance} from './assets.js';
export const M={};
const OWN_W=64;
export function countryColor(cc){
  if(cc===G.S.player)return [40,140,255];
  let h=0;for(const ch of cc)h=(h*31+ch.charCodeAt(0))>>>0;
  const c=new THREE.Color().setHSL((h%360)/360,0.55+((h>>9)%30)/100,0.42+((h>>5)%20)/100);
  return [c.r*255|0,c.g*255|0,c.b*255|0];
}
export async function initMap(renderer,W,geo,cb,earthTex){
  M.W=W;M.renderer=renderer;
  const scene=new THREE.Scene();scene.background=new THREE.Color(0x06101a);M.scene=scene;
  scene.add(new THREE.HemisphereLight(0xdfeaff,0x334422,2.2));const sun=new THREE.DirectionalLight(0xffffff,2.5);sun.position.set(-3,10,4);scene.add(sun);
  const cam=new THREE.PerspectiveCamera(42,innerWidth/innerHeight,0.05,800);M.cam=cam;
  M.t={x:50,z:-32,d:38};M.goal=null;
  const S=W.S;
  const V16=new Int16Array(geo,0,W.nv*2);const I=new Uint32Array(geo,W.nv*4,W.ni);const B=new Uint32Array(geo,W.nv*4+W.ni*4,W.nb);
  const pos=new Float32Array(W.nv*3),pid=new Float32Array(W.nv);
  for(let i=0;i<W.nv;i++){pos[i*3]=V16[i*2]/S;pos[i*3+1]=0;pos[i*3+2]=-V16[i*2+1]/S}
  W.prov.forEach((p,k)=>{for(let i=p.v[0];i<p.v[0]+p.v[1];i++)pid[i]=k});
  M.pos=pos;
  const g=new THREE.BufferGeometry();g.setAttribute('position',new THREE.BufferAttribute(pos,3));g.setAttribute('pid',new THREE.BufferAttribute(pid,1));g.setIndex(new THREE.BufferAttribute(I,1));
  g.computeBoundingSphere();
  earthTex.colorSpace=THREE.NoColorSpace;earthTex.anisotropy=4;earthTex.wrapS=THREE.RepeatWrapping;
  const ownData=new Uint8Array(OWN_W*OWN_W*4);const own=new THREE.DataTexture(ownData,OWN_W,OWN_W);own.needsUpdate=true;M.ownData=ownData;M.own=own;
  const oiData=new Uint8Array(OWN_W*OWN_W*4);const oidx=new THREE.DataTexture(oiData,OWN_W,OWN_W);oidx.needsUpdate=true;M.oiData=oiData;M.oidx=oidx;
  const ciData=new Float32Array(16*16*4);const cinfo=new THREE.DataTexture(ciData,16,16,THREE.RGBAFormat,THREE.FloatType);cinfo.needsUpdate=true;M.ciData=ciData;M.cinfo=cinfo;
  M.cidx={};Object.keys(W.countries).forEach((c,k)=>M.cidx[c]=k);
  const flags=new THREE.TextureLoader().load('img/flags.jpg');flags.colorSpace=THREE.NoColorSpace;flags.generateMipmaps=false;flags.minFilter=THREE.LinearFilter;flags.magFilter=THREE.LinearFilter;
  const uni={earth:{value:earthTex},own:{value:own},mode:{value:1},sel:{value:-1},time:{value:0},pl:{value:0},tgt:{value:-1},flags:{value:flags},cinfo:{value:cinfo},oidx:{value:oidx},flagA:{value:0.3}};M.uni=uni;
  const landMat=new THREE.ShaderMaterial({uniforms:uni,vertexShader:`
    attribute float pid;varying vec2 vUv;varying float vPid;varying vec2 vP;
    void main(){vUv=vec2((position.x+180.)/360.,(-position.z+90.)/180.);vPid=pid;vP=position.xz;gl_Position=projectionMatrix*modelViewMatrix*vec4(position,1.);}`,
    fragmentShader:`
    uniform sampler2D earth;uniform sampler2D own;uniform sampler2D flags,cinfo,oidx;uniform float mode,sel,time,tgt,flagA;varying vec2 vUv;varying float vPid;varying vec2 vP;
    void main(){vec3 c=texture2D(earth,vUv).rgb;int id=int(vPid+.5);vec4 o=texelFetch(own,ivec2(id%${OWN_W},id/${OWN_W}),0);
      float l=dot(c,vec3(.3,.59,.11));c=mix(c,c*1.18,.5);
      float a=mode*(o.a>0.99?0.16:o.a*0.45);vec3 tint=o.rgb*(0.55+l*0.9);c=mix(c,tint,a);
      int ci=int(texelFetch(oidx,ivec2(id%${OWN_W},id/${OWN_W}),0).r*255.+.5);vec4 inf=texelFetch(cinfo,ivec2(ci%16,ci/16),0);
      if(inf.z>0.){vec2 fu=fract((vP-inf.xy)/vec2(inf.z,inf.z*.625)+.5);fu=mix(vec2(.03),vec2(.97),fu);
        vec2 au=vec2((float(ci%16)+fu.x)/16.,1.-(float(ci/16)+fu.y)/16.);vec3 fl=texture2D(flags,au).rgb;
        c=mix(c,fl*(.55+l*.7),flagA*mode);}
      if(o.a>0.95&&mode<.5)c=mix(c,o.rgb,0.18);
      if(abs(vPid-sel)<.5)c=mix(c,vec3(1.,.95,.6),.28+.12*sin(time*5.));
      if(o.a>0.78&&o.a<0.9)c=mix(c,vec3(1.,.15,.1),.25+.15*sin(time*4.));
      gl_FragColor=vec4(c,1.);}`});
  const land=new THREE.Mesh(g,landMat);scene.add(land);M.land=land;
  // ocean
  const og=new THREE.PlaneGeometry(2400,1400,1,1);og.rotateX(-Math.PI/2);
  const ocean=new THREE.Mesh(og,new THREE.ShaderMaterial({uniforms:uni,vertexShader:`varying vec2 vUv;varying vec3 wp;void main(){vec4 w=modelMatrix*vec4(position,1.);wp=w.xyz;vUv=vec2((w.x+180.)/360.,(-w.z+90.)/180.);gl_Position=projectionMatrix*viewMatrix*w;}`,
    fragmentShader:`uniform sampler2D earth;uniform float time;varying vec2 vUv;varying vec3 wp;
    float h(vec2 p){return fract(sin(dot(p,vec2(127.1,311.7)))*43758.5);}
    float n(vec2 p){vec2 i=floor(p),f=fract(p);f=f*f*(3.-2.*f);return mix(mix(h(i),h(i+vec2(1,0)),f.x),mix(h(i+vec2(0,1)),h(i+vec2(1,1)),f.x),f.y);}
    void main(){vec3 c=vec3(.02,.07,.16);if(vUv.x>0.&&vUv.x<1.&&vUv.y>0.&&vUv.y<1.)c=texture2D(earth,vUv).rgb;
      c=mix(c,vec3(.03,.12,.26),.35);
      float w=n(wp.xz*3.+vec2(time*.25,time*.17))*.6+n(wp.xz*9.-vec2(time*.4,0.))*.4;
      c+=vec3(.05,.09,.13)*pow(w,3.)*1.4;
      gl_FragColor=vec4(c,1.);}`}));
  ocean.position.y=-0.03;scene.add(ocean);
  // province borders
  const bg=new THREE.BufferGeometry();const bpos=new Float32Array(W.nv*3);for(let i=0;i<W.nv;i++){bpos[i*3]=pos[i*3];bpos[i*3+1]=0.01;bpos[i*3+2]=pos[i*3+2]}
  bg.setAttribute('position',new THREE.BufferAttribute(bpos,3));bg.setIndex(new THREE.BufferAttribute(B,1));
  M.pBorder=new THREE.LineSegments(bg,new THREE.LineBasicMaterial({color:0x101010,transparent:true,opacity:.35}));scene.add(M.pBorder);
  const C16=new Int16Array(cb);const cp=new Float32Array(C16.length/4*6);
  for(let i=0,j=0;i<C16.length;i+=4){cp[j++]=C16[i]/S;cp[j++]=0.02;cp[j++]=-C16[i+1]/S;cp[j++]=C16[i+2]/S;cp[j++]=0.02;cp[j++]=-C16[i+3]/S}
  const cg=new THREE.BufferGeometry();cg.setAttribute('position',new THREE.BufferAttribute(cp,3));
  scene.add(new THREE.LineSegments(cg,new THREE.LineBasicMaterial({color:0xfff2b0,transparent:true,opacity:.75})));
  // selection outline
  M.selLine=new THREE.LineSegments(new THREE.BufferGeometry(),new THREE.LineBasicMaterial({color:0xffee55}));M.selLine.position.y=0.03;scene.add(M.selLine);
  M.markers=new THREE.Group();scene.add(M.markers);M.fx=new THREE.Group();scene.add(M.fx);M.labels=new THREE.Group();scene.add(M.labels);
  M.mk=new Map();M.fxList=[];
  M.ray=new THREE.Raycaster();
  buildCountryLabels();
  refreshOwners();
  // preload map unit models
  for(const k of UNIT_ORDER)getModel(UNITS[k].map||UNITS[k].model);
}
export function refreshOwners(){
  const d=M.ownData;const S=G.S;const pl=S.player;const cache={};
  for(let i=0;i<S.pr.length;i++){const o=S.pr[i].o;const c=cache[o]||(cache[o]=countryColor(o));
    const war=o!==pl&&S.wars[(o<pl?o+'|'+pl:pl+'|'+o)];
    d[i*4]=c[0];d[i*4+1]=c[1];d[i*4+2]=c[2];d[i*4+3]=o===pl?255:war?215:150;}
  M.own.needsUpdate=true;
  // flag tiles: per owner, anchored at its area-weighted centre
  const W=M.W;const acc={};
  for(let i=0;i<S.pr.length;i++){const o=S.pr[i].o;const p=W.prov[i];const a=acc[o]||(acc[o]={x:0,z:0,w:0,ar:0});const w=Math.sqrt(p.a||1);a.x+=p.x*w;a.z+=-p.y*w;a.w+=w;a.ar+=p.a||0;M.oiData[i*4]=M.cidx[o]??0}
  M.ciData.fill(0);
  for(const o in acc){const k=M.cidx[o];if(k==null)continue;const a=acc[o];M.ciData[k*4]=a.x/a.w;M.ciData[k*4+1]=a.z/a.w;M.ciData[k*4+2]=Math.min(30,Math.max(0.7,Math.sqrt(a.ar)/111*1.15))}
  M.oidx.needsUpdate=true;M.cinfo.needsUpdate=true;
}
export function selectProvince(i){
  M.uni.sel.value=i??-1;
  if(i==null||i<0){M.selLine.geometry.dispose();M.selLine.geometry=new THREE.BufferGeometry();return}
  const p=M.W.prov[i];const geo=M.pBorder.geometry;const idx=geo.index.array;const pos=M.pos;
  const arr=[];for(let k=p.l[0]*2;k<(p.l[0]+p.l[1])*2;k++){const v=idx[k];arr.push(pos[v*3],0,pos[v*3+2])}
  const g=new THREE.BufferGeometry();g.setAttribute('position',new THREE.Float32BufferAttribute(arr,3));M.selLine.geometry.dispose();M.selLine.geometry=g;
}
export function pick(x,y){
  const v=new THREE.Vector2(x/innerWidth*2-1,-(y/innerHeight)*2+1);M.ray.setFromCamera(v,M.cam);
  const h=M.ray.intersectObject(M.land,false)[0];if(!h)return -1;
  return M.land.geometry.attributes.pid.array[h.face.a]|0;
}
export function flyTo(x,z,d){M.goal={x,z,d:Math.min(MAXD,d??M.t.d)}}
export function pan(dx,dy){const k=M.t.d/innerHeight*0.85;M.t.x-=dx*k;M.t.z-=dy*k;M.goal=null;clampT()}
export function zoom(f,sx,sy){const before=groundAt(sx,sy);M.t.d=Math.min(MAXD,Math.max(1.2,M.t.d*f));updateCam();const after=groundAt(sx,sy);if(before&&after){M.t.x+=before.x-after.x;M.t.z+=before.z-after.z}M.goal=null;clampT()}
const MAXD=115;
function clampT(){const t=M.t;const asp=innerWidth/innerHeight;const hh=t.d*0.4,hw=t.d*0.4*asp;
  const xm=Math.max(0,178-hw);t.x=Math.max(-xm,Math.min(xm,t.x));
  const z0=-80+hh,z1=58-hh;t.z=z0>z1?(z0+z1)/2:Math.max(z0,Math.min(z1,t.z))}
M.clampT=clampT;
const plane=new THREE.Plane(new THREE.Vector3(0,1,0),0);
function groundAt(x,y){if(x==null)return null;const v=new THREE.Vector2(x/innerWidth*2-1,-(y/innerHeight)*2+1);M.ray.setFromCamera(v,M.cam);const p=new THREE.Vector3();return M.ray.ray.intersectPlane(plane,p)?p:null}
function updateCam(){
  const t=M.t;const tilt=THREE.MathUtils.lerp(0.95,1.35,Math.min(1,t.d/60));
  M.cam.position.set(t.x,Math.sin(tilt)*t.d,t.z+Math.cos(tilt)*t.d);M.cam.lookAt(t.x,0,t.z);
  M.cam.near=Math.max(0.02,t.d*0.02);M.cam.far=t.d*8+50;M.cam.updateProjectionMatrix();
}
// ---------- labels ----------
function textSprite(txt,{size=48,color='#fff',stroke='#000',bg=null}={}){
  const cv=document.createElement('canvas');const ctx=cv.getContext('2d');ctx.font=`bold ${size}px Tahoma,sans-serif`;
  const w=Math.ceil(ctx.measureText(txt).width)+size*0.8;cv.width=w;cv.height=size*1.5;
  ctx.font=`bold ${size}px Tahoma,sans-serif`;ctx.textAlign='center';ctx.textBaseline='middle';ctx.direction='rtl';
  if(bg){ctx.fillStyle=bg;const r=size*0.35;ctx.beginPath();ctx.roundRect(2,2,w-4,cv.height-4,r);ctx.fill()}
  ctx.lineWidth=size*0.16;ctx.strokeStyle=stroke;ctx.strokeText(txt,w/2,cv.height/2);ctx.fillStyle=color;ctx.fillText(txt,w/2,cv.height/2);
  const t=new THREE.CanvasTexture(cv);t.colorSpace=THREE.SRGBColorSpace;t.minFilter=THREE.LinearFilter;
  const s=new THREE.Sprite(new THREE.SpriteMaterial({map:t,depthTest:false,transparent:true}));s.userData.ar=w/cv.height;s.renderOrder=10;return s;
}
M.textSprite=textSprite;
function buildCountryLabels(){
  const W=M.W;const acc={};
  W.prov.forEach(p=>{const a=acc[p.c]||(acc[p.c]={x:0,y:0,w:0,area:0});const w=Math.sqrt(p.a);a.x+=p.x*w;a.y+=p.y*w;a.w+=w;a.area+=p.a});
  M.clabels=[];
  for(const cc in acc){const a=acc[cc];const ci=W.countries[cc];if(!ci||a.area<60000&&ci.pop<20e6)continue;
    const s=textSprite(ci.fa,{size:44,color:'#fff',stroke:'#000a'});const sc=Math.min(9,Math.max(1.6,Math.sqrt(a.area)/260));
    s.position.set(a.x/a.w,0.3,-a.y/a.w);s.scale.set(sc*s.userData.ar*0.55,sc*0.55,1);s.userData.base=sc;s.userData.cc=cc;M.labels.add(s);M.clabels.push(s)}
}
// ---------- unit markers ----------
function mainUnit(u){let best=null,bv=0;for(const k of UNIT_ORDER){const v=u[k]*(UNITS[k].atk+UNITS[k].def);if(v>bv){bv=v;best=k}}return best}
function unitLabel(u){const parts=[];let land=u.inf+u.ifv+u.tank+u.art,air=u.drone+u.heli+u.jet,sea=u.ship+u.sub+u.carrier;if(land)parts.push('🪖'+land);if(air)parts.push('✈️'+air);if(sea)parts.push('⚓'+sea);return parts.join(' ')}
export function refreshMarkers(){
  const S=G.S,W=M.W,pl=S.player,t=M.t;const want=new Map();
  const near=t.d<14;const vx=t.d*1.3,vz=t.d*0.9;
  for(let i=0;i<S.pr.length;i++){const pr=S.pr[i];const o=pr.o;const tot=UNIT_ORDER.reduce((a,k)=>a+pr.u[k],0);if(!tot)continue;
    const p=W.prov[i];const inView=Math.abs(p.x-t.x)<vx&&Math.abs(-p.y-t.z)<vz;
    const rel=o===pl||S.wars[o<pl?o+'|'+pl:pl+'|'+o];
    if(!(inView&&(rel||near)))continue;want.set(i,mainUnit(pr.u)+'|'+unitLabel(pr.u)+'|'+o)}
  if(want.size>140){const arr=[...want.keys()].sort((a,b)=>Math.hypot(W.prov[a].x-t.x,-W.prov[a].y-t.z)-Math.hypot(W.prov[b].x-t.x,-W.prov[b].y-t.z));for(const k of arr.slice(140))want.delete(k)}
  for(const [i,m] of M.mk){if(want.get(i)!==m.userData.sig){M.markers.remove(m);M.mk.delete(i)}}
  for(const [i,sig] of want){if(M.mk.has(i))continue;const g=new THREE.Group();g.userData.sig=sig;const p=W.prov[i];g.position.set(p.x,0,-p.y);
    const [k,lab,o]=sig.split('|');const col=countryColor(o);
    const ring=new THREE.Mesh(new THREE.CircleGeometry(0.62,24),new THREE.MeshBasicMaterial({color:new THREE.Color(col[0]/255,col[1]/255,col[2]/255),transparent:true,opacity:.55,depthWrite:false}));ring.rotation.x=-Math.PI/2;ring.position.y=0.02;g.add(ring);
    const s=textSprite(lab,{size:40,bg:'#000a'});s.position.y=1.25;s.scale.set(s.userData.ar*0.42,0.42,1);g.add(s);
    const def=UNITS[k];instance(def.map||def.model,k==='inf'?1.1:1.25,k==='inf').then(o3=>{const kind=def.kind;if(kind==='air')o3.position.y=0.5;o3.rotation.y=Math.PI*0.75;g.add(o3)});
    M.markers.add(g);M.mk.set(i,g)}
}
// ---------- effects ----------
let flashTex=null,smokeTex=null;
function radTex(inner,outer){const c=document.createElement('canvas');c.width=c.height=128;const x=c.getContext('2d');const g=x.createRadialGradient(64,64,0,64,64,64);g.addColorStop(0,inner);g.addColorStop(.4,inner.replace(/[\d.]+\)$/,'0.6)'));g.addColorStop(1,outer);x.fillStyle=g;x.fillRect(0,0,128,128);const t=new THREE.CanvasTexture(c);t.colorSpace=THREE.SRGBColorSpace;return t}
export function explosion(x,z,scale=1,delay=0,y=null){
  flashTex=flashTex||radTex('rgba(255,230,150,1)','rgba(255,80,0,0)');smokeTex=smokeTex||radTex('rgba(60,55,50,0.9)','rgba(40,40,40,0)');
  const f=new THREE.Sprite(new THREE.SpriteMaterial({map:flashTex,blending:THREE.AdditiveBlending,depthWrite:false,transparent:true}));
  const sm=new THREE.Sprite(new THREE.SpriteMaterial({map:smokeTex,depthWrite:false,transparent:true,opacity:0}));
  const by=y??0;f.position.set(x,by+0.2*scale,z);sm.position.set(x,by+0.3*scale,z);f.scale.setScalar(0.01);M.fx.add(sm);M.fx.add(f);
  M.fxList.push({t:-delay,dur:1.6,up(t){if(t<0)return;const k=t/1.6;f.scale.setScalar(scale*(0.3+k*1.6));f.material.opacity=Math.max(0,1-k*1.6);sm.material.opacity=Math.min(0.8,k*3)*(1-k);sm.scale.setScalar(scale*(0.5+k*2));sm.position.y=by+0.3*scale+k*scale},end(){M.fx.remove(f,sm);f.material.dispose();sm.material.dispose()}});
}
export async function attackAnim(from,to,kind,onHit){
  const W=M.W;const a=W.prov[from],b=W.prov[to];const ax=a.x,az=-a.y,bx=b.x,bz=-b.y;
  const def=UNITS[kind]||UNITS.tank;const n=3;const objs=[];
  for(let k=0;k<n;k++){const o=await instance(def.map||def.model,Math.max(0.5,M.t.d*0.03));o.lookAt(bx-ax,0,bz-az);M.fx.add(o);objs.push(o)}
  const ang=Math.atan2(bx-ax,bz-az);objs.forEach(o=>o.rotation.set(0,ang,0));
  const dur=1.6;let hit=false;
  M.fxList.push({t:0,dur:dur+0.2,up(t){const k=Math.min(1,t/dur);objs.forEach((o,j)=>{const off=(j-1)*0.35;const air=def.kind==='air';o.position.set(ax+(bx-ax)*k+off*Math.cos(ang),air?Math.sin(k*Math.PI)*M.t.d*0.05+0.3:0.05,az+(bz-az)*k-off*Math.sin(ang))});if(k>=0.9&&!hit){hit=true;onHit&&onHit()}},end(){objs.forEach(o=>M.fx.remove(o))}});
}
export function tickMap(dt,time){
  M.uni.time.value=time;M.uni.flagA.value=0.24*Math.min(1,Math.max(0.25,(M.t.d-4)/18));
  if(M.goal){const g=M.goal,t=M.t;const k=Math.min(1,dt*3);t.x+=(g.x-t.x)*k;t.z+=(g.z-t.z)*k;t.d+=(g.d-t.d)*k;if(Math.abs(g.x-t.x)+Math.abs(g.z-t.z)+Math.abs(g.d-t.d)<0.05)M.goal=null}
  clampT();
  if(M.shake>0){M.shake-=dt}
  updateCam();if(M.shake>0){M.cam.position.x+=(Math.random()-.5)*M.t.d*0.01;M.cam.position.z+=(Math.random()-.5)*M.t.d*0.01}
  // markers scale with zoom
  const ms=Math.min(3,Math.max(0.05,M.t.d*0.022));for(const m of M.markers.children)m.scale.setScalar(ms);
  const showC=M.t.d>9;for(const s of M.clabels){s.visible=showC;const sc=s.userData.base*Math.min(1,M.t.d/45);s.scale.set(sc*s.userData.ar*0.55,sc*0.55,1)}
  for(let i=M.fxList.length-1;i>=0;i--){const f=M.fxList[i];f.t+=dt;f.up(f.t);if(f.t>=f.dur){f.end();M.fxList.splice(i,1)}}
}
export function resizeMap(){M.cam.aspect=innerWidth/innerHeight;M.cam.updateProjectionMatrix()}

// ---------- projectiles & air strikes ----------
function puff(x,y,z,s,life=1.1){smokeTex=smokeTex||radTex('rgba(60,55,50,0.9)','rgba(40,40,40,0)');
  const sm=new THREE.Sprite(new THREE.SpriteMaterial({map:smokeTex,depthWrite:false,transparent:true,opacity:.75,color:0xf0f0f0}));sm.position.set(x,y,z);sm.scale.setScalar(s);M.fx.add(sm);
  M.fxList.push({t:0,dur:life,up(t){const k=t/life;sm.scale.setScalar(s*(1+k*2.2));sm.material.opacity=.75*(1-k)},end(){M.fx.remove(sm);sm.material.dispose()}})}
// p0/p1: [x,y,z] or function returning [x,y,z] (homing)
function projectile(p0,p1,{dur=0.8,arc=0,size=0.3,trail=true,onEnd}={}){
  flashTex=flashTex||radTex('rgba(255,230,150,1)','rgba(255,80,0,0)');
  const m=new THREE.Sprite(new THREE.SpriteMaterial({map:flashTex,blending:THREE.AdditiveBlending,depthWrite:false,transparent:true}));m.scale.setScalar(size);M.fx.add(m);
  let lastP=0;const P=v=>typeof v==='function'?v():v;
  M.fxList.push({t:0,dur,up(t){const k=Math.min(1,t/dur);const a=P(p0),b=P(p1);const e=k*k*(3-2*k)*0.35+k*0.65;
    m.position.set(a[0]+(b[0]-a[0])*e,a[1]+(b[1]-a[1])*e+Math.sin(k*Math.PI)*arc,a[2]+(b[2]-a[2])*e);
    if(trail&&t-lastP>0.035){lastP=t;puff(m.position.x,m.position.y,m.position.z,size*1.3,1.1)}},
    end(){M.fx.remove(m);m.material.dispose();onEnd&&onEnd(m.position.clone())}});
}
export function shells(from,to,n,onImpact){const W=M.W;const a=W.prov[from],b=W.prov[to];const s=Math.max(0.35,M.t.d*0.025);
  for(let k=0;k<n;k++)setTimeout(()=>projectile([a.x,0.1,-a.y],[b.x+(Math.random()-.5)*s*3,0,-b.y+(Math.random()-.5)*s*3],{dur:1.1,arc:Math.hypot(b.x-a.x,b.y-a.y)*0.35+s,size:s*0.5,onEnd:p=>{explosion(p.x,p.z,s*1.6);onImpact&&onImpact(k)}}),k*260)}
// jets fly over the target, fire missiles; optional SAM shoots one jet down
export async function strikeAnim(from,to,kind,o={}){
  const W=M.W;const a=W.prov[from],b=W.prov[to];const ax=a.x,az=-a.y,bx=b.x,bz=-b.y;
  const dist=Math.hypot(bx-ax,bz-az)||1;const ux=(bx-ax)/dist,uz=(bz-az)/dist;
  const def=UNITS[kind]||UNITS.jet;const n=kind==='jet'?3:2;const s=Math.max(0.5,M.t.d*0.032);const h=s*2.6;
  const objs=[];for(let k=0;k<n;k++){const ob=await instance(def.map||def.model,s*1.3);M.fx.add(ob);objs.push(ob)}
  const ang=Math.atan2(ux,uz);
  // path: start a little before A, end well past B
  const sx=ax-ux*s*3,sz=az-uz*s*3,ex=bx+ux*Math.max(dist*0.5,s*12),ez=bz+uz*Math.max(dist*0.5,s*12);
  const len=Math.hypot(ex-sx,ez-sz);const dur=Math.min(5,Math.max(2.6,len*0.09));const kB=Math.hypot(bx-sx,bz-sz)/len;
  const off=j=>[(j-(n-1)/2)*s*1.4,Math.abs(j-(n-1)/2)*s*1.2];
  const posOf=(j,k)=>{const [lat,back]=off(j);return [sx+(ex-sx)*k+uz*lat-ux*back,h,sz+(ez-sz)*k-ux*lat-uz*back]};
  let fired=false,sam=false,downJ=-1,fallT=0;const fall={};
  o.onStart&&o.onStart();
  M.fxList.push({t:0,dur:dur+0.3,up(t){const k=Math.min(1,t/dur);
    objs.forEach((ob,j)=>{if(j===downJ){if(!fall.v)return;fall.y-=fall.v*0.016;fall.v+=0.02;ob.position.x+=ux*s*0.05;ob.position.z+=uz*s*0.05;ob.position.y=Math.max(0,fall.y);ob.rotation.z+=0.25;if(fall.y<=0&&!fall.done){fall.done=true;explosion(ob.position.x,ob.position.z,s*1.8);o.onCrash&&o.onCrash();ob.visible=false}return}
      const p=posOf(j,k);ob.position.set(...p);ob.rotation.set(0,ang,0);if(k>0.92)ob.scale.multiplyScalar(0.9)});
    if(o.down&&!sam&&k>=kB*0.62){sam=true;downJ=0;const tgt=objs[0];o.onSam&&o.onSam();
      const lead=()=>[tgt.position.x+ux*s*0.6,tgt.position.y,tgt.position.z+uz*s*0.6];
      // freeze the jet's slot as the SAM homes in
      projectile([bx,0.05,bz],lead,{dur:0.9,size:s*0.65,onEnd:p=>{explosion(p.x,p.z,s*2.2,0,p.y);fall.y=p.y;fall.v=0.05;o.onIntercept&&o.onIntercept()}});
      downJ=-2;setTimeout(()=>{downJ=0},880)}
    if(!fired&&k>=kB*0.72){fired=true;o.onLaunch&&o.onLaunch();let first=true;
      objs.forEach((ob,j)=>{if(j===0&&o.down)return;for(let m=0;m<2;m++)setTimeout(()=>{const st=[ob.position.x,ob.position.y-s*0.2,ob.position.z];
        projectile(st,[bx+(Math.random()-.5)*s*2.5,0,bz+(Math.random()-.5)*s*2.5],{dur:0.55,size:s*0.5,onEnd:p=>{explosion(p.x,p.z,s*(1.8+Math.random()*0.8));if(first){first=false;o.onHit&&o.onHit()}}})},m*170+j*90)})}
  },end(){objs.forEach(ob=>M.fx.remove(ob));o.onEnd&&o.onEnd()}});
}
