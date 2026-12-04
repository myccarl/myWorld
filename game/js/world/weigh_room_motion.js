import * as T from 'three';

const V=()=>new T.Vector3();
const smooth=T.MathUtils.smootherstep;
const source=V(),target=V(),pole=V(),previousPosition=V();
const ankleRotation=new T.Quaternion();
const chestFrame=new T.Quaternion(),chestTurn=new T.Quaternion();
const phase={victor:1.7,slater:7.0,hero:10.4,player:4.8,elsie:13.3};
const bearing=(from,to)=>Math.atan2(from.x-to.x,from.z-to.z);
const shortest=a=>Math.atan2(Math.sin(a),Math.cos(a));

// The scale is a raised rectangle with a step on its entrance side. During a
// stride the hips rise between the front shoe arriving and the rear shoe leaving.
const platformEdge=(x,z)=>Math.min(x-.905,2.195-x,z+1.925,-.975-z);
const floorAt=(id,x,z)=>id==='slater'?.12*smooth(platformEdge(x,z),-.20,-.01):0;

// A brief shift belongs to a line or a step. The idle motion capture resumes
// once the actor has arrived at the next thought.
function evidenceBeat(m,id,cue,speaker,delivery,changed,dt){
  let forward=0,side=0,twist=0,bow=0,bank=0;
  m.signLook=0;m.transfer=0;
  if(id==='elsie'&&cue==='ledger'){
    if(changed||m.ledgerStart===undefined){
      m.ledgerStart=null;m.answered=false;m.signAt=1.65;m.amountAt=3.3;m.answerAt=4.95;
      m.answerTurn=0;m.heel=null;
    }
    if(speaker==='elsie'&&m.ledgerStart===null)m.ledgerStart=m.age;
    if(m.ledgerStart!==null){
      if(speaker!=='elsie')m.answered=true;
      else if(!m.answered && Number.isFinite(delivery?.answerAt)){
        if(Number.isFinite(delivery.signAt))m.signAt=delivery.signAt;
        if(Number.isFinite(delivery.amountAt))m.amountAt=delivery.amountAt;
        m.answerAt=delivery.answerAt;
      }
    }
    const t=m.ledgerStart===null?0:m.age-m.ledgerStart;
    const signature=smooth(t,m.signAt-.36,m.signAt+.07)*(1-smooth(t,m.amountAt-.55,m.amountAt-.10));
    const amount=smooth(t,m.amountAt-.30,m.amountAt+.04)*(1-smooth(t,m.answerAt-.34,m.answerAt+.12));
    const answer=m.answered?1:smooth(t,m.answerAt-.40,m.answerAt+.25);
    m.signLook=signature;
    m.answerTurn=T.MathUtils.damp(m.answerTurn,answer,2.5,dt);
    const read=smooth(m.age,.04,.48)*(1-answer);
    bow=.145*read-.036*answer+.040*amount;
    twist=-.09*signature+.09*answer;
    forward=.014*read+.025*amount-.036*answer;
    side=-.019*read;bank=.065*read;
  }else if(id==='hero'&&cue==='paper'){
    const hesitate=smooth(m.age,.02,.23)*(1-smooth(m.age,.43,.78));
    const present=smooth(m.age,.72,1.65),settle=smooth(m.age,1.66,2.20);
    const release=smooth(m.age,2.08,3.22);
    forward=-.032*hesitate+.044*present-.020*settle-.043*release;
    side=.022*hesitate-.014*settle;
    bow=-.065*hesitate+.11*present-.055*settle+.045*release;
    twist=-.10*hesitate+.075*present;bank=.045*hesitate-.025*settle;
  }
  m.weightForward=T.MathUtils.damp(m.weightForward,forward,9,dt);
  m.weightSide=T.MathUtils.damp(m.weightSide,side,9,dt);
  m.bank=T.MathUtils.damp(m.bank,bank,8,dt);
  m.beatTwist=twist;m.beatBow=bow;
}

