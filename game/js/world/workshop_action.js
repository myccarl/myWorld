import * as T from 'three';
import { MailHandoff, mailInsert } from './mail_staging.js';
import { ContactPose } from './leisure_pose.js';
import { actionSeconds, beatClock } from './beat_clock.js';

const v = (x,y,z) => new T.Vector3(x,y,z);
const smooth = T.MathUtils.smootherstep;

// All inserts use the live workshop, cast and clothes. Keep these few props
// between visits and remove them from the shot before the next line.
function makeProps(scene) {
  const root = new T.Group();
  scene.add(root);
  function box(group, colour, w,h,d, x=0,y=0,z=0) {
    const mesh = new T.Mesh(new T.BoxGeometry(w,h,d),new T.MeshStandardMaterial({color:colour}));
    mesh.position.set(x,y,z);
    group.add(mesh);
    return mesh;
  }
  const desk = new T.Group(), coat = new T.Group(), battery = new T.Group();
  root.add(desk,coat,battery);
  box(desk,0x624634,1.18,.065,.63,0,.72,-.56);
  box(desk,0x4b372a,.44,.06,.42,0,.42,0);
  for(const x of [-1,1]) {
    box(desk,0x4f3727,.056,.69,.49,x*.51,.35,-.55);
    box(desk,0x4b372a,.05,.42,.33,x*.16,.21,0);
  }
  const paper=box(desk,0xe5d6b2,.31,.004,.215,.05,.756,-.435);
  const pencil=box(root,0xc69043,.009,.155,.009);
  const ink=new T.Mesh(new T.PlaneGeometry(.31,.215),new T.MeshBasicMaterial({transparent:true}));
  ink.rotation.x=-Math.PI/2;
  ink.position.copy(paper.position);ink.position.y+=.003;
  desk.add(ink);
  const page=document.createElement('canvas');
  page.width=384;page.height=256;
  ink.material.map=new T.CanvasTexture(page);
  // A folded oilskin hangs below the two edges pinched by the handoff rig.
  function cloth(width,height,x,y,z,tilt,colour) {
    const geo=new T.PlaneGeometry(width,height,18,8),p=geo.attributes.position;
    for(let i=0;i<p.count;i++){
      const u=p.getX(i),v=p.getY(i),drop=.5-v/height;
      const folds=Math.sin(u*77+drop*.9)+.55*Math.cos(u*125-drop);
      p.setXYZ(i,u*(.95+.13*drop),v+.008*folds*drop,.009*folds*(.4+drop));
    }
    geo.computeVertexNormals();
    const sheet=new T.Mesh(geo,new T.MeshStandardMaterial({color:colour,roughness:.65,side:T.DoubleSide}));
    sheet.position.set(x,y,z);sheet.rotation.z=tilt;coat.add(sheet);
  }
  cloth(.29,.296,0,-.123,-.014,.055,0x584630);
  cloth(.29,.28,0,-.113,.002,0,0x84714a);
  cloth(.166,.277,-.06,-.113,.017,-.015,0x796741);
  cloth(.070,.16,-.061,-.032,.037,.81,0x9a865b);
  cloth(.068,.137,.064,-.033,.036,-.74,0x8c784b);
  for(let i=0;i<3;i++){
    const button=new T.Mesh(new T.CylinderGeometry(.008,.008,.004,10),new T.MeshStandardMaterial({color:0xb69b6b}));
    button.rotation.x=Math.PI/2;button.position.set(.007,-.087-i*.065,.029);coat.add(button);
  }
  box(battery,0x2d3536,.29,.21,.19);
  for(const x of [-.105,.105]){
    box(battery,0x826743,.025,.22,.20,x);
    box(battery,0xc29959,.04,.034,.04,x,.12);
  }
  const bandage=new T.Mesh(new T.CylinderGeometry(.047,.046,.078,12),
    new T.MeshStandardMaterial({color:0xcfc3ab}));
  root.add(bandage);
  return {root,desk,coat,pencil,battery,bandage,ink,ctx:page.getContext('2d')};
}

export class WorkshopAction {
  constructor(context) {
    Object.assign(this,context);
    this.hands={hero:new ContactPose(),player:new ContactPose()};
    this.exchange=new MailHandoff();
  }

