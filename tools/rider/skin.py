# 뼈대 가중치 + 옷 좌표 + 피부·옷 그림 + 묶기 → rider.bin/json, rider_c(색 배율)·rider_n(법선 xy·그늘)
import sys,json,numpy as np,cv2
from PIL import Image
R=sys.argv[1]; OUT=sys.argv[2]; D=R+'/rd/m/'; N=1024
sm=lambda x:np.clip(x,0,1)**2*(3-2*np.clip(x,0,1)); nrm=lambda v:np.asarray(v,float)/np.linalg.norm(v)
V=lambda x,y,f:np.array([x,y,-f],float)
# ---- 관절(묶을 때의 자세). 오른쪽 = +X. f 는 앞
J=dict(hip=V(.091,1.045,-.268),knee=V(.164,.655,-.150),ank=V(.168,.225,-.217),ped=V(.168,.098,-.110),waist=V(0,1.115,-.175),neck=V(0,1.375,.185),head=V(0,1.410,.240),sh=V(.185,1.36,.07),elbR=V(.275,1.125,.245),elbL=V(-.276,1.122,.236),wrR=V(.263,.975,.425),wrL=V(-.260,.992,.425))
B=['frame','steer','wF','wR','crank','pedR','pedL','footR','footL','shinR','shinL','thighR','thighL','pelvis','kneeR','kneeL','hipR','hipL','torso','spine','neck','head','uarmR','uarmL','farmR','farmL','elbR','elbL','shR','shL','handR','handL']; BI={k:i for i,k in enumerate(B)}
UPv=nrm([0,.66,-.75]); AX=np.array([0,1.115,.175]); BK=np.array([0,-UPv[2],UPv[1]])
def pair(W,w,a,b,h=None):      # w: a(0) → b(1). h = 가운데 뼈
    if h is None: W[a]=W.get(a,0)+(1-w); W[b]=W.get(b,0)+w
    else: W[a]=W.get(a,0)+np.maximum(0,1-2*w); W[h]=W.get(h,0)+1-np.abs(2*w-1); W[b]=W.get(b,0)+np.maximum(0,2*w-1)
