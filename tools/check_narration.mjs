// node tools/check_narration.mjs [--all]    Node 24, no browser or API key
import assert from 'node:assert/strict';
import { existsSync, readFileSync, statSync } from 'node:fs';
import { scenes, meta } from '../game/story/index.js';
import demo from '../game/story/s00_demo.js';
import cast from '../game/story/cast.js';
import { storyBeats, stagedNode } from '../game/js/world/story_beats.js';
import { actionSeconds } from '../game/js/world/beat_clock.js';
import { lineId } from './voice/build_voices.mjs';
import { takes as early } from './voice/story_01_03_uk.mjs';
import { takes as middle } from './voice/story_04_06_uk.mjs';
import { takes as late } from './voice/story_07_09_uk.mjs';

const assets = new URL('../game/assets/', import.meta.url);
const map = readFileSync(new URL(meta.map+'.glb', assets));
assert.equal(map.readUInt32LE(0), 0x46546c67);
const anchors = new Set(JSON.parse(map.subarray(20,20+map.readUInt32LE(12))).nodes
  .map(n=>n.name).filter(name=>/^(npc|spawn|sit|hs)_/.test(name)));
const directory = new URL('voice/en-GB/',assets);
const manifest = new URL('index.json',directory);
const index = existsSync(manifest) ? JSON.parse(readFileSync(manifest)) : {};
const all = process.argv.includes('--all');
const audioIds = new Set(), ready = new Set();
let cards=0;

function* narration(value) {
  if (!value || typeof value!=='object') return;
  if (Array.isArray(value) && value[0]==='narr' && typeof value[1]==='string') {
    yield value;
    return;
  }
  for(const item of Object.values(value))yield* narration(item);
}

for(const scene of [demo,...scenes]) {
  const chapter=Number(scene.id.slice(1,3));
  const table=chapter<=3?early:chapter<=6?middle:late;
  const check=all || chapter===1 || chapter===5;
  const stats={total:0,act:0,vo:0,both:0,cut:0,card:0,recorded:0};
  for(const [key,node] of Object.entries(scene.nodes)){
    for(const [,text,m={}] of narration(node)){
      if(m.card)cards++;
      if(!check)continue;
      const where=scene.id+'/'+key+' '+text.slice(0,20);
      for(const field of ['vo','cut','card'])if(field in m)assert.equal(m[field],true,where+' '+field);
      const classes=['act','vo','cut','card'].filter(field=>field in m);
      assert.ok(classes.length===1 || classes.join('+')==='act+vo',where+' 分类错误 '+classes.join('+'));
      stats.total++;
      for(const field of classes)stats[field]++;
      if('act' in m){
        if(m.vo)stats.both++;
        const a=m.act;
        if(a==='staged'){
          assert.ok(stagedNode(scene,key),where+' 未接入房间演出');
          assert.ok(Number.isFinite(m.duration)&&m.duration>0,where+' 动作时长');
        }else{
          const inCast=id=>id==='player' || (Object.hasOwn(cast,id) && scene.cast?.[id]?.length);
          assert.ok(a && inCast(a.who),where+' 角色不在场');
          assert.ok(Object.hasOwn(actionSeconds,a.do) || Object.hasOwn(storyBeats,a.do),where+' 未实现动作 '+a.do);
          if(a.at)assert.ok(anchors.has(a.at),where+' 锚点 '+a.at);
          if(a.who!=='player')for(const entry of scene.cast[a.who]){
            if(entry.at)assert.ok(anchors.has(entry.at),where+' 站位 '+entry.at);
          }
          if(a.face)assert.ok(inCast(a.face)||anchors.has(a.face),where+' 朝向 '+a.face);
          if(a.shot)assert.ok(['hands','face','two','wide'].includes(a.shot)||anchors.has(a.shot),where+' 镜头');
          if(a.hold!=null)assert.ok(Number.isFinite(a.hold)&&a.hold>=0,where+' 停顿');
        }
      }
      if(m.vo){
        const id=lineId('narr',text),take=table[id];
        assert.ok(take?.[0]?.trim() && /[a-z]/i.test(take[0]) && take[1]?.trim(),where+' 缺英文或提示 '+id);
        assert.doesNotMatch(take[0],/[{}]/,where+' 英文占位符');
        audioIds.add(id);
        const file=new URL(id+'.mp3',directory);
        if(Number.isFinite(index[id])&&index[id]>0&&existsSync(file)&&statSync(file).size){
          if(m.act==='staged')assert.ok(Math.round(m.duration*1000)+600<=index[id],where+' 演出未留足 600 毫秒');
          ready.add(id);stats.recorded++;
        }
      }
    }
  }
  if(check)console.log(scene.id,stats);
}
assert.ok(cards<=15,'全剧时间地点卡超过 15 条');
console.log('PASS  cards='+cards+'  recorded='+ready.size+'/'+audioIds.size+'  missing='+(audioIds.size-ready.size));
