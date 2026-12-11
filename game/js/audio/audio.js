// 声音（D11）：全部用 Web Audio 现场合成，不需要下载任何音频文件，文字模式和 3D 模式都生效。
//
//   环境声：海浪（一起一伏）、风（风暴时大）、雨（风暴）、白天偶尔的鸟叫；在屋里时外面的声音变闷。
//   音效：材质与步相驱动的足音、自行车链传动 / 棘轮 / 制动、信号箱的"滴"、收音机的"嗡——"、冰柜的"咔哒"、断断续续的广播、浪拍上来、雷声、风铃、敲键盘。
//   主旋律（原创）三个版本：light 轻快（上午的旧街）、night 钢琴慢版（深夜）、full 完整版（读信和片尾）。
//
// 自由漫游单独使用《潮间》（coast），夜间收掉部分伴奏。
//
// 剧情里怎么用：
//   场景：music: 'light' | 'night' | 'full'（不写 = 停）；indoor: true（文字模式下当作在屋里）
//   节点：sfx: 'beep' | 'hum' | 'click' | 'static' | 'typing'；music: 同上（进入节点时换音乐）
// 浏览器规定：要等玩家第一次点击 / 按键之后才能出声（iOS 尤其严格）。切到后台时自动暂停。
// 暂停菜单保留总开关，并可独立调音乐、环境和动作音效。
//
// 配置中的 backgroundMusic 可指定配乐录音的相对路径；长曲目通过媒体元素流式播放。

import * as state from '../state.js';
import { getConfig } from '../config.js';
import { coastArrangement } from './coast_music.js';
import { bicycleFoley } from './cycle_foley.js';

const VOL = { master: 0.85, music: 0.3, amb: 0.55, sfx: 0.7, voice: 1.0 };

// ---------- 主旋律（原创，G 大调，8 小节）----------
// [MIDI 音高 或 null（休止）, 拍数]
const THEME = [
  [71, 1], [74, 1], [76, 2], [74, 1], [71, 1], [69, 2],
  [67, 1], [69, 1], [71, 1], [74, 1], [71, 3], [null, 1],
  [71, 1], [74, 1], [76, 1], [79, 1], [76, 1], [74, 1], [71, 2],
  [69, 1], [71, 1], [67, 1], [64, 1], [67, 3], [null, 1]
];
// 每小节的和弦（根音 + 三和弦）：G D Em G C G D G
const CHORDS = [
  [43, [55, 59, 62]], [38, [54, 57, 62]], [40, [55, 59, 64]], [43, [55, 59, 62]],
  [36, [55, 60, 64]], [43, [55, 59, 62]], [38, [54, 57, 62]], [43, [55, 59, 67]]
];
const hz = (m) => 440 * Math.pow(2, (m - 69) / 12);

class AudioEngine {
  constructor() {
    this.voicePauses=new Set();
    this.ctx = null;
    this.unlocked = false;
    this.mood = 'day';
    this.indoorScene = false;
    this.indoor3d = null; // 3D 模式下由世界告诉我们在不在屋里
    this.wantMusic = null;
    this.musicName = null;
    this.seq = null;
    this.typing = false;
    this.chime = 0;
    this.t = 0;
    this.shorePresence = 1;
  }

  // ---------- 启动 ----------
  init() {
    const unlock = () => this.start();
    ['pointerdown', 'keydown', 'touchend'].forEach((ev) => window.addEventListener(ev, unlock, { passive: true }));
    document.addEventListener('visibilitychange', () => {
      if(!document.hidden&&this.unlocked&&this.enabled())this.start();
      else this.syncPlayback();
    });
    window.addEventListener('fengting:silence', (e) => { if (e.detail === 'pause') this.typing = false; });
  }

  enabled() { return state.getSetting('sound') !== false; }

  setEnabled(on) {
    state.setSetting('sound', on);
    if(on){this.start();return;}
    // Disconnect this mix permanently: a delayed radio burst, held musical
    // note or reverb tail must not play when the audio clock starts up again.
    if(this.master){
      this.master.disconnect();
      this.stopVoice();this.voiceBus=null;
      this.seq?.stop(0);this.seq=null;this.musicName=null;
      this.recordingNode?.disconnect();
      for(const bed of [this.sea,this.wind,this.rain])bed.src.stop();
      this.master=null;
    }
    this.syncPlayback();
  }

