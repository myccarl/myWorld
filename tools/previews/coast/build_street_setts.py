"""Bake the Old Street coal sweepings, wheel wear and flush street fittings."""
import json
import math
import random
import struct
from pathlib import Path

import numpy as np
from PIL import Image

OUT = Path(__file__).resolve().parents[3] / "game/assets/shore"
SITES = [(-64, -1), (-57, 1), (-47, -1), (-38, 1), (-31, -1),
         (-24, 1), (-15, -1), (-7, 1), (4, -1), (12, 1), (24, -1)]
rng = random.Random(192418)
noise = np.random.default_rng(192419)
W, H = 3072, 240
x = -70 + (np.arange(W) + .5) * 100 / W
z = -3.5 + (np.arange(H)[:, None] + .5) * 7 / H
coal_footprints = []


def field(nx, ny):
    samples = noise.integers(0, 256, (ny, nx), dtype=np.uint8)
    return np.asarray(Image.fromarray(samples).resize((W, H), Image.Resampling.BICUBIC)) / 255


def roof_strips():
    """Pack the street-facing eave height, setback and ridge height by street X."""
    with (OUT.parent/'town.glb').open('rb') as stream:
        stream.seek(12)
        json_size=struct.unpack('<I',stream.read(4))[0]
        stream.seek(20)
        town=json.loads(stream.read(json_size))
    profiles=np.zeros((2,W,4),dtype=np.uint8)
    profiles[:,:,3]=255
    for node in town['nodes']:
        if not node.get('name','').startswith('House /'):
            continue
        cx,cy,cz=node.get('translation',(0,0,0))
        if not 6<abs(cz)<13:
            continue
        if node.get('rotation') or node.get('matrix'):
            continue
        for primitive in town['meshes'][node['mesh']]['primitives']:
            if town['materials'][primitive['material']]['name']!='roof_tile_clay':
                continue
            bounds=town['accessors'][primitive['attributes']['POSITION']]
            lo,hi=bounds['min'],bounds['max']
            span=(x>=cx+lo[0]) & (x<=cx+hi[0])
            setback=abs(cz+(lo[2] if cz>0 else hi[2]))
            profile=np.array([lo[1]+cy,setback,hi[1]+cy])/16
            profiles[int(cz>0),span,:3]=np.round(np.clip(profile,0,1)*255)
    return profiles


def road_map():
    broad, grain, grit = field(65, 11), field(610, 74), field(W, H)
    edge = np.abs(z)
    gutter = np.exp(-((edge - 2.93) / (.16 + .48*broad))**2)
    dust = gutter*(.29 + .61*broad) + .08*broad
    for k, (cx, side) in enumerate(SITES):
        dz = 2.88 - side*z
        # Lobes of fines trail diagonally out from unloading and sweeping.
        lobe = np.exp(-((x-cx-dz*(1.1 if k%2 else -.74))/(.85+1.25*broad))**2
                      - ((dz-.30)/(.48+.67*broad))**2)
        dust += lobe*(.72+.24*grain)
    axles = np.abs(np.abs(z-.16*np.sin(x*.13)-.075*np.sin(x*.83))-.84)
    wheel = np.exp(-(axles/(.14+.16*broad))**2)
    dust = np.clip(dust*(.58+.76*grain)*(1-.82*wheel), 0, 1)
    wet = np.clip(.10+.36*broad**2+.60*wheel*(.39+.61*grain)
                  +gutter*(.17+.55*grain)-.23*dust, 0, 1)
    chips = np.clip((grit-.55)*2.9 + (grain-.5)*.87, 0, 1)*dust
    for cx,cz,r in coal_footprints:
        reach=2.4*r
        left,right=np.searchsorted(x,[cx-reach,cx+reach])
        bottom,top=np.searchsorted(z[:,0],[cz-reach,cz+reach])
        footprint=np.exp(-((x[left:right]-cx)/r)**2-((z[bottom:top]-cz)/r)**2)
        patch=dust[bottom:top,left:right]
        patch+=(1-patch)*footprint*.93
    # A few depressions follow the camber to specific grates, at z=±3.10.
    pool=np.zeros((H,W))
    for grate,side,reach in [(-56.25,1,1.20),(-36.25,-1,1.65),(-26.25,1,1.26),
                             (-16.25,-1,1.52),(-6.25,1,1.75),(13.75,-1,1.18)]:
        inward=3.10-side*z
        stream_x=grate+(.55+.62*reach)*inward+.13*np.sin(inward*3.2)
        width=.18+.65*np.exp(-((inward-.73)/(.20+.16*reach))**2)
        shore=1-((x-stream_x)/width)**2-((inward-.54)/reach)**2
        hollow=np.clip(shore*1.48+(grain-.5)*.82+(grit-.5)*.19,0,1)
        # A shallow lengthwise ribbon meets the transverse trickle at the inlet.
        lip=2.92+.06*(broad-.5)+.023*np.sin(x*1.6)
        channel=np.exp(-((side*z-lip)/(.081+.067*grain))**2
                       -((x-grate-.58)/(1.10+.6*reach))**2)
        pool=np.maximum(pool,np.maximum(hollow*(.66+.32*broad),channel*.92))
    dust*=1-.48*pool

    # Two utility cuts: the ends step from one course to the next.
    cut_x=-9.3+.27*np.floor((z+2.9)/.56)
    cross_cut=(np.abs(x-cut_x)<.48) & (np.abs(z)<2.98)
    along_cover=(np.abs(z+1.72)<.54) & (x>-33.4) & (x<-27.9)
    relaid=cross_cut | along_cover
    rgba=np.uint8(np.stack([dust,wet,.29*chips+.68*relaid,.24+.75*pool],axis=-1)*255)
    profiles=roof_strips()
    atlas=np.concatenate([np.repeat(profiles[0:1],8,axis=0),rgba,
                         np.repeat(profiles[1:2],8,axis=0)],axis=0)
    Image.fromarray(atlas).save(OUT/'old_street_wear.webp',quality=89,method=6)


