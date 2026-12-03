import {FoliageView,uploadPrefix} from './foliage_batches.js';

// Compact only the render instances. Physics, anchors and source transforms stay
// in full resolution. Each range bounds one facade or one landscape prop.
export class StaticInstanceView {
  constructor(far){
    this.view=new FoliageView(far);
    this.batches=[];
    this.dirty=false;
  }
  add(mesh,ranges){
    if(!ranges.length||mesh.castShadow)return; // Off-camera casters can still affect the image.
    this.batches.push({mesh,ranges,matrices:mesh.instanceMatrix.array.slice(),
      colours:mesh.instanceColor?.array.slice(),visible:new Uint8Array(ranges.length).fill(1)});
    this.dirty=true;
  }
  update(camera){
    if(!this.view.refresh(camera,this.dirty))return;
    this.dirty=false;
    for(const {mesh,ranges,matrices,colours,visible} of this.batches){
      let changed=false;
      for(let i=0;i<ranges.length;i++){
        const {center,radius}=ranges[i].sphere;
        const next=Number(this.view.visible(center.x,center.y,center.z,radius));
        if(next!==visible[i]){changed=true;visible[i]=next;}
      }
      if(!changed)continue;
      let count=0;
      for(let i=0;i<ranges.length;i++)if(visible[i]){
        const {start,end}=ranges[i];
        mesh.instanceMatrix.array.set(matrices.subarray(start*16,end*16),count*16);
        if(colours)mesh.instanceColor.array.set(colours.subarray(start*3,end*3),count*3);
        count+=end-start;
      }
      mesh.count=count;
      uploadPrefix(mesh.instanceMatrix,count*16);
      if(colours)uploadPrefix(mesh.instanceColor,count*3);
    }
  }
}