  start(act,seconds) {
    const a=this.cast.actors.get('hero'),p=this.player;
    if(!a?.entry || !a.ch.object.visible || !actionSeconds[act.do])return null;
    this.props??=makeProps(this.world.scene);
    this.cast.anticipate(a);
    this.act=act;
    this.actor=a;
    this.time=0;
    this.drawn=-1;
    this.home={position:a.ch.object.position.clone(),heading:a.homeHeading,playerHeading:p.heading,
      anim:p.forcedAnim,frozen:p.frozen};
    const seated=act.do==='write'||act.do==='palm';
    const {root,desk,pencil,coat,battery,bandage,ink,ctx}=this.props;
    root.visible=true;
    desk.visible=seated;
    ink.visible=pencil.visible=act.do==='write';
    coat.visible=act.do==='give';
    coat.scale.setScalar(1);
    battery.visible=act.do==='carry';
    bandage.visible=act.side==='l';
    ctx.clearRect(0,0,384,256);
    ctx.strokeStyle='#273447';ctx.lineWidth=3;ctx.beginPath();
    ink.material.map.needsUpdate=true;
    // Work on a clear patch just inside the workshop door. Stage the reverse
    // shot on the same axis whether the writer is the player or the mechanic.
    const pos=p.position.clone();
    const heroWrites=seated && act.who==='hero';
    const feet=pos.clone().add(seated&&!heroWrites?v(1.05,0,.15):v(0,0,heroWrites?1.42:.89));
    this.cast.summon('hero',feet,0);
    p.frozen=true;p.heading=Math.PI;p.forcedAnim=seated&&!heroWrites?'sit':'idle';
    this.cast.gesture('hero',heroWrites?'sit':act.do==='talk'?'talk':act.do==='carry'?'carry':'idle',
      act.do==='talk'?1.65:Infinity,act.face==='player'?p.position:null);
    a.ch.play(heroWrites?'sit':'idle',true);a.ch.update(0);
    p.ch.heading=p.heading;p.ch.play(p.forcedAnim,true);p.ch.update(0);
    if(seated){
      desk.position.copy(heroWrites?feet:pos);
      desk.rotation.y=heroWrites?0:Math.PI;
      desk.updateMatrixWorld(true);
    }
    const look=seated?desk.localToWorld(v(.05,.81,-.43)):pos.add(v(0,1.19,.44));
    let offset=v(1.13,.37,-.06),width=.95;
    if(seated){offset.set(heroWrites?.37:-.37,.54,heroWrites?.32:-.32);width=.54;}
    if(act.do==='give'){look.y-=.074;width=.89;}
    if(act.shot==='face'){look.copy(feet);look.y+=1.51;offset.set(.65,.12,-.91);width=.72;}
    if(act.shot==='two'){offset.set(2.04,.21,-.57);width=1.78;}
    if(act.do==='carry'){offset.set(-1.85,.17,-1.02);look.y+=.14;width=1.16;}
    this.insert={look,offset,width};
    this.frameShot();
    this.clock=beatClock(actionSeconds[act.do],seconds,()=>{
      this.restore();
      this.time=actionSeconds[act.do];
      this.frame(0);
    },act.hold);
    return this.clock;
  }

  frameShot() {
    const {look,offset,width}=this.insert;
    this.aspect=this.follow.camera.aspect;
    mailInsert(this.follow,look.clone().add(offset),look,width);
    this.shot=this.follow.shot;
  }

  restore() {
    if(!this.act)return;
    for(const hand of Object.values(this.hands))hand.reset();
  }

  leave() {
    if(!this.act)return;
    this.restore();
    this.props.root.visible=false;
    const h=this.home,p=this.player,a=this.actor;
    a.gesture=null;a.gestureUntil=a.talkUntil=0;
    this.cast.summon('hero',h.position,h.heading);
    p.heading=h.playerHeading;p.forcedAnim=h.anim;p.frozen=h.frozen;
    a.ch.play(a.anchorAnim||'idle',true);p.ch.play(h.anim||'idle',true);
    if(this.follow.shot===this.shot)this.follow.clearShot();
    this.act=null;
  }

