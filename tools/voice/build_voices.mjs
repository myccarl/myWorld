// 台词配音：把剧本里有人说的台词，用火山引擎（豆包语音合成 2.0）生成 mp3。
//
//   node tools/voice/build_voices.mjs              生成还没有的台词（已经有的跳过；改过的句子会重新生成）
//   node tools/voice/build_voices.mjs --dry        只列出要生成哪些句子，不调用接口
//   node tools/voice/build_voices.mjs --audition   给"他"试几个候选音色（同一句话），放在 tools/voice/audition/
//   node tools/voice/build_voices.mjs --audition-uk --dry   查看秤房英配选角与英文试词
//   node tools/voice/build_voices.mjs --audition-uk         合成三句英国英语选角样音
//   node tools/voice/build_voices.mjs --audition-uk --narration --dry  旁白候选
//   node tools/voice/build_voices.mjs --story-uk --narration --dry     只列旁白，生成时须明确 --narrator=音色名
//   node tools/voice/build_voices.mjs --story-uk --dry      统计全剧缺少的英国英语录音
//   node tools/voice/build_voices.mjs --story-uk            按剧本及漫游事件生成，已核验的成品跳过
//
// 需要：环境变量 VOLC_TTS_API_KEY（火山引擎新版控制台的 API Key；脚本只读这个变量，不打印、不写进文件）
//       ffmpeg（压成单声道 48 kbps，算时长）
//
// 输出：game/assets/voice/<编号>.mp3 + game/assets/voice/index.json（{ 编号: 毫秒 }）
// 编号 = 说话人 + 原始台词文字 的哈希（见 game/js/voice.js 里同一个函数），改一个字就是新的一句。
// 台词里带 {callName} 这类按朋友替换的占位符的，暂时不配音（游戏里照常显示文字）。

import fs from 'node:fs';
import path from 'node:path';
import { execFileSync } from 'node:child_process';
import { pathToFileURL, fileURLToPath } from 'node:url';
import { createHash, randomUUID } from 'node:crypto';
import { cast as ukCast, takes as ukTakes, narratorVoices, narratorDirection } from './weigh_uk.mjs';

const HERE = path.dirname(fileURLToPath(import.meta.url));
const ROOT = path.resolve(HERE, '../..');
const OUT = path.join(ROOT, 'game/assets/voice');
const RAW = path.join(HERE, 'raw'); // 接口原样返回的 mp3（不进仓库）
const FFMPEG = process.env.FFMPEG || 'ffmpeg';
const FFPROBE = process.env.FFPROBE || 'ffprobe';

// 谁用哪个音色（豆包语音合成 2.0；需要在控制台给这些音色下单，免费音色也要下 0 元的单）
export const VOICES = {
  hero: 'zh_male_wenrouxiaoge_uranus_bigtts',      // 温柔小哥
  '奶奶': 'zh_female_popo_uranus_bigtts',          // 婆婆
  '小孩': 'zh_male_naiqimengwa_uranus_bigtts',      // 奶气萌娃
  '渔夫': 'zh_male_yuanboxiaoshu_uranus_bigtts',    // 渊博小叔
  '邮递员': 'zh_male_yangguangqingnian_uranus_bigtts', // 阳光青年
  '收音机': 'zh_male_jieshuoxiaoming_uranus_bigtts' // 解说小明
};
VOICES['对讲机'] = VOICES.hero; // 对讲机里是他的声音（游戏里会加一层对讲机的滤波）
const HERO_AUDITION = [
  'zh_male_wenrouxiaoge_uranus_bigtts', 'zh_male_ruyaqingnian_uranus_bigtts',
  'zh_male_dongfanghaoran_uranus_bigtts', 'zh_male_shenyeboke_uranus_bigtts', 'zh_male_qingshuangnanda_uranus_bigtts'
];

// 和 game/js/voice.js 里一模一样
export function lineId(who, text) {
  let h = 2166136261;
  const s = who + '|' + text;
  for (let i = 0; i < s.length; i++) { h ^= s.charCodeAt(i); h = Math.imul(h, 16777619); }
  return (h >>> 0).toString(16).padStart(8, '0');
}

