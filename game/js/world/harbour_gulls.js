import * as T from 'three';
import {mergeGeometries} from 'three/addons/utils/BufferGeometryUtils.js';

const capY=1.38;
const V=(x=0,y=0,z=0)=>new T.Vector3(x,y,z);
const flat=(a,b)=>Math.hypot(a.x-b.x,a.z-b.z);
const smooth=t=>t*t*(3-2*t);

function piece(geo,colour,position,scale){
  geo.deleteAttribute('uv');
  if(geo.index)geo=geo.toNonIndexed();
  if(scale)geo.scale(...scale);
  if(position)geo.translate(...position);
  const c=new T.Color(colour),rgb=[];
  for(let i=0;i<geo.attributes.position.count;i++)rgb.push(c.r,c.g,c.b);
  geo.setAttribute('color',new T.Float32BufferAttribute(rgb,3));
  return geo;
}
function hull(vertices,indices,colour){
  const g=new T.BufferGeometry();
  g.setAttribute('position',new T.Float32BufferAttribute(vertices,3));g.setIndex(indices);g.computeVertexNormals();
  return piece(g,colour);
}
function egg(x,y,z,w,h,d,colour){
  return piece(new T.SphereGeometry(1,12,8),colour,[x,y,z],[w,h,d]);
}
function rod(a,b,r,colour){
  const dir=V(...b).sub(V(...a));
  const geo=new T.CylinderGeometry(r,r,dir.length(),5);
  geo.applyQuaternion(new T.Quaternion().setFromUnitVectors(T.Object3D.DEFAULT_UP,dir.normalize()));
  geo.translate((a[0]+b[0])/2,(a[1]+b[1])/2,(a[2]+b[2])/2);
  return piece(geo,colour);
}
function body(){
  const mantle=egg(0,.174,.016,.098,.092,.249,0xc5c5b9);
  const pos=mantle.attributes.position,col=mantle.attributes.color;
  const slate=new T.Color(0x657079),breast=new T.Color(0xc5c5b9),tone=new T.Color();
  for(let i=0;i<pos.count;i++){
    const back=T.MathUtils.smoothstep(pos.getY(i)+.34*pos.getZ(i),.149,.218);
    tone.copy(breast).lerp(slate,back);col.setXYZ(i,tone.r,tone.g,tone.b);
  }
  const parts=[mantle,egg(0,.251,-.178,.065,.072,.104,0xc7c8bc),
    hull([-.066,.16,.13,.066,.16,.13,.084,.16,.33,-.084,.16,.33],[0,1,2,0,2,3],0xbec3be),
    hull([-.028,.248,-.236,.028,.248,-.236,0,.229,-.351,0,.269,-.242],[0,1,2,1,3,2,3,0,2],0xc89e53)];
  for(const side of [-1,1])parts.push(egg(side*.064,.271,-.209,.009,.009,.012,0x212722));
  return mergeGeometries(parts);
}
function feet(){
  const parts=[];
  for(const s of [-1,1]){
    const x=s*.040;
    parts.push(rod([x,.012,.017],[x,.100,0],.008,0xc19b78));
    parts.push(hull([x,.006,.041,x-.026,.006,-.034,x,.008,-.065,x+.025,.006,-.034],
      [0,1,2,0,2,3],0xc49e79));
  }
  return mergeGeometries(parts);
}
function innerWing(s){
  return hull([0,.005,-.081,s*.14,.029,-.116,s*.31,.018,-.099,s*.30,0,.053,s*.15,-.013,.094,0,-.008,.115],
    [0,1,4,1,2,3,1,3,4,0,4,5],0xaeb7b7);
}
function outerWing(s){
  const parts=[hull([0,.010,-.098,s*.18,-.004,-.078,s*.29,-.025,-.027,
    s*.19,-.015,.053,0,-.005,.055],[0,1,4,1,2,3,1,3,4],0x96a3a5)];
  for(let k=0;k<4;k++){
    const z=-.068+k*.035,x=.11-.012*k,len=.30-.040*k;
    parts.push(hull([s*x,0,z,s*(x+.055),-.013,z-.008,s*(x+len),-.030,z+.095,s*(x+.113),-.012,z+.062],
      [0,1,2,0,2,3],k===3?0x697779:0x3f4b50));
  }
  return mergeGeometries(parts);
}

