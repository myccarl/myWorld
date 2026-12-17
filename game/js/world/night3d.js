// The regular dialogue and silence system own timing, choice and voice. These
// cameras sit inside the workshop and share the existing practical light.
import * as THREE from 'three';

const v=(x=0,y=0,z=0)=>new THREE.Vector3(x,y,z);

export class Night3D {
  constructor({player,follow,cast,lights,input}){
    Object.assign(this,{player,follow,cast,lights,input});
    this.ray=new THREE.Raycaster();
    this.ownsShot=null;
  }

  geometry(anchor){
    const hero=this.cast.actors.get('hero');
    if(!anchor&&!hero?.ch.object.visible)return null;
    const p=anchor?.p??hero.ch.object.position,h=anchor?.heading??hero?.homeHeading??hero?.ch.heading??0;
    const front=v(-Math.sin(h),0,-Math.cos(h)),right=v(Math.cos(h),0,-Math.sin(h));
    const point=(side,forward,height)=>p.clone().addScaledVector(right,side).addScaledVector(front,forward).add(v(0,height,0));
    return {point,h};
  }

  // Same local coordinates as the tea insert, before the cup reaches
  // the face. The opposite wall and the actor's face are out of frame
  // in the first shot and must already be linked for the second one.
  sipCameras(){
    const camera=this.follow.camera.clone(),p=this.player;
    const point=(x,y,z)=>v(x,y,z).applyAxisAngle(THREE.Object3D.DEFAULT_UP,p.heading).add(p.position);
    camera.fov+=10;camera.updateProjectionMatrix();
    const pour=camera.clone();
    pour.position.copy(point(.085,1.44,-.10));
    pour.lookAt(point(0,1.199,-.51));pour.updateMatrixWorld(true);
    camera.position.copy(point(-.74,1.345,-.60));
    camera.lookAt(point(0,1.199,-.51));camera.updateMatrixWorld(true);
    const raised=camera.clone();
    raised.position.copy(point(-.72,1.77,-.44));
    raised.lookAt(point(.02,1.62,-.19));raised.updateMatrixWorld(true);
    return [pour,camera,raised];
  }

  speech(node,line){
    const i=node.speech?.indexOf(line)??-1;
    this.frame(true,i<0?'listener':this.score[i]);
  }

  frame(close,angle,anchor){
    this.angle=angle;
    if(angle==='lamp'||angle==='deskLight'){
      // Existing hut fixtures are in town coordinates. Cut across the room
      // rather than dollying through the visitor and the cabinet.
      const sofa=angle==='lamp',portrait=this.follow.camera.aspect<1;
      const eye=sofa?v(portrait?43.62:42.46,1.44,28.27):v(45.29,1.492,31.27);
      const look=sofa?v(40.61,.632,29.52):v(46.183,1.389,32.666);
      this.follow.setShot(eye,look);
      this.follow.camera.position.copy(eye);this.follow.shotLook.copy(look);
      this.ownsShot=this.follow.shot;
      this.lights.setDeskFill(sofa?v(41.8,1.72,29.16):v(46.12,1.53,32.51));
      return;
    }
    const plan=this.geometry(anchor);if(!plan)return;
    const {point}=plan;
    const look=close?point(.02,.02,1.28):point(.48,-.27,1.25);
    const farewell=!anchor&&this.farewell;
    const lenses={
      listener:[1.2,.72,1.29],profile:farewell?[.76,.50,1.30]:[1.02,.37,1.29],wide:[1.48,1.13,1.39],
      eyes:[.42,.84,1.27],reverse:[-1.11,.88,1.36]
    };
    let best,score=-Infinity;
    // The table and the drawers can occlude an otherwise plausible shoulder
    // angle. Test the face sightline before placing the camera, including on resume.
    const face=point(0,0,1.31);
    const base=close?[[1.03,.86,1.48],[-1.03,.86,1.48],[1.26,.35,1.51]]:
      [[1.86,1.03,1.65],[-1.72,1.26,1.67],[1.90,.32,1.65]];
    if(lenses[angle])base.unshift(lenses[angle]);
    for(const [side,forward,height] of base){
      const eye=point(side,forward,height),dir=eye.clone().sub(face),distance=dir.length();
      this.ray.set(face,dir.normalize());this.ray.near=.10;this.ray.far=distance+.12;
      const obstacle=this.player.ground.firstHit(this.ray);
      const usable=obstacle?Math.max(.24,obstacle.distance-.16):distance;
      const quality=Math.min(usable/distance,1);
      if(quality>score){score=quality;best=face.clone().addScaledVector(dir,Math.min(usable,distance));}
      if(quality===1)break;
    }
    const push=best.clone().lerp(look,.07);
    this.follow.setShot(best,look,{pushTo:push,duration:45});
    this.follow.camera.position.copy(best);this.follow.shotLook.copy(look);
    this.follow.camera.lookAt(look);this.follow.camera.updateMatrixWorld();
    this.ownsShot=this.follow.shot;
    this.lights.setDeskFill(farewell?point(.33,.96,1.72):point(.76,.82,1.62));
  }

