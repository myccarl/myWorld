import {FoliageView} from './foliage_batches.js';
import { harbourVerge } from './harbour_verge.js';
// 草地（R4）：山坡上成片的草，随风摆动。
//
//   - 只种在地图里材质叫 grass_ground / grass_distant_hills 的表面上（路、沙滩、石头上不会长草），太陡的坡不种。
//   - 每一丛是 8 根真的草叶（细长的三角形条，根部暗绿、叶尖偏黄的灰绿），不是贴图面片；大小、朝向、颜色随机。
//   - 草丛按 16 米一格分块，只画镜头附近的（高 32 米、中 24 米、低 16 米），远处渐渐变矮消失（远处地面本身是草地贴图）。
//   - 风：跟着 props 的风力（平时轻轻摆，傍晚大一点，风暴时被吹得东倒西歪），叶尖摆得最多。
//   - 走过去不会挡路（不参与碰撞）；投不投影：不投（省性能），但接受阴影。

import * as THREE from 'three';
import { GRASS_COLORS } from './stylize.js';

const CELL = 16;

// 从正上方看下去，哪里最上面一层是草地（草地表面常常一直铺到路面和房子底下，只看材质会长到路上）。
// 返回 isGrass(p)：这个点从上往下看第一层是不是草。只拍一次，树也用它。
export function bakeTopMask(world,walkables) {
  const box = new THREE.Box3();
  for (const m of walkables) box.expandByObject(m);
  const minX = box.min.x, minZ = box.min.z, sx = box.max.x - box.min.x, sz = box.max.z - box.min.z;
  const W = 2048, H = Math.max(64, Math.round(W * sz / sx));
  const rt = new THREE.WebGLRenderTarget(W, H, { depthBuffer: true });
  const cam = new THREE.OrthographicCamera(-sx / 2, sx / 2, sz / 2, -sz / 2, 0.1, 600);
  cam.position.set(minX + sx / 2, box.max.y + 50, minZ + sz / 2);
  cam.up.set(0, 0, -1);
  cam.lookAt(minX + sx / 2, 0, minZ + sz / 2);
  cam.layers.set(6);
  const white = new THREE.MeshBasicMaterial({ color: 0xffffff, side: THREE.DoubleSide });
  const black = new THREE.MeshBasicMaterial({ color: 0x000000, side: THREE.DoubleSide });
  const saved = [];
  for (const m of walkables) {
    saved.push([m, m.material]);
    m.material = /grass_ground|grass_distant_hills/.test((m.material && m.material.name) || '') ? white : black;
    m.layers.enable(6);
  }
  const r = world.renderer, scene = world.scene;
  const prevBg = scene.background, prevFog = scene.fog, prevRT = r.getRenderTarget();
  const clear = r.getClearColor(new THREE.Color()), clearA = r.getClearAlpha();
  const tm = r.toneMapping;
  scene.background = null; scene.fog = null; r.toneMapping = THREE.NoToneMapping;
  r.setClearColor(0x000000, 1);
  r.setRenderTarget(rt); r.clear(); r.render(scene, cam);
  const px = new Uint8Array(W * H * 4);
  r.readRenderTargetPixels(rt, 0, 0, W, H, px);
  r.setRenderTarget(prevRT); r.setClearColor(clear, clearA); r.toneMapping = tm;
  scene.background = prevBg; scene.fog = prevFog;
  for (const [m, mat] of saved) { m.material = mat; m.layers.disable(6); }
  rt.dispose(); white.dispose(); black.dispose();
  return {W,H,minX,minZ,sx,sz,px};
}

export function makeTopMask(world,walkables,baked=null){
  const {W,H,minX,minZ,sx,sz,px,bits}=baked||bakeTopMask(world,walkables);
  // 画面最上面一行 = minZ（镜头 up 朝 -Z），读回来的第 0 行是画面最下面
  return (p) => {
    const u = (p.x - minX) / sx, v = (p.z - minZ) / sz;
    if (u < 0 || v < 0 || u >= 1 || v >= 1) return false;
    const ix = Math.floor(u * W), iy = H - 1 - Math.floor(v * H);
    const i=iy*W+ix;
    return bits ? (bits[i>>3] & (1<<(i&7)))!==0 : px[i*4]>128;
  };
}
const SETTINGS = {
  // density：每平方米几丛；near：这个距离内画全部，之外只画三分之一（越远越稀）
  high:   { density: 5.0, range: 32, near: 14, cap: 160000 },
  medium: { density: 2.4, range: 22, near: 9, cap: 80000 },
  low:    { density: 1.4, range: 16, near: 8, cap: 40000 }
};

