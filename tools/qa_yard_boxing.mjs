// Start tools/serve.py on port 8765, then use a visible Chrome window:
// PLAYWRIGHT_CORE=... node tools/qa_yard_boxing.mjs review rounds phone,desk,female
// Use "basic" for the fixed input benchmark or "verify" to recheck saved records.
// YARD_RECORD=1 also records the presented canvas, with no synthetic stepping.
// Frame columns: bout ms, interval ms, root gap, yaw, distance, insert, fall,
// two pairs of projected foot/head anchors, pelvis/spine/head gaps, balloon, drops.
import fs from 'node:fs';
import {createRequire} from 'node:module';
import assert from 'node:assert/strict';
const {chromium}=createRequire(import.meta.url)(process.env.PLAYWRIGHT_CORE||'playwright-core');
const [tag='review',mode='rounds',sizes='phone,desk,female']=process.argv.slice(2);
assert(/^[a-zA-Z0-9_-]+$/.test(tag));
assert(['rounds','basic','verify'].includes(mode));
assert(sizes.split(',').every(v=>['desk','phone','female'].includes(v)));
const base='http://127.0.0.1:8765',dir='docs/qa/yard_boxing/'+tag;
function verify(data,size){
  const female=size==='female',count=female?1:3;
  assert.equal(data.player,female?'f':'m');
  assert.equal(data.hidden,0);
  assert.deepEqual(data.errors,[]);
  assert(data.slot.every(key=>key==='fengting:default:story-review:progress'));
  assert.equal(data.result.length,count+1);
  assert(data.result.slice(0,count).every(r=>Math.max(r[0],r[1])===5));
  assert(data.balloon&&data.snaps.includes('leave-exit'));
  if(!female)for(const id of ['hit','extend','combo','defence-block','defence-evade','power','defence-player-down','defence-player-ready']){
    assert(data.snaps.includes(id),'missing '+id);
  }
  assert(data.cuffs.n>0&&data.cuffs.max<.001,'glove detached from wrist');
  assert(data.frames.length>0&&data.frames.every(r=>r[2]>=.75&&r[16]>=.75&&!r[18]),'spacing or scenery');
  if(data.motion){
    const {clips,contacts}=data.motion;
    for(const name of ['jab','cross','hook','box_idle','hit_body','knockdown','get_up','block','dodge']){
      if(!female)assert(clips.some(hist=>hist['yard_'+name]),'missing capture '+name);
    }
    assert(contacts.length>0);
    for(const c of contacts)assert(c.player?c.time>=.34&&c.time<=.69:c.time>=.56&&c.time<=.72,'contact outside original window');
  }
  const times=data.frames.filter(r=>r[0]>=600).map(r=>r[1]).sort((a,b)=>a-b);
  console.log(size,count,'rounds',Math.round(times.length*1000/times.reduce((a,b)=>a+b)),'fps, P95',times[Math.ceil(.95*times.length)-1],'ms');
}
if(mode==='verify'){
  for(const size of sizes.split(','))verify(JSON.parse(fs.readFileSync(dir+'/'+size+'-log.json')),size);
  process.exit(0);
}
fs.mkdirSync(dir,{recursive:true});
const browser=await chromium.launch({channel:'chrome',headless:false,args:['--mute-audio','--no-first-run','--autoplay-policy=no-user-gesture-required']});
try{
for(const size of sizes.split(',')){
 const phone=size!=='desk',female=size==='female',errors=[];
 const page=await browser.newPage({viewport:phone?{width:390,height:844}:{width:800,height:600},hasTouch:phone,isMobile:phone,deviceScaleFactor:1});
 const name=dir+'/'+size+'-';
 if(female)await page.route(base+'/configs/default.json',async r=>r.fulfill({json:{...await(await r.fetch()).json(),player:'f'}}));
 page.on('pageerror',e=>{errors.push(e.message);console.log('ERROR',e.stack)});
 page.on('console',m=>{if(['warning','error'].includes(m.type()))console.log(m.type(),m.text().slice(0,200))});
 await page.exposeFunction('photo',(id,b)=>fs.writeFileSync(name+id+'.jpg',Buffer.from(b,'base64')));
 const record=process.env.YARD_RECORD==='1';
 if(record)await page.exposeFunction('storeVideo',b=>fs.appendFileSync(name+'live.webm',Buffer.from(b,'base64')));
 await page.goto(base+'/?mode=3d&quality=high&preview=story-review&outing=yardboxing&debug',{waitUntil:'domcontentloaded'});
 assert.equal(new URL(page.url()).searchParams.get('preview'),'story-review');
 await page.bringToFront();
 await page.getByText('自由漫游',{exact:true}).first().click({timeout:90000});
 await page.waitForFunction(()=>window.__world3d?.sw.leisure?.active&&__world3d.world.presented&&document.getElementById('interactBtn3d').textContent==='切磋',null,{timeout:100000});
 console.log(size,'ready');
 if(record){
   fs.writeFileSync(name+'live.webm','');
   await page.evaluate(()=>{
     const stream=__world3d.world.renderer.domElement.captureStream(30);
     const recorder=new MediaRecorder(stream,{mimeType:'video/webm;codecs=vp8',videoBitsPerSecond:2400000});
     let writes=Promise.resolve();
     recorder.ondataavailable=({data})=>{
       writes=writes.then(async()=>{
         const reader=new FileReader();
         const loaded=new Promise(done=>{reader.onload=done});
         reader.readAsDataURL(data);await loaded;
         await window.storeVideo(reader.result.split(',')[1]);
       });
     };
     window.endFilm=()=>new Promise(resolve=>{
       recorder.onstop=()=>{stream.getTracks().forEach(t=>t.stop());writes.then(resolve)};
       recorder.stop();
     });
     recorder.start(1000);
   });
 }
 await page.evaluate(async detailed=>{
  if(new URL(location.href).searchParams.get('preview')!=='story-review')throw Error('preview');
  const {world:w,sw,player:p,follow:f}=__world3d,s=sw.leisure.spar;
  const {getConfig}=await import('/js/config.js');
  const tick=w.tick.bind(w),c=w.renderer.domElement;
  const data=window.qa={player:getConfig().player,frames:[],events:[],samples:[],hidden:0,prefix:'',snaps:[],duels:[],result:[]};
  const seen=new Set(),T=await import('three'),pt=new T.Vector3(),cam=w.camera;
  let prior=false,time=performance.now(),score=0,against=0,prev='',prevFall=false,prevClock='',age=0;
  window.spar=s;
  const live=detailed&&!!s.playerBoxer.motion;
  if(live){
    data.motion={clips:[{},{}],contacts:[]};
    // Sample exactly where the game awards the hit, even on a final point
    // that clears the strike and gloves before the next render callback.
    const record=(player,blocked)=>{
      const {playerBoxer:a,opponentBoxer:b}=s;
      const [attacker,victim]=player?[a,b]:[b,a],m=attacker.motion;
      const hand=m.side,shot=attacker.gloves[hand==='l'?0:1].position;
      const joint=(actor,n)=>actor.pose.bones[n].getWorldPosition(new T.Vector3());
      const elbow=joint(attacker,'lowerarm_'+hand);
      const angle=joint(attacker,'upperarm_'+hand).sub(elbow).angleTo(joint(attacker,'hand_'+hand).sub(elbow));
      const level=m.high?'head':'spine_03';
      const target=joint(victim,level);target.y+=m.high?.046:.055;
      const time=player?s.strike.t/s.strike.duration:s.enemy.t-(s.enemy.heavy?.18:0);
      data.motion.contacts.push({player,blocked,name:m.attack.name,level,time,u:m.attack.u,
        elbow:Math.round(angle*180/Math.PI),toBone:+shot.distanceTo(target).toFixed(3),
        toMitt:+Math.min(...victim.gloves.map(g=>shot.distanceTo(g.position))).toFixed(3)});
    };
    const impact=s.feedback.bind(s),block=s.blockImpact.bind(s);
    s.feedback=(heavy,received,point,wound,side)=>{
      if(s.captured())record(!received,!wound);
      return impact(heavy,received,point,wound,side);
    };
    s.blockImpact=(...args)=>{if(s.captured())record(false,true);return block(...args)};
  }
  const save=id=>{if(seen.has(id))return;seen.add(id);data.snaps.push(id);photo(id,c.toDataURL('image/jpeg',.94).split(',')[1])};
  w.tick=function(...args){
   const ret=tick(...args),now=performance.now(),dt=now-time;time=now;
   if(document.hidden)data.hidden++;
   const a=p.position,b=s.partner.object.position;
   const photo=k=>save(data.prefix+k);
   if(s.duel!==prior){
    if(s.duel){age=0;score=against=0;prev='';data.duels.push(data.frames.length)}
    else{data.result.push([s.score,s.against,s.notice]);photo('exit')}
    prior=s.duel;
   }
   if(!s.duel)return ret;
   age+=dt;
   if(live){
     for(const [i,actor] of [s.playerBoxer,s.opponentBoxer].entries()){
       const hist=data.motion.clips[i];
       for(const [name,,weight] of actor.motion.layers)if(weight>.1)hist[name]=(hist[name]||0)+1;
       const reaction=actor.motion.hit;
       if(reaction&&reaction.t>reaction.length*.21)photo((i?'partner-':'player-')+reaction.name);
     }
     const active=s.playerBoxer.motion.attack;
     if(active&&active.u>=.44&&active.u<.57)photo('reach-'+active.name);
     if(s.playerBoxer.motion.aim>.9)photo('apex');
     if(s.enemy?.heavy&&s.enemy.t>.57&&s.enemy.t<.62)photo('charge');
     if(s.strike&&s.opponentBoxer.motion.guard>.6&&active?.u>.4)photo('covered');
     if(s.enemy?.t>.555&&s.enemy?.t<.62&&!s.enemy.heavy)photo('reply');
     if(s.opponentBoxer.motion.guard>.72)photo('partner-cover');
     if(s.fall&&s.fall.t>1.92)photo((s.fall.player?'player':'partner')+'-push');
   }
   const gap=Math.hypot(a.x-b.x,a.z-b.z);
   const proj=(x,y,z)=>{pt.set(x,y,z).project(cam);return [pt.x,pt.y].map(n=>+n.toFixed(3))};
   const bounds=[a,b].flatMap(t=>[...proj(t.x,t.y,t.z),...proj(t.x,t.y+1.79,t.z)]);
   const shot=f.bout?.reaction>=0&&f.t-f.bout.reaction<.61;
   const frame=[Math.round(age),+dt.toFixed(2),+gap.toFixed(4),+f.yaw.toFixed(4),+f.dist.toFixed(2),shot?1:0,s.fall?1:0,...bounds];
   {
      const bp=s.playerBoxer.pose.bones,bo=s.opponentBoxer.pose.bones;
      const gapAt=joint=>{
       if(!bp[joint]||!bo[joint])return null;
       const t=bp[joint].matrixWorld.elements,u=bo[joint].matrixWorld.elements;
       return +Math.hypot(t[12]-u[12],t[14]-u[14]).toFixed(4)
      };
      frame.push(gapAt('pelvis'),gapAt('spine_02'),gapAt('head'),s.l.rides.balloon.root.visible?1:0,s.spray.mesh.count);
      if(s.spray.mesh.count>0&&s.spray.drops.some(d=>d.age>.062&&d.age<.14))photo('sweat');
      if(f.bout?.zoom>.989)photo('peak');
      if(s.strike?.heavy&&s.strike.t>.293&&s.strike.t<.348&&s.chain!==2)photo('power');
   }
   if(data.frames.length%12===0){
    data.cuffs??={n:0,max:0,scale:[]};
    for(const boxer of [s.playerBoxer,s.opponentBoxer]){
      for(let k=0;k<2;k++){
        const hand=boxer.pose.bones['hand_'+(k?'r':'l')],g=boxer.gloves[k];
        if(!hand||!g.visible||!boxer.mitts)continue;
        const err=pt.set(0,0,-.122).applyMatrix4(g.matrixWorld).distanceTo(new T.Vector3().setFromMatrixPosition(hand.matrixWorld));
        data.cuffs.n++;data.cuffs.max=Math.max(err,data.cuffs.max);
        const scale=+g.scale.z.toFixed(5);if(!data.cuffs.scale.includes(scale))data.cuffs.scale.push(scale);
      }
    }
   }
   data.frames.push(frame);
   const fps=document.getElementById('frameReadout')?.innerText.split('\n')[0];
   if(fps&&fps!==prevClock){prevClock=fps;data.samples.push(fps)}
   if(age>630)photo('stance');
   if(prev!==s.notice||score!==s.score||against!==s.against){
     data.events.push([data.prefix,Math.round(age),s.notice,s.score,s.against,+gap.toFixed(3),s.chain,s.strike?.heavy]);
     if(s.score>score){photo(s.chain===2?'combo':s.strike?.heavy?'heavy':'hit');score=s.score}
     if(s.against>against){photo('received');against=s.against}
     if(/架住|挡准|格挡成功/.test(s.notice))photo('block');
     if(/闪开了/.test(s.notice))photo('evade');
     prev=s.notice;
   }
   if(s.guardWeight>.94)photo('guard');
   if(s.dodge>0&&s.dodge<.24)photo('dodge');
   if(s.strike?.t>=s.strike?.duration*.49&&s.strike?.t<=s.strike?.duration*.61)photo(s.chain===2?'third':s.strike.heavy?'heavy-extend':'extend');
   if(s.enemy?.t>(s.enemy?.heavy?.78:.60)&&s.blockInput!=null)photo('parry');
   if(s.blockInput!=null&&s.enemy?.t>.52&&s.enemy?.t<.56)photo('approach');
   if(s.enemy?.t>.65&&s.enemy?.heavy&&s.dodge>0)photo('slip');
   if(s.strike?.heavy&&s.chain===2&&s.strike.t>.22&&s.strike.t<.26)photo('windup');
   if(s.spray.mesh.count&&s.spray.drops.some(d=>d.age>.12&&d.age<.15))photo('drops');
   if(shot)photo('close');
   if(s.fall){
     const key=s.fall.player?'player':'partner';
     if(s.fall.t>.16)photo(key+'-fall');
     if(s.fall.t>.68)photo(key+'-down');
     if(s.fall.t>1.63)photo(key+'-up');
     if(s.fall.t>2.42)photo(key+'-stand');
     prevFall=key;
   }else if(prevFall){photo(prevFall+'-ready');prevFall=false}
   return ret;
  };
 },mode==='rounds');
 const wait=(fn,t=15000)=>page.waitForFunction(fn,null,{timeout:t});
 const sleep=t=>page.waitForTimeout(t);
 const press=async(id,hold=55)=>{
  const loc=page.locator('[data-fight='+id+']'),box=await loc.boundingBox();
  if(!box)throw Error('Missing button '+id);
  await page.mouse.move(box.x+box.width/2,box.y+box.height/2);await page.mouse.down();await sleep(hold);await page.mouse.up();
 };
 const start=async(prefix='')=>{
  await page.evaluate(prefix=>{qa.prefix=prefix},prefix);
  await page.locator('#interactBtn3d').click({timeout:15000});
  await wait(()=>spar.duel,45000);console.log(size,'start',prefix);
 };
 const info=async()=>await page.evaluate(()=>({player:qa.player,samples:qa.samples,events:qa.events,frames:qa.frames.length,duels:qa.duels,results:qa.result,hidden:qa.hidden}));
 try{
  await sleep(600);
  await page.screenshot({path:name+'entry.jpg'});
  await start();await sleep(850);
  await page.screenshot({path:name+'ui.jpg'});
  if(mode==='basic'){
    await press('strike');await sleep(220);await press('strike');await sleep(310);await press('strike');
    await sleep(910);await press('block',1550);await press('strike',350);
    await sleep(890);await press('dodge');await sleep(1350);
    if(await page.evaluate(()=>spar.duel))await press('leave');
    await sleep(550);
  }
  if(mode==='rounds'){
   const strikes=async()=>{
    for(let i=0;i<114;i++){
      const state=await page.evaluate(()=>!spar.duel?'done':spar.fall||spar.winDelay||spar.stagger>.07||spar.dodge>0?'delay':spar.strike&&spar.strike.t<spar.strike.duration*.48?'delay':'tap');
      if(state==='done')return;
      if(state==='tap'){await press('strike');await sleep(130)}else await sleep(122);
    }
    await wait(()=>!spar.duel,40000);
   };
   const restart=async prefix=>{
    await wait(()=>!spar.duel);await sleep(1180);
    if(!await page.evaluate(()=>spar.near())){await page.evaluate(()=>spar.visit());await sleep(420)}
    await start(prefix);
   };
   await press('strike');await sleep(213);await press('strike');await sleep(301);await press('strike');await sleep(913);
   await wait(()=>!spar.fall&&!spar.strike);
   await sleep(630);await press('strike',360);await sleep(740);await strikes();
   console.log('r1',await page.evaluate(()=>qa.result));
   if(!female){
    await restart('defence-');
    await wait(()=>spar.enemy?.t>.22);
    await press('block',760);
    await wait(()=>spar.enemy?.heavy&&spar.enemy.t>.603);
    await press('dodge');
    await wait(()=>!spar.duel,60000);
    console.log('r2',await page.evaluate(()=>qa.result));
    await restart('footwork-');
    await page.keyboard.down('d');await sleep(1150);
    await page.keyboard.down('w');await sleep(1180);await page.keyboard.up('w');
    await sleep(270);await press('strike',385);await sleep(400);
    await page.keyboard.up('d');await strikes();
    console.log('r3',await page.evaluate(()=>qa.result));
   }
   await restart('leave-');await sleep(790);
   // During the partner's retreat, attack the raised guard. This partial
   // bout exercises a voluntary exit independently of the scored rounds.
   await wait(()=>spar.enemy?.t>.21);
   await press('block',685);
   await wait(()=>spar.retreatUntil>spar.l.time);
   await press('strike');await sleep(530);await press('leave');await sleep(1500);
   await page.screenshot({path:name+'returned.jpg'});
   const flags=await page.evaluate(()=>[spar.duel,!!spar.l.follow.bout,spar.l.rides.balloon.root.visible,spar.controls.hidden]);
   assert.deepEqual(flags,[false,false,true,true]);
   await page.locator('#leisure [data-do=menu]').click();
   await page.locator('#leisure [data-do=balloon]').click();
   await sleep(850);
   await page.locator('#interactBtn3d').click();await sleep(700);
   const balloon=await page.evaluate(()=>[spar.l.ride,spar.l.rides.balloon.root.visible,spar.l.follow.frameBalloon]);
   await page.screenshot({path:name+'balloon.jpg'});
   console.log('balloon',balloon);assert.deepEqual(balloon,['balloon',true,true]);
   await page.evaluate(()=>{qa.balloon=true;});
  }
  if(mode==='rounds')verify({...await page.evaluate(()=>({...qa,slot:Object.keys(localStorage).filter(k=>k.endsWith(':progress'))})),errors},size);
  console.log(await info());
 }catch(e){console.log('failed',e.message,await info());throw e}
 finally{
   if(record)await page.evaluate(()=>window.endFilm());
   const out=await page.evaluate(()=>({...qa,slot:Object.keys(localStorage).filter(k=>k.endsWith(':progress'))}));
   fs.writeFileSync(name+'log.json',JSON.stringify({...out,errors}));await page.close();
 }
}
}finally{await browser.close()}
