// Natural terrain for the province view: real elevation + procedural mountains, coasts, islands, rivers, lakes, PBR splat, 3D ocean
import * as THREE from 'three';
export const WY=-6; // water level
export const R=3400; // half size of the terrain domain
export const RI=680; // fine inner terrain half size
const R1=800; // fine coastline grid half size
// ---------- noise ----------
function hash(i,j){let h=(i*374761393+j*668265263)|0;h=(h^(h>>>13))*1274126177|0;return ((h^(h>>>16))>>>0)/4294967296}
function vnoise(x,z){const i=Math.floor(x),j=Math.floor(z);const fx=x-i,fz=z-j;const u=fx*fx*(3-2*fx),v=fz*fz*(3-2*fz);
  const a=hash(i,j),b=hash(i+1,j),c=hash(i,j+1),d=hash(i+1,j+1);return a+(b-a)*u+(c-a)*v+(a-b-c+d)*u*v}
function fbm(x,z,o=4){let s=0,a=0.5,f=1,n=0;for(let k=0;k<o;k++){s+=vnoise(x*f+k*17.3,z*f-k*9.1)*a;n+=a;a*=0.5;f*=2.03}return s/n}
function ridged(x,z,o=4){let s=0,a=0.5,f=1,n=0;for(let k=0;k<o;k++){const v=1-Math.abs(vnoise(x*f+k*31.7,z*f+k*5.3)*2-1);s+=v*v*a;n+=a;a*=0.5;f*=2.1}return s/n}
const sstep=(a,b,x)=>{const t=Math.min(1,Math.max(0,(x-a)/(b-a)));return t*t*(3-2*t)};
// ---------- elevation data (real world, meters) ----------
let ELEV=null;
export async function loadElev(){if(ELEV!==null)return ELEV;try{const r=await fetch('elev.bin');ELEV=r.ok?new Uint8Array(await r.arrayBuffer()):false}catch(e){ELEV=false}return ELEV}
function elevAt(lon,lat){if(!ELEV)return 0;const W=4096,H=2048;let x=(lon+180)/360*W-0.5,y=(90-lat)/180*H-0.5;x=((x%W)+W)%W;y=Math.max(0,Math.min(H-1.001,y));
  const i=Math.floor(x),j=Math.floor(y),fx=x-i,fy=y-j,i2=(i+1)%W;const q=(a,b)=>{const v=ELEV[b*W+a]/255;return v*v*9000};
  return (q(i,j)*(1-fx)+q(i2,j)*fx)*(1-fy)+(q(i,j+1)*(1-fx)+q(i2,j+1)*fx)*fy}
// ---------- province bounding boxes (degrees), computed once ----------
let BB=null;
function bboxes(W,V16){if(BB)return BB;BB=new Float32Array(W.prov.length*4);W.prov.forEach((p,k)=>{let a=1e9,b=-1e9,c=1e9,d=-1e9;for(let v=p.v[0];v<p.v[0]+p.v[1];v++){const x=V16[v*2]/W.S,y=V16[v*2+1]/W.S;if(x<a)a=x;if(x>b)b=x;if(y<c)c=y;if(y>d)d=y}BB.set([a,b,c,d],k*4)});return BB}
// ---------- signed distance helpers ----------
function chamfer(bin,N){// distance (in px) to nearest cell where bin==1
  const D=new Float32Array(N*N);for(let k=0;k<N*N;k++)D[k]=bin[k]?0:1e6;const s2=1.4142;
  for(let y=0;y<N;y++)for(let x=0;x<N;x++){const k=y*N+x;let v=D[k];if(!v)continue;if(x>0)v=Math.min(v,D[k-1]+1);if(y>0){v=Math.min(v,D[k-N]+1);if(x>0)v=Math.min(v,D[k-N-1]+s2);if(x<N-1)v=Math.min(v,D[k-N+1]+s2)}D[k]=v}
  for(let y=N-1;y>=0;y--)for(let x=N-1;x>=0;x--){const k=y*N+x;let v=D[k];if(!v)continue;if(x<N-1)v=Math.min(v,D[k+1]+1);if(y<N-1){v=Math.min(v,D[k+N]+1);if(x<N-1)v=Math.min(v,D[k+N+1]+s2);if(x>0)v=Math.min(v,D[k+N-1]+s2)}D[k]=v}
  return D}
