import * as T from 'three';
import {group,add,label,V,ring,cord,paint,plane,shadow} from './story_objects.js';
import {batch,PI,seedRandom} from './lock_stage.js';

const brass=0xb5864b;
export const deskY=.836;
export function chair(s,root,x,z,angle=0){
  const g=group(root,x,0,z),m=s.mat('oak',0x895035,.4);
  g.rotation.y=angle;
  for(const side of [-1,1]){
    s.block(g,m,.043,.467,.043,.205*side,.235,-.195);
    s.block(g,m,.046,.936,.046,.205*side,.47,.197);
    s.block(g,m,.03,.042,.438,.205*side,.188,0);
  }
  s.block(g,m,.484,.073,.47,0,.436,0);
  s.block(g,m,.478,.085,.052,0,.916,.205);
  for(const d of [-1,0,1])s.block(g,m,.052,.47,.029,d*.104,.66,.21);
  return batch(g);
}
function paper(s,root,title,subtitle,col,x,z,w=.229,d=.303){
  const g=group(root,x,deskY+.005,z);
  s.block(g,s.mat('',col,.72),w,.004,d);
  const leaf=plane(g,paint((c,W,H)=>{
    c.fillStyle='#'+col.toString(16);c.fillRect(0,0,W,H);
    c.strokeStyle=c.fillStyle='#342c27';c.textAlign='center';
    c.font='bold 40px Georgia';c.fillText(title,W/2,71,W-53);
    c.font='italic 23px Georgia';c.fillText(subtitle,W/2,117,W-76);
    c.strokeRect(17,17,W-34,H-34);c.lineWidth=2;c.strokeRect(24,24,W-48,H-48);
    c.textAlign='left';c.font='16px Georgia';
    for(let j=0;j<13;j++){
      const y=176+32*j;c.fillText(String(j+1).padStart(2,'0'),44,y);
      c.fillRect(72,y,W-132,1);
      if(j%3===0)c.fillText(['Grey Lock','Dock dues','Wages','In trust','Barge Co.'][j/3],91,y-3);
    }
    c.fillText('12  JUN    /    1924',W-184,H-46);
  },512,688),w,d,0,.0023,0);
  leaf.material.emissiveIntensity=.075;leaf.material.color.setScalar(.72);
  return g;
}
function handset(s){
  const phone=group(s.scene,-1.891,deskY,2.182),ebony=s.mat('',0x141513,.206),gold=s.mat('iron',0xffdc86,.213);
  s.post(phone,ebony,.141,.063,0,.033,0);
  s.post(phone,gold,.123,.025,0,.061,0);
  s.post(phone,ebony,.035,.21,0,.18,0);
  for(const h of [.085,.235,.292])s.post(phone,gold,.044,.022,0,h,0);
  s.solid(phone,new T.CylinderGeometry(.045,.11,.11,18),ebony,.061,.31,.01).rotation.z=1.14;
  s.post(phone,gold,.019,.245,-.097,.246,0).rotation.z=PI/2;
  const receiver=s.receiver=group(s.scene);
  s.post(receiver,ebony,.033,.212);
  for(const d of [-1,1]){
    s.post(receiver,gold,.038,.021,0,.077*d,0);
    s.post(receiver,ebony,.058,.047,0,.107*d,0);
  }
  const wire=s.wire=group(s.scene);
  for(let i=0;i<13;i++)s.post(wire,ebony,.0055,.1);
  batch(phone);batch(receiver);
}
export function cap(s){
  const h=group(s.scene),wool=s.mat('cloth',0xd3b78c,.88),trim=s.mat('oak',0x826e4a,.62);
  s.solid(h,new T.SphereGeometry(.125,22,10,0,2*PI,0,1.79),wool).scale.set(1,.54,1.21);
  s.post(h,trim,.114,.033,0,-.027,0).scale.z=1.18;
  s.solid(h,new T.SphereGeometry(.115,20,6),wool,0,-.036,-.104).scale.set(1,.062,.77);
  s.post(h,trim,.013,.008,0,.068,0);
  return batch(h);
}
function casework(s){
  const g=group(s.scene),oak=s.mat('oak',0x88462a,.36,2,1),iron=s.mat('iron',0xb19169,.36);
  s.block(g,oak,4.52,.127,1.474,0,.757,1.89);
  s.block(g,s.mat('cloth',0x77c886,.78,5,2),4.405,.016,1.36,0,.828,1.89);
  for(const d of [-1,1]){
    s.block(g,iron,4.42,.012,.012,0,.839,1.89+.661*d);
    for(const z of [1.333,2.445]){
      s.post(g,oak,.071,.75,d*2.06,.374,z);
      for(const h of [.14,.58])s.post(g,iron,.09,.07,d*2.06,h,z);
    }
  }
  batch(g);shadow(s.scene,5.1,2.19,0,.007,1.89);
  const cards=[
    ['BAIL','Recognizance',0xe4c489,1.968,1.983,.28,.387],
    ['COUNTERFOIL','No. 27  /  Received',0x96bcd3,-1.834,1.69],
    ['TITLE','Tug  •  Grey Lock',0xd4bc96,1.43,1.522,.282,.37],
    ['STATEMENT','Witness',0xe4d0ab,.62,1.57],
    ['MINUTES','Hearing',0xe7dbbf,-.27,1.46,.28,.36],
    ['RECEIPT','Dock wages',0xe5c58a,-1.35,1.95],
    ['GREY LOCK','Consent',0xd2bd95,1.57,2.21,.34,.386]];
  s.papers=cards.map((c,i)=>{
    const p=paper(s,s.scene,...c);p.rotation.y=[-1.32,.82,-.19,-.04,.04,.125,0][i];return p;
  });
  s.testimonyInk=[];
  for(let j=0;j<4;j++){
    const points=[];
    for(let k=0;k<19;k++)points.push([.078-.0087*k,.003,-.071+.029*j+.004*Math.sin(j+k*3.74)]);
    s.testimonyInk.push(cord(s.papers[3],0x241a13,.00136,points));
  }
  const ledger=s.ledger=group(s.scene);
  s.block(ledger,s.mat('wood',0x845135),.29,.058,.362);
  for(let j=0;j<5;j++)s.block(ledger,s.mat('',j%2?0xa59670:0xd2be92),.281,.007,.349,.013,-.019+j*.01,0);
  s.block(ledger,s.mat('',0x51372b),.295,.009,.36,0,.032,.004);
  label(ledger,'FREIGHT',.19,.072,'#b59450','#3c2c15',0,.038,-.04);
  batch(ledger);
  const kraft=s.mat('wood',0xe8b776,.89),fold=s.mat('wood',0xb69062,.92);
  s.packets=Array.from({length:27},(_,i)=>{
    const bag=group(s.scene);
    s.block(bag,kraft,.246,.017,.142);
    s.block(bag,fold,.241,.0016,.035,0,.009,.054);
    for(const d of [-1,1])s.block(bag,fold,.005,.019,.136,d*.119,0,0);
    label(bag,'WAGES   /   '+String(27-i).padStart(2,'0'),.137,.052,'#bd935b','#47311c',0,.0095,-.008);
    if(!i)cord(bag,0x211c13,.003,[[-.085,.012,-.072],[-.086,.014,.063],[-.089,.008,.077],[-.042,.002,.122]]);
    return batch(bag);
  });
  s.pen=group(s.scene);
  s.post(s.pen,s.mat('',0x221610),.007,.178);
  s.post(s.pen,iron,.006,.035,0,-.096,0);
  s.bell=group(s.scene,-1.49,deskY,1.32);
  s.post(s.bell,iron,.098,.029,0,.016,0);
  s.solid(s.bell,new T.SphereGeometry(.086,18,12,0,2*PI,0,PI/2),iron,0,.024,0);
  s.post(s.bell,iron,.022,.036,0,.114,0);
  const lamp=s.readingLamp=group(s.scene,1.04,deskY,2.324);
  s.post(lamp,iron,.12,.032);s.post(lamp,iron,.015,.46,0,.229,0);
  const shade=s.solid(lamp,new T.CylinderGeometry(.075,.213,.17,32),s.mat('',0x23533c,.22),0,.49,0);
  shade.material.side=T.DoubleSide;
  s.post(lamp,new T.MeshBasicMaterial({color:0xffe2a0}),.201,.018,0,.407,0);
  add(s.scene,new T.PointLight(0xffbb6d,1.56,2.95,1.82),1.04,1.19,2.324);
  s.keys=group(s.scene);
  ring(s.keys,brass,.048,.004);
  for(let j=0;j<3;j++){
    const key=group(s.keys);key.rotation.y=.65*j;
    s.post(key,iron,.006,.114,.088,0,0).rotation.z=PI/2;
    s.block(key,iron,.036,.009,.026,.128,0,.013);
  }
  s.box=group(s.scene);
  s.block(s.box,oak,.452,.32,.336);
  for(const d of [-1,1]){
    s.block(s.box,iron,.043,.336,.35,d*.144,0,0);
    s.post(s.box,iron,.018,.081,d*.103,.197,0);
  }
  s.post(s.box,iron,.021,.228,0,.23,0).rotation.z=PI/2;
  label(s.box,'CELL  12',.203,.09,'#d5b373','#241e1b',0,0,.173).rotation.x=0;
  s.switch=s.post(s.scene,iron,.012,.22,-1.46,1.087,2.42);
  const pan=s.pan=group(s.scene);
  s.post(pan,iron,.281,.027);
  ring(pan,brass,.265,.014,0,.026,0);
  s.tokens=Array.from({length:27},(_,i)=>{
    const t=group(pan);
    s.post(t,s.mat('',i===13?0xe5b656:0x985e37,.28),.044,.01);
    s.post(t,s.mat('',0x291d0e),.008,.012,.024,0,0);return t;
  });
  s.cuffs=group(s.scene);
  for(const d of [-1,1]){
    const cuff=group(s.cuffs,d*.086,0,0);
    ring(cuff,0x848079,.048,.009).rotation.x=0;
    s.block(cuff,iron,.041,.027,.022,-d*.048,0,0);
  }
  for(let i=-1;i<=1;i++)ring(s.cuffs,0x908776,.011,.003,i*.019,0,0).rotation.x=i?0:PI/2;
  s.blanket=group(s.scene);
  const cloth=s.mat('cloth',0xe6c4a5,.76,3,3);
  cloth.side=T.DoubleSide;
  // A woollen wrap with a folded upper selvage and an overlapping lap.
  const wrap=new T.PlaneGeometry(1,1,42,26),p=wrap.attributes.position;
  for(let j=0;j<p.count;j++){
    const u=wrap.attributes.uv.getX(j),v=wrap.attributes.uv.getY(j);
    const angle=(u-.5)*6.43+.21,shoulder=Math.min(1,(1.068-v)*6.3);
    const fold=.024*Math.sin(33*u+2.1*v)+.015*Math.sin(93*u-v);
    const radius=.186+.201*shoulder+fold;
    p.setXYZ(j,Math.sin(angle)*radius,v*.835-.478+.038*Math.cos(angle*2),
      Math.cos(angle)*(radius*.709)-.155*(1-v)-.133*(1-v)*Math.cos(angle)**2);
  }
  wrap.computeVertexNormals();s.solid(s.blanket,wrap,cloth);
  for(const i of [1,3]){
    const seam=[];
    for(let j=0;j<=42;j++){
      const k=43*i+j;
      seam.push([p.getX(k)*1.025,p.getY(k),p.getZ(k)*1.027]);
    }
    cord(s.blanket,0x89725a,.008,seam);
  }
  // The coat comes over the shoulders from behind. Open front, folded lapels,
  // sleeves hanging free on either side.
  s.cover=group(s.scene);
  const wool=s.mat('cloth',0x654835,.59),shell=new T.CylinderGeometry(.28,.383,.621,36,8,true,-2.61,5.22);
  const weave=shell.attributes.position;
  for(let j=0;j<weave.count;j++){
    const x=weave.getX(j),y=weave.getY(j),z=weave.getZ(j);
    weave.setXYZ(j,x,y-.201,.66*z+.014*Math.sin(x*62+y*3));
  }
  shell.computeVertexNormals();wool.side=T.DoubleSide;s.solid(s.cover,shell,wool);
  for(const d of [-1,1]){
    s.post(s.cover,wool,.092,.56,d*.313,-.182,0).rotation.z=.186*d;
    s.block(s.cover,wool,.096,.355,.049,d*.144,-.047,-.148).rotation.z=.338*d;
  }
  s.sling=group(s.scene);
  const sling=s.mat('cloth',0xe3cfa4,.78);
  s.solid(s.sling,new T.SphereGeometry(1,24,12),sling,0,0,0).scale.set(.225,.086,.085);
  for(const d of [-1,1])s.block(s.sling,sling,.041,.446,.017,d*.144,.186,.079).rotation.x=.359;

  s.seal=group(s.scene);
  s.block(s.seal,s.mat('',0x451d17),.231,.054,.178);
  s.block(s.seal,s.mat('',0x241a17),.227,.178,.021,0,.084,-.084).rotation.x=-.371;
  s.post(s.seal,iron,.035,.102,.033,.082,0);
  s.trumpet=group(s.scene,-4.8,2.519,-4.6);
  const horn=s.solid(s.trumpet,new T.CylinderGeometry(.301,.062,.583,24,1,true),iron);
  horn.rotation.x=PI/2;horn.material.side=T.DoubleSide;
  s.post(s.trumpet,s.mat('',0x181516),.078,.08,0,0,-.224).rotation.x=PI/2;
  ring(s.trumpet,brass,.303,.017,0,0,.287).rotation.x=0;
  s.post(s.trumpet,iron,.043,1.111,0,0,-.844).rotation.x=PI/2;
  s.signature=cord(s.papers[6],0x182436,.003,[[-.074,.008,.039],[-.035,.008,.104],[.009,.008,.022],[.003,.008,.087],[.083,.008,.06]]);
  s.peakeCap=cap(s);s.workCap=cap(s);
  handset(s);
}

