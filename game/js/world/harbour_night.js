// Fixed night fixtures for the free-roam harbour. The small pools are sampled
// once on the collision surfaces, including line of sight back to each bulb.
import * as T from 'three';
import {GLTFLoader} from 'three/addons/loaders/GLTFLoader.js';
import {MeshoptDecoder} from 'three/addons/libs/meshopt_decoder.module.js';
import {mergeGeometries} from 'three/addons/utils/BufferGeometryUtils.js';

const V=(x,y,z)=>new T.Vector3(x,y,z);
const stations=[
  {name:'泊位桩灯',p:[-8.68,1.63,55.04],aim:[-10.22,.60,54.45],floor:.60,span:[3.05,4.25],power:12,mount:'pile'},
  {name:'栈桥口',p:[-11.32,1.63,41],aim:[-10.15,.42,39.62],floor:.60,span:[2.9,4.55],power:13,mount:'pile'},
  {name:'船棚侧灯',p:[-.49,2.10,22.74],aim:[1.20,0,23.55],floor:0,span:[4.6,4.5],power:15,mount:'east'},
  {name:'五金铺巷口',p:[24.34,2.29,7.55],aim:[26.83,0,6.05],floor:0,span:[4.8,4.9],power:17,mount:'east'},
  {name:'小屋门灯',p:[44,2.07,25.34],aim:[45.03,0,23.90],floor:0,span:[4.05,4.5],power:18,mount:'porch'}
];
const dim={day:0,noon:0,afternoon:0,dusk:.39,night:1,dawn:.13,daybreak:.05,storm:0};

function* bakeRows(lamp,ground,out){
  const [cx,,cz]=lamp.aim,[rx,rz]=lamp.span;
  const sx=Math.ceil(rx*2/.29),sz=Math.ceil(rz*2/.29);
  const dir=V(0,0,0),ray=new T.Raycaster(),from=V(...lamp.p),axis=V(...lamp.aim).sub(from).normalize();
  const at=new Int32Array((sx+1)*(sz+1)).fill(-1);
  const tri=(a,b,c)=>{
    if(a<0||b<0||c<0)return;
    const ay=out.pos[a*3+1],by=out.pos[b*3+1],cy=out.pos[c*3+1];
    if(Math.max(ay,by,cy)-Math.min(ay,by,cy)<.27)out.idx.push(a,b,c);
  };
  for(let iz=0;iz<=sz;iz++){
   for(let ix=0;ix<=sx;ix++){
    const x=cx-rx+2*rx*ix/sx,z=cz-rz+2*rz*iz/sz;
    if(lamp.mount==='pile' && z>39.6 && (x< -11.44||x> -8.56))continue;
    // Sconces face away from the siding: the sea-facing shed and the porch
    // wall are hard boundaries even at the low-quality opaque-only setting.
    if(lamp.mount==='east' && x<from.x-.16 || lamp.mount==='porch' && z>25.72)continue;
    const hit=ground.probe(x,z,lamp.floor+.46,1.1);
    if(!hit||hit.ny<.74||hit.y<-.08)continue;
    dir.set(x-from.x,hit.y+.025-from.y,z-from.z);
    const distance=dir.length();dir.multiplyScalar(1/distance);
    const beam=T.MathUtils.smoothstep(dir.dot(axis),.55,.86);
    const edge=T.MathUtils.smoothstep(Math.min(1-Math.abs((x-cx)/rx),1-Math.abs((z-cz)/rz)),0,.18);
    ray.set(from,dir);ray.near=.23;ray.far=distance-.065;
    const blocked=beam*edge>0 && ground.firstHit(ray);
    const light=blocked?0:Math.min(.67,lamp.power*.20*(-dir.y)*beam*edge/(distance*distance+.52));
    const k=out.pos.length/3,n=iz*(sx+1)+ix;
    at[n]=k;out.pos.push(x,hit.y+.012,z);
    out.rgb.push(light*.92,light*.53,light*.235);
    out.wood.push(lamp.mount==='pile'&&z>=39.8?1:0);
    if(ix&&iz){tri(at[n-sx-2],at[n-1],k);tri(at[n-sx-2],k,at[n-sx-1]);}
   }
   yield;
  }
}

