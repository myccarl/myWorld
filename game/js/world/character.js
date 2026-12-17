// 角色外形与动作。
//
// 现在还没有角色模型（任务 A2），所以先用代码拼出来的占位角色：
//   - Humanoid：低多边形小人，没有脸（按方案：不做面部表演），后脑勺有头发，看得出朝向。
//   - Cat：灰猫。
// 动作用代码摆姿势，切换时 0.3 秒平滑过渡。动作名：
//   人：idle 站着 · walk 走 · run 跑 · crouch 蹲 · sit 坐 · wave 挥手 · scratch 挠头 · lean 靠着 · carry 扛东西 · carrywalk 扛着走 · reach 伸手 · talk 说话
//   猫：idle · walk · sit · sleep
//
// 有了真正的模型（.glb，带动画）以后，用 loadGltfCharacter 替换；
// 动画片段的名字里包含上面这些词就能对上（例如 "Walk"、"Idle_Loop"、"mixamo_wave"）。
// 所有角色的对外接口一样：object（放进场景的 Group）、play(name)、update(dt)、heading、speedScale。

import { trackPose } from './pose_smoothing.js';
import * as THREE from 'three';
import { fightStains } from './fight_blood.js';
import {actorSource} from './actor_source.js';
import {FootPlant} from './foot_plant.js';
import {dressCast} from './character_materials.js';
import {characterAppearance,characterDetailId} from './character_detail.js';
import {applyCharacterBounce} from './character_bounce.js';
import { lookName, stylizedOn } from './realism.js';
const STALE = 1e9; // 动画累加区的“已作废”标记，见 update 里的说明
import { stylizeCharacter } from './stylize.js';

// 衣柜脚本做的面部敷料：眼罩 17 点、两条系带 18 点，后面 7×9 的脸颊片从鼻梁中线一直包到下巴，
// 远看像口罩。剧情只伤了左眼和左嘴角，这里把脸颊片收成嘴角外侧一小块，深度沿原片插值，仍贴着脸。
const fittedDressings = new WeakSet();
function fitCheekDressing(geo) {
  const p = geo.attributes.position;
  // actor_source 给每个角色实例新建几何体，但顶点数组是同一份；按数组记，只改一次。
  if (!p || p.count !== 98) return;
  if (fittedDressings.has(p.array)) { geo.computeBoundingBox(); geo.computeBoundingSphere(); return; }
  fittedDressings.add(p.array);
  const R = 7, C = 9, base = 35;
  const old = [];
  for (let r = 0; r < R; r++) {
    const row = [];
    for (let c = 0; c < C; c++) { const i = base + r * C + c; row.push([p.getX(i), p.getY(i), p.getZ(i)]); }
    old.push(row);
  }
  const depthInRow = (row, x) => {
    if (x <= row[0][0]) return row[0][2];
    for (let c = 1; c < C; c++) if (x <= row[c][0]) {
      const t = (x - row[c - 1][0]) / (row[c][0] - row[c - 1][0]);
      return row[c - 1][2] + t * (row[c][2] - row[c - 1][2]);
    }
    return row[C - 1][2];
  };
  const depth = (x, y) => {
    for (let r = 1; r < R; r++) {
      const y0 = old[r - 1][0][1], y1 = old[r][0][1];
      if (y <= y0 && y >= y1) {
        const t = (y0 - y) / (y0 - y1);
        return depthInRow(old[r - 1], x) * (1 - t) + depthInRow(old[r], x) * t;
      }
    }
    return depthInRow(old[y > old[0][0][1] ? 0 : R - 1], x);
  };
  // 新片相对左嘴角：内缘贴着嘴角外侧，外缘到颧骨前，上沿在眼罩下方，下沿略低于嘴角。
  // 男主角绑定姿势里原片高 0.088 米、左嘴角在首行下 0.071 米；女主角按原片高度等比缩放。
  const span = old[0][0][1] - old[R - 1][0][1], s = span / .088;
  const mouthY = old[0][0][1] - .071 * s;
  const top = mouthY + .042 * s, bottom = mouthY - .009 * s;
  for (let r = 0; r < R; r++) {
    const v = r / (R - 1), y = top + (bottom - top) * v;
    const inner = (.029 + .006 * (1 - v)) * s, outer = (.061 - .004 * v) * s;
    for (let c = 0; c < C; c++) {
      const u = c / (C - 1), x = inner + (outer - inner) * u;
      p.setXYZ(base + r * C + c, x, y, depth(x, y) + (.0008 + .0012 * Math.sin(Math.PI * u) * Math.sin(Math.PI * v)) * s);
    }
  }
  p.needsUpdate = true;
  const uv = geo.attributes.uv;
  if (uv) for (let i = base; i < p.count; i++) {
    const z = p.getZ(i);
    uv.setXY(i, (p.getX(i) + z * .53) * 8, (p.getY(i) + z * .72) * 8);
  }
  if (uv) uv.needsUpdate = true;
  geo.computeVertexNormals();
  geo.computeBoundingBox(); geo.computeBoundingSphere();
}

