import * as T from 'three';

const ease=T.MathUtils.smootherstep;
const shortest=a=>Math.atan2(Math.sin(a),Math.cos(a));

// Only used at a stationary bike-to-boat transfer. Keep both actual poses as
// blend endpoints, rather than moving the camera straight to the oarlocks.
export class DockBoarding {
  constructor(l){
    const p=l.player,ch=p.ch,hull=l.rides.boat.root;
    this.from=p.position.clone();this.heading=p.heading;this.time=0;
    this.across=Math.atan2(this.from.x-hull.position.x,this.from.z-hull.position.z);
    this.duration=.85+.16*Math.hypot(this.from.x-hull.position.x,this.from.z-hull.position.z);
    this.offset=ch.object.position.clone();this.rotation=ch.object.quaternion.clone();
    this.bones=[];
    ch.object.traverse(o=>{if(o.isBone)this.bones.push({bone:o,from:o.quaternion.clone(),mix:new T.Quaternion()});});
    this.bodyPos=new T.Vector3();this.bodyQ=new T.Quaternion();
  }
  step(l,dt){
    const u=Math.min(1,(this.time+=dt)/this.duration),p=l.player,ch=p.ch,boat=l.rides.boat,h=boat.root;
    h.position.y=l.surface(h.position.x,h.position.z);
    const crossing=ease(u,0,.83),sit=ease(u,.57,1);
    p.position.lerpVectors(this.from,h.position,crossing);
    p.position.y+=.20*Math.sin(crossing*Math.PI);
    p.heading=this.heading+shortest(this.across-this.heading)*ease(u,0,.34)+shortest(h.rotation.y+Math.PI-this.across)*sit;
    ch.heading=p.heading;ch.pitch=0;ch.lean=0;ch.object.position.set(0,0,0);
    ch.play(u<.59?'walk':'sit');ch.update(dt);
    const stood=ease(u,0,.30);
    if(stood<1){
      ch.object.position.lerp(this.offset,1-stood);ch.object.quaternion.slerp(this.rotation,1-stood);
      for(const b of this.bones)b.bone.quaternion.slerp(b.from,1-stood);
    }
    if(sit>0){
      this.bodyPos.copy(ch.object.position);this.bodyQ.copy(ch.object.quaternion);
      for(const b of this.bones)b.mix.copy(b.bone.quaternion);
      l.basis(p.heading);l.pose.bind(ch);l.seatRower(boat,true);
      ch.object.position.lerp(this.bodyPos,1-sit);ch.object.quaternion.slerp(this.bodyQ,1-sit);
      for(const b of this.bones)b.bone.quaternion.slerp(b.mix,1-sit);
    }
    return u>=1;
  }
}
