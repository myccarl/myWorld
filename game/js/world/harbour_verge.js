import * as T from 'three';

// A small metre-aligned mask shared by the ground material and the grass scatter.
// Red is the packed tread, green the sheltered grass, blue the loose shoulder.
const X=-36, Z=-4, WIDTH=64, HEIGHT=48, NX=256, NZ=192;
const lane=[[0,3],[.15,12],[.1,24],[-.15,29],[-1.1,31.4],[-3.1,32.4],[-7.7,33.0],[-9.7,34.3],[-10,36.3],[-10,39]];
// Beyond 3 m even the largest grain displacement leaves both track masks
// at zero. Precompute the segment extents once, then skip distant segments.
const segments=lane.slice(1).map(([endX,endZ],i)=>{
  const [x,z]=lane[i],dx=endX-x,dz=endZ-z;
  return {x,z,dx,dz,lengthSq:dx*dx+dz*dz,minX:Math.min(x,endX)-3,maxX:Math.max(x,endX)+3,
    minZ:Math.min(z,endZ)-3,maxZ:Math.max(z,endZ)+3};
});
const laneMinX=Math.min(...segments.map(s=>s.minX)),laneMaxX=Math.max(...segments.map(s=>s.maxX));
const laneMinZ=Math.min(...segments.map(s=>s.minZ)),laneMaxZ=Math.max(...segments.map(s=>s.maxZ));
const smooth=T.MathUtils.smoothstep;
let mask;

function hash(x,z){
  let h=Math.imul(x,374761393)+Math.imul(z,668265263);
  h=Math.imul(h^(h>>>13),1274126177);
  return ((h^(h>>>16))>>>0)/4294967296;
}
function noise(x,z){
  const i=Math.floor(x), j=Math.floor(z);
  const u=smooth(x-i,0,1), v=smooth(z-j,0,1);
  return T.MathUtils.lerp(T.MathUtils.lerp(hash(i,j),hash(i+1,j),u),T.MathUtils.lerp(hash(i,j+1),hash(i+1,j+1),u),v);
}
function laneDistance(x,z){
  if(x<laneMinX||x>laneMaxX||z<laneMinZ||z>laneMaxZ)return Infinity;
  let nearest=Infinity;
  for(const s of segments){
    if(x<s.minX||x>s.maxX||z<s.minZ||z>s.maxZ)continue;
    const rx=x-s.x,rz=z-s.z;
    const t=T.MathUtils.clamp((rx*s.dx+rz*s.dz)/s.lengthSq,0,1);
    nearest=Math.min(nearest,(rx-t*s.dx)**2+(rz-t*s.dz)**2);
  }
  return Math.sqrt(nearest);
}
export function harbourVerge(){
  if(mask)return mask;
  const data=new Uint8Array(NX*NZ*4);
  for(let iz=0;iz<NZ;iz++)for(let ix=0;ix<NX;ix++){
    const x=X+(ix+.5)*WIDTH/NX,z=Z+(iz+.5)*HEIGHT/NZ;
    const grain=noise(x*1.5,z*1.5), drift=noise(x*.29,z*.23);
    const edge=laneDistance(x,z)+.53*(drift-.5)+.24*(grain-.5);
    const wear=(1-smooth(edge,.32,1.31))*smooth(z,2.5,4.8);
    const margin=(1-smooth(edge,.9,2.45))*smooth(z,2.5,4.8);
    // Long grass along the two sheds, with a broken fringe beside the footpath.
    const wallA=Math.max(0,Math.abs(x+22)-3.4)**2+Math.max(0,Math.abs(z-22)-2.5)**2;
    const wallB=Math.max(0,Math.abs(x+4)-3.2)**2+Math.max(0,Math.abs(z-23)-2.5)**2;
    const walls=Math.sqrt(Math.min(wallA,wallB));
    const cover=T.MathUtils.clamp(.17+.63*drift+.18*(grain-.5)+.32*(1-smooth(walls,.25,2.1)),0,1);
    const fade=smooth(Math.min(x-X,X+WIDTH-x,z-Z,Z+HEIGHT-z),0,2);
    const k=(iz*NX+ix)*4;
    data[k]=Math.round(255*wear*fade);
    data[k+1]=Math.round(255*T.MathUtils.lerp(.5,cover*(1-.96*margin),fade));
    data[k+2]=Math.round(255*margin*(1-.48*wear)*fade);
    // Meadow and upper beach share a survey edge at z=25 through this bay.
    // Feather both surfaces into the same windblown grit across that edge.
    const dune=1-smooth(Math.abs(z-25),.55,2.5+2.4*drift+1.2*grain);
    data[k+3]=Math.round(255*dune*fade);
  }
  const texture=new T.DataTexture(data,NX,NZ);
  texture.generateMipmaps=true;texture.minFilter=T.LinearMipmapLinearFilter;texture.magFilter=T.LinearFilter;texture.needsUpdate=true;
  mask={texture,extent:new T.Vector4(X,Z,WIDTH,HEIGHT),cover(x,z){
    const i=Math.floor((x-X)*NX/WIDTH),j=Math.floor((z-Z)*NZ/HEIGHT);
    return i>=0&&j>=0&&i<NX&&j<NZ ? data[(j*NX+i)*4+1]/255 : .5;
  }};
  return mask;
}
