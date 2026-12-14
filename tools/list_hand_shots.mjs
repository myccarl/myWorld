// 列出剧本里所有手部特写（shot: 'hands'）：章、节点、第几句、谁、动作、配音秒数、是否已有 Blender 整段动画。
//   node tools/list_hand_shots.mjs [s03]
import fs from 'node:fs';
import {scenes} from '../game/story/index.js';
import {cueLines} from '../game/js/world/street_direction.js';
import {storyBeats} from '../game/js/world/story_beats.js';
const scores=JSON.parse(fs.readFileSync('game/assets/voice/en-GB/index.json','utf8'));
const takes=fs.existsSync('game/assets/anim/hands/takes.json')?JSON.parse(fs.readFileSync('game/assets/anim/hands/takes.json','utf8')):{};
function seconds([who,raw,m={}]){let h=2166136261;for(const c of who+'|'+raw)h=Math.imul(h^c.charCodeAt(0),16777619);
  return (scores[(h>>>0).toString(16).padStart(8,'0')]||0)/1000||m.duration||2.42;}
const want=process.argv[2]||'';
let n=0,done=0;
for(const s of scenes){
  if(!s.id.startsWith(want))continue;
  for(const [name,node] of Object.entries(s.nodes))cueLines(node).forEach((l,i)=>{
    const a=l?.[2]?.act;if(a?.shot!=='hands')return;
    n++;const t=takes[s.id+'/'+a.do];const has=!!t&&(!t.nodes||t.nodes.includes(name));if(has)done++;
    console.log([s.id,name,i,a.who,a.do,storyBeats[a.do]?.rig||'-',seconds(l).toFixed(2)+'s',has?'已做':'',String(l[1]).slice(0,40)].join('\t'));
  });
}
console.log(`共 ${n} 处，已有整段动画 ${done} 处`);
