import * as THREE from 'three';

// Rigid walkables are fixed after the map is loaded. Decode and transform
// their vertices once; short wheel, camera and hull rays only need the first hit.
const CELL=3;
const BLOCK=32;
const cell=n=>Math.floor(n/CELL);
// Most maps fit inside this exact integer key space. Keep sparse storage
// and fall back to coordinate pairs for larger, externally loaded maps.
const key=(x,z)=>Math.abs(x)<32768 && Math.abs(z)<32768 ? (x+32768)*65536+z+32768 : x+','+z;

export class WalkableGrid {
  constructor(meshes){
    this.meshes=meshes;this.cells=new Map();this.wide=[];this.fallback=[];
    this.a=new THREE.Vector3();this.b=new THREE.Vector3();this.c=new THREE.Vector3();
    this.point=new THREE.Vector3();this.end=new THREE.Vector3();
    this.blockBox=new THREE.Box3();this.segmentBox=new THREE.Box3();
    const p=new THREE.Vector3();
    for(const mesh of meshes){
      const g=mesh.geometry,attr=g.attributes.position;
      if(Array.isArray(mesh.material)||mesh.isInstancedMesh||mesh.isSkinnedMesh||
          g.morphAttributes.position||g.drawRange.start||g.drawRange.count!==Infinity){
        this.fallback.push(mesh);continue;
      }
      mesh.updateWorldMatrix(true,false);
      const coords=new Float64Array(attr.count*3);
      for(let i=0;i<attr.count;i++)p.fromBufferAttribute(attr,i).applyMatrix4(mesh.matrixWorld).toArray(coords,i*3);
      const indices=g.index,count=indices?indices.count:attr.count;
      const verts=new Uint32Array(count);
      const data={mesh,coords,verts,mirrored:mesh.matrixWorld.determinant()<0};
      const buckets=new Map();
      const wide={data,box:new THREE.Box3(),ids:[]};
      const min=new THREE.Vector3(),max=new THREE.Vector3();
      const append=(batch,id)=>{
        const index=batch.ids.length;
        // Small cells keep just their mesh bound. Once a cell grows past one
        // block, its existing bound already describes the first block exactly.
        if(index>=BLOCK){
          if(index===BLOCK){
            const {min:lo,max:hi}=batch.box;
            batch.blocks=[lo.x,lo.y,lo.z,hi.x,hi.y,hi.z];
          }
          const bounds=batch.blocks;
          if(index%BLOCK===0)bounds.push(min.x,min.y,min.z,max.x,max.y,max.z);
          else{
            const at=bounds.length-6;
            bounds[at]=Math.min(bounds[at],min.x);bounds[at+1]=Math.min(bounds[at+1],min.y);
            bounds[at+2]=Math.min(bounds[at+2],min.z);bounds[at+3]=Math.max(bounds[at+3],max.x);
            bounds[at+4]=Math.max(bounds[at+4],max.y);bounds[at+5]=Math.max(bounds[at+5],max.z);
          }
        }
        batch.ids.push(id);
        batch.box.min.min(min);batch.box.max.max(max);
      };
      for(let i=0;i<count;i+=3){
        const a=verts[i]=indices?indices.getX(i):i;
        const b=verts[i+1]=indices?indices.getX(i+1):i+1;
        const c=verts[i+2]=indices?indices.getX(i+2):i+2;
        const va=this.a.fromArray(coords,a*3),vb=this.b.fromArray(coords,b*3),vc=this.c.fromArray(coords,c*3);
        min.copy(va).min(vb).min(vc);max.copy(va).max(vb).max(vc);
        const x0=cell(min.x),x1=cell(max.x),z0=cell(min.z),z1=cell(max.z);
        if((x1-x0+1)*(z1-z0+1)>100){append(wide,i);continue;}
        for(let x=x0;x<=x1;x++)for(let z=z0;z<=z1;z++){
          const k=key(x,z);
          let batch=buckets.get(k);
          if(!batch){batch={data,box:new THREE.Box3(),ids:[]};buckets.set(k,batch);}
          append(batch,i);
        }
      }
      if(wide.ids.length)this.wide.push(wide);
      for(const [k,batch] of buckets){
        if(!this.cells.has(k))this.cells.set(k,[]);
        this.cells.get(k).push(batch);
      }
    }
  }

