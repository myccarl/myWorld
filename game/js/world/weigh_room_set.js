import {joinery} from './street_surfaces.js';
import {sceneFinishes,patina} from './scene_finishes.js';
import * as T from 'three';
import {GLTFLoader} from 'three/addons/loaders/GLTFLoader.js';
import {MeshoptDecoder} from 'three/addons/libs/meshopt_decoder.module.js';
import {poseWitnesses} from './weigh_room_witnesses.js';
import {finishRoomSurface,finishRoomGlass,finishQueueMaterial,prepareCounterfoil} from './weigh_room_materials.js';
import {mergeGeometries} from 'three/addons/utils/BufferGeometryUtils.js';

// Printed scale, ruled wage book and brown pay packet share one small sheet.
function printSheet(){
  const c=document.createElement('canvas');c.width=512;c.height=256;
  const g=c.getContext('2d');
  g.fillStyle='#cabe9a';g.fillRect(0,0,512,256);
  const cx=128,cy=129,r=118;
  const face=g.createRadialGradient(107,85,15,cx,cy,r);
  face.addColorStop(0,'#e1dbc0');face.addColorStop(.84,'#cabf9d');face.addColorStop(1,'#91866d');
  g.fillStyle=face;g.fillRect(0,0,256,256);
  for(let i=-24;i<=24;i++){
    const a=i*Math.PI/32,long=i%4===0,dx=Math.sin(a),dy=-Math.cos(a);
    g.strokeStyle=i===0?'#82402d':'#34342d';g.lineWidth=long?2.9:1.1;
    g.beginPath();g.moveTo(cx+dx*(r-3),cy+dy*(r-3));g.lineTo(cx+dx*(r-(long?21:11)),cy+dy*(r-(long?21:11)));g.stroke();
    if(long){g.fillStyle='#35362e';g.font='bold 16px Georgia';g.textAlign='center';g.fillText(String(i<0?24+i/2:i/2),cx+dx*(r-36),cy+dy*(r-36)+5);}
  }
  g.fillStyle='#444237';g.textAlign='center';g.font='bold 15px Georgia';g.fillText('GREYLOCK',128,169);
  g.font='11px Georgia';g.fillText('HUNDREDWEIGHTS',128,187);
  g.fillStyle='#d6c7a0';g.fillRect(256,0,256,128);
  g.textAlign='left';g.font='bold 11px Georgia';g.fillStyle='#4d443b';g.fillText('WAGES',271,17);g.fillText('APRIL 1924',393,17);
  g.lineWidth=1;
  for(let x of [271,328,363,390,445,489]){g.strokeStyle='#ab8372';g.beginPath();g.moveTo(x,22);g.lineTo(x,118);g.stroke();}
  for(let i=0;i<9;i++){
    let y=23+11*i;g.strokeStyle='#b2ac96';g.beginPath();g.moveTo(265,y);g.lineTo(502,y);g.stroke();
    if(i<8){g.fillStyle='#4e514a';g.font='italic 8px Georgia';g.fillText(String(481+i*3),277,y+9);g.fillText(i%3?'7 / 6':'HELD',399,y+9);}
  }
  g.fillStyle='#b99462';g.fillRect(256,128,256,128);g.strokeStyle='#816b4d';g.lineWidth=2;
  g.beginPath();g.moveTo(259,133);g.lineTo(384,197);g.lineTo(509,133);g.stroke();
  g.fillStyle='#74533d';g.font='bold 14px Georgia';g.fillText('PAY OFFICE',276,219);g.font='12px Georgia';g.fillText('No. 27',421,234);
  g.fillStyle='#7a4135';g.beginPath();g.arc(384,195,9,0,Math.PI*2);g.fill();
  const tex=new T.CanvasTexture(c);tex.colorSpace=T.SRGBColorSpace;return tex;
}

