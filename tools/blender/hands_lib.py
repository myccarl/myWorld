"""手部特写和人物整段表演共用的 Blender 工具（第 9 章斟茶样片抽出来的那一套）。

道具是主导：先算出道具每一帧在哪，手用两节 IK 去握（自己解，不用 Blender 的 IK：
Rocketbox 导入后骨头尾巴是猜的）；身体前倾、低头、手指弯曲放在 NLA 的叠加层；
最后把整段烘焙成普通的骨骼动画（只有旋转，骨盆另带位移）。
"""
import math

import bpy
from mathutils import Matrix, Quaternion, Vector

UP = Vector((0, 0, 1))
FINGERS = ("index", "middle", "ring", "pinky")


def g2b(x, y, z):
    """游戏坐标（Y 朝上）→ Blender（Z 朝上）。"""
    return Vector((x, -z, y))


def b2g(v):
    return [round(v.x, 4), round(v.z, 4), round(-v.y, 4)]


def frame_of(h):
    """游戏里朝向 heading 的人：面前、右手边（Blender 世界坐标）。"""
    return Vector((-math.sin(h), math.cos(h), 0)), Vector((math.cos(h), math.sin(h), 0))


def ease(t, a, b):
    if b <= a:
        return float(t >= b)
    u = min(1, max(0, (t - a) / (b - a)))
    return u * u * (3 - 2 * u)


def bump(t, a, b, c, d):
    """a→b 升到 1，c→d 降回 0。"""
    return ease(t, a, b) * (1 - ease(t, c, d))


def rot(axis, deg):
    return Quaternion(axis.normalized(), math.radians(deg))


def slerpq(q, k):
    return Quaternion().slerp(q, k)


def pose_m(loc, q, scale=None):
    m = Matrix.Translation(loc) @ q.to_matrix().to_4x4()
    if scale is not None:
        m = m @ Matrix.Diagonal((*scale, 1))
    return m


def arc(a, b, u, lift):
    p = a.lerp(b, u)
    p.z += lift * math.sin(math.pi * u)
    return p


def yaw_to(local_axis, world_dir):
    a = math.atan2(local_axis.y, local_axis.x)
    b = math.atan2(world_dir.y, world_dir.x)
    return Quaternion(UP, b - a)


# ---------------- 场景 ----------------
class Stage:
    def __init__(self, fps, seconds):
        bpy.ops.wm.read_factory_settings(use_empty=True)
        self.scene = bpy.context.scene
        self.fps = fps
        self.N = round(seconds * fps)
        self.scene.render.fps = fps
        self.scene.frame_start, self.scene.frame_end = 0, self.N

    def times(self):
        return [(f, f / self.fps) for f in range(self.N + 1)]


