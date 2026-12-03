import * as T from 'three';
import { mergeGeometries } from 'three/addons/utils/BufferGeometryUtils.js';

// Flues on the terraced houses. Seat the brick base in the pitched roof and
// use the mouth of the taller pot as the emission point.
function streetFlues(scene,ground) {
  const parts=[],vents=[],brick=new T.Color(0x53483e),clay=new T.Color(0x685247),soot=new T.Color(0x23282a);
  function part(geometry,x,y,z,colour){
    geometry.translate(x,y,z);
    const rgb=new Float32Array(geometry.attributes.position.count*3);
    for(let i=0;i<rgb.length;i+=3)colour.toArray(rgb,i);
    geometry.setAttribute('color',new T.BufferAttribute(rgb,3));parts.push(geometry);
  }
  for(const [x,z] of [[-59,8],[-48,-9],[-35,8],[-7,9],[10,8],[21,8]]){
    const roof=ground.probe(x,z,19);
    if(!roof || !/roof|tile/i.test(roof.material))continue;
    const top=roof.y+1.38;
    part(new T.BoxGeometry(.89,2.16,.57),x,top-1.08,z,brick);
    part(new T.BoxGeometry(.98,.15,.65),x,top,z,soot);
    for(const [off,h] of [[-.22,.42],[.22,.59]]){
      part(new T.CylinderGeometry(.115,.14,h,9,1,true),x+off,top+h*.5,z,clay);
      part(new T.CylinderGeometry(.15,.145,.085,9,1,true),x+off,top+h,z,soot);
    }
    vents.push([x+.22,top+.63,z,.33]);
  }
  if(parts.length){
    const geo=mergeGeometries(parts);parts.forEach(g=>g.dispose());
    const pots=new T.Mesh(geo,new T.MeshLambertMaterial({vertexColors:true}));
    pots.name='Old Street chimney pots';scene.add(pots);
  }
  return vents;
}

function finishWorksFacade(mesh,noise){
  // Take a private material: the shop signs, ledger and toll house share
  // this atlas but have no furnaces. UVs here are pixels in its facade tile.
  const material=mesh.material=mesh.material.clone();
  material.onBeforeCompile=shader=>{
    shader.uniforms.coalNoise={value:noise};
    shader.vertexShader='varying vec3 vWorks;\n'+shader.vertexShader.replace('#include <fog_vertex>',`
      vWorks=(modelMatrix*vec4(transformed,1.)).xyz;
      #include <fog_vertex>
      #ifdef USE_FOG
        vFogDepth*=1.-.42*smoothstep(3.,22.,vWorks.y);
      #endif`);
    shader.fragmentShader='varying vec3 vWorks;uniform sampler2D coalNoise;\n'+shader.fragmentShader.replace('#include <map_fragment>',`
      #include <map_fragment>
      vec2 atlas=vMapUv*1024.;
      float run=texture2D(coalNoise,vec2(dot(vWorks.xz,vec2(.11,.14)),vWorks.y*.013)).r;
      diffuseColor.rgb*=1.-run*(.16+.36*smoothstep(4.,12.,vWorks.y));
      `).replace('#include <emissivemap_fragment>',`
      #include <emissivemap_fragment>
      if(atlas.x<512. && atlas.y<384. && vWorks.y<13.){
        float band=step(190.,atlas.y);
        vec2 pane=vec2(mod(atlas.x,128.)-21.,atlas.y-mix(26.,215.,band));
        float rowSize=mix(31.75,34.,band);
        vec2 cell=floor(pane/vec2(27.,rowSize));
        vec2 local=mod(pane,vec2(27.,rowSize));
        float interior=step(0.,min(cell.x,cell.y))*step(cell.x,2.)*step(cell.y,3.);
        vec2 edge=min(local,vec2(24.,rowSize-3.)-local);
        float glass=smoothstep(0.,max(1.,fwidth(pane.x)),min(edge.x,edge.y))*interior;
        float bay=floor(atlas.x/128.)+floor((vWorks.x+.12*vWorks.z+90.)*.044)*2.;
        float lit=step(.73,fract(bay*.618+band*.32));
        float grime=texture2D(coalNoise,vec2(vWorks.x*.22+vWorks.z*.15,vWorks.y*.31)).r;
        float glow=.25+.55*grime+.27*sin(cell.x*2.7+cell.y*.9+bay);
        totalEmissiveRadiance+=vec3(.30,.124,.037)*glass*lit*glow;
      }`);
  };
}

