import assert from 'node:assert/strict';
import { registerHooks } from 'node:module';
import { lines } from './voice/roam_uk.mjs';
import { audio } from '../game/js/audio/audio.js';

registerHooks({ resolve(id, context, next) {
  if (id === 'three') return { url: new URL('../game/vendor/three/three.module.min.js',import.meta.url).href, shortCircuit:true };
  if (id.startsWith('three/addons/')) return { url: new URL('../game/vendor/'+id,import.meta.url).href, shortCircuit:true };
  return next(id, context);
}});

// Let two different encounters fire before a slow phone has received its voice index.
let deliverIndex;
globalThis.fetch = () => new Promise(resolve => { deliverIndex = resolve; });
const { lineId, voiceReady } = await import('../game/js/voice.js');
const { RoamSpeech } = await import('../game/js/world/roam_speech.js');
const { FishingNet } = await import('../game/js/world/fishing_net.js');
const { StreetMail } = await import('../game/js/world/street_mail.js');
const { BeachKite } = await import('../game/js/world/beach_kite.js');
const { LighthouseEncounter } = await import('../game/js/world/lighthouse_encounter.js');
const { Vector3, Euler } = await import('three');
const speech = new RoamSpeech();
const actor = Type => Object.assign(Object.create(Type.prototype),{speech});
const net=actor(FishingNet), mail=actor(StreetMail), kite=actor(BeachKite), beacon=actor(LighthouseEncounter);
const played=[];
audio.speak=(url,{onFinish})=>{
  const recording={url, interrupted:false, end:()=>onFinish('ended')};
  played.push(recording);
  return ()=>{recording.interrupted=true;onFinish('stopped');};
};
const l={time:0,vitals:{lampFixedAt:null},follow:{},player:{position:new Vector3()}};
kite.stage='sky';kite.handle(l);
beacon.begin(l);
const catalogue=Object.fromEntries(lines.map(([who,text])=>[lineId(who,text),6500]));
assert.equal(Object.keys(catalogue).length,32);
deliverIndex({ok:true,json:async()=>catalogue});
await voiceReady();
function heard(who,text) {
  assert.equal(played.at(-1)?.url,'assets/voice/en-GB/'+lineId(who,text)+'.mp3');
}
assert.equal(played.length,1);
heard('hero','扶住灯罩，朝上。风一推它就歪，我腾一只手把扣子扣上。');
for(let i=0;i<180;i++) assert.ok(speech.caption(i/30));
assert.equal(played.length,1);
beacon.begin(l);assert.equal(played.length,1);
kite.stage='wind';kite.handle(l);
assert.equal(played[0].interrupted,true);
heard('内尔','你看那条尾巴，风都快把它抻直了！');
speech.clear(beacon);assert.ok(speech.caption(8));
kite.stage='repair';kite.handle(l);assert.equal(played.length,2);assert.equal(played[1].interrupted,true);
assert.equal(speech.caption(1),'他低着头，把两截线头叠在一起。');
assert.equal(speech.caption(8),'');

net.stage='remember';net.talk({day:1,netHelpedAt:0},0);
heard('老乔','昨天你拉的那头够平。今早吊袋子，它没再往一边滑。');
net.talk({day:3,netHelpedAt:0},0);heard('老乔','上回你拉的那头够平。今早吊袋子，它没再往一边滑。');
played.at(-1).end();assert.equal(speech.caption(7),'');
const postman={ch:{object:{position:new Vector3(),visible:true},heading:0},waitLeft:0};
Object.assign(mail,{cast:{actors:new Map([['postman',postman]]),gesture(){}}, pose:{bind(){},bones:{}},
  opened:{}, letter:{position:new Vector3(),rotation:new Euler()}});
Object.assign(l,{vitals:{letterDeliveredDay:null},ride:'bike',action:null});
const before=played.length;
for(let i=0;i<60;i++) mail.update(l);
assert.equal(played.length,before+1);
heard('莫里斯','哎，骑车的！顺路去杂货店吗？我这儿有封信。');

// Match every authored unquoted string, including the two relative-day variants.
for(const [who,text] of lines){
  speech.clear();
  if(who==='老乔')net.say(text,0);
  else if(who==='莫里斯'||who==='玛莎太太')mail.say(who==='莫里斯'?'邮递员':who,text,0);
  else if(who==='hero'&&text.includes('三个结'))kite.say('他',text,l);
  else if(who==='hero')beacon.say(l,text);
  else kite.say(who,text,l);
  heard(who,text);
}
speech.clear();assert.equal(played.at(-1).interrupted,true);assert.equal(speech.caption(0),'');
console.log('PASS 32 roam recordings, four encounter paths, delayed index, 60 invitation frames, active caption and exit');
