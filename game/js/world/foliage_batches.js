import * as T from 'three';

// Refresh the shortlist only after meaningful camera motion. The padding is
// enough to cover the camera's travel and small turns until the next refresh.
export class FoliageView {
  constructor(range){
    this.range=range;
    this.frustum=new T.Frustum();this.matrix=new T.Matrix4();this.projection=new T.Matrix4();
    this.position=new T.Vector3(Infinity,0,0);this.rotation=new T.Quaternion();
  }
  refresh(camera,force=false){
    if(!force && this.position.distanceToSquared(camera.position)<1 &&
       Math.abs(this.rotation.dot(camera.quaternion))>Math.cos(.035) &&
       this.projection.equals(camera.projectionMatrix))return false;
    this.position.copy(camera.position);this.rotation.copy(camera.quaternion);
    this.projection.copy(camera.projectionMatrix);
    camera.updateMatrixWorld();
    this.frustum.setFromProjectionMatrix(this.matrix.multiplyMatrices(camera.projectionMatrix,camera.matrixWorldInverse));
    return true;
  }
  visible(x,y,z,radius){
    const guard=radius+1.2+this.range*.08;
    for(const plane of this.frustum.planes){
      const n=plane.normal;
      if(n.x*x+n.y*y+n.z*z+plane.constant < -guard)return false;
    }
    return true;
  }
}

export function uploadPrefix(attribute, components){
  attribute.clearUpdateRanges();
  if(components>0){
    attribute.addUpdateRange(0,components);
    attribute.needsUpdate=true;
  }
}