positions, colors, indices = [], [], []


def vertex(x, y, z, rgb):
    positions.append((x, y, z))
    # glTF vertex colours are linear; use four aligned bytes per vertex.
    colors.append(tuple(round(255*((v/255+.055)/1.055)**2.4) if v>10 else round(v/12.92)
                        for v in rgb) + (255,))
    return len(positions)-1


def tint(rgb, scale):
    return tuple(max(0, min(255, round(c*scale))) for c in rgb)


def top_face(points, rgb):
    vs = [vertex(*p, rgb) for p in points]
    for j in range(1, len(vs)-1):
        indices.extend((vs[0], vs[j+1], vs[j]))


def flake(cx, cz, radius, kind):
    if kind=='coal':
        coal_footprints.append((cx,cz,max(.040,radius*1.20)))
    n = rng.choice((4, 5, 6))
    angle = rng.random()*math.tau
    base = .014
    ratio = rng.uniform(.43, .92)
    palette = {'coal': [(32,34,34),(43,44,44),(51,50,46),(41,42,46)],
               'brick': [(128,80,61),(105,67,51)], 'grit': [(98,96,86),(115,109,96)]}
    rgb = rng.choice(palette[kind])
    height = radius*rng.uniform(.30,.72)
    foot, rim = [], []
    bevel=radius>=.055
    for i in range(n):
        a = (i+rng.uniform(-.17,.17))*math.tau/n
        r = radius*rng.uniform(.74,1.14)
        u, v = r*math.cos(a), ratio*r*math.sin(a)
        dx, dz = u*math.cos(angle)-v*math.sin(angle), u*math.sin(angle)+v*math.cos(angle)
        foot.append(vertex(cx+dx,base,cz+dz,tint(rgb,.62)))
        lip_height=height*rng.uniform(.47,.90)
        lip_colour=tint(rgb,rng.uniform(.92,1.32))
        if bevel:
            rim.append(vertex(cx+.70*dx,base+lip_height,cz+.70*dz,lip_colour))
    peak = vertex(cx+radius*.14,base+height,cz,tint(rgb,1.19))
    for i in range(n):
        j=(i+1)%n
        if bevel:
            indices.extend((foot[i],rim[i],foot[j],rim[i],rim[j],foot[j],rim[i],peak,rim[j]))
        else:
            indices.extend((foot[i],peak,foot[j]))


def scrap(cx, cz, wood):
    angle=rng.uniform(-2,2)
    def point(u,v,h):
        return (cx+u*math.cos(angle)-v*math.sin(angle),.017+h,cz+u*math.sin(angle)+v*math.cos(angle))
    length=rng.uniform(.12,.25)
    if wood:
        top_face([point(-length,-.016,0),point(.83*length,-.024,.006),point(length,.002,.011),
                  point(.58*length,.019,.009),point(-length,.012,0)],(112,90,64))
    else:
        # Two planar creases keep the faded print on the damp paper as the
        # viewpoint changes. The raised corner exposes a lighter fibre colour.
        fold=.30*length
        def sheet(u,v,offset=0):
            return point(u,v,.005+.26*max(0,u-fold)+offset)
        top_face([sheet(-length,-.082),sheet(fold,-.069),sheet(fold,.071),
                  sheet(-.82*length,.065),sheet(-length,.038)],(118,112,96))
        top_face([sheet(fold,-.069),sheet(.96*length,-.054),sheet(length,.006),
                  sheet(.69*length,.057),sheet(fold,.071)],(146,139,117))
        for column,(left,right) in enumerate([(-.85,.17),(.40,.78)]):
            for row in range(5):
                v=-.049+row*.019
                u0=left*length
                u1=(right-.07*((row+column)%3))*length
                ink=(71,69,62) if row==0 else (91,87,76)
                width=.006 if row==0 else .0035
                top_face([sheet(u0,v,.001),sheet(u1,v,.001),
                          sheet(u1,v+width,.001),sheet(u0,v+width,.001)],ink)


