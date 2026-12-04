import { makeSandwich } from './home_routines.js';
import * as T from 'three';
import { mergeGeometries } from 'three/addons/utils/BufferGeometryUtils.js';

const materials = new Map();
const solidPalette=new WeakSet(),batchedPalette=new Map();
function mat(color, metal = 0) {
  const key = color + '/' + metal;
  if (!materials.has(key)){
    const m=new T.MeshStandardMaterial({color,metalness:metal,roughness:metal?.44:.79,side:T.DoubleSide});
    materials.set(key,m);solidPalette.add(m);
  }
  return materials.get(key);
}
function add(group, geo, color, xyz, metal = 0) {
  const mesh = new T.Mesh(geo,mat(color,metal));
  mesh.position.set(...xyz); group.add(mesh); return mesh;
}
function box(g,p,size,color) { return add(g,new T.BoxGeometry(...size),color,p); }
function oval(g,p,size,color) {
  const m=add(g,new T.SphereGeometry(1,16,10),color,p); m.scale.set(...size); return m;
}
function rod(g,a,b,r,color,metal=0) {
  const dir=new T.Vector3(...b).sub(new T.Vector3(...a));
  const m=add(g,new T.CylinderGeometry(r,r,dir.length(),8),color,a,metal);
  m.position.addScaledVector(dir,.5); m.quaternion.setFromUnitVectors(new T.Vector3(0,1,0),dir.normalize()); return m;
}
function ring(g,p,r,tube,color) {
  return add(g,new T.TorusGeometry(r,tube,7,40),color,p);
}
// Batch only rigid siblings; wheels, oars and the burner keep their pivots.
function batch(g) {
  const sets=new Map();
  for(const m of [...g.children]) {
    if(!m.isMesh) continue;
    m.updateMatrix();
    const geo=m.geometry.clone();
    if(!geo.index)geo.setIndex(Array.from({length:geo.attributes.position.count},(_,i)=>i));
    geo.applyMatrix4(m.matrix);
    let material=m.material;
    if(solidPalette.has(material)&&!material.map){
      const colour=material.color,metal=material.metalness;
      const rgb=new Float32Array(geo.attributes.position.count*3);
      for(let i=0;i<rgb.length;i+=3)colour.toArray(rgb,i);
      geo.setAttribute('color',new T.BufferAttribute(rgb,3));
      if(!batchedPalette.has(metal)){
        const shared=material.clone();shared.color.setHex(0xffffff);shared.vertexColors=true;
        batchedPalette.set(metal,shared);
      }
      material=batchedPalette.get(metal);
    }
    if(!sets.has(material))sets.set(material,[]);
    sets.get(material).push(geo);m.removeFromParent();m.geometry.dispose();
  }
  for(const [material,parts] of sets) {
    const mesh=new T.Mesh(mergeGeometries(parts),material); mesh.castShadow=true; mesh.receiveShadow=true;
    g.add(mesh); parts.forEach(p=>p.dispose());
  }
  return g;
}
const teal=0x396c68, steel=0xa3a7a0, dark=0x292b29, wood=0x966943, cream=0xe1d2ad;

