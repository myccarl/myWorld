import { workingBeach } from './working_beach.js';
import { lookName } from './realism.js';
import * as T from 'three';
import { harbourVerge } from './harbour_verge.js';
import { dressStrand } from './strand_debris.js';

const sandName = 'sand_damp_beach';

// The middle 240 rows span the carriageway. The outer rows store the roof
// profile facing each gutter. All surface maps follow the relaid courses.
function layStreetCourses(shader){
  const layout=`
    vec2 streetUv=(vTownPosition.xz+vec2(70.,3.5))/vec2(100.,7.);
    streetUv.y=(8.+240.*clamp(streetUv.y,0.,1.))/256.;
    vec4 wear=texture2D(streetWear,streetUv);
    float repair=step(.51,wear.b);
    vec2 settUv=mix(vMapUv,vec2(vTownPosition.x*.59+.27,-vTownPosition.z*.70+.13),repair);
    float pooled=smoothstep(.25,.98,wear.a);
  `;
  const chunks=[
    ['map_fragment','vMapUv'],['normal_fragment_begin','vNormalMapUv'],
    ['normal_fragment_maps','vNormalMapUv'],['roughnessmap_fragment','vRoughnessMapUv'],
    ['metalnessmap_fragment','vMetalnessMapUv']
  ];
  for(const [chunk,uv] of chunks){
    const body=T.ShaderChunk[chunk].replaceAll(uv,'settUv');
    shader.fragmentShader=shader.fragmentShader.replace('#include <'+chunk+'>',
      chunk==='map_fragment'?layout+body:body);
  }
  shader.fragmentShader=shader.fragmentShader.replace('#include <lights_fragment_end>',`
    #include <lights_fragment_end>
    #if NUM_HEMI_LIGHTS > 0
      if(pooled>.015){
        vec3 ray=vTownPosition-cameraPosition;
        float dz=max(abs(ray.z),.001);
        float bank=ray.z>0.?1.:-1.;
        float away=bank*vTownPosition.z;
        float hitX=vTownPosition.x+ray.x*max(0.,5.6-away)/dz+(stone-.19)*1.3;
        vec3 profile=textureLod(streetWear,vec2(clamp((hitX+70.)*.01,0.,1.),bank>0.?.987:.013),1.5).rgb*16.;
        float hitY=max(0.,-ray.y)*max(0.,profile.g-away)/dz;
        float skyline=mix(profile.r,profile.b,.48);
        float openSky=smoothstep(skyline-.42,skyline+.42,hitY);
        if(profile.b<.1 || hitX < -70. || hitX > 30.)openSky=1.;
        float grazing=1.-abs(normalize(ray).y);
        reflectedLight.indirectDiffuse+=hemisphereLights[0].skyColor*pooled*
          mix(.016,.19,openSky)*(.16+.84*grazing*grazing);
      }
    #endif`);
}

const settColour=`
  float stone=dot(sampledDiffuseColor.rgb,vec3(.22,.68,.10));
  float joint=1.-smoothstep(.055,.25,stone);
  float coal=clamp(wear.r*(.95+.69*joint)+joint*.12,0.,.98);
  float grit=clamp((wear.b-repair*.68)/.29,0.,1.)*(.40+.60*smoothstep(.08,.37,stone));
  float wet=clamp(wear.g*(1.-coal*.55)+.14*joint,0.,1.);
  diffuseColor.rgb=mix(vec3(dot(diffuseColor.rgb,vec3(.24,.65,.11))),diffuseColor.rgb,.83);
  diffuseColor.rgb*=mix(vec3(1.04,1.05,1.05),vec3(.48,.55,.59),wet)*mix(.87,1.12,1.-joint);
  vec3 cinders=mix(vec3(.006,.008,.010),vec3(.058,.058,.055),grit);
  diffuseColor.rgb=mix(diffuseColor.rgb,cinders,coal)*mix(vec3(1.),vec3(.84,.96,1.05),repair);
  pooled*=mix(.87,.50,smoothstep(.07,.39,stone));
  diffuseColor.rgb*=1.-.35*pooled;`;

