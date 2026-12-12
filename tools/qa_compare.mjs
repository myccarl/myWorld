// Audit a completed review. This tool only reads the local capture folders.
import fs from 'node:fs';
import assert from 'node:assert/strict';
import {scenes} from '../game/story/index.js';
import {cueLines} from '../game/js/world/street_direction.js';

const root='docs/qa/';
const read=(tag,name)=>JSON.parse(fs.readFileSync(root+tag+'/'+name+'.json','utf8'));
const clean=data=>{
  assert.deepEqual(data.errors,[]);
  assert.deepEqual(data.warn??data.warnings??[],[]);
};
function picture(tag,file){
  const image=fs.readFileSync(root+tag+'/'+file);
  assert(image.length>2000&&image.readUInt16BE()===0xffd8&&image.readUInt16BE(image.length-2)===0xffd9,file);
}
function profile(tag,name){
  const r=read(tag,name),startup=read(tag,name+'-startup');
  if(tag==='after'){clean(r);clean(startup)}
  assert(r.done&&startup.done&&r.samples.length===11);
  const story=r.samples.slice(1,-1),intervals=story.flatMap(s=>s.frames).sort((a,b)=>a-b);
  const mean=xs=>xs.reduce((a,b)=>a+b)/xs.length;
  const p95=intervals[Math.ceil(intervals.length*.95)-1];
  return [(1000/mean(intervals)).toFixed(1),p95.toFixed(1),intervals.at(-1).toFixed(1),
    r.samples[0].loadMs,startup.samples[0].loadMs,story[0].loadMs,
    Math.round(mean(story.map(s=>s.loadMs))),r.samples.at(-1).loadMs];
}
console.log('| 视口与画质 | 剧情 FPS | P95 | 剧情最慢帧 | 标题首轮 | 标题复测 | 进入第 1 章 | 九章均值 | 进入漫游 |');
console.log('|---|---|---|---|---|---|---|---|---|');
for(const device of ['desk','phone']){
 for(const q of ['high','medium','low']){
  const name=device+'-'+q,pre=profile('before',name),post=profile('after',name);
  console.log('| '+name+' | '+pre.map((x,i)=>x+' → '+post[i]).join(' | ')+' |');
 }
 const baseline=new Map();
 for(const suffix of ['','-s05']){
  for(const row of read('before','review-'+device+suffix).frames)baseline.set(row.key,row);
 }
 const unique=new Set(),counts=[];
 assert.equal(baseline.size,27);
 for(const scene of scenes){
  const id=scene.id.slice(0,3);
  const review=read('after','review-'+device+'-'+id);
  clean(review);
  assert.equal(review.frames.length,3);
  for(const row of review.frames){
    const pre=baseline.get(row.key);
    assert.equal(pre.file,row.file);assert.equal(pre.seconds,row.seconds);
    assert(row.key.startsWith(scene.id+'/')&&row.slot===(id==='s05'?'greylock-excerpt':'story-review'));
    picture('before',row.file);picture('after',row.file);
    baseline.delete(row.key);
  }
  const sources=id==='s01'?['seek']:id==='s05'?['seek','street']:['street'];
  const start=unique.size;
  for(const type of sources){
    const log=read('after',type+'-'+id+'-'+device);
    clean(log);
    const keys=new Set();
    for(const f of log.frames){
      assert(!unique.has(f.file),f.file);
      assert(f.eye.every(Number.isFinite));
      picture('after',f.file);unique.add(f.file);
      keys.add(f.node+'/'+f.idx);
    }
    if(type==='street'){
      for(const [key,n] of Object.entries(scene.nodes)){
        if(n.fx3d?.weigh)continue;
        for(const [i,l] of cueLines(n).entries()){
          if(l[2]?.cut||l[2]?.card)continue;
          assert(keys.delete(key+'/'+i),id+'/'+key+'/'+i);
        }
      }
      assert.equal(keys.size,0);
    }
  }
  counts.push(unique.size-start);
 }
 assert.equal(baseline.size,0);
 console.error(device,'matched 27','samples',unique.size,counts.join('/'));
}
