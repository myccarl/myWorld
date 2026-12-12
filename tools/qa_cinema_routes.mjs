// Repeated chapter changes in one browser context. Exercise the real world,
// rigs, chapter curtains, voice skip and line clocks. Script choices, hubs,
// timed games and credits so that every route reaches a reproducible ending.
import {createRequire} from 'node:module';
import assert from 'node:assert/strict';
import fs from 'node:fs';
const {chromium}=createRequire(import.meta.url)(process.env.PLAYWRIGHT_CORE||'playwright-core');
const b=await chromium.launch({channel:'chrome',headless:true});
const phone=process.argv[2]!=='desk',device=phone?'phone':'desk',dir='docs/qa/continuity';
fs.mkdirSync(dir,{recursive:true});
const report={device,errors:[],runs:[]};
const save=()=>fs.writeFileSync(dir+'/routes-'+device+'.json',JSON.stringify(report,null,2)+'\n');
try{
 const p=await b.newPage({viewport:phone?{width:375,height:812}:{width:1280,height:720},hasTouch:phone,isMobile:phone,deviceScaleFactor:phone?2:1});
 p.on('console',m=>{if(['warning','error'].includes(m.type()))report.errors.push(m.text().slice(0,320))});
 p.on('pageerror',e=>report.errors.push(String(e)));
 p.on('response',r=>{if(r.status()>=400)report.errors.push(r.status()+' '+new URL(r.url()).pathname)});
 await p.goto('http://127.0.0.1:8876/?mode=3d&quality=medium&preview=story-review');
 await p.waitForFunction(()=>window.__world3d?.world.presented,null,{timeout:90000});
 await p.mouse.click(10,10);
 await p.evaluate(async()=>{
  const e=await import('/js/engine.js'),state=await import('/js/state.js'),ui=await import('/js/ui.js');
  const {world:w}=__world3d;
  const qa=window.testRun={e,state,ui,w};
  e.setOnEnd(()=>{qa.done=true});
  e.addListener('line',()=>{qa.lines++});
  e.addListener('node',(n,s)=>{
    const key=Object.keys(s.nodes).find(k=>s.nodes[k]===n);
    qa.path.push(s.id+'/'+key);
    if(qa.path.length>130)throw Error('Loop '+qa.path.slice(-4));
  });
  const flag=state.getFlag;
  const targets={
    public:['struck','clerk_deal','lawson_feint','barge_save','v_sign'],
    pay:['struck','clerk_press','lawson_yes','barge_leave','v_kill'],
    seat:['paid','clerk_deal','lawson_no','barge_save','v_police']
  };
  ui.setChooser((choices,hotspots,{scene,nodeId,hub})=>{
    if(hub)w.storyDirector.leave();
    const r=qa.route,seat=r==='seat',id=scene.id.slice(0,3)+'/'+nodeId;
    const [collect,clerk,lawson,barge,reckon]=targets[r];
    const shop=!flag('got_parts')?'buy1':seat&&!flag('brum_copy')?'copy_book':'@back';
    const target={
      's01/collect':collect,'s02/hub':!flag('got_parts')?'shop':seat&&!flag('side_net')?'fish1':'leave',
      's02/shop':shop,'s02/shop_menu':shop,
      's03/hub':!flag('clue_tide')?'tide':!flag('clue_wiring')?'wiring':'reason','s03/clerk':clerk,
      's04/fix1':'fix2','s04/lawson':lawson,'s05/n3':r==='public'?'learn_rail':'learn_names','s05/n4':'prepare_'+r,
      's06/n1':seat?'jo_ferry':'w1','s06/bridge':r==='public'?'feel_the_rail':'h1','s06/barge':barge,
      's07/n3':r==='pay'?'dock_witness':'mirror_receipt','s07/reckon':reckon
    }[id]??choices[0]?.goto;
    for(const [kind,list] of [['choice',choices],['hotspot',hotspots]]){
      const index=list.findIndex(v=>v.goto===target);
      if(index>=0)return Promise.resolve({kind,index});
    }
    throw Error('Unavailable choice '+id+' -> '+target);
  });
  for(const name of ['notebook','storm','bside','letter'])e.setSystemOverride(name,n=>n.done);
  e.setSystemOverride('quickdraw',n=>n[{public:'done_shield',pay:'done_shoot',seat:'done'}[qa.route]]);
  e.setSystemOverride('silence',n=>n.done_stay);
 });
 for(const route of process.argv.length>3?process.argv.slice(3):['public','pay','seat','public']){
  const data=await p.evaluate(async route=>{
    const q=testRun,{w,ui,e,state}=q;
    q.path=[];q.lines=0;q.done=false;q.route=route;
    state.newGame();ui.hideTitle();
    const start=performance.now(),memory=[];
    const resources=()=>({...w.renderer.info.memory,programs:w.renderer.info.programs.length});
    let last=0;
    const timer=setInterval(()=>{
      const skip=document.getElementById('skipVoice');
      if(!skip.hidden)skip.click();else ui.advance();
      if(last!==q.path.length){
        last=q.path.length;
        if(q.path[last-1].endsWith('/n1'))memory.push({key:q.path[last-1],...resources()});
      }
    },75);
    let watch;
    try{
      await Promise.race([e.startScene(e.firstSceneId()),new Promise((_,reject)=>{
        watch=setTimeout(()=>reject(Error('Stalled '+q.path.slice(-4))),140000);
      })]);
    }finally{clearInterval(timer);clearTimeout(watch)}
    await new Promise(resolve=>setTimeout(resolve,450));
    return {route,path:q.path,lines:q.lines,done:q.done,ms:Math.round(performance.now()-start),
      memory,end:resources(),lost:w.renderer.getContext().isContextLost(),hasSave:state.hasSave(),
      flags:['brum_published','brum_repaid','brum_elected'].filter(state.getFlag),
      keys:Object.keys(localStorage).filter(k=>k.endsWith(':progress'))};
  },route);
  report.runs.push(data);save();
  console.log(route,data.ms,data.lines,data.path.length,data.end,data.flags,report.errors.slice(-3));
  assert(data.done&&!data.lost&&!data.hasSave&&data.path.includes('s09_daybreak/end_'+route));
  assert.equal(new Set(data.path.map(k=>k.split('/')[0])).size,9);
  assert.deepEqual(data.flags,[{public:'brum_published',pay:'brum_repaid',seat:'brum_elected'}[route]]);
  assert.deepEqual(data.keys,['fengting:default:story-review:progress']);
  assert.deepEqual(report.errors,[]);
 }
}finally{save();await b.close()}
