// 海（R4）：会动的海浪、反射天空、阳光的亮带、岸边的白浪和浅水。
//
//   - 近处一块细网格跟着镜头走（对齐到网格间距，不会"游泳"），上面叠几层海浪（Gerstner 波）；
//     远处一大片带洞的平面接上，浪在 55 米外渐渐变平，两块接得上。
//   - 材质用 MeshStandardMaterial 改出来的：天空的反射、太阳高光、雾、阴影都自动有。
//     表面再叠两层细碎的波纹（程序噪声），近处看水面不是光滑的。
//   - 岸边：加载时从正上方"拍"一张地面高度图（只拍一次），海面每个点就知道水有多深：
//     浅水颜色变浅；水深不到 1 米的地方有一道道往岸上推的白浪；浪尖也会起白沫。
//   - 浪的大小跟着时段：平时小，傍晚起风稍大，风暴时大浪（setTime）。
// 手机：画质"低"时网格更粗、波纹少一层。

import * as THREE from 'three';

const WAVES = [
  // 方向（x, z）、波长（米）、陡度、速度倍数
  [1.0, 0.25, 14.0, 0.30, 1.0],
  [0.7, 0.71, 8.5, 0.26, 1.1],
  [0.2, 1.0, 5.2, 0.22, 1.25],
  [-0.4, 0.9, 3.1, 0.18, 1.4]
];
const spectrum=WAVES.map(([x,z,length,steep,speed],i)=>{
  const k=2*Math.PI/length, n=Math.hypot(x,z);
  return {x:x/n,z:z/n,k,amp:steep/k,omega:k*Math.sqrt(9.8/k)*speed,seed:i*1.73};
});
const SCALE = { storm: 1.05, dusk: 0.6, night: 0.45, daybreak: 0.38, dawn: 0.42 };
const MAX_SHIFT=spectrum.reduce((sum,w)=>sum+w.amp,0)*Math.max(...Object.values(SCALE));

function triangleHeight(x,z,a,b,c){
  const bx=b.x-a.x,bz=b.z-a.z,cx=c.x-a.x,cz=c.z-a.z,px=x-a.x,pz=z-a.z;
  const det=bx*cz-bz*cx;
  if(Math.abs(det)<1e-8)return NaN;
  const u=(px*cz-pz*cx)/det,v=(bx*pz-bz*px)/det;
  return u>=-1e-6&&v>=-1e-6&&u+v<=1.000001 ? a.y+u*(b.y-a.y)+v*(c.y-a.y) : NaN;
}

// Periodic wind-ripple slopes (RG), foam islands (B) and wind patches (A).
// Mip filtering averages opposing slopes once their crests become subpixel.
function rippleField() {
  const size=128, height=new Float32Array(size*size), pixels=new Uint8Array(size*size*4);
  const index=(x,y)=>(y&(size-1))*size+(x&(size-1));
  for(let y=0;y<size;y++)for(let x=0;x<size;x++){
    const u=x/size*2*Math.PI, v=y/size*2*Math.PI, i=index(x,y);
    const fold=.73*Math.sin(2*u-v)+.51*Math.sin(u+3*v);
    const patch=.5+.23*Math.cos(2*u+v)+.16*Math.sin(3*v-u)+.11*Math.cos(3*u-2*v);
    const long=Math.sin(4*u+9*v+fold);
    const short=Math.sin(-8*u+11*v-1.3*fold);
    height[i]=(.54+.27*patch)*long+.52*(1-patch)*short+.24*Math.sin(17*u+7*v+2*fold);
    const filaments=1-Math.abs(.60*long+.40*short);
    pixels[i*4+2]=255*filaments;
    pixels[i*4+3]=255*patch;
  }
  for(let y=0;y<size;y++)for(let x=0;x<size;x++){
    const i=index(x,y)*4;
    pixels[i]=128+110*(height[index(x+1,y)]-height[index(x-1,y)]);
    pixels[i+1]=128+110*(height[index(x,y+1)]-height[index(x,y-1)]);
  }
  const tex=new THREE.DataTexture(pixels,size,size);
  tex.wrapS=tex.wrapT=THREE.RepeatWrapping;
  tex.generateMipmaps=true;tex.minFilter=THREE.LinearMipmapLinearFilter;tex.magFilter=THREE.LinearFilter;
  tex.needsUpdate=true;
  return tex;
}

