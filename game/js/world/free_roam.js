import {DockBoarding} from './dock_boarding.js';
import {bindHoldButton} from './input.js';
import {YardSparring} from './yard_sparring.js';
import {waterColumnTop} from './greylock_waterway.js';
import { eatPose, washPose, sleepPose, mealDuration, showerDuration, sleepDuration } from './home_routines.js';
import { BalloonFlight } from './balloon_flight.js';
import {captureRoam,restoreRoam} from './roam_checkpoint.js';
import { PocketChart } from './pocket_chart.js';
import { BoatWake } from './boat_wake.js';
import * as T from 'three';
import { bicycle, rowboat, balloon, handProp, harbourWood, washStall, cabinBed } from './leisure_models.js';
import { RoamVitals, DAY_PHASES, PERIOD } from './roam_vitals.js';
import { loadRoamVitals, saveRoamVitals, getFlag, getSetting } from '../state.js';
import { ContactPose } from './leisure_pose.js';
import { advanceDrive, BicycleDrive, RowboatDrive } from './ride_controls.js';
import { BicycleContact, BackingSteps } from './bicycle_contact.js';
import { HarbourLife } from './harbour_life.js';
import { FishingNet } from './fishing_net.js';
import { RoamSpeech } from './roam_speech.js';
import { StreetMail } from './street_mail.js';
import { BeachKite } from './beach_kite.js';
import { LighthouseEncounter } from './lighthouse_encounter.js';

const phaseNames={day:'上午',noon:'午间',afternoon:'午后',dusk:'黄昏',night:'深夜',dawn:'清晨'};
const STOPS={bike:{name:'煤栈车棚',point:[-14,0,24.5]},boat:{name:'灰闸货埠',point:[-10.8,.60,53.7]},
  balloon:{name:'草地起球点',point:[-16,0,14.2]}};
const HOME={bike:[-13.8,.03,22.5],boat:[-12.9,-.6,53.7],balloon:[-18.4,0,14.2]};
const NAMES={bike:'自行车',boat:'手划艇',balloon:'热气球',water:'喝水',coffee:'喝咖啡',smoke:'抽烟',meal:'吃饭',shower:'洗澡',sleep:'睡觉'};
const SERVICE_NAMES={meal:'玛莎杂货铺',shower:'小屋淋浴间',sleep:'小屋床铺'};
const climateCast = (quiet,mailWaiting) => ({
  granny:[{at:'npc_granny_shop',anim:'idle'}],
  fisherman:[{at:quiet?'npc_granny_shop':'sit_bench_beach',offset:quiet?[-2,0,.6]:[3.4,0,-1.8],anim:'idle'}],
  postman:quiet?(mailWaiting?[{at:'spawn_town',anim:'idle'}]:[]):[{path:['spawn_town','npc_granny_shop'],wait:5,anim:'idle'}],
  kid:quiet?[]:[{at:'sit_bench_beach',offset:[-7,0,-1.5],wander:4,moveAnim:'run'}],
  cat:[{at:'npc_cat_street',...(quiet?{anim:'sleep'}:{wander:2})}]
});
const vec=(x=0,y=0,z=0)=>new T.Vector3(x,y,z);
const approach=(a,b,dt)=>T.MathUtils.damp(a,b,3.2,dt);
const flatDistance=(a,b)=>Math.hypot(a.x-b.x,a.z-b.z);
const $=s=>document.querySelector(s);
const drinkMotion={
  water: {duration:3.8, lift:1.20, lower:2.24, down:3.32, angle:1.08, lip:[0,.128,.015]},
  coffee:{duration:4.1, lift:1.40, lower:2.50, down:3.66, angle:.44, lip:[0,.068,.049]},
  smoke: {duration:5.6, lift:1.32, lower:2.55, down:3.62, angle:-.14, lip:[0,0,.038]}
};
function smokeTexture() {
  const c=document.createElement('canvas');c.width=c.height=64;
  const ctx=c.getContext('2d'),g=ctx.createRadialGradient(32,32,0,32,32,31);
  g.addColorStop(0,'rgba(255,255,255,.64)');g.addColorStop(.52,'rgba(255,255,255,.32)');g.addColorStop(1,'rgba(255,255,255,0)');
  ctx.fillStyle=g;ctx.fillRect(0,0,64,64);return new T.CanvasTexture(c);
}