class Actor:
    """游戏里的同一份人物模型，摆在 pos、朝 heading（游戏的约定）。"""

    def __init__(self, stage, glb, pos, heading, scale, off, base="idle", hands=True):
        self.stage = stage
        sc = stage.scene
        before = set(bpy.data.objects)
        acts_before = set(bpy.data.actions)
        bpy.ops.import_scene.gltf(filepath=str(glb))
        new = [o for o in bpy.data.objects if o not in before]
        self.acts = {a.name.split(".")[0]: a for a in bpy.data.actions if a not in acts_before}
        root = bpy.data.objects.new("actor_root", None)
        sc.collection.objects.link(root)
        root.location = pos + Vector((0, 0, off))
        root.rotation_euler = (0, 0, heading + math.pi)
        root.scale = (scale,) * 3
        arm = None
        for o in new:
            if o.type == "ARMATURE":
                arm = o
            if o.parent is None:
                o.parent = root
        for o in new:
            if o.type == "MESH" and not o.find_armature():
                o.hide_render = True
        arm.animation_data_create()
        arm.animation_data.action = None
        self.arm, self.root, self.pos = arm, root, pos
        self.fwd, self.right = frame_of(heading)
        self.meshes = [o for o in new if o.type == "MESH"]
        bpy.context.view_layer.update()
        self.base_track = self._base(base)
        self.hands = {s: self._hand_rest(s) for s in ("l", "r")} if hands else {}
        self.names = [b.name for b in arm.data.bones]

    def _base(self, name):
        arm, N = self.arm, self.stage.N
        act = self.acts[name]
        tr = arm.animation_data.nla_tracks.new()
        tr.name = name
        st = tr.strips.new(name, 0, act)
        if hasattr(st, "action_slot") and act.slots:
            st.action_slot = act.slots[0]
        length = st.action_frame_end - st.action_frame_start
        st.repeat = max(1, math.ceil((N + 2) / max(1, length)))
        st.extrapolation = "HOLD"
        st.blend_type = "REPLACE"
        return tr

    def _hand_rest(self, s):
        """手的静止姿势：手指方向 f、食指到小指 side、掌心 n（拇指那面），掌心中点相对手腕的位置。"""
        arm = self.arm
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
        # 食指指尖：沿各节骨头加到末端（尾巴是猜的，用最后一节的长度再延一节）
        chain = [P(f"index_0{j}_{s}") for j in (1, 2, 3)]
        tip = chain[-1] + (chain[-1] - chain[-2]) * .9
        curl = f.cross(n)
        return dict(F=F, Rb=Rb, palm=F.transposed() @ (palm - wrist), tip=F.transposed() @ (tip - wrist),
                    curl_local=Rb.inverted() @ curl, det=F.determinant())

    def measure_grips(self, row0):
        """按基础姿势（第 0 帧）的手指，加上各种握法的弯曲，量出食指尖、拇指尖、捏合点相对手的位置。
        之后 hand_target(ref="pinch@pinch") 就能让「捏合点」落在目标上。"""
        for s in ("l", "r"):
            hr = self.hands[s]
            Gh = row0["hand_" + s]
            wrist, Gq = Gh.translation, Gh.decompose()[1]
            to_ref = hr["F"].transposed() @ hr["Rb"].to_matrix() @ Gq.inverted().to_matrix()
            ax_local = hr["curl_local"]

            def chain(fin):
                pts = [row0[f"{fin}_0{j}_{s}"].translation for j in (1, 2, 3)]
                tip = pts[-1] + (pts[-1] - pts[-2]) * .9
                return pts + [tip]

            for grip, angles in GRIPS.items():
                tips = {}
                for fin in ("index", "thumb", "middle"):
                    pts = chain(fin)
                    ax = (Gq @ ax_local).normalized()
                    k = .6 if fin == "thumb" else 1
                    for j in range(3):
                        q = rot(ax, angles[fin][j] * k)
                        c = pts[j]
                        for i in range(j + 1, 4):
                            pts[i] = c + q @ (pts[i] - c)
                    tips[fin] = pts[-1]
                pinch = (tips["index"] + tips["thumb"]) / 2
                hr[f"tip@{grip}"] = to_ref @ (tips["index"] - wrist)
                hr[f"pinch@{grip}"] = to_ref @ (pinch - wrist)
                hr[f"middle@{grip}"] = to_ref @ (tips["middle"] - wrist)

    def hand_target(self, s, point, n, f=None, side=None, ref="palm"):
        """给定掌心（或食指尖）的位置和掌心朝向，求手腕位置和手骨的世界旋转。
        n：掌心朝向；f：手指方向（或 side：食指那一侧）。"""
        hr = self.hands[s]
        if f is None:
            side = (side - n * side.dot(n)).normalized()
            f = side.cross(n)
            if hr["det"] < 0:
                f = -f
        else:
            f = (f - n * f.dot(n)).normalized()
            side = n.cross(f)
            if hr["det"] < 0:
                side = -side
        Fd = Matrix((tuple(f), tuple(side), tuple(n))).transposed()
        Rd = (Fd @ hr["F"].transposed()).to_quaternion() @ hr["Rb"]
        if ref == "tip" and "tip@point" in hr:
            ref = "tip@point"
        wrist = point - Fd @ hr[ref]
        return wrist, Rd

    def evaluate(self, f, names=None):
        self.stage.scene.frame_set(f)
        ae = self.arm.evaluated_get(bpy.context.evaluated_depsgraph_get())
        return {n: (ae.matrix_world @ ae.pose.bones[n].matrix) for n in (names or self.names)}

    def bone_world(self, f, name):
        return self.evaluate(f, [name])[name].translation


