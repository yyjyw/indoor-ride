# 자전거 조립: bikeT(차체·핸들·크랭크) + wheels(바퀴) + 직접 만든 체인·변속기·카세트·물통·페달·라이트 → bike.npz (조각마다 P,I,부위,뼈,목표 삼각형 수)
import sys,numpy as np
R=sys.argv[1]; import os; sys.path.insert(0,os.path.dirname(os.path.abspath(__file__))); import glb
LT,_=glb.load(R+'/ob/bikeT/bikeT.glb'); LW,_=glb.load(R+'/ob/wheels/wheels.glb'); PC=[]
RAX=(-.4866,.3419); FAX=(.4863,.3418); BB=(-.0924,.2722); CR=.1697; TH0=-np.arctan2(.7735-.6345,.163+.2165)
FR,ST,FW,RW,CK,PR,PL=range(7)
def weld(p,i):
    key=np.round(p*4e4).astype(np.int64); u,ix,inv=np.unique(key,axis=0,return_index=True,return_inverse=True); p=p[ix]; i=inv.reshape(-1)[i]; return p,i[(i[:,0]!=i[:,1])&(i[:,1]!=i[:,2])&(i[:,2]!=i[:,0])]
def put(nm,p,i,part,bone,tri,w=1): p,i=weld(np.asarray(p,float),np.asarray(i).reshape(-1,3)); PC.append(dict(nm=nm,P=p,I=i,part=part,bone=bone,tri=tri,w=w))
gt=lambda p:np.stack([.42*p[:,2],.42*(p[:,1]+.0135),-.42*(p[:,0]-.0035)],1)
def T(names,part,bone,tri,fn=None,sel=None):
    P=[];I=[];n=0
    for m in LT:
        if any(m['name'].startswith(q+'_') for q in names):
            p=gt(m['pos'].astype(float)); i=np.asarray(m['idx']).reshape(-1,3); 
            if fn: p=fn(p)
            if sel is not None: i=i[sel(p[i].mean(1))]
            P.append(p);I.append(i+n);n+=len(p)
    put('+'.join(names)[:30],np.concatenate(P),np.concatenate(I),part,bone,tri)
# ---- 도형 만들기
def V(x,f,y): return np.array([x,y,-f],float)
def tube(pts,rad,n=8,flat=1.,caps=True,side=None):      # pts 를 따라가는 대롱. rad 는 수나 목록, flat = 옆/위 비율
    pts=np.array(pts,float); m=len(pts); rad=np.broadcast_to(rad,(m,)); d=np.gradient(pts,axis=0); d/=np.linalg.norm(d,axis=1)[:,None]; sd=np.array([1.,0,0]) if side is None else np.array(side,float); P=[];I=[]
    for k in range(m):
        a=sd-d[k]*(sd@d[k]); a/=np.linalg.norm(a); b=np.cross(d[k],a)
        for j in range(n): t=j/n*2*np.pi; P.append(pts[k]+a*np.cos(t)*rad[k]*flat+b*np.sin(t)*rad[k])
    for k in range(m-1):
        for j in range(n): q=k*n+j;r=k*n+(j+1)%n; I+=[(q,r,r+n),(q,r+n,q+n)]
    if caps:
        for k,s in ((0,-1),(m-1,1)):
            c=len(P); P.append(pts[k])
            for j in range(n): q=k*n+j;r=k*n+(j+1)%n; I.append((c,r,q) if s<0 else (c,q,r))
    return np.array(P),np.array(I)
def lathe(prof,n,org,ax,ux):      # prof: (높이, 반지름) 목록
    ax=np.array(ax,float);ax/=np.linalg.norm(ax);ux=np.array(ux,float);ux-=ax*(ux@ax);ux/=np.linalg.norm(ux);vx=np.cross(ax,ux);P=[];I=[]
    for h,r in prof:
        for j in range(n): t=j/n*2*np.pi; P.append(np.array(org)+ax*h+(ux*np.cos(t)+vx*np.sin(t))*r)
    for k in range(len(prof)-1):
        for j in range(n): q=k*n+j;s=k*n+(j+1)%n; I+=[(q,s,s+n),(q,s+n,q+n)]
    return np.array(P),np.array(I)
