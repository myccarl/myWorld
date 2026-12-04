import * as T from 'three';
import {portraitFabric,portraitSkin,portraitHair} from '/js/world/character_materials.js';

const V=()=>new T.Vector3();
const dressed=new WeakMap();

function influence(mesh,i,match){
  const {skinIndex,skinWeight}=mesh.geometry.attributes;
  let weight=0;
  for(let j=0;j<4;j++){
    const b=mesh.skeleton.bones[skinIndex.getComponent(i,j)];
    if(b&&match.test(b.name))weight+=skinWeight.getComponent(i,j);
  }
  return Math.min(1,weight);
}

// Subdivide the actual skinned head, including its eyelids and eyeballs.
// Edge points lie on a shallow approximation of the endpoint tangent planes.
// Weld only the curvature normals across UV seams, keeping the UVs separate.
function refineHead(mesh){
  const old=mesh.geometry,a=old.attributes,index=old.index;
  if(!index||!a.skinIndex||!a.skinWeight||!a.uv)return;
  const count=a.position.count,positions=[],normals=[],uv=[],colours=[],joints=[],weights=[],eyes=[],indices=[];
  const centre=V(),p=V(),q=V(),n=V(),m=V(),edge=V(),offset=V();
  const mean=new Map(),seams=[];
  for(let i=0;i<count;i++){
    p.fromBufferAttribute(a.position,i);n.fromBufferAttribute(a.normal,i).normalize();
    positions.push(p.x,p.y,p.z);normals.push(n.x,n.y,n.z);uv.push(a.uv.getX(i),a.uv.getY(i));
    if(a.color)for(let c=0;c<a.color.itemSize;c++)colours.push(a.color.getComponent(i,c));
    const key=[p.x,p.y,p.z].map(x=>Math.round(x*1e6)).join('/');
    if(!mean.has(key))mean.set(key,V());
    seams[i]=mean.get(key);seams[i].add(n);
    for(let k=0;k<4;k++){joints.push(a.skinIndex.getComponent(i,k));weights.push(a.skinWeight.getComponent(i,k));}
    eyes.push(influence(mesh,i,/bip01[ _]?[lr][ _]?eye$/i));
  }
  for(const v of mean.values())v.normalize();
  const shared=new Map(),jointWeights=new Map();
  function midpoint(i,j){
    const key=Math.min(i,j)*count+Math.max(i,j);
    if(shared.has(key))return shared.get(key);
    const k=eyes.length;shared.set(key,k);
    p.fromBufferAttribute(a.position,i);q.fromBufferAttribute(a.position,j);edge.subVectors(q,p);
    n.copy(seams[i]);m.copy(seams[j]);centre.lerpVectors(p,q,.5);
    offset.copy(m).multiplyScalar(edge.dot(m)).addScaledVector(n,-edge.dot(n)).multiplyScalar(.20).clampLength(0,.0018);
    centre.add(offset);positions.push(centre.x,centre.y,centre.z);
    n.fromBufferAttribute(a.normal,i).add(m.fromBufferAttribute(a.normal,j)).normalize();normals.push(n.x,n.y,n.z);
    uv.push((uv[2*i]+uv[2*j])*.5,(uv[2*i+1]+uv[2*j+1])*.5);eyes.push((eyes[i]+eyes[j])*.5);
    if(a.color)for(let c=0;c<a.color.itemSize;c++)colours.push((a.color.getComponent(i,c)+a.color.getComponent(j,c))*.5);
    jointWeights.clear();
    for(const v of [i,j])for(let s=0;s<4;s++){
      const bone=joints[v*4+s],w=weights[v*4+s];
      if(w)jointWeights.set(bone,(jointWeights.get(bone)??0)+w);
    }
    const keep=[...jointWeights].sort((u,v)=>v[1]-u[1]).slice(0,4);
    const sum=keep.reduce((total,b)=>total+b[1],0);
    for(let s=0;s<4;s++){joints.push(keep[s]?.[0]??0);weights.push((keep[s]?.[1]??0)/(sum||1));}
    return k;
  }
  for(let i=0;i<index.count;i+=3){
    const x=index.getX(i),y=index.getX(i+1),z=index.getX(i+2);
    const xy=midpoint(x,y),yz=midpoint(y,z),zx=midpoint(z,x);
    indices.push(x,xy,zx,xy,y,yz,zx,yz,z,xy,yz,zx);
  }
  const g=new T.BufferGeometry();g.setIndex(indices);
  for(const [name,array,size] of [['position',positions,3],['normal',normals,3],['uv',uv,2],
    ['skinWeight',weights,4],['portraitEye',eyes,1]])g.setAttribute(name,new T.Float32BufferAttribute(array,size));
  g.setAttribute('skinIndex',new T.Uint16BufferAttribute(joints,4));mesh.geometry=g;
  if(a.color)g.setAttribute('color',new T.Float32BufferAttribute(colours,a.color.itemSize));
}

