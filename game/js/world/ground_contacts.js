import * as T from 'three';
import {uploadPrefix} from './foliage_batches.js';

// On the low tier the sun has no shadow map. Put the strongest ambient
// occlusion directly under a planted shoe, or a low palm and hip during a fall.
export class GroundContacts {
  constructor(scene,ground){
    this.ground=ground;this.rigs=new WeakMap();
    this.point=new T.Vector3();this.normal=new T.Vector3();this.forward=new T.Vector3();this.right=new T.Vector3();
    this.matrix=new T.Matrix4();
    const geo=new T.PlaneGeometry(2,2);geo.rotateX(-Math.PI/2);
    const mat=new T.MeshBasicMaterial({color:0x1c1514,transparent:true,depthWrite:false,polygonOffset:true,polygonOffsetFactor:-1,polygonOffsetUnits:-1});
    this.opacity=new T.InstancedBufferAttribute(new Float32Array(16),1).setUsage(T.DynamicDrawUsage);
    geo.setAttribute('contactOpacity',this.opacity);
    mat.onBeforeCompile=s=>{
      s.vertexShader='attribute float contactOpacity; varying float strength; varying vec2 disk;\n'+s.vertexShader
        .replace('#include <begin_vertex>','#include <begin_vertex>\nstrength=contactOpacity;disk=uv*2.-1.;');
      s.fragmentShader='varying float strength; varying vec2 disk;\n'+s.fragmentShader
        .replace('#include <alphamap_fragment>','#include <alphamap_fragment>\nfloat r2=dot(disk,disk); diffuseColor.a*=strength*pow(max(0.,1.-r2),2.4);');
    };
    this.mesh=new T.InstancedMesh(geo,mat,16);this.mesh.name='Ground contact occlusion';
    this.mesh.instanceMatrix.setUsage(T.DynamicDrawUsage);this.mesh.frustumCulled=false;
    this.mesh.renderOrder=-2;this.mesh.count=0;scene.add(this.mesh);
  }
  place(bone,yaw,width,length,neutral,fade,maxOpacity,lead=0){
    if(!bone)return;
    const p=bone.getWorldPosition(this.point);
    const dx=-Math.sin(yaw),dz=-Math.cos(yaw);
    p.x+=lead*dx;p.z+=lead*dz;
    const floor=this.ground.probe(p.x,p.z,p.y+.08,neutral+fade+.12);
    if(!floor||floor.ny<.76)return;
    this.normal.copy(this.ground.normal);
    if(this.normal.y<0)this.normal.negate();
    const h=Math.max(0,p.y-floor.y-neutral);
    if(h>=fade)return;
    this.forward.set(dx,0,dz).projectOnPlane(this.normal).normalize();
    this.right.crossVectors(this.normal,this.forward);
    const soft=1+.6*h/fade;
    this.right.multiplyScalar(width*soft);this.forward.multiplyScalar(length*soft);
    // At a gangway edge or on a stair, keep the patch on its own support.
    // Behind an overhang there may be another floor well below this one.
    for(const axis of [this.right,this.forward])for(const sign of [-1,1]){
      const expected=floor.y+sign*axis.y;
      const edge=this.ground.probe(p.x+sign*axis.x,p.z+sign*axis.z,expected+.10,.20);
      if(!edge || Math.abs(edge.y-expected)>.055)return;
    }
    p.y=floor.y+.005;
    this.matrix.makeBasis(this.right,this.normal,this.forward).setPosition(p);
    const i=this.mesh.count++;
    this.mesh.setMatrixAt(i,this.matrix);this.opacity.setX(i,maxOpacity*(1-h/fade)**2);
  }
  actor(ch,fallen){
    if(!ch?.standingFeet||!ch.object.visible)return;
    let rig=this.rigs.get(ch);
    if(!rig){rig={};ch.object.traverse(o=>{if(o.isBone)rig[o.name.toLowerCase()]=o;});this.rigs.set(ch,rig);}
    for(const side of ['l','r']){
      this.place(rig['foot_'+side],ch.heading,.132,.225,ch.standingFeet[side]?.height??.09,.24,.43,.055);
      if(fallen)this.place(rig['hand_'+side],ch.heading,.116,.14,.075,.18,.36);
    }
    if(fallen)this.place(rig.pelvis,ch.heading,.32,.38,.16,.44,.34);
  }
  update(player,leisure,cast){
    this.mesh.count=0;
    const spar=leisure?.active?leisure.spar:null;
    if((!player.frozen||cast)&&!leisure?.ride&&!leisure?.action)this.actor(player.ch,!!spar?.fall?.player);
    if(spar && (spar.duel||spar.near()))this.actor(spar.partner,!!spar.fall&&!spar.fall.player);
    if(cast)for(const {ch} of cast.actors.values()){
      if(this.mesh.count>14)break;
      if(ch.object.visible&&ch.object.position.distanceToSquared(player.position)<25)this.actor(ch,false);
    }
    const n=this.mesh.count;this.mesh.visible=n>0;
    if(n){uploadPrefix(this.mesh.instanceMatrix,n*16);uploadPrefix(this.opacity,n);}
  }
}
