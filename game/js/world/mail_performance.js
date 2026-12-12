import * as T from 'three';
import { bindRocketboxFace } from './rocketbox_face.js';

const clamp=T.MathUtils.clamp;
const smooth=T.MathUtils.smoothstep;
const ease=(from,to,rate,dt)=>from+(to-from)*-Math.expm1(-dt*rate);

// While the index and thumb pinch an edge, the other three fingers rest
// behind it. Use the palm's own bend plane; the two residents differ in size.
function bindSpareFingers(object){
  const find=name=>object.getObjectByName(name);
  const position=b=>b.getWorldPosition(new T.Vector3());
  const index=find('index_01_r'),pinky=find('pinky_01_r'),middle=find('middle_01_r'),wrist=find('hand_r');
  if(!index||!pinky||!middle||!wrist)return [];
  const palm=position(index).sub(position(pinky)).cross(position(middle).sub(position(wrist))).normalize();
  const fingers=[];
  for(const [name,amount] of [['middle',.13],['ring',.21],['pinky',.26]]){
    for(const i of [1,2]){
      const b=find(name+'_0'+i+'_r'),tip=find(name+'_0'+(i+1)+'_r');
      if(!b||!tip)continue;
      const q=b.getWorldQuaternion(new T.Quaternion()).invert();
      const axis=position(tip).sub(position(b)).normalize().cross(palm).applyQuaternion(q);
      if(axis.lengthSq()>.04)fingers.push({b,axis:axis.normalize(),amount:amount*(i===1?.7:1),q:new T.Quaternion()});
    }
  }
  return fingers;
}

// Run restore before the resident's mixer, then apply after the letter's
// position is final. Both detail meshes use the resident's original skeleton.
export class MailPerformance {
  constructor(){
    this.rigs=new WeakMap();
    this.posed=new Set();
    this.direction=new T.Vector3();
    this.target=new T.Vector3();
    this.point=new T.Vector3();
    this.turn=new T.Quaternion();
  }

  undo(rig){
    for(const {b,p,q} of rig.saved){
      b.position.copy(p);
      b.quaternion.copy(q);
    }
    if(rig.posedFingers)for(const {b,q} of rig.fingers)b.quaternion.copy(q);
    rig.posedFingers=false;
    this.posed.delete(rig);
  }

  restore(){
    for(const rig of this.posed)this.undo(rig);
  }

  clear(){
    this.restore();
    this.rigs=new WeakMap();
  }

