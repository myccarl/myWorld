# Codex 长任务：修好穿帮镜头和对不上台词的镜头

Claude 把三条路线各通玩了一遍：
- 账房席位路线：桌面 800×600
- 公开路线：手机竖屏 390×844
- 付钱路线：桌面 800×600

三遍都通关，没有 JS 报错，选项和结局都没问题。剩下的毛病全在画面：

- 少数镜头穿帮（全黑，或者室内的镜头拍到了室外）。
- 一批镜头和那一句台词讲的不是一回事。

这次任务就是把这些镜头一个个修对。下面每一条都写了「场/节点/第几句」、台词开头和当时看到的画面。句子序号以 `cueLines(n)` 的下标为准，可能差一两句，请先在游戏里找到再动手。

## 必须遵守（先读 `接手文档.md`）

**隐私**
- `friends/` 不读、不传、不碰。
- 不上传用户照片。
- 文件和提交里不出现朋友真名和信件。

**素材**
- 来源只限：quaternius、kenney、Poly Haven、ambientCG、MakeHuman/MPFB2、CMU（原站）、Mixamo（原始 FBX 不进 git）、Microsoft Rocketbox。
- 新来源先问用户。
- 用到的素材在 `game/assets/LICENSES.md` 登记。

**内容与仓库**
- 中文剧情原文不改。
- 不生成新配音。
- 不提交 git。
- 不回退已有改动。

**存档**
- 不用 `?jump=`（会清主存档）。
- 不碰主存档 `fengting:default:progress`。
- 测试只用 `?preview=story-review`，存档键是 `fengting:default:story-review:progress`。
- 点「继续」或调 `newGame()` 之前，先确认网址里有 `preview=story-review`。

## 镜头在哪里定

- 第 2–9 章：`game/js/world/street_direction.js` 的 `directions`。每个节点一串词，一个词对应一句：
  - 第一个词是对手戏的人。
  - 后面每个词选一句的镜头：`wide`、`close`、`me`、`react`、`nod` 等。
  - `@xxx` 是道具或手部特写插入镜头（具体内容见 `hearing_inserts.js`、`story_papers.js`、`story_closeup.js`）。
  - `-` 表示沿用已有的手部特写或动作。
- 第 1 章秤房：`game/js/world/weigh_coverage.js` 以及同目录 `weigh_room_*.js`。
- 第 7 章听证会：`hearing_stage.js`、`hearing_inserts.js`、`hearing_set.js`。
- 手部整段动画：`tools/blender/hand_shots/sNN.py` 和 `game/assets/anim/hands/takes.json`，方法见 `Codex_长任务_手部特写动画.md`。需要新做手部动画的，照那份文件的流程走。

## 一、先修：穿帮（优先级最高）

1. **全黑一帧。**
   - 位置：竖屏 390×844，s02 `leave`，「修铃的人靠在电线杆上」。
   - 当时相机在 (-5.21, 1.56, -0.62)，看向 (-3.64, 1.42, -1.96)，near 0.1，aspect 0.46。相机多半卡进了电线杆或墙里。
   - 修好后横屏、竖屏都要确认。
   - 顺带查一下：别的竖屏镜头有没有同样的问题。竖屏视角窄，相机往往要退得更远，就更容易退进墙里。
2. **室内反打拍到了室外。** 修理间、警局后屋里给玩家的反打镜头，背景是室外的房子、树、野地：
   - s03 修理间里 hero 和玩家对话时，玩家的反打（多处）。
   - s04 警局后屋「我不替警察干活」：背景是一片野地，最明显。
   - s03 收音机那个插入镜头，背景也是室外。
   - 先查是缺墙、窗太大，还是镜头放到了墙外面。能补墙或挡板就补，补不了就换反打的方向。修好后把这些场景所有的反打都过一遍。
