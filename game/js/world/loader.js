// 加载 Blender 导出的地图（.glb），按命名约定收集锚点（《开发计划书》7.3）。
//
//   hs_      交互点（对应剧情 hotspot 的 anchor）        → anchors.hotspots  Map<名字, Object3D>
//   zone_    触发区域（盒子，加载后隐藏）                 → anchors.zones     Map<名字, Box3>
//   spawn_   玩家出生点                                   → anchors.spawns    Map<名字, Object3D>
//   npc_     NPC 站位 / 路径点                            → anchors.npcs      Map<名字, Object3D>
//   col_     碰撞盒（加载后隐藏）                          → anchors.colliders Box3[]
//   win_     入夜会亮的窗户（保持独立网格，不合并）         → anchors.windows   Map<名字, Mesh>
//   sit_     可以坐下的地方                                → anchors.sits      Map<名字, Object3D>
//   cam_     预设镜头位置                                  → anchors.cams      Map<名字, Object3D>
//   water_   水面：会显示，但不能走上去，也不参与合并
//   dyn_     会动的东西（门、旗子……）：显示，但不合并
// 其他没有前缀的网格都当作静态场景：按材质合并成少数几个网格（减少 Draw Call），并且可以走在上面。
//
// 材质：默认把 glb 里的 PBR 材质换成更轻的 Lambert 材质（保留颜色、贴图、顶点色），手机上快很多。
//   物体的自定义属性 pbr = 1：保留原来的 PBR 材质（粗糙度、法线贴图），用于美术样片里的近景物件。
// 烘焙光照：物体的自定义属性 lm = "名字"（例如 "hut"），并且有第二套 UV（导出为 TEXCOORD_1）：
//   assets/lightmaps/<名字>_ao.png     → 环境光遮蔽（角落、接缝的柔和暗部），一直生效
//   assets/lightmaps/<名字>_gi.png     → 间接漫反射（白天烘的反弹光）；强度见 GI_STRENGTH，按时段调（timeofday 的 gi）
//   assets/lightmaps/<名字>_night.png  → 夜里台灯照亮的样子，按时段调强弱（见 lights.js）
//   贴图缺了就跳过，不影响游戏。

import * as THREE from 'three';
import { lookName, tuneMaterial } from './realism.js';
import { finishTownSurfaces, loadCoastTextures } from './coast_surface.js';
import { GLTFLoader } from 'three/addons/loaders/GLTFLoader.js';
import { MeshoptDecoder } from 'three/addons/libs/meshopt_decoder.module.js'; // 压缩过的 glb（tools/compress_glb.mjs）要用它解压
import { mergeGeometries } from 'three/addons/utils/BufferGeometryUtils.js';

const CHUNK = 48; // 静态网格合并的分块大小（米）
const PREFIXES = ['hs_', 'zone_', 'spawn_', 'npc_', 'col_', 'win_', 'sit_', 'cam_', 'water_', 'dyn_'];

function prefixOf(name) {
  const n = (name || '').toLowerCase();
  return PREFIXES.find((p) => n.startsWith(p)) || null;
}

// 往上找：这个物体或它的某个父物体带前缀吗（Blender 里常常是"空物体 + 子网格"）
function tagOf(obj, root) {
  for (let o = obj; o && o !== root; o = o.parent) {
    const p = prefixOf(o.name);
    if (p) return { prefix: p, owner: o };
  }
  return null;
}

// 自定义属性可能在物体本身，也可能在它的父物体上（多材质物体导出后是"组 + 子网格"）
function propOf(obj, root, key) {
  for (let o = obj; o && o !== root; o = o.parent) if (o.userData && o.userData[key] != null) return o.userData[key];
  return null;
}

function toLambert(m, cache) {
  if (!m || m.isMeshLambertMaterial || m.isMeshBasicMaterial) return m;
  if (cache.has(m.uuid)) return cache.get(m.uuid);
  const l = new THREE.MeshLambertMaterial({
    name: m.name,
    color: m.color ? m.color.clone() : 0xffffff,
    map: m.map || null,
    vertexColors: !!m.vertexColors,
    transparent: !!m.transparent,
    opacity: m.opacity ?? 1,
    side: m.side,
    emissive: m.emissive ? m.emissive.clone() : 0x000000,
    emissiveMap: m.emissiveMap || null
  });
  cache.set(m.uuid, l);
  return l;
}

