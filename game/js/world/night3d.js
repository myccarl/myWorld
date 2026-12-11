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

  geometry(){
    const hero=this.cast.actors.get('hero');
    if(!hero?.ch.object.visible)return null;
    const p=hero.ch.object.position,h=hero.homeHeading??hero.ch.heading;
    const front=v(-Math.sin(h),0,-Math.cos(h)),right=v(Math.cos(h),0,-Math.sin(h));
    const point=(side,forward,height)=>p.clone().addScaledVector(right,side).addScaledVector(front,forward).add(v(0,height,0));
    return {point,h};
  }

  frame(close){
    const plan=this.geometry();if(!plan)return;
    const {point}=plan;
    const look=close?point(.02,.02,1.28):point(.48,-.27,1.25);
    let best,score=-Infinity;
    // The table and the drawers can occlude an otherwise plausible shoulder
    // angle. Test the face sightline before placing the camera, including on resume.
    const face=point(0,0,1.31);
    for(const [side,forward,height] of (close?[[1.03,.86,1.48],[-1.03,.86,1.48],[1.26,.35,1.51]]:
      [[1.86,1.03,1.65],[-1.72,1.26,1.67],[1.90,.32,1.65]])){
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
    this.lights.setDeskFill(point(.76,.82,1.62));
  }

  enterNode(node,scene){
    if(scene.id!=='s08_night'){this.leave();return;}
    this.hub=!!node.hub;
    if(node===scene.nodes.n1){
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

  leave(){
    if(this.ownsShot&&this.follow.shot===this.ownsShot)this.follow.clearShot();
    this.ownsShot=null;this.hub=false;this.lights.setDeskFill(null);
  }

  async run(node,ctx,fallback){
    const plan=this.geometry();if(!plan)return fallback();
    this.hub=false;
    const {point,h}=plan,seat=point(.85,-.12,0);
    this.player.placeAt(point(1.09,-.59,.22));this.player.heading=h;
    this.frame(true);
    const shot=this.ownsShot;
    let sat=false;
    const obs=new MutationObserver(()=>{
      if(!sat&&document.querySelector('.silence.sat')){
        sat=true;this.player.placeAt(seat);this.player.heading=h;
        this.player.frozen=true;this.player.forcedAnim='sit';
      }
    });
    obs.observe(document.querySelector('#app'),{subtree:true,attributes:true,attributeFilter:['class'],childList:true});
    try{return await fallback();}
    finally{
      obs.disconnect();
      if(this.ownsShot===shot){this.player.frozen=false;this.player.forcedAnim=null;}
    }
  }
}
