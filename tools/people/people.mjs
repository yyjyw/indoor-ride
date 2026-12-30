// 사람 모형을 게임용으로: node people.mjs <node_modules> <rbx 폴더> <나갈 폴더> <삼각형 수 가까이,중간,멀리> 이름 …
// 뼈 80개 → 23개(손가락은 손에, 얼굴 뼈는 머리에 굳힌다), 겹친 꼭짓점을 잇고 단계마다 모양을 줄인다
import fs from 'fs'; import { pathToFileURL } from 'url'; import { boot } from './fb.mjs';
const [nm, D, O, tg, ...N] = process.argv.slice(2); console.warn = () => { }; const { T, load } = await boot(nm); const { MeshoptSimplifier: MS } = await import(pathToFileURL(nm + '/meshoptimizer/meshopt_simplifier.js').href); await MS.ready;
export const B = ['', '_Pelvis', '_Spine', '_Spine1', '_Spine2', '_Neck', '_Head', '_L_Clavicle', '_L_UpperArm', '_L_Forearm', '_L_Hand', '_R_Clavicle', '_R_UpperArm', '_R_Forearm', '_R_Hand', '_L_Thigh', '_L_Calf', '_L_Foot', '_L_Toe0', '_R_Thigh', '_R_Calf', '_R_Foot', '_R_Toe0'].map(x => 'Bip01' + x);
fs.mkdirSync(O, { recursive: true });
for (const name of N) {
  const o = load(`${D}/fbx/${name}.fbx`); o.updateMatrixWorld(true); let m, bone = {}; o.traverse(q => { if (q.isSkinnedMesh) m = q; if (q.isBone || /^Bip0/.test(q.name)) bone[q.name] = q; }); { const pre = Object.keys(bone).find(k => /_Pelvis$/.test(k)).slice(0, -7); if (pre !== 'Bip01') { if (process.env.V) console.log(name, '뼈 이름', pre); for (const k of Object.keys(bone)) if (k.startsWith(pre)) { const q = bone[k]; q.name = 'Bip01' + k.slice(pre.length); bone[q.name] = q; } } } const sk = m.skeleton, g = m.geometry, mats = [].concat(m.material);
  const own = b => { while (b && !B.includes(b.name)) b = b.parent; return b ? B.indexOf(b.name) : 0; }, red = sk.bones.map(own), par = B.map((n, i) => i ? own(bone[n].parent) : -1);
  if (process.env.V) console.log(name, 'parents', par.join(','), 'missing', B.filter(n => !bone[n]).join(','));
  // 손가락을 굽힌 자세: 손뼉 치는 동작의 한 장면에서 손에 대한 손가락의 자세를 가져온다
  const f = /^Male|Sports_Male/.test(name) ? 'm' : 'f', an = load(`${D}/anim/${f}_claphands_02.max.fbx`), mx = new T.AnimationMixer(an); mx.clipAction(an.animations[0]).play(); mx.setTime(an.animations[0].duration * 0.4); const ab = {}; an.traverse(q => { ab[q.name] = q; });
  const rest = B.map(n => bone[n].matrixWorld.clone()), mw = m.matrixWorld.clone();      // 쉬는 자세의 뼈 자리
  const S0 = sk.bones.map((b, i) => new T.Matrix4().multiplyMatrices(b.matrixWorld, sk.boneInverses[i]).multiply(m.bindMatrix));
  for (const n in bone) if (/Finger/.test(n) && ab[n]) bone[n].quaternion.slerp(ab[n].quaternion, 0.85); o.updateMatrixWorld(true);
  const S1 = sk.bones.map((b, i) => /Finger/.test(b.name) ? new T.Matrix4().multiplyMatrices(b.matrixWorld, sk.boneInverses[i]).multiply(m.bindMatrix) : S0[i]);
  const P = g.attributes.position, NO = g.attributes.normal, UV = g.attributes.uv, SI = g.attributes.skinIndex, SW = g.attributes.skinWeight, n = P.count, mt = new Uint8Array(n); for (const q of g.groups) { const nmz = mats[q.materialIndex].name, k = /opacity/.test(nmz) ? 2 : /head/.test(nmz) ? 1 : 0; mt.fill(k, q.start, q.start + q.count); }
  // 꼭짓점 하나씩: 자리·법선(쉬는 자세), 줄인 뼈의 무게
  const key = new Map(), idx = new Uint32Array(n), vp = [], vn = [], vu = [], vb = [], vw = [], vm = [], v = new T.Vector3(), q = new T.Vector3(), a = new T.Vector3(), nn = new T.Matrix3();
  let ur = [9, -9, 9, -9];
  for (let i = 0; i < n; i++) {
    v.fromBufferAttribute(P, i); a.set(0, 0, 0); const no = new T.Vector3(), w = {}; let ws = 0;
    for (let k = 0; k < 4; k++) { const s = SW.getComponent(i, k); if (s <= 0) continue; const b = SI.getComponent(i, k), M = S1[b]; a.addScaledVector(q.copy(v).applyMatrix4(M), s); no.addScaledVector(q.fromBufferAttribute(NO, i).applyMatrix3(nn.setFromMatrix4(M)).normalize(), s); w[red[b]] = (w[red[b]] || 0) + s; ws += s; }
    a.multiplyScalar(0.01 / ws); no.normalize(); const e = Object.entries(w).sort((x, y) => y[1] - x[1]).slice(0, 4), es = e.reduce((s, x) => s + x[1], 0), u = UV.getX(i), t = UV.getY(i); ur = [Math.min(ur[0], u), Math.max(ur[1], u), Math.min(ur[2], t), Math.max(ur[3], t)];
    const K = [a.x, a.y, a.z].map(x => Math.round(x * 2e4)).join() + '|' + Math.round(u * 8192) + ',' + Math.round(t * 8192) + '|' + mt[i] + '|' + [no.x, no.y, no.z].map(x => Math.round(x * 6)).join(); let j = key.get(K);
    if (j === undefined) { j = vp.length / 3; key.set(K, j); vp.push(a.x, a.y, a.z); vn.push(no.x, no.y, no.z); vu.push(u, t); vm.push(mt[i]); for (let k = 0; k < 4; k++) { vb.push(e[k] ? +e[k][0] : 0); vw.push(e[k] ? e[k][1] / es : 0); } } idx[i] = j;
  }
  const nv = vp.length / 3, pos = new Float32Array(vp), hc = idx.slice(); let lod = [], cur = hc;
  // 같은 자리·같은 그림 자리의 꼭짓점을 잇는다(법선만 다른 이음매는 없앤다)
  { const k2 = new Map(), to = new Uint32Array(nv); for (let j = 0; j < nv; j++) { const K = [0, 1, 2].map(k => Math.round(vp[j * 3 + k] * 2e4)).join() + '|' + Math.round(vu[j * 2] * 8192) + ',' + Math.round(vu[j * 2 + 1] * 8192) + '|' + vm[j]; const h = k2.get(K); if (h === undefined) { k2.set(K, j); to[j] = j; } else { to[j] = h; for (let k = 0; k < 3; k++) vn[h * 3 + k] += vn[j * 3 + k]; } } for (let j = 0; j < nv; j++) { const l = Math.hypot(vn[j * 3], vn[j * 3 + 1], vn[j * 3 + 2]) || 1; for (let k = 0; k < 3; k++) vn[j * 3 + k] /= l; } cur = Uint32Array.from(idx, j => to[j]); }
  const at = new Float32Array(nv * 5); for (let j = 0; j < nv; j++) { for (let k = 0; k < 3; k++) at[j * 5 + k] = vn[j * 3 + k]; at[j * 5 + 3] = vu[j * 2]; at[j * 5 + 4] = vu[j * 2 + 1]; }
  // 머리와 손은 더 꼼꼼히(작아도 눈에 띈다)
  const T0 = tg.split(',').map(Number);
  // 입안과 이는 보이지 않으므로 뺀다. 먼 단계에서는 머리카락 판도 뺀다(머리 모양에 머리카락이 이미 그려져 있다)
  const area = (A, i) => { const e = [0, 1, 2].map(k => A[i + k] * 3), x = k => vp[e[k]], y = k => vp[e[k] + 1], z = k => vp[e[k] + 2], ux = x(1) - x(0), uy = y(1) - y(0), uz = z(1) - z(0), wx = x(2) - x(0), wy = y(2) - y(0), wz = z(2) - z(0); return Math.hypot(uy * wz - uz * wy, uz * wx - ux * wz, ux * wy - uy * wx) / 2; };
  { const r = []; for (let i = 0; i < cur.length; i += 3) { const t = [cur[i], cur[i + 1], cur[i + 2]]; if (vm[t[0]] === 1 && t.every(j => vu[j * 2] < 0.19 && vu[j * 2 + 1] < 0.40 && Math.abs(vp[j * 3]) < 0.045)) continue; if (area(cur, i) < 1e-9) continue; r.push(...t); } cur = Uint32Array.from(r); }
  const body = [], hair = []; for (let i = 0; i < cur.length; i += 3) (vm[cur[i]] === 2 ? hair : body).push(cur[i], cur[i + 1], cur[i + 2]);
  let src = Uint32Array.from(body); const hs = Uint32Array.from(hair);
  T0.forEach((t, L) => { let h = new Uint32Array(0); if (L === 0 && hs.length) h = MS.simplifyWithAttributes(hs, pos, 3, at, 5, [0.1, 0.1, 0.1, 0.3, 0.3], null, Math.min(hs.length / 3, Math.round(t * 0.2)) * 3, 1, [])[0];
    const [r, er] = MS.simplifyWithAttributes(src, pos, 3, at, 5, L ? [0.1, 0.1, 0.1, 0.3, 0.3] : [0.25, 0.25, 0.25, 0.6, 0.6], null, (t - h.length / 3) * 3, 1, L ? ['Prune', 'Permissive'] : ['Prune']); src = r; const all = new Uint32Array(r.length + h.length); all.set(r); all.set(h, r.length); lod.push(all); if (process.env.V) console.log('  ', t, '→', r.length / 3, '+ 머리카락', h.length / 3, 'err', er.toFixed(4)); });
  const J = { name, nv, tri: lod.map(l => l.length / 3), par, uv: ur, bones: B.map((b, i) => { const M = rest[i], p = par[i] >= 0 ? rest[par[i]] : null, L = p ? new T.Matrix4().copy(p).invert().multiply(M) : M, t = new T.Vector3(), qq = new T.Quaternion(), s = new T.Vector3(); L.decompose(t, qq, s); return { t: t.multiplyScalar(p ? 0.01 : 0.01).toArray(), q: qq.toArray(), m: M.elements.slice() }; }), mats: mats.map(x => [x.name, x.map ? x.map.name : '']) };
  fs.writeFileSync(`${O}/${name}.json`, JSON.stringify(J)); const buf = a => Buffer.from(a.buffer, a.byteOffset, a.byteLength); fs.writeFileSync(`${O}/${name}.bin`, Buffer.concat([pos, new Float32Array(vn), new Float32Array(vu), new Float32Array(vb), new Float32Array(vw), new Float32Array(vm), ...lod].map(buf)));
  console.log(name, 'v', nv, 'tri', n / 3, '→', J.tri.join(' '), 'uv', ur.map(x => x.toFixed(2)).join(' '), 'hip', (rest[0].elements[13] / 100).toFixed(3));
}
