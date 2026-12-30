# 부위의 경계를 다듬는다 → lab2.npz
import sys,numpy as np
R=sys.argv[1]; import os; sys.path.insert(0,os.path.dirname(os.path.abspath(__file__))); import glb
z=np.load(R+'/rd/w.npz'); P,I,comp=z['P'],z['I'],z['comp']; L=np.load(R+'/rd/lab.npz')['L']; n=len(P); f=-P[:,2]; Y=P[:,1]; X=P[:,0]; body=comp==0
E=np.concatenate([I[:,[0,1]],I[:,[1,2]],I[:,[2,0]]]); E=np.concatenate([E,E[:,::-1]]); E=np.unique(E,axis=0); deg=np.bincount(E[:,0],minlength=n).astype(float)
def nb(V): r=np.zeros_like(V); np.add.at(r,E[:,0],V[E[:,1]]); return r/deg[:,None]
# 살: 큰 덩어리 다섯(머리·두 팔·두 다리)만 남기고 띠는 둘레의 옷으로
s=(L==2)&body; e=E[s[E[:,0]]&s[E[:,1]]]; q=glb.comps(n,np.concatenate([e,e[:,:1]],1)); u,c=np.unique(q[s],return_counts=True); o=np.argsort(-c); print([(int(c[k]),P[(q==u[k])&s].mean(0).round(2).tolist()) for k in o[:9]])
keep=np.isin(q,u[o[:5]])&s; bad=s&~keep; print('bad',int(bad.sum()))
for _ in range(60):
    if not bad.any(): break
    V=np.zeros((n,9)); m=~bad[E[:,1]]&(L[E[:,1]]!=2); np.add.at(V,(E[m,0],L[E[m,1]]),1.0); ok=bad&(V.sum(1)>0)
    if not ok.any(): break
    L[ok]=V[ok].argmax(1); bad&=~ok
L[bad]=2
# 머리카락과 끈
hs=np.isin(L,[4,5]); L[hs]=4
# 경계를 매끄럽게: 표시를 퍼뜨린 뒤 가장 큰 것
V=np.eye(9)[L]
for _ in range(14): V=0.35*V+0.65*nb(V)
Q=V.argmax(1); Q[~body]=L[~body]; L=Q; print({int(k):int((L==k).sum()) for k in np.unique(L)})
np.savez(R+'/rd/lab2.npz',L=L)
def cut(p,d,mask,rad):      # 평면 단면의 무게중심(가장 가까운 고리)
    p=np.array(p,float); d=np.array(d,float); d/=np.linalg.norm(d); T=I[mask[I].all(1)]; h=(P-p)@d; H=h[T]; a=[]
    for i,j in((0,1),(1,2),(2,0)):
        m=(H[:,i]<0)!=(H[:,j]<0); t=H[:,i]/(H[:,i]-H[:,j]+1e-15); a.append((m,P[T[:,i]]+(P[T[:,j]]-P[T[:,i]])*t[:,None]))
    m3=np.stack([a[0][0],a[1][0],a[2][0]],1); ok=m3.sum(1)==2; q=np.stack([a[0][1],a[1][1],a[2][1]],1)[ok]; w=m3[ok]; A=np.array([r[k][0] for r,k in zip(q,w)]); B=np.array([r[k][1] for r,k in zip(q,w)])
    c=(A+B)/2; l=np.linalg.norm(A-B,axis=1); g=np.linalg.norm(c-p,axis=1)<rad; c=c[g]; l=l[g]; 
    return (c*l[:,None]).sum(0)/l.sum(), l.sum(), c.min(0), c.max(0)
G=lambda x,y,ff:np.array([x,y,-ff])
def line(name,a,b,mask,rad,k=9,it=2):
    a=G(*a);b=G(*b); print(name)
    for t in np.linspace(0,1,k):
        p=a+(b-a)*t
        c,l,lo,hi=cut(p,b-a,mask,rad); print('  t%.2f'%t,'c X%.3f Y%.3f f%.3f'%(c[0],c[1],-c[2]),'둘레 %.3f'%l)
skin=body&np.isin(L,[2]); sh=body&np.isin(L,[1,2])
line('L shin',(-.155,.66,-.17),(-.155,.34,-.215),skin&(X<0),.12)
line('L thigh',(-.13,.98,-.27),(-.15,.70,-.17),sh&(X<-.0),.17)
line('R shin',(.17,.94,.07),(.165,.72,-.07),skin&(X>0),.13)
line('R thigh',(.12,1.02,-.17),(.17,.99,.03),sh&(X>.02),.16)
arm=body&(np.abs(X)>.13)&(f>.1)
line('R fore',(.30,1.10,.27),(.25,.98,.42),skin&(X>0)&arm,.10)
line('L fore',(-.30,1.10,.27),(-.25,.98,.42),skin&(X<0)&arm,.10)
up=body&(np.abs(X)>.14)&(f>-.05)&(L==0)
line('R upper',(.21,1.33,.09),(.29,1.17,.21),up&(X>0),.11)
line('L upper',(-.21,1.33,.09),(-.29,1.17,.21),up&(X<0),.11)
nk=body&(Y>1.28)&(np.abs(X)<.12)
line('neck',(0,1.37,.16),(0,1.42,.25),skin&nk,.12,5)
tor=body&np.isin(L,[0,1])&(np.abs(X)<.19)
line('torso',(0,1.05,-.25),(0,1.36,.12),tor,.3,9)
for s in (1,-1):
    m=body&(X*s>.12)&(f>.38)&(Y<1.05); q=P[m]; print('hand',s,q.min(0).round(3),q.max(0).round(3))
