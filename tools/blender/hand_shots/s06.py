"""暴雨中的拖船道。桩和铁箍取自运河布景，灯、箱和人物在各自局部坐标里烘焙。"""
from math import sin, cos, pi
from hands_lib import UP, arc, bump, ease, material, mesh_obj, pose_m, rot
from hand_shots.common import FWD, RIGHT, V, box, lathe
from hand_shots.s02 import Town, put, combine, anchor, stick, disk, lettering, I, BARE
from hand_shots.s05 import dressing, views
from hand_shots.s07 import hoop

SCENE = "s06_storm"
CLIP_PREFIX = "hands_towpath_"
SHOTS = {}
BANK = dict(BARE,quay=[-.66,.294,3.425,0])
PILE = V(-.34,.515,-.246)
SURGE = V(.25,1.267,.147),PILE+V(0,0,.151),V(.204,1.91,.236)


class Flood(Town):
    """水位线。现有木桩下两道箍在世界高度 -0.16 和 0.048，保留原来的水面着色器。"""
    seconds=2.54
    nodes=["n1"]
    variants=[dict(index=0,kind="toe"),dict(index=1,kind="pocketCheck")]
    options=BANK
    body=True
    eye,look,eye_portrait=SURGE
    side=V(.74,.67,.324),V(-.141,.365,.155)

    def build(self):
        # 铁箍外沿和压铆。缩略预览以灰柱代替游戏木桩。
        self.debug.append(put(disk(.159,1.67,self.M["wood"]),PILE-UP*.793))
        self.debug.append(put(box("Bank",2,1.45,.3,self.M["wood"]),V(0,-.309,-.3)))
        steel=material("Wet steel",(.182,.166,.142,1),.29,.55)
        bits=[]
        for dz in [0,.702,.832]:
            p=PILE+UP*dz
            bits.append(put(lathe("Iron",[(.17,-.028),(.175,-.023),(.175,.021),(.17,.028)],36,steel,False),p))
            for i in range(10):
                q=rot(UP,i*36)
                bits.append(put(disk(.009,.009,self.M["brass"],8),p+q@FWD*.174,q@rot(RIGHT,-90)))
        self.add(combine(bits,"Rivets"))
        # 雨水从铁箍下沿分几股落下，长短错开。
        water=material("Runoff",(.33,.51,.575,1),.24,.19)
        for i in range(5):
            p=PILE+rot(UP,i*26-62)@FWD*.174+UP*.673
            def drop(t,i=i,p=p):
                k=(t*(1.46+i*.19)+i*.35)%1
                return pose_m(p-UP*(.752*k*k),I,(1,1,.002+.056*k))
            self.add(disk(.0017,1,water,5),drop)

    def lean(self,t):
        return self.look_down(11+1.6*sin(3*t),25)

    def hand(self,s,t):
        if s=="l":return None,0
        return self.at(s,V(.261,.126+.022*sin(3*t),.868),V(-.11,.42,-1),-RIGHT),1

    def grips(self,t):
        return [("r","relax",1)]


class Toe(Flood):
    seconds=9.18
    eye,look=V(.778,.783,.424),V(.038,.28,.112)
    eye_portrait=V(1.217,.849,.586)
    options=dict(BANK,views=views((0,*SURGE),
                     (2.96,V(.59,1.244,1.485),V(0,.15,1.498),V(.943,1.575,1.582)),
                     (5.977,eye,look,eye_portrait)))

    def lean(self,t):
        reach=ease(t,6.064,7.503)-.32*ease(t,8.05,8.93)
        lift=bump(t,6.029,6.733,7.134,7.731)+.28*bump(t,7.901,8.11,8.14,8.355)
        lean=self.look_down(10+5*ease(t,2.7,4.55),16)
        lean.update(head=rot(UP,-36+56*ease(t,3.093,5.08))@rot(RIGHT,-8-25*ease(t,4.739,5.92)),
                    thigh_r=rot(RIGHT,17*reach+11*lift),
                    calf_r=rot(RIGHT,-12*reach-21*lift),
                    foot_r=rot(RIGHT,-14*reach+21*lift))
        return lean

    def hand(self,s,t):
        if s=="l":return None,0
        k=bump(t,3.76,5.659,7.21,8.643)
        p=V(.26+.114*k,.115+.13*k,.94+.193*k)
        return self.at(s,p,V(.24,.57,-.85),V(-1,0,-.69)),1