function dirtyGlass(){
  const w=64,h=96,data=new Uint8Array(w*h*4);
  let seed=107;
  for(let y=0;y<h;y++)for(let x=0;x<w;x++){
    seed=(Math.imul(seed,1664525)+1013904223)>>>0;
    const rim=Math.min(x,w-1-x,y,h-1-y);
    const streak=Math.sin(x*.71+.12*Math.sin(y*.07))*.035+Math.cos(x*.29)*.035;
    const level=.69+.16*y/h+.07*Math.min(1,rim/5)+streak+.045*seed/4294967296;
    const i=(y*w+x)*4;
    data[i]=data[i+1]=data[i+2]=Math.round(255*level);data[i+3]=255;
  }
  const t=new T.DataTexture(data,w,h);
  t.colorSpace=T.SRGBColorSpace;t.magFilter=T.LinearFilter;t.minFilter=T.LinearMipmapLinearFilter;
  t.generateMipmaps=true;t.needsUpdate=true;return t;
}

// All rows share the same uploaded vertex and index buffers and the same
// pose uniforms. Bound each contiguous range separately so the main camera
// and the lamp's shadow camera can each omit rows outside their own view.
function splitQueueRanges(mesh){
  const ranges=mesh.userData.weighRanges;
  if(!ranges?.length)return;
  // The largest combined head turn, downward glance and shoulder recoil
  // can move a point by 0.42 m on this cast. Keep both camera bounds outside it.
  const original=mesh.geometry,margin=.45/mesh.scale.x;
  for(let i=0;i<ranges.length;i++){
    const [first,count,x0,y0,z0,x1,y1,z1]=ranges[i];
    const g=i===0?original:new T.BufferGeometry();
    if(i>0){
      g.setIndex(original.index);
      for(const [name,attr] of Object.entries(original.attributes))g.setAttribute(name,attr);
    }
    g.setDrawRange(first,count);
    g.boundingBox=new T.Box3(new T.Vector3(x0,y0,z0),new T.Vector3(x1,y1,z1)).expandByScalar(margin);
    g.boundingSphere=g.boundingBox.getBoundingSphere(new T.Sphere());
    if(i===0)continue;
    const row=new T.Mesh(g,mesh.material);
    row.name='Wage queue row '+(i+1);
    row.position.copy(mesh.position);row.quaternion.copy(mesh.quaternion);row.scale.copy(mesh.scale);
    row.castShadow=mesh.castShadow;row.receiveShadow=mesh.receiveShadow;
    row.customDepthMaterial=mesh.customDepthMaterial;mesh.parent.add(row);
  }
}

