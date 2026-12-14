"""第 3 章 · 修理间核账。桌上 y 正向远离演员。尺寸用米，动作以秒计。"""
import math
import bpy
from mathutils import Quaternion
from hands_lib import UP, arc, bump, ease, material, mesh_obj, pose_m, rot
from hand_shots.common import FWD, RIGHT, L, V, box, lathe, sheet, tremor
from hand_shots.s02 import Town, Radio, combine, put, disk, stick, anchor, bowl, lettering
from hand_shots.s09 import Screw, pen_mesh

SCENE = "s03_workbench"
CLIP_PREFIX = "hands_bench_"
SHOTS = {}
I = Quaternion()
DESK = dict(keepPose=True, tableDepth=1.02, tableZ=-.23, clearRadius=1.7)
STILL = dict(DESK, hideActor=True)
SET = dict(keepPose=True, customSet=True, clearRadius=1.7)


def print_on(kind, **args):
    return dict(workbench=kind, **args)


class Bench(Town):
    options = DESK
    eye, look = L(-.027, -.152, .478), L(0, -.009, .031)
    eye_portrait = L(-.029, -.106, .982)

    def blotter(self, w=.538, d=.40):
        felt = material("Bottle green felt", (.039, .107, .087, 1), .94)
        self.part(box("binding", w+.019, d+.019, .005, self.M["cord"]), L(0, .002))
        self.part(box("felt", w, d, .002, felt), L(0, .002, .005))
        for x in (-1, 1):
            for y in (-1, 1):
                self.part(disk(.003, .001, self.M["brass"], 8), L(x*(w/2+.004), .002+y*(d/2+.004), .005))

    def grips(self, t):
        return [("r", "point", 1), ("l", "flat", 1)]


class Compare(Bench):
    """两列各九张，纸幅上端露出日期。先对齐班表，再把右下角的单据推到同一行。"""
    seconds = 4.23
    eye, look = L(-.029, -.243, .568), L(0, -.006, .01)
    eye_portrait = L(-.032, -.23, 1.014)

    def slip(self, side, i, t):
        p = L(.099*side, .139-i*.032, .008+i*.00096)
        if i < 8:
            return anchor(p, rot(UP, .8*math.sin(4*i+side)))
        k = ease(t, .14, 1.52) if side<0 else ease(t, 1.4, 2.92)
        return anchor(p+V(.058*side, -.029, .001)*(1-k), rot(UP, side*13*(1-k)))

    def build(self):
        self.blotter(.562,.438)
        for side in (-1, 1):
            for i in range(9):
                name = ("rota" if side<0 else "pay")+str(i)
                g = self.group(name, lambda t, side=side,i=i:self.slip(side,i,t))
                self.part(box("edge",.182,.098,.0007,self.M["news"]), V(0,0), root=g)
                spec = print_on("rota" if side<0 else "settlement", day=4+i)
                self.page("date_"+name,spec,.182,.098,UP*.00072,root=g)

    def hand(self, s, t):
        sign = 1 if s=="r" else -1
        p = self.slip(sign, 8, t)@V(.052*sign, -.003, .001)
        k = ease(t, 2.94 if sign>0 else 1.86, 3.99 if sign>0 else 2.94)
        return self.press(s, arc(p,L(.259*sign,-.15,.016),k,.022))

    def grips(self,t):
        return [(s,"flat",1) for s in ("l","r")]


