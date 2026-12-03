// 风格化画面（2026-11-28 定的新方向）：不再追"写实"，改成统一配色、柔和、像插画的海边小镇。
//
//   - 地图材质按名字换成一套调过的配色（白墙、浅蓝墙、红瓦、木头、沙、草……）。
//     原来的扫描贴图不扔：只取它"比周围亮还是暗"的那一点起伏，轻轻压在纯色上（像画上去的笔触），
//     不再出现照片的颜色和杂乱细节。
//   - 烘焙的 AO / GI 照旧用（墙根、屋檐下的柔和暗部，是风格化画面最需要的东西）。
//   - 脏污、水渍、贴花这类"写实专用"的层直接藏起来。
//   - 人物：贴图稍微柔化、颜色饱和一点，减弱照片感（真正的风格化人物模型以后再换）。
//   - 树叶、树皮、礁石：同样换成配色 + 轻笔触。
//
// 网址加 ?look=real 回到写实版，?look=classic 回到最早的样子（对比用）。

import * as THREE from 'three';

// [材质名规则, 颜色, 笔触强度（0 = 纯色，1 = 原贴图的明暗起伏全保留）]
// 顺序有意义：先匹配到的生效
const PALETTE = [
  [/^sea$|water|^ocean$/i, null],
  [/grime|patina|puddle|decal|marks|scars|wear/i, 'hide'],
  [/glass|sash/i, '#3e5f6b', 0.2],
  [/plaster_wall_blue/i, '#9cc9cf', 0.2],
  [/plaster_wall_old|tower/i, '#f3e8d2', 0.2],
  [/brick/i, '#c9765a', 0.5],
  [/roof_tile/i, '#c95a3e', 0.55],
  [/corrugated/i, '#7fa1a8', 0.45],
  [/rust|iron|metal/i, '#6f5d55', 0.35],
  [/wood_painted/i, '#4f97a6', 0.4],
  [/driftwood/i, '#cdbb9e', 0.5],
  [/oak|plank|dock|Coast|pine_bark|hut_cloth|weathered/i, '#ad855d', 0.55],
  [/coastal_rock/i, '#b0a999', 0.55],
  [/pave_road|Packed|lane/i, '#d2c3a5', 0.5],
  [/gravel|dirt|nursery/i, '#bf946a', 0.45],
  [/distant_hills/i, '#86b566', 0.35],
  [/grass_ground/i, '#8fbf62', 0.35],
  [/sand_damp_beach/i, '#a8946c', 0.45], // 沙滩在 coast_surface.js 里还会被提亮约 1.6 倍
  [/sand|Shell/i, '#e3cc9c', 0.45],
  [/denim/i, '#5a7896', 0.4],
  [/cloth|canvas|rope|trim|Enamel|printed/i, '#eadfc8', 0.4]
];
// 树和礁石（不在地图里，是代码加进来的）
const VEG = [
  [/^leaf_pine/i, '#4f8a4a', 0.6],
  [/^leaf_oak/i, '#6fa848', 0.6],
  [/^leaf_aspen/i, '#8fbd4f', 0.6],
  [/^bark_/i, '#7a5a44', 0.5],
  [/^rock_/i, '#8e9493', 0.7]
];

const LUMA = 'vec3(0.299, 0.587, 0.114)';

// 把 map_fragment 换掉：颜色来自 material.color（配色），贴图只贡献明暗起伏
function paintPatch(material, detail) {
  const prev = material.onBeforeCompile;
  const prevKey = material.customProgramCacheKey ? material.customProgramCacheKey() : '';
  material.userData.paintDetail = { value: detail };
  material.onBeforeCompile = (shader, renderer) => {
    if (prev) prev.call(material, shader, renderer);
    shader.uniforms.paintDetail = material.userData.paintDetail;
    shader.fragmentShader = 'uniform float paintDetail;\n' + shader.fragmentShader.replace('#include <map_fragment>', /* glsl */ `
      #ifdef USE_MAP
        vec4 sampledDiffuseColor = texture2D( map, vMapUv );
        // 加很大的 mip 偏移 = 这一片的平均颜色；当前像素比平均亮多少 = 笔触
        vec3 paintAvg = texture2D( map, vMapUv, 7.0 ).rgb;
        float paintK = dot( sampledDiffuseColor.rgb, ${LUMA} ) / max( dot( paintAvg, ${LUMA} ), 0.03 );
        // 把起伏压扁成几档，像颜料而不是照片
        paintK = floor( paintK * 6.0 + 0.5 ) / 6.0;
        diffuseColor.rgb *= mix( 1.0, clamp( paintK, 0.55, 1.45 ), paintDetail );
        diffuseColor.a *= sampledDiffuseColor.a;
      #endif
    `);
  };
  material.customProgramCacheKey = () => 'paint|' + prevKey;
}

