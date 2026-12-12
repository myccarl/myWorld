import {ContactPose} from './leisure_pose.js';
import {mailInsert} from './mail_staging.js';
import {releaseObject} from './weigh_room_cast.js';
import {beatClock} from './beat_clock.js';
import {storyBeats} from './story_beats.js';
import {V,group,surface} from './story_objects.js';
import {paperShot} from './story_papers.js';
import {benchShot,radioShot,meterShot,boxShot} from './story_workbench.js';
import {keysShot,teaShot,voteShot} from './story_table.js';
import {animalShot,canalShot,kiteShot} from './story_water.js';
import {bodyShot} from './story_motion.js';
import {getConfig} from '../config.js';

const rigs={body:bodyShot,paper:paperShot,bench:benchShot,radio:radioShot,animal:animalShot,
  meter:meterShot,box:boxShot,tea:teaShot,canal:canalShot,vote:voteShot,keys:keysShot,kite:kiteShot};

// Work in metres, relative to the live actor. The camera and hands use the
// same transform for landscape, portrait, a resumed scene and a mid-line skip.
export class StoryCloseup {
  constructor(context,act,seconds){
    Object.assign(this,context);
    this.act=act;this.kind=act.do;this.config=getConfig();
    this.pose=new ContactPose();this.hand=new ContactPose();
    const p=this.player,{rig,duration}=storyBeats[this.kind];
    this.duration=duration;
    this.saved={position:p.position.clone(),heading:p.heading,anim:p.forcedAnim,frozen:p.frozen,
      shot:this.follow.shot,look:this.follow.shotLook?.clone()};
    p.frozen=true;
    // The camera is sometimes at the listener's eye, inside the coat or
    // directly behind the cap. Keep the rig alive, but out of these inserts.
    this.hidePlayer=['animal','canal','radio','kite'].includes(rig);
    this.saved.visible=p.object.visible;
    if(this.hidePlayer)p.object.visible=false;
    this.root=group(this.world.scene);
    this.root.name='Story / '+this.kind;
    this.heading=p.heading;
    this.root.position.copy(p.position);this.root.rotation.y=p.heading;
    const table=!['body','animal','canal','kite'].includes(rig);
    if(rig!=='body')this.root.translateZ(-.51);
    this.table=table;
    if(table){
      this.root.position.y+=p.forcedAnim==='sit' ? .84:1.086;
      surface(this.root);
    }
    if(rig==='canal')this.root.position.y+=this.kind==='hook'||this.kind==='lantern'?1.43:.63;
    this.aim(.034,.38,.26,.46,.042);
    if(table && act.who!=='player'){
      // Reuse the actual mechanic's hands for the night inserts, even when
      // the listener is still standing on the other side of the workshop.
      const actor=this.cast.actors.get(act.who);
      this.useActor(actor);
      this.cast.gesture(actor.id,'idle',Infinity);
      p.object.visible=false;
    }
    this.animate=rigs[rig](this);
    this.elapsed=0;
    this.clock=beatClock(duration,seconds,()=>{
      this.restore();this.elapsed=duration;this.frame(0);
    },act.hold);
    this.frame(0);
  }
  useActor(a){
    this.actor=a;
    this.home={entry:a.entry,position:a.ch.object.position.clone(),heading:a.ch.heading,
      visible:a.ch.object.visible,mode:a.mode,target:a.target,gesture:a.gesture,until:a.gestureUntil};
    a.mode='static';a.target=null;
    this.cast.anticipate(a);
  }
  aim(x,y,z,width,height=0,depth=0,side=0){
    this.look=V(side,height,depth);this.offset=V(x,y,z);this.width=width;
  }
  at(x,y,z){return this.root.localToWorld(V(x,y,z));}
  touch(x,y,z,side='r'){
    this.hand.bind(this.actor?.ch??this.player.ch);
    const point=this.at(x,y,z),pole=this.at(side==='r' ? .39:-.39,-.06,.42);
    this.hand.pinchPaper(side,point,V(0,0,-1).applyQuaternion(this.root.quaternion),V(0,1,0),pole,1);
  }
  restore(){this.pose.reset();this.hand.reset();}
  frame(dt){
    this.dt=dt;
    this.elapsed=Math.min(this.duration,this.elapsed+this.clock.tick(dt));
    if(this.table&&this.actor){
      const ch=this.actor.ch;
      ch.object.position.copy(this.at(0,-1.086,.51));ch.heading=this.heading;ch.update(0);
    }
    this.animate(this.elapsed/this.duration);
    const f=this.follow;
    if(f.shot!==this.shot||!this.shot||this.aspect!==f.camera.aspect||this.kind.startsWith('kite')){
      this.aspect=f.camera.aspect;
      const aim=this.root.localToWorld(this.look.clone());
      // At phone widths mailInsert backs away from the table. Steepen that
      // ray first so it never travels through the reader's head.
      const offset=this.offset.clone();
      if(this.table && this.aspect<1 && this.kind!=='radio' && this.kind!=='screws' && this.kind!=='radioTap'){
        offset.x=Math.max(.08,offset.x);
        offset.z=Math.min(offset.z,offset.y*.34);
      }
      const eye=this.root.localToWorld(this.look.clone().add(offset));
      mailInsert(f,eye,aim,this.width);this.shot=f.shot;
    }
  }
  leave(){
    this.restore();
    // Mail props share their atlas with the existing postman sequence.
    if(this.shared){this.shared.removeFromParent();this.shared.geometry.dispose();if(this.privateMaterial)this.shared.material.dispose();}
    releaseObject(this.root);
    const p=this.player,h=this.saved,f=this.follow,a=this.actor;
    p.object.visible=h.visible;
    p.position.copy(h.position);p.heading=h.heading;p.frozen=h.frozen;p.forcedAnim=h.anim;
    if(a&&a.entry===this.home.entry){
      const o=this.home;
      a.mode=o.mode;a.target=o.target;a.gesture=o.gesture;a.gestureUntil=o.until;
      a.ch.object.position.copy(o.position);a.ch.heading=o.heading;a.ch.object.visible=o.visible;
    }
    if(f.shot===this.shot){
      f.clearShot();
      if(h.shot){f.shot=h.shot;f.camera.position.copy(h.shot.from);f.shotLook.copy(h.look);}
    }
  }
}