function sdfFromMask(m,N,cell){const land=new Uint8Array(N*N),sea=new Uint8Array(N*N);for(let k=0;k<N*N;k++){if(m[k]>=128)land[k]=1;else sea[k]=1}
  const dl=chamfer(land,N),ds=chamfer(sea,N);const out=new Float32Array(N*N);
  for(let k=0;k<N*N;k++){const sub=(m[k]-128)/255;out[k]=(land[k]?ds[k]-0.5:-(dl[k]-0.5))*cell+sub*cell*0.6}return out}
function sampler(arr,N,ext){// bilinear over [-ext,ext]^2
  return (x,z)=>{let u=(x+ext)/(2*ext)*N-0.5,v=(z+ext)/(2*ext)*N-0.5;u=Math.max(0,Math.min(N-1.001,u));v=Math.max(0,Math.min(N-1.001,v));
    const i=Math.floor(u),j=Math.floor(v),fx=u-i,fy=v-j,k=j*N+i;return (arr[k]*(1-fx)+arr[k+1]*fx)*(1-fy)+(arr[k+N]*(1-fx)+arr[k+N+1]*fx)*fy}}
// ---------- build the height field ----------
// T: {cos,sc,cx,cz} local transform; flat: {pts:[[x,z,r]],segs:[[ax,az,bx,bz,w]]} zones forced to height 0 (buildings, roads)
export function buildField(W,geo,i,T,biome){
  const V16=new Int16Array(geo,0,W.nv*2),I=new Uint32Array(geo,W.nv*4,W.ni);const bb=bboxes(W,V16);
  const N=512;
  const lon0=(-R/T.sc+T.cx)/T.cos,lon1=(R/T.sc+T.cx)/T.cos,lat0=-(R/T.sc+T.cz),lat1=-(-R/T.sc+T.cz);
  const cv=document.createElement('canvas');cv.width=cv.height=N;const x=cv.getContext('2d',{willReadFrequently:true});
  const cand=[];for(let k=0;k<W.prov.length;k++){const o=k*4;if(bb[o+1]<lon0||bb[o]>lon1||bb[o+3]<lat0||bb[o+2]>lat1)continue;cand.push(k)}
  const raster=(ext,list)=>{const toPx=(v)=>[((V16[v*2]/W.S*T.cos-T.cx)*T.sc+ext)/(2*ext)*N,((-V16[v*2+1]/W.S-T.cz)*T.sc+ext)/(2*ext)*N];
    x.clearRect(0,0,N,N);x.fillStyle=x.strokeStyle='#fff';x.lineWidth=0.8;
    for(const k of list){const p=W.prov[k];x.beginPath();for(let t=p.t[0];t<p.t[0]+p.t[1];t+=3){const a=toPx(I[t]),b=toPx(I[t+1]),c=toPx(I[t+2]);x.moveTo(a[0],a[1]);x.lineTo(b[0],b[1]);x.lineTo(c[0],c[1]);x.closePath()}x.fill();x.stroke()}
    const d=x.getImageData(0,0,N,N).data;const m=new Uint8Array(N*N);for(let k=0;k<N*N;k++)m[k]=d[k*4];return sampler(sdfFromMask(m,N,2*ext/N),N,ext)};
  const sF=raster(R1,cand),sC=raster(R,cand),sO=raster(R1,[i]);
  const sdA=(px,pz)=>Math.abs(px)<R1-20&&Math.abs(pz)<R1-20?sF(px,pz):sC(px,pz);
  const sdO=(px,pz)=>Math.abs(px)<R1-20&&Math.abs(pz)<R1-20?sO(px,pz):-999;
  // elevation grid (meters)
  const EN=256,E=new Float32Array(EN*EN);
  for(let j=0;j<EN;j++)for(let k=0;k<EN;k++){const lx=((k+0.5)/EN*2-1)*R,lz=((j+0.5)/EN*2-1)*R;E[j*EN+k]=elevAt((lx/T.sc+T.cx)/T.cos,-(lz/T.sc+T.cz))}
  const eA=sampler(E,EN,R);
  // base elevation = mean inside own province
  let s=0,n=0;for(let j=0;j<EN;j++)for(let k=0;k<EN;k++){const lx=((k+0.5)/EN*2-1)*R,lz=((j+0.5)/EN*2-1)*R;if(sdO(lx,lz)>0){s+=E[j*EN+k];n++}}
  const e0=n?s/n:eA(0,0);let mx=1;for(let j=0;j<EN;j++)for(let k=0;k<EN;k++){const lx=((k+0.5)/EN*2-1)*R,lz=((j+0.5)/EN*2-1)*R;if(Math.hypot(lx,lz)<1100)mx=Math.max(mx,E[j*EN+k]-e0)}
  const kE=Math.min(0.12,Math.max(0.025,230/mx));
  const dry=biome==='desert',cold=biome==='snow'||biome==='taiga';
  const wet=!dry;
  return {sdA,sdO,eA,e0,kE,dry,cold,wet,biome};
}
// full height + material info at a point
export function makeHeight(F,flat){
  const {sdA,sdO,eA,e0,kE,dry}=F;
  return function H(x,z,info){
    const r=Math.hypot(x,z);
    // coastline with natural irregularity
    const warp=(fbm(x*0.012,z*0.012,3)-0.5)*26+(fbm(x*0.045+7,z*0.045,2)-0.5)*7;
    let s=sdA(x,z)+warp;const so=sdO(x,z);
    // procedural islands in open sea
    const isl=fbm(x*0.0024+41,z*0.0024-13,4);const si=(isl-0.6)*900;const farSea=sstep(-150,-320,s);
    if(si>s&&farSea>0)s=Math.max(s,si*farSea-(1-farSea)*50);
    // land relief
    const e=(eA(x,z)-e0)*kE;const ep=e>0?e:e*0.12;
    const hills=(fbm(x*0.0065,z*0.0065,4)-0.45)*(10+Math.max(0,ep)*0.25);
    const rg=ridged(x*0.0042+3,z*0.0042-5,4);
    // procedural ranges on the horizon so every province has big mountains around it
    const far=sstep(560,1050,r);const range=sstep(0.42,0.75,fbm(x*0.0011+5,z*0.0011+9,3))*far;
    let hl=2+ep+hills+rg*Math.max(0,ep)*0.3+range*(120+rg*170)*(dry?0.7:1);
    // inside own province keep hills playable
    const inside=sstep(-30,20,so);const lim=so>0?16:16+(-so)*0.55;if(hl>0)hl=lim*Math.tanh(hl/lim);
    if(hl<1.2)hl=1.2+(hl-1.2)*0.2;
    // rivers (noise zero-lines) and lakes, only in low wet land away from the coast
    let water=0,bank=0;
    if(!dry){const rv=Math.abs(fbm(x*0.0021+91,z*0.0021-37,4)-0.5);const lowland=sstep(40,12,hl)*sstep(25,70,s);
      const ch=(1-sstep(0.022,0.036,rv))*lowland;const val=(1-sstep(0.03,0.11,rv))*lowland;
      const ln=fbm(x*0.0032-71,z*0.0032+19,3);const lk=sstep(0.66,0.71,ln)*lowland;const lb=sstep(0.6,0.68,ln)*lowland;
      hl=hl*(1-val*0.75)+Math.min(hl,2.2)*val*0.75;hl=hl*(1-lb*0.8)+Math.min(hl,2)*lb*0.8;
      water=Math.max(ch,lk);bank=Math.max(val,lb);
      hl=hl*(1-water)+(WY-3.2)*water}
    // coast profile
    const rocky=sstep(0.5,0.62,fbm(x*0.006-21,z*0.006+3,3));
    let h;
    if(s>0){const bw=dry?26:18;const beachH=WY+0.5+Math.min(s,bw)*0.12;const cliffH=WY+Math.min(s*1.6,10+rg*14);const coastH=beachH*(1-rocky)+cliffH*rocky;
      const t=sstep(bw*0.3,bw*2.2,s);h=coastH*(1-t)+Math.max(coastH,hl)*t}
    else{const d=-s;h=WY-Math.min(60,0.8+d*0.22+Math.max(0,d-60)*0.08)+(fbm(x*0.01,z*0.01,2)-0.5)*3*sstep(0,40,d);if(rocky>0.5&&d<12)h+=2.5*(1-d/12)}
    // flatten zones (building slots, roads) inside the province
    let f=0;if(flat&&so>-80){for(const [px,pz,pr] of flat.pts){const d=Math.hypot(x-px,z-pz);if(d<pr*2.2)f=Math.max(f,1-sstep(pr,pr*2.2,d))}
      for(const [ax,az,bx,bz,w] of flat.segs){const dx=bx-ax,dz=bz-az;const t=Math.max(0,Math.min(1,((x-ax)*dx+(z-az)*dz)/(dx*dx+dz*dz+1e-9)));const d=Math.hypot(x-ax-t*dx,z-az-t*dz);if(d<w*2.5)f=Math.max(f,1-sstep(w,w*2.5,d))}
      if(s<4)f*=sstep(-8,4,s)}
    h=h*(1-f);
    if(info){info.s=s;info.so=so;info.water=water*(1-f);info.bank=bank*(1-f);info.rocky=rocky;info.flat=f;info.rg=rg}
    return h;
  }
}
// ---------- terrain mesh ----------
const tl=new THREE.TextureLoader();
function gridGeo(H,F,nx,fx,drop){
  const nv=(nx+1)*(nx+1);const pos=new Float32Array(nv*3),uv=new Float32Array(nv*2),col=new Float32Array(nv*3),meta=new Float32Array(nv*3);const info={};
  for(let j=0;j<=nx;j++)for(let k=0;k<=nx;k++){const v=j*(nx+1)+k;const x=fx(k),z=fx(j);let h;
    if(drop&&drop(k,j)){h=WY-80;info.s=0;info.bank=0;info.water=0;info.rocky=0;info.so=-1}else h=H(x,z,info);
    pos[v*3]=x;pos[v*3+1]=h;pos[v*3+2]=z;uv[v*2]=x/55;uv[v*2+1]=z/55;meta[v*3]=info.s;meta[v*3+1]=info.bank+info.water;meta[v*3+2]=info.rocky;
    const mac=0.86+fbm(x*0.008+3,z*0.008,3)*0.28;const out=info.so<0?0.92:1;col[v*3]=col[v*3+1]=col[v*3+2]=mac*out}
  const idx=[];for(let j=0;j<nx;j++)for(let k=0;k<nx;k++){if(drop&&drop(k,j)&&drop(k+1,j)&&drop(k,j+1)&&drop(k+1,j+1))continue;const a0=j*(nx+1)+k,b0=a0+1,c0=a0+nx+1,d0=c0+1;idx.push(a0,c0,b0,b0,c0,d0)}
  const g=new THREE.BufferGeometry();g.setAttribute('position',new THREE.BufferAttribute(pos,3));g.setAttribute('uv',new THREE.BufferAttribute(uv,2));g.setIndex(idx);g.computeVertexNormals();
  splat(g,F,pos,meta,nv);g.setAttribute('color',new THREE.BufferAttribute(col,3));return g}
