import {followGrip} from './story_hands.js';
import * as T from 'three';
import {LockStage,head,hand,at,PI,yaw} from './lock_stage.js';
import {V,ease,label} from './story_objects.js';
import {hall,chair,deskY} from './hearing_set.js';
import {HearingInserts} from './hearing_inserts.js';
import {audience} from './hearing_audience.js';
import {audio} from '../audio/audio.js';
import {getFlag} from '../state.js';

const mix=(a,b,f=.5)=>a.clone().lerp(b,f);
const floor=(x,z,y=0)=>V(x,y,z);
const roles={me:'player',hero:'hero','埃尔西':'elsie','维克托':'victor','劳森':'lawson','老乔':'fisherman'};
const both=['l','r'];
const main=['hero','player','elsie','victor','lawson','postman','dan','fisherman','peake','slater','carver','brown','granny'];

export async function build(w){
  const s=new Hearing(w);
  try{
    await s.actors(main);
    hall(s);s.watch=audience(s);
    for(const id of ['dan','peake','fisherman','postman','victor','slater','carver'])s.people[id].ch.setCapVisible(false);
    s.backSeat=chair(s,s.scene,4.562,-5.52,2.81);
    s.exitSign=label(s.scene,'V    /    TRANSPORT',1.91,.413,'#16312e','#efd8a0');
    return s;
  }catch(e){s.dispose();throw e;}
}

