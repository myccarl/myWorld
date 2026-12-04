import * as T from 'three';

// Low-frequency moisture and wear; the town's actual PBR scans supply the
// mortar recesses, split grain and surface roughness at normal viewing scale.
export function finishRoomSurface(mat,kind,source){
  if(source?.normalMap){
    mat.normalMap=source.normalMap;
    mat.normalScale.copy(source.normalScale).multiplyScalar(kind==='brick'?.87:.65);
  }
  if(source?.roughnessMap)mat.roughnessMap=source.roughnessMap;
  mat.roughness=.96;mat.metalness=0;
  const prefix=mat.onBeforeCompile,key=mat.customProgramCacheKey();
  mat.onBeforeCompile=function(shader,renderer){
    prefix.call(this,shader,renderer);
    shader.vertexShader='varying vec3 stillPoint;\n'+shader.vertexShader.replace(
      '#include <begin_vertex>','#include <begin_vertex>\nstillPoint=position;');
    shader.fragmentShader='varying vec3 stillPoint;\n'+shader.fragmentShader;
    const macro=kind==='brick'?`
      float along=stillPoint.x+.78*stillPoint.z;
      float moistureBand=.5+.29*sin(along*2.1+stillPoint.y*.64)+.15*sin(along*4.8-stillPoint.y*2.5);
      float waterline=.46+.48*moistureBand+.075*sin(along*6.7);
      float damp=(1.-smoothstep(waterline-.24,waterline+.16,stillPoint.y))*(.47+.44*moistureBand);
      float salt=(1.-smoothstep(.035,.18,abs(stillPoint.y-waterline)))*(.26+.60*moistureBand);
      float luminance=dot(diffuseColor.rgb,vec3(.2126,.7152,.0722));
      diffuseColor.rgb=mix(vec3(luminance),diffuseColor.rgb,.81);
      diffuseColor.rgb*=mix(vec3(1.02,.98,.93),vec3(.62,.65,.64),damp);
      diffuseColor.rgb+=vec3(.013,.012,.010)*salt;`:`
      float floorArea=1.-smoothstep(.025,.20,abs(stillPoint.y));
      float track=exp(-.62*pow(stillPoint.x+.42+.19*stillPoint.z,2.))*floorArea;
      float scuff=.5+.5*sin(stillPoint.z*.98+stillPoint.x*2.5);
      float damp=(1.-smoothstep(.25,1.65,stillPoint.y))*(1.-track)*(.31+.24*scuff);
      diffuseColor.rgb*=mix(vec3(1.12,1.07,.99),vec3(.74,.77,.73),damp);
      diffuseColor.rgb*=1.+.13*track;`;
    shader.fragmentShader=shader.fragmentShader.replace('#include <color_fragment>','#include <color_fragment>\n'+macro)
      .replace('#include <roughnessmap_fragment>','#include <roughnessmap_fragment>\n'+
        (kind==='brick'?'roughnessFactor=clamp(.59+.40*roughnessFactor-.14*damp,.45,1.);':
        'roughnessFactor=clamp(.54+.40*roughnessFactor-.13*damp-.14*track,.40,1.);'));
  };
  mat.customProgramCacheKey=()=>key+'|weigh-room-'+kind;
}

export function finishRoomGlass(pane){
  pane.onBeforeCompile=shader=>{
    shader.vertexShader='varying float paneHeight;\n'+shader.vertexShader.replace('#include <begin_vertex>',
      '#include <begin_vertex>\npaneHeight=position.y;');
    shader.fragmentShader='varying float paneHeight;\n'+shader.fragmentShader.replace('#include <color_fragment>',`
      #include <color_fragment>
      float clearGlass=smoothstep(.41,.92,texture2D(map,vMapUv).g);
      float paneTone=.86+.3*dot(vColor,vec3(.21,.72,.07));
      diffuseColor.rgb=mix(vec3(.38,.40,.39),vec3(1.71,1.89,2.04),clearGlass)*paneTone*
        mix(.84,1.13,smoothstep(1.73,3.01,paneHeight));`);
  };
  pane.customProgramCacheKey=()=>'weigh-room-dirty-sash';
}