class Meter(Bench):
    """瓷座、刀闸和指针固定在同一块斜面上。执柄的捏合点随闸绕轴走。"""
    step = .004
    seconds, actor = 2.72, "hero"
    eye, look = L(-.096, -.342, .375), L(.018, .008, .112)
    eye_portrait = L(-.126, -.296, .926)
    side = (L(.64,-.1,.24),look)
    falling = False
    face = rot(RIGHT, 37)
    origin = L(0,.012,.116)
    hinge = V(.112,-.053,.026)

    def lean(self,t):
        return self.look_down(15,14)

    def lever(self, t):
        k = 1 if self.falling else ease(t,.34,1.08)
        return pose_m(self.origin+self.face@self.hinge, self.face@rot(RIGHT, 69-66*k))

    def needle(self, t):
        if self.falling:
            u = t-1.08
            angle = 54*ease(t,.81,1.08) - (10*math.sin(34*u)*math.exp(-8*u) if u>0 else 0)
        else:
            u = t-1.33
            angle = 54*(1-ease(t,1.07,1.51))
            if u>0:
                angle += 13*math.sin(u*32)*math.exp(-3.55*u)
        return pose_m(self.origin+self.face@V(-.048,-.056,.016), self.face@rot(UP,angle))

    def build(self):
        M = self.M
        black = material("Bakelite", (.035,.045,.039,1),.29)
        body = self.origin
        def piece(obj, p):
            return self.part(obj,body+self.face@p,self.face)
        self.part(box("plinth",.342,.227,.029,M["wood"]),L(0,.027))
        for sign in (-1,1):
            self.part(box("support",.022,.031,.153,M["cord"]), L(.117*sign,.1,.022))
        piece(box("frame",.333,.224,.042,black,-.042),V(0,0))
        piece(box("bezel",.213,.181,.009,M["brass"]),V(-.048,0))
        self.page("volts", print_on("volts"),.201,.169,body+self.face@V(-.048,0,.0093),self.face)
        for x in (-.155,.155):
            for y in (-.1,.1):
                piece(disk(.004,.003,M["brass"],10),V(x,y))
        for x in (-.012,.012):
            piece(box("terminal",.017,.125,.006,M["paper"]),V(.112+x,.001))
            for y in (-.054,.049):
                piece(box("contact",.014,.016,.02,M["copper"]),V(.112+x,y,.006))
        g = self.group("switch",self.lever)
        for x in (-.012,.012):
            self.part(box("blade",.007,.102,.004,M["brass"]),V(x,.051),root=g)
        self.part(disk(.012,.061,black),V(-.0305,.092,.008), rot(FWD,90),g)
        self.part(disk(.013,.005,M["brass"]),V(.025,.092,.008), rot(FWD,90),g)
        n = self.group("pointer",self.needle)
        self.part(box("needle",.0036,.13,.001,M["dark"]),V(0,.052),root=n)
        self.part(disk(.011,.005,M["brass"]),V(0,0),root=n)
        self.part(disk(.005,.006,M["dark"]),V(0,0),root=n)

    def hand(self,s,t):
        if s=="l" or self.falling:
            return None,0
        p = self.lever(t)@V(.012,.092,.008)
        p = arc(p,L(.253,-.146,.053),ease(t,1.09,1.83),.065)
        return self.at(s,p,V(-.44,1,.3),V(-.18,.32,-1),"pinch@grip"),1

    def grips(self,t):
        return [("r","grip",1-.75*ease(t,1.13,1.66))]


class Drop(Meter):
    falling, seconds, options = True, 2.03, STILL
    actor = "player"
    eye, look = L(-.099,-.268,.353), L(-.034,.009,.12)
    eye_portrait = L(-.134,-.573,.54)


class Hum(Radio):
    actor, options, seconds = "player", STILL, 3.23
    eye, look = L(.137,.429,.309), L(0,.045,.115)
    eye_portrait = L(.2,.903,.365)
    def build(self):
        super().build()
        # 调谐窗的指针轻颤。压在机顶的薄票根从一端振起，木壳不跟着晃。
        def ripple(t):
            return bump(t,.46,.88,2.24,2.95)*(.54+.46*math.sin(39*t))
        self.add(box("tuner",.003,.003,.026,self.M["copper"]),
                 lambda t: anchor(L(.014+.003*ripple(t),.063,.033)))
        ticket = self.group("ticket", lambda t:anchor(L(-.059,-.03,.198),rot(RIGHT,1+20*ripple(t))))
        self.part(sheet("stub",.091,.095,self.M["paper"]),V(0,.0475),root=ticket)
        for j in range(3):
            self.part(box("rule",.065,.001,.0007,self.M["cord"]),V(0,.065+j*.007),root=ticket)

    def grips(self,t):
        return []

    def hand(self,s,t):
        return None,0


class Push(Bench):
    step = 0.021
    def lean(self,t):
        return self.look_down(14+19*bump(t,.25,1.35,1.88,2.4),14)

    actor, seconds = "hero", 2.47
    eye, look = L(.039,.457,.426),L(0,.009,.064)
    eye_portrait = L(.135,.743,.8)
    def centre(self,t):
        return L(.023-.025*ease(t,.2,1.55),-.099+.183*ease(t,.2,1.55),.002)

    def build(self):
        M=self.M
        g=self.group("book",lambda t:anchor(self.centre(t),rot(UP,6*(1-ease(t,.21,1.39)))))
        leather=material("Wine leather",(.183,.037,.023,1),.65)
        for z in (0,.032):
            self.part(box("cover",.269,.192,.005,leather),UP*z,root=g)
        self.part(box("block",.258,.185,.028,M["news"]),V(.002,0,.005),root=g)
        self.part(box("back",.015,.192,.037,leather),V(.132,0),root=g)
        self.page("bookplate",lettering("TIME BOOK","#e4c990","#422821"),.169,.08,UP*.038,rot(UP,180),g)
        for y in (-.066,.066):
            self.part(box("band",.02,.006,.039,M["brass"]),V(.131,y),root=g)
        self.part(box("marker",.012,.05,.002,M["copper"]),V(-.055,.097,.012),root=g)

    def hand(self,s,t):
        sign=1 if s=="r" else -1
        p = self.centre(t)+V(sign*.101,-.071,.038)
        return self.press(s,arc(p,L(.19*sign,-.161,.027),ease(t,1.64,2.38),.044))

    def grips(self,t):
        return [(s,"flat",1) for s in ("l","r")]


