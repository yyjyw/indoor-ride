# 조각(cyc1) → 게임용 고해상도 조각: 위(U: 몸통·머리·팔)와 왼다리(L). 부위 경계를 매끄러운 선으로 자른다
import sys,numpy as np
R=sys.argv[1]; import os; sys.path.insert(0,os.path.dirname(os.path.abspath(__file__))); import glb
z=np.load(R+'/rd/w.npz'); P,I,comp=z['P'],z['I'],z['comp']; L0=np.load(R+'/rd/lab2.npz')['L']; n=len(P); X0=0.012
E=np.concatenate([I[:,[0,1]],I[:,[1,2]],I[:,[2,0]]]); E=np.unique(np.concatenate([E,E[:,::-1]]),axis=0); deg=np.bincount(E[:,0],minlength=n).astype(float)
def nb(V): r=np.zeros_like(V); np.add.at(r,E[:,0],V[E[:,1]]); return r/deg.reshape(-1,*([1]*(V.ndim-1)))
# 살 덩어리: 머리·두 팔·두 다리
s=L0==2; e=E[s[E[:,0]]&s[E[:,1]]]; q=glb.comps(n,np.concatenate([e,e[:,:1]],1)); lab=L0.copy(); lab[s]=0
for k,c in zip(*np.unique(q[s],return_counts=True)):
    m=(q==k)&s; g=P[m].mean(0)
    if c>4000: lab[m]=20 if g[1]>1.3 else (21 if g[1]>.93 and -g[2]>.3 else 22)
code=[0,1,20,21,22,3,4,6,7,8]; K=len(code); V=np.zeros((n,K)); V[np.arange(n),[code.index(k) for k in lab]]=1
for _ in range(12): V=.4*V+.6*nb(V)
P=[p for p in P]; V=[v for v in V]; F=[tuple(t) for t in I]; tag=[-1]*len(F)
def split(h,sel):       # h: 꼭짓점 값, sel: 면 고르기 → 0 인 선에서 면을 자른다. 돌려줌: 고른 면의 부호
    global F,tag
    cut={}; S=[None]*len(F)
    for i,t in enumerate(F):
        if not sel[i]: continue
        a=[h[k]>=0 for k in t]
        if all(a): S[i]=1
        elif not any(a): S[i]=0
        else:
            for x,y in ((t[0],t[1]),(t[1],t[2]),(t[2],t[0])):
                if (h[x]>=0)!=(h[y]>=0):
                    k=(x,y) if x<y else (y,x)
                    if k not in cut:
                        u=h[k[0]]/(h[k[0]]-h[k[1]]); u=min(.98,max(.02,u)); cut[k]=len(P); P.append(P[k[0]]*(1-u)+P[k[1]]*u); V.append(V[k[0]]*(1-u)+V[k[1]]*u)
    G=[];T=[];O=[]
    for i,t in enumerate(F):
        r=[];mid=[]
        for x,y in ((t[0],t[1]),(t[1],t[2]),(t[2],t[0])):
            r.append((x,(h[x]>=0) if x<len(h) else None)); k=(x,y) if x<y else (y,x); c=cut.get(k)
            if c is not None: r.append((c,'c')); mid.append(len(r)-1)
        if not mid: G.append(t);T.append(tag[i]);O.append(S[i]); continue
        m=len(r)
        if len(mid)==2:
            a,b=mid; A=[r[(a+k)%m] for k in range((b-a)%m+1)]; B=[r[(b+k)%m] for k in range((a-b)%m+1)]
            for Q in (A,B):
                sg=None if not sel[i] else int([x for x in Q if x[1]!='c'][0][1])
                for k in range(1,len(Q)-1): G.append((Q[0][0],Q[k][0],Q[k+1][0]));T.append(tag[i]);O.append(sg)
        else:
            a=mid[0]; Q=[r[(a+k)%m] for k in range(m)]
            for k in range(1,len(Q)-1): G.append((Q[0][0],Q[k][0],Q[k+1][0]));T.append(tag[i]);O.append(S[i])
    F,tag=G,T; return O
def lbl(): W=np.array(V); return W,W.argmax(1)
for a,b in ((0,1),(0,2),(0,3),(1,4),(2,6),(2,5),(5,6),(0,6)):
    W,A=lbl(); f=np.array(F); q=A[f]; sel=((q==a)|(q==b)).all(1)&(q==a).any(1)&(q==b).any(1); split((W[:,a]-W[:,b]).tolist(),sel)
