import * as T from 'three';
import {ContactPose} from './leisure_pose.js';

// Metres in the fallen fighter's facing frame. From the seated landing he
// turns onto one palm, gathers a knee under him and then loads the front foot.
const keys=[
  // time, hips (right/up/forward), torso axis, L/R ankles, L/R wrists
  [0, [0,.80,0],[0,1,-.04],[-.18,.10,.17],[.16,.10,-.12],[-.20,1.38,.23],[.20,1.36,.23]],
  [.21,[.05,.65,-.05],[.12,.89,-.44],[-.20,.15,.27],[.22,.12,-.12],[-.35,1.20,.30],[.38,1.03,-.03]],
  [.44,[.10,.29,-.09],[.25,.50,-.83],[-.20,.14,.51],[.25,.20,.25],[-.36,.73,.19],[.41,.19,-.44]],
  [.63,[.08,.165,-.07],[.30,.19,-.94],[-.20,.10,.62],[.28,.12,.39],[-.28,.44,-.14],[.40,.085,-.47]],
  [.91,[.08,.18,-.07],[.34,.26,-.88],[-.20,.10,.62],[.28,.105,.39],[-.26,.43,-.11],[.40,.085,-.47]],
  [1.24,[.09,.24,-.04],[.35,.68,-.53],[-.23,.10,.45],[.28,.10,.16],[-.24,.54,.22],[.40,.085,-.47]],
  [1.57,[.08,.31,-.07],[.30,.59,.58],[-.22,.11,.32],[.21,.11,-.37],[-.20,.42,.39],[.40,.095,.27]],
  [1.84,[.045,.34,-.055],[.26,.48,.69],[-.22,.10,.32],[.20,.10,-.40],[-.20,.47,.37],[.40,.095,.27]],
  [2.10,[.015,.48,.015],[.18,.73,.56],[-.22,.10,.32],[.19,.115,-.37],[-.20,.72,.38],[.34,.38,.28]],
  [2.39,[0,.70,.03],[.06,.96,.28],[-.19,.10,.24],[.17,.14,-.21],[-.20,1.08,.35],[.21,.99,.30]],
  [2.68,[0,.80,0],[0,1,0],[-.16,.10,.13],[.16,.10,-.13],[-.19,1.38,.21],[.19,1.38,.21]]
];
export const recoveryTime=keys.at(-1)[0];
// Match velocity through passing poses. A planted hand, a planted foot or a
// reversal has zero slope, so it stays put without easing to rest at every key.
const slopes=keys.map((k,i)=>k.slice(1).map((joint,j)=>joint.map((value,c)=>{
  if(i===0||i===keys.length-1)return 0;
  const prev=keys[i-1],next=keys[i+1],a=k[0]-prev[0],b=next[0]-k[0];
  const left=(value-prev[j+1][c])/a,right=(next[j+1][c]-value)/b;
  if(left*right<=0)return 0;
  return 3*(a+b)/((2*b+a)/left+(b+2*a)/right);
})));