const isLit = (m) => m && (m.isMeshStandardMaterial || m.isMeshLambertMaterial);

function paint(m, color, detail) {
  if (m.userData.stylized) return;
  m.userData.stylized = true;
  m.color.set(color);
  m.normalMap = null;          // 法线贴图的细碎凹凸是写实感的主要来源
  if (m.isMeshStandardMaterial) {
    m.roughnessMap = null;
    m.metalnessMap = null;
    m.roughness = 1;
    m.metalness = 0;
    m.envMapIntensity = Math.min(m.envMapIntensity ?? 1, 0.35);
  }
  if (m.map) paintPatch(m, detail);
  m.needsUpdate = true;
}

// 地图（town.glb）里的材质。烘焙光照挂完以后再调用（挂光照时会复制材质）
export function stylizeMap(root) {
  let n = 0;
  root.traverse((o) => {
    if (!o.isMesh || o.isSkinnedMesh) return;
    for (const m of [].concat(o.material)) {
      if (!isLit(m)) continue;
      const rule = PALETTE.find(([re]) => re.test(m.name || ''));
      if (!rule || rule[1] === null) continue;
      if (rule[1] === 'hide') { o.visible = false; continue; }
      const greylockBrick=m.userData.greylockBrick;
      paint(m, m.userData.paintColor || (greylockBrick?'#a97560':rule[1]), greylockBrick ? .94 : rule[2]); // 房子各自的颜色（house_dress.js）优先
      n++;
    }
  });
  return n;
}

// 树、礁石（材质名 leaf_* / bark_* / rock_*）
export function stylizeVegetation(root) {
  root.traverse((o) => {
    if (!o.isMesh) return;
    for (const m of [].concat(o.material)) {
      if (!isLit(m)) continue;
      const rule = VEG.find(([re]) => re.test(m.name || ''));
      if (rule) paint(m, rule[1], rule[2]);
    }
  });
}

// 卡通明暗（cel shading）：太阳光只分"亮面"和"暗面"两档，中间一条窄的柔边。
// 暗面保留一点太阳光（不死黑），其余靠环境光。只改直射光，环境光和烘焙光不变。
// 只改漫反射：高光仍用原来的 dotNL（暗面的高光如果也被抬起来，掠射角会爆白）
const TOON_FROM = 'reflectedLight.directDiffuse += irradiance * BRDF_Lambert( material.diffuseColor );';
const TOON_TO = 'reflectedLight.directDiffuse += mix( 0.22, 1.0, smoothstep( 0.02, 0.2, dot( geometryNormal, directLight.direction ) ) ) * directLight.color * BRDF_Lambert( material.diffuseColor );';
function toonLightsChunk() {
  const src = THREE.ShaderChunk.lights_physical_pars_fragment;
  return src.includes(TOON_FROM) ? src.replace(TOON_FROM, TOON_TO) : src;
}