class Adjust(Screw):
    """沿用修表人的握法。把螺丝旋入仪表盖，松开手指回腕后再旋一次。"""
    step = 0.081
    options, seconds = DESK, 2.67
    eye, look = L(-.21,.354,.301),L(.012,.031,.129)
    eye_portrait = L(-.289,.663,.476)
    TURNS = [(.37,1.06),(1.54,2.27)]
    REGRIP = [(1.08,1.51),(2.3,2.64)]
    def build(self):
        super().build()
        for i in range(5):
            self.add(put(box("slot",.004,.064,.002,self.M["dark"]),L(-.039+i*.011,.07,.061)))
        for x in (-.075,.075):
            self.add(put(disk(.009,.007,self.M["copper"]),L(x,.106,.06)))
    def lean(self,t):
        return self.look_down(31+math.sin(5*t),12)

    def screwdriver(self):
        M=self.M
        self.SD_LEN=.206
        return combine([disk(.0032,.114,M["silver"],10),
                        put(disk(.011,.022,M["brass"]),UP*.103),
                        lathe("handle",[(.012,.118),(.018,.131),(.017,.188),(.012,.205)],12,M["cord"]),
                        put(disk(.018,.003,M["brass"]),UP*.187)],"driver")
    def hand(self,s,t):
        if s=="l":
            return self.at("l",L(-.084,.055,.092),V(.42,1),-UP),1
        return super().hand(s,t) if t>=1 else self.initial(t)

    def initial(self,t):
        q = math.radians(self.hand_angle(t)-25)
        n = V(math.cos(q),math.sin(q))
        p = self.sd_m(t)@V(0,0,self.SD_LEN-.055)
        return self.at("r",p+n*.019,UP.cross(n),-n),1
    def grips(self,t):
        loose=sum(bump(t,a,a+.13,b-.13,b) for a,b in self.REGRIP)
        return [("r","fist",1-.58*loose),("l","flat",1)]


SHOTS.update(compare=Compare,meterUp=Meter,radio=Hum,meterDown=Drop,ledger=Push,screw=Adjust)


# 四个调查点。估价单钉在墙上，钟簿有两列七日记录，铅笔顺着六点一行走到船次。
class Plans(Bench):
    options = dict(SET,hideActor=True)
    eye, look = L(.046,-.513,.196), L(0,.021,.167)
    eye_portrait = L(.015,-1.15,.202)
    def build(self):
        M=self.M
        for i in range(-4,5):
            self.part(box("wainscot",.146,.035,1.5,M["wood"] if i%2 else M["cord"]),L(.148*i,.093,-.54))
        self.part(box("frame",.721,.024,.386,M["brass"]),L(0,.063,-.021))
        self.part(box("board",.699,.023,.366,M["canvas"]),L(0,.043,-.011))
        for i in range(3):
            p=L((i-1)*.201,.025,.262-.041*(i%2))
            self.part(disk(.008,.015,M["brass"]),p,rot(RIGHT,90))
            def flutter(t,i=i,p=p):
                q=rot(FWD,(-4,3,-2)[i])@rot(RIGHT,85+2*math.sin(4*t+i))
                return pose_m(p+q@V(0,-.071),q)
            g=self.group("pinned%d"%i,flutter)
            self.page("quote%d"%i,print_on("estimate",number=i+1),.19,.168,V(0,0),root=g)

    def grips(self,t):
        return []


class Hours(Bench):
    step = 0.038
    def lean(self,t):
        return self.look_down(24-10*ease(t,1.08,2.33),15)

    def build(self):
        self.blotter()
        M=self.M
        self.part(box("boards",.369,.26,.011,M["wood"]),L(0,-.008,.007))
        self.part(box("leaves",.356,.244,.017,M["news"]),L(0,-.007,.018))
        self.page("register",print_on("hours"),.351,.24,L(0,-.006,.0356))
        for y in (-.089,.075):
            self.part(box("clip",.013,.018,.012,M["brass"]),L(0,y,.031))

    def hand(self,s,t):
        if s=="l":
            return self.press(s,L(-.209,-.112,.031))
        p=L(.08,.069-.155*ease(t,.25,1.82),.036)
        return self.point(s, arc(p,L(.203,-.132,.058),ease(t,1.81,2.38),.033))


