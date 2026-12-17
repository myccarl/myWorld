// 旧街、东闸的无人插镜。布景只在这一句存在，跟随 StoryCloseup 一起释放。
import * as T from 'three';
import {joinery} from './street_surfaces.js';
import {current} from './story_current.js';
import {group,mesh,box,cyl,ring,label,paint,plane,iron,brass,cord,shadow,ease} from './story_objects.js';

function document(s,notice){
  const desk=group(s.root);
  const {plank}=joinery(s.world);
  for(let i=-10;i<=10;i++)plank(desk,'wood',i%2?0xbd926c:0xb28e6c,2,.07,.111,0,-.036,i*.112,.003);
  const sheet=paint((c,w,h)=>{
    c.fillStyle=notice?'#ded2ab':'#e9dfc3';c.fillRect(0,0,w,h);
    c.fillStyle=c.strokeStyle='#382f26';c.lineWidth=3;
    c.strokeRect(19,19,w-38,h-38);c.strokeRect(27,27,w-54,h-54);
    c.textAlign='center';
    const line=(y,font,text)=>{c.font=font+' Georgia';c.fillText(text,w/2,y,w-114);};
    line(86,'bold 34px',notice?'EAST LOCK    /    SIGNAL HOUSE':"CORONER’S COURT");
    c.fillRect(60,106,w-120,2);
    line(165,'italic 31px',notice?'Notice to all claimants':'Inquest into the death of Slater');
    line(245,'bold 59px',notice?'REVIEW HEARING':'SELF-DEFENCE');
    line(315,'31px',notice?'12  JUNE     •     THIS EVENING':'Verdict entered at the second sitting');
    c.fillRect(60,352,w-120,2);c.fillStyle='#883321';
    line(413,'bold 29px',notice?'WAGES     /     GREY LOCK':'CERTIFIED COPY');
  },800,480);
  box(desk,0xab9f7a,.372,.006,.219,0,.003,0).rotation.y=-.095;
  plane(desk,sheet,.368,.22,0,.008,0).rotation.z=.023;
  for(const x of [-.161,.161])cyl(desk,brass,.005,.009,x,.01,-.092);
  s.aim(.009,.345,.098,.414,.01);
  return u=>{desk.rotation.y=.035-.03*u;};
}

