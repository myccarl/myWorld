import * as T from 'three';
import {GLTFLoader} from 'three/addons/loaders/GLTFLoader.js';
import {batch,PI,seedRandom} from './lock_stage.js';
import {V,add,group,ring,cord,label,ease} from './story_objects.js';
import {tide} from './canal_weather.js';

export function dock(s){
  const root=group(s.scene),m=s.mat.bind(s),post=s.post.bind(s),box=s.block.bind(s);
  const iron=m('iron',0x9d9791,.25),board=m('wood',0xbbad93,.29,3,1),black=m('',0x25292a,.36);
  const brick=m('brick',0xb7bac1,.45,5,2),stone=m('brick',0x918780,.32,2,1);
  const lamp=new T.MeshStandardMaterial({emissive:0xffac53,emissiveIntensity:1.14});
  // Gate leaves meet upstream in a shallow V. Each has two horizontal
  // rails, straps and a heel post, with paddle gear above the balance beam.
  for(const d of [-1,1]){
    const gate=group(root,-7.32,0,-3);gate.rotation.y=d*-.18;
    post(gate,black,.235,4.1,0,.64,d*5.95);
    for(let j=0;j<23;j++)box(gate,board,.23,3.46,.252,0,.29,d*(.14+j*.26));
    for(const y of [.26,1.63,2.16]){
      box(gate,black,.46,.22,6.24,.04,y,d*3);
      for(let j=0;j<12;j++)post(gate,iron,.045,.05,.28,y,d*(j+.5)*.5).rotation.z=PI/2;
    }
    box(gate,iron,.09,.17,6,.16,1,d*3).rotation.x=d*.225;
    box(gate,board,.27,.28,7.2,0,2.31,d*3.93);
    for(const j of [1,3,5])post(gate,iron,.035,1,0,2.84,j*d);
    post(gate,iron,.035,4.2,0,3.3,3*d).rotation.x=PI/2;
    box(gate,black,.46,.74,.48,0,2.74,d*4.25);
    ring(gate,0x4c4840,.295,.033,.31,2.99,d*4.25).rotation.set(0,PI/2,0);
    post(gate,lamp,.082,.29,0,3.06,d*5.91);
    post(gate,black,.148,.1,0,3.24,d*5.91);
  }
  box(root,brick,61,2.8,5,0,.18,-11.52);
  for(let j=0;j<31;j++)box(root,stone,1.98,.2,.57,j*2-30,1.62,-9.16);
  for(let j=0;j<12;j++){
    const x=j*4.5-26,y=3+(j*7%5)*.39;
    box(root,brick,4.45,y,4,x,1.5+y/2,-14);
    for(const d of [-1,1])box(root,black,4.66,.17,2.64,x,2+y,-14+d*1.05).rotation.x=.42*d;
    for(let k=-1;k<=1;k++){
      box(root,black,1.02,1.5,.13,x+1.32*k,2.96,-11.94);
      if(j%4===1)box(root,lamp,.29,.5,.08,x+1.32*k,3.36,-11.82);
    }
    post(root,black,.24,5+j%6,x-1.2,5,-15.3);
  }
  const tower=group(root,-5,1.45,-10.65);
  box(tower,brick,3.31,6,3,0,3,0);box(tower,black,4.3,.22,3.57,0,5.1,0);
  box(tower,black,4.38,.33,3.82,0,7.12,0);
  for(const d of [-1,1]){
    box(tower,black,4.6,.21,2.43,0,7.7,d*.97).rotation.x=.49*d;
    for(let j=0;j<7;j++){
      box(tower,board,.065,2.05,.11,j*.62-1.86,6.12,1.7*d);
      if(j<6)box(tower,j===4?lamp:black,.58,1.61,.05,j*.62-1.55,6.14,1.61*d);
    }
  }
  for(let i=-2;i<=2;i++){
    const x=9*i+1;
    post(root,black,.082,8,x,4.7,-9.8);box(root,black,.15,.12,1.5,x,8.2,-9.8);
    for(const j of [-.54,.54])cord(root,0x292d2e,.018,[[x,8.28,-9.8+j],[x+4.5,7.57,-9.8+j],[x+9,8.28,-9.8+j]]);
  }
  // A second wharf keeps the reverse angles inside the canal.
  box(root,stone,47,2.4,6,0,-.57,9.42);
  box(root,brick,23,3,29,0,-1.98,20.71);
  const rightBankLamp=new T.MeshStandardMaterial({emissive:0xf5ad64,emissiveIntensity:.38});
  for(let k=-3;k<=3;k++){
    const x=k*5.7,h=4+Math.cos(k*3);
    box(root,brick,5.6,h,4.9,x,h/2,11.4);
    for(const d of [-1,1])box(root,black,5.95,.23,2.95,x,h+.71,11.4+d*1.26).rotation.x=.49*d;
    for(let j=-2;j<=2;j++){
      box(root,black,.74,1.36,.14,x+j,2.29,8.92);
      if(!(j+k))box(root,rightBankLamp,.48,.6,.11,x+j,2.46,8.84);
    }
  }
  const path=s.path=group(s.scene),wall=s.wall=group(s.scene);
  for(let j=-12;j<=12;j++){
    const x=2*j;
    box(path,stone,1.994,1.16,3.5,x,-.286,4.76);
    box(path,board,1.99,.17,.24,x,.24,3.11);
    box(wall,brick,1.997,4,2,x,1.5,7.13);
    box(wall,board,1.996,.16,1.16,x,3.58,6.65);
    if(j%2===0){
      post(path,board,.159,1.67,x-1,.09,2.91);
      for(const y of [-.16,.048,.75,.88])post(path,iron,.17,.058,x-1,y,2.91);
    }
  }
  box(path,stone,3,.94,6,7,-.18,.04);
  for(const d of [-1,1])post(path,iron,.072,1.18,7+d*1.29,.9,.2);
  // The bridge is a separate location at the same lock.
  const bridge=s.bridge=group(s.scene);
  for(const d of [-1,1]){
    for(let i=0;i<25;i++)box(bridge,board,.28,.13,2.67,d*(i*.294+.532),.26,4.15);
    for(let j=0;j<=4;j++){
      const x=d*(.55+1.54*j);
      post(bridge,iron,.046,2.75,x,.01,3.03);
      box(bridge,black,.21,.075,.2,x,.36,3.03);
    }
    post(bridge,iron,.043,6.32,3.6*d,1.35,3.03).rotation.z=PI/2;
  }
  for(let j=0;j<4;j++)post(bridge,m('',0xcfba89),.046,.014,-.52-.065*j,1.35,3.03).rotation.z=PI/2;
  // The bywash is a narrow run of moving water beside the towpath.
  // Leave the main navigation channel unobstructed during the rescue.
  const sluice=s.sluice=group(s.scene);
  for(let i=-6;i<7;i++){
    box(sluice,brick,1.996,.78,.42,2*i,-.063,1.377);
    box(sluice,stone,1.99,.105,.544,2*i,.361,1.377);
    if(i%3===0)post(sluice,iron,.074,.524,2*i,.514,1.377);
  }
  batch(sluice);
  batch(wall);batch(bridge);batch(root);batch(path);
}

