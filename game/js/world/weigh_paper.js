import * as T from 'three';

const V=(x=0,y=0,z=0)=>new T.Vector3(x,y,z);
const X=V(1,0,0),Y=V(0,1,0),Z=V(0,0,1);
const HALF=.1225, contacts=new WeakMap();
const v=V(),w=V(),scratch=V(),mcp=V(),knuckleGoal=V(),pole=V(),anchor=V();
const right=V(),up=V(),normal=V(),forward=V(),shoulders=V(),bodyRight=V(),bodyUp=V();
const along=V(),thumbward=V(),bend=V(),pad=V(),distal=V(),endGoal=V(),actualEnd=V();
const basis=new T.Matrix4(),pageQ=new T.Quaternion(),handQ=new T.Quaternion();
const fingerToPaper=new T.Matrix4(),paperInverse=new T.Matrix4(),sample=V();
const handOffset=new T.Quaternion(),rotation=new T.Quaternion(),swing=new T.Quaternion(),parentQ=new T.Quaternion();
const ease=T.MathUtils.smootherstep;
const currentDir=V(),bendAxis=V(),curlQ=new T.Quaternion();
const freeCurl={middle:[.08,.17,.09],ring:[.14,.25,.12],pinky:[.20,.32,.19]};
const carryRefs=new WeakMap();
const chestQ=new T.Quaternion(),foreQ=new T.Quaternion(),wristQ=new T.Quaternion();
const localFore=new T.Quaternion(),localWrist=new T.Quaternion(),inverse=new T.Quaternion(),delta=new T.Quaternion(),weighted=new T.Quaternion();
const carryRotation=new T.Quaternion(),carryShift=V(),localHand=V(),liveElbow=V();
const looseWrist=V(),looseElbow=V(),looseShoulder=V();

// Measure the underlying clip before the paper IK runs. Chest-relative
// forearm movement and wrist-on-forearm articulation are independent signals.
function clipCarry(actor,side,t){
  const b=actor.bones,upper=b['upperarm_'+side],fore=b['lowerarm_'+side],hand=b['hand_'+side];
  (b.spine_03??actor.ch.object).getWorldQuaternion(chestQ);
  fore.getWorldQuaternion(foreQ);hand.getWorldQuaternion(wristQ);fore.getWorldPosition(liveElbow);
  localFore.copy(chestQ).invert().multiply(foreQ);
  localWrist.copy(foreQ).invert().multiply(wristQ);
  hand.getWorldPosition(localHand).sub(upper.getWorldPosition(v)).applyQuaternion(inverse.copy(chestQ).invert());
  let ref=carryRefs.get(actor.ch);
  if(!ref||ref.side!==side||t<ref.t-.2){
    ref={side,t,fore:localFore.clone(),wrist:localWrist.clone(),position:localHand.clone()};
    carryRefs.set(actor.ch,ref);
  }
  ref.t=t;
  carryShift.copy(localHand).sub(ref.position).clampLength(0,.14).multiplyScalar(.76).applyQuaternion(chestQ);
  carryRotation.identity();
  function follow(joint,atRest,parent,share,limit){
    delta.copy(joint).multiply(inverse.copy(atRest).invert());
    const arc=2*Math.acos(Math.min(1,Math.abs(delta.w)));
    weighted.identity().slerp(delta,Math.min(share,limit/Math.max(arc,1e-6)));
    carryRotation.premultiply(delta.copy(parent).multiply(weighted).multiply(inverse.copy(parent).invert()));
  }
  follow(localFore,ref.fore,chestQ,.55,.24);
  follow(localWrist,ref.wrist,foreQ,.82,.36);
}

function sampleLooseArm(actor,side){
  const b=actor.bones;
  b['upperarm_'+side].getWorldPosition(looseShoulder);
  b['lowerarm_'+side].getWorldPosition(looseElbow);
  b['hand_'+side].getWorldPosition(looseWrist);
  const length=looseShoulder.distanceTo(looseElbow)+looseElbow.distanceTo(looseWrist);
  // Keep the clip's hanging wrist. If a talking clip lifts it, let the
  // released hand settle beside the thigh instead of returning to a gesture.
  const height=looseWrist.y-(looseShoulder.y-.82*length);
  if(height>0){
    const amount=Math.min(.87,height/.20);
    v.copy(looseShoulder).addScaledVector(bodyRight,side==='r'?.055:-.055).addScaledVector(forward,.052);
    v.y=looseShoulder.y-.90*length;
    looseWrist.lerp(v,amount);
  }
}

