"""第 9 章「斟茶」样片：在 Blender 里把整段表演做成真正的动画，游戏只照着播。

  blender -b --factory-startup --python tools/blender/author_tea.py -- <elsie.glb> <player.glb> <输出目录> [预览目录]

  - 人物用游戏里的同一份模型（解压过的 rb_suit_elsie / rb_suit_player），摆在第 9 章门口那两把椅子上；
  - 茶具和折凳：Poly Haven 的 tea_set_01、folding_wooden_stool（CC0），放在 tea_sources/；
  - 埃尔西：手动关键帧。提壶、斟茶、放回、端起杯碟递过去；
  - 玩家：接过杯碟，右手端杯喝一口。喝的那一下，头、颈、上身的动作取自 CMU 动捕 79_38
   （drinking water，mocap.cs.cmu.edu），按茶杯的幅度缩小，时间按喝茶的节奏对齐；
  - 道具是主导：先算出茶壶、杯、碟每一帧在哪，手用 IK 去握；最后把整段烘焙成普通的骨骼动画。

  输出：<输出目录>/tea_elsie.glb、tea_player.glb（只有骨架和一段动画），tea_props.glb（茶具、折凳、茶水，带动画）。
  坐标就是游戏世界坐标（门口那一场的位置），游戏不需要再对位。
"""
import math
import sys
from pathlib import Path

import bpy
import numpy as np
from mathutils import Matrix, Quaternion, Vector

HERE = Path(__file__).resolve().parent
sys.path.insert(0, str(HERE))
import cmu_amc  # noqa: E402

ARGS = sys.argv[sys.argv.index("--") + 1:]
ELSIE_GLB, PLAYER_GLB, OUT = ARGS[:3]
PREVIEW = ARGS[3] if len(ARGS) > 3 else None
SRC = HERE / "tea_sources"
FPS = 30
END = 9.3
N = round(END * FPS)
UP = Vector((0, 0, 1))


def g2b(x, y, z):
    """游戏坐标（Y 朝上）→ Blender（Z 朝上）。"""
    return Vector((x, -z, y))


def frame_of(h):
    """游戏里朝向 heading 的人：面前、右手边（Blender 世界坐标）。"""
    return Vector((-math.sin(h), math.cos(h), 0)), Vector((math.cos(h), math.sin(h), 0))


def ease(t, a, b):
    if b <= a:
        return float(t >= b)
    u = min(1, max(0, (t - a) / (b - a)))
    return u * u * (3 - 2 * u)


def rot(axis, deg):
    return Quaternion(axis.normalized(), math.radians(deg))


def slerpq(q, k):
    return Quaternion().slerp(q, k)


# ---------------- 场景 ----------------
# 第 9 章门口（shop_scenes.arrange 的 doorstep）：两人对坐。数值从游戏里读出来。
CAST = {
    "elsie": dict(glb=ELSIE_GLB, pos=g2b(11.39, .0706, 4.16), h=1.12, scale=.94808, off=.00047),
    "player": dict(glb=PLAYER_GLB, pos=g2b(10.31, .0671, 4.04), h=-1.17, scale=.99497, off=.00092),
}

bpy.ops.wm.read_factory_settings(use_empty=True)
scene = bpy.context.scene
scene.render.fps = FPS
scene.frame_start, scene.frame_end = 0, N


def load_char(key):
    c = CAST[key]
    before = set(bpy.data.objects)
    acts_before = set(bpy.data.actions)
    bpy.ops.import_scene.gltf(filepath=c["glb"])
    new = [o for o in bpy.data.objects if o not in before]
    acts = {a.name.split(".")[0]: a for a in bpy.data.actions if a not in acts_before}
    root = bpy.data.objects.new(key + "_root", None)
    scene.collection.objects.link(root)
    root.location = c["pos"] + Vector((0, 0, c["off"]))
    root.rotation_euler = (0, 0, c["h"] + math.pi)
    root.scale = (c["scale"],) * 3
    arm = None
    for o in new:
        if o.type == "ARMATURE":
            arm = o
        if o.parent is None:
            o.parent = root
        if o.type == "MESH" and o.parent is None:
            o.hide_render = True
    for o in new:
        if o.type == "MESH" and not o.find_armature():
            o.hide_render = True  # 眼镜之类的代理小球
    arm.animation_data_create()
    arm.animation_data.action = None
    c.update(arm=arm, acts=acts, root=root)
    c["fwd"], c["right"] = frame_of(c["h"])
    return arm


for k in CAST:
    load_char(k)
bpy.context.view_layer.update()


