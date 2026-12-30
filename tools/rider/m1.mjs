// 고해상도 조각 → 단계별 도형(LOD) + 펼침(UV) + 법선·그늘 굽기.  node mesh.mjs <npm/node_modules> <폴더> <크기>
import fs from 'fs'; import path from 'path'; import {pathToFileURL} from 'url'; import {Worker,isMainThread,parentPort,workerData} from 'worker_threads'; import os from 'os';
const [,,NM,D,SZ='1024',TU='6600',TL='2100']=process.argv, N=+SZ, imp=p=>import(pathToFileURL(path.join(isMainThread?NM:workerData.NM,p)).href);
const THREE=await imp('three/build/three.module.js'), B=await imp('three-mesh-bvh/build/index.module.js');
const rd=(f,T,n)=>(b=>new T(b.buffer.slice(b.byteOffset,b.byteOffset+b.length)))(fs.readFileSync(f));
function bvh(P,I){ const g=new THREE.BufferGeometry(); g.setAttribute('position',new THREE.BufferAttribute(P,3)); g.setIndex(new THREE.BufferAttribute(Uint32Array.from(I),1)); return {g,t:new B.MeshBVH(g,{maxLeafTris:6})}; }
function smoothN(P,I){ const k=new Map(),id=new Uint32Array(P.length/3); let c=0; for(let i=0;i<id.length;i++){ const s=Math.round(P[i*3]*2e5)+','+Math.round(P[i*3+1]*2e5)+','+Math.round(P[i*3+2]*2e5); let v=k.get(s); if(v===undefined) k.set(s,v=c++); id[i]=v; } const A=new Float64Array(c*3);
  for(let t=0;t<I.length;t+=3){ const a=I[t]*3,b=I[t+1]*3,d=I[t+2]*3, x1=P[b]-P[a],y1=P[b+1]-P[a+1],z1=P[b+2]-P[a+2],x2=P[d]-P[a],y2=P[d+1]-P[a+1],z2=P[d+2]-P[a+2], nx=y1*z2-z1*y2,ny=z1*x2-x1*z2,nz=x1*y2-y1*x2, l=Math.hypot(nx,ny,nz)||1;
    for(let q=0;q<3;q++){ const i0=I[t+q]*3,i1=I[t+(q+1)%3]*3,i2=I[t+(q+2)%3]*3, ax=P[i1]-P[i0],ay=P[i1+1]-P[i0+1],az=P[i1+2]-P[i0+2],bx=P[i2]-P[i0],by=P[i2+1]-P[i0+1],bz=P[i2+2]-P[i0+2], w=Math.acos(Math.max(-1,Math.min(1,(ax*bx+ay*by+az*bz)/((Math.hypot(ax,ay,az)*Math.hypot(bx,by,bz))||1))))/l, v=id[I[t+q]]*3; A[v]+=nx*w;A[v+1]+=ny*w;A[v+2]+=nz*w; } }
  const O=new Float32Array(P.length); for(let i=0;i<id.length;i++){ const v=id[i]*3,l=Math.hypot(A[v],A[v+1],A[v+2])||1; O[i*3]=A[v]/l;O[i*3+1]=A[v+1]/l;O[i*3+2]=A[v+2]/l; } return O; }