// Sample the actor's own weight-shift take. Blend in from the exact pose on
// screen; the large transfer happens once. A long wait stays in the nearby
// quiet section of the recording, with its original small shoulder movements.
function cueWeightShift(a,m,id,cue,playing,newRig,dt){
  const ch=a.ch;
  if(m.take&&(m.take.cue!==cue||newRig)){
    m.take.action.timeScale=1;m.take=null;
  }
  if(playing!=='idle'||!ch.oneShot)return;
  const reader=id==='elsie'&&cue==='ledger'&&m.ledgerStart!==null;
  const witness=id==='hero'&&cue==='paper'&&m.age>=1.7;
  if(!reader&&!witness)return;
  if(!m.take){
    // Both GLBs carry the same 16.67 s Mixamo Weight Shift Idle.
    // The right shoulder releases at 9.7 s; the left releases at 3.5 s.
    const origin=reader?9.7-(m.answerAt+.17)+m.age-m.ledgerStart:3.5+m.age-2.15;
    const from=[];
    for(const [name,b] of Object.entries(a.bones)){
      if(/^(pelvis|spine_|clavicle_|upperarm_|lowerarm_|thigh_|calf_|foot_|ball_)/.test(name))
        from.push({bone:b,p:b.position.clone(),q:b.quaternion.clone()});
    }
    if(!ch.oneShot('idle'))return;
    const action=ch.shot.a;
    ch.shot=null;action.setLoop(T.LoopRepeat,Infinity);action.clampWhenFinished=false;
    action.timeScale=0;
    m.take={action,cue,from,t:0,origin};
  }
  const take=m.take;
  take.t+=dt;
  const clock=take.origin+take.t,mid=reader?14.0:7.7,radius=reader?1.50:1.15;
  // Exit into the quiet tail once. Holding a subtitle must not replay the
  // actor's transfer or send her back onto the other hip.
  take.action.time=clock<=mid?clock:mid+radius*(1-Math.exp(-(clock-mid)/radius));
  m.transfer=reader?smooth(clock,9.42,10.04)*(1-smooth(clock,11.36,12.12)):
    smooth(clock,3.22,3.75)*(1-smooth(clock,5.30,6.30));
}

// Calibrate heel and toe against the actor's boots once. A joint's height
// alone varies by several centimetres between the five Rocketbox shoes.
function measureSoles(a){
  a.stage.updateMatrixWorld(true);
  const bones=new Map();
  for(const side of ['l','r'])for(const joint of ['foot','ball']){
    const node=a.bones[joint+'_'+side];if(node)bones.set(node,{node,side,points:[],scores:[]});
  }
  const directions=[[0,0],[-.55,-.8],[.55,-.8],[-.55,.8],[.55,.8]];
  a.ch.object.traverse(mesh=>{
    if(!mesh.isSkinnedMesh)return;
    const {position,skinIndex,skinWeight}=mesh.geometry.attributes;
    for(let i=0;i<position.count;i++){
      let primary=null,weight=0,sum=0;
      for(let j=0;j<4;j++){
        const part=bones.get(mesh.skeleton.bones[skinIndex.getComponent(i,j)]);
        const w=skinWeight.getComponent(i,j);
        if(part){sum+=w;if(w>weight){weight=w;primary=part;}}
      }
      if(sum<=.75||!primary)continue;
      mesh.getVertexPosition(i,source).applyMatrix4(mesh.matrixWorld);
      directions.forEach(([dx,dz],k)=>{
        const score=source.y+dx*source.x+dz*source.z;
        if(primary.scores[k]!==undefined&&primary.scores[k]<=score)return;
        primary.scores[k]=score;(primary.points[k]??=V()).copy(source);
      });
    }
  });
  for(const part of bones.values())for(const p of part.points)part.node.worldToLocal(p);
  return [...bones.values()];
}

function clearance(m,id){
  const gap=m.gap;gap.l=gap.r=Infinity;
  for(const part of m.soles){
    part.node.updateWorldMatrix(true,false);
    for(const p of part.points){
      source.copy(p).applyMatrix4(part.node.matrixWorld);
      gap[part.side]=Math.min(gap[part.side],source.y-floorAt(id,source.x,source.z));
    }
  }
}