def import_props():
    before = set(bpy.data.objects)
    bpy.ops.import_scene.gltf(filepath=str(SRC / "tea_set_01" / "tea_set_01_1k.gltf"))
    bpy.ops.import_scene.gltf(filepath=str(SRC / "folding_wooden_stool" / "stool.gltf"))
    new = [o for o in bpy.data.objects if o not in before]
    keep = {"tea_set_01_teapot_01": "teapot", "tea_set_01_teapot_01_lid": "teapot_lid",
            "tea_set_01_cup_small_01": "cup", "tea_set_01_saucer_circular_04": "saucer"}
    props = {}
    for o in new:
        if o.type != "MESH":
            continue
        if o.name in keep:
            props[keep[o.name]] = o
        elif "stool" in o.name.lower():
            props.setdefault("stool_parts", []).append(o)
        else:
            bpy.data.objects.remove(o)
    # 把每件的原点放到底面中心、去掉导入时的旋转缩放，局部轴 = 世界轴
    for name, o in list(props.items()):
        if name == "stool_parts":
            continue
        mw = o.matrix_world.copy()
        o.parent = None
        o.matrix_world = mw
    for o in [p for k, p in props.items() if k != "stool_parts"] + props["stool_parts"]:
        bpy.context.view_layer.objects.active = o
        for s in bpy.context.selected_objects:
            s.select_set(False)
        o.select_set(True)
        bpy.ops.object.transform_apply(location=False, rotation=True, scale=True)
    stool_parts = props.pop("stool_parts")
    if len(stool_parts) > 1:
        for s in bpy.context.selected_objects:
            s.select_set(False)
        for o in stool_parts:
            o.select_set(True)
        bpy.context.view_layer.objects.active = stool_parts[0]
        bpy.ops.object.join()
    stool = stool_parts[0]
    stool.name = "tea_stool"
    for name, o in props.items():
        o.name = "tea_" + name
    # 茶壶盖跟着壶走
    lid, pot = props["teapot_lid"], props["teapot"]
    base = pot.location.copy()
    lid_off = lid.location - base
    props["stool"] = stool
    return props, lid_off


props, LID_OFF = import_props()


def bbox(o):
    vs = [o.matrix_world @ v.co for v in o.data.vertices]
    return (Vector([min(v[i] for v in vs) for i in range(3)]), Vector([max(v[i] for v in vs) for i in range(3)]))


def recenter(o):
    """原点放到底面中心（不动网格在世界里的位置），返回底面中心。"""
    lo, hi = bbox(o)
    c = Vector(((lo.x + hi.x) / 2, (lo.y + hi.y) / 2, lo.z))
    o.data.transform(Matrix.Translation(-(c - o.location)))
    o.location = c
    return lo, hi


for k in ("teapot", "cup", "saucer", "stool"):
    recenter(props[k])
lid = props["teapot_lid"]
lid.parent = None
lid.data.transform(Matrix.Translation(lid.location - props["teapot"].location))
lid.location = props["teapot"].location
lid.parent = props["teapot"]
lid.matrix_parent_inverse = Matrix.Identity(4)
lid.location = (0, 0, 0)
STOOL_TOP = bbox(props["stool"])[1].z - props["stool"].location.z

# 茶壶：+y 是壶把，-y 是壶嘴（量过网格）
SPOUT = Vector((0, -.139, .114))
POT_GRIP = Vector((0, .124, .074))
CUP_GRIP = Vector((0, .112, .046))
CUP_ON_SAUCER = .010

# 茶水：杯里的水面、壶嘴流下来的那一道
bpy.ops.mesh.primitive_cylinder_add(vertices=24, radius=.043, depth=.002)
tea = bpy.context.object
tea.name = "tea_surface"
bpy.ops.mesh.primitive_cylinder_add(vertices=8, radius=.0035, depth=1)
stream = bpy.context.object
stream.name = "tea_stream"
stream.data.transform(Matrix.Translation((0, 0, -.5)))  # 原点在上端，沿 -z 伸出 1 米
for o, col in ((tea, (.32, .14, .05, 1)), (stream, (.42, .2, .08, 1))):
    m = bpy.data.materials.new(o.name)
    m.diffuse_color = col
    m.roughness = .15
    o.data.materials.append(m)
props["tea"] = tea
props["stream"] = stream

E, P = CAST["elsie"], CAST["player"]
Ep, fE, rE = E["pos"], E["fwd"], E["right"]
Pp, fP, rP = P["pos"], P["fwd"], P["right"]
FLOOR = Ep.z


def yaw_to(local_axis, world_dir):
    """绕竖轴转，让局部的某个水平方向对准 world_dir。"""
    a = math.atan2(local_axis.y, local_axis.x)
    b = math.atan2(world_dir.y, world_dir.x)
    return Quaternion(UP, b - a)


# 折凳在埃尔西右前方，茶壶在凳子靠她那头，杯碟在靠玩家那头
STOOL = Ep + rE * .48 + fE * .40
STOOL.z = FLOOR
STOOL_Q = yaw_to(Vector((1, 0, 0)), rE)
TOP = FLOOR + STOOL_TOP
POT_REST = Ep + rE * .47 + fE * .27
POT_REST.z = TOP
POT_REST_Q = yaw_to(Vector((0, 1, 0)), -fE)  # 壶把朝她
SAUCER_REST = Ep + rE * .37 + fE * .50
SAUCER_REST.z = TOP
SAUCER_Q = yaw_to(Vector((0, 1, 0)), rP)  # 杯把始终在玩家右手边
dirEP = (Pp - Ep)
dirEP.z = 0
dirEP.normalize()
HANDOVER = Ep + dirEP * .56 + rE * .04
HANDOVER.z = FLOOR + .76
HOLD = Pp + fP * .31 - rP * .03
HOLD.z = FLOOR + .66

