// 第 9 章门口斟茶（样片）：整段表演在 Blender 里做好（tools/blender/author_tea.py），游戏只按时间播。
//   - 埃尔西、玩家各一段烘焙好的骨骼动画，手和茶具的接触已经对好，这里不再用 IK 掰手；
//   - 茶具、折凳、茶水带自己的动画，坐标就是门口那一场的世界坐标；
//   - 喝的那一下取自 CMU 动捕 79_38（头、颈、上身），其余是手动关键帧。
import {getConfig} from '../config.js';
import * as T from 'three';
import {GLTFLoader} from 'three/addons/loaders/GLTFLoader.js';
import {MeshoptDecoder} from 'three/addons/libs/meshopt_decoder.module.js';

const loader=new GLTFLoader().setMeshoptDecoder(MeshoptDecoder);
const load=url=>new Promise((ok,no)=>loader.load(url,ok,undefined,no));

// 动画按这个位置、这两套骨架做的（shop_scenes.arrange 的门口；埃尔西 rb_suit_elsie，玩家默认的 rb_suit_player）。
// 人被挪开，或者玩家选了另一个模型，手就对不上道具：这时不播，退回原来的特写。
const SEATS={elsie:[11.39,4.16],player:[10.31,4.04]};
const RIGS={elsie:'Business_Female_01_rig',player:'Business_Male_03_rig'};

export class TeaTake{
  constructor(world){this.world=world;this.root=null;this.ready=null;this.length=0;}
  load(){
    const female=getConfig()?.player==='f';
    this.rig=female?'Business_Female_03_rig':RIGS.player;
    const pair=female?['props/tea_s09_female','anim/tea_female']:['props/tea_s09','anim/tea_player'];
    return this.ready??=Promise.all([pair[0],'anim/tea_elsie',pair[1]].map(n=>load(`assets/${n}.glb`)))
      .then(([props,elsie,player])=>{
        this.root=props.scene;this.root.name='tea_s09';
        this.root.traverse(o=>{if(o.isMesh){o.castShadow=o.name!=='tea_stream';o.receiveShadow=true;}});
        this.mixer=new T.AnimationMixer(this.root);
        // 每件道具一段动画（茶壶、杯、碟、茶水），一起按同一个时间走
        this.props=props.animations.map(c=>{const a=this.mixer.clipAction(c);a.play();return a;});
        const named=(clip,name)=>{clip.name=name;return clip;};
        this.clips={elsie:named(elsie.animations[0],'tea_pour'),player:named(player.animations[0],'tea_sip')};
        this.length=Math.max(...Object.values(this.clips).map(c=>c.duration));
        this.seek(0);
        return this;
      });
  }
  show(on){
    if(!this.root)return;
    if(on&&!this.root.parent)this.world.scene.add(this.root);
    if(!on)this.root.removeFromParent();
  }
  seek(t){
    for(const a of this.props)a.time=Math.min(t,a.getClip().duration-1e-4);
    this.mixer.update(0);
  }
  matches(elsie,player){
    return [['elsie',elsie],['player',player]].every(([id,ch])=>ch?.addClip&&ch.object.getObjectByName(id==='player'?this.rig:RIGS.elsie));
  }
  fits(id,ch){
    const [x,z]=SEATS[id],p=ch.object.getWorldPosition(new T.Vector3());
    return Math.hypot(p.x-x,p.z-z)<.03;
  }
  // t：从斟茶那句开始算的秒数。到头以后停在最后一帧（玩家托着杯碟）。
  apply(t,elsie,player){
    this.seek(t);
    for(const [id,ch] of [['elsie',elsie],['player',player]]){
      const clip=this.clips[id];
      if(!ch?.addClip||!this.fits(id,ch))continue;
      ch.addClip(clip);
      ch.pose([[clip.name,Math.min(t,clip.duration),1]]);
      ch.update(0);
    }
  }
}
