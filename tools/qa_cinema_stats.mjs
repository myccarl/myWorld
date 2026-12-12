import fs from 'node:fs';
import assert from 'node:assert/strict';
const tag=process.argv[2]||'before',root='docs/qa/'+tag;
const sizes={},rows=[],labels=['title','s01','s02','s03','s04','s05','s06','s07','s08','s09','roam'];
const sum=x=>x.reduce((s,n)=>s+n,0);
function stats(t){
 const a=t.toSorted((x,y)=>x-y),p=q=>a[Math.ceil(q*a.length)-1],mean=sum(a)/a.length;
 const sd=Math.sqrt(sum(a.map(v=>(v-mean)**2))/a.length);
 return [1000/mean,p(.5),p(.95),p(.99),p(1),sd].map(n=>n.toFixed(1));
}
for(const device of ['desk','phone'])for(const q of ['high','medium','low']){
 const name=device+'-'+q, raw=JSON.parse(fs.readFileSync(root+'/'+name+'.json'));
 assert(raw.done,name);
 assert.deepEqual(raw.samples.map(s=>s.scene),labels);
 assert.deepEqual(raw.save.keys,['fengting:default:story-review:progress']);
 assert(raw.samples.every(s=>s.frames.length>=4&&s.quality===q&&!s.glError));
 for(const [path,size] of Object.entries(raw.assets))sizes[path]=Math.max(sizes[path]||0,size);
 rows.push({name,raw,all:stats(raw.samples.flatMap(s=>s.frames)),story:stats(raw.samples.slice(1,-1).flatMap(s=>s.frames))});
}
const table=(head,body)=>[head,head.map(()=> '---'),...body].map(a=>'| '+a.join(' | ')+' |').join('\n');
console.log('## 六组实测\n');
console.log('桌面 desk 为 1280×720，DPR 1。竖屏 phone 为 375×812，DPR 2，开启触摸模拟。两者都用 '+rows[0].raw.device.gpu+'，不能据此推断真机发热或续航。\n');
console.log('每次用独立 Chrome 上下文和 story-review 存档。标题点开始，随后通过剧情引擎依次进入各章首场，最后从标题进入自由漫游并向前走。每段采集约 2.25 秒，计时点在 World.tick 返回后。帧率按采集帧间隔的总数除以总时长计算，包含标题和漫游的尖峰。帧时间与标准差单位均为毫秒。\n');
console.log(table(['视口与画质','综合 FPS','帧时中位数','P95','P99','最慢帧','标准差','剧情 FPS','剧情 P95','剧情最慢帧'],rows.map(({name,all,story})=>[name,...all,story[0],story[2],story[4]])));
console.log('\n## 各场加载与帧率\n');
console.log('每格为加载毫秒数 / FPS。首屏从页面导航开始计时，到 3D 标题可见后的下一帧为止。剧情从进入章节到首条台词事件后的下一帧，包含章标题的 2 秒展示和 0.7 秒淡出，不能把整段时间都算成下载。漫游计时到街区可操作，后台加载产生的停顿另计入帧时。\n');
console.log(table(['场景',...rows.map(r=>r.name)],labels.map((n,i)=>[n,...rows.map(({raw})=>raw.samples[i].loadMs+' / '+raw.samples[i].fps)])));
console.log('\n## 按下载量排序的前 20 项\n');
console.log('使用浏览器 Resource Timing 的 encodedBodySize，按资源路径去重后取六组最大单次响应体。只计本次实际访问，不把相同资源在六次测量中的传输叠加。\n');
console.log(table(['路径','字节','MiB'],Object.entries(sizes).sort((a,b)=>b[1]-a[1]).slice(0,20).map(([k,v])=>['`'+k+'`',v,(v/1048576).toFixed(2)])));
for(const {name,raw} of rows)console.error(name,raw.errors,raw.warnings.slice(0,3));
if(rows.every(({name})=>fs.existsSync(root+'/'+name+'-startup.json'))){
 console.log('\n## 标题独立复测\n');
 console.log('每组重新建立浏览器上下文。画面就绪为页面标记可见，首次提交为此后首次测到 World.tick 返回，两者从导航起算。有效窗口从这一帧延续至少 2250 毫秒。启动数据对系统缓存、着色器缓存和本机并行负载敏感，单次测量不能说明哪个档位始终加载更快。\n');
 console.log(table(['组合','就绪 ms','首次提交 ms','窗口 ms','FPS','帧时中位数','P95','P99','最慢帧','标准差'],rows.map(({name})=>{
  const data=JSON.parse(fs.readFileSync(root+'/'+name+'-startup.json')),s=data.samples[0];
  assert(data.done&&s.scene==='title'&&s.quality===name.split('-')[1]&&!s.glError&&sum(s.frames)>=2249.5);
  return [name,s.loadMs,s.firstTickMs,Math.round(sum(s.frames)),...stats(s.frames)];
 })));
}
