// 状态与存档：flags、位置、一次性调查点、通关标记、设置。
// 所有 localStorage 读写都包在 try/catch 里；不可用时退回内存，游戏照常能玩（只是刷新后不保留）。

const VERSION = 1;
const SETTINGS_KEY = 'fengting:settings';
const DEFAULT_SETTINGS = { mode:'3d', textSpeed: 'normal', narration: 'auto', assist: false, shake: true, sound: true, musicVolume:100, ambVolume:100, sfxVolume:100 };

const memory = {};
// Storage may remain readable after a write fails (notably at quota).
// For that key the current page owns a newer snapshot, or a pending deletion.
const memoryOverrides = new Set();
let prefix = 'fengting:default';
let progress = freshProgress();
let meta = { completed: false };
let settings = { ...DEFAULT_SETTINGS };
let sessionMode;

function read(k) {
  if(memoryOverrides.has(k))return memory[k]??null;
  try {
    const raw = localStorage.getItem(k);
    return raw == null ? null : JSON.parse(raw);
  } catch {
    return memory[k] ?? null;
  }
}

function write(k, v) {
  memory[k] = v;
  try { localStorage.setItem(k, JSON.stringify(v)); memoryOverrides.delete(k); }
  catch { memoryOverrides.add(k); }
}

function remove(k) {
  delete memory[k];
  try { localStorage.removeItem(k); memoryOverrides.delete(k); }
  catch { memoryOverrides.add(k); }
}

function freshProgress() {
  return { v: VERSION, scene: null, node: null, stack: [], flags: {}, used: {} };
}

function saveProgress() { write(prefix + ':progress', progress); }

// 每份专属配置使用独立存档，同一台设备上打开不同链接互不干扰。
export function init(configKey) {
  prefix = 'fengting:' + (configKey || 'default');
  const p = read(prefix + ':progress');
  progress = p && p.v === VERSION && p.flags ? p : freshProgress();
  const m = read(prefix + ':meta');
  meta = { completed: !!(m && m.completed) };
  settings = { ...DEFAULT_SETTINGS, ...(read(SETTINGS_KEY) || {}) };
  sessionMode=undefined;
}

// ---- flags ----
export function getFlag(name) { return progress.flags[name]; }
// 返回这次从"假"变成"真"的 flag 名称（用于"笔记本 +1"之类的提示）。
export function setFlags(obj) {
  if (!obj) return [];
  const newlyOn = Object.keys(obj).filter((k) => !progress.flags[k] && obj[k]);
  Object.assign(progress.flags, obj);
  saveProgress();
  return newlyOn;
}
export function allFlags() { return { ...progress.flags }; }

// ---- 位置 ----
export function savePosition(scene, node, stack, mood) {
  progress.scene = scene;
  progress.node = node;
  progress.stack = [...(stack || [])];
  progress.mood = mood || null;
  saveProgress();
}
export function hasSave() { return !!(progress.scene && progress.node); }
// Direct playtests use a fresh local day, independent of the player's saved town.
const outing=typeof location==='undefined' ? null : new URLSearchParams(location.search).get('outing');
const previewPhase=({duskride:3,mobileride:2,oldstreetride:2,towpathride:2,yardboxing:2,harbourview:3,streetwalk:0,skyride:2,nightport:4,nightbeacon:4})[outing];
const transientDay=Number.isInteger(previewPhase);
export function loadRoamVitals() { return transientDay ? {phase:previewPhase} : read(prefix + ':vitals'); }
export function saveRoamVitals(vitals) { if(!transientDay)write(prefix + ':vitals', { ...vitals }); }
export function clearRoamVitals() { if(!transientDay)remove(prefix + ':vitals'); }
export function getPosition() {
  return { scene: progress.scene, node: progress.node, stack: [...(progress.stack || [])], mood: progress.mood || null };
}

// ---- 一次性调查点 ----
export function isUsed(sceneId, id) { return !!progress.used[sceneId + '/' + id]; }
export function markUsed(sceneId, id) {
  progress.used[sceneId + '/' + id] = true;
  saveProgress();
}

// ---- 新游戏 / 清空 ----
// 只清进度（flags、位置）；通关标记和设置保留，标题画面的"天亮版"是永久的。
export function newGame() {
  progress = freshProgress();
  saveProgress();
}
// End the chapter sequence without curing the player or undoing the hearing.
export function endRun() {
  const legacy = {};
  for (const key of ['lost_left_eye', 'facial_gunshot', 'brum_killed', 'brum_hero_hand', 'brum_published', 'brum_repaid', 'brum_elected']) {
    if (progress.flags[key]) legacy[key] = true;
  }
  progress = freshProgress();
  progress.flags = legacy;
  saveProgress();
}

export function clearProgress() {
  progress = freshProgress();
  remove(prefix + ':progress');
}

// ---- 通关 ----
export function isCompleted() { return meta.completed; }
export function setCompleted() {
  meta.completed = true;
  write(prefix + ':meta', meta);
}

// ---- 设置（所有链接共用） ----
export function getSetting(name) { return name==='mode' && sessionMode ? sessionMode : settings[name]; }
export function setSessionMode(mode) { sessionMode=mode; }
export function channelVolume(bus) {
  const value=settings[bus+'Volume'];
  return Number.isFinite(value) ? Math.max(0,Math.min(100,value)) : 100;
}
export function setSetting(name, value) {
  if(name==='mode')sessionMode=undefined;
  settings[name] = value;
  write(SETTINGS_KEY, settings);
}
