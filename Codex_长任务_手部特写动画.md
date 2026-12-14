# Codex 长任务：把各章的手部特写做成 Blender 整段动画

第 9 章的 9 个手部特写已经按新方法做完（`git log` 里「第 9 章手部特写」那次提交），用户看过后决定其余章节照这个方法做。全剧共 149 处手部特写，先跑 `node tools/list_hand_shots.mjs` 看清单（章、节点、第几句、谁、动作、配音秒数、是否已做）。

## 必须遵守（先读 `接手文档.md`）

- `friends/` 不读、不传、不碰；不上传用户照片；文件和提交里不出现朋友真名和信件。
- 素材来源只限：quaternius、kenney、Poly Haven、ambientCG、MakeHuman/MPFB2、CMU（原站）、Mixamo（原始 FBX 不进 git）、Microsoft Rocketbox。新来源先问用户。下载的原件放 `tools/blender/tea_sources/`（已 gitignore），用到的在 `game/assets/LICENSES.md` 登记。
- 中文剧情原文不改，不生成新配音，不提交 git，不回退已有改动。
- 不用 `?jump=`，不碰主存档 `fengting:default:progress`。测试用 `?preview=story-review`（存档键 `fengting:default:story-review:progress`），点「继续」前确认网址里有 `preview=story-review`。

## 方法（照第 9 章）

1. **读那一句在讲什么**：动作要演出台词，不是摆道具。比如第 9 章 lastPay 原来是玩家的手碰信封，台词其实是「埃尔西把最后一只钱袋推到桌沿」，所以改成埃尔西的两只手推钱袋。谁的手（`actor`：player / hero / elsie，或再加别的 Rocketbox 人物）按台词定。
2. **在 `tools/blender/hand_shots/sNN.py` 里写镜头**：每个镜头一个类（照 `s09.py`），写 `SCENE`、`seconds`（接近配音长度，长句可以短一些，结尾停住）、`build()` 建道具并登记每件道具的轨迹、`hand(s, t)` 给每只手的目标、`grips(t)` 手指握法、`lean(t)` 身体、`eye/look` 镜头。
   - 道具是主导：先算道具每一帧在哪，手去够它。捏东西用 `ref="pinch@pinch"`，指尖点用 `ref="tip@point"`，按纸用 `flat`/`press`。
   - 纸面要印字的，把纸做成 `sheet(...)`，在 `papers` 里写印什么（`{"print": 种类}` 用 `story_papers.js` 的字，`{"news": "页码"}`、`{"label": ...}`、`{"envelope": "callName"}`）。
   - 镜头放在人和手臂挡不到的地方。要读字的，从人这一侧斜上方看；不用读字的，从桌子对面看过来最干净。
3. **出预览，逐帧看**（9 张主机位 + 侧面检查）：
   ```
   blender -b --factory-startup --python tools/blender/author_hands.py -- <人物目录> <输出目录> sNN <预览目录> [镜头,...]
   ```
   <人物目录> 放解压过的 `rb_suit_player.glb`、`rb_suit_hero.glb`、`rb_suit_elsie.glb`：`node tools/unpack_glb.mjs game/assets/characters/rb_suit_player.glb <人物目录>/rb_suit_player.glb`。
   看：手是不是真的碰到/捏住道具，手指有没有穿进道具，手臂有没有挡镜头，字是不是正着能读。
4. **压缩放进游戏**：`node tools/compress_glb.mjs <输出>/sNN_<镜头>.glb game/assets/anim/hands/sNN_<镜头>.glb`，并把输出目录 `takes.json` 里的条目合并进 `game/assets/anim/hands/takes.json`（键是「场 id/动作」）。
5. **在游戏里逐个看**（真实播放，不只是定帧）：进那一场，等这句播放，横屏和竖屏各截图；`tools/list_hand_shots.mjs` 里那一行变成「已做」。

## 游戏这边已经做好的（不用改，除非发现问题）

- `game/js/world/hand_take.js`：按场预加载、拆轨道（骨头 → 人物，其余 → 道具）、印纸面、只给对得上的骨架播。
- `story_closeup.js`：有整段动画就用它（`startTake / frameTake / poseTake`），否则退回原来的程序特写；`narration.js`：刚进场晚到几十毫秒的会在头半秒里换上；`boot3d.js`：导演摆完人以后再摆一次。
- 同一场里同名动作在不同节点要演不同的东西时，在镜头类里写 `nodes = [...]` 限定。

## 已知的限制

- 只给默认模型播：玩家选了女性模型（rb_suit_female）时退回旧特写。要支持，就用同一个镜头类再导一份女性骨架的（`CAST` 里加一项，`takes.json` 里按 rig 区分）。
- 坐着的场景：动画按站着、桌面高 1.086 做的。坐着的特写要么改 `TABLE` 高度单独导一份，要么镜头里看不到身体。

## 交付

- 每章做完写进 `进度日志_手部特写.md`：做了哪几处、前后对比图（放 `docs/qa/hands_sNN/`）、还有什么问题。
- 做不好的宁可留旧特写，在日志里写原因，不要硬上。