# ---------------- 时间表（秒） ----------------
T = dict(
    pot_reach=(.35, .9), pot_lift=(.9, 1.45), tilt=(1.45, 1.85), pour=(1.6, 2.65), untilt=(2.65, 2.95),
    pot_back=(2.95, 3.45), to_saucer=(3.45, 4.0), carry=(4.0, 4.8), p_reach=(4.35, 4.85), e_release=(4.95, 5.5),
    to_hold=(5.0, 5.6), cup_reach=(5.5, 6.0), lift=(6.0, 6.7), sip=(6.7, 7.8), lower=(7.8, 8.6), cup_release=(8.6, 9.1))

# 动捕：CMU 79_38「喝水」，按喝茶的节奏分段对齐（游戏秒 → 动捕秒）
WARP = [(6.0, 2.2), (6.7, 5.2), (7.8, 6.3), (8.6, 8.2)]
mb, mh, mlen = cmu_amc.read_asf(str(SRC / "cmu_79" / "79.asf"))
mfr = cmu_amc.read_amc(str(SRC / "cmu_79" / "79_38.amc"))
MSCALE = .0254 / mlen


def warp(t):
    if t <= WARP[0][0]:
        return WARP[0][1]
    for (a, x), (b, y) in zip(WARP, WARP[1:]):
        if t <= b:
            return x + (y - x) * (t - a) / (b - a)
    return WARP[-1][1]


def mocap(tm):
    i = tm * 120 / 2  # 79 号是 60 fps
    k = min(len(mfr) - 2, int(i))
    w = i - k
    R0, E0 = cmu_amc.fk(mb, mh, mfr[k], MSCALE)
    R1, E1 = cmu_amc.fk(mb, mh, mfr[k + 1], MSCALE)
    return R0 if w < .5 else R1, {n: E0[n] * (1 - w) + E1[n] * w for n in E0}


REF_R, REF_E = mocap(WARP[0][1])
PEAK_Y = max(mocap(t / 10)[1]["rhand"][1] for t in range(22, 82))
# CMU 根节点的局部轴：x = 左，y = 上，z = 前。换到玩家身上
M_P = Matrix((tuple(-rP), tuple(UP), tuple(fP))).transposed()
MOCAP_BONES = [("spine_01", "lowerback", .3), ("spine_02", "upperback", .3), ("spine_03", "thorax", .3),
               ("neck_01", "lowerneck", .32), ("head", "head", .32)]


def mocap_world_deltas(t):
    """玩家喝茶那一下：每节骨头相对喝之前的世界旋转变化（四元数，Blender 世界）。"""
    fade = 1 - ease(t, 8.6, 9.0)
    if t <= WARP[0][0] or fade <= 0:
        return {}
    R, _ = mocap(warp(t))
    out = {}
    for game, cmu, k in MOCAP_BONES:
        rel = R["root"].T @ R[cmu]
        rel0 = REF_R["root"].T @ REF_R[cmu]
        D = Matrix((rel @ rel0.T).tolist())
        W = (M_P @ D @ M_P.transposed()).to_quaternion()
        out[game] = slerpq(W, k * fade)
    return out


def mocap_progress(t):
    """端杯上嘴的快慢：用动捕里手抬高的进度。"""
    _, Em = mocap(warp(t))
    return min(1, max(0, (Em["rhand"][1] - REF_E["rhand"][1]) / (PEAK_Y - REF_E["rhand"][1])))


# ---------------- 求值工具 ----------------
def evaluate(arm, f, names):
    scene.frame_set(f)
    dg = bpy.context.evaluated_depsgraph_get()
    ae = arm.evaluated_get(dg)
    return {n: (ae.matrix_world @ ae.pose.bones[n].matrix) for n in names}


def unscaled(m):
    loc, q, _ = m.decompose()
    return loc, q


def setup_sit(c):
    arm = c["arm"]
    sit = c["acts"]["sit"]
    tr = arm.animation_data.nla_tracks.new()
    tr.name = "sit"
    st = tr.strips.new("sit", 0, sit)
    if hasattr(st, "action_slot") and sit.slots:
        st.action_slot = sit.slots[0]
    length = st.action_frame_end - st.action_frame_start
    st.repeat = max(1, math.ceil((N + 2) / max(1, length)))
    st.extrapolation = "HOLD"
    st.blend_type = "REPLACE"
    c["sit_track"] = tr


for c in CAST.values():
    setup_sit(c)

FINGERS = ("index", "middle", "ring", "pinky")


def hand_rest(arm, s):
    """手的静止姿势：手指方向 f、食指到小指 side、掌心 n，掌心中点相对手腕的位置（都按手骨的局部记）。"""
    mw = arm.matrix_world
    b = arm.data.bones
    P = lambda n: mw @ b[n].head_local
    wrist = P("hand_" + s)
    knuckles = sum((P(f"{f}_01_{s}") for f in FINGERS), Vector()) / 4
    f = (P(f"middle_01_{s}") - wrist).normalized()
    side = P(f"index_01_{s}") - P(f"pinky_01_{s}")
    side = (side - f * side.dot(f)).normalized()
    n = f.cross(side)
    thumb = P(f"thumb_02_{s}") - wrist
    if n.dot(thumb) < 0:
        n = -n
    F = Matrix((tuple(f), tuple(side), tuple(n))).transposed()
    Rb = (mw @ b["hand_" + s].matrix_local).to_quaternion()
    palm = wrist.lerp(knuckles, .55) + n * .022
    palm_local = F.transposed() @ (palm - wrist)
    curl = f.cross(n)  # 绕这个轴转，手指往掌心弯
    return dict(F=F, Rb=Rb, palm=palm_local, curl_local=Rb.inverted() @ curl, det=F.determinant())