class Hearing extends LockStage{
  line(key,i,line){
    super.line(key,i,line);
    const act=line[2]?.act;
    this.handKind=key==='mirror_receipt'&&i===3?'flip':act?.shot==='hands'?act.do:null;
    this.handInsert=null;
    if(this.handKind)this.inserts??=new HearingInserts(this);
    this.inserts?.plan();
  }
  durationFor(key,i){
    const lengths={top:[6],n1:[6.3,6.89],n2:[2.46,4,2.89,2.89,2.89],n3:[2.7,6,6,6,5,1.65,1,5.6,5.4,4.73,5.17,5.75],
      mirror_receipt:[2.59,5,5,6],dock_witness:[7,3,4,4.58],public_record:[8,7,4,3,7],pay_record:[5,8,3,3,6],
      seat_record:[6,3,6,1,6],reckon:[5.8,5,4,6],v_sign:[5.9,4,2,5.3],v_police:[1,3.78,3,6],v_kill:[4,3,1,3.24,6.72],
      n4:[4.95,1,3,3,4.8],n5:[3,3,3,2,6.12]};
    return lengths[key]?.[i]||4;
  }
  chairPose(id,pos,heading,clip='sit',time=this.t,lean=0){
    const a=this.pose(id,pos,heading,clip,time,1,lean);
    const hips=a.ik.bones.pelvis.getWorldPosition(V());
    a.root.position.add(pos.clone().add(V(0,.552,0)).sub(hips));
    return a;
  }
  lap(a,s){
    const knee=a.ik.bones['calf_'+s].getWorldPosition(V());
    const hip=a.ik.bones['thigh_'+s].getWorldPosition(V());
    const dir=knee.clone().sub(hip).setY(0).normalize(),p=mix(hip,knee,.69).add(V(0,.086,0));
    a.ik.shape(s,'support');
    a.ik.brace(s,p,dir,V(0,1,0),at(a.root,s==='r'?.39:-.39,.79,.24));
  }
  deskPalm(a,s,p,dir){
    a.ik.shape(s,'support');
    a.ik.brace(s,p,dir,V(0,1,0),at(a.root,s==='r'?.43:-.43,.72,.125));
  }
  write(a){
    const pt=V(0,.02,0);
    const dir=this.pen.position.clone().sub(a.ik.bones.upperarm_r.getWorldPosition(V())).setY(0).normalize();
    const pad=a.ik.pinchPaper('r',this.pen.localToWorld(pt.clone()),dir,V(0,1,0),at(a.root,.46,.74,.03));
    followGrip(this.pen,pt,pad);
  }
  rest(a,kind){
    for(const side of both){
      const d=side==='r'?1:-1;
      let pos=[d*.179,1.013,-.118];
      if(kind==='lap'){this.lap(a,side);continue;}
      if(kind==='fold'){this.fold(a);return;}
      if(kind==='cap')pos=[d*.121,1.109,-.244];
      if(kind==='desk')pos=[d*.195,.93,-.418];
      this.reach(a,side,at(a.root,...pos));
    }
  }
  frame(a,side=.42,wide=0){
    const h=head(a),aim=h.clone().add(V(0,-.105-.12*wide,0));
    const dist=1.49+.58*wide-.106*ease(this.t,0,4);
    const camera=at(a.root,side,0,-dist);camera.y=h.y+.056;
    // The clerk and Elsie stand on the line to the player. Keep the
    // reverse in the gap between them and the player, at the same framing.
    const inset=a===this.people.player ? .56 : 1;
    this.shot(aim,camera.sub(aim).multiplyScalar(inset),(1.09+.67*wide)*(this.phone?1.52:1),.062);
  }
  insert(p,w=1.28,side=0){
    const eye=this.phone?V(side*.58,1.78,1.02):V(side,1.09,1.37);
    this.shot(p,eye,this.phone?w*1.74:w,.025);
  }
  room(t,pan=0){
    this.shot(this.phone?V(-1.36,1.31,1.204):V(0,1.13,.407),this.phone?V(-4.012,1.51,1.81):V(-.733+pan,1.842,3.62),
      this.phone?6.42:6.17,.074);
  }
  play(key,i,t,u){
    this.stats={extras:this.crowdSize};
    for(const o of [this.ledger,this.keys,this.cuffs,this.blanket,this.cover,this.peakeCap,this.workCap,this.pan,this.seal,this.sling,this.exitSign])o.visible=false;
    const end=key==='n4'||key==='n5',landing=key.startsWith('v_')||key==='reckon'&&(i||u>4.36);
    // 有开关特写时，切到窗外再让观众看到红灯转白。旧舞台沿用原时间。
    const switchEnd=this.inserts?.span('signal')?.[1];
    const change=ease(u,(switchEnd??.89)+.42,(switchEnd??.89)+.68);
    const signal=key==='top'||key==='n1'?0:key==='n2'&&i===0?change:1;
    this.signal.emissive.setHex(0xff2906).lerp(new T.Color(0xfff7dc),signal);
    this.lights.forEach((m,j)=>m.emissiveIntensity=key==='n3'&&!i?1.13*ease(u,.2+j*.26,.51+j*.26):
      ['top','n1','n2'].includes(key)?.021:1.13);
    const entrance=key==='n3'&&i===8?ease(u,.24,1.07):0;
    this.door.rotation.y=landing||end||key==='reckon'?1.68:1.68*entrance;
    const called=key==='n3'&&i>=1&&i<=4;
    const read=called?ease(u,.9,1.56)*(1-ease(u,2.96,3.76)):0;
    const silent=called?ease(u,.18,.59):key==='n3'&&[5,6].includes(i)?1:0;
    this.watch(t,entrance*(1-ease(u,2.4,3.2)),read,silent,end?(key==='n4'&&i===0?u:4.3):0,!landing);
    this.chair.visible=!landing;this.chair.rotation.y=PI/2;
    this.chair.position.set(end&&!(key==='n4'&&!i)?3.68:2.711,0,1.88);
    this.spare.position.set(-1.34,0,.518);this.spare.rotation.set(0,PI,0);
    this.stool.visible=this.pen.visible=!landing;
    this.setTable(key,i,u);
    if(landing){this.stairs(key,i,t,u);return;}
    const pan=key==='n4'&&i>=2?ease(u,.24,2.052):0;
    const player=this.pose('player',floor(key==='n2'?-2.56:-2.682,key==='n2'?1.964:1.874),key==='n2'?-2.094:-1.451+.419*pan, 'idle_breathing',t,.61,-.038,0,.053);
    const hero=this.pose('hero',floor(-2.32,key==='n2'?2.735:2.96),-.611,'idle_breathing',t,.53,-.046);
    const elsie=this.pose('elsie',floor(key==='n3'&&i>4&&i<8?-.796:-1.216,.986),-3.067,
      this.who==='埃尔西'?'idle_breathing':'give',t*.73,.27,-.176);
    const clerk=this.chairPose('dan',floor(-.254,.772),PI,'desk_write',t,-.055);
    const lawyer=this.pose('postman',floor(1.819,.766),3.07,'give',t,.21,-.088);
    const inspector=this.pose('lawson',floor(5.37,1.12),1.68,'look_over_shoulder',t,.32,.057);
    this.rest(inspector,'fold');this.rest(lawyer,'pockets');this.rest(elsie,'pockets');
    if(getFlag('brum_hero_hand')){
      this.reach(hero,'r',at(hero.root,-.135,1.19,-.248));
      this.sling.visible=true;
      this.sling.position.copy(at(hero.root,.027,1.188,-.199));
      this.sling.quaternion.copy(hero.root.quaternion);
    }else this.rest(hero,'pockets');
    if(this.who!=='me')this.rest(player,'pockets');
    this.placePen(clerk,key,i,u,t);
    this.receiver.position.set(-2.081,1.06,2.182);this.receiver.rotation.set(.062,0,0);
    let victor;
    if(!end){
      victor=this.chairPose('victor',floor(2.711,1.88),1.57,'seated_wait',t,.05);
      // A seated clip can translate the pelvis. Follow the actual thigh
      // and the near edge of the felt, not the standing root.
      this.lap(victor,'l');
      this.deskPalm(victor,'r',V(2.217,deskY,1.71),V(-1,0,.14));
    }
    const miller=this.pose('fisherman',floor(.572,-.661),2.76,'nod_yes',t,.29,-.09+.136*read,.024,-.53*read);
    this.rest(miller,'cap');
    this.workCap.visible=true;this.workCap.position.copy(at(miller.root,0,1.128,-.283));this.workCap.rotation.x=-.31;
    const woman=this.pose('brown',floor(1.5,-.61),2.69,'look_nervous',t,.43,-.038,0,.67*read);
    this.rest(woman,'fold');
    const old=this.pose('granny',floor(-.571,-.76),-3.08,'idle_breathing',t,.62,-.068,0,-.48*read);
    this.rest(old,'pockets');
    if(key==='n4'&&i===4)old.root.visible=false;
    const look=entrance&&u<2.43?V(5.39,1.56,-.25):read>.1?head(miller):head(this.people[roles[this.who]]||player);
    for(const a of [player,hero,elsie,clerk,lawyer,inspector,miller,woman,old,victor]){
      if(!a)continue;
      const passive=a.id!==roles[this.who]&&a!==player;
      const passing=key==='n2'&&i>=2;
      const target=a===clerk?this.pen.position:passing&&(a===hero||a===player)?V(-2.161,1.281,2.242):passive?look:head(victor||elsie);
      this.face(a,target,called&&this.who==='narr'&&(a===player&&u<1.26||a===victor&&u>3.64)?.31+.22*Math.sin(t*12):0);
    }
    if(key==='n3'&&i===10||getFlag('brum_saved')&&!getFlag('brum_killed')&&!end)this.slatersSeat(t,u);
    if(key==='top'||key==='n1')this.opening(key,i,t,u);
    else if(key==='n2')this.phoneCall(i,t,u);
    else if(key==='n3')this.testimony(i,t,u);
    else if(key==='reckon')this.depart(t,u);
    else if(end)this.closeRoom(key,i,t,u);
    else this.settle(key,i,t,u);
    this.cable();
  }
  cable(){
    const a=V(-1.97,1.044,2.179),b=at(this.receiver,0,-.124,0);
    const c=mix(a,b).add(V(0,-.29,.161));
    const curve=new T.QuadraticBezierCurve3(a,c,b);
    for(let j=0;j<13;j++){
      const p=curve.getPoint(j/13),q=curve.getPoint((j+1)/13),o=this.wire.children[j];
      o.position.copy(mix(p,q));o.scale.y=p.distanceTo(q)*10.21;
      o.quaternion.setFromUnitVectors(V(0,1,0),q.sub(p).normalize());
    }
  }
  setTable(key,i,u){
    const isOpen=key==='top'||key==='n1'&&!i;
    this.papers[6].position.set(1.57,deskY+.006,2.21);
    this.signature.visible=false;
    for(const line of this.testimonyInk){line.visible=key!=='n3'||i!==8;line.geometry.setDrawRange(0,Infinity);}
    this.box.position.set(-1.49,1.012,2.36);
    this.box.visible=this.switch.visible=!isOpen;
    this.switch.rotation.z=key==='n2'&&i===0?.67-ease(u,0,.68)*1.31:key==='n1'?.67:-.64;
    this.papers.forEach((p,j)=>p.visible=j<2||j===4||j===2&&!isOpen&&key!=='n2'||j===3&&getFlag('brum_pressed')||j===5&&key==='mirror_receipt'||j===6&&key==='v_sign');
    const signing=key==='pay_record'&&i===4;
    this.readingLamp.visible=!signing;
    const receipt=this.papers[5];receipt.position.set(.956,deskY+.01,1.893);
    const letter=this.papers[3];letter.position.set(.434,deskY+.011,1.57);letter.rotation.set(0,.15,0);
    for(let j=0;j<27;j++){
      const bag=this.packets[j],n=26-j;
      bag.visible=!signing;
      bag.position.set(-1.012+.318*(n%5),deskY+.01+Math.floor(n/10)*.019,1.936+(n%10>=5?.192:0));
      bag.rotation.set(0,.16*Math.sin(n*5),0);
    }
  }
  placePen(clerk,key,i,u,t){
    const stop=key==='n3'&&(i===5?ease(u,.05,.76):i===6?1:i===7?1-ease(u,3.98,4.7):0);
    const x=-.433+(.061+.051*Math.sin(t*4))*(1-stop);
    this.pen.position.set(x,deskY+.097,1.31);
    this.pen.rotation.set(-.45,.16,.398+stop*.26);
    this.write(clerk);
    this.deskPalm(clerk,'l',V(-.113,deskY,1.256),V(0,0,1));
    this.pencilStop=stop;
  }
  opening(key,i,t,u){
    const {elsie,hero,victor,lawson,postman}=this.people;
    if(key==='top'||!i){
      const drop=key==='top'?0:ease(u,.36,1.63);
      const packet=this.packets[0];
      packet.position.set(-.94,.846,1.401);packet.position.lerp(V(-1.008,1.268,1.24),1-drop);
      elsie.ik.brace('l',packet.position.clone().add(V(-.017,.052,.004)),V(.29,0,.91),V(0,1,0),V(-.645,1.117,.992));
      elsie.ik.brace('r',V(-1.49,.974,1.32),V(-.092,0,.974),V(0,1,0),V(-1.724,1.051,.713));
      if(this.who==='埃尔西'||key==='top'&&u>2.61)this.frame(elsie,-.426,.39);
      else if(key==='top'||u<2.46)this.insert(mix(packet.position,this.bell.position),1.137,-.24);
      else if(u<4.05)this.frame(postman,.29,.34);
      else this.room(t);
    }else if(i===1){
      if(u<2.95)this.room(t,.27*u);
      else if(u<5.15)this.frame(victor,.78,.41);
      else this.frame(lawson,.71,.68);
    }else this.frame(hero,.76,.33);
  }
  phoneCall(i,t,u){
    const {player,hero}=this.people;

    if(!i){
      this.sound(.64,'click');this.sound(1.74,'beep');
      if(u<.89)this.insert(this.box.position,.91,.54);
      else this.shot(V(-2.02,1.84,5.964),V(-.273,.069,-1.096),this.phone?1.86:1.18,.029);
    }else if(i===1)this.shot(this.receiver.position,V(.41,.72,-.385),this.phone?1.02:.713,.017);
    else{
      const arm=i===3?'l':'r',phone=this.receiver;
      const from=hero.ik.bones['upperarm_'+arm].getWorldPosition(V());
      const to=player.ik.bones.upperarm_r.getWorldPosition(V());
      const pick=ease(t,.44,1.13),pass=ease(t,1.04,2.08),release=ease(t,2.47,2.88);
      const dest=mix(from,to).add(V(.04,-.184,0));
      phone.position.lerp(V(-2.164,1.287,2.412),pick).lerp(dest,pass)
        .lerp(at(player.root,.14,1.29,-.29),release);
      phone.rotation.z=-.36*Math.sin(pick*PI)+pass*.19;
      const axis=V(0,1,0).applyQuaternion(phone.quaternion);
      const giver=V(0,-.031,0),receiver=V(0,.031,0);
      const pad=this.grip(hero,arm,phone.localToWorld(giver.clone()),axis,to.clone().sub(from),
        ease(t,0,.44)*(1-release),.025);
      if(t>=.44&&t<2.31)followGrip(phone,giver,pad);
      const caught=this.grip(player,'r',phone.localToWorld(receiver.clone()),axis,from.clone().sub(to),
        ease(t,1.12,2.09),.025);
      if(t>=2.31)followGrip(phone,receiver,caught);
      const meet=ease(t,.61,1.52)*(1-ease(t,2.54,3.21));
      const aim=mix(phone.position,head(hero),.26-.22*meet);
      this.shot(aim,V(1.46-.61*meet,.41,-.285),this.phone?2.36-1.11*meet:1.28-.658*meet,.038);
    }
  }
  slatersSeat(t,u){
    const a=this.chairPose('slater',floor(4.562,-5.52),2.81,'sit',t,-.084);
    this.rest(a,'lap');
    const glance=ease(u,.415,1.251)*(1-ease(u,2.14,3.79));
    this.face(a,mix(at(a.root,0,.81,-.548),V(2.71,1.3,1.87),glance));
    this.blanket.visible=true;
    this.blanket.position.copy(head(a)).add(V(0,-.533,0));
    this.blanket.rotation.y=2.81;
    // Curl round the two folds that overlap on his chest. The cloth
    // moves with the seated torso, so the fingers follow its local frame.
    for(const side of both){
      const d=side==='r'?1:-1;
      const p=at(this.blanket,.118*d,.262+.021*d,-.229);
      const dir=V(-d*.87,-.37,.28).applyQuaternion(this.blanket.quaternion);
      const pole=at(this.blanket,d*.59,.025,-.58);
      a.ik.pinchPaper(side,p,dir,V(0,1,0),pole);
    }
  }
  testimony(i,t,u){
    const {hero,player,elsie,victor,dan,fisherman,lawson,postman}=this.people;
    if(!i){
      if(u<1.57)this.shot(V(-.69,1.42,5.4),V(.69,.29,-2.56),this.phone?4.91:2.93,.016);
      else{
        this.reach(postman,'r',V(1.533,.931,1.294));
        this.insert(this.papers[2].position,1.38,.226);
      }
    }else if(i<=4){
      if(u<1.26)this.frame(player,-.56,.22);
      else if(u<3.61){
        this.shot(head(fisherman).add(V(.054,-.079,0)),V(-.167,.086,1.442),this.phone?1.91:1.334,.05);
      }else if(i===3&&u<4.8)this.frame(hero,.454,.43);
      else this.frame(victor,.573,.244);
    }else if(i<=7){
      const pos=this.pen.position,stop=this.pencilStop;
      const touch=mix(at(elsie.root,-.227,1.04,-.181),at(this.pen,0,.071,0),stop);
      const contact=elsie.ik.brace('l',touch,V(.91,0,.24),V(0,1,0),V(-.815,.925,.935));
      this.stats.penGap=contact?.distanceTo(touch);
      if(i===6)this.frame(elsie,-.321,.27);
      else if(i===7&&u<2.26){
        const feet=this.pose('carver',floor(-1.881+u*.29,-1.082+u*.273),-2.471,'walk',t);
        for(const time of [.21,.73,1.28,1.85]){
          if(this.prev<time&&this.t>=time)audio.step('wood',.62);
        }
        this.shot(feet.root.position.clone().add(V(.102,.158,.048)),V(-.77,.36,.826),this.phone?2.311:1.084,.039);
      }
      else if(i===7&&u<4.09)this.room(t);
      else this.insert(pos,.712,.015);
    }else if(i===8||i===9){
      const entering=i===8,walk=ease(u,1.122,3.692),write=ease(u,3.74,4.75);
      const witness=entering?this.pose('peake',floor(5.479-4.596*walk,-.126+.927*walk),1.736+1.49*walk,
        u<1.12?'look_nervous':u<3.69?'walk':'desk_write',t,.78,-.127*walk):player;
      const sheet=this.papers[3];sheet.visible=true;
      const laid=entering?ease(u,3.19,4.04):ease(u,.16,1.75);
      const dest=entering?V(.731,.853,1.402):V(-1.926,.861,1.813);
      sheet.position.copy(mix(at(witness.root,.17,1.158,-.296),dest,laid));
      sheet.rotation.x=.82*(1-laid);sheet.rotation.z=.046*Math.sin(27*t)*(1-laid);
      this.reach(witness,'r',sheet.position.clone().add(V(.014,.072,-.068)));
      if(entering){
        this.face(witness,write?sheet.position:head(player));
        this.peakeCap.visible=true;this.peakeCap.position.copy(hand(witness,'l'));
        this.peakeCap.rotation.x=-1.26;
        if(u>3.5){
          const progress=4*ease(u,3.904,5.354);
          for(const [j,mark] of this.testimonyInk.entries()){
            mark.visible=progress>j;
            mark.geometry.setDrawRange(0,6*Math.floor(Math.min(1,Math.max(0,progress-j))*mark.geometry.index.count/6));
          }
          this.pen.position.copy(sheet.position).add(V(.031-.151*(progress%1),.096,-.119+.029*Math.min(3,Math.floor(progress))));this.pen.rotation.z=.28;
          this.write(witness);
        }
        if(u<2.01)this.shot(head(witness).add(V(0,-.32,0)),V(-2.482,.035,.526),this.phone?3.18:2.364,.056);
        else if(u<3.89)this.shot(head(witness).add(V(0,-.35,0)),V(-.693,.01,2.48),this.phone?3.01:2.447,.052);
        else this.insert(sheet.position,.855,.244);
      }else if(u<2.32)this.insert(sheet.position,.875,.069);
      else this.frame(postman,.281,.48);
    }else if(i===10){
      const a=this.people.slater;
      this.shot(head(a).add(V(0,-.205,0)),V(.159,.084,1.011),this.phone?1.964:1.494,.051);
    }else{
      const a=this.pose('carver',floor(.736,.773),PI,'reach_out',t,.39,-.193);
      this.face(a,head(victor));
      this.ledger.visible=true;
      this.ledger.position.copy(mix(at(a.root,.043,1.198,-.327),V(.679,.886,1.445),ease(u,.113,1.91)));
      this.ledger.rotation.y=.049;
      for(const arm of both){
        const d=arm==='r'?-1:1;
        this.grip(a,arm,at(this.ledger,d*.13,.027,-.116),V(1,0,0),V(0,0,1),1,.018);
      }
      if(u<2.27)this.insert(this.ledger.position,.928,-.273);
      else if(u<4.34)this.frame(a,.386,.394);
      else{
        this.rest(lawson,'pockets');
        this.pen.position.copy(hand(lawson,'r')).add(V(.01,.071,0));
        this.frame(lawson,.261,.768);
      }
    }
  }
  settle(key,i,t,u){
    const {victor,player,hero,elsie,postman,dan,fisherman}=this.people;
    if(this.who!=='narr'){
      const a=this.people[roles[this.who]];
      if(a===fisherman)this.frame(a,.58,.422);
      else if(a===hero)this.frame(a,.64,.33);
      else if(a===elsie)this.frame(a,-.363,.254);
      else if(a===victor)this.frame(a,.644,.241);
      else this.frame(player,-.503,.237);
      return;
    }
    if(key==='mirror_receipt'){
      if(!i){
        const receipt=this.papers[5],f=ease(u,.24,2.195);
        receipt.position.copy(mix(V(-1.905,.86,1.859),V(1.715,.862,1.675),f));
        receipt.rotation.y=.274*f;
        this.reach(player,'r',V(-2.055,.919,1.947));
        this.reach(postman,'l',V(1.873,.925,1.396));
        if(u>1.653)this.pen.position.set(1.953,.928,1.572);
        this.insert(receipt.position,1.06,.407-.752*f);
      }else{
        this.shot(this.trumpet.position,V(.964,.126,1.471),this.phone?2.79:1.452,.023);
        if(u>2.3)this.frame(fisherman,.38,.164);
      }
    }else if(key==='dock_witness'){
      const bag=this.packets[0],lift=ease(u,.17,1.329);
      bag.position.copy(mix(V(-.898,.881,1.398),V(-.91,1.338,1.248),lift));
      bag.rotation.z=.21*lift;
      this.grip(elsie,'l',at(bag,.082,.02,0),V(1,0,0),V(0,0,1));
      if(u<2.64)this.insert(bag.position,.712,.09);
      else this.frame(victor,.587,.032);
    }else if(key==='public_record'||key==='legacy_record'){
      if(i===1||key==='legacy_record'){
        this.packets.forEach((b,j)=>b.rotation.x=PI*ease(u,.16*j,.16*j+.37));
        if(u<(this.inserts?.span('turnBags')?.[0]??1.92))this.frame(hero,.49,.38);
        else if(u<4.67)this.insert(V(-.466,1.112,1.91),1.726,.464);
        else this.frame(elsie,-.48,.341);
      }else if(u<2.13)this.insert(this.pen.position,.816);
      else this.room(t,.265);
    }else if(key==='pay_record'){
      if(i===1){
        const f=ease(u,.374,1.634);this.keys.visible=true;
        this.keys.position.copy(mix(at(postman.root,.172,1.14,-.245),V(1.602,.872,1.469),f));
        this.reach(postman,'r',this.keys.position.clone().add(V(.031,.062,-.082)));
        if(u<(this.inserts?.span('keys')?.[0]??0))this.frame(victor,.627,.328);
        else if(u<2.82)this.insert(this.keys.position,.951,-.169);
        else if(u<5.38)this.frame(fisherman,.369,.58);
        else this.room(t);
      }else{
        this.papers[5].visible=true;
        this.papers[5].position.set(.676,.869,1.456);
        const signer=this.pose('carver',floor(.728,.81),PI,'reach_out',t,.57,-.218);
        const stroke=ease(u,.24,2.38);
        this.pen.rotation.set(-.35,.04,.32);
        this.pen.position.set(.602+.134*stroke,.963,1.425+.012*Math.sin(32*stroke));
        this.write(signer);
        this.shot(this.papers[5].position,V(-.179,.823,.562),this.phone?.942:.593,.014);
      }
    }else if(key==='seat_record'&&i===1){
      this.pan.visible=true;this.pan.position.set(.38,.869,1.473);
      this.tokens.forEach((token,j)=>{
        const f=ease(u,.098*j,.098*j+.293);
        token.position.set((j%5-2)*.081,.031+1.16*(1-f)+.008*Math.floor(j/11),(Math.floor(j/5)%5-2)*.079);
        token.rotation.x=4*PI*(1-f);
        this.sound(.098*j+.293,'click');
      });
      this.insert(this.pan.position,.971,.143);
    }else{
      this.seal.visible=true;
      this.seal.position.set(1.684,deskY+.043,1.406);
      this.reach(postman,'r',V(1.649,.98,1.36));
      if(u<2.268)this.frame(elsie,-.28,.25);
      else this.insert(this.seal.position,.795,-.23);
    }
  }
  depart(t,u){
    const step=ease(u,2.28,4.36),rise=ease(u,.095,1.243);
    const dest=floor(5.38,.01);
    const p=mix(floor(2.648,1.893),dest,step);
    p.x+=.052*(1-step);
    const actor=this.people.victor;
    const d=actor.ch.clipLength('chair_rise');
    const v=this.pose('victor',p,PI/2-2.643*ease(u,1.966,2.832),step?'walk':'chair_rise',
      step?t:rise*(d-.011),1,-.014);
    if(!step){
      // Compensate for the travel in chair_rise in all three axes,
      // keeping the knees on the near side of the solid desktop.
      const hips=p.clone().add(V(0,.552+.417*rise,0));
      v.root.position.add(hips.clone().sub(v.ik.bones.pelvis.getWorldPosition(V())));
      v.root.updateWorldMatrix(true,true);
      for(const side of both){
        const k=side==='r'?1:-1;
        const button=1-ease(u,1.46,2.147);
        const coat=hips.clone().add(V(k*(.029+.149*button),.253+k*.042,-.198)
          .applyQuaternion(v.root.quaternion));
        this.reach(v,side,coat);
      }
    }
    this.chair.position.x+=rise*.432;
    this.sound(.165,'beep');
    this.face(v,head(this.people.player));
    if(u<1.273)this.frame(v,.643,.683);
    else if(u<2.52)this.shot(v.ik.bones.spine_02.getWorldPosition(V()),V(-1.195,.148,.696),this.phone?1.629:1.132,.024);
    else this.shot(head(v).add(V(0,-.39,0)),V(-1.23,.11,2.519),this.phone?3.65:2.569,.061);
  }
  stairs(key,i,t,u){
    const signing=key==='v_sign',police=key==='v_police',last=key==='v_kill',quiet=last&&i>=2;
    const descent=police&&i===3?ease(u,.83,5.73):last&&i===4?ease(u,0,1.94):0;
    const z=1.347+4.76*descent,y=-2.5*descent;
    const cuffing=police&&i===1;
    const vp=cuffing?floor(7.37,.234):floor(7.49,.158),pp=floor(6.465,.948);

    const clothes=ease(u,2.19,3.94),arrived=last&&i===4&&u>1.91;
    const player=this.pose('player',descent?floor(6.497,z,y):pp,descent?PI:yaw(pp,vp),
      descent&&!arrived?'stair_climb':'idle_breathing',t,.72,-.028);
    const v=this.pose('victor',vp,cuffing?PI:yaw(vp,pp),'idle_breathing',t,.238,-.021);
    const lp=descent?floor(7.14,z-.052,y):floor(7.59,1.099);
    const law=this.pose('lawson',lp,descent?PI:yaw(lp,vp),
      descent?'stair_climb':'idle_breathing',t,.625,-.081);
    law.root.visible=!signing&&!last;
    v.root.visible=!quiet&&!(police&&i===3);
    if(!descent)this.rest(player,'pockets');
    this.rest(v,'pockets');
    if(!descent)this.rest(law,'pockets');
    this.face(v,head(player));this.face(player,head(v));this.face(law,head(player));
    const attr=this.water.geometry.attributes.position;
    for(let k=0;k<attr.count;k++)attr.setZ(k,.085*Math.cos(t*3+attr.getX(k)*2.7)+.05*Math.sin(attr.getY(k)*4.1-t*2.2));
    attr.needsUpdate=true;this.water.geometry.computeVertexNormals();
    if(key==='reckon'){
      if(!i||i===1){
        this.shot(head(v).add(V(0,-.143,0)),V(-1.209,.116,-.703),this.phone?2.061:1.472,.076);
      }else if(i===2)this.shot(head(law).add(V(0,-.136,0)),V(.966,.202,-1.041),this.phone?2.07:1.24,.046);
      else{
        this.reach(law,'l',head(law).add(V(.028,-.106,-.17)));
        this.shot(mix(head(law),head(v)).add(V(0,-.568,0)),V(2.552,.23,.847),this.phone?3.931:2.888,.028);
      }
    }else if(signing){
      if(!i){
        const p=this.papers[6];
        p.visible=true;p.position.set(7.095,1.192,.558);p.rotation.y=-.61;
        const f=ease(u,.49,3.43);
        this.signature.visible=f>0;
        this.signature.geometry.setDrawRange(0,6*Math.floor(this.signature.geometry.index.count*f/6));
        this.pen.visible=true;this.pen.position.copy(at(p,-.084+.17*f,.102,.02+.047*Math.sin(PI*2*f)));
        this.write(v);
        this.reach(player,'r',at(p,-.11,-.048,.11));
        if(u<(this.inserts?.span('vale')?.[0]??0))this.frame(v,.336,.64);
        else this.shot(p.position,V(.669,1.102,.456),this.phone?1.163:.686,.047);
      }else if(i<3)this.frame(i===1?v:player,i===1?.383:-.581,.307);
      else{
        this.exitSign.visible=true;this.exitSign.position.set(7.231,1.793-ease(u,.61,3.455)*2.19,-.855);
        this.exitSign.rotation.set(0,0,-.238*ease(u,0,2.735));
        v.root.visible=player.root.visible=false;
        this.shot(V(7.21,1.345,-.838),V(-.36,.167,2.831),this.phone?4.66:2.549,.023);
      }
    }else if(police){
      if(i===1){
        const wrist=V(7.36,1.121,.611),fasten=ease(u,.35,1.487);
        const left=this.reach(v,'l',wrist.clone().add(V(.086,0,-.039)));
        const right=this.reach(v,'r',wrist.clone().add(V(-.086,0,-.039)));
        this.cuffs.visible=true;
        this.cuffs.position.copy(mix(left,right)).y+=.074*(1-fasten);
        const across=left.sub(right).normalize();
        this.cuffs.quaternion.setFromUnitVectors(V(1,0,0),across);
        for(const side of both){
          const d=side==='r'?1:-1;
          this.grip(law,side,at(this.cuffs,.112*d,.029,.006),across,V(0,-.31,-1),1,.011);
        }
        this.sound(1.49,'click');
        this.shot(wrist,V(1.041,.738,.144),this.phone?1.374:.785,.028);
      }else if(i===3){
        this.shot(mix(head(law),head(player)).add(V(0,-.234,0)),V(.545,.126,1.927),this.phone?2.702:1.672,.043);
      }else this.shot(head(law).add(V(0,-.16,0)),V(.926,.178,-1.167),this.phone?2.13:1.38,.052);
    }else if(i===0){
      this.shot(mix(head(player),head(v)).add(V(0,-.59,0)),V(1.952,.642,2.772),this.phone?4.699:3.111,.044);
    }else if(i===1)this.frame(v,.326,.193);
    else if(i<4){
      player.root.visible=false;
      if(this.prev<.21&&t>=.21)audio.crash();
      this.shot(V(9.21,-1.682,4.357),V(1.239,1.21,-3.45),this.phone?6.056:4.163,-.032);
    }else{
      const hero=this.pose('hero',floor(7.174,6.285,-2.51),1.5,'give',t,.758,-.092);
      this.face(hero,u<2.77?hand(player,'l'):head(player));
      if(arrived){this.face(player,head(hero));this.rest(player,'pockets');}
      if(u>1.82){
        this.cover.visible=true;this.cover.quaternion.copy(player.root.quaternion);
        this.cover.position.copy(mix(at(hero.root,0,1.14,-.284),head(player).add(V(0,-.259,0)),clothes));
        this.reach(hero,'r',this.cover.position.clone().add(V(.182,.069,-.086)));
        this.reach(hero,'l',this.cover.position.clone().add(V(.149,.052,.111)));
      }
      // 沿楼梯中线下移，不能从对岸穿进河堤的砖墙。
      if(u<1.78)this.shot(head(player).add(V(0,-.638,0)),V(.336,.662,2.26),this.phone?3.046:2.344,.039);
      else this.shot(mix(head(player),head(hero)).add(V(0,-.224,0)),V(.38,.135,1.815),this.phone?2.973:1.819,.034);
    }
  }
  closeRoom(key,i,t,u){
    const {hero,player,elsie}=this.people;
    if(key==='n4'&&!i){
      const f=ease(u,.615,3.56),c=this.chair;
      c.position.set(2.711+f*1.21,0,1.88+.123*f);c.rotation.y=PI/2-.49*f;
      const lawyer=this.pose('postman',at(c,0,0,.553),c.rotation.y,'idle_breathing',t,.61,-.141);
      // Place both shoulders just behind the back rail even when the
      // source clip carries a lateral hip offset.
      const shoulders=mix(lawyer.ik.bones.upperarm_l.getWorldPosition(V()),lawyer.ik.bones.upperarm_r.getWorldPosition(V()));
      const step=at(c,0,1.389,.414).sub(shoulders);
      step.y=Math.min(0,step.y);lawyer.root.position.add(step);
      for(const arm of both)this.grip(lawyer,arm,at(c,arm==='r'?.175:-.175,.919,.209),
        V(1,0,0).applyQuaternion(c.quaternion),V(0,-.81,-.65).applyQuaternion(c.quaternion),1,.03);
      this.shot(c.position.clone().add(V(.175,1.016,0)),V(-.517,.219,2.182),this.phone?3.48:2.33,.038);
    }else if(key==='n4'&&i===4){
      // Three rows remain after the public have filed out. Sweep across
      // all nine columns from the clear side of the hearing table.
      const k=ease(u,.046,4.75),x=(k-.5)*(this.phone?6.59:3.72);
      this.shot(V(x,1.265,-2.39),V(-x*.71,1.042,3.519),this.phone?6.34:3.856,.015);
    }else if(key==='n5'&&i===4){
      const f=ease(u,.73,3.65),c=this.spare;
      c.position.set(-1.47,.199*(1-f),.223);c.rotation.set(0,PI,-1.39*(1-f),'YXZ');
      const p=this.pose('player',floor(-2.68+.72*f,.374),-1.449,'pick_up',.479+1.63*f,.72,-.271*(1-f)-.09);
      const anchor=V(.11,.914,.211);
      const pad=this.grip(p,'r',c.localToWorld(anchor.clone()),V(1,0,0).applyQuaternion(c.quaternion),V(1,-.38,-.3));
      followGrip(c,anchor,pad);
      this.shot(V(-1.534,1.13,.492),V(-1.091,.281,-1.226),this.phone?3.14:2.173,.035);
    }else if(key==='n5'){
      this.keys.visible=true;this.keys.position.copy(hand(elsie,'l'));
      this.frame(elsie,-.218,.347);
    }else this.frame(i===1?hero:player,i===1?.575:-.641,.302);
  }
}