// 念给 TTS 的文字：去掉（动作说明），破折号、省略号留着（会自然停顿）
export function spoken(text) {
  return text.replace(/（[^）]*）/g, '').replace(/\([^)]*\)/g, '').trim();
}

async function collect() {
  const files = fs.readdirSync(path.join(ROOT, 'game/story')).filter((f) => /^s\d\d_.*\.js$/.test(f) && f !== 's00_demo.js');
  const lines = new Map();
  const walk = (x) => {
    if (Array.isArray(x)) {
      if (x.length >= 2 && typeof x[0] === 'string' && typeof x[1] === 'string' && VOICES[x[0]]) {
        const [who, text] = x;
        if (/\{\w+\}/.test(text) || !spoken(text)) return;
        lines.set(lineId(who, text), { who, text });
        return;
      }
      x.forEach(walk);
    } else if (x && typeof x === 'object') Object.values(x).forEach(walk);
  };
  for (const f of files) {
    const m = await import(pathToFileURL(path.join(ROOT, 'game/story', f)).href);
    walk(m.default.nodes);
  }
  return lines;
}

// 火山引擎 V3 HTTP（单向流式）：返回一串 JSON，每段 data 是 base64 的音频
async function synth(text, speaker, direction) {
  const key = process.env.VOLC_TTS_API_KEY;
  if (!key) throw new Error('没有环境变量 VOLC_TTS_API_KEY');
  const res = await fetch('https://openspeech.bytedance.com/api/v3/tts/unidirectional', {
    method: 'POST',
    headers: {
      'Content-Type': 'application/json',
      'X-Api-Key': key,
      'X-Api-Resource-Id': 'seed-tts-2.0',
      'X-Api-Request-Id': randomUUID()
    },
    body: JSON.stringify({
      user: { uid: 'fengting-build' },
      req_params: { text, speaker, audio_params: { format: 'mp3', sample_rate: 24000 },
        ...(direction && { additions: JSON.stringify({ context_texts: [direction] }) }) }
    })
  });
  const body = await res.text();
  if (!res.ok) throw new Error(`HTTP ${res.status}: ${body.slice(0, 300)}`);
  // 一段一段的 JSON（可能用换行分开，也可能紧挨着）：按大括号配对拆开
  const chunks = [];
  let depth = 0, start = -1, inStr = false, esc = false;
  for (let i = 0; i < body.length; i++) {
    const c = body[i];
    if (inStr) { if (esc) esc = false; else if (c === '\\') esc = true; else if (c === '"') inStr = false; continue; }
    if (c === '"') inStr = true;
    else if (c === '{') { if (depth++ === 0) start = i; }
    else if (c === '}') { if (--depth === 0) chunks.push(JSON.parse(body.slice(start, i + 1))); }
  }
  const parts = [];
  for (const ch of chunks) {
    if (ch.code && ch.code !== 0 && ch.code !== 20000000) throw new Error(`接口错误 ${ch.code}: ${ch.message}`);
    if (ch.data) parts.push(Buffer.from(ch.data, 'base64'));
  }
  if (!parts.length) throw new Error('接口没有返回音频：' + body.slice(0, 300));
  return Buffer.concat(parts);
}

function finish(rawFile, outFile) {
  execFileSync(FFMPEG, ['-y', '-loglevel', 'error', '-i', rawFile, '-ac', '1', '-ar', '24000', '-b:a', '48k', outFile]);
  const sec = parseFloat(execFileSync(FFPROBE, ['-v', 'error', '-show_entries', 'format=duration', '-of', 'csv=p=0', outFile]).toString());
  return Math.round(sec * 1000);
}

async function buildWeighUK(dry) {
  const story = (await import('../../game/story/s05_warning.js')).default;
  const work = new Map();
  for (const node of Object.values(story.nodes)) {
    for (const [who, text] of node.say || []) {
      if (who === 'narr' || !Object.hasOwn(ukCast, who)) continue;
      const id = lineId(who, text);
      if (!ukTakes[id]) throw new Error('Missing British script for ' + id + ' ' + who);
      work.set(id, { speaker: ukCast[who], take: ukTakes[id] });
    }
  }
  if (work.size !== Object.keys(ukTakes).length) throw new Error('British script has stale entries');
  return renderUK(work, dry);
}

