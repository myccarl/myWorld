"""Tailor the shipped Rocketbox avatars for Grey Lock, using their own bind-space surfaces.

Usage: python tools/build_brummie_wardrobe.py ORIGINAL_GLB_DIR OUTPUT_DIR
The originals can be restored from the pre-wardrobe repository revision d319866.
Requires Node art dependencies, Pillow, NumPy, SciPy. Writes only the seven rb_ avatars.
"""
import argparse
import io
import json
import math
import struct
import subprocess
import tempfile
from pathlib import Path

import numpy as np
from PIL import Image
from scipy import ndimage
from scipy.spatial.transform import Rotation

ROOT=Path(__file__).resolve().parents[1]
# Outer cloth, trousers, facing, headwear, button. Colour is authored in sRGB.
ROLES={
    'rb_hero_10': ('46525a','383b3e','61717a','flat','857353'),
    'rb_male_02': ('59544b','454748','796e5d','flat','8c7959'),
    'rb_female_14': ('745e52','464a50','98806b','cloche','8b7352'),
    'rb_granny': ('68474d','4f4950','91717a','kerchief','77706b'),
    'rb_gardener': ('455450','4d4944','67726a','watch','76634d'),
    'rb_postman': ('394b60','404653','637184','service','b59860'),
    'rb_kid': ('887344','53504b','ab9661','flat','826e4c'),
}

def rgb(c):
    return np.array([int(c[i:i+2],16) for i in (0,2,4)],float)

def linear(c):
    s=rgb(c)/255
    return np.where(s<=.04045,s/12.92,((s+.055)/1.055)**2.4)

def read_glb(source):
    raw=source.read_bytes();n=struct.unpack_from('<I',raw,12)[0]
    return json.loads(raw[20:20+n]),bytearray(raw[28+n:])

def padded(n):
    return (n+3)//4*4

def replace_image(doc,bin_,view_idx,data):
    view=doc['bufferViews'][view_idx];start=view.get('byteOffset',0)
    end=start+padded(view['byteLength']);new=data+bytes(padded(len(data))-len(data))
    bin_[start:end]=new
    delta=len(new)-(end-start)
    for other in doc['bufferViews']:
        for v in [other,other.get('extensions',{}).get('EXT_meshopt_compression',{})]:
            if v.get('buffer',0)==0 and v.get('byteOffset',0)>=end:
                v['byteOffset']+=delta
    view['byteLength']=len(data)

def accessor(doc,bin_,values,kind,dtype,gpu=True):
    a=np.asarray(values,dtype);n=len(a)
    bin_.extend(bytes((-len(bin_))%4));offset=len(bin_);bin_.extend(a.tobytes())
    v={'buffer':0,'byteOffset':offset,'byteLength':a.nbytes}
    if gpu:v['target']=34963 if kind=='SCALAR' else 34962
    view=len(doc['bufferViews']);doc['bufferViews'].append(v)
    out={'bufferView':view,'componentType':{'<f4':5126,'<u2':5123,'u1':5121}[dtype],'count':n,'type':kind}
    if kind=='VEC3':
        out.update(min=a.min(axis=0).tolist(),max=a.max(axis=0).tolist())
    doc['accessors'].append(out);return len(doc['accessors'])-1

def write_glb(doc,bin_,dest):
    doc['buffers'][0]['byteLength']=len(bin_)
    chunk=json.dumps(doc,ensure_ascii=False,separators=(',',':')).encode()
    chunk+=b' '*(-len(chunk)%4);bin_.extend(bytes(-len(bin_)%4))
    dest.write_bytes(struct.pack('<4sII',b'glTF',2,28+len(chunk)+len(bin_))+
        struct.pack('<I4s',len(chunk),b'JSON')+chunk+struct.pack('<I4s',len(bin_),b'BIN\x00')+bin_)

