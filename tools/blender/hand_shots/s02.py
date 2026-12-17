"""第 2 章 · 旧街。场景局部距离用米，动作以秒计，+Y 为演员正前方。"""
import math

import bpy
from mathutils import Matrix, Quaternion

from hands_lib import UP, arc, bump, ease, join, material, mesh_obj, pose_m, rot
from hand_shots.common import FWD, RIGHT, L, Shot, V, box, lathe, parent, sheet, tremor
from hand_shots.s09 import pen_mesh, place, weight_mesh

SCENE = "s02_town"
# 和第 9 章同名的 tally 是另一段表演。人物的动作缓存按片名索引。
CLIP_PREFIX = "hands_town_"
SHOTS = {}
I = Quaternion()
BARE = dict(keepPose=True, customSet=True, clearRadius=1.75)
DESK = dict(keepPose=True, tableDepth=.98, tableZ=-.22, clearRadius=1.75)
STILL = dict(BARE, hideActor=True)


def put(o, p, q=I):
    place(o, p, q)
    return o


def combine(bits, name):
    bpy.context.view_layer.update()
    return join(bits, name)


def disk(r, h, m, n=20):
    return lathe("disk", [(r, 0), (r, h)], n, m)


def stick(a, b, r, m, n=7):
    return put(disk(r, (b-a).length, m, n), a, UP.rotation_difference((b-a).normalized()))


def anchor(p, q=I):
    return pose_m(p, q)


def lettering(text, fg="#33251a", bg="#e4cc97", font="bold 94px Georgia"):
    return dict(label=text, fg=fg, bg=bg, font=font)


class Town(Shot):
    seconds = 2.4
    options = DESK
    side = (L(.64, -.018, .162), L(0, -.02, .06))

    @property
    def eye_portrait(self):
        ray = self.eye-self.look
        return self.look+V(ray.x*1.52, ray.y*1.27, ray.z*2.35)

    def lean(self, t):
        return self.look_down(11+.7*math.sin(3*t), 16)

    def point(self, s, p, depth=.005):
        sign = 1 if s=="r" else -1
        return self.at(s, p + UP*depth, V(-.54*sign, 1), V(.27*sign, -.51, -1), "tip@point"), 1

    def press(self, s, p):
        return self.at(s, p + UP*.031, V(-.21 if s=="r" else .21, 1), V(0, -.065, -1)), 1

    def pinch(self, s, p, n=None):
        sign = 1 if s=="r" else -1
        return self.at(s, p, V(-sign*.46, 1), n if n is not None else V(sign*.22, -.44, -1),
                       "pinch@pinch"), 1

    def group(self, name, fn):
        obj = bpy.data.objects.new(name, None)
        self.stage.scene.collection.objects.link(obj)
        return self.add(obj, fn)

    def part(self, obj, p, q=I, root=None):
        if root is not None:
            parent(obj, root)
        return put(self.add(obj), p, q)

    def page(self, name, spec, w, d, p, q=I, root=None, flip=False):
        self.papers[name] = dict(print=spec) if isinstance(spec, str) else spec
        return self.part(sheet(name, w, d, self.M["paper"], flip=flip), p, q, root)

    def string(self, name, a, b, r=.002, mat=None):
        def pose(t):
            p, v = a(t), b(t)-a(t)
            q = UP.rotation_difference(v.normalized()) if v.length>.00001 else I
            return pose_m(p, q, (1, 1, max(.00001, v.length)))
        strand = disk(r, 1, mat or self.M["cord"], 6)
        strand.name = name
        self.add(strand, pose)


def masonry(sh, at, wall=-.24):
    """横错缝砖墙和石板。场地随镜头走，猫脚和水碗共用地面。"""
    mortar = material("Mortar", (.21, .171, .132, 1), .97)
    brick = [material("Brick%d"%i, (.31+i*.041, .125+i*.012, .073+i*.01, 1), .96) for i in range(3)]
    flag = [material("Stone%d"%i, (.28+i*.025, .25+i*.024, .20+i*.018, 1), .96) for i in range(3)]
    bits = [put(box("floor", 2.4, 2.4, .024, mortar), at-UP*.031),
            put(box("grout", 2.4, .054, .82, mortar), at+V(0, wall-.029))]
    for j in range(6):
        for i in range(-2, 3):
            bits.append(put(box("flag", .422, .294, .011, flag[(i+j*j)%3]),
                            at+V(.425*i+.13*(j%2), wall+.15+.297*j, -.011)))
    for j in range(8):
        for i in range(-4, 5):
            bits.append(put(box("brick", .236, .046, .078, brick[(2*i+j*j)%3]),
                            at+V(.241*i+.12*(j%2), wall-.014, .084*j)))
    sh.add(combine(bits, "street_corner"))


def bowl(sh, p, water=False, motion=None, name=False):
    china = material("Speckled glaze", (.79, .697, .477, 1), .27)
    blue = material("Cobalt rim", (.037, .103, .203, 1), .24)
    g = sh.group("bowl", motion or (lambda t: anchor(p)))
    pieces = [lathe("clay", [(.055, 0), (.059, .005), (.079, .032), (.085, .053),
                            (.08, .054), (.074, .034), (.055, .011)], 36, china),
              lathe("rim", [(.084, .048), (.086, .054), (.079, .055), (.078, .049)], 36, blue, False),
              lathe("stripe", [(.073, .021), (.076, .025)], 36, blue, False)]
    sh.part(combine(pieces, "earthenware"), V(0, 0), root=g)
    if water:
        sh.part(disk(.073, .001, material("Water", (.22, .477, .52, 1), .11, .38), 36), UP*.031, root=g)
    if name:
        mark = lettering("", "#643923", "#dfc490", "italic bold 132px Georgia")
        mark["nameKey"] = "catName"
        sh.page("engraving", mark, .087, .044, -UP*.0006, rot(RIGHT, 180)@rot(UP, -8), g)