function lowerArm(actor,side,u){
  if(u<=0)return;
  const hand=actor.bones['hand_'+side];hand.getWorldPosition(v).lerp(looseWrist,u);
  // Arc away from the sheet before the elbow takes the arm's weight.
  const arc=Math.sin(Math.PI*u);
  v.addScaledVector(bodyRight,(side==='r'?1:-1)*.052*arc).addScaledVector(normal,.065*arc);
  pole.copy(looseElbow).addScaledVector(bodyRight,side==='r'?.10:-.10).addScaledVector(forward,-.08);
  actor.ik.solve(side,false,v,pole);
}

// The distal bone ends inside the fingertip. Find its skin cap once, in the
// bind pose, rather than measuring contact between two invisible joints.
function contactPads(actor,side){
  let both=contacts.get(actor.ch);if(!both){both={};contacts.set(actor.ch,both);}
  if(both[side])return both[side];
  let mesh;
  actor.ch.object.traverse(o=>{if(o.isSkinnedMesh&&/ body$/i.test(o.material?.name))mesh=o;});
  if(!mesh)return null;
  const sk=mesh.skeleton,g=mesh.geometry,parts={};
  for(const finger of ['index','thumb']){
    const joints=[1,2,3].map(i=>actor.bones[finger+'_0'+i+'_'+side]);
    if(joints.some(b=>!b))return null;
    const last=sk.bones.indexOf(joints[2]),prev=sk.bones.indexOf(joints[1]);
    const inv=sk.boneInverses[last],previous=sk.boneInverses[prev].clone().invert();
    const dir=V().setFromMatrixPosition(inv.clone().invert())
      .sub(V().setFromMatrixPosition(previous)).transformDirection(inv);
    const samples=[];let furthest=-Infinity;
    for(let i=0;i<g.attributes.position.count;i++){
      let weight=0;
      for(let k=0;k<4;k++)if(g.attributes.skinIndex.getComponent(i,k)===last)weight+=g.attributes.skinWeight.getComponent(i,k);
      if(weight<.41)continue;
      const pt=V().fromBufferAttribute(g.attributes.position,i).applyMatrix4(mesh.bindMatrix).applyMatrix4(inv);
      furthest=Math.max(furthest,pt.dot(dir));samples.push(pt);
    }
    if(!samples.length)return null;
    const cap=samples.filter(pt=>pt.dot(dir)>=furthest-.003);
    const offset=cap.reduce((sum,pt)=>sum.add(pt),V()).multiplyScalar(1/cap.length);
    parts[finger]={joints,offset,samples,margin:[0,0]};
  }
  return both[side]=parts;
}

function placeFinger(actor,part,thumb,bias){
  const [proximal,middle,end]=part.joints;
  // Index curls up behind the paper. The opposed thumb lands on its printed side.
  distal.copy(along).multiplyScalar(thumb?.48:-.18).addScaledVector(normal,thumb?-.88:.98).normalize();
  pad.copy(anchor).addScaledVector(normal,(thumb?1:-1)*(.002+bias));
  proximal.getWorldPosition(bend);
  bend.addScaledVector(along,thumb?.016:.050).addScaledVector(normal,thumb?.038:-.044);
  end.getWorldScale(scratch);
  const length=w.copy(part.offset).multiply(scratch).length();
  endGoal.copy(pad).addScaledVector(distal,-length);
  actor.ik.solveChain(proximal,middle,end,endGoal,bend);
  end.getWorldPosition(actualEnd);
  end.getWorldQuaternion(rotation);
  const oldDir=w.copy(part.offset).multiply(scratch).applyQuaternion(rotation).normalize();
  const toPad=v.copy(pad).sub(actualEnd).normalize();
  swing.setFromUnitVectors(oldDir,toPad);actor.ik.orient(end,rotation.premultiply(swing));
}

