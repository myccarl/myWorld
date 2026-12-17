// Run from the repository root with tools/serve.py on 8765. No main save.
import fs from 'node:fs';
import {createRequire} from 'node:module';
import assert from 'node:assert/strict';
const {chromium}=createRequire(import.meta.url)(process.env.PLAYWRIGHT_CORE||'playwright-core');
const [tag='review',select='.',workers='2']=process.argv.slice(2);
assert(/^[a-zA-Z0-9_-]+$/.test(tag));
const base='http://127.0.0.1:8765';
const jobs=[];
for(const sex of ['m','f'])for(const r of ['public','pay','seat'])for(const view of ['portrait','landscape']){
  const id=[sex,r,view].join('-');
  if(new RegExp(select).test(id))jobs.push({sex,r,view,id});
}
const browser=await chromium.launch({channel:'chrome',headless:!process.env.SHOW,args:['--mute-audio','--no-first-run','--autoplay-policy=no-user-gesture-required','--disable-background-timer-throttling','--disable-renderer-backgrounding','--disable-backgrounding-occluded-windows']});
async function run({sex,r,view,id}){
 const dir='docs/qa/lines_fix/'+tag+'/'+id,errors=[];
 fs.mkdirSync(dir,{recursive:true});
 const portrait=view==='portrait';
 const viewport=portrait?{width:390,height:844}:{width:844,height:390};
 const page=await browser.newPage({viewport,isMobile:true,hasTouch:true,deviceScaleFactor:1});
 try{
  await page.route(base+'/configs/default.json',async req=>{
    const config=await (await req.fetch()).json();
    await req.fulfill({json:{...config,player:sex,callName:'旅人',letter:{type:'text',content:''}}});
  });
  page.on('pageerror',e=>errors.push(String(e)));
  page.on('console',m=>{
    if(m.type()==='error'||/使用原场景|hand take .*Error/.test(m.text()))errors.push(m.text().slice(0,320));
  });
  page.on('response',x=>{if(x.status()>=400)errors.push(x.status()+' '+new URL(x.url()).pathname)});
  await page.exposeFunction('saveShot',(name,jpg,info)=>{
    fs.writeFileSync(dir+'/'+name+'.jpg',Buffer.from(jpg,'base64'));
    fs.appendFileSync(dir+'/samples.ndjson',JSON.stringify(info)+'\n');
    if(info.i%50===0)console.log(id,info.i,info.key);
  });
  fs.writeFileSync(dir+'/samples.ndjson','');
  await page.goto(base+'/?preview=story-review&mode=3d&quality=medium',{waitUntil:'domcontentloaded'});
  assert.equal(new URL(page.url()).searchParams.get('preview'),'story-review');
  await page.waitForFunction(()=>window.__world3d?.world.presented,null,{timeout:150000});
  await page.evaluate(async({route,width,height})=>{
    if(new URL(location.href).searchParams.get('preview')!=='story-review')throw Error('preview required');
    const [e,state,ui,T,voice,{audio}]=await Promise.all(['/js/engine.js','/js/state.js','/js/ui.js','three','/js/voice.js','/js/audio/audio.js'].map(x=>import(x)));
    await voice.voiceReady();await audio.activateSpeech();
    const w=__world3d.world,renderer=w.renderer,canvas=document.createElement('canvas');
    canvas.width=width;canvas.height=height;
    const ctx=canvas.getContext('2d',{willReadFrequently:true});
    const qa=window.qa={route,path:[],log:[],errors:[],done:false,bad:[],checks:0,waiting:[],last:performance.now()};
    const scenes=new Map(),render=renderer.render.bind(renderer);
    renderer.render=(s,c)=>{const val=render(s,c);if(s?.isScene&&c?.isPerspectiveCamera)scenes.set(s,c);return val};
    // Render a second, small depth-tested ID pass offscreen. Each flat
    // low-poly mesh gets a unique colour. A wall behind the camera or a
    // box hidden behind a sleeve should not count as a visible prop.
    const mw=Math.round(width/4),mh=Math.round(height/4);
    const ids=new T.WebGLRenderTarget(mw,mh),pixels=new Uint8Array(mw*mh*4);
    const palette=[],black=new T.Color(0);
    function mask(id){
      if(!palette[id]){
        const m=new T.MeshBasicMaterial({fog:false,side:T.DoubleSide,toneMapped:false});
        m.color.setRGB((id&255)/255,((id>>8)&255)/255,0);
        palette[id]=m;
      }
      return palette[id];
    }
    function visible(scene,cam,props){
      const swap=[],names=[null],counts=[],target=renderer.getRenderTarget(),shadows=renderer.shadowMap.autoUpdate;
      const bg=scene.background,clear=renderer.autoClear;
      try{
        scene.traverseVisible(o=>{
          if(!o.material||!o.geometry)return;
          const g=o.geometry,m=o.material;
          const triangles=(g.index||g.attributes.position)?.count/3;
          const entry=[o,m,o.visible,o.instanceColor];
          swap.push(entry);
          if(!o.isMesh||m.opacity<.25||m.transparent&&!m.depthWrite){o.visible=false;return}
          let id=0;
          if(!o.isSkinnedMesh&&!m.map&&triangles<=400&&!Array.isArray(m)){
            id=names.length;
            names.push([[o.name,o.parent?.name,o.parent?.parent?.name,m.name].filter(Boolean).join('/')||g.type,triangles,0,m.color?.getHexString()]);
          }
          if(o.isInstancedMesh)o.instanceColor=null;
          o.material=mask(id);
        });
        if(names.length<=1)return;
        renderer.shadowMap.autoUpdate=false;scene.background=black;renderer.autoClear=true;
        renderer.setRenderTarget(ids);render(scene,cam);
        renderer.readRenderTargetPixels(ids,0,0,mw,mh,pixels);
        for(let i=0;i<pixels.length;i+=4){
          const id=pixels[i]+pixels[i+1]*256;
          if(id)counts[id]=(counts[id]||0)+1;
        }
        for(let id=1;id<names.length;id++){
          if((counts[id]||0)<.012*mw*mh)continue;
          names[id][2]=Math.round(1000*counts[id]/(mw*mh));props.push(names[id]);
        }
      }finally{
        renderer.setRenderTarget(target);scene.background=bg;renderer.autoClear=clear;
        renderer.shadowMap.autoUpdate=shadows;
        for(const [o,m,vis,colour] of swap){o.material=m;o.visible=vis;if(o.isInstancedMesh)o.instanceColor=colour}
      }
    }
    function scan(row){
      const bones=new Set(),props=[];
      for(const [scene,cam] of scenes){
        scene.traverse(o=>{if(o.isBone)bones.add(o);if(o.skeleton)for(const b of o.skeleton.bones)bones.add(b)});
        if(!row.cut)visible(scene,cam,props);
      }
      for(const bone of bones){
        if(!bone||!bone.matrixWorld.elements.every(Number.isFinite)||!bone.matrix.elements.every(Number.isFinite)||
           !bone.position.toArray().every(Number.isFinite)||!bone.quaternion.toArray().every(Number.isFinite)||!bone.scale.toArray().every(Number.isFinite))
          qa.bad.push([row.key,bone?.name]);
      }
      qa.checks+=bones.size;row.bones=bones.size;row.props=props.sort((a,b)=>b[2]-a[2]);
    }
    function sample(row){
      if(!row.cut)ctx.drawImage(renderer.domElement,0,0,width,height);
      const pix=ctx.getImageData(0,0,width,height).data;
      let lit=0,lo=255,hi=0;
      for(let j=0;j<pix.length;j+=68){
        const l=(pix[j]+pix[j+1]+pix[j+2])/3;
        lit+=l;lo=Math.min(lo,l);hi=Math.max(hi,l);
      }
      row.mean=Math.round(lit*68/pix.length);row.range=Math.round(hi-lo);
      scan(row);
      const data=canvas.toDataURL('image/jpeg',.91).split(',')[1];
      qa.waiting.push(window.saveShot(row.file,data,row));
    }
    const flag=state.getFlag;
  const targets={public:['struck','clerk_deal','lawson_feint','barge_save','v_sign'],
    pay:['struck','clerk_press','lawson_yes','barge_leave','v_kill'],
    seat:['paid','clerk_deal','lawson_no','barge_save','v_police']};
  ui.setChooser((choices,hotspots,{scene,nodeId,hub})=>{
    if(hub)w.storyDirector.leave();
    const r=qa.route,seat=r==='seat',id=scene.id.slice(0,3)+'/'+nodeId;
    const [collect,clerk,lawson,barge,reckon]=targets[r];
    const shop=!flag('got_parts')?'buy1':seat&&!flag('brum_copy')?'copy_book':'@back';
    const target={'s01/collect':collect,'s02/hub':!flag('got_parts')?'shop':seat&&!flag('side_net')?'fish1':'leave',
      's02/shop':shop,'s02/shop_menu':shop,
      's03/hub':!flag('clue_tide')?'tide':!flag('clue_wiring')?'wiring':'reason','s03/clerk':clerk,
      's04/fix1':'fix2','s04/lawson':lawson,'s05/n3':r==='public'?'learn_rail':'learn_names','s05/n4':'prepare_'+r,
      's06/n1':seat?'jo_ferry':'w1','s06/bridge':r==='public'?'feel_the_rail':'h1','s06/barge':barge,
      's07/n3':r==='pay'?'dock_witness':'mirror_receipt','s07/reckon':reckon}[id]??choices[0]?.goto;
    for(const [kind,list] of [['choice',choices],['hotspot',hotspots]]){
      const index=list.findIndex(v=>v.goto===target); if(index>=0)return Promise.resolve({kind,index}); }
    qa.errors.push('Unavailable choice '+id+' -> '+target);
    return Promise.resolve({kind:'choice',index:0});
  });
  for(const name of ['notebook','storm','bside'])e.setSystemOverride(name,n=>n.done);
  e.setSystemOverride('quickdraw',n=>n[{public:'done_shield',pay:'done_shoot',seat:'done'}[route]]);
  e.setSystemOverride('silence',async(n,c)=>{
    await c.playLine(n.intro);
    for(const a of n.actions)if(a.id==='sit')for(const l of a.say||[])await c.playLine(l);
    await c.playLine(n.pauseLine);
    for(const l of n.speech){c.onSpeech?.(l);await c.playLine(l)}
    for(const l of n.after)await c.playLine(l);
    return n.done_stay;
  });
  const slow={'1-struck-2':2.75,'1-struck-0':2.95,'1-collect-0':1.72,'2-shop-0':.65,'2-buy4-1':1.135,'2-leave-0':1.38,
    '4-fix4-2':1.4,'5-shot-2':1.05,'5-draw-0':1.26,'5-n7-0':1.45,'5-shot-5':1.83,'7-n4-0':1.46,
    '7-n2-0':1.8,'8-stay_end-2':1.22,'7-n4-4':2.64,'7-pay_record-4':1.74,'6-path-0':1.75,'6-path-1':1.75,'5-shot-1':1.89,'5-shot-3':1.48,'5-n1-1':1.63,'2-fish1-2':1.17,'4-fix4-3':1.16};
  let active=null,skip=false;
  e.addListener('node',(n,s)=>{qa.path.push(s.id+'/'+Object.keys(s.nodes).find(k=>s.nodes[k]===n))});
  e.addListener('line',(l,n)=>{
    const node=qa.path.at(-1),i=qa.log.length,index=n.say?.indexOf(l)??(n.prompt===l?0:-1);
    const key=node[2]+'-'+node.split('/')[1]+'-'+index;
    const row={node,i,index,key,file:String(i).padStart(3,'0')+'-'+key,who:l[0],text:l[1],cut:!!l[2]?.cut};
    qa.log.push(row);
    if(row.cut){
      // These text-only transitions produce no render of their own.
      // Keep the frame on screen and check all bones at the event itself.
      row.held=true;row.seconds=0;sample(row);return;
    }
    active=row;skip=false;qa.last=performance.now();
  });
  const tick=()=>{scenes.clear();w.tick()};
  const next=()=>{const btn=document.getElementById('skipVoice');if(!btn.hidden)btn.click();else ui.advance()};
  renderer.setAnimationLoop(null);
  w.clock.getDelta=()=>.05;
  qa.timer=setInterval(()=>{
    try{
      if(qa.done)return;
      if(document.querySelector('.letter .lt-btn')){document.querySelector('.lt-btn').click();return}
      if(document.querySelector('.credits'))return;
      if(!active){tick();return}
      if(skip){next();return}
      const row=active;
      const count=Math.round((slow[row.key]||.85)*20);
      for(let j=0;j<count;j++)tick();
      row.seconds=count/20;
      sample(row);skip=true;
      next();
    }catch(error){qa.errors.push(String(error.stack));clearInterval(qa.timer)}
  },32);
  if(new URL(location.href).searchParams.get('preview')!=='story-review')throw Error('wrong save');
  state.newGame();ui.hideTitle();
  e.startScene(e.firstSceneId()).then(()=>{qa.done=true;clearInterval(qa.timer)}).catch(e=>qa.errors.push(e.stack));
  },{route:r,...viewport});
  const watch=await page.waitForFunction(()=>window.qa.errors.length||document.querySelector('.cr-tap.show')||performance.now()-qa.last>65000,null,{timeout:850000});
  await watch.dispose();
  if(await page.locator('.cr-tap.show').count()){
    await page.waitForTimeout(1000);
    const outside=await page.evaluate(()=>[...document.querySelectorAll('.credits p,.credits .cr-tap')].some(p=>{const b=p.getBoundingClientRect();return b.top<0||b.bottom>innerHeight+1||b.left<0||b.right>innerWidth+1}));
    if(outside)errors.push('credits clipped');
    await page.screenshot({path:dir+'/credits.jpg',quality:92});
    await page.locator('.cr-tap').click();
    await page.waitForFunction(()=>qa.done&&!document.getElementById('title').hidden,null,{timeout:15000});
    await page.evaluate(()=>{for(let i=0;i<15;i++)__world3d.world.tick()});
    await page.waitForTimeout(550);await page.screenshot({path:dir+'/title.jpg',quality:90});
  }
  const data=await page.evaluate(async()=>{
    await Promise.all(qa.waiting);
    return {path:qa.path,errors:qa.errors,done:qa.done,lines:qa.log.length,skipped:qa.log.filter(x=>x.bones==null).map(x=>[x.key,x.cut]),bad:qa.bad,checks:qa.checks,keys:Object.keys(localStorage).filter(k=>k.endsWith(':progress'))};
  });
  data.errors.push(...errors);
  fs.writeFileSync(dir+'/report.json',JSON.stringify(data,null,2));
  console.log(id,data.done,data.lines,data.checks,data.bad.length,data.skipped.length,data.errors.slice(0,3),data.path.at(-1));
  assert(data.done&&data.path.includes('s09_daybreak/end_'+r)&&!data.bad.length&&!data.errors.length&&data.skipped.length===0);
  assert(data.keys.every(k=>k==='fengting:default:story-review:progress'));
 }finally{await page.close()}
}
let fail=0;
try{await Promise.all(Array.from({length:Number(workers)},async()=>{while(jobs.length){
 const j=jobs.shift();try{await run(j)}catch(e){console.error(j.id,e.stack);fail++}
}}))}finally{await browser.close()}
if(fail)process.exitCode=1;
