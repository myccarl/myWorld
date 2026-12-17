"""第 4 章 · 旧煤栈复验。道具和两侧的手都从同一个接触点计算。"""
import math
from math import cos, sin, pi
from hands_lib import GRIPS, UP, arc, bump, ease, material, mesh_obj, pose_m, rot
from hand_shots.common import FWD, RIGHT, L, V, box, lathe, sheet
from hand_shots.s02 import Town, put, combine, anchor, stick, disk, lettering, opposite, I
from hand_shots.s03 import Adjust, DESK, print_on
from hand_shots.s07 import Script, hoop, ink, well
from hand_shots.s09 import pen_mesh

SCENE = "s04_fix"
CLIP_PREFIX = "hands_quay_"
SHOTS = {}
GUEST = dict(DESK, guest=True)


def finishes(m):
    m.update(enamel=material("Bottle green enamel",(.024,.108,.099,1),.45,.17),
             rubber=material("Bitumen",(.019,.017,.013,1),.82),
             red=material("Signal braid",(.53,.052,.025,1),.64),
             gum=material("Seam wax",(.65,.317,.087,1),.59),
             brick=material("Brick",(.32,.095,.044,1),.98),
             ash=material("Dry residue",(.76,.71,.575,1),.94))


def slot(m):
    return combine([disk(.008,.005,m["brass"],14),
                    put(box("slot",.013,.002,.001,m["rubber"]),UP*.0045)],"Fastener")


def screw_grip(sh,s,p,angle):
    v=rot(UP,angle)@RIGHT
    return sh.at(s,p-v*.021+UP*.022,UP.cross(v),-v,"pinch@grip"),1


class Quay(Town):
    options=DESK
    step=.063
    eye,look=L(-.038,-.243,.485),L(0,-.044,.055)
    eye_portrait=L(-.048,-.238,1.14)
    side=L(-.49,-.021,.239),look

    def lean(self,t):
        return self.look_down(18+.81*sin(4*t),16)

    def pieces(self,name,bits,root=None):
        obj=combine(bits,name)
        if root is None:
            self.add(obj)
        else:
            self.part(obj,obj.location.copy(),obj.rotation_quaternion.copy(),root)


def lid(sh,fn):
    m=sh.M
    cover=sh.group("Lid",fn)
    bits=[box("Lid plate",.366,.197,.012,m["enamel"])]
    for d in (-1,1):
        bits.extend([put(box("Edge",.365,.006,.007,m["iron"]),V(0,d*.095,.011)),
                     put(box("Edge",.006,.189,.007,m["iron"]),V(d*.179,0,.011))])
        for h in (-1,1):
            if (d,h)!=(1,-1):
                bits.append(put(slot(m),V(.158*d,.078*h,.012),rot(UP,25*d*h)))
    sh.part(combine(bits,"Pressed lid"),V(0,0),root=cover)
    sh.page("Works",lettering("GREY  LOCK","#291e0d","#c49651"),.163,.057,UP*.0126,rot(UP,180 if sh.actor=="player" else 0),root=cover)
    return cover


def pit(sh,fn,loose=False,fixed=False):
    """共用盒体。两根线在修理前同走一道夹子，修理后分别靠两边的瓷座。"""
    m=sh.M
    case=sh.group("Case",fn)
    bits=[box("Base",.36,.19,.012,m["enamel"]),
          put(box("Stained back",.342,.17,.002,m["iron"]),UP*.012)]
    for d in (-1,1):
        bits.extend([put(box("Wall",.36,.008,.047,m["enamel"]),V(0,d*.091)),
                     put(box("Wall",.009,.182,.047,m["enamel"]),V(d*.176,0))])
        for h in (-1,1):
            p=V(.158*d,.078*h,.014)
            bits.extend([put(disk(.011,.033,m["enamel"]),p),put(disk(.005,.002,m["rubber"]),p+UP*.032)])
        x=.144*d
        bits.append(put(box("Porcelain",.027,.109,.009,m["paper"]),V(x,.002,.014)))
        for y in (.039,.013,-.041):
            bits.append(put(disk(.008,.013,m["copper"]),V(x,y,.021)))
        bits.append(put(slot(m),V(x,.039,.037)))
    bits.append(stick(V(-.145,.039,.031),V(.145,.039,.031),.011,m["rubber"],14))
    for x in (-.115,.115):
        bits.append(put(box("Clamp",.029,.026,.008,m["brass"]),V(x,.039,.037)))
    sh.part(combine(bits,"Fittings"),V(0,0),root=case)
    # 煤泥干后只在积水的边缘留两圈断续的白痕。
    vs,fs=[],[]
    for i in range(96):
        a=i*pi/48
        for r in (1,1.06+.022*sin(37*a)+.027*cos(16*a)):
            f=r+.045*sin(5*a)+.021*cos(23*a)
            vs.append(V(-.034+.093*cos(a)*f,-.015+.05*sin(a)*f,.0144))
        if i and i not in (31,59,61,73):
            j=2*i
            fs.append((j-2,j-1,j+1,j))
    sh.part(mesh_obj("Tide line",vs,fs,m["ash"]),V(0,0),root=case)
    dust=[]
    for i in range(48):
        a=i*pi/24
        f=1.09+.085*cos(i*27)
        dust.append(put(disk(.0014+.00082*sin(71*i),.0008,m["ash"],5),
                        V(-.034+.093*cos(a)*f,-.015+.05*sin(a)*f,.014)))
    sh.part(combine(dust,"Chalk"),dust[0].location.copy(),root=case)
    sh.page("Pump",lettering("PUMP"),.064,.023,V(-.096,.069,.016),root=case)
    sh.page("Bell",lettering("BELL"),.064,.023,V(.096,.069,.016),root=case)
    if not loose:
        y=-.041 if fixed else .015
        sh.part(disk(.0052,.288,m["red"],10),V(-.144,y,.028),rot(FWD,90),case)
        sh.part(slot(m),V(.143,y,.033),root=case)
        if fixed:
            sh.part(box("Tie",.024,.036,.007,m["canvas"]),V(.052,y,.031),root=case)
    return case


