import * as T from 'three';
import {satchel} from './satchel.js';
import {joinery} from './street_surfaces.js';
import {counterWireless} from './mail_props.js';
import {V,add,box,group,cyl,mesh,ring,cord,paint,plane,label,ease,shadow,brass,cream,ink,iron,wood} from './story_objects.js';

export function benchShot(s){
  const {kind:k,root}=s;
  shadow(root,.62,.34);
  if(['openBag','stitch','thread','fray'].includes(k)){
    const faded=0x745038,trim=0x472e21;
    box(root,trim,.4,.052,.25,0,.026,0);
    const flap=group(root,0,.055,-.112);
    box(flap,faded,.39,.015,.19,0,0,.095);
    for(const x of [-.141,.141]){
      box(flap,trim,.036,.009,.21,x,.012,.104);
      box(flap,brass,.046,.006,.035,x,.02,.155);
      box(flap,trim,.032,.006,.023,x,.024,.155);
    }
    const strap=group(root,0,.09,.017);strap.rotation.y=-.24;
    strap.visible=k!=='openBag';
    for(const x of [-.111,.111])box(strap,trim,.216,.012,.066,x,0,0);
    for(let i=0;i<11;i++){
      const thread=box(strap,k==='fray'?0xc9a474:0x459ad3,.025+(i%3)*.006,.003,.002,0,.008,-.029+.0057*i);
      thread.rotation.y=k==='fray'?Math.sin(i)*.97:.23;
      if(k==='fray')thread.rotation.z=Math.sin(i)*.37;
    }
    s.aim(.04,k==='thread' ? .20:.36,.22,k==='thread' ? .22:.46,.08);
    return u=>{flap.rotation.x=k==='openBag'?-1.85*ease(u):0;strap.position.x=.049*(1-ease(u));};
  }
  if(k==='chalk'||k==='erase'){
    box(root,0x56372c,.212,.025,.48,0,.015,0);
    const circle=ring(root,cream,.076,.003,0,.03,0);circle.scale.z=.91;
    return u=>{
      const f=k==='erase'?1-ease(u):ease(u);
      circle.geometry.setDrawRange(0,Math.floor(circle.geometry.index.count*f/3)*3);
      if(k==='erase')s.touch(.076*Math.cos(f*6.28),.04,.076*Math.sin(f*6.28));
    };
  }
  if(['sign','propSign','rockSign'].includes(k)){
    const board=group(root,0,.018,.048);
    box(board,wood,.47,.026,.148,0,0,-.074);
    label(board,'ROPE  •  POTS  •  NET REPAIRS',.455,.132,'#204340','#e8d2a0',0,.014,-.074);
    const brick=box(root,0x9b5036,.144,.055,.063,0,.028,.108);
    brick.visible=k!=='sign';s.aim(.08,.30,.49,.59,.09);
    return u=>{
      const rise=k==='sign'?1-ease(u,0,.68):k==='propSign'?ease(u,0,.62):1+.06*Math.sin(13*u)*(1-u);
      board.rotation.x=1.28*rise;
      brick.position.x=k==='propSign' ? .36*(1-ease(u,.49,.93)):0;
    };
  }
  if(k==='ledger'){
    const book=group(root),shop=joinery(s.world);
    book.position.z=.087;
    shop.plank(book,'oak',0x975e3c,.375,.013,.222,0,.009,0,.003,2.7);
    shop.plank(book,'cloth',0x855634,.019,.038,.219,0,.02,0,.006);
    for(const d of [-1,1]){
      box(book,cream,.175,.023,.206,d*.091,.027,0);
      label(book,d<0?'1920':'1924',.113,.032,'#e5d7b6','#372d1d',d*.094,.039,-.071);
      for(let j=0;j<9;j++)box(book,iron,.145,.0005,.001,d*.092,.039,-.041+j*.014);
    }
    const leaves=Array.from({length:4},(_,j)=>{
      const leaf=group(book,0,.043+.0012*j,0);
      box(leaf,cream,.172,.0008,.204,.086,0,0);
      label(leaf,String(1921+j),.105,.025,'#e3d2a3','#36291d',.09,.0005,-.076);
      for(let i=0;i<11;i++)box(leaf,iron,.143,.0005,.0007,.089,.0006,-.044+i*.012);
      return leaf;
    });
    const chair=s.shopScenes?.chairs?.[0],alf=s.cast.actors.get('hero');
    const bag=chair&&satchel(s.world,group(root));
    if(bag)for(const x of [-.087,.087])shop.dress(cord(bag,wood,.008,[
      [x,-.086,0],[x,0,-.038],[x,.026,-.093],[x,.014,-.132],[x,-.079,-.139]
    ]),'oak',0x94613a);
    return u=>{
      const returning=bag&&u<.42;
      book.visible=!returning;
      if(bag)bag.visible=!!returning;
      if(returning){
        const down=ease(u,0,.32);
        const pos=chair.localToWorld(V(.025,.824,.265));
        bag.position.copy(root.worldToLocal(pos.clone()));
        bag.rotation.set(-.28*(1-down),chair.rotation.y-s.heading,0,'YXZ');
        if(alf?.ch.object.visible){
          s.pose.bind(alf.ch);
          s.pose.brace('r',pos,V(.28,0,1),V(0,1,0),alf.ch.object.localToWorld(V(.34,.88,.02)),1-ease(u,0,.24));
        }
        const target=root.worldToLocal(chair.localToWorld(V(0,.749,.194)));
        const offset=root.worldToLocal(chair.localToWorld(V(.065,1.091,.926))).sub(target);
        s.aim(...offset.toArray(),.64,target.y,target.z,target.x);
      }else{
        s.aim(.093,.51,.189,.502,.065,.087);
        const f=ease(u,.433,.976)*4;
        for(const [j,l] of leaves.entries())l.rotation.z=Math.PI*ease(f,3-j,4-j);
        const end=leaves[Math.max(0,3-Math.floor(f))].localToWorld(V(.135,.006,.057));
        const p=root.worldToLocal(end);
        s.touch(p.x,p.y,p.z);
      }
      if(s.onChair!==returning){s.onChair=returning;s.shot=null;}
    };
  }
  if(k==='sweet'){
    const crate=box(root,wood,.4,.21,.23,0,.11,0);
    const candy=cyl(root,0xa53826,.024,.05,0,.025,0);candy.rotation.z=1.57;
    for(const x of [-1,1])mesh(root,new T.ConeGeometry(.019,.032,5),cream,.04*x,.025,0).rotation.z=x*1.57;
    return u=>{crate.position.x=-.58*ease(u);s.touch(.22-.16*ease(u,.5,1),.04,.012);};
  }
  if(k==='tally'||k==='joe'){
    const tag=group(root);
    box(tag,k==='tally'?brass:cream,.252,.012,.114,0,.009,0);
    label(tag,k==='tally'?'HALL':'J. WARD   /   I   II   III   IV',.245,.108,k==='tally'?'#ca994b':'#d7c698','#412a1f',0,.016,0);
    for(const x of [-.113,.113])cyl(tag,0x523924,.004,.004,x,.018,.041);
    s.aim(.037,.365,.249,.36,.027,.024);
    return u=>{tag.position.z=.19*(1-ease(u));tag.rotation.y=.36*(1-ease(u));s.touch(.111,.025,tag.position.z+.04);};
  }
  const net=['net','weave','knot'].includes(k);
  if(net)for(let i=-6;i<=6;i++){
    box(root,0xba9459,.004,.004,.31,i*.033,.008,0);
    if(Math.abs(i)>2)box(root,0xcbab70,.42,.004,.004,0,.012,i*.031);
  }
  const shuttle=group(root);
  shuttle.visible=k==='weave';
  if(k==='weave'){
    box(shuttle,0x885c34,.11,.015,.029);
    for(let i=-3;i<=3;i++)ring(shuttle,cream,.017,.002,i*.008,0,0).rotation.y=Math.PI/2;
    s.aim(.09,.31,.35,.55,.033);
  }
  const strands=[];
  for(let i=0;i<(net?5:1);i++){
    const pts=Array.from({length:15},(_,j)=>[(j-7)*.033,.013+(j%2?-.006:.004),(i-(net?2:0))*.031]);
    strands.push(cord(root,cream,.003,pts));
  }
  const knots=Array.from({length:k==='triple'?3:1},(_,i)=>ring(root,cream,.015,.004,.041*i,.018,0));
  return u=>{
    strands.forEach((m,i)=>{
      const f=k==='weave'?ease(5*u-i):k==='net' ? .50:1;
      m.scale.x=Math.max(.001,f);
      const reverse=k==='weave'&&i%2;
      m.position.x=(reverse?.23:-.23)*(1-f);
    });
    knots.forEach((m,i)=>{
      const f=k==='loose'?1-ease(u):ease(u*knots.length-i);
      m.visible=f>0&&k!=='net'&&k!=='weave';m.scale.setScalar(1.3-.85*f);m.position.x=i*.033+.11*(1-f);
    });
    if(k==='weave'){
      const across=.17*Math.sin((u*5-.5)*Math.PI);
      shuttle.position.set(across,.036,-.062+.124*u);
      shuttle.rotation.y=.16*Math.cos(u*5*Math.PI);
      const pad=s.touch(across,.045,shuttle.position.z);
      shuttle.position.copy(root.worldToLocal(pad.clone()));
      s.touch(-.14,.017,.118,'l');
    }else s.touch(.18-.08*ease(u),.028,.05);
  };
}

