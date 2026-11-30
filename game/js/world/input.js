// 输入：手机虚拟摇杆 + 按钮 + 拖动转镜头；电脑 WASD / 方向键 + Shift 跑 + E 交互 + 鼠标拖动转镜头。
//
// 触屏：左半屏按下 = 摇杆（跟手出现）；右半屏拖动 = 转镜头；两只手可以同时操作（按 pointerId 区分）。
// 离屏幕左、右、下边缘 24px 以内开始的触摸会被忽略，避开系统手势区。
//
// 对外：input.move = {x, y}（-1..1，y 向前为正）、input.runAmount（0–1）、input.takeLook() → {dx, dy}

const EDGE = 24;
const STICK_RADIUS = 50;         // Full jogging / normal pedalling radius in CSS pixels.
const MOVE_START = 8, MOVE_STOP = 5;
const SPRINT_TRAVEL = 28;        // Additional forward travel for maximum effort.

function smoothRange(value, start, end) {
  const t = Math.max(0, Math.min(1, (value - start) / (end - start)));
  return t*t*(3-2*t);
}

// Independent vehicle axes keep a turn from changing the rider's throttle.
function driveAxis(pixels) {
  const travel = Math.abs(pixels) - 4;
  if (travel <= 0) return 0;
  return Math.sign(pixels) * Math.min(1, travel / (STICK_RADIUS - 4));
}

export class Input {
  constructor({ surface, stickBase, stickKnob, interactBtn, onInteract }) {
    this.move = { x: 0, y: 0 };
    this.drive = { throttle: 0, steer: 0 };
    this.runAmount = 0;
    this.look = { dx: 0, dy: 0 };
    this.onInteract = onInteract || (() => {});
    this.enabled = true;

    this.stick = { id: null, ox: 0, oy: 0, dx: 0, dy: 0, effort: 0, boost: 0 };
    this.lookId = null;
    this.lookLast = { x: 0, y: 0 };
    this.keys = new Set();

    this.el = { surface, stickBase, stickKnob, interactBtn };

    surface.addEventListener('pointerdown', (e) => this.down(e));
    window.addEventListener('pointermove', (e) => this.moveEvt(e));
    window.addEventListener('pointerup', (e) => this.up(e));
    window.addEventListener('pointercancel', (e) => this.up(e));
    surface.addEventListener('lostpointercapture', (e) => this.up(e));
    surface.addEventListener('contextmenu', (e) => e.preventDefault());

    // Browsers may omit click for the second finger while the first is on
    // the stick. Accept its release over the button once, including on iOS.
    this.secondaryActionId = null;
    let handledRelease = false;
    interactBtn.addEventListener('pointerdown', e => {
      e.preventDefault();
      e.stopPropagation();
      handledRelease = false;
      if (this.enabled && e.pointerType === 'touch' && !e.isPrimary) this.secondaryActionId = e.pointerId;
    });
    interactBtn.addEventListener('pointerup', e => {
      if (this.secondaryActionId !== e.pointerId) return;
      this.secondaryActionId = null;
      if (!this.enabled || !interactBtn.contains(document.elementFromPoint(e.clientX,e.clientY))) return;
      handledRelease = true;
      this.onInteract();
    });
    interactBtn.addEventListener('click', e => {
      e.stopPropagation();
      if (this.enabled && !(handledRelease && e.detail > 0)) this.onInteract();
    });

    window.addEventListener('keydown', (e) => {
      if (e.repeat) return;
      this.keys.add(e.code);
      if (e.code === 'KeyE' && this.enabled) this.onInteract();
    });
    window.addEventListener('keyup', (e) => this.keys.delete(e.code));
    const interrupt = () => { this.keys.clear(); this.reset(); };
    window.addEventListener('blur', interrupt);
    window.addEventListener('pagehide', interrupt);
    window.addEventListener('orientationchange', interrupt);
    window.screen?.orientation?.addEventListener('change', interrupt);
    document.addEventListener('visibilitychange', () => { if (document.hidden) interrupt(); });
  }

  get run() { return this.runAmount > 0; }

  reset() {
    this.secondaryActionId = null;
    this.stick.id = null;
    this.stick.dx = this.stick.dy = this.stick.effort = 0;
    this.lookId = null;
    this.stick.boost = this.runAmount = 0;
    this.move.x = this.move.y = this.look.dx = this.look.dy = 0;
    this.drive.throttle = this.drive.steer = 0;
    this.el.stickBase.style.removeProperty('--boost');
    this.el.stickBase.classList.remove('active');
    this.onReset?.();
  }