def access_cover(cx, cz):
    def ring(a,r,h):
        return cx+math.cos(a)*r,h,cz+math.sin(a)*r
    for i in range(14):
        a,b=math.tau*i/14+.012,math.tau*(i+1)/14-.012
        top_face([ring(a,.33,.021),ring(a,.47,.022),ring(b,.47,.022),ring(b,.33,.021)],
                 tint((85,83,75),rng.uniform(.77,1.16)))
    top_face([ring(i*math.tau/32,.334,.026) for i in range(32)],(46,47,45))
    for i in range(32):
        a,b=i*math.tau/32,(i+1)*math.tau/32
        top_face([ring(a,.284,.030),ring(a,.304,.030),ring(b,.304,.030),ring(b,.284,.030)],(87,85,76))
    for row in range(-3,4):
        for col in range(-3,4):
            u,v=col*.067+(row%2)*.026,row*.065
            if math.hypot(u,v)>.241:continue
            top_face([(cx+u-.021,.031,cz+v-.011),(cx+u+.023,.031,cz+v+.008),
                      (cx+u+.016,.031,cz+v+.019),(cx+u-.026,.031,cz+v)],(88,85,76))
    for u in [-.19,.19]:
        top_face([(cx+u-.016,.034,cz-.034),(cx+u+.016,.034,cz-.034),
                  (cx+u+.016,.034,cz+.034),(cx+u-.016,.034,cz+.034)],(21,22,21))


def furniture():
    for k,(cx,side) in enumerate(SITES):
        # A swept lip of crushed fuel holds a few larger broken pieces.
        for j in range(18):
            xx=cx+rng.gauss(0,.31)
            zz=side*min(2.95,2.65+rng.gauss(0,.10))
            flake(xx,zz,rng.uniform(.024,.087),'coal')
        for j in range(rng.randint(23,39)):
            xx=cx+rng.gauss(0,.72);zz=side*(2.88-abs(rng.gauss(0,.39)))
            flake(xx,zz,rng.uniform(.025,.115) if j<7 else rng.uniform(.014,.054),
                  'coal' if j%7 else ('brick' if k%3 else 'grit'))
        for j in range(k%3):
            scrap(cx+rng.uniform(-1.7,1.7),side*rng.uniform(2.39,2.83),j==0 and k%2==0)
    for _ in range(104):
        flake(rng.uniform(-69,29),rng.choice((-1,1))*rng.uniform(2.25,2.94),
              rng.uniform(.019,.064),rng.choice(('coal','grit','brick')))
    access_cover(-29.2,-1.76)
    access_cover(7.1,1.53)
    # Original grating bars are in town.glb. Seat their dark throat below
    # those bars, with a narrow cast rim at the two ends.
    for i in range(10):
        cx=-66.25+i*10
        for cz in [-3.10,3.10]:
            def plate(x0,x1,z0,z1,y,tone):
                top_face([(cx+x0,y,cz+z0),(cx+x1,y,cz+z0),
                          (cx+x1,y,cz+z1),(cx+x0,y,cz+z1)],tone)
            plate(-.237,.237,-.12,.12,.034,(28,30,29))
            for end in [-.239,.221]:
                plate(end,end+.018,-.126,.126,.045,(83,77,65))
    pos=np.asarray(positions,dtype='<f4')
    buffers=[pos.tobytes(),np.asarray(colors,dtype='u1').tobytes(),np.asarray(indices,dtype='<u2').tobytes()]
    blob=b'';views=[]
    for i,buf in enumerate(buffers):
        blob+=bytes(-len(blob)%4)
        views.append({'buffer':0,'byteOffset':len(blob),'byteLength':len(buf),'target':34963 if i==2 else 34962})
        blob+=buf
    blob+=bytes(-len(blob)%4)
    doc={'asset':{'version':'2.0'},'scene':0,'scenes':[{'nodes':[0]}],
         'nodes':[{'name':'Old Street gutter sweepings and iron covers','mesh':0}],
         'materials':[{'name':'Street sweepings','pbrMetallicRoughness':{'metallicFactor':0,'roughnessFactor':.79}}],
         'meshes':[{'primitives':[{'attributes':{'POSITION':0,'COLOR_0':1},'indices':2,'material':0}]}],
         'buffers':[{'byteLength':len(blob)}],'bufferViews':views,'accessors':[
             {'bufferView':0,'type':'VEC3','componentType':5126,'count':len(positions),'min':pos.min(0).tolist(),'max':pos.max(0).tolist()},
             {'bufferView':1,'type':'VEC4','normalized':True,'componentType':5121,'count':len(colors)},
             {'bufferView':2,'type':'SCALAR','componentType':5123,'count':len(indices)}]}
    js=json.dumps(doc,separators=(',',':')).encode();js+=b' '*(-len(js)%4)
    chunks=struct.pack('<I4s',len(js),b'JSON')+js+struct.pack('<I4s',len(blob),b'BIN\0')+blob
    (OUT/'old_street_fittings.glb').write_bytes(struct.pack('<4sII',b'glTF',2,12+len(chunks))+chunks)


if __name__=='__main__':
    furniture()
    road_map()
