// Real Chrome, a disposable review slot, and the same raw line indices for both passes.
import {createRequire} from 'node:module';
import fs from 'node:fs';
import assert from 'node:assert/strict';
import {scenes} from '../game/story/index.js';
const {chromium}=createRequire(import.meta.url)(process.env.PLAYWRIGHT_CORE||'playwright-core');
const [tag='before',filter='.',mode='frames',only='both']=process.argv.slice(2);
assert(/^[\w-]+$/.test(tag));
const root='docs/qa/storm-hearing/'+tag;
fs.mkdirSync(root,{recursive:true});
const cases=[];
for(const scene of scenes.slice(5,7)){
 for(const [node,n] of Object.entries(scene.nodes)){
  const chapter=scene.id.slice(0,3);
  const inputs=n.say||[...n.shout?[n.shout]:[],...(n.lines||[]).map(x=>['narr',x]),...[n.fail,n.success].filter(Boolean).map(x=>['narr',x])];
  for(const [i,[who,txt,m={}]] of inputs.entries()){
   const flags=[...(m.if||[]),...Object.keys(n.set||{})];
   const f=(...xs)=>flags.push(...xs);
   if(node==='jo_ferry')f('side_net');
   if(node==='feel_the_rail')f('lost_left_eye','brum_rail');
   if(node==='barge_save')f('brum_saved');
   if(node==='barge_leave')f('brum_let_drown');
   if(node==='climb_heavy')f('battery_taken');
   if(node.endsWith('_record')&&!node.startsWith('legacy'))f('brum_'+node.split('_')[0]);
   if(node.startsWith('v_'))f('brum_v_'+({sign:'signed',police:'police',kill:'killed'})[node.slice(2)]);
   const times={barge:[1.32,1.65,1.7,1.7],barge_save:[3.05,1,1,1,2.9],barge_leave:[1.24,1.66,1.54],
     n1:[1,1.43],n2:[1.68,1,1.48,1.45,1.48],n3:[1.8,1.2,1.4,1.5,1.2,1.35,1,1.74,1.05,1.7,1.33,1.5],
     reckon:[1.43],v_police:[1,1.45],v_kill:[1.58,1,0,1.32,2],n4:[1.61,1,1,1,1.79]};
   const entry={chapter,node,i,who,txt,cut:!!m.cut,system:!!n.system,flags,at:times[node]?.[i]??1.06};
   const add=(suffix='',override={})=>cases.push({...entry,...override,id:[chapter,node,i,...suffix?[suffix]:[]].join('-')});
   add();
   if(['barge','barge_save','barge_leave'].includes(node)&&!m.if&&!m.ifNot)for(const [suffix,flag] of [['carver','brum_killed'],['eye','lost_left_eye'],['hand','brum_hero_hand']])add(suffix,{flags:[...flags,flag]});
   if(chapter==='s07'&&node==='n3'&&i===8)add('signed',{at:4.12});
   if(node==='barge_save'&&i===0)for(const [k,at] of [ .65,1.12,1.98,2.77,4.36 ].entries())add('throw'+k,{at});
   if(node==='barge_save'&&i===4)add('gate',{at:1.24});
   if(node==='n3'&&i===7)add('room',{at:3.2});
  }
 }
}
// Extra beats for reviewing contacts, independent of the paired baseline.
if(mode==='beats'){
 const details={
   's06-barge-0':[.28,.81],'s06-barge-1':[.16,2.21],
   's06-barge_save-0':[.25,.81,1.91,2.55,3.1,3.7,4.66,5.49,5.84],
   's06-barge_save-4':[.4,1.23,2.98,3.81,5.07,6.43],
   's06-barge_leave-2':[.14,1.19,1.76,2.92],
   's07-n1-1':[3.46,6.2],'s07-n2-0':[.32,1.93],'s07-n2-3':[.72,2.4],
   's07-n3-7':[3.12,4.95],'s07-n3-8':[.94,2.78,4.38],
   's07-reckon-0':[.7,1.88,3.55,5.66],'s07-v_sign-0':[.5,3.68,4.7],
   's07-v_police-1':[.32,1.58,2.68],'s07-v_kill-4':[2.77,5.6],
   's07-n4-0':[.64,2.15,4.9],'s07-n5-4':[.67,2.71,5.21]
 };
 const beats=[];
 for(const [id,times] of Object.entries(details))for(const at of times)beats.push({...cases.find(r=>r.id===id),at,id:id+'-at'+Math.round(at*100)});
 cases.splice(0,cases.length,...beats);
}
const active=cases.filter(x=>new RegExp(filter).test(x.id));
assert(active.length);
const browser=await chromium.launch({channel:'chrome',headless:false,args:['--no-first-run','--mute-audio']});
try{
 for(const device of ['desk','phone']){
  if(only!=='both'&&only!==device)continue;
  const phone=device==='phone',quality=mode==='low'?'low':phone?'medium':'high';
  const p=await browser.newPage({viewport:phone?{width:375,height:812}:{width:1280,height:720},hasTouch:phone,isMobile:phone,deviceScaleFactor:phone?2:1});
  const errors=[],frames=[],out=root+'/'+device+'-'+mode+'-'+active[0].chapter+'.json';
  const save=()=>fs.writeFileSync(out,JSON.stringify({device,quality,frames,errors},null,2)+'\n');
  p.on('console',m=>{if(['error','warning'].includes(m.type()))errors.push(m.text().slice(0,300))});
  p.on('pageerror',e=>errors.push(String(e)));p.on('response',r=>{if(r.status()>=400)errors.push(r.status()+' '+new URL(r.url()).pathname)});
  try{
   await p.goto('http://127.0.0.1:8876/?mode=3d&quality='+quality+'&preview=story-review');
   await p.bringToFront();
   await p.waitForFunction(()=>window.__world3d?.world.presented,null,{timeout:90000});
   await p.evaluate(async()=>{
    const {world:w,sw,cast,player,follow,lights,storm}=__world3d,d=w.storyDirector;
    const {scenes}=await import('/story/index.js'),state=await import('/js/state.js'),ui=await import('/js/ui.js');
    const {cinema}=await import('/js/world/cinema.js'),{expressionFor}=await import('/js/world/face_cues.js');
    const {voiceOf,voiceReady}=await import('/js/voice.js');
    await voiceReady();ui.hideTitle();w.setSuspended('review',true);w.paused=false;
    const tick=()=>w.tick(),frame=()=>new Promise(requestAnimationFrame);
    let scene,node;
    window.prepare=async row=>{
     const {chapter,node:key,i,flags,at}=row;
     ui.hideText();d.narration.leave();d.finish();cinema.fade(0);
     state.setFlags({...Object.fromEntries(Object.keys(state.allFlags()).map(k=>[k,false])),...Object.fromEntries(flags.map(k=>[k,true]))});
     player.ch.setLeftEyeCovered(flags.includes('lost_left_eye'));
     if(!scene?.id.startsWith(chapter)){
       d.leave();follow.clearShot();scene=scenes.find(s=>s.id.startsWith(chapter));
       sw.enterScene(scene,{mood:scene.mood});lights.applyScene(scene,scene.mood);w.film.setChapter(scene.id);
       await Promise.all([...cast.actors.values()].filter(a=>a.entry).map(a=>cast.loadModel(a)));
       tick();
     }
     node=scene.nodes[key];
     await d.shopScenes.enter(node,scene);d.storyMail.enter(node,scene);await d.enter(node,scene);
     d.dip=0;cinema.bars(!row.system);w.film.cinematic=!row.system;
     if(row.system){
       follow.clearShot();
       const result=storm.run(node,{},()=>{throw Error('no 3D storm')});
       if(node.lines){
         const b=storm.zone(node.world.end).getCenter(player.position.clone());
         player.position.lerp(b,Math.min(.955,(i+.35)/node.lines.length));
       }
       for(let k=0;k<6;k++)tick();
       if(node.lines&&i<node.lines.length)storm.caption(null,row.txt);
       if([node.success,node.fail].includes(row.txt))storm.say(row.txt);
       window.endStorm=async()=>{storm.abort();await result;window.endStorm=null};
       return {};
     }
     if(node.fx3d?.windows==='cascade')lights.cascade();
     if(node.fx3d?.camera==='release')follow.clearShot();else if(node.fx3d?.camera)d.camShot(node.fx3d.camera);
     const l=node.say[i],act=l[2]?.act;
     w.film.emotion=expressionFor(scene,node,l);w.film.who=l[0];
     const seconds=(voiceOf(l[0],l[1])?.ms||0)/1000||Infinity;
     if(!row.cut){
       d.storyMail.line(l,node);d.shopScenes.line(l,node);d.line(l,node);
       if(!d.sequence){
        if(act?.do)d.narration.insert(act,seconds);
        if(d.supplement)d.narration.insert(d.supplement,seconds);
       }
       if(row.who!=='narr'){ui.say(row.who,row.txt,{silent:true});ui.advance()}
       tick();d.seek(key,i,at);tick();
     }else tick();
     const set=d.sequence,box=row.who!=='narr'?document.querySelector('#textbox').getBoundingClientRect().top:null;
     const details=set?.inspect?.();
     if(set&&Number.isFinite(seconds)&&!row.cut&&row.who==='narr'&&details.length>seconds-.5999)
       throw Error('Overrunning narration '+row.id);
     const role=({hero:'hero',me:'player','老乔':'fisherman','埃尔西':'elsie','卡弗':'carver','斯拉特':'slater','维克托':'victor','劳森':'lawson'})[row.who];
     if(role&&set&&box){
       const [x,y]=details.faces[role];
       // Check a point below the chin, not just the centre of the face.
       const pos=set.people[role].ik.bones.head.getWorldPosition(player.position.clone());
       pos.y-=.13;
       const chin=(1-pos.project(set.cam).y)*innerHeight*.5;
       if(chin>=box||Math.abs(x)>.84||Math.abs(y)>.65)throw Error('Blocked speaker '+row.id+' '+[x,y,chin,box]);
       details.speakerClearance=box-chin;
     }
     return {seconds,action:act?.do||act,view:d.mark,details,box};
    };
    window.measure=async long=>{
      const count=long?901:181;
      if(long)d.sequence.seek(0);
      const stats=[],r=w.renderer;let lostFocus=0;
      for(let i=0;i<count+21;i++){
        await frame();
        if(document.hidden||!document.hasFocus())lostFocus++;
        tick();if(i>=20)stats.push(performance.now());
      }
      const arr=stats.slice(1).map((v,i)=>v-stats[i]).sort((a,b)=>a-b);
      return {count,seconds:d.sequence?.t,median:arr[Math.floor(count*.5)],p95:arr[Math.floor(count*.95)],worst:arr.at(-1),fps:1000*count/(stats.at(-1)-stats[0]),lostFocus,scale:w.renderScale,calls:r.info.render.calls,...r.info.memory};
    };
    window.check=async()=>{
     await window.endStorm?.();
     if(w.renderer.getContext().isContextLost()||localStorage.getItem('fengting:default:progress')!==null)throw Error('context or slot');
    };
   });
   for(const row of active){
    if(mode==='continuous'){
      if(!/^s06-barge_save-(0|4)$|^s07-(n1-1|n3-8)$/.test(row.id))continue;
    }else if(!['beats','frames'].includes(mode)&&!/^s06-(barge-0|barge_save-0|barge_save-4)$|^s07-(n1-1|n3-7|v_police-1)$/.test(row.id))continue;
    let data=await p.evaluate(r=>prepare(r),row);
    if(!['beats','frames'].includes(mode)){
     await p.bringToFront();data.perf=await p.evaluate(long=>measure(long),mode==='continuous');
     if(mode==='continuous')assert(data.perf.seconds>=data.details.length,'Short run '+row.id);
     console.log(device,row.id,JSON.stringify(data.perf));assert(!data.perf.lostFocus);
    }
    const file=row.id+'-'+device+(['beats','frames'].includes(mode)?'':'-'+mode)+'.jpg';
    await p.screenshot({path:root+'/'+file,quality:91,scale:'css',animations:'disabled'});
    await p.evaluate(()=>check());
    frames.push({...row,...data,file});if(frames.length%10===0){save();console.log(device,row.id,frames.length)}
    assert.deepEqual(errors,[]);
   }
   console.log(device,frames.length,errors);
  }finally{save();await p.close()}
 }
}finally{await browser.close()}
