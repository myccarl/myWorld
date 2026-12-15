"""第 9 章的手部特写。每个类是一个镜头：道具、手怎么动、镜头放哪。时间单位是秒。

桌面局部坐标 L(x, y, z)：x 往右，y 往前（离人远），z 往上，原点是桌面中心。
纸面上的字在游戏里印（story_papers.js 的同一套），这里的纸只带 UV；papers 写明每张纸印什么。
"""
import math

import bpy
from mathutils import Matrix, Quaternion, Vector

from hands_lib import UP, Keys, arc, bump, ease, frame_q, pose_m, prim, rot, yaw_to
from hand_shots.common import FWD, RIGHT, L, Shot, V, box, lathe, parent, sheet, tremor

SCENE = "s09_daybreak"  # 这些镜头只在这一场里替换（别的章同名的动作另做）
SRC_DIR = None  # author_hands.py 填上 tea_sources 的路径


def place(o, loc, q=None):
    o.rotation_mode = "QUATERNION"
    o.location = loc
    if q is not None:
        o.rotation_quaternion = q


def paper_rows(sh, kind, rows):
    """预览用：在纸上画出印字那几行的位置（只在预览里，不导出）。"""
    for i, (a, b) in enumerate(rows):
        bar = prim("plane", f"dbg_{kind}{i}", sh.M["dark"], size=1)
        bar.location = (a + b) / 2 + UP * .0012
        bar.scale = ((b - a).length, .010, 1)
        bar.rotation_mode = "QUATERNION"
        bar.rotation_quaternion = yaw_to(V(1, 0), b - a)
        sh.debug.append(bar)


class Paper:
    """平放在桌上的一张印字纸（512×320 的贴图），能换算贴图像素 → 世界坐标。"""

    def __init__(self, at, q, w, d):
        self.at, self.q, self.w, self.d = at, q, w, d

    def px(self, x, y, z=0.):
        return self.at + self.q @ Vector(((x / 512 - .5) * self.w, self.d / 2 - y / 320 * self.d, z))


# ---------------------------------------------------------------------
class Correction(Shot):
    """更正栏：左手按住报纸，右手食指一行一行地指着读，读到最后一行停住。"""
    seconds = 6.6
    papers = {"paper_correction": {"print": "correction"}}
    eye, look = L(-.20, -.36, .44), L(.02, .05, 0)
    side = (L(.75, .05, .12), L(0, .05, .05))
    W, D = .40, .25
    ROWS = [(64, 448, 119), (64, 448, 169), (100, 412, 219)]
    PLAN = [(.9, 1.2, 2.5), (2.85, 3.05, 4.3), (4.65, 4.85, 5.9)]

    def build(self):
        M = self.M
        self.pg = Paper(L(-.01, .04, .004), rot(UP, 6), self.W, self.D)
        for i in range(3):
            o = self.add(sheet(f"paper_under{i}", self.W, self.D, M["news"]))
            place(o, L(.012 * (i - 1), .04 + .008 * i, .001 + .001 * i), rot(UP, -4 + 5 * i))
        o = self.add(sheet("paper_correction", self.W, self.D, M["news"]))
        place(o, self.pg.at, self.pg.q)
        paper_rows(self, "row", [(self.pg.px(a, y), self.pg.px(b, y)) for a, b, y in self.ROWS])

    def row(self, i, u):
        x0, x1, y = self.ROWS[i]
        return self.pg.px(x0 + (x1 - x0) * u, y + 6)

    def finger(self, t):
        plan = self.PLAN
        if t < plan[0][0]:
            u = ease(t, .2, plan[0][0])
            return arc(L(.22, -.12, .06), self.row(0, 0) + UP * .03, u, .02), ease(t, .1, .6)
        for i, (down, a, b) in enumerate(plan):
            nxt = plan[i + 1][0] if i + 1 < len(plan) else 99
            if t < nxt:
                if i + 1 < len(plan) and t > b + .05:
                    k = ease(t, b + .05, nxt)
                    p = self.row(i, 1).lerp(self.row(i + 1, 0), k)
                    return p + UP * (.012 + .02 * math.sin(math.pi * k)), 1
                touch = ease(t, down, a) * (1 - ease(t, b, b + .05)) if i + 1 < len(plan) else ease(t, down, a)
                p = self.row(i, ease(t, a, b) * .999)
                return p + UP * (.012 * (1 - touch)), 1
        return self.row(2, 1), 1

    def hand(self, s, t):
        if s == "l":
            p = self.pg.at + self.pg.q @ V(-self.W / 2 + .05, .03) + UP * .030
            return self.at("l", p, V(.45, 1), -UP), ease(t, .1, .7)
        p, w = self.finger(t)
        return self.at("r", p + UP * .007, V(-.55, 1, -.30), V(0, .15, -1), ref="tip"), w

    def grips(self, t):
        return [("l", "flat", ease(t, .1, .7)), ("r", "point", ease(t, .2, .8))]

    def lean(self, t):
        return self.look_down(8 * ease(t, 0, .8), 16 * ease(t, 0, .8))


