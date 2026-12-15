"""听证会。span 沿用舞台秒数，双人戏共用同一条道具轨迹。"""
import math
from math import sin, cos, pi

from hands_lib import GRIPS, UP, arc, ease, material, mesh_obj, pose_m, rot
from hand_shots.s03 import Statement as BenchStatement
from hand_shots.common import FWD, RIGHT, L, V, box, lathe
from hand_shots.s02 import Town, put, combine, anchor, stick, disk, lettering, opposite, I
from hand_shots.s09 import pen_mesh

SCENE = "s07_station"
CLIP_PREFIX = "hands_hearing_"
SHOTS = {}

# 细长的听筒竖握。无名指和小指少收一节，拇指留在掌侧。
GRIPS["receiver"]=dict(index=(35,56,41),middle=(39,61,42),ring=(32,55,32),
                       pinky=(25,46,26),thumb=(48,45,21))


def cut(start, end, **kwargs):
    return dict(keepPose=True, span=[start, end], **kwargs)


class Hearing(Town):
    step = .052
    eye, look = L(-.24, -.25, .48), L(0, -.048, .036)

    def lean(self, t):
        return self.look_down(16+.64*sin(t*4), 14)

    def build(self):
        pass

    def bundle(self, name, pieces):
        self.add(combine(pieces, name))


def pouch(M, black=False, piled=False):
    """布袋横截面沿长轴收紧，袋口起褶。老袋留着长短不一的两股黑鞋带。"""
    verts, faces = [], []
    rings = [(-.112,.3),(-.103,.8),(-.079,.98),(.012,1),(.055,.91),(.077,.39),(.09,.54),(.111,.79)]
    for j,(x,r) in enumerate(rings):
        for i in range(12):
            a = i*pi/6
            f = r*(1+.19*sin(4*a+j*.25) if j>=4 else 1+.038*cos(3*a+j))
            verts.append(V(x+.004*sin(a*3), .063*cos(a)*f, .033*sin(a)*f))
            k = j*12+i
            n = j*12+(i+1)%12
            if j:
                faces.append((k-12,n-12,n,k))
    faces.extend([tuple(reversed(range(12))),tuple(range(84,96))])
    tie = M["lace" if black else "cord"]
    bits = [mesh_obj("Wage bag",verts,faces,M["sack"]),
            put(disk(.021,.012,tie,12),V(.071,0),rot(FWD,90))]
    for poly in bits[0].data.polygons:
        poly.use_smooth=True
    if piled:
        return combine(bits,"Stacked")
    bits[-1].scale.x = .86
    bits[-1].scale.y = 1.4
    for d in (-1,1):
        ps = [V(.077,0,.017),V(.068,.021*d,.025),V(.045,.039*d,.028),V(.023,.043*d,.025)]
        if black:
            ps += [V(.006,.057*d,.014),V(-.009,.067*d,-.006),V(-.026,.067*d,-.022)]
        bits += [stick(a,b,.0038 if black else .002,tie) for a,b in zip(ps,ps[1:])]
    return combine(bits,"Packet")


def sacks(sh):
    sh.M["lace"] = material("Shoe lace", (.008,.006,.005,1),.93)
    sh.M["sack"] = material("Flax", (.57,.34,.15,1),.98)