class Tide(Bench):
    step = 0.043
    def lean(self,t):
        return self.look_down(23-7*ease(t,1.39,2.34),14)

    eye, look = L(-.034,-.191,.446),L(.012,-.018,.042)
    def build(self):
        self.blotter()
        M=self.M
        self.part(box("leaves",.338,.223,.022,M["news"]),L(0,0,.007))
        self.page("schedule",print_on("lock"),.332,.218,L(0,0,.0296))
        red=material("Vermilion",(.55,.05,.024,1),.7)
        pencil=combine([lathe("lead",[(.0007,0),(.002,.006)],8,red),
                        lathe("wood",[(.002,.006),(.005,.021)],8,M["canvas"]),
                        lathe("barrel",[(.005,.021),(.005,.173)],8,red),
                        put(disk(.0052,.007,M["brass"],8),UP*.158)],"pencil")
        self.add(pencil,self.pen)
        self.string("red_rule",lambda t:self.tip(0),self.tip,.00095,red)

    def tip(self,t):
        return L(-.128+.259*ease(t,.3,1.79),-.047+.0015*math.sin(9*t),.0301)

    def pen(self,t):
        p=self.tip(t)+V(.023,.011,.078)*(1-ease(t,0,.3)+ease(t,1.81,2.4))
        return pose_m(p,rot(UP,21)@rot(FWD,44+3*math.sin(7*t)))

    def hand(self,s,t):
        if s=="l":
            return self.press(s,L(-.196,-.122,.027))
        return self.pinch(s,self.pen(t)@V(0,0,.045))

    def grips(self,t):
        return [("l","flat",1),("r","pinch",1)]


class Diagram(Bench):
    step = 0.061
    def lean(self,t):
        return self.look_down(26-6*ease(t,1.5,2.72),14)

    seconds=4.64
    def build(self):
        self.blotter()
        # 不规则布边，反复对折的竖折线翘起，横折线在中段破开。
        verts,uvs,faces=[],[],[]
        for j in range(17):
            for i in range(25):
                x,y=i/24,j/16
                z=.011+.004*(i in [6,12,18])+.002*(j==8)+.001*math.sin(i*3+j*.52)
                px,py=(x-.5)*.381,(y-.5)*.247
                if i in (0,24):
                    px+=.0023*math.sin(21*j)+(.023 if i==0 and j==8 else 0)
                if j in (0,16):
                    py+=.002*math.cos(19*i)-(.019 if i==12 and j==16 else 0)
                verts.append(L(px,py,z));uvs.append((x,y))
                if i*j:
                    n=j*25+i
                    faces.append((n-26,n-25,n,n-1))
        self.add(mesh_obj("chart",verts,faces,self.M["canvas"],uvs))
        self.papers["chart"]=print_on("plan")
        for i in range(5):
            p=L(-.183,.002*i,.012)
            self.add(stick(p,p+V(-.015,.007*math.sin(i),0),.00055,self.M["canvas"]))

    def hand(self,s,t):
        if s=="l":
            return self.press(s,L(-.183,-.075,.013))
        p = L(-.122,.027,.014)
        for a,b,q in [(.29,.98,L(-.122,-.012,.013)),(.98,2.02,L(0,-.054,.015)),
                      (2.47,3.54,L(.121,-.011,.013)),(3.54,4.14,L(.122,.023,.014))]:
            p=p.lerp(q,ease(t,a,b))
        return self.point(s,arc(p,L(.202,-.106,.054),ease(t,4.14,4.64),.034))