// A continuous rectilinear grid (no T junctions): keep more samples beside
// the hull, then increase spacing toward the fog. Snap to the coarsest step
// so all three bands keep their phase relative to the island as the eye moves.
function waveAxes(quality){
  const bands=quality==='high'?[[60,.625]]:quality==='low'?[[9,.75],[24,1.5],[60,3]]:[[12.5,.625],[32.5,1.25],[60,2.5]];
  const half=[0];
  for(const [end,step] of bands)for(let x=half.at(-1)+step;x<=end;x+=step)half.push(x);
  return {axis:[...half.slice(1).reverse().map(x=>-x),...half],bands};
}

function axisCell(axis,value){
  let lo=0,hi=axis.length-1;
  while(lo+1<hi){const m=(lo+hi)>>1;if(axis[m]<=value)lo=m;else hi=m;}
  return lo;
}

export class Ocean {
  constructor({ world, sea, walkables, tideProfile, canal = false, bakedShore, viewIndices }) {
    this.world = world;
    this.canal = canal;
    this.level = sea.getWorldPosition(new THREE.Vector3()).y;
    const low = world.qualityName === 'low';
    const grid=waveAxes(world.qualityName);
    this.axis=grid.axis;this.bands=grid.bands;
    this.step=grid.bands[0][1];this.snapStep=grid.bands.at(-1)[1];
    this.waveGrid=new Map();
    this.wavePoints=[];
    this.waveNeighbors=[];
    // Most queries hit their nominal cell; check farther neighbours only when
    // horizontal displacement has carried another triangle over this X/Z.
    const extent=Math.ceil(MAX_SHIFT/this.step);
    for(let x=-extent;x<=extent;x++)for(let z=-extent;z<=extent;z++)this.waveNeighbors.push([x,z]);
    this.waveNeighbors.sort(([ax,az],[bx,bz])=>ax*ax+az*az-bx*bx-bz*bz);

    this.uniforms = {
      uTime: { value: 0 },
      uTideLine:{value:tideProfile?.texture??null},
      uTideBounds:{value:tideProfile?.bounds??new THREE.Vector4(0,0,0,0)},
      uWave: { value: canal ? .105 : .4 },
      uHull:{value:new THREE.Vector4(1e5,1e5,0,1)},
      uBeacon:{value:new THREE.Vector3(1,0,0)},
      uWakeOn:{value:0}, uWakeMap:{value:null}, uWakeBounds:{value:new THREE.Vector3()},
      uCenter: { value: new THREE.Vector2() },
      uLevel: { value: this.level },
      uHeight: { value: null },
      uHBox: { value: new THREE.Vector4(0, 0, 0, 0) }, // 高度图覆盖范围：minX, minZ, sizeX, sizeZ
      uHRange: { value: new THREE.Vector2(this.level - 6, 10) }, // 高度编码：最低高度、范围
      uRipples: {value:rippleField()},
      uDetail: { value: low ? 0 : 1 }
    };
    if(bakedShore)this.installShore(bakedShore);
    else this.bakeHeight(walkables);

    const waterMaterial = distant=>{
      const m=new THREE.MeshStandardMaterial({color:0x2c5a72,roughness:.26,metalness:0,envMapIntensity:.39});
      m.onBeforeCompile=shader=>this.patch(shader,distant);
      m.customProgramCacheKey=()=>`coastal-water-v4-${distant?'far':'near'}-${world.qualityName}`;
      return m;
    };
    const mat=waterMaterial(false);
    this.material=mat;
    const side=this.axis.length;
    const nearGeo=new THREE.PlaneGeometry(120,120,side-1,side-1);
    nearGeo.rotateX(-Math.PI/2);
    const positions=nearGeo.attributes.position;
    for(let z=0;z<side;z++)for(let x=0;x<side;x++)
      positions.setXYZ(z*side+x,this.axis[x],0,this.axis[z]);
    this.near=new THREE.Mesh(nearGeo,mat);
    if(viewIndices){
      // Keep exactly the same triangles and wave samples at the edges of
      // neighbouring tiles. The sphere also bounds maximum storm displacement.
      const index=nearGeo.index.array,original=index.slice(),spans=[];
      let write=0;
      for(let z=0;z<side-1;z+=8)for(let x=0;x<side-1;x+=8){
        const lastX=Math.min(x+8,side-1),lastZ=Math.min(z+8,side-1),start=write;
        for(let row=z;row<lastZ;row++){
          const first=(row*(side-1)+x)*6,len=(lastX-x)*6;
          index.set(original.subarray(first,first+len),write);write+=len;
        }
        const ax=this.axis;
        const center=new THREE.Vector3((ax[x]+ax[lastX])*.5,0,(ax[z]+ax[lastZ])*.5);
        const radius=Math.hypot(ax[lastX]-ax[x],ax[lastZ]-ax[z])*.5+MAX_SHIFT+.02;
        spans.push({start,count:write-start,sphere:new THREE.Sphere(center,radius),visible:true});
      }
      viewIndices.add(this.near,spans);
    }
    // The border is exactly flat; the outer patch meets it edge to edge.
    const FAR = 2400;
    const shape = new THREE.Shape([new THREE.Vector2(-FAR, -FAR), new THREE.Vector2(FAR, -FAR), new THREE.Vector2(FAR, FAR), new THREE.Vector2(-FAR, FAR)]);
    const h = 60;
    shape.holes.push(new THREE.Path([new THREE.Vector2(-h, -h), new THREE.Vector2(-h, h), new THREE.Vector2(h, h), new THREE.Vector2(h, -h)]));
    const farGeo = new THREE.ShapeGeometry(shape);
    farGeo.rotateX(-Math.PI / 2);
    const farMat=waterMaterial(true);
    farMat.color=mat.color; // Lighting.setWaters updates the near and far colour together.
    this.far=new THREE.Mesh(farGeo,farMat);
    for (const m of [this.near, this.far]) {
      m.position.y = this.level;
      m.frustumCulled = false;
      m.receiveShadow = true;
      m.name = 'ocean';
      world.scene.add(m);
    }
    sea.visible = false; // 原来的平面不要了（它的名字和锚点还留着）
  }

