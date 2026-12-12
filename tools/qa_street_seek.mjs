// Sample the live renderer and story rigs directly. For interactive flow
// and subtitle verification, use qa_story_frames on the same scenes.
import fs from 'node:fs';
import {createRequire} from 'node:module';
import assert from 'node:assert/strict';
const {chromium}=createRequire(import.meta.url)(process.env.PLAYWRIGHT_CORE||'playwright-core');
const [tag='after',chapter='s02',pattern='.*']=process.argv.slice(2);
assert(/^[a-z0-9_-]+$/i.test(tag)&&/^s0[2-9]$/.test(chapter));
const dir='docs/qa/'+tag;fs.mkdirSync(dir,{recursive:true});
const browser=await chromium.launch({channel:'chrome',headless:true});
try{
 for(const phone of [false,true]){
  const errors=[],frames=[],device=phone?'phone':'desk';
  const page=await browser.newPage({viewport:phone?{width:375,height:812}:{width:1280,height:720},hasTouch:phone,isMobile:phone,deviceScaleFactor:phone?2:1});
  page.on('console',m=>{if(['warning','error'].includes(m.type()))errors.push(m.text().slice(0,320))});
  page.on('pageerror',e=>errors.push(String(e)));
  const result=dir+'/street-'+chapter+'-'+device+'.json';
  try{
   await page.goto('http://127.0.0.1:8876/?mode=3d&quality=medium&preview=story-review');
   await page.waitForFunction(()=>window.__world3d?.world.presented,null,{timeout:90000});
   const keys=await page.evaluate(async({chapter,pattern})=>{
    const {scenes}=await import('/story/index.js'),{world:w,sw,cast,player,follow,props,lighting,lights}=__world3d;
    const scene=scenes.find(s=>s.id.startsWith(chapter));
    const {expressionFor}=await import('/js/world/face_cues.js');

    const {cueLines}=await import('/js/world/street_direction.js');
    const {storyBeats}=await import('/js/world/story_beats.js');
    const {setFlags}=await import('/js/state.js'),ui=await import('/js/ui.js');
    const d=w.storyDirector,{storyMail,shopScenes}=d;
    window.qa={w,d,scene,lights,night:__world3d.night,expressionFor,storyBeats,context:{world:w,player,cast,follow,props,storyMail,shopScenes}};
    if(chapter>='s05')setFlags({lost_left_eye:true,brum_saved:true,brum_public:true,brum_v_signed:true});
    ui.hideTitle();follow.clearShot();w.setSuspended('seek',true);w.paused=false;
    sw.enterScene(scene,{mood:scene.mood});lights.applyScene(scene,scene.mood);w.film.setChapter(scene.id);w.film.cinematic=true;
    await Promise.all([...cast.actors.values()].filter(a=>a.entry).map(a=>cast.loadModel(a)));
    w.tick();
    const keys=[];
    for(const [node,n] of Object.entries(scene.nodes)){
      if(!new RegExp(pattern).test(node)||n.fx3d?.weigh)continue;
      const lines=cueLines(n);
      if(!lines)continue;
      (qa.lines??={})[node]=lines;
      for(const [idx,[who,,m]] of lines.entries()){
        if(m?.cut||m?.card)continue;
        const seconds=chapter==='s08'&&node==='n1'&&idx===0?3.8:node==='barge_save'&&idx===0?2.45:m?.act?.do==='give'?1.5:Math.min(1.34,(m?.duration||storyBeats[m?.act?.do]?.duration||1.58)*.6);
        keys.push({node,idx,seconds});
      }
    }
    return keys;
   },{chapter,pattern});
   assert(keys.length>0);
   for(const key of keys){
    const {shot,...stats}=await page.evaluate(async({node,idx,seconds})=>{
     const {w,d,scene,context,expressionFor,storyBeats}=qa;
     const {cast,storyMail:mail,shopScenes:shop}=context,n=scene.nodes[node],l=qa.lines[node][idx],act=l[2]?.act;
     d.narration.leave();
     if(qa.n!==n){
       d.leave();
       if(scene.id==='s08_night')qa.night.enterNode(n,scene);
       await shop.enter(n,scene);mail.enter(n,scene);await d.enter(n,scene);
       if(n.fx3d?.windows==='cascade')qa.lights.cascade();
       if(n.fx3d?.camera==='release')context.follow.clearShot();
       else if(n.fx3d?.camera)d.camShot(n.fx3d.camera);
       qa.n=n;
     }
     w.film.emotion=expressionFor(scene,n,l);w.film.who=l[0];
     mail.line(l,n);shop.line(l,n);d.line(l,n);
     if(n.system==='silence'&&l[0]==='hero')qa.night.speech(n,l);
     if(scene.id==='s09_daybreak'&&node==='n1'){
       const a=cast.actors.get('hero');
       if(idx===5){qa.hide=a.entry;a.entry=null;a.ch.object.visible=false;}
       if(idx===7&&qa.hide){a.entry=qa.hide;a.ch.object.visible=true;}
     }
     if(shop.active&&!shop.stage)shop.frame(0);
     if(act?.do)d.narration.insert(act,Infinity);
     if(d.supplement)d.narration.insert(d.supplement,Infinity);
     if(act==='staged'&&n.fx3d?.lid==='open')d.narration.insert({who:'hero',do:'openBox'},Infinity);
     if(d.index!==idx)throw Error('Incorrect line index '+node+' '+idx+' '+d.index);
     const seek=d.seek(node,idx,seconds);
     if((act?.do||d.supplement)&&!seek)throw Error('Insert did not seek '+node+' '+idx);
     w.tick();
     if(localStorage.getItem('fengting:default:progress')!==null)throw Error('main save');
     const cue=d.narration.cue||d.mark||d.nightView||(n.system==='silence'?qa.night.angle||'intro':null)||(mail.actor?'mail':shop.active?'shop':n.fx3d?.camera||null);
     return {shot:w.renderer.domElement.toDataURL('image/jpeg',.88).split(',')[1],eye:w.camera.position.toArray(),cue,seek};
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
