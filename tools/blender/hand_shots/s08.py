"""第 8 章 · 修理间。以桌面中心为原点，长度用米，时间用秒。"""
import math

import bpy
from mathutils import Quaternion

from hands_lib import UP, arc, bump, ease, join, material, mesh_obj, pose_m, rot
from hand_shots.common import FWD, RIGHT, L, Shot, V, box, lathe, parent, sheet, tremor

SCENE = "s08_night"
I = Quaternion()
SHOTS = {}


def place(obj, p, q=I):
    obj.location = p
    obj.rotation_mode = "QUATERNION"
    obj.rotation_quaternion = q
    return obj


def disc(name, r, h, m, n=24):
    return lathe(name, [(r, 0), (r, h)], n, m)


def solid(parts, name):
    # 合并不发生相对运动的零件，保留各自材质。第一件的局部坐标系就是组合坐标系。
    bpy.context.view_layer.update()
    return join(parts, name)


class Desk(Shot):
    options = dict(keepPose=True, tableDepth=.986, tableZ=-.22, deskFill=[-.47, 2.21, -.055])
    side = (L(.64, -.03, .15), L(0, -.01, .06))

    @property
    def eye_portrait(self):
        # 拉高竖屏机位，避开后脑和肩膀。取景中心不变。
        ray = self.eye - self.look
        return self.look + V(ray.x * 1.47, ray.y * 1.05, ray.z * 2.25)

    def lean(self, t):
        return self.look_down(11 + .6 * math.sin(t * 3), 15)

    def page(self, name, kind, w, d, p, q=I, motion=None):
        obj = self.add(sheet(name, w, d, self.M["paper"]), motion)
        if kind:
            self.papers[name] = {"print": kind}
        return place(obj, p, q)

    def group(self, name, motion):
        obj = bpy.data.objects.new(name, None)
        self.stage.scene.collection.objects.link(obj)
        return self.add(obj, motion)


class Read(Desk):
    """左手压住纸边，右手指腹换行时提起。轨迹坐标直接对应 512×320 的印字画布。"""
    eye, look = L(-.067, -.255, .365), L(0, .009, .004)
    center, angle = L(0, .008, .004), rot(UP, 3)
    w, d = .322, .201

    def px(self, x, y):
        return self.center + self.angle @ V((x / 512 - .5) * self.w, (.5 - y / 320) * self.d)

    def build(self):
        for i in range(2):
            self.page("copy%d" % i, None, self.w, self.d, L(-.011 + i * .015, .015, .001 + .001*i),
                      rot(UP, -3 + 4*i))
        self.page("reading", self.text, self.w, self.d, self.center, self.angle)

    def finger(self, t):
        p = L(.17, -.11, .047)
        end = 0
        for a, b, x, y, x1, y1 in self.trace:
            start = self.px(x, y)
            if t < a:
                return arc(p, start, ease(t, end, a), .022)
            p = start.lerp(self.px(x1, y1), ease(t, a, b))
            if t <= b:
                break
            end = b
        return p

    def hand(self, s, t):
        if s == "l":
            return self.at(s, self.px(16, 235) + UP*.030, V(.18, 1), V(0, -.065, -1)), 1
        return self.at(s, self.finger(t) + UP*.005, V(-.54, 1), V(.27, -.51, -1), "tip@point"), 1

    def grips(self, t):
        return [("r", "point", 1), ("l", "flat", 1)]


class Letter(Read):
    seconds, text = 5.7, "letter"
    trace = [(.54, 1.15, 142, 65, 338, 65), (1.55, 2.56, 76, 134, 390, 134),
             (3.0, 3.93, 115, 184, 349, 184), (4.39, 5.19, 183, 284, 308, 284)]


class Map(Read):
    # 不折。依照印好的红线，指过扶手、换边处，停在歇脚点。
    seconds, text = 1.8, "map"
    trace = [(.34, .72, 255, 97, 302, 152), (.73, 1.06, 302, 152, 245, 202),
             (1.08, 1.48, 245, 202, 360, 221)]


class Confession(Read):
    seconds, text = 2.4, "admission"
    trace = [(.35, 1.2, 57, 134, 409, 134), (1.52, 1.98, 116, 184, 248, 184)]


class Errors(Read):
    seconds, text = 2.4, "errors"
    trace = [(.34, .66, 144, 136, 184, 136), (1.01, 1.29, 258, 183, 311, 183),
             (1.65, 2.13, 105, 235, 165, 235)]


class Repair(Desk):
    """左手推开上面的错字稿，右指从表格落到客户名。"""
    seconds = 1.63
    eye, look = L(.035, -.205, .37), L(-.006, .004)

    def cover(self, t):
        return L(.003, .005, .004).lerp(L(-.254, -.034, .004), ease(t, .05, .91))

    def build(self):
        self.page("watch", "watchTicket", .257, .161, L(.019, -.004, .002))
        self.page("draft", "errors", .322, .201, self.cover(0), motion=lambda t: pose_m(self.cover(t), I))

    def hand(self, s, t):
        if s == "l":
            return self.at(s, self.cover(t) + V(-.076, -.038, .03), V(.16, 1), V(0, -.065, -1)), 1
        p = arc(L(.195, -.084, .046), L(.065, -.061, .010), ease(t, .53, 1.28), .018)
        return self.at(s, p, V(-.66, 1), V(.29, -.48, -1), "tip@point"), 1

    def grips(self, t):
        return [("l", "flat", 1), ("r", "point", 1)]


