import * as T from 'three';
import {makeWeighRoomSet} from './weigh_room_set.js';
import {makeWeighRoomCast} from './weigh_room_cast.js';
import {WeighRoomExpression} from './weigh_room_expression.js';
import {lightWeighRoom} from './weigh_lighting.js';
import {makeWeighLens} from './weigh_lens.js';

// Local metres. Maintain the same side of the line between the desk and door
// through all three outcomes. The last value reserves the horizontal subject span.
const shots={
  entry: [[.15,2.08,4.62],[-.05,1,-.65],6.8],
  greet: [[.05,1.68,2.18],[-1.3,1.18,-1.68],2.5],
  sit: [[.45,1.92,3.76],[-1.28,.97,-.15],3.6],
  stand: [[.60,1.92,3.85],[-1.3,1.1,-.05],3.6],
  ledger: [[.25,1.85,3.52],[-.94,1.09,-.49],3.65],
  ledgerElsie: [[-.50,1.52,1.81],[-1.67,1.27,.08],1.85],
  ledgerVictor: [[-.20,1.66,1.77],[-1.39,1.33,-1.32],2.18],
  door: [[-.44,1.90,3.25],[1.78,1.20,-1.70],3.6],
  paper: [[-2.34,1.60,-.80],[.02,1.32,-.20],1.65],
  paperReply: [[-1.62,1.54,-.88],[.04,1.34,.03],1.18],
  threat: [[-.62,1.84,3.48],[.88,1.16,-.77],3.5],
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
  return {
    scene,camera,ready,restoreGraphics:lighting.restore,
    get cue(){return cue;},
    line(who,text){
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
      cut=cue===null||['paper','shot','gunshot','froze'].includes(next);
      cue=next;age=0;
    },
    dispose(){actors.dispose?.();set.dispose?.();lens.dispose();lighting.dispose();scene.clear();},
    render(dt){
      age+=dt;expression.restore();actors.pose(cue,age,undefined,expression.speaker,expression);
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
      const shot=cue==='ledger'?ledgerShot:cue==='paper'?paperShot:cue;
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
