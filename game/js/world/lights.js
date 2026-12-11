// 小镇的灯（D9）：窗户 win_、工作台台灯、电脑屏幕的光、岔口的防风灯。
//
// 窗户的状态（每扇窗淡入淡出，不突变）：
//   'off'  全暗（白天）
//   'some' 零星几扇亮着（傍晚）
//   'hut'  全镇都黑，只有工作台小屋那扇（编号最大的那扇）亮着（深夜）
//   'all'  全亮
// cascade()：从暗到亮，按窗户编号一盏一盏亮起来（信号站那一刻）。
//
// 场景里可以写 windows: 'off' | 'some' | 'hut' | 'all' 和 lamp: true / false；不写就按时段：
//   深夜 → hut + 台灯亮；傍晚 → some + 台灯亮；风暴 → off + 台灯亮；其他 → off、台灯灭。
// 台灯是真的光源（暖色点光），屏幕是一点冷光：深夜屋里就靠这两盏。

import * as THREE from 'three';

const ON = new THREE.Color(0xffc27a);
const GLASS = new THREE.Color(0x3a4250);
const SASH_GLASS = new THREE.Color(0x849796);
const LIT_GLASS = new THREE.Color(0xffe2b0);
const FADE = 0.6; // 每扇窗亮起 / 熄灭用多久（秒）

// 窗户的光晕：一张径向渐变的小图，叠加混合；远处看也能看出"一盏灯"
let glowTex = null;
function glowTexture() {
  if (glowTex) return glowTex;
  const c = document.createElement('canvas');
  c.width = c.height = 64;
  const g = c.getContext('2d');
  const r = g.createRadialGradient(32, 32, 0, 32, 32, 32);
  r.addColorStop(0, 'rgba(255,214,150,1)');
  r.addColorStop(0.25, 'rgba(255,190,110,0.55)');
  r.addColorStop(1, 'rgba(255,170,90,0)');
  g.fillStyle = r;
  g.fillRect(0, 0, 64, 64);
  glowTex = new THREE.CanvasTexture(c);
  glowTex.colorSpace = THREE.SRGBColorSpace;
  return glowTex;
}

// 他的电脑屏幕（地图里名为 dyn_screen 的那一面，UV 铺满 0–1）：
// 深夜开着几个窗口——"正常"的日志、给你画的路线图、一个光标在闪的文档（就是黎明桌上那封信）。
function wageLedger(){
  const paper=document.createElement('canvas');paper.width=640;paper.height=354;
  const tex=new THREE.CanvasTexture(paper);tex.colorSpace=THREE.SRGBColorSpace;
  const g=paper.getContext('2d');
  function draw(signed){
    g.fillStyle='#8d7150';g.fillRect(0,0,640,354);
    for(let i=0;i<1700;i++){
      const x=(i*139+23)%640,y=(i*73+i*i)%354;
      g.fillStyle=i%2?'#876747':'#a08260';g.fillRect(x,y,2+i%3,1);
    }
    function sheet(x,y,w,h,angle,title,rows){
      g.save();g.translate(x,y);g.rotate(angle);g.fillStyle='#514733';g.fillRect(4,5,w,h);
      g.fillStyle='#ddcfac';g.fillRect(0,0,w,h);g.fillStyle='#41382b';g.font='bold 20px Georgia,serif';g.fillText(title,13,37);
      g.font='12px monospace';g.fillText('GREYLOCK WHARF  /  1924',13,59);
      rows.forEach((row,j)=>{const yy=92+23*j;g.strokeStyle='#a89d80';g.lineWidth=1;g.beginPath();g.moveTo(10,yy+4);g.lineTo(w-9,yy+4);g.stroke();g.fillStyle='#4b4230';g.fillText(row,13,yy);});
      g.fillStyle='#8a4f33';g.beginPath();g.arc(w*.5,10,4.4,0,Math.PI*2);g.fill();g.restore();
    }
    sheet(36,23,348,295,-.033,'NIGHT SHIFT REGISTER',['Boat 341       16 cwt      7/6','Boat 348       18 cwt      HELD','Boat 351       14 cwt      6/9','Boat 359       19 cwt      HELD','Boat 362       17 cwt      7/6','Boat 374       22 cwt      HELD','Filed at 10 p.m.']);
    sheet(421,45,181,250,.06,'TOLL DOCKET',['For office use','Lock No. 4','Clerk on duty',signed?'Entry initialled':'Await signature']);
  }
  return {tex,draw};
}

