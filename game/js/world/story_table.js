import {followGrip} from './story_hands.js';
import * as T from 'three';
import {V,box,cyl,mesh,group,cord,ring,plane,paint,label,shadow,ease,brass,cream,ink,iron,wood} from './story_objects.js';

export function teaService(root,k){
  const tea=k==='tea'||k==='cup';
  const cup=group(root,.067,0,.026),jug=group(root,-.105,0,-.045);
  shadow(root,.46,.28);
  if(tea){
    box(root,cream,.184,.003,.18,.067,.002,.026).rotation.y=-.17;
    cyl(root,0xf4deae,.08,.008,.067,.008,.026);
    ring(root,brass,.072,.002,.067,.013,.026);
    ring(cup,cream,.029,.006,.054,.052,0).rotation.x=0;
    mesh(jug,new T.SphereGeometry(.074,20,14),0x526561,0,.076,0);
    cyl(jug,brass,.042,.011,0,.138,0);cyl(jug,ink,.012,.02,0,.152,0);
    cord(jug,0x657d77,.012,[[.048,.068,0],[.088,.09,0],[.113,.141,0]]);
    ring(jug,brass,.046,.006,-.077,.074,0).rotation.x=0;
  }else{
    cyl(jug,0x4a3922,.043,.144,0,.072,0);
    cyl(jug,0x34372c,.016,.092,0,.176,0);
    cyl(jug,cream,.044,.075,0,.072,0);
    label(jug,'MALT',.06,.029,'#dcc18d','#4b231e',0,.073,.045).rotation.x=0;
  }
  const porcelain=tea?0xf8e8c8:0xb9b59c;
  mesh(cup,new T.CylinderGeometry(.052,.031,.083,28,1,true),porcelain,0,.055,0).material.side=T.DoubleSide;
  ring(cup,brass,.052,.002,0,.096,0);
  const drink=cyl(cup,0x8c4719,.049,.004,0,.076,0);
  const stream=cyl(root,0xc17a42,.003,1);
  return {root,cup,jug,drink,stream};
}

export function teaShot(s){
  const {root,kind:k}=s;
  const tea=k==='tea'||k==='cup',back=k==='returnDrink',still=k==='whisky'||k==='cup';
  const {cup,jug,drink,stream}=s.service??teaService(root,k);
  s.aim(.085,.24,.41,.42,.113);
  const lip=back?V(-.05,.096,0):tea?V(.113,.141,0):V(0,.222,0);
  const gripLocal=back?V(.04,.053,.025):V(-.035,.10,.018);
  const grip=V(),end=V(),axis=V(),mouth=V();
  function take(prop,side,x,y,w=1){
    const ik=s.hand;
    ik.bind(s.actor?.ch??s.player.ch);
    const q=prop.getWorldQuaternion(new T.Quaternion());
    const local=V(x,y,0),pole=s.at(side==='r'?.39:-.39,-.06,.31);
    const reached=ik.gripBar(side,prop.localToWorld(local.clone()),V(0,0,-1).applyQuaternion(q),
      V(0,1,0).applyQuaternion(q),pole,s.gripUp,w,.008);
    if(w===1)followGrip(prop,local,reached);
  }
  s.tracking=s.sips;
  return u=>{
    const time=u;
    if(s.sips)u=Math.min(1,u/.39);
    const f=still?0:ease(u,0,.35)*(1-ease(u,.68,1)),fill=ease(u,.33,.72);
    if(back){
      cup.position.set(.067-.116*f,.248*f,.026-.071*f);cup.rotation.z=1.79*f;
    }else{
      jug.rotation.z=-(tea ? .93:1.88)*f;jug.position.y=f*(tea ? .181:.246);
      jug.position.x=-.105-(tea ? .004:.037)*f;jug.position.z=-.045+.071*f;
    }
    if(k==='tea')take(jug,'l',-.122,.074,s.sips?1-ease(time,.39,.49):1);
    const level=still ? .83:back?1-fill:fill;
    drink.position.y=.018+level*.066;drink.scale.setScalar(.66+.34*level);
    stream.visible=!still&&u>.30&&u<.72;
    const start=(back?cup:jug).localToWorld(stream.position.copy(lip));
    root.worldToLocal(start);
    end.copy(back?jug.position:cup.position);
    end.y+=back ? .222:drink.position.y;
    stream.scale.y=end.distanceTo(start);
    stream.quaternion.setFromUnitVectors(T.Object3D.DEFAULT_UP,axis.copy(start).sub(end).normalize());
    stream.position.lerp(end,.5);
    if(!still&&!tea){
      grip.copy(gripLocal);
      root.worldToLocal((back?cup:jug).localToWorld(grip));
      s.touch(grip.x,grip.y,grip.z,back?'r':'l');
    }
    if(s.sips){
      const rise=ease(time,.4,.58)*(1-ease(time,.86,1));
      const ch=s.player.ch;s.hand.bind(ch);
      const head=s.hand.bones.head;
      if(head){
        root.worldToLocal(head.getWorldPosition(mouth));
        mouth.z-=.175;mouth.y-=.080;mouth.x+=.019;
        const sip=Math.sin(Math.PI*3*ease(time,.55,.89))**2;
        cup.position.set(.067,0,.026).lerp(mouth,rise);
        cup.rotation.x=(.22+.32*sip)*rise;
        if(time>.31)take(cup,'r',.083,.052,ease(time,.31,.405));
        if(time>.39){
          s.look.set(0,.113,0).lerp(mouth,rise);
          s.width=.46;s.offset.set(-.74,.146,-.09-.16*rise);s.look.y+=.078*rise;
        }else{s.look.set(0,.113,0);s.offset.set(.085,.24,.41);}
      }
    }
    if(k==='cup'){
      cup.position.set(.067,0,.026);
      take(cup,'r',.083,.052);
      s.hand.brace('l',cup.localToWorld(V(-.044,.041,0)),V(0,0,-1).applyQuaternion(root.quaternion),
        V(-1,0,0).applyQuaternion(root.quaternion),s.at(-.34,-.16,.33));
    }
  };
}