  setChannelVolume(bus, percent) {
    if (!['music','amb','sfx'].includes(bus) || !Number.isFinite(percent)) return;
    state.setSetting(bus+'Volume', Math.round(Math.max(0,Math.min(100,percent))));
    if (this.master) this[bus].gain.setTargetAtTime(this.channelGain(bus), this.ctx.currentTime, .028);
  }

  channelGain(bus) {
    return VOL[bus] * (state.channelVolume(bus)/100)**2;
  }

  start() {
    if(!this.enabled()||document.hidden)return;
    const first=!this.master||!this.unlocked;
    this.prepare(false);
    if (!this.master) return;
    this.unlocked=true;
    if(first)this.master.gain.value=VOL.master;
    this.syncPlayback();
  }

  syncPlayback(){
    const c=this.ctx;
    if(!c)return;
    const run=!!this.master&&this.unlocked&&this.enabled()&&!document.hidden;
    const changed=this.active!==run;
    this.active=run;
    if(run){
      if(changed||c.state==='suspended'||c.state==='interrupted')c.resume().catch(()=>{ /* retry on gesture */ });
      if(!this.timer)this.timer=setInterval(()=>this.tick(.1),100);
    }else{
      if(changed||c.state==='running')c.suspend().catch(()=>{ /* visibility can race activation */ });
      clearInterval(this.timer);this.timer=null;
    }
    if(run&&this.wantMusic!==this.musicName)this.playMusic(this.wantMusic);
    this.seq?.setActive(run);
    this.syncRecording();
    this.voiceHandle?.sync();
  }

  // Allocate the mixer and convolution buffers during the yard's loading
  // phase. Playback and media-element activation still require a real gesture.
  prepare(silent=true) {
    if(this.master||!this.enabled())return;
    if(!this.ctx){
      const AC=window.AudioContext||window.webkitAudioContext;
      if(!AC)return;
      try{this.ctx=new AC();}catch{return;}
    }
    const c = this.ctx;

    this.master = c.createGain();
    this.master.gain.value = 0;
    this.master.connect(c.destination);

    // 混响：用衰减的噪声做一个约 2.8 秒的房间
    this.reverb = c.createConvolver();
    this.reverb.buffer = this.roomImpulse??=this.impulse(2.8);
    this.reverbOut = c.createGain();
    this.reverbOut.gain.value = 0.5;
    this.reverb.connect(this.reverbOut).connect(this.master);

    this.music = c.createGain();
    this.music.gain.value = this.channelGain('music');
    this.music.connect(this.master);
    this.recordingNode?.connect(this.music);
    this.musicSend = c.createGain();
    this.musicSend.gain.value = 0.55;
    this.music.connect(this.musicSend).connect(this.reverb);

    this.sfx = c.createGain();
    this.sfx.gain.value = this.channelGain('sfx');
    this.sfx.connect(this.master);
    const sfxSend = c.createGain();
    sfxSend.gain.value = 0.18;
    this.sfx.connect(sfxSend).connect(this.reverb);

    // 环境声：经过一个低通（在屋里时变闷）
    this.ambFilter = c.createBiquadFilter();
    this.ambFilter.type = 'lowpass';
    this.ambFilter.frequency.value = 16000;
    this.amb = c.createGain();
    this.amb.gain.value = this.channelGain('amb');
    this.ambFilter.connect(this.amb).connect(this.master);

    this.noise ??= this.noiseBuffer(3);
    const branch = (type, freq, q) => {
      const src = c.createBufferSource();
      src.buffer = this.noise;
      src.loop = true;
      src.start(0, Math.random() * 2.5);
      const f = c.createBiquadFilter();
      f.type = type;
      f.frequency.value = freq;
      f.Q.value = q;
      const g = c.createGain();
      g.gain.value = 0;
      src.connect(f).connect(g).connect(this.ambFilter);
      return { src, f, g };
    };
    this.sea = branch('lowpass', 520, 0.7);
    this.wind = branch('bandpass', 600, 0.8);
    this.rain = branch('highpass', 2200, 0.5);

    if(silent)this.syncPlayback();
  }

