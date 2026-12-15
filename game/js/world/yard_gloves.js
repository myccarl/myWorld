import * as T from 'three';
import {GLTFLoader} from 'three/addons/loaders/GLTFLoader.js';
import {MeshoptDecoder} from 'three/addons/libs/meshopt_decoder.module.js';
import {ContactPose} from './leisure_pose.js';

const V=()=>new T.Vector3(),Q=()=>new T.Quaternion();
const wrist=.122;

export async function loadGloves(player,partner){
  const gltf=await new GLTFLoader().setMeshoptDecoder(MeshoptDecoder)
    .loadAsync('assets/props/yard_glove.glb');
  const mitt=gltf.scene.getObjectByProperty('isMesh',true);
  for(const boxer of [player,partner])boxer.mitts.install(mitt);
}

// The wrist is inside the cuff. The centre of the padded fist is the mesh
// origin and also the contact sample used by the existing scoring windows.
export class YardGloves{
  constructor(root,player){
    this.player=player;
    this.hands=new ContactPose();
    this.meshes=['l','r'].map(()=>{
      const obj=new T.Mesh(new T.BufferGeometry(),new T.MeshStandardMaterial());
      obj.visible=false;root.add(obj);return obj;
    });
    this.along=V();this.across=V();this.normal=V();this.wrist=V();this.pt=V();
    this.basis=new T.Matrix4();this.q=Q();this.relative=Q();
  }
  install(src){
    const material=src.material.clone();
    material.color.setRGB(...(this.player?[2.26,1.075,.84]:[1.46,1.41,1.27]));
    material.normalScale.setScalar(.68);
    material.emissiveMap=material.map;
    material.emissive.copy(material.color).multiplyScalar(.17);
    for(const obj of this.meshes){
      obj.geometry.dispose();obj.material.dispose();
      obj.geometry=src.geometry;obj.material=material;obj.receiveShadow=true;
    }
  }
  bind(ch){
    const h=this.hands;
    if(h.ch===ch)return;
    h.bind(ch);
    for(const [i,side] of ['l','r'].entries()){
      if(!h.handFrames[side])continue;
      const middle=h.bones['middle_01_'+side].getWorldPosition(this.pt);
      const hand=h.bones['hand_'+side].getWorldPosition(this.wrist);
      const size=T.MathUtils.clamp(middle.distanceTo(hand)/.091,.91,1.09);
      this.meshes[i].scale.set(i?size:-size,size,size);
    }
  }
  fit(i,side,front,right,ext,floor){
    const h=this.hands,b=h.bones,frame=h.handFrames[side];
    if(!frame)return;
    const glove=this.meshes[i],hand=b['hand_'+side],sign=i?1:-1;
    const p=hand.getWorldPosition(this.wrist);
    const along=this.along.copy(p).sub(b['lowerarm_'+side].getWorldPosition(this.pt)).normalize();
    if(floor!=null){
      // A supporting fist rests on its side, with the cuff still on the wrist.
      along.y=Math.max(along.y,T.MathUtils.clamp((floor+.085-p.y)/wrist,-.86,.36));
      along.normalize();
    }else{
      this.pt.copy(front).multiplyScalar(.54+.46*ext).y=.91*(1-ext);
      along.lerp(this.pt.normalize(),.37+.48*ext).normalize();
    }
    const thumb=this.across.set(0,1,0).addScaledVector(right,-sign*(.26+.57*ext));
    thumb.projectOnPlane(along).normalize();
    const normal=this.normal.crossVectors(thumb,along).normalize();
    const goal=this.q.setFromRotationMatrix(this.basis.makeBasis(along,normal,thumb)).multiply(frame);
    h.orient(hand,goal);h.shape(side,'handle');
    // Read back the hand frame after IK. Never extrapolate from a target the
    // elbow could not reach, including on the short female rig and in falls.
    hand.getWorldQuaternion(this.q).multiply(this.relative.copy(frame).invert());
    along.set(1,0,0).applyQuaternion(this.q);
    thumb.set(0,0,sign).applyQuaternion(this.q);
    glove.quaternion.setFromRotationMatrix(this.basis.makeBasis(thumb,normal.crossVectors(along,thumb),along));
    glove.position.copy(p).addScaledVector(along,wrist*glove.scale.z);
    glove.visible=true;
  }
}