class Pocket(Shot):
    """醒来时手已插在袋中。手腕摸到袋底，松开，空手抽出。"""
    body, seconds = True, 2.4
    options = dict(keepPose=True, deskFill=[.69, 1.58, -.71])
    side = (V(.93, .12, 1.03), V(.12, .09, 1.0))

    def build(self):
        self.seam = self.a.bone_world(0, "thigh_r") + V(.034, .110, .132)
        self.eye, self.look = self.seam + V(.335, .395, .121), self.seam + V(.02, 0, -.012)
        self.eye_portrait = self.seam + V(.54, .62, .173)

    def hand(self, s, t):
        if s == "l":
            return None, 0
        pull = ease(t, .86, 1.62)
        relax = ease(t, 1.55, 2.35)
        p = self.seam + V(-.02 + .008 * math.sin(9*t), -.064, -.015 - .020*bump(t, .1, .52, .69, 1.05))
        p = p.lerp(self.seam + V(.025, .058, .139), pull)
        p = arc(p, self.seam + V(.129, .064, -.126), relax, .024)
        return self.at(s, p, V(-.32, -.18 + pull*.6, -1), V(-1, -.61, .22)), 1

    def grips(self, t):
        return [("r", "relax", 1 - .9*bump(t, .82, 1.57, 1.82, 2.33))]


SHOTS.update(letter=Letter, map=Map, confession=Confession, errors=Errors, repair=Repair, pocket=Pocket)


# 打字机。可动键帽、打字杆和纸架都取同一串击键时刻，避免只动手、没有落键。
def rod(name, a, b, radius, mat, n=12):
    return place(disc(name, radius, (b-a).length, mat, n), a, UP.rotation_difference((b-a).normalized()))


def clock(sh, p):
    """拆下后盖的座钟；摆锤只受重力垂下，没有走时。"""
    m = sh.M
    face = V(0, -.024, .189)
    front = rot(RIGHT, 90)
    bits = [box("foot", .171, .093, .015, m["wood"]),
            place(box("inlay", .164, .085, .005, m["brass"]), UP*.015),
            place(box("arch", .154, .05, .096, m["wood"]), UP*.131)]
    for sign in (-1, 1):
        for r, z, h, metal in [(.012, .018, .113, "wood"), (.016, .02, .012, "brass"),
                               (.015, .118, .014, "brass")]:
            bits.append(place(disc("post", r, h, m[metal]), V(.064*sign, 0, z)))
    for r, h, y, mat in [(.077, .048, .022, "wood"), (.068, .007, -.025, "brass"),
                         (.061, .003, -.032, "paper"), (.004, .010, -.035, "iron")]:
        bits.append(place(disc("case", r, h, m[mat], 48), V(0, y, face.z), front))
    for j in range(60):
        q = rot(FWD, 6*j)
        bits.append(place(box("tick", .003 if j%5==0 else .001, .001, .009 if j%5==0 else .004, m["dark"]),
                          face + q @ V(0, -.012, .048 if j%5==0 else .053), q))
    for deg, length in [(47, .041), (-73, .032)]:
        bits.append(place(box("hand", .004, .003, length, m["dark"]), face - FWD*.015, rot(FWD, deg)))
    bits += [place(disc("stem", .0025, .091, m["brass"]), UP*.056),
             place(disc("bob", .024, .013, m["brass"]), V(0, .005, .059), front),
             place(disc("centre", .015, .003, m["copper"]), V(0, -.008, .059), front)]
    # 两枚拆下的齿轮
    for i, size in enumerate((.017, .011)):
        c = V(.045 - .044*i, -.075, .001)
        bits.append(place(disc("cog", size, .003, m["brass"]), c))
        bits.append(place(disc("pinion", size*.27, .007, m["iron"]), c))
        for j in range(14):
            q = rot(UP, 360*j/14)
            bits.append(place(box("tooth", .004, .004, .003, m["brass"]), c + q @ RIGHT*size, q))
    place(sh.add(solid(bits, "unfinished_clock")), p, rot(UP, -12))


# 机械键帽上的字。九点阵按从左到右、从上到下编号，多笔用空格断开。
# 把字和帽沿并到一起，按下去时不需要单独跟踪贴花。
KEYS = ("ZXCVBNM,./-", "ASDFGHJKL:;", "QWERTYUIOP?")
LETTERS = {
    "A":"618 35", "B":"067543 01253", "C":"2103678", "D":"0675210", "E":"2103678 34",
    "F":"602 34", "G":"210367854", "H":"06 35 28", "I":"02 17 68", "J":"02876",
    "K":"06 248", "L":"068", "M":"60428", "N":"6082", "O":"02860", "P":"60253",
    "Q":"02860 48", "R":"60253 48", "S":"203586", "T":"02 17", "U":"0682",
    "V":"072", "W":"06482", "X":"08 26", "Y":"042 47", "Z":"0268", ",":"47",
    ".":"67", "/":"26", "-":"35", ":":"14 78", ";":"14 76", "?":"0254 78",
}


