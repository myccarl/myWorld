import * as T from 'three';
import { mergeGeometries } from 'three/addons/utils/BufferGeometryUtils.js';

const tiles={
  front:[2,2,508,316],back:[514,2,508,316],page:[2,338,506,636],
  felt:[2,980,506,40],panel:[526,338,492,286],wood:[526,650,488,76],
  patina:[530,969,390,50],plain:[962,988,2,2]
};
for(let i=0;i<5;i++)tiles['tin'+i]=[526+i%3*164,735+Math.floor(i/3)*114,160,110];
for(let i=0;i<3;i++)tiles['ticket'+i]=[854,848+i*38,160,35];
const V=(x,y,z)=>new T.Vector3(x,y,z);
let surface;
let contactInk;
function printMaterial(){
  if(surface)return surface;
  const map=new T.TextureLoader().load('assets/shore/greylock_mail.webp');
  map.colorSpace=T.SRGBColorSpace;map.anisotropy=4;
  surface=new T.MeshStandardMaterial({map,vertexColors:true,roughness:.72,side:T.DoubleSide});
  return surface;
}

// All parts of each independently moving prop share one atlas and one draw call.
function parts(){
  const geometries=[];
  function add(geo,tile,colour,x=0,y=0,z=0,rx=0,ry=0,rz=0){
    if(geo.index){const indexed=geo;geo=geo.toNonIndexed();indexed.dispose();}
    const [left,top,w,h]=tiles[tile],uv=geo.attributes.uv,positions=geo.attributes.position;
    const rgb=new T.Color(colour),colours=new Float32Array(positions.count*3);
    const painted=geo.attributes.color;
    for(let i=0;i<positions.count;i++){
      uv.setXY(i,(left+uv.getX(i)*w)/1024,1-(top+(1-uv.getY(i))*h)/1024);
      rgb.toArray(colours,i*3);
      if(painted){colours[i*3]*=painted.getX(i);colours[i*3+1]*=painted.getY(i);colours[i*3+2]*=painted.getZ(i);}
    }
    geo.setAttribute('color',new T.BufferAttribute(colours,3));
    geo.rotateX(rx);geo.rotateY(ry);geo.rotateZ(rz);geo.translate(x,y,z);
    geometries.push(geo);
  }
  function box(x,y,z,w,h,d,tile,colour){add(new T.BoxGeometry(w,h,d),tile,colour,x,y,z);}
  function finish(name){
    const merged=mergeGeometries(geometries);
    geometries.forEach(g=>g.dispose());
    const mesh=new T.Mesh(merged,printMaterial());
    mesh.name=name;mesh.receiveShadow=true;
    return mesh;
  }
  return {add,box,finish};
}

function curvedPaper(w,h,columns,rows,shape){
  const g=new T.PlaneGeometry(w,h,columns,rows),p=g.attributes.position,uv=g.attributes.uv;
  for(let i=0;i<p.count;i++)p.setZ(i,shape(uv.getX(i),uv.getY(i)));
  g.computeVertexNormals();
  return g;
}
const envelopeBend=(u,v)=>.0023*(1-(u*2-1)**2)+.0014*(v-.4)**2;

export function sealedEnvelope(){
  const art=parts();
  art.add(curvedPaper(.227,.143,8,4,envelopeBend),'front',0xffffff,0,0,.0006);
  // The reverse should follow the same physical curve when turned over.
  art.add(curvedPaper(.227,.143,8,4,(u,v)=>-envelopeBend(1-u,v)),'back',0xffffff,0,0,-.0006,0,Math.PI);
  return art.finish('Mail · postmarked envelope');
}

