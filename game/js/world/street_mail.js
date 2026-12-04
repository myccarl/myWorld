import * as T from 'three';
import { ContactPose } from './leisure_pose.js';
import { MailPerformance } from './mail_performance.js';
import { MailHandoff,mailShot,mailInsert } from './mail_staging.js';
import { sealedEnvelope, openedLetter, counterWireless, counterBlotter } from './mail_props.js';

const V=(x=0,y=0,z=0)=>new T.Vector3(x,y,z);
const flat=(a,b)=>Math.hypot(a.x-b.x,a.z-b.z);
const smooth=(x,lo,hi)=>T.MathUtils.smootherstep(x,lo,hi);
const COUNTER=V(10.46,1.243,7.09), PAPER=V(10.29,1.25,6.98);
const EXCHANGE=1.85;

export class StreetMail {
  constructor(root,cast,speech) {
    this.speech=speech;
    this.cast=cast;this.pose=new ContactPose();
    this.letter=sealedEnvelope();
    this.opened=openedLetter();
    this.opened.position.copy(PAPER);this.opened.position.y-=.0075;this.opened.rotation.y=Math.PI;
    const wireless=counterWireless({shopFittings:true});wireless.position.copy(COUNTER).add(V(.335,.003,.035));
    const blotter=counterBlotter();blotter.position.copy(PAPER).add(V(-.025,-.005,-.06));
    root.add(blotter,wireless,this.letter,this.opened);
    this.invited=false;this.actor=null;this.exchange=null;this.staged=false;this.approachTime=0;
    this.dir=V();this.side=V();this.mid=V();this.target=V();
    this.performance=new MailPerformance();this.handoff=new MailHandoff();
    this.facing=V();this.flow=V();this.listener=V();
  }
  state(v){return v.letterDeliveredDay!==null?(v.day>v.letterDeliveredDay?'opened':'delivered'):v.carryingLetter?'carrying':'offer';}
  speaker(v){return this.cast.actors.get(this.state(v)==='offer'?'postman':'granny');}
  near(l,range){
    const a=this.speaker(l.vitals),p=l.player.position;
    return a?.ch.object.visible&&Math.abs(a.ch.object.position.y-p.y)<1.6&&flat(a.ch.object.position,p)<=range;
  }
  label(v){return {offer:'接过信',carrying:'交给玛莎太太',delivered:'和玛莎太太聊',opened:'看信'}[this.state(v)];}
  say(who,line,time){this.speech.show(this,who,line,time,5.5);}
  isSpeaking(){
    const line=this.speech.current;
    return line?.owner===this&&(line.waiting||line.playing);
  }
  playFace(l,actor,role,dt,reading,warmth,grip=0){
    this.listener.copy(l.player.position);this.listener.y+=1.62;
    const speaker=this.speech.current?.label;
    const talking=this.isSpeaking()&&speaker===(role==='granny'?'玛莎太太':'邮递员');
    this.performance.apply(actor?.ch,{role,dt,grip,listener:this.listener,
      paper:l.action==='readMail'?this.opened.position:this.letter.position,reading,warmth,
      opening:talking?(l.audio.voiceHandle?.opening?.()??0):0});
  }
  intro(l){
    this.previewRoute=true;
    const state=this.state(l.vitals);
    if(state==='delivered'||state==='opened'){
      l.player.placeAt(V(12.12,0,4.20));l.player.heading=l.follow.yaw=Math.PI;return;
    }
    l.visit('bike');l.interact();
    const b=l.rides.bike.root;b.position.set(state==='offer'?-16:0,.025,-.8);b.rotation.set(0,-Math.PI/2,0);
    l.player.placeAt(b.position);l.player.heading=l.follow.yaw=-Math.PI/2;
  }
  rehearsalCameras(camera){
    const cameras=[];
    for(const id of ['postman','granny']){
      const actor=this.cast.actors.get(id);
      if(!actor?.ch.object.visible)continue;
      const at=actor.ch.object.position;
      const view=camera.clone();
      view.position.copy(at).add(V(1.24,1.48,-1.02));
      view.lookAt(at.x,at.y+1.25,at.z);view.updateMatrixWorld();cameras.push(view);
    }
    return cameras;
  }
  begin(l){
    if(l.action||!this.near(l,l.ride==='bike'?4.5:3))return;
    if(l.ride){
      if(l.ride!=='bike')return;
      if(Math.abs(l.speed)>.9){l.ui.toast('先刹稳车，再交接信件');return;}
      l.interact();if(l.ride)return;
    }
    const state=this.state(l.vitals),a=this.speaker(l.vitals);
    if(state==='delivered'||state==='opened'){
      if(state==='delivered'){this.say('玛莎太太','信我收好了。待会儿找出眼镜，再慢慢读。',l.time);return;}
      const when=l.vitals.day-l.vitals.letterDeliveredDay===1?'昨天':'上回';
      this.returnWords=when+'是你骑车捎来的信呀。孩子说圣诞前回来，在外头买的土豆饼，两面都不焦，他反倒吃不惯。';
      const firstRead=l.vitals.remember('mailRead');
      if(l.dayTrip && l.vitals.coastTrip==='visit')l.advanceTrip('done');
      else if(firstRead)l.save();
      l.action='readMail';l.actionTime=0;l.player.speed=0;l.previousYaw=l.follow.yaw;l.actionCameraMoved=false;
      this.closeShot=false;
      mailInsert(l.follow,V(10.24,2.11,6.05),V(10.50,1.405,7.04),1.04);return;
    }
    this.actor=a;
    this.route={mode:a.mode,target:a.target?.clone()||null,home:a.home.clone(),heading:a.homeHeading,anim:a.anchorAnim};
    a.mode='static';a.target=null;a.anchorAnim='idle';a.talkUntil=0;
    const p=l.player, ap=a.ch.object.position;
    this.dir.copy(ap).sub(p.position).setY(0);
    if(this.dir.lengthSq()<.001)this.dir.set(0,0,1);
    this.dir.normalize();this.side.set(-this.dir.z,0,this.dir.x);
    this.stand=ap.clone().addScaledVector(this.dir,-.79);
    a.homeHeading=Math.atan2(this.dir.x,this.dir.z);
    this.exchange=state==='offer'?'takeMail':'giveMail';this.committed=false;this.replyAt=null;this.closeShot=false;this.addressShot=false;
    l.action=this.exchange;l.actionTime=0;p.speed=0;l.previousYaw=l.follow.yaw;l.actionCameraMoved=false;
    this.say(state==='offer'?'邮递员':'玛莎太太',state==='offer'?'你去旧街东头吗？这封是玛莎太太的，帮我捎一下。':'给我的？来，让我瞧瞧信封上的字。',l.time);
  }
  cancel(l){
    this.performance.clear();this.speech.clear(this);
    if(l.action==='readMail'){l.follow.clearShot();return;}
    if(!this.actor)return;
    const a=this.actor,r=this.route;
    a.mode=r.mode;a.target=r.target;a.home.copy(r.home);a.homeHeading=r.heading;a.anchorAnim=r.anim;
    this.pose.reset();this.actor=null;this.exchange=null;this.staged=false;this.approachTime=0;l.follow.clearShot();
  }
  perform(l,dt,colliders){
    if(l.action==='readMail'){
      const t=l.actionTime+=dt;
      const actor=this.cast.actors.get('granny');
      if(!actor)return l.cancelAction();
      if(t>1.9&&!this.closeShot){
        this.closeShot=true;
        this.say('玛莎太太',this.returnWords,l.time);
        this.facing.copy(l.player.position).sub(actor.ch.object.position).setY(0).normalize();
        this.side.set(-this.facing.z,0,this.facing.x);
        mailShot(l,actor,this.facing,this.side,true);
      }
      this.playFace(l,actor,'granny',dt,1-smooth(t,1.7,2.8),.85);
      if(t>5.5&&!this.isSpeaking())l.cancelAction();
      return;
    }
    const a=this.actor,p=l.player;
    if(!a)return l.cancelAction();
    const ap=a.ch.object.position;
    const gap=flat(p.position,this.stand);
    if(gap>.055 && !this.staged){
      this.target.copy(this.stand).sub(p.position).setY(0).setLength(Math.min(gap,dt*2.0));
      p.tryMove(this.target.x,this.target.z,dt,colliders);
      p.heading=Math.atan2(-this.dir.x,-this.dir.z);p.ch.heading=p.heading;p.ch.play('walk');p.ch.update(dt);
      this.approachTime=(this.approachTime||0)+dt;
      if(this.approachTime>2){l.cancelAction();l.ui.toast('绕到跟前再递信');}
      return;
    }
    if(!this.staged){
      this.staged=true;
      p.heading=Math.atan2(-this.dir.x,-this.dir.z);a.ch.heading=a.homeHeading;
      this.mid.copy(p.position).lerp(ap,.5);this.mid.y=ap.y+(this.exchange==='takeMail'?1.18:1.09);
      this.facing.copy(this.dir).negate();
      if(this.side.z>0)this.side.negate();
      mailShot(l,a,this.facing,this.side);
      this.mid.addScaledVector(this.side,.105);
    }
    const t=l.actionTime+=dt, taking=this.exchange==='takeMail';
    p.ch.heading=p.heading;p.ch.play('idle');p.ch.update(dt);
    const giver=taking?a.ch:p.ch, taker=taking?p.ch:a.ch;
    const gp=taking?this.pose:l.pose,rp=taking?l.pose:this.pose;
    this.flow.copy(this.dir).multiplyScalar(taking?-1:1);
    this.handoff.pose(this.letter,this.mid,this.flow,giver,taker,gp,rp,t,taking);
    if(!taking&&t>=3.25&&!this.addressShot){
      // Follow her eyes to the handwriting only once both hands have taken
      // the weight. The height and angle expose the address to the reader.
      this.addressShot=true;
      const look=this.letter.position.clone();
      const eye=look.clone().addScaledVector(this.flow,.36).addScaledVector(this.side,.28);
      eye.y+=.29;
      mailInsert(l.follow,eye,look,.36);
    }
    if(t>=EXCHANGE&&!this.committed){
      this.committed=true;
      l.vitals.remember(taking?'mailTake':'mailGive');
      l.vitals.carryingLetter=taking;
      if(!taking)l.vitals.letterDeliveredDay=l.vitals.day;
      l.save();
    }
    if(this.committed && this.replyAt===null && t>(taking?2.25:4.45) && !this.isSpeaking()){
      this.replyAt=t;
      this.say(taking?'邮递员':'玛莎太太',taking?'谢了！顺着旧街走，条纹雨棚底下就是她的店。':'这字一笔一画的……是那孩子。谢谢你给我送来。',l.time);
    }
    if(!taking && this.replyAt!==null && t-this.replyAt>.45 && !this.closeShot){
      this.closeShot=true;mailShot(l,a,this.facing,this.side,true);
    }
    const thanks=this.replyAt===null?0:smooth(t-this.replyAt,2.4,3.6);
    this.playFace(l,a,taking?'postman':'granny',dt,
      taking?.35*(1-smooth(t,1,2)):smooth(t,.7,2.65)*(1-thanks),taking?.25:.18+thanks*.75,
      taking?1-smooth(t,1.98,2.8):smooth(t,.58,1.6));
    this.listener.copy(ap);this.listener.y+=(a.def?.height||1.55)*.93;
    this.performance.apply(p.ch,{role:'player',dt,listener:this.listener,paper:this.letter.position,
      reading:smooth(t,.15,.85)*(1-smooth(t,2.25,3.6)),grip:taking?smooth(t,.58,1.6):1-smooth(t,1.98,2.8)});
    if(this.replyAt!==null && t-this.replyAt>(taking?2.0:3.3) && !this.isSpeaking())l.cancelAction();
  }
  update(l,dt){
    const state=this.state(l.vitals),inTransfer=l.action==='takeMail'||l.action==='giveMail';
    this.opened.visible=state==='opened'&&!inTransfer;
    if(inTransfer&&this.staged)return;
    if(!inTransfer){this.staged=false;this.approachTime=0;}
    this.letter.visible=state==='offer'||state==='delivered';
    if(state==='offer'){
      const a=this.cast.actors.get('postman');
      this.letter.visible=!!a?.ch.object.visible;
      if(this.letter.visible){
        this.pose.bind(a.ch);
        const tip=this.pose.bones.index_02_r;
        const pos=tip?tip.getWorldPosition(this.target):a.ch.object.position.clone().add(V(.22,.89,0));
        this.letter.position.copy(pos);this.letter.position.y-=.044;
        this.letter.rotation.set(.20,a.ch.heading,1.06,'YXZ');
      }
      if(l.ride==='bike'&&this.near(l,8)&&!this.invited){
        this.say('邮递员','哎，骑车的！顺路去杂货店吗？我这儿有封信。',l.time);
        a.waitLeft=Math.max(a.waitLeft,3.5);this.cast.gesture('postman','wave',1.6,l.player.position);
        this.invited=true;
      }
      if(dt && this.isSpeaking() && this.near(l,8))this.playFace(l,a,'postman',dt,.05,.32);
      if(!this.near(l,13))this.invited=false;
    }else if(state==='delivered'){
      const a=this.cast.actors.get('granny');
      if(!a?.ch.object.visible){this.letter.visible=false;return;}
      if(flat(a.ch.object.position,l.player.position)>9){
        this.letter.visible=false;return;
      }
      this.handoff.hold(this.letter,a.ch,this.pose);
      this.playFace(l,a,'granny',dt,this.isSpeaking()?.08:.88,.62,1);
    }
  }
}

