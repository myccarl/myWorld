# Codex 任务：《灰闸旧账》现状评估 + 深度优化

先读 `接手文档.md`，遵守里面的所有规矩（`friends/` 不碰、不传照片、提交里不出现真名、素材来源限定、API Key 不写进文件）。

## 背景

Claude 正在把全剧改成"剧情动画"：Mixamo 动捕动作 + 时间线 + 分镜 + 黑边（第 1 章秤房冲突已经做完，`game/js/world/arrival_room.js` 里的 `collectScene`）。工作区里有 Claude 还没提交的改动，**不要回退、不要提交、不要 stash**。

## 第一步：评估（只读，先交报告）

实际玩一遍（本地 `python3 tools/serve.py`，端口 8765；`?mode=3d&quality=medium&preview=story-review` 用独立存档，不会碰玩家主存档；**不要用 `?jump=`**，它会清掉主存档）。至少覆盖：标题 → 第 1 章 → 第 5 章（`?excerpt=greylock`）→ 自由漫游一段；桌面横屏和手机竖屏（375×812）各一遍；high / medium / low 三档画质各看一眼。

写 `评估报告_现状.md`（中文），按严重程度排：

1. 会卡住 / 报错 / 存档出问题的
2. 性能：每档画质的帧率、首屏加载时间、各场景加载时间、内存/显存大头、下载总量（列出最大的 20 个资源）
3. 体验：哪里看着假、哪里节奏拖、哪里看不懂、UI 哪里挡画面
4. 代码健康：重复代码、死代码、过大的文件、脆弱的地方
每条写清楚：在哪（文件:行 或 哪一幕）、怎么复现、建议怎么改、预计收益。

## 第二步：深度优化（报告写完再做）

方向：加载更快、帧率更稳、手机上不发烫、包体更小、代码更好维护。优先做收益大、风险小的。

**不要改这些文件（Claude 正在改）：**
- `game/js/world/arrival_room.js`、`game/js/world/weigh_room*.js`、`game/js/world/character.js`
- `game/js/world/narration.js`、`game/js/world/story_closeup.js`、`game/js/world/story_*.js`、`game/js/world/cinema.js`
- `game/story/*.js`、`game/assets/characters/*`、`tools/blender/*`、`tools/build_greylock_cast.sh`、`tools/compress_glb.mjs`

如果最大的收益恰好在这些文件里，写进报告的"建议 Claude 改"一节，不要自己动。

每做完一项：
- 跑相关检查：`node tools/check_story.mjs game`、`node tools/check_narration.mjs --all`、`check_greylock_story`、`check_roam_save`、`check_resolution_budget`、`check_audio_lifecycle`、`check_touch_input`，以及你改到的地方对应的 `tools/check_*.mjs`
- 在浏览器里实际看一眼改动处，确认画面没变坏
- 把前后数据（帧率、加载时间、字节数）记进 `评估报告_现状.md` 的"已完成优化"一节

不要提交 git。做完停下，用中文告诉我：发现了什么、改了什么、数据前后对比、还剩哪些建议。