const FADE = 0.3;

// ---------- 占位人形 ----------
const POSE_KEYS = ['hipsY', 'hipsX', 'torsoX', 'torsoZ', 'headX', 'headY', 'armLX', 'armLZ', 'armRX', 'armRZ', 'legLX', 'legRX'];

function pose(name, t, phaseRate = 1) {
  const p = Object.fromEntries(POSE_KEYS.map((k) => [k, 0]));
  const breathe = Math.sin(t * 1.6) * 0.02;
  p.torsoX = breathe;
  p.armLZ = 0.07;
  p.armRZ = -0.07;
  switch (name) {
    case 'walk': {
      const ph = t * 7 * phaseRate;
      p.legLX = Math.sin(ph) * 0.55;
      p.legRX = -Math.sin(ph) * 0.55;
      p.armLX = -Math.sin(ph) * 0.45;
      p.armRX = Math.sin(ph) * 0.45;
      p.hipsY = Math.abs(Math.sin(ph)) * 0.03;
      break;
    }
    case 'run': {
      const ph = t * 10.5 * phaseRate;
      p.legLX = Math.sin(ph) * 0.95;
      p.legRX = -Math.sin(ph) * 0.95;
      p.armLX = -Math.sin(ph) * 0.9 - 0.3;
      p.armRX = Math.sin(ph) * 0.9 - 0.3;
      p.torsoX = 0.18;
      p.hipsY = Math.abs(Math.sin(ph)) * 0.06;
      break;
    }
    case 'crouch': // 蹲下摆弄东西
      p.hipsY = -0.42;
      p.legLX = -1.0; p.legRX = -0.8;
      p.torsoX = 0.55;
      p.armLX = -0.9 + Math.sin(t * 2.3) * 0.08;
      p.armRX = -1.0 + Math.sin(t * 3.1) * 0.12;
      p.headX = 0.25;
      break;
    case 'sit':
      p.hipsY = -0.45;
      p.legLX = -1.5; p.legRX = -1.45;
      p.torsoX = -0.05 + breathe;
      p.armLX = -0.55; p.armRX = -0.55;
      p.headX = 0.08;
      break;
    case 'wave':
      p.armRZ = -2.5 + Math.sin(t * 8) * 0.3;
      p.headY = 0.05;
      break;
    case 'scratch': // 挠头
      p.armRX = -2.2;
      p.armRZ = -0.5 + Math.sin(t * 9) * 0.08;
      p.headX = 0.12;
      p.headY = -0.15;
      break;
    case 'lean': // 靠着东西，抱着胳膊
      p.torsoZ = 0.08;
      p.hipsX = 0;
      p.armLX = -1.1; p.armLZ = 0.75;
      p.armRX = -1.1; p.armRZ = -0.75;
      p.legLX = 0.12; p.legRX = -0.05;
      p.headY = 0.1;
      break;
    case 'carry': { // 扛着电池箱
      p.armLX = -1.3; p.armRX = -1.3;
      p.armLZ = 0.25; p.armRZ = -0.25;
      p.torsoX = -0.06;
      break;
    }
    case 'slump': // 坐着趴在桌上睡着
      p.hipsY = -0.45;
      p.legLX = -1.5; p.legRX = -1.45;
      p.torsoX = 0.95 + Math.sin(t * 0.9) * 0.015;
      p.armLX = -1.35; p.armRX = -1.35;
      p.armLZ = 0.35; p.armRZ = -0.35;
      p.headX = 0.3;
      break;
    case 'reach': // 朝你伸手（断桥）
      p.armRX = -1.45 + Math.sin(t * 2.5) * 0.05;
      p.armRZ = -0.1;
      p.torsoX = 0.28;
      p.legLX = -0.25; p.legRX = 0.2;
      break;
    case 'carrywalk': { // 扛着电池走
      const ph = t * 6 * phaseRate;
      p.legLX = Math.sin(ph) * 0.4;
      p.legRX = -Math.sin(ph) * 0.4;
      p.armLX = -1.3; p.armRX = -1.3;
      p.armLZ = 0.25; p.armRZ = -0.25;
      p.torsoX = 0.12;
      p.hipsY = Math.abs(Math.sin(ph)) * 0.02;
      break;
    }
    case 'talk':
      p.armRX = -0.45 + Math.sin(t * 3) * 0.25;
      p.armRZ = -0.15;
      p.headY = Math.sin(t * 1.3) * 0.08;
      break;
    default: // idle
      p.headY = Math.sin(t * 0.4) * 0.06;
  }
  return p;
}

