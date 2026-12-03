"""Build the player-only broad-cut coat and weathered portrait from the dressed Rocketbox male."""
import io
import json
import shutil
import subprocess
import tempfile
from pathlib import Path

import numpy as np
from PIL import Image, ImageDraw, ImageFilter
from build_brummie_wardrobe import ROOT, Tailor, accessor, read_glb, replace_image, write_glb


def portrait(doc, blob):
    head = next(m for m in doc['materials'] if m['name'].endswith(' head'))
    tex = head['pbrMetallicRoughness']['baseColorTexture']['index']
    image = doc['textures'][tex]['extensions']['EXT_texture_webp']['source']
    vi = doc['images'][image]['bufferView']
    view = doc['bufferViews'][vi]
    off = view.get('byteOffset', 0)
    face = Image.open(io.BytesIO(blob[off:off+view['byteLength']])).convert('RGB')
    mask = Image.new('L',(512,512))
    draw = ImageDraw.Draw(mask)
    half = [(151,150),(165,157),(175,172),(192,180),(210,185),(219,199),
            (230,213),(245,217),(256,215)]
    mirror = lambda pts: [(512-x,y) for x,y in reversed(pts)]
    edge = [(377,197),(364,225),(337,253),(302,274),(256,281)]
    draw.polygon(half+mirror(half)+edge+mirror(edge), fill=220)
    lip = [(230,199),(238,192),(250,189),(254,192),(252,197),(241,198),(230,205)]
    draw.polygon(lip,fill=196);draw.polygon(mirror(lip),fill=196)
    mask = mask.filter(ImageFilter.GaussianBlur(5)).resize(face.size,Image.Resampling.LANCZOS)
    alpha=np.asarray(mask,dtype=float)/255
    rng=np.random.default_rng(192419)
    tone=np.asarray(face,dtype=float)
    grain=rng.random(alpha.shape)
    fur=alpha*(.45+.43*(grain>.55)+.09*grain)
    undertone=tone@np.array([.27,.56,.17])
    beard=np.stack([undertone*.37+5,undertone*.36+3,undertone*.35+4],axis=-1)
    tone=tone*(1-fur[:,:,None])+beard*fur[:,:,None]
    # Short silver whiskers follow the cheeks, with gaps where the growth is thin.
    whiskers=Image.new('RGBA',face.size)
    brush=ImageDraw.Draw(whiskers)
    w,h=face.size
    for _ in range(round(w*h*.011)):
        x,y=rng.integers(w),rng.integers(h)
        if alpha[y,x]<.35:continue
        length=h/512*rng.uniform(.7,1.5)
        colour=(145,137,125,100) if rng.random()<.25 else (53,44,39,135)
        brush.line([(x,y),(x+(x/w-.5)*length,y+length)],fill=colour,width=max(1,w//620))
    result=Image.fromarray(tone.clip(0,255).astype('uint8'))
    result.paste(whiskers,mask=whiskers.getchannel('A'))
    out=io.BytesIO();result.save(out,format='WEBP',quality=92,method=6)
    replace_image(doc,blob,vi,out.getvalue())


def main():
    folder=ROOT/'game/assets/characters'
    source=folder/'rb_male_02.glb'
    doc,blob=read_glb(source)
    with tempfile.TemporaryDirectory() as tmp:
        p=Path(tmp);shutil.copyfile(source,p/source.name)
        subprocess.run(['node',str(ROOT/'tools/rocketbox_cloth_data.mjs'),tmp,tmp],check=True)
        geo=json.loads((p/(source.name+'.json')).read_text())
    tailor=Tailor(doc,blob,geo,'rb_male_02')
    tailor.cloth='394651';tailor.facing='72553d';tailor.trouser='3d3c3a';tailor.brass='a18451'
    old=next(m for m in doc['materials'] if m['name']=='Grey Lock tailoring')
    tailor.weave_id=old['pbrMetallicRoughness']['baseColorTexture']['index']
    primitives=doc['meshes'][0]['primitives']
    head=next(pr for pr in primitives if doc['materials'][pr['material']]['name'].endswith(' head'))
    # The decoder exports non-body primitives in source order; the head comes first.
    assert next(pr for pr in primitives if not doc['materials'][pr['material']]['name'].endswith(' body')) is head
    count=doc['accessors'][head['attributes']['POSITION']]['count']
    points=np.asarray(geo['head'][:count],dtype=float)
    x,y,z=points.T
    jaw=np.exp(-((y-1.61)/.044)**2)*np.clip((z+.015)/.09,0,1)
    brow=np.exp(-((y-1.704)/.012)**2-((np.abs(x)-.036)/.029)**2)*np.clip((z-.082)/.026,0,1)
    points[:,0]*=1+.12*jaw
    points[:,2]+=.0035*brow+.003*jaw
    head['attributes']['POSITION']=accessor(doc,blob,points,'VEC3','<f4')
    primitives[:]=[pr for pr in primitives if doc['materials'][pr['material']] is not old]
    tailor.textile();tailor.jacket(overcoat=True);tailor.primitive('tailoring')
    portrait(doc,blob)
    scene=doc['scenes'][doc.get('scene',0)]
    wrapper={'name':'Greylock dockhand build','scale':[1.115,1,1.075],'children':scene['nodes']}
    scene['nodes']=[len(doc['nodes'])];doc['nodes'].append(wrapper)
    write_glb(doc,blob,folder/'rb_dockhand_player.glb')


if __name__=='__main__':
    main()
