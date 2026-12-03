"""Bake the Greylock towpath surface from the town's existing CC0 material scans."""
import io
import json
import struct
from pathlib import Path

import numpy as np
from PIL import Image

ASSETS = Path(__file__).resolve().parents[3] / 'game/assets'
WIDTH, HEIGHT = 768, 2048
X, Z = np.meshgrid(-14 + (np.arange(WIDTH, dtype='f')+.5)*18/WIDTH,
                   2 + (np.arange(HEIGHT, dtype='f')+.5)*46/HEIGHT)
rng = np.random.default_rng(192451)


def noise(nx, nz):
    src = Image.fromarray(rng.integers(0, 256, (nz,nx), dtype='uint8'))
    return np.asarray(src.resize((WIDTH,HEIGHT),Image.Resampling.BICUBIC),dtype='f')/255


def smooth(lo, hi, x):
    a = np.clip((x-lo)/(hi-lo),0,1)
    return a*a*(3-2*a)


def mix(a,b,f):
    return a+(b-a)*f[...,None]


def read_scans():
    data=(ASSETS/'town.glb').read_bytes()
    size=struct.unpack_from('<I',data,12)[0]
    doc=json.loads(data[20:20+size]); raw=memoryview(data)[28+size:]
    result={}
    for material in doc['materials']:
        name=material['name']
        if name not in ('stone_pave_road','dirt_gravel_road','wood_plank_weathered','wood_plank_oak','stone_coastal_rock'):
            continue
        tex=doc['textures'][material['pbrMetallicRoughness']['baseColorTexture']['index']]
        source=tex.get('extensions',{}).get('EXT_texture_webp',{}).get('source',tex.get('source'))
        view=doc['bufferViews'][doc['images'][source]['bufferView']]
        offset=view.get('byteOffset',0)
        result[name]=np.asarray(Image.open(io.BytesIO(raw[offset:offset+view['byteLength']])).convert('RGB'))
    return result


def sample(scan,u,v):
    h,w=scan.shape[:2]
    return scan[np.floor((v%1)*h).astype(int),np.floor((u%1)*w).astype(int)].astype('f')


def path_coordinates():
    points=[(0,2),(0,6),(.15,12),(.1,24),(-.15,29),(-1.1,31.4),(-3.1,32.4),
            (-7.7,33),(-9.7,34.3),(-10,36.3),(-10,48)]
    closest=np.full_like(X,1e6); s=np.zeros_like(X); t=s.copy()
    length=0
    for (ax,az),(bx,bz) in zip(points,points[1:]):
        dx,dz=bx-ax,bz-az; span=np.hypot(dx,dz)
        along=np.clip(((X-ax)*dx+(Z-az)*dz)/span,0,span)
        rx=X-(ax+along*dx/span);rz=Z-(az+along*dz/span)
        distance=rx*rx+rz*rz
        take=distance<closest
        s[take]=length+along[take]
        t[take]=(rx*dz-rz*dx)[take]/span
        closest=np.minimum(closest,distance);length+=span
    return s,t,np.sqrt(closest)


def bake():
    scans=read_scans()
    large=noise(21,47);grain=noise(173,429);speck=noise(WIDTH,HEIGHT)
    s,t,distance=path_coordinates()
    tracks=np.exp(-((np.abs(t-.10*np.sin(s*.42))-.71)/(.14+.10*large))**2)
    mouth=1-smooth(4.4,10,Z)
    width=1.05+.55*mouth+.40*large+.16*grain
    fringe=width+.66+.45*large
    coverage=(1-smooth(width-.24,fringe,distance))*smooth(2.40,3.08,Z)
    rock=sample(scans['stone_coastal_rock'],X*.49,Z*.49).mean(2)
    soil=sample(scans['dirt_gravel_road'],X*.77,Z*.77).mean(2)
    coarse=smooth(.56,.91,grain+.20*(speck-.5))*(.55+.45*np.minimum(distance,1))
    light=soil*.61+rock*.13+44+(large-.5)*20+(speck-.5)*15+coarse*(11+19*speck)
    packed=np.stack([light*1.07,light*.995,light*.87],axis=-1)
    packed*= (1-.13*tracks-.04*smooth(27,35,Z))[...,None]
    coverage*=np.maximum(mouth,.69+.19*large)*(1-smooth(35.55,37.1,Z))

    # Whole and broken stone courses run out in staggered tongues, revealing
    # their gravel bedding; a few more setts protect the head of the slip.
    stone=sample(scans['stone_pave_road'],
                 Z*.53+.18*np.sin(X*.27)+.061*np.sin(X*.57+Z*.3),
                 X*.64+.21*np.sin(X*.12+Z*.31)+.075*np.cos(X*.34))
    crest=smooth(87,147,stone.mean(2))
    edge=6.55+1.82*np.sin(X*2.5)+.50*np.cos(X*6.1)+.85*large
    cobble=1-smooth(-.7,.64,Z-edge+.7*(1-crest))
    cobble=np.maximum(cobble,(1-smooth(.45,1.43,np.abs(Z-35.05)))*(.42+.50*crest))
    dressed=stone*np.array([.76,.79,.76],dtype='f')*(.92+.15*large[...,None])
    colour=mix(packed,dressed,cobble)

    # Two rows of kerbing remnant and loose ballast along the trafficked edge.
    ballast=smooth(.78,1.25,distance)*(1-smooth(1.39,1.82,distance))*smooth(.55,.90,grain)*(.4+.6*speck)
    colour+=ballast[...,None]*np.array([13,13,11])
    # A short bedding course supports the toe. Its ends break into aggregate.
    joint=np.abs(((X+10+.12)/.43)%1-.5)
    sill=(1-smooth(.073,.127,np.abs(Z-35.46)))*(1-smooth(.81,1.12,np.abs(X+10)))
    sill_colour=np.stack([rock*.51+53,rock*.50+52,rock*.47+50],axis=-1)
    colour=mix(colour,sill_colour,sill*(1-smooth(.43,.5,joint)))
    wood_zone=(Z>=35.59)&(np.abs(X+10)<np.where(Z<40.52,.801,1.52))
    boards=np.where(Z<40.52,(Z-35.6)/.245+.018*(X+10),(Z-40)/(40/99))
    row=np.floor(boards);v=boards-row
    phase=np.sin(row*42.13)*.41
    oak=sample(scans['wood_plank_oak'],X*.35+phase,.018+.88*np.mod(row*.23,1)+.070*v)
    old=sample(scans['wood_plank_weathered'],.15+v*.105+np.mod(row*.201,1),X*.52+phase)
    wood=mix(old*np.array([1.17,1.08,.97]),oak*np.array([.81,.80,.76]),.44+.13*large)+7
    wood*= (.94+.061*np.sin(row*3.43)+.07*tracks)[...,None]
    edge_dist=np.minimum(v,1-v)*.235
    wood*= (.42+.58*smooth(.003,.022,edge_dist))[...,None]
    nail_dist=np.hypot(np.abs(np.abs(X+10)-.59), (v-.34)*.235)
    wood*= (1-.57*(1-smooth(.012,.026,nail_dist)))[...,None]
    dust=(1-smooth(35.55,37.32,Z))*(.21+.44*grain)
    wood=mix(wood,packed,dust)
    colour=np.where(wood_zone[...,None],wood,colour)
    rgba=np.dstack((colour,255*np.where(wood_zone,1-smooth(42,48,Z),coverage)))
    Image.fromarray(np.uint8(np.clip(rgba,0,255))).save(ASSETS/'shore/towpath_surface.webp',quality=86,method=6)


if __name__=='__main__':
    bake()