export class Humanoid {
  constructor({ height = 1.7, colors = {}, castShadow = false } = {}) {
    const c = { top: 0x9a8f80, bottom: 0x4a4540, skin: 0xe2c6a8, hair: 0x2a221c, ...colors };
    const mat = (color) => new THREE.MeshLambertMaterial({ color });
    const M = { top: mat(c.top), bottom: mat(c.bottom), skin: mat(c.skin), hair: mat(c.hair) };
    const box = (w, h, d, m, y = 0) => {
      const g = new THREE.BoxGeometry(w, h, d);
      g.translate(0, y, 0);
      const mesh = new THREE.Mesh(g, m);
      mesh.castShadow = castShadow;
      return mesh;
    };

    const s = height / 1.7;
    this.object = new THREE.Group();
    const inner = new THREE.Group(); // 朝向：heading 0 = 面朝 -Z
    inner.scale.setScalar(s);
    this.object.add(inner);

    this.hips = new THREE.Group();
    this.hips.position.y = 0.9;
    inner.add(this.hips);

    this.legL = new THREE.Group(); this.legL.position.x = 0.1;
    this.legR = new THREE.Group(); this.legR.position.x = -0.1;
    this.legL.add(box(0.14, 0.88, 0.16, M.bottom, -0.44));
    this.legR.add(box(0.14, 0.88, 0.16, M.bottom, -0.44));

    this.torso = new THREE.Group();
    this.torso.add(box(0.38, 0.56, 0.22, M.top, 0.28));
    this.head = new THREE.Group();
    this.head.position.y = 0.6;
    const headMesh = new THREE.Mesh(new THREE.IcosahedronGeometry(0.13, 1), M.skin);
    headMesh.position.y = 0.13;
    headMesh.castShadow = castShadow;
    const hair = new THREE.Mesh(new THREE.IcosahedronGeometry(0.14, 1), M.hair);
    hair.position.set(0, 0.16, 0.03); // 偏后、偏上：从背后看是头发，从正面看是脸
    hair.scale.set(1, 0.85, 1);
    hair.castShadow = castShadow;
    this.head.add(headMesh, hair);
    this.torso.add(this.head);

    this.armL = new THREE.Group(); this.armL.position.set(0.24, 0.52, 0);
    this.armR = new THREE.Group(); this.armR.position.set(-0.24, 0.52, 0);
    this.armL.add(box(0.1, 0.58, 0.11, M.top, -0.29));
    this.armR.add(box(0.1, 0.58, 0.11, M.top, -0.29));
    this.torso.add(this.armL, this.armR);
    this.hips.add(this.legL, this.legR, this.torso);

    this.heading = 0;
    this.speedScale = 1;
    this.t = Math.random() * 10;
    this.cur = 'idle';
    this.prev = 'idle';
    this.blend = 1;
  }

  play(name) {
    if (name === this.cur) return;
    this.prev = this.cur;
    this.cur = name;
    this.blend = 0;
  }

  update(dt) {
    this.t += dt;
    this.blend = Math.min(1, this.blend + dt / FADE);
    const a = pose(this.prev, this.t, this.speedScale);
    const b = pose(this.cur, this.t, this.speedScale);
    const w = this.blend * this.blend * (3 - 2 * this.blend);
    const p = {};
    for (const k of POSE_KEYS) p[k] = a[k] + (b[k] - a[k]) * w;
    this.hips.position.y = 0.9 + p.hipsY;
    this.hips.rotation.x = p.hipsX;
    this.torso.rotation.set(p.torsoX, 0, p.torsoZ);
    this.head.rotation.set(p.headX, p.headY, 0);
    this.armL.rotation.set(p.armLX, 0, p.armLZ);
    this.armR.rotation.set(p.armRX, 0, p.armRZ);
    this.legL.rotation.x = p.legLX;
    this.legR.rotation.x = p.legRX;
    this.object.rotation.y = this.heading;
  }
}

// ---------- 占位猫 ----------
export class Cat {
  constructor({ colors = {}, castShadow = false } = {}) {
    const fur = new THREE.MeshLambertMaterial({ color: colors.fur ?? 0x8d8d8d });
    const dark = new THREE.MeshLambertMaterial({ color: colors.dark ?? 0x5e5e5e });
    const mk = (geo, m) => { const x = new THREE.Mesh(geo, m); x.castShadow = castShadow; return x; };
    this.object = new THREE.Group();
    this.body = new THREE.Group();
    this.body.position.y = 0.2;
    this.object.add(this.body);
    this.body.add(mk(new THREE.BoxGeometry(0.16, 0.15, 0.42), fur));
    this.headG = new THREE.Group();
    this.headG.position.set(0, 0.1, -0.24);
    this.headG.add(mk(new THREE.BoxGeometry(0.15, 0.13, 0.13), fur));
    const ear = new THREE.ConeGeometry(0.035, 0.07, 4);
    const e1 = mk(ear, dark); e1.position.set(0.045, 0.09, 0);
    const e2 = mk(ear, dark); e2.position.set(-0.045, 0.09, 0);
    this.headG.add(e1, e2);
    this.body.add(this.headG);
    this.tail = new THREE.Group();
    this.tail.position.set(0, 0.05, 0.2);
    const tailMesh = mk(new THREE.CylinderGeometry(0.02, 0.025, 0.3, 5), dark);
    tailMesh.position.y = 0.15;
    this.tail.add(tailMesh);
    this.tail.rotation.x = 0.5;
    this.body.add(this.tail);
    this.legs = [[0.05, -0.15], [-0.05, -0.15], [0.05, 0.15], [-0.05, 0.15]].map(([x, z]) => {
      const g = new THREE.Group();
      g.position.set(x, -0.05, z);
      const l = mk(new THREE.BoxGeometry(0.04, 0.16, 0.04), fur);
      l.position.y = -0.08;
      g.add(l);
      this.body.add(g);
      return g;
    });
    this.heading = 0;
    this.speedScale = 1;
    this.t = Math.random() * 10;
    this.cur = 'idle';
    this.blend = 1;
    this.prevY = 0.2;
  }

