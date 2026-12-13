import * as T from 'three';

const up = T.Object3D.DEFAULT_UP;
const ease = T.MathUtils.smootherstep;
const vec = () => new T.Vector3();

// Targets and geometry use the same coordinate system: the envelope is
// 227 x 143 mm, centred at its origin, with the address on the +Z face.
export class MailHandoff {
  constructor() {
    for (const name of ['root','centre','readAt','right','normal','along','vertical','pole',
      'giverPad','takerPad','supportPad','giveOffset','takeOffset','toward','outgoing','incoming']) {
      this[name]=vec();
    }
    this.exchangeQ=new T.Quaternion();
    this.readQ=new T.Quaternion();
    this.matrix=new T.Matrix4();
  }

  basis(x,z,q) {
    this.vertical.crossVectors(z,x).normalize();
    return q.setFromRotationMatrix(this.matrix.makeBasis(x,this.vertical,z));
  }

  grip(pose,ch,side,point,reach,weight,out) {
    if(weight<=0)return out.copy(point);
    pose.bind(ch);
    ch.object.getWorldPosition(this.root);
    const sign=side==='r'?1:-1;
    this.pole.copy(this.root);
    this.pole.x+=sign*.39*Math.cos(ch.heading);
    this.pole.z-=sign*.39*Math.sin(ch.heading);
    this.pole.y+=.84;
    return out.copy(pose.pinchPaper(side,point,reach,this.normal,this.pole,weight));
  }

  hold(letter,ch,pose) {
    this.toward.set(-Math.sin(ch.heading),0,-Math.cos(ch.heading));
    this.right.set(-this.toward.z,0,this.toward.x);
    this.normal.copy(this.toward).multiplyScalar(-.83).addScaledVector(up,.56).normalize();
    this.basis(this.right,this.normal,letter.quaternion);
    ch.object.getWorldPosition(this.centre);
    this.centre.addScaledVector(this.toward,.255).addScaledVector(this.right,.035);
    this.centre.y+=1.245;
    this.takeOffset.set(.101,.023,-.002).applyQuaternion(letter.quaternion);
    this.takerPad.copy(this.centre).add(this.takeOffset);
    this.along.copy(this.right).negate();
    this.grip(pose,ch,'r',this.takerPad,this.along,1,this.incoming);
    letter.position.copy(this.incoming).sub(this.takeOffset);
    this.supportPad.set(-.10,-.042,-.002).applyQuaternion(letter.quaternion).add(letter.position);
    this.along.copy(this.right);
    this.grip(pose,ch,'l',this.supportPad,this.along,1,this.outgoing);
  }

  pose(letter,mid,flow,giver,taker,gp,rp,t,taking,readReach=taking?.31:.255,giverSide='r') {
    const give=ease(t,0,.95)*(1-ease(t,1.98,2.80));
    const receive=ease(t,.58,1.60);
    const handover=ease(t,1.64,1.94);
    const read=ease(t,2.04,taking?3.10:3.56);
    this.normal.crossVectors(flow,up).normalize();
    this.basis(flow,this.normal,this.exchangeQ);
    this.right.set(flow.z,0,-flow.x);
    // A reader tips the sheet towards the eyes, holding its lower
    // corners below the elbows. Keep the two hands at unequal heights.
    this.normal.copy(flow).multiplyScalar(taking?.83:.94).addScaledVector(up,taking?.56:.35).normalize();
    this.basis(this.right,this.normal,this.readQ);
    letter.quaternion.copy(this.exchangeQ).slerp(this.readQ,read);
    this.normal.set(0,0,1).applyQuaternion(letter.quaternion);

    taker.object.getWorldPosition(this.root);
    this.readAt.copy(this.root).addScaledVector(flow,taking?-readReach:-Math.min(.268,readReach)).addScaledVector(this.right,.035);
    this.readAt.y+=taking?1.07:1.104+.018*Math.sin((t-2)*2);
    this.centre.copy(mid).lerp(this.readAt,read);
    this.giveOffset.set(-.101,.015,-.002).applyQuaternion(letter.quaternion);
    this.takeOffset.set(.101,.023,-.002).applyQuaternion(letter.quaternion);
    this.giverPad.copy(mid).add(this.giveOffset);
    this.takerPad.copy(this.centre).add(this.takeOffset);
    this.toward.set(-1,0,0).applyQuaternion(letter.quaternion);
    // Before the offering arm has extended, carry the envelope in that hand.
    // A grip with zero weight must sample the resting finger as well.
    if(!give && !handover){
      gp.bind(giver);
      const tip=gp.bones['index_03_'+giverSide];
      if(tip)tip.getWorldPosition(this.outgoing);else this.outgoing.copy(this.giverPad);
    }else this.grip(gp,giver,giverSide,this.giverPad,flow,give,this.outgoing);
    this.grip(rp,taker,'r',this.takerPad,this.toward,receive,this.incoming);
    letter.position.copy(this.outgoing).sub(this.giveOffset)
      .lerp(this.incoming.sub(this.takeOffset),handover);
    if(!taking && read>.02){
      this.supportPad.set(-.10,-.042,-.002).applyQuaternion(letter.quaternion).add(letter.position);
      this.toward.set(1,0,0).applyQuaternion(letter.quaternion);
      this.grip(rp,taker,'l',this.supportPad,this.toward,read,this.outgoing);
    }
    letter.visible=true;
  }
}