  frame(dt) {
    if(!this.act)return;
    if(this.aspect!==this.follow.camera.aspect)this.frameShot();
    const {do:move,who,side='r'}=this.act;
    const t=this.time=Math.min(actionSeconds[move],this.time+this.clock.tick(dt));
    const a=this.actor.ch,p=this.player,feet=a.object.position;
    const {coat,desk,bandage,pencil,battery,ink,ctx}=this.props;
    const hand=this.hands[who];
    const writer=who==='hero'?a:p.ch;
    if(move==='write'&&writer.clipLength?.('desk_write')){
      writer.pose([['desk_write',t,.28],['sit',t,.72]]);writer.update(0);
    }
    if(move==='carry'&&a.clipLength?.('box_hold')){
      a.pose([['box_hold',t,.68],['idle_breathing',t,.32]]);a.update(0);
    }
    this.hands.player.bind(p.ch);this.hands.hero.bind(a);
    const local=(x,y,z)=>desk.localToWorld(v(x,y,z));
    if(move==='give'){
      const mid=p.position.clone().lerp(feet,.5);mid.y+=1.15;
      this.exchange.pose(coat,mid,v(0,0,-1),a,p.ch,this.hands.hero,this.hands.player,t,true,.31,side);
      if(this.act.cover){
        const f=smooth(t,.72,2.52);
        coat.position.lerp(p.position.clone().add(v(0,1.51,-.08)),f);
        coat.scale.set(1+1.12*f,1+1.36*f,1);
        coat.quaternion.slerp(new T.Quaternion(),f);
        for(const sign of [-1,1]){
          const corner=coat.localToWorld(v(.112*sign,0,0));
          hand.solve(sign<0?'r':'l',false,corner,feet.clone().add(v(.4*sign,1.2,-.12)));
        }
      }
      if(side==='l'){
        hand.solve('r',false,feet.clone().add(v(-.06,1.27,-.15)),feet.clone().add(v(.36,.91,-.06)));
        const wrist=hand.bones.hand_r,elbow=hand.bones.lowerarm_r;
        if(wrist&&elbow){
          wrist.getWorldPosition(bandage.position);
          const dir=elbow.getWorldPosition(v()).sub(bandage.position).normalize();
          bandage.quaternion.setFromUnitVectors(T.Object3D.DEFAULT_UP,dir);
        }
      }
    }else if(move==='write'){
      const u=smooth(t,.23,2.18),circle=who==='hero';
      const xAt=k=>circle ? .04*Math.cos(k*19) : -.078+k*.199+.003*Math.sin(k*139);
      const zAt=k=>circle ? .031*Math.sin(k*19) : .006*Math.sin(74*k)+.005*Math.cos(172*k);
      const lift=.085*(1-smooth(t,0,.23)+smooth(t,2.18,2.45));
      const point=local(xAt(u),.76+lift,-.435+zAt(u));
      pencil.quaternion.copy(desk.quaternion);
      pencil.rotateZ(-.41);pencil.rotateX(.22);
      const axis=v(0,1,0).applyQuaternion(pencil.quaternion);
      const grip=hand.pinchPaper('r',point.clone().addScaledVector(axis,.047),
        v(-1,0,0).applyQuaternion(desk.quaternion),v(0,1,0),local(.38,.78,-.04),1);
      pencil.position.copy(grip).addScaledVector(axis,.0305);
      // A skip or a long frame must still leave the complete stroke on the page.
      const end=Math.floor(u*192);
      if(this.drawn<end){
        ctx.beginPath();
        for(let i=Math.max(0,this.drawn);i<=end;i++){
          ctx.lineTo(192+(xAt(i/192)-.05)*384/.31,128+zAt(i/192)*256/.215);
        }
        ctx.stroke();this.drawn=end;ink.material.map.needsUpdate=true;
      }
    }else if(move==='palm'){
      const f=smooth(t,0,.8)*(1-smooth(t,1.86,2.65));
      hand.solve('r',false,local(.14,.81+.13*(1-f),-.12-.27*f),local(.39,.8,-.08));
    }else if(move==='step'){
      const adjust=Math.sin(Math.PI*smooth(t,0,1.28));
      for(const sign of [-1,1])this.hands.player.solve(sign>0?'l':'r',false,
        p.position.clone().add(v(.16*sign,.95+.55*adjust,.23)),p.position.clone().add(v(.38*sign,1,0)));
      const step=smooth(t,1.15,1.85);
      feet.x=p.position.x-.52*step;
      this.actor.gesture=step>0&&step<1?'walk':'idle';
      if(step>0)a.heading=Math.PI/2;
    }else if(move==='carry'){
      const up=smooth(t,0,1.47);
      battery.position.copy(feet).add(v(.293,1.064+.465*up,-.37+.24*up));
      hand.brace('r',battery.position.clone().add(v(.063,-.107,0)),v(0,0,-1),v(0,-1,0),feet.clone().add(v(.51,1.11,-.06)));
      if(up<.92)hand.brace('l',battery.position.clone().add(v(-.14,-.04,0)),v(0,0,-1),v(-1,0,0),feet.clone().add(v(-.33,.96,0)),1-smooth(up,.51,.92));
    }
  }
}