// Fingerprint the world-space surfaces which can receive or block the spill,
// including winding and single/double-sidedness. Millimetre precision is
// tighter than the projection offset. Unrelated buildings need no rebake.
export function poolSignature(ground){
  let count=0,sum=0,xor=0;
  const v=Array.from({length:3},()=>new T.Vector3()),ray=new T.Raycaster(),dir=new T.Vector3();
  for(const lamp of stations){
    const [cx,,cz]=lamp.aim,[rx,rz]=lamp.span;
    const x0=Math.min(cx-rx,lamp.p[0])-.02,x1=Math.max(cx+rx,lamp.p[0])+.02;
    const z0=Math.min(cz-rz,lamp.p[2])-.02,z1=Math.max(cz+rz,lamp.p[2])+.02;
    dir.set(x1-x0,0,z1-z0);ray.far=dir.length();ray.set(V(x0,0,z0),dir.normalize());
    const meshes=new Set(ground.grid?ground.grid.candidates(ray):ground.meshes);
    for(const mesh of ground.extraMeshes)meshes.add(mesh);
    for(const mesh of meshes){
      const {position}=mesh.geometry.attributes,idx=mesh.geometry.index;
      for(let i=0;i<(idx?.count??position.count);i+=3){
        for(let j=0;j<3;j++)v[j].fromBufferAttribute(position,idx?idx.getX(i+j):i+j).applyMatrix4(mesh.matrixWorld);
        const [a,b,c]=v;
        if(Math.max(a.x,b.x,c.x)<x0||Math.min(a.x,b.x,c.x)>x1||
           Math.max(a.z,b.z,c.z)<z0||Math.min(a.z,b.z,c.z)>z1||
           Math.max(a.y,b.y,c.y)<lamp.floor-.70||Math.min(a.y,b.y,c.y)>lamp.p[1]+.02)continue;
        let h=2166136261^(mesh.material.side??0);
        for(const q of v){
          h=Math.imul(h^Math.round(q.x*1000),16777619);
          h=Math.imul(h^Math.round(q.y*1000),16777619);
          h=Math.imul(h^Math.round(q.z*1000),16777619);
        }
        sum=(sum+h)>>>0;xor^=h;count++;
      }
    }
  }
  // Include the fixture arrangement as well as the sampling algorithm version.
  let layout=1;
  for(const ch of JSON.stringify(stations))layout=Math.imul(layout^ch.charCodeAt(0),16777619);
  return [layout>>>0,count,sum,xor>>>0].map(i=>i.toString(16)).join('-');
}

export async function bakeNightGeometry(ground,cooperative=false){
  const pools={pos:[],rgb:[],wood:[],idx:[]};let slice=performance.now();
  for(const lamp of stations)for(const row of bakeRows(lamp,ground,pools)){
    if(cooperative&&performance.now()-slice>7){
      await new Promise(resolve=>requestAnimationFrame(resolve));slice=performance.now();
    }
  }
  const g=new T.BufferGeometry();
  g.setAttribute('position',new T.Float32BufferAttribute(pools.pos,3));
  g.setAttribute('color',new T.Float32BufferAttribute(pools.rgb,3));
  g.setAttribute('board',new T.Float32BufferAttribute(pools.wood,1));
  g.setIndex(pools.idx);return g;
}

async function loadNightGeometry(ground){
  try{
    const loader=new GLTFLoader().setMeshoptDecoder(MeshoptDecoder);
    const gltf=await loader.loadAsync('assets/shore/harbour_spill.glb');
    const mesh=gltf.scene.getObjectByProperty('isMesh',true);
    if(mesh?.userData.poolSignature===poolSignature(ground) && mesh.geometry.hasAttribute('_board')){
      mesh.geometry.setAttribute('board',mesh.geometry.getAttribute('_board'));
      mesh.material.dispose();return mesh.geometry;
    }
    mesh?.geometry.dispose();mesh?.material.dispose();
  }catch(e){console.warn('[夜路] 将按当前地形生成灯斑',e);}
  return bakeNightGeometry(ground,true);
}

export function harbourWorkLight(scene){
  const spot=new T.SpotLight(0xffcc8c,0,7.8,Math.PI*.26,.84,2);
  scene.add(spot,spot.target);
  return spot;
}