export class YardRecovery {
  constructor(){
    this.pose=new ContactPose({chainOnly:true});this.rest=new T.Vector3();this.hip=null;
    this.joints=Array.from({length:6},()=>new T.Vector3());
    this.target=new T.Vector3();this.pole=new T.Vector3();this.start=new T.Vector3();
    this.from=Array.from({length:4},()=>new T.Vector3());
    this.handRotation=[new T.Quaternion(),new T.Quaternion()];
    this.floorSamples=Array.from({length:6},()=>({x:Infinity,z:0,base:0,y:0}));
  }
  capture(ch,pos,boxer){
    this.pose.bind(ch);
    const b=this.pose.bones,limbs=[b.foot_l,b.foot_r,b.hand_l,b.hand_r];
    for(let i=0;i<4;i++)if(limbs[i])limbs[i].getWorldPosition(this.from[i]).sub(pos);
    for(let i=0;i<2;i++)this.handRotation[i].copy(boxer.gloves[i].quaternion);
    for(const sample of this.floorSamples)sample.x=Infinity;
  }
  groundY(index,pt,base,ground){
    // The yard floor is rigid. Reuse a planted contact's exact query; a
    // sliding foot, a push, or a new fall invalidates it immediately.
    const sample=this.floorSamples[index];
    if(sample.x!==pt.x||sample.z!==pt.z||sample.base!==base){
      sample.x=pt.x;sample.z=pt.z;sample.base=base;
      sample.y=ground.probe(pt.x,pt.z,base+.55,1.05)?.y??base;
    }
    return sample.y;
  }
  reset(){
    if(this.hip){this.hip.position.copy(this.rest);this.hip=null;}
    this.pose.reset();
  }
  frame(ch,ground,yaw,time,boxer,pos){
    this.pose.bind(ch);
    const {pelvis,spine_01,neck_01}=this.pose.bones;
    if(!pelvis){ch.play(time<1.9?'sit':'crouch');ch.update(0);return;}
    const cs=Math.cos(yaw),sn=Math.sin(yaw);
    let i=1;while(i<keys.length-1 && time>keys[i][0])i++;
    const a=keys[i-1],b=keys[i],span=b[0]-a[0],t=T.MathUtils.clamp((time-a[0])/span,0,1);
    const mix=t*t*(3-2*t),out=t*(1-t)*(1-t)*span,into=t*t*(t-1)*span;
    const blend=T.MathUtils.smoothstep(time,0,.14);
    for(let j=0;j<6;j++){
      const pt=this.joints[j].fromArray(a[j+1]).lerp(this.target.fromArray(b[j+1]),mix);
      pt.addScaledVector(this.target.fromArray(slopes[i-1][j]),out);
      pt.addScaledVector(this.target.fromArray(slopes[i][j]),into);
      const right=pt.x,fwd=pt.z;
      pt.x=right*cs-fwd*sn;pt.z=-right*sn-fwd*cs;
      if(j===1)continue;
      pt.x+=pos.x;pt.z+=pos.z;
      pt.y+=j>=2&&pt.y<.18?this.groundY(j-2,pt,pos.y,ground):pos.y;
      if(j>=2&&blend<1)pt.lerp(this.target.copy(this.from[j-2]).add(pos),1-blend);
    }
    const [hip,axis]=this.joints;
    this.hip=pelvis;this.rest.copy(pelvis.position);
    pelvis.getWorldPosition(this.start).lerp(hip,blend);pelvis.parent.worldToLocal(this.start);
    pelvis.position.copy(this.start);pelvis.updateWorldMatrix(false,false);
    // Keep the hips seated as the upper body rolls, independently of the legs.
    spine_01.getWorldPosition(this.target).add(axis);
    neck_01.getWorldPosition(this.start).lerp(this.target,blend);
    this.pose.turn(spine_01,neck_01,this.start);
    for(let k=0;k<2;k++){
      const side=k?'r':'l',sign=k?1:-1;
      this.pole.copy(hip);this.pole.x+=sign*.29*cs-.63*sn;this.pole.z-=sign*.29*sn+.63*cs;
      this.pole.y+=.23;
      this.pose.solve(side,true,this.joints[2+k],this.pole);
      this.pole.copy(hip);this.pole.x+=sign*.56*cs+.16*sn;this.pole.z+=-sign*.56*sn+.16*cs;
      this.pole.y+=.26;
      this.pose.solve(side,false,this.joints[4+k],this.pole);
      const glove=boxer.gloves[k],hand=this.pose.bones['hand_'+side];
      hand.getWorldPosition(glove.position);glove.position.y-=.012;
      if(glove.position.y<pos.y+.18){
        glove.position.y=Math.max(glove.position.y,this.groundY(4+k,glove.position,pos.y,ground)+.108);
      }
      glove.rotation.set(-.9,yaw,sign*.18,'YXZ');glove.visible=true;
      if(blend<1)glove.quaternion.slerp(this.handRotation[k],1-blend);
    }
  }
}
