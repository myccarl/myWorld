"""CMU 动捕库（mocap.cs.cmu.edu）的 ASF/AMC 读取和正向运动学。

只做斟茶测试要用的部分：读骨架和每帧角度，算出每节骨头的世界旋转和末端位置（米，Y 朝上）。
"""
import numpy as np, math, sys
def rot(axis,deg):
    a=math.radians(deg);c,s=math.cos(a),math.sin(a)
    return {'x':np.array([[1,0,0],[0,c,-s],[0,s,c]]),'y':np.array([[c,0,s],[0,1,0],[-s,0,c]]),'z':np.array([[c,-s,0],[s,c,0],[0,0,1]])}[axis]
def euler(order,vals):
    R=np.eye(3)
    for ax,v in zip(order,vals): R=rot(ax,v)@R  # static xyz: Rz Ry Rx
    return R
def read_asf(path):
    txt=open(path).read().split('\n');bones={};i=0;length=1;hier={}
    while i<len(txt):
        l=txt[i].strip()
        if l.startswith(':units'):
            while not txt[i+1].strip().startswith(':'):
                i+=1;p=txt[i].split()
                if p[0]=='length':length=float(p[1])
        if l.startswith(':root'):
            bones['root']=dict(dir=np.zeros(3),len=0,axis=np.eye(3),dof=['tx','ty','tz','rx','ry','rz'],order='xyz')
            while not txt[i+1].strip().startswith(':'):
                i+=1;p=txt[i].split()
                if p[0]=='order':bones['root']['dof']=[x.lower() for x in p[1:]]
                if p[0]=='axis':bones['root']['order']=p[1].lower()
        if l=='begin':
            b={'dof':[]};
            while True:
                i+=1;p=txt[i].split()
                if p[0]=='end':break
                if p[0]=='name':b['name']=p[1]
                if p[0]=='direction':b['dir']=np.array(list(map(float,p[1:4])))
                if p[0]=='length':b['len']=float(p[1])
                if p[0]=='axis':b['axis']=euler(p[4].lower(),list(map(float,p[1:4])));b['order']=p[4].lower()
                if p[0]=='dof':b['dof']=[x.lower() for x in p[1:]]
            bones[b['name']]=b
        if l.startswith(':hierarchy'):
            i+=1
            while True:
                i+=1;p=txt[i].split()
                if p[0]=='end':break
                for c in p[1:]:hier[c]=p[0]
        i+=1
    return bones,hier,length
def read_amc(path):
    frames=[];cur=None
    for l in open(path):
        l=l.strip()
        if not l or l[0] in '#:':continue
        if l.isdigit():cur={};frames.append(cur);continue
        p=l.split();cur[p[0]]=list(map(float,p[1:]))
    return frames
def fk(bones,hier,frame,scale):
    """world rotation (3x3) and joint end position (metres) per bone; Y up, units inches*scale"""
    order=[];seen=set()
    def visit(n):
        if n in seen:return
        if n in hier:visit(hier[n])
        seen.add(n);order.append(n)
    for n in bones:visit(n)
    R={};P={};E={}
    for n in order:
        b=bones[n];v=frame.get(n,[])
        if n=='root':
            d=dict(zip(bones['root']['dof'],v))
            rx,ry,rz=d.get('rx',0),d.get('ry',0),d.get('rz',0)
            M=rot('z',rz)@rot('y',ry)@rot('x',rx)
            R[n]=M;E[n]=np.array([d.get('tx',0),d.get('ty',0),d.get('tz',0)])*scale;continue
        rv={'x':0,'y':0,'z':0}
        for k,val in zip(b['dof'],v):rv[k[1]]=val
        M=rot('z',rv['z'])@rot('y',rv['y'])@rot('x',rv['x'])
        C=b['axis'];L=C@M@C.T
        par=hier[n];R[n]=R[par]@L if par!='root' else R['root']@L
        # ASF convention: world = parentWorld * C * M * Cinv ; bone dir is in global rest frame
        E[n]=E[par]+R[n]@(b['dir']*b['len']*scale)
    return R,E