export function readingSheet(){
  const art=parts();
  const crease=(u,v)=>.0016*(1-(2*u-1)**2)+.0013*Math.cos(v*3*Math.PI)*Math.sin(u*Math.PI);
  art.add(curvedPaper(.227,.21,8,12,crease),'page',0xffffff,0,0,.00025);
  art.add(curvedPaper(.227,.21,8,12,(u,v)=>-crease(1-u,v)),'plain',0xdfd0ab,0,0,-.00025,0,Math.PI);
  return art.finish('Mail · handwritten reading sheet');
}

const pathTube=(points,radius,segments=12)=>new T.TubeGeometry(
  new T.CatmullRomCurve3(points.map(p=>V(...p))),segments,radius,6,false);

// Soft contact darkening stays on the horizontal counter, even in low quality
// with real-time shadows off. The rings fade to zero at the outer edge.
function contactShadows(mesh,marks){
  const positions=[],colours=[],indices=[];
  const rings=[[0,.47],[.68,.32],[.87,.13],[1,0]];
  for(const [x,z,rx,rz,y] of marks){
    const first=positions.length/3;
    for(const [r,alpha] of rings){
      for(let i=0;i<20;i++){
        const a=i*2*Math.PI/20;
        positions.push(x+rx*r*Math.cos(a),y,z+rz*r*Math.sin(a));
        colours.push(.039,.026,.015,alpha);
      }
    }
    for(let r=0;r<rings.length-1;r++)for(let i=0;i<20;i++){
      const a=first+r*20+i,b=first+r*20+(i+1)%20;
      indices.push(a,b,a+20,b,b+20,a+20);
    }
  }
  const shadow=new T.BufferGeometry();
  shadow.setAttribute('position',new T.Float32BufferAttribute(positions,3));
  shadow.setAttribute('color',new T.Float32BufferAttribute(colours,4));
  shadow.setIndex(indices);
  contactInk??=new T.MeshBasicMaterial({transparent:true,vertexColors:true,side:T.DoubleSide,
    forceSinglePass:true,depthWrite:false,polygonOffset:true,polygonOffsetFactor:-1});
  const m=new T.Mesh(shadow,contactInk);m.name='Mail · counter contact';mesh.add(m);
  return mesh;
}

export function openedLetter(){
  const art=parts();
  // Local +Z points toward the reader after the counter group's half-turn.
  art.add(curvedPaper(.229,.144,8,4,envelopeBend),'back',0xf3e6c7,.024,.002,.015,-Math.PI/2,-.14);
  // A real opened flap ends beyond the sleeve and catches daylight separately.
  const flap=new T.BufferGeometry();
  flap.setAttribute('position',new T.Float32BufferAttribute([-.107,0,0,.107,0,0,.006,.019,-.071],3));
  flap.setAttribute('uv',new T.Float32BufferAttribute([0,1,1,1,.5,.45],2));flap.computeVertexNormals();
  art.add(flap,'back',0xe3d3b2,.023,.001,-.05);
  const paper=curvedPaper(.237,.266,12,24,(u,v)=>{
    const folds=.005*Math.max(0,1-3*Math.abs(v-.34))+.004*Math.max(0,1-4*Math.abs(v-.67));
    return folds+.009*Math.pow(Math.max(0,(u-.73)/.27),2)*(1-v)+.0022*Math.sin(u*3+v*3);
  });
  art.add(paper,'page',0xffffff,-.041,.006,.077,-Math.PI/2,-.08);
  // Wire spectacles set down beside the letter. Lenses stay clear of the writing.
  for(const x of [-.031,.031]){
    art.add(new T.TorusGeometry(.027,.00145,6,30),'plain',0x967744,x+.152,.012,.108,Math.PI/2);
    art.add(pathTube([[x+.152+Math.sign(x)*.027,.012,.108],[x+.152+Math.sign(x)*.031,.011,.076],[x+.152+Math.sign(x)*.026,.007,.037]],.0012),'plain',0x695439);
  }
  art.add(pathTube([[.146,.013,.108],[.152,.018,.103],[.158,.013,.108]],.0013,7),'plain',0xb99a64);
  return contactShadows(art.finish('Mail · unfolded letter and spectacles'),[
    [-.039,.072,.15,.175,.0007],[.152,.092,.077,.037,.0008]
  ]);
}

