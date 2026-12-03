import * as T from 'three';

// Geometry and collision data remain immutable. Each render mesh owns a
// separate index buffer whose visible prefix is updated before GL submission.
export class ViewIndices {
  constructor(scene){
    this.batches=[];this.view=new T.Matrix4();this.last=new T.Matrix4();
    this.local=new T.Matrix4();this.frustum=new T.Frustum();
    const original=scene.onBeforeRender;
    scene.onBeforeRender=(renderer,subject,camera,target)=>{
      original.call(scene,renderer,subject,camera,target);
      this.update(camera);
    };
  }
  add(mesh,spans,hideEmpty=false){
    const index=mesh.geometry.index;
    index.setUsage(T.DynamicDrawUsage);
    this.batches.push({mesh,spans,hideEmpty,source:index.array.slice(),matrix:null});
  }
  update(camera){
    this.view.multiplyMatrices(camera.projectionMatrix,camera.matrixWorldInverse);
    const moved=!this.last.equals(this.view);
    this.last.copy(this.view);
    for(const batch of this.batches){
      const {mesh,spans,source}=batch;
      if(!moved && batch.matrix?.equals(mesh.matrixWorld))continue;
      (batch.matrix??=new T.Matrix4()).copy(mesh.matrixWorld);
      this.frustum.setFromProjectionMatrix(this.local.multiplyMatrices(this.view,mesh.matrixWorld));
      let count=0,first=-1;
      const g=mesh.geometry,index=g.index;
      for(const span of spans){
        const show=this.frustum.intersectsSphere(span.sphere);
        if(span.visible!==show && first<0)first=count;
        span.visible=show;
        if(!show)continue;
        if(first>=0)index.array.set(source.subarray(span.start,span.start+span.count),count);
        count+=span.count;
      }
      if(first<0)continue;
      if(batch.hideEmpty)mesh.visible=count>0;
      g.setDrawRange(0,count);
      // Several view changes can precede the first upload of a culled mesh.
      // Leave pending ranges intact until Three consumes them.
      if(count>first){
        const pending=index.updateRanges[0];
        if(pending){
          const end=Math.max(count,pending.start+pending.count);
          pending.start=Math.min(first,pending.start);pending.count=end-pending.start;
        }else index.addUpdateRange(first,count-first);
        index.needsUpdate=true;
      }
    }
  }
}