class PocketCheck(Flood):
    seconds=2.94
    eye,look=V(.72,.483,1.102),V(.128,.17,1.014)
    eye_portrait=V(.994,.74,1.15)
    options=dict(BANK,views=views((0,*SURGE),(.872,eye,look,eye_portrait)))
    step=.064
    side=V(.77,.217,1.27),look

    def lean(self,t):
        return self.look_down(6,23)

    def hand(self,s,t):
        if s=="l":return None,0
        touch=bump(t,.895,1.559,2.156,2.849)
        p=V(.25,.263,1.126).lerp(V(.135,.095,1.049+.012*cos(11*t)),touch)
        return self.at(s,p,V(-.36,1,-.29),V(-.55,-.49,-1),"pinch@pinch"),1

    def grips(self,t):
        return [("r","pinch",.21)]


SHOTS.update(flood=Flood,toe=Toe,pocketCheck=PocketCheck)


class Lantern(Town):
    body=True
    options=dict(BARE,hideActor=True)
    nodes=["lamp"]
    seconds=2.9
    eye,look=V(-.106,-.313,1.614),V(.021,.507,1.424)
    eye_portrait=V(.01,-1.314,1.764)
    side=V(.833,.332,1.517),look
    pivot=V(.131,.435,1.481)
    phase=0

    def swing(self,t):
        u=t+self.phase
        return anchor(self.pivot,rot(FWD,14*sin(3.82*u)+2*cos(7*u))@rot(RIGHT,5*sin(3.82*u+.7))@
                      rot(UP,7*sin(2.12*u)))

    def build(self):
        m=self.M
        timber=material("Tarred post",(.115,.064,.035,1),.69)
        enamel=material("Bottle green",(.031,.094,.084,1),.32,.37)
        br=m["brass"]
        bits=[put(box("Sign post",.084,.078,2.1,timber),V(-.063,.531,-.37)),
              put(box("Finger board",.586,.039,.127,timber),V(0,.486,1.562))]
        for x in (-.249,.249):
            bits.append(stick(V(x,.462,1.627),V(x,.45,1.627),.006,br))
        # 从牌柱向路面伸出的锻铁钩，环在弯钩最低点转。
        pts=[V(-.064,.51,1.51),V(-.061,.435,1.508),V(.088,.435,1.508),
             V(.109,.435,1.487),V(.13,.435,1.481),V(.149,.435,1.495),V(.157,.435,1.518)]
        bits.extend(stick(a,b,.009,m["iron"],12) for a,b in zip(pts,pts[1:]))
        self.add(combine(bits,"Sign"))
        self.page("Arrow",lettering("TOWPATH   /   BANK  →","#ffdfa3","#23392e","bold 98px Georgia"),
                  .576,.113,V(0,.465,1.626),rot(RIGHT,90))
        self.binding()
        root=self.group("Pendulum",self.swing)
        globe=material("Amber light",(.992,.484,.086,1),.18)
        bsdf=globe.node_tree.nodes["Principled BSDF"]
        bsdf.inputs["Emission Color"].default_value=(1,.471,.106,1)
        bsdf.inputs["Emission Strength"].default_value=2.17
        pieces=[put(hoop(.036,.004,br,32),V(0,0,-.034),rot(FWD,90)),
                lathe("Crown",[(.074,-.128),(.074,-.12),(.04,-.102),(.037,-.078),(.021,-.077),(.016,-.065)],32,enamel),
                lathe("Oil tank",[(.069,-.322),(.074,-.306),(.072,-.281),(.056,-.262)],32,enamel),
                lathe("Chimney",[(.04,-.268),(.052,-.238),(.055,-.206),(.042,-.13),(.044,-.123)],32,globe)]
        for x in (-1,1):
            pts=[V(.059*x,0,-.289),V(.081*x,0,-.258),V(.082*x,0,-.128),V(.043*x,0,-.098)]
            pieces.extend(stick(a,b,.008,enamel,12) for a,b in zip(pts,pts[1:]))
            # 防护丝绕过玻璃最鼓的地方。
            wire=[V(x*.056,-.033,-.273),V(x*.029,-.055,-.238),V(0,-.061,-.205),
                  V(-x*.026,-.058,-.166),V(-x*.056,-.038,-.123)]
            pieces.extend(stick(a,b,.0019,m["iron"]) for a,b in zip(wire,wire[1:]))
            pieces.append(put(hoop(.068,.003,br,28),UP*(-.308 if x==1 else -.125)))
        for j in range(12):
            q=rot(UP,j*30)
            pieces.append(stick(q@V(.035,0,-.093),q@V(.04,0,-.093),.004,br,8))
        assembly=combine(pieces,"Storm lamp")
        self.add(assembly).parent=root

    def binding(self):
        # 连续斜绕，后一圈的毛边覆盖前一圈。末端留一小截向下的压尾。
        cloth=material("Waxed rag",(.43,.252,.106,1),.52)
        vs,fs=[],[]
        section=[(-.011,0),(-.01,.0018),(-.008,.003),(.003,.002),(.011,.0006),(.012,-.001)]
        for i in range(193):
            a=i*pi/12
            for j,(dx,r) in enumerate(section):
                f=.018+r+.00145*sin(5*a+i*.061)+.00082*cos(3*a+87*dx)
                vs.append(V(-.040+i*.014/24+dx+.003*cos(a),.435+f*sin(a),1.508+f*cos(a)))
                k=len(vs)-1
                if i*j:fs.append((k-7,k-6,k,k-1))
        ob=mesh_obj("Tight binding",vs,fs,cloth)
        for poly in ob.data.polygons:poly.use_smooth=True
        self.add(ob)
        self.part(box("Tucked end",.018,.006,.034,cloth),V(-.034,.425,1.469),rot(FWD,-21))