export function radioShot(s){
  const {kind:k,root}=s;
  const radio=add(root,counterWireless());s.shared=radio;
  radio.material=radio.material.clone();s.privateMaterial=true;
  radio.material.emissiveMap=radio.material.map;
  radio.material.emissive.setHex(0xffffff);radio.material.emissiveIntensity=.16;
  radio.rotation.y=k==='screws'?0:Math.PI;
  s.aim(.19,.21,.76,.58,.21);
  shadow(root,.58,.34);
  if(k==='screws'){
    for(const x of [-.135,.135])for(const y of [.059,.18]){
      cyl(root,0xcacdd0,.011,.007,x,y,.095).rotation.x=Math.PI/2;
      box(root,iron,.015,.002,.003,x,y,.099).rotation.z=.76;
    }
  }else box(root,brass,.004,.042,.005,0,.134,.109);
  return u=>{
    if(k==='radioTap'){radio.rotation.z=.044*Math.sin(u*29)*Math.exp(-5*u);s.touch(.09,.24+.09*ease(u),.05);}
    else if(k==='screws')root.rotation.y=s.heading+.16*(ease(u)-.5);
    else root.children.at(-1).position.x=-.027+.054*ease(u);
  };
}

export function meterShot(s){
  const {root,kind:k}=s;
  box(root,iron,.394,.071,.244,0,.036,0);
  box(root,brass,.319,.009,.19,-.025,.075,0);
  const dial=paint((c,w,h)=>{
    c.fillStyle='#efe2be';c.fillRect(0,0,w,h);c.fillStyle=c.strokeStyle='#262928';c.textAlign='center';
    c.font='bold 23px Georgia';
    for(let i=0;i<=40;i++){
      const a=i/40*1.92-.96;
      c.save();c.translate(256,279);c.rotate(a);c.fillRect(-2,-239,4,i%5?13:25);
      if(!(i%5))c.fillText(String(i),0,-184);c.restore();
    }
    c.font='bold 37px Georgia';c.fillText('V',256,198);
    c.font='17px Georgia';c.fillText('BIRMINGHAM',256,222);
  });
  plane(root,dial,.303,.174,-.025,.081,0);
  const arm=group(root,-.025,.086,.065);
  box(arm,0x982e22,.003,.004,.128,0,0,-.064);cyl(arm,brass,.014,.009);
  const lever=group(root,.163,.08,.04);
  box(lever,brass,.011,.014,.078,0,0,-.039);cyl(lever,ink,.017,.024,0,0,-.079);
  s.aim(.02,.44,.199,.48,.07);
  return u=>{
    const f=ease(u,.23,.65);
    arm.rotation.y=k==='meterDown' ? .96*ease(u,.27,.39):k==='meterDip' ? .24*f:
      k==='meterUp' ? .96*(1-f)+.14*Math.sin(32*u)*Math.sin(Math.PI*f):.014*Math.sin(u*31)*(1-u);
    lever.rotation.x=k==='meterUp'?1.6*(1-ease(u,0,.23)):0;
    if(k==='meterUp'&&u<.52)s.touch(.163+.29*ease(u,.23,.52),.098+.079*Math.sin(lever.rotation.x),.04-.079*Math.cos(lever.rotation.x));
  };
}

