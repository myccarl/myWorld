import * as T from 'three';
import {makeWeighRoomSet} from './weigh_room_set.js';
import {makeWeighRoomCast} from './weigh_room_cast.js';
import {WeighRoomExpression} from './weigh_room_expression.js';
import {lightWeighRoom} from './weigh_lighting.js';
import {makeWeighLens} from './weigh_lens.js';
import {beatClock} from './beat_clock.js';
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
  const actors=makeWeighRoomCast(scene,world,undefined,camera);
  set.dressCounterfoil(scene.getObjectByName('Weigh room blue counterfoil'));
  const eyes={},focalPoint=V(0,0,0);
  const ready=Promise.all([actors.ready,set.ready,lighting.ready]).then(()=>{
    for(const role of new Set(Object.values(subjects))){
      eyes[role]=scene.getObjectByName('weigh_actor_'+role)?.getObjectByName('head');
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
  const mark=V(0,0,.13);
  let clock, limit=Infinity, index=0;
  let afterReport=false,reported=false,heldThreat=2;
  return {
    scene,camera,ready,restoreGraphics:lighting.restore,
    get cue(){return cue;},
    action(duration, seconds) {
      const end=age+duration;
      return clock=beatClock(duration, seconds, () => {
        age=Math.min(limit,Math.max(age,end));
        this.render(0);
      });
    },
    line(who,text,i){
      clock=null;
      index=i;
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
      expression.line(who,text);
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
    dispose(){spark.material.map.dispose();spark.material.dispose();actors.dispose?.();set.dispose?.();lens.dispose();lighting.dispose();scene.clear();},
    render(dt){
      age=Math.min(limit,age+(clock ? clock.tick(dt) : dt));expression.restore();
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
      set.pose?.(cue,age,expression);
      if(set.needle)set.needle.rotation.z=cue==='shot'?-1.12*Math.exp(-age*1.8)*Math.sin(Math.min(age,.8)*17):0;
      const canvas=world.renderer.domElement,ratio=canvas.width/Math.max(1,canvas.height);
      if(ratio!==aspect){
        aspect=ratio;camera.aspect=ratio;camera.fov=ratio<1?53:42;camera.updateProjectionMatrix();
        // Keep the actors above the text panel, particularly in landscape.
        camera.projectionMatrix.elements[9]-=ratio<1?.18:.32;
        camera.projectionMatrixInverse.copy(camera.projectionMatrix).invert();
      }
      const shot=cue==='shot' && index===2 ? 'entry' :
        cue==='shot' && index>=3 ? 'outstretched' :
        cue==='froze' && index===3 ? 'handover' : hold?(cue==='shot'?'playerResponds':'threat'):cue==='ledger'?ledgerShot:cue==='paper'?paperShot:cue;
      const [from,to,width]=shots[shot]??shots.entry;
      aim.fromArray(to);desired.fromArray(from).sub(aim);
      const fit=width/(2*Math.tan(T.MathUtils.degToRad(camera.fov/2))*aspect);
      if(fit>desired.length())desired.setLength(fit);
      desired.add(aim);
      const hardCut=cut,k=cut?1:1-Math.exp(-dt*5);
      eye.lerp(desired,k);look.lerp(aim,k);cut=false;
      camera.position.copy(eye);camera.lookAt(look);
      const head=eyes[subjects[shot]];
      if(head)head.getWorldPosition(focalPoint);else focalPoint.copy(look);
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
      try{lens.render(focalPoint,dt,hardCut);}finally{shadows.autoUpdate=auto;}
    }
  };
}