  // 从正上方把地面高度"拍"进一张图（只做一次）
  bakeHeight(walkables) {
    const box = new THREE.Box3();
    for (const m of walkables) box.expandByObject(m);
    if (box.isEmpty()) return;
    const pad = 20;
    const minX = box.min.x - pad, minZ = box.min.z - pad;
    const sx = box.max.x - box.min.x + pad * 2, sz = box.max.z - box.min.z + pad * 2;
    const RES = 1024;
    const rt = new THREE.WebGLRenderTarget(RES, Math.max(64, Math.round(RES * sz / sx)), { depthBuffer: true });
    const cam = new THREE.OrthographicCamera(-sx / 2, sx / 2, sz / 2, -sz / 2, 0.1, 400);
    cam.position.set(minX + sx / 2, box.max.y + 50, minZ + sz / 2);
    cam.up.set(0, 0, -1);
    cam.lookAt(minX + sx / 2, 0, minZ + sz / 2);
    cam.layers.set(5);
    const [lo, range] = [this.uniforms.uHRange.value.x, this.uniforms.uHRange.value.y];
    const over = new THREE.ShaderMaterial({
      vertexShader: 'varying float vY; void main(){ vec4 w = modelMatrix * vec4(position, 1.0); vY = w.y; gl_Position = projectionMatrix * viewMatrix * w; }',
      fragmentShader: `varying float vY; void main(){ gl_FragColor = vec4(clamp((vY - ${lo.toFixed(3)}) / ${range.toFixed(3)}, 0.0, 1.0), 0.0, 0.0, 1.0); }`,
      side: THREE.DoubleSide
    });
    const r = this.world.renderer;
    const scene = this.world.scene;
    const prevOverride = scene.overrideMaterial, prevBg = scene.background, prevFog = scene.fog;
    for (const m of walkables) m.layers.enable(5);
    scene.overrideMaterial = over;
    scene.background = null;
    scene.fog = null;
    const prevRT = r.getRenderTarget();
    const clear = r.getClearColor(new THREE.Color()), clearA = r.getClearAlpha();
    r.setClearColor(0x000000, 1); // 没有地面的地方 = 很深
    r.setRenderTarget(rt);
    r.clear();
    r.render(scene, cam);
    r.setRenderTarget(prevRT);
    r.setClearColor(clear, clearA);
    scene.overrideMaterial = prevOverride;
    scene.background = prevBg;
    scene.fog = prevFog;
    for (const m of walkables) m.layers.disable(5);
    over.dispose();
    // 读回来，再算每个点离最近的陆地有多远（地图的地面在海岸线就断了，没有海底：
    // 离岸越远当作越深，这样整条海岸都有一段浅水和白浪）。R = 地面高度，G = 离岸距离（0–25 米）
    const W = rt.width, H = rt.height;
    const px = new Uint8Array(W * H * 4);
    r.readRenderTargetPixels(rt, 0, 0, W, H, px);
    rt.dispose();
    // 只有"缓坡的岸"（比海面高不到 0.7 米的地面：沙滩、礁石滩）才算岸：码头的石墙、堤岸边的水是深的，没有浅水和白浪
    const landMin = Math.round(((this.level - 0.05) - lo) / range * 255);
    const beachMax = Math.round(((this.level + 0.7) - lo) / range * 255);
    const INF = 1e9;
    const d = new Float32Array(W * H);
    // 先算每个陆地点离水多远：太窄的陆地（码头栈道、栏杆）不算岸，只有宽度 1.5 米以上的地面才算
    const mPx = sx / W;
    const land = new Float32Array(W * H);
    for (let i = 0; i < W * H; i++) land[i] = px[i * 4] >= landMin ? INF : 0;
    chamfer(land, W, H);
    for (let i = 0; i < W * H; i++) { const v = px[i * 4]; d[i] = v >= landMin && v <= beachMax && land[i] * mPx >= 1.5 ? 0 : INF; }
    chamfer(d, W, H);
    const mPerPx = sx / W;
    // 岸的起点退到了陆地里 1.5 米处，减回来
    for (let i = 0; i < W * H; i++) {
      const offshore = Math.max(0, d[i] * mPerPx - 1.5);
      px[i * 4 + 1] = Math.min(255, Math.round(offshore / 25 * 255));
      // The water shader reads RGB. A keeps the existing distance transforms
      // on both sides of the waterline for the listener on land or afloat.
      const distance = land[i] > 0 ? land[i] * mPerPx : offshore;
      px[i * 4 + 3] = Math.min(255, Math.round(distance / 64 * 255));
    }
    this.installShore({px,W,H,minX,minZ,sx,sz,lo,range,level:this.level});
  }

