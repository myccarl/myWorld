import {finishHands} from './story_hands.js';
// Small batches of posed Rocketbox extras. Bake skinning once, then supply
// each pair of shoulders and each head with its own reaction every frame.
import * as T from 'three';
import {V,ease,group,add} from './story_objects.js';
import {PI,seedRandom,batch} from './lock_stage.js';
import {chair,cap} from './hearing_set.js';

function sample(o){
  const a=o.geometry.attributes,geo=new T.BufferGeometry(),v=V();
  const pos=new T.BufferAttribute(new Float32Array(a.position.count*3),3);
  for(let i=0;i<pos.count;i++){
    o.getVertexPosition(i,v).applyMatrix4(o.matrixWorld);
    pos.setXYZ(i,v.x,v.y,v.z);
  }
  geo.setAttribute('position',pos);geo.setIndex(o.geometry.index.clone());
  if(a.uv){
    const uv=new T.BufferAttribute(new Float32Array(pos.count*2),2);
    for(let i=0;i<pos.count;i++)uv.setXY(i,a.uv.getX(i),a.uv.getY(i));
    geo.setAttribute('uv',uv);
  }
  geo.computeVertexNormals();return geo;
}

function poseExtras(s,id,kind,seated){
  const sit=kind==='fold'?'folded_arms':'sit';
  const actor=s.pose(id,V(),0,seated?sit:'idle_weight_shift',.72,1,kind==='wall'?.073:kind==='rest'?-.075:0);
  const {root,ik}=actor;
  if(seated){
    root.position.y+=.554-ik.bones.pelvis.getWorldPosition(V()).y;
  }
  for(const side of [-1,1]){
    const arm=side>0?'r':'l';
    let p;
    if(kind==='fold')continue;
    if(seated){s.lap(actor,arm);continue;}
    else if(kind==='cross')p=V(-side*.154,1.174+side*.06,-.256);
    else if(kind==='pockets')p=V(side*.169,.995,-.137);
    else if(kind==='rest')p=V(.168*side,1.046,-.433);
    else if(kind==='hat')p=V(.139*side,1.025,-.258);
    else p=V(side*.211,1.055+.124*side,-.148);
    s.reach(actor,arm,p);
  }
  if(kind==='hat'){
    const h=cap(s);root.add(h);h.position.set(0,1.032,-.314);h.rotation.x=-1.18;
  }
  root.updateWorldMatrix(true,true);
  return actor;
}

function animated(mat,neck,turn){
  mat.onBeforeCompile=shader=>{
    shader.vertexShader='attribute vec4 response;\n'+shader.vertexShader.replace('#include <begin_vertex>',`#include <begin_vertex>
      float neck=${neck.toFixed(3)};
      float shoulder=smoothstep(neck-.65,neck-.04,position.y);
      float chin=smoothstep(neck-.092,neck+.033,position.y);
      float yaw=response.x*(chin+.22*shoulder);
      float tip=response.y*chin;
      vec3 p=position-vec3(0.,neck,0.);
      p.yz=mat2(cos(tip),sin(tip),-sin(tip),cos(tip))*p.yz;
      p.xz=mat2(cos(yaw),-sin(yaw),sin(yaw),cos(yaw))*p.xz;
      transformed=p+vec3(shoulder*response.z,neck+response.w*shoulder,0.);
    `);
  };
  mat.customProgramCacheKey=()=>'workers-'+turn+'-'+neck.toFixed(3);
}