# ---------------- 手指 ----------------
GRIPS = {
    "relax": dict(index=(10, 12, 8), middle=(12, 14, 8), ring=(14, 15, 9), pinky=(15, 16, 10), thumb=(0, 4, 4)),
    "flat": dict(index=(2, 2, 2), middle=(2, 2, 2), ring=(3, 3, 2), pinky=(4, 3, 2), thumb=(-4, 0, 2)),
    "press": dict(index=(14, 6, 4), middle=(16, 8, 4), ring=(18, 10, 6), pinky=(20, 12, 8), thumb=(0, 4, 4)),
    "point": dict(index=(4, 6, 4), middle=(58, 72, 42), ring=(66, 74, 42), pinky=(70, 74, 42), thumb=(18, 26, 20)),
    "tip": dict(index=(22, 28, 16), middle=(48, 60, 36), ring=(60, 68, 40), pinky=(66, 70, 40), thumb=(14, 22, 18)),
    "pinch": dict(index=(36, 38, 22), middle=(44, 52, 30), ring=(55, 62, 36), pinky=(60, 66, 38), thumb=(16, 24, 24)),
    "fist": dict(index=(62, 72, 46), middle=(64, 74, 46), ring=(66, 74, 46), pinky=(68, 74, 46), thumb=(22, 30, 24)),
    "grip": dict(index=(48, 58, 36), middle=(54, 62, 38), ring=(58, 64, 38), pinky=(60, 64, 38), thumb=(18, 26, 22)),
    "cup": dict(index=(28, 32, 20), middle=(30, 34, 20), ring=(32, 34, 20), pinky=(34, 34, 20), thumb=(8, 14, 12)),
    "thumbrub": dict(index=(40, 50, 30), middle=(52, 62, 38), ring=(60, 68, 40), pinky=(64, 70, 40), thumb=(-8, 0, 4)),
}


# ---------------- 叠加层 ----------------
def build_extras(actor, lean_fn, grip_fn, base_rows):
    """lean_fn(t) → {骨头: 世界空间的相对旋转}；grip_fn(t) → [(手, 握法, 权重)]。"""
    arm, N, fps = actor.arm, actor.stage.N, actor.stage.fps
    act = bpy.data.actions.new("extra")
    arm.animation_data.action = act
    keys = {}
    for f in range(N + 1):
        t = f / fps
        G = base_rows[f]
        for b, X in lean_fn(t).items():
            Gq = G[b].decompose()[1]
            keys.setdefault(b, []).append((f, (Gq.inverted() @ X @ Gq).normalized()))
        for s, grip, w in grip_fn(t):
            if w <= 0:
                continue
            hr = actor.hands[s]
            Gh = G["hand_" + s].decompose()[1]
            ax = Gh @ hr["curl_local"]
            for fin, angles in GRIPS[grip].items():
                for j, a in enumerate(angles):
                    b = f"{fin}_0{j + 1}_{s}"
                    Gq = G[b].decompose()[1]
                    X = rot(ax, a * w * (.6 if fin == "thumb" else 1))
                    keys.setdefault(b, []).append((f, (Gq.inverted() @ X @ Gq).normalized()))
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
                co += [f, per.get(f, Quaternion())[i]]
            fc.keyframe_points.foreach_set("co", co)
            for kp in fc.keyframe_points:
                kp.interpolation = "LINEAR"
            fc.update()
    tr = arm.animation_data.nla_tracks.new(prev=actor.base_track)
    tr.name = "extra"
    st = tr.strips.new("extra", 0, act)
    if hasattr(st, "action_slot") and act.slots:
        st.action_slot = act.slots[0]
    st.blend_type = "COMBINE"
    st.extrapolation = "HOLD"
    arm.animation_data.action = None


# ---------------- 两节 IK ----------------
def two_bone(S, E0, W0, T, pole):
    """肩 S、肘 E0、腕 W0 → 腕到 T。返回上臂、小臂各自的旋转增量。"""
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
    return [b.name for b in arm.data.bones[name].children_recursive]