function bakeFabric(mesh){
  const g=mesh.geometry.clone(),positions=g.attributes.position;mesh.geometry=g;
  const hands=new Float32Array(positions.count);
  for(let i=0;i<hands.length;i++)hands[i]=influence(mesh,i,/^(?:hand|thumb|index|middle|ring|pinky)_/i);
  g.setAttribute('portraitHand',new T.BufferAttribute(hands,1));
  portraitFabric(mesh);
}

// Take the path, colour and skin attachment from occupied parts of each
// existing hair card. A handful of tapered strands can then break the cut
// ends at the temples without inventing a different haircut.
function looseStrands(card,centre){
  const src=card.geometry,a=src.attributes,idx=src.index,bitmap=card.material.map?.image;
  if(!idx||!bitmap||!a.uv)return;
  const canvas=document.createElement('canvas');canvas.width=canvas.height=128;
  const ctx=canvas.getContext('2d');ctx.drawImage(bitmap,0,0,128,128);
  const rgba=ctx.getImageData(0,0,128,128).data;
  const parent=Array.from({length:a.position.count},(_,i)=>i);
  const find=i=>{while(parent[i]!==i){parent[i]=parent[parent[i]];i=parent[i];}return i;};
  for(let i=0;i<idx.count;i+=3){const x=find(idx.getX(i));parent[find(idx.getX(i+1))]=x;parent[find(idx.getX(i+2))]=x;}
  const islands=new Map(),p=V(),colour=new T.Color();
  for(let i=0;i<idx.count;i+=3){
    const ids=[idx.getX(i),idx.getX(i+1),idx.getX(i+2)],key=find(ids[0]);
    if(!islands.has(key))islands.set(key,[]);
    for(const [j,id] of ids.entries()){
      let u=0,v=0;p.set(0,0,0);
      for(let k=0;k<3;k++){
        const w=k===j?.62:.19,h=ids[k];p.addScaledVector(V().fromBufferAttribute(a.position,h),w);
        u+=a.uv.getX(h)*w;v+=a.uv.getY(h)*w;
      }
      const pixel=4*(Math.min(127,Math.max(0,v*128|0))*128+Math.min(127,Math.max(0,u*128|0)));
      if(rgba[pixel+3]>=115)islands.get(key).push({p:p.clone(),id,pixel});
    }
  }
  const xyz=[],rgb=[],joints=[],weights=[],indices=[];
  for(const samples of islands.values()){
    if(samples.length<8)continue;
    samples.sort((a,b)=>b.p.y-a.p.y);
    const height=samples[0].p.y-samples.at(-1).p.y;
    if(height<.039||height>.185)continue; // exclude lashes and UV slivers
    const radial=V();
    for(const s of samples)radial.add(s.p);
    radial.multiplyScalar(1/samples.length).sub(centre);radial.y=0;radial.normalize();
    const anchors=[];
    for(let row=0;row<4;row++){
      const target=samples[0].p.y-height*(row/3);
      let best=null,score=-Infinity;
      for(const s of samples){
        const value=s.p.dot(radial)-4*Math.abs(s.p.y-target);
        if(value>score){best=s;score=value;}
      }
      anchors.push(best);
    }
    if(new Set(anchors).size<4)continue;
    const curve=new T.CatmullRomCurve3(anchors.map(s=>s.p)),steps=10;
    const start=xyz.length/3;
    for(let j=0;j<=steps;j++){
      const t=j/steps,pt=curve.getPoint(t),tangent=curve.getTangent(t),side=V().crossVectors(tangent,radial).normalize();
      pt.addScaledVector(radial,-.0005+.0035*Math.sin(t*Math.PI)+.0018*t);pt.y-=.006*t*t;
      const s=anchors[Math.round(t*3)],k=s.pixel;
      colour.setRGB(rgba[k]/255,rgba[k+1]/255,rgba[k+2]/255,T.SRGBColorSpace);
      const radius=.00045*(.35+.65*Math.sin(Math.PI*Math.pow(t,.72)))*(1-.95*t*t*t);
      for(const sign of [-1,1]){
        xyz.push(pt.x+side.x*radius*sign,pt.y+side.y*radius*sign,pt.z+side.z*radius*sign);
        rgb.push(colour.r,colour.g,colour.b);
        for(let k=0;k<4;k++){joints.push(a.skinIndex.getComponent(s.id,k));weights.push(a.skinWeight.getComponent(s.id,k));}
      }
      if(j){const q=start+j*2;indices.push(q-2,q-1,q,q-1,q+1,q);}
    }
  }
  if(!indices.length)return;
  const g=new T.BufferGeometry();g.setIndex(indices);
  for(const [name,val,size] of [['position',xyz,3],['color',rgb,3],['skinWeight',weights,4]])
    g.setAttribute(name,new T.Float32BufferAttribute(val,size));
  g.setAttribute('skinIndex',new T.Uint16BufferAttribute(joints,4));g.computeVertexNormals();
  const hair=new T.SkinnedMesh(g,new T.MeshStandardMaterial({vertexColors:true,side:T.DoubleSide,roughness:.72}));
  hair.name='Portrait loose hairs';hair.position.copy(card.position);hair.quaternion.copy(card.quaternion);hair.scale.copy(card.scale);
  card.parent.add(hair);hair.bind(card.skeleton,card.bindMatrix);hair.frustumCulled=false;
}