3. **标题卡接错画面。** s06 结尾出「6 月 12 日夜 · 灰闸信号楼」标题卡，接着却是一片下雨的草地和一个背影。应该接信号楼外景，或者直接进听证室。

## 二、重头戏画面没跟上（第 5 章开枪那一串，三条路线都受影响）

| 位置 | 台词 | 现在的画面 | 应该是 |
|---|---|---|---|
| s05 `turn` | 「枪口抬起来，对着…的胸口」 | 秤房远景 | 斯拉特持枪的手和枪口，或者过肩看枪口 |
| s05 `gunshot`（公开路线） | 「你扑过去的时候，听见了枪响」 | 远景 | 扑过去的动作，或者枪响那一下的近景 |
| s05 `gunshot` | 「那一枪打烂了你左半边脸…」 | 主角已经倒在地上，构图混乱 | 倒地的主观视角或近景，左边画面暗下去 |
| s05 `shot`（付钱路线） | 「埃尔西…从你手里把枪拿走，用餐巾包好，放在秤台上」 | 远景，看不到埃尔西和枪 | 手部特写：埃尔西的手接过枪、用餐巾包好（可以做成整段手部动画） |
| s05 `learn_unarmed` | 「在闸口把它扔了下去。水面合上的声音…」 | 水里一根木桩 | 手松开、枪落水，或者水面一圈涟漪 |
| s05 `n1` | 「你大衣右边的口袋往下坠」 | 一截西装，看不出有分量 | 口袋被坠出枪的形状，或者手隔着口袋按住它 |

## 三、对不上台词的镜头（一句一句修）

**第 1 章**
- s01 `n3_curious` / `n4_receipt`：前景有一大块虚掉的袖子。
- 斯拉特说「租船费」：只拍到头顶。
- `paid`「十二先令拍在秤台上」：太暗，看不清钱。
- 丹跑出去：画面里没有在跑。
- `struck`「蹲下去捡秤砣」：竖屏是一个看不懂的俯拍头顶。

**第 4 章**
- s04 `n1`「书记员拿一只表」：手里是一根棍子，应该是怀表。
- s04 `elsie_seen`「你站在煤栈的阴影里，等她走远了才动」：画面是阿尔夫蹲着修箱子。应该是从阴影里看埃尔西走远。

**第 5 章**
- s05 `weeks_shot`「验尸庭开了两次…结论是自卫」：配的是 RATES OFFICE 考勤单（`@evidence`）。应该换成验尸庭结论那类纸面，或者庭外的镜头。
- s05 `weeks_shot`「门一扇一扇在你前面关上」：一扇暗门，看不出在关。
- s05 `learn_unarmed`「老乔在船头朝你点了一下头」：老乔站在修理间里，应该在船头或者岸边。
- s05 `n5`「复核会设在东闸的信号楼」：沿用了第 2 章的 WAGES ON DEPOSIT 告示（`@notice`）。应该是复核会的通知。
- s05 `n5`「闸房的水警钟却一声没响」：拍到一个木墩（`@flood`），没有钟。
- s05 `n5`「接过雨衣」：远景。
- s05 `n7`「他把电池扛在肩上」：画面里两个人在说话，没有电池。
- s05 `learn_hands`（席位路线）：应该是手部镜头，实际是脸。

**第 6 章**
- s06 `bridge`「断口两尺多」：看不到断口，应该能看出桥板缺了一段。
- s06 `slope`「我来扛一段」：主角的背影远景。
- **电池箱悬空。** 阿尔夫一手提电池箱时，箱子平举在肩膀旁边，手臂伸直，几乎每个暴雨镜头都看得到。应该改成垂在身侧提着，或者扛在肩上（台词里说的就是「扛」）。

