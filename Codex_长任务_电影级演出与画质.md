# Codex 长任务：电影级演出与画质（《灰闸旧账》）

这是一个很长的任务，可以连续做很久。目标参照《底特律：变人》那种感觉：人物动作丝滑、镜头像电影、画面干净有质感、细节经得起近看。我们是浏览器里的 Three.js（r160，无构建步骤），做不到 3A 引擎的原样，但要在这个平台上尽量逼近，**手机上也要能流畅玩**（低档画质可以砍特效，但不能卡、不能发烫）。

本文件取代 `Codex_现状评估与深度优化任务.md`；那里的评估要求并入下面的第 0 阶段。

## 必须遵守（先读 `接手文档.md`）

- `friends/` 不读、不传、不碰；不上传用户照片；提交和文件里不出现朋友真名和信件。
- 素材来源只限：quaternius、kenney、Poly Haven、ambientCG、MakeHuman/MPFB2、CMU（只用原站）、Mixamo（原始 FBX 放 `tools/blender/mixamo_source/`，不进 git）、Microsoft Rocketbox。**要用新来源，先写进报告的"待用户批准"一节，不要直接用。**
- 不替用户输入密码和验证码。Mixamo 需要登录时停下来等用户在 Chrome 里登录。
- API Key 一律不写进文件。
- **不要提交 git、不要 stash、不要回退别人的改动。** 工作区里有 Claude 未提交的改动（第 1 章秤房过场、动捕管线、黑边），以它为基础继续做。
- 不要用 `?jump=`（会清主存档）。测试用 `?mode=3d&quality=medium&preview=story-review`（独立存档 `fengting:default:story-review:progress`）和 `?excerpt=greylock`。**不要改玩家主存档 `fengting:default:progress`。**

## 现有基础（先读懂再动手）

- 过场范本：`game/js/world/arrival_room.js` 里的 `collectScene / struckScene / paidScene`。它用的写法：
  - `ch.pose([[clip, 秒, 权重], ...])` 按时间线拨动动捕。
  - `shotOf()` 排分镜。
  - `orbit()` 让机位跟着骨骼走。
  - 用 IK 把手贴到别人身上或道具上。
  - `cinema.bars / cinema.fade`（`game/js/world/cinema.js`）上黑边和渐黑。
  - 调试时可以用 `storyStage.seek(cue, idx, 秒)` 定到任意一帧截图。
- 台词驱动：story 里 `{act:'staged', duration, vo}` → `narration.js` → `storyStage.action()`。staged 时长要 ≤ 配音长度 − 0.6 秒，否则会被加速。
- 动捕管线：
  - `tools/blender/build_rocketbox.py`：`RB_EXTRA` / `RB_CLIPS` 读取 Mixamo，`RB_FRAME_STEP` 控制隔几帧记一个关键帧。
  - `tools/build_greylock_cast.sh`：`clips_for()` 决定每个人带哪些动作。
  - `tools/compress_glb.mjs`：贴图压缩后会立刻拷贝一份。**这一步别删**，删了贴图会随机损坏。
  - 重建全体人物：`sh tools/build_greylock_cast.sh`（约 3 分钟）。
- 其他章节的演出系统：`story_closeup.js` 和 `story_*.js` 机位（`storyBeats`）、`workshop_action.js`、`shopScenes`、`story_mail.js`、`weigh_room*.js`（第 5 章）。

## 阶段 0：基线（先做，交报告）

实际玩一遍：
- 范围：标题画面、第 1–9 章各至少一场，再加自由漫游。
- 视口：桌面 1280×720 和手机 375×812 竖屏各一遍。
- 画质：high / medium / low 各一遍。

写 `评估报告_现状.md`，内容包括：
- 卡死、报错、存档问题。
- 每档画质的帧率和帧时间抖动，首屏加载和各场景加载用时，下载量最大的 20 个资源。
- 每章挑 3 个最"假"的画面，截图存进 `docs/qa/before/`。
- 代码健康问题。

## 阶段 1：画面（渲染管线）

逐项做，每项都要能按画质档位开关。
- 色调映射与调色：电影感的 tone mapping，每章一张调色 LUT（1924 年伯明翰：煤烟、阴天、暖色煤气灯），暗部不要死黑。
- 抗锯齿：手机上要稳定、不闪。
- 环境光遮蔽：人站在地上要有接触阴影，角落要压暗。
- 阴影：近景的阴影要软、不锯齿、不漂移。
- 过场专用效果：
  - 景深：焦点对在说话人的眼睛上，跟随 `orbit` 机位。
  - 轻微的手持感，晃动幅度要很小。
  - 暗角、胶片颗粒。
  - 动态模糊（可选）。
