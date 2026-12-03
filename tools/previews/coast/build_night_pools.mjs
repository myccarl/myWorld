// Rebuild the static work-light spill after editing the town or its fixtures:
// node tools/previews/coast/build_night_pools.mjs
import {createRequire,registerHooks} from 'node:module';
import {readFileSync} from 'node:fs';
import {fileURLToPath} from 'node:url';

const root=new URL('../../../',import.meta.url);
registerHooks({resolve(id,ctx,next){
  if(id==='three')return {url:new URL('game/vendor/three/three.module.min.js',root).href,shortCircuit:true};
  if(id.startsWith('three/addons/'))return {url:new URL('game/vendor/'+id,root).href,shortCircuit:true};
  return next(id,ctx);
}});
globalThis.self=globalThis;
globalThis.createImageBitmap=async()=>({width:1,height:1,close(){}});
globalThis.Image??=class {set src(v){this.width=this.height=1;queueMicrotask(()=>this.onload?.());}};
globalThis.ProgressEvent??=class {constructor(type,opts){Object.assign(this,opts);}};
const {GLTFLoader}=await import('three/addons/loaders/GLTFLoader.js');
const {MeshoptDecoder}=await import('three/addons/libs/meshopt_decoder.module.js');
const {processWorld}=await import('../../../game/js/world/loader.js');
const {Ground}=await import('../../../game/js/world/ground.js');
const {bakeNightGeometry,poolSignature}=await import('../../../game/js/world/harbour_night.js');
const bytes=readFileSync(new URL('game/assets/town.glb',root));
const gltf=await new GLTFLoader().setMeshoptDecoder(MeshoptDecoder).parseAsync(bytes.buffer.slice(bytes.byteOffset,bytes.byteOffset+bytes.byteLength),'');
const map=processWorld(gltf.scene,{lambert:false});
const ground=new Ground([...map.walkables,...map.districtMeshes],{staticMap:true});
const geom=await bakeNightGeometry(ground),signature=poolSignature(ground);
const require=createRequire(new URL('tools/node_tools/package.json',root));
const {Document,NodeIO}=require('@gltf-transform/core');
const {EXTMeshoptCompression}=require('@gltf-transform/extensions');
const {MeshoptEncoder}=require('meshoptimizer');await MeshoptEncoder.ready;
const doc=new Document(),buffer=doc.createBuffer();
const accessor=(kind,data)=>doc.createAccessor().setType(kind).setArray(data).setBuffer(buffer);
const colours=Uint8Array.from(geom.attributes.color.array,v=>Math.round(v*255));
const prim=doc.createPrimitive().setAttribute('POSITION',accessor('VEC3',geom.attributes.position.array))
  .setAttribute('COLOR_0',accessor('VEC3',colours).setNormalized(true))
  .setAttribute('_BOARD',accessor('SCALAR',geom.attributes.board.array))
  .setIndices(accessor('SCALAR',geom.index.array));
const node=doc.createNode('Night pools').setMesh(doc.createMesh().addPrimitive(prim)).setExtras({poolSignature:signature});
doc.createScene().addChild(node);
doc.createExtension(EXTMeshoptCompression).setRequired(true).setEncoderOptions({method:EXTMeshoptCompression.EncoderMethod.QUANTIZE});
const io=new NodeIO().registerExtensions([EXTMeshoptCompression]).registerDependencies({'meshopt.encoder':MeshoptEncoder});
await io.write(fileURLToPath(new URL('game/assets/shore/harbour_spill.glb',root)),doc);
console.log(signature,geom.attributes.position.count,'vertices',geom.index.count/3,'triangles');

