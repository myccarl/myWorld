import {V,box,group,ring,cyl,cord,brass,cream,wood,iron,label} from './story_objects.js';
import {joinery} from './street_surfaces.js';
import {finishProps} from './scene_finishes.js';
import {focusEyes} from './film.js';

// 反打时镜头朝向敞开的门洞。只在该镜头内搭出门背面、墙裙和挂钩。
export function reverseWall(world,player,police){
  const room=group(world.scene);
  room.position.copy(player.position);room.rotation.y=player.heading;
  room.translateZ(1.02);
  if(!police)return workshopWall(world,room);
  const {plank}=joinery(world);
  plank(room,'paint',0x909681,9,4,.09,0,1.79,0,.01,.37);
  box(room,wood,9,1.18,.07,0,.59,-.068);
  for(let i=-16;i<=16;i++)box(room,0x412c22,.023,1.14,.022,.286*i,.59,-.108);
  for(const y of [.12,1.16,2.52])box(room,wood,9,.067,.16,0,y,-.089);
  for(const x of [-2.4,-1.23,.1,1.5,2.54])box(room,wood,.075,2.9,.082,x,1.48,-.076);
  const door=group(room,.776,0,-.12);
  plank(door,'oak',0x926646,1.03,2.24,.056,0,1.12,0);
  for(const y of [.62,1.66])plank(door,'oak',0x745939,.81,.82,.055,0,y,-.031);
  cyl(door,brass,.039,.096,-.389,1.06,-.071).rotation.x=Math.PI/2;
  label(room,'BIRMINGHAM   •   POLICE',.93,.15,'#2d352e','#ebd9b1',-.56,1.82,-.124).rotation.set(0,Math.PI,0);
  for(const x of [-1.92,-1.67,-1.42]){
    cyl(room,brass,.012,.095,x,1.62,-.13).rotation.x=Math.PI/2;
    cyl(room,brass,.019,.042,x,1.64,-.178);
  }
  finishProps(world,room,brass,iron,wood);
  return room;
}

function workshopWall(world,room){
  const {plank,dress}=joinery(world);
  // Same oak, four-metre UV repeat and scene lighting as the two side walls.
  plank(room,'oak',null,9,4,.09,0,1.79,0,.005,.25);
  for(const y of [.12,1.16,2.52])plank(room,'wood',0x604735,9,.067,.16,0,y,-.089);
  for(const x of [-2.4,-1.23,.1,1.5,2.54])plank(room,'wood',0x543a2c,.075,2.9,.082,x,1.48,-.076);
  const door=group(room,.776,0,-.12);
  plank(door,'oak',0x705038,1.03,2.24,.056,0,1.12,0);
  for(const y of [.62,1.66])plank(door,'oak',0xa48261,.81,.82,.055,0,y,-.031,.016);
  dress(cyl(door,brass,.039,.096,-.389,1.06,-.071),'bronze',brass).rotation.x=Math.PI/2;
  label(room,'CLOCK   REPAIRS',.93,.15,'#2d352e','#ebd9b1',-.56,1.82,-.124).rotation.set(0,Math.PI,0);
  plank(room,'oak',0x8e6950,.93,.133,.056,-1.809,1.62,-.081);
  for(const x of [-2.11,-1.815,-1.52]){
    const hook=group(room,x,1.62,-.11);
    dress(cyl(hook,iron,.043,.013),'iron',0x654737).rotation.x=Math.PI/2;
    dress(cord(hook,brass,.011,[[0,.013,0],[0,-.048,-.034],[0,-.054,-.10],[0,-.013,-.13]]),'bronze',brass);
    dress(cyl(hook,brass,.017,.024,0,-.01,-.13),'bronze',brass);
  }
  return room;
}

export function backdrop(d,sign){
  const root=d.stall=group(d.world.scene);
  root.position.copy(d.actor.ch.object.position);root.rotation.y=d.actor.ch.heading;
  joinery(d.world).plank(root,'paint',0x9ca489,9,5,.12,0,1.96,.89,.006,.37);
  for(const x of [-1.25,1.25])box(root,wood,.087,3.8,.12,x,1.78,.76);
  for(const y of [.34,1.09,2.4])box(root,wood,5,.067,.096,0,y,.76);
  label(root,sign,.78,.156,'#222822','#e7d5a5',.7,1.93,.77).rotation.set(0,Math.PI,0);
  return root;
}

