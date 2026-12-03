import * as T from 'three';
import {uploadPrefix} from './foliage_batches.js';

let stainMask;
function stainTexture(){
  if(stainMask)return stainMask;
  const canvas=document.createElement('canvas');canvas.width=96;canvas.height=144;
  const ctx=canvas.getContext('2d');
  let seed=719;
  const rand=()=>((seed=Math.imul(seed,1664525)+1013904223>>>0)/4294967296);
  const dab=(x,y,rx,ry,rotation,alpha)=>{
    ctx.fillStyle='rgba(255,255,255,'+alpha+')';ctx.beginPath();
    ctx.ellipse(x,y,rx,ry,rotation,0,2*Math.PI);ctx.fill();
  };
  for(let i=0;i<85;i++){
    const t=rand(),x=17+t*49+(rand()-.5)*11,y=36+14*t+(rand()-.5)*12;
    dab(x,y,1+rand()*5,1+rand()*3,.33,rand()*.63+.15);
  }
  for(const [x,len] of [[30,42],[45,65],[56,27]]){
    for(let y=0;y<len;y+=1.3)dab(x+.043*y+1.4*Math.sin(y*.12),46+y,1.65-.96*y/len,2,.1,.53);
  }
  for(let i=0;i<36;i++)dab(10+76*rand(),22+76*rand(),.55+1.3*rand(),.65+rand()*2,.3,.62);
  stainMask=new T.CanvasTexture(canvas);
  return stainMask;
}

// Mark the bind-space skin and cloth. They animate with the existing skin
// draw, independently of headwear, the story's left-eye dressing and lights.
export function fightStains(model){
  let head;
  model.traverse(o=>{if(o.isMesh && / head$/i.test(o.material?.name))head=o;});
  if(!head)return null;
  head.geometry.computeBoundingBox();
  const {min,max}=head.geometry.boundingBox;
  const fit={value:new T.Vector4((min.x+max.x)/2,min.y,min.z+(max.z-min.z)*.48,max.y-min.y)};
  const levels={value:new T.Vector4(0,0,0,0)},mask={value:stainTexture()},seen=new Set();
  model.traverse(o=>{
    const m=o.material;
    if(!o.isMesh||!m?.isMeshStandardMaterial||seen.has(m))return;
    const face=/ head$/i.test(m.name);
    if(!face && !/ body$|^Grey Lock tailoring$/i.test(m.name))return;
    seen.add(m);
    const previous=m.onBeforeCompile,key=m.customProgramCacheKey();
    m.onBeforeCompile=(shader,renderer)=>{
      previous.call(m,shader,renderer);
      Object.assign(shader.uniforms,{stainFit:fit,stainLevels:levels,stainMask:mask});
      shader.vertexShader='varying vec3 vStainBind;\n'+shader.vertexShader.replace('#include <begin_vertex>','#include <begin_vertex>\nvStainBind=position;');
      shader.fragmentShader='varying vec3 vStainBind;uniform vec4 stainFit;uniform vec4 stainLevels;uniform sampler2D stainMask;\n'+shader.fragmentShader.replace('#include <color_fragment>',`
        #include <color_fragment>
        float blood=0.;
        vec2 layer=stainLevels.${face?'xy':'zw'};
        if(layer.x+layer.y>0. && vStainBind.z>stainFit.z){
          vec2 p=(vStainBind.xy-stainFit.xy)/stainFit.w;
          vec2 uv=vec2((abs(p.x)-${face?'.115':'.20'})/${face?'.23':'.53'}+.5,
                       (p.y-${face?'.47':'(-.18)'})/${face?'.45':'.76'}+.5);
          if(all(greaterThanEqual(uv,vec2(0.)))&&all(lessThanEqual(uv,vec2(1.)))){
            float density=texture2D(stainMask,uv).a;
            blood=density*(p.x>0.?layer.x:layer.y);
            diffuseColor.rgb=mix(diffuseColor.rgb,vec3(.22,.010,.013)*(.58+.50*density),blood*.92);
          }
        }`).replace('#include <roughnessmap_fragment>','#include <roughnessmap_fragment>\nroughnessFactor=mix(roughnessFactor,.37,blood*.70);');
    };
    m.customProgramCacheKey=()=>key+'|yard-stain-'+Number(face);
    m.needsUpdate=true;
  });
  return levels.value;
}