// Every close tuft has all eight blades. Its three broader leaves persist
// in the midground. The five fine leaves taper out before they turn subpixel.
function tuftGeometry(detail) {
  const pos=[],uv=[],idx=[];
  let seed=7;
  const rnd=()=>{seed=seed*16807%2147483647;return seed/2147483647;};
  for(let b=0;b<8;b++){
    const ang=b/8*Math.PI*2+rnd()*.8,r=.03+rnd()*.12,h=.22+rnd()*.3;
    const wide=b===0||b===3||b===6;
    const w=(.012+rnd()*.009)*(wide?1.48:.93),lean=.08+rnd()*.12;
    if(wide===detail)continue;
    const dx=Math.cos(ang),dz=Math.sin(ang),ox=dx*r,oz=dz*r,base=pos.length/3;
    for(const t of [0,.55]){
      const cx=ox+dx*lean*t*t,cz=oz+dz*lean*t*t,width=w*(1-.70*t);
      pos.push(cx+dz*width,h*t,cz-dx*width,cx-dz*width,h*t,cz+dx*width);
      uv.push(0,t,1,t);
    }
    pos.push(ox+dx*lean,h,oz+dz*lean);uv.push(.5,1);
    idx.push(base,base+1,base+2,base+1,base+3,base+2,base+2,base+3,base+4);
  }
  const g=new THREE.BufferGeometry();
  g.setAttribute('position',new THREE.Float32BufferAttribute(pos,3));g.setAttribute('uv',new THREE.Float32BufferAttribute(uv,2));
  g.setAttribute('leafLayer',new THREE.Float32BufferAttribute(new Float32Array(pos.length/3).fill(detail?1:0),1));
  g.setIndex(idx);g.computeVertexNormals();return g;
}

function writeTuft(batch,dest,cell,i,rank){
  const id=cell.firstId+i;
  if(batch.ids[dest]===id)return;
  batch.ids[dest]=id;
  if(batch.firstChanged===-1)batch.firstChanged=dest;
  batch.lastChanged=dest;
  const matrix=batch.mesh.instanceMatrix.array,colors=batch.mesh.instanceColor.array;
  for(let k=0;k<16;k++)matrix[dest*16+k]=cell.matrices[i*16+k];
  for(let k=0;k<3;k++)colors[dest*3+k]=cell.colors[i*3+k];
  batch.ranks.array[dest]=rank;
}

function uploadChanged(attribute,first,last){
  // A render can be skipped between two visibility updates. Keep any range
  // the renderer has not consumed yet, including changes outside this batch's
  // new visible prefix.
  let start=first*attribute.itemSize,end=(last+1)*attribute.itemSize;
  for(const range of attribute.updateRanges){
    start=Math.min(start,range.start);end=Math.max(end,range.start+range.count);
  }
  attribute.clearUpdateRanges();attribute.addUpdateRange(start,end-start);attribute.needsUpdate=true;
}