# ---------------------------------------------------------------------
class Post(Shot):
    """第三版：右手捏起头版的角翻过去，手掌抹平，食指停在第三版的一栏上。"""
    seconds = 6.8
    W, D = .24, .15
    eye, look = L(-.22, -.34, .64), L(.0, .06, .02)
    side = (L(.10, -.75, .25), L(0, .05, .08))
    SEG = 3

    def build(self):
        M = self.M
        self.spine = L(-.06, .05, .003)
        self.yaw = rot(UP, -4)
        # 第三版：在右边，被头版盖着
        p3 = self.add(sheet("paper_post3", self.W, self.D, M["news"], x0=0))
        place(p3, self.spine - UP * .0015, self.yaw)
        self.p3 = Paper(self.spine + self.yaw @ V(self.W / 2, 0), self.yaw, self.W, self.D)
        under = self.add(sheet("paper_post_under", self.W * 2, self.D, M["news"], x0=-self.W))
        place(under, self.spine - UP * .0025, self.yaw)
        # 头版这一页：三段铰在一起，好弯；正面是头版，背面是第二版
        self.segs = []
        w = self.W / self.SEG
        prev = None
        for i in range(self.SEG):
            g = bpy.data.objects.new(f"post_leaf{i}", None)
            bpy.context.scene.collection.objects.link(g)
            front = sheet(f"paper_post1_{i}", w, self.D, M["news"], u=(i / self.SEG, (i + 1) / self.SEG), x0=0, z=.0004)
            back = sheet(f"paper_post2_{i}", w, self.D, M["news"], u=(1 - i / self.SEG, 1 - (i + 1) / self.SEG), x0=0, flip=True)
            parent(front, g)
            parent(back, g)
            if prev:
                parent(g, prev)
            self.segs.append(g)
            self.add(g, self.seg_fn(i))
            self.props += [front, back]
            prev = g
        self.papers = {"paper_post3": {"print": "post"}, "paper_post_under": {"news": "4"}}
        for i in range(self.SEG):
            self.papers[f"paper_post1_{i}"] = {"news": "1"}
            self.papers[f"paper_post2_{i}"] = {"news": "2"}
        paper_rows(self, "p3", [(self.p3.px(160, 119), self.p3.px(350, 119)), (self.p3.px(160, 169), self.p3.px(350, 169))])

    TURN = Keys((1.25, 0.), (2.0, 58.), (2.7, 180.))

    def angles(self, t):
        th = self.TURN(t)
        s = math.sin(math.radians(min(180, th)))
        # 手捏着外角往上提：外面那段走在前面，靠书脊那段跟在后面；松手后整页落平
        lead = 26 * s if t < 2.0 else 26 * s * (1 - ease(t, 2.0, 2.7))
        a = [th - lead * .6, th, th + lead * .6]
        return [min(180, max(0, x)) for x in a]

    def seg_fn(self, i):
        w = self.W / self.SEG

        def fn(t):
            a = self.angles(t)
            rel = a[i] - (a[i - 1] if i else 0)
            q = Quaternion(Vector((0, -1, 0)), math.radians(rel))
            if i == 0:
                return pose_m(self.spine, self.yaw @ q)
            return pose_m(Vector((w, 0, 0)), q)
        return fn

    def leaf_world(self, t, x_local, y_local):
        """叶子上一点（按整页的 x、y）在世界里的位置，和那一段的朝向。"""
        w = self.W / self.SEG
        a = self.angles(t)
        m = pose_m(self.spine, self.yaw)
        i = min(self.SEG - 1, int(x_local / w))
        for k in range(i + 1):
            rel = a[k] - (a[k - 1] if k else 0)
            if k:
                m = m @ Matrix.Translation((w, 0, 0))
            m = m @ Quaternion(Vector((0, -1, 0)), math.radians(rel)).to_matrix().to_4x4()
        p = m @ Vector((x_local - i * w, y_local, 0))
        return p, m.to_quaternion()

    def corner(self, t):
        p, q = self.leaf_world(t, self.W - .012, -self.D / 2 + .04)
        return p, q

    def hand(self, s, t):
        if s == "l":
            return None, 0
        rest = L(.26, -.14, .07)
        cp, cq = self.corner(min(t, 2.0))
        # 捏角：食指在纸面上，掌心朝纸，手指朝书脊斜着
        n = cq @ V(0, 0, -1)
        f = cq @ V(-.55, .8, 0)
        grab = cp + cq @ V(0, 0, .009)
        if t < 1.25:
            u = ease(t, .25, 1.05)
            p = arc(rest, grab + UP * .02 * (1 - ease(t, .85, 1.1)), u, .03)
            return self.at("r", p, f, n, ref="pinch@pinch"), ease(t, .1, .5)
        if t < 2.0:
            return self.at("r", grab, f, n, ref="pinch@pinch"), 1
        # 松手，回来把第三版抹平，再用食指点住一栏
        sweep = Keys((3.25, self.p3.px(120, 170, .03)), (3.55, self.p3.px(120, 170, .026)), (4.35, self.p3.px(420, 175, .026)),
                     (4.6, self.p3.px(380, 170, .045)))
        point = Keys((4.6, self.p3.px(190, 116, .03)), (5.05, self.p3.px(190, 116, .006)),
                     (6.4, self.p3.px(260, 166, .006)), (6.8, self.p3.px(262, 167, .006)))
        if t < 3.25:
            u = ease(t, 2.0, 3.25)
            p = arc(grab, sweep(3.25), u, .0) + (L(.20, -.10, .10) - grab.lerp(sweep(3.25), u)) * math.sin(math.pi * u) * .5
            q = frame_q(f, n).slerp(frame_q(V(-.2, 1), -UP), u)
            return self.at_q("r", p, q, ref="pinch@pinch" if u < .5 else "palm"), 1
        if t < 4.6:
            return self.at("r", sweep(t), V(-.2, 1), -UP), 1
        u = ease(t, 4.6, 5.0)
        q = frame_q(V(-.2, 1), -UP).slerp(frame_q(V(-.5, 1, -.3), V(0, .15, -1)), u)
        p = sweep(4.6).lerp(point(t), u) if u < 1 else point(t)
        return self.at_q("r", p, q, ref="tip@point" if u > .5 else "palm"), 1

    def grips(self, t):
        pinch = ease(t, .9, 1.2) * (1 - ease(t, 1.95, 2.2))
        flat = ease(t, 2.9, 3.4) * (1 - ease(t, 4.5, 4.8))
        point = ease(t, 4.6, 5.0)
        return [("r", "pinch", pinch), ("r", "flat", flat), ("r", "point", point), ("r", "relax", 1 - max(pinch, flat, point))]

    def lean(self, t):
        return self.look_down(8 * ease(t, 0, .8), 16 * ease(t, 0, .8))


