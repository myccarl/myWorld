import { voiceOf, voiceReady, playVoice } from '../voice.js';

const speakers = { '邮递员': '莫里斯', '他': 'hero' };

// Each encounter publishes a line once, when its action actually happens.
export class RoamSpeech {
  show(owner, label, text, now, seconds) {
    const previous = this.current;
    if (previous?.owner === owner && previous.text === text && previous.label === label &&
        (previous.waiting || previous.playing)) return;
    this.clear();
    const line = {
      owner, label, text, until: now + seconds,
      caption: label ? label + '：「' + text + '」' : text
    };
    this.current = line;
    if (!label) return;

    const who = speakers[label] || label;
    const start = clip => {
      if (this.current !== line) return;
      line.waiting = false;
      if (!clip) return;
      line.playing = true;
      line.stop = playVoice(clip, who, () => { line.playing = false; });
    };
    const clip = voiceOf(who, text);
    if (clip === undefined) {
      line.waiting = true;
      voiceReady().then(() => start(voiceOf(who, text)));
    } else start(clip);
  }

  caption(now) {
    const line = this.current;
    if (line && now >= line.until && !line.playing) this.clear();
    return this.current?.caption || '';
  }

  clear(owner) {
    const line = this.current;
    if (!line || (owner && line.owner !== owner)) return;
    this.current = null;
    line.stop?.();
  }
}
