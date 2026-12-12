import * as T from 'three';

const v = () => new T.Vector3();
const origin=v(), joint=v(), tip=v(), goal=v(), bend=v(), axis=v(), elbow=v(), a=v(), b=v();
const delta=new T.Quaternion(), rotation=new T.Quaternion(), parentRotation=new T.Quaternion();
const matrixPosition=v(),matrixScale=v();
const digitStart=v(),digitDir=v(),digitTarget=v(),digitOffset=v();
const digitWorldQ=new T.Quaternion(),digitSwing=new T.Quaternion();
const fingers=['index','middle','ring','pinky','thumb'];
const V=(x,y,z)=>new T.Vector3(x,y,z);
// Scratch is local to each synchronous solver. Never return one of these
// vectors as the contact point of a second hand or the next actor.
const basisX=v(),basisY=v(),basisZ=v(),basis=new T.Matrix4(),localQ=new T.Quaternion();
const wristAt=v(),knuckleAt=v(),palmTarget=v(),forearmAt=v(),normalAxis=v();
const inverseHand=new T.Quaternion(),twistQ=new T.Quaternion(),swingQ=new T.Quaternion();
const pinchQ=new T.Quaternion(),thumbwardAxis=v(),spanAt=v(),baseAt=v(),contactAt=v();
const padAt=v(),targetAt=v(),guideAt=v(),distalAt=v(),indexAt=v();
function palmFrame(along,thumbward,out=new T.Quaternion()) {
  basisX.copy(along).normalize();
  basisY.copy(thumbward).cross(basisX).normalize();
  return out.setFromRotationMatrix(basis.makeBasis(basisX,basisY,basisZ.crossVectors(basisX,basisY)));
}

// In prop-local metres. The indexed knuckle sits behind the handle, beside
// the bottle, or a phalanx away from the cigarette. +Z faces the drinker.
const grips={
  water: {knuckle:V(.047,.031,-.008), frame:palmFrame(V(0,.08,-1),V(0,1,0))},
  coffee:{knuckle:V(.083,.037,.031), frame:palmFrame(V(-.26,.05,-1),V(0,1,0))},
  smoke: {knuckle:V(.048,-.012,-.006), frame:palmFrame(V(-.70,.72,-.06),V(0,1,0))}
};
// Points along each digit, from the middle joint to the fingertip.
const cupFingers={
  index:[[.081,.031,-.009],[.101,.031,-.017],[.114,.032,-.005]],
  middle:[[.080,.010,-.010],[.100,.009,-.019],[.112,.010,-.006]],
  ring:[[.087,-.025,-.004],[.101,-.022,-.009],[.110,-.013,.003]],
  pinky:[[.098,-.040,.004],[.109,-.031,.002],[.114,-.024,.012]],
  thumb:[[.100,.064,.050],[.086,.066,.022],[.078,.061,.005]]
};
const smokeFingers={
  ring:[[.043,-.032,.012],[.047,-.027,.033],[.062,-.020,.037]],
  pinky:[[.062,-.043,.011],[.067,-.035,.027],[.078,-.031,.029]],
  thumb:[[.083,.013,.034],[.065,-.008,.039],[.052,-.016,.034]]
};

