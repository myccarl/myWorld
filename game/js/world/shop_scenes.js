import * as T from 'three';
import {mergeGeometries} from 'three/addons/utils/BufferGeometryUtils.js';
import {joinery} from './street_surfaces.js';
import {getConfig} from '../config.js';
import {MailPerformance} from './mail_performance.js';
import {counterWireless} from './mail_props.js';
import {group,box,cyl,ring,label,ease,brass,wood,cream} from './story_objects.js';
import {ContactPose} from './leisure_pose.js';
import {handTakes} from './hand_take.js';
import {TeaTake} from './tea_take.js';

const V=(x=0,y=0,z=0)=>new T.Vector3(x,y,z);
const shopNodes=new Set(['shop','shop_menu','copy_book','buy1','buy2','buy3','buy4','boxes','radio1','radio_plain','radio2','radio_tell','radio_along']);
const bearing=(a,b)=>Math.atan2(a.x-b.x,a.z-b.z);
const faceBone=new WeakMap();
function headPoint(ch,out){
  let head=faceBone.get(ch);
  if(head===undefined){head=ch.object.getObjectByProperty('name','head')||null;faceBone.set(ch,head);}
  if(!head)return ch.object.getWorldPosition(out).addScaledVector(T.Object3D.DEFAULT_UP,1.53);
  head.getWorldPosition(out);out.y+=.069;return out;
}

function chair({plank}){
  const chair=new T.Group();
  const box=(...args)=>plank(chair,'oak',0xc99c70,...args,.005,2);
  box(.43,.041,.40,0,.433,0);
  for(const x of [-.176,.176]){
    box(.035,.42,.035,x,.21,-.16);box(.036,.88,.036,x,.44,.167);
  }
  box(.38,.105,.029,0,.78,.17);box(.35,.035,.028,0,.633,.17);
  box(.355,.031,.029,0,.18,.16);
  return chair;
}

