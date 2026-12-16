// 3D 世界：渲染器、场景、主循环、画质分档。
//
// 主循环：dt 限制在 50ms 以内；页面切到后台时浏览器会自动停掉动画帧，
// 回到前台时丢弃这段时间，玩家不会"瞬移"。
// 画质分档：高 / 中 / 低，影响像素比、阴影、视距；首次进入按设备粗略判断，选择保存在本机。

import { installPoseSmoothing } from './pose_smoothing.js';
import * as THREE from 'three';
import {Film, filmShader} from './film.js';
import { ResolutionBudget, FrameTimer } from './resolution_budget.js';
import { lookName, realismOn, stylizedOn, SkyEnvironment } from './realism.js';

export const QUALITY = {
  // post：后期处理（泛光 + 色调映射 + 暗角）。full = 全分辨率泛光，half = 半分辨率泛光，none = 只做色调映射
  high:   { label: '高', pixelRatio: 2,   shadows: 'all',    shadowMap: 2048, far: 200, antialias: true,  post: 'full' },
  medium: { label: '中', pixelRatio: 2,    shadows: 'player', shadowMap: 1024, far: 140, antialias: true,  post: 'half' },
  low:    { label: '低', pixelRatio: 1,   shadows: 'none',   shadowMap: 0,    far: 90,  antialias: false, post: 'none' }
};

const QUALITY_KEY = 'fengting:quality';

export function detectQuality() {
  try {
    const saved = localStorage.getItem(QUALITY_KEY);
    if (saved && QUALITY[saved]) return saved;
  } catch { /* 忽略 */ }
  const touch = navigator.maxTouchPoints > 0;
  const memory = navigator.deviceMemory || 4;
  const cores = navigator.hardwareConcurrency || 4;
  if (!touch) return 'high';
  // iOS Safari 不报内存、核数常报 4，不能据此判成"低"（会关掉整套写实画面）。
  // 只有明确报告的小内存或双核以下才用低档；其余手机用中档，卡顿时由动态分辨率往下调。
  if ((navigator.deviceMemory && memory <= 2) || cores <= 2) return 'low';
  return 'medium';
}

export function saveQuality(name) {
  try { localStorage.setItem(QUALITY_KEY, name); } catch { /* 忽略 */ }
}

export class World {
  constructor(container, qualityName = detectQuality()) {
    this.container = container;
    this.qualityName = qualityName;
    this.q = QUALITY[qualityName];
    this.updaters = [];
    this.paused = false;
    this.suspensions=new Set();this.playRequested=false;this.loopRunning=false;this.resumeCount=0;
    this.realism = realismOn(qualityName); // 写实管线（R1），见 realism.js
    this.stylized = stylizedOn();
    this.foundry = lookName() === 'foundry';
    this.film = new Film(this);

    const r = (this.renderer = new THREE.WebGLRenderer({
      antialias: this.q.antialias,
      powerPreference: 'high-performance'
    }));
    this.renderScale = 1;
    installPoseSmoothing(this);
    this.resolutionBudget = new ResolutionBudget();
    this.frameTimer = new FrameTimer(r.getContext());
    r.outputColorSpace = THREE.SRGBColorSpace;
    // 胶片感的色调映射：亮处不发白、暗处有层次
    r.toneMapping = THREE.ACESFilmicToneMapping;
    // （试过 AgX：颜色被洗得发灰，风格化版也用 ACES）
    r.toneMappingExposure = this.foundry ? .98 : this.stylized ? 0.95 : this.realism ? 0.85 : 1.05;
    r.shadowMap.enabled = this.q.shadows !== 'none';
    r.shadowMap.type = THREE.PCFSoftShadowMap;
    container.append(r.domElement);

    this.scene = new THREE.Scene();
    this.scene.matrixAutoUpdate=false; // The world root stays at identity.
    this.camera = new THREE.PerspectiveCamera(55, 1, 0.1, this.q.far);
    this.clock = new THREE.Clock();
    this.time=0;
    this.shadowElapsed=0;
    this.sunShadowHz=24;
    this.sunShadowDirty=true;
    this.env = this.realism ? new SkyEnvironment(r,this.scene,qualityName==='medium'?128:0) : null;
    this.focusDist = null; // 景深对焦距离（米）；null = 不虚化

    this.resize = this.resize.bind(this);
    window.addEventListener('resize', this.resize);
    window.addEventListener('orientationchange', () => setTimeout(this.resize, 200));
    if ('ResizeObserver' in window) new ResizeObserver(this.resize).observe(container);
    this.resize();

    document.addEventListener('visibilitychange',()=>this.setSuspended('hidden',document.hidden));
    if(document.hidden)this.suspensions.add('hidden');
    const canvas=r.domElement;
    canvas.addEventListener('webglcontextlost',event=>{
      event.preventDefault();this.contextUnavailable=true;this.setSuspended('graphics',true);
      this.onGraphicsInterruption?.();
      if(!this.graphicsNotice){
        this.graphicsNotice=document.createElement('div');this.graphicsNotice.id='graphicsStatus';
        this.graphicsNotice.setAttribute('role','status');document.body.append(this.graphicsNotice);
      }
      this.graphicsNotice.textContent='画面正在恢复，游戏已暂停';this.graphicsNotice.hidden=false;
    });
    canvas.addEventListener('webglcontextrestored',()=>queueMicrotask(()=>{
      // Three rebuilds render state first. Render-target pixels, including the
      // town's baked sky reflection, must then be generated again.
      if(r.getContext().isContextLost())return;
      try{
        this.onGraphicsRestore?.();this.sunShadowDirty=true;r.shadowMap.needsUpdate=true;
        this.contextUnavailable=false;
        if(this.graphicsNotice)this.graphicsNotice.hidden=true;
        this.setSuspended('graphics',false);
      }catch(error){
        console.warn('[3D] 图形恢复失败',error);
        if(this.graphicsNotice)this.graphicsNotice.textContent='画面未能恢复，可从暂停菜单切换显示模式';
      }
    }));
  }

