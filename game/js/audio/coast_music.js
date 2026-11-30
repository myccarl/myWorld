// 自由漫游《潮间》：原创四四拍指弹与钢琴。每行是一小节。
// chord 的低音和两个内声部由右手分解，line 记主旋律的入拍、音高、时值。
const measures = [
  { chord: [50, 57, 64], line: [[1.5, 66, 1.25], [3.25, 69, .72]] },
  { chord: [43, 59, 66], line: [[.08, 71, 1.8], [2.72, 69, 1.05]] },
  { chord: [47, 57, 62], line: [[.52, 66, 1.65], [2.8, 64, .88]] },
  { chord: [45, 55, 61], line: [[.04, 61, 2.25]] },

  { chord: [42, 57, 62], line: [[1.15, 62, .68], [2.0, 64, 1.65]] },
  { chord: [40, 55, 62], line: [[.48, 67, 1.7], [3.12, 66, .75]] },
  { chord: [45, 55, 62], line: [[.03, 64, 2.0], [2.86, 61, .75]] },
  { chord: [50, 57, 66], line: [[.09, 62, 2.85]] },

  { chord: [47, 54, 62], line: [[1.44, 66, 1.28], [3.23, 69, .73]] },
  { chord: [43, 59, 66], line: [[.04, 71, 1.25], [1.8, 74, 1.15], [3.22, 71, .71]] },
  { chord: [42, 57, 62], line: [[.12, 69, 2.42]] },
  { chord: [45, 57, 61], line: [[1.54, 64, .85], [3.02, 66, .81]] },

  { chord: [40, 55, 62], line: [[.06, 67, 1.46], [2.37, 64, 1.08]] },
  { chord: [46, 55, 62], line: [[.47, 65, 2.06]] },
  { chord: [45, 57, 64], line: [[.12, 66, 1.56], [2.58, 64, .94]] },
  { chord: [50, 57, 66], line: [[.13, 62, 3.0]] },
];

// Excite the string's modes once per register. The upper modes decay faster
// than the fundamental, so each pluck softens naturally while it rings.
// Notes reuse these short mono buffers; no sample download or live oscillator bank.
const sampleRate = 22050;
const banks = new WeakMap();

function addMode(data, frequency, amplitude, decay, phase = 0) {
  const omega = 2 * Math.PI * frequency / sampleRate;
  const damping = Math.exp(-1 / (decay * sampleRate));
  const a = 2 * damping * Math.cos(omega), b = damping * damping;
  let previous = amplitude * Math.sin(phase - omega) / damping;
  let current = amplitude * Math.sin(phase);
  for (let i = 0; i < data.length; i++) {
    data[i] += current;
    const next = a * current - b * previous;
    previous = current;
    current = next;
  }
}

function sample(ctx, pitch, felt) {
  let bank = banks.get(ctx);
  if (!bank) { bank = new Map(); banks.set(ctx, bank); }
  const key = (felt ? 'p' : 'g') + pitch;
  if (bank.has(key)) return bank.get(key);

  const buffer = ctx.createBuffer(1, sampleRate * (felt ? 5 : 4), sampleRate);
  const data = buffer.getChannelData(0);
  const f = 440 * 2 ** ((pitch - 69) / 12);
  for (let h = 1; h <= (felt ? 7 : 10); h++) {
    const position = felt ? .14 : .29;
    const amplitude = Math.sin(Math.PI * position * h) / (Math.PI * position * h ** 1.48);
    const frequency = f * h * Math.sqrt(1 + (felt ? .00015 : .00003) * h * h);
    const decay = (felt ? 1.42 : .91) / (1 + .52 * (h - 1));
    addMode(data, frequency, amplitude * (felt ? .56 : .87), decay);
    if (felt) addMode(data, frequency * 1.0011, amplitude * .39, decay * .83, .24 * h);
  }
  if (!felt) {
    addMode(data, 108, .11, .060);
    addMode(data, 207, .13, .080, .69);
  }
  const attack = sampleRate * (felt ? .010 : .005);
  for (let i = 0; i < data.length; i++) {
    data[i] *= .77 * Math.min(1, i / attack, (data.length - i) / (sampleRate * .12));
  }
  bank.set(key, buffer);
  return buffer;
}

function note(a, t, midi, duration, velocity, felt = false) {
  const ctx = a.ctx, root = Math.round(midi / 5) * 5;
  const src = ctx.createBufferSource(), level = ctx.createGain();
  src.buffer = sample(ctx, root, felt);
  src.playbackRate.value = 2 ** ((midi - root) / 12);
  level.gain.setValueAtTime(velocity, t);
  level.gain.setTargetAtTime(0, t + duration, felt ? .20 : .12);
  src.connect(level).connect(a.music);
  src.onended = () => { src.disconnect(); level.disconnect(); };
  src.start(t);
  src.stop(t + duration + (felt ? 1.5 : .9));
}

export const coastArrangement = {
  bpm: 72,
  gain: .85,
  // Three measures of shoreline ambience after the cadence.
  beats: (measures.length + 3) * 4,
  play(a, t, beat, bar, ev, spb, cycle = 0) {
    const measure = measures[bar];
    if (!measure) return;
    const step = beat % 4, night = a.mood === 'night';
    const { chord, line } = measure;
    const cadence = bar % 8 === 7;
    // Each return keeps the tune; on alternate returns an answering phrase
    // passes to the softer piano and its fingerpicked accompaniment thins.
    const answer = cycle % 2 === 1 && bar >= 8 && bar < 12;
    if (step === 0) {
      note(a, t, chord[0], spb * 2.6, night ? .125 : .21);
      if (bar % 4 === 2 || cadence) note(a, t + .050, chord[1], spb * 2.5, .10);
    }
    if (step === 1 && !cadence) note(a, t + spb * (.12 + .025 * (bar % 3)), chord[2], spb * 1.7, night ? .075 : .13);
    if (step === 2 && !night && !answer && !cadence && bar % 4 !== 3) {
      note(a, t + spb * (bar % 2 ? .60 : .08), chord[1], spb * 1.45, .125);
    }
    if (step === 3 && !night && bar % 4 === 0) note(a, t + spb * .10, chord[2], spb * .63, .085);
    for (const [onset, midi, length] of line) {
      if (Math.floor(onset) !== step) continue;
      const felt = night || answer || bar % 8 >= 4;
      const velocity = (length > 1.4 ? .27 : .215) * (night ? .60 : 1);
      note(a, t + (onset - step) * spb, midi, length * spb, velocity, felt);
    }
  }
};