def weights(P,T,SD):
    n=len(P); M=np.zeros((n,len(B))); leg=np.isin(T,[2,7,8,9,10,11]); 
    for sg,sf in ((1,'R'),(-1,'L')):
        m=leg&(SD==(2 if sg>0 else 1)); p=P[m]; s=np.array([sg,1,1]); H,K,A,PD=(J[k]*s for k in('hip','knee','ank','ped'))
        a=nrm(K-H); nn=nrm(a+.5*np.array([sg,0,0])); wp=1-sm((((p-AX)@UPv)+.03)/.20); wh=sm(((p-H)@nn+.005)/.17); kb=nrm(nrm(K-H)+nrm(A-K)); wk=sm(((p-K)@kb+.075)/.15); wa=sm(((p-A)@nrm([0,-1,-.25])+.045)/.075); t=T[m]
        wk=np.where(t==2,wk*.0+sm(((p-K)@kb+.075)/.15),wk); wa=np.where(t>=9,1,np.where(t==2,0,wa)); wk=np.where(t>=8,1,wk); wh=np.where(t>=7,1,wh)
        C=np.zeros((len(p),len(B))); a1=np.maximum(0,1-2*wk);h1=1-np.abs(2*wk-1);b1=np.maximum(0,2*wk-1)          # 허벅지·무릎·정강이
        a2=np.maximum(0,1-2*wh);h2=1-np.abs(2*wh-1);b2=np.maximum(0,2*wh-1)
        pv=wp; sp=1-wp      # 허리 위로 갈수록 등뼈
        C[:,BI['pelvis']]=a2*pv; C[:,BI['spine']]=a2*sp; C[:,BI['hip'+sf]]=h2; C[:,BI['thigh'+sf]]=b2*a1; C[:,BI['knee'+sf]]=b2*h1; C[:,BI['shin'+sf]]=b2*b1*(1-wa); C[:,BI['foot'+sf]]=b2*b1*wa; M[m]=C
    m=~leg; p=P[m]; t=T[m]; C=np.zeros((len(p),len(B))); h=(p-AX)@UPv; wp=1-sm((h+.03)/.20); na=nrm(np.array([0,.035,-.055])); wn=sm(((p-J['neck'])@na+.030)/.105); wn=np.where(t==0,np.minimum(wn,.30),np.where(np.isin(t,[12,13]),1,wn)); wn=np.where(np.isin(t,[1,4,5,6]),0,wn); wt=np.ones(len(p)); arm={}
    for sg,sf in ((1,'R'),(-1,'L')):
        s=np.array([sg,1,1]); S=J['sh']*s; E=J['elb'+sf]; Wr=J['wr'+sf]; ap=np.array([sg*.176,1.345,-.075]); an=nrm([sg*.80,-.34,-.42]); ax=nrm(E-S); q=p-S; r=np.linalg.norm(q-(q@ax)[:,None]*ax,axis=1); own=p[:,0]*sg>0
        ws=sm(((p-ap)@an+.060)/.125)*np.where(t==1,1,1-sm((r-.085)/.055)); ws=np.where(np.isin(t,[4,5,6]),1,ws)*own*(t!=3)*(t<12); eb=nrm(nrm(E-S)+nrm(Wr-E)); we=sm(((p-E)@eb+.065)/.13); we=np.where(np.isin(t,[1,4,5,6]),we,0); we=np.where(np.isin(t,[5,6]),1,we); wd=nrm(Wr-E); ww=sm(((p-Wr)@wd+.030)/.050); ww=np.where(np.isin(t,[4,5,6]),ww,0); ww=np.where(t==6,1,ww)
        a1=np.maximum(0,1-2*ws);h1=1-np.abs(2*ws-1);b1=np.maximum(0,2*ws-1); C[:,BI['sh'+sf]]+=h1*own; e0=np.maximum(0,1-2*we);e1=1-np.abs(2*we-1);e2=np.maximum(0,2*we-1); C[:,BI['uarm'+sf]]+=b1*e0*own; C[:,BI['elb'+sf]]+=b1*e1*own; C[:,BI['farm'+sf]]+=b1*e2*(1-ww)*own; C[:,BI['hand'+sf]]+=b1*e2*ww*own; wt=np.where(own,a1,wt)
    a=np.maximum(0,1-2*wn);hh=1-np.abs(2*wn-1);bb=np.maximum(0,2*wn-1); C[:,BI['neck']]=wt*hh; C[:,BI['head']]=wt*bb; w0=wt*a; C[:,BI['pelvis']]+=w0*np.maximum(0,2*wp-1); C[:,BI['spine']]+=w0*(1-np.abs(2*wp-1)); C[:,BI['torso']]+=w0*np.maximum(0,1-2*wp); M[m]=C
    # 다리 위쪽(바지)의 pelvis/spine 도 같은 식으로
    m=leg; p=P[m]; wp=1-sm((((p-AX)@UPv)+.03)/.20); b=M[m][:,BI['pelvis']]+M[m][:,BI['spine']]; Q=M[m]; Q[:,BI['pelvis']]=b*np.maximum(0,2*wp-1); Q[:,BI['spine']]=b*(1-np.abs(2*wp-1)); Q[:,BI['torso']]=b*np.maximum(0,1-2*wp); M[m]=Q
    M/=np.maximum(1e-9,M.sum(1))[:,None]; return M
