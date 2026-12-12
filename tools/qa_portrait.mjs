// Fixed lighting and framing to separate texture, transparency and specular artefacts.
// Capture the live Rocketbox actor in an isolated story-review context.
import fs from 'node:fs';
import {createRequire} from 'node:module';
import assert from 'node:assert/strict';
const {chromium}=createRequire(import.meta.url)(process.env.PLAYWRIGHT_CORE || 'playwright-core');
const [tag='portrait',quality='medium',orientation='desk']=process.argv.slice(2);
assert(/^[a-z0-9_-]+$/i.test(tag)&&['low','medium','high'].includes(quality));
const dir='docs/qa/'+tag,phone=orientation==='phone';
fs.mkdirSync(dir,{recursive:true});
const b=await chromium.launch({channel:'chrome',headless:true,args:['--enable-unsafe-swiftshader']});
const errors=[];
try{
 const p=await b.newPage({viewport:phone?{width:375,height:812}:{width:864,height:650},hasTouch:phone,isMobile:phone,deviceScaleFactor:phone?2:1});
 p.on('console',m=>{if(['warning','error'].includes(m.type()))errors.push(m.text().slice(0,1200))});
 p.on('pageerror',err=>errors.push(String(err)));
 await p.goto('http://127.0.0.1:8876/?mode=3d&quality='+quality+'&preview=story-review');
 await p.waitForFunction(()=>window.__world3d?.world.presented,null,{timeout:90000});
 await p.locator('#titleButtons button').first().click();
 await p.waitForFunction(()=>__world3d.world.storyStage?.cue==='n2',null,{timeout:50000});
 const data=await p.evaluate(async()=>{
  const T=await import('three'),{focusEyes}=await import('/js/world/film.js'),state=await import('/js/state.js');
  const w=__world3d.world,stage=w.storyStage,scene=stage.scene,ch=stage.actors.hero.ch;
  w.setSuspended('portrait',true);
  stage.seek('n2',0,.82);stage.render(0);
  const focus=new T.Vector3(),cam=stage.camera.clone();
  if(!focusEyes(ch.object,focus))throw Error('Missing eyes');
  const hair=[],skin=[],cap=[],cloth=[];
  ch.object.traverse(o=>{
   if(!o.isSkinnedMesh)return;
   const name=o.material?.name||'';
   if(name.endsWith(' opacity'))hair.push(o);
   if(name.endsWith(' head'))skin.push(o);
   if(name.endsWith(' body'))cloth.push(o);
   if(name==='Grey Lock headwear')cap.push(o);
  });
  const result={images:{},focus:focus.toArray(),mesh:[...hair,...skin,...cap,...cloth].map(m=>[m.material.name,m.material.type,m.material.alphaTest,m.material.transparent,m.material.depthWrite,m.geometry.attributes.portraitEye?.count||0])};
  const {sceneFinishes}=await import('/js/world/scene_finishes.js');
  const scans=sceneFinishes(w);
  result.scans=Object.entries(scans).filter(([,m])=>m.roughnessMap&&m.normalMap).map(([id])=>id);
  result.eyeVertices=skin[0].geometry.attributes.portraitEye?.array.filter(weight=>weight>.6).length||0;
  const u=w.film.uniforms;
  const stock=new Set();
  for(let i=1;i<=9;i++){
   w.film.setChapter('s0'+i);
   const tex=u.chapterLUT.value;
   if(tex)stock.add(tex.uuid);
  }
  result.profiles=stock.size;
  w.film.setChapter('s01');w.film.cinematic=true;
  const pos=cam.position.clone();
  state.setSetting('shake',false);w.film.begin(cam,.05);result.shakeOff=cam.position.distanceTo(pos);w.film.end(cam);
  state.setSetting('shake',true);w.film.begin(cam,.1);result.motion=cam.position.distanceTo(pos);w.film.end(cam);
  result.drift=cam.position.distanceTo(pos);
  if(!hair.length||!skin.length)throw Error('Missing portrait mesh');
  const capture=(label,angle,distance=.55)=>{
   const a=ch.heading+angle;
   cam.position.copy(focus).add(new T.Vector3(-Math.sin(a)*distance,.055,-Math.cos(a)*distance));
   cam.lookAt(focus);cam.fov=cam.aspect<1?57:37;cam.updateProjectionMatrix();
   w.renderer.shadowMap.needsUpdate=true;
   w.renderer.render(scene,cam);
   result.images[label]=w.renderer.domElement.toDataURL('image/jpeg',.94).split(',')[1];
  };
  capture('front',.25);capture('side',1.64);
  ch.setCapVisible(false);capture('bare',1.1);capture('back',2.62);
  for(const o of hair)o.visible=false;
  capture('scalp',2.62);capture('base',1.1);
  for(const o of hair){o.visible=true;o.material.envMapIntensity=0;o.material.roughness=1;o.material.needsUpdate=true}
  capture('matte',2.62);capture('matte-side',1.1);
  w.film.setChapter(null);result.reset=!w.film.active&&u.chapterLUT.value===null;
  return result;
 });
 const {images,...stats}=data;
 const prefix=dir+'/'+orientation+'-'+quality+'-';
 for(const [name,data] of Object.entries(images))fs.writeFileSync(prefix+name+'.jpg',Buffer.from(data,'base64'));
 fs.writeFileSync(prefix+'diag.json',JSON.stringify({stats,errors},null,2)+'\n');
 console.log(stats,errors.slice(0,2));
 assert.equal(stats.profiles,quality==='low'?0:9);
 assert(stats.shakeOff===0&&stats.drift===0&&stats.reset);
 assert(quality==='low'?stats.motion===0:stats.motion>0&&stats.motion<.001);
 if(quality!=='low'){
   assert(stats.eyeVertices>0);
   for(const name of ['brick','wood','iron'])assert(stats.scans.includes(name),'Missing '+name+' scan');
 }
 assert.equal(errors.length,0);
} finally{await b.close()}
