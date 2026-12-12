// Look beyond the first two seconds. Count actual submissions and new GPU
// resources around the first camera reversal of the night scene.
import {createRequire} from 'node:module';
import assert from 'node:assert/strict';
import fs from 'node:fs';
const {chromium}=createRequire(import.meta.url)(process.env.PLAYWRIGHT_CORE||'playwright-core');
const b=await chromium.launch({channel:'chrome',headless:true});
const tag=process.argv[2]||'continuity';
assert(/^[a-z0-9_-]+$/i.test(tag));
const dir='docs/qa/'+tag;
fs.mkdirSync(dir,{recursive:true});
try{
 for(const phone of [false,true]){
  const device=phone?'phone':'desk',q=phone?'medium':'high',errors=[];
  const p=await b.newPage({viewport:phone?{width:375,height:812}:{width:1280,height:720},hasTouch:phone,isMobile:phone,deviceScaleFactor:phone?2:1});
  p.on('console',m=>{if(['warning','error'].includes(m.type()))errors.push(m.text().slice(0,320))});
  p.on('pageerror',e=>errors.push(String(e)));
  await p.goto('http://127.0.0.1:8876/?mode=3d&quality='+q+'&preview=story-review');
  await p.waitForFunction(()=>window.__world3d?.world.presented,null,{timeout:90000});
  await p.mouse.click(10,10);
  const data=await p.evaluate(async station=>{
    const e=await import('/js/engine.js'),state=await import('/js/state.js'),ui=await import('/js/ui.js');
    ui.hideTitle();
    state.setFlags({lost_left_eye:true,brum_saved:true,brum_public:true,brum_v_signed:true});
    const {world:w}=__world3d,r=w.renderer,frames=[],events=[];
    if(station){
      e.startScene('s07_station');
      await new Promise(done=>setTimeout(done,5400));
    }
    let zero,previous,cam=w.camera.position.clone(),orig=w.tick;
    e.addListener('line',(l,n,s)=>{
      zero??=performance.now();
      events.push([s.id,n.say?.indexOf(l),Math.round(performance.now()-zero)]);
    });
    w.tick=function(...args){
      const start=performance.now(),g=r.info.memory.geometries,t=r.info.memory.textures,p=r.info.programs.length;
      orig.apply(this,args);
      const end=performance.now();
      if(zero&&previous){
        const moved=cam.distanceTo(w.camera.position);
        frames.push({at:Math.round(end-zero),dt:+(end-previous).toFixed(2),work:+(end-start).toFixed(2),moved:+moved.toFixed(3),
          programs:r.info.programs.length-p,geometry:r.info.memory.geometries-g,textures:r.info.memory.textures-t});
      }
      cam.copy(w.camera.position);previous=end;
    };
    const start=performance.now();
    e.startScene('s08_night');
    while(!zero||performance.now()-zero<5000){
      if(performance.now()-start>20000)throw Error('Missing tea insert');
      await new Promise(requestAnimationFrame);
    }
    w.tick=orig;
    return {frames,events,gl:r.getContext().isContextLost(),keys:Object.keys(localStorage).filter(k=>k.endsWith(':progress'))};
  },process.argv.includes('--station'));
  const cut=data.frames.filter(v=>v.at>1200&&v.at<3400);
  const peak=cut.reduce((a,b)=>a.dt>b.dt?a:b),move=cut.reduce((a,b)=>a.moved>b.moved?a:b);
  await p.screenshot({path:dir+'/tea-'+device+'.jpg',quality:90});
  fs.writeFileSync(dir+'/tea-'+device+'.json',JSON.stringify({peak,move,data,errors},null,2)+'\n');
  console.log(device,'peak',peak,'cut',move,'errors',errors);
  assert(!data.gl&&move.moved>.3);assert.deepEqual(errors,[]);
  assert.deepEqual(data.keys,['fengting:default:story-review:progress']);
  await p.close();
 }
}finally{await b.close()}