class Tailor:
    def __init__(self,doc,bin_,geo,name):
        self.doc=doc;self.bin=bin_;self.name=name
        self.cloth,self.trouser,self.facing,self.cap,self.brass=ROLES[name]
        self.p=np.array(geo['verts']);self.head=np.array(geo['head']);self.uv=np.array(geo['uv'])
        self.skin=np.array(geo['j']);self.w=np.array(geo['w']);self.faces=np.array(geo['index']).reshape(-1,3)
        self.bones=geo['bones'];self.names={b['name']:i for i,b in enumerate(self.bones)}
        self.head_tri=self.head[np.asarray(geo['headIndex']).reshape(-1,3)];self.h=float(self.head[:,1].max());self.hip=self.bone('pelvis')[1];self.chest=self.bone('spine_03')[1]
        self.neck=self.bone('neck_01')[1];self.half=self.bone('upperarm_l')[0]
        self.v=[];self.norm=[];self.ix=[];self.col=[];self.j=[];self.weights=[]
        self.body_tri=self.p[self.faces]
        self.headJ=self.names['head']
    def bone(self,key):return np.array(self.bones[self.names[key]]['pos'])
    def surface(self,x,y):
        # Project onto the actual jacket, interpolate the exported skin weights.
        t=self.body_tri;ax=t[:,1,0]-t[:,0,0];ay=t[:,1,1]-t[:,0,1]
        bx=t[:,2,0]-t[:,0,0];by=t[:,2,1]-t[:,0,1];den=ax*by-ay*bx
        den=np.where(np.abs(den)>1e-10,den,np.nan)
        vx=x-t[:,0,0];vy=y-t[:,0,1];u=(vx*by-vy*bx)/den;v=(ax*vy-ay*vx)/den
        mask=(u>=-.00001)&(v>=-.00001)&(u+v<=1.00001)
        if not np.any(mask):
            i=np.argmin((self.p[:,0]-x)**2+(self.p[:,1]-y)**2-.0002*self.p[:,2])
            return self.p[i,2],self.skin[i].tolist(),self.w[i].tolist()
        z=t[:,0,2]+u*(t[:,1,2]-t[:,0,2])+v*(t[:,2,2]-t[:,0,2])
        tri=np.argmax(np.where(mask,z,-np.inf));ids=self.faces[tri]
        blend=np.zeros(len(self.bones))
        for i,f in zip(ids,[1-u[tri]-v[tri],u[tri],v[tri]]):
            np.add.at(blend,self.skin[i],self.w[i]*f)
        bones=np.argsort(blend)[-4:][::-1];weights=np.maximum(blend[bones],0)
        return z[tri],bones.tolist(),(weights/max(weights.sum(),1e-10)).tolist()
    def vertex(self,pt,colour,j=None,w=None,tint=1):
        idx=len(self.v);self.v.append(pt);self.col.append((linear(colour)*tint).clip(0,1))
        self.j.append([self.headJ,0,0,0] if j is None else j)
        self.weights.append([1,0,0,0] if w is None else w);return idx
    def quad(self,a,b,c,d):self.ix.extend([a,b,c,a,c,d])
    def front(self,x,y,colour,lift=.008):
        z,j,w=self.surface(x,y);return self.vertex([x,y,z+lift],colour,j,w)
    def facing_strip(self,rows,side,colour):
        # Follow each station of the chest so the flap also fits seated poses.
        for i,(xa,xb,y) in enumerate(rows):
            a=self.front(side*xa,y,colour,.011);b=self.front(side*xb,y,colour,.014)
            if i:self.quad(a-2,b-2,b,a)
    def button(self,x,y,r,colour):
        z,j,w=self.surface(x,y);c=self.vertex([x,y,z+.015],colour,j,w)
        ring=[self.vertex([x+r*math.cos(i*math.tau/8),y+r*math.sin(i*math.tau/8),z+.012],colour,j,w) for i in range(8)]
        for i in range(8):self.ix.extend([c,ring[i],ring[(i+1)%8]])
    def jacket(self,overcoat=False):
        span=self.neck-self.hip; hw=self.half
        lapel=tuple(np.rint(rgb(self.cloth)*.76+rgb(self.facing)*.24).astype(int))
        lapel=''.join(f'{c:02x}' for c in lapel)
        work=not overcoat and self.name in ('rb_gardener','rb_postman','rb_kid','rb_male_02')
        for side in [-1,1]:
            if not work:
                rows=[(.20,.46,.94),(.22,.55,.84),(.25,.42,.70),(.22,.51,.67),(.17,.34,.51),(.05,.06,.34)]
                self.facing_strip([(a*hw,b*hw,self.hip+t*span) for a,b,t in rows],side,lapel)
            self.facing_strip([(a*hw,b*hw,self.hip+t*span) for a,b,t in [(.025,.26,.98),(.1,.24,.87),(.17,.18,.80)]],side,
                self.facing if self.name=='rb_postman' else 'bfb195')
            self.facing_strip([(a*hw,b*hw,self.hip+t*span) for a,b,t in [(.46,.82,.22),(.48,.82,.198)]],side,lapel)
        for t in ([.78,.59,.40,.21,.06] if self.name in ('rb_postman','rb_gardener') else [.31,.20,.09]):
            self.button(0,self.hip+t*span,.007*self.h/1.8,self.brass)
        if not overcoat and self.name not in ['rb_hero_10','rb_granny','rb_female_14']:return
        # Fit the waistband to actual bind-space rings. A small split behind
        # the knees lets the two weighted tails follow independent legs.
        def side_section(y,a):
            tri=self.body_tri
            along=tri[:,:,0]*math.sin(a)+tri[:,:,2]*math.cos(a)
            across=tri[:,:,0]*math.cos(a)-tri[:,:,2]*math.sin(a)
            delta=tri[:,:,1]-y
            dx=across[:,1]-across[:,0];dy=delta[:,1]-delta[:,0]
            ex=across[:,2]-across[:,0];ey=delta[:,2]-delta[:,0]
            den=dx*ey-dy*ex;den=np.where(np.abs(den)>1e-10,den,np.nan)
            u=(-across[:,0]*ey+delta[:,0]*ex)/den;v=(-dx*delta[:,0]+dy*across[:,0])/den
            ok=(u>=-.00001)&(v>=-.00001)&(u+v<=1.00001)
            rr=along[:,0]+u*(along[:,1]-along[:,0])+v*(along[:,2]-along[:,0])
            rr=np.where(ok&(rr>0)&(rr<hw*1.27),rr,-np.inf)
            m=rr.max();return m if np.isfinite(m) else hw*.84
        n=20
        for side in [-1,1]:
            for row,(t,add) in enumerate([(.105,-.004),(.075,.006),(.03,.009),(-.016,.012),(-.062,.018),(-.109,.026),(-.154,.035)]):
                if self.name!='rb_hero_10':t*=.82
                y=self.hip+t*self.h
                for i in range(n+1):
                    a=side*(.225+(math.pi-.28)*i/n)
                    r=side_section(max(self.hip-.033*self.h,y),a)+add+.0045*math.cos(a*7)*(1-row/9)
                    mix=min(.83,max(0,(-t+.02)*5.0));upper=max(0,t*2.3)
                    joints=[self.names['pelvis'],self.names['thigh_'+('l' if side>0 else 'r')],self.names['spine_01'],0]
                    ix=self.vertex([r*math.sin(a),y,r*math.cos(a)],self.cloth,joints,[1-mix-upper,mix,upper,0],.90+.10*math.cos(5*a))
                    if i and row:self.quad(ix-n-2,ix-n-1,ix,ix-1)
    def hat(self):
        pts=self.head[self.head[:,1]>self.h-.094*self.h/1.8]
        xl,yl,zl=pts.min(axis=0);xh,yh,zh=pts.max(axis=0)
        cx=(xl+xh)/2;cz=(zl+zh)/2;rx=(xh-xl)/2*1.08;rz=(zh-zl)/2*1.06
        eye=self.bone('Bip01 LEye') if 'Bip01 LEye' in self.names else self.bone('head')+[0,.085,0]
        band=max(eye[1]+.048*self.h/1.8,self.h-.105*self.h/1.8)
        self.doc['scenes'][self.doc.get('scene',0)]['extras']['greyLockHatBand']=float(band+.002)
        height=self.h-band+.015*self.h/1.8
        crown=getattr(self,'crown',None) or (self.cloth if self.cap not in ('flat','watch') else {'rb_hero_10':'4e4d45','rb_kid':'675b4b','rb_male_02':'524f46'}.get(self.name,'454a45'))
        if self.cap=='flat':profile=[(.99,0,-.005),(1.0,.11,0),(1.08,.25,.018),(1.09,.45,.014),(1.01,.71,0),(.81,.92,-.012),(.48,1.02,-.020),(.03,1.03,-.026)]
        elif self.cap=='service':profile=[(.99,0,0),(.99,.20,0),(1.07,.32,.002),(1.18,.76,.004),(1.12,.95,0),(.70,1,0),(.03,1,0)]
        elif self.cap=='cloche':profile=[(1.15,-.05,.003),(1.13,.06,0),(1.01,.17,0),(.99,.44,0),(.90,.78,0),(.58,.99,0),(.04,1.07,0)]
        elif self.cap=='kerchief':profile=[(1.02,.05,0),(1.05,.26,0),(1,.59,0),(.83,.88,0),(.49,1.04,0),(.04,1.06,0)]
        else:profile=[(1.025,0,0),(1.055,.20,0),(1.02,.31,0),(1,.64,0),(.85,.89,0),(.52,1.04,0),(.05,1.06,0)]
        def hair_top(x,z):
            tri=self.head_tri
            ax,az=(tri[:,1]-tri[:,0])[:,[0,2]].T;bx,bz=(tri[:,2]-tri[:,0])[:,[0,2]].T
            den=ax*bz-az*bx;den=np.where(abs(den)>1e-11,den,np.nan)
            dx=x-tri[:,0,0];dz=z-tri[:,0,2];u=(dx*bz-dz*bx)/den;v=(ax*dz-az*dx)/den
            ok=(u>=0)&(v>=0)&(u+v<=1)
            return (tri[:,0,1]+u*(tri[:,1,1]-tri[:,0,1])+v*(tri[:,2,1]-tri[:,0,1]))[ok].max() if ok.any() else -np.inf
        n=32
        for row,(rad,h,bias) in enumerate(profile):
            for i in range(n):
                a=i*math.tau/n;s=math.sin(a);c=math.cos(a)
                gore=(1-.016*(1+math.cos(a*8))*.5) if self.cap=='flat' and row>=2 else 1
                y=band+h*height+.003*s
                if self.cap=='flat':y-=max(0,c)*.056*math.sin(row*math.pi/(len(profile)-1))
                if self.cap=='kerchief':y-=max(-c,0)*.087*(1-h)
                col=crown if row>1 else self.facing if self.cap in ('cloche','kerchief') else '423f36'
                xx,zz=cx+rx*rad*s*gore,cz+rz*rad*c*gore+bias
                if row>=2:y=max(y,hair_top(xx,zz)+.010*self.h/1.8)
                base=self.vertex([xx,y,zz],col,tint=.86+.12*(i%4)/3)
                if row:
                    old=base-n;step=1 if i+1<n else 1-n
                    self.quad(old,old+step,base+step,base)
        mid=self.vertex([cx,band+profile[-1][1]*height,cz+profile[-1][2]],crown)
        for i in range(n):self.ix.extend([mid,mid-n+i,mid-n+(i+1)%n])
        if self.cap in ('flat','service'):
            # A crescent-shaped visor projects beyond the brow, curves down at its sides.
            for i in range(19):
                a=-1.24+2.48*i/18;c=math.cos(a);sn=math.sin(a)
                for r in [0,1]:
                    tip=(.051 if self.cap=='flat' else .042)*c*r
                    ix=self.vertex([cx+rx*sn*(1+.05*r),band+.006-.011*r-.016*sn*sn,cz+rz*c+tip],crown if self.cap=='flat' else '383a35')
                    if i and r:self.quad(ix-3,ix-2,ix,ix-1)
        if self.cap=='kerchief':
            for dx,h in [(-1,.075),(1,.092)]:
                a=self.vertex([cx,band-.049,cz-rz],crown);b=self.vertex([cx+dx*.037,band-.051,cz-rz*.92],self.facing)
                c=self.vertex([cx+dx*.058,band-h-.080,cz-rz*.80],crown);self.ix.extend([a,b,c])
    def eyepatch(self):
        eye=self.bone('Bip01 LEye');x,y,z=eye
        # The outer temple sits farther back than the inner canthus.
        top=self.bone('Bip01 LEyeBlinkTop');z=max(z,top[2])+.019
        rx=.028*self.h/1.8;ry=rx*.82
        mid=self.vertex([x,y,z+.007],'463d35');rings=[]
        for k in range(16):
            a=k*math.tau/16;u=rx*math.cos(a);v=ry*math.sin(a)
            rings.append(self.vertex([x+u,y+v,z-.27*u-.05*v],'4d433b'))
        for i in range(16):self.ix.extend([mid,rings[i],rings[(i+1)%16]])
        # Two narrow straps follow the face around each temple and disappear under hair.
        for points in [[(x+rx*.85,y+.004,z-.27*rx),(x+.043,y+.012,z-.018),(x+.058,y+.021,z-.044),(x+.054,y+.027,z-.080)],
                       [(x-rx*.72,y+.012,z+.006),(x-.041,y+.025,z+.004),(x-.065,y+.038,z-.008),(x-.092,y+.043,z-.038),(x-.112,y+.045,z-.073)]]:
            for i,(xx,yy,zz) in enumerate(points):
                ix=self.vertex([xx,yy-.0027,zz],'413a32');self.vertex([xx,yy+.0027,zz],'413a32')
                if i:self.quad(ix-2,ix-1,ix+1,ix)
        # A moulded cotton dressing follows the damaged left cheek to the corner
        # of the mouth. Its layered edge and securing tabs read in profile, too.
        scale=self.h/1.75
        def face(xx,yy):
            tri=self.head_tri
            ax,ay=(tri[:,1]-tri[:,0])[:,:2].T;bx,by=(tri[:,2]-tri[:,0])[:,:2].T
            den=ax*by-ay*bx;den=np.where(abs(den)>1e-10,den,np.nan)
            dx=xx-tri[:,0,0];dy=yy-tri[:,0,1];u=(dx*by-dy*bx)/den;v=(ax*dy-ay*dx)/den
            ok=(u>=0)&(v>=0)&(u+v<=1)
            if np.any(ok):
                return (tri[:,0,2]+u*(tri[:,1,2]-tri[:,0,2])+v*(tri[:,2,2]-tri[:,0,2]))[ok].max()
            return self.head[np.argmin((self.head[:,0]-xx)**2+(self.head[:,1]-yy)**2-.0001*self.head[:,2]),2]
        rows=[(.018,.041,.022),(.006,.066,.013),(.002,.077,-.001),(-.003,.077,-.019),
              (-.008,.065,-.039),(-.014,.046,-.053),(-.012,.025,-.063)]
        for row,(lo,hi,dy) in enumerate(rows):
            for i in range(9):
                u=i/8;xx=max(.003,(lo+.012+(hi-lo)*u)*scale);yy=y+(dy-.026+.008*u)*scale
                zz=face(xx,yy)+(.0035+.0038*math.sin(math.pi*u))*scale
                k=self.vertex([xx,yy,zz],['b0a18a','c3b69d','b8aa91','c7bba2','b8ab94','bdaf95','a99a82'][row],tint=.94+.04*math.sin(i*1.8))
                if row and i:self.quad(k-10,k-9,k,k-1)
    def weave_texture(self):
        n=128;y,x=np.indices((n,n))
        slope=np.where((x//16)%2,1,-1);grain=np.cos(2*math.pi*(x+slope*y)/5.12)
        fleck=np.sin(x*23.31+y*19.13)*np.cos(x*7.48-y*3.132)
        val=(223+10*grain+9*fleck+4*np.cos(2*math.pi*x/16)).clip(0,255).astype(np.uint8)
        out=io.BytesIO();Image.fromarray(np.stack([val,val,val],axis=2)).save(out,format='WEBP',quality=91)
        self.bin.extend(bytes(-len(self.bin)%4));o=len(self.bin);img=out.getvalue();self.bin.extend(img)
        vi=len(self.doc['bufferViews']);self.doc['bufferViews'].append({'buffer':0,'byteOffset':o,'byteLength':len(img)})
        ii=len(self.doc['images']);self.doc['images'].append({'name':'Grey Lock woven cloth','mimeType':'image/webp','bufferView':vi})
        self.weave_id=len(self.doc['textures']);self.doc['textures'].append({'extensions':{'EXT_texture_webp':{'source':ii}}})
    def primitive(self,purpose):
        v=np.asarray(self.v);idx=np.array(self.ix).reshape(-1,3);norm=np.zeros_like(v)
        crosses=np.cross(v[idx[:,1]]-v[idx[:,0]],v[idx[:,2]]-v[idx[:,0]])
        for k in range(3):np.add.at(norm,idx[:,k],crosses)
        norm/=np.maximum(np.linalg.norm(norm,axis=1)[:,None],1e-9)
        mat=len(self.doc['materials']);self.doc['materials'].append({'name':'Grey Lock '+purpose,'doubleSided':True,
          'pbrMetallicRoughness':{'metallicFactor':0,'roughnessFactor':.94}})
        if purpose!='left eye dressing':
            self.doc['materials'][mat]['pbrMetallicRoughness']['baseColorTexture']={'index':self.weave_id}
        attrs={}
        for key,val,kind,dtype in [('POSITION',v,'VEC3','<f4'),('NORMAL',norm,'VEC3','<f4'),('COLOR_0',np.column_stack([np.round(np.array(self.col)*255),np.full(len(self.col),255)]),'VEC4','u1'),('JOINTS_0',self.j,'VEC4','u1'),('WEIGHTS_0',self.weights,'VEC4','<f4')]:
            attrs[key]=accessor(self.doc,self.bin,val,kind,dtype)
            if key=='COLOR_0':self.doc['accessors'][attrs[key]]['normalized']=True
        tex=np.column_stack([v[:,0]+v[:,2]*.53,v[:,1]+v[:,2]*.72])*8
        attrs['TEXCOORD_0']=accessor(self.doc,self.bin,tex,'VEC2','<f4')
        self.doc['meshes'][0]['primitives'].append({'attributes':attrs,'indices':accessor(self.doc,self.bin,idx.flatten(),'SCALAR','<u2'),'material':mat})
        self.v.clear();self.ix.clear();self.col.clear();self.j.clear();self.weights.clear()
    def textile(self):
        mat=next(m for m in self.doc['materials'] if m['name'].endswith(' body'))
        image=self.doc['textures'][mat['pbrMetallicRoughness']['baseColorTexture']['index']]['extensions']['EXT_texture_webp']['source']
        vi=self.doc['images'][image]['bufferView'];view=self.doc['bufferViews'][vi];lo=view.get('byteOffset',0)
        source=np.asarray(Image.open(io.BytesIO(self.bin[lo:lo+view['byteLength']])).convert('RGB'),dtype=np.float32)
        h,w,_=source.shape
        # Rasterise position and hand influence into the actual body UV islands.
        pos=np.zeros((h,w,4),np.float32);mask=np.zeros((h,w),bool)
        hand=np.array([any(q in b['name'].lower() for q in ('hand','finger','index','middle','thumb','ring','pinky')) for b in self.bones])
        a=np.column_stack([self.p,(hand[self.skin]*self.w).sum(axis=1)])
        coords=self.uv*np.array([w,h])-.5
        for tri in self.faces:
            uv=coords[tri];p0=uv[0];p1,p2=uv[1]-p0,uv[2]-p0
            det=p1[0]*p2[1]-p1[1]*p2[0]
            if abs(det)<1e-9:continue
            x0,y0=np.maximum(0,np.ceil(uv.min(axis=0)).astype(int));x1,y1=np.minimum([w-1,h-1],np.floor(uv.max(axis=0)).astype(int))
            if x1<x0 or y1<y0:continue
            yy,xx=np.ogrid[y0:y1+1,x0:x1+1];dx=xx-p0[0];dy=yy-p0[1]
            u=(dx*p2[1]-dy*p2[0])/det;v=(p1[0]*dy-p1[1]*dx)/det;m=(u>=-1e-5)&(v>=-1e-5)&(u+v<=1.00001)
            val=a[tri[0]]+u[...,None]*(a[tri[1]]-a[tri[0]])+v[...,None]*(a[tri[2]]-a[tri[0]])
            pos[y0:y1+1,x0:x1+1][m]=val[m];mask[y0:y1+1,x0:x1+1]|=m
        x,y,z,hand=pos.transpose((2,0,1))
        shade=source@np.array([.24,.58,.18]);coarse=ndimage.gaussian_filter(shade,4)
        lit=np.clip(.90+.37*(shade-84)/145+.19*(shade-coarse)/35,.58,1.32)
        upper=y>self.hip-.045*self.h
        base=np.where(upper[:,:,None],rgb(self.cloth),rgb(self.trouser))
        base=np.where((y<.073*self.h)[:,:,None],rgb('51483c'),base)
        torso=(y>self.hip)&(np.abs(x)<self.half)&(z>0);depth=(y-self.hip)/(self.neck-self.hip)
        opening=np.clip((depth-.27)/.66,0,1)*self.half*.40
        shirt=torso&(np.abs(x)<opening)
        base=np.where(shirt[:,:,None],rgb('d0c6ad'),base)
        if self.name=='rb_kid':
            base=np.where(((np.abs(x)>self.half*.84)&upper)[:,:,None],rgb('aaa18c'),base)
        if self.name=='rb_postman':
            base=np.where(torso[:,:,None],rgb(self.cloth),base)
            base=np.where((upper&(abs(depth-.15)<.031))[:,:,None],rgb('68533e'),base)
            belt=torso&(abs(x/self.half-(depth-.5)*1.3)<.082)
            base=np.where(belt[:,:,None],rgb('846948'),base)
        if self.name=='rb_gardener':
            base=np.where((torso&(depth<.78))[:,:,None],rgb(self.cloth),base)
        if self.name in ('rb_male_02','rb_female_14','rb_hero_10'):
            tie=shirt&(np.abs(x)<(.009+.009*depth))&(depth<.97)
            base=np.where(tie[:,:,None],rgb('51423b'),base)
        waistcoat=torso&(np.abs(x)<self.half*.40)&~shirt&(self.name not in ('rb_postman','rb_gardener'))
        base=np.where(waistcoat[:,:,None],rgb(self.facing),base)
        # Cloth fibres stay low contrast at native mip resolution. Large folds
        # come from the original fabric scan; source colours and printed logos do not.
        yy,xx=np.indices((h,w));twill=(np.sin((xx+(.5-yy%12/12)*yy)*1.03)*.016+
                                        np.cos(xx*.59+yy*.91)*.016)
        lit=np.where(torso&shirt,1+.055*np.sin(.2*xx+.34*yy),lit)
        weave=(1+twill+.018*np.sin(x*190*np.pi))*lit
        result=base*weave[:,:,None]
        preserve=np.clip((hand-.28)/.52,0,1)
        preserve=np.where(upper&(hand<.82)&(source[:,:,0]>source[:,:,1]*1.8),0,preserve)
        if self.name=='rb_gardener':
            yellow=(source[:,:,0]>source[:,:,2]*1.65)&(source[:,:,1]>source[:,:,2]*1.42)
            source=np.where(yellow[:,:,None],rgb('746146')*lit[:,:,None],source)
        result=result*(1-preserve[:,:,None])+source*preserve[:,:,None]
        # Extend the nearest island's new paint into its mip padding.
        _,indices=ndimage.distance_transform_edt(~mask,return_indices=True)
        result=result[tuple(indices)]
        out=io.BytesIO();Image.fromarray(result.clip(0,255).astype(np.uint8)).save(out,format='WEBP',quality=89,method=5)
        replace_image(self.doc,self.bin,vi,out.getvalue())
    def walk(self,geo):
        clip=next(a for a in self.doc['animations'] if a['name']=='walk')
        role=.44 if self.name in ('rb_kid','rb_granny') else 1.
        for c in clip['channels']:
            n=self.doc['nodes'][c['target']['node']]['name']
            if c['target']['path']!='rotation' or n not in geo['walk']:continue
            track=geo['walk'][n];t=np.array(track['times']);phase=2*np.pi*(t-t[0])/(t[-1]-t[0]);wave=np.sin(phase);side=1 if n.endswith('_l') else -1
            if n=='spine_02':x=4+1.2*np.cos(phase*2);y=wave*.6;z=0*wave
            elif n=='spine_03':x=-2+wave*.35;y=2.6*wave;z=0*wave
            elif n=='head':x=3.5+.9*np.cos(phase*2);y=-1.4*wave;z=0*wave
            elif n.startswith('clavicle'):x=0*wave;y=-side*(1.7+.7*side*wave);z=-side*(3.7+.65*side*wave)
            else:x=2.7+.85*side*wave;y=0*wave;z=side*(1.5+wave*.3)
            q=Rotation.from_quat(self.bones[self.names[n]]['parentQuat']);turn=Rotation.from_euler('xyz',np.column_stack([x,y,z])*role,degrees=True)
            result=(q.inv()*turn*q*Rotation.from_quat(track['quats'])).as_quat()
            orig=clip['samplers'][c['sampler']];copy={**orig,'output':accessor(self.doc,self.bin,result,'VEC4','<f4',False)}
            c['sampler']=len(clip['samplers']);clip['samplers'].append(copy)

def main():
    parser=argparse.ArgumentParser(description=__doc__);parser.add_argument('source',type=Path);parser.add_argument('output',type=Path);args=parser.parse_args()
    args.output.mkdir(parents=True,exist_ok=True)
    with tempfile.TemporaryDirectory() as tmp:
        subprocess.run(['node',str(ROOT/'tools/rocketbox_cloth_data.mjs'),str(args.source),tmp],check=True)
        for name in ROLES:
            f=name+'.glb';geo=json.loads((Path(tmp)/(f+'.json')).read_text());doc,bin_=read_glb(args.source/f)
            scene=doc['scenes'][doc.get('scene',0)].setdefault('extras',{})
            if 'greyLockHeight' in scene:raise ValueError('Use the unaltered Rocketbox GLB as input.')
            tailor=Tailor(doc,bin_,geo,name)
            scene['greyLockHeight']=float(max(tailor.p[:,1].max(),tailor.head[:,1].max())-min(tailor.p[:,1].min(),tailor.head[:,1].min()))
            tailor.textile();tailor.weave_texture();tailor.jacket();tailor.primitive('tailoring');tailor.hat();tailor.primitive('headwear')
            if name in ('rb_male_02','rb_female_14'):tailor.eyepatch();tailor.primitive('left eye dressing')
            tailor.walk(geo)
            write_glb(doc,bin_,args.output/f);print(f,(args.output/f).stat().st_size,flush=True)

if __name__=='__main__':main()
