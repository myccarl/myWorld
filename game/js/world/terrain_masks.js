// The mask depends on the final walkable triangles, their transforms, grass
// material classification and sea height (including runtime map dressing).
// Hash actual typed data, not UUIDs or the GLB filename. Geometry changes
// therefore fall back to the renderer even when the map keeps the same name.
export function terrainSignature(meshes,level) {
  let a=2166136261,b=0x6d2b79f5;
  const mix=n=>{a=Math.imul(a^n,16777619);b=Math.imul(b^(n+a),0x85ebca6b);};
  const scalar=new Float64Array(1),word=new Uint32Array(scalar.buffer);
  const number=n=>{scalar[0]=n;mix(word[0]);mix(word[1]);};
  const array=data=>{
    if(!data){mix(0);return;}
    mix(data.BYTES_PER_ELEMENT);mix(data.length);
    const bytes=new Uint8Array(data.buffer,data.byteOffset,data.byteLength);
    let i=0;
    while(i<bytes.length && (bytes.byteOffset+i)%4)mix(bytes[i++]);
    const count=Math.floor((bytes.length-i)/4);
    if(count){
      const words=new Uint32Array(bytes.buffer,bytes.byteOffset+i,count);
      for(let j=0;j<count;j++)mix(words[j]);
      i+=count*4;
    }
    while(i<bytes.length)mix(bytes[i++]);
  };
  number(level);
  for(const mesh of meshes){
    // These masks describe rigid, fully drawn geometry. A modified map with
    // per-instance transforms, animation or clipped ranges must use the baker.
    const g=mesh.geometry;
    if(mesh.isInstancedMesh||mesh.isSkinnedMesh||!mesh.visible||g.morphAttributes.position?.length||
       g.drawRange.start!==0||g.drawRange.count!==Infinity)return null;
    for(let ancestor=mesh.parent;ancestor;ancestor=ancestor.parent)if(!ancestor.visible)return null;
    mesh.updateWorldMatrix(true,false);
    const pos=mesh.geometry.attributes.position;
    const interleaved=pos.isInterleavedBufferAttribute;
    mix(interleaved?pos.offset:0);mix(interleaved?pos.data.stride:pos.itemSize);
    mix(pos.normalized?1:0);
    array(interleaved?pos.data.array:pos.array);array(mesh.geometry.index?.array);
    for(const n of mesh.matrixWorld.elements)number(n);
    mix(/grass_ground|grass_distant_hills/.test(mesh.material?.name||'')?1:0);
  }
  return (a>>>0).toString(16)+'-'+(b>>>0).toString(16);
}

export async function loadTerrainArchive(){
  if(typeof DecompressionStream!=='function')return null;
  try{
    const r=await fetch('assets/shore/terrain_masks.bin.gz');
    if(!r.ok||!r.body)return null;
    const buf=await new Response(r.body.pipeThrough(new DecompressionStream('gzip'))).arrayBuffer();
    const headerBytes=new DataView(buf).getUint32(0,true);
    if(!headerBytes||headerBytes>16384||headerBytes+4>buf.byteLength)return null;
    const meta=JSON.parse(new TextDecoder().decode(new Uint8Array(buf,4,headerBytes)));
    if(meta.version!==1)return null;
    return {meta,bytes:new Uint8Array(buf,4+headerBytes)};
  }catch{return null;}
}

export function matchingTerrainMasks(archive,meshes,level){
  if(!archive)return null;
  const {meta,bytes}=archive;
  const sig=terrainSignature(meshes,level);
  const entry=sig&&meta.entries?.[sig];
  if(!entry)return null;
  function decode(part,packed){
    if(!part)return null;
    const {W,H,offset,sx,sz,minX,minZ}=part;
    if(!Number.isSafeInteger(W)||W<=0||W>4096||!Number.isSafeInteger(H)||H<=0||H>4096||
      !(sx>0&&sz>0)||![sx,sz,minX,minZ].every(Number.isFinite))return null;
    const size=packed?Math.ceil(W*H/8):W*H*4;
    if(!Number.isSafeInteger(offset)||offset<0||offset+size>bytes.length)return null;
    const pixels=bytes.subarray(offset,offset+size);
    return packed?{...part,bits:pixels}:{...part,px:pixels};
  }
  const shore=decode(entry.shore,false),grass=decode(entry.grass,true);
  if(!shore||!grass||shore.level!==level||shore.range!==10||shore.lo!==level-6)return null;
  return {shore,grass};
}
