// 房子装扮（风格化版，2026-11-28）：地图合并之前调用（loader.js 的 dress 选项）。
//
//   1. 每栋房子自己的墙色和点缀色（门、百叶窗这些刷漆的木头）：一排房子不再是同一个米白 / 同一个浅蓝。
//      做法：复制这栋房子的墙材质，在 userData.paintColor 里记下颜色，stylize.js 上色时用它。
//   2. 光秃秃的墙面补上窗户：白色窗框 + 十字窗棂 + 窗台，有的带百叶窗、有的窗台下挂花箱。
//      先看这面墙上已经有什么（门、窗、管子、雨棚……这些是别的材质的顶点），有东西的地方不放。
//      所有补上的零件合成一个网格（顶点色），只多一次绘制。
//
// 只处理没有旋转的 "House / xxx"（地图里大多数房子）；斜着放的那几栋（Bend …）不动。

import * as THREE from 'three';
import {stylizedOn} from './realism.js';

const WALLS = ['#f3e8d2', '#f2dc9b', '#efc4b0', '#c9d8b6', '#a9cdd6', '#f7f4ee', '#e9b98f', '#d7c6e0'];
const BRICKS = ['#ad755e','#a96655','#af7e60','#a36e56','#b17a61','#91695c','#b58569','#9d6757'];
const ACCENTS = ['#3f7f8c', '#6d8f4e', '#b8583f', '#2f5878', '#d9a441', '#4f97a6'];
const TRIM = new THREE.Color('#f4efe4');
const GLASS = new THREE.Color('#34505b');
const SILL = new THREE.Color('#d9d0bf');
const LEAF = new THREE.Color('#5d8f3c');
const FLOWERS = ['#e0574a', '#f2c84b', '#f4f0f6', '#d77aa8'].map((c) => new THREE.Color(c));

function hash(s) {
  let h = 2166136261;
  for (let i = 0; i < s.length; i++) { h ^= s.charCodeAt(i); h = Math.imul(h, 16777619); }
  return h >>> 0;
}
function rng(seed) {
  let s = seed || 1;
  return () => ((s = Math.imul(s ^ (s >>> 15), 2246822507) ^ Math.imul(s ^ (s >>> 13), 3266489909)) >>> 0) / 4294967296;
}

// 一个盒子（世界坐标、轴对齐），带顶点色
function box(parts, color, cx, cy, cz, sx, sy, sz) {
  parts.push({color,cx,cy,cz,sx,sy,sz});
}

// 在一面墙上放一扇窗。墙的朝向：axis = 'x' 或 'z'，sign = ±1（朝外的方向），plane = 墙面坐标，u = 沿墙的位置
function addWindow(parts, r, { axis, sign, plane, u, y, accent, shutters, flowers }) {
  const W = 0.95, H = 1.2, T = 0.08, D = 0.07;
  // 把"沿墙 u / 离墙 d"换成世界坐标的盒子
  const put = (color, du, dy, dd, su, sy, sd) => {
    const out = plane + sign * dd;
    if (axis === 'z') box(parts, color, u + du, y + dy, out, su, sy, sd);
    else box(parts, color, out, y + dy, u + du, sd, sy, su);
  };
  put(GLASS, 0, 0, 0.012, W - T, H - T, 0.02);                       // 玻璃（贴在墙上）
  put(TRIM, 0, H / 2, D / 2, W + T, T, D);                           // 上框
  put(TRIM, 0, -H / 2, D / 2, W + T, T, D);                          // 下框
  put(TRIM, -W / 2, 0, D / 2, T, H, D);                              // 左框
  put(TRIM, W / 2, 0, D / 2, T, H, D);                               // 右框
  put(TRIM, 0, 0.12, D / 2, T * 0.6, H - T, D * 0.7);                // 竖棂
  put(TRIM, 0, 0.12, D / 2, W - T, T * 0.6, D * 0.7);                // 横棂
  put(SILL, 0, -H / 2 - 0.05, 0.08, W + 0.22, 0.07, 0.16);           // 窗台
  if (shutters) {
    for (const s of [-1, 1]) {
      put(accent, s * (W / 2 + 0.29), 0, 0.03, 0.48, H + 0.04, 0.04);
      // 百叶板中间一块深一点的嵌板（比画一条条横线省很多三角形，手机上要紧）
      put(accent.clone().multiplyScalar(0.78), s * (W / 2 + 0.29), 0, 0.052, 0.34, H - 0.2, 0.01);
    }
  }
  if (flowers) {
    put(accent, 0, -H / 2 - 0.22, 0.16, W, 0.2, 0.2);                // 花箱
    put(LEAF, 0, -H / 2 - 0.07, 0.16, W - 0.06, 0.14, 0.18);          // 叶子
    for (let k = 0; k < 4; k++) {
      const c = FLOWERS[Math.floor(r() * FLOWERS.length)];
      put(c, (k / 3 - 0.5) * (W - 0.2), -H / 2 + 0.02 + r() * 0.05, 0.12 + r() * 0.1, 0.12, 0.09, 0.11);
    }
  }
}

