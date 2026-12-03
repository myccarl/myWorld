"""Build the Greylock district over the last coastal town GLB, without Blender.

Usage: python tools/previews/coast/build_greylock.py coastal.glb game/assets/town.glb
The coastal input can be extracted from commit d319866. All new art is authored
here. World geometry, boat clearances and chart footprints share the same file.
"""
import argparse
import io
import json
import math
import random
import struct
from pathlib import Path

import numpy as np
from PIL import Image, ImageDraw, ImageFont

ROOT = Path(__file__).resolve().parents[3]
BANK = [(-420,82),(-160,84),(-123,85),(-94,91),(-67,98),(-54,84),(-40,70),
        (-28,72),(-19,88),(-8,92),(2,83),(16,66),(38,65),(60,68),
        (88,60),(112,59),(141,65),(176,72),(205,77),(420,77)]
NEAR = [(-420,38),(-165,37),(-140,-15),(-130,12),(-110,31),(-80,35),(-35,37),
        (20,36),(50,34),(82,29),(104,29),(112,22),(185,21),(215,26),(420,26)]
rng = random.Random(1924)


def at(points,x):
    for (a,y),(b,z) in zip(points,points[1:]):
        if x<=b:
            return y+(z-y)*(x-a)/(b-a)
    return points[-1][1]


def noise(image, strength, seed):
    a=np.asarray(image).astype(float);r=np.random.default_rng(seed)
    a+=r.normal(0,strength,(*a.shape[:2],1))
    return Image.fromarray(a.clip(0,255).astype('uint8'))