function packet(root,x,z){
  const p=group(root,x,0,z);
  box(p,0xb59159,.168,.011,.106,0,.006,0);
  box(p,0xdbc38b,.157,.003,.038,0,.012,-.029);
  label(p,'WAGES',.084,.03,'#c6a265','#50361c',0,.013,.012);
  return p;
}
export function voteShot(s){
  const {root,kind:k}=s;
  shadow(root,.52,.33);
  s.aim(.036,.4,.275,.48,.046);
  if(k==='vote'||k==='coins'){
    const voting=k==='vote',n=voting?27:8;
    if(voting){cyl(root,iron,.172,.028,0,.016,0);ring(root,brass,.168,.008,0,.032,0);}
    const tags=Array.from({length:n},(_,i)=>{
      const p=group(root);cyl(p,i%2?brass:0xc2b99a,.023,.006);ring(p,0x805930,.019,.001,0,.003,0);
      if(voting)cyl(p,ink,.004,.001,0,.003,.011);
      return p;
    });
    return u=>tags.forEach((p,i)=>{
      const t=(n+2)*u-i,r=.026*Math.sqrt(i+.4),a=i*2.4;
      p.visible=t>=0;
      const fall=1-ease(t,0,2);
      p.position.set(Math.sin(a)*r,(voting ? .034:.005)+.29*fall,Math.cos(a)*r);
      p.rotation.x=fall*1.6;
    });
  }
  if(k==='signal'){
    box(root,iron,.32,.073,.158,0,.037,0);
    const bulb=cyl(root,brass,.048,.045,-.063,.09,0);ring(root,brass,.06,.008,-.063,.076,0);
    const plug=cyl(root,brass,.023,.081,.093,.135,0);
    cord(root,ink,.009,[[.093,.165,0],[.14,.19,0],[.23,.05,-.13]]);
    return u=>{
      plug.position.y=.19-.073*ease(u,0,.46);
      s.touch(.093+.20*ease(u,.47,.86),plug.position.y+.014,.008);
      bulb.material.emissive.setHex(u>.49?0xfff6cf:0xe32b12);
      bulb.material.emissiveIntensity=u>.49?2.3:.9;
    };
  }
  if(k==='keys'){
    const p=group(root);ring(p,brass,.04,.004);
    for(const a of [-.3,.52]){
      const key=group(p,.009,.005,.033);key.rotation.y=a;
      ring(key,brass,.017,.004);box(key,brass,.009,.007,.084,0,0,.054);box(key,brass,.024,.009,.016,.009,0,.086);
    }
    return u=>{p.position.set(0,.01+.14*(1-ease(u,0,.46)),-.04);p.rotation.y=-ease(u,0,.65);s.touch(.03+.22*ease(u,.5,.9),p.position.y+.006,-.04);};
  }
  if(k==='stamp'||k==='sealCase'){
    const stamp=group(root);
    cyl(stamp,brass,.036,.022,0,.012,0);cyl(stamp,wood,.014,.078,0,.054,0);
    mesh(stamp,new T.SphereGeometry(.023,18,12),wood,0,.094,0);
    if(k==='sealCase'){
      box(root,0x44291d,.128,.03,.149,-.048,.016,0);
      box(root,0x702c28,.103,.005,.126,-.048,.032,0);
      box(root,wood,.126,.014,.15,-.048,.1,-.078).rotation.x=1.45;
    }
    const mark=cord(root,0x261509,.002,[[.068,.002,.076],[.08,.002,.089],[.108,.002,.06]]);
    mark.visible=k==='stamp';
    return u=>{
      stamp.position.set(-.05+(k==='stamp'?0:.164*ease(u,0,.63)),.036+.15*(k==='stamp'?1-ease(u,0,.4):Math.sin(Math.PI*ease(u,0,.6)))-.035*ease(u,.47,.74),0);
      mark.scale.x=1-ease(u,.54,.73);
      if(k==='stamp')s.touch(.03+.16*ease(u,.41,.92),.016,.079);
    };
  }
  const pile=[packet(root,-.092,-.041),packet(root,.091,-.04),packet(root,0,.026)];
  pile[2].position.y=.016;
  if(k==='lace')cord(pile[2],0xefe6cd,.004,[[-.055,.019,0],[.025,.022,.023],[.041,.019,-.015],[-.015,.02,-.027],[.084,.019,.02]]);
  return u=>pile.forEach((p,i)=>{
    const f=ease(u*1.6-i*.3);
    if(k==='flip'){p.rotation.x=Math.PI*f;p.position.y=.025+.08*Math.sin(f*Math.PI);}
    else if(k==='packets'){
      p.position.x=[-.092,.091,0][i]-.09*f;
      if(i===2)s.touch(p.position.x+.06,.04,.063);
    }
    else if(i===2){p.position.z=.026+.06*f;p.position.y=.02+(k==='lace' ? .094*f:0);s.touch(.08,p.position.y+.02,p.position.z);}
  });
}

