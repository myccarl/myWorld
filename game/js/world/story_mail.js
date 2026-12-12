import * as T from 'three';
import { MailPerformance } from './mail_performance.js';
import { MailHandoff,mailShot } from './mail_staging.js';
import { sealedEnvelope,readingSheet,counterWireless } from './mail_props.js';
import { ContactPose } from './leisure_pose.js';

const v=()=>new T.Vector3();
const smooth=T.MathUtils.smoothstep;

// This staging listens to the chapter engine's existing nodes and subtitles.
// It never advances a line, sets a flag or changes the roaming mailbox.
export class StoryMail {
  constructor({world,player,cast,follow,audio}){
    Object.assign(this,{world,player,cast,follow,audio});
    this.face=new MailPerformance();this.handoff=new MailHandoff();
    this.npcHand=new ContactPose();this.playerHand=new ContactPose();
    this.forward=v();this.side=v();this.mid=v();this.eyes=v();this.flow=v();
  }

  props(){
    if(this.root)return;
    this.root=new T.Group();this.root.name='Chapter two · the letter';
    this.envelope=sealedEnvelope();this.page=readingSheet();this.wireless=counterWireless({shopFittings:true});
    this.wireless.position.set(10.795,1.246,7.125);
    this.root.add(this.envelope,this.page,this.wireless);this.world.scene.add(this.root);
  }

  enter(node,scene){
    const key=scene.id==='s02_town'&&['post_take','gletter1','gletter2'].find(k=>scene.nodes[k]===node);
    if(!key){this.leave();return;}
    const role=key==='post_take'?'postman':'granny';
    if(this.actor?.id!==role)this.leave();
    const a=this.cast.actors.get(role),p=this.player;
    if(!a?.ch.object.visible)return;
    this.props();this.root.visible=true;this.node=key;this.lineIndex=0;
    this.age=0;this.transferTime=0;this.cut='';
    if(!this.actor){
      this.actor=a;this.cast.anticipate(a);
      this.saved={entry:a.entry,mode:a.mode,target:a.target,homeHeading:a.homeHeading,
        heading:a.ch.heading,playerHeading:p.heading,frozen:p.frozen,anim:p.forcedAnim,
        position:p.position.clone(),respawn:p.respawnAt.clone(),yawTarget:this.follow.yawTarget};
      const feet=a.ch.object.position;
      this.forward.copy(p.position).sub(feet).setY(0);
      if(role==='granny'&&(this.forward.z>=-.1||this.forward.lengthSq()>12))this.forward.set(-.38,0,-.92);
      else if(this.forward.lengthSq()<.001)this.forward.set(-Math.sin(a.ch.heading),0,-Math.cos(a.ch.heading));
      this.forward.normalize();this.side.set(-this.forward.z,0,this.forward.x);
      if(this.side.z>0)this.side.negate();
      p.placeAt(v().copy(feet).addScaledVector(this.forward,.81));
      p.heading=Math.atan2(this.forward.x,this.forward.z);
      p.frozen=true;p.forcedAnim='idle';p.speed=0;
      a.mode='static';a.target=null;
      a.homeHeading=a.ch.heading=Math.atan2(-this.forward.x,-this.forward.z);
    }
    this.wireless.visible=role==='granny';
  }

  line(line,node){
    if(!this.actor)return;
    const index=node.say.indexOf(line);
    if(index>=0)this.lineIndex=index;
    if(this.node==='gletter2'&&index===3)this.transferTime=0;
    this.who=line[0];
  }

  restore(){
    this.face.restore();this.npcHand.reset();this.playerHand.reset();
  }

  leave(){
    if(!this.actor)return;
    this.restore();this.face.clear();this.root.visible=false;
    const a=this.actor,s=this.saved,p=this.player;
    if(a.entry===s.entry){a.mode=s.mode;a.target=s.target;a.homeHeading=s.homeHeading;a.ch.heading=s.heading;}
    p.position.copy(s.position);p.respawnAt.copy(s.respawn);p.heading=s.playerHeading;
    p.frozen=s.frozen;p.forcedAnim=s.anim;
    if(this.follow.shot===this.shot){this.follow.clearShot();this.follow.yawTarget=s.yawTarget;}
    this.actor=this.shot=this.node=null;
  }

  frame(dt){
    const a=this.actor;
    if(!a)return;
    const p=this.player,post=this.node==='post_take',returned=this.node==='gletter2';
    this.age+=dt;
    const i=this.lineIndex;
    const underRadio=returned&&i===3;
    const close=!post&&i>=2;
    const cut=underRadio?'wireless':close?'face':'hands';
    if(cut!==this.cut){
      this.cut=cut;
      if(underRadio){
        const aim=this.wireless.position.clone().add(new T.Vector3(-.07,.035,-.07));
        const eye=aim.clone().add(new T.Vector3(-.30,.31,-.65));
        this.follow.setShot(eye,aim);this.follow.camera.position.copy(eye);this.follow.shotLook.copy(aim);
      }else mailShot(this,a,this.forward,this.side,close);
      this.shot=this.follow.shot;
    }
    this.envelope.visible=!returned||underRadio;this.page.visible=returned&&!underRadio;
    const taking=post||returned;
    const paper=returned&&!underRadio?this.page:this.envelope;
    this.transferTime=Math.min(this.transferTime+dt,!post&&!returned&&i===0?.55:4);
    const time=post?Math.max(this.transferTime,i>0?2.05:0):
      returned?this.transferTime:Math.max(this.transferTime,i>=2?2.5:0);
    if(underRadio){
      paper.position.copy(this.wireless.position).add(new T.Vector3(-.135,.007,-.079-.23*(1-smooth(time,0,1.28))));
      paper.rotation.set(-Math.PI/2,0,-.21);
    }else{
      this.mid.copy(p.position).lerp(a.ch.object.position,.5);
      this.mid.y=Math.min(p.position.y,a.ch.object.position.y)+(taking?1.17:1.10);
      this.flow.copy(this.forward).multiplyScalar(taking?1:-1);
      this.handoff.pose(paper,this.mid,this.flow,taking?a.ch:p.ch,taking?p.ch:a.ch,
        taking?this.npcHand:this.playerHand,taking?this.playerHand:this.npcHand,time,taking,taking?.31:.38);
    }
    this.eyes.copy(p.position);this.eyes.y+=1.60;
    const read=post?.35*(1-smooth(time,1,2)):returned?(i<2?.32:0):
      i>=3?(i===3?.40:0):smooth(time,.6,2.3);
    this.face.apply(a.ch,{role:a.id,dt,listener:this.eyes,paper:paper.position,reading:read,
      warmth:returned?.8:post?.26:i===4?.48:.08,grip:!post&&!returned?smooth(time,.65,1.8):0,
      squint:!post&&!returned&&i>0&&i<3?smooth(time,1.0,2.4):0,
      emotion:this.who===a.def.speaker?this.world.film.emotion:null,opening:this.who===a.def.speaker?(this.audio.voiceHandle?.opening?.()??0):0});
    this.eyes.copy(a.ch.object.position);this.eyes.y+=a.def.height*.93;
    this.face.apply(p.ch,{role:'player',dt,listener:this.eyes,paper:paper.position,
      emotion:this.who==='me'?this.world.film.emotion:null,opening:this.who==='me'?(this.audio.voiceHandle?.opening?.()??0):0,
      reading:returned&&i<2?1:post?.32:.12});
  }
}
