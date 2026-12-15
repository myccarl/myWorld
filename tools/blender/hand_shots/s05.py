"""发薪日后。几份文书的笔尖落在同一套纸面坐标上，四种雨衣交接共用两手的接触时刻。"""
from math import sin, cos, pi
from hands_lib import UP, arc, bump, ease, material, mesh_obj, pose_m, rot
from hand_shots.common import FWD, RIGHT, L, V, box, lathe
from hand_shots.s02 import Town, put, combine, anchor, disk, opposite
from hand_shots.s03 import print_on, DESK, SET
from hand_shots.s07 import Script, textline
from hand_shots.s08 import bandage, clock

SCENE = "s05_warning"
CLIP_PREFIX = "hands_warning_"
SHOTS = {}


def cursive(p, scale=1):
    # Hall，落笔较慢，两个 l 连在一起，末笔往回带。
    return [p+V(x,y)*(.001*scale) for x,y in (
        (-8,15),(1,23),(8,20),(0,0),(6,12),(21,14),(25,23),(19,4),(22,1),
        (34,11),(31,13),(25,8),(26,2),(31,3),(36,12),(34,4),(37,1),
        (48,16),(50,24),(46,21),(41,5),(44,0),(56,16),(59,23),(55,22),
        (50,5),(52,1),(57,1),(67,6),(55,-3),(14,-6),(77,-6))]


class Document(Script):
    options=DESK
    eye,look=L(-.066,-.196,.44),L(.005,-.054,.031)
    eye_portrait=L(-.071,-.175,1.05)
    start=L(.061,-.044,.074)
    end=L(.162,-.115,.071)

    def stock(self):
        super().stock()
        cap=lathe("Pen cap",[(.006,0),(.007,.003),(.007,.067),(.004,.072)],14,self.M["dark"])
        self.part(cap,L(.178,.019,.008),rot(RIGHT,-90))
        self.part(disk(.0075,.007,self.M["brass"]),L(.178,.026,.008),rot(RIGHT,-90))

    def line(self,x,y):
        return L((x/512-.5)*.331, (.5-y/320)*.228-.041,self.z+.00073)