// Body, feet and the four wing bones each get a single draw for the flock.
export class PierFlock {
  constructor(parent,waterY,onDive){
    this.waterY=waterY;this.onDive=onDive;this.clock=0;
    const perches=[[0,-1],[1,-1],[2,-1],[3,-1],[4,-1],[5,-1],[4,1],[2,1]];
    const mat=new T.MeshStandardMaterial({vertexColors:true,roughness:.83,side:T.DoubleSide});
    const batch=g=>{
      const m=new T.InstancedMesh(g,mat,perches.length);
      m.instanceMatrix.setUsage(T.DynamicDrawUsage);m.boundingSphere=new T.Sphere(V(-10,4,60),37);parent.add(m);return m;
    };
    this.batches=[body(),feet(),innerWing(-1),outerWing(-1),innerWing(1),outerWing(1)].map(batch);
    this.birds=perches.map(([pile,side],i)=>{
      const home=V(-10+side*1.32,capY,41+pile*4.68);
      const g=new T.Group();g.rotation.order='YXZ';g.position.copy(home);
      const feet=new T.Group();g.add(feet);
      const parts=[g,feet];
      for(const sign of [-1,1]){
        const inner=new T.Group(),outer=new T.Group();
        inner.rotation.order=outer.rotation.order='YXZ';
        inner.position.set(sign*.063,.214,0);outer.position.set(sign*.30,0,0);
        g.add(inner);inner.add(outer);parts.push(inner,outer);
      }
      g.rotation.y=i*.61+.2;
      return {g,parts,home,side,i,mode:'perch',age:0,rest:21+i*3.71,delay:0,clear:0,angle:0,
        start:home.clone(),away:V(side,0,0),route:'rest',flap:0,fold:1,bank:0,heading:g.rotation.y};
    });
    this.dest=V();this.previous=V();
    this.update(0,V(0,0,180),'dusk',null,0,[]);
  }
  enter(b,mode){
    b.mode=mode;b.age=0;b.start.copy(b.g.position);
  }
  alert(b,player,delay){
    if(b.mode!=='perch')return;
    this.enter(b,'alert');b.delay=delay;b.route='escape';b.clear=0;
    // Over the rail, away from the approach. Always clear the outside of the pier.
    b.away.set(b.side*Math.max(1.2,Math.abs(b.home.x-player.x)),0,b.home.z-player.z).normalize();
  }
  update(dt,player,mood,ride,speed,schools){
    const t=this.clock+=dt, quiet=mood==='night'||mood==='storm';
    const passing=ride==='bike'||ride==='boat';
    const threat=passing ? Math.min(7.3,3.2+1.5*Math.abs(speed)) : 3.0;
    // Only the nearest bird raises the alarm; birds within earshot respond in
    // distance order. A loitering visitor keeps the perch empty until it is clear.
    let first=null,gap=Infinity;
    for(const b of this.birds){
      const d=flat(b.home,player);
      b.clear=d>6 ? b.clear+dt : 0;
      if(b.mode==='perch'&&d<threat&&d<gap&&Math.abs(player.y-b.home.y)<3.5){first=b;gap=d;}
    }
    if(first){
      for(const b of this.birds){
        const separation=flat(b.home,first.home);
        if(separation<=10.0)this.alert(b,player,.12+separation*.105+(b.i%3)*.032);
      }
    }
    let feeding=this.birds.some(b=>b.route==='feed'&&b.mode!=='perch');
    for(const b of this.birds){
      const p=b.g.position,prev=this.previous.copy(p);b.age+=dt;
      if(b.mode==='perch'&&!quiet&&!feeding&&b.age>b.rest){
        b.away.set(b.side,0,.32*Math.cos(b.i)).normalize();b.route='feed';feeding=true;this.enter(b,'launch');
      }
      if(b.mode==='alert'&&b.age>=b.delay)this.enter(b,'launch');
      if(b.mode==='launch'){
        const u=Math.min(1,b.age/1.18),along=u*u*(2-u);
        p.copy(b.start).addScaledVector(b.away,2.05*along);
        p.y+=.30*Math.sin(Math.PI*Math.min(1,u*2.8))+2.30*u;
        if(u>=1){
          b.angle=Math.atan2((p.z-b.home.z)/5.1,(p.x-b.home.x-b.side*6.6)/4.0);
          this.enter(b,'circle');
        }
      }else if(b.mode==='circle'){
        b.angle+=dt*(b.side<0?.85:-.85);
        this.dest.set(b.home.x+b.side*6.6+4*Math.cos(b.angle),b.home.y+2.65+.48*Math.sin(b.angle*2+b.i),
          b.home.z+5.1*Math.sin(b.angle));
        p.lerp(this.dest,1-Math.exp(-dt*3.7));
        if(b.age>3.8+.29*b.i){
          if(b.route==='feed'&&!quiet&&schools.length){
            const sideSchools=schools.filter(s=>(s.x+10)*b.side>0);
            const s=sideSchools.reduce((near,s)=>flat(s.centre,p)<flat(near.centre,p)?s:near,sideSchools[0]);
            if(s&&flat(s.centre,p)<14){b.divePoint=s.centre.clone();this.enter(b,'dive');}
            else b.route='return';
          }else if(b.clear>1.5){this.enter(b,'align');}
        }
      }else if(b.mode==='dive'){
        const u=Math.min(1,b.age/1.32),e=smooth(u);
        this.dest.copy(b.divePoint);this.dest.y=this.waterY(this.dest.x,this.dest.z)+.15;
        p.lerpVectors(b.start,this.dest,e);
        if(u>=1){this.onDive(p);b.route='return';b.away.set(b.side,0,-.42).normalize();this.enter(b,'launch');}
      }else if(b.mode==='align'){
        this.dest.copy(b.home);this.dest.x+=b.side*2.45;this.dest.y+=1.05;
        p.lerp(this.dest,1-Math.exp(-dt*2.3));
        if(b.clear===0){
          b.away.set(b.side,0,.42).normalize();this.enter(b,'launch');
        }else if(p.distanceToSquared(this.dest)<.032)this.enter(b,'land');
      }else if(b.mode==='land'){
        const u=Math.min(1,b.age/1.24);
        p.lerpVectors(b.start,b.home,smooth(u));p.y+=.17*Math.sin(Math.PI*u);
        if(b.clear===0){b.away.set(b.side,0,-.32).normalize();this.enter(b,'launch');}
        else if(u>=1){p.copy(b.home);this.enter(b,'perch');b.route='rest';b.rest=20+b.i*2.8;}
      }
      const dx=p.x-prev.x,dz=p.z-prev.z;
      if(Math.hypot(dx,dz)>.0002){
        const h=Math.atan2(-dx,-dz),delta=h-b.heading;
        b.heading+=Math.atan2(Math.sin(delta),Math.cos(delta))*(1-Math.exp(-dt*8));
      }
      b.g.rotation.y=b.heading;
      const perch=b.mode==='perch'||b.mode==='alert';
      const gliding=b.mode==='circle'&&(Math.sin(b.angle*1.7+b.i)>.0);
      const flare=b.mode==='land'?T.MathUtils.smoothstep(b.age,.46,1.19):0;
      const foldTarget=perch?(b.mode==='alert'?.74:1):.40*flare;
      b.fold=T.MathUtils.damp(b.fold,foldTarget,11,dt);
      const flapTarget=perch?0:gliding?.08:b.mode==='dive'?-.10:
        Math.sin(t*(b.mode==='launch'?16:10.5)+b.i)*(.55-.22*flare)+.32*flare;
      b.flap=T.MathUtils.damp(b.flap,flapTarget,23,dt);
      b.bank=T.MathUtils.damp(b.bank,b.mode==='circle'?.21*b.side:0,5,dt);
      b.g.rotation.z=perch?0:b.bank;
      b.g.rotation.x=perch?0:T.MathUtils.damp(b.g.rotation.x,b.mode==='dive'?-.54:b.mode==='launch'?.23:flare*.18,5,dt);
      b.parts[1].position.y=perch?0:.085*(1-flare);
      for(let j=0;j<2;j++){
        const sign=j?1:-1,inner=b.parts[2+j*2],outer=b.parts[3+j*2];
        inner.rotation.y=-sign*1.44*b.fold;inner.rotation.z=sign*(b.flap-.11*b.fold);
        inner.scale.x=1-.48*b.fold;
        outer.rotation.y=-sign*(.19+.64*b.fold);
        outer.rotation.z=sign*(-.07-.28*Math.max(0,-b.flap));
      }
      b.g.updateMatrixWorld(true);
      for(let i=0;i<6;i++)this.batches[i].setMatrixAt(b.i,b.parts[i].matrixWorld);
    }
    for(const mesh of this.batches)mesh.instanceMatrix.needsUpdate=true;
  }
}
