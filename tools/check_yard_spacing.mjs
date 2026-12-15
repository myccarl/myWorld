// Run alongside check_yard_camera.mjs. Its free orbit cases are distinct
// from the automatic two-shot used in an actual bout.
import assert from 'node:assert/strict';
import {registerHooks} from 'node:module';
registerHooks({resolve(id,context,next){
  if(id==='three')return {url:new URL('../game/vendor/three/three.module.min.js',import.meta.url).href,shortCircuit:true};
  if(id.startsWith('three/addons/'))return {url:new URL('../game/vendor/'+id,import.meta.url).href,shortCircuit:true};
  return next(id,context);
}});
const T=await import('three');
const {FollowCamera}=await import('../game/js/world/camera.js');
const {YardSparring}=await import('../game/js/world/yard_sparring.js');
const V=(...a)=>new T.Vector3(...a);
const player=new T.Object3D(),opponent=new T.Object3D();
player.ground={wall:()=>false,probe:()=>({y:0,ny:1})};
player.tryMove=(x,z)=>{player.position.add(V(x,0,z));return true;};
const spar=Object.assign(Object.create(YardSparring.prototype),{
  duel:true,l:{player},partner:{object:opponent},lastPlayerPos:V(),home:V(),
  circleSign:1,direction:V(),stepClock:0,retreatUntil:0
});
for(const hz of [20,30,60,120]){
  player.position.set(0,0,1.20);opponent.position.set(0,0,0);
  for(let i=0;i<hz*5;i++){
    const step=opponent.position.clone().sub(player.position).setLength(2.5/hz);
    spar.stepPlayer(step.x,step.z,1/hz,[]);
    const distance=player.position.distanceTo(opponent.position);
    assert(distance>=.9&&step.dot(opponent.position.clone().sub(player.position))>0,'forward crossed the partner');
    spar.footwork(1/hz,player.position,distance,[]);
    assert(player.position.distanceTo(opponent.position)>=.90,'overlap after partner step');
  }
  assert(player.position.distanceTo(opponent.position)<1.1,'pressure lost contact');
}
const before=player.position.clone();
player.tryMove=()=>{player.position.copy(opponent.position);return true;};
assert.equal(spar.stepPlayer(0,0,1/60,[]),false);
assert(player.position.equals(before),'a collision correction passed through the other fighter');
for(const [width,height] of [[800,600],[390,844],[320,730]]){
  const cam=new T.PerspectiveCamera(width<height?60:42,width/height,.1,140);
  player.position.set(0,0,0);opponent.position.set(0,0,-1);
  const f=new FollowCamera(cam,player);
  f.setReal(true);f.beginBout(opponent.position);
  let prev=f.yaw;
  for(let i=0;i<=720;i++){
    const theta=i*Math.PI/180;
    opponent.position.set(-Math.sin(theta),0,-Math.cos(theta));
    f.update(1/60);cam.updateMatrixWorld();
    assert(Math.abs(prev-f.yaw)<.04,'camera jumped at the angle wrap');
    prev=f.yaw;
    const a=player.position.clone().project(cam),b=opponent.position.clone().project(cam);
    assert(b.x-a.x>.40,'silhouettes overlap or sides reversed');
    for(const pos of [player.position,opponent.position])for(const y of [0,1.82]){
      const p=pos.clone().add(V(0,y,0)).project(cam);
      assert(Math.abs(p.x)<.96&&Math.abs(p.y)<.96&&Math.abs(p.z)<1,'framing clipped a head or foot');
    }
  }
  f.impact();let closeFrames=0;
  for(let i=0;i<60;i++){f.update(1/60);if(f.yardClose)closeFrames++;}
  assert(closeFrames>=24&&closeFrames<=48,'impact duration out of range');
  f.endBout();for(let i=0;i<120;i++)f.update(1/60);
  assert(!f.bout&&!f.frameOpponent&&!f.shotLook,'follow camera did not resume');
}
console.log('PASS: yard contact, wall slide, two full orbits, impact and return');