for c in CAST.values():
    c["hands"] = {s: hand_rest(c["arm"], s) for s in ("l", "r")}


def hand_target(c, s, palm_world, n=None, f=None, side=None):
    """给定掌心位置和掌心朝向，求手腕位置和手骨的世界旋转。"""
    hr = c["hands"][s]
    if f is None:
        side = (side - n * side.dot(n)).normalized()
        f = side.cross(n)
        if hr["det"] < 0:
            f = -f  # 左右手镜像：给定的是掌心和食指那一侧，手指往哪边伸由手本身决定
    else:
        f = (f - n * f.dot(n)).normalized()
        side = n.cross(f)
        if hr["det"] < 0:
            side = -side
    Fd = Matrix((tuple(f), tuple(side), tuple(n))).transposed()
    Rd = (Fd @ hr["F"].transposed()).to_quaternion() @ hr["Rb"]
    wrist = palm_world - Fd @ hr["palm"]
    return wrist, Rd


# ---------------- 道具轨迹 ----------------
def pose_m(loc, q):
    return Matrix.Translation(loc) @ q.to_matrix().to_4x4()


def arc(a, b, u, lift):
    p = a.lerp(b, u)
    p.z += lift * math.sin(math.pi * u)
    return p


def pot_pour_pose(cup_world_top, tilt):
    d = (-rE * .6 + fE * .8).normalized()
    yaw = yaw_to(Vector((0, -1, 0)), d)
    axis = UP.cross(d)
    q = rot(axis, tilt) @ yaw
    tip = cup_world_top + UP * (.085 - .025 * tilt / 55)
    return tip - q @ SPOUT, q


def saucer_world(t):
    a, b = T["carry"]
    if t < a:
        return SAUCER_REST.copy(), SAUCER_Q
    if t < b:
        return arc(SAUCER_REST, HANDOVER, ease(t, a, b), .07), SAUCER_Q
    a2, b2 = T["to_hold"]
    if t < a2:
        return HANDOVER.copy(), SAUCER_Q
    return arc(HANDOVER, HOLD, ease(t, a2, b2), .02), SAUCER_Q


def cup_on_saucer(t):
    s, q = saucer_world(t)
    return s + UP * CUP_ON_SAUCER, q


MOUTH = {}


def cup_world(t):
    base, q0 = cup_on_saucer(t)
    a, b = T["lift"][0], T["lower"][1]
    if t <= a or t >= b:
        return base, q0
    mouth = MOUTH[round(t * FPS)]
    sip = ease(t, T["sip"][0], T["sip"][0] + .35) * (1 - ease(t, T["sip"][1] - .3, T["sip"][1]))
    tilt = 16 + 26 * sip
    q = rot(rP, tilt) @ q0
    rim = q0.inverted() @ (-fP * .051) + Vector((0, 0, .066))
    at_mouth = mouth - q @ rim - UP * .004
    if t < T["sip"][0]:
        u = mocap_progress(t) if t > T["lift"][0] + .05 else 0
        u = max(u, ease(t, *T["lift"]) * .999)
        p = base.lerp(at_mouth, u)
        p += fP * .05 * math.sin(math.pi * u)
        return p, q0.slerp(q, u)
    if t <= T["sip"][1]:
        return at_mouth, q
    u = ease(t, *T["lower"])
    p = at_mouth.lerp(base, u)
    p += fP * .05 * math.sin(math.pi * u)
    return p, q.slerp(q0, u)


def pot_world(t, cup_top):
    if t < T["pot_lift"][0] or t >= T["pot_back"][1]:
        return POT_REST.copy(), POT_REST_Q
    pour_tilt = 55 * ease(t, *T["tilt"]) * (1 - ease(t, *T["untilt"]))
    loc, q = pot_pour_pose(cup_top, pour_tilt)
    if t < T["pot_lift"][1]:
        u = ease(t, *T["pot_lift"])
        return arc(POT_REST, loc, u, .06), POT_REST_Q.slerp(q, u)
    if t >= T["pot_back"][0]:
        u = ease(t, *T["pot_back"])
        return arc(loc, POT_REST, u, .05), q.slerp(POT_REST_Q, u)
    return loc, q


def tea_level(t):
    lv = ease(t, T["pour"][0] + .1, T["pour"][1])
    return lv * (1 - .25 * ease(t, T["sip"][0] + .3, T["sip"][1] - .2))


# ---------------- 第一遍：只坐着，量出各骨头 ----------------
def all_bones(arm):
    return [b.name for b in arm.data.bones]


base = {k: [] for k in CAST}
for f in range(N + 1):
    for k, c in CAST.items():
        base[k].append(evaluate(c["arm"], f, all_bones(c["arm"])))