function makeScreen() {
  const c = document.createElement('canvas');
  c.width = 512;
  c.height = 320;
  const tex = new THREE.CanvasTexture(c);
  tex.colorSpace = THREE.SRGBColorSpace;
  const g = c.getContext('2d');
  const draw = (on, cursor) => {
    g.fillStyle = on ? '#16202c' : '#05070a';
    g.fillRect(0, 0, 512, 320);
    if (!on) return;
    const win = (x, y, w, h, title) => {
      g.fillStyle = '#e9edf2'; g.fillRect(x, y, w, h);
      g.fillStyle = '#9fb0c2'; g.fillRect(x, y, w, 18);
      g.fillStyle = '#203040'; g.font = '12px sans-serif'; g.fillText(title, x + 8, y + 13);
    };
    // 日志：一行一行全是"正常"
    win(14, 16, 150, 200, '信号日志');
    g.fillStyle = '#4a5a6a'; g.font = '11px monospace';
    for (let i = 0; i < 13; i++) g.fillText(`${String(19 + Math.floor(i / 6)).padStart(2, '0')}:${String((i * 9) % 60).padStart(2, '0')}  正常`, 22, 52 + i * 13);
    // 路线图：从镇口出发的一条线，几处标注
    win(176, 16, 320, 200, '路线');
    g.strokeStyle = '#3d6b8c'; g.lineWidth = 3; g.beginPath();
    g.moveTo(196, 196); g.bezierCurveTo(250, 150, 300, 190, 350, 120); g.bezierCurveTo(390, 70, 440, 90, 480, 46); g.stroke();
    g.fillStyle = '#b05a3a';
    [[250, 160], [350, 120], [440, 84]].forEach(([x, y]) => { g.beginPath(); g.arc(x, y, 4, 0, Math.PI * 2); g.fill(); });
    g.fillStyle = '#556'; g.font = '11px sans-serif';
    g.fillText('坡', 256, 152); g.fillText('歇脚', 356, 112); g.fillText('绕开', 446, 76);
    // 文档：几行字，光标在闪
    win(14, 228, 482, 80, '未命名');
    g.fillStyle = '#556677'; g.fillRect(26, 260, 300, 3); g.fillRect(26, 274, 220, 3);
    if (cursor) { g.fillStyle = '#203040'; g.fillRect(250, 268, 2, 12); }
  };
  return { tex, draw };
}

