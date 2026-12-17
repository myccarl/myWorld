import {joinery} from './street_surfaces.js';
import {box,cyl,ring,group,V,ease,iron,brass,wood} from './story_objects.js';

// Both wrists are in the same frame as the vice. The upper palm follows
// the witness's actual wrist, including the last few centimetres of travel.
export function witnessHands(s){
  const alf=s.cast.actors.get('hero'),peake=s.cast.actors.get('peake');
  s.useActor(alf);
  const a=alf.ch,b=peake.ch;
  s.witness={b,position:b.object.position.clone(),heading:b.heading,visible:b.object.visible,clip:b.cur};
  s.player.object.visible=false;
  const shop=joinery(s.world);
  shop.plank(s.root,'oak',0xc59769,1.26,.085,.67,0,.925,-.66);
  for(const x of [-.49,.49])box(s.root,wood,.081,.9,.45,x,.45,-.66);
  const vice=group(s.root,0,.968,-.58);
  cyl(vice,iron,.103,.057,0,.03,0);
  shop.plank(vice,'iron',0x70858d,.18,.1,.132,0,.086,0);
  for(const z of [-.085,.085]){
    shop.plank(vice,'iron',0x70858d,.201,.068,.042,0,.14,z);
    box(vice,brass,.201,.011,.036,0,.174,z);
  }
  cyl(vice,iron,.024,.20,0,.078,.115).rotation.x=Math.PI/2;
  cyl(vice,brass,.008,.23,0,.078,.195).rotation.z=1.1;
  const release=s.act.release;
  s.aim(.135,.28,.43,release?.475:.616,1.18,-.58);
  return u=>{
    for(const [ch,sign] of [[a,1],[b,-1]]){
      ch.object.visible=true;ch.object.position.copy(s.at(.48*sign,0,-.8));
      ch.heading=s.heading+sign*1.93;
      ch.pose?.([['idle_breathing',u*1.8]]);
      ch.update(0);
    }
    const open=release?ease(u,.26,.88):0,t=release?1-open*.47:ease(u,0,.52);
    s.hand.bind(b);s.pose.bind(a);
    const pt=s.at(-.035,1.191+.164*(1-t),-.579);
    s.hand.solve('r',false,pt,s.at(-.42,1,-.28));
    const wrist=s.hand.bones.hand_r?.getWorldPosition(pt)??pt;
    wrist.y+=.026+.075*open;
    if(open)wrist.lerp(s.at(.34,1.24,-.411),open);
    s.pose.brace('l',wrist,s.at(-1,0,0).sub(s.root.position),V(0,1,0),s.at(.4,.99,-.35));
    const head=s.pose.bones.head;
    if(head){
      s.pose.remember(head);head.rotation.y-=.53*ease(u,.47,.86);head.updateWorldMatrix(false,true);
    }
    if(!release&&u>.74&&s.width!==.91){s.aim(.04,.04,.96,.91,1.53,-.78,.41);s.shot=null;}
    if(u<=.74&&s.width===.91){s.aim(.16,.33,.52,.62,1.17,-.58);s.shot=null;}
  };
}

export function witnessProp(d){
  const {mark,ik,actor:a}=d;
  if(mark==='sill'){
    if(!d.prop){
      const p=d.prop=group(d.world.scene);
      p.position.copy(a.ch.object.position);p.rotation.y=a.ch.heading;
      p.translateY(1.11);p.translateZ(-.47);
      const {plank}=joinery(d.world);
      plank(p,'oak',0xb39271,1.3,.065,.37,0,0,0);
      for(const x of [-.58,0,.58])plank(p,'wood',0xaa8863,.052,1.23,.063,x,.61,.09);
      plank(p,'paint',0xb3ada0,1.23,1.23,.026,0,.64,.14);
      for(const y of [.36,.75,1.2])plank(p,'wood',0x957556,1.23,.041,.044,0,y,.094);
      ring(p,0x423223,.086,.004,-.11,.034,-.04);
      for(let i=0;i<12;i++)cyl(p,0x4c3724,.008,.002,.081*Math.cos(i*3)-.11,.034,.078*Math.sin(i*3)-.035);
    }
    a.ch.object.visible=false;
    return;
  }
  const b=ik.bones;
  if(!b?.middle_01_l)return;
  if(!d.prop){
    const p=d.prop=group(d.world.scene);
    const {dress}=joinery(d.world);
    dress(cyl(p,0x46392e,.104,.079),'cloth',0xb0997e).scale.z=1.12;
    dress(cyl(p,0x332c27,.125,.012,0,-.041,-.028),'cloth',0x81705b).scale.x=.92;
    dress(cyl(p,0x332c27,.103,.022,0,-.022,0),'oak',0x6a4832).scale.z=1.15;
    dress(ring(p,0x715342,.103,.005,0,-.012,0),'cloth',0xebbf8d).scale.z=1.12;
  }
  const p=d.prop;
  p.rotation.set(0,a.ch.heading,0);
  p.position.copy(a.ch.object.position);p.translateY(1.13+.012*Math.sin(6*d.age));p.translateZ(-.279);
  for(const sign of [-1,1]){
    const side=sign<0?'l':'r';
    d.pole.copy(p.position);d.pole.addScaledVector(d.side.set(Math.cos(a.ch.heading),0,-Math.sin(a.ch.heading)),sign*.39);d.pole.y-=.21;
    ik.gripFixture(side,p,d.point.set(sign*.094,-.047,-.021),d.pole);
  }
}