export class Grass {
  constructor({ world, walkables, props, isGrass }) {
    this.world = world;
    this.isGrass = isGrass || null;
    this.props = props;
    const cfg = SETTINGS[world.qualityName] || SETTINGS.medium;
    this.range = cfg.range;
    this.nearR = cfg.near;
    this.cap = cfg.cap;
    this.farDiv = world.qualityName === 'high' ? 3 : 4; // 远处画几分之一
    this.uniforms = { uTime: { value: 0 }, uWind: { value: 0.3 }, uCam: { value: new THREE.Vector3() }, uRange: { value: cfg.range } };
    this.uniforms.uClearPatch = { value: new THREE.Vector4(0,0,-1,-1) };
    // 根部 / 叶尖颜色（线性）：写实版偏暗的橄榄绿；风格化版是明快的黄绿
    this.uniforms.uRoot = { value: world.stylized ? GRASS_COLORS.root.clone() : new THREE.Color(0.072, 0.092, 0.042) };
    this.uniforms.uTip = { value: world.stylized ? GRASS_COLORS.tip.clone() : new THREE.Color(0.21, 0.255, 0.115) };

    const mat = new THREE.MeshLambertMaterial({side:THREE.DoubleSide});
    mat.onBeforeCompile = (shader) => {
      Object.assign(shader.uniforms, this.uniforms);
      shader.vertexShader = /* glsl */ `
        uniform float uTime; uniform float uWind; uniform vec3 uCam; uniform float uRange;
        uniform vec4 uClearPatch;
        attribute float leafLayer; attribute float tuftRank;
        varying float vTip; varying vec3 vTint;
      ` + shader.vertexShader
        .replace('#include <begin_vertex>', /* glsl */ `
          vec3 transformed = position;
          // 实例的世界位置（矩阵最后一列）
          vec3 ip = vec3(instanceMatrix[3][0], instanceMatrix[3][1], instanceMatrix[3][2]);
          float d = distance(ip.xz, uCam.xz);
          float cutoff = uRange * mix(mix(.57,1.,tuftRank),mix(.34,.70,tuftRank),leafLayer);
          float fade = 1. - smoothstep(.70*cutoff,cutoff,d);
          transformed.xz *= mix(.44,1.,fade);
          float t = uv.y;
          float ph = ip.x * 0.37 + ip.z * 0.23;
          float gust = 0.6 + 0.4 * sin(uTime * 0.6 + ip.x * 0.05 + ip.z * 0.04);
          float sway = (sin(uTime * (1.6 + uWind * 2.5) + ph) * 0.55 + sin(uTime * 3.7 + ph * 1.7) * 0.15) * uWind * gust;
          // 风向是世界坐标的；每丛草随机转过，所以换算到这丛草自己的坐标里
          vec3 windW = normalize(vec3(1.0, 0.0, 0.35));
          vec3 windL = normalize(transpose(mat3(instanceMatrix)) * windW);
          transformed += windL * (sway + uWind * 0.25) * t * t * 0.5;
          transformed.y -= abs(sway) * t * t * 0.08;
          transformed.y *= fade;
          if (fade<=.001 || all(lessThan(abs(ip.xz-uClearPatch.xy),uClearPatch.zw))) transformed=vec3(0.);
          vTip = t;
          vTint = instanceColor;
        `)
        .replace('#include <color_vertex>', '#include <color_vertex>');
      shader.fragmentShader = /* glsl */ `uniform vec3 uRoot; uniform vec3 uTip; varying float vTip; varying vec3 vTint;\n` + shader.fragmentShader
        .replace('#include <color_fragment>', /* glsl */ `
          #include <color_fragment>
          vec3 root = uRoot, tip = uTip;
          diffuseColor.rgb = mix(root, tip, smoothstep(0.0, 1.0, vTip)) * vTint;
        `)
        .replace('#include <normal_fragment_begin>', /* glsl */ `
          #include <normal_fragment_begin>
          normal = normalize(mix(normal, (viewMatrix * vec4(0.0, 1.0, 0.0, 0.0)).xyz, 0.6)); // 草的法线偏向朝上：整片草地受光更柔和
        `);
    };
    mat.customProgramCacheKey = () => 'grass-v2';
    this.material = mat;
    this.cells = [];
    this.view = new FoliageView(this.range);
    this.batches=[];
    this.verge=walkables.some(m=>m.material?.name==='grass_ground') ? harbourVerge() : null;
    this.scatter(walkables, cfg.density);
  }

