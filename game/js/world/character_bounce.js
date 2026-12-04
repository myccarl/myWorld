import * as T from 'three';
import {distanceToCanal} from './greylock_waterway.js';

// Actor materials share one local irradiance sample. Sunlight, the workshop
// lamp and the harbour work light remain direct illumination of the live pose.
export function applyCharacterBounce(root){
  const uniform={value:new T.Vector4(0,0,0,1),shopSky:{value:0}},seen=new Set();
  root.traverse(o=>{
    for(const m of [].concat(o.material||[])){
      if(!m.isMeshStandardMaterial||seen.has(m))continue;
      seen.add(m);
      const compile=m.onBeforeCompile,key=m.customProgramCacheKey();
      m.onBeforeCompile=function(s,r){
        compile.call(this,s,r);
        s.uniforms.townBounce=uniform;
        s.uniforms.shopSky=uniform.shopSky;
        s.fragmentShader='uniform vec4 townBounce;uniform float shopSky;\n'+s.fragmentShader.replace('#include <lights_fragment_end>',`
          #ifdef RE_IndirectDiffuse
            irradiance=irradiance*townBounce.w+townBounce.rgb;
            if(shopSky>0.001){
              // The open street faces the north edge of the awning. Side light
              // reaches the eyes and cheek before it reaches the back of a coat.
              vec3 toStreet=mat3(viewMatrix)*vec3(-.41,.39,-.82);
              float windowLight=max(0.0, dot(normal,toStreet)*.75+.25);
              irradiance+=shopSky*(vec3(.73,.77,.82)*windowLight+vec3(.12,.082,.058));
            }
          #endif
          #ifdef RE_IndirectSpecular
            iblIrradiance*=townBounce.w;
            radiance*=mix(.70,1.,townBounce.w);
          #endif
          #include <lights_fragment_end>`);
      };
      m.customProgramCacheKey=()=>key+'|town-bounce';m.needsUpdate=true;
    }
  });
  return uniform;
}

const rays=[[0,1,0],[.76,.65,0],[-.76,.65,0],[0,.65,.76],[0,.65,-.76],[0,-1,0]]
  .map(p=>new T.Vector3(...p).normalize());
const plaster=new T.Vector3(.34,.27,.20),brick=new T.Vector3(.32,.15,.085),
  wood=new T.Vector3(.23,.15,.095),stone=new T.Vector3(.19,.19,.18),
  grass=new T.Vector3(.12,.175,.095),water=new T.Vector3(.10,.17,.20);

function surfaceColour(name){
  if(/brick|roof_tile/i.test(name))return brick;
  if(/wood|timber|plank/i.test(name))return wood;
  if(/plaster/i.test(name))return plaster;
  if(/grass|earth|sand/i.test(name))return grass;
  return stone;
}

export class CharacterBounce {
  constructor(ground,roofs,district){
    this.ground=ground;this.roofs=roofs;this.district=district;
    this.states=new WeakMap();this.ray=new T.Raycaster();this.origin=new T.Vector3();
    this.target=new T.Vector4();
  }
  sample(state,p,height){
    this.origin.copy(p);this.origin.y+=height*.70;
    let blocked=0;state.colour.set(0,0,0);
    for(let i=0;i<rays.length;i++){
      const floor=i===rays.length-1;
      this.ray.set(this.origin,rays[i]);this.ray.far=floor?height*1.5:5;
      const hit=this.ground.firstHit(this.ray);
      if(!hit){
        if(floor&&distanceToCanal(this.district,p.x,p.z)<1.5)state.colour.addScaledVector(water,.33);
        continue;
      }
      const near=1-T.MathUtils.smoothstep(hit.distance,0,this.ray.far);
      const material=hit.object.material;
      const name=(Array.isArray(material)?material[hit.face?.materialIndex??0]:material)?.name??'';
      state.colour.addScaledVector(surfaceColour(name),near*(floor?.50:.23));
      if(!floor)blocked+=near*(i===0?.24:.12);
    }
    const under=this.roofs.some(({box})=>p.x>box.min.x&&p.x<box.max.x&&p.z>box.min.z&&p.z<box.max.z&&this.origin.y<box.min.y);
    state.open=Math.max(.42,1-blocked-(under?.31:0));state.at.copy(p);
  }
  update(ch,p,height,light,dt){
    if(!ch?.townBounce||!ch.object.visible)return;
    let state=this.states.get(ch);
    if(!state){
      state={at:new T.Vector3(Infinity,0,0),colour:new T.Vector3(),open:1};
      this.states.set(ch,state);
    }
    if(this.remaining>0&&(Math.abs(state.at.y-p.y)>.4||state.at.distanceToSquared(p)>.8)){
      this.sample(state,p,height);this.remaining--;
    }
    const strength=light.gi*Math.min(1.3,light.sunI+.18);
    const shopDistance=Math.hypot(p.x-11.7,p.z-5.7);
    const shop=(1-T.MathUtils.smoothstep(shopDistance,2,4.5))*Math.min(1,light.sunI+.12);
    ch.townBounce.shopSky.value=T.MathUtils.damp(ch.townBounce.shopSky.value,shop,6,dt);
    this.target.set(state.colour.x*strength*light.sun.r,state.colour.y*strength*light.sun.g,
      state.colour.z*strength*light.sun.b,state.open);
    ch.townBounce.value.lerp(this.target,1-Math.exp(-dt*5));
  }
}