class StreetSettsLambert extends T.MeshLambertMaterial {
  copy(source){super.copy(source);this.streetWear=source.streetWear;return this;}
  onBeforeCompile(shader){
    shader.uniforms.streetWear={value:this.streetWear};
    shader.vertexShader='varying vec3 vTownPosition;\n'+shader.vertexShader.replace('#include <begin_vertex>',
      '#include <begin_vertex>\nvTownPosition=(modelMatrix*vec4(transformed,1.)).xyz;');
    shader.fragmentShader='uniform sampler2D streetWear;varying vec3 vTownPosition;\n'+shader.fragmentShader
      .replace('#include <map_fragment>','#include <map_fragment>\n'+settColour)
      .replace('#include <lights_fragment_end>',`
        #include <lights_fragment_end>
        #if NUM_HEMI_LIGHTS > 0
          float glance=1.-abs(dot(normal,geometryViewDir));
          reflectedLight.indirectDiffuse+=hemisphereLights[0].skyColor*(.038*wet*glance*glance*(1.-joint));
        #endif`);
    layStreetCourses(shader);
  }
}

// The scanned colour/normal/ORM maps retain their metre-scale UVs. The small
// world-space mask supplies variation over the entire strand with one extra tap.
class TownSurface extends T.MeshStandardMaterial {
  copy(source) {
    super.copy(source);
    this.finish = source.finish;
    this.gravel = source.gravel;
    this.strandMask = source.strandMask;
    this.streetWear = source.streetWear;
    return this;
  }

  customProgramCacheKey() { return 'town-surface-' + this.finish + '-' + !!this.userData.coalDistrict + '-' + !!this.streetWear; }

