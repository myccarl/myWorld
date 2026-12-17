import {delivery,speak} from './story_hands.js';
import {voiceOf} from '../voice.js';
import {audio} from '../audio/audio.js';
import * as T from 'three';
import {hearingProps,hearingRoom} from './story_hearing.js';
import {getFlag} from '../state.js';
import {quayProps} from './story_rescue.js';
import {stationProps,reverseWall} from './street_interiors.js';
import {witnessProp} from './story_witness.js';
import {cinema} from './cinema.js';
import {directionFor,cueLines} from './street_direction.js';
import {focusEyes} from './film.js';
import {ContactPose} from './leisure_pose.js';
import {satchel} from './satchel.js';
import {joinery} from './street_surfaces.js';
import {V,box,cyl,mesh,ring,label,group,cream,wood,brass,ease,cord} from './story_objects.js';
import {releaseObject} from './weigh_room_cast.js';

const bearing=(a,b)=>Math.atan2(a.x-b.x,a.z-b.z);
const up=V(0,1,0);
const missing=new Set(['brown','lawson','dan','peake','carver','victor','slater']);
const lens={stand:2.08,seated:2.18,chair:1.96,cuffs:.71,shoe:.68,animal:.64,run:2.4,pull:1.55,wide:1.75,close:.91,me:1.05,react:1.03,nod:1.13,away:1.67};
const gestures={entrance:'idle_breathing',argue:'talk_argue',boat:'rope_pull',reach:'give',call:'phone_hold',door:'door_exit',point:'point',repair:'repair_device',release:'turn_stand',worry:'look_nervous',pull:'rope_pull',run:'kite_back',nod:'nod_yes',react:'shake_no',away:'walk',news:'idle_breathing',bag:'pick_up',thread:'point'};
export class StreetDirector{
  constructor(context){
    Object.assign(this,context);
    this.poseLayers=[['idle_breathing',0,0],['',0,0]];
    this.ik=new ContactPose();this.otherHand=new ContactPose();
    this.look=V();this.eye=V();this.forward=V();this.side=V();this.axis=V();this.pole=V();this.point=V();
    this.ray=new T.Raycaster();this.direction=V();this.origins=new Map();
  }
  roster(scene,key,plan=directionFor(scene,key)){
    const n=scene.nodes[key];
    if(!n||n.fx3d?.weigh)return new Set();
    const needed=new Set(plan?[plan.partner,...plan.marks]:[]);
    if(n.system==='silence')needed.add('hero');
    for(const line of cueLines(n)){
      const act=line[2]?.act;
      if(act?.do==='statement'||act?.do==='signature')needed.add('peake');
      if(act?.who)needed.add(act.who);
    }
    if(needed.has('seated'))needed.add('lawson');
    if(needed.has('cuffs'))needed.add('victor');
    return needed;
  }
  prepare(scene,key,plan){
    const jobs=[];
    for(const id of this.roster(scene,key,plan)){
      const a=this.cast.actors.get(id);
      if(a?.def.model&&a.modelState!=='ready')jobs.push(this.cast.loadModel(a));
    }
    if(jobs.length)return Promise.all(jobs);
  }
  production(scene,key){
    if(scene.id==='s07_station'||scene.id==='s06_storm'&&key==='top')return 'hearing';
    if(scene.id==='s06_storm'&&['n1','jo_ferry','barge','barge_save','barge_leave','path','outer','sneeze','bridge','feel_the_rail'].includes(key))return 'canal';
  }
  loadSet(kind){
    if(this.set?.kind===kind)return this.set.promise;
    this.closeSet();
    const job=this.set={kind};
    job.promise=(kind==='hearing'?import('./hearing_stage.js'):import('./canal_stage.js')).then(m=>m.build(this.world)).then(stage=>{
      if(this.set!==job){stage.dispose();return;}
      return job.stage=stage;
    });
    return job.promise;
  }
  closeSet(){
    this.sequence=null;
    this.set?.stage?.dispose();this.set=null;
  }
  enter(node,scene){
    this.leave();
    if(this.hall&&scene.id!=='s07_station'){releaseObject(this.hall);this.hall=null;}
    const key=Object.keys(scene.nodes).find(k=>scene.nodes[k]===node);
    const plan=directionFor(scene,key);
    this.key=key;this.scene=scene;this.node=node;
    this.lines=cueLines(node);
    const kind=this.production(scene,key);
    if(kind)return this.loadSet(kind).then(stage=>{
      if(stage&&this.node===node&&this.set?.stage===stage)this.sequence=stage;
    },error=>{
      // A missing mesh on a partial/offline install must not lock a save.
      if(this.node!==node)return;
      console.warn('[演出] 使用原场景',error);
      this.closeSet();this.plan=plan;
      return this.prepare(scene,key,plan);
    });
    if(this.set&&!(scene.id==='s06_storm'&&this.set.kind==='canal'))this.closeSet();
    if(!plan)return this.prepare(scene,key);
    if(key==='barge_save'&&getFlag('brum_killed'))plan.partner='carver';
    if(['clerk','lawson','weeks_shot','weeks_hand','district','reckon','elsie_seen'].includes(key)||
       scene.id==='s05_warning'&&key==='n3'||key===scene.start)this.dip=.37;
    this.plan=plan;
    return this.prepare(scene,key,plan);
  }
  restore(){this.ik.reset();this.otherHand.reset();}
  finish(){
    this.restore();
    if(this.reverse){releaseObject(this.reverse);this.reverse=null;}
    if(this.stall){releaseObject(this.stall);this.stall=null;}
    if(this.deskHome){
      this.night.lights.setDeskFill(this.deskHome);this.deskHome=null;
    }
    if(this.walkHome){
      this.player.position.copy(this.walkHome.pos);this.player.heading=this.walkHome.heading;
      this.player.frozen=this.walkHome.frozen;this.player.forcedAnim=this.walkHome.anim;this.walkHome=null;
    }
    this.chair=null;
    if(this.bowler){releaseObject(this.bowler);this.bowler=null;this.actor.ch.setCapVisible?.(true);}
    if(this.prop){releaseObject(this.prop);this.prop=null;}
    for(const [a,s] of this.origins){
      a.onStage=false;
      if(a.entry!==s.entry)continue;
      a.ch.object.visible=s.visible;a.ch.object.position.copy(s.at);a.ch.heading=s.heading;
      a.ch.play(s.clip||'idle',true);a.ch.update(0);
    }
    this.origins.clear();
    if(this.follow.shot===this.shot&&this.shot)this.follow.clearShot();
    this.accent=null;this.supplement=this.nightView=null;
    this.shot=this.mark=this.actor=this.animate=null;
  }
  leave(){
    this.finish();this.currentNode=null;this.plan=null;this.sequence=null;
    if(this.hall)this.hall.visible=false;
    if(this.dip){this.dip=0;cinema.fade(0);}
  }
  line(line,node){
    this.finish();
    const speaker=line[0]==='me'?this.player:[...this.cast.actors.values()].find(a=>a.def.speaker===line[0]);
    if(speaker&&!line[2]?.act&&!this.sequence&&!this.world.storyStage){
      this.accent=delivery(this.lastBeats??=new Map(),speaker.id||'player',line[1],this.world.film.emotion,voiceOf(line[0],line[1])?.ms/1000||3,this.key==='wiring'||this.key==='radio2'&&node.say?.indexOf(line)===0?'indicate':null);
      this.accent.actor=speaker;
    }
    this.currentNode=node;this.index=this.node===node?this.lines.indexOf(line):-1;
    if(this.sequence&&this.index>=0){this.sequence.line(this.key,this.index,line);return;}
    // 调查点的选择框会先解除镜头。玩家念出选择时恢复反打，
    // 避免跟随镜头从螺丝特写穿过帽子回到肩后。
    if(!this.plan&&this.node===node&&node.hub&&line[0]==='me'&&this.scene.id==='s03_workbench')
      this.plan=directionFor(this.scene,this.key);
    if(!this.plan||this.node!==node)return;
    if(this.scene.id==='s07_station'){
      this.hall??=hearingRoom(this);
      this.hall.visible=!(this.key==='n3'&&this.index===0)&&!(this.key==='v_kill'&&this.index===3);
    }
    const mark=this.index<0&&line[0]==='me'?'me':this.plan.marks[this.index];
    if(!mark||mark==='-')return;
    if(mark==='desk'||mark==='lamp'){
      this.night.frame(true,mark==='desk'?'profile':'lamp');this.nightView=mark;this.age=0;return;
    }
    if(mark.startsWith('@')){
      const action=mark.slice(1);
      const who=action==='ledger'?'elsie':action==='rescue'?this.plan.partner:['palm','help','give'].includes(action)?'hero':'player';
      // 摊手用 Blender 里做好的那段（缠纱布的右手），没加载上时 narration 仍退回旧的修理间动作
      this.supplement={who,do:action,cover:action==='give',...(action==='palm'?{shot:'hands'}:{})};
      return;
    }
    const partner=this.cast.actors.get(mark)||this.cast.actors.get(this.plan.partner);
    if(!partner)return;
    this.mark=mark;this.actor=partner;this.who=line[0];this.age=0;
    this.subject=mark==='me'?this.player:partner;
    if(mark==='me'&&(this.scene.id==='s03_workbench'||this.key.startsWith('lawson')))
      this.reverse=reverseWall(this.world,this.player,this.key.startsWith('lawson'));
    this.gesture=gestures[mark]||'idle_breathing';
    this.restart=true;
  }
  // Existing activities retain their own blocking. Actors outside the
  // open-world timetable exist only for the duration of a scripted line.
  block(a){
    const ch=a.ch,p=this.player.position;
    if(!this.origins.has(a)){
      this.origins.set(a,{at:ch.object.position.clone(),heading:ch.heading,visible:ch.object.visible,clip:ch.cur,entry:a.entry});
      a.onStage=true;
      if(missing.has(a.id)||!a.entry||ch.object.position.distanceToSquared(p)>12&&!/^(fish|kid|kite)/.test(this.key)){
        const h=this.player.heading;
        ch.object.position.copy(p);
        ch.object.position.x-=Math.sin(h)*1.48;
        ch.object.position.z-=Math.cos(h)*1.48;
        this.cast.snapToGround(ch.object.position);
      }
      this.here=ch.object.position.clone();
      this.heading=this.here.distanceToSquared(p)>16?ch.heading:bearing(this.here,p);
    }
    ch.heading=this.heading;ch.object.position.copy(this.here);ch.object.visible=true;
    const t=this.age,gest=this.gesture;
    if(this.mark==='entrance'){
      // Ease into the door with the free shoulder. The walking clip's
      // forward root travel would carry the injured arm past the hinge.
      const push=ease(t,0,.49),step=ease(t,.5,1.44);
      const dz=.076*push+.312*step;
      ch.object.position.x-=Math.sin(ch.heading)*dz;ch.object.position.z-=Math.cos(ch.heading)*dz;
      ch.heading+=.46*(1-ease(t,.36,1.47));
    }
    if(this.mark==='away'){
      ch.heading+=1.65*ease(t,.02,.72);
      if(this.key==='elsie_seen')ch.heading=this.heading+1.23+.46*ease(t,0,.4);
      const d=Math.min(3,Math.max(0,t-.3))*.94;
      ch.object.position.x-=Math.sin(ch.heading)*d;ch.object.position.z-=Math.cos(ch.heading)*d;
    }
    if(ch.pose){
      const duration=ch.clipLength(gest),idle=ch.clipLength('idle_breathing')||1;
      const weight=this.mark==='away'?1:this.mark==='run'?1-ease(t,.47,.69):.72*(1-ease(t,duration*.66,duration));
      const sample=this.mark==='run'?Math.min(duration-.002,t):duration?(t+.02)%duration:0;
      const layers=this.poseLayers;
      layers[0][1]=(t+.31)%idle;layers[0][2]=1-weight;
      layers[1][0]=gest;layers[1][1]=sample;layers[1][2]=weight;
      ch.pose(layers);
    }
    ch.update(0);
    this.ik.bind(ch);
  }
  speech(ch,dt){
    const b=this.accent;
    if(!b||b.actor.ch!==ch||this.prop||this.stall||this.supplement||this.narration.cue||
       this.storyMail.actor||this.mark&&gestures[this.mark])return;
    return speak(b,b.t+dt,audio.voiceHandle?.opening?.()||0,dt);
  }
  streetProps(){
    const a=this.actor,mark=this.mark;
    if(mark==='entrance'){
      if(!this.stall){
        const door=this.stall=group(this.world.scene);
        door.position.copy(this.here);door.rotation.y=this.heading;
        door.translateX(-.48);door.translateZ(-.22);
        const {plank,dress}=joinery(this.world);
        plank(door,'oak',0x835337,.94,2.14,.056,.47,1.065,0);
        // Both sides come into view during the push.
        for(const z of [-1,1]){
          for(const [y,h] of [[.493,.71],[1.526,.874]]){
            plank(door,'wood',0x68402d,.738,h,.037,.47,y,z*.033,.008);
            for(const x of [.122,.818])plank(door,'oak',0x956044,.039,h,.027,x,y,z*.055);
            for(const d of [-1,1])plank(door,'oak',0x956044,.708,.041,.027,.47,y+d*(h-.041)/2,z*.055);
          }
          plank(door,'iron',0x554331,.064,.175,.012,.846,1.002,z*.032);
          dress(cyl(door,brass,.036,.056,.846,1.021,z*.065),'bronze',brass).rotation.x=Math.PI/2;
        }
        const sling=this.prop=group(this.world.scene);
        const fold=mesh(sling,new T.SphereGeometry(1,24,12),cream);
        dress(fold,'cloth',0xe8d8b9);
        for(let i=0;i<2;i++)plank(sling,'cloth',0xf3ddad,.043,1,.018,0,0,0,.006);
      }
      this.stall.rotation.y=this.heading+1.51*ease(this.age,.23,1.35);
      const b=this.ik.bones;
      if(b.lowerarm_r&&b.hand_r&&b.upperarm_l&&b.upperarm_r){
        const right=b.upperarm_r.getWorldPosition(this.side);
        const left=b.upperarm_l.getWorldPosition(this.axis);
        const front=this.forward.set(-Math.sin(a.ch.heading),0,-Math.cos(a.ch.heading));
        const wrist=this.point.lerpVectors(right,left,.67).addScaledVector(front,.235);
        wrist.y-=.198;
        const pole=this.pole.copy(right).addScaledVector(front,.134);pole.y-=.41;
        this.ik.solve('r',false,wrist,pole);
        const [fold,...straps]=this.prop.children;
        const elbow=b.lowerarm_r.getWorldPosition(this.pole);
        b.hand_r.getWorldPosition(wrist);
        fold.position.lerpVectors(elbow,wrist,.48);fold.position.y-=.019;
        fold.scale.set(.5*elbow.distanceTo(wrist)+.042,.078,.084);
        fold.quaternion.setFromUnitVectors(this.side.set(1,0,0),this.axis.subVectors(wrist,elbow).normalize());
        for(const [i,strap] of straps.entries()){
          const low=this.forward.lerpVectors(elbow,wrist,i ? .86 : .09);
          low.addScaledVector(this.axis.set(-Math.sin(a.ch.heading),0,-Math.cos(a.ch.heading)),.061);
          if(!i)low.addScaledVector(this.axis.set(Math.cos(a.ch.heading),0,-Math.sin(a.ch.heading)),.05);
          low.y-=.025;
          const high=(i?b.upperarm_l:b.upperarm_r).getWorldPosition(this.side);
          high.lerp((i?b.upperarm_r:b.upperarm_l).getWorldPosition(this.axis),i ? .21 : .08);high.y+=.076;
          high.addScaledVector(this.axis.set(-Math.sin(a.ch.heading),0,-Math.cos(a.ch.heading)),.066);
          strap.position.lerpVectors(low,high,.5);strap.scale.y=low.distanceTo(high);
          strap.quaternion.setFromUnitVectors(up,this.axis.subVectors(high,low).normalize());
        }
      }
      return;
    }
    if(this.scene.id==='s07_station'){
      if(mark==='call')stationProps(this);else hearingProps(this);
      return;
    }
    if(this.scene.id==='s06_storm'&&quayProps(this))return;
    if((this.scene.id==='s04_fix'||mark==='knock')&&stationProps(this))return;
    if(mark==='sill'||a.id==='peake'&&this.key==='clerk'){
      witnessProp(this);return;
    }
    if(a.id==='kid'&&this.key==='kid'&&this.ik.handFrames?.r){
      // Nell offers the line on its winding card: one edge between the
      // thumb and forefinger, the thread outside the palm.
      if(!this.prop){
        this.prop=group(this.world.scene);
        box(this.prop,0xc39c67,.125,.089,.006);
        for(let i=-3;i<=3;i++)box(this.prop,cream,.003,.091,.009,i*.006,0,0);
      }
      const root=this.prop,q=a.ch.object.getWorldQuaternion(new T.Quaternion());
      root.rotation.set(-.33,a.ch.heading,-.14,'YXZ');
      const p=a.ch.object.localToWorld(V(.19,1.04+.026*Math.sin(this.age*4),-.34));
      const pole=a.ch.object.localToWorld(V(.47,.69,.08));
      const pad=this.ik.pinchPaper('r',p,V(0,0,-1).applyQuaternion(q),V(0,1,0),pole);
      root.position.copy(pad).sub(V(.052,-.015,0).applyQuaternion(root.quaternion));
      return;
    }
    if(a.id==='brown'&&!this.stall){
      const stand=this.stall=group(this.world.scene);
      stand.position.copy(a.ch.object.position);stand.rotation.y=a.ch.heading;
      box(stand,wood,1.56,.07,.45,0,.92,-.42);
      for(const x of [-.61,.61])box(stand,0x4c3824,.065,.94,.068,x,.46,-.44);
      const sign=label(stand,'BREAD    •    4d.',.58,.126,'#614732','#f1e4c8',.36,.812,-.65);
      sign.rotation.set(0,Math.PI,0);
      for(let i=0;i<4;i++){
        const loaf=mesh(stand,new T.SphereGeometry(.084,16,9),0x99572b,.35+.14*(i%2),1,-.34-.18*Math.floor(i/2));
        loaf.scale.set(.76,.72,1.2);
      }
      const scale=group(stand,-.42,.97,-.4);
      cyl(scale,0x283831,.116,.048);
      cyl(scale,brass,.019,.172,0,.10,0);
      cyl(scale,brass,.14,.012,0,.186,0);ring(scale,brass,.138,.007,0,.193,0);
      box(stand,0x473121,.15,2.52,.11,-.66,1.26,.08);
      ring(stand,cream,.055,.003,-.66,1.56,.02).rotation.x=0;
    }
    if((a.id!=='lawson'||this.scene.id!=='s02_town')&&mark!=='thread'&&mark!=='bag')return;
    const bone=this.ik.bones;
    if(!bone?.hand_l)return;
    if(!this.prop){
      const root=this.prop=group(this.world.scene);
      if(a.id==='lawson'){
        const felt=joinery(this.world),hat=this.bowler=group(this.world.scene);
        a.ch.setCapVisible?.(false);
        const dome=mesh(hat,new T.SphereGeometry(.111,24,12,0,Math.PI*2,0,1.76),0x241e1b);
        dome.scale.set(.93,1.14,1.09);
        felt.dress(dome,'cloth',0x604e40);
        cyl(hat,0x30271f,.108,.031,0,-.003,0).scale.z=1.09;
        felt.dress(cyl(hat,0x3c302c,.138,.011,0,-.02,0),'cloth',0x4c4237).scale.z=1.12;
        box(root,cream,.21,.012,.32);
        label(root,'THE GAZETTE',.195,.044,'#c7bfad','#2e2a21',0,.007,-.116);
        for(const y of [-.007,.007]){
          for(let col=-1;col<=1;col++)for(let i=0;i<18;i++)box(root,0x514b42,.052,.001,.002,col*.063,y,-.067+i*.012);
        }
        const mast=label(root,'THE GAZETTE',.195,.044,'#c7bfad','#2e2a21',0,-.007,-.116);
        mast.rotation.x=Math.PI/2;
      }else if(mark==='bag'){
        satchel(this.world,root);
      }else box(root,0xa73729,.009,.15,.009,0,-.07,0);
    }
    const root=this.prop;
    if(mark==='bag')this.ik.shape('l','handle');
    if(a.id==='lawson'){
      const point=a.ch.object.localToWorld(this.point.set(-.18,1.174,-.36));
      this.ik.solve('l',false,point,a.ch.object.localToWorld(this.pole.set(-.41,.89,.02)));
      this.ik.shape('l','pinch');
    }
    bone.middle_02_l.getWorldPosition(root.position);
    root.rotation.set(a.id==='lawson'?-1.13:0,a.ch.heading,.14,'YXZ');
    if(a.id==='lawson')root.translateX(-.086);
    if(mark==='thread'){
      const point=bone.spine_03.getWorldPosition(this.point);
      this.axis.set(-Math.sin(a.ch.heading),0,-Math.cos(a.ch.heading));
      point.addScaledVector(this.axis,.12);point.y+=.10;
      this.pole.copy(a.ch.object.position);this.pole.y+=.83;this.pole.x+=.37;
      root.position.copy(this.ik.pinchPaper('l',point,this.axis,this.side.set(0,1,0),this.pole,ease(this.age,0,1.05)));
    }
  }
  // Pick a shoulder on the first frame and keep it through the take.
  chooseView(ch,dist){
    const p=this.look,ray=this.ray;
    if(this.mark==='seated'){
      const h=ch.heading+.65;
      this.direction.set(-Math.sin(h),.034,-Math.cos(h)).normalize();this.dist=dist;return;
    }
    if(this.mark==='entrance'){
      const h=this.heading-1.60;
      this.direction.set(-Math.sin(h),.034,-Math.cos(h)).normalize();this.dist=1.54;return;
    }
    if(this.mark==='knock'){
      const h=ch.heading+1.87;
      this.direction.set(-Math.sin(h),.04,-Math.cos(h));this.dist=1.38;return;
    }
    if(this.shopScenes.active&&this.shopScenes.kind==='doorstep'&&this.actor.id==='elsie'&&this.subject!==this.player){
      this.direction.set(-.39,.03,-.91).normalize();this.dist=Math.min(dist,1.61);return;
    }
    if(this.shopScenes.active&&this.shopScenes.kind==='shop'&&this.actor.id==='granny'&&this.subject!==this.player){
      this.direction.set(this.index%2?10.96:10.81,1.58,5.51).sub(p);
      this.dist=this.direction.length();this.direction.normalize();return;
    }
    if(this.shopScenes.active&&this.shopScenes.kind==='shop'&&this.actor.id==='elsie'&&this.subject!==this.player){
      this.direction.set(this.index%2?-.55:-.39,.06,-.83).normalize();
      this.dist=Math.min(dist,1.58);return;
    }
    let score=-Infinity;
    const sign=this.subject===this.player?-1:1;
    const flank=(this.index%2?.54:.71)*sign;
    for(const angle of [flank,flank*1.6,-flank,-flank*1.6,.18]){
      const h=ch.heading+angle,d=this.axis.set(-Math.sin(h),.038,-Math.cos(h)).normalize();
      ray.set(p,d);ray.far=dist+.15;
      const hit=this.player.ground.firstHit(ray);
      let len=hit?Math.max(.18,Math.min(dist,hit.distance-.12)):dist;
      let value=len-Math.abs(angle-flank)*.13;
      for(const actor of [this.player,...this.cast.actors.values()]){
        if(actor===this.subject||!actor.ch.object.visible)continue;
        const x=actor.ch.object.position.x-p.x,z=actor.ch.object.position.z-p.z;
        const proj=x*d.x+z*d.z;
        if(proj>0&&proj<len+.27&&Math.abs(z*d.x-x*d.z)<.41){value-=2;len=Math.max(.4,Math.min(len,proj-.37));}
      }
      if(value>score){this.direction.copy(d);this.dist=len;score=value;}
    }
  }
  frame(dt){
    if(this.dip>0){
      this.dip=Math.max(0,this.dip-dt);
      cinema.fade(.67*ease(this.dip,0,.37));
    }
    if(this.nightView==='lamp'&&(this.age+=dt)>=1.39){
      this.night.frame(true,'deskLight');this.nightView='deskLight';
    }
    if(!this.mark)return;
    // 斟茶样片在播：人和镜头都归它，说话的近景、手势这一句先不接手
    if(this.shopScenes.teaT!=null)return;
    // 门口坐着道歉那句：镜头归 ShopScenes 的侧面中景，不切你一个人的近景
    if(this.shopScenes.active&&this.shopScenes.id==='sister'&&this.subject===this.player)return;
    this.age+=dt;
    const a=this.actor,shop=this.shopScenes;
    if(this.mark==='oldStreet'){
      const f=this.follow;
      this.eye.set(11.86+ease(this.age,0,4)*.43,1.52,3.11);
      this.look.set(18.64,1.43,3.64);
      if(this.restart){
        f.setShot(this.eye,this.look);this.shot=f.shot;
        f.shotLook.copy(this.look);f.camera.position.copy(this.eye);this.restart=false;
      }
      this.shot.from.copy(this.eye);this.shot.to.copy(this.eye);return;
    }
    if(this.mark==='stroll'){
      const p=this.player;
      if(!this.walkHome)this.walkHome={pos:p.position.clone(),heading:p.heading,frozen:p.frozen,anim:p.forcedAnim};
      p.position.set(10.4+Math.min(3,this.age)*.85,.07,3.54);this.cast.snapToGround(p.position);
      p.frozen=true;p.forcedAnim=this.age<3?'walk':'idle';p.ch.heading=p.heading=-Math.PI/2;
      const cycle=p.ch.clipLength?.('walk');
      if(cycle&&this.age<3)p.ch.pose([['walk',this.age%cycle]]);else p.ch.play(p.forcedAnim,true);
      p.ch.update(0);
      this.eye.copy(p.position);this.eye.x+=2.21;this.eye.y+=1.49;this.eye.z-=1.55;
      this.look.copy(p.position);this.look.y+=1.21;
      if(this.restart){
        this.follow.setShot(this.eye,this.look);this.shot=this.follow.shot;
        this.follow.shotLook.copy(this.look);this.follow.camera.position.copy(this.eye);this.restart=false;
      }
      this.shot.look.copy(this.look);this.shot.from.copy(this.eye);this.shot.to.copy(this.eye);
      return;
    }
    if(this.mark==='animal'){
      this.look.copy(a.ch.object.position);this.look.y+=.19;
      this.eye.copy(this.look);this.eye.x+=.43;this.eye.y+=.16;this.eye.z+=.48;
      if(this.restart){this.follow.setShot(this.eye,this.look);this.shot=this.follow.shot;
        this.follow.shotLook.copy(this.look);this.follow.camera.position.copy(this.eye);this.restart=false;}
      return;
    }
    if(this.key==='kite_see2'&&a.mode==='goto')this.ik.bind(a.ch);
    else if(!shop.active||!a.entry||missing.has(a.id))this.block(a);
    else this.ik.bind(a.ch);
    this.streetProps();
    const ch=this.subject.ch,f=this.follow,cam=f.camera;
    if(!focusEyes(ch.object,this.look)){
      this.look.copy(ch.object.position);this.look.y+=(this.subject.def?.height||1.75)*.91;
    }
    if(this.scene.id==='s08_night'&&this.restart){
      const lights=this.night.lights;
      this.deskHome=lights.deskFill;
      const fill=this.look.clone();
      fill.x-=.92*Math.sin(ch.heading+.49);fill.z-=.92*Math.cos(ch.heading+.49);fill.y+=.36;
      if(this.mark==='entrance'){
        fill.copy(this.look).addScaledVector(this.axis.set(Math.cos(this.heading),0,-Math.sin(this.heading)),.86);
        fill.y+=.21;
      }
      lights.setDeskFill(fill);
    }
    const insert=this.prop&&['news','bag','thread','cap','sill','watch','cuffs'].includes(this.mark);
    if(this.mark==='seated'){
      this.look.copy(this.stall.localToWorld(this.point.set(-.37,1.29,.08)));
    }else if(this.mark==='shoe'){
      this.look.copy(ch.object.position);this.look.y+=.136;
      this.look.addScaledVector(this.axis.set(-Math.sin(ch.heading),0,-Math.cos(ch.heading)),.12);
    }else if(this.mark==='news'&&this.prop){
      this.look.lerp(this.prop.getWorldPosition(this.point),cam.aspect<1?.39:.44);
    }else if(insert){
      this.prop.getWorldPosition(this.look);
      if(this.mark==='bag')this.look.y-=.13;
    }
    else this.look.y-=this.mark==='chair'?.53:['wide','stand','seated'].includes(this.mark)?.22:.087;
    if(this.prop&&this.key==='kid'&&cam.aspect<1)
      this.look.lerp(this.prop.getWorldPosition(this.point),.46);
    if(this.restart||this.aspect!==cam.aspect){
      this.aspect=cam.aspect;
      this.chooseView(ch,(this.mark==='bag'?1.06:insert?.74:lens[this.mark]||1.17)*(cam.aspect<1?1.19:1));
      if(this.mark==='news'){
        const h=ch.heading-.74;
        this.direction.set(-Math.sin(h),.017,-Math.cos(h));
        this.dist=cam.aspect<1?1.86:2.13;
      }
    }
    this.eye.copy(this.look).addScaledVector(this.direction,this.dist*(1-.073*ease(this.age,.1,3.8)));
    this.eye.y+=insert?.29:.051;
    if(this.mark==='news'){
      this.eye.y-=.22;
      const head=this.ik.bones.head;
      if(head){
        this.ik.remember(head);
        const t=ease(this.age,.28,1.25);
        const turn=new T.Quaternion().setFromAxisAngle(up,-.68*t);
        this.ik.orient(head,turn.multiply(head.getWorldQuaternion(new T.Quaternion())));
        head.rotation.x-=.13*(1-t);
        head.updateWorldMatrix(false,true);
      }
    }
    if(this.mark==='watch'&&this.prop){
      if(cam.aspect<1)this.look.y+=.064;
      this.eye.copy(this.prop.localToWorld(this.point.set(-.178,cam.aspect<1?.61:.395,-.103)));
    }
    if(this.key==='elsie_seen'&&this.mark==='away'){
      const h=this.heading;
      this.eye.copy(this.here).add(this.point.set(1.54,1.415,-.82).applyAxisAngle(this.axis.set(0,1,0),h));
      this.look.y-=.40;
      if(!this.stall){
        const bin=this.stall=group(this.world.scene);
        bin.position.copy(this.eye);bin.rotation.y=h;
        // 从两根煤栈立柱之间目送她，人物沿街逐渐缩小。
        const {plank}=joinery(this.world);
        for(const z of [-.26,.70])plank(bin,'wood',0x634632,.24,2.47,.23,-.52,-.29,z);
        for(let j=0;j<5;j++)plank(bin,'oak',0x583f30,.18,.157,1.24,-.58,-.992+.16*j,.23);
      }
    }
    if(this.restart||this.shot!==f.shot){
      f.setShot(this.eye,this.look);this.shot=f.shot;
      cam.position.copy(this.eye);f.shotLook.copy(this.look);this.restart=false;
    }
    if(this.bowler&&focusEyes(ch.object,this.point)){
      this.bowler.position.copy(this.point).addScaledVector(this.axis.set(Math.sin(ch.heading),0,Math.cos(ch.heading)),.081);
      this.bowler.position.y+=.068;
      this.bowler.rotation.set(-.04,ch.heading,.012,'YXZ');
    }
    this.shot.from.copy(this.eye);this.shot.to.copy(this.eye);this.shot.look.copy(this.look);
  }
  seek(node,i,time){
    if(this.index!==i)return false;
    if(this.sequence)return this.sequence.seek(time);
    if(this.narration.seek(time)||this.nightView)return true;
    if(this.storyMail.actor){this.storyMail.age=this.storyMail.transferTime=time;return true;}
    if(this.key!==node&&!this.shopScenes.active)return false;
    this.age=time;this.restart=true;
    if(this.shopScenes.active)this.shopScenes.elapsed=time;
    return !!this.mark||this.shopScenes.active;
  }
}