def smooth(M,P,I,T,it=14):
    key=np.round(P*2e4).astype(np.int64); _,w=np.unique(key,axis=0,return_inverse=True); w=w.reshape(-1); n=w.max()+1; A=np.zeros((n,M.shape[1])); c=np.bincount(w,minlength=n); np.add.at(A,w,M); A/=c[:,None]; F=w[I]; e=np.concatenate([F[:,[0,1]],F[:,[1,2]],F[:,[2,0]]]); e=np.concatenate([e,e[:,::-1]]); e=np.unique(e[e[:,0]!=e[:,1]],axis=0); d=np.maximum(1,np.bincount(e[:,0],minlength=n)); hold=np.zeros(n); hold[w[np.isin(T,[5,6,9,10,11,12,13,3])]]=1
    for _ in range(it): B=np.zeros_like(A); np.add.at(B,e[:,0],A[e[:,1]]); B/=d[:,None]; A=np.where(hold[:,None]>0,A,A*.45+B*.55)
    return A[w]/A[w].sum(1)[:,None]
def top4(M): o=np.argsort(-M,axis=1)[:,:4]; w=np.take_along_axis(M,o,1); w/=w.sum(1)[:,None]; q=np.round(w*255).astype(int); q[:,0]+=255-q.sum(1); return o.astype(np.uint8),q.astype(np.uint8)
# ---- 옷 그림의 좌표(04d-kit.js 의 REG 와 같은 자리)
REG=dict(body=(8,0,320,256),arm=(348,8,88,112),head=(348,136,88,112),thigh=(6,268,156,236),shin=(186,268,146,236),fore=(360,388,134,116)); LIMB=dict(thigh=(-.09,.49),shin=(-.06,.50))
def kuv(reg,a,b): r=REG[reg]; return np.stack([(r[0]+a*r[2])/512,1-(r[1]+b*r[3])/512],1)
def kit(P,T,SD,pc,ref):
    n=len(P); U=np.tile([480/512,1-192/512],(n,1)).astype(float); q=P-AX; h=q@UPv; x=q[:,0]; bk=q@BK; th=np.arctan2(x,bk)
    m=T==0; a=np.interp(np.abs(th[m]),ref['ang'],ref['arc'])*np.sign(th[m]); hem=np.interp(np.abs(th[m]),ref['ha'],ref['hem']); col=np.interp(np.abs(th[m]),ref['ca'],ref['col']); s=np.clip((h[m]-hem)/(col-hem),0,1); cl_=ref['cl']; dc=np.array([np.sqrt(((cl_-p)**2).sum(1).min()) for p in P[m]]); s=np.where(dc<.030,np.maximum(s,1-dc/.030*.066),np.minimum(s,.930)); ang=270+a*180; U[m]=kuv('body',(ang/360)%1.0,1-s)
    # 이음(배 가운데는 90° = 450°): 같은 조각 안에서 각도가 끊기지 않게 조각마다 맞춘다
    for sg in (1,-1):
        m=(T==1)&(P[:,0]*sg>0); s=np.array([sg,1,1]); S=J['sh']*s; E=J['elbR' if sg>0 else 'elbL']; ax=nrm(E-S); d=P[m]-S; t=d@ax; e=d-t[:,None]*ax; o=nrm(np.array([sg,0,0])-ax*ax[0]*sg); w=np.cross(ax,o)*sg; an=np.arctan2(e@w,e@o); U[m]=kuv('arm',(an/(2*np.pi))%1.0,np.clip((t+.045)/(ref['sl']+.045),0,1))
    m=T==2; s=np.where(SD[m]==2,1.,-1.); p=P[m]*np.stack([s,s*0+1,s*0+1],1); H,K=J['hip'],J['knee']; ax=nrm(K-H); d=p-H; t=d@ax; e=d-t[:,None]*ax; o=nrm(np.array([1.,0,0])-ax*ax[0]); w=np.cross(ax,o); w=w*(1 if w[2]>0 else -1); an=np.degrees(np.arctan2(e@w,e@o))%360; L=LIMB['thigh']; U[m]=kuv('thigh',an/360,np.clip((np.clip(t*.322/ref['sh'],-.085,.3215)-L[0])/(L[1]-L[0]),0,1))
    m=T==8; s=np.where(SD[m]==2,1.,-1.); p=P[m]*np.stack([s,s*0+1,s*0+1],1); K,A=J['knee'],J['ank']; ax=nrm(A-K); d=p-K; t=d@ax; e=d-t[:,None]*ax; o=nrm(np.array([1.,0,0])-ax*ax[0]); w=np.cross(ax,o); w=w*(1 if w[2]>0 else -1); an=np.degrees(np.arctan2(e@w,e@o))%360; L=LIMB['shin']; U[m]=kuv('shin',an/360,np.clip((np.clip(t,.334,.495)-L[0])/(L[1]-L[0]),0,1))
    return U
