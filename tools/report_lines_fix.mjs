// Run from the repository root after recording before/ and after/.
// No local server, network, or save needed to view the generated index.
import fs from 'node:fs';
import assert from 'node:assert/strict';
import path from 'node:path';
import {createRequire} from 'node:module';
const sharp=createRequire(import.meta.url)('./node_tools/node_modules/sharp');
const dir='docs/qa/lines_fix';
const read=file=>fs.readFileSync(path.join(dir,file),'utf8').trim();
const save=(file,data)=>fs.writeFileSync(path.join(dir,file),data);
const exists=file=>fs.existsSync(path.join(dir,file));
const jobs=new Map(),reports=[],counts={},csv=[],sets=['before','after'];
const events=new Set(),distinct=new Set();
for(const sex of ['m','f'])for(const route of ['public','pay','seat'])for(const view of ['portrait','landscape']){
  const name=[sex,route,view].join('-');
  const get=(tag,file)=>read(tag+'/'+name+'/'+file);
  const [base,post]=sets.map(tag=>get(tag,'samples.ndjson').split('\n').map(l=>JSON.parse(l)));
  const [before,after]=sets.map(tag=>JSON.parse(get(tag,'report.json')));
  for(const [index,run] of [before,after].entries()){
    assert(run.done&&!run.errors.length&&!run.bad.length&&!run.skipped.length,name);
    assert(run.path.includes('s09_daybreak/end_'+route)&&run.path.at(-1)==='s09_daybreak/fin');
    assert(run.keys.every(k=>k==='fengting:default:story-review:progress'));
    assert.equal(run.lines,index?post.length:base.length);
    for(const k of ['credits','title'])assert(exists(sets[index]+'/'+name+'/'+k+'.jpg'));
  }
  assert.deepEqual(before.path,after.path);
  assert.equal(base.length,post.length);
  const report={name,lines:post.length,cut:0,bones:after.checks,done:after.done,errors:after.errors,bad:after.bad,
    minRange:255,minMean:255,props:[0,0],withProps:[0,0]};
  for(const [i,row] of post.entries()){
    const src=base[i];
    assert(src.file===row.file&&src.text===row.text&&row.i===i,name+' / '+row.key);
    if(row.held)report.cut++;
    events.add([row.key,row.who,row.text].join('/'));
    if(!row.held)distinct.add([row.key,row.who,row.text].join('/'));
    for(const [j,x] of [src,row].entries()){
      assert(x.bones>0&&exists(sets[j]+'/'+name+'/'+x.file+'.jpg'),name+' / '+x.file);
      if(!x.held){
        report.props[j]+=x.props.length;
        if(x.props.length)report.withProps[j]++;
        for(const [o,t,a,c] of x.props)csv.push([sets[j],name,x.key,x.file+'.jpg',o,t,a,c]);
      }
    }
    const ch=row.key[0];
    const byChap=counts[ch]??={events:0,held:0,bones:0};
    byChap.events++;byChap.held+=+!!row.held;byChap.bones+=row.bones;
    if(!row.held){
      report.minRange=Math.min(report.minRange,row.range);
      report.minMean=Math.min(report.minMean,row.mean);
    }
  }
  jobs.set(name,post);
  reports.push(report);
}
const total=k=>reports.reduce((a,b)=>a+b[k],0);
const audit={runs:reports.length,lines:total('lines'),cuts:total('cut'),checkedBones:total('bones'),
 distinctEvents:events.size,distinctShots:distinct.size,
 props:sets.map((_,j)=>reports.reduce((n,r)=>n+r.props[j],0)),
 withProps:sets.map((_,j)=>reports.reduce((n,r)=>n+r.withProps[j],0)),counts,reports};
console.log(JSON.stringify({...audit,reports:undefined},null,1));
save('summary.json',JSON.stringify(audit,null,2)+'\n');
const csvCell=v=>'"'+String(v??'').replaceAll('"','""')+'"';
save('props.csv','\ufeff阶段,运行,节点,截图,网格及材质,三角面,可见面积千分比,色值\n'+csv.map(r=>r.map(csvCell).join(',')).join('\n')+'\n');

