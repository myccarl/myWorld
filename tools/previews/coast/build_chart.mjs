// Bake the pocket map from the shipped GLB. Run from any directory with the
// project's Node art dependencies installed (npm ci --prefix tools/node_tools).
import path from 'node:path';
import {fileURLToPath} from 'node:url';
import {createRequire} from 'node:module';
import {CHART} from '../../../game/js/world/chart_routes.js';

const root=fileURLToPath(new URL('../../../',import.meta.url));
const require=createRequire(path.join(root,'tools/node_tools/package.json'));
const {NodeIO}=require('@gltf-transform/core');
const {ALL_EXTENSIONS}=require('@gltf-transform/extensions');
const {MeshoptDecoder}=require('meshoptimizer');
const sharp=require('sharp');
await MeshoptDecoder.ready;
const io=new NodeIO().registerExtensions(ALL_EXTENSIONS).registerDependencies({'meshopt.decoder':MeshoptDecoder});
const doc=await io.read(path.join(root,'game/assets/town.glb'));
const scale=4, w=(CHART.right-CHART.left)*scale,h=(CHART.bottom-CHART.top)*scale;
const heights=new Float32Array(w*h).fill(-Infinity), types=new Uint8Array(w*h);
const palette=[[112,162,163],[175,189,146],[217,202,163],[207,191,158],[158,119,88],[129,146,113],[169,160,142],[119,101,80]];
for(const node of doc.getRoot().listNodes()){
  const mesh=node.getMesh(),name=node.getName();
  if(!mesh||/^(col_|zone_|water_|hs_|npc_|spawn_|cam_|sit_|r2b_|win_|dyn_(?!hut_roof))/.test(name))continue;
  const m=node.getWorldMatrix();
  for(const prim of mesh.listPrimitives()){
    const pos=prim.getAttribute('POSITION'),idx=prim.getIndices(),mat=prim.getMaterial()?.getName()||'';
    const district=node.getExtras()?.greylockSection;
    if(district==='signs')continue;
    const type=district==='works'?4:district==='bank'?3:district==='horizon'?1:district==='crossings'?6:/roof|corrugated/.test(mat)?4:/windbreaks|undergrowth/i.test(name)?5:
      /pave|gravel|shoulder/.test(mat)?3:/sand/.test(mat)?2:/grass/.test(mat)?1:
      /wood|timber/.test(mat)?7:6;
    const projected=[],v=[0,0,0];
    for(let i=0;i<pos.getCount();i++){
      pos.getElement(i,v);const [x,y,z]=v;
      projected.push([(m[0]*x+m[4]*y+m[8]*z+m[12]-CHART.left)*scale,
        (m[2]*x+m[6]*y+m[10]*z+m[14]-CHART.top)*scale,m[1]*x+m[5]*y+m[9]*z+m[13]]);
    }
    const count=idx?.getCount()??pos.getCount();
    for(let i=0;i<count;i+=3){
      const [a,b,c]=[0,1,2].map(k=>projected[idx?idx.getScalar(i+k):i+k]);
      const det=(b[0]-a[0])*(c[1]-a[1])-(c[0]-a[0])*(b[1]-a[1]);
      if(Math.abs(det)<.02)continue;
      const x0=Math.max(0,Math.floor(Math.min(a[0],b[0],c[0]))),x1=Math.min(w-1,Math.ceil(Math.max(a[0],b[0],c[0])));
      const y0=Math.max(0,Math.floor(Math.min(a[1],b[1],c[1]))),y1=Math.min(h-1,Math.ceil(Math.max(a[1],b[1],c[1])));
      for(let y=y0;y<=y1;y++)for(let x=x0;x<=x1;x++){
        const dx=x+.5-a[0],dy=y+.5-a[1],u=(dx*(c[1]-a[1])-dy*(c[0]-a[0]))/det,v=((b[0]-a[0])*dy-(b[1]-a[1])*dx)/det;
        if(u<0||v<0||u+v>1)continue;
        const at=y*w+x,z=a[2]+u*(b[2]-a[2])+v*(c[2]-a[2]);
        if(z>-.32&&z>heights[at]){heights[at]=z;types[at]=type;}
      }
    }
  }
}
const dist=Float32Array.from(types,t=>t?0:10000);
for(const dir of [1,-1]){
  for(let y=dir>0?1:h-2;y>0&&y<h-1;y+=dir)for(let x=dir>0?1:w-2;x>0&&x<w-1;x+=dir){
    const i=y*w+x,j=i-dir*w;
    dist[i]=Math.min(dist[i],dist[j]+1,dist[i-dir]+1,dist[j-1]+1.414,dist[j+1]+1.414);
  }
}
const rgb=Buffer.alloc(w*h*3);
for(let i=0;i<types.length;i++){
  const type=types[i],e=heights[i],up=heights[i-w-1],d=dist[i]/scale;
  const shade=type?(Number.isFinite(up)?Math.max(-26,Math.min(11,(e-up)*16)): -16):0;
  const contour=type===1&&e>1&&e%2<.12 ? -13:0;
  const shoal=type?0:Math.exp(-d/9)*36;
  const line=type?0:[3,9,19].some(k=>Math.abs(d-k)<.17)?-10:0;
  for(let k=0;k<3;k++)rgb[i*3+k]=palette[type][k]+shade+contour+shoal+line;
}
await sharp(rgb,{raw:{width:w,height:h,channels:3}}).webp({quality:86}).toFile(path.join(root,'game/assets/shore/town_chart.webp'));
console.log('town_chart.webp',w,h);