  onBeforeCompile(shader) {
    shader.vertexShader = 'varying vec3 vTownPosition;\n' + shader.vertexShader.replace(
      '#include <begin_vertex>', '#include <begin_vertex>\nvTownPosition=(modelMatrix*vec4(transformed,1.)).xyz;');
    let colour, roughness;
    if (this.finish === 'sand') {
      shader.uniforms.uStrand = { value:this.strandMask };
      shader.fragmentShader = 'uniform sampler2D uStrand;\n' + shader.fragmentShader;
      colour = `
        vec2 coord=(vTownPosition.xz-vec2(-82.,22.))/vec2(110.,27.);
        vec3 mask=texture2D(uStrand,clamp(coord,0.,1.)).rgb;
        vec2 margin=min(coord,1.-coord);
        float inside=smoothstep(0.,.025,min(margin.x,margin.y));
        float wet=mask.r*inside;
        float sediment=mask.g-.48;
        float shell=max(0.,mask.b-.502)*2.;
        float weed=max(0.,.502-mask.b)*2.;
        vec3 drySand=diffuseColor.rgb*vec3(1.64,1.63,1.53)+vec3(.088,.077,.061);
        vec3 dampSand=diffuseColor.rgb*vec3(.86,.99,1.02)+vec3(.020,.023,.021);
        vec3 beach=mix(drySand,dampSand,wet)*(1.+sediment*.78);
        beach=mix(beach,vec3(.54,.49,.37),shell*.76);
        beach=mix(beach,vec3(.047,.055,.033),weed*.84);
        diffuseColor.rgb=mix(diffuseColor.rgb,beach,inside);`;
      if(this.userData.greylockYard)colour+=`
        float ash=dot(diffuseColor.rgb,vec3(.27,.58,.15));
        diffuseColor.rgb=mix(vec3(.205,.181,.150),vec3(.108,.105,.084),wet)*(.76+ash);
        diffuseColor.rgb+=vec3(.08,.073,.064)*shell*.3;`;
      roughness = 'roughnessFactor=mix(roughnessFactor,mix(.91,.34,wet),inside*.87);';
    } else if(this.finish==='field'||this.finish==='gravel'){
      colour='';roughness='';
    } else if(this.finish==='brick'){
      // Runoff follows gravity; soot collects in bands under the eaves and
      // rising damp mottles the bottom courses independently of the brick UV.
      colour=`
        float wallRun=dot(vTownPosition.xz,vec2(.57,.73));
        float wash=texture2D(map,vec2(wallRun*.072,vTownPosition.y*.031)).g;
        float streak=smoothstep(.07,.33,wash);
        float eaves=smoothstep(2.65,5.5,vTownPosition.y);
        float baseDamp=1.-smoothstep(.12,.58+streak*.81,vTownPosition.y);
        float damp=max(baseDamp,streak*.68*(1.-.75*eaves));
        float brickFace=smoothstep(.045,.23,sampledDiffuseColor.g);
        diffuseColor.rgb*=1.-(.27+.25*streak)*eaves-.19*damp;
        diffuseColor.rgb*=mix(vec3(.94,.98,1.0),vec3(1.10,.96,.90),streak);`;
      roughness='roughnessFactor=mix(.87,.36,damp*(.46+.54*brickFace));';
      shader.fragmentShader=shader.fragmentShader.replace('#include <lights_fragment_end>',
        '#include <lights_fragment_end>\nreflectedLight.indirectSpecular*=1.+damp*.85;');
    } else if(this.finish==='brickFoot'){
      // Mapped brick plinths and drain edging sit below the older plaster
      // facade treatment. Retain the scan's own roughness and dry chimneys.
      colour=`
        float footLine=.49+.12*sin(vTownPosition.x*1.23+vTownPosition.z*.57);
        float footDamp=1.-smoothstep(.04,footLine,vTownPosition.y);
        diffuseColor.rgb*=1.-.20*footDamp;`;
      roughness='roughnessFactor*=1.-.28*footDamp;';
    } else if(this.finish==='setts' && this.streetWear){
      shader.uniforms.streetWear={value:this.streetWear};
      shader.fragmentShader='uniform sampler2D streetWear;\n'+shader.fragmentShader;
      colour=settColour;
      roughness='roughnessFactor=mix(mix(max(roughnessFactor,.80),.23,smoothstep(.06,.79,wet)*(1.-coal*.78)),.145,pooled);';
      shader.fragmentShader=shader.fragmentShader.replace('#include <normal_fragment_maps>',
        '#include <normal_fragment_maps>\nnormal=normalize(mix(normal,nonPerturbedNormal,.90*pooled));');
    } else if(this.finish==='setts'){
      colour=`
        float stoneTone=dot(texture2D(map,vMapUv*.31+vec2(3.8,7.1)).rgb,vec3(.22,.68,.10));
        float worn=1.-smoothstep(.18,.68,abs(abs(vTownPosition.z+.09*sin(vTownPosition.x*.88))-1.18));
        diffuseColor.rgb*=mix(.83,1.11,smoothstep(.06,.52,stoneTone));
        diffuseColor.rgb=mix(diffuseColor.rgb,diffuseColor.rgb*vec3(.88,.94,.97),worn*.67);`;
      roughness='roughnessFactor*=1.-worn*.16;';
      if(this.userData.coalDistrict){
        colour+=`
          float lowStone=1.-smoothstep(.14,.34,stoneTone);
          float damp=clamp(.26+worn*.43+lowStone*.45,0.,1.);
          diffuseColor.rgb*=mix(vec3(.87,.89,.90),vec3(.43,.49,.52),damp);`;
        roughness='roughnessFactor=mix(max(roughnessFactor,.78),.35,damp);';
      }
    } else {
      colour = `
        float coat=smoothstep(.25,2.3,vTownPosition.y);
        float grain=dot(diffuseColor.rgb,vec3(.2126,.7152,.0722));
        vec3 lime=${this.finish==='blue'?'vec3(.26,.40,.39)':'vec3(.54,.48,.39)'};
        diffuseColor.rgb=mix(diffuseColor.rgb,lime*(.65+.55*grain),.07+.25*coat);`;
      roughness = 'roughnessFactor=max(roughnessFactor,.75);';
    }
    // 风格化版（stylize.js）：墙和石板路的颜色由配色决定，不再叠这层写实的石灰 / 磨损
    if (this.userData.stylized && this.finish !== 'sand') { colour = ''; roughness = ''; }
    if(this.gravel){
      const verge=harbourVerge();
      shader.uniforms.uVerge={value:verge.texture};
      shader.uniforms.uVergeBounds={value:verge.extent};
      shader.uniforms.uGravel={value:this.gravel};
      shader.fragmentShader='uniform sampler2D uVerge,uGravel; uniform vec4 uVergeBounds;\n'+shader.fragmentShader;
      colour+=`
        vec2 vergeUV=(vTownPosition.xz-uVergeBounds.xy)/uVergeBounds.zw;
        vec4 verge=vec4(0.,.5,0.,0.);
        float groundLevel=1.-smoothstep(1.,1.8,vTownPosition.y);
        if(groundLevel>0. && all(greaterThan(vergeUV,vec2(0.))) && all(lessThan(vergeUV,vec2(1.)))){
        verge=texture2D(uVerge,vergeUV);
        vec3 grit=texture2D(uGravel,vTownPosition.xz*.46).rgb;
        vec3 earth=grit*vec3(.97,.86,.69)+vec3(.088,.074,.052);
        float shore=smoothstep(24.,37.,vTownPosition.z);
        vec3 shingle=grit*vec3(.93,.88,.77)+vec3(.074,.068,.053);
        vec3 dune=grit*vec3(1.21,1.09,.82)+vec3(.118,.106,.075);
        diffuseColor.rgb=mix(diffuseColor.rgb,dune,verge.a*groundLevel);
        diffuseColor.rgb*=1.+(verge.g-.5)*.31*groundLevel;
        diffuseColor.rgb=mix(diffuseColor.rgb,shingle,verge.b*(.24+.45*shore)*groundLevel);
        diffuseColor.rgb=mix(diffuseColor.rgb,mix(earth,shingle,shore*.71),verge.r*.91*groundLevel);}`;
      roughness+=' roughnessFactor=mix(roughnessFactor,.93,verge.r*groundLevel);';
    }
    shader.fragmentShader = 'varying vec3 vTownPosition;\n' + shader.fragmentShader
      .replace('#include <map_fragment>', '#include <map_fragment>\n'+colour)
      .replace('#include <roughnessmap_fragment>', '#include <roughnessmap_fragment>\n'+roughness);
    if(this.finish==='setts' && this.streetWear)layStreetCourses(shader);
  }
}