# ---------------------------------------------------------------------
def weight_mesh(M):
    prof = [(0, 0), (.029, 0), (.031, .004), (.030, .012), (.024, .040), (.019, .052), (.012, .058),
            (.007, .061), (.006, .066), (.010, .070), (.011, .076), (.008, .081), (0, .083)]
    o = lathe("tally_weight", prof, 28, M["brass"])
    ring = prim("torus", "tally_ring", M["brass"], major_radius=.008, minor_radius=.0016, location=(0, 0, .086),
                rotation=(math.pi / 2, 0, 0), major_segments=16, minor_segments=6)
    from hands_lib import join, apply_all
    apply_all(ring)
    return join([o, ring], "tally_weight")


class Tally(Shot):
    """霍尔家的砝码：右手捏着顶上的钮把砝码放下，左手把背面朝上的铜牌翻过来，拇指抹过「HALL」。"""
    options = dict(keepPose=True)
    variants = [dict(node="district",index=0,kind="signHall")]
    seconds = 6.4
    eye, look = L(.03, .36, .21), L(.0, .06, .03)
    side = (L(.70, .05, .15), L(0, .05, .05))
    papers = {"tally_tag_face": {"label": "HALL", "bg": "#c99a4c", "fg": "#3e2a1c", "font": "bold 150px Georgia"}}

    def build(self):
        M = self.M
        self.wt = self.add(weight_mesh(M), self.weight_m)
        self.START, self.END = L(.20, -.05, .0), L(.02, .10, 0)
        # 铜牌：两面，正面印字；一根短绳连到砝码顶上的环
        tag = bpy.data.objects.new("tally_tag", None)
        bpy.context.scene.collection.objects.link(tag)
        face = sheet("tally_tag_face", .058, .030, M["brass"], z=.0011)
        backp = sheet("tally_tag_back", .058, .030, M["brass"], flip=True)
        rim = box("tally_tag_rim", .058, .030, .0011, M["brass"])
        for o in (face, backp, rim):
            parent(o, tag)
        self.props += [face, backp, rim]
        self.add(tag, self.tag_m)
        cord = prim("cylinder", "tally_cord", M["cord"], vertices=6, radius=.0012, depth=1)
        cord.data.transform(Matrix.Translation((0, 0, .5)))
        self.add(cord, self.cord_m)

    W = Keys((.85, 0.), (2.05, 1.))

    def weight_pos(self, t):
        u = self.W(t)
        return arc(self.START, self.END, u, .06)

    def weight_m(self, t):
        u = self.W(t)
        tilt = 6 * math.sin(math.pi * u)
        return pose_m(self.weight_pos(t), rot(UP, 20 - 35 * u) @ rot(FWD, -tilt))

    def knob(self, t):
        return self.weight_m(t) @ Vector((0, 0, .078))

    FLIP = Keys((2.75, 0.), (3.55, 180.))

    def tag_m(self, t):
        u = self.W(t)
        # 跟着砝码走：拎起来时吊在下面，放下后平躺在旁边
        rest = self.weight_pos(t) + V(-.052, -.026, .0)
        hang = self.knob(t) - UP * .06 + V(-.01, 0, 0)
        lift = math.sin(math.pi * u) if 0 < u < 1 else 0
        p = rest.lerp(hang, lift)
        flip = self.FLIP(t)
        up = math.sin(math.radians(flip)) * .025
        straight = Keys((4.0, 0.), (4.8, 1.))(t)
        q = rot(UP, 188 - 14 * straight) @ rot(FWD, 180 - flip)
        if lift > .01:
            q = q.slerp(rot(UP, 188) @ rot(RIGHT, 90) @ rot(FWD, 180), lift)
        p = p + V(.012, -.006) * straight
        p = p + UP * (up + (.0011 if flip < 90 else 0))
        if flip >= 179:
            p += UP * 0
        return pose_m(p, q)

    def cord_m(self, t):
        a = self.knob(t) + UP * .006
        b = self.tag_m(t) @ Vector((.029, 0, .0006))
        d = b - a
        return pose_m(a, Vector((0, 0, 1)).rotation_difference(d.normalized()), (1, 1, d.length))

    def hand(self, s, t):
        if s == "r":
            k = self.knob(t)
            grab = k + UP * .010
            f, n = V(-.6, .8, -.1), V(.1, .1, -1)
            if t < .85:
                p = arc(L(.30, -.18, .08), grab + UP * .03 * (1 - ease(t, .6, .85)), ease(t, .15, .85), .02)
                return self.at("r", p, f, n, ref="pinch@pinch"), ease(t, .05, .4)
            if t < 2.2:
                return self.at("r", grab, f, n, ref="pinch@pinch"), 1
            p = arc(grab, L(.26, -.16, .07), ease(t, 2.2, 3.0), .04)
            return self.at("r", p, f, n, ref="pinch@pinch"), 1 - ease(t, 2.6, 3.3)
        # 左手：捏牌边翻面，然后拇指抹字
        tm = self.tag_m(t)
        edge = tm @ Vector((-.022, -.013, .0))
        if t < 2.75:
            p = arc(L(-.30, -.16, .07), edge + UP * .02, ease(t, 1.9, 2.7), .03)
            return self.at("l", p, V(.7, .7), -UP, ref="pinch@pinch"), ease(t, 1.8, 2.3)
        if t < 3.7:
            q = tm.to_quaternion()
            return self.at("l", edge + q @ V(0, 0, .008), q @ V(.6, .8), q @ V(0, 0, -1), ref="pinch@pinch"), 1
        # 食指按住牌子一角把它转正，然后收手
        corner = tm @ Vector((.026, .012, .0012))
        if t < 4.8:
            p = Keys((3.7, edge + UP * .02), (4.0, corner + UP * .004))(t)
            return self.at("l", p, V(.6, .8, -.3), V(.1, .2, -1), ref="tip@point"), 1
        p = arc(corner + UP * .004, L(-.30, -.18, .07), ease(t, 4.8, 5.8), .03)
        return self.at("l", p, V(.6, .8, -.3), V(.1, .2, -1), ref="tip@point"), 1 - ease(t, 5.4, 6.3)

    def grips(self, t):
        rp = ease(t, .6, .85) * (1 - ease(t, 2.05, 2.3))
        lp = ease(t, 2.5, 2.75) * (1 - ease(t, 3.55, 3.8))
        lr = ease(t, 3.6, 4.0)
        return [("r", "pinch", rp), ("r", "relax", 1 - rp), ("l", "pinch", lp), ("l", "point", lr),
                ("l", "relax", (1 - lp) * (1 - lr))]

    def lean(self, t):
        return self.look_down(7 * ease(t, 0, .8), 15 * ease(t, 0, .8))