function touchFace(actor,part,thumb,sign){
  const slot=sign>0?1:0;
  placeFinger(actor,part,thumb,part.margin[slot]);
  const end=part.joints[2];end.updateWorldMatrix(true,false);
  fingerToPaper.multiplyMatrices(paperInverse,end.matrixWorld);
  let nearest=Infinity,touches=false;
  for(const vertex of part.samples){
    sample.copy(vertex).applyMatrix4(fingerToPaper);
    // Include the overhanging pad: a triangle between the two sides of the
    // margin can pierce the sheet even when its lowest vertex is just outside.
    if(Math.abs(sample.x)>HALF+.012||Math.abs(sample.y)>.084)continue;
    const z=sample.z-.008*Math.max(0,1-Math.abs(sample.x)/HALF);
    nearest=Math.min(nearest,thumb?z:-z);
    if(Math.abs(z)<.005&&Math.abs(sample.x)<=HALF+.001&&Math.abs(sample.y)<.078)touches=true;
  }
  if(Number.isFinite(nearest)&&Math.abs(nearest-.0013)>.0009){
    const correction=T.MathUtils.clamp(part.margin[slot]+.0013-nearest,-.008,.016);
    if(Math.abs(correction-part.margin[slot])>.00045){
      part.margin[slot]=correction;
      placeFinger(actor,part,thumb,correction);
    }
  }
  return touches;
}

function curlSpareFingers(actor,side,sign){
  for(const digit of actor.ik.gripDigits[side]){
    const [a,b,end]=digit.joints;
    if(!/^(middle|ring|pinky)_/.test(end.name.toLowerCase()))continue;
    a.getWorldPosition(mcp);
    endGoal.copy(mcp).addScaledVector(along,.037).addScaledVector(normal,-.031);
    const behind=v.copy(endGoal).sub(anchor).dot(normal);
    if(behind>-.018)endGoal.addScaledVector(normal,-.018-behind);
    const outside=v.copy(endGoal).sub(anchor).dot(right)*sign;
    if(outside<.025)endGoal.addScaledVector(right,sign*(.025-outside));
    bend.copy(mcp).addScaledVector(along,.045).addScaledVector(normal,-.009);
    const elbowOutside=v.copy(bend).sub(anchor).dot(right)*sign;
    if(elbowOutside<.018)bend.addScaledVector(right,sign*(.018-elbowOutside));
    actor.ik.solveChain(a,b,end,endGoal,bend);
    end.getWorldQuaternion(rotation);
    const axis=v.copy(actor.ik.tipAxes[end.name]).applyQuaternion(rotation).normalize();
    distal.copy(along).multiplyScalar(-.65).addScaledVector(normal,-.76).normalize();
    actor.ik.orient(end,rotation.premultiply(swing.setFromUnitVectors(axis,distal)));
  }
}

// Retain the captured finger spacing. Each free finger only adds a little
// flex to its own three joints, progressively looser on the index side.
function restFingers(actor,side,face,amount){
  for(const {joints} of actor.ik.gripDigits[side]){
    const name=joints[0].name.toLowerCase().split('_')[0],angles=freeCurl[name];
    if(!angles)continue;
    for(let i=0;i<3;i++){
      const joint=joints[i];joint.getWorldQuaternion(rotation);
      if(i<2)currentDir.copy(joints[i+1].position).normalize().applyQuaternion(rotation);
      else currentDir.copy(actor.ik.tipAxes[joint.name]).applyQuaternion(rotation);
      bendAxis.crossVectors(currentDir,normal);
      if(bendAxis.lengthSq()<1e-5)continue;
      curlQ.setFromAxisAngle(bendAxis.normalize(),face*amount*angles[i]);
      actor.ik.orient(joint,rotation.premultiply(curlQ));
    }
  }
}

function easeArm(actor,side,arm,hand,digits){
  if(arm===1&&hand===1&&digits===1)return;
  for(const [bone,original] of actor.ik.saved){
    if(!bone.name.toLowerCase().endsWith('_'+side))continue;
    const name=bone.name.split('_')[0].toLowerCase();
    const weight=name==='upperarm'||name==='lowerarm'?arm:name==='hand'?hand:
      ['thumb','index','middle','ring','pinky'].includes(name)?digits:null;
    if(weight!==null)bone.quaternion.slerp(original,1-weight);
  }
}

