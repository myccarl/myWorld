import * as T from 'three';

const materialMaps=['map','normalMap','roughnessMap','metalnessMap','alphaMap','emissiveMap','lightMap','aoMap'];
function collectTextures(material,textures){
  for(const slot of materialMaps){
    const texture=material[slot];
    if(texture?.image&&!texture.isRenderTargetTexture)textures.add(texture);
  }
}

async function linkForScene(world,root){
  const renderer=world.renderer,target=renderer.getRenderTarget();
  if(renderer.getContext().isContextLost())return;
  let onLoss;
  const interrupted=new Promise(done=>{onLoss=done;});
  renderer.domElement.addEventListener('webglcontextlost',onLoss,{once:true});
  try{
    let work;
    try{
      renderer.setRenderTarget(world.composer?.readBuffer??null);
      work=renderer.compileAsync(root,world.camera,world.scene);
    }finally{renderer.setRenderTarget(target);}
    await Promise.race([work,interrupted]);
  }finally{renderer.domElement.removeEventListener('webglcontextlost',onLoss);}
}

// A resident arriving mid-play has no loading screen. Link against the actual
// town lights, and spread skin/clothing texture uploads across displayed frames.
export async function prepareResident(world,root){
  if(!world.presented)return;
  const compiled=linkForScene(world,root),textures=new Set();
  root.traverseVisible(o=>{
    if(o.isMesh)for(const m of [].concat(o.material))collectTextures(m,textures);
  });
  await Promise.all([compiled,(async()=>{
    for(const texture of textures){
      await new Promise(done=>requestAnimationFrame(done));
      if(world.renderer.getContext().isContextLost())break;
      world.renderer.initTexture(texture);
    }
  })()]);
}