  // ---------- 台词配音（js/voice.js）----------
  // 解码好的语音缓存（url → Promise<AudioBuffer>）
  preloadVoice(url) {
    if(!this.ctx||!this.enabled())return Promise.resolve(null);
    const cache=this.voiceCache??=new Map();
    let pending=cache.get(url);
    if(pending)cache.delete(url);
    else{
      const controller=new AbortController();
      const timer=setTimeout(()=>controller.abort(),10000);
      pending=fetch(url,{signal:controller.signal}).then((r) => {
        if (!r.ok) throw new Error(url + ' ' + r.status);
        return r.arrayBuffer();
      }).then((buf) => {
        if(this.enabled())return this.ctx.decodeAudioData(buf);
        if(cache.get(url)===pending)cache.delete(url);
        return null;
      }).catch((e) => {
        if(cache.get(url)===pending)cache.delete(url);
        throw e;
      }).finally(()=>clearTimeout(timer));
    }
    cache.set(url,pending);
    if(cache.size>8)cache.delete(cache.keys().next().value);
    return pending;
  }

  canSpeak(){return !!this.active&&this.ctx?.state==='running'&&this.enabled();}

  async activateSpeech(){
    this.start();
    if(this.canSpeak()||!this.ctx||!this.enabled())return this.canSpeak();
    // Some browsers settle resume() after the click handler returns, and
    // some deny it entirely. In either case the subtitle stays actionable.
    let timer;
    try{
      await Promise.race([this.ctx.resume(),new Promise(done=>{timer=setTimeout(done,1200);})]);
    }catch{ /* A denied activation remains a readable, tappable line. */ }
    finally{clearTimeout(timer);}
    return this.canSpeak();
  }

  setVoicePaused(paused, owner='ui'){
    if(paused)this.voicePauses.add(owner);
    else this.voicePauses.delete(owner);
    this.voicePaused=this.voicePauses.size>0;
    this.voiceHandle?.sync();
  }

  // Only the source's natural end advances dialogue. Pausing a one-shot
  // Web Audio source requires restarting it at its saved audio-clock offset.
  speak(url, { radio = false,onFinish } = {}) {
    this.stopVoice();
    if(!this.canSpeak()){onFinish?.('unavailable');return ()=>{};}
    const c = this.ctx;
    let source=null,buffer=null,offset=0,started=0,finished=false;
    const filters=[];
    const detach=()=>{
      if(!source)return;
      source.onended=null;
      try{source.stop();}catch{ /* It may already have ended. */ }
      source.disconnect();source=null;
      for(const f of filters)f.disconnect();
      filters.length=0;this.duck(false);
    };
    const finish=reason=>{
      if(finished)return;
      finished=true;clearTimeout(timeout);detach();
      if(this.voiceHandle===handle)this.voiceHandle=null;
      onFinish?.(reason);
    };
    const sync=()=>{
      if(finished||!buffer)return;
      if(this.voicePaused||!this.active||document.hidden){
        if(source){offset+=Math.max(0,c.currentTime-started);detach();}
        return;
      }
      if(source)return;
      if(offset>=buffer.duration){finish('ended');return;}
      try{begin();}catch{finish('unavailable');}
    };
    // Sample a short window of the decoded dialogue only; room sound and music
    // must never animate a face. No analyser node or per-frame allocation.
    let pcm=null;
    const opening=()=>{
      if(!source||!buffer)return 0;
      pcm??=buffer.getChannelData(0);
      const at=Math.floor((offset+c.currentTime-started)*buffer.sampleRate);
      const end=Math.min(at+Math.round(buffer.sampleRate*.024),pcm.length);
      if(at<0||at>=end)return 0;
      let power=0,count=0;
      for(let i=at;i<end;i+=8){power+=pcm[i]*pcm[i];count++;}
      return Math.min(1,Math.max(0,(Math.sqrt(power/count)-.004)*6.5));
    };
    const handle={stop:()=>finish('stopped'),sync,opening};
    const timeout=setTimeout(()=>finish('unavailable'),12000);
    this.voiceHandle = handle;
    const begin=()=>{
      if (!this.voiceBus) {
        this.voiceBus = c.createGain();
        this.voiceBus.gain.value = VOL.voice ?? 1.0;
        this.voiceBus.connect(this.master);
      }
      source=c.createBufferSource();source.buffer=buffer;
      let node=source;
      if (radio) {
        // 小喇叭：只留中频，再稍微削一点顶
        const hp = c.createBiquadFilter(); hp.type = 'highpass'; hp.frequency.value = 500;
        const lp = c.createBiquadFilter(); lp.type = 'lowpass'; lp.frequency.value = 3000;
        const shaper = c.createWaveShaper();
        const curve = new Float32Array(256);
        for (let i = 0; i < 256; i++) { const x = i / 128 - 1; curve[i] = Math.tanh(x * 2.2) / Math.tanh(2.2); }
        shaper.curve = curve;
        node.connect(hp); hp.connect(lp); lp.connect(shaper); node = shaper;
        filters.push(hp,lp,shaper);
      }
      node.connect(this.voiceBus);
      const playing=source;
      source.onended=()=>{if(source===playing)finish('ended');};
      this.duck(true);
      started=c.currentTime;source.start(0,offset);
    };
    this.preloadVoice(url).then(decoded=>{
      if(finished)return;
      if(!decoded){finish('unavailable');return;}
      clearTimeout(timeout);buffer=decoded;sync();
    }).catch(()=>finish('unavailable'));
    return handle.stop;
  }

