import * as T from 'three';
import {mergeGeometries} from 'three/addons/utils/BufferGeometryUtils.js';

// Rigid chunks already in world coordinates can share one submission if they
// share their final baked material. Keep the original chunks for collision;
// copy visible index spans only when the set changes.
export function batchRigidView(scene,walkables,views){
  const groups=new Map(),identity=new T.Matrix4();
  for(const m of walkables){
    const g=m.geometry,mat=m.material;
    if(m.parent?.name!=='static_merged'||m.castShadow||!m.visible||m.children.length||
       m.renderOrder||m.layers.mask!==1||Array.isArray(mat)||mat.transparent||mat.polygonOffset||
       !m.matrixWorld.equals(identity)||!g.index||g.drawRange.start||Number.isFinite(g.drawRange.count))continue;
    const layout=Object.keys(g.attributes).sort().map(k=>{
      const a=g.attributes[k];return [k,a.array.constructor.name,a.itemSize,a.normalized].join(':');
    }).join('/');
    const key=mat.uuid+'|'+layout+'|'+m.receiveShadow;
    if(!groups.has(key))groups.set(key,[]);
    groups.get(key).push(m);
  }
  for(const list of groups.values()){
    if(list.length<3)continue;
    const g=mergeGeometries(list.map(m=>m.geometry));
    if(!g)continue;
    const mesh=new T.Mesh(g,list[0].material);
    mesh.name='Rigid view '+list[0].material.name;mesh.receiveShadow=list[0].receiveShadow;
    mesh.matrixAutoUpdate=false;mesh.matrixWorldAutoUpdate=false;
    g.computeBoundingSphere();g.index.setUsage(T.DynamicDrawUsage);
    let start=0;
    const spans=list.map(m=>{
      if(!m.geometry.boundingSphere)m.geometry.computeBoundingSphere();
      const count=m.geometry.index.count,span={start,count,sphere:m.geometry.boundingSphere,visible:true};
      start+=count;m.visible=false;return span;
    });
    views.add(mesh,spans,true);scene.add(mesh);
  }
}