class Stain(Quay):
    seconds=2.19
    center=L(0,-.052)
    eye,look=L(-.074,-.134,.452),L(-.017,-.057,.029)
    eye_portrait=L(-.009,-.092,1.122)

    def build(self):
        finishes(self.M)
        pit(self,lambda t:anchor(self.center))

    def hand(self,s,t):
        if s=="l":return self.press(s,self.center+V(-.184,-.055,.046))
        k=ease(t,.173,1.836)
        a=3.38+2.704*k
        p=self.center+V(-.034+.093*cos(a),-.015+.05*sin(a),.02+.061*(1-ease(t,0,.29)+ease(t,1.85,2.18)))
        return self.point(s,p,.003)

    def grips(self,t):
        return [("r","point",1),("l","flat",1)]


class Wires(Stain):
    seconds=2.18
    eye,look=L(-.04,-.15,.42),L(.012,-.024,.036)
    eye_portrait=L(-.036,-.10,.987)

    def hand(self,s,t):
        if s=="l":return super().hand(s,t)
        p=self.center+V(-.083+.175*ease(t,.47,1.877),.039-.024*ease(t,.52,.953),
                        .041-.007*ease(t,.58,.97)+.039*(1-ease(t,0,.36)+ease(t,1.888,2.18)))
        return self.point(s,p,.004)


# 修理双方隔着接线盒。玩家从自己的右边退螺丝，男主从另一边解开布扎带。
FASTENER=L(.142,.014,.033)


def remove(t):
    k=ease(t,.082,.67)
    p=FASTENER+UP*(.012*k)
    return anchor(arc(p,L(.225,-.155,.145),ease(t,.683,1.234),.076),rot(UP,42-92*k))


class Separate(Quay):
    actor="hero"
    partnerTake="undo"
    seconds=3.36
    eye,look=L(.016,.095,.722),L(0,.012,.075)
    eye_portrait=L(.008,.082,1.235)
    step=.092
    side=L(.549,.045,.223),look

    @staticmethod
    def cable(t,x):
        up=sin(pi*ease(t,.751,2.1))
        return L(x,-.015+.056*ease(t,.851,2.015),.028+(.033-.019*(x/.144)**2)*up)

    @staticmethod
    def strap(t):
        k=ease(t,2.14,2.888)
        return L(-.232,-.146,.092).lerp(L(-.055,.041,.035),k)+UP*.056*sin(pi*k)

    def build(self):
        m=self.M
        finishes(m)
        pit(self,lambda t:anchor(L(0,0),rot(UP,180)),loose=True)
        for i in range(8):
            self.string("Braid",lambda t,i=i:self.cable(t,-.144+.036*i),
                        lambda t,i=i:self.cable(t,-.108+.036*i),.0052,m["red"])
        tie=self.group("Woven strap",lambda t:anchor(self.strap(t),rot(RIGHT,-62*(1-ease(t,2.14,2.888)))))
        self.part(box("Strap",.024,.037,.006,m["canvas"]),V(0,0,-.002),root=tie)
        for d in (-1,1):
            self.part(box("Fold",.023,.004,.015,m["canvas"]),V(0,.016*d,-.013),root=tie)
        self.part(disk(.004,.002,m["brass"]),V(0,.008,.004),root=tie)
        self.add(Adjust.screwdriver(self),lambda t:anchor(opposite(remove(t).translation)+UP*.005,
                                                        rot(UP,222-92*ease(t,.082,.67))))
        self.add(slot(m),lambda t:anchor(opposite(remove(t).translation),rot(UP,42-92*ease(t,.082,.67))))

    def hand(self,s,t):
        if s=="r":
            p=self.cable(t,.05)+UP*.004
            p+=V(.083,-.132,.141)*(1-ease(t,.178,.779)+ease(t,2.276,3.126))
        else:
            p=self.strap(t)+UP*.008+V(-.093,-.082,.073)*ease(t,2.942,3.36)
        return self.pinch(s,p)

    def grips(self,t):
        return [("r","pinch",.44+.56*ease(t,.15,.753)*(1-ease(t,2.16,2.581))),
                ("l","pinch",1-.86*ease(t,2.89,3.31))]


