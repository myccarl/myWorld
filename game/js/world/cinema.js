// 剧情动画的画面层：上下黑边（宽银幕）和黑场。都在 3D 画面之上、字幕和按钮之下。
//   cinema.bars(true/false)  黑边进出（0.6 秒）
//   cinema.fade(0–1)         黑场浓度，由时间线每帧给（跳过 / 拖动时间都对得上）
let root, veil;
function mount() {
  if (root) return;
  root = document.createElement('div');
  root.id = 'cinema';
  root.innerHTML = '<i></i><i></i><b></b>';
  veil = root.querySelector('b');
  document.body.append(root);
}
export const cinema = {
  bars(on) { mount(); document.body.classList.toggle('cinema', !!on); },
  fade(v) { mount(); const o = Math.max(0, Math.min(1, v)); if (veil.style.opacity !== String(o)) veil.style.opacity = o; },
  clear() { if (!root) return; document.body.classList.remove('cinema'); veil.style.opacity = 0; }
};
