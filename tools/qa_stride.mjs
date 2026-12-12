// Fixed timestep treadmill alongside the live game. Measure world-space
// travel while a shoe is at sole height, including the first and last step.
import fs from 'node:fs';
import {createRequire} from 'node:module';
import assert from 'node:assert/strict';
const {chromium}=createRequire(import.meta.url)(process.env.PLAYWRIGHT_CORE || 'playwright-core');
const tag=process.argv[2]||'stride';
assert(/^[a-z0-9_-]+$/i.test(tag));
const dir='docs/qa/'+tag;fs.mkdirSync(dir,{recursive:true});
const b=await chromium.launch({channel:'chrome',headless:true});
try{
 for(const phone of [false,true]){
  const name=phone?'phone':'desk',errors=[];
  const p=await b.newPage({viewport:phone?{width:375,height:812}:{width:1280,height:720},hasTouch:phone,isMobile:phone,deviceScaleFactor:phone?2:1});
  p.on('console',m=>{if(['warning','error'].includes(m.type()))errors.push(m.text().slice(0,480))});
  p.on('pageerror',e=>errors.push(String(e)));
  await p.goto('http://127.0.0.1:8876/?mode=3d&quality=medium&preview=story-review');
  await p.waitForFunction(()=>window.__world3d?.world.presented,null,{timeout:90000});
  await p.getByText('自由漫游',{exact:true}).first().click();
  await p.waitForFunction(()=>__world3d.world.presented&&document.querySelector('#title').hidden&&document.querySelector('#entryStatus').hidden);
  await p.keyboard.down('w');await p.waitForTimeout(920);
  await p.screenshot({path:dir+'/'+name+'-walk.jpg',scale:'css',quality:92});
  await p.keyboard.up('w');await p.waitForTimeout(440);
  await p.screenshot({path:dir+'/'+name+'-stop.jpg',scale:'css',quality:92});
  const data=await p.evaluate(async()=>{
    const T=await import('three'),{world,player}=__world3d;
    world.setSuspended('stride',true);
    const {loadGltfCharacter}=await import('/js/world/character.js');
    const ch=await loadGltfCharacter('assets/characters/rb_suit_player.glb',{world,height:1.81,stage:true});
    const v=new T.Vector3(),feet=['l','r'].map(side=>({side,bone:ch.object.getObjectByName('foot_'+side),h:ch.standingFeet[side].height,prev:null}));
    const samples={};
    for(const key of ['walk_start','walk_stop','walk']){
      const rows=samples[key]=[];
      for(let t=0;t<ch.clipLength(key);t+=.1){
        ch.pose([[key,t]]);ch.update(0);
        rows.push(feet.flatMap(({bone,h})=>{bone.getWorldPosition(v);return [Math.round((v.y-h)*1000),Math.round(v.z*1000)]}));
      }
    }
    const floor={normal:new T.Vector3(0,1,0),probe:()=>({y:0,ny:1})};
    ch.play('idle',true);ch.phase=0;ch.heading=0;
    const trace=[],slips=[],height=[],transitions=new Set();
    for(let i=0;i<345;i++){
      const speed=i<60||i>=285?0:Math.min(1.4,(i-59)*.16,(285-i)*.12);
      ch.object.position.z-=speed/60;
      ch.locomote(speed);ch.update(1/60);
      ch.groundFeet?.(floor,1/60,true);
      if(ch.transition)transitions.add(ch.transition.name);
      for(const foot of feet){
        const {bone,h,prev}=foot;
        bone.getWorldPosition(v);
        if(!Number.isFinite(v.lengthSq()))throw Error('Non-finite foot position');
        if(foot.side==='l'&&i>=60&&i<185)trace.push([i,Math.round(v.z*1000),Math.round((v.y-h)*1000),prev&&Math.round(v.distanceTo(prev)*1000)]);
        if(i>60&&i<285){
          height.push(Math.round(1000*(v.y-h)));
          if(prev&&prev.y<h+.024&&v.y<h+.024)slips.push(Math.hypot(v.x-prev.x,v.z-prev.z)*1000);
        }
        foot.prev=v.clone();
      }
    }
    const mean=slips.reduce((a,b)=>a+b,0)/slips.length;
    return {mean,contacts:slips.length,minimum:Math.min(...height),maximum:Math.max(...height),transitions:[...transitions],trace,samples,neutral:feet[0].h};
  });
  fs.writeFileSync(dir+'/'+name+'.json',JSON.stringify({errors,...data},null,2)+'\n');
  const {samples,trace,...stats}=data;console.log(name,stats,errors);
  assert(!errors.length&&data.contacts>20);
  await p.close();
 }
}finally{await b.close()}
