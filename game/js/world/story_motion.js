import {joinery} from './street_surfaces.js';
import {batteryCase,carryCase,shoulderCase} from './story_battery.js';
import {getFlag} from '../state.js';
import * as T from 'three';
import {rescueShot} from './story_rescue.js';
import { MailHandoff } from './mail_staging.js';
import { sealedEnvelope } from './mail_props.js';
import { V, box, cyl, group, ease, brass, iron } from './story_objects.js';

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
  const k=s.kind,self=k==='takeLoad',ik=self?s.hand:s.pose;
  const walk=k==='ahead'||k==='slow'||k==='catchUp',left=!self&&(k==='carryLeft'||getFlag('brum_hero_hand')||getFlag('brum_let_drown'));
  const load=batteryCase(s.world,s.root),frame=group(s.root);
  const wrap=cyl(s.root,0x71624a,.052,.098);
  wrap.visible=k==='carryLeft';
  if(['setDown','rest','catchUp'].includes(k))s.aim(1.97,.64,1.78,1.86,.864,-.88);
  else if(left&&walk)s.aim(.84,.59,-2.36,1.71,.921,-1.03);
  else s.aim(1.54,.49,1.94,1.64,1.027,self?0:-.89);
  return u=>{
    const f=ease(u),z=self?0:walk?-.57-.92*(k==='slow'?1-(1-u)**2:f):-.92;
    const take=walk?'box_walk':'box_hold';
    if(ch.clipLength?.(take)){
      ch.pose([[take,(s.elapsed+.24)%ch.clipLength(take),walk?1:.64],['idle_breathing',s.elapsed,walk?0:.36]]);
      if(self)ch.update(0);
    }
    if(!self){
      ch.object.position.copy(s.at(0,0,z));
      ch.heading=s.heading+(walk?.14:left?Math.PI-.28:.65);ch.update(0);
    }
    frame.position.set(0,0,z);frame.rotation.y=ch.heading-s.heading;
    const down=k==='setDown'?ease(u,.207,.81):['takeLoad','liftLoad'].includes(k)?1-f:0;
    ik.bind(ch);
    // Keep both boots planted while the hips drop. Rotating the pelvis
    // without solving the legs would send the feet up behind him.
    const crouch=k==='setDown'&&down>0;
    const boots=crouch?['l','r'].map(a=>ik.bones['foot_'+a].getWorldQuaternion(new T.Quaternion())):null;
    if(crouch){
      ch.object.position.y-=.254*down;
      ch.object.updateMatrixWorld(true);
      bend(ik,ch,1.03*down);
    }else if(down)bend(ik,ch,1.12*down);
    const side=k==='switchLoad'?1-2*f:left?-1:1;
    if(k==='rest')bend(ik,ch,.38+.045*Math.sin(u*17));
    if(['rest','catchUp','ahead','slow','setDown'].includes(k))shoulderCase(ik,frame,load,side,down);
    else carryCase(ik,frame,load,side,walk?Math.sin(s.elapsed*6.38):0,down);
    if(crouch)for(const d of [-1,1]){
      const arm=d>0?'r':'l',ankle=ik.bones['foot_'+arm];
      const at=(x,y,z)=>frame.localToWorld(V(x,y,z));
      ik.solve(arm,true,at(.128*d,.09,d*.054),at(.19*d,.43,-.49));
      ik.orient(ankle,boots[(d+1)/2]);
      if(d!==side||down>=.91){
        const hand=ik.bones['hand_'+arm].getWorldPosition(V());
        const knee=ik.bones['calf_'+arm].getWorldPosition(V()).add(V(0,.137,0));
        ik.solve(arm,false,hand.lerp(knee,d!==side?down:ease(down,.91,1)),at(.39*d,.74,.12));
      }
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
  if(['carryLeft','liftLoad','takeLoad','switchLoad','slow','ahead','setDown','rest','catchUp'].includes(k))return loadShot(s,ch);
  const close=s.act.shot==='face',pocket=k==='pocket'||k==='pocketLetter';
  if(k==='pocketLetter'){s.shared=sealedEnvelope();s.root.add(s.shared);}
  const fixed=['glance','pause','kneel','lean','lookBack','point'].includes(k);
  const feet=fixed?s.root.worldToLocal(ch.object.getWorldPosition(V())):V(0,0,self?0:-1.22);
  const baseHeading=ch.heading-s.heading;
  if(k==='lean'&&a){
    // 离开杂货店时街头的演出可能还没刷新人物日程。把人物和电线杆一起摆在对话轴上。
    const pole=group(s.root,.18,0,-1.69);
    joinery(s.world).dress(cyl(pole,0x51341f,.112,3.8,0,1.9,0),'wood',0x9b7759);
    for(const y of [.59,1.51,1.83])cyl(pole,iron,.119,.039,0,y,0);
    box(pole,0xd4bea0,.126,.19,.021,0,1.72,.117);
    s.aim(.63,.08,1.07,.73,1.407,-1.47,.014);
    return u=>{
      ch.object.position.copy(s.at(-.135*ease(u,.13,.92),0,-1.46));
      ch.heading=s.heading+Math.PI-.17;
      const shift=ease(u,.15,.87);
      ch.pose([['idle_breathing',s.elapsed,1-shift*.45],['idle',s.elapsed,shift*.45]]);
      ch.update(0);
    };
  }
  const y=k==='kneel'?1.16:close?k==='lookBack'?1.23:1.49:pocket?1.12:1.07;
  if(k==='rise'){
    // Plant on the aisle side of the stool. Keep this landing on skip and
    // restore so the next reverse never cuts back to a leg inside the seat.
    s.saved.position.copy(s.at(.31,0,-.48));
    s.aim(.84,.26,2.61,1.93,1.08,-.23,-.19);
  }else if(fixed){
    const ang=baseHeading+(k==='lookBack'?-.92:.51),d=close ? .97:k==='kneel'?2.04:1.71;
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
    if(k==='sneeze'){
      const dip=.52*Math.pow(Math.sin(u*2*Math.PI),6);
      bend(pose,ch,dip);
    }
    const head=pose.bones.head;
    if(head&&['glance','lookBack','catchUp','pause'].includes(k)){
      pose.remember(head);
      if(k==='lookBack'){
        // 坐姿骨架的局部 Y 不是竖直轴。围绕世界竖直轴转向起身的玩家。
        const yaw=new T.Quaternion().setFromAxisAngle(V(0,1,0),-.79*ease(u,.06,.76));
        pose.orient(head,yaw.multiply(head.getWorldQuaternion(new T.Quaternion())));
      }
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
