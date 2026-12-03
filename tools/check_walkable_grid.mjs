import assert from 'node:assert/strict';
import {registerHooks} from 'node:module';

registerHooks({resolve(id,context,next){
  if(id==='three')return {url:new URL('../game/vendor/three/three.module.min.js',import.meta.url).href,shortCircuit:true};
  return next(id,context);
}});
const T=await import('three');
const {WalkableGrid}=await import('../game/js/world/walkable_grid.js');
const ray=new T.Raycaster();
let checks=0;

function check(grid,meshes,origin,direction,near=0,far=12){
  ray.set(origin,direction.clone().normalize());ray.near=near;ray.far=far;
  const reference=ray.intersectObjects(meshes,false)[0],hit=grid.firstHit(ray);
  assert.equal(hit?.object,reference?.object);
  assert.equal(hit?.faceIndex,reference?.faceIndex);
  if(hit)assert.ok(Math.abs(hit.distance-reference.distance)<1e-7);
  checks++;
  return hit;
}

// A whole set of distinct sloping faces in a single cell. Repeat face zero
// at the end to verify that equal-distance contacts still choose the first.
const points=[];
for(let z=0;z<12;z++)for(let x=0;x<12;x++){
  const u=.19*x,v=.19*z,h=.13*Math.sin(x+z);
  points.push(u,h,v,u,h+.043,v+.16,u+.17,h-.018,v);
}
points.push(...points.slice(0,9));
const geometry=new T.BufferGeometry();
geometry.setAttribute('position',new T.Float32BufferAttribute(points,3));
const down=new T.Vector3(0,-1,0),up=new T.Vector3(0,1,0);
for(const side of [T.FrontSide,T.BackSide,T.DoubleSide]){
  for(const [offset,scale] of [[0,1],[-20,-1.1],[130000,1]]){
    const mesh=new T.Mesh(geometry,new T.MeshBasicMaterial({side}));
    mesh.position.set(offset,.12,1);mesh.scale.set(scale,.91,1.12);mesh.rotation.y=.13;
    mesh.updateMatrixWorld(true);
    const meshes=[mesh],grid=new WalkableGrid(meshes);
    for(let z=0;z<12;z++)for(let x=0;x<12;x++){
      const p=mesh.localToWorld(new T.Vector3(x*.19+.033,1,z*.19+.044));
      check(grid,meshes,p,down);
      check(grid,meshes,p,down,0,.4);
      check(grid,meshes,p,down,1.8,3);
      const below=p.clone();below.y-=3;
      check(grid,meshes,below,up);
      check(grid,meshes,p,new T.Vector3(.04,-1,-.005));
    }
    mesh.layers.set(2);
    check(grid,meshes,mesh.position.clone().add(up),down);
  }
}

// Large triangles use the separate wide list. Non-default draw ranges go
// through Three, and can win a nearest-hit query over the static grid.
const wide=new T.Mesh(new T.PlaneGeometry(150,150),new T.MeshBasicMaterial({side:T.DoubleSide}));
wide.rotation.x=-Math.PI/2;
const fallback=new T.Mesh(geometry.clone(),new T.MeshBasicMaterial({side:T.DoubleSide}));
fallback.position.y=.5;fallback.geometry.setDrawRange(0,3);
const meshes=[wide,fallback];meshes.forEach(m=>m.updateMatrixWorld(true));
const grid=new WalkableGrid(meshes);
assert.equal(check(grid,meshes,new T.Vector3(.033,2,.044),down).object,fallback);
assert.equal(check(grid,meshes,new T.Vector3(30,5,-19),down).object,wide);
check(grid,meshes,new T.Vector3(30,5,-19),up,0,Infinity);
console.log('PASS',checks,'finite, infinite, mirrored, sided, overlapping and partial-range rays');
