import * as T from 'three';

// Pull the jacket's own skinned vertices down under the welt. Work on
// private geometry only for the duration of a take. The suit atlas, normal
// map, seams and original vertex weights all stay in register.
export function fitCoat(ch,kind){
  const patches=[],p=new T.Vector3(),v=new T.Vector3();
  const space=new T.Matrix4(),local=new T.Matrix4(),joint=new T.Matrix4();
  ch.object.updateWorldMatrix(true,true);
  const inverse=ch.object.matrixWorld.clone().invert();
  ch.object.traverseVisible(mesh=>{
    if(!mesh.isSkinnedMesh||!(/ body$/i.test(mesh.material.name)||mesh.material.name==='Grey Lock tailoring'))return;
    const source=mesh.geometry,{position,skinWeight,skinIndex}=source.attributes;
    if(!skinWeight)return;
    const rig=mesh.skeleton,verts=[];
    space.multiplyMatrices(inverse,mesh.matrixWorld);
    for(let i=0;i<position.count;i++){
      const bone=skinIndex.getX(i);
      if(!/thigh|spine|pelvis/i.test(rig.bones[bone]?.name))continue;
      mesh.getVertexPosition(i,p).applyMatrix4(space);
      const u=(Math.atan2(p.x,-p.z)-.735)/.757;
      const y=(p.y-1.002+.016*u)/.133;
      if(Math.abs(y)>=1||Math.abs(u)>=1)continue;
      const k=(1-u*u)**2*(1-y*y)**2;
      // Inverse local skin transform for a displacement vector (w = 0).
      local.elements.fill(0);
      for(let j=0;j<4;j++){
        const w=skinWeight.getComponent(i,j);
        if(!w)continue;
        const idx=skinIndex.getComponent(i,j);
        joint.multiplyMatrices(rig.bones[idx].matrixWorld,rig.boneInverses[idx]);
        for(let l=0;l<16;l++)local.elements[l]+=w*joint.elements[l];
      }
      local.multiply(mesh.bindMatrix).premultiply(mesh.bindMatrixInverse).premultiply(space).invert();
      const depth=kind==='weight'?.018:.031;
      v.set(depth*.669,kind==='empty'?-.011:-.027,-depth*.743);
      v.applyMatrix3(new T.Matrix3().setFromMatrix4(local)).multiplyScalar(k);
      verts.push([i,v.x,v.y,v.z]);
    }
    if(!verts.length)return;
    const geo=source.clone();
    mesh.geometry=geo;
    patches.push({mesh,source,geo,verts});
  });
  return {
    pose(t){
      const f=kind==='empty'?.82:kind==='inside'?1:T.MathUtils.smoothstep(t,.19,1.42);
      for(const {source,geo,verts} of patches){
        const p=source.attributes.position,d=geo.attributes.position;
        for(const [i,x,y,z] of verts)d.setXYZ(i,p.getX(i)+f*x,p.getY(i)+f*y,p.getZ(i)+f*z);
        d.needsUpdate=true;
      }
    },
    leave(){
      for(const {mesh,source,geo} of patches){
        if(mesh.geometry===geo)mesh.geometry=source;
        geo.dispose();
      }
    }
  };
}
