# 부위마다 옷본처럼 자르고 펼쳐(Tutte → ARAP) 한 장에 담는다
import sys,heapq,json,numpy as np,cv2
R=sys.argv[1]; D=R+'/rd/m/'; N=int(sys.argv[2]); import os; sys.path.insert(0,os.path.dirname(os.path.abspath(__file__))); import glb
def edges(I): e=np.concatenate([I[:,[0,1]],I[:,[1,2]],I[:,[2,0]]]); return e
def loops(I):
    S=set(map(tuple,edges(I).tolist())); nx={}
    for a,b in S:
        if (b,a) not in S: nx.setdefault(a,[]).append(b)
    out=[]
    while nx:
        a=next(iter(nx)); L=[a]; c=nx[a].pop();
        if not nx[a]: del nx[a]
        while c!=L[0] and c in nx:
            L.append(c); d=nx[c].pop()
            if not nx[c]: del nx[c]
            c=d
        out.append(L)
    return sorted(out,key=lambda l:-len(l))
def vnorm(P,I): Q=np.zeros_like(P); g=np.cross(P[I[:,1]]-P[I[:,0]],P[I[:,2]]-P[I[:,0]]); [np.add.at(Q,I[:,k],g) for k in range(3)]; return Q/np.maximum(1e-12,np.linalg.norm(Q,axis=1))[:,None]
def path(P,I,A,B,hide):      # A 고리 → B 고리로 가는, 숨은 쪽을 좋아하는 길
    Nn=vnorm(P,I); g={}
    for a,b in edges(I).tolist():
        w=np.linalg.norm(P[a]-P[b])*(1+4*max(0,.55-float((Nn[a]+Nn[b])@hide)/2)); g.setdefault(a,{})[b]=w; g.setdefault(b,{})[a]=w
    B=set(B); d={a:0 for a in A}; pv={}; h=[(0,a) for a in A]; heapq.heapify(h); dn=set()
    while h:
        x,a=heapq.heappop(h)
        if a in dn: continue
        dn.add(a)
        if a in B:
            r=[a]
            while a in pv: a=pv[a]; r.append(a)
            return r[::-1]
        for b,w in g[a].items():
            if x+w<d.get(b,1e9): d[b]=x+w; pv[b]=a; heapq.heappush(h,(x+w,b))
    return None
def cutpath(P,I,pt,src):      # 길을 따라 꼭짓점을 둘로 나눈다
    I=I.copy(); E=set()
    for a,b in zip(pt[:-1],pt[1:]): E.add((a,b));E.add((b,a))
    vf={}
    for f,t in enumerate(I.tolist()):
        for v in t: vf.setdefault(v,[]).append(f)
    np_=len(P); add=[]
    for v in pt:
        fs=vf[v]; ad={f:[] for f in fs}
        for i,f in enumerate(fs):
            for g in fs[i+1:]:
                sh=set(I0[f])&set(I0[g]) if False else set(O[f])&set(O[g])
                for u in sh-{v}:
                    if (u,v) not in E: ad[f].append(g);ad[g].append(f)
        seen=set(); k=0
        for f in fs:
            if f in seen: continue
            st=[f]; grp=[]; seen.add(f)
            while st:
                a=st.pop(); grp.append(a)
                for b in ad[a]:
                    if b not in seen: seen.add(b);st.append(b)
            if k:
                for a in grp: I[a][I[a]==v]=np_+len(add)
                add.append(v)
            k+=1
    if add: P=np.concatenate([P,P[add]]); src=np.concatenate([src,src[add]])
    return P,I,src
def cg(A,b,x,it=400,tol=1e-7):
    r=b-A(x); p=r.copy(); s=(r*r).sum(0); s0=np.maximum((b*b).sum(0),1e-20)
    for _ in range(it):
        q=A(p); al=s/np.maximum((p*q).sum(0),1e-30); x=x+al*p; r=r-al*q; t=(r*r).sum(0)
        if (t<tol*tol*s0).all(): break
        p=r+p*(t/np.maximum(s,1e-30)); s=t
    return x
