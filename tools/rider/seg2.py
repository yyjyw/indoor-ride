# 색과 자리를 보고 꼭짓점마다 부위(저지·반바지·살·헬멧·양말·신발 …)를 정한다 → lab.npz
import sys,numpy as np
R=sys.argv[1]; import os; sys.path.insert(0,os.path.dirname(os.path.abspath(__file__))); import glb
z=np.load(R+'/rd/w.npz'); P,I,C,comp=z['P'],z['I'],z['C'],z['comp']; n=len(P); f=-P[:,2]; Y=P[:,1]; X=P[:,0]
# 부위: 0 저지 1 반바지 2 살 3 헬멧 4 머리카락 5 끈 6 양말 7 신발 8 밑창·신발 끈
ref=np.array([[252,252,252],[156,84,60],[204,156,132],[108,180,204],[88,64,40],[150,84,60]],float)
def cls(c,ks): d=((c[:,None]-ref[ks][None])**2).sum(2); return np.array(ks)[d.argmin(1)]
L=np.full(n,2); body=comp==0; head=body&(Y>1.29)&(f>0.13)&(np.abs(X-0.005)<0.125)
b=body&~head; L[b]=cls(C[b],[0,1,2]); L[head]=cls(C[head],[0,2,3,4,5]); hi=head&(Y>1.44)
cc={71252:7,8277:7,10770:6,76726:6}
for k in np.unique(comp):
    if k: L[comp==k]=cc.get(int(k),8)
E=np.concatenate([I[:,[0,1]],I[:,[1,2]],I[:,[2,0]]]); E=np.concatenate([E,E[:,::-1]]); E=np.unique(E,axis=0)
def major(L,it,mask=None,K=9):
    for _ in range(it):
        V=np.zeros((n,K)); np.add.at(V,(E[:,0],L[E[:,1]]),1.0); V[np.arange(n),L]+=1.6; q=V.argmax(1); L=np.where(mask,q,L) if mask is not None else q
    return L
L=major(L,6)
# 작은 섬 지우기: 같은 부위로 이어진 덩어리가 작으면 둘레의 부위로
for _ in range(6):
    e=E[L[E[:,0]]==L[E[:,1]]]; q=glb.comps(n,np.concatenate([e,e[:,:1]],1)); u,inv,c=np.unique(q,return_inverse=True,return_counts=True); small=(c[inv.reshape(-1)]<260)&body
    if not small.any(): break
    V=np.zeros((n,9)); m=~small[E[:,1]]; np.add.at(V,(E[m,0],L[E[m,1]]),1.0); ok=small&(V.sum(1)>0); L[ok]=V[ok].argmax(1)
print('small left',int(small.sum())); print({int(k):int((L==k).sum()) for k in np.unique(L)})
np.savez(R+'/rd/lab.npz',L=L)