  stopVoice() { this.voiceHandle?.stop(); }

  // 说话时音乐降到 45%
  duck(on) {
    if (!this.music) return;
    this.music.gain.setTargetAtTime(this.channelGain('music') * (on ? 0.45 : 1), this.ctx.currentTime, on ? 0.08 : 0.4);
  }

  noiseBuffer(sec) {
    const c = this.ctx;
    const b = c.createBuffer(1, c.sampleRate * sec, c.sampleRate);
    const d = b.getChannelData(0);
    for (let i = 0; i < d.length; i++) d[i] = Math.random() * 2 - 1;
    return b;
  }

  impulse(sec) {
    const c = this.ctx;
    const n = Math.floor(c.sampleRate * sec);
    const b = c.createBuffer(2, n, c.sampleRate);
    for (let ch = 0; ch < 2; ch++) {
      const d = b.getChannelData(ch);
      for (let i = 0; i < n; i++) d[i] = (Math.random() * 2 - 1) * Math.pow(1 - i / n, 3.2);
    }
    return b;
  }

  // ---------- 剧情事件 ----------
  onScene(scene, mood) {
    this.indoorScene = !!(scene && scene.indoor);
    this.typing = false;
    if (mood) this.mood = mood;
    this.playMusic(scene && scene.music ? scene.music : null);
  }

  setMood(m) { this.mood = m; }
  setIndoor3d(v) { this.indoor3d = v; }
  setChime(level) { this.chime = level; }
  setShoreDistance(metres) {
    if (metres == null) { this.shorePresence = 1; return; }
    const d = Math.max(0, metres - 3) / 17;
    this.shorePresence = 1 / (1 + d * d);
  }

  onNode(node) {
    if (node.music !== undefined) this.playMusic(node.music);
    if (node.sfx === 'pistolReport' && document.body?.classList.contains('weigh-room')) return;
    if (node.sfx === 'pistolReport' && state.getFlag('facial_gunshot')) return;
    if (node.sfx) this.play(node.sfx);
  }

  indoor() { return this.indoor3d != null ? this.indoor3d : this.indoorScene; }

  // ---------- 每 0.1 秒：环境声的起伏 ----------
  tick(dt) {
    if (!this.active || this.ctx.state !== 'running') return;
    const c = this.ctx;
    const now = c.currentTime;
    this.t += dt;
    const m = this.mood;
    const storm = m === 'storm' ? 1 : 0;
    const inside = this.indoor();

    // 海浪：大约 7 秒一个起伏，带点随机
    const wave = 0.5 + 0.5 * Math.sin(this.t * 0.9 + Math.sin(this.t * 0.23) * 1.5);
    const seaBase = storm ? 0.95 : m === 'night' ? 0.32 : 0.42;
    // Surf has a low distant bed, then gains presence and brightness near the
    // beach. Smooth both values when riding, entering the cabin or travelling.
    const shore = this.musicName === 'coast' ? this.shorePresence : 1;
    this.sea.g.gain.setTargetAtTime(seaBase * (.29 + .71 * shore) * (.45 + .55 * wave), now, .4);
    this.sea.f.frequency.setTargetAtTime((380 + 420 * wave + storm * 300) * (.70 + .30 * shore), now, .4);

    const windBase = storm ? 0.75 : m === 'dusk' ? 0.28 : 0.12;
    this.wind.g.gain.setTargetAtTime(windBase * (0.6 + 0.4 * Math.sin(this.t * 0.31)), now, 0.6);
    this.wind.f.frequency.setTargetAtTime(500 + 350 * Math.sin(this.t * 0.17), now, 0.8);

    this.rain.g.gain.setTargetAtTime(storm ? 0.4 : 0, now, 1.2);
    this.ambFilter.frequency.setTargetAtTime(inside ? 700 : 16000, now, 0.3);

    // 白天在外面：偶尔的鸟叫
    if (!inside && ['dawn', 'day', 'noon', 'afternoon', 'daybreak'].includes(m) && Math.random() < dt / 6) this.chirp();
    // 风铃（3D：离杂货店越近越响）
    if (this.chime > 0.02 && Math.random() < dt * (0.6 + storm)) this.tinkle(this.chime);
    // 文字模式的风暴：偶尔打雷（3D 模式由闪电触发）
    if (storm && this.indoor3d == null && Math.random() < dt / 14) this.thunder();
    // 深夜他在敲键盘
    if (this.typing && Math.random() < dt * 7) this.key();
  }