export function buildTerrainMesh(H,F,q,layers){
  const NI=[100,140,180,220][q],NO=[80,100,120,140][q];const a=0.45;
  const gi=gridGeo(H,F,NI,k=>{const u=k/NI*2-1;return RI*(a*u+(1-a)*u*u*u)});
  const c=2*R/NO,nin=Math.round(RI/c);const half=NO/2;
  const go=gridGeo(H,F,NO,k=>-R+k*c,(k,j)=>Math.abs(k-half)<nin&&Math.abs(j-half)<nin);
  const m=terrainMat(q,layers);const grp=new THREE.Group();
  const mi=new THREE.Mesh(gi,m),mo=new THREE.Mesh(go,m);mi.receiveShadow=mo.receiveShadow=true;mi.castShadow=q>=2;grp.add(mi,mo);return grp}
function splat(g,F,pos,meta,nv){const spl=new Float32Array(nv*4);
  const nrm=g.attributes.normal.array;const snowLine=F.biome==='snow'?-99:F.cold?70:F.dry?230:150;
  for(let v=0;v<nv;v++){const h=pos[v*3+1],ny=nrm[v*3+1],s=meta[v*3],wet=meta[v*3+1],rocky=meta[v*3+2];
    let rock=sstep(0.86,0.66,ny)+sstep(90,190,h)*0.35;let snow=sstep(snowLine,snowLine+35,h)*sstep(0.55,0.75,ny);
    let sand=(s<(F.dry?40:26)?1-sstep(F.dry?20:10,F.dry?40:26,s):0)*(1-rocky*0.85);if(h<WY)sand=Math.max(sand,0.8);
    if(s<14&&rocky>0.5)rock=Math.max(rock,1-Math.max(0,s)/14);
    let mud=Math.min(1,wet*1.3)*(F.dry?0.4:1)+sstep(0.6,0.75,fbm(pos[v*3]*0.01+50,pos[v*3+2]*0.01,3))*0.5;
    rock=Math.min(1,rock);snow=Math.max(0,Math.min(1-rock*0.5,snow));sand=Math.max(0,Math.min(1-rock,sand));mud=Math.max(0,Math.min(1-rock-sand-snow,mud));
    const sum=rock+snow+sand+mud;const f=sum>1?1/sum:1;spl[v*4]=mud*f;spl[v*4+1]=rock*f;spl[v*4+2]=sand*f;spl[v*4+3]=snow*f}
  g.setAttribute('splat',new THREE.BufferAttribute(spl,4))}