// Keep the original character clips as the base. Solve the contact points after the mixer.
export class ContactPose {
  constructor({chainOnly=false}={}) { this.saved=new Map();this.restCache=new WeakMap();this.chainOnly=chainOnly; }
  remember(bone){
    if(this.saved.has(bone))return;
    let q=this.restCache.get(bone);
    if(!q){q=new T.Quaternion();this.restCache.set(bone,q);}
    this.saved.set(bone,q.copy(bone.quaternion));
  }
  reset() {
    for(const [bone,q] of this.saved) bone.quaternion.copy(q);
    this.saved.clear();
  }
  bind(ch) {
    if(this.ch===ch) return;
    this.reset();this.ch=ch;this.bones={};
    ch.object.traverse(o=>{if(o.isBone)this.bones[o.name.toLowerCase()]=o;});
    this.digits={l:{},r:{}};this.pads={l:v(),r:v()};
    this.handFrames={};this.tipAxes={};this.gripDigits={l:[],r:[]};
    if(this.chainOnly)return; // Boxing solves limbs; it never binds a handheld prop.
    for(const side of ['l','r']){
      const [hand,index,middle,pinky]=['hand','index_01','middle_01','pinky_01'].map(n=>this.bones[n+'_'+side]);
      if(!hand||!index||!middle||!pinky)continue;
      const local=bone=>hand.worldToLocal(bone.getWorldPosition(v()));
      this.handFrames[side]=palmFrame(local(middle),local(index).sub(local(pinky))).invert();
      for(const name of fingers){
        const joints=[1,2,3].map(i=>this.bones[name+'_0'+i+'_'+side]);
        this.digits[side][name]=joints;
        const end=joints[2];
        if(end)this.tipAxes[end.name]=end.position.clone().normalize().applyQuaternion(end.quaternion.clone().invert());
        if(joints.every(Boolean))this.gripDigits[side].push({joints,thumb:name==='thumb'});
      }
    }
  }
  orient(bone,worldQ,weight=1) {
    this.remember(bone);
    const local=bone.parent.getWorldQuaternion(localQ).invert().multiply(worldQ);
    bone.quaternion.slerp(local,weight);bone.updateWorldMatrix(false,true);
  }
  turn(bone,child,point) {
    if(this.chainOnly){
      child.updateWorldMatrix(true,false);
      this.turnCurrent(bone,child,point);return;
    }
    this.remember(bone);
    bone.getWorldPosition(a);child.getWorldPosition(b);
    b.sub(a).normalize();a.copy(point).sub(bone.getWorldPosition(tip)).normalize();
    delta.setFromUnitVectors(b,a);
    bone.getWorldQuaternion(rotation);
    bone.parent.getWorldQuaternion(parentRotation).invert();
    bone.quaternion.copy(parentRotation.multiply(delta).multiply(rotation));
    bone.updateWorldMatrix(false,true);
  }
  // The chain's matrices are current on entry. Decompose with scale, since
  // the dockhand's wider build is a non-uniform ancestor transform.
  turnCurrent(bone,child,point){
    this.remember(bone);
    tip.setFromMatrixPosition(bone.matrixWorld);
    b.setFromMatrixPosition(child.matrixWorld).sub(tip).normalize();
    a.copy(point).sub(tip).normalize();delta.setFromUnitVectors(b,a);
    bone.matrixWorld.decompose(matrixPosition,rotation,matrixScale);
    bone.parent.matrixWorld.decompose(matrixPosition,parentRotation,matrixScale);
    bone.quaternion.copy(parentRotation.invert().multiply(delta).multiply(rotation));
    bone.updateWorldMatrix(false,false);
  }
  solve(side,leg,target,pole) {
    const upper=this.bones[(leg?'thigh_':'upperarm_')+side];
    const lower=this.bones[(leg?'calf_':'lowerarm_')+side];
    const end=this.bones[(leg?'foot_':'hand_')+side];
    if(!upper||!lower||!end)return;
    this.solveChain(upper,lower,end,target,pole);
  }
  solveChain(upper,lower,end,target,pole) {
    const direct=this.chainOnly && lower.parent===upper && end.parent===lower;
    if(direct){
      end.updateWorldMatrix(true,false);
      origin.setFromMatrixPosition(upper.matrixWorld);joint.setFromMatrixPosition(lower.matrixWorld);tip.setFromMatrixPosition(end.matrixWorld);
    }else{
      upper.getWorldPosition(origin);lower.getWorldPosition(joint);end.getWorldPosition(tip);
    }
    const l1=origin.distanceTo(joint), l2=joint.distanceTo(tip);
    if(l1<.01||l2<.01)return;
    axis.copy(target).sub(origin);const length=T.MathUtils.clamp(axis.length(),Math.abs(l1-l2)+.001,l1+l2-.001);axis.normalize();
    goal.copy(origin).addScaledVector(axis,length);
    bend.copy(pole).sub(origin);bend.addScaledVector(axis,-bend.dot(axis)).normalize();
    const along=(l1*l1-l2*l2+length*length)/(2*length);
    elbow.copy(origin).addScaledVector(axis,along).addScaledVector(bend,Math.sqrt(Math.max(0,l1*l1-along*along)));
    if(direct){
      this.turnCurrent(upper,lower,elbow);
      lower.updateWorldMatrix(false,false);end.updateWorldMatrix(false,false);
      this.turnCurrent(lower,end,goal);
    }else{this.turn(upper,lower,elbow);this.turn(lower,end,goal);}
  }