export class TownLights {
  constructor({ scene, anchors, root, batchPanes=false }) {
    // 窗户：按编号排序；每扇窗一份自己的材质，才能单独亮
    this.windows = [...anchors.windows.entries()]
      .sort((a, b) => a[0].localeCompare(b[0], undefined, { numeric: true }))
      .map(([name, mesh]) => {
        const m = mesh.material.clone();
        mesh.material = m;
        const glow = new THREE.Sprite(new THREE.SpriteMaterial({ map: glowTexture(), transparent: true, opacity: 0, depthWrite: false, blending: THREE.AdditiveBlending }));
        glow.position.copy(mesh.getWorldPosition(new THREE.Vector3()));
        glow.scale.setScalar(3.2);
        glow.visible = false;
        scene.add(glow);
        return { name, mesh, mat: m, glow, level: 0, target: 0 };
      });
    this.hutWindow = this.windows[this.windows.length - 1] || null;
    if(batchPanes)this.batchPanes(scene);

    // 台灯、屏幕光、防风灯
    const find = (n) => { let o = null; root.traverse((x) => { if (!o && x.name === n) o = x; }); return o; };
    this.lampMesh = find('dyn_desk_lamp');
    this.lamp = new THREE.PointLight(0xffb066, 0, 9, 1.6);
    this.screen = new THREE.PointLight(0x9cc0ff, 0, 3.5, 2);
    if (this.lampMesh) {
      const p = this.lampMesh.getWorldPosition(new THREE.Vector3());
      this.lamp.position.copy(p).add(new THREE.Vector3(0, -0.15, 0));
      scene.add(this.lamp);
    }
    if (anchors.hotspots.get('hs_screen')) {
      const p = anchors.hotspots.get('hs_screen').getWorldPosition(new THREE.Vector3());
      this.screen.position.set(p.x, p.y + 1.0, p.z - 0.2);
      scene.add(this.screen);
    }
    this.lampMat = this.lampMesh && !Array.isArray(this.lampMesh.material) ? (this.lampMesh.material = this.lampMesh.material.clone()) : null;
    this.lampLevel = 0;
    this.lampTarget = 0;
    this.screenTarget = 0;

    this.queue = null; // 依次亮起：[{ at, w }]
    this.t = 0;

    // 电脑屏幕
    const screenMesh = find('dyn_screen');
    if (screenMesh) {
      this.paperLedger=!!screenMesh.userData.paperLedger;
      this.screenFx = this.paperLedger?wageLedger():makeScreen();
      // 亮度压低一些：深夜看得清内容，又有一点点光晕
      screenMesh.material = this.paperLedger
        ? new THREE.MeshStandardMaterial({map:this.screenFx.tex,roughness:.96,side:THREE.DoubleSide})
        : new THREE.MeshBasicMaterial({map:this.screenFx.tex,color:0x9a9a9a,toneMapped:true});
      this.screenFx.draw(false, false);
      this.screenFx.tex.needsUpdate = true;
      // 屏幕的光从屏幕本身发出：放在屏幕前方 35 厘米（朝着交互点那一侧），不然会在桌面上照出一块刺眼的白斑
      const sp = screenMesh.getWorldPosition(new THREE.Vector3());
      const hs = anchors.hotspots.get('hs_screen');
      const toward = hs ? hs.getWorldPosition(new THREE.Vector3()).sub(sp).setY(0) : new THREE.Vector3();
      if (toward.lengthSq() > 1e-4) toward.normalize();
      this.screen.position.copy(sp).addScaledVector(toward, 0.35);
      if (!this.screen.parent) scene.add(this.screen);
      // In the 1924 map the screen mesh is a paper ledger. Use its idle light
      // slot for diffuse daylight just inside the workshop's actual window.
      if(this.paperLedger&&this.hutWindow&&this.lampMesh){
        this.hutWindow.mesh.getWorldPosition(this.screen.position);
        toward.copy(this.lamp.position).sub(this.screen.position).setY(0).normalize();
        this.screen.position.addScaledVector(toward,.24);
        this.windowPosition=this.screen.position.clone();
        this.wallBounce=hs?hs.getWorldPosition(new THREE.Vector3()).add(new THREE.Vector3(0,1.0,0)):this.lamp.position.clone();
        this.windowColour=new THREE.Color(0xd7e5ed);this.wallColour=new THREE.Color(0xeac69b);
        this.screen.color.copy(this.windowColour);this.screen.distance=5.2;
        this.windowDaylight=true;
      }
      this.screenOn = false;
      this.cursorT = 0;
    }

    // 灯光里飘着的灰尘
    if (this.lampMesh) {
      const n = 70;
      const pos = new Float32Array(n * 3);
      this.dustSeed = [];
      for (let i = 0; i < n; i++) this.dustSeed.push([Math.random() * 6.28, Math.random() * 6.28, 0.3 + Math.random() * 0.9, Math.random()]);
      const g = new THREE.BufferGeometry();
      g.setAttribute('position', new THREE.BufferAttribute(pos, 3));
      this.dust = new THREE.Points(g, new THREE.PointsMaterial({ color: 0xffe0b0, size: 0.018, transparent: true, opacity: 0, depthWrite: false, blending: THREE.AdditiveBlending }));
      this.dust.position.copy(this.lamp.position);
      this.dust.frustumCulled = false;
      scene.add(this.dust);
    }
    this.lightmaps = null; // 由 boot3d 在烘焙贴图加载后设置
  }

  setLightmaps(lm) { this.lightmaps = lm; }

