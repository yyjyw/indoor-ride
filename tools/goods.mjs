// 삼각형 줄이기: node goods.mjs <simplify 모듈> <일감.json> <일감.bin> <결과.bin>     (tools/goods.py 가 부른다)
// 일감: [{ n 꼭짓점 수, m 색인 수, k 속성 수, w 속성마다의 무게, g: [[목표 삼각형 수, 허용 오차, 깃발...]] }]  묶음 파일은 차례로 자리 Float32×3 · 속성 Float32×k · 색인 Uint32
import fs from 'fs'; import { pathToFileURL } from 'url';
const [mod, jf, bf, of] = process.argv.slice(2), { MeshoptSimplifier: S } = await import(pathToFileURL(mod).href); await S.ready;
const J = JSON.parse(fs.readFileSync(jf, 'utf8')), B = fs.readFileSync(bf), b = B.buffer.slice(B.byteOffset, B.byteOffset + B.byteLength); let o = 0; const out = [], head = [];
for (const q of J) { const P = new Float32Array(b, o, q.n * 3); o += P.byteLength; const A = new Float32Array(b, o, q.n * q.k); o += A.byteLength; const I = new Uint32Array(b, o, q.m); o += I.byteLength; const h = [];
  for (const [t, e, ...f] of q.g) { let [r, er] = S.simplifyWithAttributes(I, P, 3, A, q.k, q.w, null, Math.min(q.m, t * 3), e, f); r = new Uint32Array(r); h.push([r.length, er]); out.push(Buffer.from(r.buffer, r.byteOffset, r.byteLength)); } head.push(h); }
fs.writeFileSync(of, Buffer.concat(out)); console.log(JSON.stringify(head));