export class FreeRoam {
  constructor({world,sw,player,follow,input,map,lighting,cast,ocean,lights,grass,audio,ui}) {
    Object.assign(this,{world,sw,player,follow,input,map,lighting,cast,ocean,lights,grass,audio,ui});
    this.root=new T.Group();world.scene.add(this.root);this.root.visible=false;
    const oak=harbourWood(world.scene);
    this.rides={bike:bicycle(),boat:rowboat(oak),balloon:balloon()};
    for(const [k,r] of Object.entries(this.rides)) {
      const size=k==='bike'?[.34,1.0,1.4]:k==='boat'?[1.1,.55,2.8]:[1.26,.80,1.16];
      r.bounds=new T.Box3(vec(-size[0]/2,.01,-size[2]/2),vec(size[0]/2,size[1],size[2]/2));
      r.obstacle=new T.Box3();
    }
    this.props={water:handProp('water'),coffee:handProp('coffee'),smoke:handProp('smoke'),meal:handProp('meal')};
    this.stall=washStall();
    this.stall.root.position.set(52.4,0,29.8);
    this.root.add(this.stall.root);
    const bed=cabinBed();
    bed.position.set(40.94,0,29.50);this.root.add(bed);
    this.bedBounds=new T.Box3().setFromObject(bed);
    this.services={meal:map.anchors.hotspots.get('hs_shop')?.getWorldPosition(vec())??vec(10,.025,5.5),shower:this.stall.root.position,
      sleep:bed.position.clone().setY(.84)};
    this.stallBoxes=this.stall.walls.map(([x,y,z,w,h,d])=>new T.Box3().setFromCenterAndSize(
      vec(x,y,z).add(this.services.shower),vec(w,h,d)));
    const flush=()=>{if(this.active)this.save();};
    window.addEventListener('pagehide',flush);
    document.addEventListener('visibilitychange',()=>{if(document.hidden)flush();});
    for(const r of Object.values(this.rides)){r.root.rotation.order='YXZ';this.root.add(r.root);}
    for(const p of Object.values(this.props)){this.root.add(p);p.visible=false;}
    this.sternFacing=new T.Quaternion().setFromAxisAngle(T.Object3D.DEFAULT_UP,Math.PI);
    this.strokeQ=new T.Quaternion();this.jointQ=new T.Quaternion();this.rowUp=vec();
    this.pose=new ContactPose();this.life=new HarbourLife(this.root,this.sea,(x,z)=>this.surface(x,z));
    this.speech=new RoamSpeech();
    this.net=new FishingNet(this.root,player.ground,cast,this.speech);
    this.mail=new StreetMail(this.root,cast,this.speech);
    this.kite=new BeachKite(this.root,player.ground,cast,this.speech);
    this.beacon=new LighthouseEncounter(this.root,player.ground,cast,this.speech);
    this.wake=new BoatWake(ocean);
    this.puffs=Array.from({length:7},()=>{const puff=new T.Sprite(new T.SpriteMaterial({map:this.puffMap ||= smokeTexture(),color:0xc9c6bd,transparent:true,depthWrite:false}));
      puff.visible=false;this.root.add(puff);return puff;});
    this.fwd=vec();this.right=vec();this.rideDirection=vec();this.tmp=vec();this.target=vec();this.pole=vec();
    this.phase=0;this.ride=null;this.action=null;this.active=false;
    this.touchControls=window.matchMedia('(pointer: coarse)');
    this.spar=new YardSparring(this);
    this.panel=$('#leisure');this.menu=$('#leisureOptions');this.status=$('#leisureStatus');this.detail=$('#leisureDetail');
    this.chart=new PocketChart(this);
    this.oldInteract=input.onInteract;
    const helpButton=this.input.el.interactBtn;
    const releaseLamp=bindHoldButton(helpButton,()=>{
      if(!this.available()||!this.menu.hidden||this.ride||this.beacon.age(this)>=0)return false;
      if(this.action!=='braceLamp'&&(this.action||this.nearest()!=='beacon'))return false;
      this.beacon.held=true;
      if(!this.action)this.beacon.begin(this);
    },()=>{this.beacon.held=false;});
    this.brakeButton=$('#rideBrake');
    const releaseBrake=bindHoldButton(this.brakeButton,()=>{this.brakeHeld=true;},()=>{this.brakeHeld=false;});
    this.input.onReset=()=>{releaseLamp();releaseBrake();this.spar.interruptInput();};
    this.panel.addEventListener('click',e=>{
      const b=e.target.closest('button');if(!b||!this.available())return;
      const cmd=b.dataset.do;
      if(cmd==='menu')this.setMenu(this.menu.hidden);
      else if(cmd==='chart')this.chart.open();
      else if(cmd==='journal')this.chart.open(true);
      else if(cmd==='mail'&&this.menu.hidden)this.mail.begin(this);
      else if(cmd==='heightUp'||cmd==='heightDown')this.height(cmd==='heightUp'?4:-4);
      else if(cmd==='wait'&&!this.action){
        this.vitals.advance(PERIOD-this.vitals.elapsed);
        this.setMenu(false);this.changeTime(this.vitals.phase);this.save();
      }
      else if(cmd==='daytrip'){this.setMenu(false);this.startDayTrip();}
      else if(cmd==='sparring'&&!this.ride&&!this.action){this.setMenu(false);this.spar.visit();this.draw();}
      else if(cmd==='shadowbox'&&!this.ride&&!this.action){this.setMenu(false);this.spar.command('strike');this.draw();}
      else if(cmd==='return'){this.setMenu(false);this.returnToBase();}
      else if(STOPS[cmd]){this.setMenu(false);this.visit(cmd);}
      else if(this.services[cmd]){this.setMenu(false);this.visitService(cmd);}
      else if(this.props[cmd]){this.setMenu(false);this.use(cmd);}
    });
    window.addEventListener('keydown',e=>{
      if(!this.available()||e.repeat)return;
      if(this.chart.isOpen){
        if(e.code==='Escape'||e.code==='KeyM'){e.preventDefault();e.stopImmediatePropagation();this.chart.close();}
        return;
      }
      if(e.code==='KeyM'){e.preventDefault();this.chart.open();return;}
      if(e.code==='Space'&&this.menu.hidden&&(this.ride==='bike'||this.ride==='boat')){
        e.preventDefault();e.stopImmediatePropagation();this.input.keys.add(e.code);return;
      }
      if(e.code==='KeyB'){e.preventDefault();this.setMenu(this.menu.hidden);}
      if(e.code==='Escape'&&!this.menu.hidden){e.preventDefault();e.stopImmediatePropagation();this.setMenu(false);}
      if(!this.menu.hidden)return;
      if(e.code==='KeyH'&&this.spar.duel){e.preventDefault();this.spar.startBlock('keyboard');return;}
      if(e.code==='KeyJ'||e.code==='KeyK'||e.code==='KeyL'||e.code==='KeyX'){
        this.spar.command(({KeyJ:'strike',KeyK:'dodge',KeyL:'heavy',KeyX:'leave'})[e.code]);return;
      }
      if(e.code==='KeyG')this.mail.begin(this);
      if(e.code==='KeyR')this.height(4);
      if(e.code==='KeyF')this.height(-4);
    },true);
    window.addEventListener('keyup',e=>{if(e.code==='KeyH')this.spar.releaseBlock('keyboard');});
  }
  get sea(){return this.ocean?.level??-.6;}
  surface(x,z){return this.ocean?.surfaceY?.(x,z)??this.sea;}
  available(){return this.active && !this.world.contextUnavailable && $('#menu').hidden;}
  save(){
    if(this.rememberLocation)this.vitals.checkpoint=captureRoam(this);
    saveRoamVitals(this.vitals);
  }
  start(){
    this.vitals=new RoamVitals(loadRoamVitals());this.nextSave=5;
    this.spar.clearFall();this.spar.rematchAt=0;this.spar.notice='';this.spar.partner.object.position.copy(this.spar.home);
    this.player.ground.extraMeshes.add(this.net.stone);
    this.grass?.uniforms?.uClearPatch?.value.set(this.services.shower.x,this.services.shower.z,1.18,1.15);
    this.active=true;this.root.visible=true;this.time=0;this.nextDraw=0;this.harbourElapsed=0;
    this.input.enabled=true;this.input.keys.clear();this.input.reset();this.input.onInteract=()=>{if(this.available()&&this.menu.hidden&&!this.chart.isOpen)this.interact();};
    document.body.classList.add('roaming','free-roam');this.panel.hidden=false;this.menu.hidden=true;
    for(const [k,r] of Object.entries(this.rides)){r.root.position.set(...HOME[k]);r.root.rotation.set(0,k==='boat'?Math.PI:0,0);}
    this.wake.clear();
    this.follow.clearShot();this.follow.blendBack=0;this.visit('bike',false);this.changeTime(this.vitals.phase,true);this.draw();
    const outing=new URLSearchParams(location.search).get('outing');
    this.harbourRide=outing==='duskride'||outing==='mobileride'||outing==='oldstreetride'||outing==='towpathride';
    this.dayTrip=false;
    this.rememberLocation=!outing||outing==='daytrip';
    const checkpoint=this.vitals.checkpoint;
    if(this.rememberLocation&&(!outing||checkpoint?.dayTrip)&&restoreRoam(this,checkpoint)){
      this.ui.toast('已回到上次离开的位置');return;
    }
    if(outing==='yardboxing'){this.spar.visit();this.draw();}
    else if(outing==='towpathride')this.startDayTrip(0,Math.PI);
    else if(outing==='daytrip'||this.harbourRide)this.startDayTrip(outing==='oldstreetride' ? -48 : -16);
    else if(outing==='skyride'){
      this.visit('balloon');this.mount('balloon');this.follow.pitch=.20;this.follow.snap();this.draw();
    }else if(outing==='nightport'){
      this.player.placeAt(vec(-10,.60,54));this.player.heading=this.follow.yaw=-1.13;
      this.preferred=null;this.follow.pitch=.13;this.follow.snap();this.draw();
    }else if(outing==='nightbeacon'){
      this.visit('boat');this.mount('boat');
      const hull=this.rides.boat.root;hull.position.set(-64,this.surface(-64,85),85);
      hull.rotation.y=1.07;this.player.position.copy(hull.position);this.follow.yaw=1.07;
      this.follow.pitch=.12;this.manualLook=3;this.follow.snap();this.draw();
    }else if(outing==='streetwalk'){
      this.player.placeAt(vec(-21,.025,.6));this.player.heading=this.follow.yaw=-Math.PI/2;
      this.preferred=null;this.follow.pitch=.23;this.follow.snap();this.draw();
    }else if(outing==='harbourview'){
      this.visit('boat');this.mount('boat');
      const hull=this.rides.boat.root;
      hull.position.set(-16.8,this.surface(-16.8,53),53);hull.rotation.y=-2.32;
      this.player.position.copy(hull.position);
      this.follow.yaw=hull.rotation.y;this.follow.pitch=.045;this.manualLook=3;
      this.follow.snap();this.draw();
    }else if(outing==='coast'){
      this.player.placeAt(vec(-46,0,34));this.player.heading=this.follow.yaw=-2.74;
      this.follow.pitch=.18;this.follow.snap();this.draw();
    }else if(outing==='bike'){
      this.interact();this.follow.snap();this.draw();
    }else if(outing==='lighthouse'){
      this.beacon.intro(this);
    }else if(outing==='kite'){
      this.kite.intro(this);
    }else if(outing==='letter'){
      this.mail.intro(this);this.follow.snap();this.draw();
    }else if(outing==='zhou'){
      if(this.net.stage==='remember'){
        this.player.placeAt(vec(10.6,.025,1.85));this.player.heading=this.follow.yaw=Math.PI;
      }else{
        this.visit('boat');this.interact();
        const hull=this.rides.boat.root;
        hull.position.set(-26.5,this.sea,49);hull.rotation.set(0,0,0);
        this.player.position.copy(hull.position);this.follow.yaw=0;
      }
      this.follow.snap();this.draw();
    }
  }
  startDayTrip(streetX=-16,heading=-Math.PI/2){
    if(this.ride||this.action)return;
    this.dayTrip=true;
    const stage=this.vitals.coastTrip;
    if(stage==='home')this.visitService('sleep');
    else if(stage==='visit'||stage==='done')this.visitService('meal');
    else if(stage==='harbour')this.visit('boat');
    else {
      const bike=this.rides.bike.root;
      bike.position.set(streetX,.025,-.8);bike.rotation.y=heading;
      this.mount('bike');this.player.placeAt(bike.position);this.player.heading=this.follow.yaw=bike.rotation.y;
    }
    this.follow.snap();this.draw();
  }
  advanceTrip(stage){
    this.vitals.coastTrip=stage;
    this.save();
  }
  tripHint(){
    const v=this.vitals, stage=v.coastTrip, mail=this.mail.state(v);
    let target,label;
    if(this.harbourRide&&this.ride==='boat')return '划出泊位，松桨后转动镜头回望旧街';
    if(!this.harbourRide&&stage==='street' && (mail==='offer'||mail==='carrying')){
      target=this.mail.speaker(v)?.ch.object.position;
      label=mail==='offer'?'旧街 · 停车接邮递员的信':'杂货店 · 把信交给玛莎太太';
    }else if(stage==='street'||stage==='harbour'){
      target=this.rides.boat.root.position;
      label=this.ride==='boat'?'划出栈桥，沿运河向西':'灰闸货埠 · 停车换手划艇';
      const p=this.player.position;
      if(stage==='street'&&!this.ride&&p.z<20){
        target=this.rides.bike.root.position;label='取回自行车，骑去灰闸货埠';
      }else if(this.ride==='bike'&&p.z<5&&Math.abs(p.x)>2){
        target=vec(0,0,-.8);label='沿旧街到路口，转向运河边';
      }else if(this.ride==='bike'&&p.z<31){
        target=vec(0,0,32);label='穿过街口，骑到拖船道';
      }else if(this.ride==='bike'&&p.z<38&&Math.abs(p.x+10)>.6){
        target=vec(-10,0,34);label='沿岸到栈桥，正对木坡上桥';
      }else if(this.ride==='bike'&&p.z<49){
        target=vec(-10,0,51.5);label='沿木栈桥骑到手划艇的泊位';
      }
    }else if(stage==='home'){
      target=this.services.sleep;
      label=this.ride==='boat'?'靠岸下船，沿岸回小屋':'回小屋 · 黄昏后睡到清晨';
      if(this.nearest()==='sleep'&&!v.bedtime)label='床边可以等到黄昏';
    }else if(stage==='visit'){
      target=this.services.meal;label='回旧街探望玛莎太太，看看收音机旁的信';
    }else return '玛莎太太读过信了。今天可以沿拖船道继续逛。';
    if(!target||this.ride==='boat'&&stage==='harbour')return label;
    const p=this.player.position, distance=flatDistance(p,target);
    if(distance<3)return label;
    const bearing=Math.atan2(p.x-target.x,p.z-target.z);
    const arrow=['↑','↖','←','↙','↓','↘','→','↗'][(Math.round((bearing-this.follow.yaw)/(Math.PI/4))%8+8)%8];
    return label+'　'+arrow+' '+Math.round(distance)+' 米';
  }
  stop(){
    if(!this.active)return;
    this.spar.leave();this.spar.clearFall();this.spar.clearMarks();this.spar.spray.clear();this.spar.notice='';
    this.save();
    this.audio.setShoreDistance(null);
    this.net.pose.reset();
    this.mail.pose.reset();this.mail.performance.clear();this.mail.invited=false;
    this.player.ground.extraMeshes.delete(this.net.stone);
    this.grass?.uniforms?.uClearPatch?.value.set(0,0,-1,-1);
    this.cancelAction();this.leavePose();this.ride=null;this.root.visible=false;this.active=false;
    this.wake.clear();
    this.speech.clear();
    this.audio.setVoicePaused(false,'roamMenu');this.audio.setVoicePaused(false,'roamChart');
    this.chart.close();this.chart.restoreGuide(null,null);
    this.kite.stop();
    this.beacon.leave();
    this.panel.hidden=true;this.menu.hidden=true;document.body.classList.remove('roaming','near','free-roam');
    this.input.onInteract=this.oldInteract;this.input.enabled=false;this.input.reset();this.input.keys.clear();
    this.follow.baseDist=null;this.player.speed=0;this.player.frozen=false;this.cast.applyScene(null);
    this.input.el.interactBtn.textContent='交互';
    this.brakeHeld=false;this.brakeButton.hidden=true;
    this.input.el.surface.classList.remove('rowing-touch');
    this.input.el.interactBtn.classList.remove('offshore');
  }
  visit(k,parked=true){
    if(this.ride)return;
    this.cancelAction();
    const r=this.rides[k].root,p=vec(...STOPS[k].point);
    if(parked&&k!=='boat'&&flatDistance(p,r.position)>4){
      const spot=this.findLand(r.position);if(spot)p.copy(spot);
    }else if(parked&&k==='boat'&&flatDistance(r.position,p)>4){
      this.ui.toast('船已回到栈桥泊位');r.position.set(...HOME.boat);r.rotation.y=Math.PI;
    }
    this.player.placeAt(p);this.player.speed=0;this.player.vy=0;this.player.grounded=true;
    this.preferred=k;
    this.player.heading=this.follow.yaw=Math.atan2(p.x-r.position.x,p.z-r.position.z);
    this.follow.yawTarget=null;this.follow.pitch=.24;this.follow.snap();this.draw();
  }
  changeTime(i,instant=false){
    this.phase=i;
    const mood=DAY_PHASES[i];this.lighting.setTime(mood,instant);this.lights.applyScene(null,mood);
    this.audio.onScene({music:'coast'},mood);
    const quiet=mood==='night'||mood==='dusk';
    const changed=instant||quiet!==this.quiet;
    if(changed){
      const roster=climateCast(quiet,this.mail.state(this.vitals)==='offer');
      if(this.kite.active){
        this.kite.preserveRoster(roster);this.cast.sceneCast=roster;this.cast.refresh();
      }else if(this.beacon.active){
        this.beacon.preserveRoster(roster);this.cast.sceneCast=roster;this.cast.refresh();
      }else this.cast.applyScene({cast:roster});
    }
    this.net.sync(this.vitals,changed);
    this.quiet=quiet;this.draw();
  }
  setMenu(open,keepInput=false){
    if(open && this.spar.stance)this.spar.leave();
    // Never pause a half-finished action behind a panel of disabled buttons.
    if(open&&this.action)this.cancelAction();
    this.brakeHeld=false;
    this.audio.setVoicePaused(open,'roamMenu');
    this.menu.hidden=!open;this.panel.querySelector('[data-do="menu"]').setAttribute('aria-expanded',String(open));
    if(!keepInput){this.input.keys.clear();this.input.reset();}
    this.draw();
  }
  nearest(){
    const p=this.player.position;
    if(!this.ride && this.spar.near())return 'sparring';
    if(!this.ride && this.spar.nearBag())return 'bag';
    let nearest=null,best=Infinity;
    for(const [k,r] of Object.entries(this.rides)){
      const d=flatDistance(p,r.root.position);
      if(d>=(k==='boat'?3.65:2.75)||Math.abs(p.y-r.root.position.y)>=2.0)continue;
      if(k===this.preferred)return k;
      if(d<best){nearest=k;best=d;}
    }
    for(const [k,point] of Object.entries(this.services)){
      const d=flatDistance(p,point);
      if(k==='sleep'){
        // The cabin spans x=39.88..50.12, z=25.88..34.12. Keep the interaction
        // available throughout the interior, including its open doorway.
        if(!nearest&&p.x>40.04&&p.x<49.96&&p.z>26.04&&p.z<33.96&&p.y>-.25&&p.y<1.65)nearest=k;
        continue;
      }
      if(d<1.85&&d<best&&Math.abs(p.y-point.y)<1.0){nearest=k;best=d;}
    }
    if(this.net.near(p)){
      const d=flatDistance(p,this.cast.actors.get('fisherman').ch.object.position);
      if(!nearest||nearest==='meal'&&d<best){nearest='zhou';best=d;}
    }
    if(!this.ride&&this.mail.near(this,2.45)){
      const d=flatDistance(p,this.mail.speaker(this.vitals).ch.object.position);
      if(!nearest||d+.12<best)return 'letter';
    }
    if(!this.ride&&this.kite.near(p)&&(!nearest||flatDistance(p,this.kite.kid.ch.object.position)<best))return 'kite';
    if(this.beacon.near(this)&&(!nearest||nearest==='bike'&&this.beacon.age(this)<0))return 'beacon';
    return nearest;
  }
  visitService(k){
    if(this.ride||this.action)return;
    const p=this.services[k].clone();
    if(k==='sleep'){p.x+=1.15;p.y=0;}else p.z-=1.12;
    this.player.placeAt(p);this.player.speed=0;this.player.grounded=true;
    this.preferred=null;this.player.heading=this.follow.yaw=k==='sleep'?Math.PI/2:Math.PI;
    this.follow.yawTarget=null;this.follow.snap();this.draw();
  }
  findLand(p){
    for(const distance of [1.15,1.8,2.65,3.65])for(let i=0;i<12;i++){
      const a=i*Math.PI/6,x=p.x+distance*Math.cos(a),z=p.z+distance*Math.sin(a);
      const g=this.player.ground.probe(x,z,p.y+2.15,5);
      if(!g||g.y<this.sea+.16||Math.abs(g.y-p.y)>1.65||g.ny<.75)continue;
      const q=vec(x,g.y,z),safe=q.clone();this.player.collide(safe,this.map.colliders);
      if(flatDistance(q,safe)<.035)return q;
    }
    return null;
  }
  updateLandingPrompt(){
    const pos=this.rides.boat.root.position, last=this.landingSample;
    if(last && this.time<this.landingCheckAt)return;
    this.landingCheckAt=this.time+.28;
    if(last && Math.hypot(last.x-pos.x,last.z-pos.z)<.18 && Math.abs(last.y-pos.y)<.09)return;
    this.hasLanding=!!this.findLand(pos);
    if(last)last.copy(pos);
    else this.landingSample=pos.clone();
  }
  besideBoat(){
    const hull=this.rides.boat.root.position,p=this.player.position;
    return this.ride==='bike' && flatDistance(p,hull)<3.9 && Math.abs(p.y-hull.y)<2;
  }
  interact(){
    if(this.boarding)return;
    if(this.spar.duel){this.spar.leave();this.draw();return;}
    if(this.action==='braceLamp')return;
    if(this.action==='kiteLift'){this.kite.handle(this);return;}
    if(this.action==='net'){
      if(this.net.canPin(this.player)){
        this.vitals.netHelpedAt=this.vitals.townTime;this.vitals.remember('netHelp');
        this.save();
        this.net.say('就这么放。你扯的这边挺平，等干了我收上船。',this.time);
      }else this.net.say('不急，你先松手。我看着这头。',this.time);
      this.cancelAction();this.net.sync(this.vitals);return;
    }
    if(this.action){this.cancelAction();return;}
    if(this.ride){
      const k=this.ride,r=this.rides[k].root;
      if(k==='balloon'&&!this.landed){
        const site=this.flight.site;
        if(!site?.safe){this.ui.toast('飞到开阔草地或河滩后再着陆');return;}
        this.alt=site.floor;this.draw();return;
      }
      const transfer=this.besideBoat();
      if(transfer&&Math.abs(this.speed)>.8){this.ui.toast('先把自行车刹稳，再换船');return;}
      if(transfer){
        const step=new DockBoarding(this),yaw=this.follow.yaw;
        r.rotation.x=r.rotation.z=0;r.position.copy(this.player.position);this.follow.bumpAt=-1;
        this.leavePose();this.boarding=step;this.mount('boat');
        this.player.position.copy(step.from);this.follow.yaw=yaw;this.manualLook=1.5;
        this.draw();return;
      }
      const land=this.findLand(r.position);
      if(!land){this.ui.toast(k==='boat'?'靠近河滩或栈桥再上岸，可在行囊中返回泊位':'把载具停到平坦开阔处');return;}
      r.rotation.z=0;
      if(k==='bike'){r.rotation.x=0;r.position.copy(this.player.position);this.follow.bumpAt=-1;}
      this.leavePose();this.ride=null;this.follow.baseDist=null;this.player.placeAt(land);this.player.speed=0;this.player.grounded=true;
      if(k==='boat'){
        this.player.heading=Math.atan2(r.position.x-land.x,r.position.z-land.z);
        this.player.ch.heading=this.player.heading;
        this.follow.yawTarget=this.player.heading;
      }
      this.input.reset();this.draw();return;
    }
    const k=this.nearest();if(!k)return;
    if(k==='sparring'){this.spar.begin();return;}
    if(k==='bag'){
      if(this.spar.stance)this.spar.leave();
      else{
        const p=this.player.position,b=this.spar.bagBase;
        this.player.heading=Math.atan2(p.x-b.x,p.z-b.z);
        this.spar.command('strike');
      }
      this.draw();return;
    }
    if(k==='beacon'){this.beacon.begin(this);return;}
    if(k==='kite'){this.kite.handle(this);return;}
    if(k==='letter'){this.mail.begin(this);return;}
    if(k==='zhou'){
      if(this.net.stage==='mend'){
        this.action='net';this.actionTime=0;this.player.speed=0;
        this.net.pullEnd.copy(this.net.loose);
        this.net.say('搭把手？握着浮子绳，把这头带到缠红绳的系缆石上。',this.time);
      }else{
        this.net.talk(this.vitals,this.time);
        if(this.net.stage==='remember'&&this.vitals.remember('netReturn'))this.save();
        if(this.net.stage!=='carry')this.cast.gesture('fisherman','talk',3.0,this.player.position);
      }
      this.draw();return;
    }
    if(k==='sleep'&&this.dayTrip&&this.vitals.coastTrip==='home'&&!this.vitals.bedtime){
      // Skip to the next dusk without counting the wait as time spent asleep.
      const dusk=DAY_PHASES.indexOf('dusk');
      const periods=(dusk-this.vitals.phase+DAY_PHASES.length)%DAY_PHASES.length;
      this.vitals.advance(periods*PERIOD-this.vitals.elapsed);
      this.changeTime(this.vitals.phase,true);this.save();return;
    }
    if(this.services[k]){this.use(k);return;}
    this.mount(k);
  }
  mount(k){
    this.input.reset();
    this.manualLook=0;
    this.follow.frameTouchBoat=k==='boat'&&this.touchControls.matches;this.follow.frameBalloon=k==='balloon';
    this.preferred=null;this.ride=k;this.speed=0;this.travel=0;this.player.speed=0;this.player.ch.lookAt?.(null);
    if(k==='bike'){this.drive=new BicycleDrive();this.bikeHit=new BicycleContact();this.backSteps=new BackingSteps();}
    if(k==='boat'){
      this.landingSample=null;this.hasLanding=false;
      this.drive=new RowboatDrive();
      if(this.dayTrip&&this.vitals.coastTrip==='street'&&this.vitals.letterDeliveredDay!==null)this.advanceTrip('harbour');
    }
    const r=this.rides[k].root;this.player.position.copy(r.position);this.follow.yaw=r.rotation.y;this.follow.yawTarget=null;
    this.follow.baseDist=k==='balloon'?15.15:k==='boat'?6.3:4.8;
    if(k==='balloon'){
      this.alt=r.position.y;this.landed=true;this.flight=new BalloonFlight();
    }
    this.draw();
  }
  returnToBase(){
    const k=this.ride;if(!k)return;
    this.input.reset();this.leavePose();this.ride=null;this.follow.baseDist=null;
    const r=this.rides[k].root;r.position.set(...HOME[k]);r.rotation.set(0,k==='boat'?Math.PI:0,0);this.visit(k,false);
  }
  height(d){if(this.ride!=='balloon')return;this.alt=T.MathUtils.clamp(this.alt+d,this.sea,38);this.draw();}
  use(k){
    if(this.ride||this.action)return;
    if(this.services[k]&&this.nearest()!==k)return;
    if(k==='sleep')this.visitService('sleep');
    this.action=k;this.actionTime=0;this.player.speed=0;
    if(k==='sleep'||k==='shower')this.player.ch.setCapVisible?.(false);
    if(this.props[k]){this.props[k].visible=true;this.props[k].scale.setScalar(1);}
    if(k==='shower'){
      this.player.placeAt(this.services.shower.clone().add(vec(0,.055,-.06)));
      this.player.heading=Math.PI;
    }
    this.previousYaw=this.follow.yaw;this.actionCameraMoved=false;
    this.follow.yawTarget=this.player.heading+(k==='shower'?0:2.15);this.follow.baseDist=k==='shower'?3.25:2.35;
    if(k==='meal')this.props.meal.showBites(0);
    if(k==='shower'){
      const base=this.services.shower;
      const eye=base.clone().add(vec(.65,1.59,-2.92)),aim=base.clone().add(vec(.04,1.04,.04));
      this.follow.setShot(eye,aim);this.follow.shotLook.copy(aim);this.follow.camera.position.copy(eye);
    }
    if(k==='sleep'){
      const bed=this.services.sleep;
      const eye=bed.clone().add(vec(2.7,1.25,-.80)), aim=bed.clone().add(vec(0,.19,0));
      this.follow.setShot(eye,aim);
      this.follow.shotLook.copy(aim);
      this.follow.camera.position.copy(eye);
    }
    this.draw();
  }
  leavePose(){
    this.boarding=null;
    this.player.ch.setCapVisible?.(true);
    if(this.ride==='balloon'){this.rides.balloon.setBurn(0,0);this.rides.balloon.setLine(0,0,0);}
    this.follow.frameTouchBoat=false;this.follow.frameBalloon=false;
    this.pose.reset();this.player.ch.object.position.set(0,0,0);this.player.ch.pitch=0;this.player.ch.lean=0;
    this.player.ch.object.rotation.set(0,this.player.heading,0,'YXZ');
    this.player.ch.play('idle');
  }
  cancelAction(){
    if(!this.action)return;
    if(this.action==='braceLamp')this.beacon.abort(this);
    if(this.action==='kiteLift')this.kite.abort(this);
    if(this.mail.actor||this.action==='readMail')this.mail.cancel(this);
    const pulling=this.action==='net';
    if(this.props[this.action])this.props[this.action].visible=false;
    if(this.action==='sleep'||this.action==='shower')this.follow.clearShot();
    if(this.action==='meal')this.props.meal.showBites(0);
    this.stall.spray.visible=false;this.action=null;
    this.follow.baseDist=null;
    if(!pulling&&!this.actionCameraMoved)this.follow.yawTarget=this.previousYaw;
    for(const p of this.puffs)p.visible=false;
    this.leavePose();this.draw();
  }
  basis(yaw){this.fwd.set(-Math.sin(yaw),0,-Math.cos(yaw));this.right.set(Math.cos(yaw),0,-Math.sin(yaw));}
  point(x,y,forward){
    return this.tmp.copy(this.player.position).addScaledVector(this.right,x).addScaledVector(this.fwd,forward).addScaledVector(T.Object3D.DEFAULT_UP,y);
  }
  contact(side,leg,x,y,f,poleX,poleY,poleF){
    this.target.copy(this.point(x,y,f));this.pole.copy(this.point(poleX,poleY,poleF));this.pose.solve(side,leg,this.target,this.pole);
  }
  gesture(dt){
    const k=this.action,ch=this.player.ch,t=this.actionTime+=dt;
    if(k==='sleep'){
      if(t>=sleepDuration){
        const overnight=this.vitals.bedtime, fatigue=Math.round(this.vitals.fatigue);
        this.vitals.restInBed();
        if(overnight&&this.dayTrip&&this.vitals.coastTrip==='home')this.vitals.coastTrip='visit';
        this.cancelAction();this.changeTime(this.vitals.phase);
        this.save();this.ui.toast(overnight?'清晨醒来，今日体力上限 '+this.vitals.capacity+'%':
          '小睡醒来，疲劳 '+fatigue+' → '+Math.round(this.vitals.fatigue));
      }else sleepPose(this,t,dt);
      return;
    }
    const injured=getFlag('facial_gunshot')&&['coffee','water','meal'].includes(k);
    const slow=injured?1.28:1;
    const dur=(drinkMotion[k]?.duration??(k==='shower'?showerDuration:mealDuration))*slow;
    if(t>=dur){
      if(k==='meal')this.vitals.eat();
      if(k==='shower'){this.vitals.wash();this.player.ch.fightMarks?.set(0,0,0,0);}
      if(k==='water'){this.vitals.drink();this.save();this.ui.toast('喝完了水');}
      if(this.services[k]){
        this.save();
        this.ui.toast(k==='meal'?'吃完了鱼排三明治':'洗完澡，清爽了');
      }
      this.cancelAction();return;
    }
    ch.heading=this.player.heading;ch.play('idle');ch.update(dt);this.basis(ch.heading);
    if(k==='shower'){washPose(this,t);return;}
    if(k==='meal'){eatPose(this,t/slow,injured);return;}
    const p=this.props[k], mouth=this.pose.bones.bip01_mupperlip||this.pose.bones.head;
    const lip=mouth?mouth.getWorldPosition(vec()):this.point(0,1.55,.115).clone();
    if(mouth===this.pose.bones.head)lip.addScaledVector(this.fwd,.105);
    const m=drinkMotion[k],ease=T.MathUtils.smootherstep;
    const phase=t/slow;
    const lift=ease(phase,.16,m.lift)*(1-ease(phase,m.lower,m.down));
    const sip=ease(phase,m.lift-.18,m.lift+.42)*(1-ease(phase,m.lower-.12,m.down-.16));
    const tilt=k==='smoke'?m.angle:(.17*lift+(m.angle*(injured?.70:1)-.17)*sip);
    const propQ=new T.Quaternion().setFromEuler(new T.Euler(tilt,ch.heading+(k==='smoke'?-.29:.08),0,'YXZ'));
    const contact=lip.clone().addScaledVector(this.fwd,.006).addScaledVector(this.right,injured?.028:.009);
    contact.sub(vec(...m.lip).applyQuaternion(propQ));
    const centre=this.point(.19,k==='smoke'?1.09:1.01,.20).clone().lerp(contact,lift);
    const arc=Math.sin(lift*Math.PI);
    centre.addScaledVector(this.fwd,.10*arc).addScaledVector(this.right,.055*arc);
    this.pole.copy(this.point(.40+.08*lift,1.00+.19*lift,-.08+.09*arc));
    const grasp=ease(phase,0,.28)*(1-ease(t,dur-.26,dur));
    this.pose.hold(k,p,centre,propQ,this.pole,grasp);
    if(k==='smoke'){
      for(let i=0;i<this.puffs.length;i++){
        const age=t-2.72-i*.16,s=this.puffs[i];s.visible=age>=0&&age<1.75;
        if(!s.visible)continue;
        s.position.copy(lip).addScaledVector(this.fwd,.12+age*.18);s.position.x+=age*.18+.036*Math.sin(age*4+i);
        s.position.y+=age*.23;s.scale.setScalar(.053+age*.13);s.material.opacity=.32*(1-age/1.85);
      }
    }
  }
  waterClear(x,z,yaw){
    const p=this.player.ground;
    for(const [side,along] of [[0,0],[-.59,1.26],[.59,1.26],[-.59,-1.26],[.59,-1.26]]){
      const xx=x+side*Math.cos(yaw)-along*Math.sin(yaw),zz=z-side*Math.sin(yaw)-along*Math.cos(yaw);
      const top=waterColumnTop(this.map.district,xx,zz,this.sea);
      if(!Number.isFinite(top))return false;
      const g=p.probe(xx,zz,top,27);if(g&&g.y>this.sea-.12)return false;
      if(this.rockObstacles?.some(r=>Math.hypot(xx-r.x,zz-r.z)<r.radius))return false;
    }
    return true;
  }
  rideFrame(dt,colliders,look){
    if(this.boarding){
      if(this.boarding.step(this,dt))this.boarding=null;
      return;
    }
    const k=this.ride,r=this.rides[k],o=r.root,p=this.player,ch=p.ch;
    const {move,drive,keys}=this.input;
    let throttle=drive.throttle,turn=drive.steer;
    if(k==='balloon'){
      // Flight uses a directional stick; its keyboard axes stay independent.
      throttle=Number(keys.has('KeyW')||keys.has('ArrowUp'))-Number(keys.has('KeyS')||keys.has('ArrowDown'))||move.y;
      turn=Number(keys.has('KeyD')||keys.has('ArrowRight'))-Number(keys.has('KeyA')||keys.has('ArrowLeft'))||move.x;
    }
    const brake=this.brakeHeld||keys.has('Space');
    const boost=this.vitals.pace===Infinity ? this.input.runAmount : 0;
    const max=k==='bike'?(5.2+2.8*boost)*this.vitals.capacity/100:k==='boat'?(1.9+1.1*boost)*this.vitals.capacity/100:3;
    const prevYaw=o.rotation.y;
    const previousCrank=k==='bike'?this.drive.crank:0;
    if(k==='balloon'){
      const site=this.flight.site;
      const finalApproach=site?.safe&&this.alt<=site.floor+.12&&o.position.y<site.floor+1.5;
      this.speed=approach(this.speed,this.landed||finalApproach?0:throttle*max*(throttle<0?.55:1),dt);
      o.rotation.y-=turn*dt*1.18;
    }else{
      this.basis(o.rotation.y);
      const grade=k==='bike'?this.bikeHit.roadGrade(p.ground,p.position,this.fwd):0;
      advanceDrive(this.drive,dt,prevYaw,throttle,turn,brake,max,boost,grade);
      this.speed=this.drive.speed;o.rotation.y=this.drive.heading;
    }
    this.basis(o.rotation.y);
    const dx=k==='balloon'?this.fwd.x*this.speed*dt:this.drive.dx;
    const dz=k==='balloon'?this.fwd.z*this.speed*dt:this.drive.dz;
    if(k==='bike'){
      const x=p.position.x,z=p.position.z;
      const hit=this.bikeHit, incoming=this.speed;
      const dist=Math.sign(this.drive.travel)*Math.hypot(dx,dz),direction=this.rideDirection;
      if(dist)direction.set(dx/dist,0,dz/dist);else direction.copy(this.fwd);
      const solid=dist!==0&&hit.sweep(p.ground,colliders,p.position,direction,this.right,dist);
      const step=solid?Math.sign(dist)*Math.max(0,hit.clearance):dist;
      const moved=p.tryMove(direction.x*step,direction.z*step,dt,colliders);
      const along=(p.position.x-x)*direction.x+(p.position.z-z)*direction.z;
      // A body-height collider may also clip a move which the wheel cleared.
      const bodyHit=!solid&&Math.abs(dist)>.004&&(moved?along/dist<.20:
        p.ground.wall(x,p.position.y,z,dx,dz,p.radius+Math.abs(dist)));
      if(solid||bodyHit){
        const strength=hit.strike(incoming,solid?hit.incidence:1,solid?hit.side:0);
        if(strength){
          if(getSetting('shake')!==false)this.follow.bicycleBump(this.tmp.copy(this.fwd).multiplyScalar(Math.sign(incoming)),strength);
          if(this.audio.ctx&&this.audio.enabled())this.audio.burst(this.audio.ctx.currentTime+.006,{len:.11,freq:220+strength*220,q:.85,vel:.05+.12*strength,attack:.004});
        }
      }
      if(solid||bodyHit||!moved){this.speed=this.drive.speed=0;this.drive.crank=previousCrank;}
      hit.update(dt,solid||bodyHit?0:Math.abs(along));
      this.backSteps.update(Math.max(0,-along),this.drive);
      this.travel+=along;
      this.audio.bicycleMotion(dt,this.travel,along,this.drive.crank,throttle>.04?this.drive.crank-previousCrank:0,brake||throttle<-.08);
      o.position.copy(p.position).addScaledVector(this.fwd,-hit.sign*.065*hit.pulse);
      const impactPitch=-hit.sign*.12*hit.pulse;
      o.rotation.x=Math.atan(this.drive.grade)+impactPitch;
      o.position.y+=.55*Math.abs(Math.sin(impactPitch));
      o.rotation.z=this.drive.bank+.035*hit.hitSide*hit.pulse;
      r.fork.rotation.y=this.drive.fork+.10*hit.hitSide*hit.pulse;
      for(const wheel of r.wheels)wheel.rotation.x=-this.travel/.34;
      r.pedals.rotation.x=this.drive.crank;
      for(let i=0;i<r.footboards.length;i++){
        const sign=i?1:-1;
        r.footboards[i].rotation.x=-this.drive.crank+.11*sign*Math.sin(this.drive.crank)*this.drive.power;
      }
      ch.object.position.copy(this.right).multiplyScalar(-.65*Math.sin(o.rotation.z));ch.object.position.y=.41;
      ch.pitch=o.rotation.x-.24-.11*this.drive.power-.15*this.drive.rise+.17*this.drive.footMix;
    }else if(k==='boat'){
      const x=T.MathUtils.clamp(o.position.x+dx,-150,200),z=T.MathUtils.clamp(o.position.z+dz,this.map.district?25:38,175);
      if(x!==o.position.x||z!==o.position.z||o.rotation.y!==prevYaw){
        if(this.waterClear(x,z,o.rotation.y)){o.position.x=x;o.position.z=z;}
        else{this.speed=this.drive.speed=0;this.drive.yawRate=0;o.rotation.y=prevYaw;this.basis(prevYaw);}
      }
      const bx=o.position.x,bz=o.position.z;
      const bow=this.surface(bx+this.fwd.x*1.18,bz+this.fwd.z*1.18);
      const stern=this.surface(bx-this.fwd.x*1.18,bz-this.fwd.z*1.18);
      const port=this.surface(bx-this.right.x*.55,bz-this.right.z*.55);
      const starboard=this.surface(bx+this.right.x*.55,bz+this.right.z*.55);
      o.position.y=(bow+stern+port+starboard)*.25;
      o.rotation.x=T.MathUtils.damp(o.rotation.x,T.MathUtils.clamp((bow-stern)/2.36,-.17,.17),7,dt);
      o.rotation.z=T.MathUtils.damp(o.rotation.z,T.MathUtils.clamp((starboard-port)/1.10,-.13,.13),6,dt);
      this.wake.hull(o.position,o.rotation.y,this.speed);
      const phase=this.drive.phase;
      const square=1-T.MathUtils.smootherstep(phase,.40,.58)+T.MathUtils.smootherstep(phase,.83,.98);
      for(let j=0;j<2;j++){
        const s=j?1:-1;r.oars[j].rotation.y=this.drive.sweep[j];r.oars[j].rotation.z=this.drive.dip[j];
        const load=brake||this.drive.braking ? 1 : square*Math.abs(this.drive.effort[j]);
        r.bladeRoll[j]=T.MathUtils.damp(r.bladeRoll[j],.08+1.35*load,18,dt);
        r.sleeves[j].quaternion.setFromAxisAngle(r.shaftAxes[j],s*r.bladeRoll[j]);
        if(this.drive.catchStroke&&Math.abs(this.drive.effort[j])>.15){
          const blade=r.oars[j].localToWorld(this.tmp.set(s*1.06,-.19,.08));
          this.wake.stroke(blade,o.rotation.y,s,this.drive.effort[j]);
          this.life.stroke(blade,Math.abs(this.drive.effort[j])*(.60+.40*boost));
        }
      }
      if(this.drive.catchStroke)this.audio.oarStroke(Math.max(Math.abs(this.drive.effort[0]),Math.abs(this.drive.effort[1])));
      p.position.copy(o.position);ch.object.position.set(0,-.11,0);ch.pitch=0;
    }else{
      const flight=this.flight,site=flight.groundAt(o.position.x,o.position.z,o.rotation.y,p.ground,colliders,this.sea,this.time);
      // Checkpoint restores set altitude/landed after mount. Start suspended
      // at neutral heat so reopening an airborne basket does not drop it.
      if(flight.settle>=.45&&!this.landed&&o.position.y-site.floor>1)flight.reset(false);
      flight.wind(this.time,this.phase,o.position.y-this.sea,o.position.y-site.floor,this.landed);
      const x=T.MathUtils.clamp(o.position.x+(this.landed?0:dx)+flight.windX*dt,-130,193);
      const z=T.MathUtils.clamp(o.position.z+(this.landed?0:dz)+flight.windZ*dt,-90,130);
      const next=flight.groundAt(x,z,o.rotation.y,p.ground,colliders,this.sea,this.time);
      let support=site;
      if(next.minimum<=o.position.y+.16){o.position.x=x;o.position.z=z;support=next;}
      else {this.speed=approach(this.speed,0,dt);flight.site=site;flight.nextScan=0;}
      o.position.y=flight.lift(dt,o.position.y,this.alt,support,this.speed,this.landed);
      const settled=flight.settle>=.36;
      if(settled!==this.landed)this.nextDraw=0;
      this.landed=settled;
      const motion=this.landed?0:Math.min(1,Math.abs(flight.vy)*.22+Math.hypot(flight.windX,flight.windZ)*.75);
      o.rotation.z=T.MathUtils.damp(o.rotation.z,motion*(.035*Math.sin(this.time*1.34)-turn*.027),3,dt);
      o.rotation.x=T.MathUtils.damp(o.rotation.x,motion*(.023*Math.sin(this.time*.94)-throttle*.022),3,dt);
      r.setBurn(flight.burn,this.time);r.setLine(o.position.y-support.floor,this.speed,this.time);
      p.position.copy(o.position);ch.object.position.set(0,.168,0);ch.pitch=o.rotation.x;ch.lean=-o.rotation.z;
    }
    p.heading=o.rotation.y+(k==='boat'?Math.PI:0);ch.heading=p.heading;ch.lean=k==='bike'||k==='balloon'?-o.rotation.z:0;ch.play(k==='balloon'?'idle':'sit');ch.update(dt);
    this.basis(p.heading);this.pose.bind(ch);
    if(k==='bike'&&this.pose.bones.pelvis)this.seatCyclist(r);
    if(k==='boat')this.seatRower(r,brake||this.drive.braking);
    if(k==='bike'&&r.seatFit?.ch===ch)for(const leg of r.seatFit.legs){
      const {side,sign}=leg;
      this.target.copy(r.grips[side==='r'?1:0]);r.fork.localToWorld(this.target);
      this.pole.copy(this.point(sign*(.41-.055*this.drive.footMix),1.13-.20*this.drive.footMix,-.04));this.pose.gripBar(side,this.target,this.fwd,this.right,this.pole);
      this.pole.copy(this.point(sign*.21,.69,.48));this.pose.solve(side,true,leg.ankle,this.pole);
      const foot=this.pose.bones['foot_'+side],neutral=ch.standingFeet?.[side];
      if(foot&&neutral){
        this.pose.orient(foot,leg.board.getWorldQuaternion(this.strokeQ).multiply(neutral.rotation));
        if(this.drive.footMix>0)
          this.backSteps.orient(this.pose,side,foot,neutral.rotation,p.heading,this.right,this.drive.footMix);
      }
    }
    // A stationary touch still owns the view. After release allow a short look
    // around, then ease into following the vehicle along the shortest arc.
    if(this.input.lookId!=null||look.dx||look.dy)this.manualLook=2;
    else {
      this.manualLook=Math.max(0,this.manualLook-dt);
      if(this.manualLook<.6&&Math.abs(this.speed)>.45){
        const angle=o.rotation.y-this.follow.yaw;
        const error=Math.atan2(Math.sin(angle),Math.cos(angle));
        const blend=1-T.MathUtils.smoothstep(this.manualLook,0,.6);
        const turn=T.MathUtils.clamp(error*(1-Math.exp(-2*dt)),-1.75*dt,1.75*dt);
        this.follow.yaw+=blend*turn;
      }
    }
  }
  seatCyclist(bike){
    const p=this.player,ch=p.ch,bones=this.pose.bones,drive=this.drive,hull=bike.root;
    const mix=T.MathUtils.smoothstep(drive.footMix,0,1),rise=drive.rise;
    const seat=hull.localToWorld(this.target.set(.016*rise*Math.sin(drive.crank),
      1.025+.078*rise-.21*T.MathUtils.smoothstep(drive.footMix,.20,1),
      .135-.085*rise-.265*T.MathUtils.smoothstep(drive.footMix,0,.8)-.055*this.bikeHit.sign*this.bikeHit.pulse));
    ch.object.position.add(seat.sub(bones.pelvis.getWorldPosition(this.tmp)));
    if(bike.seatFit?.ch!==ch){
      const legs=[];
      for(const side of ['l','r']){
        const thigh=bones['thigh_'+side],calf=bones['calf_'+side],foot=bones['foot_'+side];
        if(!thigh||!calf||!foot)continue;
        const knee=calf.getWorldPosition(this.tmp);
        const reach=thigh.getWorldPosition(this.target).distanceTo(knee)+foot.getWorldPosition(this.target).distanceTo(knee);
        legs.push({side,sign:side==='r'?1:-1,board:bike.footboards[side==='r'?1:0],thigh,reach:reach-.002,ankle:vec()});
      }
      bike.seatFit={ch,legs};
    }
    // The two player rigs have different leg lengths. Transfer weight onto
    // the long (downstroke) leg only as far as that leg can actually reach.
    let drop=0;
    for(const leg of bike.seatFit.legs){
      const sole=ch.standingFeet?.[leg.side]?.height??.085;
      const ankle=leg.board.localToWorld(leg.ankle.set(0,.019+sole,.067));
      if(mix>0)ankle.lerp(this.backSteps.ankle(leg.side,p,this.fwd,this.right,drive,ch.standingFeet?.[leg.side]?.height??.085),mix);
      const hip=leg.thigh.getWorldPosition(this.tmp);
      const dx=ankle.x-hip.x,dz=ankle.z-hip.z;
      const vertical=Math.sqrt(Math.max(0,leg.reach*leg.reach-dx*dx-dz*dz));
      drop=Math.max(drop,hip.y-ankle.y-vertical);
    }
    if(drop>0)ch.object.position.y-=drop;
  }
  seatRower(boat,checking){
    const ch=this.player.ch,bones=this.pose.bones, hull=boat.root;
    if(!bones.pelvis)return;
    // The rower faces the transom. Carry roll and pitch through the hips first,
    // then apply the stroke above the waistband so the seat stays under the body.
    ch.object.quaternion.copy(hull.quaternion).multiply(this.sternFacing);
    if(boat.seatedCharacter!==ch){
      boat.seatedCharacter=ch;
      // Scale the seated hip clearance to the rig; the male and female sit
      // clips use different pelvis origins and upper-body proportions.
      boat.hipClearance=bones.spine_03
        ? .19*bones.pelvis.getWorldPosition(this.tmp).distanceTo(bones.spine_03.getWorldPosition(this.target))
        : .075;
    }
    const seat=hull.localToWorld(this.target.set(0,.343+boat.hipClearance,.066));
    ch.object.position.add(seat.sub(bones.pelvis.getWorldPosition(this.tmp)));

    const port=Math.sin(this.drive.sweep[0]),starboard=Math.sin(this.drive.sweep[1]);
    const reach=(starboard-port)*.5, turn=(starboard+port)*.5;
    if(bones.spine_01){
      const chest=bones.spine_01.getWorldQuaternion(this.strokeQ);
      const lateral=this.right.set(1,0,0).transformDirection(hull.matrixWorld);
      const vertical=this.rowUp.set(0,1,0).transformDirection(hull.matrixWorld);
      chest.premultiply(this.jointQ.setFromAxisAngle(lateral,.04+.45*reach-(checking?.07:0)));
      chest.premultiply(this.jointQ.setFromAxisAngle(vertical,-.50*turn));
      this.pose.orient(bones.spine_01,chest);
    }
    for(const [i,side] of [[0,'r'],[1,'l']]){
      const sign=i?1:-1, oar=boat.oars[i];
      this.target.copy(boat.grips[i]);oar.localToWorld(this.target);
      // Use the same tilted shaft axis as the mesh for pronation and finger curl.
      this.right.copy(boat.shaftAxes[i]).multiplyScalar(-sign).transformDirection(oar.matrixWorld);
      this.rowUp.set(0,1,0).transformDirection(hull.matrixWorld);
      this.fwd.crossVectors(this.rowUp,this.right).normalize();
      const feather=(1-boat.bladeRoll[i]/1.43)*Math.abs(this.drive.effort[i]);
      this.fwd.applyAxisAngle(this.right,.23*feather);
      this.rowUp.crossVectors(this.right,this.fwd).normalize();
      hull.localToWorld(this.pole.set(sign*.46,.56,-.17+.13*reach));
      this.pose.gripBar(side,this.target,this.fwd,this.right,this.pole,this.rowUp);

      const neutral=ch.standingFeet?.[side];
      boat.shoeRest.localToWorld(this.target.set(sign*.15,neutral?.height??.085,-.085));
      hull.localToWorld(this.pole.set(sign*.19,.66,.41));
      this.pose.solve(side,true,this.target,this.pole);
      if(neutral&&bones['foot_'+side]){
        boat.shoeRest.getWorldQuaternion(this.strokeQ).multiply(this.sternFacing).multiply(neutral.rotation);
        this.pose.orient(bones['foot_'+side],this.strokeQ);
      }
    }
  }
  update(dt,colliders,look){
    if(!this.active)return false;
    if(!this.available()||document.hidden||this.chart.isOpen){
      if(this.spar.blockInput!=null)this.spar.releaseBlock();
      if(this.spar.pressId!=null)this.spar.cancelPress();
      return true;
    }
    if(!this.menu.hidden){
      if(!this.input.move.x&&!this.input.move.y)return true;
      this.setMenu(false,true);
    }
    this.time+=dt;
    const boarding=!!this.boarding,beforeX=this.player.position.x,beforeZ=this.player.position.z;
    this.pose.bind(this.player.ch);this.pose.reset();
    this.spar.recovery.reset();this.spar.playerBoxer.reset();
    this.spar.stepCollision(colliders);
    if(flatDistance(this.player.position,this.services.shower)<6)colliders.push(...this.stallBoxes);
    if(flatDistance(this.player.position,this.services.sleep)<4)colliders.push(this.bedBounds);
    if(!this.beacon.outside(this.player.position))for(const lamp of this.beacon.lamps)colliders.push(lamp.bounds);
    if(!this.ride||this.ride==='bike')for(const [k,r] of Object.entries(this.rides)){
      if(k===this.ride||flatDistance(r.root.position,this.player.position)>4)continue;
      r.root.updateMatrixWorld();colliders.push(r.obstacle.copy(r.bounds).applyMatrix4(r.root.matrixWorld));
    }
    if(this.action&&(look.dx||look.dy))this.actionCameraMoved=true;
    if(this.action && this.action!=='net' && (this.input.move.x||this.input.move.y))this.cancelAction();
    const inBed=this.action==='sleep', handing=this.action==='takeMail'||this.action==='giveMail';
    if(this.ride)this.rideFrame(dt,colliders,look);
    else if(this.action==='net')this.net.pull(dt,this);
    else if(this.action==='kiteLift')this.kite.hold(this,dt);
    else if(this.action==='braceLamp')this.beacon.assist(this,dt,colliders);
    else if(handing||this.action==='readMail')this.mail.perform(this,dt,colliders);
    else if(this.action)this.gesture(dt);
    else if(this.spar.duel)this.spar.movePlayer(dt,colliders,look);
    else this.player.update(dt,this.input.move,this.input.runAmount,this.follow.yaw,colliders,Math.min(this.vitals.pace,6*this.vitals.capacity/100));
    this.spar.update(dt,colliders);
    const metres=boarding?0:Math.hypot(this.player.position.x-beforeX,this.player.position.z-beforeZ);
    if(this.dayTrip){
      if(this.vitals.coastTrip==='harbour'&&this.ride==='boat'){
        this.travel+=metres;
        if(this.travel>=5)this.advanceTrip('home');
      }
    }
    const travelEffort=this.ride==='balloon'?0:Math.min(1,metres/Math.max(.001,dt)/(this.ride==='boat'?3:6));
    const boxingEffort=this.spar.dodge>0 ? .82 : this.spar.strike ? (this.spar.strike.heavy ? .78 : .52) : 0;
    const effort=Math.max(travelEffort,boxingEffort);
    if(!inBed&&!handing)this.vitals.advance(dt,effort,this.ride==='bike');
    if(this.phase!==this.vitals.phase){this.changeTime(this.vitals.phase);this.save();}
    const offscreenWharf=this.player.position.z<23 && this.cast.actors.get('fisherman')?.inView===false;
    const distantWharf=this.touchControls.matches && !this.follow.shot && this.action!=='net' &&
      (this.ride==='bike'&&this.lighting.streetAir>.5 || !this.ride&&offscreenWharf);
    this.harbourElapsed+=dt;
    const updateWharf=!distantWharf || this.harbourElapsed>=.10;
    this.net.update(this,updateWharf);
    this.mail.update(this,dt);
    if(this.beacon.active&&this.beacon.outside(this.player.position))this.beacon.leave();
    if(!this.beacon.active)this.kite.update(this,dt);
    this.beacon.update(this,dt);
    if(this.time>=this.nextSave){this.save();this.nextSave=this.time+5;}
    const boat=this.rides.boat.root.position;
    if(this.ride!=='boat')boat.y=this.surface(boat.x,boat.z);
    this.wake.update(dt,boat,this.rides.boat.root.rotation.y);
    if(updateWharf){
      this.life.update(this.harbourElapsed,this.player.position,DAY_PHASES[this.phase],this.ride,this.ride?this.speed:this.player.speed,this.rides.boat.root.rotation.y);
      this.harbourElapsed=0;
    }
    if(this.time>=(this.nextDraw||0)){
      const pos=this.player.position, distance=this.ocean?.shoreDistance(pos.x,pos.z);
      this.audio.setShoreDistance(distance==null ? null : Math.hypot(distance,Math.max(0,pos.y-this.sea)));
      this.draw();this.nextDraw=this.time+.10;
    }
    return true;
  }
  draw(){
    if(!this.active)return;
    const k=this.ride,near=!k&&this.nearest(),act=this.action;
    this.panel.classList.toggle('mail-shot',act==='takeMail'||act==='giveMail'||act==='readMail');
    this.panel.classList.toggle('yard-hud',this.spar.stance||near==='sparring'||near==='bag');
    const set=(el,t)=>{if(el.textContent!==t)el.textContent=t;};
    const mailStage=this.mail.state(this.vitals),mailLabel=this.mail.label(this.vitals);
    const place=k?NAMES[k]:near==='bag'?'货场沙袋':near==='sparring'?'货场拳手':near==='beacon'?'西闸信号堤':near==='kite'?'内尔':near==='letter'?(mailStage==='offer'?'邮递员莫里斯':'玛莎太太'):near==='zhou'?'老乔':near?(SERVICE_NAMES[near]||STOPS[near].name):'伯明翰 · 灰闸';
    set(this.status,phaseNames[DAY_PHASES[this.phase]]+' · '+place);
    const touch=this.touchControls.matches;
    const touchBoat=touch&&k==='boat';
    if(touchBoat&&!this.boarding)this.updateLandingPrompt();
    this.input.el.surface.classList.toggle('rowing-touch',touchBoat);
    this.input.el.interactBtn.classList.toggle('offshore',touchBoat&&!this.hasLanding);
    const tap=touch?'点':'按 E 或点', hold=touch?'按住':'按住 E 或';
    let hint=touch?'左侧轻推走，再向前推就跑；右侧拖动环视':'步行或前往载具停放点，打开行囊可使用物品';
    if(near)hint=SERVICE_NAMES[near]?`${tap}右侧按钮`+NAMES[near]:'靠近'+NAMES[near]+`，${tap}右侧按钮`;
    if(k==='bike')hint=touch?'轻推骑行，再向前推加速；后拉倒车':'向前踩踏，向后先刹停、按住双脚蹬地倒车；空格或刹车键停车';
    if(k==='boat')hint=touch?(this.hasLanding?'已靠岸，点「上岸」下船':'轻推划船，再向前推快划；松手滑行'):'向前划桨，左右带动船头，松桨滑行；空格或压桨键刹停';
    if(k==='boat'&&flatDistance(this.player.position,this.net.work)<17){
      hint=this.net.stage==='mend'?`橙色浮子旁，老乔正在补吊货网。划近河滩，${tap}「上岸」。`:
        this.net.stage==='remember'?'老乔的网在驳船船头。他今天去了玛莎杂货铺。':'驳船和缠红绳的系缆石就在前面。';
    }
    if(k==='balloon'){
      const site=this.flight.site;
      const agl=site?Math.max(0,this.player.position.y-site.floor):0;
      const rate=this.flight.vy;
      let state='平飞';
      if(this.landed)state='已落稳';
      else if(site?.safe&&this.alt<=site.floor+.12&&agl<.45)state='缓落';
      else if(this.alt>this.player.position.y+.6&&rate<=.20)state='升温';
      else if(this.alt<this.player.position.y-.6&&rate>=-.20)state='排气';
      else if(Math.abs(rate)>.20)state=rate>0?'上升':'下降';
      set(this.status,phaseNames[DAY_PHASES[this.phase]]+' · 热气球 · '+state+' · '+(site?.reason==='水面'?'离水 ':'离地 ')+agl.toFixed(1)+' 米');
      if(this.landed)hint=touch?'点「升高」加热起飞，点「出吊篮」下地':'R 加热升高，F 降低，E 出吊篮';
      else if(site&&!site.safe)hint='下方'+site.reason+'，移向开阔草地或河滩';
      else if(site&&this.alt<=site.floor+.12)hint=agl<1.5?'低空收速，等吊篮停稳后下地':'正在下降至落点，也可升高放弃着陆';
      else hint=touch?'推杆控制航向，点「着陆」缓降至下方空地':'R / F 升降，方向键控制航向，E 着陆';
    }
    if(act)hint=NAMES[act]+'中，移动可取消';
    if(!k&&!near&&!act&&this.net.stage==='remember'&&flatDistance(this.player.position,this.net.bow)<8)hint='网已经收在船头了。去玛莎太太的店门口能找到老乔。';
    if(near==='zhou'&&!act)hint=this.net.stage==='mend'?`老乔正穿线。${tap}「帮忙拉网」握住浮子绳。`:`${tap}「和老乔聊」`;
    if(act==='net')hint=this.net.canPin(this.player)?`到了。${tap}「放好吊货网」让网摊在石头上。`:
      '拉着浮子绳走向红绳系缆石（还差 '+flatDistance(this.net.pullEnd,this.net.pin).toFixed(1)+' 米）';
    const mailNear=!act&&this.menu.hidden&&(!k||k==='bike')&&this.mail.near(this,k?4.5:2.8);
    const mailButton=$('#mailOffer');
    mailButton.toggleAttribute('hidden',!mailNear||near==='letter'&&!k);
    set(mailButton,(k?'停车':'')+mailLabel);
    if(mailNear){
      const mailTap=near==='letter'?tap:(touch?'点':'按 G 或点');
      hint=k?`刹稳后点「停车${mailLabel}」${touch?'':'或按 G'}`:`${mailTap}「${mailLabel}」`;
    }
    if(act==='takeMail'||act==='giveMail')hint='正在递信，移动可取消';
    if(act==='readMail')hint=`收音机旁的来信，移动即可返回`;
    const mailNote=$('#mailNote');
    mailNote.toggleAttribute('hidden',mailStage!=='carrying');set(mailNote,'行囊里有一封信 · 送给旧街条纹雨棚下的玛莎太太');
    const speech=$('#netSpeech');
    const caption=this.speech.caption(this.time);
    speech.toggleAttribute('hidden',!caption);
    if(caption)set(speech,caption);
    if(near==='sleep'&&!act)hint=this.vitals.bedtime?`${tap}「睡到清晨」上床`:`${tap}「小睡」上床休息半个时段`;
    if(near==='sleep'&&!act&&this.dayTrip&&this.vitals.coastTrip==='home'&&!this.vitals.bedtime)hint=`${tap}「等到黄昏」，再上床过夜`;
    if(near==='kite'&&!act)hint=this.kite.stage==='ready'?`风筝线接好了，${tap}右侧按钮帮小孩举起来。`:`河滩上的红风筝。${tap}右侧按钮。`;
    if(!near&&!act&&!k&&this.kite.active&&flatDistance(this.player.position,this.kite.home)<14){
      if(this.kite.stage==='ready')hint='小孩抱着接好线的红风筝。走到他身边可以帮忙放飞。';
      else if(this.kite.stage==='wind')hint='拖船道上，小孩正迎着风放一只红风筝。';
    }
    if(act==='kiteLift')hint=this.kite.canRelease()?`听见「放」了！${tap}「松手放飞」。`:'举稳，等小孩拉开线。移动可放下风筝。';
    const lampAge=this.beacon.age(this);
    if(!act&&this.beacon.active&&flatDistance(this.player.position,this.beacon.home)<15&&(!near||near==='beacon'||k==='bike')){
      if(lampAge<0)hint=k==='bike'?`堤边有人在修歪掉的引路灯。刹稳后${tap}「下车」。`:near==='beacon'?`${hold}「帮他扶灯」，替他扶正灯架。`:'他在堤边托着一盏歪灯，走近可以帮忙。';
      else if(near==='beacon')hint=`${tap}「看引路灯」查看灯架。`;
    }
    if(act==='braceLamp')hint=this.beacon.aligned?`${hold}「扶稳」直到他扣紧（`+Math.floor(this.beacon.fraction*100)+'%）；移动可取消。':'正在走到灯架旁。';
    for(const [id,value] of [['roamFood',this.vitals.food],['roamClean',this.vitals.clean],['roamHealth',this.vitals.health],['roamWater',this.vitals.water],['roamFatigue',this.vitals.fatigue]]){
      const meter=document.getElementById(id),num=Math.round(value);
      if(meter.value!==num)meter.value=num;
      set(meter.nextElementSibling,String(num));
    }
    const needs=[];
    if(this.vitals.food<=25)needs.push('饿了，去玛莎太太的店吃饭');
    if(this.vitals.clean<=20)needs.push('身上脏了，去小屋洗澡');
    if(this.vitals.water<=22)needs.push('口渴，打开行囊喝水');
    if(this.vitals.fatigue>=65)needs.push('累了，回小屋上床休息');
    if(this.vitals.capacity<100)needs.push('昨晚缺觉，今日体力上限 '+this.vitals.capacity+'%');
    if(this.vitals.food<=20||this.vitals.clean<=20||this.vitals.water<=12)needs.push(this.vitals.health>15?'健康正在下降':'身体虚弱');
    else if(this.vitals.health<99&&this.vitals.food>=45&&this.vitals.clean>=40&&this.vitals.water>=30)needs.push('健康正在恢复');
    if(this.vitals.pace<=1.4)needs.push('只能慢走');else if(this.vitals.pace<Infinity)needs.push('无法冲刺');
    const note=$('#roamNeedsHint');set(note,needs.join(' · '));note.toggleAttribute('hidden',!needs.length);
    this.menu.querySelector('[data-do=daytrip]').toggleAttribute('hidden',!!this.dayTrip);
    const trip=document.getElementById('coastTripHint');
    const directions=this.chart.hint()||(this.dayTrip?this.tripHint():'');
    trip.toggleAttribute('hidden',!directions);
    if(directions)set(trip,directions);
    if(this.boarding)hint='车已停好，正在跨进船舱';
    else if(getFlag('facial_gunshot')&&k==='boat'&&this.hasLanding)hint='船帮已经贴岸。听见靠木轻响，可以上岸。';
    if(near==='sparring')hint='货场拳手抬了抬手套。点「切磋」过几招，也可以直接走开。';
    if(near==='bag')hint='靠近沙袋练拳，连击第三下会把它荡远。';
    set(this.detail,this.spar.hint()||hint);
    const rematching=near==='sparring'&&this.time<this.spar.rematchAt;
    const can=!!(k||act||near)&&!this.spar.duel&&!rematching&&!(near==='bag'&&this.spar.stance);
    document.body.classList.toggle('near',can);
    const netButton=act==='net'?(this.net.canPin(this.player)?'放好吊货网':'松手'):this.net.stage==='mend'?'帮忙拉网':'和老乔聊';
    const localAction=!act&&near==='bag'?'打沙袋':!act&&near==='sparring'?'切磋':act==='braceLamp'?'扶稳':act==='kiteLift'?(this.kite.canRelease()?'松手放飞':'举稳'):act==='net'?netButton:null;
    const nearbyLabels={bike:'骑车',boat:'上船',balloon:'登篮',meal:'吃饭',shower:'洗澡',letter:mailLabel,kite:this.kite.label(),zhou:netButton,beacon:this.beacon.label(this),sleep:this.vitals.bedtime?'睡到清晨':this.dayTrip&&this.vitals.coastTrip==='home'?'等到黄昏':'小睡'};
    const endAction=this.panel.classList.contains('mail-shot')?'离开':this.services[act]?'取消':'收起';
    set(this.input.el.interactBtn,localAction||(act?endAction:k?({bike:this.besideBoat()?'停车换船':'下车',boat:'上岸',balloon:this.landed?'出吊篮':this.flight?.site?.safe?'着陆':'找落点'}[k]):nearbyLabels[near]||'交互'));
    this.brakeButton.toggleAttribute('hidden',k!=='bike'&&k!=='boat');set(this.brakeButton,k==='boat'?'压桨':'刹车');
    $('#flightControls').toggleAttribute('hidden',k!=='balloon');this.panel.querySelector('[data-do="return"]').toggleAttribute('hidden',!k);
    for(const b of this.menu.querySelectorAll('[data-onfoot]'))b.toggleAttribute('disabled',!!k||!!act);
    this.menu.querySelector('[data-do="wait"]').toggleAttribute('disabled',!!act);
  }
}