  installShore(shore){
    const {px,W,H,minX,minZ,sx,sz}=shore;
    const tex = new THREE.DataTexture(px, W, H, THREE.RGBAFormat);
    tex.minFilter = tex.magFilter = THREE.LinearFilter;
    tex.needsUpdate = true;
    this.heightTex = tex;
    // 给礁石用：岸线附近哪里是浅水（rocks.js 读）
    this.shore = shore;
    this.uniforms.uHeight.value = tex;
    this.uniforms.uHBox.value.set(minX, minZ, sx, sz);
  }

  shoreDistance(x,z) {
    const s=this.shore;
    if(!s)return null;
    const u=(x-s.minX)/s.sx, v=1-(z-s.minZ)/s.sz;
    if(u<0||v<0||u>=1||v>=1)return 64;
    const i=Math.floor(v*s.H)*s.W+Math.floor(u*s.W);
    return s.px[i*4+3]*64/255;
  }

  markRockEdges(spots) {
    const s=this.shore;
    if(!s)return;
    for(const {p,size,rot} of spots){
      const cx=(p.x-s.minX)*s.W/s.sx,cy=(1-(p.z-s.minZ)/s.sz)*s.H;
      const r=size*.5+1, dx=Math.ceil(r*s.W/s.sx),dy=Math.ceil(r*s.H/s.sz);
      const co=Math.cos(rot),si=Math.sin(rot);
      for(let y=Math.max(0,Math.floor(cy)-dy);y<=Math.min(s.H-1,Math.ceil(cy)+dy);y++){
        for(let x=Math.max(0,Math.floor(cx)-dx);x<=Math.min(s.W-1,Math.ceil(cx)+dx);x++){
          const ax=(x+.5-cx)*s.sx/s.W,az=(cy-y-.5)*s.sz/s.H;
          const edge=Math.hypot(ax*co-az*si,(ax*si+az*co)*1.34)-size*.37;
          const i=4*(y*s.W+x)+2;
          s.px[i]=Math.max(s.px[i],Math.round(255*(1-THREE.MathUtils.smoothstep(Math.abs(edge),.05,.78))));
        }
      }
    }
    this.heightTex.needsUpdate=true;
  }

