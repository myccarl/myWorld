// Run with a separate Chrome profile against tools/serve.py. No player's save is used.
import {createRequire} from 'node:module';
import fs from 'node:fs';
import {scenes} from '../game/story/index.js';
const {chromium}=createRequire(import.meta.url)(process.env.PLAYWRIGHT_CORE || 'playwright-core');
const [tag='before',...only]=process.argv.slice(2);
if(!/^[a-z0-9_-]+$/i.test(tag)) throw Error('Bad output folder');
const titleOnly=only.includes('--title');
if(titleOnly)only.splice(only.indexOf('--title'),1);
const dir='docs/qa/'+tag;
fs.mkdirSync(dir,{recursive:true});
const browser=await chromium.launch({channel:'chrome',headless:true,args:['--enable-unsafe-swiftshader']});
const origin='http://127.0.0.1:8876/';
async function test(phone,q,name){
 const ctx=await browser.newContext({viewport:phone?{width:375,height:812}:{width:1280,height:720},isMobile:phone,hasTouch:phone,deviceScaleFactor:phone?2:1});
 const p=await ctx.newPage(), errors=[],warnings=[],samples=[],assets={},log={name,errors,warnings,samples,assets};
 const save=()=>fs.writeFileSync(dir+'/'+name+(titleOnly?'-startup':'')+'.json',JSON.stringify(log,null,2)+'\n');
 p.on('console',m=>{if(['error','warning'].includes(m.type()))(m.type()==='error'?errors:warnings).push(m.text().slice(0,480))});
 p.on('pageerror',e=>errors.push(String(e)));
 p.on('response',r=>{if(r.status()>=400)errors.push(r.status()+' '+new URL(r.url()).pathname)});
 await p.addInitScript(()=>{
   performance.setResourceTimingBufferSize(4000);
   for(const method of ['setItem','removeItem']){
    const orig=Storage.prototype[method];
    Storage.prototype[method]=function(k,...args){
     if(k==='fengting:default:progress')throw new Error('Invalid slot');
     return orig.call(this,k,...args)
    }
   }
 });
 async function record(scene,delay,shots){
   const data=await p.evaluate(async({scene,delay})=>{
    const w=__world3d.world, times=[],g=w.renderer.getContext(), label=()=>window.lastLine;
    const frame=()=>new Promise(resolve=>requestAnimationFrame(resolve));
    await frame();
    const start=performance.now(),first=label();
    const canvas=w.renderer.domElement;
    const orig=w.tick;
    w.tick=function(...args){const result=orig.apply(this,args);times.push(performance.now());return result};
    try{while(times.length<5||times.at(-1)-times[0]<2250){await frame();if(performance.now()-start>12000)throw Error('No rendering '+scene)}}finally{w.tick=orig}
    const dt=times.slice(1).map((t,i)=>t-times[i]),mean=dt.reduce((x,y)=>x+y,0)/dt.length;
    return {scene,loadMs:Math.round(start-delay),firstTickMs:Math.round(times[0]-delay),first,last:label(),canvas:[canvas.width,canvas.height],quality:w.qualityName,frames:dt.map(v=>+v.toFixed(2)),fps:+(1000/mean).toFixed(1),glError:g.isContextLost()};
   },{scene,delay});
   samples.push(data); console.log(name,scene,data.loadMs,data.fps,data.first,data.last,errors.length);
   if(data.quality!==q||data.glError)throw Error('Quality/context mismatch');
   if(shots)await p.screenshot({path:dir+'/'+name+'-'+scene+'-1.jpg',quality:90});
   if(shots===3)for(let i=2;i<=3;i++){
     await p.evaluate(async()=>{const ui=await import('/js/ui.js');const prev=window.lastLine;for(let j=0;j<4&&prev===window.lastLine;j++){ui.advance();await new Promise(r=>setTimeout(r,160))}});
     await p.waitForTimeout(650);
     await p.screenshot({path:dir+'/'+name+'-'+scene+'-'+i+'.jpg',quality:90});
     (data.extra??=[]).push(await p.evaluate(()=>window.lastLine));
   }
   Object.assign(assets,await p.evaluate(()=>{const a={};for(const e of performance.getEntriesByType('resource')){const u=new URL(e.name);if(u.origin!==location.origin)continue;a[u.pathname]=Math.max(a[u.pathname]||0,e.encodedBodySize)}return a}));
   save();
 }
 try{
  await p.goto(origin+'?mode=3d&quality='+q+'&preview=story-review',{waitUntil:'domcontentloaded'});
  await p.waitForFunction(()=>window.__world3d?.world.presented&&!document.querySelector('#title').hidden,null,{timeout:90000});
  log.device=await p.evaluate(async()=>{
    const gl=__world3d.world.renderer.getContext(),d=gl.getExtension('WEBGL_debug_renderer_info');
    const engine=await import('/js/engine.js');
    window.lastLine='title';window.events=[];
    engine.addListener('line',(l,n,s)=>{window.lastLine=s.id+'/'+Object.keys(s.nodes).find(k=>s.nodes[k]===n)+'/'+n.say?.indexOf(l);events.push(lastLine)});
    return {gpu:d?gl.getParameter(d.UNMASKED_RENDERER_WEBGL):gl.getParameter(gl.RENDERER),dpr:devicePixelRatio,w:innerWidth,h:innerHeight};
  });
  const shots=q==='medium'?3:1;
  await record('title',0,!titleOnly);
  if(titleOnly){log.done=true;return}
  for(const s of scenes){
    const t=await p.evaluate(async id=>{
      const engine=await import('/js/engine.js'),state=await import('/js/state.js');
      if(id==='s06_storm')state.setFlags({lost_left_eye:true,brum_saved:true,brum_public:true});
      const t=performance.now();
      if(id==='s01_dawn')document.querySelector('#titleButtons button').click();
      else engine.startScene(id);
      return t;
    },s.id);
    await p.waitForFunction(id=>lastLine.startsWith(id+'/'),s.id,{timeout:60000});
    await record(s.id.slice(0,3),t,shots);
  }
  log.save=await p.evaluate(()=>({keys:Object.keys(localStorage).filter(k=>k.endsWith(':progress')),events:window.events}));
  if(log.save.keys.join()!=='fengting:default:story-review:progress')throw Error('Wrong save slot');
  const t=await p.evaluate(async()=>{const engine=await import('/js/engine.js');const t=performance.now();await engine.startScene('@end');lastLine='roam';[...document.querySelectorAll('#titleButtons button')].find(e=>e.innerText==='自由漫游').click();return t});
  await p.waitForFunction(()=>__world3d.world.presented&&document.querySelector('#title').hidden&&document.querySelector('#entryStatus').hidden);
  await p.keyboard.down('w');await record('roam',t,1);await p.keyboard.up('w');
  log.done=true;
 }catch(err){
  errors.push(String(err));console.error(name,err,errors.slice(0,4),warnings.slice(-2));
  await p.screenshot({path:dir+'/'+name+'-error.jpg',timeout:6000}).catch(()=>{});
  process.exitCode=1;
 }finally{save();await ctx.close()}
}
try{
 for(const q of ['medium','high','low'])for(const phone of [false,true]){
   const name=(phone?'phone':'desk')+'-'+q;
   if(!only.length||only.includes(name))await test(phone,q,name)
 }
}finally{await browser.close()}