// Preserve the wet base courses on Lambert phones using the albedo sample
// already in the shader. The grazing highlight takes its colour from the sky.
class StreetBrickLambert extends T.MeshLambertMaterial {
  onBeforeCompile(shader){
    shader.vertexShader='varying float wallHeight;\n'+shader.vertexShader.replace('#include <begin_vertex>',
      '#include <begin_vertex>\nwallHeight=(modelMatrix*vec4(transformed,1.)).y;');
    shader.fragmentShader='varying float wallHeight;\n'+shader.fragmentShader.replace('#include <map_fragment>',`
      #include <map_fragment>
      float brickFace=smoothstep(.045,.23,sampledDiffuseColor.g);
      float damp=1.-smoothstep(.12,.64+.53*brickFace,wallHeight);
      diffuseColor.rgb*=1.-.20*damp-.31*smoothstep(2.65,5.5,wallHeight);`).replace('#include <lights_fragment_end>',`
      #include <lights_fragment_end>
      #if NUM_HEMI_LIGHTS > 0
        float grazing=1.-abs(dot(normal,geometryViewDir));
        reflectedLight.indirectDiffuse+=hemisphereLights[0].skyColor*(.018*grazing*grazing*damp*brickFace);
      #endif`);
  }
}

// Low quality keeps Lambert lighting and reuses the existing albedo for grain.
// Its path and dune boundary use exactly the same mask as the higher tiers.
class VergeLambert extends T.MeshLambertMaterial {
  onBeforeCompile(shader){
    const v=harbourVerge();
    shader.uniforms.uVerge={value:v.texture};
    shader.uniforms.uVergeBounds={value:v.extent};
    shader.vertexShader='varying vec3 vTownPosition;\n'+shader.vertexShader.replace('#include <begin_vertex>',
      '#include <begin_vertex>\nvTownPosition=(modelMatrix*vec4(transformed,1.)).xyz;');
    shader.fragmentShader='uniform sampler2D uVerge;uniform vec4 uVergeBounds;varying vec3 vTownPosition;\n'+shader.fragmentShader.replace('#include <map_fragment>',`
      #include <map_fragment>
      vec2 st=(vTownPosition.xz-uVergeBounds.xy)/uVergeBounds.zw;
      if(vTownPosition.y<1.8 && all(greaterThan(st,vec2(0.))) && all(lessThan(st,vec2(1.)))){
        vec4 verge=texture2D(uVerge,st);
        float grain=dot(diffuseColor.rgb,vec3(.21,.72,.07));
        vec3 earth=(.62+grain)*vec3(.26,.215,.153);
        vec3 sand=(.70+grain)*vec3(.43,.375,.285);
        diffuseColor.rgb=mix(diffuseColor.rgb,sand,verge.a);
        diffuseColor.rgb=mix(diffuseColor.rgb,earth,verge.r*.93+verge.b*(1.-verge.r)*.36);
      }`);
  }
}

