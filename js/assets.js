import * as THREE from 'three';
import {GLTFLoader} from '../lib/loaders/GLTFLoader.js';
import {KTX2Loader} from '../lib/loaders/KTX2Loader.js';
import {MeshoptDecoder} from '../lib/libs/meshopt_decoder.module.js';
import * as SkeletonUtils from '../lib/utils/SkeletonUtils.js';
let loader=null;const cache=new Map();
export function initLoader(renderer){
  const k=new KTX2Loader().setTranscoderPath('./lib/libs/basis/').detectSupport(renderer);
  loader=new GLTFLoader().setKTX2Loader(k).setMeshoptDecoder(MeshoptDecoder);
}
// returns normalized prototype: {obj, size:Vector3} (base centered on xz, sitting on y=0)
export function getModel(name){
  if(cache.has(name))return cache.get(name);
  const p=loader.loadAsync('models/'+name+'.glb').then(g=>{
    const o=g.scene;o.updateMatrixWorld(true);
    const b=new THREE.Box3().setFromObject(o);const c=b.getCenter(new THREE.Vector3());
    const wrap=new THREE.Group();o.position.sub(new THREE.Vector3(c.x,b.min.y,c.z));wrap.add(o);
    o.traverse(m=>{if(m.isMesh){m.castShadow=true;m.receiveShadow=true;if(m.material){const ms=Array.isArray(m.material)?m.material:[m.material];ms.forEach(x=>{if(x.transmission)x.transmission=0;})}}});
    return {obj:wrap,size:b.getSize(new THREE.Vector3())};
  }).catch(e=>{if(/_0$/.test(name)){cache.delete(name);return getModel(name.replace(/_0$/,'_1'))}console.warn('model fail',name,e);const g=new THREE.Group();g.add(new THREE.Mesh(new THREE.BoxGeometry(1,1,1),new THREE.MeshStandardMaterial({color:0x888888})));return {obj:g,size:new THREE.Vector3(1,1,1)}});
  cache.set(name,p);return p;
}
// clone fitted so the largest horizontal dimension = fit (or height for tall)
export async function instance(name,fit,byHeight=false){
  const m=await getModel(name);const o=m.obj.clone(true);
  const s=fit/(byHeight?m.size.y:Math.max(m.size.x,m.size.z));o.scale.setScalar(s);o.userData.h=m.size.y*s;return o;
}
// Build InstancedMeshes from a model for many copies. mats: array of Matrix4 (placement incl. scale)
export async function instanced(name,mats,fit){
  const m=await getModel(name);const g=new THREE.Group();if(!mats.length)return g;
  const s=fit/Math.max(m.size.x,m.size.z);const S=new THREE.Matrix4().makeScale(s,s,s);
  m.obj.updateMatrixWorld(true);
  m.obj.traverse(mesh=>{if(!mesh.isMesh)return;
    const im=new THREE.InstancedMesh(mesh.geometry,mesh.material,mats.length);
    const local=mesh.matrixWorld.clone();const t=new THREE.Matrix4();
    mats.forEach((M,i)=>{t.copy(M).multiply(S).multiply(local);im.setMatrixAt(i,t)});
    im.castShadow=true;im.receiveShadow=true;im.frustumCulled=false;g.add(im)});
  return g;
}
export function loadTex(url){return new Promise((res,rej)=>new THREE.TextureLoader().load(url,res,undefined,rej))}
export async function loadBin(url){const r=await fetch(url);if(!r.ok)throw new Error(url);return r.arrayBuffer()}

// animated (skinned) models: returns {obj, mixer, actions}
const acache=new Map();
function getAnim(name){if(acache.has(name))return acache.get(name);
  const p=loader.loadAsync('models/'+name+'.glb').then(g=>{g.scene.traverse(m=>{if(m.isMesh){m.castShadow=true;m.frustumCulled=false}});return {scene:g.scene,clips:g.animations,h:1.8}});
  acache.set(name,p);return p}
export async function animInstance(name,height){
  const a=await getAnim(name);const o=SkeletonUtils.clone(a.scene);const wrap=new THREE.Group();wrap.add(o);o.scale.setScalar(height/a.h);
  const mixer=new THREE.AnimationMixer(o);const actions={};for(const c of a.clips)actions[c.name]=mixer.clipAction(c);
  return {obj:wrap,inner:o,mixer,actions};
}