def flatten(P,I,it=60):
    n=len(P); Ls=loops(I); 
    if not Ls: return None
    len_=[sum(np.linalg.norm(P[a]-P[b]) for a,b in zip(l,l[1:]+l[:1])) for l in Ls]; L=Ls[int(np.argmax(len_))]; d=np.array([0]+[np.linalg.norm(P[a]-P[b]) for a,b in zip(L,L[1:]+L[:1])]).cumsum(); area=np.linalg.norm(np.cross(P[I[:,1]]-P[I[:,0]],P[I[:,2]]-P[I[:,0]]),axis=1).sum()/2; r=np.sqrt(area/np.pi)
    u=np.zeros((n,2)); fix=np.zeros(n,bool)
    for v,a in zip(L,d[:-1]/d[-1]*2*np.pi): u[v]=[r*np.cos(a),r*np.sin(a)]; fix[v]=True
    e=np.unique(np.sort(edges(I),1),axis=0); extra=[]
    for l in Ls:
        if l is not L and len(l)>3: extra+=[(l[i],l[j]) for i in range(len(l)) for j in (( i+len(l)//2)%len(l),(i+len(l)//3)%len(l))]
    if extra: e=np.concatenate([e,np.array(extra)])
    fr=~fix
    def Lap(e,w):
        def A(x): o=np.zeros_like(x); df=(x[e[:,0]]-x[e[:,1]])*w[:,None]; np.add.at(o,e[:,0],df); np.add.at(o,e[:,1],-df); return o
        return A
    A=Lap(e,np.ones(len(e)))
    if fr.any():
        b=-A(u*fix[:,None]); 
        def Af(x): return A(x*fr[:,None])*fr[:,None]
        u=u*fix[:,None]+cg(Af,b*fr[:,None],np.zeros((n,2)),1500,1e-6)*fr[:,None]
    # ARAP
    p0,p1,p2=P[I[:,0]],P[I[:,1]],P[I[:,2]]; e1=p1-p0;e2=p2-p0; l1=np.maximum(np.linalg.norm(e1,axis=1),1e-9); X=e1/l1[:,None]; nn=np.cross(e1,e2); ar=np.linalg.norm(nn,axis=1); Y=np.cross(nn/np.maximum(ar,1e-15)[:,None],X); q=np.zeros((len(I),3,2)); q[:,1,0]=l1; q[:,2,0]=(e2*X).sum(1); q[:,2,1]=(e2*Y).sum(1)
    W=[]; 
    for k in range(3):
        a=q[:,(k+1)%3]-q[:,k]; b=q[:,(k+2)%3]-q[:,k]; W.append(np.clip((a*b).sum(1)/np.maximum(np.abs(a[:,0]*b[:,1]-a[:,1]*b[:,0]),1e-12),.03,8))     # k 맞은편 변의 cot
    ea=np.concatenate([I[:,[1,2]],I[:,[2,0]],I[:,[0,1]]]); wa=np.concatenate(W)/2; A=Lap(ea,wa); xa=np.concatenate([q[:,1]-q[:,2],q[:,2]-q[:,0],q[:,0]-q[:,1]]); nf=len(I); fid=np.tile(np.arange(nf),3)
    for _ in range(it):
        du=u[ea[:,0]]-u[ea[:,1]]; J=np.zeros((nf,2,2)); np.add.at(J,fid,wa[:,None,None]*du[:,:,None]*xa[:,None,:]); c=J[:,0,0]+J[:,1,1]; s=J[:,1,0]-J[:,0,1]; h=np.maximum(np.hypot(c,s),1e-12); c/=h;s/=h      # 2D 회전(뒤집힘 없이)
        rx=np.stack([c[fid]*xa[:,0]-s[fid]*xa[:,1],s[fid]*xa[:,0]+c[fid]*xa[:,1]],1)*wa[:,None]; b=np.zeros((n,2)); np.add.at(b,ea[:,0],rx); np.add.at(b,ea[:,1],-rx); u=cg(A,b-b.mean(0),u-u.mean(0),60,1e-5)
    s=((u[I[:,1]]-u[I[:,0]])[:,0]*(u[I[:,2]]-u[I[:,0]])[:,1]-(u[I[:,1]]-u[I[:,0]])[:,1]*(u[I[:,2]]-u[I[:,0]])[:,0]); return u,int((s<=0).sum()),float(np.abs(s).sum()/np.maximum(ar.sum(),1e-12))
charts=[]      # (k, part, src 꼭짓점, I, uv)
WR={1:np.array([.258,.975,-.425]),-1:np.array([-.265,.992,-.425])}
def h(*v): v=np.array(v,float); return v/np.linalg.norm(v)
for k in 'UL':
    P=np.fromfile(D+f'low_{k}_p.f32',np.float32).reshape(-1,3).astype(float); I=np.fromfile(D+f'low_{k}_i.u32',np.uint32).reshape(-1,3).astype(np.int64); T=np.fromfile(D+f'low_{k}_t.u8',np.uint8); ao=np.fromfile(D+f'low_{k}_ao.f32',np.float32); c=P[I].mean(1); part=T[I[:,0]]; Nf=np.cross(P[I[:,1]]-P[I[:,0]],P[I[:,2]]-P[I[:,0]]); Nf/=np.maximum(1e-12,np.linalg.norm(Nf,axis=1))[:,None]
    hid=(ao[I].max(1)<.10)&~((k=='L')&(part==2)&(c[:,1]>1.0)); print(k,'숨은 면',int(hid.sum()),'/',len(I),'그늘 분포',np.percentile(ao,[1,3,5,8,12,20]).round(2)); I=I[~hid];c=c[~hid];part=part[~hid];Nf=Nf[~hid]
    grp=np.zeros(len(I),int)
    for sg in (1,-1):      # 손: 손등과 손바닥
        m=(part==5)&(c[:,0]*sg>0) if k=='U' else np.zeros(len(I),bool)
        if m.any(): q=c[m]-c[m].mean(0); w,v=np.linalg.eigh(q.T@q); nrm=v[:,0]; nrm=nrm*np.sign(nrm[1]+.3*sg*nrm[0]); g=(Nf@nrm)*.6+((c-c[m].mean(0))@nrm)*30; grp[m&(g<0)]=1
    if k=='L': m=part==9; cx=c[m][:,0].mean(); grp[m&(c[:,0]+(-.0)*(c[:,2])>cx-.004)]=1; m=part==10; grp[m&(Nf[:,1]>-.35)]=1
    # 매끈하게 나누기
    ek={}; [ek.setdefault((min(a,b),max(a,b)),[]).append(f) for f,t in enumerate(I.tolist()) for a,b in ((t[0],t[1]),(t[1],t[2]),(t[2],t[0]))]; ad=[[] for _ in I]
    for v in ek.values():
        if len(v)==2 and part[v[0]]==part[v[1]]: ad[v[0]].append(v[1]);ad[v[1]].append(v[0])
    for _ in range(8): grp=np.array([ (1 if (sum(grp[a])*2+grp[i]>len(a)) else 0) if len(a) else grp[i] for i,a in enumerate(ad)])
    lab=part*2+grp; root=np.arange(len(I))
    def fd(i):
        while root[i]!=i: root[i]=root[root[i]]; i=root[i]
        return i
    for i,a in enumerate(ad):
        for j in a:
            if lab[i]==lab[j]: root[fd(i)]=fd(j)
    r=np.array([fd(i) for i in range(len(I))]); ids,cn=np.unique(r,return_counts=True)
    def halve(J,Q):      # 면을 법선으로 두 무리로 나눈다(이웃끼리 매끈하게)
        nn=np.cross(Q[J[:,1]]-Q[J[:,0]],Q[J[:,2]]-Q[J[:,0]]); ar=np.linalg.norm(nn,axis=1); nn/=np.maximum(ar,1e-15)[:,None]; cc=Q[J].mean(1); cc=(cc-cc.mean(0))/max(1e-9,np.abs(cc-cc.mean(0)).max()); ft=np.concatenate([nn,cc*.55],1); w=ft-(ft*ar[:,None]).sum(0)/ar.sum(); U=np.linalg.eigh((w*ar[:,None]).T@w)[1][:,-1]; g=(w@U>0).astype(int)
        for _ in range(6):
            m=[ft[g==k].mean(0) if (g==k).any() else ft.mean(0) for k in (0,1)]; g=(np.linalg.norm(ft-m[1],axis=1)<np.linalg.norm(ft-m[0],axis=1)).astype(int)
        ek={}; [ek.setdefault((min(a,b),max(a,b)),[]).append(f) for f,t in enumerate(J.tolist()) for a,b in ((t[0],t[1]),(t[1],t[2]),(t[2],t[0]))]; ad=[[] for _ in J]
        for v in ek.values():
            for x in v:
                for y in v:
                    if x!=y: ad[x].append(y)
        for _ in range(6): g=np.array([(1 if 2*sum(g[x] for x in a)+g[i]>len(a) else 0) if a else g[i] for i,a in enumerate(ad)])
        r=np.arange(len(J)); 
        def fd(i):
            while r[i]!=i: r[i]=r[r[i]]; i=r[i]
            return i
        for i,a in enumerate(ad):
            for j in a:
                if g[i]==g[j]: r[fd(i)]=fd(j)
        r=np.array([fd(i) for i in range(len(J))]); return [r==k for k in np.unique(r)]
    HD={0:h(0,-.8,-.4),1:lambda s:h(-s*.7,-.6,.3),2:h(1,-.3,-.2),3:h(0,.1,1),4:lambda s:h(-s*.8,-.6,0),5:lambda s:h(-s,-.3,0),6:lambda s:h(-s*.5,-.7,.6),7:h(1,0,-.6),8:h(1,0,-.4),9:h(0,1,0),10:h(0,1,0),11:h(0,-1,0),12:h(0,-1,0),13:h(0,-1,0)}
    LEN={0:.45,1:.2,2:.2,7:.15,4:.12,8:.12}
    def work(Q,J,src,p,dep):
        u,inv=np.unique(J,return_inverse=True); Q=Q[u];src=src[u];J=inv.reshape(-1,3); area=np.linalg.norm(np.cross(Q[J[:,1]]-Q[J[:,0]],Q[J[:,2]]-Q[J[:,0]]),axis=1).sum()/2
        if area<(3e-5 if len(J)>3 else 1.2e-4): return
        global O
        q0,j0,s0=Q,J,src; sx=np.sign(Q[:,0].mean()) or 1; hide=HD[p]; hide=hide(sx) if callable(hide) else hide; per=lambda l:sum(np.linalg.norm(Q[a]-Q[b]) for a,b in zip(l,l[1:]+l[:1]))
        for _ in range(6):
            Ls=loops(J); O=J.tolist(); big=[l for l in Ls if per(l)>LEN.get(p,.05)]
            if len(big)<2: break
            if p==0 and dep==0: A_=min(big,key=lambda l:Q[l][:,1].mean()); B_=max(big,key=lambda l:Q[l][:,1].mean()-abs(Q[l][:,0].mean())*2)
            else: A_,B_=big[0],sum(big[1:],[])
            if A_ is B_: break
            pt=path(Q,J,A_,B_,hide)
            if not pt or len(pt)<2: break
            Q,J,src=cutpath(Q,J,pt,src)
            if p==0 and dep==0: break
        f=flatten(Q,J,40)
        if f is None and len(J)<4: return
        if (f is None or f[1]>max(0,len(J)*.004) or f[2]<.86) and dep<4 and len(J)>5:
            pcs=halve(j0,q0)
            if len(pcs)>1:
                for m in pcs: work(q0,j0[m],s0,p,dep+1)
                return
        if f is None: print('못 펼침',k,p,len(J)); return
        uv,flip,ra=f; charts.append(dict(k=k,p=p,src=src,I=J,uv=uv,area=area))
        if flip or len(J)>150: print(k,p,'면',len(J),'넓이 %.4f'%area,'뒤집힘',flip,'넓이비 %.2f'%ra,'나눔',dep)
    for q in ids: m=r==q; work(P,I[m],np.arange(len(P)),int(part[m][0]),0)
# 담기: 큰 것부터, 비트맵으로 빈자리를 찾는다
dens={3:1.7,12:1.0,13:1.2,5:1.15,6:1.15,9:1.05,10:.55,11:1.1,8:.95,0:1,1:.95,2:.92,4:.95,7:.95}; G=int(sys.argv[3]) if len(sys.argv)>3 else 384; PAD=1.0
def tight(uv):
    best=None
    for a in np.linspace(0,np.pi/2,31)[:-1]:
        c,s=np.cos(a),np.sin(a); q=uv@np.array([[c,s],[-s,c]]); w=np.ptp(q,0); 
        if best is None or w[0]*w[1]<best[0]: best=(w[0]*w[1],q-q.min(0),w)
    q,w=best[1],best[2]
    if w[0]<w[1]: q=np.stack([w[1]-q[:,1],q[:,0]],1)
    return q
for c in charts: c['q']=tight(c['uv']*dens.get(c['p'],1))
charts.sort(key=lambda c:-np.ptp(c['q'],0).max()*1.0-np.ptp(c['q'],0).min()*.6)
def mask(q,I,s,rot,fl=False):
    q=q*s; 
    for _ in range(rot): q=np.stack([-q[:,1],q[:,0]],1)
    q=q-q.min(0); w=np.ceil(q.max(0)+2*PAD+1).astype(int); m=np.zeros((w[1],w[0]),np.uint8)
    for t in I: cv2.fillConvexPoly(m,np.round((q[t]+PAD)*16).astype(np.int32),1,cv2.LINE_8,4)
    return cv2.dilate(m,cv2.getStructuringElement(cv2.MORPH_ELLIPSE,(3,3))),q
def pack(s):
    occ=np.zeros((G,G),np.uint8); out=[]
    for c in charts:
        best=None
        for rot in range(4):
            m,q=mask(c['q'],c['I'],s,rot); hh,ww=m.shape
            if hh>G or ww>G: continue
            ov=cv2.filter2D(occ.astype(np.float32),cv2.CV_32F,m.astype(np.float32),anchor=(0,0),borderType=cv2.BORDER_CONSTANT)[:G-hh+1,:G-ww+1]; ys,xs=np.nonzero(ov<.5)
            if len(ys):
                sc=ys*1.0+xs*.35+ (hh*.5); i=sc.argmin(); 
                if best is None or sc[i]<best[0]: best=(sc[i],xs[i],ys[i],m,q)
        if best is None: return None
        _,x,y,m,q=best; occ[y:y+m.shape[0],x:x+m.shape[1]]|=m; out.append((q+PAD+[x,y])/G)
    return out,occ.mean()
lo,hi,res=G*.45,G*.85,None
for _ in range(6):
    s=(lo+hi)/2; r=pack(s)
    if r: lo,res=s,r
    else: hi=s
print('조각',len(charts),'크기 %.0f 점/m'%(lo*N/G),'채움 %.0f%%'%(res[1]*100))
# 저장: 위 + 왼다리 + 오른다리(거울)
OP=[];OU=[];OT=[];OS=[];OI=[];n=0; LP={k:np.fromfile(D+f'low_{k}_p.f32',np.float32).reshape(-1,3) for k in 'UL'}
for mir in (0,1):
    for c,uv in zip(charts,res[0]):
        if mir and c['k']!='L': continue
        p=LP[c['k']][c['src']].copy(); I=c['I']
        if mir: p[:,0]*=-1; I=I[:,::-1]
        OP.append(p);OU.append(uv);OT.append(np.full(len(p),c['p']));OS.append(np.full(len(p),0 if c['k']=='U' else 2 if mir else 1));OI.append(I+n);n+=len(p)
    if not mir: nI=sum(len(i) for i in OI)*3
np.concatenate(OP).astype(np.float32).tofile(D+'f_p.f32');np.concatenate(OU).astype(np.float32).tofile(D+'f_uv.f32');np.concatenate(OT).astype(np.uint8).tofile(D+'f_t.u8');np.concatenate(OS).astype(np.uint8).tofile(D+'f_sd.u8');np.concatenate(OI).astype(np.uint32).tofile(D+'f_i.u32');json.dump(dict(nI=int(nI)),open(D+'f.json','w')); print('꼭짓점',n,'면',sum(len(i) for i in OI))
