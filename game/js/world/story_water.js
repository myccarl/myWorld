import {joinery} from './street_surfaces.js';
import {current} from './story_current.js';
import {finishProps} from './scene_finishes.js';
import * as T from 'three';
import {V,group,box,cyl,mesh,ring,cord,paint,plane,label,ease,brass,cream,ink,iron,wood} from './story_objects.js';

// Water close-ups use the same local coordinate frame as the other inserts.
// The surface is deformed in place, without a second reflection pass.
export function canalShot(s){
  const {root,kind:k}=s;
  if(k==='lantern'||k==='hook'){
    const post=group(root,0,0,-.088);cyl(post,wood,.037,1.42);
    box(post,wood,.52,.094,.035,0,.2,.05);
    label(post,'TOWPATH     /     BANK  →',.5,.087,'#313e36','#f6dd9f',0,.2,.072).rotation.x=0;
    cord(post,iron,.008,[[0,.127,.016],[.132,.135,.044],[.155,.171,.071],[.164,.11,.08],[.14,.097,.081]]);
    for(let i=0;i<7;i++)cyl(post,i%2?0x866447:0x67452d,.016,.011,.036+.011*i,.131,.025+.003*i).rotation.z=1.5;
    const lamp=group(post,.136,.115,.084);
    ring(lamp,brass,.036,.004,0,-.022,0).rotation.x=0;
    for(const y of [-.055,-.186])cyl(lamp,iron,.064,.021,0,y,0);
    for(const x of [-.052,.052])box(lamp,brass,.005,.14,.006,x,-.12,.021);
    const glass=cyl(lamp,0xffcb69,.045,.112,0,-.121,0);
    glass.material.emissiveIntensity=2.2;
    if(k==='hook')s.aim(.14,.099,.272,.25,.123,-.042,.09);
    else s.aim(.069,.128,.86,.61,.09);
    return u=>{lamp.rotation.z=.21*Math.sin(10*u);glass.material.emissiveIntensity=2+.23*Math.sin(22*u);};
  }
  if(k==='reflections'||k==='sternLights')return nightCanal(s);
  const flow=current(root,s.world.qualityName==='low');
  const boat=group(root),hull=group(boat);
  const hasBoat=['ferry','sink','mast','barge','crates'].includes(k);
  hull.visible=hasBoat;
  if(hasBoat){
    box(hull,iron,.47,.085,.179,0,.027,0);
    for(const z of [-.086,.086])box(hull,wood,.471,.018,.012,0,.075,z);
    box(hull,wood,.013,.26,.013,-.156,.184,0);
    label(hull,'V',.053,.06,'#273332','#e0c5a1',.199,.045,.091).rotation.x=0;
    for(let i=0;i<4;i++){
      const z=-.057+i*.038;
      box(hull,i%2?0xaf7a44:0xc79561,.26,.04,.036,.029,.084,z);
      for(const x of [-.064,.122])box(hull,iron,.006,.003,.036,x,.105,z);
    }
    if(k==='ferry'){
      for(const o of hull.children.slice(5))o.visible=false;
      for(let i=-1;i<=1;i++)box(hull,wood,.03,.01,.17,.135*i,.068,0);
      cyl(hull,brass,.012,.03,-.156,.289,0).material.emissiveIntensity=2;
    }
    for(const dir of [-1,1]){
      const buoy=ring(hull,0x523c29,.027,.008,.141,.029,dir*.102);
      buoy.rotation.x=0;
    }
    const tarp=group(hull,-.101,.114,0);
    box(tarp,0x39463d,.27,.005,.153,.135,0,0);
    if(k==='sink'||k==='ferry')tarp.visible=false;
    boat.userData.tarp=tarp;
  }else if(k==='flood'){
    cyl(root,wood,.067,.5,0,.006,0);
    for(const y of [-.081,.002,.117])cyl(root,iron,.072,.022,0,y,0);
  }else{
    for(const dir of [-1,1])for(let i=0;i<4;i++){
      const plank=box(root,dir<0?iron:wood,.1,.036,1,dir*(.27+i*.107),.133,0);
      plank.rotation.y=.042*Math.sin(i+dir);
    }
    for(const dir of [-1,1]){
      const joist=box(root,iron,.12,.046,.05,dir*.204,.103,-dir*.105);
      joist.rotation.y=dir*.22;
      box(root,wood,.048,.29,.092,dir*.29,.011,-dir*.105);
    }
  }
  if(hasBoat){
    for(const sign of [-1,1]){
      const bow=cyl(hull,iron,.089,.092,sign*.227,.025,0);
      bow.scale.x=.64;
      const rim=cyl(hull,wood,.09,.014,sign*.227,.076,0);rim.scale.x=.64;
      for(const x of [-.202,.202])cyl(hull,iron,.008,.031,x,.096,.047*sign);
      cord(hull,0x987850,.0025,[[-.20,.1,.047*sign],[-.156,.289,0],[.202,.1,.047*sign]]);
      cord(hull,0xad9772,.003,[[-.194,.098,.047*sign],[-.14,.058,.094*sign],[-.073,.022,.095*sign],[.06,.051,.095*sign],[.20,.096,.047*sign]]);
    }
    const bank=group(root,0,-.055,-.78);
    for(let i=0;i<8;i++){
      box(bank,0x423e37,.462,.43,.112,(i-4)*.47,.16,0);
      box(bank,wood,.067,.41,.067,(i-4)*.47,.129,.072);
    }
    s.aim(.114,k==='crates'?.47:.241,.62,.65,.105);
  }else if(k==='gap'){
    for(const sign of [-1,1])for(let i=0;i<6;i++)cyl(root,brass,.009,.012,.268*sign,.156,-.43+i*.163);
    s.aim(.19,.62,.387,.67,.074);
  }else s.aim(.14,.39,.45,.58,.066);
  finishProps(s.world,root,brass,iron,wood);
  return u=>{
    flow(u);
    if(!hasBoat)return;
    if(k==='ferry')boat.position.x=.29*(ease(u)-.5);
    boat.rotation.y=k==='ferry'?.11:k==='crates'?-.12:-.51+ease(u)*1.44;
    boat.rotation.x=.066*Math.sin(14*u);
    boat.position.y=.008*Math.sin(10*u)-(k==='sink' ? .38*ease(u,.15,1):k==='mast' ? .224:0);
    boat.rotation.z=k==='sink' ? .48*ease(u):0;
    if(k==='crates')boat.userData.tarp.rotation.z=2.24*ease(u);
  };
}

