import { audio } from '../audio/audio.js';
import { getSetting } from '../state.js';
import { voiceOf } from '../voice.js';
import { WorkshopAction } from './workshop_action.js';

// A line owns input and audio. The scene owns the pose, including its last
// frame while a choice is up. Only the next line or reset releases that pose.
export function setupNarration({ world, player, cast, follow, ui, engine }) {
  const workshop = new WorkshopAction({ world, player, cast, follow });
  engine.addListener('line', () => workshop.leave());
  ui.onReset(() => workshop.leave());

  engine.setLinePerformer(async function performLine([who, text, meta = {}], node, scene, options) {
    if (meta.card) return ui.card(text);
    const clip = (meta.vo || !meta.act) && audio.canSpeak() && voiceOf(who, text);
    const seconds = clip ? clip.ms / 1000 : Infinity;
    const action = meta.act === 'staged'
      ? world.storyStage?.action(meta.duration, seconds)
      : meta.act && workshop.start(meta.act, seconds);
    // If a room failed to load, its action-only lines must still be readable.
    const needsText = clip ? getSetting('narration') === 'always' : !action || meta.vo;
    if (!needsText) {
      const result = await ui.perform({ clip, action });
      if (result === 'skip') action?.finish();
      if (result !== 'unavailable') return;
    }
    await ui.say(who, text, { ...options, action, silent: !needsText });
  });
  return workshop;
}

