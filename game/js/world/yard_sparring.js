import * as T from 'three';
import { Humanoid, loadGltfCharacter } from './character.js';
import { ContactPose } from './leisure_pose.js';
import { getSetting } from '../state.js';
import { FightSpray } from './fight_blood.js';
import { YardRecovery, recoveryTime } from './yard_recovery.js';
import {YardGloves,loadGloves} from './yard_gloves.js';
import {YardMotion} from './yard_motion.js';
import {prepareMobileView} from './prepare_view.js';

const V=(x=0,y=0,z=0)=>new T.Vector3(x,y,z);
const clamp=T.MathUtils.clamp;
const flat=(a,b)=>Math.hypot(a.x-b.x,a.z-b.z);
const face=(a,b)=>Math.atan2(a.x-b.x,a.z-b.z);
const wrap=a=>Math.atan2(Math.sin(a),Math.cos(a));
const HEAVY_HOLD_MS=270;
// Reserve room for two simultaneous weight shifts. A punch moves the hips
// and leading boot, never the navigation root, so a combo cannot ratchet in.
const MIN_RANGE=.975, RANGE=.997;
const reach=u=>u<.25 ? -.13*Math.sin(u/.25*Math.PI)
  : u<.50 ? T.MathUtils.smootherstep(u,.25,.50) : 1-T.MathUtils.smootherstep(u,.54,1);
const punchLength=[.40,.45,.58];

// Glove positions come from the articulated hands, so mitts and contact
// feedback use the same pose on either player model.
class Boxer {
  constructor(parent,player,ground){
    this.ground=ground;
    this.pose=new ContactPose({chainOnly:true});
    this.mitts=new YardGloves(parent,player);
    this.motion=new YardMotion(this);
    this.gloves=this.mitts.meshes;
    this.target=V();this.pole=V();this.forward=V();this.right=V();this.hand=V();
    this.hipsRest=V();this.hip=null;this.feet=[V(),V()];
    this.goals=[V(),V()];this.stepStart=V();this.stepEnd=V();this.stepping=-1;this.feetReady=false;this.raiseTime=0;this.advance=0;
  }
  reset(){
    if(this.hip){this.hip.position.copy(this.hipsRest);this.hip=null;}
    this.mitts.hands.reset();this.pose.reset();
  }
  clear(){
    this.reset();
    this.motion.clear();
    this.feetReady=false;this.stepping=-1;this.raiseTime=0;
    for(const glove of this.gloves)glove.visible=false;
  }
  cover(pos,incoming,weight){
    // Follow the height of the incoming mitt. Use the already solved cuff
    // offset, keeping the defence on the near side of the impact plane.
    const hand=this.pose.bones.hand_l;
    if(!hand||weight<=0)return;
    const glove=this.gloves[0],along=this.target.copy(incoming).sub(pos).dot(this.forward);
    const across=clamp(this.target.dot(this.right),-.21,-.076);
    this.target.copy(pos).addScaledVector(this.forward,clamp(along-.129,.155,.342))
      .addScaledVector(this.right,across);
    this.target.y=incoming.y+.015;
    hand.getWorldPosition(this.hand);
    this.target.sub(glove.position).multiplyScalar(weight).add(this.hand);
    this.pole.copy(pos).addScaledVector(this.right,-.40);this.pole.y+=.88;
    this.pose.solve('l',false,this.target,this.pole);
    this.mitts.fit(0,'l',this.forward,this.right,0);
  }
  shuffle(dt,pos){
    for(let i=0;i<2;i++){
      const sign=i?1:-1,goal=this.goals[i].copy(pos)
        .addScaledVector(this.right,sign*.17).addScaledVector(this.forward,-sign*.145);
      goal.y+=.095;
      if(!this.feetReady)this.feet[i].copy(goal);
    }
    this.feetReady=true;
    if(this.stepping<0){
      const left=flat(this.goals[0],this.feet[0]),right=flat(this.goals[1],this.feet[1]);
      const gap=Math.max(left,right),i=left>right?0:1;
      if(gap<.135)return;
      this.stepping=i;this.stepAge=0;this.stepLength=gap>.32?.14:.22;
      this.stepStart.copy(this.feet[i]);
      this.stepEnd.copy(this.goals[i]).lerp(this.stepStart,-.40);
      const foot=this.stepEnd,g=this.ground.probe(foot.x,foot.z,pos.y+.48,.95);
      foot.y=(g?.y??pos.y)+.095;
    }
    const u=Math.min(1,(this.stepAge+=dt)/this.stepLength);
    const foot=this.feet[this.stepping].lerpVectors(this.stepStart,this.stepEnd,u*u*(3-2*u));
    foot.y+=.068*Math.sin(Math.PI*u);
    if(u===1)this.stepping=-1;
  }
  frame(dt,ch,pos,yaw,activeSide,extension,lean,heavy=false,planted=true,guard=0){
    this.pose.bind(ch);this.mitts.bind(ch);
    this.advance=planted?Math.max(0,extension)*(heavy?.088:.068):0;
    const raise=T.MathUtils.smoothstep(this.raiseTime=Math.min(.14,this.raiseTime+dt),0,.14);
    this.forward.set(-Math.sin(yaw),0,-Math.cos(yaw));
    this.right.set(Math.cos(yaw),0,-Math.sin(yaw));
    const {pelvis,foot_l,foot_r}=this.pose.bones;
    if(!planted){this.feetReady=false;this.stepping=-1;}
    if(planted && pelvis && foot_l && foot_r){
      this.shuffle(dt,pos);
      this.hip=pelvis;this.hipsRest.copy(pelvis.position);
      pelvis.getWorldPosition(this.target).addScaledVector(this.forward,this.advance);this.target.y-=(.075+.035*Math.max(0,lean))*raise;
      pelvis.parent.worldToLocal(this.target);pelvis.position.copy(this.target);
      pelvis.updateWorldMatrix(false,false);
      for(const [i,side] of ['l','r'].entries()){
        const sign=i?1:-1,foot=this.feet[i];
        this.pole.copy(foot).addScaledVector(this.forward,.45);this.pole.y+=.48;
        if(raise<1)(i?foot_r:foot_l).getWorldPosition(this.target).lerp(foot,raise);
        if(raise===1)this.target.copy(foot);
        if(!i&&this.advance){
          this.target.addScaledVector(this.forward,this.advance*1.35);
          this.target.y+=.022*Math.sin(this.advance*Math.PI/.089);
        }
        this.pose.solve(side,true,this.target,this.pole);
      }
    }
    const spine=this.pose.bones.spine_02;
    if(spine){
      this.pose.remember(spine);
      spine.rotateY(extension*(activeSide==='r'?-.24:.24)*(heavy?1.65:1));
      spine.rotateX(lean+.10*guard);
    }
    for(const [i,side] of ['l','r'].entries()){
      const sign=i?1:-1,ext=side===activeSide?extension:0,glove=this.gloves[i];
      this.target.copy(pos).addScaledVector(this.forward,.21+.50*ext)
        .addScaledVector(this.right,sign*(.19-.085*guard-.10*ext+(heavy?.15*Math.sin(ext*Math.PI):0)));this.target.y+=1.38+.17*guard+(heavy?.19:-.07)*ext;
      this.pole.copy(pos).addScaledVector(this.right,sign*.50);this.pole.y+=.92;
      const joint=this.pose.bones['hand_'+side];
      if(joint&&raise<1)this.target.lerp(joint.getWorldPosition(this.hand),1-raise);
      this.pose.solve(side,false,this.target,this.pole);
      if(joint){
        this.mitts.fit(i,side,this.forward,this.right,Math.max(0,ext));
      }else{
        const arm=i?ch.armR:ch.armL;
        if(arm)arm.rotation.x=1.0+.60*ext;
        glove.position.copy(this.target);
      }
      glove.visible=true;
    }
  }
}


