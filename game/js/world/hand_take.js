// 手部特写：每个镜头在 Blender 里做成一整段动画（tools/blender/author_hands.py），游戏只按时间播。
//   - 一个 glb 里一段动画：人物骨头的轨道给人物，其余轨道给道具（纸、笔、硬币……）；
//   - 坐标按人物自己的局部（人站在原点，脸朝 -Z，桌面在前方 0.51 米、高 1.086 米），挂到人身上；
//   - 纸面上的字照旧在游戏里印（story_papers.js），只换贴图；
//   - 只给做动画用的那套骨架播（玩家默认的 rb_suit_player 等）；对不上，或者还没加载完，就退回原来的特写。
import * as T from 'three';
import {GLTFLoader} from 'three/addons/loaders/GLTFLoader.js';
import {MeshoptDecoder} from 'three/addons/libs/meshopt_decoder.module.js';
import {sceneFinishes} from './scene_finishes.js';
import {fitCoat} from './coat_fit.js';
import {printedPaper} from './story_papers.js';
import {workbenchPrint} from './workbench_print.js';
import {paint} from './story_objects.js';
import {getFlag} from '../state.js';
import {keepBakedPose} from './pose_smoothing.js';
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
  if(spec.workbench)return paint(c=>workbenchPrint(c,spec,cfg));
  if(spec.print)return printedPaper(spec.print,spec.print==='letter'?cfg.heroName:cfg.callName,spec.number);
  if(spec.news)return paint(c=>news(c,spec.news));
  if(spec.nameKey)return paint(c=>label(c,{...spec,label:cfg[spec.nameKey]}));
  if(spec.wages)return paint(c=>{
    c.fillStyle='#bd9256';c.fillRect(0,0,512,320);
    c.fillStyle='#4b331e20';
    for(let i=0;i<6200;i++)c.fillRect(67*i%511,(i*151+i*i)%317,3,2);
    c.fillStyle=c.strokeStyle='#4f3725';c.lineWidth=4;c.strokeRect(12,12,488,296);
    c.font='bold 54px Georgia';c.fillText('PAY   PACKET',49,85);
    c.fillRect(32,108,448,3);c.font='34px Georgia';c.fillText('Grey Lock Wharf',50,166);
    c.font='40px monospace';c.fillText('No. '+spec.wages+'   |   £ ____',36,249,432);
  });
  if(spec.label)return paint(c=>label(c,spec));
  if(spec.envelope)return paint(c=>envelope(c,fill('{'+spec.envelope+'}')));
  return null;
}

// The hand files contain moving geometry, not a second copy of the
// town atlas. Use metre-scale UVs on unwrapped Blender solids only.
function surfaces(root,world){
  const scans=sceneFinishes(world);
  if(!scans.oak)return;
  const maps=new Map();
  root.traverse(o=>{
    if(!o.isMesh||o.isSkinnedMesh)return;
    const m=o.material,n=m.name;
    const type=/walnut|wood|oak|post|mahogany/i.test(n)?'oak':
      /canvas|linen|felt|wool|manila|cord|flax|leather/i.test(n)?'cloth':
      /iron|enamel|bitumen|bakelite|bronzed/i.test(n)?'iron':
      /mortar|plaster|bottle green|office green/i.test(n)?'paint':null;
    const scan=scans[type];
    if(!scan||m.map&&!m.userData.scan)return;
    const g=o.geometry;
    if(!g.attributes.uv){
      const p=g.attributes.position,uv=new T.BufferAttribute(new Float32Array(p.count*2),2);
      const f=type==='cloth'?2.9:1.04;
      for(let i=0;i<p.count;i++)uv.setXY(i,(p.getX(i)+.56*p.getY(i))*f+.232,(p.getZ(i)+.87*p.getY(i))*f+.473);
      g.setAttribute('uv',uv);
    }
    if(m.map)return;
    for(const slot of ['map','normalMap','roughnessMap']){
      const src=scan[slot];if(!src)continue;
      if(!maps.has(src))maps.set(src,src.clone());
      const map=maps.get(src);
      map.channel=0;map.wrapS=map.wrapT=T.RepeatWrapping;
      m[slot]=map;
    }
    m.normalScale.setScalar(type==='iron'?.11:.32);
    // Keep the baked hue of the enamel, wool and brass. Only use the
    // albedo variation of the scan, with a gentler contrast on cloth.
    m.onBeforeCompile=shader=>{
      shader.fragmentShader=shader.fragmentShader.replace('#include <map_fragment>',`
        float grain=dot(texture2D(map,vMapUv).rgb,vec3(.299,.587,.114));
        diffuseColor.rgb*=clamp(.69+grain*1.52,.69,1.27);`);
    };
    m.userData.scan=true;m.needsUpdate=true;
  });
}