export function pathLantern() {
  const root=new T.Group(), head=new T.Group();
  const enamel=0x48605c, brass=0x967c53;
  box(root,[0,.045,0],[.34,.09,.31],enamel);
  for(const x of [-.13,.13])for(const z of [-.11,.11])
    add(root,new T.CylinderGeometry(.023,.023,.021,6),steel,[x,.10,z],.52);
  rod(root,[0,.06,0],[0,.80,0],.070,enamel,.31);
  for(const h of [.20,.69,.77])rod(root,[0,h,0],[0,h+.032,0],.083,brass,.45);
  batch(root);
  head.position.y=.80;root.add(head);
  add(head,new T.CylinderGeometry(.16,.105,.095,18),brass,[0,.045,0],.48);
  for(const s of [-1,1])for(const z of [-1,1])
    rod(head,[s*.105,.08,z*.105],[s*.113,.41,z*.113],.010,enamel,.4);
  add(head,new T.ConeGeometry(.224,.135,20),enamel,[0,.481,0],.28);
  for(const h of [.10,.39])ring(head,[0,h,0],.153,.014,brass).rotation.x=Math.PI/2;
  batch(head);
  const profile=[new T.Vector2(.115,.085)];
  for(let i=0;i<7;i++){const h=.113+i*.037;profile.push(new T.Vector2(.135,h),new T.Vector2(.149,h+.006),new T.Vector2(.139,h+.029));}
  profile.push(new T.Vector2(.132,.392));
  const glass=new T.Mesh(new T.LatheGeometry(profile,32),
    new T.MeshStandardMaterial({color:0xd09757,roughness:.25,metalness:.22,emissive:0xffad4e,emissiveIntensity:0,side:T.DoubleSide}));
  head.add(glass);
  const ribs=new T.Group();
  for(let i=0;i<5;i++)ring(ribs,[0,.15+i*.041,0],.148,.0035,brass).rotation.x=Math.PI/2;
  batch(ribs);head.add(ribs);
  const latch=new T.Group();latch.position.set(-.144,.084,.043);
  rod(latch,[0,.012,-.023],[0,.012,.023],.008,steel,.6);
  box(latch,[-.008,-.035,0],[.022,.086,.036],brass);
  box(latch,[-.017,-.072,0],[.018,.023,.052],enamel);
  batch(latch);head.add(latch);
  return {root,head,glass,latch};
}

export function lampToolbox() {
  const root=new T.Group();
  box(root,[0,.035,0],[.47,.07,.28],wood);
  for(const z of [-.126,.126])box(root,[0,.102,z],[.47,.14,.028],wood);
  for(const s of [-1,1])box(root,[s*.221,.13,0],[.03,.20,.28],teal);
  rod(root,[-.22,.223,0],[.22,.223,0],.016,steel,.5);
  for(let i=0;i<3;i++)rod(root,[-.13+i*.072,.085,-.07],[.01+i*.072,.14,.09],.012,steel,.5);
  return batch(root);
}

export function harbourWood(scene) {
  let source=null;
  scene.traverse(o=>{if(!source&&o.material?.name==='wood_plank_oak'&&o.material.map)source=o.material;});
  const grain=source?.map||null;
  if(grain)oakScans.set(grain,source);
  for(const c of [wood,0x8f7656]) {
    const m=mat(c);m.map=grain;m.color.setHex(grain?0xe6c49b:c);
    addOakRelief(m,grain);m.needsUpdate=true;
  }
  return grain;
}

const oakScans=new WeakMap();
function addOakRelief(m,grain){
  const scan=grain&&oakScans.get(grain);
  m.normalMap=scan?.normalMap??null;m.roughnessMap=scan?.roughnessMap??null;
  if(m.normalMap)m.normalScale.copy(scan.normalScale).multiplyScalar(.66);
}

export function bicycle() {
  const root=new T.Group(), wheels=[];
  for(const z of [-.55,.55]) {
    const w=new T.Group(); w.position.set(0,.34,z); root.add(w); wheels.push(w);
    ring(w,[0,0,0],.307,.033,dark).rotation.y=Math.PI/2;
    ring(w,[0,0,0],.28,.014,steel).rotation.y=Math.PI/2;
    for(let i=0;i<16;i++) {
      const a=i*Math.PI/8;
      rod(w,[i%2?.04:-.04,0,0],[0,.275*Math.sin(a),.275*Math.cos(a)],.004,steel,.65);
    }
    batch(w);
  }
  const seat=[0,.84,.19], crank=[0,.34,.02], head=[0,.79,-.38];
  for(const [a,b] of [[seat,crank],[head,seat],[head,crank],[seat,[0,.34,.55]],[crank,[0,.34,.55]]]) rod(root,a,b,.026,teal,.32);
  const fork=new T.Group();fork.position.set(...head);root.add(fork);
  for(const s of [-1,1]) rod(fork,[0,.03,.01],[s*.055,-.45,-.17],.019,teal,.32);
  rod(fork,[0,0,0],[0,.319,.043],.02,steel,.7);
  rod(fork,[-.22,.319,.043],[.22,.319,.043],.018,steel,.7);
  const grips=[];
  for(const s of [-1,1]){
    const inner=[s*.21,.319,.043],outer=[s*.33,.31,.153];
    rod(fork,inner,outer,.022,dark);
    grips.push(new T.Vector3(...inner).lerp(new T.Vector3(...outer),.52));
  }
  batch(fork);fork.add(wheels[0]);wheels[0].position.sub(fork.position);
  oval(root,[0,.91,.16],[.125,.048,.19],0x593d2e);
  rod(root,seat,[0,.91,.16],.021,steel,.68);
  const pedals=new T.Group();pedals.position.set(...crank);root.add(pedals);
  for(const s of [-1,1])rod(pedals,[s*.06,0,0],[s*.12,s*.148,0],.014,steel,.45);
  batch(pedals);
  // The crank rotates; each pedal has its own spindle beneath the shoe.
  const footboards=[-1,1].map(s=>box(pedals,[s*.16,s*.148,0],[.115,.038,.085],dark));
  const rack=box(root,[0,.70,.52],[.19,.025,.39],steel);
  for(const s of [-1,1]) rod(root,[s*.08,rack.position.y,.65],[s*.065,.34,.55],.01,steel);
  batch(root); return {root,wheels,pedals,footboards,fork,grips};
}