export async function barge(s){
  const m=s.mat.bind(s),post=s.post.bind(s),box=s.block.bind(s);
  const boat=s.boat=group(s.scene),rig=group(boat),hold=s.hold=group(boat);
  const iron=m('iron',0x85746a,.25),oak=m('oak',0xffdfac,.36,1,.43);
  const tar=m('wood',0x574d46,.24,1,2),wool=m('cloth',0x879085,.33,2,1);
  const parts={Pitch:tar,Oxblood:m('iron',0xf27261,.32),Gunwale:m('wood',0xe6c6a0,.31),
    Lining:tar,Planking:m('wood',0xa6977f,.36),Strap:iron,Ivory:m('',0xe7d5a6)};
  const hull=(await new GLTFLoader().loadAsync('assets/shore/lock_barge.glb')).scene;
  rig.add(hull);
  hull.traverse(o=>{
    if(!o.isMesh)return;
    const src=o.material;o.material=parts[src.name]||tar;src.dispose();
    o.material.side=T.DoubleSide;o.castShadow=o.receiveShadow=true;
  });
  for(const d of [-1,1]){
    const sign=label(rig,'V',.56,.43,'#651d15','#ffdea0',-4.51,.087,1.001*d);
    sign.rotation.set(0,d>0?-.131:PI+.131,-.063);
    for(const x of [-4.76,4.83]){
      post(rig,iron,.119,.51,x,.29,d*.34);
      post(rig,iron,.153,.07,x,.545,d*.34);
      for(let k=0;k<4;k++)ring(rig,0x886a43,.142,.023,x,.19+k*.044,d*.34);
    }
    for(const x of [-3.4,-.5,2.5,4.1]){
      ring(rig,0x272829,.205,.058,x,-.034,1.09*d).rotation.set(0,0,0);
      cord(rig,0x776443,.021,[[x-.18,.19,.84*d],[x,.309,.95*d],[x,.189,1.11*d]]);
    }
    cord(rig,0x846539,.02,[[-4.75,.23,.34*d],[-3.41,.89,.41*d],[-1.05,3.3,0]]);
    box(hold,tar,5.3,.25,.12,1.55,.12,d*.8);
  }
  post(rig,oak,.079,3.68,-1.05,1.84,0);
  for(const y of [.22,2.36,3.25,3.53])post(rig,iron,.092,.089,-1.05,y,0);
  post(rig,tar,.065,1.96,-1.05,3.39,0).rotation.z=PI/2;
  post(hold,oak,.06,2.26,4.17,1.13,0);
  cord(hold,0x80684f,.021,[[-1.05,3.29,0],[1,2.46,0],[4.17,2.19,0],[4.86,.26,-.34]]);
  cord(rig,0xbd965c,.037,[[-4.76,.29,.34],[-5.04,.4,.68],[-5.08,.17,.93],[-5.37,-.34,1.04],[-5.61,-.23,1.09]]);
  for(let i=0;i<7;i++)cord(rig,0xb69a63,.009,[[-5.56,-.23,1.09],[-5.66,-.21+i*.008,1.07+i*.009],[-5.87+i*.032,-.18-i*.021,1.05+i*.017]]);
  batch(rig);batch(hold);

  const crates=s.crates=[];
  for(let i=0;i<8;i++){
    const crate=group(s.scene),y=i%4;
    box(crate,oak,1.96,.39,.535,0,0,0);
    for(const d of [-1,1]){
      box(crate,oak,1.95,.052,.244,0,.205,d*.132);
      for(const x of [-.79,.79]){
        box(crate,iron,.056,.458,.563,x,.01,0);
        post(crate,iron,.026,.018,x,.251,.15*d);
      }
    }
    batch(crate);
    crates.push({root:crate,local:V(.29+2.12*(i>>2),.227+(y>>1)*.48,(y%2?1:-1)*.32)});
  }
  const fabric=new T.PlaneGeometry(1,1,27,15),p=fabric.attributes.position,uv=fabric.attributes.uv;
  s.sail=s.solid(boat,fabric,wool);s.sail.frustumCulled=false;wool.side=T.DoubleSide;
  s.flap=(t,lift)=>{
    for(let j=0;j<p.count;j++){
      const u=uv.getX(j),v=uv.getY(j),billow=lift*u**1.6*(1-v);
      p.setXYZ(j,-.79+4.63*u+.11*Math.sin(t*9+v*7)*billow,
        1.26-.28*Math.abs(v-.5)+.057*Math.cos(u*22+t*4)+billow*(1.19+.26*Math.sin(t*8-u*11)),
        (1-2*v)*.89-billow*.65);
    }
    p.needsUpdate=true;fabric.computeVertexNormals();
  };
  const random=seedRandom(18);
  for(const crate of crates){
    crate.phase=random()*5;crate.drift=random()*.64+.58;
  }
}

