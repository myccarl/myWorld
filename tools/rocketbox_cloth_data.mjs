// Export decoded bind-space data for the tailor. Meshopt stays unchanged in the delivered GLB.
import fs from 'node:fs/promises';
import path from 'node:path';
import {createRequire} from 'node:module';
const require=createRequire(new URL('./node_tools/package.json',import.meta.url));
const {NodeIO}=require('@gltf-transform/core');
const {ALL_EXTENSIONS}=require('@gltf-transform/extensions');
const {MeshoptDecoder}=require('meshoptimizer');
await MeshoptDecoder.ready;
const io=new NodeIO().registerExtensions(ALL_EXTENSIONS).registerDependencies({'meshopt.decoder':MeshoptDecoder});
const [src,out]=process.argv.slice(2);
for(const name of (await fs.readdir(src)).filter(n=>/^rb_.*\.glb$/.test(n))){
 const root=(await io.read(path.join(src,name))).getRoot();
 const node=root.listNodes().find(n=>n.getSkin()&&n.getMesh()),bones=node.getSkin().listJoints();
 const prims=node.getMesh().listPrimitives();
 function attr(p,key){const a=p.getAttribute(key);return Array.from({length:a.getCount()},(_,i)=>a.getElement(i,[]));}
 const body=prims.find(p=>/ body$/i.test(p.getMaterial().getName()));
 const heads=[],headIndex=[];
 for(const part of prims.filter(p=>p!==body)){
   const offset=heads.length;
   headIndex.push(...Array.from(part.getIndices().getArray(),i=>i+offset));
   heads.push(...attr(part,'POSITION'));
 }
 const verts=attr(body,'POSITION');
 const rest=bones.map(n=>({name:n.getName(),pos:n.getWorldTranslation(),parentQuat:n.getParentNode()?.getWorldRotation()||[0,0,0,1]}));
 const walk={};
 const action=root.listAnimations().find(a=>a.getName()==='walk');
 for(const channel of action.listChannels()){
   const name=channel.getTargetNode().getName();
   if(channel.getTargetPath()!=='rotation'||!['spine_02','spine_03','head','clavicle_l','clavicle_r','upperarm_l','upperarm_r'].includes(name))continue;
   const sampler=channel.getSampler(),input=sampler.getInput(),output=sampler.getOutput();
   walk[name]={times:Array.from(input.getArray()),quats:Array.from({length:output.getCount()},(_,i)=>output.getElement(i,[]))};
 }
 const obj={verts,head:heads,headIndex,uv:attr(body,'TEXCOORD_0'),j:attr(body,'JOINTS_0'),w:attr(body,'WEIGHTS_0'),index:Array.from(body.getIndices().getArray()),bones:rest,walk};
 await fs.writeFile(path.join(out,name+'.json'),JSON.stringify(obj));
}