export function rowboat(grain) {
  const root=new T.Group(), positions=[],uv=[],colours=[],indices=[];
  const segments=24;
  // Stations run from the fine bow to a short transom. The inner lining and
  // outer laps have independent normals and grain running fore and aft.
  const breadth=u=>.055+.65*Math.sin(Math.PI*u)**.78+.21*u**7;
  const sheer=u=>.13*(2*u-1)**4;
  const shape=[[.18,-.18],[.51,-.081],[.77,.092],[.91,.213],[.98,.327],[1,.437]];
  const paint=[0x515752,0x53655e,0x718b80,0x879e90,0xc7c0a0];
  const lining=[0x777364,0x95907a,0xa3977f,0xb0a68f,0xbab39a];
  function strip(side,j,inner){
    const start=positions.length/3, stride=inner?2:3;
    for(let i=0;i<=segments;i++){
      const u=i/segments,w=breadth(u);
      for(let k=0;k<stride;k++){
        const [fraction,y]=shape[j+Math.min(k,1)];
        const lap=inner?-.027:(k===1?.014:0);
        positions.push(side*(w*fraction+lap),y+sheer(u),3.7*(u-.5));
        uv.push(u*1.77+.25*j,(j*.19+.031*k+(inner?.51:0))%1);
        const c=new T.Color((inner?lining:paint)[j]);
        c.multiplyScalar(k===1?1:k===2?.57:.77);c.toArray(colours,colours.length);
      }
      if(i)for(let k=0;k<stride-1;k++){
        const a=start+stride*i+k, prev=a-stride;
        if((side>0)!==inner)indices.push(prev,prev+1,a+1,prev,a+1,a);
        else indices.push(prev,a+1,prev+1,prev,a,a+1);
      }
    }
  }
  for(const side of [-1,1])for(let j=0;j<shape.length-1;j++){
    strip(side,j,false);strip(side,j,true);
  }
  const keelStart=positions.length/3;
  for(let i=0;i<=segments;i++){
    const u=i/segments,w=.18*breadth(u);
    for(const side of [-1,1]){
      positions.push(side*w,shape[0][1]+sheer(u),3.7*(u-.5));uv.push(u*1.77,side*.05);
      new T.Color(paint[0]).toArray(colours,colours.length);
    }
    const a=keelStart+2*i;
    if(i)indices.push(a-2,a-1,a+1,a-2,a+1,a);
  }
  const geo=new T.BufferGeometry();
  geo.setAttribute('position',new T.Float32BufferAttribute(positions,3));
  geo.setAttribute('uv',new T.Float32BufferAttribute(uv,2));geo.setAttribute('color',new T.Float32BufferAttribute(colours,3));
  geo.setIndex(indices);geo.computeVertexNormals();
  const hullMaterial=new T.MeshStandardMaterial({map:grain||null,vertexColors:true,roughness:.86});
  addOakRelief(hullMaterial,grain);
  hullMaterial.onBeforeCompile=shader=>{
    shader.fragmentShader=shader.fragmentShader.replace('#include <map_fragment>',`
      #ifdef USE_MAP
      float oak=dot(texture2D(map,vMapUv).rgb,vec3(.34,.54,.12));
      diffuseColor.rgb*=.62+.90*smoothstep(.035,.46,oak);
      #endif`);
  };
  function boatTimber(colour){
    const m=new T.MeshStandardMaterial({color:colour,map:grain||null,roughness:.87,side:T.DoubleSide});
    addOakRelief(m,grain);
    m.onBeforeCompile=hullMaterial.onBeforeCompile;
    return m;
  }
  const thwarts=boatTimber(0xa59a80),floorboards=boatTimber(0x817c69),ash=boatTimber(0xb1a185);
  const rail=0x756951,frame=0x90816a;
  for(let i=1;i<=segments;i++){
    const a=(i-1)/segments,b=i/segments;
    for(const sign of [-1,1])rod(root,[sign*breadth(a),.443+sheer(a),(a-.5)*3.7],
      [sign*breadth(b),.443+sheer(b),(b-.5)*3.7],.028,rail);
  }
  // Keep the end boards inside the sheer and close the keel below the floor.
  function endBoard(u){
    const verts=[],tex=[],faces=[],w=breadth(u),z=(u-.5)*3.7;
    for(const [f,y] of shape){verts.push(-w*f,y+sheer(u),z,w*f,y+sheer(u),z);tex.push(0,y,1,y); }
    for(let j=1;j<shape.length;j++){const n=2*j;faces.push(n-2,n-1,n+1,n-2,n+1,n);}
    const g=new T.BufferGeometry();g.setAttribute('position',new T.Float32BufferAttribute(verts,3));
    g.setAttribute('uv',new T.Float32BufferAttribute(tex,2));
    g.setIndex(faces);g.computeVertexNormals();const m=new T.Mesh(g,thwarts);root.add(m);
    rod(root,[-w,.44+sheer(u),z],[w,.44+sheer(u),z],.026,rail);
  }
  endBoard(0);endBoard(1);
  rod(root,[0,-.175,-1.47],[0,-.175,1.47],.042,rail);
  for(const z of [-1.2,-.62,.59,1.22]){
    const u=z/3.7+.5,w=breadth(u);
    for(const side of [-1,1])for(let j=1;j<shape.length;j++){
      const [a,y0]=shape[j-1],[b,y1]=shape[j];
      rod(root,[side*(a*w-.047),y0+sheer(u),z],[side*(b*w-.047),y1+sheer(u),z],.023,frame);
    }
  }
  for(const z of [-.9,.03,.98]){
    const half=Math.min(breadth((z-.12)/3.7+.5),breadth((z+.12)/3.7+.5))*.95-.030;
    box(root,[0,.31,z],[half*2,.066,.24],wood).material=thwarts;
    for(const side of [-1,1])box(root,[side*(half-.074),.252,z],[.10,.058,.24],rail);
  }
  for(let i=-2;i<=2;i++)box(root,[i*.13,.082,0],[.118,.036,2.12],wood).material=floorboards;
  // The stretcher's top surface is also the frame used to plant the rower's shoes.
  const stretcher=box(root,[0,.143,.64],[.57,.034,.39],wood);
  stretcher.material=floorboards;stretcher.rotation.x=-.21;
  const shoeRest=new T.Object3D();
  shoeRest.quaternion.copy(stretcher.quaternion);
  shoeRest.position.set(0,.017,0).applyQuaternion(shoeRest.quaternion).add(stretcher.position);
  root.add(shoeRest);
  const toeRail=box(root,[0,0,0],[.56,.032,.032],rail);
  toeRail.quaternion.copy(shoeRest.quaternion);
  toeRail.position.set(0,.016,.184).applyQuaternion(shoeRest.quaternion).add(shoeRest.position);

  const line=[];
  for(let i=0;i<=84;i++){
    const turn=i/84*5.7*Math.PI,r=.075+i*.00059;
    line.push(new T.Vector3(-.22+r*Math.cos(turn),.353+.004*i/84,-.9+.68*r*Math.sin(turn)));
  }
  line.push(new T.Vector3(-.30,.354,-1.02),new T.Vector3(-.31,.22,-1.08),new T.Vector3(-.25,.14,-1.16));
  root.add(new T.Mesh(new T.TubeGeometry(new T.CatmullRomCurve3(line),94,.011,5,false),mat(0x877959)));
  for(const side of [-1,1]){
    rod(root,[side*.61,.35,.26],[side*.63,.48,.26],.023,0x585c53,.48);
    ring(root,[side*.63,.48,.26],.044,.009,0x585c53).rotation.y=Math.PI/2;
  }
  const oars=[],grips=[],sleeves=[],shaftAxes=[];
  for(const s of [-1,1]) {
    const o=new T.Group();o.position.set(s*.63,.45,.26);root.add(o);oars.push(o);
    const handle=new T.Vector3(-s*.52,.13,0), tip=new T.Vector3(s*.95,-.17,.07);
    rod(o,handle.toArray(),tip.toArray(),.026,wood).material=ash;
    // Grip centre lies halfway across the palm from the inboard end of the shaft.
    grips.push(handle.clone().lerp(tip,.075/handle.distanceTo(tip)));
    // Tapered spoon blades have a central spine, a thin rim and a squared tip.
    const bp=[],bi=[],bt=[];
    for(const [dist,r,thick] of [[.82,.026,.024],[.93,.062,.023],[1.13,.096,.018],[1.34,.087,.012],[1.40,.061,.008]]){
      const y=-.143-(dist-.82)*.28;
      bp.push(s*dist,y,.07-r,s*dist,y+thick,.07,s*dist,y,.07+r,s*dist,y-.009,.07);
      for(let j=0;j<4;j++)bt.push(dist,j*.04);
      const n=bp.length/3-4;
      if(n)for(let j=0;j<4;j++)bi.push(n-4+j,n-4+(j+1)%4,n+j,n-4+(j+1)%4,n+(j+1)%4,n+j);
    }
    bi.push(16,17,18,16,18,19);
    const blade=new T.BufferGeometry();blade.setAttribute('position',new T.Float32BufferAttribute(bp,3));
    blade.setAttribute('uv',new T.Float32BufferAttribute(bt,2));blade.setIndex(bi);blade.computeVertexNormals();
    o.add(new T.Mesh(blade,ash));
    batch(o);
    // Feather about the sloping shaft through the grip, not about the oarlock.
    const sleeve=new T.Group();sleeve.position.copy(grips.at(-1));
    for(const mesh of [...o.children]){
      mesh.position.sub(sleeve.position);sleeve.add(mesh);
    }
    o.add(sleeve);sleeves.push(sleeve);
    shaftAxes.push(tip.clone().sub(handle).normalize());
  }
  batch(root);
  const hull=new T.Mesh(geo,hullMaterial);
  hull.castShadow=true;hull.receiveShadow=true;root.add(hull);return {root,oars,grips,shoeRest,sleeves,shaftAxes,bladeRoll:[0,0]};
}

