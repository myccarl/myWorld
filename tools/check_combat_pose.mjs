import assert from 'node:assert/strict';
import {registerHooks} from 'node:module';

const three=new URL('../game/vendor/three/three.module.min.js',import.meta.url).href;
registerHooks({resolve(id,context,next){
  return id==='three'?{url:three,shortCircuit:true}:next(id,context);
}});
const T=await import('three');
const {ContactPose}=await import('../game/js/world/leisure_pose.js');

function rig(chainOnly,extraJoint){
  const root=new T.Group();root.scale.set(1.115,1,1.075);root.rotation.y=.47;
  const upper=new T.Bone(),lower=new T.Bone(),end=new T.Bone();
  root.add(upper);upper.position.set(.17,1.43,.02);
  upper.rotation.set(.24,-.31,.10);
  const parent=extraJoint?new T.Bone():upper;
  if(extraJoint){upper.add(parent);parent.rotation.z=.13;}
  parent.add(lower);lower.position.set(.27,-.12,.04);
  lower.add(end);end.position.set(.24,-.14,.07);
  return {root,upper,lower,end,pose:new ContactPose({chainOnly})};
}

for(const extraJoint of [false,true]){
  const slow=rig(false,extraJoint),fast=rig(true,extraJoint);
  const pole=new T.Vector3(.71,.97,.09);
  for(let frame=0;frame<120;frame++){
    const target=new T.Vector3(.33+.13*Math.sin(frame*.17),1.14+.21*Math.cos(frame*.11),.26);
    for(const r of [slow,fast]){
      r.pose.reset();r.root.rotation.y=.41+frame*.002;
      r.pose.solveChain(r.upper,r.lower,r.end,target,pole);
    }
    for(const key of ['upper','lower','end']){
      const expected=slow[key].getWorldPosition(new T.Vector3());
      const actual=fast[key].getWorldPosition(new T.Vector3());
      assert.ok(actual.distanceTo(expected)<1e-8,'IK world position changed: '+key);
      const q=slow[key].quaternion.toArray(),other=fast[key].quaternion.toArray();
      assert.ok(q.every((value,i)=>Math.abs(value-other[i])<1e-8),'IK local rotation changed: '+key);
    }
  }
}
console.log('PASS: combat chain updates match full traversal on scaled direct and nested limbs.');