class Cat(Town):
    """灰猫沿用原模型的趴姿和站姿，在 Blender 中逐骨混合，另做眼睑、尾尖和低头舔水。"""
    actor, body, base = "cat", True, "sleep"
    options = dict(BARE, morphs={"Grey_tabby": [[0, .38], [.56, .92], [1.32, .17], [2.4, .58]]})
    eye, look = V(.25, .389, .152), V(0, .085, .071)
    eye_portrait = V(.429, .683, .275)
    side = (V(.67, .115, .146), V(0, .084, .105))
    drinking = flick = empty = False

    def build(self):
        masonry(self, V(0, 0), -.335)
        if self.empty or self.drinking:
            bowl(self, V(0, .258), self.drinking)
        if self.drinking:
            ripples = material("Sky reflection", (.61, .758, .756, 1), .19)
            for i in range(2):
                def ring(t, i=i):
                    u = ((t-1.42)*2.5+.5*i)%1
                    size = .00001 + .046*u*bump(t, 1.41, 1.53, 2.89, 3.08)
                    return pose_m(V(0, .243, .0326), I, (size, size, 1))
                self.add(lathe("ripple", [(.97, 0), (1, 0)], 24, ripples, False), ring)

    def bake_pose(self, clip):
        a = self.a
        arm = a.arm
        arm.animation_data.nla_tracks.remove(a.base_track)
        bones = arm.pose.bones
        def pose(action):
            arm.animation_data.action = a.acts[action]
            self.stage.scene.frame_set(9)
            return {b.name:b.matrix_basis.decompose() for b in bones}
        lying, upright = pose("sleep"), pose("idle")
        arm.animation_data.action = bpy.data.actions.new(clip)
        for f, t in self.stage.times():
            rise = .56*ease(t, .44, 1.16) if self.drinking else 0
            drink = ease(t, 1.08, 1.53) if self.drinking else 0
            pulse = .5+.5*math.sin((t-1.52)*15.71)
            for b in bones:
                loc, q, scale = lying[b.name]
                dest, end, size = upright[b.name]
                b.rotation_mode = "QUATERNION"
                b.location = loc.lerp(dest, rise)
                b.rotation_quaternion = q.slerp(end, rise)
                b.scale = scale.lerp(size, rise)
            bpy.context.view_layer.update()
            hips = bones["pelvis"]
            world_hips = arm.matrix_world @ hips.matrix
            world_hips.translation += V(0, .077*drink, .0013*math.sin(t*4))
            hips.matrix = arm.matrix_world.inverted() @ world_hips
            lid = .075 + .35*bump(t, .12, .55, 1.05, 1.53)
            if self.drinking:
                lid = .075 + .89*ease(t, .05, .34) - .56*drink
            bones["blink"].scale.y = lid
            flick = math.sin(5.65*t)*bump(t, 0, .46, 1.55, 2.4) if self.flick else .03*math.sin(t*2.5)
            for j in range(5):
                bones["tail%d"%j].rotation_quaternion @= rot(UP, (6+j*4)*flick)
            bpy.context.view_layer.update()
            head = bones["head"]
            world = arm.matrix_world @ head.matrix
            look = rot(UP, 10*bump(t, .05, .35, .63, .99)) @ rot(RIGHT, 5*math.sin(3*t))
            world = pose_m(world.translation, look @ world.to_quaternion())
            if drink:
                neck = bones["neck"]
                neck_world = arm.matrix_world @ neck.matrix
                turn = rot(RIGHT, (-42-5*pulse)*drink)
                neck_world = pose_m(neck_world.translation, turn @ neck_world.to_quaternion())
                neck.matrix = arm.matrix_world.inverted() @ neck_world
                bpy.context.view_layer.update()
                world = pose_m((arm.matrix_world@head.matrix).translation,
                               rot(RIGHT, (-34-4*pulse)*drink) @ world.to_quaternion())
            head.matrix = arm.matrix_world.inverted() @ world
            for b in bones:
                for key in ("location", "rotation_quaternion", "scale"):
                    b.keyframe_insert(key, frame=f, group=b.name)
        self.stage.scene.frame_set(0)


class Blink(Cat):
    pass


class EmptyBowl(Cat):
    empty = True
    eye, look = V(.17, .409, .256), V(0, .243, .028)
    eye_portrait = V(.293, .55, .441)


class Lap(Cat):
    seconds, drinking = 3.16, True
    eye, look = V(.376, .444, .192), V(.003, .13, .093)
    eye_portrait = V(.36, .855, .318)


class Tail(Cat):
    flick = True
    eye, look = V(.445, .224, .279), V(.027, -.015, .062)
    eye_portrait = V(.465, .754, .488)


class Water(Town):
    options = BARE
    eye, look = L(.33, -.291, .437), L(.005, -.082, .123)
    side = (L(.551, .038, .146), look)

    def pos(self, t):
        return arc(L(.049, -.14, .083), L(0, -.05, .001), ease(t, .73, 1.49), .012)

    def build(self):
        masonry(self, L(0, 0), -.842)
        bowl(self, self.pos(0), motion=lambda t: anchor(self.pos(t)))
        # 碗移开之前水已收住，最后一小截水柱落进碗里。碗口内径随水位变化。
        p = self.pos(0)-RIGHT*.023
        base = L(-.154, .021)
        elbow = base+UP*.218
        spout = V(p.x, p.y, elbow.z)
        brass, iron = self.M["brass"], self.M["iron"]
        self.add(combine([
            put(disk(.042, .022, iron), base),
            put(disk(.028, .031, brass), base),
            stick(base, elbow, .017, iron, 14),
            stick(elbow, spout, .012, brass, 14),
            put(disk(.022, .057, brass), elbow-UP*.036),
            put(disk(.015, .048, brass), spout-UP*.035),
            put(disk(.018, .009, iron), spout-UP*.038),
        ], "standpipe"))
        water = material("Water", (.22, .477, .52, 1), .11, .38)
        sky = material("Stream", (.54, .797, .819, 1), .14, .12)
        def surface(t):
            return self.pos(t)+UP*(.012+.019*ease(t, 0, .74))
        def level(t):
            r = .055+.017*ease(t, 0, .74)
            return pose_m(surface(t), I, (r, r, 1))
        self.add(disk(1, .001, water, 36), level)
        def flow(t):
            u = ease(t, .53, .74)
            z = surface(t).z
            return pose_m(V(p.x, p.y, z), I, (1-.999*u, 1-.999*u, max(.00001, (spout.z-.038-z)*(1-u))))
        self.add(lathe("flow", [(.004, 0), (.003, .13), (.006, 1)], 12, sky), flow)
        for i in range(2):
            def ring(t, i=i):
                u = (3.25*t+.5*i)%1
                r = max(.00001, (.006+.025*u)*(1-ease(t, .65, .86)))
                return pose_m(surface(t)-RIGHT*.023+UP*.0014, I, (r, r, 1))
            self.add(lathe("splash", [(.91, 0), (1, 0)], 24, sky, False), ring)

    def hand(self, s, t):
        sign = 1 if s=="r" else -1
        p = self.pos(t)+V(.078*sign, -.009, .049)
        p = arc(p, L(.186*sign, -.169, .095), ease(t, 1.53, 2.38), .032)
        return self.pinch(s, p, V(-.66*sign, -.3, -1))

    def grips(self, t):
        return [(s, "pinch", 1-.7*ease(t, 1.54, 2.4)) for s in ("l", "r")]


class BowlName(Water):
    eye, look = L(-.125, -.234, .383), L(0, -.046, .129)
    eye_portrait = L(-.216, -.365, .61)

    def pose(self, t):
        lift = ease(t, .09, .88)
        return L(0, -.053, .001+.151*lift), rot(RIGHT, 165*ease(t, .45, 1.69))

    def build(self):
        masonry(self, L(0, 0), -.842)
        bowl(self, L(0, 0), False, lambda t: pose_m(*self.pose(t)), True)

    def hand(self, s, t):
        sign = 1 if s=="r" else -1
        p, q = self.pose(t)
        return self.pinch(s, p+q@V(.079*sign, 0, .044), V(-sign, -.13, -.48))


