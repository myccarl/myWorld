// The pilot commands an altitude. The burner first heats the envelope; net
// buoyancy then accelerates the basket. Height and vertical velocity stay in SI.
const clamp=(v,a,b)=>Math.max(a,Math.min(b,v));
const damp=(a,b,rate,dt)=>a+(b-a)*(1-Math.exp(-rate*dt));
const smooth=(v,a,b)=>{const t=clamp((v-a)/(b-a),0,1);return t*t*(3-2*t);};
const neutral=.40;

export class BalloonFlight {
  constructor(){
    this.reset(true);
  }
  reset(onGround){
    this.burn=0;this.heat=onGround ? .23 : neutral;this.vy=0;
    this.settle=onGround ? .45 : 0;
    this.windX=0;this.windZ=0;this.site=null;this.nextScan=0;
  }
  wind(time,phase,height,clearance,landed){
    const upper=smooth(height,4,28);
    const angle=.35+.34*Math.sin(time*.026+phase*.48)+upper*1.22;
    const rate=landed?0:(.27+.70*upper)*(.85+.15*Math.sin(time*.57+height*.11))*smooth(clearance,.10,2.1);
    this.windX=Math.cos(angle)*rate;this.windZ=Math.sin(angle)*rate;
  }
  lift(dt,height,target,site,speed,landed){
    const min=site.minimum,requested=clamp(Math.max(min,target),min,38);
    const error=requested-height,clearance=height-site.floor;
    const nearTouchdown=site.safe&&target<=site.floor+.12;
    const resting=landed&&nearTouchdown;
    // Vent first to descend; add enough heat near the landing patch to arrest
    // the fall. The small terminal descent remains visible from the basket.
    const down=nearTouchdown ? .13+1.52*smooth(clearance,.04,2.6) : 1.8;
    const wanted=clamp(error*1.15,-down,2.5);
    const burn=resting?0:clamp(neutral+.20*wanted+.49*(wanted-this.vy),0,1);
    this.burn=damp(this.burn,burn,7.5,dt);
    this.heat=damp(this.heat,this.burn,this.heat<this.burn?2.8:2.35,dt);
    this.vy=clamp(this.vy+((this.heat-neutral)*6.1-this.vy*1.08)*dt,-1.95,2.65);
    const y=clamp(height+this.vy*dt, Math.min(height,min),38);
    if(y<=min+.0001&&this.vy<0 || y>=38&&this.vy>0)this.vy=0;
    const contact=nearTouchdown&&y<site.floor+.025&&Math.abs(this.vy)<.18&&Math.abs(speed)<.42;
    this.settle=contact?this.settle+dt:0;
    return y;
  }
  groundAt(x,z,yaw,ground,colliders,sea,time){
    // The complete basket footprint must be supported before giving the exit
    // prompt. Cache locally; the nearby NPC colliders are refreshed on expiry.
    const s=this.site;
    if(s&&time<this.nextScan&&Math.hypot(x-s.x,z-s.z)<.15&&Math.abs(yaw-s.yaw)<.09)return s;
    const c=Math.cos(yaw),n=Math.sin(yaw);
    let floor=sea,lowest=Infinity,reason='';
    for(const [side,fore] of [[0,0],[-.75,-.69],[.75,-.69],[-.75,.69],[.75,.69]]){
      const g=ground.probe(x+c*side+n*fore,z-n*side+c*fore,48,80);
      if(!g||g.y<sea+.19){reason='水面';continue;}
      floor=Math.max(floor,g.y);lowest=Math.min(lowest,g.y);
      if(!allowedGround.test(g.material))reason='建筑或障碍物';
      else if(g.ny<.956&&!reason)reason='坡面太陡';
    }
    if(!reason&&floor-lowest>.23)reason='地面不平';
    let overhead=floor;
    for(const b of colliders){
      if(x<b.min.x-1.22||x>b.max.x+1.22||z<b.min.z-1.22||z>b.max.z+1.22)continue;
      if(b.max.y<floor-.1)continue;
      overhead=Math.max(overhead,b.max.y);reason='旁边有障碍';
    }
    const safe=!reason;
    this.nextScan=time+.18;
    return this.site={x,z,yaw,floor,safe,reason,minimum:safe?floor:overhead+2.55};
  }
}
const allowedGround=/^(grass_ground|grass_distant_hills|sand_damp_beach|dirt_gravel_road|stone_pave_road|Packed lane shoulder|Tidal shingle)$/;