class Gift(Bench):
    step = 0.064
    def lean(self,t):
        return self.look_down(12+6*bump(t,.14,.88,1.46,2.18),13)

    seconds=3.45
    options=dict(DESK,gift=dict(match="土豆饼",food="potato",parcel="package"))
    eye,look=L(-.007,-.115,.522),L(.018,-.016,.063)
    eye_portrait=L(-.007,-.086,.979)

    def cover(self,t):
        return pose_m(L(-.041,.079,.062),rot(RIGHT,-94*ease(t,.09,1.17)))
    def note(self,t):
        tilt=bump(t,1.22,1.66,1.74,2.46)
        u=ease(t,1.67,2.43)
        v=ease(t,2.23,2.94)
        return pose_m(L(.016+.127*u-.024*v,-.024-.006*u,.018+.032*tilt+.058*u+.068*v),
                      rot(UP, -8+10*u)@rot(FWD,-23*tilt)@rot(RIGHT,26*v))

    def build(self):
        M=self.M
        tin=material("Enamel",(.062,.178,.161,1),.39,.33)
        self.part(box("tray",.311,.199,.013,tin),L(-.041,-.021))
        for x in (-.153,.153):
            self.part(box("lip",.004,.2,.05,tin), L(x-.041,-.021,.009))
        for y in (-.099,.099):
            self.part(box("lip",.31,.004,.05,tin), L(-.041,y-.021,.009))
        g=self.group("cover", self.cover)
        self.part(box("lid",.316,.206,.007,tin),V(0,-.103),root=g)
        self.part(box("border",.285,.176,.003,M["brass"]),V(0,-.103,.007),root=g)
        self.part(box("face",.28,.171,.003,tin),V(0,-.103,.009),root=g)
        self.part(box("clasp",.055,.019,.016,M["brass"]),V(-.061,-.206,-.009),root=g)
        slip=self.group("billet",self.note)
        self.page("message", print_on("gift"),.166,.098,V(0,0),root=slip)
        crust=material("Crust",(.58,.235,.056,1),.88)
        scorched=material("Scorched edge",(.119,.041,.013,1),.972)
        # 焦色沿一侧锅边连成一片，饼面刻出煎过的土豆丝。
        gold=material("Potato",(.78,.423,.127,1),.83)
        amber=material("Toasted",(.366,.136,.029,1),.92)
        cake=[lathe("patty",[(.055,0),(.066,.008),(.064,.021),(.047,.026)],25,crust)]
        for i in range(189):
            a,r=2.4*i,.00449*math.sqrt(i)
            p=V(r*math.cos(a),r*math.sin(a),.0255-.004*(r/.063)**3+.0007*math.sin(i*1.6))
            color=scorched if p.x<-.041+.005*math.sin(5*i) else (crust,amber,gold,crust)[i%4]
            chip=lathe("flake",[(.008,-.004),(.006,.0007),(.002,.0016)],6,color)
            chip.scale=V(1.37,.64,1)
            cake.append(put(chip,p,rot(UP,i*127)@rot(FWD,6*math.cos(a))))
        self.part(combine(cake,"potato"),L(-.108,-.023,.019))
        parcel=[box("wrap",.137,.109,.037,M["canvas"]),
                put(box("cord",.006,.111,.038,M["paper"]),V(0,0)),
                put(box("cord",.138,.006,.039,M["paper"]),V(0,0))]
        self.part(combine(parcel,"package"),L(-.104,-.021,.019))
        self.props[-1].hide_render=True

    def hand(self,s,t):
        if s=="l":
            p=self.cover(t)@V(-.061,-.207,.002)
            return self.pinch(s,arc(p,L(-.212,-.113,.069),ease(t,1.2,2.12),.071))
        p=self.note(t)@V(.073,-.026,.001)
        return self.pinch(s,arc(L(.205,-.116,.122),p,ease(t,.53,1.21),.029))

    def grips(self,t):
        return [("l","pinch",1-.58*ease(t,1.21,1.81)),("r","pinch",.25+.75*ease(t,.82,1.2))]


SHOTS.update(estimates=Plans,hours=Hours,tide=Tide,diagram=Diagram,keepsake=Gift)


# 桌下的猫沿用原角色的骨架、步态和呼吸。门口和桌腿在三个镜头里的位置相同。
def downstairs(sh):
    M=sh.M
    wood=material("Pine",(.247,.138,.079,1),.88)
    pieces=[put(box("floor",2,2,.021,M["dark"]),V(0,0,-.038))]
    for j in range(13):
        pieces.append(put(box("boards",.142,1.98,.017,M["wood"] if j%3 else wood),V(.144*(j-6),0,-.016)))
    for x in (-.287,.287):
        for y in (.057,.584):
            pieces.append(put(lathe("leg",[(.03,0),(.033,.021),(.023,.055),(.028,.31),
                                     (.043,.37),(.028,.42),(.039,.47),(.04,.76)],14,wood),V(x,y)))
    pieces.append(put(box("table",.83,.64,.04,wood),V(0,.32,.76)))
    # 半掩的门和门槛，右侧留出进屋的窄缝。
    pieces.append(put(box("door",.61,.048,.88,wood),V(.29,-.318)))
    for x in (.064,.484):
        pieces.append(put(box("rail",.05,.025,.88,M["wood"]),V(x,-.282)))
    pieces.append(put(box("skirting",.579,.015,.052,M["brass"]),V(.287,-.285,.012)))
    pieces.append(put(box("jamb",.43,.07,.87,M["cord"]),V(-.497,-.314)))
    pieces.append(put(box("wall",2,.032,.87,M["cord"]),V(0,-.885)))
    pieces.append(put(box("sill",.29,.126,.008,M["cord"]),V(-.15,-.326)))
    sh.add(combine(pieces,"under_table"))


def supper(sh):
    p=V(.0,.244,.002)
    bowl(sh,p)
    bits=[]
    colours=[material("Biscuit%d"%i,c, .95) for i,c in enumerate(
        [(.413,.188,.052,1),(.266,.081,.031,1),(.631,.348,.113,1)])]
    for i in range(99):
        r=.00625*math.sqrt(i)
        a=i*2.4
        pellet=lathe("crumb",[(.005,0),(.007,.005),(.005,.011)],6,colours[i%3])
        bits.append(put(pellet,p+V(r*math.cos(a),r*math.sin(a),.024+.003*math.sin(i*1.6)),
                        rot(UP,35*i)@rot(RIGHT,21*math.cos(i))))
    sh.add(combine(bits,"supper"))


class Food(Bench):
    body,options=True,dict(SET,hideActor=True)
    eye,look=V(.133,.519,.185),V(0,.246,.035)
    eye_portrait=V(.087,.635,.289)
    side=(V(.51,.302,.113),look)
    def build(self):
        downstairs(self)
        supper(self)

    def grips(self,t):
        return []


