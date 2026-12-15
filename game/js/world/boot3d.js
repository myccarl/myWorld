import {finishHands,resetHands} from './story_hands.js';
import {scenes} from '../../story/index.js';
import {expressionFor} from './face_cues.js';
import {StreetDirector} from './street_director.js';
import {StreetFaces} from './street_faces.js';
import {focusEyes} from './film.js';
import {setTeaTable,clearTeaTable} from './story_closeup.js';
import {setupNarration} from './narration.js';
import {addWorksSmoke} from './works_smoke.js';
import {StaticInstanceView} from './static_instance_view.js';
import {batchArchitectureShadows} from './architecture_shadows.js';
import {batchRigidView} from './rigid_view.js';
import {GroundContacts} from './ground_contacts.js';
import {CharacterBounce} from './character_bounce.js';
import {ViewIndices} from './view_indices.js';
import {makeQuayApron,finishQuaySurfaces} from './quay_approach.js';
import {prepareMobileView,prepareResident} from './prepare_view.js';
import {loadTerrainArchive,matchingTerrainMasks} from './terrain_masks.js';
import {HarbourBeacon} from './harbour_beacon.js';
import {HarbourNight,harbourWorkLight} from './harbour_night.js';
// 3D 模式启动：建世界、读地图、放玩家，把剧情引擎的 hub 节点和场景事件接到 3D 世界上。
// 任何一步失败都会抛出错误，由 main.js 退回文字模式。

import * as THREE from 'three';
import { World, detectQuality } from './world.js';
import { Lighting } from './timeofday.js';
import { loadWorld, describeAnchors, applyLightmaps } from './loader.js';
import { Ground } from './ground.js';
import { Player } from './player.js';
import { FollowCamera } from './camera.js';
import { Input } from './input.js';
import { StoryWorld } from './interact.js';
import { Cast } from './npc.js';
import castDefs, { playerDef, playerVariants } from '../../story/cast.js';
import { getConfig } from '../config.js';
import { getFlag } from '../state.js';
import { loadGltfCharacter } from './character.js';
import { Weather } from './weather.js';
import { Storm3D } from './storm3d.js';
import { TownLights } from './lights.js';
import { Night3D } from './night3d.js';
import { StoryMail } from './story_mail.js';
import {ShopScenes} from './shop_scenes.js';
import { Bside3D } from './bside3d.js';
import { Props } from './props.js';
import { Ocean } from './ocean.js';
import { Grass, makeTopMask } from './grass.js';
import { Trees } from './trees.js';
import { addRocks } from './rocks.js';
import { audio } from '../audio/audio.js';
import { FreeRoam } from './free_roam.js';
import { stylizeMap, stylizeVegetation } from './stylize.js';
import { dressHouses } from './house_dress.js';
import { cinema } from './cinema.js';

const $ = (s) => document.querySelector(s);

