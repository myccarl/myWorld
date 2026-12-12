import { audio } from '../audio/audio.js';
import { getSetting } from '../state.js';
import { voiceOf } from '../voice.js';
import { StoryCloseup } from './story_closeup.js';
import { storyBeats } from './story_beats.js';
import { beatClock } from './beat_clock.js';
import { WorkshopAction } from './workshop_action.js';

// A line owns input and audio. The scene owns the pose, including its last
// frame while a choice is up. Only the next line or reset releases that pose.
export function setupNarration(context) {
  const {world, ui, engine, storyMail, shopScenes, props} = context;
  const {player,cast,follow}=context;
  const workshop = new WorkshopAction({world,player,cast,follow});
  let detail, staged;
  function leave() {
    detail?.leave(); detail=null;
    staged=null;
    workshop.leave();
  }
  engine.addListener('line', leave);
  ui.onReset(leave);
  function stage(meta,seconds,node,scene) {
    if(world.storyStage)return world.storyStage.action(meta.duration,seconds);
    if(scene.id==='s01_dawn'||scene.id==='s05_warning')return null;
    const finish=()=>{
      if(storyMail.actor){storyMail.transferTime=3.1;storyMail.restore();storyMail.frame(0);}
      if(shopScenes.active){shopScenes.elapsed=meta.duration;shopScenes.restore();shopScenes.frame(0);}
      if(node.fx3d?.lid==='open'&&props.lid){props.lidOpen=1;props.lid.rotation.x=props.lidBase-1.7;}
    };
    return staged=beatClock(meta.duration,seconds,finish);
  }

  engine.setLinePerformer(async function performLine([who, text, meta = {}], node, scene, options) {
    if (meta.card) return ui.card(text);
    const clip = (meta.vo || !meta.act) && audio.canSpeak() && voiceOf(who, text);
    const seconds = clip ? clip.ms / 1000 : Infinity;
    let action;
    if(meta.act==='staged')action=stage(meta,seconds,node,scene);
    else if(meta.act && storyBeats[meta.act.do]){
      // A new shop node can start on a close-up before the next render.
      // Settle its blocking before saving the player's return position.
      if(shopScenes.active&&!shopScenes.stage)shopScenes.frame(0);
      detail=new StoryCloseup(context,meta.act,seconds);
      action=detail.clock;
    }else if(meta.act)action=workshop.start(meta.act,seconds);
    // If a room failed to load, its action-only lines must still be readable.
    const needsText = clip ? getSetting('narration') === 'always' : !action || meta.vo;
    try {
      if (!needsText) {
        const result = await ui.perform({ clip, action });
        if (result === 'skip') action?.finish();
        if (result !== 'unavailable') return;
      }
      await ui.say(who, text, { ...options, action, silent: !needsText });
    } finally {
      // A hub re-enables walking without a new line event. Release its insert
      // before roaming, and return control to the silence/notebook UI as well.
      if ((node.hub || node.system) && detail && detail.clock===action) leave();
    }
  });
  return {
    leave,
    restore(){detail?.restore();workshop.restore();},
    frame(dt){staged?.tick(dt);detail?.frame(dt);workshop.frame(dt);}
  };
}

