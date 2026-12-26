/* ===== 길가 사물 3D 모델 (T3Props) =====
   나무·바위·건물·가로등·난간·아치·표지판을 코드로 만든다. 외부 파일·애드온 없이 전역 THREE(r159)만 쓴다.
   규칙: 단위 m, 위는 +Y, 길은 Z 방향(라이더는 -Z 로 달린다), 바닥 가운데가 원점이고 y = 0 에 놓인다.
     unit 'h' : 전체 높이를 1 로 맞춘 모델. 쓰는 쪽에서 높이(m)만큼 고르게 키운다.
     unit 'm' : 실제 크기. len 이 있으면 Z 방향 길이이고 len 마다 하나씩 이어 놓는다.
     방향이 있는 것(info.rot === false)은 길 왼쪽(x < 0)에 놓였을 때 길을 보도록 +X 를 향한다. 오른쪽에 놓을 때는 Y 로 180° 돌린다.
   파일을 읽는 시점에는 THREE 를 건드리지 않는다(three.min.js 가 defer 로 늦게 올 수 있다). 처음 geo()/mat() 를 부를 때 만든다.
   모양은 종류+변형 번호로 씨앗을 정한 난수로 만들어서 언제나 같다. */
const T3Props = (() => {
  const hx = (() => { const m = {}; return h => m[h] || (m[h] = (c => [c.r, c.g, c.b])(new THREE.Color(h))); })();   // sRGB 16진수 → 선형 rgb
  const mix = (a, b, t) => [a[0] + (b[0] - a[0]) * t, a[1] + (b[1] - a[1]) * t, a[2] + (b[2] - a[2]) * t];
  const mul = (a, k) => [a[0] * k, a[1] * k, a[2] * k];
  const cl = (x, a, b) => x < a ? a : x > b ? b : x;
  const sq = x => x * x;
  const sub = (a, b) => [a[0] - b[0], a[1] - b[1], a[2] - b[2]];
  const cross = (a, b) => [a[1] * b[2] - a[2] * b[1], a[2] * b[0] - a[0] * b[2], a[0] * b[1] - a[1] * b[0]];
  const nrm = v => { const l = Math.hypot(v[0], v[1], v[2]) || 1; return [v[0] / l, v[1] / l, v[2] / l]; };
  const hash = s => { let h = 2166136261; for (let i = 0; i < s.length; i++) { h ^= s.charCodeAt(i); h = Math.imul(h, 16777619); } return h >>> 0; };
  const rng = seed => { let a = seed >>> 0; return () => { a = (a + 0x6D2B79F5) | 0; let t = Math.imul(a ^ (a >>> 15), 1 | a); t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t; return ((t ^ (t >>> 14)) >>> 0) / 4294967296; }; };
  const UV0 = [0, 0];

  /* --- 삼각형 모으기 --- */
  function Buf(uv) { this.p = []; this.n = []; this.c = []; this.u = uv ? [] : null; }
  // 법선을 안 주면 면 법선(각진 면)을 쓴다
  Buf.prototype.tri = function (a, b, c, ca, cb, cc, na, nb, nc, ua, ub, uc) {
    if (!na) na = nb = nc = nrm(cross(sub(b, a), sub(c, a)));
    cb = cb || ca; cc = cc || ca;
    this.p.push(a[0], a[1], a[2], b[0], b[1], b[2], c[0], c[1], c[2]);
    this.n.push(na[0], na[1], na[2], nb[0], nb[1], nb[2], nc[0], nc[1], nc[2]);
    this.c.push(ca[0], ca[1], ca[2], cb[0], cb[1], cb[2], cc[0], cc[1], cc[2]);
    if (this.u) { ua = ua || UV0; ub = ub || ua; uc = uc || ua; this.u.push(ua[0], ua[1], ub[0], ub[1], uc[0], uc[1]); }
  };
  Buf.prototype.tri2 = function (a, b, c, ca, cb, cc) { this.tri(a, b, c, ca, cb, cc); this.tri(a, c, b, ca, cc, cb); };   // 얇은 잎: 양면
  Buf.prototype.quad = function (a, b, c, d, col, ua, ub, uc, ud) { this.tri(a, b, c, col, col, col, null, null, null, ua, ub, uc); this.tri(a, c, d, col, col, col, null, null, null, ua, uc, ud); };
  Buf.prototype.mark = function () { return this.p.length; };
  Buf.prototype.xf = function (from, m) {      // from 뒤에 넣은 것을 옮기고 돌린다 (m: Matrix4, 회전·이동·고른 배율)
    const v = new THREE.Vector3(), p = this.p, n = this.n;
    for (let i = from; i < p.length; i += 3) {
      v.set(p[i], p[i + 1], p[i + 2]).applyMatrix4(m); p[i] = v.x; p[i + 1] = v.y; p[i + 2] = v.z;
      v.set(n[i], n[i + 1], n[i + 2]).transformDirection(m); n[i] = v.x; n[i + 1] = v.y; n[i + 2] = v.z;
    }
  };
  const M4 = (tx, ty, tz, rx, ry, rz, s) => new THREE.Matrix4().compose(new THREE.Vector3(tx, ty, tz), new THREE.Quaternion().setFromEuler(new THREE.Euler(rx || 0, ry || 0, rz || 0)), new THREE.Vector3(s || 1, s || 1, s || 1));

  // 마무리: 높이를 1 로 맞추고(fit), 같은 꼭짓점은 합쳐 색인을 만든다
  function finish(b, fit) {
    const p = b.p, n = b.n, c = b.c, u = b.u;
    if (fit) { let my = 0; for (let i = 1; i < p.length; i += 3) if (p[i] > my) my = p[i]; const k = 1 / (my || 1); for (let i = 0; i < p.length; i++) p[i] *= k; }
    const map = new Map(), idx = [], P = [], N = [], C = [], U = [], q = x => Math.round(x * 2e4);
    for (let i = 0, nv = p.length / 3; i < nv; i++) {
      const a = i * 3, key = q(p[a]) + ',' + q(p[a + 1]) + ',' + q(p[a + 2]) + ',' + Math.round(n[a] * 100) + ',' + Math.round(n[a + 1] * 100) + ',' + Math.round(n[a + 2] * 100) + ',' + Math.round(c[a] * 500) + ',' + Math.round(c[a + 1] * 500) + ',' + Math.round(c[a + 2] * 500) + (u ? ',' + q(u[i * 2]) + ',' + q(u[i * 2 + 1]) : '');
      let k = map.get(key);
      if (k === undefined) { k = P.length / 3; map.set(key, k); P.push(p[a], p[a + 1], p[a + 2]); N.push(n[a], n[a + 1], n[a + 2]); C.push(c[a], c[a + 1], c[a + 2]); if (u) U.push(u[i * 2], u[i * 2 + 1]); }
      idx.push(k);
    }
    const g = new THREE.BufferGeometry();
    g.setAttribute('position', new THREE.Float32BufferAttribute(P, 3)); g.setAttribute('normal', new THREE.Float32BufferAttribute(N, 3)); g.setAttribute('color', new THREE.Float32BufferAttribute(C, 3));
    if (u) g.setAttribute('uv', new THREE.Float32BufferAttribute(U, 2));
    g.setIndex(idx); g.computeBoundingBox(); g.computeBoundingSphere();
    return g;
  }

  /* --- 기본 도형 --- */
  // 정이십면체를 쪼갠 공. d = 0: 20면, 1: 80면, 2: 320면
  const ICO = [];
  function ico(d) {
    if (ICO[d]) return ICO[d];
    const t = (1 + Math.sqrt(5)) / 2, v = [-1, t, 0, 1, t, 0, -1, -t, 0, 1, -t, 0, 0, -1, t, 0, 1, t, 0, -1, -t, 0, 1, -t, t, 0, -1, t, 0, 1, -t, 0, -1, -t, 0, 1];
    let f = [0, 11, 5, 0, 5, 1, 0, 1, 7, 0, 7, 10, 0, 10, 11, 1, 5, 9, 5, 11, 4, 11, 10, 2, 10, 7, 6, 7, 1, 8, 3, 9, 4, 3, 4, 2, 3, 2, 6, 3, 6, 8, 3, 8, 9, 4, 9, 5, 2, 4, 11, 6, 2, 10, 8, 6, 7, 9, 8, 1];
    for (let i = 0; i < v.length; i += 3) { const l = Math.hypot(v[i], v[i + 1], v[i + 2]); v[i] /= l; v[i + 1] /= l; v[i + 2] /= l; }
    for (let s = 0; s < d; s++) {
      const mid = {}, nf = [];
      const m = (a, b) => { const k = a < b ? a + '_' + b : b + '_' + a; if (mid[k] === undefined) { const w = nrm([v[a * 3] + v[b * 3], v[a * 3 + 1] + v[b * 3 + 1], v[a * 3 + 2] + v[b * 3 + 2]]); mid[k] = v.length / 3; v.push(w[0], w[1], w[2]); } return mid[k]; };
      for (let i = 0; i < f.length; i += 3) { const a = f[i], b = f[i + 1], c = f[i + 2], ab = m(a, b), bc = m(b, c), ca = m(c, a); nf.push(a, ab, ca, b, bc, ab, c, ca, bc, ab, bc, ca); }
      f = nf;
    }
    return ICO[d] = { v, f };
  }

  /* 울퉁불퉁한 덩어리(잎 뭉치·바위).
     o: c 중심, r [rx,ry,rz], d 쪼갬 단계, amp 울퉁불퉁한 정도, jit 그중 꼭짓점마다 제멋대로인 몫(0~1), under 아래쪽 납작하게(1 이면 그대로),
        flat 0 둥글게 ~ 1 각지게, col(n, p) 꼭짓점 색, fcol(fn, cen) 면 색(주면 col 대신), fj 면마다 밝기 흔들기, keep(p,q,r) false 면 그 면은 뺀다 */
  function blob(b, o) {
    const I = ico(o.d || 0), V = I.v, F = I.f, nv = V.length / 3, rnd = o.rnd, P = [], N = [], C = [], amp = o.amp || 0, jit = o.jit === undefined ? 0.4 : o.jit, un = o.under || 1;
    const fq = 2.3 + rnd() * 1.5, p0 = rnd() * 6.28, p1 = rnd() * 6.28, p2 = rnd() * 6.28;
    for (let i = 0; i < nv; i++) {
      const ux = V[i * 3], uy = V[i * 3 + 1], uz = V[i * 3 + 2];
      const f = 1 + amp * ((1 - jit) * 0.6 * (Math.sin(ux * fq + p0) * Math.cos(uy * fq + p1) + Math.sin(uz * fq + p2)) + jit * (rnd() * 2 - 1));
      P.push([o.c[0] + ux * o.r[0] * f, o.c[1] + (uy < 0 ? uy * un : uy) * o.r[1] * f, o.c[2] + uz * o.r[2] * f]); N.push([0, 0, 0]);
    }
    const FN = [];
    for (let i = 0; i < F.length; i += 3) { const a = F[i], bb = F[i + 1], c = F[i + 2], fn = cross(sub(P[bb], P[a]), sub(P[c], P[a])); FN.push(nrm(fn)); for (const k of [a, bb, c]) { N[k][0] += fn[0]; N[k][1] += fn[1]; N[k][2] += fn[2]; } }
    for (let i = 0; i < nv; i++) { N[i] = nrm(N[i]); if (o.col) C.push(o.col(N[i], P[i])); }
    const fl = o.flat || 0, fj = o.fj || 0;
    for (let i = 0; i < F.length; i += 3) {
      const a = F[i], bb = F[i + 1], c = F[i + 2], fn = FN[i / 3];
      if (o.keep && !o.keep(P[a], P[bb], P[c])) continue;
      const k = 1 + (rnd() - 0.5) * 2 * fj, nn = v => fl >= 1 ? fn : fl <= 0 ? N[v] : nrm(mix(N[v], fn, fl));
      if (o.fcol) { const fc = mul(o.fcol(fn, [(P[a][0] + P[bb][0] + P[c][0]) / 3, (P[a][1] + P[bb][1] + P[c][1]) / 3, (P[a][2] + P[bb][2] + P[c][2]) / 3]), k); b.tri(P[a], P[bb], P[c], fc, fc, fc, nn(a), nn(bb), nn(c)); }
      else b.tri(P[a], P[bb], P[c], mul(C[a], k), mul(C[bb], k), mul(C[c], k), nn(a), nn(bb), nn(c));
    }
  }

  /* 꺾은선을 따라가는 대롱(줄기·기둥·팔). pts 점들, rad 반지름들, cols 고리마다 색(하나만 줘도 된다).
     o.seg 마디마다 한 가지 색(띠무늬), o.cap 끝 막기, o.cap0 시작 막기, o.flat 각진 면 */
  function tube(b, pts, rad, sides, cols, o) {
    o = o || {}; const n = pts.length, rings = [], one = typeof cols[0] === 'number';
    for (let i = 0; i < n; i++) {
      const t = nrm(sub(pts[Math.min(n - 1, i + 1)], pts[Math.max(0, i - 1)])), u = nrm(cross(Math.abs(t[2]) < 0.9 ? [0, 0, 1] : [1, 0, 0], t)), v = cross(t, u), R = [], r = rad[i];
      for (let k = 0; k < sides; k++) { const a = k / sides * 6.2832 + (o.rot || 0), cs = Math.cos(a), sn = Math.sin(a), nx = cs * u[0] + sn * v[0], ny = cs * u[1] + sn * v[1], nz = cs * u[2] + sn * v[2]; R.push({ p: [pts[i][0] + nx * r, pts[i][1] + ny * r, pts[i][2] + nz * r], n: [nx, ny, nz] }); }
      rings.push({ R, t });
    }
    for (let i = 0; i < n - 1; i++) {
      const c0 = o.seg ? o.seg[i] : one ? cols : cols[i], c1 = o.seg ? o.seg[i] : one ? cols : cols[i + 1];
      for (let k = 0; k < sides; k++) {
        const A = rings[i].R[k], B = rings[i].R[(k + 1) % sides], C = rings[i + 1].R[(k + 1) % sides], D = rings[i + 1].R[k];
        if (o.flat) { b.tri(A.p, B.p, C.p, c0, c0, c1); b.tri(A.p, C.p, D.p, c0, c1, c1); }
        else { b.tri(A.p, B.p, C.p, c0, c0, c1, A.n, B.n, C.n); b.tri(A.p, C.p, D.p, c0, c1, c1, A.n, C.n, D.n); }
      }
    }
    const capc = o.capc || (o.seg ? o.seg[n - 2] : one ? cols : cols[n - 1]);
    if (o.cap) for (let k = 0; k < sides; k++) b.tri(pts[n - 1], rings[n - 1].R[k].p, rings[n - 1].R[(k + 1) % sides].p, capc);
    if (o.cap0) { const c = o.seg ? o.seg[0] : one ? cols : cols[0]; for (let k = 0; k < sides; k++) b.tri(pts[0], rings[0].R[(k + 1) % sides].p, rings[0].R[k].p, c); }
  }

  // 꼭짓점 8개짜리 상자 (p0~3: z0 쪽 아래왼·아래오른·위오른·위왼, p4~7: z1 쪽). cols: 한 색 또는 { side, top, bottom, front(+X) }
  function hexa(b, p, col, o) {
    o = o || {}; const s = col.side || col, t = col.top || s, f = col.front || s;
    b.quad(p[4], p[5], p[6], p[7], s); b.quad(p[1], p[0], p[3], p[2], s); b.quad(p[5], p[1], p[2], p[6], f); b.quad(p[0], p[4], p[7], p[3], s);
    b.quad(p[7], p[6], p[2], p[3], t); if (!o.nb) b.quad(p[0], p[1], p[5], p[4], col.bottom || s);
  }
  const box = (b, x0, y0, z0, x1, y1, z1, col, o) => hexa(b, [[x0, y0, z0], [x1, y0, z0], [x1, y1, z0], [x0, y1, z0], [x0, y0, z1], [x1, y0, z1], [x1, y1, z1], [x0, y1, z1]], col, o);

  // (x,y) 단면을 Z 로 밀어낸다. prof 는 +Z 에서 볼 때 반시계 방향. cols 는 변마다 색, skip 은 건너뛸 변 번호
  function extrude(b, prof, z0, z1, cols, o) {
    o = o || {}; const n = prof.length;
    for (let i = 0; i < n; i++) {
      if (o.skip && o.skip.includes(i)) continue;
      const p = prof[i], q = prof[(i + 1) % n];
      b.quad([p[0], p[1], z1], [p[0], p[1], z0], [q[0], q[1], z0], [q[0], q[1], z1], cols[i] || cols[0]);
    }
    if (o.caps) { const c = o.capc || cols[0]; for (let i = 1; i < n - 1; i++) { b.tri([prof[0][0], prof[0][1], z1], [prof[i][0], prof[i][1], z1], [prof[i + 1][0], prof[i + 1][1], z1], c); b.tri([prof[0][0], prof[0][1], z0], [prof[i + 1][0], prof[i + 1][1], z0], [prof[i][0], prof[i][1], z0], c); } }
  }

  /* --- 넓은잎나무 --- */
  // 잎 색: 빛 받는 위쪽은 밝게, 아래·안쪽은 어둡게 미리 칠해 둔다 (조명이 약해도 덩어리감이 남는다)
  const leafCol = (pal, y0, y1, rnd, tint) => (n, p) => {
    const t = cl(0.56 + 0.27 * (n[0] * 0.3 + n[1] * 0.85 + n[2] * 0.3) + 0.36 * ((p[1] - y0) / (y1 - y0) - 0.5) + tint + (rnd() - 0.5) * 0.12, 0, 1);
    return t < 0.5 ? mix(pal[0], pal[1], t * 2) : mix(pal[1], pal[2], t * 2 - 1);
  };
  // 타원 덩어리 여럿으로 수관을 만든다. 다른 덩어리 속에 완전히 묻힌 면은 빼서 삼각형을 아낀다.
  function canopy(b, E, pal, rnd, lod, o) {
    o = o || {}; let y0 = 9, y1 = -9; for (const e of E) { y0 = Math.min(y0, e[1] - e[4]); y1 = Math.max(y1, e[1] + e[4]); }
    E.forEach((e, i) => {
      const ins = p => E.some((q, j) => j !== i && sq((p[0] - q[0]) / (q[3] * 0.9)) + sq((p[1] - q[1]) / (q[4] * 0.9)) + sq((p[2] - q[2]) / (q[5] * 0.9)) < 1);
      blob(b, { c: e, r: [e[3], e[4], e[5]], d: lod || e[6] === 0 ? 0 : 1, amp: o.amp || (lod ? 0.1 : 0.17), jit: o.jit, rnd, under: o.under || 0.8, flat: lod ? 0 : (o.flat === undefined ? 0.5 : o.flat), fj: lod ? 0 : 0.1,
        col: leafCol(pal, y0, y1, rnd, (rnd() - 0.5) * 0.18), keep: lod ? null : (p, q, r) => !(ins(p) && ins(q) && ins(r)) });
    });
  }
  const LEAF = {
    tree: { trunk: '#6b4a2f', v: [['round', '#2a7440', '#3f9a52', '#6cbf6c'], ['wide', '#2b7a45', '#42a055', '#7cc873'], ['round', '#34803b', '#4f9f4c', '#84c060']] },
    tree2: { trunk: '#6b4a2f', v: [['poplar', '#2c7a42', '#38904c', '#5cb265'], ['poplar', '#2a7446', '#35894a', '#56ad62'], ['poplar', '#327c3c', '#449748', '#6cb85e']] },
    treeA: { trunk: '#5d4130', v: [['round', '#b5532a', '#d9772b', '#f0a13a'], ['wide', '#a13b28', '#cb552a', '#ec8638'], ['round', '#bd6a26', '#e08a2c', '#f6b848']] },
    treeB: { trunk: '#5d4130', v: [['round', '#8a7a2a', '#c7a02e', '#e8c64a'], ['tall', '#9a8426', '#d6ae30', '#f2d65a'], ['wide', '#7f7f2e', '#b3a436', '#dcc850']] },
    treeC: { trunk: '#4a3229', v: [['cloud', '#e389ae', '#f6adc8', '#ffd9e8'], ['round', '#dd7ba5', '#f3a3c2', '#fdd0e2'], ['cloud', '#e795b6', '#f8b9d0', '#ffe2ee']] },
    treeC2: { trunk: '#4a3229', v: [['cloud', '#efbfd2', '#fbdde8', '#ffffff'], ['round', '#ecb4ca', '#f9d4e2', '#fff8fb'], ['wide', '#f2c9d9', '#fce4ed', '#ffffff']] },
    treeF: { trunk: '#4f3a28', v: [['tall', '#1d5f36', '#2a7a45', '#3f9858'], ['round', '#1f6338', '#2d7e47', '#46a05c'], ['tall', '#1a5732', '#266f40', '#388c50']] },
    treeN: { trunk: '#2b2622', v: [['round', '#12392a', '#17463a', '#1f5a4a'], ['wide', '#10352a', '#164236', '#1d5446'], ['tall', '#133b2e', '#184a3c', '#21604e']] }
  };
  function broadleaf(kind, vr, lod, rnd) {
    const S = LEAF[kind], V = S.v[vr % S.v.length], shape = V[0], pal = [hx(V[1]), hx(V[2]), hx(V[3])], tc = hx(S.trunk), b = new Buf();
    const j = a => (rnd() - 0.5) * 2 * a, a0 = rnd() * 6.28;
    let th, E = [], E1, br = [], tw = 1;      // 줄기 높이, 덩어리들, 멀리서 쓸 덩어리, 가지가 닿을 덩어리, 줄기 굵기
    // 작은 덩어리는 20면체로도 면 크기가 큰 덩어리와 비슷해서 티가 안 난다 (alt: 하나 걸러 작게)
    const ring = (n, dist, y, rx, ry, alt) => { for (let k = 0; k < n; k++) { const sm = alt && k % 2 === 1, f = sm ? 0.84 : 1, a = a0 + k * 6.2832 / n + j(0.3), d = dist * (1 + j(0.12)); br.push(E.length); E.push([Math.cos(a) * d, y + j(0.035), Math.sin(a) * d, rx * f * (1 + j(0.1)), ry * f * (1 + j(0.1)), rx * f * (1 + j(0.1)), sm ? 0 : 1]); } };
    if (shape === 'poplar') { th = 0.17; E = [[j(0.01), 0.34, j(0.01), 0.15, 0.2, 0.15], [j(0.015), 0.57, j(0.015), 0.17, 0.22, 0.17], [j(0.015), 0.8, j(0.015), 0.12, 0.2, 0.12]]; E1 = [[0, 0.42, 0, 0.18, 0.28, 0.18], [0, 0.75, 0, 0.14, 0.25, 0.14]]; tw = 0.8; }
    else if (shape === 'wide') { th = 0.33; E = [[j(0.03), 0.66, j(0.03), 0.27, 0.23, 0.27]]; ring(4, 0.26, 0.56, 0.21, 0.185, true); E1 = [[-0.13, 0.62, 0.02, 0.31, 0.24, 0.29], [0.17, 0.66, -0.03, 0.28, 0.22, 0.27]]; }
    else if (shape === 'tall') { th = 0.25; E = [[j(0.02), 0.6, j(0.02), 0.23, 0.28, 0.23]]; ring(3, 0.15, 0.44, 0.19, 0.17); E.push([j(0.03), 0.84, j(0.03), 0.16, 0.16, 0.16, 0]); E1 = [[0, 0.56, 0, 0.28, 0.32, 0.28], [0.02, 0.82, 0, 0.19, 0.19, 0.19]]; }
    else if (shape === 'cloud') { th = 0.24; tw = 1.15; E = [[j(0.03), 0.71, j(0.03), 0.26, 0.17, 0.26]]; ring(5, 0.28, 0.6, 0.21, 0.15, true); E1 = [[-0.15, 0.63, 0, 0.31, 0.2, 0.28], [0.16, 0.67, 0.02, 0.29, 0.2, 0.27]]; }
    else { th = 0.35; E = [[j(0.03), 0.66, j(0.03), 0.27, 0.25, 0.27]]; ring(3, 0.2, 0.55, 0.2, 0.18); E.push([j(0.05), 0.85, j(0.05), 0.17, 0.15, 0.17, 0]); E1 = [[0, 0.64, 0, 0.34, 0.3, 0.34], [0.08, 0.82, 0.03, 0.21, 0.19, 0.21]]; }
    th += j(0.02);
    const top = [E[0][0] * 0.7, th + 0.16, E[0][2] * 0.7], dk = mul(tc, 0.72);
    if (lod) tube(b, [[0, -0.05, 0], top], [0.046 * tw, 0.022 * tw], 4, [dk, tc]);
    else {
      tube(b, [[0, -0.05, 0], [0, 0.035, 0], [top[0] * 0.35, th * 0.55, top[2] * 0.35], top], [0.062 * tw, 0.044 * tw, 0.035 * tw, 0.02 * tw], 5, [dk, dk, tc, tc]);
      const fork = [top[0] * 0.5, th * (shape === 'cloud' ? 0.82 : 0.78), top[2] * 0.5];
      for (const k of br.slice(0, shape === 'cloud' ? 5 : 3)) { const e = E[k]; tube(b, [fork, [e[0] * 0.8, e[1] - e[4] * 0.25, e[2] * 0.8]], [0.024 * tw, 0.011 * tw], 3, [tc, mul(tc, 0.85)]); }
    }
    canopy(b, lod ? E1 : E, pal, rnd, lod, shape === 'cloud' ? { under: 0.6 } : null);
    return b;
  }

  /* --- 바늘잎나무: 겹겹이 쌓은 깔때기. 치마 끝을 들쭉날쭉하게 --- */
  function pine(vr, lod, rnd, snow) {
    const b = new Buf(), P = [[0.23, 5, 0.13], [0.18, 5, 0.16], [0.27, 4, 0.11]][vr % 3], R = P[0], nt = lod ? 3 : P[1], y0 = P[2], M = lod ? 6 : 10, j = a => (rnd() - 0.5) * 2 * a;
    const dk = hx('#1f4c36'), c1 = hx('#2b6647'), c2 = hx('#33754e'), lt = hx('#4c9868'), sn = hx('#f2f7fb'), sn2 = hx('#d3e1ee'), tk = hx('#5a3f2a');
    tube(b, [[0, -0.05, 0], [0, y0 + 0.12, 0]], [0.036, 0.024], lod ? 3 : 6, [mul(tk, 0.75), tk]);
    const hT = (1 - y0) / nt;
    for (let i = 0; i < nt; i++) {
      const f = i / nt, yb = y0 + hT * i, ya = i === nt - 1 ? 1 : yb + hT * 1.75, r = R * (1 - 0.76 * f) * (1 + j(0.05)), ox = j(0.012), oz = j(0.012), rot = rnd() * 6.28, ap = [ox, ya, oz], base = [], mid = [], tc = mix(c1, c2, rnd());
      for (let k = 0; k < M; k++) {
        const a = rot + k / M * 6.2832, tip = k % 2 === 0, rr = r * (tip ? 1 : 0.74) * (1 + j(0.09)), y = yb + (tip ? -0.014 : 0.016) + j(0.008);
        base.push([ox + Math.cos(a) * rr, y, oz - Math.sin(a) * rr]); mid.push([ox + Math.cos(a) * rr * 0.47, y + (ya - y) * 0.46, oz - Math.sin(a) * rr * 0.47]);
      }
      for (let k = 0; k < M; k++) {
        const k1 = (k + 1) % M, sh = 1 + j(0.1);
        if (lod) { b.tri(base[k], base[k1], ap, mul(mix(tc, lt, 0.4), sh), null, snow ? sn : mul(dk, 1.3)); continue; }
        b.tri(mid[k], mid[k1], ap, snow ? mul(sn, 0.96 + j(0.04)) : mul(mix(dk, tc, 0.55), sh));
        b.tri(base[k], base[k1], mid[k], mul(mix(tc, lt, 0.35 + rnd() * 0.5), sh));
        b.tri(base[k1], mid[k1], mid[k], snow ? mul(sn2, 0.97 + j(0.03)) : mul(tc, sh));
        b.tri([ox, yb + 0.035, oz], base[k1], base[k], dk);
      }
    }
    return b;
  }

  /* --- 야자수: 휜 줄기 + 늘어진 잎 --- */
  function palm(vr, lod, rnd) {
    const b = new Buf(), j = a => (rnd() - 0.5) * 2 * a, t0 = hx('#8a6a48'), t1 = hx('#6f5438'), g0 = hx('#256a36'), g1 = hx('#3f9a4d'), g2 = hx('#6cb85a');
    const bend = [0.07, -0.09, 0.03][vr % 3] + j(0.02), cy = 0.72, pts = [], rad = [], cols = [], ns = lod ? 2 : 6;
    for (let i = 0; i <= ns; i++) { const s = i / ns; pts.push([bend * 4 * s * (1 - s) + bend * 0.5 * s, -0.05 + (cy + 0.05) * s, 0.02 * Math.sin(s * 3)]); rad.push(0.036 - 0.014 * s + (i === 0 ? 0.008 : 0)); cols.push(i % 2 ? t0 : t1); }
    tube(b, pts, rad, lod ? 3 : 6, cols);
    const cr = pts[ns], nf = lod ? 6 : 9, a0 = rnd() * 6.28;
    for (let k = 0; k < nf; k++) {
      const a = a0 + k * 6.2832 / nf + j(0.2), up = k % 2 === 0, L = (up ? 0.3 : 0.36) * (1 + j(0.1)), rise = up ? 0.2 : 0.09, droop = up ? 0.24 : 0.3, wm = 0.05, dx = Math.cos(a), dz = Math.sin(a), sx = -dz, sz = dx, seg = lod ? 2 : 4;
      const C = [], W = [];
      for (let i = 0; i <= seg; i++) { const s = i / seg; C.push([cr[0] + dx * L * s, cr[1] + rise * s - droop * s * s, cr[2] + dz * L * s]); W.push(i === seg ? 0 : wm * Math.pow(Math.sin(3.1416 * (0.12 + 0.88 * s)), 0.8)); }
      for (let i = 0; i < seg; i++) {
        const c0 = mix(g1, g2, 0.2 + 0.6 * i / seg + j(0.15)), c1 = mix(g0, g1, 0.3 + j(0.2)), w0 = W[i], w1 = W[i + 1], A = C[i], B = C[i + 1];
        const l0 = [A[0] - sx * w0, A[1] - w0 * 0.45, A[2] - sz * w0], r0 = [A[0] + sx * w0, A[1] - w0 * 0.45, A[2] + sz * w0], l1 = [B[0] - sx * w1, B[1] - w1 * 0.45, B[2] - sz * w1], r1 = [B[0] + sx * w1, B[1] - w1 * 0.45, B[2] + sz * w1];
        if (lod) { b.tri2(l0, r0, r1, c1, c1, c0); if (w1 > 0) b.tri2(l0, r1, l1, c1, c0, c0); continue; }
        // 지붕 꼴 단면: 등줄기가 밝고 가장자리가 어둡다. 밑면은 어둡게 한 장.
        b.tri(A, B, l1, c0, c0, c1); b.tri(A, l1, l0, c0, c1, c1); b.tri(A, r0, r1, c0, c1, c1); b.tri(A, r1, B, c0, c1, c0);
        b.tri(l0, l1, r1, g0); b.tri(l0, r1, r0, g0);
      }
    }
    if (!lod) for (let k = 0; k < 2; k++) blob(b, { c: [cr[0] + j(0.03), cr[1] - 0.025, cr[2] + j(0.03)], r: [0.026, 0.028, 0.026], d: 0, rnd, col: () => hx('#5a4028') });
    return b;
  }

  /* --- 덤불·바위·갈대 --- */
  function bush(kind, vr, lod, rnd) {
    const b = new Buf(), dry = kind === 'bushA', pal = (dry ? ['#6c6a2c', '#9a8a35', '#c8b34c'] : ['#2c7540', '#3c8c4a', '#5cb062']).map(hx), j = a => (rnd() - 0.5) * 2 * a;
    const E = lod ? [[0, 0.4, 0, 0.82, 0.58, 0.6]] : vr % 2 === 0 ? [[j(0.05), 0.5, 0, 0.5, 0.5, 0.46], [-0.52, 0.36, 0.08 + j(0.05), 0.4, 0.37, 0.38], [0.5, 0.34, -0.08 + j(0.05), 0.4, 0.35, 0.36]] : [[-0.2, 0.48, j(0.05), 0.52, 0.5, 0.46], [0.4, 0.4, 0.1, 0.46, 0.41, 0.4], [0.05, 0.3, -0.35, 0.36, 0.32, 0.3]];
    canopy(b, E, pal, rnd, lod, dry ? { amp: 0.22, jit: 0.6, flat: 0.65, under: 0.7 } : { under: 0.7 });
    return b;
  }
  function rock(kind, vr, lod, rnd) {
    const b = new Buf(), dark = kind === 'rockB', pal = (dark ? ['#25282d', '#3a3e45', '#646973'] : ['#5f666f', '#7d8590', '#a6aeb8']).map(hx), snow = hx('#f4f8fc'), snowy = kind === 'rockS';
    const one = (x, z, sx, sy, sz, d) => blob(b, { c: [x, sy * 0.36, z], r: [sx, sy * 0.64, sz], d, rnd, amp: dark ? 0.34 : 0.27, jit: dark ? 0.85 : 0.7, under: 0.5, flat: 1, fj: 0.07,
      fcol: (fn, cen) => snowy && fn[1] > 0.42 && cen[1] > sy * 0.38 ? mul(snow, 0.94 + rnd() * 0.06) : fn[1] > 0.35 ? mix(pal[1], pal[2], cl((fn[1] - 0.35) * 1.6, 0, 1)) : mix(pal[0], pal[1], cl(fn[1] + 0.75, 0, 1)) });
    const d = lod ? 0 : 1, v = vr % 3;
    if (v === 0) one(0, 0, 0.78, 1, 0.66, d);
    else if (v === 1) { one(-0.2, 0, 0.62, 1, 0.58, d); one(0.55, 0.12, 0.4, 0.55, 0.38, 0); }
    else { one(0.1, 0, 0.5, 1, 0.48, d); one(-0.5, -0.1, 0.42, 0.6, 0.4, 0); if (!lod) one(0.3, 0.42, 0.3, 0.36, 0.28, 0); }
    return b;
  }
  function reed(vr, lod, rnd) {
    const b = new Buf(), j = a => (rnd() - 0.5) * 2 * a, g0 = hx('#4f8a3e'), g1 = hx('#7fae5a'), g2 = hx('#a4c56c'), h0 = hx('#c9b27a'), h1 = hx('#9c8450'), n = lod ? 5 : 13;
    for (let k = 0; k < n; k++) {
      const a = rnd() * 6.28, d = 0.03 + rnd() * 0.15, bx = Math.cos(a) * d, bz = Math.sin(a) * d, la = a + j(0.9), ln = 0.08 + rnd() * 0.24, head = k % 3 === 0, h = head ? 0.72 + rnd() * 0.14 : 0.5 + rnd() * 0.4, w = head ? 0.012 : 0.028 + rnd() * 0.014;
      const dx = Math.cos(la), dz = Math.sin(la), sx = -dz * w, sz = dx * w, p1 = [bx + dx * ln * 0.3, h * 0.55, bz + dz * ln * 0.3], p2 = [bx + dx * ln, h, bz + dz * ln], c = mix(g1, g2, rnd());
      b.tri2([bx - sx, -0.04, bz - sz], [bx + sx, -0.04, bz + sz], [p1[0] + sx * 0.8, p1[1], p1[2] + sz * 0.8], g0, g0, c);
      b.tri2([bx - sx, -0.04, bz - sz], [p1[0] + sx * 0.8, p1[1], p1[2] + sz * 0.8], [p1[0] - sx * 0.8, p1[1], p1[2] - sz * 0.8], g0, c, c);
      b.tri2([p1[0] - sx * 0.8, p1[1], p1[2] - sz * 0.8], [p1[0] + sx * 0.8, p1[1], p1[2] + sz * 0.8], p2, c, c, mix(c, g2, 0.5));
      if (head) {           // 이삭: 길쭉한 쌍뿔
        const r = 0.036, hl = 0.2, m = [p2[0] + dx * 0.01, p2[1] + hl * 0.4, p2[2] + dz * 0.01], t = [p2[0] + dx * 0.03, p2[1] + hl, p2[2] + dz * 0.03], q = [[r, 0], [0, r], [-r, 0], [0, -r]], ns = lod ? 3 : 4, cc = mix(h0, h1, rnd() * 0.6);
        for (let i = 0; i < ns; i++) { const u = lod ? [Math.cos(i * 2.094) * r, Math.sin(i * 2.094) * r] : q[i], v = lod ? [Math.cos((i + 1) * 2.094) * r, Math.sin((i + 1) * 2.094) * r] : q[(i + 1) % 4], A = [m[0] + u[0], m[1], m[2] - u[1]], B = [m[0] + v[0], m[1], m[2] - v[1]]; b.tri(A, B, t, cc, cc, mul(cc, 1.12)); b.tri(B, A, p2, cc, cc, mul(cc, 0.8)); }
      }
    }
    return b;
  }

  /* --- 가로등·풍력발전기·등대 (높이 1 에 맞춰 직접 그린다. 짝이 되는 :glow, :rotor 와 자리가 맞아야 해서 fit 을 쓰지 않는다) --- */
  const LAMP_HEAD = { lamp: [0.2, 0.962], lampN: [0.2, 0.965] };      // 등갓 가운데 (x, 아랫면 y)
  function lamp(night) {
    const b = new Buf(), pc = hx(night ? '#2b3040' : '#4b5563'), bc = hx(night ? '#1f2330' : '#374151'), hd = LAMP_HEAD[night ? 'lampN' : 'lamp'], hy = hd[1];
    tube(b, [[0, -0.05, 0], [0, 0.06, 0], [0, 0.075, 0]], [0.023, 0.021, 0.013], 8, bc);
    tube(b, [[0, 0.07, 0], [0, 0.9, 0], [0.012, 0.95, 0], [0.045, 0.983, 0], [0.1, 0.992, 0], [0.15, 0.986, 0]], night ? [0.011, 0.008, 0.007, 0.006, 0.006, 0.006] : [0.012, 0.009, 0.008, 0.007, 0.007, 0.007], 6, pc);
    hexa(b, [[0.135, hy, -0.026], [0.265, hy, -0.026], [0.25, hy + 0.03, -0.018], [0.14, hy + 0.034, -0.018], [0.135, hy, 0.026], [0.265, hy, 0.026], [0.25, hy + 0.03, 0.018], [0.14, hy + 0.034, 0.018]], { side: pc, top: mul(pc, 1.25), bottom: hx(night ? '#6b6450' : '#fff3c4') });
    if (!night) box(b, 0.15, hy - 0.006, -0.02, 0.255, hy, 0.02, hx('#fff3c4'));    // 낮에는 불 꺼진 유리
    return b;
  }
  function lampGlow() {        // 밤 가로등의 빛나는 유리 + 빛무리 (더하기 섞기 재질)
    const b = new Buf(true), w = [1, 1, 1], c = [0.5, 0.5], hd = LAMP_HEAD.lampN, x = hd[0], y = hd[1] - 0.004, r = 0.15;
    b.quad([x - 0.05, y, 0.02], [x - 0.05, y, -0.02], [x + 0.055, y, -0.02], [x + 0.055, y, 0.02], w, c, c, c, c);                 // 유리(아래를 본다)
    b.quad([x - 0.05, y - 0.006, 0.02], [x + 0.055, y - 0.006, 0.02], [x + 0.055, y + 0.004, 0.02], [x - 0.05, y + 0.004, 0.02], w, c, c, c, c);
    b.quad([x + 0.055, y - 0.006, -0.02], [x - 0.05, y - 0.006, -0.02], [x - 0.05, y + 0.004, -0.02], [x + 0.055, y + 0.004, -0.02], w, c, c, c, c);
    b.quad([x - r, y - r, 0], [x + r, y - r, 0], [x + r, y + r, 0], [x - r, y + r, 0], w, [0, 0], [1, 0], [1, 1], [0, 1]);             // 빛무리: 길 쪽에서 보이는 판
    b.quad([x, y - r, r], [x, y - r, -r], [x, y + r, -r], [x, y + r, r], w, [0, 0], [1, 0], [1, 1], [0, 1]);                           // 옆에서 보이는 판
    return b;
  }
  function lampPool() {        // 길바닥에 떨어지는 빛 (더하기 섞기, 바닥보다 살짝 위)
    const b = new Buf(true), w = [1, 1, 1], x = LAMP_HEAD.lampN[0] + 0.05, r = 0.72, y = 0.004;
    b.quad([x - r, y, r], [x + r, y, r], [x + r, y, -r], [x - r, y, -r], w, [0, 0], [1, 0], [1, 1], [0, 1]);
    return b;
  }
  const HUB = [0, 0.742, 0.052];
  function turbine() {
    const b = new Buf(), w = hx('#eef2f5'), g = hx('#d5dbe1');
    tube(b, [[0, -0.012, 0], [0, 0.03, 0], [0, 0.735, 0]], [0.026, 0.022, 0.011], 10, [mul(g, 0.9), w, w]);
    hexa(b, [[-0.013, 0.728, -0.035], [0.013, 0.728, -0.035], [0.012, 0.758, -0.035], [-0.012, 0.758, -0.035], [-0.015, 0.727, 0.04], [0.015, 0.727, 0.04], [0.014, 0.76, 0.04], [-0.014, 0.76, 0.04]], { side: g, top: w });
    return b;
  }
  function rotor() {           // 축(0,0,0) 둘레로 Z 축을 중심으로 돌린다
    const b = new Buf(), w = hx('#f3f6f8'), g = hx('#d5dbe1'), L = 0.256;
    tube(b, [[0, 0, -0.014], [0, 0, 0.008], [0, 0, 0.02], [0, 0, 0.03]], [0.015, 0.015, 0.011, 0.003], 8, [g, g, w, w], { cap: 1 });
    const S = [[0.006, 0.006, 0.006], [0.07, 0.015, 0.005], [0.28, 0.017, 0.004], [1, 0.004, 0.0015]];    // [위치, 폭/2, 두께/2]
    for (let k = 0; k < 3; k++) {
      const m = b.mark();
      for (let i = 0; i < 3; i++) { const A = S[i], B = S[i + 1], y0 = A[0] * L, y1 = B[0] * L, sk = 0.35;      // 날개는 뒤로 살짝 젖힌다
        hexa(b, [[-A[1], y0, -A[2]], [A[1] * sk, y0, -A[2]], [B[1] * sk, y1, -B[2]], [-B[1], y1, -B[2]], [-A[1], y0, A[2]], [A[1] * sk, y0, A[2]], [B[1] * sk, y1, B[2]], [-B[1], y1, B[2]]], { side: w, front: mul(w, 0.96) }, { nb: i > 0 }); }
      b.xf(m, M4(0, 0, 0.006, 0, 0, k * 2.0944 + 0.26));
    }
    return b;
  }
  function lighthouse() {
    const b = new Buf(), w = hx('#f4f4f4'), r = hx('#e5484d'), g = hx('#8c9199'), y = hx('#fff3c4'), rr = t => 0.1 - 0.054 * t, Y = [-0.02, 0.2, 0.32, 0.49, 0.6, 0.762];
    tube(b, [[0, -0.02, 0], [0, 0.03, 0]], [0.13, 0.122], 12, g, { cap: 1 });
    tube(b, Y.map(t => [0, t, 0]), Y.map(rr), 12, w, { seg: [w, r, w, r, w] });
    tube(b, [[0, 0.762, 0], [0, 0.782, 0]], [0.088, 0.088], 12, r, { cap: 1, cap0: 1, flat: 1 });           // 난간 바닥
    for (let k = 0; k < 8; k++) { const a = k * 0.7854; box(b, Math.cos(a) * 0.082 - 0.003, 0.782, Math.sin(a) * 0.082 - 0.003, Math.cos(a) * 0.082 + 0.003, 0.815, Math.sin(a) * 0.082 + 0.003, g, { nb: 1 }); }
    tube(b, [[0, 0.782, 0], [0, 0.875, 0]], [0.044, 0.044], 8, y, { flat: 1 });                               // 등롱
    tube(b, [[0, 0.875, 0], [0, 0.885, 0], [0, 0.97, 0], [0, 1, 0]], [0.064, 0.064, 0.007, 0.002], 8, r, { cap0: 1, flat: 1 });
    box(b, 0.09, 0.03, -0.02, 0.1, 0.12, 0.02, hx('#4a3a30'), { nb: 1 });                                     // 문
    return b;
  }

  /* --- 건물: 창문 그림 한 장을 다 같이 쓴다 (512², 한 칸 64) ---
     줄 0~2: 벽+창(A), 줄 3~5: 유리벽(B), 줄 6: 1층 가게, 줄 7: 민무늬(벽 A·지붕·빨간 등·벽 B·따뜻한 등·네온).
     창 줄은 3줄씩만 있어서 벽을 3층 이하 띠로 잘라 붙인다(띠마다 무늬가 달라져 같은 건물이 덜 반복돼 보인다). */
  const FH = 3.3, CW = 2.9, SH = 4.4;       // 층 높이, 창 한 칸 너비, 1층 높이 (m)
  const PLAIN = { 0: [1 / 8, 1 / 16], 1: [4.5 / 8 + 1 / 16, 1 / 16], roof: [2.5 / 8, 1 / 16], red: [3.5 / 8, 1 / 16], warm: [6.5 / 8, 1 / 16], neon: [7.5 / 8, 1 / 16] };
  function bldTex() {
    const c = document.createElement('canvas'); c.width = c.height = 512; const g = c.getContext('2d'), r = rng(4117), S = 64;
    for (let row = 0; row < 6; row++) for (let cm = 0; cm < 8; cm++) {
      const x = cm * S, y = row * S, B = row >= 3, lit = r() < (B ? 0.3 : 0.4), warm = r() < 0.72, k = 0.55 + r() * 0.45;
      g.fillStyle = B ? '#121831' : '#262d50'; g.fillRect(x, y, S, S);
      if (!B) { g.fillStyle = '#1c2242'; g.fillRect(x, y, S, 4); g.fillStyle = '#2e3660'; g.fillRect(x, y + 4, S, 2); }      // 층 사이 띠
      const wx = B ? 3 : 11, wy = B ? 4 : 15, ww = S - 2 * wx, wh = B ? S - 9 : 36;
      const gg = g.createLinearGradient(0, y + wy, 0, y + wy + wh); gg.addColorStop(0, B ? '#26335c' : '#1d2748'); gg.addColorStop(1, B ? '#141c38' : '#10162c');
      g.fillStyle = gg; g.fillRect(x + wx, y + wy, ww, wh);                                                                    // 불 꺼진 유리(하늘빛이 살짝 비친다)
      if (lit) {
        g.globalAlpha = k; g.fillStyle = warm ? '#ffd98a' : '#bfe3ff'; g.fillRect(x + wx, y + wy, ww, wh);
        g.globalAlpha = k * 0.5; g.fillStyle = warm ? '#fff3cf' : '#eef8ff'; g.fillRect(x + wx, y + wy + wh * 0.55, ww, wh * 0.45);   // 아래쪽이 더 밝다
        if (r() < 0.45) { g.globalAlpha = 0.5; g.fillStyle = '#3a2f22'; g.fillRect(x + wx, y + wy, ww, wh * (0.2 + r() * 0.3)); }     // 블라인드
        g.globalAlpha = 1;
      }
      g.fillStyle = B ? '#0e1328' : '#1a2040'; g.fillRect(x + S / 2 - 1, y + wy, 2, wh);                                        // 창살
      if (B) g.fillRect(x, y + S - 5, S, 5);
    }
    const neon = ['#ff5a7a', '#4fd8ff', '#ffd35a', '#7dffb0', '#ff8a3d', '#c58bff'];
    for (let cm = 0; cm < 8; cm++) {
      const x = cm * S, y = 6 * S;
      g.fillStyle = '#161b34'; g.fillRect(x, y, S, S);
      g.fillStyle = neon[(cm * 5 + 1) % 6]; g.fillRect(x + 5, y + 7, S - 10, 9);                                                // 간판
      g.globalAlpha = 0.35; g.fillRect(x + 2, y + 4, S - 4, 15); g.globalAlpha = 1;
      const sg = g.createLinearGradient(0, y + 23, 0, y + 56), open = r() < 0.8, sc = r() < 0.6 ? ['#ffe9b8', '#d9a85a'] : ['#dff1ff', '#7fa8d6']; sg.addColorStop(0, open ? sc[0] : '#222b50'); sg.addColorStop(1, open ? sc[1] : '#161c38');
      g.fillStyle = sg; g.globalAlpha = open ? 0.55 + r() * 0.35 : 1; g.fillRect(x + 5, y + 23, S - 10, 33); g.globalAlpha = 1;   // 진열창
      if (open) { g.fillStyle = 'rgba(40,30,30,.45)'; for (let k = 0; k < 3; k++) g.fillRect(x + 8 + r() * 40, y + 40 + r() * 6, 5 + r() * 6, 16); }   // 안에 놓인 것들
      g.fillStyle = '#161b34'; g.fillRect(x + 24, y + 23, 2, 33); g.fillRect(x + 44, y + 23, 2, 33);
      g.fillStyle = '#0f1328'; g.fillRect(x, y + 58, S, 6);
    }
    ['#262d50', '#262d50', '#161a30', '#ff4a4a', '#121831', '#121831', '#ffe9b0', '#ff5a7a'].forEach((col, cm) => { g.fillStyle = col; g.fillRect(cm * S, 7 * S, S, S); });
    const t = new THREE.CanvasTexture(c); t.colorSpace = THREE.SRGBColorSpace; t.wrapS = THREE.RepeatWrapping; t.anisotropy = 8;
    return t;
  }
  // 창문 달린 상자. st 0: 벽+창, 1: 유리벽. shop 이면 맨 아래에 가게 층을 둔다. tint 는 건물마다 조금씩 다른 색조.
  function wbox(b, x0, x1, y0, y1, z0, z1, st, rnd, tint, shop) {
    const S = st * 3, pl = PLAIN[st];
    for (const [ax, az, bx, bz, w, sh] of [[x1, z1, x1, z0, z1 - z0, 1], [x0, z0, x0, z1, z1 - z0, 0.8], [x0, z1, x1, z1, x1 - x0, 0.92], [x1, z0, x0, z0, x1 - x0, 0.74]]) {
      const c = mul(tint, sh), cols = Math.max(1, Math.round(w / CW));
      const band = (ya, yb, r0, r1, nu) => { const u0 = Math.floor(rnd() * 8) / 8, u1 = u0 + nu / 8, v0 = 1 - r1 / 8, v1 = 1 - r0 / 8; b.quad([ax, ya, az], [bx, ya, bz], [bx, yb, bz], [ax, yb, az], c, [u0, v0], [u1, v0], [u1, v1], [u0, v1]); };
      let y = y0;
      if (shop) { b.quad([ax, y0 - 0.4, az], [bx, y0 - 0.4, bz], [bx, y0, bz], [ax, y0, az], mul(c, 0.6), pl, pl, pl, pl); band(y0, y0 + SH, 6, 7, Math.max(1, Math.round(w / SH))); y += SH; }
      let n = Math.max(1, Math.round((y1 - y) / FH)); const fh = (y1 - y) / n;
      while (n > 0) { const s = Math.floor(rnd() * 3), k = Math.min(3 - s, n); band(y, y + k * fh, S + s, S + s + k, cols); y += k * fh; n -= k; }
    }
    const rf = PLAIN.roof; b.quad([x0, y1, z1], [x1, y1, z1], [x1, y1, z0], [x0, y1, z0], mul(tint, 0.9), rf, rf, rf, rf);
  }
  // 민무늬 상자 (옥상 구조물·띠). what: PLAIN 의 이름
  function pbox(b, x0, y0, z0, x1, y1, z1, what, k) {
    const u = PLAIN[what], P = [[x0, y0, z0], [x1, y0, z0], [x1, y1, z0], [x0, y1, z0], [x0, y0, z1], [x1, y0, z1], [x1, y1, z1], [x0, y1, z1]], q = (a, bb, c, d, s) => b.quad(P[a], P[bb], P[c], P[d], [k * s, k * s, k * s], u, u, u, u);
    q(4, 5, 6, 7, 0.92); q(1, 0, 3, 2, 0.74); q(5, 1, 2, 6, 1); q(0, 4, 7, 3, 0.8); q(7, 6, 2, 3, 1.1);
  }
  const BLD_H = [16, 26, 38];             // 변형 0·1·2 가 어울리는 높이(m). 층 높이가 비슷해 보이도록 가까운 것을 고른다.
  function bld(type, vr, rnd) {
    const b = new Buf(true), H = BLD_H[vr % 3], tint = [[1, 1, 1], [0.84, 0.9, 1.05], [1.05, 0.95, 0.86], [0.8, 0.84, 0.95]][Math.floor(rnd() * 4)];
    let top = H;
    if (type === 0) {             // 판상형
      wbox(b, -5, 5, 0, H, -7, 7, 0, rnd, tint, true); pbox(b, -5.2, H, -7.2, 5.2, H + 0.5, 7.2, 0, 0.8);
      pbox(b, -2, H + 0.5, -5, 1.5, H + 3, -1.5, 0, 0.7); pbox(b, 1, H + 0.5, 2, 3, H + 1.6, 5, 'roof', 1.6); top = H + 3;
    } else if (type === 1) {      // 유리 탑 + 첨탑
      const h1 = H * 0.84;
      wbox(b, -4.5, 4.5, 0, h1, -4.5, 4.5, 1, rnd, tint, true); wbox(b, -3, 3, h1, H, -3, 3, 1, rnd, tint, false);
      pbox(b, -0.12, H, -0.12, 0.12, H + 4.6, 0.12, 'roof', 2.2); pbox(b, -0.25, H + 4.6, -0.25, 0.25, H + 5.1, 0.25, 'red', 1); top = H + 5.1;
    } else if (type === 2) {      // 낮고 넓은 건물 + 옥상 광고판
      const h = H * 0.8;
      wbox(b, -5.5, 5.5, 0, h, -9, 9, 0, rnd, tint, true); pbox(b, -5.7, h, -9.2, 5.7, h + 0.6, 9.2, 0, 0.75);
      pbox(b, 4.2, h + 0.6, -5, 4.5, h + 1.4, -4.7, 'roof', 2); pbox(b, 4.2, h + 0.6, 4.7, 4.5, h + 1.4, 5, 'roof', 2);
      pbox(b, 4.1, h + 1.4, -6, 4.6, H, 6, 'roof', 1.4); pbox(b, 4.6, h + 1.7, -5.7, 4.68, H - 0.3, 5.7, 'neon', 1); top = H;
    } else if (type === 3) {      // 계단식 탑
      const h1 = H * 0.56, h2 = H * 0.84;
      wbox(b, -5.5, 5.5, 0, h1, -6, 6, 0, rnd, tint, true); wbox(b, -4, 4, h1, h2, -4.5, 4.5, 0, rnd, tint, false); wbox(b, -2.6, 2.6, h2, H, -3, 3, 0, rnd, tint, false);
      pbox(b, -5.7, h1, -6.2, 5.7, h1 + 0.35, 6.2, 0, 0.75); pbox(b, -4.15, h2, -4.65, 4.15, h2 + 0.3, 4.65, 0, 0.75); pbox(b, -0.2, H, -0.2, 0.2, H + 0.7, 0.2, 'red', 1); top = H + 0.7;
    } else if (type === 4) {      // 탑 + 낮은 별관
      wbox(b, -4, 4, 0, H, -6.5, 1.5, 1, rnd, tint, true); wbox(b, -4.4, 4.4, 0, H * 0.42, 1.5, 8.5, 0, rnd, tint, true);
      pbox(b, -4.2, H, -6.7, 4.2, H + 0.4, 1.7, 1, 1.5); pbox(b, -4.6, H * 0.42, 1.3, 4.6, H * 0.42 + 0.4, 8.7, 0, 0.75); pbox(b, -1.5, H + 0.4, -4, 1.5, H + 1.8, -1, 'roof', 1.6); top = H + 1.8;
    } else {                      // 네온 띠를 두른 탑 + 물탱크
      const h = H - 1.6;
      wbox(b, -5, 5, 0, h, -5, 5, 0, rnd, tint, true); pbox(b, -5.15, h, -5.15, 5.15, h + 0.45, 5.15, 'neon', 1); pbox(b, -4.6, h + 0.45, -4.6, 4.6, h + 0.8, 4.6, 0, 0.7);
      pbox(b, -3, h + 0.8, -1, -0.5, h + 1.6, 3, 'roof', 1.6); pbox(b, 1, h + 0.8, -3, 2.6, H, -1.4, 'roof', 2.2); top = H;
    }
    const k = 1 / top; for (let i = 0; i < b.p.length; i++) b.p[i] *= k;
    return b;
  }

  /* --- 실제 크기 사물 (unit 'm') --- */
  function post() {             // 시선유도봉
    const b = new Buf(), w = hx('#f2f2f0'), r = hx('#e5484d');
    tube(b, [[0, -0.3, 0], [0, 0.58, 0], [0, 0.76, 0], [0, 0.9, 0]], [0.062, 0.056, 0.055, 0.052], 6, w, { seg: [w, r, w], cap: 1 });
    return b;
  }
  function guard() {            // 가드레일 4 m: 물결 단면 철판 + 기둥 둘
    const b = new Buf(), c = hx('#cdd3da'), d = hx('#aab1bb'), pc = hx('#8d95a0');
    extrude(b, [[-0.015, 0.47], [0, 0.47], [0.06, 0.505], [0.06, 0.58], [0.015, 0.63], [0.06, 0.68], [0.06, 0.755], [0, 0.79], [-0.015, 0.79]], -2.01, 2.01, [d, d, c, d, c, c, c, d, d]);
    for (const z of [-1, 1]) box(b, -0.13, -0.3, z - 0.04, -0.015, 0.76, z + 0.04, pc, { nb: 1 });
    return b;
  }
  function wall(lod, rnd) {     // 제주 현무암 돌담 4 m
    const b = new Buf(), j = a => (rnd() - 0.5) * 2 * a, d0 = hx('#292b30'), d1 = hx('#474a52'), d2 = hx('#70747d');
    if (lod) {
      const n = 4; let h0 = 0.9;
      for (let i = 0; i < n; i++) {
        const z0 = -2 + i * 4 / n, z1 = z0 + 4 / n, h1 = i === n - 1 ? 0.9 : 0.82 + rnd() * 0.16, c = mix(d0, d1, 0.4 + rnd() * 0.6);
        hexa(b, [[-0.27, -0.3, z0], [0.27, -0.3, z0], [0.2, h0, z0], [-0.2, h0, z0], [-0.27, -0.3, z1], [0.27, -0.3, z1], [0.2, h1, z1], [-0.2, h1, z1]], { side: c, top: mix(d1, d2, 0.5 + rnd() * 0.4), front: mul(c, 1.1) }, { nb: 1 });
        h0 = h1;
      }
      return b;
    }
    box(b, -0.13, -0.3, -2, 0.13, 0.62, 2, d0, { nb: 1 });      // 돌 틈으로 보이는 속
    for (const [n, y, ry, rx] of [[6, 0.16, 0.22, 0.27], [6, 0.49, 0.2, 0.24], [5, 0.78, 0.17, 0.2]]) {
      const st = 4 / n, off = y === 0.49 ? st / 2 : 0;
      for (let k = 0; k < n; k++) {
        const z = -2 + st * (k + 0.5) + off + j(0.06), tint = rnd();
        if (z > 2.05) continue;
        blob(b, { c: [j(0.03), y + j(0.03), Math.min(z, 1.98 - st * 0.3)], r: [rx * (1 + j(0.12)), ry * (1 + j(0.15)), st * 0.56 * (1 + j(0.12))], d: 0, rnd, amp: 0.22, jit: 1, flat: 1, fj: 0.08,
          fcol: fn => fn[1] > 0.3 ? mix(d1, d2, tint * 0.6 + 0.3 * fn[1]) : mix(d0, d1, tint * 0.7 + 0.2) });
      }
    }
    return b;
  }
  function fence(rnd) {         // 목장 울타리 4 m
    const b = new Buf(), p = hx('#7c5e3e'), r1 = hx('#a07c52'), r2 = hx('#93714a');
    for (const z of [-1, 1]) { const m = b.mark(); box(b, -0.06, -0.3, -0.06, 0.06, 1.15, 0.06, { side: p, top: mul(p, 1.35) }, { nb: 1 }); b.xf(m, M4(0, 0, z, (rnd() - 0.5) * 0.06, rnd() * 0.5, (rnd() - 0.5) * 0.06)); }
    box(b, 0.06, 0.84, -2.02, 0.1, 0.96, 2.02, { side: r1, top: mul(r1, 1.2) }); box(b, 0.06, 0.42, -2.02, 0.1, 0.54, 2.02, { side: r2, top: mul(r2, 1.2) });
    return b;
  }
  function barrier(col) {       // 경기용 플라스틱 방호벽 4 m (2 m 짜리 둘)
    const b = new Buf(), c = hx(col), hi = mix(c, [1, 1, 1], 0.3), lo = mul(c, 0.62), st = col === '#d7dbe2' ? hx('#e5484d') : hx('#f1f3f6');
    const prof = [[-0.26, -0.1], [0.26, -0.1], [0.26, 0.12], [0.13, 0.3], [0.115, 0.5], [0.1, 0.72], [0.09, 0.92], [0.07, 1], [-0.07, 1], [-0.09, 0.92], [-0.1, 0.72], [-0.115, 0.5], [-0.13, 0.3], [-0.26, 0.12]];
    for (const z0 of [-1.98, 0.02]) extrude(b, prof, z0, z0 + 1.96, [lo, lo, lo, c, st, c, hi, hi, hi, c, st, c, lo, lo], { skip: [0], caps: 1, capc: mul(c, 0.8) });
    return b;
  }
  function bench() {            // 공원 벤치: 길이 1.7 m (Z 방향), 앉는 쪽이 +X
    const b = new Buf(), w1 = hx('#9a7248'), w2 = hx('#86633f'), m = hx('#3d4450');
    for (let k = 0; k < 3; k++) box(b, -0.02 + k * 0.15, 0.43, -0.85, 0.11 + k * 0.15, 0.47, 0.85, { side: k % 2 ? w2 : w1, top: mul(k % 2 ? w2 : w1, 1.2) });
    for (let k = 0; k < 2; k++) { const s = b.mark(); box(b, -0.02, 0, -0.85, 0.02, 0.13, 0.85, { side: k ? w1 : w2, front: mul(k ? w1 : w2, 1.15) }); b.xf(s, M4(-0.07 - k * 0.045, 0.6 + k * 0.17, 0, 0, 0, 0.26)); }
    for (const z of [-0.68, 0.68]) {
      box(b, 0.34, -0.3, z - 0.025, 0.39, 0.43, z + 0.025, m, { nb: 1 }); box(b, -0.03, 0.39, z - 0.025, 0.39, 0.43, z + 0.025, m);
      const s = b.mark(); box(b, -0.025, -0.3, -0.025, 0.025, 0.93, 0.025, m, { nb: 1 }); b.xf(s, M4(-0.02, 0, z, 0, 0, 0.2));
    }
    return b;
  }

  /* --- 종류 표 --- */
  const TR = { unit: 'h', variants: 3, shadow: true, rot: true, lods: 2 }, SM = { unit: 'h', variants: 3, shadow: true, rot: true, lods: 2 };
  const ONE = { unit: 'h', variants: 1, shadow: true, rot: false, lods: 1 }, GL = { unit: 'h', variants: 1, shadow: false, rot: false, lods: 1 };
  const BL = { unit: 'h', variants: 3, shadow: true, rot: false, lods: 1, hd: BLD_H }, LN = { unit: 'm', variants: 1, len: 4, shadow: true, rot: false, lods: 1 };
  const INFO = {
    tree: TR, tree2: TR, treeA: TR, treeB: TR, treeC: TR, treeC2: TR, treeF: TR, treeN: TR, pine: TR, pineS: TR, treeP: TR,
    bush: SM, bushA: SM, rock: SM, rockS: SM, rockB: SM, reed: { unit: 'h', variants: 3, shadow: false, rot: true, lods: 2 },
    lamp: ONE, lampN: ONE, 'lampN:glow': GL, 'lampN:pool': GL, turbine: Object.assign({ hub: HUB }, ONE), 'turbine:rotor': ONE, lighthouse: ONE,
    bld0: BL, bld1: BL, bld2: BL, bld3: BL, bld4: BL, bld5: BL,
    post: { unit: 'm', variants: 1, shadow: false, rot: true, lods: 1 }, guard: LN, wall: Object.assign({}, LN, { variants: 3, lods: 2 }), fence: Object.assign({}, LN, { variants: 2 }),
    barrierR: LN, barrierW: LN, barrierB: LN, bench: { unit: 'm', variants: 1, shadow: true, rot: false, lods: 1 }
  };
  const FIT = /^(tree|pine|bush|rock|reed)/;
  function build(kind, vr, lod) {
    const rnd = rng(hash(kind + '#' + vr) + 11);
    if (LEAF[kind]) return broadleaf(kind, vr, lod, rnd);
    if (kind === 'pine' || kind === 'pineS') return pine(vr, lod, rnd, kind === 'pineS');
    if (kind === 'treeP') return palm(vr, lod, rnd);
    if (kind === 'bush' || kind === 'bushA') return bush(kind, vr, lod, rnd);
    if (kind.startsWith('rock')) return rock(kind, vr, lod, rnd);
    if (kind === 'reed') return reed(vr, lod, rnd);
    if (kind === 'lamp' || kind === 'lampN') return lamp(kind === 'lampN');
    if (kind === 'lampN:glow') return lampGlow();
    if (kind === 'lampN:pool') return lampPool();
    if (kind === 'turbine') return turbine();
    if (kind === 'turbine:rotor') return rotor();
    if (kind === 'lighthouse') return lighthouse();
    if (kind.startsWith('bld')) return bld(+kind[3], vr, rnd);
    if (kind === 'post') return post();
    if (kind === 'guard') return guard();
    if (kind === 'wall') return wall(lod, rnd);
    if (kind === 'fence') return fence(rnd);
    if (kind.startsWith('barrier')) return barrier({ R: '#d9434a', W: '#d7dbe2', B: '#2563d9' }[kind[7]]);
    if (kind === 'bench') return bench();
    throw new Error('T3Props: 모르는 종류 ' + kind);
  }
  const GEO = {}, MAT = {}, TEX = {};
  function geo(kind, variant, lod) {
    const I = INFO[kind]; if (!I) throw new Error('T3Props: 모르는 종류 ' + kind);
    const v = ((variant | 0) % I.variants + I.variants) % I.variants, l = Math.min(lod | 0, I.lods - 1), key = kind + '|' + v + '|' + l;
    return GEO[key] || (GEO[key] = finish(build(kind, v, l), FIT.test(kind)));
  }

  /* --- 재질 --- */
  function glowTex() {
    const c = document.createElement('canvas'); c.width = c.height = 128; const g = c.getContext('2d'), rg = g.createRadialGradient(64, 64, 2, 64, 64, 64);
    g.fillStyle = '#000'; g.fillRect(0, 0, 128, 128);
    rg.addColorStop(0, '#fff6dc'); rg.addColorStop(0.1, '#ffdf9e'); rg.addColorStop(0.28, '#7a5a2c'); rg.addColorStop(0.6, '#22180a'); rg.addColorStop(1, '#000000');
    g.fillStyle = rg; g.fillRect(0, 0, 128, 128);
    const t = new THREE.CanvasTexture(c); t.colorSpace = THREE.SRGBColorSpace; return t;
  }
  function mat(kind) {
    const k = kind.startsWith('bld') ? 'bld' : kind === 'lampN:glow' || kind === 'lampN:pool' ? kind : 'std';
    if (MAT[k]) return MAT[k];
    if (k === 'std') return MAT[k] = new THREE.MeshLambertMaterial({ vertexColors: true });
    // 건물은 조명과 상관없이 창이 빛나야 해서 빛을 안 받는 재질. 면마다 밝기는 꼭짓점 색에 구워 넣었다.
    if (k === 'bld') return MAT[k] = new THREE.MeshBasicMaterial({ vertexColors: true, map: TEX.bld || (TEX.bld = bldTex()) });
    const glow = TEX.glow || (TEX.glow = glowTex());
    if (k === 'lampN:glow') return MAT[k] = new THREE.MeshBasicMaterial({ vertexColors: true, map: glow, blending: THREE.AdditiveBlending, transparent: true, depthWrite: false, side: THREE.DoubleSide, toneMapped: false, fog: false });
    return MAT[k] = new THREE.MeshBasicMaterial({ vertexColors: true, map: glow, blending: THREE.AdditiveBlending, transparent: true, opacity: 0.55, depthWrite: false, toneMapped: false, fog: false, polygonOffset: true, polygonOffsetFactor: -2, polygonOffsetUnits: -2 });
  }

  /* --- 아치: 길을 가로지르는 문 (실제 크기). 기둥 안쪽 너비 9.3 m, 현수막 아래 4.8 m, 전체 높이 6.6 m --- */
  const ARCH = {
    finish: { text: 'FINISH', bg: '#15181d', fg: '#ffffff', acc: '#f2c230' }, kom: { text: 'KOM', bg: '#e5484d', fg: '#ffffff', acc: '#e5484d' },
    sprint: { text: 'SPRINT', bg: '#22b07d', fg: '#ffffff', acc: '#22b07d' }, end: { text: '끝', bg: '#6b7280', fg: '#ffffff', acc: '#6b7280' }
  };
  function bannerTex(type) {
    const A = ARCH[type], c = document.createElement('canvas'); c.width = 1024; c.height = 176; const g = c.getContext('2d'), W = 1024, H = 176;
    g.fillStyle = A.bg; g.fillRect(0, 0, W, H);
    if (type === 'finish') { for (const x0 of [0, W - 264]) for (let i = 0; i < 6; i++) for (let k = 0; k < 4; k++) { g.fillStyle = (i + k) % 2 ? '#f4f4f4' : '#15181d'; g.fillRect(x0 + i * 44, k * 44, 44, 44); } }
    else if (type === 'kom') { g.fillStyle = '#ffffff'; g.fillRect(0, 0, 250, H); g.fillRect(W - 250, 0, 250, H); g.fillStyle = '#e5484d'; for (const x0 of [0, W - 250]) for (let i = 0; i < 4; i++) for (let k = 0; k < 3; k++) { g.beginPath(); g.arc(x0 + 34 + i * 60 + (k % 2) * 30 - 8, 30 + k * 58, 19, 0, 6.3); g.fill(); } }
    else if (type === 'sprint') { g.fillStyle = 'rgba(255,255,255,.9)'; for (const s of [-1, 1]) for (let i = 0; i < 3; i++) { const x = s < 0 ? 60 + i * 64 : W - 60 - i * 64; g.beginPath(); g.moveTo(x - s * 26, 22); g.lineTo(x + s * 30, H / 2); g.lineTo(x - s * 26, H - 22); g.lineTo(x - s * 58, H - 22); g.lineTo(x - s * 2, H / 2); g.lineTo(x - s * 58, 22); g.fill(); } }
    else { g.fillStyle = 'rgba(255,255,255,.22)'; for (const x0 of [0, W - 240]) for (let i = -2; i < 6; i++) { g.beginPath(); g.moveTo(x0 + i * 60, H); g.lineTo(x0 + i * 60 + 30, H); g.lineTo(x0 + i * 60 + 120, 0); g.lineTo(x0 + i * 60 + 90, 0); g.fill(); } g.fillStyle = A.bg; g.fillRect(240, 0, W - 480, H); }
    g.fillStyle = 'rgba(0,0,0,.28)'; g.fillRect(0, H - 10, W, 10); g.fillStyle = 'rgba(255,255,255,.14)'; g.fillRect(0, 0, W, 8);
    g.fillStyle = A.fg; g.font = '900 128px system-ui, "Segoe UI", "Malgun Gothic", sans-serif'; g.textAlign = 'center'; g.textBaseline = 'middle';
    g.fillText(A.text, W / 2, H / 2 + 6);
    const t = new THREE.CanvasTexture(c); t.colorSpace = THREE.SRGBColorSpace; t.anisotropy = 8; return t;
  }
  function arch(type) {
    const A = ARCH[type] || ARCH.end, key = ARCH[type] ? type : 'end';
    if (!GEO['arch|' + key]) {
      const b = new Buf(), w = hx('#e9edf2'), g = hx('#b9c1cc'), d = hx('#2a2f38'), ac = hx(A.acc);
      for (const s of [-1, 1]) {
        const x0 = s * 4.65, x1 = s * 5.25, xa = Math.min(x0, x1), xb = Math.max(x0, x1);
        box(b, s < 0 ? xa - 0.3 : xa, -0.3, -0.75, s < 0 ? xb : xb + 0.3, 0.28, 0.75, d, { nb: 1 });   // 받침(무게추). 길 쪽으로는 튀어나오지 않는다
        box(b, xa, 0.28, -0.3, xb, 1.5, 0.3, ac); box(b, xa, 1.5, -0.3, xb, 1.62, 0.3, d);     // 기둥 아래 색 띠
        box(b, xa, 1.62, -0.3, xb, 4.8, 0.3, { side: w, front: s < 0 ? g : w });
      }
      box(b, -5.25, 4.8, -0.3, 5.25, 6.6, 0.3, { side: d, top: hx('#3a404b') });                // 가로 보 (앞뒤에 현수막을 붙인다)
      for (const x of [-3.5, 0, 3.5]) box(b, x - 0.22, 6.6, -0.12, x + 0.22, 6.72, 0.12, hx('#f4f4f4'), { nb: 1 });   // 위쪽 조명 상자
      GEO['arch|' + key] = finish(b, false);
      MAT['arch|' + key] = new THREE.MeshLambertMaterial({ map: TEX['arch|' + key] = bannerTex(key), emissive: 0xffffff, emissiveMap: TEX['arch|' + key], emissiveIntensity: 0.3 });   // 밤에도 글자가 읽히게 조금 빛난다
      GEO.banner = GEO.banner || new THREE.PlaneGeometry(10.5, 1.8);
    }
    const grp = new THREE.Group(), frame = new THREE.Mesh(GEO['arch|' + key], mat('std')), f = new THREE.Mesh(GEO.banner, MAT['arch|' + key]), k = new THREE.Mesh(GEO.banner, MAT['arch|' + key]);
    f.position.set(0, 5.7, 0.31); k.position.set(0, 5.7, -0.31); k.rotation.y = Math.PI;
    frame.castShadow = true; frame.receiveShadow = true; grp.add(frame, f, k); grp.userData = { type: key, frame, banners: [f, k] };
    return grp;
  }

  /* --- 거리 표지판: 파란 판 + 기둥, 높이 2.6 m, 글자는 +Z 를 본다 --- */
  function sign(text) {
    if (!GEO.sign) {
      const b = new Buf(), p = hx('#7b828d'), back = hx('#565d68');
      tube(b, [[0, -0.3, 0], [0, 1.75, 0]], [0.04, 0.04], 6, p);
      box(b, -0.75, 1.7, -0.025, 0.75, 2.6, 0.02, { side: back, top: back });
      GEO.sign = finish(b, false); GEO.signFace = new THREE.PlaneGeometry(1.5, 0.9);
    }
    const key = 'sign|' + text;
    if (!MAT[key]) {
      const c = document.createElement('canvas'); c.width = 320; c.height = 192; const g = c.getContext('2d');
      g.fillStyle = '#f4f6f8'; g.fillRect(0, 0, 320, 192); g.fillStyle = '#1f6feb'; g.beginPath(); g.roundRect ? g.roundRect(8, 8, 304, 176, 20) : g.rect(8, 8, 304, 176); g.fill();
      g.fillStyle = '#fff'; g.font = '800 96px system-ui, "Segoe UI", "Malgun Gothic", sans-serif'; g.textAlign = 'center'; g.textBaseline = 'middle'; g.fillText(text, 160, 102, 280);
      const t = new THREE.CanvasTexture(c); t.colorSpace = THREE.SRGBColorSpace; t.anisotropy = 4;
      MAT[key] = new THREE.MeshLambertMaterial({ map: t, emissive: 0xffffff, emissiveMap: t, emissiveIntensity: 0.2 });
    }
    const grp = new THREE.Group(), pole = new THREE.Mesh(GEO.sign, mat('std')), face = new THREE.Mesh(GEO.signFace, MAT[key]);
    face.position.set(0, 2.15, 0.022); pole.castShadow = true; grp.add(pole, face); grp.userData = { text, pole, face };
    return grp;
  }

  return {
    geo, mat, arch, sign,
    info: kind => INFO[kind] || null,
    kinds: Object.keys(INFO),
    tris: g => (g.index ? g.index.count : g.attributes.position.count) / 3
  };
})();