  patch(shader,distant=false) {
    Object.assign(shader.uniforms,this.uniforms);
    const common=`
      uniform float uTime,uWave,uLevel,uDetail;
      uniform vec2 uCenter,uHRange;
      uniform vec4 uHBox,uTideBounds;
      uniform sampler2D uHeight;
      varying vec3 vOceanW,vWaveNormal;
      varying float vCrest;
      vec2 coastSample(vec2 xz){
        if(uHBox.z<=0.)return vec2(50.,0.);
        vec2 uv=(xz-uHBox.xy)/uHBox.zw;
        if(any(lessThan(uv,vec2(0.)))||any(greaterThan(uv,vec2(1.))))return vec2(50.,0.);
        vec3 t=texture2D(uHeight,vec2(uv.x,1.-uv.y)).rgb;
        float dist=t.g*7.,ground=uLevel-(uHRange.x+t.r*uHRange.y);
        return vec2(t.r<=.001?dist:max(dist,ground>0.?ground:.8),t.b);
      }\n`;
    shader.vertexShader=common+shader.vertexShader.replace('#include <begin_vertex>',distant?`
      vec3 transformed=position;
      vWaveNormal=vec3(0.,1.,0.);vCrest=0.;
      vOceanW=(modelMatrix*vec4(position,1.)).xyz;`:`
      vec4 ow=modelMatrix*vec4(position,1.);
      float fade=1.-smoothstep(35.,58.,length(ow.xz-uCenter));
      float lee=uTideBounds.y>0.? (1.-smoothstep(29.,52.,abs(ow.x+31.)))*smoothstep(28.,38.,ow.z)*(1.-smoothstep(53.,75.,ow.z)) : 0.;
      float amplitude=uWave*fade*mix(.25,1.,smoothstep(0.,3.,coastSample(ow.xz).x))*(1.-.38*lee);
      vec2 gridDelta=abs(ow.xz-uCenter);
      float footprint=${this.footprintSource('max(gridDelta.x,gridDelta.y)')};
      vec3 disp=vec3(0.), tangent=vec3(1.,0.,0.), bitangent=vec3(0.,0.,1.);
      float crest=0.;
      ${spectrum.map(w=>`{
        vec2 dir=vec2(${w.x.toFixed(6)},${w.z.toFixed(6)});
        float k=${w.k.toFixed(6)},a=amplitude*${w.amp.toFixed(6)}*(1.-smoothstep(${(2*Math.PI/w.k*.34).toFixed(6)},${(2*Math.PI/w.k*.90).toFixed(6)},footprint));
        float warp=dot(ow.xz,vec2(.064,-.037))+${w.seed.toFixed(4)};
        float phase=k*dot(dir,ow.xz)-${w.omega.toFixed(6)}*uTime+.69*sin(warp);
        float sn=sin(phase),cs=cos(phase);
        vec2 grad=k*dir+.69*cos(warp)*vec2(.064,-.037);
        disp+=a*vec3(dir.x*cs,sn,dir.y*cs);
        vec3 derivative=a*vec3(-dir.x*sn,cs,-dir.y*sn);
        tangent+=derivative*grad.x;bitangent+=derivative*grad.y;
        crest+=max(0.,sn)*k*a;
      }`).join('\n')}
      vec3 transformed=position+disp;
      vWaveNormal=normalize(cross(bitangent,tangent));vCrest=crest;
      vOceanW=(modelMatrix*vec4(transformed,1.)).xyz;
    `);
    shader.fragmentShader='uniform vec3 uBeacon; uniform sampler2D uTideLine,uRipples; uniform vec4 uHull; uniform sampler2D uWakeMap; uniform vec3 uWakeBounds; uniform float uWakeOn;\n'+common+shader.fragmentShader
      .replace('#include <color_fragment>',`
        #include <color_fragment>
        vec2 coast=coastSample(vOceanW.xz);
        float depthHere=coast.x,offshore=smoothstep(14.,56.,length(cameraPosition-vOceanW));
        vec2 shoreP=vOceanW.xz;
        float tx=(shoreP.x-uTideBounds.x)/max(.01,uTideBounds.y);
        float swash=0.,shelfWeight=0.;
        if(uTideBounds.y>0. && tx>0. && tx<1. && shoreP.y>30. && shoreP.y<58.){
          vec2 profile=texture2D(uTideLine,vec2(tx,.5)).rg;
          float line=uTideBounds.z+profile.x*uTideBounds.w;
          float run=profile.y*8.;
          swash=shoreP.y-line+(vOceanW.y-uLevel)*run;
          // Bathymetry ends at the edge of the exported mesh. Interpolating
          // that last vertex height against the zero/no-data texel invents
          // a deep polygonal trench. Continue the surveyed cross-shore slope
          // for the optical depth only, fading offshore and before the quay.
          shelfWeight=smoothstep(0.,.06,min(tx,1.-tx))*smoothstep(1.8,4.6,abs(shoreP.x+10.));
          float depthWeight=shelfWeight*(1.-smoothstep(8.,14.,swash))*(1.-smoothstep(54.,58.,shoreP.y));
          depthHere=mix(depthHere,max(0.,swash/max(.5,run)),depthWeight);
        }
        float shallow=1.-smoothstep(0.,3.2,depthHere);
        diffuseColor.rgb=mix(diffuseColor.rgb,diffuseColor.rgb*.57+vec3(.035,.108,.084),shallow*.8);
        // Two scales travelling across one another. Low quality only reads the
        // first field. Keep the far horizon free of unresolved normal detail.
        vec2 capSlope=vec2(0.);
        float islands=.45, windPatch=.5;
        #ifndef OUTER_OCEAN
        if(offshore<.995){
          vec2 wind=shoreP*.145+vec2(-.043,.027)*uTime;
          vec4 rip=texture2D(uRipples,wind);
          capSlope=rip.rg*2.-1.;
          islands=rip.b;windPatch=rip.a;
          if(uDetail>.5){
            mat2 crossWind=mat2(.80,.60,-.60,.80);
            vec4 fine=texture2D(uRipples,crossWind*(shoreP*.31)+vec2(.067,-.039)*uTime);
            capSlope+=.53*(fine.rg*2.-1.)*crossWind;
            islands=.64*islands+.36*fine.b;
          }
        }
        #endif
        float foamBits=smoothstep(.47,.84,islands);
        float shoreFoam=0.,crestFoam=0.;
        #ifdef OUTER_OCEAN
        if(depthHere<3.2||shelfWeight>0.||coast.y>.001){
        #endif
        float band=sin(depthHere*9.+uTime*1.75+.9*sin(shoreP.x*.69)+.45*sin(shoreP.y*1.9));
        float breakup=.5+.5*sin(shoreP.x*2.3+sin(shoreP.y*1.9+uTime*.6)*2.)*sin(shoreP.y*2.7-uTime*.6);
        float lace=smoothstep(.36,.85,breakup);
        shoreFoam=(1.-smoothstep(.02,1.15,depthHere))*smoothstep(.27,.94,band)*(.22+.72*lace);
        if(shelfWeight>0.){
          // The front follows the current wave/slope intersection. Larger sets
          // leave a fading second fringe in the retreating sheet of water.
          float setPhase=.95*uTime+.31*shoreP.x+.52*sin(.19*shoreP.x);
          float surge=.5+.5*sin(setPhase);
          float runup=.14+.24*surge+.14*(islands-.5);
          float lip=1.-smoothstep(.035,.31+.12*surge,abs(swash-runup));
          float retreat=.5-.5*cos(setPhase);
          float wash=smoothstep(.17,.44,swash)*(1.-smoothstep(.60,1.57,swash));
          float fringe=lip*(.13+.59*foamBits)*(.61+.39*surge)+wash*foamBits*lace*(.08+.35*retreat);
          shoreFoam=mix(shoreFoam,fringe,shelfWeight);
          float shoal=(1.-smoothstep(.2,4.7,swash))*shelfWeight;
          diffuseColor.rgb=mix(diffuseColor.rgb,vec3(.125,.188,.151),shoal*.72);
        }
        shoreFoam=max(shoreFoam,coast.y*smoothstep(-.4,.80,band)*(.23+.70*lace));
        crestFoam=smoothstep(.31,.60,vCrest)*smoothstep(.50,1.,uWave)*lace*.8;
        #ifdef OUTER_OCEAN
        }
        #endif
        float trail=0., disturbed=0.;
        #ifndef OUTER_OCEAN
        if(uWakeOn>.5){
          vec2 local=(vOceanW.xz-uWakeBounds.xy)*uWakeBounds.z;
          if(all(greaterThan(local,vec2(0.)))&&all(lessThan(local,vec2(1.)))){
            vec4 wake=texture2D(uWakeMap,vec2(local.x,1.-local.y));
            trail=wake.r*wake.a;
            disturbed=wake.g*wake.a;
          }
        }
        #endif
        float foam=clamp(shoreFoam+crestFoam+trail*(.36+.64*foamBits),0.,1.);
        ${this.canal?`float reflected=dot(diffuseColor.rgb,vec3(.24,.64,.12));
        diffuseColor.rgb=mix(diffuseColor.rgb,vec3(.94,1.04,.91)*reflected,.76);
        foam=shoreFoam*.19+crestFoam*.26+trail*(.36+.64*foamBits);`:''}
        diffuseColor.rgb=mix(diffuseColor.rgb,vec3(.72,.78,.77),clamp(foam,0.,1.));
        // A soft contact shadow anchors the boat while the crests pass beneath it.
        #ifndef OUTER_OCEAN
        vec2 hullOffset=vOceanW.xz-uHull.xy;
        if(dot(hullOffset,hullOffset)<7.){
          vec2 local=vec2(dot(hullOffset,uHull.zw),dot(hullOffset,vec2(-uHull.w,uHull.z)));
          float contact=1.-smoothstep(.56,1.15,length(local/vec2(2.10,.93)));
          diffuseColor.rgb*=1.-.40*contact*(1.-foam);
        }
        #endif
      `)
      .replace('#include <emissivemap_fragment>',`
        #include <emissivemap_fragment>
        if(uBeacon.z>.001){
          vec2 delta=vOceanW.xz-vec2(-110.,60.);
          float along=dot(delta,uBeacon.xy);
          if(along>40. && along<120.){
            float side=abs(dot(delta,vec2(-uBeacon.y,uBeacon.x)));
            float vertical=abs(9.64-.092*along-vOceanW.y);
            float stripe=1.-smoothstep(.23,1.+.041*along,side);
            float slope=1.-smoothstep(.28,.6+.041*along,vertical);
            float fade=smoothstep(40.,57.,along)*(1.-smoothstep(97.,120.,along));
            vec3 toTower=normalize(vec3(-uBeacon.x,.092,-uBeacon.y));
            vec3 halfLight=normalize(toTower+normalize(cameraPosition-vOceanW));
            float facet=max(0.,dot(nW,toTower));
            float sheen=pow(max(0.,dot(nW,halfLight)),28.);
            float glint=(.043+1.42*facet+.64*sheen)*(.14+.86*smoothstep(.31,.79,islands));
            totalEmissiveRadiance+=vec3(.22,.167,.091)*uBeacon.z*stripe*slope*fade*glint;
          }
        }`)
      .replace('#include <roughnessmap_fragment>',`
        #include <roughnessmap_fragment>
        float windRough=mix(.025,.105,windPatch);
        roughnessFactor=mix(roughnessFactor+windRough+.052*offshore+.085*disturbed,.85,foam);`)
      .replace('#include <normal_fragment_begin>',`
        vec3 nW=normalize(mix(vWaveNormal,vec3(0.,1.,0.),.10+.55*offshore));
        float windStrength=(.123+.086*windPatch+.072*disturbed)*(.76+.39*uWave);
        nW=normalize(nW+vec3(capSlope.x,0.,capSlope.y)*windStrength*(1.-offshore));
        float faceDirection=gl_FrontFacing?1.:-1.;
        vec3 normal=normalize((viewMatrix*vec4(nW,0.)).xyz);
        vec3 nonPerturbedNormal=normal;`);
    if(distant)shader.fragmentShader='#define OUTER_OCEAN\n'+shader.fragmentShader;
  }

