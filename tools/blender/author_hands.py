"""手部特写：每个镜头在 Blender 里做成一段真正的动画（手、道具），游戏只照着播。

  blender -b --factory-startup --python tools/blender/author_hands.py -- <人物目录> <输出目录> <章> [预览目录|-] [镜头,...]

  <人物目录>：解压过的 rb_suit_player.glb、rb_suit_hero.glb、rb_suit_elsie.glb（node tools/unpack_glb.mjs 解出来；完整步骤见 Codex_长任务_手部特写动画.md）。
  带 keepPose 的整段镜头可用 node tools/compress_glb.mjs 输入.glb 输出.glb --hand-take 精简关键帧。
  镜头的 options 字典写入清单。keepPose 锁定烘焙姿势，tableDepth / tableZ 指定桌面深度和中心，
  deskFill 为灯在人物局部坐标系的位置，clearRadius 让插镜中心附近的路人暂时避开镜头。距离均以米为单位。
  views 按动画秒数 at 顺序写入各机位，carryProps 让交接对手也带自己的道具。
  quay=[x,y,z,偏航弧度] 把人物、道具和机位一起放进运河舞台的游戏坐标。
  听证会在原舞台时间 span=[起, 止] 内插入近景。more 是本句后续插镜的键，peer 是同框对手的键，
  peerPose=[x,y,z,偏航弧度] 用游戏坐标描述对手站位，默认隔桌相向。
  <章>：hand_shots/ 下的模块名，比如 s09。末尾加 --female 时只导出女性玩家的镜头，
  人物目录另放 rb_suit_female.glb，输出到单独目录，沿用同一把尺和同一份道具轨迹。
  压缩后放到 hands/female/，把 file（加 female/ 前缀）、rig 和 keepPose 写进同一键的 female 子项。
  每个镜头输出 <输出目录>/<章>_<镜头>.glb（人物骨架的一段动画 + 带动画的道具），并更新 <输出目录>/takes.json
 （时长、谁的手、镜头、纸面印什么）。

坐标：人站在原点，脸朝 +Y（游戏里的 -Z），桌面中心在人前方 0.51 米、高 1.086 米（和 story_closeup.js 一致）。
"""
import importlib
import json
import math
import sys
from pathlib import Path

import bpy
from mathutils import Matrix, Vector

HERE = Path(__file__).resolve().parent
sys.path.insert(0, str(HERE))
from hands_lib import Actor, Stage, b2g, bake, base_rows, build_extras, export, key_object, preview  # noqa: E402
from hand_shots.common import TABLE, L, mats  # noqa: E402

ARGS = sys.argv[sys.argv.index("--") + 1:]
FEMALE = "--female" in ARGS
if FEMALE:
    ARGS.remove("--female")
CHARS, OUT, CHAPTER = Path(ARGS[0]), Path(ARGS[1]), ARGS[2]
PREVIEW = ARGS[3] if len(ARGS) > 3 and ARGS[3] != "-" else None
ONLY = ARGS[4].split(",") if len(ARGS) > 4 else None
FPS = 30
CAST = {
    "dan": ("rb_work_dan.glb", .936084, .000867, "Delivery_Male_01_rig"),
    "postman": ("rb_work_postman.glb", .925330, .000857, "Pilot_Male_01_rig"),
    "carver": ("rb_work_carver.glb", .976586, .000904, "Gardener_Male_01_rig"),
    "lawson": ("rb_work_lawson.glb", .987521, .000915, "Male_Adult_02_rig"),
    "victor": ("rb_suit_victor.glb", .965291, .000894, "Business_Male_02_rig"),
    "player": ("rb_suit_player.glb", .99497, .00092, "Business_Male_03_rig"),
    "hero": ("rb_suit_hero.glb", .98536, .00091, "Business_Male_01_rig"),
    "peake": ("rb_work_peake.glb", .928302, .000551, "Male_Adult_07_rig"),
    "brown": ("rb_suit_brown.glb", .948661, -.000162, "Business_Female_02_rig"),
    "granny": ("rb_work_martha.glb", .893161, .000324, "Granny_F09_rig"),
    "fisherman": ("rb_work_joe.glb", .968324, .000897, "Male_Adult_03_rig"),
    "cat": ("cat.glb", 1, 0, "Harbour_shorthair_rig"),
    "elsie": ("rb_suit_elsie.glb", .94808, .00047, "Business_Female_01_rig"),
}
if FEMALE:
    CAST["player"] = ("rb_suit_female.glb", .975298262, .000488418, "Business_Female_03_rig")