def box(c,hx,hy,hz,rot=0,bev=.25):      # 모서리를 조금 깎은 상자. rot = 앞뒤로 기울기(라디안)
    P=[];q=[(-1,-1),(1,-1),(1,1),(-1,1)]
    prof=[(-1,1-bev),(-1+bev,1),(1-bev,1),(1,1-bev)]
    for h,s in prof:
        for a,b in q: P.append((a*s*hx,h*hy,b*s*hz))
    P=np.array(P); I=[]
    for k in range(3):
        for j in range(4): a=k*4+j;b=k*4+(j+1)%4; I+=[(a,a+4,b+4),(a,b+4,b)]
    I+=[(0,1,2),(0,2,3),(12,14,13),(12,15,14)]; c_,s_=np.cos(rot),np.sin(rot); P=np.stack([P[:,0],P[:,1]*c_-P[:,2]*s_,P[:,1]*s_+P[:,2]*c_],1); return P+np.array(c),np.array(I)
# ---- 차체
T(['1_orange.metal','1_rama','Circle.022_rama'],18,FR,2300)
T(['Circle.050_rama'],20,FR,60)
T(['1_seat.plastic'],20,FR,60)
up=lambda p:p+[0,.012,0]
T(['Plane.008_metal.black'],20,FR,220,lambda p:p+np.stack([0*p[:,0],.012*np.clip((p[:,1]-.75)/.1,0,1),0*p[:,0]],1))
T(['Plane.001_seat.skin','Plane.001_wheel.orange'],22,FR,620,up); T(['Plane.004_seat.plastic'],20,FR,200,up); T(['NurbsPath_metal.black','NurbsPath.002_metal.black'],25,FR,180,up); T(['Circle.037_metal.black','Circle.038_metal.black'],20,FR,40,up)
T(['Circle.035_metal.black'],20,FR,300); T(['Circle.035_metal.silver'],25,FR,130)
# ---- 앞(조향)
T(['Circle.004_rama'],18,ST,560); T(['Circle.003_rama'],20,ST,50); T(['Circle.007_metal.black'],20,ST,420); T(['Circle_metal.black','Circle.011_seat.plastic'],20,ST,180); T(['Circle.012_seat.skin'],21,ST,1150); T(['Circle.013_seat.skin','Circle.017_seat.skin'],21,ST,520); T(['Circle.014_metal.black','Circle.015_metal.silver2'],20,ST,130); T(['Circle.016_Blue'],20,ST,240)
T(['Circle.008_metal.black'],20,ST,300); T(['Circle.008_metal.silver'],25,ST,130)
T(['NurbsPath.010_seat.skin'],20,ST,110)
# ---- 구동계
T(['Plane.006_metal.silver2'],29,CK,900); T(['Circle.039_metal.black','Circle.026_metal.black'],20,CK,620); T(['Circle.040_metal.black','Circle.041_metal.black','Circle.042_metal.black','Circle.043_metal.black','Circle.044_metal.black'],25,CK,90)
P=[];I=[];n=0
for k,(rr,x) in enumerate(zip(np.linspace(.0555,.0235,9),np.linspace(.0262,.0462,9))):      # 카세트
    p,i=lathe([(-.0009,rr*.72),(-.0009,rr),(.0009,rr),(.0009,rr*.72)],22,V(x,*RAX),(1,0,0),(0,1,0)); P.append(p);I.append(i+n);n+=len(p)