# ---------------- 叠加层：身体前倾、低头、手指握、喝茶的动捕 ----------------
GRIPS = {
    "pot": dict(index=(45, 60, 35), middle=(55, 65, 35), ring=(60, 65, 35), pinky=(60, 65, 35), thumb=(10, 15, 15)),
    "rim": dict(index=(18, 25, 15), middle=(20, 25, 15), ring=(22, 25, 15), pinky=(22, 25, 15), thumb=(5, 10, 10)),
    "palm": dict(index=(8, 12, 8), middle=(8, 12, 8), ring=(10, 12, 8), pinky=(10, 12, 8), thumb=(0, 5, 5)),
    "cup": dict(index=(50, 70, 40), middle=(45, 55, 30), ring=(70, 80, 40), pinky=(75, 80, 40), thumb=(15, 20, 20)),
}


def grip_weights(key, t):
    """每只手每一时刻在用哪种握法、用几成。"""
    out = []
    if key == "elsie":
        out.append(("r", "pot", ease(t, .55, .9) * (1 - ease(t, 3.45, 3.7))))
        out.append(("r", "rim", ease(t, 3.7, 4.0) * (1 - ease(t, *T["e_release"]))))
    else:
        out.append(("l", "palm", ease(t, *T["p_reach"])))
        out.append(("r", "cup", ease(t, 5.75, 6.0) * (1 - ease(t, 8.6, 8.85))))
    return out


def lean_deltas(key, t):
    """叠加的身体动作，按骨头给出世界空间的相对旋转。"""
    c = CAST[key]
    f_, r_ = c["fwd"], c["right"]
    d = {}

    def add(b, q):
        d[b] = q @ d.get(b, Quaternion())

    if key == "elsie":
        reach = ease(t, .3, .9) * (1 - ease(t, 2.95, 3.5))
        reach2 = ease(t, 3.4, 4.0) * (1 - ease(t, 4.9, 5.7))
        carry = ease(t, 4.0, 4.8) * (1 - ease(t, 4.9, 5.7))
        down = ease(t, .3, .8) * (1 - ease(t, 1.1, 1.5)) + ease(t, 2.95, 3.3) * (1 - ease(t, 3.5, 3.9))  # 弯腰够壶、放壶
        pitch = 9 * reach + 10 * reach2 + 4 * carry + 6 * down
        side = 9 * reach + 7 * reach2 * (1 - carry) + 10 * down
        for b in ("spine_02", "spine_03"):
            add(b, rot(r_, -pitch / 2) @ rot(f_, side / 2))
        add("head", rot(r_, -(14 * ease(t, .5, 1.1) * (1 - ease(t, 2.9, 3.3)) + 8 * reach2 * (1 - carry))))
    else:
        watch = ease(t, 1.1, 1.7) * (1 - ease(t, 2.8, 3.4))
        recv = ease(t, 4.2, 4.8) * (1 - ease(t, 5.2, 5.9))
        for b in ("spine_02", "spine_03"):
            add(b, rot(r_, -(6 * recv) / 2))
        add("head", rot(r_, -(9 * watch + 8 * recv)))
    return d


def build_extras(key):
    c = CAST[key]
    arm = c["arm"]
    act = bpy.data.actions.new(key + "_extra")
    arm.animation_data.action = act
    keys = {}
    for f in range(N + 1):
        t = f / FPS
        G = base[key][f]
        # 前倾、低头是每节自己的量；喝茶的动捕是整条链的累计量，换成每节相对上一节
        rel = lean_deltas(key, t)
        mo = mocap_world_deltas(t) if key == "player" else {}
        chain = ["spine_01", "spine_02", "spine_03", "neck_01", "head"]
        for i, b in enumerate(chain):
            if b in mo:
                prev = mo[chain[i - 1]] if i else Quaternion()
                rel[b] = rel.get(b, Quaternion()) @ (prev.inverted() @ mo[b])
        for b, X in rel.items():
            Gq = unscaled(G[b])[1]
            keys.setdefault(b, []).append((f, (Gq.inverted() @ X @ Gq).normalized()))
        for s, grip, w in grip_weights(key, t):
            if w <= 0:
                continue
            hr = c["hands"][s]
            Gh = unscaled(G["hand_" + s])[1]
            axis_w = Gh @ hr["curl_local"]
            for fin, angles in GRIPS[grip].items():
                for j, a in enumerate(angles):
                    b = f"{fin}_0{j + 1}_{s}"
                    Gq = unscaled(G[b])[1]
                    ax = axis_w if fin != "thumb" else (Gh @ hr["curl_local"])
                    X = rot(ax, a * w * (.6 if fin == "thumb" else 1))
                    keys.setdefault(b, []).append((f, (Gq.inverted() @ X @ Gq).normalized()))
    # 同一帧同一骨头的几份叠在一起；没写到的帧是单位旋转
    for b, lst in keys.items():
        per = {}
        for f, q in lst:
            per[f] = per.get(f, Quaternion()) @ q
        path = f'pose.bones["{b}"].rotation_quaternion'
        for i in range(4):
            fc = act.fcurve_ensure_for_datablock(arm, path, index=i, group_name=b)
            fc.keyframe_points.add(N + 1)
            co = []
            for f in range(N + 1):
                q = per.get(f, Quaternion())
                co += [f, q[i]]
            fc.keyframe_points.foreach_set("co", co)
            for kp in fc.keyframe_points:
                kp.interpolation = "LINEAR"
            fc.update()
    tr = arm.animation_data.nla_tracks.new(prev=c["sit_track"])
    tr.name = "extra"
    st = tr.strips.new("extra", 0, act)
    if hasattr(st, "action_slot") and act.slots:
        st.action_slot = act.slots[0]
    st.blend_type = "COMBINE"
    st.extrapolation = "HOLD"
    arm.animation_data.action = None


