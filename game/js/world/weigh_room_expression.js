import * as T from 'three';
import { bindRocketboxFace } from './rocketbox_face.js';
import { audio } from '../audio/audio.js';

const V=()=>new T.Vector3();
const names=['joe','victor','slater','hero','elsie','player'];
const speakers={'老乔':'joe','维克托':'victor','斯拉特':'slater','埃尔西':'elsie',hero:'hero',me:'player'};
const focus={entry:'victor',greet:'victor',sit:'victor',stand:'player',ledger:'elsie',
  door:'slater',paper:'hero',threat:'slater',shot:'slater',gunshot:'player',froze:'hero'};
const addressee={joe:'victor',victor:'player',slater:'hero',hero:'victor',elsie:'victor',player:'victor'};
const clamp=T.MathUtils.clamp,smooth=T.MathUtils.smoothstep;

// With subtitle-only dialogue, give each written phrase an onset and release.
// Punctuation leaves space between phrases; awaiting the next tap stays silent.
function utterance(text){
  let at=.11;
  const accents=[];
  let phraseStart=true;
  for(let i=0;i<text.length;i++){
    const c=text[i];
    if(/[，、：；。！？…—]/u.test(c)){
      if(accents.length)accents[accents.length-1].end=true;
      at+=/[。！？…—]/u.test(c)?.30:.17;phraseStart=true;continue;
    }
    if(!/[\p{L}\p{N}]/u.test(c))continue;
    const open='下袋大八把那来发账半'.includes(c),closed='没不别把帮包怕碰每门'.includes(c);
    const rounded='我说过活五屋出封付'.includes(c);
    const duration=open?.219:rounded?.195:.166;
    const unstressed='的了是着个们'.includes(c);
    accents.push({at,duration,offset:i,closed,rounded,start:phraseStart,end:false,weight:open?.82:rounded?.55:unstressed?.28:.45});
    phraseStart=false;at+=duration;
  }
  if(accents.length)accents[accents.length-1].end=true;
  return accents;
}

// Retain the opening between connected vowels. Full closure belongs to
// a lip consonant or a break in the sentence, not to every printed character.
function jawOpening(beats,index,u){
  if(u<0||u>1)return 0;
  const b=beats[index],before=beats[index-1],after=beats[index+1];
  const inPose=b.start||b.closed?0:(before.weight+b.weight)*.33;
  const outPose=b.end||after?.closed?0:(b.weight+(after?.weight??0))*.33;
  const apex=b.weight*(b.end?1.05:.9);
  return u<.44?T.MathUtils.lerp(inPose,apex,smooth(u,b.closed?.16:0,.44)):
    T.MathUtils.lerp(apex,outPose,smooth(u,b.end?.63:.50,1));
}