def bake(actor, clip_name, hand_fn, pole_fn=None, step=0.):
    """基础姿势 + 叠加层（Blender 求值）→ 解握道具的胳膊 → 写成一段普通骨骼动画。
    hand_fn(s, t) → ((手腕世界位置, 手骨世界旋转), 权重) 或 (None, 0)。
    pole_fn(s, t, 肩世界位置) → 肘应朝向的世界点。"""
    arm, N, fps = actor.arm, actor.stage.N, actor.stage.fps
    names = actor.names
    rest = {n: arm.data.bones[n].matrix_local.copy() for n in names}
    parent = {n: (arm.data.bones[n].parent.name if arm.data.bones[n].parent else None) for n in names}
    Warm = arm.matrix_world.copy()
    Winv = Warm.inverted()
    Rarm = Warm.to_quaternion()
    # 按演员的臂长选站位。先把骨盆和子骨一起移到桌前，再解世界坐标下的手部目标。
    # 相对关节变换不变，导出后位移只记录在骨盆轨道上。
    if step:
        shift = Winv.to_3x3() @ (actor.fwd * step)
        body = ['pelvis'] + descendants(arm, 'pelvis')
    rows = []
    for f in range(N + 1):
        t = f / fps
        actor.stage.scene.frame_set(f)
        ae = arm.evaluated_get(bpy.context.evaluated_depsgraph_get())
        pose = {n: ae.pose.bones[n].matrix.copy() for n in names}
        if step:
            for n in body:
                pose[n].translation += shift
        for s in ("l", "r"):
            g, w = hand_fn(s, t)
            if w <= 1e-4:
                continue
            wrist_w, hand_q_w = g
            up_n, lo_n, ha_n = "upperarm_" + s, "lowerarm_" + s, "hand_" + s
            S, E0, W0 = pose[up_n].translation, pose[lo_n].translation, pose[ha_n].translation
            sh_w = Warm @ S
            if pole_fn:
                pole_w = pole_fn(s, t, sh_w)
            else:
                sign = 1 if s == "r" else -1
                pole_w = sh_w - UP * .42 + actor.right * sign * .34 - actor.fwd * .12
            du, dl = two_bone(S, E0, W0, Winv @ wrist_w, Winv @ pole_w)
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
    act = bpy.data.actions.new(clip_name)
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


def base_rows(actor):
    return [actor.evaluate(f) for f in range(actor.stage.N + 1)]


# ---------------- 道具 ----------------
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
    prev = None
    for f, m in enumerate(mats):
        loc, q, sc = m.decompose()
        if prev is not None and prev.dot(q) < 0:
            q = -q
        prev = q
        for (path, i) in curves:
            v = {"location": loc, "rotation_quaternion": q, "scale": sc}[path][i]
            data[(path, i)] += [f, v]
    for key, fc in curves.items():
        fc.keyframe_points.foreach_set("co", data[key])
        for kp in fc.keyframe_points:
            kp.interpolation = "LINEAR"
        fc.update()


def material(name, color, rough=.5, metal=0.):
    m = bpy.data.materials.new(name)
    m.use_nodes = True
    bsdf = m.node_tree.nodes["Principled BSDF"]
    bsdf.inputs["Base Color"].default_value = color
    bsdf.inputs["Roughness"].default_value = rough
    bsdf.inputs["Metallic"].default_value = metal
    m.diffuse_color = color
    return m


def mesh_obj(name, verts, faces, mat=None, uvs=None):
    me = bpy.data.meshes.new(name)
    me.from_pydata([tuple(v) for v in verts], [], faces)
    if uvs:
        uv = me.uv_layers.new(name="UVMap")
        for poly in me.polygons:
            for li, vi in zip(poly.loop_indices, poly.vertices):
                uv.data[li].uv = uvs[vi]
    me.update()
    o = bpy.data.objects.new(name, me)
    bpy.context.scene.collection.objects.link(o)
    if mat:
        me.materials.append(mat)
    return o


def prim(kind, name, mat=None, **kw):
    getattr(bpy.ops.mesh, "primitive_" + kind + "_add")(**kw)
    o = bpy.context.object
    o.name = name
    if mat:
        o.data.materials.append(mat)
    return o


def apply_all(o):
    for s in bpy.context.selected_objects:
        s.select_set(False)
    o.select_set(True)
    bpy.context.view_layer.objects.active = o
    bpy.ops.object.transform_apply(location=True, rotation=True, scale=True)