// In the phone framing a face can fill half the screen during a conversation
// and only a few pixels on the pier. Let the native mip chain resolve the
// close texture and progressively simplify broad paint values in the distance.
function mobilePortrait(material) {
  const skin=/head|skin|brows|eyes/i.test(material.name);
  const cutout=material.alphaTest>0 || material.transparent;
  const previous=material.onBeforeCompile, oldKey=material.customProgramCacheKey();
  const direct=THREE.ShaderChunk.lights_physical_pars_fragment.replace(TOON_FROM,`
    float pigmentNL=dot(geometryNormal,directLight.direction);
    float penumbra=max(.025,.85*fwidth(pigmentNL));
    float lit=smoothstep(${skin?'-.12':'.01'}-penumbra,${skin?'.37':'.24'}+penumbra,pigmentNL);
    reflectedLight.directDiffuse+=(mix(.22,.87,lit)+.13*max(pigmentNL,0.0))*directLight.color*BRDF_Lambert(material.diffuseColor);`);
  material.onBeforeCompile=(shader,renderer)=>{
    previous.call(material,shader,renderer);
    shader.fragmentShader=shader.fragmentShader.replace('#include <lights_physical_pars_fragment>',direct)
      .replace('#include <map_fragment>',`
        #ifdef USE_MAP
          float distantBrush=smoothstep(2.4,10.,1./gl_FragCoord.w);
          vec4 ink=texture2D(map,vMapUv,${cutout?'0.':skin?'distantBrush*.85':'distantBrush*1.55'});
          float lum=max(dot(ink.rgb,${LUMA}),.0001);
          float levels=mix(${skin?'12.':'10.'},7.,distantBrush);
          float stroke=sqrt(lum)*levels;
          float tone=(floor(stroke)+smoothstep(.23,.77,fract(stroke)))/levels;
          float strength=mix(.44,.72,distantBrush)*smoothstep(.007,.045,lum);
          ink.rgb*=mix(1.,clamp(tone*tone/lum,.65,1.45),strength);
          float gray=dot(ink.rgb,${LUMA});
          ink.rgb=max(vec3(0.),mix(vec3(gray),ink.rgb,${skin?'1.11':'1.20'}));
          diffuseColor*=ink;
        #endif`);
  };
  material.customProgramCacheKey=()=>oldKey+'|mobile-portrait-'+Number(skin)+'-'+Number(cutout);
}

// 人物：照片贴图变成"画出来的"——
//   身体（衣服）：贴图大幅柔化 + 明暗分几档，布纹、皱褶的照片细节消失，只剩大色块；
//   脸：柔化得少一点（眉眼还在），同样分档；
//   明暗用卡通两档（toon），轮廓更像插画里的人。
export function stylizeCharacter(root) {
  root.traverse((o) => {
    if (!o.isMesh) return;
    for (const m of [].concat(o.material)) {
      if (!isLit(m) || m.userData.stylized) continue;
      m.userData.stylized = true;
      m.normalMap = null;
      m.roughness = Math.max(m.roughness ?? 1, 0.8);
      m.metalness = 0;
      if (typeof navigator!=='undefined' && navigator.maxTouchPoints>0) {
        mobilePortrait(m);m.needsUpdate=true;continue;
      }
      const head = /head/i.test(m.name || '');
      const blur = head ? 0.9 : 2.4;
      const prev = m.onBeforeCompile;
      m.onBeforeCompile = (shader, renderer) => {
        if (prev) prev.call(m, shader, renderer);
        shader.fragmentShader = shader.fragmentShader
          .replace('#include <lights_physical_pars_fragment>', toonLightsChunk())
          .replace('#include <map_fragment>', /* glsl */ `
          #ifdef USE_MAP
            vec4 sampledDiffuseColor = texture2D( map, vMapUv, ${blur.toFixed(1)} );
            sampledDiffuseColor.a = texture2D( map, vMapUv ).a;
            // 明暗分 6 档（保持颜色，只量化亮度），再饱和一点
            float cl = max( dot( sampledDiffuseColor.rgb, ${LUMA} ), 1e-3 );
            float q = floor( sqrt( cl ) * 6.0 + 0.5 ) / 6.0;
            q = q * q;
            // 很暗的像素（头发、睫毛层）不能用除法放大，比例限制在 0.6–1.6
            sampledDiffuseColor.rgb *= mix( 1.0, clamp( q / cl, 0.6, 1.6 ), 0.75 * smoothstep( 0.01, 0.05, cl ) );
            float cq = dot( sampledDiffuseColor.rgb, ${LUMA} );
            sampledDiffuseColor.rgb = max( mix( vec3( cq ), sampledDiffuseColor.rgb, 1.3 ), 0.0 );
            diffuseColor *= sampledDiffuseColor;
          #endif
        `);
      };
      m.customProgramCacheKey = () => 'char-paint-' + (head ? 'h' : 'b');
      m.needsUpdate = true;
    }
  });
}

// 草（grass.js）的根部 / 叶尖颜色（Color 用 #hex 建时已经自动换成线性空间）
export const GRASS_COLORS = {
  root: new THREE.Color('#4a7a30'),
  tip: new THREE.Color('#c2dc72')
};
