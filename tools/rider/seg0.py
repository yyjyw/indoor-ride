# 자전거 타는 사람(cyc1)의 도형과 색을 읽는다 → raw.npz
import sys,numpy as np
import os; sys.path.insert(0,os.path.dirname(os.path.abspath(__file__))); import glb
from PIL import Image
R=sys.argv[1]; L,j=glb.load(R+'/ob/cyc1/cyc1.glb'); im=np.asarray(Image.open(glb.image(R+'/ob/cyc1/cyc1.glb',0)).convert('RGB')).astype(np.float32)
P=[];I=[];U=[];N=[];o=0
for m in L:
    print(m['name'],m['mat'],len(m['idx'])//3,m['pos'].min(0).round(2),m['pos'].max(0).round(2),m['uv'] is not None)
    if 'UMesh_Figure_1' in str(m['mat']): P.append(m['pos']);I.append(m['idx'].reshape(-1,3)+o);U.append(m['uv']);N.append(m['nrm']);o+=len(m['pos'])
P=np.concatenate(P);I=np.concatenate(I);U=np.concatenate(U);N=np.concatenate(N); print(P.shape,I.shape)
h,w=im.shape[:2]; x=np.clip((U[:,0]%1)*w-.5,0,w-1); y=np.clip((U[:,1]%1)*h-.5,0,h-1); x0=x.astype(int);y0=y.astype(int);x1=np.minimum(x0+1,w-1);y1=np.minimum(y0+1,h-1);fx=(x-x0)[:,None];fy=(y-y0)[:,None]
C=(im[y0,x0]*(1-fx)+im[y0,x1]*fx)*(1-fy)+(im[y1,x0]*(1-fx)+im[y1,x1]*fx)*fy
G=np.stack([0.34*P[:,2],0.34*(P[:,1]+1.486),-0.34*P[:,0]],1)       # 게임 좌표 X 오른쪽 · Y 위 · Z 뒤
GN=np.stack([N[:,2],N[:,1],-N[:,0]],1)
np.savez(R+'/rd/raw.npz',P=G,N=GN,I=I,C=C,U=U)
# 색 묶음
k=(C//24).astype(int); u,c=np.unique(k,axis=0,return_counts=True); s=np.argsort(-c)[:26]
for q in s: print((u[q]*24+12),c[q],'Y',np.percentile(G[(k==u[q]).all(1)][:,1],[1,50,99]).round(2))