// Each board keeps both views of the original and the revised shot at
// their native resolutions. Supplemental frames are from unaccelerated takes.
fs.mkdirSync(dir+'/compare',{recursive:true});
const boards=[
 ['01','捡帽','1-struck-2','public','m','liveFinal','_6'],
 ['01b','抬头看向玩家','1-struck-2','public','m','liveFinal',''],
 ['02','斯拉特和丹','1-collect-1'],['03','蓝线背带','1-n8-0'],
 ['04','双人中景','1-n5-0'],['04b','阿尔夫反应','1-n3_curious-0'],
 ['05','公告','2-n1-0'],['06','椅背棉绳与柜子','2-shop-0'],['06b','伸手和收簿','2-shop-0','public','m','liveFinal','_5'],
 ['07','买报人','2-leave-0'],['08','浮子和手','2-fish1-2','seat'],
 ['09','松开手','3-clerk--1'],['10','拇指和蓝联','4-fix4-3'],['11','怀表袖口','4-n1-0'],
 ['12','斜拍书记员','4-n3-2'],['13','岔口扛箱','5-n7-0'],['13b','坡上接箱','6-take-1','pay','m','liveFinal',''],
 ['14','秤杆与指针','5-shot-1','pay'],['14b','倒向秤台','5-shot-1','pay','m','liveFinal','_3'],
 ['15','把枪给我','5-shot-3','pay'],['15b','伸出的空手','5-shot-4','pay'],['16','堤墙和泄水渠','6-path-0'],
 ['17','听证室横摇','7-n4-4'],['18','牛皮纸薪袋','7-n1-0'],['19','签收条','7-pay_record-4','pay'],
 ['20','伸进空袋','8-n2-1','pay'],['20f','伸进空袋 · 女','8-n2-1','pay','f'],
 ['21','回到沙发','8-stay_end-3'],['21b','亮着的灯','8-stay_end-3','public','m','live',''],
 ['22','左眼敷料','9-sister-2'],['22f','左眼敷料 · 女','9-sister-2','public','f'],
 ['23','负重 · 男','5-n1-1'],['23f','负重 · 女','5-n1-1','public','f'],
 ['23b','摸枪 · 男','5-draw-0','pay'],['23c','摸枪 · 女','5-draw-0','pay','f'],
 ['24','旧铜警钟','5-n5-1'],['25','手提包','2-buy3-1'],['26','红灯','7-n2-0','public','m','live','_3'],
 ['27','白灯与窗外街楼','7-n2-0'],['28','秤房木闸','1-n10-1'],['29','收货簿','2-buy4-1'],
 ['30','匹克的帽子','3-clerk-0'],['31','窗沿','3-clerk_press-3','pay'],['32','门板','4-elsie_seen-0','pay'],
 ['33','岸边台阶','5-learn_rail-0'],['34','出勤簿','5-turn-4'],['35','新招牌','9-district-0'],
 ['36','台虎钳','3-clerk-4'],['37','路上换肩','6-barge_leave-2','pay','m','liveFinal',''],
 ['38','换肩后','6-path-1','pay'],['39','受伤一侧','6-n1-2','seat','m','liveFinal',''],
 ['40','橡木台面和收音机','3-n2-3'],['41','抽屉关好','2-shop-3'],
 ['42','玩家席位反打','7-seat_record-3','seat','f'],['43','维克托起身','7-reckon-0'],
 ['44','回到椅背','2-buy4-1','public','m','retake','_1'],['45','岸墙','9-district-3','seat'],
 ['46','肩膀顶门与吊带','8-n1-2','seat'],['47','埃尔西接枪','5-shot-5','pay']
];
const list=[];
for(const [id,title,key,route='public',sex='m',replay,suffix=''] of boards){
  const files=[];
  for(const view of ['portrait','landscape']){
    const name=sex+'-'+route+'-'+view,row=jobs.get(name).find(x=>x.key===key);
    const phone=view==='portrait',pre=phone?'phone':'desk';
    const original=row?'before/'+name+'/'+row.file+'.jpg':'beforeDetail/'+pre+'-'+key+'.jpg';
    const after=replay?replay+'/'+pre+'-'+key+suffix+'.jpg':'after/'+name+'/'+row.file+'.jpg';
    for(const file of [original,after])assert(exists(file),id+' / '+file);
    files.push(original,after);
  }
  const pos=[[0,0],[400,0],[800,0],[800,454]];
  const layers=files.map((file,i)=>({input:path.join(dir,file),left:pos[i][0],top:pos[i][1]}));
  await sharp({create:{width:1644,height:844,channels:3,background:'#191e24'}}).composite(layers)
    .jpeg({quality:93,chromaSubsampling:'4:4:4'}).toFile(dir+'/compare/'+id+'.jpg');
  list.push({id,title,key,files});
}
save('compare/index.json',JSON.stringify(list,null,2));
save('index.html',`<!doctype html><html lang="zh-CN"><meta charset="utf-8">
<meta name="viewport" content="width=device-width, initial-scale=1">
<title>灰闸 · 镜头复核</title><style>
body{margin:auto;max-width:1180px;background:#15191e;color:#f8f2e7;padding:24px;font:16px/1.6 system-ui}a{color:#dcb779;text-decoration:none}
section{padding:10px 0 25px;border-bottom:1px solid #49515d}img{max-width:100%;height:auto}button,select,input{font:inherit;padding:5px 12px;background:#27333b;color:#fff4d9;border:1px solid #52636f;border-radius:4px}button:hover{background:#365064}
nav{display:flex;flex-wrap:wrap;gap:8px;position:sticky;top:0;padding:16px 0;background:#15191efa}p{color:#b4c3ce}.pair{display:flex;gap:12px}.pair a{min-width:0}.pair img{max-height:60vh;object-fit:contain}h2{font-size:18px}code{color:#b7cfd5;font-size:14px}small{color:#93b5ac}</style>
<h1>灰闸 · 镜头复核</h1>
<p>三条路线，男女两套角色，横竖屏共 ${reports.length} 组。逐句共 ${audit.lines} 次，含 ${audit.cuts} 次沿用上帧。<a href="summary.json">运行结果</a>　<a href="props.csv">无贴图候选表</a>　<a href="motion.html">连续动作</a>　<a href="checks.log">检查输出</a></p>
<nav><button id="review">重点对比</button><select id="job"><option value="">逐句选择路线</option>${[...jobs.keys()].map(k=>'<option>'+k+'</option>').join('')}</select><input id="query" placeholder="编号、节点或台词" type="search"><button id="end">制作名单和标题</button></nav>
<p id="info"></p><main></main><script>
const data=${JSON.stringify(Object.fromEntries(jobs)).replaceAll('<','\\u003c')},boards=${JSON.stringify(list)};
const get=id=>document.getElementById(id),job=get('job'),query=get('query'),root=document.querySelector('main');
let ending=false;
function img(src){return '<a target="_blank" href="'+src+'"><img loading="lazy" src="'+src+'"></a>'}
function show(){
  root.replaceChildren();
  const pattern=query.value.toLowerCase(),name=job.value;
  get('info').textContent=ending?'每组均点过制作名单的返回按钮。左为制作名单，右为回到标题。':name?'左为改前，右为改后。点图可看原尺寸。标作沿用上帧的过渡不单独渲染。':'左侧两张竖屏，从左到右为改前、改后。右侧两张横屏，从上到下为改前、改后。点图可放大。';
  const lines=ending?Object.keys(data):name?data[name]:boards;
  for(const l of lines){
    const text=ending?l:name?l.i+'  ·  '+l.key+'  '+l.text:l.id+'  ·  '+l.title+'  '+l.key;
    if(!text.toLowerCase().includes(pattern))continue;
    const s=document.createElement('section'),h=document.createElement('h2');h.textContent=text;s.append(h);
    if(ending)s.insertAdjacentHTML('beforeend','<div class="pair">'+img('after/'+l+'/credits.jpg')+img('after/'+l+'/title.jpg')+'</div>');
    else if(name){
      const path='/'+name+'/'+l.file+'.jpg';
      s.insertAdjacentHTML('beforeend','<div class="pair">'+img('before'+path)+img('after'+path)+'</div>');
      const b=document.createElement('code');
      b.textContent=(l.held?'沿用上帧':l.seconds+' 秒')+'　'+l.bones+' 根骨骼　'+l.props.map(x=>x[0]+' '+x[1]+'△ '+x[2]/10+'%').join(' · ');
      s.append(b);
    }else s.insertAdjacentHTML('beforeend',img('compare/'+l.id+'.jpg'));
    root.append(s);
  }
}
get('end').onclick=()=>{ending=true;job.value=query.value='';show()};get('review').onclick=()=>{ending=false;job.value=query.value='';show()};
job.onchange=()=>{ending=false;query.value='';show()};query.oninput=show;show();
</script></html>`);