export async function loadCoastTextures() {
  const load=name=>new T.TextureLoader().loadAsync('assets/shore/'+name+'.webp').catch(()=>null);
  const [strand,panes,wood,relief]=await Promise.all([load('strand'),load('window_panes'),load('driftwood'),
    lookName()==='foundry'?load('greylock_relief'):null]);
  if(strand)strand.flipY=false; // Row zero is inland; +Z points seaward.
  if(panes)panes.colorSpace=T.SRGBColorSpace;
  if(wood)wood.colorSpace=T.SRGBColorSpace;
  if(relief){relief.flipY=false;relief.anisotropy=2;}
  return {strand,panes,wood,relief};
}

function fitSash(mesh,atlas,variant) {
  const geo=mesh.geometry.clone();
  geo.computeBoundingBox();
  const b=geo.boundingBox,p=geo.attributes.position,uv=[];
  const useX=b.max.x-b.min.x>b.max.z-b.min.z;
  const lo=useX?b.min.x:b.min.z, span=(useX?b.max.x:b.max.z)-lo;
  for(let i=0;i<p.count;i++){
    const x=((useX?p.getX(i):p.getZ(i))-lo)/Math.max(span,1e-5);
    const y=(p.getY(i)-b.min.y)/Math.max(b.max.y-b.min.y,1e-5);
    uv.push(((variant%2)+.012+.976*x)*.5,((1-Math.floor(variant/2))+.012+.976*y)*.5);
  }
  geo.setAttribute('uv',new T.Float32BufferAttribute(uv,2));mesh.geometry=geo;
  const m=mesh.material=mesh.material.clone();
  m.name='Sash glass';m.color.setHex(0x849796);
  m.map=atlas;m.emissiveMap=atlas;m.roughness=.23;m.metalness=.08;m.envMapIntensity=.8;
  m.userData.tuned=true;
}