SHOTS.update(blink=Blink, bowl=EmptyBowl, lap=Lap, tail=Tail, water=Water, bowlName=BowlName)


# 告示与缺勤条。钉在木板上的告示从改印的标题读到最后一行添字。
class Reading(Town):
    eye, look = L(-.061, -.228, .364), L(0, .003, .026)
    eye_portrait=L(-.026,-.163,.973)
    seconds, text = 4.23, "notice"
    lines = [(.43, 1.48, -.091, -.045, .069), (1.94, 3.78, -.095, -.065, .077)]

    def build(self):
        M = self.M
        for i in (-1, 0, 1):
            self.part(box("oak", .17, .322, .014, M["wood"]), L(.172*i, .002))
        self.page("paper", self.text, .337, .21, L(0, .003, .016), rot(UP, 2))
        if self.text=="notice":
            for i in (-1, 1):
                self.part(disk(.004, .002, M["iron"], 12), L(i*.152, .091+.005*i, .0165))

    def hand(self, s, t):
        if s=="l":
            return self.press(s, L(-.192, -.084, .016))
        p, end = L(.184, -.105, .078), 0
        for a, b, x, y, x1 in self.lines:
            start = L(x, y, .016)
            if t<a:
                return self.point(s, arc(p, start, ease(t, end, a), .024))
            p = start.lerp(L(x1, y+.005, .016), ease(t, a, b))
            if t<=b:
                break
            end = b
        return self.point(s, p+UP*.025*ease(t, end+.05, self.seconds))

    def grips(self, t):
        return [("r", "point", 1), ("l", "flat", 1)]


class Absence(Reading):
    text = "absence"
    lines = [(.35, .91, -.065, .019, .042), (1.36, 2.45, -.110, -.013, .108),
             (2.96, 3.62, -.034, -.048, .038)]


# 笔尖跟着墨迹走。末行在笔尖后分笔显出，纸面其余内容沿用印刷贴图。
class Write(Town):
    seconds = 3.64
    variants = [dict(node="buy3", kind="deduction")]
    eye, look = L(-.075, -.28, .422), L(0, -.002, .025)
    question = "workers"
    y = -.064

    def build(self):
        M = self.M
        self.part(box("ledger", .364, .252, .019, M["cord"]), L(-.045, .007))
        self.part(box("pages", .354, .246, .013, M["news"]), L(-.042, .006, .018))
        self.page("carbon_under", "workers", .301, .199, L(-.053, .012, .032), rot(UP, 4))
        self.page("slip", self.question, .296, .185, L(.006, -.004, .033))
        self.ink = material("Ink", (.046, .074, .092, 1), .5)
        self.add(pen_mesh(M), self.pen)
        self.strokes()

    def strokes(self):
        # 末行最后两个工号 26、27，各折笔一条线。
        points = [(-.039, .01), (-.032, .014), (-.025, .009), (-.039, -.009),
                  (-.024, -.009), (0, .014), (-.012, .004), (-.012, -.008), (-.001, -.009),
                  (.001, .002), (-.011, .003), (.026, .011), (.035, .014), (.04, .009),
                  (.026, -.009), (.041, -.009), (.049, .014), (.064, .014), (.053, -.01)]
        self.draw([L(x+.027, self.y+y, .0334) for x,y in points], (4,10,15), .58, self.seconds-.4)

    def draw(self, points, jumps, a, b):
        self.plan = points, jumps, a, b
        for i,(p,end) in enumerate(zip(points, points[1:])):
            if i in jumps:
                continue
            def line(t, i=i, p=p, end=end):
                u = max(.0001, min(1, (t-a)/(b-a)*(len(points)-1)-i))
                return pose_m(p, UP.rotation_difference((end-p).normalized()), (1, 1, (end-p).length*u))
            self.add(disk(.0008, 1, self.ink, 5), line)

    def pen(self, t):
        pts, jumps, a, b = self.plan
        k = min(len(pts)-1, max(0, (t-a)/(b-a)*(len(pts)-1)))
        i = min(len(pts)-2, int(k))
        p = arc(pts[i], pts[i+1], k-i, .006 if i in jumps else 0)
        up = 1-ease(t, 0, a) + ease(t, b, self.seconds)
        p += V(.018, -.019, .046)*up
        p += RIGHT*.125*ease(t, b, self.seconds)
        return pose_m(p, rot(UP, 116+4*math.sin(5*t)) @ rot(FWD, 48))

    def hand(self, s, t):
        if s=="l":
            return self.press(s, L(-.134, -.065, .033))
        pen = self.pen(t)
        return self.pinch(s, pen@V(-.036, 0, .003))

    def grips(self, t):
        return [("r", "pinch", 1), ("l", "flat", 1)]


class Deduction(Write):
    seconds, question = 3.25, "deduction"
    y = -.056
    eye, look = L(.03, -.218, .368), L(.021, -.02, .036)


class Joe(Write):
    seconds, actor, nextTake = 1.95, "fisherman", "storeTag"
    eye, look = L(-.065, -.206, .352), L(.003, -.036, .01)
    options = BARE

    def build(self):
        M = self.M
        self.part(box("bench", 1.08, .763, .041, M["wood"]), L(0, .11, -.042))
        self.page("tag", "cargoTag", .235, .145, L(.002, -.036, .002))
        self.part(disk(.006, .002, M["brass"]), L(-.1, -.036, .002))
        self.add(pen_mesh(M), self.pen)
        self.ink = M["dark"]
        # J 的长竖和向左弯的钩。
        self.draw([L(x, y, .0025) for x,y in [(-.051,-.01),(-.031,-.01),(-.038,-.01),
                   (-.044,-.039),(-.046,-.044),(-.05,-.047),(-.055,-.047),(-.059,-.044),
                   (-.06,-.039),(-.058,-.037)]], (), .12, 1.04)

    def hand(self, s, t):
        if s=="l":
            return self.press(s, L(-.149, -.105, .002))
        return super().hand(s, t)


class StoreTag(Town):
    seconds, body = 1.34, True
    eye, look = V(.535, .583, 1.23), V(.118, .13, 1.075)
    eye_portrait = V(.70, .815, 1.263)
    side = (V(.84, .172, 1.21), look)
    options = BARE

    def build(self):
        self.seam = self.a.bone_world(0, "thigh_r")+V(.067, .075, .125)
        card = self.group("card", self.paper)
        self.page("cargo", "cargoTag", .111, .078, V(0, 0), root=card)
        self.part(sheet("back", .111, .078, self.M["paper"], z=-.0002, flip=True), V(0, 0), root=card)

    def paper(self, t):
        u = ease(t, 0, .97)
        # 折起的货签斜着送到袋盖下，由大衣本身遮住。手指在袋口松开。
        p = self.seam+V(.058, .139, .173).lerp(V(.015, .016, .038), ease(t, 0, .54))
        p = p.lerp(self.seam+V(-.043, -.041, -.055), ease(t, .52, .97))
        q = rot(UP, -30-22*u) @ rot(RIGHT, 96-26*u) @ rot(UP, -14*(1-u))
        return pose_m(p, q)

    def hand(self, s, t):
        if s=="l":
            return None, 0
        p = self.paper(min(.77,t))@V(.039, .035)
        p = arc(p, self.seam+V(.122, .06, -.086), ease(t, .79, 1.34), .048)
        return self.pinch(s, p, V(-1, -.35, -.34))

    def grips(self, t):
        return [("r", "pinch", 1-ease(t, .87, 1.3))]