export function stationProps(d){
  const {actor:a,ik,mark}=d,ch=a.ch;
  if(a.id==='lawson'&&!d.stall){
    const room=backdrop(d,'BIRMINGHAM   •   POLICE');
    const stove=group(room,-.61,0,.42);
    cyl(stove,iron,.22,1,0,.52,0);
    cyl(stove,iron,.072,2.7,0,2.35,0);
    for(const y of [.12,.78,1.01])cyl(stove,brass,.23,.031,0,y,0);
    for(let i=-2;i<=2;i++)box(stove,0xe37227,.018,.11,.015,.045*i,.56,-.213).material.emissiveIntensity=1.5;
    box(room,wood,1.77,.05,.62,0,.94,-.55);
    for(const x of [-.71,.71])box(room,wood,.1,.91,.36,x,.46,-.55);
    const bottle=group(room,.25,.965,-.5);
    cyl(bottle,0x42321e,.049,.17,0,.085,0);cyl(bottle,0x473c2a,.019,.082,0,.20,0);
    cyl(bottle,cream,.05,.09,0,.082,0);
    for(const x of [-.085,.11])cyl(room,0xbb9961,.043,.095,x,1.013,-.6);
    finishProps(d.world,room,brass,iron,wood);
  }
  if(mark==='knock'){
    if(!d.stall){
      const door=d.stall=group(d.world.scene);
      for(const x of [-.42,.42])box(door,wood,.041,2.4,.046,x,1.22,0);
      const {plank}=joinery(d.world);
      plank(door,'paint',0x93654a,.81,2.38,.054,0,1.2,0);
      for(const y of [.62,1.66])plank(door,'oak',0x835336,.64,.91,.023,0,y,.038);
      label(door,'27',.16,.093,'#704e28','#f8dea0',-.24,1.62,.029).rotation.x=0;
      cyl(door,brass,.037,.13,.29,1.02,0).rotation.x=Math.PI/2;
      finishProps(d.world,door,brass,iron,wood);
      door.position.copy(ch.object.position);door.rotation.y=ch.heading;
      door.translateX(.26);door.translateZ(-.46);
    }
    const p=d.stall;
    ik.gripFixture('r',p,d.point.set(.04,1.45,.055+.09*Math.sin(Math.min(d.age,1.5)*8)**2),p.localToWorld(d.pole.set(.15,1.03,.21)));
    return true;
  }
  if(mark==='door'&&!d.stall){
    const room=backdrop(d,'VALE    /    TRANSPORT');
    const {plank}=joinery(d.world);
    plank(room,'oak',0x705238,1.08,2.28,.074,0,1.14,.68);
    for(const y of [.612,1.658])plank(room,'oak',0x96623e,.67,.91,.024,0,y,.63);
    for(const x of [-.46,.46])box(room,wood,.04,2.19,.086,x,1.14,.62);
    cyl(room,brass,.036,.122,.37,1.03,.59).rotation.x=Math.PI/2;
    finishProps(d.world,room,brass,iron,wood);
  }
  if(!['watch','call'].includes(mark))return !!d.stall;
  if(!d.prop){
    const root=d.prop=group(d.world.scene);
    if(mark==='watch'){
      d.cuff=group(root);
      cyl(d.cuff,0x615749,.049,.087);
      cyl(d.cuff,0x8e8473,.043,.012,0,-.046,0);
      cyl(root,brass,.049,.016);cyl(root,cream,.044,.004,0,.009,0);
      ring(root,brass,.047,.004,0,.011,0);
      cyl(root,brass,.006,.014,0,0,-.053).rotation.x=Math.PI/2;
      ring(root,brass,.011,.002,0,0,-.066);
      for(let i=0;i<12;i++){
        const a=i*Math.PI/6;box(root,iron,.0028,.001,i%3?.006:.01,.036*Math.sin(a),.012,.036*Math.cos(a)).rotation.y=a;
      }
      box(root,iron,.004,.002,.024,-.009,.013,-.007).rotation.y=.93;
      d.needle=group(root,0,.015,0);box(d.needle,0x872013,.002,.001,.029,0,0,-.013);
      cord(root,brass,.0018,[[0,0,.04],[.03,-.065,.047],[.07,-.108,.089],[.128,0,.22]]);
    }else{
      const room=backdrop(d,d.scene.id==='s07_station'?'GATE   /   2':'MARTHA   /   PROVISIONS');
      for(const y of [1.01,1.56]){
        box(room,wood,2.4,.051,.23,0,y,.57);
        for(let i=-4;i<5;i++)cyl(room,i%2?0x80552f:0x435147,.058,.17,i*.19,y+.112,.57);
      }
      cyl(root,iron,.017,.19);
      for(const y of [-.094,.094]){
        cyl(root,brass,.028,.05,.018,y,0).rotation.z=Math.PI/2;
        cyl(root,iron,.046,.023,.05,y,0).rotation.z=Math.PI/2;
      }
      cord(root,iron,.004,[[0,-.107,0],[.01,-.33,0],[.086,-.56,.04],[.31,-.85,.03]]);
      finishProps(d.world,room,brass,iron,wood);
    }
  }
  const p=d.prop,h=ch.heading;
  p.rotation.set(0,h,0);
  if(mark==='watch'){
    d.needle.rotation.y=-.92-d.age*.105;
    p.position.copy(ch.object.position);p.translateY(1.22);p.translateZ(-.32);
    p.rotateX(-1.06);
  }else{
    focusEyes(ch.object,p.position);p.translateX(-.15);p.translateY(-.063);p.translateZ(-.038);
    p.rotation.x=.56;
  }
  d.pole.copy(ch.object.position);d.pole.y+=.99;
  d.pole.addScaledVector(d.side.set(Math.cos(h),0,-Math.sin(h)),-.36);
  if(mark==='call'){
    d.pole.y-=.28;
    ik.solve('l',false,p.localToWorld(d.point.set(-.022,-.042,0)),d.pole);
  }else{
    d.pole.copy(ch.object.localToWorld(V(-.409,.85,-.094)));
    const q=p.getWorldQuaternion(p.quaternion.clone());
    ik.gripBar('l',p.localToWorld(d.point.set(-.035,-.01,.018)),
      V(.57,.74,.05).applyQuaternion(q),V(.11,0,.94).applyQuaternion(q),d.pole);
    const wrist=p.worldToLocal(ik.bones.hand_l.getWorldPosition(d.point));
    const axis=p.worldToLocal(ik.bones.lowerarm_l.getWorldPosition(d.axis)).sub(wrist).normalize();
    const knuckle=p.worldToLocal(ik.bones.middle_01_l.getWorldPosition(d.pole));
    axis.lerp(knuckle.sub(wrist).normalize().negate(),.53).normalize();
    d.cuff.position.copy(wrist).addScaledVector(axis,.016);
    d.cuff.quaternion.setFromUnitVectors(V(0,1,0),axis);
  }
  return true;
}