export class HarbourNight {
  constructor(scene,ground,spot=harbourWorkLight(scene)){
    this.group=new T.Group(); this.group.name='Harbour work lights';
    this.group.visible=false;scene.add(this.group);
    const metal=[],lenses=[];
    const place=(list,geometry,x,y,z)=>list.push(geometry.translate(x,y,z));
    for(const lamp of stations){
      const [x,y,z]=lamp.p;
      if(lamp.mount==='porch'){
        // The shade and guard are part of the original cabin model.
        place(lenses,new T.SphereGeometry(.092,10,6).scale(1,.82,.59),x,y,z);
      }else{
        place(metal,new T.CylinderGeometry(.107,.083,.071,12),x,y-.113,z);
        place(metal,new T.ConeGeometry(.186,.115,12),x,y+.145,z);
        place(lenses,new T.LatheGeometry([new T.Vector2(.06,-.095),new T.Vector2(.095,-.046),
          new T.Vector2(.10,.056),new T.Vector2(.073,.099)],12),x,y,z);
        for(const s of [-1,1])place(metal,new T.BoxGeometry(.015,.199,.016),x+s*.099,y,z);
        if(lamp.mount==='east'){
          place(metal,new T.BoxGeometry(.40,.075,.075),x-.16,y+.206,z);
          place(metal,new T.BoxGeometry(.047,.24,.13),x-.326,y+.14,z);
        }else place(metal,new T.CylinderGeometry(.078,.095,.145,12),x,y-.18,z);
      }
    }
    const add=(geos,mat,name)=>{
      const g=mergeGeometries(geos);geos.forEach(p=>p.dispose());
      const mesh=new T.Mesh(g,mat);mesh.name=name;this.group.add(mesh);
    };
    add(metal,new T.MeshStandardMaterial({color:0x52605a,roughness:.80,metalness:.35}),'Harbour fixture iron');
    this.glass=new T.MeshStandardMaterial({color:0xb39a71,roughness:.38,emissive:0xffcf83,emissiveIntensity:0});
    add(lenses,this.glass,'Harbour fixture lenses');
    this.spill=new T.MeshBasicMaterial({vertexColors:true,transparent:true,depthWrite:false,blending:T.AdditiveBlending,
      polygonOffset:true,polygonOffsetFactor:-1,polygonOffsetUnits:-1});
    // Modulate the fixed irradiance with the in-game plank and gravel scans.
    // In an additive pass a uniform patch otherwise paints over the deck grain.
    const findMap=name=>ground.meshes.find(m=>m.material?.name===name&&m.material.map)?.material.map;
    const wood=findMap('wood_plank_oak'),gravel=findMap('dirt_gravel_road');
    if(wood&&gravel){
      this.spill.onBeforeCompile=shader=>{
        shader.uniforms.uBoards={value:wood};
        shader.uniforms.uGrit={value:gravel};
        shader.vertexShader='attribute float board; varying vec3 vPool;\n'+shader.vertexShader.replace(
          '#include <begin_vertex>','#include <begin_vertex>\nvPool=vec3(position.xz,board);');
        shader.fragmentShader='uniform sampler2D uBoards,uGrit; varying vec3 vPool;\n'+shader.fragmentShader.replace(
          '#include <color_fragment>',`
          #include <color_fragment>
          vec3 grain=vPool.z>.5 ? texture2D(uBoards,vPool.xy*vec2(.36,.51)).rgb :
                                   texture2D(uGrit,vPool.xy*.49).rgb;
          float albedo=dot(grain,vec3(.25,.62,.13));
          float edge=abs(fract((vPool.y-40.)*2.475+.5)-.5)*.404;
          float seam=mix(1.,mix(.36,1.,smoothstep(.003,.016,edge)),vPool.z);
          diffuseColor.rgb*=seam*(.17+1.26*sqrt(clamp(albedo,0.,.77)));`);
      };
    }
    const pool=new T.Mesh(new T.BufferGeometry(),this.spill);pool.name='Occluded lamp pools';this.group.add(pool);this.pool=pool;
    this.poolReady=false;
    this.ready=loadNightGeometry(ground).then(g=>{pool.geometry.dispose();pool.geometry=g;this.poolReady=true;});
    // One shared downward spot illuminates passing people and vehicles. Static
    // occlusion is already baked into the pools on all quality tiers.
    this.spot=spot;
    this.level=0;
  }
  update(dt,mood,player,indoors){
    this.level=mood?T.MathUtils.damp(this.level,dim[mood]??0,2.1,dt):0;
    this.group.visible=!!mood;
    this.pool.visible=this.poolReady&&this.level>.003&&!!mood;
    this.glass.emissiveIntensity=2.7*this.level;
    if(!this.pool.visible){this.spot.intensity=0;return;}
    this.spill.opacity=this.level;
    let nearest=null,best=Infinity;
    for(const s of stations){
      const d=Math.hypot(player.x-s.p[0],player.z-s.p[2]);
      if(d<best){nearest=s;best=d;}
    }
    this.spot.position.fromArray(nearest.p);this.spot.target.position.fromArray(nearest.aim);
    this.spot.intensity=indoors?0:nearest.power*.56*this.level*(1-T.MathUtils.smoothstep(best,3.8,7.5));
  }
}
