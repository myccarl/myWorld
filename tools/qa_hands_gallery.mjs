// Run after qa_hands_report. Keep the existing nine-chapter comparisons,
// including the storm and hearing review. Everything works over file://.
import fs from 'node:fs';
import assert from 'node:assert/strict';
const dir='docs/qa/hands/',file='docs/qa/对照.html';
const pairs=JSON.parse(fs.readFileSync(dir+'pairs.json','utf8')),items={};
const htmlSafe=data=>JSON.stringify(data).replaceAll('<','\\u003c');
for(const [view,image,id,role,side,type,time,flag,wide] of pairs){
  const entry=items[image]??={line:id,title:[id,role,({l:'左手',r:'右手',both:'双手'})[side],type].join(' · ')};
  entry[view]=[time/1000,flag,wide];
}
let src=fs.readFileSync(file,'utf8');
if(!src.includes('<!-- hand-review -->')){
  const change=(from,to)=>{
    assert(src.includes(from),'Missing gallery anchor '+from);
    src=src.replace(from,to);
  };
  change('<header>', '<!-- hand-review -->\n<header>');
  change('function show(){',`/* hand-index */const hands={};/* end-hand-index */
const handGroup=document.createElement('optgroup');handGroup.label='手';pick.append(handGroup);
const firstHand=frames.length;
for(const [name,x] of Object.entries(hands)){
  handGroup.append(new Option(x.title,frames.length));
  frames.push(['hand-'+name.slice(0,-4),x.title,0,0,'',x.line,name]);
}
const handButton=document.createElement('button');handButton.textContent='手';
handButton.onclick=()=>{pick.selectedIndex=firstHand;go()};pick.before(handButton);
const replay=document.createElement('a');replay.textContent='实播采样';replay.href='hands/连续回看.html';
replay.style.color='#e4c888';pick.parentElement.append(replay);
function show(){`);
  change('const [id,label,seconds,chapter,note,shot]', 'const [id,label,seconds,chapter,note,shot,hand]');
  change("const format=buttons.includes(d)?d:'phone';",`const frame=hand&&hands[hand];
  const format=frame&&!frame[d]?(frame.desk?'desk':'phone'):buttons.includes(d)?d:'phone';
  const time=frame?frame[format][0]:seconds;
  if(frame)document.querySelector('#review').textContent='手　'+label+(frame[format][1]?' · 复测仍触发':'')+
    (frame[format][2]?' · 改后同一时刻无对应手部特写，显示实播全景':'');
  for(const name of buttons)document.querySelector('#'+name).disabled=!!frame&&!frame[name];`);
  change('const file=(chapter?', "const file=hand?'hands/'+(i?'after':'before')+'/'+format+'/'+hand:(chapter?");
  change("+seconds+' 秒", "+time+' 秒");
}
src=src.replace(/\/\* hand-index \*\/[\s\S]*?\/\* end-hand-index \*\//,
  ()=>'/* hand-index */const hands='+htmlSafe(items)+';/* end-hand-index */');
assert(src.includes('const hands={'));
const takes=[];
for(const tag of ['live','review'])for(const view of ['desk','phone']){
  const path=dir+tag+'-'+view+'.json';
  if(!fs.existsSync(path))continue;
  const r=JSON.parse(fs.readFileSync(path,'utf8'));
  if(!r.done)continue;
  for(const row of r.rows){
    const cuts=row.cuts.map(([t,f])=>[t,tag+'/'+view+'/'+f]);
    assert(cuts.every(([,f])=>fs.existsSync(dir+f)));
    takes.push({name:row.id+(view==='phone'?' · 竖屏':' · 横屏')+(tag==='review'?' · 调整后复看':''),cuts,len:row.playedMs});
  }
}
assert(takes.length);
fs.writeFileSync(dir+'连续回看.html',`<!doctype html><html lang="zh-CN"><meta charset="utf-8">
<meta name="viewport" content="width=device-width, initial-scale=1">
<title>灰闸旧账 · 手部实播采样</title>
<style>
*{box-sizing:border-box}body{background:#151919;color:#faf3e6;font:16px/1.6 system-ui;margin:0 auto;padding:20px;max-width:980px}
h1{font-size:clamp(20px,4vw,27px);margin:14px 0}
a,output{color:#e8c589}nav{display:flex;flex-wrap:wrap;gap:8px;align-items:center}
select,button{font:inherit;background:#25312f;border:1px solid #53675c;border-radius:4px;padding:7px 12px;color:inherit;max-width:100%}button{cursor:pointer}
img{width:100%;height:min(53vw,60vh);object-fit:contain;background:#080b0c;display:block;margin:14px 0 6px}
input{width:100%;accent-color:#e4c888}p{color:#b6c1bb;font-size:14px}
</style>
<a href="../对照.html">返回镜头对照</a>
<h1>手部动作 · 连续回看</h1>
<nav><select aria-label="选择台词"></select><button id="prev">上一句</button>
<button id="play">播放</button><button id="next">下一句</button></nav>
<img alt="游戏实播画面"><input type="range" min="0" value="0" aria-label="当前采样点">
<nav><output></output><label><input style="width:auto" id="chain" type="checkbox" checked> 自动接下一句</label></nav>
<p>从可见窗口按约 200 毫秒的间隔采样，按实测时间差回看。保留了原配音时长，回看页无声。采样频率不代表游戏帧率。可用左右方向键逐张查看。</p>
<script>
const takes=${htmlSafe(takes)},q=s=>document.querySelector(s),sel=q('select'),slider=q('[type=range]'),image=q('img');
let timer,playing=false;
takes.forEach((v,i)=>sel.add(new Option(v.name,i)));
function draw(){
  clearTimeout(timer);
  const a=takes[sel.selectedIndex],i=+slider.value,[t,src]=a.cuts[i];
  image.src=src;image.style.height=src.includes('/phone/')?'64vh':'';
  q('output').textContent=(t/1000).toFixed(2)+' / '+(a.len/1000).toFixed(2)+' 秒　'+(i+1)+' / '+a.cuts.length;
  q('#play').textContent=playing?'暂停':'播放';
  if(playing)timer=setTimeout(()=>{
    if(i+1<a.cuts.length){slider.value=i+1;draw()}
    else if(q('#chain').checked&&sel.selectedIndex+1<takes.length)load(1);
    else {playing=false;draw()}
  },Math.max(20,(a.cuts[i+1]?.[0]??a.len)-t));
}
function load(step=0){
  sel.selectedIndex=(sel.selectedIndex+step+takes.length)%takes.length;
  const a=takes[sel.selectedIndex];slider.max=a.cuts.length-1;slider.value=0;
  location.hash=sel.selectedIndex;draw();
}
sel.selectedIndex=Math.min(takes.length-1,Math.max(0,Number(location.hash.slice(1))||0));
sel.onchange=()=>load();slider.oninput=()=>{playing=false;draw()};
q('#next').onclick=()=>load(1);q('#prev').onclick=()=>load(-1);
q('#play').onclick=()=>{playing=!playing;if(playing&&slider.value===slider.max)slider.value=0;draw()};
onkeydown=e=>{if(e.target===sel||e.target===slider)return;if(e.key==='ArrowLeft'||e.key==='ArrowRight'){
  playing=false;slider.value=Number(slider.value)+(e.key==='ArrowRight'?1:-1);draw();
}};
load();
</script></html>`);
fs.writeFileSync(file,src);
console.log(pairs.length,'pairs',Object.keys(items).length,'grouped options',takes.length,'takes');