# ---------------------------------------------------------------------
def stamp_mesh(M):
    from hands_lib import join
    handle = lathe("stamp_handle", [(0, .016), (.008, .016), (.0065, .030), (.007, .055), (.011, .068), (.0155, .076),
                                    (.016, .084), (.012, .093), (0, .095)], 24, M["wood"])
    base = lathe("stamp_base", [(0, 0), (.022, 0), (.022, .004), (.023, .006), (.023, .014), (.010, .017), (0, .017)],
                 28, M["brass"])
    rubber = lathe("stamp_rubber", [(0, -.001), (.021, -.001), (.021, .0005), (0, .0005)], 24, M["dark"])
    return join([handle, base, rubber], "stamp")


class Stamp(Shot):
    """把印放在大家看得见的地方，左手拇指来回几下擦掉桌沿上那个小勾。
    从人这一侧正上方往下看：印章、小勾和拇指都在画里。勾从拇指这头一截一截擦短，拇指跟着往右推。"""
    seconds = 3.0
    eye, look = L(-.05, -.44, .40), L(-.02, -.03, 0)
    eye_portrait = L(-.05, -.22, .68)  # 竖屏：更高、更陡，不往后拉到头后面
    side = (L(.70, -.05, .15), L(0, -.05, .05))
    TICK = L(-.03, -.12, .0006)  # 勾的右端（擦到最后剩这一点）
    LEN = .060                    # 长笔画的长度，往左伸
    RUB = (1.15, 2.45)            # 拇指来回擦的起止
    YAW = 8

    def build(self):
        M = self.M
        self.add(stamp_mesh(M), self.stamp_m)
        lead = M["dark"]
        # 原点在右端：长笔画往左伸，短笔画在左端往下折，缩放 x 就是从左边擦短
        tick = prim("plane", "pencil_tick", lead, size=1)
        tick.data.transform(Matrix.Translation((-self.LEN / 2, 0, 0)) @ Matrix.Diagonal((self.LEN, .0034, 1, 1)))
        tick2 = prim("plane", "pencil_tick2", lead, size=1)
        tick2.data.transform(Matrix.Translation((-self.LEN - .006, .009, 0)) @ Matrix.Rotation(math.radians(-55), 4, "Z")
                             @ Matrix.Diagonal((.024, .0034, 1, 1)))
        from hands_lib import join
        self.add(join([tick, tick2], "pencil_tick"), self.tick_m)

    S = Keys((0., L(.18, -.10, .11)), (.85, L(.06, .10, 0)))

    def stamp_m(self, t):
        u = ease(t, 0, .85)
        return pose_m(self.S(t), rot(UP, 15 * (1 - u)) @ rot(FWD, -10 * (1 - u)))

    def left(self, t):
        a, b = self.RUB
        return max(1 - ease(t, a + .15, b), 1e-3)

    def tick_m(self, t):
        k = self.left(t)
        return pose_m(self.TICK, rot(UP, self.YAW), (k, 1 if k > .02 else k, 1))

    def hand(self, s, t):
        if s == "r":
            top = self.stamp_m(t) @ Vector((0, 0, .095))
            p = top + UP * .02
            if t > .95:
                p = arc(p, L(.36, -.02, .16), ease(t, .95, 1.6), .03)
            return self.at("r", p, V(-.3, 1), -UP), 1 - ease(t, 1.2, 1.8)
        a, b = self.RUB
        edge = self.TICK + rot(UP, self.YAW) @ V(-self.LEN * self.left(t) - .004, 0)
        rub = math.sin((t - a) * 2 * math.pi / .42) * .010 * ease(t, a - .05, a + .15) * (1 - ease(t, b - .1, b))
        press = ease(t, a - .2, a) * (1 - ease(t, b, b + .35))
        if t < a - .15:
            p = Keys((0., L(-.34, -.32, .09)), (a - .15, edge + UP * .03))(t)
        else:
            p = edge + RIGHT * rub + UP * (.03 - .02 * press)
        return self.at("l", p + V(-.030, -.055, .02), V(.8, .5, -.3), V(.15, .1, -1)), ease(t, .1, .6)

    def grips(self, t):
        return [("r", "cup", 1 - ease(t, .9, 1.2)), ("r", "relax", ease(t, .9, 1.2)), ("l", "thumbrub", ease(t, .5, 1.0))]

    def lean(self, t):
        return self.look_down(6, 14)


# ---------------------------------------------------------------------
def pen_mesh(M):
    """钢笔：笔尖在原点，笔身沿 -x。"""
    from hands_lib import join, apply_all
    body = lathe("pen_body", [(0, 0), (.0012, .004), (.0035, .016), (.0055, .024), (.006, .10), (.0058, .168),
                              (.004, .178), (0, .179)], 16, M["dark"])
    nib = lathe("pen_nib", [(0, -.001), (.0006, -.0008), (.0028, .012), (.0035, .016), (0, .016)], 12, M["brass"])
    bands = [lathe(f"pen_band{i}", [(.0062, z), (.0064, z + .002), (.0062, z + .004)], 16, M["brass"], cap=False)
             for i, z in enumerate((.026, .146, .156))]
    pen = join([body, nib] + bands, "pen")
    pen.rotation_euler = (0, math.radians(-90), 0)
    apply_all(pen)
    return pen


