// 界面：文本框、选项、调查点、背景色调、场景标题过场、暂停菜单、标题画面。

import * as state from './state.js';
import { fill, speakerName } from './config.js';
import { voiceOf, voiceReady, playVoice } from './voice.js';
import { audio } from './audio/audio.js';

const $ = (sel) => document.querySelector(sel);
const SPEEDS = { slow: 60, normal: 32, fast: 14, instant: 0 };
const SPEED_LABELS = { slow: '慢', normal: '中', fast: '快', instant: '瞬间' };
const SPEED_ORDER = ['slow', 'normal', 'fast', 'instant'];
const DARK_MOODS = new Set(['dusk', 'storm', 'night']);

let currentLine=null;
let frontBg = 'A';
let callbacks = {};
let refreshMenu;

const wait = (ms) => new Promise((r) => setTimeout(r, ms));

export function init(cb) {
  callbacks = cb || {};
  $('#app').addEventListener('click', onTap);
  $('#skipVoice').onclick=e=>{e.stopPropagation();if(!isMenuOpen())currentLine?.skip();};
  $('#hud3d')?.addEventListener('click',e=>{if(currentLine?.waitingGesture())onTap(e);});
  document.addEventListener('visibilitychange',syncLinePause);
  document.addEventListener('keydown', (e) => {
    if (e.key === 'Escape') { isMenuOpen() ? closeMenu() : openMenu(); return; }
    if ((e.key === ' ' || e.key === 'Enter') && !isMenuOpen() && !isTitleOpen()) {
      if (e.target.closest && e.target.closest('button')) return;
      e.preventDefault();
      onTap();
    }
  });
  $('#pauseBtn').addEventListener('click', (e) => { e.stopPropagation(); openMenu(); });
  $('#notebookBtn').addEventListener('click', async (e) => {
    e.stopPropagation();
    const nb = await import('./systems/notebook.js');
    nb.view();
  });
  buildMenu();
}

// ---------- 笔记本按钮与提示 ----------
export function setNotebookVisible(visible) {
  $('#notebookBtn').hidden = !visible;
}

let toastTimer = null;
export function toast(text) {
  const t = $('#toast');
  t.textContent = text;
  t.classList.remove('show');
  void t.offsetWidth;
  t.classList.add('show');
  clearTimeout(toastTimer);
  toastTimer = setTimeout(() => t.classList.remove('show'), 1800);
}

function onTap(e) {
  if(document.hidden||isMenuOpen()||(e&&e.target.closest('button, .menu, .title-screen, .notebook')))return;
  currentLine?.tap();
}

function syncLinePause(){
  const paused=document.hidden||isMenuOpen();
  audio.setVoicePaused(paused);
  if(!paused)currentLine?.check();
}

// 清掉所有等待中的输入（回到标题、切换场景时）。
const resetHooks = [];
export function onReset(fn) { resetHooks.push(fn); }
export function reset() {
  resetHooks.forEach((fn) => fn());
  currentLine?.cancel();
  clearChoices();
  document.querySelectorAll('.notebook, .storm, .quickdraw, .silence, .bside, .letter, .credits').forEach((n) => n.remove());
}

// ---------- 背景 ----------
export function getMood() { return $('#app').dataset.mood || null; }

export function setMood(mood) {
  const app = $('#app');
  if (app.dataset.mood === mood) return;
  app.dataset.mood = mood;
  app.dataset.tone = DARK_MOODS.has(mood) ? 'dark' : 'light';
  const cur = $('#bg' + frontBg);
  frontBg = frontBg === 'A' ? 'B' : 'A';
  const next = $('#bg' + frontBg);
  next.className = 'bg mood-' + mood;
  void next.offsetWidth; // 让透明度过渡生效
  next.classList.add('show');
  cur.classList.remove('show');
}

// ---------- 文本 ----------
export function hideText() {
  $('#textbox').hidden = true;
  currentLine?.cancel();
  audio.stopVoice();
}

// 有人说话时通知（3D 模式：镜头转向说话的人）
const sayHooks = [];
export function onSay(fn) { sayHooks.push(fn); }

