import * as T from 'three';
import {GLTFLoader} from 'three/addons/loaders/GLTFLoader.js';
import {MeshoptDecoder} from 'three/addons/libs/meshopt_decoder.module.js';

const loader=new GLTFLoader().setMeshoptDecoder(MeshoptDecoder);
const pending=new Map(),templates=new Map(),owners=new WeakMap();

// The GLB is immutable. A living actor keeps its source available to other
// stages, but a departed cast does not pin decoded images or animation tracks.
async function acquire(url){
  const live=templates.get(url)?.deref();
  if(live)return live;
  if(!pending.has(url)){
    const request=loader.loadAsync(url).then(({scene,animations})=>{
      const source={scene,animations};
      if(typeof WeakRef==='function')templates.set(url,new WeakRef(source));
      return source;
    }).finally(()=>pending.delete(url));
    pending.set(url,request);
  }
  return pending.get(url);
}

// Keep disposal and optional costume attributes local. Only the read-only
// vertex/index arrays are shared, including Meshopt interleaved attributes.
function geometryView(src){
  if(Object.keys(src.morphAttributes).length)return src.clone();
  const g=new T.BufferGeometry(),streams=new Map();
  function view(a){
    if(!a.isInterleavedBufferAttribute)return new T.BufferAttribute(a.array,a.itemSize,a.normalized);
    const d=a.data;
    if(!streams.has(d))streams.set(d,new T.InterleavedBuffer(d.array,d.stride));
    return new T.InterleavedBufferAttribute(streams.get(d),a.itemSize,a.offset,a.normalized);
  }
  for(const [key,a] of Object.entries(src.attributes))g.setAttribute(key,view(a));
  if(src.index)g.setIndex(view(src.index));
  for(const {start,count,materialIndex} of src.groups)g.addGroup(start,count,materialIndex);
  g.setDrawRange(src.drawRange.start,src.drawRange.count);
  g.name=src.name;
  return g;
}

export async function actorSource(url){
  if(!/\/characters\/rb_(work|suit)_\w+\.glb$/.test(url))return loader.loadAsync(url);
  const source=await acquire(url),scene=source.scene.clone(true);
  const nodes=new Map(),skeletons=new Map(),materials=new Map(),textures=new Map();
  function pair(a,b){
    nodes.set(a,b);
    for(let i=0;i<a.children.length;i++)pair(a.children[i],b.children[i]);
  }
  pair(source.scene,scene);
  function costume(src){
    if(materials.has(src))return materials.get(src);
    const mat=src.clone();
    for(const [slot,t] of Object.entries(src))if(t?.isTexture){
      if(!textures.has(t))textures.set(t,t.clone());
      mat[slot]=textures.get(t);
    }
    materials.set(src,mat);
    return mat;
  }
  for(const [src,dst] of nodes){
    if(!src.isMesh)continue;
    dst.geometry=geometryView(src.geometry);
    dst.material=Array.isArray(src.material)?src.material.map(costume):costume(src.material);
    if(!src.isSkinnedMesh)continue;
    const sk=src.skeleton;
    // The inverse bind pose is constant. Animation, IK and bone textures
    // must operate exclusively on the new tree.
    if(!skeletons.has(sk))skeletons.set(sk,new T.Skeleton(sk.bones.map(b=>nodes.get(b)),sk.boneInverses));
    dst.skeleton=skeletons.get(sk);
  }
  owners.set(scene,source);
  return {scene,animations:source.animations};
}