class Receipt(Shot):
    """空白收条：拿起笔，停在「Amount」上没写；放下笔，用两根手指把收条推回去。"""
    options = dict(keepPose=True)
    variants = [dict(node="end_seat",index=0,kind="removeName")]
    seconds = 9.6
    papers = {"paper_receipt": {"print": "receipt"}}
    eye, look = L(-.32, -.24, .44), L(.02, .05, 0)
    side = (L(.75, .0, .15), L(.0, .0, .06))
    W, D = .326, .204

    def build(self):
        M = self.M
        self.pg0 = Paper(L(-.02, .03, .004), rot(UP, 3), self.W, self.D)
        for i in range(2):
            o = self.add(sheet(f"paper_stack{i}", self.W, self.D, M["paper"]))
            place(o, L(-.03 + .01 * i, .05, .001 + .0012 * i), rot(UP, -5 + 6 * i))
        self.add(sheet("paper_receipt", self.W, self.D, M["paper"]), self.receipt_m)
        ink = lathe("inkwell", [(0, 0), (.030, 0), (.030, .030), (.024, .040), (.012, .042), (.012, .050), (0, .050)], 24, M["dark"])
        place(self.add(ink), L(-.24, .10, 0))
        self.add(pen_mesh(M), self.pen_m)
        paper_rows(self, "r", [(self.pg0.px(150, 119), self.pg0.px(450, 119)), (self.pg0.px(60, 230), self.pg0.px(450, 230))])

    PUSH = Keys((6.2, 0.), (7.6, 1.))

    def receipt_m(self, t):
        u = self.PUSH(t)
        return pose_m(self.pg0.at + V(-.03, .15) * u, self.pg0.q @ rot(UP, -5 * u))

    PEN_REST = (L(.20, .00, .0062), rot(UP, 112))
    PEN_DOWN = (L(.19, -.04, .0062), rot(UP, 100))

    def write_pose(self, t):
        tip = self.pg0.px(390, 128, .012) + tremor(t, .0012, 2.0) * ease(t, 2.4, 2.9) * (1 - ease(t, 4.1, 4.3))
        q = rot(UP, 118) @ rot(V(0, 1), -48)
        q = q @ rot(V(1, 0), -30)
        return tip, q

    def pen_pose(self, t):
        if t < 1.4:
            return self.PEN_REST
        if t < 2.4:
            u = ease(t, 1.4, 2.4)
            a, b = self.PEN_REST, self.write_pose(t)
            return arc(a[0], b[0], u, .05), a[1].slerp(b[1], u)
        if t < 4.2:
            return self.write_pose(t)
        if t < 5.2:
            u = ease(t, 4.2, 5.2)
            a, b = self.write_pose(4.2), self.PEN_DOWN
            return arc(a[0], b[0], u, .04), a[1].slerp(b[1], u)
        return self.PEN_DOWN

    def pen_m(self, t):
        p, q = self.pen_pose(t)
        return pose_m(p, q)

    def pen_hand(self, t):
        """握笔：食指尖在离笔尖 3.5 厘米处，压在笔身上面；手指顺着笔指向笔尖。"""
        p, q = self.pen_pose(t)
        point = p + (q @ V(-.035, 0, .007))
        f = q @ V(1, 0)
        n = q @ V(0, -.45, -1)
        return point, f, n

    def hand(self, s, t):
        if s == "l":
            return self.at("l", L(-.30, -.10, .03), V(.6, .8), -UP), .0
        rest = L(.28, -.16, .06)
        gp, gf, gn = self.pen_hand(t)
        if t < 1.4:
            p = arc(rest, gp + UP * .02 * (1 - ease(t, 1.0, 1.3)), ease(t, .4, 1.3), .03)
            return self.at("r", p, gf, gn, ref="pinch@pinch"), ease(t, .1, .5)
        if t < 5.25:
            return self.at("r", gp, gf, gn, ref="pinch@pinch"), 1
        # 放下笔 → 两指按在收条右下角 → 推回去 → 收手
        rm = self.receipt_m(t)
        corner = rm @ Vector((.08, -.05, .022))
        if t < 6.2:
            u = ease(t, 5.25, 6.2)
            q = frame_q(gf, gn).slerp(frame_q(V(-.25, 1, -.15), V(0, .2, -1)), u)
            return self.at_q("r", arc(gp, corner, u, .04), q), 1
        if t < 7.6:
            return self.at("r", corner, V(-.25, 1, -.15), V(0, .2, -1)), 1
        p = arc(corner, rest, ease(t, 7.7, 8.8), .04)
        return self.at("r", p, V(-.25, 1, -.15), V(0, .2, -1)), 1 - ease(t, 8.4, 9.4)

    def grips(self, t):
        pen = ease(t, 1.1, 1.4) * (1 - ease(t, 5.1, 5.4))
        press = ease(t, 5.6, 6.2) * (1 - ease(t, 7.6, 8.0))
        return [("r", "pinch", pen), ("r", "press", press), ("r", "relax", 1 - max(pen, press))]

    def lean(self, t):
        return self.look_down(8 * ease(t, 0, .8), 15 * ease(t, 0, .8))


# ---------------------------------------------------------------------
COINS = [("penny", "copper", .0155, .0018), ("shilling", "silver", .0118, .0017), ("penny", "copper", .0155, .0018),
         ("halfcrown", "silver", .0160, .0022), ("florin", "silver", .0142, .0019), ("penny", "copper", .0155, .0018),
         ("shilling", "silver", .0118, .0017)]
EXTRA = [("halfpenny", "copper", .0128, .0015), ("penny", "copper", .0155, .0018), ("florin", "silver", .0142, .0019),
         ("penny", "copper", .0155, .0018), ("halfpenny", "copper", .0128, .0015)]


def coin_mesh(name, M, mat, r, h):
    return lathe(name, [(0, 0), (r * .97, 0), (r, h * .2), (r, h * .8), (r * .97, h), (r * .82, h * 1.04), (0, h * .9)],
                 28, M[mat])


