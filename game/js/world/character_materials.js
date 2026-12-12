import * as T from 'three';

const V=()=>new T.Vector3();
let poreTexture=null,poreUsers=0;
export function portraitFabric(mesh){
  const m=mesh.material.clone();mesh.material=m;
  // The stage uses a broad wash on the body. Work from the original coat,
  // cream blouse and denim atlas here; preserve neck and fingers on their rig.
  m.color.setHex(0xffffff);m.roughness=.94;m.metalness=0;m.normalScale.multiplyScalar(.78);
  m.onBeforeCompile=s=>{
    s.vertexShader='attribute float portraitHand; varying vec2 workCloth;\n'+s.vertexShader.replace('#include <begin_vertex>',
      '#include <begin_vertex>\nworkCloth=vec2(position.y,portraitHand);');
    s.fragmentShader='varying vec2 workCloth;\n'+s.fragmentShader.replace('#include <color_fragment>',`#include <color_fragment>
      float lightness=dot(diffuseColor.rgb,vec3(.24,.64,.12));
      float wool=smoothstep(.84,.99,workCloth.x)*(1.-smoothstep(1.41,1.49,workCloth.x))
        *(1.-smoothstep(.11,.52,workCloth.y))*(1.-smoothstep(.24,.49,lightness));
      diffuseColor.rgb=mix(diffuseColor.rgb,lightness*vec3(1.32,.57,.60),wool*.88);
    `);
  };
  m.customProgramCacheKey=()=> 'weigh-portrait-work-clothes';
}

// Sparse submillimetre relief under the original facial normal map. Filter it
// through mipmaps so it cannot turn into glitter when the camera pulls back.
function skinDetail(){
  const size=96,h=new Float32Array(size*size),data=new Uint8Array(size*size*4);
  let seed=861;const rand=()=>((seed=Math.imul(seed,1664525)+1013904223>>>0)/4294967296);
  const at=(x,y)=>((y+size)%size)*size+(x+size)%size;
  for(let i=0;i<310;i++){
    const x=rand()*size,y=rand()*size,rx=.65+rand()*.8,ry=rx*(.75+rand()*.55);
    for(let j=-3;j<=3;j++)for(let k=-3;k<=3;k++){
      const sx=Math.floor(x)+k,sy=Math.floor(y)+j,r=((sx-x)/rx)**2+((sy-y)/ry)**2;
      h[at(sx,sy)]+=.20*Math.exp(-r*.39)-Math.exp(-r*1.7);
    }
  }
  for(let y=0;y<size;y++)for(let x=0;x<size;x++){
    const i=4*at(x,y);data[i]=128+54*(h[at(x-1,y)]-h[at(x+1,y)]);
    data[i+1]=128+54*(h[at(x,y-1)]-h[at(x,y+1)]);data[i+2]=245;data[i+3]=255;
  }
  const tex=new T.DataTexture(data,size,size);tex.wrapS=tex.wrapT=T.RepeatWrapping;
  tex.magFilter=T.LinearFilter;tex.minFilter=T.LinearMipmapLinearFilter;
  tex.generateMipmaps=true;tex.needsUpdate=true;return tex;
}

function headLandmarks(mesh){
  // Eyes give a consistent local ruler across the differently sized Rocketbox
  // heads. A blink or current gaze must not move these bind-space masks.
  const sk=mesh.skeleton,eyePoints=[];
  for(const bone of sk.bones)if(/bip0[12][ _]?[lr][ _]?eye$/i.test(bone.name)){
    const i=sk.bones.indexOf(bone);
    eyePoints.push(V().setFromMatrixPosition(sk.boneInverses[i].clone().invert()).applyMatrix4(mesh.bindMatrix.clone().invert()));
  }
  const eyeCentre=eyePoints.length===2?V().addVectors(eyePoints[0],eyePoints[1]).multiplyScalar(.5):new T.Vector3(0,1.612,.038);
  const eyeScale=eyePoints.length===2?T.MathUtils.clamp(eyePoints[0].distanceTo(eyePoints[1])/.063,.80,1.22):1;


  return {eyeCentre,eyeScale};
}