def stack(sh, n, x, y, cols=2, rows=2):
    pieces = []
    for i in range(n):
        level = i//(cols*rows)
        pieces.append(put(pouch(sh.M,piled=True),L(x+.226*(i%cols)+.006*sin(i),y+.133*(i//cols%rows),
                                        .034+level*.064),rot(UP,5*cos(i*7))))
    sh.bundle("Pay packets",pieces)


class Packets(Hearing):
    actor = "elsie"
    seconds = 2.46
    options = cut(0,2.46)
    eye,look = L(-.046,.538,.471), L(-.006,-.079,.077)
    eye_portrait=L(-.04,1.176,.717)
    side=L(.343,.35,.184),look

    def path(self,t):
        k = ease(t,.15,1.22)
        p = L(.061,-.137,.14).lerp(L(.051,-.063,.033),k)
        p.x -= .138*ease(t,1.26,1.94)
        return anchor(p,rot(UP,8-11*k))

    def build(self):
        sacks(self)
        stack(self,26,-.676,-.112,2,5)
        self.add(pouch(self.M, True), self.path)
        self.part(box("Battery foot",.32,.29,.238,self.M["wood"]),L(.423,-.01))
        for x in (.32,.52):
            self.part(box("Iron strap",.035,.297,.243,self.M["iron"]),L(x,-.01))

    def hand(self,s,t):
        d = 1 if s=="r" else -1
        k = ease(t,1.91,2.46)
        p = self.path(t)@V(.094*d,0,.005)+V(.086*k*d,-.062*k,.092*k)
        return self.at(s,p,V(-.18*d,1,-.28),V(-d,-.04,-.15),"pinch@cup"),1

    def grips(self,t):
        return [(s,"cup",1-.8*ease(t,1.88,2.25)) for s in "lr"]


class Signal(Hearing):
    actor = "player"
    seconds = .9
    options = cut(0,.89)
    eye,look = L(-.31,-.302,.342), L(.043,-.063,.153)

    side = L(-.45,-.03,.22),look

    def lever(self,t):
        return anchor(L(.064,-.048,.136),rot(RIGHT,38-76*ease(t,.18,.646)))

    def build(self):
        m=self.M
        bits=[put(box("Cell",.432,.291,.13,m["wood"]),L(.03,-.02))]
        for d in (-1,1):
            bits += [put(box("strap",.037,.298,.137,m["iron"]),L(.03+d*.154,-.02)),
                     put(disk(.016,.041,m["brass"]),L(.03+d*.154,.044,.136))]
            x=.064+.027*d
            bits += [put(box("spring",.009,.039,.037,m["copper"]),L(x,.003,.13)),
                     put(disk(.008,.015,m["brass"]),L(x,-.081,.13))]
        self.bundle("Cell",bits)
        self.page("Cell_plate", lettering("CELL  12"),.115,.043,L(-.04,-.132,.131))
        self.add(combine([disk(.01,.123,m["copper"]),
                          stick(V(-.048,0,.119),V(.048,0,.119),.015,m["dark"],16)],"Contact"),self.lever)

    def hand(self,s,t):
        if s=="l":return None,0
        p=self.lever(t)@V(0,0,.119)+UP*(-.001+.06*ease(t,.69,.91))
        return self.at(s,p,V(-.09,1,-.27),-UP,"pinch@grip"),1

    def grips(self,t):
        return [("r","grip",1-.86*ease(t,.61,.89))]


SHOTS.update(packets=Packets, signal=Signal)


class Phone(Hearing):
    """听筒从挂叉提起，先等对手扣紧下半截，再撤走上手。"""
    actor = "hero"
    seconds = 2.89
    arm = "r"
    right = False
    options = cut(0,2.89,peer="receive")
    look = L(.021,0,.254)
    eye = L(-.635,.112,.433)
    eye_portrait=L(-1.233,.134,.665)
    side = L(.086,.598,.33),look

    @classmethod
    def path(cls,t):
        d = 1 if cls.arm=="r" else -1
        lift,send,take = ease(t,.69,1.02),ease(t,.96,1.84),ease(t,2.19,2.87)
        x = -.116 if cls.right else -.024
        p = L(.092*d,-.121,.169+.105*lift)
        p = p.lerp(L(x,0,.24),send).lerp(L(x-.055,.147,.329),take)
        return anchor(p,rot(RIGHT,-11*sin(send*pi)+14*take))

    def build(self):
        m=self.M
        ebony = material("Ebonite",(.014,.012,.013,1),.26)
        d=1 if self.arm=="r" else -1
        bits=[lathe("Handle",[(.024,-.122),(.015,-.096),(.015,0),(.015,.096),(.024,.122)],18,ebony)]
        for sign in (-1,1):
            bits.append(put(lathe("Cap",[(.023,.102),(.037,.116),(.044,.124),(.044,.148),(.031,.155)],18,ebony),
                            V(0,0),rot(RIGHT,0 if sign==1 else 180)))
            bits.append(put(disk(.033,.009,m["brass"]),V(0,0,.11*sign-.004)))
        self.add(combine(bits,"Receiver"),self.path)
        base=L(.092*d+.189,-.121)
        bits=[put(lathe("Candlestick",[(.108,0),(.105,.019),(.057,.048),(.032,.075),(.027,.271),(.039,.291)],24,ebony),base),
              put(lathe("Horn",[(.027,0),(.031,.055),(.066,.099),(.083,.11),(.086,.119)],20,ebony),
                  base+UP*.287,rot(RIGHT,56)),
              stick(base+UP*.25,base+V(-.133,0,.25),.009,m["brass"])]
        for sign in (-1,1):
            a=base+V(-.133,0,.25)
            b=base+V(-.18,.026*sign,.278)
            bits += [stick(a,b,.006,m["brass"]),stick(b,b-RIGHT*.029,.006,m["brass"])]
        for z in (.063,.23,.282):
            bits += [put(disk(.041,.012,m["brass"]),base+UP*z)]
        self.bundle("Stand",bits)
        def cord(t,k):
            a=self.path(t)@V(0,0,-.154)
            b=base+V(-.064,.041,.016)
            return a.lerp(b,k*k)+V(.042*sin(pi*k),.096*sin(pi*k),0)-UP*(a.z-b.z)*2*k*(1-k)
        for j in range(7):
            self.string("Flex",lambda t,j=j:cord(t,j/7),lambda t,j=j:cord(t,(j+1)/7),.0037,ebony)

    def hand(self,s,t):
        if s!=self.arm:
            if self.arm=="l":return None,0
            p=L(-.074,-.197,.141).lerp(L(-.27,-.23,-.172),ease(t,.32,.76))
            return self.at("l",p,V(1,.32),-UP),1
        d=1 if s=="r" else -1
        out=ease(t,2.06,2.58)
        p=self.path(t)@V(-.022*d,-.005,.074)+V(.085*d,-.164,.036)*out
        start = L(-.012-.087*ease(t,0,.25),-.19,.205) if s=="r" else L(-.141,-.209,.151)
        p=start.lerp(p,ease(t,.22 if s=="r" else 0,.623))
        return self.at(s,p,V(-.36*d,1),V(-d,-.36,0),"pinch@grip"),1

    def grips(self,t):
        close=ease(t,.43,.704) if self.arm=="r" else ease(t,.21,.65)
        wipe=[("l","flat",1-ease(t,.27,.68))] if self.arm=="r" else []
        return [(self.arm,"receiver",close*(1-ease(t,2.02,2.275)))]+wipe


class PhoneLeft(Phone):
    arm="l"
    options=cut(0,2.89,peer="receive")


class PhoneRight(Phone):
    right=True
    options=cut(0,2.89,peer="receiveRight")
    look=L(-.046,0,.25)


class Receive(Hearing):
    seconds=2.89
    giver=Phone
    side=L(.383,-.093,.218),L(.091,-.04,.201)
    eye,look=L(.68,.012,.46),L(.021,0,.201)

    def hand(self,s,t):
        if s=="l":return None,0
        k=ease(t,1.02,1.84)
        p=opposite(self.giver.path(max(1.84,t))@V(.022,.005,-.025))
        q=rot(RIGHT,-14*ease(t,2.19,2.87))
        return self.at(s,L(.187,-.203,.046).lerp(p,k),q@V(-.33,1),q@V(-1,-.33,0),"pinch@grip"),1

    def grips(self,t):
        return [("r","receiver",ease(t,1.58,1.973))]


class ReceiveRight(Receive):
    giver=PhoneRight


SHOTS.update(phoneRight=PhoneRight,phoneLeft=PhoneLeft,phone=Phone,receive=Receive,receiveRight=ReceiveRight)

# 证词和签章都按笔尖走，墨迹逐段增长。停笔时纸上没有预印的工号或签名。


def ink(sh):
    sh.M["ink"]=material("Blue black",(.009,.021,.039,1),.59)


def well(sh,p):
    m=sh.M
    sh.part(lathe("Ink",[(.033,0),(.032,.024),(.02,.035),(.021,.048)],16,m["ink"]),p)
    sh.part(disk(.023,.007,m["brass"]),p+UP*.039)
    sh.part(disk(.014,.002,m["lace"] if "lace" in m else m["dark"]),p+UP*.048)


def strokes(paths,r,m):
    return combine([stick(a,b,r,m,5) for pts in paths for a,b in zip(pts,pts[1:])],"Ink")


def textline(start,w,n,phase):
    # 不填新案情。以连笔的回锋、长短笔和收笔表现正文和颤笔。
    path=[start]
    for i in range(n):
        x=w*i/n
        h=.006+.002*cos(i*4+phase)+.006*(i%6==2)
        y=.0018*sin(1.6*i+phase)
        path.extend([start+V(x+w*.6/n,y+h),start+V(x+w*.74/n,y+h*.68),
                     start+V(x+w*.34/n,y),start+V(x+w/n,y+.001)])
    return path


class Script(Hearing):
    step=.063
    eye,look=L(-.12,-.241,.432),L(.012,-.048,.038)
    eye_portrait=L(-.127,-.281,.916)
    side=L(-.443,.12,.19),look
    z=.011
    start=L(.083,-.075,.069)
    end=L(.162,-.106,.094)
    paper="hearingSheet"
    jitter=.6

    def stock(self):
        ink(self)
        self.part(box("Blotter",.379,.269,.006,self.M["cord"]),L(0,-.041))
        self.part(box("Stock",.334,.231,.004,self.M["news"]),L(0,-.041,.006))
        self.page("Entry",self.paper,.331,.228,L(0,-.041,self.z))
        well(self,L(.234,.076))

    def write(self,tracks):
        self.tracks_ink=tracks
        for path,a,b in tracks:
            for i,(p,q) in enumerate(zip(path,path[1:])):
                axis=UP.rotation_difference((q-p).normalized())
                def draw(t,p=p,r=axis,size=(q-p).length,i=i,n=len(path)-1,a=a,b=b):
                    k=min(1,max(.0001,(t-a)*n/(b-a)-i))
                    return pose_m(p,r,(1,1,size*k))
                self.add(disk(.00083,1,self.M["ink"],5),draw)
        self.add(pen_mesh(self.M), self.pen)

    def build(self):
        self.stock()
        self.write(self.lines())

    def tip(self,t):
        old,end=self.start,0
        for path,a,b in self.tracks_ink:
            if t<a:
                return arc(old,path[0],ease(t,end,a),.014)
            if t<=b:
                f=(t-a)*(len(path)-1)/(b-a)
                i=min(int(f),len(path)-2)
                return path[i].lerp(path[i+1],f-i)
            old,end=path[-1],b
        return arc(old,self.end,ease(t,end,self.seconds-.098),.016)

    def pen(self,t):
        j=self.jitter*sin(27*t)
        return anchor(self.tip(t),rot(UP,194+j)@rot(FWD,52+j))

    def hand(self,s,t):
        if s=="l":return self.press(s,L(-.154,-.095,self.z))
        return self.pinch(s,self.pen(t)@V(-.039,0,.002))

    def grips(self,t):
        return [("r","pinch",1),("l","flat",1)]


class StopPen(Script):
    seconds=1.65
    actor="dan"
    options=cut(0,1.65,peer="checkNib",peerPose=[.401,0,0,0])
    paper="stopPen"
    look=L(.048,-.044,.092)
    eye=L(-.123,-.339,.438)
    eye_portrait=L(-.112,-.339,1.034)
    start=L(.016,-.046,.043)
    end=L(.006,-.047,.031)
    jitter=0

    def lines(self):
        return []

    def tip(self,t):
        return self.start.lerp(self.end,ease(t,0,.47))-UP*.018*sin(pi*ease(t,.045,.484))


class ResumePen(StopPen):
    seconds=1.51
    options=cut(4.09,5.6,peer="freeNib",peerPose=[.401,0,0,0])
    start=StopPen.end
    end=L(.11,-.071,.054)
    tip=Script.tip

    def lines(self):
        return [([L(.009+x*.001,-.061+y*.001,.0116) for x,y in
                  [(0,1),(8,9),(10,4),(5,0),(12,5),(21,16),(15,0),(28,8),(31,2),(39,7)]],.53,1.125)]


class CheckNib(Hearing):
    actor="elsie"
    seconds=1.65
    eye,look=L(-.588,-.019,.355),L(-.261,-.02,.105)
    side=L(-.62,.22,.186),look
    release=False
    step=.073

    def hand(self,s,t):
        if s=="r":return None,0
        f=1-ease(t,0,.445) if self.release else ease(t,.044,.46)
        # 刚好压在笔帽，和握笔的拇指错开。
        p=StopPen.end- RIGHT*.401+(rot(UP,194)@rot(FWD,52))@V(-.171,0,.003)
        p=L(-.101,-.129,.204).lerp(p,f)
        return self.at(s,p,V(-.91,.44,-.38),V(.23,-.27,-1),"tip@point"),1

    def grips(self,t):
        return [("l","point",1)]


class FreeNib(CheckNib):
    seconds=1.51
    release=True


def peake(p):
    return [[p+V(x*.00121,y*.001) for x,y in path] for path in BenchStatement.strokes]


class Statement(Script):
    actor="peake"
    seconds=2.28
    options=cut(3.12,5.4)
    jitter=2.09
    eye,look=L(-.08,-.247,.482),L(.008,-.04,.024)
    eye_portrait=L(-.08,-.25,1.075)
    start=L(.079,-.139,.083)

    def stock(self):
        ink(self)
        self.part(box("Pad",.378,.271,.01,self.M["cord"]),L(0,-.041))
        well(self,L(.232,.069))
        def leaf(t):
            d=ease(t,0,.466)
            return anchor(L(0,-.155,self.z),rot(RIGHT,32*(1-d)))
        self.leaf=leaf
        root=self.group("Signed_leaf",leaf)
        self.page("Testimony",self.paper,.331,.228,V(0,.114),root=root)
        sign=strokes(peake(V(-.033,.026,.00072)),.00076,self.M["ink"])
        self.part(sign,sign.location.copy(),sign.rotation_quaternion.copy(),root)

    def lines(self):
        return [(textline(L(-.093,-.012-j*.028,.0117),w,12,j),.589+j*.463,.94+j*.463)
                for j,w in enumerate((.197,.183,.148))]

    def hand(self,s,t):
        if s=="l":
            return self.press(s,self.leaf(t)@V(-.136,.068,.001))
        return super().hand(s,t)


class Evidence(Hearing):
    seconds=2.32
    options=cut(0,2.32)
    eye,look=L(-.063,-.216,.633),L(.012,.036,.083)
    eye_portrait=L(-.064,-.225,1.272)

    def leaf(self,t):
        f=ease(t,.06,1.25)
        return anchor(L(-.003,-.092,.106).lerp(L(.012,-.013,.002),f),
                      rot(UP,7-11*f)@rot(RIGHT,21*(1-f)))

    def build(self):
        ink(self)
        root=self.group("Deposition",self.leaf)
        self.page("Testimony","hearingSheet",.331,.228,V(0,.114),root=root)
        paths=peake(V(-.038,.023,.0007))
        for i in range(3):
            paths.append(textline(V(-.115,.145-.03*i,.00065),.221-.025*i,22,i))
        o=strokes(paths,.00075,self.M["ink"])
        self.part(o,o.location.copy(),o.rotation_quaternion.copy(),root)
        self.part(pen_mesh(self.M),L(-.228,.09,.006),rot(UP,90))

    def hand(self,s,t):
        d=-1 if s=="l" else 1
        p=self.leaf(t)@V(.147*d,.018,.004)+V(.058*d,-.128,.079)*ease(t,1.37,2.27)
        return self.pinch(s,p)

    def grips(self,t):
        return [(s,"pinch",1-.95*ease(t,1.2,1.71)) for s in "lr"]


class Ledger(Hearing):
    actor="carver"
    seconds=2.27
    options=cut(0,2.27,more=["drawPen"])
    eye,look=L(.006,-.119,.79),L(.006,-.076,.095)
    eye_portrait=L(.006,-.144,1.659)

    def lean(self,t):
        return self.look_down(8,12)

    def book(self,t):
        f=ease(t,.166,1.596)
        return anchor(L(.011,-.097,.138).lerp(L(-.003,-.012,.001),f),
                      rot(UP,9-12*f)@rot(FWD,-7*(1-f))@rot(RIGHT,13*(1-f)))

    def build(self):
        m=self.M
        leather=material("Calf",(.088,.036,.018,1),.49)
        stain=material("Damp",(.185,.146,.069,1),.73)
        root=self.group("Ledger",self.book)
        self.part(box("Board",.306,.274,.009,leather),V(0,0),root=root)
        self.part(box("Spine",.028,.275,.064,leather),V(-.148,0),root=root)
        for i in range(8):
            self.part(box("Leaves",.293,.267+.002*sin(i*5),.006,
                          stain if i in (0,1,4) else m["paper"] if i%2 else m["canvas"]),
                      V(.002,.003*sin(i),.009+.006*i),rot(UP,cos(i)),root)
        self.part(box("Cover",.308,.275,.008,leather),V(0,0,.057),root=root)
        self.page("Freight",lettering("FREIGHT","#f9d999","#341d11"),.164,.052,V(.009,.037,.066),root=root)
        for y in (-.12,.12):
            self.part(box("Foil",.291,.002,.001,m["brass"]),V(.003,y,.065),root=root)
        # 破损的水线沿前缘爬到封皮上。
        vs=[]
        for i in range(25):
            for y in (-.137,-.111+.008*cos(4*i)+.013*sin(i*.36)):
                vs.append(V(-.148+.012*i,y,.0654))
        self.part(mesh_obj("Tide mark",vs,[(i,i+2,i+3,i+1) for i in range(0,48,2)],
                           material("Soaked",(.043,.017,.007,1),.41)),V(0,0),root=root)

    def hand(self,s,t):
        d=1 if s=="r" else -1
        p=self.book(t)@V(.151*d,-.054,.063)+V(.094*d,-.031,.066)*ease(t,1.611,2.238)
        return self.at(s,p,V(-.1*d,1,-.068),V(-d,-.04,-.15),"pinch@cup"),1

    def grips(self,t):
        return [(s,"cup",1-.79*ease(t,1.54,2.11)) for s in "lr"]


class DrawPen(Hearing):
    actor="lawson"
    seconds=1.41
    body=True
    step=0
    options=cut(4.34,5.75)
    eye,look=L(-.259,.21,.275),L(.092,-.251,.118)
    eye_portrait=L(-.393,.43,.393)
    side=L(.454,-.143,.21),look

    def path(self,t):
        k=ease(t,.13,1.14)
        return anchor(arc(L(.164,-.427,-.189),L(.055,-.207,.069),k,.016),
                      rot(UP,192)@rot(FWD,85-38*k))

    def build(self):
        self.add(pen_mesh(self.M),self.path)

    def hand(self,s,t):
        if s=="l":return None,0
        return self.pinch(s,self.path(t)@V(-.118,0,.002))

    def grips(self,t):
        return [("r","pinch",1)]


SHOTS.update(stopPen=StopPen,checkNib=CheckNib,resumePen=ResumePen,freeNib=FreeNib,
             statement=Statement,evidence=Evidence,ledger=Ledger,drawPen=DrawPen)

class Receipt(Hearing):
    seconds=2.59
    options=cut(0,2.59)
    eye,look=L(-.068,-.084,.697),L(-.035,.034,.029)
    eye_portrait=L(-.038,-.092,1.444)
    step=.078

    def slip(self,t):
        out=ease(t,.17,1.27)
        send=ease(t,1.36,2.29)
        return anchor(L(-.211+.233*out,-.046+.156*send,.0017),rot(UP,2*out-8*send))

    def build(self):
        ink(self)
        sacks(self)
        stack(self,27,-.55,-.106,2,4)
        well(self,L(.26,.177))
        self.part(pen_mesh(self.M),L(.201,.203,.006),rot(UP,87))
        leaf=self.group("Slip",self.slip)
        self.page("Blank","receipt",.299,.198,V(0,0),root=leaf)

    def hand(self,s,t):
        if s=="l":
            return self.press(s,L(-.286,-.13,.205)+V(-.059,-.05,.072)*ease(t,1.12,2.12))
        p=self.slip(t)@V(.076,-.084,.001)
        return self.press(s,p+V(.039,-.093,.082)*ease(t,2.3,2.59))

    def grips(self,t):
        return [(s,"flat",1) for s in "lr"]


def worn_linen():
    """本镜头自制经纬纹、褪色和袋底的旧水痕，随布褶共用 UV。"""
    import bpy
    import numpy as np
    y,x=np.mgrid[:384,:512]
    u,v=x/512,y/384
    rng=np.random.default_rng(1924)
    warp=.037*np.cos(1.75*x+1.4*np.sin(y*.048))
    weft=.041*np.cos(1.9*y+.7*np.sin(x*.078))
    grain=.024*rng.normal(size=x.shape)
    wave=.04*np.cos(29*u+9*v)+.033*np.sin(78*u-19*v)+.024*np.cos(y*.25+x*.19)
    tide=v-.16-.021*np.sin(u*44)-.014*np.cos(u*93)
    tone=.69+warp+weft+grain+wave-.17*(tide<0)-.12*np.exp(-abs(tide)*120)
    tone-=.08*np.exp(-((v-.68)*25)**2)
    rgba=np.stack((tone,tone*.81,tone*.55,np.ones_like(tone)),axis=-1)
    tex=bpy.data.images.new("Worn flax",width=512,height=384,alpha=False)
    tex.pixels.foreach_set(np.clip(rgba,0,1).astype('float32').ravel())
    tex.pack()
    m=material("Old linen",(.35,.25,.135,1),.98)
    tree=m.node_tree
    node=tree.nodes.new('ShaderNodeTexImage')
    node.image=tex
    tree.links.new(node.outputs['Color'],tree.nodes.get('Principled BSDF').inputs['Base Color'])
    return m


def cord_curve(points,radius,mat,steps=4,flat=1):
    """圆润的绳结和扁鞋带。截面沿曲线连续转动，不用折线棍拼接。"""
    p=[V(*pt) for pt in points]
    path=[]
    for j in range(len(p)-1):
        a,b,c,d=p[max(j-1,0)],p[j],p[j+1],p[min(j+2,len(p)-1)]
        for k in range(steps):
            t=k/steps
            path.append(b+((c-a)*t+(2*a-5*b+4*c-d)*t*t+(-a+3*b-3*c+d)*t**3)*.5)
    path.append(p[-1])
    vs,fs=[],[]
    for i,pt in enumerate(path):
        tangent=(path[min(i+1,len(path)-1)]-path[max(0,i-1)]).normalized()
        side=tangent.cross(FWD).normalized()
        normal=tangent.cross(side)
        for k in range(8):
            a=k*pi/4
            vs.append(pt+radius*(side*cos(a)+flat*normal*sin(a)))
            if i:
                x,y=8*i+k,8*i+(k+1)%8
                fs.append((x-8,y-8,y,x))
    obj=mesh_obj("Braid",vs,fs,mat)
    for poly in obj.data.polygons:poly.use_smooth=True
    return obj


class Lace(Hearing):
    """只有这只旧袋竖着提起。先让袋底离桌，再把结翻给旁听席看。"""
    actor="elsie"
    seconds=2.64
    options=cut(0,2.64)
    eye,look=L(.012,.355,.281),L(0,-.076,.185)
    eye_portrait=L(.021,.816,.302)
    side=L(.488,.072,.297),look

    def lift(self,t):
        k=ease(t,.06,1.3)
        return anchor(L(0,-.107+.012*k,.137+.094*k+.003*sin(5*t)*k),
                      rot(UP,21*(1-k)-4)@rot(FWD,8-13*k)@rot(RIGHT,-6*(1-k)))

    def build(self):
        linen=worn_linen()
        cord=material("Black cotton braid",(.007,.009,.012,1),.78)
        tip=material("Crimped ends",(.29,.187,.079,1),.47,.66)
        seam=material("Flax stitches",(.55,.375,.182,1),.94)
        root=self.group("Old pay bag",self.lift)
        # 软袋下垂，收口处束皱，口沿向内卷。经线不断，折痕随高度扭动。
        rings=[(-.128,.012,.008),(-.125,.05,.024),(-.118,.074,.035),(-.11,.083,.041),
               (-.096,.087,.043),(-.078,.087,.042),(-.06,.082,.041),(-.045,.076,.039),
               (-.032,.067,.036),(-.021,.053,.028),(-.012,.037,.021),(-.006,.029,.018),
               (.006,.029,.018),(.012,.036,.023),(.022,.048,.03),(.035,.058,.035),
               (.048,.062,.032),(.052,.062,.032),(.053,.06,.03),(.048,.056,.028),(.014,.028,.017)]
        vs,fs,uv=[],[],[]
        n=64
        for j,(z,w,h) in enumerate(rings):
            for i in range(n+1):
                u=i/n
                a=2*pi*u-pi/2
                t=abs(z)
                f=.88*sin(9*a+z*28)+.48*cos(15*a-z*23)+.32*sin(21*a+z*60)
                folds=f*(.052+.11*max(0,1-t*17))*(.23 if t<.009 else 1)
                scallop=.005*sin(4*a+1.7)+.003*cos(a*7)
                p=V(w*cos(a)*(1+folds*.64)+.005*sin(z*31),
                    h*sin(a)*(1+folds)+.0027*sin(3*a+z*71),
                    z+scallop*min(1,t*19)+.003*cos(a)*sin(z*39))
                vs.append(p)
                uv.append((u,(z+.13)/.185))
                if i*j:
                    k=len(vs)-1
                    fs.append((k-n-2,k-n-1,k,k-1))
        fs.extend([tuple(reversed(range(n))),tuple(range(len(vs)-n-1,len(vs)-1))])
        cloth=mesh_obj("Gathered linen",vs,fs,linen,uv)
        for poly in cloth.data.polygons:poly.use_smooth=True
        self.part(cloth,V(0,0),root=root)
        bits=[]
        for j in (3,16):
            for i in range(22,43,2):
                k=j*(n+1)+i
                bits.append(stick(vs[k]+FWD*.001,vs[k+1]+FWD*.001,.00083,seam,5))
        for i in range(6):
            a=V(.018+i*.006,.044-i*.0018,-.091+.003*i)
            bits.append(stick(a,a+V(.005,-.001,-.008),.0011,seam,5))
        for z in (-.003,.003):
            loop=hoop(.026,.0048,cord,32)
            loop.scale=(1.27,.85,1)
            bits.append(put(loop,V(0,0,z)))
        # 两个扁带环、交叠的结、长短不一的两股和压紧的金属包头。
        for d in (-1,1):
            bits.append(cord_curve([(0,.028,0),(.03*d,.039,.013),(.058*d,.046,.017),
                                    (.064*d,.047,.005),(.045*d,.043,-.004),(.012*d,.036,.001)],
                                   .0063,cord,flat=.67))
            tail=[(0,.034,.002),(.016*d,.048,-.021),(.029*d,.055,-.046),
                  (.036*d,.054,-.083 if d==1 else -.057)]
            # 提袋时带尾略滞后，停下来后摆幅衰减。
            def swing(t,d=d):
                age=max(0,t-.11)
                angle=(8+d*2)*sin(9*age)*math.exp(-1.6*age)
                return self.lift(t)@anchor(V(0,.034),rot(FWD,angle))@anchor(V(0,-.034))
            strand=self.group("Loose tie",swing)
            self.part(cord_curve(tail,.0059,cord,flat=.68),V(0,0),root=strand)
            p=V(*tail[-1])
            self.part(disk(.0039,.016,tip,10),p,UP.rotation_difference(V(.003*d,-.001,-.016).normalized()),strand)
            bits.append(cord_curve([(-.01*d,.034,-.01),(-.009*d,.048,.002),
                                    (.002*d,.048,.012),(.011*d,.035,.006)],.0066,cord))
        knot=combine(bits,"Tied black shoelace")
        self.part(knot,knot.location.copy(),knot.rotation_quaternion.copy(),root)

    def hand(self,s,t):
        if s=="r":
            p=self.lift(t)@V(.043,.008,.038)
            return self.at(s,p,V(-.57,1,-.28),V(-1,-.37,-.36),"pinch@pinch"),1
        p=self.lift(t)@V(-.059,-.012,-.101)
        return self.at(s,p,V(.25,1,-.19),V(1,-.31,.53),"pinch@cup"),1

    def grips(self,t):
        return [("r","pinch",1),("l","cup",1)]


class Flip(Hearing):
    """莫里斯拧开有线喇叭，切回报名字，再切埃尔西逐个翻面。"""
    actor="postman"
    seconds=1.48
    options=cut(0,1.48,more=["turnBags"])
    eye,look=L(-.238,-.378,.458),L(-.016,-.01,.14)
    eye_portrait=L(-.32,-.38,1.104)
    side=L(.431,-.087,.293),look

    def switch(self,t):
        return anchor(L(.056,-.096,.113),rot(UP,-68*ease(t,.388,1.07)))

    def build(self):
        m=self.M
        self.part(box("Amplifier",.391,.26,.105,m["wood"]),L(0,-.009))
        self.part(box("Plate",.376,.241,.006,m["iron"]),L(0,-.009,.105))
        self.page("Street",lettering("OLD  STREET","#f9d999","#341d11"),.164,.045,L(-.054,-.082,.112))
        self.part(lathe("Horn",[(.026,0),(.022,.038),(.04,.087),(.061,.115),(.112,.147),
                                (.12,.154),(.12,.16),(.112,.156),(.045,.109),(.019,.051)],
                        30,m["brass"],cap=False),L(-.086,.034,.108),rot(RIGHT,-38))
        self.add(combine([lathe("Switch",[(.04,0),(.033,.014),(.023,.017),(.021,.056)],20,m["dark"]),
                          put(box("Indicator",.004,.016,.002,m["brass"]),V(0,.01,.056))],"Switch"),self.switch)
        for i in range(7):
            self.part(box("Vent",.006,.082,.003,m["dark"]),L(.044+i*.018,.043,.112))
        for d in (-1,1):
            self.add(stick(L(.167,.11,.067+d*.012),L(.244,.396,.026+d*.012),.005,m["dark"]))

    def hand(self,s,t):
        if s=="l":return None,0
        k=1-ease(t,0,.36)+ease(t,1.1,1.46)
        p=self.switch(t)@V(.001,0,.049)+V(.086,-.041,.081)*k
        return self.at(s,p,V(-.65+ease(t,.417,1.09),1,-.18),-UP,"pinch@cup"),1

    def grips(self,t):
        return [("r","cup",ease(t,.02,.44)*(1-ease(t,1.09,1.48)))]


class TurnBags(Hearing):
    actor="elsie"
    seconds=4.2
    options=cut(2.8,7)
    eye,look=L(.016,.591,.67),L(.014,-.092,.052)
    eye_portrait=L(.012,1.74,1.412)
    side=L(.234,.387,.212),look
    step=.111

    def path(self,j,t):
        k=ease(t,1.38*j+.25,1.38*j+1.07)
        return anchor(L((1-j)*.231,-.158+.134*k,.035+.091*sin(pi*k)),rot(RIGHT,-180*k))

    def build(self):
        sacks(self)
        for j in range(3):
            root=self.group("Pay",lambda t,j=j:self.path(j,t))
            self.part(pouch(self.M),V(0,0),root=root)
            self.page("Tag%d"%j,lettering("No.  %02d"%(25+j)),.082,.046,
                      V(-.025,0,.033),rot(UP,180),root)

    def hand(self,s,t):
        d=1 if s=="r" else -1
        def pos(j,t):
            return self.path(j,t)@V(d*.103,0,.001)
        j=min(2,int(t/1.38))
        f=t-j*1.38
        p=pos(j,t)
        if f<.249:
            old=pos(j-1,t) if j else p+V(.037*d,-.056,.065)
            p=arc(old,p,ease(f,-.295,.249) if j else ease(f,0,.249),.085 if j else .018)
        elif f>1.085:
            if j<2:
                p=arc(p,pos(j+1,t),ease(f,1.085,1.629),.085)
            else:
                p+=V(.022*d,-.097,.071)*ease(f,1.085,1.43)
        return self.at(s,p,V(-.39*d-j*.22+.22,1,-.36+.84*sin(pi*ease(f,.229,1.16))),
                       V(-d,0,-.16),"pinch@cup"),1

    def grips(self,t):
        f=t%1.38
        return [(s,"cup",.31+.69*ease(f,.053,.249)*(1-ease(f,1.083,1.364))) for s in "lr"]


SHOTS.update(receipt=Receipt,lace=Lace,flip=Flip,turnBags=TurnBags)

def hoop(r,w,m,n=18):
    return lathe("Ring",[(r+w*cos(pi*j/3),w*sin(pi*j/3)) for j in range(7)],n,m,cap=False)


class Keys(Hearing):
    actor="postman"
    seconds=2.12
    options=cut(.18,3.027,more=["cash"])
    eye,look=L(-.134,-.166,.429),L(.03,-.036,.058)
    eye_portrait=L(-.222,-.248,.848)
    side=L(-.347,.021,.162),look

    def ring(self,t):
        k=ease(t,.124,1.3)
        return anchor(L(.111,-.164,.181).lerp(L(.06,-.085,.009),k)+UP*.058*sin(pi*k),
                      rot(UP,8+27*k)@rot(RIGHT,-67+67*k))

    def key(self,t,i):
        k=ease(t,.56,1.34+.076*i)
        return self.ring(t)@anchor(V(.018*i,.03,.004*i),
                                   rot(UP,(-49*i-18)*k-6*i)@rot(RIGHT,-6*(1-k)))

    def build(self):
        m=self.M
        self.add(hoop(.036,.004,m["brass"],28),self.ring)
        for i in (-1,0,1):
            metal=m["brass"] if i else m["silver"]
            h=.119-.015*i
            parts=[hoop(.018,.0043,metal,20),stick(V(0,.016),V(0,h),.005,metal,10),
                   put(disk(.008,.009,metal),V(0,.041),rot(RIGHT,-90))]
            for j in range(3):
                parts.append(put(box("Bit",.019+.009*((i+j)%3),.007,.009,metal),V(.012,h-.011*j,-.004)))
            self.add(combine(parts,"Key"),lambda t,i=i:self.key(t,i))

    def hand(self,s,t):
        if s=="l":return None,0
        p=self.ring(t)@V(0,-.035,.001)+V(.086,-.066,.133)*ease(t,1.332,2.095)
        return self.pinch(s,p)

    def grips(self,t):
        return [("r","pinch",1-.91*ease(t,1.284,1.672))]


class Cash(Hearing):
    actor="dan"
    seconds=2.62
    options=cut(5.38,8)
    eye,look=L(-.107,.388,.448),L(.024,-.06,.029)
    eye_portrait=L(-.092,1.147,.942)
    step=.083

    def coin(self,t,i):
        return L(.102-.047*i,-.133+.187*ease(t,.1+.826*i,.547+.826*i),.001)

    def build(self):
        m=self.M
        self.page("Counterfoil","receipt",.235,.163,L(-.192,-.027,.001))
        for i in range(3):
            parts=[disk(.02,.004,m["brass"],20),put(disk(.016,.0006,m["copper"],16),UP*.004),
                   put(disk(.008,.0006,m["brass"],10),UP*.0046)]
            self.add(combine(parts,"Coin"),lambda t,i=i:anchor(self.coin(t,i)))
        self.bundle("Change",[put(disk(.019,.004,m["copper" if j%2 else "brass"]),
                                   L(.223+.043*i,-.033+.042*(i%2),j*.0045))
                              for i in range(3) for j in range(4+i)])

    def hand(self,s,t):
        if s=="l":return self.press(s,L(-.144,-.091,.002))
        i=min(2,max(0,int((t-.1)/.826)))
        p=self.coin(t,i)
        if i<2:
            p=arc(p,self.coin(t,i+1),ease(t,.549+i*.826,.926+i*.826),.057)
        else:
            p+=V(.08,-.14,.058)*ease(t,2.2,2.62)
        return self.point(s,p+V(.005,-.006,.002),.005)

    def grips(self,t):
        return [("l","flat",1),("r","point",1)]


class Vote(Hearing):
    """第十四枚落在盘心。起落点按会场 click 的 98 ms 间隔排列。"""
    seconds=3
    actor="dan"
    options=cut(0,3,hideActor=True)
    eye,look=L(.022,-.524,.81),L(0,.021,.065)
    eye_portrait=L(.04,-.896,1.85)
    side=L(.695,-.11,.369),look

    def fall(self,t,j):
        k=(t-j*.098)/.293
        ring=0 if j==13 else 1 if j in (0,3,6,9,12,16,19,23,26) else 2
        n=self.counts[j]
        a=n*2*pi/(9 if ring==1 else 17)+.29*ring
        r=(0,.13,.23)[ring]+.004*sin(j*6)
        drop=max(0,1-.28*k-.72*k*k) if k>=0 else 1-3.6*k
        bounce=max(0,1-((k-1.153)/.153)**2)
        z=.024+.574*drop+.027*bounce
        return anchor(L(r*cos(a)+.025*drop,.021+r*sin(a)+.014*drop,z),
                      rot(UP,j*37+drop*60)@rot(RIGHT,drop*352+10*bounce))

    def build(self):
        m=self.M
        p=L(0,.021)
        self.part(lathe("Pan",[(.205,0),(.277,.012),(.296,.035),(.288,.041),(.269,.024)],48,m["iron"]),p)
        self.part(hoop(.293,.006,m["brass"],48),p+UP*.039)
        self.counts=[]
        counts=[0,0]
        for j in range(27):
            i=j in (0,3,6,9,12,16,19,23,26)
            self.counts.append(counts[i])
            if j!=13:counts[i]+=1
            plate=m["brass" if j==13 else "copper"]
            parts=[disk(.037,.008,plate,18),put(disk(.006,.001,m["dark"],9),V(.023,0,.008)),
                   put(hoop(.032,.0014,plate,18),V(0,0,.008))]
            if j==13:
                for x in (-.016,-.003):
                    parts.append(put(box("Mark",.003,.022,.001,m["dark"]),V(x,0,.008)))
                parts.append(stick(V(-.003, .01,.009),V(.008,-.001,.009),.0014,m["dark"]))
                parts.append(stick(V(-.006,-.001,.009),V(.008,-.001,.009),.0014,m["dark"]))
            self.add(combine(parts,"Check_%02d"%(j+1)),lambda t,j=j:self.fall(t,j))


SHOTS.update(keys=Keys,cash=Cash,vote=Vote)

class SealCase(Script):
    actor="elsie"
    seconds=1.69
    options=cut(0,1.69,more=["pledge","stamp"])
    paper="hearingCount"
    eye,look=L(-.107,-.199,.507),L(.012,-.049,.03)
    eye_portrait=L(-.1,-.211,1.092)
    # 签名花押，不把玩家自定名字写死。
    mark=[(4,19),(11,24),(24,24),(21,19),(8,13),(2,6),(4,1),(15,0),(26,4),
          (17,7),(7,8),(33,11),(40,22),(36,24),(27,4),(30,1),(41,8),(46,13),
          (42,15),(38,11),(46,5),(39,1),(54,8),(51,2),(56,1),(67,9),(63,12),
          (56,6),(61,2),(74,6)]

    def lines(self):
        return [([L(-.054+x*.00137,-.115+y*.00117,.0117) for x,y in self.mark],.22,1.248)]


class Pledge(SealCase):
    actor="player"
    seconds=1.81
    options=cut(1.69,3.5)
    paper="hearingBond"
    eye=L(.038,-.18,.494)
    eye_portrait=L(.04,-.184,1.014)
    mark=[(0,12),(11,25),(8,-2),(10,9),(27,15),(17,0),(19,13),(34,27),(44,24),
          (30,11),(28,3),(36,7),(44,13),(39,4),(46,4),(61,24),(54,13),(49,2),
          (55,6),(67,21),(56,2),(69,8),(52,-1),(27,-4),(14,-2),(73,2)]


class Stamp(Hearing):
    actor="postman"
    step=.082
    seconds=2.5
    options=cut(3.5,6)
    eye,look=L(-.071,-.176,.621),L(-.009,-.039,.086)
    eye_portrait=L(-.068,-.215,1.251)

    def stamp(self,t):
        out=ease(t,.419,1.039)
        across=ease(t,.924,1.439)
        drop=ease(t,1.296,1.827)
        return anchor(L(.062-.21*across,-.06+.011*across,.031+.108*out-.138*drop),
                      rot(UP,21*across)@rot(FWD,-18*sin(across*pi)))

    def build(self):
        m=self.M
        leather=material("Oxblood",(.142,.036,.014,1),.47)
        velvet=material("Lining",(.045,.009,.009,1),.99)
        handle=material("Rosewood",(.072,.017,.007,1),.32)
        p=L(.062,-.06)
        parts=[put(box("Case",.221,.184,.023,leather),p),
               put(box("Velvet",.209,.176,.007,velvet),p+UP*.023),
               put(box("Lid",.222,.014,.181,leather),p+V(0,.085,.043),rot(RIGHT,-26)),
               put(box("Lid pad",.2,.012,.159,velvet),p+V(0,.078,.052),rot(RIGHT,-26)),
               put(hoop(.044,.004,leather,28),p+UP*.032)]
        for d in (-1,1):
            parts.extend([put(box("Lip",.212,.009,.036,leather),p+V(0,.087*d,.02)),
                          put(box("Lip",.011,.185,.036,leather),p+V(.105*d,0,.02)),
                          put(box("Hinge",.036,.016,.018,m["brass"]),p+V(.066*d,.09,.04))])
        parts.append(put(box("Catch",.033,.012,.025,m["brass"]),p+V(0,-.093,.022)))
        self.bundle("Open case",parts)
        seal=combine([lathe("Seal",[(.039,0),(.039,.012),(.036,.017),(.03,.022),(.018,.028)],24,m["brass"]),
                      lathe("Grip",[(.019,.025),(.011,.067),(.017,.086),(.027,.106),
                                    (.025,.122),(.018,.131),(.006,.137)],24,handle),
                      put(disk(.02,.005,m["brass"]),UP*.031)],"Old seal")
        self.add(seal,self.stamp)

    def hand(self,s,t):
        if s=="l":return None,0
        loose=1-ease(t,0,.387)+ease(t,1.829,2.38)
        p=self.stamp(t)@V(-.012,0,.098)+V(.154,-.118,.069)*loose
        return self.at(s,p,V(-.43,1,-.08),V(-1,-.43,-.19),"pinch@grip"),1

    def grips(self,t):
        return [("r","grip",ease(t,.082,.428)*(1-ease(t,1.82,2.091)))]


class Vale(Script):
    actor="victor"
    body=True
    seconds=3.82
    options=cut(.06,5.9,peer="holdSlip")
    eye,look=L(-.1,-.18,.602),L(.008,.015,.141)
    eye_portrait=L(-.097,-.162,1.153)
    side=L(-.464,-.116,.328),look
    start=L(.075,-.089,.227)
    end=L(.193,-.111,.215)
    base_p=L(0,.002,.112)
    tilt=rot(RIGHT,11)

    def stock(self):
        ink(self)
        self.part(box("Folded file",.354,.244,.012,self.M["cord"]),self.base_p-self.tilt@V(0,0,.012),self.tilt)
        self.page("OldSlip","receipt",.338,.226,self.base_p+self.tilt@V(0,0,.001),self.tilt)

    def lines(self):
        # 先回钩，再下笔，长上挑收成环；收笔后把落款留在观众面前。
        v=[(-61,15),(-67,22),(-65,31),(-58,36),(-48,37),(-39,33),(-30,25),(-23,13),
           (-18,1),(-16,-11),(-14,-16),(-9,-12),(-3,-2),(7,15),(20,30),(32,39),
           (44,43),(52,41),(55,36),(51,30),(41,27),(34,29)]
        flourish=[(-38,-13),(-22,-9),(-3,-7),(19,-9),(38,-8),(51,-4),(61,2)]
        return [([self.base_p+self.tilt@V(x*.00121,-.062+y*.0012,.00172) for x,y in pts],a,b)
                for pts,a,b in [(v,.56,2.288),(flourish,2.476,2.909)]]

    def hand(self,s,t):
        if s=="l":return self.pinch(s,self.base_p+self.tilt@V(-.157,-.099,.003))
        return super().hand(s,t)

    def grips(self,t):
        return [(s,"pinch",1) for s in "lr"]


class HoldSlip(Hearing):
    body=True
    seconds=Vale.seconds
    eye,look=L(.361,-.078,.419),L(.061,-.078,.114)
    side=L(.549,-.016,.134),look

    def hand(self,s,t):
        d=1 if s=="r" else -1
        return self.pinch(s,opposite(Vale.base_p+Vale.tilt@V(-.15*d,.101,.002)))

    def grips(self,t):
        return [(s,"pinch",1) for s in "lr"]


SHOTS.update(sealCase=SealCase,pledge=Pledge,stamp=Stamp,vale=Vale,holdSlip=HoldSlip)