  // Town panes are opaque, stationary quads. Keep the named anchors and the
  // independent fades, but submit compatible glass as a single draw.
  batchPanes(scene){
    const windows=this.windows;
    if(!windows.length)return;
    const base=windows[0].mat;
    if(base.transparent||windows.some(({mesh,mat})=>mesh.isSkinnedMesh||mesh.castShadow||
       mat.type!==base.type||mat.name!==base.name||mat.map!==base.map||mat.emissiveMap!==base.emissiveMap||
       mesh.userData.lm||!mesh.geometry.index||!mesh.geometry.attributes.normal))return;
    const xyz=[],normals=[],uv=[],rgb=[],levels=[],indices=[];
    const point=new THREE.Vector3(),normalMatrix=new THREE.Matrix3();
    for(const w of windows){
      const g=w.mesh.geometry,attrs=g.attributes,start=levels.length,n=attrs.position.count;
      w.mesh.updateWorldMatrix(true,false);
      normalMatrix.getNormalMatrix(w.mesh.matrixWorld);
      for(let i=0;i<n;i++){
        point.fromBufferAttribute(attrs.position,i).applyMatrix4(w.mesh.matrixWorld).toArray(xyz,xyz.length);
        point.fromBufferAttribute(attrs.normal,i).applyNormalMatrix(normalMatrix).toArray(normals,normals.length);
        if(attrs.uv)uv.push(attrs.uv.getX(i),attrs.uv.getY(i));
        w.mat.color.toArray(rgb,rgb.length);levels.push(0);
      }
      for(let i=0;i<g.index.count;i++)indices.push(start+g.index.getX(i));
      w.batchStart=start;w.batchEnd=start+n;
    }
    const geo=new THREE.BufferGeometry();
    geo.setAttribute('position',new THREE.Float32BufferAttribute(xyz,3));
    geo.setAttribute('normal',new THREE.Float32BufferAttribute(normals,3));
    if(uv.length===levels.length*2)geo.setAttribute('uv',new THREE.Float32BufferAttribute(uv,2));
    this.paneColours=new THREE.Float32BufferAttribute(rgb,3).setUsage(THREE.DynamicDrawUsage);
    this.paneLevels=new THREE.Float32BufferAttribute(levels,1).setUsage(THREE.DynamicDrawUsage);
    geo.setAttribute('color',this.paneColours);geo.setAttribute('windowLevel',this.paneLevels);geo.setIndex(indices);
    const m=base.clone();m.color.setHex(0xffffff);m.vertexColors=true;m.emissive.copy(ON).multiplyScalar(.9);
    m.onBeforeCompile=shader=>{
      shader.vertexShader='attribute float windowLevel;varying float vWindowLevel;\n'+shader.vertexShader
        .replace('#include <begin_vertex>','#include <begin_vertex>\nvWindowLevel=windowLevel;');
      shader.fragmentShader='varying float vWindowLevel;\n'+shader.fragmentShader
        .replace('#include <emissivemap_fragment>','#include <emissivemap_fragment>\ntotalEmissiveRadiance*=vWindowLevel;');
    };
    const pane=new THREE.Mesh(geo,m);pane.name='Greylock window panes';pane.receiveShadow=windows[0].mesh.receiveShadow;
    scene.add(pane);
    // Centre and angular size match the old additive sprites. Light level is
    // per window, so cascade timing and the indoor hut override remain intact.
    const quad=new THREE.PlaneGeometry(1,1),halos=new THREE.InstancedBufferGeometry();
    halos.index=quad.index;halos.setAttribute('position',quad.attributes.position);halos.setAttribute('uv',quad.attributes.uv);
    const centres=new Float32Array(windows.length*3);
    this.haloLevels=new THREE.InstancedBufferAttribute(new Float32Array(windows.length),1).setUsage(THREE.DynamicDrawUsage);
    windows.forEach((w,i)=>{
      w.mesh.visible=false;w.glow.position.toArray(centres,i*3);w.haloIndex=i;w.glow.removeFromParent();
    });
    halos.setAttribute('centre',new THREE.InstancedBufferAttribute(centres,3));
    halos.setAttribute('level',this.haloLevels);halos.instanceCount=windows.length;
    this.haloSize={value:3.2};
    const haloMat=new THREE.MeshBasicMaterial({map:glowTexture(),transparent:true,depthWrite:false,blending:THREE.AdditiveBlending});
    haloMat.onBeforeCompile=s=>{
      s.uniforms.haloSize=this.haloSize;
      s.vertexShader='attribute vec3 centre;attribute float level;uniform float haloSize;varying float strength;\n'+s.vertexShader
        .replace('#include <project_vertex>',`vec4 mvPosition=modelViewMatrix*vec4(centre,1.);
          mvPosition.xy+=position.xy*haloSize;strength=level;
          gl_Position=level>0.?projectionMatrix*mvPosition:vec4(2.,2.,2.,1.);`);
      s.fragmentShader='varying float strength;\n'+s.fragmentShader.replace('#include <map_fragment>',
        '#include <map_fragment>\ndiffuseColor.a*=strength;');
    };
    this.halos=new THREE.Mesh(halos,haloMat);this.halos.name='Greylock window halos';
    this.halos.userData.excludeTownAO=true;
    this.halos.frustumCulled=false;this.halos.visible=false;scene.add(this.halos);
  }

