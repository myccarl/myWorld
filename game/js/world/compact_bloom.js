import * as THREE from 'three';
import { Pass, FullScreenQuad } from 'three/addons/postprocessing/Pass.js';

const vertexShader = 'varying vec2 vUv; void main(){vUv=uv;gl_Position=vec4(position.xy,0.,1.);}';

function target(name) {
  const rt = new THREE.WebGLRenderTarget(1,1,{type:THREE.HalfFloatType,depthBuffer:false});
  rt.texture.name = name;
  return rt;
}

// Render only the low-frequency light field here. The final display pass adds
// it to the HDR scene before tone mapping and grades the result in display space.
export class CompactBloom extends Pass {
  constructor() {
    super();
    this.needsSwap = false;
    this.strength = .55;
    this.near = target('Bloom quarter');
    this.wide = target('Bloom eighth');
    this.extract = new THREE.ShaderMaterial({
      vertexShader, depthTest:false, depthWrite:false, toneMapped:false,
      uniforms:{source:{value:null},pixel:{value:new THREE.Vector2()}},
      fragmentShader:`uniform sampler2D source;uniform vec2 pixel;varying vec2 vUv;
      vec3 bright(vec2 offset){
        vec3 c=texture2D(source,vUv+offset*pixel).rgb;
        float l=dot(c,vec3(.299,.587,.114));return c*smoothstep(.78,.90,l);
      }
      void main(){gl_FragColor=vec4(.25*(bright(vec2(-1.,-1.))+bright(vec2(1.,-1.))+
        bright(vec2(-1.,1.))+bright(vec2(1.,1.))),1.);}`
    });
    this.blur = new THREE.ShaderMaterial({
      vertexShader, depthTest:false, depthWrite:false, toneMapped:false,
      uniforms:{source:{value:this.near.texture},pixel:{value:new THREE.Vector2()}},
      fragmentShader:`uniform sampler2D source;uniform vec2 pixel;varying vec2 vUv;
      void main(){
        vec3 c=texture2D(source,vUv).rgb*.25;
        c+=(texture2D(source,vUv+pixel*vec2(1.3,1.3)).rgb+texture2D(source,vUv-pixel*vec2(1.3,1.3)).rgb+
            texture2D(source,vUv+pixel*vec2(-1.3,1.3)).rgb+texture2D(source,vUv+pixel*vec2(1.3,-1.3)).rgb)*.125;
        c+=(texture2D(source,vUv+pixel*vec2(3.3,0.)).rgb+texture2D(source,vUv-pixel*vec2(3.3,0.)).rgb+
            texture2D(source,vUv+pixel*vec2(0.,3.3)).rgb+texture2D(source,vUv-pixel*vec2(0.,3.3)).rgb)*.0625;
        gl_FragColor=vec4(c,1.);
      }`
    });
    this.quad = new FullScreenQuad(this.extract);
  }
  setSize(w,h) {
    this.near.setSize(Math.max(1,Math.ceil(w/4)),Math.max(1,Math.ceil(h/4)));
    this.wide.setSize(Math.max(1,Math.ceil(w/8)),Math.max(1,Math.ceil(h/8)));
    this.extract.uniforms.pixel.value.set(1/w,1/h);
    this.blur.uniforms.pixel.value.set(1/this.near.width,1/this.near.height);
  }
  render(renderer,write,read) {
    this.extract.uniforms.source.value=read.texture;
    this.quad.material=this.extract;
    renderer.setRenderTarget(this.near);this.quad.render(renderer);
    this.quad.material=this.blur;
    renderer.setRenderTarget(this.wide);this.quad.render(renderer);
  }
  dispose() {
    this.near.dispose();this.wide.dispose();this.extract.dispose();this.blur.dispose();
  }
}
