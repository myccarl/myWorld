import * as T from 'three';
import {makeWeighRoomSet} from './weigh_room_set.js';
import {lightWeighRoom} from './weigh_lighting.js';
import {makeWeighLens} from './weigh_lens.js';
import {costume,releaseObject} from './weigh_room_cast.js';
import {loadGltfCharacter,Humanoid} from './character.js';
import {ContactPose} from './leisure_pose.js';
import {MailHandoff} from './mail_staging.js';
import {MailPerformance} from './mail_performance.js';
import {getConfig} from '../config.js';
import {playerVariants} from '../../story/cast.js';
import {audio} from '../audio/audio.js';
import {beatClock} from './beat_clock.js';
import {paySlip} from './pay_slip.js';

const V=(x=0,y=0,z=0)=>new T.Vector3(x,y,z);
const ease=T.MathUtils.smoothstep;
const parts={
  hero:['rb_suit_hero',1.78],slater:['rb_work_slater',1.86],dan:['rb_work_dan',1.70],
  elsie:['rb_suit_elsie',1.65],victor:['rb_suit_victor',1.76]
};
const wide=[[-.45,1.82,2.98],[.47,1.12,-1.26],3.45];
const shots={
  threshold:[[-1.78,1.73,1.93],[-.28,1.0,-2.27],2.66],
  signature:[[-.25,1.98,.25],[-.44,1.0,-2.56],1.85],
  repair:[[-1.75,1.52,1.18],[-.10,.99,-1.48],2.1],
  alf:[[-1.10,1.62,.73],[-.04,1.16,-1.89],1.92],
  scale:[[.16,1.54,1.93],[1.47,1.05,-1.12],2.03],
  pull:[[.17,1.55,2.27],[1.18,1.04,-.91],2.58],
  slip:[[-.39,1.58,-1.15],[-.18,1.17,-1.84],.54],
  tally:[[-.33,1.53,-.90],[-.36,1.17,-1.64],.71],
  strap:[[-.16,1.68,-1.20],[-.82,1.43,-1.19],.74],
  glance:[[-.62,1.65,-1.18],[.25,1.56,-2.08],.82],
  weights:[[-.02,.76,-.22],[.45,.42,-1.18],1.26],
  exit:[[-.05,1.6,1.72],[2.43,1.04,-1.99],2.65],
  wages:[[1.24,.72,-.51],[1.11,.16,-1.06],.62],
  after:[[-1.15,1.44,1.34],[.43,1.07,-1.05],2.05],wide
};