export function portraitSkin(mesh){
  const {eyeCentre,eyeScale}=headLandmarks(mesh);
  const original=mesh.material,m=new T.MeshPhysicalMaterial();
  T.MeshStandardMaterial.prototype.copy.call(m,original);
  m.defines={STANDARD:'',PHYSICAL:''};
  m.metalness=0;m.specularIntensity=.57;m.clearcoat=.9;m.clearcoatRoughness=.095;
  m.normalScale.copy(original.normalScale).multiplyScalar(.64);
  const pores=poreTexture??=skinDetail();poreUsers++;
  function releasePores(){
    m.removeEventListener('dispose',releasePores);
    if(--poreUsers===0){pores.dispose();poreTexture=null;}
  }
  m.addEventListener('dispose',releasePores);
  m.onBeforeCompile=(s,r)=>{
    original.onBeforeCompile.call(original,s,r); // retain the working cap/hairline and the room's existing face fill
    s.uniforms.portraitEyes={value:eyeCentre};s.uniforms.portraitScale={value:eyeScale};
    s.uniforms.portraitPores={value:pores};
    s.vertexShader='attribute float portraitEye;uniform vec3 portraitEyes;uniform float portraitScale;varying float eyeSurface;varying vec3 headBind,scalpNormal;\n'+s.vertexShader.replace(
      '#include <begin_vertex>',`#include <begin_vertex>
      eyeSurface=portraitEye;headBind=(position-portraitEyes)/portraitScale;
      vec3 shell=vec3(headBind.x,(headBind.y+.018)*.56,(headBind.z+.077)*.81);
      #ifdef USE_SKINNING
        shell=mat3(skinMatrix)*shell;
      #endif
      scalpNormal=normalMatrix*shell;`);
    s.fragmentShader='uniform sampler2D portraitPores;varying float eyeSurface;varying vec3 headBind,scalpNormal;\n'+s.fragmentShader.replace('#include <roughnessmap_fragment>',`#include <roughnessmap_fragment>
      float eye=smoothstep(.60,.94,eyeSurface);
      // Preserve the dark iris and catch the cool bounce on the sclera.
      float sclera=eye*smoothstep(.15,.55,dot(diffuseColor.rgb,vec3(.21,.72,.07)));
      diffuseColor.rgb=mix(diffuseColor.rgb,vec3(.83,.79,.72),.34*sclera);
      float scalp=max(smoothstep(.045,.078,headBind.y),smoothstep(.055,.092,abs(headBind.x))*smoothstep(-.11,.01,headBind.y));
      float hairTone=(1.-smoothstep(.047,.16,dot(diffuseColor.rgb,vec3(.23,.66,.11))))
        *scalp*(1.-eye);
      float faceSide=1.-smoothstep(.066,.096,abs(headBind.x));
      float tip=exp(-dot((headBind.xy-vec2(0.,-.037))/vec2(.026,.040),(headBind.xy-vec2(0.,-.037))/vec2(.026,.040)))
        *smoothstep(.014,.034,headBind.z);
      float lips=faceSide*(1.-smoothstep(.003,.018,abs(headBind.y+.073)))
        *smoothstep(-.004,.021,headBind.z);
      float skinResponse=.48+.16*roughnessFactor-.10*tip-.10*lips;
      roughnessFactor=mix(mix(skinResponse,.63,hairTone),.19,eye);
    `).replace('#include <normal_fragment_maps>',`#include <normal_fragment_maps>
      normal=normalize(mix(normal,normalize(scalpNormal),hairTone*.72));
      #if defined(USE_MAP) && defined(USE_NORMALMAP_TANGENTSPACE)
        vec2 micro=texture2D(portraitPores,vMapUv*15.).rg*2.-1.;
        normal=normalize(normal+(tbn[0]*micro.x+tbn[1]*micro.y)*.095*(1.-eye)*(1.-hairTone)*(1.-lips));
      #endif
    `).replace('#include <lights_physical_fragment>',`#include <lights_physical_fragment>
      material.clearcoat*=eye+.035*lips*(1.-eye);
      material.specularColor*=mix(1.,.56,hairTone);
    `).replace('#include <lights_fragment_end>',`#include <lights_fragment_end>
      #if NUM_DIR_LIGHTS > 0
        float nd=dot(normal,directionalLights[0].direction);
        float terminator=smoothstep(-.53,-.04,nd)*(1.-smoothstep(.03,.55,nd));
        reflectedLight.directDiffuse+=directionalLights[0].color*diffuseColor.rgb*vec3(.052,.021,.016)
          *terminator*(1.-eye)*(1.-hairTone);
      #endif
      #if NUM_SPOT_LIGHTS > 0
        // The weigh-house key is the window. Wrap its diffuse edge around
        // the cheek without lighting the back of the entire head.
        vec3 toWindow=spotLights[0].position+vViewPosition;
        float lambert=dot(normal,normalize(toWindow));
        float wrap=smoothstep(-.46,.08,lambert)*(1.-smoothstep(.10,.63,lambert));
        float through=wrap*(1.-eye)*(1.-hairTone);
        reflectedLight.indirectDiffuse+=diffuseColor.rgb*vec3(.072,.033,.020)*through;
      #endif
      #if NUM_HEMI_LIGHTS > 0
        reflectedLight.indirectDiffuse+=hemisphereLights[0].skyColor*diffuseColor.rgb*(.045+.085*eye)*(1.-hairTone);
      #endif
    `);
  };
  const key=original.customProgramCacheKey();m.customProgramCacheKey=()=>key+'|portrait-face-and-cornea';
  mesh.material=m;
}