function grip(page,actor,side,edge,edgeY,primary,handoff=false,support=false,fixedSheet=false){
  const pads=contactPads(actor,side),frame=actor.ik.handFrames[side];if(!pads||!frame)return;
  const sign=Math.sign(edge),hand=actor.bones['hand_'+side];
  page.getWorldQuaternion(pageQ);right.copy(X).applyQuaternion(pageQ);
  up.copy(Y).applyQuaternion(pageQ);normal.copy(Z).applyQuaternion(pageQ);
  const reading=primary&&!handoff&&side==='l'&&edge<0;
  const across=reading?-.04:handoff&&primary?.54:handoff?.09:support?.12:.32,vertical=Math.sqrt(1-across*across);
  along.copy(right).multiplyScalar(-sign*across).addScaledVector(up,vertical).normalize();
  thumbward.copy(right).multiplyScalar(sign*vertical).addScaledVector(up,across);
  const palmNormal=w.crossVectors(thumbward,along).normalize();
  handQ.setFromRotationMatrix(basis.makeBasis(along,palmNormal,v.crossVectors(along,palmNormal))).multiply(frame);
  handOffset.copy(pageQ).invert().multiply(handQ);
  // Slight bend across the sheet is also present at the 9mm pinch margin.
  const fold=.008*Math.max(0,1-Math.abs(edge)/HALF);
  page.localToWorld(anchor.set(edge,edgeY,fold));
  const margin=reading?.044:handoff&&primary?.012:handoff?.034:primary?.026:.012,raise=reading?.026:0,back=primary&&!reading?.033:.022;
  knuckleGoal.copy(anchor).addScaledVector(along,-.014).addScaledVector(normal,-back).addScaledVector(thumbward,-.007)
    .addScaledVector(right,sign*margin).addScaledVector(up,raise);
  const upper=actor.bones['upperarm_'+side];
  upper.getWorldPosition(pole);pole.addScaledVector(bodyRight,side==='r'?.22:-.22).addScaledVector(bodyUp,-.46);
  if(handoff)pole.addScaledVector(right,sign*.54);
  if(primary&&!handoff){
    // Keep the grip frame above, but drive the carrier, then derive the
    // sheet from its actual fingers. The support hand never drives the page.
    handQ.premultiply(carryRotation);
    knuckleGoal.add(carryShift);pole.lerp(liveElbow,.56);
    // Keep the entire left-to-right span in front of the lapels while
    // the carrier turns. Do not let the captured swing pull it into the coat.
    const depth=knuckleGoal.clone().sub(shoulders).dot(forward);
    const near=Math.max(0,sign*right.dot(forward))*2*HALF;
    const minDepth=.207+near;
    if(depth<minDepth)knuckleGoal.addScaledVector(forward,minDepth-depth);
  }
  actor.ik.placePalm(side,pads.index.joints[0],knuckleGoal,handQ,pole,1);
  if(primary&&!fixedSheet){
    // Follow the solved wrist, including the angular limit of a shorter arm.
    pageQ.copy(hand.getWorldQuaternion(rotation)).multiply(handOffset.invert());
    right.copy(X).applyQuaternion(pageQ);up.copy(Y).applyQuaternion(pageQ);normal.copy(Z).applyQuaternion(pageQ);
    along.copy(right).multiplyScalar(-sign*across).addScaledVector(up,vertical).normalize();
    pads.index.joints[0].getWorldPosition(mcp);
    anchor.copy(mcp).addScaledVector(along,.014).addScaledVector(normal,back).addScaledVector(thumbward,.007)
      .addScaledVector(right,-sign*margin).addScaledVector(up,-raise);
    page.position.copy(anchor).sub(v.set(edge,edgeY,fold).applyQuaternion(pageQ));
    page.parent.worldToLocal(page.position);
    page.quaternion.copy(page.parent.getWorldQuaternion(parentQ).invert().multiply(pageQ));
    page.updateWorldMatrix(true,false);
  }
  paperInverse.copy(page.matrixWorld).invert();
  const indexContact=touchFace(actor,pads.index,false,sign);
  let thumbContact=false;
  if(!support){
    // Coming up from the floor, the thumb opposes the index near the short
    // edge, rather than reaching underneath it from the wrist.
    if(handoff)anchor.addScaledVector(right,sign*.003).addScaledVector(up,-.016);
    thumbContact=touchFace(actor,pads.thumb,true,sign);
  }
  if(handoff)curlSpareFingers(actor,side,sign);
  else restFingers(actor,side,-1,support?.85:1.15);
  if(primary&&!fixedSheet&&!handoff){
    // After limiting the chain the old unconstrained pinch can miss the
    // short edge. Re-seat the margin in the actual opposed finger pads.
    actor.ik.limit(side);
    const tip=actor.bones['index_03_'+side].getWorldPosition(V());
    const pad=tip.lerp(actor.bones['thumb_03_'+side].getWorldPosition(V()),.5);
    const delta=pad.sub(page.localToWorld(V(edge,edgeY,fold)));
    page.position.copy(page.parent.worldToLocal(page.getWorldPosition(V()).add(delta)));
    page.updateWorldMatrix(false,true);
  }
  return indexContact&&thumbContact;
}