export function say(who, rawText, { waitTap = true, action, silent = false } = {}) {
  currentLine?.cancel();
  // 文字模式从未播放旁白。新增录音不应改变打字速度、点击或等待时间。
  const voice = silent || (who === 'narr' && state.getSetting('mode') === 'text') ? null : voiceOf(who, rawText);
  const listen=audio.canSpeak()&&voice!==null;
  const firstGesture=!audio.unlocked&&audio.enabled()&&voice!==null;
  sayHooks.forEach((fn) => fn(who,listen&&voice ? voice.ms/1000 : null));
  const text = fill(rawText);
  const name = speakerName(who);
  const box = $('#textbox');
  const nameEl = $('#speaker');
  const textEl = $('#text');

  clearChoices();
  box.hidden = false;
  box.dataset.who = who === 'narr' ? 'narr' : who === 'me' ? 'me' : 'other';
  nameEl.textContent = name;
  nameEl.hidden = !name;
  textEl.textContent = '';
  box.classList.remove('done');

  return new Promise((resolve) => {
    const chars = [...text];
    let delay = SPEEDS[state.getSetting('textSpeed')] ?? SPEEDS.normal;
    if(listen&&voice&&delay&&chars.length)delay=Math.max(14,Math.min(110,voice.ms*.85/chars.length));
    let sound=listen?(voice?'voiced':'index'):firstGesture?'gesture':'silent',written=false,timer=null,i=0;
    const reveal=()=>{
      written=true;clearInterval(timer);textEl.textContent=text;
      box.classList.toggle('done',waitTap&&sound==='silent');
    };
    let pending = 0, tail = 0, last;
    const finish=(skip=false)=>{
      if(currentLine!==line)return;
      if(skip) action?.finish();
      else if(tail > 0 || (action && !action.done())) {
        if(!pending) pending=requestAnimationFrame(now=>{
          pending=0;
          if(last && !document.hidden && !isMenuOpen()) tail-=Math.min(100,now-last);
          last=now;
          line.check();
        });
        return;
      }
      line.cancel();resolve();
    };
    const line={
      cancel(){currentLine=null;cancelAnimationFrame(pending);clearInterval(timer);$('#skipVoice').hidden=true;audio.stopVoice();},
      skip(){if(sound==='voiced'){reveal();finish(true);}},
      waitingGesture(){return sound==='gesture';},
      check(){
        if(document.hidden||isMenuOpen())return;
        if(sound==='ended'){reveal();finish();}
        else if(sound==='silent'&&written&&!waitTap)finish();
      },
      tap(){
        if(sound==='gesture'){
          // A direct link can arrive before the browser has a trusted input.
          // Unlock the current line before interpreting reading gestures.
          sound='activating';reveal();
          const unlocked=audio.activateSpeech();
          Promise.all([unlocked,voiceReady()]).then(([ok])=>startSpeech(ok&&voiceOf(who,rawText)));
          return;
        }
        if(['voiced','activating','index'].includes(sound)){reveal();return;}
        if(written){reveal();finish(true);}
        else{reveal();line.check();}
      }
    };
    currentLine=line;
    const startSpeech=clip=>{
      if(currentLine!==line)return;
      if(!clip||!audio.canSpeak()){
        sound='silent';line.check();return;
      }
      sound='voiced';
      $('#skipVoice').hidden=false;
      playVoice(clip,who,reason=>{
        if(currentLine!==line)return;
        sound=reason==='ended'?'ended':'silent';
        if(who==='narr' && sound==='ended'){
          if(action && !action.done())action.finish();
          tail=400;
        }
        $('#skipVoice').hidden=true;
        if(written)reveal();
        line.check();
      });
    };
    if(listen){
      if(voice)startSpeech(voice);
      else voiceReady().then(()=>startSpeech(voiceOf(who,rawText)));
    }else if(firstGesture&&voice===undefined){
      voiceReady().then(()=>{
        if(currentLine===line&&sound==='gesture'&&!voiceOf(who,rawText)){sound='silent';line.check();}
      });
    }
    if(!delay||!chars.length){reveal();line.check();return;}
    timer=setInterval(()=>{
      if(document.hidden||isMenuOpen())return;
      textEl.textContent=chars.slice(0,++i).join('');
      if(i>=chars.length){reveal();line.check();}
    },delay);
  });
}