if(!isMainThread){      // 그늘: 꼭짓점마다 반구로 광선을 쏜다
  const {P,I,NN,i0,i1,K,far}=workerData, h=bvh(P,I), ray=new THREE.Ray(), out=new Float32Array(i1-i0), n=new THREE.Vector3(),t=new THREE.Vector3(),b=new THREE.Vector3();
  for(let i=i0;i<i1;i++){ n.fromArray(NN,i*3); t.set(Math.abs(n.x)>.7?0:1,Math.abs(n.x)>.7?1:0,0).cross(n).normalize(); b.crossVectors(n,t); let s=0; const r0=((i*2654435761)>>>0)/4294967296; for(let k=0;k<K;k++){ const u=(k+.5)/K,a=6.28318*(((k*.61803398875)+r0)%1),r=Math.sqrt(u),z=Math.sqrt(1-u); ray.direction.set(0,0,0).addScaledVector(t,r*Math.cos(a)).addScaledVector(b,r*Math.sin(a)).addScaledVector(n,z); ray.origin.fromArray(P,i*3).addScaledVector(n,.0012); const q=h.t.raycastFirst(ray,THREE.DoubleSide); if(q&&q.distance<far){ const w=1-q.distance/far; s+=w*w>0?Math.pow(w,.6):0; } } out[i-i0]=1-s/K; }
  parentPort.postMessage(out,[out.buffer]);
} else {
  const M=(await imp('meshoptimizer/meshopt_simplifier.js')).MeshoptSimplifier; await M.ready; const {Api}=await imp('xatlasjs/dist/node/api.mjs'), mk=(await imp('xatlasjs/dist/node/xatlas.js')).default;
  const src={}; for(const k of ['U','L']){ const P=rd(D+`/${k}_p.f32`,Float32Array),I=rd(D+`/${k}_i.u32`,Uint32Array),t=rd(D+`/${k}_t.u8`,Uint8Array); src[k]={P,I,t,N:smoothN(P,I)}; }
  // 1) 그늘
  const oc={P:rd(D+'/occ_p.f32',Float32Array),I:rd(D+'/occ_i.u32',Uint32Array)}; const ao=async(k,K,far)=>{ const s=src[k],n=s.P.length/3; let OP=s.P,OI=s.I; if(k==='U'){ OP=new Float32Array(s.P.length+oc.P.length); OP.set(s.P); OP.set(oc.P,s.P.length); OI=new Uint32Array(s.I.length+oc.I.length); OI.set(s.I); oc.I.forEach((v,i)=>OI[s.I.length+i]=v+n); } const W=Math.max(1,Math.min(6,os.cpus().length-2)); const r=await Promise.all([...Array(W)].map((_,w)=>new Promise((ok,no)=>{ const q=new Worker(new URL(import.meta.url),{workerData:{NM,P:OP,I:OI,NN:s.N,i0:Math.floor(n*w/W),i1:Math.floor(n*(w+1)/W),K,far}}); q.on('message',ok); q.on('error',no); }))); s.ao=new Float32Array(n); let o=0; for(const a of r){ s.ao.set(a,o); o+=a.length; } };
  let T0=Date.now(); await ao('U',72,.16); await ao('L',72,.16); console.log('ao',Date.now()-T0,'ms');
  // 2) 줄이기: 부위 경계는 이음매로 남는다
  const imp0={3:2.4,12:.8,13:1.5,5:1.4,6:1.9,9:.9,10:.6,11:1.2,8:.6,0:.5,1:.6,2:.5,4:.5,7:.7};
  const dup=(s)=>{ const m=new Map(),V=[],pt=[],J=new Uint32Array(s.I.length); for(let f=0;f<s.t.length;f++) for(let q=0;q<3;q++){ const v=s.I[f*3+q],k=v*32+s.t[f]; let i=m.get(k); if(i===undefined){ m.set(k,i=V.length); V.push(v); pt.push(s.t[f]); } J[f*3+q]=i; } return {V,pt,J}; };
  const pick=(A,V,c)=>{ const o=new Float32Array(V.length*c); for(let i=0;i<V.length;i++) for(let q=0;q<c;q++) o[i*c+q]=A[V[i]*c+q]; return o; };
  const comp=(J)=>{ const m=new Map(),V=[],K=new Uint32Array(J.length); for(let i=0;i<J.length;i++){ let v=m.get(J[i]); if(v===undefined){ m.set(J[i],v=V.length); V.push(J[i]); } K[i]=v; } return {V,K}; };
  const low={}; for(const [k,tg] of [['U',+TU],['L',+TL]]){ const s=src[k],d=dup(s),P=pick(s.P,d.V,3),Nn=pick(s.N,d.V,3),n=d.V.length,ext=M.getScale(P,3), A=new Float32Array(n*6); for(let i=0;i<n;i++){ const w=imp0[d.pt[i]]||.5; for(let q=0;q<3;q++){ A[i*6+q]=Nn[i*3+q]; A[i*6+3+q]=P[i*3+q]/ext*w; } }
    const [J,e]=M.simplifyWithAttributes(d.J,P,3,A,6,[.045,.045,.045,1,1,1],null,tg*3,1,[]); const c=comp(J); low[k]={P:pick(P,c.V,3),I:c.K,pt:c.V.map(i=>d.pt[i]),vid:c.V.map(i=>d.V[i])}; console.log(k,'tri',J.length/3,'vert',c.V.length,'err(mm)',(e*ext*1000).toFixed(1)); const cn={}; for(let f=0;f<c.K.length;f+=3){ const q=low[k].pt[c.K[f]]; cn[q]=(cn[q]||0)+1; } console.log('  per part',JSON.stringify(cn)); }
  for(const k of ['U','L']){ const s=low[k],w=(f,A)=>fs.writeFileSync(D+'/low_'+k+'_'+f,Buffer.from(A.buffer,A.byteOffset,A.byteLength)); w('p.f32',s.P); w('i.u32',s.I); w('t.u8',Uint8Array.from(s.pt)); w('vid.u32',Uint32Array.from(s.vid)); w('ao.f32',Float32Array.from(s.vid.map(v=>src[k].ao[v]))); fs.writeFileSync(D+'/hi_'+k+'_ao.f32',Buffer.from(src[k].ao.buffer)); }
  process.exit(0);
}