function traceAmount(page,actor,t,sign,power){
  if(t<.30)return;
  const side='r',pads=contactPads(actor,side);if(!pads)return;
  sampleLooseArm(actor,side);
  const enter=ease(t,.30,.60),travel=ease(t,1.08,2.01);
  const release=Math.max(1-power,ease(t,3.39,3.98));
  const armDrop=Math.max(ease(1-power,.55,1),ease(t,3.79,4.45));
  if(armDrop>=1){lowerArm(actor,side,1);return;}
  page.getWorldQuaternion(pageQ);right.copy(X).applyQuaternion(pageQ);
  up.copy(Y).applyQuaternion(pageQ);normal.copy(Z).applyQuaternion(pageQ);
  // Find the record first, follow the ruled line and leave the index beside
  // the amount. The small lift after the hold frees the wrist before the elbow.
  // Approach from below the free edge on the printed side, then leave the
  // same way. A straight rotation blend sweeps the palm through the row.
  const tracing=ease(t,.54,1.07)*(1-release);
  const x=T.MathUtils.lerp(.164,-.064+.126*travel,tracing),y=T.MathUtils.lerp(-.099,.004-.023*ease(t,.92,1.20),tracing);
  const z=.008*Math.max(0,1-Math.abs(x)/HALF)+.003+.065*(1-tracing);
  page.localToWorld(anchor.set(x,y,z));
  along.copy(right).multiplyScalar(-sign*.90).addScaledVector(up,.42).normalize();
  // A reader approaches with the dorsum up and the thumb tucked under
  // the extended index. Turn the palm toward the paper.
  thumbward.copy(right).multiplyScalar(-sign*.42).addScaledVector(up,-.90);
  const palmNormal=w.crossVectors(thumbward,along).normalize();
  handQ.setFromRotationMatrix(basis.makeBasis(along,palmNormal,v.crossVectors(along,palmNormal))).multiply(actor.ik.handFrames[side]);
  const part=pads.index,[base,middle,end]=part.joints;
  base.getWorldPosition(mcp);middle.getWorldPosition(v);end.getWorldPosition(w);end.getWorldScale(scratch);
  const tipLength=actualEnd.copy(part.offset).multiply(scratch).length();
  const reach=mcp.distanceTo(v)+v.distanceTo(w)+tipLength;
  // The fingertip descends onto the print; the wrist, cuff and curled fingers
  // travel above it. Keeping the MCP slightly nearer makes that reach possible.
  knuckleGoal.copy(anchor).addScaledVector(along,-reach*.61).addScaledVector(normal,.059);
  actor.bones.upperarm_r.getWorldPosition(pole);pole.addScaledVector(bodyRight,.28).addScaledVector(bodyUp,-.35);
  actor.ik.placePalm(side,base,knuckleGoal,handQ,pole,1);
  distal.copy(along).addScaledVector(normal,-.73).normalize();
  endGoal.copy(anchor).addScaledVector(distal,-tipLength);
  base.getWorldPosition(bend);bend.addScaledVector(along,.048).addScaledVector(normal,.013);
  actor.ik.solveChain(base,middle,end,endGoal,bend);
  end.getWorldQuaternion(rotation);end.getWorldPosition(actualEnd);
  v.copy(part.offset).multiply(scratch).applyQuaternion(rotation).normalize();
  w.copy(anchor).sub(actualEnd).normalize();
  actor.ik.orient(end,rotation.premultiply(swing.setFromUnitVectors(v,w)));
  restFingers(actor,side,-1,1.20);
  easeArm(actor,side,enter,enter*(1-armDrop),enter*(1-armDrop));
  lowerArm(actor,side,armDrop);
}

