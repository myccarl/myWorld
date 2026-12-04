"""Paint the Greylock post and wireless atlas. Rebuild with Pillow and NumPy on Windows."""
from pathlib import Path
import math
import os
import random

import numpy as np
from PIL import Image, ImageDraw, ImageFilter, ImageFont


ROOT = Path(__file__).resolve().parents[1]
FONTS = Path(os.environ.get("WINDIR", "C:/Windows")) / "Fonts"
rng = np.random.default_rng(192403)
pencil = random.Random(1924)
atlas = Image.new("RGB", (1024, 1024), "#b49d78")


def font(name, size):
    return ImageFont.truetype(str(FONTS / name), size)


def stock(w, h, colour):
    low = rng.normal(128, 32, (max(4, h//42), max(4, w//42))).clip(0,255).astype("uint8")
    cloud = np.asarray(Image.fromarray(low).resize((w,h), Image.Resampling.BICUBIC)).astype(float)-128
    x, y = np.meshgrid(np.arange(w), np.arange(h))
    edge = np.minimum.reduce([x, w-1-x, y, h-1-y])
    noise = rng.normal(0, 2.8, (h,w)) + cloud*.12 - 13*np.exp(-edge/8)
    img = Image.fromarray(np.clip(np.array(colour)+noise[:,:,None],0,255).astype("uint8"))
    d = ImageDraw.Draw(img, "RGBA")
    for _ in range(w*h//140):
        a,b=pencil.randrange(w),pencil.randrange(h)
        d.line((a,b,a+pencil.choice((1,2,3)),b+pencil.choice((0,0,1))),fill=(81,67,40,22))
    return img


def pen(im, x, y, text, size, angle=0):
    f=font("segoesc.ttf",size)
    tile=Image.new("RGBA",(int(f.getlength(text))+20, size*2+10))
    d=ImageDraw.Draw(tile); d.text((5,2),text,font=f,fill="#323746",stroke_width=0)
    tile=tile.rotate(angle,Image.Resampling.BICUBIC,expand=True)
    im.paste(tile,(x,y),tile)


front=stock(512,320,(205,182,144))
d=ImageDraw.Draw(front)
stamp=(391,17,482,120)
d.rectangle(stamp,fill="#ece2c7")
d.rectangle((395,21,478,116),fill="#965647",outline="#783c30",width=2)
for x in range(394,482,8):
    for y in [17,120]: d.ellipse((x-2,y-2,x+2,y+2),fill="#cdb68e")
for y in range(22,120,8):
    for x in [391,482]: d.ellipse((x-2,y-2,x+2,y+2),fill="#cdb68e")
d.ellipse((406,31,465,94),outline="#edd7ac",width=2)
for x in range(402,474,4):
    d.line((x,94,x+3,99),fill="#c99d77")
d.polygon([(425,51),(424,42),(429,45),(434,37),(438,44),(446,39),(449,48),
           (446,55),(450,62),(449,72),(446,79),(452,85),(454,89),(420,89),
           (426,82),(432,79),(431,74),(425,73),(424,68),(420,66),(425,59)], fill="#e3bf94")
d.text((407,24),"POSTAGE",font=font("georgiab.ttf",10),fill="#f4dcba")
d.text((400,99),"1½   G R   1½",font=font("georgiab.ttf",11),fill="#efddc3")
mark=Image.new("RGBA",(181,110));m=ImageDraw.Draw(mark)
m.ellipse((2,3,98,99),outline=(48,43,49,190),width=3)
m.ellipse((6,7,94,95),outline=(65,56,64,160),width=1)
m.text((14,29),"POST OFFICE",font=font("georgiab.ttf",10),fill="#514b4a")
m.text((11,46),"BIRMINGHAM",font=font("georgiab.ttf",10),fill="#514b4a")
m.text((23,63),"4.15 PM",font=font("georgia.ttf",11),fill="#514b4a")
for j in range(5):
    m.line([(x,19+j*13+int(3*math.sin(x*.09))) for x in range(95,180)],fill=(60,54,58,160),width=2)
mark=mark.rotate(-12,Image.Resampling.BICUBIC,expand=True)
front.paste(mark,(292,36),mark)
pen(front,33,105,"Martha’s Stores",34,2)
pen(front,72,166,"Old Street, Greylock",29,1)
pen(front,123,227,"Birmingham",32,2)
atlas.paste(front,(0,0))
back=stock(512,320,(197,171,130));d=ImageDraw.Draw(back,"RGBA")
for pts in [[(1,315),(176,169)],[(511,317),(336,168)],[(0,1),(252,210),(260,211),(512,0)]]:
    d.line([(x,y+3) for x,y in pts],fill=(62,42,26,75),width=6)
    d.line(pts,fill=(240,220,182,215),width=3)
atlas.paste(back,(512,0))
page=stock(510,640,(235,223,195));d=ImageDraw.Draw(page,"RGBA")
for y in range(80,615,52): d.line((19,y,491,y+1),fill=(123,140,145,45),width=1)
pen(page,26,31,"Dear Gran,",45,2)
for x,y,s,k in [(32,129,"Your potato cakes always",30),(44,188,"catch on one side.",34),
                (29,259,"Here they never do.",34),(39,322,"They don’t taste right.",32),
                (23,420,"I’ll be home by Christmas.",29),(135,522,"With love,",36)]:
    pen(page,x,y,s,k,pencil.choice((0,1,2)))
for y in (207,417):
    for dy in range(-8,9):
        d.line((0,y+dy,510,y+dy+2),fill=(62,46,26,round(28*math.exp(-abs(dy)/3))) if dy<1 else (255,248,225,round(84*math.exp(-dy/3))))
pen(page,351,555,"x",27,-8)
atlas.paste(page,(0,336))

panel=stock(496,290,(60,57,49));d=ImageDraw.Draw(panel)
d.rounded_rectangle((4,4,491,285),radius=7,outline="#8d7f65",width=2)
for x,y in [(14,14),(481,14),(14,272),(481,272)]:
    d.ellipse((x-4,y-4,x+4,y+4),fill="#b19969");d.line((x-2,y+2,x+2,y-2),fill="#534638",width=2)
for cx,title in [(144,"TUNING"),(356,"REACTION")]:
    for i in range(51):
        a=math.radians(150+i*4.8);inside=65 if i%5==0 else 73
        d.line((cx+inside*math.cos(a),139+inside*math.sin(a),cx+81*math.cos(a),139+81*math.sin(a)),fill="#d7c89d",width=2)
    for n in range(0,11,2):
        a=math.radians(150+n*24);d.text((cx+96*math.cos(a),139+96*math.sin(a)),str(n),anchor="mm",font=font("georgia.ttf",13),fill="#dbcaa4")
    d.text((cx,233),title,anchor="mm",font=font("georgiab.ttf",15),fill="#d3c7a8")
d.text((248,26),"GREYLOCK  •  WIRELESS",font=font("georgiab.ttf",16),anchor="mm",fill="#c9b17e")
atlas.paste(panel,(524,336))
w,h=492,310
yy,xx=np.mgrid[:h,:w]
grain=np.sin(yy*.32+2*np.sin(xx*.015)+np.sin(xx*.037+yy*.028))**5
figure=5*np.sin(.08*yy+np.sin(xx*.011)+np.sin(yy*.042)) + 3*np.sin(xx*.011+yy*.031)
wood=stock(w,h,(127,79,48))
wood=Image.fromarray(np.clip(np.asarray(wood).astype(float)+(6*grain+figure)[:,:,None],0,255).astype("uint8"))
atlas.paste(wood.resize((492,80),Image.Resampling.LANCZOS),(524,648))
# Colour lithographs for the five tins on the existing shop shelf. The sixth
# block contains counter tickets painted by the grocer, in pre-decimal pence.
products=[
    ("KEEL & Co.","COCOA","PURE • UNSWEETENED",(142,53,40),(244,210,147)),
    ("MIDLAND","TEA","BREAKFAST BLEND",(44,94,80),(235,217,157)),
    ("ANVIL","SYRUP","GOLDEN • REFINED",(198,143,62),(85,48,38)),
    ("GREYLOCK","COFFEE","FRESHLY GROUND",(48,67,91),(234,208,161)),
    ("STAR MILL","OATS","STONE ROLLED",(221,205,164),(104,63,47))]
for i,(maker,name,desc,base,ink) in enumerate(products):
    im=stock(164,114,base);d=ImageDraw.Draw(im,"RGBA")
    for y in (6,9,105,108):d.line((0,y,163,y),fill=ink,width=1)
    for x in range(4,164,8):
        d.polygon([(x,12),(x+3,15),(x+6,12)],fill=(*ink,155))
    ellipse=(19,20,145,89)
    if i in (0,2,4):
        d.ellipse(ellipse,outline=ink,width=2);d.ellipse((22,23,142,86),outline=(*ink,155))
    else:
        d.rounded_rectangle(ellipse,radius=9,outline=ink,width=2)
    d.text((82,36),maker,font=font("georgiab.ttf",11),anchor="mm",fill=ink)
    d.text((82,58),name,font=font("georgiab.ttf",22 if len(name)<6 else 19),anchor="mm",fill=ink)
    d.line((57,73,107,73),fill=ink);d.polygon([(79,73),(82,70),(85,73),(82,76)],fill=ink)
    d.text((82,97),desc,font=font("georgiab.ttf",8),anchor="mm",fill=ink)
    for _ in range(95):
        a,b=pencil.randrange(164),pencil.randrange(114)
        d.line((a,b,a+pencil.randrange(1,4),b+1),fill=(203,188,150,pencil.randrange(35,110)))
    atlas.paste(im,(524+i%3*164,733+i//3*114))
tags=stock(164,114,(218,204,172));d=ImageDraw.Draw(tags)
for i,(name,price) in enumerate([("TEA","8d"),("COCOA","6d"),("OATS","3d")]):
    y=i*38
    d.rectangle((2,y+2,161,y+35),outline="#9d8562")
    d.text((13,y+19),name,font=font("georgiab.ttf",12),anchor="lm",fill="#3b362f")
    d.text((151,y+19),price,font=font("segoesc.ttf",23),anchor="rm",fill="#403a38")
atlas.paste(tags,(852,847))
felt=stock(510,46,(94,88,66));d=ImageDraw.Draw(felt)
for y in (2,43):
    d.line((0,y,509,y),fill="#796e50")
    for x in range(6,504,5):d.line((x,y+1,x+2,y+1),fill="#a0906b")
atlas.paste(felt,(0,978))
atlas.paste((255,255,255),(530,969,1019,1019))
metal=stock(394,54,(224,215,190));d=ImageDraw.Draw(metal,"RGBA")
for _ in range(410):
    x,y=pencil.randrange(394),pencil.randrange(54)
    d.line((x,y,x+pencil.randrange(2,9),y),fill=(107,101,80,pencil.randrange(8,26)))
atlas.paste(metal,(528,967))
atlas.save(ROOT/"game/assets/shore/greylock_mail.webp","WEBP",quality=88,method=6)