for k in CAST:
    build_extras(k)

# ---------------- 第二遍：坐姿 + 叠加层，量嘴、肩 ----------------
mid = {k: [] for k in CAST}
need = ["Bip01 MUpperLip", "Bip01 MBottomLip", "upperarm_l", "upperarm_r", "head"]
for f in range(N + 1):
    for k, c in CAST.items():
        mid[k].append(evaluate(c["arm"], f, need))
for f in range(N + 1):
    m = mid["player"][f]
    MOUTH[f] = (m["Bip01 MUpperLip"].translation * .5 + m["Bip01 MBottomLip"].translation * .5) + fP * .006

# ---------------- 道具关键帧 ----------------
def key_object(o, mats):
    act = bpy.data.actions.new(o.name + "_anim")
    o.animation_data_create()
    o.animation_data.action = act
    o.rotation_mode = "QUATERNION"
    chans = [("location", 3), ("rotation_quaternion", 4), ("scale", 3)]
    curves = {}
    for path, n in chans:
        for i in range(n):
            curves[(path, i)] = act.fcurve_ensure_for_datablock(o, path, index=i)
            curves[(path, i)].keyframe_points.add(len(mats))
    data = {key: [] for key in curves}
    for f, m in enumerate(mats):
        loc, q, sc = m.decompose()
        for (path, i) in curves:
            v = {"location": loc, "rotation_quaternion": q, "scale": sc}[path][i]
            data[(path, i)] += [f, v]
    for key, fc in curves.items():
        fc.keyframe_points.foreach_set("co", data[key])
        for kp in fc.keyframe_points:
            kp.interpolation = "LINEAR"
        fc.update()
    o.animation_data.action = act


pot_m, cup_m, saucer_m, tea_m, stream_m = [], [], [], [], []
for f in range(N + 1):
    t = f / FPS
    cl, cq = cup_world(t)
    cup_m.append(pose_m(cl, cq))
    sl, sq = saucer_world(t)
    saucer_m.append(pose_m(sl, sq))
    cup_top = cl + cq @ Vector((0, 0, .066))
    pl, pq = pot_world(t, cup_on_saucer(t)[0] + UP * .066)
    pot_m.append(pose_m(pl, pq))
    lv = tea_level(t)
    tea_m.append(pose_m(cl + cq @ Vector((0, 0, .012 + .046 * lv)), cq) @ Matrix.Diagonal((.72 + .28 * lv, .72 + .28 * lv, 1 if lv > .02 else 1e-4, 1)))
    pouring = T["pour"][0] < t < T["pour"][1]
    tip = pl + pq @ SPOUT
    surf = cl + cq @ Vector((0, 0, .012 + .046 * lv))
    d = tip - surf
    q = Vector((0, 0, 1)).rotation_difference(d.normalized())
    stream_m.append(Matrix.Translation(tip) @ q.to_matrix().to_4x4() @ Matrix.Diagonal((1, 1, d.length, 1) if pouring else (1e-4, 1e-4, 1e-4, 1)))
key_object(props["teapot"], pot_m)
key_object(props["cup"], cup_m)
key_object(props["saucer"], saucer_m)
key_object(props["tea"], tea_m)
key_object(props["stream"], stream_m)
props["stool"].rotation_mode = "QUATERNION"
props["stool"].location = STOOL
props["stool"].rotation_quaternion = STOOL_Q

# ---------------- 手：两节 IK 去握道具（自己解，不用 Blender 的 IK：这套骨头的尾巴是导入时猜的） ----------------
def hand_path(key, s, t):
    """返回 (掌心位置, 掌心朝向 n, 侧向/手指方向, 影响度)。"""
    c = CAST[key]
    if key == "elsie" and s == "r":
        pl, pq = Matrix(pot_m[min(N, round(t * FPS))]).decompose()[:2]
        pot = (pl + pq @ POT_GRIP, pq @ Vector((0, -1, 0)), pq @ Vector((0, 0, 1)), "side")
        sl, sq = Matrix(saucer_m[min(N, round(t * FPS))]).decompose()[:2]
        toward = (Ep - sl)
        toward.z = 0
        toward.normalize()
        rim = (sl + toward * .09, UP.copy(), -toward, "f")
        if t < T["to_saucer"][0]:
            g = pot
        elif t < T["to_saucer"][1]:
            u = ease(t, *T["to_saucer"])
            return blend(pot, rim, u, .07), 1
        else:
            g = rim
        w = ease(t, *T["pot_reach"]) * (1 - ease(t, *T["e_release"]))
        return g, w
    if key == "player" and s == "l":
        sl, sq = Matrix(saucer_m[min(N, round(t * FPS))]).decompose()[:2]
        away = (sl - Pp)
        away.z = 0
        away.normalize()
        return (sl - away * .015 - UP * .016, UP.copy(), away, "f"), ease(t, *T["p_reach"])
    if key == "player" and s == "r":
        cl, cq = Matrix(cup_m[min(N, round(t * FPS))]).decompose()[:2]
        g = (cl + cq @ CUP_GRIP, cq @ Vector((0, -1, 0)), cq @ Vector((0, 0, 1)), "side")
        return g, ease(t, *T["cup_reach"]) * (1 - ease(t, *T["cup_release"]))
    return None, 0


