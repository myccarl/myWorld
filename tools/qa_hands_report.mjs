// Pair actual rendered hand crops, preserve every measurement and group
// repeated frame failures by actor, side, category and original line.
import fs from 'node:fs';
import assert from 'node:assert/strict';
const root='docs/qa/hands';
const read=p=>JSON.parse(fs.readFileSync(root+'/'+p+'.json','utf8'));
const labels={joint:'手指关节',straight:'直臂悬空',grip:'道具脱离',inside:'穿入',repeat:'重复手势'};
const keys=Object.keys(labels);
const phases=process.argv.includes('--initial')?['before']:['before','after'];
const devices=process.argv.includes('--desk')?['desk']:['desk','phone'];
const out={},table=[],severe=[],links=[],grouped={};
const score={grip:5,joint:2,straight:3,inside:4,repeat:1};
for(const view of devices){
 for(const phase of phases){
  const report=read(phase+'-'+view),rows=report.rows;
  assert(report.done&&report.errors.length===0,phase+view);
  assert(rows.length===report.expected&&new Set(rows.map(a=>a.id)).size===report.expected);
  const items=rows.flatMap(r=>r.issues);
  const framesDir='playback/'+phase+'/'+view;
  if(process.argv.includes('--organize')){
    fs.mkdirSync(root+'/'+framesDir,{recursive:true});
    for(const file of fs.readdirSync(root+'/'+phase+'/'+view)){
      if(!/-wide-\d+\.jpg$/.test(file))continue;
      fs.renameSync([root,phase,view,file].join('/'),[root,framesDir,file].join('/'));
    }
  }
  for(const r of rows){
    assert(r.frames&&r.samples&&r.cuts.length,r.id+' no renders');
    for(const f of [...r.issues.map(a=>a.file),...r.cuts.map(a=>a[1])]){
      let p=[root,phase,view,f].join('/');
      if(!fs.existsSync(p)&&/-wide-\d+\.jpg$/.test(f))p=[root,framesDir,f].join('/');
      assert(fs.statSync(p).size>500,p);
    }
    const a=grouped[r.id]??={};
    a[view+'-'+phase]=r;
    if(phase==='before'&&r.issues.length){
      const rank=r.issues.reduce((v,a)=>v+score[a.type]*(.5+Math.min(1,a.frames/r.samples)),0);
      severe.push({rank,id:r.id,view,issues:r.issues});
    }
  }
  const stat=list=>Object.fromEntries(keys.map(k=>[k,list.filter(a=>a.type===k).length]));
  const frames=Object.fromEntries(keys.map(k=>[k,items.filter(a=>a.type===k).reduce((n,f)=>n+f.frames,0)]));
  const stats={issues:stat(items),frames,lines:rows.length,visibleLines:rows.filter(r=>r.visibleHands).length,
    sampledFrames:report.samples,renders:rows.reduce((n,r)=>n+r.frames,0),flaggedLines:rows.filter(r=>r.issues.length).length};
  const movie=fs.existsSync(root+'/'+framesDir+'/'+rows[0].cuts[0][1]);
  out[view+'-'+phase]={stats,crops:phase+'/'+view,frames:movie?framesDir:phase+'/'+view,
    intervalMs:report.intervalMs,lanes:report.lanes,visibility:report.badges,resampled:report.resampled||[],rows};
  console.log(view,phase,JSON.stringify(stats));
  for(let i=1;i<=9;i++){
    const chapter='s0'+i,list=rows.filter(r=>r.id.startsWith(chapter));
    table.push([chapter,view,phase,list.length,...Object.values(stat(list.flatMap(r=>r.issues)))]);
  }
 }
}
const top=new Map();
for(const e of severe.sort((a,b)=>b.rank-a.rank))if(!top.has(e.id)&&top.size<30)top.set(e.id,e);
for(const [id,a] of Object.entries(grouped)){
 for(const device of devices){
  const r=a[device+'-before'];
  if(!r)continue;
  for(const err of r.issues){
   const rest=a[device+'-after']?.issues.find(z=>z.label===err.label);
   const name=err.file;
   if(phases.length===2){
    assert(fs.existsSync([root,'after',device,name].join('/')),name);
    links.push([device,name,id,err.role,err.side,labels[err.type],err.at,!!rest,
      !!a[device+'-after'].contextOnly?.includes(name)]);
   }
  }
 }
}
const subtitle=process.argv.includes('--initial')?'体检基线':'逐章复测';
let md='# 《灰闸旧账》手部演出 · '+subtitle+'\n\n';
md+='按台词序号、人物、左右手、类别去重。同一手连续多帧、多指触发同类异常只计一项，JSON 另保留问题帧数、峰值、位置和实拍特写。横竖屏分别计数。手指角度以 Rocketbox 指骨的局部正 X 方向投影到屈伸面测量，单独处理拇指掌指关节。肘弯小于 8° 且无接触、握点至指掌表面净距超过 2 厘米、指骨进入随躯干转动的包围盒或桌板内部，分别计入对应项。手势按说话人和同镜可见动作记录。\n\n';
md+='| 章 | 方向 | 版本 | 句 | '+Object.values(labels).join(' | ')+' |\n|---|---|---|---:|---:|---:|---:|---:|---:|\n';
md+=table.sort((a,b)=>a[0].localeCompare(b[0])||a[1].localeCompare(b[1])||b[2].localeCompare(a[2])).map(a=>'| '+a.join(' | ')+' |').join('\n')+'\n';
md+='\n## 原问题最集中的 30 个镜头\n\n优先级按触发类别与持续占比合计，脱离、穿入、直臂、关节、重复权重依次为 5、4、3、2、1。同一镜头采用分数较高的视口。\n\n| 镜头 | 视口 | 数量 | 主要问题 | 局部图 |\n|---|---|---:|---|---|\n';
for(const e of top.values()){
 const err=e.issues.slice().sort((a,b)=>score[b.type]-score[a.type]||b.frames-a.frames)[0];
 const link=phases.map(p=>'['+(p==='before'?'前':'后')+']('+[root,p,e.view,err.file].join('/')+')').join(' ');
 md+='| '+[e.id,e.view,e.issues.length,[...new Set(e.issues.map(a=>labels[a.type]))].join('、'),link].join(' | ')+' |\n';
}
if(phases.length===2){
 const rest=[];
 for(const view of devices)for(const r of out[view+'-after'].rows)for(const issue of r.issues)rest.push({...issue,view,id:r.id,samples:r.samples});
 fs.writeFileSync(root+'/remaining.json',JSON.stringify(rest,null,2));
 fs.writeFileSync(root+'/pairs.json',JSON.stringify(links));
 if(rest.length)md+='\n## 复测触发明细\n\n'+rest.map(e=>' - ['+e.id+' '+e.role+' '+e.side+']('+root+'/after/'+e.view+'/'+e.file+') '+labels[e.type]+' '+e.which+'，'+e.frames+'/'+e.samples+' 次，峰值 '+e.peak).join('\n')+'\n';
}
if(phases.length===2){
 const totals=phase=>Object.fromEntries(keys.map(k=>[k,devices.reduce((sum,d)=>sum+out[d+'-'+phase].stats.issues[k],0)]));
 const start=totals('before'),end=totals('after');
 md+='\n## 两个视口合计\n\n| 类别 | 改前 | 改后 |\n|---|---:|---:|\n'+keys.map(k=>'| '+labels[k]+' | '+start[k]+' | '+end[k]+' |').join('\n')+'\n';
 md+='\n共 '+links.length+' 组同名对照图。改后在对应时段手已离开取景范围或镜头提前结束的 '+links.filter(a=>a[8]).length+' 组以同期全景或最后一帧记录，已在对照页标明。\n';
}
fs.writeFileSync(root+'/report.json',JSON.stringify(out,null,1));
fs.writeFileSync('评估报告_手.md',md);
