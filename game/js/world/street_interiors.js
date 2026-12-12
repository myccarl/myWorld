import {box,group,ring,cyl,cord,brass,cream,wood,iron,label} from './story_objects.js';
import {finishProps} from './scene_finishes.js';
import {focusEyes} from './film.js';

export function backdrop(d,sign){
  const root=d.stall=group(d.world.scene);
  root.position.copy(d.actor.ch.object.position);root.rotation.y=d.actor.ch.heading;
  box(root,0x414639,9,5,.12,0,1.96,.89);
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
      box(door,0x523c2f,.81,2.38,.054,0,1.2,0);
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
    box(room,0x382a1e,1.08,2.28,.074,0,1.14,.68);
    for(const x of [-.46,.46])box(room,wood,.04,2.19,.086,x,1.14,.62);
    cyl(room,brass,.036,.122,.37,1.03,.59).rotation.x=Math.PI/2;
    finishProps(d.world,room,brass,iron,wood);
  }
  if(!['watch','call'].includes(mark))return !!d.stall;
  if(!d.prop){
    const root=d.prop=group(d.world.scene);
    if(mark==='watch'){
      cyl(root,cream,.039,.013);ring(root,brass,.039,.004);
      for(let i=0;i<12;i++){
        const a=i*Math.PI/6;box(root,iron,.002,.001,.005,.03*Math.sin(a),.007,.03*Math.cos(a)).rotation.y=a;
      }
      box(root,iron,.002,.002,.023,0,.008,-.011);
      d.needle=group(root,0,.009,0);box(d.needle,0x872013,.002,.001,.029,0,0,-.013);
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
    }
  }
  const p=d.prop,h=ch.heading;
  p.rotation.set(0,h,0);
  if(mark==='watch'){
    d.needle.rotation.y=-d.age*.5;
    p.position.copy(ch.object.position);p.translateY(1.22);p.translateZ(-.32);
    p.rotation.x=.95;
  }else{
    focusEyes(ch.object,p.position);p.translateX(-.15);p.translateY(-.063);p.translateZ(-.038);
    p.rotation.x=.56;
  }
  d.pole.copy(ch.object.position);d.pole.y+=.99;
  d.pole.addScaledVector(d.side.set(Math.cos(h),0,-Math.sin(h)),-.36);
  if(mark==='call'){
    d.pole.y-=.28;
    ik.solve('l',false,p.localToWorld(d.point.set(-.022,-.042,0)),d.pole);
  }else ik.gripFixture('l',p,d.point.set(-.032,-.022,0),d.pole);
  return true;
}
