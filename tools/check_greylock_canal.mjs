import {registerHooks} from 'node:module';
import {readFileSync} from 'node:fs';
import {pathToFileURL} from 'node:url';
import path from 'node:path';
import assert from 'node:assert/strict';

const root=process.cwd(),file=p=>pathToFileURL(path.join(root,p)).href;
registerHooks({resolve(id,ctx,next){
  if(id==='three')return {url:file('game/vendor/three/three.module.min.js'),shortCircuit:true};
  if(id.startsWith('three/addons/'))return {url:file('game/vendor/'+id),shortCircuit:true};
  return next(id,ctx);
}});
globalThis.self=globalThis;
globalThis.createImageBitmap=async()=>({width:1,height:1,close(){}});
globalThis.Image??=class{constructor(){this.width=this.height=1;}set src(v){queueMicrotask(()=>this.onload?.());}};
globalThis.ProgressEvent??=class{constructor(t,o){Object.assign(this,o);}};
const T=await import('three'),{GLTFLoader}=await import('three/addons/loaders/GLTFLoader.js');
const {MeshoptDecoder}=await import('three/addons/libs/meshopt_decoder.module.js');
const {processWorld}=await import('../game/js/world/loader.js'),{Ground}=await import('../game/js/world/ground.js');
const {Player}=await import('../game/js/world/player.js'),{FreeRoam}=await import('../game/js/world/free_roam.js');
const bytes=readFileSync(path.join(root,'game/assets/town.glb'));
const gltf=await new GLTFLoader().setMeshoptDecoder(MeshoptDecoder).parseAsync(bytes.buffer.slice(bytes.byteOffset,bytes.byteOffset+bytes.byteLength),'');
const map=processWorld(gltf.scene,{lambert:false});
const player=new Player(new T.Scene());player.ground=new Ground([...map.walkables,...map.districtMeshes],{staticMap:true});
const roam={player,map:{district:map.district,colliders:map.anchors.colliders},sea:-.60};
assert.equal(map.district.arches.length,4);
const clear=(x,z,yaw)=>FreeRoam.prototype.waterClear.call(roam,x,z,yaw);
assert.ok(clear(-12.9,53.7,Math.PI),'home berth');
assert.ok(clear(-16.8,53,1.3),'rowboat preview');
assert.ok(clear(-64,85,1.07),'signal tower view');
for(const [x,z] of [[32,52],[-79,48],[-79,66],[-79,84]]){
  for(let xx=x-4;xx<=x+4;xx+=.125)assert.ok(clear(xx,z,-Math.PI/2),'pass through arch at '+[xx,z]);
}
for(const [x,z] of [[-79,57],[-79,75],[32,39],[-16,98],[-8,85]])assert.ok(!clear(x,z,0),'must stop hull at '+[x,z]);
// Cross by the carriageway, without dropping into the aperture below it.
player.placeAt(new T.Vector3(32,.03,22));player.grounded=true;
for(let step=0;step<370;step++){
  const old=player.position.z;
  assert.ok(player.tryMove(0,.16,1/30,map.anchors.colliders)&&player.position.z>old+.12,'deck interrupted at '+player.position.toArray());
}
assert.ok(player.position.z>80&&Math.abs(player.position.y-.68)<.08,'arrived on opposite towpath');
const mooring=new T.Vector3(-32,-.60,70.2);
assert.ok(clear(mooring.x,mooring.z,-Math.PI/2),'berth beside opposite bank');
const land=FreeRoam.prototype.findLand.call(roam,mooring);
assert.ok(land&&land.z>mooring.z&&land.y>.40,'land on opposite quay');
const {poolSignature}=await import('../game/js/world/harbour_night.js');
const spill=readFileSync(path.join(root,'game/assets/shore/harbour_spill.glb'));
const night=JSON.parse(spill.toString('utf8',20,20+spill.readUInt32LE(12)));
assert.equal(night.nodes[0].extras.poolSignature,poolSignature(player.ground),'cached work-light geometry must match');
console.log('PASS 4 navigable arches; bridge piers, cargo hull and far bank block; bridge walked; opposite towpath boarding at', land.toArray());
