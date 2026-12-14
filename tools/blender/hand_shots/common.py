"""手部特写的公共部分：桌面坐标、材质、镜头基类、几个造型小工具。"""
import math

import bpy
from mathutils import Matrix, Quaternion, Vector

from hands_lib import GAME_LENS, UP, Keys, frame_q, mesh_obj, q_axes, rot

# 人站在原点、脸朝 +Y；桌面中心在前方 0.51 米、高 1.086 米（story_closeup.js 的桌面）
TABLE = Vector((0, .51, 1.086))
FWD, RIGHT = Vector((0, 1, 0)), Vector((1, 0, 0))


def L(x, y, z=0.):
    """桌面局部坐标（x 右、y 往前、z 上）→ Blender 世界。"""
    return TABLE + Vector((x, y, z))


def V(x, y, z=0.):
    return Vector((x, y, z))


def mats():
    from hands_lib import material
    return dict(
        paper=material("Story paper", (.86, .80, .66, 1), .85),
        news=material("Story newsprint", (.80, .77, .68, 1), .9),
        brass=material("Story brass", (.72, .52, .22, 1), .35, .9),
        copper=material("Story copper", (.62, .33, .18, 1), .4, .9),
        silver=material("Story silver", (.72, .72, .70, 1), .35, .9),
        iron=material("Story iron", (.18, .18, .19, 1), .5, .8),
        wood=material("Story wood", (.38, .22, .13, 1), .6),
        dark=material("Story ink", (.05, .05, .06, 1), .4),
        canvas=material("Story canvas", (.36, .29, .19, 1), 1.0),
        cord=material("Story cord", (.30, .22, .15, 1), .9),
        pencil=material("Story pencil", (.30, .30, .32, 1), .6),
    )


class Shot:
    actor = "player"
    seconds = 4.0
    base = "idle"
    body = False  # True：不是桌面特写（没有桌子），比如把信放进口袋
    eye, look, eye_portrait = L(-.30, -.18, .42), L(0, .03, 0), None
    lens = GAME_LENS
    papers = {}
    side = None  # 侧面检查用的预览机位

    def __init__(self, stage, actor, M):
        self.stage, self.a, self.M = stage, actor, M
        self.props = []
        self.tracks = {}
        self.debug = []
        self.papers = dict(self.papers)

    def add(self, o, fn=None):
        self.props.append(o)
        if fn:
            self.tracks[o.name] = (o, fn)
        return o

    def lean(self, t):
        return {}

    def grips(self, t):
        return []

    def hand(self, s, t):
        return None, 0

    def pole(self, s, t, sh):
        sign = 1 if s == "r" else -1
        return sh - UP * .5 + RIGHT * sign * .36 - FWD * .10

    def look_down(self, k_spine, k_head, side=0):
        d = {}
        for b in ("spine_02", "spine_03"):
            d[b] = rot(RIGHT, -k_spine / 2) @ rot(FWD, side / 2)
        d["head"] = rot(RIGHT, -k_head)
        return d

    def at(self, s, p, f, n, ref="palm"):
        return self.a.hand_target(s, p, n.normalized(), f=f, ref=ref)

    def at_q(self, s, p, q, ref="palm"):
        f, n = q_axes(q)
        return self.a.hand_target(s, p, n, f=f, ref=ref)


def lathe(name, profile, segs=24, mat=None, cap=True):
    """绕 z 轴旋转一条 (r, z) 轮廓线。"""
    verts, faces = [], []
    n = len(profile)
    for i in range(segs):
        a = 2 * math.pi * i / segs
        for r, z in profile:
            verts.append(Vector((r * math.cos(a), r * math.sin(a), z)))
    for i in range(segs):
        j = (i + 1) % segs
        for k in range(n - 1):
            faces.append((i * n + k, j * n + k, j * n + k + 1, i * n + k + 1))
    if cap:
        top, bot = len(verts), len(verts) + 1
        verts += [Vector((0, 0, profile[-1][1])), Vector((0, 0, profile[0][1]))]
        for i in range(segs):
            j = (i + 1) % segs
            faces.append((i * n + n - 1, j * n + n - 1, top))
            faces.append((j * n, i * n, bot))
    return mesh_obj(name, verts, faces, mat)


def box(name, w, d, h, mat=None, z0=0.):
    x, y = w / 2, d / 2
    vs = [Vector(v) for v in ((-x, -y, z0), (x, -y, z0), (x, y, z0), (-x, y, z0),
                               (-x, -y, z0 + h), (x, -y, z0 + h), (x, y, z0 + h), (-x, y, z0 + h))]
    fs = [(0, 3, 2, 1), (4, 5, 6, 7), (0, 1, 5, 4), (1, 2, 6, 5), (2, 3, 7, 6), (3, 0, 4, 7)]
    return mesh_obj(name, vs, fs, mat)


def sheet(name, w, d, mat=None, u=(0, 1), z=0., flip=False, x0=None):
    """一张纸（一面）：x 从 x0 起宽 w（默认居中），y 深 d。flip=True 时正面朝下（纸背）。"""
    x0 = -w / 2 if x0 is None else x0
    vs = [Vector((x0, -d / 2, z)), Vector((x0 + w, -d / 2, z)), Vector((x0 + w, d / 2, z)), Vector((x0, d / 2, z))]
    uv = [(u[0], 0), (u[1], 0), (u[1], 1), (u[0], 1)]
    f = [(0, 3, 2, 1)] if flip else [(0, 1, 2, 3)]
    return mesh_obj(name, vs, f, mat, uv)


def parent(child, par):
    child.parent = par
    child.matrix_parent_inverse = Matrix.Identity(4)


def tremor(t, amp, seed=1.0):
    """手的细小抖动（不是噪声乱跳，是几条慢正弦叠起来）。"""
    return Vector((amp * (math.sin(7.1 * t + seed) + .5 * math.sin(13.3 * t + 2 * seed)),
                   amp * (math.sin(5.3 * t + 3 * seed) + .5 * math.sin(11.7 * t + seed)),
                   amp * .5 * math.sin(9.1 * t + 5 * seed)))