SHOTS.update(notice=Reading, absence=Absence, carbon=Write, deduction=Deduction, joe=Joe, storeTag=StoreTag)


# 旧街和面包铺。三个 chalk 共用同一根门柱，门、记号、人物各自有不同的动作。
def post(sh, p, erased=False):
    m = sh.M
    white = material("Dust", (.91, .871, .713, 1), .92)
    bits = [box("jamb", .137, .065, .74, m["wood"]),
            put(box("mould", .013, .013, .738, m["cord"]), V(.061, -.036)),
            put(box("bead", .01, .012, .74, m["brass"]), V(-.058, -.033))]
    for n in range(2):
        pts = []
        for i in range(35):
            a = math.tau*i/34 + n*.21
            r = .044+.0016*math.sin(5*a)+.001*n
            pts.append(V(r*math.sin(a)+n*.003, -.0331-n*.0001, .283+r*math.cos(a)*1.13))
        for i, (a,b) in enumerate(zip(pts, pts[1:])):
            if erased and i not in (7, 9, 22, 23, 24, 28):
                continue
            bits.append(stick(a, b, .00065 if erased else .0016+.0004*math.cos(i), white, 5))
    if erased:
        dust = material("Smear", (.52, .351, .222, 1), 1)
        for i in range(16):
            p0 = V(-.039+.014*math.sin(i*7), -.033, .235+i*.0057)
            bits.append(stick(p0, p0+V(.049+.03*math.sin(2*i), 0, .016), .00093, dust, 4))
    sh.part(combine(bits, "lintel"), p)


class Street(Town):
    options = STILL
    seconds = 4.24
    variants = [dict(node="bakery", kind="rollingPin"), dict(node="bakery_leave", kind="shutDoor")]
    eye, look = L(-.496, -.66, .331), L(.043, .014, .226)
    eye_portrait = L(-.887, -.443, .422)
    side = (L(.371, -.572, .397), look)
    fronts = 3
    erased = False

    def build(self):
        M = self.M
        masonry(self, L(0, .361, -.06), -.105)
        self.part(box("facade", 3.2, .07, 1.55, M["wood"]), L(.08, .33, -.073))
        self.part(box("fascia", 2.92, .17, .245, M["cord"]), L(.06, .13, .664))
        paint = material("Bottle green", (.067, .163, .139, 1), .56)
        for i in range(self.fronts):
            p = L(-.204+.443*i, .074, -.07)
            post(self, p, self.erased)
            def swing(t, p=p, i=i):
                shut = 1-ease(t, .11, self.seconds*.77)
                a = -54*shut if self.fronts==1 else -6-5*math.sin(t*2.7+i)
                return pose_m(p+V(.38, -.004), rot(UP, -a))
            g = self.group("door%d"%i, swing)
            bits = [box("panel", .306, .034, .773, paint if i!=1 else M["cord"])]
            for z in (.081, .286, .496):
                bits.append(put(box("trim", .255, .011, .186, M["wood"]), V(0, -.021, z)))
                bits.append(put(box("inset", .232, .013, .164, paint), V(0, -.022, z+.01)))
            bits.append(put(disk(.014, .03, M["brass"]), V(-.11, -.02, .285), rot(RIGHT, 90)))
            self.part(combine(bits, "door_panel"), V(-.154, 0), root=g)


class Shut(Street):
    fronts, seconds = 1, 1.64
    eye, look = L(-.066, -.319, .269), L(-.143, .031, .217)
    eye_portrait = L(-.112, -.532, .293)


class Cleared(Shut):
    erased, seconds = True, 1.38


class Rolling(Town):
    actor, seconds = "brown", 3.64
    eye, look = L(.02, .524, .272), L(.009, -.042, .099)
    eye_portrait = L(-.07, 1.078, .701)
    side = (L(.57, .33, .157), L(0, -.056, .07))

    def build(self):
        post(self, L(.233, -.079, -.102))
        # 转向顾客，粉笔圈在门柱外侧。
        self.props[-1].rotation_quaternion = rot(UP, 180)
        oak = material("Floured beech", (.673, .407, .193, 1), .72)
        loaf = material("Loaf", (.54, .214, .059, 1), .86)
        bread = lathe("loaf", [(.061, 0), (.073, .021), (.069, .058), (.053, .075), (.014, .085)], 20, loaf)
        bread.scale.x = 1.54
        self.part(bread, L(-.245, .117))
        roller = lathe("roller", [(.013,-.198),(.018,-.192),(.013,-.171),(.014,-.122),
                      (.035,-.114),(.039,-.106),(.039,.106),(.035,.114),(.014,.122),
                      (.013,.171),(.018,.192),(.013,.198)], 22, oak)
        self.add(roller, lambda t: pose_m(self.center(t), rot(FWD, 90)))

    def center(self, t):
        k = ease(t, .49, 1.7)
        return L(0, -.032-.047*k, .04+.026*k)

    def hand(self, s, t):
        sign = 1 if s=="r" else -1
        p = self.center(t) + V(sign*.152, .002, .003)
        return self.at(s, p, FWD, -UP, "pinch@grip"), 1

    def grips(self, t):
        return [(s, "grip", .41+.59*ease(t, .86, 2.32)) for s in ("l", "r")]


def tally(sh, fn, turn=True):
    g = sh.group("tally", fn)
    sh.part(box("rim", .124, .071, .005, sh.M["brass"]), V(0, 0), root=g)
    sh.page("HALL", lettering("HALL", "#3b2411", "#d9a74f", "bold 150px Georgia"),
            .117, .065, UP*.0054, rot(UP, 180 if turn else 0), g)
    sh.part(disk(.004, .006, sh.M["iron"], 12), V(-.054, .009), root=g)


class Tally(Town):
    eye, look = L(-.028, .338, .334), L(.022, -.021, .055)
    eye_portrait = L(-.16, .533, .522)

    def pos(self, t):
        return arc(L(.185, -.148, .096), L(0, .003, .001), ease(t, .12, 1.39), .037)

    def tilt(self, t):
        return rot(UP, -56*(1-ease(t, .14, 1.21)))

    def build(self):
        tally(self, lambda t: pose_m(self.pos(t), self.tilt(t)))

    def hand(self, s, t):
        if s=="l":
            return self.press(s, L(-.243, -.111))
        p = self.pos(t)+self.tilt(t)@V(.052, -.012, .009)
        p = arc(p, L(.167, -.189, .058), ease(t, 1.47, 2.26), .044)
        return self.pinch(s, p)

    def grips(self, t):
        return [("r", "pinch", 1-.64*ease(t, 1.48, 2.3)), ("l", "flat", 1)]