class Undo(Quay):
    eye,look=L(.446,-.004,.321),L(.142,-.047,.112)
    side=L(-.411,-.051,.275),look
    seconds=Separate.seconds
    step=.087

    def build(self):
        pass

    def hand(self,s,t):
        if s=="l":return None,0
        return screw_grip(self,s,remove(t)@V(0,0,.16),38-88*ease(t,.07,.68))

    def grips(self,t):
        return [("r","receiver",1)]


class Seal(Quay):
    actor="hero"
    seconds=3.46
    eye,look=L(.054,.245,.796),L(.077,-.055,.056)
    eye_portrait=L(.061,.528,1.69)
    side=L(-.611,-.041,.217),look
    step=.115

    def raise_box(self,t):
        return anchor(L(0,.087,.053*ease(t,1.196,1.767)-.018*ease(t,2.811,3.257)))

    def brick(self,t,i):
        k=ease(t,1.69,2.77)
        return L(.245-.319*k+.132*i,.087,.001)

    def wax(self,t):
        return L(.097-.122*ease(t,.272,1.157),-.038,.019+.014*(1-ease(t,.14,.44)))

    def build(self):
        m=self.M
        finishes(m)
        pit(self,self.raise_box,fixed=True)
        lid(self,lambda t:anchor(L(0,-.115),rot(UP,180)))
        for i in (0,1):
            self.add(box("Brick",.129,.164,.034,m["brick"]),lambda t,i=i:anchor(self.brick(t,i)))
        blue=material("Wax tin",(.018,.087,.434,1),.41,.2)
        self.part(disk(.043,.029,blue),L(-.253,-.099))
        self.part(disk(.038,.003,m["gum"]),L(-.253,-.099,.028))
        self.part(box("Wax",.27,.009,.004,m["gum"]),L(-.037,-.038,.014))
        self.add(disk(.012,.008,m["gum"],12),lambda t:anchor(self.wax(t)))

    def hand(self,s,t):
        if s=="l":
            p=self.raise_box(t)@V(-.168,-.034,.036)
            return self.at(s,p+V(-.071,-.041,.106)*(1-ease(t,.58,1.2)+ease(t,3.214,3.46)),
                           V(.19,1),V(1,-.28,-.43),"pinch@cup"),1
        p=self.wax(t)+UP*.011
        p+=V(.02,-.029,.077)*(1-ease(t,0,.231))
        end=self.brick(t,0)+V(.191,-.081,.024)
        p=arc(p,end,ease(t,1.196,1.704),.114)
        p+=V(.117,-.117,.05)*ease(t,2.75,3.311)
        return self.at(s,p,V(-.23,1,-.28),V(-1,-.27,-.23),"tip@point"),1

    def grips(self,t):
        return [("r","point",1),("l","cup",1)]


class CloseBox(Quay):
    seconds=2.84
    eye,look=L(-.013,.418,.495),L(.03,-.076,.164)
    eye_portrait=L(.022,.588,1.194)
    side=L(-.51,-.015,.264),look
    step=.083

    def path(self,t):
        k=ease(t,0,1.129)
        return anchor(L(.0,-.052,.082+.076*(1-k)),rot(RIGHT,24*(1-k)))

    def angle(self,t):
        return 61*(ease(t,1.352,1.855)+ease(t,2.195,2.64))

    def driver(self,t):
        a=self.angle(t)
        p=L(.158,-.13,.107-.008*a/122)
        p=arc(L(.235,-.151,.179),p,ease(t,.482,1.28),.061)
        return anchor(p,rot(UP,25+a))

    def build(self):
        m=self.M
        finishes(m)
        for i in range(2):
            self.part(box("Brick",.135,.162,.035,m["brick"]),L(.092*(2*i-1),-.052))
        pit(self,lambda t:anchor(L(0,-.052,.035)),fixed=True)
        self.lid=lid(self,self.path)
        self.part(box("Gasket",.354,.006,.003,m["gum"]),V(0,-.094,0),root=self.lid)
        self.add(slot(m),lambda t: self.path(t)@anchor(V(.158,-.078,.02-.008*self.angle(t)/122),rot(UP,25+self.angle(t))))
        self.add(Adjust.screwdriver(self),self.driver)

    def hand(self,s,t):
        if s=="l":
            p=self.path(t)@V(-.166,-.044,.011)
            return self.at(s,p,V(.32,1,-.21),V(1,-.3,-.48),"pinch@cup"),1
        return screw_grip(self,s,self.driver(t)@V(0,0,.153),self.angle(t)-61*ease(t,1.879,2.187)-26)

    def grips(self,t):
        return [("l","cup",1),("r","receiver",1-.52*bump(t,1.851,1.966,2.046,2.187))]


