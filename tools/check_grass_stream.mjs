import assert from 'node:assert/strict';
import {registerHooks} from 'node:module';

registerHooks({resolve(id,ctx,next){
  if(id==='three')return {url:new URL('../game/vendor/three/three.module.min.js',import.meta.url).href,shortCircuit:true};
  return next(id,ctx);
}});
const T=await import('three');
const {Grass}=await import('../game/js/world/grass.js');
const ground=new T.Mesh(new T.PlaneGeometry(60,66,3,4),new T.MeshBasicMaterial({name:'grass_ground'}));
ground.rotation.x=-Math.PI/2;ground.updateMatrixWorld();
const world={qualityName:'medium',scene:new T.Scene()},grass=new Grass({world,walkables:[ground],isGrass:()=>true});
const camera=new T.PerspectiveCamera(50,2,.1,100);
const stored=grass.batches.map(({mesh,ranks})=>[mesh.instanceMatrix,mesh.instanceColor,ranks].map(attr=>attr.array.slice()));
let tested=0;
for(let frame=0;frame<48;frame++){
  camera.position.set(Math.sin(frame*.24)*21,2,Math.cos(frame*.38)*15);
  camera.lookAt(5,0,1);grass.update(1/60,camera);
  // Leave updates pending for two camera changes, like an unrendered batch.
  if(frame%3!==2)continue;
  for(const [j,{mesh,ranks,detail}] of grass.batches.entries()){
    const target=stored[j],attrs=[mesh.instanceMatrix,mesh.instanceColor,ranks];
    for(const [k,attr] of attrs.entries()){
      for(const {start,count} of attr.updateRanges)target[k].set(attr.array.subarray(start,start+count),start);
      attr.clearUpdateRanges();
    }
    let n=0;
    for(const cell of grass.cells)for(let i=0;i<cell.size;i++){
      const m=i*16,x=cell.matrices[m+12],y=cell.matrices[m+13],z=cell.matrices[m+14];
      const rank=(i+.5)/cell.size,cutoff=grass.range*(detail?.34+.36*rank:.57+.43*rank)+1.5;
      if((x-camera.position.x)**2+(z-camera.position.z)**2>cutoff**2||!grass.view.visible(x,y+.25,z,.65))continue;
      assert.deepEqual(target[0].subarray(n*16,n*16+16),cell.matrices.subarray(m,m+16));
      assert.deepEqual(target[1].subarray(n*3,n*3+3),cell.colors.subarray(i*3,i*3+3));
      assert.equal(target[2][n],Math.fround(rank));n++;
    }
    assert.equal(mesh.count,n);tested+=n;
  }
}
console.log('PASS',tested,'grass instances matched complete uploads across skipped draws');