// A small repertory cast. Roles which share a voice keep separate character
// directions across chapters, including the player's alternate appearance.
const characterVoices = {
  ...Object.fromEntries(Object.entries(ukCast).map(([key, voice])=>[key,[voice,'']])),
  me: [ukCast.hero, 'A guarded Birmingham veteran, a low, rough-edged speaking voice.'],
  'me-f': [ukCast['埃尔西'], 'A Birmingham woman home from the war, low, spare and guarded.'],
  '斯拉特': [ukCast['维克托'], 'Slater is a hired man. Dry, spare words, very little melody.'],
  '布朗太太': [ukCast['埃尔西'], 'Mrs Brown, a tired working woman. Low, hoarse, and forthright.'],
  '玛莎太太': [ukCast['埃尔西'], 'Martha is an older Birmingham shopkeeper. Warm, weathered voice with plenty of life in it.'],
  '莫里斯': [ukCast.hero, 'Morris the postman. A bright, forward voice, used to speaking over street noise.'],
  '老乔': ['en_male_father-christmas_uranus_bigtts','Old Joe, an elderly canal boatman. Wry, low, conversational.'],
  '内尔': [ukCast['埃尔西'], 'Nell, a lively Birmingham child. Light, quick, earnest; natural pitch.'],
  '劳森': [ukCast['维克托'], 'Inspector Lawson. Deliberate, level, a weary Midlands policeman.'],
  '匹克': [ukCast.hero, 'Peake, a nervous accounts clerk. Thin, tentative voice.'],
  '工价处书记员': [ukCast['维克托'], 'A brisk British public clerk, used to reciting regulations.'],
  '卡弗': [ukCast.hero, 'Carver, a young, frightened bookkeeper. A light voice, short of breath.'],
  '守闸人': ['en_male_father-christmas_uranus_bigtts','An older lock-keeper, calling from the gate. Plain British speech.'],
};

// --narration isolates the narrated passages from pending dialogue revisions.
async function storyWork(section, narrationOnly, narrator) {
  const work=new Map();
  function add(who,zh,take) {
    // IDs always use the raw Chinese, even when the spoken script omits a name.
    if (/\{\w+\}/.test(take[0])) throw Error('Unresolved English placeholder: '+lineId(who,zh));
    if (who==='narr') {
      if(!narrator)return; // Dialogue builds never select a narrator implicitly.
      work.set(lineId(who,zh),{speaker:narrator,take:[take[0],narratorDirection+' '+take[1]]});
      return;
    }
    if (narrationOnly) return;
    for(const role of who==='me'?['me','me-f']:[who]) {
      const [speaker,character]=characterVoices[role];
      const direction=[character,take[1]].filter(Boolean).join(' ');
      work.set(lineId(role,zh),{speaker,take:[take[0],direction]});
    }
  }
  if(section==='roam'){
    const {lines}=await import('./roam_uk.mjs');
    const {takes}=await import('./story_01_03_uk.mjs');
    for(const [who,zh,en,note] of lines)add(who,zh,takes[lineId(who,zh)]??[en,note]);
    return work;
  }
  if(section==='choices'){
    const {spokenChoice}=await import('../../game/js/voice_choice.js');
    const {replies}=await import('./choices_uk.mjs');
    const {scenes}=await import('../../game/story/index.js');
    for(const scene of scenes)for(const node of Object.values(scene.nodes)){
      for(const choice of node.choices||[]){
        const zh=spokenChoice(choice,scene.nodes);
        if(zh && replies[zh])add('me',zh,replies[zh]);
      }
    }
    return work;
  }
  const groups=['01_03','04_06','07_09'];
  if(!groups.includes(section))throw Error('Unknown story section: '+section);
  const {takes}=await import('./story_'+section+'_uk.mjs');
  const {scenes}=await import('../../game/story/index.js');
  const used=new Set();
  function visit(node){
    if(Array.isArray(node) && typeof node[1]==='string' && Object.hasOwn(characterVoices,node[0])){
      const [who,zh]=node,id=lineId(who,zh);
      if (who==='narr' && !node[2]?.vo) return;
      if (who!=='narr' && narrationOnly) return;
      const take=takes[id]??ukTakes[id];
      if(!take)throw Error('Missing translation: '+id+' '+who+' '+zh);
      add(who,zh,take);used.add(id);return;
    }
    if(node&&typeof node==='object')Object.values(node).forEach(visit);
  }
  const first=groups.indexOf(section)*3;
  // The engine demo is intentionally absent from the playable chapter list.
  if(first===0){
    const {default:demo}=await import('../../game/story/s00_demo.js');
    for(const node of Object.values(demo.nodes)){
      for(const line of [...(node.say||[]), ...(node.backSay||[])])if(line[0]==='narr')visit(line);
    }
  }
  for(const scene of scenes.slice(first,first+3))visit(scene.nodes);
  if(!narrationOnly)for(const id of Object.keys(takes))if(!used.has(id))throw Error('Unmatched translation: '+id);
  return work;
}