function terrainMat(q,layers){const base=layers.base;
  const m=new THREE.MeshStandardMaterial({map:base.map,normalMap:q>=1?base.normalMap:null,roughness:0.95,vertexColors:true});const tint=new THREE.Color(layers.tint??0xffffff);
  if(base.roughnessMap&&q>=2){m.roughnessMap=base.roughnessMap;m.roughness=1}
  m.normalScale.set(1.3,1.3);
  const useN=q>=1&&!!m.normalMap,breakup=q>=2,tri=q>=2;
  m.onBeforeCompile=sh=>{
    sh.uniforms.tMud={value:layers.mud.map};sh.uniforms.tRock={value:layers.rock.map};sh.uniforms.tSand={value:layers.sand.map};sh.uniforms.tSnow={value:layers.snow.map};
    sh.uniforms.nMud={value:layers.mud.normalMap};sh.uniforms.nRock={value:layers.rock.normalMap};sh.uniforms.nSand={value:layers.sand.normalMap};sh.uniforms.nSnow={value:layers.snow.normalMap};
    sh.vertexShader=sh.vertexShader.replace('#include <common>','#include <common>\nattribute vec4 splat;varying vec4 vSpl;varying vec2 vTUv;varying vec3 vWP,vWN;').replace('#include <begin_vertex>','#include <begin_vertex>\nvSpl=splat;vTUv=uv;vWP=(modelMatrix*vec4(position,1.)).xyz;vWN=normalize(mat3(modelMatrix)*normal);');
    sh.fragmentShader=sh.fragmentShader.replace('#include <common>',`#include <common>\nuniform sampler2D tMud,tRock,tSand,tSnow,nMud,nRock,nSand,nSnow;varying vec4 vSpl;varying vec2 vTUv;varying vec3 vWP,vWN;\nvec3 rockC(){${tri?'vec3 b=pow(abs(normalize(vWN)),vec3(4.));b/=b.x+b.y+b.z;vec3 p=vWP/122.;return texture2D(tRock,p.xz).rgb*b.y+texture2D(tRock,p.xy).rgb*b.z+texture2D(tRock,p.zy).rgb*b.x;':'return texture2D(tRock,vTUv*0.45).rgb;'}}`)
     .replace('#include <map_fragment>',`
      float wb=max(0.,1.-vSpl.x-vSpl.y-vSpl.z-vSpl.w);
      vec3 cb=texture2D(map,vTUv).rgb;${breakup?'cb=mix(cb,texture2D(map,vTUv*0.21+0.37).rgb,0.45);':''}cb*=vec3(${tint.r.toFixed(3)},${tint.g.toFixed(3)},${tint.b.toFixed(3)});
      vec3 tc=cb*wb+texture2D(tMud,vTUv*0.8).rgb*vSpl.x+rockC()*vSpl.y+texture2D(tSand,vTUv*0.9).rgb*vSpl.z+texture2D(tSnow,vTUv*0.6).rgb*vSpl.w;
      diffuseColor.rgb*=tc;`);
    if(useN)sh.fragmentShader=sh.fragmentShader.replace('texture2D( normalMap, vNormalMapUv ).xyz','(texture2D(normalMap,vTUv).xyz*wb+texture2D(nMud,vTUv*0.8).xyz*vSpl.x+texture2D(nRock,vTUv*0.45).xyz*vSpl.y+texture2D(nSand,vTUv*0.9).xyz*vSpl.z+texture2D(nSnow,vTUv*0.6).xyz*vSpl.w)');
  };
  m.customProgramCacheKey=()=>'terrain'+useN+breakup+tri+tint.getHex();return m}