// A fixed-size swept tube. Move its centreline instead of replacing a
// TubeGeometry every time a hand closes or a loop lands.
export function lineTube(s,radius){
  const curve=new T.CatmullRomCurve3([V(),V(1),V(2),V(3)]),n=38,around=7;
  const geo=new T.TubeGeometry(curve,n,radius,around,false),p=geo.attributes.position;
  const hemp=s.mat('',0xddac6d,.67);
  hemp.onBeforeCompile=shader=>{
    shader.vertexShader='varying vec2 twist;\n'+shader.vertexShader.replace('#include <begin_vertex>',
      '#include <begin_vertex>\ntwist=uv;');
    shader.fragmentShader='varying vec2 twist;\n'+shader.fragmentShader.replace('#include <color_fragment>',`
      #include <color_fragment>
      float strand=6.283185*(3.*twist.y+62.*twist.x);
      float fibre=sin(strand*4.+sin(strand));
      diffuseColor.rgb*=.81+.175*sin(strand)+.054*fibre;
    `);
  };
  const tube=s.solid(s.scene,geo,hemp);tube.frustumCulled=false;
  const last=V(),axis=V(),side=V(),normal=V(),v=V(),next=V();
  return (points)=>{
    tube.visible=!!points;if(!points)return;
    curve.points=points;side.set(0,1,0);
    for(let j=0;j<=n;j++){
      curve.getPoint(j/n,v);
      curve.getPoint(Math.min(1,(j+1)/n),next);
      axis.subVectors(next,last).normalize();
      if(!j)axis.subVectors(next,v).normalize();
      normal.crossVectors(side,axis).normalize();side.crossVectors(axis,normal).normalize();
      for(let k=0;k<=around;k++){
        const a=k*PI*2/around;
        next.copy(v).addScaledVector(side,radius*Math.cos(a)).addScaledVector(normal,radius*Math.sin(a));
        p.setXYZ(j*(around+1)+k,next.x,next.y,next.z);
      }
      last.copy(v);
    }
    p.needsUpdate=true;geo.computeVertexNormals();
  };
}

export function cargo(s,t,seconds){
  for(const [i,{root,local,phase,drift}] of s.crates.entries()){
    root.visible=s.hold.visible;
    if(!root.visible)continue;
    const release=seconds-1.29-(7-i)*.24,u=ease(release,0,.72);
    root.position.copy(s.boat.localToWorld(local.clone()));
    root.rotation.copy(s.boat.rotation);
    if(!u)continue;
    root.position.x+=drift*release*.49*u;root.position.z+=((i%2)*2-1)*drift*release*u;
    const h=tide(root.position.x,root.position.z,t)+.12+.073*Math.sin(t*4+phase)-.98*ease(release,1.7,2.97);
    root.position.y+=(h-root.position.y)*u;root.rotation.y+=release*drift*.6*u;
    root.rotation.x+=u*.21*Math.sin(t*4+phase);
  }
}