SHOTS.update(stain=Stain,wires=Wires,separate=Separate,undo=Undo,seal=Seal,closeBox=CloseBox)

def watch(sh,p):
    m=sh.M
    bits=[put(disk(.053,.014,m["brass"],40),p),put(disk(.047,.003,m["paper"],40),p+UP*.014),
          put(hoop(.046,.002,m["copper"],32),p+UP*.016),
          put(hoop(.011,.002,m["brass"],18),p+V(0,.063,.007)),
          put(box("Winder",.014,.009,.009,m["brass"]),p+V(0,.052,.003))]
    for j in range(24):
        q=rot(UP,15*j)
        bits.append(put(box("Mark",.0018,.003 if j%2 else .006,.001,m["ink"]),p+q@V(0,.039,.017),q))
    for angle,length in [(-65,.023),(-60,.034)]:
        q=rot(UP,angle)
        bits.append(put(box("Hand",.003,length,.001,m["ink"]),p+q@V(0,length/2,.018),q))
    sh.add(combine(bits,"Pocket watch"))
    sh.add(box("Seconds",.0018,.04,.0012,m["red"]),
           lambda t:anchor(p+rot(UP,71-6*t)@V(0,.014,.021),rot(UP,71-6*t)))


class Dip(Script):
    actor="peake"
    options=GUEST
    seconds=5.13
    step=.046
    eye,look=L(.301,.421,.509),L(-.014,-.032,.073)
    eye_portrait=L(.509,.935,.957)
    side=L(-.56,-.02,.216),look
    start=L(.234,-.113,.113)
    end=L(.237,-.119,.061)
    steady=False
    sheet_at=L(.09,-.058,.014)

    def stock(self):
        m=self.M
        finishes(m)
        ink(self)
        # 40 个小格，五小格一大格。旧盒掉一个大格，修好后只颤一下。
        c=L(-.158,.032)
        q=rot(RIGHT,21)
        face=c+UP*.064
        self.part(box("Casing",.226,.19,.037,m["enamel"],-.037),face,q)
        self.part(box("Brass",.214,.18,.004,m["brass"]),face,q)
        self.page("Gauge",print_on("volts"),.201,.169,face+q@V(0,0,.005),q)
        self.part(box("Base",.229,.173,.013,m["wood"]),c)
        for x in (-.092,.092):
            self.part(box("Leg",.019,.025,.045,m["iron"]),c+V(x,.053,.013))
        def pointer(t):
            d=t-.621
            f=(0 if self.steady else 13.5)*ease(t,.309,.621)
            if d>0:f+=(.91 if self.steady else 3.8)*sin(d*31)*math.exp(-5*d)
            return anchor(face+q@V(0,-.056,.009),q@rot(UP,f))
        g=self.group("Needle",pointer)
        self.part(box("Needle",.0031,.135,.002,m["red"]),V(0,.053),root=g)
        self.part(disk(.009,.005,m["brass"]),V(0,0),root=g)
        watch(self,L(-.143,-.137))
        p=self.sheet_at
        self.part(box("Folio",.266,.206,.006,m["cord"]),p-UP*.014)
        if self.steady:
            for i in range(18):
                self.part(box("Slip",.236,.151,.00057,m["canvas" if i%2 else "news"]),
                          p+V(.017*sin(i*1.94),.01+.004*i,-.013+i*.00065),rot(UP,2*cos(i)))
        self.part(box("Paper",.256,.191,.004,m["news"]),p-UP*.004)
        self.page("Record",print_on("restored" if self.steady else "inspection"),.255,.19,p)
        well(self,L(.264,.014))

    def lines(self):
        path=[(0,1),(4,18),(14,26),(21,26),(17,19),(4,9),(-2,-6),(3,-3),(18,11),
              (19,3),(29,10),(33,7),(28,1),(37,10),(40,23),(44,24),(36,0),(46,8),
              (38,5),(48,0),(53,8),(58,9),(56,1),(62,3),(65,8)]
        return [([self.sheet_at+V(-.031+x*.0016,-.061+y*.001,.00072) for x,y in path],2.467,4.427)]

    def hand(self,s,t):
        if s=="l":return self.press(s,L(-.237,-.156,.002))
        return self.pinch(s,self.pen(t)@V(-.039,0,.002))