// All targets follow the animated shoulders. Reading tips the print toward
// Elsie's eyes; presenting turns it toward the people in front of the rostrum.
export function holdCounterfoil(page,actor,show,t,pointWeight=1,listener=null,turnAway=0){
  const b=actor.bones;
  if(!b.upperarm_l||!b.upperarm_r||!actor.ik.handFrames?.r)return;
  const l=b.upperarm_l.getWorldPosition(v),r=b.upperarm_r.getWorldPosition(w);
  shoulders.addVectors(l,r).multiplyScalar(.5);bodyRight.subVectors(r,l).normalize();
  bodyUp.copy(Y);forward.crossVectors(bodyUp,bodyRight).normalize();
  clipCarry(actor,show?'r':'l',t);
  const lift=show?ease(t,.19,1.46):ease(t,0,.59);
  const turn=show?ease(t,.63,1.64):ease(t,.19,.85);
  const unweight=show?ease(t,2.28,3.22):0;
  if(show){
    normal.copy(forward).multiplyScalar(.72).addScaledVector(bodyRight,.65).normalize();
    if(listener){
      listener.getWorldPosition(v).sub(shoulders).setY(0).normalize();
      normal.lerp(v,turn*(1-.84*turnAway));
    }
    normal.addScaledVector(bodyUp,-.19+.36*lift).normalize();
  }else{
    normal.copy(forward).multiplyScalar(-.86).addScaledVector(bodyRight,.20+.10*turn)
      .addScaledVector(bodyUp,.74+.20*turn).normalize();
  }
  right.crossVectors(bodyUp,normal).normalize();up.crossVectors(normal,right).normalize();
  const roll=show?-.39+.28*turn+.051*Math.sin(Math.PI*lift)-.19*unweight:.11-.08*lift;
  pageQ.setFromRotationMatrix(basis.makeBasis(right,up,normal)).multiply(curlQ.setFromAxisAngle(Z,roll));
  page.quaternion.copy(page.parent.getWorldQuaternion(parentQ).invert().multiply(pageQ));
  page.position.copy(shoulders).addScaledVector(forward,show?.14+.17*lift+.042*Math.sin(Math.PI*lift)-.055*unweight:.285+.03*lift)
    .addScaledVector(bodyRight,show?.235*(1-lift)+.026+.048*unweight:-.043)
    .addScaledVector(bodyUp,show?-.59+.458*lift-.085*unweight:-.30+.075*lift);
  page.parent.worldToLocal(page.position);page.visible=true;page.updateWorldMatrix(true,false);
  const sign=show?-1:1;
  if(show){
    grip(page,actor,'r',sign*(HALF-.009),-.019,true);
    if(t>.80){
      sampleLooseArm(actor,'l');
      const drop=ease(t,2.36,3.12);
      if(drop<1){
        const edgeApproach=1-ease(t,1.18,1.67)*(1-ease(t,2.13,2.57));
        grip(page,actor,'l',-sign*(HALF-.010+.095*edgeApproach),-.064-.059*edgeApproach,false,false,true);
        easeArm(actor,'l',ease(t,.80,1.15)*(1-drop),ease(t,.86,1.23)*(1-ease(t,2.27,2.86)),
          ease(t,.94,1.31)*(1-ease(t,2.13,2.47)));
      }
      lowerArm(actor,'l',drop);
    }
  }else{
    grip(page,actor,'l',-sign*(HALF-.009),-.053,true);
    traceAmount(page,actor,t,sign,pointWeight);
  }
}

export function pinchCounterfoilEdge(page,actor,side,sign,primary,approach=1,fixedSheet=false){
  const b=actor.bones;
  if(!b.upperarm_l||!b.upperarm_r||!actor.ik.handFrames?.[side])return;
  b.upperarm_l.getWorldPosition(v);b.upperarm_r.getWorldPosition(w);
  bodyRight.subVectors(w,v).normalize();bodyUp.copy(Y);
  const held=grip(page,actor,side,sign*(HALF-.009+.105*(1-approach)),-.027-.050*(1-approach),primary,true,false,fixedSheet);
  if(approach<1&&!fixedSheet)easeArm(actor,side,ease(approach,0,.54),ease(approach,.04,.65),ease(approach,.12,.82));
  return held&&approach>=1;
}
