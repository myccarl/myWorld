import * as T from 'three';
import {seedRandom} from './lock_stage.js';
import {V,add,cord} from './story_objects.js';

export function tide(x,z,t){
  return .103*Math.sin(2.4*x+1.1*z-3.6*t)+.07*Math.sin(3.9*z-1.1*x+4.3*t)+.037*Math.cos(5*x+6*z-5*t);
}

const swell=`
uniform float moment,flash;
uniform vec4 keel;
uniform vec3 splash;
float tide(vec2 p){
  return .103*sin(2.4*p.x+1.1*p.y-3.6*moment)+.07*sin(3.9*p.y-1.1*p.x+4.3*moment)
    +.037*cos(5.*p.x+6.*p.y-5.*moment);
}
varying vec3 lake;
`;
function flood(stage,u){
  const low=stage.low;
  const water=new T.ShaderMaterial({uniforms:u,defines:low?{SIMPLE:1}:{},
    vertexShader:swell+`
    void main(){
      lake=(modelMatrix*vec4(position,1.)).xyz;
      lake.y+=tide(lake.xz);
      gl_Position=projectionMatrix*viewMatrix*vec4(lake,1.);
    }`,
    fragmentShader:swell+`
    float hash(vec2 p){
      vec3 q=fract(p.xyx*vec3(.1031,.11369,.13787));q+=dot(q,q.yzx+19.19);
      return fract((q.x+q.y)*q.z);
    }
    float n(vec2 p){
      vec2 i=floor(p),f=fract(p);f=f*f*(3.-2.*f);
      return mix(mix(hash(i),hash(i+vec2(1,0)),f.x),mix(hash(i+vec2(0,1)),hash(i+1.),f.x),f.y);
    }
    float drops(vec2 p){
      float h=hash(floor(p)),t=fract(h+moment*1.8);
      float r=length(fract(p)-.5-.2*(vec2(h,fract(h*4.))-.5));
      return (1.-smoothstep(.006,.042,abs(r-.36*t)))*(1.-t)*step(.53,h);
    }
    void main(){
      vec2 p=lake.xz,q=p-vec2(moment*.91,moment*.34);
      vec3 eye=cameraPosition-lake;
      float dist=length(eye);eye/=dist;
      vec2 b=p-keel.xy;
      b=abs(mat2(cos(keel.z),sin(keel.z),-sin(keel.z),cos(keel.z))*b);
      float hull=length(vec2(max(0.,b.x-4.65)*.81,b.y));
      float wash=1.-smoothstep(.07,.99,abs(hull-1.02));
      float edge=min(abs(p.x+7.18),abs(p.y-3.));
      float foam=max(wash*keel.w,1.-smoothstep(.13,.8,edge));
      float f=n(q*4.),g=n(q*19.);
      float raindrop=0.;
      #ifndef SIMPLE
        raindrop=drops(p*2.8)*(1.-smoothstep(5.,16.,dist));
        g=mix(g,n(q*48.+f),.37);
      #endif
      float l=length(p-splash.xy);
      foam+=splash.z*(1.-smoothstep(.13,.43,abs(l-.63+splash.z*.6)));
      vec2 slope=vec2(tide(p)-tide(p+vec2(.04,0.)),tide(p)-tide(p+vec2(0.,.04)))*24.;
      vec3 N=normalize(vec3(slope.x+(g-.5)*.66,1.,slope.y+(f-.5)*.4+raindrop*.65));
      float fres=pow(clamp(1.-dot(eye,N),.0,1.),3.);
      float light=pow(max(0.,dot(reflect(-eye,N),normalize(vec3(-.26,.53,-.8)))),23.);
      vec3 mud=mix(vec3(.017,.011,.008),vec3(.208,.128,.036),.42+lake.y*1.4+.3*f);
      vec3 sky=mix(vec3(.059,.094,.117),vec3(.17,.24,.29),smoothstep(-.03,.66,reflect(-eye,N).y));
      vec3 rgb=mix(mud,sky,.13+.77*fres)+vec3(.81,.94,1.)*(light*.42+.17*raindrop);
      rgb*=1.-.42*keel.w*(1.-smoothstep(1.,1.45,hull));
      float cap=smoothstep(.83,1.34,g*.72+f*.32+foam*.62+max(0.,lake.y-.11)*2.);
      rgb=mix(rgb,vec3(.38,.4,.37),cap);
      rgb=mix(rgb,vec3(.116,.156,.19),smoothstep(14.,37.,dist));
      gl_FragColor=vec4(rgb*(1.+flash),1.);
      #include <tonemapping_fragment>
      #include <colorspace_fragment>
    }`});
  const geo=new T.PlaneGeometry(62,36,low?96:320,low?56:190).rotateX(-Math.PI/2);
  add(stage.scene,new T.Mesh(geo,water),0,0,-3);
}