function trainingBag(root,base){
  const timber=new T.MeshStandardMaterial({color:0x544638,roughness:.88});
  const leather=new T.MeshStandardMaterial({color:0x744c35,roughness:.78});
  const strap=new T.MeshStandardMaterial({color:0x332d29,roughness:.88});
  const stand=new T.Group();stand.position.copy(base);root.add(stand);
  const add=(parent,geo,material,x,y,z)=>{
    const m=new T.Mesh(geo,material);m.position.set(x,y,z);parent.add(m);return m;
  };
  add(stand,new T.BoxGeometry(.15,2.46,.17),timber,-.76,1.23,0);
  add(stand,new T.BoxGeometry(1.03,.15,.17),timber,-.37,2.38,0);
  add(stand,new T.BoxGeometry(.10,.68,.12),timber,-.53,2.11,0).rotation.z=-.76;
  const pivot=new T.Group();pivot.position.y=2.30;stand.add(pivot);
  add(pivot,new T.CylinderGeometry(.02,.026,.34,6),strap,0,-.17,0);
  add(pivot,new T.CylinderGeometry(.16,.205,.15,16),leather,0,-.405,0);
  add(pivot,new T.CylinderGeometry(.205,.195,.82,16),leather,0,-.89,0);
  add(pivot,new T.CylinderGeometry(.195,.15,.12,16),leather,0,-1.36,0);
  for(const y of [-.56,-1.25])add(pivot,new T.CylinderGeometry(.208,.208,.046,16),strap,0,y,0);
  return {stand,pivot};
}