W,A=lbl(); f=np.array(F); fl=(W[f].sum(1)).argmax(1)
PT={0:0,1:2,2:3,3:4,4:7,5:-1,6:12,7:8,8:9,9:10}; tag=[PT[k] for k in fl]
# 신발 끈 조각
cid=glb.comps(len(P),f); PA=np.array(P); u,inv,cn=np.unique(cid[f[:,0]],return_inverse=True,return_counts=True); inv=inv.reshape(-1)
for i in range(len(tag)):
    if tag[i]==10 and cn[inv[i]]<1200: tag[i]=11
WR={1:np.array([.263,.975,-.425]),-1:np.array([-.260,.992,-.425])}; EL={1:np.array([.275,1.125,-.245]),-1:np.array([-.276,1.122,-.236])}
def cut(fn,parts,to,extra=None):
    PA=np.array(P); f=np.array(F); c=PA[f].mean(1); t=np.array(tag); sel=np.isin(t,parts)
    if extra is not None: sel&=extra(c)
    O=split(fn(PA).tolist(),sel)
    for i,o in enumerate(O):
        if o==1: tag[i]=to
for sg in (1,-1):
    d=WR[sg]-EL[sg]; d/=np.linalg.norm(d); cut(lambda p:(p-WR[sg])@d-.010,[4],5,lambda c:c[:,0]*sg>0); cut(lambda p:np.linalg.norm(p-WR[sg],axis=1)-.120,[5],6,lambda c:c[:,0]*sg>0)
    sh=np.array([sg*.176,1.345,-.075]); nn=np.array([sg*.80,-.34,-.42]); nn/=np.linalg.norm(nn); cut(lambda p:(p-sh)@nn-.012,[0],1,lambda c:c[:,0]*sg>.10)
def dl(p,A,w):
    f,y=-p[:,2],p[:,1]; d=np.full(len(f),9.)
    for a,b in zip(A[:-1],A[1:]): a=np.array(a);b=np.array(b);t=np.clip(((f-a[0])*(b-a)[0]+(y-a[1])*(b-a)[1])/((b-a)@(b-a)),0,1); d=np.minimum(d,np.hypot(f-a[0]-t*(b-a)[0],y-a[1]-t*(b-a)[1]))
    return w-d
side=lambda c:(np.abs(c[:,0])>.056)&(-c[:,2]>.19)&(c[:,1]>1.36)
def strap(p):
    f,y=-p[:,2],p[:,1]; a=dl(p,[(.2285,1.50),(.230,1.443),(.2455,1.398),(.262,1.384)],.0085); a=np.maximum(a,dl(p,[(.330,1.459),(.294,1.4165),(.273,1.393),(.264,1.384)],.0085)); return np.maximum(a,np.minimum(.0158-np.abs(f-.2655),.0152-np.abs(y-1.3785)))
cut(strap,[3,12,0],13,side)
cut(lambda p:.0100-np.abs(-p[:,2]-.2697-(1.34-p[:,1])*.03),[3,0],13,lambda c:(c[:,1]<1.372)&(c[:,1]>1.300)&(-c[:,2]>.25)&(-c[:,2]<.29))
PA=np.array(P); c=PA[np.array(F)].mean(1); t=np.array(tag); tag=np.where((t==0)&(-c[:,2]>.2)&(np.abs(c[:,0])<.11)&(c[:,1]>1.36),3,t).tolist()
# 옷깃: 목 둘레의 매끈한 선으로 다시 자른다
PA=np.array(P); f=np.array(F); t=np.array(tag); nk=np.array([0,1.375,-.185]); na=np.array([0,.60,-.80]); na/=np.linalg.norm(na); nu=np.array([1.,0,0]); nw=np.cross(na,nu)
e0=set(map(tuple,np.sort(np.concatenate([f[t==0][:,[0,1]],f[t==0][:,[1,2]],f[t==0][:,[2,0]]]),1).tolist())); e3=set(map(tuple,np.sort(np.concatenate([f[t==3][:,[0,1]],f[t==3][:,[1,2]],f[t==3][:,[2,0]]]),1).tolist())); bl=np.array(sorted({k for e in e0&e3 for k in e})); q=PA[bl]-nk; m=(np.linalg.norm(q,axis=1)<.14); bl=bl[m]; q=q[m]; th=np.arctan2(q@nw,q@nu); hh=q@na; A=lambda a:np.stack([np.ones_like(a)]+[g(k*a) for k in (1,2,3) for g in (np.cos,np.sin)],1); co=np.linalg.lstsq(A(th),hh,rcond=None)[0]; print('collar',len(bl),'잔차 mm',np.abs(A(th)@co-hh).mean()*1000,'높이',hh.min(),hh.max())
def neck(p): q=p-nk; return q@na-A(np.arctan2(q@nw,q@nu))@co-.0035
near=lambda c:(np.linalg.norm(c-nk,axis=1)<.15)&(np.abs(c[:,0])<.10)&(c[:,1]<1.47)
cut(neck,[0,3],3,near)
c=np.array(P)[np.array(F)].mean(1); t=np.array(tag); w=neck(c)<0; tag=np.where((t==3)&near(c)&w&(-c[:,2]<.30),0,t).tolist()
P=np.array(P); F=np.array(F); tag=np.array(tag); c=P[F].mean(1); print('faces',len(F),{int(k):int((tag==k).sum()) for k in np.unique(tag)})
def compact(P,I,t): u,inv=np.unique(I,return_inverse=True); return P[u],inv.reshape(-1,3),t
def keep(P,I,t,mn):
    k=glb.comps(len(P),I); u,cn=np.unique(k,return_counts=True); m=np.isin(k[I[:,0]],u[cn>=mn]); return compact(P,I[m],t[m])