export function balloon() {
  const root=new T.Group(), radius=2.65, pts=[],colors=[],ids=[];
  const profile=[[.22,2.65],[.31,3.07],[.63,3.9],[.90,4.92],[1,5.92],[.95,6.89],[.76,7.70],[.44,8.24],[.10,8.49],[0,8.51]];
  const cloth=[0x994739,0xc47449,0xc8a36e,0xe6d5ae,0x638486,0x375e63];
  for(let i=0;i<16;i++) {
    const start=pts.length/3;
    for(const [k,y] of profile) for(let j=0;j<=4;j++) {
      const a=(i+j/4)*2*Math.PI/16, r=radius*k*(.975+.025*Math.sin(j*Math.PI/4));
      pts.push(Math.cos(a)*r,y,Math.sin(a)*r);
      new T.Color(y<3.1?dark:cloth[i%cloth.length]).multiplyScalar(j===0||j===4?.8:1).toArray(colors,colors.length);
    }
    for(let k=0;k<profile.length-1;k++)for(let j=0;j<4;j++){const a=start+k*5+j;ids.push(a,a+5,a+1,a+1,a+5,a+6);}
  }
  const geo=new T.BufferGeometry();geo.setAttribute('position',new T.Float32BufferAttribute(pts,3));geo.setAttribute('color',new T.Float32BufferAttribute(colors,3));geo.setIndex(ids);geo.computeVertexNormals();
  box(root,[0,.085,0],[1.31,.16,1.20],wood);
  for(const s of [-1,1]){
    box(root,[s*.61,.44,0],[.10,.7,1.17],wood);box(root,[0,.44,s*.55],[1.20,.7,.10],wood);
    for(let j=0;j<6;j++){
      box(root,[s*.668,.16+j*.11,0],[.016,.023,1.2],0xbe945e);
      box(root,[0,.16+j*.11,s*.611],[1.30,.023,.016],0xbe945e);
    }
    for(const z of [-.51,.51])rod(root,[s*.59,.74,z],[s*.49,3.06,z*.86],.019,dark);
    rod(root,[s*.63,.82,-.55],[s*.63,.82,.55],.043,0x69492f);
    rod(root,[-.63,.82,s*.55],[.63,.82,s*.55],.043,0x69492f);
    for(let j=-4;j<=4;j++){
      rod(root,[s*.671,.14,j*.13],[s*.671,.79,j*.13],.013,0xb89564);
      rod(root,[j*.14,.14,s*.615],[j*.14,.79,s*.615],.013,0xb89564);
    }
  }
  rod(root,[-.5,2.11,0],[.5,2.11,0],.034,dark);rod(root,[0,2.02,0],[0,2.25,0],.15,steel,.55);batch(root);
  const envelope=new T.Mesh(geo,new T.MeshStandardMaterial({vertexColors:true,side:T.DoubleSide,roughness:.94}));envelope.castShadow=true;root.add(envelope);
  const flame=new T.Group();flame.position.set(0,2.24,0);root.add(flame);
  function jet(x,z,radius,height,color){
    const g=new T.ConeGeometry(radius,height,8);g.translate(0,height/2,0);
    const m=new T.Mesh(g,new T.MeshBasicMaterial({color,toneMapped:false}));
    m.position.set(x,0,z);flame.add(m);
  }
  jet(-.062,.015,.076,.65,0xffac3e);jet(.056,-.026,.079,.78,0xffd081);
  jet(.015,.072,.052,.35,0xd6ebff);
  const heat={value:0};
  envelope.material.onBeforeCompile=shader=>{
    shader.uniforms.uBurn=heat;
    shader.vertexShader='varying float ventHeight;\n'+shader.vertexShader.replace('#include <begin_vertex>',
      '#include <begin_vertex>\nventHeight=position.y;');
    shader.fragmentShader='varying float ventHeight; uniform float uBurn;\n'+shader.fragmentShader.replace(
      '#include <emissivemap_fragment>','#include <emissivemap_fragment>\ntotalEmissiveRadiance+=vec3(.69,.21,.025)*uBurn*(1.-smoothstep(2.7,4.8,ventHeight));');
  };
  function setBurn(level,time){
    const flicker=.96+.04*Math.sin(time*22.1)+.025*Math.sin(time*35.3);
    flame.visible=level>.04;
    flame.scale.set(.64+.55*level,(.18+1.45*level)*flicker,.64+.55*level);
    heat.value=level*flicker;
  }
  // A weighted guide line hangs from the outside rim. On the last metre
  // it trails over the surface instead of disappearing through the ground.
  const rings=10,sides=5;
  const lineGeometry=new T.BufferGeometry(), coords=new T.Float32BufferAttribute(new Float32Array(rings*sides*3),3);
  const faces=[];
  for(let j=1;j<rings;j++)for(let k=0;k<sides;k++){
    const a=(j-1)*sides+k,b=(j-1)*sides+(k+1)%sides;
    faces.push(a,a+sides,b,b,a+sides,b+sides);
  }
  lineGeometry.setAttribute('position',coords);lineGeometry.setIndex(faces);
  const guideLine=new T.Mesh(lineGeometry,new T.MeshBasicMaterial({color:0x9e8359,side:T.DoubleSide}));
  guideLine.frustumCulled=false;root.add(guideLine);
  const tassel=oval(root,[.66,-.7,.37],[.042,.065,.042],0xaf6c3b);
  function setLine(clearance,speed,time) {
    const usable=Math.max(.02,clearance), len=1.62, rim=.795;
    for(let j=0;j<rings;j++){
      const d=len*j/(rings-1),rest=Math.max(0,d-rim-usable);
      const y=Math.max(-usable+.018,rim-d);
      const x=.665+.10*d+.095*Math.sin(d*4.1+time*.9)*d/len+rest*.28;
      const z=.36+d*Math.min(.26,.035*Math.abs(speed))+rest*.91;
      for(let k=0;k<sides;k++){
        const a=k/sides*Math.PI*2;
        coords.setXYZ(j*sides+k,x+.014*Math.cos(a),y,z+.014*Math.sin(a));
      }
      if(j===rings-1)tassel.position.set(x,Math.max(y,-usable+.051),z);
    }
    coords.needsUpdate=true;
  }
  setLine(0,0,0);
  setBurn(0,0);
  return {root,flame,setBurn,setLine};
}