  placePalm(side,knuckle,position,handQ,pole,weight) {
    const hand=this.bones['hand_'+side];
    const wrist=hand.getWorldPosition(wristAt);
    const offset=knuckle.getWorldPosition(knuckleAt).sub(wrist)
      .applyQuaternion(hand.getWorldQuaternion(inverseHand).invert()).applyQuaternion(handQ);
    this.solve(side,false,wrist.lerp(palmTarget.copy(position).sub(offset),weight),pole);
    // Pronation happens along the forearm. Distribute the axial twist there
    // before orienting the wrist; rotation about this axis preserves the IK reach.
    const forearm=this.bones['lowerarm_'+side];
    const shaft=hand.getWorldPosition(wristAt).sub(forearm.getWorldPosition(forearmAt)).normalize();
    const difference=swingQ.copy(handQ).multiply(hand.getWorldQuaternion(inverseHand).invert());
    const axial=shaft.dot(normalAxis.set(difference.x,difference.y,difference.z));
    const angle=2*Math.atan2(axial,difference.w);
    const twist=twistQ.setFromAxisAngle(shaft,.65*weight*Math.atan2(Math.sin(angle),Math.cos(angle)));
    this.orient(forearm,forearm.getWorldQuaternion(swingQ).premultiply(twist));
    this.orient(hand,handQ,weight);
  }

  hold(kind,prop,centre,propQ,pole,weight) {
    const hand=this.bones.hand_r,index=this.bones.index_01_r;
    if(!this.handFrames.r){
      prop.position.copy(centre);prop.quaternion.copy(propQ);return;
    }
    const grip=grips[kind];
    const relative=grip.frame.clone().multiply(this.handFrames.r);
    const handQ=propQ.clone().multiply(relative);
    this.placePalm('r',index,grip.knuckle.clone().applyQuaternion(propQ).add(centre),handQ,pole,weight);
    // Follow the actual articulated hand, including any reach limit of the arm.
    prop.quaternion.copy(hand.getWorldQuaternion(new T.Quaternion())).multiply(relative.invert());
    prop.position.copy(index.getWorldPosition(v())).sub(grip.knuckle.clone().applyQuaternion(prop.quaternion));
    prop.updateWorldMatrix(true,false);
    for(const finger of fingers)this.graspDigit(finger,kind,prop,weight);
  }