def blend(a, b, u, lift):
    p = arc(a[0], b[0], u, lift)
    n = a[1].lerp(b[1], u).normalized()
    return (p, n, a, b, u)


def resolve(c, s, g):
    if len(g) == 5:  # 两种握法之间
        p, n, a, b, u = g
        wa, qa = resolve(c, s, a)
        wb, qb = resolve(c, s, b)
        return wa.lerp(wb, u) + (p - a[0].lerp(b[0], u)), qa.slerp(qb, u)
    p, n, v, kind = g
    if kind == "side":
        return hand_target(c, s, p, n=n, side=v)
    return hand_target(c, s, p, n=n, f=v)



USED = [("elsie", "r"), ("player", "l"), ("player", "r")]


def mat3(q):
    return q.to_matrix()


def two_bone(S, E0, W0, T, pole):
    """肩 S、肘 E0、腕 W0 → 腕到 T。返回上臂、小臂各自的世界旋转增量。"""
    a, b = (E0 - S).length, (W0 - E0).length
    d = max(abs(a - b) + 1e-4, min(a + b - 1e-4, (T - S).length))
    u = (T - S).normalized()
    v = pole - S
    v = (v - u * v.dot(u))
    if v.length < 1e-6:
        v = (E0 - S) - u * (E0 - S).dot(u)
    v.normalize()
    ca = (a * a + d * d - b * b) / (2 * a * d)
    E1 = S + u * a * ca + v * a * math.sqrt(max(0, 1 - ca * ca))
    W1 = S + u * d

    def frame(x, y):
        x = x.normalized()
        z = x.cross(y)
        if z.length < 1e-6:
            return None
        z.normalize()
        return Matrix((tuple(x), tuple(z.cross(x)), tuple(z))).transposed()

    F0, F1 = frame(E0 - S, W0 - S), frame(E1 - S, W1 - S)
    du = (F1 @ F0.transposed()).to_quaternion() if F0 and F1 else (E0 - S).rotation_difference(E1 - S)
    dl = (du @ (W0 - E0)).rotation_difference(W1 - E1)
    return du, dl


def descendants(arm, name):
    out = []
    for b in arm.data.bones[name].children_recursive:
        out.append(b.name)
    return out


