import {voiceOf} from '../voice.js';
import {finishHands,resetHands,delivery,speak} from './story_hands.js';
import * as T from 'three';
import {makeWeighRoomSet} from './weigh_room_set.js';
import {makeWeighRoomCast} from './weigh_room_cast.js';
import {WeighRoomExpression} from './weigh_room_expression.js';
import {lightWeighRoom} from './weigh_lighting.js';
import {focusEyes} from './film.js';
import {makeWeighLens} from './weigh_lens.js';
import {beatClock} from './beat_clock.js';
import {handTakes} from './hand_take.js';
import {payDayCoverage} from './weigh_coverage.js';
import {cinema} from './cinema.js';
import {audio} from '../audio/audio.js';

// Local metres. Maintain the same side of the line between the desk and door
// through all three outcomes. The last value reserves the horizontal subject span.
const shots={
  entry: [[.15,2.08,4.62],[-.05,1,-.65],6.8],
  greet: [[.05,1.68,2.18],[-1.3,1.18,-1.68],2.5],
  sit: [[.45,1.92,3.76],[-1.28,.97,-.15],3.6],
  stand: [[.60,1.92,3.85],[-1.3,1.1,-.05],3.6],
  ledger: [[.25,1.85,3.52],[-.94,1.09,-.49],3.65],
  ledgerElsie: [[-.50,1.52,1.81],[-1.67,1.27,.08],1.85],
  smile: [[-1.42,1.66,.08],[-1.42,1.54,-1.18],.78],
  ledgerVictor: [[-.20,1.66,1.77],[-1.39,1.33,-1.32],2.18],
  door: [[-.44,1.90,3.25],[1.78,1.20,-1.70],3.6],
  paper: [[-2.34,1.60,-.80],[.02,1.32,-.20],1.65],
  paperReply: [[-1.62,1.54,-.88],[.04,1.34,.03],1.18],
  threat: [[2.50,1.74,1.14],[.72,1.53,-.67],2.62],
  outstretched: [[-.31,1.57,2.52],[-.83,1.15,.42],2.2],
  handover: [[-.22,1.05,1.95],[-.24,.63,.40],1.18],
  playerResponds: [[2.24,1.73,2.25],[.10,1.26,-.42],3.78],
  shot: [[-.42,1.75,2.99],[1.24,.94,-1.19],2.85],
  gunshot: [[.64,1.57,3.14],[.1,.75,.52],2.64],
  froze: [[.39,1.54,3.17],[.06,.79,-.05],2.72]
};
const V=(x,y,z)=>new T.Vector3(x,y,z);
const subjects={entry:'victor',greet:'victor',sit:'player',stand:'player',ledger:'elsie',
  ledgerElsie:'elsie',ledgerVictor:'victor',door:'slater',paper:'hero',paperReply:'hero',
  shot:'slater',gunshot:'player',froze:'hero'};

