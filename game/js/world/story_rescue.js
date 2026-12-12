import {V,box,cyl,group,brass,cream,wood,iron,ease} from './story_objects.js';
import {finishProps} from './scene_finishes.js';

export function quayProps(d){
  const {mark,actor:a,ik}=d,ch=a.ch;
  const mast=d.key==='barge'&&(a.id==='carver'||a.id==='slater');
  if(!mast&&!['boat','shoe','bell'].includes(mark))return false;
  if(!d.stall){
    const deck=d.stall=group(d.world.scene);
    deck.position.copy(ch.object.position);deck.rotation.y=ch.heading;
    if(mark==='bell'){
      box(deck,wood,1.32,.08,.54,0,1.01,-.446);
      cyl(deck,iron,.087,.026,.186,1.062,-.344);
      cyl(deck,brass,.068,.066,.186,1.107,-.344);
      cyl(deck,iron,.015,.04,.186,1.146,-.344);
      box(deck,0xb79861,.174,.011,.109,-.195,1.061,-.407);
      box(deck,cream,.119,.003,.026,-.195,1.069,-.393);
    }else{
      for(let i=0;i<8;i++)box(deck,wood,1.77,.044,.155,0,-.021,i*.16-.244);
      if(mark!=='shoe'){
        box(deck,iron,1.8,.22,.07,0,.11,-.35);
        cyl(deck,wood,mast?.064:.024,2.4,.225,1.14,-.27);
        if(mast)for(let i=0;i<8;i++)cyl(deck,i%2?0xa28559:0x755b37,.071,.013,.225,.71+.014*i,-.27);
      }
    }
    finishProps(d.world,deck,brass,iron,wood);
  }
  const deck=d.stall;
  if(mark==='bell'){
    ik.brace('r',deck.localToWorld(d.point.set(.186,1.167,-.344)),d.axis.set(-Math.sin(ch.heading),0,-Math.cos(ch.heading)),d.side.set(0,1,0),deck.localToWorld(d.pole.set(.37,.95,-.04)));
    ik.gripFixture('l',deck,d.point.set(-.204,1.07,-.346),deck.localToWorld(d.pole.set(-.42,.97,0)));
  }else if(mark!=='shoe'){
    ik.gripFixture('r',deck,d.point.set(.225,1.34+.035*Math.sin(d.age*4),-.241),deck.localToWorld(d.pole.set(.46,1.05,0)));
    if(mast)ik.gripFixture('l',deck,d.point.set(.167,1.11,-.246),deck.localToWorld(d.pole.set(-.34,.98,0)));
  }
  return true;
}

export function rescueShot(s,ch){
  const line=s.kind==='rescue',grip=group(s.root);
  const links=Array.from({length:18},()=>cyl(grip,0xb89564,.014,1));
  grip.visible=line;
  const up=V(0,1,0),prior=V(),next=V(),axis=V();
  s.aim(line?2.54:.67,.26,.18,line?2.99:.84,1.2,line?-1.14:-.48);
  ch.object.visible=true;
  return u=>{
    const meet=ease(u,.01,.46),pull=ease(u,.62,.97);
    const distance=line?2.36-1.42*pull:1.04-.23*ease(u);
    ch.object.position.copy(s.at(0,0,-distance));ch.heading=s.heading+Math.PI;
    ch.pose?.([['idle_breathing',u*2,.51],['give',u,.49]]);ch.update(0);
    s.hand.bind(s.player.ch);s.pose.bind(ch);
    if(!line){
      const cross=s.at(.094,1.23+.07*meet,-distance+.39);
      s.pose.solve('l',false,cross,s.at(.39,.91,-distance+.14));
      const wrist=s.pose.bones.hand_l?.getWorldPosition(cross)??cross;
      const along=s.at(0,0,-1).sub(s.root.position);
      wrist.y+=.037;
      s.hand.brace('r',wrist,along,up,s.at(.31,.9,0),meet);
      return;
    }
    const arc=Math.sin(3*Math.PI*Math.min(1,u/.63))**2;
    const cast=u<.63?arc:0;
    const hand=s.at(.162,1.05+.43*cast,-.28-.185*cast);
    s.hand.solve('r',false,hand,s.at(.42,.91,.01));
    s.pose.solve('l',false,s.at(.137,1.22,-distance+.38),s.at(.41,1,-distance+.05));
    const a=s.root.worldToLocal(s.hand.bones.middle_01_r?.getWorldPosition(hand)??hand);
    const b=s.pose.bones.middle_01_l?.getWorldPosition(V());
    const end=b?s.root.worldToLocal(b):V(.15,1.23,-distance+.38);
    const reach=u<.42?.28+.48*cast:.33+.67*ease(u,.42,.55);
    end.lerp(a,1-reach);
    prior.copy(a);
    for(let i=0;i<links.length;i++){
      const segment=links[i],f=(i+1)/links.length;
      next.copy(a).lerp(end,f);
      next.y+=(.38*cast-.21+.17*pull)*Math.sin(f*Math.PI)-.69*f*f*(1-ease(u,.42,.55))*(1-cast);
      segment.position.copy(prior).lerp(next,.5);
      segment.scale.y=axis.subVectors(next,prior).length()+.004;
      segment.quaternion.setFromUnitVectors(up,axis.normalize());
      prior.copy(next);
    }
  };
}