  scatter(walkables, density) {
    const tris = [];
    const cum=[],up=new THREE.Vector3(0,1,0);
    let total = 0;
    const a = new THREE.Vector3(), b = new THREE.Vector3(), c = new THREE.Vector3(), n = new THREE.Vector3();
    const edge=new THREE.Vector3();
    for (const m of walkables) {
      const name = (m.material && m.material.name) || '';
      if (!/grass_ground|grass_distant_hills/.test(name)) continue;
      const far = /distant/.test(name);
      const g = m.geometry;
      const P = g.attributes.position;
      const I = g.index;
      const count = I ? I.count : P.count;
      m.updateMatrixWorld(true);
      for (let i = 0; i < count; i += 3) {
        const ia = I ? I.getX(i) : i, ib = I ? I.getX(i + 1) : i + 1, ic = I ? I.getX(i + 2) : i + 2;
        a.fromBufferAttribute(P, ia).applyMatrix4(m.matrixWorld);
        b.fromBufferAttribute(P, ib).applyMatrix4(m.matrixWorld);
        c.fromBufferAttribute(P, ic).applyMatrix4(m.matrixWorld);
        n.subVectors(c, b).cross(edge.subVectors(a,b));
        const area = n.length() / 2;
        if (area < 1e-4) continue;
        n.normalize();
        if (n.y < 0) n.negate();
        if (n.y < 0.72) continue;                                    // 太陡（> 44°）不长草
        const w = area * (far ? 0.6 : 1);
        tris.push({a:a.clone(),ab:b.clone().sub(a),ac:c.clone().sub(a),
          tilt:new THREE.Quaternion().setFromUnitVectors(up,n)});
        total += w;
        cum.push(total);
      }
    }
    if (!tris.length) return;
    const N = Math.min(this.cap, Math.round(total * density));
    // 按面积随机取点；分到 16 米的格子里
    const columns = new Map();
    let seed = 12345;
    const rnd = () => { seed = (seed * 16807) % 2147483647; return seed / 2147483647; };
    const p = new THREE.Vector3();
    const q = new THREE.Quaternion(), m4 = new THREE.Matrix4(), sc = new THREE.Vector3();
    const qy = new THREE.Quaternion();
    let placed=0;
    for (let i = 0; i < N; i++) {
      const r = rnd() * total;
      let lo = 0, hi = cum.length - 1;
      while (lo < hi) { const mid = (lo + hi) >> 1; if (cum[mid] < r) lo = mid + 1; else hi = mid; }
      const t = tris[lo];
      let u = rnd(), v = rnd();
      if (u + v > 1) { u = 1 - u; v = 1 - v; }
      p.copy(t.a).addScaledVector(t.ab,u).addScaledVector(t.ac,v);
      if (this.isGrass && !this.isGrass(p)) continue;                // 上面盖着路面 / 房子：不长
      const shelter=this.verge?.cover(p.x,p.z) ?? .5;
      const patch=.5+.25*Math.sin(.41*p.x+.22*p.z)+.25*Math.sin(.18*p.x-.67*p.z+.85);
      if(rnd()>Math.min(1,(.23+1.48*shelter)*(.53+.62*patch)))continue;
      const ix=Math.floor(p.x/CELL),iz=Math.floor(p.z/CELL);
      let column=columns.get(ix);
      if(!column){column=new Map();columns.set(ix,column);}
      let cell=column.get(iz);
      if(!cell){
        cell={x:(ix+.5)*CELL,z:(iz+.5)*CELL,size:0,matrices:new Float32Array(64*16),colors:new Float32Array(64*3)};
        column.set(iz,cell);this.cells.push(cell);
      }else if(cell.size*16===cell.matrices.length){
        const matrices=new Float32Array(cell.matrices.length*2),colors=new Float32Array(cell.colors.length*2);
        matrices.set(cell.matrices);colors.set(cell.colors);
        cell.matrices=matrices;cell.colors=colors;
      }
      qy.setFromAxisAngle(up, rnd() * Math.PI * 2);
      q.copy(t.tilt).multiply(qy);
      const s = 0.7 + rnd() * 0.7;
      sc.set(s*(1.08+.22*patch), s*(.43+.68*shelter+.36*patch+.26*rnd()), s);
      // The packed earth extends through the foreground of the yard camera.
      // Keep the scatter sequence and all distant verges unchanged.
      const yard=(p.x+13)**2+(p.z-16)**2;
      if(yard<49)sc.multiplyScalar(.055+.945*THREE.MathUtils.smoothstep(yard,21,49));
      m4.compose(p,q,sc).toArray(cell.matrices,cell.size*16);
      const tint = .78 + .25*patch + rnd()*.16;
      const k=cell.size*3;
      cell.colors[k]=tint*(.95+rnd()*.1);cell.colors[k+1]=tint;cell.colors[k+2]=tint*(.85+rnd()*.15);
      cell.size++;placed++;
    }
    let firstId=1; // zero is the unfilled value of a destination slot
    for(const cell of this.cells){
      cell.firstId=firstId;firstId+=cell.size;
      if(cell.size*16===cell.matrices.length)continue;
      cell.matrices=cell.matrices.slice(0,cell.size*16);cell.colors=cell.colors.slice(0,cell.size*3);
    }
    // Bound the streaming buffers by the most populated local neighbourhood
    // in this map, rather than keeping two GPU copies of the entire island.
    const limits=new Map(),margin=Math.ceil((this.range+1.5)/CELL)+1;
    // Include empty camera tiles too (e.g. looking inland from a pier).
    // Every possible visible instance has a home tile within this margin.
    for(const cell of this.cells){
      const ix=Math.floor(cell.x/CELL),iz=Math.floor(cell.z/CELL);
      for(let x=ix-margin;x<=ix+margin;x++)for(let z=iz-margin;z<=iz+margin;z++){
        const key=x+','+z;
        limits.set(key,(limits.get(key)||0)+cell.size);
      }
    }
    const capacity=Math.max(1,...limits.values());
    for(const detail of [false,true]){
      const geo=tuftGeometry(detail);
      const ranks=new THREE.InstancedBufferAttribute(new Float32Array(capacity),1).setUsage(THREE.DynamicDrawUsage);
      geo.setAttribute('tuftRank',ranks);
      const mesh=new THREE.InstancedMesh(geo,this.material,capacity);
      mesh.instanceMatrix.setUsage(THREE.DynamicDrawUsage);
      mesh.instanceColor=new THREE.InstancedBufferAttribute(new Float32Array(capacity*3),3).setUsage(THREE.DynamicDrawUsage);
      mesh.name=detail?'grass_detail':'grass_broad';
      mesh.count=0;mesh.frustumCulled=false;mesh.receiveShadow=true;
      this.world.scene.add(mesh);
      this.batches.push({mesh,ranks,detail,ids:new Uint32Array(capacity),firstChanged:-1,lastChanged:-1});
    }
    this.count=placed;
  }