class Steady(Dip):
    seconds=5.56
    steady=True

    def lines(self):
        path=[(0,8),(5,12),(3,0),(8,3),(15,9),(14,12),(10,10),(15,2),(10,0),(8,3),
              (15,9),(19,1),(21,1),(27,10),(32,12),(33,8),(29,0),(25,1),(27,10),
              (39,11),(44,12),(44,8),(40,0),(37,2),(39,11)]
        return [([self.sheet_at+V(.027+x*.0012,.006+y*.001-j*.0356,.00072) for x,y in path],
                 1.49+1.184*j,2.25+1.184*j) for j in range(3)]


SHOTS.update(meterDip=Dip,steady=Steady)

def carbon(sh,root):
    """毛边在网格上，翻到背面也有蓝纸。"""
    blue=material("Faded edges",(.44,.596,.688,1),.85)
    sh.part(box("Stock",.22,.13,.0014,blue,-.0015),V(0,0),root=root)
    sh.page("BlueCopy",print_on("payCopy"),.221,.131,V(0,0),root=root)
    fibers=[]
    for d in (-1,1):
        for f in (-1,1):
            for i in range(13):
                p=V((.109-.00123*i)*d,.064*f,.00016)
                fibers.append(stick(p,p+V(.002*d,.0026*f*(1+.69*sin(41*i)),.0003),.00042,blue,4))
                p=V(.109*d,(.064-.0012*i)*f,.00017)
                fibers.append(stick(p,p+V(.0028*d*(1+.77*cos(i*67)),.001*f,.0002),.00046,blue,4))
    tuft=combine(fibers,"Frayed corners")
    sh.part(tuft,tuft.location.copy(),tuft.rotation_quaternion.copy(),root)


class Blue(Quay):
    actor="hero"
    body=True
    seconds=3.37
    step=0
    variants=[dict(node="out",kind="matchInk")]
    nodes=["fix4","out"]
    eye,look=L(-.066,.304,.265),L(-.017,-.179,.197)
    eye_portrait=L(-.026,.592,.339)
    side=L(-.437,.121,.386),look

    def lean(self,t):
        return self.look_down(3.1,13)

    def slip(self,t):
        up=ease(t,.17,1.08)
        turn=ease(t,.924,2.52)
        p=L(-.077,-.46,.191).lerp(L(-.046,-.257,.254),up).lerp(L(.001,-.125,.174),turn)
        return anchor(p,rot(RIGHT,-36*(1-up))@rot(FWD,-90+92*turn+sin(8*t))@
                      rot(RIGHT,-90-8*turn)@rot(UP,180))

    def build(self):
        self.stock=self.group("Counterfoil",None)
        carbon(self,self.stock)

    def bind_props(self):
        # Constrain the worn corner to the actual finger pads after IK,
        # including the first few frames when the elbow is at its limit.
        def pinned(f,t):
            m=self.slip(t)
            row=self.a.evaluate(f,["index_03_r","thumb_03_r"])
            p=row["index_03_r"].translation.lerp(row["thumb_03_r"].translation,.5)
            m.translation+=p-m@V(-.088,.041,0)
            return m
        yield self.stock,[pinned(f,t) for f,t in self.stage.times()]

    def hand(self,s,t):
        if s=="r":
            p=self.slip(t)@V(-.097,.047,0)
            return self.at(s,p,V(-.76,.81,.21),V(-.06,.08,-1),"pinch@pinch"),1
        p=self.slip(t)@V(.097,-.044,.002)
        p=arc(L(-.19,-.307,.125),p,ease(t,.868,2.25),.056)
        return self.at(s,p,V(.39,1,.14),V(.83,-.27,.45),"pinch@pinch"),1

    def grips(self,t):
        return [("r","pinch",1),("l","pinch",ease(t,1.56,2.31))]


class MatchInk(Script):
    actor="elsie"
    options=GUEST
    seconds=5.81
    nodes=["out"]
    eye,look=L(.001,-.158,.623),L(0,-.021,.019)
    eye_portrait=L(.004,-.128,1.421)
    side=L(-.542,-.016,.246),look
    start=L(-.031,-.072,.053)
    end=L(.222,-.099,.062)
    step=.112
    paper=L(.123,-.042,.006)

    def stock(self):
        ink(self)
        self.part(box("Counter",.521,.252,.005,self.M["canvas"]),L(0,-.043))
        carbon(self,self.group("Preserved slip",lambda t:anchor(L(-.119,-.036,.007),rot(UP,5))))
        well(self,L(.264,.085))
        self.page("Handwriting",print_on("inkTest"),.219,.187,self.paper)

    def lines(self):
        v=[(0,4),(-4,11),(0,15),(9,14),(14,9),(20,-2),(24,1),(32,13),(41,19),(45,17),
           (47,14),(40,9),(36,12)]
        return [([self.paper+V(-.015+x*.0016,-.041*(i-1)-.027+y*.00138,.0008) for x,y in v],
                 1.042+1.516*i,1.863+1.516*i) for i in range(3)]

    def tip(self,t):
        # 每次照着旧签名重写一笔，再移回去核对，不在蓝联上添字。
        for j in (0,1):
            a=1.863+j*1.516
            if a<t<a+.695:
                mark=L(-.064,-.074,.039)
                if t<a+.36:return arc(self.tracks_ink[j][0][-1],mark,ease(t,a,a+.36),.047)
                return arc(mark,self.tracks_ink[j+1][0][0],ease(t,a+.36,a+.695),.038)
        return super().tip(t)

    def hand(self,s,t):
        if s=="l":return self.press(s,L(-.213,-.11,.007))
        return super().hand(s,t)