export class ShopScenes{
  constructor({world,player,cast,follow,audio}){
    Object.assign(this,{world,player,cast,follow,audio});
    this.reach=new ContactPose();this.face=new MailPerformance();this.ik=new ContactPose();this.saves=new Map();
    this.a=V();this.b=V();this.extra=V();this.pole=V();this.target=V();
  }
  props(){
    if(this.root)return;
    this.root=new T.Group();this.root.name='Elsie’s shop seats';
    const shop=joinery(this.world),first=chair(shop);this.chairs=[first,first.clone()];
    first.name='Mended chair';
    const tie=new T.MeshStandardMaterial({color:0xffedc1,roughness:.96});
    const loops=[];
    for(let i=0;i<9;i++){
      loops.push(new T.TorusGeometry(.026,.005,6,16).rotateX(-Math.PI/2).rotateZ(.09).translate(-.176,.67+.009*i,.167));
      loops.push(new T.TorusGeometry(.057,.005,6,20).scale(1,.43,1).rotateY(Math.PI/2).translate(-.128+.009*i,.78,.17));
    }
    const thread=new T.Mesh(mergeGeometries(loops),tie);
    for(const g of loops)g.dispose();
    first.add(thread);
    this.radio=counterWireless({shopFittings:true});this.radio.position.set(10.795,1.246,7.125);
    const book=new T.Mesh(new T.BoxGeometry(.23,.024,.166),new T.MeshStandardMaterial({color:0x71513b,roughness:.91}));
    const drawer=this.drawer=group(this.root);
    const shelf=this.shelf=group(this.root,10.78,1.10,6.53);
    shelf.name='Haberdashery / oak counter';
    const timber=(g,c,...args)=>shop.plank(g,'oak',c,...args,.005,2.1);
    const front=(g,y,z)=>{
      timber(g,0xb88757,.465,.104,.032,0,y,z);
      timber(g,0xa47a52,.424,.075,.014,0,y,z-.019);
      for(const x of [-.161,.161]){
        cyl(g,brass,.019,.012,x,y,z-.033).rotation.x=Math.PI/2;
        cyl(g,brass,.009,.027,x,y,z-.042).rotation.x=Math.PI/2;
        ring(g,brass,.022,.003,x,y-.016,z-.055).rotation.x=0;
      }
      timber(g,0x563724,.113,.039,.008,0,y,z-.03);
      label(g,'STOCK',.096,.027,'#d7c697','#4f3424',0,y,z-.035).rotation.set(0,Math.PI,0);
    };
    timber(drawer,0x8c5938,.44,.023,.31,0,0,0);
    front(drawer,.002,-.153);
    for(const x of [-.21,.21])timber(drawer,0xad754c,.02,.078,.28,x,.032,.006);
    timber(shelf,0xc59667,.63,.036,.52,0,0,0);
    timber(shelf,0x785435,.51,.813,.37,0,-.55,.006);
    for(const x of [-.264,.264])timber(shelf,0xaf865b,.052,1.09,.411,x,-.56,.014);
    for(let i=0;i<7;i++)front(shelf,-.196-.114*i,-.199);
    timber(shelf,0x9a6844,.59,.056,.454,0,-.983,0);
    shop.dress(book,'cloth',0xc58651);
    const mug=this.mug=group(this.root);
    cyl(mug,cream,.041,.086,0,.043,0);cyl(mug,0x4a2715,.037,.002,0,.087,0);
    ring(mug,cream,.026,.004,.046,.048,0).rotation.x=0;
    label(book,'GOODS IN',.15,.048,'#b3a17d','#33251e',0,.0126,0);
    box(book,0x342616,.021,.027,.169,-.11,0,0);
    const note=this.note=group(this.world.scene);
    note.visible=false;
    box(note,0xe6d7b5,.228,.006,.144);
    for(const dir of [-1,1]){
      const seam=box(note,0xae986f,.124,.001,.001,dir*.055,-.0031,-.027);
      seam.rotation.y=.57*dir;
    }
    label(note,getConfig().callName,.126,.05,'#e6d7b5','#39291c',0,.0036,.003);
    for(const y of [-.059,.059])box(note,0x806848,.199,.001,.001,0,.0032,y);
    box(note,0x75563a,.025,.001,.024,.087,.0036,-.039);
    this.crate=group(this.root);this.crate.visible=false;
    box(this.crate,wood,.33,.31,.327,0,.159,0);
    for(let i=0;i<6;i++)box(this.crate,0x2d2b2b,.095,.073,.118,(i%3-1)*.091,.327+.018*Math.sin(i),i<3?.06:-.06).rotation.y=i*3;
    this.book=book;this.root.add(...this.chairs,this.radio,book);this.world.scene.add(this.root);
  }
  enter(node,scene){
    const id=Object.keys(scene.nodes).find(k=>scene.nodes[k]===node);
    const kind=scene.id==='s02_town'&&shopNodes.has(id)?'shop':
      scene.id==='s09_daybreak'&&id==='n1'?'workshop':
      scene.id==='s09_daybreak'&&(id==='sister'||id.startsWith('end_'))?'doorstep':null;
    if(!kind){this.leave();return;}
    if(!this.active){const p=this.player;this.saved={position:p.position.clone(),respawn:p.respawnAt.clone(),heading:p.heading,frozen:p.frozen,anim:p.forcedAnim,yaw:this.follow.yawTarget};}
    this.active=true;this.kind=kind;this.id=id;this.stage='';this.frameKey='';this.idx=0;this.who='';
    this.props();
    this.teaT=null;
    const pending=[];
    if(id==='sister'){
      // 斟茶样片：茶具从这一段开头就摆在折凳上，斟茶那句开始动
      pending.push((this.tea??=new TeaTake(this.world)).load()
        .then(()=>{if(this.active&&this.id==='sister')this.tea.show(true);})
        .catch(e=>console.warn('[斟茶] 样片没加载上，退回原来的特写',e)));
    }else this.tea?.show(false);
    const actor=this.cast.actors.get(kind==='workshop'?'hero':'elsie');
    if(actor?.entry&&actor.modelState!=='ready'&&actor.modelState!=='fallback')pending.push(this.cast.loadModel(actor));
    if(pending.length)return Promise.all(pending);
  }
  line(line,node){
    if(!this.active)return;
    this.closeBook?.root.removeFromParent();this.closeBook=null;
    const i=node.say?.indexOf(line);if(i>=0)this.idx=i;this.who=line[0];this.elapsed=0;
    if(this.id==='sister'&&line[2]?.act?.do==='tea'&&this.tea?.root&&this.tea.matches(this.cast.actors.get('elsie')?.ch,this.player.ch))this.teaT=0;
    this.note.visible=this.crate.visible=false;
    if(this.detailKey){this.detailKey=null;this.frameKey='';}
    if(this.kind==='workshop'&&i===node.say.length-1){this.kind='doorstep';this.stage='';this.frameKey='';}
  }
  restore(){this.face.restore();this.ik.reset();this.reach.reset();}
  // 正在播斟茶样片的人：手和手势都是做好的动画，别的系统不再改
  owns(ch){
    if(this.teaT==null)return false;
    return ch===this.player.ch||ch===this.cast.actors.get('elsie')?.ch;
  }
  // 斟茶那句：表演按真实时间走，跨到下一句也接着播。跳过这一句就直接到最后一帧。
  teaAction(seconds){
    if(this.id!=='sister'||!this.tea?.root)return null;
    if(!this.tea.matches(this.cast.actors.get('elsie')?.ch,this.player.ch)){this.tea.show(false);return null;}
    // 同一句内先收钥匙和合账，再切门口的双人镜头。短配音也留够递杯的时间。
    const book=handTakes.select('tea',this.id,this.idx);
    if(book&&this.cast.actors.get('elsie').ch.object.getObjectByName(book.rig)){
      this.closeBook=book;book.dress(this.world);this.teaT=-book.length;
    }else this.teaT=0;
    this.teaRate=Math.min(1.48,Math.max(1,(this.tea.length-this.teaT)/Math.max(1,seconds)));
    return {tick:dt=>dt,done:()=>this.teaT>=this.tea.length,finish:()=>{
      this.teaT=this.tea.length;this.closeBook?.root.removeFromParent();
    }};
  }
  leave(){
    if(!this.active)return;
    this.restore();this.detailKey=null;this.face.clear();this.root.visible=this.note.visible=this.crate.visible=false;
    this.closeBook?.root.removeFromParent();this.closeBook=null;
    this.tea?.show(false);this.teaT=null;
    for(const [a,s] of this.saves)if(a.entry===s.entry){
      a.ch.object.position.copy(s.pos);a.ch.heading=s.yaw;a.mode=s.mode;a.target=s.target;a.anchorAnim=s.anim;a.homeHeading=s.homeHeading;
    }
    for(const a of this.saves.keys())a.ch.play(a.anchorAnim||'idle',true);
    this.saves.clear();
    const p=this.player,s=this.saved;
    p.position.copy(s.position);p.respawnAt.copy(s.respawn);p.heading=s.heading;p.frozen=s.frozen;p.forcedAnim=s.anim;
    if(this.follow.shot===this.shot){this.follow.clearShot();this.follow.yawTarget=s.yaw;}
    this.active=false;this.shot=null;
  }
  positionActor(a,x,z,yaw,anim){
    if(!a?.entry)return;
    if(!this.saves.has(a))this.saves.set(a,{entry:a.entry,pos:a.ch.object.position.clone(),yaw:a.ch.heading,mode:a.mode,target:a.target,anim:a.anchorAnim,homeHeading:a.homeHeading});
    a.mode='static';a.target=null;a.homeHeading=a.ch.heading=yaw;
    a.ch.object.position.set(x,a.home.y,z);this.cast.snapToGround(a.ch.object.position);
    a.anchorAnim=anim;a.ch.play(anim,true);a.ch.update(0);
  }
  arrange(){
    const p=this.player,elsie=this.cast.actors.get('elsie'),alf=this.cast.actors.get('hero');
    this.root.visible=this.kind!=='workshop';
    const sitting=this.id==='sister'||this.id==='shop'&&this.idx>=3;
    if(this.kind==='workshop'){
      const mark=this.cast.anchorPos('npc_hero_desk');if(!mark)return;
      // The near side of the worktop leaves room for Hall beside the chair.
      const side=V(Math.cos(mark.heading),0,-Math.sin(mark.heading));
      p.placeAt(mark.p.clone().addScaledVector(side,.77));p.heading=bearing(p.position,mark.p);
    }else{
      const inside=this.kind==='shop',x=inside?10.24:10.31,z=inside?5.94:4.04;
      p.placeAt(V(x,.07,z));p.heading=-1.17;
      this.positionActor(elsie,inside?11.29:11.39,inside?6.15:4.16,1.12,sitting?'sit':'idle');
      if(inside&&this.id.startsWith('buy')&&this.id!=='buy1'&&alf?.entry)this.positionActor(alf,9.62,5.31,-2.28,'idle');
      const positions=[p.position,elsie?.ch.object.position||p.position];
      for(const [i,c] of this.chairs.entries()){
        c.visible=sitting||i===0;
        c.position.copy(positions[i]);c.rotation.y=i?1.12:p.heading;
        c.translateZ(sitting?.08:.34);
      }
      this.shelf.visible=this.drawer.visible=this.mug.visible=inside;
      this.mug.position.set(10.98,1.118,6.40);
      this.drawer.position.set(10.78,1.025,6.74);
      this.book.position.set(10.78,1.168,6.68);this.book.visible=inside;
    }
    p.frozen=true;p.forcedAnim=sitting?'sit':'idle';p.speed=0;
    p.ch.heading=p.heading;p.ch.play(p.forcedAnim,true);p.ch.update(0);
  }
  // Test candidate close two-shots against the real shelf, lintel and roof.
  // Include the projected head and shoulders of both participants in the fit.
  compose(a,b){
    const cam=this.follow.camera,aspect=cam.aspect,indoor=this.kind==='workshop';
    const tangent=Math.tan(T.MathUtils.degToRad(cam.fov/2));
    const mid=a.clone().lerp(b,.50);mid.y-=indoor?(aspect<1?.17:.035):(aspect<1?.36:.19);
    const span=a.distanceTo(b);
    const ray=new T.Raycaster(),delta=V();
    let best,score=-Infinity;
    const axis=V().subVectors(b,a).setY(0).normalize(),normal=V(-axis.z,0,axis.x);
    if(normal.z>0)normal.negate();
    const directions=indoor?[normal.clone(),normal.clone().negate(),axis.clone().multiplyScalar(.62).add(normal),axis.clone().multiplyScalar(-.62).add(normal),axis.clone().multiplyScalar(.62).sub(normal),axis.clone().multiplyScalar(-.62).sub(normal)]:
      [V(.23,0,-1),V(-.3,0,-1),V(.65,0,-1),V(-.68,0,-1)];
    for(const [i,d] of directions.entries()){
      d.normalize();const side=V(-d.z,0,d.x);
      const projectedSpan=Math.abs(side.dot(V().subVectors(a,b)));
      const dist=Math.max(indoor?1.85:1.40,(projectedSpan+.59)/(2*tangent*aspect)+Math.abs(axis.dot(d))*span*.5);
      const eye=mid.clone().addScaledVector(d,dist);eye.y+=indoor?.22:.16;
      let obstruction=0;
      for(const focus of [a,b,mid]){
        delta.copy(eye).sub(focus);const far=delta.length();ray.set(focus,delta.normalize());ray.far=far;
        const hit=this.player.ground.firstHit(ray);
        if(hit&&hit.distance>.04)obstruction+=Math.max(.25,far-hit.distance);
      }
      const quality=-obstruction*4+projectedSpan*.14-.055*i;
      if(quality>score){score=quality;best=eye;}
    }
    this.follow.setShot(best,mid);cam.position.copy(best);this.follow.shotLook.copy(mid);this.shot=this.follow.shot;
  }
  counter(elsie,dt){
    const hide=this.id==='shop'&&this.idx===0,t=hide?this.elapsed*.67:this.elapsed,show=this.id==='buy1'&&this.idx===2;
    const sealed=this.id==='shop'&&this.idx>0||this.id==='buy1'&&this.idx<2;
    const close=hide?ease(t,2.18,2.52):show?1-ease(t,1.10,1.84):1;
    this.drawer.position.z=6.23+.40*close;
    const open=hide?1-ease(t,1.62,2.18):show?ease(t,1.86,2.38):sealed?0:1;
    this.book.visible=!sealed;
    this.book.position.set(10.78+.048*open,1.052+.081*open,this.drawer.position.z+(6.40-this.drawer.position.z)*open);
    this.book.rotation.y=0;
    const turning=this.id==='shop'&&this.idx===3;
    this.mug.rotation.y=turning?Math.PI*ease(t,.47,1.44):this.id==='shop'?0:Math.PI;
    if(turning&&this.player.ch.clipLength?.('chair_sit')){
      const seated=ease(t,.78,1.39);
      this.player.ch.pose([['chair_sit',1.66+1.12*ease(t,.02,1.1),1-seated],['sit',t,seated]]);
      this.player.ch.update(0);
    }
    if(!turning&&!show&&(!hide||t<1.01))return;
    this.ik.bind(elsie.ch);this.reach.bind(this.player.ch);
    const pouring=show&&t<1.12,grip=turning||pouring;
    const item=grip?this.mug:this.book;
    const delta=pouring?Math.sin(Math.PI*ease(t,0,1.12)):0;
    this.mug.position.set(10.98,1.118,6.40);
    if(pouring&&this.ik.bones.head){
      this.ik.bones.head.getWorldPosition(this.target);
      this.target.x-=.113;this.target.y-=.088;this.target.z-=.036;
      this.mug.position.lerp(this.target,delta);this.mug.rotation.z=-.31*delta;
    }else this.mug.rotation.z=0;
    const pad=item.localToWorld(this.target.set(grip?.062:.092,grip?.049:.01,0));
    const pole=this.pole.copy(elsie.ch.object.position);pole.y+=.9;pole.z+=.17;
    if(grip){
      const grasp=this.ik.gripBar('l',pad,V(-1,0,0),V(0,1,0),pole,V(0,1,0),1,.008);
      this.mug.position.add(grasp.sub(pad));
    }else this.ik.pinchPaper('l',pad,V(-1,0,0),V(0,1,0),pole,1-close*.18);
    if(hide){
      this.pole.copy(this.player.position);this.pole.y+=.96;this.pole.z+=.33;
      const grasp=ease(t,1.006,1.41)*(1-ease(t,1.69,2.12));
      const lip=this.book.localToWorld(this.target.set(-.112,.021,-.054));
      lip.y+=.032+.05*(1-grasp);
      this.reach.brace('r',lip,V(.93,0,.24),V(0,1,0),this.pole,grasp);
      if(t>=2.67){
        if(this.detailKey!=='sisters'){
          this.detailKey='sisters';
          this.compose(this.a,this.b);
        }
        return;
      }
    }
    const key='drawer/'+grip+'/'+pouring;
    if(this.detailKey!==key||this.follow.shot!==this.shot){
      const look=pouring?V(11.18,1.51,6.15):grip?V(10.97,1.17,6.38):V(10.77,1.13,6.32);
      const eye=look.clone().add(pouring?V(-.59,.13,-.63):V(-.06,.52,-.8));
      if(this.follow.camera.aspect<1)eye.z-=.20;
      this.follow.setShot(eye,look);this.shot=this.follow.shot;
      this.follow.camera.position.copy(eye);this.follow.shotLook.copy(look);
      this.detailKey=key;
    }
  }
  farewell(alf){
    const t=this.elapsed,p=this.player,n=this.note;
    const mark=this.cast.anchorPos('npc_hero_desk');
    if(!mark)return;
    n.visible=true;n.rotation.set(0,mark.heading,0,'YXZ');n.position.copy(mark.p);
    n.translateX(.57);n.translateZ(-.43);n.translateY(.84);
    const lift=ease(t,.51,1.26),tuck=this.idx===4?ease(t,1.32,1.8):0;
    this.reach.bind(p.ch);
    const target=this.target.copy(p.position);target.y+=1.234-.21*tuck;
    const sin=Math.sin(p.heading),cos=Math.cos(p.heading);
    // The top edge stays between the fingers outside the right lapel.
    // The lower edge enters the pocket first, clear of the sternum.
    target.x+=cos*.129*tuck-sin*(.31-.092*tuck);
    target.z-=sin*.129*tuck+cos*(.31-.092*tuck);
    n.position.lerp(target,lift);
    n.rotation.x=.57*lift;
    n.visible=tuck<.96;
    const side=this.extra.set(-Math.cos(mark.heading),0,Math.sin(mark.heading));
    const grip=n.localToWorld(this.target.set(.097,.006,.03));
    this.pole.copy(p.position);this.pole.y+=.9;this.pole.addScaledVector(side,-.4);
    const withdraw=tuck*ease(t,1.76,2.13),release=tuck*ease(t,1.93,2.69);
    if(release<1){
      // Slide the wrist away from the jacket before the hand opens.
      // Continue framing the pocket once the envelope is out of sight.
      grip.x+=withdraw*(.063*cos-.096*sin);
      grip.z-=withdraw*(.063*sin+.096*cos);
      const tip=this.reach.pinchPaper('r',grip,side,V(0,1,0),this.pole,ease(t,.18,.57)*(1-release));
      if(t>.5&&n.visible)n.position.addScaledVector(tip.sub(grip),ease(t,.5,.75));
    }
    const detail=t>.77||this.idx===5;
    const key='letter/'+detail+'/'+(this.follow.camera.aspect<1);
    if(this.detailKey!==key||this.follow.shot!==this.shot){
      const look=n.position.clone(),eye=mark.p.clone();
      if(detail){
        eye.copy(n.localToWorld(this.extra.set(-.043,.53,.188)));
      }else{
        look.lerp(this.b,.55);
        eye.addScaledVector(side,-1.46);eye.y+=1.69;
        eye.x-=1.11*Math.sin(mark.heading);eye.z-=1.11*Math.cos(mark.heading);
      }
      this.follow.setShot(eye,look);this.shot=this.follow.shot;
      this.follow.camera.position.copy(eye);this.follow.shotLook.copy(look);
      this.detailKey=key;
    }
    if(detail){
      this.shot.look.copy(n.position);
      this.shot.from.copy(n.localToWorld(this.extra.set(-.043,this.follow.camera.aspect<1?.61:.486,.188)));
      if(tuck){
        const dist=.41+.32*release;
        this.shot.look.y+=.154*release;
        this.shot.from.lerp(n.position.clone().add(V(.345*cos-dist*sin,.276+.23*release,-.345*sin-dist*cos)),ease(tuck,0,.68));
      }
      this.shot.to.copy(this.shot.from);this.follow.camera.position.copy(this.shot.from);
      this.follow.shotLook.copy(n.position);
    }
  }
  seatSister(elsie){
    const p=this.player,c=this.chairs[0],ch=elsie.ch,t=this.elapsed;
    const move=ease(t,.08,.91),sit=ease(t,.77,1.67);
    this.crate.visible=this.idx===0;
    this.crate.position.set(10.47-.56*move,p.position.y,4.48+.19*move);
    c.position.copy(p.position);c.position.x+=.57*(1-move)-.05;c.position.z+=.045;
    for(const body of [ch,p.ch]){
      if(!body.clipLength?.('chair_sit'))continue;
      body.pose([['idle_breathing',t,1-sit],['chair_sit',1.68+1.12*sit,.35*Math.sin(sit*Math.PI)],['sit',t,sit]]);
      body.update(0);
    }
    ch.object.position.x=10.96+.43*ease(t,.57,1.33);
    this.ik.bind(ch);
    if(t<.78){
      this.pole.copy(ch.object.position);this.pole.y+=.875;this.pole.z+=.25;
      this.ik.gripFixture('r',c,this.target.set(.13,.82,.16),this.pole);
    }
  }
  frame(dt){
    this.elapsed=(this.elapsed||0)+dt;
    const p=this.player,elsie=this.cast.actors.get('elsie'),alf=this.cast.actors.get('hero');
    const arrangeKey=this.kind+'/'+this.id+(this.id==='shop'&&this.idx>=3?' seated':'');
    if(this.stage!==arrangeKey){this.stage=arrangeKey;this.arrange();this.frameKey='';}
    let other=this.kind==='workshop'?alf:elsie;
    if(this.kind==='shop'&&this.who==='玛莎太太')other=this.cast.actors.get('granny');
    if(this.kind==='shop'&&(this.who==='hero'||this.id==='buy2'&&this.idx===0)&&alf?.entry)other=alf;
    if(this.id==='sister'&&this.idx<2&&elsie?.entry)this.seatSister(elsie);
    if(this.teaT!==null&&elsie?.entry){
      this.teaT=Math.min(this.tea.length,this.teaT+dt*(this.teaRate||1));
      const book=this.closeBook;
      if(book&&this.teaT<0){
        const ch=elsie.ch,t=book.length+this.teaT;
        if(!book.root.parent){
          this.world.scene.add(book.root);
          book.root.position.copy(ch.object.position);book.root.rotation.y=ch.heading;
        }
        book.pose(ch,t);book.seek(t);
        const f=this.follow,phone=f.camera.aspect<1,key='book/'+phone;
        if(this.detailKey!==key||this.shot!==f.shot){
          const eye=book.root.localToWorld(V().fromArray(phone?book.eyePortrait:book.eye));
          const look=book.root.localToWorld(V().fromArray(book.look));
          f.setShot(eye,look);this.shot=f.shot;f.camera.position.copy(eye);
          f.shotLook.copy(look);this.detailKey=key;
        }
        return;
      }
      if(book){book.root.removeFromParent();this.closeBook=null;}
      this.tea.apply(this.teaT,elsie.ch,p.ch);
      // 镜头：侧面中景，两个人、折凳和茶具都在画里
      const vertical=this.follow.camera.aspect<1,pour=this.teaT<4.4,key='tea/'+vertical+'/'+pour;
      if(this.detailKey!==key||this.follow.shot!==this.shot){
        const eye=pour?V(11.181,1.136,vertical?2.196:2.761):V(10.9,1.32,vertical?.75:1.946);
        const look=pour?V(11.202,.687,3.648):V(10.92,.958,3.95);
        this.follow.setShot(eye,look);this.shot=this.follow.shot;
        this.follow.camera.position.copy(eye);this.follow.shotLook.copy(look);
        this.detailKey=key;
      }
    }
    headPoint(p.ch,this.a);
    if(other?.entry)headPoint(other.ch,this.b);
    else{this.b.copy(this.cast.anchorPos('npc_hero_desk').p);this.b.y+=.94;}
    const key=this.kind+'/'+this.id+'/'+other?.id+'/'+(this.follow.camera.aspect<1?'vertical':'horizontal');
    if(this.teaT==null&&key!==this.frameKey){this.frameKey=key;this.compose(this.a,this.b);}
    const voice=this.audio.voiceHandle?.opening?.()??0;
    if(other?.entry&&this.kind!=='workshop')this.face.apply(other.ch,{role:'player',dt,listener:this.a,warmth:this.id==='sister'?.3:.06,emotion:this.who===other.def.speaker?this.world.film.emotion:null,opening:this.who===other.def.speaker?voice:0});
    this.face.apply(p.ch,{role:'player',dt,listener:this.b,emotion:this.who==='me'?this.world.film.emotion:null,opening:this.who==='me'?voice:0});
    // 入座和你道歉那句用这个侧面中景：椅子和两个人都在画里，不会看成你站在街上
    if(this.id==='sister'&&this.teaT===null&&(this.idx<2||this.who==='me')){
      const look=this.target.set(10.82,1.14,4.1);
      const eye=this.extra.set(10.81,1.28,this.follow.camera.aspect<1?.47:1.75);
      if(this.detailKey!=='sister'||this.follow.shot!==this.shot){
        this.follow.setShot(eye,look);this.shot=this.follow.shot;this.detailKey='sister';
        this.follow.camera.position.copy(eye);this.follow.shotLook.copy(look);
      }
    }
    if(this.kind==='workshop'&&(this.idx===4||this.idx===5))this.farewell(alf);
    if(this.kind==='shop'&&elsie?.entry)this.counter(elsie,dt);
    if(this.id==='shop'&&this.idx===0&&this.elapsed<1.01/.67&&elsie?.entry){
      const c=this.chairs[0];
      const ch=elsie.ch,draw=T.MathUtils.smootherstep(this.elapsed,.10,1.44);
      this.ik.bind(ch);
      // The chair faces the customer. Elsie stands at the back rail.
      c.rotation.y=1.12;c.position.copy(ch.object.position);
      c.translateX(.17);c.translateZ(-.54+.18*draw);
      this.pole.copy(ch.object.position);this.pole.y+=.91;this.pole.z-=.30;
      const waist=this.ik.bones.spine_01;
      if(waist){
        const axis=this.target.set(-Math.cos(ch.heading),0,Math.sin(ch.heading));
        const lean=new T.Quaternion().setFromAxisAngle(axis,.64-.16*draw);
        this.ik.orient(waist,lean.multiply(waist.getWorldQuaternion(new T.Quaternion())));
      }
      const contact=this.ik.gripFixture('r',c,this.target.set(.046,.812,.17),this.pole);
      if(contact){
        c.localToWorld(this.target);
        contact.sub(this.target).setY(0).clampLength(0,.15);
        c.position.add(contact);
      }
      const key='chair/'+(this.follow.camera.aspect<1);
      if(this.detailKey!==key||this.follow.shot!==this.shot){
        const aim=c.position.clone();aim.y+=.88;
        const eye=aim.clone().add(V(.34,.405,-1.08));
        this.follow.setShot(eye,aim);this.shot=this.follow.shot;
        this.follow.camera.position.copy(eye);this.follow.shotLook.copy(aim);
        this.detailKey=key;
      }
    }
  }
}
