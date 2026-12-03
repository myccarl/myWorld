import assert from 'node:assert/strict';
import {registerHooks} from 'node:module';
const three=new URL('../game/vendor/three/three.module.min.js',import.meta.url).href;
registerHooks({resolve(id,ctx,next){return id==='three'?{url:three,shortCircuit:true}:next(id,ctx);}});
const T=await import('three'),{StaticInstanceView}=await import('../game/js/world/static_instance_view.js');
const batch=new StaticInstanceView(140),camera=new T.PerspectiveCamera(50,1.8,.1,140);
const mesh=new T.InstancedMesh(new T.BoxGeometry(),new T.MeshBasicMaterial(),96);
const ranges=[],matrix=new T.Matrix4(),col=new T.Color();
for(let i=0;i<48;i++){
  const a=i*Math.PI/24,x=42*Math.sin(a),z=42*Math.cos(a);
  for(let k=0;k<2;k++){
    mesh.setMatrixAt(i*2+k,matrix.makeTranslation(x+k*.3,1,z));
    mesh.setColorAt(i*2+k,col.setRGB(i/48,.4,k*.6));
  }
  ranges.push({start:i*2,end:i*2+2,sphere:new T.Sphere(new T.Vector3(x,1,z),1.6)});
}
mesh.computeBoundingSphere();
const full=mesh.instanceMatrix.array.slice(),colours=mesh.instanceColor.array.slice();
batch.add(mesh,ranges);
for(let i=0;i<96;i++){
  camera.rotation.y=i*Math.PI/48;camera.position.y=1;camera.updateMatrixWorld();
  batch.update(camera);
  const f=new T.Frustum().setFromProjectionMatrix(new T.Matrix4().multiplyMatrices(camera.projectionMatrix,camera.matrixWorldInverse));
  assert.ok(mesh.count>0&&mesh.count<96);
  for(let j=0;j<mesh.count;j++){
    const id=Math.round(mesh.instanceColor.getX(j)*48)*2+Math.round(mesh.instanceColor.getZ(j)/.6);
    assert.deepEqual(mesh.instanceMatrix.array.slice(j*16,j*16+16),full.slice(id*16,id*16+16));
    assert.deepEqual(mesh.instanceColor.array.slice(j*3,j*3+3),colours.slice(id*3,id*3+3));
  }
  for(let j=0;j<ranges.length;j++)if(f.intersectsSphere(ranges[j].sphere))
    assert.ok(mesh.instanceColor.array.subarray(0,mesh.count*3).some((v,k)=>k%3===0&&Math.round(v*48)===j));
}
console.log('PASS: rotating frustum retains every visible range, original transform and colour.');