  // ---------- 音乐 ----------
  syncRecording() {
    const track=this.recording;
    if (!track) return;
    if (!this.wantMusic || !this.active) {
      if (!track.paused||this.pendingPlay)track.pause();
      this.pendingPlay=null;
      return;
    }
    if (track.paused && !this.pendingPlay) {
      const pending=track.play().catch(error=>{
        // Mobile browsers may require the next tap after returning from another app.
        if (error.name!=='NotAllowedError' && error.name!=='AbortError') this.recordingFailed(track);
      }).finally(()=>{if(this.pendingPlay===pending)this.pendingPlay=null;});
      this.pendingPlay=pending;
    }
  }

  recordingFailed(track) {
    if (this.recording!==track) return;
    this.unavailableRecording=track.src;
    this.recording=null;
    this.musicName=null;
    this.recordingNode.disconnect();
    this.recordingNode=null;
    track.pause();track.removeAttribute('src');track.load();
    this.playMusic(this.wantMusic,true);
  }

  playMusic(name, force) {
    this.wantMusic = name;
    if (!this.active) return;
    const path=getConfig().backgroundMusic;
    if (name && path && !this.recording) {
      const url=new URL(path,document.baseURI).href;
      if (url!==this.unavailableRecording) {
        const track=new Audio();
        track.loop=true;track.preload='none';track.src=url;
        this.recording=track;
        this.recordingNode=this.ctx.createMediaElementSource(track);
        this.recordingNode.connect(this.music);
        track.addEventListener('error',()=>this.recordingFailed(track),{once:true});
      }
    }
    if (this.recording) {
      if (this.seq) { this.seq.stop(.2);this.seq=null; }
      this.musicName=name;
      this.syncRecording();
      return;
    }
    if (name === this.musicName && !force) return;
    this.musicName = name;
    const old = this.seq;
    if (old) old.stop(2.5);
    this.seq = name ? new Sequencer(this, name) : null;
  }

  // ---------- 乐器 ----------
  voice(dest, t, f, { type = 'sine', vel = 0.4, attack = 0.005, decay = 1, partials = null, cutoff = 0 } = {}) {
    const c = this.ctx;
    const g = c.createGain();
    g.gain.setValueAtTime(0.0001, t);
    g.gain.exponentialRampToValueAtTime(vel, t + attack);
    g.gain.exponentialRampToValueAtTime(0.0001, t + attack + decay);
    let out = g;
    if (cutoff) {
      const lp = c.createBiquadFilter();
      lp.type = 'lowpass';
      lp.frequency.value = cutoff;
      g.connect(lp);
      out = lp;
    }
    out.connect(dest);
    for (const [mult, amp, wave] of partials || [[1, 1, type]]) {
      const o = c.createOscillator();
      o.type = wave || 'sine';
      o.frequency.value = f * mult;
      const pg = c.createGain();
      pg.gain.value = amp;
      o.connect(pg).connect(g);
      o.start(t);
      o.stop(t + attack + decay + 0.05);
    }
  }

  marimba(t, m, vel = 0.32) {
    this.voice(this.music, t, hz(m), { vel, decay: 0.9, partials: [[1, 1], [4, 0.12], [10, 0.03]] });
  }

  piano(t, m, vel = 0.3, len = 2.4) {
    const f = hz(m);
    this.voice(this.music, t, f, { vel, attack: 0.006, decay: len * Math.pow(440 / f, 0.25), cutoff: 2600, partials: [[1, 1, 'triangle'], [2, 0.42], [3, 0.16], [4, 0.07]] });
  }

  bass(t, m, vel = 0.22) {
    this.voice(this.music, t, hz(m), { vel, decay: 1.1, cutoff: 600, partials: [[1, 1, 'triangle'], [2, 0.25]] });
  }

