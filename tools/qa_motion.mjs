// Visible, wall-clock motion audit of every story line through the normal
// playback path. PLAYWRIGHT_CORE=... node tools/qa_motion.mjs <tag> [filter] [lanes]
// Output: docs/qa/motion/<tag>.json and one frame per flagged issue.
import {createRequire} from 'node:module';
import fs from 'node:fs';
import assert from 'node:assert/strict';
import {scenes} from '../game/story/index.js';
import {cueLines} from '../game/js/world/street_direction.js';
import {motionMonitor} from './qa_motion_monitor.mjs';
const {chromium}=createRequire(import.meta.url)(process.env.PLAYWRIGHT_CORE||'playwright-core');
const [tag='run1',filter='.',num='1']=process.argv.slice(2);
const lanes=Number(num);
assert(/^\w+$/.test(tag)&&lanes>=1&&lanes<=10);
const root='docs/qa/motion',folder=root+'/'+tag;
const port=process.env.QA_PORT||8765,url='http://localhost:'+port;
fs.mkdirSync(folder,{recursive:true});
const rows=[],errors=[],scores=JSON.parse(fs.readFileSync('game/assets/voice/en-GB/index.json','utf8'));
function seconds([who,raw,m={}]){let h=2166136261;for(const c of who+'|'+raw)h=Math.imul(h^c.charCodeAt(0),16777619);
 return (scores[(h>>>0).toString(16).padStart(8,'0')]||0)/1000||m.duration||2.42;}
const groups=[];
for(const s of scenes){
 const number=s.id.slice(0,3);
 for(const [name,n] of Object.entries(s.nodes)){
  const items=[];
  cueLines(n).forEach((l,i)=>{
   const id=number+'-'+name+'-'+i;
   if(!l||l[2]?.cut||!RegExp(filter).test(id))return;
   items.push({id,i,seconds:seconds(l)});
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
function save(done=false){
 const counts={};
 for(const r of rows)for(const i of r.issues)counts[i.type]=(counts[i.type]||0)+1;
 fs.writeFileSync(root+'/'+tag+'.json',JSON.stringify({tag,done,lanes,errors,counts,expected:plan.length,
  rows:[...rows].sort((a,b)=>plan.indexOf(a.id)-plan.indexOf(b.id))},null,1));
}
// Same review entry as qa_hands: the normal node listeners and the private
// playLine own rendering, audio, pauses and advancement.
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
     window.motionReview.begin(row,line);
     await playLine(line,node,false);
     await window.motionReview.end();
   }
 }
}`;
const browser=await chromium.launch({channel:'chrome',headless:false,args:['--mute-audio','--no-first-run','--autoplay-policy=no-user-gesture-required']});
try{
 const width=lanes===1?1280:880,height=lanes===1?720:495;
 const page=await browser.newPage({viewport:lanes===1?{width,height}:{width:1210,height:752}});
 page.on('pageerror',e=>{errors.push(e.stack?.slice(0,520)||String(e));console.log('Error',String(e))});
 page.on('console',m=>{if(m.type()==='error')errors.push(m.text().slice(0,360))});
 page.on('response',r=>{if(r.status()>=400)errors.push(r.status()+' '+new URL(r.url()).pathname)});
 await page.exposeFunction('storeMotion',(row,photos)=>{
  for(const [file,data] of Object.entries(photos)){
    assert(/^[\w.-]+\.jpg$/.test(file));
    fs.writeFileSync(folder+'/'+file,Buffer.from(data,'base64'));
  }
  rows.push(row);
  if(rows.length%10===0||rows.length===1){save();console.log(new Date().toISOString(),rows.length+'/'+plan.length,row.id,row.issues.length)}
 });
 for(const file of ['engine','world/character']){
  await page.route(url+'/js/'+file+'.js',async route=>{
   let body=fs.readFileSync('game/js/'+file+'.js','utf8');
   if(file==='engine')body+=review;
   if(file==='world/character')body=body.replace('  return ch;','  (window.handRigs??=new WeakMap()).set(ch.object,{ch,url,role}); return ch;');
   await route.fulfill({contentType:'text/javascript',body});
  });
 }
 const src=url+'/?preview=story-review&mode=3d&quality='+(lanes>1?'medium':'high')+(process.env.NOSMOOTH?'&nosmooth':'');
 if(lanes===1)await page.goto(src);
 else{
  const cols=Math.ceil(Math.sqrt(lanes)),h=752/Math.ceil(lanes/cols),w=1210/cols;
  const scale=Math.min(w/width,h/height)*.993;
  const body='<body style="margin:0;background:#181818">'+jobs.map((_,i)=>'<iframe allow="autoplay" src="'+src+'&lane='+i+'" style="border:none;position:absolute;left:'+w*(i%cols)+'px;top:'+h*Math.floor(i/cols)+'px;width:'+width+'px;height:'+height+'px;transform-origin:top left;transform:scale('+scale+')"></iframe>').join('');
  await page.route(url+'/motion-grid',r=>r.fulfill({contentType:'text/html',body}));
  await page.goto(url+'/motion-grid',{waitUntil:'domcontentloaded'});
 }
 await page.bringToFront();
 const frames=lanes===1?[page.mainFrame()]:page.mainFrame().childFrames();
 assert.equal(frames.length,lanes);
 console.log('lanes',jobs.map(list=>Math.round(list.reduce((t,g)=>t+g.duration,0))));
 await Promise.all(frames.map(async(frame,i)=>{
  await frame.waitForFunction(()=>window.__world3d?.world.presented,null,{timeout:160000});
  await frame.evaluate(motionMonitor,{tag});
  await frame.evaluate(async({groups})=>{
    const e=await import('/js/engine.js'),ui=await import('/js/ui.js');
    const {audio}=await import('/js/audio/audio.js'),{voiceReady}=await import('/js/voice.js');
    await voiceReady();ui.hideTitle();await audio.activateSpeech();
    await e.playReview(groups);
  },{groups:jobs[i]});
 }));
 save(true);console.log('Completed',rows.length,'of',plan.length);
}catch(e){errors.push(String(e));save();throw e}finally{await browser.close()}