  footprintSource(range){
    let expr=this.step.toFixed(6);
    for(let i=1;i<this.bands.length;i++){
      const [r]=this.bands[i-1],step=this.bands[i][1];
      expr=`mix(${expr},${step.toFixed(6)},smoothstep(${(r-3).toFixed(6)},${(r+3).toFixed(6)},${range}))`;
    }
    return expr;
  }

  gridFootprint(range){
    let value=this.step;
    for(let i=1;i<this.bands.length;i++){
      const [r]=this.bands[i-1];
      value=THREE.MathUtils.lerp(value,this.bands[i][1],THREE.MathUtils.smoothstep(range,r-3,r+3));
    }
    return value;
  }

  setTime(name) {
    const shelter=this.canal ? (name==='storm' ? .55 : .26) : 1;
    this.waveTarget=(SCALE[name] ?? .4)*shelter;
  }

  // Match the height texture's linear filtering, including its half-texel offset.
  waterDepth(x,z) {
    const s=this.shore, u=this.uniforms;
    if(!s)return 50;
    const tx=(x-s.minX)/s.sx,tz=1-(z-s.minZ)/s.sz;
    if(tx<0||tz<0||tx>1||tz>1)return 50;
    const fx=THREE.MathUtils.clamp(tx*s.W-.5,0,s.W-1),fz=THREE.MathUtils.clamp(tz*s.H-.5,0,s.H-1);
    const ix=Math.floor(fx),iz=Math.floor(fz),dx=fx-ix,dz=fz-iz;
    const a=4*(iz*s.W+ix),b=ix+1<s.W?a+4:a,c=iz+1<s.H?a+4*s.W:a,d=c+b-a;
    const px=s.px, ab=(1-dx)*(1-dz), bb=dx*(1-dz), cb=(1-dx)*dz, db=dx*dz;
    const height=(px[a]*ab+px[b]*bb+px[c]*cb+px[d]*db)/255;
    const dist=(px[a+1]*ab+px[b+1]*bb+px[c+1]*cb+px[d+1]*db)*7/255;
    const depth=this.level-(u.uHRange.value.x+height*u.uHRange.value.y);
    return height<=.001 ? dist : Math.max(dist,depth>0?depth:.8);
  }