  pad(t, notes, len, vel = 0.05) {
    const c = this.ctx;
    for (const m of notes) {
      for (const det of [-6, 6]) {
        const o = c.createOscillator();
        o.type = 'sawtooth';
        o.frequency.value = hz(m);
        o.detune.value = det;
        const lp = c.createBiquadFilter();
        lp.type = 'lowpass';
        lp.frequency.value = 900;
        const g = c.createGain();
        g.gain.setValueAtTime(0.0001, t);
        g.gain.linearRampToValueAtTime(vel, t + 1.2);
        g.gain.setValueAtTime(vel, t + Math.max(1.3, len - 1.2));
        g.gain.linearRampToValueAtTime(0.0001, t + len + 0.4);
        o.connect(lp).connect(g).connect(this.music);
        o.start(t);
        o.stop(t + len + 0.5);
      }
    }
  }

  // ---------- 音效 ----------
  play(name) {
    if (name === 'typing') { this.typing = true; return; }
    if (name === 'typing_off') { this.typing = false; return; }
    if (!this.active) return;
    const fn = this[name + 'Sfx'];
    if (fn) fn.call(this);
  }

  burst(t, { len = 0.08, type = 'bandpass', freq = 800, q = 1, vel = 0.3, dest = this.sfx, attack = 0.002 } = {}) {
    const c = this.ctx;
    const src = c.createBufferSource();
    src.buffer = this.noise;
    const f = c.createBiquadFilter();
    f.type = type;
    f.frequency.value = freq;
    f.Q.value = q;
    const g = c.createGain();
    g.gain.setValueAtTime(0.0001, t);
    g.gain.exponentialRampToValueAtTime(vel, t + attack);
    g.gain.exponentialRampToValueAtTime(0.0001, t + attack + len);
    src.connect(f).connect(g).connect(dest);
    src.onended=()=>{src.disconnect();f.disconnect();g.disconnect();};
    src.start(t, Math.random() * 2);
    src.stop(t + attack + len + 0.05);
    return f;
  }

  bicycleMotion(dt,travel,along,crank,crankDelta,brake) {
    if(this.active)bicycleFoley(this,dt,travel,along,crank,crankDelta,brake);
  }

  oarStroke(effort) {
    if (!this.active || this.ctx.state !== 'running' || effort < .12) return;
    const load = Math.min(1, effort), t = this.ctx.currentTime + .01;
    // Catch: a short, rounded low splash. The following higher swish carries
    // the pull, with a shorter and softer sweep on a light steering stroke.
    const catchSound = this.burst(t, {type:'lowpass', freq:680+460*load, q:.55,
      attack:.009, len:.12+.10*load, vel:.12+.16*load});
    catchSound.frequency.setValueAtTime(680+460*load,t);
    catchSound.frequency.exponentialRampToValueAtTime(330,t+.14);
    this.burst(t+.055,{freq:1330+440*load,q:.68,attack:.035,len:.11+.18*load,vel:.039+.095*load});
  }

  beepSfx() { // 信号箱"滴"
    const t = this.ctx.currentTime + 0.02;
    this.voice(this.sfx, t, 1760, { vel: 0.18, decay: 0.14 });
  }

  humSfx() { // 收音机"嗡——"
    const c = this.ctx;
    const t = c.currentTime + 0.02;
    const g = c.createGain();
    g.gain.setValueAtTime(0.0001, t);
    g.gain.linearRampToValueAtTime(0.16, t + 0.5);
    g.gain.setValueAtTime(0.16, t + 1.4);
    g.gain.linearRampToValueAtTime(0.0001, t + 2.3);
    const lp = c.createBiquadFilter();
    lp.type = 'lowpass';
    lp.frequency.value = 420;
    g.connect(lp).connect(this.sfx);
    for (const f of [110, 110.7, 220.4]) {
      const o = c.createOscillator();
      o.type = 'sawtooth';
      o.frequency.value = f;
      o.connect(g);
      o.start(t);
      o.stop(t + 2.4);
    }
  }

  clickSfx() { this.burst(this.ctx.currentTime + 0.01, { len: 0.03, freq: 2400, q: 2, vel: 0.25 }); }

  pistolReportSfx() {
    if (!this.enabled() || this.ctx.state !== 'running') return;
    const t = this.ctx.currentTime + .012;
    this.burst(t, { type:'lowpass', freq:2400, len:.075, vel:.34 });
    this.voice(this.sfx, t, 94, { attack:.003, decay:.16, vel:.19 });
    this.burst(t + .08, { type:'lowpass', freq:760, len:.23, vel:.069 });
  }

