// 地形高度：从上往下打一条射线，找到脚下第一个可走的面。
// 返回地面高度 y、坡面法线的 y 分量 ny 和命中的材质名 material；脚下没有可走的面时返回 null。
// 只对 walkables（合并后的静态网格）检测，水面等不在其中。

import * as THREE from 'three';
import { WalkableGrid } from './walkable_grid.js';

// Hundreds of shoreline fittings are projected onto the same rigid meshes
// during loading. Index those triangles once and keep the full vertical span.
export function staticFloorHeight(meshes, top, fallback) {
  const grid=new WalkableGrid(meshes);
  const bounds=new THREE.Box3();
  for(const mesh of meshes)bounds.expandByObject(mesh);
  const ray=new THREE.Raycaster(new THREE.Vector3(),new THREE.Vector3(0,-1,0),
    0,Math.max(1,top-bounds.min.y+1));
  return (x,z)=>{
    ray.ray.origin.set(x,top,z);
    return grid.firstHit(ray)?.point.y??fallback;
  };
}

export class Ground {
  constructor(meshes, { staticMap = false } = {}) {
    this.meshes = meshes;
    this.grid = staticMap ? new WalkableGrid(meshes) : null;
    this.extraMeshes = new Set();
    this.ray = new THREE.Raycaster();
    this.origin = new THREE.Vector3();
    this.down = new THREE.Vector3(0, -1, 0);
    this.normal = new THREE.Vector3();
    this.nm = new THREE.Matrix3();
  }

  firstHit(ray) {
    let hit=this.grid ? this.grid.firstHit(ray) : ray.intersectObjects(this.meshes,false)[0];
    for(const obj of this.extraMeshes){
      const extra=ray.intersectObject(obj,false)[0];
      if(extra&&(!hit||extra.distance<hit.distance))hit=extra;
    }
    return hit;
  }

  probe(x, z, fromY, maxDepth = 60) {
    this.ray.set(this.origin.set(x, fromY, z), this.down);
    this.ray.far = maxDepth;
    const hit = this.firstHit(this.ray);
    if (!hit) return null;
    let ny = 1;
    if (hit.face) {
      this.normal.copy(hit.face.normal).applyMatrix3(this.nm.getNormalMatrix(hit.object.matrixWorld)).normalize();
      ny = Math.abs(this.normal.y);
    }
    const material=Array.isArray(hit.object.material) ? hit.object.material[hit.face?.materialIndex ?? 0] : hit.object.material;
    return { y: hit.point.y, ny, material:material?.name || '' };
  }

  // 水平方向有没有墙：在膝、腰、头三个高度朝移动方向各打一条短射线。
  // 用来挡住比人还高的墙面（高台侧面、悬崖），这些地方从上往下的射线看不到。
  wall(x, y, z, dx, dz, dist, heights = [0.5, 1.0, 1.55]) {
    const len = Math.hypot(dx, dz);
    if (!len) return false;
    this.dir = this.dir || new THREE.Vector3();
    this.dir.set(dx / len, 0, dz / len);
    this.ray.far = dist;
    for (const h of heights) {
      this.ray.set(this.origin.set(x, y + h, z), this.dir);
      if (this.firstHit(this.ray)) return true;
    }
    return false;
  }
}
