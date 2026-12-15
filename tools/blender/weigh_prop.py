"""秤房用的静态戏剧道具。一个网格，封闭外形和装饰性浅浮雕，无活动结构。
用 Blender -b --disable-autoexec --factory-startup --python-exit-code 1 --python tools/blender/weigh_prop.py -- /tmp/prop.glb
"""
import sys
import bpy
import bmesh
import numpy as np
from math import cos, sin, tau, pi
from mathutils import Vector

bpy.ops.wm.read_factory_settings(use_empty=True)
mats = []
rng = np.random.default_rng(413)
y,x = np.mgrid[0:256,0:256]/256
def color(name, rgb, rough, metallic, grain=False):
    m=bpy.data.materials.new(name)
    m.use_nodes=True
    node=m.node_tree.nodes.get('Principled BSDF')
    node.inputs['Metallic'].default_value=metallic
    node.inputs['Roughness'].default_value=rough
    node.inputs['Base Color'].default_value=(*rgb,1)
    if grain:
        # 自绘核桃木纹。夹在细密横丝之间的是弯曲的年轮和菱形压纹。
        uv=x+.088*np.sin(y*7+x*5)+.016*np.sin(23*y+x*53)
        level=.87+.13*np.sin(uv*80)+.1*np.sin(uv*282)+.045*rng.normal(size=x.shape)
        level-=.24*((np.sin((x+y)*116)>.82)|(np.cos((x-y)*116)>.82))
        pixels=np.ones((*level.shape,4),dtype='float32')
        pixels[:,:,:3]=np.clip(level[:,:,None]*rgb,0,1)
        image=bpy.data.images.new('Walnut',256,256,alpha=False)
        image.pixels.foreach_set(pixels.ravel())
        image.pack()
        tex=m.node_tree.nodes.new('ShaderNodeTexImage')
        tex.image=image
        m.node_tree.links.new(tex.outputs['Color'],node.inputs['Base Color'])
    mats.append(m)
    return len(mats)-1

blue=color('Blued steel',(.073,.094,.121),.43,.67)
edge=color('Worn edge',(.246,.274,.284),.34,.72)
dark=color('Inset',(.012,.017,.024),.66,.35)
plum=color('Oxide',(.103,.111,.129),.51,.64)
nut=color('Walnut',(.56,.305,.154),.63,.02,True)
bronze=color('Tarnished brass',(.46,.272,.094),.36,.71)

# 侧视原画的横纵坐标，横轴在引擎道具的局部 +Z 上。
def point(u,v,w):
    return Vector((w,-u,v))*.001

bm=bmesh.new()
def face(verts,mat,smooth=False):
    f=bm.faces.new(verts)
    f.material_index=mat
    f.smooth=smooth
    return f

def panel(outline,depth,c=0,m=blue,wear=.64):
    left,right=([bm.verts.new(point(u,v,w)) for u,v in outline] for w in [c-depth/2,c+depth/2])
    ends=[face(list(reversed(left)),m),face(right,m)]
    for i in range(len(left)):
        face([left[i-1],left[i],right[i],right[i-1]],m)
    bmesh.ops.recalc_face_normals(bm,faces=list(bm.faces)[-len(left)-2:])
    if wear:
        edges=set(e for f in ends for e in f.edges)
        bmesh.ops.bevel(bm,geom=list(edges),offset=wear*.001,segments=1,material=edge if m!=nut else nut,affect='EDGES',clamp_overlap=True)

def turned(center,axis,profile,m=blue,n=16):
    p=point(*center)
    a=point(*axis).normalized()
    b=a.orthogonal().normalized()
    c=a.cross(b)
    prev=None
    for row in profile:
        z,r,*tint=row
        ring=[bm.verts.new(p+.001*(a*z+(b*cos(tau*i/n)+c*sin(tau*i/n))*r)) for i in range(n)]
        if prev is None:face(ring[::-1],m)
        else:
            for i in range(n):face([prev[i-1],prev[i],ring[i],ring[i-1]],tint[0] if tint else m,True)
        prev=ring
    face(prev,tint[0] if tint else m)

def relief(p,q,r,m,n=10):
    v=Vector(q)-Vector(p)
    turned(p,v,[(0,r),(v.length,r)],m,n)

def stroke(path,r,m,n=7):
    for p,q in zip(path,path[1:]):relief((*p,0),(*q,0),r,m,n)

