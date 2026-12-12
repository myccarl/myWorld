import * as T from 'three';

// The capture origin is at the reader. Reflect the dirty sash and the two
// surrounding walls in existing PBR materials, independently of the camera.
export function bakeWeighProbe(renderer){
  const room=new T.Scene();
  const mat=new T.ShaderMaterial({side:T.BackSide,depthWrite:false,
    vertexShader:`varying vec3 dir;void main(){dir=position;gl_Position=projectionMatrix*modelViewMatrix*vec4(position,1.);}`,
    fragmentShader:`varying vec3 dir;
    void main(){
      vec3 d=normalize(dir);
      vec3 c=mix(vec3(.16,.105,.068),vec3(.115,.14,.165),smoothstep(-.55,.70,d.y));
      c+=vec3(.22,.155,.092)*pow(max(0.,dot(d,normalize(vec3(1.,.05,1.)))),3.);
      if(d.z<-.015){
        vec2 wall=vec2(-1.8,1.45)+d.xy*(-3.48/d.z);
        vec2 uv=(wall-vec2(-2.3,1.72))/vec2(3.45,1.3);
        if(all(greaterThan(uv,vec2(0.)))&&all(lessThan(uv,vec2(1.)))){
          vec2 bar=abs(fract(uv*vec2(6.,2.))-.5);
          float pane=1.-max(smoothstep(.425,.50,bar.x),smoothstep(.45,.50,bar.y));
          c+=vec3(2.1,2.78,3.35)*pane*(.68+.32*uv.y);
        }
      }
      gl_FragColor=vec4(c,1.);
    }`});
  const mesh=new T.Mesh(new T.SphereGeometry(9,24,12),mat);room.add(mesh);
  const cube=new T.WebGLCubeRenderTarget(64,{type:T.HalfFloatType,depthBuffer:false});
  new T.CubeCamera(.1,20,cube).update(renderer,room);
  const generator=new T.PMREMGenerator(renderer);
  const filtered=generator.fromCubemap(cube.texture);
  generator.dispose();cube.dispose();mesh.geometry.dispose();mat.dispose();
  return filtered;
}

let stored;
function loadWindowProbe(){
  return stored??=(async()=>{
    const res=await fetch('assets/shore/weigh_window_ibl.bin.gz');
    if(!res.ok)throw Error('Window reflection '+res.status);
    let bytes=await res.arrayBuffer();
    if(new DataView(bytes).getUint16(0,false)===0x1f8b){
      const stream=new Blob([bytes]).stream().pipeThrough(new DecompressionStream('gzip'));
      bytes=await new Response(stream).arrayBuffer();
    }
    const head=new DataView(bytes);
    const width=head.getUint32(4,true),height=head.getUint32(8,true);
    if(head.getUint32(0,false)!==0x47574942||bytes.byteLength!==12+width*height*8)throw Error('Invalid window reflection');
    return {data:new Uint16Array(bytes,12),width,height};
  })().catch(e=>{stored=null;throw e;});
}

export function lightWeighRoom(scene,world){
  const renderer=world.renderer;
  scene.background=new T.Color(0x302e2d);
  const supportsProbe=renderer.capabilities.isWebGL2 || renderer.extensions.has('OES_texture_half_float_linear');
  let probe,closed=false,staticTexture;
  function restore(){
    if(!supportsProbe||staticTexture||closed||renderer.getContext().isContextLost())return;
    const next=bakeWeighProbe(renderer);scene.environment=next.texture;
    probe?.dispose();probe=next;
  }
  const ready=supportsProbe?loadWindowProbe().then(({data,width,height})=>{
    if(closed)return;
    const tex=new T.DataTexture(data,width,height,T.RGBAFormat,T.HalfFloatType);
    tex.name='Weigh-house window reflection';tex.mapping=T.CubeUVReflectionMapping;
    tex.colorSpace=T.LinearSRGBColorSpace;tex.minFilter=tex.magFilter=T.LinearFilter;tex.needsUpdate=true;
    scene.environment=staticTexture=tex;probe?.dispose();probe=null;
  }).catch(restore):Promise.resolve();
  const sky=new T.HemisphereLight(0xd1dfe6,0x977b64,supportsProbe ? .47 : .82);
  const key=new T.SpotLight(0xdce9f4,82,14,.77,.90,2);
  key.position.set(.37,2.88,-3.26);key.target.position.set(-1.85,1.14,.15);
  key.castShadow=world.q.shadows!=='none';key.shadow.mapSize.setScalar(world.q.shadowMap||1024);
  key.shadow.camera.near=.20;key.shadow.camera.far=13;key.shadow.normalBias=world.qualityName==='high'?.006:.010;key.shadow.bias=-.00017;
  // Soft penumbra from the sill, jamb and putty bars. Use a projected mask
  // in light space so the same band also falls on the boards and the desk.
  const size=128,mask=new Uint8Array(size*size*4),step=T.MathUtils.smoothstep;
  for(let y=0;y<size;y++)for(let x=0;x<size;x++){
    const u=(x+.5)/size,v=(y+.5)/size;
    const aperture=step(u,.25,.34)*(1-step(u,.52,.61))*step(v,.22,.32)*(1-step(v,.524,.577));
    const bars=1-.20*Math.exp(-(((u-.43)/.012)**2))-.17*Math.exp(-(((v-.42)/.013)**2));
    const i=(y*size+x)*4,value=Math.round(255*(.08+.92*aperture*bars));
    mask[i]=mask[i+1]=mask[i+2]=value;mask[i+3]=255;
  }
  key.map=new T.DataTexture(mask,size,size);key.map.minFilter=key.map.magFilter=T.LinearFilter;
  key.map.needsUpdate=true;
  // Indirect light from the entrance and the floor reaches the eyes and the
  // fingers. It falls off before filling the entire back row.
  const bounce=new T.SpotLight(0xffdec3,16.5,8,.48,.89,2);
  bounce.position.set(.46,2.42,1.36);bounce.target.position.set(-1.76,1.42,.10);
  // The opposite entrance gives the pay platform a softer return. It is
  // fixed to the doorway, so a cut from Elsie to Slater does not move a light.
  const entrance=new T.SpotLight(0xe1d4c1,44,12,.46,.86,2);
  entrance.position.set(-2.55,2.12,4.72);entrance.target.position.set(1.65,.92,-1.46);
  if(world.qualityName!=='low'){
    // High transom behind the scale. Separate dark caps from the brick
    // without another shadow map or moving highlights on reverse cuts.
    const edge=new T.SpotLight(0xc3e6ff,10,5,.95,.92,2);
    edge.position.set(2.94,2.77,-2.81);
    edge.target.position.set(1.63,1.25,-.94);
    scene.add(edge,edge.target);
  }
  scene.add(sky,key,key.target,bounce,bounce.target,entrance,entrance.target);
  return {ready,restore,key,dispose:()=>{closed=true;staticTexture?.dispose();probe?.dispose();key.map.dispose();key.shadow.dispose();}};
}