class Peek(Food):
    seconds,actor,base=2.46,"cat","idle"
    eating=False
    options=dict(SET,guest=True,morphs={"Grey_tabby":[[0,.21],[.72,.88],[1.66,.19],[2.46,.65]]})
    eye,look=V(.156,.051,.172),V(-.063,-.304,.164)
    eye_portrait=V(.115,.227,.232)
    side=(V(-.65,-.27,.146),look)

    def build(self):
        downstairs(self)

    def bake_pose(self,clip):
        a=self.a
        arm=a.arm
        arm.animation_data.nla_tracks.remove(a.base_track)
        bones=arm.pose.bones
        def pose(key,f):
            arm.animation_data.action=a.acts[key]
            self.stage.scene.frame_set(f)
            return {b.name:b.matrix_basis.decompose() for b in bones}

        standing=pose("idle",8)
        lying=pose("sleep",9)
        walk=[pose("walk",f) for f in range(25)]
        arm.animation_data.action=bpy.data.actions.new(clip)
        inv=arm.matrix_world.inverted()
        for f,t in self.stage.times():
            faces=ease(t,.18,1.24)
            forward=.43*min(t/1.49,1) if self.eating else 0
            gait=1-ease(t,1.25,1.59) if self.eating else bump(t,.17,.39,1.04,1.28)
            lower=ease(t,1.41,2.01) if self.eating else 0
            pace=walk[f%25 if self.eating else max(0,round((t-.18)*22))%25]
            for b in bones:
                loc,q,s=standing[b.name]
                loc1,q1,s1=pace[b.name]
                loc2,q2,s2=lying[b.name]
                b.rotation_mode="QUATERNION"
                b.location=loc.lerp(loc1,gait).lerp(loc2,.44*lower)
                b.rotation_quaternion=q.slerp(q1,gait).slerp(q2,.44*lower)
                b.scale=s.lerp(s1,gait).lerp(s2,.44*lower)
            if self.eating:
                off=V(-.105*(1-ease(t,0,1.29)),-.43+forward+.072*lower,.002)
                turn=-13*gait
            else:
                off=V(.018-.119*faces,-.591+.166*faces,.003)
                turn=23*(1-faces)-12*faces
            bpy.context.view_layer.update()
            hips=bones["pelvis"]
            h=arm.matrix_world@hips.matrix
            hips.matrix=inv@pose_m(h.translation+off,rot(UP,turn)@h.to_quaternion())
            bpy.context.view_layer.update()
            pulse=math.sin(15*t)
            head=bones["head"]
            world=arm.matrix_world@head.matrix
            if self.eating:
                neck=bones["neck"]
                neck_world=arm.matrix_world@neck.matrix
                neck.matrix=inv@pose_m(neck_world.translation,
                            rot(RIGHT,(-44-4*pulse)*lower)@neck_world.to_quaternion())
                bpy.context.view_layer.update()
                head.matrix=inv@pose_m((arm.matrix_world@head.matrix).translation,
                            rot(RIGHT,(-36-6*pulse)*lower)@world.to_quaternion())
            else:
                head.matrix=inv@pose_m(world.translation,rot(UP,-18*math.sin(t*3))@
                              rot(FWD,-12*bump(t,.65,1.24,1.69,2.24))@world.to_quaternion())
            bones["blink"].scale.y = 1-.64*lower-.82*bump(t,.99,1.08,1.13,1.26)
            for b in bones:
                for key in ("location","rotation_quaternion","scale"):
                    b.keyframe_insert(key,frame=f,group=b.name)
        self.stage.scene.frame_set(0)


class Eat(Peek):
    seconds,eating=3.24,True
    eye,look=V(.42,.478,.215),V(-.015,.034,.099)
    eye_portrait=V(.157,.788,.31)
    side=(V(.665,.06,.154),look)
    def build(self):
        downstairs(self)
        supper(self)


SHOTS.update(food=Food,peek=Peek,eat=Eat)