  update(dt,camera){
    this.uniforms.uTime.value+=dt;
    const target=this.props?this.props.wind:.3;
    this.uniforms.uWind.value+=(target-this.uniforms.uWind.value)*Math.min(1,dt*.8);
    this.uniforms.uCam.value.copy(camera.position);
    if(!this.view.refresh(camera)||!this.batches.length)return;
    const [broad,fine]=this.batches;
    let broadCount=0,fineCount=0;
    // The fine blades have a shorter range. A matching tuft therefore
    // shares the same frustum decision in both batches.
    for(const cell of this.cells){
      if(Math.abs(cell.x-camera.position.x)>this.range+CELL*.5+1.5 ||
         Math.abs(cell.z-camera.position.z)>this.range+CELL*.5+1.5)continue;
      for(let i=0;i<cell.size;i++){
        const m=i*16,x=cell.matrices[m+12],y=cell.matrices[m+13],z=cell.matrices[m+14];
        const rank=(i+.5)/cell.size;
        const broadLimit=this.range*(.57+.43*rank)+1.5;
        const dx=x-camera.position.x,dz=z-camera.position.z,d2=dx*dx+dz*dz;
        if(d2>broadLimit*broadLimit||!this.view.visible(x,y+.25,z,.65))continue;
        writeTuft(broad,broadCount++,cell,i,rank);
        const fineLimit=this.range*(.34+.36*rank)+1.5;
        if(d2<=fineLimit*fineLimit)writeTuft(fine,fineCount++,cell,i,rank);
      }
    }
    for(const batch of this.batches){
      const {mesh,ranks,detail,firstChanged,lastChanged}=batch;
      const write=detail?fineCount:broadCount;
      mesh.count=write;mesh.visible=write>0;
      if(firstChanged>=0){
        uploadChanged(mesh.instanceMatrix,firstChanged,lastChanged);uploadChanged(mesh.instanceColor,firstChanged,lastChanged);
        uploadChanged(ranks,firstChanged,lastChanged);
        batch.firstChanged=-1;
      }
    }
  }
}