def hipflat(U,src,T,I,P,SD):      # 반바지에서 허벅지 축에 너무 가까운(위쪽) 면은 민무늬 자리를 읽게 한다
    U=[tuple(u) for u in U]; src=list(src); I=I.copy(); mp={}; c=((360+67)/512,1-(268+52)/512)
    s=np.where(SD==2,1.,-1.); q=P*np.stack([s,s*0+1,s*0+1],1); H,K=J['hip'],J['knee']; ax=nrm(K-H); d=q-H; t=d@ax; r=np.linalg.norm(d-t[:,None]*ax,axis=1)
    for f in range(len(I)):
        o=[src[v] for v in I[f]]
        if T[o[0]]==2 and (min(t[v] for v in o)<.035 or min(r[v] for v in o)<.045):
            for k in range(3):
                v=int(I[f,k])
                if v not in mp: mp[v]=len(U); U.append(c); src.append(src[v])
                I[f,k]=mp[v]
    u,inv=np.unique(I,return_inverse=True); return np.array(U)[u],np.array(src)[u],inv.reshape(-1,3)
def slim(P,W,T,SD):      # 다리와 팔을 조금 날씬하게(뼈 축으로 다가간다)
    P=P.copy(); D=np.zeros_like(P); f=lambda t,xs,ys:np.interp(t,xs,ys)
    for sg,sf in ((1,'R'),(-1,'L')):
        s=np.array([sg,1,1]); H,K,A=(J[k]*s for k in('hip','knee','ank')); Sh=J['sh']*s; E=J['elb'+sf]; Wr=J['wr'+sf]; w=lambda *n:sum(W[:,BI[a+sf]]*b for a,b in n)
        for a,b,ww,xs,ys in ((H,K,w(('thigh',1),('knee',.5),('hip',.45)),[-.1,.12,.45,.85,1.1],[1,.96,.90,.91,.91]),(K,A,w(('shin',1),('knee',.5)),[-.1,.05,.28,.6,.88,1.0],[.91,.90,.85,.88,.94,1]),(Sh,E,w(('uarm',1),('elb',.5)),[0,.4,1],[1,.95,.94]),(E,Wr,w(('farm',1),('elb',.5)),[0,.35,.85,1],[.94,.92,.96,1])):
            ax=b-a; L=np.linalg.norm(ax); ax=ax/L; d=P-a; t=d@ax; r=d-t[:,None]*ax; k=f(t/L,xs,ys)-1; D+=r*(k*ww)[:,None]
        m=((T==9)|(T==10)|(T==11))&(SD==(2 if sg>0 else 1)); D[m]=(P[m]-J['ped']*s)*np.array([-.07,-.03,-.06])
    return P+D
def fixseam(U,T,I,P):      # 한 바퀴 이음매를 걸친 면: 꼭짓점을 나눠 한쪽으로 몰아 준다
    out=[];src=list(range(len(U)));U=[tuple(u) for u in U];I=I.copy();mp={}
    W={0:320/512,1:88/512,2:156/512,8:146/512}
    for f in range(len(I)):
        t=int(T[I[f,0]])
        if t not in W: continue
        x=np.array([U[v][0] for v in I[f]])
        if np.ptp(x)>W[t]*.5:
            for q in range(3):
                if x[q]<x.max()-W[t]*.5:
                    v=int(I[f,q])
                    if v not in mp: mp[v]=len(U); U.append((U[v][0]+W[t],U[v][1])); src.append(src[v])
                    I[f,q]=mp[v]
    return np.array(U),np.array(src),I