function shutters(s){
  const doors=[],{plank,dress}=joinery(s.world);
  plank(s.root,'brick',0x9f846e,9,10,.25,0,3,-.568,.01,.46);
  plank(s.root,'brick',0x887567,12,.13,12,0,-.084,3,.009,.56);
  for(let i=-1;i<=1;i++){
    const g=group(s.root,i*1.24,0,0);
    const beam=(...args)=>plank(g,'wood',0x8c6750,...args);
    // The light behind each door falls off across the wallpaper and panelling.
    const hall=paint((ctx,w,h)=>{
      const light=ctx.createRadialGradient(w*.52,h*.33,3,w*.54,h*.43,h*.85);
      light.addColorStop(0,'#ffdea2');light.addColorStop(.52,'#ba7445');light.addColorStop(1,'#48271f');
      ctx.fillStyle=light;ctx.fillRect(0,0,w,h);
      ctx.fillStyle='#4224146a';ctx.fillRect(0,h*.61,w,h*.4);
      ctx.fillStyle='#321e15ad';ctx.fillRect(0,h*.6,w,7);ctx.fillRect(0,h*.904,w,12);
      for(let x=0;x<w;x+=23)ctx.fillRect(x,h*.61,1,h*.3);
    },256,512);
    plane(g,hall,.94,2.04,0,1.02,-.35).rotation.x=0;
    for(const x of [-.526,.526]){
      beam(.145,2.61,.42,x,1.29,-.19);
      beam(.164,2.15,.048,x,1.075,.061);
      beam(.029,2.09,.025,x*.89,1.078,.093);
      beam(.18,.16,.119,x,.115,.057);
    }
    beam(1.215,.13,.32,0,2.125,-.04);
    beam(1.232,.105,.43,0,2.58,-.06);
    for(let k=-2;k<=2;k++)beam(.026,.34,.11,.182*k,2.35,-.091);
    plank(g,'brick',0xc4b296,1.222,.109,.64,0,.007,.08,.019,.61);
    const d=group(g,-.47,0,0);doors.push(d);
    const colour=[0x476253,0x923f2c,0x3e5766][i+1];
    const trim=(...args)=>plank(d,'paint',colour,...args);
    trim(.94,2,.07,.47,1.05,0,.007,.53);
    for(const y of [.53,1.54])for(const x of [.255,.685]){
      plank(d,'wood',0x241d19,.368,.792,.027,x,y,.044);
      trim(.348,.771,.044,x,y,.047,.015,.78);
      trim(.284,.701,.018,x,y,.069,.008,.78);
    }
    label(d,String(10+i*2),.24,.146,'#b59259','#261805',.47,1.48,.083).rotation.x=0;
    plank(d,'bronze',brass,.075,.193,.018,.848,1.02,.054);
    dress(mesh(d,new T.SphereGeometry(.044,16,10),brass,.848,1.051,.095),'bronze',brass);
    plank(d,'bronze',brass,.34,.095,.028,.47,.936,.078);
    plank(d,'iron',0x312c29,.29,.03,.013,.47,.937,.094);
    for(const y of [.31,1.81])dress(cyl(d,iron,.019,.15,.014,y,.046),'iron',0x554435);
    shadow(g,1.56,.54,0,.065,.044);
  }
  s.aim(-.08,.14,3.54,3.84,1.12);
  return u=>doors.forEach((d,i)=>{d.rotation.y=-1.24*(1-ease(u,.01+.297*i,.29+.297*i));});
}

function bell(s){
  const g=s.root,{plank,dress}=joinery(s.world);
  const bar=(...a)=>plank(g,'iron',0x8c8778,...a);
  for(let i=-6;i<=6;i++)plank(g,'wood',0x91694c,.174,4,.084,i*.175,.62,-.262,.004,.88);
  bar(.629,.055,.299,0,.746,-.086);
  for(const d of [-1,1]){
    const x=.254*d;
    bar(.061,.722,.047,x,.39,-.196);
    bar(.029,.286,.034,x,.637,-.083).rotation.x=.84;
    for(const y of [.075,.496,.716]){
      dress(cyl(g,iron,.02,.018,x,y,-.169),'iron',0xa39778).rotation.x=Math.PI/2;
      dress(mesh(g,new T.SphereGeometry(.012,10,6),brass,x,y,-.155),'bronze',brass);
    }
  }
  const bellMetal=0x9ca986;
  dress(cyl(g,iron,.024,.092,0,.682,0),'iron',0x7e6256);
  for(const [r,y] of [[.056,.627],[.039,.652],[.046,.712]])
    dress(cyl(g,brass,r,.023,0,y,0),'bronze',bellMetal);
  const profile=[[.001,.622],[.078,.617],[.112,.582],[.13,.507],[.149,.418],[.18,.368],
    [.211,.345],[.215,.333],[.214,.326],[.191,.323],[.157,.35],[.121,.44],[.098,.55],[.001,.586]];
  const shell=new T.LatheGeometry(profile.map(p=>new T.Vector2(...p)),64);
  const uv=shell.attributes.uv;
  for(let i=0;i<uv.count;i++)uv.setY(i,1.3*(.63-profile[i%profile.length][1]));
  const skin=dress(mesh(g,shell,brass),'bronze',bellMetal).material;
  skin.side=T.DoubleSide;skin.roughness=.74;skin.metalness=.38;
  // Use the luminance of the pitted metal, without the red oxide hue.
  skin.onBeforeCompile=shader=>{
    shader.fragmentShader=shader.fragmentShader.replace('#include <map_fragment>',`
      #include <map_fragment>
      #ifdef USE_MAP
      float pits=dot(diffuseColor.rgb,vec3(.30,.59,.11));
      vec2 uv=vMapUv;
      float bloom=.08*sin(48.*uv.x+sin(93.*uv.y))+.09*cos(23.*uv.y+sin(51.*uv.x));
      vec3 bronze=mix(vec3(.051,.042,.022),vec3(.58,.39,.162),smoothstep(.047,.45,pits));
      float green=1.-smoothstep(.04,.205,pits+bloom);
      diffuseColor.rgb=mix(bronze,vec3(.069,.233,.185),green*.89);
      #endif`);
  };
  for(const [r,y] of [[.212,.34],[.18,.37],[.133,.5],[.115,.57],[.11,.583]])
    dress(ring(g,brass,r,.004,0,y,0),'bronze',0xb59f70);
  dress(cyl(g,iron,.014,.254,0,.428,0),'iron',0x675543);
  dress(mesh(g,new T.SphereGeometry(.041,16,12),iron,0,.289,0),'iron',0x826b55);
  plank(g,'bronze',brass,.493,.122,.028,0,.153,-.126);
  label(g,'FLOOD   ALARM',.471,.102,'#392b1e','#edc57d',0,.153,-.109).rotation.x=0;
  s.aim(.128,-.105,1.022,.716,.414);
  return ()=>{}; // 警钟没有响，钟舌始终垂直。
}

