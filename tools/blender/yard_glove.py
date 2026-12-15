"""One stitched leather mitt, mirrored at runtime. Blender -b --disable-autoexec
--factory-startup --python-exit-code 1 --python tools/blender/yard_glove.py --
tools/blender/tea_sources/yard /tmp/yard_glove.glb
The input scans are Poly Haven brown_leather, 1K JPG diffuse, GL normal, rough.
"""
import bpy
import sys
import hashlib
import json
from pathlib import Path
from math import sin, cos, pi, tau, copysign
from mathutils import Vector

src, dest = map(lambda s: Path(s).resolve(), sys.argv[-2:])
bpy.ops.wm.read_factory_settings(use_empty=True)
verts, faces, uvs, colours = [], [], [], []
X, Y, Z = Vector((1,0,0)), Vector((0,1,0)), Vector((0,0,1))

# Coordinates in mm from the wrist seam. Keep one material and one draw per glove.
def point(p, u, v, color):
    x,y,z = p
    verts.append((x*.001,(122-z)*.001,y*.001))
    uvs.append((u,v))
    colours.append((*color,1))

def join(start, count):
    for i in range(count):
        j=start+i
        faces.append((j-count-1,j-count,j+1,j))

def tint(k):
    return (k*.52,k*.52,k*.52)

def loft(rows, count, base, power=.86):
    rings=[]
    for j,(z,x,y,w,h,tone) in enumerate(rows):
        start=len(verts)
        ring=[]
        for i in range(count+1):
            a=tau*i/count-pi/2
            c,s=cos(a),sin(a)
            def rounded(v):
                return copysign(abs(v)**power,v)
            crease=1+.016*sin(7*a+.027*z)+.011*sin(13*a-.055*z)
            pt=Vector((x+w*rounded(c)*crease,y+h*rounded(s)*crease,z))
            ring.append(pt)
            point(pt,i/count*.94+.03,.09+(z+100)/363,tint(base*tone*(1 if s>-.24 else .76)))
        rings.append(ring)
        if j: join(start,count)
    return rings

def cord(points,r,color,n=5):
    for i,p in enumerate(points):
        tangent=(points[min(i+1,len(points)-1)]-points[max(0,i-1)]).normalized()
        a=tangent.cross(Z if abs(tangent.z)<.87 else X).normalized()
        b=tangent.cross(a).normalized()
        start=len(verts)
        for k in range(n+1):
            angle=tau*k/n
            point(p+r*(a*cos(angle)+b*sin(angle)),.45+k*.007,.23+i*.009,color)
        if i: join(start,n)

def stitch(path,r=.88):
    for a,b in zip(path,path[1:]):
        cord([a.lerp(b,.09),a.lerp(b,.81)],r,(.99,.88,.71),4)

# Folded palm, padded back, curved striking face and a recessed opening in the cuff.
shell=loft([
 (-86,0,0,43,42,.22),(-91,0,0,55,53,.42),(-87,0,0,61,57,1.22),
 (-45,0,0,59,56,.79),(-19,0,0,55,52,.84),(-8,0,0,54,49,.55),
 (0,0,0,56,52,.92),(14,0,1,58,50,1.03),(36,-2,4,66,54,1.00),
 (51,-4,4,72,57,.95),(58,-5,2,75,60,.85),(70,-6,0,79,67,1.07),
 (93,-5,-3,83,74,1.21),(117,-4,-1,83,74,1.23),(137,-4,3,78,69,1.31),
 (151,-3,7,67,59,1.43),(162,-2,11,48,42,1.32),(169,-3,11,23,21,1.17),
 (171,-3,11,.05,.05,1.28)],32,1)
band=loft([(-81,0,0,60,56,.47),(-78,0,0,65,61,1.7),(-73,0,0,66,62,1),
 (-32,0,0,63,59,1),(-27,0,0,62,58,1.48),(-24,0,0,57,53,.52)],32,.50)
for ring in (band[1],band[-2],shell[6]):
    cord(ring,1.45,tint(.33))
for ring in (band[2],band[-3]):
    stitch([Vector((p.x*1.012,p.y*1.012,p.z)) for p in ring],1.16)
# Bound edges and dart seams run from the cuff over the welt.
for index in (0,16):
    line=[row[index] for row in shell[6:16]]
    cord(line,1.55,tint(.31))
    stitch([p+Vector((0,2.2*(-1 if index==0 else 1),0)) for p in line],1.22)
for j in (7,25):
    path=[row[j] for row in shell[6:12]]
    cord(path,1.2,tint(.46))
    stitch([p+Vector((1.55,1.6 if j==7 else -1.6,0)) for p in path],1.09)
# Separate thumb curves back into the palm. Sew the gusset below the thumb.
thumb=loft([(3,33,-12,9,12,.55),(18,44,-26,20,24,.81),(34,56,-36,25,30,1),
 (52,62,-41,28,34,1.16),(70,62,-48,28,33,1.17),(86,54,-58,27,30,1.21),
 (101,43,-63,23,23,1.29),(112,36,-63,14,15,1.17),(116,35,-63,.1,.1,.94)],20,.94,.99)
line=[row[3] for row in thumb[1:]]
cord(line,1.45,tint(.39));stitch([p+Vector((1.2,-1.47,.32)) for p in line],1.02)
# Lacing on the inside of the wrist.
for d in (-1,1):
    cord([Vector((d*17,-61,-78)),Vector((d*16,-59,-28))],2.65,tint(.32))
    for j in range(4):
        z=-73+j*11
        cord([Vector((d*17,-61,z)),Vector((0,-64,z+5)),Vector((-d*17,-60,z+11))],1.81,(.96,.80,.62))

geo=bpy.data.meshes.new("Welt and thumb")
geo.from_pydata(verts,[],faces)
geo.update()
uv=geo.uv_layers.new(name="Leather")
for loop in geo.loops:
    uv.data[loop.index].uv=uvs[loop.vertex_index]
attr=geo.color_attributes.new(name="Wear",type='FLOAT_COLOR',domain='POINT')
for i,c in enumerate(colours): attr.data[i].color=c
for f in geo.polygons:f.use_smooth=True
obj=bpy.data.objects.new("Yard mitt",geo)
bpy.context.scene.collection.objects.link(obj)
mat=bpy.data.materials.new("Oxblood hide")
mat.use_nodes=True
nodes,links=mat.node_tree.nodes,mat.node_tree.links
shader=nodes.get("Principled BSDF")
info=json.loads((src/'metadata.json').read_text())
for name,key,slot in [('diff','Diffuse','Base Color'),('rough','Rough','Roughness'),('nor_gl','nor_gl','Normal')]:
    path=src/(name+'.jpg')
    assert hashlib.md5(path.read_bytes()).hexdigest()==info[key]['1k']['jpg']['md5']
    tex=nodes.new("ShaderNodeTexImage")
    tex.image=bpy.data.images.load(str(path))
    if name!='diff':tex.image.colorspace_settings.name='Non-Color'
    tex.image.scale(512,512)
    tex.image.pack()
    out=tex.outputs['Color']
    if name=='nor_gl':
        normal=nodes.new("ShaderNodeNormalMap")
        links.new(out,normal.inputs['Color']);out=normal.outputs['Normal']
    links.new(out,shader.inputs[slot])
geo.materials.append(mat)
bpy.ops.export_scene.gltf(filepath=str(dest),export_format='GLB',export_animations=False,
    export_yup=True,export_vertex_color='ACTIVE',export_all_vertex_colors=True)
print('triangles',len(faces)*2)
