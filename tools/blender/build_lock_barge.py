"""Grey Lock, 38-foot iron-sided coal lighter. Blender 5, metres, Z up.
blender -b --disable-autoexec -P tools/blender/build_lock_barge.py
The waterline is 0.48 m below the working deck. Origin at the mast deck.
"""
import bpy
import math
from pathlib import Path

bpy.ops.wm.read_factory_settings(use_empty=True)
mats = {}
# Lengthwise stations. The stem has more rake and sheer than the counter.
stations = [
    (-6.0, .012, .32), (-5.9, .18, .28), (-5.63, .46, .21),
    (-5.23, .74, .14), (-4.65, .94, .067), (-3.9, 1.04, .014),
    (-3.17, 1.07, 0), (2.95, 1.07, 0), (3.94, 1.03, .012),
    (4.78, .91, .062), (5.36, .65, .12), (5.7, .26, .155),
    (5.79, .016, .16)
]

def section(x, w, sheer, side, y, r):
    depth = max(0, -y)
    return (x * (1 - depth ** 2 * .048), side * w * r, y + sheer * (1 - .5 * depth))

def strake(name, profile, side, finish):
    verts, uvs, faces = [], [], []
    width = len(profile)
    for j, st in enumerate(stations):
        v = 0
        for i, (y, r) in enumerate(profile):
            p = section(*st, side, y, r)
            if i:
                v += math.dist(verts[-1], p)
            verts.append(p)
            uvs.append(((st[0]+6)/2.6, v/1.4))
            if i and j:
                a = j*width+i
                ids = [a-width-1, a-width, a, a-1]
                faces.append(ids if side == 1 else ids[::-1])
    geo = bpy.data.meshes.new(name)
    geo.from_pydata(verts, [], faces)
    uv = geo.uv_layers.new()
    for loop in geo.loops:
        uv.data[loop.index].uv = uvs[loop.vertex_index]
    if finish not in mats:
        mats[finish] = bpy.data.materials.new(finish)
        mats[finish].use_backface_culling = False
    geo.materials.append(mats[finish])
    for f in geo.polygons:
        f.use_smooth = True
    obj = bpy.data.objects.new(name, geo)
    bpy.context.collection.objects.link(obj)

for side in [-1, 1]:
    strake('Bilge', [(-1.16,0),(-1.16,.66),(-1.12,.8),(-1.02,.87),
            (-.82,.923),(-.52,.972),(-.27,.99),(.045,1)], side, 'Pitch')
    strake('Red sheer', [(.045,1),(.217,1)], side, 'Oxblood')
    strake('Rail', [(.217,1),(.218,1.033),(.275,1.034),(.29,1.02),
            (.29,.926),(.275,.914),(.226,.914),(.216,.947),(-.025,.947)], side, 'Gunwale')
    strake('Lining', [(-.025,.947),(-.66,.92),(-.69,0)], side, 'Planking')
    strake('Deck', [(0,.964),(0,0)], side, 'Planking')
    for y,w in [(-.36,.994),(-.084,1),(.032,1)]:
        strake('Rubbing iron', [(y-.024,w-.01),(y-.019,w+.025),
                (y+.019,w+.025),(y+.024,w-.01)],side,'Strap')
    strake('Coach line', [(.188,1.006),(.207,1.006)],side,'Ivory')
out = Path(__file__).resolve().parents[2] / 'game/assets/shore/lock_barge.glb'
bpy.ops.export_scene.gltf(filepath=str(out),export_format='GLB', export_animations=False,
                          export_cameras=False, export_lights=False,export_yup=True)