// ---------- water ----------
let _wn=null;
function waterNormalTex(){if(_wn)return _wn;const N=256;const d=new Uint8Array(N*N*4);const hf=new Float32Array(N*N);
  const waves=[];for(let k=0;k<22;k++){const fx=Math.round((Math.random()*2-1)*(3+k*0.8)),fz=Math.round((Math.random()*2-1)*(3+k*0.8));waves.push([fx,fz,Math.random()*6.28,1/(1+k*0.35)])}
  for(let y=0;y<N;y++)for(let x=0;x<N;x++){let h=0;for(const [fx,fz,ph,a] of waves)h+=Math.sin((fx*x+fz*y)/N*6.2832+ph)*a;hf[y*N+x]=h}
  for(let y=0;y<N;y++)for(let x=0;x<N;x++){const dx=hf[y*N+(x+1)%N]-hf[y*N+(x+N-1)%N],dz=hf[((y+1)%N)*N+x]-hf[((y+N-1)%N)*N+x];const l=Math.hypot(dx*0.35,dz*0.35,1);const k=(y*N+x)*4;d[k]=(-dx*0.35/l*0.5+0.5)*255;d[k+1]=(-dz*0.35/l*0.5+0.5)*255;d[k+2]=(1/l*0.5+0.5)*255;d[k+3]=255}
  _wn=new THREE.DataTexture(d,N,N);_wn.wrapS=_wn.wrapT=THREE.RepeatWrapping;_wn.generateMipmaps=true;_wn.minFilter=THREE.LinearMipmapLinearFilter;_wn.magFilter=THREE.LinearFilter;_wn.needsUpdate=true;return _wn}
