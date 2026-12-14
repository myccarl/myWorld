// 手部特写：每个镜头在 Blender 里做成一整段动画（tools/blender/author_hands.py），游戏只按时间播。
//   - 一个 glb 里一段动画：人物骨头的轨道给人物，其余轨道给道具（纸、笔、硬币……）；
//   - 坐标按人物自己的局部（人站在原点，脸朝 -Z，桌面在前方 0.51 米、高 1.086 米），挂到人身上；
//   - 纸面上的字照旧在游戏里印（story_papers.js），只换贴图；
//   - 只给做动画用的那套骨架播（玩家默认的 rb_suit_player 等）；对不上，或者还没加载完，就退回原来的特写。
import * as T from 'three';
import {GLTFLoader} from 'three/addons/loaders/GLTFLoader.js';
import {MeshoptDecoder} from 'three/addons/libs/meshopt_decoder.module.js';
import {printedPaper} from './story_papers.js';
import {paint} from './story_objects.js';
import {getConfig,fill} from '../config.js';

const loader=new GLTFLoader().setMeshoptDecoder(MeshoptDecoder);
const BASE='assets/anim/hands/';

function news(c,page){
  c.fillStyle='#ddd5c0';c.fillRect(0,0,512,320);
  c.fillStyle='#6a604f14';for(let i=0;i<1800;i++)c.fillRect(i*167%512,(i*743+i*i)%319,2,2);
  c.fillStyle='#2b2a27';c.textAlign='center';c.font='bold 30px Georgia';
  c.fillText(page==='1'?'THE  POST':'THE POST   •   '+page,256,44);
  c.fillRect(20,58,472,2);
  // 三栏小字：用灰线代替（这么近也看不清字，只要像报纸）
  for(let col=0;col<3;col++)for(let y=78;y<300;y+=11){
    if((y+col*7)%97<11)continue;
    c.fillStyle='#4b4840'+(y%3?'aa':'dd');
    c.fillRect(26+col*158,y,140-((y*13+col*31)%40),4);
  }
}
function label(c,s){
  c.fillStyle=s.bg;c.fillRect(0,0,512,320);c.strokeStyle=c.fillStyle=s.fg;c.lineWidth=10;
  c.strokeRect(22,22,468,276);c.textAlign='center';c.textBaseline='middle';
  c.font=s.font||'bold 120px Georgia';c.fillText(s.label,256,166,430);
}
function envelope(c,name){
  c.fillStyle='#e8dcc0';c.fillRect(0,0,512,320);
  c.fillStyle='#6a604f12';for(let i=0;i<1500;i++)c.fillRect(i*167%512,(i*743+i*i)%319,2,2);
  c.fillStyle='#2a2f3a';c.textAlign='center';c.textBaseline='middle';
  c.font='italic 64px Georgia';c.fillText(name,256,170,430);
}
function texture(spec){
  const cfg=getConfig();
  if(spec.print)return printedPaper(spec.print,spec.print==='letter'?cfg.heroName:cfg.callName);
  if(spec.news)return paint(c=>news(c,spec.news));
  if(spec.label)return paint(c=>label(c,spec));
  if(spec.envelope)return paint(c=>envelope(c,fill('{'+spec.envelope+'}')));
  return null;
}

class Take{
  constructor(key,info,gltf){
    Object.assign(this,info);this.key=key;this.name=info.kind;
    const scene=gltf.scene,rig=scene.getObjectByName(info.rig);
    const bones=new Set();rig?.traverse(o=>bones.add(o.name));
    rig?.removeFromParent();
    const clip=gltf.animations[0];
    const own=t=>bones.has(t.name.slice(0,t.name.lastIndexOf('.')));
    this.clip=new T.AnimationClip(info.clip.toLowerCase(),clip.duration,clip.tracks.filter(own));
    this.root=scene;scene.name='Take / '+key;
    scene.name='Take / '+key;
    scene.traverse(o=>{if(o.isMesh){o.castShadow=true;o.receiveShadow=true;}});
    this.mixer=new T.AnimationMixer(scene);
    this.action=this.mixer.clipAction(new T.AnimationClip(info.kind+'_props',clip.duration,clip.tracks.filter(t=>!own(t))));
    this.action.play();
    this.length=clip.duration;
  }
  // 每次上场重印纸面（名字可能改过）
  dress(){
    for(const [name,spec] of Object.entries(this.papers||{})){
      const m=this.root.getObjectByName(name);if(!m?.isMesh)continue;
      const map=texture(spec);if(!map)continue;
      m.material?.map?.dispose?.();
      if(!m.userData.own){m.material=m.material.clone();m.userData.own=true;}
      map.flipY=false;  // glTF 的 UV 是上下翻过来的
      m.material.map=map;m.material.color.set(0xffffff);m.material.metalness=spec.label?.6:0;
      m.material.roughness=spec.label?.4:.9;m.material.needsUpdate=true;
    }
  }
  seek(t){
    this.action.time=Math.min(t,this.length-1e-4);
    this.mixer.update(0);
  }
  pose(ch,t){
    ch.addClip(this.clip);
    ch.pose([[this.clip.name,Math.min(t,this.length-1e-4),1]]);
    ch.update(0);
  }
}

export const handTakes={
  info:null,takes:new Map(),loading:new Map(),scene:null,
  manifest(){
    return this.info??=fetch(BASE+'takes.json').then(r=>r.ok?r.json():{}).catch(()=>({}));
  },
  // 场景一开始就把这一场用得到的镜头都加载上（第一句特写之前就要好）
  // 清单的键是「场/动作」：同名的动作在别的章是另一回事，不能借用
  prepare(scene){
    if(!scene||this.scene===scene.id)return;
    this.scene=scene.id;
    this.manifest().then(m=>{for(const [key,info] of Object.entries(m))if(info.scene===scene.id)this.load(key,info);});
  },
  load(key,info){
    if(this.loading.has(key))return this.loading.get(key);
    const p=new Promise((ok,no)=>loader.load(BASE+info.file,ok,undefined,no))
      .then(g=>{const t=new Take(key,info,g);this.takes.set(key,t);return t;})
      .catch(e=>{console.warn('hand take',key,e);});
    this.loading.set(key,p);return p;
  },
  // 已经加载好、而且那个人的骨架正是做动画用的那套，才返回
  // 可选 nodes：只在这一场的这些节点里用
  get(kind,chOf,node){
    const t=this.takes.get(this.scene+'/'+kind);if(!t)return null;
    if(t.nodes&&!t.nodes.includes(node))return null;
    const ch=chOf(t.actor);
    if(!ch?.addClip||!ch.object.getObjectByName(t.rig))return null;
    return t;
  }
};
