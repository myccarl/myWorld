// 台词配音：把剧本里有人说的台词，用火山引擎（豆包语音合成 2.0）生成 mp3。
//
//   node tools/voice/build_voices.mjs              生成还没有的台词（已经有的跳过；改过的句子会重新生成）
//   node tools/voice/build_voices.mjs --dry        只列出要生成哪些句子，不调用接口
//   node tools/voice/build_voices.mjs --audition   给"他"试几个候选音色（同一句话），放在 tools/voice/audition/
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
import { randomUUID } from 'node:crypto';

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
async function synth(text, speaker) {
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
      req_params: { text, speaker, audio_params: { format: 'mp3', sample_rate: 24000 } }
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

async function main() {
  const args = new Set(process.argv.slice(2));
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

main().catch((e) => { console.error(e.message); process.exit(1); });