class Wipe(Town):
    actor, seconds, nextTake = "brown", 2.53, "cleared"
    eye, look = L(.067, .361, .318), L(-.023, -.022, .078)
    eye_portrait = L(.486, .732, .661)

    def pos(self, t):
        return L(.061, -.024, .001).lerp(L(-.063, -.036, .001), ease(t, .04, .91))

    def cloth(self, t):
        p = self.pos(t)+V(.023+.04*math.sin((t-1.11)*6), 0, .012)
        p = arc(L(.174, -.183, .091), p, ease(t, .67, 1.13), .044)
        return arc(p, L(.146, -.169, .099), ease(t, 1.96, 2.46), .023)

    def build(self):
        M = self.M
        tally(self, lambda t: anchor(self.pos(t)))
        base = L(-.201, .007)
        scale = [disk(.071, .014, M["iron"]), put(disk(.037, .024, M["brass"]), UP*.013),
                 put(disk(.01, .115, M["iron"]), UP*.022),
                 put(lathe("pan", [(.025, 0), (.066, .017), (.088, .042), (.085, .044), (.026, .004)],
                           28, M["brass"]), UP*.123)]
        self.part(combine(scale, "bread_scale"), base)
        self.part(weight_mesh(M), L(-.166, .13))
        # 折起的围裙下摆在掌下随手擦过铜牌。
        verts, faces = [], []
        for i in range(13):
            for j in range(8):
                verts.append(V(.008*(i-6), .012*(j-4), .0025*math.sin(i*1.52+j*.31)+.002*abs(j-3)))
                if i*j:
                    n = i*8+j
                    faces.append((n-9,n-1,n,n-8))
        cloth = mesh_obj("apron", verts, faces, M["news"])
        self.add(cloth, lambda t: anchor(self.cloth(t), rot(UP, -13)))

    def hand(self, s, t):
        if s=="l":
            p = self.pos(t)+V(-.046, -.018, .013)
            return self.pinch(s, arc(p, L(-.163, -.151, .048), ease(t, .87, 1.24), .025))
        return self.press(s, self.cloth(t)+V(0, -.018, .002))

    def grips(self, t):
        return [("l", "pinch", 1-.75*ease(t, 1, 1.54)), ("r", "flat", 1)]


class Sign(Town):
    options = STILL
    eye, look = L(.051, -.37, .393), L(0, .012, .076)
    eye_portrait = L(.092, -.248, 1.348)
    side = (L(.654, -.144, .125), look)
    lift = rock = False

    def board(self, t):
        if self.lift:
            u = ease(t, .11, 1.43)
        elif self.rock:
            u = 1
        else:
            u = (1-ease(t, 0, .62))*.79 + .15*bump(t, .62,.79,.79,1.0)+.052*bump(t,1,1.14,1.14,1.31)
        sway = 4.2*math.sin(10*t)*math.exp(-t) if self.rock else 0
        return pose_m(L(0, -.092+.144*u, .013), rot(RIGHT, 78*u+sway))

    def brick(self, t):
        return arc(L(.24, -.104, .002), L(.057, -.003, .001), 1 if self.rock else ease(t, 1.25, 2.23), .049)

    def build(self):
        M = self.M
        # 墙在招牌后面，砖缝和石板延伸到镜头外。
        g = self.group("street", lambda t: anchor(L(0, -.141), rot(UP, 180)))
        masonry(self, V(0, 0), -.244)
        parent(self.props[-1], g)
        board = self.group("swing", self.board)
        self.part(box("oak_sign", .415, .164, .024, M["wood"]), V(0, .082, -.012), root=board)
        self.page("trade", lettering("ROPE  •  POTS  •  NET REPAIRS", "#f7de99", "#20514d", "bold 63px Georgia"),
                  .397, .149, V(0, .082, .0127), root=board)
        for x in (-.185, .185):
            self.part(disk(.0045, .002, M["brass"]), V(x, .14, .013), root=board)
        if self.lift or self.rock:
            self.add(box("chock", .116, .072, .051, material("Red brick", (.361, .117, .061, 1), .98)),
                     lambda t: anchor(self.brick(t), rot(UP, 5)))

    def hand(self, s, t):
        if not self.lift:
            return None, 0
        if s=="l":
            p = self.board(t) @ V(-.137, .157, .015)
            p = arc(p, L(-.232, -.111, .071), ease(t, 2.21, 2.56), .04)
            return self.pinch(s, p, V(-.09, -.61, -1))
        return self.press(s, self.brick(t)+UP*.051)

    def grips(self, t):
        return [("l","pinch",1),("r","flat",1)] if self.lift else []


class PropSign(Sign):
    seconds, lift, options = 2.63, True, BARE


class RockSign(Sign):
    rock = True


SHOTS.update(sign=Sign, propSign=PropSign, rockSign=RockSign, chalk=Street, rollingPin=Rolling,
             shutDoor=Shut, tally=Tally, erase=Wipe, cleared=Cleared)


# 杂货店。两名演员面向相反方向，倒转桌面局部坐标即为对座的接触点。
def opposite(p):
    return L(-p.x, .51-p.y, p.z-1.086)


def crate_at(t):
    return L(.067, .055, .002).lerp(L(.328, -.014, .002), ease(t, .14, 1.48))


def palm_at(t):
    p = arc(L(-.163, .248, .057), L(-.055, .025, .113), ease(t, 1.08, 2.43), .034)
    return arc(p, L(-.095, .171, .078), ease(t, 3.92, 4.93), .02)


def sweet_at(t):
    return arc(L(.078, -.185, .19), palm_at(t)+UP*.018, ease(t, 1.43, 3.24), .062)


class Sweet(Town):
    actor, seconds, partnerTake = "granny", 5.01, "receive"
    eye, look = L(-.52, -.031, .366), L(-.01, .005, .103)
    eye_portrait = L(-.706, .095, .706)
    side = (L(.568, .074, .146), look)

    def build(self):
        M = self.M
        g = self.group("last_box", lambda t: anchor(crate_at(t)))
        boards = [box("crate", .218, .171, .121, M["cord"])]
        for i in range(4):
            boards.append(put(box("lid", .052, .17, .009, M["wood"]), V((i-1.5)*.054, 0, .122)))
        for x in (-.08,.08):
            boards.append(put(box("binding", .015, .175, .133, M["canvas"]), V(x, 0)))
        self.part(combine(boards, "box_boards"), V(0,0), root=g)
        self.page("stamp", lettering("TEA", "#443010", "#ccae76"), .102, .065, UP*.132, root=g)
        wrapper = material("Cherry wrapper", (.74, .042, .025, 1), .31)
        candy = lathe("sweet", [(.004,-.025),(.013,-.018),(.015,-.01),(.015,.01),(.013,.018),(.004,.025)], 16, wrapper)
        stripes = [candy]
        for s in (-1, 1):
            stripes.append(lathe("twist", [(.012, -.042),(.006, -.029),(.003,-.023)] if s<0
                                  else [(.003,.023),(.006,.029),(.012,.042)], 7, M["paper"]))
            stripes.append(lathe("stripe", [(.0153, s*.009-.002),(.0153, s*.009+.002)], 16, M["paper"], False))
        self.add(combine(stripes, "sweet"), lambda t: anchor(sweet_at(t), rot(FWD, 90)@rot(RIGHT, 9)))

    def hand(self, s, t):
        if s=="l":
            return self.press(s, L(-.201, -.136))
        p = sweet_at(t)+UP*.008
        p = arc(p, L(.127, -.156, .107), ease(t, 3.35, 4.34), .066)
        return self.pinch(s, p)

    def grips(self, t):
        return [("r", "pinch", 1-.75*ease(t, 3.23, 3.87)), ("l", "flat", 1)]