p,i=lathe([(0,.020),(.022,.0195),(.0225,.008),(.026,.008),(.026,.0001)],12,V(.026,*RAX),(1,0,0),(0,1,0)); P.append(p);I.append(i+n); put('cassette',np.concatenate(P),np.concatenate(I),25,RW,0)
UPp=(RAX[0]+.006,RAX[1]-.072); LOp=(RAX[0]+.040,RAX[1]-.128); CIR=[(BB,.1035,.0418,1),(RAX,.0365,.0375,1),(UPp,.0215,.0375,-1),(LOp,.0215,.0375,1)]
def belt():
    seg=[];N=len(CIR); tn=[]
    for k in range(N):      # k → k+1 공통 접선 (f,y 평면). 부호 1 = 체인이 시계 반대 방향으로 감는다
        (c1,r1,x1,s1),(c2,r2,x2,s2)=CIR[k],CIR[(k+1)%N]; c1=np.array(c1);c2=np.array(c2); d=c2-c1; L=np.hypot(*d); d/=L; nrm=np.array([-d[1],d[0]]); q=(s1*r1-s2*r2)/L; h=np.sqrt(max(0,1-q*q)); u=d*q-nrm*h; tn.append((c1+u*s1*r1,c2+u*s2*r2,x1,x2))
    pts=[]
    for k in range(N):
        (c,r,x,s)=CIR[k]; a=tn[k-1][1]-np.array(c);b=tn[k][0]-np.array(c); t0=np.arctan2(a[1],a[0]);t1=np.arctan2(b[1],b[0]); dt=(t1-t0)
        while s>0 and dt<0: dt+=2*np.pi
        while s<0 and dt>0: dt-=2*np.pi
        if abs(dt)>1.9*np.pi: dt=0
        m=max(2,int(abs(dt)*r/.012)+1)
        for j in range(m+1): t=t0+dt*j/m; pts.append((x,c[0]+r*np.cos(t),c[1]+r*np.sin(t)))
        A,B,x1,x2=tn[k]; 
        for j in range(1,8): w=j/8; pts.append((x1+(x2-x1)*w,A[0]+(B[0]-A[0])*w,A[1]+(B[1]-A[1])*w))
    return np.array(pts)
b=belt(); print('체인 길이 %.3f'%np.linalg.norm(np.diff(np.concatenate([b,b[:1]]),axis=0),axis=1).sum(),len(b)); P=[];I=[];m=len(b)
for k in range(m):
    d=b[(k+1)%m]-b[k-1]; d/=np.linalg.norm(d); nr=np.array([0,-d[2],d[1]]); nr/=np.linalg.norm(nr)
    for a,h in ((-1,-1),(1,-1),(1,1),(-1,1)): q=b[k]+np.array([a*.0033,0,0])+nr*h*.0041; P.append(V(*q))
for k in range(m):
    for j in range(4): q=k*4+j;r=k*4+(j+1)%4;q2=((k+1)%m)*4+j;r2=((k+1)%m)*4+(j+1)%4; I+=[(q,r,r2),(q,r2,q2)]
put('chain',P,I,29,FR,0)
P=[];I=[];n=0
def add(q):
    global n; P.append(q[0]);I.append(q[1]+n);n+=len(q[0])
for c in (UPp,LOp): add(lathe([(-.0035,.004),(-.0035,.0205),(.0035,.0205),(.0035,.004)],12,V(.0375,*c),(1,0,0),(0,1,0)))
for x in (.0315,.0445): add(tube([V(x,UPp[0]-.004,UPp[1]+.012),V(x,UPp[0],UPp[1]),V(x,(UPp[0]+LOp[0])/2-.004,(UPp[1]+LOp[1])/2),V(x,*LOp),V(x,LOp[0]+.004,LOp[1]-.013)],[.006,.015,.010,.016,.006],8,.14))
add(tube([V(.050,RAX[0]-.004,RAX[1]-.022),V(.058,RAX[0]-.016,RAX[1]-.042),V(.060,RAX[0]-.010,RAX[1]-.066),V(.050,UPp[0]+.004,UPp[1]-.002)],[.009,.013,.015,.010],8,.75)); add(tube([V(.052,RAX[0]+.006,RAX[1]-.036),V(.058,RAX[0]+.030,RAX[1]-.052),V(.050,UPp[0]+.03,UPp[1]+.004)],[.006,.009,.006],6))
put('derail',np.concatenate(P),np.concatenate(I),20,FR,0)
# ---- 바퀴
s=.34/2.105
def W(name,part,bone,ax,cx,tri,sel=None):
    for m in LW:
        if m['name'].split('/')[0]==name:
            p=m['pos'].astype(float); i=np.asarray(m['idx']).reshape(-1,3); q=np.stack([s*p[:,1],s*p[:,2]+ax[1],s*(p[:,0]-cx)-ax[0]],1); r=np.hypot(p[:,0]-cx,p[:,2])*s
            if sel: i=i[sel(r[i].mean(1),r[i])]
            put(name,q,i,part,bone,tri)