  apply(ch,{role,dt,listener,paper,reading=0,warmth=0,opening=0,grip=0,squint=0,emotion,still=false}){
    if(!ch?.object.visible||!listener||!['granny','postman','player'].includes(role))return;
    let r=this.rigs.get(ch);
    if(r===undefined){
      r=bindRocketboxFace(ch.object);
      if(r){
        r.time=0;
        r.blinkAt=.9+Math.random()*2.2;
        r.glanceAt=2.2+Math.random()*2.6;r.glanceEnd=0;r.glance=0;
        r.anger=0;
        r.lastRead=false;
        r.returnAt=0;
        r.eyeSpan=r.lips[0].eye.position.distanceTo(r.lips[1].eye.position);
        r.fingers=bindSpareFingers(ch.object);
      }
      this.rigs.set(ch,r);
    }
    if(!r)return;
    if(this.posed.has(r))this.undo(r);
    for(const saved of r.saved){
      saved.p.copy(saved.b.position);
      saved.q.copy(saved.b.quaternion);
    }
    this.posed.add(r);
    if(grip>0){
      r.posedFingers=true;
      for(const {b,q,axis,amount} of r.fingers){
        q.copy(b.quaternion);
        b.quaternion.multiply(this.turn.setFromAxisAngle(axis,amount*clamp(grip,0,1)));
      }
    }
    dt=clamp(dt,0,.12);
    r.time+=dt;
    const read=paper?clamp(reading,0,1):0;
    const down=read>.52;
    if(down!==r.lastRead){
      r.lastRead=down;
      r.returnAt=r.time+.13;
      if(!down&&r.time-r.blinking>.85)r.blinkAt=r.time;
    }
    if(r.time>=r.blinkAt){
      r.blinking=r.time;
      r.blinkAt=r.time+(down?2.9:2.05)+Math.random()*2.25;
    }
    const blinkAge=r.time-r.blinking;
    const blink=blinkAge<.19?smooth(blinkAge,0,.058)*(1-smooth(blinkAge,.066,.19)):0;

    // Eye midpoint provides the ray origin even while Martha stoops. Turn
    // towards the address first, then follow a short line of handwriting.
    r.lips[0].eye.getWorldPosition(r.position);
    r.position.lerp(r.lips[1].eye.getWorldPosition(this.point),.5);
    this.target.copy(listener);
    if(read>0)this.target.lerp(paper,read);
    r.head.getWorldQuaternion(this.turn);
    const aim=this.direction.subVectors(this.target,r.position).applyQuaternion(this.turn.invert()).normalize();
    const front=aim.dot(r.front);
    const yaw=front<-.35?0:Math.atan2(aim.dot(r.side),front);
    const pitch=Math.asin(clamp(aim.dot(r.up),-1,1));
    const headPitch=clamp(pitch*.69,-.65,.23),headYaw=clamp(yaw*.63,-.51,.51);
    if(r.time>=r.returnAt){
      // Release a paper-reading offset as the authored sitting pose takes
      // over. Freezing the old pitch here left the eyes under the cap.
      r.pitch=ease(r.pitch,still?0:headPitch,5.8,dt);
      r.yaw=ease(r.yaw,still?0:headYaw,5.0,dt);
    }
    if(r.time>=r.glanceAt){
      r.glanceAt=r.time+3.1+Math.random()*3.2;
      r.glanceEnd=r.time+.19+Math.random()*.22;
      r.glance=(Math.random()<.5?-1:1)*.118;
    }
    const aside=!down&&r.time<r.glanceEnd&&opening<.08?r.glance:0;
    const scan=read*Math.sin(r.time*2.35)*.046+aside;
    r.eyeYaw=ease(r.eyeYaw,clamp(yaw-r.yaw+scan,-.25,.25),22,dt);
    r.eyePitch=ease(r.eyePitch,clamp(pitch-r.pitch,-.24,.19),22,dt);
    r.head.quaternion.multiply(this.turn.setFromAxisAngle(r.up,r.handed*r.yaw))
      .multiply(this.turn.setFromAxisAngle(r.side,-r.handed*r.pitch));

    // The supplied opening belongs to the active mail speaker's decoded
    // voice. Quiet gaps close the jaw even while the subtitle remains.
    r.voice=ease(r.voice,clamp(opening,0,1),opening>r.voice?33:24,dt);
    if(emotion==='warm')warmth=Math.max(warmth,.59);
    if(emotion==='tense')squint=Math.max(squint,.53);
    if(emotion==='angry')squint=Math.max(squint,.9);
    r.anger=ease(r.anger,emotion==='angry'?1:0,6,dt);
    r.worry=ease(r.worry,emotion==='sad'?1:0,4.7,dt);
    r.smile=ease(r.smile,clamp(warmth,0,1),3.6,dt);
    r.tension=ease(r.tension,clamp(squint,0,1),5,dt);
    r.jaw.quaternion.premultiply(this.turn.setFromAxisAngle(r.side,r.handed*r.voice*.16));
    r.topLip.position.addScaledVector(r.up,r.eyeSpan*.014*r.voice);
    for(let i=0;i<r.lips.length;i++){
      const l=r.lips[i],side=i===0?1:-1;
      l.eye.quaternion.premultiply(this.turn.setFromAxisAngle(r.up,r.handed*r.eyeYaw))
        .premultiply(this.turn.setFromAxisAngle(r.side,-r.handed*r.eyePitch));
      const narrow=read*(1-r.smile)*.075+.21*r.tension;
      l.upper.position.addScaledVector(l.gap,.83*blink+(1-blink)*narrow);
      l.lower.position.addScaledVector(l.gap,-.17*blink-(.055*r.smile+.13*r.tension)*(1-blink));
      l.brow.position.addScaledVector(r.up,r.eyeSpan*(.048*r.smile-.029*read+.012*r.voice+.072*r.worry-.063*r.anger+.017*r.tension));
      l.brow.position.addScaledVector(r.side,-side*r.eyeSpan*(.026*read*(1-r.smile)+.042*r.anger+.018*r.tension));
      l.outer.position.addScaledVector(r.up,r.eyeSpan*(.018*r.smile-.024*r.worry+.019*r.anger));
      l.lip.position.addScaledVector(r.up,r.eyeSpan*((i===0?.052:.043)*r.smile-.015*r.voice-.046*r.worry-.025*r.anger));
      l.lip.position.addScaledVector(r.side,side*r.eyeSpan*.033*r.smile);
      l.cheek?.position.addScaledVector(r.up,r.eyeSpan*.027*r.smile);
    }
  }
}