function squall(stage,u,span,count,opacity,len){
  const random=seedRandom(count),buf=[];
  for(let i=0;i<count;i++){
    const p=[random(),random(),random()];
    buf.push(...p,0,...p,1);
  }
  const geo=new T.BufferGeometry();
  geo.setAttribute('streak',new T.Float32BufferAttribute(buf,4));
  geo.setAttribute('position',new T.Float32BufferAttribute(new Float32Array(count*6),3));
  const mat=new T.ShaderMaterial({uniforms:{...u,width:{value:span},alpha:{value:opacity},extent:{value:len}},
    transparent:true,depthWrite:false,vertexShader:`
      attribute vec4 streak;
      uniform float width,moment,extent;
      varying float a;
      void main(){
        vec3 d=vec3(.51,-1.,.17);
        vec3 q=streak.xyz+(d*moment*(10.+5.*streak.z)-cameraPosition)/width;
        vec3 p=(fract(q)-.5)*width;
        a=(.16+.84*streak.w)*smoothstep(.65,1.8,length(p))*(1.-smoothstep(.34,.5,length(p)/width));
        gl_Position=projectionMatrix*viewMatrix*vec4(cameraPosition+p+d*extent*streak.w,1.);
      }`,
    fragmentShader:`uniform float alpha,flash; varying float a;
      void main(){gl_FragColor=vec4(vec3(.77,.86,.94)*(1.+flash),a*alpha);}`});
  const rain=add(stage.scene,new T.LineSegments(geo,mat));rain.frustumCulled=false;rain.renderOrder=15;
}

export function weather(stage){
  const u={moment:{value:0},keel:{value:new T.Vector4()},flash:{value:0},splash:{value:V(0,0,0)}};
  const scene=stage.scene,random=seedRandom(601);
  scene.background=new T.Color(0x879aa5);scene.fog=new T.FogExp2(0x667c87,.036);
  const sky=add(scene,new T.HemisphereLight(0xc1dcf8,0x887455,1.19));
  const sun=stage.light(0xd5ecff,2.7,[-5,10,-8],[0,0,1],9);
  stage.light(0xffdfbc,.97,[4,3,7],[0,1,0]);
  flood(stage,u);
  squall(stage,u,9,stage.low?1000:2700,.28,.17);
  squall(stage,u,24,stage.low?1800:6800,.32,.25);
  if(!stage.low)squall(stage,u,48,12600,.33,.42);
  const bolt=cord(scene,0xffffff,.052,[[3,17,-17],[4,12,-16],[3.4,11,-16],[5.7,8,-16],[5.4,7.9,-16],[8,2,-16]]);
  bolt.material.emissiveIntensity=7;bolt.material.fog=false;
  const drops=new Float32Array((stage.low?130:820)*3),geom=new T.BufferGeometry();
  geom.setAttribute('position',new T.BufferAttribute(drops,3));
  const spray=add(scene,new T.Points(geom,new T.PointsMaterial({size:.055,color:0xe6f0ee,opacity:.67,transparent:true,depthWrite:false})));
  spray.frustumCulled=false;
  const seeds=drops.map(()=>random());
  return (t,hull,level,splash)=>{
    const flash=Math.max(0,1-Math.abs((t+5.41)%6.4-.78)*12);
    u.flash.value=flash;sun.intensity=2.21+6*flash;sky.intensity=1.19+1.5*flash;
    bolt.visible=flash>.32;scene.background.copy(scene.fog.color).multiplyScalar(1+.93*flash);
    u.moment.value=t;u.keel.value.set(hull.position.x,hull.position.z,hull.rotation.y,level);
    u.splash.value.copy(splash);
    const v=V();
    hull.updateWorldMatrix(true,false);
    for(let i=0;i<drops.length;i+=3){
      const k=seeds[i],j=seeds[i+1],r=seeds[i+2],f=(t*(1.3+j)+r)%1;
      if(k<.18&&splash.z){
        const a=j*6.28;
        v.set(splash.x+Math.cos(a)*f*.47,splash.z*r*2*f*(1-f)+.12,splash.y+Math.sin(a)*f*.47);
      }else{
        v.set((j-.5)*10,0,(r>.48?1:-1)*(1+f*.54)).applyMatrix4(hull.matrixWorld);
        v.y=tide(v.x,v.z,t)+level*f*(1-f)*k*(1.7+Math.sin(t*5+j*15))-(1-level);
        v.x+=f*.29;
      }
      v.toArray(drops,i);
    }
    geom.attributes.position.needsUpdate=true;
  };
}