  down(e) {
    if (!this.enabled) return;
    const w = window.innerWidth;
    const h = window.innerHeight;
    if (e.pointerType === 'mouse') {
      // 电脑：任意位置拖动都是转镜头
      if (this.lookId !== null) return;
      this.el.surface.setPointerCapture(e.pointerId);
      this.lookId = e.pointerId;
      this.lookLast = { x: e.clientX, y: e.clientY };
      return;
    }
    if (e.clientX < EDGE || e.clientX > w - EDGE || e.clientY > h - EDGE) return;
    e.preventDefault();
    if (e.clientX < w / 2) {
      if (this.stick.id !== null) return;
      this.el.surface.setPointerCapture(e.pointerId);
      Object.assign(this.stick, {id:e.pointerId, ox:e.clientX, oy:e.clientY, dx:0, dy:0, effort:0, boost:0});
      const b = this.el.stickBase;
      b.style.left = `${e.clientX}px`;
      b.style.top = `${e.clientY}px`;
      b.classList.add('active');
      this.el.stickKnob.style.transform = 'translate(-50%, -50%)';
    } else if (this.lookId === null) {
      this.el.surface.setPointerCapture(e.pointerId);
      this.lookId = e.pointerId;
      this.lookLast = { x: e.clientX, y: e.clientY };
    }
  }

  moveEvt(e) {
    if (e.pointerId === this.stick.id) {
      const dx = e.clientX - this.stick.ox, dy = e.clientY - this.stick.oy;
      const distance = Math.hypot(dx, dy);
      const radius = Math.max(STICK_RADIUS, distance);
      const moving = distance >= ((this.stick.dx || this.stick.dy) ? MOVE_STOP : MOVE_START);
      this.stick.dx = moving ? dx : 0;
      this.stick.dy = moving ? dy : 0;
      // Only pushing farther forward adds effort. An arc at the same radius
      // retains effort already applied; pulling inward or turning back sheds it.
      const forwardShare = -dy / Math.max(1, distance);
      const turnWeight = smoothRange(forwardShare, .35, .70);
      const forwardEffort = smoothRange(-dy, STICK_RADIUS, STICK_RADIUS + SPRINT_TRAVEL);
      const radialEffort = smoothRange(distance, STICK_RADIUS, STICK_RADIUS + SPRINT_TRAVEL);
      this.stick.effort = turnWeight > 0 ? Math.max(forwardEffort, Math.min(this.stick.effort, radialEffort)) : 0;
      this.stick.boost = this.stick.effort * turnWeight;
      this.el.stickBase.style.setProperty('--boost', this.stick.boost.toFixed(2));
      const reach = STICK_RADIUS + this.stick.boost * 12;
      this.el.stickKnob.style.transform = `translate(calc(-50% + ${dx/radius*reach}px), calc(-50% + ${dy/radius*reach}px))`;
    } else if (e.pointerId === this.lookId) {
      this.look.dx += e.clientX - this.lookLast.x;
      this.look.dy += e.clientY - this.lookLast.y;
      this.lookLast = { x: e.clientX, y: e.clientY };
    }
  }

  up(e) {
    if (this.secondaryActionId === e.pointerId) this.secondaryActionId = null;
    if (e.pointerId === this.stick.id) {
      this.stick.id = null;
      this.stick.dx = this.stick.dy = this.stick.effort = this.stick.boost = 0;
      this.el.stickBase.style.removeProperty('--boost');
      this.el.stickBase.classList.remove('active');
    } else if (e.pointerId === this.lookId) {
      this.lookId = null;
    }
  }

  // 每帧调用：合并摇杆和键盘
  update() {
    const k = this.keys;
    const keyX = Number(k.has('KeyD') || k.has('ArrowRight')) - Number(k.has('KeyA') || k.has('ArrowLeft'));
    const keyY = Number(k.has('KeyW') || k.has('ArrowUp')) - Number(k.has('KeyS') || k.has('ArrowDown'));
    const {dx, dy} = this.stick;
    this.drive.steer = this.enabled ? keyX || driveAxis(dx) : 0;
    this.drive.throttle = this.enabled ? keyY || driveAxis(-dy) : 0;
    const radius = Math.max(STICK_RADIUS, Math.hypot(dx,dy));
    let x = dx / radius + keyX;
    let y = -dy / radius + keyY;
    const len = Math.hypot(x, y);
    if (len > 1) { x /= len; y /= len; }
    if ((keyX || keyY) && len < .12) { x = 0; y = 0; }
    this.move.x = this.enabled ? x : 0;
    this.move.y = this.enabled ? y : 0;
    const shift = k.has('ShiftLeft') || k.has('ShiftRight');
    this.runAmount = this.enabled ? Math.max(Number(shift), this.stick.boost) : 0;
  }

  takeLook() {
    const l = { ...this.look };
    this.look.dx = this.look.dy = 0;
    return this.enabled ? l : { dx: 0, dy: 0 };
  }
}