  // Sample each rendered mesh corner once per frame, even when multiple feet,
  // oars and fish query the same patch. The plane grid is snapped to this step.
  wavePoint(ix,iz) {
    const key=ix*65536+iz;
    let point=this.waveGrid.get(key);
    if(point)return point;
    const slot=this.waveGrid.size;
    point=this.wavePoints[slot]??(this.wavePoints[slot]=new THREE.Vector3());
    this.waveGrid.set(key,point);
    const x=this.near.position.x+this.axis[ix],z=this.near.position.z+this.axis[iz],u=this.uniforms;
    point.set(x,this.level,z);
    const fade=1-THREE.MathUtils.smoothstep(Math.hypot(x-u.uCenter.value.x,z-u.uCenter.value.y),35,58);
    if(!fade)return point;
    const lee=u.uTideBounds.value.y>0 ? (1-THREE.MathUtils.smoothstep(Math.abs(x+31),29,52))*
      THREE.MathUtils.smoothstep(z,28,38)*(1-THREE.MathUtils.smoothstep(z,53,75)) : 0;
    const amp=u.uWave.value*fade*(.25+.75*THREE.MathUtils.smoothstep(this.waterDepth(x,z),0,3))*(1-.38*lee);
    const footprint=this.gridFootprint(Math.max(Math.abs(x-u.uCenter.value.x),Math.abs(z-u.uCenter.value.y)));
    for (const w of spectrum) {
      const phase=w.k*(w.x*x+w.z*z)-w.omega*u.uTime.value+.69*Math.sin(x*.064-z*.037+w.seed);
      const len=2*Math.PI/w.k, a=amp*w.amp*(1-THREE.MathUtils.smoothstep(footprint,len*.34,len*.90)),shift=a*Math.cos(phase);
      point.x+=w.x*shift;point.y+=a*Math.sin(phase);point.z+=w.z*shift;
    }
    return point;
  }