class Hook(Lantern):
    nodes=["lamp_look"]
    variants=[dict(index=1,kind="binding")]
    seconds=1.86
    phase=Lantern.seconds
    eye,look=V(.144,.088,1.429),V(.064,.434,1.479)
    eye_portrait=V(.424,-.051,1.421)
    options=BARE
    side=V(.43,.189,1.58),look

    def hand(self,s,t):
        if s=="l":return None,0
        k=ease(t,.06,1.508)
        p=V(.069,.409,1.505)+V(.086,-.041,-.131)*(1-k)
        return self.at(s,p,V(-.451,.69,.66),V(-.9,.37,-.3),"tip@point"),1

    def grips(self,t):
        return [("r","point",1)]


class Binding(Hook):
    seconds=1.8
    phase=Hook.phase+Hook.seconds
    eye,look=V(-.043,.184,1.58),V(.035,.426,1.496)
    eye_portrait=V(-.347,.013,1.627)

    def hand(self,s,t):
        if s=="l":return None,0
        k=ease(t,.067,1.347)
        p=V(.069-.094*k,.409,1.505+.001*cos(43*k))+V(.054,-.057,-.084)*ease(t,1.39,1.842)
        return self.at(s,p,V(-.451,.69,.66),V(-.9,.37,-.3),"tip@point"),1


SHOTS.update(lantern=Lantern,hook=Hook,binding=Binding)

# 箱体的原点设在提手中央。提手、手指和挂肩的宽带都从这个点出发。
def cell(sh,root):
    m=sh.M
    oak=material("Oak",(.166,.068,.025,1),.43)
    dark=material("Ends",(.084,.034,.014,1),.52)
    copper=material("Bronzed straps",(.401,.219,.095,1),.41,.63)
    leather=material("Grip leather",(.072,.041,.018,1),.66)
    bits=[box("Body",.4,.225,.203,dark,-.335),put(box("Lid",.41,.231,.028,oak),V(0,0,-.132))]
    for d in (-1,1):
        for i in range(3):
            bits.append(put(box("Stave",.393,.005,.064,oak),V(0,.114*d,-.332+.066*i)))
        x=.144*d
        bits.extend([put(box("Strap",.033,.245,.242,copper),V(x,0,-.34)),
                     put(disk(.021,.104,m["iron"]),V(x,0,-.099)),
                     put(disk(.027,.014,copper),V(x,0,-.099)),
                     put(disk(.021,.015,copper),V(x,0,.001))])
        for h in (-1,1):
            for z in (-.31,-.15):
                bits.append(stick(V(x,h*.121,z),V(x,h*.128,z),.006,m["silver"],10))
            bits.append(put(box("Corner",.025,.028,.03,m["iron"]),V(.193*d,.104*h,-.336)))
        for z in (-.322,-.149):
            bits.append(put(box("Edge",.014,.23,.012,copper),V(.199*d,0,z)))
    bits.append(stick(V(-.15,0),V(.15,0),.017,leather,18))
    for x in (-.111,0,.111):
        bits.append(stick(V(x-.005,0),V(x+.005,0),.019,copper,16))
    sh.part(combine(bits,"Accumulator"),V(0,0),root=root)
    sh.page("Cell",lettering("CELL  12","#282821","#deb879","bold 112px Georgia"),
            .215,.09,V(0,.118,-.229),rot(UP,180)@rot(RIGHT,90),root)