// 无字幕演出与对白共用输入、暂停和清理。按钮暂移出隐藏的字幕框。
export function perform({ clip, action, title }) {
  hideText();
  clearChoices();
  const skip = $('#skipVoice');
  $('#app').append(skip);
  skip.hidden = false;
  return new Promise(resolve => {
    let raf, stop, elapsed = 0, last = performance.now(), tail = clip ? null : 0;
    const finish = result => {
      if (currentLine !== line) return;
      currentLine = null;
      cancelAnimationFrame(raf);
      stop?.();
      title?.remove();
      skip.hidden = true;
      $('#textbox').append(skip);
      resolve(result);
    };
    const line = {
      waitingGesture: () => false,
      check() { last = performance.now(); },
      tap() { finish('skip'); },
      skip() { finish('skip'); },
      cancel() { finish('cancel'); }
    };
    currentLine = line;
    function frame(now) {
      const dt = Math.min(.1, Math.max(0, now - last) / 1000);
      last = now;
      if (!document.hidden && !isMenuOpen() && !audio.voicePaused) {
        elapsed += dt;
        if (tail !== null) tail = Math.max(0, tail - dt);
        if (title) title.style.opacity = Math.min(1, elapsed / .45, (2.6 - elapsed) / .55);
        if (tail === 0 && (!title || elapsed >= 2.6) && (!action || action.done())) {
          finish('ended');
          return;
        }
      }
      raf = requestAnimationFrame(frame);
    }
    raf = requestAnimationFrame(frame);
    if (clip) stop = playVoice(clip, 'narr', reason => {
      if (currentLine !== line) return;
      if (reason === 'ended') {
        if (action && !action.done()) action.finish();
        tail = .4;
      } else finish('unavailable');
    });
  });
}

export function card(text) {
  const title = document.createElement('div');
  title.className = 'story-card';
  title.textContent = fill(text);
  $('#app').append(title);
  return perform({ title });
}

// ---------- 选项与调查点 ----------
function clearChoices() {
  const wrap = $('#choices');
  if (wrap) wrap.replaceChildren();
}

function makeButton(text, cls) {
  const b = document.createElement('button');
  b.type = 'button';
  b.className = cls;
  b.textContent = text;
  return b;
}

// 3D 模式会注册一个选择器：hub 节点交给 3D 世界（自由行走、靠近交互、走进区域），
// 返回 null 时仍用下面的普通按钮。
let chooser = null;
export function setChooser(fn) { chooser = fn; }

// 外部（3D 世界的触摸层）点一下 = 点了屏幕
export function advance() { onTap(); }

// 文本框里当前显示的文字（3D 自由行走时，把 hub 的提示放到屏幕上方）
export function currentText() { return $('#text').textContent; }

// "现在想做的事"（hub 节点的 goal）：笔记本顶部和 3D 自由行走的提示里会显示
let goal = null;
export function setGoal(text) { goal = text || null; }
export function getGoal() { return goal; }

// 返回 { kind: 'choice' | 'hotspot', index }
export function choose(choices, hotspots, info = {}) {
  if (chooser) {
    const p = chooser(choices, hotspots, info);
    if (p) return p;
  }
  return new Promise((resolve) => {
    const wrap = $('#choices');
    wrap.replaceChildren();
    $('#textbox').classList.remove('done');

    const pick = (kind, index) => (e) => {
      e.stopPropagation();
      clearChoices();
      resolve({ kind, index });
    };

    choices.forEach((c, i) => {
      const b = makeButton(fill(c.text), 'choice');
      b.style.animationDelay = `${i * 60}ms`;
      b.addEventListener('click', pick('choice', i));
      wrap.append(b);
    });

    if (hotspots.length) {
      const label = document.createElement('div');
      label.className = 'hs-label';
      label.textContent = '调查';
      wrap.append(label);
      hotspots.forEach((h, i) => {
        const b = makeButton(fill(h.label), 'hotspot');
        b.style.animationDelay = `${(choices.length + i) * 60}ms`;
        b.addEventListener('click', pick('hotspot', i));
        wrap.append(b);
      });
    }
    // 选项多到需要滚动时，从最上面开始显示（主线选项排在前面）
    $('#stage').scrollTop = 0;
  });
}