function narrowBoat(s){
  const boat=group(s.root),{dress,plank}=joinery(s.world);
  const green=0x304b42,red=0x813428,trim=0xce9a54;
  // A continuous sheer around both ends. Each strake has its own UV band
  // and a narrow outward return at the gunwale.
  const path=[];
  for(const end of [1,-1])for(let i=0;i<=22;i++){
    const a=i*Math.PI/22;
    path.push([end*Math.cos(a),(end>0?.02:-8.05)+end*1.63*Math.sin(a),.111*Math.sin(a)**2]);
  }
  path.push(path[0]);
  function strake(profile,kind,tint){
    const verts=[],uv=[],tri=[];
    for(const [x,z,rise] of path)for(const [width,y] of profile){
      const i=verts.length/3,step=profile.length;
      verts.push(x*width,y+rise,z);uv.push((z+x*.38)*.5,(y+width)*.91);
      if(i>=step&&i%step)tri.push(i-step-1,i-1,i,i-step-1,i,i-step);
    }
    const geo=new T.BufferGeometry();
    geo.setAttribute('position',new T.Float32BufferAttribute(verts,3));
    geo.setAttribute('uv',new T.Float32BufferAttribute(uv,2));
    geo.setIndex(tri);geo.computeVertexNormals();
    const m=dress(mesh(boat,geo,tint),kind,tint);
    m.material.side=T.DoubleSide;
  }
  strake([[.87,-.33],[.951,.119]],'paint',red);
  strake([[.951,.115],[.975,.132],[.976,.219],[.967,.222],[.984,.232],[.99,.313],
    [.979,.32],[.994,.327],[1,.47],[.917,.47],[.907,.249]],'paint',green);
  strake([[.989,.358],[1.002,.363],[1.004,.378],[.992,.381]],'paint',trim);
  strake([[.919,.451],[.891,.46],[.89,.494],[.907,.51],[1.018,.51],[1.027,.49],[1.026,.46],[.99,.458]],'oak',0xc08d60);
  for(let i=-6;i<=6;i++){
    const x=i*.14,end=1.61*Math.sqrt(1-(x/.95)**2);
    plank(boat,'wood',i%3?0xb09472:0x9a7e5d,.138,.068,8.52+end,x,.256,(end-8.52)/2,.004,.61);
  }
  for(const side of [-1,1]){
    for(let i=0;i<=5;i++)plank(boat,'oak',0x896445,.049,.18,.084,side*.894,.373,-i*1.42);
    plank(boat,'paint',green,.07,.866,5.93,side*.802,.719,-5.411);
    plank(boat,'paint',red,.084,.093,5.96,side*.815,.978,-5.413);
    for(let j=0;j<3;j++)
      dress(cyl(boat,brass,.112,.105,side*.817,.748,-3.22-1.72*j),'bronze',brass).rotation.z=Math.PI/2;
  }
  plank(boat,'paint',0x8e3831,1.608,.844,.083,0,.718,-2.46);
  plank(boat,'wood',0x8b6a45,1.78,.082,6.17,0,1.169,-5.417);
  for(const x of [-.36,.36]){
    plank(boat,'paint',green,.616,.68,.054,x,.726,-2.405);
    plank(boat,'paint',trim,.509,.532,.035,x,.741,-2.372);
    plank(boat,'paint',red,.47,.488,.029,x,.741,-2.344);
  }
  plank(boat,'oak',0x926941,1.867,.063,.323,0,.447,-1.427);
  for(const y of [.342,.607])dress(cyl(boat,iron,.107,.041,0,y,1.062),'iron',0x615347);
  dress(cyl(boat,iron,.071,.261,0,.47,1.062),'iron',0x3f3c35);
  for(let j=0;j<4;j++)ring(boat,0xa48a62,.09,.019,0,.373+j*.036,1.062);
  cord(boat,0xa48a62,.019,[[.089,.47,1.07],[.162,.327,.868],[.446,.313,.783],[.588,.32,.61],[.38,.316,.535],[.291,.314,.675],[.614,.315,.416]]);
  shadow(boat,.97,1.05,0,.294,-.09);
  return boat;
}

