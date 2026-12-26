/* ===== 살아 있는 것들 3D 모델 (T3Life) =====
   응원하는 사람·깃발·차·배·동물·새·길가 소품. 세상이 비어 보이지 않게 하는 것들이다. T3Props(04e) 와 같은 약속을 따른다.
   규칙: 전부 실제 크기(unit 'm'), 위는 +Y, 길은 Z 방향(라이더는 -Z 로 달린다), 바닥 가운데가 원점이고 y = 0 에 놓인다(배는 물 높이가 0).
     방향이 있는 것(info.rot === false)은 길 왼쪽(x < 0)에 놓였을 때 길을 보도록 +X 를 향한다. 오른쪽에 놓을 때는 Y 로 180° 돌린다.
     차는 길이가 Z 방향이고 앞이 -Z(달리는 방향)다. 배·새도 뱃머리·부리가 -Z.
     따로 움직여야 하는 부분은 '이름:부분' 으로 따로 주고(원점 = 돌리는 축), 붙일 자리는 info(이름).pivot 과 info('이름:부분').pivot 에 있다.
       flag + flag:cloth (Y 축으로 흔든다), bird + bird:wingL / bird:wingR (Z 축으로 퍼덕인다)
   재질은 꼭짓점 색 Lambert 하나를 다 같이 쓴다. 천·돛처럼 얇은 것은 삼각형을 앞뒤로 두 번 넣어 양면으로 만든다.
   파일을 읽는 시점에는 THREE 를 건드리지 않는다(three.min.js 가 defer 로 늦게 올 수 있다). 처음 geo()/mat() 를 부를 때 만든다.
   모양·옷 색은 종류+변형 번호로 씨앗을 정한 난수로 만들어서 언제나 같다. */
