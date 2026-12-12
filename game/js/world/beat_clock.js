// Time advances on rendered frames, so a slow phone or paused menu cannot
// silently consume a whole gesture. Short recordings compress only the motion.
export function beatClock(duration, seconds, finish, hold = .6) {
  const rate = Math.max(1, duration / Math.max(.1, seconds - hold));
  let elapsed = 0;
  return {
    tick(dt) { elapsed += dt; return dt * rate; },
    done: () => elapsed >= duration / rate + hold,
    finish() { elapsed = Infinity; finish(); }
  };
}

export const actionSeconds = Object.freeze({
  write: 2.45, palm: 2.65, talk: 1.8, give: 3.1, step: 1.85, carry: 1.55
});
