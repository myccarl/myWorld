import * as T from 'three';

const {smoothstep:smooth,clamp,lerp}=T.MathUtils;
// Local eye targets. The clerk's counterfoil is lower than the copy that the
// witness raises, so looking at the paper also changes the tilt of the head.
const targets={
  elsie:[-1.83,1.54,.05],ledger:[-1.60,1.08,-.19],victor:[-1.43,1.62,-1.18],
  hero:[.05,1.63,.04],page:[-.06,1.28,-.16],slater:[1.55,1.83,-1.45],
  player:[-2.08,1.54,.86],threshold:[3.70,1.69,-3.50]
};
const interests=['reader','sceptic','reader','guard','listener','listener','sceptic','reader',
  'guard','reader','sceptic','guard','listener','sceptic','reader','guard','listener'];

function gazeTarget(cue,t,i,kind,speaker,speech){
  if(cue==='ledger'){
    if(speaker==='victor')return kind==='guard'?'player':kind==='reader'?'elsie':'victor';
    if(speaker==='player')return kind==='reader'?'ledger':kind==='sceptic'?'victor':'player';
    if(speech?.readingAccount){
      const age=speech.since;
      if(age<speech.signAt)return kind==='sceptic'?'victor':kind==='reader'?'ledger':'elsie';
      if(age<speech.amountAt)return kind==='guard'?'player':'ledger';
      if(age<speech.answerAt)return kind==='listener'?'elsie':kind==='sceptic'?'victor':'ledger';
      return kind==='reader'?'elsie':kind==='guard'?'ledger':'victor';
    }
    return kind==='reader'?'ledger':kind==='sceptic'?'victor':kind==='guard'?'player':'elsie';
  }
  if(cue==='paper'){
    if(t<.62)return kind==='guard'?'slater':'hero';
    if(t<1.95)return kind==='guard'?'slater':kind==='listener'?'hero':'page';
    // After reading the slip a few workers look up for the answer. Others
    // keep watching the collector at the door. This beat can finish even
    // if the player is still reading the same caption.
    if(t>3.35+.28*((i*7)%6)){
      if(kind==='reader')return i%3===0?'victor':'hero';
      if(kind==='listener')return i%2===0?'victor':'hero';
    }
    return kind==='sceptic'?'victor':kind==='guard'?'slater':kind==='reader'?'page':'hero';
  }
  if(cue==='door')return kind==='reader'?'elsie':'threshold';
  if(cue==='threat')return kind==='reader'?'hero':kind==='sceptic'?'player':'slater';
  if(cue==='gunshot')return 'player';
  if(cue==='froze')return kind==='guard'?'slater':'hero';
  if(cue==='shot')return kind==='sceptic'?'player':'slater';
  return kind==='guard'?'threshold':kind==='reader'?'elsie':speaker||'victor';
}