export function keysShot(s){
  const {root,kind:k}=s;
  s.aim(.037,.39,.357,.47,.084);
  shadow(root,.55,.37);
  if(k==='clock'){
    const p=group(root);box(p,wood,.19,.04,.29,0,.022,0);
    cyl(p,cream,.078,.018,0,.05,-.054);
    ring(p,brass,.076,.004,0,.061,-.054);
    box(p,ink,.005,.004,.062,0,.063,-.08);
    box(p,ink,.045,.004,.005,.022,.064,-.054);
    box(p,brass,.005,.005,.081,0,.051,.056);
    cyl(p,brass,.029,.01,0,.061,.10);
    return u=>{p.position.z=.049*(1-ease(u));};
  }
  if(k==='sort'||k==='carbonStack'){
    const sheets=Array.from({length:k==='sort'?27:8},(_,i)=>{
      const g=new T.PlaneGeometry(.216,.135,1,1);
      if(i===26)g.attributes.position.setX(1,.067);
      const m=mesh(root,g,k==='sort'?cream:0x507185);m.rotation.x=-Math.PI/2;return m;
    });
    return u=>sheets.forEach((p,i)=>{
      const f=1-ease(u*1.7-i*.022);
      p.position.set(.128*Math.cos(i*3)*f,.004+i*.0017,.064*Math.sin(i)*f);p.rotation.z=.34*f*Math.cos(i);
    });
  }
  if(k==='fold'||k==='holdPaper'){
    const left=group(root),right=group(root);
    for(const [g,x] of [[left,-.065],[right,.065]]){
      box(g,cream,.13,.002,.167,x,.004,0);
      const flap=group(g,0,.006,0);box(flap,0xe8d8ba,.13,.002,.166,x,.001,0);
      flap.position.z=-.082;flap.children[0].position.z=.081;
    }
    return u=>{
      const f=k==='fold'?ease(u,.08,.46):1,g=k==='fold'?ease(u,.5,.92):1;
      right.rotation.z=3.12*f;right.position.y=.022*f;
      for(const p of [left,right]){p.scale.z=1-.5*g;p.position.z=.042*g;}
      s.touch(.122-.205*f,.032+.12*Math.sin(Math.PI*f),.034);
    };
  }
  const base=group(root);box(base,iron,.36,.065,.222,0,.035,.01);
  box(base,ink,.367,.064,.076,0,.072,-.075);
  const roller=cyl(base,0x1e1e1c,.026,.39,0,.116,-.076);roller.rotation.z=Math.PI/2;
  for(const x of [-.20,.20])cyl(base,brass,.021,.022,x,.116,-.076).rotation.z=1.57;
  const paper=label(base,k==='typePolice'?'POLICE   /   STATEMENT':'GREY LOCK',.27,.152,'#e8dcc2','#3f433f',0,.177,-.092);
  paper.rotation.x=-.15;paper.visible=k!=='empty';
  if(k==='typeBlue')box(base,0x658bb0,.116,.006,.161,-.207,.011,0).rotation.y=.34;
  const wrap=cyl(root,0xe2d6c1,.044,.08);
  wrap.visible=k==='singleKey';
  const glyphs=s.world.qualityName==='low'?null:paint(c=>{
    c.fillStyle='#242126';c.fillRect(0,0,480,144);c.fillStyle='#f4e3b1';
    c.font='bold 33px Georgia';c.textAlign='center';
    Array.from('QWERTYUIOPASDFGHJKL:ZXCVBNM,.?').forEach((glyph,i)=>c.fillText(glyph,24+i%10*48,36+Math.floor(i/10)*48));
  },480,144);
  const keys=[];
  for(let i=0;i<30;i++){
    const x=(i%10-4.5)*.032,z=Math.floor(i/10)*.037+.019;
    const key=group(base,x,.083,z);keys.push(key);
    cyl(key,brass,.012,.016);cyl(key,0x242126,.01,.004,0,.009,0);
    if(glyphs){
      const uv=plane(key,glyphs,.014,.014,0,.0112,0).geometry.attributes.uv;
      for(let j=0;j<4;j++)uv.setXY(j,(i%10+uv.getX(j))/10,(2-Math.floor(i/10)+uv.getY(j))/3);
    }
  }
  s.aim(.037,.382,.461,.52,.123);
  return u=>{
    const type=['typeBlue','typePolice'].includes(k);
    const index=k==='singleKey'?11:Math.floor(u*(k==='typePolice'?24:10))%9+10;
    const press=k==='stopKeys'?1-ease(u,0,.23):k==='empty'?0:k==='singleKey'?
      Math.max(0,Math.sin((u-.05)*9))**5:k==='restart'&&u>.2&&u<.52?0:Math.abs(Math.sin(u*37));
    for(const [i,key] of keys.entries())key.position.y=.083-(i===index ? .009*press:0);
    paper.scale.y=type ? .13+.87*ease(u,0,.7):1;paper.position.y=.11+.068*paper.scale.y;
    if(wrap.visible){
      s.touch(.237,.034,.1);
      const hand=s.hand.bones.hand_r;
      if(hand){
        hand.getWorldPosition(wrap.position);root.worldToLocal(wrap.position);wrap.rotation.x=1.36;
      }
    }
    if(k==='typeBlue')s.touch(-.189,.028,-.016,'l');
    if(k!=='empty'){
      const side=k==='singleKey'?'l':'r',key=keys[index];
      s.hand.bind(s.actor?.ch??s.player.ch);
      const dir=s.at(0,-.52,-1).sub(root.position).normalize();
      s.hand.pinchLetter(side,s.at(key.position.x,key.position.y+.017+.021*(1-press),key.position.z),dir,
        s.at(side==='l'?-.32:.32,.05,.35),1);
    }
  };
}