function shopFittings(art){
  // Same world-space shelf as town_street.py. Coordinates here are relative
  // to the wireless so all the fittings can join its existing opaque draw.
  const ox=10.795,oy=1.246,oz=7.125;
  function tin(i,x,y,z){
    const r=.0845,h=.26;
    const shell=new T.CylinderGeometry(r,r,h,16,1,true);
    const uv=shell.attributes.uv,p=shell.attributes.position;
    for(let j=0;j<p.count;j++)uv.setX(j,.5-p.getX(j)/(2*r));
    art.add(shell,'tin'+i,0xffffff,x-ox,y-oy,z-oz,0,[-.11,.06,.14,-.09,.04][i]);
    art.add(new T.CylinderGeometry(r+.002,r+.002,.009,16),'patina',0xaba091,x-ox,y+h/2-oy+.001,z-oz);
    art.add(new T.CylinderGeometry(r+.001,r+.002,.006,16,1,true),'patina',0xa39b89,x-ox,y-h/2-oy,z-oz);
  }
  for(let i=0;i<5;i++)tin(i,12.02+i*.23,.90,5.77);
  for(const y of [.73,1.26]){
    art.box(12.55-ox,y-oy,5.521-oz,1.42,.071,.024,'wood',0xbc9771);
    art.box(12.55-ox,y-.029-oy,5.506-oz,1.42,.008,.009,'patina',0xa99364);
  }
  for(const [i,x] of [[0,12.26],[1,12.02],[2,12.94]]){
    art.add(new T.PlaneGeometry(.153,.046),'ticket'+i,0xf8e8c0,x-ox,.732-oy,5.504-oz,0,Math.PI);
  }
  // Shop stock above the line of tins, set back from the edge of the board.
  for(const [x,z,w,h,id] of [[12.03,5.76,.133,.177,0],[12.17,5.78,.127,.157,0],[12.83,5.80,.142,.190,1]]){
    art.box(x-ox,1.299+h/2-oy,z-oz,w,h,.094,'plain',0xb59c70);
    art.add(new T.PlaneGeometry(w*.94,h*.95),'tin'+id,0xf5dbad,x-ox,1.299+h/2-oy,z-.048-oz,0,Math.PI);
  }
  // Reflection painted into the existing lower sash. Its original frame and
  // cross-rail project ahead of this surface and remain visible.
  const pane=new T.PlaneGeometry(.896,1.09,9,14),pos=pane.attributes.position,uv=pane.attributes.uv;
  const colours=new Float32Array(pos.count*3),bottom=new T.Color(0x45564e),top=new T.Color(0x789196),c=new T.Color();
  for(let j=0;j<pos.count;j++){
    const x=uv.getX(j),y=uv.getY(j);
    const roof=.44+.22*x+.036*Math.sin(x*7);
    c.copy(bottom).lerp(top,T.MathUtils.smoothstep(y,roof-.07,roof+.06));
    if(y<roof)c.multiplyScalar(.68+.30*y+.08*Math.sin(14*x));
    const reflection=1+.10*Math.cos((x+.12*y)*13)+.025*Math.cos(y*22);
    c.multiplyScalar(reflection);c.toArray(colours,j*3);
  }
  pane.setAttribute('color',new T.BufferAttribute(colours,3));
  art.add(pane,'patina',0xffffff,12.2-ox,1.5-oy,6.169-oz,0,Math.PI);
}

