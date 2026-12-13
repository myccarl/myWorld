import {followGrip} from './story_hands.js';
import * as T from 'three';
import {rescueShot} from './story_rescue.js';
import { MailHandoff } from './mail_staging.js';
import { sealedEnvelope } from './mail_props.js';
import { V, box, cyl, group, cord, ease, brass, iron } from './story_objects.js';

function telephone(s,ch){
  const receiver=group(s.root);
  cyl(receiver,iron,.015,.19).rotation.z=Math.PI/2;
  for(const x of [-.091,.091]){
    cyl(receiver,brass,.024,.048,x,0,0);
    cyl(receiver,iron,.038,.023,x,-.028,0);
  }
  const transfer=new MailHandoff(),side=s.kind==='phoneLeft'?'l':'r';
  const player=s.player.ch;
  const mid=s.at(s.kind==='phoneRight' ? .2:0,1.22,-.45);
  const flow=s.at(0,0,1).sub(s.root.position).normalize();
  const aim=V(0,1.2,-.45),inverse=new T.Quaternion(),spot=V();
  s.aim(.79,.25,.04,1.08,1.19,-.45);
  return u=>{
    ch.object.position.copy(s.root.localToWorld(spot.set(0,0,-.91)));ch.heading=s.heading+Math.PI;ch.update(0);
    const wipe=side==='r'?.81:0,t=s.duration*u;
    if(t<wipe){
      receiver.visible=false;
      s.pose.bind(ch);
      const weight=ease(t,0,.24)*(1-ease(t,.83,wipe));
      for(const dir of [-1,1]){
        const stroke=Math.sin(t*7.7+dir*.36);
        const arm=dir>0?'l':'r',wrist=s.pose.bones['hand_'+arm];
        if(!wrist)continue;
        const target=wrist.getWorldPosition(V()).lerp(s.at(dir*.164,1.04+.117*stroke,-.75),weight);
        s.pose.solve(arm,false,target,s.at(dir*.41,.97,-.89));
      }
      return;
    }
    // MailHandoff positions a world-space object. Convert back into the
    // actor-relative group before rendering this particular prop.
    transfer.pose(receiver,mid,flow,ch,player,s.pose,s.hand,(t-wipe)*(side==='r'?.9:1),true,.31,side);
    s.root.worldToLocal(receiver.position);
    s.look.lerpVectors(aim,receiver.position,.38);
    s.tracking=true;
    receiver.quaternion.premultiply(inverse.copy(s.root.quaternion).invert());
  };
}