def join(objs, name):
    for s in bpy.context.selected_objects:
        s.select_set(False)
    for o in objs:
        o.select_set(True)
    bpy.context.view_layer.objects.active = objs[0]
    bpy.ops.object.join()
    objs[0].name = name
    return objs[0]


def paper(name, w, d, segs=1, mat=None):
    """一张纸：x 宽 w、y 深 d，原点在中心，UV 铺满（游戏里换成印好字的贴图）。segs 段沿 x 切开，好弯。"""
    verts, uvs, faces = [], [], []
    for i in range(segs + 1):
        x = -w / 2 + w * i / segs
        for j, y in enumerate((-d / 2, d / 2)):
            verts.append(Vector((x, y, 0)))
            uvs.append((i / segs, j))
    for i in range(segs):
        a = i * 2
        faces.append((a, a + 2, a + 3, a + 1))
    return mesh_obj(name, verts, faces, mat, uvs)


# ---------------- 预览与导出 ----------------
GAME_LENS = 12 / math.tan(math.radians(21))  # 游戏的竖直视角 42°


def preview(stage, out_dir, eye, look, times, lens=GAME_LENS, size=(800, 600), tag=""):
    from pathlib import Path
    Path(out_dir).mkdir(parents=True, exist_ok=True)
    sc = stage.scene
    cam = bpy.data.objects.get("cam") or bpy.data.objects.new("cam", bpy.data.cameras.new("cam"))
    if cam.name not in sc.collection.objects:
        sc.collection.objects.link(cam)
    sc.camera = cam
    cam.data.sensor_fit = "VERTICAL"
    cam.data.sensor_height = 24
    cam.data.lens = lens
    cam.data.clip_start = .01
    cam.location = eye
    cam.rotation_mode = "QUATERNION"
    cam.rotation_quaternion = (look - eye).to_track_quat("-Z", "Y")
    sc.render.engine = "BLENDER_WORKBENCH"
    sc.display.shading.light = "STUDIO"
    sc.display.shading.color_type = "TEXTURE"
    sc.display.shading.show_shadows = True
    sc.render.resolution_x, sc.render.resolution_y = size
    sc.world = sc.world or bpy.data.worlds.new("w")
    for t in times:
        sc.frame_set(round(t * stage.fps))
        sc.render.filepath = f"{out_dir}/{tag}t{t:04.2f}.png"
        bpy.ops.render.render(write_still=True)


def export(objs, path, mode="ACTIVE_ACTIONS"):
    for o in bpy.context.selected_objects:
        o.select_set(False)
    for o in objs:
        o.hide_select = False
        o.select_set(True)
    bpy.context.view_layer.objects.active = objs[0]
    bpy.ops.export_scene.gltf(filepath=str(path), use_selection=True, export_format="GLB", export_animation_mode=mode,
                              export_force_sampling=True, export_frame_range=True, export_anim_single_armature=True,
                              export_apply=False, export_skins=False, export_morph=False, export_materials="EXPORT",
                              export_image_format="AUTO", export_yup=True)


class Keys:
    """按时间排的关键值，段内用 smoothstep：每个关键点都会停稳。值可以是数、Vector 或 Quaternion。"""

    def __init__(self, *pairs):
        self.k = sorted(pairs, key=lambda p: p[0])

    def __call__(self, t):
        k = self.k
        if t <= k[0][0]:
            return _copy(k[0][1])
        for (a, x), (b, y) in zip(k, k[1:]):
            if t <= b:
                u = ease(t, a, b)
                if isinstance(x, Quaternion):
                    return x.slerp(y, u)
                return x + (y - x) * u if not isinstance(x, Vector) else x.lerp(y, u)
        return _copy(k[-1][1])


def _copy(v):
    return v.copy() if hasattr(v, "copy") else v


def frame_q(f, n):
    """手指方向 f、掌心朝向 n → 一个旋转（列为 f、n×f、n），给关键帧插值用。"""
    f = (f - n * f.dot(n)).normalized()
    n = n.normalized()
    return Matrix((tuple(f), tuple(n.cross(f)), tuple(n))).transposed().to_quaternion()


def q_axes(q):
    m = q.to_matrix()
    return m.col[0].copy(), m.col[2].copy()