// Sample the actual exported edge, including its baked lighting coordinates.
// The tapered skirt covers the old vertical bank; the pier keeps its own abutment.
function foreshore(mesh,gravelMaterial,realism) {
  const pos=mesh.geometry.attributes.position;
  const p=new T.Vector3(), columns=new Map();
  for(let i=0;i<pos.count;i++) {
    p.fromBufferAttribute(pos,i).applyMatrix4(mesh.matrixWorld);
    if(p.x< -83 || p.x>30 || p.z<32 || p.y>.35)continue;
    const x=Math.round(p.x*1000)/1000, old=columns.get(x);
    if(!old||p.z>old.z)columns.set(x,{x,z:p.z});
  }
  const edge=[...columns.values()].sort((a,b)=>a.x-b.x);
  if(edge.length<2)return null;
  const xyz=[],uv=[],colors=[],indices=[],profiles=[];
  let rows=0;
  for(let i=1;i<edge.length;i++) {
    const a=edge[i-1],b=edge[i],steps=Math.ceil((b.x-a.x)/.60);
    for(let j=i===1?0:1;j<=steps;j++) {
      const t=j/steps,x=T.MathUtils.lerp(a.x,b.x,t),z=T.MathUtils.lerp(a.z,b.z,t);
      const ends=T.MathUtils.smoothstep(x,edge[0].x,edge[0].x+5)*(1-T.MathUtils.smoothstep(x,edge.at(-1).x-5,edge.at(-1).x));
      const pier=T.MathUtils.smoothstep(Math.abs(x+10),2.1,6.4);
      const shelter=ends*pier;
      const width=.30+shelter*(5.7+1.08*Math.sin(x*.27)+.69*Math.sin(x*.57));
      const landing=T.MathUtils.smoothstep(Math.abs(x+26.5),1.4,4.4);
      const toe=shelter*landing*(.75+.70*Math.sin(x*.26)+.4*Math.cos(x*.51))**2;
      // The fisherman's landing is kept close to dry ground. Elsewhere a
      // rounded berm gives way to a wider sand shelf and a submerged toe.
      const span=width*(.54+.46*landing);
      const berm=.032*Math.sin(.66*x)+.016*Math.sin(1.53*x);
      const section=[[-2.1,.018],[-.65,.050+berm],[.06,.051+berm],[.18*span,-.085],[.47*span+.40*toe,-.31],
        [.72*span+.78*toe,-.60],[.93*span+toe,-.96],[1.16*span+toe,-1.72]];
      profiles.push({x,line:z+section[5][0],run:(section[5][0]-section[4][0])/.29});
      for(const [reach,h] of section){
        xyz.push(x,h,z+reach);uv.push(x*.66,(z+reach)*.66-h*.23);
        const wet=1-T.MathUtils.smoothstep(h,-.74,.04);
        const patch=.91+.10*Math.sin(x*.63+reach*2.1)+.06*Math.cos(x*1.58-reach*.77);
        colors.push((.70-.29*wet)*patch,(.62-.23*wet)*patch,(.49-.15*wet)*patch,
          T.MathUtils.smoothstep(reach,-2.1,-.56));
      }
      if(rows)for(let k=0;k<section.length-1;k++){
        const v=rows*section.length+k,last=v-section.length;
        indices.push(last,last+1,v,last+1,v+1,v);
      }
      rows++;
    }
  }
  const geo=new T.BufferGeometry();
  geo.setAttribute('position',new T.Float32BufferAttribute(xyz,3));
  geo.setAttribute('uv',new T.Float32BufferAttribute(uv,2));
  geo.setAttribute('color',new T.Float32BufferAttribute(colors,4));
  geo.setIndex(indices);geo.computeVertexNormals();
  // The dock atlas covers the original beach only. Extending its edge texels
  // across the new slope paints unrelated dark stripes onto the sand.
  const options={name:'Tidal shingle',map:gravelMaterial?.map||mesh.material.map,vertexColors:true,alphaHash:true};
  const material=realism ? new T.MeshStandardMaterial({...options,normalMap:gravelMaterial?.normalMap||null,
    normalScale:new T.Vector2(.72,.72),roughness:.71,envMapIntensity:.56}) : new T.MeshLambertMaterial(options);
  material.onBeforeCompile=shader=>{
    shader.fragmentShader=shader.fragmentShader.replace('#include <map_fragment>',`
      #include <map_fragment>
      float grit=dot(diffuseColor.rgb,vec3(.25,.62,.13));
      diffuseColor.rgb=vec3(.17)+diffuseColor.rgb*.86+vec3(.17)*smoothstep(.10,.45,grit);`);
  };
  const strip=new T.Mesh(geo,material);strip.name='Intertidal sand slope';
  const first=edge[0].x, span=edge.at(-1).x-first, size=256;
  const bytes=new Uint8Array(size*4);let j=0;
  const lo=Math.min(...profiles.map(p=>p.line))-.1,hi=Math.max(...profiles.map(p=>p.line))+.1;
  for(let i=0;i<size;i++){
    const x=first+(i+.5)*span/size;
    while(j<profiles.length-2&&profiles[j+1].x<x)j++;
    const a=profiles[j],b=profiles[j+1],t=T.MathUtils.clamp((x-a.x)/(b.x-a.x),0,1);
    bytes[i*4]=Math.round(255*(T.MathUtils.lerp(a.line,b.line,t)-lo)/(hi-lo));
    bytes[i*4+1]=Math.round(255*Math.min(8,T.MathUtils.lerp(a.run,b.run,t))/8);
    bytes[i*4+3]=255;
  }
  const texture=new T.DataTexture(bytes,size,1);
  texture.minFilter=texture.magFilter=T.LinearFilter;texture.needsUpdate=true;
  return {strip,profile:{texture,bounds:new T.Vector4(first,span,lo,hi-lo)}};
}

// Lay a continuous wheel ramp over the central part of the pier steps. The
// same deck is rendered and indexed by Ground for walking and tyre sweeps.
function pierRamp(root) {
  const pier=root.getObjectByName('Fishermens_pier');
  let timber;
  pier?.traverse(o=>{if(o.material?.name==='wood_plank_weathered')timber=o.material;});
  if(!timber)return;
  const width=1.58, thickness=.09;
  function deck(z0,y0,z1,y1) {
    const angle=Math.atan2(y1-y0,z1-z0);
    const geo=new T.BoxGeometry(width,thickness,Math.hypot(z1-z0,y1-y0));
    const mesh=new T.Mesh(geo,timber);
    mesh.name='Pier wheel ramp';
    mesh.rotation.x=-angle;
    mesh.position.set(-10,(y0+y1-thickness*Math.cos(angle))/2,(z0+z1+thickness*Math.sin(angle))/2);
    root.add(mesh);
    mesh.updateWorldMatrix(true,false);
  }
  deck(35.6,.018,39.8,.622);
  deck(39.8,.622,40.52,.602);
}

