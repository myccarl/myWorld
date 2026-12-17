import { audio } from '../audio/audio.js';
import { getSetting } from '../state.js';
import { voiceOf } from '../voice.js';
import { StoryCloseup } from './story_closeup.js';
import { storyBeats } from './story_beats.js';
import { beatClock } from './beat_clock.js';
import { WorkshopAction } from './workshop_action.js';
import { handTakes } from './hand_take.js';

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
  // 片头字幕期间就取动作，避免第一句先闪一下旧镜头。导演在此时还可能指向上一场。
  engine.addListener('scene', scene=>handTakes.prepare(scene,cast));
  engine.addListener('line',(line,node,scene)=>{
    leave();
    // Two spoken lines continue the preceding hand action. They do not
    // enter the narration handler and must keep the original speech UI.
    const d=world.storyDirector;
    if(scene.id==='s02_town'&&d.key==='fish1'&&node.say?.indexOf(line)===2){
      d.finish();insert({who:'fisherman',do:'net',shot:'hands'},3.2);
    }
    if(scene.id==='s03_workbench'&&d.key==='clerk'&&line[0]==='me'&&node.choices?.some(c=>c.goto==='clerk_deal'&&c.text.includes(line[1]))){
      d.finish();insert({who:'hero',do:'glance',release:true},2.4);
    }
  });
  ui.onReset(leave);
  function stage(meta,seconds,node,scene) {
    if(world.storyStage)return world.storyStage.action(meta.duration,seconds);
    if(node.fx3d?.lid==='open')return insert({who:'hero',do:'openBox'},seconds);
    if(scene.id==='s01_dawn'||scene.id==='s05_warning')return null;
    const finish=()=>{
      if(storyMail.actor){storyMail.transferTime=3.1;storyMail.restore();storyMail.frame(0);}
      if(shopScenes.active){
        // A skip leaves the ledger in the drawer and the chair by the counter.
        shopScenes.elapsed=shopScenes.id==='shop'&&shopScenes.idx===0?4.08:meta.duration;
        shopScenes.restore();shopScenes.frame(0);
      }
      if(node.fx3d?.lid==='open'&&props.lid){props.lidOpen=1;props.lid.rotation.x=props.lidBase-1.7;}
    };
    return staged=beatClock(meta.duration,seconds,finish);
  }

  function insert(act,seconds) {
    handTakes.prepare(world.storyDirector?.scene,cast);
    // The first insert can precede the first frame of the shop.
    if(shopScenes.active&&!shopScenes.stage)shopScenes.frame(0);
    if(act.do==='tea'&&shopScenes.active){const take=shopScenes.teaAction(seconds);if(take)return take;}
    // 修理间的写字、摊手和递物原由 WorkshopAction 播放。保留它作为缺件、异骨架时的回退。
    if(!storyBeats[act.do]&&!handTakes.get(act.do,context))return workshop.start(act,seconds);
    detail=new StoryCloseup(context,act,seconds);
    // 刚进一场时，Blender 做好的那段可能晚几十毫秒才加载完：头半秒里到了就换上（见 frame）
    const box={detail,act,seconds};
    detail.handle={tick:dt=>box.detail.clock.tick(dt),done:()=>box.detail.clock.done(),finish:()=>box.detail.clock.finish(),box};
    return detail.handle;
  }
  function upgrade(){
    if(!detail||detail.take||detail.elapsed>.5||!handTakes.get(detail.kind,context))return;
    const box=detail.handle?.box;if(!box)return;
    const handle=detail.handle,spent=detail.elapsed;
    detail.leave();
    detail=box.detail=new StoryCloseup(context,box.act,Math.max(.5,box.seconds-spent));
    detail.handle=handle;
  }
  engine.setLinePerformer(async function performLine([who, text, meta = {}], node, scene, options) {
    if (meta.card) return ui.card(text);
    const clip = (meta.vo || !meta.act) && audio.canSpeak() && voiceOf(who, text);
    const seconds = clip ? clip.ms / 1000 : Infinity;
    let action;
    if(world.storyDirector.sequence)action=world.storyDirector.sequence.action(seconds,meta);
    else if(meta.act==='staged')action=stage(meta,seconds,node,scene);
    else if(world.storyDirector.supplement&&handTakes.get(world.storyDirector.supplement.do,context))
      action=insert(world.storyDirector.supplement,seconds);
    else if(meta.act)action=insert(meta.act,seconds);
    else if(world.storyDirector.supplement)action=insert(world.storyDirector.supplement,seconds);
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
      if ((node.hub || node.system) && detail && detail.handle===action) leave();
    }
  });
  return {
    leave,insert,
    get cue(){return detail?.kind||workshop.act?.do;},
    seek(seconds){
      if(workshop.act){workshop.restore();workshop.time=seconds;workshop.frame(0);return true;}
      if(!detail)return false;
      detail.restore();detail.elapsed=Math.min(seconds,detail.duration);
      detail.shot=null;detail.frame(0);
      return true;
    },
    get attention(){return detail?.table?detail.root:null;},
    restore(){detail?.restore();workshop.restore();},
    owns(ch){return !!detail?.owns(ch);},
    late(){detail?.poseTake();detail?.clearForeground();},
    frame(dt){upgrade();staged?.tick(dt);detail?.frame(dt);workshop.frame(dt);}
  };
}