**第 7 章**
- s07 `mirror_receipt`「这句话从旧街每一只喇叭里放了出来」：画面是砖墙上一个圆框。可以改用后面 `public_record` 里那个 OLD STREET 喇叭箱，或者外面街上的喇叭。
- s07 `pay_record`「律师把船钥匙放在桌上」：桌上那个东西连影子看着像一把枪，需要确认。如果是钥匙模型，就改得像钥匙。
- s07 `v_sign`「他签了。花体 V」：维克托站在室外，没有签字的动作。应该是签字手部特写，或者纸上的 V（之前有花体 V 的纸面可以复用）。
- s07 `v_kill`「楼梯口只剩下你们两个」：画面里有三个人（劳森在前景）。
- s07 `v_kill`「他看了看你的袖子，把自己的外…」：只有主角一个人下楼，阿尔夫不在画面里。
- s07 `v_kill`「维克托是怎么从楼梯口掉下去的」：现在是空楼梯，留白可以保留，但要确认不是漏了人。

**第 8 章**
- s08 `n1` 开头：橙色眩光（已知问题，第 7 章转第 8 章时出现）。
- s08 `stay_end`「这一次，他回头看了你一眼」：阿尔夫仰着头、脖子歪，看着像在望天花板。应该是正常回头。

**第 9 章**
- s09 `district`「秤房的大秤又挂上了霍尔家的砝码。运务社的空招牌，被埃尔西钉成了运输行的门牌」：拍的是桌上一只铃。应该拍大秤和砝码，或者新门牌。
- 「黄铜名牌被卸下来」（席位路线结局）：配的是 WAGES RECEIPT。应该拍名牌被卸下来。
- 席位路线最后一个抽象的暗镜头（`district` 末尾 `@empty`）：确认是不是有意为之。不是的话，换成旧街的空镜。

## 四、能做就做

- **女性玩家模型的特写。** 选 rb_suit_female 时所有整段手部特写都会退回旧特写。照 `Codex_长任务_手部特写动画.md` 的「已知的限制」补一份女性骨架的版本。
- **最后剩的 2 处手部特写。** 149 处里还有 2 处没做，`node tools/list_hand_shots.mjs` 能看到。

## 怎么测

浏览器面板藏起来的时候只有约 2 fps，游戏时间会落后于配音和字幕。逐句截图要自己推帧：先 `renderer.setAnimationLoop(null)`，再每 33 ms 调一次 `world.tick()`。下面的脚本在 `?preview=story-review` 页面里执行，`route` 填 `'public'`、`'pay'` 或 `'seat'`。之后 `await qa.run(1)` 前进一句并返回这一句，接着截图：

