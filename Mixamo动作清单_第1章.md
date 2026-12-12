# Mixamo 动作清单 · 第 1 章秤房样板

## 下载设置（每个动作都一样）

在 mixamo.com 登录后，搜下面的关键词，挑最接近「想要的样子」的一个，点 **Download**：

| 选项 | 选 |
|---|---|
| Format | **FBX Binary (.fbx)** |
| Skin | **Without Skin** |
| Frames per Second | **30** |
| Keyframe Reduction | **none** |

右侧预览用默认人物（Y Bot）就行，不用换。如果动作带位移，比如走、跑、后退，并且有 **In Place** 勾选框，**不要勾**，人物要真的移动。

**文件名**改成表里「存成」那一列的名字，统一放进：

```
tools/blender/mixamo_source/ch1/
```

这个文件夹已经在 Git 忽略里，原始 FBX 不会被上传。

挑动作时关键词后面括号里是参考名字，搜不到同名的，挑样子最像的就行。宁可朴素，不要夸张、舞蹈化或游戏英雄感的动作，比如大幅度挥拳、蹦跳、摆 pose。

---

## A. 站着说话、听人说话（所有人共用，最重要）

现在所有人都直挺挺站着，这一组让他们像活人。

| # | 存成 | 搜索关键词 | 想要的样子 |
|---|---|---|---|
| 1 | `idle_breathing.fbx` | breathing idle | 自然站立，呼吸起伏，手放松 |
| 2 | `idle_weight_shift.fbx` | weight shift | 站着时重心左右换脚 |
| 3 | `idle_hands_pocket.fbx` | hands in pockets / idle | 手插兜或背手站，懒散些（工人、斯拉特用） |
| 4 | `talk_calm.fbx` | talking | 站着说话，手小幅度比划 |
| 5 | `talk_argue.fbx` | arguing | 站着争辩，手势更用力 |
| 6 | `nod_yes.fbx` | head nod yes | 点头 |
| 7 | `shake_no.fbx` | shaking head no | 摇头 |
| 8 | `look_nervous.fbx` | nervously look around | 低头、偷瞄周围（报工的工人） |
| 9 | `look_over_shoulder.fbx` | look over shoulder / looking behind | 回头看一眼 |

## B. 阿尔夫干活、递东西

| # | 存成 | 搜索关键词 | 想要的样子 |
|---|---|---|---|
| 10 | `kneel_work.fbx` | kneeling (Kneeling Idle) | 单膝跪地，手在低处忙活（修铃、捡秤砣） |
| 11 | `kneel_to_stand.fbx` | kneel to stand / crouch to stand | 从蹲或跪站起来 |
| 12 | `pick_up.fbx` | picking up | 弯腰从地上捡东西 |
| 13 | `give.fbx` | giving / handing | 把手里的东西递给对面的人 |
| 14 | `receive.fbx` | receiving / taking item | 伸手接过对面递来的东西 |
| 15 | `point.fbx` | pointing | 抬手指向一个方向 |
| 16 | `write_standing.fbx` | writing | 俯身在桌上写字（回忆里签收条） |

## C. 斯拉特按人，丹被按（collect）

| # | 存成 | 搜索关键词 | 想要的样子 |
|---|---|---|---|
| 17 | `pin_down.fbx` | pushing / push down | 两手往前下方用力按 |
| 18 | `pinned_struggle.fbx` | kneeling / crawl idle / defeated | 跪趴在地上，手撑地，挣扎或喘气 |
| 19 | `get_up.fbx` | getting up | 从地上爬起来 |

## D. 主角出手（struck 路线）

| # | 存成 | 搜索关键词 | 想要的样子 |
|---|---|---|---|
| 20 | `grab_pull.fbx` | pulling / pull | 抓住东西往后拽 |
| 21 | `punch.fbx` | punching / hook punch | 一记朴素的出拳，别是拳击连招 |
| 22 | `dodge.fbx` | dodging | 头一偏、身子一闪躲开 |
| 23 | `stumble_back.fbx` | hit reaction / stumble backwards | 被拽或被撞，踉跄后退 |
| 24 | `angry_walk_off.fbx` | angry walk / walking away | 憋着火走开（斯拉特离开，不勾 In Place） |

## E. 付钱（paid 路线）

| # | 存成 | 搜索关键词 | 想要的样子 |
|---|---|---|---|
| 25 | `put_down.fbx` | put down / placing | 把东西用力放到台面上 |
| 26 | `count_money.fbx` | counting | 低头数手里的钱 |

---

一共 26 个，大约 20 分钟能下完。下完告诉我，我来写重定向、做剧情动画系统，先把秤房这一段做出来给你看。