  // 后期处理：泛光（灯、窗户会晕开）、色调映射、轻微暗角和调色。画质"低"时不做泛光。
  async setupPost() {
    if (this.q.post === 'none') return;
    const compact = this.qualityName==='medium';
    const [{ EffectComposer }, { RenderPass }, { ShaderPass }, bloomModule, outputModule] = await Promise.all([
      import('three/addons/postprocessing/EffectComposer.js'),
      import('three/addons/postprocessing/RenderPass.js'),
      import('three/addons/postprocessing/ShaderPass.js'),
      compact ? import('./compact_bloom.js') : import('three/addons/postprocessing/UnrealBloomPass.js'),
      compact ? null : import('three/addons/postprocessing/OutputPass.js')
    ]);
    const c = new EffectComposer(this.renderer);
    const dialogueDepth=compact&&this.foundry&&this.renderer.capabilities.isWebGL2;
    if(dialogueDepth)for(const target of [c.renderTarget1,c.renderTarget2]){
      target.depthTexture=new THREE.DepthTexture(target.width,target.height,THREE.UnsignedIntType);
    }
    // Composer sizes below are already in physical pixels.
    c.setPixelRatio(1);
    c.addPass(new RenderPass(this.scene, this.camera));
    const half = this.q.post === 'half' ? 0.5 : 1;
    const size = this.renderer.getSize(new THREE.Vector2());
    // 写实 + 画质高：角落、墙根、物体底下的暗部（GTAO），和对话时的背景虚化（景深）
    if (this.realism && this.q.post === 'full') {
      try {
        const [{ TownAO }, { BokehPass }] = await Promise.all([
          import('./town_ao.js'),
          import('three/addons/postprocessing/BokehPass.js')
        ]);
        this.ao = new TownAO(this.scene, this.camera, size.x, size.y);
        this.ao.updateGtaoMaterial({ radius: 1.0, distanceExponent: 1.4, thickness: 1.2, scale: 1.4 });
        this.ao.blendIntensity = 1.0;
        c.addPass(this.ao);
        this.bokeh = new BokehPass(this.scene, this.camera, { focus: 6, aperture: 0.0014, maxblur: 0.005 });
        this.bokeh.enabled = false;
        c.addPass(this.bokeh);
      } catch (e) { console.warn('[3D] 暗部 / 景深没能启用', e); }
    }
    this.bloom = compact ? new bloomModule.CompactBloom() : new bloomModule.UnrealBloomPass(new THREE.Vector2(size.x * half, size.y * half), 0.55, 0.45, 0.82);
    c.addPass(this.bloom);
    if(!compact)c.addPass(new outputModule.OutputPass());
    this.grade = new ShaderPass({
      defines: {...(compact?{COMPACT_DISPLAY:1}:{}),...(dialogueDepth?{DIALOGUE_DEPTH:1}:{})},
      uniforms: {
        ...(compact ? {bloomNear:{value:null},bloomWide:{value:null},bloomGain:{value:0}} : {}),
        ...(dialogueDepth?{sceneDepth:{value:null},storyFocus:{value:0},clipRange:{value:new THREE.Vector2()}}:{}),
        tDiffuse: { value: null }, vignette: { value: this.stylized ? 0.22 : this.realism ? 0.29 : 0.32 }, saturation: { value: this.foundry ? .73 : this.stylized ? 1.28 : 0.96 }, styl: { value: this.stylized ? 1 : 0 }, lift: { value: new THREE.Vector3(0.012, 0.012, 0.02) },
        // Display-space edge filtering and grading use the actual render resolution.
        real: { value: this.realism ? 1 : 0 }, time: { value: 0 }, res: { value: new THREE.Vector2(1, 1) }
      },
      vertexShader: 'varying vec2 vUv; void main(){ vUv = uv; gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0); }',
      fragmentShader: `
        uniform sampler2D tDiffuse; uniform float vignette; uniform float saturation; uniform vec3 lift;
        ${filmShader}
        uniform float real; uniform float styl; uniform float time; uniform vec2 res; varying vec2 vUv;
        #ifdef COMPACT_DISPLAY
        uniform sampler2D bloomNear,bloomWide;uniform float bloomGain;
        #endif
        float edgeLuma(vec2 p,vec3 weights){
          float l=dot(texture2D(tDiffuse,p).rgb,weights);
          #ifdef COMPACT_DISPLAY
          return l/(.19+l);
          #else
          return l;
          #endif
        }
        #ifdef DIALOGUE_DEPTH
        uniform sampler2D sceneDepth;uniform float storyFocus;uniform vec2 clipRange;
        float viewDepth(vec2 p){
          float z=texture2D(sceneDepth,p).x;
          return clipRange.x*clipRange.y/(clipRange.y-z*(clipRange.y-clipRange.x));
        }
        #endif
        float hash(vec2 p){ return fract(sin(dot(p, vec2(12.9898, 78.233))) * 43758.5453); }
        void main(){
          vec2 d = vUv - 0.5;
          vec4 c = texture2D(tDiffuse, vUv);
          if (real > 0.5) {
            // The composer renders offscreen. Filter along high-contrast edges
            // in display space without blurring the whole scene or adding a pass.
            vec2 px=1./res;
            vec3 weights=vec3(.299,.587,.114);
            float nw=edgeLuma(vUv+px*vec2(-.6,.6),weights);
            float ne=edgeLuma(vUv+px*.6,weights);
            float sw=edgeLuma(vUv-px*.6,weights);
            float se=edgeLuma(vUv+px*vec2(.6,-.6),weights);
            float light=max(max(nw,ne),max(sw,se));
            if(light-min(min(nw,ne),min(sw,se))>max(.045,light*.12)){
              vec2 axis=vec2(nw+ne-sw-se,sw+nw-se-ne);
              vec2 offset=clamp(axis/(min(abs(axis.x),abs(axis.y))+.06),-3.,3.)*px*.27;
              c.rgb=mix(c.rgb,.5*(texture2D(tDiffuse,vUv+offset).rgb+texture2D(tDiffuse,vUv-offset).rgb),.73);
            }
          }
          #ifdef COMPACT_DISPLAY
          #ifdef DIALOGUE_DEPTH
          // Two opposing pairs reject a flat surface's depth gradient.
          if(filmMix.x>0.){
            float zc=viewDepth(vUv);
            vec2 r=vec2(1./res.x,1./res.y)*clamp(.035*res.y/max(zc,.1),2.,10.);
            vec2 dx=vec2(r.x,0.),dy=vec2(0.,r.y);
            vec4 dz=zc-vec4(viewDepth(vUv-dx),viewDepth(vUv+dx),viewDepth(vUv-dy),viewDepth(vUv+dy));
            vec4 nearOccluder=clamp(dz/.055,-1.,1.)*(1.-smoothstep(vec4(.08),vec4(.26),abs(dz)));
            float contact=max(0.,nearOccluder.x+nearOccluder.y)+max(0.,nearOccluder.z+nearOccluder.w);
            c.rgb*=1.-min(.24,contact*.105);
          }
          if(storyFocus>0.){
            float z=viewDepth(vUv);
            float radius=clamp(abs(4.*(z-storyFocus)/z)-.64,0.,2.8)*res.y/600.;
            if(radius>.3){
              float total=1.;
              for(int i=0;i<7;i++){
                float k=float(i)+.5;
                vec2 uv=vUv+vec2(cos(k*2.39996),sin(k*2.39996))*sqrt(k/7.)*radius/res;
                float w=1.-smoothstep(.03,.23,z-viewDepth(uv));
                c.rgb+=texture2D(tDiffuse,uv).rgb*w;total+=w;
              }
              c.rgb/=total;
            }
          }
          #endif
          if(bloomGain>0.)c.rgb+=bloomGain*(texture2D(bloomNear,vUv).rgb*.80+texture2D(bloomWide,vUv).rgb*1.45);
          #ifdef TONE_MAPPING
          c.rgb=toneMapping(c.rgb);
          #endif
          c=linearToOutputTexel(c);
          #endif
          if(filmMix.x>0.){
            gl_FragColor=vec4(printColour(c.rgb,vUv),c.a);
            return;
          }
          float l = dot(c.rgb, vec3(0.299, 0.587, 0.114));
          c.rgb = mix(vec3(l), c.rgb, saturation) + lift * (1.0 - l);
          if (styl > 0.5) {
            // 风格化：轻 S 曲线；暗部偏蓝紫、亮部偏暖（插画常见的冷暖对比），没有胶片颗粒
            c.rgb = mix(c.rgb, c.rgb * c.rgb * (3.0 - 2.0 * c.rgb), 0.18);
            float L = dot(c.rgb, vec3(0.299, 0.587, 0.114));
            c.rgb += mix(vec3(-0.01, 0.0, 0.035), vec3(0.025, 0.012, -0.02), smoothstep(0.1, 0.7, L));
          } else if (real > 0.5) {
            // S 形对比曲线
            c.rgb = mix(c.rgb, c.rgb * c.rgb * (3.0 - 2.0 * c.rgb), 0.35);
            // 暗部偏冷、亮部偏暖
            float L = dot(c.rgb, vec3(0.299, 0.587, 0.114));
            c.rgb += mix(vec3(-0.012, 0.0, 0.022), vec3(0.018, 0.008, -0.014), smoothstep(0.15, 0.75, L));
            // 胶片颗粒（暗部明显、亮部轻）
            float g = hash(vUv * res + fract(time * 7.13) * 91.7) - 0.5;
            c.rgb += g * 0.004 * (1.0 - L * 0.6);
          }
          c.rgb *= 1.0 - vignette * smoothstep(0.25, 0.85, dot(d, d) * 2.2);
          gl_FragColor = c;
        }`
    });
    if(compact){
      this.grade.uniforms.bloomNear.value=this.bloom.near.texture;
      this.grade.uniforms.bloomWide.value=this.bloom.wide.texture;
    }
    Object.assign(this.grade.uniforms,this.film.uniforms);
    c.addPass(this.grade);
    this.composer = c;
    this.postHalf = half;
    this.resize();
  }