const T3Life = (() => {
  const hx = (() => { const m = {}; return h => m[h] || (m[h] = (c => [c.r, c.g, c.b])(new THREE.Color(h))); })();   // sRGB 16진수 → 선형 rgb
  const mix = (a, b, t) => [a[0] + (b[0] - a[0]) * t, a[1] + (b[1] - a[1]) * t, a[2] + (b[2] - a[2]) * t];
  const mul = (a, k) => [a[0] * k, a[1] * k, a[2] * k];
  const add = (a, b) => [a[0] + b[0], a[1] + b[1], a[2] + b[2]];
  const sub = (a, b) => [a[0] - b[0], a[1] - b[1], a[2] - b[2]];
  const neg = a => [-a[0], -a[1], -a[2]];
  const cross = (a, b) => [a[1] * b[2] - a[2] * b[1], a[2] * b[0] - a[0] * b[2], a[0] * b[1] - a[1] * b[0]];
  const nrm = v => { const l = Math.hypot(v[0], v[1], v[2]) || 1; return [v[0] / l, v[1] / l, v[2] / l]; };
  const hash = s => { let h = 2166136261; for (let i = 0; i < s.length; i++) { h ^= s.charCodeAt(i); h = Math.imul(h, 16777619); } return h >>> 0; };
  const rng = seed => { let a = seed >>> 0; return () => { a = (a + 0x6D2B79F5) | 0; let t = Math.imul(a ^ (a >>> 15), 1 | a); t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t; return ((t ^ (t >>> 14)) >>> 0) / 4294967296; }; };
  const PI = Math.PI, WHITE = [1, 1, 1];

  /* --- 삼각형 모으기 (04e 와 같은 꼴. 넓이가 0 인 삼각형은 버린다: 끝이 뾰족한 대롱에서 생긴다) --- */
  function Buf() { this.p = []; this.n = []; this.c = []; }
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
    for (let i = 0, nv = p.length / 3; i < nv; i++) {
      const a = i * 3, key = q(p[a]) + ',' + q(p[a + 1]) + ',' + q(p[a + 2]) + ',' + Math.round(n[a] * 100) + ',' + Math.round(n[a + 1] * 100) + ',' + Math.round(n[a + 2] * 100) + ',' + Math.round(c[a] * 500) + ',' + Math.round(c[a + 1] * 500) + ',' + Math.round(c[a + 2] * 500);
      let k = map.get(key);
      if (k === undefined) { k = P.length / 3; map.set(key, k); P.push(p[a], p[a + 1], p[a + 2]); N.push(n[a], n[a + 1], n[a + 2]); C.push(c[a], c[a + 1], c[a + 2]); }
      idx.push(k);
    }
    const g = new THREE.BufferGeometry();
    g.setAttribute('position', new THREE.Float32BufferAttribute(P, 3)); g.setAttribute('normal', new THREE.Float32BufferAttribute(N, 3)); g.setAttribute('color', new THREE.Float32BufferAttribute(C, 3));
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
     o.seg 마디마다 한 색, o.colf(i, k) 마디 i·옆면 k 의 색, o.cap 끝 막기, o.cap0 시작 막기, o.flat 각진 면, o.rot 단면 돌리기 */
  function tube(b, pts, rad, sides, cols, o) {
    o = o || {}; const n = pts.length, rings = [], one = typeof cols[0] === 'number', ref = o.ref || (Math.abs(nrm(sub(pts[n - 1], pts[0]))[2]) < 0.9 ? [0, 0, 1] : [1, 0, 0]);
    for (let i = 0; i < n; i++) {
      const t = nrm(sub(pts[Math.min(n - 1, i + 1)], pts[Math.max(0, i - 1)])), u = nrm(cross(ref, t)), v = cross(t, u), R = [], r = rad[i], ru = r.length ? r[0] : r, rv = r.length ? r[1] : r, z = ru * rv === 0;
      for (let k = 0; k < sides; k++) {
        const a = k / sides * 2 * PI + (o.rot || 0), cs = Math.cos(a), sn = Math.sin(a), ncs = z ? cs : cs * rv, nsn = z ? sn : sn * ru;
        R.push({ p: [pts[i][0] + cs * ru * u[0] + sn * rv * v[0], pts[i][1] + cs * ru * u[1] + sn * rv * v[1], pts[i][2] + cs * ru * u[2] + sn * rv * v[2]], n: nrm([ncs * u[0] + nsn * v[0], ncs * u[1] + nsn * v[1], ncs * u[2] + nsn * v[2]]) });
      }
      rings.push(R);
    }
    for (let i = 0; i < n - 1; i++) for (let k = 0; k < sides; k++) {
      const c0 = o.colf ? o.colf(i, k) : o.seg ? o.seg[i] : one ? cols : cols[i], c1 = o.colf || o.seg || one ? c0 : cols[i + 1];
      const A = rings[i][k], B = rings[i][(k + 1) % sides], C = rings[i + 1][(k + 1) % sides], D = rings[i + 1][k];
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
  // (x,y) 단면을 Z 로 밀어낸다. prof 는 +Z 에서 볼 때 반시계 방향(볼록해야 한다). cols 는 변마다 색
  function extrude(b, prof, z0, z1, cols, capc) {
    const n = prof.length;
    for (let i = 0; i < n; i++) { const p = prof[i], q = prof[(i + 1) % n]; b.quad([p[0], p[1], z1], [p[0], p[1], z0], [q[0], q[1], z0], [q[0], q[1], z1], cols[i] || cols[0]); }
    for (let i = 1; i < n - 1; i++) { b.tri([prof[0][0], prof[0][1], z1], [prof[i][0], prof[i][1], z1], [prof[i + 1][0], prof[i + 1][1], z1], capc); b.tri([prof[0][0], prof[0][1], z0], [prof[i + 1][0], prof[i + 1][1], z0], [prof[i][0], prof[i][1], z0], capc); }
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
     키 1.72 m 로 만든 다음 고르게 줄이거나 키운다. 앞 = +X, 오른손 = +Z. 변형 번호: 자세 8가지(v % 8) × 옷 색 묶음 */
  const SKINS = ['#f3cfae', '#e8b995', '#d39f77', '#a06d49'], HAIRS = ['#1b1512', '#2b211b', '#4a3323', '#77777b', '#b98a4a'];
  const TOPS = ['#e5383b', '#ff8a1f', '#f2c230', '#22b07d', '#1f6feb', '#8b5cf6', '#ec4899', '#f4f4f4', '#19b8c9', '#fb7185', '#84cc16', '#2f3a55'];
  const PANTS = ['#27324a', '#3a3f4a', '#5b6472', '#7a5a3c', '#1d2026', '#c9b891', '#3b5b8c'];
  const POSES = ['down', 'wave', 'cheer', 'clap', 'phone', 'bell', 'child', 'flag'];
  const ARMS = {             // 오른팔의 [팔꿈치, 손목]. 왼팔은 z 를 뒤집는다
    down: [[0, 1.11, 0.25], [0.05, 0.85, 0.255]], up: [[0.03, 1.6, 0.31], [0.06, 1.9, 0.38]], wave: [[0.03, 1.5, 0.38], [0.07, 1.8, 0.47]], clap: [[0.14, 1.14, 0.23], [0.31, 1.27, 0.03]],
    phone: [[0.17, 1.2, 0.23], [0.3, 1.47, 0.13]], bell: [[0.14, 1.19, 0.26], [0.34, 1.36, 0.26]], fist: [[0.1, 1.14, 0.26], [0.21, 1.37, 0.21]], flag: [[0.08, 1.49, 0.34], [0.13, 1.77, 0.39]]
  };
  const POSE_ARMS = { down: ['down', 'down'], wave: ['wave', 'down'], cheer: ['up', 'up'], clap: ['clap', 'clap'], phone: ['phone', 'down'], bell: ['bell', 'fist'], child: ['up', 'wave'], flag: ['flag', 'down'] };   // [오른팔, 왼팔]
  function fan(vr, lod, rnd) {
    const b = new Buf(), pose = POSES[vr % 8], pk = a => hx(a[Math.floor(rnd() * a.length)]);
    // 색·체형은 lod 와 상관없이 같은 순서로 뽑는다 (멀어져 lod 가 바뀌어도 같은 사람)
    const top = hx(TOPS[(vr * 5 + (vr >> 3) * 2) % TOPS.length]), skin = pk(SKINS), hair = pk(HAIRS), pants = pk(PANTS), shoe = hx(rnd() < 0.5 ? '#eef0f2' : '#23262c');
    const child = pose === 'child', longS = rnd() < 0.5, shorts = rnd() < 0.3, hatC = rnd() < 0.45 ? hx(TOPS[(vr * 7 + 3) % TOPS.length]) : null, longH = rnd() < 0.45;
    const H = child ? 1.18 + rnd() * 0.06 : 1.6 + rnd() * 0.2, wd = 0.92 + rnd() * 0.16, hs = child ? 1.28 : 1, propC = hx(TOPS[(vr * 3 + 1) % TOPS.length]);
    const sl = longS ? top : skin, lg = shorts ? skin : pants, PA = POSE_ARMS[pose], hy = 1.6, sy = 1.37, sz = 0.205 * wd, hairC = hatC || hair;
    const arm = s => { const A = ARMS[PA[s > 0 ? 0 : 1]]; return [[0, sy, s * sz], [A[0][0], A[0][1], s * (A[0][2] + sz - 0.2)], [A[1][0], A[1][1], s * (A[1][2] + sz - 0.2)]]; };
    if (lod) {               // 멀리서: 다리는 한 덩어리, 몸통·머리는 4각 (위에서 볼 일이 없어 뚜껑은 없다)
      tube(b, [[0, 0.9, 0], [0, 0, 0]], [[0.1, 0.18], [0.07, 0.16]], 4, [pants, lg]);
      tube(b, [[0, 0.86, 0], [0.01, 1.43, 0]], [[0.115, 0.175 * wd], [0.125, 0.215 * wd]], 4, top);
      tube(b, [[0.02, hy - 0.115 * hs, 0], [0.01, hy, 0], [0.005, hy + 0.09 * hs, 0], [0.005, hy + 0.128 * hs, 0]], [0.065 * hs, 0.112 * hs, 0.09 * hs, 0], 4, skin, { seg: [skin, hairC, hairC] });
      for (const s of [-1, 1]) { const A = arm(s); tube(b, [A[0], A[2]], [0.055, 0.042], 3, [top, sl]); }
    } else {
      for (const s of [-1, 1]) {
        tube(b, [[0, 0.9, s * 0.085], [0.015, 0.5, s * 0.1], [-0.005, 0.06, s * 0.11]], [[0.085, 0.088], [0.06, 0.062], [0.046, 0.046]], 4, pants, { seg: [pants, lg] });
        box(b, -0.075, 0, s * 0.11 - 0.052, 0.165, 0.078, s * 0.11 + 0.052, shoe, { nb: 1 });
      }
      tube(b, [[0, 0.86, 0], [0.012, 1.28, 0], [0, 1.41, 0], [0.005, 1.5, 0]], [[0.105, 0.165 * wd], [0.125, 0.2 * wd], [0.1, 0.195 * wd], [0.05, 0.055]], 6, top, { rot: PI / 6 });
      // 머리: 6각 대롱(턱 끝 → 뺨 → 이마 → 정수리). 옆면 1~3 이 얼굴 쪽이다
      tube(b, [[0.03, hy - 0.125 * hs, 0], [0.018, hy - 0.07 * hs, 0], [0.01, hy + 0.015 * hs, 0], [0.005, hy + 0.09 * hs, 0], [0.005, hy + 0.128 * hs, 0]], [0, [0.08 * hs, 0.074 * hs], [0.11 * hs, 0.102 * hs], [0.094 * hs, 0.09 * hs], 0], 6, skin,
        { rot: PI / 6, colf: (i, k) => i === 3 ? hairC : i === 2 ? (hatC || (k === 2 ? skin : hair)) : k >= 1 && k <= 3 ? skin : i === 1 || longH ? hair : skin });
      if (hatC) { const y = hy + 0.02 * hs, w = 0.082 * hs; b.quad2([0.085 * hs, y, -w], [0.085 * hs, y, w], [0.225 * hs, y - 0.02, w * 0.8], [0.225 * hs, y - 0.02, -w * 0.8], mul(hatC, 0.8)); }   // 모자 챙
      for (const s of [-1, 1]) { const A = arm(s); tube(b, A, [0.055, 0.046, 0.038], 4, top, { seg: [top, sl], cap: 1, capc: skin }); }
      const W = arm(1)[2];
      if (pose === 'phone') box(b, W[0] + 0.02, W[1] + 0.02, W[2] - 0.04, W[0] + 0.035, W[1] + 0.17, W[2] + 0.04, { side: hx('#1b1d22'), back: hx('#9fd3ff') }, { nb: 1 });
      if (pose === 'bell') tube(b, [[W[0], W[1] - 0.02, W[2]], [W[0] + 0.01, W[1] - 0.17, W[2]]], [0.028, 0.065], 4, hx('#d9a441'), { cap: 1, capc: hx('#6b4a1c') });
      if (pose === 'flag') { const t = [W[0] + 0.02, W[1] + 0.55, W[2] + 0.03]; tube(b, [[W[0], W[1] - 0.06, W[2]], t], [0.012, 0.01], 3, hx('#e8e2d0')); b.quad2([t[0], t[1], t[2]], [t[0], t[1] - 0.24, t[2]], [t[0] + 0.03, t[1] - 0.25, t[2] + 0.36], [t[0] + 0.03, t[1] - 0.02, t[2] + 0.36], propC); }
    }
    b.xf(0, M4(0, 0, 0, 0, 0, 0, H / (hy + 0.128 * hs)));
    return b;
  }

  /* --- 깃발·현수막 --- */
  function flagPole() {
    const b = new Buf(), s = hx('#c9ced6'), d = hx('#8d95a0');
    tube(b, [[0, -0.3, 0], [0, 0.12, 0], [0, 0.14, 0], [0, 5, 0]], [0.075, 0.075, 0.04, 0.026], 6, [d, d, s, s]);
    tube(b, [[0, 4.98, 0], [0, 5.05, 0], [0, 5.12, 0]], [0, 0.055, 0], 4, hx('#e8c04a'));   // 꼭대기 장식 (쌍뿔)
    return b;
  }
  const FLAG_PIVOT = [0, 4.4, 0];
  const FLAGC = [['#ff8a1f', '#ffffff'], ['#1f6feb', '#f2c230'], ['#8b5cf6', '#ffffff'], ['#ec4899', '#ffffff'], ['#f2c230', '#1d2026'], ['#19b8c9', '#1e3a6e']];
  const FLAGPAT = [(u, w) => Math.abs(w - 0.5) < 0.17, (u, w) => { const d = u + Math.abs(w - 0.5) * 0.9; return d > 0.3 && d < 0.62; }, u => u < 0.3, (u, w) => Math.abs(u - w) < 0.2,
    (u, w) => u > 0.66 && (Math.floor(u * 6) + Math.floor(w * 3)) % 2 === 0, (u, w) => w > u];
  function flagCloth(vr) {     // 1.5 × 1.0 m, 깃대 쪽 변의 가운데가 원점. 천은 +Z 로 뻗고 이미 물결져 있다
    const b = new Buf(), C = FLAGC[vr].map(hx), pat = FLAGPAT[vr], G = [];
    for (let i = 0; i <= 6; i++) { const u = i / 6, r = []; for (let j = 0; j <= 3; j++) { const w = j / 3; r.push([0.11 * Math.sin(u * 5.2 + w * 1.1) * Math.pow(u, 0.7), w - 0.5 - 0.1 * u * u + 0.035 * Math.sin(u * 4 + 1) * u, 0.03 + 1.47 * u]); } G.push(r); }
    sheet(b, G, (i, j, k) => C[pat(k ? (i + 1 / 3) / 6 : (i + 2 / 3) / 6, k ? (j + 2 / 3) / 3 : (j + 1 / 3) / 3) ? 1 : 0]);
    return b;
  }
  const BANC = [['#e5383b', '#ffffff'], ['#1f6feb', '#ffffff'], ['#f2c230', '#1d2026'], ['#22b07d', '#ffffff']];
  function banner(vr) {        // 세로 깃발(물방울 꼴) 3.2 m. 천은 길 반대쪽(-X)으로 뻗고 면이 길 방향(±Z)을 본다
    const b = new Buf(), C = BANC[vr].map(hx), pc = hx('#3a3f4a');
    const lead = [[0, 0.5], [0, 0.8], [0, 1.5], [0, 2.2], [-0.05, 2.75], [-0.22, 3.08], [-0.48, 3.2]], trail = [[-0.3, 0.56], [-0.6, 0.86], [-0.64, 1.5], [-0.66, 2.2], [-0.68, 2.6], [-0.66, 2.9], [-0.48, 3.2]];
    tube(b, [[0, -0.3, 0], ...lead.map(p => [p[0], p[1], 0])], [0.022, 0.02, 0.018, 0.016, 0.014, 0.012, 0.01, 0.008], 4, pc);
    box(b, -0.16, 0, -0.16, 0.16, 0.05, 0.16, pc, { nb: 1 });
    sheet(b, lead.map((p, i) => [[p[0] - 0.01, p[1], 0], [trail[i][0], trail[i][1], 0.05 * Math.sin(i * 1.3)]]), i => C[i === 1 || i === 3 ? 1 : 0]);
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
  function tent(vr) {          // 행사 천막 3 × 3 m. 뒤(-X)는 막혀 있고 길 쪽이 열려 있다
    const b = new Buf(), c = hx(TENTC[vr]), in_ = mul(mix(c, WHITE, 0.3), 0.72), leg = hx('#d5dae0'), va = vr ? mix(c, WHITE, 0.82) : hx('#2f6fd0'), E = 1.5, y0 = 2.05;
    for (const x of [-1, 1]) for (const z of [-1, 1]) tube(b, [[x * 1.44, 0, z * 1.44], [x * 1.44, y0, z * 1.44]], [0.03, 0.03], 3, leg);
    cone(b, [0, y0, 0], E * Math.SQRT2, 0.95, 4, k => mul(c, k % 2 ? 0.93 : 1), in_, PI / 4);
    const P = [[-E, E], [E, E], [E, -E], [-E, -E]];
    for (let k = 0; k < 4; k++) { const p = P[k], q = P[(k + 1) % 4]; b.quad2([p[0], y0 - 0.28, p[1]], [q[0], y0 - 0.28, q[1]], [q[0], y0, q[1]], [p[0], y0, p[1]], va, mul(va, 0.75)); }
    b.quad2([-1.46, 0.05, -1.44], [-1.46, 0.05, 1.44], [-1.46, y0 - 0.28, 1.44], [-1.46, y0 - 0.28, -1.44], mix(c, WHITE, 0.5), in_);     // 뒷벽
    box(b, -0.1, 0.7, -1.1, 0.6, 0.75, 1.1, { side: hx('#e9ebee'), top: hx('#fafafa') }, { nb: 1 });                                         // 탁자
    b.quad2([0.6, 0.12, -1.1], [0.6, 0.12, 1.1], [0.6, 0.7, 1.1], [0.6, 0.7, -1.1], va === c ? in_ : va);                                    // 탁자 보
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
  const TYRE = '#17181c', GLASS = '#1c2733', DARK = '#22252b';
  function wheel(b, x, y, z, r, w, s, N, hub) {      // 축은 Z. z = 바깥면, s = 바깥 방향(±1)
    tube(b, [[x, y, z - s * w], [x, y, z]], [r, r], N, hx(TYRE), { cap: 1, capc: hx('#26282e') });
    disc(b, [x, y, z + s * 0.014], [0, 0, s], r * 0.58, 6, hub || hx('#c9ced6'));
  }
  const toZ = b => { b.xf(0, M4(0, 0, 0, 0, PI / 2, 0)); return b; };
  const CARC = ['#f2f3f5', '#9aa1ab', '#d8343a', '#2c5fb8', '#23262d'];
  function car(vr) {           // 해치백(짝수 변형) / SUV(홀수). 4.3 m
    const b = new Buf(), suv = vr % 2 === 1, c = hx(CARC[vr % 5]), hi = mix(c, WHITE, 0.06), dk = hx(DARK), gl = hx(GLASS), g = suv ? 0.27 : 0.2, H = suv ? 1.66 : 1.47, bl = suv ? 1.03 : 0.93, wr = suv ? 0.36 : 0.32, hw = 0.89;
    extrude(b, [[-2.12, g], [2.06, g], [2.15, g + 0.14], [2.13, bl - 0.3], [1.96, bl - 0.13], [0.95, bl], [-2.0, bl + 0.02], [-2.15, bl - 0.25], [-2.15, g + 0.14]], -hw, hw, [dk, dk, c, hi, hi, c, c, c, dk], c);
    const zb = hw - 0.03, zt = hw - 0.2, xf0 = 0.95, xr0 = -2.0, xf1 = suv ? 0.28 : 0.2, xr1 = suv ? -1.9 : -1.68, yr = bl + 0.02;
    for (const s of [1, -1]) strip(b, [xr0, yr, s * zb], [xf0, bl, s * zb], [xr1, H - 0.02, s * zt], [xf1, H, s * zt], [0, 0.09, 0.5, 0.56, 0.92, 1], [c, gl, c, gl, c], s < 0);   // 기둥·유리·기둥·유리·기둥
    b.quad([xf0, bl, zb], [xf0, bl, -zb], [xf1, H, -zt], [xf1, H, zt], gl); b.quad([xr0, yr, -zb], [xr0, yr, zb], [xr1, H - 0.02, zt], [xr1, H - 0.02, -zt], gl);
    b.quad([xr1, H - 0.02, zt], [xf1, H, zt], [xf1, H, -zt], [xr1, H - 0.02, -zt], hi);
    for (const s of [1, -1]) {
      for (const x of [1.33, -1.33]) wheel(b, x, wr, s * (hw + 0.02), wr, 0.24, s, 8);
      const z0 = Math.min(s * 0.46, s * 0.82), z1 = Math.max(s * 0.46, s * 0.82);
      box(b, 2.08, bl - 0.38, z0, 2.17, bl - 0.26, z1, hx('#fff6d8'), { nb: 1 }); box(b, -2.18, bl - 0.24, z0, -2.1, bl - 0.1, z1, hx('#c81e2b'), { nb: 1 });
      box(b, 0.8, bl, s > 0 ? hw - 0.02 : -hw - 0.13, 0.93, bl + 0.1, s > 0 ? hw + 0.13 : -hw + 0.02, c, { nb: 1 });      // 거울
    }
    fx(b, 2.158, -0.4, g + 0.2, 0.4, bl - 0.4, dk); b.quad([-2.158, g + 0.25, -0.26], [-2.158, g + 0.25, 0.26], [-2.158, g + 0.38, 0.26], [-2.158, g + 0.38, -0.26], hx('#f4f4f4'));   // 그릴, 번호판(빈 판)
    return toZ(b);
  }
  function truck(vr) {         // 1톤 트럭 5.1 m. 변형 0 파란 캡, 1 흰 캡, 2 파란 캡 + 짐(방수포)
    const b = new Buf(), c = hx(vr === 1 ? '#f1f2f4' : '#2f6fd0'), hi = mix(c, WHITE, 0.15), dk = hx(DARK), gl = hx(GLASS), bed = hx(vr === 1 ? '#b9c0c9' : '#9fb4cf'), hw = 0.86;
    extrude(b, [[1.0, 0.42], [2.48, 0.42], [2.55, 0.6], [2.55, 1.18], [1.0, 1.18]], -hw, hw, [dk, dk, c, c, c], c);
    const zb = hw - 0.02, zt = hw - 0.1;
    for (const s of [1, -1]) strip(b, [1.0, 1.18, s * zb], [2.55, 1.18, s * zb], [1.05, 1.95, s * zt], [2.2, 1.95, s * zt], [0, 0.32, 0.9, 1], [c, gl, c], s < 0);
    b.quad([2.55, 1.18, zb], [2.55, 1.18, -zb], [2.2, 1.95, -zt], [2.2, 1.95, zt], gl); b.quad([1.0, 1.18, -zb], [1.0, 1.18, zb], [1.05, 1.95, zt], [1.05, 1.95, -zt], c);
    b.quad([1.05, 1.95, zt], [2.2, 1.95, zt], [2.2, 1.95, -zt], [1.05, 1.95, -zt], hi);
    box(b, -2.5, 0.45, -0.45, 1.0, 0.8, 0.45, dk, { nb: 1 });                                  // 뼈대
    tray(b, -2.55, 0.8, -0.87, 0.96, 1.2, 0.87, 0.04, bed, mul(bed, 0.8), mul(bed, 0.6));      // 짐칸
    if (vr === 2) hexa(b, [[-2.4, 0.84, -0.8], [0.8, 0.84, -0.8], [0.7, 1.55, -0.62], [-2.3, 1.55, -0.62], [-2.4, 0.84, 0.8], [0.8, 0.84, 0.8], [0.7, 1.55, 0.62], [-2.3, 1.55, 0.62]], { side: hx('#2e7d5b'), top: hx('#3a9a70') }, { nb: 1 });
    for (const s of [1, -1]) {
      wheel(b, 1.78, 0.31, s * (hw + 0.02), 0.31, 0.22, s, 8); wheel(b, -1.5, 0.31, s * (hw + 0.02), 0.31, 0.22, s, 8);
      const z0 = Math.min(s * 0.45, s * 0.8), z1 = Math.max(s * 0.45, s * 0.8);
      box(b, 2.5, 0.72, z0, 2.57, 0.86, z1, hx('#fff6d8'), { nb: 1 }); b.quad([-2.558, 0.84, z0], [-2.558, 0.84, z1], [-2.558, 0.96, z1], [-2.558, 0.96, z0], hx('#c81e2b'));
      box(b, 2.3, 1.35, s > 0 ? hw : -hw - 0.16, 2.36, 1.62, s > 0 ? hw + 0.16 : -hw, dk, { nb: 1 });
    }
    return toZ(b);
  }
  function bus(vr) {           // 시내버스 11 m. 문은 오른쪽(달리는 방향 기준)
    const b = new Buf(), c = hx(['#2e9e57', '#2a63c4'][vr]), dk = hx(DARK), gl = hx(GLASS), roof = hx('#e7eaee'), hw = 1.25, zs = hw + 0.02;
    extrude(b, [[-5.5, 0.38], [5.42, 0.38], [5.5, 0.6], [5.5, 1.35], [5.36, 3.0], [5.2, 3.1], [-5.42, 3.1], [-5.5, 2.95]], -hw, hw, [dk, dk, c, gl, dk, roof, roof, c], c);
    const W = (z, flip, x1) => { const cuts = [], cols = []; for (let i = 0; i < 8; i++) { cuts.push(i / 8 + 0.008, (i + 1) / 8 - 0.008); cols.push(gl, null); } cuts.push(1); strip(b, [-5.2, 1.5, z], [x1, 1.5, z], [-5.2, 2.5, z], [x1, 2.5, z], cuts, cols, flip); };
    W(zs, false, 4.1); W(-zs, true, 4.9);
    for (const s of [1, -1]) { const z = s * zs, q = (x0, x1, y0, y1, col) => s > 0 ? b.quad([x0, y0, z], [x1, y0, z], [x1, y1, z], [x0, y1, z], col) : b.quad([x1, y0, z], [x0, y0, z], [x0, y1, z], [x1, y1, z], col);
      q(-5.3, 5.3, 0.95, 1.2, hx('#f4f5f6'));                                                      // 흰 띠
      if (s > 0) for (const x of [4.25, 4.72, -0.3, 0.2]) b.quad([x, 0.55, z + 0.012], [x + 0.44, 0.55, z + 0.012], [x + 0.44, 2.55, z + 0.012], [x, 2.55, z + 0.012], hx('#2a3a4a'));   // 문 두 개(두 짝씩)
      for (const x of [3.6, -3.1]) wheel(b, x, 0.48, s * (hw + 0.03), 0.48, 0.3, s, 8, hx('#aeb4bd'));
      const z0 = Math.min(s * 0.65, s * 1.1), z1 = Math.max(s * 0.65, s * 1.1);
      fx(b, 5.515, z0, 0.7, z1, 0.9, hx('#fff6d8')); b.quad([-5.515, 0.75, z0], [-5.515, 0.75, z1], [-5.515, 0.95, z1], [-5.515, 0.95, z0], hx('#c81e2b'));
    }
    b.quad([-5.515, 1.6, -1.0], [-5.515, 1.6, 1.0], [-5.515, 2.6, 1.0], [-5.515, 2.6, -1.0], gl);   // 뒷유리
    b.quad([5.3, 2.985, 0.75], [5.3, 2.985, -0.75], [5.225, 3.105, -0.75], [5.225, 3.105, 0.75], hx('#f5a524'));   // 행선지 표시(글자 없음)
    box(b, -2.6, 3.1, -0.8, 0.4, 3.32, 0.8, { side: hx('#c9ced6'), top: roof }, { nb: 1 });           // 에어컨
    return toZ(b);
  }
  function motorbike(vr) {     // 경기 진행 오토바이 + 탄 사람(멈춰 있는 모습)
    const b = new Buf(), c = hx(['#f4f5f6', '#d8343a'][vr]), jk = hx(['#e8d21f', '#f4f5f6'][vr]), dk = hx(DARK), bk = hx('#15161a'), sv = hx('#aeb4bd'), skin = hx('#e8b995');
    for (const x of [-0.72, 0.72]) { tube(b, [[x, 0.31, -0.065], [x, 0.31, 0.065]], [0.31, 0.31], 8, hx(TYRE), { cap: 1, cap0: 1, capc: hx('#3a3d44'), capc0: hx('#3a3d44') }); }
    box(b, -0.32, 0.28, -0.15, 0.3, 0.62, 0.15, dk, { nb: 1 });
    hexa(b, [[-0.05, 0.62, -0.15], [0.46, 0.62, -0.13], [0.4, 0.92, -0.11], [0, 0.86, -0.13], [-0.05, 0.62, 0.15], [0.46, 0.62, 0.13], [0.4, 0.92, 0.11], [0, 0.86, 0.13]], { side: c, top: mix(c, WHITE, 0.2) }, { nb: 1 });   // 연료통
    box(b, -0.62, 0.66, -0.14, -0.02, 0.8, 0.14, bk, { nb: 1 });                                // 안장
    box(b, -1.02, 0.74, -0.22, -0.62, 1.08, 0.22, { side: jk, top: mix(jk, WHITE, 0.2) });     // 뒤 상자
    tube(b, [[0.72, 0.31, 0], [0.47, 0.98, 0]], [0.04, 0.035], 4, sv);
    hexa(b, [[0.42, 0.86, -0.17], [0.66, 0.9, -0.13], [0.56, 1.2, -0.11], [0.44, 1.12, -0.15], [0.42, 0.86, 0.17], [0.66, 0.9, 0.13], [0.56, 1.2, 0.11], [0.44, 1.12, 0.15]], { side: c, front: hx('#bfe0f2') }, { nb: 1 });   // 앞 덮개
    tube(b, [[0.44, 1.02, -0.3], [0.44, 1.02, 0.3]], [0.018, 0.018], 3, bk);
    tube(b, [[-0.1, 0.36, 0.17], [-0.8, 0.46, 0.2]], [0.045, 0.06], 4, sv, { cap: 1, capc: bk });
    for (const s of [-1, 1]) {
      tube(b, [[-0.3, 0.86, s * 0.11], [0.14, 0.72, s * 0.2], [0.0, 0.3, s * 0.2]], [0.085, 0.065, 0.055], 4, dk, { seg: [dk, bk] });
      tube(b, [[-0.04, 1.37, s * 0.2], [0.2, 1.17, s * 0.27], [0.44, 1.03, s * 0.27]], [0.055, 0.045, 0.04], 4, jk, { seg: [jk, jk], cap: 1, capc: bk });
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
    if (vr) {                  // 집어등: 앞뒤 기둥 사이 줄 두 가닥에 전구
      const bulb = hx('#fff3c0');
      for (const z of [-2.2, 2.75]) { tube(b, [[0, 0.7, z], [0, 2.75, z]], [0.035, 0.025], 3, wd); tube(b, [[-0.5, 2.7, z], [0.5, 2.7, z]], [0.02, 0.02], 3, wd); }
      for (const x of [-0.45, 0.45]) {
        b.quad2([x, 2.69, -2.2], [x, 2.69, 2.75], [x, 2.71, 2.75], [x, 2.71, -2.2], hx('#3a3f4a'));
        for (let k = 0; k < 8; k++) { const z = -1.95 + k * 0.63; tube(b, [[x, 2.68, z], [x, 2.57, z], [x, 2.46, z]], [0, 0.085, 0], 3, bulb, { flat: 1 }); }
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

  /* --- 네발짐승. 앞 = +X. 변형: 짝수 = 서 있음, 홀수 = 고개 숙여 풀 뜯음 --- */
  const BEAST = {
    cow: { wh: 1.3, len: 1.6, ry: 0.42, rz: 0.38, leg: 0.075, nk: 0.36, na: 0.12, hd: -0.6, hl: 0.5, hr: 0.19, nr: 0.3, mr: 0.8, c: ['#a9652f'], c2: '#8f5226', mz: '#e3c3a2', ear: 0.17, horn: 1, tail: 'thin', hoof: '#3a2c22' },
    horse: { wh: 1.22, len: 1.32, ry: 0.29, rz: 0.27, leg: 0.052, nk: 0.62, na: 0.95, hd: -1.0, hl: 0.52, hr: 0.115, nr: 0.15, c: ['#7b4a2b', '#ece6da'], c2: 'same', mz: ['#3a2a20', '#b9b0a4'], ear: 0.11, up: 1, mane: ['#2a1c14', '#cfc8bb'], tail: 'thick', hoof: '#2a2420' },
    sheep: { wh: 0.72, len: 0.95, ry: 0.27, rz: 0.24, leg: 0.035, nk: 0.24, na: 0.5, hd: -0.7, hl: 0.26, hr: 0.085, nr: 0.1, c: ['#ece7d9'], c2: '#3a3230', mz: '#2a2422', ear: 0.1, wool: 1, hoof: '#2a2422' },
    dog: { wh: 0.5, len: 0.6, ry: 0.13, rz: 0.125, leg: 0.032, nk: 0.17, na: 0.85, hd: -0.25, hl: 0.22, hr: 0.085, nr: 0.095, mr: 0.5, c: ['#f1ece2', '#c9925a'], c2: 'same', mz: ['#e2d9c8', '#e9d2b0'], ear: 0.08, up: 1, tail: 'curl', hoof: 'same' }
  };
  function beast(kind, vr, lod, rnd) {
    const b = new Buf(), S = BEAST[kind], graze = vr % 2 === 1, ci = (vr >> 1) % S.c.length, c = hx(S.c[ci]), pk = v => Array.isArray(v) ? v[ci] : v, c2 = S.c2 === 'same' ? mul(c, 0.86) : hx(S.c2), mz = hx(pk(S.mz)), hoof = S.hoof === 'same' ? c2 : hx(S.hoof);
    const { wh, len, ry, rz, leg, hl, hr } = S, yb = wh - ry, h2 = len / 2, dkc = mul(c, 0.82);
    // 목과 머리: 풀 뜯을 때는 주둥이가 땅 가까이 오도록 목 각도를 푼다
    const nb = [h2 - 0.06, yb + ry * (graze ? 0.1 : 0.4), 0], nk = S.nk * (graze ? 1.25 : 1), hd = graze ? -1.4 : S.hd;
    const na = graze ? -Math.asin(Math.max(-0.2, Math.min(0.97, (nb[1] - 0.07 - hl * Math.sin(1.4)) / nk))) : S.na;
    const ne = [nb[0] + nk * Math.cos(na), nb[1] + nk * Math.sin(na), 0], hdir = [Math.cos(hd), Math.sin(hd), 0], hm = add(ne, mul(hdir, hl * 0.55)), he = add(ne, mul(hdir, hl));
    const legs = []; for (const x of [h2 - leg * 2.4, -h2 + leg * 2.6]) for (const s of [-1, 1]) legs.push([x, s * rz * 0.62]);
    if (lod) {
      if (S.wool) blob(b, { c: [0, yb, 0], r: [h2 * 1.08, ry, rz], col: c });
      else tube(b, [[-h2, yb, 0], [h2, yb, 0]], [[ry * 0.9, rz * 0.95], [ry * 0.95, rz * 0.9]], 4, c, { cap: 1, cap0: 1, rot: PI / 4 });
      tube(b, S.wool ? [nb, he] : [nb, ne, he], S.wool ? [S.nr, hr * 0.7] : [S.nr, hr * 1.15, hr * 0.6], 3, S.wool ? c2 : c, { cap: 1, capc: mz });
      for (const [x, z] of legs) { const w = leg * 1.5; b.quad2([x - w, 0, z - w], [x + w, 0, z + w], [x + w, yb, z + w], [x - w, yb, z - w], S.wool ? c2 : dkc); }
      return b;
    }
    if (S.wool) blob(b, { c: [0, yb + 0.02, 0], r: [h2 * 1.1, ry * 1.08, rz * 1.1], d: 1, amp: 0.09, flat: 0.55, fj: 0.05, rnd, fcol: fn => fn[1] < -0.5 ? mul(c, 0.82) : c });
    else tube(b, [[-h2 - 0.02, yb + 0.02, 0], [-len * 0.27, yb, 0], [len * 0.2, yb - 0.02, 0], [h2, yb + 0.03, 0]], [[ry * 0.76, rz * 0.8], [ry, rz], [ry * 1.04, rz * 1.05], [ry * 0.82, rz * 0.76]], 6, c, { cap: 1, cap0: 1, rot: PI / 6 });
    legs.forEach(([x, z], i) => {
      if (S.wool) tube(b, [[x, yb - ry * 0.5, z], [x, 0, z]], [leg * 1.3, leg], 4, c2);
      else tube(b, [[x, yb - ry * 0.25, z], [x + (i < 2 ? 0.01 : -0.05), wh * 0.36, z], [x, 0, z]], [leg * 1.9, leg * 1.05, leg], 4, c, { seg: [c, c2 === dkc ? dkc : mix(c2, hoof, 0.25)] });
    });
    tube(b, [nb, ne, hm, he], [[S.nr, S.nr * 0.8], [hr * 1.15, hr], [hr, hr * 0.92], [hr * (S.mr || 0.62), hr * (S.mr || 0.62) * 1.06]], 4, c, { seg: S.wool ? [c, c2, mz] : [c, c, mz], cap: 1, capc: mul(mz, 0.6), rot: PI / 4 });
    const up = [-hdir[1], hdir[0], 0];       // 머리의 위쪽
    for (const s of [-1, 1]) {
      const e0 = add(ne, add(mul(up, hr * 0.7), [0, 0, s * hr * 0.55]));
      if (S.up) b.tri2(add(e0, mul(hdir, -0.03)), add(e0, mul(hdir, 0.05)), add(e0, add(mul(up, S.ear), [0, 0, s * 0.02])), dkc);
      else b.tri2(add(e0, mul(hdir, -0.04)), add(e0, mul(hdir, 0.05)), add(e0, [-0.03, 0.01, s * S.ear]), S.wool ? c2 : dkc);
      if (S.horn) tube(b, [add(e0, mul(up, 0.03)), add(e0, add(mul(up, 0.15), [0.03, 0, s * 0.07]))], [0.024, 0], 3, hx('#e9dfc8'));
    }
    const rump = [-h2 - 0.01, yb + ry * 0.55, 0];
    if (S.tail === 'thin') tube(b, [rump, [-h2 - 0.1, yb - 0.6, 0]], [0.022, 0.03], 3, [c, hx('#3a2c22')]);
    if (S.tail === 'thick') { const m = hx(pk(S.mane)); tube(b, [rump, [-h2 - 0.16, yb + 0.05, 0], [-h2 - 0.2, yb - 0.6, 0]], [0.04, 0.06, 0.03], 3, m); b.quad2(add(nb, [-0.1, 0.12, 0]), add(nb, [-0.02, -0.02, 0]), add(ne, [-0.02, -0.02, 0]), add(ne, [-0.1, 0.1, 0]), m); }   // 꼬리와 갈기
    if (S.tail === 'curl') tube(b, [[-h2, yb + ry * 0.5, 0], [-h2 - 0.07, yb + ry + 0.1, 0], [-h2 + 0.04, yb + ry + 0.16, 0]], [0.03, 0.03, 0.012], 3, c);
    return b;
  }

  /* --- 길가 소품 --- */
  function trafficCone() {
    const b = new Buf(), o = hx('#ff6a13'), w = hx('#f4f4f4');
    box(b, -0.19, 0, -0.19, 0.19, 0.035, 0.19, hx('#e05a0c'), { nb: 1 });
    tube(b, [[0, 0.035, 0], [0, 0.3, 0], [0, 0.45, 0], [0, 0.72, 0]], [0.14, 0.095, 0.07, 0.025], 6, o, { seg: [o, w, o], cap: 1 });
    return b;
  }
  function haybale(vr) {       // 원형 곤포: 0 흰 비닐로 싼 것, 1 볏짚, 2 흰 것 셋을 쌓은 더미
    const b = new Buf(), w = hx('#f3f4f2'), st = hx('#d7b45a'), one = (x, y, straw) => tube(b, [[x, y, -0.6], [x, y, 0.6]], [0.65, 0.65], 12, w, { colf: (i, k) => straw ? mul(st, k % 2 ? 0.92 : 1) : mul(w, k % 3 ? 1 : 0.95), cap: 1, cap0: 1, capc: straw ? hx('#c49a3e') : hx('#f0f1ef'), capc0: straw ? hx('#c49a3e') : hx('#f0f1ef') });
    if (vr === 2) { one(-0.66, 0.65); one(0.66, 0.65); one(0, 1.78); } else one(0, 0.65, vr === 1);
    return b;
  }
  function busstop() {         // 버스 정류장: 지붕·유리벽·의자·표지 기둥. 길이 3.5 m(Z), 열린 쪽이 +X
    const b = new Buf(), fr = hx('#4b5563'), gls = hx('#bcdcea'), ac = hx('#22b07d'), wood = hx('#9a7248');
    for (const z of [-1.55, 1.55]) for (const x of [-0.65, 0.6]) box(b, x - 0.035, -0.3, z - 0.035, x + 0.035, 2.4, z + 0.035, fr, { nb: 1 });
    box(b, -0.8, 2.4, -1.75, 0.85, 2.5, 1.75, { side: ac, top: hx('#374151'), bottom: hx('#e5e7eb') });
    b.quad2([-0.65, 0.35, 1.52], [-0.65, 0.35, -1.52], [-0.65, 2.25, -1.52], [-0.65, 2.25, 1.52], gls, mul(gls, 0.85));
    b.quad2([-0.6, 0.35, -1.55], [0.3, 0.35, -1.55], [0.3, 2.25, -1.55], [-0.6, 2.25, -1.55], hx('#ff8a1f'), hx('#f2c230'));      // 옆 광고판(색만)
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
  function bikeAt(b, col, m) { // 세워 둔 자전거 한 대: XY 평면, 앞바퀴 +X
    const s = b.mark(), ty = hx('#1b1c20'), fr = hx(col), sv = hx('#b9bec6'), r = 0.33;
    for (const x of [-0.5, 0.5]) for (let k = 0; k < 8; k++) { const a0 = (k + 0.5) * PI / 4, a1 = a0 + PI / 4, p = (a, q) => [x + Math.cos(a) * q, r + Math.sin(a) * q, 0]; b.quad2(p(a0, r), p(a1, r), p(a1, r * 0.82), p(a0, r * 0.82), ty); }
    const T = (p, q, rr, c) => tube(b, [p, q], [rr, rr], 3, c), bb = [-0.08, 0.3, 0], st = [-0.2, 0.84, 0], hd = [0.36, 0.82, 0];
    T(bb, st, 0.02, fr); T(st, hd, 0.02, fr); T(bb, hd, 0.022, fr); T([-0.5, r, 0], st, 0.015, fr); T([0.36, 0.95, 0], [0.5, r, 0], 0.016, sv); T([0.34, 0.95, -0.2], [0.34, 0.95, 0.2], 0.014, ty);
    box(b, -0.31, 0.86, -0.045, -0.1, 0.9, 0.045, ty, { nb: 1 });
    b.xf(s, m);
  }
  function bikerack() {        // 자전거 거치대(3 m, Z 방향)와 세워 둔 자전거 세 대
    const b = new Buf(), sv = hx('#aeb4bd');
    [-1, 0, 1].forEach((k, i) => {
      tube(b, [[-0.3, -0.1, k], [-0.3, 0.78, k], [0.3, 0.78, k], [0.3, -0.1, k]], [0.025, 0.025, 0.025, 0.025], 3, sv);
      bikeAt(b, ['#e5383b', '#1f6feb', '#22b07d'][i], M4(0.05, 0, k + 0.13, [0.1, -0.08, 0.12][i], [0.03, -0.05, 0][i], 0));
    });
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
    const Y = [3.6, 6, 9, 12.5, 15.5, 18.2, 19.6, 20], R = [1.5, 3.7, 6.0, 7.4, 7.2, 4.8, 1.8, 0];
    tube(b, Y.map(y => [0, y, 0]), R, 12, C[0], { colf: (i, k) => i === 2 ? C[2] : C[(k + (i > 2 ? 1 : 0)) % 2] });
    tray(b, -0.7, 0, -0.7, 0.7, 1.15, 0.7, 0.06, br, mul(br, 0.7), mul(br, 0.5));
    for (const x of [-1, 1]) for (const z of [-1, 1]) tube(b, [[x * 0.66, 1.1, z * 0.66], [x * 1.05, 3.65, z * 1.05]], [0.025, 0.025], 3, hx('#3a3f4a'));
    box(b, -0.2, 2.2, -0.2, 0.2, 2.5, 0.2, hx('#c9ced6'));
    return b;
  }
  function kite(vr) {          // 가오리연 1.2 m + 꼬리. 원점은 꼬리 끝 높이
    const b = new Buf(), C = [['#e5383b', '#f2c230'], ['#1f6feb', '#f8f8f4']][vr].map(hx), cy = 2.2;
    const T = [0, cy + 0.6, 0], B = [0, cy - 0.7, 0.1], L = [-0.5, cy + 0.15, 0.06], R = [0.5, cy + 0.15, 0.06], M = [0, cy + 0.15, -0.05];
    b.tri2(T, L, M, C[0]); b.tri2(T, M, R, C[1]); b.tri2(L, B, M, C[1]); b.tri2(M, B, R, C[0]);
    for (let k = 0; k < 5; k++) { const y0 = cy - 0.7 - k * 0.3, x0 = 0.08 * Math.sin(k * 1.9), x1 = 0.08 * Math.sin((k + 1) * 1.9); b.quad2([x0 - 0.03, y0, 0.1], [x0 + 0.03, y0, 0.1], [x1 + 0.03, y0 - 0.3, 0.12], [x1 - 0.03, y0 - 0.3, 0.12], C[k % 2]); }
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

  /* --- 종류 표. size 는 [x, y, z] 겉치수(m). 묻힌 기둥 밑동(y < 0)과 물 아래는 높이에 넣지 않았다 --- */
  const I = (variants, lods, rot, size, o) => Object.assign({ unit: 'm', variants, lods, shadow: true, rot, size }, o);
  const INFO = {
    fan: I(16, 2, false, [0.5, 2.4, 1.15], { anim: 'bob', tall: [1.18, 1.8] }),
    flag: I(1, 1, true, [0.15, 5.12, 0.15], { pivot: FLAG_PIVOT, parts: ['flag:cloth'] }), 'flag:cloth': I(6, 1, true, [0.15, 1.15, 1.5], { anim: 'wave', pivot: FLAG_PIVOT, part: true }),
    banner: I(4, 1, false, [0.85, 3.2, 0.32]), bunting: I(2, 1, false, [0.1, 2.8, 12], { len: 12 }),
    tent: I(3, 1, false, [3, 3, 3]), stage: I(2, 1, false, [2.5, 3.1, 5]),
    car: I(5, 1, false, [2.05, 1.66, 4.35]), truck: I(3, 1, false, [2.05, 1.95, 5.15]), bus: I(2, 1, false, [2.6, 3.32, 11.05]), motorbike: I(2, 1, false, [0.65, 1.74, 2.1]),
    boat: I(2, 1, true, [2, 3.3, 6], { anim: 'sway', draft: 0.4 }), sailboat: I(2, 1, true, [1.56, 6, 4.2], { anim: 'sway', draft: 0.4 }), duckboat: I(2, 1, true, [1.8, 2.4, 3.75], { anim: 'sway', draft: 0.4 }),
    bird: I(2, 1, true, [0.18, 0.1, 0.75], { shadow: false, anim: 'flap', pivot: WING[0], parts: ['bird:wingL', 'bird:wingR'] }),
    'bird:wingL': I(2, 1, true, [0.8, 0.05, 0.25], { shadow: false, anim: 'flap', pivot: WING[0], part: true }), 'bird:wingR': I(2, 1, true, [0.8, 0.05, 0.25], { shadow: false, anim: 'flap', pivot: WING[1], part: true }),
    heron: I(1, 1, true, [0.75, 1, 0.2], { draft: 0.2 }),
    cow: I(2, 2, true, [2.5, 1.35, 0.8]), horse: I(4, 2, true, [2.35, 1.7, 0.6]), sheep: I(2, 2, true, [1.35, 0.75, 0.55]), dog: I(4, 2, true, [1, 0.7, 0.3]),
    cone: I(1, 1, true, [0.38, 0.72, 0.38]), haybale: I(3, 1, true, [2.62, 2.43, 1.2]), busstop: I(1, 1, false, [1.65, 2.8, 4.1]), mailbox: I(1, 1, false, [0.47, 1.37, 0.56]), vending: I(3, 1, false, [0.77, 1.85, 1]),
    bikerack: I(1, 1, false, [1.65, 1, 2.5]), scarecrow: I(1, 1, false, [0.72, 1.94, 1.75]), signboard: I(4, 1, false, [0.22, 3.35, 6.1]), picnic: I(4, 1, true, [2.6, 2.5, 2.6]), streetclock: I(1, 1, false, [0.72, 3.41, 0.22]),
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
      case 'cone': return trafficCone(); case 'haybale': return haybale(vr); case 'busstop': return busstop(); case 'mailbox': return mailbox(); case 'vending': return vending(vr);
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
