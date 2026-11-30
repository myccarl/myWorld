// 台词配音（2026-11-28）：剧本里有人说的话，播放预先生成好的语音（tools/voice/build_voices.mjs）。
//
//   assets/voice/index.json   { 编号: 毫秒 }，编号 = 说话人 + 原始台词 的哈希
//   assets/voice/<编号>.mp3
//
// 没有配音的句子（旁白、"你"说的话、带朋友名字占位符的句子、还没生成的）照常只显示文字。
// 设置里关掉声音时也不播。

import { audio } from './audio/audio.js';

let index = null;
const loading = fetch('assets/voice/index.json')
  .then((r) => (r.ok ? r.json() : {}))
  .then((j) => { index = j; })
  .catch(() => { index = {}; });

// 和 tools/voice/build_voices.mjs 里一模一样
export function lineId(who, text) {
  let h = 2166136261;
  const s = who + '|' + text;
  for (let i = 0; i < s.length; i++) { h ^= s.charCodeAt(i); h = Math.imul(h, 16777619); }
  return (h >>> 0).toString(16).padStart(8, '0');
}

// 这句有没有配音：有的话返回 { url, ms }
export function voiceOf(who, rawText) {
  if (!index || who === 'narr' || who === 'me') return null;
  const id = lineId(who, rawText);
  const ms = index[id];
  return ms ? { url: `assets/voice/${id}.mp3`, ms } : null;
}

export function voiceReady() { return loading; }

// 播放；返回一个 stop()。对讲机、收音机的声音加一层"从小喇叭里出来"的滤波
export function playVoice(v, who) {
  return audio.speak(v.url, { radio: who === '对讲机' || who === '收音机' });
}

// 预先下载这几句（进场景时调用，切句子时不用等网络）
export function prefetch(pairs) {
  for (const [who, text] of pairs) {
    const v = voiceOf(who, text);
    if (v) audio.preloadVoice(v.url);
  }
}