export function makeWeighRoomSet(world){
  const root=new T.Group();root.name='Greylock weigh house';
  const sources=sceneFinishes(world);
  const palette=(map,metalness=0,roughness=.86)=>new T.MeshStandardMaterial({map:map||null,vertexColors:true,metalness,roughness});
  const solid=palette(),iron=palette(null,.43,.57),wood=palette(sources.wood?.map),brick=palette(sources.brick?.map);
  const glass=new T.MeshBasicMaterial({vertexColors:true,map:dirtyGlass()});
  finishRoomSurface(wood,'wood',sources.wood);finishRoomSurface(brick,'brick',sources.brick);
  patina(iron,sources.iron);
  finishRoomGlass(glass);
  const paperStock=prepareCounterfoil();
  const ink=palette(printSheet(),0,.92),parts=new Map();
  const transform=new T.Object3D(),tint=new T.Color();
  function put(geo,x,y,z,color,material=solid,rx=0,ry=0,rz=0){
    transform.position.set(x,y,z);transform.rotation.set(rx,ry,rz);transform.updateMatrix();
    geo.applyMatrix4(transform.matrix);tint.set(color);
    const rgb=new Float32Array(geo.attributes.position.count*3);
    for(let i=0;i<rgb.length;i+=3)tint.toArray(rgb,i);
    geo.setAttribute('color',new T.BufferAttribute(rgb,3));
    if(!parts.has(material))parts.set(material,[]);
    parts.get(material).push(geo);
  }
  function box(x,y,z,w,h,d,color,material=solid,rx=0,ry=0,rz=0){
    const geo=new T.BoxGeometry(w,h,d);
    if(material===wood||material===brick||material===iron){
      // Use the same metre scale across adjoining walls and floor boards.
      const {uv,normal,position}=geo.attributes;
      for(let i=0;i<uv.count;i++){
        const a=Math.abs(normal.getX(i))>.5?position.getZ(i)+z:position.getX(i)+x;
        const b=Math.abs(normal.getY(i))>.5?position.getZ(i)+z:position.getY(i)+y;
        uv.setXY(i,a*.46,b*.46);
      }
    }
    put(geo,x,y,z,color,material,rx,ry,rz);
  }
  function ellipsoid(x,y,z,w,h,d,color,material=solid,rx=0,ry=0,rz=0){
    put(new T.SphereGeometry(1,12,8).scale(w,h,d),x,y,z,color,material,rx,ry,rz);
  }
  function rod(a,b,r,color,material=iron){
    const p=new T.Vector3(...a),dir=new T.Vector3(...b).sub(p);
    const g=new T.CylinderGeometry(r,r,dir.length(),8);
    const q=new T.Quaternion().setFromUnitVectors(T.Object3D.DEFAULT_UP,dir.clone().normalize());
    g.applyQuaternion(q);p.addScaledVector(dir,.5);put(g,p.x,p.y,p.z,color,material);
  }
  function print(geo,x,y,z,u0,v0,u1,v1,rx=0,ry=0){
    const uv=geo.attributes.uv;
    for(let i=0;i<uv.count;i++)uv.setXY(i,T.MathUtils.lerp(u0,u1,uv.getX(i)),T.MathUtils.lerp(v0,v1,uv.getY(i)));
    put(geo,x,y,z,'#ffffff',ink,rx,ry);
  }

  // Dark brick and coal-worn boards. The right-hand opening has actual
  // depth, so the door reads in a moving shot as well as from the front.
  box(0,-.085,0,9.9,.17,10,'#847563',wood);
  for(let i=-9;i<=9;i++)for(let j=-1;j<=1;j++){
    const z=j*3.05+((i+12)%3)*.78-.65;
    box(i*.49,.001,z,.475,.002,.009,'#241e19');
  }
  box(-.94,1.75,-3.76,8.02,3.5,.22,'#86766b',brick);
  box(4.61,1.75,-3.76,.68,3.5,.22,'#86766b',brick);
  box(3.67,2.85,-3.76,1.20,1.30,.22,'#827469',brick);
  // The countershot from the pay desk sees the entrance wall. Only its
  // interior face is needed; wide cameras behind it can still see into the set.
  function entranceFace(x,y,z,width,height,color,material){
    const plane=new T.PlaneGeometry(width,height),uv=plane.attributes.uv;
    if(material.map)for(let i=0;i<uv.count;i++)uv.setXY(i,uv.getX(i)*width*.55,uv.getY(i)*height*.55);
    put(plane,x,y,z,color,material,0,Math.PI);
  }
  entranceFace(0,1.75,4.85,9.86,3.5,'#76695e',brick);
  entranceFace(0,.28,4.84,9.82,.56,'#4c443a',wood);
  entranceFace(-2.55,1.09,4.83,1.22,2.18,'#4e4337',wood);
  entranceFace(-2.55,2.21,4.82,1.36,.09,'#382f28',wood);
  for(const s of [-1,1]){
    box(s*4.88,1.75,.56,.18,3.5,8.66,'#75695f',brick);
    box(s*4.76,.21,.55,.08,.4,8.68,'#484640',wood);
  }
  box(0,3.56,0,9.9,.12,10,'#584e40',wood);
  for(const z of [-3.27,-.8,1.66,4.1])box(0,3.38,z,9.7,.26,.19,'#564a3a',wood);
  box(-.94,.19,-3.61,8.02,.36,.08,'#504b41',wood);
  box(3.67,1.12,-4.84,1.9,2.25,.12,'#292a26');
  box(4.28,1.10,-4.18,.12,2.2,1.34,'#484740',brick);
  for(const x of [3.04,4.29])box(x,1.12,-3.56,.11,2.24,.21,'#50463a',wood);
  box(3.66,2.21,-3.56,1.38,.13,.22,'#514638',wood);
  box(4.02,1.05,-3.97,.99,2.09,.075,'#645d4b',wood,0,.83);
  ellipsoid(3.71,1.05,-3.58,.045,.045,.046,'#9f8460',iron);
  // Sooty industrial window, putty bars, conduit and the old filing pigeonholes.
  box(-.57,2.37,-3.57,3.5,1.33,.13,'#393931',iron);
  for(let j=0;j<2;j++)for(let i=0;i<6;i++)
    box(-2.01+i*.571,2.06+j*.60,-3.485,.526,.548,.017,['#808982','#959a8c','#7e8885','#8c958d'][(i*3+j)%4],glass);
  box(-.57,1.67,-3.47,3.62,.105,.28,'#5d5749',wood);
  rod([-4.73,3.07,-3.46],[2.69,3.07,-3.46],.034,'#655d4e');
  rod([2.67,3.07,-3.46],[2.67,.53,-3.46],.034,'#655d4e');
  for(const x of [-3.80,-1.75,.27,2.16])box(x,3.07,-3.45,.065,.115,.09,'#453f36',iron);
  box(-3.46,1.87,-3.5,1.65,.61,.20,'#3b342b',wood);
  for(let k=0;k<4;k++)box(-4.2+k*.49,1.88,-3.38,.045,.59,.13,'#67543c',wood);
  for(let k=0;k<3;k++)box(-3.46,1.59+k*.28,-3.38,1.57,.035,.14,'#6d5b43',wood);
  for(let k=0;k<5;k++)box(-3.96+k%3*.49,1.65+Math.floor(k/3)*.27,-3.38,.31,.07,.12,'#9c8766');

  // Wage desk, open book, folded packet and stamp.
  box(-.35,.83,-2.72,1.90,.11,.75,'#8a7760',wood);
  box(-.35,.70,-2.72,1.72,.18,.60,'#594b3b',wood);
  for(const x of [-1.13,.43])for(const z of [-2.98,-2.46])box(x,.35,z,.085,.70,.085,'#5a5042',wood);
  box(-.57,.90,-2.68,.65,.039,.41,'#503d32',wood);
  print(new T.PlaneGeometry(.632,.388),-.57,.921,-2.68,.504,.505,.996,.995,-Math.PI/2);
  box(-.56,.923,-2.69,.008,.003,.38,'#70654f');
  box(.14,.904,-2.53,.29,.043,.17,'#b1966c',solid,0,-.16);
  print(new T.PlaneGeometry(.285,.164),.14,.927,-2.53,.504,.006,.996,.495,-Math.PI/2,0);
  box(-1.03,.904,-2.94,.12,.034,.09,'#2d2b29',iron);
  ellipsoid(-1.03,.953,-2.94,.031,.051,.033,'#68412d');

  function chair(cx,cz,yaw){
    const cs=Math.cos(yaw),sn=Math.sin(yaw);
    const point=(x,y,z)=>[cx+cs*x+sn*z,y,cz-sn*x+cs*z];
    box(...point(0,.422,0),.48,.056,.44,'#b9a17e',wood,0,yaw);
    for(const x of [-.18,.18])for(const z of [-.16,.16])
      rod(point(x*1.16,.018,z*1.20),point(x,.42,z),.030,'#644f38',wood);
    for(const x of [-.19,.19])rod(point(x,.41,-.16),point(x, .88,-.24),.031,'#66513b',wood);
    for(const y of [.68,.83])box(...point(0,y,-.21-(y-.68)*.16),.42,.085,.04,'#b09b76',wood,0,yaw);
    rod(point(-.19,.20,-.16),point(.19,.20,-.16),.019,'#69553f',wood);
  }
  chair(-1.3,-1.7,-.26);chair(-2.1,1.3,2.88);
  box(-1.84,.018,1.45,.19,.036,.10,'#c39652',wood,0,.19);
  box(.12,.595,-3.09,.46,.042,.38,'#59422b',wood);
  for(const x of [-.04,.28])for(const z of [-3.21,-2.97])box(x,.296,z,.034,.59,.034,'#5c4535',wood);

  // Low beam scale, tread plate and poise; balance arm pivots on the column.
  box(1.55,.048,-1.45,1.36,.096,1.02,'#343b38',iron);
  box(1.55,.103,-1.45,1.29,.034,.95,'#726e5e',iron);
  for(let i=0;i<10;i++)box(.99+i*.124,.121,-1.45,.011,.002,.84,'#48483f',iron);
  box(2.41,.12,-1.965,.59,.09,.115,'#4f5148',iron);
  box(2.64,.065,-2.08,.27,.13,.29,'#40433b',iron);
  box(2.64,.73,-2.08,.12,1.45,.16,'#49534c',iron);
  rod([1.44,.15,-1.91],[2.63,.62,-2.03],.029,'#6a6856');
  const beam=new T.Group(),{plank}=joinery(world);
  beam.name='Weigh-house balance arm';beam.position.set(2.64,1.18,-1.98);root.add(beam);
  plank(beam,'bronze',0xcda767,.93,.055,.065,-.29,0,0,.005);
  for(let i=0;i<16;i++)plank(beam,'iron',0x594634,.008,i%4?.020:.035,.008,-.71+i*.053,.012,.035,.002);
  plank(beam,'iron',0x655d4d,.15,.135,.12,-.38,0,0,.012);
  put(new T.CylinderGeometry(.314,.32,.117,40),2.64,1.57,-2.00,'#7b755e',iron,Math.PI/2);
  print(new T.CircleGeometry(.29,48),2.64,1.57,-1.938,.004,.008,.496,.992);
  const needle=new T.Group();needle.name='Weigh-house dial pointer';needle.position.set(2.64,1.57,-1.927);
  const hand=new T.Shape();hand.moveTo(-.014,-.052);hand.lineTo(.014,-.052);hand.lineTo(.004,.233);hand.lineTo(0,.253);hand.closePath();
  const pointer=new T.Mesh(new T.ShapeGeometry(hand),new T.MeshBasicMaterial({color:0x5b2a20}));needle.add(pointer);
  ellipsoid(2.64,1.57,-1.916,.022,.022,.012,'#5b503d',iron);

  // Seventeen individually posed witnesses share one static mesh and one
  // cloth/face atlas. Their signed shoe heights are baked into the geometry.
  const crowd=new T.Group();crowd.name='Wage queue';root.add(crowd);
  let disposed=false,crowdTexture,poseCrowd;
  const crowdReady=Promise.allSettled([
    new GLTFLoader().setMeshoptDecoder(MeshoptDecoder).loadAsync('assets/shore/weigh_workers.glb'),
    new T.TextureLoader().loadAsync('assets/shore/weigh_workers.webp')
  ]).then(([model,atlas])=>{
    const people=model.value?.scene,texture=atlas.value;
    if(disposed||!people||!texture){
      people?.traverse(o=>{if(o.isMesh){o.geometry.dispose();o.material.dispose();}});
      texture?.dispose();
      if(!disposed)console.warn('[秤房] 工人队列资源未载入',model.reason||atlas.reason);
      return;
    }
    crowdTexture=texture;texture.flipY=false;texture.colorSpace=T.SRGBColorSpace;
    let queueMesh;
    people.traverse(o=>{
      if(!o.isMesh)return;
      o.material.dispose();
      o.material=new T.MeshStandardMaterial({map:texture,vertexColors:true,alphaTest:.45,roughness:.87,
        side:T.DoubleSide});
      poseCrowd=poseWitnesses(o);
      finishQueueMaterial(o.material);
      o.castShadow=true;o.receiveShadow=true;
      queueMesh=o;
    });
    if(queueMesh)splitQueueRanges(queueMesh);
    crowd.add(people);
  });

  for(const [material,geos] of parts){
    const mesh=new T.Mesh(mergeGeometries(geos,false),material);
    mesh.receiveShadow=material!==glass;
    root.add(mesh);geos.forEach(g=>g.dispose());
  }
  // Soft grounding under fixed furnishings and shoe soles, including on a
  // phone with shadow maps disabled. The floor grain shows through the edges.
  const positions=[],colors=[],indices=[];
  const contacts=[[-1.3,-1.7,.37,.31,.32],[-2.1,1.3,.37,.31,.32],
    [-.35,-2.72,1.12,.53,.36],[1.55,-1.45,.85,.64,.43]];
  // Centres of the two sole contact patches in each baked stance.
  for(const [yaw,lx,lz,rx,rz] of [
    [-2.270,-2.888,-1.034,-3.135,-0.922],[-2.130,-3.784,-2.142,-4.011,-1.979],[-2.670,-2.375,-3.005,-2.615,-2.931],
    [2.740,1.486,-2.992,1.294,-3.103],[2.570,3.486,-4.412,3.352,-4.538],[-2.360,-4.360,-3.136,-4.543,-3.050],
    [-1.460,-4.449,-1.050,-4.576,-0.831],[-1.400,-3.986,0.098,-4.043,0.395],[-1.200,-4.446,1.455,-4.428,1.720],
    [-1.010,-3.911,2.676,-3.824,2.903],[2.180,4.217,-2.094,4.128,-2.245],[1.670,4.506,-0.894,4.550,-1.097],
    [1.620,3.756,0.214,3.901,-0.011],[1.330,4.352,1.235,4.550,1.028],[1.030,3.730,2.363,3.932,2.181],
    [0.840,4.362,3.294,4.563,3.128],[-0.780,-4.556,3.827,-4.443,3.991]
  ]){
    contacts.push([lx,lz,.094,.154,.43,yaw],[rx,rz,.094,.154,.43,yaw]);
  }
  for(const [x,z,rx,rz,alpha,yaw=0] of contacts){
    const start=positions.length/3;
    positions.push(x,.004,z);colors.push(.012,.009,.006,alpha);
    for(const radius of [.54,1])for(let i=0;i<12;i++){
      const a=i*Math.PI/6,dx=Math.cos(a)*rx*radius,dz=Math.sin(a)*rz*radius;
      positions.push(x+dx*Math.cos(yaw)+dz*Math.sin(yaw),.004,z-dx*Math.sin(yaw)+dz*Math.cos(yaw));
      colors.push(.012,.009,.006,radius<1?alpha*.72:0);
    }
    for(let i=0;i<12;i++){
      const a=start+1+i,b=start+1+(i+1)%12;
      indices.push(start,b,a,a,b,b+12,a,b+12,a+12);
    }
  }
  const shade=new T.BufferGeometry();
  shade.setAttribute('position',new T.Float32BufferAttribute(positions,3));
  shade.setAttribute('color',new T.Float32BufferAttribute(colors,4));shade.setIndex(indices);
  const shadow=new T.Mesh(shade,new T.MeshBasicMaterial({vertexColors:true,transparent:true,depthWrite:false}));
  root.add(shadow);
  root.add(needle);
  return {root,needle,beam,crowd,ready:Promise.all([crowdReady,paperStock.ready]),dressCounterfoil:paperStock.assign,
    pose(cue,age,speech,dt){poseCrowd?.(cue,age,speech,dt);},dispose(){
    if(disposed)return;
    disposed=true;root.removeFromParent();
    const materials=new Set();
    root.traverse(o=>{if(o.isMesh){
      o.geometry.dispose();materials.add(o.material);
      if(o.customDepthMaterial)materials.add(o.customDepthMaterial);
    }});
    for(const m of materials)m.dispose();
    ink.map.dispose();glass.map.dispose();crowdTexture?.dispose();paperStock.dispose();
  }};
}