class Vale(Quay):
    seconds=5.72
    eye,look=L(-.026,-.175,.522),L(.012,-.037,.041)
    eye_portrait=L(-.023,-.142,1.157)

    def paper(self,t):
        k=ease(t,.127,2.115)
        lift=ease(t,3.737,4.78)
        p=L(-.166,-.05,.006).lerp(L(.032,-.023,.008),k)
        return anchor(p+UP*(.062*lift+.031*sin(k*pi)),rot(UP,-6+7*k)@rot(RIGHT,16*lift))

    def build(self):
        self.page("Reply",print_on("reply"),.283,.182,V(0,0),root=self.group("Letter",self.paper))
        self.part(box("Envelope",.298,.199,.004,self.M["news"]),L(-.29,-.05))
        self.part(box("Face",.291,.195,.003,self.M["paper"]),L(-.292,-.05,.007))
        self.part(disk(.023,.003,material("Red wax",(.294,.02,.014,1),.51)),L(-.233,-.05,.01))
        self.part(pen_mesh(self.M),L(.295,.072,.006),rot(UP,82))

    def hand(self,s,t):
        if s=="l":
            p=self.paper(t)@V(-.127,-.072,.003)
            return self.pinch(s,L(-.228,-.118,.014).lerp(p,ease(t,1.859,2.737)))
        p=self.paper(t)@V(.134,-.047,.001)
        return self.pinch(s,p)

    def grips(self,t):
        return [("r","pinch",1),("l","flat",1-ease(t,1.87,2.441)),("l","pinch",ease(t,1.89,2.601))]


SHOTS.update(blue=Blue,matchInk=MatchInk,vale=Vale)

FREE=dict(keepPose=True,customSet=True,clearRadius=1.86)


def hold_driver(sh,pose,height,weight=1):
    q=pose.to_quaternion()
    return sh.at("r",pose@V(-.023,-.003,height+.022),q@V(-.36,1),q@V(-1,-.36),"pinch@grip"),weight


class Tool(Quay):
    options=FREE
    body=True
    seconds=2.19
    step=0
    eye,look=L(-.281,.123,.241),L(.142,-.169,.101)
    eye_portrait=L(-.491,.374,.311)
    side=L(.638,-.2,.219),look

    def lean(self,t):
        return self.look_down(4,17)

    def path(self,t):
        k=ease(t,.421,1.79)
        return anchor(L(.161,-.203,.002).lerp(L(.105,-.099,.062),k),rot(FWD,-24+49*k))

    def build(self):
        self.add(Adjust.screwdriver(self),self.path)

    def hand(self,s,t):
        if s=="l":return None,0
        return hold_driver(self,self.path(t),.149)

    def grips(self,t):
        return [("r","receiver",.89+.11*ease(t,.18,.51))]


class PutTool(Quay):
    options=FREE
    actor="hero"
    partnerTake="passDriver"
    seconds=3.67
    step=.076
    eye,look=L(.664,.207,.185),L(.081,-.129,.076)
    eye_portrait=L(1.441,.248,.251)
    side=L(.55,-.318,.086),look

    def lean(self,t):
        return self.look_down(5,16)

    @staticmethod
    def path(t):
        pick=ease(t,.03,.69)
        wipe=ease(t,1.098,1.732)
        return_to_side=ease(t,2.411,2.912)
        away=ease(t,2.872,3.407)
        p=L(-.068,.085,.064).lerp(L(.024,0,.057),pick)
        p=arc(p,L(.157,-.324,-.076),wipe,.052)
        p.x-=.092*sin(pi*ease(t,1.732,2.423))
        p.z+=.038*sin(2*pi*ease(t,1.732,2.423))
        p=p.lerp(L(.165,-.318,-.104),return_to_side)
        p=p.lerp(L(.113,-.394,-.242),away)
        return anchor(p,rot(RIGHT,-6*pick-19*wipe+16*away)@rot(FWD,16-26*wipe+16*away))

    def build(self):
        self.add(Adjust.screwdriver(self),self.path)

    def hand(self,s,t):
        if s=="l":return None,0
        reach=1-ease(t,0,.627)
        release=ease(t,3.209,3.647)
        p=self.path(t)
        p.translation+=V(.168,-.212,-.096)*reach+V(.117,.102,.056)*release
        return hold_driver(self,p,.154)

    def grips(self,t):
        return [("r","receiver",ease(t,.37,.784)*(1-ease(t,3.184,3.57)))]