# 工价处。压下订书机，松开后把三页纸推过窗口。手退开才落下闸板。
class Evidence(Bench):
    step = 0.084
    seconds=3.47
    eye,look=L(-.28,-.291,.462),L(.022,.025,.052)
    eye_portrait=L(-.445,-.311,.796)
    pivot=L(.264,-.103,.026)

    def lean(self,t):
        return self.look_down(15+25*bump(t,1.22,2.12,2.56,3.06),11)

    def packet(self,t):
        u=ease(t,1.08,1.63)
        v=ease(t,1.54,2.52)
        return anchor(L(.026-.079*u,-.086+.336*v,.0065))

    def lever(self,t):
        return pose_m(self.pivot,rot(FWD,14-13*bump(t,.23,.55,.69,1.02)))

    def build(self):
        M=self.M
        teal=material("Office green",(.044,.124,.111,1),.59)
        g=self.group("packet",self.packet)
        for i,k in enumerate(("lock","hours","evidence")):
            self.page("proof%d"%i,print_on(k),.255,.151,
                      V((i-2)*.007,(i-2)*.009,.0011*i),rot(UP,(i-2)*1.6),g)
        pin=box("staple",.003,.016,.0015,M["silver"])
        self.add(pin,lambda t:self.packet(t)@pose_m(V(.108,-.017,.0026),I,(1,1,max(.001,ease(t,.47,.54)))))
        # 底板与压臂的端点对着同一枚订针。
        self.part(box("base",.169,.049,.006,M["iron"]),L(.197,-.103))
        self.part(box("pivot",.024,.047,.03,M["brass"]),self.pivot-UP*.026)
        arm=self.group("lever",self.lever)
        self.part(box("magazine",.153,.038,.017,M["iron"],-.013),V(-.069,0),root=arm)
        self.part(box("driver",.017,.029,.01,M["brass"],-.019),V(-.13,0),root=arm)
        self.part(box("pad",.116,.043,.015,teal),V(-.081,0,.003),root=arm)
        for s in (-1,1):
            self.part(box("panel",.533,.081,.92,teal),L(s*.481,.166))
            self.part(box("post",.034,.092,.87,M["wood"]),L(s*.226,.166))
            self.part(box("guide",.007,.009,.87,M["brass"]),L(s*.22,.116))
        self.part(box("header",.46,.079,.706,M["wood"]),L(0,.166,.196))
        door=self.group("shutter",lambda t:anchor(L(0,.144,.192-.189*ease(t,2.74,2.97)
                                                        +.009*bump(t,2.97,3.04,3.045,3.16))))
        for j in range(5):
            self.part(box("slat",.423,.04,.05,M["cord"] if j%2 else M["wood"]),V(0,0,.05*j),root=door)
        self.part(box("foot",.427,.047,.012,M["brass"]),V(0,0),root=door)
        self.page("window",lettering("RATES OFFICE","#eedbb5","#213c32"),.205,.07,V(0,-.021,.096),rot(RIGHT,90),door)

    def hand(self,s,t):
        if s=="l":
            p=self.packet(t)@V(-.088,-.073,.003)
            return self.press(s,arc(p,L(-.203,-.137,.029),ease(t,2.24,2.77),.022))
        return self.press(s,arc(self.lever(t)@V(-.107,0,.019), L(.24,-.184,.049),ease(t,.86,1.47),.057))

    def grips(self,t):
        return [("r","press",1),("l","flat",1)]


class Approved(Bench):
    """埃尔西面向镜头。一摞存根已经攒了十张。第十三张摆正后，指向准予复验的印章。"""
    step = 0.074
    seconds,actor=7.6,"elsie"
    options=dict(DESK,guest=True)
    eye,look=L(.091,.412,.398),L(.012,-.003,.044)
    eye_portrait=L(.078,.691,.863)
    slots=((.14,1.39),(1.88,3.08),(3.62,5.34))

    def lean(self,t):
        return self.look_down(28+8*ease(t,4.14,5.45),12)

    def receipt(self,i,t):
        a,b=self.slots[i]
        u=ease(t,a,b)
        p=arc(L(.188,-.138,.013-.0015*i),L(-.109,-.017,.021+i*.0016) if i<2 else L(.085,-.009,.008),u,.081)
        q=rot(UP,180+(-17+1.5*i)*(1-u)+(-4+6*i if i<2 else 0)*u)@rot(RIGHT,17*math.sin(math.pi*u))
        return pose_m(p,q)

    def build(self):
        self.blotter(.637,.44)
        for i in range(10):
            g=self.group("stub%d"%i,lambda t,i=i:anchor(L(-.11+.007*math.sin(i*7),-.02,.008+.0013*i),
                                                      rot(UP,176+6*math.cos(3*i))))
            self.page("stub_face%d"%i,print_on("delivery",number=i+1),.177,.124,V(0,0),root=g)
        for i in range(3):
            g=self.group("receipt%d"%i,lambda t,i=i:self.receipt(i,t))
            self.page("delivery%d"%i,print_on("delivery",number=i+11),.187,.129,V(0,0),root=g)

    def hand(self,s,t):
        if s=="l":
            p=L(-.177,.015,.022)
            return self.press(s,arc(p,L(-.152,-.112,.023),ease(t,3.09,3.71),.029))
        for i,(a,b) in enumerate(self.slots):
            p=self.receipt(i,t)@V(-.075,.031,.001)
            if t<=b or i==2:
                break
            if t<self.slots[i+1][0]:
                end=self.receipt(i+1,t)@V(-.075,.031,.001)
                p=arc(p,end,ease(t,b,self.slots[i+1][0]),.084)
                break
        if t<5.49:
            return self.pinch(s,p)
        # 先松开票角，抬腕伸指，再点向红印。握法过渡时手腕也连续移动。
        p=arc(p,L(.097,.011,.009),ease(t,5.49,6.35),.051)+RIGHT*.061*ease(t,6.45,7.4)
        (old,qa),_=self.pinch(s,p)
        (new,qb),_=self.point(s,p,.003)
        u=ease(t,5.49,5.89)
        return (old.lerp(new,u),qa.slerp(qb,u)),1

    def grips(self,t):
        point=ease(t,5.49,5.89)
        loose=sum(bump(t,b,b+.14,b+.26,b+.42) for a,b in self.slots[:2])
        return [("l","flat",1),("r","pinch",(1-point)*(1-.68*loose)),("r","point",point)]


