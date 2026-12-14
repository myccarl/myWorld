// 印在修理间和旧煤栈道具上的纸面。线条用纸张上的 512 × 320 坐标，与 Blender 里的笔尖落点对齐。
const ink='#263836',red='#9c3720',rule='#827254',green='#21554c';

export function workbenchPrint(c,{workbench:kind,day,number},config){
  const text=(s,x,y,px,color=ink,w=460,font='bold',align='center')=>{
    c.font=font+' '+px+'px Georgia, serif';
    c.textAlign=align;c.fillStyle=color;c.fillText(s,x,y,w);
  };
  const rect=(x,y,w,h,color=rule)=>{
    c.fillStyle=color;c.fillRect(x,y,w,h);
  };
  const line=(x,y,u,v,width=2,color=rule)=>{
    c.strokeStyle=color;c.lineWidth=width;
    c.beginPath();c.moveTo(x,y);c.lineTo(u,v);c.stroke();
  };
  const frame=(x,y,w,h,color=rule,width=2)=>{
    c.lineWidth=width;c.strokeStyle=color;c.strokeRect(x,y,w,h);
  };
  const header=(title,color=ink)=>{
    text(title,256,47,32,color);rect(21,58,470,3,color);rect(21,65,470,1,color);
  };

  const blue=kind==='rota',paper=blue?'#c2d4d0':kind==='plan'?'#daca9e':'#f3e5c4';
  rect(0,0,512,320,paper);
  for(let i=0;i<1800;i++)rect(i*421%512,i*i*23%319,2,2,i%3?'#63330c0e':'#fff9d834');
  frame(10,10,492,300);
  if(kind==='beam'){
    header('WEIGH HOUSE    /    11 APRIL');
    // 木梁铅笔稿。中心留给钢笔一次次描过。
    for(let i=0;i<13;i++){
      const y=95+i*12;
      c.beginPath();c.moveTo(20,y);
      for(let x=23;x<494;x+=4){
        const k=y+3*Math.sin(i+x/31)+13*Math.exp(-((x-250)**2)/9700)*(i<6?-1:1);
        if(Math.hypot(x-253,k-166)<51)c.moveTo(x,k);else c.lineTo(x,k);
      }
      c.strokeStyle=i===0||i===12?ink:'#82725488';c.lineWidth=i===0||i===12?3:1;c.stroke();
    }
    for(let i=0;i<10;i++){
      const a=i*.628,x=Math.cos(a),y=Math.sin(a);
      line(253+37*x,166+27*y,253+(54+17*(i%3))*x,166+39*y,2);
    }
    text('RAFTER',253,288,21);
  }else if(kind==='boatman'){
    text('Joe',121,194,118,ink,205,'italic');
  }else if(kind==='deposition'){
    header('STATEMENT    /    1917');
    text('I was there that night.',247,119,32,ink,414,'italic');
    text('I remember the bag.',239,172,32,ink,414,'italic');
    text('Black lace',125,232,31,ink,155,'italic');
    line(38,244,474,244,1);
  }else if(kind==='proposal'){
    header('SETTLEMENT PROPOSAL');
    for(const [j,label] of ['Vale’s tug as security','Wages in full','Signatures deferred'].entries()){
      text(label,142,121+71*j,24,ink,224,'italic');
      line(269,130+71*j,470,130+71*j,1);
    }
  }else if(kind==='nomination'||kind==='surety'){
    const run=kind==='nomination';
    header(run?'NOMINATION':'GUARANTEE');
    text(run?'Accounts seat':'My partnership share',256,136,36,green,449,'italic');
    text(run?'Name':'Signed',106,240,26);
    line(171,247,457,247);
  }else if(kind==='inspection'||kind==='restored'){
    const done=kind==='restored';
    header(done?'TIME BOOK    /    18 SLIPS':'BELL   /   REINSPECTION');
    if(done){
      text('MARCH    •    HOURS RESTORED',256,100,21,green);
      for(let j=0;j<3;j++){
        const y=151+j*60;
        text('WEEK   '+['I','II','III'][j],93,y,24);
        text('ABSENT',219,y,20,red);line(165,y-6,275,y-6,3,red);
        line(307,y+3,458,y+3,1);
      }
    }else{
      text('GREY LOCK     ·     2 APR 1924',256,114,24);
      text('PUMP ON      /      BELL  −1',256,171,27,red);
      text('Clerk',101,261,27,rule);
      line(163,267,454,267);
    }
  }else if(kind==='payCopy'||kind==='reply'||kind==='inkTest'){
    if(kind==='payCopy'){
      rect(0,0,512,320,'#97bdcd');frame(11,10,490,300,green,3);
      header('DUPLICATE    /    1917');
      text('GREY LOCK WHARF',256,114,25);
      text('27  WAGE  PACKETS',256,166,32,green);
      text('Received by',143,262,23);
      line(239,266,443,266);
      for(const d of [0,1])for(const e of [0,1]){
        for(let i=0;i<36;i++)rect(Math.abs(d*511-(i%6)*3),Math.abs(e*319-((17*i)%24)),5,2,'#ede6cc');
      }
    }else if(kind==='reply'){
      header('GREY LOCK   /   TRANSPORT');
      text('Next pay day',256,119,30,ink,355,'italic');
      text('I shall answer in public.',256,170,25,ink,408,'italic');
      line(231,265,448,265);
    }else{
      header('INK   /   TRIAL');
      for(let j=0;j<3;j++){
        text('Day '+(j+1),95,131+j*70,24,ink);
        line(169,135+j*70,461,135+j*70,1);
      }
    }
    if(kind!=='inkTest'){
      // 两份纸上的 V 取同一笔形，留给核笔迹的近景对照。
      c.strokeStyle='#18252c';c.lineWidth=5;c.lineCap='round';
      c.beginPath();c.moveTo(278,237);c.bezierCurveTo(249,202,315,196,325,276);
      c.bezierCurveTo(341,258,375,183,404,217);c.bezierCurveTo(413,227,395,237,381,225);
      c.moveTo(289,271);c.bezierCurveTo(328,251,370,281,411,246);c.stroke();
    }
  }else if(kind==='volts'){
    // 表盘在纸上的纵横比例不同。
    for(let i=0;i<=40;i++){
      const a=(i/40-.5)*Math.PI*.6;
      const x=r=>256+r*512/.201*Math.sin(a),y=r=>266-r*320/.169*Math.cos(a);
      line(x(i%5?.104:.094),y(i%5?.104:.094),x(.112),y(.112),i%5?2:4,i>=36?red:ink);
      if(!(i%10))text(String(5*i),x(.079),y(.079)+9,24,ink,65);
    }
    text('V',256,198,45);text('D.C.',423,275,19,rule);
  }else if(blue||kind==='settlement'){
    const color=blue?green:red;
    text(String(day).padStart(2,'0')+' MAR',99,52,36,ink,146);
    text(blue?'PUMP ROTA':'PAY OFFICE',338,52,32,color,267);
    rect(19,67,474,3,color);
    text(blue?'18.00   •   ON DUTY':'18.00   •   ABSENT',256,144,36,color);
    for(let j=0;j<3;j++)rect(36,180+j*38,434,2);
  }else if(kind==='estimate'){
    header('ESTIMATE   /   '+String(number).padStart(2,'0'));
    text(['Bell clapper','New relay','Replace clock'][number-1],256,162,50,ink,435,'italic bold');
    text('GREY LOCK     ·     WORKS',256,260,23,rule);
    line(38,181,479,121,10,red);line(42,193,443,145,3,red);
  }else if(kind==='hours'){
    header('TIME BOOK    /    MARCH');
    for(let col=0;col<2;col++){
      const x=22+col*237;
      text('DAY      AM       PM      NAME',x+111,91,16,rule,217);
      for(let j=0;j<7;j++){
        const d=4+col*7+j,y=117+29*j;
        rect(x,y+5,226,1);text(String(d).padStart(2,'0'),x+18,y,19);
        text('6.00',x+64,y,18);text('6.00',x+121,y,18);
        if(![4,7,10,12,16].includes(d)){
          c.beginPath();c.ellipse(x+121,y-7,27,13,-.1,0,2*Math.PI);
          c.lineWidth=3;c.strokeStyle=red;c.stroke();
          rect(x+151,y-21,75,24,'#dbc589');
          text(['Miller','Ward','Morris'][d%3],x+188,y-3,17,ink,73,'italic bold');
        }
      }
    }
    rect(252,74,2,215);
  }else if(kind==='lock'){
    header('LOCK REGISTER');
    for(const [j,label] of ['ONE TUG','—','TWO COAL BARGES','—'].entries()){
      const y=114+j*52;
      text((4+j)+' pm',79,y,30);rect(25,y+12,462,1);
      text(label,315,y,29,j===2?ink:rule,325);
    }
    rect(136,73,2,211);
  }else if(kind==='plan'){
    header('OLD WHARF   /   SECTION B',green);
    text('PUMP',92,109,29);text('BELL',420,109,29);
    for(const [x,w] of [[92,13],[420,4]]){
      line(x,125,x,174,w,ink);line(x,173,256,228,w,ink);
    }
    rect(207,200,98,47,ink);frame(213,206,86,35,paper);
    text('BOX',256,232,21,paper);
    for(let n=0;n<3;n++)for(let i=0;i<22;i++)
      line(19+22*i,253+n*10,33+22*i,251+n*10,2,'#416672');
    text('CANAL',421,297,18,green);
    for(const x of [133,257,391]){
      rect(x-4,10,6,300,'#664d292e');rect(x+2,10,4,300,'#fff9df78');
    }
    rect(9,148,494,4,'#64452c35');
  }else if(kind==='gift'){
    const note=config.smallThingDone.match(/「([^」]+)」/)?.[1]||config.smallThing;
    const rows=note.match(/.{1,9}/gu)||[];
    const step=Math.min(62,261/rows.length);
    rows.forEach((s,i)=>text(s,256,163+step*(.3+i-(rows.length-1)/2),Math.min(52,step*.86),ink,457,'italic'));
  }else if(kind==='evidence'){
    header('RATES OFFICE');
    for(const [i,t] of ['I     TIME BOOK','II     PUMP ROTA','III     LOCK REGISTER'].entries()){
      text(t,259,119+59*i,29);rect(54,133+i*59,404,1);
    }
  }else if(kind==='delivery'){
    header('GOODS RECEIVED');
    text('GREY LOCK   /   '+(number<10?'MAR':'APR'),155,103,23);
    text('№ '+String(number).padStart(2,'0'),403,113,49,red);
    rect(33,130,446,2);
    if(number===13){
      c.save();c.translate(256,210);c.rotate(-.048);
      frame(-222,-48,444,94,red,5);frame(-214,-40,428,78,red);
      text('REINSPECTION GRANTED',0,10,30,red,411);c.restore();
    }else{
      text('Received at the wharf',239,187,28,ink,383,'italic');
      line(52,245,459,245,2);
    }
  }else if(kind==='account'){
    header('STATEMENT');
    for(const [j,s] of ['The clock was altered.','I entered the hours.','I copied the earlier book.'].entries()){
      text(s,166,100+79*j,24,ink,275,'italic');
      line(316,134+79*j,478,134+79*j,1);
    }
  }
}
