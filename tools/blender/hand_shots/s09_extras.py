"""黎明：同句内先卸名牌再递收条。两种结局共用合账本、斟茶的动作。"""
from hands_lib import UP, arc, ease, rot
from hand_shots.common import FWD, RIGHT, L, V, box
from hand_shots.s02 import Town, anchor, disk, lettering, BARE
from hand_shots.s07 import hoop


class Hall(Town):
    actor="elsie"
    nodes=["district"]
    seconds=5.81
    step=.084
    eye,look=L(-.008,-.15,.591),L(.012,-.054,.037)
    eye_portrait=L(-.008,-.178,1.174)
    options=BARE

    def sign(self,t):
        k=ease(t,.486,1.936)
        return anchor(arc(L(-.031,-.138,.061),L(.012,.005,.022),k,.045),rot(UP,11*(1-k)))

    def hammer(self,t):
        rise=0
        for a,b in [(2.289,3.012),(3.237,3.845),(4.031,4.657)]:
            rise+=ease(t,a,b-.18)*(1-ease(t,b-.18,b))
        return anchor(arc(L(.223,-.138,.026),L(.169,.056,.049+rise*.092),ease(t,1.76,2.38),.09)
                      +V(.081,-.13,.089)*ease(t,4.721,5.567),
                      rot(UP,15)@rot(RIGHT,-26*rise))

    def build(self):
        m=self.M
        for i in range(-4,5):
            self.part(box("Oak",1.56,.116,.038,m["wood"]),L(0,i*.118,-.039))
        self.part(box("Frame",.492,.217,.022,m["dark"]),L(.012,.005))
        sign=self.group("Sign",self.sign)
        self.part(box("Edge",.429,.163,.012,m["brass"]),V(0,0),root=sign)
        self.page("Name",lettering("HALL  TRANSPORT","#ffe3ac","#193938","bold 68px Georgia"),
                  .412,.15,V(0,0,.013),root=sign)
        for d in [-1,1]:
            self.part(disk(.008,.003,m["iron"]),V(.185*d,-.054,.014),root=sign)
        self.add(disk(.006,.026,m["silver"]),lambda t:anchor(L(.169,.056,.022-.012*ease(t,2.87,4.73))))
        h=self.group("Mallet",self.hammer)
        self.part(box("Head",.038,.036,.087,m["iron"]),V(0,0),root=h)
        self.part(box("Shaft",.021,.193,.018,m["wood"]),V(0,-.099,.033),root=h)

    def hand(self,s,t):
        if s=="l":return self.press(s,self.sign(t)@V(-.173,-.012,.013))
        p=self.hammer(t)@V(0,-.129,.042)
        q=self.sign(t)@V(.188,-.037,.012)
        return self.pinch(s,arc(q,p,ease(t,1.219,1.761),.041))

    def grips(self,t):
        return [("r","grip",.47+.53*ease(t,1.32,1.819)),("l","flat",1)]


class Unmount(Town):
    nodes=["end_seat"]
    seconds=2.93
    step=.073
    nextTake="receipt"
    eye,look=L(-.015,-.228,.527),L(.013,-.119,.046)
    eye_portrait=L(-.007,-.234,.958)

    def plate(self,t):
        return anchor(arc(L(0,-.019,.024),L(.038,-.283,.041),ease(t,1.224,2.881),.071),
                      rot(RIGHT,-14*ease(t,.85,1.62))@rot(UP,-11*ease(t,1.32,2.72)))

    def build(self):
        m=self.M
        self.part(box("Foot",.353,.137,.02,m["wood"]),L(0,-.019))
        plate=self.group("BrassPlate",self.plate)
        self.part(box("Brass",.311,.092,.012,m["brass"]),V(0,0),root=plate)
        self.page("Engraving",lettering("VICTOR","#432a13","#dfb663","bold 119px Georgia"),
                  .295,.081,V(0,0,.013),root=plate)
        for d in [-1,1]:
            self.part(disk(.006,.003,m["iron"]),V(.137*d,0,.014),root=plate)
            self.part(disk(.004,.003,m["dark"]),L(.137*d,-.019,.02))

    def hand(self,s,t):
        d=1 if s=="r" else -1
        p=self.plate(t)@V(.148*d,-.021,.006)
        return self.pinch(s,arc(p+V(.057*d,-.132,.068),p,ease(t,.04,.786),.026))

    def grips(self,t):
        return [(s,"pinch",ease(t,.36,.867)) for s in "lr"]


class CloseBook(Town):
    actor="elsie"
    nodes=["sister"]
    seconds=2.39
    step=.067
    options=dict(BARE,prelude=True)
    eye,look=L(.147,-.331,.461),L(-.022,-.032,.04)
    eye_portrait=L(.055,-.214,1.148)

    def cover(self,t):
        return anchor(L(-.045,.014,.028),rot(FWD,178*ease(t,.835,2.293)))

    def keys(self,t):
        k=ease(t,.27,1.41)
        return anchor(arc(L(.151,-.11,.013),L(.186,-.523,-.151),k,.145),rot(RIGHT,-81*k))

    def build(self):
        m=self.M
        self.part(box("Desk",1.56,.798,.061,m["wood"]),L(0,.103,-.063))
        self.part(box("Bottom",.189,.23,.004,m["cord"]),L(.048,.014))
        self.part(box("Block",.179,.215,.022,m["paper"]),L(.044,.014,.005))
        self.page("Accounts","receipt",.174,.21,L(.045,.014,.028))
        cover=self.group("Lid",self.cover)
        self.part(box("Binding",.187,.23,.01,m["dark"],-.011),V(-.093,0),root=cover)
        self.page("Inside","receipt",.17,.216,V(-.091,0),root=cover)
        self.page("Ledger",lettering("LEDGER","#deb66f","#473427"),.129,.053,V(-.093,.036,-.012),
                  rot(FWD,180),root=cover)
        keys=self.group("Keys",self.keys)
        self.part(hoop(.024,.003,m["brass"]),V(0,0),root=keys)
        for i in [-1,1]:
            self.part(hoop(.011,.003,m["brass"]),V(.013*i,.021),root=keys)
            self.part(box("Stem",.006,.061,.006,m["brass"]),V(.013*i,.061),root=keys)
            self.part(box("Bit",.019,.014,.006,m["brass"]),V(.013*i+.006,.087),root=keys)

    def hand(self,s,t):
        if s=="l":return self.pinch(s,self.cover(t)@V(-.163,-.071,.009))
        p=self.keys(t)@V(.009,-.018,.002)
        return self.pinch(s,arc(p+UP*.039,p,ease(t,0,.27),.01))

    def grips(self,t):
        return [("r","grip",ease(t,.114,.425)),("l","pinch",1)]


SHOTS=dict(signHall=Hall,removeName=Unmount,tea=CloseBook)
