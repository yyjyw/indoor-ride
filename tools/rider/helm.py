# 헬멧(helmM) → 머리에 맞춘 조각
import sys,numpy as np
R=sys.argv[1]; import os; sys.path.insert(0,os.path.dirname(os.path.abspath(__file__))); import glb
SC,AN,CF,CY=[float(x) for x in sys.argv[3].split(',')]
L,j=glb.load(R+'/ob/helmM/helmM.glb'); O={k:[[],[],0] for k in ('shell','foam','lens','frame')}
def g(p): x,y,z=p[:,0]/1000,(p[:,1]-1545)/1000,p[:,2]/1000; a=np.radians(AN); f=(z*np.cos(a)+y*np.sin(a))*SC+CF; h=(-z*np.sin(a)+y*np.cos(a))*SC+CY; return np.stack([-x*SC,h,-f],1)
for m in L:
    nm,mt=m['name'],m['mat']; k=None
    if mt.startswith('Hard_Shiny'): k='shell'
    elif mt.startswith('Mold-Tech') and not nm.startswith('mmGroup') and len(m['idx'])<60000: k='foam'
    if 'Body385' in nm: k='lens'
    if 'Body377' in nm: k='frame'
    if any(q in nm for q in ('Body393','Body441','Body437','Body438','Body404','Body399','Body400','Body405')): k=None
    if k is None: continue
    p=m['pos'].astype(float); i=np.asarray(m['idx']).reshape(-1,3) if np.asarray(m['idx']).ndim==1 else np.asarray(m['idx']); q=g(p); q[:,2]-=.0085 if k in('lens','frame') else 0; q[:,1]-=.003 if k in('lens','frame') else 0; O[k][0].append(q); O[k][1].append(i+O[k][2]); O[k][2]+=len(p)
out={}
for k,(p,i,_) in O.items():
    if not p: print('없음',k); continue
    p=np.concatenate(p);i=np.concatenate(i); q=glb.weld(p,i) if False else None; key=np.round(p*2e4).astype(np.int64); u,ix,inv=np.unique(key,axis=0,return_index=True,return_inverse=True); p=p[ix]; i=inv.reshape(-1)[i]; i=i[(i[:,0]!=i[:,1])&(i[:,1]!=i[:,2])&(i[:,2]!=i[:,0])]; out[k+'P']=p; out[k+'I']=i; print(k,len(p),len(i),p.min(0).round(3),p.max(0).round(3))
np.savez(R+'/rd/helm.npz',**out)