export function kiteShot(s){
  const kite=group(s.root);
  const geo=new T.BufferGeometry();
  geo.setAttribute('position',new T.Float32BufferAttribute([0,.31,0,-.23,0,0,0,-.4,0,.23,0,0,0,0,.044],3));
  geo.setIndex([0,1,4,1,2,4,2,3,4,3,0,4]);geo.computeVertexNormals();
  mesh(kite,geo,0xbd3020).material.side=T.DoubleSide;
  box(kite,cream,.008,.71,.009,0,-.045,.043);box(kite,cream,.46,.008,.009,0,0,.043);
  const thread=cord(kite,cream,.002,[[0,0,.04],[0,-.42,.09],[-.10,-1,.21],[-.24,-3,.41]]);
  const ribbons=[];
  for(let i=0;i<7;i++)ribbons.push(box(kite,i%2?cream:0xc73224,.103,.034,.01,0,-.42-.074*i,0));
  const start={kiteUp:0,kiteLift:1,kiteFly:2}[s.kind];
  s.aim(.08,-.51,1.9,1.35,1.83);
  return u=>{
    const f=start+ease(u);
    kite.position.set(.13*Math.sin(f*3),1.37+.68*f,-.44*Math.max(0,f-1));
    kite.rotation.z=.24*Math.sin(f*5);
    thread.scale.y=1+.8*f;
    ribbons.forEach((p,i)=>{p.position.x=.018*i*Math.sin(i*.65-f*8);p.rotation.z=.46*Math.sin(f*7+i);});
    s.look.y=1.47+.64*f;
  };
}