function loadShot(s,ch){
  const k=s.kind,load=group(s.root),self=k==='takeLoad';
  box(load,iron,.28,.198,.176);
  for(const x of [-.11,.11]){
    box(load,brass,.021,.205,.183,x,0,0);
    cyl(load,brass,.02,.031,x,.114,0);
  }
  cord(load,0x44332a,.012,[[-.084,.11,0],[-.074,.167,0],[.074,.167,0],[.084,.11,0]]);
  const wrap=cyl(s.root,0x71624a,.052,.098);
  wrap.visible=k==='carryLeft';
  const walk=k==='ahead'||k==='slow';
  s.aim(1.69,.23,1.65,1.6,k==='setDown' ? .95:1.26,self?0:-.89);
  const ik=self?s.hand:s.pose;
  return u=>{
    const f=ease(u),z=self?0:walk?-.57-.92*(k==='slow'?1-(1-u)**2:f):-.92;
    const take=walk?'box_walk':'box_hold';
    if(ch.clipLength?.(take)){
      ch.pose([[take,(s.elapsed+.24)%ch.clipLength(take),walk?1:.64],['idle_breathing',s.elapsed,walk?0:.36]]);
      if(self)ch.update(0);
    }
    if(!self){
      ch.object.position.copy(s.at(0,0,z));
      ch.heading=s.heading+(walk ? .14:Math.PI-.28);ch.update(0);
    }
    const lift=k==='setDown'?1-ease(u,0,.81):['takeLoad','liftLoad'].includes(k)?f:1;
    const side=k==='carryLeft'||k==='switchLoad'&&u>.5?'l':'r';
    const offset=k==='switchLoad'?1-2*f:side==='l'?-1:1;
    const sign=walk||self?1:-1;
    const centre=s.at(sign*.316*offset,.112+1.39*lift-(k==='switchLoad' ? .36*Math.sin(Math.PI*f):0),z-sign*(.4-.26*lift));
    ik.bind(ch);
    if(k==='setDown'||k==='liftLoad'||self)bend(ik,ch,1.01*(1-lift));
    load.position.copy(s.root.worldToLocal(centre));
    const q=s.root.quaternion;
    for(const arm of k==='switchLoad'?[side,side==='l'?'r':'l']:[side]){
      const d=arm==='r'?1:-1;
      const weight=k==='switchLoad'?ease(d*offset,-.69,-.21):ease(lift,0,.09);
      if(!weight)continue;
      const local=V(d*sign*.036,.167,0);
      const pad=ik.gripBar(arm,load.localToWorld(local.clone()),V(0,.8,-sign*.6).applyQuaternion(q),
        V(sign,0,0).applyQuaternion(q),s.at(sign*d*.46,.94,z),V(0,1,0),weight,.013);
      if(arm===side&&weight===1)followGrip(load,local,pad);
    }
    if(wrap.visible){
      ik.solve('r',false,s.at(-.03,1.21,z+.2),s.at(-.43,.95,z));
      if(ik.bones.hand_r)wrap.position.copy(s.root.worldToLocal(ik.bones.hand_r.getWorldPosition(V())));
    }
  };
}
function bend(pose,ch,radians){
  const axis=V(-Math.cos(ch.heading),0,Math.sin(ch.heading));
  for(const [name,w] of [['pelvis',.22],['spine_01',.48],['spine_02',.30]]){
    const b=pose.bones[name];if(!b)continue;
    const turn=new T.Quaternion().setFromAxisAngle(axis,radians*w);
    pose.orient(b,turn.multiply(b.getWorldQuaternion(new T.Quaternion())));
  }
}
export function bodyShot(s){
  const k=s.kind,p=s.player,self=s.act.who==='player',a=self?null:s.cast.actors.get(s.act.who);
  const ch=self?p.ch:a.ch,pose=self?s.hand:s.pose;
  if(a)s.useActor(a);
  const walking=['depart','outside','cross','slow','ahead','catchUp','shift'].includes(k);
  const anim=k==='kneel'?'crouch':k==='lean'?'lean':k==='lookBack'?'sit':walking?'walk':'idle';
  if(a)s.cast.gesture(a.id,anim,Infinity);
  else p.forcedAnim=anim;
  ch.play(k==='rise'?'sit':anim,true);ch.update(0);
  if(k==='rescue'||k==='help')return rescueShot(s,ch);
  if(k.startsWith('phone'))return telephone(s,ch);
  if(['carryLeft','liftLoad','takeLoad','switchLoad','slow','ahead','setDown'].includes(k))return loadShot(s,ch);
  const close=s.act.shot==='face',pocket=k==='pocket'||k==='pocketLetter';
  if(k==='pocketLetter'){s.shared=sealedEnvelope();s.root.add(s.shared);}
  const fixed=['glance','pause','kneel','lean','lookBack','point'].includes(k);
  const feet=fixed?s.root.worldToLocal(ch.object.getWorldPosition(V())):V(0,0,self?0:-1.22);
  const baseHeading=ch.heading-s.heading;
  const y=k==='kneel'?1.16:close?k==='lookBack'?1.23:1.49:pocket?1.12:1.07;
  if(k==='rise'){
    // Plant on the aisle side of the stool. Keep this landing on skip and
    // restore so the next reverse never cuts back to a leg inside the seat.
    s.saved.position.copy(s.at(.31,0,-.48));
    s.aim(.84,.26,2.61,1.93,1.08,-.23,-.19);
  }else if(fixed){
    const ang=baseHeading+(k==='lookBack'?1.17:.51),d=close ? .91:k==='kneel'?2.04:1.71;
    s.aim(-Math.sin(ang)*d,.13,-Math.cos(ang)*d,close ? .79:1.37,y,feet.z,feet.x);
  }else if(pocket)s.aim(.51,.12,-.66,.72,y,0,.15);
  else if(close)s.aim(.54,.17,.81,.76,y,-1.22);
  else s.aim(1.95,.31,.89,1.92,y,-.68);
  return u=>{
    const f=ease(u),pos=feet.clone();
    let turn=fixed?baseHeading:self?0:Math.PI;
    if(k==='turnAway')turn=Math.PI*f;
    if(k==='depart'){turn=Math.PI*(1-ease(u,0,.33));pos.z-=1.68*ease(u,.26,1);}
    if(k==='outside'||k==='cross'){pos.x=(k==='cross' ? .06:-.44)+.86*f;turn=-Math.PI*.5;}
    if(k==='shift')pos.x=.45*f;
    if(k==='catchUp')pos.z=-2.21+1.31*ease(u,0,.72);
    if(k==='rise'){
      pos.z=-.48*ease(u,.07,.58);
      pos.x=.31*ease(u,.26,.88);
      p.forcedAnim=u<.18?'sit':'idle';
      const length=ch.clipLength?.('chair_rise');
      if(length)ch.pose([['sit',0,1-ease(u,.01,.27)],['chair_rise',length-1.09+f, ease(u,.01,.27)*(1-ease(u,.76,1))],['idle_breathing',f,ease(u,.76,1)]]);
    }
    if(walking&&u>=.95){if(a)a.gesture='idle';else p.forcedAnim='idle';}
    (self?p.position:ch.object.position).copy(s.at(pos.x,pos.y,pos.z));ch.heading=s.heading+turn;
    if(self)p.heading=ch.heading;
    if(k==='kneel'&&ch.clipLength?.('kneel_down'))ch.pose([['kneel_down',.38+2.18*f]]);
    ch.update(0);pose.bind(ch);
    if(k==='rest'||k==='sneeze'){
      const dip=k==='rest' ? .66+.045*Math.sin(u*17):.52*Math.pow(Math.sin(u*2*Math.PI),6);
      bend(pose,ch,dip);
    }
    const head=pose.bones.head;
    if(head&&['glance','lookBack','catchUp','pause'].includes(k)){
      pose.remember(head);
      if(k==='lookBack')head.rotation.y+=.92*f;
      else head.rotation.x+=(k==='glance' ? .36*f:k==='catchUp'?-.31*ease(u,.68,.96):.025*Math.sin(u*3));
      head.updateWorldMatrix(false,true);
    }
    if(k==='point')pose.solve('r',false,s.at(pos.x+.38,y+.51*f,pos.z+.37*f),s.at(pos.x+.4,.91,pos.z));
    if(pocket){
      const target=s.at(.218,1.15+.16*(1-f),-.13-.28*(1-f));
      pose.solve('r',false,target,s.at(.46,.93,0));
      if(s.shared){s.shared.position.copy(s.root.worldToLocal(target));s.shared.rotation.set(.16,.27,.12);s.shared.visible=u<.94;}
    }
  };
}