  graspDigit(finger,kind,prop,weight) {
    const joints=[1,2,3].map(i=>this.bones[finger+'_0'+i+'_r']);
    if(joints.some(j=>!j))return;
    if(kind==='smoke'&&(finger==='index'||finger==='middle')){
      // The pads straddle the paper. Solve both links together so a shorter
      // hand cannot overshoot its intermediate target and lose the pinch.
      const height=finger==='index'?.009:-.009;
      const pad=prop.localToWorld(V(.009,height,-.007));
      const knuckle=joints[2].getWorldPosition(v()).lerp(pad,weight);
      const guide=prop.localToWorld(V(.032,height-.004,-.040));
      this.solveChain(...joints,knuckle,guide);
      const end=joints[2],q=end.getWorldQuaternion(new T.Quaternion());
      const localDir=this.tipAxes[end.name].clone().applyQuaternion(q);
      const distal=prop.localToWorld(V(-.012,height,-.005)).sub(end.getWorldPosition(v())).normalize();
      this.orient(end,q.premultiply(new T.Quaternion().setFromUnitVectors(localDir,distal)),weight);
      return;
    }
    const targets=kind==='coffee'?cupFingers[finger]:kind==='smoke'?smokeFingers[finger]:
      finger==='thumb'?[[.049,.058,.047],[.023,.050,.046],[-.002,.047,.046]]:null;
    for(let i=0;i<3;i++){
      const bone=joints[i], q=bone.getWorldQuaternion(new T.Quaternion());
      const start=bone.getWorldPosition(v());
      const current=i<2?joints[i+1].getWorldPosition(v()).sub(start):this.tipAxes[bone.name].clone().applyQuaternion(q).multiplyScalar(.017);
      let end;
      if(targets)end=prop.localToWorld(v().fromArray(targets[i]));
      else{
        // Lay each phalanx tangentially around the outside of the flask.
        const point=prop.worldToLocal(start.clone()),radius=.049;
        const theta=Math.atan2(point.z,point.x)-2*Math.asin(Math.min(.85,current.length()/(2*radius)));
        end=prop.localToWorld(V(radius*Math.cos(theta),point.y-.001,radius*Math.sin(theta)));
      }
      const swing=new T.Quaternion().setFromUnitVectors(current.normalize(),end.sub(start).normalize());
      this.orient(bone,q.premultiply(swing),weight);
    }
  }

  pinchLetter(side,point,forward,pole,weight) {
    const finger=this.bones['index_03_'+side], frame=this.handFrames[side];
    if(!finger||!frame){this.solve(side,false,point,pole);return point;}
    const q=palmFrame(forward,T.Object3D.DEFAULT_UP).multiply(frame);
    this.placePalm(side,finger,point,q,pole,weight);
    const tip=finger.getWorldPosition(v());
    const thumb=[1,2,3].map(i=>this.bones['thumb_0'+i+'_'+side]);
    if(thumb.every(Boolean)){
      const pad=tip.clone().addScaledVector(forward,-.012);pad.y+=.012;
      const goal=thumb[2].getWorldPosition(v()).lerp(pad,weight);
      const guide=pad.clone().addScaledVector(forward,-.033);guide.y+=.055;
      this.solveChain(...thumb,goal,guide);
    }
    return tip;
  }

  pinchPaper(side,point,inward,normal,pole,weight) {
    const {index,thumb}=this.digits[side],frame=this.handFrames[side];
    if(!frame||!thumb.every(Boolean)||!index.every(Boolean))
      return this.pinchLetter(side,point,inward,pole,weight);
    // A pinch sits between the two knuckles. Bringing a straight index to
    // the page first would leave a shorter thumb several centimetres away.
    const hand=this.bones['hand_'+side];
    const thumbward=thumbwardAxis.copy(normal).addScaledVector(T.Object3D.DEFAULT_UP,.5).normalize();
    const q=palmFrame(inward,thumbward,pinchQ).multiply(frame);
    const span=thumb[0].getWorldPosition(spanAt).sub(index[0].getWorldPosition(indexAt))
      .applyQuaternion(hand.getWorldQuaternion(inverseHand).invert()).applyQuaternion(q);
    const base=baseAt.copy(point).addScaledVector(span,-.47).addScaledVector(inward,-.034);
    this.placePalm(side,index[0],base,q,pole,weight);
    // Hold both pads against opposite faces, following the hand if the
    // arm has reached its limit. The fingertips extend along the page.
    const contact=index[0].getWorldPosition(contactAt).addScaledVector(span,.47).addScaledVector(inward,.034);
    for(let sign=-1;sign<=1;sign+=2){
      const chain=sign<0?index:thumb;
      const pad=padAt.copy(contact).addScaledVector(normal,sign*.006).addScaledVector(inward,-.006);
      const target=chain[2].getWorldPosition(targetAt).lerp(pad,weight);
      const guide=guideAt.copy(pad).addScaledVector(normal,sign*.035).addScaledVector(inward,-.02);
      this.solveChain(chain[0],chain[1],chain[2],target,guide);
      const end=chain[2],current=end.getWorldQuaternion(digitWorldQ);
      const distal=distalAt.copy(this.tipAxes[end.name]).applyQuaternion(current);
      this.orient(end,current.premultiply(digitSwing.setFromUnitVectors(distal,inward)),weight);
    }
    return index[2].getWorldPosition(this.pads[side]).add(thumb[2].getWorldPosition(indexAt)).multiplyScalar(.5)
      .addScaledVector(inward,.006);
  }