// The quay looks onto the service backs of three old-street buildings.
function harbourRoofs(root) {
  const materials=new Map();
  root.traverse(o=>{if(o.material?.name)materials.set(o.material.name,o.material);});
  const brick=materials.get('brick_wall_salt'), tiles=materials.get('roof_tile_clay');
  const timber=materials.get('wood_plank_weathered'), iron=materials.get('metal_iron_rust');
  if(!brick||!tiles||!timber||!iron)return;
  function box(x,y,z,w,h,d,mat,tilt=0,roll=0){
    const mesh=new T.Mesh(new T.BoxGeometry(w,h,d),mat);
    mesh.name='Quay roof detail';mesh.position.set(x,y,z);mesh.rotation.set(tilt,0,roll);
    root.add(mesh);mesh.updateWorldMatrix(true,false);
  }
  const glass=new T.MeshStandardMaterial({color:0x4d666b,roughness:.40});
  glass.name='Quay window glass';
  function sash(x,y,z,w,h){
    box(x,y,z,w+.16,h+.16,.14,timber);
    box(x,y,z+.076,w,h,.035,glass);
    box(x,y,z+.109,.055,h,.065,timber);
    box(x,y+.08,z+.11,w,.055,.065,timber);
    box(x,y-h*.5-.08,z+.07,w+.32,.11,.28,brick);
  }
  sash(-38.6,3.32,12.07,1.16,1.09);
  sash(-35.3,3.32,12.07,.92,1.09);
  sash(-23.4,3.50,12.07,1.26,1.37);
  box(-37,4.77,12.33,8.82,.18,.27,timber);
  box(-24-4.27,5.15,9,.23,.20,6.65,timber);
  box(-24+4.27,5.15,9,.23,.20,6.65,timber);
  // A tapered kiln stack clears the cross-gable. The lip surrounds an open flue.
  box(-25.1,6.25,8.4,1.05,1.85,1.00,brick);
  box(-25.1,7.62,8.4,.80,1.24,.76,brick);
  for(const dz of [-.38,.38])box(-25.1,8.26,8.4+dz,.99,.17,.15,brick);
  for(const dx of [-.42,.42])box(-25.1+dx,8.26,8.4,.15,.17,.61,brick);
  // A seaward-facing roof dormer: dark recessed shutters under two tiled slopes.
  const x=-37.8,z=10.55;
  box(x,5.81,z,1.69,1.38,1.51,timber);
  for(const side of [-1,1]){
    box(x+side*.48,6.59,z,.995,.14,1.92,tiles,0,-side*.37);
    box(x+side*.43,6.04,z+.79,.66,.60,.095,timber);
  }
  box(x,6.10,z+.83,.09,.86,.10,iron);
  // Sail loft: projecting hoist beam and braces above paired loading doors.
  box(-48.6,3.65,12.35,1.75,2.48,.16,timber);
  box(-48.6,4.98,12.85,2.47,.17,1.34,tiles,.18);
  box(-48.6,5.12,13.23,.16,.21,2.16,timber);
  for(const dx of [-.77,.77])box(-48.6+dx,4.54,12.68,.12,.12,.94,timber,-.55);
}

