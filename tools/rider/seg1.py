# 겹친 꼭짓점을 잇고 이어진 덩어리마다 번호를 매긴다 → w.npz
import sys,numpy as np
R=sys.argv[1]; import os; sys.path.insert(0,os.path.dirname(os.path.abspath(__file__))); import glb
z=np.load(R+'/rd/raw.npz'); P0,I0,C0,N0=z['P'],z['I'],z['C'],z['N']; P,I,inv,first=glb.weld(P0,I0,2e-6); n=len(P); I=I[(I[:,0]!=I[:,1])&(I[:,1]!=I[:,2])&(I[:,2]!=I[:,0])]
C=np.zeros((n,3)); np.add.at(C,inv,C0); C/=np.bincount(inv,minlength=n)[:,None]
comp=glb.comps(n,I); u,cn=np.unique(comp,return_counts=True); o=np.argsort(-cn); print('comps',len(u))
for k in o: q=P[comp==u[k]]; print(u[k],cn[k],'min',q.min(0).round(3),'max',q.max(0).round(3),'col',C[comp==u[k]].mean(0).round())
np.savez(R+'/rd/w.npz',P=P,I=I,C=C,comp=comp)