  // The wrist is behind the palm. Pin the contact patch under the
  // middle knuckle instead, in the moving object's local frame.
  brace(side,point,along,normal,pole,weight=1){
    const frame=this.handFrames[side],joint=this.bones['middle_01_'+side];
    if(!frame||!joint){this.solve(side,false,point,pole);return;}
    const direction=along.clone().projectOnPlane(normal).normalize();
    if(direction.lengthSq()<.5)return;
    const thumbward=normal.clone().cross(direction).multiplyScalar(side==='r'?1:-1);
    const q=palmFrame(direction,thumbward).multiply(frame);
    const pad=point.clone().addScaledVector(normal,.017);
    this.placePalm(side,joint,pad,q,pole,weight);
    return joint.getWorldPosition(v()).addScaledVector(normal,-.017);
  }
  gripFixture(side,prop,local,pole){
    const q=prop.getWorldQuaternion(new T.Quaternion());
    const centre=prop.localToWorld(local.clone());
    const forward=V(0,0,-1).applyQuaternion(q),right=V(1,0,0).applyQuaternion(q),up=V(0,1,0).applyQuaternion(q);
    this.gripBar(side,centre,forward,right,pole,up);
    const joint=this.bones['middle_01_'+side];
    if(joint)return joint.getWorldPosition(v()).addScaledVector(up,-.030).addScaledVector(forward,-.018);
  }

  gripBar(side,centre,forward,right,pole,up=T.Object3D.DEFAULT_UP){
    const frame=this.handFrames[side];
    if(!frame){this.solve(side,false,centre,pole);return;}
    const thumbward=right.clone().multiplyScalar(side==='r'?-1:1);
    const long=forward.clone().addScaledVector(up,-.22).normalize();
    this.placePalm(side,this.bones['middle_01_'+side],centre.clone().addScaledVector(up,.030).addScaledVector(forward,.018),
      palmFrame(long,thumbward).multiply(frame),pole,1);
    // Palm placement has already oriented the hand. Walk each finger once;
    // querying world position and orientation separately would revisit the
    // entire chest-to-hand hierarchy for every knuckle.
    for(const {joints,thumb} of this.gripDigits[side]){
      joints[0].updateWorldMatrix(true,false);
      for(let i=0;i<3;i++){
        const bone=joints[i],child=joints[i+1];
        if(i>0)bone.updateWorldMatrix(bone.parent!==joints[i-1],false);
        bone.matrixWorld.decompose(digitStart,digitWorldQ,matrixScale);
        if(child){
          child.updateWorldMatrix(child.parent!==bone,false);
          digitDir.setFromMatrixPosition(child.matrixWorld).sub(digitStart);
        }else digitDir.copy(this.tipAxes[bone.name]).applyQuaternion(digitWorldQ).multiplyScalar(.017);
        digitOffset.copy(digitStart).sub(centre);
        const radius=.034,step=2*Math.asin(Math.min(.82,digitDir.length()/(2*radius)));
        const angle=Math.atan2(digitOffset.dot(forward),digitOffset.dot(up))+(thumb?-step:step);
        digitTarget.copy(centre).addScaledVector(right,digitOffset.dot(right)).addScaledVector(up,radius*Math.cos(angle))
          .addScaledVector(forward,radius*Math.sin(angle)).sub(digitStart).normalize();
        digitWorldQ.premultiply(digitSwing.setFromUnitVectors(digitDir.normalize(),digitTarget));
        this.remember(bone);
        bone.parent.matrixWorld.decompose(matrixPosition,parentRotation,matrixScale);
        bone.quaternion.copy(parentRotation.invert().multiply(digitWorldQ));
        bone.updateWorldMatrix(false,false);
      }
    }
  }
}