export class WeighRoomExpression {
  constructor(scene){
    this.scene=scene;this.rigs=new Map();this.time=0;this.since=0;this.beats=[];this.index=0;
    this.aim=V();this.quat=new T.Quaternion();this.rotation=new T.Quaternion();
  }
  line(who,text){
    this.speaker=speakers[who];this.since=0;this.index=0;
    this.beats=this.speaker?utterance(text):[];
    const last=this.beats.at(-1);
    this.endOfLine=last?last.at+last.duration:0;
    this.readingAccount=this.speaker==='elsie'&&text.includes('二十七只袋');
    const onset=fragment=>this.beats.find(b=>b.offset===text.indexOf(fragment))?.at;
    this.signAt=onset('下联是')??1.8;this.amountAt=onset('二十七')??2.8;this.answerAt=onset('一只没到')??3.7;
  }
  restore(){
    for(const r of this.rigs.values())if(r.hasPose){
      for(const {b,p,q} of r.saved){b.position.copy(p);b.quaternion.copy(q);}
      r.hasPose=false;
    }
  }
  apply(cue,dt){
    this.time+=dt;this.since+=dt;
    if(cue!==this.cue){this.cue=cue;this.cueAge=0;}
    this.cueAge+=dt;
    while(this.index<this.beats.length && this.beats[this.index].at+this.beats[this.index].duration<this.since)this.index++;
    const beat=this.beats[this.index];
    const u=beat?(this.since-beat.at)/beat.duration:-1;
    const recordedOpening=this.speaker?audio.voiceHandle?.opening():undefined;
    const syllable=recordedOpening??jawOpening(this.beats,this.index,u);
    const danger=['threat','shot','gunshot','froze'].includes(cue);
    for(const [i,id] of names.entries()){
      let r=this.rigs.get(id);
      if(!r){
        const actor=this.scene.getObjectByName('weigh_actor_'+id);r=actor&&bindRocketboxFace(actor);
        if(!r)continue;
        r.blinkAt=1.4+i*.49;this.rigs.set(id,r);
      }
      r.lips[0].eye.getWorldPosition(r.position);
      r.position.lerp(r.lips[1].eye.getWorldPosition(this.aim),.5);
    }
    for(const [i,id] of names.entries()){
      const r=this.rigs.get(id);if(!r)continue;
      const speaking=id===this.speaker&&(recordedOpening!==undefined||this.since<this.endOfLine+.09);
      let partner=addressee[id];
      if(id==='victor'&&cue==='door')partner='slater';
      if(id==='elsie'&&cue==='gunshot')partner='player';
      let target=speaking?partner:(this.speaker||focus[cue]),reading=false;
      const page=this.sheet??=this.scene.getObjectByName('Weigh room blue counterfoil');
      if(cue==='ledger'&&this.readingAccount){
        if(id==='elsie'){
          reading=this.since<this.signAt || (this.since>=this.amountAt-.14&&this.since<this.answerAt-.18);
          target=this.since<this.amountAt?'player':'victor';
        }else if(id==='slater')target='victor';
        else if(id==='victor'){
          reading=this.since>.6&&this.since<this.signAt+.37;
          // He checks the person who signed the slip before meeting Elsie's eyes.
          target=this.since>this.signAt+.32&&this.since<this.amountAt+.25?'player':'elsie';
        }
      }else if(cue==='paper'){
        if(id==='hero'){target=this.cueAge<.72?'slater':'victor';reading=this.cueAge>.72&&this.cueAge<1.27;}
        if(id==='victor')reading=this.cueAge>1.2&&this.cueAge<2.55;
        if(id==='elsie')target=this.cueAge>1.65?'slater':'hero';
      }
      const other=this.rigs.get(target===id?addressee[id]:target);
      if(reading&&page?.visible){
        // Read across the entry, then settle on its total. A glance to the
        // person who signed it interrupts that scan halfway through the line.
        const scan=smooth(this.since,.45,1.72);
        page.localToWorld(this.aim.set(-.078+.123*scan,this.since<this.amountAt?.022:-.018,0));
      }
      else if(other){
        // Listen at the mouth briefly, then seek the other person's eye.
        // A held look after a question belongs to the responder.
        const listening=!speaking&&target===this.speaker&&this.endOfLine>0;
        if(listening&&this.since>.43+i*.11&&this.since<1.18+i*.14&&other.topLip){
          other.topLip.getWorldPosition(this.aim);
        }else other.lips[(i+1)%2].eye.getWorldPosition(this.aim);
      }
      else this.aim.copy(r.position);
      this.aim.sub(r.position).normalize();
      r.head.getWorldQuaternion(this.rotation);
      this.aim.applyQuaternion(this.rotation.invert());
      const forward=this.aim.dot(r.front);
      const yaw=Math.atan2(this.aim.dot(r.side),forward);
      const pitch=Math.asin(clamp(this.aim.dot(r.up),-1,1));
      // A person listening over their shoulder does not spin their neck around.
      const gain=1-Math.exp(-dt*(speaking?5.5:3.8+i*.22));
      const down=reading?-.82:-.35;
      const attention=reading?'page':target;
      if(r.attention!==attention){
        // Eyes acquire a new target before the head commits. Once there, let
        // the captured neck movement play inside a comfortable eye range.
        const big=Math.abs(yaw-r.yaw)>.65||Math.abs(pitch-r.pitch)>.50;
        if(r.attention && big && this.time-r.blinking>1.65){
          r.blinking=this.time;r.blinkAt=this.time+3.15+i*.28;
        }
        r.attention=attention;r.turnAt=this.time+(speaking?.075:.11+i*.021);
        r.headYaw=clamp(yaw,-.65,.65);r.headPitch=clamp(pitch,down,.26);
      }else{
        if(Math.abs(yaw-r.headYaw)>.20)r.headYaw=clamp(yaw,-.65,.65);
        if(Math.abs(pitch-r.headPitch)>.14)r.headPitch=clamp(pitch,down,.26);
      }
      if(this.time>=r.turnAt){
        r.yaw+=(r.headYaw-r.yaw)*gain;r.pitch+=(r.headPitch-r.pitch)*gain;
      }
      const glance=1-Math.exp(-dt*20);
      r.eyeYaw+=(clamp(yaw,-.63,.63)-r.eyeYaw)*glance;
      r.eyePitch+=(clamp(pitch,down-.015,.24)-r.eyePitch)*glance;
      const emotion=speaking?this.emotion:null;
      r.tension+=((emotion==='angry'?1:emotion==='tense'?.64:danger?1:cue==='door'?.55:cue==='ledger'?.24:.08)-r.tension)*gain;
      const smile=emotion==='warm'||(!emotion||emotion==='calm')&&id==='victor'&&(cue==='entry'||cue==='greet'||(cue==='ledger'&&(speaking||this.holdSmile)));
      const worry=emotion==='sad'||(id==='elsie'||id==='hero')&&(cue==='door'||danger);
      r.smile+=((smile?1:0)-r.smile)*gain;r.worry+=((worry?1:0)-r.worry)*gain;
      r.voice+=((speaking?syllable:0)-r.voice)*(1-Math.exp(-dt*32));
      r.round+=((speaking&&beat?.rounded?syllable:0)-r.round)*(1-Math.exp(-dt*26));
      if(this.time>=r.blinkAt){
        r.blinking=this.time;
        r.blinkAt=this.time+2.8+1.95*Math.random()+(danger?.7:0);
      }
      const age=this.time-r.blinking;
      let blink=age<.175?(age<.058?smooth(age,0,.058):1-smooth(age,.058,.175)):0;
      if(['shot','gunshot','froze'].includes(cue)){
        const reflex=this.cueAge-i*.015;
        if(reflex>=0)blink=Math.max(blink,smooth(reflex,0,.045)*(1-smooth(reflex,.09,.23)));
      }
      for(const saved of r.saved){saved.p.copy(saved.b.position);saved.q.copy(saved.b.quaternion);}
      r.hasPose=true;
      // Positive local yaw is toward the left eye, positive pitch lifts the chin.
      const handed=r.handed;
      r.head.quaternion.multiply(this.quat.setFromAxisAngle(r.up,handed*r.yaw*.72))
        .multiply(this.quat.setFromAxisAngle(r.side,-handed*r.pitch*.72));
      r.jaw.quaternion.premultiply(this.quat.setFromAxisAngle(r.side,handed*r.voice*.13));
      r.topLip?.position.addScaledVector(r.front,.0038*r.round);
      for(const [k,l] of r.lips.entries()){
        l.eye.quaternion.premultiply(this.quat.setFromAxisAngle(r.up,handed*clamp(r.eyeYaw-r.yaw*.72,-.24,.24)))
          .premultiply(this.quat.setFromAxisAngle(r.side,-handed*clamp(r.eyePitch-r.pitch*.72,-.18,.18)));
        const closure=cue==='gunshot'&&id==='player'&&k===0?Math.max(blink,smooth(this.cueAge,0,.16)*.94):blink;
        l.upper.position.addScaledVector(l.gap,.82*closure+.055*r.tension*(1-closure));
        l.lower.position.addScaledVector(l.gap,-.18*closure);
        const raised=(speaking&&id==='victor'&&k===0?.0028:0);
        l.brow.position.addScaledVector(r.up,raised-.0037*r.tension+.005*r.worry+.0016*r.voice);
        l.brow.position.addScaledVector(r.side,(k?1:-1)*.0021*r.tension);
        l.outer.position.addScaledVector(r.up,raised*.65+.0018*r.tension);
        const smileLift=r.smile*(k?.002:.0037);
        l.lip.position.addScaledVector(r.up,smileLift-.0024*r.worry-.0017*r.tension-.0012*r.voice);
        l.lip.position.addScaledVector(r.side,(k?-1:1)*.0024*r.smile);
        l.lip.position.addScaledVector(r.side,(k?1:-1)*.0038*r.round);
        l.cheek?.position.addScaledVector(r.up,smileLift*.65);
      }
    }
  }
}