export function finishTownSurfaces(root,textures,realism) {
  const beach=root.getObjectByName('Tide_line');
  if(!beach)return;
  let sand;
  beach.traverse(o=>{if(o.isMesh&&o.material?.name===sandName)sand=o;});
  if(!sand)return;
  const foundry=lookName()==='foundry' && root.children.some(o=>o.userData.greylockSection);
  if(foundry){
    const materials=new Set();
    root.traverse(o=>{if(o.isMesh)for(const m of [].concat(o.material))materials.add(m);});
    const brick=[...materials].find(m=>m.name==='brick_wall_salt');
    for(const m of materials){
      if(m.userData.greylockBrick && brick?.map){
        m.map=brick.map;
        m.normalMap=brick.normalMap;m.normalScale.set(.74,.74);
        m.roughnessMap=brick.roughnessMap;m.color.setHex(0xc99e89);
      }else if(m.name==='roof_tile_clay')m.color.setHex(0x989d9e);
      else if(m.name==='stone_pave_road')m.color.setHex(0xc1c4bd);
      else if(m.name==='wood_painted_plank')m.color.setHex(0xa3afa8);
      else if(m.name==='metal_iron_rust')m.color.setHex(0xa49b8c);
      else if(m.name==='Greylock yard atlas')m.color.setHex(0xd2c8be);
    }
  }
  let gravelMaterial;
  root.traverse(o=>{if(o.material?.name==='dirt_gravel_road')gravelMaterial=o.material;});
  const gravel=gravelMaterial?.map;
  const paint=new Map();
  let districtRelief;
  root.traverse(o=>{
    if(!o.isMesh||!o.material?.isMeshStandardMaterial)return;
    const m=o.material;
    // These four authored meshes mix masonry and timber in a colour atlas.
    // The companion map is flat over ink, glass and iron. Standalone signs
    // and distant silhouettes keep the original material entirely.
    if(foundry&&realism&&textures?.relief&&m.name==='Greylock yard atlas'&&!m.normalMap&&!m.bumpMap&&!m.roughnessMap&&
        (['bank','works','crossings'].includes(o.userData.greylockSection)||o.name==='Computer')){
      if(!districtRelief){
        districtRelief=m.clone();districtRelief.bumpMap=textures.relief;
        districtRelief.bumpScale=.012;districtRelief.roughnessMap=textures.relief;
      }
      o.material=districtRelief;return;
    }
    const sash=/(?:^win_|_sash_)(\d+)$/i.exec(o.name);
    if(sash&&textures?.panes)fitSash(o,textures.panes,Number(sash[1])%4);
    const setts=o.parent?.name==='Old_street_paving'&&m.name==='stone_pave_road'&&m.map;
    if(setts){
      // Narrower setts, with the same projection for albedo, roughness and normals.
      const geo=o.geometry.clone(),uv=geo.attributes.uv;
      if(uv)for(let i=0;i<uv.count;i++)uv.setXY(i,uv.getX(i)*1.42,uv.getY(i)*1.42);
      if(foundry && uv){
        const pos=geo.attributes.position,coords=new Float32Array(uv.count*2);
        for(let i=0;i<uv.count;i++){
          // Lay narrow courses across the carriageway, retaining the
          // longitudinal dressed kerbs and the existing bake coordinates.
          const road=Math.abs(pos.getZ(i))<=3.01;
          const x=pos.getX(i),z=pos.getZ(i);
          coords[2*i]=road ? z*.53+.18*Math.sin(x*.27)+.061*Math.sin(x*.57+z*.3) : uv.getX(i);
          coords[2*i+1]=road ? x*.64+.21*Math.sin(.12*x+.31*z)+.075*Math.cos(.34*x) : uv.getY(i);
        }
        geo.setAttribute('uv',new T.BufferAttribute(coords,2));
      }
      o.geometry=geo;
    }
    if(!realism){
      if(setts && textures?.streetWear){
        if(!paint.has(m)){
          const s=new StreetSettsLambert({name:m.name,color:m.color,map:m.map,vertexColors:m.vertexColors,side:m.side});
          s.streetWear=textures.streetWear;paint.set(m,s);
        }
        o.material=paint.get(m);
      }else if(foundry && m.userData.greylockBrick && m.map){
        if(!paint.has(m))paint.set(m,new StreetBrickLambert({name:m.name,color:m.color,map:m.map,vertexColors:m.vertexColors,side:m.side}));
        o.material=paint.get(m);
      }else if(o===sand||m.name==='grass_ground'||m.name==='dirt_gravel_road'){
        if(!paint.has(m))paint.set(m,new VergeLambert({name:m.name,color:m.color,map:m.map,vertexColors:m.vertexColors,side:m.side}));
        o.material=paint.get(m);
      }
      return;
    }
    const finish=foundry && m.userData.greylockBrick?'brick':foundry&&m.name==='brick_wall_salt'?'brickFoot':setts?'setts':o===sand&&textures?.strand?'sand':m.name==='grass_ground'?'field':m.name==='dirt_gravel_road'?'gravel':m.name==='plaster_wall_blue'?'blue':m.name==='plaster_wall_old'?'lime':null;
    if(!finish)return;
    if(!paint.has(m)){
      const s=new TownSurface().copy(m);s.finish=finish;s.strandMask=textures?.strand;s.userData.coalDistrict=foundry;
      if(foundry && setts)s.streetWear=textures?.streetWear;
      if(['field','sand','gravel'].includes(finish))s.gravel=gravel;
      paint.set(m,s);
    }
    o.material=paint.get(m);
  });
  if(root.children.some(o=>o.userData.name==='House / pottery'||/House.*pottery/i.test(o.name)))harbourRoofs(root);
  pierRamp(root);
  const shelf=foreshore(sand,gravelMaterial,realism);
  if(shelf){
    root.add(shelf.strip);
    workingBeach(root,sand,shelf.strip);
  }
  dressStrand(root,beach,sand,textures?.wood);
  return shelf?.profile;
}

