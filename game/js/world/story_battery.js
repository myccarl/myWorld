import * as T from 'three';
import {V,group,cyl,label,ease,iron,brass} from './story_objects.js';
import {followGrip} from './story_hands.js';
import {joinery} from './street_surfaces.js';

// Same case as hand_shots/s06.py. The side view must clear the leg even
// during a long stride. The top rail is the origin of the contact frame.
const rise=.23,rail=.028;
export function batteryCase(world,root){
  const cell=group(root),{plank,dress}=joinery(world);
  plank(cell,'oak',0x654634,.4,.203,.225,0,-.004,0);
  plank(cell,'oak',0x805a44,.41,.028,.231,0,.098,0,.004);
  for(const d of [-1,1]){
    const x=.144*d;
    plank(cell,'bronze',0x866649,.033,.242,.245,x,0,0,.004);
    dress(cyl(cell,iron,.019,.115,x,.169,rail),'iron',0x423e38);
    for(const y of [.123,.23])dress(cyl(cell,brass,.022,.015,x,y,rail),'bronze',brass);
    const sign=label(cell,'CELL  12',.215,.09,'#282821','#deb879',0,0,d*.115);
    sign.rotation.set(0,d===1?0:Math.PI,0);
  }
  dress(cyl(cell,iron,.017,.302,0,rise,rail),'iron',0x5e4936).rotation.z=Math.PI/2;
  return cell;
}

// Both the towpath stage and the uphill inserts solve from the animated
// shoulder. Leave the opposite hand free, and transfer through both hands.
export function carryCase(ik,root,cell,side,step,lower=0){
  const b=ik.bones,lead=side>=0?1:-1,arm=lead>0?'r':'l';
  const lift=Math.cos(side*Math.PI*.5);
  const position=name=>b[name].getWorldPosition(V());
  const q=root.getWorldQuaternion(new T.Quaternion());
  const axis=V(0,0,1).applyQuaternion(q);
  const roll=(bone,angle)=>{
    if(!bone)return;
    const tilt=new T.Quaternion().setFromAxisAngle(axis,angle);
    ik.orient(bone,tilt.multiply(bone.getWorldQuaternion(new T.Quaternion())));
  };
  roll(b.spine_01,side*.012);
  roll(b.spine_02,side*.032);
  roll(b.clavicle_r,-.345*Math.max(0,side));
  roll(b.clavicle_l,.345*Math.max(0,-side));
  const shoulder=position('upperarm_l').lerp(position('upperarm_r'),(side+1)*.5);
  const out=V(lead,0,0).applyQuaternion(q);out.y=0;out.normalize();
  const gap=name=>position(name+'_'+arm).sub(shoulder).dot(out);
  // Don't spread the loaded knee out into the path of the case. Keep
  // the lower leg's previous direction rather than swinging the foot out.
  const tuck=Math.min(.227,Math.max(0,(gap('calf')-gap('thigh')+.006)*2.34));
  roll(b['thigh_'+arm],-side*tuck);
  roll(b['calf_'+arm],side*tuck);
  const margin=Math.max(.038,.209+gap('calf')-rail,.204+gap('thigh')-rail);
  const hand=shoulder.clone().addScaledVector(out,margin*Math.abs(side));
  hand.addScaledVector(axis,-.02-.453*lift+.043*step);
  hand.y=shoulder.y-.607+.228*lift+.009*step*step;
  const foot=root.getWorldPosition(V());
  if(lower)hand.lerp(foot.addScaledVector(out,.31).addScaledVector(axis,-.49).setY(foot.y+.354),lower);
  cell.visible=true;
  const yaw=new T.Euler().setFromQuaternion(q,'YXZ').y;
  const turn=new T.Quaternion().setFromEuler(new T.Euler(.013*step,yaw-Math.PI*.5*side,.053*step*side,'YXZ'));
  cell.position.copy(cell.parent.worldToLocal(hand.sub(V(0,rise,rail).applyQuaternion(turn))));
  cell.quaternion.copy(cell.parent.getWorldQuaternion(new T.Quaternion()).invert()).multiply(turn);
  const bar=V(1,0,0).applyQuaternion(turn);
  for(const d of [lead,-lead]){
    const a=d>0?'r':'l',weight=ease(d*side,-.69,-.22)*(1-ease(lower,.86,1));
    if(weight<1){
      ik.solve(a,false,root.localToWorld(V(d*.24,.956,-.106)),root.localToWorld(V(d*.45,.77,.15)));
      ik.shape(a,'loose');
    }
    if(!weight)continue;
    const local=V(.055*d*lift,rise,rail);
    const palm=V(d*(.091-.81*lift),-1,.007-.26*lift).applyQuaternion(q);
    const elbow=root.localToWorld(V(d*(.25+.27*lift),.88,.42));
    const pad=ik.gripBar(a,cell.localToWorld(local.clone()),palm,bar,elbow,
      V().crossVectors(bar,palm).normalize(),weight,.017);
    if(d===lead&&weight===1)followGrip(cell,local,pad);
  }
}

// In between the authored lifts the shoulder, not the free wrist, carries
// the case. Place the oak base on the scapula and brace the near end.
// On the summit the front edge drops forward, then the weight leaves the arm.
export function shoulderCase(ik,root,cell,side,lower=0){
  const arm=side<0?'l':'r',bones=ik.bones;
  const joint=n=>bones[n+'_'+arm].getWorldPosition(V());
  const q=root.getWorldQuaternion(new T.Quaternion());
  const front=V(0,0,-1).applyQuaternion(q),out=V(side,0,0).applyQuaternion(q);
  const p=joint('upperarm').lerp(joint('clavicle'),.31);
  p.addScaledVector(out,.096).addScaledVector(front,.054);p.y+=.184;
  const foot=root.localToWorld(V(.314*side,.125,-.493));
  p.lerp(foot,lower).addScaledVector(front,.225*Math.sin(lower*Math.PI));
  cell.visible=true;
  cell.position.copy(cell.parent.worldToLocal(p));
  cell.quaternion.copy(cell.parent.getWorldQuaternion(new T.Quaternion()).invert()).multiply(q)
    .multiply(new T.Quaternion().setFromAxisAngle(V(0,1,0),side*Math.PI/2));
  const contact=cell.localToWorld(V(.204*side*(1-lower),.02+.21*lower,rail));
  const elbow=root.localToWorld(V(.402*side,1.116-.54*lower,-.164));
  ik.brace(arm,contact,V(0,1,0).lerp(front,lower).normalize(),front.clone().negate().lerp(V(0,1,0),lower).normalize(),elbow);
  ik.shape(arm,'support');
}