// One pose per witness, shared by the colour and shadow passes. Positions
// in the GLB are quantized in a uniformly scaled node.
export function poseWitnesses(mesh){
  const cast=mesh.userData.witnesses;
  if(!cast?.length||!mesh.geometry.attributes._witness)return ()=>{};
  const anchors=cast.map(([x,z,yaw,height])=>new T.Vector4(x,z,yaw,height));
  const motion=cast.map(()=>new T.Vector4()),nod=new Float32Array(cast.length);
  const states=cast.map((_,i)=>({target:null,turnAt:0,yaw:0,pitch:0,shiftFrom:0,shiftTo:0,
    nextShift:.8+((i*11)%17)*.39,shiftAt:0,seed:(i+1)*5431}));
  const basis=new T.Vector4(mesh.position.x,mesh.position.y,mesh.position.z,mesh.scale.x);
  const definition=`
    attribute float _witness;
    uniform vec4 queueBasis, queueAnchors[${cast.length}], queueMotion[${cast.length}];
    uniform float queueNod[${cast.length}];
    vec3 queueOffset(vec3 pos,out float angle,out float dip,out vec2 facing){
      int i=int(_witness+.5);
      vec4 a=queueAnchors[i],m=queueMotion[i];
      vec3 p=pos*queueBasis.w+queueBasis.xyz;
      float h=p.y/a.w;
      float chest=smoothstep(.43,.76,h),head=smoothstep(.76,.89,h);
      angle=m.x*chest*(.28+.72*head);dip=queueNod[i]*head;
      float c=cos(angle),s=sin(angle);
      vec2 v=p.xz-a.xy;
      vec2 twist=vec2(c*v.x+s*v.y,-s*v.x+c*v.y)-v;
      facing=-vec2(sin(a.z+angle),cos(a.z+angle));
      float along=dot(v+twist,facing),neckY=p.y-.82*a.w;
      twist+=facing*(sin(dip)*neckY+(cos(dip)-1.)*along);
      float drop=(cos(dip)-1.)*neckY-sin(dip)*along;
      return vec3(twist.x+m.z*chest,drop-m.y*chest,twist.y+m.w*chest)/queueBasis.w;
    }
  `;
  function link(shader){
    shader.uniforms.queueBasis={value:basis};shader.uniforms.queueAnchors={value:anchors};
    shader.uniforms.queueMotion={value:motion};shader.uniforms.queueNod={value:nod};
    shader.vertexShader=definition+shader.vertexShader.replace('#include <begin_vertex>',
      '#include <begin_vertex>\nfloat queueTurn,queueDip;vec2 queueFacing;transformed+=queueOffset(position,queueTurn,queueDip,queueFacing);');
    if(shader.vertexShader.includes('#include <beginnormal_vertex>')){
      shader.vertexShader=shader.vertexShader.replace('#include <beginnormal_vertex>',
        `#include <beginnormal_vertex>
        float queueN,queueD;vec2 queueF;queueOffset(position,queueN,queueD,queueF);
        objectNormal.xz=mat2(cos(queueN),-sin(queueN),sin(queueN),cos(queueN))*objectNormal.xz;
        float forwardN=dot(objectNormal.xz,queueF);
        objectNormal.xz+=queueF*((cos(queueD)-1.)*forwardN+sin(queueD)*objectNormal.y);
        objectNormal.y=cos(queueD)*objectNormal.y-sin(queueD)*forwardN;`);
    }
  }
  mesh.material.onBeforeCompile=link;
  mesh.customDepthMaterial=new T.MeshDepthMaterial({depthPacking:T.RGBADepthPacking,map:mesh.material.map,
    alphaTest:mesh.material.alphaTest,side:mesh.material.side});
  mesh.customDepthMaterial.onBeforeCompile=link;
  let cue,cueStart=0,clock=0,breathTime=0;
  return (next,age,speech,dt)=>{
    breathTime+=Math.min(.1,dt||0);
    const t=Math.max(0,age);
    if(cue!==next){cue=next;cueStart=clock;}
    clock=cueStart+t;
    const speaker=typeof speech==='string'?speech:speech?.speaker;
    const alarm=next==='shot'||next==='gunshot'||next==='froze';
    for(let i=0;i<cast.length;i++){
      const [px,pz,heading,height]=cast[i],state=states[i];
      const key=gazeTarget(next,t,i,interests[i%interests.length],speaker,speech);
      const [x,y,z]=targets[key]||targets.victor;
      const advance=key==='threshold'&&next==='door'?smooth(t,0,2.45):0;
      const dx=px-lerp(x,1.55,advance),dz=pz-lerp(z,-1.45,advance),dist=Math.max(.1,Math.hypot(dx,dz));
      if(key!==state.target){
        state.target=key;state.yaw=motion[i].x;state.pitch=nod[i];
        state.turnAt=clock+.07+.045*((i*7)%11)+.015*dist;
      }
      const attention=smooth(clock-state.turnAt,0,.42+.08*(i%5));
      const wanted=Math.atan2(dx,dz)-heading;
      const turn=clamp(Math.atan2(Math.sin(wanted),Math.cos(wanted)),-.86,.86);
      nod[i]=lerp(state.pitch,clamp(Math.atan2(height*.93-y,dist),-.16,.38),attention);
      // Each worker settles onto one leg, holds it, then chooses another
      // stance after a different wait. Feet and shins have zero weight.
      if(clock>=state.nextShift){
        state.seed=(Math.imul(state.seed,1664525)+1013904223)>>>0;
        const r=state.seed/4294967296;
        state.shiftFrom=state.shiftTo;state.shiftTo=(r>.5?1:-1)*(.012+.021*Math.abs(2*r-1));
        state.shiftAt=clock;state.nextShift=clock+5.4+7.2*r;
      }
      const lean=lerp(state.shiftFrom,state.shiftTo,smooth(clock-state.shiftAt,0,.9+.16*(i%6)));
      const onset=t-.07-.035*((i*7)%11)-.012*dist;
      const recoil=alarm?(.42+.12*((i*3)%6))*smooth(onset,0,.17+.035*(i%3))*
        (1-smooth(onset,.25,1.17+.11*(i%5))):0;
      // An independent clock survives the line gates and skipped
      // sentences. Torso movement falls away completely below the belt.
      const rhythm=breathTime*(1.12+.071*((i*11)%10))+i*2.39;
      const inhale=.005*Math.sin(rhythm)+.0016*Math.sin(2*rhythm-.6);
      const cycle=(breathTime+i*2.91)%(8.4+.57*(i%7));
      const beat=alarm?0:smooth(cycle,1.4,1.92)*(1-smooth(cycle,2.38,3.04));
      const type=interests[i%interests.length];
      const check=type==='guard'?-.34:type==='sceptic'?.19:0;
      const dip=type==='reader'?.16:type==='listener'?.088*Math.sin(5.2*cycle):0;
      nod[i]+=beat*dip-.7*inhale;
      motion[i].set(lerp(state.yaw,turn,attention)+beat*check,.042*recoil+.12*Math.abs(lean)-inhale,
        .077*recoil*dx/dist+Math.cos(heading)*lean,.077*recoil*dz/dist-Math.sin(heading)*lean);
    }
  };
}