export function boxShot(s){
  const {root,kind:k}=s;
  const body=group(root);
  for(const z of [-.09,.09])box(body,iron,.364,.055,.011,0,.033,z);
  for(const x of [-.177,.177])box(body,iron,.012,.055,.184,x,.033,0);
  box(body,0x606354,.353,.018,.179,0,.009,0);
  const stain=ring(body,0xcebb95,.06,.003,0,.019,0);stain.scale.x=1.77;
  const thin=group(body);
  for(const [parent,z,r,col] of [[body,-.038,.014,0x202126],[thin,-.011,.005,0xa65832]]){
    cord(parent,col,r,[[-.17,.03,z],[0,.03,z-.021],[.17,.03,z]]);
  }
  const tie=box(thin,cream,.017,.016,.03,.105,.032,-.023);
  const lid=group(body,0,.063,-.09);
  box(lid,0x3c514c,.366,.015,.198,0,0,.09);
  label(lid,'G. L.    /    No. 4',.16,.045,'#c29758','#302825',0,.008,.09);
  const wax=box(lid,0xa2432c,.31,.009,.014,0,.005,.185);
  const bricks=[-.117,.117].map(x=>box(root,0x914f35,.084,.042,.24,x,.021,0));
  const screw=cyl(body,brass,.013,.022,.15,.069,.069);
  const driver=group(root);
  cyl(driver,0xa6a5a1,.004,.119,0,.06,0);cyl(driver,wood,.019,.106,0,.17,0);
  box(driver,brass,.041,.009,.008,0,.126,0);
  const loose=['tool','putTool'].includes(k);
  driver.visible=loose||['screw','separate','closeBox'].includes(k);
  s.aim(.105,.413,.375,.52,.085);
  return u=>{
    const shut=k==='screw'||k==='closeBox'||loose;
    const f=k==='separate'?ease(u,.26,.75):shut||k==='seal'?1:0;
    thin.position.z=.075*f;tie.visible=f===1;wax.visible=shut||k==='seal';wax.scale.x=k==='seal'?ease(u,0,.5):1;
    body.position.y=k==='seal' ? .043*ease(u,.34,.67):shut ? .043:0;
    for(const b of bricks){b.visible=shut||k==='seal';b.position.z=k==='seal' ? .34*(1-ease(u,.53,.91)):0;}
    lid.rotation.x=shut?(k==='closeBox'?1-ease(u,0,.48):0):1.23;
    if(k==='openBox'){
      const angle=lid.rotation.x=1.23*ease(u,.07,.87);
      s.touch(.122,.078+.174*Math.sin(angle),-.09+.174*Math.cos(angle));
    }
    if(k==='seal')s.touch(-.15+.30*ease(u,0,.5),.111+body.position.y,-.038);
    screw.position.y=.075+(k==='separate' ? .058*ease(u,0,.23):0);
    driver.position.set(.15,body.position.y+screw.position.y+.01,.069);
    driver.rotation.y=16*ease(u,k==='closeBox' ? .46:0,1);
    if(loose){
      const f=k==='putTool'?ease(u):0;
      driver.position.set(-.09+.085*f,.15+.04*Math.sin(f*9),.085+.30*f);
      driver.rotation.set(0,.35*f,-1.47+f);driver.visible=f<.94;
    }
    if(driver.visible)s.touch(...driver.localToWorld(V(0,.15,0)).applyMatrix4(root.matrixWorld.clone().invert()).toArray());
  };
}
