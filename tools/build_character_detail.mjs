// Build geometry-only near meshes from the accepted portrait tools. The game
// supplies the original actor's textures, rig, clips, props and material slots.
// From the project root: node tools/build_character_detail.mjs [rb_granny ...]
import fs from 'node:fs/promises';
import path from 'node:path';
import {createRequire,registerHooks} from 'node:module';
import {fileURLToPath,pathToFileURL} from 'node:url';

const base=fileURLToPath(new URL('../',import.meta.url));
const require=createRequire(path.join(base,'tools/node_tools/package.json'));
const {Document,NodeIO}=require('@gltf-transform/core');
const {ALL_EXTENSIONS,EXTMeshoptCompression}=require('@gltf-transform/extensions');
const {MeshoptEncoder}=require('meshoptimizer');
const sharp=require('sharp');
registerHooks({resolve(id,ctx,next){
  if(id==='/js/world/character_materials.js')return {shortCircuit:true,url:pathToFileURL(path.join(base,'game',id.slice(1))).href};
  if(id==='three')return {shortCircuit:true,url:pathToFileURL(path.join(base,'game/vendor/three/three.module.min.js')).href};
  if(id.startsWith('three/addons/'))return {shortCircuit:true,url:pathToFileURL(path.join(base,'game/vendor',id)).href};
  return next(id,ctx);
}});
globalThis.self=globalThis;
// GLTFLoader probes WebP support with a one-pixel <img> before decoding.
globalThis.Image=class{constructor(){this.width=this.height=1;}set src(value){queueMicrotask(()=>this.onload?.());}};
globalThis.createImageBitmap=async blob=>{
  const data=await sharp(Buffer.from(await blob.arrayBuffer())).resize(128,128,{fit:'fill'}).ensureAlpha().raw().toBuffer();
  return {width:128,height:128,data,close(){}};
};
globalThis.document={createElement(tag){
  if(tag!=='canvas')throw new Error('Unexpected element: '+tag);
  let image;
  return {getContext(){return {drawImage(bitmap){image=bitmap;},getImageData(){return {data:image.data};}};}};
}};
const {GLTFLoader}=await import('three/addons/loaders/GLTFLoader.js');
const {MeshoptDecoder}=await import('three/addons/libs/meshopt_decoder.module.js');
const {dressPortraitSubject}=await import('./previews/weigh_still/subjects.js');
const {tailorPortraitCloth}=await import('./previews/weigh_still/garments.js');
const {refinePortraitHands}=await import('./previews/weigh_still/hand_detail.js');
await Promise.all([MeshoptDecoder.ready,MeshoptEncoder.ready]);
const io=new NodeIO().registerExtensions(ALL_EXTENSIONS).registerDependencies({'meshopt.encoder':MeshoptEncoder});
const folder=path.join(base,'game/assets/characters'),out=path.join(folder,'detail');
await fs.mkdir(out,{recursive:true});
const ids=process.argv.length>2?process.argv.slice(2):(await fs.readdir(folder)).filter(f=>/^rb_[a-z0-9_]+\.glb$/.test(f)).map(f=>f.slice(0,-4));
const semantic={position:'POSITION',normal:'NORMAL',uv:'TEXCOORD_0',color:'COLOR_0',
  skinIndex:'JOINTS_0',skinWeight:'WEIGHTS_0',portraitEye:'_PORTRAITEYE',portraitHand:'_PORTRAITHAND'};

function storeGeometry(doc,buffer,slot,g){
  const primitive=doc.createPrimitive();
  for(const [name,sem] of Object.entries(semantic)){
    const at=g.attributes[name];if(!at)continue;
    const type=['','SCALAR','VEC2','VEC3','VEC4'][at.itemSize];
    const colour=name==='color'||name.startsWith('portrait');
    const ArrayType=name==='skinIndex'||colour?Uint8Array:name==='skinWeight'?Uint16Array:Float32Array;
    const values=new ArrayType(at.count*at.itemSize);
    for(let i=0;i<at.count;i++)for(let k=0;k<at.itemSize;k++){
      const v=at.getComponent(i,k);
      values[i*at.itemSize+k]=colour?Math.round(v*255):name==='skinWeight'?Math.round(v*65535):v;
    }
    const acc=doc.createAccessor().setBuffer(buffer).setType(type).setArray(values).setNormalized(colour||name==='skinWeight');
    primitive.setAttribute(sem,acc);
  }
  const IndexType=g.attributes.position.count>65535?Uint32Array:Uint16Array;
  primitive.setIndices(doc.createAccessor().setBuffer(buffer).setType('SCALAR').setArray(IndexType.from(g.index.array)));
  return doc.createNode(slot).setMesh(doc.createMesh(slot).addPrimitive(primitive));
}

for(const id of ids){
  if(!/^rb_[a-z0-9_]+$/.test(id))throw new Error('Invalid actor '+id);
  const bytes=await fs.readFile(path.join(folder,id+'.glb'));
  const gltf=await new GLTFLoader().setMeshoptDecoder(MeshoptDecoder).parseAsync(bytes.buffer.slice(bytes.byteOffset,bytes.byteOffset+bytes.byteLength),'');
  const actor=gltf.scene,slots=new Map(),counts={};actor.updateMatrixWorld(true);
  actor.traverse(o=>{
    if(!o.isSkinnedMesh)return;const name=o.material.name;
    const key=name.endsWith(' body')?'body':name.endsWith(' head')?'head':name.endsWith(' opacity')?'hair':name==='Grey Lock headwear'?'hat':null;
    if(key){slots.set(key,o);counts[key]=o.geometry.attributes.position.count;}
  });
  const hat=slots.get('hat');if(hat)hat.visible=false;
  dressPortraitSubject(actor,id==='rb_female_14'?'elsie':'native');
  if(hat)hat.visible=true;
  tailorPortraitCloth(actor);
  const middleIndex=slots.get('body').geometry.index.array.slice();
  refinePortraitHands(actor,['rb_female_14','rb_dockhand_player'].includes(id)?2:1);
  const loose=actor.getObjectByName('Portrait loose hairs');if(loose)slots.set('strands',loose);
  const doc=new Document(),scene=doc.createScene('near'),buffer=doc.createBuffer();
  scene.setExtras({actor:id,counts,bones:slots.get('body').skeleton.bones.map(b=>b.name)});
  let triangles=0;
  for(const [key,mesh] of slots){
    const node=storeGeometry(doc,buffer,key,mesh.geometry);scene.addChild(node);triangles+=mesh.geometry.index.count/3;
    if(key==='body'){
      // Both meshes reference exactly the same refined vertex attributes.
      // Middle distance draws the pre-finger-subdivision topology.
      const middle=node.getMesh().listPrimitives()[0].clone();
      middle.setIndices(doc.createAccessor().setBuffer(buffer).setType('SCALAR').setArray(Uint16Array.from(middleIndex)));
      scene.addChild(doc.createNode('bodyMiddle').setMesh(doc.createMesh('bodyMiddle').addPrimitive(middle)));
    }
  }
  doc.createExtension(EXTMeshoptCompression).setRequired(true).setEncoderOptions({method:EXTMeshoptCompression.EncoderMethod.QUANTIZE});
  const filename=path.join(out,id+'.glb');await io.write(filename,doc);
  console.log(id,triangles+' triangles', (await fs.stat(filename)).size+' bytes');
}