export function placeWeighActor(a,id,actors,cue,speaker,clip,x,z,yaw,dt,y,delivery){
  const fresh=!a.motion;
  const m=a.motion??={cue:null,offset:V(),age:0,duration:0,shoe:[V(),V()],beforeShift:[V(),V()],gap:{},
    plantAge:1,torso:0,incline:0,weightForward:0,weightSide:0,bank:0};
  const ch=a.ch,b=a.bones,root=a.stage,hasFeet=b.foot_l&&b.foot_r;
  const newRig=m.ch!==ch,changed=m.cue!==cue;
  if(newRig)m.soles=null;
  previousPosition.copy(root.position);
  if(changed&&hasFeet&&(m.clip==='sit')!==(clip==='sit'))m.seatHip=b.pelvis.getWorldPosition(source).y;
  if(m.hip){m.hip.position.copy(m.restHip);m.hip=null;}
  if(changed&&!fresh){
    m.offset.copy(root.position).sub(target.set(x,y,z));m.age=0;
    const rushing=cue==='gunshot'&&(id==='elsie'||id==='player');
    m.duration=Math.max(.38,m.offset.length()/(rushing?2.3:1.05)*1.52);
    if(hasFeet&&(m.clip==='sit')!==(clip==='sit')){
      b.foot_l.getWorldPosition(m.shoe[0]);b.foot_r.getWorldPosition(m.shoe[1]);m.plantAge=0;
    }else m.plantAge=1;
  }
  a.ik.reset();a.fall?.reset();
  ch.object.position.y=0;m.ch=ch;m.cue=cue;m.clip=clip;
  m.age+=dt;m.plantAge+=dt;
  evidenceBeat(m,id,cue,speaker,delivery,changed,dt);
  const remain=m.duration?1-smooth(m.age,0,m.duration):0;
  root.position.set(x,y,z).addScaledVector(m.offset,remain);
  if(id==='slater')root.position.y=.12*smooth(platformEdge(root.position.x,root.position.z),-.24,.13);
  const dx=root.position.x-previousPosition.x,dz=root.position.z-previousPosition.z;
  const speed=fresh||dt<=0?0:Math.hypot(dx,dz)/dt;
  const falling=(id==='slater'&&cue==='shot')||(id==='hero'&&cue==='froze')||(id==='player'&&cue==='gunshot'&&m.age>.27);
  const stride=!falling && clip!=='sit' && m.plantAge>=.70 && speed>(clip==='crouch'?.43:.14);
  const other=actors[speaker];
  let facing=yaw;
  // Take the step out of the line of workers, then present the receipt to
  // Victor over the lead shoe. Turning only after stopping twists the neck.
  if(id==='elsie'&&cue==='ledger'){
    const signer=bearing(root.position,actors.player.stage.position),listener=bearing(root.position,actors.victor.stage.position);
    facing=yaw+shortest(signer-yaw)*.73*m.signLook;
    facing+=shortest(listener-facing)*m.answerTurn*.94;
  }else if(id==='hero'&&cue==='paper')facing=T.MathUtils.lerp(2.16,yaw,smooth(m.age,.78,1.78));
  else if(stride)facing=Math.atan2(-dx,-dz);
  else if(other&&other!==a&&!falling&&clip!=='sit'){
    const turn=id==='hero'&&(cue==='paper'||cue==='threat')?.15:.55;
    facing+=T.MathUtils.clamp(shortest(bearing(root.position,other.stage.position)-yaw),-turn,turn);
  }
  const delta=shortest(facing-ch.heading);
  ch.heading=fresh||newRig?facing:ch.heading+T.MathUtils.clamp(delta,-dt*3.4,dt*3.4);
  ch.lean=0;ch.pitch=0;
  const playing=stride?'walk':clip==='walk'?'idle':clip;
  if(id==='hero'&&cue==='paper'&&stride&&!m.wasWalking)ch.phase=0;
  m.wasWalking=stride;
  ch.speedScale=stride?T.MathUtils.clamp(speed/1.09,.38,2.2):1;
  ch.play(playing,newRig);
  cueWeightShift(a,m,id,cue,playing,newRig,dt);
  ch.update(dt+(newRig&&playing==='idle'?phase[id]:0));
  if(m.take?.from.length){
    const mix=1-smooth(m.take.t,0,.48);
    if(mix>0)for(const f of m.take.from){f.bone.position.lerp(f.p,mix);f.bone.quaternion.slerp(f.q,mix);}
    else m.take.from.length=0;
  }
  if(!hasFeet||falling)return;

  const ledgerPivot=id==='elsie'&&cue==='ledger'&&m.answerTurn>.025;
  if(ledgerPivot&&!m.heel&&m.lastBoots){
    const partner=actors.victor.stage.position;
    source.copy(partner).sub(root.position).setY(0).normalize();
    const rear=m.lastBoots[0].dot(source)<m.lastBoots[1].dot(source)?0:1;
    m.heel={side:rear,point:m.lastBoots[rear].clone(),age:0};
  }
  if(ledgerPivot&&m.heel)m.heel.age+=dt;
  const shifts=Math.abs(m.weightForward)+Math.abs(m.weightSide)>.0002;
  if(shifts){
    b.foot_l.getWorldPosition(m.beforeShift[0]);b.foot_r.getWorldPosition(m.beforeShift[1]);
    m.hip=b.pelvis;(m.restHip??=V()).copy(m.hip.position);
    m.hip.getWorldPosition(target);
    target.x+=m.weightSide*Math.cos(ch.heading)-m.weightForward*Math.sin(ch.heading);
    target.z-=m.weightSide*Math.sin(ch.heading)+m.weightForward*Math.cos(ch.heading);
    m.hip.position.copy(m.hip.parent.worldToLocal(target));
  }
  // Distinct resting phases come from the source weight-shift take. Keep
  // the weight-bearing boot on the floor even on differently proportioned rigs.
  if(!m.soles)m.soles=measureSoles(a);
  clearance(m,id);
  if(!Number.isFinite(m.gap.l)||!Number.isFinite(m.gap.r))return;
  const support=T.MathUtils.lerp(Math.max(m.gap.l,m.gap.r),Math.min(m.gap.l,m.gap.r),stride?1:m.transfer);
  if(playing!=='sit')ch.object.position.y=-T.MathUtils.clamp(support,-.085,.12);
  if(m.plantAge<.74&&m.seatHip!==undefined&&b.pelvis){
    // Keep the hips over their old support until the trunk has pitched
    // forward. The authored sit/idle clips provide the two end poses.
    m.hip=b.pelvis;(m.restHip??=V()).copy(m.hip.position);
    m.hip.getWorldPosition(target);
    target.y=T.MathUtils.lerp(m.seatHip,target.y,smooth(m.plantAge,.05,.74));
    m.hip.position.copy(m.hip.parent.worldToLocal(target));
    if(b.spine_01&&b.spine_03){
      const bow=.054*Math.sin(Math.PI*smooth(m.plantAge,0,.74));
      b.spine_03.getWorldPosition(target);
      target.x-=Math.sin(ch.heading)*bow;target.z-=Math.cos(ch.heading)*bow;
      a.ik.turn(b.spine_01,b.spine_03,target);
    }
  }
  clearance(m,id);
  for(const [i,side] of ['l','r'].entries()){
    const foot=b['foot_'+side];foot.getWorldPosition(target);
    const planted=m.plantAge<.70;
    const pivot=ledgerPivot&&m.heel?.side===i?smooth(m.heel.age,0,.18):0;
    const gap=m.gap[side]-Math.max(0,m.gap[side])*(stride?1:m.transfer)*(1-pivot);
    if(!planted&&!shifts&&!pivot&&Math.abs(gap)<.0015)continue;
    const y=target.y-gap;
    if(planted)target.lerp(m.shoe[i],1-smooth(m.plantAge,.35,.70));
    else if(shifts){target.x=m.beforeShift[i].x;target.z=m.beforeShift[i].z;}
    if(pivot){
      target.x=T.MathUtils.lerp(target.x,m.heel.point.x,pivot);
      target.z=T.MathUtils.lerp(target.z,m.heel.point.z,pivot);
    }
    target.y=y;foot.getWorldQuaternion(ankleRotation);
    pole.set(target.x-.42*Math.sin(ch.heading),target.y+.48,target.z-.42*Math.cos(ch.heading));
    a.ik.solve(side,true,target,pole);
    a.ik.orient(foot,ankleRotation);
  }
  if(id==='elsie'&&cue==='ledger'){
    m.lastBoots??=[V(),V()];
    b.foot_l.getWorldPosition(m.lastBoots[0]);b.foot_r.getWorldPosition(m.lastBoots[1]);
  }
  // Listeners commit the chest partway through a turn before the facial
  // performance adds neck and eyes. The speaker holds their address.
  const twist=other&&other!==a&&!stride?T.MathUtils.clamp(shortest(bearing(root.position,other.stage.position)-ch.heading),-.55,.55)*.28:0;
  m.torso=T.MathUtils.damp(m.torso,twist+m.beatTwist,5,dt);
  const incline=id==='player'&&cue==='threat'?.10:id==='victor'&&cue==='greet'?.065:m.beatBow;
  m.incline=T.MathUtils.damp(m.incline,incline,4,dt);
  const chest=b.spine_02;
  if(chest&&(Math.abs(m.torso)+Math.abs(m.incline)+Math.abs(m.bank)>.0001)){
    a.ik.remember(chest);
    chest.parent.getWorldQuaternion(chestFrame).normalize().invert();
    source.set(0,1,0).applyQuaternion(chestFrame);
    chest.quaternion.premultiply(chestTurn.setFromAxisAngle(source,m.torso));
    source.set(Math.cos(ch.heading),0,-Math.sin(ch.heading)).applyQuaternion(chestFrame);
    chest.quaternion.premultiply(chestTurn.setFromAxisAngle(source,-m.incline));
    source.set(-Math.sin(ch.heading),0,-Math.cos(ch.heading)).applyQuaternion(chestFrame);
    chest.quaternion.premultiply(chestTurn.setFromAxisAngle(source,m.bank));
  }
}
