// Render staged GLBs through the same loader, material hooks and room
// lighting as the story. A Playwright route keeps unapproved builds local.
import fs from 'node:fs';
import path from 'node:path';
import assert from 'node:assert/strict';
import {createRequire} from 'node:module';
const {chromium}=createRequire(import.meta.url)(process.env.PLAYWRIGHT_CORE || 'playwright-core');
const [tag='cast',folder='game/assets/characters']=process.argv.slice(2);
assert(/^[a-z0-9_-]+$/i.test(tag));
const dir='docs/qa/'+tag;fs.mkdirSync(dir,{recursive:true});
const files=fs.readdirSync(folder).filter(n=>/^rb_(suit|work)_\w+\.glb$/.test(n)).sort();
assert(files.length>0);
const motions={
 hero:'chair_sit chair_rise seated_talk desk_write check_drawer kneel_down serve_drink box_hold box_walk stair_climb type_start type_keys type_stop door_in repair_device lid_open lid_close turn_stand rub_arm',
 player:'help_up reach_down drink reach_out',elsie:'drawer_open door_exit phone_hold cabinet',
 joe:'rope_pull lever',nell:'kite_back',victor:'count_fingers seated_wait'
};
const b=await chromium.launch({channel:'chrome',headless:true});
try{
 for(const phone of [false,true]){
  const errors=[],name=phone?'phone':'desk';
  const p=await b.newPage({viewport:phone?{width:375,height:812}:{width:1280,height:720},hasTouch:phone,isMobile:phone,deviceScaleFactor:phone?2:1});
  p.on('console',m=>{if(['warning','error'].includes(m.type()))errors.push(m.text().slice(0,420))});
  p.on('pageerror',e=>errors.push(String(e)));
  await p.route('**/qa-cast/**',async route=>{
   const f=path.basename(new URL(route.request().url()).pathname);
   if(!files.includes(f))return route.abort();
   await route.fulfill({path:path.resolve(folder,f),contentType:'model/gltf-binary'});
  });
  await p.goto('http://127.0.0.1:8876/?mode=3d&quality=medium&preview=story-review');
  await p.waitForFunction(()=>window.__world3d?.world.presented,null,{timeout:90000});
  const data=[];
  for(const file of files){
   const takes=motions[file.slice(0,-4).split('_').pop()]?.split(' ')||[];
   const {image,poses,...stats}=await p.evaluate(async({file,phone,takes})=>{
    const T=await import('three'),{world}=__world3d;
    const {loadGltfCharacter}=await import('/js/world/character.js');
    const {bindRocketboxFace}=await import('/js/world/rocketbox_face.js');
    const {releaseObject}=await import('/js/world/weigh_room_cast.js');
    const {lightWeighRoom}=await import('/js/world/weigh_lighting.js');
    if(!window.studio){
      world.setSuspended('studio',true);
      const scene=new T.Scene(),light=lightWeighRoom(scene,world);
      await light.ready;
      scene.add(new T.DirectionalLight(0xffece0,1.22));
      window.studio={scene};
    }
    const {scene}=studio;
    const ch=await loadGltfCharacter('/qa-cast/'+file,{world,height:1.75,stage:true});
    scene.add(ch.object);ch.heading=2.95;ch.pose([['idle_breathing',.63]]);ch.update(0);
    const cam=new T.PerspectiveCamera(phone?44:31,innerWidth/innerHeight,.05,30);
    cam.position.set(0,1.32,phone?2.55:1.64);
    cam.lookAt(0,phone?.91:1.36,0);
    world.renderer.shadowMap.needsUpdate=true;
    world.renderer.render(scene,cam);
    const face=!!bindRocketboxFace(ch.object);
    const image=world.renderer.domElement.toDataURL('image/jpeg',.91).split(',')[1];
    const poses={},samples={},pt=new T.Vector3();
    const {ContactPose}=await import('/js/world/leisure_pose.js');
    const ik=new ContactPose();ik.bind(ch);
    for(const clip of takes){
      const dur=ch.clipLength(clip);
      if(!dur)throw Error('Missing '+clip);
      const points=[];
      for(let i=0;i<=10;i++){
        ch.pose([[clip,i*dur/10]]);ch.update(0);
        const point={};
        for(const key of ['head','pelvis','hand_l','hand_r','foot_l','foot_r']){
          const xyz=ik.bones[key].getWorldPosition(pt).toArray();
          if(!xyz.every(Number.isFinite))throw Error(file+' '+clip+' '+key);
          point[key]=xyz.map(x=>+x.toFixed(3));
        }
        points.push(point);
        if(i===5){
          cam.position.set(.56,1.3,phone?3.2:3.98);
          cam.lookAt(0,.91,0);world.renderer.render(scene,cam);
          poses[clip]=world.renderer.domElement.toDataURL('image/jpeg',.84).split(',')[1];
        }
      }
      samples[clip]={dur,points};
    }
    scene.remove(ch.object);
    releaseObject(ch.object);
    return {image,poses,samples,file,face,idle:ch.clipLength('idle_breathing'),talk:ch.clipLength('talk_calm')};
   },{file,phone,takes});
   for(const [name,b64] of Object.entries(poses))fs.writeFileSync(dir+'/pose-'+name+'-'+(phone?'phone':'desk')+'.jpg',Buffer.from(b64,'base64'));
   fs.writeFileSync(dir+'/'+name+'-'+file.slice(0,-4)+'.jpg',Buffer.from(image,'base64'));
   data.push(stats);
  }
  fs.writeFileSync(dir+'/'+name+'.json',JSON.stringify({errors,data},null,2)+'\n');
  console.log(name,data.length,errors);
  assert(data.every(r=>r.face&&r.idle>0&&r.talk>0)&&!errors.length);
  await p.close();
 }
}finally{await b.close()}