GRIPS["shaft"]=dict(index=(51,60,37),middle=(54,62,38),ring=(48,60,38),
                    pinky=(41,51,34),thumb=(32,33,23))


class PassDriver(Quay):
    options=FREE
    seconds=PutTool.seconds
    step=.08
    eye,look=L(-.539,.081,.207),L(.023,-.053,.093)
    side=L(.52,.172,.12),look

    def build(self):
        pass

    def hand(self,s,t):
        if s=="l":return None,0
        path=PutTool.path(min(t,1.098))
        p=opposite(path@V(.033,.003,.064))
        return self.at(s,arc(p,L(.172,-.262,-.143),ease(t,.999,1.711),.015),
                       V(-.34,1),V(-1,-.34),"pinch@grip"),1

    def grips(self,t):
        return [("r","shaft",1-.85*ease(t,.943,1.237))]


SHOTS.update(tool=Tool,putTool=PutTool,passDriver=PassDriver)

def stove(sh):
    """后屋的铁炉、炉条和墙裙。橙色只在炉条间露出来。"""
    m=sh.M
    wall=material("Plaster",(.177,.159,.124,1),.98)
    glow=material("Coals",(.94,.202,.019,1),.72)
    node=glow.node_tree.nodes.get("Principled BSDF")
    node.inputs["Emission Color"].default_value=(1,.086,.009,1)
    node.inputs["Emission Strength"].default_value=1.6
    p=L(.495,-.596,-.299)
    bits=[put(box("Wall",7.5,.05,3.8,wall),p+V(0,-.485,-.8)),
          put(box("Rail",7.5,.07,.081,m["wood"]),p+V(0,-.44,.274)),
          put(lathe("Stove",[(.16,0),(.188,.04),(.168,.065),(.168,.418),
                              (.189,.435),(.192,.455),(.1,.49)],24,m["rubber"]),p),
          put(disk(.053,.972,m["iron"]),p+UP*.453),
          put(box("Grate",.167,.015,.124,glow),p+V(0,.171,.235))]
    for j in range(7):
        bits.append(put(box("Bar",.012,.025,.165,m["iron"]),p+V(.026*(j-3),.187,.215)))
    sh.pieces("Small stove",bits)


def whisky_bottle(sh,fn):
    m=sh.M
    green=material("Green glass",(.031,.055,.024,1),.19,.09)
    bottle=sh.group("Bottle",fn)
    parts=[lathe("Bottle glass",[(.039,.0),(.046,.009),(.045,.108),(.043,.117),(.018,.138),
                  (.016,.151),(.015,.206),(.018,.21),(.018,.218),(.012,.22),
                  (.011,.218),(.011,.176)],30,green,cap=False),
           put(disk(.0456,.065,m["paper"],30),UP*.041),
           put(disk(.046,.003,m["copper"],30),UP*.045),
           put(disk(.046,.003,m["copper"],30),UP*.101),
           put(disk(.011,.002,m["rubber"]),UP*.182)]
    sh.part(combine(parts,"Whisky bottle"),V(0,0),root=bottle)
    sh.page("Brand",lettering("WHISKY","#342613","#d3b878"),.061,.037,V(0,.046,.073),
            rot(RIGHT,-90)@rot(UP,180),bottle)


def tumbler(sh,name,fn,level):
    m=sh.M
    body=sh.group(name,fn)
    ware=lathe("Stoneware",[(.03,0),(.035,.006),(.041,.081),(.04,.085),
                            (.037,.085),(.036,.081),(.03,.009)],28,m["china"],False)
    bits=[ware,put(disk(.031,.005,m["china"]),UP*.005),
          put(hoop(.04,.0018,m["enamel"],28),UP*.081),
          put(hoop(.039,.0013,m["enamel"],28),UP*.069)]
    sh.part(combine(bits,name+" cup"),V(0,0),root=body)
    def drink(t):
        h=level(t)
        # 酒面始终水平。杯子倾斜时，低侧先碰到杯沿。
        cup=fn(t)
        tilt=cup.to_quaternion().angle
        z=.011+.069*h
        r=.03+.006*h
        if tilt>.001:
            z=min(z,.084-.036*math.tan(min(tilt,1.08)))
            r*=max(.002,1-ease(tilt,.75,1.25))
        return pose_m(cup@V(0,0,z),I,(r/max(.52,cos(tilt)),r,.0015))
    sh.add(disk(1,1,m["amber"],26),drink)


def pour(sh,source,target,first,last):
    # 从开口的低点落向杯中或瓶口，起止各用 3 帧收细。
    def ribbon(t):
        a,b=source(t),target(t)
        k=ease(t,first,first+.097)*(1-ease(t,last-.096,last))
        length=max(.00001,(a-b).length)
        direction=UP.rotation_difference((b-a).normalized()) if length>.00001 else I
        return pose_m(a,direction,(.00001+k,.00001+k,.00001+length*k))
    sh.add(disk(.0036,1,sh.M["amber"],9),ribbon)


