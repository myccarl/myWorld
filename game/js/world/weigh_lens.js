import * as T from 'three';
import {filmShader} from './film.js';
import {FullScreenQuad} from 'three/addons/postprocessing/Pass.js';

// One finite-aperture resolve at the medium drawing-buffer size. Sample the
// actual depth buffer, so people in front of the reader cannot bleed into her.
export function makeWeighLens(world,scene,camera){
  const renderer=world.renderer;
  if(!renderer.capabilities.isWebGL2 || world.qualityName==='low' ||
    !renderer.extensions.has('EXT_color_buffer_float')){
    return {render:()=>renderer.render(scene,camera),dispose(){}};
  }
  const size=renderer.getDrawingBufferSize(new T.Vector2());
  const target=new T.WebGLRenderTarget(size.x,size.y,{type:T.HalfFloatType,depthBuffer:true});
  target.depthTexture=new T.DepthTexture(size.x,size.y,T.UnsignedIntType);
  target.samples=Math.min(world.qualityName==='high'?4:2,renderer.capabilities.maxSamples);
  const mat=new T.ShaderMaterial({
    depthTest:false,depthWrite:false,
    defines:{EDGE_SAMPLES:world.qualityName==='high'?8:6,LENS_SAMPLES:world.qualityName==='high'?16:12},
    uniforms:{
      ...world.film.uniforms,
      frame:{value:target.texture},depth:{value:target.depthTexture},size:{value:size},
      nearFar:{value:new T.Vector2(camera.near,camera.far)},
      lostSide:{value:0},focus:{value:3},
      invProj:{value:camera.projectionMatrixInverse},cameraWorld:{value:camera.matrixWorld}
    },
    vertexShader:'varying vec2 vUv;void main(){vUv=uv;gl_Position=vec4(position.xy,0.,1.);}',
    fragmentShader:`varying vec2 vUv;
      ${filmShader}
      uniform sampler2D frame,depth;
      uniform vec2 size,nearFar; uniform float focus,lostSide; uniform mat4 invProj,cameraWorld;
      float zAt(vec2 uv){float d=texture2D(depth,uv).r;return nearFar.x*nearFar.y/(nearFar.y-d*(nearFar.y-nearFar.x));}
      vec3 viewPoint(vec2 uv,float z){
        vec4 p=invProj*vec4(uv*2.-1.,1.,1.);return p.xyz*(z/-p.z);
      }
      float contact(vec3 p){
        vec3 n=normalize(cross(dFdx(p),dFdy(p)));float sum=0.;
        float pixels=clamp(size.y*.13/max(.6,-p.z),3.,32.);
        for(int i=0;i<EDGE_SAMPLES;i++){
          float k=float(i)+.5,angle=k*2.399963;
          vec2 uv=vUv+vec2(cos(angle),sin(angle))*mix(.22,1.,k/float(EDGE_SAMPLES))*pixels/size;
          vec3 arm=viewPoint(uv,zAt(uv))-p;
          float d=max(.0001,length(arm));
          sum+=max(0.,dot(n,arm)/d-.065)*(1.-smoothstep(.014,.22,d));
        }
        return 1.-min(.32,sum*(1.04/float(EDGE_SAMPLES)));
      }
      float column(vec3 p){
        float travel=(p.z+3.47)/.87;if(travel<0.)return 0.;
        vec2 uv=(p.xy-vec2(-.33,-.34)*travel-vec2(-2.30,1.71))/vec2(3.46,1.31);
        vec2 edge=min(uv,1.-uv);
        return smoothstep(-.09,.13,edge.x)*smoothstep(-.12,.22,edge.y);
      }
      void main(){
        float z=zAt(vUv),coc=clamp(7.*(z-focus)/z,-6.,5.)*size.y/600.;
        float radius=max(0.,abs(coc)-.55);
        float ao=contact(viewPoint(vUv,z));
        vec3 c=texture2D(frame,vUv).rgb;float total=1.;
        if(radius>.25){
          for(int i=0;i<LENS_SAMPLES;i++){
            float n=float(i)+.5,angle=n*2.399963;
            vec2 uv=vUv+vec2(cos(angle),sin(angle))*sqrt(n/float(LENS_SAMPLES))*radius/size;
            float delta=zAt(uv)-z;
            float w=1.-smoothstep(.035,.24,max(0.,-delta));
            c+=w*texture2D(frame,uv).rgb;total+=w;
          }
        }
        c*=ao/total;
        vec4 v=invProj*vec4(vUv*2.-1.,1.,1.);
        vec3 ray=(cameraWorld*vec4(v.xyz/(-v.z),0.)).xyz,origin=cameraWorld[3].xyz;
        float dist=min(z,12.),scatter=0.;
        for(int i=0;i<6;i++)scatter+=column(origin+ray*(dist*(float(i)+.5)/6.));
        scatter*=dist*.0028/6.;
        c=c*exp(-dist*.005)+vec3(.60,.75,.86)*scatter;
        gl_FragColor=vec4(c,1.);
        #include <tonemapping_fragment>
        #include <colorspace_fragment>
        gl_FragColor.rgb=printColour(gl_FragColor.rgb,vUv);
        gl_FragColor.rgb*=mix(1.,smoothstep(.07,.58,vUv.x+.04*vUv.y),lostSide);
      }`
  });
  const quad=new FullScreenQuad(mat),subject=new T.Vector3();
  return {
    render(point,dt,cut,lostSide=0){
      mat.uniforms.lostSide.value=lostSide;
      renderer.getDrawingBufferSize(size);
      if(target.width!==size.x||target.height!==size.y)target.setSize(size.x,size.y);
      world.film.begin(camera,dt);
      camera.updateMatrixWorld();
      const distance=Math.max(camera.near,-subject.copy(point).applyMatrix4(camera.matrixWorldInverse).z);
      const f=mat.uniforms.focus;
      f.value=cut?distance:T.MathUtils.damp(f.value,distance,7,dt);
      const previous=renderer.getRenderTarget();
      try{
        renderer.setRenderTarget(target);renderer.render(scene,camera);
        renderer.setRenderTarget(previous);quad.render(renderer);
      }finally{renderer.setRenderTarget(previous);world.film.end(camera);}
    },
    dispose(){quad.dispose();mat.dispose();target.dispose();}
  };
}