function bakeHair(mesh,head,loose){
  const g=mesh.geometry.clone(),a=g.attributes.position,n=g.attributes.normal;mesh.geometry=g;
  const v=V();head.geometry.computeBoundingBox();const bounds=head.geometry.boundingBox;
  const centre=bounds.getCenter(V());
  centre.y=T.MathUtils.lerp(bounds.min.y,bounds.max.y,.62);
  if(loose)looseStrands(mesh,centre);
  // Cards overlap a textured scalp. Light them as the curved mass of hair,
  // including their reverse faces, rather than flashing a flat white strip.
  for(let i=0;i<a.count;i++){
    v.fromBufferAttribute(a,i).sub(centre);
    v.set(v.x,v.y*.51,v.z*.78).normalize();n.setXYZ(i,v.x,v.y,v.z);
  }
  n.needsUpdate=true;
  portraitHair(mesh);
}

export function dressPortraitSubject(root,role='elsie'){
  if(!root)return;
  if(dressed.has(root))return dressed.get(root);
  let head,hat=false;const cards=[],originals=[];
  root.traverse(o=>{
    if(!o.isSkinnedMesh)return;
    originals.push([o,o.geometry,o.material,o.visible]);
    const name=o.material?.name;
    if(/ head$/i.test(name))head=o;
    else if(/ opacity$/i.test(name))cards.push(o);
    else if(name==='Grey Lock headwear'&&o.visible)hat=true;
    else if(role==='elsie'&&name==='Female_Adult_14 body')bakeFabric(o);
    else if(role==='elsie'&&name==='Grey Lock tailoring')o.visible=false; // Complete original jacket remains underneath.
  });
  if(!head)return;
  refineHead(head);portraitSkin(head);for(const card of cards)bakeHair(card,head,!hat);
  // A portrait root may be cloned from a live actor. Only its private buffers
  // and materials are disposable here; the original skin and maps stay owned
  // by the actor. A caller temporarily dressing the live root can restore it.
  const restore=()=>{
    if(!dressed.has(root))return;
    dressed.delete(root);
    for(const [o,geometry,material,visible] of originals){
      if(o.geometry!==geometry)o.geometry.dispose();if(o.material!==material)o.material.dispose();
      o.geometry=geometry;o.material=material;o.visible=visible;
    }
    const strands=[];root.traverse(o=>{if(o.name==='Portrait loose hairs')strands.push(o);});
    for(const o of strands){o.removeFromParent();o.geometry.dispose();o.material.dispose();}
  };
  dressed.set(root,restore);return restore;
}
