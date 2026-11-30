// World-space wake drawn into a small moving patch of the existing ocean.
// Samples remain at their emission positions while the hull turns or coasts.
import * as T from 'three';

const SPAN=18, PIXELS=192, LIFE=4.4, EDDY_LIFE=2.65;
export class BoatWake {
  constructor(ocean){
    this.uniforms=ocean?.uniforms;
    this.canvas=document.createElement('canvas');
    this.canvas.width=this.canvas.height=PIXELS;
    this.ctx=this.canvas.getContext('2d');
    this.texture=new T.CanvasTexture(this.canvas);
    this.texture.generateMipmaps=false;this.texture.minFilter=T.LinearFilter;
    this.bow=[];this.eddies=[];this.now=0;this.nextDraw=0;
    if(this.uniforms)this.uniforms.uWakeMap.value=this.texture;
  }
  clear(){
    this.bow.length=this.eddies.length=0;
    if(this.uniforms){
      this.uniforms.uWakeOn.value=0;
      this.uniforms.uHull.value.set(1e5,1e5,0,1);
    }
  }
  hull(position,yaw,speed){
    if(Math.abs(speed)<.22)return;
    const sign=Math.sign(speed),dx=-Math.sin(yaw)*sign,dz=-Math.cos(yaw)*sign;
    const x=position.x+dx*.89,z=position.z+dz*.89;
    const prev=this.bow.at(-1);
    if(prev&&prev.dir===sign&&this.now-prev.t<.32&&Math.hypot(x-prev.x,z-prev.z)<.31)return;
    this.bow.push({x,z,dx,dz,dir:sign,t:this.now,power:Math.min(1,Math.abs(speed)/2.3)});
  }
  stroke(point,yaw,side,power){
    this.eddies.push({x:point.x,z:point.z,yaw,side,t:this.now,power:Math.min(1,Math.abs(power)),reverse:power<0});
  }
  update(dt,centre,yaw){
    if(!this.uniforms)return;
    this.uniforms.uHull.value.set(centre.x,centre.z,Math.sin(yaw),Math.cos(yaw));
    this.now+=dt;
    if(this.now<this.nextDraw)return;
    this.nextDraw=this.now+1/24;
    while(this.bow.length&&this.now-this.bow[0].t>LIFE)this.bow.shift();
    while(this.eddies.length&&this.now-this.eddies[0].t>EDDY_LIFE)this.eddies.shift();
    const on=this.bow.length+this.eddies.length>0;
    this.uniforms.uWakeOn.value=on?1:0;
    if(!on)return;
    const ctx=this.ctx, scale=PIXELS/SPAN;
    const x=Math.round(centre.x*scale)/scale-SPAN/2,z=Math.round(centre.z*scale)/scale-SPAN/2;
    this.uniforms.uWakeBounds.value.set(x,z,1/SPAN);
    ctx.setTransform(1,0,0,1,0,0);ctx.clearRect(0,0,PIXELS,PIXELS);
    ctx.setTransform(scale,0,0,scale,-x*scale,-z*scale);
    // A single texture fetch gives the shader two different lifetimes: red
    // for entrained air, green for water whose surface has been disturbed.
    ctx.lineCap='round';
    for(const side of [-1,1]){
      let prev;
      for(const s of this.bow){
        const age=this.now-s.t,spread=side*(.19+age*(.32+.34*s.power));
        const bx=s.x-s.dz*spread,bz=s.z+s.dx*spread;
        if(prev&&s.t-prev.t<.48&&prev.dir===s.dir&&Math.hypot(bx-prev.x,bz-prev.z)<1.5){
          ctx.beginPath();ctx.moveTo(prev.x,prev.z);ctx.lineTo(bx,bz);
          ctx.globalAlpha=(1-age/LIFE)**1.3*(.28+.53*s.power);
          ctx.strokeStyle='#00ff00';ctx.lineWidth=.19+.07*age;ctx.stroke();
          if(age<2.6){
            ctx.globalAlpha=(1-age/2.6)**1.45*(.24+.60*s.power);
            ctx.strokeStyle='#ffe000';ctx.lineWidth=.082+.035*age;ctx.stroke();
          }
        }
        prev={x:bx,z:bz,t:s.t,dir:s.dir};
      }
    }
    for(const e of this.eddies){
      const age=this.now-e.t, life=age/EDDY_LIFE;
      ctx.save();ctx.translate(e.x,e.z);ctx.rotate(-e.yaw);ctx.scale(e.side,e.reverse?-1:1);
      ctx.translate(.09*age,.13*age);ctx.rotate(.28+.68*life);
      const radius=.15+.32*age,length=.24+.40*age;
      ctx.globalAlpha=e.power*(1-life)**1.3*.78;
      ctx.strokeStyle='#00ff00';ctx.lineWidth=.12+.06*age;
      ctx.beginPath();ctx.ellipse(0,0,radius,length,0,.15,5.0-.66*life);ctx.stroke();
      // The blade leaves a broken crescent at the leading edge and a smaller
      // curl beside its tip. Only the surface disturbance survives the bubbles.
      if(age<1.9){
        ctx.globalAlpha=e.power*(1-age/1.9)**1.55;
        ctx.strokeStyle='#ff9900';ctx.lineWidth=.083+.02*age;
        ctx.beginPath();ctx.ellipse(0,0,radius,length,0,.39,2.7);ctx.stroke();
        ctx.globalAlpha*=.60;
        ctx.beginPath();ctx.ellipse(.04,-.02,radius*.61,length*.53,-.29,3.25,5.36);ctx.stroke();
      }
      ctx.restore();
    }
    ctx.globalAlpha=1;
    this.texture.needsUpdate=true;
  }
}
