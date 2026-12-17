import * as T from 'three';
import {focusEyes} from './film.js';

// Metres from a moving subject, in the coordinates of the pay room.
// Keep reverse cameras inside the line of witnesses on narrow screens.
const faces={
  victor:[.4,.01,.95],player:[.82,.03,-.57],joe:[.84,.01,.39],
  elsie:[.88,.02,.58],slater:[-.19,.05,.97],hero:[-.88,.01,-.41]
};
const smooth=T.MathUtils.smoothstep;
export function payDayCoverage(scene,actors){
  const page=scene.getObjectByName('Weigh room blue counterfoil');
  const p=new T.Vector3(),v=new T.Vector3(),a=new T.Vector3();
  function frame(subject,height,x,y,z){
    a.copy(subject);a.y+=height;
    v.copy(a);v.x+=x;v.y+=y;v.z+=z;
  }
  function face(id,size,off=0){
    const body=actors[id];
    if(!focusEyes(body.stage,p))body.bones.head?.getWorldPosition(p);
    const dir=faces[id];
    frame(p,-.072,(dir[0]+off)*size,(dir[1]+.063)*size,(dir[2]-off*.5)*size);
  }
  function joint(id,name,dy,x,y,z){
    const actor=actors[id];
    (actor.bones[name]??actor.stage).getWorldPosition(p);frame(p,dy,x,y,z);
  }
  function detail(offset,ratio){
    page.getWorldPosition(p);
    const d=ratio<1?1.18:.91;
    frame(p,0,-.55*d,.19*d,offset*d);
  }
  return function compose(cue,index,speaker,t,age,ratio,eye,aim,focus,ledgerShot){
    const portrait=ratio<1,d=portrait?1.28:1,push=.086*smooth(t,.1,3.8);
    if(cue==='entry'){
      if(index===0&&age<1.6){
        v.set(portrait?-.56:.12,1.88,portrait?3.43:3.98);
        a.set(-.94,.97,-.63);
      }else joint('player','hand_r',-.049,-.675*d,.099,.063*d);
    }else if(cue==='greet'){
      if(index===2&&t>.68)joint('victor','hand_r',.06,.53,.26,.81);
      else if(index===4&&t>1.3)face('player',1.14*d,.06);
      else face('victor',((index===2?1.79:index===3?1.13:1.40)-push)*d,-.02);
    }else if(cue==='sit'){
      if(index===0&&t>.62){v.set(-1.56,.21,1.79);a.set(-1.84,.086,1.45);}
      else face(index===0?'player':'victor',index===0?1.54:1.04*d);
    }else if(cue==='stand')face(t<.76?'player':'victor',1.16*d);
    else if(cue==='ledger'){
      if(ledgerShot==='smile')face('victor',.84*d,.06);
      else if(speaker==='elsie'&&t>1.16&&t<2.78&&page.visible)detail(.41,ratio);
      else if(!speaker)face(index===0?'joe':'player',1.42*d);
      else if(speaker==='victor'&&index===4&&t>1.15)face('elsie',.92*d);
      else if(speaker==='victor'&&index===3&&t<1.40)face('victor',1.25*d,.19);
      else face(speaker,([1.39,1.19,.95,1.32,1.13][index]||1.14)*d-push,index%2?.06:-.04);
    }else if(cue==='door'){
      if(index===0){actors.slater.stage.getWorldPosition(a);a.y+=1.44;
        v.set(a.x-1.11,1.60,a.z+1.32);}
      else if(index===4){v.set(.25,1.53,-2.16);a.set(.15,.952,-2.63);}
      else face(speaker||'slater',(index===3?.92:1.34)*d-push);
    }else if(cue==='paper'){
      if(index===6&&t>.48&&page.visible)detail(-.56,ratio);
      else face('hero',(index===6?1.68:index===5?1.04:1.23)*d-push,.06);
    }else if(cue==='threat'){
      scene.getObjectByName('Slater stage prop').getWorldPosition(p);
      p.z+=.027;p.x-=.031;
      frame(p,.002,-.493*d,.121*d,-.388*d);
    }else if(cue==='shot'&&index===1&&age<.67){
      scene.getObjectByName('Player stage prop').getWorldPosition(p);
      frame(p,.014,.405*d,.116*d,.538*d);
    }else if(cue==='shot'&&index===1){
      if(t<1.32){
        actors.slater.bones.pelvis.getWorldPosition(a);
        a.y=.90;v.copy(a).add(p.set(-1.11,.402,portrait?3.032:2.331));
      }else{
        a.set(2.46,1.464,-1.94);v.set(2.377,1.493,portrait?.575:-.71);
      }
    }else if(cue==='shot'&&(index===3||index===4)){
      const gun=scene.getObjectByName('Player stage prop');
      gun.getWorldPosition(p);
      actors.hero.bones.hand_r.getWorldPosition(a);a.lerp(p,.5);
      if(index===3){
        a.y+=.205;
        a.set(-.474,1.266,.38);v.copy(a).add(p.set(-.159,.163,portrait?-2.91:-1.84));
      }else v.copy(a).add(p.set(.24,.45,portrait?-1.41:-.775));
    }else if(cue==='gunshot'&&index===0){
      joint('player','spine_03',.04,1.14*d,.133,.48*d);
    }else if(cue==='gunshot'&&index===1){
      joint('player','head',-.034,.626*d,.287,.62*d);
    }else if(cue==='froze'&&index<2)face('hero',1.08*d);
    else if(cue==='gunshot'&&index===3)joint('elsie','hand_r',0,-.44,.38,.48);
    else if(cue==='froze'&&index===3&&page.visible)detail(.62,ratio);
    else if(cue==='froze'&&index===4)joint('hero','head',-.04,1.13,.31,-.34);
    else if(cue==='gunshot'&&index===2)joint('elsie','head',-.08,-.95,.23,-.38);
    else return false;
    focus.copy(a);eye.copy(v);aim.copy(a);
    return true;
  };
}