export function counterWireless({shopFittings:includeShop=false}={}){
  const art=parts();
  // Lacquered case, raised lid, dark ebonite panel and two calibrated dials.
  for(const x of [-.15,.15])for(const z of [-.064,.064])
    art.box(x,0,z,.035,.012,.033,'plain',0x362e25);
  art.box(0,.016,0,.39,.022,.197,'wood',0x8e795c);
  art.box(0,.118,0,.382,.191,.187,'wood',0xffffff);
  art.box(0,.219,0,.394,.014,.196,'wood',0xf3dfc2);
  art.box(0,.120,-.097,.352,.168,.009,'plain',0x755735);
  art.add(new T.PlaneGeometry(.343,.162),'panel',0xffffff,0,.120,-.103,0,Math.PI);
  for(const [x,angle] of [[-.075,-.42],[.073,.65]]){
    art.add(new T.CylinderGeometry(.033,.035,.018,18),'plain',0x4d4540,x,.122,-.114,Math.PI/2);
    art.add(new T.CylinderGeometry(.025,.030,.012,18),'plain',0x554b40,x,.122,-.127,Math.PI/2);
    art.add(new T.BoxGeometry(.002,.017,.001),'plain',0xe1cfa5,
      x+.012*Math.sin(angle),.122+.012*Math.cos(angle),-.134,0,0,-angle);
  }
  // This is a wired horn with a flared bell and turned lip, not a telescopic aerial.
  art.add(new T.CylinderGeometry(.045,.054,.012,24),'plain',0x4a4034,-.054,.233,.017);
  art.add(pathTube([[-.054,.24,.017],[-.054,.28,.043],[-.055,.318,.021],[-.055,.337,.001]],.012,16),'plain',0x5a5443);
  const origin=V(-.055,.333,.001),pitch=-1.12,yaw=-.44;
  const hornBand=(profile,colour,inside=false)=>{
    const geom=new T.LatheGeometry(profile.map(([r,z])=>new T.Vector2(r,z)),32);
    if(inside){
      const uv=geom.attributes.uv,colours=new Float32Array(uv.count*3);
      for(let i=0;i<uv.count;i++){
        const rim=profile[i%profile.length][0]/.099;
        const gloss=Math.max(0,Math.cos(uv.getX(i)*2*Math.PI-.8))**3;
        const shade=.07+.92*rim**.8+gloss*.17*rim;
        colours.set([shade,shade*(.9+.10*rim),shade*(.78+.22*rim)],i*3);
      }
      geom.setAttribute('color',new T.BufferAttribute(colours,3));
    }
    art.add(geom,'patina',colour,origin.x,origin.y,origin.z,pitch,yaw);
  };
  hornBand([[.01,0],[.015,.027],[.022,.056],[.042,.085],[.067,.108],[.094,.128],[.099,.130]],0x536252);
  hornBand([[.099,.130],[.099,.133],[.094,.134],[.064,.113],[.039,.092],[.020,.063],[.013,.033],[.008,.009]],0xb29d7b,true);
  const throat=V(0,.01,0).applyEuler(new T.Euler(pitch,yaw,0,'YXZ')).add(origin);
  art.add(new T.CircleGeometry(.008,16),'plain',0x191614,throat.x,throat.y,throat.z,Math.PI/2+pitch,yaw);
  const hornRim=new T.TorusGeometry(.097,.0024,6,32);
  const rimAt=V(0,.132,0).applyEuler(new T.Euler(pitch,yaw,0,'YXZ')).add(origin);
  art.add(hornRim,'plain',0xd4ba85,rimAt.x,rimAt.y,rimAt.z,Math.PI/2+pitch,yaw);
  art.add(pathTube([[.13,.084,.092],[.16,.041,.13],[.12,.009,.147],[.04,.006,.156]],.003,10),'plain',0x413b31);
  if(includeShop)shopFittings(art);
  return contactShadows(art.finish('Mail · Greylock valve wireless'),[[0,.004,.26,.137,-.0051]]);
}

export function counterBlotter(){
  const art=parts();
  art.box(0,-.004,0,.46,.002,.37,'felt',0xe0c8ac);
  return art.finish('Mail · worn counter blotter');
}
