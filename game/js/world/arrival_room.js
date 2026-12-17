import {finishHands,resetHands,delivery,speak} from './story_hands.js';
import {voiceOf} from '../voice.js';
import * as T from 'three';
import {makeWeighRoomSet} from './weigh_room_set.js';
import {lightWeighRoom} from './weigh_lighting.js';
import {focusEyes} from './film.js';
import {makeWeighLens} from './weigh_lens.js';
import {costume,releaseObject} from './weigh_room_cast.js';
import {loadGltfCharacter,Humanoid} from './character.js';
import {ContactPose} from './leisure_pose.js';
import {MailHandoff} from './mail_staging.js';
import {MailPerformance} from './mail_performance.js';
import {getConfig} from '../config.js';
import {playerVariants} from '../../story/cast.js';
import {audio} from '../audio/audio.js';
import {beatClock} from './beat_clock.js';
import {paySlip} from './pay_slip.js';
import {cinema} from './cinema.js';
import {joinery} from './street_surfaces.js';

const V=(x=0,y=0,z=0)=>new T.Vector3(x,y,z);
const ease=T.MathUtils.smoothstep;
const parts={
  hero:['rb_suit_hero',1.78],slater:['rb_work_slater',1.86],dan:['rb_work_dan',1.70],
  elsie:['rb_suit_elsie',1.65],victor:['rb_suit_victor',1.76]
};
const wide=[[-.45,1.82,2.98],[.47,1.12,-1.26],3.45];
const shots={
  threshold:[[-1.78,1.73,1.93],[-.28,1.0,-2.27],2.66],
  signature:[[-.25,1.98,.25],[-.44,1.0,-2.56],1.85],
  repair:[[-1.75,1.52,1.18],[-.10,.99,-1.48],2.1],
  alf:[[-1.10,1.62,.73],[-.04,1.16,-1.89],1.92],
  scale:[[.16,1.54,1.93],[1.47,1.05,-1.12],2.03],
  pull:[[.17,1.55,2.27],[1.18,1.04,-.91],2.58],
  slip:[[-.39,1.58,-1.15],[-.18,1.17,-1.84],.54],
  tally:[[-.33,1.53,-.90],[-.36,1.17,-1.64],.71],
  strap:[[-.16,1.68,-1.20],[-.82,1.43,-1.19],.74],
  glance:[[-.62,1.65,-1.18],[.25,1.56,-2.08],.82],
  weights:[[-.02,.76,-.22],[.45,.42,-1.18],1.26],
  exit:[[-.05,1.6,1.72],[2.43,1.04,-1.99],2.65],
  wages:[[1.24,.72,-.51],[1.11,.16,-1.06],.62],
  after:[[-1.15,1.44,1.34],[.43,1.07,-1.05],2.05],wide
};