def key_letter(i, j, m):
    strokes = LETTERS[KEYS[j][i]]
    verts, faces = [], []
    def point(c):
        return V((int(c)%3-1)*.003, (1-int(c)//3)*.0042, .0262+.009*j)
    for line in strokes.split():
        for a, b in zip(line, line[1:]):
            p, q = point(a), point(b)
            u = (q-p).normalized()*.00054
            v = UP.cross(u)
            faces.append(tuple(range(len(verts), len(verts)+4)))
            verts.extend([p-u-v, q+u-v, q+u+v, p-u+v])
    return mesh_obj("type", verts, faces, m)


class Machine(Desk):
    actor, seconds = "hero", 2.4
    eye, look = L(-.035, -.307, .474), L(0, -.016, .115)
    side = (L(.64, -.21, .182), L(0, -.08, .109))
    feed = 0
    injured = blue = police = False
    # t，哪只手，哪一列，哪一排
    beats = ((.38, "l", 3, 1), (1.19, "r", 7, 0), (1.86, "l", 4, 2))

    def key(self, i, j):
        return L((i-5)*.021 + (j-1)*.004, -.117 + j*.023, .06 + .009*j)

    def travel(self, t, i, j):
        return max((bump(t, a-.085, a, a+.035, a+.12)
                    for a, _, x, y in self.beats if (x, y)==(i, j)), default=0)

    def carriage(self, t):
        return -.004 * sum(ease(t, a+.03, a+.11) for a, *_ in self.beats)

    def machine(self):
        m = self.M
        parts = [box("base", .30, .255, .025, m["dark"]),
                 place(box("rim", .294, .249, .004, m["brass"]), UP*.025),
                 place(box("bed", .25, .234, .003, m["dark"]), UP*.029),
                 place(box("hood", .287, .114, .073, m["iron"]), V(0, .069, .026)),
                 place(box("enamel", .258, .011, .047, m["dark"]), V(0, .013, .043)),
                 place(box("space", .142, .013, .012, m["dark"]), V(0, -.119, .034))]
        for sign in (-1, 1):
            parts.append(place(box("frame", .024, .215, .026, m["dark"]), V(sign*.133, 0, .027)))
            for r, h, z, color in ((.026, .012, .098, "dark"), (.023, .003, .11, "iron"),
                                   (.006, .007, .112, "brass")):
                parts.append(place(disc("spool", r, h, m[color]), V(sign*.106, .035, z)))
        for j in range(3):
            for i in range(11):
                c = self.key(i, j)
                moving = any((x, y)==(i, j) for _, _, x, y in self.beats)
                k = [disc("stem", .003, .021 + .009*j, m["iron"], 6),
                     place(disc("collar", .0096, .004, m["brass"], 12), UP*(.021 + .009*j)),
                     place(disc("ivory", .008, .001, m["paper"], 12), UP*(.025 + .009*j)),
                     key_letter(i, j, m["dark"])]
                q = c-UP*(.026+.009*j)
                if moving:
                    self.add(solid(k, "key%d%d"%(i, j)), lambda t, i=i, j=j, p=q:
                             pose_m(p - UP*.006*self.travel(t, i, j), I))
                else:
                    for part in k:
                        part.location += q - L(0, -.017)
                    parts.extend(k)
        for i in range(-10, 11):
            parts.append(rod("bar", V(.009*i, .016, .056), V(.005*i, .033, .096), .0015, m["silver"], 6))
        place(self.add(solid(parts, "typewriter")), L(0, -.017))
        # 滚筒与送纸架
        axis = rot(FWD, 90)
        roller = [box("rail", .343, .021, .014, m["iron"]),
                  place(disc("rubber", .023, .286, m["dark"]), V(-.143, 0, .027), axis),
                  place(disc("axle", .006, .365, m["silver"]), V(-.182, 0, .027), axis),
                  place(disc("guide", .003, .294, m["silver"]), V(-.147, -.031, .031), axis)]
        for sign in (-1, 1):
            roller.append(place(disc("stop", .015, .022, m["iron"]), V(.087*sign-.011, -.029, .031), axis))
            roller.append(place(disc("knob", .019, .025, m["dark"]), V(.171*sign-.0125, 0, .027), axis))
        self.add(solid(roller, "carriage"), lambda t: pose_m(L(self.carriage(t), .076, .097), I))
        if self.beats:
            hammer = solid([box("typebar", .004, .004, .057, m["silver"]),
                            place(box("slug", .011, .006, .009, m["dark"]), UP*.055)], "striker")
            self.add(hammer, lambda t: pose_m(L(0, .026, .092), rot(RIGHT, 67 - 94*max(
                bump(t, a-.02, a+.03, a+.065, a+.13) for a, *_ in self.beats))))

    def paper(self):
        # 纸头不伸缩，空白页从滚筒和金属压杆之间逐渐露出。
        q = rot(RIGHT, 74)
        def height(t):
            return .102 if not self.feed else .094*ease(t, .05, self.feed)
        def start(t):
            return L(self.carriage(t), .049, .128)
        self.add(sheet("blank", .206, 1, self.M["paper"]), lambda t: pose_m(
            start(t) + q @ FWD*(height(t)/2), q, (1, max(.0001, height(t)), 1)))
        self.page("heading", "policeForm" if self.police else None, .206, .044, L(0, 0),
                  motion=lambda t: pose_m(start(t)+q@FWD*(height(t)+.022), q))

    def build(self):
        self.machine()
        self.paper()
        if self.blue:
            self.page("duplicate", "blue", .16, .10, L(-.234, -.064, .003))
            place(self.add(box("crease", .0018, .10, .0005, self.M["pencil"])), L(-.234, -.064, .0033))
            place(self.add(box("board", .237, .179, .015, self.M["wood"])), L(-.286, .11))
            glass = material("Ground glass", (.68, .84, .76, 1), .25)
            place(self.add(box("glass", .22, .163, .004, glass)), L(-.286, .11, .015))
            for i in range(2):
                p, q = L(-.318+i*.09, .11, .019+i*.019), rot(UP, -8+i*12)
                place(self.add(box("ledger%d"%i, .117, .143, .016, self.M["cord"])), p, q)
                self.page("hours%d"%i, "hours", .108, .10, p+UP*.0165, q)
        if self.injured:
            clock(self, L(.255, .108))
            bandage(self, self.rest)

    rest = L(.207, -.124, .034)

    def typing(self, s, t):
        taps = [(a, self.key(i, j), self.travel(t, i, j)) for a, hand, i, j in self.beats if hand==s]
        if not taps:
            return self.key(3 if s=="l" else 7, 1) + UP*.021
        p = taps[0][1]
        for (a, _, _), (b, dest, _) in zip(taps, taps[1:]):
            p = p.lerp(dest, ease(t, a+.075, b-.07))
        depth = max(x[2] for x in taps)
        return p + UP*(.024-.025*depth) + tremor(t, .0012)*(1-depth)

    def hand(self, s, t):
        if self.injured and s=="r":
            return self.at(s, self.rest, FWD, V(0, -.11, -1)), 1
        if self.blue and s=="l":
            return self.at(s, L(-.235, -.116, .03), FWD, V(0, -.055, -1)), 1
        sign = 1 if s=="r" else -1
        p = self.typing(s, t)
        n = V(.27*sign, -.62, -1)
        if self.feed and s=="r":
            u = ease(t, self.feed, self.feed+.32)
            knob = L(.173, .076, .124) + rot(RIGHT, 45-112*ease(t, .05, self.feed)) @ V(0, 0, .022)
            p = arc(knob, p, u, .042)
            n = V(-.65, -.46, -1).lerp(n, u)
        return self.at(s, p, V(-.46*sign, 1), n, "tip@point"), 1

    def grips(self, t):
        return [("r", "flat" if self.injured else "point", 1), ("l", "flat" if self.blue else "point", 1)]


def bandage(sh, at):
    """连续螺旋缠布。腕窄掌宽，边缘翻卷，接缝错开，露出指尖。"""
    cloth = material("Cotton gauze", (.77, .716, .61, 1), .96)
    verts, faces = [], []
    # 横截面以掌背为峰。每一圈的上一条边压在下一圈上，避免直筒断口。
    profile = [(-.012, -.0015), (-.011, .0003), (-.007, .0011), (.002, .0017),
               (.009, .0028), (.011, .0027), (.012, .001)]
    n = len(profile)
    for i in range(24*6+1):
        a = i * math.tau/24 + math.pi
        for j, (dy, lift) in enumerate(profile):
            y = -.054 + i/24*.015 + dy + .006*math.sin(a+.7) + .003*math.sin(2*a+.046*i)
            u = ease(y, -.061, .016)
            lift += .0007*math.sin(4*a+dy*250) + .00045*math.cos(7*a+.05*i)
            x = (.038+.009*u+lift)*math.sin(a)
            z = .021 - (y+.056)*.112 + (.036-.005*u+lift)*math.cos(a)
            verts.append(at + V(x, y, z))
            k = i*n+j
            if i and j:
                faces.append((k-n-1, k-1, k, k-n))
    wrap = sh.add(mesh_obj("dressing", verts, faces, cloth))
    for poly in wrap.data.polygons:
        poly.use_smooth = True


class Blue(Machine):
    seconds, blue, feed = 3.83, True, .57
    eye, look = L(-.278, -.296, .606), L(-.081, .003, .104)
    eye_portrait = L(-.387, -.316, 1.742)
    beats = tuple((t, "r", i, j) for t, i, j in [(1.07, 6, 1), (1.43, 7, 0), (1.73, 8, 1),
                   (2.37, 5, 1), (2.82, 6, 2), (3.17, 7, 1), (3.57, 8, 0)])


class Police(Machine):
    eye, look = L(-.057, -.334, .515), L(.006, -.004, .138)
    seconds, police, feed = 2.03, True, .34
    beats = tuple((.72+i*.137, "lr"[i%2], k, i%3) for i, k in enumerate([4, 6, 2, 8, 4, 7, 3, 6, 4, 7]))


class Single(Machine):
    injured = True
    beats = ((.25, "l", 4, 0), (2.04, "l", 3, 1))
    variants = [{"node": "look", "kind": "longPause"}]
    eye, look = L(.107, -.244, .421), L(.046, -.082, .088)


class LongPause(Single):
    seconds = 6.4
    eye, look = L(.167, -.304, .539), L(.068, .002, .108)
    beats = ((.38, "l", 4, 2), (2.42, "l", 5, 0), (5.78, "l", 3, 1))


class Stop(Machine):
    beats = ((.14, "r", 7, 1), (.42, "l", 3, 1))
    variants = [{"node": "night_hand", "kind": "hover"}]

    def typing(self, s, t):
        return super().typing(s, t) + UP*(.019*ease(t, .54, 1.21))


class Hover(Single):
    beats = ()

    def typing(self, s, t):
        return self.key(4, 1) + UP*(.052-.034*ease(t, 0, .56)) + tremor(t, .001)


class Restart(Machine):
    variants = [{"flag": "brum_hero_hand", "kind": "resumeLeft"},
                {"node": "night", "index": 8, "kind": "slowKeys"},
                {"node": "look", "kind": "slowKeys"}, {"node": "leave_end", "kind": "slowKeys"}]
    beats = ((.14, "l", 3, 0), (1.35, "r", 6, 1), (1.71, "l", 4, 1), (2.08, "r", 7, 2))


class Slow(Machine):
    beats = ((.59, "l", 3, 0), (1.91, "r", 7, 1))


class ResumeLeft(Single):
    beats = ((.18, "l", 3, 0), (1.57, "l", 4, 1), (2.14, "l", 5, 2))


SHOTS.update(typeBlue=Blue, typePolice=Police, singleKey=Single, longPause=LongPause, stopKeys=Stop,
             hover=Hover, restart=Restart, slowKeys=Slow, resumeLeft=ResumeLeft)


# 三句「闸水声」留给物件本身。台灯下的复写纸、空滚筒、停钟。
def lamp(sh, p):
    m = sh.M
    green = material("Bottle green enamel", (.035, .205, .147, 1), .18, .24)
    shade = lathe("shade", [(.10, 0), (.099, .012), (.069, .057), (.044, .07), (.015, .077)], 40, green)
    bits = [lathe("base", [(.07, 0), (.067, .009), (.043, .019), (.012, .032)], 36, m["brass"]),
            place(disc("upright", .007, .218, m["brass"]), UP*.026),
            rod("arm", UP*.237, V(.075, 0, .279), .007, m["brass"]),
            place(shade, V(.075, 0, .197)),
            place(disc("reed", .101, .004, m["brass"], 40), V(.075, 0, .196)),
            rod("chain", V(.05, -.042, .194), V(.05, -.042, .089), .001, m["brass"]),
            place(disc("pull", .005, .012, m["brass"]), V(.05, -.042, .078))]
    place(sh.add(solid(bits, "reading_lamp")), p)


class Still(Desk):
    seconds = 2.4

    def hand(self, s, t):
        # 视线在桌面停住，不让待机摆手扫过画面。
        return self.at(s, L(.31 if s=="r" else -.31, -.34, -.22), -UP, RIGHT if s=="l" else -RIGHT), 1


class Carbon(Still):
    eye, look = L(.12, -.37, .334), L(-.024, .023, .074)

    def build(self):
        lamp(self, L(-.195, .108))
        pages = []
        indigo = material("Indigo carbon", (.042, .075, .14, 1), .32)
        for i in range(19):
            q = rot(UP, math.sin(i*1.6)*5)
            pages.append(place(box("page", .225, .152, .0011, indigo if i%2==0 else self.M["news"]),
                               L(.031, .005, i*.0012), q))
        self.add(solid(pages, "carbon_copies"))
        self.page("copy", "carbon", .204, .133, L(.043, -.006, .024), rot(UP, 7))


class Empty(Still, Machine):
    actor = "player"
    beats = ()
    eye, look = L(.146, -.389, .265), L(-.035, .035, .104)

    def build(self):
        self.machine()
        lamp(self, L(-.267, .104))

    def grips(self, t):
        return []


class Clock(Still):
    eye, look = L(.092, -.003, .216), L(0, .426, .132)
    eye_portrait = L(.193, -.172, .324)
    side = (L(.365, -.161, .202), look)

    def build(self):
        clock(self, L(0, .443))


# 抽稿、对折两次、压住。四个象限共用一幅纸面，各绕自己的折线动。
class Fold(Machine):
    seconds = 3.25
    beats = ()
    eye, look = L(-.072, -.262, .828), L(-.064, -.061, .139)
    eye_portrait = L(.027, -.291, 1.572)
    side = (L(.67, -.255, .26), L(0, -.024, .126))
    offset, flat = V(-.21, -.035), L(.065, -.064, .002)
    half_w, half_d = .103, .077

    def build(self):
        self.machine()
        base = self.group("machine_offset", lambda t: pose_m(self.offset, I))
        for obj in self.props[:-1]:
            parent(obj, base)
        for x in (-1, 1):
            for y in (-1, 1):
                name = "panel%d%d" % (x+1, y+1)
                def pose(t, x=x, y=y):
                    return self.panel(t, x*self.half_w/2, y*self.half_d/2)
                face = self.add(sheet(name, self.half_w, self.half_d, self.M["paper"],
                                      (0, .5) if x<0 else (.5, 1)), pose)
                for uv in face.data.uv_layers.active.data:
                    uv.uv[1] = uv.uv[1]/2 + (.5 if y>0 else 0)
                self.papers[name] = {"print": "admission"}
                # 让翻起的背面盖过双面纸的正文。
                self.add(sheet(name+"_back", self.half_w, self.half_d, self.M["news"], z=-.00032, flip=True), pose)

    def panel(self, t, x, y):
        start = L(0, .049, .128) + self.offset + rot(RIGHT, 74) @ FWD*self.half_d
        u = ease(t, .37, 1.17)
        pos = arc(start + UP*(.086*ease(t, 0, .37)), self.flat, u, .047)
        q = rot(RIGHT, 74*(1-u))
        # 左半页翻到右半页，远端再向自己折过来。
        a = ease(t, 1.26, 1.98) if x<0 else 0
        b = ease(t, 2.13, 2.86) if y>0 else 0
        q = q @ rot(RIGHT, 180*b) @ rot(FWD, 180*a)
        return pose_m(pos + q @ V(x, y) + UP*(.0011*a*(1-2*b)+.0036*b), q)

    def hand(self, s, t):
        if s=="l":
            # 先抽出左上角，再松指换到左边中段。第一道折缝压牢后退开。
            x, y = -.082, .071-.087*ease(t, .75, 1.24)
            p = self.panel(t, x, y).translation
            p += UP*(.008 + .022*bump(t, .75, 1, 1, 1.25))
            p = arc(p, L(-.015, -.188, .059), ease(t, 2.02, 2.43), .045)
            n = V(0, -.9, -.35).lerp(V(-.25, -.56, -1), ease(t, .35, 1.22))
            pick = 1-ease(t, .76, 1.24)
            g = self.at(s, p, V(.79, 1), n, "pinch@pinch")
            h = self.at(s, p, V(.79, 1), n, "tip@point")
            return (h[0].lerp(g[0], pick), h[1]), 1
        p = self.panel(t, .093, -.061).translation + UP*.006
        edge = self.panel(t, .069, .07).translation + UP*.006
        p = arc(p, edge, ease(t, 1.68, 2.1), .043)
        p = arc(L(.195, -.078, .106), p, ease(t, .74, 1.16), .026)
        return self.at(s, p, V(-.32, 1), V(.26, -.62, -1), "tip@point"), 1

    def grips(self, t):
        u = ease(t, .76, 1.24)
        return [("l", "pinch", 1-u), ("l", "point", u), ("r", "point", 1)]


class Hold(Desk):
    seconds, actor = 2.4, "hero"
    eye, look = L(.285, .157, .266), L(.086, -.078, .017)
    side = (L(.538, -.105, .078), look)

    def build(self):
        for i in range(4):
            self.page("fold%d"%i, None, .103, .077, L(.115 + i*.0007, -.102, .001+i*.0011), rot(UP, i-2))

    def hand(self, s, t):
        if s=="l":
            return self.at(s, L(-.172, -.094, .031), V(.22, 1), -UP), 1
        p = L(.123, -.166, .031 - .003*ease(t, .07, .51))
        return self.at(s, p, V(-.12, 1), V(0, -.065, -1)), 1

    def grips(self, t):
        return [("l", "flat", 1), ("r", "flat", 1)]


class Sort(Desk):
    """两摞各十三张，按住一摞并拢，最后一张从右边单独移上来。"""
    seconds = 3.2
    eye, look = L(.016, -.247, .523), L(0, -.022, .021)
    eye_portrait = L(.11, -.276, 1.56)

    def bundle(self, t):
        u = ease(t, .28, 1.48)
        return arc(L(-.185, -.057), L(0, .012, .012), u, .056)

    def last(self, t):
        u = ease(t, 1.75, 2.82)
        return arc(L(.184, -.062, .002), L(-.007, .019, .026), u, .062)

    def build(self):
        for group in range(2):
            parts = []
            for i in range(13):
                parts.append(place(box("slip", .146, .09, .0008, self.M["news" if i%2 else "paper"]),
                                   V(.003*math.sin(1.7*i), .002*math.sin(i*3), .0009*i),
                                   rot(UP, 3*math.sin(i*2))))
            block = self.add(solid(parts, "receipts%d"%group))
            mark = self.page("number%d"%group, "receipt", .143, .088, V(0, 0, .0119))
            self.papers[mark.name]["number"] = 2 if group else 15
            parent(mark, block)
            if group:
                self.tracks[block.name] = (block, lambda t: pose_m(self.bundle(t), rot(UP, -12*(1-ease(t, .28, 1.48)))))
            else:
                place(block, L(0, .012))
        outline = [(0, 0), (1, 0), (1, 1), (.22, 1), (.153, .88), (.136, .89), (.081, .79), (0, .65)]
        torn = mesh_obj("short_corner", [V((x-.5)*.146, (y-.5)*.09) for x, y in outline],
                        [tuple(range(len(outline)))], self.M["paper"], outline)
        self.papers[torn.name] = {"print":"receipt", "number":1}
        self.add(torn, lambda t: pose_m(self.last(t), rot(UP, 8*(1-ease(t, 1.75, 2.82)))))

    def hand(self, s, t):
        if s=="l":
            p = self.bundle(t) + V(-.055, -.011, .018)
            p = arc(p, L(-.111, -.112, .042), ease(t, 1.50, 1.95), .035)
        else:
            p = arc(L(.061, -.009, .019), self.last(t)+V(.057, -.019, .006), ease(t, 1.13, 1.69), .046)
            p = arc(p, L(.167, -.088, .038), ease(t, 2.83, 3.2), .026)
        sign = 1 if s=="r" else -1
        # 松开纸以后让手指展开，手背落下来，不能一直捏到切镜。
        grab = self.at(s, p, V(-sign*.38, 1), V(.19*sign, -.37, -1), "pinch@pinch")
        rest = self.at(s, L(sign*.151, -.102, .034), V(-sign*.29, 1), V(0, -.05, -1))
        u = self.release(s, t)
        return (grab[0].lerp(rest[0], u), grab[1].slerp(rest[1], u)), 1

    def release(self, s, t):
        return ease(t, 1.58, 2.19) if s=="l" else ease(t, 2.87, 3.2)

    def grips(self, t):
        return [(s, grip, weight) for s in ("l", "r")
                for grip, weight in (("pinch", 1-self.release(s, t)), ("flat", self.release(s, t)))]


SHOTS.update(carbonStack=Carbon, empty=Empty, clock=Clock, fold=Fold, holdPaper=Hold, sort=Sort)


# 茶具。壶嘴、杯沿、握把的坐标同时用来造型和驱动接触点。
def tube(name, centers, radii, mat, sides=12):
    """壶嘴与把手都在局部 XZ 面上，以曲线切向为圆截面法线。"""
    verts, faces = [], []
    for i, c in enumerate(centers):
        axis = (centers[min(i+1, len(centers)-1)] - centers[max(0, i-1)]).normalized()
        cross = axis.cross(FWD)
        for j in range(sides):
            a = math.tau*j/sides
            verts.append(c + (math.cos(a)*FWD + math.sin(a)*cross)*radii[i])
            if i:
                k, l = i*sides+j, i*sides+(j+1)%sides
                faces.append((k-sides, l-sides, l, k))
    return mesh_obj(name, verts, faces, mat)


def handle(p, w, h, r, mat):
    points = [p + V(w*math.cos(i*math.pi/20), 0, h*math.sin(i*math.pi/20)) for i in range(-10, 11)]
    return tube("handle", points, [r]*len(points), mat)


class Service(Desk):
    porcelain = None
    tea = False

    def build(self):
        self.porcelain = material("Bone china", (.94, .845, .666, 1), .2)
        self.liquid = material("Tea" if self.tea else "Hot water",
                               (.36, .116, .029, 1) if self.tea else (.54, .69, .69, 1), .13, .2)
        gold = self.M["brass"]
        cup = solid([
            lathe("bowl", [(.028, 0), (.031, .005), (.029, .008), (.043, .033), (.048, .058),
                           (.05, .076), (.046, .076), (.044, .058), (.04, .033), (.026, .009)], 48, self.porcelain),
            lathe("gold_edge", [(.0502, .073), (.0506, .076), (.046, .0765)], 48, gold, False),
            lathe("line", [(.0487, .061), (.049, .063)], 48, gold, False),
            handle(V(.042, 0, .044), .035, .023, .005, self.porcelain)], "teacup")
        self.add(cup, lambda t: pose_m(*self.cup(t)))
        saucer = solid([
            lathe("saucer", [(.045, 0), (.083, .009), (.085, .014), (.078, .014), (.044, .007)], 48, self.porcelain),
            lathe("ring", [(.083, .0142), (.081, .0142)], 48, gold, False)], "saucer")
        self.add(saucer, lambda t: pose_m(self.plate(t), I))
        self.add(disc("liquid", 1, .001, self.liquid, 48), self.surface)

    def surface(self, t):
        p, q = self.cup(t)
        level = self.level(t)
        radius = min(.046, .026 + level*.36)
        return pose_m(p + q @ UP*level, I, (radius, radius, 1))

    def level(self, t):
        return .056

    def cup(self, t):
        return self.plate(t) + UP*.007, I


class Pour(Service):
    """夜里用左手把杯碟推到对方手边。右手握壶，水线始于壶嘴，止于杯内的液面。"""
    seconds = 2.67
    variants = [{"node":"n1", "kind":"firstPour"}]
    eye, look = L(.139, .653, .412), L(.051, -.036, .177)
    eye_portrait = L(.096, .955, 1.098)
    side = (L(-.56, .081, .209), look)
    spout = V(-.143, 0, .141)
    origin, rest = L(-.067, -.073), L(.144, -.052)
    start, end = .55, 1.48

    def build(self):
        super().build()
        enamel = material("Teal glaze", (.057, .216, .211, 1), .22)
        gold = self.M["brass"]
        jug = solid([
            lathe("belly", [(.052, 0), (.054, .007), (.069, .026), (.077, .061), (.071, .095),
                            (.05, .122), (.043, .128)], 48, enamel),
            lathe("rim", [(.0435, .126), (.045, .131)], 48, gold),
            lathe("lid", [(.043, .131), (.037, .14), (.015, .147)], 40, enamel),
            lathe("finial", [(.006, .146), (.012, .156), (.009, .161)], 24, gold),
            handle(V(.058, 0, .068), .059, .046, .009, enamel),
            tube("spout", [V(-.048, 0, .046), V(-.091, 0, .061), V(-.112, 0, .101),
                           V(-.129, 0, .132), self.spout], [.026, .021, .016, .012, .011], enamel, 20)], "pot")
        self.add(jug, lambda t: pose_m(*self.pot(t)))
        self.add(disc("pour", 1, 1, self.liquid, 12), self.stream)

    def plate(self, t):
        return self.origin + V(-.037, .129)*ease(t, self.end+.18, self.seconds-.09)

    def level(self, t):
        return .011 + .046*ease(t, self.start+.09, self.end+.08)

    def pot(self, t):
        up = bump(t, 0, self.start, self.end+.04, self.end+.58)
        q = rot(FWD, -51*up - 5*bump(t, self.start, .99, 1.16, self.end))
        pour = self.origin + V(.01, 0, .171) - q @ self.spout
        return arc(self.rest, pour, up, .073), q

    def stream(self, t):
        p, q = self.pot(t)
        lip = p + q @ self.spout
        k = bump(t, self.start, self.start+.087, self.end, self.end+.065)
        h = max(.0001, (lip.z - self.plate(t).z - self.level(t) - .007) * k)
        radius = .00001 + k*(.0038+.00048*math.sin(33*t))
        return pose_m(lip-UP*h, I, (radius, radius, h))

    def hand(self, s, t):
        if s=="l":
            p = self.plate(t) + V(-.046, -.058, .017)
            return self.at(s, p, V(.47, 1), V(-.23, -.45, -1), "tip@point"), 1
        p, q = self.pot(t)
        return self.at(s, p + q @ V(.118, -.002, .069), q @ FWD, q @ -RIGHT, "pinch@grip"), 1

    def grips(self, t):
        return [("r", "grip", 1), ("l", "point", 1)]


class FirstPour(Pour):
    actor, tea, seconds, nextTake = "hero", True, 2.33, "firstSip"
    start, end = .51, 1.32


class FirstSip(Service):
    """同一杯茶，反打。每帧量上下唇的位置，右嘴角作杯沿的旋转支点。"""
    seconds, tea = 3.9, True
    eye, look = V(.91, .896, 1.665), V(.041, .203, 1.433)
    eye_portrait = V(1.005, .862, 1.632)
    side = (V(.95, .144, 1.56), V(.012, .174, 1.55))

    def build(self):
        lips = ["Bip01 MUpperLip", "Bip01 MBottomLip"]
        self.mouth = []
        for f, _ in self.stage.times():
            row = self.a.evaluate(f, lips)
            self.mouth.append((row[lips[0]].translation+row[lips[1]].translation)/2 + V(.018, .005, -.002))
        super().build()

    def lean(self, t):
        return {}

    def plate(self, t):
        return L(.076, -.119)

    def sip(self, t):
        return sum(bump(t, a, a+.21, a+.32, a+.57) for a in (1.01, 1.72, 2.41))

    def cup(self, t):
        k = bump(t, .14, .98, 3.04, 3.81)
        mouth = self.mouth[round(t*self.stage.fps)]
        q = rot(RIGHT, k*(15 + 17*self.sip(t)))
        at = mouth - q @ V(0, -.048, .076)
        p = self.plate(t) + UP*.007
        return p.lerp(at, k) + V(.026, .047, .012)*math.sin(math.pi*k), q

    def level(self, t):
        return .055 - .004*sum(ease(t, a, a+.29) for a in (1.01, 1.72, 2.41)) - .008*self.sip(t)

    def hand(self, s, t):
        if s=="l":
            return self.at(s, self.plate(t)+V(-.117, -.056, .031), V(.19, 1), V(0, -.048, -1)), 1
        p, q = self.cup(t)
        return self.at(s, p+q@V(.076, 0, .044), q@FWD, -RIGHT, "pinch@grip"), 1

    def grips(self, t):
        return [("l", "flat", 1), ("r", "grip", 1)]


class HoldCup(Service):
    actor, seconds = "hero", 2.4
    eye, look = L(-.094, .312, .244), L(0, -.091, .061)
    eye_portrait = L(-.135, .539, .471)
    side = (L(.532, .042, .16), look)
    variants = [{"node":"night_hand", "kind":"splintCup"}]
    injured = False

    def plate(self, t):
        return L(0, -.09)

    def cup(self, t):
        return self.plate(t)+UP*.007, rot(UP, 90)

    def build(self):
        super().build()
        if self.injured:
            bandage(self, L(.085, -.162, .031))

    def hand(self, s, t):
        sign = 1 if s=="r" else -1
        if self.injured and s=="r":
            return self.at(s, L(.085, -.163, .032), FWD, V(0, -.08, -1)), 1
        close = ease(t, .04, .71 if s=="r" else 1.02)
        p = self.plate(t)+V(sign*(.064+.047*(1-close)), -.025, .049)
        return self.at(s, p + tremor(t, .0007), V(-.21*sign, 1), V(-sign, -.21, 0)), 1

    def grips(self, t):
        return [("r", "flat" if self.injured else "cup", 1), ("l", "cup", 1)]


class SplintCup(HoldCup):
    injured = True


SHOTS.update(tea=Pour, firstPour=FirstPour, firstSip=FirstSip, cup=HoldCup, splintCup=SplintCup)

