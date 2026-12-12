import * as T from 'three';
import {mergeGeometries} from 'three/addons/utils/BufferGeometryUtils.js';
import {MailPerformance} from './mail_performance.js';
import {counterWireless} from './mail_props.js';
import {ContactPose} from './leisure_pose.js';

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

function chair(){
  const wood=new T.MeshStandardMaterial({color:0x665040,roughness:.86});
  const bars=[];
  function box(w,h,d,x,y,z){bars.push(new T.BoxGeometry(w,h,d).translate(x,y,z));}
  box(.43,.041,.40,0,.433,0);
  for(const x of [-.176,.176]){
    box(.035,.42,.035,x,.21,-.16);box(.036,.88,.036,x,.44,.167);
  }
  box(.38,.105,.029,0,.78,.17);box(.35,.035,.028,0,.633,.17);
  box(.355,.031,.029,0,.18,.16);
  const chair=new T.Mesh(mergeGeometries(bars),wood);bars.forEach(g=>g.dispose());
  chair.castShadow=true;chair.receiveShadow=true;return chair;
}

export class ShopScenes{
  constructor({world,player,cast,follow,audio}){
    Object.assign(this,{world,player,cast,follow,audio});
    this.face=new MailPerformance();this.ik=new ContactPose();this.saves=new Map();
    this.a=V();this.b=V();this.extra=V();this.pole=V();this.target=V();
  }
  props(){
    if(this.root)return;
    this.root=new T.Group();this.root.name='Elsie’s shop seats';
    const first=chair();this.chairs=[first,first.clone()];
    this.radio=counterWireless({shopFittings:true});this.radio.position.set(10.795,1.246,7.125);
    const book=new T.Mesh(new T.BoxGeometry(.23,.024,.166),new T.MeshStandardMaterial({color:0x71513b,roughness:.91}));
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
    const actor=this.cast.actors.get(kind==='workshop'?'hero':'elsie');
    if(actor?.entry&&actor.modelState!=='ready'&&actor.modelState!=='fallback')return this.cast.loadModel(actor);
  }
  line(line,node){
    if(!this.active)return;
    const i=node.say?.indexOf(line);if(i>=0)this.idx=i;this.who=line[0];this.elapsed=0;
    if(this.kind==='workshop'&&i===node.say.length-1){this.kind='doorstep';this.stage='';this.frameKey='';}
  }
  restore(){this.face.restore();this.ik.reset();}
  leave(){
    if(!this.active)return;
    this.restore();this.face.clear();this.root.visible=false;
    for(const [a,s] of this.saves)if(a.entry===s.entry){
      a.ch.object.position.copy(s.pos);a.ch.heading=s.yaw;a.mode=s.mode;a.target=s.target;a.anchorAnim=s.anim;a.homeHeading=s.homeHeading;
    }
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
      this.book.position.set(10.72,1.166,6.88);this.book.visible=inside;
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
  frame(dt){
    this.elapsed=(this.elapsed||0)+dt;
    const p=this.player,elsie=this.cast.actors.get('elsie'),alf=this.cast.actors.get('hero');
    const arrangeKey=this.kind+'/'+this.id+(this.id==='shop'&&this.idx>=3?' seated':'');
    if(this.stage!==arrangeKey){this.stage=arrangeKey;this.arrange();this.frameKey='';}
    let other=this.kind==='workshop'?alf:elsie;
    if(this.kind==='shop'&&this.who==='玛莎太太')other=this.cast.actors.get('granny');
    if(this.kind==='shop'&&(this.who==='hero'||this.id==='buy2'&&this.idx===0)&&alf?.entry)other=alf;
    headPoint(p.ch,this.a);
    if(other?.entry)headPoint(other.ch,this.b);
    else{this.b.copy(this.cast.anchorPos('npc_hero_desk').p);this.b.y+=.94;}
    const key=this.kind+'/'+this.id+'/'+other?.id+'/'+(this.follow.camera.aspect<1?'vertical':'horizontal');
    if(key!==this.frameKey){this.frameKey=key;this.compose(this.a,this.b);}
    const voice=this.audio.voiceHandle?.opening?.()??0;
    if(other?.entry&&this.kind!=='workshop')this.face.apply(other.ch,{role:'player',dt,listener:this.a,warmth:this.id==='sister'?.3:.06,opening:this.who===other.def.speaker?voice:0});
    this.face.apply(p.ch,{role:'player',dt,listener:this.b,opening:this.who==='me'?voice:0});
    if(this.id==='shop'&&this.idx===0&&elsie?.entry){
      const c=this.chairs[0];
      c.position.copy(p.position);c.translateZ(.34+.29*(1-T.MathUtils.smoothstep(this.elapsed,0,1.35)));
      c.getWorldPosition(this.target);this.target.y+=.78;
      this.pole.copy(elsie.ch.object.position);this.pole.y+=.97;this.pole.z-=.3;
      this.ik.bind(elsie.ch);if(this.ik.bones.hand_r)this.ik.solve('r',false,this.target,this.pole);
    }
  }
}
