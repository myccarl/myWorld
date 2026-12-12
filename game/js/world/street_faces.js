import {Vector3} from 'three';
import {MailPerformance} from './mail_performance.js';
import {focusEyes} from './film.js';

// Apply once after all body and prop solvers. Dedicated inserts already
// own their readers' faces, including their grip and eye scan.
export class StreetFaces extends MailPerformance {
  constructor(world,player,cast,audio,mail,shop){
    super();
    Object.assign(this,{world,player,cast,audio,mail,shop});
    this.gaze=new Vector3();
    this.prop=new Vector3();
    this.options={role:'player',listener:this.gaze};
  }
  owns(layer,ch){
    return layer.posed.has(layer.rigs.get(ch));
  }
  direct(actor,listener,speaking,dt,prop){
    const ch=actor.ch;
    if(!ch.object.visible||this.owns(this.mail.face,ch)||this.owns(this.shop.face,ch))return;
    if(!listener||!focusEyes(listener.ch.object,this.gaze)){
      this.gaze.copy(ch.object.position);
      this.gaze.y+=(actor.def?.height||1.78)*.91;
      this.gaze.x-=Math.sin(ch.heading)*2;
      this.gaze.z-=Math.cos(ch.heading)*2;
    }
    const o=this.options;
    o.dt=dt;o.paper=prop;o.reading=prop?.86:0;
    o.emotion=speaking?this.world.film.emotion:null;
    o.opening=speaking?(this.audio.voiceHandle?.opening?.()??0):0;
    o.still=!prop&&['type','slump','crouch'].includes(ch.cur);
    this.apply(ch,o);
  }
  frame(dt,prop){
    const {film}=this.world;
    if(!film.who||this.world.storyStage||!this.world.foundry)return;
    const player=this.player;
    let speaking=film.who==='me'?player:null,other=null,dist=25;
    for(const a of this.cast.actors.values()){
      if(!(a.entry||a.onStage)||!a.ch.object.visible||a.def.kind==='cat')continue;
      if(a.def.speaker===film.who||a.id==='peake'&&film.who==='工价处书记员'||
         a.id==='carver'&&film.who==='守闸人')speaking=a;
      const d=a.ch.object.position.distanceToSquared(player.position);
      if(d<dist){other=a;dist=d;}
    }
    film.speaker=speaking;
    const paper=prop?prop.getWorldPosition(this.prop):null;
    this.direct(player,speaking&&speaking!==player?speaking:other,speaking===player,dt,paper);
    for(const a of this.cast.actors.values()){
      if(!(a.entry||a.onStage)||!a.ch.object.visible||a.def.kind==='cat')continue;
      if(a!==speaking&&a.ch.object.position.distanceToSquared(player.position)>36)continue;
      this.direct(a,speaking&&a!==speaking?speaking:player,a===speaking,dt,paper);
    }
  }
}