P=np.fromfile(D+'o_p.f32',np.float32).reshape(-1,3).astype(float);Nn=np.fromfile(D+'o_n.f32',np.float32).reshape(-1,3);UV=np.fromfile(D+'o_uv.f32',np.float32).reshape(-1,2);T=np.fromfile(D+'o_t.u8',np.uint8);SD=np.fromfile(D+'o_sd.u8',np.uint8); IL=[np.fromfile(D+f'o_i{k}.u32',np.uint32).reshape(-1,3).astype(int) for k in (0,1,2)]
# 기준선: 몸통 둘레(각도 → 길이), 밑단·깃 높이
q=P-AX;h=q@UPv;th=np.arctan2(q[:,0],q@BK);r=np.hypot(q[:,0],q@BK); m=(T==0)&(h>.06)&(h<.26); ab=np.linspace(0,np.pi,37); rb=np.array([np.median(r[m&(np.abs(np.abs(th)-a)<.12)]) for a in ab]); dl=np.hypot(np.diff(rb*np.cos(ab)),np.diff(rb*np.sin(ab))); arc=np.concatenate([[0],np.cumsum(dl)]); print('둘레 %.3f m'%(arc[-1]*2)); arc/=arc[-1]
hb=np.linspace(0,np.pi,25); m=T==0; hem=np.array([h[m&(np.abs(np.abs(th)-a)<.16)].min() for a in hb]); col=np.array([h[m&(np.abs(np.abs(th)-a)<.16)&(np.abs(P[:,0])<.11)].max() if (m&(np.abs(np.abs(th)-a)<.16)&(np.abs(P[:,0])<.11)).any() else np.nan for a in hb]); ok=~np.isnan(col); col=np.interp(hb,hb[ok],col[ok]); print('깃 높이',col.round(3)); 
_k=np.round(P*2e4).astype(np.int64); _,_w=np.unique(_k,axis=0,return_inverse=True); _w=_w.reshape(-1); _F=IL[0][T[IL[0][:,0]]==0]; _E=np.sort(np.concatenate([_F[:,[0,1]],_F[:,[1,2]],_F[:,[2,0]]]).reshape(-1,2),axis=1); _q=np.sort(_w[_E],axis=1); _u,_ix,_c=np.unique(_q,axis=0,return_index=True,return_counts=True); _b=_E[_ix[_c==1]].reshape(-1); _b=_b[(h[_b]>.36)&(np.abs(P[_b,0])<.10)]; col=np.array([np.median(h[_b][np.abs(np.abs(th[_b])-a)<.22]) if (np.abs(np.abs(th[_b])-a)<.22).any() else np.nan for a in hb]); ok=~np.isnan(col); col=np.interp(hb,hb[ok],col[ok]); print('깃 둘레',len(_b),col.round(3)[::4])
ax=nrm(J['elbR']-J['sh']); m=(T==1)&(P[:,0]>0); sl=np.percentile((P[m]-J['sh'])@ax,99.5); a2=nrm(J['knee']-J['hip']); m=(T==2)&(SD==2); shh=np.percentile((P[m]-J['hip'])@a2,99.6); print('소매 %.3f 반바지 %.3f'%(sl,shh)); ref=dict(cl=P[_b],ang=ab,arc=arc,ha=hb,hem=hem,ca=hb,col=col,sl=sl,sh=shh)
KU=kit(P,T,SD,None,ref); WT=smooth(weights(P,T,SD),P,IL[0],T); P0=P; P=slim(P,WT,T,SD); _m=(T==2); _h=(P0[_m]-AX)@UPv; _a=np.abs(np.arctan2(P0[_m][:,0],(P0[_m]-AX)@BK)); _d=np.clip((_h-np.interp(_a,hb,hem)-.004)/.045,0,1)*np.interp(_a,[0,1.2,1.9,np.pi],[.012,.014,.030,.036]); _c=AX+_h[:,None]*UPv-P[_m]; _l=np.linalg.norm(_c,axis=1)[:,None]; P[_m]=P[_m]+_c/np.maximum(_l,1e-6)*np.minimum(_d[:,None],_l*.6); print('가중치 최대 뼈 수',int((WT>.004).sum(1).max()))
# ---- 색 배율 그림
ps=np.fromfile(D+'o_ps.f32',np.float32).reshape(N,N,3).astype(float);pm=np.fromfile(D+'o_pm.u8',np.uint8).reshape(N,N);ao=np.fromfile(D+'o_ao.f32',np.float32).reshape(N,N);nm=np.fromfile(D+'o_nm.f32',np.float32).reshape(N,N,3); rng=np.random.default_rng(5)
def n3(p,s,sd=0):      # 3D 값 잡음(0~1)
    q=p/s+sd*17.3; i=np.floor(q).astype(np.int64); f=q-i; f=f*f*(3-2*f); h=lambda a,b,c:((np.sin(a*127.1+b*311.7+c*74.7+sd*3.1)*43758.5453)%1); r=0
    for dx in (0,1):
        for dy in (0,1):
            for dz in (0,1): r=r+h(i[...,0]+dx,i[...,1]+dy,i[...,2]+dz)*np.where(dx,f[...,0],1-f[...,0])*np.where(dy,f[...,1],1-f[...,1])*np.where(dz,f[...,2],1-f[...,2])
    return r
