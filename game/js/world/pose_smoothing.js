// Last pass before a frame is drawn: no joint may jump.
// Stage code often switches a pose between branches (a new clip, a new
// reach target) from one frame to the next. Without a camera cut that
// reads as a pop. Detect a joint turning faster than a body can, hold the
// previous pose as an offset and let the offset fade (inertial blending).
// Every frame's own animation remains the target, so nothing accumulates.
import * as T from 'three';

const live = new Set();          // WeakRef<character>
const state = new WeakMap();     // character -> {bones, seen}
const SNAP = 8;                  // rad/s: faster than real motion at the joint
const MIN = .06;                 // rad: ignore small steps whatever the speed
const FADE = .085;               // s: time constant of the blend back
const ident = new T.Quaternion(), tmp = new T.Quaternion(), inv = new T.Quaternion();
const camPos = new T.Vector3(), camQ = new T.Quaternion(), pos = new T.Vector3(), q = new T.Quaternion();
const views = new WeakMap();      // scene -> {camera, p, q, time, frame}
let frame = 0;

export function trackPose(ch) { live.add(new WeakRef(ch)); }

// 手和道具由同一时间轴驱动时，只给人物补惯性会把接触点拖开。
// 标记只对当帧有效，切镜和跳过都无需清理角色上的开关。
const synced = new WeakMap();
export function keepBakedPose(ch) { synced.set(ch, frame); }

function topOf(o) { while (o.parent) o = o.parent; return o; }
function shown(o) { for (let a = o; a; a = a.parent) if (!a.visible) return false; return true; }

// Called by the renderer wrapper once per animation frame for each scene,
// with the first perspective camera that draws it.
function smooth(scene, camera) {
  const now = performance.now(), v = views.get(scene);
  const dt = v && v.frame === frame - 1 ? Math.min(.1, (now - v.time) / 1000) : 0;
  camera.getWorldPosition(camPos); camera.getWorldQuaternion(camQ);
  const cut = !v || v.camera !== camera || v.p.distanceTo(camPos) > .35 || v.q.angleTo(camQ) > .3;
  views.set(scene, { camera, p: camPos.clone(), q: camQ.clone(), time: now, frame });
  const fade = dt > 0 ? Math.exp(-dt / FADE) : 1;
  for (const ref of live) {
    const ch = ref.deref();
    if (!ch) { live.delete(ref); continue; }
    const root = ch.object;
    if (!root || topOf(root) !== scene) continue;
    if (synced.get(ch) === frame || !shown(root)) { state.delete(ch); continue; }
    let s = state.get(ch);
    const fresh = !s || s.seen !== frame - 1 || cut || !dt;
    if (!s) { s = { bones: new Map(), seen: frame }; state.set(ch, s); }
    s.seen = frame;
    if (!s.list) { s.list = []; root.traverse((o) => { if (o.isBone) s.list.push(o); }); }
    for (const bone of s.list) {
      let b = s.bones.get(bone);
      if (!b) { b = { out: bone.quaternion.clone(), off: new T.Quaternion(), on: false }; s.bones.set(bone, b); continue; }
      const target = bone.quaternion;
      // Nothing wrote this joint since our last output: leave it alone.
      if (target.equals(b.out)) { if (b.on) { b.on = false; b.off.identity(); } continue; }
      if (fresh) { b.on = false; b.off.identity(); b.out.copy(target); continue; }
      const step = target.angleTo(b.out);
      if (step > MIN && step / dt > SNAP) {
        // New offset: maps this frame's target back onto what was shown.
        b.off.copy(b.out).multiply(inv.copy(target).invert()); b.on = true;
      }
      if (b.on) {
        b.off.slerp(ident, 1 - fade);
        if (b.off.angleTo(ident) < .004) { b.on = false; b.off.identity(); }
        else target.premultiply(tmp.copy(b.off));
      }
      b.out.copy(target);
    }
  }
}

// Wrap WebGLRenderer.render so every stage, director and room is covered
// without each one calling in. Runs once per animation frame.
export function installPoseSmoothing(world) {
  if (new URLSearchParams(location.search).has('nosmooth')) return; // for side-by-side review
  const r = world.renderer, render = r.render.bind(r);
  r.render = function (scene, camera) {
    if (scene?.isScene && camera?.isPerspectiveCamera && views.get(scene)?.frame !== frame) {
      try { smooth(scene, camera); } catch (e) { console.warn('[pose smoothing]', e); }
    }
    return render(scene, camera);
  };
  const tick = world.tick.bind(world);
  world.tick = function (...a) { frame++; return tick(...a); };
}