export function animalShot(s){
  const {root,kind:k}=s,hasCat=['blink','lap','tail','peek','eat'].includes(k);
  const bowl=group(root,.046,0,.053);
  bowl.visible=!['blink','tail','peek'].includes(k);
  const bowlGeo=new T.LatheGeometry([[0,0],[.063,0],[.092,.056],[.082,.056],[.057,.011],[0,.011]].map(([r,y])=>new T.Vector2(r,y)),32);
  mesh(bowl,bowlGeo,cream);
  ring(bowl,ink,.087,.004,0,.055,0);
  const water=cyl(bowl,0x639499,.071,.003,0,.029,0);water.visible=['water','lap'].includes(k);
  const pour=cyl(bowl,0x87acae,.005,.34,0,.183,0);pour.visible=k==='water';
  if(k==='food'||k==='eat')for(let i=0;i<23;i++){
    const r=.012*Math.sqrt(i);cyl(bowl,i%2?wood:0x996733,.008,.009,r*Math.cos(i*2.4),.026,r*Math.sin(i*2.4));
  }
  if(k==='bowlName'){
    const tag=label(bowl,s.config.catName,.103,.046,'#f1dda6','#502718',0,-.002,0);tag.rotation.x=Math.PI/2;
  }
  const cat=s.cast.actors.get('cat');
  if(hasCat)s.useActor(cat);
  s.aim(.14,hasCat ? .17:.32,hasCat ? .389:.24,hasCat ? .45:.36,hasCat ? .118:.042,hasCat?-.064:0,hasCat?-.055:0);
  return u=>{
    if(k==='bowlName'){bowl.position.y=.098;bowl.rotation.x=-Math.PI*ease(u,0,.63);}
    if(k==='water'){water.position.y=.013+.02*ease(u);pour.visible=u<.87;}
    if(!hasCat)return;
    const ch=cat.ch,move=k==='eat'||k==='peek',t=ease(u,0,.57);
    ch.object.position.copy(s.at(-.07-(move ? .21*(1-t):0),0,-.096));
    ch.heading=s.heading-2.51;
    ch.play(move&&u<.52?'walk':k==='blink'&&u>.52?'sleep':'idle',true);
    ch.update(s.dt);ch.object.visible=true;
    s.pose.bind(ch);
    const head=s.pose.bones.head;
    if(head){
      s.pose.remember(head);
      if(k==='lap'||k==='eat')head.rotation.x+=.51*t+.065*Math.sin(u*29);
      else head.rotation.y+=.49*Math.sin(u*3.14);
    }
    const tail=s.pose.bones.tail1;
    if(tail&&k==='tail'){s.pose.remember(tail);tail.rotation.y+=.95*Math.sin(8*u);}
  };
}

// Both window views share the same brick quay and reflected warehouse lights.
function nightCanal(s){
  const {root,kind}=s,far=kind==='sternLights';
  // Keep the entire view above the workshop furniture and well below
  // the roof, with a steep angle for the taller phone frame.
  root.position.y+=.62;
  const light=paint((c,w,h)=>{
    c.fillStyle='#13242d';c.fillRect(0,0,w,h);
    for(let i=0;i<1300;i++){
      const x=i*149%w,y=i*43%h;
      const lit=Math.abs(Math.sin(x*.054))>.932;
      c.fillStyle=lit?['#d39b53','#f8db93','#805231'][i%3]:['#344755','#2b353d','#15262f'][i%3];
      c.fillRect(x,y,3+i%11,1+i%3);
    }
  },512,512);
  const surface=mesh(root,new T.PlaneGeometry(5,5,50,50),light);
  surface.rotation.x=-Math.PI/2;
  surface.material.emissiveIntensity=.88;
  const pos=surface.geometry.attributes.position,uv=surface.geometry.attributes.uv;
  const quay=group(root,-.29,0,0),shop=joinery(s.world);
  shop.plank(quay,'wood',0x563225,.74,.15,5,-.37,.024,0);
  for(let i=0;i<18;i++)for(let j=0;j<3;j++)
    shop.plank(quay,'brick',i%2?0x864533:0x713925,.087,.042,.159,-.037,.003+j*.045,(i-9)*.162+(j%2)*.081);
  const rope=cord(quay,0xceb17c,.012,[[.013,.115,-.64],[.015,.042,-.13],[.017,.041,.19],[.018,.11,.73]]);
  const boats=[];
  if(far){
    for(let i=0;i<2;i++){
      const b=group(root);boats.push(b);
      box(b,iron,.108,.043,.48,0,.014,0);
      box(b,0x394953,.089,.056,.335,0,.054,-.02);
      box(b,brass,.012,.08,.012,0,.069,.202);
      const stern=cyl(b,0xff983d,.015,.025,0,.11,.202);
      stern.material.emissiveIntensity=4;
    }
  }
  s.aim(.065,.73,.32,far ? .94:.61,.015,0,far ? .08:-.09);
  return u=>{
    for(let i=0;i<pos.count;i++){
      const x=pos.getX(i),z=pos.getY(i),f=Math.sin(24*x+11*u)*Math.cos(48*z-12*u);
      pos.setZ(i,.004*f);uv.setX(i,.5+x/5+.008*f);
    }
    pos.needsUpdate=uv.needsUpdate=true;
    rope.position.x=.006+.027*(1+Math.sin(13*u));
    boats.forEach((b,i)=>{
      b.position.set(.13+i*.265-.235*ease(u),.005*Math.sin(u*11+i),.13+i*.19-.54*u);
      b.rotation.y=.35-.26*ease(u);
      b.rotation.z=.061*Math.sin(13*u+i);
    });
  };
}
