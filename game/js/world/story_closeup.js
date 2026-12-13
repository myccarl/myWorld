import {ContactPose} from './leisure_pose.js';
import {mailInsert} from './mail_staging.js';
import {releaseObject} from './weigh_room_cast.js';
import {beatClock} from './beat_clock.js';
import {storyBeats} from './story_beats.js';
import {finishProps} from './scene_finishes.js';
import {brass,iron,wood,V,group,surface} from './story_objects.js';
import {paperShot} from './story_papers.js';
import {benchShot,radioShot,meterShot,boxShot} from './story_workbench.js';
import {keysShot,teaShot,teaService,voteShot} from './story_table.js';
import {animalShot,canalShot,kiteShot} from './story_water.js';
import {recoveryShot} from './story_recovery.js';
import {witnessHands} from './story_witness.js';
import {bodyShot} from './story_motion.js';
import {getConfig} from '../config.js';

const rigs={recovery:recoveryShot,body:bodyShot,paper:paperShot,bench:benchShot,radio:radioShot,animal:animalShot,
  meter:meterShot,box:boxShot,tea:teaShot,canal:canalShot,vote:voteShot,keys:keysShot,kite:kiteShot};

// Build the actual first insert behind the chapter curtain. Its meshes
// stay detached until a scissored rehearsal or the first performed line.
export function setTeaTable(world,player){
  const root=group(world.scene);
  root.removeFromParent();
  root.position.copy(player.position);root.rotation.y=player.heading;
  root.translateZ(-.51);root.position.y+=1.086;
  surface(root);
  const service=world.teaTable=teaService(root,'tea');
  finishProps(world,root,brass,iron,wood);
  return service;
}

export function clearTeaTable(world){
  if(world.teaTable)releaseObject(world.teaTable.root);
  world.teaTable=null;
}