export function createPrologue(world){
  const scene=new T.Scene(),camera=new T.PerspectiveCamera(43,1,.045,40);
  const set=makeWeighRoomSet(world);scene.add(set.root);
  const light=lightWeighRoom(scene,world),lens=makeWeighLens(world,scene,camera);
  const root=new T.Group();scene.add(root);
  const actors={},face=new MailPerformance(),player=playerVariants[getConfig()?.player]||playerVariants.m;
  const book=paySlip(),paper=book.geometry.attributes.position;
  const corner=paper.getZ(0);
  const pen=new T.Mesh(new T.CylinderGeometry(.005,.007,.16,8),new T.MeshStandardMaterial({color:0x202c44}));
  const ink=new T.Mesh(new T.CylinderGeometry(.026,.039,.079,10),new T.MeshStandardMaterial({color:0x28446e}));
  ink.position.set(-.86,.932,-2.62);root.add(pen,ink);
  const coinMaterial=new T.MeshStandardMaterial({color:0xb09a69,roughness:.48,metalness:.62});
  const coin=new T.Mesh(new T.CylinderGeometry(.021,.021,.005,14),coinMaterial);
  const coins=[coin,coin.clone(),coin.clone(),coin.clone()];
  root.add(book,...coins);
  const exchange=new MailHandoff(),flow=V(-1,0,0),mid=V(-.36,1.17,-1.64);
  const tally=new T.Mesh(new T.BoxGeometry(.215,.091,.009),coinMaterial);
  const label=document.createElement('canvas');label.width=256;label.height=96;
  const g=label.getContext('2d');g.fillStyle='#bd974d';g.fillRect(0,0,256,96);
  g.fillStyle=g.strokeStyle='#49371d';g.lineWidth=4;g.strokeRect(7,7,242,82);
  g.font='bold 54px Georgia';g.textAlign='center';g.fillText('HALL',128,67);
  const map=new T.CanvasTexture(label);map.colorSpace=T.SRGBColorSpace;
  const plate=new T.Mesh(new T.PlaneGeometry(.212,.088),new T.MeshStandardMaterial({map}));
  plate.position.z=-.005;plate.rotation.y=Math.PI;tally.add(plate);root.add(tally);
  const strap=new T.Group();
  function leather(w,h,d,x,y,z,colour){
    const piece=new T.Mesh(new T.BoxGeometry(w,h,d),new T.MeshStandardMaterial({color:colour}));
    piece.position.set(x,y,z);strap.add(piece);
  }
  leather(.35,.47,.16,0,-.17,.23,0x59412e);
  leather(.059,.42,.028,.16,-.10,-.15,0x875831);
  leather(.059,.03,.35,.16,.12,.02,0x875831);
  for(let i=0;i<5;i++)leather(.052,.006,.006,.16,-.026+i*.011,-.166,0x448acd);
  root.add(strap);
  const weights=Array.from({length:3},()=>{
    const w=new T.Mesh(new T.CylinderGeometry(.047,.054,.083,12),coinMaterial);
    const knob=coin.clone();knob.position.y=.054;knob.scale.y=6;w.add(knob);
    root.add(w);return w;
  });
  const board=new T.Mesh(new T.BoxGeometry(.65,.039,.28),new T.MeshStandardMaterial({color:0x735134}));
  root.add(board);
  const handProps=[book,board,tally,strap,pen,ink,...coins,...weights];
  const bell=new T.Group(),metal=new T.MeshStandardMaterial({color:0x6c5637,metalness:.59,roughness:.44});
  const iron=new T.MeshStandardMaterial({color:0x384342,roughness:.86});
  const box=new T.Mesh(new T.BoxGeometry(.35,.21,.22),iron);
  const dome=new T.Mesh(new T.SphereGeometry(.097,16,10,0,Math.PI*2,0,Math.PI*.5),metal);
  dome.position.set(.04,.12,.025);bell.add(box,dome);bell.position.set(.27,1.012,-2.64);root.add(bell);
  const definitions={...parts,player:[player.model.split('/').at(-1).replace('.glb',''),player.height]};
  let clock;
  let closed=false,cue='',idx=0,who='',age=0,from=V(),aim=V(),out=V(),target=V(),pole=V(),left=V(),right=V();
  const axis=V(),tip=V(),turn=new T.Quaternion(),rotation=new T.Quaternion();
  const ready=Promise.all([set.ready,light.ready,...Object.entries(definitions).map(async([id,[asset,height]])=>{
    let ch;
    try{ch=await loadGltfCharacter('assets/characters/'+asset+'.glb',{height,world,stage:true,role:id,viewCamera:camera,
      castShadow:world.castsShadow('player'),costume:c=>{costume(id,c);if(id==='dan')c.setCapVisible(false);}});}
    catch{ch=new Humanoid({height});}
    if(closed){ch.appearance?.dispose();releaseObject(ch.object);return;}
    root.add(ch.object);ch.object.name='prologue_'+id;actors[id]={ch,ik:new ContactPose(),height};actors[id].ik.bind(ch);
  })]);
  function place(id,x,z,heading,clip,dt,y=0){
    const a=actors[id];if(!a)return;
    const ch=a.ch;ch.object.visible=true;ch.object.position.set(x,y,z);ch.heading=heading;
    ch.play(clip);ch.update(dt);
  }
  function reach(id,side,x,y,z){
    const a=actors[id];if(!a?.ik.bones['hand_'+side])return;
    pole.copy(a.ch.object.position);pole.x+=side==='r'?-.35:.35;pole.y+=.82;pole.z+=.14;
    a.ik.solve(side,false,target.set(x,y,z),pole);
  }
  function bendOver(id,angle){
    const a=actors[id];if(!a)return;
    axis.set(-Math.cos(a.ch.heading),0,Math.sin(a.ch.heading));
    for(const [joint,share] of [['pelvis',.22],['spine_01',.50],['spine_02',.28]]){
      const b=a.ik.bones[joint];if(!b)continue;
      b.getWorldQuaternion(rotation);
      a.ik.orient(b,rotation.premultiply(turn.setFromAxisAngle(axis,angle*share)));
    }
  }
  return {scene,camera,ready,restoreGraphics:light.restore,
    get cue(){return cue;},
    enter(name){
      const id=name.replace(/^arrival\//,'');
      if(id===cue)return;
      cue=id;idx=0;age=0;
      // Keep Alf upright from the reply through the hand insert, even on a fast skip from n1.
      if(cue==='n3_help')actors.hero.ch.play('idle',true);
    },
    action(duration, seconds) {
      return clock=beatClock(duration, seconds, () => {age=Math.max(duration,age);this.render(0);});
    },
    line(speaker,text,index){clock=null;who=speaker;idx=Math.max(0,index??0);age=0;},
    render(dt){
      age+=clock ? clock.tick(dt) : dt;face.restore();
      for(const a of Object.values(actors)){a.ik.reset();a.ch.object.visible=false;}
      for(const prop of handProps)prop.visible=false;
      let view='repair';
      const collect=cue==='collect'||cue==='struck'||cue==='paid';
      const memory=cue==='n3_curious'&&idx===1||cue==='n4_receipt';
      if(memory){
        place('player',-.88,-2.04,-.47,'idle',dt);
        place('elsie',-.09,-2.13,.54,who==='埃尔西'?'talk':'idle',dt);
        place('victor',-.62,-3.28,Math.PI,'idle',dt);
        const offer=cue==='n4_receipt'&&idx>0?1:ease(age,0,.94);
        ink.visible=pen.visible=true;
        pen.position.set(-.73+.16*offer,1.06,-2.84+.37*offer);pen.rotation.z=.51;
        reach('player','r',-.56,1.02,-2.38-.12*offer);
        reach('victor','r',-.60,1.12,-2.98+.38*offer);
        if(cue==='n4_receipt')reach('elsie','l',-.52,1.16-.11*offer,-2.46);
        view='signature';
      }else if(collect){
        const push=cue==='struck'?(idx>0?1:ease(age,0,.70)):0;
        const released=cue!=='collect'&&idx>=2;
        if(!released){
          place('dan',1.40,-1.30,-.40,'crouch',dt,.12);
          bendOver('dan',1.16);
          reach('dan','l',1.18,.19,-1.59);reach('dan','r',1.47,.23,-1.47);
        }else if(idx===2)place('dan',1.24+ease(age,0,1.6)*1.43,-1.31-ease(age,0,1.6)*1.24,-.87,'jog',dt);
        if(cue!=='struck'||idx<3){
          const exit=cue==='struck'&&idx===2?ease(age,.52,2.1):0;
          place('slater',1.73+push*.33+1.49*exit,-1.34-push*.32-2.17*exit,exit?-.59:1.46,exit?'walk':'idle',dt,.12*(1-exit));
          if(cue==='collect'){
            bendOver('slater',.59*(idx?1:ease(age,0,.65)));
            const shoulder=actors.dan?.ik.bones.spine_02;
            if(shoulder){shoulder.getWorldPosition(tip);reach('slater','r',tip.x+.035,tip.y+.035,tip.z+.02);}
          }
        }
        place('player',.50+push*.28,-.54,-.95,'idle',dt);
        const gather=cue==='struck'&&idx===4;
        place('hero',gather?.18:-.42,-1.22,-1.45,gather?'crouch':'idle',dt);
        if(cue==='struck'){
          for(const [i,w] of weights.entries()){
            const roll=idx?1:ease(age,.35,.91+i*.065);
            w.visible=true;
            w.position.set(1.05-roll*(.61-i*.07),.16-.115*roll,-1.18+i*.105);
            w.rotation.z=6.28*roll;
            if(!gather)continue;
            const lift=ease(age,i*.74+.23,i*.74+.69);
            w.position.lerp(target.set(.96,.17,-1.26+.12*i),lift);
            if(i===Math.min(2,Math.floor(age/.74))){
              bendOver('hero',.57*(1-lift));
              reach('hero','r',w.position.x,w.position.y+.06+lift*.28,w.position.z);
              const finger=actors.hero.ik.bones.index_02_r;
              if(finger&&lift>0)w.position.lerp(finger.getWorldPosition(tip),lift);
            }
          }
        }
        if(cue==='struck'&&idx===0)reach('player','r',1.31,1.27,-.89);
        if(cue==='paid'){
          for(const [i,c] of coins.entries()){c.visible=true;c.position.set(1.05+i*.043,.127+(idx?0:.28*(1-ease(age,.2,.55+i*.04))),-1.08-(i%2)*.04);}
          if(idx===0){
            place('player',.72,-.71,-.65,'crouch',dt);
            bendOver('player',.78);
            reach('player','r',1.11,.18+.28*(1-ease(age,0,.48))+.23*ease(age,.64,1.18),-1.04);
          }
        }
        view=cue==='collect'?(idx===3?'wide':'scale'):cue==='struck'?'pull':idx===0?'wages':'wide';
        if(idx===2)view='exit';
        if(cue!=='collect'&&idx>=3)view=gather?'weights':'after';
      }else{
        const fixing=cue==='n1'||cue==='n9'&&idx<2;
        const giving=cue==='n6'&&idx>0;
        if(giving){
          place('hero',.06,-1.64,Math.PI/2,'idle',dt);
          place('player',-.78,-1.64,-Math.PI/2,'idle',dt);
        }else{
          place('hero',.29,-2.11,fixing?-.03:2.14,fixing?'crouch':'idle',dt);
          place('player',-.97,-1.30,-.96,'idle',dt);
        }
        if(fixing)reach('hero','r',.22,1.08,-2.48);
        view=cue==='n1'?'threshold':who==='hero'?'alf':'repair';
        if((cue==='n4'||cue==='n3_help')&&idx===1){
          const draw=ease(age,0,.9),press=ease(age,.73,1.38);
          board.visible=cue==='n3_help';board.position.set(-.27,1.08,-2.21);board.rotation.x=.25;
          if(board.visible)reach('player','r',-.56,1.1,-2.08);
          const hand=actors.hero.ik;
          const pad=hand.pinchPaper('l',target.set(-.06,1.04+.15*draw,-2.15+.31*draw),
            V(-1,0,0),V(0,.52,.85),pole.set(.53,.87,-1.7),1);
          book.visible=true;book.rotation.set(-.56,-.11,-.19+.17*press);
          book.position.set(-.099,0,0).applyQuaternion(book.quaternion).add(pad);
          if(board.visible){
            book.localToWorld(target.set(-.07-.032*press,.062,.015*(1-press)));
            hand.pinchPaper('r',target,V(-.32,-.88,-.34).normalize(),V(0,.52,.85),pole.set(-.14,.91,-2.22),1);
          }
          const z=corner+.038*(1-press);
          if(Math.abs(paper.getZ(0)-z)>.00001){
            paper.setZ(0,z);paper.needsUpdate=true;book.geometry.computeVertexNormals();
          }
          view='slip';
        }
        if(giving){
          exchange.pose(tally,mid,flow,actors.hero.ch,actors.player.ch,
            actors.hero.ik,actors.player.ik,idx===1?age:3.2,true);
          if(idx===1)view='tally';
        }
        if(['n7','n7_joke','n8'].includes(cue)){
          const pull=cue==='n7'&&!idx?Math.sin(Math.PI*ease(age,0,1.23)):0;
          strap.visible=true;strap.position.set(-.97,1.41+.08*pull,-1.30);strap.rotation.y=-.96;
          if(cue==='n7'&&!idx){
            strap.localToWorld(target.set(.16,-.06,-.17));
            reach('player','r',target.x,target.y,target.z);view='strap';
          }else if(cue==='n8')view='glance';
        }
        if(cue==='n9'&&idx===2)reach('hero','r',.13,1.15+.31*ease(age,.08,.79),-2.61);

      }
      const lead=who==='hero'?'hero':who==='埃尔西'?'elsie':who==='斯拉特'?'slater':who==='me'?'player':null;
      for(const [id,a] of Object.entries(actors))if(a.ch.object.visible){
        const partner=actors[id==='player'?(lead&&lead!=='player'?lead:collect?'slater':memory?'elsie':'hero'):'player'];
        if(!partner?.ch.object.visible)continue;
        target.copy(partner.ch.object.position);target.y+=partner.height*.92;
        if(id==='hero'&&cue==='n8')target.y-=.40*ease(age,.07,.63);
        face.apply(a.ch,{role:'player',dt,listener:target,opening:id===lead?(audio.voiceHandle?.opening?.()??0):0});
      }
      set.pose('entry',age,null);
      const ratio=world.renderer.domElement.width/Math.max(1,world.renderer.domElement.height);
      if(camera.aspect!==ratio){camera.aspect=ratio;camera.fov=ratio<1?48:39;camera.updateProjectionMatrix();}
      const [eye,to,width]=shots[view];aim.fromArray(to);from.fromArray(eye).sub(aim);
      // Use the live pair's eye midpoint at narrow aspect; a wide desktop
      // establishing shot would put the listener beyond the portrait frame.
      if(ratio<1&&['repair','threshold','alf','scale','pull','wide','after'].includes(view)){
        const a=actors[collect?'slater':'hero'],b=actors[collect?'dan':'player'];
        if(a?.ch.object.visible&&b?.ch.object.visible){
          a.ch.object.getWorldPosition(left);b.ch.object.getWorldPosition(right);
          aim.x=(left.x+right.x)*.5;aim.z=(left.z+right.z)*.5;aim.y=collect?.95:.97;
        }
      }
      const fit=(ratio<1?Math.min(width,2.24):width)/(2*Math.tan(T.MathUtils.degToRad(camera.fov/2))*ratio);
      if(from.length()<fit)from.setLength(fit);
      camera.position.copy(from).add(aim);camera.lookAt(aim);camera.updateMatrixWorld();out.copy(aim);
      lens.render(out,dt,true);
    },
    dispose(){closed=true;face.clear();for(const a of Object.values(actors))a.ch.appearance?.dispose();releaseObject(root);set.dispose();light.dispose();lens.dispose();}
  };
}