function troupe(s,people,spec,k,root){
  const [id,kind,seated]=spec;
  const actor=poseExtras(s,id,kind,seated);
  finishHands(actor.ch);
  const neck=actor.ik.bones.head.getWorldPosition(V()).y-.064;
  const turns=new T.InstancedBufferAttribute(new Float32Array(4*people.length),4);
  turns.setUsage(T.DynamicDrawUsage);
  const pieces=[];
  actor.root.traverseVisible(o=>{
    if(!o.isMesh||/dressing|opacity/.test(o.material.name))return;
    const geo=sample(o),head=/ head$/.test(o.material.name),hat=/headwear/.test(o.material.name);
    geo.setAttribute('response',turns);
    const mat=new T.MeshStandardMaterial({map:o.material.map,color:hat?0x544b43:o.material.color,roughness:.496,side:T.DoubleSide});
    animated(mat,neck,k);
    const mesh=add(root,new T.InstancedMesh(geo,mat,people.length));
    mesh.receiveShadow=true;mesh.frustumCulled=false;
    pieces.push(mesh);
    for(const [j,p] of people.entries()){
      const color=new T.Color();
      if(head)color.setScalar(.74+.36*p.random);
      else if(hat)color.set(p.hat).multiplyScalar(1.49);
      else color.set(p.coat).multiplyScalar(1.46);
      mesh.setColorAt(j,color);
    }
  });
  const prop=actor.root.children.find(o=>o!==actor.ch.object);
  if(prop){prop.visible=false;prop.removeFromParent();s.scene.add(prop);}
  actor.ik.reset();actor.root.visible=false;
  const dummy=new T.Object3D();
  return (t,door,read,still,leaving)=>{
    for(const [j,p] of people.entries()){
      const {x,z,height,wide,phase,random,row}=p;
      const move=1-still,glance=Math.sin(phase*11+t*.68)*.212*move;
      const home=Math.atan2(-x*.89,1.72-z),respond=ease(door,random*.37,.73+random*.31);
      const called=read*(random>.35?1:-1);
      const turn=respond*(Math.atan2(5.54-x,-z)-home*.73);
      const walk=leaving&&row>=3?ease(leaving,p.delay,p.delay+1.67):0;
      dummy.rotation.y=PI+home+p.turn+turn*.31;
      dummy.position.set(x+walk*(5.36-x),walk>=.97?-15:p.y,z+walk*(-.19-z));
      dummy.scale.set(wide,height,1);
      dummy.updateMatrix();
      for(const mesh of pieces)mesh.setMatrixAt(j,dummy.matrix);
      turns.setXYZW(j,glance+turn*.63+called*.54-p.turn*.51,.07*Math.sin(phase+t*.72)*move-.13*called,
        .032*Math.sin(phase+t*.86)*move+.031*called,(.007+.005*move)*Math.sin(phase*7+2*t));
    }
    for(const mesh of pieces)mesh.instanceMatrix.needsUpdate=true;
    turns.needsUpdate=true;
  };
}

export function audience(s){
  const rand=seedRandom(707),low=s.low,stalls=group(s.scene),benches=group(s.scene);
  const specs=[['brown','fold',true],['fisherman','knees',true],['dan','knees',true],
    ['lawson','cross'],['carver','pockets'],['granny','wall'],['fisherman','hat'],
    ['postman','pockets'],['peake','cross'],['dan','rest'],['brown','wall'],['slater','hat']];
  const palette=[0xc4b7b0,0xa3b9c9,0x848681,0xc3a294,0xe5cdb7,0x929ea4,0xe4e4d1,0x958981,0xd6c3a3,0x8e9b9b];
  const sets=specs.map(()=>[]),columns=low?7:9,rows=low?4:6;
  for(let row=0;row<rows;row++)for(let col=0;col<columns;col++){
    const x=(col-(columns-1)/2)*.961+(row%2?.238:-.091)+(rand()-.5)*.165;
    const z=-1.65-row*.813+(rand()-.5)*.195,phase=rand()*6.28;
    const height=.936+rand()*.124,wide=.87+rand()*.26;
    const k=row===0?(col+1)%3:row===1&&col%3===0?9:3+(col*5+row*7)%9;
    const turn=(rand()-.5)*.446,y=row===0?(1-height)*.451:0;
    const color=()=>palette[Math.floor(rand()*palette.length)];
    sets[k].push({x,y,z,height,wide,phase,row,turn,random:rand(),coat:color(),hat:color(),delay:(columns-col)*.25+rand()*2.14});
    if(!row)chair(s,benches,x,z,PI+Math.atan2(-x*.89,1.72-z)+turn);
  }
  batch(benches);
  const sections=sets.map((set,i)=>set.length&&troupe(s,set,specs[i],i,stalls)).filter(Boolean);
  s.crowdSize=columns*rows;
  return (t,door,reading,still,leaving,inside)=>{
    stalls.visible=benches.visible=inside;
    if(inside)for(const animate of sections)animate(t,door,reading,still,leaving);
  };
}
