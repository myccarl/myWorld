import * as T from 'three';
import {sceneFinishes} from './scene_finishes.js';
import {add} from './story_objects.js';

// Planks use metre-scale UVs. The bevel shares the edge normals of the next
// face so a grazing light catches it from both sides, even on thin mouldings.
function easedBox(w,h,d,r,scale,shift){
  const g=new T.BoxGeometry(w,h,d,3,3,3),{position:p,normal:n,uv}=g.attributes;
  const half=new T.Vector3(w,h,d).multiplyScalar(.5);
  r=Math.min(r,.85*Math.min(half.x,half.y,half.z));
  const inner=half.clone().subScalar(r),v=new T.Vector3(),out=new T.Vector3(),axis=new T.Vector3();
  for(let i=0;i<p.count;i++){
    v.fromBufferAttribute(p,i);axis.fromBufferAttribute(n,i);
    out.copy(v).divide(half).round();
    v.set(Math.sign(v.x)*inner.x,Math.sign(v.y)*inner.y,Math.sign(v.z)*inner.z);
    out.normalize();v.addScaledVector(out,r);
    p.setXYZ(i,v.x,v.y,v.z);n.setXYZ(i,out.x,out.y,out.z);
    const u=axis.x?-axis.x*v.z:v.x*(axis.z||1),t=axis.y?-axis.y*v.z:v.y;
    uv.setXY(i,u*scale+shift,t*scale+.57);
  }
  return g;
}

// The town remains the sole owner of its scans. Each temporary set owns
// texture views that can safely be released when the next line starts.
export function joinery(world){
  const set=sceneFinishes(world),textures=new Map(),finishes=new Map();
  function finish(type,tint){
    const key=type+'/'+tint;
    if(finishes.has(key))return finishes.get(key);
    const metal=type==='bronze'||type==='iron',scan=metal?set.iron:set[type];
    const m=scan?scan.clone():new T.MeshStandardMaterial({color:tint??0x775039});
    if(scan){
      // The room's second UV set bakes occlusion into the town mesh only.
      m.aoMap=m.lightMap=null;m.vertexColors=false;
      for(const [k,v] of Object.entries(m))if(v?.isTexture){
        if(!textures.has(v))textures.set(v,v.clone());
        m[k]=textures.get(v);m[k].channel=0;
      }
      if(tint!=null){
        m.color.setHex(tint).multiplyScalar(type==='bronze'?3.4:metal?2.3:type==='paint'?1.7:1.55);
        m.normalScale.multiplyScalar(metal?.33:.68);
      }
    }
    if(tint!=null){
      m.emissive.setHex(tint);m.emissiveIntensity=metal?.132:.074;
      if(scan&&(!metal||type==='iron')){
        m.emissiveMap=m.map;
        m.emissiveIntensity=type==='paint'?.94:.61;
      }
      m.roughness=metal?.66:.95;m.metalness=type==='bronze'?.55:metal?.35:0;
    }
    finishes.set(key,m);return m;
  }
  let serial=0;
  function plank(g,kind,color,w,h,d,x,y,z,r=.008,scale=1){
    const geo=easedBox(w,h,d,r,scale,(++serial*.371)%1);
    const o=add(g,new T.Mesh(geo,finish(kind,color)),x,y,z);
    o.receiveShadow=true;return o;
  }
  function dress(o,kind,tint){
    const mat=finish(kind,tint);
    o.material.dispose();o.material=mat;return o;
  }
  return {plank,dress};
}