class Trace(Document):
    actor="hero"
    seconds=5.1
    nodes=["weeks_shot","learn_writes","prepare_pay","prepare_seat"]
    variants=[dict(node="learn_writes",kind="dictate"),dict(node="prepare_pay",kind="proposal"),
              dict(node="prepare_seat",index=0,kind="nominate"),dict(node="prepare_seat",index=2,kind="guarantee")]
    paper=print_on("beam")
    eye,look=L(-.104,-.185,.376),L(.003,-.039,.026)
    eye_portrait=L(-.074,-.162,.917)

    def lines(self):
        c=self.line(253,166)
        loop=[]
        for i in range(79):
            a=2*pi*i/24
            r=.026+.0026*sin(3*a)+.0023*cos(7*a)+.0017*sin(1.7*i)
            loop.append(c+V(cos(a)*r,sin(a)*r*.83,.00011*(i//24)))
        return [(loop,.39,3.98)]


class Dictate(Document):
    nodes=["learn_writes"]
    seconds=2.65
    paper=print_on("deposition")

    def lines(self):
        return [(textline(self.line(233,231),.101,8,.2),.13,1.68)]

    def hand(self,s,t):
        if s=="l":
            # 读回刚落笔的那行，笔尖先让开。
            return self.point(s,self.line(67+136*ease(t,1.63,2.52),242),.006)
        return super().hand(s,t)

    def grips(self,t):
        return [("r","pinch",1),("l","point",1)]


class Proposal(Document):
    seconds=8.24
    nodes=["prepare_pay"]
    paper=print_on("proposal")

    def lines(self):
        v=self.line
        two=[v(x,y) for x,y in [(296,175),(302,165),(313,162),(320,167),(317,176),(294,195),(321,195)]]
        seven=[v(x,y) for x,y in [(328,164),(354,164),(336,195)]]
        return [(textline(v(276,124),.103,9,1),.43,2.4),(two,3.03,3.81),(seven,3.94,4.42),
                (textline(v(276,265),.115,11,2),5.24,7.53)]


class Nominate(Document):
    seconds=2.56
    nodes=["prepare_seat"]
    paper=print_on("nomination")
    eye,look=L(-.02,-.212,.507),L(-.03,-.046,.029)
    eye_portrait=L(-.004,-.15,1.268)

    def pin(self,t):
        return self.line(31,36)+UP*(.028*(1-ease(t,0,.473)))

    def stock(self):
        super().stock()
        # 蓝副页和老乔的纸条从左上角露出来，手压下双脚纸钉。
        self.page("Blue",print_on("payCopy"),.175,.151,L(-.168,.021,.005),rot(UP,8))
        self.page("Witness",print_on("boatman"),.14,.074,L(-.186,.042,.007),rot(UP,6))
        self.add(disk(.011,.003,self.M["brass"]),lambda t:anchor(self.pin(t)))
        self.add(disk(.002,.021,self.M["copper"]),lambda t:anchor(self.pin(t)-UP*.021))

    def hand(self,s,t):
        if s=="r":return super().hand(s,t)
        k=ease(t,.61,1.11)
        return self.point(s,arc(self.pin(t)+UP*.004,L(-.17,-.078,.011),k,.055),.002)

    def grips(self,t):
        return [("r","pinch",1),("l","point",1)]

    def lines(self):
        return [(cursive(self.line(202,235),1.2),.84,2.17)]


class Guarantee(Document):
    seconds=5.45
    nodes=["prepare_seat"]
    paper=print_on("surety")
    start=L(.005,-.109,.054)

    def lines(self):
        p=cursive(self.line(215,237),1.62)
        # 先试着落笔，收住，才独自签完。
        return [(p[:4],1.28,1.71),(p[3:],2.37,4.57)]


def dressing(sh,fn,oil=False):
    """以掌心和指向作基准，掌宽的纱布随手腕一起转。"""
    bandage(sh,V(0,0,-.013))
    wrap=sh.props[-1]
    if oil:
        wrap.data.materials[0]=material("Oiled linen",(.35,.235,.093,1),.38)
    sh.tracks[wrap.name]=(wrap,lambda t:anchor(*fn(t)))


class Palm(Town):
    actor="hero"
    options=DESK
    nodes=["weeks_hand"]
    seconds=6.56
    step=.047
    eye,look=L(.131,-.456,.387),L(.042,-.028,.105)
    eye_portrait=L(.17,-.364,1.08)
    side=L(.584,-.05,.157),look

    def right(self,t):
        spread=bump(t,.39,1.87,4.54,6.45)
        p=arc(L(.192,-.285,.122),L(.069,-.082,.04),spread,.023)
        q=rot(UP,23)@rot(FWD,76*(1-spread)+8)@rot(RIGHT,7*(1-spread))
        return p,q

    def hand(self,s,t):
        if s=="l":return self.press(s,L(-.16,-.141))
        p,q=self.right(t)
        return self.at(s,p+q@UP*.021,q@FWD,q@UP),1

    def grips(self,t):
        return [("l","flat",1),("r","cup",.73-.62*bump(t,.74,2.18,4.43,6.12)+.07*sin(8*t))]

    def build(self):
        dressing(self,self.right)
        for i in range(3):
            clock(self,L(-.185+.19*i,.141+.02*(i%2)))
            self.props[-1].rotation_quaternion=rot(UP,17*i-21)


SHOTS.update(write=Trace, palm=Palm, dictate=Dictate, proposal=Proposal, nominate=Nominate, guarantee=Guarantee)

# 雨衣。衣领、门襟、铜扣与衣身用同一个弧面，折回的袖子和双层下摆各有自己的轮廓。
def oilskin(sh,root):
    m=sh.M
    oil=material("Waxed ochre",(.312,.163,.047,1),.43)
    lit=material("Turned collar",(.451,.269,.092,1),.52)
    welt=material("Bound seam",(.144,.071,.027,1),.55)
    def front(x,z):
        u=-z/.35
        return .014+(.008+.004*u)*sin(67*x+1.5*u)+.007*cos(106*x-1.6*u)+.004*sin(11*u+31*x)
    def panel(name,mat,corners,depth,fold=.0):
        vs,fs=[],[]
        for j in range(19):
            v=j/18
            for i in range(31):
                u=i/30
                a,b,c,d=corners
                x,z=[(p*(1-u)+q*u)*(1-v)+(r*(1-u)+s*u)*v for p,q,r,s in zip(a,b,c,d)]
                x+=.004*v*sin(8*v+9*u)
                z+=.007*v*cos(37*x)+.003*sin(67*x)
                vs.append(V(x,front(x,z)+depth+fold*sin(pi*u),z))
                k=j*31+i
                if i*j:fs.append((k-32,k-31,k,k-1))
        ob=mesh_obj(name,vs,fs,mat)
        for f in ob.data.polygons:f.use_smooth=True
        sh.part(ob,V(0,0),root=root)
    panel("Back",welt,[(-.138,.002),(.138,.002),(-.153,-.331),(.154,-.335)],-.036)
    panel("Front",oil,[(-.138,.002),(.138,.002),(-.153,-.331),(.154,-.335)],0)
    back,front_panel=sh.props[-2:]
    edges=[list(range(31)),list(range(558,589)),list(range(0,589,31)),list(range(30,589,31))]
    for edge in edges:
        vs,fs=[],[]
        for i,k in enumerate(edge):
            for j in range(5):
                p=back.data.vertices[k].co.lerp(front_panel.data.vertices[k].co,j/4)
                p+=V(p.x,0,p.z+.165)*(.071*sin(pi*j/4))
                vs.append(p)
                if i*j:
                    a=i*5+j
                    fs.append((a-6,a-5,a,a-1))
        sh.part(mesh_obj("Rolled edge",vs,fs,oil),V(0,0),root=root)
    panel("Overlap",lit,[(-.019,0),(.013,0),(-.014,-.333),(.016,-.333)],.005)
    for d in (-1,1):
        panel("Sleeve",oil,[(.099*d,0),(.134*d,-.004),(.091*d,-.282),(.164*d,-.3)],.004,.012)
        panel("Collar",lit,[(.006*d,.017),(.089*d,.025),(.011*d,-.086),(.114*d,-.041)],.012,.013)
        panel("Piping",welt,[(.007*d,.017),(.011*d,.018),(.012*d,-.087),(.016*d,-.085)],.019)
    bits=[]
    for i in range(4):
        z=-.103-.061*i
        p=V(.002,front(.002,z)+.007,z)
        bits.extend([put(disk(.01,.004,m["brass"],15),p,rot(RIGHT,-90)),
                     put(disk(.006,.002,welt,12),p+FWD*.004,rot(RIGHT,-90))])
    for i in range(21):
        z=-.10-.011*i
        bits.append(put(box("Stitch",.0012,.0014,.005,m["canvas"]),V(.012,front(.012,z)+.0065,z)))
    sh.add(combine(bits,"Studs")).parent=root


def views(*cuts):
    from hands_lib import b2g
    return [dict(at=t,eye=b2g(eye),look=b2g(look),eyePortrait=b2g(phone)) for t,eye,look,phone in cuts]


class Offer(Town):
    actor="hero"
    options=SET
    nodes=["n5"]
    partnerTake="accept"
    variants=[dict(index=4,kind="shoulder"),dict(index=5,kind="leftCoat"),dict(index=6,kind="emptyCoat")]
    seconds=2.8
    step=.064
    side=V(.82,.565,1.39),V(.001,.51,1.167)
    eye,look=V(-.533,.615,1.61),V(.001,.516,1.201)
    eye_portrait=V(-1.02,.697,1.844)
    delay=0
    injured=food=pocket=False

    def lean(self,t):
        k=bump(t,self.delay+.12,self.delay+1.06,self.delay+1.68,self.delay+2.55)
        return self.look_down(6+9*k,10)

    def transfer(self,t):
        u=t-self.delay
        reach=ease(u,.136,1.263)
        pull=ease(u,1.54,2.644)
        p=V(.064,.30,1.199).lerp(V(0,.51,1.302),reach).lerp(V(-.04,.671,1.192),pull)
        p.z+=.039*sin(pi*pull)-.014*ease(u,1.28,1.52)+.004*sin(5*t)
        if self.injured or self.food:p.x*=-1
        flutter=sin(7*u)*sin(pi*reach)+sin(7.5*u)*sin(pi*pull)
        return anchor(p,rot(UP,(-1 if self.injured else 1)*(32-8*reach+11*pull))@rot(FWD,5*flutter+(1 if self.injured else -1)*(6-6*reach-5*pull))@
                      rot(RIGHT,-8*sin(pi*reach)-6*sin(pi*pull)+2*flutter))

    def grip(self,t,giver):
        left=self.injured or self.food
        x=(-1 if left else 1)*(.081 if giver else -.081)
        return self.transfer(t)@V(x,.007,-.009)

    def wrapped(self,t):
        return V(.074,.224+.005*sin(4*t),1.236),rot(UP,59)@rot(RIGHT,25)

    def build(self):
        oilskin(self,self.group("Oilskin",self.transfer))
        if self.injured:dressing(self,self.wrapped)

    def hand(self,s,t):
        if self.injured and s=="r":
            p,q=self.wrapped(t)
            return self.at(s,p-q@UP*.022,q@FWD,-q@UP),1
        if s!=("l" if self.injured or self.food else "r"):return None,0
        k=ease(t-self.delay,1.568,2.39)
        sign=1 if s=="r" else -1
        p=arc(self.grip(t,True),V(.243*sign,.28,1.053),k,.083)
        return self.at(s,p,V(-.43*sign,1,-.38),V(-sign*.58,-.38,-1),"pinch@pinch"),1

    def grips(self,t):
        return [("r" if self.injured or self.food else "l","relax",1),
                ("l" if self.injured or self.food else "r","pinch",1-.86*ease(t-self.delay,1.48,1.87))]


class Accept(Offer):
    actor="player"
    def build(self):
        pass

    def hand(self,s,t):
        sign=1 if s=="r" else -1
        if s!=("l" if self.injured or self.food else "r"):return None,0
        k=ease(t-self.delay,.437,1.347)
        start=V(.227*sign,.26,1.107)
        if self.pocket:
            touch=bump(t,.156,.835,1.39,1.91)
            start=start.lerp(V(.138,.097,1.044),touch)
            start.z+=.015*sin(8*t)*touch
        p=arc(start,opposite(self.grip(t,False)),k,.081)
        return self.at(s,p,V(-.36*sign,1,-.29),V(-.55*sign,-.49,-1),"pinch@pinch"),1

    def grips(self,t):
        return [("l" if self.injured or self.food else "r","pinch",.21+.79*ease(t-self.delay,1.064,1.464))]


class LeftCoat(Offer):
    partnerTake="acceptLeft"
    injured=True
    eye,look=V(.57,.564,1.603),V(.006,.469,1.199)
    eye_portrait=V(1.11,.628,1.821)


class AcceptLeft(Accept):
    injured=True


class EmptyCoat(Offer):
    partnerTake="feelPocket"
    pocket=True
    delay=1.844
    seconds=4.57
    options=dict(SET,deskFill=[-.92,1.97,-.73],views=views((0,V(-.611,.513,1.093),V(-.18,.858,1.036),V(-.936,.182,1.187)),
                                 (1.785,Offer.eye,Offer.look,Offer.eye_portrait)))


class FeelPocket(Accept):
    pocket=True
    delay=EmptyCoat.delay
    seconds=EmptyCoat.seconds


class Shoulder(Offer):
    partnerTake="lastCrumb"
    food=True
    delay=1.62
    seconds=7.56
    options=dict(SET,views=views((0,V(-.962,.228,1.63),V(.001,.664,1.512),V(-1.876,.257,1.764)),
                                 (1.453,Offer.eye,Offer.look,Offer.eye_portrait),
                                 (4.651,V(-.52,.403,1.534),V(-.069,.779,1.503),V(-.867,.01,1.518))))


class LastCrumb(Accept):
    food=True
    seconds=Shoulder.seconds
    delay=Shoulder.delay
    options=dict(SET,carryProps=True)

    def lean(self,t):
        d=super().lean(t)
        d["head"]=rot(UP,26*(1-ease(t,0,1.17)))@rot(RIGHT,-6-12*bump(t,3.98,5.04,6.26,6.64)+5*bump(t,6.68,6.94,7.19,7.52))
        return d

    def measure_pose(self):
        self.lips=[]
        for f,_ in self.stage.times():
            row=self.a.evaluate(f,["Bip01 MUpperLip","Bip01 MBottomLip"])
            self.lips.append(sum((m.translation for m in row.values()),V(0,0))*.5+V(.014,self.step+.009,-.003))

    def bite(self,t):
        k=bump(t,4.738,5.875,6.156,7.075)
        p=V(.196,.262,1.235)
        return p.lerp(self.lips[round(t*self.stage.fps)],k)+V(.023,.132,.026)*sin(pi*k)

    def build(self):
        crust=material("Soaked crust",(.335,.142,.046,1),.8)
        m=material("Crumb",(.782,.56,.303,1),.96)
        loaf=lathe("Bread",[(.021,-.015),(.032,-.01),(.033,.014),(.023,.02)],11,crust)
        for i,v in enumerate(loaf.data.vertices):
            v.co.z+=.006*sin(91*i)
            v.co.x*=1.23+.16*cos(17*i)
        crumb=put(disk(.027,.013,m,11),UP*.011)
        for i,v in enumerate(crumb.data.vertices):
            v.co.x*=1.2+.22*sin(32*i)
            v.co.z+=.004*cos(31*i)
        piece=combine([loaf,crumb],"Last bite")
        self.add(piece,lambda t:pose_m(self.bite(t),rot(RIGHT,-58),(.001+1-ease(t,5.937,6.139),)*3))

    def hand(self,s,t):
        if s=="l":return super().hand(s,t)
        p=self.bite(t)+V(.002,.003,-.006)
        return self.at(s,p,V(-.48,.01,.95),V(-.62,-.91,-.04),"pinch@pinch"),1

    def grips(self,t):
        return super().grips(t)+[("r","pinch",1-.82*ease(t,6.16,6.93))]


SHOTS.update(give=Offer,accept=Accept,leftCoat=LeftCoat,acceptLeft=AcceptLeft,
             emptyCoat=EmptyCoat,feelPocket=FeelPocket,shoulder=Shoulder,lastCrumb=LastCrumb)

# 秤台上的交接。两个人共用一个中心，布边绕各自的折痕翻过去。
def bundle_at(t):
    k=ease(t,1.34,2.77)
    return arc(L(-.041,.067,.166),L(.012,-.034,.049),k,.028)


class Napkin(Town):
    actor="elsie"
    nodes=["shot"]
    partnerTake="releaseParcel"
    seconds=6.9
    step=.082
    eye,look=L(.192,.295,.557),L(0,-.013,.079)
    eye_portrait=L(.305,.288,1.113)
    side=L(.735,-.014,.261),look
    options=dict(SET,guest=True)

    def edge(self,d,t):
        k=ease(t,2.94,4.179) if d==-1 else ease(t,4.34,5.64)
        return anchor(L(.012+.123*d,-.034,.008+.078*k+.012*(d==1)*k),
                      rot(FWD,-d*(179 if d==-1 else 176)*k))

    def build(self):
        m=self.M
        cloth=material("Washed linen",(.791,.709,.534,1),.98)
        selvedge=material("Blue thread",(.15,.202,.24,1),.81)
        self.part(box("Scale",1.17,.69,.07,m["wood"]),L(0,0,-.073))
        for d in (-1,1):
            self.part(box("Lip",1.17,.018,.009,m["brass"]),L(0,.325*d,-.006))
        # 剧场将现有道具挂到此节点。预览时用同尺寸的包裹代替。
        socket=self.group("Parcel",lambda t:anchor(bundle_at(t),rot(UP,8-12*ease(t,.98,2.67))))
        dummy=box("Check",.192,.101,.06,m["iron"],-.03)
        dummy.parent=socket
        self.debug.append(dummy)
        self.part(box("Cloth",.247,.242,.007,cloth),L(.012,-.034))
        for d in (-1,1):
            flap=self.group("Fold",lambda t,d=d:self.edge(d,t))
            vs,fs=[],[]
            for i in range(19):
                for j in range(19):
                    vs.append(V(d*.202*i/18,.24*(j/18-.5),.0028*sin(.88*j+.3*i)+.002*cos(i+j)))
                    n=len(vs)-1
                    if i*j:fs.append((n-20,n-1,n,n-19))
            ob=mesh_obj("Linen",vs,fs,cloth)
            for poly in ob.data.polygons:poly.use_smooth=True
            self.part(ob,V(0,0),root=flap)
            self.part(box("Hem",.008,.24,.007,selvedge,-.003),V(d*.184,0),root=flap)
            def crease(t,d=d):
                h=self.edge(d,t).translation.z-1.086
                return pose_m(L(.012+.123*d,-.034),rot(UP,0),(1,1,h+.003))
            self.add(box("Turn",.007,.24,1,cloth),crease)

    def hand(self,s,t):
        d=1 if s=="r" else -1
        k=ease(t,.28,1.12)
        p=arc(L(.226*d,-.166,.084),bundle_at(t)+V(.086*d,-.027,.001),k,.046)
        a,b=(2.76,2.971) if d<0 else (3.49,4.32)
        q=self.edge(d,t)@V(.19*d,-.015,.009)
        p=arc(p,q,ease(t,a,b),.082)
        last=4.21 if d<0 else 5.67
        p=arc(p,L(.236*d,-.143,.081),ease(t,last,last+.859),.089)
        return self.pinch(s,p)

    def lean(self,t):
        return self.look_down(11+14*bump(t,.1,.97,2.213,3.407),18)

    def grips(self,t):
        return [(s,"pinch",.24+.76*bump(t,.29,1.11,end,end+.31)) for s,end in (("l",4.16),("r",5.66))]


class ReleaseParcel(Town):
    seconds=Napkin.seconds
    nodes=["shot"]
    step=.067
    options=SET
    eye,look=L(.412,.177,.37),L(0,-.061,.139)

    def build(self):
        pass

    def hand(self,s,t):
        if s=="l":return None,0
        p=arc(opposite(bundle_at(t)+V(-.022,.032,.011)),L(.199,-.214,.144),ease(t,1.207,2.167),.085)
        return self.pinch(s,p)

    def grips(self,t):
        return [("r","grip",1-.91*ease(t,1.084,1.441))]


class Escapement(Town):
    nodes=["learn_hands"]
    seconds=7.65
    step=.068
    options=DESK
    eye,look=L(-.067,-.213,.385),L(0,-.046,.029)
    eye_portrait=L(-.08,-.199,.857)
    side=L(.472,-.074,.167),look
    seat=L(.018,-.028,.03)

    def wheel(self,r,teeth):
        m=self.M
        parts=[disk(.008,.009,m["brass"])]
        for i in range(teeth):
            q=rot(UP,i*360/teeth)
            parts.append(put(box("Tooth",r*.219,.006,.006,m["brass"]),q@V(r,0),q))
            if i%4==0:parts.append(put(box("Spoke",r,.004,.004,m["brass"]),q@V(r*.465,0),q))
        parts.append(lathe("Rim",[(r-.005,0),(r,0),(r,.006),(r-.005,.006),(r-.005,0)],36,m["brass"],False))
        return combine(parts,"Wheel")

    def fit(self,t):
        p=arc(L(.114,-.112,.004),self.seat,ease(t,.384,2.205),.054)
        p.z+=.071*bump(t,2.556,3.313,3.852,4.824)
        turn=180*(1-ease(t,3.013,3.87))
        return anchor(p,rot(UP,158*max(t-5.22,0))@rot(FWD,turn))

    def build(self):
        m=self.M
        clock(self,L(-.192,.116))
        self.part(disk(.109,.015,m["wood"],48),L(-.017,-.032))
        self.part(disk(.098,.011,m["iron"],48),L(-.017,-.032,.015))
        self.part(disk(.004,.033,m["silver"]),self.seat-UP*.005)
        self.add(self.wheel(.035,24),self.fit)
        self.add(self.wheel(.044,32),lambda t:anchor(self.seat-RIGHT*.082,rot(UP,7-118.5*max(0,t-5.22))))
        for x in (-.127,.059):
            self.part(disk(.014,.003,m["copper"]),L(x,-.154,.001))
        pivot=L(-.025,.027,.039)
        self.add(box("Pendulum",.005,.074,.006,m["silver"]),lambda t:anchor(pivot,rot(UP,23*sin(19*t)*ease(t,5.27,5.56))))

    def hand(self,s,t):
        if s=="l":return self.press(s,L(-.126,-.08,.017))
        p=self.fit(t)@V(.021,0,.005)
        return self.pinch(s,arc(p,L(.149,-.13,.089),ease(t,4.862,5.429),.038))

    def grips(self,t):
        return [("r","pinch",1-.8*ease(t,4.819,5.32)),("l","flat",1)]


SHOTS.update(napkin=Napkin,releaseParcel=ReleaseParcel,escapement=Escapement)

class PocketWeight(Town):
    """袋口贴合外套。中间受力下坠，袋角留在侧缝。"""
    body=True
    nodes=["n1"]
    seconds=4.46
    step=.078
    eye,look=V(.57,.489,1.169),V(.111,.129,1.012)
    eye_portrait=V(.683,.632,1.222)
    side=V(.893,-.022,1.021),look
    options=dict(keepPose=True)
    inside=False

    def depth(self,t):
        if self.inside:return .024+.013*ease(t,.272,1.06)
        return .027*ease(t,.192,1.417)-.005*ease(t,2.1,3.8)

    def shell(self,u,v):
        # 横向包住腰线，底部随重量鼓起，袋口与里衬有不同的弧度。
        a=(36+u*(38 if self.female else 32))*pi/180
        k=max(0,1-u**4)
        r=self.radius+(.008 if self.female else .013)*v
        puff=(.041+.029*sin(pi*v)-.006*v) if self.inside else (.015+.021*v)
        pleat=.003*sin(u*11-6*v)*(.3+v)+.006*sin(6*u+4*v)*v+.01*max(0,1-abs(u+.46-.42*v)*2.5)
        r+=k*(puff*(1-v**10)+pleat)-.019*abs(u)**9-.011*v**9
        return V(r*sin(a),r*cos(a),-.153*v-.012*k-.018*k*v-.011*u)

    def build(self):
        # 从两份衣装网格在大腿根上方的横截面分别量得，避免按身高等比缩放。
        self.female="Female" in self.a.arm.name
        hip=self.a.bone_world(0,"thigh_r")
        self.radius=.139 if self.female else .17
        self.top=hip.z+(.198 if self.female else .202)
        fabric=(.19,.12,.083,1) if self.female else (.025,.025,.031,1)
        cloth=material("Tailored wool",fabric,.95)
        shadow=material("Pocket lining",(.012,.008,.006,1),.93)
        def shade(z):
            return material("Seam",tuple(c*z for c in fabric[:3])+(1,),.89)
        piping,thread=shade(.45),shade(2.11)
        def cut(name,fn,n,m,mat):
            verts,faces,uv=[],[],[]
            for j in range(m+1):
                for i in range(n+1):
                    verts.append(fn(i*2/n-1,j/m))
                    uv.append((i/n,j/m))
                    if i*j:
                        k=len(verts)-1
                        faces.append((k-n-2,k-n-1,k,k-1))
            obj=mesh_obj(name,verts,faces,mat,uv)
            for poly in obj.data.polygons:poly.use_smooth=True
            return obj
        def drop(t):
            return anchor(V(0,0,self.top-self.depth(t)))
        g=self.group("Pocket",drop)
        self.part(cut("Gusset",self.shell,26,16,cloth),V(0,0),root=g)
        def recess(u,v):
            p=self.shell(u,0)
            return p*(1-.39*v)-UP*(v*.013)
        self.part(cut("Mouth",recess,24,2,shadow),V(0,0),root=g)
        def seam(u,v):
            return self.shell(u,v)+V(.618,.786)*.002
        for a,b,mat in [(0,.019,piping),(.02,.031,thread),(.032,.105,cloth),(.106,.121,piping),(.925,.943,piping),(.91,.92,thread)]:
            obj=cut("Welt",lambda u,v:seam(u,a+(b-a)*v),24,2,mat)
            self.part(obj,V(.001*a,.001*a),root=g)
        for side in (-1,1):
            self.part(cut("Binding",lambda u,v:seam(side*.875+u*.013,v),1,12,piping),V(0,0),root=g)

    def hand(self,s,t):
        if s=="l":return None,0
        n=V(.612,.791)
        if self.inside:
            point=n*(self.radius+.041)+UP*(self.top-self.depth(t)-.022-.02*ease(t,.14,1.05))
            return self.at(s,point,V(-.21,.17,-1),-n),1
        touch=ease(t,.014,.816)
        point=self.shell(.181,.157)+V(0,0,self.top-self.depth(t))+.04*n
        point=arc(point+V(.066,.041,-.052),point,touch,.065)
        return self.at(s,point,V(-.251,.31,-1),-n),1

    def grips(self,t):
        return [("r","grip",.51+.45*ease(t,.14,.903))] if self.inside else [("r","flat",.902)]


class InsidePocket(PocketWeight):
    nodes=["draw"]
    inside=True
    seconds=2.74
    eye,look=V(.538,.444,1.235),V(.127,.131,1.016)
    eye_portrait=V(.642,.575,1.286)


SHOTS.update(pocketWeight=PocketWeight,insidePocket=InsidePocket)