def bake(key):
    """坐姿 + 叠加层（Blender 求值）→ 再把握道具的胳膊解出来 → 写成一段普通的骨骼动画。"""
    c = CAST[key]
    arm = c["arm"]
    names = [b.name for b in arm.data.bones]
    rest = {n: arm.data.bones[n].matrix_local.copy() for n in names}
    parent = {n: (arm.data.bones[n].parent.name if arm.data.bones[n].parent else None) for n in names}
    Warm = arm.matrix_world.copy()
    Winv = Warm.inverted()
    Rarm = Warm.to_quaternion()
    sides = [s for k, s in USED if k == key]
    rows = []
    for f in range(N + 1):
        t = f / FPS
        scene.frame_set(f)
        ae = arm.evaluated_get(bpy.context.evaluated_depsgraph_get())
        pose = {n: ae.pose.bones[n].matrix.copy() for n in names}  # 骨架空间
        for s in sides:
            g, w = hand_path(key, s, t)
            if w <= 1e-4:
                continue
            wrist_w, hand_q_w = resolve(c, s, g)
            up_n, lo_n, ha_n = "upperarm_" + s, "lowerarm_" + s, "hand_" + s
            S, E0, W0 = pose[up_n].translation, pose[lo_n].translation, pose[ha_n].translation
            sign = 1 if s == "r" else -1
            sh_w = Warm @ S
            # 肘的朝向：端杯上嘴那只手肘要往下垂，不然一抬杯整条胳膊就横到脸前
            pd, po, pf = (.9, .30, .05) if (key, s) == ("player", "r") else (.42, .34, -.12)
            pole_w = sh_w - UP * pd + c["right"] * sign * po + c["fwd"] * pf
            du, dl = two_bone(S, E0, W0, Winv @ wrist_w, Winv @ pole_w)
            # 肘的朝向：端杯上嘴那只手肘要往下垂，不然一抬杯整条胳膊就横到脸前
            pd, po, pf = (.9, .30, .05) if (key, s) == ("player", "r") else (.42, .34, -.12)
            pole_w = sh_w - UP * pd + c["right"] * sign * po + c["fwd"] * pf
            du, dl = two_bone(S, E0, W0, Winv @ wrist_w, Winv @ pole_w)
            if f in (132, 192, 216) and key == "player" and s == "r":
                fw, rr = c["fwd"], c["right"]
                loc = lambda v: tuple(round(x, 2) for x in ((Warm @ v - sh_w).dot(fw), (Warm @ v - sh_w).dot(rr), (Warm @ v - sh_w).z))
                E1 = S + du @ (E0 - S)
                print("ARM", f, "elbow0", loc(E0), "wrist0", loc(W0), "elbow1", loc(E1), "target", loc(Winv @ wrist_w), "pole", loc(Winv @ pole_w), "palm", tuple(round(x, 2) for x in ((g[0] - sh_w).dot(fw), (g[0] - sh_w).dot(rr), (g[0] - sh_w).z)) if len(g) == 4 else None)
            du, dl = slerpq(du, w), slerpq(dl, w)
            old = {n: pose[n].copy() for n in [up_n, lo_n, ha_n] + descendants(arm, ha_n)}
            Mu = pose[up_n]
            Mu_new = Matrix.Translation(S) @ (du @ Mu.to_quaternion()).to_matrix().to_4x4() @ Matrix.Diagonal(Mu.to_scale().to_4d())
            E1 = S + du @ (E0 - S)
            Ml = pose[lo_n]
            Ml_new = Matrix.Translation(E1) @ (dl @ du @ Ml.to_quaternion()).to_matrix().to_4x4() @ Matrix.Diagonal(Ml.to_scale().to_4d())
            W1 = E1 + (dl @ du) @ (W0 - E0)
            Mh = pose[ha_n]
            want = Rarm.inverted() @ hand_q_w
            hq = (dl @ du @ Mh.to_quaternion()).slerp(want, w)
            Mh_new = Matrix.Translation(W1) @ hq.to_matrix().to_4x4() @ Matrix.Diagonal(Mh.to_scale().to_4d())
            pose[up_n], pose[lo_n], pose[ha_n] = Mu_new, Ml_new, Mh_new
            rel = Mh_new @ old[ha_n].inverted()
            for n in descendants(arm, ha_n):
                pose[n] = rel @ old[n]
        row = {}
        for n in names:
            p = parent[n]
            if p:
                basis = (rest[p].inverted() @ rest[n]).inverted() @ pose[p].inverted() @ pose[n]
            else:
                basis = rest[n].inverted() @ pose[n]
            row[n] = basis.decompose()
        rows.append(row)
    for tr in list(arm.animation_data.nla_tracks):
        arm.animation_data.nla_tracks.remove(tr)
    act = bpy.data.actions.new("tea_" + ("pour" if key == "elsie" else "sip"))
    arm.animation_data.action = act
    for n in names:
        prev = None
        for f in range(N + 1):
            q = rows[f][n][1]
            if prev is not None and prev.dot(q) < 0:
                q = -q
            rows[f][n] = (rows[f][n][0], q, rows[f][n][2])
            prev = q
        for path, idx, size in (("location", 0, 3), ("rotation_quaternion", 1, 4)):
            if path == "location" and n != "pelvis":
                continue
            for i in range(size):
                fc = act.fcurve_ensure_for_datablock(arm, f'pose.bones["{n}"].{path}', index=i, group_name=n)
                fc.keyframe_points.add(N + 1)
                fc.keyframe_points.foreach_set("co", [v for f in range(N + 1) for v in (f, rows[f][n][idx][i])])
                fc.update()
    arm.animation_data.action = None
    arm.animation_data.action = act
    return act


for k in CAST:
    bake(k)

# ---------------- 预览 ----------------
if PREVIEW:
    Path(PREVIEW).mkdir(parents=True, exist_ok=True)
    cam = bpy.data.objects.new("cam", bpy.data.cameras.new("cam"))
    scene.collection.objects.link(cam)
    scene.camera = cam
    cam.data.lens = 30
    eye, look = g2b(10.88, 1.30, 2.30), g2b(10.92, .86, 4.0)
    cam.location = eye
    cam.rotation_mode = "QUATERNION"
    cam.rotation_quaternion = (look - eye).to_track_quat("-Z", "Y")
    scene.render.engine = "BLENDER_WORKBENCH"
    scene.display.shading.light = "STUDIO"
    scene.display.shading.color_type = "TEXTURE"
    scene.render.resolution_x, scene.render.resolution_y = 960, 540
    scene.world = bpy.data.worlds.new("w")
    for t in [float(x) for x in (ARGS[4] if len(ARGS) > 4 else "0,.9,2.0,3.6,4.4,5.2,6.4,7.2,8.2,9.2").split(",")]:
        scene.frame_set(round(t * FPS))
        scene.render.filepath = f"{PREVIEW}/t{t:04.1f}.png"
        bpy.ops.render.render(write_still=True)


def export(objs, path, mode):
    for o in bpy.context.selected_objects:
        o.select_set(False)
    for o in objs:
        o.select_set(True)
    bpy.context.view_layer.objects.active = objs[0]
    bpy.ops.export_scene.gltf(filepath=path, use_selection=True, export_format="GLB", export_animation_mode=mode,
                              export_force_sampling=True, export_frame_range=True, export_anim_single_armature=True,
                              export_apply=False, export_skins=False, export_morph=False, export_materials="EXPORT",
                              export_image_format="AUTO", export_yup=True)


Path(OUT).mkdir(parents=True, exist_ok=True)
for key, c in CAST.items():
    arm = c["arm"]
    arm.parent = None
    arm.matrix_world = Matrix.Identity(4)
    for o in bpy.data.objects:
        if o.parent is arm:
            o.hide_select = False
    export([arm], f"{OUT}/tea_{key}.glb", "ACTIVE_ACTIONS")
export([props[k] for k in ("stool", "teapot", "teapot_lid", "cup", "saucer", "tea", "stream")], f"{OUT}/tea_props.glb", "SCENE")
print("DONE", OUT)