export async function boot3d({ ui, engine, mapName, onProgress }) {
  document.body.classList.add('mode-3d');
  const world = new World($('#world3d'), detectQuality());
  const touch=navigator.maxTouchPoints>0;
  const variant=playerVariants[(getConfig()||{}).player];
  const loadActor=def=>loadGltfCharacter(`assets/${def.model}`,{height:def.height,faceFix:def.faceFix??Math.PI,castShadow:world.castsShadow('player'),fightWear:true,world});
  const playerRequest=playerDef.model?(variant&&variant!==playerDef?loadActor(variant).catch(()=>loadActor(playerDef)):loadActor(playerDef))
    .catch(e=>{console.warn('[角色] 玩家模型未就绪，使用占位角色',e);return null;}):Promise.resolve(null);
  const lighting = new Lighting(world,{deferEnvironment:true});
  world.onGraphicsRestore=()=>{
    if(!lighting.deferEnvironment)world.env?.update(lighting.cur,true);
    world.storyStage?.restoreGraphics();
    world.onGraphicsInterruption?.();
  };
  const postReady=world.setupPost().catch(e=>console.warn('[3D] 后期处理没能启用，继续用普通画面',e));

  const maskRequest=mapName==='town'?loadTerrainArchive():null;
  const res = await loadWorld(`assets/${mapName}.glb`, {
    onProgress,
    lambert: !world.realism, // 写实模式保留物理材质
    castShadow: world.castsShadow('building'),
    architectureShadows: world.realism && world.qualityName === 'medium',
    receiveShadow: world.q.shadows !== 'none',
    dress: world.stylized || world.foundry ? dressHouses : null
  });
  await postReady;
  lighting.district=res.district;
  world.scene.add(res.root);
  // The town is stationary. Leave authored moving subtrees and their
  // ancestor traversal live; rigid leaves keep their initial world matrices.
  if(mapName==='town'){
    res.root.updateWorldMatrix(true,true);
    function freezeRigid(node){
      if(node.isBone||node.isSkinnedMesh||/^(dyn_|npc_|hs_|water_)/.test(node.name))return true;
      let moving=false;
      for(const child of node.children)if(freezeRigid(child))moving=true;
      node.matrixAutoUpdate=false;node.matrixWorldAutoUpdate=moving;
      return moving;
    }
    freezeRigid(res.root);
    if(world.qualityName==='medium')batchArchitectureShadows(world.renderer,world.scene,res.walkables);
  }
  const instanceView=new StaticInstanceView(world.q.far);
  const viewIndices=new ViewIndices(world.scene);
  if(res.trim)instanceView.add(res.trim.mesh,res.trim.ranges);
  if (world.qualityName === 'medium') {
    const cap = Math.min(4, world.renderer.capabilities.getMaxAnisotropy());
    res.root.traverse(o => {
      for (const mat of [].concat(o.material || [])) {
        if (mat.map && mat.map.anisotropy < cap) { mat.map.anisotropy = cap; mat.map.needsUpdate = true; }
      }
    });
  }
  // 海（R4）：最大的那块 water_ 换成会动的海浪；颜色仍然跟着时段（lighting.setWaters）
  const seaMesh = res.anchors.waters.slice().sort((a, b) => {
    const s = (m) => { m.geometry.computeBoundingBox(); const v = m.geometry.boundingBox.getSize(new THREE.Vector3()); return v.x * v.z; };
    return s(b) - s(a);
  })[0];
  const masks=seaMesh?matchingTerrainMasks(await maskRequest,res.walkables,seaMesh.getWorldPosition(new THREE.Vector3()).y):null;
  let ocean = null;
  if (seaMesh) {
    try { ocean = new Ocean({ world, sea: seaMesh, walkables: res.walkables, tideProfile: res.tideProfile,bakedShore:masks?.shore, canal:!!res.district,viewIndices }); } catch (e) { console.warn('[海] 没能启用动态海面，用原来的平面', e); seaMesh.visible = true; }
  }
  lighting.setWaters(ocean ? [ocean.near, ...res.anchors.waters.filter((m) => m !== seaMesh)] : res.anchors.waters);
  // 礁石（R4）：沿海岸线的浅水里
  const rocksReady = addRocks({ world, map: { anchors: res.anchors }, ocean, instanceView }).catch((e) => console.warn('[礁石] 加载失败', e));
  console.log(`[3D] 地图 ${mapName}.glb：网格 ${res.stats.meshesBefore} → ${res.stats.meshesAfter}\n` + describeAnchors(res.anchors));

  const map = { name: mapName, district:res.district, anchors: res.anchors, zones: res.anchors.zones, colliders: res.anchors.colliders };
  const player = new Player(world.scene, { castShadow: world.castsShadow('player') });
  const walkables=[...res.walkables,...res.districtMeshes];
  const crossing=res.quaySurface?makeQuayApron(res.quaySurface,res.lightmapped.get('street')??[]):null;
  if(crossing){
    world.scene.add(crossing.apron);walkables.push(crossing.apron);
  }
  player.ground = new Ground(walkables, { staticMap: true });
  // The key stays with the sun. Put a soft, local edge on the far
  // shoulder relative to the listener. Keep the shader light count fixed.
  const edge=world.film.enabled?new THREE.PointLight(0xfde5c5,0,3.8,2):null;
  if(edge)world.scene.add(edge);
  const contacts=world.q.shadows==='none'?new GroundContacts(world.scene,player.ground):null;
  const worksSmoke=addWorksSmoke(world,res.districtMeshes,player.ground);
  const cast = new Cast({
    world,
    scene: world.scene,
    ground: player.ground,
    anchors: res.anchors,
    defs: castDefs,
    mobile: navigator.maxTouchPoints > 0,
    prepareResident:root=>prepareResident(world,root),
    check: engine.check,
    castShadow: world.castsShadow('player')
  });
  const follow = new FollowCamera(world.camera, player.object);
  follow.setReal(world.realism);
  follow.setOccluders(res.walkables, player.ground);

  const input = new Input({
    surface: $('#hud3d'),
    stickBase: $('#stickBase3d'),
    stickKnob: $('#stickKnob3d'),
    interactBtn: $('#interactBtn3d')
  });

  const focusPoint=new THREE.Vector3(),screenPoint=new THREE.Vector3();
  const sw = new StoryWorld({
    world, player, follow, input, map, lighting, ui, cast,
    els: { surface: $('#hud3d'), bar: $('#roamBar'), caption: $('#roamCaption'), interactBtn: $('#interactBtn3d'), sitLine: $('#sitLine') }
  });
  world.onGraphicsInterruption=()=>{input.reset();input.keys.clear();};

  const weather = new Weather(world, lighting);
  const storm = new Storm3D({ world, player, follow, input, map, cast, ui, sw });
  engine.setSystemOverride('storm', (node, ctx, fallback) => storm.run(node, ctx, fallback));
  const lights = new TownLights({ scene: world.scene, anchors: res.anchors, root: res.root,
    batchPanes:mapName==='town'&&world.foundry });
  let leisure = null, harbourNight = null, harbourBeacon = null;
  world.canRefineView=()=>world.presented&&!lighting.transitioning&&
    !leisure?.spar.duel&&!leisure?.boarding&&!leisure?.action&&!leisure?.ride;
  // Keep the town's light count stable across dusk, dawn and story/roam
  // switches. Turning on the harbour lamp changes only its intensity.
  const workLight=mapName==='town'?harbourWorkLight(world.scene):null;
  sw.startFreeRoam = () => {
    world.film.setChapter(null);
    if (!leisure) {
      if(mapName==='town'){
        harbourNight=new HarbourNight(world.scene,player.ground,workLight);
        harbourBeacon=new HarbourBeacon(world,ocean,player.ground);
      }
      leisure = new FreeRoam({ world, sw, player, follow, input, map, lighting, cast, ocean, lights, grass, audio, ui });
      rocksReady.then(result => {
        const obstacles = [];
        const matrix = new THREE.Matrix4();
        for (const mesh of result?.meshes || []) {
          mesh.geometry.computeBoundingBox();
          const box = mesh.geometry.boundingBox;
          for (let i = 0; i < mesh.count; i++) {
            mesh.getMatrixAt(i, matrix);
            const b = box.clone().applyMatrix4(matrix), centre = b.getCenter(new THREE.Vector3());
            if (b.max.y > leisure.sea - .12) obstacles.push({ x: centre.x, z: centre.z, radius: Math.max(b.max.x-centre.x, b.max.z-centre.z) });
          }
        }
        leisure.rockObstacles = obstacles;
      });
    }
    leisure.start();
  };
  sw.stopFreeRoam = () => leisure?.stop();
  Object.defineProperty(sw, 'leisure', { get: () => leisure });
  // 烘焙光照（美术样片）：有就挂上，没有就跳过
  const stylizeNow = () => { if (world.stylized) stylizeMap(res.root); };
  const mobileBakes=mapName==='town' && navigator.maxTouchPoints>0 && world.qualityName!=='high';
  let bakesReady=Promise.resolve();
  if(res.lightmapped?.size){
    const attach=lm=>{
      lights.setLightmaps(lm);
      lighting.onGI=k=>{for(const group of Object.values(lm))group.setDay?.(k);};
    };
    bakesReady=applyLightmaps(res.lightmapped,{
      mobile:mobileBakes,
      rigid:new Set(res.walkables),
      prepare:mobileBakes&&world.stylized?stylizeNow:null,
      groupReady:mobileBakes?(group,lm)=>{attach(lm);group.setDay?.(lighting.cur.gi);}:null
    }).then(lm=>{
      attach(lm);lighting.onGI(lighting.cur.gi);
      if(!mobileBakes)stylizeNow();
    });
  } else stylizeNow();
  if(crossing)bakesReady=bakesReady.then(()=>{
    finishQuaySurfaces(res.root,res.quaySurface);
    if(crossing.streetMesh)crossing.apron.material=crossing.streetMesh.material;
  });
  if(touch&&mapName==='town'&&world.qualityName!=='high'){
    bakesReady=bakesReady.then(()=>batchRigidView(world.scene,res.walkables,viewIndices));
  }
  if (world.stylized) rocksReady.then(() => stylizeVegetation(world.scene));
  // 玩家的真模型（有的话）
  // 按朋友分男女版（配置里的 player: 'm' | 'f'），男版加载不到就退回默认那个
  const playerReady=playerRequest.then(ch=>{
    if(ch)player.setCharacter(ch);
    else player.ch.object.visible=true;
  });
  if(playerDef.model)player.ch.object.visible=false;
  const night = new Night3D({ player, follow, cast, lights, input });
  const storyMail=new StoryMail({world,player,cast,follow,audio});
  const shopScenes=new ShopScenes({world,player,cast,follow,audio});
  const props = new Props({ root: res.root, scene: world.scene });
  // 草地（R4）
  let grass = null;
  let isGrass = null;
  try { isGrass = makeTopMask(world, res.walkables,masks?.grass); } catch (e) { console.warn('[草] 俯视草地图没能生成', e); }
  try { grass = new Grass({ world, walkables: res.walkables, props, isGrass }); } catch (e) { console.warn('[草] 没能启用', e); }
  // 树和灌木（R4，EZ-Tree）
  let trees = null;
  try { trees = new Trees({ world, map, walkables: res.walkables, props, isGrass }); trees.ready.then(() => { if (world.stylized) stylizeVegetation(world.scene); }).catch((e) => console.warn('[树] 加载失败', e)); } catch (e) { console.warn('[树] 没能启用', e); }
  lights.onWindows = (state) => props.setStreetLamps(state === 'some' || state === 'all');
  engine.setSystemOverride('silence', (node, ctx, fallback) => {
    ctx.onSpeech=line=>{
      faceLine(line,node,storyScene);
      night.speech(node,line);
    };
    return night.run(node,ctx,fallback);
  });

  // 预设镜头：cam_ 锚点的位置；看向哪里由调用方决定（一般是窗户的中心 = 小镇）
  const windowsCenter = (() => {
    const c = new THREE.Vector3();
    let n = 0;
    for (const w of res.anchors.windows.values()) { c.add(w.getWorldPosition(new THREE.Vector3())); n++; }
    return n ? c.divideScalar(n) : null;
  })();
  const camShot = (name) => {
    const o = res.anchors.cams.get(name);
    if (!o) { console.warn(`[3D] 地图里没有预设镜头 ${name}`); return; }
    const pos = o.getWorldPosition(new THREE.Vector3());
    const fwd = new THREE.Vector3(0, 0, -1).applyQuaternion(o.getWorldQuaternion(new THREE.Quaternion()));
    const look = windowsCenter ? windowsCenter.clone() : pos.clone().addScaledVector(fwd, 40).setY(0);
    // 离小镇太远时（会被夜雾和视距吞掉），沿着同一个方向飞近到约 60 米、高 26 米处
    const back = pos.clone().sub(look).setY(0);
    if (back.length() > 70) {
      back.normalize();
      pos.copy(look).addScaledVector(back, 60).setY(look.y + 26);
    }
    lighting.fogScale = 3; // 这个镜头里，夜雾淡一些，窗户才看得清
    follow.setShot(pos, look, { pushTo: pos.clone().addScaledVector(look.clone().sub(pos).normalize(), 8), duration: 16 });
    follow.camera.position.copy(pos);follow.shotLook.copy(look);
  };

  let roomRequest,roomGeneration=0,roomCue=null;
  function leaveWeighRoom(){
    if(!roomCue)return;
    roomGeneration++;roomCue=null;
    const old=roomRequest;roomRequest=null;world.storyStage=null;
    old?.then(room=>room.dispose()).catch(()=>{});
    document.body.classList.remove('weigh-room');
    world.sunShadowDirty=true;world.renderer.shadowMap.needsUpdate=true;
  }
  function showWeighRoom(cue){
    roomCue=cue;
    if(world.storyStage){world.storyStage.enter(cue);return;}
    const generation=roomGeneration;
    const factory=cue.startsWith('arrival/')
      ?()=>import('./arrival_room.js').then(m=>m.createPrologue(world))
      :()=>import('./weigh_room.js').then(m=>m.createWeighRoom(world));
    roomRequest??=factory().then(async room=>{await room.ready;return room;});
    return roomRequest.then(room=>{
      if(generation!==roomGeneration||!roomCue)return;
      const firstFrame=world.storyStage!==room;
      world.storyStage=room;room.enter(roomCue);document.body.classList.add('weigh-room');
      // A save can resume directly on the timed decision. Pay the first GPU
      // upload before handing its countdown to the player.
      if(firstFrame&&!world.contextUnavailable)room.render(0);
    }).catch(error=>{
      if(generation===roomGeneration)leaveWeighRoom();
      console.warn('[秤房] 场景未能载入',error);
    });
  }
  let storyScene,advanceGeneration=0,openingQueued=false;
  // One idle request at a time. Never start a new cast in the background
  // after going back to the menu or changing the chapter.
  function anticipateOpening(scene){
    const token=++advanceGeneration,index=scenes.indexOf(scene);
    const next=index>=0&&scenes[index+1];
    if(!next||navigator.connection?.saveData)return;
    const queue=director.roster(next,next.start);
    if(next.id==='s05_warning'){
      for(const id of ['peake','fisherman','slater','victor','elsie'])queue.add(id);
    }
    const later=fn=>window.requestIdleCallback?requestIdleCallback(fn,{timeout:1600}):setTimeout(fn,180);
    const jobs=[...queue].map(id=>cast.actors.get(id)).filter(a=>a?.def.model&&a.modelState==='waiting');
    const step=()=>{
      if(token!==advanceGeneration||!jobs.length)return;
      if(document.hidden||cast.loading){setTimeout(step,350);return;}
      cast.loadModel(jobs.shift()).then(()=>later(step));
    };
    later(()=>{
      if(token!==advanceGeneration)return;
      if(next.id==='s05_warning')import('./weigh_room.js').catch(()=>{});
      step();
    });
  }
  ui.onReset(()=>{advanceGeneration++;openingQueued=false;clearTeaTable(world);});
  engine.addListener('node',(_,scene)=>{
    if(!openingQueued){openingQueued=true;anticipateOpening(scene);}
  });
  const director=world.storyDirector=new StreetDirector({world,player,cast,follow,shopScenes,storyMail,camShot,night});
  const faces=new StreetFaces(world,player,cast,audio,storyMail,shopScenes);
  function faceLine(line,node,scene){
    world.film.who=line[0];
    world.film.emotion=expressionFor(scene,node,line);
  }
  engine.addListener('line',(line,node,scene)=>{
    faceLine(line,node,scene);
    if(node.system==='silence'&&line[0]==='hero')night.speech(node,line);
    // 剧情在演（不是能自己走动的 hub）时一律上黑边，像过场动画；回到 hub / 标题就收起
    world.film.cinematic=!node.hub&&!node.system;
    cinema.bars(world.film.cinematic);
    const who=line[0];
    world.film.speaker=who==='me'?player:null;
    if(who!=='me'&&who!=='narr'){
      for(const actor of cast.actors.values())if(actor.def.speaker===who&&actor.ch.object.visible){
        world.film.speaker=actor;
        break;
      }
    }
    storyMail.line(line,node);
    shopScenes.line(line,node);
    director.line(line,node);
    if(world.storyStage&&line[2]?.beat)world.storyStage.enter(line[2].beat);
    world.storyStage?.line(line[0],line[1],node.say?.indexOf(line));
  });
  const workshop = setupNarration({ world, player, cast, follow, ui, engine, storyMail, shopScenes, props });
  director.narration=workshop;
  ui.onReset(leaveWeighRoom);
  ui.onReset(()=>{director.leave();director.closeSet();faces.clear();world.film.who=null;world.film.cinematic=false;world.film.speaker=null;cinema.clear();});
  ui.onReset(()=>night.leave());
  ui.onReset(()=>storyMail.leave());
  ui.onReset(()=>shopScenes.leave());
  engine.setNodeListener((node,scene) => {
    storyScene=scene;world.film.who=null;
    if(node.hub||node.system){world.film.cinematic=false;cinema.bars(false);}
    workshop.leave();director.leave();
    night.enterNode(node,scene);
    const stage=shopScenes.enter(node,scene);
    storyMail.enter(node,scene);
    if(scene.id==='s01_dawn')return showWeighRoom('arrival/'+Object.keys(scene.nodes).find(k=>scene.nodes[k]===node));
    const guests=director.enter(node,scene);
    const fx = node.fx3d;
    if(fx?.weigh)return showWeighRoom(fx.weigh);
    leaveWeighRoom();
    const ready=stage||guests?Promise.all([stage,guests]):undefined;
    if (!fx) return ready;
    if (fx.camera === 'release') { follow.clearShot(); lighting.fogScale = 1; }
    else if (fx.camera) camShot(fx.camera);
    if (fx.windows === 'cascade') lights.cascade();
    else if (fx.windows) lights.setWindows(fx.windows);
    if (fx.lamp != null) lights.setLamp(fx.lamp);
    if (fx.lid) props.setLid(fx.lid === 'open');
    // { leave: { who: 'hero', to: '锚点' } }：这个人走到那儿就离开画面（S0 撞见他之后，他走去做下一件事）
    if (fx.leave) {
      const to = cast.anchorPos(fx.leave.to);
      if (to) cast.walkTo(fx.leave.who, to.p, 'idle', { hide: true });
    }
    return ready;
  });

  // 标题画面：从海上看工作台小屋。夜里只有它的窗和台灯亮着；通关后天亮了，灯灭了
  // 从海上看工作台小屋的镜头（标题画面、片尾共用）。看向小屋左上方一点：小屋落在画面右下，不压在文字后面
  const hutShot = () => {
    const hut = lights.hutWindow && lights.hutWindow.mesh.getWorldPosition(new THREE.Vector3());
    if (hut) follow.setShot(hut.clone().add(new THREE.Vector3(-9, 5, 24)), hut.clone().add(new THREE.Vector3(-7, 2.8, 0)), { pushTo: hut.clone().add(new THREE.Vector3(-7, 4.2, 19)), duration: 40 });
  };
  sw.setTitle = (dawn) => {
    world.film.setChapter(null);
    lights.setWindows(dawn ? 'off' : 'hut');
    lights.setLamp(!dawn, false);
    hutShot();
  };

  // B 面回放、片尾
  const bside3d = new Bside3D({ world, player, follow, cast, lighting, lights, map: { anchors: res.anchors } });
  engine.setSystemOverride('bside', (node, ctx, fallback) => bside3d.run(node, ctx, fallback));
  engine.setSystemOverride('letter', (node, ctx, fallback) => bside3d.credits(node, ctx, fallback, hutShot));

  // 屋顶：名字是 dyn_…roof… 的物体。玩家走进它下面时藏起来，镜头拉近（室内）
  const roofs = [];
  res.root.traverse((o) => {
    if (/^dyn_.*roof/i.test(o.name || '')) roofs.push({ obj: o, box: new THREE.Box3().setFromObject(o) });
  });
  const bounce=world.foundry&&res.district?new CharacterBounce(player.ground,roofs,res.district):null;

  // 先放到默认出生点，标题画面背后就是这个世界
  const first = res.anchors.spawns.get('spawn_dawn') || [...res.anchors.spawns.values()][0];
  if (first) sw.placeAt(first);

  const colliders=[];
  let lastEyeState, lastPlayerModel;
  world.onUpdate(()=>{
    const injured=!!getFlag('lost_left_eye');
    if(injured!==lastEyeState||lastPlayerModel!==player.ch){
      player.ch.setLeftEyeCovered?.(injured);lastEyeState=injured;lastPlayerModel=player.ch;
    }
  });

  world.onUpdate((dt,time) => {
    input.update();
    const look = input.takeLook();
    if (look.dx || look.dy) follow.addLook(look.dx, look.dy);
    if(leisure?.active){leisure.net.pose.reset();leisure.mail.pose.reset();leisure.mail.performance.restore();leisure.kite.resetPoses();leisure.beacon.pose.reset();}
    resetHands(player.ch);
    for(const a of cast.actors.values())resetHands(a.ch);
    faces.restore();director.restore();
    workshop.restore();
    if(storyMail.actor)storyMail.restore();
    if(shopScenes.active)shopScenes.restore();
    cast.update(dt, player.position, world.camera, !!follow.shot);
    const move = sw.autoMove || input.move; // 辅助模式自动走
    colliders.length=map.colliders.length;
    for(let i=0;i<map.colliders.length;i++)colliders[i]=map.colliders[i];
    cast.colliders(colliders);
    if (!leisure?.update(dt, colliders, look)) {
      player.update(dt, move, sw.autoMove ? false : input.runAmount, follow.yaw, colliders);
    }
    if(storyMail.actor)storyMail.frame(dt);
    if(shopScenes.active)shopScenes.frame(dt);
    workshop.frame(dt);
    director.frame(dt);
    workshop.late();
    faces.frame(dt,workshop.attention);
    if(!world.storyStage&&!director.sequence?.active&&(world.film.cinematic||director.currentNode||workshop.cue)&&!leisure?.active){
      const finish=ch=>{if(ch.object.visible&&!shopScenes.owns(ch)&&!workshop.owns(ch))finishHands(ch,workshop.attention,director.speech(ch,dt));};
      finish(player.ch);
      for(const a of cast.actors.values())finish(a.ch);
    }
    // 屋顶：玩家在屋里、镜头却在屋顶上方或屋外时才藏起来；镜头也在屋里时保留（看得到天花板）
    let inside = false,roomOnCamera=false;
    const cam = world.camera.position;
    for (const r of roofs) {
      const p = player.position;
      const under = (q) => q.x > r.box.min.x && q.x < r.box.max.x && q.z > r.box.min.z && q.z < r.box.max.z && q.y < r.box.min.y;
      const inRoof = under(p);
      // 预设镜头（标题、片尾、深夜、B 面）是专门构好图的：屋顶一直保留
      r.obj.visible = follow.shot ? true : !inRoof || under(cam);
      inside = inside || inRoof;
      roomOnCamera ||= inRoof&&under(cam);
    }
    follow.indoor = inside;
    // 夜谈入场时人物位置尚在交接，先关掉窗外朝镜头的光晕。
    lights.fromInside = inside||sw.scene?.id==='s08_night';
    follow.streetRide=leisure?.active && leisure.ride==='bike' ? lighting.streetAir : 0;
    follow.update(dt);
    if(world.presented)instanceView.update(world.camera);
    lighting.update(dt, player.position,roomOnCamera);
    // Small letterforms on pale stock wash out under full daytime bloom.
    if(world.foundry&&world.qualityName==='high'&&world.bloom){
      world.bloom.strength=workshop.attention ? .075 : .55;
    }
    if(edge){
      const f=world.film;
      edge.intensity=f.active&&f.cinematic?(inside?2.45:1.75):0;
      if(edge.intensity){
        const subject=f.speaker===player?player.position:f.speaker?.ch?.object.position||player.position;
        edge.color.setHex(inside?0xffdcaf:0xffe6c6);
        edge.position.copy(subject).sub(world.camera.position).setY(0).normalize()
          .applyAxisAngle(THREE.Object3D.DEFAULT_UP,.85).multiplyScalar(1.28).add(subject);
        edge.position.y+=2.29;
      }
    }
    if(bounce){
      bounce.remaining=2;
      bounce.update(player.ch,player.position,1.76,lighting.cur,dt);
      if(leisure?.active){
        const partner=leisure.spar.partner;
        bounce.update(partner,partner.object.position,1.76,lighting.cur,dt);
      }
      for(const a of cast.actors.values())if(a.ch.object.visible)
        bounce.update(a.ch,a.ch.object.position,a.def.height||1.7,lighting.cur,dt);
    }
    weather.update(dt);
    worksSmoke?.(dt,lighting.cur.sunI);
      night.update();
      lights.update(dt,world.foundry&&inside?lighting.cur.sunI*lighting.cur.gi:0,inside);
    const roamMood=leisure?.active?lighting.name:null;
    harbourNight?.update(dt,roamMood,player.position,inside);
    harbourBeacon?.update(dt,roamMood,world.camera);
    props.setTime(lighting.name);
    setWet(lighting.name === 'storm');
    if (ocean) { ocean.setTime(lighting.name); ocean.update(dt, world.camera); }
    if (grass) grass.update(dt, world.camera);
    const enclosed=!!director.hall?.visible;
    if(enclosed){
      if(weather.rain)weather.rain.visible=false;
      for(const batch of grass?.batches||[])batch.mesh.visible=false;
    }else if(director.wasEnclosed){
      for(const batch of grass?.batches||[])batch.mesh.visible=batch.mesh.count>0;
    }
    director.wasEnclosed=enclosed;
    if (trees) trees.update(dt, world.camera);
    props.update(dt,time);
    sound(dt, inside);
    lookTargets();
    contacts?.update(player,leisure,world.film.cinematic?cast:null);
    // 景深（写实 + 画质高）：对话和预设镜头时，对焦在看的那个点上，背景虚掉；自由走动时不虚化
    if (world.bokeh || world.grade?.uniforms.storyFocus) {
      const speaker=world.film.cinematic&&world.film.speaker;
      const shot=follow.shot&&follow.shotLook;
      world.focusDist=null;
      if(shot||speaker){
        const cam=world.camera;
        cam.updateMatrixWorld();
        if(speaker&&focusEyes(speaker.ch?.object,focusPoint)){
          screenPoint.copy(focusPoint).project(cam);
          if(Math.abs(screenPoint.x)<.96&&Math.abs(screenPoint.y)<.94&&Math.abs(screenPoint.z)<1){
            world.focusDist=-focusPoint.applyMatrix4(cam.matrixWorldInverse).z;
          }
        }
        if(!world.focusDist&&shot)world.focusDist=Math.max(cam.near,-focusPoint.copy(shot).applyMatrix4(cam.matrixWorldInverse).z);
      }
    }
  });

  // ---------- 雨天地面（参考 GTA 5）：风暴时房子、路面、码头变湿——更暗一点、更亮滑，能反出天光 ----------
  let wetOn = false;
  const wetMats = new Map();
  function setWet(on) {
    if (on === wetOn) return;
    wetOn = on;
    if (on && !wetMats.size) {
      world.scene.traverse((o) => {
        if (!o.isMesh || o.isSkinnedMesh || o.name === 'ocean' || /^(water_|rocks_)/.test(o.name)) return;
        for (const m of [].concat(o.material)) {
          if (!m || !m.isMeshStandardMaterial || wetMats.has(m) || /water|sea|ocean|leaf|grass|glass|screen|lamp|emis/i.test(m.name || '')) continue;
          wetMats.set(m, { r: m.roughness, c: m.color.clone(), e: m.envMapIntensity });
        }
      });
    }
    for (const [m, base] of wetMats) {
      if (on) {
        m.roughness = Math.max(0.3, base.r * 0.55);
        m.color.copy(base.c).multiplyScalar(0.86);
        m.envMapIntensity = (base.e ?? 1) * 1.3;
      } else {
        m.roughness = base.r; m.color.copy(base.c); m.envMapIntensity = base.e;
      }
    }
  }

  // ---------- 看向（R3）：玩家的头转向身边能互动的东西或最近的人；镇上的人在你走过时看你一眼 ----------
  const lookTmp = new THREE.Vector3();  // 玩家要看的点
  const eyeTmp = new THREE.Vector3();   // 玩家的头（给镇上的人看）
  function lookTargets() {
    const p = player.position;
    let target = null;
    const near = sw.roam && sw.roam.near;
    if (near && near.pos) target = lookTmp.copy(near.pos).setY(Math.max(near.pos.y, p.y + 1.2));
    let best = 4.5;
    for (const a of cast.actors.values()) {
      const o = a.ch.object;
      if (!o.visible || !a.entry) continue;
      const d = o.position.distanceTo(p);
      // 镇上的人（不是猫）：你在 3.5 米内时转头看你
      // 正在做自己事情的人（坐着、打字、蹲着修东西、趴着睡）不回头——深夜那场"他没有回头"靠的就是这个
      const busy = ['sit', 'type', 'slump', 'crouch', 'carry', 'carrywalk', 'reach'].includes(a.ch.cur);
      if (a.ch.lookAt && a.def.kind !== 'cat') a.ch.lookAt(d < 3.5 && !busy ? eyeTmp.copy(p).setY(p.y + 1.55) : null);
      if (!near && d < best && a.def.kind !== 'cat') { best = d; target = new THREE.Vector3().copy(o.position).setY(o.position.y + (a.def.height || 1.7) * 0.9); }
    }
    if (player.ch.lookAt) player.ch.lookAt(target && !player.frozen ? target : null);
  }

  // ---------- 声音（D11）----------
  const chime = res.root.getObjectByName('dyn_windchime');
  const chimePos = chime ? chime.getWorldPosition(new THREE.Vector3()) : null;
  const lastStep = player.position.clone();
  let walked = 0, lastHalfStep = null, wasAirborne = false;
  let flashWas = 0;
  let thunderIn = -1;
  function sound(dt, inside) {
    audio.setIndoor3d(inside);
    // The retargeted walk/jog/run clips contact the ground at phase 0 and .5.
    // The material came from the collision probe that accepted the actual step.
    const p = player.position;
    const moved = Math.hypot(p.x - lastStep.x, p.z - lastStep.z);
    const onFoot=!leisure?.ride && !player.frozen && player.ch.object.visible && moved<1;
    const half=player.ch.mode==='loco' ? Math.floor(player.ch.phase*2) : null;
    if(onFoot && player.grounded && wasAirborne){
      audio.step(player.supportMaterial, 1, true);
      walked=0;
    } else if(onFoot && player.grounded && moved>.001){
      const speed=moved/Math.max(.001,dt);
      walked+=moved;
      const stride=.62+.17*speed;
      if(half!==null ? lastHalfStep!==null && half!==lastHalfStep : walked>=stride){
        audio.step(player.supportMaterial,Math.min(1,speed/6));
        walked=half!==null ? 0 : walked%stride;
      }
    } else walked=0;
    lastHalfStep=onFoot && player.grounded ? half : null;
    wasAirborne=onFoot && !player.grounded;
    lastStep.copy(p);
    // 雷声：闪电之后 0.8–2 秒
    if (weather.flash > flashWas + 0.3) thunderIn = 0.8 + Math.random() * 1.2;
    flashWas = weather.flash;
    if (thunderIn > 0) { thunderIn -= dt; if (thunderIn <= 0) audio.thunder(); }
    // 风铃：离杂货店越近越响，风越大越响
    if (chimePos) {
      const d = p.distanceTo(chimePos);
      audio.setChime(Math.max(0, 1 - d / 14) * (0.4 + props.wind));
    }
  }

  ui.setChooser((choices,hotspots,info)=>{
    if(info?.hub)director.leave();
    return sw.choose(choices,hotspots,info);
  });
  ui.onReset(() => sw.cancel());
  engine.setSceneListener((scene, opts) => {
    clearTeaTable(world);
    director.leave();world.film.setChapter(scene.id);
    follow.clearShot();
    lighting.fogScale = 1;
    sw.enterScene(scene, opts);
    lights.applyScene(scene, opts.mood);
    // 回沙发的跟随机位会穿过后墙。天亮时即使修铃人已经离开，灯仍在桌上。
    if(scene.id==='s09_daybreak'&&(!opts.nodeId||opts.nodeId===scene.start))
      night.frame(true,'lamp',cast.anchorPos('npc_hero_desk'));
    if(scene.id==='s08_night'){
      const key=opts.nodeId||scene.start;
      night.enterNode(scene.nodes[key],scene);
      if(key==='n1'&&getFlag('lost_left_eye')){
        world.teaOpening=scene.nodes[key];
        const token=advanceGeneration;
        const cut=()=>token===advanceGeneration&&!world.contextUnavailable;
        // Allow the practical lights to settle, then rehearse behind the
        // chapter title. A fast reset must not affect a subsequent scene.
        setTimeout(()=>{
          if(!cut())return;
          const table=setTeaTable(world,player);
          const roots=[player.ch.object,table.root];
          // The reverse sees both baked and unbaked sections of the same
          // planks. The station view may still be culling one of the chunks.
          const backdrop=world.scene.getObjectsByProperty('name','merged_wood_plank_weathered');
          prepareMobileView(world,roots,[],{cameras:night.sipCameras(),effects:[],prop:table.root,backdrop,
            cut:()=>cut()&&world.teaTable===table})
            .catch(error=>console.warn('[夜谈] 预热失败',error));
        },450);
      }
    }
    const kind=director.production(scene,opts.nodeId||scene.start);
    if(!kind)director.closeSet();
    else director.loadSet(kind).then(stage=>{
      // 片头黑幕淡出前先摆好听证室。正常第一句仍从头开始，读档不预演别的节点。
      if(stage&&kind==='hearing'&&scene.id==='s07_station'&&(!opts.nodeId||opts.nodeId===scene.start)&&
         director.set?.stage===stage&&!director.sequence&&!director.currentNode){
        stage.line(scene.start,1,scene.nodes[scene.start].say[1]);
        director.sequence=stage;
      }
    }).catch(()=>{});
    const opening=scene.nodes[opts.nodeId||scene.start]?.fx3d?.weigh;
    if(opening)showWeighRoom(opening);
    // The opening repair has no text. Let the title cover the first real
    // lighting pass, without starting a resumed dialogue or its clock early.
    else if(scene.id==='s01_dawn'&&!opts.nodeId)showWeighRoom('arrival/'+scene.start);
    else if(!kind)director.prepare(scene,opts.nodeId||scene.start);
  });
  engine.setMoodListener((mood) => sw.setMood(mood));

  // ?debug：左下角显示帧率和画质（在手机上测性能用）
  if (new URLSearchParams(location.search).has('debug')) {
    const el = document.createElement('div');
    el.style.cssText = 'position:fixed;left:8px;bottom:8px;z-index:20;padding:3px 8px;border-radius:6px;background:rgba(0,0,0,.6);color:#9f9;font:12px/1.4 monospace;pointer-events:none';
    document.body.append(el);
    el.id='frameReadout';
    const samples=[];
    let acc=0,last=0,resume=-1,previousPhase='',wasFighting=false,openingUntil=0,impactUntil=0;
    const peaks=new Map();
    const labelPeaks=()=>Array.from(peaks,([name,ms])=>name+' '+Math.round(ms)).join(' / ');
    el.style.whiteSpace='pre-line';
    world.onUpdate(()=>{
      const now=performance.now(),fight=leisure?.spar;
      if(!world.presented||resume!==world.resumeCount){
        resume=world.resumeCount;samples.length=0;acc=0;last=now;previousPhase='';return;
      }
      const ms=now-last;last=now;
      if(fight && !fight.onHeavyImpact)fight.onHeavyImpact=()=>{impactUntil=performance.now()+180;};
      if(fight?.duel && !wasFighting){
        peaks.clear();openingUntil=now+600;impactUntil=0;previousPhase='开打';
      }
      wasFighting=!!fight?.duel;
      if(previousPhase)peaks.set(previousPhase,Math.max(peaks.get(previousPhase)||0,ms));
      previousPhase=wasFighting?(now<impactUntil?'重拳':fight.fall?'倒地起身':now<openingUntil?'开打':''):'';
      samples.push(ms);acc+=ms;
      if(acc<2000)return;
      samples.sort((a,b)=>a-b);
      const p95=samples[Math.ceil(samples.length*.95)-1],canvas=world.renderer.domElement;
      el.textContent=`${Math.round(1000*samples.length/acc)} fps · P95 ${p95.toFixed(1)} ms · 峰值 ${Math.round(samples.at(-1))} ms · ${world.q.label} ${canvas.width}×${canvas.height}`;
      if(peaks.size)el.textContent+='\n本局峰值 (ms)  '+labelPeaks();
      samples.length=0;acc=0;
    });
  }

  async function prepareEntry(){
    const atYard=leisure?.active && !leisure.ride && leisure.spar.near();
    if(touch||atYard){
      audio.prepare();
      await Promise.all([playerReady,bakesReady,rocksReady,trees?.ready?.catch(()=>{}),harbourNight?.ready?.catch(()=>{})]);
      try{
        // Evaluate the actual first camera, roster and active light counts
        // before linking the same shaders used during play.
        for(const fn of world.updaters)fn(1/60,0);
        lighting.startEnvironment();
        const roots=[player.ch.object,leisure?.rides.bike.root,leisure?.rides.boat.root];
        roots.push(await player.ch.appearance?.entryMeshes(world.camera.position.distanceTo(player.position)));
        const textures=res.quaySurface?[res.quaySurface]:[];
        const effects=[lighting.stars,weather.rain,lights.dust,lights.halos??lights.windows[0]?.glow,props.lamps[0]?.glow,contacts?.mesh,
          harbourNight?.pool,harbourBeacon?.shaft,harbourBeacon?.flare].filter(Boolean);
        if(sw.scene?.indoor&&!leisure?.active)for(const {obj} of roofs)effects.push(obj);
        if(atYard)await leisure.spar.warmView(roots,textures,effects);
        else{
          const cameras=[world.camera];
          if(leisure?.active&&leisure.mail.previewRoute){
            cameras.push(...leisure.mail.rehearsalCameras(world.camera));
            roots.push(leisure.mail.letter);
          }
          if(sw.scene?.indoor&&!leisure?.active){
            // The chase arm retracts indoors. Cover both the initial eye and
            // the settled view beside the furniture before the first line.
            const c=world.camera.clone();
            follow.desired(1.7,c.position);c.lookAt(follow.focus);c.fov+=10;
            c.updateProjectionMatrix();c.updateMatrixWorld();cameras.push(c);
          }
          if(leisure?.ride==='balloon'){
            // snap() starts close to the basket. A few seconds later the
            // chase camera has pulled back far enough to see the entire yard.
            const wide=world.camera.clone();
            follow.desired(follow.baseDist,wide.position);
            wide.lookAt(follow.focus);wide.updateMatrixWorld();cameras.push(wide);
          }
          if(leisure?.harbourRide && leisure.ride==='bike'){
            // The towpath bends west, then the rider turns north onto the deck.
            const boat=leisure.rides.boat.root.position;
            for(const [eye,aim] of [[[0,2,30],[boat.x,1,35]],[[boat.x+2,2,42],[boat.x,1,boat.z]]]){
              const c=world.camera.clone();c.fov+=12;c.updateProjectionMatrix();
              c.position.fromArray(eye);c.lookAt(...aim);c.updateMatrixWorld();cameras.push(c);
            }
          }
          const frusta=cameras.map(c=>new THREE.Frustum().setFromProjectionMatrix(
            new THREE.Matrix4().multiplyMatrices(c.projectionMatrix,c.matrixWorldInverse)));
          const residents=await cast.prepareResidents(player.position,frusta);
          if(leisure?.active&&leisure.mail.previewRoute){
            // The shop is 29 m from the bicycle spawn. Rehearsing its camera
            // does not on its own request the close-up mesh at that distance.
            const martha=cast.actors.get('granny');
            if(martha?.entry)roots.push(await martha.ch.appearance?.entryMeshes(1.4));
          }
          if(leisure?.ride==='boat'){
            // The first strokes rotate the chase camera back toward the
            // towpath. Exercise the shore materials before giving up control.
            const shop=res.anchors.hotspots.get('hs_shop');
            if(shop){
              const shoreView=world.camera.clone();
              shoreView.lookAt(shop.getWorldPosition(new THREE.Vector3()));
              shoreView.updateMatrixWorld();cameras.push(shoreView);
            }
          }
          const appearances=[];
          const kite=leisure?.active&&leisure.kite;
          if(kite?.active&&['wind','fall','loose'].includes(kite.stage)&&player.position.distanceTo(kite.home)<13.5){
            // On an arrival directly at the beach the helper is about to walk
            // in. Exercise his skin and masked hair while the entry is covered.
            await cast.loadModel(kite.hero);
            roots.push(await kite.hero.ch.appearance?.entryMeshes(player.position.distanceTo(kite.home)));
            const root=kite.hero.ch.object;
            if(!root.visible)appearances.push({root,at:kite.home});
          }
          await prepareMobileView(world,[...roots,...residents],textures,{cameras,effects,appearances});
        }
        world.clock.getDelta();world.tick();
        await new Promise(done=>requestAnimationFrame(done));
      }catch(e){console.warn('[3D] 预编译不可用，交给常规渲染',e);}
    }
    lighting.startEnvironment();
  }
  let presentation,roamPrepared=false;
  async function showEntry(){
    world.setSuspended('entry',true);world.presented=false;
    try{await prepareEntry();}
    finally{
      world.presented=true;
      world.setSuspended('menu',document.getElementById('menu')?.hidden===false);
      world.setSuspended('entry',false);world.start();
    }
  }
  sw.present=()=>{
    const firstRoam=touch && leisure?.active && !roamPrepared;
    if(!presentation || firstRoam){
      roamPrepared||=!!firstRoam;
      // The title can finish before the player chooses free roam. At that
      // point its residents and vehicles have just entered the scene.
      presentation=presentation?presentation.then(showEntry):showEntry();
    }
    return presentation;
  };
  window.__world3d = { rocksReady, ocean, grass, trees, world, player, follow, input, map, sw, lighting, cast, weather, storm, lights, night, props }; // 调试用
  return sw;
}