class Whisky(Quay):
    actor="lawson"
    options=GUEST
    seconds=5.28
    eye,look=L(-.136,.518,.316),L(.053,-.04,.114)
    eye_portrait=L(-.097,1.053,.581)
    side=L(-.534,.04,.235),look
    bottle=L(.147,-.026)
    own=L(-.139,-.086)
    guest=L(-.025,.059)
    step=.077

    def stock(self):
        finishes(self.M)
        self.M.update(china=material("Glazed cream",(.733,.63,.443,1),.33),
                      amber=material("Amber",(.444,.105,.009,1),.176))
        stove(self)
        self.part(disk(.012,.034,self.M["cord"],10),L(.209,.082,.012),rot(FWD,90))

    def slide(self,t):
        k=ease(t,.683,2.626)
        return L(-.024,-.089).lerp(self.guest,k)

    def build(self):
        self.stock()
        whisky_bottle(self,lambda t:anchor(self.bottle))
        tumbler(self,"Offered",lambda t:anchor(self.slide(t)),lambda t:.63)
        tumbler(self,"Lawson",lambda t:anchor(self.own),lambda t:.61)

    def hand(self,s,t):
        if s=="l":return self.press(s,L(-.247,-.132))
        p=self.slide(t)+V(.009,-.043,.044)
        p+=V(.047,-.134,.063)*(1-ease(t,.08,.677)+ease(t,2.716,3.98))
        return self.at(s,p,V(-.47,1,-.36),V(-.12,-.36,-1),"tip@flat"),1

    def grips(self,t):
        return [("r","flat",1),("l","flat",1)]


class Refill(Whisky):
    seconds=2.77
    eye,look=L(.022,.427,.394),L(-.017,-.052,.129)
    eye_portrait=L(-.023,.97,.514)

    def tilt(self,t):
        f=ease(t,.18,1.042)*(1-ease(t,1.894,2.614))
        q=rot(FWD,-107*f)
        spout=self.bottle+UP*.22
        lip=arc(spout,self.own+V(.003,0,.172),f,.068)
        return anchor(lip-q@(UP*.22),q)

    def build(self):
        self.stock()
        whisky_bottle(self,self.tilt)
        fill=lambda t:.08+.596*ease(t,1.016,1.94)
        tumbler(self,"Lawson",lambda t:anchor(self.own),fill)
        pour(self,lambda t:self.tilt(t)@V(-.011,0,.218),lambda t:self.own+UP*(.012+.069*fill(t)),.973,1.974)

    def hand(self,s,t):
        if s=="l":return self.press(s,L(-.256,-.086))
        grip=self.tilt(t)
        f=ease(t,.18,1.042)*(1-ease(t,1.894,2.614))
        q=rot(FWD,-101*f)
        return self.at(s,grip@V(-.019,-.002,.198),q@V(-.36,1),q@V(-1,-.36),"pinch@grip"),1

    def grips(self,t):
        return [("r","receiver",1),("l","flat",1)]


class ReturnDrink(Whisky):
    own=L(-.273,-.041)
    seconds=3.12
    step=.116
    eye,look=L(.196,.477,.438),L(.021,-.015,.192)
    eye_portrait=L(.317,1.098,.593)
    side=L(-.539,.069,.254),look

    def tilt(self,t):
        k=ease(t,.312,1.247)*(1-ease(t,1.981,2.891))
        angle=104*ease(t,.748,1.388)*(1-ease(t,1.916,2.426))
        q=rot(FWD,angle)
        p=arc(self.guest+V(.039,0,.085),self.bottle+UP*.256,k,.093)
        p.x-=.081*sin(pi*k)
        return anchor(p-q@V(.039,0,.085),q)

    def build(self):
        self.stock()
        tumbler(self,"Returned",self.tilt,lambda t:.63*(1-ease(t,1.12,1.985)))
        whisky_bottle(self,lambda t:anchor(self.bottle))
        tumbler(self,"Lawson",lambda t:anchor(self.own),lambda t:.024)
        pour(self,lambda t:self.tilt(t)@V(.039,0,.085),lambda t:self.bottle+UP*.214,1.092,2.062)

    def hand(self,s,t):
        if s=="r":
            return self.at(s,self.bottle+V(.052,-.006,.086),V(-.21,1),V(-1,-.21)),1
        g=self.tilt(t)
        q=rot(FWD,52*ease(t,.77,1.33)*(1-ease(t,1.937,2.419)))
        p=g@V(-.039,-.004,.044)
        return self.at(s,p,q@V(.17,1),q@V(1,-.17)),1

    def grips(self,t):
        return [(s,"cup",.92) for s in "lr"]


SHOTS.update(whisky=Whisky,refill=Refill,returnDrink=ReturnDrink)