// ---------- 场景标题过场 ----------
export async function sceneTitle(text) {
  const c = $('#curtain');
  c.textContent = fill(text);
  c.classList.add('show');
  await wait(2000);
  c.classList.remove('show');
  await wait(700);
}

// ---------- 暂停菜单 ----------
function isMenuOpen() { return !$('#menu').hidden; }
function isTitleOpen() { return !$('#title').hidden; }

// 需要点两次才生效的危险按钮
function armed(button, label, confirmLabel, action) {
  let timer = null;
  button.textContent = label;
  button.onclick = (e) => {
    e.stopPropagation();
    if (button.dataset.armed) {
      clearTimeout(timer);
      delete button.dataset.armed;
      button.textContent = label;
      action();
      return;
    }
    button.dataset.armed = '1';
    button.textContent = confirmLabel;
    timer = setTimeout(() => {
      delete button.dataset.armed;
      button.textContent = label;
    }, 3000);
  };
}

// 画质：存在 fengting:quality（world.js 读取）。不存 = 按设备自动选。
// 切换后在关闭菜单时重新载入页面，新画质才生效（进度按场景节点保存，回到标题点「继续」即可）。
const QUALITY_KEY='fengting:quality';
const QUALITY_ORDER=['', 'high', 'medium', 'low'];
const QUALITY_LABELS={'':'自动', high:'高', medium:'中', low:'低'};
const readQuality=()=>{try{return localStorage.getItem(QUALITY_KEY)||'';}catch{return '';}};
let bootQuality=null; // 在 buildMenu 时读取：main.js 先处理网址里的 ?quality=