SHOTS.update(evidence=Evidence,approved=Approved)


# 两份纸上的字迹用相同的签名笔顺。受压时字脚发颤，换行时钢笔离纸。
class Statement(Bench):
    step = 0.038
    actor,seconds="peake",3.7
    eye,look=L(-.046,-.175,.478),L(.01,-.015,.033)
    eye_portrait=L(-.041,-.137,.926)
    blank=False
    windows=((.19,.99),(1.2,2.01),(2.31,3.21))
    def lean(self,t):
        return self.look_down(19 if not self.blank else 12,13)

    # 连笔 P / e / a / k / e，坐标以毫米计。
    strokes=(
        [(0,1),(3,21),(5,26),(8,25),(4,5),(3,-5)],
        [(0,18),(7,23),(14,24),(18,21),(18,17),(14,13),(6,12)],
        [(9,2),(15,5),(20,9),(20,12),(17,11),(14,7),(15,2),(18,1),(23,4),
         (27,10),(32,12),(34,9),(30,2),(26,1),(25,4),(27,9),(34,11),(32,2),
         (35,1),(40,5),(45,19),(45,23),(43,22),(40,15),(38,1),(40,5),(48,12),
         (41,6),(45,2),(48,1),(53,6),(57,11),(54,12),(51,9),(50,4),(53,1),
         (57,2),(65,7)]
    )

    def build(self):
        M=self.M
        self.blotter()
        self.part(box("backing",.351,.252,.012,M["cord"]),L(0,-.013,.007))
        self.base=L(0,-.013,.019)
        self.part(box("stock",.323,.226,.005,M["news"]),L(0,-.013,.013))
        if self.blank:
            self.part(sheet("empty",.321,.224,M["paper"]),self.base)
        else:
            self.page("record",print_on("account"),.321,.224,self.base)
        self.signatures=[]
        ink=material("Blue black",(.013,.029,.048,1),.6)
        for j,(a,b) in enumerate(self.windows):
            p=self.base+V(.043,.018-.0553*j,.00045) if not self.blank else self.base+V(.015,-.085,.00045)
            trace=[]
            for k,stroke in enumerate(self.strokes):
                for i,(x,y) in enumerate(stroke):
                    jitter=0 if self.blank else .91*math.sin(13*i+j*7+6*k)
                    pt=p+V((x+jitter)*(.00129+j*.00004),(y+.74*jitter)*(.001-j*.00004),0)
                    trace.append((pt,i==0))
            self.signatures.append(trace)
            for i,((start,_),(end,jump)) in enumerate(zip(trace,trace[1:])):
                if jump:
                    continue
                def write(t,start=start,end=end,i=i,n=len(trace)-1,a=a,b=b):
                    k=min(1,max(.0001,(t-a)/(b-a)*n-i))
                    return pose_m(start,UP.rotation_difference((end-start).normalized()),(1,1,(end-start).length*k))
                self.add(disk(.00066,1,ink,6),write)
        self.add(pen_mesh(M),self.pen)

    def pen(self,t):
        old=L(.139,-.086,.096)
        end=0
        for trace,(a,b) in zip(self.signatures,self.windows):
            if t<a:
                p=arc(old,trace[0][0],ease(t,end,a),.022 if end else .008)
                break
            if t<=b:
                f=(len(trace)-1)*(t-a)/(b-a)
                i=min(int(f),len(trace)-2)
                p=arc(trace[i][0],trace[i+1][0],f-i,.004 if trace[i+1][1] else 0)
                break
            old,end=trace[-1][0],b
        else:
            p=arc(old,L(.207,-.071,.069),ease(t,end,self.seconds),.026)
        shake=.85*math.sin(16*t) if self.blank else 3.2*math.sin(32*t)
        return pose_m(p,rot(UP,194+shake)@rot(FWD,48+shake))

    def hand(self,s,t):
        if s=="l":
            return self.press(s,L(-.206,-.125,.018)+tremor(t,.0006 if self.blank else .002))
        return self.pinch(s,self.pen(t)@V(-.039,0,.002))

    def grips(self,t):
        return [("r","pinch",1),("l","flat",1)]


class Signature(Statement):
    step=0
    seconds,blank=2.84,True
    windows=((.94,2.34),)
    eye,look=L(-.014,-.251,.408),L(.021,-.051,.025)


SHOTS.update(statement=Statement,signature=Signature)