class Take{
  constructor(key,info,gltf){
    Object.assign(this,info);this.key=key;this.name=info.kind;
    const scene=gltf.scene,rig=scene.getObjectByName(info.rig);
    const bones=new Set();rig?.traverse(o=>bones.add(o.name));
    rig?.removeFromParent();
    const clip=gltf.animations[0];
    const own=t=>bones.has(t.name.slice(0,t.name.lastIndexOf('.')));
    const tracks=clip.tracks.filter(own);
    if(info.keepPose){
      // 压缩时静止轨道只保留节点上的初值。人物混合器每帧都会重写全身，
      // 从导出的骨架还原单帧常量，防止缺失的位移、缩放继承上一段的值。
      const names=new Set(tracks.map(track=>track.name));
      rig?.traverse(bone=>{
        if(bone===rig)return;
        for(const field of ['position','quaternion','scale']){
          const name=bone.name+'.'+field;
          if(names.has(name))continue;
          const Track=field==='quaternion'?T.QuaternionKeyframeTrack:T.VectorKeyframeTrack;
          tracks.push(new Track(name,[0],bone[field].toArray()));
        }
      });
    }
    // 身体网格由游戏提供，独立骨架文件不带网格上的呼吸形态键。
    for(const [name,keys] of Object.entries(info.morphs||{})){
      tracks.push(new T.NumberKeyframeTrack(name+'.morphTargetInfluences',keys.map(k=>k[0]),keys.map(k=>k[1])));
    }
    this.clip=new T.AnimationClip(info.clip.toLowerCase(),clip.duration,tracks);
    this.root=scene;scene.name='Take / '+key;
    scene.traverse(o=>{if(o.isMesh){o.castShadow=true;o.receiveShadow=true;}});
    this.mixer=new T.AnimationMixer(scene);
    this.action=this.mixer.clipAction(new T.AnimationClip(info.kind+'_props',clip.duration,clip.tracks.filter(t=>!own(t))));
    this.action.play();
    this.length=clip.duration;
  }
  // 每次上场重印纸面（名字可能改过）
  dress(world){
    if(world&&!this.dressed){surfaces(this.root,world);this.dressed=true;}
    // 彩蛋随当前配置替换。只切换盒内物件，盒盖、卡片和手保持同一条时间线。
    if(this.gift){
      const {match,food,parcel}=this.gift;
      const show=getConfig().smallThingDone.includes(match);
      this.root.getObjectByName(food).visible=show;
      this.root.getObjectByName(parcel).visible=!show;
    }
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
    if(this.keepPose){
      // 转头层也会转动胸骨。保持录好的姿势，否则切镜时整条手臂会偏离键帽。
      ch.lookYaw=0;
      keepBakedPose(ch);
    }
    ch.update(0);
    if(this.coatLoad){
      this.coat??=fitCoat(ch,this.coatLoad);
      this.coat.pose(t);
    }
  }
  releaseCoat(){this.coat?.leave();this.coat=null;}
}

export const handTakes={
  info:null,takes:new Map(),loading:new Map(),scene:null,
  manifest(){
    return this.info??=fetch(BASE+'takes.json').then(r=>r.ok?r.json():{}).catch(()=>({}));
  },
  // 场景一开始就把这一场用得到的镜头都加载上（第一句特写之前就要好）
  // 清单的键是「场/动作」：同名的动作在别的章是另一回事，不能借用
  prepare(scene,cast){
    if(!scene)return;
    const female=getConfig()?.player==='f';
    if(this.scene===scene.id&&this.female===female)return;
    this.female=female;
    this.scene=scene.id;
    this.manifest().then(m=>{
      if(this.scene!==scene.id||this.female!==female)return;
      for(const [key,info] of Object.entries(m))if(info.scene===scene.id){
        // 插镜里的来客不一定有漫游站位，预先取到骨架，切镜后仍按原日程隐藏。
        const guest=info.guest&&cast?.actors.get(info.actor);
        if(guest?.modelState==='waiting')cast.loadModel(guest);
        this.load(key,female&&info.female?{...info,...info.female}:info);
      }
    });
  },
  load(key,info){
    const cached=this.loading.get(key);
    if(cached?.file===info.file)return cached.promise;
    this.takes.delete(key);
    const p=new Promise((ok,no)=>loader.load(BASE+info.file,ok,undefined,no))
      .then(g=>{const t=new Take(key,info,g);if(this.loading.get(key)?.promise===p)this.takes.set(key,t);return t;})
      .catch(e=>{console.warn('hand take',key,e);});
    this.loading.set(key,{file:info.file,promise:p});return p;
  },
  // 舞台与日常场景共用分支选择。index 是过滤条件台词前的原始序号。
  select(kind,node,index){
    const find=id=>this.takes.get(this.scene+'/'+id);
    const base=find(kind);
    // 同名动作按剧情选段。替代段还在加载时，也不能临时播错手。
    const variant=base?.variants?.find(v=>(!v.node||v.node===node)&&(v.index==null||v.index===index)&&
      (!v.flag||getFlag(v.flag)));
    const take=variant?find(variant.kind):base;
    return take&&(!take.nodes||take.nodes.includes(node))?take:null;
  },
  // 已经加载好、而且那个人的骨架正是做动画用的那套，才返回
  get(kind,{player,cast,world}){
    const {key:node,index}=world.storyDirector;
    const find=id=>this.takes.get(this.scene+'/'+id);
    const take=this.select(kind,node,index);
    const fits=t=>{
      if(!t||t.nodes&&!t.nodes.includes(node))return false;
      const a=cast.actors.get(t.actor),ch=t.actor==='player'?player.ch:(a?.entry||(a?.def.defer||t.guest)&&a?.modelState==='ready')&&a.ch;
      return !!ch?.addClip&&!!ch.object.getObjectByName(t.rig);
    };
    // 门口斟茶的合账本只是一段前奏。缺少搭档时要回退到完整的旧斟茶动作。
    if(!fits(take)||take.prelude)return null;
    // 一句内切换出手人，或两人同框。开拍前确认两套骨架都能接上。
    const next=take.nextTake&&find(take.nextTake);
    if(take.nextTake&&(!fits(next)||next.actor!=='player'))return null;
    const partner=take.partnerTake&&find(take.partnerTake);
    if(take.partnerTake&&(!fits(partner)||partner.actor!=='player'))return null;
    return {take,next,partner};
  }
};
