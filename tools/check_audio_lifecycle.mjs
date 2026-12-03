import assert from 'node:assert/strict';
import * as state from '../game/js/state.js';
import {getConfig} from '../game/js/config.js';
import {audio} from '../game/js/audio/audio.js';

// Deterministic audio clock. In particular it can advance across a paused
// scheduler without waiting for a tab to be backgrounded by the OS.
const intervals=new Set(),sources=[];
let contexts=0,buffers=0,downloads=0;
globalThis.window=new EventTarget();
globalThis.document=Object.assign(new EventTarget(),{hidden:false,baseURI:'https://local.example/'});
globalThis.setInterval=fn=>{intervals.add(fn);return fn;};
globalThis.clearInterval=fn=>intervals.delete(fn);
globalThis.fetch=async()=>{downloads++;return {ok:true,arrayBuffer:async()=>new ArrayBuffer(16)};};
function parameter(){
  return {value:1,cancelScheduledValues(){},setValueAtTime(v){this.value=v;},
    setTargetAtTime(v){this.value=v;},linearRampToValueAtTime(){},exponentialRampToValueAtTime(){}};
}
function node(){
  return {gain:parameter(),frequency:parameter(),detune:parameter(),Q:parameter(),targets:new Set(),
    connect(to){this.targets.add(to);return to;},disconnect(){this.targets.clear();}};
}
function source(){
  const out=Object.assign(node(),{start(){this.started=true;},stop(){this.stopped=true;}});
  sources.push(out);return out;
}
window.AudioContext=class {
  constructor(){contexts++;this.sampleRate=8000;this.state='suspended';this.currentTime=0;this.destination=node();}
  createGain=node;createBiquadFilter=node;createConvolver=node;createWaveShaper=node;
  createBufferSource=source;createOscillator=source;
  createBuffer(channels,frames){
    buffers++;const data=Array.from({length:channels},()=>new Float32Array(frames));
    return {getChannelData:i=>data[i]};
  }
  decodeAudioData=async()=>({});
  suspend=async()=>{this.state='suspended';};
  resume=async()=>{this.state='running';};
};
function hide(value){document.hidden=value;document.dispatchEvent(new Event('visibilitychange'));}

state.init('audio-lifecycle-check');
getConfig().backgroundMusic=null;
state.setSetting('sound',false);
audio.init();
audio.playMusic('light');
audio.prepare();window.dispatchEvent(new Event('pointerdown'));
await audio.preloadVoice('line.mp3');
assert.deepEqual([contexts,buffers,downloads,sources.length,intervals.size],[0,0,0,0,0]);

audio.setEnabled(true);
assert.equal(contexts,1);assert.equal(buffers,2);assert.equal(intervals.size,2);
const previousMix=audio.master;
audio.play('static');
const speech=audio.speak('line.mp3');
audio.setEnabled(false);
await Promise.resolve();await Promise.resolve();
assert.equal(previousMix.targets.size,0);
assert.equal(audio.ctx.state,'suspended');assert.equal(intervals.size,0);
const quiet=sources.length;
audio.start();audio.prepare();audio.play('beep');audio.oarStroke(1);audio.thunder();audio.crash();
audio.playMusic('night');audio.speak('line.mp3');
assert.equal(sources.length,quiet);

audio.setEnabled(true);
assert.equal(audio.musicName,'night');assert.notEqual(audio.master,previousMix);
assert.equal(buffers,2);assert.equal(contexts,1);
const next=sources.length;
audio.burst(0,{len:.075,vel:.44});audio.voice(audio.sfx,0,76,{decay:.18});
assert.equal(sources.length-next,2);
hide(true);assert.equal(intervals.size,0);
audio.ctx.currentTime+=180;
const beforeResume=sources.length;
hide(false);assert.equal(intervals.size,2);
assert.ok(sources.length-beforeResume<20,'missed notes must not be scheduled together');
speech();

// Decoding speech can complete after a mute or after a different line starts.
audio.setChannelVolume('music',40);
audio.speak('new.mp3',{radio:true});
await new Promise(done=>setImmediate(done));
assert.ok(audio.voiceBus);
const spoken=sources.at(-1);assert.ok(spoken.started);
audio.setEnabled(false);assert.ok(spoken.stopped);
audio.setEnabled(true);
assert.equal(audio.music.gain.value,audio.channelGain('music'));
for(let i=0;i<3;i++){audio.setEnabled(false);audio.setEnabled(true);}
assert.deepEqual([contexts,buffers,intervals.size],[1,2,2]);
audio.setEnabled(false);
console.log('PASS saved mute, first gesture, stale effects, narration, volume, suspended sequencer and rapid toggles');