async function renderUK(work,dry,argsList=false) {
  const dest = path.join(OUT, 'en-GB');
  const indexPath = path.join(dest, 'index.json');
  const receiptsPath = path.join(HERE, 'en_gb_build.json');
  const readIndex = file => fs.existsSync(file) ? JSON.parse(fs.readFileSync(file, 'utf8')) : {};
  const index = readIndex(indexPath);
  const receipts = readIndex(receiptsPath);
  const save = (file,contents) => {
    const tmp = file + '.' + randomUUID() + '.tmp';
    fs.writeFileSync(tmp, JSON.stringify(contents));
    fs.renameSync(tmp, file);
  };
  let generated = 0;
  let characters = 0;
  const render = async ([id, { speaker, take: [text, direction] }]) => {
    const hash = createHash('sha256').update(JSON.stringify([speaker, text, direction])).digest('hex');
    const cache = path.join(RAW, hash + '.mp3');
    const outFile = path.join(dest, id + '.mp3');
    const digest=file=>createHash('sha256').update(fs.readFileSync(file)).digest('hex');
    if(receipts[id]?.recipe===hash && index[id]>0 && fs.existsSync(outFile) &&
        receipts[id].mp3===digest(outFile))return;
    if (!fs.existsSync(cache)) { generated++; characters += text.length; }
    if (dry) { if (argsList) console.log(id, text); return; }
    fs.mkdirSync(RAW, { recursive: true });
    fs.mkdirSync(dest, { recursive: true });
    const token = randomUUID();
    if (!fs.existsSync(cache)) {
      const buffer = await synth(text, speaker, direction);
      fs.writeFileSync(cache + token, buffer);
      fs.renameSync(cache + token, cache);
    }
    const temp = path.join(dest, '.' + token + '.mp3');
    try {
      index[id] = finish(cache, temp);
      fs.renameSync(temp, outFile);
      receipts[id]={recipe:hash,mp3:digest(outFile)};
      save(indexPath,index);
      save(receiptsPath,receipts);
    } finally { fs.rmSync(temp, {force:true}); }
    console.log('OK', id, index[id]);
  };
  // Limit concurrency on the single account. Finish in-flight clips on error
  // so the next run can resume from disk.
  const entries=[...work];
  for(let i=0;i<entries.length;i+=2){
    const result=await Promise.allSettled(entries.slice(i,i+2).map(render));
    for(const item of result)if(item.status==='rejected')throw item.reason;
  }
  console.log(work.size + ' lines, ' + generated + ' syntheses, ' + characters + ' English characters');
}