  play(name) { if (name !== this.cur) { this.cur = name; this.blend = 0; } }

  update(dt) {
    this.t += dt;
    this.blend = Math.min(1, this.blend + dt / FADE);
    const t = this.t;
    let y = 0.2, rx = 0, tail = 0.5 + Math.sin(t * 1.2) * 0.3, legs = 0, headX = 0;
    if (this.cur === 'walk') { legs = Math.sin(t * 9 * this.speedScale) * 0.6; y = 0.2 + Math.abs(Math.sin(t * 9)) * 0.01; }
    else if (this.cur === 'sit') { rx = -0.55; y = 0.17; tail = 1.4; }
    else if (this.cur === 'sleep') { y = 0.1; tail = 1.5; headX = 0.6; }
    const w = this.blend;
    this.body.position.y += (y - this.body.position.y) * Math.min(1, w + dt * 6);
    this.body.rotation.x += (rx - this.body.rotation.x) * Math.min(1, dt * 6);
    this.tail.rotation.x = tail;
    this.tail.rotation.z = Math.sin(t * 2) * 0.25;
    this.headG.rotation.x += (headX - this.headG.rotation.x) * Math.min(1, dt * 4);
    this.legs.forEach((g, i) => { g.rotation.x = (i % 2 === (i < 2 ? 0 : 1) ? legs : -legs); });
    this.object.rotation.y = this.heading;
  }
}

// ---------- 真正的模型（.glb，带动画） ----------
// 参考 GTA 5 的做法（R3）：
//   locomote(速度)：走 / 小跑 / 快跑三段动作按速度混合，三段共用一个"步相"（左脚着地 = 0），
//     换速度时脚步不会乱；每段的播放快慢 = 实际速度 / 这段动作录制时的速度，脚不打滑。
//     没有 jog 动作时用 walk 和 run 补。速度很低时混进 idle。
//   play(名字)：其他动作（坐、蹲、说话……），和走动之间 0.25 秒淡入淡出。
//   lean：转弯时身体往弯里倾（弧度，正 = 往右）；lookAt(点 / null)：头和上身转过去看。
//   手型（跑步握拳等）完全用动作自带的（Mixamo），代码不再掰手指。
//   oneShot(名字)：插播一段一次性的动作（例如跑着掉头），播完回到走动。
// 动作录制时的速度（米/秒）：Mixamo 的 Walking / Jogging / Standard Run 原速对应的行进速度（Codex 按支撑脚后扫测得）
export const GAIT = { walk: .94, jog: 1.94, run: 4.47 };
// 游戏里三档的速度（玩家实际走多快）。混合按这三个点分配：正好在小跑速度时就是纯小跑，不会混进快跑
export const SPEEDS = { walk: 1.4, jog: 2.6, run: 6.0 };
const W_FADE = 0.25;

