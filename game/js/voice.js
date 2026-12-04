// 台词配音（2026-11-28）：剧本里有人说的话，播放预先生成好的语音（tools/voice/build_voices.mjs）。
//
//   assets/voice/en-GB/index.json   { 编号: 毫秒 }，编号由原始中文台词和说话人计算
//   assets/voice/en-GB/<编号>.mp3
// 老版本只有 assets/voice 下的音轨，仍支持整包回退。
// 设置里关掉声音时也不播。

import { audio } from './audio/audio.js';
import { getConfig } from './config.js';

let index = null;
let directory='assets/voice/en-GB';
async function readIndex(path){
  const controller=new AbortController();
  const timer=setTimeout(()=>controller.abort(),4000);
  try{
    const response=await fetch(path+'/index.json',{signal:controller.signal});
    if(!response.ok)return null;
    const entries=await response.json();
    return entries&&typeof entries==='object'&&!Array.isArray(entries)?entries:null;
  }catch{return null;}
  finally{clearTimeout(timer);}
}
const loading=(async()=>{
  index=await readIndex(directory);
  if(index===null){directory='assets/voice';index=await readIndex(directory)??{};}
})();

// 和 tools/voice/build_voices.mjs 里一模一样
export function lineId(who, text) {
  let h = 2166136261;
  const s = who + '|' + text;
  for (let i = 0; i < s.length; i++) { h ^= s.charCodeAt(i); h = Math.imul(h, 16777619); }
  return (h >>> 0).toString(16).padStart(8, '0');
}

// 这句有没有配音：有的话返回 { url, ms }
export function voiceOf(who, rawText) {
  if(index===null)return undefined; // The current line may already be on screen.
  const female = who==='me' && getConfig()?.player==='f' && lineId('me-f',rawText);
  const id = female && index[female] ? female : lineId(who, rawText);
  const ms = index[id];
  return Number.isFinite(ms)&&ms>0 ? { url: `${directory}/${id}.mp3`, ms } : null;
}

export function voiceReady() { return loading; }

// 播放；返回一个 stop()。对讲机、收音机的声音加一层"从小喇叭里出来"的滤波
export function playVoice(v, who, onFinish) {
  return audio.speak(v.url, { radio: who === '对讲机' || who === '收音机',onFinish });
}

// A spoken cue inside a playable event. Its owner can leave before the
// index or clip arrives; its cleanup must not stop a later speaker.
export function playCue(who,text) {
  let cancelled=false, stop;
  const start=()=>{
    const clip=voiceOf(who,text);
    if(!cancelled && clip && audio.canSpeak())stop=playVoice(clip,who);
  };
  if(index===null)voiceReady().then(start);else start();
  return ()=>{cancelled=true;stop?.();};
}

// 预先下载这几句（进场景时调用，切句子时不用等网络）
export function prefetch(pairs) {
  for (const [who, text] of pairs) {
    const v = voiceOf(who, text);
    if (v) audio.preloadVoice(v.url).catch(()=>{}); // A spoken line can retry.
  }
}