  resize() {
    const w = this.container.clientWidth || window.innerWidth;
    const h = this.container.clientHeight || window.innerHeight;
    // Keep HUD/text at native resolution. Bound the 3D framebuffer separately
    // on wide and high-DPI screens, where pixel ratio alone is insufficient.
    const budget = {high:3686400, medium:2073600, low:1048576}[this.qualityName];
    const native = Math.min(window.devicePixelRatio || 1, this.q.pixelRatio, Math.sqrt(budget/(w*h)));
    this.detailRoom=this.qualityName==='medium' && navigator.maxTouchPoints>0 &&
      native*1.12<=Math.min(window.devicePixelRatio||1,Math.sqrt(budget/(w*h)));
    if(!this.detailRoom&&this.renderScale>1)this.renderScale=1;
    const ratio = native * this.renderScale;
    if(this.lastWidth===w && this.lastHeight===h && this.lastRatio===ratio && this.lastComposer===this.composer)return;
    this.lastWidth=w;this.lastHeight=h;this.lastRatio=ratio;this.lastComposer=this.composer;
    this.renderer.setDrawingBufferSize(w,h,ratio);
    this.renderer.domElement.style.width = '100%';
    this.renderer.domElement.style.height = '100%';
    if (this.composer) {
      this.composer.setSize(Math.max(1,Math.floor(w*ratio)),Math.max(1,Math.floor(h*ratio)));
      if (this.ao) {
        // Keep the colour image at display resolution. Only the soft contact shadow
        // buffer needs a lower resolution.
        const scale = this.renderer.getPixelRatio() * .5;
        this.ao.setSize(Math.max(1, Math.round(w*scale)), Math.max(1, Math.round(h*scale)));
      }
      if (this.grade) this.renderer.getDrawingBufferSize(this.grade.uniforms.res.value);
      if (this.bloom && this.postHalf < 1 && !this.bloom.wide) {
        const pr = this.renderer.getPixelRatio();
        this.bloom.setSize(Math.round(w * pr * this.postHalf), Math.round(h * pr * this.postHalf));
      }
    }
    this.camera.aspect = w / h;
    // 竖屏时横向视野太窄，把垂直视角放大一些
    // 写实模式视角更窄（更像电影镜头，不像手游的广角）
    this.camera.fov = this.realism ? (w < h ? 60 : 42) : (w < h ? 72 : 55);
    this.camera.updateProjectionMatrix();
  }

