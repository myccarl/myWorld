// Deterministic framing checks. Capture the WebGL canvas without dialogue UI.
// Run qa_story_frames separately to check live timings, bars and subtitles.
import fs from 'node:fs';
import {createRequire} from 'node:module';
import assert from 'node:assert/strict';
const {chromium}=createRequire(import.meta.url)(process.env.PLAYWRIGHT_CORE||'playwright-core');
const [tag='after',chapter='s01',pattern='.*']=process.argv.slice(2);
assert(/^[a-z0-9_-]+$/i.test(tag)&&/^s0[1-9]$/.test(chapter));
const dir='docs/qa/'+tag;fs.mkdirSync(dir,{recursive:true});
const browser=await chromium.launch({channel:'chrome',headless:true});
try{
 for(const phone of [false,true]){
  const errors=[],frames=[],device=phone?'phone':'desk';
  const page=await browser.newPage({viewport:phone?{width:375,height:812}:{width:1280,height:720},hasTouch:phone,isMobile:phone,deviceScaleFactor:phone?2:1});
  page.on('console',m=>{if(['warning','error'].includes(m.type()))errors.push(m.text().slice(0,320))});
  page.on('pageerror',e=>errors.push(String(e)));
  const result=dir+'/seek-'+chapter+'-'+device+'.json';
  try{
   await page.goto('http://127.0.0.1:8876/?mode=3d&quality=medium&preview=story-review'+(chapter==='s05'?'&excerpt=greylock':''));
   await page.waitForFunction(()=>window.__world3d?.world.presented,null,{timeout:90000});
   if(chapter==='s05')await page.waitForFunction(()=>__world3d.world.storyStage?.cue==='entry');
   const keys=await page.evaluate(async({chapter,pattern})=>{
    const {scenes}=await import('/story/index.js'),{world:w}=__world3d;
    const scene=scenes.find(s=>s.id.startsWith(chapter));
    const {expressionFor}=await import('/js/world/face_cues.js');
    const engine=await import('/js/engine.js'),ui=await import('/js/ui.js');
    window.qa={w,scene,expressionFor};
    if(chapter!=='s05'){ui.hideTitle();engine.startScene(scene.id,chapter==='s01'?'n2':'n1')}
    const keys=[];
    for(const [node,n] of Object.entries(scene.nodes)){
      if(!new RegExp(pattern).test(node)||!n.say)continue;
      let cue=n.fx3d?.weigh||(chapter==='s01'?node:null);
      for(const [idx,[who,,m]] of n.say.entries()){
        cue=m?.beat||cue;
        if(!cue)continue;
        const marks={n2:[.82],n3_help:[.9,.86],n6:[.9,.92],n7:[.55],n9:[.8,.76,.93],turn:[,,,,,.54]};
        const seconds=marks[node]?.[idx]??Math.min(1.25,(m?.duration||1.55)*.68);
        keys.push({node,cue,idx,seconds});
      }
    }
    return keys;
   },{chapter,pattern});
   await page.waitForFunction(()=>!!qa.w.storyStage,null,{timeout:60000});
   await page.evaluate(()=>{qa.w.setSuspended('seek',true);qa.w.film.cinematic=true});
   assert(keys.length>0);
   for(const key of keys){
    const {shot,...stats}=await page.evaluate(({cue,node,idx,seconds})=>{
     const {w,scene,expressionFor}=qa,room=w.storyStage,n=scene.nodes[node],l=n.say[idx];
     w.film.emotion=expressionFor(scene,n,l);w.film.who=l[0];
     room.enter(cue);room.line(l[0],l[1],idx);room.seek(cue,idx,seconds);room.render(0);
     if(localStorage.getItem('fengting:default:progress')!==null)throw Error('main save');
     return {shot:w.renderer.domElement.toDataURL('image/jpeg',.91).split(',')[1],eye:room.camera.position.toArray(),cue:room.cue};
    },key);
    const file=[chapter,key.node,key.idx,'seek',device].join('-')+'.jpg';
    fs.writeFileSync(dir+'/'+file,Buffer.from(shot,'base64'));
    frames.push({...key,...stats,file});
   }
   console.log(device,frames.length,errors);
   assert.equal(errors.length,0);
  }finally{fs.writeFileSync(result,JSON.stringify({frames,errors},null,2)+'\n');await page.close()}
 }
}finally{await browser.close()}
