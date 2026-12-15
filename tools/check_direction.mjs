import assert from 'node:assert/strict';
import {scenes} from '../game/story/index.js';
import cast from '../game/story/cast.js';
import {directionFor,directions,directedLines} from '../game/js/world/street_direction.js';
import {storyBeats,stagedNode} from '../game/js/world/story_beats.js';
import {actionSeconds} from '../game/js/world/beat_clock.js';

const marks=new Set(('entrance argue boat reach call door point repair release worry pull run nod react away news bag thread '+
  'wide me close watch seat seated stand desk lamp chair cuffs bell knock shoe animal stroll oldStreet cap sill ledger').split(' '));
const hasRig=id=>!!(storyBeats[id]||actionSeconds[id]);
for(const scene of scenes.slice(1)){
  const script=directions[scene.id.slice(0,3)];
  for(const key of Object.keys(script))assert(scene.nodes[key],scene.id+'/'+key);
  let covered=0;
  for(const [key,n] of Object.entries(scene.nodes)){
    if(n.fx3d?.weigh)continue;
    const lines=directedLines(n),plan=directionFor(scene,key),name=scene.id+'/'+key;
    if(plan){
      assert(cast[plan.partner],name+' partner');
      assert.equal(plan.marks.length,lines.length,name);
    }
    function check([speaker,,meta],mark,where){
      if(meta?.card||meta?.cut)return;
      covered++;
      const act=meta?.act;
      if(act==='staged'){assert(stagedNode(scene,key),where);return;}
      if(act?.do){assert(hasRig(act.do),where);return;}
      if(mark?.startsWith('@')){
        assert.equal(speaker,'narr',where);assert(hasRig(mark.slice(1)),where);return;
      }
      if(mark&&mark!=='-'){assert(marks.has(mark)||cast[mark],where+' '+mark);return;}
      const mail=scene.id==='s02_town'&&['post_take','gletter1','gletter2'].includes(key);
      const tea=scene.id==='s02_town'&&key==='buy1'&&lines[2]?.[2]===meta;
      assert(mail||tea||n.system==='silence',where+' missing direction');
    }
    lines.forEach((l,i)=>check(l,plan?.marks[i],name+'/'+i));
    for(const l of n.backSay||[])check(l,null,name+'/back');
    if(n.system==='silence'){
      assert.equal(n.speech.length,4,name);
      for(const line of [n.intro,n.pauseLine,...n.speech,...n.after,...n.actions.flatMap(a=>a.say||[])])check(line,null,name+'/silence');
    }
  }
  console.log(scene.id,covered);
}