  // fn(dt, elapsed) 每帧调用
  onUpdate(fn) { this.updaters.push(fn); }

  start() {
    this.playRequested=true;this.syncLoop();
  }

  stop(){this.playRequested=false;this.syncLoop();}
  setSuspended(reason,on){
    if(on)this.suspensions.add(reason);else this.suspensions.delete(reason);
    this.syncLoop();
  }
  syncLoop(){
    const run=this.playRequested&&!this.suspensions.size;
    if(run===this.loopRunning)return;
    this.loopRunning=run;
    if(run){
      this.resumeCount++;
      this.resolutionBudget.reset();this.clock.getDelta();this.sunShadowDirty=true;
      this.renderer.setAnimationLoop(()=>this.tick());
    }else this.renderer.setAnimationLoop(null);
  }

  tick() {
    const elapsed = this.clock.getDelta();
    if (!this.paused && !document.hidden) {
      const next=this.resolutionBudget.sample(elapsed,this.renderScale,this.frameTimer.ms,
        this.detailRoom && !!this.canRefineView?.());
      if(next!==this.renderScale){this.renderScale=next;this.resize();}
    }
    const dt = Math.min(elapsed, 0.05);
    const set=this.storyDirector?.sequence;
    if(set?.active){
      this.frameTimer.begin();
      try{set.render(this.paused?0:dt);}finally{this.frameTimer.end();}
      return;
    }
    if(this.storyStage){
      this.frameTimer.begin();
      try{this.storyStage.render(this.paused?0:dt);}finally{this.frameTimer.end();}
      return;
    }
    if (!this.paused){
      this.time+=dt;
      for (const fn of this.updaters) fn(dt,this.time);
    }
    if (this.grade) {
      this.grade.uniforms.time.value=this.time;
      if(this.grade.uniforms.sceneDepth){
        this.grade.uniforms.sceneDepth.value=this.composer.readBuffer.depthTexture;
        this.grade.uniforms.clipRange.value.set(this.camera.near,this.camera.far);
        this.grade.uniforms.storyFocus.value=this.focusDist!=null&&this.focusDist<12?this.focusDist:0;
      }
      if(this.grade.uniforms.bloomGain)this.grade.uniforms.bloomGain.value=this.bloom.enabled?this.bloom.strength:0;
    }
    // 景深：有对焦距离时打开（对话、预设镜头），否则关掉省性能
    if (this.bokeh) {
      const on = this.focusDist != null;
      const previous=this.bokeh.enabled;
      this.bokeh.enabled = on;
      if(on){
        const focus=this.bokeh.uniforms.focus;
        focus.value=previous?THREE.MathUtils.damp(focus.value,this.focusDist,10,dt):this.focusDist;
      }
    }
    if (this.composer) {
      const shadows = this.renderer.shadowMap;
      const auto = shadows.autoUpdate;
      if (shadows.enabled && auto) {
        // The first scene pass refreshes the sun shadow. Normal/depth and
        // postprocessing passes can reuse it until the next frame.
        shadows.autoUpdate = false;
        this.shadowElapsed+=elapsed;
        const interval=1/this.sunShadowHz;
        if (this.qualityName!=='medium'||this.sunShadowDirty||this.shadowElapsed+1e-7>=interval) {
          shadows.needsUpdate = true;
          this.shadowElapsed=this.sunShadowDirty?0:Math.max(0,this.shadowElapsed-interval)%interval;
          this.sunShadowDirty=false;
        }
      }
      // The colour, normals and depth-of-field passes see the same pose.
      // Evaluate the skeletons once after gameplay, then reuse those matrices.
      const autoWorld=this.scene.matrixWorldAutoUpdate;
      if(autoWorld && this.ao){
        this.scene.updateMatrixWorld();
        this.scene.matrixWorldAutoUpdate=false;
      }
      this.frameTimer.begin();
      this.film.begin(this.camera,this.paused?0:dt);
      try { this.composer.render(dt); }
      finally { this.film.end(this.camera);this.frameTimer.end();shadows.autoUpdate=auto;this.scene.matrixWorldAutoUpdate=autoWorld; }
    } else {
      this.frameTimer.begin();
      try { this.renderer.render(this.scene, this.camera); }
      finally { this.frameTimer.end(); }
    }
  }

  // 本档画质下，某个物体是否投射阴影
  castsShadow(kind) {
    if (this.q.shadows === 'all') return true;
    if (this.q.shadows === 'player') return kind === 'player';
    return false;
  }
}