class Receive(Town):
    seconds = Sweet.seconds
    eye, look = L(.53, .006, .366), L(.01, 0, .088)
    def build(self):
        pass

    def hand(self, s, t):
        if s=="l":
            p = opposite(crate_at(t))+V(.035, -.043, .134)
            return self.press(s, arc(p, L(-.196, -.168, .053), ease(t, 1.48, 2.31), .037))
        return self.at(s, opposite(palm_at(t)), V(-.24, 1), UP), 1

    def grips(self, t):
        return [("l", "flat", 1), ("r", "cup", .1+.67*ease(t, 3.48, 4.23))]


class Radio(Town):
    seconds, actor = 3.04, "granny"
    eye, look = L(.147, .358, .341), L(0, -.048, .128)
    eye_portrait = L(.287, .761, .527)
    side = (L(.521, .177, .241), look)
    rear = False

    def build(self):
        M = self.M
        shell = material("Walnut radio", (.322, .112, .044, 1), .34)
        amber = material("Dial", (.928, .625, .236, 1), .32)
        parts = [box("wireless", .306, .136, .191, shell)]
        for sign in (-1, 1):
            parts.append(put(box("side", .015, .14, .196, M["cord"]), V(.146*sign,0)))
        for z in (.009, .18):
            parts.append(put(box("trim", .307, .139, .005, M["brass"]), UP*z))
        if self.rear:
            parts.append(put(box("back", .278, .004, .159, M["canvas"]), V(0, -.069, .017)))
            for i in range(-5, 6):
                parts.append(put(box("vent", .006, .002, .055, M["dark"]), V(.014*i,-.072,.084)))
            for i in range(4):
                p = V((1 if i%2 else -1)*.119,-.072,.035+.121*(i//2))
                parts += [put(disk(.009, .004, M["silver"], 20), p, rot(RIGHT, 90)),
                          put(box("slot", .013, .001, .002, M["dark"], -.001), p-FWD*.004, rot(FWD, i*33))]
                # 四个螺帽边缘依次掠过高光。
                def flash(t, p=p, i=i):
                    u = max(.001, math.sin(math.pi*ease(t, .23+.19*i, .83+.19*i)))
                    return pose_m(L(0, -.012)+rot(UP, 180)@(p+V(-.003, -.005, .004)), rot(FWD, 32), (u, u, u))
                self.add(box("glint", .011, .001, .0026, M["paper"]), flash)
        else:
            parts.append(put(box("fabric", .252, .006, .089, M["dark"]), V(0, .069, .081)))
            for i in range(7):
                parts.append(put(box("grille", .255, .009, .006, M["wood"]), V(0,.073,.085+.013*i)))
            parts.append(put(box("light", .117, .005, .028, amber), V(0,.069,.032)))
            for i in range(-7,8):
                parts.append(put(box("tick", .001, .001, .012 if i%2==0 else .006, M["iron"]),
                                 V(.0073*i, .072, .04)))
            for x in (-.097,.097):
                parts.append(put(disk(.02, .014, M["brass"]), V(x, .067,.047), rot(RIGHT,-90)))
                parts.append(put(disk(.016, .017, M["dark"]), V(x, .068,.047), rot(RIGHT,-90)))
        self.part(combine(parts, "wireless"), L(0,-.012), rot(UP, 180 if self.rear else 0))

    def hand(self, s, t):
        if s=="l":
            return self.press(s, L(-.211, -.093))
        z = .222 + .119*bump(t, .23, .79, .84, 1.03)+.029*bump(t, 1.05, 1.18, 1.19, 1.46)
        return self.press(s, arc(L(.031, -.05, z-.031), L(.206,-.134,.024), ease(t,1.87,2.95),.11))

    def grips(self, t):
        return [("l","flat",1),("r","flat",1)]


class Screws(Radio):
    actor, seconds, rear = "player", 2.38, True
    eye, look = L(-.039, .366, .164), L(0,.044,.103)
    eye_portrait = L(-.128, .996, .29)
    variants = [dict(node="radio_along", kind="glint")]

    def hand(self, s, t):
        p = L(.164 if s=="r" else -.164, -.005, .105)
        p += RIGHT*(.034*(1-ease(t, 0, .66))*(1 if s=="r" else -1))
        return self.at(s, p, FWD, RIGHT if s=="l" else -RIGHT), 1

    def grips(self, t):
        return [(s,"cup",.49) for s in ("l","r")]


class Glint(Screws):
    seconds = 1.62
    options = dict(DESK, hideActor=True)


SHOTS.update(sweet=Sweet, receive=Receive, radioTap=Radio, screws=Screws, glint=Glint)


# 背包。翻盖绕皮铰链抬起，修补带、蓝针脚和捏住带子的左手共用变换。
class Bag(Town):
    eye, look = L(.052, -.288, .504), L(0, -.019, .096)
    eye_portrait = L(.035, -.263, 1.18)
    side = (L(.622, -.076, .274), look)
    opened = close = False

    def flap(self, t):
        u = 1 if self.opened else ease(t, .21, 1.92)
        return pose_m(L(0, .068, .092), rot(RIGHT, -109*u))

    def band(self, t):
        k = ease(t, .13, 1.29) if self.opened and not self.close else int(self.close)
        return pose_m(L(-.006, -.063-.016*k, .077+.083*k), rot(UP, -8+17*k)@rot(RIGHT, 21*k))

    def build(self):
        leather = material("Saddle leather", (.33, .124, .056, 1), .53)
        lining = material("Canvas lining", (.142, .095, .052, 1), .95)
        blue = material("Blue cotton", (.042, .30, .685, 1), .85)
        M = self.M
        def rim(name, levels, mat):
            verts, faces = [], []
            for j,(w,d,z) in enumerate(levels):
                for i in range(32):
                    a = math.tau*i/32
                    x,y = math.cos(a),math.sin(a)
                    verts.append(V(w*math.copysign(abs(x)**.37,x), d*math.copysign(abs(y)**.37,y), z))
                    if j:
                        n,k = 32*j+i, 32*j+(i+1)%32
                        faces.append((n-32,k-32,k,n))
            return mesh_obj(name, verts, faces, mat)
        bag = [box("base", .29,.159,.012,lining),
               rim("belly",[(.146,.083,.002),(.174,.102,.018),(.171,.106,.064),(.163,.096,.088),
                            (.156,.088,.09),(.15,.083,.014)],leather),
               rim("welt",[(.165,.098,.078),(.165,.099,.085),(.163,.097,.088)],M["cord"])]
        for x in (-.11,.11):
            bag.append(put(box("loop", .037,.006,.064,M["cord"]), V(x,-.103,.015)))
            bag.append(put(box("brass", .044,.006,.019,M["brass"]), V(x,-.108,.039)))
            bag.append(put(box("tongue", .023,.007,.015,leather), V(x,-.109,.041)))
        self.part(combine(bag, "rucksack"), L(0,-.038))
        g = self.group("hinge", self.flap)
        self.part(box("flap",.325,.206,.009,leather), V(0,-.103), root=g)
        for x in (-.11,.11):
            self.part(box("strap",.032,.201,.004,M["cord"]), V(x,-.104,.009), root=g)
            self.part(disk(.006,.002,M["brass"],12), V(x,-.176,.013), root=g)
        h = self.group("lifted_strap", self.band)
        bits = [box("leather",.269,.056,.006, M["cord"]), put(box("patch",.085,.057,.003,leather), UP*.006)]
        for i in range(-5,6):
            a = V(i*.006, -.018, .0096)
            bits.append(stick(a, a+V(.0024,.036,.0003), .00112, blue))
            for s in (-1, 1):
                bits.append(put(disk(.0015,.001,M["dark"],6), a+V(.001*(s+1),.019+.019*s,-.0006)))
        for j in (-1,1):
            bits.append(stick(V(-.033,.021*j,.01),V(.034,.021*j,.01),.001,blue))
            bits.append(stick(V(-.132,.025*j,.006),V(.132,.025*j,.006),.0008,M["canvas"]))
        self.part(combine(bits,"blue_seam"), V(0,0), root=h)

    def hand(self, s, t):
        if not self.opened:
            if s=="l":
                return self.press(s, L(-.169, -.096, .075))
            return self.pinch(s, self.flap(t)@V(.086, -.191, .016), V(-.031, -.72, -1))
        if self.close and s=="r":
            return self.point(s, self.band(t)@V(-.023+.061*ease(t,.28,1.98),-.019,.012))
        return self.pinch(s, self.band(t)@V(-.109 if s=="l" else .11,-.012,.013))

    def grips(self, t):
        return [("l","pinch" if self.opened else "flat",1),("r","point" if self.close else "pinch",1)]


class Stitch(Bag):
    opened = True
    eye, look = L(-.052, -.271, .416), L(0, -.048, .132)
    eye_portrait = L(-.133, -.193, .933)


class Thread(Stitch):
    close = True
    eye, look = L(-.041, -.257, .565), L(.005, -.116, .154)
    eye_portrait = L(-.119, -.209, .818)


SHOTS.update(openBag=Bag, stitch=Stitch, thread=Thread)


# 驳船工的货网。破口沿中缝走，留出四格空隙让梭子从下方穿过。
def cargo_net(sh):
    M = sh.M
    hemp = material("Hemp rope", (.66, .436, .193, 1), .94)
    knee = material("Work trousers", (.111,.116,.103,1), .97)
    threads = []
    def grid(i, j):
        x, y = (i-5)*.034+.017*(j%2), (j-4)*.03
        return L(x, y-.018, .069-.013*math.cos(17*x)-.009*(y/.12)**2)
    for j in range(8):
        for i in range(11):
            for direction in (0, 1):
                dest = i + (2*(j%2)-1)*direction
                if dest<0 or dest>10 or (j in (3,4) and 4<=i<=7):
                    continue
                threads.append(stick(grid(i,j), grid(dest,j+1), .0022, hemp, 5))
    for j in (0,8):
        for i in range(10):
            threads.append(stick(grid(i,j), grid(i+1,j), .0045, M["cord"]))
        for i in (1,9):
            threads.append(put(disk(.012,.018,M["wood"],12),grid(i,j)-UP*.009))
    for sign in (-1, 1):
        # 裤腿由身侧延伸到膝盖再弯下去，网面压在膝上。
        verts, faces = [], []
        for j,(y,z,r) in enumerate([(-.43,-.062,.116),(-.27,-.052,.11),(-.16,-.05,.104),
                                    (-.12,-.054,.102),(-.084,-.051,.105),(.041,-.052,.103),
                                    (.086,-.056,.099),(.109,-.062,.095),(.13,-.077,.083),
                                    (.143,-.114,.067),(.149,-.184,.057)]):
            for i in range(24):
                a = math.tau*i/24
                verts.append(L(.108*sign + r*math.cos(a), y, z + r*math.sin(a)))
                n,k = j*24+i, j*24+(i+1)%24
                if j:
                    faces.append((n-24,n,k,k-24))
        trouser = mesh_obj("trouser",verts,faces,knee)
        for poly in trouser.data.polygons:
            poly.use_smooth=True
        threads.append(trouser)
    sh.add(combine(threads, "coal_net"))
    # 落在膝下的木板。
    sh.part(box("seat", 1.16,.65,.031,M["wood"]),L(0,.045,-.198))


class Net(Town):
    actor, options = "fisherman", BARE
    eye, look = L(.071, -.242, .443), L(0, -.021, .051)
    eye_portrait = L(.087,-.271,.902)
    weaving = False

    def build(self):
        cargo_net(self)
        self.hemp = material("New twine", (.88,.657,.309,1), .76)
        if self.weaving:
            bits = [box("needle", .107,.014,.006,self.M["wood"], -.003),
                    put(box("twine", .052,.02,.012,self.hemp,-.006), V(.004,0))]
            for i in range(-4,5):
                bits.append(put(box("strand", .0013,.021,.013,self.M["cord"],-.0065),V(.005*i,0)))
            bits.append(stick(V(-.072,0),V(-.048,0),.003,self.M["brass"]))
            self.add(combine(bits, "shuttle"), self.shuttle)
            for i in range(3):
                a = L(-.044+i*.037, -.047, .057)
                b = L(-.026+i*.037, .014, .053)
                self.string("repair%d"%i, lambda t, a=a:a, lambda t,i=i,a=a,b=b:
                            a.lerp(b, ease(t, .21+i*.84, .71+i*.84)), .0017, self.hemp)
        if not self.weaving:
            cork=material("Painted cork",(.76,.165,.052,1),.85)
            float_parts=[lathe("Float",[(.006,-.036),(.015,-.029),(.018,-.015),(.018,.016),(.013,.029),(.005,.034)],18,cork)]
            for h in [-.013,.003]:
                float_parts.append(put(disk(.0186,.007,self.M["canvas"],18),V(0,0,h)))
            float_parts.append(put(disk(.004,.085,self.M["wood"],10),V(0,0,-.043)))
            self.add(combine(float_parts,"Cork float"),lambda t:anchor(self.end(t)-V(.024,0,.002),rot(FWD,71)))
        self.string("line", lambda t:L(-.057,-.021,.053), self.end, .0017, self.hemp)

    def shuttle(self, t):
        a = (t-.04)*math.tau/.84
        p = L(.049+.023*math.cos(a)+.045*ease(t,.18,2.4), -.018+.046*math.sin(a),
              .089-.04*math.sin(a+.6))
        return pose_m(p, rot(UP, -21*math.cos(a))@rot(FWD,-18*math.sin(a)))

    def end(self, t):
        if self.weaving:
            return self.shuttle(t)@V(-.07,0)
        return L(.06+.037*ease(t,.35,1.7), -.036, .081+.018*bump(t,.21,.76,1.6,2.26))

    def hand(self, s, t):
        if s=="l":
            return self.pinch(s, L(-.128,-.066,.084)+tremor(t,.0013))
        p = self.shuttle(t)@V(.035,0,.006) if self.weaving else self.end(t)
        return self.pinch(s, p)

    def grips(self, t):
        return [(s,"pinch",1) for s in ("l","r")]


class Weave(Net):
    seconds, partnerTake, weaving = 2.85, "brace", True
    eye, look = L(-.285, .006, .563), L(.012, .009, .063)
    eye_portrait = L(-.899, .016, .725)


class Brace(Town):
    seconds, options = Weave.seconds, BARE

    def build(self):
        pass

    def hand(self, s, t):
        sign = 1 if s=="r" else -1
        return self.pinch(s, opposite(L(-.136*sign, .102, .067)))

    def grips(self, t):
        return [(s,"pinch",1) for s in ("l","r")]


def loop(sh, name, pose, mat):
    """单结的线绕成三叶结。收紧时缩小绳圈，股与股在深度上交错。"""
    pts=[]
    for j in range(31):
        a = math.tau*j/30
        pts.append(.005*V(math.sin(a)+2*math.sin(2*a), math.cos(a)-2*math.cos(2*a), -math.sin(3*a)))
    pieces = [stick(a,b,.00168,mat,6) for a,b in zip(pts,pts[1:])]
    # 归零首段的局部坐标，变换中心在结心。
    from hands_lib import apply_all
    knot = combine(pieces,name)
    apply_all(knot)
    sh.add(knot,pose)


class Loose(Town):
    """风来时两股滑脱，绳头分开摆动，空手各留一截。"""
    eye, look = L(.036, .302, .293), L(0, -.065, .134)
    eye_portrait = L(.038,.696,.529)

    def fingers(self, s, t):
        pull = ease(t,.86,1.56)
        return L(s*(.069+.091*pull),-.08-.028*pull,.144+.025*math.sin(4*t+s))

    def free(self, s, t):
        k = ease(t, .74, 1.48)
        return L(s*.089*k+.016*math.sin(5*t)*(1-k), -.07+.043*k, .136+.035*math.sin(14*t+s)*k)

    def build(self):
        yarn = material("Kite cotton",(.92,.812,.558,1), .85)
        for s in (-1,1):
            self.string("loose", lambda t,s=s:self.fingers(s,t), lambda t,s=s:self.free(s,t), .0018, yarn)
        def slip(t):
            k = 1+.47*ease(t,.38,.9)
            k *= max(.0001,1-ease(t,.87,1.23))
            return pose_m(L(.016*math.sin(t*5),-.07,.136), rot(RIGHT,66+28*math.sin(7*t)),(k,k,k))
        loop(self, "slip", slip, yarn)

    def hand(self, s, t):
        return self.pinch(s, self.fingers(1 if s=="r" else -1, t))

    def grips(self, t):
        return [(s,"pinch",1) for s in ("l","r")]


class Tie(Town):
    actor, seconds, options = "fisherman", 2.46, BARE
    eye, look = V(.503,.685,1.544), V(.014,.206,1.392)
    eye_portrait = V(.511,1.067,1.53)
    side = (V(.61,.225,1.456), look)
    count = 1

    def lean(self, t):
        return self.look_down(11, 12+10*self.raise_line(t))

    def measure_pose(self):
        self.lips=[]
        for f,_ in self.stage.times():
            row=self.a.evaluate(f,["Bip01 MUpperLip","Bip01 MBottomLip"])
            self.lips.append(sum((m.translation for m in row.values()), V(0,0))*.5+V(.009,.005,-.002))

    def raise_line(self,t):
        return bump(t,.32,.94,1.43,2.13)

    def centre(self,t):
        return L(0,-.139,.153).lerp(V(0,.251,1.394),self.raise_line(t))

    def left(self,t):
        return self.centre(t)+V(-.063-.045*ease(t, .19, .63), .007, .01)

    def right(self,t):
        return self.centre(t)+V(.086+.048*ease(t, .39, .75), -.006, .018+.016*math.sin(8*t))

    def teeth(self,t):
        return self.centre(t).lerp(self.lips[round(t*self.stage.fps)], self.raise_line(t))

    def build(self):
        if self.count==1:
            cargo_net(self)
        yarn=material("Waxed twine",(.871,.66,.341,1),.87)
        self.string("held", self.left, self.centre, .002, yarn)
        self.string("pulled", self.centre, self.pinch_point, .002, yarn)
        self.string("teeth", self.pinch_point, lambda t:self.pinch_point(t).lerp(
            self.teeth(t), bump(t, .56, .96, 1.31, 1.55)), .0018, yarn)
        if self.count==1:
            self.string("splice", lambda t:L(.055,-.015,.057), self.centre, .002, yarn)
        for j in range(self.count):
            def tighten(t,j=j):
                a = (0,.74,1.57)[j]
                u = ease(t,a,a+.26)
                k = max(.001, u*(1.17-.73*ease(t,a+.24,a+.55)))
                p = self.centre(t)+RIGHT*(j-(self.count-1)/2)*.018
                return pose_m(p,rot(RIGHT,63+18*u),(k,k,k))
            loop(self,"knot%d"%j,tighten,yarn)

    def pinch_point(self, t):
        return self.right(t).lerp(self.teeth(t)+V(.024,.037,-.018),bump(t,.46,.91,1.23,1.59))

    def hand(self, s, t):
        p = self.left(t) if s=="l" else self.pinch_point(t)
        return self.pinch(s,p, V(-1 if s=="r" else 1, -.33,-.3))

    def grips(self,t):
        return [(s,"pinch",1) for s in ("l","r")]


class Triple(Tie):
    actor, count, seconds = "hero", 3, 2.61

    def left(self,t):
        p = super().left(t)
        return p+V(.035,.011,.029)*math.sin(t*8)

    def right(self,t):
        return super().right(t)+V(.062*math.cos(t*7.6),.016,.031*math.sin(t*7.6))


SHOTS.update(net=Net, weave=Weave, brace=Brace, knot=Tie, loose=Loose, triple=Triple)

