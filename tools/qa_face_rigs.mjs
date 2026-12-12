// Exercise the shipped skeletons and the game's own decoded voice envelope.
import {createRequire} from 'node:module';
import {strict as assert} from 'node:assert';
import fs from 'node:fs';
import {scenes} from '../game/story/index.js';
import {spokenLines,expressionFor} from '../game/js/world/face_cues.js';
const {chromium}=createRequire(import.meta.url)(process.env.PLAYWRIGHT_CORE || 'playwright-core');
const files=fs.readdirSync('game/assets/characters').filter(n=>/^rb_(suit|work)_.*\.glb$/.test(n));
const scores={};
for(const scene of scenes)for(const node of Object.values(scene.nodes))for(const l of spokenLines(node)){
  const key=expressionFor(scene,node,l);scores[key]=(scores[key]||0)+1;
}
const b=await chromium.launch({channel:'chrome',headless:true});
const errors=[];
try{
 const p=await b.newPage();
 p.on('console',m=>{if(['warning','error'].includes(m.type()))errors.push(m.text().slice(0,400))});
 p.on('pageerror',e=>errors.push(String(e)));
 await p.goto('http://127.0.0.1:8876/?mode=3d&quality=medium&preview=story-review');
 await p.waitForFunction(()=>window.__world3d?.world.presented,null,{timeout:90000});
 await p.locator('#titleButtons button').first().click();
 await p.waitForFunction(()=>__world3d.world.storyStage?.cue==='n2',null,{timeout:50000});
 const data=await p.evaluate(async files=>{
  const T=await import('three'),{MailPerformance}=await import('/js/world/mail_performance.js');
  const {loadGltfCharacter}=await import('/js/world/character.js');
  const {focusEyes}=await import('/js/world/film.js');
  const {releaseObject}=await import('/js/world/weigh_room_cast.js');
  const {audio}=await import('/js/audio/audio.js');
  const {voiceReady,voiceOf,playVoice}=await import('/js/voice.js');
  const {scenes}=await import('/story/index.js');
  const world=__world3d.world,rigs=[],f=new MailPerformance(),listener=new T.Vector3();
  const layer=world.storyStage;
  const hero=layer.actors.hero.ch;
  const jaw=hero.object.getObjectByName('Bip01_MJaw')||hero.object.getObjectByName('Bip01 MJaw');
  if(!jaw)throw Error('Missing jaw');
  await voiceReady();
  const line=Object.values(scenes[0].nodes).flatMap(n=>n.say||[]).find(([who,t])=>who==='hero'&&voiceOf(who,t)?.ms>2000);
  const clip=voiceOf(...line);
  const stop=playVoice(clip,line[0]);
  const start=performance.now(),points=[];
  while(performance.now()-start<Math.min(clip.ms+120,3200)){
    await new Promise(requestAnimationFrame);
    points.push([audio.voiceHandle?.opening()||0,...jaw.quaternion.toArray()]);
  }
  stop();
  await new Promise(r=>setTimeout(r,340));
  const rest=jaw.quaternion.clone();
  const angles=points.map(([v,...q])=>[v,rest.clone().normalize().angleTo(new T.Quaternion(...q).normalize())]);
  const loud=Math.max(...angles.map(p=>p[0])),maxJaw=Math.max(...angles.map(p=>p[1]));
  world.setSuspended('rig-test',true);
  for(const file of files){
   const ch=await loadGltfCharacter('assets/characters/'+file,{world,height:1.75,stage:true});
   const eyes=focusEyes(ch.object,listener);
   listener.z-=1;
   let blink=0,maxY=-Infinity,minY=Infinity,peak=0;
   for(let i=0;i<270;i++){
    f.restore();
    f.apply(ch,{dt:1/60,role:'player',listener,opening:i<60?.85:0,emotion:i<120?'angry':'sad'});
    const r=f.rigs.get(ch);
    if(!r)throw Error(file+' missing rig');
    const lid=r.lips[0].upper,gap=r.lips[0].gap;
    blink=Math.max(blink,lid.position.distanceTo(r.saved.find(s=>s.b===lid).p)/gap.length());
    const height=r.lips[0].brow.position.dot(r.up);
    maxY=Math.max(maxY,height);minY=Math.min(minY,height);
    peak=Math.max(peak,r.voice);
   }
   const rig=f.rigs.get(ch);
   f.restore();
   const drift=Math.max(...rig.saved.map(({b,p,q})=>b.position.distanceTo(p)+Math.hypot(b.quaternion.x-q.x,b.quaternion.y-q.y,b.quaternion.z-q.z,b.quaternion.w-q.w)));
   rigs.push({file,eyes,blink,eyebrow:maxY-minY,peak,rest:rig.voice,drift});
   releaseObject(ch.object);
  }
  return {rigs,loud,maxJaw,frames:points.length};
 },files);
 fs.mkdirSync('docs/qa/faces',{recursive:true});
 fs.writeFileSync('docs/qa/faces/rigs.json',JSON.stringify({...data,scores,errors},null,2)+'\n');
 console.log({scores,loud:data.loud,maxJaw:data.maxJaw,frames:data.frames,errors});
 assert(data.loud>.08&&data.maxJaw>.01);
 for(const r of data.rigs)assert(r.eyes&&r.blink>.7&&r.eyebrow>.001&&r.peak>.8&&r.rest<.001&&r.drift<.00001,JSON.stringify(r));
 assert.equal(errors.length,0);
}finally{await b.close()}