for nm,bone,ax,cx in (('Front Wheel',FW,FAX,2.25),('Rear Wheel',RW,RAX,-2.243)):
    W(nm+'_0',23,bone,ax,cx,0,lambda m,r:m>.300); W(nm+'_0',30,bone,ax,cx,0,lambda m,r:m<=.300); W(nm+'_1',24,bone,ax,cx,0)
# ---- 페달(클릿), 물통, 라이트, 속도계
for sg,bone in ((1,PR),(-1,PL)):
    c=np.array(BB)+sg*CR*np.array([np.cos(TH0),-np.sin(TH0)]); P=[];I=[];n=0; add(lathe([(-.034,.0001),(-.034,.0065),(-.008,.0075),(.022,.0065),(.022,.0001)],8,V(sg*.106,*c),(1,0,0),(0,1,0))); add(box(V(sg*.118,c[0]+.004,c[1]+.002),.030,.0075,.034)); put('pedal',np.concatenate(P),np.concatenate(I),31,bone,0)
d0=np.array([.045,.395]);d1=np.array([.165,.545]); da=(d1-d0)/np.linalg.norm(d1-d0); dn=np.array([-da[1],da[0]])
o=d0+dn*.052; put('bottle',*lathe([(0,.0001),(0,.031),(.006,.0355),(.118,.0365),(.128,.033),(.136,.0365),(.150,.0365),(.158,.031),(.168,.019),(.172,.0135),(.186,.0135),(.190,.008),(.190,.0001)],14,V(0,*o),(0,da[1],-da[0]),(1,0,0)),26,FR,0)
P=[];I=[];n=0
for x in (-1,1): add(tube([V(x*.012,*(o+dn*-.036+da*.01)),V(x*.036,*(o+dn*-.012+da*-.002)),V(x*.040,*(o+dn*.004+da*.045)),V(x*.036,*(o+dn*.016+da*.085)),V(x*.012,*(o+dn*-.036+da*.10))],.0032,5))
add(tube([V(0,*(o+dn*-.039+da*.0)),V(0,*(o+dn*-.039+da*.115))],[.008,.008],6,1.4)); add(tube([V(0,*(o+dn*-.036+da*-.006)),V(0,*(o+da*-.006)),V(0,*(o+dn*.03+da*-.004))],.004,5,2.)); put('cage',np.concatenate(P),np.concatenate(I),20,FR,0)
put('comp',*box(V(0,.425,.897),.0255,.0075,.040,-.12,.3),32,ST,0)
put('lampF',*box(V(.0,.432,.846),.014,.013,.022,0,.35),27,ST,0)
put('lampR',*box(V(.0,-.272,.862),.0125,.021,.0095,-.28,.35),28,FR,0)
put('bag',*box(V(0,-.375,.925),.030,.030,.060,.10,.4),33,FR,0)
np.savez(R+'/rd/bike.npz',n=len(PC),**{f'{k}{i}':v[k] for i,v in enumerate(PC) for k in ('P','I')},meta=np.array([(v['part'],v['bone'],v['tri']) for v in PC]),names=np.array([v['nm'] for v in PC])); print(sum(len(v['I']) for v in PC),'→ 목표',sum(min(v['tri'],len(v['I'])) or len(v['I']) for v in PC)); [print(k,v['nm'].ljust(32),v['part'],v['bone'],len(v['I']),v['tri'],v['P'].min(0).round(3),v['P'].max(0).round(3)) for k,v in enumerate(PC)]