export async function loadGltfCharacter(url, { height = 1.7, faceFix = Math.PI, castShadow = false, fightWear=false,
  world=null,role='native',costume=null,stage=false,initialDistance=0,viewCamera=null } = {}) {
  const gltf = await actorSource(url);
  const model = gltf.scene;
  model.traverse((o) => { if (o.isMesh) { o.castShadow = castShadow; o.frustumCulled = false; } });
  if (stylizedOn()) stylizeCharacter(model);
  if(lookName()==='foundry'){
    const heads=new Set();
    model.traverse(o=>{if(o.isMesh && / head$/i.test(o.material?.name))heads.add(o.material);});
    for(const mat of heads){
      // Under a cap, let diffuse sky bounce soften the shaded cheek. Use
      // the existing hemisphere so this dies away with the light at night.
      mat.metalness=0;
      mat.onBeforeCompile=shader=>{
        shader.fragmentShader=shader.fragmentShader.replace('#include <lights_fragment_maps>',`
          #include <lights_fragment_maps>
          #if NUM_HEMI_LIGHTS > 0 && defined(RE_IndirectDiffuse)
            float nearFace=1.-smoothstep(3.,12.,length(vViewPosition));
            float lane=min(min(cameraPosition.x+75.,32.-cameraPosition.x),12.-abs(cameraPosition.z));
            irradiance+=hemisphereLights[0].skyColor*(.40*nearFace*smoothstep(0.,8.,lane));
          #endif`);
      };
    }
  }
  // 量身高：用网格的静止形状（骨骼还没摆姿势时，直接量蒙皮网格会得到错误的大小）
  model.updateMatrixWorld(true);
  const box = new THREE.Box3();
  model.traverse((o) => {
    if (!o.isMesh) return;
    o.geometry.computeBoundingBox();
    box.union(o.geometry.boundingBox.clone().applyMatrix4(o.matrixWorld));
  });
  const h = model.userData.greyLockHeight || box.max.y - box.min.y || 1;
  model.scale.setScalar(height / h);
  model.position.y = -box.min.y * (height / h);
  let headwear=null,eyeDressing=null;
  model.traverse(mesh=>{
    if(!mesh.isMesh || !mesh.material?.name.startsWith('Grey Lock '))return;
    mesh.userData.tailoring=true;
    if(mesh.material.name==='Grey Lock headwear')headwear=mesh;
    if(mesh.material.name==='Grey Lock left eye dressing'){
      eyeDressing=mesh;mesh.visible=false;
      fitCheekDressing(mesh.geometry);
      // Keep the fitted cheek tabs and two ties skinned to the head.
      // The weave is opaque, including the edges against the eye socket.
      const fabric=document.createElement('canvas');fabric.width=fabric.height=128;
      const ctx=fabric.getContext('2d');
      ctx.fillStyle='#fffae5';ctx.fillRect(0,0,128,128);
      for(let i=0;i<128;i+=4){
        ctx.fillStyle='#7864431e';ctx.fillRect(0,i,128,1);ctx.fillRect(i,0,1,128);
        ctx.fillStyle='#fffffff0';ctx.fillRect(0,i+1,128,1);
      }
      for(let i=0;i<128;i+=32){
        ctx.fillStyle='#8c755330';ctx.fillRect(0,i,128,2);
        ctx.fillStyle='#fffffff2';ctx.fillRect(0,i+2,128,2);
      }
      const map=new THREE.CanvasTexture(fabric);map.colorSpace=THREE.SRGBColorSpace;
      map.wrapS=map.wrapT=THREE.RepeatWrapping;map.anisotropy=4;
      const mat=mesh.material;
      mat.map=mat.bumpMap=map;mat.bumpScale=.00067;
      mat.vertexColors=false;mat.color.setHex(0xf4e8d1);mat.emissive.setHex(0x302a1f);
      mat.metalness=0;mat.roughness=1;mat.transparent=false;mat.opacity=1;
      mat.depthWrite=true;mat.needsUpdate=true;
    }
  });
  // A few original coiffures rise through the sewn crown while walking.
  // Clip just the concealed scalp in bind space. Removing the hat for bed or
  // the washhouse restores the original hair, including its alpha-cut strands.
  const hatBand=model.userData.greyLockHatBand;
  const scalpLimit={value:hatBand};
  if(headwear&&Number.isFinite(hatBand))
    model.traverse(mesh=>{
      const mat=mesh.material;
      if(!mesh.isMesh||mesh.userData.tailoring||!/(?: head| opacity)$/.test(mat.name)||mat.userData.fittedCap)return;
      mat.userData.fittedCap=true;
      const compile=mat.onBeforeCompile,key=mat.customProgramCacheKey();
      mat.onBeforeCompile=(shader,renderer)=>{
        compile.call(mat,shader,renderer);
        shader.uniforms.capHairline=scalpLimit;
        shader.vertexShader='varying float vCapHeight;\n'+shader.vertexShader.replace('#include <begin_vertex>',
          '#include <begin_vertex>\nvCapHeight=position.y;');
        shader.fragmentShader='varying float vCapHeight;uniform float capHairline;\n'+shader.fragmentShader.replace(
          '#include <clipping_planes_fragment>','#include <clipping_planes_fragment>\nif(vCapHeight>capHairline)discard;');
      };
      mat.customProgramCacheKey=()=>key+'|fitted-cloth-cap';
      mat.needsUpdate=true;
    });
  const inner = new THREE.Group();
  inner.rotation.y = faceFix; // 多数模型面朝 +Z，我们的约定是面朝 -Z
  inner.add(model);
  const object = new THREE.Group();
  object.rotation.order = 'YXZ'; // 先转朝向，再在自己的坐标里前后、左右倾
  object.add(inner);

  const mixer = new THREE.AnimationMixer(model);
  const actions = new Map();
  for (const clip of gltf.animations) {
    const a = mixer.clipAction(clip);
    a.enabled = true;
    a.setEffectiveWeight(0);
    a.play();
    actions.set(clip.name.toLowerCase(), a);
  }
  const exact = (name) => actions.get(name) || null;
  const find = (name) => {
    if (actions.has(name)) return actions.get(name);
    for (const [k, a] of actions) if (k.includes(name)) return a;
    return null;
  };
  // 有动捕版本的人：站着用"呼吸"，说话用"平静说话"（Mixamo，见 tools/build_greylock_cast.sh），比原来的循环自然
  const MOCAP = { idle: 'idle_breathing', talk: 'talk_calm' };
  const mocap = (name) => (MOCAP[name] && actions.has(MOCAP[name]) ? MOCAP[name] : name);
  const idle = exact(mocap('idle')) || find('idle');
  // 走动的几段：按速度从慢到快
  const loco = ['walk', 'jog', 'run'].map((n) => ({ n, v: SPEEDS[n], a: exact(n) })).filter((c) => c.a);
  // 每段一个循环在游戏里走多远（米）：按游戏速度和录制速度的比例拉长，三档步频一致（约 1.3 倍原速播放）
  for (const c of loco) c.stride = c.v * c.a.getClip().duration / (SPEEDS[c.n] / GAIT[c.n]);

  // 头和上身（看向某处时转一点）
  const bones = {};
  model.traverse((o) => { if (o.isBone) bones[o.name.toLowerCase()] = o; });
  const pickBone = (...names) => { for (const n of names) for (const [k, b] of Object.entries(bones)) if (k === n || k.endsWith(n)) return b; return null; };
  // Neutral ankle height and shoe orientation in the scaled character's rest pose.
  // Capture these before the mixer starts; both player variants use their own rig.
  object.updateMatrixWorld(true);
  const standingFeet={};
  for(const side of ['l','r']){
    const foot=bones['foot_'+side];
    if(foot)standingFeet[side]={height:foot.getWorldPosition(new THREE.Vector3()).y,
      rotation:foot.getWorldQuaternion(new THREE.Quaternion())};
  }
  const headBone = pickBone('head');
  const chestBone = pickBone('spine_03', 'spine03', 'chest', 'spine2');
  // 这几段循环动作自带前进位移，而场景代码自己在移动人物：每循环一次人就会被拉回原处。
  // 去掉骨盆的线性漂移（保留步伐里的起伏），让它原地踩步；各关节首尾不接的也一并接平。
  for (const clip of gltf.animations) {
    if (!['box_walk', 'stair_climb'].includes(clip.name)) continue;
    for (const track of clip.tracks) {
      const v = track.values, times = track.times, n = times.length, span = times[n - 1] - times[0] || 1;
      if (/\.position$/i.test(track.name)) {
        const drift = [0, 1, 2].map((i) => v[(n - 1) * 3 + i] - v[i]);
        for (let k = 0; k < n; k++) {
          const f = (times[k] - times[0]) / span;
          for (let i = 0; i < 3; i++) v[k * 3 + i] -= drift[i] * f;
        }
      } else if (/\.quaternion$/i.test(track.name)) {
        // 同理把首尾的转角差摊到整段上，循环接缝处不再跳。
        const q = new THREE.Quaternion(), first = new THREE.Quaternion().fromArray(v, 0);
        const d = new THREE.Quaternion().fromArray(v, (n - 1) * 4).invert().multiply(first), part = new THREE.Quaternion();
        for (let k = 0; k < n; k++) {
          const f = (times[k] - times[0]) / span;
          q.fromArray(v, k * 4).multiply(part.identity().slerp(d, f)).toArray(v, k * 4);
        }
      }
    }
  }
  // 没有动画轨道的骨头：每帧先放回原样，再叠加转头（不然转动会一帧帧累积）
  const tracked =new Set(gltf.animations.flatMap((c) => c.tracks.map((t) => t.name.split('.')[0].toLowerCase())));
  const rest = new Map([headBone, chestBone].filter((b) => b && !tracked.has(b.name.toLowerCase())).map((b) => [b, b.quaternion.clone()]));
  const UP = new THREE.Vector3(0, 1, 0);
  const tmpQ = new THREE.Quaternion();
  const tmpQ2 = new THREE.Quaternion();
  const tmpV = new THREE.Vector3();
  const tmpV2 = new THREE.Vector3();

  let feet;
  const blend=new Map();
  const target = new Map(); // action → 目标权重
  const scrubbed = new Set(); // 时间线在拨的动作（timeScale 为 0）
  const ch = {
    object,
    standingFeet,
    groundFeet(ground,dt,supported=true){
      if(!standingFeet.l||!standingFeet.r)return;
      (feet??=new FootPlant(this)).solve(this,ground,dt,supported);
    },
    transition:null,
    stepChange(moving){
      if(this.shot||this.mode==='scrub')return;
      const name=moving?'walk_start':'walk_stop',a=exact(name);
      if(!a)return;
      // The raw takes include waiting before and after the step. Use
      // the weight transfer and first swing only. The gait keeps its phase.
      this.transition={name,a,age:0,length:moving?.46:.39,at:moving?.59:1.22};
      if(moving)this.phase=.15;
    },
    fightMarks:fightWear?fightStains(model):null,
    setLeftEyeCovered(on){if(eyeDressing)eyeDressing.visible=!!on;},
    setCapVisible(on){if(headwear){headwear.visible=!!on;scalpLimit.value=on?hatBand:1e4;}},
    heading: 0,
    lean: 0,
    pitch: 0,
    speedScale: 1,
    cur: null,
    mode: 'other',
    phase: Math.random(), // 走动的步相（0–1）；每个人起始不同，镇上的人不会齐步走
    locoSpeed: 0,
    look: null,
    lookYaw: 0,
    shot: null,
    // 插播一次性动作（跑着掉头之类）；返回时长（秒），没有这个动作返回 0
    oneShot(name) {
      const a = exact(name);
      if (!a) return 0;
      a.reset();
      a.setLoop(THREE.LoopOnce, 1);
      a.clampWhenFinished = true;
      a.timeScale = 1;
      this.transition=null;
      this.shot = { a, t: 0, d: a.getClip().duration };
      return this.shot.d;
    },
    // 剧情时间线：直接给几段动作的时刻和权重 [[名字, 秒, 权重], ...]，不循环的段停在末帧；
    // 不做平滑过渡，时间线拖到哪一刻、跳过到哪一刻，姿势都对得上。切回 play / locomote 即恢复正常播放。
    pose(list) {
      this.transition=null;
      this.mode = 'scrub'; this.cur = null; this.shot = null;
      for (const a of actions.values()) { target.set(a, 0); a.setEffectiveWeight(0); }
      let total=0;
      for (const [name, t, w = 1] of list) {
        const a = exact(name);
        if (!a || w <= 0) continue;
        const d = a.getClip().duration;
        const sample=THREE.MathUtils.clamp(t,0,d-.0001),previous=target.get(a)||0;
        // Two keys of the same take share a mixer action. Interpolate
        // their time before accumulating their weight, including at a hold.
        a.time=previous?(a.time*previous+sample*w)/(previous+w):sample;
        a.timeScale=0;total+=w;
        a.setEffectiveWeight(previous+w);target.set(a,previous+w);scrubbed.add(a);
      }
      if(total===0&&idle){idle.setEffectiveWeight(1);target.set(idle,1);}
      else if(total>0&&Math.abs(total-1)>.0001){
        // A missing optional clip must never blend the bind pose into a take.
        for(const [a,w] of target)if(w>0){target.set(a,w/total);a.setEffectiveWeight(w/total);}
      }
    },
    clipLength(name) { return exact(name)?.getClip().duration || 0; },
    // 外面做好的一段动作（例如 Blender 里专门做的表演），按名字加进来，之后用 pose() 播
    addClip(clip) {
      const n = clip.name.toLowerCase();
      if (actions.has(n)) return;
      const a = mixer.clipAction(clip);
      a.enabled = true; a.setEffectiveWeight(0); a.play();
      actions.set(n, a);
    },
    play(name, immediate = false) {
      if (this.mode === 'scrub') { for (const a of scrubbed) a.timeScale = 1; scrubbed.clear(); immediate = true; }
      if(immediate)this.transition=null;
      else if(this.cur==='idle'&&name==='walk')this.stepChange(true);
      else if(this.cur==='walk'&&name==='idle')this.stepChange(false);
      else if(name!=='walk'&&name!=='idle')this.transition=null;
      this.mode = 'other';
      if (name === this.cur && !immediate) return;
      this.cur = name;
      const next = exact(mocap(name)) || find(name) || idle;
      for (const a of actions.values()) {
        const weight = a === next ? 1 : 0;
        target.set(a, weight);
        if (immediate) a.setEffectiveWeight(weight);
      }
      // 其他人的走 / 跑各自错开起步的位置
      if (next && (name === 'walk' || name === 'run' || name === 'carrywalk' || mocap(name) !== name)) next.time = this.phase * next.getClip().duration;
    },
    // 按速度走动（玩家用）
    locomote(v) {
      if (this.mode === 'scrub') { for (const a of scrubbed) a.timeScale = 1; scrubbed.clear(); }
      if((this.locoSpeed>.15)!==(v>.15))this.stepChange(v>.15);
      this.mode = 'loco';
      this.cur = v < 0.15 ? 'idle' : v < (SPEEDS.walk + SPEEDS.jog) / 2 ? 'walk' : v < (SPEEDS.jog + SPEEDS.run) / 2 ? 'jog' : 'run';
      this.locoSpeed = v;
    },
    lookAt(p) { this.look = p ? (this.look || new THREE.Vector3()).copy(p) : null; },
    update(dt) {
      feet?.ik.reset();
      if (this.mode === 'loco' && loco.length) {
        const v = this.locoSpeed;
        // 走动几段的权重：在相邻两段之间按速度线性分配
        const ws=blend;ws.clear();
        if (v <= loco[0].v) ws.set(loco[0], 1);
        else if (v >= loco[loco.length - 1].v) ws.set(loco[loco.length - 1], 1);
        else for (let i = 0; i < loco.length - 1; i++) {
          const A = loco[i], B = loco[i + 1];
          if (v >= A.v && v <= B.v) { const k = (v - A.v) / (B.v - A.v); ws.set(A, 1 - k); ws.set(B, k); }
        }
        const moving = Math.min(1, v / 0.6); // 很慢时混进 idle
        for (const a of actions.values()) target.set(a, 0);
        for (const [c, w] of ws) target.set(c.a, w * moving);
        if (idle) target.set(idle, 1 - moving);
        // 步相：按混合后的步长推进；各段都对到同一个步相上
        let stride = 0;
        for (const [c, w] of ws) stride += c.stride * w;
        if (stride > 0 && v > 0.05) this.phase = (this.phase + (v * dt) / stride) % 1;
        for (const c of loco) { c.a.timeScale = 0; c.a.time = this.phase * c.a.getClip().duration; }
      } else if (this.mode !== 'scrub') {
        for (const c of loco) c.a.timeScale = this.cur === c.n ? this.speedScale : 1;
        const carry = find('carrywalk');
        if (carry && this.cur === 'carrywalk') carry.timeScale = this.speedScale;
      }
      // 插播的一次性动作：盖过其他动作，快结束时淡回去
      let fade = W_FADE;
      if (this.shot) {
        const sh = this.shot;
        sh.t += dt;
        if (sh.t >= sh.d - 0.12) this.shot = null;
        else { for (const a of actions.values()) target.set(a, a === sh.a ? 1 : 0); fade = 0.1; }
      }
      // 权重平滑过渡
      const take=this.transition;
      let layer=0;
      if(take){
        take.age+=dt;
        const u=Math.min(1,take.age/take.length);
        layer=.82*THREE.MathUtils.smoothstep(u,0,.24)*(1-THREE.MathUtils.smoothstep(u,.52,1));
        take.a.timeScale=0;take.a.time=take.at+u*.68;
        fade=.067;
        if(u===1)this.transition=null;
      }
      const k = 1-Math.exp(-dt/fade);
      for (const a of actions.values()) {
        const t=(target.get(a)??0)*(1-layer)+(take?.a===a?layer:0);
        const w = a.getEffectiveWeight();
        if (w !== t) {
          // Let fully faded actions stop sampling their bone tracks.
          a.setEffectiveWeight(Math.abs(t - w) < .0001 ? t : w + (t - w) * k);
        }
      }
      // three 只在动画算出的值和上一帧不同时才写骨头。姿势停住（同一段同一时刻）时它不写，
      // 之后叠加的转头、IK、平滑就会在上一帧结果上一帧帧累积，头和上身越拧越歪。
      // 把上一帧的累加区作废，逼它每帧把动画值写回去。
      // 用一个不可能出现的有限值，不用 NaN：这一帧没有动作给权重的骨头，three 会按 x*0+原值 混回静止姿势，
      // NaN*0 仍是 NaN，头骨等会整根变成 NaN（人物没头、镜头构图算不出来变黑屏）。
      const prevAccu = mixer._accuIndex;
      for (const b of mixer._bindings) { const s = b.valueSize, o = s * (1 + prevAccu); b.buffer.fill(STALE, o, o + s); }
      mixer.update(dt);
      this.appearance?.update();
      object.rotation.y = this.heading;
      object.rotation.z = -this.lean;
      object.rotation.x = this.pitch;

      // 看向某处：上身转三成、头转七成，最多各 ±60°（绕竖直轴，在动画之后叠加）
      let want = 0;
      if (this.look && headBone) {
        const hp = headBone.getWorldPosition(tmpV);
        const d = tmpV2.copy(this.look).sub(hp).setY(0);
        if (d.lengthSq() > 0.04 && d.lengthSq() < 64) {
          const fwdYaw = this.heading; // 身体朝向（0 = -Z）
          const dirYaw = Math.atan2(-d.x, -d.z);
          let a = Math.atan2(Math.sin(dirYaw - fwdYaw), Math.cos(dirYaw - fwdYaw));
          if (Math.abs(a) < 1.9) want = Math.max(-1.05, Math.min(1.05, a));
        }
      }
      this.lookYaw += (want - this.lookYaw) * Math.min(1, dt * 4);
      for (const [b, q] of rest) b.quaternion.copy(q);
      if (Math.abs(this.lookYaw) > 0.002) {
        const turn = (bone, amount) => {
          if (!bone || !bone.parent) return;
          const worldQ = bone.getWorldQuaternion(tmpQ);
          const delta = tmpQ2.setFromAxisAngle(UP, amount);
          worldQ.premultiply(delta);
          const parentQ = bone.parent.getWorldQuaternion(delta).invert();
          bone.quaternion.copy(parentQ.multiply(worldQ));
        };
        turn(chestBone, this.lookYaw * 0.3);
        turn(headBone, this.lookYaw * 0.7);
      }
    }
  };
  ch.play('idle', true);
  ch.update(0);
  if(world?.foundry&&/\/rb_(?:work|suit)_/.test(url))dressCast(model,world.qualityName);
  costume?.(ch);
  if(!stage&&world&&lookName()==='foundry')ch.townBounce=applyCharacterBounce(model);
  const detailId=characterDetailId(url);
  if(detailId){
    ch.appearance=characterAppearance(ch,detailId,url,{world,role,stage,initialDistance,viewCamera});
    await ch.appearance.ready;
  }
  trackPose(ch);
  return ch;
}