export class YardSparring {
  constructor(l){
    this.l=l;
    this.home=V(-13,0,16);this.home.y=l.player.ground.probe(-13,16,2)?.y??0;
    this.root=new T.Group();l.root.add(this.root);
    this.bagBase=this.home.clone().add(V(-3.1,0,.55));
    this.bagBase.y=l.player.ground.probe(this.bagBase.x,this.bagBase.z,2)?.y??this.home.y;
    this.bag=trainingBag(this.root,this.bagBase);
    this.swing=new T.Vector2();this.swingSpeed=new T.Vector2();this.bagCentre=V();
    this.rear=new T.Box3().setFromCenterAndSize(this.bagBase.clone().add(V(-.76,1.2,0)),V(.16,2.4,.18));
    this.bagBounds=new T.Box3();
    this.playerBoxer=new Boxer(this.root,true,l.player.ground);
    this.opponentBoxer=new Boxer(this.root,false,l.player.ground);
    this.partner=new Humanoid({height:1.76,colors:{top:0x5b5248,bottom:0x302f2c}});
    this.root.add(this.partner.object);this.partner.object.position.copy(this.home);
    this.partner.object.visible=false;
    this.body=new T.Box3();this.bodySize=V(.37,1.62,.37);
    this.target=V();this.direction=V();this.dodgeVector=V();this.push=V();
    this.playerPush=V();this.lastPlayerPos=V();
    this.chalkOrigin=V();this.chalkLife=0;
    const specks=new Float32Array([-.05,.01,.01,.03,.05,-.03,.04,-.01,.04,-.02,.08,-.02,.01,.025,.055,-.055,.041,-.043]);
    const cloud=new T.BufferGeometry();cloud.setAttribute('position',new T.BufferAttribute(specks,3));
    this.chalk=new T.Points(cloud,new T.PointsMaterial({color:0xd8c8a5,size:.023,transparent:true,depthWrite:false}));
    this.chalk.visible=false;this.root.add(this.chalk);
    this.spray=new FightSpray(this.root);
    this.recovery=new YardRecovery();this.fall=null;
    this.controls=document.querySelector('#fightControls');
    this.blockButton=this.controls.querySelector('[data-fight=block]');
    this.leave();this.notice='';this.until=0;
    for(const b of this.controls.querySelectorAll('button')){
      b.addEventListener('pointerdown',e=>{
        e.preventDefault();e.stopPropagation();
        if(b===this.blockButton){
          if(this.startBlock(e.pointerId))b.setPointerCapture(e.pointerId);
          return;
        }
        if(b.dataset.fight!=='strike'){this.command(b.dataset.fight);return;}
        if(this.pressId!=null)return;
        b.setPointerCapture(e.pointerId);this.pressId=e.pointerId;this.held=false;this.pressAt=e.timeStamp;
        this.pressTimer=setTimeout(()=>{this.held=true;this.command('heavy');},HEAVY_HOLD_MS);
      });
      b.addEventListener('pointerup',e=>{
        if(b===this.blockButton){this.releaseBlock(e.pointerId);return;}
        if(this.pressId!==e.pointerId)return;
        // Under load the release may be delivered before the long-press timer.
        const fired=this.held,long=e.timeStamp-this.pressAt>=HEAVY_HOLD_MS;
        this.cancelPress();if(!fired)this.command(long?'heavy':'strike');
      });
      for(const ev of ['pointercancel','lostpointercapture'])b.addEventListener(ev,e=>{
        if(b===this.blockButton)this.releaseBlock(e.pointerId);
        if(this.pressId===e.pointerId)this.cancelPress();
      });
      b.addEventListener('click',e=>{
        if(e.detail)return;
        if(b===this.blockButton){
          if(this.blockInput==='toggle')this.releaseBlock('toggle');else this.startBlock('toggle');
        }else this.command(b.dataset.fight);
      });
    }
  }
  cancelPress(){clearTimeout(this.pressTimer);this.pressId=null;this.held=false;}
  interruptInput(){this.cancelPress();this.releaseBlock();this.queued=false;}
  startBlock(input){
    if(!this.ready()||!this.duel||this.fall||this.winDelay>0||this.blockInput!=null||this.dodge>0||this.stagger>.06)return false;
    if(this.strike && this.strike.t<this.strike.duration*.68)return false;
    this.cancelPress();this.queued=false;this.strike=null;this.blockInput=input;
    this.blockAt=this.l.time>=this.parryReadyAt?this.l.time:-Infinity;
    this.parryReadyAt=this.l.time+.42;
    this.blockButton.setAttribute('aria-pressed','true');return true;
  }
  releaseBlock(input){
    if(input!==undefined && input!==this.blockInput)return;
    this.blockInput=null;this.blockAt=-Infinity;
    this.blockButton.setAttribute('aria-pressed','false');
  }
  recoveryControls(down){
    for(const b of this.controls.querySelectorAll('[data-fight]:not([data-fight="leave"])'))b.disabled=down;
  }
  clearFall(){
    if(!this.duel&&this.fall?.attack)this.opponentBoxer.clear();
    this.recovery.reset();this.fall=null;this.push.set(0,0,0);this.playerPush.set(0,0,0);
    this.l.follow.fightFocusDrop=0;
    if(this.l.follow.bout)this.l.follow.bout.fall=null;
    this.recoveryControls(false);
  }
  glovesReady(){
    return this.gloveRequest??=loadGloves(this.playerBoxer,this.opponentBoxer).catch(e=>{
      this.gloveRequest=null;console.warn('[货场]',e);
    });
  }
  load(){
    if(this.request)return this.request;
    return this.request=Promise.all([this.glovesReady(),loadGltfCharacter('assets/characters/rb_work_dan.glb',{height:1.76,castShadow:this.l.world.castsShadow('player'),fightWear:true,world:this.l.world})]).then(([,ch])=>{
      ch.object.position.copy(this.partner.object.position);ch.heading=this.partner.heading;
      ch.object.visible=this.partner.object.visible;
      this.opponentBoxer.clear();this.root.remove(this.partner.object);this.partner=ch;this.root.add(ch.object);
    }).catch(e=>{console.warn('[货场]',e);this.request=null;this.retryAt=this.l.time+30;});
  }
  warmView(roots=[],textures=[],ambientEffects=[]){
    if(this.warming)return this.warming;
    this.warmMood=this.l.lighting.name;
    return this.warming=this.prepareBout(roots,textures,ambientEffects).catch(e=>{
      console.warn('[货场] 预编译不可用，继续常规渲染',e);
    }).finally(()=>{this.warming=null;});
  }
  async prepareBout(roots,textures,ambientEffects){
    const {world,player,cast}=this.l;
    const camera=world.camera.clone(),p=player.position;
    const yaw=face(p,this.partner.object.position)+Math.PI/2;
    const aim=p.clone().add(V(0,1.4,0));
    camera.position.copy(aim).add(V(Math.sin(yaw)*3.35,.6,Math.cos(yaw)*3.35));
    camera.fov+=16;camera.updateProjectionMatrix();camera.lookAt(aim);camera.updateMatrixWorld();
    const frustum=new T.Frustum().setFromProjectionMatrix(new T.Matrix4().multiplyMatrices(camera.projectionMatrix,camera.matrixWorldInverse));
    const [,residents]=await Promise.all([this.load(),cast.prepareResidents(p,[frustum])]);
    this.playerBoxer.pose.bind(player.ch);
    this.opponentBoxer.pose.bind(this.partner);
    this.playerBoxer.mitts.bind(player.ch);this.opponentBoxer.mitts.bind(this.partner);
    const effects=[...ambientEffects,...this.playerBoxer.gloves,...this.opponentBoxer.gloves,this.chalk,this.spray.mesh];
    const alternate=await this.partner.appearance?.entryMeshes(camera.position.distanceTo(this.partner.object.position));
    await prepareMobileView(world,[...roots,...residents,this.partner.object,alternate],textures,{cameras:[camera],effects});
  }
  near(){const p=this.l.player.position;return !this.fall && flat(p,this.partner.object.position)<2.05 && Math.abs(p.y-this.home.y)<.8;}
  nearBag(){return flat(this.l.player.position,this.bagBase)<1.55 && Math.abs(this.l.player.position.y-this.bagBase.y)<.75;}
  ready(){const l=this.l;return l.available() && !document.hidden && l.menu.hidden && !l.chart.isOpen && !l.ride && !l.action;}
  say(text,seconds=1){
    this.notice=text;this.until=this.l.time+seconds;
    if(this.duel && this.l.detail)this.l.detail.textContent=this.hint();
  }
  visit(){
    const l=this.l;
    this.leave();this.clearFall();this.notice='';this.rematchAt=0;this.partner.object.position.copy(this.home);
    const spot=this.home.clone();spot.z+=.98;
    l.player.placeAt(spot);l.player.speed=0;l.player.heading=l.follow.yaw=0;l.follow.pitch=.15;
    l.follow.yawTarget=null;l.follow.snap();l.preferred=null;this.load();
  }
  begin(){
    if(!this.ready()||!this.near()||this.fall||this.l.time<(this.rematchAt||0))return;
    // A player can jump here straight from the bag and tap before the
    // sparring partner is resident. Honour that tap once the real rig is ready.
    if(this.l.world.presented && (this.warming||this.warmMood!==this.l.lighting.name)){
      const request=this.warmView();
      if(this.queuedBout===request)return;
      this.queuedBout=request;this.l.draw();
      request.then(()=>{
        if(this.queuedBout!==request)return;
        this.queuedBout=null;
        if(this.l.active&&this.ready()&&this.near())this.begin();
      });
      return;
    }
    this.leave();this.duel=true;this.stance=true;this.score=0;this.against=0;this.replyIn=1.9;
    this.clearMarks();this.controls.hidden=false;this.blockButton.hidden=false;
    this.load();this.say(this.l.touchControls.matches?'按住格挡，来拳碰上时挡住可反击':'H 格挡 · J 连拳 · L 重拳 · K 闪步',2);
    this.l.player.heading=face(this.l.player.position,this.partner.object.position);
    // The parked basket is only five metres west of the sparring ground.
    // Keep its flight anchor and landing state intact while out of shot.
    const balloon=this.l.rides.balloon.root;
    this.showBalloon=balloon.visible;balloon.visible=false;
    this.l.follow.beginBout(this.partner.object.position);
    this.l.draw();
  }
  leave(){
    this.queuedBout=null;
    if(this.duel){
      this.l.follow.endBout();
      this.l.rides.balloon.root.visible=this.showBalloon;
      this.spray.clear();
    }
    if(this.fall?.player)this.clearFall();
    this.releaseBlock();this.parryReadyAt=0;this.guardWeight=0;this.enemyTurns=0;this.counterKind='';
    this.blockButton.hidden=true;
    this.cancelPress();this.cleanHits=0;this.lastClean=-Infinity;this.stepClock=0;this.retreatUntil=0;this.circleSign=1;this.winDelay=0;
    this.notice='';this.until=0;
    this.stance=false;this.duel=false;this.strike=null;this.enemy=null;this.queued=false;
    this.chain=0;this.comboUntil=-1;this.counterUntil=-1;this.dodge=0;this.cooldown=0;this.freeze=0;this.recoil=0;this.stagger=0;
    this.playerBoxer.clear();
    // On a voluntary exit let a fallen partner finish the same recovery.
    if(!this.fall?.attack)this.opponentBoxer.clear();
    this.controls.hidden=true;
    this.push.set(0,0,0);
    this.playerPush.set(0,0,0);
  }
  command(k){
    if(!this.ready())return;
    if(k==='leave'){this.leave();this.l.draw();return;}
    if(this.fall?.player)return;
    if(k==='dodge'){
      if(!this.stance||this.cooldown>0||this.freeze>0)return;
      this.releaseBlock();
      this.strike=null;this.queued=false;this.dodge=.32;this.cooldown=.72;
      const {x,y}=this.l.input.move,yaw=this.l.follow.yaw;
      if(Math.hypot(x,y)>.15)this.dodgeVector.set(x*Math.cos(yaw)-y*Math.sin(yaw),0,-x*Math.sin(yaw)-y*Math.cos(yaw)).normalize();
      else this.dodgeVector.set(Math.cos(this.l.player.heading),0,-Math.sin(this.l.player.heading));
      return;
    }
    if((k!=='strike'&&k!=='heavy')||this.dodge>0||this.stagger>.08||this.fall||this.winDelay>0)return;
    if(this.blockInput!=null){
      if(this.l.time>=this.counterUntil)return;
      this.releaseBlock();
    }
    if(this.strike){
      if(this.strike.t>this.strike.duration*.39)this.queued=k;
      return;
    }
    if(!this.stance&&this.l.world)this.glovesReady();
    this.stance=true;this.controls.hidden=false;
    const index=this.l.time<this.comboUntil?(this.chain+1)%3:0;
    this.chain=index;this.strike={t:0,duration:k==='heavy'?.59:punchLength[index],heavy:k==='heavy'||index===2||this.l.time<this.counterUntil,hit:false,side:k==='heavy'||index===1?'r':'l'};
    this.comboUntil=this.l.time+this.strike.duration+.43;
  }
  clearMarks(){
    this.l.player.ch.fightMarks?.set(0,0,0,0);
    this.partner.fightMarks?.set(0,0,0,0);
  }
  captured(){
    return this.duel&&this.playerBoxer.motion.ready(this.l.player.ch)&&this.opponentBoxer.motion.ready(this.partner);
  }
  blockImpact(e,point){
    const l=this.l,a=l.audio,perfect=l.time-this.blockAt<=.21;
    this.blockAt=-Infinity;e.hit=true;this.cleanHits=0;
    if(a.enabled()&&a.ctx?.state==='running'){
      const t=a.ctx.currentTime+.005;
      a.burst(t,{type:'lowpass',freq:perfect?1780:610,len:.065,vel:.31});
      a.voice(a.sfx,t,perfect?181:113,{vel:.18,attack:.003,decay:.085});
    }
    this.freeze=perfect?.036:.018;
    if(perfect){
      this.counterUntil=l.time+1.08;this.counterKind='格挡反击';this.recoil=.46;
      this.enemy=null;this.replyIn=1.48;this.say('挡准了 · 点出拳反击',1.08);
    }else{
      if(e.heavy)this.playerPush.copy(l.player.position).sub(this.partner.object.position).setY(0).normalize().multiplyScalar(1.1);
      this.say(e.heavy?'架住重拳':'格挡成功',.65);
    }
  }
  feedback(heavy,received,point,wound=false,side='r'){
    const l=this.l, a=l.audio;
    if(a.enabled()&&a.ctx?.state==='running'){
      const t=a.ctx.currentTime+.005;
      a.burst(t,{type:'lowpass',freq:heavy?760:1380,len:.075,vel:heavy?.44:.32});
      a.voice(a.sfx,t,heavy?76:104,{vel:heavy?.35:.25,attack:.002,decay:heavy?.18:.11});
      if(wound)a.burst(t+.018,{freq:950,q:.64,attack:.003,len:.047,vel:heavy?.20:.115});
    }
    if(wound){
      const ch=received?l.player.ch:this.partner,marks=ch.fightMarks;
      const index=side==='r'?0:1;
      if(marks){
        marks.setComponent(index+2,Math.min(1,marks.getComponent(index+2)+(heavy?.80:.46)));
        if(heavy)marks.setComponent(index,Math.min(1,marks.getComponent(index)+.87));
      }
      if(heavy)this.spray.emit(point,received?this.partner.heading:l.player.heading);
    }else if(!this.duel){
      this.chalkOrigin.copy(point);this.chalkLife=.18;this.chalk.visible=true;
      this.chalk.position.copy(point);this.chalk.scale.setScalar(.40);
      this.chalk.material.opacity=.55;
    }
    if(getSetting('shake')!==false){
      this.direction.set(-Math.sin(l.player.heading),0,-Math.cos(l.player.heading));
      l.follow.bicycleBump(this.direction,heavy?.90:received?.56:.38);
      if(l.touchControls.matches)navigator.vibrate?.(heavy?32:16);
    }
    this.freeze=heavy&&wound?.048:heavy?.035:.022;
    if(heavy){
      if(this.duel)l.follow.impact();
      this.onHeavyImpact?.();
    }
  }
  stepCollision(boxes){
    if(!this.duel&&this.nearBag())boxes.push(this.rear,this.bagBounds.setFromCenterAndSize(this.bagBase.clone().add(V(0,1.25,0)),V(.32,.92,.32)));
    if(!this.partner.object.visible)return;
    const p=this.partner.object.position;
    const low=this.fall&&!this.fall.player&&this.fall.t>.35&&this.fall.t<2.22;
    if(low){
      const x=Math.abs(Math.sin(this.fall.yaw)),z=Math.abs(Math.cos(this.fall.yaw));
      this.bodySize.set(1.40*x+.62*z,.80,1.40*z+.62*x);
    }else this.bodySize.set(.37,1.62,.37);
    this.body.setFromCenterAndSize(this.target.copy(p).addScaledVector(T.Object3D.DEFAULT_UP,this.bodySize.y/2),this.bodySize);
    boxes.push(this.body);
  }
  finish(won){
    this.leave();this.rematchAt=this.l.time+.85;
    if(won && this.l.vitals.remember('yardWin'))this.l.save();
    this.say(won?'赢下这回合。搭档点点头，下回再来。':'回合结束。搭档退开，等你再来。',3);
    this.l.ui.toast(won?'五分 · 切磋获胜':'五分 · 搭档获胜');this.l.draw();
  }
  // Project only the incoming component onto the tangent. Test again after
  // wall sliding, since the town collision solver can also displace a foot.
  stepPlayer(dx,dz,dt,boxes){
    const p=this.l.player,pos=p.position,b=this.partner.object.position;
    if(!this.duel)return p.tryMove(dx,dz,dt,boxes);
    const x=pos.x-b.x,z=pos.z-b.z,r=Math.hypot(x,z);
    const nx=r?x/r:0,nz=r?z/r:1;
    const correction=Math.max(0,MIN_RANGE-r-dx*nx-dz*nz);
    this.lastPlayerPos.copy(pos);
    if(!p.tryMove(dx+nx*correction,dz+nz*correction,dt,boxes))return false;
    if(flat(pos,b)>=MIN_RANGE-1e-5)return true;
    pos.copy(this.lastPlayerPos);return false;
  }
  movePlayer(dt,boxes,look){
    const {player:p,input,follow,vitals}=this.l,move=input.move;
    if(this.fall?.player){
      p.speed=0;p.ch.heading=this.fall.yaw;
      if(!this.captured()){p.ch.play('idle');p.ch.update(dt);}
      if(this.fall.t<.53 && this.freeze<=0)this.shovePlayer(dt,boxes);
      return;
    }
    const mag=Math.min(1,Math.hypot(move.x,move.y));
    const pace=Math.min(vitals.pace,mag>0?1.95+.45*input.runAmount:0);
    const speed=pace*(this.strike ? .65 : 1)*(this.stagger>0 ? .45 : 1)*(this.blockInput!=null ? .58 : 1);
    const yaw=follow.yaw,dx=(move.x*Math.cos(yaw)-move.y*Math.sin(yaw))*speed*dt;
    const dz=(-move.x*Math.sin(yaw)-move.y*Math.cos(yaw))*speed*dt;
    const x=p.position.x,z=p.position.z;
    if(!this.stepPlayer(dx,dz,dt,boxes)&&dx&&dz){
      if(!this.stepPlayer(dx,0,dt,boxes))this.stepPlayer(0,dz,dt,boxes);
    }
    const b=this.partner.object.position,gap=flat(p.position,b);
    if(gap<MIN_RANGE-1e-5){
      // A bout may start with the player already up against a wall.
      const k=(MIN_RANGE-gap)/(gap||1);
      if(!this.movePartner((b.x-p.position.x)*k,gap?(b.z-p.position.z)*k:-MIN_RANGE,boxes)){
        this.leave();return;
      }
    }
    p.speed=Math.hypot(p.position.x-x,p.position.z-z)/Math.max(dt,.001);
    p.heading+=wrap(face(p.position,this.partner.object.position)-p.heading)*(1-Math.exp(-16*dt));
    p.ch.heading=p.heading;
    if(!this.captured()){p.ch.play('idle');p.ch.update(dt);}
    if(this.freeze<=0)this.shovePlayer(dt,boxes);
  }
  shovePlayer(dt,boxes){
    if(this.playerPush.lengthSq()>.0004){
      const decay=Math.exp(-5.2*dt),step=(1-decay)/5.2;
      this.stepPlayer(this.playerPush.x*step,this.playerPush.z*step,dt,boxes);
      this.playerPush.multiplyScalar(decay);
    }
  }
  movePartner(dx,dz,boxes){
    const p=this.partner.object.position,g=this.l.player.ground;
    const x=p.x+dx,z=p.z+dz;
    const pos=this.l.player.position;
    if(this.duel&&Math.hypot(x-pos.x,z-pos.z)<MIN_RANGE-1e-5)return false;
    if(Math.hypot(x-this.home.x,z-this.home.z)>2.65)return false;
    for(const b of boxes){
      if(b===this.body||b.max.y<p.y+.25||b.min.y>p.y+1.5)continue;
      if(x>b.min.x-.19&&x<b.max.x+.19&&z>b.min.z-.19&&z<b.max.z+.19)return false;
    }
    if(g.wall(p.x,p.y,p.z,dx,dz,Math.hypot(dx,dz)+.17))return false;
    const floor=g.probe(x,z,p.y+.42,.85);
    if(!floor||floor.ny<.78||Math.abs(floor.y-p.y)>.21)return false;
    p.set(x,floor.y,z);return true;
  }
  footwork(dt,pos,distance,boxes){
    const other=this.partner.object.position;
    this.stepClock+=dt;
    // Alternate circling with a short retreat after a reply, then close again.
    this.direction.copy(pos).sub(other).setY(0).normalize();
    const breathingRoom=this.l.time<this.retreatUntil?1.10:RANGE;
    const radial=clamp((distance-breathingRoom)*3,-.68,1.25);
    const side=this.circleSign*(.37+.20*Math.cos(this.stepClock*2.2));
    const {x,z}=this.direction;
    if(!this.movePartner((x*radial-z*side)*dt,(z*radial+x*side)*dt,boxes))
      this.circleSign=-this.circleSign;
  }
  shove(dt,boxes){
    if(this.push.lengthSq()<.0004||dt<=0)return;
    const decay=Math.exp(-5.2*dt),step=(1-decay)/5.2;
    if(this.movePartner(this.push.x*step,this.push.z*step,boxes))this.push.multiplyScalar(decay);
    else this.push.set(0,0,0);
  }
  beginFall(player=false){
    const ch=player?this.l.player.ch:this.partner;
    this.l.follow.impact();
    if(!this.captured())this.recovery.capture(ch,player?this.l.player.position:ch.object.position,
      player?this.playerBoxer:this.opponentBoxer);
    this.fall={t:0,player,yaw:player?this.l.player.heading:this.partner.heading,
      attack:(player?this.opponentBoxer:this.playerBoxer).motion.attack,
      side:player?'r':this.strike.side,heavy:player||this.strike.heavy};
    this.releaseBlock();this.cancelPress();this.counterUntil=-1;this.dodge=0;
    this.l.follow.bout.fall=this.fall;
    if(player)this.recoveryControls(true);
    this.strike=null;this.enemy=null;this.replyIn=1.5;this.queued=false;this.cleanHits=0;this.comboUntil=-1;
    this.say(player?'你被重拳击倒了':'连击倒地',.9);
  }
  update(dt,boxes){
    const l=this.l,p=l.player,pos=p.position,other=this.partner.object.position;
    this.spray.update(dt);
    if(this.chalkLife>0){
      this.chalkLife=Math.max(0,this.chalkLife-dt);
      const age=1-this.chalkLife/.18;
      this.chalk.scale.setScalar(.40+2.4*age);
      this.chalk.position.y=this.chalkOrigin.y+.055*age;
      this.chalk.material.opacity=.55*(1-age);this.chalk.visible=this.chalkLife>0;
    }
    this.opponentBoxer.reset();
    const distance=flat(pos,other);
    if(this.queuedBout&&(!this.near()||l.ride||l.action))this.queuedBout=null;
    this.bag.stand.visible=!this.duel&&flat(pos,this.bagBase)<23;
    if(this.bag.stand.visible){
      this.swingSpeed.addScaledVector(this.swing,-13*dt).multiplyScalar(Math.exp(-2.05*dt));
      this.swing.addScaledVector(this.swingSpeed,dt);
      this.bag.pivot.rotation.set(this.swing.y,0,-this.swing.x);
      this.bagCentre.set(0,-.98,0);this.bag.pivot.localToWorld(this.bagCentre);
    }
    if(this.duel&&(distance>3.6||l.ride||l.action)){this.leave();this.say('已收手',.8);}
    if((l.ride||l.action)&&this.stance)this.leave();
    this.partner.object.visible=flat(pos,this.home)<24;
    if(this.partner.object.visible){
        if(distance<8 && !l.ride && l.time>=(this.retryAt||0)){
        this.load();
        if(l.world.presented&&!this.warming&&this.warmMood!==l.lighting.name)this.warmView();
      }
      const moving=this.duel&&!this.enemy&&!this.fall&&this.recoil<=0&&!this.winDelay;
      if(moving)this.footwork(dt,pos,distance,boxes);
      if(!this.duel && !this.fall && distance>2.4)other.lerp(this.home,1-Math.exp(-3*dt));
      this.partner.heading=this.fall&&!this.fall.player?this.fall.yaw:(this.duel||distance<3?face(other,pos):Math.PI);
      if((distance<10||this.fall)&&!this.captured()&&!this.fall?.attack){
        this.partner.play('idle');this.partner.update(dt);
      }
    }
    if(this.stance){
      this.cooldown=Math.max(0,this.cooldown-dt);
      if(this.dodge>0){
        const step=Math.min(dt,this.dodge);
        this.stepPlayer(this.dodgeVector.x*2.5*step,this.dodgeVector.z*2.5*step,step,boxes);
        this.dodge-=step;
      }
    }
    if(this.fall){
      const f=this.fall;
      const hold=Math.min(dt,this.freeze),advance=dt-hold;
      this.freeze-=hold;f.t+=advance;
      if(!f.player&&f.t<.53)this.shove(advance,boxes);else this.push.set(0,0,0);
      const dip=T.MathUtils.smoothstep(f.t,0,.55)*(1-T.MathUtils.smoothstep(f.t,1.65,recoveryTime));
      if(this.duel)l.follow.fightFocusDrop=(f.player?.59:.28)*dip;
      if(f.attack){
        const down=f.player?this.playerBoxer:this.opponentBoxer;
        const up=f.player?this.opponentBoxer:this.playerBoxer;
        const attack=f.attack&&f.t<.27?{...f.attack,u:T.MathUtils.lerp(f.attack.u,1,f.t/.27)}:null;
        down.motion.play(advance,f.player?p.ch:this.partner,f.player?pos:other,f.yaw,{down:f.t});
        if(this.duel){
          up.motion.play(advance,f.player?this.partner:p.ch,f.player?other:pos,f.player?this.partner.heading:p.heading,{attack});
          up.motion.contact(f.player?other:pos,down,false);
        }
      }else{
        this.recovery.frame(f.player?p.ch:this.partner,p.ground,f.yaw,f.t,
          f.player?this.playerBoxer:this.opponentBoxer,f.player?pos:other);
      }
      if(this.duel&&!this.captured()){
        const upright=f.player?this.opponentBoxer:this.playerBoxer;
        upright.frame(dt,f.player?this.partner:p.ch,f.player?other:pos,f.player?this.partner.heading:p.heading,
          f.side,1-T.MathUtils.smootherstep(f.t,0,.24),0,f.heavy);
      }
      if(f.t>=recoveryTime){
        const captured=this.captured();
        this.clearFall();
        if(!captured)(f.player?this.playerBoxer:this.opponentBoxer).clear();
        if(this.duel&&(this.score>=5||this.against>=5))this.finish(this.score>=5);
        else if(this.duel){
          const boxer=f.player?this.playerBoxer:this.opponentBoxer;
          if(!captured){boxer.raiseTime=.14;boxer.frame(0,f.player?p.ch:this.partner,f.player?pos:other,f.yaw,null,0,0);}
          this.strike=null;this.stagger=0;this.replyIn=1.4;this.say(f.player?'站稳了，可以还手':'搭档站稳了',.8);
        }
      }
      return;
    }
    if(!this.stance)return;
    const hold=Math.min(dt,this.freeze),animDt=dt-hold;
    this.freeze-=hold;
    this.stagger=Math.max(0,this.stagger-animDt);this.recoil=Math.max(0,this.recoil-animDt);
    if(this.duel){
      this.shove(animDt,boxes);
      if(this.winDelay>0){
        this.winDelay-=animDt;
        if(this.winDelay<=0){this.finish(true);return;}
      }
      this.replyIn-=animDt;
      if(!this.enemy && this.replyIn<=0 && this.recoil<=0 && distance<1.85){
        const heavy=++this.enemyTurns%2===0;
        const name=['hook','jab','cross','cross'][this.enemyTurns%4];
        this.enemy={t:0,hit:false,heavy,name};
        this.say(heavy?'搭档沉肩蓄重拳':'搭档正要出拳',heavy?.75:.56);
      }
      if(this.enemy)this.enemy.t+=animDt;
    }
    const s=this.strike;
    if(s){
      const u=s.t/s.duration;
      s.t+=animDt;
      // Preserve the original bag approach outside sparring.
      if(!this.duel){
        const step=(s.heavy?.24:.18)*(T.MathUtils.smootherstep(s.t/s.duration,.18,.48)-T.MathUtils.smootherstep(u,.18,.48));
        if(step>0)p.tryMove(-Math.sin(p.heading)*step,-Math.cos(p.heading)*step,animDt,boxes);
      }
    }
    const captured=this.captured();
    // Keep an intercepted punch on the guard through hit stop and release.
    // Recoil starts on the scoring frame and would otherwise drop the guard.
    const retreat=captured&&!this.enemy&&this.recoil<=0&&l.time<this.retreatUntil;
    if(s&&retreat&&!s.hit)s.covered=true;
    const cover=retreat||!!s?.covered;
    this.guardWeight=T.MathUtils.damp(this.guardWeight,this.blockInput!=null?1:0,24,dt);
    if(captured){
      const attack=s?{name:s.side==='r'?'cross':this.chain===2?'hook':'jab',u:s.t/s.duration,heavy:s.heavy,covered:cover}:null;
      this.playerBoxer.motion.play(animDt,p.ch,pos,p.heading,{attack,block:this.guardWeight,dodge:this.dodge});
    }else{
      const ext=s?reach(clamp(s.t/s.duration,0,1)):0;
      this.playerBoxer.frame(dt,p.ch,pos,p.heading,s?.side,ext,this.dodge>0?.23:-this.stagger*.54,!!s?.heavy,this.duel||p.speed<.35,this.guardWeight);
    }
    const glove=s?this.playerBoxer.gloves[s.side==='r'?1:0]:null;
    const contact=s&&!s.hit && s.t>=s.duration*.34 && s.t<=s.duration*.69;
    if(!this.duel && contact && this.nearBag() && glove.position.distanceTo(this.bagCentre)<.34){
      s.hit=true;const heavy=s.heavy;
      this.swingSpeed.x+=Math.sin(p.heading)*(heavy?2.5:1.6);
      this.swingSpeed.y+=Math.cos(p.heading)*(heavy?2.5:1.6);
      this.feedback(heavy,false,glove.position);this.say(heavy?'沙袋重重荡开':'击中沙袋',.75);
    }
    if(this.duel){
      const e=this.enemy,highReply=!!e?.heavy,attackTime=e?e.t-(highReply?.18:0):0;
      const incomingIndex=captured&&e&&e.name!=='cross'?0:1;
      if(captured){
        const attack=e?{name:e.name,u:Math.min((attackTime-.39)/.43,1),heavy:highReply}:null;
        this.opponentBoxer.motion.play(animDt,this.partner,other,this.partner.heading,
          {attack,block:cover?1:0,signal:!s&&this.score===0});
        this.playerBoxer.motion.contact(pos,this.opponentBoxer,cover);
        this.opponentBoxer.motion.contact(other,this.playerBoxer,this.guardWeight>.5);
        if(cover&&s)this.opponentBoxer.cover(other,glove.position,this.playerBoxer.motion.aim);
      }else{
        const drawBack=highReply?.24*T.MathUtils.smoothstep(e.t,0,.30)*(1-T.MathUtils.smoothstep(e.t,.42,.65)):0;
        const otherExt=e?reach(clamp((attackTime-.39)/.43,0,1))-drawBack:0;
        const windup=e&&attackTime<.39?(highReply?.25:.14):0;
        this.opponentBoxer.frame(dt,this.partner,other,this.partner.heading,'r',otherExt,-this.recoil*.83-windup,highReply);
      }
      if(e&&this.guardWeight>0){
        const level=T.MathUtils.smoothstep(attackTime,.34,.55)*(1-T.MathUtils.smoothstep(attackTime,.65,.83));
        this.playerBoxer.cover(pos,this.opponentBoxer.gloves[incomingIndex].position,level*this.guardWeight);
      }
      if(contact){
        const highStrike=s.heavy;
        this.target.copy(other);this.target.y+=highStrike?1.56:1.35;
        this.target.addScaledVector(this.opponentBoxer.forward,.13);
        const meetsGloves=this.opponentBoxer.gloves.some(g=>g.position.distanceToSquared(glove.position)<.22**2);
        const bodyContact=glove.position.distanceTo(this.target)<.29;
        if((bodyContact||meetsGloves&&s.t>=s.duration*.55) && Math.abs(wrap(face(pos,other)-p.heading))<.95){
          s.hit=true;
          if(captured&&bodyContact)this.opponentBoxer.motion.react(highStrike);
          const counter=l.time<this.counterUntil,heavy=s.heavy;
          this.counterUntil=-1;this.feedback(heavy,false,glove.position,bodyContact,s.side);this.recoil=heavy?.43:.23;
          this.direction.copy(other).sub(pos).setY(0).normalize();
          this.push.copy(this.direction).multiplyScalar(heavy&&bodyContact?1.4:.14);
          this.cleanHits=bodyContact?(l.time-this.lastClean<1.1?this.cleanHits+1:1):0;
          if(bodyContact)this.lastClean=l.time;
          this.score++;this.say(counter?this.counterKind:heavy&&bodyContact?'重拳击退':'命中',.65);
          if(this.cleanHits>=3 && bodyContact){this.beginFall();return;}
          if(heavy&&bodyContact){this.enemy=null;this.replyIn=1.24;this.recoil=.72;}
          if(this.score>=5){
            if(heavy&&bodyContact)this.winDelay=.64;
            else {this.finish(true);return;}
          }
        }
      }
      if(this.enemy===e&&e&&!e.hit && attackTime>=.56){
        const incoming=this.opponentBoxer.gloves[incomingIndex].position;
        this.target.copy(pos).addScaledVector(this.playerBoxer.forward,.12);this.target.y+=highReply?1.56:1.34;
        const bodyContact=incoming.distanceTo(this.target)<.34;
        const touched=bodyContact || attackTime>.62 && this.playerBoxer.gloves.some(g=>g.position.distanceToSquared(incoming)<.24**2);
        if(this.dodge>0){
          e.hit=true;this.counterUntil=l.time+1.15;this.counterKind='闪避反击';this.say('闪开了 · 可以反击',.85);
        }else if(attackTime>.72){
          e.hit=true;this.say('搭档打空',.65);
        }else if(touched && this.blockInput!=null && Math.abs(wrap(face(pos,other)-p.heading))<1.05){
          this.blockImpact(e,incoming);
        }else if(touched){
          if(captured)this.playerBoxer.motion.react(highReply);
          e.hit=true;this.feedback(highReply,true,incoming,bodyContact,incomingIndex?'r':'l');this.stagger=.28;this.strike=null;this.queued=false;
          this.against++;this.cleanHits=0;this.say('搭档得分',.75);
          if(highReply&&bodyContact){
            this.playerPush.copy(pos).sub(other).setY(0).normalize().multiplyScalar(1.48);
            this.beginFall(true);return;
          }
          if(this.against>=5){this.finish(false);return;}
        }
      }
      if(this.enemy===e&&e&&attackTime>=.94){this.enemy=null;this.replyIn=1.25;this.retreatUntil=l.time+.48;this.circleSign*=-1;}
    }
    if(s&&!s.hit&&s.t>s.duration*.69){s.hit=true;this.cleanHits=0;this.swish();}
    if(s&&s.t>=s.duration){
      this.strike=null;
      if(this.queued){const next=this.queued;this.queued=false;this.command(next);}
    }
  }
  swish(){
    const a=this.l.audio;
    if(a.enabled()&&a.ctx?.state==='running')a.burst(a.ctx.currentTime+.005,{freq:2000,q:.6,attack:.012,len:.077,vel:.073});
  }
  hint(){
    const msg=this.l.time<this.until?this.notice:'';
    if(this.queuedBout)return '拳手正在戴好手套，稍候开打。';
    if(this.duel)return '货场切磋 '+this.score+' : '+this.against+' · '+(msg||(this.fall?(this.fall.player?'正在撑地起身':'搭档正在撑地起身'):this.blockInput!=null?'格挡中':'按住格挡，轻点连拳，长按重拳'));
    if(this.stance)return '自由练拳 · '+(msg||(this.l.touchControls.matches?'点出拳可接连段':'出拳 J · 闪步 K · 收手 X'));
    return this.l.ride||this.l.action?'':msg;
  }
}
