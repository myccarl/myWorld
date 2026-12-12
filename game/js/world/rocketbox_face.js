import * as T from 'three';

const V=()=>new T.Vector3();

// The Rocketbox heads carry individually weighted eyelid, lip and brow joints.
// Derive the axes from each face so the offsets follow its actual bind pose.
export function bindRocketboxFace(stage){
  const bones={};
  stage.traverse(o=>{if(o.isBone)bones[o.name.toLowerCase().replace(/[^a-z0-9]/g,'')]=o;});
  const head=bones.head,prefix=bones.bip02mjaw?'bip02':'bip01',j=name=>bones[prefix+name];
  const required=['mjaw','mupperlip','mmiddleeyebrow',...['l','r'].flatMap(s=>['eye','eyeblinktop','eyeblinkbottom','innereyebrow','outereyebrow','mouthcorner'].map(n=>s+n))];
  if(!head||required.some(n=>!j(n)))return null;
  const side=V().subVectors(j('leye').position,j('reye').position).normalize();
  // The nose projects at a different angle from the eyes. The centre of
  // each lid opening relative to the eyeball gives its actual neutral aim.
  const front=V();
  for(const prefix of ['l','r']){
    front.add(j(prefix+'eyeblinktop').position).add(j(prefix+'eyeblinkbottom').position)
      .addScaledVector(j(prefix+'eye').position,-2);
  }
  front.addScaledVector(side,-front.dot(side)).normalize();
  const up=V().crossVectors(front,side);
  const handed=up.dot(V().subVectors(j('mmiddleeyebrow').position,j('mupperlip').position))<0?-1:1;
  up.multiplyScalar(handed);
  const lips=['l','r'].map(left=>({
    eye:j(left+'eye'),brow:j(left+'innereyebrow'),outer:j(left+'outereyebrow'),
    lip:j(left+'mouthcorner'),cheek:j(left+'cheek'),upper:j(left+'eyeblinktop'),lower:j(left+'eyeblinkbottom')
  }));
  for(const l of lips)l.gap=V().subVectors(l.lower.position,l.upper.position);
  const topLip=j('mupperlip');
  const changed=[head,j('mjaw'),topLip,...lips.flatMap(l=>[l.eye,l.brow,l.outer,l.lip,l.cheek,l.upper,l.lower])].filter(Boolean);
  return {head,jaw:j('mjaw'),topLip,lips,side,up,front,handed,
    saved:changed.map(b=>({b,p:V(),q:new T.Quaternion()})),yaw:0,pitch:0,eyeYaw:0,eyePitch:0,
    tension:0,smile:0,worry:0,voice:0,round:0,blinkAt:0,blinking:-1,hasPose:false,position:V(),
    attention:null,turnAt:0,headYaw:0,headPitch:0};
}