// A made-up daybed fits over the cabin's existing sofa in free roam.
export function cabinBed() {
  const g=new T.Group();
  function bedding(x,y,z,w,h,d,r,color) {
    const geo=new T.BoxGeometry(w,h,d,16,6,24), p=geo.attributes.position;
    const half=new T.Vector3(w/2-r,h/2-r,d/2-r), low=half.clone().negate();
    const v=new T.Vector3(),core=new T.Vector3();
    for(let i=0;i<p.count;i++){
      v.fromBufferAttribute(p,i);
      core.copy(v).clamp(low,half);
      v.sub(core).normalize().multiplyScalar(r).add(core);
      p.setXYZ(i,v.x,v.y,v.z);
    }
    geo.computeVertexNormals();return add(g,geo,color,[x,y,z]);
  }
  for(const x of [-.54,.54])for(const z of [-.96,.96])box(g,[x,.28,z],[.075,.56,.075],wood);
  box(g,[0,.53,0],[1.20,.14,2.14],wood);
  box(g,[0,.65,1.04],[1.20,.55,.075],wood);
  bedding(0,.68,0,1.21,.19,2.13,.074,0xd4ccba);
  bedding(.005,.795,-.27,1.22,.088,1.58,.043,0x386c71);
  bedding(.005,.836,.44,1.218,.055,.17,.025,0xa1b7af);
  for(const z of [-.91,-.87])box(g,[0,.841,z],[1.13,.006,.016],0x9fb6b0);
  bedding(0,.848,.779,.79,.15,.40,.072,0xe5ddd0).rotation.y=.045;
  return batch(g);
}

