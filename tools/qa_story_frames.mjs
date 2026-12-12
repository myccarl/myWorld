// Take matching frames of the running game, with real story hooks and separate preview saves.
import {createRequire} from 'node:module';
import fs from 'node:fs';
import {scenes} from '../game/story/index.js';
const {chromium}=createRequire(import.meta.url)(process.env.PLAYWRIGHT_CORE || 'playwright-core');
const [tag='before',...only]=process.argv.slice(2);
if(only.some(t=>!/^s0[1-9]$/.test(t))||!/^[a-z0-9_-]+$/i.test(tag))throw Error('Bad output folder');
const dir='docs/qa/'+tag;
fs.mkdirSync(dir,{recursive:true});
const browser=await chromium.launch({channel:'chrome',headless:true,args:['--enable-unsafe-swiftshader']});
const origin='http://127.0.0.1:8876/';
// [node, zero-based line, seconds after line event]. Pin a consistent route.
const casesByChapter=[
 [['n2',0,.82],['n3_help',1,.86],['n6',1,.92]],
 [['bakery',1,.90],['shop',1,.95],['fish_help',0,.86]],
 [['n1',1,.32],['n2',1,.90],['clerk',2,1.10]],
 [['n1',1,.90],['n2',3,.87],['lawson',1,1.12]],
 [['n1',1,1.4],['n2',0,1.25],['turn',5,.54]],
 [['jo_ferry',0,.92],['barge',0,1.12],['bridge',0,1.18]],
 [['n1',1,.85],['n2',2,1.30],['reckon',1,.88]],
 [['n1',0,1.2],['look',0,1.16],['stay_end',1,.70]],
 [['n1',4,1.1],['sister',3,.90],['district',0,.90]]
];
if(process.env.QA_LINES){
 const entries=JSON.parse(process.env.QA_LINES);
 for(const [id,lines] of Object.entries(entries))casesByChapter[Number(id.slice(1))-1]=lines;
}
if(process.env.QA_GRIP){
 casesByChapter[0]=[['n3_help',1,.86],['n7',0,.55],['collect',1,.42]];
 casesByChapter[1]=[['shop',0,.28],['shop',0,1.08],['shop',1,.68]];
}
async function review(phone){
 const device=phone?'phone':'desk',errors=[],warn=[],frames=[];
 const ctx=await browser.newContext({viewport:phone?{width:375,height:812}:{width:1280,height:720},isMobile:phone,hasTouch:phone,deviceScaleFactor:phone?2:1});
 const p=await ctx.newPage();
 p.on('console',m=>{if(['error','warning'].includes(m.type()))(m.type()==='error'?errors:warn).push(m.text().slice(0,800))});
 p.on('pageerror',e=>errors.push(String(e)));
 p.on('response',r=>{if(r.status()>=400)errors.push(r.status()+' '+new URL(r.url()).pathname)});
 const save=()=>fs.writeFileSync(dir+'/review-'+device+(only.length?'-'+only.join('-'):'')+'.json',JSON.stringify({errors,warn,frames},null,2)+'\n');
 try{
  for(const [j,chapter] of casesByChapter.entries()){
   const id=scenes[j].id,prefix=id.slice(0,3);
   if(only.length&&!only.includes(prefix))continue;
   if(!frames.length||j===4||j===5){
    await p.goto(origin+'?mode=3d&quality=medium&preview=story-review'+(j===4?'&excerpt=greylock':''),{waitUntil:'domcontentloaded'});
    await p.waitForFunction(()=>window.__world3d?.world.presented,null,{timeout:90000});
    if(j===4)await p.waitForFunction(()=>__world3d.world.storyStage?.cue==='entry');
    await p.mouse.click(10,10);
    await p.evaluate(async()=>{
     const state=await import('/js/state.js'),engine=await import('/js/engine.js'),ui=await import('/js/ui.js');
     window.qa={state,engine,ui};
     engine.addListener('line',(l,n,s)=>{
      qa.key=[s.id,Object.keys(s.nodes).find(k=>s.nodes[k]===n),n.say?.indexOf(l)].join('/');
      qa.at=performance.now();
     });
     ui.hideTitle();
    });
   }
   for(const [node,idx,seconds] of chapter){
    const key=[id,node,idx].join('/'),file=[prefix,node,idx,...(process.env.QA_GRIP?[seconds]:[]),device].join('-')+'.jpg';
    try{
     const sample=await p.evaluate(async({key,id,node,idx,seconds,j})=>{
       const {engine,ui,state}=qa, w=__world3d.world;
       const sleep=t=>new Promise(r=>setTimeout(r,t));
       qa.key=null;w.paused=false;
       if(j===4&&node==='n5')state.setFlags({lost_left_eye:idx===4,brum_hero_hand:idx===5,brum_killed:idx===6});
       if(j===8)state.setFlags({brum_v_killed:node==='n1'?[5,6].includes(idx):node==='district'&&idx>=4});
       if(j>=5)state.setFlags({lost_left_eye:true,brum_saved:true,brum_public:true,brum_v_signed:true});
       const start=performance.now();
       engine.startScene(id,node);
       while(qa.key!==key){
        if(performance.now()-start>16000)throw Error('Missed '+key+' last='+qa.key);
        if(qa.key && performance.now()-qa.at>120){
          const skip=document.getElementById('skipVoice');
          if(skip&&!skip.hidden)skip.click();else ui.advance();
        }
        await sleep(60);
       }
       await sleep(Math.max(0,qa.at+seconds*1000-performance.now()));
       if(qa.key!==key)throw Error('Already left '+key+' for '+qa.key);
       const room=w.storyStage;
       let seek=false;
       if(room?.seek){seek=true;room.seek(room.cue,idx,seconds);room.render(0)}
       else if(w.storyDirector?.seek)seek=w.storyDirector.seek(node,idx,seconds);
       await new Promise(requestAnimationFrame);
       const slot=location.search.includes('excerpt=')?'greylock-excerpt':'story-review';
       const progress=JSON.parse(localStorage.getItem('fengting:default:'+slot+':progress'));
       if(progress.scene!==id||progress.node!==node||localStorage.getItem('fengting:default:progress')!==null)throw Error('Save mismatch');
       const T=await import('three');
       let contactMM;
       const board=room?.scene?.getObjectByName('Repair board');
       if(board?.visible){
        const pad=room.actors.player.ik.bones.middle_01_r.getWorldPosition(new T.Vector3());
        contactMM=board.worldToLocal(pad).distanceTo(new T.Vector3(-.249,-.0365,.089))*1000;
       }
       if(node==='shop'&&idx===0){
        const chair=w.scene.getObjectByName('Mended chair');
        const joint=__world3d.cast.actors.get('elsie').ch.object.getObjectByName('middle_01_r');
        if(chair&&joint)contactMM=chair.worldToLocal(joint.getWorldPosition(new T.Vector3())).distanceTo(new T.Vector3(.046,.842,.152))*1000;
       }
       return {key,seconds,contactMM,cue:room?.cue,seek,slot,actorCount:w.storyStage?.actors?Object.keys(w.storyStage.actors).length:undefined};
     },{key,id,node,idx,seconds,j});
     await p.screenshot({path:dir+'/'+file,quality:92,scale:'css'});
     console.log(file,sample.cue||'-');frames.push({...sample,file});
    }catch(e){console.error(key,String(e).slice(0,240));errors.push(key+' '+String(e));process.exitCode=1}
    save();
   }
  }
 }finally{save();await ctx.close()}
}
try{for(const phone of [false,true])await review(phone)}finally{await browser.close()}
