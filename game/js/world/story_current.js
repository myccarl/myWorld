import * as T from 'three';
import {mesh} from './story_objects.js';

// The inserts are shot at a different scale from the navigable canal.
// Displace only the visible patch. Use a broad crest shape underneath the smaller ripples.
export function current(root,low,calm=false){
  const n=low?32:72,geo=new T.PlaneGeometry(3.9,3.9,n,n);geo.rotateX(-Math.PI/2);
  const surface=mesh(root,geo,0x645646),mat=surface.material;
  const phase={value:0};
  mat.roughness=.26;mat.emissiveIntensity=.08;
  mat.onBeforeCompile=shader=>{
    shader.uniforms.flow=phase;
    shader.uniforms.calm={value:calm?1:0};
    shader.vertexShader='uniform float flow; varying vec3 wave;\n'+shader.vertexShader.replace('#include <begin_vertex>',`
      #include <begin_vertex>
      vec2 p=position.xz;
      float h=.011*sin(p.x*24.+p.y*7.+flow*8.)*cos(p.y*18.-flow*8.)
         +.005*sin(p.y*53.+p.x*29.+flow*16.)+.003*cos(p.x*76.-p.y*59.+flow*19.);
      transformed.y+=h;
      wave=transformed;`);
    shader.fragmentShader=`
      uniform float flow;
      uniform float calm;
      varying vec3 wave;
      float randWater(vec2 p){
        vec3 a=fract(p.xyx*vec3(.1031,.11369,.13787));
        a+=dot(a,a.yzx+19.19);
        return fract((a.x+a.y)*a.z);
      }
      float waterNoise(vec2 p){
        vec2 i=floor(p),u=fract(p);
        u=u*u*(3.-2.*u);
        return mix(mix(randWater(i),randWater(i+vec2(1,0)),u.x),
                   mix(randWater(i+vec2(0,1)),randWater(i+vec2(1,1)),u.x),u.y);
      }
    `+shader.fragmentShader.replace('#include <opaque_fragment>',`
      vec2 xy=wave.xz*vec2(13.,29.)+flow*vec2(2.,-3.);
      float a=waterNoise(xy),b=waterNoise(xy*2.7+vec2(a*2.,flow*5.));
      float ripple=waterNoise(xy*5.3+vec2(b*2.,-a*4.));
      float foam=smoothstep(.755,.945,a*.41+b*.35+ripple*.24+wave.y*9.);
      vec3 s=vec3(.084,.057,.032)*(.49+b*.7);
      float rough=.35*a+.28*b+.22*ripple+wave.y*7.;
      vec3 gleam=mix(vec3(.068,.102,.127),vec3(.39,.46,.54),smoothstep(.41,.70,rough));
      float fres=1.-abs(dot(normal,normalize(vViewPosition)));
      outgoingLight=mix(s,gleam,.08+smoothstep(.34,.85,rough)*.82+fres*.08);
      outgoingLight+=vec3(.9,.91,.85)*foam;
      outgoingLight=mix(outgoingLight,vec3(.018,.021,.022)+outgoingLight*.37,calm);
      #include <opaque_fragment>`);
  };
  return u=>{phase.value=u;};
}