export function washStall() {
  const root = new T.Group();
  const walls = [[0, .87, .70, 1.62, 1.74, .09], [-.77, .8, 0, .09, 1.60, 1.42], [.77, .8, 0, .09, 1.60, 1.42]];
  for (const [x,y,z,w,h,d] of walls) {
    const across=w>d, length=across?w:d;
    for(let i=0;i<9;i++){
      const offset=length*((i+.5)/9-.5);
      box(root,[x+(across?offset:0),y,z+(across?0:offset)],
        [across?w/9-.008:w,h,across?d:d/9-.008],wood);
    }
    box(root,[x,h,z],[w+.03,.055,d+.03],teal);
  }
  for (let i=-3;i<=3;i++) box(root,[i*.20,.027,0],[.18,.054,1.37],wood);
  rod(root,[.34,.16,.60],[.34,2.05,.60],.024,steel,.60);
  rod(root,[.34,2.05,.60],[.10,2.05,.06],.024,steel,.60);
  add(root,new T.CylinderGeometry(.047,.11,.065,16),steel,[.10,2.01,.06],.57);
  rod(root,[-.65,1.41,.56],[-.24,1.41,.56],.016,steel,.55);
  box(root,[-.45,1.17,.55],[.28,.49,.027],cream);
  for(const h of [.965,.985])box(root,[-.45,h,.533],[.28,.009,.006],teal);
  const valve=ring(root,[.34,1.02,.553],.070,.009,teal);
  rod(root,[.27,1.02,valve.position.z],[.41,1.02,valve.position.z],.009,steel);
  batch(root);
  // Falling droplets stop at the first shoulder/head volume they encounter.
  // Each lane has a short contact spray; the clear lanes strike the floor.
  const count=56,coords=new Float32Array(count*18);
  const geo=new T.BufferGeometry();
  const attr=new T.BufferAttribute(coords,3).setUsage(T.DynamicDrawUsage);
  geo.setAttribute('position',attr);
  const spray=new T.LineSegments(geo,new T.LineBasicMaterial({color:0xc7e7ea,transparent:true,opacity:.67,depthWrite:false}));
  spray.visible=false;spray.frustumCulled=false;root.add(spray);
  const lanes=Array.from({length:count},(_,i)=>{
    const angle=i*2.399963, radius=Math.sqrt((i+.5)/count);
    const x=radius*Math.cos(angle),z=radius*Math.sin(angle);
    return {x:.10+x*.075,z:.06+z*.075,dx:x*.31,dz:z*.31,phase:(i*.618034)%1};
  });
  function contact(lane,centre,rx,ry,rz){
    const px=(lane.x-centre.x)/rx,py=(1.976-centre.y)/ry,pz=(lane.z-centre.z)/rz;
    const dx=lane.dx/rx,dy=-1/ry,dz=lane.dz/rz;
    const aa=dx*dx+dy*dy+dz*dz,bb=px*dx+py*dy+pz*dz;
    const disc=bb*bb-aa*(px*px+py*py+pz*pz-1);
    if(disc<0)return Infinity;
    const depth=(-bb-Math.sqrt(disc))/aa;
    return depth>0?depth:Infinity;
  }
  function flow(t,head,chest,pressure){
    spray.visible=pressure>.01;if(!spray.visible)return;
    const active=Math.ceil(count*pressure);
    geo.setDrawRange(0,active*6);
    for(let i=0;i<active;i++){
      const lane=lanes[(i*23)%count],fall=1.976-.064;
      const end=Math.min(fall,contact(lane,head,.119,.159,.129),contact(lane,chest,.218,.195,.141));
      const hitX=lane.x+lane.dx*end,hitZ=lane.z+lane.dz*end,hitY=1.976-end;
      const f=(t*(1.9+lane.phase*.40)+lane.phase)%1;
      const depth=f*f*end, tail=Math.min(end,depth+.039+.066*f);
      const k=i*6;
      attr.setXYZ(k,lane.x+lane.dx*depth,1.976-depth,lane.z+lane.dz*depth);
      attr.setXYZ(k+1,lane.x+lane.dx*tail,1.976-tail,lane.z+lane.dz*tail);
      const splash=(t*3+lane.phase)%1,angle=lane.phase*6.28;
      const vx=Math.cos(angle)*.113,vz=Math.sin(angle)*.113;
      const drip=end<fall-.01 ? -.116 : .005;
      for(let j=0;j<2;j++){
        const a=(splash+j*.47)%1,b=Math.min(1,a+.105);
        attr.setXYZ(k+2+j*2,hitX+vx*a,hitY+.094*a*(1-a)+drip*a*a,hitZ+vz*a);
        attr.setXYZ(k+3+j*2,hitX+vx*b,hitY+.094*b*(1-b)+drip*b*b,hitZ+vz*b);
      }
    }
    attr.needsUpdate=true;
  }
  return {root,spray,flow,walls};
}