function buildMenu() {
  bootQuality=readQuality();
  const speed = $('#menuSpeed');
  const narration = $('#menuNarration');
  const assist = $('#menuAssist');
  const mode = $('#menuMode');
  const shake = $('#menuShake');
  const sound = $('#menuSound');
  const quality = $('#menuQuality');
  for (const slider of document.querySelectorAll('#menuMix [data-volume]')) {
    const bus=slider.dataset.volume, output=slider.nextElementSibling;
    slider.value=state.channelVolume(bus);
    const display=()=>{
      output.value=slider.value+'%';
      slider.setAttribute('aria-valuetext',output.value);
    };
    display();
    slider.oninput=()=>{
      callbacks.onVolume?.(bus,slider.valueAsNumber);
      display();
    };
  }
  const refresh = () => {
    narration.hidden = state.getSetting('mode') !== '3d';
    narration.textContent = '旁白字幕：' + (state.getSetting('narration') === 'always' ? '总是显示' : '自动');
    speed.textContent = `文字速度：${SPEED_LABELS[state.getSetting('textSpeed')] || '中'}`;
    assist.textContent = `辅助模式：${state.getSetting('assist') ? '开' : '关'}`;
    mode.textContent = `画面模式 · ${state.getSetting('mode') === '3d' ? '3D 场景' : '文字'}`;
    shake.textContent = `镜头晃动：${state.getSetting('shake') === false ? '关' : '开'}`;
    shake.hidden = state.getSetting('mode') !== '3d';
    sound.textContent = `声音：${state.getSetting('sound') === false ? '关' : '开'}`;
    const q=readQuality();
    quality.textContent = `画质：${QUALITY_LABELS[q]??'自动'}`+(q!==bootQuality?'（关闭菜单后重新载入）':'');
    quality.hidden = state.getSetting('mode') !== '3d';
  };
  refreshMenu=refresh;
  sound.onclick = (e) => {
    e.stopPropagation();
    const on = state.getSetting('sound') === false;
    state.setSetting('sound', on);
    callbacks.onSound && callbacks.onSound(on);
    refresh();
  };
  quality.onclick = (e) => {
    e.stopPropagation();
    const next=QUALITY_ORDER[(QUALITY_ORDER.indexOf(readQuality())+1)%QUALITY_ORDER.length];
    try{ next ? localStorage.setItem(QUALITY_KEY,next) : localStorage.removeItem(QUALITY_KEY); }catch{ /* 忽略 */ }
    refresh();
  };
  shake.onclick = (e) => {
    e.stopPropagation();
    state.setSetting('shake', state.getSetting('shake') === false);
    refresh();
  };
  mode.onclick = (e) => {
    e.stopPropagation();
    state.setSetting('mode', state.getSetting('mode') === '3d' ? 'text' : '3d');
    refresh();
    callbacks.onModeChange && callbacks.onModeChange();
  };
  narration.onclick = (e) => {
    e.stopPropagation();
    state.setSetting('narration', state.getSetting('narration') === 'always' ? 'auto' : 'always');
    refresh();
  };
  speed.onclick = (e) => {
    e.stopPropagation();
    const cur = SPEED_ORDER.indexOf(state.getSetting('textSpeed'));
    state.setSetting('textSpeed', SPEED_ORDER[(cur + 1) % SPEED_ORDER.length]);
    refresh();
  };
  assist.onclick = (e) => {
    e.stopPropagation();
    state.setSetting('assist', !state.getSetting('assist'));
    refresh();
  };
  $('#menuResume').onclick = (e) => { e.stopPropagation(); closeMenu(); };
  $('#menuTitle').onclick = (e) => { e.stopPropagation(); closeMenu(); callbacks.onTitle && callbacks.onTitle(); };
  armed($('#menuClear'), '清空存档', '再点一次确认清空', () => {
    closeMenu();
    callbacks.onClear && callbacks.onClear();
  });
  $('#menu').addEventListener('click', (e) => {
    e.stopPropagation();
    if (e.target.id === 'menu') closeMenu();
  });
  refresh();
}

export function openMenu() {
  if (isTitleOpen()) return;
  refreshMenu?.();
  const explore=$('#menuExplore'), action=callbacks.exploreMenu?.();
  explore.hidden=!action;
  if(action){explore.textContent=action.label;explore.onclick=()=>{closeMenu();action.run();};}
  $('#menu').hidden = false;
  syncLinePause();
  callbacks.onMenu?.(true);
  $('#menuResume').focus();
}
export function closeMenu() {
  if($('#menu').hidden)return;
  $('#menu').hidden=true;syncLinePause();callbacks.onMenu?.(false);
  if(bootQuality!==null&&readQuality()!==bootQuality)location.reload();
}

// ---------- 标题画面 ----------
export function showTitle({ title, subtitle, dawn, hasSave, onStart, onContinue, onLetter, onExplore }) {
  closeMenu();
  hideText();
  clearChoices();
  setMood(dawn ? 'daybreak' : 'night');

  const el = $('#title');
  el.classList.toggle('dawn', !!dawn);
  $('#titleName').textContent = fill(title);
  $('#titleSub').textContent = fill(subtitle);

  const btns = $('#titleButtons');
  btns.replaceChildren();
  const add = (text, cls, fn) => {
    const b = makeButton(text, cls);
    b.addEventListener('click', (e) => { e.stopPropagation(); fn(); });
    btns.append(b);
    return b;
  };

  if (hasSave) {
    add('继续', 'title-btn primary', onContinue);
    add('重新开始', 'title-btn', onStart);
  } else {
    add('开始', 'title-btn primary', onStart);
  }
  if (dawn) add('重读那封信', 'title-btn', onLetter);
  if (onExplore) add('自由漫游', 'title-btn', onExplore);

  el.hidden = false;
  $('#topbar').hidden = true;
}

export function hideTitle() {
  $('#title').hidden = true;
  $('#topbar').hidden = false;
}
