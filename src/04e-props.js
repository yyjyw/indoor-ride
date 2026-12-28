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
  function Buf(uv) { this.p = []; this.n = []; this.c = []; this.u = uv ? [] : null; this.b = uv ? [] : null; }      // b: 늘 카메라를 보는 잎 판(card)의 꼭짓점마다 [가운데까지의 벡터, 반 크기]. 다른 면은 0
  // 법선을 안 주면 면 법선(각진 면)을 쓴다
  Buf.prototype.tri = function (a, b, c, ca, cb, cc, na, nb, nc, ua, ub, uc) {
    if (!na) na = nb = nc = nrm(cross(sub(b, a), sub(c, a))); else if (!nb) nb = nc = na;
    cb = cb || ca; cc = cc || ca;
    this.p.push(a[0], a[1], a[2], b[0], b[1], b[2], c[0], c[1], c[2]);
    this.n.push(na[0], na[1], na[2], nb[0], nb[1], nb[2], nc[0], nc[1], nc[2]);
    this.c.push(ca[0], ca[1], ca[2], cb[0], cb[1], cb[2], cc[0], cc[1], cc[2]);
    if (this.u) { ua = ua || UV0; ub = ub || ua; uc = uc || ua; this.u.push(ua[0], ua[1], ub[0], ub[1], uc[0], uc[1]); this.b.push(0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0); }
  };
  Buf.prototype.leaf = function (a, b, c, ca, cb, cc, n) { this.tri(a, b, c, ca, cb, cc, n, n, n); this.tri(a, c, b, ca, cc, cb, n, n, n); };   // 얇은 잎: 양면. 두 면에 같은 법선을 줘서 어느 쪽에서 봐도 밝기가 같다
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
    const p = b.p, n = b.n, c = b.c, u = b.u, w = b.b && b.b.some(x => x) ? b.b : null, W = [];
    if (fit) { let my = 0; for (let i = 1; i < p.length; i += 3) if (p[i] > my) my = p[i]; const k = 1 / (my || 1); for (let i = 0; i < p.length; i++) p[i] *= k; if (w) for (let i = 0; i < w.length; i++) w[i] *= k; }
    const map = new Map(), idx = [], P = [], N = [], C = [], U = [], q = x => Math.round(x * 2e4);
    for (let i = 0, nv = p.length / 3; i < nv; i++) {
      const a = i * 3, key = q(p[a]) + ',' + q(p[a + 1]) + ',' + q(p[a + 2]) + ',' + Math.round(n[a] * 100) + ',' + Math.round(n[a + 1] * 100) + ',' + Math.round(n[a + 2] * 100) + ',' + Math.round(c[a] * 500) + ',' + Math.round(c[a + 1] * 500) + ',' + Math.round(c[a + 2] * 500) + (u ? ',' + q(u[i * 2]) + ',' + q(u[i * 2 + 1]) : '') + (w && w[i * 4 + 3] ? ',' + q(w[i * 4]) + ',' + q(w[i * 4 + 1]) + ',' + q(w[i * 4 + 2]) : '');
      let k = map.get(key);
      if (k === undefined) { k = P.length / 3; map.set(key, k); P.push(p[a], p[a + 1], p[a + 2]); N.push(n[a], n[a + 1], n[a + 2]); C.push(c[a], c[a + 1], c[a + 2]); if (u) U.push(u[i * 2], u[i * 2 + 1]); if (w) W.push(w[i * 4], w[i * 4 + 1], w[i * 4 + 2], w[i * 4 + 3]); }
      idx.push(k);
    }
    const g = new THREE.BufferGeometry();
    g.setAttribute('position', new THREE.Float32BufferAttribute(P, 3)); g.setAttribute('normal', new THREE.Float32BufferAttribute(N, 3)); g.setAttribute('color', new THREE.Float32BufferAttribute(C, 3));
    if (u) g.setAttribute('uv', new THREE.Float32BufferAttribute(U, 2)); if (u) g.setAttribute('aB', new THREE.Float32BufferAttribute(w ? W : new Float32Array(P.length / 3 * 4), 4));      // 판이 없는 나무(침엽수)도 0 으로 채워 둔다. 비워 두면 WebGL 이 넷째 값을 1 로 읽는다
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

  /* --- 잎 뭉치 ---
     수관은 작은 잎 덩이 여럿으로 만든다. 덩이 하나(lump)는 공 여러 개를 합친 겉모양이라 그것만으로도 올록볼록하다.
     법선은 수관 가운데에서 바깥을 보는 쪽으로 섞는다(sph). 그래서 면이 각져 보이지 않고 수관 전체가 한 덩어리처럼 부드럽게 밝아진다.
     색에는 그늘을 미리 칠해 둔다: 골짜기·다른 덩이에 묻힌 곳·아랫면은 어둡게, 위쪽과 바깥 끝은 밝고 살짝 따뜻하게. */
  const dot = (a, b) => a[0] * b[0] + a[1] * b[1] + a[2] * b[2];
  // pal [어두운, 중간, 밝은] 에서 t(0~1)로 고른다. 맨 밝은 끝은 햇빛을 받아 살짝 누렇게
  const grad = (pal, t) => { t = cl(t, 0, 1); const c = t < 0.5 ? mix(pal[0], pal[1], t * 2) : mix(pal[1], pal[2], t * 2 - 1); return t > 0.76 ? mix(c, [c[0] * 1.14 + 0.012, c[1] * 1.06 + 0.006, c[2] * 0.84], (t - 0.76) * 2.4) : c; };
  const nat = p => p.map(c => c[1] > c[0] && c[1] > c[2] ? [c[0] * 0.5 + c[1] * 0.3, c[1] * 0.8, c[2] * 0.55 + c[1] * 0.045] : c);      // 청록이 도는 초록을 햇빛 받은 잎처럼 누런 초록 쪽으로
  const mixPal = (a, b, t) => [mix(a[0], b[0], t), mix(a[1], b[1], t), mix(a[2], b[2], t)];
  /* 덩이의 꼴을 정한다. m: { c 중심, r [rx,ry,rz], d 쪼갬 단계(0: 20면, 1: 80면), nl 혹 개수, jit 꼭짓점마다 들쭉날쭉한 정도, under 아래쪽 납작하게 }
     m.rad(ux,uy,uz): 그 방향의 반지름(0~1), m.in(p): 점이 덩이 속에 넉넉히 묻혔는가 (가려진 면을 뺄 때 쓴다) */
  function shape(m, rnd) {
    const nl = m.nl === undefined ? (m.d ? 6 : 0) : m.nl, L = [], ph = rnd() * 6.28, un = m.under || 1, safe = m.d ? 0.8 : 0.58, base = 0.7; let mx = base;
    for (let k = 0; k < nl; k++) { const y = 0.92 - 1.5 * (k + 0.5) / nl + (rnd() - 0.5) * 0.25, a = ph + k * 2.4 + (rnd() - 0.5) * 0.7, h = Math.sqrt(Math.max(0, 1 - y * y)), l = [Math.cos(a) * h, y, Math.sin(a) * h, 0.44 + rnd() * 0.14, 0.42 + rnd() * 0.16]; L.push(l); mx = Math.max(mx, l[3] + l[4]); }
    m.jit = m.jit === undefined ? (nl ? 0.06 : 0.1) : m.jit; m.under = un;
    m.rad = (ux, uy, uz) => { let r = base; for (const l of L) { const uc = (ux * l[0] + uy * l[1] + uz * l[2]) * l[3], dd = l[4] * l[4] - l[3] * l[3] + uc * uc; if (uc > 0 && dd > 0) r = Math.max(r, uc + Math.sqrt(dd)); } return r / mx; };
    m.lo = base / mx;
    m.in = p => { const x = (p[0] - m.c[0]) / m.r[0], y = (p[1] - m.c[1]) / (m.r[1] * (p[1] < m.c[1] ? un : 1)), z = (p[2] - m.c[2]) / m.r[2], l = Math.hypot(x, y, z); return l < 1e-6 || l < m.rad(x / l, y / l, z / l) * (1 - m.jit) / (1 + m.jit) * safe; };
    return m;
  }
  // 덩이 하나를 넣는다. sh(p, n, ao) → [색, 법선] (ao: 0 골짜기 ~ 1 혹 끝), keep(p,q,r) false 면 그 면은 뺀다
  function lump(b, m, rnd, sh, keep, cell) {
    const I = ico(m.d || 0), V = I.v, F = I.f, nv = V.length / 3, P = [], N = [], S = [], A = [], cy = Math.cos(m.yaw || 0), sy = Math.sin(m.yaw || 0), ct = Math.cos(m.tilt || 0), st = Math.sin(m.tilt || 0);
    for (let i = 0; i < nv; i++) {
      const vx = V[i * 3], vy0 = V[i * 3 + 1], vz0 = V[i * 3 + 2], vy = vy0 * ct - vz0 * st, vz = vy0 * st + vz0 * ct, ux = vx * cy + vz * sy, uy = vy, uz = vz * cy - vx * sy, r0 = m.rad(ux, uy, uz), dl = (rnd() - 0.5) * 2 * m.jit, r = r0 * (1 + dl) / (1 + m.jit);
      P.push([m.c[0] + ux * m.r[0] * r, m.c[1] + (uy < 0 ? uy * m.under : uy) * m.r[1] * r, m.c[2] + uz * m.r[2] * r]); N.push([0, 0, 0]); A.push(m.lo < 0.99 ? cl((r0 - m.lo) / (1 - m.lo), 0, 1) * 0.8 + (0.5 + dl / (m.jit || 1) * 0.5) * 0.2 : 0.55 + dl / (m.jit || 1) * 0.12);
    }
    for (let i = 0; i < F.length; i += 3) { const a = F[i], bb = F[i + 1], c = F[i + 2], fn = cross(sub(P[bb], P[a]), sub(P[c], P[a])); for (const k of [a, bb, c]) { N[k][0] += fn[0]; N[k][1] += fn[1]; N[k][2] += fn[2]; } }
    for (let i = 0; i < nv; i++) S.push(sh(P[i], nrm(N[i]), A[i]));
    for (let i = 0; i < F.length; i += 3) {
      const a = F[i], bb = F[i + 1], c = F[i + 2];
      if (keep && !keep(P[a], P[bb], P[c])) continue;
      let U = []; if (cell !== undefined) { const t = i * 2.4; U = [0, 2.094, 4.189].map(o => { const q = CELL(cell, 0.5 + 0.4 * Math.cos(t + o), 0.5 + 0.4 * Math.sin(t + o)); return [q[0] + 2, q[1]]; }); }      // uv + 2: 무늬는 입히되 오려 내지 않는 면(수관의 속)
      b.tri(P[a], P[bb], P[c], S[a][0], S[bb][0], S[c][0], S[a][1], S[bb][1], S[c][1], U[0], U[1], U[2]);
    }
  }
  /* 잎 덩이들을 한 수관으로 칠해 넣는다. M: 덩이들(+ pal, tint),
     P: { c 수관 가운데(법선의 기준), pal, rnd, sph 법선을 수관 쪽으로 섞는 몫, dark 그늘의 세기(꽃은 약하게), floor 이 높이 아래 면은 뺀다 } */
  function foliage(b, M, P) {
    const rnd = P.rnd, C = P.c, sph = P.sph === undefined ? 0.72 : P.sph, dark = P.dark === undefined ? 1 : P.dark; let y0 = 9, y1 = -9;
    for (const m of M) { if (!m.rad) shape(m, rnd); y0 = Math.min(y0, m.c[1] - m.r[1] * m.under); y1 = Math.max(y1, m.c[1] + m.r[1]); }
    const em = (p, q, k) => sq((p[0] - q.c[0]) / (q.r[0] * k)) + sq((p[1] - q.c[1]) / (q.r[1] * k * (p[1] < q.c[1] ? q.under : 1))) + sq((p[2] - q.c[2]) / (q.r[2] * k));
    M.forEach((m, i) => {
      const pal = m.pal || P.pal, tint = m.tint || 0;
      const ins = p => { for (let k = 0; k < M.length; k++) if (k !== i && M[k].in(p)) return true; return false; };
      const sh = (p, nl, ao) => {
        let oc = 0; for (let k = 0; k < M.length; k++) if (k !== i) { const e = em(p, M[k], 1.06); if (e < 1) oc += 1 - e; }      // 다른 덩이에 묻힌 정도
        oc = Math.min(1, oc * 1.3);
        const n = nrm(mix(nl, nrm(sub(p, C)), sph)), h = (p[1] - y0) / (y1 - y0 || 1), k = 1 - dark * (1 - (0.84 + 0.16 * ao) * (1 - 0.32 * oc) * (n[1] < 0 ? 1 + 0.15 * n[1] : 1));
        return [mul(grad(pal, 0.52 + (P.ct || 1) * (0.13 * n[1] + 0.3 * (h - 0.5)) + 0.34 * (ao - 0.5) - 0.3 * oc * dark + tint + (rnd() - 0.5) * 0.05), k * (P.dim || 1)), n];
      };
      lump(b, m, rnd, sh, (p, q, r) => !(ins(p) && ins(q) && ins(r)) && !(P.floor !== undefined && p[1] < P.floor && q[1] < P.floor && r[1] < P.floor), P.cell);
    });
  }
  /* 잎 판: 덩이 겉에 얹는 네모 판. 잎 무늬(leafTex)의 빈 곳을 셰이더(leafy)가 오려 내서 잎이 하나하나 달린 것처럼 보인다.
     uv 가 (0,0) 이면 오려 내지 않는 보통 면이라, 줄기와 잎을 한 번에 그린다. 양면 재질로 그리되 뒷면에서도 법선을 뒤집지 않아(수관 쪽으로 섞은 법선) 밝기가 이어진다.
     n: 덩이마다 판 수(작은 덩이는 0.55 n), cell: 무늬 칸, size: 판의 반 크기(덩이 반지름에 대한 비율) */
  const CELL = (c, u, v) => [((c % 4) + 0.015 + u * 0.97) / 4, 1 - ((c >> 2) + 0.015 + (1 - v) * 0.97) / 2];      // 무늬 한 장 = 가로 4칸 × 세로 2칸
  function card(b, c, sx, up, n, cell, cb, ct, face) {      // c 가운데, sx·up 반쪽 벡터, cb·ct 아래·위 색, face: 늘 카메라를 보게 한다(leafy 의 셰이더). 비스듬히 누운 판에서 무늬가 붓 자국처럼 늘어지지 않는다
    const P = (a, d) => [c[0] + sx[0] * a + up[0] * d, c[1] + sx[1] * a + up[1] * d, c[2] + sx[2] * a + up[2] * d], A = P(-1, -1), B = P(1, -1), C = P(1, 1), D = P(-1, 1), ua = CELL(cell, 0, 0), ub = CELL(cell, 1, 0), uc = CELL(cell, 1, 1), ud = CELL(cell, 0, 1);
    b.tri(A, B, C, cb, cb, ct, n, n, n, ua, ub, uc); b.tri(A, C, D, cb, ct, ct, n, n, n, ua, uc, ud);
    if (face) { const s = Math.hypot(sx[0], sx[1], sx[2]), o = b.b.length - 24; [A, B, C, A, C, D].forEach((q, i) => { b.b[o + i * 4] = c[0] - q[0]; b.b[o + i * 4 + 1] = c[1] - q[1]; b.b[o + i * 4 + 2] = c[2] - q[2]; b.b[o + i * 4 + 3] = s; }); }
  }
  function cards(b, M, P, n, cell, size) {
    const rnd = P.rnd, C = P.c, sph = P.sph === undefined ? 0.72 : P.sph, dark = P.dark === undefined ? 1 : P.dark; let y0 = 9, y1 = -9;
    for (const m of M) { y0 = Math.min(y0, m.c[1] - m.r[1] * m.under); y1 = Math.max(y1, m.c[1] + m.r[1]); }
    for (const m of M) {
      const nk = Math.round(n * (m.big ? 1 : 0.55)), ph = rnd() * 6.28, R = (m.r[0] + m.r[1] + m.r[2]) / 3;
      for (let k = 0; k < nk; k++) {
        const y = 1 - 1.72 * (k + 0.5) / nk, a = ph + k * 2.39996 + (rnd() - 0.5) * 0.5, h = Math.sqrt(1 - y * y), d = [Math.cos(a) * h, y, Math.sin(a) * h], rr = m.rad(d[0], d[1], d[2]) * (0.7 + rnd() * 0.3);
        const sp = [m.c[0] + d[0] * m.r[0] * rr, m.c[1] + d[1] * m.r[1] * (y < 0 ? m.under : 1) * rr, m.c[2] + d[2] * m.r[2] * rr];
        let busy = false; for (const q of M) if (q !== m && q.in(sp)) { busy = true; break; }
        if (busy || (P.floor !== undefined && sp[1] < P.floor + 0.06)) continue;
        // 판은 겉면에 눕되 꽤 삐딱하게: 옆에서 보아도 선으로 사라지지 않고 윤곽이 잎처럼 들쭉날쭉해진다
        const f = nrm([d[0] + (rnd() - 0.5) * 1.5, d[1] + (rnd() - 0.5) * 1.5, d[2] + (rnd() - 0.5) * 1.5]), t1 = nrm(cross(f, Math.abs(f[1]) < 0.95 ? [0, 1, 0] : [1, 0, 0])), t2 = cross(t1, f), ro = rnd() * 6.28, cr = Math.cos(ro), sr = Math.sin(ro), sz = R * size * (0.8 + rnd() * 0.45);
        const sx = [0, 1, 2].map(i => (t1[i] * cr + t2[i] * sr) * sz), up = [0, 1, 2].map(i => (t2[i] * cr - t1[i] * sr) * sz);
        const pal = m.pal || P.pal, nn = nrm(mix(d, nrm(sub(sp, C)), sph)), hh = (sp[1] - y0) / (y1 - y0 || 1), tt = 0.5 + (P.ct || 1) * (0.16 * nn[1] + 0.34 * (hh - 0.5)) + (m.tint || 0) * (P.var ? 0.5 : 1) + (rnd() - 0.5) * (P.var || 0.3), k0 = 1 - dark * (nn[1] < 0 ? 0.1 - 0.22 * nn[1] : 0.04);
        const c = mul(grad(pal, tt), k0); card(b, sp, sx, up, nn, cell, c, c, true);
      }
    }
  }
  // 판에 가려질 속: 덩이를 조금 줄이고 어둡게(잎 사이로 보이는 그늘진 안쪽)
  const inner = (M, k) => M.map(m => { m.big = m.d > 0; m.d = 0; m.nl = 0; m.r = m.r.map(x => x * k); return m; });

  /* --- 줄기·가지: tube 와 같되 고리·옆면마다 색(colf)과 굵기(rf)를 달리한다 (나무껍질 결, 뿌리목) --- */
  function wood(b, pts, rad, sides, colf, rf) {
    const n = pts.length, rings = [];
    for (let i = 0; i < n; i++) {
      const t = nrm(sub(pts[Math.min(n - 1, i + 1)], pts[Math.max(0, i - 1)])), u = nrm(cross(Math.abs(t[2]) < 0.9 ? [0, 0, 1] : [1, 0, 0], t)), v = cross(t, u), R = [];
      for (let k = 0; k < sides; k++) { const a = k / sides * 6.2832, cs = Math.cos(a), sn = Math.sin(a), nx = cs * u[0] + sn * v[0], ny = cs * u[1] + sn * v[1], nz = cs * u[2] + sn * v[2], r = rad[i] * (rf ? rf(i, k) : 1); R.push({ p: [pts[i][0] + nx * r, pts[i][1] + ny * r, pts[i][2] + nz * r], n: [nx, ny, nz], c: colf(i, k) }); }
      rings.push(R);
    }
    for (let i = 0; i < n - 1; i++) for (let k = 0; k < sides; k++) {
      const A = rings[i][k], B = rings[i][(k + 1) % sides], C = rings[i + 1][(k + 1) % sides], D = rings[i + 1][k];
      b.tri(A.p, B.p, C.p, A.c, B.c, C.c, A.n, B.n, C.n); b.tri(A.p, C.p, D.p, A.c, C.c, D.c, A.n, C.n, D.n);
    }
  }
  // 뿌리목: 맨 아래 고리는 하나 걸러 한 면씩 크게 벌려 뿌리가 뻗은 것처럼 보이게 한다
  const flare = (i, k) => i === 0 ? 1.6 + (k % 2 ? 0.6 : -0.1) : i === 1 ? 1.18 + (k % 2 ? 0.18 : 0) : 1;

  /* --- 넓은잎나무 --- */
  // 수관 꼴: cy 가운데 높이, rx·ry 반지름, fl 덩이가 납작한 정도, fork 줄기가 갈라지는 높이, n 굵은 가지(큰 덩이) 수, up 위쪽 잔덩이, low 아래로 처진 잔덩이, top·ring 덩이 크기, tw 줄기 굵기, arch 가지가 휘는 정도
  const CROWN = {
    round: { cy: 0.68, rx: 0.34, ry: 0.31, fl: 0.5, fork: 0.3, n: 3, up: 2, low: 2, top: 0.66, ring: 0.6, tw: 1, under: 0.8, lean: 0.03, arch: 0.03 },
    wide: { cy: 0.67, rx: 0.47, ry: 0.27, fl: 0.45, fork: 0.3, n: 4, up: 2, low: 2, top: 0.66, ring: 0.58, tw: 1.12, under: 0.75, lean: 0.03, arch: 0.02 },
    tall: { cy: 0.63, rx: 0.28, ry: 0.36, fl: 0.5, fork: 0.2, n: 3, up: 2, low: 1, top: 0.56, ring: 0.56, tw: 0.95, under: 0.8, lean: 0.02, arch: 0.03 },
    cloud: { cy: 0.72, rx: 0.52, ry: 0.22, fl: 0.5, fork: 0.26, n: 4, up: 3, low: 2, top: 0.6, ring: 0.56, tw: 1.15, under: 0.7, lean: 0.04, arch: -0.015 },
    poplar: { cy: 0.57, rx: 0.155, ry: 0.42, fl: 0.5, fork: 0.2, n: 0, up: 0, low: 0, tw: 0.8, under: 0.85, lean: 0.008, arch: 0 }
  };
  // v: 변형마다 [꼴, 어두운, 중간, 밝은, 꼴 고치기]. alt: 덩이마다 altP 확률로 섞어 쓰는 색(색이 조금씩 다른 잎 뭉치), dark: 그늘의 세기, sph: 법선을 수관 쪽으로 섞는 몫
  const LEAF = {
    tree: { trunk: '#74573c', altP: 0.5, altMix: [0.3, 0.8], alt: [['#33782f', '#52a046', '#8ecb62'], ['#236c48', '#35905a', '#62ba7a']],
      v: [['round', '#2a7440', '#3f9a52', '#6cbf6c'], ['wide', '#2b7a45', '#42a055', '#7cc873'], ['round', '#34803b', '#4f9f4c', '#84c060', { n: 4, fork: 0.24, cy: 0.66, ry: 0.33, ring: 0.54, lean: 0.07, up: 3 }]] },
    tree2: { trunk: '#77705f', altP: 0.4, altMix: [0.3, 0.8], alt: [['#33782f', '#4f9a44', '#80c25e']],
      v: [['poplar', '#2c7a42', '#38904c', '#5cb265'], ['poplar', '#2a7446', '#35894a', '#56ad62', { rx: 0.165, taper: 0.86 }], ['poplar', '#327c3c', '#449748', '#6cb85e', { rx: 0.165, taper: 1.15 }]] },
    treeA: { trunk: '#5d4130', altP: 0.55, altMix: [0.5, 1], alt: [['#8f2a22', '#c23d26', '#e8683a'], ['#b8862a', '#dfae34', '#f7d463'], ['#a84a26', '#cf6a28', '#ee9638']],
      v: [['round', '#b5532a', '#d9772b', '#f0a13a'], ['wide', '#a13b28', '#cb552a', '#ec8638'], ['round', '#bd6a26', '#e08a2c', '#f6b848', { n: 4, fork: 0.25, ring: 0.54, lean: 0.06, up: 3 }]] },
    treeB: { trunk: '#5d4130', altP: 0.5, altMix: [0.45, 1], alt: [['#b5642a', '#d98a2e', '#f0b040'], ['#6a7a30', '#8f9c3a', '#b8c058'], ['#a88c22', '#dcb62e', '#f6dc5c']],
      v: [['round', '#8a7a2a', '#c7a02e', '#e8c64a'], ['tall', '#9a8426', '#d6ae30', '#f2d65a'], ['wide', '#7f7f2e', '#b3a436', '#dcc850']] },
    treeC: { trunk: '#6e554b', dark: 0.2, sph: 0.86, ct: 1.4, var: 0.1, altP: 0.5, altMix: [0.2, 0.55], alt: [['#f0b0c8', '#fbdfe8', '#fffafb'], ['#e58fb0', '#f4b0c8', '#fdd3e0']],
      v: [['cloud', '#e37fa9', '#f6adc8', '#ffd9e8'], ['round', '#dd74a1', '#f3a3c2', '#fdd0e2', { fork: 0.26, n: 4, ring: 0.54, arch: -0.01, tw: 1.1 }], ['cloud', '#e795b6', '#f8b9d0', '#ffe2ee', { n: 3, ring: 0.62, fork: 0.22, lean: 0.07 }]] },
    treeC2: { trunk: '#6e554b', dark: 0.2, sph: 0.86, ct: 1.4, var: 0.1, altP: 0.4, altMix: [0.2, 0.5], alt: [['#e9a3bf', '#f7c2d6', '#ffe6f0']],
      v: [['cloud', '#e39cba', '#fbdde8', '#ffffff'], ['round', '#e9a8c2', '#f9d4e2', '#fff8fb', { fork: 0.26, n: 4, ring: 0.54, arch: -0.01, tw: 1.1 }], ['wide', '#e6a3bf', '#fce4ed', '#ffffff', { fork: 0.25, arch: -0.01 }]] },
    treeF: { trunk: '#64503a', altP: 0.5, altMix: [0.3, 0.8], alt: [['#255f2c', '#377c38', '#5a9c4a'], ['#195a3c', '#26754c', '#3c9662']],
      v: [['tall', '#2a6a36', '#3f8a45', '#62ab5a'], ['round', '#2f6e36', '#478f46', '#70b45c', { fork: 0.33 }], ['tall', '#256238', '#378046', '#57a058', { fork: 0.26, rx: 0.27, up: 3 }]] },
    treeN: { trunk: '#2b2622', altP: 0.4, altMix: [0.3, 0.8], alt: [['#2c5a3a', '#3f7a4c', '#5f9a5c']],
      v: [['round', '#28503a', '#3a7048', '#5c945a'], ['wide', '#264c38', '#386c46', '#588e56'], ['tall', '#2a543c', '#3c744a', '#60985c']] }
  };
  // 덩이들을 감싸는 타원체 하나 (멀리서 쓰는 모양)
  function bound(L, o) {
    const lo = [9, 9, 9], hi = [-9, -9, -9];
    for (const m of L) for (let k = 0; k < 3; k++) { lo[k] = Math.min(lo[k], m.c[k] - m.r[k] * (k === 1 ? m.under || 1 : 1)); hi[k] = Math.max(hi[k], m.c[k] + m.r[k]); }
    const un = (o && o.under) || 0.75, ry = (hi[1] - lo[1]) / (1 + un);
    return Object.assign({ c: [(lo[0] + hi[0]) / 2, hi[1] - ry, (lo[2] + hi[2]) / 2], r: [(hi[0] - lo[0]) / 2, ry, (hi[2] - lo[2]) / 2], d: 0, under: un, jit: 0.09 }, o);
  }
  function broadleaf(kind, vr, lod, rnd) {
    const S = LEAF[kind], V = S.v[vr % S.v.length], shp = V[0], G = Object.assign({}, CROWN[shp], V[4]), pal = nat([hx(V[1]), hx(V[2]), hx(V[3])]), alt = (S.alt || []).map(a => nat(a.map(hx))), tc = hx(S.trunk), b = new Buf(true), cell = kind.startsWith('treeC') ? 1 : kind === 'treeA' ? 3 : 0;
    const j = a => (rnd() - 0.5) * 2 * a, a0 = rnd() * 6.28, tw = G.tw, rx = G.rx, ry = G.ry, rv = rx * (1 - G.fl) + ry * G.fl, C = [j(G.lean), G.cy, j(G.lean)], M = [];
    const pick = () => alt.length && rnd() < S.altP ? mixPal(pal, alt[Math.floor(rnd() * alt.length)], S.altMix[0] + rnd() * (S.altMix[1] - S.altMix[0])) : pal;      // 덩이마다 색을 조금씩 다르게
    // 덩이 하나: 수관 타원체 안의 자리(g, -1~1)와 크기(rg), 쪼갬 단계 d. limb 1: 굵은 가지가 받친다, 2: 잔가지
    const put = (gx, gy, gz, rg, d, limb, o) => { const m = Object.assign({ c: [C[0] + gx * rx, C[1] + gy * ry, C[2] + gz * rx], r: [rg * rx * (1 + j(0.08)), rg * rv * (1 + j(0.08)), rg * rx * (1 + j(0.08))], d, under: G.under, tint: j(0.07), pal: pick(), limb, yaw: rnd() * 6.28, tilt: j(0.4) }, o); M.push(m); return m; };
    let top, far;      // 맨 위 덩이, 멀리서 쓸 덩이들
    if (shp === 'poplar') {       // 길쭉한 기둥: 위아래로 긴 덩이 셋을 겹쳐 쌓고(혹이 세로 골이 된다) 옆으로 삐져나온 잔덩이를 붙인다
      const tp = G.taper || 1, col = [[-0.5, tp, 0.5, 8], [0.02, 1, 0.5, 7], [0.5, 0.8 / tp, 0.5, 6]].map(e => put(j(0.1), e[0] + j(0.04), j(0.1), 1, 1, 0, { r: [rx * e[1] * (1 + j(0.05)), ry * e[2], rx * e[1] * (1 + j(0.05))], nl: e[3], under: 1 }));
      col[0].under = G.under; top = col[2];
      for (let k = 0; k < 4; k++) { const a = a0 + k * 2.4 + j(0.4), f = k / 3, w = (k < 2 ? tp : 1 / tp) * (0.95 - 0.35 * f); put(Math.cos(a) * 0.6 * w, -0.7 + 1.2 * f + j(0.06), Math.sin(a) * 0.6 * w, 1, 0, 0, { r: [rx * 0.5 * w, ry * 0.2, rx * 0.5 * w] }); }
      far = [bound(col.slice(0, 2)), bound([top], { under: 1 })];
    } else if (shp === 'tall') {  // 가운데 줄기를 따라 두 덩이 + 아래쪽 고리
      const body = put(j(0.1), -0.15, j(0.1), 0.72, 1, 0); top = put(j(0.14), 0.52, j(0.14), G.top, 1, 0);
      const ring = []; for (let k = 0; k < G.n; k++) { const a = a0 + k * 6.2832 / G.n + j(0.3); ring.push(put(Math.cos(a) * 0.5, -0.55 + j(0.1), Math.sin(a) * 0.5, G.ring * (1 + j(0.1)), k ? 0 : 1, 1)); }
      for (let k = 0; k < G.up; k++) { const a = a0 + (k + 0.5) * 6.2832 / G.up + j(0.3); put(Math.cos(a) * 0.62, 0.1 + j(0.16), Math.sin(a) * 0.62, 0.4, 0, 0); }
      for (let k = 0; k < G.low; k++) { const a = a0 + 1 + k * 2.6 + j(0.8); put(Math.cos(a) * 0.72, -0.84, Math.sin(a) * 0.72, 0.3, 0, 2); }
      far = [bound(ring), bound([body, top], { under: 1 })];
    } else {                        // 둥근·넓은·구름 꼴: 맨 위 덩이 + 굵은 가지마다 덩이. 하나는 따로 떨어뜨려 틈을 만든다
      const n = G.n, gap = Math.floor(rnd() * n), ring = []; let sep = null;
      top = put(j(0.12), 0.38, j(0.12), G.top, 1, 0);
      for (let k = 0; k < n; k++) {
        const out = k === gap, a = a0 + k * 6.2832 / n + j(0.26), rad = out ? 0.78 : 0.5 * (1 + j(0.1)), m = put(Math.cos(a) * rad, (out ? -0.55 : k % 2 ? -0.2 : -0.42) + j(0.08), Math.sin(a) * rad, out ? 0.38 : G.ring * (1 + j(0.12)), out ? 0 : 1, 1);
        if (out) sep = m; else ring.push(m);
      }
      const ups = []; for (let k = 0; k < G.up; k++) { const a = a0 + (gap + 0.5 + k * (n > 3 ? 2 : 1)) * 6.2832 / n + j(0.3); ups.push(put(Math.cos(a) * 0.46, 0.14 + j(0.1), Math.sin(a) * 0.46, 0.42, 0, 0)); }
      for (let k = 0; k < G.low; k++) { const a = a0 + (gap + 1.5 + k * 2) * 6.2832 / n + j(0.2); put(Math.cos(a) * 0.8, -0.72 + j(0.08), Math.sin(a) * 0.8, 0.3, 0, 2); }
      far = [bound(ring), bound([top].concat(ups), { under: 0.9 }), bound([sep], { under: G.under })];
    }
    const P = { c: [C[0], C[1] - ry * 0.3, C[2]], pal, rnd, dark: S.dark, sph: S.sph, ct: S.ct, var: S.var }, bk = mix(tc, hx('#8a7f72'), 0.16), F = [C[0] * 0.6, G.fork, C[2] * 0.6], end = [top.c[0], top.c[1] - top.r[1] * top.under * 0.45, top.c[2]];
    if (lod) {
      tube(b, [[0, -0.05, 0], [F[0], Math.max(G.fork, far[0].c[1] - far[0].r[1] * 0.4), F[2]]], [0.042 * tw, 0.026 * tw], 3, [mul(bk, 0.66), mul(bk, 0.9)]);
      far.length = Math.min(2, far.length); far.forEach(m => { m.pal = pal; }); inner(far, 0.8); foliage(b, far, Object.assign({}, P, { dim: 0.88, cell })); far.forEach(m => { m.r = m.r.map(x => x / 0.8); }); cards(b, far, P, 10, cell, 0.74);      // 멀리서도 윤곽이 잎처럼 들쭉날쭉하게
      return b;
    }
    // 줄기: 뿌리목 → 갈라지는 곳 → 맨 위 덩이 속까지. 껍질은 옆면마다 밝기가 달라 세로 결이 보인다
    const st = [], ringK = [0.62, 0.86, 1.05, 1.1, 0.9, 0.55]; for (let k = 0; k < 5; k++) st.push(1 + j(0.14));
    wood(b, [[0, -0.05, 0], [0, 0.02, 0], [0, 0.09, 0], [F[0] * 0.5, Math.max(0.13, G.fork * 0.62), F[2] * 0.5], F, end], [0.04, 0.04, 0.037, 0.033, 0.03, 0.01].map(r => r * tw), 5, (i, k) => mul(bk, ringK[i] * st[k]), flare);
    const limbs = M.filter(m => m.limb); let li = 0;
    for (const m of limbs) {
      const f = 0.8 + 0.2 * (li++ / Math.max(1, limbs.length - 1)), s = [F[0] * f, G.fork * f, F[2] * f], e = [m.c[0] - (m.c[0] - C[0]) * 0.2, m.c[1] - m.r[1] * m.under * 0.3, m.c[2] - (m.c[2] - C[2]) * 0.2];
      if (m.limb === 1) wood(b, [s, [s[0] + (e[0] - s[0]) * 0.55 + j(0.015), s[1] + (e[1] - s[1]) * 0.5 + G.arch, s[2] + (e[2] - s[2]) * 0.55 + j(0.015)], e], [0.022 * tw, 0.016 * tw, 0.008 * tw], 3, (i, k) => mul(bk, [0.85, 0.78, 0.5][i] * st[k]));
      else wood(b, [s, e], [0.015 * tw, 0.005 * tw], 3, (i, k) => mul(bk, (i ? 0.55 : 0.78) * st[k]));
    }
    inner(M, 0.84); foliage(b, M, Object.assign({}, P, { dim: cell === 1 ? 0.92 : 0.7, cell })); M.forEach(m => { m.r = m.r.map(x => x / 0.84); }); cards(b, M, P, G.cards || 10, cell, 0.64);      // 판이 늘 카메라를 보므로(face) 적은 수로도 덮인다. 늘리면 겹쳐 그리는 양이 바로 는다
    return b;
  }

  /* --- 바늘잎나무: 층층이 처진 가지. 가지 하나는 등줄기가 높고 양옆이 늘어진 연 꼴이고, 층 사이로 어두운 속이 보인다 --- */
  function pine(vr, lod, rnd, snow) {
    const b = new Buf(true), P = [[0.23, 9, 0.13, 0.42, 8], [0.175, 10, 0.16, 0.58, 7], [0.27, 8, 0.11, 0.34, 9]][vr % 3], R = P[0], nt = P[1], y0 = P[2], j = a => (rnd() - 0.5) * 2 * a;      // [반지름, 층 수, 맨 아래 가지 높이, 처지는 정도, 맨 아래층 가지 수]
    const dk = hx('#1d3826'), c1 = hx('#3a5f35'), c2 = hx('#4a6e3b'), lt = hx('#7d9a50'), sn = hx('#f2f7fb'), sn2 = hx('#cfdeec'), tk = hx('#7a5a40'), yT = 0.9, gap = (yT - y0 - 0.05) / (nt - 1);
    const tierY = f => y0 + 0.05 + (yT - y0 - 0.05) * Math.pow(f, 0.94), tierR = f => R * (1 - 0.84 * Math.pow(f, 1.05));
    if (lod) {      // 멀리서: 나무 한 그루를 옆에서 본 무늬(7번 칸)를 세 방향으로 엇갈려 세운다
      tube(b, [[0, -0.05, 0], [0, y0 + 0.1, 0]], [0.034, 0.024], 3, [mul(tk, 0.6), mul(tk, 0.85)]);
      const tc = mix(c1, c2, rnd()), cb = snow ? mix(tc, sn2, 0.22) : mix(dk, tc, 0.85), ct = snow ? mix(tc, sn, 0.62) : mix(tc, lt, 0.6), a0 = rnd() * 6.28, yb = y0 - 0.05, w = R * 0.95;
      for (let k = 0; k < 3; k++) { const a = a0 + k * 1.0472, dx = Math.cos(a), dz = Math.sin(a), n = nrm([-dz * 0.35, 0.8, dx * 0.35]); card(b, [0, (1 + yb) / 2, 0], [dx * w, 0, dz * w], [0, (1 - yb) / 2, 0], n, 7, cb, ct); }
      return b;
    }
    const st = [1.1, 0.9, 1.04, 0.9, 1];
    wood(b, [[0, -0.05, 0], [0, 0.02, 0], [0, y0 + 0.02, 0], [0, 0.5, 0]], [0.036, 0.032, 0.027, 0.014], 5, (i, k) => mul(tk, [0.6, 0.85, 1, 0.6][i] * st[k]), (i, k) => i === 0 ? 1.5 + (k % 2 ? 0.3 : 0) : 1);
    { const m = 6, ap = [0, 0.97, 0], yb = y0 + 0.06, rb = R * 0.36, cc = mix(dk, c1, 0.75);       // 속: 가지 사이로 건너편 하늘이 비치지 않게 막는 어두운 원뿔
      for (let k = 0; k < m; k++) { const a = k / m * 6.2832, a1 = (k + 1) / m * 6.2832, A = [Math.cos(a) * rb, yb, -Math.sin(a) * rb], B = [Math.cos(a1) * rb, yb, -Math.sin(a1) * rb]; b.tri(A, B, ap, mul(cc, 0.8), mul(cc, 0.8), cc, nrm([A[0], rb * 0.4, A[2]]), nrm([B[0], rb * 0.4, B[2]]), [0, 1, 0]); } }
    for (let i = 0; i < nt; i++) {
      const f = i / (nt - 1), y = tierY(f), Ri = tierR(f) * (1 + j(0.06)), m = Math.round(P[4] - (P[4] - 5) * f), rot = rnd() * 6.28, tc = mix(c1, c2, rnd()), ao = 0.8 + 0.2 * f;      // 아래층일수록 위층 그늘에 든다
      for (let k = 0; k < m; k++) {
        const a = rot + (k + j(0.22)) / m * 6.2832, len = Ri * (0.82 + rnd() * 0.3), dr = Math.max(len * P[3], gap * 0.75) * (0.75 + rnd() * 0.5), dx = Math.cos(a), dz = Math.sin(a), sx = -dz, sz = dx, wm = Math.min(len * 2.7 / m, len * 0.5), sh = ao * (0.9 + rnd() * 0.2), yy = y + j(0.012);
        const p0 = [dx * 0.01, yy + 0.022, dz * 0.01], pm = [dx * len * 0.5, yy - dr * 0.16, dz * len * 0.5], pt = [dx * len, yy - dr, dz * len], hang = pm[1] - wm * 0.62 - dr * 0.1;
        const lm = [pm[0] - sx * wm, hang, pm[2] - sz * wm], rm = [pm[0] + sx * wm, hang, pm[2] + sz * wm];
        const nR = nrm([dx * 0.45, 0.9, dz * 0.45]), nT = nrm([dx * 0.85, 0.5, dz * 0.85]), nL = nrm([dx * 0.4 - sx * 0.75, 0.5, dz * 0.4 - sz * 0.75]), nRt = nrm([dx * 0.4 + sx * 0.75, 0.5, dz * 0.4 + sz * 0.75]), nD = nrm([dx * 0.8, -0.45, dz * 0.8]);
        const heavy = snow && rnd() < 0.30 + 0.35 * f, c0 = heavy ? mul(sn2, 0.9) : mul(mix(dk, tc, 0.45), sh), cm = heavy ? mul(sn, 0.97 + j(0.03)) : snow ? mix(mul(tc, sh), sn, 0.22) : mul(mix(tc, lt, 0.4), sh), ct = heavy ? mix(mul(lt, sh), sn, 0.6) : mul(mix(tc, lt, 0.85), sh);
        const ce = heavy ? mix(mul(tc, sh), sn2, 0.3) : mul(tc, sh * 0.9), cu0 = mul(mix(dk, tc, 0.5), 0.9 * ao), cu1 = mul(mix(dk, tc, 0.75), ao);
        // 가지 하나 = 바늘잎 무늬를 오려 낸 판 두 칸(처지면서 꺾인다)
        const wB = wm * 0.75, wM = wm * 1.75, wT = wm * 1.25, R3 = [[p0, wB, 0, c0, nR], [pm, wM, 0.5, cm, nR], [[dx * len * 1.06, yy - dr * 1.05, dz * len * 1.06], wT, 1, ct, nT]].map(q => [[q[0][0] - sx * q[1], q[0][1] - q[1] * 0.35, q[0][2] - sz * q[1]], [q[0][0] + sx * q[1], q[0][1] - q[1] * 0.35, q[0][2] + sz * q[1]], CELL(2, 0, q[2]), CELL(2, 1, q[2]), q[3], q[4]]);
        for (let q = 0; q < 2; q++) { const A = R3[q], D = R3[q + 1]; b.tri(A[0], A[1], D[1], A[4], A[4], D[4], A[5], A[5], D[5], A[2], A[3], D[3]); b.tri(A[0], D[1], D[0], A[4], D[4], D[4], A[5], D[5], D[5], A[2], D[3], D[2]); }
      }
    }
    { const m = 5, ap = [j(0.008), 1, j(0.008)], yb = yT - 0.04, rb = R * 0.2;      // 꼭대기 순
      for (let k = 0; k < m; k++) { const a = k / m * 6.2832, a1 = (k + 1) / m * 6.2832, A = [Math.cos(a) * rb, yb, -Math.sin(a) * rb], B = [Math.cos(a1) * rb, yb, -Math.sin(a1) * rb]; b.tri(A, B, ap, snow ? sn2 : mix(c1, lt, 0.4), snow ? sn2 : mix(c1, lt, 0.4), snow ? sn : lt, nrm([A[0], rb * 0.5, A[2]]), nrm([B[0], rb * 0.5, B[2]]), [0, 1, 0]); } }
    return b;
  }

  /* --- 야자수: 휜 줄기(마디마다 색 띠) + 깃꼴 잎. 잎은 잎줄기 양쪽으로 작은 잎이 톱니처럼 달린다 --- */
  function palm(vr, lod, rnd) {
    const b = new Buf(), j = a => (rnd() - 0.5) * 2 * a, t0 = hx('#9a7c5a'), t1 = hx('#7d6247'), g0 = hx('#33552a'), g1 = hx('#5f8a3c'), g2 = hx('#9ab85c'), dry = hx('#a08c52');
    const bend = [0.07, -0.09, 0.03][vr % 3] + j(0.02), cy = [0.8, 0.78, 0.82][vr % 3], pts = [], rad = [], seg = [], ns = lod ? 2 : 9;
    for (let i = 0; i <= ns; i++) { const s = i / ns; pts.push([bend * 4 * s * (1 - s) + bend * 0.5 * s, -0.05 + (cy + 0.05) * s, 0.02 * Math.sin(s * 3)]); rad.push((0.034 - 0.013 * s + (i === 0 ? 0.012 : i === 1 && !lod ? 0.004 : 0)) * (lod || i % 2 ? 1 : 1.08)); if (i < ns) seg.push(mul(lod ? mix(t0, t1, 0.5) : i % 2 ? t0 : t1, (lod ? 0.6 : 0.8) + 0.25 * s + j(0.05))); }
    tube(b, pts, rad, lod ? 3 : 6, seg, { seg });
    const cr = pts[ns], nf = lod ? 8 : [11, 11, 12][vr % 3], a0 = rnd() * 6.28;
    for (let k = 0; k < nf + (lod ? 0 : 3); k++) {
      const dead = k >= nf, cat = dead ? 3 : k % 3, a = a0 + k * 2.39996 + j(0.25), L = [0.37, 0.47, 0.44, 0.25][cat] * (1 + j(0.1)), A = [0.52, 0.3, 0.1, -0.15][cat] + j(0.05), B = [0.34, 0.4, 0.4, 0.3][cat] * (1 + j(0.12)), W = (dead ? 0.05 : 0.088) * (1 + j(0.1));
      const dx = Math.cos(a), dz = Math.sin(a), sx = -dz, sz = dx, nn = lod ? 2 : dead ? 5 : 10, sh = 0.78 + rnd() * 0.22;
      const at = s => [cr[0] + dx * L * s, cr[1] + 0.012 + A * s - B * s * s, cr[2] + dz * L * s];
      for (let i = 0; i < nn; i++) {
        const s0 = i / nn, s1 = (i + 1) / nn, P0 = at(s0), P1 = at(s1), wl = W * Math.pow(Math.sin(3.1416 * (0.08 + 0.88 * s1)), 0.6) * (lod ? 1.25 : 1), Tm = at(Math.min(1.04, s1 + 0.5 / nn));
        const ca = mul(dead ? dry : mix(g1, g2, 0.25 + 0.55 * s0), sh), cb = mul(dead ? dry : mix(g1, g2, 0.25 + 0.55 * s1), sh), ct = mul(dead ? mul(dry, 0.7) : mix(g0, g1, 0.35 + 0.3 * s1), sh);
        for (const sd of [-1, 1]) { const T = [Tm[0] + sx * sd * wl, Tm[1] - wl * 0.62, Tm[2] + sz * sd * wl]; b.leaf(P0, P1, T, ca, cb, ct, nrm([sx * sd * 0.45 + dx * 0.25, 0.85, sz * sd * 0.45 + dz * 0.25])); }
      }
    }
    if (!lod) for (let k = 0; k < 2; k++) blob(b, { c: [cr[0] + j(0.035), cr[1] - 0.03, cr[2] + j(0.035)], r: [0.028, 0.03, 0.028], d: 0, rnd, col: n => mul(hx('#5a4028'), 0.8 + 0.3 * n[1]) });
    return b;
  }

  /* --- 덤불 --- */
  const BUSH = [      // 변형마다 덩이들 [x, y, z, rx, ry, rz, 쪼갬]
    [[0.05, 0.4, 0, 0.6, 0.58, 0.5, 1], [-0.46, 0.3, 0.06, 0.48, 0.42, 0.42, 1], [0.56, 0.26, -0.06, 0.38, 0.36, 0.36, 0], [0.1, 0.24, 0.32, 0.3, 0.3, 0.22, 0]],
    [[-0.2, 0.4, 0, 0.56, 0.58, 0.48, 1], [0.36, 0.32, 0.08, 0.52, 0.46, 0.42, 1], [0.02, 0.24, -0.34, 0.36, 0.33, 0.28, 0], [-0.62, 0.2, 0.12, 0.3, 0.27, 0.28, 0]],
    [[0.3, 0.36, 0.02, 0.56, 0.5, 0.46, 1], [-0.34, 0.4, -0.04, 0.56, 0.58, 0.46, 1], [0.05, 0.22, 0.32, 0.34, 0.3, 0.22, 0], [-0.1, 0.25, -0.32, 0.36, 0.33, 0.24, 0]]
  ];
  function bush(kind, vr, lod, rnd) {
    const b = new Buf(!lod), dry = kind === 'bushA', pal0 = (dry ? ['#6c6a2c', '#9a8a35', '#c8b34c'] : ['#2c7540', '#3c8c4a', '#5cb062']).map(hx), alt0 = (dry ? ['#7a6428', '#a8822e', '#d0a440'] : ['#33782f', '#4f9a44', '#7fbf5c']).map(hx), pal = nat(pal0), alt = nat(alt0), j = a => (rnd() - 0.5) * 2 * a;
    const M = BUSH[vr % 3].map(e => ({ c: [e[0] * 0.84 + j(0.03), e[1], e[2] * 0.8 + j(0.03)], r: [e[3] * 0.86 * (1 + j(0.08)), e[4] * (1 + j(0.06)), e[5] * 0.84 * (1 + j(0.08))], d: e[6], nl: e[6] ? 7 : 0, under: 0.9, jit: dry ? 0.1 : undefined, tint: j(0.08), pal: rnd() < 0.5 ? mixPal(pal, alt, 0.3 + rnd() * 0.6) : pal, yaw: rnd() * 6.28 }));
    const P = { c: [0, 0.05, 0], pal, rnd, sph: 0.6, floor: -0.03, leaf: 0.15 };
    if (lod) { const m = bound(M, { under: 0.9, pal }); m.r[0] *= 0.9; m.r[2] *= 0.9; foliage(b, [m], P); return b; }
    if (dry) for (let k = 0; k < 3; k++) { const a = rnd() * 6.28, d = 0.35 + rnd() * 0.5, h = 0.75 + rnd() * 0.2, tc = hx('#6b5a3a'); wood(b, [[Math.cos(a) * d * 0.3, 0.1, Math.sin(a) * d * 0.3 * 0.6], [Math.cos(a) * d, h, Math.sin(a) * d * 0.6]], [0.022, 0.006], 3, i => mul(tc, i ? 1.1 : 0.7)); }      // 마른 덤불: 삐죽 나온 빈 가지
    inner(M, 0.82); foliage(b, M, Object.assign({}, P, { dim: 0.7, cell: dry ? 3 : 0 })); M.forEach(m => { m.r = m.r.map(x => x / 0.82); }); cards(b, M, P, dry ? 9 : 11, dry ? 3 : 0, 0.64);
    return b;
  }

  // 테트라포드(방조제의 네 발 콘크리트): 가운데에서 네 방향으로 뻗은 끝이 가는 원기둥. 놓인 자세가 셋
  function tetra(vr, lod, rnd) {
    const b = new Buf(), w0 = b.mark(), a = hx('#8f9698'), c = hx('#c3c8c6'), d = hx('#a9afae'), N = lod ? 4 : 7, L = 0.95;
    for (const v of [[0, 1, 0], [0.943, -0.333, 0], [-0.471, -0.333, 0.816], [-0.471, -0.333, -0.816]]) {
      const e = [v[0] * L, v[1] * L, v[2] * L], m = [v[0] * 0.3, v[1] * 0.3, v[2] * 0.3]; if (lod) tube(b, [[0, 0, 0], e], [0.4, 0.26], N, [a, c]); else tube(b, [[0, 0, 0], m, e], [0.4, 0.36, 0.25], N, [a, d, c]);
      const u = nrm(cross(Math.abs(v[2]) < 0.9 ? [0, 0, 1] : [1, 0, 0], v)), q = cross(v, u);      // 발끝 뚜껑
      for (let k = 0; k < N; k++) { const f = t => { const g = t / N * 6.2832, x = Math.cos(g) * 0.25, y = Math.sin(g) * 0.25; return [e[0] + x * u[0] + y * q[0], e[1] + x * u[1] + y * q[1], e[2] + x * u[2] + y * q[2]]; }; b.tri(e, f(k), f(k + 1), c); }
    }
    b.xf(w0, M4(0, 0, 0, vr === 1 ? 0.9 : vr === 2 ? -0.6 : 0.1, rnd() * 6, vr === 2 ? 0.7 : 0));
    let lo = 9; for (let i = 1; i < b.p.length; i += 3) lo = Math.min(lo, b.p[i]); for (let i = 1; i < b.p.length; i += 3) b.p[i] -= lo;
    for (let i = 0; i < b.p.length; i += 3) { const k = 0.62 + 0.38 * cl(b.p[i + 1] / 0.9, 0, 1); b.c[i] *= k * 0.96; b.c[i + 1] *= k; b.c[i + 2] *= k * 0.97; }      // 물에 젖는 아래쪽은 어둡게
    return b;
  }
  /* --- 바위: 공을 평면들로 깎은 꼴. 밑동은 어둡게, 윗면에는 이끼·눈, 층리는 높이를 띠로 나눠 칠한다. 멀리서 쓰는 모양도 같은 평면으로 만들되 공을 덜 쪼갠다 --- */
  // 멀리서 쓰는 바위의 바탕: 일곱 모 돔(삼각형 35개). 공(ico)을 한 단계 덜 쪼갠 것보다 절반이면서 윤곽은 같다
  const DOME = (() => { const M = 7, v = [0, 1, 0], f = [], id = (r, k) => 1 + r * M + k % M; [0.8, 0.16, -0.66].forEach((e, r) => { for (let k = 0; k < M; k++) { const a = (k + r * 0.5) / M * 6.2832; v.push(Math.cos(e) * Math.cos(a), Math.sin(e), Math.cos(e) * Math.sin(a)); } });
    for (let k = 0; k < M; k++) { f.push(0, id(0, k + 1), id(0, k)); for (const r of [0, 1]) f.push(id(r, k), id(r, k + 1), id(r + 1, k), id(r + 1, k), id(r, k + 1), id(r + 1, k + 1)); } return { v, f }; })();
  function rock(kind, vr, lod, rnd) {
    const b = new Buf(), dark = kind === 'rockB', snowy = kind === 'rockS', pal = (dark ? ['#434549', '#6b6e73', '#9b9ea3'] : ['#565c64', '#7b838d', '#a9b1ba']).map(hx), snow = hx('#f4f8fc'), moss = hx('#5b8a3a'), warm = hx('#8d8474'), v = vr % 3;
    const round = dark ? 0.48 : snowy ? 0.6 : 0.72, strata = !dark && v === 1;
    const lichen = hx('#a9a98a');
    /* 가까이서 보는 바위: 공을 잘게 쪼갠 면을 아래의 평면들(PL)이 깎은 꼴로 끌어당기고(모서리는 둥글게), 잡음으로 울퉁불퉁하게 만든 뒤 밑을 땅에 묻는다.
       모서리는 닳아서 밝고 오목한 곳은 어둡다. 이끼·눈·지의류는 잡음으로 드문드문 앉는다 */
    const rough = (c, r, sy, PL, I, rr, tone) => {
      const V = I.v, F = I.f, nv = V.length / 3, P = [], U = [], N = [], Q = [], n1 = new Float32Array(nv), a = rr() * 9, bq = rr() * 9, d = rr() * 9, KS = 17, gy = -0.3 * sy;
      const nz = (u, f) => Math.sin(u[0] * f + a + 1.6 * Math.sin(u[1] * f * 0.83 + bq)) * Math.cos(u[2] * f * 1.07 + d + 1.4 * Math.sin(u[0] * f * 0.71 + bq));
      for (let i = 0; i < nv; i++) {
        const u = [V[i * 3], V[i * 3 + 1], V[i * 3 + 2]], dr = [u[0] * r[0], u[1] * r[1], u[2] * r[2]]; let e = Math.exp(-KS * 1.1);
        for (const q of PL) { const dn = dot(q[0], dr); if (dn > 1e-4) { const k = (q[1] - dot(q[0], c)) / dn; if (k < 2) e += Math.exp(-KS * k); } }
        const k = (-Math.log(e) / KS) * (1 + 0.07 * nz(u, 2.9) + 0.045 * nz(u, 6.7)); P.push([c[0] + dr[0] * k, Math.max(gy, c[1] + dr[1] * k), c[2] + dr[2] * k]); U.push(u); N.push([0, 0, 0]); Q.push([0, 0, 0]);
      }
      const T = []; for (let i = 0; i < F.length; i += 3) { const A = F[i], B = F[i + 1], C = F[i + 2]; if (P[A][1] <= gy + 1e-6 && P[B][1] <= gy + 1e-6 && P[C][1] <= gy + 1e-6) continue; const fn = cross(sub(P[B], P[A]), sub(P[C], P[A])); if (Math.hypot(fn[0], fn[1], fn[2]) < 1e-8) continue;
        T.push([A, B, C, nrm(fn)]); for (const [i0, i1] of [[A, B], [B, C], [C, A]]) for (const [m, o] of [[i0, i1], [i1, i0]]) { Q[m][0] += P[o][0]; Q[m][1] += P[o][1]; Q[m][2] += P[o][2]; n1[m]++; } for (const m of [A, B, C]) { N[m][0] += fn[0]; N[m][1] += fn[1]; N[m][2] += fn[2]; } }
      const rad = (r[0] + r[2]) / 2, conv = P.map((p, i) => { N[i] = nrm(N[i]); return n1[i] ? cl(dot(N[i], [p[0] - Q[i][0] / n1[i], p[1] - Q[i][1] / n1[i], p[2] - Q[i][2] / n1[i]]) / (rad * 0.085) - 0.45, -1, 1) : 0; });
      const colr = (i, n) => {
        const p = P[i], u = U[i], h = cl((p[1] + 0.02 * sy) / (sy * 0.45), 0, 1), up = cl((n[1] - 0.35) * 1.6, 0, 1), g = nz(u, 3.4), g2 = nz(u, 8.3); let q = n[1] > 0.35 ? mix(pal[1], pal[2], up) : mix(pal[0], pal[1], cl(n[1] + 0.75, 0, 1));
        if (strata && Math.sin(p[1] / sy * 19 + g * 1.5) > 0.15) q = mix(mul(q, 0.84), warm, 0.3);
        q = mul(q, (1 + tone) * (0.56 + 0.44 * h * (2 - h)) * (1 + 0.26 * conv[i] + 0.09 * g2));
        if (snowy) return mix(q, mul(snow, 0.95 + 0.05 * g2), cl((n[1] - 0.34 - 0.16 * g) * 5, 0, 1) * cl((p[1] / sy - 0.22) * 6, 0, 1));
        if (dark) return mix(q, lichen, 0.42 * cl((n[1] - 0.35) * 2, 0, 1) * cl((g2 - 0.25) * 3, 0, 1));
        return mix(q, mul(moss, 0.95 + 0.25 * g2), (strata ? 0.45 : 0.85) * cl((n[1] - 0.52 - 0.2 * g) * 5, 0, 1));
      };
      for (const q of T) { const M = [0, 1, 2].map(k => nrm(mix(q[3], N[q[k]], 0.42))); b.tri(P[q[0]], P[q[1]], P[q[2]], colr(q[0], M[0]), colr(q[1], M[1]), colr(q[2], M[2]), M[0], M[1], M[2]); }
    };
    // 덩이 하나: 가운데 (x, z), 반지름 sx·sz, 높이 sy, 자르는 평면 수(np), 가까이서 쪼갬 단계(deg)
    const one = (x, z, sx, sy, sz, np, deg) => {
      const rr = rng(Math.floor(rnd() * 4e9)), j = a => (rr() - 0.5) * 2 * a;      // 돌마다 따로 난수를 써서, 멀리서 쓰는 모양도 같은 평면으로 시작한다
      const c = [x, sy * 0.26, z], r = [sx, sy * 0.74, sz], a0 = rr() * 6.28, tl = 0.28 + rr() * 0.34, ta = rr() * 6.28;
      const PL = [];
      for (let k = 0; k < np; k++) {      // 0: 윗면, 1~4: 네 옆면(큰 꼴), 5: 윗면 반대쪽 어깨를 치는 큰 면(윗면이 책상처럼 납작하지 않고 능선이 선다), 그 뒤: 모서리를 치는 작은 면들
        const y = k === 0 ? 1 : k < 5 ? 0.12 + j(0.3) : rr() * 1.15 - 0.2, a = k < 5 ? a0 + k * 1.5708 + j(0.4) : rr() * 6.28, h = Math.sqrt(Math.max(0.03, 1 - y * y)), n = k === 0 ? nrm([Math.cos(ta) * tl, 1, Math.sin(ta) * tl]) : k === 5 ? nrm([-Math.cos(ta + j(0.5)) * 1.1, 1, -Math.sin(ta + j(0.5)) * 1.1]) : nrm([Math.cos(a) * h, y, Math.sin(a) * h]);
        const sb = Math.abs(n[0]) * r[0] + Math.abs(n[1]) * r[1] + Math.abs(n[2]) * r[2], se = Math.hypot(n[0] * r[0], n[1] * r[1], n[2] * r[2]), dd = dot(n, c) + (se + (sb - se) * (1 - round)) * (k === 0 ? 1 : k === 5 ? 0.70 + rr() * 0.1 : k < 5 ? 0.84 + rr() * 0.16 : 0.78 + rr() * 0.17);
        PL.push([n, dd]);
      }
      PL.push([[0, 0, 1], z + sz], [[0, 0, -1], sz - z], [[1, 0, 0], x + sx], [[-1, 0, 0], sx - x], [[0, 1, 0], sy]);      // 덩이를 담은 상자의 면
      rough(c, r, sy, PL, !lod ? ico(deg) : deg > 1 ? DOME : ico(0), rr, j(0.06));      // 먼 모양도 같은 평면으로 깎아서 윤곽이 같다(예전에는 상자를 깎아 만들어서, 가까워지면 상자가 바위로 바뀌었다)
    };
    if (v === 0) one(0, 0, dark ? 1.3 : 1.15, 1, dark ? 1.0 : 0.9, 14, 2);
    else if (v === 1) { one(-0.24, 0, 1.0, 1, 0.84, strata ? 9 : 12, 2); one(0.92, 0.16, 0.56, 0.5, 0.5, 8, 1); }
    else { one(0.12, 0, 0.86, 1, 0.76, 11, 2); one(-0.8, -0.1, 0.62, 0.55, 0.56, 8, 1); if (!lod) one(0.5, 0.66, 0.42, 0.34, 0.38, 6, 1); }
    return b;
  }

  /* --- 갈대: 얇은 잎은 양면에 같은 법선(바깥·위쪽)을 줘서 어느 쪽에서 봐도 고르게 밝다 --- */
  function reed(vr, lod, rnd) {
    const b = new Buf(), j = a => (rnd() - 0.5) * 2 * a, g0 = hx('#3f7a36'), g1 = hx('#7fae5a'), g2 = hx('#a9c96e'), h0 = hx('#cdb880'), h1 = hx('#9c8450'), B = [];
    for (let k = 0; k < 24; k++) { const a = rnd() * 6.28, d = 0.02 + rnd() * (k < 12 ? 0.13 : 0.19), kind = k % 6 === 0 ? 2 : k < 12 ? 1 : 0; B.push({ kind, bx: Math.cos(a) * d, bz: Math.sin(a) * d, la: a + j(0.9), ln: (kind === 2 ? 0.05 : 0.1) + rnd() * 0.24, h: kind === 2 ? 0.7 + rnd() * 0.12 : kind ? 0.5 + rnd() * 0.36 : 0.3 + rnd() * 0.34, w: kind === 2 ? 0.011 : kind ? 0.03 + rnd() * 0.014 : 0.022 + rnd() * 0.012, c: mix(g1, g2, rnd()), hc: mix(h0, h1, rnd() * 0.6) }); }
    B.forEach((e, k) => {
      if (lod && e.kind !== 2 && k % 4 !== 1) return;      // 멀리서는 이삭 넷과 잎 여섯만
      const dx = Math.cos(e.la), dz = Math.sin(e.la), sx = -dz * e.w, sz = dx * e.w, n = nrm([dx * 0.6 + e.bx * 2, 0.75, dz * 0.6 + e.bz * 2]), B0 = [e.bx - sx, -0.04, e.bz - sz], B1 = [e.bx + sx, -0.04, e.bz + sz], tip = [e.bx + dx * e.ln, e.h, e.bz + dz * e.ln], cb = mul(g0, 0.75), ct = mix(e.c, g2, 0.5);
      if (lod || e.kind !== 1) { if (lod) { const wk = e.kind === 2 ? 0.5 : 1.8; B0[0] -= sx * wk; B0[2] -= sz * wk; B1[0] += sx * wk; B1[2] += sz * wk; } b.leaf(B0, B1, tip, cb, cb, lod ? e.c : ct, n); }
      else {
        const m = [e.bx + dx * e.ln * 0.3, e.h * 0.55, e.bz + dz * e.ln * 0.3], M0 = [m[0] - sx * 0.8, m[1], m[2] - sz * 0.8], M1 = [m[0] + sx * 0.8, m[1], m[2] + sz * 0.8];
        b.leaf(B0, B1, M1, cb, cb, e.c, n); b.leaf(B0, M1, M0, cb, e.c, e.c, n); b.leaf(M0, M1, tip, e.c, e.c, ct, n);
      }
      if (e.kind === 2) {      // 이삭: 길쭉한 쌍뿔 (멀리서는 납작한 마름모 한 장)
        const r = 0.034, hl = 0.2, m = [tip[0] + dx * 0.01, tip[1] + hl * 0.4, tip[2] + dz * 0.01], t = [tip[0] + dx * 0.03, tip[1] + hl, tip[2] + dz * 0.03];
        if (lod) { b.leaf([m[0] - sx * 3.4, m[1], m[2] - sz * 3.4], [m[0] + sx * 3.4, m[1], m[2] + sz * 3.4], t, e.hc, e.hc, mul(e.hc, 1.1), n); return; }
        for (let i = 0; i < 3; i++) { const a0 = i * 2.0944 + e.la, a1 = a0 + 2.0944, A = [m[0] + Math.cos(a0) * r, m[1], m[2] - Math.sin(a0) * r], D = [m[0] + Math.cos(a1) * r, m[1], m[2] - Math.sin(a1) * r], na = nrm([Math.cos(a0), 0.4, -Math.sin(a0)]), nd = nrm([Math.cos(a1), 0.4, -Math.sin(a1)]); b.tri(A, D, t, e.hc, e.hc, mul(e.hc, 1.15), na, nd, [0, 1, 0]); b.tri(D, A, tip, e.hc, e.hc, mul(e.hc, 0.75), nd, na, n); }
      }
    });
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

  /* --- 건물: 겉면 그림 한 장을 다 같이 쓴다 (가로 8칸 × 세로 12칸, 한 칸을 64 로 보고 그린다. 실제 크기는 PC 192·폰 128 화소) ---
     줄 0~2: 벽+창(A), 줄 3~5: 유리벽(B), 줄 6: 1층 가게, 줄 7: 민무늬(벽 A·지붕·빨간 등·벽 B·따뜻한 등·네온), 줄 8~10: 세로 간판(한 칸에 하나), 줄 11: 옥상 광고판(네 칸에 하나).
     창 줄은 3줄씩만 있어서 벽을 3층 이하 띠로 잘라 붙인다(띠마다 무늬가 달라져 같은 건물이 덜 반복돼 보인다). */
  const FH = 3.3, CW = 2.9, SH = 4.4, BR = 12, PV = 1 - 7.5 / BR;       // 층 높이, 창 한 칸 너비, 1층 높이 (m), 그림의 줄 수, 민무늬 줄의 세로 자리
  const PLAIN = { 0: [1 / 8, PV], 1: [4.5 / 8 + 1 / 16, PV], roof: [2.5 / 8, PV], red: [3.5 / 8, PV], warm: [6.5 / 8, PV], neon: [7.5 / 8, PV] };
  // 가게와 세로 간판: 흔한 업종 이름만 쓴다 [글자, 바탕, 글자색, 안쪽 모습]
  const SHOPS = [['카페', '#3a2418', '#ffdca0', 'cafe'], ['편의점', '#0c6b4a', '#ffffff', 'mart'], ['치킨', '#b8281c', '#ffe45c', 'bar'], ['자전거', '#16458f', '#ffffff', 'bike'], ['약국', '#e6f4ec', '#0a8a44', 'med'], ['분식', '#f2bd2c', '#8f1d16', 'bar'], ['꽃집', '#efbfd1', '#74204a', 'flower'], ['서점', '#26304a', '#f5dfae', 'book']];
  const VSIGNS = [['노래방', '#2b1250', '#ff8ae4'], ['당구장', '#0b4a38', '#f2fff8'], ['치과', '#e8f1fb', '#1a6fbe'], ['미술', '#f0c437', '#3a2b12'], ['한의원', '#5a2a1c', '#ffe9c0'], ['태권도', '#e9edf5', '#bd1f2b'], ['피자', '#c2331f', '#fff3c8'], ['안경', '#103a5c', '#a6ecff']];
  function bldTex() {
    const px = typeof T3 !== 'undefined' && T3.mobile ? 128 : 192, S = 64, q = px / S, c = document.createElement('canvas'); c.width = 8 * px; c.height = BR * px; const g = c.getContext('2d', { willReadFrequently: true }), r = rng(4117); g.scale(q, q); g.textAlign = 'center'; g.textBaseline = 'middle';
    const R = (col, x, y, w, h, a) => { g.globalAlpha = a === undefined ? 1 : a; g.fillStyle = col; g.fillRect(x, y, w, h); g.globalAlpha = 1; }, O = (col, x, y, d, a) => { g.globalAlpha = a === undefined ? 1 : a; g.fillStyle = col; g.beginPath(); g.arc(x, y, d, 0, 6.2832); g.fill(); g.globalAlpha = 1; };
    const V = (x, y, w, h, st, a) => { const k = g.createLinearGradient(0, y, 0, y + h); st.forEach((s, i) => k.addColorStop(i / (st.length - 1), s)); g.globalAlpha = a === undefined ? 1 : a; g.fillStyle = k; g.fillRect(x, y, w, h); g.globalAlpha = 1; };
    const L = (col, w, p, a) => { g.globalAlpha = a === undefined ? 1 : a; g.strokeStyle = col; g.lineWidth = w; g.beginPath(); p.forEach((e, i) => i ? g.lineTo(e[0], e[1]) : g.moveTo(e[0], e[1])); g.stroke(); g.globalAlpha = 1; };
    const cell = (cm, row, nh, fn) => { g.save(); g.beginPath(); g.rect(cm * S, row * S, S, nh * S); g.clip(); g.translate(cm * S, row * S); fn(); g.restore(); };
    const glow = (col, x, y, d, a) => { const k = g.createRadialGradient(x, y, 0, x, y, d); k.addColorStop(0, col); k.addColorStop(1, 'rgba(0,0,0,0)'); g.globalAlpha = a; g.fillStyle = k; g.fillRect(x - d, y - d, 2 * d, 2 * d); g.globalAlpha = 1; };
    const man = (x, y, s, col) => { O(col, x, y, 1.9 * s); g.fillStyle = col; g.beginPath(); g.ellipse(x, y + 5.6 * s, 3.3 * s, 3.9 * s, 0, Math.PI, 0); g.fill(); g.fillRect(x - 3.3 * s, y + 5.5 * s, 6.6 * s, 30); };      // 창 안의 사람(머리와 어깨)
    const write = (s, x, y, size, col, lit) => { g.font = '800 ' + size + 'px "Malgun Gothic", "Apple SD Gothic Neo", "Noto Sans KR", "Noto Sans CJK KR", sans-serif'; if (lit) { g.shadowColor = col; g.shadowBlur = lit * q; } g.fillStyle = col; g.fillText(s, x, y); g.shadowBlur = 0; };
    // 불 켜진 방 / 불 꺼진 유리
    const room = (x, y, w, h) => {
      const warm = r() < 0.72, k = 0.5 + r() * 0.5, t = r(); V(x, y, w, h, warm ? ['#a87f45', '#eabb6a', '#ffdc92'] : ['#6f94b8', '#aed0ec', '#d8edff']);
      glow(warm ? '#fff4d0' : '#ffffff', x + w * (0.3 + 0.4 * r()), y + 3, 15, 0.85);
      if (t < 0.3) for (const s of [0, 1]) { V(s ? x + w - 10 : x, y, 10, h, ['#c89062', '#8d5b3c'], 0.85); for (let i = 1; i < 4; i++) R('#5c3a26', (s ? x + w - 10 : x) + i * 2.5, y, 0.6, h, 0.5); }      // 커튼
      else if (t < 0.52) { const e = h * (0.3 + 0.5 * r()); R(warm ? '#c9a66c' : '#9fb8d0', x, y, w, e, 0.8); for (let i = 0; i < e; i += 2) R('#4a3a26', x, y + i, w, 0.6, 0.55); }      // 블라인드
      else if (t < 0.7) man(x + w * (0.25 + 0.5 * r()), y + h * 0.44, 1.15, '#3d2a20');
      else if (t < 0.85) { const e = x + w * 0.74; R('#5b4632', e - 3, y + h - 6, 6, 6); for (let i = 0; i < 7; i++) L('#3f6a3c', 1.3, [[e, y + h - 6], [e + (i - 3) * 2.4, y + h - 13 - 4 * r()]]); }      // 화분
      else { R('#6b4a30', x + 3, y + h * 0.3, 14, h * 0.7); for (let j = 0; j < 4; j++) for (let i = 0; i < 6; i++) R(['#b5533c', '#d8b25c', '#4f7a8c', '#e8dcc0', '#7a4f6a'][Math.floor(r() * 5)], x + 4 + i * 2.1, y + h * 0.33 + j * 6, 1.7, 4.8); }      // 책장
      R('#131935', x, y, w, h, (1 - k) * 0.8);
    };
    const dark = (x, y, w, h) => { V(x, y, w, h, ['#2c3a6e', '#19224c', '#0f1631']); if (r() < 0.4) for (const s of [0, 1]) R('#343b63', s ? x + w - 8 : x, y, 8, h, 0.55); g.save(); g.beginPath(); g.rect(x, y, w, h); g.clip(); L('#9fb4ff', 5, [[x + w * 0.15, y + h + 4], [x + w * 0.62, y - 4]], 0.10); L('#9fb4ff', 2, [[x + w * 0.38, y + h + 4], [x + w * 0.85, y - 4]], 0.10); g.restore(); };
    for (let row = 0; row < 3; row++) for (let cm = 0; cm < 8; cm++) cell(cm, row, 1, () => {      // 벽 + 창
      R('#262d50', 0, 0, S, S); R('#1a2040', 0, 0, S, 3); R('#39416e', 0, 3, S, 1.3); R('#1d2346', 0, 4.3, 0.7, S, 0.8); R('#1d2346', 0, 60, S, 0.6, 0.6);
      const x = 11, y = 13, w = 42, h = 37, lit = r() < 0.44, k = r(); R('#161b35', x - 2.4, y - 2.4, w + 4.8, h + 3.4); R('#4b558a', x - 2.4, y - 3.2, w + 4.8, 0.9, 0.7); (lit ? room : dark)(x, y, w, h);
      R('#0f142b', x + w / 2 - 0.9, y, 1.8, h); R('#0f142b', x, y + h * 0.28, w, 1); R('#424b7c', x - 3.4, y + h + 1, w + 6.8, 2.2); R('#131831', x - 3.4, y + h + 3.2, w + 6.8, 1.4, 0.8);
      if (row === 1 && cm === 2) { V(x, y, w, h, ['#d8ecff', '#a9cbe8']); const s = '학원'; for (let i = 0; i < 2; i++) { R('#1f57a8', x + 1.4 + i * (w / 2 + 0.4), y + 8, w / 2 - 2.6, 20); write(s[i], x + w * (0.26 + 0.49 * i), y + 18.4, 15, '#ffffff'); } R('#0f142b', x + w / 2 - 0.9, y, 1.8, h); }      // 창에 붙인 글자
      else if (k < 0.28) { R('#5d6590', x + w - 17, y + h + 2.4, 17, 9.6); R('#757eab', x + w - 17, y + h + 2.4, 17, 1); O('#2c3358', x + w - 10.5, y + h + 7.4, 3.7); L('#5d6590', 0.6, [[x + w - 14, y + h + 7.4], [x + w - 7, y + h + 7.4]]); L('#5d6590', 0.6, [[x + w - 10.5, y + h + 4], [x + w - 10.5, y + h + 11]]); }      // 실외기
      else if (k < 0.5) { R('#525c93', x - 4, y + h * 0.6, w + 8, 1.2); for (let i = 0; i <= 16; i++) R('#465083', x - 4 + i * (w + 7) / 16, y + h * 0.6, 0.8, h * 0.4 + 1); }      // 난간
    });
    for (let row = 3; row < 6; row++) for (let cm = 0; cm < 8; cm++) cell(cm, row, 1, () => {      // 유리벽
      R('#0c1128', 0, 0, S, S); const lit = r() < 0.34, cool = r() < 0.6, k = 0.55 + r() * 0.45;
      for (const x of [1.4, 33]) {
        if (!lit) { V(x, 1.4, 29.6, 51, ['#2a3a72', '#1a2550', '#131a3a']); L('#a8bcff', 6, [[x + 2, 56], [x + 22, -4]], 0.07); continue; }
        V(x, 1.4, 29.6, 51, cool ? ['#9fc3e2', '#7fa3c8', '#46618c'] : ['#e2bd80', '#c4934e', '#7a5630']); for (let j = 0; j < 3; j++) R('#ffffff', x + 4 + j * 8.6, 4 + j % 2 * 2.2, 5, 1.3, 0.95);
        const t = r(); if (t < 0.4) { R('#2a3350', x + 3, 42, 11, 1.4); R('#2a3350', x + 5, 34, 7, 6); R('#bfe4ff', x + 5.8, 34.8, 5.4, 4.2, 0.9); R('#2a3350', x + 17, 43.4, 9, 9); } else if (t < 0.65) man(x + 8 + 14 * r(), 30, 1.2, '#26304e'); else if (t < 0.85) for (let i = 0; i < 22; i += 1.8) R('#33405f', x, 1.4 + i, 29.6, 0.6, 0.6);
        R('#0c1128', x, 1.4, 29.6, 51, (1 - k) * 0.75);
      }
      V(0, 52.4, S, 11.6, ['#28325f', '#121833']); R('#46548f', 0, 52.4, S, 0.8, 0.9); R('#070b1c', 0, 63.2, S, 0.8);
    });
    const goods = ['#e2503c', '#f0c23c', '#3f8fd0', '#58a65a', '#f2f2ee', '#d977a8', '#f08a3c', '#7b62b8'], pick = () => goods[Math.floor(r() * goods.length)];
    SHOPS.forEach(([name, bg, fg, kind], cm) => cell(cm, 6, 1, () => {      // 가게: 빛나는 간판, 진열창, 문
      R('#161b34', 0, 0, S, S); R(bg, 1.2, 2.4, S - 2.4, 16.4); V(1.2, 2.4, S - 2.4, 16.4, ['rgba(255,255,255,.28)', 'rgba(255,255,255,0)', 'rgba(0,0,0,.22)']); R('#ffffff', 1.2, 2.4, S - 2.4, 0.7, 0.5);
      if (kind === 'med') { R('#0a9a4a', 7, 9.2, 9, 3); R('#0a9a4a', 10, 6.2, 3, 9); } else if (kind === 'bike') for (const e of [8, 16]) { g.strokeStyle = fg; g.lineWidth = 1; g.beginPath(); g.arc(e, 12.4, 3.1, 0, 6.3); g.stroke(); if (e < 9) L(fg, 1, [[8, 12.4], [10.4, 7.6], [14.4, 7.6], [16, 12.4], [12, 12.4], [10.4, 7.6]]); }
      write(name, kind === 'med' || kind === 'bike' ? 39 : 32, 11.2, name.length > 2 ? 12 : 13.4, fg, 3);
      const x = 3.4, y = 22, w = 40, h = 34.5; V(0, 18.8, S, 4.4, ['#2c3152', '#11152b']);
      const back = { cafe: ['#5e3c22', '#d79a55', '#96653a'], mart: ['#f2fbff', '#cfe4f4', '#8fadc6'], bar: ['#6a2a14', '#e88a3c', '#8c3c1a'], bike: ['#eef4fb', '#b4c7dc', '#7388a6'], med: ['#f6fff9', '#d6f0e2', '#9cc8b2'], flower: ['#fff3ea', '#f0cfc4', '#b08a86'], book: ['#6a5236', '#dcb878', '#96744a'] }[kind]; V(x, y, S - 6.8, h, back);
      if (kind === 'cafe' || kind === 'bar') { for (const e of [11, 23, 35]) { L('#241812', 0.5, [[e, y], [e, y + 6]]); O(kind === 'bar' ? '#ff8a4a' : '#fff0c0', e, y + 7.4, 2); glow(kind === 'bar' ? '#ffb070' : '#ffe9b0', e, y + 7.4, 11, 0.75); } R('#2b2622', 9, y + 11, 15, 7); for (let i = 0; i < 3; i++) R('#e8dcc4', 11, y + 12.6 + i * 1.8, 6 + 5 * r(), 0.6); man(14, 40, 1.15, '#2e1c14'); man(34, 41, 1.1, '#3a2218'); R('#3a2416', x, 50, w, 7); R('#6e4a2c', x, 49.4, w, 1); }
      else if (kind === 'mart' || kind === 'med') { for (let i = 0; i < 4; i++) R('#ffffff', x + 3 + i * 10, y + 1.2, 6, 1.2); for (let j = 0; j < 3; j++) { const e = y + 7 + j * 9; R('#7f93aa', x, e + 7, w, 0.9); for (let i = 0; i < 17; i++) { const z = 3.6 + r() * 3; R(kind === 'med' && r() < 0.6 ? '#ffffff' : pick(), x + 0.8 + i * 2.3, e + 7 - z, 1.9, z); } } if (kind === 'mart') man(30, 38, 1.2, '#33405a'); }
      else if (kind === 'bike') for (const [bx, by, col, s] of [[13.5, 49, '#d8343a', 1], [31, 47, '#2f7fd8', 1], [24, 33, '#f0b42c', 0.8]]) { g.strokeStyle = '#1c2438'; g.lineWidth = 1.1; for (const e of [-6.2, 6.2]) { g.beginPath(); g.arc(bx + e * s, by, 4.6 * s, 0, 6.3); g.stroke(); } L(col, 1.4, [[bx - 6.2 * s, by], [bx - 1.5 * s, by], [bx + 4 * s, by - 7 * s], [bx - 3 * s, by - 7 * s], [bx - 6.2 * s, by]]); L(col, 1.4, [[bx - 1.5 * s, by], [bx - 3.6 * s, by - 8.6 * s]]); L(col, 1.4, [[bx + 6.2 * s, by], [bx + 3.6 * s, by - 9 * s]]); L('#1c2438', 1.2, [[bx + 2.6 * s, by - 9.4 * s], [bx + 5.6 * s, by - 9.4 * s]]); L('#1c2438', 1.4, [[bx - 5.4 * s, by - 8.8 * s], [bx - 2 * s, by - 8.8 * s]]); }
      else if (kind === 'flower') { for (let i = 0; i < 60; i++) { const e = x + 2 + r() * (w - 4), z = 34 + r() * 20; L('#3f7a40', 0.8, [[e, z], [e + (r() - 0.5) * 3, z + 5]], 0.8); } for (let i = 0; i < 85; i++) O(['#e2456b', '#f6d04a', '#ffffff', '#c86ad0', '#ff8a5a', '#f7a8c4'][Math.floor(r() * 6)], x + 2 + r() * (w - 4), 33 + r() * 20, 0.9 + r() * 1.1); for (let i = 0; i < 6; i++) R('#a8643c', x + 1.5 + i * 6.5, 52, 5, 5); }
      else for (let j = 0; j < 4; j++) { const e = y + 1.5 + j * 8.2; R('#5a3c22', x, e + 7, w, 1); for (let i = x + 0.6; i < x + w - 1;) { const z = 1.2 + r() * 1.3, d = 4.6 + r() * 2; R(['#a8382c', '#2c5a8a', '#d8b050', '#3f7050', '#e6dcc2', '#6a3f66', '#c8703a'][Math.floor(r() * 7)], i, e + 7 - d, z, d); i += z + 0.25; } }
      V(46.4, y, 14, h, ['#fff4d8', '#e8c48a', '#a87c4a'], 0.8); R('#131831', 45, y, 1.6, h); R('#131831', 60.4, y, 1.6, h); R('#1c2342', 46.4, y + 24, 14, 10.5); R('#e6eaf2', 48.2, y + 14, 0.9, 7); R('#c8303a', 51, y + 7, 7, 3.6); R('#ffffff', 52, y + 8.4, 5, 0.8);      // 문과 손잡이, 알림판
      R('#131831', x - 1.6, y, 1.6, h); R('#131831', x + w * 0.5 - 0.6, y, 1.2, h); g.save(); g.beginPath(); g.rect(x, y, w, h); g.clip(); L('#ffffff', 5, [[x + 4, 60], [x + 22, 18]], 0.10); g.restore(); V(0, 56.5, S, 7.5, ['#343a5c', '#0d1124']);
    }));
    ['#262d50', '#262d50', '#161a30', '#ff4a4a', '#121831', '#121831', '#ffe9b0', '#ff5a7a'].forEach((col, cm) => R(col, cm * S, 7 * S, S, S));
    VSIGNS.forEach(([name, bg, fg], cm) => cell(cm, 8, 3, () => { const H = 3 * S, n = name.length; R(bg, 0, 0, S, H); V(0, 0, S, H, ['rgba(255,255,255,.22)', 'rgba(255,255,255,0)', 'rgba(0,0,0,.2)']); g.strokeStyle = fg; g.globalAlpha = 0.75; g.lineWidth = 2.4; g.strokeRect(5, 5, S - 10, H - 10); g.globalAlpha = 1; for (let i = 0; i < n; i++) write(name[i], S / 2, H * (0.5 + (i - (n - 1) / 2) * (n > 2 ? 0.285 : 0.36)) + 2, n > 2 ? 42 : 46, fg, 5); }));
    const big = (x, y, s, a, b2) => { for (const e of [-15, 15]) { g.strokeStyle = a; g.lineWidth = 1.8; g.beginPath(); g.arc(x + e * s, y, 11 * s, 0, 6.3); g.stroke(); } L(b2, 2.6, [[x - 15 * s, y], [x - 3.6 * s, y], [x + 9.6 * s, y - 17 * s], [x - 7 * s, y - 17 * s], [x - 15 * s, y]]); L(b2, 2.6, [[x - 3.6 * s, y], [x - 8.6 * s, y - 21 * s]]); L(b2, 2.6, [[x + 15 * s, y], [x + 8.6 * s, y - 21.6 * s]]); L(a, 2.2, [[x + 6 * s, y - 22.6 * s], [x + 13 * s, y - 22.6 * s], [x + 14.6 * s, y - 18 * s]]); L(a, 2.6, [[x - 13 * s, y - 21.6 * s], [x - 4.6 * s, y - 21.6 * s]]); };      // 광고판의 자전거
    for (const [x0, st, s, sub, col, k] of [[0, ['#2a1658', '#a83a78', '#ff9a56'], '오늘도 한 바퀴', '달리면 기분이 좋아져요', '#fff4dc', 0], [4, ['#04253e', '#0b6a8c', '#5fd0c4'], '밤바람 라이딩', '도심 한 바퀴 야간 코스', '#eafffb', 1]]) { g.save(); g.beginPath(); g.rect(x0 * S, 11 * S, 4 * S, S); g.clip(); g.translate(x0 * S, 11 * S); V(0, 0, 4 * S, S, st); if (k) { O('#fdf6d8', 226, 16, 8); O('#0a5a7a', 222.5, 14, 7); for (let i = 0; i < 26; i++) O('#ffffff', r() * 256, r() * 34, 0.6, 0.7); } else O('#ffd98a', 52, 50, 24, 0.55); for (let i = 0; i < 9; i++) R(k ? '#03202f' : '#3a1440', i * 30 - 4, 50 - r() * 16, 22, 40, 0.55); big(50, 47, 1, col, k ? '#ffd24a' : '#ffffff'); write(s, 166, 25, 24, col, 3); write(sub, 166, 46, 10.5, col); g.strokeStyle = '#0e1226'; g.lineWidth = 3; g.strokeRect(1.5, 1.5, 4 * S - 3, S - 3); g.restore(); }
    const t = new THREE.CanvasTexture(c); t.colorSpace = THREE.SRGBColorSpace; t.wrapS = THREE.RepeatWrapping; t.anisotropy = 8;
    return t;
  }
  // 창문 달린 상자. st 0: 벽+창, 1: 유리벽. shop 이면 맨 아래에 가게 층을 둔다. tint 는 건물마다 조금씩 다른 색조.
  function wbox(b, x0, x1, y0, y1, z0, z1, st, rnd, tint, shop) {
    const S = st * 3, pl = PLAIN[st];
    for (const [ax, az, bx, bz, w, sh] of [[x1, z1, x1, z0, z1 - z0, 1], [x0, z0, x0, z1, z1 - z0, 0.8], [x0, z1, x1, z1, x1 - x0, 0.92], [x1, z0, x0, z0, x1 - x0, 0.74]]) {
      const c = mul(tint, sh), cols = Math.max(1, Math.round(w / CW));
      const band = (ya, yb, r0, r1, nu) => { const u0 = Math.floor(rnd() * 8) / 8, u1 = u0 + nu / 8, v0 = 1 - r1 / BR, v1 = 1 - r0 / BR, lo = shop && r0 < 6 ? Math.max(0, 1 - (ya - SH) / 9) : 0; b.quad([ax, ya, az], [bx, ya, bz], [bx, yb, bz], [ax, yb, az], [c[0] * (1 + 0.42 * lo), c[1] * (1 + 0.27 * lo), c[2] * (1 + 0.1 * lo)], [u0, v0], [u1, v0], [u1, v1], [u0, v1]); };
      let y = y0;
      if (shop) { b.quad([ax, y0 - 0.4, az], [bx, y0 - 0.4, bz], [bx, y0, bz], [ax, y0, az], mul(c, 0.6), pl, pl, pl, pl); band(y0, y0 + SH, 6, 7, Math.max(1, Math.round(w / SH))); y += SH; }
      let n = Math.max(1, Math.round((y1 - y) / FH)); const fh = (y1 - y) / n;
      while (n > 0) { const s = Math.floor(rnd() * 3), k = Math.min(3 - s, n); band(y, y + k * fh, S + s, S + s + k, cols); y += k * fh; n -= k; }
    }
    const rf = PLAIN.roof; b.quad([x0, y1, z1], [x1, y1, z1], [x1, y1, z0], [x0, y1, z0], mul(tint, 0.9), rf, rf, rf, rf);
  }
  // 벽에서 길 쪽으로 튀어나온 세로 간판(폭 1.05 m × 높이 3.15 m): 양쪽 면에 글자
  function vsign(b, x, y, z, k) {
    const w = 1.05, h = 3.15, d = 0.11, u0 = k / 8, u1 = (k + 1) / 8, v0 = 1 / BR, v1 = 4 / BR, A = [x, y, z], C = [x + w, y + h, z], e = PLAIN.roof, L = [1, 1, 1], q = (a, bb, c, dd) => b.quad(a, bb, c, dd, [2.4, 2.4, 2.6], e, e, e, e);
    b.quad([A[0], y, z + d], [C[0], y, z + d], [C[0], C[1], z + d], [A[0], C[1], z + d], L, [u0, v0], [u1, v0], [u1, v1], [u0, v1]); b.quad([C[0], y, z - d], [A[0], y, z - d], [A[0], C[1], z - d], [C[0], C[1], z - d], L, [u0, v0], [u1, v0], [u1, v1], [u0, v1]);
    q([C[0], y, z + d], [C[0], y, z - d], [C[0], C[1], z - d], [C[0], C[1], z + d]); q([A[0], C[1], z + d], [C[0], C[1], z + d], [C[0], C[1], z - d], [A[0], C[1], z - d]); q([A[0], y, z - d], [C[0], y, z - d], [C[0], y, z + d], [A[0], y, z + d]);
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
      pbox(b, 4.1, h + 1.4, -6, 4.6, H, 6, 'roof', 1.4); { const u = (vr % 2) * 0.5, y0 = h + 1.7, y1 = H - 0.3, w = Math.min(5.7, (y1 - y0) * 2.4); b.quad([4.66, y0, w], [4.66, y0, -w], [4.66, y1, -w], [4.66, y1, w], [1, 1, 1], [u, 0], [u + 0.5, 0], [u + 0.5, 1 / BR], [u, 1 / BR]); } top = H;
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
    for (const [x, z] of [[[5, -6], [5, 6]], [], [[5.5, -7.9], [5.5, 0.4], [5.5, 7.9]], [[5.5, -5], [5.5, 5]], [[4, -5.6], [4.4, 7.6]], [[5, -4.2], [5, 4.2]]][type]) { if (rnd() < 0.22) continue; const m = H > 20 && rnd() < 0.5 ? 2 : 1; for (let i = 0; i < m; i++) vsign(b, x, SH + 0.45 + i * 3.45, z, Math.floor(rnd() * 8)); }      // 길 쪽 벽의 세로 간판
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
    const b = new Buf(), j = a => (rnd() - 0.5) * 2 * a, d0 = hx('#35363a'), d1 = hx('#63666b'), d2 = hx('#96999e');
    if (lod) {
      const n = 4; let h0 = 0.9;
      for (let i = 0; i < n; i++) {
        const z0 = -2 + i * 4 / n, z1 = z0 + 4 / n, h1 = i === n - 1 ? 0.9 : 0.82 + rnd() * 0.16, c = mix(d0, d1, 0.4 + rnd() * 0.6);
        hexa(b, [[-0.27, -0.3, z0], [0.27, -0.3, z0], [0.2, h0, z0], [-0.2, h0, z0], [-0.27, -0.3, z1], [0.27, -0.3, z1], [0.2, h1, z1], [-0.2, h1, z1]], { side: c, top: mix(d1, d2, 0.5 + rnd() * 0.4), front: mul(c, 1.1) }, { nb: 1 });
        h0 = h1;
      }
      return b;
    }
    // 벌집처럼 맞물려 쌓은 돌 세 줄(가운데 줄은 반 칸 밀려 있다). 길 쪽(+x)은 둥글게 깎고, 뒤쪽은 맨 윗줄만 둥글고 나머지는 납작하다
    box(b, -0.17, -0.3, -2, 0.1, 0.72, 2, mix(d0, d1, 0.25), { nb: 1 });      // 돌 틈으로 보이는 속
    const Y = [-0.14, 0.31, 0.64, 0.96], n = 6, st = 4 / n;
    for (let r = 0; r < 3; r++) {
      const Z = [-2], top = r === 2; for (let k = 1; k < (r === 1 ? n + 1 : n); k++) Z.push(-2 + (r === 1 ? k - 0.5 : k) * st + j(0.09)); Z.push(2);
      for (let k = 0; k + 1 < Z.length; k++) {
        const z0 = Z[k] + 0.012, z1 = Z[k + 1] - 0.012, zm = (z0 + z1) / 2 + j(0.05), y0 = Y[r], y1 = Y[r + 1] + (top ? j(0.07) : 0), ym = (y0 + y1) / 2, rx = [0.29, 0.26, 0.22][r] + j(0.035), tint = rnd(), q = 0.035;
        const P = [[y0 + q, z0], [y0 - q + 0.012, zm], [y0 + q, z1], [y1 - q - 0.012, z1], [y1 + q - 0.012, zm], [y1 - q - 0.012, z0]].map(p => [p[0] + j(0.016), p[1]]), ring = (x, s) => P.map(p => [x + j(0.018), ym + (p[0] - ym) * (s + j(0.05)), zm + (p[1] - zm) * (s + j(0.05))]);
        const V = [[rx + 0.03, ym + j(0.05), zm + j(0.06)], ...ring(rx, 0.7), ...ring(0.07, 1)], F = [], six = (f, g) => { for (let i = 0; i < 6; i++) { const e = (i + 1) % 6; F.push([f + i, f + e, g + e], [f + i, g + e, g + i]); } };
        for (let i = 0; i < 6; i++) F.push([0, 1 + (i + 1) % 6, 1 + i]); six(1, 7);
        if (top) { V.push(...ring(-rx * 0.9, 0.72)); six(7, 13); } else V.push(...ring(-0.2, 0.96).map(p => [-0.2, p[1], p[2]]));
        for (let i = 1; i < 5; i++) F.push([13, 13 + i, 14 + i]);
        const N = V.map(() => [0, 0, 0]), FN = F.map(f => { const m = cross(sub(V[f[1]], V[f[0]]), sub(V[f[2]], V[f[0]])); for (const i of f) for (let c = 0; c < 3; c++) N[i][c] += m[c]; return nrm(m); });
        const lo = mul(mix(d0, d1, tint * 0.7 + 0.25), 0.9), hi = mix(d1, d2, tint * 0.7 + 0.25), C = N.map((m, i) => { N[i] = nrm(m); return mix(lo, hi, cl(N[i][1] * 0.75 + 0.45, 0, 1)); });
        F.forEach((f, i) => b.tri(V[f[0]], V[f[1]], V[f[2]], C[f[0]], C[f[1]], C[f[2]], ...f.map(v => nrm(mix(N[v], FN[i], 0.3)))));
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
    bush: SM, bushA: SM, rock: SM, rockS: SM, rockB: SM, tetra: SM, reed: { unit: 'h', variants: 3, shadow: false, rot: true, lods: 2 },
    lamp: ONE, lampN: ONE, 'lampN:glow': GL, 'lampN:pool': GL, turbine: Object.assign({ hub: HUB }, ONE), 'turbine:rotor': ONE, lighthouse: ONE,
    bld0: BL, bld1: BL, bld2: BL, bld3: BL, bld4: BL, bld5: BL,
    post: { unit: 'm', variants: 1, shadow: false, rot: true, lods: 1 }, guard: LN, wall: Object.assign({}, LN, { variants: 3, lods: 2 }), fence: Object.assign({}, LN, { variants: 2 }),
    barrierR: LN, barrierW: LN, barrierB: LN, bench: { unit: 'm', variants: 1, shadow: true, rot: false, lods: 1 }
  };
  const FIT = /^(tree|pine|bush|rock|reed|tetra)/;
  function build(kind, vr, lod) {
    const rnd = rng(hash(kind + '#' + vr) + 11);
    if (LEAF[kind]) return broadleaf(kind, vr, lod, rnd);
    if (kind === 'pine' || kind === 'pineS') return pine(vr, lod, rnd, kind === 'pineS');
    if (kind === 'treeP') return palm(vr, lod, rnd);
    if (kind === 'bush' || kind === 'bushA') return bush(kind, vr, lod, rnd);
    if (kind.startsWith('rock')) return rock(kind, vr, lod, rnd);
    if (kind === 'tetra') return tetra(vr, lod, rnd);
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
  const GEO = {}, MAT = {}, TEX = {}, AVG = {}, LODK = { pine: 1.15, pineS: 1.27, bush: 1.14, bushA: 1.15, reed: 1.08, rock: 1.05, rockS: 1.08, rockB: 1.07 };      // LODK: 평균 색을 맞춘 뒤에도 남는 밝기 차이(tests/props_demo.html 의 __lodcmp 로 잰 것)를 메우는 배율
  function avgCol(b) {      // 멀리 옆에서 볼 때의 평균 밝기·색: 넓이 × 보이는 정도(선 면일수록) × 받는 빛(법선이 위를 볼수록)
    const p = b.p, c = b.c, n = b.n, s = [0, 0, 0]; let A = 0;
    for (let i = 0; i < p.length; i += 9) {
      const ux = p[i + 3] - p[i], uy = p[i + 4] - p[i + 1], uz = p[i + 5] - p[i + 2], vx = p[i + 6] - p[i], vy = p[i + 7] - p[i + 1], vz = p[i + 8] - p[i + 2], gx = uy * vz - uz * vy, gy = uz * vx - ux * vz, gz = ux * vy - uy * vx, ar = Math.hypot(gx, gy, gz);
      if (ar < 1e-12) continue;
      const vis = (0.3 + 0.7 * Math.hypot(gx, gz) / ar) * (gy < -0.3 * ar ? 0.3 : 1), w = ar * vis; A += w;      // 아래를 보는 면은 거의 가려진다
      for (let q = 0; q < 3; q++) { const lit = 0.35 + 0.65 * cl(0.3 + 0.7 * n[i + q * 3 + 1], 0, 1); for (let k = 0; k < 3; k++) s[k] += w * lit * c[i + q * 3 + k] / 3; }
    }
    return [s[0] / (A || 1), s[1] / (A || 1), s[2] / (A || 1)];
  }
  function geo(kind, variant, lod) {
    const I = INFO[kind]; if (!I) throw new Error('T3Props: 모르는 종류 ' + kind);
    const v = ((variant | 0) % I.variants + I.variants) % I.variants, l = Math.min(lod | 0, I.lods - 1), key = kind + '|' + v + '|' + l;
    if (GEO[key]) return GEO[key];
    const b = build(kind, v, l);
    if (FIT.test(kind) && I.lods > 1) {      // 먼 모양의 평균 색을 가까운 모양에 맞춘다 (바뀌는 순간이 눈에 띄지 않게)
      if (!l) AVG[kind + '|' + v] = avgCol(b);
      else { if (!AVG[kind + '|' + v]) geo(kind, v, 0); const a = AVG[kind + '|' + v], m = avgCol(b), c = b.c; for (let i = 0; i < c.length; i++) c[i] *= cl(a[i % 3] / (m[i % 3] || 1), 0.5, 2) * (LODK[kind] || 1); }
    }
    return GEO[key] = finish(b, FIT.test(kind));
  }

  /* --- 재질 --- */
  function glowTex() {
    const c = document.createElement('canvas'); c.width = c.height = 128; const g = c.getContext('2d', { willReadFrequently: true }), rg = g.createRadialGradient(64, 64, 2, 64, 64, 64);
    g.fillStyle = '#000'; g.fillRect(0, 0, 128, 128);
    rg.addColorStop(0, '#fff6dc'); rg.addColorStop(0.1, '#ffdf9e'); rg.addColorStop(0.28, '#7a5a2c'); rg.addColorStop(0.6, '#22180a'); rg.addColorStop(1, '#000000');
    g.fillStyle = rg; g.fillRect(0, 0, 128, 128);
    const t = new THREE.CanvasTexture(c); t.colorSpace = THREE.SRGBColorSpace; return t;
  }
  /* 잎 무늬 한 장(가로 4칸 × 세로 2칸): 0 넓은 잎, 1 벚꽃, 2 바늘잎 가지, 3 성긴 잎(단풍), 4·5 풀, 6 들꽃, 7 먼 침엽수 한 그루.
     빨강 = 밝기(1 배 = 128), 초록 = 채워진 곳, 파랑 = 꽃 자리(들꽃의 꽃잎만 인스턴스 색을 받는다). 빈 곳도 중간 밝기로 칠해 멀리서 가장자리가 검어지지 않는다 */
  function leafTex() {
    if (TEX.leaf) return TEX.leaf;
    const Q = 256, c = document.createElement('canvas'); c.width = Q * 4; c.height = Q * 2; const g = c.getContext('2d', { willReadFrequently: true }), r = rng(5), col = (v, m) => 'rgb(' + Math.round(cl(v, 0, 255)) + ',255,' + (m ? 255 : 0) + ')';
    g.fillStyle = 'rgb(128,0,0)'; g.fillRect(0, 0, Q * 4, Q * 2);
    const cell = (k, f) => { g.save(); g.beginPath(); g.rect((k % 4) * Q, (k >> 2) * Q, Q, Q); g.clip(); g.translate((k % 4) * Q + Q / 2, (k >> 2) * Q + Q / 2); f(); g.restore(); };
    const leaf = (x, y, a, L, W, v) => { g.save(); g.translate(x, y); g.rotate(a); g.fillStyle = col(v); g.beginPath(); g.moveTo(-L, 0); g.quadraticCurveTo(-L * 0.1, -W * 1.5, L, 0); g.quadraticCurveTo(-L * 0.1, W * 1.5, -L, 0); g.fill(); g.strokeStyle = col(v * 0.78); g.lineWidth = 1.4; g.beginPath(); g.moveTo(-L, 0); g.lineTo(L * 0.8, 0); g.stroke(); g.restore(); };
    const spray = (n, L, W, R) => { for (let i = 0; i < n; i++) { const f = i / n, a = r() * 6.283, d = R * Math.sqrt(1 - f * 0.85) * (0.55 + 0.45 * r()), x = Math.cos(a) * d, y = Math.sin(a) * d; leaf(x, y, a + (r() - 0.5) * 1.8, L * (0.75 + r() * 0.5), W * (0.8 + r() * 0.5), 70 + 78 * f + r() * 62); } };
    cell(0, () => spray(88, 21, 10, 104)); cell(3, () => spray(62, 21, 12, 104));
    // 벚꽃: 잔가지에 꽃이 송이송이 뭉쳐 핀 모양. 송이마다 위는 밝고 아래는 어둡고, 송이 사이는 비워 둔다
    for (let k = 0; k < 370; k++) r();      // 뒤 칸들의 무늬가 바뀌지 않게 같은 수만큼 넘긴다
    cell(1, () => { const q = rng(31), P = []; for (let k = 0; k < 2600 && P.length < 74; k++) { const a = q() * 6.283, d = 108 * Math.sqrt(q()), x = Math.cos(a) * d, y = Math.sin(a) * d, s = (1.16 - 0.42 * d / 108) * (9.5 + q() * 6); if (P.every(p => Math.hypot(p[0] - x, p[1] - y) > (p[2] + s) * 0.72)) P.push([x, y, s]); }
      g.lineCap = 'round'; for (let k = 0; k < 9; k++) { const a = k * 0.698 + q() * 0.4; g.strokeStyle = col(46 + q() * 18); g.lineWidth = 2.6; g.beginPath(); g.moveTo(0, 0); g.quadraticCurveTo(Math.cos(a + 0.3) * 50, Math.sin(a + 0.3) * 50, Math.cos(a) * 98, Math.sin(a) * 98); g.stroke(); }      // 송이 사이로 비치는 잔가지
      for (const p of P) { const n = Math.round(p[2] * 1.5), tone = (q() - 0.5) * 16; for (let i = 0; i < n; i++) { const f = i / n, a = i * 2.4 + q(), d = p[2] * Math.sqrt(1 - f * 0.92), x = p[0] + Math.cos(a) * d, y = p[1] + Math.sin(a) * d, v = 126 + tone - 20 * (y - p[1]) / p[2] + 12 * f + (q() - 0.5) * 30, w = 2.7 + q() * 1.5;
        g.fillStyle = col(v); for (let k = 0; k < 3; k++) { g.beginPath(); g.arc(x + Math.cos(a + k * 2.1) * w * 0.7, y + Math.sin(a + k * 2.1) * w * 0.7, w * 0.8, 0, 6.3); g.fill(); } } } });
    cell(2, () => { const nd = (x0, y0, a, L, v, w) => { g.strokeStyle = col(v); g.lineWidth = w; g.beginPath(); g.moveTo(x0, y0); g.lineTo(x0 + Math.cos(a) * L, y0 + Math.sin(a) * L); g.stroke(); };
      const twig = (x, y, a, L, n) => { for (let i = 0; i < n; i++) { const f = i / n, px = x + Math.cos(a) * L * f, py = y + Math.sin(a) * L * f, l = 24 * (1 - f * 0.5) * (0.8 + r() * 0.4); for (const s of [-1, 1]) nd(px, py, a + s * (0.75 + r() * 0.35), l, 82 + 70 * f + r() * 46, 4.2); } nd(x, y, a, L * 1.06, 70, 4); };
      for (let i = 0; i < 6; i++) for (const s of [-1, 1]) { const f = i / 6; twig(0, 112 - f * 190, -1.571 + s * (1.05 - f * 0.35), 104 * (1 - f * 0.62), 13); } twig(0, 118, -1.571, 226, 26); });
    const blades = (n, w, lean) => { for (let i = 0; i < n; i++) { const f = i / n, x = (r() - 0.5) * 150, h = (0.45 + 0.52 * r()) * 236 * (1 - Math.abs(x) / 260), tx = x + (r() - 0.5) * lean + x * 0.35, W = w * (0.7 + r() * 0.6), v = 84 + 50 * f + r() * 34, gr = g.createLinearGradient(0, 128, 0, 128 - h); gr.addColorStop(0, col(v * 0.62)); gr.addColorStop(0.6, col(v)); gr.addColorStop(1, col(v * 1.3)); g.fillStyle = gr;
      g.beginPath(); const yb = 130 - x * x / 190 - r() * 6; g.moveTo(x - W * 0.5, yb); g.quadraticCurveTo(x - W * 0.9 + (tx - x) * 0.15, 128 - h * 0.6, tx, 128 - h); g.quadraticCurveTo(x + W * 0.9 + (tx - x) * 0.15, 128 - h * 0.6, x + W * 0.5, yb); g.fill(); } };
    cell(4, () => blades(34, 6.5, 74)); cell(5, () => blades(24, 6, 110));
    cell(6, () => { blades(7, 4, 50); for (let i = 0; i < 13; i++) { const x = (r() - 0.5) * 120, tx = cl(x * 1.5 + (r() - 0.5) * 40, -104, 104), ty = -104 + r() * 150, q = 5.5 + r() * 3.5, a0 = r() * 6; g.strokeStyle = col(92); g.lineWidth = 4; g.beginPath(); g.moveTo(x * 0.6, 130); g.quadraticCurveTo(x, 40, tx, ty); g.stroke();
      const v = 118 + r() * 26; g.fillStyle = col(v, 1); for (let k = 0; k < 6; k++) { g.beginPath(); g.ellipse(tx + Math.cos(a0 + k * 1.047) * q, ty + Math.sin(a0 + k * 1.047) * q * 0.8, q * 0.66, q * 0.5, a0 + k * 1.047, 0, 6.3); g.fill(); } g.fillStyle = col(150); g.beginPath(); g.arc(tx, ty, q * 0.45, 0, 6.3); g.fill(); } });
    cell(7, () => { const N = 15; for (let i = N - 1; i >= 0; i--) {      // 멀리 있는 침엽수 한 그루: 아래층부터 위로 겹쳐 그린다. 층마다 위는 밝고 아래 그늘은 어둡다
      const f = (i + 0.6) / N, y = -122 + f * 222, w = 10 + f * 100, dr = 9 + f * 17, n = Math.round(7 + f * 16);
      for (const pass of [0, 1]) for (let k = 0; k < n; k++) { const u = (k + r() * 0.8) / (n - 0.2) * 2 - 1, x1 = u * w * (0.82 + r() * 0.24), y1 = y + dr * (0.5 + Math.abs(u) * 0.75 + r() * 0.35) + (pass ? 0 : 7), v = pass ? 104 + r() * 58 : 46 + r() * 16; g.strokeStyle = col(v); g.lineCap = 'round'; g.lineWidth = pass ? 6.5 + f * 3 : 11 + f * 5; g.beginPath(); g.moveTo(u * w * 0.12, y - 7); g.quadraticCurveTo(x1 * 0.6, y - 4 + (pass ? 0 : 7), x1, Math.min(y1, 124)); g.stroke(); } }
      g.fillStyle = col(150); g.beginPath(); g.moveTo(0, -127); g.lineTo(5, -104); g.lineTo(-5, -104); g.fill(); });
    const t = new THREE.CanvasTexture(c); t.anisotropy = 2; return TEX.leaf = t;
  }
  // 잎 판을 카메라(그림자에서는 해) 쪽으로 세운다: 가운데만 자리를 옮기고 네 귀퉁이는 화면에서 벌린다. 판마다 돌아간 각도는 가운데 자리로 정해 늘 같다
  const T3_FACE = '\n if (aB.w > 0.0 && uv.x > 0.0005) { vec4 fc = vec4(transformed + aB.xyz, 1.0); float fs = aB.w, fr = dot(position + aB.xyz, vec3(37.0, 17.0, 29.0));\n#ifdef USE_INSTANCING\n fc = instanceMatrix * fc; fs *= length(instanceMatrix[1].xyz);\n#endif\n  fc = modelViewMatrix * fc; vec2 fq = step(0.5, fract(uv * vec2(4.0, 2.0))) * 2.0 - 1.0; fc.xy += vec2(fq.x * cos(fr) - fq.y * sin(fr), fq.x * sin(fr) + fq.y * cos(fr)) * fs; mvPosition = fc; gl_Position = projectionMatrix * fc; }';
  // 잎 무늬를 오려 내는 셰이더를 붙인다 (Lambert 재질·그림자 깊이 재질 둘 다). flower: 안 주면 나무(거의 옆에서 보이는 판은 가는 줄로 늘어져 보여서 뺀다), false 풀, true 들꽃
  const leafLit = { value: 0.1 };      // 잎을 통과해 비치는 빛: 해를 등진 수관이 시커멓게 죽지 않게 (밤 0). 꽃(무늬 1번 칸)은 잎보다 얇아 세 배쯤 비친다
  function leafy(sh, depth, flower) {
    if (!depth && flower === undefined) { sh.uniforms.uT3g = leafLit; sh.fragmentShader = 'uniform float uT3g;\n' + sh.fragmentShader.replace('#include <emissivemap_fragment>', '#include <emissivemap_fragment>\n if (vT3l.x > 0.0005) { vec2 lc = fract(vT3l) * vec2(4.0, 2.0); float fl = step(1.0, lc.x) * step(lc.x, 2.0) * step(1.0, lc.y); totalEmissiveRadiance += diffuseColor.rgb * uT3g * mix(vec3(1.0), vec3(3.3, 2.7, 2.75), fl); }'); }
    sh.fragmentShader = sh.fragmentShader.replace('#include <normal_fragment_begin>', '#include <normal_fragment_begin>\n#ifdef DOUBLE_SIDED\n normal *= faceDirection;\n#endif');
    sh.uniforms.tT3l = { value: leafTex() };
    sh.vertexShader = 'varying vec2 vT3l;\n' + sh.vertexShader.replace('#include <project_vertex>', '#include <project_vertex>\n vT3l = uv;' + (flower === undefined ? T3_FACE : ''));
    if (flower === undefined) sh.vertexShader = 'attribute vec4 aB;\n' + sh.vertexShader;
    sh.fragmentShader = 'varying vec2 vT3l; uniform sampler2D tT3l;\n' + sh.fragmentShader.replace('#include <alphamap_fragment>', '#include <alphamap_fragment>\n { float core = step(1.5, vT3l.x); vec4 t = texture2D(tT3l, vT3l - vec2(2.0 * core, 0.0)); if (core > 0.5) { ' + (depth ? '' : 'float pk = smoothstep(0.3, 0.55, min(diffuseColor.g, diffuseColor.b)), sg = smoothstep(0.2, 0.7, t.g); diffuseColor.rgb = mix(mix(diffuseColor.rgb * 0.62, pow(diffuseColor.rgb, vec3(2.2)) * 0.66, pk), diffuseColor.rgb * (0.42 + 1.3 * t.r), sg);') + ' } else if (vT3l.x > 0.0005) { if (t.g < 0.45) discard;' + (depth || flower !== undefined ? '' : '\n#if defined(USE_FOG) && !defined(FOG_EXP2)\n if (vFogDepth > mix(fogNear, fogFar, 0.58 + 0.32 * fract(52.98 * fract(dot(gl_FragCoord.xy, vec2(0.0671, 0.00584)))))) discard;\n#endif\n if (abs(dot(normalize(cross(dFdx(vViewPosition), dFdy(vViewPosition))), normalize(vViewPosition))) < 0.26) discard;') + (depth ? '' : (flower ? ' diffuseColor.rgb = mix(vec3(0.07, 0.17, 0.04), diffuseColor.rgb, step(0.5, t.b));' : '') + ' diffuseColor.rgb *= 0.2 + 1.6 * t.r;') + ' } }');
  }
  // 그림자에도 잎 모양이 나오게 한다
  function leafDepth() { if (MAT.leafD) return MAT.leafD; const m = MAT.leafD = new THREE.MeshDepthMaterial({ depthPacking: THREE.RGBADepthPacking, side: THREE.DoubleSide }); m.onBeforeCompile = sh => leafy(sh, true); m.customProgramCacheKey = () => 't3leafD'; return m; }
  const LEAFY = /^(tree(?!P)|bush|pine)/;
  function mat(kind) {
    if (LEAFY.test(kind)) { if (!MAT.leaf) { MAT.leaf = new THREE.MeshLambertMaterial({ vertexColors: true, side: THREE.DoubleSide }); MAT.leaf.extensions = { derivatives: true }; MAT.leaf.onBeforeCompile = sh => leafy(sh); } return MAT.leaf; }
    const k = kind.startsWith('bld') ? 'bld' : kind === 'lampN:glow' || kind === 'lampN:pool' ? kind : 'std';
    if (MAT[k]) return MAT[k];
    if (k === 'std') return MAT[k] = new THREE.MeshLambertMaterial({ vertexColors: true });
    // 건물은 조명과 상관없이 창이 빛나야 해서 빛을 안 받는 재질. 면마다 밝기는 꼭짓점 색에 구워 넣었다.
    if (k === 'bld') return MAT[k] = new THREE.MeshBasicMaterial({ vertexColors: true, map: TEX.bld || (TEX.bld = bldTex()) });
    const glow = TEX.glow || (TEX.glow = glowTex());
    if (k === 'lampN:glow') return MAT[k] = new THREE.MeshBasicMaterial({ vertexColors: true, map: glow, blending: THREE.AdditiveBlending, transparent: true, depthWrite: false, side: THREE.DoubleSide, forceSinglePass: true, toneMapped: false, fog: false });
    return MAT[k] = new THREE.MeshBasicMaterial({ vertexColors: true, map: glow, blending: THREE.AdditiveBlending, transparent: true, opacity: 0.55, depthWrite: false, toneMapped: false, fog: false, polygonOffset: true, polygonOffsetFactor: -2, polygonOffsetUnits: -2 });
  }

  /* --- 아치: 길을 가로지르는 문 (실제 크기). 기둥 안쪽 너비 9.3 m, 현수막 아래 4.8 m, 전체 높이 6.6 m --- */
  const ARCH = {
    finish: { text: 'FINISH', bg: '#15181d', fg: '#ffffff', acc: '#f2c230' }, start: { text: 'START', bg: '#15181d', fg: '#ffffff', acc: '#f2c230' }, kom: { text: 'KOM', bg: '#e5484d', fg: '#ffffff', acc: '#e5484d' },
    sprint: { text: 'SPRINT', bg: '#22b07d', fg: '#ffffff', acc: '#22b07d' }, end: { text: '끝', bg: '#6b7280', fg: '#ffffff', acc: '#6b7280' }
  };
  function bannerTex(type) {
    const A = ARCH[type], c = document.createElement('canvas'); c.width = 1024; c.height = 176; const g = c.getContext('2d', { willReadFrequently: true }), W = 1024, H = 176;
    g.fillStyle = A.bg; g.fillRect(0, 0, W, H);
    if (type === 'finish' || type === 'start') { for (const x0 of [0, W - 264]) for (let i = 0; i < 6; i++) for (let k = 0; k < 4; k++) { g.fillStyle = (i + k) % 2 ? '#f4f4f4' : '#15181d'; g.fillRect(x0 + i * 44, k * 44, 44, 44); } }
    else if (type === 'kom') { g.fillStyle = '#ffffff'; g.fillRect(0, 0, 250, H); g.fillRect(W - 250, 0, 250, H); g.fillStyle = '#e5484d'; for (const x0 of [0, W - 250]) for (let i = 0; i < 4; i++) for (let k = 0; k < 3; k++) { g.beginPath(); g.arc(x0 + 34 + i * 60 + (k % 2) * 30 - 8, 30 + k * 58, 19, 0, 6.3); g.fill(); } }
    else if (type === 'sprint') { g.fillStyle = 'rgba(255,255,255,.9)'; for (const s of [-1, 1]) for (let i = 0; i < 3; i++) { const x = s < 0 ? 60 + i * 64 : W - 60 - i * 64; g.beginPath(); g.moveTo(x - s * 26, 22); g.lineTo(x + s * 30, H / 2); g.lineTo(x - s * 26, H - 22); g.lineTo(x - s * 58, H - 22); g.lineTo(x - s * 2, H / 2); g.lineTo(x - s * 58, 22); g.fill(); } }
    else { g.fillStyle = 'rgba(255,255,255,.22)'; for (const x0 of [0, W - 240]) for (let i = -2; i < 6; i++) { g.beginPath(); g.moveTo(x0 + i * 60, H); g.lineTo(x0 + i * 60 + 30, H); g.lineTo(x0 + i * 60 + 120, 0); g.lineTo(x0 + i * 60 + 90, 0); g.fill(); } g.fillStyle = A.bg; g.fillRect(240, 0, W - 480, H); }
    g.fillStyle = 'rgba(0,0,0,.28)'; g.fillRect(0, H - 10, W, 10); g.fillStyle = 'rgba(255,255,255,.14)'; g.fillRect(0, 0, W, 8);
    g.fillStyle = A.fg; g.font = '900 128px system-ui, "Segoe UI", "Malgun Gothic", sans-serif'; g.textAlign = 'center'; g.textBaseline = 'middle';
    g.fillText(A.text, W / 2, H / 2 + 6);
    const t = new THREE.CanvasTexture(c); t.colorSpace = THREE.SRGBColorSpace; t.anisotropy = 8; return t;
  }
  // 하나씩 그리는 것(아치·표지판)의 재질: 인스턴스로 그리는 사물과 나눠 쓰면 three.js 가 매 장 셰이더를 다시 고른다
  const one = () => MAT.one || (MAT.one = new THREE.MeshLambertMaterial({ vertexColors: true }));
  // 기둥을 감싼 천: 옆면마다 세로로 쓴 글자와 아래쪽 빗금. 위아래 그림 한 장을 네 면이 함께 쓴다
  function poleTex(key) {
    const A = ARCH[key], c = document.createElement('canvas'); c.width = 128; c.height = 680; const g = c.getContext('2d', { willReadFrequently: true }), W = 128, H = 680, fin = key === 'finish', dk = '#15181d', bg = fin ? '#f3f5f8' : A.bg, fg = fin ? dk : '#ffffff';
    g.fillStyle = bg; g.fillRect(0, 0, W, H); g.fillStyle = 'rgba(20,28,44,.07)'; for (let y = 0; y < H; y += 85) g.fillRect(0, y, W, 2);
    if (fin) for (let i = 0; i < 4; i++) for (let k = 0; k < 4; k++) { g.fillStyle = (i + k) % 2 ? '#f4f4f4' : dk; g.fillRect(i * 32, k * 32, 32, 32); }
    g.save(); g.beginPath(); g.rect(0, H - 150, W, 150); g.clip(); g.fillStyle = fin ? '#1f6feb' : 'rgba(255,255,255,.92)'; g.fillRect(0, H - 150, W, 150); g.fillStyle = fin ? '#ff8a1f' : A.acc; for (let y = H - 260; y < H + 40; y += 76) { g.beginPath(); g.moveTo(0, y + 70); g.lineTo(W, y); g.lineTo(W, y + 38); g.lineTo(0, y + 108); g.fill(); } g.restore(); g.fillStyle = dk; g.fillRect(0, H - 156, W, 6);
    g.save(); g.translate(W / 2 + 2, fin ? 336 : 268); g.rotate(-Math.PI / 2); g.fillStyle = fg; g.font = '900 62px system-ui, "Segoe UI", "Malgun Gothic", sans-serif'; g.textAlign = 'center'; g.textBaseline = 'middle'; g.fillText(fin ? 'INDOOR RIDE' : A.text, 0, 0, fin ? 360 : 420); g.restore();
    g.fillStyle = 'rgba(0,0,0,.16)'; g.fillRect(0, 0, 5, H); g.fillRect(W - 5, 0, 5, H);
    const t = new THREE.CanvasTexture(c); t.colorSpace = THREE.SRGBColorSpace; t.anisotropy = 8; return t;
  }
  const poleMat = key => MAT['pole|' + key] || (MAT['pole|' + key] = new THREE.MeshLambertMaterial({ map: TEX['pole|' + key] = poleTex(key), emissive: 0xffffff, emissiveMap: TEX['pole|' + key], emissiveIntensity: 0.16 }));
  function poleGeo() {      // 기둥 두 개의 네 면(밑동의 색 띠 위부터 가로 보까지)
    if (GEO.pole) return GEO.pole; const P = [], N = [], U = [], I = [], y0 = 0.3, y1 = 4.8, e = 0.008;
    const q = (ax, az, bx, bz, nx, nz) => { const n = P.length / 3; P.push(ax, y0, az, bx, y0, bz, bx, y1, bz, ax, y1, az); for (let k = 0; k < 4; k++) N.push(nx, 0, nz); U.push(0, 0, 1, 0, 1, 1, 0, 1); I.push(n, n + 1, n + 2, n, n + 2, n + 3); };
    for (const s of [-1, 1]) { const a = Math.min(s * 4.65, s * 5.25) - e, b = Math.max(s * 4.65, s * 5.25) + e, z = 0.3 + e; q(a, z, b, z, 0, 1); q(b, -z, a, -z, 0, -1); q(b, z, b, -z, 1, 0); q(a, -z, a, z, -1, 0); }
    const g = GEO.pole = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.Float32BufferAttribute(P, 3)); g.setAttribute('normal', new THREE.Float32BufferAttribute(N, 3)); g.setAttribute('uv', new THREE.Float32BufferAttribute(U, 2)); g.setIndex(I); return g;
  }
  // 현수막의 재질. 밤에도 글자가 읽히게 조금 빛난다
  const bannerMat = key => MAT['arch|' + key] || (MAT['arch|' + key] = new THREE.MeshLambertMaterial({ map: TEX['arch|' + key] = bannerTex(key), emissive: 0xffffff, emissiveMap: TEX['arch|' + key], emissiveIntensity: 0.3 }));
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
      GEO.banner = GEO.banner || new THREE.PlaneGeometry(10.5, 1.8);
    }
    const grp = new THREE.Group(), frame = new THREE.Mesh(GEO['arch|' + key], one()), f = new THREE.Mesh(GEO.banner, bannerMat(key)), k = new THREE.Mesh(GEO.banner, bannerMat(key));
    f.position.set(0, 5.7, 0.31); k.position.set(0, 5.7, -0.31); k.rotation.y = Math.PI;
    const pole = new THREE.Mesh(poleGeo(), poleMat(key)); pole.receiveShadow = true; pole.userData.flat = true;      // 기둥에 붙은 천이라 그림자는 기둥이 드리운다
    frame.castShadow = true; frame.receiveShadow = true; grp.add(frame, f, k, pole); grp.userData = { type: key, frame, banners: [f, k] }; if (key === 'finish') grp.userData.start = on => { f.material = k.material = bannerMat(on ? 'start' : 'finish'); };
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
      const c = document.createElement('canvas'); c.width = 320; c.height = 192; const g = c.getContext('2d', { willReadFrequently: true });
      g.fillStyle = '#f4f6f8'; g.fillRect(0, 0, 320, 192); g.fillStyle = '#1f6feb'; g.beginPath(); g.roundRect ? g.roundRect(8, 8, 304, 176, 20) : g.rect(8, 8, 304, 176); g.fill();
      g.fillStyle = '#fff'; g.font = '800 96px system-ui, "Segoe UI", "Malgun Gothic", sans-serif'; g.textAlign = 'center'; g.textBaseline = 'middle'; g.fillText(text, 160, 102, 280);
      const t = new THREE.CanvasTexture(c); t.colorSpace = THREE.SRGBColorSpace; t.anisotropy = 4;
      MAT[key] = new THREE.MeshLambertMaterial({ map: t, emissive: 0xffffff, emissiveMap: t, emissiveIntensity: 0.2 });
    }
    const grp = new THREE.Group(), pole = new THREE.Mesh(GEO.sign, one()), face = new THREE.Mesh(GEO.signFace, MAT[key]);
    face.position.set(0, 2.15, 0.022); pole.castShadow = true; grp.add(pole, face); grp.userData = { text, pole, face };
    return grp;
  }

  return {
    geo, mat, arch, sign, leafy, leafDepth, leafLit, card: CELL, hasLeaf: k => LEAFY.test(k),
    info: kind => INFO[kind] || null,
    kinds: Object.keys(INFO),
    tris: g => (g.index ? g.index.count : g.attributes.position.count) / 3
  };
})();
