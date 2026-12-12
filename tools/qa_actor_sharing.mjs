// Confirm concurrent GLB reuse, then leave a real room and pose the town actor.
import {createRequire} from 'node:module';
import assert from 'node:assert/strict';
import fs from 'node:fs';
const {chromium}=createRequire(import.meta.url)(process.env.PLAYWRIGHT_CORE||'playwright-core');
const b=await chromium.launch({channel:'chrome',headless:true});
const dir='docs/qa/stream';
fs.mkdirSync(dir,{recursive:true});
try{
 for(const phone of [false,true]){
  const device=phone?'phone':'desk',errors=[];
  const p=await b.newPage({viewport:phone?{width:375,height:812}:{width:1280,height:720},hasTouch:phone,isMobile:phone,deviceScaleFactor:phone?2:1});
  p.on('console',m=>{if(['warning','error'].includes(m.type()))errors.push(m.text().slice(0,320))});
  p.on('pageerror',e=>errors.push(String(e)));
  await p.goto('http://127.0.0.1:8876/?mode=3d&quality=medium&preview=story-review');
  await p.waitForFunction(()=>window.__world3d?.world.presented,null,{timeout:90000});
  await p.locator('#titleButtons button').first().click();
  await p.waitForFunction(()=>__world3d.world.storyStage?.cue==='n2',null,{timeout:50000});
  const data=await p.evaluate(async()=>{
    const {cast,world}=__world3d;
    const url='assets/characters/rb_suit_hero.glb';
    const {actorSource}=await import('/js/world/actor_source.js');
    const {releaseObject}=await import('/js/world/weigh_room_cast.js');
    const hero=cast.actors.get('hero');
    await cast.loadModel(hero);
    const [a,b]=await Promise.all([actorSource(url),actorSource(url)]);
    function body(root){
      let m;root.traverse(o=>{if(o.isSkinnedMesh&&o.material.name.endsWith(' body')&&o.material.map&&!m)m=o});
      return m;
    }
    const x=body(a.scene),y=body(b.scene),town=body(hero.ch.object),stage=body(world.storyStage.actors.hero.ch.object);
    const unique=set=>new Set(set).size===set.length,all=[x,y,town,stage];
    const checks={
      clips:a.animations===b.animations&&a.animations.length>1,
      separate:unique(all.map(m=>m.skeleton.bones[0]))&&unique(all.map(m=>m.material))&&unique(all.map(m=>m.material.map))&&unique(all.map(m=>m.geometry)),
      binds:all.every(m=>m.skeleton.boneInverses===x.skeleton.boneInverses),
      data:all.every(m=>m.geometry.attributes.position.array===x.geometry.attributes.position.array&&m.material.map.source===x.material.map.source)
    };
    window.lost=0;
    for(const obj of [town.material,town.geometry,town.material.map])obj.addEventListener('dispose',()=>window.lost++);
    releaseObject(a.scene);releaseObject(b.scene);
    return checks;
  });
  await p.screenshot({path:dir+'/room-'+device+'.jpg',quality:90});
  await p.evaluate(async()=>{(await import('/js/engine.js')).startScene('s03_workbench','n2')});
  await p.waitForFunction(()=>!__world3d.world.storyStage&&__world3d.cast.actors.get('hero').ch.object.visible);
  await p.waitForTimeout(3300);
  await p.screenshot({path:dir+'/town-'+device+'.jpg',quality:90});
  const state=await p.evaluate(()=>({lost:window.lost,models:performance.getEntriesByType('resource').filter(e=>e.name.endsWith('rb_suit_hero.glb')).length,
    save:Object.keys(localStorage).filter(k=>k.endsWith(':progress')),gl:__world3d.world.renderer.getContext().isContextLost()}));
  console.log(device,data,state,errors);
  fs.writeFileSync(dir+'/sharing-'+device+'.json',JSON.stringify({data,state,errors},null,2)+'\n');
  assert.deepEqual(errors,[]);assert(Object.values(data).every(Boolean));
  assert.deepEqual(state,{lost:0,models:1,save:['fengting:default:story-review:progress'],gl:false});
  await p.close();
 }
}finally{await b.close()}
