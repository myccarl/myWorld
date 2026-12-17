"""Welt pocket shared by the two weigh-house inserts and the night vigil."""
from math import cos, sin, pi
import bpy
from mathutils.bvhtree import BVHTree
from hands_lib import UP, arc, ease, material, mesh_obj
from hand_shots.common import V
from hand_shots.s02 import Town, anchor


class Coat(Town):
    body = True
    inside = empty = False
    options = dict(keepPose=True, coatLoad="weight")
    eye, look = V(.57,.489,1.169), V(.111,.129,1.012)
    eye_portrait = V(.683,.632,1.222)
    side = V(.893,-.022,1.021),look
    step = .052

    def depth(self,t):
        if self.empty:return .009
        if self.inside:return .016+.008*ease(t,.272,1.06)
        return .021*ease(t,.192,1.417)-.005*ease(t,2.1,3.8)

    def cloth(self):
        # Ray cast from the waist to the actual jacket. Keep the arm and
        # hand out of the fit even on rigs where the idle hand crosses it.
        verts,faces=[],[]
        graph=bpy.context.evaluated_depsgraph_get()
        for obj in self.a.meshes:
            o=obj.evaluated_get(graph)
            good=[g.index for g in o.vertex_groups if any(w in g.name for w in ("spine","pelvis","thigh"))]
            ok=[any(g.group in good and g.weight>.12 for g in v.groups) for v in o.data.vertices]
            offset=len(verts)
            verts.extend(o.matrix_world@v.co for v in o.data.vertices)
            faces.extend(tuple(offset+i for i in p.vertices) for p in o.data.polygons if all(ok[i] for i in p.vertices))
        return BVHTree.FromPolygons(verts,faces)

    def shell(self,u,v):
        a=(42+u*41)*pi/180
        n=V(sin(a),cos(a))
        k=max(0,1-u*u)
        z=-.181*v-.017*k-.024*u
        base=UP*(self.top+z-.014)
        hit=self.body_mesh.ray_cast(base+n*.26,-n,.21)[3]
        r=.26-hit if hit is not None else self.radius
        # Narrow welt at the mouth, fabric drawn back into the side seam
        # and hem. No stitched outline around an applied rectangular bag.
        stretch=k*k*(1-v**3)
        ease_in=(.033 if self.inside else .009)+.014*sin(pi*v)
        fold=.0026*sin(8*u-2*v)*sin(pi*v)+.0023*cos(12*u+v)
        taper=.012*(v**5+abs(u)**6)
        return n*(r+(ease_in+fold)*stretch-taper+.001)+UP*z

    def build(self):
        self.female="Female" in self.a.arm.name
        hip=self.a.bone_world(0,"thigh_r")
        self.radius=.139 if self.female else .17
        self.top=hip.z+(.196 if self.female else .202)
        self.body_mesh=self.cloth()
        fabric=(.134,.084,.063) if self.female else (.021,.021,.024)
        def shade(name,z):
            return material(name,tuple(c*z for c in fabric)+(1,),.96)
        cloth,thread,shadow=shade("Tailored wool",1),shade("Stitch",1.82),shade("Lining",.22)
        g=self.group("Pocket",lambda t:anchor(UP*(self.top-self.depth(t))))
        def cut(name,fn,n,m,mat):
            verts,faces,uv=[],[],[]
            for j in range(m+1):
                for i in range(n+1):
                    verts.append(fn(i*2/n-1,j/m))
                    uv.append((i/n,j/m))
                    if i*j:
                        k=len(verts)-1
                        faces.append((k-n-2,k-n-1,k,k-1))
            obj=mesh_obj(name,verts,faces,mat,uv)
            for poly in obj.data.polygons:poly.use_smooth=True
            self.part(obj,V(0,0),root=g)
        cut("Lip",lambda u,v:self.shell(u,.123*v)+V(.004,.004),32,4,cloth)
        cut("Opening",lambda u,v:self.shell(u,0)*(1-.28*v)-UP*(v*.012),28,2,shadow)
        for a,b,mat in [(0,.012,shadow),(.013,.072,cloth),(.072,.081,thread),(.084,.097,shadow)]:
            cut("Welt",lambda u,v:self.shell(u,a+(b-a)*v)+V(.002,.002),32,2,mat)

    def hand(self,s,t):
        if s=="l":return None,0
        n=V(.67,.743)
        p=self.shell(0,0)+UP*(self.top-self.depth(t))
        if self.inside:
            r=ease(t,.99,1.82) if self.empty else 0
            point=p-(.014 if self.female else .026)*n-UP*(.003+.008*ease(t,.1,.79))
            if self.empty:
                point+=n*(.006*r)+UP*(.008*r+.004*sin(6*t))
            return self.at(s,point,V(-.21,.17,-1),-n),1
        touch=ease(t,.014,.816)
        point=p+.045*n-UP*.023
        point=arc(point+V(.066,.041,-.052),point,touch,.065)
        return self.at(s,point,V(-.251,.31,-1),-n),1

    def grips(self,t):
        if self.empty:return [("r","relax",.42+.4*ease(t,.5,1.44))]
        if self.inside:return [("r","grip",.51+.45*ease(t,.14,.903))]
        return [("r","flat",.902)]