# 오른쪽 허리: 끝단이 말려 있다 → 아래 10 cm 를 왼쪽의 거울 모양으로 갈아 끼운다
AX=np.array([0,1.115,.175]); UPv=np.array([0,.66,-.75]); UPv/=np.linalg.norm(UPv); BK=np.array([0,UPv[2]*-1,UPv[1]])
def cyl(p): q=p-AX-np.array([X0*.4,0,0]); h=q@UPv; x=q[:,0]; b=q@BK; return np.arctan2(x,b),h,np.hypot(x,b)
f0=F[tag==0]; f2=F[tag==2]; v0=np.unique(f0); v2=np.unique(f2); hv=np.intersect1d(v0,v2); th,h,r=cyl(P[hv]); mL=th<0; a=np.abs(th[mL]); Cn=lambda a:np.stack([np.cos(k*a) for k in range(5)],1); hc=np.linalg.lstsq(Cn(a),h[mL],rcond=None)[0]; print('hem L 잔차 mm',np.abs(Cn(a)@hc-h[mL]).mean()*1000,'높이',h[mL].min().round(3),h[mL].max().round(3),'R',h[~mL].min().round(3),h[~mL].max().round(3))
H1=lambda t:Cn(np.abs(t))@hc+.155
NB=(90,60); vt=np.unique(F[np.isin(tag,[0])]); th,h,r=cyl(P[vt]); ok=(h<.40); 
def grid(m):
    G=np.zeros(NB);W=np.zeros(NB); i=np.clip((np.abs(th[m])/np.pi*NB[0]).astype(int),0,NB[0]-1); j=np.clip(((h[m]+.12)/.42*NB[1]).astype(int),0,NB[1]-1); np.add.at(G,(i,j),r[m]);np.add.at(W,(i,j),1); return G,W
