import {joinery} from './street_surfaces.js';
import {V,box,cyl,ring,group,label,brass,cream,wood,iron,ease} from './story_objects.js';

// Inserts on lines which already have a recording. Like any other story
// action these are sampled in absolute time and can be skipped or restored.
export function recoveryShot(s){
  const {root,kind:k}=s;
  s.aim(.05,.37,.31,.52,.064);
  if(k==='removePage'){
    joinery(s.world).plank(root,'oak',0x885d42,.422,.039,.266,0,.022,0);
    for(const x of [-.099,.099]){
      box(root,cream,.19,.021,.25,x,.047,0);
      label(root,x<0?'6':'8',.15,.036,'#e1d7b1','#2c352e',x,.059,-.091);
    }
    const sheet=group(root);
    box(sheet,cream,.189,.003,.249);
    label(sheet,'TIME BOOK    /    7',.163,.03,'#e6d9bb','#284139',0,.002,-.09);
    for(let i=0;i<12;i++)box(sheet,iron,.15,.0005,.001,0,.0019,-.06+i*.014);
    return u=>{
      const f=ease(u,.12,.87);
      sheet.position.set(.101+.33*f,.063+.13*f,.056*f);sheet.rotation.z=.25*f;
      s.touch(sheet.position.x+.078,sheet.position.y+.025*f,.078+sheet.position.z);
    };
  }
  if(k==='shiftCup'){
    const cup=group(root),napkin=group(root);
    const b=s.cast.actors.get('elsie').ch;
    s.witness={b,position:b.object.position.clone(),heading:b.heading,visible:b.object.visible,clip:b.cur};
    cyl(cup,cream,.048,.095,0,.048,0);cyl(cup,0x623728,.045,.003,0,.096,0);
    ring(cup,cream,.031,.006,.052,.054,.001).rotation.x=0;
    for(let i=0;i<4;i++)box(napkin,0xe6e1d4,.13,.004,.106,0,.004*i,.004*i);
    return u=>{
      const miss=ease(u,0,.23),f=ease(u,.29,.7);
      cup.position.set(-.051+.16*f,0,0);
      napkin.position.set(.028,.004,-.21+.28*ease(u,.62,.97));
      s.touch(-.141,.061,.14-.11*miss+.13*f,'l');
      b.object.visible=true;b.object.position.copy(s.at(.038,-1.045,-.416));b.heading=s.heading+Math.PI;
      b.pose?.([['reach_out',u,.1],['idle_breathing',u,.9]]);b.update(0);s.pose.bind(b);
      const handoff=ease(u,.62,.78);
      const contact=s.pose.pinchPaper('l',s.at(cup.position.x+.077,.059,0),
        s.at(-1,0,0).sub(root.position),V(0,1,0),s.at(.44,.07,-.24),1);
      if(contact){
        root.worldToLocal(contact);
        cup.position.x=contact.x-.077;cup.position.z=contact.z;
      }
      s.pose.brace('r',s.at(.002,.021,napkin.position.z),s.at(0,0,1).sub(root.position),V(0,1,0),s.at(-.34,0,-.36),handoff);
    };
  }
  if(k==='rail'){
    const bar=group(root,.092,.13,0);
    const {plank,dress}=joinery(s.world);
    for(let i=0;i<5;i++){
      const y=-.176-.072*i,z=.56-.265*i;
      plank(root,'brick',0x978e7f,1.6,.083,.261,-.34,y,z,.009,1.57);
      plank(root,'wood',0x7d695b,1.53,.031,.034,-.34,y+.031,z-.111);
    }
    for(let i=0;i<4;i++)ring(bar,brass,.025,.004,0,0,-.268+.018*i).rotation.x=0;
    dress(cyl(bar,0x68401e,.026,.72),'oak',0xa67444).rotation.x=Math.PI/2;
    for(const z of [-.31,.31])cyl(bar,iron,.018,.5,0,-.254,z);
    s.aim(-.28,.26,.38,.54,.11);
    return u=>{
      s.hand.bind(s.player.ch);
      s.hand.gripFixture('r',bar,V(0,.023,.24-.54*ease(u)),s.at(.4,.1,.36));
    };
  }
  const door=group(root);
  for(const x of [-.26,.26])box(root,wood,.04,1.56,.061,x,.25,-.11);
  joinery(s.world).plank(door,'oak',0x915c3b,.5,1.52,.045,-.25,.25,0);
  door.position.set(.25,0,-.11);
  cyl(door,brass,.027,.1,-.402,.14,0).rotation.x=Math.PI/2;
  const envelope=group(root);
  box(envelope,0xc79962,.171,.011,.11);
  label(envelope,'MILLER   /   27',.129,.032,'#c39d64','#493421',0,.006,0);
  envelope.visible=k==='envelope';
  s.aim(-.26,.14,.36,.44,.118,-.02,-.102);
  return u=>{
    door.rotation.y=k==='shut'?-.96*(1-ease(u,0,.68)):-.54*ease(u,0,.3)*(1-ease(u,.65,1));
    if(k==='shut')return;
    const f=ease(u,.13,.61);
    envelope.position.set(-.098+.141*f,.082,-.21+.38*f);
    envelope.visible=u>.23;
    s.touch(envelope.position.x+.07,.093,Math.max(-.057,envelope.position.z+.038));
  };
}