export function finishQueueMaterial(m){
  const previous=m.onBeforeCompile,key=m.customProgramCacheKey();
  m.roughness=.96;m.envMapIntensity*=.65;
  m.onBeforeCompile=function(shader,renderer){
    previous.call(this,shader,renderer);
    shader.fragmentShader=shader.fragmentShader.replace('#include <color_fragment>',
      '#include <color_fragment>\nfloat queueLuma=dot(diffuseColor.rgb,vec3(.2126,.7152,.0722));'+
      'diffuseColor.rgb=.76*mix(vec3(queueLuma),diffuseColor.rgb,.62);');
  };
  m.customProgramCacheKey=()=>key+'|weigh-room-queue';

}

function finishPaper(m,atlas,height){
  const previous=m.onBeforeCompile,key=m.customProgramCacheKey();
  m.color.setHex(0xffffff);m.map=atlas;m.bumpMap=height;m.bumpScale=.000075;
  m.roughness=.99;m.metalness=0;
  m.onBeforeCompile=function(shader,renderer){
    previous.call(this,shader,renderer);
    shader.fragmentShader=shader.fragmentShader.replace('#include <map_fragment>',
      'diffuseColor*=texture2D(map,vMapUv+(gl_FrontFacing?vec2(0.):vec2(1./3.,0.)));')
      .replace('#include <lights_fragment_end>',`#include <lights_fragment_end>
        #if NUM_SPOT_LIGHTS > 0
        IncidentLight sheetLight;
        for(int i=0;i<NUM_SPOT_LIGHTS;i++){
          getSpotLightInfo(spotLights[i],geometryPosition,sheetLight);
          float facingAway=max(0.,-dot(normal,sheetLight.direction));
          reflectedLight.indirectDiffuse+=.30*(.13+.87*facingAway)*RECIPROCAL_PI*sheetLight.color*diffuseColor.rgb;
        }
        #endif
        #if defined(USE_ENVMAP) && defined(ENVMAP_TYPE_CUBE_UV)
        reflectedLight.indirectDiffuse+=.20*RECIPROCAL_PI*getIBLIrradiance(-normal)*diffuseColor.rgb;
        #endif
        #if NUM_DIR_LIGHTS > 0
        for(int paperLight=0;paperLight<NUM_DIR_LIGHTS;paperLight++){
          float through=max(0.,-dot(normal,directionalLights[paperLight].direction));
          reflectedLight.indirectDiffuse+=.19*through*RECIPROCAL_PI*
            directionalLights[paperLight].color*diffuseColor.rgb;
        }
        #endif`);
  };
  m.customProgramCacheKey=()=>key+'|weigh-room-counterfoil';

}

// Keep the original printed canvas until the baked stock arrives. The face,
// reversed ink and linear height relief occupy adjacent thirds of one image.
// Texture views share their WebGL source; only their UV offsets differ.
export function prepareCounterfoil(){
  let target,stock,closed=false,transferred=false;
  function apply(){
    if(closed||transferred||!stock||!target)return;
    const m=target.material,oldMap=m.map;
    stock.colorSpace=T.SRGBColorSpace;stock.anisotropy=4;stock.repeat.x=1/3;
    const height=stock.clone();height.offset.x=2/3;
    finishPaper(m,stock,height);m.needsUpdate=true;
    oldMap?.dispose();transferred=true;
  }
  const ready=new T.TextureLoader().loadAsync('assets/shore/weigh_counterfoil.webp').then(tex=>{
    if(closed){tex.dispose();return;}
    stock=tex;apply();
  }).catch(error=>console.warn('[秤房] 工资蓝联使用原印面',error));
  return {ready,assign(page){target=page;apply();},dispose(){
    closed=true;target=null;
    if(!transferred)stock?.dispose(); // The cast owns the maps after assignment.
  }};
}
