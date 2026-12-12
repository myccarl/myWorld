// Display-referred, after the renderer's ACES shoulder and sRGB conversion.
// Each chapter has a separate 16³ cube. Two bilinear reads interpolate its
// adjacent blue slices. The 2D atlas also works on WebGL 1.
import * as T from 'three';
import {getSetting} from '../state.js';

// Saturation, toe lift, blue in shade, warm highlights, middle grey.
const stock = {
  s01: [.86,.033,.016,.045, .023], // light over the scales
  s02: [.89,.029,.012,.030, .018], // morning street
  s03: [.86,.037,.020,.051, .025], // bench lamp
  s04: [.81,.035,.023,.024, .023], // overcast lock
  s05: [.83,.037,.016,.040, .028], // pay queue
  s06: [.76,.034,.036,.014, .012], // rain
  s07: [.82,.036,.026,.032, .022], // hearing
  s08: [.89,.031,.023,.065, .012], // gaslight
  s09: [.92,.031,.014,.053, .033]  // dawn
};
const cubes=new Map();
function makeCube(id){
  if(cubes.has(id))return cubes.get(id);
  const [sat,lift,cool,warm,mid]=stock[id];
  const data=new Uint8Array(256*16*4);
  const byte=v=>Math.round(T.MathUtils.clamp(v,0,1)*255);
  for(let y=0;y<16;y++)for(let z=0;z<16;z++)for(let x=0;x<16;x++){
    const r=x/15,g=y/15,b=z/15,l=.213*r+.715*g+.072*b;
    const i=4*(256*y+16*z+x);
    // Keep black above the display floor without fogging middle tones.
    const toe=lift*(1-l)**3,body=4*l*(1-l);
    const tone=l+toe+body*(mid+.045*(l-.45));
    const amber=warm*body*T.MathUtils.smoothstep(l,.15,.78);
    const slate=cool*(1-T.MathUtils.smoothstep(l,.12,.65))*(.5+l);
    data[i]=byte(tone+(r-l)*sat+amber-.45*slate);
    data[i+1]=byte(tone+(g-l)*sat+.12*amber+.17*slate);
    data[i+2]=byte(tone+(b-l)*sat-.68*amber+slate);
    data[i+3]=255;
  }
  const tex=new T.DataTexture(data,256,16);
  tex.name='Greylock / '+id;
  tex.minFilter=tex.magFilter=T.LinearFilter;
  tex.needsUpdate=true;
  cubes.set(id,tex);
  return tex;
}

export const filmShader=`
  uniform sampler2D chapterLUT;
  uniform vec3 filmMix;
  uniform float grainFrame;
  vec3 printColour(vec3 c,vec2 uv){
    if(filmMix.x<=0.)return c;
    vec3 a=clamp(c,0.,1.)*15.;
    vec2 p=vec2(a.x+16.*floor(a.z)+.5,a.y+.5)/vec2(256.,16.);
    vec3 film=mix(texture2D(chapterLUT,p).rgb,texture2D(chapterLUT,p+vec2(.0625,0.)).rgb,fract(a.z));
    vec2 v=(uv-.5)*2.;
    float edge=smoothstep(.22,1.8,dot(v,v));
    float grain=fract(52.982*fract(dot(gl_FragCoord.xy+grainFrame,vec2(.06711,.005837))))-.5;
    film*=1.-filmMix.y*edge;
    film+=grain*filmMix.z*(1.-.65*film.g);
    return mix(c,film,filmMix.x);
  }
`;

// Bind once per character. Eye bones are in different local spaces across
// Rocketbox variants. Never use a standing height to focus a bent actor.
const eyes=new WeakMap(),other=new T.Vector3();
export function focusEyes(root,out){
  if(!root?.visible)return false;
  let pair=eyes.get(root);
  if(!pair){
    pair={};
    root.traverse(o=>{
      if(!o.isBone)return;
      const name=o.name.toLowerCase().replace(/[^a-z0-9]/g,'');
      if(/^bip0[12]leye$/.test(name))pair.left=o;
      if(/^bip0[12]reye$/.test(name))pair.right=o;
    });
    eyes.set(root,pair);
  }
  if(!pair.left||!pair.right)return false;
  pair.left.getWorldPosition(out);
  out.lerp(pair.right.getWorldPosition(other),.5);
  return true;
}

export class Film {
  constructor(world){
    this.enabled=world.foundry&&world.q.post!=='none';
    this.high=world.qualityName==='high';
    this.uniforms={chapterLUT:{value:null},filmMix:{value:new T.Vector3()},grainFrame:{value:0}};
    this.saved=new T.Vector3();
    this.setChapter(null);
  }
  setChapter(name){
    const id=name?.slice(0,3);
    this.active=!!(this.enabled&&stock[id]);
    this.cinematic=false;
    this.speaker=null;
    this.emotion='calm';this.who=null;
    this.time=0;
    this.uniforms.chapterLUT.value=this.active?makeCube(id):null;
    this.uniforms.filmMix.value.set(this.active?1:0,0,0);
  }
  begin(camera,dt){
    if(!this.active)return;
    const u=this.uniforms;
    this.time+=dt;
    u.filmMix.value.y=this.cinematic?(this.high?.145:.11):0;
    u.filmMix.value.z=this.cinematic?(this.high?.009:.005):0;
    u.grainFrame.value=Math.floor(this.time*12)%127;
    if(!this.cinematic||!getSetting('shake'))return;
    // Sub-millimetre translation, applied only while drawing. The follow
    // camera, shadow snapping and interactive ray casts keep their exact pose.
    const t=this.time,a=this.high?.00062:.00042;
    this.saved.copy(camera.position);
    camera.translateX(a*(Math.sin(t*1.7)+.21*Math.sin(t*4.9)));
    camera.translateY(a*(.74*Math.sin(t*2.15)+.15*Math.sin(t*6.1)));
    this.shifted=true;
  }
  end(camera){
    if(!this.shifted)return;
    camera.position.copy(this.saved);
    camera.updateMatrixWorld();
    this.shifted=false;
  }
}