def bricks(w,h,bw,bh,base,mortar):
    im=Image.new('RGB',(w,h),mortar);d=ImageDraw.Draw(im)
    for j,y in enumerate(range(0,h,bh)):
        for x in range(-bw+(j%2)*bw//2,w,bw):
            shift=rng.randint(-13,12)
            colour=tuple(max(0,min(255,v+shift)) for v in base)
            d.rectangle((x+1,y+1,x+bw-1,y+bh-1),fill=colour)
            d.line((x+1,y+bh-1,x+bw-1,y+bh-1),fill=tuple(max(0,c-9) for c in colour))
    return noise(im,3,7)


def font(sz,bold=False):
    for f in (('C:/Windows/Fonts/georgiab.ttf','DejaVuSerif-Bold.ttf') if bold else ('C:/Windows/Fonts/arial.ttf','DejaVuSans.ttf')):
        try:return ImageFont.truetype(f,sz)
        except OSError:pass
    return ImageFont.load_default(size=sz)


TEXT=[
    ('GREYLOCK WHARF','CANAL CARRIERS   •   EST. 1878'),
    ("ADA’S STORES",'TEA   ·   FLOUR   ·   PROVISIONS'),
    ('HARDWARE','IRONMONGER   &   LOCKSMITH'),
    ('TOLL OFFICE','BOAT REGISTERS   ·   ENQUIRIES'),
    ('G R E Y L O C K','BRASS  &  IRON  FOUNDRY'),
    ('UNION  WORKS','CANAL   ENGINEERING   CO.'),
    ('CANAL STREET','BIRMINGHAM'),
    ('LOCK  Nº 4','GREYLOCK   BASIN'),
    ('COAL   DEPOT','WEIGHBRIDGE   ·   WHARF ROAD'),
    ('TEAS  &  PROVISIONS','FLOUR  ·  SUGAR  ·  SPICES'),
    ('POST OFFICE','LETTERS  &  TELEGRAMS'),
    ('ENTRANCE','WORKS   YARD'),
    ('REPAIRS','ROPES  •  BLOCKS'),
    ('WHARF ROAD','PUBLIC   TOWPATH'),
    ('GREYLOCK','BIRMINGHAM   1924'),
    ('LOCK KEEPER','SIGNAL   OFFICE')
]
tiles={'facade':(0,0,512,384),'roof':(516,4,1019,122),'yard':(516,132,1019,249),
       'iron':(516,260,1019,380),'bank':(4,388,508,508),'coal':(516,388,1019,508)}


def atlas():
    im=Image.new('RGB',(1024,1024));fac=bricks(512,384,39,13,(144,86,63),(162,130,102));d=ImageDraw.Draw(fac)
    for j,(top,bot) in enumerate([(21,156),(210,354)]):
        for i in range(4):
            x=i*128+17;xx=x+88
            d.rectangle((x-5,top-5,xx+5,bot+5),fill='#67554c')
            d.pieslice((x-6,top-16,xx+6,top+19),180,360,fill='#765749')
            d.rectangle((x,top,xx,bot),fill='#292e2c')
            for row in range(4):
                for col in range(3):
                    y=top+5+row*(bot-top-8)/4
                    n=rng.randint(-7,9);c=(61+n,73+n,72+n) if row<3 else (49+n,57+n,55+n)
                    if (i+row*2+j*4+col)%11==0:c=(140,120,83)
                    x0=x+4+col*27;d.rectangle((x0,y,x0+24,y+(bot-top-8)/4-3),fill=c)
                    d.line((x0+1,y+1,x0+22,y+1),fill=tuple(min(255,v+12) for v in c))
            d.rectangle((x-7,bot+5,xx+7,bot+10),fill='#a39480')
    d.rectangle((0,177,512,187),fill='#614d40');d.line((0,178,512,178),fill='#b39a7e',width=2)
    im.paste(noise(fac,2,43),(0,0))
    im.paste(bricks(512,128,46,17,(76,79,77),(52,58,59)),(512,0))
    im.paste(bricks(512,128,27,17,(114,111,98),(95,94,86)),(512,128))
    iron=Image.new('RGB',(512,128),'#48524f');di=ImageDraw.Draw(iron)
    for x in range(5,512,28):
        for y in (8,117):di.ellipse((x,y,x+4,y+4),fill='#79817a')
    im.paste(noise(iron,3,15),(512,256))
    im.paste(bricks(512,128,52,16,(84,85,79),(117,114,98)),(0,384))
    im.paste(noise(Image.new('RGB',(512,128),'#414241'),9,34),(512,384))
    for i,(title,sub) in enumerate(TEXT):
        strip=Image.new('RGB',(512,64),['#264c46','#624332','#36515c','#5b302a'][i%4]);g=ImageDraw.Draw(strip)
        cream='#f0dfb0';g.rectangle((3,3,508,60),outline='#beab7b',width=2)
        g.text((256,24),title,font=font(32,True),fill=cream,anchor='mm')
        g.text((256,48),sub,font=font(12,True),fill='#d6c8a3',anchor='mm')
        for x in (9,500):
            g.ellipse((x,29,x+3,32),fill='#9c8c64')
        x,y=512*(i%2),512+64*(i//2);im.paste(noise(strip,1.4,1024+i),(x,y));tiles[i]=(x+2,y+2,x+510,y+62)
    im.paste(bricks(256,128,33,12,(147,84,62),(153,124,101)),(768,0))
    tiles['redbrick']=(771,3,1020,124);tiles['roof']=(516,4,762,122)
    # Compact hanging-shop emblems have their own proportions, independent
    # of the long fascia signs on the walls.
    for x,key,lines in [(644,'grocerBlade',('ADA','STORES')),(748,'ironBlade',('IRON','WORKS'))]:
        g=ImageDraw.Draw(im);g.rectangle((x,390,x+99,489),fill='#294a40' if x==644 else '#334756')
        g.rectangle((x+3,393,x+96,486),outline='#d5bb87',width=3)
        for cy,line in zip([421,453],lines):g.text((x+50,cy),line,font=font(20,True),fill='#ffeecc',anchor='mm')
        tiles[key]=(x+1,391,x+98,488)
    paper=ImageDraw.Draw(im);paper.rectangle((854,390,1022,510),fill='#d9c9a7')
    paper.text((938,399),'GREYLOCK',font=font(13,True),fill='#40352c',anchor='mm')
    for j in range(8):
        y=415+j*11;paper.line((860,y,1015,y),fill='#9a9381')
        paper.text((867,y-1),['LOAD 18','CR  7/6','NIGHT SHIFT','TOLL DUE'][j%4],font=font(8),fill='#4e4639')
    tiles['page']=(855,391,1020,509);tiles['coal']=(517,389,637,508)
    grain=np.random.default_rng(1924).normal(0,1,(57,511))
    for k in range(1,11):grain[:,k:]+=grain[:,:-k]*.16
    plank=np.stack([124+grain*5,91+grain*4,57+grain*3],axis=2).clip(0,255).astype('uint8')
    im.paste(Image.fromarray(plank),(513,129));tiles['oak']=(515,131,1022,183)
    tiles['yard']=(516,191,1019,249)
    return im


class Part:
    def __init__(self):
        self.p=[];self.n=[];self.uv=[];self.col=[];self.ix=[];self.stacks=[]
    def face(self,pp,tile='iron',shade=1):
        p=np.array(pp,dtype=float);n=np.cross(p[1]-p[0],p[2]-p[0]);length=np.linalg.norm(n)
        if length<1e-6:return
        lo,top,hi,bot=tiles[tile];idx=len(self.p);n/=length
        for k,pt in enumerate(p):
            u,v=((0,1),(1,1),(1,0),(0,0))[k]
            self.p.append(pt);self.n.append(n);self.uv.append(((lo+(hi-lo)*u)/1024,(top+(bot-top)*v)/1024))
            self.col.append([min(255,round(255*shade))]*3)
        for k in range(1,len(p)-1):self.ix.extend((idx,idx+k,idx+k+1))
    def box(self,x,y,z,w,h,d,tile='iron',shade=1,top='roof'):
        a,b=x-w/2,x+w/2;c,e=z-d/2,z+d/2;yy=y+h
        self.face([(a,y,c),(a,y,e),(a,yy,e),(a,yy,c)],tile,shade*.91)
        self.face([(b,y,e),(b,y,c),(b,yy,c),(b,yy,e)],tile,shade)
        self.face([(b,y,c),(a,y,c),(a,yy,c),(b,yy,c)],tile,shade)
        self.face([(a,y,e),(b,y,e),(b,yy,e),(a,yy,e)],tile,shade*.86)
        self.face([(a,yy,e),(b,yy,e),(b,yy,c),(a,yy,c)],top,shade)
    def factory(self,x,z,w,d,h,bays,saw=False):
        y=.69;roof=y+h;a,b=x-w/2,x+w/2;c,e=z-d/2,z+d/2
        for i in range(bays):
            lo=a+i*w/bays;hi=lo+w/bays
            self.face([(hi,y,c),(lo,y,c),(lo,roof,c),(hi,roof,c)],'facade',.91+.05*(i%3))
            self.face([(lo,y,e),(hi,y,e),(hi,roof,e),(lo,roof,e)],'facade',.79)
        self.face([(a,y,c),(a,y,e),(a,roof,e),(a,roof,c)],'facade',.85)
        self.face([(b,y,e),(b,y,c),(b,roof,c),(b,roof,e)],'facade',.94)
        if saw:
            for i in range(bays):
                lo=a+i*w/bays;hi=lo+w/bays
                self.face([(lo,roof,c),(lo,roof,e),(hi,roof+2.6,e),(hi,roof+2.6,c)],'roof')
                self.face([(hi,roof,e),(hi,roof,c),(hi,roof+2.6,c),(hi,roof+2.6,e)],'facade',.75)
                self.face([(hi,roof,c),(lo,roof,c),(hi,roof+2.6,c)],'bank')
                self.face([(lo,roof,e),(hi,roof,e),(hi,roof+2.6,e)],'bank')
        else:
            mid=z;ridge=roof+min(3,d*.23)
            self.face([(a,roof,c),(a,ridge,mid),(b,ridge,mid),(b,roof,c)],'roof')
            self.face([(a,ridge,mid),(a,roof,e),(b,roof,e),(b,ridge,mid)],'roof',.88)
            self.face([(a,roof,c),(a,roof,e),(a,ridge,mid)],'bank')
            self.face([(b,roof,e),(b,roof,c),(b,ridge,mid)],'bank')
        self.box(x,roof-.19,z,w+.3,.22,d+.30,'bank',.81)
    def stack(self,x,z,h,r):
        self.stacks.append([x,h+.69,z,r])
        rings=[(0,r*1.24),(.9,r*1.24),(1.1,r),(h-.95,r*.55),(h-.85,r*.67),(h-.51,r*.69),(h-.44,r*.59),(h,r*.60)]
        n=8
        def ring(y,rr,j):return (x+rr*math.cos(j*math.tau/n),y+.69,z+rr*math.sin(j*math.tau/n))
        for (y,r0),(yy,r1) in zip(rings,rings[1:]):
            for j in range(n):
                self.face([ring(y,r0,j+1),ring(y,r0,j),ring(yy,r1,j),ring(yy,r1,j+1)],'bank',.70 if y>h-1 else .95)
        for j in range(n):
            self.face([ring(h,r*.60,j),ring(h,r*.60,j+1),ring(h,r*.41,j+1),ring(h,r*.41,j)],'coal',.72)
    def sign(self,x,y,z,w,h,kind,direction='north'):
        if direction=='north':pp=[(x+w/2,y,z),(x-w/2,y,z),(x-w/2,y+h,z),(x+w/2,y+h,z)]
        elif direction=='south':pp=[(x-w/2,y,z),(x+w/2,y,z),(x+w/2,y+h,z),(x-w/2,y+h,z)]
        elif direction=='east':pp=[(x,y,z+w/2),(x,y,z-w/2),(x,y+h,z-w/2),(x,y+h,z+w/2)]
        else:pp=[(x,y,z-w/2),(x,y,z+w/2),(x,y+h,z+w/2),(x,y+h,z-w/2)]
        self.face(pp,kind)


def district():
    bank=Part(); factories=Part(); ironwork=Part(); signs=Part(); far=Part();openings=[]
    for (x,z),(xx,zz) in zip(BANK,BANK[1:]):
        for z0,z1,y,tile,tint in [(0,1.5,.68,'yard',1),(1.5,6,.67,'yard',.91),(6,340,.59,'yard',.83)]:
            bank.face([(x,y,z+z1),(xx,y,zz+z1),(xx,y,zz+z0),(x,y,z+z0)],tile,tint)
        for lo,hi,tint in [(-2.5,-.19,.57),(-.19,.51,.85),(.51,.68,1.0)]:
            bank.face([(xx,lo,zz),(x,lo,z),(x,hi,z),(xx,hi,zz)],'bank',tint)
    # Close the northern skyline beyond the retained streets; keep the storm gap open.
    for (x,z),(xx,zz) in zip(NEAR,NEAR[1:]):
        far.face([(x,-.30,z),(xx,-.30,zz),(xx,-.30,-340),(x,-.30,-340)],'yard',.82)
    # Work yards front the towpath. Gaps let the skyline show across the basin.
    works=[(-144,23,13,6,2,False),(-110,31,15,8.9,3,False),(-81,16,12,6.2,2,True),
           (-51,25,12,7.8,3,False),(-16,30,14,8.9,3,True),(9,13,10,6,2,False),
           (48,26,12,8.2,3,True),(83,25,15,10,3,False),(125,24,11,7,3,False),
           (159,31,14,9.6,3,True),(200,27,12,8,3,False)]
    for i,(x,w,d,h,n,saw) in enumerate(works):
        z=max(at(BANK,x-w/2),at(BANK,x+w/2))+8+d/2
        factories.factory(x,z,w,d,h,n,saw)
        if i%2 or i==4:factories.stack(x+w*.33,z+d*.62,17+(i*7)%14,1.22+(i%2)*.3)
        if i in (2,4,7,9):signs.sign(x,.69+h-2.26,z-d/2-.028,w*.73,1.76,[0,5,4,8][(2,4,7,9).index(i)])
    # Far rows of workers' terraces, larger sheds and stacks, also behind the old street.
    for i,x in enumerate(range(-190,221,27)):
        factories.factory(x,at(BANK,x)+47+(i%3)*5,23,11.3,6.55+.52*(i%4),2,i%5==1)
        if i%4==2:factories.stack(x-5,at(BANK,x)+47,23+i%3*3,1.42)
    for i,x in enumerate(range(-187,220,43)):
        factories.factory(x,-98-5*(i%3),28,14,7+i%3,3,i%3==1)
        if i%3==0:factories.stack(x+5,-104,26+(i%4)*1.4,1.51)
    # Ash wharf: blue engineering-brick quay segments are interrupted at the
    # historic landing, the public pier, and the two interaction clearances.
    shore=[(-120,35),(-80,39),(-60,40),(-35,41),(-10,40),(20,40),(40,39),(58,39),(80,34),(95,35)]
    for left,right in [(-92,-58.9),(-46,-34.8),(-21,-14.7),(-5,20.8),(44,88)]:
        count=math.ceil((right-left)/4.8)
        for j in range(count):
            a=left+(right-left)*j/count;b=left+(right-left)*(j+1)/count
            za=at(shore,a)+1.65;zb=at(shore,b)+1.65
            bank.face([(a,-1.4,za),(b,-1.4,zb),(b,.11,zb),(a,.11,za)],'bank',.78)
            bank.face([(a,.11,za+.05),(b,.11,zb+.05),(b,.28,zb+.05),(a,.28,za+.05)],'yard')
            bank.face([(b,.28,zb+.05),(a,.28,za+.05),(a,.28,za-.42),(b,.28,zb-.42)],'yard')
            bank.face([(b,.28,zb-.42),(a,.28,za-.42),(a,.05,za-3.95),(b,.05,zb-3.95)],'yard',.94)
    # Moored carrying boats: tapered ends, gunwales, cabin, back chimney and
    # an open coal hold. Their deck and cabin also enter the collision grid.
    for i,(x,z) in enumerate([(-8,85.0),(-38,66.5),(59,63.5)]):
        length=14.8;start=x-length/2;tip=x+length/2
        stations=[(start,.14),(start+1.9,.99),(tip-2.3,1.01),(tip,.07)]
        for (a,w),(b,ww) in zip(stations,stations[1:]):
            for side in [-1,1]:
                za=z+side*w;zb=z+side*ww
                factories.face([(a,-.93,za),(b,-.93,zb),(b,-.10,zb),(a,-.10,za)],'iron',.66)
                factories.face([(a,-.10,za),(b,-.10,zb),(b,.10,zb),(a,.10,za)],'oak')
            factories.face([(a,.09,z+w),(b,.09,z+ww),(b,.09,z-ww),(a,.09,z-w)],'coal')
        factories.box(x-4.9,.09,z,2.9,.84,1.65,'iron',.81,'yard')
        factories.sign(x-4.9,.24,z-.84,2.30,.46,[0,5,8][i])
        factories.box(x-4.3,.92,z,.116,.62,.14,'coal')
        for j in range(5):
            a=x-2.4+j*1.18;h=.15+.19*math.sin(j*.82)
            factories.face([(a,.09,z-.77),(a+.98,.09,z-.77),(a+.75,h,z),(a+.25,h+.07,z+.13)],'coal',.87)
    # Bridge faces are true arches with open soffits, not a texture with dark paint.
    def bridge(x,first,last,n,deck,half,rail):
        gap=(last-first)/n
        for i in range(n):
            lo=first+i*gap+.72;hi=first+(i+1)*gap-.72
            spring=1.32 if rail else .75
            rise=deck-spring-.85
            openings.append([x-half,x+half,lo,hi,spring,rise])
            sections=[]
            for j in range(13):
                t=j/12;z=lo+(hi-lo)*t
                # Segmental arch: vertical tangent at the springing.
                y=spring+rise*math.sqrt(max(0,1-(2*t-1)**2))
                sections.append((z,y))
            for (z,y),(zz,yy) in zip(sections,sections[1:]):
                for s in [-1,1]:
                    a=x+s*half
                    face=[(a,y,z),(a,yy,zz),(a,deck+.42,zz),(a,deck+.42,z)]
                    ironwork.face(face if s<0 else face[::-1],'bank',.85 if rail else 1)
                    a+=s*.035
                    rim=[(a,y,z),(a,yy,zz),(a,yy+.30,zz),(a,y+.30,z)]
                    ironwork.face(rim if s<0 else rim[::-1],'yard',1.10)
                ironwork.face([(x-half,y,z),(x+half,y,z),(x+half,yy,zz),(x-half,yy,zz)],'bank',.66)
        ironwork.box(x,deck,(first+last)/2,half*2,.39,last-first,'iron',.9,'yard')
        for side in [-1,1]:
            ironwork.box(x+side*(half-.095),deck+.39,(first+last)/2,.18,.78,last-first,'bank',1.0,'yard')
        for i in range(n+1):ironwork.box(x,-2,first+i*gap,2*half+.22,deck+2.37,1.47,'bank')
        for end,s in ((first,-1),(last,1)):
            baseY=.65 if s==1 else .01;length= (deck+.39-baseY)*4.3
            z2=end+s*length
            ironwork.face([(x-half,deck+.39,end),(x+half,deck+.39,end),(x+half,baseY,z2),(x-half,baseY,z2)] if s<0 else [(x+half,deck+.39,end),(x-half,deck+.39,end),(x-half,baseY,z2),(x+half,baseY,z2)],'yard')
            for sx in [-1,1]:
                a=x+sx*half;p=[(a,-.2,end),(a,-.2,z2),(a,baseY,z2),(a,deck+.39,end)]
                ironwork.face(p if sx*s<0 else p[::-1],'bank',.8)
        signs.sign(x+half+.10,deck-.25,(first+last)/2,4.7,.56,7,'east')
    bridge(-79,39,93,3,8.05,2.15,True)
    bridge(32,39,65,1,4.10,2.08,False)
    # A square hydraulic signal house rises around the existing lantern;
    # the glass optic, beam, ladder and all story stations keep their positions.
    factories.box(-110,.34,60,3.35,3.08,3.22,'redbrick')
    factories.box(-110,3.42,60,3.05,3.51,2.94,'redbrick')
    factories.box(-110,6.92,60,3.19,.24,3.10,'yard')
    factories.box(-110,7.16,60,2.82,.53,2.75,'redbrick')
    signs.sign(-110,2.22,58.376,2.33,.54,7)
    signs.sign(-108.316,1.11,60,1.77,.37,15,'east')
    # A black-and-white iron canal crane and a low coal stack across from the slip.
    for x in (-35,60):
        z=at(BANK,x)+3.4
        ironwork.box(x,.68,z,1.64,.45,1.50,'bank')
        ironwork.box(x,1.10,z,.45,5.2,.45,'iron',.74)
        ironwork.face([(x-.15,5.6,z),(x-.15,6.12,z),(x-.15,7.6,z-5.1),(x-.15,7.26,z-5.1)],'iron')
        ironwork.box(x-.15,4.42,z-5.0,.039,2.9,.039,'iron')
        for u in range(4):ironwork.box(x+2.2+u*1.0,.67,z+2.1,1.35,.71+.24*(u%3),2.2,'coal')
    # Replace the two original storefront fascia faces and their projecting blades.
    for x,label,blade in [(10,1,9),(20,2,12)]:
        signs.sign(x,2.495,5.895,4.26,.63,blade)
        ironwork.box(x,3.47,6.12,4.66,.66,.16,'oak')
        signs.sign(x,3.49,6.029,4.55,.61,label)
        for d,side in [('east',1),('west',-1)]:signs.sign(x-3.44+side*.071,2.65,5.59,.78,.71,'grocerBlade' if x==10 else 'ironBlade',d)
    signs.sign(-6,2.54,5.68,4.35,.65,10)
    signs.sign(-22,2.34,24.57,4.55,.67,8,'south')
    signs.sign(-4,2.6,25.56,4.92,.76,0,'south')
    signs.sign(-4,2.56,20.44,4.67,.72,3)
    signs.sign(-24,3.14,12.07,3.91,.55,4,'south')
    signs.sign(-8,2.65,-6.34,2.6,.46,6,'south')
    signs.sign(46.8,2.05,25.85,2.10,.37,15)
    # Canal notice at the entrance to the landing, beyond the passage itself.
    for x in [-7.85,-5.20]:ironwork.box(x,.01,37.35,.12,2.44,.12,'iron')
    ironwork.box(-6.525,1.64,37.35,2.83,.73,.09,'iron',.76)
    signs.sign(-6.525,1.665,37.296,2.76,.68,0)
    signs.sign(-6.525,1.665,37.404,2.76,.68,13,'south')
    return [('Greylock towpath',bank,'bank'),('Greylock works',factories,'works'),
            ('Greylock crossings',ironwork,'crossings'),('Greylock lettering',signs,'signs'),('Greylock hinterland',far,'horizon')],openings


def typewriter():
    # The removable writing leaf and the accepted hand-contact coordinates
    # survive the change of period. The rear block carries the platen and paper.
    m=Part()
    m.box(45.0,.876,32.083,.74,.044,.277,'iron')
    m.box(45.0,.911,32.281,.58,.118,.137,'iron')
    for side in (-1,1):
        m.box(45+side*.327,.91,32.238,.038,.131,.215,'iron')
        m.box(45+side*.338,1.045,32.306,.094,.058,.071,'coal')
    m.box(45,1.012,32.327,.716,.069,.089,'coal')
    m.face([(45.26,1.055,32.298),(44.75,1.055,32.298),(44.75,1.247,32.355),(45.26,1.247,32.355)],'page')
    m.face([(45.26,1.247,32.355),(44.75,1.247,32.355),(44.75,1.272,32.403),(45.26,1.272,32.403)],'page')
    for j in range(3):
        for i in range(12):
            x=44.715+i*.049+j*.008;z=31.988+j*.05;y=.924+j*.0035
            # Octagonal enamel key, flat on its stem.
            pts=[(x+.019*math.cos(k*math.tau/8),y,z+.016*math.sin(k*math.tau/8)) for k in range(8)]
            for k in range(1,7):m.face([pts[0],pts[k+1],pts[k]],'yard',1.1)
            m.box(x,.915,z,.012,y-.915,.012,'iron')
    m.box(45,.912,31.952,.26,.017,.021,'iron')
    # A cork notice board on an oak easel replaces the flat panel and stand.
    m.box(45.06,.916,33.28,.975,.046,.36,'oak')
    for dx in [-.39,.39]:m.box(45.06+dx,.941,33.293,.052,.81,.066,'oak')
    m.box(45.06,1.145,33.246,1.065,.603,.124,'oak')
    for dx in [-.509,.509]:m.box(45.06+dx,1.145,33.169,.044,.612,.029,'oak')
    for yy in [1.159,1.729]:m.box(45.06,yy,33.169,1.045,.028,.029,'oak')
    m.box(47.19,.02,33.36,.41,.53,.47,'roof')
    for h in [.20,.42]:m.box(47.19,h,33.115,.35,.035,.029,'iron')
    return m


def build(source,output):
    b=source.read_bytes();n=struct.unpack_from('<I',b,12)[0]
    doc=json.loads(b[20:20+n]);data=bytearray(b[28+n:28+n+doc['buffers'][0]['byteLength']])
    if any(n['name']=='Greylock towpath' for n in doc['nodes']):raise ValueError('Use the coastal base GLB as input')
    def blob(payload,target=None):
        data.extend(bytes(-len(data)%4));idx=len(doc['bufferViews'])
        v={'buffer':0,'byteOffset':len(data),'byteLength':len(payload)}
        if target:v['target']=target
        doc['bufferViews'].append(v);data.extend(payload);return idx
    def accessor(seq,dtype,ctype,at,kind):
        ar=np.asarray(seq,dtype=dtype);a={'bufferView':blob(ar.tobytes(),34963 if kind=='SCALAR' else 34962),'componentType':ctype,'count':len(seq),'type':kind}
        if at=='p':a['min']=ar.min(0).tolist();a['max']=ar.max(0).tolist()
        if at=='c':a['normalized']=True
        idx=len(doc['accessors']);doc['accessors'].append(a);return idx
    def texture(im,name,wrap=10497):
        stream=io.BytesIO();im.save(stream,'WEBP',quality=91,method=5)
        img=len(doc['images']);doc['images'].append({'name':name,'mimeType':'image/webp','bufferView':blob(stream.getvalue())})
        sampler=len(doc['samplers']);doc['samplers'].append({'magFilter':9729,'minFilter':9987,'wrapS':wrap,'wrapT':wrap})
        tex=len(doc['textures']);doc['textures'].append({'sampler':sampler,'extensions':{'EXT_texture_webp':{'source':img}}});return tex
    atlasTexture=texture(atlas(),'Greylock painted works and signs',33071)
    brickTexture=texture(bricks(512,512,32,12,(154,95,72),(176,150,120)),'Greylock bond')
    for m in doc['materials']:
        if m['name'] in ['plaster_wall_old','plaster_wall_blue']:
            m['pbrMetallicRoughness']={'baseColorTexture':{'index':brickTexture},'metallicFactor':0,'roughnessFactor':.90}
            m.pop('normalTexture',None);m.pop('occlusionTexture',None);m.setdefault('extras',{})['greylockBrick']=True
        if m['name']=='sand_damp_beach':m.setdefault('extras',{})['greylockYard']=True
        if m['name']=='roof_tile_clay':m.setdefault('extras',{})['paintColor']='#65574f'
    # Keep within the shipped material budget. Existing gutter film shares
    # the wet-patina material. The released slot becomes the new district atlas.
    slots={m['name']:i for i,m in enumerate(doc['materials'])}
    dest=slots['puddle_street_edge']
    for m in doc['meshes']:
        for primitive in m['primitives']:
            if primitive['material']==dest:primitive['material']=slots['puddle_life_grime']
    doc['materials'][dest]={'name':'Greylock yard atlas','doubleSided':True,
        'pbrMetallicRoughness':{'baseColorTexture':{'index':atlasTexture},'roughnessFactor':.87,'metallicFactor':0}}
    # Tree trunks still seed the live grove. Remove its retired 6,240 canopy
    # triangles; the game has displayed instanced live foliage since R4.
    node=next(n for n in doc['nodes'] if n['name']=='Northern windbreaks')
    mesh=doc['meshes'][node['mesh']];mesh['primitives']=[p for p in mesh['primitives'] if 'bark' in doc['materials'][p['material']]['name']]
    parts,arches=district();total=0
    for name,part,tag in parts:
        attrs={'POSITION':accessor(part.p,'<f4',5126,'p','VEC3'),'NORMAL':accessor(part.n,'<f4',5126,'n','VEC3'),
               'TEXCOORD_0':accessor(part.uv,'<f4',5126,'u','VEC2'),'COLOR_0':accessor(part.col,'u1',5121,'c','VEC3')}
        idx=accessor(part.ix,'<u2',5123,'i','SCALAR');mi=len(doc['meshes'])
        doc['meshes'].append({'name':name,'primitives':[{'attributes':attrs,'indices':idx,'material':dest}]})
        ni=len(doc['nodes']);extra={'greylockSection':tag}
        if tag=='bank':extra.update(bank=BANK,nearBank=NEAR,arches=arches)
        if part.stacks:extra['greylockStacks']=part.stacks
        doc['nodes'].append({'name':name,'mesh':mi,'extras':extra});doc['scenes'][doc['scene']]['nodes'].append(ni);total+=len(part.ix)//3
    device=next(n for n in doc['nodes'] if n['name']=='Computer');t=typewriter()
    origin=np.array(device.get('translation',(0,0,0)))
    attrs={'POSITION':accessor(np.array(t.p)-origin,'<f4',5126,'p','VEC3'),'NORMAL':accessor(t.n,'<f4',5126,'n','VEC3'),
           'TEXCOORD_0':accessor(t.uv,'<f4',5126,'u','VEC2'),'COLOR_0':accessor(t.col,'u1',5121,'c','VEC3')}
    device['extras']={'pbr':1}
    doc['meshes'][device['mesh']]['primitives']=[{'attributes':attrs,'indices':accessor(t.ix,'<u2',5123,'i','SCALAR'),'material':dest}]
    next(n for n in doc['nodes'] if n['name']=='dyn_screen').setdefault('extras',{})['paperLedger']=True
    data.extend(bytes(-len(data)%4));doc['buffers'][0]['byteLength']=len(data)
    j=json.dumps(doc,separators=(',',':'),ensure_ascii=False).encode();j+=b' '*(-len(j)%4)
    output.write_bytes(struct.pack('<4sIIII',b'glTF',2,28+len(j)+len(data),len(j),0x4e4f534a)+j+struct.pack('<II',len(data),0x004e4942)+data)
    print('District geometry:',total,'triangles. Map bytes:',output.stat().st_size)


if __name__=='__main__':
    ap=argparse.ArgumentParser(description=__doc__);ap.add_argument('source',type=Path);ap.add_argument('output',type=Path)
    args=ap.parse_args();build(args.source,args.output)
