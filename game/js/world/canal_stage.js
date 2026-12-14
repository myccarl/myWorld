import {followGrip} from './story_hands.js';
import * as T from 'three';
import {getFlag} from '../state.js';
import {audio} from '../audio/audio.js';
import {group,V,ease,label} from './story_objects.js';
import {LockStage,PI,at,head,hand,batch} from './lock_stage.js';
import {weather} from './canal_weather.js';
import {dock,barge,cargo,lineTube} from './canal_set.js';
import {handTakes} from './hand_take.js';
import {resetHands} from './story_hands.js';
import {releaseObject} from './weigh_room_cast.js';

const deck=.32,bank=(x,z)=>V(x,deck,z);
const centre=(a,b,k=.5)=>a.clone().lerp(b,k);
const failure=[.81,1.91],caught=3.04,impact=1.24;
export async function build(w){
  const s=new Canal(w);
  try{
    await Promise.all([s.actors(['hero','player','carver','slater','fisherman']),barge(s)]);
    s.rain=weather(s);dock(s);s.props();return s;
  }catch(e){s.dispose();throw e;}
}

class Canal extends LockStage{
  // 近景也在同一片码头里拍，保留实时水面、雨幕和驳船。换句时交回人物和摄影机。
  line(key,i,line){
    super.line(key,i,line);
    this.handInsert?.take.root.removeFromParent();
    this.handInsert=null;
    const act=line[2]?.act;
    if(act?.shot!=='hands')return;
    const take=handTakes.select(act.do,key,i);
    if(!take?.quay||!this.people[take.actor]?.ch.object.getObjectByName(take.rig))return;
    this.inserts??={frame:u=>this.insertFrame(u),dispose:()=>{
      for(const t of this.insertProps)releaseObject(t.root);
    }};
    this.insertProps??=new Set();
    this.insertProps.add(take);
    this.handInsert={take};
    take.dress();
    this.scene.add(take.root);
    if(take.seconds>this.duration&&line[2].vo)this.length=take.seconds;
  }
  insertFrame(u){
    if(!this.handInsert)return;
    const {take}=this.handInsert,t=take.seconds*u/this.duration;
    const {ch,root,ik}=this.people[take.actor];
    this.faces.restore();resetHands(ch);ik.reset();
    this.wrap.visible=this.battery.visible=false;
    if(take.actor==='player')this.people.hero.root.visible=false;
    const [x,y,z,heading]=take.quay;
    root.visible=true;
    root.position.set(x,y,z);root.rotation.set(0,heading,0);
    take.root.position.copy(root.position);take.root.quaternion.copy(root.quaternion);
    take.pose(ch,t);take.seek(t);
    const view=take.views?.findLast(v=>t>=v.at)??take;
    const focus=root.localToWorld(V(...view.look));
    const offset=root.localToWorld(V(...(this.phone&&view.eyePortrait||view.eye))).sub(focus);
    this.shot(focus,offset,2*offset.length()*Math.tan(21*PI/180),.038);
    return this.scene;
  }
  props(){
    this.shake=.0058;this.squint=.36;
    this.rope=lineTube(this,.026);
    this.splash=V();
    const box=this.battery=group(this.scene),iron=this.mat('iron',0xb89d7b,.29);
    this.block(box,this.mat('oak',0x976648),.49,.327,.332,0,0,0);
    for(const d of [-1,1]){
      this.block(box,iron,.052,.35,.35,d*.17,0,0);
      this.post(box,iron,.022,.12,d*.114,.218,0);
    }
    this.post(box,iron,.023,.249,0,.27,0).rotation.z=PI/2;
    for(const d of [-1,1]){
      const sign=label(box,'CELL  12',.216,.102,'#d5b373','#241e1b',0,0,d*.168);
      sign.rotation.set(0,d===1?0:PI,0);
    }
    batch(box);
    const cap=this.cap=group(this.scene),felt=this.mat('cloth',0x53504c);
    this.solid(cap,new T.SphereGeometry(.122,18,10),felt).scale.set(1,.65,1.25);
    this.post(cap,felt,.114,.016,0,-.042,.076).scale.z=.88;
    this.wrap=this.post(this.scene,this.mat('cloth',0xd0bf93,.46),.052,.107);
    this.people.slater.ch.setCapVisible(false);this.people.carver.ch.setCapVisible(false);
  }
  durationFor(key,i){
    return ({barge:[1.44,2.55,6,6],barge_save:[5.84,1,1,3.5,6.45],barge_leave:[4.6,3.76,3.28],
      n1:[6,2.9,2.8,2.54,4,4],jo_ferry:[5,4,4,5],bridge:[5,2.22,4],feel_the_rail:[5,1,4]})[key]?.[i]||2.55;
  }
  effect(t,fn){
    if(this.prev<t&&this.t>=t&&audio.active)fn();
  }
  play(key,i,t,u){
    const saving=key==='barge_save',haul=saving&&i===0,leaving=key==='barge_leave',sinking=saving&&i===4;
    const ferry=key==='jo_ferry'||key==='n1'&&i===5,bridge=key==='bridge'||key==='feel_the_rail';
    const boat=this.boat,storm=key==='barge'||leaving||saving;
    const running=storm&&!sinking&&!(saving&&i===5)&&!(leaving&&i>0);
    const sink=sinking?u:running?0:6.45;
    const clock=t+(key==='barge'?i*2:7.2);
    const turn=ease(sink,0,impact),flood=ease(sink,impact,6.13);
    const slam=Math.sin(Math.max(0,sink-impact)*14)*Math.exp(-Math.abs(sink-impact)*3);
    this.wall.visible=!storm&&!ferry;this.path.visible=!bridge;this.bridge.visible=bridge;
    this.rope(null);this.battery.visible=this.cap.visible=this.wrap.visible=false;this.splash.set(0,0,0);
    this.stats={};this.hold.visible=this.sail.visible=!ferry;boat.visible=storm||ferry;
    const drift=key==='barge'&&i===0?-.59*(1-ease(u,0,1.65)):0;
    const angle=.09*Math.sin(clock*1.62)+drift-.13+turn*1.22;
    if(ferry){
      boat.position.set(i===3?-4*ease(u,0,5):0,.39+.074*Math.sin(clock*3),1.57);
      boat.rotation.set(.03*Math.sin(clock*4),.013,.01);
    }else{
      // Keep the stem against the gate once struck, then settle stern first.
      const contact=-7.02+Math.max(5.96*Math.cos(angle),4.74*Math.cos(angle)+.95*Math.sin(angle));
      boat.position.set((.16*Math.sin(clock*.93)-.28)*(1-turn)+contact*turn,
        .46+.097*Math.sin(clock*3.3)-3.32*flood+.13*slam,-.98-.46*turn+.15*Math.sin(clock*2));
      boat.rotation.set(.108*Math.sin(clock*3.7)+slam*.27+.19*flood,angle,.04*Math.cos(clock*4.3)-.16*Math.sin(flood*PI),'YXZ');
    }
    boat.updateWorldMatrix(true,false);
    const loft=key==='barge'&&i===0?.08:key==='barge'&&i===1?ease(u,.21,1.48):1;
    this.flap(clock,loft);cargo(this,clock,sink);
    if(!boat.visible)for(const obj of this.crates)obj.root.visible=false;
    const dead=getFlag('brum_killed');
    this.victim=dead?'carver':'slater';
    if(running){
      const pull=haul?ease(u,3.26,5.81):saving?1:0;
      this.first=this.sailor(this.victim,-1.05,pull,true,clock,u,haul);
      if(!dead)this.second=this.sailor('carver',4.17,pull,false,clock,u,haul);
      if(key==='barge'&&i===0){
        this.cap.visible=true;this.cap.position.copy(head(this.first)).add(V(.85+2.6*u,.27+.56*Math.sin(3*u)-1.49*u,.42+u*.74));
        this.cap.rotation.set(2*u,5*u,-4*u);
      }
    }
    if(key==='barge')this.establish(i,t,u);
    else if(haul)this.rescue(t,u);
    else if(saving)this.afterRescue(i,t,u);
    else if(leaving)this.leave(i,t,u);
    else if(ferry)this.ferry(key,i,t,u);
    else if(bridge)this.gap(key,i,t,u);
    else this.pathShot(key,i,t,u);
    const wet=ferry?1:storm?1-ease(flood,.11,.62):0;
    this.rain(clock,boat,wet,this.splash);
  }
  sailor(id,x,pull,front,clock,u,haul){
    const sign=front?-1:1;
    const boat=this.boat,p=at(boat,x+sign*.305,.006,-.301);
    const anchor=at(boat,x,1.43,0),heave=Math.sin(11*u)*pull*(1-pull);
    const ground=bank(front?-.74:.3,3.47);
    p.lerp(ground,pull);p.y-=Math.sin(pull*PI)*(.92+.14*heave);
    const heading=(front?-2.53:2.52)+boat.rotation.y*(1-pull);
    const a=this.pose(id,p,heading,'deck_stumble',clock+(front?1:2.2),.255,
      -.013+.057*Math.sin(clock*3)-pull*.085,boat.rotation.x*.6,front?-.23:.34);
    const close=front?'l':'r',free=front?'r':'l';
    const reachTime=haul?ease(u,2.29,2.99):0;
    const grip=at(a.root,front?.19:-.22,1.28+.1*Math.sin(clock*6),-.47);
    const lowered=at(a.root,front?-.19:.19,1,-.34);
    const mast=V(0,1,0).applyQuaternion(boat.quaternion),dir=V(-sign*.46,0,.89).applyQuaternion(boat.quaternion);
    const r=front?.079:.06;
    this.grip(a,close,centre(anchor,lowered,ease(pull,0,.2)),mast,dir,1,r*.61);
    const freeHand=centre(at(boat,x,1.11,0),grip,Math.max(reachTime,pull));
    this.grip(a,free,freeHand,mast,dir,1,r*.61);
    this.face(a,bank(-1.1,3.77),this.key==='barge'||this.key==='barge_leave'?.56+.36*Math.sin(clock*9):0);
    if(front&&!pull)this.stats.mastGap=+hand(a,close).distanceTo(anchor).toFixed(3);
    return a;
  }
  carry(a,k,walking=false){
    const box=this.battery,injured=!!getFlag('brum_hero_hand');
    const side=(injured?-1:1)*(1-2*k),lift=Math.sin(k*PI),bounce=.021*Math.cos(this.t*8);
    box.visible=true;
    box.position.copy(at(a.root,.348*side,1.296-lift*.33+bounce,-.176-.24*lift));
    box.quaternion.copy(a.root.quaternion);box.rotateY(PI/2-.84*side);box.rotateZ(.082+.038*Math.cos(this.t*(walking?8:3)));
    // A quarter of the crossing is double support. Switch the lead only
    // within that interval, keeping both hands on separate parts of the bar.
    const lead=side>=0?1:-1;
    const axis=V(1,0,0).applyQuaternion(box.quaternion);
    for(const d of [lead,-lead]){
      const arm=d>0?'r':'l',w=ease(d*side,-.68,-.22);
      if(w<1)this.reach(a,arm,at(a.root,d*.22,1.04,-.196));
      const local=V(.055*d,.27,0);
      const pad=this.grip(a,arm,box.localToWorld(local.clone()),axis,V(-d,-.26,-.32).applyQuaternion(a.root.quaternion),w,.023);
      if(d===lead)followGrip(box,local,pad);
    }
    if(injured){
      this.wrap.visible=true;this.wrap.position.copy(hand(a,'r'));
      this.wrap.quaternion.copy(a.ik.bones.hand_r.getWorldQuaternion(new T.Quaternion()));
    }
  }
  portrait(a,dist=2.05,side=.32,wide=false){
    const h=head(a).add(V(0,wide?-.233:-.096,0)),eye=at(a.root,side,1.6,-dist);
    if(this.battery.visible&&a.id==='hero')h.lerp(at(this.battery,0,.24,0),this.phone?.41:.23);
    const y=wide?1.79:1.13;
    this.shot(h,eye.sub(h),this.phone?y*1.52:y,.056);
  }
  establish(i,t,u){
    const first=this.first,h=head(first),mobile=this.phone;
    const p=this.pose('player',bank(-1.86,3.52),.07,'idle_weight_shift',t,.72,-.084);
    const hero=this.pose('hero',bank(-.23,3.85),.93,'idle_breathing',t,.57,-.064,.034,.32);
    this.carry(hero,0);this.face(hero,head(p));this.face(p,h);
    if(i>=4)p.root.visible=false;
    if(i===0){
      this.effect(1.09,()=>audio.thunder());
      const target=V(-.92,.46,-.94);
      this.shot(target,mobile?V(14-u,7.8,3.6):V(9.2-u*1.73,4.91,11.62),mobile?17.65:9.68,-.047);
    }else if(i===1){
      const pos=at(this.boat,1.04,.68,.35);
      this.shot(pos,mobile?V(-.66,1.87,2.11):V(-.78,1.85,3.13),mobile?4.42:2.98,-.061);
    }else if(i===2||i===3){
      const close=ease(u,0,3.96);
      this.shot(h.add(V(.077,-.124,0)),V(-1.32+close*.25,.145,2.26-close*.86),
        (mobile?2.26:1.77)-close*.66,.068);
    }else this.portrait(hero,i===4?2.2:1.57,-.64,i===4);
  }
  rescue(t,u){
    const mob=this.phone,attempt=u<1.13?0:u<2.27?1:2;
    const start=[.11,1.22,2.32][attempt],end=[...failure,caught][attempt];
    const wind=ease(u,start-.1,start+.2),throwing=ease(u,start+.14,start+.36);
    const flight=ease(u,start+.22,end),recoil=attempt<2?ease(u,end+.08,end+.32):0;
    const reach=flight*(1-recoil),hauling=ease(u,caught,3.43);
    const tug=Math.sin(Math.max(0,u-caught)*9),strain=ease(u,3.21,5.71);
    const p=this.pose('player',bank(-1.51,3.58+strain*.82),.01,
      u<caught?'rope_cast':'rope_pull',u<caught?.78+(u-start)*1.41:u-caught,.66,
      -.15+.26*hauling+.071*tug, .046*(1-throwing));
    const hero=this.pose('hero',bank(-2.03,4.24+strain*.82),-.38,'rope_pull',u+.74,.82,
      -.045+hauling*(.146+.075*tug));
    const pull=at(p.root,.22,1.08+.123*tug,-.46+.14*tug);
    const launch=at(p.root,.39,1.2+wind*.54-.47*throwing,.17-.85*throwing);
    this.grip(p,'r',centre(launch,pull,hauling),V(0,0,1),V(1,0,0));
    const left=at(p.root,-.18,1.06,-.36);
    this.grip(p,'l',left,V(0,0,1),V(1,0,0));
    for(const d of [-1,1])this.grip(hero,d===1?'r':'l',at(hero.root,d*.093,1.17,-.44-.13*d+.08*tug),V(0,0,1),V(1,0,0));
    this.face(hero,head(this.first));this.face(p,head(this.first));
    this.battery.visible=true;this.battery.position.set(-2.72,.51,4.77);this.battery.rotation.set(0,.22,0);
    const a=hand(p,'r'),b=hand(this.first,'r');
    const target=attempt===2?b:V(attempt?-1.76:-.75,0,attempt?.64:1.04);
    const tip=centre(a,target,.027+.973*reach);
    tip.y+=Math.sin(reach*PI)*(attempt===2?.76:1.13);
    const mid=centre(a,tip);mid.y+=.32*Math.sin(reach*PI)-.13+.11*hauling;
    const tail=hand(hero,'l');
    this.rope([V(-2.86,.48,4.82),tail,hand(hero,'r'),hand(p,'l'),a,mid,tip]);
    this.stats={attempt:attempt+1,caught:u>=caught,gap:tip.distanceTo(b)};
    for(const f of failure){
      if(u>=f&&u<f+.47)this.splash.set(f===failure[0]?-.75:-1.76,f===failure[0]?1.04:.64,1-(u-f)/.47);
      this.effect(f,()=>audio.oarStroke(.84));
    }
    if(u<.43)this.shot(a,V(1.03,.49,-.82),mob?1.84:1.21,.078);
    else if(u<2.82){
      const focus=centre(V(-1.3,2.07,3.36),V(-1.14,.59,-.58),.56);
      this.shot(focus,mob?V(1.13,4.22,4.98):V(5.16,1.89,.58),mob?6.58:4.32,.026);
    }else if(u<3.51){
      this.shot(centre(head(this.first),b,.61),V(-.76,.295,1.66),mob?1.99:1.28,.032);
    }else if(u<4.89){
      this.shot(centre(head(p),head(hero)).add(V(0,-.37,0)),V(-.65,.08,-2.61),mob?2.95:1.97,.033);
    }else{
      this.shot(centre(head(this.first),head(p),.43).add(V(0,-.45,0)),mob?V(1.82,1.88,3.4):V(3.66,1.26,1.15),mob?4.12:2.65,.066);
    }
  }
  afterRescue(i,t,u){
    if(i===4){
      this.effect(impact,()=>audio.crash());
      const wide=V(-3.57,.43,-1.03);
      if(u<2.45)this.shot(wide,this.phone?V(9.4-u,6.6,3.1):V(6,5.2,8.1-u*.71),this.phone?14.81:8.62,.053);
      else this.shot(V(-2.32,.23,-1.91),this.phone?V(5.96,4.78,1.31):V(4.3,2.6,4.8),this.phone?9.86:5.71,.081);
      return;
    }
    const p=this.pose('player',bank(-1.67,4.32),-.76,'idle_breathing',t,.46,-.088);
    const hero=this.pose('hero',bank(-2.37,3.57),-2.22,'idle_weight_shift',t,.77,-.093);
    this.face(hero,head(p));this.face(p,this.first?head(this.first):head(hero));
    if(i===5)this.carry(hero,0);
    else if(this.first)this.face(this.first,head(p));
    if(i===5)p.root.visible=false;
    this.portrait(i===5?hero:i===2?p:this.first,1.72,i===2?-.56:.42);
  }
  leave(i,t,u){
    const turn=ease(u,0,1.51),back=ease(u,.11,1.45);
    const walk=i===0?Math.max(0,u-1.14):3.46;
    const p=this.pose('player',bank(-1.32+walk*1.27,3.62),i===0?-1.56*turn:-1.55+back*1.92,
      i===0&&walk?'walk':'look_over_shoulder',t,.96,-.06,.013,i===1?.71*back:0);
    // box_walk (in place) steps back .917 m/s and drifts 10 degrees to one
    // side. Match the stage's speed and turn into the drift so the planted
    // foot stays planted while the root slides along the bank.
    const striding=i===0&&walk>0;
    const hero=this.pose('hero',bank(.02+walk*1.27,4.17),-1.45-.3*Math.min(1,walk*3),striding?'box_walk':'box_hold',striding?walk*1.27/.917:t,striding?1:.64,-.077);
    this.carry(hero,i===2?ease(u,.29,2.72):0,i===0);
    if(i===2)p.root.visible=false;
    if(i===0){
      this.shot(head(p).add(V(0,-.31,0)),V(-.53,.25,2.16),this.phone?3.61:2.42,.079);
      this.effect(1.64,()=>audio.crash());
      this.effect(1.72,()=>audio.burst(audio.ctx.currentTime+.01,{len:2.2,attack:.68,freq:1800,q:.42,vel:.16}));
    }else if(i===1){
      if(u<1)this.portrait(p,1.93,-.46);
      else this.shot(at(this.boat,-1.05,3.58,0),V(2.58,.61,-1.89),this.phone?3.49:2.25,.038);
    }else this.portrait(hero,2.19,-.44,true);
  }
  ferry(key,i,t,u){
    const crossing=key==='jo_ferry',board=crossing?i===3?1:i===0?0:ease(u,.55,3):0;
    const boater=this.pose('fisherman',at(this.boat,-1.46,0,-.16),-2.39,'lever',t,.36,-.06);
    const p=this.pose('player',bank(-.36,3.33).lerp(at(this.boat,-.52,0,.27),board),.54,
      board>0&&board<1?'walk':'receive',t,.77,-.071);
    const hero=this.pose('hero',bank(.65,3.66).lerp(at(this.boat,1,0,0),board),.51,'box_hold',t,.71);
    this.carry(hero,0);this.face(boater,head(p));this.face(p,head(boater));
    this.grip(boater,'l',at(this.boat,-1.05,1.22,0),V(0,1,0),V(1,0,0));
    if(board)this.grip(p,'r',at(this.boat,-1.05,1.36,0),V(0,1,0),V(-1,0,0));
    if(!crossing||i===3)this.shot(at(this.boat,-.49,.67,0),V(-5.28,4,6.81),this.phone?12:6.87,.09);
    else if(!i)this.shot(head(boater).add(V(0,-.14,0)),V(-.65,.08,1.78),this.phone?2.1:1.46,.07);
    else this.shot(head(p).add(V(0,-.58,0)),V(2.62,1.06,-.57),this.phone?3.93:2.61,.085);
  }
  gap(key,i,t,u){
    const feeling=key==='feel_the_rail',walk=feeling&&i===2?ease(u,.45,3.35):0;
    const p=this.pose('player',bank(-.63+1.39*walk+(feeling&&i===2?.16:0),3.58),-PI/2,walk?'walk':'reach_out',t,.7,-.12);
    const hero=this.pose('hero',bank(.71+walk*.84-(feeling&&i===2?.155:0),3.72),PI/2,'give',t,.55,-.128);
    this.face(hero,head(p));this.face(p,head(hero));
    const rail=V(-.94+.47*ease(u,0,2.1),1.35,3.03);
    if(feeling&&i===0)this.grip(p,'l',rail);
    if(!feeling&&i===0)p.ik.solve('r',true,V(-.43+.47*Math.sin(PI*u/5),.48,3.7),V(.29,1,3.72));
    const together=centre(head(p),head(hero)).add(V(0,-.38,0));
    const offer=feeling?(i===0?0:1):i===3?ease(u,.47,1.52):0;
    this.reach(hero,'r',together,offer);
    if(feeling&&i===2){
      const wrist=hero.ik.bones.hand_r.getWorldPosition(V());
      const axis=wrist.clone().sub(hero.ik.bones.lowerarm_r.getWorldPosition(V())).normalize();
      this.grip(p,'l',wrist.addScaledVector(axis,-.046),axis,V(.25,-1,.1),ease(u,0,.4),.031);
    }
    if(this.who==='hero'){
      this.shot(head(hero).add(V(0,-.14,0)),V(-1.24,.08,1.18),this.phone?2:1.46,.07);
    }
    else if(!feeling&&i===2&&u<2.64)this.shot(V(.51,.38,3.63),V(-.62,.68,1.39),this.phone?1.83:1.12,.038);
    else if(feeling&&i===0&&u<2.8)this.shot(rail,V(.39,.46,-.82),this.phone?1.48:.81,.06);
    else this.shot(V(.1+walk,.79,3.69),this.phone?V(2.35,1.72,2.71):V(.4,1.5,3.61),this.phone?4.49:3.47,.014);
  }
  pathShot(key,i,t,u){
    const first=key==='n1',change=key==='outer',cold=key==='sneeze';
    const walk=first||cold?0:u,move=change?(i===0?ease(u,.25,2):1-ease(u,.21,2)):0;
    const x=first?-.96:-2+walk;
    const p=this.pose('player',bank(x,first?3.41:4.64-move*.86),first?.19:-1.53,walk?'walk':'look_over_shoulder',t,.78,-.085);
    const sneeze=cold&&i===0?.32*(Math.exp(-(((u-.75)*8)**2))+Math.exp(-(((u-1.9)*8)**2))):0;
    const hero=this.pose('hero',bank(x+1.04,first?3.91:3.62+move*.99),first?.97:-1.42-.33*Math.min(1,walk*3),
      walk?'box_walk':'box_hold',walk?walk/.917:t,walk?1:.6,-.086-sneeze,0,.15);
    this.face(hero,head(p),sneeze*2);this.carry(hero,getFlag('brum_let_drown')?1:0,!!walk);
    if(first&&i===2||this.who==='hero')p.root.visible=false;
    if(first&&i===1)this.reach(p,'r',at(p.root,.186,.96,-.144));
    if(first&&i===0)p.ik.solve('r',true,V(-.75,.39,3.28-.23*ease(u,1.5,3)),V(-.64,1,2.3));
    if(first&&[0,3].includes(i)&&u<2.35)this.shot(V(-1,.37,3.09),V(1.29,.42,-1.15),this.phone?2.49:1.41,.03);
    else if(first&&i===1)this.shot(hand(p,'r'),V(.7,.1,-.72),this.phone?1.61:.92,.062);
    else if(this.who==='hero'||cold||first&&i===2)this.portrait(hero,2.01,.51,first);
    else this.shot(centre(head(p),head(hero)).add(V(0,-.56,0)),V(2.94,1.07,-1.16),this.phone?4.43:2.93,.091);
  }
}
