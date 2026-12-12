import * as T from 'three';
import {ContactPose} from './leisure_pose.js';

const v=()=>new T.Vector3(),up=v().set(0,1,0);
const {smoothstep,clamp}=T.MathUtils;

// Lock each loaded heel in world space until toe-off. A short reach limit
// lets the shoe roll out instead of dragging a locked leg around a corner.
export class FootPlant {
  constructor(ch){
    this.ik=new ContactPose({chainOnly:true});
    this.ik.bind(ch);
    this.root=v();this.pole=v();this.target=v();this.normal=v();
    this.align=new T.Quaternion();this.shoe=new T.Quaternion();
    const b=this.ik.bones;
    this.feet=['l','r'].map(side=>({
      foot:b['foot_'+side],knee:b['calf_'+side],side,rest:ch.standingFeet[side]?.height,
      pin:v(),previous:v(),sampled:false,locked:false,release:false,lift:0
    }));
  }
  clear(){
    this.ik.reset();
    for(const f of this.feet){f.locked=false;f.release=false;f.lift=0;f.sampled=false;}
  }
  solve(ch,ground,dt,grounded){
    if(!grounded||!ground||ch.shot||ch.mode==='scrub'||dt>.16||
       !/^(idle|talk|walk|jog|run|carry|carrywalk|lean|wave)$/.test(ch.cur)){
      this.clear();return;
    }
    const root=ch.object.getWorldPosition(this.root);
    for(const f of this.feet){
      if(!f.foot||!f.knee||!f.rest)continue;
      const goal=f.foot.getWorldPosition(this.target);
      const above=goal.y-root.y-f.rest;
      // In the captured first step the heel sweeps forward close to
      // the ground. Keep toe clearance until horizontal motion eases.
      const speed=f.sampled&&dt>0?Math.hypot(goal.x-f.previous.x,goal.z-f.previous.z)/dt:0;
      f.previous.copy(goal);f.sampled=true;
      const swing=smoothstep(speed,.48,1.55)*(1-smoothstep(above,.025,.060));
      const stance=(1-smoothstep(above,.024,.061))*(1-swing);
      if(above>.052||swing>.8){f.locked=false;f.release=false;}
      if(!f.locked&&!f.release&&above<.025&&speed<.64){f.locked=true;f.pin.copy(goal);}
      if(f.locked){
        const reach=Math.hypot(f.pin.x-goal.x,f.pin.z-goal.z);
        const weight=stance*(1-smoothstep(reach,.066,.148));
        goal.x+=(f.pin.x-goal.x)*weight;goal.z+=(f.pin.z-goal.z)*weight;
        if(reach>.148){f.locked=false;f.release=true;}
      }
      const hit=ground.probe(goal.x,goal.z,root.y+.34,.66);
      if(!hit||hit.ny<.73){f.locked=false;continue;}
      const floor=hit.y-root.y;
      const slope=clamp(floor,-.095,.19);
      f.lift+=(slope-f.lift)*(1-Math.exp(-dt*24));
      // The ankle rests a little higher in the fitted boot than in bind.
      const level=root.y+f.rest+.014;
      goal.y=Math.max(level+Math.min(slope,.16)-.008,
        goal.y+f.lift+(level-goal.y)*stance);
      goal.y=Math.max(goal.y,level+slope-.009+.028*swing);
      if(!stance&&Math.abs(goal.y-root.y-f.rest-above)<.001)continue;
      const pole=f.knee.getWorldPosition(this.pole);
      pole.x-=.33*Math.sin(ch.heading);pole.z-=.33*Math.cos(ch.heading);
      f.foot.getWorldQuaternion(this.shoe);
      this.ik.solveChain(this.ik.bones['thigh_'+f.side],f.knee,f.foot,goal,pole);
      this.normal.copy(ground.normal);
      if(this.normal.y<0)this.normal.negate();
      this.normal.lerp(up,1-.80*stance).normalize();
      this.align.setFromUnitVectors(up,this.normal);
      this.shoe.premultiply(this.align);
      this.ik.orient(f.foot,this.shoe);
    }
  }
}
