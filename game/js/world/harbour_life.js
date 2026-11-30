import * as T from 'three';

import { PierFlock } from './harbour_gulls.js';

const schoolSites=[[-14.6,56],[-17,73],[-4.6,65],[-25,84]];
const clamp=T.MathUtils.clamp;
const TAU=2*Math.PI;

// One soft elliptical ripple per rise, with gaps in its rim. All schools
// share both the texture and the instance pool.
function risePool(parent){
  const size=64, data=new Uint8Array(size*size*4);
  for(let y=0;y<size;y++)for(let x=0;x<size;x++){
    const u=(x+.5)/size*2-1,v=(y+.5)/size*2-1;
    const r=Math.hypot(u,v), angle=Math.atan2(v,u);
    const broken=.04+.96*T.MathUtils.smoothstep(.5+.32*Math.sin(2*angle)+.18*Math.cos(5*angle+.8),.16,.77);
    const edge=.79+.035*Math.sin(3*angle+.5);
    const arc=Math.exp(-((r-edge)**2)/.0019)*broken
      +.38*Math.exp(-((r-.50)**2)/.0018)*Math.max(0,Math.cos(angle-.8));
    const k=(y*size+x)*4;
    data[k]=190;data[k+1]=211;data[k+2]=197;data[k+3]=Math.round(Math.min(1,arc)*190);
  }
  const tex=new T.DataTexture(data,size,size);
  tex.needsUpdate=true;tex.generateMipmaps=true;tex.magFilter=T.LinearFilter;tex.minFilter=T.LinearMipmapLinearFilter;
  tex.colorSpace=T.SRGBColorSpace;
  const geo=new T.PlaneGeometry(1,1);geo.rotateX(-Math.PI/2);
  const mat=new T.MeshBasicMaterial({map:tex,transparent:true,depthWrite:false,blending:T.AdditiveBlending});
  const mesh=new T.InstancedMesh(geo,mat,24);
  mesh.instanceMatrix.setUsage(T.DynamicDrawUsage);mesh.count=0;mesh.frustumCulled=false;mesh.renderOrder=2;parent.add(mesh);
  return mesh;
}

function mulletGeometry(){
  const pos=[],colors=[],idx=[],sides=10;
  const back=new T.Color(0x536f70),flank=new T.Color(0xabc0b6),belly=new T.Color(0xcbd0be);
  function vertex(x,y,z,c){pos.push(x,y,z);colors.push(c.r,c.g,c.b);return pos.length/3-1;}
  const stations=[[-.20,.006,.009],[-.16,.031,.040],[-.092,.048,.061],[-.013,.054,.067],
    [.06,.044,.049],[.126,.022,.026],[.154,.010,.018]];
  for(let j=0;j<stations.length;j++){
    const [z,w,h]=stations[j];
    for(let n=0;n<sides;n++){
      const a=n*TAU/sides,ny=Math.sin(a),c=flank.clone().lerp(ny>0?back:belly,Math.abs(ny));
      if(Math.abs(ny)<.1)c.multiplyScalar(.70); // dark longitudinal stripe
      vertex(w*Math.cos(a),h*ny,z,c);
      if(!j)continue;
      const i=j*sides+n,k=j*sides+(n+1)%sides;
      idx.push(i-sides,k-sides,k,i-sides,k,i);
    }
  }
  function fin(outline,colour){
    const k=pos.length/3,c=new T.Color(colour);
    for(const [x,y,z] of outline)vertex(x,y,z,c);
    for(let j=1;j<outline.length-1;j++)idx.push(k,k+j,k+j+1);
  }
  fin([[0,.016,.142],[0,.075,.223],[0,.008,.201],[0,0,.169]],0x74857c);
  fin([[0,-.016,.142],[0,-.062,.221],[0,-.005,.202],[0,0,.169]],0x839186);
  fin([[0,.061,-.040],[0,.097,-.018],[0,.053,.040]],0x5d746f);
  for(const side of [-1,1]){
    fin([[side*.030,.014,-.16],[side*.035,.022,-.145],[side*.041,.013,-.14],[side*.035,.006,-.149]],0x243432);
    fin([[side*.043,.003,-.075],[side*.073,-.023,-.013],[side*.043,-.011,-.047]],0x8d9e95);
  }
  const g=new T.BufferGeometry();g.setAttribute('position',new T.Float32BufferAttribute(pos,3));
  g.setAttribute('color',new T.Float32BufferAttribute(colors,3));g.setIndex(idx);g.computeVertexNormals();return g;
}