  // ---------- 状态 ----------
  setWindows(state) {
    this.queue = null;
    if (this.onWindows) this.onWindows(state); // 路灯跟着（props.js）
    const n = this.windows.length;
    this.windows.forEach((w, i) => {
      if (state === 'all') w.target = 1;
      else if (state === 'hut') w.target = w === this.hutWindow ? 1 : 0;
      else if (state === 'some') w.target = (i * 7) % 5 === 0 || w === this.hutWindow ? 1 : 0; // 固定的零星几扇
      else w.target = 0;
      void n;
    });
  }

  setDeskFill(position) {
    if(position){
      if(!this.deskLightHome)this.deskLightHome={p:this.screen.position.clone(),c:this.screen.color.clone()};
      this.deskFill=position;
    }else if(this.deskLightHome){
      this.screen.position.copy(this.deskLightHome.p);this.screen.color.copy(this.deskLightHome.c);
      this.deskFill=null;this.deskLightHome=null;
    }
  }

  setLamp(on, screenOn = on) {
    this.lampTarget = on ? 1 : 0;
    this.screenTarget = screenOn ? 1 : 0;
  }

  // 场景开始时：按场景设置或时段
  applyScene(scene, mood) {
    this.duskGlows=mood==='dusk';
    if(this.haloSize)this.haloSize.value=this.duskGlows?1.70:3.2;
    for(const w of this.windows){
      w.glow.scale.setScalar(this.duskGlows?1.70:3.2);
      w.dirty=true;
    }
    const byMood = {
      night: ['hut', true], dusk: ['some', true], storm: ['off', true]
    }[mood] || ['off', false];
    const win = scene && scene.windows ? scene.windows : byMood[0];
    const lamp = scene && scene.lamp != null ? scene.lamp : byMood[1];
    this.setWindows(win);
    this.setLamp(lamp, lamp && mood === 'night');
  }

  // 一盏一盏亮：total 秒内按编号亮完（前面几盏间隔长一点，后面越来越快）
  cascade(total = 11) {
    if (this.onWindows) setTimeout(() => this.onWindows('all'), total * 500); // 窗户亮到一半时，路灯也亮起来
    const n = this.windows.length;
    this.queue = this.windows.map((w, i) => {
      w.target = 0;
      const k = i / Math.max(1, n - 1);
      return { w, at: 1.2 + total * Math.pow(k, 0.75) };
    });
    this.t = 0;
  }

  // 当前亮着几扇（调试用）
  litCount() { return this.windows.filter((w) => w.level > 0.5).length; }

