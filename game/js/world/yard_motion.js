import * as T from 'three';

const {smoothstep:fade,clamp,lerp}=T.MathUtils;
const v=()=>new T.Vector3();
const sides=['l','r'];
// Fractions of the untrimmed takes. The wrist peaks are on different source
// frames. Put each one inside the existing contact window, not at clip end.
const peaks={jab:14/52,cross:20/64,hook:16/60};
const stride={box_step:.50,box_step_back:.31,box_step_left:.20,box_step_right:.24};
const sequence=['box_idle',...Object.keys(stride),...Object.keys(peaks),'block','dodge',
  'hit_head','hit_body','knockdown','get_up','taunt'];
const envelope=(x,a,b,c,d)=>fade(x,a,b)*(1-fade(x,c,d));

// Each boxer owns a very small animation timeline. Only game time advances it,
// including hit stop. Movement and scoring stay with YardSparring.
export class YardMotion {
  constructor(boxer){
    this.boxer=boxer;
    this.last=v();this.delta=v();this.pt=v();this.pole=v();this.goal=v();
    this.shoulder=v();this.wrist=v();this.shoe=new T.Quaternion();this.layers=[];
    this.clear();
  }
  clear(){
    this.clock=0;this.phase=0;this.walk=0;this.stride='box_step';
    this.hit=null;this.guard=0;this.attack=null;this.aim=0;
    this.layers.length=0;this.started=false;
  }
  ready(ch){
    if(this.actor!==ch){
      this.actor=ch;
      this.available=!!ch.clipLength&&sequence.every(n=>ch.clipLength('yard_'+n)>0);
    }
    return this.available;
  }
  react(head){
    this.hit={name:head?'hit_head':'hit_body',t:0,length:head?.44:.28};
  }
  // Higher layers take their weight proportionally from all the ones below.
  layer(name,fraction,weight=1){
    if(weight<=.00001)return;
    const id='yard_'+name;
    if(weight===1)this.layers.length=0;
    else for(const row of this.layers)row[2]*=1-weight;
    this.layers.push([id,this.actor.clipLength(id)*clamp(fraction,0,1),weight]);
  }
  feet(dt,pos){
    const {forward,right}=this.boxer;
    const d=this.delta.subVectors(pos,this.started?this.last:pos);
    this.last.copy(pos);this.started=true;
    const x=d.dot(right),z=d.dot(forward),dist=Math.hypot(x,z);
    if(dt>0){
      const speed=dist/dt;
      if(speed>.085){
        const next=Math.abs(z)>Math.abs(x)?z>0?'box_step':'box_step_back':x>0?'box_step_right':'box_step_left';
        if(next!==this.stride&&this.walk<.05)this.stride=next;
        // A brief change of direction should not restart both feet mid-step.
        if(next!==this.stride&&(this.phase<.08||this.phase>.94))this.stride=next;
        this.phase=(this.phase+Math.min(dist/stride[this.stride],dt*2.7))%1;
      }
      this.walk=T.MathUtils.damp(this.walk,fade(speed,.025,.32),18,dt);
    }
    this.layer('box_idle',(this.clock/2.2)%1);
    this.layer(this.stride,this.phase,this.walk);
  }
  punch(attack){
    const {name,u,heavy}=attack;
    const player=this.boxer.mitts.player;
    const peak=peaks[name],at=player?.475:.42;
    // Let the partner show the weight transfer during the original cue.
    const wind=player?0:fade(u,heavy?-1.25:-.75,0);
    const time=u<at?lerp(.095*wind,peak,fade(u,player?.105:0,at)):
      peak+(1-peak)*Math.pow((u-at)/(1-at),1.45);
    const blend=lerp(.68*wind,1,fade(u,0,.24))*(1-fade(u,.71,1));
    // A punch stopped on the guard has less shoulder travel. Otherwise
    // the recorded lunge carries the shoulder almost through the wrist.
    const check=attack.covered?envelope(u,.15,.33,.60,.82):0;
    this.layer(name,time,blend*(1-.38*check));
    this.aim=attack.covered?check:envelope(u,player?.28:.19,at-.025,.53,.78)*blend;
    this.side=name==='cross'?'r':'l';
    this.high=heavy;
  }
  // The down and rising takes both contain long waits. Blend them while
  // supine, then spend the remaining recovery time on the actual push-off.
  fall(t){
    const up=fade(t,.69,1.10);
    this.layer('knockdown',Math.min(.92,t*1.14),fade(t,0,.15));
    this.layer('get_up',.25+.51*clamp((t-.85)/1.73,0,1),up);
    if(t>2.38)this.layer('box_idle',(this.clock/2.2)%1,fade(t,2.38,2.68));
  }
  play(dt,ch,pos,yaw,{attack=null,block=0,dodge=0,down=null,signal=false}={}){
    const b=this.boxer;
    b.pose.bind(ch);b.mitts.bind(ch);
    b.forward.set(-Math.sin(yaw),0,-Math.cos(yaw));
    b.right.set(Math.cos(yaw),0,-Math.sin(yaw));
    this.clock+=dt;
    this.layers.length=0;this.aim=0;
    this.feet(dt,pos);
    if(signal)this.layer('taunt',this.clock/1.05,envelope(this.clock,.05,.22,.71,1.05)*.82);
    this.guard=T.MathUtils.damp(this.guard,block,32,dt);
    if(this.guard>.001)this.layer('block',.115+.014*Math.sin(this.clock*5),this.guard);
    if(dodge>0){
      const u=1-dodge/.32;
      // Use the first slip and rise, without the second retreat in the take.
      this.layer('dodge',.31*u,envelope(u,0,.18,.67,1));
    }
    if(this.hit){
      const u=(this.hit.t+=dt)/this.hit.length;
      this.layer(this.hit.name,.88*u,envelope(u,0,.22,.54,1));
      if(u>=1)this.hit=null;
    }
    this.attack=attack;
    if(attack)this.punch(attack);
    if(down!=null)this.fall(down);
    if(this.clock<.15){
      const weight=fade(this.clock,0,.15);
      for(const row of this.layers)row[2]*=weight;
      this.layers.push(['idle',0,1-weight]);
    }
    ch.heading=yaw;ch.pose(this.layers);ch.update(dt);
    this.place(pos,down);
    for(let i=0;i<2;i++){
      const side=sides[i];
      const support=down!=null&&down>.35&&down<2.1;
      b.mitts.fit(i,side,b.forward,b.right,side===this.side?this.aim:0,support?pos.y:undefined);
    }
  }
  place(pos,down){
    const b=this.boxer,{pelvis}=b.pose.bones;
    b.hip=pelvis;b.hipsRest.copy(pelvis.position);
    const p=pelvis.getWorldPosition(this.pt).sub(pos);
    // The full lunges were recorded with half a metre of travel. Keep the
    // pivot, rise and lateral weight transfer inside the playable stance.
    let z=p.dot(b.forward),x=p.dot(b.right);
    if(down!=null){
      const stretch=envelope(down,0,.72,1.28,2.42);
      z=-.43*stretch;x*=.48;
      p.y-=.07*fade(down,0,.12)*(1-fade(down,.72,1.1));
    }else{
      const advance=this.attack?.covered ? .065-.10*this.aim : .065;
      z=clamp(z,-.085,advance);
      x=clamp(x,-.115,.115);
    }
    p.set(0,p.y,0).addScaledVector(b.forward,z).addScaledVector(b.right,x).add(pos);
    pelvis.position.copy(pelvis.parent.worldToLocal(p));
    pelvis.updateWorldMatrix(false,false);
    if(this.attack&&this.attack.u>0)this.shortenStep(pos);
  }
  shortenStep(pos){
    const b=this.boxer,bones=b.pose.bones;
    for(const s of sides){
      const foot=bones['foot_'+s],goal=foot.getWorldPosition(this.goal);
      const z=this.pt.copy(goal).sub(pos).dot(b.forward);
      const limit=s==='l'?.345:.37;
      if(Math.abs(z)<=limit)continue;
      // Keep the recorded toe roll and knee direction as the boot comes in.
      goal.addScaledVector(b.forward,clamp(z,-limit,limit)-z);
      foot.getWorldQuaternion(this.shoe);
      bones['calf_'+s].getWorldPosition(this.pole).addScaledVector(b.forward,.23);
      b.pose.solve(s,true,goal,this.pole);
      b.pose.orient(foot,this.shoe);
    }
  }
  // The receiving wrist can yield to a glove brushing past the guard.
  yieldGuard(incoming){
    const b=this.boxer;
    for(const [i,s] of sides.entries()){
      if(this.side===s&&this.aim>.1)continue;
      const glove=b.gloves[i],d=glove.position.distanceTo(incoming);
      if(d>=.183)continue;
      const sign=i?1:-1;
      const pole=b.pose.bones['lowerarm_'+s].getWorldPosition(this.pole);
      const hand=b.pose.bones['hand_'+s].getWorldPosition(this.wrist);
      const p=this.pt.subVectors(glove.position,incoming);
      p.addScaledVector(b.right,sign*.055).normalize();
      this.goal.copy(hand).addScaledVector(p,.187-d);
      b.pose.solve(s,false,this.goal,pole.addScaledVector(b.right,sign*.05));
      b.mitts.fit(i,s,b.forward,b.right,0);
    }
  }
  // Solve the last part of the arc against the other actor's current pose.
  // Limit the wrist's radius and use the recorded elbow as the bend guide.
  contact(pos,other,defending){
    const parried=defending&&this.boxer.mitts.player;
    if(this.aim<=0)return;
    const b=this.boxer,i=this.side==='r'?1:0,s=this.side;
    const bones=b.pose.bones,glove=b.gloves[i],hook=this.attack.name==='hook';
    const upper=bones['upperarm_'+s],lower=bones['lowerarm_'+s],joint=bones['hand_'+s];
    const target=other.pose.bones[this.high?'head':'spine_03'];
    const p=target.getWorldPosition(this.goal);
    p.y+=this.high?.046:.065;
    let depth=clamp(p.sub(pos).dot(b.forward)-(defending?.31:this.high?.17:.19),.52,.90);
    if(parried){
      // The retreating partner receives the punch on the raised mitt.
      // Stop short of the chest so this goes through the glove contact test.
      const gap=this.pt.subVectors(other.pose.ch.object.position,pos).dot(b.forward);
      depth=Math.min(depth,Math.max(.47,gap-.47));
    }
    const side=clamp(p.dot(b.right),-.12,.12)+(i?1:-1)*(hook?.06:.045);
    p.set(0,p.y,0).addScaledVector(b.forward,depth).addScaledVector(b.right,side).add(pos);
    const hand=joint.getWorldPosition(this.wrist);
    upper.getWorldPosition(this.shoulder);
    lower.getWorldPosition(this.pole);
    const span=this.pole.distanceTo(this.shoulder)+this.pole.distanceTo(hand);
    // Intercept the lunge before it has passed the defence. The wrist offset
    // is measured after placing the padded glove, separately for both rigs.
    p.sub(glove.position).multiplyScalar(this.aim).add(hand).sub(this.shoulder);
    p.clampLength(span*.45,span*(hook?.91:.978)).add(this.shoulder);
    this.pole.addScaledVector(b.right,(i?1:-1)*(hook?.23:.045)*this.aim);
    this.pole.y-=(hook?.03:parried?.32:.13)*this.aim;
    b.pose.solve(s,false,p,this.pole);
    b.mitts.fit(i,s,b.forward,b.right,this.aim);
    if(!defending)other.motion.yieldGuard(glove.position);
  }
}