// The low-tier conversion above keeps albedo and emissive textures. Don't
// decode full normal/metal/roughness images just to throw them away. A material
// shared with even one authored PBR node must retain its original textures.
function townLambertTextures(parser) {
  return { name: 'townLambertTextures', beforeRoot() {
    const doc=parser.json, physical=new Set();
    function visit(index, inherited) {
      const node=doc.nodes[index], mesh=doc.meshes?.[node.mesh];
      const pbr=inherited || node.extras?.pbr || mesh?.extras?.pbr;
      if(mesh)for(const primitive of mesh.primitives) {
        if(pbr || primitive.extras?.pbr)physical.add(primitive.material);
      }
      for(const child of node.children??[])visit(child,pbr);
    }
    for(const scene of doc.scenes)for(const node of scene.nodes??[])visit(node,scene.extras?.pbr);
    for(const [index,material] of (doc.materials??[]).entries()){
      if(physical.has(index))continue;
      delete material.normalTexture;
      delete material.occlusionTexture;
      if(material.pbrMetallicRoughness)delete material.pbrMetallicRoughness.metallicRoughnessTexture;
    }
  }};
}

export async function loadWorld(url, { onProgress, lambert = true, castShadow = false, receiveShadow = false, architectureShadows = false, dress = null } = {}) {
  const loader=new GLTFLoader().setMeshoptDecoder(MeshoptDecoder);
  const town=/(?:^|\/)town\.glb(?:[?#]|$)/.test(url);
  const oldStreet=town && lookName()==='foundry';
  const townLoader=town&&lambert
    ? new GLTFLoader().setMeshoptDecoder(MeshoptDecoder).register(townLambertTextures)
    : loader;
  const [gltf,coastTextures,wear,fittings,quaySurface]=await Promise.all([
    townLoader.loadAsync(url,e=>{if(onProgress&&e.total)onProgress(e.loaded/e.total);}),
    !lambert && town ? loadCoastTextures() : null,
    oldStreet ? new THREE.TextureLoader().loadAsync('assets/shore/old_street_wear.webp?layout=2').catch(()=>null) : null,
    oldStreet ? loader.loadAsync('assets/shore/old_street_fittings.glb').catch(()=>null) : null,
    oldStreet ? new THREE.TextureLoader().loadAsync('assets/shore/towpath_surface.webp').catch(()=>null) : null
  ]);
  if(wear){wear.flipY=false;wear.anisotropy=2;}
  const map=processWorld(gltf.scene, {lambert,castShadow,receiveShadow,architectureShadows,
    coastTextures:wear ? {...coastTextures,streetWear:wear} : coastTextures,dress});
  if(fittings && map.district){
    fittings.scene.traverse(o=>{if(o.isMesh)o.receiveShadow=receiveShadow;});
    map.root.add(fittings.scene);
  }
  if(quaySurface && map.district){
    quaySurface.flipY=false;quaySurface.colorSpace=THREE.SRGBColorSpace;quaySurface.anisotropy=2;
    map.quaySurface=quaySurface;
  }
  return map;
}

export function processWorld(root, { lambert = true, castShadow = false, receiveShadow = false, architectureShadows = false, coastTextures = null, dress = null } = {}) {
  root.updateMatrixWorld(true);
  const tideProfile=finishTownSurfaces(root,coastTextures,!lambert);
  // 合并之前改动地图（风格化版：每栋房子的颜色、补窗户，见 house_dress.js）
  let trim;
  if (dress) { try { trim=dress(root); } catch (e) { console.warn('[地图] 装扮失败，跳过', e); } }
  const anchors = {
    hotspots: new Map(), zones: new Map(), spawns: new Map(), npcs: new Map(),
    colliders: [], windows: new Map(), sits: new Map(), cams: new Map(),
    waters: [], // water_ 网格：时段系统会按时段改它们的颜色
    oldUndergrowth: [],
    oldTrees: [] // 原来的卡通树（"Northern windbreaks"）：不显示，trees.js 读它的树干位置换成 EZ-Tree 的树（R4）
  };
  const matCache = new Map();
  const districtMeshes = [];
  let district = null;
  const staticMeshes = [];
  const keepMeshes = []; // 显示但不合并：win_、water_、dyn_、hs_ 下面的网格
  const remove = [];
  const walkables = [];
  let meshesBefore = 0;

  root.traverse((o) => {
    const p = prefixOf(o.name);
    if (p === 'hs_') anchors.hotspots.set(o.name, o);
    else if (p === 'spawn_') anchors.spawns.set(o.name, o);
    else if (p === 'npc_') anchors.npcs.set(o.name, o);
    else if (p === 'sit_') anchors.sits.set(o.name, o);
    else if (p === 'cam_') anchors.cams.set(o.name, o);

    if (!o.isMesh) return;
    meshesBefore++;
    if (lambert && !propOf(o, root, 'pbr')) o.material = Array.isArray(o.material) ? o.material.map((m) => toLambert(m, matCache)) : toLambert(o.material, matCache);
    else if (!lambert) (Array.isArray(o.material) ? o.material : [o.material]).forEach(tuneMaterial); // 写实：保留物理材质，修正粗糙度

    const tag = tagOf(o, root);
    const kind = tag && tag.prefix;
    if(o.userData.greylockSection){
      // Already batched in the GLB. Keep the district out of the original
      // shoreline/plant cache, but give it to physics after cache selection.
      if(o.userData.greylockSection==='bank')district=o.userData;
      if(o.userData.greylockSection!=='signs')districtMeshes.push(o);
      keepMeshes.push(o);
    } else if (kind === 'zone_' || kind === 'col_') {
      const b = new THREE.Box3().setFromObject(o);
      if (kind === 'zone_') anchors.zones.set(tag.owner.name, b);
      else anchors.colliders.push(b);
      remove.push(o);
    } else if (kind === 'win_') {
      anchors.windows.set(tag.owner.name, o);
      keepMeshes.push(o);
    } else if (kind === 'water_') {
      anchors.waters.push(o);
      keepMeshes.push(o);
    } else if (/undergrowth/i.test(o.name) || /undergrowth/i.test(o.parent?.name)) {
      anchors.oldUndergrowth.push(o);
      remove.push(o);
    } else if (/windbreak/i.test(o.name) || (o.parent && /windbreak/i.test(o.parent.name))) {
      anchors.oldTrees.push(o);
      remove.push(o);
    } else if (o.userData.shorePebbles || kind === 'dyn_' || kind === 'hs_' || kind === 'npc_') {
      keepMeshes.push(o);
    } else if (propOf(o, root, 'lm')) {
      // 有烘焙光照：同一组（同一张 lightmap）、同一材质的也可以合并——第二套 UV 指向的是同一张图，合并后照样对得上
      o.userData.lm = propOf(o, root, 'lm');
      staticMeshes.push(o);
    } else {
      staticMeshes.push(o);
    }
  });

  for (const o of remove) o.removeFromParent();

  // ---- 静态网格按材质合并 ----
  const groups = new Map();
  for (const m of staticMeshes) {
    if (Array.isArray(m.material)) { keepMeshes.push(m); walkables.push(m); continue; }
    const g = m.geometry;
    // 按 48 米一块分区合并：同一块、同一种材质的合在一起。这样不在画面里的区块整块跳过，不会每帧都画整个小镇
    if (!g.boundingBox) g.computeBoundingBox();
    const c = g.boundingBox.getCenter(new THREE.Vector3()).applyMatrix4(m.matrixWorld);
    const cell = Math.floor(c.x / CHUNK) + ',' + Math.floor(c.z / CHUNK);
    const sig = m.material.uuid + '|' + Object.keys(g.attributes).sort().join(',') + '|' + (g.index ? 'i' : 'n') + '|' + cell + '|' + (m.userData.lm || '');
    if (!groups.has(sig)) groups.set(sig, []);
    groups.get(sig).push(m);
  }

  const merged = new THREE.Group();
  merged.name = 'static_merged';
  for (const list of groups.values()) {
    if (list.length === 1) { walkables.push(list[0]); continue; }
    const geos = list.map((m) => m.geometry.clone().applyMatrix4(m.matrixWorld));
    let geo = null;
    try { geo = mergeGeometries(geos, false); } catch { geo = null; }
    if (!geo) { list.forEach((m) => walkables.push(m)); continue; }
    geo.computeBoundingSphere();
    geo.computeBoundingBox();
    const mesh = new THREE.Mesh(geo, list[0].material);
    mesh.name = 'merged_' + (list[0].material.name || 'mat');
    if (list[0].userData.lm) mesh.userData.lm = list[0].userData.lm;
    merged.add(mesh);
    walkables.push(mesh);
    list.forEach((m) => m.removeFromParent());
  }
  root.add(merged);

  // 带烘焙光照的物体（合并后的和没合并的），按组记下来等贴图加载
  const lmGroups = new Map();
  root.traverse((m) => {
    if (!m.isMesh) return;
    const lm = m.userData && m.userData.lm;
    if (!lm || !m.geometry.attributes.uv1) return;
    if (!lmGroups.has(lm)) lmGroups.set(lm, []);
    lmGroups.get(lm).push(m);
  });

  // 阴影与可走面
  root.traverse((o) => {
    if (!o.isMesh) return;
    const kind = (tagOf(o, root) || {}).prefix;
    const building = architectureShadows && /^(plaster_wall_|roof_tile_|wood_plank_weathered|metal_corrugated_iron|life_canvas_rope_crust|Bleached driftwood)/.test(o.material?.name || '');
    o.castShadow = (castShadow || building) && kind !== 'water_' && kind !== 'win_';
    o.receiveShadow = receiveShadow;
  });

  let meshesAfter = 0;
  root.traverse((o) => { if (o.isMesh) meshesAfter++; });

  return {
    root,trim,
    anchors,
    walkables,
    tideProfile, district, districtMeshes,
    lightmapped: lmGroups,
    stats: { meshesBefore, meshesAfter }
  };
}

const NIGHT_MAPS = new Set(['hut']);
// GI 贴图烘得比较暗（编码是 ÷2，大部分像素在 10–40/255）：按 ÷2 还原后几乎看不出来，实测乘到 16 才有可见的明暗和颜色
const GI_STRENGTH = 16;
const GI_ENV_MUL = 0.3;

// GI 占用 Three.js 的 lightMap。小屋的夜图共用它的 UV，在同一间接漫反射阶段独立叠加。
function patchBakedLight(material, packed, night, nightIntensity) {
  if (!packed && !night) return;
  const previous=material.onBeforeCompile;
  const key=material.customProgramCacheKey();
  material.onBeforeCompile = (shader,renderer) => {
    previous.call(material,shader,renderer);
    if (packed) {
      // Both slots point at the same texture and UV transform. Three still
      // updates aoMapIntensity normally. With GI disabled sample alpha directly.
      const aoChunk=THREE.ShaderChunk.aomap_fragment.replace('texture2D( aoMap, vAoMapUv ).r','bakedAO');
      shader.fragmentShader=shader.fragmentShader.replace('#include <aomap_fragment>',`
        #ifdef USE_AOMAP
          #ifdef USE_LIGHTMAP
            float bakedAO = lightMapTexel.a;
          #else
            float bakedAO = texture2D(aoMap,vAoMapUv).a;
          #endif
        #endif
        ${aoChunk}`);
    }
    if (night) {
      shader.uniforms.hutNightMap = { value: night };
      shader.uniforms.hutNightIntensity = nightIntensity;
      shader.fragmentShader = `uniform sampler2D hutNightMap;
uniform float hutNightIntensity;
${shader.fragmentShader}`.replace('#include <lights_fragment_maps>', `#include <lights_fragment_maps>
#if defined( USE_LIGHTMAP ) && defined( RE_IndirectDiffuse )
  irradiance += texture2D( hutNightMap, vLightMapUv ).rgb * hutNightIntensity;
#endif`);
    }
  };
  material.customProgramCacheKey = () => key+'|baked:'+Number(packed)+':'+Number(!!night);
}

export async function applyLightmaps(groups, {mobile=false, prepare=null, groupReady=null, rigid=null}={}) {
  const out = {};
  // Prepare the final per-mesh material instances before showing the town.
  // The mobile palette can now be applied once, even on a slow connection.
  const originalEnv=new WeakMap();
  if(prepare){
    for(const meshes of groups.values())for(const m of meshes){
      m.material=m.material.clone();
      originalEnv.set(m.material,m.material.envMapIntensity??1);
    }
    prepare();
  }
  const loader = new THREE.TextureLoader();
  const load1 = (url) => new Promise((res) => loader.load(url, (t) => res(t), undefined, () => res(null)));
  // 先读压缩过的 .webp（tools 里转好的，GI 无损、AO 和夜图 92 质量），没有再读 Codex 交的原始 .png
  const load = async (base) => (await load1(base + '.webp')) || load1(base + '.png');
  const bitmaps=mobile && typeof createImageBitmap==='function'
    ? new THREE.ImageBitmapLoader().setOptions({premultiplyAlpha:'none',colorSpaceConversion:'none',imageOrientation:'none'}) : null;
  async function mobileAtlas(name){
    if(!bitmaps || !['street','dock','hut','storm','nature'].includes(name))return null;
    try{
      const image=await bitmaps.loadAsync(`assets/mobile-light/${name}.webp`);
      const texture=new THREE.Texture(image);
      texture.name=name+' baked GI + AO';texture.needsUpdate=true;
      return texture;
    }catch{return null;}
  }
  async function loadGroup(name){
    const prefix = `assets/lightmaps/${name}_`;
    const packed=await mobileAtlas(name);
    const [ao, gi, night] = await Promise.all([
      packed || load(prefix + 'ao'), packed || load(prefix + 'gi'),
      NIGHT_MAPS.has(name) ? (packed ? load1('assets/mobile-light/hut_night.webp').then(t=>t||load(prefix+'night')) : load(prefix+'night')) : null
    ]);
    return {packed,ao,gi,night,prefix};
  }
  // Overlap the next region's transfer with this region's decode/material
  // setup, without filling every phone connection with nonlocal lightmaps.
  const ordered=[...groups];
  let upcoming=ordered.length?loadGroup(ordered[0][0]):null;
  for(let i=0;i<ordered.length;i++){
    const [name,meshes]=ordered[i],current=upcoming;
    if(i+1<ordered.length)upcoming=loadGroup(ordered[i+1][0]);
    const {packed,ao,gi,night,prefix}=await current;
    if (!ao && !gi && !night) { console.warn(`[烘焙光照] 没有找到 ${prefix}*.png`); continue; }
    for (const t of [ao, gi, night]) if (t) { t.channel = 1; t.flipY = false; }
    if (gi) gi.colorSpace = THREE.SRGBColorSpace;
    if (night) night.colorSpace = THREE.SRGBColorSpace;
    const nightIntensity = { value: 0 };
    const mats = new Set();
    const baseEnv = new Map();
    const shared=new WeakMap();
    for (const m of meshes) {
      // Identical rigid surfaces in this atlas use the very same uniforms.
      // Keep separate instances for independent props, house palettes and
      // other lightmap regions (each region owns its own WeakMap).
      if(!prepare){
        const src=m.material,pooled=rigid?.has(m);
        if(pooled&&shared.has(src)){m.material=shared.get(src);continue;}
        m.material=src.clone();
        if(pooled)shared.set(src,m.material);
      }
      if (ao) {
        m.material.aoMap = ao;
        // Outdoor painted plaster needs some sky fill even in the darkest
        // atlas texels. Other materials retain their original baked response.
        const plaster=mobile && name==='street' && m.material.userData.stylized && /^plaster_wall_/.test(m.material.name);
        m.material.aoMapIntensity = plaster ? .57 : 1;
      }
      if (gi || night) {
        m.material.lightMap = gi || night;
        m.material.lightMapIntensity = gi ? GI_STRENGTH : 0;
      }
      // 有反弹光的表面：天空环境光减到 30%，让烘焙的反弹光来提供明暗和颜色（不然被均匀的环境光盖住，看不出来）
      if (gi) { const strength=originalEnv.get(m.material)??m.material.envMapIntensity??1; baseEnv.set(m.material,strength);m.material.envMapIntensity=strength*GI_ENV_MUL; }
      patchBakedLight(m.material, !!packed, gi && night, nightIntensity);
      m.material.needsUpdate = true;
      mats.add(m.material);
    }
    out[name] = {
      materials: [...mats],
      // 反弹光强弱（0–1，跟着时段）：白天 1，深夜接近 0；环境光跟着补回来，晚上不会发黑
      setDay: gi ? (k) => {
        for (const mt of mats) {
          mt.lightMapIntensity = GI_STRENGTH * k;
          const b = baseEnv.get(mt);
          if (b != null) mt.envMapIntensity = b * (GI_ENV_MUL + (1 - GI_ENV_MUL) * (1 - k));
        }
      } : null,
      setNight: night ? (k) => {
        nightIntensity.value = k * 2.2;
        if (!gi) for (const mt of mats) mt.lightMapIntensity = nightIntensity.value;
      } : null
    };
    if(groupReady)groupReady(out[name],out);
    console.log(`[烘焙光照] ${name}：${meshes.length} 个物体${ao ? '，AO' : ''}${gi ? '，GI' : ''}${night ? '，夜间灯光' : ''}`);
  }
  return out;
}

// 列出所有锚点名字，方便和 Blender 里核对
export function describeAnchors(anchors) {
  const names = (m) => [...m.keys()].sort().join(', ') || '（无）';
  return [
    `交互点 hs_：${names(anchors.hotspots)}`,
    `区域 zone_：${names(anchors.zones)}`,
    `出生点 spawn_：${names(anchors.spawns)}`,
    `NPC npc_：${names(anchors.npcs)}`,
    `碰撞盒 col_：${anchors.colliders.length} 个`,
    `窗户 win_：${anchors.windows.size} 扇`,
    `座位 sit_：${names(anchors.sits)}`,
    `镜头 cam_：${names(anchors.cams)}`
  ].join('\n');
}
