# 조각들을 node 스크립트(m1·m2·m3)가 읽는 꼴로 적는다
import sys,numpy as np
R=sys.argv[1]; z=np.load(R+'/rd/pieces.npz'); import os; os.makedirs(R+'/rd/m',exist_ok=True)
for k in 'UL': z[k+'P'].astype(np.float32).tofile(R+f'/rd/m/{k}_p.f32'); z[k+'I'].astype(np.uint32).tofile(R+f'/rd/m/{k}_i.u32'); z[k+'p'].astype(np.uint8).tofile(R+f'/rd/m/{k}_t.u8')

import json
h=np.load(R+'/rd/helm.npz'); P=[];I=[];n=0      # 머리에 그늘을 드리우는 것
for k in ('shell','foam','lens','frame'): P.append(h[k+'P']);I.append(h[k+'I']+n);n+=len(h[k+'P'])
np.concatenate(P).astype(np.float32).tofile(R+'/rd/m/occ_p.f32');np.concatenate(I).astype(np.uint32).tofile(R+'/rd/m/occ_i.u32')
b=np.load(R+'/rd/bike.npz'); J=[]
def wr(nm,p,i,**k): j=len(J); p.astype(np.float32).tofile(R+f'/rd/m/g{j}_p.f32'); i.astype(np.uint32).tofile(R+f'/rd/m/g{j}_i.u32'); J.append(dict(nm=nm,**k))
for k in range(int(b['n'])): m=b['meta'][k]; wr(str(b['names'][k]),b[f'P{k}'],b[f'I{k}'],part=int(m[0]),bone=int(m[1]),tri=int(m[2]),g='bike')
HB=7      # 7 = 머리(나중에 뼈 번호로 바꾼다)
# 헬멧 옆의 잔무늬 띠(좌우 한 조각씩): 매끈하게 골라 검은 카본 띠로
_P=h['shellP'];_I=h['shellI'].astype(int); _,ix,inv=np.unique(np.round(_P*1e5).astype(np.int64),axis=0,return_index=True,return_inverse=True); _F=inv.reshape(-1)[_I]; _P=_P[ix].astype(float); _E=np.concatenate([_F[:,[0,1]],_F[:,[1,2]],_F[:,[2,0]]]); lab=np.arange(len(_P))
while 1:
    m_=np.minimum(lab[_E[:,0]],lab[_E[:,1]]); nw=lab.copy(); np.minimum.at(nw,_E[:,0],m_); np.minimum.at(nw,_E[:,1],m_); nw=nw[nw]
    if (nw==lab).all(): break
    lab=nw
fl=lab[_F[:,0]]; bands=[v for v,c in zip(*np.unique(fl,return_counts=True)) if 19000<c<21900]; assert len(bands)==2,bands
E2=np.concatenate([_E,_E[:,::-1]]); dg=np.maximum(1,np.bincount(E2[:,0],minlength=len(_P)))[:,None]; Q=_P.copy()
for _ in range(60): A=np.zeros_like(Q); np.add.at(A,E2[:,0],Q[E2[:,1]]); Q=Q*.4+A/dg*.6
def sub(f,p): u,i=np.unique(f,return_inverse=True); return p[u],i.reshape(-1,3)
for v in bands: a,b_=sub(_F[fl==v],Q); wr('band',a,b_,part=20,bone=HB,tri=170,g='helm')
h=dict(h); h['shellP'],h['shellI']=sub(_F[~np.isin(fl,bands)],_P)
for k,part,t in (('shell',14,2900),('foam',15,620),('lens',16,90),('frame',17,420)): wr(k,h[k+'P'],h[k+'I'],part=part,bone=HB,tri=t,g='helm')
# 묶은 머리: 헬멧 뒤에서 나와 등을 따라 늘어진다
d=np.load(R+'/rd/pieces.npz'); up=d['UP']; ut=d['Up'] if 'Up' in d else d['Ut']
F=np.array([.135,.112,.085,.055,.025,-.005,-.035,-.062]); fz=-up[:,2]; pt=np.unique(d['UI'][ut==0]) if len(ut)==len(d['UI']) else np.where(ut==0)[0]
top=[up[pt][(np.abs(up[pt][:,0])<.03)&(np.abs(fz[pt]-f)<.02)][:,1].max() for f in F]; Y=np.array([1.452,1.468,max(1.455,top[2]+.024)]+[t+.017 for t in top[3:]]); rr=np.array([.010,.019,.024,.026,.024,.019,.012,.003]); print('묶은 머리',Y.round(3))
t=np.linspace(0,1,8); tt=np.linspace(0,1,22); C=np.stack([np.sin(tt*5)*.004,np.interp(tt,t,Y),np.interp(tt,t,F)],1); r=np.interp(tt,t,rr); T=np.gradient(C,axis=0); T/=np.linalg.norm(T,axis=1)[:,None]; na=14; PP=[]; rng=np.random.default_rng(3); st=rng.uniform(.82,1.12,na)
for i in range(22):
    s=np.array([1,0,0.]); n=np.cross(T[i],s); n/=np.linalg.norm(n)
    for k in range(na): a=k/na*2*np.pi+tt[i]*1.2; q=r[i]*(st[k] if .05<tt[i]<.98 else 1); c=C[i]+s*np.cos(a)*q*1.15+n*np.sin(a)*q*.72; PP.append([c[0],c[1],-c[2]])
II=[]
for i in range(21):
    for k in range(na): a,b_,c,e=i*na+k,i*na+(k+1)%na,(i+1)*na+k,(i+1)*na+(k+1)%na; II+=[[a,c,b_],[b_,c,e]]
PP=np.array(PP); II=np.array(II); nn=np.cross(PP[II[:,1]]-PP[II[:,0]],PP[II[:,2]]-PP[II[:,0]]); cc=PP[II].mean(1)-np.stack([C[:,0],C[:,1],-C[:,2]],1)[np.minimum(21,II[:,0]//na)]; II=II[:,::-1] if (nn*cc).sum()<0 else II
wr('pony',PP,II,part=34,bone=HB,tri=460,g='helm')
json.dump(J,open(R+'/rd/m/g.json','w'))