export function buildWater(H,q,sky,sunDir){
  // depth texture: (WY - terrain) over the domain
  const DN=256,dd=new Uint8Array(DN*DN*4);
  for(let j=0;j<DN;j++)for(let k=0;k<DN;k++){const x=((k+0.5)/DN*2-1)*R,z=((j+0.5)/DN*2-1)*R;const d=WY-H(x,z);const o=(j*DN+k)*4;dd[o]=Math.max(0,Math.min(255,d/40*255));dd[o+1]=Math.max(0,Math.min(255,d/4*255+128));dd[o+3]=255}
  const dt=new THREE.DataTexture(dd,DN,DN);dt.magFilter=dt.minFilter=THREE.LinearFilter;dt.needsUpdate=true;
  const seg=[60,90,120,150][q];const Rw=R+2000;const g=new THREE.PlaneGeometry(2,2,seg,seg);g.rotateX(-Math.PI/2);
  {const pa=g.attributes.position;const wf=u=>Rw*(0.16*u+0.84*u*u*u);for(let k=0;k<pa.count;k++){pa.setX(k,wf(pa.getX(k)));pa.setZ(k,wf(pa.getZ(k)))}}
  const u=THREE.UniformsUtils.merge([THREE.UniformsLib.fog,{time:{value:0},tDepth:{value:dt},tN:{value:waterNormalTex()},tSky:{value:sky||null},hasSky:{value:sky?1:0},sunDir:{value:sunDir.clone().normalize()},ext:{value:R},
    skyTop:{value:new THREE.Color(0x4f86c6)},skyHor:{value:new THREE.Color(0xc8d8e8)}}]);
  const m=new THREE.ShaderMaterial({uniforms:u,fog:true,transparent:true,depthWrite:false,vertexShader:`
    uniform float time,ext;uniform sampler2D tDepth;varying vec3 wp;varying vec3 wn;varying float vd;
    #include <fog_pars_vertex>
    vec3 W(vec2 d,float L,float A,float sp,vec2 p,inout vec3 n){float k=6.2832/L;float f=k*dot(d,p)+time*sp;n.xz-=d*k*A*cos(f);return vec3(0.,A*sin(f),0.);}
    void main(){vec4 w=modelMatrix*vec4(position,1.);vec2 du=(w.xz+ext)/(2.*ext);float dep=(du.x>0.&&du.x<1.&&du.y>0.&&du.y<1.)?texture2D(tDepth,du).r*40.:40.;vd=dep;
      float att=clamp(dep/6.,0.,1.)*(1.-smoothstep(700.,1400.,length(w.xz)));vec3 n=vec3(0.,1.,0.);vec3 o=vec3(0.);
      o+=W(normalize(vec2(1.,.3)),170.,1.1*att,1.1,w.xz,n);o+=W(normalize(vec2(-.4,1.)),97.,.6*att,1.5,w.xz,n);o+=W(normalize(vec2(.7,-.6)),61.,.35*att,1.9,w.xz,n);o+=W(normalize(vec2(-.9,-.2)),37.,.18*att,2.4,w.xz,n);
      w.xyz+=o;wp=w.xyz;wn=normalize(n);vec4 mvPosition=viewMatrix*w;gl_Position=projectionMatrix*mvPosition;
      #include <fog_vertex>
    }`,fragmentShader:`
    uniform float time,ext,hasSky;uniform sampler2D tDepth,tN,tSky;uniform vec3 sunDir,skyTop,skyHor;varying vec3 wp;varying vec3 wn;varying float vd;
    #include <fog_pars_fragment>
    vec3 skyC(vec3 r){if(hasSky>.5){vec2 uv=vec2(atan(r.z,r.x)/6.2832+.5,asin(clamp(r.y,-1.,1.))/3.1416+.5);return texture2D(tSky,uv).rgb;}return mix(skyHor,skyTop,clamp(r.y*1.6,0.,1.));}
    void main(){vec2 du=(wp.xz+ext)/(2.*ext);bool inD=du.x>0.&&du.x<1.&&du.y>0.&&du.y<1.;vec4 dv=inD?texture2D(tDepth,du):vec4(1.,1.,0.,1.);float d=dv.r*40.;float dn=(dv.g-.5)*4.;if(dn<1.)d=dn;
      if(d<-0.4)discard;
      vec3 n1=texture2D(tN,wp.xz/95.+vec2(time*.018,time*.011)).xzy*2.-1.;vec3 n2=texture2D(tN,wp.xz/41.-vec2(time*.013,-time*.021)).xzy*2.-1.;
      vec3 N=normalize(wn+vec3(n1.x+n2.x,0.,n1.z+n2.z)*.35);
      vec3 V=normalize(cameraPosition-wp);float fr=.02+.98*pow(1.-max(dot(N,V),0.),5.);
      vec3 Rf=reflect(-V,N);Rf.y=abs(Rf.y);vec3 sk=skyC(Rf);
      vec3 shallow=vec3(.10,.42,.44),deep=vec3(.015,.10,.17);vec3 wc=mix(shallow,deep,smoothstep(0.,26.,d));
      float diff=.55+.45*max(dot(N,sunDir),0.);vec3 c=mix(wc*diff,sk,fr*.85);
      float sp=pow(max(dot(Rf,sunDir),0.),260.)*6.+pow(max(dot(Rf,sunDir),0.),24.)*.12;c+=vec3(1.,.93,.8)*sp;
      float a=mix(.45,.97,smoothstep(0.,7.,d));a=max(a,fr);
      float fn=texture2D(tN,wp.xz/23.+time*.03).r;float foam=(1.-smoothstep(.0,1.1,d+fn*.6-.2))*smoothstep(-.4,.2,d);
      c=mix(c,vec3(.93,.96,.97),foam*.7);a=max(a,foam*.8);
      gl_FragColor=vec4(c,a);
      #include <tonemapping_fragment>
      #include <colorspace_fragment>
      #include <fog_fragment>
    }`});
  const w=new THREE.Mesh(g,m);w.position.y=WY;w.renderOrder=2;w.userData.depthTex=dt;return w;
}
// ---------- vegetation placement helpers ----------
export function forestMask(x,z){return fbm(x*0.0038+13,z*0.0038-29,4)}