  test(batch,raycaster){
    const {data,box,ids,blocks}=batch,{mesh,coords,verts}=data;
    const ray=raycaster.ray;
    if(!raycaster.layers.test(mesh.layers)||!this.segmentBox.intersectsBox(box)||!ray.intersectsBox(box))return;
    const side=mesh.material.side,reverse=(side===THREE.BackSide)!==data.mirrored;
    for(let i=0;i<ids.length;){
      const end=blocks?Math.min(i+BLOCK,ids.length):ids.length;
      if(blocks){
        const offset=i/BLOCK*6;
        this.blockBox.min.fromArray(blocks,offset);this.blockBox.max.fromArray(blocks,offset+3);
        if(!this.segmentBox.intersectsBox(this.blockBox)||!ray.intersectsBox(this.blockBox)){i=end;continue;}
      }
      for(;i<end;i++){
        const id=ids[i];
        this.a.fromArray(coords,verts[id]*3);this.b.fromArray(coords,verts[id+1]*3);this.c.fromArray(coords,verts[id+2]*3);
        const hit=reverse?ray.intersectTriangle(this.c,this.b,this.a,side!==THREE.DoubleSide,this.point):
          ray.intersectTriangle(this.a,this.b,this.c,side!==THREE.DoubleSide,this.point);
        if(!hit)continue;
        const ds=hit.distanceToSquared(ray.origin);
        if(ds<this.nearSq||ds>this.bestSq||(this.winner&&ds===this.bestSq))continue;
        this.bestSq=ds;this.winner=data;this.face=id;
      }
    }
  }

  // Geometry consumers such as the night-light cache signature need the
  // actual subset of triangles, including those above the inspection ray.
  // Build compatible Three meshes only for those infrequent area queries.
  candidates(raycaster){
    if(!Number.isFinite(raycaster.far))return this.meshes;
    const a=raycaster.ray.origin,b=raycaster.ray.at(raycaster.far,this.end);
    const x0=cell(Math.min(a.x,b.x)),x1=cell(Math.max(a.x,b.x));
    const z0=cell(Math.min(a.z,b.z)),z1=cell(Math.max(a.z,b.z));
    if((x1-x0+1)*(z1-z0+1)>192)return this.meshes;
    const batches=this.wide.slice(),meshes=this.fallback.slice();
    for(let x=x0;x<=x1;x++)for(let z=z0;z<=z1;z++){
      const group=this.cells.get(key(x,z));if(group)batches.push(...group);
    }
    for(const batch of batches){
      if(!batch.proxy){
        const {mesh,verts}=batch.data,g=new THREE.BufferGeometry();
        g.setAttribute('position',mesh.geometry.attributes.position);
        const index=new Uint32Array(batch.ids.length*3);
        let at=0;for(const id of batch.ids){index[at++]=verts[id];index[at++]=verts[id+1];index[at++]=verts[id+2];}
        g.setIndex(new THREE.BufferAttribute(index,1));batch.proxy=new THREE.Mesh(g,mesh.material);
        batch.proxy.matrixWorld=mesh.matrixWorld;batch.proxy.layers=mesh.layers;
      }
      meshes.push(batch.proxy);
    }
    return meshes;
  }

  firstHit(raycaster){
    if(!Number.isFinite(raycaster.far))return raycaster.intersectObjects(this.meshes,false)[0];
    const start=raycaster.ray.origin,end=raycaster.ray.at(raycaster.far,this.end);
    this.segmentBox.min.copy(start).min(end);this.segmentBox.max.copy(start).max(end);
    const x0=cell(Math.min(start.x,end.x)),x1=cell(Math.max(start.x,end.x));
    const z0=cell(Math.min(start.z,end.z)),z1=cell(Math.max(start.z,end.z));
    if((x1-x0+1)*(z1-z0+1)>192)return raycaster.intersectObjects(this.meshes,false)[0];
    this.winner=null;this.nearSq=raycaster.near**2;this.bestSq=raycaster.far**2;
    for(const batch of this.wide)this.test(batch,raycaster);
    for(let x=x0;x<=x1;x++)for(let z=z0;z<=z1;z++){
      const group=this.cells.get(key(x,z));if(group)for(const batch of group)this.test(batch,raycaster);
    }
    const other=this.fallback.length?raycaster.intersectObjects(this.fallback,false)[0]:null;
    if(!this.winner || (other && other.distance**2<this.bestSq))return other;
    const {mesh,verts}=this.winner,id=this.face;
    const a=verts[id],b=verts[id+1],c=verts[id+2],distance=Math.sqrt(this.bestSq);
    const attr=mesh.geometry.attributes.position;
    const normal=THREE.Triangle.getNormal(this.a.fromBufferAttribute(attr,a),this.b.fromBufferAttribute(attr,b),this.c.fromBufferAttribute(attr,c),new THREE.Vector3());
    return {object:mesh,point:raycaster.ray.at(distance,new THREE.Vector3()),distance,faceIndex:id/3,face:{a,b,c,normal,materialIndex:0}};
  }
}
