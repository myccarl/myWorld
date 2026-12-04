import * as T from 'three';
import {tailorPortraitCloth as applyClothMaterials} from '/js/world/character_materials.js';

// Preserve UV islands, vertex dyes and the original four-weight skeleton.
// Curve the long edges along the endpoint tangent planes on the shoulder,
// sleeve and cap. Leave sharp folds and the hand artist's fingertip mesh alone.
function roundGarment(mesh,cap){
  const g=mesh.geometry,a=g.attributes,src=g.index;
  if(!src||!a.normal||!a.skinIndex||!a.skinWeight)return;
  const names=Object.keys(a),values={},vertices=a.position.count;
  const points=[],normals=[],skin=[],hands=[],out=[],edges=new Map(),seams=new Map();
  for(const k of names)values[k]=[];
  for(let i=0;i<vertices;i++){
    for(const k of names)for(let j=0;j<a[k].itemSize;j++)values[k].push(a[k].getComponent(i,j));
    const p=new T.Vector3().fromBufferAttribute(a.position,i),n=new T.Vector3().fromBufferAttribute(a.normal,i).normalize();
    const key=p.toArray().map(x=>Math.round(x*1e6)).join('/');
    if(!seams.has(key))seams.set(key,new T.Vector3());seams.get(key).add(n);
    points.push(p);normals.push(seams.get(key));
    const weights=new Map();let hand=0;
    for(let j=0;j<4;j++){
      const bone=a.skinIndex.getComponent(i,j),w=a.skinWeight.getComponent(i,j);
      if(w)weights.set(bone,(weights.get(bone)||0)+w);
      if(/^(hand|thumb|index|middle|ring|pinky)_/i.test(mesh.skeleton.bones[bone]?.name))hand+=w;
    }
    skin.push(weights);hands.push(hand);
  }
  for(const n of seams.values())n.normalize();
  const delta=new T.Vector3(),offset=new T.Vector3(),mid=new T.Vector3();
  function split(i,j){
    const key=Math.min(i,j)*vertices+Math.max(i,j);
    if(edges.has(key))return edges.get(key);
    delta.subVectors(points[j],points[i]);
    const length=delta.length();
    if(hands[i]+hands[j]>.18||length<(cap?.009:.025)||normals[i].dot(normals[j])<.45){edges.set(key,-1);return -1;}
    const v=values.position.length/3;edges.set(key,v);
    offset.copy(normals[i]).multiplyScalar(-.125*normals[i].dot(delta))
      .addScaledVector(normals[j],.125*normals[j].dot(delta)).clampLength(0,Math.min(length*.09,cap?.0035:.006));
    mid.addVectors(points[i],points[j]).multiplyScalar(.5).add(offset).toArray(values.position,values.position.length);
    for(const k of names){
      if(k==='position'||k==='skinWeight'||k==='skinIndex')continue;
      for(let h=0;h<a[k].itemSize;h++)values[k].push(.5*(a[k].getComponent(i,h)+a[k].getComponent(j,h)));
    }
    const weights=new Map(skin[i]);
    for(const [b,w] of skin[j])weights.set(b,(weights.get(b)||0)+w);
    const best=Array.from(weights).sort((a,b)=>b[1]-a[1]).slice(0,4),sum=best.reduce((s,p)=>s+p[1],0);
    for(let h=0;h<4;h++){values.skinIndex.push(best[h]?.[0]??0);values.skinWeight.push((best[h]?.[1]??0)/(sum||1));}
    return v;
  }
  for(let f=0;f<src.count;f+=3){
    const p=src.getX(f),q=src.getX(f+1),r=src.getX(f+2),u=split(p,q),v=split(q,r),w=split(r,p);
    if(u>=0&&v>=0&&w>=0)out.push(p,u,w,u,q,v,w,v,r,u,v,w);
    else if(u>=0&&v>=0)out.push(q,v,u,p,u,r,u,v,r);
    else if(v>=0&&w>=0)out.push(r,w,v,q,v,p,v,w,p);
    else if(w>=0&&u>=0)out.push(p,u,w,r,w,q,w,u,q);
    else if(u>=0)out.push(p,u,r,u,q,r);
    else if(v>=0)out.push(q,v,p,v,r,p);
    else if(w>=0)out.push(r,w,q,w,p,q);
    else out.push(p,q,r);
  }
  const result=new T.BufferGeometry();
  for(const k of names){
    const Attribute=k==='skinIndex'?T.Uint16BufferAttribute:T.Float32BufferAttribute;
    result.setAttribute(k,new Attribute(values[k],a[k].itemSize));
  }
  result.normalizeNormals();result.setIndex(out);result.computeBoundingSphere();mesh.geometry=result;
}

// This path is for the asset baker; the game reads its output directly.
export function tailorPortraitCloth(root){
  root.traverse(mesh=>{
    if(!mesh.isSkinnedMesh||!mesh.visible)return;
    const cap=mesh.material.name==='Grey Lock headwear';
    if(cap||/ body$/i.test(mesh.material.name))roundGarment(mesh,cap);
  });
  applyClothMaterials(root);
}