// A hair card is a cutout, not a flat mirror. Use an outward normal
// from the skinned head instead of flipping individual triangles toward
// the viewer. Depth-tested cutouts remain ordered from both camera sides.
export function portraitHair(mesh,copy=true){
  const original=mesh.material,m=copy?original.clone():original;
  const compile=original.onBeforeCompile,key=original.customProgramCacheKey();
  const {eyeCentre,eyeScale}=headLandmarks(mesh);
  const centre=eyeCentre.clone().addScaledVector(new T.Vector3(0,.026,-.074),eyeScale);
  m.side=T.DoubleSide;m.alphaTest=.44;m.transparent=false;m.depthWrite=true;
  m.metalness=0;m.roughness=.85;
  m.onBeforeCompile=function(s,r){
    compile.call(this,s,r);
    s.uniforms.hairCentre={value:centre};
    s.vertexShader='uniform vec3 hairCentre; varying vec3 hairShell;\n'+s.vertexShader.replace(
      '#include <begin_vertex>',`#include <begin_vertex>
      vec3 outward=(position-hairCentre)*vec3(1.,.62,.76);
      #ifdef USE_SKINNING
        outward=mat3(skinMatrix)*outward;
      #endif
      hairShell=normalMatrix*outward;`);
    s.fragmentShader='varying vec3 hairShell;\n'+s.fragmentShader
      .replace('#include <normal_fragment_maps>',`#include <normal_fragment_maps>
        normal=normalize(hairShell);
        nonPerturbedNormal=normal;`)
      .replace('#include <lights_physical_fragment>',`#include <lights_physical_fragment>
        material.specularColor*=.12;`);
  };
  m.customProgramCacheKey=()=>key+'|cutout-hair';
  m.needsUpdate=true;
  mesh.material=m;
}