// Work in metres, relative to the live actor. The camera and hands use the
// same transform for landscape, portrait, a resumed scene and a mid-line skip.
export class StoryCloseup {
  constructor(context,act,seconds){
    Object.assign(this,context);
    this.act=act;this.kind=act.do;this.config=getConfig();
    this.gripPoint=V();this.gripPole=V();this.gripNormal=V();this.gripUp=V(0,1,0);
    this.camAim=V();this.camEye=V();this.camOffset=V();this.spot=V();
    this.layers=[['',0,0],['idle_breathing',0,0]];
    this.pose=new ContactPose();this.hand=new ContactPose();
    const p=this.player,{rig,duration}=storyBeats[this.kind];
    this.sips=this.kind==='tea'&&this.world.storyDirector.scene?.id==='s08_night'&&this.world.storyDirector.key==='n1';
    this.duration=this.sips?Math.max(duration,Math.min(5.85,seconds-.6)):duration;
    this.saved={position:p.position.clone(),heading:p.heading,anim:p.forcedAnim,frozen:p.frozen,
      shot:this.follow.shot,look:this.follow.shotLook?.clone()};
    p.frozen=true;
    // The camera is sometimes at the listener's eye, inside the coat or
    // directly behind the cap. Keep the rig alive, but out of these inserts.
    this.hidePlayer=['animal','canal','radio','kite'].includes(rig);
    this.saved.visible=p.object.visible;
    if(this.hidePlayer)p.object.visible=false;
    if(this.sips&&this.world.teaTable){
      this.service=this.world.teaTable;this.world.teaTable=null;
      this.root=this.service.root;
      this.world.scene.add(this.root);
    }else this.root=group(this.world.scene);
    this.root.name='Story / '+this.kind;
    this.heading=p.heading;
    this.root.position.copy(p.position);this.root.rotation.y=p.heading;
    const table=!['body','animal','canal','kite'].includes(rig);
    if(rig!=='body')this.root.translateZ(rig==='tea'?-.35:-.51);
    this.table=table;
    if(table){
      this.root.position.y+=p.forcedAnim==='sit' ? .84:1.086;
      if(rig==='radio'&&this.shopScenes.kind==='shop'){
        // Face the open aisle. The original, player-relative ray ran inside the shelf.
        this.backRadio=this.shopScenes.radio;this.backRadio.visible=false;
        this.root.position.set(10.73,1.126,6.17);
        this.heading=this.root.rotation.y=Math.PI;
      }
      if(this.kind!=='rail'&&!this.service)surface(this.root);
      if(this.kind==='shiftCup'){
        const top=this.root.children.at(-1);
        top.scale.y=.61;top.position.z=.19;
      }
    }
    if(rig==='canal')this.root.position.y+=this.kind==='hook'||this.kind==='lantern'?1.43:.63;
    this.aim(.034,.38,.26,.46,.042);
    const author=['statement','signature'].includes(this.kind)?'peake':
      ['refill','returnDrink'].includes(this.kind)?'lawson':
      this.kind==='tea'&&this.shopScenes.id==='sister'&&this.shopScenes.active?'elsie':
      ['seal','putTool'].includes(this.kind)?'hero':act.who;
    if(table && author!=='player'){
      // Reuse the actual mechanic's hands for the night inserts, even when
      // the listener is still standing on the other side of the workshop.
      const actor=this.cast.actors.get(author);
      this.useActor(actor);
      this.cast.gesture(actor.id,'idle',Infinity);
      p.object.visible=false;
    }
    this.animate=this.kind==='glance'&&this.world.storyDirector.key==='clerk'?witnessHands(this):rigs[rig](this);
    if(table&&!this.service)finishProps(this.world,this.root,brass,iron,wood);
    // Someone else's hands: a camera over their shoulder sits inside the arm
    // reaching for the table. Look down from the side across the desk instead.
    if(this.actor&&table){
      if(rig==='tea')this.aim(.16,.33,.287,.615,.175,0,-.048);
      else this.aim(-.34,.50,.10,this.width+.06,this.look.y,this.look.z,this.look.x);
    }
    this.elapsed=0;
    this.clock=beatClock(this.duration,seconds,()=>{
      this.restore();this.elapsed=this.duration;this.frame(0);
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
    const point=this.root.localToWorld(this.gripPoint.set(x,y,z));
    const pole=this.root.localToWorld(this.gripPole.set(side==='r' ? .39:-.39,-.06,.42));
    return this.hand.pinchPaper(side,point,this.gripNormal.set(0,0,-1).applyQuaternion(this.root.quaternion),this.gripUp,pole,1);
  }
  restore(){this.pose.reset();this.hand.reset();}
  sampleTake(ch,key,mix){
    const layers=this.layers;
    layers[0][0]=key;layers[0][1]=layers[1][1]=this.elapsed;
    layers[0][2]=mix;layers[1][2]=1-mix;
    ch.pose?.(layers);
  }
  frame(dt){
    this.dt=dt;
    this.elapsed=Math.min(this.duration,this.elapsed+this.clock.tick(dt));
    if(this.table&&this.actor){
      const ch=this.actor.ch;
      ch.object.position.copy(this.root.localToWorld(this.spot.set(0,-1.086,storyBeats[this.kind].rig==='tea'?.34:.51)));ch.heading=this.heading;
      ch.object.visible=true;
      if(this.kind==='openBox'||this.kind==='closeBox')this.sampleTake(ch,this.kind==='openBox'?'lid_open':'lid_close',.32);
      if(storyBeats[this.kind].rig==='keys'&&ch.clipLength?.('type_keys')){
        const key=this.kind==='stopKeys'?'type_stop':this.kind==='restart'?'type_start':'type_keys';
        this.sampleTake(ch,key,.21);
      }
      if(this.actor.id==='peake')this.sampleTake(ch,'desk_write',.17);
      ch.update(0);
    }
    this.animate(this.elapsed/this.duration);
    const f=this.follow;
    if(f.shot!==this.shot||!this.shot||this.aspect!==f.camera.aspect||this.tracking||this.kind.startsWith('kite')){
      this.aspect=f.camera.aspect;
      const aim=this.root.localToWorld(this.camAim.copy(this.look));
      // At phone widths mailInsert backs away from the table. Steepen that
      // ray first so it never travels through the reader's head.
      const offset=this.camOffset.copy(this.offset);
      if(storyBeats[this.kind].rig==='tea'&&!this.actor&&(!this.sips||this.elapsed<this.duration*.39)){
        // Keep the eye on the table side of the pouring shoulder.
        if(this.aspect<1)offset.set(.47,.52,.025);else offset.set(.295,.455,.185);
        if(this.kind==='tea'){this.width=.548;aim.y+=.057;}
      }
      if(this.table && this.aspect<1 && storyBeats[this.kind].rig!=='tea' && this.kind!=='radio' && this.kind!=='screws' && this.kind!=='radioTap'){
        if(!this.actor)offset.x=Math.max(.08,offset.x);
        offset.z=Math.min(offset.z,offset.y*.34);
      }
      const eye=this.root.localToWorld(this.camEye.copy(this.look).add(offset));
      mailInsert(f,eye,aim,this.width,this.shot);this.shot=f.shot;
    }
  }
  leave(){
    this.restore();
    // Mail props share their atlas with the existing postman sequence.
    if(this.shared){this.shared.removeFromParent();this.shared.geometry.dispose();if(this.privateMaterial)this.shared.material.dispose();}
    if(this.witness){
      const o=this.witness,b=o.b;
      b.object.position.copy(o.position);b.object.visible=o.visible;b.heading=o.heading;b.play(o.clip||'idle',true);b.update(0);
    }
    if(this.backRadio)this.backRadio.visible=true;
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