x,y,f=ps[...,0],ps[...,1],-ps[...,2]; ax_=np.abs(x); C=np.ones((N,N,3)); g=lambda d,w:np.exp(-(d/w)**2)
mott=(n3(ps,.030,1)-.5)*.10+(n3(ps,.011,2)-.5)*.09+(n3(ps,.0045,3)-.5)*.07; sk=np.isin(pm,[3,4,6,7]); 
for c,k in ((0,.75),(1,1.05),(2,1.15)): C[...,c]=np.where(sk,C[...,c]*(1+mott*k),C[...,c])
def mul(m,rgb,a): 
    for c in range(3): C[...,c]*=1+(rgb[c]-1)*a*m
F=pm==3
mul(F,(1.06,.80,.76),g(np.hypot(ax_-.040,np.hypot(y-1.365,(f-.345)*.6)),.030)*.9); mul(F,(1.05,.74,.70),g(np.sqrt(x*x+(y-1.372)**2+(f-.375)**2),.020)); mul(F,(1.04,.78,.74),np.clip((ax_-.074)/.01,0,1)*g(np.hypot(f-.262,y-1.435),.05))
lip=g(np.abs(y-1.3435)/.0085*1.0,1.0)*(ax_<.030)*(f>.318); mul(F,(.93,.60,.60),np.clip(lip*1.2,0,1)*np.clip((.030-ax_)/.008,0,1)); mul(F,(.45,.36,.34),g((y-1.3435)/.0014,1.0)*np.clip((.027-ax_)/.006,0,1)*(f>.318))
jaw=np.clip((1.350-y)/.018,0,1)*np.clip((f-.245)/.03,0,1)+g((y-1.3565)/.007,1)*(f>.330)*(ax_<.034); st=(n3(ps,.0018,7)>.56)*.35+.65; mul(F,(.80,.79,.82),np.clip(jaw,0,1)*st*(1-np.clip(lip,0,1))*.85)      # 면도 자국
br=g((y-1.4205-(ax_-.03)*.10)/.0052,1)*np.clip((ax_-.010)/.006,0,1)*np.clip((.052-ax_)/.010,0,1)*(f>.30); mul(F,(.36,.30,.27),np.clip(br*1.3,0,1)*(.55+.45*(n3(ps*[1,3,1],.0028,9)>.4)))
mul(F,(.80,.72,.70),g(np.hypot(ax_-.032,(y-1.404)*1.5),.016)*(f>.32)*.55); mul(F,(.95,.86,.83),np.clip((.23-f)/.05,0,1)*.6)
H=pm==12; hd=n3(ps*[1,.32,.32],.0022,11)*.55+n3(ps*[1,.25,.25],.006,12)*.45; 
for c in range(3): C[...,c]=np.where(H,.55+hd*1.0,C[...,c])
A4=pm==4; mul(A4,(1.02,.86,.82),np.clip(1-np.minimum(np.linalg.norm(ps-J['elbR'],axis=-1),np.linalg.norm(ps-J['elbL'],axis=-1))/.075,0,1)*.7); mul(pm==6,(1.05,.80,.78),.35+.35*n3(ps,.012,4)); L7=pm==7; Kn=J['knee']*[-1,1,1]; mul(L7,(1.04,.80,.76),g(np.linalg.norm(ps-Kn-[0,0,-.045],axis=-1),.050)*.8)
tan=np.where(L7,sm((np.linalg.norm(ps-J['hip']*[-1,1,1],axis=-1)-.36)/.03)*(1-sm((.360-y)/.03)),np.where(A4,1,1)); 
for c,k in ((0,.10),(1,.16),(2,.19)): C[...,c]*=np.where(L7,1-k*tan*.55,1)
cl=np.isin(pm,[0,1,2,8,5]); wv=(n3(ps,.020,21)-.5)*.05+(n3(ps,.005,22)-.5)*.05
for c in range(3): C[...,c]=np.where(cl,C[...,c]*(1+wv),C[...,c])
Q=ps-AX; hh=Q@UPv; tt=np.arctan2(Q[...,0],Q@BK); J0=pm==0
z=g((x)/.0022,1)*J0*(np.abs(tt)>2.2)*(hh>-.03); 
for c in range(3): C[...,c]*=1-.55*z                      # 앞 지퍼
sd=np.clip((ax_-.118)/.004,0,1)*0
SH=pm==9; mul(SH,(.86,.86,.88),np.clip((.150-y)/.02,0,1)*.7); mul(SH,(.93,.92,.90),n3(ps,.03,31)*.6); so=pm==10; mul(so,(.8,.8,.8),n3(ps,.01,32))
# 그늘은 색에도 조금(틈의 때와 붉은 살)
occ=np.clip((.8-ao)/.8,0,1); 
for c,k in ((0,.18),(1,.40),(2,.46)): C[...,c]=np.where(sk,C[...,c]*(1-k*occ),C[...,c])
m=(pm!=255)&(ao>=0)
def bleed(a,w,it=14):
    a=np.where(w[...,None],a,0).astype(np.float32); w=w.astype(np.float32); k=np.ones((3,3),np.float32)
    for _ in range(it): s=cv2.filter2D(w,-1,k); f_=(w==0)&(s>0); a[f_]=(cv2.filter2D(a,-1,k)/np.maximum(s,1e-6)[...,None])[f_]; w[f_]=1
    a[w==0]=[1,1,1]; return a
