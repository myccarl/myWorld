import assert from 'node:assert/strict';
import {registerHooks} from 'node:module';

const three=new URL('../game/vendor/three/three.module.min.js',import.meta.url).href;
registerHooks({resolve(s,ctx,next){return s==='three'?{url:three,shortCircuit:true}:next(s,ctx);}});
const T=await import('three');
const {ViewIndices}=await import('../game/js/world/view_indices.js');
const camera=new T.PerspectiveCamera(47,.86,.1,65),scene=new T.Scene();
const cull=new ViewIndices(scene),geo=new T.BufferGeometry(),pts=[],indices=[],spans=[];
for(let i=0;i<100;i++){
  const x=(i%10-5)*2,z=(Math.floor(i/10)-5)*2;
  pts.push(x,0,z,x+.5,0,z,x,0,z+.5);
  indices.push(3*i,3*i+1,3*i+2);
  spans.push({start:3*i,count:3,sphere:new T.Sphere(new T.Vector3(x+.25,0,z+.25),.5),visible:true});
}
geo.setAttribute('position',new T.Float32BufferAttribute(pts,3));geo.setIndex(indices);
const mesh=new T.Mesh(geo);scene.add(mesh);cull.add(mesh,spans,true);
const frustum=new T.Frustum(),projection=new T.Matrix4();
for(let i=0;i<125;i++){
  // Move the source without moving the camera on every other query. Ocean
  // geometry snaps around the player, while the architecture stays put.
  if(i%2===0){
    camera.position.set(Math.cos(i*.17)*6,2,Math.sin(i*.17)*6);
    camera.lookAt(Math.sin(i*.23)*10,0,Math.cos(i*.23)*10);
    camera.updateMatrixWorld();
  }
  mesh.position.set(i%7-3,-.5,i%5-2);scene.updateMatrixWorld();
  scene.onBeforeRender(null,scene,camera,null);
  frustum.setFromProjectionMatrix(projection.multiplyMatrices(camera.projectionMatrix,camera.matrixWorldInverse));
  const expected=spans.flatMap(s=>frustum.intersectsSphere(s.sphere.clone().applyMatrix4(mesh.matrixWorld))?indices.slice(s.start,s.start+3):[]);
  assert.deepEqual(Array.from(geo.index.array.subarray(0,geo.drawRange.count)),expected);
  assert.equal(mesh.visible,!!expected.length);
  assert.ok(geo.index.updateRanges.length<=1);
  if(i%4===0)geo.index.clearUpdateRanges();
}
console.log('PASS: 125 moving views preserve exact source indices, winding and visibility.');