const ray = new THREE.Raycaster();
const rayO = new THREE.Vector3(), rayD = new THREE.Vector3();
function solid(s, u, y, wallMeshes) {
  for (const [du, dy] of [[0, 0], [-1.0, -0.65], [1.0, -0.65], [-1.0, 0.65], [1.0, 0.65], [0, -0.65], [0, 0.65]]) {
    if (s.axis === 'z') { rayO.set(u + du, y + dy, s.plane + s.sign * 0.6); rayD.set(0, 0, -s.sign); }
    else { rayO.set(s.plane + s.sign * 0.6, y + dy, u + du); rayD.set(-s.sign, 0, 0); }
    ray.set(rayO, rayD);
    ray.far = 0.9;
    if (!ray.intersectObjects(wallMeshes, false).length) return false;
  }
  return true;
}

export function dressHouses(root) {
  const usePalette=stylizedOn();
  root.updateMatrixWorld(true);
  const houses = new Map(); // 组名 → 网格
  root.traverse((o) => {
    if (!o.isMesh) return;
    const g = /^House__/.test(o.parent?.name || '') ? o.parent : /^House__/.test(o.name) ? o : null;
    if (!g) return;
    if (!houses.has(g)) houses.set(g, []);
    houses.get(g).push(o);
  });

  const windows = [];
  root.traverse((o) => { if (/^win_/.test(o.name)) windows.push(o.getWorldPosition(new THREE.Vector3())); });

  const parts = [],ranges=[];
  const v = new THREE.Vector3();
  const q = new THREE.Quaternion();
  let painted = 0, added = 0;
  for (const [group, meshes] of houses) {
    const seed = hash(group.name);
    const r = rng(seed);
    const palette=meshes.some(m=>m.material?.userData.greylockBrick)?BRICKS:WALLS;
    const wall = new THREE.Color(palette[seed % palette.length]);
    const accent = new THREE.Color(ACCENTS[(seed >>> 8) % ACCENTS.length]);

    // 1. 颜色
    let wallBox = null;
    const wallMeshes = [];
    for (const m of meshes) {
      const mats = [].concat(m.material);
      const next = mats.map((mat) => {
        if (!mat) return mat;
        if (/plaster_wall/.test(mat.name)) {
          wallBox = new THREE.Box3().setFromObject(m);
          wallMeshes.push(m);
          if(!usePalette)return mat;
          const c = mat.clone(); c.userData.paintColor = '#' + wall.getHexString(); painted++;
          return c;
        }
        if (usePalette&&/wood_painted/.test(mat.name)) { const c = mat.clone(); c.userData.paintColor = '#' + accent.getHexString(); return c; }
        return mat;
      });
      m.material = Array.isArray(m.material) ? next : next[0];
    }

    // 2. 补窗户：只处理没旋转的房子
    group.getWorldQuaternion(q);
    if (!wallBox || Math.abs(q.y) > 0.01 || Math.abs(q.x) > 0.01) continue;
    const top = wallBox.max.y;
    const floors = [1.55];
    if (top - wallBox.min.y > 4.3) floors.push(3.65);

    // 这面墙附近已经有的东西（别的材质的顶点 + 会亮的窗户），按沿墙 0.25 米一格记下来
    const sides = [
      { axis: 'z', sign: 1, plane: wallBox.max.z, a: wallBox.min.x, b: wallBox.max.x },
      { axis: 'z', sign: -1, plane: wallBox.min.z, a: wallBox.min.x, b: wallBox.max.x },
      { axis: 'x', sign: 1, plane: wallBox.max.x, a: wallBox.min.z, b: wallBox.max.z },
      { axis: 'x', sign: -1, plane: wallBox.min.x, a: wallBox.min.z, b: wallBox.max.z }
    ];
    for (const s of sides) s.busy = floors.map(() => new Uint8Array(Math.ceil((s.b - s.a) / 0.25) + 1));
    const mark = (p) => {
      for (const s of sides) {
        const off = s.axis === 'z' ? p.z - s.plane : p.x - s.plane;
        if (off * s.sign < -0.15 || off * s.sign > 1.2) continue;     // 不在这面墙外侧附近
        const u = s.axis === 'z' ? p.x : p.z;
        if (u < s.a - 0.2 || u > s.b + 0.2) continue;
        floors.forEach((fy, fi) => {
          if (Math.abs(p.y - fy) > 1.05) return;
          const i = Math.round((u - s.a) / 0.25);
          if (i >= 0 && i < s.busy[fi].length) s.busy[fi][i] = 1;
        });
      }
    };
    for (const m of meshes) {
      const mats = [].concat(m.material);
      const geo = m.geometry;
      const pos = geo.attributes.position;
      const groups = geo.groups.length ? geo.groups : [{ start: 0, count: (geo.index || pos).count, materialIndex: 0 }];
      for (const gr of groups) {
        const mat = mats[gr.materialIndex] || mats[0];
        if (!mat || /plaster_wall|roof_tile|stone_pave|brick_wall/.test(mat.name)) continue;
        for (let k = gr.start; k < gr.start + gr.count; k++) {
          const idx = geo.index ? geo.index.getX(k) : k;
          mark(v.fromBufferAttribute(pos, idx).applyMatrix4(m.matrixWorld));
        }
      }
    }
    for (const w of windows) mark(w);

    for (const s of sides) {
      const start=parts.length;
      const len = s.b - s.a;
      const n = Math.floor((len - 0.8) / 2.3);
      if (n < 1) continue;
      const step = len / (n + 1);
      floors.forEach((fy, fi) => {
        for (let k = 1; k <= n; k++) {
          const u = s.a + step * k;
          // 窗户 + 百叶窗大约占 ±1 米：这一段都空着才放
          const i0 = Math.max(0, Math.floor((u - 1.05 - s.a) / 0.25)), i1 = Math.min(s.busy[fi].length - 1, Math.ceil((u + 1.05 - s.a) / 0.25));
          let free = true;
          for (let i = i0; i <= i1; i++) if (s.busy[fi][i]) { free = false; break; }
          if (!free) continue;
          // 墙上有洞（车库门、拱门）的地方不放：从外面往墙上打几条射线，都要打到墙
          if (!solid(s, u, fy, wallMeshes)) continue;
          addWindow(parts, r, { axis: s.axis, sign: s.sign, plane: s.plane, u, y: fy, accent, shutters: r() < 0.65, flowers: fi === 0 ? r() < 0.25 : r() < 0.4 });
          added++;
        }
      });
      if(parts.length>start){
        const bounds=new THREE.Box3();
        for(let i=start;i<parts.length;i++){
          const {cx,cy,cz,sx,sy,sz}=parts[i];
          bounds.expandByPoint(v.set(cx-sx*.5,cy-sy*.5,cz-sz*.5));
          bounds.expandByPoint(v.set(cx+sx*.5,cy+sy*.5,cz+sz*.5));
        }
        ranges.push({start,end:parts.length,sphere:bounds.getBoundingSphere(new THREE.Sphere())});
      }
    }
  }

  console.log(`[房子装扮] ${houses.size} 栋：换色 ${painted} 处，补窗 ${added} 扇`);
  if (parts.length) {
    const mesh=new THREE.InstancedMesh(new THREE.BoxGeometry(),new THREE.MeshStandardMaterial({
      name:'dress_trim',roughness:.9,metalness:0,envMapIntensity:.3
    }),parts.length);
    const matrix=new THREE.Matrix4();
    for(let i=0;i<parts.length;i++){
      const {cx,cy,cz,sx,sy,sz,color}=parts[i];
      mesh.setMatrixAt(i,matrix.makeScale(sx,sy,sz).setPosition(cx,cy,cz));
      mesh.setColorAt(i,color);
    }
    mesh.instanceMatrix.setUsage(THREE.DynamicDrawUsage);mesh.instanceColor.setUsage(THREE.DynamicDrawUsage);
    mesh.computeBoundingSphere();
    mesh.name = 'dyn_house_dress'; // dyn_：不合并、不当地面
    mesh.castShadow = false;
    mesh.receiveShadow = true;
    root.add(mesh);
    return {mesh,ranges};
  }
}
