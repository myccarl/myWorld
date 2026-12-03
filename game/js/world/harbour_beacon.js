import * as T from 'three';

const lens=new T.Vector3(-110,9.64,60);
const LENGTH=116, PERIOD=10.4;
const moodPower={dusk:.43,night:1,dawn:.26,daybreak:.10,storm:0};

function flareTexture(){
  const n=64,p=new Uint8Array(n*n*4);
  for(let j=0;j<n;j++)for(let i=0;i<n;i++){
    const r=Math.hypot((i+.5-n/2)/(n/2),(j+.5-n/2)/(n/2)),k=(j*n+i)*4;
    p[k]=255;p[k+1]=245;p[k+2]=208;
    p[k+3]=Math.round(255*Math.min(1,1.9*Math.exp(-25*r*r)+.24*Math.exp(-5*r*r))*(1-T.MathUtils.smoothstep(r,.65,1)));
  }
  const t=new T.DataTexture(p,n,n);t.magFilter=t.minFilter=T.LinearFilter;t.needsUpdate=true;return t;
}

// A single soft, camera-facing atmospheric slice. Width grows from the lantern
// aperture; intensity decays along the throw and with camera distance.
function lightShaft(){
  const pos=[],idx=[];
  for(let i=0;i<=20;i++){
    const end=i/20;
    pos.push(-1,end,0,1,end,0);
    if(i){const k=2*i;idx.push(k-2,k-1,k,k-1,k+1,k);}
  }
  const geo=new T.BufferGeometry();
  geo.setAttribute('position',new T.Float32BufferAttribute(pos,3));geo.setIndex(idx);
  const mat=new T.ShaderMaterial({
    uniforms:{sourcePos:{value:lens.clone()},axis:{value:new T.Vector3(1,-.086,0).normalize()},power:{value:0},beamLength:{value:LENGTH}},
    transparent:true,blending:T.AdditiveBlending,depthWrite:false,depthTest:true,side:T.DoubleSide,toneMapped:false,
    vertexShader:`
      uniform vec3 sourcePos,axis;uniform float beamLength;
      varying vec2 section;varying float eyeDistance;
      void main(){
        section=position.xy;vec3 eye=cameraPosition-sourcePos;
        vec3 across=cross(axis,normalize(eye+vec3(.0001)));
        across=normalize(across+vec3(0.,.001,0.));
        float t=position.y,range=1.+beamLength*t;
        vec3 p=sourcePos+range*axis+across*position.x*(.14+.039*range);
        eyeDistance=distance(p,cameraPosition);
        gl_Position=projectionMatrix*viewMatrix*vec4(p,1.);
      }`,
    fragmentShader:`
      uniform float power;varying vec2 section;varying float eyeDistance;
      void main(){
        float sides=exp(-4.3*section.x*section.x)*(1.-smoothstep(.73,1.,abs(section.x)));
        float tail=exp(-1.65*section.y)*(1.-smoothstep(.73,1.,section.y));
        float air=1./(1.+.013*eyeDistance);
        float nearClip=smoothstep(1.8,10.,eyeDistance);
        gl_FragColor=vec4(vec3(1.,.82,.52),power*sides*tail*air*nearClip);
      }`
  });
  const shaft=new T.Mesh(geo,mat);shaft.frustumCulled=false;shaft.name='Lighthouse scattered beam';
  return shaft;
}

export class HarbourBeacon {
  constructor(world,ocean,ground){
    this.world=world;this.ocean=ocean;this.ground=ground;
    this.shaft=lightShaft();
    this.flare=new T.Sprite(new T.SpriteMaterial({map:flareTexture(),transparent:true,depthWrite:false,
      blending:T.AdditiveBlending,fog:false,toneMapped:false}));
    this.flare.name='Lighthouse rotating lens';
    world.scene.add(this.shaft,this.flare);this.shaft.visible=this.flare.visible=false;
    this.power=0;this.phase=0;this.clock=0;this.nextOcclusion=0;this.lineClear=true;
    this.dir=new T.Vector3();this.ray=new T.Raycaster();
  }
  update(dt,mood,camera){
    this.power=mood?T.MathUtils.damp(this.power,moodPower[mood]??0,1.9,dt):0;
    if(this.power<.003){
      this.shaft.visible=this.flare.visible=false;
      if(this.ocean)this.ocean.uniforms.uBeacon.value.z=0;
      return;
    }
    this.clock+=dt;this.phase=(this.phase+dt*Math.PI*2/PERIOD)%(2*Math.PI);
    const x=Math.cos(this.phase),z=Math.sin(this.phase);
    // The landward sector is shuttered. Even the widest part of the beam
    // remains offshore by the time it meets roofs or water at head height.
    const level=this.power*T.MathUtils.smoothstep(z,-.14,.055);
    const axis=this.shaft.material.uniforms.axis.value.set(x,-.092,z).normalize();
    if(this.ocean)this.ocean.uniforms.uBeacon.value.set(x,z,level);
    const eye=camera.position,dist=eye.distanceTo(lens);
    this.dir.subVectors(eye,lens).normalize();
    const alignment=this.dir.dot(axis),pulse=T.MathUtils.smoothstep(alignment,.987,.9993);
    this.shaft.visible=level>.005 && dist<LENGTH+camera.far;
    this.shaft.material.uniforms.power.value=level*(.23+.25*pulse);
    this.flare.visible=level>.005 && alignment>.20 && dist<146;
    if(!this.flare.visible)return;
    const p=this.flare.position.copy(lens).addScaledVector(axis,.93);
    const fraction=Math.min(1,.86*camera.far/dist);
    p.lerp(eye,1-fraction);
    if(fraction<1){
      // Check just the clipped-off interval. Nearby occluders are handled by
      // normal depth testing, including doors and walls in front of the camera.
      if(this.clock>=this.nextOcclusion){
        this.nextOcclusion=this.clock+.15;
        this.ray.set(p,this.dir.subVectors(lens,p).normalize());
        this.ray.near=.01;this.ray.far=Math.max(.02,p.distanceTo(lens)-1.7);
        this.lineClear=!this.ground.firstHit(this.ray);
      }
      if(!this.lineClear){this.flare.visible=false;return;}
    }
    this.flare.scale.setScalar(fraction*(.46+(.82+.009*dist)*pulse));
    this.flare.material.opacity=level*(.12+.84*pulse)*(1-T.MathUtils.smoothstep(dist,110,146));
  }
}
