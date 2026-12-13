// Visible, wall-clock hand audit. PLAYWRIGHT_CORE=... node tools/qa_hands.mjs before desk [filter] [lanes]
// "after" also captures the same wall times as the baseline. "live" uses unmodified engine routing.
import {createRequire} from 'node:module';
import fs from 'node:fs';
import assert from 'node:assert/strict';
import {scenes} from '../game/story/index.js';
import {cueLines} from '../game/js/world/street_direction.js';
import {monitor} from './qa_hands_monitor.mjs';
const {chromium}=createRequire(import.meta.url)(process.env.PLAYWRIGHT_CORE||'playwright-core');
const [tag='before',view='desk',filter='.',num='1']=process.argv.slice(2);
const phone=view==='phone',live=tag==='live'||tag==='review',lanes=live?1:Number(num);
assert(/^\w+$/.test(tag)&&['desk','phone'].includes(view)&&lanes>=1&&lanes<=10);
const root='docs/qa/hands',out=root+'/'+tag,folder=out+'/'+view;
const port=process.env.QA_PORT||8876,url='http://127.0.0.1:'+port;
const full=filter==='.',key=tag+'-'+view+(full?'':'-sample');
const rows=[],errors=[],badges=[],read=p=>JSON.parse(fs.readFileSync(p,'utf8'));
const path=root+'/'+key+'.json';
fs.mkdirSync(folder,{recursive:true});
const base=tag==='after'?read(root+'/before-'+view+'.json').rows:[];
const scores=read('game/assets/voice/en-GB/index.json');
function seconds([who,raw,m={}]){let h=2166136261;for(const c of who+'|'+raw)h=Math.imul(h^c.charCodeAt(0),16777619);
 return (scores[(h>>>0).toString(16).padStart(8,'0')]||0)/1000||m.duration||2.42;}