export function addWorksSmoke(world,meshes,ground){
  const stacks=meshes.flatMap(m=>m.userData.greylockStacks??[]);
  if(!stacks.length)return null;
  if(world.foundry)stacks.push(...streetFlues(world.scene,ground),[-25.1,8.35,8.4,.50]);
  const corners=new T.PlaneGeometry(1,1),geo=new T.InstancedBufferGeometry();
  geo.index=corners.index;geo.setAttribute('position',corners.attributes.position);geo.setAttribute('uv',corners.attributes.uv);
  const vents=[],phases=[];
  stacks.forEach(([x,y,z,r],i)=>{
    const count=world.qualityName==='low' ? (r<1?9:7) : (r<1?14:12);
    for(let j=0;j<count;j++){vents.push(x,y+.04,z,r);phases.push((j+i*.237)/count);}
  });
  geo.setAttribute('vent',new T.InstancedBufferAttribute(new Float32Array(vents),4));
  geo.setAttribute('start',new T.InstancedBufferAttribute(new Float32Array(phases),1));
  geo.instanceCount=phases.length;
  const noise=new T.TextureLoader().load('assets/shore/coal_smoke_noise.png');
  noise.wrapS=noise.wrapT=T.RepeatWrapping;
  if(world.foundry)for(const m of meshes)if(m.userData.greylockStacks)finishWorksFacade(m,noise);
  const uniforms=T.UniformsUtils.merge([T.UniformsLib.fog,{time:{value:0},daylight:{value:1}}]);
  uniforms.flow={value:noise};
  const mat=new T.ShaderMaterial({uniforms,transparent:true,depthWrite:false,fog:true,
    vertexShader:`
      #include <fog_pars_vertex>
      attribute vec4 vent;attribute float start;uniform float time;
      varying vec2 vUv;varying float age,seed,alpha;
      void main(){
        float factory=step(1.,vent.w);
        seed=fract(vent.x*.177+vent.z*.291+start*.31);
        age=fract(start+time*mix(.078,.055,factory));
        float lift=age*(1.-.52*age)*mix(8.,20.,factory);
        float downwind=age*age*mix(12.,35.,factory);
        vec3 centre=vent.xyz+vec3(downwind,lift,-.22*downwind);
        centre.z+=age*sin(age*6.+seed*4.)*mix(.55,1.65,factory);
        float size=vent.w*(.8+6.*age)+age*.8;
        vec2 footprint=position.xy*size*2.;
        if(factory<.5){
          // The street runs along X. Beyond the pots the draught shears
          // the plume across Z, reaching the centre while it is still dense.
          vec3 wind=vec3(.46,0.,-.89);
          float drift=smoothstep(.02,1.,age);
          float gust=sin(vent.x*.21+time*.29-age*3.7);
          centre=vent.xyz+wind*(22.+gust*1.3)*drift;
          centre.y+=1.75*smoothstep(0.,.36,age)+age*.65+gust*drift*.48;
          vec2 projected=(viewMatrix*vec4(wind,0.)).xy;
          vec2 axis=projected/max(.001,length(projected));
          float shear=smoothstep(.06,.48,age);
          footprint+=axis*dot(footprint,axis)*shear*1.55;
          footprint*=mix(1.,.84,shear);
        }
        vec4 mvPosition=viewMatrix*vec4(centre,1.);
        mvPosition.xy+=footprint;
        gl_Position=projectionMatrix*mvPosition;vUv=uv*2.-1.;
        alpha=smoothstep(0.,.055,age)*(1.-smoothstep(.43,1.,age));
        #include <fog_vertex>
        #ifdef USE_FOG
          vFogDepth*=1.-.42*smoothstep(3.,22.,centre.y);
        #endif
      }`,fragmentShader:`
      #include <fog_pars_fragment>
      uniform sampler2D flow;uniform float time,daylight;
      varying vec2 vUv;varying float age,seed,alpha;
      void main(){
        vec2 scroll=vec2(seed*1.9-time*.011,seed+age*.36);
        float eddy=texture2D(flow,vUv*.30+scroll).r;
        float fold=texture2D(flow,vUv*.57+vec2(eddy*.29,time*.007)-scroll*.38).r;
        float distanceFromCore=length(vUv*vec2(.96,1.04))+(eddy-.5)*.85+(fold-.5)*.36;
        float cover=(1.-smoothstep(.22,.93,distanceFromCore))*alpha;
        if(cover<.006)discard;
        vec3 coal=mix(vec3(.018,.021,.023),vec3(.106,.106,.098),clamp(age*.76+fold*.45-.17,0.,1.));
        gl_FragColor=vec4(coal*mix(.20,1.,daylight),cover*mix(.62,.42,age));
        #include <fog_fragment>
        #include <tonemapping_fragment>
        #include <colorspace_fragment>
      }`});
  const smoke=new T.Mesh(geo,mat);smoke.name='Foundry chimney smoke';smoke.frustumCulled=false;
  world.scene.add(smoke);
  return (dt,sun)=>{uniforms.time.value+=dt;uniforms.daylight.value=Math.min(1,sun*.85);};
}