  enterNode(node,scene){
    if(scene.id!=='s08_night'){this.leave();return;}
    this.hub=!!node.hub;
    this.farewell=node===scene.nodes.stay_end;
    this.score=node===scene.nodes.night_shot?['profile','wide','eyes','reverse']:
      node===scene.nodes.night_hand?['eyes','listener','profile','wide']:['wide','profile','eyes','listener'];
    if(this.farewell){
      // A resumed farewell must start on the same visitor stool as a live vigil.
      const plan=this.geometry();
      if(plan){this.player.placeAt(plan.point(.85,-.12,0));this.player.heading=plan.h;}
    }else if(node===scene.nodes.leave_end){
      const plan=this.geometry();
      if(plan){this.player.placeAt(plan.point(1.09,-.59,.22));this.player.heading=plan.h;}
    }else if(node===scene.nodes.n1){
      const plan=this.geometry();
      if(plan){this.player.placeAt(plan.point(1.36,-.80,.18));this.player.heading=plan.h;}
    }
    this.frame(!this.hub && node!==scene.nodes.n1);
  }

  update(){
    if(this.hub&&this.ownsShot&&(this.input.move.x||this.input.move.y)){
      if(this.follow.shot===this.ownsShot)this.follow.clearShot();
      this.ownsShot=null;
    }
  }

  releaseSeat(){
    if(!this.session)return;
    const {anim,frozen,observer}=this.session;
    observer?.disconnect();
    this.player.frozen=frozen;this.player.forcedAnim=anim;
    this.session=null;
  }

  leave(){
    if(this.ownsShot&&this.follow.shot===this.ownsShot)this.follow.clearShot();
    this.releaseSeat();this.ownsShot=null;this.hub=false;this.lights.setDeskFill(null);
  }

  async run(node,ctx,fallback){
    const plan=this.geometry();if(!plan)return fallback();
    this.hub=false;
    const {point,h}=plan,seat=point(.85,-.12,0);
    this.player.placeAt(point(1.09,-.59,.22));this.player.heading=h;
    this.frame(true);
    const session=this.session={anim:this.player.forcedAnim,frozen:this.player.frozen};
    let sat=false;
    const obs=new MutationObserver(()=>{
      if(!sat&&document.querySelector('.silence.sat')){
        sat=true;this.player.placeAt(seat);this.player.heading=h;
        this.player.frozen=true;this.player.forcedAnim='sit';
      }
    });
    session.observer=obs;
    obs.observe(document.querySelector('#app'),{subtree:true,attributes:true,attributeFilter:['class'],childList:true});
    try{return await fallback();}
    finally{
      obs.disconnect();
      if(this.session===session)this.releaseSeat();
    }
  }
}
