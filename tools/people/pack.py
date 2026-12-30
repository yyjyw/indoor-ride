# 줄인 사람 모형 12명 → assets/people/crowd.json · crowd.bin · crowd.webp
#   python -I -X utf8 pack.py <rbx 폴더> <나갈 폴더> [미리보기.jpg]
import sys,json,numpy as np,cv2
from PIL import Image,ImageDraw,ImageFilter
D,O=sys.argv[1],sys.argv[2]
# 이름, 성별, 윗옷을 물들일 수 있나(옷 색의 기준 밝기는 재서 정한다), 뛰는 사람, 아이
P=[('Female_Adult_03','f',1,0,0),('Male_Adult_01','m',1,0,0),('Female_Adult_05','f',0,0,0),('Male_Adult_10','m',1,0,0),('Female_Adult_12','f',0,0,0),('Male_Adult_05','m',0,0,0),('Female_Adult_08','f',1,0,0),('Male_Adult_09','m',0,0,0),('Male_Child_01','m',1,0,1),('Female_Child_01','f',1,0,1),('Sports_Female_02','f',1,1,0),('Sports_Male_04','m',1,1,0)]
CW,CH,COL=512,768,4; W,H=CW*COL,CH*((len(P)+COL-1)//COL); atlas=Image.new('RGBA',(W,H),(90,80,70,255)); NB=23; lods=3; TRI=[0]*lods
lin=lambda c:np.where(c<=.04045,c/12.92,((c+.055)/1.055)**2.4)
def fill(a,m):      # 안 쓰는 곳을 가장 가까운 쓰는 색으로 채운다(멀리서 검은 테가 비치지 않게)
    d,lb=cv2.distanceTransformWithLabels((~m).astype(np.uint8),cv2.DIST_L2,5,labelType=cv2.DIST_LABEL_PIXEL); ys,xs=np.nonzero(m); lut=np.zeros((lb.max()+1,2),int); lut[lb[ys,xs]]=np.stack([ys,xs],1); q=lut[lb]; return a[q[...,0],q[...,1]]
G=[]; allv=[]; alli=[[] for _ in range(lods)]; vbase=0
for pi,(n,g,ti,run,kid) in enumerate(P):
    J=json.load(open(f'{D}/out/{n}.json',encoding='utf-8')); b=np.fromfile(f'{D}/out/{n}.bin',np.uint8); nv=J['nv']; o=0
    def take(c,t=np.float32):
        global o
        a=np.frombuffer(b[o:o+c*4].tobytes(),t); o+=c*4; return a
    pos=take(nv*3).reshape(-1,3); nor=take(nv*3).reshape(-1,3); uv=take(nv*2).reshape(-1,2); bi=take(nv*4).reshape(-1,4).astype(int); bw=take(nv*4).reshape(-1,4); mt=take(nv).astype(int); idx=[take(t*3,np.uint32).reshape(-1,3) for t in J['tri']]
    uv=np.clip(uv,0,1); T={}
    for k,nm in enumerate(['body','head','opacity']):
        try: im=Image.open(f'{D}/tex/{n}_{nm}.png')
        except FileNotFoundError: continue
        a=np.asarray(im.convert('RGBA')).astype(np.float32)/255; S=a.shape[0]
        if k<2:
            if n=='Female_Child_01' and k==1:      # 노란 머리 → 짙은 갈색
                m=Image.new('L',(900,900)); dr=ImageDraw.Draw(m); dr.polygon([(0,0),(900,0),(900,372),(850,372),(790,345),(735,290),(700,262),(655,262),(620,205),(565,140),(505,104),(440,98),(400,118),(340,168),(292,235),(240,262),(196,268),(165,300),(110,345),(50,372),(0,372)],fill=255); dr.polygon([(500,590),(900,560),(900,900),(800,870),(735,745),(660,790),(640,822),(500,822)],fill=255)
                m=np.asarray(m.filter(ImageFilter.GaussianBlur(9)).resize((S,S)))[...,None]/255.; l=a[...,:3].mean(2,keepdims=True); hair=np.clip((l-.30)*.62+.10,.03,1)*np.array([1.06,.90,.80]); pink=(a[...,0:1]-a[...,1:2]>.06)&(a[...,2:3]-a[...,1:2]>-.02); m=m*(1-pink); a[...,:3]=a[...,:3]*(1-m)+hair*m
            if n=='Male_Adult_10':      # 지나치게 노란 살빛
                sk=(a[...,0]-a[...,2]>.22)&(a[...,1]>a[...,2]+.08); l=a[...,:3].copy(); l[...,2]=l[...,2]*.55+l[...,1]*.40; l[...,0]*=.97; a[...,:3]=np.where(sk[...,None],l,a[...,:3])
            if k==0 and n in('Female_Child_01','Female_Adult_03'):      # 형광빛 분홍·보라를 실제 천 빛깔로
                l=(a[...,:3]@np.array([.30,.45,.25]))[...,None]; mg=np.clip((np.minimum(a[...,0:1],a[...,2:3])-a[...,1:2]-.12)*5,0,1); t=l*np.array([1.62,.62,.98]) if n=='Female_Child_01' else l*np.array([1.18,.66,1.42]); a[...,:3]=a[...,:3]*(1-mg)+(a[...,:3]*.22+t*.78)*mg
            m=np.zeros((S,S),np.uint8); src=idx[0][mt[idx[0][:,0]]==k]; q=np.stack([uv[:,0]*S,(1-uv[:,1])*S],1)
            cv2.fillPoly(m,[q[t].astype(np.int32) for t in src],1); m=cv2.dilate(m,np.ones((3,3),np.uint8))>0; a[...,:3]=fill(a[...,:3],m); a[...,3]=1
        else: a[...,:3]=fill(a[...,:3],a[...,3]>.35)
        T[k]=a; z=(CW,CW) if k==0 else (256,256); im=Image.fromarray((np.clip(a,0,1)*255+.5).astype(np.uint8),'RGBA')
        if k==2: c=im.convert('RGB').resize(z,Image.LANCZOS); al=im.getchannel('A').resize(z,Image.BOX); im=c.convert('RGBA'); im.putalpha(al)
        else: im=im.resize(z,Image.LANCZOS)
        ox,oy=(pi%COL)*CW+(256 if k==2 else 0),(pi//COL)*CH+(0 if k==0 else CW); atlas.paste(im,(ox,oy))
    ox=(pi%COL)*CW+np.where(mt==2,256,0); oy=(pi//COL)*CH+np.where(mt==0,0,CW); w=np.where(mt==0,CW,256); U=(ox+1+uv[:,0]*(w-2))/W; V=(oy+1+(1-uv[:,1])*(w-2))/H
    # 물들일 윗옷: 몸통과 팔의 뼈에 붙은, 살빛이 아닌 곳
    f=np.zeros(nv); hd=(bi[:,0]==10)|(bi[:,0]==14); S=T[0].shape[0]; px=np.clip((uv[:,0]*S).astype(int),0,S-1); py=np.clip(((1-uv[:,1])*S).astype(int),0,S-1); sm=cv2.blur(T[0][...,:3],(9,9)); c=sm[py,px]; ch=c/np.maximum(.05,c.sum(1,keepdims=True)); hm=(mt==0)&hd; sk=np.median(ch[hm],0); ls=np.median(c[hm].mean(1)); isk=(np.abs(ch-sk).sum(1)<.075)&(c.mean(1)>ls*.55)
    up=np.isin(bi[:,0],[1,2,3,4,5,7,8,9,11,12,13]); hip=J['bones'][0]['t'][1]; ptop=pos[:,1]>hip*{'Sports_Female_02':1.10}.get(n,1.0); torso=np.isin(bi[:,0],[1,2])
    ref=np.median(ch[(mt==0)&np.isin(bi[:,0],[3,4])&~isk],0); same=np.abs(ch-ref).sum(1)<.16      # 가슴의 옷과 같은 빛깔만(바지·허리띠는 뺀다)
    if ti: f[(mt==0)&up&~isk&~hd&(~torso|ptop|(same&(n!='Sports_Female_02')))&(same|(n=='Male_Adult_01'))]=1
    L=lin(c)@np.array([.2126,.7152,.0722]); mean=float(np.median(L[f>0])) if f.any() else 0; nf=int(f.sum())
    if n=='Female_Child_01': mean=max(mean,.2)
    if ti:
        I=idx[0][mt[idx[0][:,0]]==0]; q=np.stack([uv[:,0]*S,(1-uv[:,1])*S],1); fs=f[I].sum(1); ma=np.zeros((S,S),np.uint8); mx=np.zeros((S,S),np.uint8); ot=np.zeros((S,S),np.uint8)
        cv2.fillPoly(ot,[q[t].astype(np.int32) for t in I[fs==0]],1); cv2.fillPoly(ma,[q[t].astype(np.int32) for t in I[fs==3]],1); cv2.fillPoly(mx,[q[t].astype(np.int32) for t in I[(fs>0)&(fs<3)]],1)
        near=cv2.dilate(mx,np.ones((61,61),np.uint8))>0; im=T[0][...,:3]; ls2=im.mean(2)
        def ref2(sel):      # 대표 색 몇 가지(무늬 있는 옷·바지)
            v=im[sel].astype(np.float32); v=v[np.random.RandomState(1).randint(0,len(v),min(len(v),4000))]; _,_,ce=cv2.kmeans(v,4,None,(3,20,.001),3,cv2.KMEANS_PP_CENTERS); return ce
        A1=ref2((ma>0)); B1=ref2((ot>0)&near&(ma==0)); dist=lambda ce:np.min([np.abs(im-c).sum(2) for c in ce],0); own=(mx>0)&(ma==0)&(dist(A1)*(1.6 if n=='Sports_Female_02' else 1.15)<dist(B1)); M2=((ma>0)|own).astype(np.uint8); M2=cv2.medianBlur(M2,7); M2=cv2.dilate(M2,np.ones((5,5),np.uint8))*(1-((ot>0)&(ma==0)&(mx==0)).astype(np.uint8)); al=Image.fromarray((255-M2*127).astype(np.uint8)).resize((CW,CW),Image.BOX); ox0,oy0=(pi%COL)*CW,(pi//COL)*CH; atlas.paste(Image.merge('RGBA',(*atlas.crop((ox0,oy0,ox0+CW,oy0+CW)).convert('RGB').split(),al)),(ox0,oy0))
        L2=lin(im[M2>0])@np.array([.2126,.7152,.0722]); f[:]=(mt==0)
    print(n,'정점',nv,'윗옷',int(f.sum()),'밝기 %.3f'%mean,'키 %.2f'%pos[:,1].max(),[len(i) for i in idx])
    inv=np.array([np.linalg.inv(np.array(x['m']).reshape(4,4).T) for x in J['bones']]); inv[:,:3,3]*=.01; bt=np.array([x['t'] for x in J['bones']]); assert np.allclose(np.linalg.norm(inv[:,:3,0],axis=1),1,atol=1e-3)
    e={'n':n,'g':g,'run':run,'kid':kid,'tint':round(mean,4),'h':round(float(pos[:,1].max()),3),'hip':round(hip,4),'bt':np.round(bt,5).tolist(),'inv':np.round(inv[:,:3,:].reshape(-1),5).tolist(),'o':[]}
    for l,I in enumerate(idx):
        u=np.unique(I); mp=np.full(nv,-1); mp[u]=np.arange(len(u)); I2=mp[I]+0
        ww=bw[u].copy(); bb=bi[u].copy(); 
        if l==2: ww[:,2:]=0
        if l==1: ww[:,3]=0
        ww/=ww.sum(1,keepdims=True); q=np.round(ww*255).astype(int); q[:,0]+=255-q.sum(1)
        A=np.zeros((len(u),12),np.uint16); A[:,:3]=np.round((pos[u]/2+np.array([.5,0,.5]))*65535).clip(0,65535); assert pos[u][:,1].max()<2 and np.abs(pos[u][:,[0,2]]).max()<1; nn=np.round((nor[u]*.5+.5)*255).astype(int).clip(0,255); A[:,3]=nn[:,0]|nn[:,1]<<8; A[:,4]=np.round(U[u]*65535); A[:,5]=np.round(V[u]*65535); A[:,6]=nn[:,2]|(np.round(f[u]*255).astype(int)<<8); A[:,7]=0; bb=np.maximum(bb-1,0)      # 뼈 0(뿌리)은 골반과 같다
        A[:,8]=bb[:,0]|bb[:,1]<<8; A[:,9]=bb[:,2]|bb[:,3]<<8; A[:,10]=q[:,0]|q[:,1]<<8; A[:,11]=q[:,2]|q[:,3]<<8
        e['o'].append(vbase); vbase+=len(u); allv.append(A); alli[l].append(I2.reshape(-1).astype(np.uint16)); TRI[l]=max(TRI[l],len(I2))
    G.append(e)
# 색인: 단계마다 [사람][삼각형×3]. 모자란 만큼은 넓이 없는 삼각형으로
ix=[]; io=[]; k=0
for l in range(lods):
    io.append(k)
    for a in alli[l]: z=np.zeros(TRI[l]*3,np.uint16); z[:len(a)]=a; z[len(a):]=a[-1]; ix.append(z); k+=len(z)
ix=np.concatenate(ix); vv=np.concatenate(allv); an=np.fromfile(f'{D}/out/anim.bin',np.int16); AJ=json.load(open(f'{D}/out/anim.json'))
buf=vv.tobytes()+ix.tobytes(); buf+=b'\0'*(-len(buf)%4); ao=len(buf); buf+=an.tobytes()
json.dump({'nv':int(len(vv)),'ni':int(len(ix)),'tri':TRI,'io':io,'ao':ao,'rows':AJ['rows'],'nb':NB,'hip':AJ['hip'],'par':json.load(open(f'{D}/out/{P[0][0]}.json'))['par'],'clips':AJ['clips'],'p':G},open(O+'/crowd.json','w',encoding='utf-8'),separators=(',',':')); open(O+'/crowd.bin','wb').write(buf)
atlas.save(O+'/crowd.webp',quality=84,method=6,exact=True); import os
print(W,H,'정점',len(vv),'색인',len(ix),[ (f,os.path.getsize(O+'/'+f)//1024) for f in ('crowd.json','crowd.bin','crowd.webp')])
if len(sys.argv)>3: bg=Image.new('RGBA',(W,H),(60,70,110,255)); bg.alpha_composite(atlas); bg.convert('RGB').resize((W//2,H//2)).save(sys.argv[3],quality=88)