function canal(s){
  const joe=s.kind==='bow',water=group(s.root);
  const flow=current(water,s.world.qualityName==='low',joe);
  if(!joe){
    const ripples=Array.from({length:4},()=>ring(s.root,0xe2dfc2,1,.012,0,.022,0));
    s.aim(.12,.58,.67,.95);
    return u=>{
      flow(u);
      ripples.forEach((r,i)=>{
        const t=Math.max(0,u-.095*i);
        r.visible=t>0;r.scale.setScalar(.047+.728*t);
        r.material.transparent=true;r.material.opacity=.8*(1-ease(t,.16,.85));
      });
    };
  }
  const actor=s.cast.actors.get('fisherman');
  s.useActor(actor);water.scale.set(16,1,16);
  // Opposite wharf conceals the outer edge of the insert's water plane.
  const quay=group(s.root,-6.84,0,-8.4);
  quay.rotation.y=.69;
  const {plank}=joinery(s.world);
  plank(quay,'brick',0x776357,42,1.66,1,0,.38,0,.026,.29);
  plank(quay,'wood',0x847567,42,.16,1.14,0,1.23,0,.018,.41);
  for(let i=-9;i<10;i++)plank(quay,'wood',0x594739,.26,1.81,.26,i*2,.596,.526);
  const bow=narrowBoat(s);
  s.aim(2.134,1.635,3.856,3.29,.783,-.063);
  return u=>{
    flow(u);bow.position.y=Math.sin(u*7)*.024;
    const ch=actor.ch;ch.object.visible=true;ch.heading=s.heading+Math.PI-.217;
    ch.object.position.copy(s.at(0,.29+bow.position.y,-.086));
    ch.pose?.([['nod_yes',Math.max(0,s.elapsed-.19),.87],['idle_breathing',s.elapsed,.13]]);
    ch.update(0);
  };
}

export function cutaway(s){
  // 背面朝着实景屋顶，避免竖屏退机时穿过室内隔墙。
  s.root.position.y+=8;
  switch(s.kind){
    case 'inquest':case 'hearingNotice':return document(s,s.kind==='hearingNotice');
    case 'shutters':return shutters(s);
    case 'alarmBell':return bell(s);
    default:return canal(s);
  }
}