  staticSfx() { // 断断续续的广播
    const t = this.ctx.currentTime + 0.02;
    for (let i = 0; i < 9; i++) this.burst(t + i * 0.22 + Math.random() * 0.1, { len: 0.12 + Math.random() * 0.15, freq: 1400, q: 0.8, vel: 0.12 + Math.random() * 0.08 });
  }

  step(material = '', effort = .3, landing = false) {
    if (!this.active || this.ctx.state !== 'running') return;
    const t=this.ctx.currentTime+.008;
    const pressure=(.65+.48*effort)*(landing?1.3:1), variation=.94+Math.random()*.12;
    // Thin grit, heel knock, soft soil and wooden hollows have distinct attacks.
    if (/wood|timber|driftwood/i.test(material)) {
      this.voice(this.sfx,t,155*variation,{vel:.20*pressure,attack:.003,decay:.18,partials:[[1,1],[2.7,.21]]});
      this.burst(t+.012,{freq:780*variation,q:1.4,len:.075,vel:.18*pressure});
    } else if (/sand|shingle/i.test(material)) {
      this.burst(t,{type:'lowpass',freq:430,q:.5,len:.095,attack:.013,vel:.22*pressure});
      this.burst(t+.023,{freq:1800*variation,q:.7,len:.145,attack:.024,vel:.16*pressure});
    } else if (/grass|moss|field/i.test(material)) {
      this.burst(t,{type:'lowpass',freq:310*variation,q:.62,len:.085,attack:.01,vel:.24*pressure});
      this.burst(t+.034,{freq:2850*variation,q:1.1,len:.068,attack:.014,vel:.073*pressure});
    } else if (/stone|pav(e|ing)|sett|brick|concrete|asphalt|plaster/i.test(material)) {
      this.burst(t,{freq:1680*variation,q:1.2,len:.036,vel:.26*pressure});
      this.voice(this.sfx,t+.004,105*variation,{vel:.23*pressure,attack:.003,decay:.081});
      this.burst(t+.048,{freq:860,q:.95,len:.037,vel:.085*pressure});
    } else {
      this.burst(t,{type:'lowpass',freq:430*variation,q:.7,len:.09,vel:.25*pressure});
      this.burst(t+.018,{freq:1090,q:.75,len:.08,vel:.080*pressure});
    }
  }

  thunder() {
    if (!this.active || this.ctx.state !== 'running') return;
    const t = this.ctx.currentTime;
    this.burst(t, { len: 3.4, type: 'lowpass', freq: 160, q: 0.7, vel: 0.85, attack: 0.08, dest:this.ambFilter });
    this.burst(t + 0.3, { len: 2.2, type: 'lowpass', freq: 90, q: 0.7, vel: 0.6, attack: 0.3, dest:this.ambFilter });
  }

  crash() { // 浪拍上来
    if (!this.active || this.ctx.state !== 'running') return;
    const t = this.ctx.currentTime;
    const f = this.burst(t, { len: 1.4, type: 'lowpass', freq: 3200, q: 0.6, vel: 0.7, attack: 0.06, dest:this.ambFilter });
    f.frequency.setValueAtTime(3200, t);
    f.frequency.exponentialRampToValueAtTime(380, t + 1.3);
  }

  chirp() {
    const c = this.ctx;
    const t = c.currentTime + Math.random() * 0.2;
    const n = 2 + Math.floor(Math.random() * 3);
    for (let i = 0; i < n; i++) {
      const o = c.createOscillator();
      const g = c.createGain();
      const s = t + i * 0.11;
      const f0 = 2600 + Math.random() * 900;
      o.frequency.setValueAtTime(f0, s);
      o.frequency.exponentialRampToValueAtTime(f0 * 1.35, s + 0.06);
      g.gain.setValueAtTime(0.0001, s);
      g.gain.exponentialRampToValueAtTime(0.035, s + 0.01);
      g.gain.exponentialRampToValueAtTime(0.0001, s + 0.08);
      o.connect(g).connect(this.ambFilter);
      o.start(s);
      o.stop(s + 0.1);
    }
  }

  tinkle(level) {
    const notes = [88, 91, 93, 95, 98]; // 高音区的五声音阶
    const t = this.ctx.currentTime;
    const n = 1 + Math.floor(Math.random() * 3);
    for (let i = 0; i < n; i++) {
      const m = notes[Math.floor(Math.random() * notes.length)];
      this.voice(this.ambFilter, t + i * 0.09, hz(m), { vel: 0.05 * level, decay: 1.8, partials: [[1, 1], [2.76, 0.4], [5.4, 0.15]] });
    }
  }