export function handProp(kind) {
  if(kind==='meal')return makeSandwich();
  const g=new T.Group();
  if(kind==='water') {
    add(g,new T.CylinderGeometry(.039,.038,.159,18),0x759ca1,[0,.003,0],.3);
    add(g,new T.CylinderGeometry(.024,.039,.034,18),0x759ca1,[0,.099,0],.3);
    add(g,new T.CylinderGeometry(.020,.020,.016,24,1,true),steel,[0,.120,0],.4);
    ring(g,[0,.128,0],.018,.002,steel).rotation.x=Math.PI/2;
    add(g,new T.CylinderGeometry(.017,.017,.002,24),0x324744,[0,.121,0]);
  } else if(kind==='coffee'){
    add(g,new T.CylinderGeometry(.051,.042,.091,32,1,true),cream,[0,.022,0]);
    add(g,new T.CylinderGeometry(.042,.042,.004,24),cream,[0,-.023,0]);
    ring(g,[0,.0675,0],.049,.0025,cream).rotation.x=Math.PI/2;
    add(g,new T.CylinderGeometry(.048,.048,.002,32),0x3c271c,[0,.054,0]);
    ring(g,[.076,.022,0],.031,.006,cream).scale.y=1.07;
  } else {
    rod(g,[0,0,-.047],[0,0,.038],.0045,0xf1e7ce);
    rod(g,[0,0,.020],[0,0,.038],.0047,0xc08d52);
    rod(g,[0,0,-.050],[0,0,-.047],.0049,0xf28242);
  }
  return batch(g);
}