  surfaceY(x,z) {
    const localX=x-this.near.position.x,localZ=z-this.near.position.z;
    if(Math.abs(localX)>=60||Math.abs(localZ)>=60)return this.level;
    const ix=axisCell(this.axis,localX),iz=axisCell(this.axis,localZ);
    for(const [dx,dz] of this.waveNeighbors){
      const i=ix+dx,j=iz+dz;
      if(i<0||j<0||i>=this.axis.length-1||j>=this.axis.length-1)continue;
      const b=this.wavePoint(i,j+1),d=this.wavePoint(i+1,j);
      const h=triangleHeight(x,z,this.wavePoint(i,j),b,d);
      if(Number.isFinite(h))return h;
      const upper=triangleHeight(x,z,this.wavePoint(i+1,j+1),b,d);
      if(Number.isFinite(upper))return upper;
    }
    return this.level;
  }

  update(dt, camera) {
    this.uniforms.uTime.value += dt;
    if (this.waveTarget != null) this.uniforms.uWave.value += (this.waveTarget - this.uniforms.uWave.value) * Math.min(1, dt * 0.4);
    // 跟着镜头，对齐到网格间距
    const s = this.snapStep;
    const x = Math.round(camera.position.x / s) * s;
    const z = Math.round(camera.position.z / s) * s;
    this.near.position.x = this.far.position.x = x;
    this.near.position.z = this.far.position.z = z;
    this.uniforms.uCenter.value.set(camera.position.x, camera.position.z);
    this.waveGrid.clear();
  }
}

// 两遍斜角距离变换（单位：像素）：0 的点是起点，其他点算出离最近起点的距离
function chamfer(d, W, H) {
  const A = 1, B = 1.4142;
  for (let y = 0; y < H; y++) for (let x = 0; x < W; x++) {
    const i = y * W + x; let v = d[i];
    if (x > 0) v = Math.min(v, d[i - 1] + A);
    if (y > 0) { v = Math.min(v, d[i - W] + A); if (x > 0) v = Math.min(v, d[i - W - 1] + B); if (x < W - 1) v = Math.min(v, d[i - W + 1] + B); }
    d[i] = v;
  }
  for (let y = H - 1; y >= 0; y--) for (let x = W - 1; x >= 0; x--) {
    const i = y * W + x; let v = d[i];
    if (x < W - 1) v = Math.min(v, d[i + 1] + A);
    if (y < H - 1) { v = Math.min(v, d[i + W] + A); if (x < W - 1) v = Math.min(v, d[i + W + 1] + B); if (x > 0) v = Math.min(v, d[i + W - 1] + B); }
    d[i] = v;
  }
}
