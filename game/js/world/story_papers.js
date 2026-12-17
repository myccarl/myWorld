import {V,box,cyl,group,paint,plane,ease,shadow,brass,cream,ink} from './story_objects.js';

// Only lettering on physical props lives here. Spoken text and IDs stay in
// the voice tables and localised names are resolved when the slip is built.
const entries={
  hearingSheet:['WITNESS    STATEMENT','','','','________________'],
  hearingCount:['VOTE    /    27','GREY LOCK','Scrutineer','__________________'],
  hearingBond:['PARTNERSHIP','Share in pledge','Repayment','__________________'],
  notice:['GREY LOCK  •  NOTICE','WAGES ON DEPOSIT','Will you keep the interest too?'],
  absence:['ATTENDANCE','DAN WARD','SATURDAY  /  LATE SHIFT','ABSENT'],
  workers:['BASKETS    I    II    III    IV','01 02 03 04 05 06 07 08 09','10 11 12 13 14 15 16 17 18','19 20 21 22 23 24 25'],
  deduction:['WAGE SLIP    /    REVERSE','SATURDAY     •     1 MARCH','LATE SHIFT     D. WARD','CLOCK NUMBERS'],
  cargoTag:['GREY LOCK     /     WHARF','','oe Ward','I     II     III     IV'],
  carbon:['CARBON COPY','BASKET       CLOCK No.','01   02   03   04','05   06   07   08','09   10   11   12'],
  compare:['MARCH     /     GREY LOCK','PUMP ROTA     PAY OFFICE','  4 MAR     |      4 MAR','  5 MAR     |      5 MAR','  6 MAR     |      6 MAR'],
  estimates:['ESTIMATES','Bell clapper','New relay','Replace clock'],
  hours:['TIME BOOK     /     14 DAYS','            AM          PM','MILLER     6.00        6.00','WARD       6.00        6.00','MORRIS     6.00        6.00'],
  tide:['LOCK REGISTER','4 pm       —','5 pm       —','6 pm       TWO COAL BARGES','7 pm       —'],
  diagram:['OLD WHARF','PUMP                   BELL'],
  evidence:['RATES OFFICE','ATTENDANCE','PUMP ROTA','LOCK REGISTER'],
  approved:['RECEIPT   /   13','GREY LOCK','','REINSPECTION GRANTED'],
  statement:['STATEMENT','1.  ______________  Peake','2.  ______________  Peake','3.  ______________  Peake','4.  ______________  Peake'],
  signature:['WITNESS STATEMENT','','','','Peake'],
  blue:['DUPLICATE    /    1917','Grey Lock Wharf','PAY DAY','Received by ___________'],
  vale:['GREY LOCK','Transport Company','','','V'],
  stopPen:['HEARING    /    MINUTES','12 June 1924','MILLER   ________'],
  resumePen:['HEARING    /    MINUTES','12 June 1924','MILLER   ________'],
  receipt:['WAGES    /    RECEIPT','Amount    £  ________','Received by','____________________'],
  letter:['TO THE 27 MEN','My account of that evening','I took the money ...','','Signed  ___________'],
  map:['OLD STREET','                 HANDRAIL','                 CROSS HERE','                 REST','                 WEIGH-HOUSE'],
  signed:['STATEMENT','11 APRIL','GREY LOCK WEIGH-HOUSE','Signed','',''],
  admission:['POLICE     /     STATEMENT','I shot Slater at Grey Lock','on 11 April.','Weigh-house'],
  policeForm:['POLICE   /   STATEMENT','No. _______      Date _______','Name ______________________','___________________________'],
  confession:['POLICE     /     STATEMENT','11 APRIL','GREY LOCK WEIGH-HOUSE','Statement of the witness'],
  errors:['GREY LOCK','I txxtook the packets','to the offxxxice.','I xxxx handed them over.'],
  watchTicket:['REPAIR TICKET','CUSTOMER','','POCKET WATCH       1','When my hand heals.'],
  repair:['REPAIR TICKET','CUSTOMER','POCKET WATCH       1'],
  correction:['THE POST    /    CORRECTION','VALE HANDLED THE WAGES','HALL SIGNED THE RECEIPT','WITHOUT CHECKING'],
  post:['THE POST      •      3','FRIDAY','GREY LOCK']
};
function print(c,kind,progress,name){
  const rows=entries[kind],blue=['blue','carbon','workers'].includes(kind);
  c.fillStyle=blue?'#a1bcc2':'#efe0b8';c.fillRect(0,0,512,320);
  c.fillStyle='#67492a10';
  for(let i=0;i<2200;i++)c.fillRect(i*167%512,(i*743+i*i)%319,2,2);
  c.strokeStyle='#857967';c.lineWidth=2;c.strokeRect(12,12,488,296);
  c.fillStyle='#223638';c.textAlign='center';c.font='bold 27px Georgia';c.fillText(rows[0],256,52,455);
  c.fillRect(23,66,466,2);
  for(let i=1;i<rows.length;i++){
    const y=69+i*50;
    c.save();
    if(['statement','signature','vale','confession','carbon','approved','errors'].includes(kind)){
      const start=kind==='statement'||kind==='carbon'||kind==='errors'?i-1:0;
      const n=start||['statement','carbon','errors'].includes(kind)?rows.length-1:1;
      if(n>1||i===rows.length-1){c.beginPath();c.rect(0,0,512*ease(progress*n-start,0,.9),320);c.clip();}
    }
    c.fillStyle=kind==='approved'||kind==='absence'&&i===3?'#8a3026':'#283a41';
    c.font=kind==='vale'&&i===4?'italic bold 96px Georgia':kind==='signature'||kind==='notice'&&i===2?'italic 36px Georgia':'bold 29px monospace';
    if(kind==='cargoTag'&&i===2)c.font='italic bold 40px Georgia';
    // 缺勤条第二行要留在左手按着的纸边以内，宽度和特写里手指划过的那一段对齐
    if(kind==='absence'&&i===2)c.font='bold 24px monospace';
    c.fillText(rows[i],256,kind==='notice'?y-8:y,kind==='notice'?338:444);c.restore();
  }
  c.strokeStyle='#98372e';c.lineWidth=5;
  if(kind==='hours')for(let i=0;i<3;i++){
    c.beginPath();c.ellipse(411,160+i*50,50,24,-.09,0,Math.PI*2*ease(progress*3-i));c.stroke();
  }
  if(kind==='estimates'||kind==='tide')for(let i=0;i<(kind==='tide'?1:3);i++){
    const y=kind==='tide'?228:112+50*i;
    c.beginPath();c.moveTo(41,y);c.lineTo(41+430*ease(progress*(kind==='tide'?1:3)-i),y-6);c.stroke();
  }
  if(kind==='diagram'||kind==='map'){
    if(kind==='diagram'){
      for(const [x,width] of [[85,16],[421,5]]){
        c.lineWidth=width;c.beginPath();c.moveTo(x,135);c.lineTo(x,192);c.lineTo(x+(256-x)*ease(progress),234);c.stroke();
      }
      c.fillStyle='#374443';c.fillRect(202,230,108,52);
    }else{
      c.beginPath();c.moveTo(255,97);c.lineTo(302,152);c.lineTo(245,202);c.lineTo(273,260);c.stroke();
    }
  }
  if(kind==='watchTicket'||kind==='repair'||kind==='letter'||kind==='signed'){
    c.fillStyle='#223856';c.font='italic 31px Georgia,serif';
    c.fillText(name,256,kind==='watchTicket'?167:kind==='repair'?238:263,261);
  }
  if(kind==='post'){
    c.fillStyle='#5e5346';
    for(let i=0;i<8;i++)for(let j=0;j<3;j++)c.fillRect(32+155*j,190+12*i,135-i%3*9,3);
  }
}
// The gift varies between configurations. Keep its description on the
// parcel itself so a single recording works for everyone.
function keepsake(s){
  const {root,config}=s;
  const tin=group(root);
  box(tin,ink,.31,.043,.19,0,.022,0);
  box(tin,brass,.299,.004,.179,0,.045,0);
  const cake=config.smallThingDone.includes('土豆饼');
  if(cake){
    cyl(tin,0xa36126,.078,.018,-.052,.055,0);
    for(let i=0;i<42;i++){
      const a=i*2.4,r=.009*Math.sqrt(i);
      cyl(tin,i%3?0xd6943b:0x7d421d,.011,.002,-.052+r*Math.sin(a),.065,Math.cos(a)*r);
    }
    cyl(tin,0x552d18,.022,.004,-.101,.066,.028);
  }else{
    box(tin,0xb89564,.19,.067,.144,-.04,.08,0);
    box(tin,cream,.008,.069,.145,-.038,.08,0);
  }
  const note=paint(c=>{
    c.fillStyle='#efe2bd';c.fillRect(0,0,512,320);
    c.fillStyle='#213641';c.textAlign='center';c.font='italic 52px serif';
    const text=config.smallThingDone.match(/「([^」]+)」/)?.[1]||config.smallThing;
    const lines=Array.from(text).join('').match(/.{1,9}/gu)||[];
    lines.forEach((line,i)=>c.fillText(line,256,180+(i-(lines.length-1)/2)*Math.min(62,260/lines.length),462));
  });
  const slip=plane(tin,note,.174,.109,.079,.12,0);
  s.aim(.03,.414,.194,.41,.068);
  return u=>{
    const f=ease(u,0,.73);
    slip.position.set(.03+.056*f,.12+.008*Math.sin(f*Math.PI),-.083+.105*f);
    slip.rotation.z=.31-.24*f;
    s.touch(slip.position.x+.078,slip.position.y+.004,slip.position.z+.04);
  };
}
export function paperShot(s){
  const {root,kind,config}=s;
  if(kind==='keepsake')return keepsake(s);
  s.aim(.02,.42,.19,.42);
  if(kind==='signed')s.aim(.02,.24,.093,.256,.01,.042);
  const page=group(root,0,.016,0);page.rotation.y=.055;
  const count=kind==='compare'?18:kind==='receipt'?27:3;
  for(let i=0;i<Math.min(6,count);i++){
    const p=box(root,i%2?0xc1ac80:0xc9bb99,.32,.002,.2,(i-2)*.012,.002+i*.002,0);p.rotation.y=.12*Math.sin(i*21);
  }
  shadow(root,.62,.40);
  const name=kind==='letter'||kind==='signed'?config.heroName:config.callName;
  let ctx,last=-1;
  const tex=paint(c=>{ctx=c;});
  plane(page,tex,.326,.204,0,.001,0);
  const write=['stopPen','resumePen'].includes(kind),pen=group(root);
  pen.visible=write||['receipt','statement','signature','compare','blue'].includes(kind);
  const stem=cyl(pen,ink,.006,.178,0,.089,0);stem.rotation.z=-.03;
  for(const y of [.015,.146,.155])cyl(pen,brass,.007,.006,0,y,0);
  pen.position.set(.182,.011,.078);pen.rotation.x=-1.52;
  if(kind==='receipt'){cyl(root,ink,.03,.044,-.19,.022,-.075);cyl(root,brass,.019,.019,-.19,.048,-.075);}
  const staple=box(page,brass,.027,.002,.004,-.14,.004,-.085);
  staple.visible=kind==='evidence';
  const animated=['statement','signature','vale','confession','carbon','approved','errors','hours','diagram','tide','estimates'].includes(kind);
  return u=>{
    const step=animated?Math.round(ease(u,.08,.90)*36):36;
    if(last!==step){print(ctx,kind,step/36,name);tex.needsUpdate=true;last=step;}
    const r=ease(u,0,.76);
    page.position.z=-.095*(1-r);page.rotation.y=.038+.34*(1-r);
    staple.position.y=.004+.13*(1-ease(u,.68,.82));
    if(kind==='signature'||kind==='statement'){
      const lines=kind==='signature'?1:4,t=step*lines/36,row=Math.min(lines-1,Math.floor(t));
      const x=(ease(t-row,0,.9)-.5)*(lines===1?.084:.26),z=lines===1?.064:-.029+.032*row;
      pen.position.set(x,.019+.003*Math.sin(80*u),z+.003*Math.sin(144*u));
      pen.rotation.set(.39,0,-.64);
      s.touch(x+.041,.08,pen.position.z+.022);
    }else if(write){
      const f=kind==='stopPen'?ease(u,0,.24):ease(u,.31,1);
      pen.position.set(.01+f*.092,.019+.003*Math.sin(f*50),.013);
      pen.rotation.set(.39,0,-.64);
      s.touch(pen.position.x+.041,.08,.04);
    }else if(['blue','receipt','letter','repair','evidence','post','map','absence','compare'].includes(kind)){
      const contact=root.worldToLocal(page.localToWorld(V(.151,.003,.064)));
      const pole=s.at(.375,-.088,.36);
      s.hand.bind(s.actor?.ch??s.player.ch);
      s.hand.shape('r','support');
      s.hand.brace('r',s.at(contact.x,contact.y,contact.z),V(-.3,0,-1).applyQuaternion(root.quaternion),V(0,1,0),pole);
    }
  };
}

// 在 Blender 里做好的手部特写（hand_take.js）也用这套印字：纸面 UV 铺满，贴图就是这张。
export function printedPaper(kind,name,number){
  return paint(c=>{
    print(c,kind,1,name);
    if(kind==='receipt'&&number){
      if(number>1){c.fillStyle='#80583560';c.fillRect(0,0,512,320);}
      c.fillStyle='#883724';c.font='bold 34px monospace';c.textAlign='right';
      c.fillText('№ '+String(number).padStart(2,'0'),487,286);
    }
  });
}