```js
(async route=>{
  if(!location.search.includes('preview=story-review'))throw Error('not review save');
  const e=await import('/js/engine.js'),state=await import('/js/state.js'),ui=await import('/js/ui.js');
  const w=__world3d.world;
  const qa=window.qa={route,log:[],path:[],errors:[],ready:false,frozen:false,done:false,ticks:0,want:36};
  addEventListener('error',x=>qa.errors.push(String(x.message)));
  addEventListener('unhandledrejection',x=>qa.errors.push(String(x.reason)));
  w.renderer.setAnimationLoop(null);
  qa.pump=setInterval(()=>{ if(qa.frozen)return; w.tick();
    if(++qa.ticks>=qa.want&&!qa.ready){qa.frozen=true;qa.ready=true;} },33);
  e.setOnEnd(()=>{qa.done=true;qa.ready=true;qa.frozen=true;});
  e.addListener('node',(n,s)=>{qa.path.push(s.id+'/'+Object.keys(s.nodes).find(k=>s.nodes[k]===n));});
  e.addListener('line',l=>{
    qa.log.push({i:qa.log.length,node:qa.path.at(-1),who:l[0],text:String(l[1]).slice(0,40)});
    qa.ticks=0;qa.ready=false;qa.frozen=false; });
  const flag=state.getFlag;
  const targets={public:['struck','clerk_deal','lawson_feint','barge_save','v_sign'],
    pay:['struck','clerk_press','lawson_yes','barge_leave','v_kill'],
    seat:['paid','clerk_deal','lawson_no','barge_save','v_police']};
  ui.setChooser((choices,hotspots,{scene,nodeId,hub})=>{
    if(hub)w.storyDirector.leave();
    const r=qa.route,seat=r==='seat',id=scene.id.slice(0,3)+'/'+nodeId;
    const [collect,clerk,lawson,barge,reckon]=targets[r];
    const shop=!flag('got_parts')?'buy1':seat&&!flag('brum_copy')?'copy_book':'@back';
    const target={'s01/collect':collect,'s02/hub':!flag('got_parts')?'shop':seat&&!flag('side_net')?'fish1':'leave',
      's02/shop':shop,'s02/shop_menu':shop,
      's03/hub':!flag('clue_tide')?'tide':!flag('clue_wiring')?'wiring':'reason','s03/clerk':clerk,
      's04/fix1':'fix2','s04/lawson':lawson,'s05/n3':r==='public'?'learn_rail':'learn_names','s05/n4':'prepare_'+r,
      's06/n1':seat?'jo_ferry':'w1','s06/bridge':r==='public'?'feel_the_rail':'h1','s06/barge':barge,
      's07/n3':r==='pay'?'dock_witness':'mirror_receipt','s07/reckon':reckon}[id]??choices[0]?.goto;
    for(const [kind,list] of [['choice',choices],['hotspot',hotspots]]){
      const index=list.findIndex(v=>v.goto===target); if(index>=0)return Promise.resolve({kind,index}); }
    qa.errors.push('Unavailable choice '+id+' -> '+target);
    return Promise.resolve({kind:'choice',index:0});
  });
  for(const name of ['notebook','storm','bside','letter'])e.setSystemOverride(name,n=>n.done);
  e.setSystemOverride('quickdraw',n=>n[{public:'done_shield',pay:'done_shoot',seat:'done'}[route]]);
  e.setSystemOverride('silence',n=>n.done_stay);
  qa.next=()=>{qa.ready=false;qa.ticks=0;qa.frozen=false;
    const skip=document.getElementById('skipVoice'); if(!skip.hidden)skip.click();else ui.advance();};
  qa.wait=async(s=20)=>{const t0=performance.now();
    while(!qa.ready&&performance.now()-t0<s*1000)await new Promise(r=>setTimeout(r,50));
    const l=qa.log.at(-1); return (qa.ready?'':'STALL ')+(qa.done?'END ':'')+(l?l.i+' '+l.node+' '+l.who+': '+l.text:'-');};
  qa.run=async k=>{let s;for(let i=0;i<k;i++){qa.next();s=await qa.wait();}return s;};
  qa.until=async(re,max=25)=>{let s;for(let i=0;i<max;i++){s=await qa.run(1);
    if(new RegExp(re).test(qa.path.at(-1)||'')||qa.done)break;}return s;};
  state.newGame();ui.hideTitle();
  e.startScene(e.firstSceneId()).catch(x=>qa.errors.push('start '+x));
  return 'started '+route;
})('public')
```

注意：
- 已经播完一句之后，不要再额外手动调 `w.tick()`。没有配音的动作句会被自动推进，你就看不到要看的那一句了。
- 用 `qa.until('节点名')` 快进到要看的地方。一次别跑太多句，否则工具会超时。
- 每修一处，都要在横屏（800×600）和竖屏（390×844）各截一张修好后的图。

## 交付

- 改动写进 `进度日志_镜头对位.md`，按上面的编号一条一条写：
  - 改了什么、改在哪个文件。
  - 修好前后的截图，放在 `docs/qa/shots_fix/`。
  - 做不好的就保留原样，写明原因。
- 最后用上面的脚本把三条路线各跑一遍到结局，确认：
  - `qa.errors` 为空。
  - `qa.done` 为 true。
  - 修过的镜头都看过了。