// Compose from the actual approach direction. Try both sides at the shop
// wall, once per cut, without per-frame raycasts or a second scene render.
export function mailShot(l,actor,forward,side,close=false) {
  const feet=actor.ch.object.getWorldPosition(vec());
  const h=actor.def?.height||1.55;
  const look=feet.clone().addScaledVector(forward,close?.11:.32);
  look.y+=h*(close?.84:.79);
  const extra=Math.max(1,.9/l.follow.camera.aspect);
  const eye=vec(), ray=new T.Raycaster(), delta=vec();
  const options=[];
  for(const sign of [1,-1]){
    eye.copy(look).addScaledVector(forward,(close?.79:.65)*extra)
      .addScaledVector(side,sign*(close?.76:1.37)*extra);
    eye.y+=close?.16:.24;
    delta.copy(eye).sub(look);
    ray.far=delta.length()+.10;ray.set(look,delta.normalize());
    const hit=l.player.ground.firstHit(ray);
    const space=hit?Math.min(look.distanceTo(eye),Math.max(.22,hit.distance-.12)):look.distanceTo(eye);
    const candidate=look.clone().addScaledVector(delta,space);
    let penalty=0;
    const bike=l.rides?.bike?.root.position;
    if(bike && bike.distanceToSquared(look)<10){
      const bar=bike.clone();bar.y+=1;
      const sight=new T.Line3(candidate,look.clone().addScaledVector(delta,-1.2));
      const separation=sight.closestPointToPoint(bar,true,vec()).distanceTo(bar);
      penalty=.8*(1-ease(separation,.22,.77));
    }
    options.push({eye:candidate,score:space-penalty});
  }
  const best=options[1].score>options[0].score+.12?options[1]:options[0];
  l.follow.setShot(best.eye,look);
  l.follow.camera.position.copy(best.eye);l.follow.shotLook.copy(look);
  // Preserve the axis across the closer reverse angle.
  if(best===options[1])side.negate();
}

// Keep both edges of a physical prop inside a narrow portrait viewport.
const insertOffset=new T.Vector3();
export function mailInsert(follow,eye,look,width,reuse=null){
  const camera=follow.camera;
  const minDistance=width/(2*Math.tan(T.MathUtils.degToRad(camera.fov/2))*camera.aspect);
  const offset=insertOffset.copy(eye).sub(look);
  if(offset.length()<minDistance)eye.copy(look).add(offset.setLength(minDistance));
  if(reuse&&reuse===follow.shot){
    reuse.from.copy(eye);reuse.to.copy(eye);reuse.look.copy(look);reuse.t=0;
  }else follow.setShot(eye,look);
  camera.position.copy(eye);follow.shotLook.copy(look);
}