# 深色实心轮廓，侧面有磨亮的棱和细刻线。
panel([(-56,16),(-51,29),(-40,33),(-22,38),(33,38),(43,32),(43,0),(31,-5),(8,-6),(-9,-12),(-22,-45),(-49,-39),(-40,-5),(-53,2)],21)
panel([(-55,18),(-45,29),(-27,29),(-15,18),(-14,-3),(-31,-22),(-45,-16),(-40,-5),(-51,4)],24,m=plum)
panel([(-23,32),(43,32),(50,40),(35,43),(-21,42),(-34,37)],17)
panel([(-47,26),(-51,37),(-62,44),(-61,48),(-47,45),(-36,37),(-32,27)],9,m=plum)
panel([(-55,26),(-45,39),(-43,44),(-38,43),(-42,32),(-53,21)],15)
for i in range(4): relief((-60+3*i,48-.71*i,-4),(-60+3*i,48-.71*i,4),.62,edge,6)
turned((0,24,0),(1,0,0),[(36,15),(49,14),(56,11,edge),(62,10),(141,8.5),(143,9,edge),(144,8),(144,5,plum),(144.3,4,dark)],blue,20)
panel([(33,39),(56,33),(126,32),(132,30),(137,32),(137,35),(60,37),(51,41)],7)
panel([(120,35),(130,42),(134,42),(136,34)],3.8,m=plum,wear=.44)
panel([(30,22),(45,22),(69,12),(52,4),(43,-4),(30,-4)],17)
turned((0,5,0),(1,0,0),[(41,5),(47,5.3),(51,4),(89,3.8),(91,3,edge)],plum,12)
turned((0,16,0),(1,0,0),[(-19,18),(-18,20,edge),(-14,20),(26,20),(29,19,edge),(30,17)],blue,36)
for u in [-13,24]:
    turned((0,16,0),(1,0,0),[(u,20.06),(u+.8,20.08)],plum,24)
for i in range(6):
    a=tau*i/6+pi/6
    v,w=cos(a),sin(a)
    for u,d in ((30,1),(-19,-1)):
        turned((u,16+v*12,w*12),(d,0,0),[(0,5.5),(.48,5,edge),(.49,4.4,dark)],dark,10)
    # 只在外壳上画出长椭圆凹纹。
    outline=[(-9,0),(-8,2.4),(-5,3.6),(15,3.6),(18,2.4),(19,0),(18,-2.4),(15,-3.6),(-5,-3.6),(-8,-2.4)]
    rim=[bm.verts.new(point(u,16+20.1*cos(a+h/20),20.1*sin(a+h/20))) for u,h in outline]
    mid=bm.verts.new(point(5,16+v*20.55,w*20.55))
    for j in range(len(rim)):face([mid,rim[j],rim[j-1]],dark if j<6 else plum)
panel([(28,-1),(27,-11),(22,-20),(13,-25),(-2,-25),(-15,-21),(-20,-14),(-17,-12),(-11,-18),(-3,-21),(12,-21),(20,-17),(23,-11),(24,-1)],8,m=blue,wear=.75)
panel([(-6,-3),(-2,-11),(4,-17),(8,-16),(3,-10),(3,-3)],6,m=plum,wear=.51)
wood=[(-44,-6),(-33,-9),(-18,-11),(-13,-18),(-17,-35),(-27,-58),(-28,-73),(-24,-79),(-27,-84),(-43,-86),(-62,-82),(-67,-77),(-66,-71),(-58,-60),(-49,-43),(-44,-25)]
panel(wood,23,wear=1.6)
for s in [-1,1]:
    panel([(-41+(u+41)*.94,-47+(v+47)*.947) for u,v in wood],7.6,12.4*s,nut,2.4)
    for u,v,r,d,m in [(-40,-52,4.1,16,bronze),(40,3,4.7,10,plum),(-38,15,3,12,blue),(-26,4,2.1,12,blue)]:
        turned((u,v,s*d),(0,0,s),[(-.5,r),(.69,r),(.98,r*.76,edge),(1.04,r*.56,m)],m,12)
        relief((u-r*.41,v-r*.31,s*(d+1.12)),(u+r*.41,v+r*.31,s*(d+1.12)),.48,dark,5)
    panel([(-54,15),(-37,18),(-32,14),(-35,10),(-52,10)],3,13*s,plum,.35)
stroke([(-46,-84),(-46,-90),(-51,-94),(-50,-99),(-44,-102),(-38,-99),(-38,-94),(-44,-90),(-44,-85)],1.74,plum)
bmesh.ops.recalc_face_normals(bm,faces=list(bm.faces))
bmesh.ops.triangulate(bm,faces=list(bm.faces))
data=bpy.data.meshes.new("Casting")
bm.to_mesh(data)
bm.free()
data.update()
uv=data.uv_layers.new(name="Grain")
for loop in data.loops:
    p=data.vertices[loop.vertex_index].co
    uv.data[loop.index].uv=((.076-p.y+.25*p.x)*9.1,(p.z+.091)*10.25)
obj=bpy.data.objects.new("WeighRoomProp",data)
bpy.context.scene.collection.objects.link(obj)
for m in mats:data.materials.append(m)
print("Triangles",len(data.polygons))
bpy.ops.export_scene.gltf(filepath=sys.argv[-1],export_format='GLB',export_animations=False,export_tangents=False,export_yup=True)
