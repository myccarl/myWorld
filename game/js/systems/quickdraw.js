// 限时抉择（第 5 章秤房那一枪）。通过 { system: "quickdraw", ...参数 } 调用。
//
// 画面压暗，只剩一句话和两三个按钮，底下一条细线慢慢缩短。界面上不写秒数。
//   - 点了某个按钮 → 跳到 node[按钮.to]（例如 to: 'done_shoot' → node.done_shoot）。
//   - 时间到还没点 → 跳到 node.done（"你没动"也是一种选择）。
//   - 页面切到后台或打开暂停菜单时不计时；辅助模式下时间加倍。
//
// 参数：prompt:[说话人,文本]  actions:[{ id, text, to, if, ifNot }]  seconds（默认 3.5）

import * as state from '../state.js';
import { fill, speakerName } from '../config.js';

function el(tag, cls, text) {
  const e = document.createElement(tag);
  if (cls) e.className = cls;
  if (text != null) e.textContent = text;
  return e;
}

function isPaused() {
  const menu = document.querySelector('#menu');
  return document.hidden || (menu && !menu.hidden) || document.getElementById('graphicsStatus')?.hidden===false;
}

export async function run(node, ctx) {
  const total = (node.seconds || 3.5) * 1000 * (state.getSetting('assist') ? 2 : 1);
  const root = el('div', 'quickdraw');
  const line = el('div', 'qd-line');
  const actions = el('div', 'qd-actions');
  const bar = el('div', 'qd-bar');
  const fillBar = el('i');
  bar.append(fillBar);
  root.append(line, actions, bar);
  root.addEventListener('click', (e) => e.stopPropagation());
  document.querySelector('#app').append(root);

  if (node.prompt) {
    const [who, text] = node.prompt;
    const name = speakerName(who);
    if (name) line.append(el('b', null, name));
    line.append(el('span', null, fill(text)));
  }

  let last=performance.now();
  const resetClock=()=>{last=performance.now();};
  document.addEventListener('visibilitychange',resetClock);
  try {
    return await new Promise((resolve) => {
      let left = total;
      let raf = 0;
      const finish = (target) => { cancelAnimationFrame(raf); resolve(target); };
      for (const a of node.actions || []) {
        if (!ctx.check(a)) continue;
        const b = el('button', 'qd-btn', fill(a.text));
        b.type = 'button';
        b.addEventListener('click', () => finish(node[a.to]));
        actions.append(b);
      }
      const tick = (now) => {
        if(!root.isConnected){finish(null);return;}
        const dt = now - last;
        last = now;
        if (!isPaused()) left -= dt;
        fillBar.style.transform = `scaleX(${Math.max(0, left / total)})`;
        if (left <= 0) finish(node.done);
        else raf = requestAnimationFrame(tick);
      };
      raf = requestAnimationFrame(tick);
    });
  } finally {
    document.removeEventListener('visibilitychange',resetClock);
    root.remove();
  }
}
