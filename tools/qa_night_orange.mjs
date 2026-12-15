// 用可见 Chrome 连播 n5 → 章节标题 → n1。逐个读取实际渲染的画布，不手动推进时钟。
// QA_PORT=8876 PLAYWRIGHT_CORE=... node tools/qa_night_orange.mjs before
import fs from 'node:fs';
import {createRequire} from 'node:module';
import assert from 'node:assert/strict';
const {chromium}=createRequire(import.meta.url)(process.env.PLAYWRIGHT_CORE||'playwright-core');
const tag=process.argv[2]||'after';
assert(/^[a-z0-9_]+$/.test(tag));
const output='docs/qa/shots_fix/round2/'+tag;
fs.mkdirSync(output,{recursive:true});
const base='http://127.0.0.1:'+(process.env.QA_PORT||8876);
const flags={
  public:['lost_left_eye','facial_gunshot','brum_public','brum_published','brum_v_signed','brum_saved'],
  seat:['brum_hero_hand','brum_seat','brum_elected','brum_v_police','brum_saved'],
  pay:['brum_killed','brum_pay','brum_repaid','brum_v_killed','brum_let_drown']
};
const browser=await chromium.launch({channel:'chrome',headless:false,args:['--mute-audio','--autoplay-policy=no-user-gesture-required']});
try{
 for(const [route,names] of Object.entries(flags)){
  const page=await browser.newPage({viewport:{width:1210,height:762}});
  const errors=[];
  page.on('pageerror',e=>errors.push(String(e)));
  const url=base+'/?preview=story-review&mode=3d&quality=medium';
  await page.route(base+'/night-review',r=>r.fulfill({contentType:'text/html',body:
    '<body style="background:#181818;margin:0"><iframe allow="autoplay" style="border:0;position:absolute;top:56px;width:800px;height:600px" src="'+url+'&res=desk"></iframe>'+
    '<iframe allow="autoplay" style="border:0;position:absolute;left:815px;width:390px;height:844px;transform-origin:top left;transform:scale(.88)" src="'+url+'&res=phone"></iframe></body>'}));
  await page.goto(base+'/night-review',{waitUntil:'domcontentloaded'});
  await page.bringToFront();
  await Promise.all(page.mainFrame().childFrames().map(async f=>{
    await f.waitForFunction(()=>window.__world3d?.world.presented,null,{timeout:160000});
    const view=new URL(f.url()).searchParams.get('res');
    const result=await f.evaluate(async names=>{
      const params=new URL(location.href).searchParams;
      if(params.get('preview')!=='story-review')throw Error('preview required');
      const [e,state,ui,{audio},{voiceReady}]=await Promise.all(['/js/engine.js','/js/state.js','/js/ui.js','/js/audio/audio.js','/js/voice.js'].map(x=>import(x)));
      await voiceReady();await audio.activateSpeech();
      const w=window.__world3d.world,src=w.renderer.domElement,c=document.createElement('canvas'),ctx=c.getContext('2d',{willReadFrequently:true});
      const tick=w.tick.bind(w),frames=[],peaks={},shots={};
      let active='',node='',line=-1,ready=false,hidden=0,start=0,last='',at=0;
      e.addListener('scene',s=>{active=s.id;line=-1;node='title';});
      e.addListener('node',(n,s)=>{
        node=Object.keys(s.nodes).find(k=>s.nodes[k]===n);
        if(s.id==='s08_night'&&node!=='n1')ready=true;
      });
      e.addListener('line',(l,n)=>{line=n.say?.indexOf(l)??-1;at=performance.now();});
      w.tick=function(...args){
        const ret=tick(...args);
        if(ready||!active||active==='s07_station'&&node==='title')return ret;
        const now=performance.now();if(!start)start=now;
        if(document.hidden)hidden++;
        if(c.width!==src.width||c.height!==src.height){c.width=src.width;c.height=src.height;}
        ctx.drawImage(src,0,0);
        const rgb=ctx.getImageData(0,0,c.width,c.height).data;
        let orange=0;
        // HSV 色相 15°–45°，饱和度至少 70%，亮度至少 200/255。
        for(let i=0;i<rgb.length;i+=4){
          const r=rgb[i],g=rgb[i+1],b=rgb[i+2];
          if(r<200||b*10>r*3)continue;
          const part=(g-b)*4,range=r-b;
          if(part>=range&&part<=3*range)orange++;
        }
        const key=active.slice(0,3)+'/'+node+'/'+line,ratio=100*orange/(rgb.length/4);
        frames.push([frames.length,Math.round(now-start),key,c.width,c.height,orange,+ratio.toFixed(5)]);
        if(key!==last){last=key;shots[key.replaceAll('/','-')]=c.toDataURL('image/jpeg',.91);}
        const phase=active==='s07_station'?'hall':node==='title'?'title':'room';
        if(!peaks[phase]||ratio>peaks[phase].pct){
          peaks[phase]={pct:ratio,frame:frames.length-1,key};shots[phase]=c.toDataURL('image/jpeg',.91);
        }
        if(ratio>=5&&!shots['alert'])shots.alert=c.toDataURL('image/jpeg',.94);
        return ret;
      };
      state.newGame();state.setFlags(Object.fromEntries(names.map(k=>[k,true])));ui.hideTitle();
      const failure=[];e.startScene('s07_station','n5').catch(x=>failure.push(String(x)));
      const begin=performance.now();
      while(!ready&&!failure.length&&performance.now()-begin<115000){
        await new Promise(r=>setTimeout(r,75));
        if(!ready&&line>=0&&performance.now()-at>17000){ui.advance();at=performance.now();}
      }
      w.tick=tick;
      return {ready,failure,hidden,peaks,frames,shots};
    },names);
    const stem=output+'/'+view+'-orange-'+route;
    for(const [k,s] of Object.entries(result.shots))fs.writeFileSync(stem+'-'+k+'.jpg',Buffer.from(s.split(',')[1],'base64'));
    delete result.shots;
    fs.writeFileSync(stem+'.json',JSON.stringify({route,view,flags:names,errors,columns:['frame','ms','cue','width','height','pixels','percent'],...result}));
    console.log(route,view,result.ready,result.hidden,result.frames.length,result.peaks,errors,result.failure);
    assert(result.ready&&result.peaks.room&&result.peaks.title&&result.peaks.hall&&!errors.length&&!result.hidden);
  }));
  await page.close();
 }
}finally{await browser.close()}