enc=lambda v:np.clip(v*.5,0,1)**(1/2.2); CI=(enc(bleed(C,m))*255).round().astype(np.uint8); NI=bleed(np.stack([nm[...,0]*.5+.5,nm[...,1]*.5+.5,np.clip(ao,0,1)],-1),m); NI[~m&(NI.sum(-1)>=2.999)]=[.5,.5,1]; NI=(np.clip(NI,0,1)*255).round().astype(np.uint8)
CI[-6:,-6:]=round(.5**(1/2.2)*255); NI[-6:,-6:]=[128,128,255]; print('빈 구석',int((pm[-8:,-8:]!=255).sum()))      # 오른쪽 아래 구석 = 그림을 쓰지 않는 조각이 읽는 자리
import os; os.makedirs(OUT,exist_ok=True); Image.fromarray(CI).save(OUT+'/rider_c.webp',quality=86,method=6); Image.fromarray(NI).save(OUT+'/rider_n.webp',quality=90,method=6)
# ---- 묶기
LOD=[]; BM=[BI['frame'],BI['steer'],BI['wF'],BI['wR'],BI['crank'],BI['pedR'],BI['pedL'],BI['head']]; Bn=[]; WH=np.array([1-3/1024,1-3/1024]); SC=1.7; blob=b''; js=dict(sc=SC,bones=B,joints={k:v.round(5).tolist() for k,v in J.items()},parts=35,lod=[])
for k in (0,1,2):
    I=IL[k]; u,inv=np.unique(I,return_inverse=True); I2=inv.reshape(-1,3); ku,src,I3=fixseam(KU[u],T[u],I2,P[u]); ku,src,I3=hipflat(ku,src,T[u],I3,P0[u],SD[u]); s=u[src]; hp=np.fromfile(D+f'h{k}_p.f32',np.float32).reshape(-1,3);hn=np.fromfile(D+f'h{k}_n.f32',np.float32).reshape(-1,3);ha=np.fromfile(D+f'h{k}_a.f32',np.float32);ht=np.fromfile(D+f'h{k}_t.u8',np.uint8);hb_=np.fromfile(D+f'h{k}_b.u8',np.uint8);hi=np.fromfile(D+f'h{k}_i.u32',np.uint32).reshape(-1,3); nh=len(hp)
    p=np.concatenate([P[s],hp]);no=np.concatenate([Nn[s],hn]);uv=np.concatenate([UV[s],np.tile(WH,(nh,1))]);o,w=top4(WT[s]); o=np.concatenate([o,np.stack([np.array(BM)[hb_]]+[np.zeros(nh,int)]*3,1)]);w=np.concatenate([w,np.tile([255,0,0,0],(nh,1))]); hk=np.tile([480/512,1-192/512],(nh,1)); sh=ht==14; hk[sh]=kuv('head',np.clip(hp[sh,0]/.2+.5,0,1),np.clip((.392+hp[sh,2])/.231,0,1)); ku=np.concatenate([ku,hk]); t=np.concatenate([T[s],ht]); a=np.concatenate([np.ones(len(s)),ha]); I=np.concatenate([I3,hi.astype(int)+len(s)]); n=len(p)
    parts=[(np.round(np.concatenate([p/SC,np.zeros((n,1))],1)*32767).astype('<i2')).tobytes(),np.concatenate([np.round(no*127).clip(-127,127),np.zeros((n,1))],1).astype('i1').tobytes(),np.round(uv.clip(0,1)*65535).astype('<u2').tobytes(),np.round(ku.clip(0,1)*65535).astype('<u2').tobytes(),o.astype('u1').tobytes(),w.astype('u1').tobytes(),np.stack([t,np.round(a*255),np.zeros(n),np.zeros(n)],1).astype('u1').tobytes(),I.astype('<u2' if n<65536 else '<u4').tobytes()]
    off=len(blob); b=b''.join(parts); b+=b'\0'*(-len(b)%4); blob+=b; js['lod'].append(dict(o=off,n=n,t=len(I))); print('LOD',k,'꼭짓점',n,'면',len(I),'KB',len(b)//1024); np.savez(R+f'/rd/m/pk{k}.npz',p=p,n=no,uv=uv,ku=ku,o=o,w=w,t=t,a=a,I=I)
open(OUT+'/rider.bin','wb').write(blob); json.dump(js,open(OUT+'/rider.json','w'),separators=(',',':')); print('파일',{q:os.path.getsize(OUT+'/'+q)//1024 for q in os.listdir(OUT)})
