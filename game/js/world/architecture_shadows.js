import * as T from 'three';

// The colour pass needs many different brick, roof, and wood materials. An
// opaque depth silhouette needs only positions, indices, and the casting side.
const DEPTH_LAYER=31;
export function batchArchitectureShadows(renderer,scene,walkables){
  const groups=new Map(),center=new T.Vector3(),point=new T.Vector3();
  for(const mesh of walkables){
    const g=mesh.geometry,m=mesh.material;
    if(!mesh.castShadow||!mesh.visible||!mesh.isMesh||mesh.isInstancedMesh||mesh.isSkinnedMesh||
       !g?.attributes.position||Array.isArray(m)||!m.visible||m.transparent||m.alphaTest||
       m.alphaHash||m.displacementMap||m.wireframe||m.clippingPlanes?.length||mesh.customDepthMaterial||
       g.morphAttributes.position?.length||g.drawRange.start||Number.isFinite(g.drawRange.count)||
       mesh.matrixWorld.determinant()<=0||mesh.layers.mask!==1)continue;
    let movable=false;
    for(let parent=mesh;parent&&parent!==scene;parent=parent.parent){
      if(!parent.visible||/^(dyn_|hs_|npc_|water_)/i.test(parent.name)){movable=true;break;}
    }
    if(movable)continue;
    if(!g.boundingSphere)g.computeBoundingSphere();
    center.copy(g.boundingSphere.center).applyMatrix4(mesh.matrixWorld);
    const side=m.shadowSide??(m.side===T.FrontSide?T.BackSide:m.side===T.BackSide?T.FrontSide:T.DoubleSide);
    const key=[Math.floor(center.x/32),Math.floor(center.z/32),side].join('/');
    if(!groups.has(key))groups.set(key,{side,meshes:[]});
    groups.get(key).meshes.push(mesh);
  }
  const proxies=[];
  for(const {side,meshes} of groups.values()){
    if(meshes.length<2)continue;
    const n=meshes.reduce((sum,m)=>sum+m.geometry.attributes.position.count,0);
    const vertices=new Float32Array(n*3),indices=[];
    let offset=0;
    for(const m of meshes){
      const pos=m.geometry.attributes.position,index=m.geometry.index;
      for(let i=0;i<pos.count;i++)point.fromBufferAttribute(pos,i).applyMatrix4(m.matrixWorld).toArray(vertices,(offset+i)*3);
      for(let i=0,len=index?.count??pos.count;i<len;i++)indices.push(offset+(index?index.getX(i):i));
      offset+=pos.count;
    }
    const g=new T.BufferGeometry();g.setAttribute('position',new T.BufferAttribute(vertices,3));g.setIndex(indices);g.computeBoundingSphere();
    const material=new T.MeshBasicMaterial();material.shadowSide=side;
    const proxy=new T.Mesh(g,material);proxy.name='Town opaque shadow casters';proxy.layers.set(DEPTH_LAYER);
    proxy.castShadow=true;proxy.matrixAutoUpdate=false;proxy.matrixWorldAutoUpdate=false;
    scene.add(proxy);proxies.push(proxy);
    for(const m of meshes)m.castShadow=false;
  }
  if(proxies.length){
    // Three r160 tests shadow casters against the view camera's layers. Expose
    // the depth-only groups strictly inside its shadow pass. Keep actors and
    // movable roofs on their ordinary path, with current transforms every pass.
    function bindShadowPass(){
      const shadows=renderer.shadowMap,render=shadows.render.bind(shadows);
      shadows.render=(lights,subject,camera)=>{
        if(subject!==scene||!camera.layers.isEnabled(0))return render(lights,subject,camera);
        const saved=camera.layers.mask;
        camera.layers.enable(DEPTH_LAYER);
        try{return render(lights,subject,camera);}finally{camera.layers.mask=saved;}
      };
    }
    bindShadowPass();
    renderer.domElement.addEventListener('webglcontextrestored',bindShadowPass);
  }
  return proxies;
}
