import {GTAOPass} from 'three/addons/postprocessing/GTAOPass.js';

// GTAO needs only the surfaces that contribute depth. Restore the few objects
// we actually hid instead of caching and rewriting every bone and mesh.
export class TownAO extends GTAOPass {
  hiddenForNormals=[];
  overrideVisibility(){
    const hidden=this.hiddenForNormals;
    this.scene.traverseVisible(o=>{
      if(o.isLine || o.isPoints || o.userData.excludeTownAO)hidden.push(o);
    });
    for(const o of hidden)o.visible=false;
  }
  restoreVisibility(){
    for(const o of this.hiddenForNormals)o.visible=true;
    this.hiddenForNormals.length=0;
  }
}