function school(parent,x,z,i,level,geometry,material){
  const fish=new T.InstancedMesh(geometry,material,9);
  fish.instanceMatrix.setUsage(T.DynamicDrawUsage);fish.frustumCulled=false;parent.add(fish);
  const members=Array.from({length:fish.count},(_,j)=>{
    const angle=(j*2.40+i*.73)%TAU, radius=.25+.24*Math.sqrt(j);
    return {x:x+Math.cos(angle)*radius,z:z+Math.sin(angle)*radius,angle,radius,
      burst:0,dx:0,dz:0,linger:0,dashAge:2,surfaced:false,heading:angle};
  });
  return {fish,members,x,z,i,alarm:0,centre:new T.Vector3(x,level,z)};
}

export class HarbourLife {
  constructor(parent,level,surfaceY){
    this.level=level;this.surfaceY=surfaceY;this.time=0;this.stillTime=0;
    const fishBody=mulletGeometry();
    const scales=new T.MeshStandardMaterial({vertexColors:true,roughness:.43,metalness:.19,side:T.DoubleSide});
    this.schools=schoolSites.map(([x,z],i)=>school(parent,x,z,i,level,fishBody,scales));
    this.rises=risePool(parent);
    this.rippleSlots=Array.from({length:24},()=>({x:0,z:0,age:Infinity,size:0,angle:0}));
    this.rippleIndex=0;
    this.flock=new PierFlock(parent,surfaceY,point=>this.startle(point,.73));
    this.gulls=this.flock.birds;
    this.dummy=new T.Object3D();this.target=new T.Vector3();this.tint=new T.Color();
  }
  rise(x,z,size,angle){
    Object.assign(this.rippleSlots[this.rippleIndex],{x,z,size,angle,age:0});
    this.rippleIndex=(this.rippleIndex+1)%this.rippleSlots.length;
  }
  stroke(point,effort){
    this.stillTime=0;this.startle(point,effort);
  }
  startle(point,effort){
    const force=clamp(effort,0,1);
    // A light check disturbs only fish immediately beside the blade.
    const reach=1.0+5.4*force*force;
    for(const s of this.schools){
      if(Math.hypot(s.centre.x-point.x,s.centre.z-point.z)>reach+2)continue;
      for(const f of s.members){
        const x=f.x-point.x,z=f.z-point.z,d=Math.hypot(x,z);
        if(d>=reach)continue;
        const impulse=force*(.4+.6*(1-d/reach));
        if(impulse<=f.burst)continue;
        const angle=Math.atan2(x,z)+.55*Math.sin(f.angle);
        f.dx=Math.sin(angle);f.dz=Math.cos(angle);f.burst=impulse;
        f.linger=.10+Math.min(.36,d*.065);f.dashAge=0;s.alarm=Math.max(s.alarm,impulse);
      }
    }
  }
  updateFish(dt,player,ride,speed,yaw){
    const t=this.time;
    this.stillTime=ride==='boat'&&Math.abs(speed)<.34 ? this.stillTime+dt : 0;
    const calm=T.MathUtils.smoothstep(this.stillTime,1.5,5.5);
    const sinYaw=Math.sin(yaw),cosYaw=Math.cos(yaw);
    for(const s of this.schools){
      s.alarm=Math.max(0,s.alarm-dt*.26);
      const west=s.x<-10;
      const lane=x=>west?Math.min(-12.6,x):Math.max(-7.3,x);
      let cx=s.x+1.25*Math.sin(t*.15+s.i),cz=s.z+.96*Math.cos(t*.13+s.i);
      const nearby=(player.x< -10)===west && Math.hypot(player.x-s.x,player.z-s.z)<10;
      if(nearby && calm){
        // Feed along the shoreward bow quarter, where the fish can be seen
        // from the normal trailing camera and are clear of the gunwale.
        const side=Math.abs(sinYaw)>.2?Math.sign(sinYaw):(west?-1:1);
        const shoulder=side*(2.26+.24*Math.sin(t*.48));
        const bx=player.x-sinYaw*1.4+cosYaw*shoulder;
        const bz=player.z-cosYaw*1.4-sinYaw*shoulder;
        cx=T.MathUtils.lerp(cx,lane(bx),calm);cz=T.MathUtils.lerp(cz,clamp(bz,46,90),calm);
      }
      s.centre.x=T.MathUtils.damp(s.centre.x,cx,1.05,dt);
      s.centre.z=T.MathUtils.damp(s.centre.z,cz,1.05,dt);
      s.fish.visible=Math.hypot(s.centre.x-player.x,s.centre.z-player.z)<42;
      for(let i=0;i<s.members.length;i++){
        const f=s.members[i], oldX=f.x, oldZ=f.z;
        const sweep=t*.52+f.angle,formX=s.centre.x+Math.cos(sweep)*f.radius;
        const formZ=s.centre.z+Math.sin(sweep)*f.radius*.70;
        if(f.linger>0)f.linger-=dt;
        else if(f.burst>0){
          f.dashAge+=dt;f.x+=f.dx*f.burst*6.8*dt;f.z+=f.dz*f.burst*6.8*dt;
          f.burst=Math.max(0,f.burst-dt*.54);
        }
        const gather=.86*(1-f.burst)**3;
        f.x=lane(T.MathUtils.damp(f.x,formX,gather,dt));
        f.z=clamp(T.MathUtils.damp(f.z,formZ,gather,dt),45,93);
        if(!s.fish.visible)continue;
        const motion=Math.hypot(f.x-oldX,f.z-oldZ);
        if(motion>.00001){
          const angle=Math.atan2(oldX-f.x,oldZ-f.z)-f.heading;
          f.heading+=Math.atan2(Math.sin(angle),Math.cos(angle))*(1-Math.exp(-dt*7));
        }
        const feeding=nearby&&calm>.35,phase=t*(feeding?2.2:1.25)+i*1.89+s.i;
        const roll=Math.max(0,Math.sin(phase))**5;
        const flee=f.burst>.20&&f.linger<=0;
        const breach=Math.sin(Math.PI*Math.min(1,f.dashAge/.44));
        let lift=flee?-.10-.08*f.burst+(.18+.32*f.burst)*breach:
          -.106+roll*(feeding?.154:.14);
        if(ride==='boat'){
          const dx=f.x-player.x,dz=f.z-player.z;
          const across=dx*cosYaw-dz*sinYaw,along=dx*sinYaw+dz*cosYaw;
          // Fish that pass beneath the keel stay submerged all the way
          // through it; surface feeding resumes beyond the oarlocks.
          if(Math.abs(across)<.89 && Math.abs(along)<2.1)lift=-.40;
        }
        const surfaced=lift>.018;
        if(surfaced&&!f.surfaced)this.rise(f.x,f.z,flee?.68:.43,f.heading);
        f.surfaced=surfaced;
        this.dummy.position.set(f.x,this.surfaceY(f.x,f.z)+lift,f.z);
        this.dummy.rotation.set(flee?-.16*f.burst:.09*Math.cos(phase),f.heading,roll*.72,'YXZ');
        this.dummy.scale.setScalar(.82+.065*(i%4));
        this.dummy.updateMatrix();s.fish.setMatrixAt(i,this.dummy.matrix);
      }
      if(s.fish.visible)s.fish.instanceMatrix.needsUpdate=true;
    }
    this.drawRises(dt);
  }
  drawRises(dt){
    let count=0;
    for(const r of this.rippleSlots){
      if(r.age>=1.25)continue;
      r.age+=dt;
      const fade=Math.max(0,1-r.age/1.25);
      const y=this.surfaceY(r.x,r.z);
      const sx=(this.surfaceY(r.x+.18,r.z)-y)/.18,sz=(this.surfaceY(r.x,r.z+.18)-y)/.18;
      this.dummy.position.set(r.x,y+.026,r.z);
      this.dummy.quaternion.setFromUnitVectors(T.Object3D.DEFAULT_UP,this.target.set(-sx,1,-sz).normalize());
      this.dummy.rotateY(r.angle);
      const width=r.size*(.42+1.45*r.age);
      this.dummy.scale.set(width,1,width*.76);this.dummy.updateMatrix();
      this.rises.setMatrixAt(count,this.dummy.matrix);
      this.rises.setColorAt(count,this.tint.setRGB(fade*.75,fade*.82,fade*.78));count++;
    }
    this.rises.count=count;
    if(count){this.rises.instanceMatrix.needsUpdate=true;this.rises.instanceColor.needsUpdate=true;}
  }
  update(dt,player,mood,ride=null,speed=0,yaw=0) {
    this.time+=dt;
    this.updateFish(dt,player,ride,speed,yaw);
    this.flock.update(dt,player,mood,ride,speed,this.schools);
  }
}
