// No external packages. Run with Node 24: node tools/check_greylock_story.mjs
// Replay production engine transitions and flag gating; replace the dialogue UI
// and the timed mini-games so every ending can be checked without a renderer.
import assert from 'node:assert/strict';
import { registerHooks } from 'node:module';
import { readFile } from 'node:fs/promises';
import { getFlag, newGame, init, hasSave, clearProgress, setFlags } from '../game/js/state.js';

let path, text, route, endReached, verifiedLetter;
// Gang decisions per route (chapters 1, 3, 4, 6, 7); anything not listed takes the first choice.
const picks={
  public:{'s01_dawn/collect':'struck','s03_workbench/clerk':'clerk_deal','s04_fix/lawson':'lawson_feint','s06_storm/barge':'barge_save','s07_station/reckon':'v_sign'},
  pay:{'s01_dawn/collect':'struck','s03_workbench/clerk':'clerk_press','s04_fix/lawson':'lawson_yes','s06_storm/barge':'barge_leave','s07_station/reckon':'v_kill'},
  seat:{'s01_dawn/collect':'paid','s03_workbench/clerk':'clerk_deal','s04_fix/lawson':'lawson_no','s06_storm/barge':'barge_save','s07_station/reckon':'v_police'}
};
globalThis.storyInput = {
  say(who, line) { assert.ok(!line.startsWith('[出错了'), line); text.push([who,line]); },
  choose(choices, hotspots, info) {
    const k=info.nodeId, scene=info.scene.id;
    let selected;
    if(scene==='s02_town'&&k==='hub'){
      selected=!getFlag('got_parts')?'shop':route==='seat'&&!getFlag('side_net')?'fish1':'leave';
    } else if(scene==='s02_town'&&(k==='shop'||k==='shop_menu')){
      selected=!getFlag('got_parts')?'buy1':route==='seat'&&!getFlag('brum_copy')?'copy_book':'@back';
    } else if(scene==='s03_workbench'&&k==='hub'){
      selected=!getFlag('clue_tide')?'tide':!getFlag('clue_wiring')?'wiring':'reason';
    } else if(scene==='s04_fix'&&k==='fix1')selected='fix2';
    else if(scene==='s05_warning'&&k==='n3')selected=route==='public'?'learn_rail':'learn_names';
    else if(scene==='s05_warning'&&k==='n4'){
      const ballot=choices.some(c=>c.goto==='prepare_seat');
      assert.equal(ballot,route==='seat','a second nomination needs both corroborating sources');
      selected='prepare_'+route;
    } else if(scene==='s06_storm'&&k==='n1')selected=route==='seat'?'jo_ferry':'w1';
    else if(scene==='s06_storm'&&k==='bridge')selected=route==='public'?'feel_the_rail':'h1';
    else if(scene==='s07_station'&&k==='n3')selected=route==='pay'?'dock_witness':'mirror_receipt';
    else if(picks[route]?.[scene+'/'+k])selected=picks[route][scene+'/'+k];
    else selected=choices[0]?.goto;
    const i=choices.findIndex(c=>c.goto===selected);
    if(i>=0)return {kind:'choice',index:i};
    const j=hotspots.findIndex(h=>h.goto===selected);
    assert.ok(j>=0,`${scene}/${k}: unavailable ${selected}`);
    return {kind:'hotspot',index:j};
  }
};
const uiSource = `
export const say=globalThis.storyInput.say,choose=globalThis.storyInput.choose;
export const reset=()=>{},setGoal=()=>{},hideText=()=>{},setNotebookVisible=()=>{},setMood=()=>{},getMood=()=>'day',toast=()=>{},sceneTitle=()=>{};
`;
registerHooks({ resolve(spec,ctx,next){
  return spec==='./ui.js'&&ctx.parentURL?.endsWith('/game/js/engine.js')
    ? {url:'data:text/javascript,'+encodeURIComponent(uiSource),shortCircuit:true}:next(spec,ctx);
}});
const engine=await import('../game/js/engine.js');
engine.setOnEnd(()=>{endReached=true;});
engine.setNodeListener((n,s)=>{
  const id=Object.keys(s.nodes).find(k=>s.nodes[k]===n);
  path.push(s.id+'/'+id);assert.ok(path.length<220,'nonterminating story at '+path.slice(-6));
});
engine.setSystemOverride('notebook',node=>{
  const solve=node.rules.find(r=>r.correct);assert.ok(solve.all.every(getFlag));return node.done;
});
engine.setSystemOverride('storm',node=>node.done);
// Each hearing route also takes a different branch of the chapter-5 shooting.
const draw={public:'done_shield',pay:'done_shoot',seat:'done'};
const mark={public:'lost_left_eye',pay:'brum_killed',seat:'brum_hero_hand'};
const nightNode={public:'night',pay:'night_shot',seat:'night_hand',legacy:'night'};
engine.setSystemOverride('quickdraw',node=>node[draw[route]]);
engine.setSystemOverride('silence',node=>node.done_stay);
engine.setSystemOverride('bside',node=>node.done);
engine.setSystemOverride('letter',node=>{
  for(const [r,f] of Object.entries(mark))assert.equal(!!getFlag(f),r===route,`${route}: ${f}`);
  assert.equal(!!getFlag('facial_gunshot'),route==='public');
  const resultFlags=['brum_published','brum_repaid','brum_elected'];
  const enabled=resultFlags.filter(getFlag);
  assert.deepEqual(enabled,route==='legacy'?[]:[{public:'brum_published',pay:'brum_repaid',seat:'brum_elected'}[route]]);
  verifiedLetter=true;return node.done;
});
for(route of ['public','pay','seat','legacy']){
  newGame();path=[];text=[];endReached=false;verifiedLetter=false;
  if(route==='legacy')await engine.startScene('s07_station','n2');
  else await engine.startScene(engine.firstSceneId());
  assert.ok(endReached&&verifiedLetter);
  init(null);
  assert.equal(hasSave(),false,'completion removes the Continue node');
  if(mark[route])assert.ok(getFlag(mark[route]),'the shooting outcome persists into post-story roaming');
  assert.ok(path.includes('s08_night/'+nightNode[route]));
  const finalFlag={public:'brum_published',pay:'brum_repaid',seat:'brum_elected'}[route];
  if(finalFlag)assert.equal(getFlag(finalFlag),true,'hearing survives reload');
  assert.ok(path.includes('s09_daybreak/end_'+route));
  assert.ok(text.some(([who,line])=>who==='埃尔西'&&line==='等他自己说完。'));
  assert.ok(text.some(([,line])=>line.includes('账本合上')));
  if(route!=='legacy'){
    assert.equal(new Set(path.map(k=>k.split('/')[0])).size,9);
    assert.equal(text.some(([,line])=>line.includes('打烂了你左半边脸')),route==='public');
    assert.ok(!text.some(([,line])=>/右眼|左嘴角|左半边/.test(line))||route==='public','injury lines only on the shielding branch');
    assert.ok(text.some(([,line])=>line.includes('抽走了七年前的计时簿第七页')));
    assert.equal(path.includes('s06_storm/jo_ferry'),route==='seat');
    assert.equal(path.includes('s06_storm/feel_the_rail'),route==='public');
  }
  const has=t=>text.some(([,line])=>line.includes(t));
  assert.equal(has('维克托是他推下去的'),route==='pay','only the stair ending sends him to the police');
  assert.equal(has('第三版里夹着'),route==='seat','informer ending');
  assert.equal(has('再没回来'),route==='public'||route==='legacy','signed ending');
  if(route==='public')assert.ok(has('当着所有人把正文写完'),'clerk keeps his word');
  if(route==='pay')assert.ok(has('证人在伦敦')&&path.includes('s03_workbench/clerk_press'));
  console.log(route,'PASS',path.length,'nodes',text.length,'lines');
}
newGame();assert.equal(getFlag('facial_gunshot'),undefined);
const chapter=await import('../game/story/s05_warning.js');
const nomination=chapter.default.nodes.n4.choices.find(c=>c.goto==='prepare_seat');
for(const [copy,witness,eligible] of [[false,false,false],[true,false,false],[false,true,false],[true,true,true]]){
  setFlags({brum_copy:copy,side_net:witness});assert.equal(engine.check(nomination),eligible);
}
setFlags({facial_gunshot:true,lost_left_eye:true,brum_elected:true});
clearProgress();init(null);assert.equal(hasSave(),false);assert.equal(getFlag('facial_gunshot'),undefined);
const fallbackChoice=await readFile(new URL('../game/configs/default.json',import.meta.url),'utf8');
assert.ok(JSON.parse(fallbackChoice).letter.content.includes('阿尔夫'));
console.log('PASS closure, 3 distinct awards, 3 shooting outcomes, old hearing, family outcome');