async function main() {
  const args = new Set(process.argv.slice(2));
  if(args.has('--story-uk')){
    const part=process.argv.find(a=>a.startsWith('--part='))?.slice(7);
    const only=args.has('--narration'),dry=args.has('--dry');
    const voice=process.argv.find(a=>a.startsWith('--narrator='))?.split('=')[1];
    if(voice && !Object.hasOwn(narratorVoices,voice)) throw Error('Unknown narrator: '+voice);
    const narrator=voice?narratorVoices[voice]:dry?ukCast.narr:null;
    if(only&&!narrator)throw Error('先试听并选定旁白，再指定 --narrator=音色名');
    const sections=['01_03','04_06','07_09'];
    if(!only)sections.push('roam','choices');
    for(const section of part?[part]:sections){
      if(!sections.includes(section))throw Error('Unknown section: '+section);
      console.log(only?'British narration:':'British dialogue:',section);
      await renderUK(await storyWork(section,only,narrator),dry,only);
    }
    return;
  }
  if (args.has('--weigh-uk')) return buildWeighUK(args.has('--dry'));
  if (args.has('--audition-uk')) {
    const sample = "You remember that bottle of ink. Victor dipped the pen and handed it to you.";
    const lines = args.has('--narration') ? Object.entries(narratorVoices).map(([name,voice]) =>
      ['narr-'+name,voice,sample,narratorDirection]) : [
      ['01-elsie', 'en_female_authoritative-british_uranus_bigtts',
        "Top copy says 'held'. Bottom copy says 'received'. That's your signature there. Twenty-seven wage packets. Not one of them turned up."],
      ['02-victor', 'en_male_knightley_uranus_bigtts',
        "I can give you half. Cash, today. The rest when the tugs have had another two years on the water."],
      ['03-alf', 'en_male_russell_uranus_bigtts',
        "Hang on. I packed those bags myself. The cord on the first one—"]
    ];
    const dir = path.join(HERE, 'audition', 'en-GB');
    for (const [name, voice, text, direction] of lines) {
      if (args.has('--dry')) { console.log(name, voice, text); continue; }
      const buf = await synth(text, voice, direction);
      fs.mkdirSync(dir, { recursive: true });
      fs.writeFileSync(path.join(dir, name + '.mp3'), buf);
    }
    return;
  }
  fs.mkdirSync(OUT, { recursive: true });
  fs.mkdirSync(RAW, { recursive: true });

  if (args.has('--audition')) {
    const dir = path.join(HERE, 'audition');
    fs.mkdirSync(dir, { recursive: true });
    const text = '你板子扶得那么稳，不使唤可惜了。帮我个忙——看到什么奇怪的，就记下来。';
    for (const v of HERO_AUDITION) {
      const buf = await synth(text, v);
      fs.writeFileSync(path.join(dir, v + '.mp3'), buf);
      console.log('试音', v);
    }
    return;
  }

  const lines = await collect();
  const indexFile = path.join(OUT, 'index.json');
  const index = fs.existsSync(indexFile) ? JSON.parse(fs.readFileSync(indexFile, 'utf8')) : {};
  const todo = [...lines].filter(([id]) => !index[id] || !fs.existsSync(path.join(OUT, id + '.mp3')));
  const chars = todo.reduce((n, [, l]) => n + spoken(l.text).length, 0);
  console.log(`台词 ${lines.size} 句，要生成 ${todo.length} 句（${chars} 字）`);
  if (args.has('--dry')) { todo.forEach(([id, l]) => console.log(id, l.who, spoken(l.text))); return; }

  let done = 0;
  for (const [id, l] of todo) {
    try {
      const raw = path.join(RAW, id + '.mp3');
      fs.writeFileSync(raw, await synth(spoken(l.text), VOICES[l.who]));
      index[id] = finish(raw, path.join(OUT, id + '.mp3'));
      done++;
      if (done % 10 === 0) { fs.writeFileSync(indexFile, JSON.stringify(index, null, 0)); console.log(`  ${done}/${todo.length}`); }
    } catch (e) {
      console.error(`失败 ${id}（${l.who}）：${e.message}`);
      if (/access denied|45000000|quota|401|403/i.test(e.message)) break;
    }
  }
  // 剧本里已经没有的句子：从索引和文件夹里删掉
  for (const id of Object.keys(index)) if (!lines.has(id)) { delete index[id]; fs.rmSync(path.join(OUT, id + '.mp3'), { force: true }); }
  fs.writeFileSync(indexFile, JSON.stringify(index, null, 0));
  console.log(`完成 ${done} 句；索引里共 ${Object.keys(index).length} 句`);
}

if(process.argv[1]&&pathToFileURL(path.resolve(process.argv[1])).href===import.meta.url)
  main().catch((e) => { console.error(e.message); process.exit(1); });
