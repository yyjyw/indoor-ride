/* ===== 살아 있는 것들 3D 모델 (T3Life) =====
   응원하는 사람·깃발·차·배·동물·새·길가 소품. 세상이 비어 보이지 않게 하는 것들이다. T3Props(04e) 와 같은 약속을 따른다.
   규칙: 전부 실제 크기(unit 'm'), 위는 +Y, 길은 Z 방향(라이더는 -Z 로 달린다), 바닥 가운데가 원점이고 y = 0 에 놓인다(배는 물 높이가 0).
     방향이 있는 것(info.rot === false)은 길 왼쪽(x < 0)에 놓였을 때 길을 보도록 +X 를 향한다. 오른쪽에 놓을 때는 Y 로 180° 돌린다.
     차는 길이가 Z 방향이고 앞이 -Z(달리는 방향)다. 배·새도 뱃머리·부리가 -Z.
     따로 움직여야 하는 부분은 '이름:부분' 으로 따로 주고(원점 = 돌리는 축), 붙일 자리는 info(이름).pivot 과 info('이름:부분').pivot 에 있다.
       flag + flag:cloth (Y 축으로 흔든다), bird + bird:wingL / bird:wingR (Z 축으로 퍼덕인다)
   재질은 꼭짓점 색 Lambert 하나를 다 같이 쓴다. 천·돛처럼 얇은 것은 삼각형을 앞뒤로 두 번 넣어 양면으로 만든다.
   파일을 읽는 시점에는 THREE 를 건드리지 않는다(three.min.js 가 defer 로 늦게 올 수 있다). 처음 geo()/mat() 를 부를 때 만든다.
   모양·옷 색은 종류+변형 번호로 씨앗을 정한 난수로 만들어서 언제나 같다.
   무늬가 있는 천(깃발·현수막)은 cloth() 가 무늬 경계선대로 잘라 만들고, 차 옆모습은 바퀴 집을 판 오목한 단면(Prof → extrudeC)이다.
   눈·입·문턱 띠처럼 면 위에 덧붙이는 작은 판은 5~12 mm 띄운다. */
