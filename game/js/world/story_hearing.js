import {box,group,ring,cyl,brass,cream,wood,iron,label,ease} from './story_objects.js';
import {backdrop} from './street_interiors.js';
import {finishProps} from './scene_finishes.js';

function seatedChair(root){
  const c=group(root,0,0,.033);
  box(c,wood,.452,.044,.414,0,.431,0);
  for(const x of [-.19,.19]){
    box(c,wood,.04,.45,.04,x,.218,-.16);
    box(c,wood,.04,1.05,.04,x,.527,.19);
  }
  for(const y of [.72,.93])box(c,wood,.41,.109,.033,0,y,.19);
  return c;
}
function setPartner(d,id,where,x,z,turn){
  const a=d.cast.actors.get(id),ch=a.ch;
  if(!d.origins.has(a))d.origins.set(a,{at:ch.object.position.clone(),heading:ch.heading,visible:ch.object.visible,clip:ch.cur,entry:a.entry});
  a.onStage=ch.object.visible=true;
  ch.object.position.copy(where.localToWorld(d.point.set(x,0,z)));ch.heading=where.rotation.y+turn;
  ch.pose?.([['idle_breathing',d.age%4]]);ch.update(0);d.otherHand.bind(ch);
  return a;
}
export function hearingProps(d){
  const {mark,actor:a,key,age:t}=d,ch=a.ch;
  const hall=!['reckon','v_sign','v_police','v_kill'].includes(key);
  if(mark==='me')return;
  const seat=a.id==='victor'&&hall;
  if(!d.stall){
    const room=backdrop(d,hall?'EAST LOCK    /    HEARING':'EAST LOCK    /    STAIRS');
    if(seat||mark==='chair'||mark==='stand')d.chair=seatedChair(room);
    if(hall&&mark!=='chair'&&mark!=='me'){
      const desk=group(room,0,.746,-.56);
      box(desk,wood,2.4,.065,.593);
      for(const x of [-.92,.92])box(desk,wood,.074,.73,.47,x,-.381,0);
      box(desk,0x243b30,1.12,.011,.44,0,.037,0);
      box(desk,cream,.247,.006,.32,.067,.046,0);
      label(desk,seat?'BAIL    /    V. VALE':'GREY LOCK',.20,.041,'#e3d6b1','#36433b',.067,.05,-.10);
      cyl(desk,iron,.043,.076,-.26,.084,0);
      cyl(desk,brass,.036,.014,-.26,.127,0);
    }
    if(mark==='chair'){
      d.chair.position.x=.42;d.chair.position.z=-.49;
    }
    if(mark==='cuffs'){
      d.prop=group(d.world.scene);d.prop.position.copy(room.position);d.prop.rotation.y=room.rotation.y;d.prop.translateY(1.097);d.prop.translateZ(-.452);
      for(const x of [-.072,.072])ring(d.prop,brass,.041,.007,x,0,0).rotation.x=.1;
      box(d.prop,iron,.071,.015,.017);
    }
    finishProps(d.world,room,brass,iron,wood);
  }
  if(seat||mark==='stand'){
    const f=mark==='stand'?ease(t,0,.86):0;
    ch.pose?.([['sit',t%3,.64*(1-f)],['seated_wait',t%4,.36*(1-f)],['idle_breathing',t,f]]);
    ch.update(0);
    d.chair.position.z=.036+.28*f;
    if(mark==='stand'){
      ch.heading+=1.55*ease(t,.6,1.38);
      ch.object.position.addScaledVector(d.axis.set(-Math.sin(ch.heading),0,-Math.cos(ch.heading)),.72*ease(t,1.05,2.09));
    }else{
      d.ik.brace('r',d.stall.localToWorld(d.point.set(.14,.806,-.393)),d.axis.set(-Math.sin(ch.heading),0,-Math.cos(ch.heading)),d.side.set(0,1,0),d.stall.localToWorld(d.pole.set(.37,.84,.025)));
    }
    if(mark==='seated')setPartner(d,'lawson',d.stall,-.76,.38,-.58);
  }
  if(mark==='chair'){
    d.chair.position.z=-.491+.18*ease(t,.18,1.37);
    d.ik.gripFixture('r',d.chair,d.point.set(-.096,.98,.18),d.stall.localToWorld(d.pole.set(.44,.94,-.01)));
  }
  if(mark==='cuffs'){
    setPartner(d,'victor',d.stall,0,-.87,Math.PI);
    for(const sign of [-1,1]){
      const wrist=d.prop.localToWorld(d.point.set(sign*.072,0,0));
      d.otherHand.solve(sign>0?'l':'r',false,wrist,d.stall.localToWorld(d.pole.set(sign*.31,.91,-.76)));
      d.ik.gripFixture(sign>0?'r':'l',d.prop,d.point.set(sign*.108,.012,.02),d.stall.localToWorld(d.pole.set(sign*.31,1,-.04)));
    }
  }
}

// One enclosure per hearing, including the reverse angles and the hand
// inserts. The skyline shot at the start of the broadcast remains outside.
export function hearingRoom(d){
  const room=group(d.world.scene);
  room.position.copy(d.player.position);
  box(room,wood,11,.073,11,0,-.021,0);
  box(room,0x42372f,11,.06,11,0,3.54,0);
  for(let i=0;i<4;i++){
    const wall=group(room);wall.rotation.y=i*Math.PI*.5;
    box(wall,0x3f4339,10.38,4,.083,0,1.66,5.1);
    for(const y of [.23,1.13,3.12])box(wall,wood,10.29,.062,.141,0,y,5.01);
    for(const x of [-4,-2,0,2,4])box(wall,wood,.11,3.7,.105,x,1.78,4.96);
    for(const x of [-3,1]){
      const pane=box(wall,0x7d8b94,1.45,1.55,.064,x,2.1,4.97);
      pane.material.emissiveIntensity=.33;
      for(const off of [-.7,0,.7])box(wall,iron,.043,1.62,.08,x+off,2.1,4.929);
      box(wall,iron,1.45,.055,.08,x,2.07,4.92);
    }
    const bench=group(wall,0,0,3.53);
    box(bench,wood,4.92,.082,.39,0,.45,0);
    for(const x of [-2,0,2])box(bench,wood,.09,.43,.34,x,.215,0);
  }
  finishProps(d.world,room,brass,iron,wood);
  return room;
}