export function createWeighRoom(world){
  const scene=new T.Scene(),camera=new T.PerspectiveCamera(46,1,.05,35);
  const lighting=lightWeighRoom(scene,world),lens=makeWeighLens(world,scene,camera);
  const set=makeWeighRoomSet(world);scene.add(set.root);
  const lastBeats=new Map();let accent;
  const actors=makeWeighRoomCast(scene,world,undefined,camera);
  set.dressCounterfoil(scene.getObjectByName('Weigh room blue counterfoil'));
  const compose=payDayCoverage(scene,actors.actors);
  const eyes={},roots={},focalPoint=V(0,0,0);
  const parcel=new T.Group(),offset=V(-1.6,0,1.6);
  const ready=Promise.all([actors.ready,set.ready,lighting.ready]).then(()=>{
    if(!set.root.parent)return; // A return to the title may have disposed the set during loading.
    parcel.add(scene.getObjectByName('Player stage prop').children[0].clone());
    for(const role of new Set(Object.values(subjects))){
      roots[role]=scene.getObjectByName('weigh_actor_'+role);
      eyes[role]=roots[role]?.getObjectByName('head');
    }
  });
  const expression=new WeighRoomExpression(scene);
  const eye=V(0,0,0),look=V(0,0,0),aim=V(0,0,0),desired=V(0,0,0);
  let cue=null,ledgerShot='ledger',paperShot='paper',age=0,cut=true,aspect=0,shadowTime=0;
  const outcomes=new Set(['shot','gunshot','froze']);
  const flashCanvas=document.createElement('canvas');flashCanvas.width=flashCanvas.height=64;
  const g=flashCanvas.getContext('2d'),glow=g.createRadialGradient(32,32,0,32,32,32);
  glow.addColorStop(0,'#fffbe3');glow.addColorStop(.18,'#ffe1a2');
  glow.addColorStop(.42,'rgba(255,168,67,.65)');glow.addColorStop(1,'rgba(255,147,40,0)');
  g.fillStyle=glow;g.fillRect(0,0,64,64);
  const spark=new T.Sprite(new T.SpriteMaterial({map:new T.CanvasTexture(flashCanvas),transparent:true,
    depthWrite:false,blending:T.AdditiveBlending,toneMapped:false}));
  spark.name='Weigh room · report';spark.visible=false;scene.add(spark);
  const mark=V(0,.024,.144);
  // 最后一句切回秤台。手、布边和道具都用同一条时间轴，交接期间不换道具。
  parcel.rotation.set(0,Math.PI/2,Math.PI/2,'YXZ');
  parcel.position.set(-.029,0,-.013);
  let wrap,coat;
  function pocket(t,ratio,inside=false){
    const take=inside?handTakes.select('insidePocket','draw',0):handTakes.select('pocketWeight','n1',1);
    const a=actors.actors.player;
    if(!take||!a.ch.object.getObjectByName(take.rig))return false;
    if(wrap!==take.root){detach();wrap=take.root;scene.add(wrap);}
    coat=take;
    a.ik.reset();resetHands(a.ch);take.pose(a.ch,t);take.seek(t);
    wrap.position.copy(a.stage.position).add(a.ch.object.position);
    wrap.rotation.y=a.ch.heading;
    // 贴袋以大腿根为基准。舞台的站姿和烘焙初始姿势有前后偏差。
    const thigh=a.bones.thigh_r;
    if(thigh){
      const offset=wrap.worldToLocal(thigh.getWorldPosition(aim));
      wrap.translateZ((offset.z+.024)*.66);
    }
    camera.position.copy(wrap.localToWorld(eye.fromArray(ratio<1?take.eyePortrait:take.eye)));
    camera.lookAt(wrap.localToWorld(focalPoint.fromArray(take.look)));
    return true;
  }
  function handover(t,ratio){
    const take=handTakes.select('napkin','shot',5),other=handTakes.select(take?.partnerTake,'shot',5);
    const {elsie,player}=actors.actors;
    if(!take||!other||!elsie.ch.object.getObjectByName(take.rig)||!player.ch.object.getObjectByName(other.rig))return false;
    if(wrap!==take.root){
      detach();wrap=take.root;scene.add(wrap);wrap.position.copy(offset);take.dress(world);
      wrap.getObjectByName('Parcel').add(parcel);parcel.visible=true;
    }
    scene.getObjectByName('Player stage prop').visible=false;
    for(const a of [elsie,player]){
      a.ik.reset();resetHands(a.ch);a.stage.position.copy(offset);
      if(a===player)a.stage.position.z-=1.02;
      a.ch.object.position.set(0,0,0);a.ch.heading=a===player?Math.PI:0;
      (a===player?other:take).pose(a.ch,t);
    }
    take.seek(t);
    camera.position.fromArray(ratio<1?take.eyePortrait:take.eye).add(offset);
    camera.lookAt(focalPoint.fromArray(take.look).add(offset));
    return true;
  }
  function detach(){coat?.releaseCoat();coat=null;parcel.removeFromParent();wrap?.removeFromParent();wrap=null;}
  let clock, limit=Infinity, index=0;
  let afterReport=false,reported=false,heldThreat=2;
  return {
    scene,camera,ready,restoreGraphics:lighting.restore,
    get cue(){return cue;},
    seek(name,i,seconds){
      this.enter(name);clock=null;cut=true;index=i;actors.invalidate();
      // Preserve timing gates on subsequent lines of a continuous take.
      const offset=({door:i?2.45:0,paper:i===6?.42:i>=7?1.66:0,
        greet:i>2?1.25:0,sit:i?1.05:0,gunshot:i>=2?3.2:i?1:0,shot:i>=2?1.38:i?.77:0,froze:i===2?.18:i>=4?3.78:i===3?1.78:0})[cue]||0;
      age=Math.min(limit,seconds+offset);
      expression.since=seconds;expression.cue=cue;expression.cueAge=age;
      expression.index=0;reported=true;
      for(const actor of Object.values(actors.actors)){
        const motion=actor.motion;
        if(motion?.hip)motion.hip.position.copy(motion.restHip);
        if(motion?.take)motion.take.action.timeScale=1;
        actor.motion=null;
      }
    },
    action(duration, seconds) {
      if(cue==='shot'&&index===5)duration=handTakes.select('napkin','shot',5)?.length||duration;
      const end=age+duration;
      return clock=beatClock(duration, seconds, () => {
        age=Math.min(limit,Math.max(age,end));
        this.render(0);
      });
    },
    line(who,text,i){
      clock=null;
      index=i;expression.lineIndex=i;cut=true;
      // Do not play the handover while the player is still reading the
      // preceding memory. Releasing a gate continues the existing animation.
      limit=Infinity;
      if(cue==='froze') limit=i<2 ? .18 : i===2 ? 1.78 : Infinity;
      if(cue==='shot' && i<5) limit=1.38;
      if(cue==='paper' && i===5) limit=.42;
      expression.holdSmile=cue==='ledger' && who==='narr' && expression.speaker==='victor';
      if(expression.holdSmile){ledgerShot='smile';cut=true;}
      if(cue==='ledger' && who==='narr' && i===0){ledgerShot='entry';cut=true;}
      if(outcomes.has(cue))cut=true;
      const wasReading=expression.readingAccount;
      expression.line(who,text);expression.emotion=world.film.emotion;
      const active=who==='维克托'&&['ledger','greet'].includes(cue)||who==='斯拉特'&&cue==='door';
      const offer=cue==='ledger'&&i===3&&expression.speaker==='victor';
      accent=active?delivery(lastBeats,expression.speaker,text,expression.emotion,voiceOf(who,text)?.ms/1000||3,offer?'offer':null):null;
      // Keep the step in the wide shot, then see the hand let go as he
      // starts telling Victor whose bags they were.
      if(cue==='paper'&&who==='hero'&&text.includes('袋子')&&paperShot==='paper'){
        paperShot='paperReply';cut=true;
      }
      if(cue==='ledger' && who!=='narr'){
        // Stay with her lowered hand through his first answer. On subsequent
        // lines use a cut instead of slewing the camera between speakers.
        if(wasReading&&who==='维克托')return;
        const next=who==='埃尔西'?'ledgerElsie':who==='维克托'?'ledgerVictor':'ledger';
        if(ledgerShot!==next){ledgerShot=next;cut=true;}
      }
    },
    enter(next){
      if(next===cue)return;
      expression.line(null,'');
      ledgerShot='ledger';paperShot='paper';
      if(cue==='threat')heldThreat=Math.max(.8,age);
      cut=cue===null||['paper','threat','shot','gunshot','froze'].includes(next);
      afterReport=false;reported=false;spark.visible=false;
      cue=next;age=0;limit=Infinity;clock=null;index=0;
    },
    dispose(){detach();cinema.fade(0);spark.material.map.dispose();spark.material.dispose();actors.dispose?.();set.dispose?.();lens.dispose();lighting.dispose();scene.clear();},
    render(dt){
      for(const a of Object.values(actors.actors)){a.propIK?.reset();resetHands(a.ch);}
      age=Math.min(limit,age+(clock ? clock.tick(dt) : dt));expression.restore();
      cinema.fade(cue==='entry'?.66*(1-T.MathUtils.smoothstep(age,0,.42)):0);
      const result=outcomes.has(cue),reportAt=cue==='gunshot'?.40:.23;
      const releaseAt=reportAt+.40,hold=result&&age<releaseAt;
      actors.pose(hold?'threat':cue,result?(hold?heldThreat+age:Math.max(0,age-releaseAt)):age,undefined,expression.speaker,expression);
      spark.visible=false;
      if(hold){
        const prop=actors.impact(cue,age);
        const elapsed=age-reportAt;
        if(elapsed>=0&&elapsed<.16){
          prop.localToWorld(spark.position.copy(mark));spark.visible=true;
          spark.scale.setScalar(.26+.60*elapsed);
          spark.material.opacity=1-elapsed/.16;
        }
      }
      if(result&&!reported&&age>=reportAt){reported=true;audio.play('pistolReport');}
      if(result&&!afterReport&&age>=releaseAt){afterReport=true;cut=true;}
      expression.apply(cue,dt);
      for(const [id,a] of Object.entries(actors.actors))if(a.stage.visible){
        const free=accent?.id===id&&!['l','r'].some(s=>a.ik.saved.has(a.ik.bones['upperarm_'+s]));
        finishHands(a.ch,'counter',free?speak(accent,expression.since,audio.voiceHandle?.opening?.()||0,dt):null);
      }
      actors.seatPaper();actors.poseProps();
      set.pose?.(cue,age,expression,dt);
      // The reaction has its own clock. The fall is held at 1.38 s until
      // Elsie takes the weapon, even if the spoken line lasts much longer.
      const knock=cue==='shot'?(index===1?expression.since:index>1?4:0):0;
      const travel=T.MathUtils.smoothstep(knock,1.43,1.736);
      const bounce=Math.max(0,knock-1.736);
      const stop=travel*(1-.094*Math.abs(Math.sin(23*bounce))*Math.exp(-5*bounce));
      set.needle.rotation.z=-2.356*stop;
      set.beam.rotation.z=-.233*stop;
      const canvas=world.renderer.domElement,ratio=canvas.width/Math.max(1,canvas.height);
      if(ratio!==aspect){
        aspect=ratio;camera.aspect=ratio;camera.fov=ratio<1?53:42;camera.updateProjectionMatrix();
        // Keep the actors above the text panel, particularly in landscape.
        camera.projectionMatrix.elements[9]-=ratio<1?.10:.08;
        camera.projectionMatrixInverse.copy(camera.projectionMatrix).invert();
      }
      const decision=cue==='threat'&&world.storyDirector?.node?.system==='quickdraw';
      if(decision&&pocket(expression.since,ratio,true)||
         cue==='entry'&&index===1&&pocket(expression.since,ratio)||
         cue==='shot'&&index===5&&handover(expression.since,ratio)){
        lens.render(focalPoint,dt,true);return;
      }
      if(wrap)detach();
      const shot=cue==='shot' && index===2 ? 'entry' :
        cue==='shot' && index>=3 ? 'outstretched' :
        cue==='froze' && index===3 ? 'handover' : hold?(cue==='shot'?'playerResponds':'threat'):cue==='ledger'?ledgerShot:cue==='paper'?paperShot:cue;
      const [from,to,width]=shots[shot]??shots.entry;
      aim.fromArray(to);desired.fromArray(from).sub(aim);
      const fit=width/(2*Math.tan(T.MathUtils.degToRad(camera.fov/2))*aspect);
      if(ratio>=1&&fit>desired.length())desired.setLength(fit);
      desired.add(aim);
      const coverage=(!hold||cue==='froze'||cue==='gunshot'||cue==='shot')&&compose(cue,index,expression.speaker,expression.since,age,ratio,desired,aim,focalPoint,ledgerShot);
      const hardCut=cut||desired.distanceToSquared(eye)>1.10,k=hardCut?1:1-Math.exp(-dt*9);
      eye.lerp(desired,k);look.lerp(aim,k);cut=false;
      camera.position.copy(eye);camera.lookAt(look);
      const role=subjects[shot]||expression.speaker;
      if(!coverage&&!focusEyes(roots[role],focalPoint)){
        if(eyes[role])eyes[role].getWorldPosition(focalPoint);else focalPoint.copy(look);
      }
      if(shot==='threat')focalPoint.copy(aim);
      // A resting dialogue pose can reuse its last shadow between frames.
      // Colour, paper contacts and facial animation continue at display rate.
      const shadows=world.renderer.shadowMap,auto=shadows.autoUpdate;
      if(world.qualityName==='medium'&&auto&&shadows.enabled){
        const interval=age<1.5?1/30:1/24;
        shadowTime+=dt;shadows.autoUpdate=false;
        if(hardCut||shadowTime+1e-7>=interval){
          shadows.needsUpdate=true;shadowTime=hardCut?0:shadowTime%interval;
        }
      }
      try{lens.render(focalPoint,dt,hardCut,cue==='gunshot'&&index===1?T.MathUtils.smoothstep(expression.since,0,.54):0);}finally{shadows.autoUpdate=auto;}
    }
  };
}
