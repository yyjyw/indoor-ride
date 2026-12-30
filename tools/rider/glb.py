# GLB 읽기(넘파이): meshes(path) → [{name, mat, pos, nrm, uv, idx, col}] 월드 좌표
import json,struct,numpy as np
CT={5120:np.int8,5121:np.uint8,5122:np.int16,5123:np.uint16,5125:np.uint32,5126:np.float32}; NC={'SCALAR':1,'VEC2':2,'VEC3':3,'VEC4':4,'MAT4':16}
def load(path):
    b=open(path,'rb').read(); n=struct.unpack('<I',b[12:16])[0]; j=json.loads(b[20:20+n]); B=memoryview(b)[20+n+8:]
    def acc(i):
        a=j['accessors'][i]; v=j['bufferViews'][a['bufferView']]; t=CT[a['componentType']]; c=NC[a['type']]; o=v.get('byteOffset',0)+a.get('byteOffset',0); st=v.get('byteStride',0); w=np.dtype(t).itemsize*c
        if st and st!=w: r=np.lib.stride_tricks.as_strided(np.frombuffer(B,np.uint8,offset=o,count=st*(a['count']-1)+w),(a['count'],w),(st,1)).copy().view(t).reshape(-1,c)
        else: r=np.frombuffer(B,t,offset=o,count=a['count']*c).reshape(-1,c)
        r=r.astype(np.float64 if t==np.float32 else r.dtype); return r/np.iinfo(t).max if a.get('normalized') else r
    out=[]
    def quat(q): x,y,z,w=q; return np.array([[1-2*(y*y+z*z),2*(x*y-z*w),2*(x*z+y*w)],[2*(x*y+z*w),1-2*(x*x+z*z),2*(y*z-x*w)],[2*(x*z-y*w),2*(y*z+x*w),1-2*(x*x+y*y)]])
    def walk(k,M):
        d=j['nodes'][k]; L=np.eye(4)
        if 'matrix' in d: L=np.array(d['matrix']).reshape(4,4).T
        else:
            L[:3,:3]=quat(d.get('rotation',[0,0,0,1]))*np.array(d.get('scale',[1,1,1])); L[:3,3]=d.get('translation',[0,0,0])
        W=M@L
        if 'mesh' in d:
            for p in j['meshes'][d['mesh']]['primitives']:
                A=p['attributes']; P=acc(A['POSITION']); N=acc(A['NORMAL']) if 'NORMAL' in A else None; m=j['materials'][p['material']] if 'material' in p else {}
                P=(W[:3,:3]@P.T).T+W[:3,3]; Q=np.linalg.inv(W[:3,:3]).T
                if N is not None: N=(Q@N.T).T; N/=np.maximum(1e-12,np.linalg.norm(N,axis=1))[:,None]
                I=acc(p['indices']).reshape(-1,3).astype(np.int64) if 'indices' in p else np.arange(len(P)).reshape(-1,3)
                if np.linalg.det(W[:3,:3])<0: I=I[:,::-1]
                out.append(dict(name=d.get('name','')+'/'+j['meshes'][d['mesh']].get('name',''),mat=m.get('name',''),pbr=m.get('pbrMetallicRoughness',{}),pos=P,nrm=N,uv=acc(A['TEXCOORD_0']) if 'TEXCOORD_0' in A else None,idx=I,col=acc(A['COLOR_0'])[:,:3] if 'COLOR_0' in A else None))
        for c in d.get('children',[]): walk(c,W)
    for r in j['scenes'][j.get('scene',0)]['nodes']: walk(r,np.eye(4))
    return out,j
def weld(P,I,tol=1e-5):
    k=np.round(P/tol).astype(np.int64); u,f,inv=np.unique(k,axis=0,return_index=True,return_inverse=True); inv=inv.reshape(-1); return P[f],inv[I],inv,f
def comps(n,I):
    p=np.arange(n)
    e=np.concatenate([I[:,[0,1]],I[:,[1,2]]])
    while True:
        a=p[e[:,0]]; b=p[e[:,1]]; m=np.minimum(a,b); q=p.copy(); np.minimum.at(q,a,m); np.minimum.at(q,b,m); q=q[q]
        while True:
            r=q[q]
            if (r==q).all(): break
            q=r
        if (q==p).all(): return p
        p=q
def image(path,i):      # GLB 속의 i 번째 그림
    import io; b=open(path,'rb').read(); n=struct.unpack('<I',b[12:16])[0]; j=json.loads(b[20:20+n]); v=j['bufferViews'][j['images'][i]['bufferView']]; o=20+n+8+v.get('byteOffset',0); return io.BytesIO(b[o:o+v['byteLength']])