mod = importlib.import_module("hand_shots." + CHAPTER)
mod.SRC_DIR = HERE / "tea_sources"
if CHAPTER == "s09":
    # 额外镜头复用 s02 的手型，而 s02 里的笔、砝码取自 s09。基本部件先加载。
    mod.SHOTS.update(importlib.import_module("hand_shots.s09_extras").SHOTS)


def run(key, cls):
    stage = Stage(FPS, cls.seconds)
    glb, scale, off, rig = CAST[cls.actor]
    custom = hasattr(cls, "bake_pose")
    clip = getattr(mod, "CLIP_PREFIX", "hands_") + key
    actor = Actor(stage, CHARS / glb, Vector((0, 0, 0)), 0.0, scale, off, cls.base, hands=not custom)
    shot = cls(stage, actor, mats())
    if not custom:
        rows = base_rows(actor)
        actor.measure_grips(rows[0])
    shot.build()
    if not custom:
        build_extras(actor, shot.lean, shot.grips, rows)
        if hasattr(shot, "measure_pose"):
            shot.measure_pose()
    if not cls.body and not getattr(shot, "options", {}).get("customSet"):
        from hands_lib import prim, material
        top = prim("plane", "dbg_table", material("dbg wood", (.30, .18, .11, 1), .7), size=1)
        top.scale = (1.65, 1.45, 1)
        top.location = TABLE - Vector((0, 0, .0005))
        shot.debug.append(top)
    for o, fn in shot.tracks.values():
        key_object(o, [fn(t) for _, t in stage.times()])
    if custom:
        shot.bake_pose(clip)
    else:
        bake(actor, clip, shot.hand, shot.pole, getattr(shot, "step", 0.))
    if hasattr(shot, "bind_props"):
        for o, frames in shot.bind_props():
            key_object(o, frames)
    if PREVIEW:
        # 静物镜头的游戏机位可能在演员身后，预览也要遵守同一可见性。
        if getattr(shot, "options", {}).get("hideActor"):
            for mesh in actor.meshes:
                mesh.hide_render = True
        n = 9
        ts = [round(cls.seconds * i / (n - 1), 2) for i in range(n)]
        preview(stage, f"{PREVIEW}/{key}", shot.eye, shot.look, ts)
        if shot.side:
            preview(stage, f"{PREVIEW}/{key}", shot.side[0], shot.side[1], ts[1::2], 50, tag="side_")
    for o in shot.debug:
        bpy.data.objects.remove(o)
    arm = actor.arm
    arm.parent = None
    arm.matrix_world = Matrix.Identity(4)
    OUT.mkdir(parents=True, exist_ok=True)
    roots = [o for o in shot.props if o.parent is None or o.parent not in shot.props]
    export([arm] + shot.props, OUT / f"{CHAPTER}_{key}.glb")
    return dict(kind=key, scene=mod.SCENE, file=f"{CHAPTER}_{key}.glb", nodes=getattr(cls, "nodes", None), actor=cls.actor, rig=rig, seconds=cls.seconds, clip=clip, body=cls.body,
                eye=b2g(shot.eye), look=b2g(shot.look),
                eyePortrait=b2g(shot.eye_portrait) if shot.eye_portrait else None,
                papers=shot.papers, table=b2g(TABLE), props=[o.name for o in roots],
                **getattr(shot, "options", {}),
                **{k: vars(cls)[k] for k in ("variants", "nextTake", "partnerTake") if k in vars(cls)})


manifest_path = OUT / "takes.json"
manifest = json.loads(manifest_path.read_text()) if manifest_path.exists() else {}
for key, cls in mod.SHOTS.items():
    if FEMALE and cls.actor != "player":
        continue
    if ONLY and key not in ONLY:
        continue
    name = f"{mod.SCENE}/{key}"
    info = run(key, cls)
    if FEMALE:
        # --hand-take 会省略常量轨道，运行时必须从这套骨架而非上一动作补齐。
        info["keepPose"] = True
    elif "female" in manifest.get(name, {}):
        info["female"] = manifest[name]["female"]
    manifest[name] = info
    for alias in getattr(mod, "ALIASES", {}).get(key, []):
        manifest[f"{alias['scene']}/{alias['kind']}"] = {**info, **alias}
    print("TAKE", key, cls.seconds)
manifest_path.write_text(json.dumps(manifest, ensure_ascii=False, indent=1))
print("DONE")