class Load(Town):
    actor="hero"
    body=True
    injured=False
    side=V(.853,.186,1.485),V(0,.228,1.256)
    eye,look=V(.316,1.635,1.568),V(.051,.246,1.304)
    eye_portrait=V(.404,2.964,1.62)
    options=BARE

    def lean(self,t):
        return self.look_down(11+1.5*sin(5*t),9)

    def motion(self,t):
        # 横向位置、抬离肩头的程度、提手高度
        return -1,0,1.326+.012*sin(5*t)

    def handle(self,t):
        x,lift,z=self.motion(t)
        return anchor(V(.249*x,.322+.103*lift,z),rot(UP,-x*9)@rot(FWD,x*5+1.77*sin(5.1*t)))

    def measure_pose(self):
        # 用两肩实际高度校准压在外套上的带子。换肩时先向前提离肩头，再过胸前。
        self.pads=[]
        for f,t in self.stage.times():
            row=self.a.evaluate(f,["upperarm_l","upperarm_r","clavicle_l","clavicle_r"])
            self.pads.append([row["upperarm_"+s].translation.lerp(row["clavicle_"+s].translation,.38)
                              +V(0,.012,.075) for s in ("l","r")])

    def pad(self,t):
        x,lift,z=self.motion(t)
        l,r=self.pads[round(t*self.stage.fps)]
        v=l.lerp(r,(x+1)*.5)
        return v.lerp(V(.199*x,.257,z+.182),lift)+UP*(.077*sin(pi*lift))

    def band(self,d,t,i):
        p=self.pad(t)+V(.023*d,0)
        a=self.handle(t)@V(.145*d,-.094,-.095)
        points=[a,a.lerp(p,.37)+V(0,.004,.046),a.lerp(p,.716)+V(0,.02,.032),
                p+V(0,.052,-.007),p+V(0,-.006,.002)]
        return points[i]

    def wrapped(self,t):
        p=V(.07,.184,1.206+.012*sin(5*t))
        return p,rot(UP,62)@rot(RIGHT,29)@rot(FWD,180)

    def build(self):
        cell(self,self.group("Handle",self.handle))
        leather=material("Stained shoulder sling",(.207,.108,.046,1),.51)
        trim=material("Bound leather",(.51,.298,.137,1),.52)
        # 两股宽带在肩垫两边铆合，换肩时垫片也跟着提起。
        pad=self.group("Shoulder pad",lambda t:anchor(self.pad(t)))
        self.part(box("Yoke",.089,.079,.014,leather),V(0,.022,-.007),root=pad)
        for d in (-1,1):
            self.part(disk(.006,.006,self.M["brass"],10),V(.022*d,.047,.006),root=pad)
        for d in (-1,1):
            for i in range(4):
                def piece(t,d=d,i=i):
                    p=self.band(d,t,i)
                    v=self.band(d,t,i+1)-p
                    return pose_m(p,UP.rotation_difference(v.normalized()),(1,1,v.length+.006))
                self.add(box("Sling",.038,.011,1,leather),piece)
                self.add(box("Piping",.029,.012,1,trim),piece)
        if self.injured:dressing(self,self.wrapped,True)

    def support(self,s,t):
        return 1 if s=="l" else 0

    def hand(self,s,t):
        if self.injured and s=="r":
            p,q=self.wrapped(t)
            return self.at(s,p+q@UP*.021,q@FWD,q@UP),1
        d=1 if s=="r" else -1
        weight=self.support(s,t)
        p=self.handle(t)@V(.063*d,.012,-.014)
        p=arc(V(.253*d,.127,.862),p,weight,.159)
        f=V(-.084*d,.45,-1).lerp(V(-.22*d,1,-.35),weight)
        n=V(-d,-.06,-.21).lerp(V(-.22*d,-.51,-1),weight)
        return self.at(s,p,f,n,"pinch@grip"),1

    def grips(self,t):
        return [(s,"grip",.25 if s=="r" and self.injured else .17+.83*self.support(s,t)) for s in ("l","r")]


