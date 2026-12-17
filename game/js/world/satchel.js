import * as T from 'three';
import {joinery} from './street_surfaces.js';
import {brass,wood,ring,cyl,cord} from './story_objects.js';

let grain=null;
const hides=new Map();
function hide(color){
  if(!grain){
    const c=document.createElement('canvas');c.width=c.height=128;const g=c.getContext('2d');
    g.fillStyle='#808080';g.fillRect(0,0,128,128);
    for(let i=0;i<1400;i++){const v=110+Math.random()*40|0;g.fillStyle=`rgb(${v},${v},${v})`;g.fillRect(Math.random()*128,Math.random()*128,1+Math.random()*2,1);}
    for(let i=0;i<14;i++){const r=g.createRadialGradient(0,0,0,0,0,14+Math.random()*18);r.addColorStop(0,'rgba(190,190,190,.35)');r.addColorStop(1,'rgba(190,190,190,0)');
      g.save();g.translate(Math.random()*128,Math.random()*128);g.fillStyle=r;g.fillRect(-32,-32,64,64);g.restore();}
    grain=new T.CanvasTexture(c);grain.wrapS=grain.wrapT=T.RepeatWrapping;grain.repeat.set(2,2);
  }
  if(!hides.has(color))hides.set(color,new T.MeshStandardMaterial({color,map:grain,bumpMap:grain,bumpScale:.0008,roughness:.68,metalness:0}));
  return hides.get(color);
}

// Both the carry and the return to the chair pivot at the loop.
export function satchel(world,root){
  const {plank,dress}=joinery(world);
  root.name='Borrowed satchel';
  // 用旧了的深棕牛皮：不用木纹扫描，自己画细小的皮纹和磨亮的斑。
  const leather=(color,...args)=>{const m=plank(root,'oak',color,...args);m.material=hide(color);return m;};
  leather(0x6a4429,.352,.269,.145,0,-.213,0,.044,2.1);
  leather(0x583822,.36,.15,.154,0,-.146,0,.035,1.9);
  for(const z of [-1,1]){
    for(const d of [-1,1]){
      const x=.112*d;
      leather(0x34221a,.027,.245,.008,x,-.195,z*.076,.004,3);
      leather(0x3b271b,.03,.107,.008,x,-.227,z*.081,.004,3);
      plank(root,'bronze',0xe8c689,.04,.034,.008,x,-.215,z*.085,.004);
      leather(0x3f2a1c,.024,.021,.005,x,-.215,z*.091,.002,2.4);
      for(let i=0;i<3;i++)cyl(root,brass,.0024,.006,x,-.237-.01*i,z*.085).rotation.x=Math.PI/2;
    }
    cord(root,0x8c7550,.0016,[[-.153,-.125,.078*z],[-.148,-.193,.078*z],[0,-.211,.078*z],[.148,-.193,.078*z],[.153,-.125,.078*z]]);
  }
  for(const x of [-.099,.099])ring(root,brass,.017,.004,x,-.068,0).rotation.x=0;
  const handle=dress(cord(root,wood,.013,[[-.099,-.064,0],[-.079,-.014,0],[0,0,0],[.079,-.014,0],[.099,-.064,0]]),'oak',0x835336);
  handle.material=hide(0x3a2618);
  return root;
}