  update(dt,daylight=0,interior=false) {
    if (this.queue) {
      this.t += dt;
      for (const q of this.queue) if (!q.done && this.t >= q.at) { q.w.target = 1; q.done = true; }
      if (this.queue.every((q) => q.done)) this.queue = null;
    }
    let haloVisible=false;
    for (const w of this.windows) {
      const hide = this.fromInside && w === this.hutWindow;
      if (hide !== !!w.hidden) { w.hidden = hide; w.dirty = true; }
      if (w.level === w.target && !w.dirty) {haloVisible||=w.glow.visible;continue;}
      w.dirty = false;
      const step = dt / FADE;
      w.level = w.target > w.level ? Math.min(w.target, w.level + step) : Math.max(w.target, w.level - step);
      const lv = w.hidden ? 0 : w.level;
      w.mat.color.copy(w.mat.name==='Sash glass'?SASH_GLASS:GLASS).lerp(LIT_GLASS, lv);
      if(this.paneLevels){
        const c=w.mat.color;
        for(let i=w.batchStart;i<w.batchEnd;i++){this.paneColours.setXYZ(i,c.r,c.g,c.b);this.paneLevels.setX(i,lv);}
        this.paneColours.needsUpdate=true;this.paneLevels.needsUpdate=true;
      }
      if (w.mat.emissive) w.mat.emissive.copy(ON).multiplyScalar(lv * 0.9);
      w.glow.material.opacity = lv * (this.duskGlows ? .46 : .85);
      w.glow.visible = lv > 0.01;
      if(this.haloLevels){
        this.haloLevels.setX(w.haloIndex,w.glow.visible?w.glow.material.opacity:0);
        this.haloLevels.needsUpdate=true;haloVisible||=w.glow.visible;
      }
    }
    if(this.halos)this.halos.visible=haloVisible;
    const k = Math.min(1, dt * 2);
    this.lampLevel += (this.lampTarget - this.lampLevel) * k;
    // 有烘焙的夜间光照时，房间的光主要来自贴图；实时台灯只留一部分，用来照亮人物
    const setNight = this.lightmaps?.hut?.setNight;
    this.lamp.intensity = this.lampLevel * (setNight ? 2.4 : 6);
    if (setNight) setNight(this.lampLevel);

    // 屏幕：开着时光标每 0.55 秒闪一下
    if (this.screenFx) {
      const on = this.screenTarget > 0.5;
      this.cursorT += dt;
      const cursor = !this.paperLedger && on && Math.floor(this.cursorT / 0.55) % 2 === 0;
      if (on !== this.screenOn || cursor !== this.cursorOn) {
        this.screenOn = on;
        this.cursorOn = cursor;
        this.screenFx.draw(on, cursor);
        this.screenFx.tex.needsUpdate = true;
      }
    }

    // 灰尘：很慢地飘
    if (this.dust) {
      this.dust.visible = this.lampLevel > 0.05;
      if (this.dust.visible) {
        this.dust.material.opacity = this.lampLevel * 0.7;
        const a = this.dust.geometry.attributes.position.array;
        const tt = this.t2 = (this.t2 || 0) + dt * 0.12;
        this.dustSeed.forEach(([p, q, r, h], i) => {
          a[i * 3] = Math.cos(p + tt * (0.6 + h)) * r * 0.8;
          a[i * 3 + 1] = -0.6 + ((h * 1.4 + tt * 0.15 * (0.5 + h)) % 1.4);
          a[i * 3 + 2] = Math.sin(q + tt * (0.5 + h)) * r * 0.8;
        });
        this.dust.geometry.attributes.position.needsUpdate = true;
      }
    }
    let screenLevel=this.paperLedger?0:this.screenTarget*1.6;
    if(this.windowDaylight){
      const windowLight=daylight*4.6;
      const wallLight=interior?this.lampLevel*.95*(1-THREE.MathUtils.clamp(daylight,0,1)):0;
      screenLevel=windowLight+wallLight;
      if(screenLevel>0){
        const warm=wallLight/screenLevel;
        this.screen.position.lerpVectors(this.windowPosition,this.wallBounce,warm);
        this.screen.color.copy(this.windowColour).lerp(this.wallColour,warm);
      }
    }
    if(this.deskFill){
      this.screen.position.copy(this.deskFill);
      this.screen.color.setHex(0xffcf9f);
      screenLevel=this.lampLevel*3.6;
    }
    this.screen.intensity += (screenLevel-this.screen.intensity)*k;
    if (this.lampMat && this.lampMat.emissive) this.lampMat.emissive.setRGB(1, 0.75, 0.38).multiplyScalar(0.25 + this.lampLevel * 1.2);
  }
}
