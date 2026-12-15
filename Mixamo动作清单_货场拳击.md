# 货场拳击 · 动捕清单（需要你下载）

在已登录的 Mixamo 里下载，设置和以前一样：

- 格式选 FBX Binary
- Skin 选 Without Skin
- 30 FPS，不减帧
- 不勾 In Place

人物随便选一个都行，比如 Y Bot，游戏里会重新绑到 Rocketbox 骨架上。

下好的文件放到 `tools/blender/mixamo_source/yard/`，按下表的文件名改名。原始 FBX 不进 git（`mixamo_source/` 已经在 `.gitignore` 里）。

| 文件名 | 用途 | Mixamo 搜索词 | 挑选要点 |
|---|---|---|---|
| `box_idle.fbx` | 拳击站姿，原地轻跳 | boxing idle | 双手护在下巴前，脚下有节奏，不要跳太高 |
| `box_step.fbx` | 拳击移步（前后左右） | boxing step / fight step | 小碎步。能找到前、后、侧几个方向最好，找不到就只下一个 |
| `jab.fbx` | 前手直拳 | jab | 快、短，出完拳收回护脸 |
| `cross.fbx` | 后手直拳 | cross punch / punching | 转胯送肩，比 jab 重 |
| `hook.fbx` | 勾拳 | hook punch | 第三下连击用 |
| `block.fbx` | 格挡 | boxing block / block | 双臂抬起护头，身体略缩 |
| `dodge.fbx` | 闪躲 | dodging / boxing dodge | 侧身或下潜闪开 |
| `hit_head.fbx` | 头部被击中 | head hit / hit reaction | 头往后甩、退半步 |
| `hit_body.fbx` | 身体被击中 | stomach hit / body hit | 弯腰缩一下 |
| `knockdown.fbx` | 被打倒 | knocked down | 往后或往侧倒地 |
| `get_up.fbx` | 倒地后起身 | getting up | 撑地起来，回到站姿 |
| `taunt.fbx`（可选） | 陪练抬手示意、碰拳 | boxing taunt / fist bump | 开打前或收手时用，没有合适的可以不下 |

每类动作如果有几种可选，挑动作幅度自然、不夸张的那一个，不要选武术风格的。下完在同一个目录写一份 `下载记录.md`，记下每个文件在 Mixamo 上的原名，格式照 `ch6/下载记录.md`。