// Compile against the linear offscreen target used by the first scene pass.
// A program linked for the canvas can have a different output transform.
export async function prepareMobileView(world, additionalRoots=[], additionalTextures=[], rehearsal=null){
  const renderer=world.renderer,scene=world.scene,camera=world.camera;
  camera.updateMatrixWorld(true);scene.updateMatrixWorld(true);
  const frustum=new T.Frustum().setFromProjectionMatrix(new T.Matrix4().multiplyMatrices(camera.projectionMatrix,camera.matrixWorldInverse));
  const nextFrusta=(rehearsal?.cameras??[]).map(c=>new T.Frustum().setFromProjectionMatrix(
    new T.Matrix4().multiplyMatrices(c.projectionMatrix,c.matrixWorldInverse)));
  const materials=new Set(),textures=new Set(additionalTextures),objects=[];
  function queue(o){
    if(!o.isMesh&&!o.isLine&&!o.isPoints&&!o.isSprite)return;
    if(!o.layers.test(camera.layers))return;
    // Preserve the mesh type for skinning, instancing and vertex colours.
    const list=Array.isArray(o.material)?o.material:[o.material];
    let fresh=false;
    for(const m of list){
      if(!m||!m.visible)continue;
      // A shared material can span a baked mesh and an unbaked one.
      // Three links a separate program when a second UV set exists.
      const key=m.uuid+'/'+!!o.geometry?.attributes.uv1+'/'+o.type+'/'+!!o.isSkinnedMesh+'/'+!!o.isInstancedMesh+'/'+!!o.instanceColor;
      if(!materials.has(key)){materials.add(key);fresh=true;}
      collectTextures(m,textures);
    }
    if(fresh)objects.push(o);
  }
  scene.traverseVisible(o=>{
    if((o.isMesh||o.isLine||o.isPoints)&&(!o.frustumCulled||frustum.intersectsObject(o)||nextFrusta.some(f=>f.intersectsObject(o))))queue(o);
  });
  for(const root of additionalRoots)root?.traverseVisible(queue);
  for(const mesh of rehearsal?.backdrop??[])queue(mesh);
  for(const {root} of rehearsal?.appearances??[])for(const child of root.children)child.traverseVisible(queue);
  for(const effect of rehearsal?.effects??[])queue(effect);
  // These are references for compile(), not a second scene for rendering.
  // Do not reparent the live objects or update their world transforms here.
  const batch=new T.Scene();
  batch.children=objects;
  const compiled=linkForScene(world,batch);
  // Upload while the driver is linking. Yield to paint the real loading phase.
  let slice=performance.now();
  for(const texture of textures){
    if(renderer.getContext().isContextLost())break;
    renderer.initTexture(texture);
    if(performance.now()-slice>=5){
      await new Promise(done=>setTimeout(done,0));slice=performance.now();
    }
  }
  await compiled;
  if(renderer.getContext().isContextLost())return;
  // Some drivers defer uniform discovery and mesh-buffer upload until a
  // program is first drawn. Rehearse offscreen before handing over the yard.
  const buffer=world.composer?.readBuffer;
  // A chapter can also rehearse a reverse angle during its title. Never
  // scissor the live canvas when there is no offscreen colour pass.
  if(rehearsal && (!world.presented || buffer&&rehearsal.cut?.())){
    // Both resident LODs use the same skeleton but can select different skin,
    // cloth and shadow programs. Draw the alternate meshes only in rehearsal.
    const alternates=additionalRoots.filter(o=>o?.userData.rehearseActor&&!o.parent);
    if(rehearsal.prop&&!rehearsal.prop.parent)alternates.push(rehearsal.prop);
    const previous=renderer.getRenderTarget();
    // Low quality renders directly to the sRGB canvas. Exercise that actual
    // output variant too; a linear dummy target would link different programs.
    const view=buffer?buffer.viewport.clone():renderer.getViewport(new T.Vector4());
    const scissor=buffer?buffer.scissor.clone():renderer.getScissor(new T.Vector4());
    const scissorTest=buffer?buffer.scissorTest:renderer.getScissorTest();
    const flags=rehearsal.effects.map(o=>[o.visible,o.frustumCulled]);
    const staged=(rehearsal.appearances??[]).map(({root,at})=>({root,at,position:root.position.clone(),visible:root.visible}));
    try{
      for(const root of alternates)scene.add(root);
      if(buffer){buffer.viewport.set(0,0,2,2);buffer.scissor.set(0,0,2,2);buffer.scissorTest=true;}
      else{renderer.setViewport(0,0,2,2);renderer.setScissor(0,0,2,2);renderer.setScissorTest(true);}
      for(const o of rehearsal.effects){o.visible=true;o.frustumCulled=false;}
      for(const {root,at} of staged){root.position.copy(at);root.visible=true;}
      renderer.setRenderTarget(buffer??null);
      for(const viewCamera of rehearsal.cameras)renderer.render(scene,viewCamera);
      if(world.ao){
        // The high tier also draws a normals pass. Skinning and instancing
        // select distinct programs here on the first turn toward the opponent.
        const original=scene.overrideMaterial;
        world.ao.overrideVisibility();
        try{
          scene.overrideMaterial=world.ao.normalMaterial;
          for(const viewCamera of rehearsal.cameras)renderer.render(scene,viewCamera);
        }finally{scene.overrideMaterial=original;world.ao.restoreVisibility();}
      }
      if(rehearsal.cut&&world.bokeh){
        const original=scene.overrideMaterial;
        try{
          scene.overrideMaterial=world.bokeh.materialDepth;
          for(const viewCamera of rehearsal.cameras)renderer.render(scene,viewCamera);
        }finally{scene.overrideMaterial=original;}
      }
    }finally{
      for(const root of alternates)root.removeFromParent();
      for(const {root,position,visible} of staged){
        root.position.copy(position);root.visible=visible;root.updateMatrixWorld(true);
      }
      if(staged.length){world.sunShadowDirty=true;renderer.shadowMap.needsUpdate=true;}
      rehearsal.effects.forEach((o,i)=>{[o.visible,o.frustumCulled]=flags[i];});
      if(buffer){buffer.viewport.copy(view);buffer.scissor.copy(scissor);buffer.scissorTest=scissorTest;}
      else{renderer.setViewport(view);renderer.setScissor(scissor);renderer.setScissorTest(scissorTest);}
      renderer.setRenderTarget(previous);
    }
  }
}