// These suits use the original skinned head, not the older subdivided
// portrait packages. Weights on the eyeballs isolate the corneal response.
export function dressCast(root,quality){
  root.traverse(o=>{
    if(!o.isSkinnedMesh)return;
    const name=o.material.name;
    if(/ opacity$/i.test(name))portraitHair(o,false);
    if(quality==='low'||!/ head$/i.test(name))return;
    const {skinIndex,skinWeight}=o.geometry.attributes;
    if(!skinIndex||!skinWeight)return;
    const mask=new Float32Array(skinIndex.count);
    const eye=o.skeleton.bones.map(b=>/^bip0[12][ _]?[lr][ _]?eye$/i.test(b.name));
    for(let i=0;i<mask.length;i++){
      for(let j=0;j<4;j++){
        if(eye[skinIndex.getComponent(i,j)])mask[i]+=skinWeight.getComponent(i,j);
      }
    }
    o.geometry.setAttribute('portraitEye',new T.BufferAttribute(mask,1));
    portraitSkin(o);
  });
  if(quality!=='low')tailorPortraitCloth(root);
}

export function tailorPortraitCloth(root){
  // Glasses and jacket can be separate primitives sharing a body atlas.
  const seen=new Set();
  root.traverse(mesh=>{
    if(!mesh.isSkinnedMesh||!mesh.visible)return;
    const m=mesh.material,cap=m.name==='Grey Lock headwear';
    if(seen.has(m)||!cap&&!/ body$/i.test(m.name))return;
    seen.add(m);

    if(!mesh.geometry.boundingBox)mesh.geometry.computeBoundingBox();
    const centre=mesh.geometry.boundingBox.getCenter(new T.Vector3()),extent=mesh.geometry.boundingBox.getSize(new T.Vector3());
    const old=m.onBeforeCompile,oldKey=m.customProgramCacheKey();
    m.onBeforeCompile=(s,r)=>{
      old.call(m,s,r);
      s.uniforms.capCentre={value:centre};s.uniforms.capExtent={value:extent};
      s.vertexShader='varying vec3 tailorBind;\n'+s.vertexShader.replace('#include <begin_vertex>',
        '#include <begin_vertex>\ntailorBind=position;');
      s.fragmentShader='varying vec3 tailorBind;uniform vec3 capCentre,capExtent;\n'+s.fragmentShader.replace('#include <color_fragment>',`
        #include <color_fragment>
        float cloth=${cap?'1.':'(1.-smoothstep(.46,.57,abs(tailorBind.x)))*(1.-smoothstep(1.37,1.49,tailorBind.y))'};
        vec2 warp=vec2(tailorBind.x+.47*tailorBind.z,tailorBind.y);
        float frequency=${cap?'152.':'128.'};
        float band=fract(warp.x*35.);
        float yarn=(warp.y+.44*warp.x*mix(-1.,1.,smoothstep(.44,.56,band)))*frequency;
        float resolved=1.-smoothstep(.19,.52,fwidth(yarn));
        float nap=.5+.5*cos(yarn*6.28318);
        diffuseColor.rgb*=1.+cloth*resolved*(nap-.5)*.095;
        ${cap?`vec3 capP=(tailorBind-capCentre)/capExtent;
        float segment=atan(capP.z,capP.x)*1.27324;
        float seam=abs(fract(segment+.5)-.5);
        float edge=max(.010,min(.09,fwidth(segment)));
        float ridge=(1.-smoothstep(.012,.012+edge,seam))*smoothstep(-.25,.03,capP.y);
        diffuseColor.rgb*=1.-.20*ridge;`:''}
      `).replace('#include <roughnessmap_fragment>',`
        #include <roughnessmap_fragment>
        roughnessFactor=mix(roughnessFactor,.78+.13*nap*resolved,cloth*.72);
      `);
    };
    m.customProgramCacheKey=()=>oldKey+'|portrait-tailor-'+Number(cap);m.needsUpdate=true;
  });
}