  key() {
    this.burst(this.ctx.currentTime, { len: 0.015, type: 'highpass', freq: 3200, q: 0.7, vel: 0.06 });
  }
}

// ---------- 音序器：按拍子提前安排音符，循环播放 ----------
const ARRANGE = {
  coast: coastArrangement,
  // 轻快：马林巴旋律 + 拨弦低音
  light: { bpm: 96, gain: 1, play(a, t, beat, bar, ev) {
    if (ev) a.marimba(t, ev[0], 0.3);
    if (beat % 2 === 0) a.bass(t, CHORDS[bar][0] + (beat % 4 === 2 ? 7 : 0), 0.18);
  } },
  // 钢琴慢版：低一个八度，每小节一个轻轻的和弦，留白多
  night: { bpm: 52, gain: 0.8, play(a, t, beat, bar, ev) {
    if (ev) a.piano(t, ev[0] - 12, 0.22, 3.2);
    if (beat % 4 === 0) { const ch = CHORDS[bar][1]; a.piano(t, ch[0] - 12, 0.08, 4); a.piano(t + 0.05, ch[2] - 12, 0.06, 4); }
  } },
  // 完整版：钢琴旋律 + 和弦铺底 + 低音 + 分解和弦
  full: { bpm: 70, gain: 1, play(a, t, beat, bar, ev, spb) {
    if (ev) a.piano(t, ev[0], 0.26, 2.6);
    if (beat % 4 === 0) { a.pad(t, CHORDS[bar][1], spb * 4, 0.035); a.bass(t, CHORDS[bar][0], 0.2); }
    const ch = CHORDS[bar][1];
    a.piano(t + spb * 0.5, ch[(beat + 1) % 3] - 12, 0.05, 1.2);
  } }
};

class Sequencer {
  constructor(audio, name) {
    this.a = audio;
    this.arr = ARRANGE[name];
    const c = audio.ctx;
    this.out = c.createGain();
    this.out.gain.setValueAtTime(0.0001, c.currentTime);
    this.out.gain.linearRampToValueAtTime(this.arr.gain, c.currentTime + 2.5);
    this.out.connect(audio.music);
    // 让乐器输出到这个序列自己的音量上（淡入淡出用）
    this.dest = this.out;
    this.spb = 60 / this.arr.bpm;
    // 把旋律展开成按拍的事件
    this.events = [];
    let beat = 0;
    for (const [m, len] of THEME) { this.events.push({ beat, ev: m == null ? null : [m, len] }); beat += len; }
    this.totalBeats = this.arr.beats ?? beat;
    this.nextBeat = 0;
    this.startT = c.currentTime + 0.2;
    this.setActive(true);
  }

  setActive(on){
    if(on && !this.timer){
      this.timer=setInterval(()=>this.schedule(),100);
      this.schedule();
    }else if(!on && this.timer){
      clearInterval(this.timer);this.timer=null;
    }
  }

  schedule() {
    const a = this.a;
    const c = a.ctx;
    const ahead = c.currentTime + 0.4;
    // OS interruption can leave the scheduler behind the audio clock.
    // Resume on the next beat rather than playing the missed notes at once.
    this.nextBeat=Math.max(this.nextBeat,Math.ceil((c.currentTime-this.startT-.03)/this.spb));
    const saved = a.music;
    a.music = this.dest; // 临时把乐器的输出指向本序列
    while (this.startT + this.nextBeat * this.spb < ahead) {
      const t = this.startT + this.nextBeat * this.spb;
      const inLoop = this.nextBeat % this.totalBeats;
      const bar = Math.floor(inLoop / 4);
      const hit = this.events.find((e) => e.beat === inLoop);
      this.arr.play(a, t, inLoop, bar, hit ? hit.ev : null, this.spb, Math.floor(this.nextBeat / this.totalBeats));
      this.nextBeat++;
    }
    a.music = saved;
  }

  stop(fade) {
    const c = this.a.ctx;
    this.setActive(false);
    if(!fade){this.out.disconnect();return;}
    this.out.gain.cancelScheduledValues(c.currentTime);
    this.out.gain.setValueAtTime(this.out.gain.value, c.currentTime);
    this.out.gain.linearRampToValueAtTime(0.0001, c.currentTime + fade);
    setTimeout(() => this.out.disconnect(), (fade + 4) * 1000);
  }
}

export const audio = new AudioEngine();
