import assert from 'node:assert/strict';
import {registerHooks} from 'node:module';

const three=new URL('../game/vendor/three/three.module.min.js',import.meta.url).href;
registerHooks({resolve(s,ctx,next){return s==='three'?{url:three,shortCircuit:true}:next(s,ctx);}});
const T=await import('three');
const {FollowCamera}=await import('../game/js/world/camera.js');
for(const [width,height] of [[320,730],[390,844],[844,390]]){
  const camera=new T.PerspectiveCamera(width<height?60:42,width/height,.1,140);
  const player=new T.Object3D(),follow=new FollowCamera(camera,player);
  follow.setReal(true);follow.baseDist=3.35;follow.pitch=.15;
  let checked=0;
  for(const gap of [1,1.6,2.2,2.8,3.3]){
    follow.frameOpponent=new T.Vector3(0,0,-gap);
    for(const yaw of [-2,-1.3,-.92,0,.92,1.3,2]){
      follow.yaw=yaw;
      for(let i=0;i<180;i++)follow.update(1/60);
      camera.updateMatrixWorld();
      assert.equal(follow.yaw,yaw,'manual orbit must be retained');
      for(const root of [player.position,follow.frameOpponent]){
        for(const [x,y] of [[-.32,1.3],[.32,1.3],[0,1.65],[0,.10]]){
          const p=root.clone().add(new T.Vector3(x,y,0)).project(camera);
          assert.ok(Math.abs(p.x)<.96&&Math.abs(p.y)<.97&&Math.abs(p.z)<1,'fighter clipped');
          checked++;
        }
      }
    }
  }
  follow.setOccluders([new T.Object3D()],{firstHit:()=>({distance:2.3})});
  for(let i=0;i<100;i++)follow.update(1/60);
  assert.ok(follow.dist<2.01,'a wall takes priority over fitting the fighters');
  console.log(`${width}×${height}: ${checked} framing samples and wall constraint passed`);
}
