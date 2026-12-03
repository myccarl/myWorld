// Scanned coastal rocks. The field uses the old scrub footprints; offshore
// rocks follow the shoreline and supply the rowboat's obstacle bounds.
import * as THREE from 'three';
import { GLTFLoader } from 'three/addons/loaders/GLTFLoader.js';
import { MeshoptDecoder } from 'three/addons/libs/meshopt_decoder.module.js';

import { landscapeComponents } from './trees.js';

const FILES = ['rock_09', 'rock_moss_set_01', 'rock_moss_set_02'];
const COUNT = { high: 70, medium: 45, low: 20 };

export async function addRocks({ world, map, ocean, instanceView }) {
  if (!ocean || !ocean.shore) return null;
  const S = ocean.shore;
  const loader = new GLTFLoader().setMeshoptDecoder(MeshoptDecoder);
  const libraries = await Promise.all(FILES.map(f => loader.loadAsync(`assets/veg/${f}.glb`)));
  // Each node in the moss libraries is one scan. Their scene transforms lay
  // them out in a catalogue grid, which should never appear in the landscape.
  const models = [];
  for (const library of libraries) {
    library.scene.updateMatrixWorld(true);
    library.scene.traverse(mesh => {
      if (!mesh.isMesh) return;
      const geo = mesh.geometry.clone().applyMatrix4(mesh.matrixWorld);
      geo.computeBoundingBox();
      const box = geo.boundingBox, centre = box.getCenter(new THREE.Vector3());
      const size = box.getSize(new THREE.Vector3());
      geo.translate(-centre.x, -box.min.y, -centre.z);
      models.push({geo, mat:mesh.material, width:Math.max(size.x,size.z), height:size.y});
    });
  }

  // 候选点：海里（没有地面）且离岸 0.3–5 米
  const avoid = [];
  for (const m of [map.anchors.hotspots, map.anchors.spawns, map.anchors.npcs, map.anchors.sits]) for (const o of m.values()) avoid.push(o.getWorldPosition(new THREE.Vector3()));
  const zones = [...map.anchors.zones.values()];
  let seed = 9001;
  const rnd = () => { seed = (seed * 16807) % 2147483647; return seed / 2147483647; };
  const want = COUNT[world.qualityName] || COUNT.medium;
  const spots = [];
  for (let tries = 0; tries < want * 400 && spots.length < want; tries++) {
    const ix = Math.floor(rnd() * S.W), iy = Math.floor(rnd() * S.H);
    const i = (iy * S.W + ix) * 4;
    if (S.px[i] > 0) continue;                                   // 有地面（陆地 / 码头）
    const dist = S.px[i + 1] / 255 * 25;
    if (dist < 0.2 || dist > 3.5) continue;
    const x = S.minX + (ix + 0.5) / S.W * S.sx;
    const z = S.minZ + (1 - (iy + 0.5) / S.H) * S.sz;           // 第 0 行在画面最下面（maxZ）
    const p = new THREE.Vector3(x, S.level, z);
    if (avoid.some((a) => Math.hypot(a.x - x, a.z - z) < 9)) continue;
    if (zones.some((b) => b.distanceToPoint(p) < 6)) continue;
    if (map.anchors.colliders.some((b) => b.distanceToPoint(p) < 12)) continue; // 离房子、码头远一点（港口里不放）
    if (spots.some((s) => Math.hypot(s.p.x - x, s.p.z - z) < 4)) continue;
    spots.push({ p, model: Math.floor(rnd() * models.length), size: 1.5 + rnd() * rnd() * 4.0, rot: rnd() * Math.PI * 2, sink: 0.08 + rnd() * 0.25 });
  }
  const m4 = new THREE.Matrix4(), q = new THREE.Quaternion(), sc = new THREE.Vector3(), up = new THREE.Vector3(0, 1, 0);
  // A boat needs a clear run between open water and the net-mending beach,
  // including the rotated bounding radius of each scan and the oar clearance.
  const reefs=spots.filter(({p,size})=>{
    if(ocean.canal)return false; // Freight channels are dredged; the separate slag bank remains walkable.
    const nearestZ=THREE.MathUtils.clamp(p.z,40,53);
    return Math.hypot(p.x+26.7,p.z-nearestZ)>2.15+.72*size;
  });
  ocean.markRockEdges(reefs);
  seed = 13781; // Field silhouettes and collisions stay identical at every quality.
  const land = [];
  for (const mesh of map.anchors.oldUndergrowth) {
    for (const c of landscapeComponents(mesh)) {
      if (c.height < .48 || c.width < .82) continue;
      const scale = .58 + rnd() * .35;
      land.push({p:c.base, size:c.width * scale, rot:rnd()*Math.PI*2,
        model:land.length%4===0 ? 0 : 1+Math.floor(rnd()*(models.length-1)), sink:.10+rnd()*.20});
    }
  }
  const meshes = [];
  for (const [mi, model] of models.entries()) {
    for (const [field, placements] of [[false,reefs],[true,land]]) {
      const list = placements.filter(s => s.model === mi);
      if (!list.length) continue;
      const im = new THREE.InstancedMesh(model.geo, model.mat, list.length);
      const ranges=[];
      list.forEach((s,i) => {
        const k=s.size/model.width;
        sc.set(k,k*(field ? .72 : .91),k);
        const pos=s.p.clone();
        // Old fishing bay: broad reef shoulders mostly under the water. Keep
        // the mesh base below the trough so the cut underside never shows.
        if(!field&&pos.x>-82&&pos.x<24&&pos.z>36&&pos.z<60){
          sc.y*=.73;
          pos.y-=.23+model.height*sc.y*.30;
        }
        pos.y-=model.height*sc.y*s.sink;
        q.setFromAxisAngle(up,s.rot);
        im.setMatrixAt(i,m4.compose(pos,q,sc));
        if(field && instanceView && list.length>1){
          if(!model.geo.boundingSphere)model.geo.computeBoundingSphere();
          ranges.push({start:i,end:i+1,sphere:model.geo.boundingSphere.clone().applyMatrix4(m4)});
        }
        if (field && model.height*sc.y*(1-s.sink)>.28) {
          const box=model.geo.boundingBox.clone().applyMatrix4(m4);
          const centre=box.getCenter(new THREE.Vector3());
          const size=box.getSize(new THREE.Vector3()).multiply(new THREE.Vector3(.61,.94,.61));
          map.anchors.colliders.push(new THREE.Box3().setFromCenterAndSize(centre,size));
        }
      });
      im.computeBoundingSphere();
      if(ranges.length){im.instanceMatrix.setUsage(THREE.DynamicDrawUsage);instanceView.add(im,ranges);}
      im.receiveShadow=true;
      im.name=(field?'field_rocks_':'rocks_')+mi;
      world.scene.add(im);
      if (!field) meshes.push(im); // Only offshore scans obstruct the hull.
    }
  }
  return {count:reefs.length, landCount:land.length, meshes};
}