- 材质：
  - 皮肤：次表面散射的近似、细微的法线细节，脸不要塑料感。
  - 眼睛：要有高光、湿润感，眼白不能发灰。
  - 头发：查清并修好阿尔夫（rb_suit_hero）头发的白斑；整理所有人发片的透明排序。
  - 布料：西装有织物的粗糙度。
  - 场景：木头、砖墙、金属用 Poly Haven / ambientCG 的 PBR 材质替换掉平涂的部分。
- 光：每场景的主光、补光、轮廓光像打过光一样，近景人物要有眼神光。

## 阶段 2：人物（表演）

- 脸：
  - 先查 Rocketbox 模型有没有面部 blendshape 或面部骨骼，有就用起来。
  - 做眨眼（随机间隔）、视线跟随（看说话的人、看被提到的东西、偶尔移开）、眉眼的基本情绪（平静、紧张、愤怒、悲伤）。
  - 情绪按台词手动标注。可以在 story 行的 meta 里加 `{face:'angry'}` 一类字段，并同步改 `tools/check_story.mjs` 让它认得这个字段。
- 口型：所有配音台词说话时嘴要动，至少按音量包络做；能做到按音素更好，可以离线预先分析音频生成数据文件。
- 身体：
  - 动作之间的切换要平滑，不能跳帧、不能一闪回 T 姿势。
  - 脚踩在地上不滑，要做脚部 IK 和贴地。
  - 手碰到道具、门把、别人肩膀时要真的贴上（参照 arrival_room 的手臂 IK）。
  - 走路的起步、停步、转身要用过渡动作。
- 群众：秤房里那些不动的僵硬模型，换成会呼吸、会张望的人，用错开的循环和不同的动作。

## 阶段 3：动作库

- 列出第 2–9 章需要的全部动作，写进 `Mixamo动作清单_第2-9章.md`，格式参照 `Mixamo动作清单_第1章.md`。大概会有：写字、数钱、推门开门、坐下和起身、搬箱子、递信接信、敲门、倒茶、喝水、拥抱、哭、扶人、跑、躲雨、打字、修机器、跪地等等。
- 用用户的 Chrome 去 Mixamo 下载：
  - 登录这一步交给用户。
  - 存到 `tools/blender/mixamo_source/ch2…ch9/`，记录写进各自目录的 `下载记录.md`。
- 扩展 `clips_for()`，每个人只带用得上的动作。
- 包体要算账：所有人物加起来尽量不超过约 40 MB；超了就砍隔帧、截短、减少每人的动作数。

## 阶段 4：每章的过场

按第 1 章秤房冲突那样，把每一章的关键场面重做成过场动画：先第 1 章其余部分（n1–n9），再第 5 章秤房，再第 2、3、4、6、7、8、9 章。每场的要求：
- 分镜：每句台词一个有意图的机位，包括建立镜头、过肩、反打、特写手和道具、反应镜头。不能穿模，不能被人或柱子挡住，竖屏也要构图好。
- 节奏：动作和配音对齐，staged 时长遵守 ≤ 配音长度 − 0.6 秒。
- 动作要演出台词的内容：台词说"他把信塞进你手里"，画面里就要真的塞。
- 转场：场景切换用渐黑或匹配剪辑，不要硬切到黑屏加载画面。
- 每场做完，用 `seek` 截图关键帧存进 `docs/qa/after/`，和 before 对比。

## 阶段 5：流畅度

- 帧率：
  - high 档在中等桌面上稳定 60 帧。
  - medium 档在近年手机上稳定 30 帧以上。
  - 过场中不能有掉帧尖峰：着色器预热、资源预加载、对象不在循环里新建。
- 加载：
  - 首屏要快。
  - 下一场的资源在当前场演的时候就预加载。
  - 人物模型共享骨骼和动作数据，能共享就共享。
- 手机：控制发热和内存，长时间玩不崩。

## 每做完一块都要

- 跑这些检查：
  - `node tools/check_story.mjs game`
  - `node tools/check_narration.mjs --all`
  - `node tools/check_greylock_story.mjs`
  - `node tools/check_roam_save.mjs`
  - `node tools/check_audio_lifecycle.mjs`
  - `node tools/check_touch_input.mjs`
  - `node tools/check_resolution_budget.mjs`
  - 以及改到的地方对应的 `tools/check_*.mjs`
- 在浏览器里实际看，桌面和手机竖屏各一次，确认控制台没有错误。
- 在 `进度日志_长任务.md` 里追加一条：做了什么、改了哪些文件、前后数据、前后截图路径、遗留问题。

## 收尾

停下来时，用中文告诉我：
- 每个阶段完成到哪里。
- 帧率、加载、包体的前后对比。
- 最值得一看的 10 组前后截图（路径）。
- "待用户批准"的事项（新素材来源、需要登录的下载等）。
- 还差多远、下一步建议。

全程不要提交 git。