import cv2
GL,WL=grid(ok&(th<0)); GR,WR_=grid(ok&(th>0)); b=(WL>0)&(WR_>0); D=np.where(b,GR/np.maximum(WR_,1)-GL/np.maximum(WL,1),0).astype(np.float32); W=b.astype(np.float32)
for sg_ in (3,6,14): D2=cv2.GaussianBlur(D*W,(0,0),sg_);W2=cv2.GaussianBlur(W,(0,0),sg_); D=np.where(W>.25,cv2.GaussianBlur(D*W,(0,0),2)/np.maximum(cv2.GaussianBlur(W,(0,0),2),1e-6),D2/np.maximum(W2,1e-6)).astype(np.float32); W=np.maximum(W,np.clip(W2*3,0,1)).astype(np.float32)
Rm=np.full(NB,9.); m_=ok&(th<0); np.minimum.at(Rm,(np.clip((np.abs(th[m_])/np.pi*NB[0]).astype(int),0,NB[0]-1),np.clip(((h[m_]+.12)/.42*NB[1]).astype(int),0,NB[1]-1)),r[m_]); Rm=cv2.erode(Rm.astype(np.float32),np.ones((7,5),np.uint8)); Rm=cv2.GaussianBlur(np.minimum(Rm,.4),(0,0),1.5)
D=D.clip(-.05,.05); print('좌우 반지름 차 mm',(np.abs(D).mean()*1000).round(1),(np.abs(D).max()*1000).round(1))
def delta(t,h): x=(np.abs(t)/np.pi*NB[0]-.5).astype(np.float32);y=((h+.12)/.42*NB[1]-.5).astype(np.float32); return cv2.remap(D,y.reshape(-1,1),x.reshape(-1,1),cv2.INTER_LINEAR,borderMode=cv2.BORDER_REPLICATE).ravel()
sm=lambda x:x*x*(3-2*x)
def sR(t,h): return sm(np.clip((h-(Cn(np.abs(t))@hc)-.07)/.17,0,1))
P=[p for p in P]; F=[tuple(t) for t in F]; tag=tag.tolist(); X1=X0*.4
def cutK(fn,parts,to): cut(fn,parts,to,None)
n0=len(P); cutK(lambda p:np.where(1,X1-p[:,0],0),[0],30)            # 30 = 왼쪽
PA=np.array(P); PA[n0:,0]=X1; P=[p for p in PA]
n1=len(P); cutK(lambda p:(lambda t,h,r:H1(t)+.006-h)(*cyl(p)),[30],31)   # 31 = 왼쪽 아래(거울로 쓸 것)
cutK(lambda p:(lambda t,h,r:h-H1(t))(*cyl(p)),[0],32)                 # 32 = 오른쪽 위(남길 것)
P=np.array(P);F=np.array(F);tag=np.array(tag)
def radial(p,d): q=p-AX-np.array([X1,0,0]); rr=q-(q@UPv)[:,None]*UPv; return p+rr/np.maximum(1e-9,np.linalg.norm(rr,axis=1))[:,None]*d[:,None]
v=np.unique(F[tag==32]); th,h,r=cyl(P[v]); side_=np.linalg.norm(P[v]-AX,axis=1)<.6; P[v]=radial(P[v],np.where(h<.45,-(1-sR(th,h))*delta(th,h),0)*(th>0))
mB=tag==31; u,inv=np.unique(F[mB],return_inverse=True); Q=P[u].copy(); ed=np.abs(Q[:,0]-X1)<1e-9; Q[:,0]=2*X1-Q[:,0]; th,h,r=cyl(Q); Q=radial(Q,sR(th,h)*delta(th,h)-.0004*(~ed)); Q[ed,0]=X1; nb_=inv.reshape(-1,3); base_=len(P); idm=np.where(ed,u,base_+np.arange(len(u))); P=np.concatenate([P,Q]); Fb=idm[nb_][:,::-1]
kp=tag!=0; F=np.concatenate([F[kp],Fb]); tag=np.concatenate([np.where(np.isin(tag[kp],[30,31,32]),0,tag[kp]),np.zeros(len(Fb),int)]); c=P[F].mean(1)
# 머리 뚜껑(통풍구로 보이는 속머리)과 옆머리 누르기
v=np.unique(F[tag==12]); q=P[v]; lim=.0815-np.clip(q[:,1]-1.43,0,1)*.12; q[:,0]=np.sign(q[:,0])*np.minimum(np.abs(q[:,0]),lim); P[v]=q
na_,nb2=24,7; cv=[];ci=[]
for j_ in range(nb2):
    e_=j_/(nb2-1)*np.pi/2
    for i_ in range(na_): a_=i_/na_*2*np.pi; cv.append([.0775*np.cos(e_)*np.cos(a_),1.452+.082*np.sin(e_)-.10*np.cos(e_)*np.sin(a_)*.18,-(.268+.100*np.cos(e_)*np.sin(a_))])
for j_ in range(nb2-1):
    for i_ in range(na_): a_=j_*na_+i_;b_=j_*na_+(i_+1)%na_; ci+=[(a_,b_,b_+na_),(a_,b_+na_,a_+na_)]
cv=np.array(cv);ci=np.array(ci); g_=np.cross(cv[ci[:,1]]-cv[ci[:,0]],cv[ci[:,2]]-cv[ci[:,0]]); m_=cv[ci].mean(1)-np.array([0,1.45,-.268]); 
if (g_*m_).sum()<0: ci=ci[:,::-1]
CAP=(cv,ci)
UP=P.copy(); UP[:,0]-=X0*.4; m=np.isin(tag,[0,1,3,4,5,6,12,13]); UP,UI,Ut=compact(UP,F[m],tag[m]); UP,UI,Ut=keep(UP,UI,Ut,5000); UI=np.concatenate([UI,CAP[1]+len(UP)]); Ut=np.concatenate([Ut,np.full(len(CAP[1]),12)]); UP=np.concatenate([UP,CAP[0]])
# 왼다리: 가운데에서 자른다
LP=P.copy(); LP[:,0]-=X0; c=P[F].mean(1); m=np.isin(tag,[2,7,8,9,10,11]); m&=~(np.isin(tag,[7,8,9,10,11])&(c[:,0]>0)); LV=list(LP); ct={}; o=[];ot=[]
for t,g in zip(F[m],tag[m]):
    s=[LV[k][0]<=1e-9 for k in t]
    if all(s): o.append(tuple(t));ot.append(g)
    elif any(s):
        r=[]
        for x,y in ((t[0],t[1]),(t[1],t[2]),(t[2],t[0])):
            if LV[x][0]<=1e-9: r.append(x)
            if (LV[x][0]<=1e-9)!=(LV[y][0]<=1e-9):
                k=(min(x,y),max(x,y))
                if k not in ct: a=LV[k[0]];b=LV[k[1]]; u=a[0]/(a[0]-b[0]); v=a+(b-a)*u; v[0]=0; ct[k]=len(LV); LV.append(v)
                r.append(ct[k])
        for k in range(1,len(r)-1):
            if len({r[0],r[k],r[k+1]})==3: o.append((r[0],r[k],r[k+1]));ot.append(g)