const T3Life = (() => {
  const hx = (() => { const m = {}; return h => m[h] || (m[h] = (c => [c.r, c.g, c.b])(new THREE.Color(h))); })();   // sRGB 16진수 → 선형 rgb
  const mix = (a, b, t) => [a[0] + (b[0] - a[0]) * t, a[1] + (b[1] - a[1]) * t, a[2] + (b[2] - a[2]) * t];
  const mul = (a, k) => [a[0] * k, a[1] * k, a[2] * k];
  const add = (a, b) => [a[0] + b[0], a[1] + b[1], a[2] + b[2]];
  const sub = (a, b) => [a[0] - b[0], a[1] - b[1], a[2] - b[2]];
  const neg = a => [-a[0], -a[1], -a[2]];
  const cl = (x, a, b) => Math.max(a, Math.min(b, x));
  const cross = (a, b) => [a[1] * b[2] - a[2] * b[1], a[2] * b[0] - a[0] * b[2], a[0] * b[1] - a[1] * b[0]];
  const nrm = v => { const l = Math.hypot(v[0], v[1], v[2]) || 1; return [v[0] / l, v[1] / l, v[2] / l]; };
  const hash = s => { let h = 2166136261; for (let i = 0; i < s.length; i++) { h ^= s.charCodeAt(i); h = Math.imul(h, 16777619); } return h >>> 0; };
  const rng = seed => { let a = seed >>> 0; return () => { a = (a + 0x6D2B79F5) | 0; let t = Math.imul(a ^ (a >>> 15), 1 | a); t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t; return ((t ^ (t >>> 14)) >>> 0) / 4294967296; }; };
  const PI = Math.PI, WHITE = [1, 1, 1];

  /* --- 삼각형 모으기 (04e 와 같은 꼴. 넓이가 0 인 삼각형은 버린다: 끝이 뾰족한 대롱에서 생긴다) --- */
  function Buf() { this.p = []; this.n = []; this.c = []; this.ar = null; }
  Buf.prototype.tri = function (a, b, c, ca, cb, cc, na, nb, nc) {
    const x = cross(sub(b, a), sub(c, a)); if (Math.hypot(x[0], x[1], x[2]) < 1e-9) return;
    if (!na) na = nb = nc = nrm(x);
    cb = cb || ca; cc = cc || ca;
    this.p.push(a[0], a[1], a[2], b[0], b[1], b[2], c[0], c[1], c[2]);
    this.n.push(na[0], na[1], na[2], nb[0], nb[1], nb[2], nc[0], nc[1], nc[2]);
    this.c.push(ca[0], ca[1], ca[2], cb[0], cb[1], cb[2], cc[0], cc[1], cc[2]);
  };
  Buf.prototype.tri2 = function (a, b, c, ca, cb, cc) { this.tri(a, b, c, ca, cb, cc); this.tri(a, c, b, ca, cc, cb); };   // 얇은 판: 양면
  // 하늘에 뜬 것(날개·낙하산): 아래에서 올려다봐도 어둡지 않게 앞뒤 모두 위를 보는 법선을 쓴다
  Buf.prototype.tri2u = function (a, b, c, ca, cb, cc) { let n = nrm(cross(sub(b, a), sub(c, a))); if (n[1] < 0) n = neg(n); this.tri(a, b, c, ca, cb, cc, n, n, n); this.tri(a, c, b, ca, cc, cb, n, n, n); };
  Buf.prototype.quad = function (a, b, c, d, col) { this.tri(a, b, c, col); this.tri(a, c, d, col); };
  Buf.prototype.quad2 = function (a, b, c, d, col, back) { this.quad(a, b, c, d, col); this.quad(d, c, b, a, back || col); };
  Buf.prototype.mark = function () { return this.p.length; };
  Buf.prototype.xf = function (from, m) {      // from 뒤에 넣은 것을 옮기고 돌린다 (m: Matrix4, 회전·이동·고른 배율)
    const v = new THREE.Vector3(), p = this.p, n = this.n;
    for (let i = from; i < p.length; i += 3) {
      v.set(p[i], p[i + 1], p[i + 2]).applyMatrix4(m); p[i] = v.x; p[i + 1] = v.y; p[i + 2] = v.z;
      v.set(n[i], n[i + 1], n[i + 2]).transformDirection(m); n[i] = v.x; n[i + 1] = v.y; n[i + 2] = v.z;
    }
  };
  const M4 = (tx, ty, tz, rx, ry, rz, s) => new THREE.Matrix4().compose(new THREE.Vector3(tx, ty, tz), new THREE.Quaternion().setFromEuler(new THREE.Euler(rx || 0, ry || 0, rz || 0)), new THREE.Vector3(s || 1, s || 1, s || 1));
  function finish(b) {         // 같은 꼭짓점은 합쳐 색인을 만든다
    const p = b.p, n = b.n, c = b.c, map = new Map(), idx = [], P = [], N = [], C = [], q = x => Math.round(x * 2e4);
    // 바퀴(b.wh): 꼭짓점마다 aWh = (굴대의 y, z, 1). 굴대는 X 축과 나란하다(앞 = -Z 로 돌린 뒤). 바퀴가 아닌 꼭짓점은 0
    let WH = null; const WA = [];
    if (b.wh) { WH = new Float32Array(p.length); for (let k = 0; k < b.wh.length; k += 2) { const f = b.wh[k], t = b.wh[k + 1]; let cy = 0, cz = 0; for (let i = f; i < t; i += 3) { cy += p[i + 1]; cz += p[i + 2]; } cy /= (t - f) / 3; cz /= (t - f) / 3; for (let i = f; i < t; i += 3) { WH[i] = cy; WH[i + 1] = cz; WH[i + 2] = 1 + k / 2; } } }
    // 팔(b.ar = [시작, 끝, [폭, 축 a, 축 b, 종류], ...]): 구경꾼 재질이 흔든다. 팔이 아닌 꼭짓점은 (0, 0, 0, 1)
    let AR = null; const AA = []; if (b.ar) { AR = new Uint8Array(p.length / 3); for (let k = 0; k < b.ar.length; k += 3) for (let i = b.ar[k] / 3; i < b.ar[k + 1] / 3; i++) AR[i] = k / 3 + 1; }
    for (let i = 0, nv = p.length / 3; i < nv; i++) {
      const a = i * 3, key = (AR ? AR[i] + '/' : '') + q(p[a]) + ',' + q(p[a + 1]) + ',' + q(p[a + 2]) + ',' + Math.round(n[a] * 100) + ',' + Math.round(n[a + 1] * 100) + ',' + Math.round(n[a + 2] * 100) + ',' + Math.round(c[a] * 500) + ',' + Math.round(c[a + 1] * 500) + ',' + Math.round(c[a + 2] * 500);
      let k = map.get(WH ? key + ',' + WH[a + 2] : key);
      if (k === undefined) { k = P.length / 3; map.set(WH ? key + ',' + WH[a + 2] : key, k); P.push(p[a], p[a + 1], p[a + 2]); N.push(n[a], n[a + 1], n[a + 2]); C.push(c[a], c[a + 1], c[a + 2]); if (WH) WA.push(WH[a], WH[a + 1], WH[a + 2] ? 1 : 0); if (AR) { const A = AR[i] ? b.ar[(AR[i] - 1) * 3 + 2] : [0, 0, 0, 1]; AA.push(A[0], A[1], A[2], A[3]); } }
      idx.push(k);
    }
    const g = new THREE.BufferGeometry();
    g.setAttribute('position', new THREE.Float32BufferAttribute(P, 3)); g.setAttribute('normal', new THREE.Float32BufferAttribute(N, 3)); g.setAttribute('color', new THREE.Float32BufferAttribute(C, 3));
    if (WH) g.setAttribute('aWh', new THREE.Float32BufferAttribute(WA, 3)); if (AR) g.setAttribute('aArm', new THREE.Float32BufferAttribute(AA, 4));
    g.setIndex(idx); g.computeBoundingBox(); g.computeBoundingSphere();
    return g;
  }

  /* --- 기본 도형 --- */
  const ICO = [];
  function ico(d) {            // 정이십면체를 쪼갠 공. d = 0: 20면, 1: 80면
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
  /* 덩어리(머리·몸통·양털). o: c 중심, r [rx,ry,rz], d 쪼갬, amp 울퉁불퉁, under 아래쪽 납작하게, flat 0 둥글게 ~ 1 각지게,
     col 한 색 또는 fcol(면 법선, 면 가운데) 면 색, fj 면마다 밝기 흔들기, rnd 난수(amp·fj 를 쓸 때만) */
  function blob(b, o) {
    const I = ico(o.d || 0), V = I.v, F = I.f, nv = V.length / 3, rnd = o.rnd || (() => 0.5), P = [], N = [], amp = o.amp || 0, un = o.under || 1, fl = o.flat || 0, fj = o.fj || 0;
    for (let i = 0; i < nv; i++) {
      const ux = V[i * 3], uy = V[i * 3 + 1], uz = V[i * 3 + 2], f = 1 + amp * (rnd() * 2 - 1);
      P.push([o.c[0] + ux * o.r[0] * f, o.c[1] + (uy < 0 ? uy * un : uy) * o.r[1] * f, o.c[2] + uz * o.r[2] * f]); N.push([0, 0, 0]);
    }
    const FN = [];
    for (let i = 0; i < F.length; i += 3) { const a = F[i], bb = F[i + 1], c = F[i + 2], fn = cross(sub(P[bb], P[a]), sub(P[c], P[a])); FN.push(nrm(fn)); for (const k of [a, bb, c]) { N[k][0] += fn[0]; N[k][1] += fn[1]; N[k][2] += fn[2]; } }
    for (let i = 0; i < nv; i++) N[i] = nrm(N[i]);
    for (let i = 0; i < F.length; i += 3) {
      const a = F[i], bb = F[i + 1], c = F[i + 2], fn = FN[i / 3], k = 1 + (rnd() - 0.5) * 2 * fj, nn = v => fl >= 1 ? fn : fl <= 0 ? N[v] : nrm(mix(N[v], fn, fl));
      const fc = mul(o.fcol ? o.fcol(fn, [(P[a][0] + P[bb][0] + P[c][0]) / 3, (P[a][1] + P[bb][1] + P[c][1]) / 3, (P[a][2] + P[bb][2] + P[c][2]) / 3]) : o.col, k);
      b.tri(P[a], P[bb], P[c], fc, fc, fc, nn(a), nn(bb), nn(c));
    }
  }
  /* 꺾은선을 따라가는 대롱(팔다리·기둥·몸통). pts 점들, rad 반지름들(숫자 또는 [ru, rv] 타원), cols 고리마다 색(하나만 줘도 된다).
     단면 축: 대롱이 서 있으면 u = X, v = Z. XY 평면에 누워 있으면 u = 그 평면 안쪽, v = Z. (o.ref 를 X 로 주면 YZ 평면용: u = 평면 안쪽, v = X)
     o.seg 마디마다 한 색, o.colf(i, k) 마디 i·옆면 k 의 색, o.cap 끝 막기, o.cap0 시작 막기, o.flat 각진 면, o.rot 단면 돌리기,
     o.spot { f(점 번호, 각도), c: [0 보다 큰 곳의 색, 나머지 색], l(각도) 밝기 }: 두 색의 경계를 삼각형 안에서 잘라 매끈하게(얼룩소) */
  function tube(b, pts, rad, sides, cols, o) {
    o = o || {}; const n = pts.length, rings = [], one = typeof cols[0] === 'number', ref = o.ref || (Math.abs(nrm(sub(pts[n - 1], pts[0]))[2]) < 0.9 ? [0, 0, 1] : [1, 0, 0]);
    for (let i = 0; i < n; i++) {
      const i0 = Math.max(0, i - 1), i1 = Math.min(n - 1, i + 1), t = nrm(sub(pts[i1], pts[i0])), u = nrm(cross(ref, t)), v = cross(t, u), R = [], r = rad[i], ru = r.length ? r[0] : r, rv = r.length ? r[1] : r, z = ru * rv === 0;
      let sl = 0; if (o.sl) { const d = sub(pts[i1], pts[i0]), m = q => q.length ? (q[0] + q[1]) / 2 : q; sl = -(m(rad[i1]) - m(rad[i0])) / (Math.hypot(d[0], d[1], d[2]) || 1); }      // o.sl: 굵기가 변하는 만큼 법선을 눕힌다(둥근 어깨)
      for (let k = 0; k < sides; k++) {
        const a = k / sides * 2 * PI + (o.rot || 0), cs = Math.cos(a), sn = Math.sin(a), ncs = z ? cs : cs * rv, nsn = z ? sn : sn * ru;
        R.push({ p: [pts[i][0] + cs * ru * u[0] + sn * rv * v[0], pts[i][1] + cs * ru * u[1] + sn * rv * v[1], pts[i][2] + cs * ru * u[2] + sn * rv * v[2]], n: sl ? nrm(add(nrm([ncs * u[0] + nsn * v[0], ncs * u[1] + nsn * v[1], ncs * u[2] + nsn * v[2]]), mul(t, sl))) : nrm([ncs * u[0] + nsn * v[0], ncs * u[1] + nsn * v[1], ncs * u[2] + nsn * v[2]]) });
      }
      rings.push(R);
    }
    for (let i = 0; i < n - 1; i++) for (let k = 0; k < sides; k++) {
      const c0 = o.colf ? o.colf(i, k) : o.seg ? o.seg[i] : one ? cols : cols[i], c1 = o.colf || o.seg || one ? c0 : cols[i + 1];
      const A = rings[i][k], B = rings[i][(k + 1) % sides], C = rings[i + 1][(k + 1) % sides], D = rings[i + 1][k];
      if (o.spot) {
        const S = o.spot, w = (q, i, k) => { const a = k / sides * 2 * PI + (o.rot || 0); return { p: q.p, n: q.n, v: S.f(i, a) || 1e-6, l: S.l(a) }; }, a = w(A, i, k), e = w(B, i, k + 1), f = w(C, i + 1, k + 1), h = w(D, i + 1, k);
        for (const T of [[a, e, f], [a, f, h]]) for (const s of [1, -1]) {
          const P = []; for (let q = 0; q < 3; q++) { const u = T[q], v = T[(q + 1) % 3]; if (u.v * s > 0) P.push(u); if (u.v * v.v < 0) { const t = u.v / (u.v - v.v); P.push({ p: mix(u.p, v.p, t), n: nrm(mix(u.n, v.n, t)), l: u.l + (v.l - u.l) * t }); } }
          const c = S.c[s > 0 ? 0 : 1]; for (let q = 1; q + 1 < P.length; q++) b.tri(P[0].p, P[q].p, P[q + 1].p, mul(c, P[0].l), mul(c, P[q].l), mul(c, P[q + 1].l), P[0].n, P[q].n, P[q + 1].n);
        } continue;
      }
      if (o.flat) { b.tri(A.p, B.p, C.p, c0, c0, c1); b.tri(A.p, C.p, D.p, c0, c1, c1); }
      else { b.tri(A.p, B.p, C.p, c0, c0, c1, A.n, B.n, C.n); b.tri(A.p, C.p, D.p, c0, c1, c1, A.n, C.n, D.n); }
    }
    const capc = o.capc || (o.seg ? o.seg[n - 2] : one ? cols : cols[n - 1]);
    if (o.cap) for (let k = 0; k < sides; k++) b.tri(pts[n - 1], rings[n - 1][k].p, rings[n - 1][(k + 1) % sides].p, capc);
    if (o.cap0) { const c = o.capc0 || (o.seg ? o.seg[0] : one ? cols : cols[0]); for (let k = 0; k < sides; k++) b.tri(pts[0], rings[0][(k + 1) % sides].p, rings[0][k].p, c); }
  }
  // 꼭짓점 8개짜리 상자 (p0~3: z0 쪽 아래왼·아래오른·위오른·위왼, p4~7: z1 쪽). cols: 한 색 또는 { side, top, bottom, front(+X) }
  function hexa(b, p, col, o) {
    o = o || {}; const s = col.side || col, t = col.top || s, f = col.front || s;
    b.quad(p[4], p[5], p[6], p[7], s); b.quad(p[1], p[0], p[3], p[2], s); b.quad(p[5], p[1], p[2], p[6], f); b.quad(p[0], p[4], p[7], p[3], col.back || s);
    b.quad(p[7], p[6], p[2], p[3], t); if (!o.nb) b.quad(p[0], p[1], p[5], p[4], col.bottom || s);
  }
  const box = (b, x0, y0, z0, x1, y1, z1, col, o) => hexa(b, [[x0, y0, z0], [x1, y0, z0], [x1, y1, z0], [x0, y1, z0], [x0, y0, z1], [x1, y0, z1], [x1, y1, z1], [x0, y1, z1]], col, o);
  // 오목해도 되는 단순 다각형(반시계)을 삼각형 [i, j, k] 들로 나눈다 (귀 자르기)
  function earclip(P) {
    const idx = P.map((_, i) => i), out = [], ar = (a, b, c) => (b[0] - a[0]) * (c[1] - a[1]) - (b[1] - a[1]) * (c[0] - a[0]);
    for (let guard = 0; idx.length > 3 && guard < 500; guard++) {
      let cut = -1, flat = -1;
      for (let i = 0; i < idx.length && cut < 0; i++) {
        const m = idx.length, ia = idx[(i + m - 1) % m], ib = idx[i], ic = idx[(i + 1) % m], A = P[ia], B = P[ib], C = P[ic], w = ar(A, B, C);
        if (Math.abs(w) < 1e-10) { flat = i; continue; }
        if (w < 0) continue;
        if (idx.every(j => j === ia || j === ib || j === ic || !(ar(A, B, P[j]) > -1e-10 && ar(B, C, P[j]) > -1e-10 && ar(C, A, P[j]) > -1e-10))) { out.push([ia, ib, ic]); cut = i; }
      }
      if (cut < 0 && flat < 0) break;
      idx.splice(cut < 0 ? flat : cut, 1);
    }
    if (idx.length === 3) out.push(idx);
    return out;
  }
  // (x,y) 단면을 Z 로 밀어낸다. prof 는 +Z 에서 볼 때 반시계 방향이고 오목해도 된다(바퀴 집을 판 차 옆모습). cols 는 변마다 색
  function extrudeC(b, prof, z0, z1, cols, capc) {
    const n = prof.length;
    for (let i = 0; i < n; i++) { const p = prof[i], q = prof[(i + 1) % n]; b.quad([p[0], p[1], z1], [p[0], p[1], z0], [q[0], q[1], z0], [q[0], q[1], z1], cols[i] || cols[0]); }
    for (const t of earclip(prof)) { const A = prof[t[0]], B = prof[t[1]], C = prof[t[2]]; b.tri([A[0], A[1], z1], [B[0], B[1], z1], [C[0], C[1], z1], capc); b.tri([A[0], A[1], z0], [C[0], C[1], z0], [B[0], B[1], z0], capc); }
  }
  // 원판(n 쪽을 본다). two 면 뒤에서도 보인다
  function disc(b, c, n, r, sides, col, two, rot) {
    const u = nrm(cross(Math.abs(n[1]) < 0.9 ? [0, 1, 0] : [1, 0, 0], n)), v = cross(n, u), P = [];
    for (let k = 0; k < sides; k++) { const a = k / sides * 2 * PI + (rot || 0); P.push(add(c, add(mul(u, Math.cos(a) * r), mul(v, Math.sin(a) * r)))); }
    for (let k = 0; k < sides; k++) two ? b.tri2(c, P[k], P[(k + 1) % sides], col) : b.tri(c, P[k], P[(k + 1) % sides], col);
  }
  // 뿔(파라솔·천막 지붕·삿갓). 밑면 가운데 c, 반지름 r, 높이 h. colf(k) 옆면 색, under 를 주면 안쪽도 그 색으로 그린다
  function cone(b, c, r, h, sides, colf, under, rot) {
    const A = [c[0], c[1] + h, c[2]], P = [];
    for (let k = 0; k < sides; k++) { const a = k / sides * 2 * PI + (rot || 0); P.push([c[0] + Math.cos(a) * r, c[1], c[2] + Math.sin(a) * r]); }
    for (let k = 0; k < sides; k++) { const p = P[k], q = P[(k + 1) % sides]; b.tri(q, p, A, colf(k)); if (under) b.tri(p, q, A, under); }
  }
  // +X 를 보는 네모 (차 앞면·자판기 앞면의 무늬)
  const fx = (b, x, z0, y0, z1, y1, col) => b.quad([x, y0, z1], [x, y0, z0], [x, y1, z0], [x, y1, z1], col);
  const lerp = mix;
  // 사다리꼴 옆면을 세로로 잘라 칸마다 색을 준다(차 유리와 기둥). A0→A1 아래 변, B0→B1 위 변, cuts 0~1, cols 가 null 인 칸은 건너뛴다. flip: 반대쪽 면
  function strip(b, A0, A1, B0, B1, cuts, cols, flip) {
    for (let i = 0; i < cols.length; i++) {
      if (!cols[i]) continue;
      const a = lerp(A0, A1, cuts[i]), bb = lerp(A0, A1, cuts[i + 1]), c = lerp(B0, B1, cuts[i + 1]), d = lerp(B0, B1, cuts[i]);
      flip ? b.quad(bb, a, d, c, cols[i]) : b.quad(a, bb, c, d, cols[i]);
    }
  }
  // 천: 격자 점 G[i][j] 를 양면으로. 법선을 꼭짓점마다 고르게 해서 부드럽게 접힌다. colf(i, j, k) 는 칸 (i,j) 의 k 번째 삼각형 색. up: 앞뒤 모두 위를 보는 법선
  function sheet(b, G, colf, up) {
    const ni = G.length - 1, nj = G[0].length - 1, N = G.map(r => r.map(() => [0, 0, 0])), T = [];
    for (let i = 0; i < ni; i++) for (let j = 0; j < nj; j++) [[[i, j], [i + 1, j], [i + 1, j + 1]], [[i, j], [i + 1, j + 1], [i, j + 1]]].forEach((t, k) => {
      const P = t.map(q => G[q[0]][q[1]]), fn = cross(sub(P[1], P[0]), sub(P[2], P[0]));
      for (const q of t) { const n = N[q[0]][q[1]]; n[0] += fn[0]; n[1] += fn[1]; n[2] += fn[2]; }
      T.push([t, P, colf(i, j, k)]);
    });
    for (const [t, P, col] of T) { const n = t.map(q => { const v = nrm(N[q[0]][q[1]]); return up && v[1] < 0 ? neg(v) : v; }), s = up ? 1 : -1; b.tri(P[0], P[1], P[2], col, col, col, n[0], n[1], n[2]); b.tri(P[0], P[2], P[1], col, col, col, mul(n[0], s), mul(n[2], s), mul(n[1], s)); }
  }
  // 위가 열린 상자(짐칸·바구니). t 벽 두께, co 바깥, ci 안, cf 바닥
  function tray(b, x0, y0, z0, x1, y1, z1, t, co, ci, cf) {
    const X0 = x0 + t, X1 = x1 - t, Z0 = z0 + t, Z1 = z1 - t, yf = y0 + t, rim = mix(co, WHITE, 0.15);
    b.quad([x0, y0, z1], [x1, y0, z1], [x1, y1, z1], [x0, y1, z1], co); b.quad([x1, y0, z0], [x0, y0, z0], [x0, y1, z0], [x1, y1, z0], co); b.quad([x1, y0, z1], [x1, y0, z0], [x1, y1, z0], [x1, y1, z1], co); b.quad([x0, y0, z0], [x0, y0, z1], [x0, y1, z1], [x0, y1, z0], co);
    b.quad([X1, yf, Z1], [X0, yf, Z1], [X0, y1, Z1], [X1, y1, Z1], ci); b.quad([X0, yf, Z0], [X1, yf, Z0], [X1, y1, Z0], [X0, y1, Z0], ci); b.quad([X1, yf, Z0], [X1, yf, Z1], [X1, y1, Z1], [X1, y1, Z0], ci); b.quad([X0, yf, Z1], [X0, yf, Z0], [X0, y1, Z0], [X0, y1, Z1], ci);
    b.quad([X0, yf, Z1], [X1, yf, Z1], [X1, yf, Z0], [X0, yf, Z0], cf);
    b.quad([x0, y1, z1], [x1, y1, z1], [X1, y1, Z1], [X0, y1, Z1], rim); b.quad([x1, y1, z1], [x1, y1, z0], [X1, y1, Z0], [X1, y1, Z1], rim); b.quad([x1, y1, z0], [x0, y1, z0], [X0, y1, Z0], [X1, y1, Z0], rim); b.quad([x0, y1, z0], [x0, y1, z1], [X0, y1, Z1], [X0, y1, Z0], rim);
  }

  /* --- 응원하는 사람 ---
     키 1.72 m 로 만든 다음 고르게 줄이거나 키운다. 앞 = +X, 오른손 = +Z. 변형 번호: 자세 8가지(v % 8) × 옷차림.
     옷차림(바지·치마, 겉옷, 모자, 머리 모양, 안경, 가방·목도리)은 변형 번호로 정해서 16명이 고르게 섞인다. 색만 난수로 뽑는다 */
  const SKINS = ['#f3cfae', '#e8b995', '#d39f77', '#a06d49'], HAIRS = ['#1b1512', '#2b211b', '#4a3323', '#77777b', '#b98a4a'];
  const TOPS = ['#c2403c', '#d67f3c', '#d9b44c', '#3d8f6c', '#3c6ca6', '#6f5f9c', '#c16a8c', '#ecebe5', '#4c97a3', '#d08a82', '#879a5c', '#2f3a50'];
  const PANTS = ['#27324a', '#3a3f4a', '#5b6472', '#7a5a3c', '#1d2026', '#c9b891', '#3b5b8c'];
  const POSES = ['down', 'wave', 'cheer', 'clap', 'phone', 'bell', 'child', 'flag'];
  const ARMS = {             // 오른팔의 [팔꿈치, 손목]. 왼팔은 z 를 뒤집는다
    down: [[0, 1.11, 0.25], [0.05, 0.85, 0.255]], up: [[0.03, 1.6, 0.31], [0.06, 1.9, 0.38]], wave: [[0.03, 1.5, 0.38], [0.07, 1.8, 0.47]], clap: [[0.13, 1.13, 0.24], [0.25, 1.26, 0.075]],
    phone: [[0.14, 1.12, 0.26], [0.27, 1.3, 0.22]], bell: [[0.12, 1.17, 0.26], [0.25, 1.34, 0.26]], fist: [[0.1, 1.14, 0.26], [0.21, 1.37, 0.21]], flag: [[0.08, 1.49, 0.34], [0.13, 1.77, 0.39]]
  };
  const POSE_ARMS = { down: ['down', 'down'], wave: ['wave', 'down'], cheer: ['up', 'up'], clap: ['clap', 'clap'], phone: ['phone', 'down'], bell: ['bell', 'fist'], child: ['up', 'wave'], flag: ['flag', 'down'] };   // [오른팔, 왼팔]
  /* 머리 만드는 도구(구경꾼·걷는 사람이 함께 쓴다). hy 머리 가운데 높이, hs 머리 크기 배율.
     ball() 턱으로 갈수록 좁아지는 공, shell(배율, 켤 면(x,y,z), 색, 올림) 머리카락 껍질, zf(y, z) 얼굴 겉면의 x, fq 얼굴에 붙이는 네모, cap(아래 높이, 배율, 꼭대기, 색) 모자, nose() 코 */
  function headKit(b, hy, hs, skin) {
    const hc = [0.012, hy, 0], R = [0.098 * hs, 0.128 * hs, 0.084 * hs], shape = from => { for (let i = from; i < b.p.length; i += 3) { const y = (b.p[i + 1] - hy) / R[1]; if (y < 0) { b.p[i + 2] *= 1 + y * 0.3; b.p[i] = 0.012 + (b.p[i] - 0.012) * (1 + y * 0.12) - y * 0.014; } } };
    const zf = (y, z) => { const yy = y / 0.128, zz = z / (0.084 * (yy < 0 ? 1 + yy * 0.3 : 1)); return 0.012 + (0.098 * Math.sqrt(Math.max(0.05, 1 - yy * yy - zz * zz)) * (yy < 0 ? 1 + yy * 0.12 : 1) - (yy < 0 ? yy * 0.014 : 0)) * hs; };
    return {
      zf, ball: () => { const m = b.mark(); blob(b, { c: hc, r: R, d: 1, col: skin }); shape(m); },
      shell: (k, on, col, dy) => { const I = ico(1), V = I.v, m0 = b.mark(); for (let i = 0; i < I.f.length; i += 3) { const T = [0, 1, 2].map(j => { const o = I.f[i + j] * 3; return [V[o], V[o + 1], V[o + 2]]; }), c = mul(add(add(T[0], T[1]), T[2]), 1 / 3); if (!on(c[0], c[1], c[2])) continue; const P = T.map(v => [hc[0] + v[0] * R[0] * k, hc[1] + (dy || 0) + v[1] * R[1] * k, v[2] * R[2] * k]); b.tri(P[0], P[1], P[2], col, col, col, T[0], T[1], T[2]); } shape(m0); },
      fq: (y0, y1, z0, z1, col, dx) => { const d = dx || 0.003, p = (y, z) => [zf(y, z) + d, hy + y * hs, z * hs]; b.quad(p(y0, z1), p(y0, z0), p(y1, z0), p(y1, z1), col); },
      cap: (y0, k, y1, col) => tube(b, [[0.01, hy + y0 * hs, 0], [0.008, hy + 0.075 * hs, 0], [0.004, hy + y1 * 0.86 * hs, 0], [0.002, hy + y1 * hs, 0]], [[0.1 * k * hs, 0.087 * k * hs], [0.092 * k * hs, 0.08 * k * hs], [0.058 * k * hs, 0.05 * k * hs], 0], 9, col, { sl: 1, rot: PI / 9 }),
      nose: () => { const y0 = hy - 0.028 * hs, y1 = hy + 0.008 * hs, x0 = zf(-0.028, 0), x1 = zf(0.008, 0), t = [x0 + 0.02 * hs, y0 + 0.004, 0], w = 0.013 * hs, nc = mul(skin, 0.93); b.tri([x1, y1, 0], t, [x0 - 0.002, y0, w], nc); b.tri([x1, y1, 0], [x0 - 0.002, y0, -w], t, nc); b.tri([x0 - 0.002, y0, -w], [x0 - 0.002, y0, w], t, mul(skin, 0.75)); }
    };
  }
  function visor(b, hy, hs, zf, col) {      // 모자 챙: 가운데가 긴 부채꼴
    const y = hy + 0.044 * hs, V = [-0.075, -0.045, 0, 0.045, 0.075], r = (z, k) => [k ? 0.012 + 0.2 * hs - Math.abs(z) * 0.55 * hs : 0.03 * hs + zf(0.044, z * 0.8) - 0.012, y - (k ? 0.016 : 0) - Math.abs(z) * 0.12, z * hs * (k ? 0.86 : 1)];
    for (let i = 0; i < 4; i++) b.quad2(r(V[i], 0), r(V[i + 1], 0), r(V[i + 1], 1), r(V[i], 1), mul(col, 0.86), mul(col, 0.45));
  }
  function fan(vr, lod, rnd) {
    const b = new Buf(), pose = POSES[vr % 8], pk = a => hx(a[Math.floor(rnd() * a.length)]), q = (m, k) => (vr * m + k) % 16;
    // 색·체형·옷차림은 lod 와 상관없이 같다 (멀어져 lod 가 바뀌어도 같은 사람)
    const ti = (vr * 5 + (vr >> 3) * 2) % TOPS.length, t2 = (vr * 7 + 3) % TOPS.length, top = hx(TOPS[ti]), col2 = hx(TOPS[t2 === ti ? (t2 + 4) % TOPS.length : t2]), propC = hx(TOPS[(vr * 3 + 1) % TOPS.length]);
    const skin = pk(SKINS), hair = pk(HAIRS), pants = pk(PANTS), shoe = hx(rnd() < 0.5 ? '#dfe1e2' : '#2b2e34'), child = pose === 'child';
    const H = child ? 1.18 + rnd() * 0.06 : 1.6 + rnd() * 0.2, wd = 0.92 + rnd() * 0.16, hs = child ? 1.24 : 1;
    const bottoms = q(3, 1) < 8 ? 0 : q(3, 1) < 13 ? 1 : 2;                      // 긴 바지 / 반바지 / 치마
    const outfit = q(5, 2) < 6 ? 0 : q(5, 2) < 11 && !child ? 1 : 2;             // 티셔츠 / 앞을 연 겉옷 / 어깨 색이 다른 옷
    const longS = outfit === 1 || q(7, 5) < 6, gear = q(11, 3) < 5 ? 1 : q(11, 3) < 7 ? 2 : 0;      // 긴소매, 모자(1 챙 모자, 2 털모자)
    const hairdo = bottoms === 2 ? 1 + (vr & 1) : q(13, 6) < 3 ? 1 : q(13, 6) < 6 ? 2 : 0, fem = bottoms === 2 || hairdo > 0;          // 짧은 머리 / 긴 머리 / 묶은 머리
    const shades = q(9, 4) < 4, beard = !child && !fem && q(9, 4) > 13, pack = q(15, 7) < 3, scarf = q(15, 7) > 12;
    const sl = longS ? top : skin, lg = bottoms ? skin : pants, skirtC = vr & 4 ? mul(top, 0.8) : pants, inner = mix(col2, WHITE, 0.6), hairC = gear ? col2 : hair;
    const PA = POSE_ARMS[pose], hy = 1.61, sy = 1.372, sz = (fem ? 0.186 : 0.2) * wd, fx = ((vr * 7) % 5 - 2) * 0.032;      // fx: 두 발을 앞뒤로 조금 어긋나게
    const K = H / (hy + 0.128 * hs), tc = (i, front) => outfit === 1 ? (front ? inner : top) : outfit === 2 && i > 1 ? col2 : top;     // 몸통 색: i = 0 골반, 1 배, 2 가슴, 3 어깨
    const arm = s => { const A = ARMS[PA[s > 0 ? 0 : 1]], e = [A[0][0], A[0][1], s * (A[0][2] + sz - 0.2)], w = [A[1][0], A[1][1], s * (A[1][2] + sz - 0.2)]; return [[0, sy, s * sz], e, w, add(w, mul(nrm(sub(w, e)), 0.075))]; };
    const Hd = arm(1)[3], flagT = [Hd[0] + 0.02, Hd[1] + 0.5, Hd[2] + 0.03];
    // 흔드는 팔: [폭, 축, 축, 종류]. 만세·깃발은 어깨에서, 손 흔들기는 어깨에서 크게, 손뼉은 팔꿈치에서
    const swing = s => { const k = PA[s > 0 ? 0 : 1], A = arm(s); return k === 'up' || k === 'flag' ? [0.13, sy * K, s * sz * K, 1] : k === 'wave' ? [0.24, sy * K, s * sz * K, 1] : k === 'clap' ? [s * 0.2, A[1][0] * K, A[1][2] * K, 2] : k === 'bell' || k === 'fist' ? [0.09, sy * K, s * sz * K, 1] : null; };
    const limb = (s, f) => { const m = b.mark(), w = swing(s); f(arm(s)); if (w) (b.ar || (b.ar = [])).push(m, b.mark(), w); };
    b.ar = [];
    const flag = two => { const t = flagT, f = (y0, y1, c) => b.quad2([t[0], t[1] - y0, t[2]], [t[0], t[1] - y1, t[2]], [t[0] + 0.03, t[1] - y1 - 0.01, t[2] + 0.36], [t[0] + 0.03, t[1] - y0 - 0.01, t[2] + 0.36], c); f(0, 0.13, propC); f(0.13, 0.26, mix(propC, WHITE, 0.85)); };
    if (lod) {               // 멀리서: 대롱 몇 개. 색 덩어리와 윤곽(어깨·치마·머리·든 깃발)만 남긴다
      for (const s of [-1, 1]) tube(b, [[0, bottoms === 2 ? 0.6 : 0.88, s * 0.085], [0.01, 0.5, s * 0.095], [s * fx, 0, s * 0.11]], [bottoms === 2 ? 0.055 : 0.088, 0.06, 0.05], 4, pants, { seg: [bottoms === 2 ? skin : pants, lg] });
      if (bottoms === 2) tube(b, [[0, 0.94, 0], [0.005, 0.56, 0]], [[0.11, 0.17], [0.2, 0.25]], 5, skirtC);
      tube(b, [[0, 0.83, 0], [0.01, 1.1, 0], [0.012, 1.3, 0], [0, 1.41, 0], [0.004, 1.5, 0]], [[0.112, 0.168 * wd], [0.108, (fem ? 0.146 : 0.16) * wd], [0.122, (fem ? 0.172 : 0.186) * wd], [0.095, 0.165 * wd], [0.045, 0.05]], 6, top, { rot: PI / 6, sl: 1, colf: (i, k) => tc(i, k === 2) });
      tube(b, [[0.03, hy - 0.125 * hs, 0], [0.018, hy - 0.06 * hs, 0], [0.004, hy + 0.045 * hs, 0], [0, hy + 0.11 * hs, 0], [0, hy + 0.136 * hs, 0]], [0, [0.085 * hs, 0.074 * hs], [0.106 * hs, 0.09 * hs], [0.07 * hs, 0.06 * hs], 0], 6, skin, { rot: PI / 6, sl: 1, colf: (i, k) => i > 1 ? hairC : k === 2 || k === 1 && i === 0 || k === 3 && i === 0 ? skin : hair });
      for (const s of [-1, 1]) limb(s, A => { tube(b, [A[0], A[1], A[3]], [0.056, 0.046, 0.034], 4, top, { seg: [top, sl] }); if (s > 0 && pose === 'flag') { b.tri2([Hd[0] - 0.012, Hd[1], Hd[2]], [Hd[0] + 0.012, Hd[1], Hd[2]], flagT, hx('#e8e2d0')); flag(); } });
    } else {
      for (const s of [-1, 1]) {      // 다리와 신발
        const an = [s * fx, 0.07, s * 0.108], kn = [0.022 + s * fx * 0.5, 0.49, s * 0.094];
        if (bottoms === 0) tube(b, [[0, 0.93, s * 0.078], [0.012, 0.72, s * 0.088], kn, an], [[0.08, 0.084], [0.083, 0.08], [0.064, 0.062], [0.058, 0.056]], 6, pants, { sl: 1 });
        else {
          tube(b, [[0.014, bottoms === 2 ? 0.66 : 0.6, s * 0.09], kn, [-0.012 + s * fx * 0.8, 0.33, s * 0.1], an], [0.062, 0.052, 0.054, 0.034], 6, skin, { sl: 1 });
          if (bottoms === 1) tube(b, [[0, 0.93, s * 0.078], [0.012, 0.74, s * 0.09], [0.018, 0.53, s * 0.096]], [[0.08, 0.084], [0.088, 0.088], [0.088, 0.084]], 6, pants, { sl: 1 });
        }
        const X = s * fx, Z = s * 0.112; tube(b, [[X - 0.07, 0.045, Z], [X + 0.07, 0.036, Z * 1.06], [X + 0.16, 0.018, Z * 1.1]], [[0.045, 0.04], [0.038, 0.048], [0.018, 0.034]], 5, shoe, { sl: 1, cap: 1 });
      }
      if (bottoms === 2) tube(b, [[0, 0.96, 0], [0.002, 0.8, 0], [0.006, 0.55, 0]], [[0.105, 0.155 * wd], [0.14, 0.196 * wd], [0.178, 0.232 * wd]], 9, skirtC, { rot: PI / 9, sl: 1 });
      // 몸통: 골반 → 허리 → 가슴 → 어깨 → 목. 8각이고 옆면 3 이 앞
      const wa = fem ? 0.138 : 0.157, ch = fem ? 0.172 : 0.186;
      tube(b, [[0, bottoms === 2 ? 0.9 : 0.835, 0], [0.004, 1.06, 0], [0.014, 1.27, 0], [0.004, 1.385, 0], [0, 1.445, 0], [0.004, 1.475, 0]], [[0.128, 0.194 * Math.max(1, wd)], [0.112, wa * wd], [0.126, ch * wd], [0.108, 0.176 * wd], [0.074, 0.108], [0.052, 0.056]], 8, top, { rot: PI / 8, sl: 1, colf: (i, k) => tc(i, k === 3) });
      tube(b, [[0, 1.45, 0], [0.012, 1.55, 0]], [[0.05, 0.052], [0.046, 0.046]], 6, mul(skin, 0.86));      // 목
      // 머리: 턱으로 갈수록 좁아지는 공 + 머리카락 껍질
      const { ball, shell, zf, fq, cap, nose } = headKit(b, hy, hs, skin); ball();
      const hairOn = hairdo ? (x, y) => y > 0.42 || x < 0.12 && y > -0.75 : (x, y) => y > 0.42 || x < 0.14 && y > -0.36;
      shell(1.1, gear ? (x, y, z) => hairOn(x, y, z) && y < 0.4 : hairOn, hair);
      if (beard) shell(1.04, (x, y) => x > 0.1 && y < -0.42, mul(hair, 1.15));
      // 얼굴: 눈썹·눈·코·입
      const dark = hx('#241a15'), lip = mix(mul(skin, 0.7), hx('#a8443f'), 0.45);
      if (shades) { fq(-0.012, 0.024, 0.006, 0.05, hx('#15171b'), 0.008); fq(-0.012, 0.024, -0.05, -0.006, hx('#15171b'), 0.008); fq(0.008, 0.02, -0.01, 0.01, hx('#15171b'), 0.009); }
      else for (const s of [-1, 1]) { const a = s * 0.021, c = s * 0.041; fq(-0.002, 0.014, Math.min(a, c), Math.max(a, c), dark); fq(0.027, 0.034, Math.min(a, c) - 0.003, Math.max(a, c) + 0.003, mix(hair, skin, 0.25)); }
      nose();
      if (!beard) PA[0] === 'down' || pose === 'phone' ? fq(-0.062, -0.054, -0.019, 0.019, lip) : (fq(-0.07, -0.05, -0.019, 0.019, hx('#5e2522')), fq(-0.054, -0.05, -0.016, 0.016, hx('#e9e2da'), 0.004));     // 다문 입 / 소리치는 입
      if (gear === 1) { cap(0.03, 1.12, 0.147, hairC); visor(b, hy, hs, zf, hairC); }   // 모자와 챙
      if (gear === 2) { cap(0.014, 1.15, 0.155, hairC); tube(b, [[0.01, hy + 0.012 * hs, 0], [0.01, hy + 0.045 * hs, 0]], [[0.12 * hs, 0.105 * hs], [0.119 * hs, 0.104 * hs]], 9, mul(hairC, 0.8), { rot: PI / 9 }); blob(b, { c: [0.004, hy + 0.165 * hs, 0], r: [0.034 * hs, 0.034 * hs, 0.034 * hs], col: mix(hairC, WHITE, 0.65) }); }       // 털모자와 방울
      if (hairdo === 1) tube(b, [[-0.04 * hs, hy + 0.03 * hs, 0], [-0.062 * hs, hy - 0.09 * hs, 0], [-0.075 * hs, hy - 0.2 * hs, 0], [-0.07 * hs, hy - 0.27 * hs, 0]], [[0.07 * hs, 0.09 * hs], [0.062 * hs, 0.1 * hs], [0.045 * hs, 0.092 * hs], [0.016, 0.06 * hs]], 7, hair, { sl: 1, cap: 1 });      // 어깨까지 내려오는 머리
      if (hairdo === 2) tube(b, [[-0.08 * hs, hy + 0.04 * hs, 0], [-0.145 * hs, hy + 0.03 * hs, 0], [-0.17 * hs, hy - 0.06 * hs, 0], [-0.15 * hs, hy - 0.19 * hs, 0]], [0.026 * hs, 0.034 * hs, 0.036 * hs, 0.008], 5, hair, { sl: 1 });   // 묶은 머리
      for (const s of [-1, 1]) limb(s, A => {      // 팔: 어깨 → (소매 끝) → 팔꿈치 → 손목 → 손
        const S = A[0], E = A[1], W = A[2], d = nrm(sub(W, E)), mid = mix(S, E, 0.62), in0 = [0, sy + 0.012, s * (sz - 0.075)], k = fem ? 0.88 : 1;
        if (longS) tube(b, [in0, S, E, W], [0.05, 0.063 * k, 0.05 * k, 0.038 * k], 5, top, { sl: 1 });
        else { tube(b, [mix(S, E, 0.4), E, W], [0.046 * k, 0.042 * k, 0.029 * k], 5, skin, { sl: 1 }); tube(b, [in0, S, mid], [0.05, 0.064 * k, 0.06 * k], 5, top, { sl: 1 }); }
        if (E[1] > S[1]) blob(b, { c: S, r: [0.058 * k, 0.064 * k, 0.06 * k], col: top });      // 들어 올린 팔: 어깨를 둥글게 잇는다
        const c = add(W, mul(d, 0.034)), g = pose === 'flag' && s > 0 || pose === 'bell'; blob(b, { c, r: g ? [0.036, 0.036, 0.036] : [0.026 + Math.abs(d[0]) * 0.034, 0.026 + Math.abs(d[1]) * 0.034, 0.022 + Math.abs(d[2]) * 0.034], col: skin });
        if (s > 0 && pose === 'phone') box(b, Hd[0] + 0.012, Hd[1] - 0.05, Hd[2] - 0.04, Hd[0] + 0.024, Hd[1] + 0.1, Hd[2] + 0.04, { side: hx('#1b1d22'), back: hx('#9fd3ff') });
        if (pose === 'bell' && s > 0) tube(b, [[Hd[0], Hd[1] - 0.03, Hd[2]], [Hd[0] + 0.01, Hd[1] - 0.19, Hd[2]]], [0.026, 0.055], 5, hx('#c9983f'), { cap: 1, capc: hx('#6b4a1c') });
        if (s > 0 && pose === 'flag') { tube(b, [[Hd[0], Hd[1] - 0.12, Hd[2]], flagT], [0.011, 0.009], 3, hx('#e8e2d0')); flag(); }
      });
      if (pack) { box(b, -0.215, 1.0, -0.115, -0.1, 1.35, 0.115, { side: mul(propC, 0.7), top: mul(propC, 0.9) }); box(b, -0.245, 1.04, -0.085, -0.215, 1.19, 0.085, mul(propC, 0.55)); for (const s of [-1, 1]) { const z = s * 0.1; b.quad([0.118, 1.12, z + 0.016], [0.118, 1.12, z - 0.016], [0.096, 1.4, z - 0.016], [0.096, 1.4, z + 0.016], mul(propC, 0.55)); } }
      if (scarf) { tube(b, [[0.004, 1.42, 0], [0.006, 1.47, 0], [0.012, 1.51, 0]], [[0.1, 0.125], [0.098, 0.104], [0.066, 0.07]], 8, propC, { rot: PI / 8, sl: 1 }); b.quad2([0.146, 1.2, 0.078], [0.146, 1.2, 0.022], [0.146, 1.3, 0.018], [0.146, 1.3, 0.076], propC); b.quad2([0.146, 1.3, 0.076], [0.146, 1.3, 0.018], [0.102, 1.46, 0.012], [0.102, 1.46, 0.072], propC); }
    }
    // 그늘과 옷 주름: 턱 밑·가랑이·옷자락 아래·겨드랑이는 어둡게, 옷은 꼭짓점마다 밝기를 조금 흔든다
    if (!lod) for (let i = 0; i < b.p.length; i += 3) {
      const x = b.p[i], y = b.p[i + 1], z = Math.abs(b.p[i + 2]); let k = 1;
      if (y < 1.47) { const a = Math.sin(y * 37 + x * 23 + b.p[i + 2] * 31 + vr) * 43758.5; k = 0.93 + 0.13 * (a - Math.floor(a)); }
      if (y < 0.86) k *= 0.8 + 0.2 * Math.min(1, z / 0.12) * Math.min(1, 0.35 + (0.9 - y) * 2.2);
      if (y > 0.95 && y < 1.32 && z > sz * 0.72 && z < sz + 0.02) k *= 0.84;
      if (y > 1.44 && y < 1.52 && z < 0.07) k *= 0.84;
      b.c[i] *= k; b.c[i + 1] *= k; b.c[i + 2] *= k;
    }
    b.xf(0, M4(0, 0, 0, 0, 0, 0, K)); if (!b.ar.length) b.ar = [0, 0, [0, 0, 0, 1]];
    return b;
  }
  /* --- 깃발·현수막 --- */
  /* 무늬 있는 천. 천은 (u, w) 0~1 네모이고 S(u, w) 가 그 점의 자리다. 무늬 경계선(lines 의 [a, b, c] 는 a·u + b·w = c)으로 천을 볼록한 조각으로 자르고
     조각 가운데에서 pat(u, w) 로 색을 정한다. 경계가 삼각형 격자에 걸리지 않아 무늬가 또렷하다. 양면이고 법선은 곡면에서 구해 부드럽게 접힌다.
     선의 넷째 값 g(u, w) 를 주면 가운데가 g 를 만족하는 조각만 자른다(꺾이는 무늬). 이때 선은 다른 온전한 선 위에서 끝나야 틈이 안 생긴다 */
  function cloth(b, S, lines, pat) {
    let polys = [[[0, 0], [1, 0], [1, 1], [0, 1]]];
    const cen = P => { let u = 0, w = 0; for (const p of P) { u += p[0]; w += p[1]; } return [u / P.length, w / P.length]; }, E = 1e-6;
    for (const L of lines) {
      const out = [];
      for (const P of polys) {
        const d = P.map(p => L[0] * p[0] + L[1] * p[1] - L[2]), c = cen(P);
        if ((L[3] && !L[3](c[0], c[1])) || d.every(x => x >= -E) || d.every(x => x <= E)) { out.push(P); continue; }
        const A = [], B = [];
        for (let i = 0; i < P.length; i++) {
          const j = (i + 1) % P.length, p = P[i], q = P[j];
          if (d[i] >= -E) A.push(p); if (d[i] <= E) B.push(p);
          if ((d[i] > E && d[j] < -E) || (d[i] < -E && d[j] > E)) { const t = d[i] / (d[i] - d[j]), m = [p[0] + (q[0] - p[0]) * t, p[1] + (q[1] - p[1]) * t]; A.push(m); B.push(m); }
        }
        if (A.length > 2) out.push(A); if (B.length > 2) out.push(B);
      }
      polys = out;
    }
    const e = 2e-3, nor = p => { const u0 = Math.max(0, p[0] - e), u1 = Math.min(1, p[0] + e), w0 = Math.max(0, p[1] - e), w1 = Math.min(1, p[1] + e); return nrm(cross(sub(S(u1, p[1]), S(u0, p[1])), sub(S(p[0], w1), S(p[0], w0)))); };
    for (const P of polys) {
      const c = cen(P), col = pat(c[0], c[1]), V = P.map(p => S(p[0], p[1])), N = P.map(nor);
      for (let i = 1; i < P.length - 1; i++) { b.tri(V[0], V[i], V[i + 1], col, col, col, N[0], N[i], N[i + 1]); b.tri(V[0], V[i + 1], V[i], col, col, col, neg(N[0]), neg(N[i + 1]), neg(N[i])); }
    }
  }
  const ucuts = n => { const a = []; for (let k = 1; k < n; k++) a.push([1, 0, k / n]); return a; };
  function flagPole() {
    const b = new Buf(), s = hx('#c9ced6'), d = hx('#8d95a0');
    tube(b, [[0, -0.3, 0], [0, 0.12, 0], [0, 0.14, 0], [0, 5, 0]], [0.075, 0.075, 0.04, 0.026], 6, [d, d, s, s]);
    tube(b, [[0, 4.98, 0], [0, 5.05, 0], [0, 5.12, 0]], [0, 0.055, 0], 4, hx('#e8c04a'));   // 꼭대기 장식 (쌍뿔)
    return b;
  }
  const FLAG_PIVOT = [0, 4.4, 0];
  const FLAGC = [['#ff8a1f', '#ffffff'], ['#1f6feb', '#f2c230'], ['#8b5cf6', '#ffffff'], ['#ec4899', '#ffffff'], ['#f4f4f2', '#1d2026'], ['#1e3a6e', '#19b8c9']];
  const hi = (u, w) => w > 0.5, lo = (u, w) => w < 0.5;
  const FLAGS = [             // [물결을 담는 세로 칸 수, 무늬 경계선, 무늬(u 깃대 → 끝, w 아래 → 위) → 둘째 색이면 참]
    [5, [[0, 1, 0.34], [0, 1, 0.66]], (u, w) => Math.abs(w - 0.5) < 0.16],                                                                  // 가운데 가로 띠
    [5, [[0, 1, 0.5], [1, 0.8, 0.58, hi], [1, 0.8, 0.88, hi], [1, -0.8, -0.22, lo], [1, -0.8, 0.08, lo]], (u, w) => { const d = u + 0.8 * Math.abs(w - 0.5); return d > 0.18 && d < 0.48; }],   // 깃대 쪽 꺾쇠
    [6, [[0, 1, 0.5]], (u, w) => (u > 0.5) !== (w > 0.5)],                                                                                  // 네 칸
    [5, [[-1, 1, -0.2], [-1, 1, 0.2]], (u, w) => Math.abs(w - u) < 0.2],                                                                    // 빗금 띠
    [6, [[0, 1, 0.25], [0, 1, 0.5], [0, 1, 0.75]], (u, w) => (Math.floor(u * 6) + Math.floor(w * 4)) % 2 === 1],                            // 바둑판(결승 깃발)
    [5, [[0, 1, 0.5, u => u > 0.6], [-5 / 6, 1, 0, u => u < 0.6], [5 / 6, 1, 1, u => u < 0.6]], (u, w) => u < 0.6 && w > u * 5 / 6 && w < 1 - u * 5 / 6]   // 깃대 쪽 세모
  ];
  function flagCloth(vr) {     // 1.5 × 1.0 m, 깃대 쪽 변의 가운데가 원점. 천은 +Z 로 뻗고 이미 물결져 있다
    const b = new Buf(), C = FLAGC[vr].map(hx), F = FLAGS[vr];
    cloth(b, (u, w) => [0.11 * Math.sin(u * 5.2 + w * 1.1) * Math.pow(u, 0.7), w - 0.5 - 0.1 * u * u + 0.035 * Math.sin(u * 4 + 1) * u, 0.03 + 1.47 * u], ucuts(F[0]).concat(F[1]), (u, w) => C[F[2](u, w) ? 1 : 0]);
    return b;
  }
  /* 세로 현수막(후원사 깃발) 3.2 m: 기둥 + 위아래 가로대에 팽팽하게 건 천. 천은 길 반대쪽(-X)으로 뻗고 면이 길 방향(±Z)을 본다.
     무늬는 아래에서 위로 띠를 쌓는다: [w0, kL, kR, 그 위 띠의 색]. 경계는 가운데(u = 0.5)에서 꺾인다: 왼쪽 w = w0 + kL·(0.5 - u), 오른쪽 w = w0 + kR·(u - 0.5)
     (k 가 둘 다 +면 V 꼴, 둘 다 -면 ∧ 꼴, 부호가 다르면 빗금). 마름모 [wc, a, h, 색] 는 평평한 띠 안에 넣는 상표 자리 표시다(글자는 없다) */
  const BANC = [['#e5383b', '#ffffff', '#1d2026'], ['#1f6feb', '#ffffff', '#f2c230'], ['#f2c230', '#1d2026', '#ffffff'], ['#22b07d', '#ffffff', '#1e3a6e']];
  const BAND = [
    { base: 0, b: [[0.1, 0.26, 0.26, 1], [0.18, 0.26, 0.26, 0], [0.26, 0.26, 0.26, 1], [0.34, 0.26, 0.26, 2], [0.385, 0.26, 0.26, 0], [0.6, 0, 0, 1], [0.86, 0, 0, 0]], dia: [0.73, 0.34, 0.095, 0] },
    { base: 0, b: [[0.1, -0.26, 0.26, 1], [0.2, -0.26, 0.26, 0], [0.3, -0.26, 0.26, 2], [0.35, -0.26, 0.26, 0], [0.45, -0.26, 0.26, 1], [0.55, -0.26, 0.26, 0], [0.8, 0, 0, 1], [0.84, 0, 0, 0], [0.88, 0, 0, 1], [0.92, 0, 0, 0]] },
    { base: 1, b: [[0.14, -0.26, -0.26, 0], [0.24, -0.26, -0.26, 1], [0.34, -0.26, -0.26, 0], [0.44, -0.26, -0.26, 1], [0.54, -0.26, -0.26, 0], [0.7, 0, 0, 1], [0.95, 0, 0, 0]], dia: [0.825, 0.36, 0.1, 2] },
    { base: 1, b: [[0.05, 0, 0, 0], [0.3, -0.5, -0.5, 1], [0.38, -0.5, -0.5, 2], [0.43, -0.5, -0.5, 0], [0.74, 0.26, 0.26, 1], [0.81, 0.26, 0.26, 0], [0.88, 0.26, 0.26, 1], [0.95, 0.26, 0.26, 0]] }
  ];
  function banner(vr) {
    const b = new Buf(), C = BANC[vr].map(hx), D = BAND[vr], pc = hx('#3a3f4a'), sv = hx('#c9ced6'), L = [[1, 0, 0.5]], lf = u => u < 0.5, rt = u => u > 0.5;
    const edge = (q, u) => q[0] + (u < 0.5 ? q[1] * (0.5 - u) : q[2] * (u - 0.5));
    const band = (u, w) => { let k = -1; D.b.forEach((q, i) => { if (w > edge(q, u)) k = i; }); return k; };
    for (const q of D.b) { if (!q[1] && !q[2]) L.push([0, 1, q[0]]); else L.push([q[1], 1, q[0] + 0.5 * q[1], lf], [-q[2], 1, q[0] - 0.5 * q[2], rt]); }
    const d = D.dia, inD = (u, w) => d && Math.abs(u - 0.5) / d[1] + Math.abs(w - d[0]) / d[2] < 1;
    if (d) { const kb = band(0.5, d[0]), g = f => (u, w) => band(u, w) === kb && f(u, w); L.push([0, 1, d[0], g(() => true)]);
      for (const su of [-1, 1]) for (const sw of [-1, 1]) L.push([su / d[1], sw / d[2], 1 + su * 0.5 / d[1] + sw * d[0] / d[2], g((u, w) => (u - 0.5) * su > 0 && (w - d[0]) * sw > 0)]); }
    const Z = u => 0.055 * (1 - Math.abs(2 * u - 1));          // 가운데가 살짝 접혀 앞으로 나온다
    cloth(b, (u, w) => [-0.035 - 0.63 * u, 0.56 + 2.52 * w, Z(u)], L, (u, w) => C[inD(u, w) ? d[3] : (k => k < 0 ? D.base : D.b[k][3])(band(u, w))]);
    tube(b, [[0, -0.3, 0], [0, 3.2, 0]], [0.024, 0.02], 4, sv, { cap: 1 });
    for (const y of [0.53, 3.11]) tube(b, [[0, y, 0], [-0.35, y, Z(0.5)], [-0.68, y, 0]], [0.013, 0.013, 0.013], 3, sv);
    box(b, -0.16, 0, -0.16, 0.16, 0.05, 0.16, { side: pc, top: hx('#565d68') }, { nb: 1 });
    return b;
  }
  const BUNC = [['#e5383b', '#f2c230', '#1f6feb', '#22b07d', '#f4f4f4'], ['#ec4899', '#19b8c9', '#ff8a1f', '#f4f4f4']];
  function bunting(vr) {       // 세모 깃발 줄 12 m (Z 방향), 양 끝에 짧은 기둥
    const b = new Buf(), C = BUNC[vr].map(hx), pc = hx('#8d95a0'), N = 18, top = 2.75, y = z => top - 0.5 * (1 - (z / 5.97) * (z / 5.97));
    for (const z of [-5.97, 5.97]) tube(b, [[0, -0.3, z], [0, top + 0.05, z]], [0.03, 0.022], 4, pc, { cap: 1 });
    for (let k = 0; k < 9; k++) { const z0 = -5.97 + k * 11.94 / 9, z1 = z0 + 11.94 / 9; b.quad2([0, y(z0) - 0.012, z0], [0, y(z1) - 0.012, z1], [0, y(z1) + 0.012, z1], [0, y(z0) + 0.012, z0], hx('#f1f1ee')); }
    for (let k = 0; k < N; k++) { const zc = -5.97 + (k + 0.5) * 11.94 / N, h = 0.25; b.tri2([0, y(zc - h) - 0.01, zc - h], [0.02 * Math.sin(k * 2.1), y(zc) - 0.47, zc], [0, y(zc + h) - 0.01, zc + h], C[k % C.length]); }
    return b;
  }
  const TENTC = ['#f4f5f6', '#2f6fd0', '#d8343a'];
  function tent(vr) {          // 행사 천막 3 × 3 m. 줄무늬 지붕, 색 띠가 있는 뒷벽(-X), 반쯤 내린 옆벽. 길 쪽(+X)이 열려 있고 탁자에 상자·물병이 놓였다
    const b = new Buf(), c = hx(TENTC[vr]), w = hx('#eef0f2'), pale = mix(c, WHITE, 0.8), leg = hx('#c3c9d1'), E = 1.5, y0 = 2.05, ap = [0, y0 + 0.95, 0], r = rng(57 + vr);
    for (const x of [-1, 1]) for (const z of [-1, 1]) tube(b, [[x * 1.44, 0, z * 1.44], [x * 1.44, y0, z * 1.44]], [0.03, 0.03], 4, leg);
    const P = [[-E, E], [E, E], [E, -E], [-E, -E]];
    for (let k = 0; k < 4; k++) {
      const p = P[k], q = P[(k + 1) % 4], at = (t, y) => [p[0] + (q[0] - p[0]) * t, y, p[1] + (q[1] - p[1]) * t], N = 5, lo = mul(c, 0.62);
      for (let i = 0; i < N; i++) {      // 지붕 한 면을 다섯 줄로: 천이 처져서 가운데가 조금 꺼진다. 아래 드림은 물결 모양
        const t0 = i / N, t1 = (i + 1) / N, col = i % 2 ? pale : c, m = t => { const e = at(t, y0); return [e[0] * 0.52, y0 + 0.40, e[2] * 0.52]; };
        b.quad(at(t0, y0), at(t1, y0), m(t1), m(t0), col); b.tri(m(t0), m(t1), ap, col);
        const d0 = y0 - 0.2, dm = y0 - 0.32, a0 = at(t0, y0), a1 = at(t1, y0); b.quad(at(t0, d0), at(t1, d0), a1, a0, col); b.tri(at(t0, d0), at((t0 + t1) / 2, dm), at(t1, d0), col);
      }
      b.tri(at(1, y0), at(0, y0), [0, y0 + 0.7, 0], lo); b.quad(at(1, y0 - 0.2), at(0, y0 - 0.2), at(0, y0), at(1, y0), lo);      // 안쪽 면
    }
    const back = (y1, y2, col) => b.quad2([-1.46, y1, -1.44], [-1.46, y1, 1.44], [-1.46, y2, 1.44], [-1.46, y2, -1.44], mul(col, 0.8), mul(col, 0.72));
    back(0.05, 0.62, c); back(0.62, 1.3, w); back(1.3, y0 - 0.2, c);
    for (let i = 0; i < 4; i++) { const z = -1.08 + i * 0.72, col = mul([c, hx('#2f3a55')][i % 2], 0.85); fx(b, -1.45, z + 0.2, 0.82, z - 0.2, 1.1, col); }      // 뒷벽 흰 띠의 네모 무늬
    for (const s of [-1, 1]) b.quad2([-1.46, 0.05, s * 1.45], [-0.1, 0.05, s * 1.45], [-0.1, 1.0, s * 1.45], [-1.46, 1.0, s * 1.45], mul(pale, 0.9), mul(pale, 0.7));      // 옆벽은 뒤쪽 반만
    box(b, -0.1, 0.7, -1.1, 0.6, 0.75, 1.1, { side: hx('#d9dce0'), top: hx('#f4f4f2') }, { nb: 1 });      // 탁자와 탁자 보(아래로 조금 퍼진다)
    b.quad2([0.66, 0.06, -1.14], [0.66, 0.06, 1.14], [0.6, 0.72, 1.1], [0.6, 0.72, -1.1], c, mul(c, 0.6)); b.quad2([0.665, 0.26, -0.7], [0.665, 0.26, 0.7], [0.635, 0.52, 0.7], [0.635, 0.52, -0.7], w, w);
    box(b, 0.0, 0.75, 0.45, 0.36, 1.0, 0.95, { side: hx('#b98d5a'), top: hx('#cba372') }, { nb: 1 }); box(b, -1.2, 0, -1.1, -0.75, 0.42, -0.4, { side: hx('#b98d5a'), top: hx('#cba372') }, { nb: 1 }); box(b, -1.15, 0.42, -1.0, -0.8, 0.74, -0.55, { side: hx('#2f6fd0'), top: hx('#f4f5f6') }, { nb: 1 });      // 종이 상자, 아이스박스
    for (let i = 0; i < 5; i++) { const x = 0.12 + (i % 2) * 0.16 + r() * 0.05, z = -0.95 + i * 0.17; tube(b, [[x, 0.75, z], [x, 0.98, z]], [0.04, 0.03], 4, hx(['#58b4e6', '#ff8a1f', '#7ed957'][i % 3]), { cap: 1 }); }      // 물병
    return b;
  }
  function stage(vr) {         // 시상대(1·2·3위 단) + 뒤 배경 벽. 길이 5 m(Z), 앞 = +X
    const b = new Buf(), fl = hx('#3a3f4a'), w = hx('#f4f5f6'), pal = [['#1f6feb', '#f2c230', '#f4f4f4', '#19b8c9'], ['#e5383b', '#f4f4f4', '#2f3a55', '#ff8a1f']][vr].map(hx), r = rng(31 + vr);
    box(b, -1.25, 0, -2.5, 1.25, 0.3, 2.5, { side: fl, top: hx('#565d68'), front: pal[0] }, { nb: 1 });
    for (const [z0, z1, h, c] of [[-0.5, 0.5, 0.75, '#e8c04a'], [0.5, 1.5, 0.55, '#c9ced6'], [-1.5, -0.5, 0.4, '#c58a4e']]) box(b, 0, 0.3, z0, 0.8, 0.3 + h, z1, { side: w, top: hx('#fafafa'), front: hx(c) }, { nb: 1 });
    for (const z of [-2.35, 2.35]) box(b, -1.2, 0.3, z - 0.05, -1.1, 3.1, z + 0.05, hx('#8d95a0'), { nb: 1 });
    box(b, -1.16, 0.5, -2.3, -1.1, 3.0, 2.3, { side: hx('#565d68'), front: w });
    for (let i = 0; i < 6; i++) for (let j = 0; j < 3; j++) if ((i + j) % 2 === 0 || r() < 0.35) fx(b, -1.085, 2.2 - i * 0.74 - 0.7, 0.62 + j * 0.78, 2.2 - i * 0.74, 0.62 + j * 0.78 + 0.74, pal[Math.floor(r() * 4)]);   // 배경 벽의 색 칸
    return b;
  }

  /* --- 탈것. 만들 때는 길이를 X(앞 = +X)로 잡고 마지막에 돌려 앞이 -Z 가 되게 한다 --- */
  const TYRE = '#1b1d22', GLASS = '#243342', DARK = '#22252b', WELL = '#0f1013';
  function wheel(b, x, y, z, r, w, s, N, hub, both) {      // 축은 Z. z = 바깥면, s = 바깥 방향(±1). 타이어 옆면(고리)과 바큇살 무늬 휠. both: 안쪽 면도 그린다
    const rim = hub || hx('#c9ced6'), rim2 = mul(rim, 0.55), sw = hx('#2e3138'), ri = r * 0.7, w0 = b.mark();
    tube(b, [[x, y, z - s * w], [x, y, z]], [r, r], N, hx(TYRE));
    const face = (zz, d) => {
      for (let k = 0; k < N; k++) {
        const a0 = -PI / 2 + k / N * 2 * PI, a1 = -PI / 2 + (k + 1) / N * 2 * PI, p = (a, q) => [x + Math.cos(a) * q, y + Math.sin(a) * q, zz], col = (N > 8 ? k % 4 > 1 : k % 2) ? rim2 : rim;
        if (d > 0) { b.quad(p(a0, r), p(a1, r), p(a1, ri), p(a0, ri), sw); b.tri([x, y, zz], p(a0, ri), p(a1, ri), col); } else { b.quad(p(a1, r), p(a0, r), p(a0, ri), p(a1, ri), sw); b.tri([x, y, zz], p(a1, ri), p(a0, ri), col); }
      }
    };
    face(z, s); if (both) face(z - s * w, -s);
    (b.wh || (b.wh = [])).push(w0, b.mark());      // 바퀴의 꼭짓점 범위: finish 가 aWh(굴대 자리)를 달아 달리는 차의 바퀴를 돌릴 수 있게 한다
  }
  // 바퀴 집: 차 옆모습의 아래 변(높이 yb)을 파고드는 호의 점들(왼쪽 → 오른쪽)
  const archPts = (cx, cy, R, yb, n) => { const a0 = Math.asin((yb - cy) / R), P = []; for (let k = 0; k <= n; k++) { const a = PI - a0 - (PI - 2 * a0) * k / n; P.push([cx + R * Math.cos(a), k === 0 || k === n ? yb : cy + R * Math.sin(a)]); } return P; };
  // 옆모습 점과 변 색을 함께 모은다. arch 는 바퀴 집(안쪽은 어둡게)
  function Prof(dk) { this.P = []; this.K = []; this.dk = dk; }
  Prof.prototype.pt = function (x, y, col) { this.P.push([x, y]); this.K.push(col); return this; };
  Prof.prototype.arch = function (cx, cy, R, yb) { const A = archPts(cx, cy, R, yb, 5), wl = hx(WELL); A.forEach((p, i) => this.pt(p[0], p[1], i < 5 ? wl : this.dk)); return this; };
  // 바퀴 집 안쪽 벽(건너편이 비쳐 보이지 않게)과 바퀴
  function axle(b, x, wr, R, yb, hw, tw, N, hub) {
    for (const s of [1, -1]) { const z = s * (hw - tw - 0.02), wl = hx(WELL); s > 0 ? b.quad([x - R, yb, z], [x + R, yb, z], [x + R, wr + R, z], [x - R, wr + R, z], wl) : b.quad([x + R, yb, z], [x - R, yb, z], [x - R, wr + R, z], [x + R, wr + R, z], wl); wheel(b, x, wr, s * (hw + 0.02), wr, tw, s, N, hub); }
  }
  // 옆면(z = ±zz)에 살짝 띄워 붙이는 네모 (문턱 띠·문·줄무늬)
  const sq = (b, s, zz, x0, y0, x1, y1, col) => { const z = s * zz; s > 0 ? b.quad([x0, y0, z], [x1, y0, z], [x1, y1, z], [x0, y1, z], col) : b.quad([x1, y0, z], [x0, y0, z], [x0, y1, z], [x1, y1, z], col); };
  const toZ = b => { b.xf(0, M4(0, 0, 0, 0, PI / 2, 0)); return b; };
  const CARC = ['#f2f3f5', '#9aa1ab', '#d8343a', '#2c5fb8', '#23262d'];
  function car(vr) {           // 해치백(짝수 변형) / SUV(홀수). 4.3 m
    const b = new Buf(), suv = vr % 2 === 1, c = hx(CARC[vr % 5]), hi = mix(c, WHITE, 0.06), dk = hx(DARK), gl = hx(vr % 5 === 4 ? '#3b4c60' : GLASS), g = suv ? 0.27 : 0.2, H = suv ? 1.66 : 1.47, bl = suv ? 1.03 : 0.93, wr = suv ? 0.36 : 0.32, hw = 0.89, wx = 1.33, R = wr + 0.04;
    const F = new Prof(dk).pt(-2.12, g, dk).arch(-wx, wr, R, g).arch(wx, wr, R, g).pt(2.06, g, dk).pt(2.15, g + 0.14, c).pt(2.13, bl - 0.3, hi).pt(1.96, bl - 0.13, hi).pt(0.95, bl, c).pt(-2.0, bl + 0.02, c).pt(-2.15, bl - 0.25, c).pt(-2.15, g + 0.14, dk);
    extrudeC(b, F.P, -hw, hw, F.K, c);
    const zb = hw - 0.03, zt = hw - 0.2, xf0 = 0.95, xr0 = -2.0, xf1 = suv ? 0.28 : 0.2, xr1 = suv ? -1.9 : -1.68, yr = bl + 0.02, Rx = Math.sqrt(R * R - (g - wr) * (g - wr)), sill = suv ? 0.17 : 0.1;
    for (const s of [1, -1]) strip(b, [xr0, yr, s * zb], [xf0, bl, s * zb], [xr1, H - 0.02, s * zt], [xf1, H, s * zt], [0, 0.1, 0.5, 0.55, 0.93, 1], [c, gl, c, gl, c], s < 0);   // 기둥·유리·기둥·유리·기둥
    b.quad([xf0, bl, zb], [xf0, bl, -zb], [xf1, H, -zt], [xf1, H, zt], gl); b.quad([xr0, yr, -zb], [xr0, yr, zb], [xr1, H - 0.02, zt], [xr1, H - 0.02, -zt], gl);
    b.quad([xr1, H - 0.02, zt], [xf1, H, zt], [xf1, H, -zt], [xr1, H - 0.02, -zt], hi);
    for (const x of [wx, -wx]) axle(b, x, wr, R, g, hw, 0.24, 14);
    for (const s of [1, -1]) {
      sq(b, s, hw + 0.012, -wx + Rx, g, wx - Rx, g + sill, dk); sq(b, s, hw + 0.012, wx + Rx, g, 2.06, g + sill, dk); sq(b, s, hw + 0.012, -2.12, g, -wx - Rx, g + sill, dk);      // 아래 띠(문턱·범퍼 옆)
      const z0 = Math.min(s * 0.46, s * 0.82), z1 = Math.max(s * 0.46, s * 0.82);
      box(b, 2.08, bl - 0.38, z0, 2.17, bl - 0.26, z1, hx('#fff6d8'), { nb: 1 }); box(b, -2.18, bl - 0.24, z0, -2.1, bl - 0.1, z1, hx('#c81e2b'), { nb: 1 });
      box(b, 0.8, bl, s > 0 ? hw - 0.02 : -hw - 0.13, 0.93, bl + 0.1, s > 0 ? hw + 0.13 : -hw + 0.02, c, { nb: 1 });      // 거울
    }
    fx(b, 2.158, -0.4, g + 0.2, 0.4, bl - 0.4, dk); fx(b, 2.166, -0.24, g + 0.05, 0.24, g + 0.16, hx('#f4f4f4'));          // 그릴, 앞 번호판(빈 판)
    b.quad([-2.158, g + 0.25, -0.26], [-2.158, g + 0.25, 0.26], [-2.158, g + 0.38, 0.26], [-2.158, g + 0.38, -0.26], hx('#f4f4f4'));
    return toZ(b);
  }
  function truck(vr) {         // 1톤 트럭 5.1 m. 변형 0 파란 캡, 1 흰 캡, 2 파란 캡 + 짐(방수포)
    const b = new Buf(), c = hx(vr === 1 ? '#f1f2f4' : '#2f6fd0'), hi = mix(c, WHITE, 0.15), dk = hx(DARK), gl = hx(GLASS), bed = hx(vr === 1 ? '#b9c0c9' : '#9fb4cf'), hw = 0.86, wr = 0.31, R = 0.36;
    const F = new Prof(dk).pt(1.0, 0.42, dk).arch(1.78, wr, R, 0.42).pt(2.48, 0.42, dk).pt(2.55, 0.6, c).pt(2.55, 1.18, c).pt(1.0, 1.18, c);
    extrudeC(b, F.P, -hw, hw, F.K, c);
    const zb = hw - 0.02, zt = hw - 0.1;
    for (const s of [1, -1]) strip(b, [1.0, 1.18, s * zb], [2.55, 1.18, s * zb], [1.05, 1.95, s * zt], [2.2, 1.95, s * zt], [0, 0.3, 0.9, 1], [c, gl, c], s < 0);
    b.quad([2.55, 1.18, zb], [2.55, 1.18, -zb], [2.2, 1.95, -zt], [2.2, 1.95, zt], gl); b.quad([1.0, 1.18, -zb], [1.0, 1.18, zb], [1.05, 1.95, zt], [1.05, 1.95, -zt], c);
    b.quad([1.05, 1.95, zt], [2.2, 1.95, zt], [2.2, 1.95, -zt], [1.05, 1.95, -zt], hi);
    box(b, -2.5, 0.45, -0.45, 1.0, 0.8, 0.45, dk, { nb: 1 });                                  // 뼈대
    tray(b, -2.55, 0.8, -0.87, 0.96, 1.2, 0.87, 0.04, bed, mul(bed, 0.8), mul(bed, 0.6));      // 짐칸
    if (vr === 2) hexa(b, [[-2.4, 0.84, -0.8], [0.8, 0.84, -0.8], [0.7, 1.55, -0.62], [-2.3, 1.55, -0.62], [-2.4, 0.84, 0.8], [0.8, 0.84, 0.8], [0.7, 1.55, 0.62], [-2.3, 1.55, 0.62]], { side: hx('#2e7d5b'), top: hx('#3a9a70') }, { nb: 1 });
    axle(b, 1.78, wr, R, 0.42, hw, 0.22, 14);
    for (const s of [1, -1]) {
      wheel(b, -1.5, wr, s * (hw + 0.02), wr, 0.22, s, 16);
      box(b, -1.95, 0.64, s > 0 ? 0.62 : -0.9, -1.05, 0.68, s > 0 ? 0.9 : -0.62, dk, { nb: 1 });                           // 뒷바퀴 흙받이
      sq(b, s, hw + 0.012, 2.1, 0.42, 2.48, 0.56, dk); sq(b, s, hw + 0.012, 1.02, 0.42, 1.46, 0.56, dk);                  // 캡 아래 띠
      sq(b, s, hw - 0.3, -1.0, 0.36, 0.95, 0.5, hx('#4a4f58'));                                                           // 옆 보호대
      const z0 = Math.min(s * 0.45, s * 0.8), z1 = Math.max(s * 0.45, s * 0.8);
      box(b, 2.5, 0.72, z0, 2.57, 0.86, z1, hx('#fff6d8'), { nb: 1 }); b.quad([-2.558, 0.84, z0], [-2.558, 0.84, z1], [-2.558, 0.96, z1], [-2.558, 0.96, z0], hx('#c81e2b'));
      box(b, 2.3, 1.35, s > 0 ? hw : -hw - 0.16, 2.36, 1.62, s > 0 ? hw + 0.16 : -hw, dk, { nb: 1 });
    }
    fx(b, 2.558, -0.42, 0.92, 0.42, 1.08, dk); fx(b, 2.558, -0.24, 0.5, 0.24, 0.62, hx('#f4f4f4'));                        // 그릴, 번호판(빈 판)
    return toZ(b);
  }
  function bus(v) {            // 시내버스 11 m. 문은 오른쪽(달리는 방향 기준). 모양 2·3번은 밤 버스: 창에 불이 켜지고 앉은 사람이 비친다
    const vr = v % 2, nt = v > 1, b = new Buf(), c = hx(['#2e9e57', '#2a63c4'][vr]), dk = hx(DARK), gl = hx(GLASS), lw = [3.6, 2.75, 1.4], roof = hx('#e7eaee'), hw = 1.25, zs = hw + 0.02, wr = 0.48, R = 0.54;
    const F = new Prof(dk).pt(-5.5, 0.38, dk).arch(-3.1, wr, R, 0.38).arch(3.6, wr, R, 0.38).pt(5.42, 0.38, dk).pt(5.5, 0.6, c).pt(5.5, 1.35, gl).pt(5.36, 3.0, dk).pt(5.2, 3.1, roof).pt(-5.42, 3.1, roof).pt(-5.5, 2.95, c);
    extrudeC(b, F.P, -hw, hw, F.K, c);
    const W = (z, flip, x1) => { const cuts = [], cols = []; for (let i = 0; i < 8; i++) { cuts.push(i / 8 + 0.008, (i + 1) / 8 - 0.008); cols.push(nt ? mul(lw, 0.82 + 0.3 * ((i * 7 + (flip ? 3 : 0)) % 5) / 4) : gl, null); } cuts.push(1); strip(b, [-5.2, 1.5, z], [x1, 1.5, z], [-5.2, 2.5, z], [x1, 2.5, z], cuts, cols, flip); };
    W(zs, false, 4.1); W(-zs, true, 4.9);
    for (const x of [3.6, -3.1]) axle(b, x, wr, R, 0.38, hw, 0.3, 14, hx('#aeb4bd'));
    for (const s of [1, -1]) {
      sq(b, s, zs, -5.3, 1.08, 5.3, 1.3, hx('#f4f5f6'));                                           // 흰 띠
      if (nt) for (let i = 0; i < 8; i++) {                                                        // 창가에 앉은 사람 (어깨와 머리)
        if ((i * 5 + (s > 0 ? 1 : 4) + vr * 3) % 7 > 3) continue; const x = -5.2 + (i + 0.5 + 0.12 * ((i * 3) % 3 - 1)) * (s > 0 ? 9.3 : 10.1) / 8, q = mul(hx(['#4d6a9c', '#a5524a', '#5d8a6c', '#b09468', '#7a6a94'][(i * 2 + vr + (s > 0 ? 1 : 0)) % 5]), 1.5), z = s * (zs + 0.008), E = [[-0.13, 0], [-0.1, 0.12], [0, 0.18], [0.1, 0.12], [0.13, 0]], F = (P, k) => { for (let j = 1; j + 1 < P.length; j++) s > 0 ? b.tri([P[0][0], P[0][1], z], [P[j][0], P[j][1], z], [P[j + 1][0], P[j + 1][1], z], k) : b.tri([P[0][0], P[0][1], z], [P[j + 1][0], P[j + 1][1], z], [P[j][0], P[j][1], z], k); };
        F([[x - 0.34, 1.51], [x + 0.34, 1.51], [x + 0.29, 1.72], [x + 0.1, 1.81], [x - 0.1, 1.81], [x - 0.29, 1.72]], q); F([[x + 0.13, 1.95], [x - 0.13, 1.95], [x - 0.1, 1.83], [x, 1.78], [x + 0.1, 1.83]], mul(hx('#d9a98a'), 1.5)); F(E.slice().reverse().map(e => [x + e[0] * 1.08, 1.94 + e[1]]), hx(['#1d1a1c', '#33241c', '#4a4644'][(i + vr) % 3]));      // 어깨, 얼굴, 머리카락
      }
      if (s > 0) for (const x of [4.25, 4.72, -0.3, 0.2]) sq(b, 1, zs + 0.012, x, 0.55, x + 0.44, 2.55, nt ? mul(lw, 0.3) : hx('#2a3a4a'));   // 문 두 개(두 짝씩)
      const z0 = Math.min(s * 0.65, s * 1.1), z1 = Math.max(s * 0.65, s * 1.1);
      fx(b, 5.515, z0, 0.7, z1, 0.9, nt ? [6, 5.6, 4.6] : hx('#fff6d8')); b.quad([-5.515, 0.75, z0], [-5.515, 0.75, z1], [-5.515, 0.95, z1], [-5.515, 0.95, z0], nt ? [4, 0.25, 0.3] : hx('#c81e2b'));
      b.quad2([5.44, 2.2, s * hw], [5.44, 2.2, s * (hw + 0.11)], [5.44, 2.7, s * (hw + 0.11)], [5.44, 2.7, s * hw], dk);  // 거울
    }
    b.quad([-5.515, 1.6, -1.0], [-5.515, 1.6, 1.0], [-5.515, 2.6, 1.0], [-5.515, 2.6, -1.0], nt ? mul(lw, 0.9) : gl);   // 뒷유리
    b.quad([5.3, 2.985, 0.75], [5.3, 2.985, -0.75], [5.225, 3.105, -0.75], [5.225, 3.105, 0.75], nt ? [5, 2.7, 0.5] : hx('#f5a524'));   // 행선지 표시(글자 없음)
    box(b, -2.6, 3.1, -0.8, 0.4, 3.32, 0.8, { side: hx('#c9ced6'), top: roof }, { nb: 1 });           // 에어컨
    return toZ(b);
  }
  function motorbike(vr) {     // 경기 진행 오토바이(앞 덮개·바람막이·옆 가방·뒤 상자·깃발) + 탄 사람(멈춰 있는 모습)
    const b = new Buf(), c = hx(['#f4f5f6', '#d8343a'][vr]), c2 = mul(c, 0.82), jk = hx(['#e8d21f', '#f4f5f6'][vr]), dk = hx(DARK), bk = hx('#15161a'), sv = hx('#aeb4bd'), wr = 0.31, wx = 0.72;
    for (const x of [-wx, wx]) wheel(b, x, wr, 0.06, wr, 0.12, 1, 16, sv, true);
    const fa = k => { const a = 0.6 + k * 0.62; return [wx + Math.cos(a) * 0.35, wr + Math.sin(a) * 0.35]; };                    // 앞 흙받이
    for (let k = 0; k < 3; k++) { const p = fa(k), q = fa(k + 1); b.quad2([p[0], p[1], 0.07], [p[0], p[1], -0.07], [q[0], q[1], -0.07], [q[0], q[1], 0.07], c, c2); }
    box(b, -0.3, 0.26, -0.14, 0.32, 0.62, 0.14, dk, { nb: 1 });                                                                  // 엔진
    hexa(b, [[-0.05, 0.62, -0.15], [0.46, 0.62, -0.13], [0.4, 0.92, -0.11], [0, 0.86, -0.13], [-0.05, 0.62, 0.15], [0.46, 0.62, 0.13], [0.4, 0.92, 0.11], [0, 0.86, 0.13]], { side: c, top: mix(c, WHITE, 0.2) }, { nb: 1 });   // 연료통
    box(b, -0.62, 0.66, -0.14, -0.02, 0.8, 0.14, bk, { nb: 1 });                                                                 // 안장
    box(b, -1.02, 0.8, -0.2, -0.64, 1.1, 0.2, { side: c, top: mix(c, WHITE, 0.2) }, { nb: 1 }); b.quad([-1.03, 0.86, -0.13], [-1.03, 0.86, 0.13], [-1.03, 0.94, 0.13], [-1.03, 0.94, -0.13], hx('#c81e2b'));   // 뒤 상자와 빨간 등
    tube(b, [[-0.1, 0.3, 0.19], [-0.86, 0.38, 0.22]], [0.04, 0.055], 4, sv, { cap: 1, capc: bk });                               // 배기통
    hexa(b, [[0.42, 0.86, -0.17], [0.66, 0.9, -0.13], [0.56, 1.2, -0.11], [0.44, 1.12, -0.15], [0.42, 0.86, 0.17], [0.66, 0.9, 0.13], [0.56, 1.2, 0.11], [0.44, 1.12, 0.15]], c, { nb: 1 });   // 앞 덮개
    b.quad([0.652, 0.96, 0.08], [0.652, 0.96, -0.08], [0.612, 1.08, -0.08], [0.612, 1.08, 0.08], hx('#fff6d8'));                 // 앞 등
    b.quad2([0.56, 1.19, -0.115], [0.56, 1.19, 0.115], [0.43, 1.46, 0.09], [0.43, 1.46, -0.09], hx('#a9cfe6'), hx('#8fb6cf'));   // 바람막이
    tube(b, [[0.44, 1.02, -0.3], [0.44, 1.02, 0.3]], [0.018, 0.018], 3, bk);                                                     // 손잡이
    tube(b, [[-0.93, 1.08, -0.14], [-0.95, 1.72, -0.14]], [0.012, 0.01], 3, sv); b.quad2([-0.95, 1.72, -0.14], [-0.95, 1.5, -0.14], [-1.03, 1.5, 0.12], [-1.03, 1.71, 0.12], hx(vr ? '#e5383b' : '#f2c230'));   // 깃발
    for (const s of [-1, 1]) {
      tube(b, [[wx, wr, s * 0.085], [0.47, 0.98, s * 0.085]], [0.026, 0.026], 3, sv);                                            // 앞 포크
      box(b, -0.98, 0.42, s > 0 ? 0.15 : -0.29, -0.52, 0.76, s > 0 ? 0.29 : -0.15, { side: c2, top: c }, { nb: 1 });             // 옆 가방
      tube(b, [[-0.3, 0.86, s * 0.11], [0.14, 0.72, s * 0.2], [0.0, 0.3, s * 0.2]], [0.085, 0.065, 0.055], 4, dk, { seg: [dk, bk] });
      tube(b, [[-0.04, 1.37, s * 0.2], [0.2, 1.17, s * 0.27], [0.44, 1.03, s * 0.27]], [0.055, 0.045, 0.04], 3, jk, { cap: 1, capc: bk });
    }
    tube(b, [[-0.32, 0.82, 0], [-0.2, 1.12, 0], [-0.05, 1.4, 0], [0, 1.47, 0]], [[0.12, 0.17], [0.125, 0.18], [0.1, 0.2], [0.05, 0.06]], 6, jk, { rot: PI / 6 });
    const hc = [0.03, 1.6, 0];
    blob(b, { c: hc, r: [0.16, 0.16, 0.15], flat: 0.35, fcol: (fn, cen) => cen[0] - hc[0] > 0.06 && Math.abs(cen[1] - hc[1]) < 0.06 ? hx('#20242c') : c });   // 헬멧(앞은 가리개)
    return toZ(b);
  }

  /* --- 배. 물 높이 y = 0, 몸통은 0.4 m 쯤 잠긴다. 뱃머리 = -Z --- */
  // 배 몸통. st: [z, 반폭, 뱃전 높이, 용골 깊이] 를 뱃머리부터. ch 몸통, ct 뱃전 띠, cd 갑판
  function hull(b, st, ch, ct, cd, band) {
    band = band || 0.16;
    const sec = s => [[s[1], s[2], s[0]], [s[1] * 0.96, s[2] - band, s[0]], [s[1] * 0.55, s[3] + (s[2] - s[3]) * 0.22, s[0]], [0, s[3], s[0]]], cols = [ct, ch, mul(ch, 0.8)];
    for (let i = 0; i < st.length - 1; i++) {
      const A = sec(st[i]), B = sec(st[i + 1]);
      for (const s of [1, -1]) for (let k = 0; k < 3; k++) { const m = p => [p[0] * s, p[1], p[2]], a0 = m(A[k]), a1 = m(A[k + 1]), b0 = m(B[k]), b1 = m(B[k + 1]); s > 0 ? b.quad(a0, b0, b1, a1, cols[k]) : b.quad(a0, a1, b1, b0, cols[k]); }
      b.quad([-A[0][0], A[0][1] - 0.07, A[0][2]], [-B[0][0], B[0][1] - 0.07, B[0][2]], [B[0][0], B[0][1] - 0.07, B[0][2]], [A[0][0], A[0][1] - 0.07, A[0][2]], cd);
    }
    const L = sec(st[st.length - 1]), T = [L[3], L[2], L[1], L[0], [-L[0][0], L[0][1], L[0][2]], [-L[1][0], L[1][1], L[1][2]], [-L[2][0], L[2][1], L[2][2]]];
    for (let i = 1; i < 6; i++) b.tri(T[0], T[i], T[i + 1], mul(ch, 0.9));      // 고물(뒤 판)
  }
  function boat(vr) {          // 고깃배 6 m. 변형 1 은 집어등을 줄줄이 단 오징어잡이 배
    const b = new Buf(), w = hx('#f1f2f0'), tr = hx(vr ? '#1f8a8a' : '#2a63c4'), dk = hx('#b8a98a'), gl = hx(GLASS), wd = hx('#7a5a3c');
    hull(b, [[-3.0, 0.03, 1.15, 0.4], [-2.3, 0.55, 0.98, -0.3], [-1.0, 0.95, 0.8, -0.4], [1.4, 1.0, 0.72, -0.4], [3.0, 0.82, 0.78, -0.3]], w, tr, dk);
    box(b, -0.6, 0.66, 0.5, 0.6, 1.95, 1.9, w, { nb: 1 }); box(b, -0.7, 1.95, 0.35, 0.7, 2.03, 2.0, { side: tr, top: mix(tr, WHITE, 0.2) });                 // 조타실, 지붕
    b.quad([0.52, 1.35, 0.49], [-0.52, 1.35, 0.49], [-0.52, 1.8, 0.49], [0.52, 1.8, 0.49], gl);                                                                // 앞 유리
    for (const s of [1, -1]) { const x = s * 0.61; s > 0 ? fx(b, x, 0.65, 1.35, 1.5, 1.8, gl) : b.quad([x, 1.35, 0.65], [x, 1.35, 1.5], [x, 1.8, 1.5], [x, 1.8, 0.65], gl); }
    tube(b, [[0, 2.0, 1.1], [0, 3.3, 1.1]], [0.035, 0.02], 3, wd);
    for (const s of [1, -1]) for (const z of [-0.9, 0.2, 2.2]) disc(b, [s * (z < 0 ? 0.985 : z > 2 ? 0.96 : 1.02), 0.5, z], [s, 0.12, 0], 0.2, 6, hx('#1d1f24'));      // 뱃전에 매단 타이어(완충재)
    if (vr) {                  // 집어등: 앞뒤 기둥 사이 줄 두 가닥에 전구
      const bulb = hx('#fff3c0');
      for (const z of [-2.2, 2.75]) { tube(b, [[0, 0.7, z], [0, 2.75, z]], [0.035, 0.025], 3, wd); tube(b, [[-0.5, 2.7, z], [0.5, 2.7, z]], [0.02, 0.02], 3, wd); }
      for (const x of [-0.45, 0.45]) {
        b.quad2([x, 2.69, -2.2], [x, 2.69, 2.75], [x, 2.71, 2.75], [x, 2.71, -2.2], hx('#3a3f4a'));
        for (let k = 0; k < 8; k++) { const z = -1.95 + k * 0.63; tube(b, [[x, 2.69, z], [x, 2.55, z], [x, 2.38, z]], [0, 0.12, 0], 3, bulb, { flat: 1 }); }
      }
    } else {
      tube(b, [[0, 0.8, -1.6], [0, 2.4, -1.6]], [0.04, 0.025], 3, wd); b.tri2([0, 2.35, -1.57], [0, 2.1, -1.57], [0, 2.22, -1.2], hx('#e5383b'));          // 앞 돛대와 작은 깃발
      for (const p of [[0.55, 0.92, -0.6], [-0.5, 0.95, -1.0]]) blob(b, { c: p, r: [0.2, 0.2, 0.2], col: hx('#ff7a1a') });                                   // 부표
      box(b, -0.45, 0.7, -0.4, 0.3, 0.98, 0.25, { side: hx('#3f7fbf'), top: hx('#5a9ad6') }, { nb: 1 });                                                      // 어상자
    }
    return b;
  }
  function sailboat(vr) {      // 작은 돛배(딩기) 4.2 m
    const b = new Buf(), w = hx('#f4f4f2'), tr = hx(vr ? '#e5383b' : '#1f3f7a'), sail = vr ? ['#e5383b', '#ff8a1f', '#f2c230', '#f8f8f4', '#f8f8f4'].map(hx) : [hx('#f8f8f4')], al = hx('#c9ced6');
    hull(b, [[-2.1, 0.02, 0.66, 0.25], [-1.3, 0.5, 0.54, -0.3], [0.2, 0.78, 0.46, -0.4], [2.1, 0.6, 0.48, -0.25]], w, tr, hx('#d8c9a8'), 0.12);
    tube(b, [[0, 0.4, -0.5], [0, 6.0, -0.5]], [0.04, 0.025], 4, al); tube(b, [[0, 1.1, -0.5], [0, 1.16, 1.95]], [0.03, 0.025], 3, al);
    const tack = [0, 1.18, -0.44], clew = [0, 1.22, 1.9], head = [0, 5.95, -0.47], G = [];
    for (let i = 0; i <= 5; i++) { const f = i / 5, L = lerp(tack, head, f), E = lerp(clew, head, f), M = lerp(L, E, 0.5); M[0] += 0.3 * (1 - f) * (0.5 + f); E[0] += 0.12 * (1 - f); G.push([L, M, E]); }
    sheet(b, G, i => sail[i % sail.length]);
    sheet(b, [[[0, 0.72, -2.02], [0.1, 0.95, -1.3], [0.16, 0.98, -0.62]], [[0, 4.5, -0.52], [0, 4.5, -0.52], [0, 4.5, -0.52]]], () => mix(sail[0], WHITE, 0.3));    // 앞 돛
    return b;
  }
  function duckboat(vr) {      // 한강 오리배: 변형 0 흰 고니, 1 노란 오리
    const b = new Buf(), duck = vr === 1, c = hx(duck ? '#f6cf2e' : '#f6f6f3'), c2 = mul(c, 0.86), bill = hx('#f08a1c'), X = [1, 0, 0];
    blob(b, { c: [0, 0.2, 0.1], r: [0.82, 0.6, 1.45], d: 1, under: 1, flat: 0.2, fcol: (fn, cen) => cen[1] < 0.12 ? c2 : c });
    for (const s of [-1, 1]) blob(b, { c: [s * 0.72, 0.62, 0.35], r: [0.2, 0.42, 0.95], flat: 0.3, col: mix(c, WHITE, 0.25) });   // 날개
    tube(b, [[0, 0.7, 1.35], [0, 1.05, 1.75]], [[0.12, 0.25], [0, 0]], 4, c2, { ref: X });                                           // 꽁지
    box(b, -0.5, 0.74, -0.25, 0.5, 0.88, 0.85, { side: hx('#2a63c4'), top: hx('#3f7fd6') }, { nb: 1 });                             // 좌석
    const N = duck ? [[0, 0.55, -1.0], [0, 1.0, -1.15], [0, 1.4, -1.2], [0, 1.6, -1.25]] : [[0, 0.5, -0.95], [0, 1.0, -1.3], [0, 1.6, -1.12], [0, 2.05, -1.18], [0, 2.2, -1.38]];
    tube(b, N, duck ? [[0.3, 0.26], [0.22, 0.2], [0.2, 0.19], [0.2, 0.2]] : [[0.28, 0.24], [0.17, 0.15], [0.13, 0.12], [0.12, 0.12], [0.12, 0.12]], 6, c, { ref: X });
    const h = N[N.length - 1], hc = [0, h[1] + (duck ? 0.12 : 0.02), h[2] - (duck ? 0.05 : 0.12)], hr = duck ? 0.33 : 0.2;
    blob(b, { c: hc, r: [hr, hr * 0.95, hr * 1.1], d: duck ? 1 : 0, flat: 0.2, col: c });
    tube(b, [[0, hc[1] - 0.03, hc[2] - hr * 0.8], [0, hc[1] - 0.1, hc[2] - hr - (duck ? 0.32 : 0.3)]], duck ? [[0.07, 0.17], [0.03, 0.13]] : [[0.08, 0.09], [0.01, 0.02]], 4, bill, { ref: X, cap: 1 });   // 부리
    for (const s of [-1, 1]) disc(b, [s * hr * 0.9, hc[1] + hr * 0.25, hc[2] - hr * 0.5], [s, 0.2, -0.3], hr * 0.16, 5, hx('#111317'), true);   // 눈
    return b;
  }

  /* --- 새 --- */
  const WING = [[-0.056, 0.038, -0.025], [0.056, 0.038, -0.025]];       // 어깨: 왼쪽(-X), 오른쪽(+X)
  const BIRDC = [['#f4f4f2', '#b9c0c9', '#23262c', '#f2c230'], ['#fbfbf9', '#f4f4f2', '#e9e9e4', '#f2c230']];     // [몸, 날개, 날개 끝, 부리] 갈매기 / 백로
  function bird(vr) {          // 나는 새의 몸통(부리 = -Z), 날개를 펴면 폭 1.7 m. 날개는 따로
    const b = new Buf(), C = BIRDC[vr].map(hx);
    tube(b, [[0, 0, 0.3], [0, 0.006, 0.075], [0, 0.019, -0.175], [0, 0, -0.34]], [0, [0.062, 0.075], [0.038, 0.042], 0], 4, [C[1], C[0], C[0], C[3]]);
    b.tri2u([0, 0.006, 0.15], [-0.09, 0, 0.41], [0.09, 0, 0.41], C[1]);
    return b;
  }
  function wing(vr, s) {       // 날개 한 짝. 원점이 어깨, s = +1 오른쪽(+X). Z 축으로 돌려 퍼덕인다
    const b = new Buf(), C = BIRDC[vr].map(hx), a = [0, 0, -0.09], c = [0, 0, 0.125], d = [s * 0.375, 0.044, -0.06], e = [s * 0.375, 0.044, 0.14], t = [s * 0.8, 0, 0.16];
    b.tri2u(a, c, e, C[1]); b.tri2u(a, e, d, C[1]); b.tri2u(d, e, t, C[1], C[1], C[2]);
    return b;
  }
  function heron() {           // 얕은 물에 선 백로 1 m. 다리는 물 아래 0.2 m 까지
    const b = new Buf(), w = hx('#fbfbf8'), lg = hx('#2b2e33'), yl = hx('#f2c230');
    for (const s of [-1, 1]) tube(b, [[-0.03, -0.2, s * 0.04], [-0.01, 0.45, s * 0.045]], [0.012, 0.014], 3, lg);
    blob(b, { c: [-0.06, 0.53, 0], r: [0.24, 0.12, 0.1], flat: 0.3, fcol: (fn, cen) => cen[0] < -0.2 ? mul(w, 0.9) : w });
    tube(b, [[0.08, 0.56, 0], [0.2, 0.7, 0], [0.13, 0.85, 0], [0.17, 0.96, 0], [0.26, 0.965, 0], [0.44, 0.93, 0]], [0.05, 0.03, 0.024, 0.03, 0.026, 0], 3, w, { seg: [w, w, w, w, yl] });
    return b;
  }

  /* --- 네발짐승. 앞 = +X. 변형: 짝수 = 서 있음, 홀수 = 고개 숙여 풀 뜯음 ---
     wh 등 높이, len 몸 길이, ry·rz 몸통 반지름, leg 다리 굵기, kn·hk 앞무릎·뒷무릎 높이(등 높이에 대한 비), hb 뒷무릎이 뒤로 빠지는 정도,
     nk·na 목 길이·각도, nr 목 밑동 [두께, 너비], hd 머리 각도, hl 머리 길이, hs 머리 단면 [높이, 너비]의 반(뒤통수·눈·주둥이 시작·코끝),
     body 몸통 고리 [x(몸 길이 비), 높이 배율, 너비 배율, 가운데 높이 옮김] 엉덩이 → 가슴 */
  const BEAST = {
    cow: { wh: 1.3, len: 1.6, ry: 0.43, rz: 0.36, leg: 0.066, kn: 0.33, hk: 0.37, hb: 0.055, nk: 0.4, na: 0.12, nr: [0.3, 0.18], hd: -0.7, hl: 0.5, hs: [[0.1, 0.11], [0.13, 0.125], [0.095, 0.1], [0.085, 0.095]], eye: 0.024,
      body: [[-0.5, 0.78, 0.74, 0.12], [-0.3, 0.98, 0.98, 0.02], [0, 1.06, 1.1, -0.05], [0.3, 1.0, 0.95, -0.01], [0.5, 0.8, 0.66, 0.02]],
      c: ['#f1efe9', '#a9652f'], c2: ['#26221f', '#f3ede2'], mz: ['#d8b2a6', '#e3c3a2'], hoof: '#3a2c22', byVar: 1, patch: 1, ear: 'side', earL: 0.17, horn: 1, tail: 'thin' },
    horse: { wh: 1.24, len: 1.32, ry: 0.29, rz: 0.26, leg: 0.05, kn: 0.4, hk: 0.44, hb: 0.085, nk: 0.6, na: 0.92, arch: 0.07, nr: [0.2, 0.12], hd: -0.95, hl: 0.5, hs: [[0.085, 0.075], [0.115, 0.085], [0.07, 0.06], [0.06, 0.055]], eye: 0.018,
      body: [[-0.5, 0.62, 0.62, 0.12], [-0.28, 0.98, 1.0, 0.03], [0.02, 0.9, 1.02, 0.07], [0.3, 1.06, 0.95, -0.02], [0.5, 0.7, 0.6, 0.06]],
      c: ['#7b4a2b', '#ece6da'], c2: ['#2a1c14', '#cfc8bb'], mz: ['#3a2a20', '#b9b0a4'], hoof: '#2a2420', ear: 'up', earL: 0.11, mane: ['#2a1c14', '#cfc8bb'], tail: 'thick' },
    sheep: { wh: 0.72, len: 0.95, ry: 0.27, rz: 0.24, leg: 0.03, nk: 0.22, na: 0.55, nr: [0.1, 0.08], hd: -0.65, hl: 0.24, hs: [[0.06, 0.06], [0.07, 0.065], [0.05, 0.045], [0.04, 0.04]], eye: 0.011,
      c: ['#ece7d9'], c2: ['#3a3230'], mz: ['#2a2422'], hoof: '#2a2422', wool: 1, ear: 'side', earL: 0.09, tail: 'stub' },
    dog: { wh: 0.5, len: 0.58, ry: 0.13, rz: 0.128, leg: 0.03, kn: 0.36, hk: 0.4, hb: 0.1, nk: 0.17, na: 0.8, nr: [0.095, 0.08], hd: -0.2, hl: 0.2, hs: [[0.058, 0.062], [0.068, 0.068], [0.038, 0.038], [0.032, 0.032]], eye: 0.011,
      body: [[-0.5, 0.65, 0.65, 0.12], [-0.28, 0.9, 0.92, 0.05], [0, 0.86, 0.9, 0.08], [0.3, 1.1, 1.0, -0.02], [0.5, 0.75, 0.65, 0.08]],
      c: ['#f1ece2', '#c9925a'], c2: ['#e6dfd0', '#ecdcc0'], mz: ['#e2d9c8', '#ecdcc0'], hoof: 'c2', ear: 'up', earL: 0.075, tail: 'curl', collar: ['#d8343a', '#2a63c4'] }
  };
  function beast(kind, vr, lod, rnd) {
    const b = new Buf(), S = BEAST[kind], graze = vr % 2 === 1, ci = (S.byVar ? vr : vr >> 1) % S.c.length, pk = v => Array.isArray(v) ? v[ci] : v;
    const c = hx(pk(S.c)), c2 = hx(pk(S.c2)), mz = hx(pk(S.mz)), hoof = S.hoof === 'c2' ? mul(c2, 0.9) : hx(S.hoof), eye = hx('#14110f'), nose = mul(mz, 0.45);
    const { wh, len, ry, rz, leg, hl, hs } = S, yb = wh - ry, h2 = len / 2, cow = !!S.patch, holst = cow && !ci, dark = holst ? c2 : c, lite = holst ? c : cow ? c2 : c;     // 소: 0 = 얼룩소(흰 바탕에 짙은 얼룩), 1 = 누렁소
    const sock = cow ? (holst ? lite : mix(c, c2, 0.18)) : S.wool ? c2 : kind === 'horse' || ci ? c2 : c;
    // 얼룩은 자리로 정한다(가까운 모양과 먼 모양이 같은 자리에 얼룩을 갖는다). 배와 다리 안쪽은 어둡게 구워 둔다
    const sv = (x, a) => Math.sin(x * 4.3 + 0.6 + 1.5 * Math.sin(a + 0.8)) + Math.sin(a * 2 + x * 2.4 + 2.1) + 0.34 * Math.sin(x * 11 + a * 3) - 0.25, spot = (x, a) => holst && sv(x, a) > 0 ? c2 : c, lit = a => 0.74 + 0.26 * cl(Math.cos(a) * 0.8 + 0.75, 0, 1);
    // 목과 머리: 풀 뜯을 때는 주둥이가 땅 가까이 오도록 목 각도를 푼다
    const nb = [h2 - 0.1 * len, yb + ry * (graze ? 0.15 : 0.38), 0], nk = S.nk * (graze ? 1.2 : 1), hd = graze ? -1.35 : S.hd;
    const na = graze ? -Math.asin(Math.max(-0.3, Math.min(0.97, (nb[1] - 0.05 - hl * Math.sin(1.35)) / nk))) : S.na;
    const nd = [Math.cos(na), Math.sin(na), 0], nu = [-nd[1], nd[0], 0], ne = add(nb, mul(nd, nk)), hdir = [Math.cos(hd), Math.sin(hd), 0], up = [-hdir[1], hdir[0], 0], hp = t => add(ne, mul(hdir, hl * t));
    const lx = [h2 - 0.12 * len, -h2 + 0.14 * len], lz = rz * 0.62, headC = S.wool ? c2 : dark;
    // 몸통 고리: 표의 다섯 고리 사이를 부드럽게 잇고(step 마다 하나), 엉덩이와 가슴 끝은 둥글게 오므린다
    const torso = (step, sides) => {
      const B = S.body, at = (t, q) => { const k = Math.min(B.length - 2, Math.floor(t)), u = t - k, p = d => B[Math.max(0, Math.min(B.length - 1, k + d))][q], a = p(-1), e = p(0), g = p(1), h = p(2); return 0.5 * (2 * e + (g - a) * u + (2 * a - 5 * e + 4 * g - h) * u * u + (3 * e - a - 3 * g + h) * u * u * u); };
      const R = []; for (let t = 0; t <= B.length - 1 + 1e-6; t += step) R.push([0, 1, 2, 3].map(q => at(t, q)));
      const e0 = R[0], e1 = R[R.length - 1]; if (sides > 6) { R.unshift([e0[0] - 0.03, e0[1] * 0.8, e0[2] * 0.8, e0[3]]); R.push([e1[0] + 0.035, e1[1] * 0.8, e1[2] * 0.8, e1[3]]); } R.unshift([e0[0] - 0.052, e0[1] * 0.45, e0[2] * 0.45, e0[3]]); R.push([e1[0] + 0.062, e1[1] * 0.45, e1[2] * 0.45, e1[3]]); if (sides > 6) { R.unshift([e0[0] - 0.06, 0, 0, e0[3]]); R.push([e1[0] + 0.074, 0, 0, e1[3]]); }
      const ang = k => (k + 0.5) / sides * 2 * PI;
      tube(b, R.map(q => [q[0] * len, yb + q[3] * ry, 0]), R.map(q => [ry * q[1], rz * q[2]]), sides, c, { cap: sides < 7, cap0: sides < 7, sl: 1, spot: sides > 6 ? { f: (i, a) => holst ? sv(R[i][0] * len, a) : -1, c: [c2, c], l: lit } : null, colf: (i, k) => mul(spot((R[i][0] + R[i + 1][0]) / 2 * len, ang(k)), lit(ang(k))), capc: mul(spot(h2, 1.6), 0.9), capc0: mul(spot(-h2, 1.6), 0.9) });
    };
    if (lod) {               // 멀리서: 몸통 6각 대롱, 목·머리 한 줄, 곧은 다리
      if (S.wool) blob(b, { c: [0, yb, 0], r: [h2 * 1.08, ry, rz], col: c }); else torso(cow ? 1 : 2, 6);
      tube(b, [nb, ne, hp(1)], [S.nr[0] * 0.95, hs[1][0] * 1.15, hs[3][0] * 1.1], 4, headC, { seg: [S.wool ? c2 : dark, headC], cap: 1, capc: mz });
      for (const x of lx) for (const s of [-1, 1]) tube(b, [[x, yb - ry * 0.3, s * lz], [x, 0, s * lz]], [leg * 1.6, leg * 1.05], 3, sock, { seg: [S.wool || kind === 'horse' ? sock : c] });
      if (S.tail === 'thick') b.tri2([-h2, yb + ry * 0.5, 0], [-h2 - 0.2, yb - 0.02, 0], [-h2 - 0.22, yb - 0.6, 0], hx(pk(S.mane)));
      return b;
    }
    if (S.wool) for (const [x, y, rx, k] of [[-0.24, 0.01, 0.31, 1.04], [0.02, 0.03, 0.30, 1.08], [0.27, 0.02, 0.27, 0.98]]) blob(b, { c: [x * len, yb + y, 0], r: [rx * len, ry * k, rz * k * 1.08], d: 1, amp: 0.08, flat: 0.2, fj: 0.04, rnd, fcol: fn => mul(c, 0.72 + 0.28 * cl(fn[1] * 0.8 + 0.8, 0, 1)) });      // 양털: 뭉게뭉게한 덩이 셋
    else torso(0.5, 10);
    // 다리: 허벅지·어깨는 몸통에서 굵게 나와 무릎에서 가늘어지고, 발목이 살짝 굵다가 발굽으로 퍼진다. 앞무릎은 앞으로, 뒷무릎(비절)은 뒤로 꺾인다
    lx.forEach((x, hind) => { for (const s of [-1, 1]) {
      const z = s * lz, k = wh, top = mul(cow ? spot(x, s > 0 ? 1.9 : 4.4) : c, 0.92), L = leg;
      if (S.wool) tube(b, [[x * 0.92, yb - ry * 0.2, z * 0.8], [x + (hind ? -0.02 : 0.005), 0.42 * k, z], [x, 0.09 * k, z], [x + 0.012, 0, z]], [L * 1.7, L * 1.1, L * 0.95, L * 1.35], 5, c2, { seg: [c2, c2, hoof], cap: 1 });
      else if (hind) tube(b, [[x + 0.03 * k, yb + ry * 0.35, z * 0.45], [x + 0.035 * k, yb - ry * 0.7, z * 0.9], [x - S.hb * k, S.hk * k, z], [x - S.hb * 0.6 * k, 0.1 * k, z], [x - S.hb * 0.35 * k, 0.062 * k, z], [x - S.hb * 0.15 * k, 0, z]], [[L * 3.6, L * 1.2], [L * 2.9, L * 1.6], [L * 1.3, L * 1.0], L * 0.86, L * 0.98, L * 1.35], 5, c, { seg: [top, top, sock, sock, hoof], cap: 1, sl: 1 });
      else tube(b, [[x - 0.01 * k, yb + ry * 0.2, z * 0.4], [x - 0.01 * k, yb - ry * 0.8, z * 0.88], [x + 0.015 * k, S.kn * k, z], [x + 0.004 * k, 0.1 * k, z], [x + 0.018 * k, 0.062 * k, z], [x + 0.03 * k, 0, z]], [[L * 2.8, L * 1.1], [L * 2.0, L * 1.45], [L * 1.18, L * 1.08], L * 0.86, L * 0.98, L * 1.35], 5, c, { seg: [top, top, sock, sock, hoof], cap: 1, sl: 1 });
    } });
    // 목(밑동은 가슴 속으로 퍼진다)과 머리(뒤통수 → 뺨 → 콧등 → 주둥이)
    const arch = (S.arch || 0) * (graze ? 0.3 : 1), nm = t => [S.nr[0] + (hs[0][0] * 1.12 - S.nr[0]) * t, S.nr[1] + (hs[0][1] * 1.05 - S.nr[1]) * t], crest = t => add(add(nb, mul(nd, nk * t)), mul(nu, arch * 4 * t * (1 - t)));
    if (S.wool) tube(b, [nb, ne], [S.nr, [hs[0][0] * 1.3, hs[0][1] * 1.2]], 6, c);
    else tube(b, [[h2 - 0.24 * len, yb + ry * 0.12, 0], crest(0.12), crest(0.5), crest(0.86), ne], [mul([S.nr[0], S.nr[1], 0], 1.15).slice(0, 2), nm(0.08), nm(0.5), nm(0.9), nm(1)], 8, dark, { sl: 1, colf: (i, k) => mul(dark, 0.84 + 0.16 * cl(Math.cos((k + 0.5) / 8 * 2 * PI) + 0.8, 0, 1)) });
    const hq = [hs[0], hs[1], [(hs[1][0] + hs[2][0]) / 2, (hs[1][1] + hs[2][1]) / 2], hs[2], [hs[3][0] * 1.04, hs[3][1] * 1.06], [hs[3][0] * 0.7, hs[3][1] * 0.72]], ht = [-0.16, 0.2, 0.46, 0.7, 0.94, 1.02];
    tube(b, ht.map(hp), hq.map(q => [q[0] * 1.1, q[1] * 1.08]), 8, headC, { sl: 1, cap: 1, capc: nose, colf: (i, k) => i >= 3 ? mz : holst && (k === 0 || k === 7) ? lite : headC });
    for (const s of [-1, 1]) {
      const ec = add(hp(0.24), mul(up, hs[1][0] * 0.38)); blob(b, { c: [ec[0], ec[1], s * hs[1][1] * 0.98], r: [S.eye, S.eye, S.eye * 0.7], col: eye });
      const np = add(hp(0.95), mul(up, hs[3][0] * 0.35)); if (!S.collar && !S.wool) sq(b, s, hs[3][1] * 1.02, np[0] - S.eye * 0.5, np[1] - S.eye * 0.45, np[0] + S.eye * 0.5, np[1] + S.eye * 0.45, nose);      // 콧구멍
      const e0 = add(hp(0.0), add(mul(up, hs[0][0] * 0.66), [0, 0, s * hs[0][1] * 0.62])), ew = S.earL * 0.3, ear = mul(headC, 0.82), tip = S.ear === 'up' ? add(mul(up, S.earL), [0, 0, s * 0.015]) : add(mul(up, -0.025), [-0.02, 0, s * S.earL]), mid = add(e0, mul(tip, 0.45));
      b.tri2(e0, add(mid, mul(hdir, -ew)), add(e0, tip), ear); b.tri2(e0, add(e0, tip), add(mid, mul(hdir, ew)), ear);      // 귀: 가운데가 넓은 잎 모양
      if (S.horn) tube(b, [add(e0, mul(up, 0.02)), add(e0, add(mul(up, 0.07), [0.01, 0, s * 0.08])), add(e0, add(mul(up, 0.16), [0.05, 0, s * 0.09]))], [0.028, 0.02, 0], 4, hx('#e9dfc8'));
    }
    const rump = [-h2 - 0.01, yb + ry * 0.55, 0];
    if (S.tail === 'thin') tube(b, [rump, [-h2 - 0.1, yb + 0.05, 0], [-h2 - 0.1, wh * 0.42, 0], [-h2 - 0.12, wh * 0.3, 0], [-h2 - 0.12, wh * 0.2, 0]], [0.032, 0.022, 0.018, 0.048, 0], 4, c, { seg: [dark, dark, hx('#2a2420'), hx('#2a2420')] });
    if (S.tail === 'thick') {    // 꼬리와 갈기: 갈기는 목덜미에서 양옆으로 늘어진다
      const m = hx(pk(S.mane)), T = 5, top = t => add(crest(t), mul(nu, nm(t)[0] * 0.98 + 0.03)), low = (t, s, k) => add(add(crest(t), mul(nu, nm(t)[0] * (0.1 - 0.35 * (k % 2)))), [-0.03, 0, s * (nm(t)[1] + 0.018)]);
      tube(b, [rump, [-h2 - 0.13, yb + 0.1, 0], [-h2 - 0.2, yb - 0.25, 0], [-h2 - 0.2, yb - 0.6, 0], [-h2 - 0.17, yb - 0.72, 0]], [0.04, 0.07, 0.085, 0.05, 0], 5, m, { sl: 1 });
      for (let k = 0; k < T; k++) { const t0 = 0.1 + 0.9 * k / T, t1 = 0.1 + 0.9 * (k + 1) / T; for (const s of [-1, 1]) b.quad2(top(t0), top(t1), low(t1, s, k + 1), low(t0, s, k), mul(m, k % 2 ? 0.86 : 1.06)); }
      b.tri2(add(hp(-0.1), mul(up, hs[0][0])), add(hp(0.36), mul(up, hs[1][0] * 1.1 + 0.006)), add(hp(-0.05), mul(up, hs[0][0] + 0.08)), m);      // 앞머리
    }
    if (S.tail === 'curl') tube(b, [[-h2, yb + ry * 0.5, 0], [-h2 - 0.085, yb + ry + 0.07, 0], [-h2 - 0.05, yb + ry + 0.18, 0], [-h2 + 0.04, yb + ry + 0.15, 0]], [0.036, 0.04, 0.036, 0.012], 5, c);      // 등 위로 말린 꼬리
    if (S.tail === 'stub') tube(b, [[-h2 * 1.02, yb + 0.05, 0], [-h2 * 1.02 - 0.09, yb - 0.08, 0]], [0.045, 0.02], 4, c, { cap: 1 });
    if (S.collar) { const p = crest(0.6), r = nm(0.6).map(q => q + 0.007); tube(b, [add(p, mul(nd, -0.018)), add(p, mul(nd, 0.018))], [r, r], 8, hx(pk(S.collar))); }
    return b;
  }

  /* --- 길가 소품 --- */
  function trafficCone() {
    const b = new Buf(), o = hx('#ff6a13'), w = hx('#f4f4f4');
    box(b, -0.19, 0, -0.19, 0.19, 0.035, 0.19, hx('#e05a0c'), { nb: 1 });
    tube(b, [[0, 0.035, 0], [0, 0.3, 0], [0, 0.45, 0], [0, 0.72, 0]], [0.14, 0.095, 0.07, 0.025], 6, o, { seg: [o, w, o], cap: 1 });
    return b;
  }
  function haybale(vr, lod) {  // 원형 곤포: 0 흰 비닐로 싼 것, 1 볏짚(옆면에 말린 결), 2 흰 것 셋을 쌓은 더미. lod 1 은 먼 것(민무늬)
    const b = new Buf(), w = hx('#f1f2f0'), st = hx('#d7b45a'), gap = hx('#a07c40'), r = rng(901 + vr);
    const far = (x, y, c, e) => tube(b, [[x, y, -0.6], [x, y, 0.6]], [0.65, 0.65], 10, c, { cap: 1, cap0: 1, capc: e, capc0: e });
    const wrap = (x, y) => {   // 비닐: 어깨가 둥글고, 감은 띠가 겹치고, 끝면의 주름이 가운데로 모인다
      const Z = [-0.6, -0.59, -0.55, -0.45, -0.15, 0.15, 0.45, 0.55, 0.59, 0.6], R = [0, 0.36, 0.57, 0.645, 0.655, 0.655, 0.645, 0.57, 0.36, 0], N = 12, f = Array.from({ length: N }, (_, k) => (k % 2 ? 0.9 : 1) - r() * 0.05);
      tube(b, Z.map(z => [x, y, z]), R, N, w, { sl: 1, colf: (i, k) => mul(w, i < 3 || i > 5 ? f[k] : [1, 0.94, 0.98][i - 3] - (k % 3 ? 0 : 0.03)) });
    };
    const straw = (x, y) => {
      const N = 14, T = 3, M = N, R = 0.62, c = (q, k) => mul(q, k + r() * 0.16);
      tube(b, [-0.6, -0.54, -0.18, 0.18, 0.54, 0.6].map(z => [x, y, z]), [R, 0.65, 0.655, 0.655, 0.65, R], N, st, { sl: 1, colf: (i, k) => c(st, [0.72, 0.9, 0.8, 0.9, 0.72][i]) });
      for (const s of [-1, 1]) {      // 한 바퀴 돌 때마다 한 겹씩 커지는 소용돌이. 겹과 겹 사이는 어둡다
        const P = (q, k) => { const u = cl((q + k / M) / T, 0, 1), a = k / M * 2 * PI * s, d = u * R; return [x + Math.cos(a) * d, y + Math.sin(a) * d, s * (0.575 + 0.025 * u)]; }, L = [];
        for (let q = 0; q <= T * 2; q++) L.push(Array.from({ length: M }, () => q % 2 ? c(st, 0.88) : c(gap, 0.9)));
        for (let q = 0; q < T * 2 + 2; q++) for (let k = 0; k < M; k++) { const q0 = Math.floor(q / 2) - 1 + (q % 2 ? 0.3 : 0), q1 = Math.floor((q + 1) / 2) - 1 + (q % 2 ? 0 : 0.3), k1 = (k + 1) % M, c0 = L[q % 2 ? 1 : 0], c1 = L[q % 2 ? 2 : 3], A = P(q0, k), B = P(q1, k), C = P(q1, k + 1), D = P(q0, k + 1); b.tri(A, B, C, c0[k], c1[k], c1[k1]); b.tri(A, C, D, c0[k], c1[k1], c0[k1]); }
      }
    };
    if (vr === 1) lod ? far(0, 0.65, mul(st, 0.92), mix(st, gap, 0.45)) : straw(0, 0.65);
    else for (const [x, y] of vr ? [[-0.66, 0.65], [0.66, 0.65], [0, 1.78]] : [[0, 0.65]]) lod ? far(x, y, mul(w, 0.96), mul(w, 0.92)) : wrap(x, y);
    return b;
  }
  function busstop() {         // 버스 정류장: 지붕·유리벽·의자·표지 기둥. 길이 3.5 m(Z), 열린 쪽이 +X
    const b = new Buf(), fr = hx('#4b5563'), gls = hx('#bcdcea'), ac = hx('#22b07d'), wood = hx('#9a7248');
    for (const z of [-1.55, 1.55]) for (const x of [-0.65, 0.6]) box(b, x - 0.035, -0.3, z - 0.035, x + 0.035, 2.4, z + 0.035, fr, { nb: 1 });
    box(b, -0.8, 2.4, -1.75, 0.85, 2.5, 1.75, { side: ac, top: hx('#374151'), bottom: hx('#e5e7eb') });
    b.quad2([-0.65, 0.35, 1.52], [-0.65, 0.35, -1.52], [-0.65, 2.25, -1.52], [-0.65, 2.25, 1.52], gls, mul(gls, 0.85));
    // 옆 광고판(밤에 켜진 등 상자): 앞뒤로 다른 그림
    box(b, -0.62, 0.3, -1.6, 0.32, 2.3, -1.5, fr);
    for (const s of [1, -1]) {
      const z = -1.55 + s * 0.056, lit = 4.4, C = (h, k) => mul(hx(h), lit * (k || 1)), F = (P, c) => { for (let j = 1; j + 1 < P.length; j++) { const A = [P[0], P[j], P[j + 1]].map(p => [-0.15 + s * p[0], p[1], z + s * (p[2] || 0)]); b.tri(A[0], A[1], A[2], c.length > 3 ? c[0] : c, c.length > 3 ? c[j] : c, c.length > 3 ? c[j + 1] : c); } };
      const R = (x0, y0, x1, y1, c, d) => F([[x0, y0, d], [x1, y0, d], [x1, y1, d], [x0, y1, d]], c), O = (x, y, rx, ry, c, d, n) => F(Array.from({ length: n || 14 }, (_, j) => [x + rx * Math.cos(j / (n || 14) * 2 * PI), y + ry * Math.sin(j / (n || 14) * 2 * PI), d]), c);
      if (s > 0) {      // 감귤 주스: 노란 바탕, 큰 귤과 잎, 유리잔
        const u = C('#ffd24a'), v = C('#fff3cf'); R(-0.42, 0.42, 0.42, 2.18, [v, v, u, u]); O(0.1, 1.5, 0.27, 0.27, C('#f47a12'), 0.004, 18); O(0.1, 1.5, 0.2, 0.2, C('#ffa63a'), 0.007, 18);
        for (let j = 0; j < 8; j++) { const a = j / 8 * 2 * PI, e = 0.3; F([[0.1, 1.5, 0.01], [0.1 + 0.17 * Math.cos(a - e), 1.5 + 0.17 * Math.sin(a - e), 0.01], [0.1 + 0.17 * Math.cos(a + e), 1.5 + 0.17 * Math.sin(a + e), 0.01]], C('#ffd08a')); }
        F([[0.1, 1.76, 0.01], [0.2, 1.8, 0.01], [0.3, 1.92, 0.01], [0.16, 1.9, 0.01]], C('#3f9a45')); F([[-0.3, 0.72, 0.012], [-0.08, 0.72, 0.012], [-0.04, 1.28, 0.012], [-0.34, 1.28, 0.012]], C('#ffffff')); F([[-0.285, 0.75, 0.015], [-0.095, 0.75, 0.015], [-0.065, 1.16, 0.015], [-0.315, 1.16, 0.015]], C('#ff9420')); F([[-0.16, 1.1, 0.018], [-0.12, 1.1, 0.018], [-0.02, 1.46, 0.018], [-0.06, 1.46, 0.018]], C('#e2483d'));
      } else {      // 밤 자전거 길: 남색 하늘, 달, 산과 길, 자전거
        const u = C('#1c2f73', 0.9), v = C('#e58a5b'); R(-0.42, 0.42, 0.42, 2.18, [v, v, u, u]); O(0.16, 1.82, 0.13, 0.13, C('#fff4c8'), 0.004); F([[-0.42, 1.05, 0.005], [-0.1, 1.42, 0.005], [0.16, 1.12, 0.005], [0.3, 1.26, 0.005], [0.42, 1.1, 0.005], [0.42, 0.42, 0.005], [-0.42, 0.42, 0.005]].reverse(), C('#33407f')); F([[-0.42, 0.42, 0.008], [0.42, 0.42, 0.008], [0.42, 0.86, 0.008], [-0.42, 0.72, 0.008]], C('#22b07d'));
        for (const x of [-0.17, 0.17]) { O(x, 0.95, 0.13, 0.13, C('#ffffff'), 0.012, 12); O(x, 0.95, 0.1, 0.1, C('#33407f'), 0.015, 12); } for (const [x0, y0, x1, y1] of [[-0.17, 0.95, -0.02, 0.95], [-0.02, 0.95, 0.12, 1.2], [-0.08, 1.2, 0.12, 1.2], [-0.02, 0.95, -0.1, 1.26], [0.17, 0.95, 0.1, 1.27]]) { const l = Math.hypot(x1 - x0, y1 - y0), nx = -(y1 - y0) / l * 0.014, ny = (x1 - x0) / l * 0.014; F([[x0 - nx, y0 - ny, 0.018], [x1 - nx, y1 - ny, 0.018], [x1 + nx, y1 + ny, 0.018], [x0 + nx, y0 + ny, 0.018]], C('#ffd23f')); }
      }
      for (let j = 0; j < 3; j++) R(-0.3, 0.6 - j * 0.055, [0.3, 0.12, 0.2][j], 0.625 - j * 0.055, C(s > 0 ? '#7a4a12' : '#ffffff'), 0.02);      // 글자 줄
    }
    box(b, -0.5, 0.42, -1.1, -0.12, 0.47, 1.1, { side: wood, top: mul(wood, 1.2) }); for (const z of [-0.9, 0.9]) box(b, -0.45, 0, z - 0.03, -0.17, 0.42, z + 0.03, fr, { nb: 1 });
    tube(b, [[0.55, -0.3, 2.3], [0.55, 2.2, 2.3]], [0.035, 0.035], 4, fr);
    for (const s of [-1, 1]) { disc(b, [0.55, 2.5, 2.3 + s * 0.02], [0, 0, s], 0.3, 10, hx('#1f6feb')); disc(b, [0.55, 2.5, 2.3 + s * 0.03], [0, 0, s], 0.17, 8, hx('#f4f4f4')); }
    return b;
  }
  function mailbox() {         // 빨간 우체통
    const b = new Buf(), r = hx('#d7262d'), d = hx('#a81b22');
    box(b, -0.16, 0, -0.16, 0.16, 0.04, 0.16, d, { nb: 1 }); box(b, -0.07, 0.04, -0.07, 0.07, 0.8, 0.07, d, { nb: 1 });
    box(b, -0.2, 0.78, -0.25, 0.2, 1.3, 0.25, r); box(b, -0.23, 1.3, -0.28, 0.24, 1.37, 0.28, { side: d, top: r });
    for (const z of [-0.2, 0.02]) fx(b, 0.203, z, 1.15, z + 0.18, 1.2, hx('#1b1d22'));
    fx(b, 0.203, -0.17, 0.9, 0.17, 1.06, hx('#f4f4f4'));
    return b;
  }
  function vending(vr) {       // 자판기. 앞 = +X
    const b = new Buf(), c = hx(['#d8343a', '#2a63c4', '#f1f2f4'][vr]), dk = hx('#22252b'), r = rng(77 + vr), P = ['#e5383b', '#f2c230', '#22b07d', '#1f6feb', '#ff8a1f', '#f4f4f4', '#8b5cf6'].map(hx);
    box(b, -0.38, 0, -0.5, 0.38, 1.85, 0.5, { side: mul(c, 0.88), front: c, top: mul(c, 0.75) }, { nb: 1 });
    fx(b, 0.383, -0.44, 0.78, 0.22, 1.74, hx('#eef6f9')); fx(b, 0.383, 0.27, 0.95, 0.44, 1.5, dk); fx(b, 0.383, -0.44, 0.22, 0.22, 0.42, dk); fx(b, 0.383, -0.5, 0, 0.5, 0.1, dk);
    for (let j = 0; j < 3; j++) for (let i = 0; i < 6; i++) fx(b, 0.386, -0.4 + i * 0.103, 0.86 + j * 0.3, -0.4 + i * 0.103 + 0.07, 0.86 + j * 0.3 + 0.19, P[Math.floor(r() * P.length)]);
    return b;
  }
  function bikeAt(b, col, m, basket) { // 세워 둔 자전거 한 대: XY 평면, 앞바퀴 +X. 뼈대는 얇은 판(양면)이라 가볍다
    const s = b.mark(), ty = hx('#1b1c20'), fr = hx(col), sv = hx('#b9bec6'), r = 0.34, N = 8;
    for (const x of [-0.52, 0.52]) for (let k = 0; k < N; k++) { const a0 = (k + 0.5) * 2 * PI / N, a1 = a0 + 2 * PI / N, p = (a, q) => [x + Math.cos(a) * q, r + Math.sin(a) * q, 0]; b.quad2(p(a0, r), p(a1, r), p(a1, r * 0.85), p(a0, r * 0.85), ty); }
    const T = (p, q, w, c) => { const d = nrm(sub(q, p)), n = [-d[1] * w, d[0] * w, 0]; b.quad2(add(p, n), sub(p, n), sub(q, n), add(q, n), c); };
    const bb = [-0.08, 0.3, 0], st = [-0.22, 0.84, 0], hd = [0.34, 0.8, 0], ax = [-0.52, r, 0];
    T(bb, st, 0.02, fr); T(st, hd, 0.018, fr); T(bb, hd, 0.022, fr); T(ax, st, 0.013, fr); T(ax, bb, 0.014, fr); T([0.31, 0.97, 0], [0.52, r, 0], 0.015, sv); T([-0.24, 0.84, 0], [-0.25, 0.92, 0], 0.012, sv);
    tube(b, [[0.3, 0.97, -0.21], [0.3, 0.97, 0.21]], [0.014, 0.014], 3, ty);                    // 손잡이
    box(b, -0.36, 0.92, -0.05, -0.12, 0.96, 0.05, ty, { nb: 1 });                              // 안장
    if (basket) box(b, 0.38, 0.68, -0.15, 0.62, 0.88, 0.15, { side: hx('#8a6a45'), top: hx('#5a442b') }, { nb: 1 });      // 앞 바구니
    b.xf(s, m);
  }
  function bikerack() {        // 자전거 거치대(3 m, Z 방향): ∩ 꼴 대 셋과 기대어 세운 자전거 두 대
    const b = new Buf(), sv = hx('#aeb4bd');
    for (const k of [-1, 0, 1]) tube(b, [[-0.3, -0.1, k], [-0.3, 0.8, k], [0.3, 0.8, k], [0.3, -0.1, k]], [0.026, 0.026, 0.026, 0.026], 3, sv);
    bikeAt(b, '#e5383b', M4(0.05, 0, -0.87, 0.1, 0.03, 0), false); bikeAt(b, '#1f6feb', M4(0, 0, 1.13, 0.11, -0.05, 0), true);
    return b;
  }
  function scarecrow() {       // 허수아비 1.95 m. 얼굴 = +X, 팔은 Z 로 벌린다
    const b = new Buf(), wd = hx('#7a5a3c'), sh = hx('#c8452f'), stw = hx('#e0c060'), sack = hx('#dcc79a');
    tube(b, [[0, -0.3, 0], [0, 1.55, 0]], [0.035, 0.03], 4, wd); tube(b, [[0, 1.36, -0.82], [0, 1.36, 0.82]], [0.025, 0.025], 3, wd);
    tube(b, [[0, 0.78, 0], [0, 0.92, 0], [0, 1.3, 0], [0, 1.45, 0]], [[0.15, 0.24], [0.13, 0.2], [0.13, 0.22], [0.07, 0.1]], 6, sh, { rot: PI / 6, seg: [hx('#4a6a9a'), sh, sh] });
    for (const s of [-1, 1]) { tube(b, [[0, 1.37, s * 0.18], [0, 1.34, s * 0.66]], [0.075, 0.07], 4, sh); tube(b, [[0, 1.35, s * 0.64], [0, 1.3, s * 0.86]], [0.05, 0.085], 4, stw, { flat: 1 }); }
    tube(b, [[0, 0.8, 0], [0, 0.6, 0]], [[0.12, 0.2], [0.17, 0.26]], 5, stw, { flat: 1 });
    blob(b, { c: [0, 1.6, 0], r: [0.14, 0.15, 0.14], flat: 0.4, col: sack });
    cone(b, [0, 1.7, 0], 0.36, 0.24, 8, k => mul(stw, k % 2 ? 0.9 : 1.02), mul(stw, 0.6));
    for (const z of [-0.055, 0.055]) disc(b, [0.135, 1.62, z], [1, 0.1, 0], 0.022, 4, hx('#1b1512'));
    return b;
  }
  const SBC = [['#1f6feb', '#f2c230', '#f4f4f4'], ['#e5383b', '#f4f4f4', '#2f3a55'], ['#22b07d', '#f4f4f4', '#ff8a1f'], ['#8b5cf6', '#19b8c9', '#f4f4f4']];
  function signboard(vr) {     // 광고판 6 × 2 m (기둥 둘, 전체 높이 3.3 m). 글자·상표 없이 색 면만. 앞 = +X
    const b = new Buf(), C = SBC[vr].map(hx), fr = hx('#4b5563'), X = 0.075;
    for (const z of [-2, 2]) box(b, -0.14, -0.3, z - 0.07, -0.04, 3.25, z + 0.07, fr, { nb: 1 });
    box(b, -0.05, 1.25, -3.05, 0.06, 3.35, 3.05, { side: fr, back: hx('#6b7280') });
    const poly = (pts, col, dx) => { const P = pts.map(p => [X + (dx || 0), 1.3 + p[1], 3 - p[0]]); for (let i = 1; i < P.length - 1; i++) b.tri(P[0], P[i], P[i + 1], col); };   // (가로 0~6, 세로 0~2), 앞에서 볼 때 반시계
    if (vr === 0) { poly([[0, 0], [1.6, 0], [3.0, 2], [0, 2]], C[0]); poly([[1.6, 0], [2.2, 0], [3.6, 2], [3.0, 2]], C[1]); poly([[2.2, 0], [6, 0], [6, 2], [3.6, 2]], C[2]); }
    else if (vr === 1) { poly([[0, 0], [1.5, 0], [1.5, 2], [0, 2]], C[2]); poly([[1.5, 0], [4.2, 0], [4.2, 2], [1.5, 2]], C[0]); poly([[4.2, 0], [6, 0], [6, 2], [4.2, 2]], C[1]); disc(b, [X + 0.012, 2.3, 0.15], [1, 0, 0], 0.62, 12, C[1]); }
    else if (vr === 2) { poly([[0, 0], [6, 0], [6, 0.5], [0, 0.5]], C[2]); poly([[0, 0.5], [6, 0.5], [6, 2], [0, 2]], C[0]); for (let k = 0; k < 3; k++) { const a = 1.3 + k * 1.3; poly([[a, 0.72], [a + 0.75, 1.25], [a, 1.78]], C[1], 0.012); } }
    else { poly([[0, 0], [2, 0], [2, 2], [0, 2]], C[0]); for (let i = 0; i < 4; i++) for (let j = 0; j < 2; j++) poly([[2 + i, j], [3 + i, j], [3 + i, j + 1], [2 + i, j + 1]], C[1 + (i + j) % 2]); }
    return b;
  }
  const PARC = [['#e5383b', '#f8f8f4'], ['#1f6feb', '#f8f8f4'], ['#f2c230', '#f8f8f4'], ['#22b07d', '#f8f8f4']];
  function picnic(vr) {        // 나무 탁자 + 긴 의자 둘 + 파라솔
    const b = new Buf(), w1 = hx('#a27a4e'), w2 = hx('#8a6641'), C = PARC[vr].map(hx);
    box(b, -0.42, 0.72, -0.9, 0.42, 0.77, 0.9, { side: w2, top: w1 });
    for (const s of [-1, 1]) { box(b, s * 0.72 - 0.14, 0.42, -0.9, s * 0.72 + 0.14, 0.46, 0.9, { side: w2, top: w1 }); for (const z of [-0.7, 0.7]) { box(b, s * 0.72 - 0.04, 0, z - 0.04, s * 0.72 + 0.04, 0.42, z + 0.04, w2, { nb: 1 }); box(b, s * 0.3 - 0.04, 0, z - 0.04, s * 0.3 + 0.04, 0.72, z + 0.04, w2, { nb: 1 }); } }
    tube(b, [[0, 0.77, 0], [0, 2.5, 0]], [0.025, 0.02], 4, hx('#d5dae0'));
    cone(b, [0, 2.05, 0], 1.3, 0.42, 8, k => C[k % 2], mul(mix(C[0], C[1], 0.5), 0.6));
    return b;
  }
  function streetclock() {     // 거리 시계 3.4 m. 시계 면은 길 방향(±Z)을 본다
    const b = new Buf(), g = hx('#2f4a3c'), w = hx('#f6f3e8'), k = hx('#1b1512');
    tube(b, [[0, -0.3, 0], [0, 0.25, 0], [0, 0.3, 0], [0, 2.7, 0]], [0.12, 0.1, 0.055, 0.045], 6, g);
    tube(b, [[0, 3.05, -0.09], [0, 3.05, 0.09]], [0.36, 0.36], 10, g, { cap: 1, cap0: 1 });
    for (const s of [-1, 1]) { disc(b, [0, 3.05, s * 0.095], [0, 0, s], 0.3, 10, w); b.tri2([-0.018, 3.05, s * 0.1], [0.018, 3.05, s * 0.1], [0, 3.28, s * 0.1], k); b.tri2([0, 3.03, s * 0.1], [s * 0.17, 3.12, s * 0.1], [0, 3.07, s * 0.1], k); }
    return b;
  }

  /* --- 하늘에 띄우는 것 --- */
  const BALC = [['#e5383b', '#f2c230', '#f8f8f4'], ['#1f6feb', '#19b8c9', '#f8f8f4'], ['#8b5cf6', '#ff8a1f', '#f2c230']];
  function hotair(vr) {        // 열기구 20 m. 원점은 바구니 바닥
    const b = new Buf(), C = BALC[vr].map(hx), br = hx('#8a5a30');
    const Y = [3.6, 5.2, 7.2, 9.2, 11.2, 13.4, 15.6, 17.4, 18.9, 19.7, 20], R = [1.5, 3.05, 4.75, 6.1, 7.05, 7.45, 7.0, 5.75, 3.7, 1.9, 0];
    tube(b, Y.map(y => [0, y, 0]), R, 20, C[0], { sl: 1, colf: (i, k) => mul(i === 3 || i === 4 ? C[2] : C[(k + (i > 4 ? 1 : 0)) % 2], k % 2 ? 0.96 : 1.04) });
    tray(b, -0.7, 0, -0.7, 0.7, 1.15, 0.7, 0.06, br, mul(br, 0.7), mul(br, 0.5));
    for (const x of [-1, 1]) for (const z of [-1, 1]) tube(b, [[x * 0.66, 1.1, z * 0.66], [x * 1.05, 3.65, z * 1.05]], [0.025, 0.025], 3, hx('#3a3f4a'));
    box(b, -0.2, 2.2, -0.2, 0.2, 2.5, 0.2, hx('#c9ced6'));
    return b;
  }
  function kite(vr) {          // 방패연 꼴 연 1.2 m: 꼬리에 나비매듭 셋, 양 끝에 술. 원점은 꼬리 끝 높이
    const b = new Buf(), C = [['#e5383b', '#f2c230', '#f8f8f4'], ['#1f6feb', '#f8f8f4', '#ff8a1f']][vr].map(hx), cy = 2.2;
    const T = [0, cy + 0.6, 0], B = [0, cy - 0.7, 0.1], L = [-0.5, cy + 0.15, 0.06], R = [0.5, cy + 0.15, 0.06], M = [0, cy + 0.15, -0.05];
    b.tri2(T, L, M, C[0]); b.tri2(T, M, R, C[1]); b.tri2(L, B, M, C[1]); b.tri2(M, B, R, C[0]);
    const tp = k => [0.1 * Math.sin(k * 1.9), cy - 0.7 - k * 0.375, 0.1 + 0.015 * k];
    for (let k = 0; k < 4; k++) { const p = tp(k), q = tp(k + 1); b.quad2([p[0] - 0.012, p[1], p[2]], [p[0] + 0.012, p[1], p[2]], [q[0] + 0.012, q[1], q[2]], [q[0] - 0.012, q[1], q[2]], C[2]); }
    for (let k = 1; k < 4; k++) { const p = tp(k), c = C[k % 2]; for (const s of [-1, 1]) b.tri2(p, [p[0] + s * 0.14, p[1] + 0.07, p[2]], [p[0] + s * 0.14, p[1] - 0.07, p[2]], c); }
    for (const P of [L, R]) b.tri2([P[0] * 0.96, P[1] - 0.02, P[2]], [P[0] * 0.86, P[1] - 0.12, P[2]], [P[0] * 0.98 + 0.03 * Math.sign(P[0]), P[1] - 0.6, P[2] + 0.04], C[2]);
    return b;
  }
  function paraglider(vr) {    // 패러글라이더: 날개 폭 9 m, 원점은 탄 사람 발끝. 앞 = -Z
    const b = new Buf(), C = [['#ff8a1f', '#f8f8f4'], ['#19b8c9', '#f2c230'], ['#ec4899', '#f8f8f4']][vr].map(hx), R = 5.2, top = 7.4, G = [], ln = hx('#4b5563');
    for (let i = 0; i <= 8; i++) { const a = (i / 8 - 0.5) * 1.75, x = Math.sin(a) * R, y = top - R + Math.cos(a) * R, tp = 1 - 0.35 * Math.abs(i / 4 - 1); G.push([[x, y - 0.12, -1.1 * tp], [x, y + 0.06, -0.3], [x, y, 1.1 * tp]]); }
    sheet(b, G, i => C[(i === 0 || i === 7 || i === 3 || i === 4) ? 1 : 0], true);
    for (const i of [1, 3, 5, 7]) { const p = G[i][1], s = Math.sign(p[0]); tube(b, [[s * 0.25, 1.35, 0], [p[0], p[1] - 0.05, -0.3]], [0.018, 0.018], 3, ln); }
    tube(b, [[0, 0.75, 0.1], [0, 1.4, 0.05]], [[0.2, 0.16], [0.17, 0.13]], 4, hx('#2f3a55'), { cap: 1 }); blob(b, { c: [0, 1.58, 0], r: [0.13, 0.14, 0.13], col: C[0] });
    for (const s of [-1, 1]) tube(b, [[s * 0.1, 0.8, 0], [s * 0.12, 0.55, -0.4], [s * 0.12, 0, -0.5]], [0.08, 0.065, 0.05], 3, hx('#3a3f4a'));
    return b;
  }

  /* --- 걷는 사람(길가를 걷거나 뛰는 사람). 키 1.7 m, 앞 = -Z ---
     팔다리를 그리는 쪽(T3.walkMat)의 셰이더가 돌릴 수 있게 꼭짓점마다 aLimb 를 단다. 그래서 여러 사람을 한 번에 그리면서도 저마다 걸음이 다르다.
       aLimb.x 부위: 0 몸, ±1 다리, ±2 팔 (부호가 다르면 반 박자 어긋나게 흔든다. 같은 쪽 팔과 다리는 부호가 반대다)
       aLimb.y 돌리는 축 높이(엉덩이 0.9, 어깨 1.38),  aLimb.z 꺾이는 축 높이(무릎 0.5, 팔꿈치 1.11. 윗마디는 0)
       aLimb.w 색: 0 그대로, 1 윗옷 색을 곱함, 2 바지 색을 곱함, 3 머리카락, 4 맨살 또는 옷(반바지·반소매면 맨살), 5 덧색(모자·가방)
               + 10 × 골라 입는 것: 1 모자, 2 긴 머리, 3 치마, 4 배낭, 5 묶은 머리 (사람마다 aEx 로 켜고 끈다. 끈 것은 한 점으로 접는다)
       머리에 붙은 것(머리·모자·머리카락)은 aLimb.y 를 9 로 적는다 → 아이(작게 그리는 사람)는 머리를 조금 키운다
     세워 둔 자세(팔다리를 곧게 내림)로 만들고, 색을 입힐 곳은 흰색(밝기만)으로 둔다. 색인은 만들지 않는다(삼각형 약 250개) */
  function walkerGeo() {
    const P = [], N = [], C = [], L = [], skin = hx('#e3b692'), shoe = hx('#2a2d33'), HAIR = [2, 2, 2], hy = 1.6;
    const HEAD = [0, 9, 0], part = (limb, mask, f) => { const b = new Buf(); f(b); toZ(b);
      for (let i = 0; i < b.p.length; i += 3) { const hair = b.c[i] === 2; P.push(b.p[i], b.p[i + 1], b.p[i + 2]); N.push(b.n[i], b.n[i + 1], b.n[i + 2]); hair ? C.push(1, 1, 1) : C.push(b.c[i], b.c[i + 1], b.c[i + 2]); L.push(limb[0], limb[1], limb[2], hair ? 3 + Math.floor(mask / 10) * 10 : mask); } };
    const W = k => [k, k, k];
    part([0, 0, 0], 2, b => tube(b, [[0, 0.8, 0], [0, 0.97, 0]], [[0.105, 0.162], [0.1, 0.155]], 8, W(0.88), { rot: PI / 8, cap0: 1 }));      // 엉덩이
    part([0, 0, 0], 1, b => tube(b, [[0, 0.845, 0], [0.004, 1.06, 0], [0.014, 1.27, 0], [0.004, 1.385, 0], [0, 1.445, 0], [0.004, 1.475, 0]], [[0.134, 0.188], [0.11, 0.152], [0.125, 0.18], [0.107, 0.172], [0.074, 0.106], [0.052, 0.056]], 8, W(1), { rot: PI / 8, sl: 1, seg: [W(0.92), W(1), W(1.03), W(1.03), W(0.82)] }));      // 몸통
    part([0, 0, 0], 0, b => tube(b, [[0, 1.45, 0], [0.012, 1.55, 0]], [[0.05, 0.052], [0.046, 0.046]], 6, mul(skin, 0.86)));      // 목
    part(HEAD, 0, b => {      // 머리와 얼굴, 짧은 머리카락
      const k = headKit(b, hy, 1, skin), dark = hx('#241a15'); k.ball(); k.nose(); k.shell(1.1, (x, y) => y > 0.42 || x < 0.14 && y > -0.36, HAIR);
      for (const s of [-1, 1]) { const a = s * 0.021, c = s * 0.041; k.fq(-0.002, 0.014, Math.min(a, c), Math.max(a, c), dark); k.fq(0.027, 0.034, Math.min(a, c) - 0.003, Math.max(a, c) + 0.003, mul(dark, 1.8)); }
      k.fq(-0.062, -0.054, -0.019, 0.019, mix(mul(skin, 0.7), hx('#a8443f'), 0.45));
    });
    // 골라 입는 것들
    part(HEAD, 15, b => { const k = headKit(b, hy, 1, skin); k.cap(0.03, 1.13, 0.15, W(1)); visor(b, hy, 1, k.zf, W(1)); });      // 모자
    part(HEAD, 20, b => tube(b, [[-0.04, hy + 0.05, 0], [-0.064, hy - 0.08, 0], [-0.077, hy - 0.19, 0], [-0.07, hy - 0.265, 0]], [[0.074, 0.094], [0.066, 0.104], [0.048, 0.096], [0.018, 0.062]], 7, HAIR, { sl: 1, cap: 1 }));      // 긴 머리
    part(HEAD, 50, b => tube(b, [[-0.08, hy + 0.045, 0], [-0.145, hy + 0.035, 0], [-0.172, hy - 0.05, 0], [-0.155, hy - 0.18, 0]], [0.026, 0.034, 0.036, 0.008], 6, HAIR, { sl: 1 }));      // 묶은 머리
    part([0, 0, 0], 32, b => tube(b, [[0, 0.955, 0], [0, 0.78, 0], [0, 0.56, 0]], [[0.11, 0.17], [0.165, 0.215], [0.225, 0.252]], 10, W(0.97), { sl: 1, seg: [W(0.97), W(0.9)] }));      // 치마(걸을 때 다리가 뚫고 나오지 않을 만큼 퍼지게)
    part([0, 0, 0], 45, b => { box(b, -0.225, 1.03, -0.118, -0.108, 1.4, 0.118, { side: W(0.95), top: W(1.15) }); box(b, -0.255, 1.07, -0.085, -0.225, 1.22, 0.085, W(0.75)); for (const s of [-1, 1]) { const z = s * 0.1; b.quad([0.122, 1.12, z + 0.016], [0.122, 1.12, z - 0.016], [0.1, 1.4, z - 0.016], [0.1, 1.4, z + 0.016], W(0.7)); } });      // 배낭과 어깨끈
    for (const s of [-1, 1]) {      // 마디가 만나는 무릎·팔꿈치에는 공을 넣어 굽혀도 틈이 벌어지지 않게 한다
      part([s, 0.9, 0], 2, b => { tube(b, [[0, 0.93, s * 0.08], [0.012, 0.72, s * 0.087], [0.01, 0.5, s * 0.094]], [[0.08, 0.082], [0.082, 0.079], [0.07, 0.068]], 6, W(0.95), { sl: 1 }); });      // 허벅지·무릎
      part([s, 0.9, 0.5], 4, b => { blob(b, { c: [0.01, 0.5, s * 0.094], r: [0.057, 0.057, 0.055], col: skin }); tube(b, [[0.01, 0.51, s * 0.094], [-0.01, 0.34, s * 0.098], [-0.004, 0.07, s * 0.1]], [[0.057, 0.055], [0.056, 0.053], [0.042, 0.041]], 6, skin, { sl: 1 }); });      // 정강이
      part([s, 0.9, 0.5], 5, b => { const Z = s * 0.1; tube(b, [[-0.075, 0.045, Z], [0.065, 0.036, Z * 1.04], [0.155, 0.018, Z * 1.06]], [[0.045, 0.041], [0.038, 0.048], [0.018, 0.034]], 6, W(1.5), { sl: 1, cap0: 1, cap: 1 }); });      // 신발
      part([-2 * s, 1.38, 0], 1, b => tube(b, [[0, 1.387, s * 0.13], [0, 1.372, s * 0.2], [0, 1.24, s * 0.222], [0, 1.11, s * 0.234]], [0.05, 0.061, 0.054, 0.05], 6, W(0.97), { sl: 1 }));      // 위팔
      part([-2 * s, 1.38, 1.11], 4, b => { blob(b, { c: [0, 1.11, s * 0.234], r: [0.047, 0.047, 0.047], col: skin }); tube(b, [[0, 1.12, s * 0.234], [0.01, 0.835, s * 0.24]], [0.045, 0.03], 6, skin, { sl: 1 }); });      // 팔꿈치·아래팔
      part([-2 * s, 1.38, 1.11], 0, b => blob(b, { c: [0.014, 0.82, s * 0.24], r: [0.036, 0.056, 0.027], col: skin }));      // 손
    }
    const g = new THREE.BufferGeometry();
    g.setAttribute('position', new THREE.Float32BufferAttribute(P, 3)); g.setAttribute('normal', new THREE.Float32BufferAttribute(N, 3)); g.setAttribute('color', new THREE.Float32BufferAttribute(C, 3)); g.setAttribute('aLimb', new THREE.Float32BufferAttribute(L, 4));
    g.computeBoundingBox(); g.computeBoundingSphere(); return g;
  }

  /* --- 종류 표. size 는 [x, y, z] 겉치수(m). 묻힌 기둥 밑동(y < 0)과 물 아래는 높이에 넣지 않았다 --- */
  const I = (variants, lods, rot, size, o) => Object.assign({ unit: 'm', variants, lods, shadow: true, rot, size }, o);
  const INFO = {
    fan: I(16, 2, false, [0.65, 2.4, 1.2], { anim: 'bob', tall: [1.18, 1.8] }),
    flag: I(1, 1, true, [0.15, 5.12, 0.15], { pivot: FLAG_PIVOT, parts: ['flag:cloth'] }), 'flag:cloth': I(6, 1, true, [0.15, 1.15, 1.5], { anim: 'wave', pivot: FLAG_PIVOT, part: true }),
    banner: I(4, 1, false, [0.85, 3.2, 0.32]), bunting: I(2, 1, false, [0.1, 2.8, 12], { len: 12 }),
    tent: I(3, 1, false, [3, 3, 3]), stage: I(2, 1, false, [2.5, 3.1, 5]),
    car: I(5, 1, false, [2.05, 1.66, 4.35]), truck: I(3, 1, false, [2.05, 1.95, 5.15]), bus: I(4, 1, false, [2.6, 3.32, 11.05]), motorbike: I(2, 1, false, [0.65, 1.74, 2.1]),
    boat: I(2, 1, true, [2, 3.3, 6], { anim: 'sway', draft: 0.4 }), sailboat: I(2, 1, true, [1.56, 6, 4.2], { anim: 'sway', draft: 0.4 }), duckboat: I(2, 1, true, [1.8, 2.4, 3.75], { anim: 'sway', draft: 0.4 }),
    bird: I(2, 1, true, [0.18, 0.1, 0.75], { shadow: false, anim: 'flap', pivot: WING[0], parts: ['bird:wingL', 'bird:wingR'] }),
    'bird:wingL': I(2, 1, true, [0.8, 0.05, 0.25], { shadow: false, anim: 'flap', pivot: WING[0], part: true }), 'bird:wingR': I(2, 1, true, [0.8, 0.05, 0.25], { shadow: false, anim: 'flap', pivot: WING[1], part: true }),
    heron: I(1, 1, true, [0.75, 1, 0.2], { draft: 0.2 }),
    cow: I(2, 2, true, [2.5, 1.35, 0.8]), horse: I(4, 2, true, [2.35, 1.7, 0.6]), sheep: I(2, 2, true, [1.35, 0.75, 0.55]), dog: I(4, 2, true, [1, 0.7, 0.3]),
    cone: I(1, 1, true, [0.38, 0.72, 0.38]), haybale: I(3, 2, true, [2.62, 2.43, 1.2]), busstop: I(1, 1, false, [1.65, 2.8, 4.1]), mailbox: I(1, 1, false, [0.47, 1.37, 0.56]), vending: I(3, 1, false, [0.77, 1.85, 1]),
    bikerack: I(1, 1, false, [1.65, 1, 2.5]), scarecrow: I(1, 1, false, [0.72, 1.94, 1.75]), signboard: I(4, 1, false, [0.22, 3.35, 6.1]), picnic: I(4, 1, true, [2.6, 2.5, 2.6]), streetclock: I(1, 1, false, [0.72, 3.41, 0.22]),
    walker: I(1, 1, false, [0.6, 1.75, 0.46], { shadow: false, anim: 'walk' }),
    hotair: I(3, 1, true, [14.8, 20, 14.8], { shadow: false }), kite: I(2, 1, true, [1, 2.8, 0.2], { shadow: false }), paraglider: I(3, 1, true, [8, 7.5, 2.2], { shadow: false })
  };
  function build(kind, vr, lod) {
    const rnd = rng(hash(kind + '#' + vr) + 11);
    switch (kind) {
      case 'fan': return fan(vr, lod, rnd);
      case 'flag': return flagPole(); case 'flag:cloth': return flagCloth(vr); case 'banner': return banner(vr); case 'bunting': return bunting(vr);
      case 'tent': return tent(vr); case 'stage': return stage(vr);
      case 'car': return car(vr); case 'truck': return truck(vr); case 'bus': return bus(vr); case 'motorbike': return motorbike(vr);
      case 'boat': return boat(vr); case 'sailboat': return sailboat(vr); case 'duckboat': return duckboat(vr);
      case 'bird': return bird(vr); case 'bird:wingL': return wing(vr, -1); case 'bird:wingR': return wing(vr, 1); case 'heron': return heron();
      case 'cow': case 'horse': case 'sheep': case 'dog': return beast(kind, vr, lod, rnd);
      case 'cone': return trafficCone(); case 'haybale': return haybale(vr, lod); case 'busstop': return busstop(); case 'mailbox': return mailbox(); case 'vending': return vending(vr);
      case 'bikerack': return bikerack(); case 'scarecrow': return scarecrow(); case 'signboard': return signboard(vr); case 'picnic': return picnic(vr); case 'streetclock': return streetclock();
      case 'hotair': return hotair(vr); case 'kite': return kite(vr); case 'paraglider': return paraglider(vr);
    }
    throw new Error('T3Life: 모르는 종류 ' + kind);
  }
  const GEO = {};
  let MAT = null;
  function geo(kind, variant, lod) {
    const F = INFO[kind]; if (!F) throw new Error('T3Life: 모르는 종류 ' + kind);
    const v = ((variant | 0) % F.variants + F.variants) % F.variants, l = Math.max(0, Math.min(lod | 0, F.lods - 1)), key = kind + '|' + v + '|' + l;
    if (kind === 'walker') return GEO[key] || (GEO[key] = walkerGeo());      // 팔다리 정보(aLimb)가 붙은 모델이라 따로 만든다
    return GEO[key] || (GEO[key] = finish(build(kind, v, l)));
  }
  return {
    geo,
    mat: () => MAT || (MAT = new THREE.MeshLambertMaterial({ vertexColors: true })),     // 전부 한 재질 (양면이 필요한 것은 삼각형을 두 번 넣었다)
    info: kind => INFO[kind] || null,
    kinds: Object.keys(INFO),
    tris: g => (g.index ? g.index.count : g.attributes.position.count) / 3
  };
})();
