import * as T from 'three';
import {GLTFLoader} from 'three/addons/loaders/GLTFLoader.js';
import {MeshoptDecoder} from 'three/addons/libs/meshopt_decoder.module.js';
import {portraitFabric,portraitHair,portraitSkin,tailorPortraitCloth} from './character_materials.js';
import {prepareResident} from './prepare_view.js';

export function characterDetailId(url){
  return /(?:^|\/)characters\/(rb_(?:dockhand_player|female_14|gardener|granny|hero_10|kid|male_02|postman))\.glb(?:[?#]|$)/.exec(url)?.[1];
}

function nameOfSlot(name){
  if(/ body$/i.test(name))return 'body';
  if(/ head$/i.test(name))return 'head';
  if(/ opacity$/i.test(name))return 'hair';
  if(name==='Grey Lock headwear')return 'hat';
}

function omitOverlappingTails(ch){
  ch.object.traverse(o=>{
    if(o.material?.name!=='Grey Lock tailoring')return;
    const g=o.geometry,index=g.index,p=g.attributes.position;
    if(!index)return;
    // The lapels, buttons and each added coat tail are separate connected
    // islands in this garment. Keep the original complete body underneath.
    const parent=Array.from({length:p.count},(_,i)=>i);
    const find=i=>{while(parent[i]!==i){parent[i]=parent[parent[i]];i=parent[i];}return i;};
    for(let i=0;i<index.count;i+=3){
      const a=find(index.getX(i));parent[find(index.getX(i+1))]=a;parent[find(index.getX(i+2))]=a;
    }
    const tails=new Set();for(let i=0;i<p.count;i++)if(p.getY(i)<.80)tails.add(find(i));
    const kept=[];
    for(let i=0;i<index.count;i+=3){
      if(!tails.has(find(index.getX(i))))kept.push(index.getX(i),index.getX(i+1),index.getX(i+2));
    }
    if(kept.length!==index.count)g.setIndex(kept);
  });
}

function releasePackage(bundle){
  for(const mesh of bundle.values())mesh.geometry.dispose();
}

// Share an in-flight decode and its immutable result among simultaneous
// instances. The last owner releases the GPU buffers, including on cancelled
// entries; another visit can reload them from the browser's HTTP cache.
const packages=new Map();
function acquire(url){
  let entry=packages.get(url);
  if(!entry){
    const loader=new GLTFLoader().setMeshoptDecoder(MeshoptDecoder);
    const promise=loader.loadAsync(url).then(({scene})=>{
      const bundle=new Map();
      scene.traverse(o=>{
        if(!o.isMesh)return;
        for(const attr of ['portraitEye','portraitHand']){
          const source='_'+attr.toLowerCase(),a=o.geometry.getAttribute(source);
          if(a){o.geometry.setAttribute(attr,a);o.geometry.deleteAttribute(source);}
        }
        bundle.set(o.name,o);o.material.dispose();
      });
      return {bundle,meta:scene.userData};
    });
    entry={promise,users:0};packages.set(url,entry);
    promise.catch(()=>{if(packages.get(url)===entry)packages.delete(url);});
  }
  entry.users++;
  return {ready:entry.promise,release(){
    if(--entry.users)return;
    if(packages.get(url)===entry)packages.delete(url);
    entry.promise.then(({bundle})=>releasePackage(bundle),()=>{});
  }};
}

export function characterAppearance(ch,id,url,{world,role,stage,initialDistance,viewCamera}){
  // Two appended coat-tail islands overlap the complete jacket/trousers on
  // these rigs. Keep all lapels, buttons, belts, hats and original skin.
  if(id==='rb_hero_10'||id==='rb_female_14'&&role!=='elsie')omitOverlappingTails(ch);
  const slots=new Map(),origin=new T.Vector3();
  let packageRef,ready,disposed=false,level=0,wanted=0,warmed=false,strands;
  let switched=null;
  const camera=viewCamera??(stage?null:world?.camera);
  // Two separate distances keep a turn at the boundary from swapping LOD
  // every frame. Fetch and warm a full approach before the near switch.
  const low=world?.qualityName==='low',near=low?2.6:4.0,middle=low?5.4:7.6,prepare=middle+9;
  ch.object.traverse(o=>{
    if(!o.isSkinnedMesh)return;
    const slot=nameOfSlot(o.material.name),prev=slots.get(slot);
    // Stage-added tails may reuse the source body's material name.
    if(slot&&(!prev||prev.geometry.attributes.position.count<o.geometry.attributes.position.count))slots.set(slot,o);
    if(role==='elsie'&&o.material.name==='Grey Lock tailoring')o.visible=false;
  });
  const body=slots.get('body');

  function switchTo(next){
    if(!switched||level===next||(next&&!warmed))return;
    for(const part of switched){
      part.mesh.geometry=next===2?part.high:next===1?part.middle:part.base;
      part.mesh.material=next?part.highMat:part.baseMat;
    }
    level=next;
    if(strands)strands.visible=level===2&&!slots.get('hat')?.visible;
  }
  function build({bundle,meta}){
    const bones=body?.skeleton.bones;
    if(meta.actor!==id||!bones||meta.bones?.length!==bones.length||
      bones.some((b,i)=>b.name!==meta.bones[i])||
      [...slots].some(([name,o])=>meta.counts?.[name]!==o.geometry.attributes.position.count||!bundle.has(name))){
      throw new Error('精细网格与当前骨架或基础网格不匹配');
    }
    const parts=[],warm=new T.Group();
    for(const [name,o] of slots){
      const g=bundle.get(name).geometry,proxy=o.clone(false);
      proxy.visible=true;proxy.geometry=g;
      if(name==='head')portraitSkin(proxy);
      else if(name==='hair')portraitHair(proxy);
      else if(name==='body'&&role==='elsie')portraitFabric(proxy);
      else{
        proxy.material=o.material.clone();
        proxy.material.onBeforeCompile=o.material.onBeforeCompile;
        proxy.material.customProgramCacheKey=o.material.customProgramCacheKey;
      }
      warm.add(proxy);
      parts.push({mesh:o,base:o.geometry,baseMat:o.material,high:g,highMat:proxy.material,
        middle:name==='body'?(bundle.get('bodyMiddle')?.geometry??g):g});
    }
    tailorPortraitCloth(warm);
    const source=slots.get('hair'),locks=bundle.get('strands');
    if(source&&locks){
      strands=new T.SkinnedMesh(locks.geometry,new T.MeshStandardMaterial({vertexColors:true,side:T.DoubleSide,roughness:.72}));
      strands.name='Loose hairs';strands.position.copy(source.position);strands.quaternion.copy(source.quaternion);strands.scale.copy(source.scale);
      source.parent.add(strands);strands.bind(source.skeleton,source.bindMatrix);strands.visible=false;
      strands.frustumCulled=source.frustumCulled;
      if(source.boundingSphere)strands.boundingSphere=source.boundingSphere.clone();
      if(world?.presented && !stage && !slots.get('hat')?.visible){
        const proxy=strands.clone(false);
        proxy.visible=true;proxy.frustumCulled=false;warm.add(proxy);
      }
    }
    return {warm,parts};
  }
  function request(){
    if(ready||disposed||!body)return ready;
    packageRef=acquire(url.replace(/((?:^|\/)characters\/)([^/?#]+\.glb)/,'$1detail/$2'));
    ready=packageRef.ready.then(async data=>{
      if(disposed)return;
      const {warm,parts}=build(data);
      switched=parts;
      if(world?.presented&&!stage){
        try{await prepareResident(world,warm);}
        catch(e){console.warn('[角色] 近景材质将在显示时准备',e);}
      }
      warmed=true;if(!disposed)switchTo(wanted);
    }).catch(e=>{
      console.warn('[角色] 使用基础精度',id,e);
      packageRef?.release();packageRef=null;
    });
    return ready;
  }
  function distance(d){
    if(!camera||d<near+(wanted===2?.75:0))wanted=2;
    else if(stage||d<middle+(wanted?1.8:0))wanted=1;
    else wanted=0;
    if((stage||!camera||d<prepare)&&!ready)request();
    if(switched)switchTo(wanted);
    if(strands)strands.visible=level===2&&!slots.get('hat')?.visible;
  }
  distance(initialDistance??0);
  return {
    get ready(){return ready;},
    async entryMeshes(d){
      distance(d);
      if(world?.presented)return null;
      // The camera can be a turn away when this actor is already within a
      // few seconds' walk. Finish this small resident set behind the curtain.
      if(d<middle+16)request();
      await ready;
      if(disposed||!switched)return null;
      const group=new T.Group();group.userData.rehearseActor=true;
      for(const {mesh,base,baseMat,high,middle,highMat} of switched){
        mesh.updateWorldMatrix(true,false);
        for(const geometry of new Set([base,high,middle])){
          const proxy=mesh.clone(false);proxy.geometry=geometry;proxy.material=geometry===base?baseMat:highMat;
          proxy.matrixAutoUpdate=false;proxy.matrixWorldAutoUpdate=false;
          proxy.matrixWorld.copy(mesh.matrixWorld);proxy.frustumCulled=false;proxy.visible=true;
          group.add(proxy);
        }
      }
      // At the shop Martha has her cap off. Her loose hairs first become
      // visible on the close cut, independently of the solid hair mesh LOD.
      if(strands&&!slots.get('hat')?.visible){
        strands.updateWorldMatrix(true,false);
        const proxy=strands.clone(false);
        proxy.visible=true;proxy.frustumCulled=false;
        proxy.matrixAutoUpdate=false;proxy.matrixWorldAutoUpdate=false;
        proxy.matrixWorld.copy(strands.matrixWorld);
        group.add(proxy);
      }
      return group;
    },
    update(){
      // Actual parent transforms also cover the bike, balloon and stage.
      if(!disposed&&camera&&ch.object.parent){
        ch.object.getWorldPosition(origin);distance(origin.distanceTo(camera.position));
      }else if(strands)strands.visible=level===2&&!slots.get('hat')?.visible;
    },
    dispose(){
      if(disposed)return;
      disposed=true;switchTo(0);
      if(switched)for(const part of switched)part.highMat.dispose();
      if(strands){strands.removeFromParent();strands.material.dispose();}
      packageRef?.release();packageRef=null;
    }
  };
}