// Reuse a single batch for airborne drops, even when punches overlap.
export class FightSpray {
  constructor(root,ground){
    this.ground=ground;
    const count=40;
    this.mesh=new T.InstancedMesh(new T.SphereGeometry(1,5,3),
      new T.MeshStandardMaterial({color:0xb52821,roughness:.36}),count);
    this.mesh.instanceMatrix.setUsage(T.DynamicDrawUsage);
    this.mesh.frustumCulled=false;this.mesh.visible=false;root.add(this.mesh);
    this.drops=Array.from({length:count},()=>({p:new T.Vector3(),v:new T.Vector3(),age:1,life:0,size:0}));
    this.cursor=0;this.dummy=new T.Object3D();this.axis=new T.Vector3();this.up=new T.Vector3(0,1,0);
    const stamp=new T.CircleGeometry(1,9);stamp.rotateX(-Math.PI/2);
    const material=new T.MeshStandardMaterial({color:0x82241e,roughness:.46,polygonOffset:true,polygonOffsetFactor:-1,polygonOffsetUnits:-1});
    this.spots=new T.InstancedMesh(stamp,material,24);this.spots.instanceMatrix.setUsage(T.DynamicDrawUsage);
    this.spots.frustumCulled=false;this.spots.visible=false;root.add(this.spots);
    this.marks=Array.from({length:24},()=>({p:new T.Vector3(),age:12,r:0,angle:0}));
    this.nextMark=0;this.spotsDirty=false;
  }
  emit(point,yaw,heavy){
    const f=heavy?1.45:1,dx=-Math.sin(yaw),dz=-Math.cos(yaw);
    for(let i=0;i<(heavy?18:8);i++){
      const d=this.drops[this.cursor++%this.drops.length],ahead=(.30+Math.random()*1.42)*f;
      const side=(Math.random()-.5)*2.35*f;
      d.land=i%3===0;
      d.age=0;d.life=d.land?.88:.22+Math.random()*.22;d.size=(.010+Math.random()*.017)*f;
      d.floor=point.y-1.35;
      d.p.copy(point);d.v.set(dx*ahead+dz*side,.30+Math.random()*1.42,dz*ahead-dx*side);
    }
    this.mesh.visible=true;
  }
  clear(){
    for(const d of this.drops)d.age=d.life;
    for(const m of this.marks)m.age=12;
    this.mesh.count=this.spots.count=0;
    this.spotsDirty=false;
    this.mesh.visible=this.spots.visible=false;
  }
  update(dt){
    if(!this.mesh.visible&&!this.spots.visible)return;
    let n=0;
    for(const d of this.drops){
      d.age+=dt;if(d.age>=d.life)continue;
      d.v.y-=9.1*dt;d.p.addScaledVector(d.v,dt);
      if(d.land && d.p.y<=d.floor+.26){
        const floor=this.ground.probe(d.p.x,d.p.z,d.p.y+.28,.8);
        if(floor && d.p.y<=floor.y+.016){
          const mark=this.marks[this.nextMark++%this.marks.length];
          mark.p.copy(d.p);mark.p.y=floor.y+.009;mark.age=0;
          mark.r=1.9*d.size;mark.angle=Math.atan2(d.v.x,d.v.z);
          this.spotsDirty=true;
          d.age=d.life;continue;
        }
      }
      const s=d.size*(1-(d.age/d.life)**3);
      this.dummy.position.copy(d.p);this.dummy.scale.set(s,s*(1.4+.32*d.v.length()),s);
      this.dummy.quaternion.setFromUnitVectors(this.up,this.axis.copy(d.v).normalize());
      this.dummy.updateMatrix();this.mesh.setMatrixAt(n++,this.dummy.matrix);
    }
    this.mesh.count=n;this.mesh.visible=n>0;
    uploadPrefix(this.mesh.instanceMatrix,n*16);
    for(const m of this.marks){
      if(m.age>=12)continue;
      m.age+=dt;
      if(m.age>9.5)this.spotsDirty=true;
    }
    if(!this.spotsDirty)return;
    this.spotsDirty=false;
    n=0;
    for(const m of this.marks){
      if(m.age>=12)continue;
      const r=m.r*Math.min(1,(12-m.age)/2.5);
      if(r<=0)continue;
      this.dummy.position.copy(m.p);this.dummy.rotation.set(0,m.angle,0);
      this.dummy.scale.set(r*.68,1,r*1.17);this.dummy.updateMatrix();
      this.spots.setMatrixAt(n++,this.dummy.matrix);
    }
    this.spots.count=n;this.spots.visible=n>0;uploadPrefix(this.spots.instanceMatrix,n*16);
  }
}