LP,LI,Lt=compact(np.array(LV),np.array(o),np.array(ot)); LP,LI,Lt=keep(LP,LI,Lt,300)
# 허리: 저지 안쪽으로 이어 올린다
def bnd(I):
    e=np.concatenate([I[:,[0,1]],I[:,[1,2]],I[:,[2,0]]]); S=set(map(tuple,e.tolist())); return [(a,b) for a,b in S if (b,a) not in S]
B=[(a,b) for a,b in bnd(LI) if LP[a][1]>.95 and not(abs(LP[a][0])<1e-7 and abs(LP[b][0])<1e-7)]; print('waist edges',len(B)); up=np.array([0,.66,-.75]); rings=[]; VV=list(LP); idx=sorted({k for e in B for k in e}); base=np.array([LP[k] for k in idx]); ax=np.array([0,1.115,.175])
bp=np.array([LP[k] for k in idx]); 
def inset(p):
    d=np.full(len(p),9.)
    for i in range(0,len(bp),6): d=np.minimum(d,np.linalg.norm(p-bp[i],axis=1))
    w=np.clip(1-d/.075,0,1); w=w*w*(3-2*w); h=(p-ax)@up; r=p-ax-h[:,None]*up; r[:,0]*=.8; r/=np.maximum(1e-9,np.linalg.norm(r,axis=1))[:,None]; o=p-r*(w*.0115)[:,None]; o[np.abs(p[:,0])<1e-7,0]=0; return o
hs=np.isin(np.arange(len(LP)),np.unique(LI[Lt==2])); LP=np.where(hs[:,None],inset(LP),LP); VV=list(LP); base=np.array([LP[k] for k in idx])
prev={k:k for k in idx}; NI=list(map(tuple,LI)); NT=list(Lt)
for lift,shr in ((.018,.012),(.040,.03),(.070,.07),(.105,.16)):
    cur={}
    for k in idx:
        p=LP[k]; h=(p-ax)@up; ctr=ax+up*h; hm=float(np.mean((base-ax)@up)); q=ctr+(p-ctr)*(1-shr)+up*(lift+(hm-h)*min(1,lift*8)); 
        qa=q-ax; qh=qa@up; qr=qa-up*qh; rr=np.linalg.norm(qr); tt=abs(np.arctan2(qr[0],qr@BK)); rm=float(Rm[min(NB[0]-1,int(tt/np.pi*NB[0])),int(np.clip((qh+.12)/.42*NB[1],0,NB[1]-1))])-(.009 if lift<.03 else .018); q=ax+up*qh+qr*(min(1,max(.02,rm)/rr) if lift>.02 else 1)
        q[0]=0 if abs(p[0])<1e-7 else q[0]; cur[k]=len(VV); VV.append(q)
    for a,b in B: NI+= [(prev[b],prev[a],cur[a]),(prev[b],cur[a],cur[b])]; NT+=[2,2]
    prev=cur
LP=np.array(VV);LI=np.array(NI);Lt=np.array(NT)
v7=np.setdiff1d(np.unique(LI[Lt==7]),np.unique(LI[Lt!=7])); q=LP[v7]; a0=np.array([-.164,.655,.150]);a1=np.array([-.168,.225,.217]); u7=np.clip((q-a0)@(a1-a0)/((a1-a0)@(a1-a0)),0,1); cx=a0+(a1-a0)*u7[:,None]; w7=np.clip((.322-q[:,1])/.012,0,1); LP[v7]=q+(cx-q)*(w7*.16)[:,None]
np.savez(R+'/rd/pieces.npz',UP=UP,UI=UI,Up=Ut,LP=LP,LI=LI,Lp=Lt); print('upper',len(UP),len(UI),'left',len(LP),len(LI))
