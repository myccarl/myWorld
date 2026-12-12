import * as T from 'three';
import {makeWeighRoomSet} from './weigh_room_set.js';
import {lightWeighRoom} from './weigh_lighting.js';
import {makeWeighLens} from './weigh_lens.js';
import {costume,releaseObject} from './weigh_room_cast.js';
import {loadGltfCharacter,Humanoid} from './character.js';
import {ContactPose} from './leisure_pose.js';
import {MailPerformance} from './mail_performance.js';
import {getConfig} from '../config.js';
import {playerVariants} from '../../story/cast.js';
import {audio} from '../audio/audio.js';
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
  wages:[[1.15,1.86,-.07],[1.34,.20,-1.29],1.05],
  after:[[-1.15,1.44,1.34],[.43,1.07,-1.05],2.05],wide
};

export function createPrologue(world){
  const scene=new T.Scene(),camera=new T.PerspectiveCamera(43,1,.045,40);
  const set=makeWeighRoomSet(world);scene.add(set.root);
  const light=lightWeighRoom(scene,world),lens=makeWeighLens(world,scene,camera);
  const root=new T.Group();scene.add(root);
  const actors={},face=new MailPerformance(),player=playerVariants[getConfig()?.player]||playerVariants.m;
  const book=paySlip();
  const coinMaterial=new T.MeshStandardMaterial({color:0xb09a69,roughness:.48,metalness:.62});
  const coin=new T.Mesh(new T.CylinderGeometry(.021,.021,.005,14),coinMaterial);
  const coins=[coin,coin.clone(),coin.clone(),coin.clone()];
  root.add(book,...coins);
  const bell=new T.Group(),metal=new T.MeshStandardMaterial({color:0x6c5637,metalness:.59,roughness:.44});
  const iron=new T.MeshStandardMaterial({color:0x384342,roughness:.86});
  const box=new T.Mesh(new T.BoxGeometry(.35,.21,.22),iron);
  const dome=new T.Mesh(new T.SphereGeometry(.097,16,10,0,Math.PI*2,0,Math.PI*.5),metal);
  dome.position.set(.04,.12,.025);bell.add(box,dome);bell.position.set(.27,1.012,-2.64);root.add(bell);
  const definitions={...parts,player:[player.model.split('/').at(-1).replace('.glb',''),player.height]};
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
    enter(name){const id=name.replace(/^arrival\//,'');if(id!==cue){cue=id;idx=0;age=0;}},
    line(speaker,text,index){who=speaker;idx=Math.max(0,index??0);age=0;},
    render(dt){
      age+=dt;face.restore();
      for(const a of Object.values(actors)){a.ik.reset();a.ch.object.visible=false;}
      book.visible=false;for(const c of coins)c.visible=false;
      let view='repair';
      const collect=cue==='collect'||cue==='struck'||cue==='paid';
      const memory=cue==='n3_curious'&&idx===1||cue==='n4_receipt';
      if(memory){
        place('player',-.88,-2.04,-.47,'idle',dt);
        place('elsie',-.09,-2.13,.54,who==='埃尔西'?'talk':'idle',dt);
        place('victor',-.62,-3.28,Math.PI,'idle',dt);
        reach('player','r',-.56,.93,-2.49);
        if(cue==='n4_receipt')reach('elsie','l',-.52,.95,-2.46);
        view='signature';
      }else if(collect){
        const push=cue==='struck'?ease(age,0,.70):0;
        const released=cue!=='collect'&&idx>=2;
        if(!released){
          place('dan',1.30,-1.03,-.40,'crouch',dt,.12);
          bendOver('dan',1.16);
          reach('dan','l',1.18,.19,-1.59);reach('dan','r',1.47,.23,-1.47);
        }else if(idx===2)place('dan',1.24+ease(age,0,1.6)*1.43,-1.31-ease(age,0,1.6)*1.24,-.87,'jog',dt);
        if(cue!=='struck'||idx<3){
          place('slater',1.79+push*.33,-1.04-push*.32,1.08,'idle',dt,.12);
          if(cue==='collect'){
            bendOver('slater',.28);
            const shoulder=actors.dan?.ik.bones.spine_03;
            if(shoulder){shoulder.getWorldPosition(tip);reach('slater','r',tip.x+.035,tip.y+.035,tip.z+.02);}
          }
        }
        place('player',.50+push*.28,-.54,-.95,'idle',dt);
        place('hero',-.42,-1.22,-1.45,cue==='struck'&&idx>=4?'crouch':'idle',dt);
        if(cue==='struck'&&idx===0)reach('player','r',1.31,1.27,-.89);
        if(cue==='paid'){
          for(const [i,c] of coins.entries()){c.visible=true;c.position.set(1.05+i*.043,.127,-1.08-(i%2)*.04);}
          if(idx===0){
            place('player',.72,-.71,-.65,'crouch',dt);
            bendOver('player',.78);
            reach('player','r',1.11,.18,-1.04);
          }
        }
        view=cue==='collect'?(idx===3?'wide':'scale'):cue==='struck'?'pull':idx===0?'wages':'wide';
        if(cue!=='collect'&&idx>=3)view='after';
      }else{
        const fixing=cue==='n1'||cue==='n3_help'||cue==='n9';
        place('hero',.29,-2.11,fixing?-.03:2.14,fixing?'crouch':'idle',dt);
        place('player',-.97,-1.30,-.96,'idle',dt);
        if(fixing)reach('hero','r',.22,1.08,-2.48);
        if(cue==='n4'||cue==='n3_help'&&idx>0){
          reach('hero','l',.04,1.14,-1.91);
          const hand=actors.hero?.ik.bones.index_02_l;
          book.visible=true;book.rotation.set(-.56,.21,-.12);
          if(hand)hand.getWorldPosition(book.position);else book.position.set(.04,1.14,-1.91);
          book.position.x-=.097;
        }
        view=cue==='n1'?'threshold':who==='hero'?'alf':'repair';
      }
      const lead=who==='hero'?'hero':who==='埃尔西'?'elsie':who==='斯拉特'?'slater':who==='me'?'player':null;
      for(const [id,a] of Object.entries(actors))if(a.ch.object.visible){
        const partner=actors[id==='player'?(lead&&lead!=='player'?lead:collect?'slater':memory?'elsie':'hero'):'player'];
        if(!partner?.ch.object.visible)continue;
        target.copy(partner.ch.object.position);target.y+=partner.height*.92;
        face.apply(a.ch,{role:'player',dt,listener:target,opening:id===lead?(audio.voiceHandle?.opening?.()??0):0});
      }
      set.pose('entry',age,null);
      const ratio=world.renderer.domElement.width/Math.max(1,world.renderer.domElement.height);
      if(camera.aspect!==ratio){camera.aspect=ratio;camera.fov=ratio<1?48:39;camera.updateProjectionMatrix();}
      const [eye,to,width]=shots[view];aim.fromArray(to);from.fromArray(eye).sub(aim);
      // Use the live pair's eye midpoint at narrow aspect; a wide desktop
      // establishing shot would put the listener beyond the portrait frame.
      if(ratio<1&&view!=='signature'&&view!=='wages'){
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
