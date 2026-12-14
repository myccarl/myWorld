"""手部特写：每个镜头在 Blender 里做成一段真正的动画（手、道具），游戏只照着播。

  blender -b --factory-startup --python tools/blender/author_hands.py -- <人物目录> <输出目录> <章> [预览目录|-] [镜头,...]

  <人物目录>：解压过的 rb_suit_player.glb、rb_suit_hero.glb、rb_suit_elsie.glb（node tools/unpack_glb.mjs 解出来；完整步骤见 Codex_长任务_手部特写动画.md）。
  <章>：hand_shots/ 下的模块名，比如 s09。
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
CHARS, OUT, CHAPTER = Path(ARGS[0]), Path(ARGS[1]), ARGS[2]
PREVIEW = ARGS[3] if len(ARGS) > 3 and ARGS[3] != "-" else None
ONLY = ARGS[4].split(",") if len(ARGS) > 4 else None
FPS = 30
CAST = {
    "player": ("rb_suit_player.glb", .99497, .00092, "Business_Male_03_rig"),
    "hero": ("rb_suit_hero.glb", .98536, .00091, "Business_Male_01_rig"),
    "elsie": ("rb_suit_elsie.glb", .94808, .00047, "Business_Female_01_rig"),
}
mod = importlib.import_module("hand_shots." + CHAPTER)
mod.SRC_DIR = HERE / "tea_sources"


def run(key, cls):
    stage = Stage(FPS, cls.seconds)
    glb, scale, off, rig = CAST[cls.actor]
    actor = Actor(stage, CHARS / glb, Vector((0, 0, 0)), 0.0, scale, off, cls.base)
    shot = cls(stage, actor, mats())
    rows = base_rows(actor)
    actor.measure_grips(rows[0])
    shot.build()
    build_extras(actor, shot.lean, shot.grips, rows)
    if not cls.body:
        from hands_lib import prim, material
        top = prim("plane", "dbg_table", material("dbg wood", (.30, .18, .11, 1), .7), size=1)
        top.scale = (1.65, 1.45, 1)
        top.location = TABLE - Vector((0, 0, .0005))
        shot.debug.append(top)
    for o, fn in shot.tracks.values():
        key_object(o, [fn(t) for _, t in stage.times()])
    bake(actor, "hands_" + key, shot.hand, shot.pole)
    if PREVIEW:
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
    return dict(kind=key, scene=mod.SCENE, file=f"{CHAPTER}_{key}.glb", nodes=getattr(cls, "nodes", None), actor=cls.actor, rig=rig, seconds=cls.seconds, clip="hands_" + key, body=cls.body,
                eye=b2g(shot.eye), look=b2g(shot.look),
                eyePortrait=b2g(shot.eye_portrait) if shot.eye_portrait else None,
                papers=shot.papers, table=b2g(TABLE), props=[o.name for o in roots])


manifest_path = OUT / "takes.json"
manifest = json.loads(manifest_path.read_text()) if manifest_path.exists() else {}
for key, cls in mod.SHOTS.items():
    if ONLY and key not in ONLY:
        continue
    manifest[f"{mod.SCENE}/{key}"] = run(key, cls)
    print("TAKE", key, cls.seconds)
manifest_path.write_text(json.dumps(manifest, ensure_ascii=False, indent=1))
print("DONE")