// In a live take the nominated image occupies one numbered slot without
// a suffix. Restore it to that slot instead of placing it at the start.
const shots=new Map();
for(const take of ['live','liveFinal','retake','doorFinal','liveF']){
  const files=fs.readdirSync(dir+'/'+take);
  for(const name of files.filter(n=>n.endsWith('.json'))){
    const row=JSON.parse(read(take+'/'+name)),stem=name.slice(0,-5);
    const key=(take==='liveF'?'f':'m')+'-'+row.id;
    assert.equal(row.hidden,0,key);
    const frames=[];
    for(const f of files)if(f.startsWith(stem+'_')&&f.endsWith('.jpg')){
      const n=Number(f.slice(stem.length+1,-4));
      if(Number.isInteger(n))frames[n]=take+'/'+f;
    }
    const main=take+'/'+stem+'.jpg';
    assert(exists(main),main);
    const slot=frames.findIndex(x=>!x);
    frames[slot<0?frames.length:slot]=main;
    const clip=shots.get(key)||{};
    clip[stem.split('-')[0]]={frames,seconds:(row.ms/1000).toFixed(1)};
    shots.set(key,clip);
  }
}
const takes=[...shots.keys()].sort((a,b)=>a.slice(2).localeCompare(b.slice(2),'en',{numeric:true}));
for(const k of takes)assert(shots.get(k).desk&&shots.get(k).phone,k);
console.log('Live takes per orientation',takes.length);
save('motion.html',`<!doctype html><html lang="zh-CN"><meta charset="utf-8"><title>灰闸 · 连续动作</title>
<meta name="viewport" content="width=device-width, initial-scale=1">
<style>body{background:#15191e;color:#f8f2e7;font:16px/1.6 system-ui;margin:auto;padding:16px;max-width:1320px}a{color:#dcb779;text-decoration:none}
button,select{background:#27333b;border:1px solid #52636f;color:inherit;padding:6px;border-radius:4px;font:inherit}
nav{display:flex;flex-wrap:wrap;gap:8px;position:sticky;top:0;background:#15191efa;padding:9px 0}
div{display:grid;grid-template-columns:repeat(auto-fit,minmax(min(158px,100%),1fr));gap:5px}
.desk{grid-template-columns:repeat(auto-fit,minmax(min(315px,100%),1fr))}img{width:100%;display:block}h2{font-size:17px}p{color:#b4c3ce}</style>
<a href="index.html">← 逐句对比</a><h1>连续动作 · ${takes.length} 组</h1>
<p>从可见窗口实时播放中约每 0.42 秒取一帧，按播放顺序排列。横屏和竖屏独立运行。点图片可放大。</p>
<nav><button id="prev">上一组</button><select>${takes.map((k,i)=>'<option value="'+k+'">'+(i+1)+' · '+(k[0]==='f'?'女':'男')+' · '+k.slice(2)+'</option>').join('')}</select><button id="next">下一组</button></nav>
<main></main><script>
const data=${JSON.stringify(Object.fromEntries(shots))},select=document.querySelector('select');
function show(){
  const main=document.querySelector('main');
  main.replaceChildren();
  for(const v of ['phone','desk']){
    const {seconds,frames}=data[select.value][v];
    const h=document.createElement('h2'),grid=document.createElement('div');
    h.textContent=(v==='desk'?'横屏':'竖屏')+' · '+seconds+' 秒 · '+frames.length+' 张';
    grid.className=v;
    for(const f of frames){
      const a=document.createElement('a'),img=new Image();
      a.href=img.src=f;a.target='_blank';a.append(img);grid.append(a);
    }
    main.append(h,grid);
  }
}
select.onchange=show;
for(const [id,d] of [['prev',-1],['next',1]])document.getElementById(id).onclick=()=>{
  select.selectedIndex=(select.selectedIndex+d+select.length)%select.length;show();
};
show();
</script></html>`);
