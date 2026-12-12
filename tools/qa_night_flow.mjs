// Exercise the real silence clock, a quick departure, and a reset while seated.
// No overriding playback speed, game timers or animation clocks.
import {createRequire} from 'node:module';
import assert from 'node:assert/strict';
import fs from 'node:fs';
const {chromium}=createRequire(import.meta.url)(process.env.PLAYWRIGHT_CORE||'playwright-core');
const b=await chromium.launch({channel:'chrome',headless:true});
const dir='docs/qa/continuity';
fs.mkdirSync(dir,{recursive:true});
try{
 for(const phone of [false,true]){
  const device=phone?'phone':'desk',errors=[];
  if(process.argv[2]&&process.argv[2]!==device)continue;
  const p=await b.newPage({viewport:phone?{width:375,height:812}:{width:1280,height:720},hasTouch:phone,isMobile:phone,deviceScaleFactor:phone?2:1});
  p.on('console',m=>{if(['warning','error'].includes(m.type()))errors.push(m.text().slice(0,320))});
  p.on('pageerror',e=>errors.push(String(e)));
  const snap=id=>p.screenshot({path:dir+'/'+id+'-'+device+'.jpg',quality:90});
  try{
   await p.goto('http://127.0.0.1:8876/?mode=3d&quality=medium&preview=story-review');
   await p.waitForFunction(()=>window.__world3d?.world.presented,null,{timeout:90000});
   await p.mouse.click(10,10);
   await p.evaluate(async()=>{
    const e=await import('/js/engine.js'),state=await import('/js/state.js'),ui=await import('/js/ui.js');
    ui.hideTitle();
    state.setFlags({lost_left_eye:true,brum_saved:true,brum_public:true,brum_v_signed:true});
    const {world,night,player}=__world3d;
    const q=window.flow={e,state,world,player,report:{nodes:[],speech:[],pauses:[],memory:[]}};
    q.report.start=performance.now();
    e.addListener('node',(n,s)=>{
      q.key=Object.keys(s.nodes).find(k=>s.nodes[k]===n);
      q.report.nodes.push({key:q.key,frozen:!!player.frozen,forced:player.forcedAnim||null,stayed:!!state.getFlag('night_stayed'),left:!!state.getFlag('night_left')});
    });
    const speech=night.speech.bind(night);
    night.speech=(n,l)=>{q.report.speech.push(Math.round(performance.now()-q.sat));return speech(n,l)};
    window.addEventListener('fengting:silence',()=>q.report.pauses.push(Math.round(performance.now()-q.sat)));
    q.read=label=>{
      const r=world.renderer;
      q.report.memory.push({label,...r.info.memory,programs:r.info.programs.length,glLost:r.getContext().isContextLost()});
    };
   });
   const sit=async()=>{
    await p.evaluate(()=>{flow.e.startScene('s08_night','night')});
    await p.locator('.sl-btn').filter({hasText:'坐下'}).click({timeout:18000});
    await p.waitForFunction(()=>flow.player.forcedAnim==='sit'&&document.querySelector('.silence.sat'));
    await p.evaluate(()=>{flow.sat=performance.now();flow.read('seated')});
   };
   await sit();
   await snap('sit');
   await p.locator('.sl-leave').click();
   await p.waitForFunction(()=>flow.key==='leave_end');
   await snap('leave');
   if(phone||process.env.NIGHT_FULL){
    await sit();
    await p.waitForFunction(()=>flow.report.pauses.length,null,{timeout:50000});
    await p.waitForTimeout(800);
    await snap('pause');
    await p.waitForFunction(()=>flow.report.speech.length===1,null,{timeout:50000});
    await p.waitForTimeout(1100);
    await snap('first-word');
    await p.waitForFunction(()=>flow.report.speech.length===4,null,{timeout:50000});
    await p.waitForTimeout(1250);
    await snap('last-word');
    await p.locator('.sl-leave').click();
    await p.waitForFunction(()=>flow.key==='stay_end');
    await p.waitForTimeout(660);
    await snap('rising');
    await p.waitForTimeout(1180);
    await snap('stay');
    const clearance=await p.evaluate(()=>{
      const seat=__world3d.night.geometry().point(.85,0,0),p=flow.player.position;
      return flow.report.stoolDistance=Math.hypot(p.x-seat.x,p.z-seat.z);
    });
    assert(clearance>.4,'Visitor still inside the stool');
   }
   await sit();
   await p.evaluate(()=>{flow.e.startScene('s03_workbench','n1')});
   await p.waitForFunction(()=>flow.key==='n1');
   await p.waitForTimeout(550);
   await snap('reset');
   const data=await p.evaluate(()=>{
     flow.read('reset');
     const r=flow.report;r.ms=Math.round(performance.now()-r.start);
     r.save=Object.keys(localStorage).filter(k=>k.endsWith(':progress'));
     return r;
   });
   console.log(device,data.nodes,data.speech,data.pauses,data.memory,errors);
   fs.writeFileSync(dir+'/night-'+device+'.json',JSON.stringify({data,errors},null,2)+'\n');
   assert.deepEqual(errors,[]);assert.deepEqual(data.save,['fengting:default:story-review:progress']);
   assert(!data.memory.some(x=>x.glLost));
   assert(data.nodes.some(n=>n.key==='leave_end'&&n.left&&!n.stayed));
   if(phone||process.env.NIGHT_FULL){
    assert(data.nodes.some(n=>n.key==='stay_end'&&!n.left&&n.stayed));
    assert(data.pauses[0]>=29500&&data.speech[0]>=59500);
   }
   assert(data.nodes.every(n=>!n.frozen&&!n.forced),'a previous action kept control of the player');
  }catch(e){await snap('failure');console.error(errors);throw e}
  finally{await p.close()}
 }
}finally{await b.close()}