export function createPrologue(world){
  const scene=new T.Scene(),camera=new T.PerspectiveCamera(43,1,.045,40);
  const set=makeWeighRoomSet(world);scene.add(set.root);
  const light=lightWeighRoom(scene,world),lens=makeWeighLens(world,scene,camera);
  const root=new T.Group();scene.add(root);
  const actors={},face=new MailPerformance(),player=playerVariants[getConfig()?.player]||playerVariants.m;
  const book=paySlip(),paper=book.geometry.attributes.position;
  const corner=paper.getZ(0);
  const pen=new T.Mesh(new T.CylinderGeometry(.005,.007,.16,8),new T.MeshStandardMaterial({color:0x202c44}));
  const ink=new T.Mesh(new T.CylinderGeometry(.026,.039,.079,10),new T.MeshStandardMaterial({color:0x28446e}));
  ink.position.set(-.86,.932,-2.62);root.add(pen,ink);
  const coinMaterial=new T.MeshStandardMaterial({color:0xffdc83,roughness:.36,metalness:.38,emissive:0xa57937,emissiveIntensity:.47});
  const coin=new T.Mesh(new T.CylinderGeometry(.021,.021,.005,14),coinMaterial);
  const coins=[coin,coin.clone(),coin.clone(),coin.clone()];
  root.add(book,...coins);
  const exchange=new MailHandoff(),flow=V(-1,0,0),mid=V(-.36,1.17,-1.64);
  const tally=new T.Mesh(new T.BoxGeometry(.215,.091,.009),coinMaterial);
  const label=document.createElement('canvas');label.width=256;label.height=96;
  const g=label.getContext('2d');g.fillStyle='#bd974d';g.fillRect(0,0,256,96);
  g.fillStyle=g.strokeStyle='#49371d';g.lineWidth=4;g.strokeRect(7,7,242,82);
  g.font='bold 54px Georgia';g.textAlign='center';g.fillText('HALL',128,67);
  const map=new T.CanvasTexture(label);map.colorSpace=T.SRGBColorSpace;
  const plate=new T.Mesh(new T.PlaneGeometry(.212,.088),new T.MeshStandardMaterial({map}));
  plate.position.z=-.005;plate.rotation.y=Math.PI;tally.add(plate);root.add(tally);
  const strap=new T.Group(),finish=joinery(world);
  function leather(w,h,d,x,y,z,colour){
    finish.plank(strap,'cloth',colour,w,h,d,x,y,z,.014,2.4);
  }
  leather(.33,.44,.15,0,-.17,.27,0x45301f);
  leather(.34,.17,.165,0,.0,.27,0x3a2819); // flap folded over the top
  leather(.045,.30,.008,0,-.09,.355,0x2c1e13); // buckle strap down the flap
  leather(.05,.035,.012,0,-.21,.358,0x8a7a55); // brass buckle
  // The strap follows the measured chest and shoulder of the 1.81 m player
  // (group origin sits 1.41 m up, -z is his front) instead of floating off it.
  const strapPath=new T.CatmullRomCurve3([[-.33,-.087],[-.21,-.068],[-.10,-.040],[-.02,-.006],[.06,.035],[.128,.090],[.085,.185],[-.03,.215]]
    .map(([y,z])=>V(.12,y,z-(z<.08?.038:-.012))));
  strap.name='Shoulder strap';
  const side=V(1,0,0),tangent=V(),normal=V();
  // 旧帆布背带：画一张织纹贴图，两边压明线，用旧了的地方发灰。
  const weave=document.createElement('canvas');weave.width=64;weave.height=256;
  const wg=weave.getContext('2d');wg.fillStyle='#6d5536';wg.fillRect(0,0,64,256);
  for(let y=0;y<256;y+=3){wg.fillStyle=y%6?'#5d462b':'#7b6342';wg.fillRect(0,y,64,1.4);}
  for(let x=0;x<64;x+=3){wg.fillStyle='rgba(40,28,16,.22)';wg.fillRect(x,0,1,256);}
  for(let y=0;y<256;y+=9){wg.fillStyle='#c9b48a';wg.fillRect(5,y,2,5);wg.fillRect(57,y,2,5);}
  for(let i=0;i<70;i++){wg.fillStyle=`rgba(200,185,150,${.05+.1*Math.random()})`;wg.fillRect(Math.random()*64,Math.random()*256,4+Math.random()*10,1);}
  const webMap=new T.CanvasTexture(weave);webMap.colorSpace=T.SRGBColorSpace;webMap.wrapT=T.RepeatWrapping;webMap.repeat.set(1,5);
  const webMat=new T.MeshStandardMaterial({map:webMap,roughness:.93,side:T.DoubleSide});
  // 背带按路径扫出 4.4 厘米宽、5 毫米厚的一条；u 在 .285 到 .355 之间裂成两半，往两边绷开。
  const split=[.285,.355],half=.022,thick=.005,steps=60;
  function sweep(u0,u1,x0,x1,spread,mat=webMat,lift=0){
    const pos=[],uv=[],idx=[],n=Math.max(2,Math.round((u1-u0)*steps));
    for(let i=0;i<=n;i++){
      const k=i/n,u=u0+(u1-u0)*k,p=strapPath.getPointAt(u);strapPath.getTangentAt(u,tangent);
      normal.crossVectors(tangent,side).normalize();
      const open=spread*Math.sin(Math.PI*k);
      for(const [x,d] of [[x0,0],[x1,0],[x1,-thick],[x0,-thick]]){
        const q=p.clone().addScaledVector(side,x+Math.sign(x0+x1)*open).addScaledVector(normal,d+lift);
        pos.push(q.x,q.y,q.z);uv.push((x+half)/(2*half),u*4);
      }
      if(i)for(let f=0;f<4;f++){
        const a=(i-1)*4+f,b=(i-1)*4+(f+1)%4;idx.push(a,b,b+4,a,b+4,a+4);
      }
    }
    const g=new T.BufferGeometry();g.setAttribute('position',new T.Float32BufferAttribute(pos,3));
    g.setAttribute('uv',new T.Float32BufferAttribute(uv,2));g.setIndex(idx);g.computeVertexNormals();
    const m=new T.Mesh(g,mat);m.castShadow=m.receiveShadow=true;strap.add(m);return m;
  }
  sweep(0,split[0],-half,half,0);
  sweep(split[0],split[1],-half,-.0025,.006);
  sweep(split[0],split[1],.0025,half,.006);
  // 裂缝底下垫一条深色里衬，开口才看得出是道口子。
  sweep(split[0]-.004,split[1]+.004,-.008,.008,0,new T.MeshStandardMaterial({color:0x1d140c,roughness:1}),-.0015);
  sweep(split[1],1,-half,half,0);
  // 裂口里露出七年前缝上的蓝线：几道斜着跨过裂缝，两头扎进布里，中间一根断了翘起来。
  const blue=new T.MeshStandardMaterial({color:0x2f6fb8,roughness:.7,emissive:0x0b2140,emissiveIntensity:.35});
  const a=V(),b=V();
  for(let i=0;i<6;i++){
    const u=split[0]+.008+i*.0105,lean=i%2?.004:-.004;
    const p=strapPath.getPointAt(u);strapPath.getTangentAt(u,tangent);normal.crossVectors(tangent,side).normalize();
    const open=.006*Math.sin(Math.PI*(u-split[0])/(split[1]-split[0]));
    a.copy(p).addScaledVector(side,-.009-open).addScaledVector(tangent,lean).addScaledVector(normal,.0012);
    b.copy(p).addScaledVector(side,.009+open).addScaledVector(tangent,-lean).addScaledVector(normal,.0012);
    if(i===3)b.lerp(a,.45).addScaledVector(normal,.006);
    const len=a.distanceTo(b),thread=new T.Mesh(new T.CylinderGeometry(.0011,.0011,len,6),blue);
    thread.position.copy(a).add(b).multiplyScalar(.5);
    thread.quaternion.setFromUnitVectors(V(0,1,0),b.clone().sub(a).normalize());strap.add(thread);
  }
  root.add(strap);
  const weights=Array.from({length:3},()=>{
    const w=new T.Mesh(new T.CylinderGeometry(.047,.054,.083,12),coinMaterial);
    const knob=coin.clone();knob.position.y=.054;knob.scale.y=6;w.add(knob);
    root.add(w);return w;
  });
  const board=finish.plank(root,'oak',0xc18a5e,.65,.039,.28,0,0,0,.006,2.4);
  board.name='Repair board';
  const handProps=[book,board,tally,strap,pen,ink,...coins,...weights];
  const bell=new T.Group();
  finish.plank(bell,'iron',0x506263,.35,.21,.22,0,0,0,.009);
  for(const x of [-.146,.146]){
    finish.plank(bell,'bronze',0xb89c75,.022,.228,.226,x,0,0,.004);
    for(const y of [-.083,.083])finish.plank(bell,'iron',0xdecb93,.012,.012,.009,x,y,.113,.004);
  }
  const dome=new T.Mesh(new T.SphereGeometry(.097,24,12,0,Math.PI*2,0,Math.PI*.5));
  finish.dress(dome,'bronze',0xab9e73);
  dome.position.set(.04,.12,.025);bell.add(dome);bell.position.set(.27,1.012,-2.64);root.add(bell);
  // The same stock of paper in two periods. Blue ink connects the memory
  // on the counter to the unanswered claims at the closed pay window.
  function printed(w,h,title,lines){
    const c=document.createElement('canvas');c.width=768;c.height=Math.round(768*h/w);
    const g=c.getContext('2d');g.fillStyle='#d3c5a6';g.fillRect(0,0,c.width,c.height);
    g.strokeStyle='#594d3b';g.lineWidth=4;g.strokeRect(17,17,c.width-34,c.height-34);
    g.fillStyle='#44362a';g.textAlign='center';g.font='bold 54px Georgia';g.fillText(title,384,100);
    g.fillRect(48,135,672,3);g.font='italic 43px Georgia';g.fillStyle='#263953';
    lines.forEach((s,i)=>g.fillText(s,384,210+i*68));
    const map=new T.CanvasTexture(c);map.colorSpace=T.SRGBColorSpace;
    const plane=new T.Mesh(new T.PlaneGeometry(w,h),new T.MeshStandardMaterial({map,roughness:.89,side:T.DoubleSide}));
    root.add(plane);handProps.push(plane);return plane;
  }
  const blotter=new T.Mesh(new T.BoxGeometry(.668,.008,.425),new T.MeshStandardMaterial({color:0x29413a,roughness:.89}));
  finish.dress(blotter,'cloth',0x7ca091);
  blotter.position.set(-.57,.93,-2.68);root.add(blotter);handProps.push(blotter);
  const note=printed(.19,.109,'Dear brother,',['They are stamping','empty pay packets again.','Elsie']);
  const receipt=printed(.34,.20,'GREY LOCK • 1917',['Goods received in full','Wages due on delivery','___________________']);
  const signature=printed(.34,.20,'GREY LOCK • 1917',['Goods received in full','Wages due on delivery','H a l l']);
  const notice=printed(.38,.34,'WAGES OFFICE',['For claims in respect','of unpaid wages','please produce your','receipt for wages paid.']);
  const shutter=new T.Group();root.add(shutter);handProps.push(shutter);
  for(let i=0;i<9;i++)finish.plank(shutter,'oak',0x976749,.115,.87,.054,(i-4)*.118,0,0,.005,1.2);
  for(const y of [-.39,.38]){
    finish.plank(shutter,'oak',0x805337,1.13,.089,.091,0,y,0);
    for(const x of [-.43,.43])finish.plank(shutter,'iron',0x737572,.018,.018,.012,x,y,.046,.006);
  }
  shutter.position.set(-.56,1.42,-2.84);notice.position.set(-.54,1.43,-2.805);
  // Dialogue staging is sampled at absolute time, including on a skip.
  function address(id,x,z,heading,gesture,dt,strength=.65){
    const L=len(id,gesture),f=age+.17;
    const q=strength*(1-ease(f,L*.76,L));
    return act(id,x,0,z,heading,[
      ['idle_breathing',pp(age+.6,.3,len(id,'idle_breathing')-.15),1-q],
      [gesture,Math.min(f,L),q]
    ],dt);
  }
  function portrayPair(portrait){
    return portrait?S([-1.89,1.68,1.61],[-.34,1.30,-1.75],1.53):S([-1.46,1.59,.66],[-.18,1.39,-1.96],2.08);
  }
  function reverse(id,angle,dist,side=0){
    const mark=orbit(id,'head',angle,dist-.092*ease(age,.1,3.8),-.028,-.076,side);
    const d=world.renderer.domElement;
    if(d.width<d.height)mark[2]*=.62;
    return mark;
  }
  function memoryScene(dt){
    const stop=cue==='n4_receipt',empty=stop&&idx>0;
    const handoff=stop?1:ease(age,.21,1.05),press=stop?Math.sin(Math.PI*ease(age,0,1.18)):0;
    ink.visible=blotter.visible=true;ink.position.set(-.83,.974,-2.71);
    const page=empty?signature:receipt;
    page.visible=true;page.position.set(-.54,.936,-2.61);page.rotation.set(-Math.PI/2,0,-.08);
    if(empty){
      address('player',-.95,-1.92,-.44,'look_nervous',dt);
      return shotOf([[0,S([-.48,1.63,-2.14],[-.54,.93,-2.56],.55),S([-.51,1.46,-2.29],[-.54,.93,-2.56],.41)]],age);
    }
    const p=address('player',-.85,-2.14,-.27,'receive',dt,.34);
    const v=address('victor',-.68,-3.07,Math.PI,'give',dt,.41);
    const e=address('elsie',-.19,-2.20,.42,'look_nervous',dt,.45);
    v.ik.shape('l','support');
    v.ik.brace('l',V(-.418,.89,-2.94),V(.21,0,1),V(0,1,0),V(-.27,.85,-3.22));
    const point=target.set(-.83+.24*handoff+.043*press,1.008+.13*Math.sin(Math.PI*handoff)+.034*handoff,-2.71+.245*handoff);
    const outer=v.ik.pinchPaper('r',point,V(.33,0,.94),V(0,1,0),pole.set(-1.09,.92,-2.92),1-ease(age,.92,1.28));
    const inner=p.ik.pinchPaper('l',point,V(.52,0,-.85),V(0,1,0),pole.set(-.42,.97,-2.03),handoff);
    pen.visible=true;pen.position.copy(outer).lerp(inner,stop?1:ease(age,.78,1.04));
    pen.rotation.z=-.49;pen.rotation.x=.21;
    if(stop){
      p.ik.bones.hand_l.getWorldPosition(target);target.y+=.029;
      e.ik.brace('r',target,V(-1,0,.05),V(0,1,0),pole.set(-.27,1.12,-2.12),press);
    }
    return stop?S([-1.10,1.72,-2.53],[-.54,1.055,-2.49],.80):
      shotOf([[0,S([-1.17,1.77,-2.48],[-.77,1.05,-2.66],.57),S([-.96,1.86,-2.53],[-.56,1.06,-2.51],.64)]],age);
  }
  const definitions={...parts,player:[player.model.split('/').at(-1).replace('.glb',''),player.height]};
  let clock;
  let closed=false,cue='',idx=0,who='',age=0,from=V(),aim=V(),out=V(),target=V(),pole=V(),left=V(),right=V();
  const axis=V(),tip=V(),turn=new T.Quaternion(),rotation=new T.Quaternion();
  const ready=Promise.all([set.ready,light.ready,...Object.entries(definitions).map(async([id,[asset,height]])=>{
    let ch;
    try{ch=await loadGltfCharacter('assets/characters/'+asset+'.glb',{height,world,stage:true,role:id,viewCamera:camera,
      castShadow:world.castsShadow('player'),costume:c=>{costume(id,c);if(id==='dan')c.setCapVisible(false);}});}
    catch{ch=new Humanoid({height});}
    if(closed){ch.appearance?.dispose();releaseObject(ch.object);return;}
    // 跪、趴的时候头比站着低半米多：帽子按站姿算的包围盒会被误判在画面外而不画
    ch.object.traverse(o=>{if(o.isSkinnedMesh)o.frustumCulled=false;});
    root.add(ch.object);ch.object.name='prologue_'+id;actors[id]={ch,ik:new ContactPose(),height};actors[id].ik.bind(ch);
  })]);
  function place(id,x,z,heading,clip,dt,y=0){
    const a=actors[id];if(!a)return;
    const ch=a.ch;ch.object.visible=true;ch.object.position.set(x,y,z);ch.heading=heading;
    ch.play(clip);ch.update(dt);
  }
  function reach(id,side,x,y,z){
    const a=actors[id];if(!a?.ik.bones['hand_'+side])return;
    pole.copy(a.ch.object.position);pole.x+=side==='r'?-.35:.35;pole.y+=.82;pole.z+=.14;
    a.ik.solve(side,false,target.set(x,y,z),pole);
  }
  function bendOver(id,angle){
    const a=actors[id];if(!a)return;
    axis.set(-Math.cos(a.ch.heading),0,Math.sin(a.ch.heading));
    for(const [joint,share] of [['pelvis',.22],['spine_01',.50],['spine_02',.28]]){
      const b=a.ik.bones[joint];if(!b)continue;
      b.getWorldQuaternion(rotation);
      a.ik.orient(b,rotation.premultiply(turn.setFromAxisAngle(axis,angle*share)));
    }
  }

  // ---- 秤房冲突（collect / struck / paid）：动捕动作 + 时间线 + 分镜 ----
  // 时间线只看 (cue, 第几句, age)：跳过、加速、暂停都能直接算出这一刻的姿势和机位。
  const pp=(t,a,b,speed=1)=>{const L=b-a,u=((t*speed)%(2*L)+2*L)%(2*L);return a+(u<L?u:2*L-u);};
  const mix=(a,b,k)=>a+(b-a)*k;
  // 机位：[眼睛, 看向, 画面宽度]；push 给出镜头内的推拉终点
  const S=(eye,to,w=1)=>[eye,to,w];
  function shotOf(list,t){
    let i=0;while(i+1<list.length&&t>=list[i+1][0])i++;
    const [at,fa,fb]=list[i];const a=typeof fa==='function'?fa():fa;if(!fb)return a;const b=typeof fb==='function'?fb():fb;
    const end=i+1<list.length?list[i+1][0]:at+2.5,k=ease(t,at,end);
    return [a[0].map((v,j)=>mix(v,b[0][j],k)),a[1].map((v,j)=>mix(v,b[1][j],k)),mix(a[2],b[2],k)];
  }
  function act(id,x,y,z,heading,clips,dt){
    const a=actors[id];if(!a)return null;
    const ch=a.ch;ch.object.visible=true;ch.object.position.set(x,y,z);ch.heading=heading;
    if(ch.pose)ch.pose(clips);else ch.play('idle');
    ch.update(dt);return a;
  }
  const len=(id,clip)=>actors[id]?.ch.clipLength?.(clip)||1;
  const loop=(id,clip,t)=>[clip,t%len(id,clip)];
  const hat=new T.Group();{
    hat.name='Slater / fallen cap';
    const crown=new T.Mesh(new T.SphereGeometry(1,28,10,0,Math.PI*2,0,1.71));
    finish.dress(crown,'cloth',0x8e9098);crown.scale.set(.115,.065,.132);crown.position.y=-.018;
    crown.rotation.x=-.14;
    const peak=new T.Mesh(new T.SphereGeometry(1,22,6));finish.dress(peak,'cloth',0x513e2c);
    peak.position.set(0,-.026,-.074);peak.scale.set(.101,.008,.097);
    const band=new T.Mesh(new T.CylinderGeometry(.11,.106,.022,24),peak.material);
    band.scale.z=1.12;band.position.y=-.023;
    hat.add(crown,peak,band);root.add(hat);handProps.push(hat);
  }
  // 位置：丹趴在秤台上，头朝门（-x）；斯拉特跪在他身侧，双手按着他的背
  const DAN=[1.95,.21,-1.45],SLATER=[1.95,.12,-1.28];
  const BEAM=[2.18,-1.92];
  // 机位跟着人走：从某人某块骨头出发，按他的朝向转 angle（0 = 正对他），退 dist 米，抬 dy；side 往他右手边挪
  const _b=V();
  function orbit(id,bone,angle,dist,dy=0,ly=0,side=0){
    const a=actors[id];if(!a)return S([0,1.6,2],[1,1,-1],2);
    if(bone!=='head'||!focusEyes(a.ch.object,_b))(a.ik.bones[bone]||a.ch.object).getWorldPosition(_b);
    const h=a.ch.heading+angle,fx=-Math.sin(h),fz=-Math.cos(h);
    return S([_b.x+fx*dist+Math.cos(h)*side,_b.y+dy,_b.z+fz*dist-Math.sin(h)*side],[_b.x,_b.y+ly,_b.z],dist*.9);
  }
  const M=[1.95,.52,-1.38];
  const camera_={
    door:()=>S([1.02,1.52,.28],M,2.2),doorIn:()=>S([1.22,1.32,-.12],M,1.7),
    dan:()=>orbit('dan','head',.25,.72,.02,-.02),danIn:()=>orbit('dan','head',.2,.56,.0,-.02),
    // 斯拉特面朝墙跪着：拍他的脸要从秤台最里侧往上拍，在秤杆下面
    slaterUp:()=>{const o=orbit('slater','head',0,1,0);return S([1.58,.70,-1.92],o[1],.9);},
    restraint:()=>S([.47,.85,-2.015],[1.75,.704,-1.43],2.42),
    slaterTalk:()=>{const o=orbit('slater','head',0,1,0,-.03);return S([1.02,.52,-1.74],o[1],.9);},slaterTalkIn:()=>{const o=orbit('slater','head',0,1,0,-.03);return S([1.17,.54,-1.69],o[1],.75);},
    yank:()=>S([.15,1.22,-.78],[1.95,.88,-.9],1.6),
    punch:()=>S([.88,1.42,-1.02],[1.98,1.26,-.86],1.0),
    crash:()=>S([.1,1.72,.05],[2.3,1.0,-1.8],2.8),crashIn:()=>S([.45,1.62,-.3],[2.3,.98,-1.82],2.4),
    breath:()=>orbit('slater','head',.15,1.05,-.12,-.08),
    cap:()=>S([1.95,1.55,.75],[2.55,.88,-1.4],2.0),
    stare:()=>orbit('slater','head',0,1.09,-.038,-.056),
    exit:()=>S([-.05,1.6,1.72],[2.43,1.04,-1.99],2.65),
    alfTalk:()=>orbit('hero','head',.55,1.05,-.05,-.04),
    alfWeights:()=>S([1.06,.53,.04],[.48,.46,-1.50],1.61),
    alfPalm:()=>{
      const aim=weights[2].position.clone().lerp(actors.hero.ik.bones.hand_r.getWorldPosition(V()),.37);
      return S(aim.clone().add(V(.37,.154,.72)).toArray(),aim.toArray(),.49);
    },
    slap:()=>S([.98,.98,-.42],[1.5,.28,-1.12],1.0),
    count:()=>{
      const cash=coins[0].position,eye=cash.clone().add(V(-.48,.22,mix(.08,-.216,ease(age,2.96,3.54))));
      return S(eye.toArray(),cash.toArray(),.48);
    },
    rise:()=>orbit('slater','head',.4,1.4,-.15,-.12),
    after:()=>S([-1.15,1.44,1.34],[.43,1.07,-1.05],2.05),
    run:()=>S([-.2,1.5,-.9],[2.9,1.1,-3.0],2.4)
  };
  const C=camera_;
  // 每个镜头开头 0.35 秒内从黑场淡入（只在一场戏的第一句）
  const dip=t=>1-ease(t,0,.38);
  function pinned(t,dt){
    // 丹：爬行动作在手撑地的一小段里来回，像在挣；斯拉特：按住（手的位置交给手臂 IK 落到丹的背上）
    act('dan',...DAN,Math.PI/2,[['pinned_struggle',pp(t,.3,.8,.55)]],dt);
    const press=Math.max(0,Math.sin(t*1.7))**6;
    act('slater',...SLATER,0,[['pin_down',pp(t,.15,.65,.4),1-press],['pin_down',1.25,press]],dt);
    const back=actors.dan?.ik.bones.spine_02,chest=actors.dan?.ik.bones.spine_03;
    if(back&&chest){
      for(const [side,b,d] of [['r',back,1],['l',chest,-1]]){
        const ik=actors.slater.ik;
        ik.shape(side,'support');
        ik.brace(side,b.getWorldPosition(V()).add(V(.067*d,.112,-.023)),V(.18*d,0,-1),
          V(0,1,0),V(1.95+d*.45,.68,-.94));
      }
    }
  }
  function collectScene(dt){
    const t=age;
    hat.visible=false;
    // 艾尔夫和你在门边看着
    act('hero',-.42,0,-1.22,-1.45,[loop('hero','idle_weight_shift',t+3)],dt);
    if(cue==='collect'){
      pinned(t+idx*7,dt);
      act('player',.50,0,-.54,-.95,[loop('player','idle_breathing',t)],dt);
      if(idx===0){cinema.fade(dip(t));return shotOf([[0,C.door,C.doorIn],[1.6,C.dan,C.danIn],[3.0,C.slaterUp]],t);}
      cinema.fade(0);
      actors.slater?.ch.lookAt(null);
      if(idx===2)return shotOf([[0,C.slaterTalk,C.slaterTalkIn]],t);
      return idx===1?C.restraint():shots.wide;
    }
    if(cue==='struck')return struckScene(t,dt);
    return paidScene(t,dt);
  }
  // 秤砣从秤杆上震下来，两枚停在秤台上，一枚滚下台子
  const REST=[[1.18,.16,-1.72],[1.34,.16,-1.60],[.70,.042,-1.52]];
  function weightsFall(k,gather){
    for(const [i,w] of weights.entries()){
      w.visible=true;
      const drop=ease(k,i*.05,.3+i*.05),roll=ease(k,.25+i*.05,1);
      const [x,y,z]=REST[i];
      w.position.set(mix(2.30+i*.08,x,roll),mix(.62,i<2||roll<.8?.16:y,drop),mix(-1.98,z,roll));
      if(i===2&&roll<.8)w.position.y=mix(.62,.16,drop);
      w.rotation.set(0,0,6.28*roll*(1+i*.3));
      if(gather&&i<2){w.position.set(2.36+i*.07,.56,-1.98);w.rotation.set(0,0,0);}
    }
  }
  const CAP=[2.55,.051,-1.0];
  const onDeck=x=>mix(.12,0,ease(x,2.17,2.3));
  function struckScene(t,dt){
    if(idx===0){
      cinema.fade(dip(t));
      // 0–1.0 揪领子往后拽；1.0–2.1 转身一拳、你偏头；2.0– 他撞上秤杆
      const turn=ease(t,.55,1.0);
      act('player',1.95,0,-.6,0,[['grab_pull',Math.min(t,1.12),1-ease(t,.95,1.05)],['dodge',Math.max(0,t-.98),ease(t,.95,1.05)]],dt);
      act('dan',...DAN,Math.PI/2,[['pinned_struggle',Math.min(1.82,.3+t*.9)]],dt);
      if(t<2.0){
        const up=ease(t,.15,.75);
        act('slater',SLATER[0],.12,mix(SLATER[2],-1.12,up),mix(0,Math.PI,turn),
          [['pin_down',.3,1-up],['kneel_to_stand',mix(.3,1.9,up),up*(1-turn)],['punch',Math.max(0,t-1.0),turn]],dt);
        if(t<.75){
          const neck=actors.slater?.ik.bones.neck_01;
          if(neck)for(const d of [-1,1]){
            const collar=neck.getWorldPosition(V()).add(V(.087*d,-.05,.098));
            actors.player.ik.gripBar(d>0?'r':'l',collar,V(0,0,-1),V(1,0,0),
              V(1.95+d*.44,1,-.38),V(0,1,0),1-ease(t,.54,.75),.012);
          }
        }
      }else act('slater',SLATER[0]+.23,.12,-1.12,Math.PI,[['stumble_back',Math.min(1.39,(t-2.0)*1.15)]],dt);
      actors.slater?.ch.setCapVisible?.(t<2.3);
      if(t>=2.3){
        const fly=ease(t,2.3,2.85);
        hat.visible=true;hat.position.set(mix(2.2,CAP[0],fly),mix(1.55,CAP[1],ease(t,2.3,2.75))+Math.sin(fly*Math.PI)*.25,mix(-1.7,CAP[2],fly));
        hat.rotation.set(.3,1.2+fly*2,mix(0,.15,fly));
      }
      weightsFall(ease(t,2.55,4.3));
      return shotOf([[0,C.yank],[1.0,C.punch],[2.05,C.crash,C.crashIn]],t);
    }
    cinema.fade(0);
    const out=idx>=3;
    // 打完以后你退开半步，让出看他捡帽子的视线
    if(idx===1)act('player',1.95,0,-.62,0,[loop('player','idle_breathing',t)],dt);
    else act('player',1.45,0,-.35,-.8,[loop('player','idle_breathing',t)],dt);
    actors.player?.ch.lookAt(out?null:tip.set(2.3,1.5,-1.6));
    weightsFall(1,idx===4);
    const capOnFloor=()=>{hat.visible=true;hat.position.set(...CAP);hat.rotation.set(.3,3.2,.15);};
    if(idx===1){
      // 靠在秤杆上喘气
      act('dan',.95,0,-1.2,-.4,[loop('dan','look_nervous',t)],dt);
      act('slater',SLATER[0]+.23,.12,-1.12,Math.PI,[['stumble_back',1.39]],dt);
      actors.slater?.ch.setCapVisible?.(false);capOnFloor();
      return C.breath();
    }
    if(idx===2){
      // 丹先溜出去；斯拉特走过去捡起帽子，盯着你看了很久，才转身出门
      const dan=ease(t,0,1.6);
      act('dan',mix(.95,2.9,dan),0,mix(-1.2,-3.6,dan),-.55,[loop('dan','jog',t*1.2)],dt);
      if(actors.dan)actors.dan.ch.object.visible=t<1.6;
      const A=V(2.18,0,-2.0),B=V(CAP[0]+.06,0,CAP[2]-.48),door=V(.28,0,-.96);
      const pick=[.6,5.8],STARE=2.48,OFF=2.86;
      let p=A.clone(),h=3.83,clips;
      if(t<.9){p.lerp(B,ease(t,0,.9));clips=[loop('slater','walk',t*1.1)];h=mix(3.83,Math.PI,ease(t,.6,.9));}
      else if(t<4.2){p.copy(B);h=Math.PI;clips=[['pick_up',mix(pick[0],pick[1],ease(t,.9,4.2))]];}
      else if(t<5.9){p.copy(B);h=mix(Math.PI,STARE,ease(t,4.2,4.8));clips=[loop('slater','idle_breathing',t)];}
      else if(t<6.75){p.copy(B);h=mix(STARE,OFF,ease(t,5.9,6.2));clips=[['angry_walk_off',(t-5.9)*1.2]];}
      else{p.copy(B).addScaledVector(door,(t-6.75)*1.3);h=OFF-Math.PI;clips=[loop('slater','walk',(t-6.75)*1.1)];}
      act('slater',p.x,onDeck(p.x),p.z,h,clips,dt);
      // Raise the brim outside the face first, then match-cut from the
      // grasped cap to the fitted one as he straightens.
      const fitted=3.76,holding=t>2.15&&t<fitted;
      actors.slater?.ch.setCapVisible?.(t>=fitted);
      if(t<=2.15)capOnFloor();
      else if(holding){
        const ik=actors.slater.ik,up=ease(t,3.04,fitted),lift=ease(t,2.15,2.66);
        const point=V(...CAP).lerp(ik.bones.middle_01_r.getWorldPosition(V()),lift)
          .lerp(ik.bones.head.getWorldPosition(V()).add(V(-.068,.245,.066)),up);
        const sweep=Math.sin(Math.PI*up);
        point.z+=.246*sweep;point.y+=.156*sweep;
        const pad=ik.pinchPaper('r',point,V(1,0,0),V(0,1,0),V(p.x-.48,.84,p.z+.22));
        hat.visible=true;hat.position.copy(pad).add(V(.068*lift,-.016,0));
        hat.rotation.set(.3*(1-up),Math.PI,.15*(1-up));
      }
      const eyes=actors.slater.ik.bones.head.getWorldPosition(V());
      const gaze=V(...C.stare()[0]);
      actors.slater.ch.lookAt(t>3.9&&t<5.95?gaze:null);
      if(t<1.38)return C.cap();
      if(t<fitted){
        const centre=hat.position.clone().lerp(eyes,.28);
        const d=camera.aspect<1?1.18:1.55;
        return S(centre.clone().add(V(-.43,.31,.89).multiplyScalar(d)).toArray(),centre.toArray(),.83);
      }
      return t<5.95?C.stare():C.exit();
    }
    // 第 3、4 句：艾尔夫开口，再蹲下把秤砣捡回去，最后一枚在手心里掂
    actors.slater?.ch.setCapVisible?.(true);
    if(idx===3){
      act('hero',.35,0,-1.3,-1.45,[loop('hero','idle_breathing',t)],dt);
      return C.alfTalk();
    }
    const last=weights[2],k=Math.min(1,t/3.6);
    const [lx,,lz]=REST[2];
    act('hero',lx-.48,0,lz+.06,-Math.PI/2,[['pick_up',mix(.6,6.4,k)]],dt);
    const ik=actors.hero.ik;
    const take=ease(k,.12,.33),rise=ease(k,.35,.81);
    const palm=V(lx,.055,lz).lerp(V(lx-.11,1.176,lz+.19),rise);
    palm.y+=Math.sin(t*8)*.026*ease(t,2.8,3.3);
    if(take){
      const wrist=V(lx-.47,.71,lz+.43);
      const pad=ik.brace('r',palm.clone().add(V(0,-.041,0)),V(1,0,0),V(0,-1,0),wrist,take);
      ik.shape('r','handle',.47*take);
      pad.y+=.041;
      if(take===1){last.position.copy(pad);last.rotation.set(0,0,0);}
    }
    return shotOf([[0,C.alfWeights],[2.5,C.alfPalm]],t);
  }
  function paidScene(t,dt){
    act('hero',-.42,0,-1.22,-1.45,[loop('hero','idle_breathing',t+2)],dt);
    if(idx===0){
      cinema.fade(dip(t));
      // 走上前，弯腰把钱拍在秤台上；斯拉特伸手捞过去，数两遍，才松开手
      const step=ease(t,0,.9);
      const px=mix(1.0,1.49,step),pz=mix(-.35,-.5,step);
      const bend=t<.9?0:Math.min(1,(t-.9)/1.3),rise=ease(t,2.6,4.2);
      act('player',px,0,pz,-.1,t<.9?[loop('player','walk',t*1.1)]:t<2.6?[['put_down',mix(2.6,5.3,bend)]]:[['put_down',mix(5.3,8.6,rise)]],dt);
      pinned(t,dt);
      const slap=1.95;
      const cash=V(1.47,.137,-1.08);
      if(t<slap+.34){
        const ik=actors.player.ik;
        const aim=ik.bones.middle_01_r.getWorldPosition(V()).lerp(cash,ease(t,1.1,slap));
        const contact=ik.pinchPaper('r',aim,V(0,0,-1),V(0,1,0),V(1.92,.56,-.42),1-ease(t,slap,slap+.34));
        if(t<slap)cash.copy(contact);
      }
      for(const [i,c] of coins.entries()){
        c.visible=true;c.position.copy(cash).add(V(.003*i,.006*i-.009,(i-1.5)*.032*ease(t,1.78,2.14)));
      }
      if(t>2.7){
        const grab=ease(t,2.7,3.2),lift=ease(t,3.2,3.7),release=ease(t,4.9,5.5);
        const face=actors.slater?.ik.bones.head;
        if(face){
          face.getWorldPosition(target);
          const want=V(1.47,.16,-1.08).lerp(target.add(V(-.28,-.183,-.184)),lift);
          want.y+=Math.sin(Math.max(0,t-3.8)*7)*.015*(1-release);
          if(release>0)act('slater',...SLATER,0,[['pin_down',.3,1-release],['kneel_to_stand',.25,release]],dt);
          const ik=actors.slater.ik;
          const pad=ik.pinchPaper('l',want,V(-1,0,.2),V(0,1,0),V(1.39,.62,-1.58),grab);
          if(grab===1)for(const [i,c] of coins.entries()){
            const count=ease(t,3.64,3.84)*(1-release)*Math.sin(7*t+i*.91);
            c.position.copy(pad).add(V(.009*count,.006*i-.009,.004*i));
          }
        }
      }
      if(t<1.24)return S([.53,.82,-1.23],[1.5,.57,-.76],1.22);
      if(t<2.5){
        const cash=coins[0].position,focus=cash.clone();
        return S(focus.clone().add(V(-.30,.209,mix(-.165,-.077,ease(t,.83,1.66)))).toArray(),focus.toArray(),.36);
      }
      return t<5.13?C.count():C.rise();
    }
    cinema.fade(0);
    for(const c of coins)c.visible=false;
    const standing=idx===1?ease(t,0,1.7):1;
    act('player',1.35,0,-.3,-.5,[loop('player',idx===4?'nod_yes':'idle_breathing',t)],dt);
    if(idx===1){
      act('slater',SLATER[0],.12,mix(SLATER[2],-1.18,standing),mix(0,.25,standing),
        t<1.7?[['kneel_to_stand',mix(.25,2.3,standing)]]:[loop('slater','idle_breathing',t-1.7)],dt);
      act('dan',...DAN,Math.PI/2,[['pinned_struggle',.55]],dt);
      actors.slater.ch.lookAt(actors.player.ch.object.position.clone().setY(1.6));
      return C.rise();
    }
    act('slater',SLATER[0],.12,-1.18,.25,[loop('slater','idle_breathing',t)],dt);
    actors.slater.ch.lookAt(idx===2?null:actors.player.ch.object.position.clone().setY(1.6));
    if(idx===2){
      // 丹从秤台上爬起来，没敢看你，跑了出去
      const up=Math.min(1,t/.86),go=Math.max(0,t-.86);
      const dir=V(.52,0,-.85);
      if(t<.86)act('dan',DAN[0],mix(.21,.12,up),DAN[2],mix(Math.PI/2,-.55,ease(t,.43,.86)),[['pinned_struggle',.55,1-ease(t,0,.35)],['kneel_to_stand',mix(0,2.4,up),ease(t,0,.35)]],dt);
      else{const p=V(DAN[0],0,DAN[2]).addScaledVector(dir,Math.min(3.47,go*1.94));act('dan',p.x,0,p.z,-.55,[loop('dan','jog',go*1.3)],dt);}
      actors.dan.ch.lookAt(null);
      const runner=actors.dan.ch.object.position;
      const z=Math.max(-3.74,runner.z-.13);
      if(go>1.92)actors.dan.ch.object.visible=false;
      // 机位留在秤台和柜台之间，摇向门口，不跟着丹平移到柜台后。
      return S([.87,1.236,-2.36],[runner.x,1.002,z],2.192);
    }
    if(idx===4)return reverse('player',-.43,1.02);
    if(idx===3||idx===5)return reverse('hero',-.56,idx===3?1.31:.93);
    return C.after();
  }
  const lastBeats=new Map();let accent;
  return {scene,camera,ready,restoreGraphics:light.restore,
    get cue(){return cue;},
    enter(name){
      const id=name.replace(/^arrival\//,'');
      if(id===cue)return;
      cue=id;idx=0;age=0;
      // Keep Alf upright from the reply through the hand insert, even on a fast skip from n1.
      if(cue==='n3_help')actors.hero.ch.play('idle',true);
    },
    action(duration, seconds) {
      return clock=beatClock(duration, seconds, () => {age=Math.max(duration,age);this.render(0);});
    },
    line(speaker,text,index){const id=speaker==='hero'?'hero':speaker==='me'?'player':null;
      const leaving={n11_ok:'settle',n11_panel:'indicate',n11_plain:'pocket'};
      accent=id?delivery(lastBeats,id,text,world.film.emotion,voiceOf(speaker,text)?.ms/1000||3,
        index||cue==='n11_ok'?leaving[cue]:null):null;
      clock=null;who=speaker;idx=Math.max(0,index??0);age=0;},
    // 调试：跳到某一场某一句的第几秒（配合 world.paused 定格看机位）
    seek(name,index,seconds){cue=name;idx=index;age=seconds;clock=null;},
    get actors(){return actors;},
    render(dt){
      for(const a of Object.values(actors))resetHands(a.ch);
      age+=clock ? clock.tick(dt) : dt;face.restore();
      for(const a of Object.values(actors)){a.ik.reset();a.ch.object.visible=false;}
      for(const prop of handProps)prop.visible=false;
      let view='repair',cam=null;
      const collect=cue==='collect'||cue==='struck'||cue==='paid';
      light.key.intensity=collect?82:55;
      const memory=cue==='n3_curious'&&idx===1||cue==='n4_receipt';
      if(!collect)cinema.fade(memory?.23*dip(age):cue==='n2'?.4*dip(age):0);
      if(memory){
        view='signature';cam=memoryScene(dt);
      }else if(collect){
        cam=collectScene(dt);
      }else{
        const fixing=cue==='n1',giving=cue==='n6'&&idx>0,helping=cue==='n3_help'&&idx===1;
        const knock=cue==='n9'&&idx===2,closing=cue.startsWith('n11');
        if(giving){
          address('hero',.06,-1.64,Math.PI/2,idx===1?'give':'idle_breathing',dt,.45);
          address('player',-.78,-1.64,-Math.PI/2,'receive',dt,.45);
        }else{
          const look=cue==='n8'?'nod_yes':knock?'point':cue==='n5_joke'?'shake_no':cue==='n9'?'look_over_shoulder':
            'idle_breathing';
          address('hero',.29,-2.11,fixing?-.03:knock?2.16-1.42*ease(age,.08,.56):2.14,look,dt,helping?.14:.57);
          address('player',helping?-.82:-.97,helping?-2.01:-1.30,helping?-.12:-.96,
            cue==='n5'?'look_nervous':'idle_breathing',dt,helping?.08:.36);
        }
        if(fixing){bendOver('hero',.44);reach('hero','r',.22,1.08,-2.48);}
        if(cue==='n2'||cue==='n3_curious'){
          note.visible=true;note.rotation.set(-.38,-.39,.09);
          const pad=actors.player.ik.pinchPaper('l',target.set(-.67,1.18,-1.64),V(.83,0,-.55),V(.43,.5,.75),pole.set(-.56,.94,-1.16),1);
          note.position.set(.079,.014,0).applyQuaternion(note.quaternion).add(pad);
        }
        view=fixing?'threshold':who==='hero'?'alf':'repair';
        if((cue==='n4'||cue==='n3_help')&&idx===1){
          const draw=ease(age,0,.9),press=ease(age,.73,1.38);
          board.visible=cue==='n3_help';board.position.set(-.27,1.08,-2.21);board.rotation.x=.25;
          if(board.visible){
            board.localToWorld(target.set(-.249,-.0195,.089));
            const runner=actors.player.ik;
            runner.brace('r',target,V(.36,0,-1),V(0,-1,0).applyQuaternion(board.quaternion),pole.set(-.44,.88,-1.46));
          }
          const hand=actors.hero.ik;
          const pad=hand.pinchPaper('l',target.set(-.06,1.04+.15*draw,-2.15+.31*draw),
            V(-1,0,0),V(0,.52,.85),pole.set(.53,.87,-1.7),1);
          book.visible=true;book.rotation.set(-.56,-.11,-.19+.17*press);
          book.position.set(-.099,0,0).applyQuaternion(book.quaternion).add(pad);
          if(board.visible){
            book.localToWorld(target.set(-.07-.032*press,.062,.015*(1-press)));
            hand.pinchPaper('r',target,V(-.32,-.88,-.34).normalize(),V(0,.52,.85),pole.set(-.14,.91,-2.22),1);
          }
          const z=corner+.038*(1-press);
          if(Math.abs(paper.getZ(0)-z)>.00001){
            paper.setZ(0,z);paper.needsUpdate=true;book.geometry.computeVertexNormals();
          }
          view='slip';
        }
        if(giving){
          exchange.pose(tally,mid,flow,actors.hero.ch,actors.player.ch,
            actors.hero.ik,actors.player.ik,idx===1?age*1.30:3.2,true);
          if(idx===1)view='tally';
        }
        if(!giving){
          const pull=cue==='n7'&&!idx?Math.sin(Math.PI*ease(age,0,1.23)):0;
          const carrier=actors.player.ch;
          strap.visible=true;strap.rotation.y=carrier.heading;
          const sternum=actors.player.ik.bones.spine_03;
          if(sternum){
            sternum.getWorldPosition(strap.position);
            strap.position.y+=.062+.048*pull;
            strap.translateZ(-.055);
          }else{
            strap.position.copy(carrier.object.position);strap.position.y+=1.41+.048*pull;
          }
          if(cue==='n7'&&!idx){
            strap.localToWorld(target.copy(strapPath.getPointAt(.22)).add(V(.015,0,-.016)));
            actors.player.ik.pinchPaper('r',target,V(-.84,.32,.20).normalize().applyQuaternion(strap.quaternion),V(0,0,-1).applyQuaternion(strap.quaternion),pole.set(-.52,1.03,-1.08),1);
            view='strap';
          }else if(cue==='n8')view=age<.32?'glance':'strap';
        }
        const portrait=world.renderer.domElement.width<world.renderer.domElement.height;
        if(cue==='n2'){
          cam=shotOf([[0,portrayPair(portrait)],
            [1.73,()=>reverse('hero',.42,.97)],[4.3,()=>reverse('player',-.69,1.14)]],age);
        }else if(view==='slip'){
          const detail=book.getWorldPosition(target);
          const centre=detail.clone();
          if(helping)centre.lerp(board.localToWorld(tip.set(-.249,-.0195,.089)),.46);
          cam=S([centre.x+.018,1.56,centre.z+.65],centre.toArray(),helping?.86:.47);
        }else if(giving){
          if(idx===1){
            view='tally';const p=tally.getWorldPosition(target);
            cam=S([p.x-.023,p.y+.17,p.z+.59],[p.x,p.y-.008,p.z],portrait?.59:.70);
          }else cam=reverse('hero',.71,1.09);
        }else if(view==='strap'){
          strap.localToWorld(target.copy(strapPath.getPointAt(.32)));
          const close=cue==='n8';
          // 特写按背带自己的朝向取正面，人侧着身也能看到裂口，不再从侧面看成一根细条。
          const eye=close?strap.localToWorld(strapPath.getPointAt(.32).add(V(.03,.05,-.30))):V(target.x+.54,target.y+.08,target.z-.29);
          cam=S(eye.toArray(),target.toArray(),close?.30:.48);
        }else if(cue==='n8')cam=reverse('hero',.38,.83);
        else if(cue==='n9'){
          if(knock){
            shutter.visible=notice.visible=true;
            const rap=age<.56?Math.abs(Math.cos(age*12))*.05:0;
            const visitor=address('dan',-.89,-2.05,.05,'idle_breathing',dt);
            const pad=visitor.ik.pinchPaper('l',target.set(-.69,.923+rap,-2.417),V(.14,-.67,-.73),V(0,0,1),pole.set(-.42,1.16,-2.19),1);
            coins[0].visible=true;coins[0].position.copy(pad);coins[0].position.y-=.016;coins[0].rotation.x=1.57;
            const hand=actors.hero.ik;
            hand.brace('r',target.set(.05,1.09+.28*ease(age,.19,.76),-2.53),V(-1,0,-.34),V(0,1,0),pole.set(.34,.9,-2.18),ease(age,.1,.54));
            cam=shotOf([[0,S([-.47,1.30,-2.07],[-.69,.99,-2.45],.43)],[.57,S([-.33,1.54,-1.11],[-.20,1.33,-2.46],1.39)]],age);
          }else cam=idx===0?reverse('player',-.65,1.15):reverse('hero',.45,.95);
        }else if(cue==='n10'&&idx===1){
          shutter.visible=notice.visible=true;view='signature';
          cam=S([-.51,1.51,-1.99],notice.position.toArray(),.64);
        }else if(cue==='n5')cam=who==='me'||age>=1.6?reverse('player',-.59,.94):portrayPair(portrait);
        else if(cue==='n5_joke')cam=reverse('hero',.32,1);
        else if(cue==='n3_curious')cam=S([-1.18,1.64,-.90],[.11,1.52,-2.05],portrait?.69:1.52);
        else if(cue==='n3_tease')cam=age<1.32?reverse('player',-.58,1.05):reverse('hero',.37,.96);
        else if(cue==='n4')cam=reverse('hero',.49,1.31);
        else if(cue==='n3_help')cam=reverse('hero',.54,1.2);
        else if(cue==='n7_joke')cam=reverse('hero',.24,.90);
        else if(closing)cam=idx===0?reverse('hero',.60,1.43):portrayPair(portrait);
        else if(!fixing)cam=reverse('hero',.42,1.11);
      }
      const lead=who==='hero'?'hero':who==='埃尔西'?'elsie':who==='斯拉特'?'slater':who==='me'?'player':null;
      for(const [id,a] of Object.entries(actors))if(a.ch.object.visible){
        const partner=actors[id==='player'?(lead&&lead!=='player'?lead:collect?'slater':memory?'elsie':'hero'):'player'];
        if(!partner?.ch.object.visible)continue;
        if(!focusEyes(partner.ch.object,target)){
          target.copy(partner.ch.object.position);target.y+=partner.height*.92;
        }
        if(view==='slip')book.getWorldPosition(target);
        if(view==='tally')tally.getWorldPosition(target);
        if(memory)pen.getWorldPosition(target);
        if(cue==='n9'&&idx===2)notice.getWorldPosition(target);
        if(view==='strap'&&strap.visible)strap.getWorldPosition(target);
        if(id==='hero'&&cue==='n8')target.lerp(strap.getWorldPosition(tip),ease(age,.07,.63));
        face.apply(a.ch,{role:'player',dt,listener:target,emotion:id===lead?world.film.emotion:null,opening:id===lead?(audio.voiceHandle?.opening?.()??0):0});
      }
      set.pose(collect?'door':'entry',age,lead,dt);
      const ratio=world.renderer.domElement.width/Math.max(1,world.renderer.domElement.height);
      if(camera.aspect!==ratio){camera.aspect=ratio;camera.fov=ratio<1?48:39;camera.updateProjectionMatrix();}
      const [eye,to,width]=cam||shots[view];aim.fromArray(to);from.fromArray(eye).sub(aim);
      // Use the live pair's eye midpoint at narrow aspect; a wide desktop
      // establishing shot would put the listener beyond the portrait frame.
      if(!cam&&ratio<1&&['repair','threshold','alf','scale','pull','wide','after'].includes(view)){
        const a=actors[collect?'slater':'hero'],b=actors[collect?'dan':'player'];
        if(a?.ch.object.visible&&b?.ch.object.visible){
          a.ch.object.getWorldPosition(left);b.ch.object.getWorldPosition(right);
          aim.x=(left.x+right.x)*.5;aim.z=(left.z+right.z)*.5;aim.y=collect?.95:.97;
        }
      }
      const fit=(ratio<1?Math.min(width,2.24):width)/(2*Math.tan(T.MathUtils.degToRad(camera.fov/2))*ratio);
      // A reverse among the scale rails cannot back through the
      // scale or through the listener to preserve the landscape width.
      if(collect&&ratio<1){
        if(cue==='collect'&&idx===0&&age<1.6){aim.x-=.21;from.setLength(2.83);}
        if(cue==='collect'&&idx===1)from.set(-2.31,.26,-.563);
        if(cue==='paid'&&idx===2)from.setLength(2.267);
      }else if(from.length()<fit)from.setLength(fit);
      camera.position.copy(from).add(aim);camera.lookAt(aim);camera.updateMatrixWorld();out.copy(aim);
      // A prop insert keeps its own focus even if a voice continues over it.
      if(lead&&(!cam||collect)&&!['slip','tally','strap','signature','weights','wages'].includes(view)){
        if(!(cue==='collect'&&idx===1||cue==='paid'&&!idx||cue==='struck'&&idx===4))focusEyes(actors[lead]?.ch.object,out);
      }
      for(const [id,a] of Object.entries(actors))if(a.ch.object.visible){
        const free=accent?.id===id&&!collect&&!memory&&cue!=='n6'&&!['l','r'].some(s=>a.ik.saved.has(a.ik.bones['upperarm_'+s]));
        finishHands(a.ch,'counter',free?speak(accent,age,audio.voiceHandle?.opening?.()||0,dt):null);
      }
      lens.render(out,dt,true);
    },
    dispose(){closed=true;cinema.clear();face.clear();for(const a of Object.values(actors))a.ch.appearance?.dispose();releaseObject(root);set.dispose();light.dispose();lens.dispose();}
  };
}