class Coins(Shot):
    """替老人把钱数准：食指按着硬币一枚一枚从堆里拨出来，排成一行。"""
    seconds = 10.0
    eye, look = L(-.20, -.30, .38), L(.0, .08, 0)
    side = (L(.70, .05, .12), L(0, .05, .03))
    T0, STEP = .8, 1.15

    def build(self):
        M = self.M
        import random
        rnd = random.Random(9)
        self.pile = L(-.08, .10, 0)
        self.coins = []
        z = 0
        all_ = [(c, True) for c in COINS] + [(c, False) for c in EXTRA]
        rnd.shuffle(all_)
        # 堆：摊开一点，有的叠在别的上面
        placed = []
        for idx, ((nm, mat, r, h), counted) in enumerate(all_):
            off = V(rnd.uniform(-.035, .035), rnd.uniform(-.03, .03))
            p = self.pile + off
            under = [q for q in placed if (q[0] - p).xy.length < q[1] + r - .004]
            p.z = max([q[0].z + q[2] for q in under] + [self.pile.z])
            tilt = rot(V(rnd.uniform(-1, 1), rnd.uniform(-1, 1)), 4 if under else 0)
            placed.append((p, r, h))
            self.coins.append(dict(name=f"coin_{idx}_{nm}", mat=mat, r=r, h=h, p=p, q=tilt @ rot(UP, rnd.uniform(0, 360)),
                                   counted=counted))
        order = sorted([c for c in self.coins if c["counted"]], key=lambda c: -c["p"].z)
        for i, c in enumerate(order):
            c["i"] = i
            c["dest"] = L(.03 + .04 * i, .05 + .004 * (i % 2), 0)
        self.order = order
        for c in self.coins:
            o = coin_mesh(c["name"], M, c["mat"], c["r"], c["h"])
            self.add(o, self.coin_fn(c))

    def window(self, i):
        a = self.T0 + i * self.STEP
        return a, a + .35, a + .85, a + 1.05  # 落指、开始拨、拨到、抬指

    def coin_pos(self, c, t):
        if "i" not in c:
            # 上面的硬币被拨走后，压在下面的会落平一点
            return c["p"], c["q"]
        a, b, e, _ = self.window(c["i"])
        u = ease(t, b, e)
        p = c["p"].lerp(c["dest"], u)
        p.z = self.pile.z + (c["p"].z - self.pile.z) * (1 - ease(t, b, b + .25))
        return p, c["q"].slerp(rot(UP, 30 * c["i"]), u)

    def coin_fn(self, c):
        return lambda t: pose_m(*self.coin_pos(c, t))

    def hand(self, s, t):
        if s == "l":
            return self.at("l", L(-.25, -.05, .032), V(.55, .85), V(.15, 0, -1)), ease(t, .1, .8)
        rest = L(.20, -.12, .06)
        n, f = V(0, .25, -1), V(-.45, 1, -.45)
        k = int((t - self.T0) // self.STEP) if t >= self.T0 else -1
        if k < 0:
            c = self.order[0]
            top = c["p"] + UP * (c["h"] + .007)
            return self.at("r", arc(rest, top + UP * .03, ease(t, .1, self.T0), .02), f, n, ref="tip@tip"), ease(t, .05, .4)
        if k >= len(self.order):
            last = self.order[-1]
            p = arc(last["dest"] + UP * .035, L(.25, .02, .04), ease(t, self.T0 + len(self.order) * self.STEP, self.seconds - .5), .02)
            return self.at("r", p, f, n, ref="tip@tip"), 1 - ease(t, self.seconds - 1.2, self.seconds - .2)
        c = self.order[k]
        a, b, e, up = self.window(k)
        cp, _ = self.coin_pos(c, t)
        on = cp + UP * (c["h"] + .007)
        if t < b:
            prev = self.order[k - 1]["dest"] + UP * .035 if k else on + UP * .03
            p = arc(prev, on + UP * .012 * (1 - ease(t, a + .1, b)), ease(t, a - .05, b), .025)
        elif t < e:
            p = on
        else:
            p = on + UP * .03 * ease(t, e, up)
        return self.at("r", p, f, n, ref="tip@tip"), 1

    def grips(self, t):
        return [("r", "tip", ease(t, .2, .8)), ("l", "relax", 1)]

    def lean(self, t):
        return self.look_down(8 * ease(t, 0, .8), 17 * ease(t, 0, .8))


# ---------------------------------------------------------------------
def bag_mesh(M):
    """装满的帆布钱袋：底下摊开、鼓鼓的袋身，往上收成一撮，绳子扎住，上面一小簇皱口。原点在底面中心。"""
    from hands_lib import apply_all, join
    body = prim("uv_sphere", "bag_body", M["canvas"], segments=28, ring_count=16, radius=1)
    me = body.data
    for v in me.vertices:
        x, y, z = v.co
        a = math.atan2(y, x)
        zz = (z + 1) / 2  # 0 底 → 1 顶
        # 硬币压在底下：下半宽、扁；上半收成口
        r = .066 * math.sin(math.pi * min(1, .18 + zz * .95)) ** .6 if zz < .98 else .012
        r = max(.013, r * (1 - .72 * ease(zz, .45, 1.0)))
        # 布的皱褶：几道竖褶往收口那里聚，再加一点碎皱
        folds = .05 * math.sin(7 * a + 2 * zz) * ease(zz, .25, .9) + .025 * math.sin(13 * a + 5 * zz)
        wob = 1 + .07 * math.sin(3 * a + 1.3) * math.sin(math.pi * zz) + .04 * math.sin(5 * a) + folds
        v.co = Vector((math.cos(a) * r * wob if (x or y) else 0, math.sin(a) * r * wob * .86 if (x or y) else 0,
                       zz * .072 - .010 * math.sin(math.pi * zz) ** 2 * (1 - zz)))
    frill = [(.013, .072), (.011, .080)]
    import random
    rnd = random.Random(4)
    neck = lathe("bag_neck", frill + [(.016, .085), (.019, .089), (.017, .092)], 18, M["canvas"], cap=False)
    for v in neck.data.vertices:
        if v.co.z > .09:
            k = 1 + rnd.uniform(-.25, .2)
            v.co.x *= k
            v.co.y *= k
            v.co.z += rnd.uniform(-.004, .003)
    tie = prim("torus", "bag_tie", M["cord"], major_radius=.0125, minor_radius=.0022, location=(0, 0, .078),
               major_segments=18, minor_segments=6)
    apply_all(tie)
    tail = prim("cylinder", "bag_tail", M["cord"], vertices=6, radius=.002, depth=.05, location=(.016, -.012, .062),
                rotation=(.5, 1.0, 0))
    apply_all(tail)
    bag = join([body, neck, tie, tail], "pay_bag")
    for poly in bag.data.polygons:
        poly.use_smooth = False  # 布是一块块折出来的，不要瓷器那样的光滑面
    return bag


class LastPay(Shot):
    """埃尔西当着众人，把最后一只装足的钱袋推到桌沿。"""
    actor = "elsie"
    seconds = 5.8
    eye, look = L(.22, .64, .22), L(-.01, .06, .05)
    side = (L(.75, .15, .15), L(0, .15, .05))
    A, B = L(-.01, -.12, 0), L(.01, .13, 0)

    def build(self):
        self.add(bag_mesh(self.M), self.bag_m)
        # 桌上已经交出去的空袋子：叠着，压扁
        for i in range(3):
            o = box(f"empty_bag{i}", .11, .085, .006, self.M["canvas"])
            place(self.add(o), L(-.20 + .01 * i, .16 + .006 * i, .0062 * i), rot(UP, -12 + 9 * i))

    PUSH = Keys((1.0, 0.), (3.2, 1.))

    def bag_m(self, t):
        u = self.PUSH(t)
        moving = math.sin(math.pi * u) if 0 < u < 1 else 0
        return pose_m(self.A.lerp(self.B, u), rot(UP, -6 + 10 * u) @ rot(RIGHT, -5 * moving))

    def contact(self, s, t):
        m = self.bag_m(t)
        sign = 1 if s == "r" else -1
        return m @ Vector((sign * .060, -.030, .036))

    def hand(self, s, t):
        sign = 1 if s == "r" else -1
        rest = L(sign * .17, -.22, .07)
        c = self.contact(s, t)
        q = self.bag_m(t).to_quaternion()
        f, n = q @ V(-sign * .15, 1, -.35), q @ V(-sign * 1, .45, -.1)
        if t < 1.0:
            p = arc(rest, c - FWD * .01 * (1 - ease(t, .7, 1.0)), ease(t, .2, 1.0), .03)
            return self.at(s, p, f, n), ease(t, .1, .5)
        if t < 3.3:
            return self.at(s, c, f, n), 1
        # 松手，两手收回来，搭在桌上
        down = L(sign * .13, -.20, .021)
        u = ease(t, 3.4, 4.4)
        q = frame_q(f, n).slerp(frame_q(V(-sign * .4, 1), -UP), u)
        return self.at_q(s, arc(c, down, u, .04), q), 1

    def grips(self, t):
        return [(s, "cup", ease(t, .5, 1.0) * (1 - ease(t, 3.3, 3.8))) for s in "lr"] + \
               [(s, "flat", ease(t, 3.4, 4.2)) for s in "lr"]

    def lean(self, t):
        push = ease(t, .2, 1.0) * (1 - ease(t, 3.4, 4.6))
        reach = self.PUSH(t)
        return self.look_down(12 * push + 10 * reach * (1 - ease(t, 3.4, 4.6)) + 4, 10 + 6 * push)


# ---------------------------------------------------------------------
class Screw(Shot):
    """主角的右手拆了线：握着螺丝刀，一下一下慢慢拧；拧一下要松手再握。左手扶着盒子。"""
    actor = "hero"
    seconds = 6.0
    eye, look = L(.12, .46, .27), L(.02, .05, .14)
    side = (L(.70, .05, .20), L(0, .05, .10))
    SCREW = L(.04, .06, .062)

    def build(self):
        M = self.M
        box_ = box("work_box", .22, .14, .06, M["wood"])
        place(self.add(box_), L(.0, .07, 0), rot(UP, 4))
        plate = box("hinge_plate", .05, .022, .0015, M["brass"])
        place(self.add(plate), self.SCREW - UP * .002 + V(-.008, 0), rot(UP, 4))
        head = lathe("screw_head", [(0, 0), (.0046, 0), (.0046, .0008), (.0035, .0019), (0, .0021)], 16, M["brass"])
        slot = box("screw_slot", .0094, .0011, .0012, M["dark"], z0=.0012)
        from hands_lib import join
        sc = join([head, slot], "screw")
        self.add(sc, self.screw_m)
        self.sd = self.screwdriver()
        self.add(self.sd, self.sd_m)

    def screwdriver(self):
        before = set(bpy.data.objects)
        bpy.ops.import_scene.gltf(filepath=str(SRC_DIR / "screwdriver" / "screwdriver_1k.gltf"))
        new = [o for o in bpy.data.objects if o not in before and o.type == "MESH"]
        from hands_lib import apply_all, join
        for o in new:
            mw = o.matrix_world.copy()
            o.parent = None
            o.matrix_world = mw
            apply_all(o)
        o = join(new, "screwdriver") if len(new) > 1 else new[0]
        o.name = "screwdriver"
        vs = [v.co for v in o.data.vertices]
        ax = max(range(3), key=lambda i: max(v[i] for v in vs) - min(v[i] for v in vs))
        lo, hi = min(v[ax] for v in vs), max(v[ax] for v in vs)
        span = hi - lo

        def rad(end):
            sel = [v for v in vs if abs(v[ax] - end) < span * .08]
            return sum(math.hypot(*[v[i] for i in range(3) if i != ax]) for v in sel) / max(1, len(sel))
        tip_low = rad(lo) < rad(hi)
        # 把刀尖放到原点，刀杆朝 +z
        axis = Vector([1 if i == ax else 0 for i in range(3)]) * (1 if tip_low else -1)
        tip = Vector([0, 0, 0])
        tip[ax] = lo if tip_low else hi
        q = axis.rotation_difference(Vector((0, 0, 1)))
        o.data.transform(q.to_matrix().to_4x4() @ Matrix.Translation(-tip))
        cx = sum(v.co.x for v in o.data.vertices) / len(o.data.vertices)
        cy = sum(v.co.y for v in o.data.vertices) / len(o.data.vertices)
        o.data.transform(Matrix.Translation((-cx, -cy, 0)))
        self.SD_LEN = span
        print("SCREWDRIVER len", round(span, 3), "axis", ax, "tip_low", tip_low)
        return o

    # 拧：每下 70°，中间松手把手腕转回去再握
    TURNS = [(1.0, 2.3), (3.2, 4.5)]
    REGRIP = [(2.5, 3.1), (4.7, 5.3)]

    def sd_angle(self, t):
        return sum(70 * ease(t, a, b) for a, b in self.TURNS)

    def hand_angle(self, t):
        return self.sd_angle(t) - sum(70 * ease(t, a, b) for a, b in self.REGRIP)

    def screw_m(self, t):
        return pose_m(self.SCREW + UP * (-.0007 * self.sd_angle(t) / 70), rot(UP, 30 + self.sd_angle(t)))

    def sd_m(self, t):
        sink = -.0007 * self.sd_angle(t) / 70
        tilt = rot(V(1, -1), 5)
        return pose_m(self.SCREW + UP * (.0018 + sink), tilt @ rot(UP, 30 + self.sd_angle(t)))

    def hand(self, s, t):
        if s == "l":
            p = L(-.07, .05, .062 + .028)
            return self.at("l", p, V(.6, .8), -UP), ease(t, .1, .6)
        m = self.sd_m(t)
        q = m.to_quaternion()
        ax = q @ Vector((0, 0, 1))
        grip_h = self.SD_LEN - .055
        center = m @ Vector((0, 0, grip_h))
        loose = sum(bump(t, a, a + .15, b - .15, b) for a, b in self.REGRIP)
        ang = math.radians(self.hand_angle(t) - 25)
        side = Vector((math.cos(ang), math.sin(ang), 0))
        # 掌心贴着刀柄外侧：n 朝刀柄轴，手指绕过去（f 横着），松手时掌心离开一点
        n = -side
        f = ax.cross(side).normalized()
        p = center + side * (.019 + .012 * loose)
        if t < 1.0:
            rest = L(.30, -.10, .10)
            u = ease(t, .1, .9)
            return self.at("r", arc(rest, p + side * .03 * (1 - u), u, .03), f, n), ease(t, .05, .5)
        return self.at("r", p, f, n), 1

    def grips(self, t):
        loose = sum(bump(t, a, a + .15, b - .15, b) for a, b in self.REGRIP)
        g = ease(t, .7, 1.0)
        return [("r", "fist", g * (1 - .6 * loose)), ("l", "flat", ease(t, .1, .6))]

    def pole(self, s, t, sh):
        sign = 1 if s == "r" else -1
        return sh - UP * .6 + RIGHT * sign * .40 - FWD * .05

    def lean(self, t):
        strain = sum(bump(t, a + .2, a + .6, b - .2, b + .1) for a, b in self.TURNS)
        return self.look_down(8 + 2 * strain, 15)


# ---------------------------------------------------------------------
class PocketLetter(Shot):
    """把信收进上衣右边的口袋：信从胸前下来，插进口袋，手松开垂下。"""
    seconds = 2.3
    body = True
    papers = {"letter_face": {"envelope": "callName"}}
    eye, look = V(.62, .78, 1.18), V(.10, .08, 1.00)
    side = (V(1.2, .0, 1.0), V(0, .05, 1.0))

    def build(self):
        M = self.M
        g = bpy.data.objects.new("letter", None)
        bpy.context.scene.collection.objects.link(g)
        face = sheet("letter_face", .15, .09, M["paper"], z=.0004)
        back = sheet("letter_back", .15, .09, M["paper"], flip=True)
        for o in (face, back):
            parent(o, g)
        self.props += [face, back]
        self.add(g, self.letter_m)
        # 口袋位置：从骨架量（右大腿根往前、往外、往上）
        th = self.a.bone_world(0, "thigh_r")
        self.POCKET = th + FWD * .115 + RIGHT * .045 + UP * .055
        print("POCKET", tuple(round(x, 3) for x in self.POCKET))

    def letter_pose(self, t):
        # 信竖着（宽边水平），正面朝前；插进口袋时往下沉
        start = V(.15, .24, 1.12)
        above = self.POCKET + UP * .075 + FWD * .006
        inside = self.POCKET - UP * .045 - FWD * .035
        if t < .95:
            p = arc(start, above, ease(t, 0, .95), .0)
        else:
            p = above.lerp(inside, ease(t, .95, 1.5))
        tilt = 25 * (1 - ease(t, .2, .95))
        q = rot(UP, -12) @ rot(RIGHT, 90 - 8) @ rot(V(0, 1), tilt)
        return p, q

    def letter_m(self, t):
        # 手松开时信已经在口袋里：收起来（在衣服外面会露出一截）
        k = 1 - ease(t, 1.45, 1.6)
        return pose_m(*self.letter_pose(t), (max(k, 1e-3),) * 3)

    def hand(self, s, t):
        if s == "l":
            return None, 0
        p, q = self.letter_pose(min(t, 1.5))
        top = p + q @ Vector((.04, .045, 0))
        n = q @ Vector((0, 0, -1))
        f = q @ Vector((-.3, -1, 0))
        g = self.at("r", top + q @ Vector((0, 0, .008)), f, n, ref="pinch@pinch")
        return g, 1 - ease(t, 1.5, 2.3)

    def pole(self, s, t, sh):
        return sh - UP * .3 + RIGHT * .35 - FWD * .35

    def grips(self, t):
        return [("r", "pinch", 1 - ease(t, 1.45, 1.75)), ("r", "relax", ease(t, 1.45, 1.9))]

    def lean(self, t):
        return {"head": rot(RIGHT, -12 * ease(t, 0, .6))}


SHOTS = {"correction": Correction, "post": Post, "tally": Tally, "stamp": Stamp, "receipt": Receipt,
         "coins": Coins, "lastPay": LastPay, "screw": Screw, "pocketLetter": PocketLetter}