const groups=[];
for(const s of scenes){
 const number=s.id.slice(0,3);
 for(const [name,n] of Object.entries(s.nodes)){
  const lines=cueLines(n),items=[];
  lines.forEach((l,i)=>{
   const id=number+'-'+name+'-'+i;
   if(!l||l[2]?.cut||!RegExp(filter).test(id))return;
   const targets=base.find(b=>b.id===id)?.issues.map(b=>({file:b.file,at:b.at,role:b.role,side:b.side}))||[];
   items.push({id,i,targets,seconds:seconds(l)});
  });
  if(items.length)groups.push({scene:s.id,name,items,duration:items.reduce((a,b)=>a+b.seconds,0)});
 }
}
const jobs=Array.from({length:lanes},()=>[]);
let part=0,elapsed=0,quota=groups.reduce((a,b)=>a+b.duration,0)/lanes;
for(const g of groups){
 if(part<lanes-1&&elapsed+g.duration*.5>quota*(part+1))part++;
 jobs[part].push(g);elapsed+=g.duration;
}
const plan=groups.flatMap(g=>g.items.map(a=>a.id));
const categories=['joint','straight','grip','inside','repeat'];
function save(done=false){
 const counts=Object.fromEntries(categories.map(type=>[type,rows.reduce((n,r)=>n+r.issues.filter(f=>f.type===type).length,0)]));
 const result={tag,view,done,intervalMs:200,lanes,errors,badges,counts,expected:live?null:plan.length,
  samples:rows.reduce((n,r)=>n+r.samples,0),rows:live?rows:[...rows].sort((a,b)=>plan.indexOf(a.id)-plan.indexOf(b.id))};
 fs.writeFileSync(path,JSON.stringify(result,null,1));
 if(full&&view==='desk'&&['before','after'].includes(tag))fs.writeFileSync(root+'/report.json',JSON.stringify(result,null,1));
}
// Only the review copy in Chrome receives this export. The normal scene and
// node listeners and the private playLine function own all rendering, audio,
// pauses and advancement. Enumerate mutually exclusive lines using raw references.
const review=`
export async function playReview(groups){
 const {cueLines}=await import('./world/street_direction.js');
 for(const g of groups){
   if(scene?.id!==g.scene){
     scene=byId.get(g.scene);
     ui.reset();ui.hideTitle();ui.hideText();ui.setMood(scene.mood||'day');
     const opt={resumed:true,nodeId:g.name,mood:ui.getMood()};
     onScene(scene,opt);extra.scene.forEach(f=>f(scene,opt));
     await ui.sceneTitle(scene.title);
   }
   const node=scene.nodes[g.name];
   const flags=Object.fromEntries(Object.keys(state.allFlags()).map(k=>[k,false]));
   Object.assign(flags,node.set);
   if(g.name==='barge_save')flags.brum_saved=true;
   if(g.name==='barge_leave')flags.brum_let_drown=true;
   if(g.name==='feel_the_rail')flags.lost_left_eye=true;
   if(g.name.includes('shot'))flags.lost_left_eye=true;
   if(g.name.includes('_hand'))flags.brum_hero_hand=true;
   if(g.name==='n3'&&g.scene==='s07_station')flags.brum_deal=true;
   state.setFlags(flags);
   if(node.mood){ui.setMood(node.mood);onMood(node.mood)}
   await onNode(node,scene);extra.node.forEach(f=>f(node,scene));
   const all=cueLines(node);
   for(const row of g.items){
     const line=all[row.i],f={...flags};
     for(const k of line[2]?.if||[])f[k]=true;
     for(const k of line[2]?.ifNot||[])f[k]=false;
     state.setFlags(f);
     window.handReview.begin(row,line);
     await playLine(line,node,false);
     await window.handReview.end();
   }
 }
}`;
const browser=await chromium.launch({channel:'chrome',headless:false,args:['--mute-audio','--no-first-run','--autoplay-policy=no-user-gesture-required']});
try{
 const width=phone?375:lanes===1?1280:880,height=phone?812:lanes===1?720:495;
 const page=await browser.newPage({viewport:lanes===1?{width,height}:{width:1210,height:752}});
 page.on('pageerror',e=>{errors.push(e.stack?.slice(0,520)||String(e));console.log('Error',String(e))});
 page.on('console',m=>{if(m.type()==='error'||m.type()==='warning')errors.push(m.text().slice(0,360))});
 page.on('response',r=>{if(r.status()>=400)errors.push(r.status()+' '+new URL(r.url()).pathname)});
 if(live)await page.exposeFunction('showLiveHand',(file,data)=>{
   assert(/^[\w.-]+\.jpg$/.test(file));
   fs.writeFileSync(folder+'/'+file,Buffer.from(data,'base64'));
 });
 await page.exposeFunction('storeHands',(row,photos)=>{
  for(const [file,data] of Object.entries(photos)){
    assert(/^[\w.-]+\.jpg$/.test(file));
    fs.writeFileSync(folder+'/'+file,Buffer.from(data,'base64'));
  }
  rows.push(row);
  if(live)console.log(new Date().toISOString(),row.id,row.samples,row.playedMs,row.issues.map(i=>i.label));
  if(rows.length%10===0||rows.length===1){save();console.log(new Date().toISOString(),live?rows.length:rows.length+'/'+plan.length,row.id,row.samples,row.playedMs,errors.slice(0,1))}
 });
 // Observe model identity and grips even for local actors hidden in closure scope.
 for(const file of ['engine','world/character','world/story_closeup','world/story_table','world/mail_staging','world/hearing_audience','world/weigh_paper','world/arrival_room']){
  await page.route(url+'/js/'+file+'.js',async route=>{
   let body=fs.readFileSync((process.env.QA_GAME||'game')+'/js/'+file+'.js','utf8');
   if(file==='engine'&&!live)body+=review;
   if(file==='world/character')body=body.replace('  return ch;','  (window.handRigs??=new WeakMap()).set(ch.object,{ch,url,role}); return ch;')
    .replace('pose(list) {','pose(list) {this.handClip=list.filter(r=>(r[2]??1)>.15).at(-1)?.[0];')
    .replace('play(name, immediate = false) {','play(name, immediate = false) {this.handClip=name;');
   if(file.endsWith('story_closeup'))body=body.replace('this.dt=dt;', 'window.handDetail=this;this.dt=dt;');
   if(file.endsWith('story_table'))body=body.replace('return {root,cup,jug,drink,stream};','root.reviewTea={cup,jug};return {root,cup,jug,drink,stream};');
   if(file.endsWith('mail_staging'))body=body.replace('const handover=', 'window.handMail={letter,gp,rp,t,giverSide};const handover=');
   if(file.endsWith('hearing_audience'))body=body.replace('const neck=actor.', 'window.bakedPose?.(actor,k);const neck=actor.');
   if(file.endsWith('weigh_paper'))body=body.replace("const sign=show?-1:1;","const sign=show?-1:1;window.handBlue={page,show,half:HALF};");
   if(file.endsWith('arrival_room'))body=body.replace('for(const prop of handProps)prop.visible=false;', 'window.handCounter={tally,pen,strap,actors};for(const prop of handProps)prop.visible=false;');
   await route.fulfill({contentType:'text/javascript',body});
  });
 }
 const src=url+'/?preview=story-review&mode=3d&quality='+(phone||lanes>1?'medium':'high');
 if(lanes===1)await page.goto(src);
 else{
  // All tiles stay in the viewport. No background tabs, timer overrides,
  // manual ticks, time scaling or stepping the mixer in this test.
  const cols=phone?Math.min(lanes,5):Math.ceil(Math.sqrt(lanes)),h=752/Math.ceil(lanes/cols),w=1210/cols;
  const scale=Math.min(w/width,h/height)*.993;
  const body='<body style="margin:0;background:#181818">'+jobs.map((_,i)=>'<iframe allow="autoplay" src="'+src+'&lane='+i+'" style="border:none;position:absolute;left:'+w*(i%cols)+'px;top:'+h*Math.floor(i/cols)+'px;width:'+width+'px;height:'+height+'px;transform-origin:top left;transform:scale('+scale+')"></iframe>').join('');
  await page.route(url+'/hands-grid',r=>r.fulfill({contentType:'text/html',body}));
  await page.goto(url+'/hands-grid',{waitUntil:'domcontentloaded'});
 }
 await page.bringToFront();
 const frames=lanes===1?[page.mainFrame()]:page.mainFrame().childFrames();
 assert.equal(frames.length,lanes);
 console.log('lanes',jobs.map(list=>Math.round(list.reduce((t,g)=>t+g.duration,0))));
 await Promise.all(frames.map(async(frame,i)=>{
  await frame.waitForFunction(()=>window.__world3d?.world.presented,null,{timeout:160000});
  await frame.evaluate(monitor,{live,tag,view});
  const result=await frame.evaluate(async({groups,live})=>{
    const e=await import('/js/engine.js'),ui=await import('/js/ui.js');
    const {audio}=await import('/js/audio/audio.js'),{voiceReady}=await import('/js/voice.js');
    await voiceReady();ui.hideTitle();await audio.activateSpeech();
    if(!audio.canSpeak())throw Error('Audio did not start');
    if(live)await window.handReview.live(e,ui);else await e.playReview(groups);
    return {visible:!document.hidden,audio:audio.canSpeak(),hidden:window.handReview.hidden};
  },{groups:jobs[i],live});
  badges.push(result);
 }));
 if(!live)assert.deepEqual(rows.map(r=>r.id).sort(),[...plan].sort());
 else for(const required of ['s01-struck-0','s01-struck-4','s01-paid-0','s06-barge_save-0','s06-path-0','s07-n2-3','s07-n3-10','s09-sister-5',
   ...(tag==='live'?['s07-v_police-1']:['s05-n2-3','s09-n1-4'])])
   assert(rows.some(r=>r.id.startsWith(required)&&r.samples>1),'Live coverage missing '+required);
 assert(badges.every(b=>b.visible&&b.audio&&!b.hidden));assert.deepEqual(errors,[]);
 save(true);console.log('Completed',rows.length);
}catch(e){errors.push(String(e));save();throw e}finally{await browser.close()}