function footmarks(s){
  const rand=seedRandom(12);
  const tex=paint((c,w,h)=>{
    c.clearRect(0,0,w,h);
    for(let j=0;j<190;j++){
      c.save();c.translate(rand()*w,rand()*h);c.rotate((rand()-.5)*2.34);
      c.fillStyle='rgba(89,111,132,'+(.08+rand()*.39)+')';
      for(const d of [-1,1]){
        c.beginPath();c.ellipse(0,d*7,d<0?5:4,d<0?8:3,0,0,PI*2);c.fill();
      }
      for(let i=0;i<14;i++)c.fillRect(rand()*30-15,rand()*43-23,1,2);
      c.restore();
    }
  },1024,896);
  const mat=new T.MeshStandardMaterial({map:tex,roughness:.213,transparent:true,depthWrite:false,opacity:.42});
  add(s.scene,new T.Mesh(new T.PlaneGeometry(10.9,9.85),mat),0,.004,-.76).rotation.x=-PI/2;
}
function windows(s,room){
  const frame=s.mat('wood',0x735342),iron=s.mat('iron',0x98825c),brick=s.mat('brick',0x74655b,.44,3,2);
  const glass=new T.MeshStandardMaterial({color:0x496a86,roughness:.13,transparent:true,opacity:.185,depthWrite:false});
  const windows=s.lights=[];
  for(const x of [-4.36,-1.47,1.47,4.36]){
    s.block(room,frame,.164,4.48,.192,x,2.24,-6.27);
    s.block(room,frame,.28,4.48,.217,x,2.24,4.28);
    s.block(room,frame,.081,3.2,.112,x-1.47,2.34,4.28);
    s.block(room,glass,2.69,2.61,.022,x,2.32,4.29);
    for(let i=-1;i<=1;i++){
      s.block(room,frame,.063,2.77,.123,x+i*.711,2.37,4.26);
      s.block(room,frame,2.9,.077,.114,x,2.31+.68*i,4.26);
    }
    const b=group(room,x*1.62,0,11.3+Math.sin(x)*1.97);
    const mat=new T.MeshStandardMaterial({color:0x3b4142,emissive:0xffbc65,emissiveIntensity:0});windows.push(mat);
    const masonry=s.mat('brick',0xddcec2,.96,2,3);
    masonry.emissiveMap=masonry.map;masonry.emissive.setHex(0x736359);
    s.block(b,masonry,4.6,6,4,0,-.67,0);
    for(const y of [.42,1.684,2.24])s.block(b,frame,4.67,.092,.271,0,y,-2.066);
    for(let j=-2;j<=2;j++){
      s.block(b,frame,.667,1.113,.104,j*.82,1.06,-2.013);
      s.block(b,mat,.52,.914,.062,j*.82,1.06,-2.072);
      s.block(b,frame,.575,.037,.06,j*.82,1.13,-2.119);
      s.block(b,iron,.738,.084,.257,j*.82,.564,-2.071);
      s.block(b,frame,.036,.93,.06,j*.82,1.06,-2.119);
    }
    for(const d of [-1,1])s.block(b,frame,4.91,.29,2.69,0,2.83,d).rotation.x=.502*d;
    s.post(b,iron,.18,2.72,-1.7,3.96,0);
  }
  for(const y of [.94,3.75])s.block(room,frame,11.79,.16,.38,0,y,4.24);
  for(const y of [.435,4.133])s.block(room,brick,11.78,.874,.189,0,y,4.36);
  const lamp=s.signal=new T.MeshStandardMaterial({color:0x1e211f,emissive:0xff2204,emissiveIntensity:1.071});
  for(let j=0;j<5;j++){
    const x=-4.3+j*2.28;
    s.post(room,iron,.067,4.63,x,-.49,6.13);
    const hood=s.mat('iron',0xc3b28e,.46),black=s.mat('paint',0x444843,.71);
    s.post(room,hood,.184,.076,x,1.593,6.13);
    s.post(room,black,.192,.421,x,1.84,6.13);
    s.solid(room,new T.CylinderGeometry(.062,.226,.139,20),hood,x,2.107,6.13);
    s.post(room,black,.079,.07,x,2.194,6.13);
    for(const [r,len,z,material] of [[.181,.123,6,hood],[.153,.047,5.921,black],[.137,.042,5.892,lamp]])
      s.post(room,material,r,len,x,1.839,z).rotation.x=PI/2;
    for(let i=0;i<8;i++){
      const a=i*PI/4;
      s.post(room,hood,.009,.016,x+.166*Math.sin(a),1.839+.166*Math.cos(a),5.933).rotation.x=PI/2;
    }
    s.solid(room,new T.CylinderGeometry(.174,.185,.217,24,1,true,-PI/2,PI),black,x,1.839,5.834).rotation.x=-PI/2;
    for(const y of [1.73,1.84,1.95])s.block(room,hood,.245,.008,.01,x,y,5.853);
  }
}
export function hall(s){
  const room=group(s.scene),wood=s.mat('wood',0x815b45,.398,4,1),brick=s.mat('brick',0xc59d79,.79,5,2);
  const black=s.mat('',0x261e19),iron=s.mat('iron',0x837663,.279),floor=s.mat('oak',0x8d664e,.288,4,1);
  s.scene.fog=new T.FogExp2(0x293c53,.042);s.scene.background=new T.Color(0x263c52);
  add(s.scene,new T.HemisphereLight(0xbedcff,0xdeaa7c,1.16));
  s.light(0xb5d9ff,1.48,[-4,4,4],[0,1,0]);s.light(0xffdaa1,2.41,[2,5.8,.5],[0,.4,-.71],6.9);
  for(let j=0;j<39;j++)s.block(room,floor,11.54,.136,.271,0,-.069,4.22-.277*j);
  s.block(room,brick,11.66,4.6,.21,0,2.3,-6.44);
  const panel=s.mat('wood',0x584539);
  for(const x of [-4.15,0,4.15]){
    s.block(room,panel,2.722,1.062,.109,x,2.454,-6.238);
    const plaque=label(room,x===0?'GREY LOCK':'No.  '+(x<0?'2':'5'),2.431,.719,'#2a3530','#bd9861',x,2.481,-6.172);
    plaque.rotation.x=0;
  }
  s.block(room,wood,11.66,1.29,.33,0,.642,-6.44);
  s.block(room,wood,11.66,.2,10.94,0,4.41,-1);
  s.block(room,brick,.22,4.42,10.86,-5.8,2.19,-1);
  for(const z of [-4,-1.12,1.83]){
    s.block(room,wood,11.71,.22,.26,0,4.13,z);
    for(const d of [-1,1]){
      s.block(room,wood,.23,4.3,.247,d*5.61,2.17,z);
      s.post(room,black,.012,1.24,d*2.43,3.51,z);
      s.solid(room,new T.CylinderGeometry(.064,.352,.173,22),black,d*2.43,2.983,z);
      s.post(room,new T.MeshBasicMaterial({color:0xffe5ad}),.26,.022,d*2.43,2.885,z);
    }
  }
  for(const x of [-2.42,2.42])add(s.scene,new T.PointLight(0xffb365,7.18,5.86,1.64),x,2.74,-1.1);
  add(s.scene,new T.PointLight(0xffd492,2.47,4.55,1.62),-1.07,2.451,1.86);
  s.block(room,brick,.23,4.54,5.56,5.8,2.2,-3.69);
  s.block(room,brick,.23,4.54,3.59,5.8,2.2,2.64);
  s.block(room,brick,.23,1.91,1.86,5.8,3.52,-.04);
  const door=s.door=group(s.scene,5.64,0,-.896);
  for(let j=0;j<8;j++)s.block(door,wood,.11,2.56,.212,0,1.28,.11+j*.216);
  for(const y of [.34,2.16])s.block(door,iron,.14,.123,1.59,0,y,.795);
  s.post(door,iron,.062,.136,-.076,1.06,1.52).rotation.z=PI/2;
  for(const z of [-.94,.88])s.block(room,black,.23,2.68,.15,5.66,1.34,z);
  s.block(room,black,.26,.15,1.94,5.66,2.63,-.05);
  // Exterior landing. The camera can follow a witness down to the water
  // without moving the hearing room or using a reverse-angle backdrop.
  s.block(room,wood,2.54,.21,2.87,6.96,-.105,.06);
  for(let i=0;i<14;i++){
    const z=1.652+i*.328;
    s.block(room,wood,2.59,.181,.33,6.96,-.27-i*.18,z);
    for(const d of [-1,1])s.post(room,iron,.036,1.29,6.96+d*1.22,.31-i*.18,z);
  }
  for(const d of [-1,1])s.post(room,iron,.063,5.38,6.96+d*1.22,-.17,3.68).rotation.x=-1.071;
  s.block(room,wood,2.98,.17,3.26,6.96,-2.613,7.64);
  // Wet lock walls continue behind both actors in the stair reverses.
  const quay=s.mat('brick',0x695b58,.47,6,2),timber=s.mat('wood',0x4d4948,.41,2,1);
  const nightLights=new T.MeshStandardMaterial({color:0x5b4d40,emissive:0xe0924f,emissiveIntensity:.63});
  s.block(room,quay,4.3,4.18,13,3.58,-2.125,-.07);
  s.block(room,quay,2.48,3.26,29,14.21,-2.68,2);
  s.block(room,quay,23,3.26,3.37,16.92,-2.61,-6.03);
  for(let j=0;j<9;j++){
    const cottage=group(room,14.761,0,-10+3.878*j);
    const y=3.29+Math.sin(5.3*j);
    s.block(cottage,quay,3.626,5+y,3.785,0,(y-5)*.5,0);
    for(const d of [-1,1]){
      s.block(cottage,timber,4.11,.172,2.355,0,y+.528,d*.946).rotation.x=d*.546;
      for(const z of [-1.24,0,1.24]){
        s.block(cottage,black,.092,1.29,.809,-1.841,.866,z);
        if((j+Math.round(z))%3)s.block(cottage,nightLights,.085,.603,.592,-1.896,1.079,z);
      }
    }
    s.post(cottage,black,.196,2.927,1,y+.826,.477);
    const x=j*2.74+7;
    s.block(room,quay,2.67,y+1.11,3.6,x,y*.5-.61,-6.47);
    s.block(room,timber,2.747,.213,3.89,x,y,-6.47);
    s.block(room,black,1.87,1.32,.115,x,1.12,-4.624);
    if(j%3)for(const side of [-1,1])s.block(room,nightLights,.571,.686,.123,x+.311*side,1.38,-4.547);
  }
  for(let j=0;j<14;j++){
    s.post(room,timber,.173,2.82,12.762,-2.189,j*1.4-5);
    s.post(room,iron,.191,.111,12.762,-1.149,j*1.4-5);
  }
  const waterMat=s.mat('',0x513e21,.277);
  waterMat.onBeforeCompile=shader=>{
    shader.vertexShader='varying vec3 harbour;\n'+shader.vertexShader.replace('#include <begin_vertex>',
      '#include <begin_vertex>\nharbour=(modelMatrix*vec4(position,1.)).xyz;');
    shader.fragmentShader='varying vec3 harbour;\n'+shader.fragmentShader.replace('#include <opaque_fragment>',`
      vec2 st=harbour.xz;
      float ripples=sin(st.x*23.7+harbour.y*11.)*cos(st.y*15.17+harbour.y*9.);
      float pool=1.-smoothstep(.11,1.19,abs(st.x-9.31+normal.x*.69+ripples*.18));
      float glint=pow(max(0.,ripples+.082),4.)*.64+.136;
      outgoingLight=mix(outgoingLight,vec3(.072,.099,.14),.315)+vec3(.948,.697,.326)*glint*pool;
      #include <opaque_fragment>
    `);
  };
  s.water=s.solid(s.scene,new T.PlaneGeometry(42,37,159,143),waterMat,9,-2.87,3);
  s.water.rotation.x=-PI/2;
  for(let j=0;j<6;j++){
    s.post(room,iron,.071,4.61,9.31,-2.657,j*2.19);
    const glow=new T.MeshStandardMaterial({emissive:0xffdf9e,emissiveIntensity:1.174});
    s.post(room,glow,.117,.29,9.31,-.31,j*2.19);
    for(const y of [-.477,-.141])s.post(room,iron,.167,.072,9.31,y,j*2.19);
  }
  add(s.scene,new T.PointLight(0xb4d1ff,3.39,6.3,1.78),7.23,2.31,.94);
  add(s.scene,new T.PointLight(0xffc387,5.2,5.4,1.8),7.22,.06,6.46);
  windows(s,room);batch(room);batch(door);
  s.chair=chair(s,s.scene,2.711,1.88,PI/2);
  s.stool=chair(s,s.scene,-.26,.791,PI);
  s.spare=chair(s,s.scene,-1.34,.63,PI);
  footmarks(s);casework(s);
}
