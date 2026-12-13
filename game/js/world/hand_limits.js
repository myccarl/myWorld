// Rocketbox hands use local +X along the phalanx on both sides. Positive
// rotation about Z is flexion. The thumb metacarpal is already opposed.
import * as T from 'three';
const axis=new T.Vector3(),euler=new T.Euler(0,0,0,'ZYX'),target=new T.Quaternion();
const clamp=T.MathUtils.clamp;
function setLocal(bone,curl,spread,roll,weight){
  euler.set(roll,-spread,curl,'ZYX');
  bone.quaternion.slerp(target.setFromEuler(euler),weight);
}

// A small range of abduction belongs at the knuckle, not at each hinge.
// Preserve the natural axial skew of the index and little fingers.
export function limitDigits(ik,side){
  for(const {joints,thumb} of ik.gripDigits[side]){
    for(let i=0;i<3;i++){
      const bone=joints[i],q=bone.quaternion;
      axis.set(1,0,0).applyQuaternion(q);
      const f=Math.atan2(axis.y,axis.x),s=Math.asin(clamp(axis.z,-1,1));
      const base=thumb&&!i;
      const spread=base?.94:i?.071:.235;
      const flex=clamp(f,base?-.21:i===0?.104:i===1?.147:.06,base?1.13:i===1?1.68:1.415);
      const lateral=clamp(s,-spread,spread);
      euler.setFromQuaternion(q,'ZYX');
      const roll=base?clamp(euler.x,-2.015,2.015):clamp(euler.x,i?-.12:-.51,i?.12:.51);
      if(Math.abs(f-flex)+Math.abs(s-lateral)+Math.abs(roll-euler.x)<1e-5)continue;
      ik.remember(bone);setLocal(bone,flex,lateral,roll,1);
    }
  }
}

const poses={
  loose:[[.18,.27,.15],[.28,.33,.2],[.34,.4,.24],[.43,.47,.29],[.28,.23,.18]],
  handle:[[.52,1.08,.61],[.64,1.19,.7],[.67,1.24,.76],[.77,1.22,.81],[.47,.66,.42]],
  pinch:[[.24,1.34,.56],[.46,.81,.41],[.57,.96,.46],[.69,1.02,.52],[.441,.39,.33]],
  support:[[.135,.19,.09],[.144,.2,.11],[.201,.24,.14],[.26,.32,.151],[.14,.29,.125]],
  point:[[.11,.156,.074],[.751,1.08,.43],[.823,1.24,.675],[.84,1.192,.718],[.41,.63,.3]]
};
const names=['index','middle','ring','pinky','thumb'];
export function shapeDigits(ik,side,kind,amount=1){
  const sign=side==='r'?1:-1;
  for(let f=0;f<names.length;f++){
    const chain=ik.digits[side][names[f]],angles=poses[kind][f];
    for(let i=0;i<3;i++){
      const bone=chain[i];if(!bone)continue;
      const thumb=f===4;
      ik.remember(bone);
      setLocal(bone,angles[i],i?0:sign*(thumb?(kind==='pinch'?.083:.245):.043-.038*f),
        i?0:sign*(thumb?-1.446:f*.081),clamp(amount,0,1));
    }
  }
  ik.bones['hand_'+side]?.updateWorldMatrix(true,true);
}