class Left(Load):
    nodes=["n1"]
    injured=True
    seconds=2.86
    eye,look=V(-.594,1.586,1.496),V(-.09,.205,1.304)
    eye_portrait=V(-.835,2.68,1.541)
    options=dict(BANK,views=views((0,*SURGE),(.837,eye,look,eye_portrait)))

    def build(self):
        Flood.build(self)
        super().build()


class Change(Load):
    nodes=["barge_leave"]
    variants=[dict(flag="brum_hero_hand",kind="switchWrapped")]
    options=dict(BARE,quay=[4.414,.32,4.17,-1.75])
    seconds=3.28
    eye,look=V(.213,1.668,1.582),V(.001,.295,1.277)
    eye_portrait=V(.301,3.124,1.621)

    def motion(self,t):
        start=-1 if self.injured else 1
        turn=ease(t,.683,2.52)
        lift=bump(t,.302,1.189,2.003,2.842)
        z=1.332-.222*sin(pi*turn)+.042*sin(2*pi*lift)+.013*sin(5*t)
        return start*(1-2*turn),lift,z

    def support(self,s,t):
        if self.injured:return super().support(s,t)
        return ease(t,.47,1.215) if s=="l" else 1-ease(t,1.897,2.524)

    def lean(self,t):
        x,k,_=self.motion(t)
        d=self.look_down(8+14*k,11+6*k,5*x)
        d["head"]=rot(UP,-13*x)@rot(RIGHT,-10-9*k)
        return d


class ChangeWrapped(Change):
    injured=True


class Lift(Load):
    nodes=["slope"]
    seconds=1.72
    variants=[dict(flag="brum_hero_hand",kind="liftWrapped")]
    eye,look=V(.739,1.43,1.419),V(.143,.228,1.165)
    eye_portrait=V(.922,2.56,1.359)
    start=.968

    def motion(self,t):
        u=t/self.seconds
        k=ease(u,.139,.88)
        d=-1 if self.injured else 1
        return d*(.25+.75*k),1-k,self.start+(1.32-self.start)*k+.086*sin(pi*k)-.042*bump(u,.85,.914,.92,1)

    def support(self,s,t):
        if self.injured:return super().support(s,t)
        return ease(t,0,.382) if s=="r" else 1-ease(t/self.seconds,.54,.886)

    def hand(self,s,t):
        if s!="r" or self.injured or t>=.383 or self.actor=="player":
            return super().hand(s,t)
        k=self.support(s,t)
        p=arc(V(.144,.526,1.077),self.handle(t)@V(.063,.012,-.014),k,.049)
        return self.at(s,p,V(-.22,1,-.35),V(-.22,-.51,-1),"pinch@grip"),1

    def lean(self,t):
        u=t/self.seconds
        return self.look_down(11+32*(1-ease(u,.158,.859))+5*bump(u,.721,.879,.892,1),14)


class LiftWrapped(Lift):
    injured=True
    eye,look=V(-.737,1.464,1.474),V(-.092,.218,1.147)
    eye_portrait=V(-.925,2.54,1.344)


class Take(Lift):
    actor="player"
    nodes=["take"]
    seconds=2.92
    start=1.031
    eye,look=V(-.529,1.416,1.443),V(.112,.223,1.206)
    eye_portrait=V(-.887,2.452,1.552)

    def support(self,s,t):
        if s=="l":return 1-ease(t/self.seconds,.573,.877)
        return ease(t,0,.383)


SHOTS.update(carryLeft=Left,switchLoad=Change,switchWrapped=ChangeWrapped,liftLoad=Lift,
             liftWrapped=LiftWrapped,takeLoad=Take)

class March(Load):
    """踏上坡前扶住肩带，步子渐慢。岔口与坡上共用同一个扛箱动作。"""
    nodes=["slope"]
    seconds=3.63
    step=.082
    eye,look=V(-.641,1.475,1.437),V(-.111,.247,1.351)
    eye_portrait=V(-.983,2.31,1.581)

    def motion(self,t):
        beat=7*t-.683*t*t
        return -1,.024,1.326+.018*sin(beat)-.034*ease(t,.627,3.54)

    def lean(self,t):
        beat=7*t-.683*t*t
        return self.look_down(11+6*ease(t,.31,3.47)+2*sin(beat),9,3*cos(beat))

SHOTS["slow"]=March
ALIASES={"slow":[dict(scene="s05_warning",kind="carry",nodes=["n7"])]}
