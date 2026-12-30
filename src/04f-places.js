/* ===== 코스별 건물·랜드마크 3D 모델 (T3Places) =====
   한옥·농가·비닐하우스·축사·샬레·제주 돌집, 아파트·사무실 탑, N서울타워·팔각정·돌하르방·한강 다리·송전탑·교회·일주문·방파제 등대.
   04e-props.js(T3Props) 와 같은 방식이다: 외부 파일 없이 전역 THREE(r159)로 코드에서 만들고, 꼭짓점 색 + 재질 하나를 같이 쓴다.
   규칙: 전부 실제 크기(unit 'm'), 위는 +Y, 바닥 가운데가 원점이고 y = 0 에 놓인다. 땅이 기울어도 뜨지 않게 벽·기초는 y = -1 까지 내린다.
     정면은 +X 를 본다(길 왼쪽에 놓였을 때 길을 본다. 오른쪽에 놓을 때는 Y 로 180° 돌린다). 그래서 긴 정면은 Z 방향으로 뻗는다.
     멀리(수백 m) 보이는 것(아파트·사무실·다리·타워·송전탑)은 면을 겹쳐 붙이지 않고 나눠서 칠한다(깊이 버퍼가 멀리서는 몇 cm 를 못 가른다).
     가까이 보이는 집의 창·문은 벽에서 4 cm 이상 띄운 판이다.
     깊은 처마 밑(한옥 회벽·창호지, 일주문·팔각정 단청)은 늘 그늘이라 색을 1 보다 밝게 잡는다(꼭짓점 색은 1 을 넘어도 된다). 그림자를 끈 품질에서는 그만큼 밝게 보인다.
   파일을 읽는 시점에는 THREE 를 건드리지 않는다(three.min.js 가 defer 로 늦게 온다). 처음 geo()/mat() 를 부를 때 만든다.
   모양은 종류+변형 번호로 씨앗을 정한 난수로 만들어서 언제나 같다. */
const T3Places = (() => {
  const hx = (() => { const m = {}; return h => m[h] || (m[h] = (c => [c.r, c.g, c.b])(new THREE.Color(h))); })();   // sRGB 16진수 → 선형 rgb
  // 겉면 재료: 색(배열)에 번호를 달아 두면(sf) 섞거나 곱해도 따라가고, 꼭짓점 속성 aS 가 되어 셰이더가 그 무늬를 입힌다(surfTex)
  const SF = { tile: 1, metal: 2, stone: 3, plank: 4, wall: 5, straw: 6, conc: 7, shingle: 8, brick: 9, raft: 10, glass: 11, lat: 12, flow: 13 }, SFM = [1.2, 1.8, 1.9, 1.32, 4.6, 1.5, 3.4, 1.6, 1.2, 1.24, 2.7, 0.9];      // SFM: 무늬 한 칸이 덮는 크기(m)
  const tg = (r, a) => { if (a.t) r.t = a.t; return r; }, sf = (c, k) => { const a = [c[0], c[1], c[2]]; a.t = SF[k]; return a; };
  const mix = (a, b, t) => tg([a[0] + (b[0] - a[0]) * t, a[1] + (b[1] - a[1]) * t, a[2] + (b[2] - a[2]) * t], a);
  const mul = (a, k) => tg([a[0] * k, a[1] * k, a[2] * k], a);
  const cl = (x, a, b) => x < a ? a : x > b ? b : x;
  const sub = (a, b) => [a[0] - b[0], a[1] - b[1], a[2] - b[2]];
  const add = (a, b, k) => [a[0] + b[0] * k, a[1] + b[1] * k, a[2] + b[2] * k];
  const cross = (a, b) => [a[1] * b[2] - a[2] * b[1], a[2] * b[0] - a[0] * b[2], a[0] * b[1] - a[1] * b[0]];
  const nrm = v => { const l = Math.hypot(v[0], v[1], v[2]) || 1; return [v[0] / l, v[1] / l, v[2] / l]; };
  const hash = s => { let h = 2166136261; for (let i = 0; i < s.length; i++) { h ^= s.charCodeAt(i); h = Math.imul(h, 16777619); } return h >>> 0; };
  const rng = seed => { let a = seed >>> 0; return () => { a = (a + 0x6D2B79F5) | 0; let t = Math.imul(a ^ (a >>> 15), 1 | a); t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t; return ((t ^ (t >>> 14)) >>> 0) / 4294967296; }; };
  const UV0 = [0, 0];

  /* --- 삼각형 모으기 (04e 와 같다) --- */
  function Buf(uv, d) { this.p = []; this.n = []; this.c = []; this.s = []; this.u = uv ? [] : null; this.d = d || UV0; }     // d: uv 를 안 줬을 때 쓸 자리(민무늬 칸)
  // 법선을 안 주면 면 법선(각진 면)을 쓴다. 넓이가 없는 삼각형은 버린다.
  Buf.prototype.tri = function (a, b, c, ca, cb, cc, na, nb, nc, ua, ub, uc) {
    if (!na) { const f = cross(sub(b, a), sub(c, a)); if (Math.hypot(f[0], f[1], f[2]) < 1e-9) return; na = nb = nc = nrm(f); }
    cb = cb || ca; cc = cc || ca;
    this.p.push(a[0], a[1], a[2], b[0], b[1], b[2], c[0], c[1], c[2]);
    this.n.push(na[0], na[1], na[2], nb[0], nb[1], nb[2], nc[0], nc[1], nc[2]);
    this.c.push(ca[0], ca[1], ca[2], cb[0], cb[1], cb[2], cc[0], cc[1], cc[2]); const m = ca.t || 0; this.s.push(m, m, m);
    if (this.u) { ua = ua || this.d; ub = ub || ua; uc = uc || ua; this.u.push(ua[0], ua[1], ub[0], ub[1], uc[0], uc[1]); }
  };
  Buf.prototype.tri2 = function (a, b, c, ca, cb, cc) { this.tri(a, b, c, ca, cb, cc); this.tri(a, c, b, ca, cc, cb); };   // 얇은 판: 양면
  Buf.prototype.quad = function (a, b, c, d, col, ua, ub, uc, ud) { this.tri(a, b, c, col, col, col, null, null, null, ua, ub, uc); this.tri(a, c, d, col, col, col, null, null, null, ua, uc, ud); };
  Buf.prototype.quad4 = function (a, b, c, d, ca, cb, cc, cd, ua, ub, uc, ud) { this.tri(a, b, c, ca, cb, cc, null, null, null, ua, ub, uc); this.tri(a, c, d, ca, cc, cd, null, null, null, ua, uc, ud); };   // 꼭짓점마다 색
  // 바깥 방향(dir)을 알려 주면 꼭짓점 차례를 알아서 맞추는 네모
  Buf.prototype.oq = function (a, b, c, d, col, dir) { const f = cross(sub(b, a), sub(c, a)); if (f[0] * dir[0] + f[1] * dir[1] + f[2] * dir[2] < 0) this.quad(a, d, c, b, col); else this.quad(a, b, c, d, col); };
  Buf.prototype.ot = function (a, b, c, col, dir) { const f = cross(sub(b, a), sub(c, a)); if (f[0] * dir[0] + f[1] * dir[1] + f[2] * dir[2] < 0) this.tri(a, c, b, col); else this.tri(a, b, c, col); };   // 바깥 방향을 알려 주는 세모
  Buf.prototype.mark = function () { return this.p.length; };
  Buf.prototype.xf = function (from, m) {      // from 뒤에 넣은 것을 옮기고 돌린다 (m: Matrix4, 회전·이동·고른 배율)
    const v = new THREE.Vector3(), p = this.p, n = this.n;
    for (let i = from; i < p.length; i += 3) {
      v.set(p[i], p[i + 1], p[i + 2]).applyMatrix4(m); p[i] = v.x; p[i + 1] = v.y; p[i + 2] = v.z;
      v.set(n[i], n[i + 1], n[i + 2]).transformDirection(m); n[i] = v.x; n[i + 1] = v.y; n[i + 2] = v.z;
    }
  };
  Buf.prototype.move = function (dx, dz) { for (let i = 0; i < this.p.length; i += 3) { this.p[i] += dx; this.p[i + 2] += dz; } return this; };   // 다 만든 뒤 바닥 가운데를 원점에 맞춘다
  const M4 = (tx, ty, tz, rx, ry, rz, s) => new THREE.Matrix4().compose(new THREE.Vector3(tx, ty, tz), new THREE.Quaternion().setFromEuler(new THREE.Euler(rx || 0, ry || 0, rz || 0)), new THREE.Vector3(s || 1, s || 1, s || 1));

  // 마무리: 같은 꼭짓점은 합쳐 색인을 만든다
  function finish(b) {
    const p = b.p, n = b.n, c = b.c, u = b.u, s = b.s;
    const map = new Map(), idx = [], P = [], N = [], C = [], U = [], S = [], q = x => Math.round(x * 2e3);
    for (let i = 0, nv = p.length / 3; i < nv; i++) {
      const a = i * 3, key = s[i] + ',' + q(p[a]) + ',' + q(p[a + 1]) + ',' + q(p[a + 2]) + ',' + Math.round(n[a] * 100) + ',' + Math.round(n[a + 1] * 100) + ',' + Math.round(n[a + 2] * 100) + ',' + Math.round(c[a] * 500) + ',' + Math.round(c[a + 1] * 500) + ',' + Math.round(c[a + 2] * 500) + (u ? ',' + Math.round(u[i * 2] * 4096) + ',' + Math.round(u[i * 2 + 1] * 4096) : '');
      let k = map.get(key);
      if (k === undefined) { k = P.length / 3; map.set(key, k); P.push(p[a], p[a + 1], p[a + 2]); N.push(n[a], n[a + 1], n[a + 2]); C.push(c[a], c[a + 1], c[a + 2]); S.push(s[i]); if (u) U.push(u[i * 2], u[i * 2 + 1]); }
      idx.push(k);
    }
    const g = new THREE.BufferGeometry();
    g.setAttribute('position', new THREE.Float32BufferAttribute(P, 3)); g.setAttribute('normal', new THREE.Float32BufferAttribute(N, 3)); g.setAttribute('color', new THREE.Float32BufferAttribute(C, 3));
    if (u) g.setAttribute('uv', new THREE.Float32BufferAttribute(U, 2)); else g.setAttribute('aS', new THREE.Float32BufferAttribute(S, 1));
    g.setIndex(idx); g.computeBoundingBox(); g.computeBoundingSphere();
    return g;
  }

  /* --- 기본 도형 --- */
  // 정이십면체를 쪼갠 공. d = 0: 20면, 1: 80면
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
  /* 울퉁불퉁한 덩어리(돌·눈). o: c 중심, r [rx,ry,rz], d 쪼갬 단계, amp 울퉁불퉁한 정도, under 아래쪽 납작하게, flat 0 둥글게 ~ 1 각지게,
     fcol(fn, cen) 면 색, fj 면마다 밝기 흔들기 */
  function blob(b, o) {
    const I = ico(o.d || 0), V = I.v, F = I.f, nv = V.length / 3, rnd = o.rnd, P = [], N = [], amp = o.amp || 0, un = o.under || 1;
    for (let i = 0; i < nv; i++) {
      const ux = V[i * 3], uy = V[i * 3 + 1], uz = V[i * 3 + 2], f = 1 + amp * (rnd() * 2 - 1);
      P.push([o.c[0] + ux * o.r[0] * f, o.c[1] + (uy < 0 ? uy * un : uy) * o.r[1] * f, o.c[2] + uz * o.r[2] * f]); N.push([0, 0, 0]);
    }
    const FN = [];
    for (let i = 0; i < F.length; i += 3) { const a = F[i], bb = F[i + 1], c = F[i + 2], fn = cross(sub(P[bb], P[a]), sub(P[c], P[a])); FN.push(nrm(fn)); for (const k of [a, bb, c]) { N[k][0] += fn[0]; N[k][1] += fn[1]; N[k][2] += fn[2]; } }
    for (let i = 0; i < nv; i++) N[i] = nrm(N[i]);
    const fl = o.flat || 0, fj = o.fj || 0;
    for (let i = 0; i < F.length; i += 3) {
      const a = F[i], bb = F[i + 1], c = F[i + 2], fn = FN[i / 3], k = 1 + (rnd() - 0.5) * 2 * fj, nn = v => fl >= 1 ? fn : fl <= 0 ? N[v] : nrm(mix(N[v], fn, fl));
      const fc = mul(o.fcol(fn, [(P[a][0] + P[bb][0] + P[c][0]) / 3, (P[a][1] + P[bb][1] + P[c][1]) / 3, (P[a][2] + P[bb][2] + P[c][2]) / 3]), k);
      b.tri(P[a], P[bb], P[c], fc, fc, fc, nn(a), nn(bb), nn(c));
    }
  }

  /* 꺾은선을 따라가는 대롱(기둥·팔). pts 점들, rad 반지름들, cols 고리마다 색(하나만 줘도 된다).
     o.seg 마디마다 한 가지 색(띠무늬), o.cap 끝 막기, o.cap0 시작 막기, o.flat 각진 면, o.rot 단면 돌리기 */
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
  const beam = (b, p, q, w, col, sides) => tube(b, [p, q], [w, w], sides || 3, col, { flat: 1 });          // 가는 부재(철골·난간): 세모 단면이면 6 삼각형

  // 꼭짓점 8개짜리 상자 (p0~3: z0 쪽 아래왼·아래오른·위오른·위왼, p4~7: z1 쪽). cols: 한 색 또는 { side, top, bottom, front(+X), back(-X), z0, z1 }
  // o: nb 바닥 없음, nt 위 없음, nf 앞(+X) 없음, nk 뒤(-X) 없음, n0·n1 z0·z1 쪽 없음
  function hexa(b, p, col, o) {
    o = o || {}; const s = col.side || col, t = col.top || s;
    if (!o.n1) b.quad(p[4], p[5], p[6], p[7], col.z1 || s); if (!o.n0) b.quad(p[1], p[0], p[3], p[2], col.z0 || s);
    if (!o.nf) b.quad(p[5], p[1], p[2], p[6], col.front || s); if (!o.nk) b.quad(p[0], p[4], p[7], p[3], col.back || s);
    if (!o.nt) b.quad(p[7], p[6], p[2], p[3], t); if (!o.nb) b.quad(p[0], p[1], p[5], p[4], col.bottom || s);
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

  /* 고리(점 개수가 같은 닫힌 꺾은선)들을 아래에서 위로 이어 붙인다. 고리는 위에서 볼 때 +X → -Z → -X → +Z 순서여야 바깥을 본다.
     cols[i]: i 번째 띠의 색, 함수면 (k) → 색. o.smooth 면 부드러운 법선(둥근 지붕·몸통), 아니면 각진 면 */
  function loft(b, R, cols, o) {
    o = o || {}; const n = R[0].length; let N = null;
    if (o.smooth) {
      N = R.map(r => r.map(() => [0, 0, 0]));
      for (let i = 0; i < R.length - 1; i++) for (let k = 0; k < n; k++) { const k1 = (k + 1) % n, fn = cross(sub(R[i + 1][k1], R[i][k]), sub(R[i + 1][k], R[i][k1])); for (const v of [N[i][k], N[i][k1], N[i + 1][k1], N[i + 1][k]]) { v[0] += fn[0]; v[1] += fn[1]; v[2] += fn[2]; } }
      N = N.map(r => r.map(nrm));
    }
    for (let i = 0; i < R.length - 1; i++) for (let k = 0; k < n; k++) {
      const k1 = (k + 1) % n, A = R[i][k], B = R[i][k1], C = R[i + 1][k1], D = R[i + 1][k], cc = cols[i] || cols[cols.length - 1], c = typeof cc === 'function' ? cc(k) : cc;
      if (N) { b.tri(A, B, C, c, c, c, N[i][k], N[i][k1], N[i + 1][k1]); b.tri(A, C, D, c, c, c, N[i][k], N[i + 1][k1], N[i + 1][k]); }
      else b.quad(A, B, C, D, c);
    }
    return N;
  }
  const circ = (n, r, y, a0, rz) => { const R = []; for (let k = 0; k < n; k++) { const a = (a0 || 0) + k / n * 6.28319; R.push([Math.cos(a) * r, y, -Math.sin(a) * (rz || r)]); } return R; };   // loft 용 둥근(다각형) 고리
  const fan = (b, c, R, col, down) => { for (let k = 0; k < R.length; k++) { const k1 = (k + 1) % R.length; if (down) b.tri(c, R[k1], R[k], col); else b.tri(c, R[k], R[k1], col); } };   // 고리를 한 점으로 막는다

  /* 벽에 붙이는 판. ax 'x'|'z' 에 수직인 면, s 는 바라보는 쪽(+1/-1), d 는 그 축 좌표, u0~u1 은 다른 수평축 범위.
     uv = [u왼, v아래, u오른, v위] (밖에서 볼 때) */
  function pan(b, ax, s, d, u0, u1, y0, y1, col, uv) {
    const P = ax === 'x' ? (s > 0 ? [[d, y0, u1], [d, y0, u0], [d, y1, u0], [d, y1, u1]] : [[d, y0, u0], [d, y0, u1], [d, y1, u1], [d, y1, u0]])
      : (s > 0 ? [[u0, y0, d], [u1, y0, d], [u1, y1, d], [u0, y1, d]] : [[u1, y0, d], [u0, y0, d], [u0, y1, d], [u1, y1, d]]);
    if (uv) b.quad(P[0], P[1], P[2], P[3], col, [uv[0], uv[1]], [uv[2], uv[1]], [uv[2], uv[3]], [uv[0], uv[3]]); else b.quad(P[0], P[1], P[2], P[3], col);
  }
  /* 막돌로 쌓은 벽면(현무암 돌집·돌담): 격자점을 흔들고 네모(돌) 하나하나를 다른 밝기로 칠한다. ys 줄 경계 높이들, nu 가로 칸 수, col() 돌 색 */
  function rubble(b, ax, s, d, u0, u1, ys, nu, col, rnd) {
    const G = [], nv = ys.length - 1, dir = ax === 'x' ? [s, 0, 0] : [0, 0, s];
    for (let j = 0; j <= nv; j++) { const row = []; for (let i = 0; i <= nu; i++) {
      const u = u0 + (u1 - u0) * (i + (i > 0 && i < nu ? (rnd() - 0.5) * 0.56 : 0)) / nu, y = ys[j] + (j > 0 && j < nv ? (rnd() - 0.5) * 0.3 : 0);
      row.push(ax === 'x' ? [d, y, u] : [u, y, d]); } G.push(row); }
    for (let j = 0; j < nv; j++) for (let i = 0; i < nu; i++) { const A = G[j][i], B = G[j][i + 1], C = G[j + 1][i + 1], E = G[j + 1][i];
      const c = col(), c2 = mul(c, 0.9 + rnd() * 0.2);                                              // 돌 하나 = 네모 하나, 두 세모는 밝기만 조금 다르다
      if ((i + j) % 2) { b.ot(A, B, C, c, dir); b.ot(A, C, E, c2, dir); } else { b.ot(A, B, E, c, dir); b.ot(B, C, E, c2, dir); } }
  }
  // 창: 틀(벽에서 4 cm) + 유리(8 cm). fw 틀 너비
  function win(b, ax, s, d, u0, u1, y0, y1, glass, frame, fw) {
    fw = fw || 0.1; pan(b, ax, s, d + s * 0.04, u0, u1, y0, y1, frame); pan(b, ax, s, d + s * 0.08, u0 + fw, u1 - fw, y0 + fw, y1 - fw, glass);
    if (glass.t === SF.glass) { const a = u0 + fw, w = u1 - fw - a, n = Math.max(1, Math.round(w / 0.8)), h = Math.min(0.032, fw * 0.45); for (let i = 1; i < n; i++) pan(b, ax, s, d + s * 0.1, a + w * i / n - h, a + w * i / n + h, y0 + fw, y1 - fw, frame); if (y1 - y0 > 1.7) pan(b, ax, s, d + s * 0.1, a, a + w, y0 + (y1 - y0) * 0.7 - h, y0 + (y1 - y0) * 0.7 + h, frame); }      // 창살
  }
  // 두께 있는 판(지붕 한 면). P: 위에서 볼 때 바깥을 보는 네 점, t 만큼 아래로 두께
  function slab(b, P, t, top, edge, under) {
    const Q = P.map(p => [p[0], p[1] - t, p[2]]);
    if (top) b.quad(P[0], P[1], P[2], P[3], top); b.quad(Q[3], Q[2], Q[1], Q[0], under || edge);
    for (let i = 0; i < 4; i++) { const j = (i + 1) % 4; b.quad(Q[i], Q[j], P[j], P[i], edge); }
  }
  /* 맞배지붕(용마루가 Z 방향). 벽 반너비 hd, 벽 위 yw, 용마루 yr, 처마 내밀기 ov, 반길이 ez. 지붕 판 아랫면이 벽 위 모서리를 지난다.
     o.t 두께, o.strips 골함석처럼 Z 로 나눠 번갈아 칠하기, o.edge·o.under 색 */
  function gableRoof(b, hd, yw, yr, ov, ez, col, o) {
    o = o || {}; const t = o.t || 0.14, m = (yr - yw) / hd, ex = hd + ov, ye = yw - m * ov, n = o.strips || 1, edge = o.edge || mul(col, 0.68), under = o.under || mul(col, 0.5);
    for (const s of [1, -1]) {
      const top = s > 0 ? col : mul(col, 0.94);
      const P = [[s * ex, ye + t, s * ez], [s * ex, ye + t, -s * ez], [0, yr + t, -s * ez], [0, yr + t, s * ez]];
      if (o.thin) { b.quad(P[0], P[1], P[2], P[3], top); b.quad(P[3], P[2], P[1], P[0], under); continue; }      // 멀리서: 두께 없이 위·아래 두 장
      slab(b, P, t, n === 1 ? top : null, edge, under);
      if (n > 1) for (let i = 0; i < n; i++) { const z0 = -ez + 2 * ez * i / n, z1 = z0 + 2 * ez / n; b.quad([s * ex, ye + t, s * z1], [s * ex, ye + t, s * z0], [0, yr + t, s * z0], [0, yr + t, s * z1], i % 2 ? mul(top, o.alt || 0.9) : top); }
    }
    return ye;
  }
  /* 우진각(모임)지붕: 처마 사각형 (±ex, ±ez, ye) → 용마루 (0, yr, ±zr). o.cap 이면 용마루·내림마루에 밝은 덮개를 얹는다(컬러강판 지붕) */
  function hipRoof(b, ex, ez, ye, yr, zr, col, o) {
    o = o || {}; const t = o.t || 0.16, A = [ex, ye, ez], B = [ex, ye, -ez], C = [-ex, ye, -ez], D = [-ex, ye, ez], R0 = [0, yr, -zr], R1 = [0, yr, zr];
    b.quad(A, B, R0, R1, col); b.quad(C, D, R1, R0, mul(col, 0.94)); b.tri(D, A, R1, mul(col, 0.88)); b.tri(B, C, R0, mul(col, 0.88));
    if (o.thin) b.quad(D, C, B, A, o.under || mul(col, 0.45)); else box(b, -ex, ye - t, -ez, ex, ye, ez, { side: o.edge || mul(col, 0.66), bottom: o.under || mul(col, 0.45) }, { nt: 1 });
    if (o.cap) {
      const cc = o.capc || mul(col, 1.3);
      box(b, -0.13, yr - 0.03, -zr - 0.12, 0.13, yr + 0.1, zr + 0.12, cc, { nb: 1 });
      for (const [p, r] of [[A, R1], [B, R0], [C, R0], [D, R1]]) beam(b, [r[0], r[1] + 0.03, r[2]], [p[0], p[1] + 0.05, p[2]], 0.1, cc);
    }
  }

  /* --- 1. 한옥(기와집) --- */
  // 처마 밑은 늘 그늘이라 회벽·창호지가 푸르스름한 회색으로 죽는다. 그래서 처마 밑에 놓이는 색(lit)은 따뜻하게, 1 보다 밝게 잡는다(땅에서 되비치는 빛 흉내)
  const HAN = () => ({ stone: sf(hx('#aaa498'), 'stone'), stone2: sf(hx('#cbc5b8'), 'conc'), plaster: sf([2.05, 1.62, 1.3], 'wall'), plasterF: sf(hx('#f6f0df'), 'wall'), ochre: hx('#c9a66b'), wood: hx('#5b3d27'), wood2: hx('#7a5334'), floor: hx('#b08a58'), paper: sf([2.55, 1.9, 1.38], 'lat'),
    woodL: mul(hx('#7a4f30'), 1.45), tile: sf(hx('#444950'), 'tile'), tile2: sf(hx('#686e77'), 'tile'), eave: hx('#7b8087'), ridge: hx('#2c2f34'), lime: hx('#e4e1d7'), gable: sf(hx('#ece7da'), 'wall'), soffit: sf(mul(hx('#8a6444'), 1.3), 'raft'), clay: sf(hx('#bfa57c'), 'wall'), room: hx('#6a4a33') });
  /* 팔작지붕: 처마 사각형 반너비 (ex, ez), 처마 높이 ye(변 가운데), 용마루 yr. 네 귀는 lift 만큼 들리고 밖으로 뻗는다(가까이서는 변마다 중간점을 넣어 처마 선이 휜다).
     아래쪽은 사방으로 내려오는 치마, 위쪽은 맞배 + 합각(세모 벽). o.ix·o.iz: 처마 밑을 막을 안쪽(벽) 사각형 */
  function paljak(b, ex, ez, ye, yr, P, lod, o) {
    o = o || {}; const lift = o.lift === undefined ? 0.46 : o.lift, out = lift * 0.6, t = 0.2, gx = ex * 0.5, gz = ez - ex * 0.55, gy = ye + (yr - ye) * 0.45, sag = 0.17;
    // 고리: 변 가운데 → (중간점) → 귀 → (중간점) → 다음 변 가운데 … (+X 변에서 시작해 -Z, -X, +Z)
    const ring = (x, z, y, lf, ot) => {
      const M = [[x, y, 0], [0, y, -z], [-x, y, 0], [0, y, z]], C = [[x + ot, y + lf, -z - ot], [-x - ot, y + lf, -z - ot], [-x - ot, y + lf, z + ot], [x + ot, y + lf, z + ot]], R = [];
      const mid = (m, c, alongZ) => alongZ ? [m[0] + (c[0] - m[0]) * 0.2, m[1] + (c[1] - m[1]) * 0.2, (m[2] + c[2]) / 2] : [(m[0] + c[0]) / 2, m[1] + (c[1] - m[1]) * 0.2, m[2] + (c[2] - m[2]) * 0.2];
      for (let i = 0; i < 4; i++) { const m2 = M[(i + 1) % 4]; R.push(M[i]); if (!lod) R.push(mid(M[i], C[i], i % 2 === 0)); R.push(C[i]); if (!lod) R.push(mid(m2, C[i], i % 2 === 1)); }
      return R;
    };
    const R0 = ring(ex, ez, ye, lift, out), Rm = ring((ex + gx) / 2, (ez + gz) / 2, (ye + gy) / 2 - sag, lift * 0.25, out * 0.2), R1 = ring(gx, gz, gy, 0, 0), ym = (gy + yr) / 2 - sag * 0.6;
    loft(b, lod ? [R0, R1] : [R0, Rm, R1], [mix(P.tile, P.tile2, 0.35), P.tile]);
    for (const s of [1, -1]) {
      const q = (xa, ya, xb, yb) => b.quad([s * xa, ya, s * gz], [s * xa, ya, -s * gz], [s * xb, yb, -s * gz], [s * xb, yb, s * gz], P.tile);
      if (lod) q(gx, gy, 0, yr); else { q(gx, gy, gx / 2, ym); q(gx / 2, ym, 0, yr); }
      const z = s * (gz - 0.15), V = (x, y) => [s * x, y, z];                                  // 합각
      if (lod) b.tri(V(0, yr), V(-gx, gy), V(gx, gy), P.gable);
      else { b.tri(V(0, yr), V(-gx / 2, ym), V(gx / 2, ym), P.gable); b.quad(V(-gx / 2, ym), V(-gx, gy), V(gx, gy), V(gx / 2, ym), P.gable); }
    }
    const ix = o.ix || ex - 1, iz = o.iz || ez - 1;
    if (lod) b.quad([-ex, ye, -ez], [ex, ye, -ez], [ex, ye, ez], [-ex, ye, ez], P.soffit);           // 멀리서는 처마 밑을 판 한 장으로 막는다
    else {
      const R0b = R0.map(p => [p[0], p[1] - t, p[2]]);
      loft(b, [R0b, R0], [P.eave]);                                                              // 처마 끝 두께(막새): 밝은 회색 줄로 처마 선이 또렷하다
      if (!o.nosoffit) loft(b, [ring(ix, iz, ye - t, 0, 0), R0b], [P.soffit]);                   // 처마 밑(서까래)
      else b.quad([-ex, ye - t - 0.04, -ez], [ex, ye - t - 0.04, -ez], [ex, ye - t - 0.04, ez], [-ex, ye - t - 0.04, ez], P.soffit);   // 다른 채와 겹치는 날개채: 판 한 장(없으면 지붕 그림자가 안 생긴다)
      for (const k of [2, 6, 10, 14]) tube(b, [add(R1[k], [0, 1, 0], 0.05), add(Rm[k], [0, 1, 0], 0.1), add(R0[k], [0, 1, 0], 0.1)], [0.12, 0.11, 0.1], 3, P.ridge, { flat: 1, rot: 0.52 });   // 추녀마루
    }
    const rw = 0.2, r0 = yr - 0.1, rb = yr - 0.3, rh = 0.36, zr = gz + 0.06, up = o.up === undefined ? 0.28 : o.up, S = (lod ? [-1, 1] : [-1, -0.55, 0, 0.55, 1]).map(f => [f * zr, up * f * f * (lod ? 0.6 : 1)]);   // 용마루: 양 끝으로 갈수록 두툼하게 휘어 오른다(밑은 지붕 속에 묻는다)
    for (let i = 0; i < S.length - 1; i++) { const a = S[i], c = S[i + 1];
      hexa(b, [[-rw, rb, a[0]], [rw, rb, a[0]], [rw, r0 + rh + a[1], a[0]], [-rw, r0 + rh + a[1], a[0]], [-rw, rb, c[0]], [rw, rb, c[0]], [rw, r0 + rh + c[1], c[0]], [-rw, r0 + rh + c[1], c[0]]],
        { side: P.ridge, top: P.eave, z0: P.lime, z1: P.lime }, { nb: 1, n0: i > 0, n1: i < S.length - 2 }); }
  }
  // 한 채: 길이 L(Z), 깊이 D(X). 앞(+X)은 툇마루와 기둥·띠살문, 뒤·옆은 회벽에 나무 뼈대. o.open: 대청(트인 칸) 번호
  function hanokWing(b, L, D, lod, o) {
    o = o || {}; const P = HAN(), hz = L / 2, hd = D / 2, yb = 0.45, yw = 2.8, fx = hd - 0.9, nb = Math.max(2, Math.round(L / 2.4)), bw = L / nb, yr = yw + (o.rise || 2.35);
    if (!o.nobase) { box(b, -hd - 0.45, -1, -hz - 0.45, hd + 0.6, yb, hz + 0.45, { side: P.stone, top: P.stone2 }, { nb: 1 });       // 기단
      if (!lod && o.open !== undefined) { const zc = -hz + (o.open + 0.5) * bw; box(b, hd + 0.6, -1, zc - 0.85, hd + 1.0, 0.2, zc + 0.85, { side: P.stone2, top: mul(P.stone2, 1.08) }, { nb: 1, nk: 1 }); } }   // 댓돌
    if (lod) {                                                                                                                   // 멀리서: 상자 하나 + 앞면 창호 + 기둥 자리
      box(b, -hd, yb, -hz, hd, yw, hz, { side: P.plasterF, front: mix(mul(P.plasterF, 1.25), P.woodL, 0.2) }, { nb: 1, nt: 1 });   // 멀리서 쓰는 것은 제 처마 그림자가 없어 햇빛을 그대로 받는다 → 보통 밝기로
      for (let i = 0; i <= nb; i++) { const z = cl(-hz + i * bw, -hz + 0.12, hz - 0.12); pan(b, 'x', 1, hd + 0.05, z - 0.12, z + 0.12, yb, yw, P.woodL); }
    } else {
      box(b, -hd, yb, -hz, fx, yw, hz, { side: P.plaster, front: P.woodL }, { nb: 1, nt: 1 });                                    // 몸채(회벽, 앞은 나무 문틀)
      box(b, fx, yb, -hz, hd + 0.08, yb + 0.3, hz, { side: P.wood2, top: P.floor }, { nb: 1, nk: 1 });                            // 툇마루
      box(b, hd - 0.24, yw - 0.26, -hz, hd, yw, hz, P.woodL, { nt: 1 });                                                          // 처마도리
      for (let i = 0; i <= nb; i++) { const z = cl(-hz + i * bw, -hz + 0.12, hz - 0.12); box(b, hd - 0.24, yb + 0.3, z - 0.12, hd, yw - 0.26, z + 0.12, P.woodL, { nb: 1, nt: 1 }); }   // 기둥
      b.quad([fx, yw - 0.03, -hz], [hd - 0.24, yw - 0.03, -hz], [hd - 0.24, yw - 0.03, hz], [fx, yw - 0.03, hz], P.soffit);       // 툇마루 천장
      const y0 = yb + 0.4, y1 = yw - 0.36;
      for (let i = 0; i < nb; i++) {                                                                                             // 칸마다 띠살문(창호지) 또는 대청
        const z0 = -hz + i * bw + 0.2, z1 = z0 + bw - 0.4, zm = (z0 + z1) / 2;
        if (i === o.open) { pan(b, 'x', 1, fx + 0.04, z0, z1, yb + 0.3, yw - 0.3, P.room); pan(b, 'x', 1, fx + 0.08, z0 + 0.3, z1 - 0.3, yb + 0.75, yw - 0.75, mul(P.paper, 0.5)); continue; }   // 대청: 안쪽 벽의 문이 어렴풋이
        pan(b, 'x', 1, fx + 0.05, z0, zm - 0.04, y0, y1, P.paper); pan(b, 'x', 1, fx + 0.05, zm + 0.04, z1, y0, y1, P.paper);
        for (const y of [y0 + 0.36, (y0 + y1) / 2, y1 - 0.36]) pan(b, 'x', 1, fx + 0.09, z0, z1, y - 0.035, y + 0.035, P.woodL);    // 띠살
        for (const z of [(z0 + zm) / 2, (zm + z1) / 2]) pan(b, 'x', 1, fx + 0.09, z - 0.03, z + 0.03, y0, y1, P.woodL);
      }
      // 뒤·옆: 위 도리 띠, 가운데 띠(중방), 아래 화방벽(돌), 기둥 자리
      pan(b, 'x', -1, -hd - 0.04, -hz, hz, yb, yb + 0.85, P.stone); pan(b, 'x', -1, -hd - 0.05, -hz, hz, yw - 0.24, yw, P.wood2); pan(b, 'x', -1, -hd - 0.05, -hz, hz, yb + 0.85, yb + 1.0, P.wood2);
      for (let i = 0; i <= nb; i++) { const z = cl(-hz + i * bw, -hz + 0.1, hz - 0.1); pan(b, 'x', -1, -hd - 0.06, z - 0.1, z + 0.1, yb + 1.0, yw - 0.24, P.wood2); }
      for (const s of o.oneside ? [o.oneside] : [1, -1]) {
        const d = s * (hz + 0.04);
        pan(b, 'z', s, d, -hd, fx, yb, yb + 0.85, P.stone); pan(b, 'z', s, d + s * 0.01, -hd, fx, yw - 0.24, yw, P.wood2); pan(b, 'z', s, d + s * 0.01, -hd, fx, yb + 0.85, yb + 1.0, P.wood2);
        for (const x of [-hd + 0.1, (fx - hd) / 2, fx - 0.1]) pan(b, 'z', s, d + s * 0.02, x - 0.1, x + 0.1, yb + 1.0, yw - 0.24, P.wood2);
      }
    }
    const m = b.mark(); paljak(b, hd + 1.0, hz + 1.0, 0, yr - yw, P, lod, { ix: hd, iz: hz, nosoffit: o.nosoffit, lift: o.lift }); b.xf(m, M4(0, yw, 0));
    return P;
  }
  function hanok(vr, lod) {
    const b = new Buf(), P = HAN();
    if (vr === 0) { hanokWing(b, 7.4, 4, lod, { open: 1 }); box(b, -2.44, 0.45, 2.9, -2.04, 2.3, 3.3, { side: P.clay, top: P.tile }, { nb: 1 }); }   // 굴뚝
    else if (vr === 1) {                                           // ㄱ자: 본채 + 앞으로 꺾인 날개채
      let m = b.mark(); hanokWing(b, 7.6, 4, lod, { open: 2 }); b.xf(m, M4(-2.1, 0, 0.4));
      m = b.mark(); hanokWing(b, 4.6, 3.7, lod, { nobase: 1, rise: 2.0, nosoffit: 1, oneside: -1, lift: 0.34 }); b.xf(m, M4(1.7, 0, -1.75, 0, -Math.PI / 2, 0));
      box(b, -0.6, -1, -4.05, 4.45, 0.45, 0.7, { side: P.stone, top: P.stone2 }, { nb: 1, nk: 1 });
    } else {                                                       // 담장과 대문이 있는 집
      const m = b.mark(); hanokWing(b, 7.2, 4, lod, { open: 1 }); b.xf(m, M4(-2.6, 0, 0));
      const wx = 4.6, wz = 5.5, wh = 1.55, wt = 0.2, cap = (x0, z0, x1, z1) => {      // 담: 흙담 + 기와 덮개
        const alongZ = x0 === x1, a0 = alongZ ? z0 : x0, a1 = alongZ ? z1 : x1, c = alongZ ? x0 : z0;
        const pt = (u, v, a) => alongZ ? [c + u, v, a] : [a, v, c + u];
        box(b, alongZ ? c - wt : a0, -1, alongZ ? a0 : c - wt, alongZ ? c + wt : a1, lod ? wh + 0.2 : wh, alongZ ? a1 : c + wt, { side: P.clay, top: P.tile }, { nb: 1, nt: !lod });
        if (lod) return;
        const w = 0.36, h = 0.26, L0 = pt(-w, wh, a0), L1 = pt(-w, wh, a1), T0 = pt(0, wh + h, a0), T1 = pt(0, wh + h, a1), R0 = pt(w, wh, a0), R1 = pt(w, wh, a1);
        if (alongZ) { b.quad(R1, R0, T0, T1, P.tile); b.quad(L0, L1, T1, T0, P.tile); b.tri(L1, R1, T1, P.tile2); b.tri(R0, L0, T0, P.tile2); }
        else { b.quad(R0, R1, T1, T0, P.tile); b.quad(L1, L0, T0, T1, P.tile); b.tri(R1, L1, T1, P.tile2); b.tri(L0, R0, T0, P.tile2); }
      };
      cap(wx, -wz, wx, -1.25); cap(wx, 1.25, wx, wz); cap(-3.2, -wz, wx, -wz); cap(-3.2, wz, wx, wz);
      if (!lod) { for (const z of [-1.1, 1.1]) box(b, wx - 0.14, -1, z - 0.13, wx + 0.14, 2.3, z + 0.13, P.wood, { nb: 1, nt: 1 });           // 대문
        box(b, wx - 0.2, 2.2, -1.45, wx + 0.2, 2.7, 1.45, P.wood); }
      box(b, wx - 0.05, lod ? -1 : 0.1, lod ? -1.25 : -0.97, wx + 0.05, lod ? 2.6 : 2.2, lod ? 1.25 : 0.97, { side: P.wood2, front: P.wood2 }, { nb: 1, nt: 1, n0: 1, n1: 1 });
      const mm = b.mark(); gableRoof(b, 0.75, 0, 0.42, 0.3, 1.75, P.tile, { t: 0.16, edge: P.tile2, under: P.soffit, thin: lod }); if (!lod) box(b, -0.14, 0.5, -1.6, 0.14, 0.74, 1.6, { side: P.ridge, z0: P.lime, z1: P.lime }, { nb: 1 }); b.xf(mm, M4(wx, 2.35, 0));
      b.move(-0.4, 0);
    }
    return b;
  }

  /* --- 2. 농가 주택: 흰 벽에 컬러강판 지붕(파랑·주황·초록) --- */
  function farmhouse(vr, lod) {
    const b = new Buf(), two = vr === 1, rc = sf(hx(['#2f6db3', '#d9722e', '#2f8a5a'][vr]), 'metal'), wall = sf(hx(['#f3f1ea', '#f1ecdf', '#ece9de'][vr]), 'wall'), con = sf(hx('#9a9c9b'), 'conc'), glass = sf(hx('#6f8ca6'), 'glass'), fr = hx(vr === 1 ? '#6e4d36' : '#fdfdfa'), door = hx(['#7a4b2e', '#3f566c', '#8a5a34'][vr]);
    const hz = two ? 4.0 : 4.1, hd = two ? 3.0 : 2.7, yb = 0.3, yw = two ? 5.6 : 3.0, W = (z0, z1, y0, y1) => lod ? pan(b, 'x', 1, hd + 0.05, z0, z1, y0, y1, glass) : win(b, 'x', 1, hd, z0, z1, y0, y1, glass, fr, 0.09);
    if (!lod) box(b, -hd - 0.08, -1, -hz - 0.08, hd + 0.08, yb, hz + 0.08, con, { nb: 1 });
    box(b, -hd, lod ? -1 : yb, -hz, hd, yw, hz, wall, { nb: 1, nt: 1 });
    if (two) {
      const yr = yw + 1.6; gableRoof(b, hd, yw, yr, 0.6, hz + 0.5, rc, { strips: lod ? 1 : 7, alt: 0.93, thin: lod });
      for (const s of [1, -1]) b.tri([-s * hd, yw, s * hz], [s * hd, yw, s * hz], [0, yr, s * hz], wall);
      if (!lod) box(b, -0.14, yr + 0.1, -hz - 0.5, 0.14, yr + 0.24, hz + 0.5, mul(rc, 1.3), { nb: 1 });
      W(-3.3, -1.6, 3.9, 5.0); W(0.3, 3.3, 3.25, 5.05); W(-3.4, -1.7, 1.05, 2.3); if (!lod) W(1.7, 3.4, 1.05, 2.3);
      if (lod) pan(b, 'x', 1, hd + 0.05, -0.5, 0.5, yb, 2.35, door); else win(b, 'x', 1, hd, -0.55, 0.55, yb, 2.4, door, fr, 0.07);
      box(b, hd, lod ? 2.85 : 2.85, -0.9, hd + 1.25, lod ? 3.8 : 3.0, hz, lod ? { side: hx('#e9ecee'), bottom: con } : { side: con, top: mul(con, 1.2) }, { nk: 1 });   // 2층 발코니
      if (!lod) {
        box(b, hd + 1.19, 3.0, -0.9, hd + 1.25, 3.9, hz, hx('#e9ecee'), { nb: 1 }); for (const z of [-0.9, hz - 0.06]) box(b, hd, 3.0, z, hd + 1.19, 3.9, z + 0.06, hx('#e9ecee'), { nb: 1, nk: 1, nf: 1 });
        for (const z of [-0.8, hz - 0.1]) box(b, hd + 1.1, -1, z - 0.07, hd + 1.24, 2.85, z + 0.07, wall, { nb: 1, nt: 1 });
        for (const s of [1, -1]) { win(b, 'z', s, s * hz, -1.2, 0.3, 1.1, 2.3, glass, fr, 0.09); win(b, 'z', s, s * hz, -0.9, 0.5, 3.8, 4.9, glass, fr, 0.09); }
        win(b, 'x', -1, -hd, -2.4, -1.2, 1.2, 2.3, glass, fr, 0.09); win(b, 'x', -1, -hd, 1.0, 2.4, 3.8, 4.9, glass, fr, 0.09);
      }
    } else {
      hipRoof(b, hd + 0.6, hz + 0.6, yw, yw + (vr ? 1.6 : 1.8), hz - hd * 0.8, rc, { cap: !lod, thin: lod });
      W(-3.5, -1.7, 1.15, 2.4); W(1.2, 3.6, 0.75, 2.4);
      if (lod) pan(b, 'x', 1, hd + 0.05, -0.6, 0.4, yb, 2.35, door); else win(b, 'x', 1, hd, -0.65, 0.45, yb, 2.4, door, fr, 0.07);
      if (vr === 0) {                                                                                                      // 현관 차양 + 계단
        box(b, hd, 2.5, -1.3, hd + 1.35, 2.62, 1.1, { side: mul(rc, 0.8), top: rc, bottom: mul(wall, 0.7) }, { nk: 1 });
        if (!lod) for (const z of [-1.2, 1.0]) box(b, hd + 1.2, -1, z - 0.05, hd + 1.3, 2.5, z + 0.05, hx('#d9dcde'), { nb: 1, nt: 1 });
        box(b, hd, -1, -1.2, hd + 1.2, yb - 0.04, 1.0, { side: con, top: mul(con, 1.18) }, { nb: 1, nk: 1 });
      } else {                                                                                                             // 튀어나온 현관 + 옆 창고
        box(b, hd, -1, -1.5, hd + 1.5, 2.75, 0.9, { side: wall, top: mul(rc, 0.9) }, { nb: 1, nk: 1 });
        pan(b, 'x', 1, hd + 1.55, -0.85, 0.25, yb, 2.35, door); if (!lod) pan(b, 'x', 1, hd + 1.53, -0.95, 0.35, yb, 2.45, fr);
        if (!lod) box(b, hd + 1.5, -1, -1.3, hd + 2.2, yb - 0.04, 0.7, con, { nb: 1, nk: 1 });
      }
      if (!lod) {
        for (const s of [1, -1]) win(b, 'z', s, s * hz, -0.9, 0.8, 1.15, 2.35, glass, fr, 0.09);
        win(b, 'x', -1, -hd, -2.6, -1.2, 1.2, 2.3, glass, fr, 0.09); win(b, 'x', -1, -hd, 1.4, 2.4, 1.4, 2.3, glass, fr, 0.09);
        tube(b, [[-hd - 0.2, 1.2, 2.9], [-hd - 0.2, yw + 1.1, 2.9]], [0.09, 0.09], 5, hx('#c3c8cc'), { cap: 1 });           // 보일러 연통
      }
      if (vr === 2) { box(b, -hd + 0.4, -1, hz, hd - 0.9, 2.3, hz + 2.4, hx('#d8d3c4'), { nb: 1, n0: 1, nt: 1 });   // 옆 창고(외쪽지붕)
        b.quad([hd - 0.75, 2.2, hz + 2.55], [hd - 0.75, 2.75, hz], [-hd + 0.25, 2.75, hz], [-hd + 0.25, 2.2, hz + 2.55], mul(rc, 0.92));
        if (!lod) pan(b, 'x', 1, hd - 0.85, hz + 0.4, hz + 1.9, 0.05, 2.0, hx('#7d8a92')); }
    }
    return vr === 2 ? b.move(-0.8, -1) : b.move(-0.35, 0);
  }

  /* --- 3. 비닐하우스: 둥근 지붕 6 × 3 × 20 m (Z 로 길다). 푸른 기가 도는 흰 비닐에 활대(서까래)가 촘촘히 비치고, 옆은 걷어 올리는 치마 비닐과 개폐 파이프,
         양 끝 마구리에는 문틀·미닫이문·가로대. 변형 1 은 검은 차광막을 씌운 것. 멀리서 쓰는 것도 단면이 8각이다 --- */
  function greenhouse(vr, lod) {
    const b = new Buf(), L = vr ? 8.5 : 10, N = 8, vinyl = hx('#eaf2f6'), vinyl2 = hx('#d7e5ee'), skirt = hx('#c5d9d2'), ribc = hx('#8a9da9'), net = hx('#38433e'), endc = hx('#d3e1e8'), steel = hx('#6f7f89'), doorc = hx('#b9cedb');
    const A = []; for (let k = 0; k <= N; k++) { const a = Math.PI * k / N; A.push([3 * Math.cos(a), 3 * Math.pow(Math.sin(a), 0.72)]); }      // 둥근 단면 9점. 양 끝 칸은 거의 곧게 서서 치마가 된다
    const arc = m => vr && m > 0 && m < 5 ? net : m === 0 || m === 5 ? vinyl2 : m === 1 || m === 4 ? mix(vinyl2, vinyl, 0.6) : vinyl;         // 활 6칸의 색(m = 0 이 +X 쪽 아래)
    if (lod) {
      const prof = [[3, -1]].concat(A.slice(1, N), [[-3, -1]]);
      extrude(b, prof, -L, L, prof.map((p, i) => i === 0 || i === 7 ? skirt : arc(i - 1)), { skip: [8], caps: 1, capc: endc });
      for (const s of [1, -1]) { pan(b, 'z', s, s * (L + 0.05), -0.95, 0.95, 0, 2.15, mix(steel, doorc, 0.55)); const x = s * (A[1][0] + 0.06); extrude(b, [[x, A[1][1] - (s > 0 ? 0.2 : 0.01)], [x, A[1][1] - (s > 0 ? 0.01 : 0.2)]], -L, L, [steel], { skip: [1] }); }   // 문, 개폐 파이프
      return b;
    }
    const prof = [[3, -1]].concat(A, [[-3, -1]]);
    extrude(b, prof, -L, L, prof.map((p, i) => i === 0 || i === 9 ? mul(skirt, 0.9) : i === 1 || i === 8 ? skirt : arc(i - 2)), { skip: [10], caps: 1, capc: endc });
    const rp = A.map(p => [p[0] * 1.012, p[1] * 1.012 + 0.012]), rcol = rp.map((p, m) => vr && m > 1 && m < 6 ? mul(net, 0.6) : ribc), nr = vr ? 9 : 10;   // 활대(땅에서 땅까지): 비닐보다 4 cm 밖
    for (let i = 0; i <= nr; i++) { const z = cl(-L + 2 * L * i / nr, -L + 0.055, L - 0.055); extrude(b, rp, z - 0.055, z + 0.055, rcol, { skip: [8] }); }
    const q0 = [A[0][0] + (A[1][0] - A[0][0]) * 0.86 + 0.06, A[1][1] * 0.86], q1 = [A[1][0] + 0.06, A[1][1] - 0.01];                           // 치마 위 개폐 파이프, 용마루 도리
    extrude(b, [q0, q1], -L, L, [steel], { skip: [1] }); extrude(b, [[-q1[0], q1[1]], [-q0[0], q0[1]]], -L, L, [steel], { skip: [1] });
    extrude(b, [[0.09, 3.035], [-0.09, 3.035]], -L, L, [vr ? mul(net, 0.6) : ribc], { skip: [1] });
    for (const s of [1, -1]) {                                                                                                                 // 마구리: 문틀 + 미닫이문 두 짝 + 가로대
      const d = s * L; win(b, 'z', s, d, -1.0, 1.0, 0, 2.2, doorc, steel, 0.11); pan(b, 'z', s, d + s * 0.1, -0.04, 0.04, 0.11, 2.09, steel);
      pan(b, 'z', s, d + s * 0.04, -2.15, -1.0, 2.06, 2.18, steel); pan(b, 'z', s, d + s * 0.04, 1.0, 2.15, 2.06, 2.18, steel);
    }
    return b;
  }
  /* --- 4. 창고·축사. 변형 0: 닫힌 창고 + 사료통(사일로), 변형 1: 벽이 트인 축사 + 흰 건초 더미 --- */
  function silo(b, x, z, lod) {
    const g = hx('#c8cfd3'), g2 = hx('#aeb7bc'), pt = y => [x, y, z];
    if (lod) return tube(b, [pt(-1), pt(2.2), pt(3.3), pt(6.1)], [0.3, 0.3, 1.1, 1.1], 4, [g2, g2, g, g], { cap: 1, flat: 1, rot: 0.785 });
    tube(b, [pt(2.0), pt(3.3), pt(5.6), pt(6.3)], [0.22, 1.1, 1.1, 0.25], 8, [g2, g, g, g2], { cap: 1 });
    for (let k = 0; k < 4; k++) { const a = k * 1.5708 + 0.785, cx = Math.cos(a), cz = Math.sin(a); beam(b, [x + cx * 1.05, -1, z + cz * 1.05], [x + cx * 0.95, 3.25, z + cz * 0.95], 0.07, hx('#8f989d')); }
  }
  function barn(vr, lod) {
    const b = new Buf(), con = sf(hx('#9c9e9d'), 'conc'), steel = hx('#7d8e99'), roofc = sf(hx(vr ? '#8c9aa1' : '#5f7f96'), 'metal'), panel = sf(hx('#d9d2bc'), 'metal');
    if (vr === 0) {
      const hd = 4, hz = 6, yw = 3.7, yr = 5.1;
      if (lod) box(b, -hd, -1, -hz, hd, yw, hz, panel, { nb: 1, nt: 1 });
      else { box(b, -hd, -1, -hz, hd, 1.0, hz, con, { nb: 1, nt: 1 }); box(b, -hd, 1.0, -hz, hd, yw, hz, panel, { nb: 1, nt: 1 }); }
      for (const s of [1, -1]) b.tri([-s * hd, yw, s * hz], [s * hd, yw, s * hz], [0, yr, s * hz], panel);
      gableRoof(b, hd, yw, yr, 0.5, hz + 0.4, roofc, { strips: lod ? 1 : 8, alt: 0.9, thin: lod });
      pan(b, 'x', 1, hd + 0.06, -2.2, 1.0, 0.05, 3.1, hx('#8a4a3a'));                                                      // 미닫이 큰 문
      if (!lod) { pan(b, 'x', 1, hd + 0.04, -2.4, 2.9, 3.1, 3.25, hx('#5b6166')); pan(b, 'x', 1, hd + 0.1, -0.64, -0.56, 0.05, 3.1, hx('#6e3a2d')); win(b, 'x', 1, hd, 2.6, 4.4, 1.7, 2.7, sf(hx('#6f8ca6'), 'glass'), hx('#f4f4f0'), 0.08);
        for (const s of [1, -1]) win(b, 'z', s, s * hz, -1, 1, 1.9, 2.8, sf(hx('#6f8ca6'), 'glass'), hx('#f4f4f0'), 0.08); }
      silo(b, 2.2, hz + 1.9, lod);
      b.move(0, -1.2);
    } else {
      const hd = 5, hz = 8, yw = 3.4, yr = 5.0;
      for (const s of [1, -1]) for (let i = 0; i < 5; i++) { const z = -hz + 0.12 + i * (2 * hz - 0.24) / 4; if (!lod || i % 4 === 0) beam(b, [s * hd, -1, z], [s * hd, yw, z], 0.12, steel, lod ? 3 : 4); }
      box(b, -hd, -1, -hz, -hd + 0.2, 1.3, hz, con, { nb: 1 });                                                               // 낮은 벽(뒤·옆)
      for (const s of [1, -1]) { if (lod) pan(b, 'z', s, s * hz, -hd, hd, -1, 1.3, con); else box(b, -hd, -1, s * hz - (s > 0 ? 0.2 : 0), hd, 1.3, s * hz + (s > 0 ? 0 : 0.2), con, { nb: 1 }); }
      if (!lod) { box(b, hd - 0.15, -1, -hz, hd, 0.55, hz, con, { nb: 1 }); b.quad([-hd, 0.02, hz], [hd, 0.02, hz], [hd, 0.02, -hz], [-hd, 0.02, -hz], hx('#8a7a58')); }   // 깔짚 바닥
      gableRoof(b, hd, yw, yr - 0.25, 0.9, hz + 0.6, roofc, { strips: lod ? 1 : 6, alt: 1.22, thin: lod });                    // 채광판이 섞인 지붕
      for (const s of [1, -1]) b.tri([-s * hd, yw, s * hz], [s * hd, yw, s * hz], [0, yr - 0.25, s * hz], panel);
      box(b, -0.8, yr - 0.5, -hz + 0.6, 0.8, yr + (lod ? 0.4 : 0.15), hz - 0.6, { side: hx('#4b555b'), top: roofc }, { nb: 1, nt: !lod });   // 용마루 환기창
      if (!lod) gableRoof(b, 0.8, yr + 0.15, yr + 0.5, 0.35, hz - 0.3, roofc, { thin: 1 });
      const wrap = hx('#f1f3f2');                                                                                            // 곤포 사일리지(흰 건초 더미)
      if (!lod) for (const [z, y] of [[hz + 1.5, 0.62], [hz + 2.85, 0.62]]) tube(b, [[1.6, y, z], [2.9, y, z]], [0.66, 0.66], 14, wrap, { cap: 1, cap0: 1, capc: mul(wrap, 0.92) });
      b.move(0, -1.4);
    }
    return b;
  }

  /* --- 5. 알프스 샬레: 돌로 쌓은 1층, 짙은 나무 2층, 넓고 낮은 박공지붕(박공이 길을 본다), 발코니와 덧문. 변형 1 은 눈 지붕 --- */
  function chalet(vr, lod) {
    const b = new Buf(), snow = vr === 1, stone = sf(hx('#a39e93'), 'stone'), stone2 = sf(hx('#8f8a80'), 'stone'), wood = sf(hx('#7a5436'), 'plank'), wood2 = hx('#553a27'), roofc = sf(hx('#5a4f46'), 'shingle'), sn = hx('#f4f8fc'), sn2 = hx('#d5e2ee'), glass = sf(hx('#64809a'), 'glass'), fr = hx('#efe6d2'), sh = hx(snow ? '#8f2f2a' : '#2f6b45');
    const hz = 4.5, x0 = -4.2, x1 = 3.6, y1 = 2.6, yw = 4.9, yr = 6.75;
    box(b, x0, -1, -hz, x1, y1, hz, { side: stone, front: stone, back: stone2 }, { nb: 1, nt: 1 });
    box(b, x0 - 0.06, y1, -hz - 0.06, x1 + 0.06, yw, hz + 0.06, { side: wood, bottom: wood2 }, { nt: 1 });
    for (const [x, s] of [[x1 + 0.06, 1], [x0 - 0.06, -1]]) b.tri([x, yw, s * (hz + 0.06)], [x, yw, -s * (hz + 0.06)], [x, yr, 0], wood);   // 박공 벽
    const m = b.mark(); gableRoof(b, hz + 0.06, yw, yr, 1.25, 5.3, snow && lod ? sn : roofc, { t: 0.2, edge: wood2, under: sf(hx('#a58560'), 'plank'), thin: lod });
    if (snow && !lod) { const k = (yr - yw) / (hz + 0.06), e = hz + 1.05; for (const s of [1, -1]) slab(b, [[s * e, yr + 0.5 - k * e, s * 5.1], [s * e, yr + 0.5 - k * e, -s * 5.1], [0, yr + 0.56, -s * 5.1], [0, yr + 0.56, s * 5.1]], 0.3, sn, sn2, sn2); }
    b.xf(m, M4(0.2, 0, 0, 0, Math.PI / 2, 0));
    if (lod) box(b, x1, y1 - 0.16, -hz - 0.3, x1 + 1.3, y1 + 0.95, hz + 0.3, { side: wood, top: snow ? sn : wood2, bottom: wood2 }, { nk: 1 });   // 발코니
    else {
      box(b, x1, y1 - 0.16, -hz - 0.3, x1 + 1.3, y1, hz + 0.3, { side: wood2, top: wood }, { nk: 1 });
      box(b, x1 + 1.22, y1, -hz - 0.3, x1 + 1.3, y1 + 0.95, hz + 0.3, { side: wood, top: snow ? sn : wood2 }, { nb: 1 });
      for (const s of [1, -1]) box(b, x1, y1, s * (hz + 0.3) - (s > 0 ? 0.08 : 0), x1 + 1.22, y1 + 0.95, s * (hz + 0.3) + (s > 0 ? 0 : 0.08), wood, { nb: 1, nf: 1 });
      box(b, x1 + 1.3, y1 + 0.62, -hz, x1 + 1.52, y1 + 0.86, hz, snow ? { side: wood2, top: sn } : { side: sf(hx('#3f8a3f'), 'flow'), top: sf(hx('#d83a4a'), 'flow'), front: sf(hx('#c4343f'), 'flow') });   // 꽃 상자(겨울에는 눈)
      for (const z of [-3.6, 0, 3.6]) beam(b, [x1 + 0.02, y1 - 1.0, z], [x1 + 1.15, y1 - 0.14, z], 0.08, wood2);
    }
    const W = (ax, s, d, u0, u1, a, c, shut) => { if (lod) return pan(b, ax, s, d + s * 0.05, u0, u1, a, c, glass); win(b, ax, s, d, u0, u1, a, c, glass, fr, 0.09); if (shut) { pan(b, ax, s, d + s * 0.05, u0 - 0.46, u0 - 0.03, a, c, sh); pan(b, ax, s, d + s * 0.05, u1 + 0.03, u1 + 0.46, a, c, sh); } };
    W('x', 1, x1 + 0.06, -3.1, -2.0, 3.25, 4.45, 1); W('x', 1, x1 + 0.06, 2.0, 3.1, 3.25, 4.45, 1); W('x', 1, x1 + 0.06, -0.5, 0.5, y1 + 0.02, 4.6, 0);
    W('x', 1, x1, 1.6, 3.0, 1.0, 2.1, 1); if (!lod) W('x', 1, x1 + 0.06, -0.45, 0.45, 5.2, 5.95, 0);
    pan(b, 'x', 1, x1 + 0.06, -2.9, -1.8, 0.02, 2.15, wood2); if (!lod) pan(b, 'x', 1, x1 + 0.03, -3.02, -1.68, 0.02, 2.27, hx('#c9c2b2'));   // 현관문 + 돌 문틀
    if (!lod) for (const s of [1, -1]) { W('z', s, s * (hz + 0.06), -2.6, -1.5, 3.3, 4.4, 1); W('z', s, s * (hz + 0.06), 0.6, 1.7, 3.3, 4.4, 1); W('z', s, s * hz, -1.4, -0.2, 1.0, 2.0, 1); }
    box(b, -2.3, 5.2, 1.6, -1.4, 7.5, 2.5, { side: stone, top: snow ? sn : stone2 }, { nb: 1, nt: !lod });                          // 굴뚝
    if (!lod) box(b, -2.42, 7.5, 1.48, -1.28, 7.66, 2.62, snow ? sn : stone2);
    return b.move(0.25, 0);
  }

  /* --- 6. 제주 돌집: 밝은 회색 현무암 막돌 벽, 줄(집줄)을 바둑판처럼 얽어맨 낮고 둥근 지붕, 널문과 창호지 창, 돌담과 정낭.
         변형 0 은 주황 지붕, 변형 1 은 띠(새)로 인 초가 --- */
  function jejuhouse(vr, lod, rnd) {
    const b = new Buf(), thatch = vr === 1, d0 = sf(hx('#676a6f'), 'stone'), d1 = sf(hx('#898c90'), 'stone'), d2 = hx('#adafb0'), rc = sf(hx(thatch ? '#d2b266' : '#b0603a'), thatch ? 'straw' : 'shingle'), rope = thatch ? hx('#4b3824') : mul(rc, 0.4);
    const wood = hx('#8a6842'), wood2 = hx('#4f3b29'), paper = mul(hx('#f6ecd0'), 1.25), st = () => mix(d0, d2, rnd() < 0.15 ? rnd() * 0.2 : 0.25 + rnd() * 0.75), stTop = () => mix(d1, d2, 0.4 + rnd() * 0.6);
    const hd = 2.4, hz = 3.6, yw = 1.8;
    // 벽: 돌 하나하나가 보이도록 조각마다 밝기를 달리한다
    if (lod) box(b, -hd, -1, -hz, hd, yw, hz, { side: mix(d0, d2, 0.42), front: mix(d0, d2, 0.6), back: mix(d0, d2, 0.5) }, { nb: 1, nt: 1 });
    else { const ys = [-1, 0.62, 1.2, yw]; rubble(b, 'x', 1, hd, -hz, hz, ys, 6, st, rnd); rubble(b, 'z', 1, hz, -hd, hd, ys, 4, st, rnd); rubble(b, 'z', -1, -hz, -hd, hd, ys, 4, st, rnd); rubble(b, 'x', -1, -hd, -hz, hz, [-1, 0.9, yw], 3, st, rnd); }
    // 널문(두 짝)과 창호지 창: 어두운 돌벽에서 밝게 보인다
    pan(b, 'x', 1, hd + 0.04, -0.72, 0.62, 0, 1.62, wood2); pan(b, 'x', 1, hd + 0.08, -0.6, 0.5, 0.02, 1.5, wood);
    if (!lod) pan(b, 'x', 1, hd + 0.1, -0.08, -0.02, 0.02, 1.5, wood2);
    for (const [z0, z1] of [[-2.8, -1.7], [1.55, 2.8]]) {
      if (lod) { pan(b, 'x', 1, hd + 0.05, z0, z1, 0.66, 1.46, paper); continue; }
      win(b, 'x', 1, hd, z0, z1, 0.62, 1.5, paper, wood2, 0.1); pan(b, 'x', 1, hd + 0.1, (z0 + z1) / 2 - 0.035, (z0 + z1) / 2 + 0.035, 0.72, 1.4, wood2);
    }
    if (!lod) win(b, 'x', -1, -hd, 0.7, 1.9, 0.7, 1.45, paper, wood2, 0.1);
    /* 지붕: 모서리가 둥근 사각 고리를 안으로 좁혀 가며 쌓고, 맨 위 고리는 용마루 한 줄로 모인다(둥근 오름 모양).
       긴 변·짧은 변의 점들이 지붕을 넘어가는 줄, 고리가 가로로 두른 줄이 된다. */
    const ex = hd + 0.5, ez = hz + 0.5, H = 1.4, y0 = yw - 0.1, LS = lod ? [0] : [0.8, 0.4, 0, -0.4, -0.8], SS = lod ? [0] : [0.42, -0.42], ring = (u, v) => {
      const d = ex * u, X = ex - d, Z = ez - d, c = 0.95 * (1 - u), y = y0 + H * v, R = [];
      for (const f of LS) R.push([X, y, f * (Z - c)]); R.push([X - 0.3 * c, y, -(Z - 0.3 * c)]);
      for (const f of SS) R.push([f * (X - c), y, -Z]); R.push([-(X - 0.3 * c), y, -(Z - 0.3 * c)]);
      for (const f of LS) R.push([-X, y, -f * (Z - c)]); R.push([-(X - 0.3 * c), y, Z - 0.3 * c]);
      for (const f of SS) R.push([-f * (X - c), y, Z]); R.push([X - 0.3 * c, y, Z - 0.3 * c]);
      return R;
    };
    const R = [[0, 0], [0.2, 0.52], [0.55, 0.88], [1, 1]].map(p => ring(p[0], p[1])), nP = R[0].length, nR = R.length - 1, va = thatch ? 0.13 : 0.05, rcol = k0 => () => mul(rc, k0 + rnd() * va);
    const R0b = R[0].map(p => [p[0] * 0.965, p[1] - 0.27, p[2] * 0.975]);
    if (!lod) loft(b, [R0b, R[0]], [mul(rc, thatch ? 0.62 : 0.7)]);                                         // 두툼한 처마 끝
    fan(b, [0, y0 - 0.3, 0], lod ? R[0] : R0b, mul(rc, 0.42), true);
    const N = loft(b, R, [rcol(0.86), rcol(0.95), rcol(1.02)], { smooth: 1 });
    if (!lod) {
      const up = (j, k) => add(R[j][k], N[j][k], 0.055), seg = (p, q, n) => { const s = mul(nrm(cross(sub(q, p), n)), 0.062); b.quad(add(p, s, 1), add(q, s, 1), add(q, s, -1), add(p, s, -1), rope); };
      const nL = LS.length, nS = SS.length, corner = k => k === nL || k === nL + nS + 1 || k === 2 * nL + nS + 2 || k === nP - 1;
      for (let k = 0; k < nP; k++) if (!corner(k)) for (let j = 0; j < nR; j++) seg(up(j, k), up(j + 1, k), N[j][k]);                // 지붕을 넘어가는 줄
      for (const j of [1, 2]) for (let k = 0; k < nP; k++) seg(up(j, k), up(j, (k + 1) % nP), N[j][k]);                              // 가로로 두른 줄
    }
    // 돌담(밭담처럼 높이가 들쭉날쭉하다). 앞쪽 가운데에 정낭(정주석 둘에 나무 셋을 걸친 대문)
    const wx0 = -3.5, wx1 = 6.0, wz = 5.2, wt = 0.28, tk = 0.72, wl = (xa, za, xb, zb, n, lo, hi) => {
      const al = za === zb, sec = (t, h) => { const x = xa + (xb - xa) * t, z = za + (zb - za) * t; return al ? [[x, -1, z - wt], [x, h, z - wt * tk], [x, h, z + wt * tk], [x, -1, z + wt]] : [[x - wt, -1, z], [x - wt * tk, h, z], [x + wt * tk, h, z], [x + wt, -1, z]]; };
      const dA = al ? [0, 0, -1] : [-1, 0, 0], dB = al ? [0, 0, 1] : [1, 0, 0], dE = al ? [1, 0, 0] : [0, 0, 1], hc = (lo + hi) / 2, end = (S, s) => { const c = st(); b.ot(S[0], S[1], S[2], c, mul(dE, s)); b.ot(S[0], S[2], S[3], c, mul(dE, s)); };
      let S0 = sec(0, hc); end(S0, -1);
      for (let i = 0; i < n; i++) { const S1 = sec((i + 1) / n, i === n - 1 ? hc : lo + rnd() * (hi - lo)), ct = stTop();
        const ca = st(), cb = st(); b.ot(S0[0], S1[0], S1[1], ca, dA); b.ot(S0[0], S1[1], S0[1], mul(ca, 0.9 + rnd() * 0.2), dA); b.ot(S0[3], S1[3], S1[2], cb, dB); b.ot(S0[3], S1[2], S0[2], mul(cb, 0.9 + rnd() * 0.2), dB);
        b.ot(S0[1], S1[1], S1[2], ct, [0, 1, 0]); b.ot(S0[1], S1[2], S0[2], ct, [0, 1, 0]); S0 = S1; }
      end(S0, 1);
    };
    const e = wt * tk;
    if (lod) { wl(wx1, -wz - e, wx1, -1.3, 1, 0.85, 1.0); wl(wx1, 1.3, wx1, wz + e, 1, 0.85, 1.0); wl(wx0, -wz - e, wx0, wz + e, 1, 1.0, 1.1); wl(wx0 - e, -wz, wx1 + e, -wz, 1, 1.0, 1.1); wl(wx0 - e, wz, wx1 + e, wz, 1, 1.0, 1.1); }
    else {
      wl(wx1, -wz - e, wx1, -1.3, 4, 0.72, 1.1); wl(wx1, 1.3, wx1, wz + e, 4, 0.72, 1.1); wl(wx0, -wz - e, wx0, wz + e, 2, 0.9, 1.25); wl(wx0 - e, -wz, wx1 + e, -wz, 6, 0.85, 1.25); wl(wx0 - e, wz, wx1 + e, wz, 6, 0.85, 1.25);
      for (const z of [-1.27, 1.27]) box(b, wx1 - 0.27, -1, z - 0.19, wx1 + 0.27, 1.2, z + 0.19, { side: mix(d1, d2, 0.55), top: d2, z0: mix(d1, d2, 0.2), z1: mix(d1, d2, 0.2) }, { nb: 1 });        // 정주석
      const wd = hx('#9a7850'); beam(b, [wx1, 0.92, -1.2], [wx1, 0.92, 1.2], 0.06, wd); beam(b, [wx1, 0.62, -1.2], [wx1, 0.62, 1.2], 0.06, wd); beam(b, [wx1, 0.32, -1.2], [wx1 + 0.5, 0.03, 1.15], 0.06, wd);   // 정낭: 둘은 걸치고 하나는 내려놓았다
    }
    return b.move(-1.25, 0);
  }
  /* --- 7·8. 아파트·사무실 탑: 창문 그림 한 장(512²)을 같이 쓴다 ---
     위에서부터: 아파트 정면 8층(한 층 24 px, 한 칸 64 px) / 사무실 유리벽 12층(한 층 16 px, 한 칸 32 px) / 민무늬 칸과 동 번호 101~103.
     가로로는 그림 전체가 되풀이되고(wrapS), 세로로는 띠 높이만큼만 있어서 벽을 8층(12층) 이하 띠로 잘라 붙인다. 벽 색은 꼭짓점 색으로 입힌다. */
  const PLAIN = [0.125, 0.09375];
  function cityTex() {
    const c = document.createElement('canvas'); c.width = c.height = 512; const g = c.getContext('2d', { willReadFrequently: true }), r = rng(7723);
    g.fillStyle = '#f3f0e9'; g.fillRect(0, 0, 512, 208);
    const GL = ['#4f6578', '#5b7286', '#465a6c', '#566c80', '#7d93a4', '#93a7b5', '#cdc8ba'];
    for (let row = 0; row < 8; row++) for (let cm = 0; cm < 8; cm++) {
      const x = cm * 64, y = row * 24, pane = (px, w) => { g.fillStyle = GL[Math.floor(r() * r() * GL.length)]; g.fillRect(px, y + 4, w, 12); g.fillStyle = 'rgba(255,255,255,.16)'; g.fillRect(px, y + 4, w, 3);
        const k = r(); if (k < 0.26) { g.fillStyle = ['#ece3cd', '#d8c8a6', '#cfd9de', '#e6d2c0'][Math.floor(k * 15.3)]; g.fillRect(k < 0.13 ? px : px + w * 0.55, y + 5, w * 0.45, 11); } };   // 집마다 다르게: 반쯤 친 커튼
      g.fillStyle = '#e3dfd5'; g.fillRect(x, y + 17, 64, 5); g.fillStyle = '#a8a49a'; g.fillRect(x, y + 22, 64, 2);       // 난간 띠 + 층 사이 그림자
      g.fillStyle = '#fbfbf8'; if (cm % 2 === 0) { g.fillRect(x + 5, y + 3, 54, 14); for (let k = 0; k < 3; k++) pane(x + 6 + k * 17.5, 16.5); }   // 거실 큰 창
      else { g.fillRect(x + 7, y + 3, 22, 14); g.fillRect(x + 37, y + 3, 22, 14); pane(x + 8, 9.5); pane(x + 18.5, 9.5); pane(x + 38, 9.5); pane(x + 48.5, 9.5); }
      if (r() < 0.3) { const ax = x + 5 + Math.floor(r() * 44); g.fillStyle = '#c3c6c4'; g.fillRect(ax, y + 17, 9, 5); g.fillStyle = '#8f9493'; g.fillRect(ax + 1, y + 18, 7, 1); g.fillRect(ax + 1, y + 20, 7, 1); }   // 난간에 건 에어컨 실외기
      g.fillStyle = '#e4e0d7'; g.fillRect(x, y, 2, 24);                                                                     // 세대 사이 기둥
    }
    g.fillStyle = '#4a6884'; g.fillRect(0, 208, 512, 208);
    for (let row = 0; row < 12; row++) for (let cm = 0; cm < 16; cm++) {
      const x = cm * 32, y = 208 + row * 16, gg = g.createLinearGradient(0, y, 0, y + 12); gg.addColorStop(0, '#86abc9'); gg.addColorStop(1, '#5f86a8');
      g.fillStyle = gg; g.fillRect(x + 1, y, 31, 12);
      const k = r(); g.fillStyle = k < 0.22 ? 'rgba(255,255,255,' + (0.1 + r() * 0.2) + ')' : k < 0.5 ? 'rgba(10,30,60,' + (0.08 + r() * 0.16) + ')' : 'rgba(0,0,0,0)'; g.fillRect(x + 1, y, 31, 12);   // 하늘이 비치는 정도가 칸마다 다르다
      g.fillStyle = '#3b5268'; g.fillRect(x, y, 1.5, 16); g.fillStyle = 'rgba(40,60,80,.35)'; g.fillRect(x + 16, y, 1, 12);
    }
    g.fillStyle = '#ffffff'; g.fillRect(0, 416, 512, 96);
    g.fillStyle = '#3a434f'; g.font = '900 66px Arial, "Malgun Gothic", sans-serif'; g.textAlign = 'center'; g.textBaseline = 'middle';
    ['101', '102', '103'].forEach((t, i) => g.fillText(t, 128 * (i + 1) + 64, 468));
    const t = new THREE.CanvasTexture(c); t.colorSpace = THREE.SRGBColorSpace; t.wrapS = THREE.RepeatWrapping; t.anisotropy = 8;
    return t;
  }
  // 창 달린 벽. off 0: 아파트, 1: 사무실. nfl 층을 띠로 잘라 붙인다. grad: 위로 갈수록 밝게(유리에 하늘이 비친다), one: 띠 하나로 늘여 붙인다(lod 1)
  function cface(b, ax, s, d, u0, u1, y0, nfl, fh, tint, off, rnd, grad, one) {
    const per = one ? nfl : off ? 12 : 8, rows = off ? 12 : 8, bw = off ? 3.3 : 4.6, cu = off ? 16 : 8, yy = off ? 208 : 0, rh = off ? 16 : 24, nb = Math.max(1, Math.round((u1 - u0) / bw)), ua = Math.floor(rnd() * cu) / cu, ub = ua + nb / cu;
    for (let f = 0; f < nfl;) {
      const k = Math.min(per, nfl - f), kr = Math.min(k, rows), s0 = Math.floor(rnd() * (rows - kr + 1));
      pan(b, ax, s, d, u0, u1, y0 + f * fh, y0 + (f + k) * fh, grad ? mul(tint, 0.84 + 0.3 * (grad[0] + (f + k / 2) * fh) / grad[1]) : tint, [ua, 1 - (yy + (s0 + kr) * rh) / 512, ub, 1 - (yy + s0 * rh) / 512]); f += k;
    }
  }
  const APT = [{ fl: 20, L: 40, wall: '#efe5cf', acc: '#c46f38', step: 2 }, { fl: 25, L: 32, wall: '#f4f4f0', acc: '#2f6fb0', step: 0 }, { fl: 15, L: 46, wall: '#dfe0dc', acc: '#3f9a6a', step: 3 }];
  function apt(vr, lod, rnd) {
    const A = APT[vr], b = new Buf(true, PLAIN), wall = hx(A.wall), acc = hx(A.acc), fh = 2.9, y0 = lod ? -1 : 1.4, f0 = lod ? fh + 2.4 / A.fl : fh, hd = 6, hz = A.L / 2, roof = hx('#a9aaa6'), dark = mul(wall, 0.6), core = mix(wall, acc, 0.62);
    const zs = A.step ? hz - 9.2 : hz, Htop = y => 1.4 + y * fh;
    if (!lod) box(b, -hd, -1, -hz, hd, y0, hz, dark, { nb: 1, nt: 1 });                                                       // 1층(필로티)
    const sec = (z0, z1, nfl, zc, g0, g1) => {
      const H = Htop(nfl);
      if (zc !== null && !lod) { cface(b, 'x', 1, hd, z0, zc - 1.3, y0, nfl, f0, wall, 0, rnd); pan(b, 'x', 1, hd, zc - 1.3, zc + 1.3, y0, H - 5.3, core); pan(b, 'x', 1, hd, zc - 1.3, zc + 1.3, H - 5.3, H - 3.35, core, [0.25 * (vr + 1), 0, 0.25 * (vr + 2), 0.1875]); pan(b, 'x', 1, hd, zc - 1.3, zc + 1.3, H - 3.35, H, core);
        cface(b, 'x', 1, hd, zc + 1.3, z1, y0, nfl, f0, wall, 0, rnd); }   // 가운데 계단실 세로 띠(위쪽에 동 번호)
      else cface(b, 'x', 1, hd, z0, z1, y0, nfl, f0, wall, 0, rnd);
      if (lod) pan(b, 'x', -1, -hd, z0, z1, y0, H, mul(wall, 0.92)); else cface(b, 'x', -1, -hd, z0, z1, y0, nfl, f0, wall, 0, rnd);
      if (lod) b.quad([-hd, H, z1], [hd, H, z1], [hd, H, z0], [-hd, H, z0], roof);
      else box(b, -hd - 0.25, H, z0 - (g0 ? 0.25 : 0), hd + 0.25, H + 1.3, z1 + (g1 ? 0.25 : 0), { side: acc, top: roof, bottom: dark });   // 옥상 난간 띠(포인트 색)
      return H;
    };
    // 옆벽: 큰 동 번호 + 포인트 색 세로 띠. 겹쳐 붙이지 않고 나눠 칠한다.
    const gable = (s, z, H) => {
      if (lod) pan(b, 'z', s, z, -hd, 2.4, y0, H, wall);
      else { pan(b, 'z', s, z, -hd, 2.4, y0, H - 9.3, wall); pan(b, 'z', s, z, -hd, 2.4, H - 9.3, H - 3, wall, [0.25 * (vr + 1), 0, 0.25 * (vr + 2), 0.1875]); pan(b, 'z', s, z, -hd, 2.4, H - 3, H, wall); }
      pan(b, 'z', s, z, 2.4, 4.4, y0, H, acc); pan(b, 'z', s, z, 4.4, hd, y0, H, wall);
    };
    const H1 = sec(-hz, zs, A.fl, (zs - hz) / 2, 1, !A.step); gable(-1, -hz, H1);
    if (A.step) { const H2 = sec(zs, hz, A.fl - A.step, null, 0, 1); gable(1, hz, H2); pan(b, 'z', 1, zs, -hd, hd, H2, H1, wall); } else gable(1, hz, H1);
    if (!lod) {                                                                                                               // 옥상: 승강기 기계실 + 물탱크
      const zc = (zs - hz) / 2;
      box(b, -2.2, H1 + 1.3, zc - 2.6, 1.6, H1 + 4.6, zc + 2.6, { side: wall, top: roof }, { nb: 1 });
      box(b, -2, H1 + 1.3, zc + 6, 1, H1 + 3.1, zc + 9.5, { side: hx('#d8c98c'), top: hx('#c4b678') }, { nb: 1 });
      if (A.step) box(b, -2.2, Htop(A.fl - A.step) + 1.3, hz - 6.6, 1.6, Htop(A.fl - A.step) + 4.2, hz - 2.4, { side: wall, top: roof }, { nb: 1 });
      else box(b, -2, H1 + 1.3, zc - 10, 1, H1 + 3.1, zc - 6.5, { side: hx('#d8c98c'), top: hx('#c4b678') }, { nb: 1 });
    }
    return b;
  }
  function office(vr, lod, rnd) {
    const b = new Buf(true, PLAIN), fh = 3.9, tint = hx(['#f2f6fb', '#d6f0ec', '#f3e4cf'][vr]), frame = hx(['#e3e6e8', '#d2d9dd', '#4b5058'][vr]), stone = hx('#8d9094'), roof = hx('#6d7176'), red = hx('#e2483a');
    const tow = (hw, hz, y, nfl, H, one, f1) => { const g = [y, H], fh = f1 || 3.9;
      cface(b, 'x', 1, hw, -hz, hz, y, nfl, fh, tint, 1, rnd, g, one); cface(b, 'x', -1, -hw, -hz, hz, y, nfl, fh, tint, 1, rnd, g, one); cface(b, 'z', 1, hz, -hw, hw, y, nfl, fh, tint, 1, rnd, g, one); cface(b, 'z', -1, -hz, -hw, hw, y, nfl, fh, tint, 1, rnd, g, one);
      return y + nfl * fh; };
    const fins = (hw, hz, y0, y1, w) => { for (const sx of [1, -1]) for (const sz of [1, -1]) box(b, sx * hw - (sx > 0 ? w * 0.4 : w * 0.6), y0, sz * hz - (sz > 0 ? w * 0.4 : w * 0.6), sx * hw + (sx > 0 ? w * 0.6 : w * 0.4), y1, sz * hz + (sz > 0 ? w * 0.6 : w * 0.4), frame, { nb: 1 }); };   // 모서리 기둥
    if (vr === 0) {                                              // 반듯한 탑 + 기단 + 옥상 틀
      const H = 7.8 + 20 * fh;
      if (lod) { tow(11, 11, -1, 22, H, 0, (H + 1) / 22); box(b, -11.4, H - 0.2, -11.4, 11.4, H + 2.2, 11.4, { side: frame, top: roof }, { nb: 1 }); }
      else {
        box(b, -13.5, -1, -13.5, 13.5, 7.8, 13.5, { side: stone, top: roof }, { nb: 1 }); tow(11, 11, 7.8, 20, H);
        fins(11, 11, 7.8, H + 2.2, 1.3); box(b, -11.4, H, -11.4, 11.4, H + 2.2, 11.4, { side: frame, top: roof }, { nb: 1 });
        box(b, -5, H + 2.2, -6, 4, H + 5.4, 3, { side: stone, top: roof }, { nb: 1 }); beam(b, [2, H + 5.4, 1], [2, H + 12.5, 1], 0.22, frame); box(b, 1.7, H + 12.5, 0.7, 2.3, H + 13.2, 1.3, red);
      }
    } else if (vr === 1) {                                       // 위로 갈수록 좁아지는 계단식 탑 + 첨탑
      const ya = lod ? -1 : 1.2, H = 1.2 + 27 * fh, h1 = tow(13, 13, ya, 14, H, lod, lod ? fh + 2.2 / 14 : fh), h2 = tow(10, 10, h1, 8, H, lod), h3 = tow(6.5, 6.5, h2, 5, H, lod);
      for (const [hw, y] of [[13, h1], [10, h2], [6.5, h3]]) { if (lod) b.quad([-hw, y, hw], [hw, y, hw], [hw, y, -hw], [-hw, y, -hw], roof); else box(b, -hw - 0.4, y - 0.5, -hw - 0.4, hw + 0.4, y + 0.7, hw + 0.4, { side: frame, top: roof, bottom: stone }); }
      if (!lod) box(b, -13.6, -1, -13.6, 13.6, 1.2, 13.6, stone, { nb: 1, nt: 1 });
      if (lod) tube(b, [[0, h3, 0], [0, h3 + 12, 0]], [0.9, 0.12], 3, frame, { flat: 1 }); else tube(b, [[0, h3 + 0.7, 0], [0, h3 + 9, 0], [0, h3 + 12, 0]], [0.9, 0.25, 0.12], 4, frame, { seg: [frame, red], flat: 1 });
    } else {                                                     // 넓은 판 모양: 옆벽은 돌에 세로 유리 띠, 앞뒤는 유리와 세로 날개
      const hw = 9, hz = 19, H = 1.2 + 16 * fh, g = [1.2, H], ya = lod ? -1 : 1.2;
      const f1 = (H - ya) / 16; cface(b, 'x', 1, hw, -hz, hz, ya, 16, f1, tint, 1, rnd, g, lod); cface(b, 'x', -1, -hw, -hz, hz, ya, 16, f1, tint, 1, rnd, g, lod);
      box(b, -hw - 0.5, H, -hz - 1.6, hw + 0.5, H + 1.6, hz + 1.6, { side: frame, top: roof, bottom: frame });
      const endc = hx('#8d9299'), ew = 3.3;                                                     // 양 끝 벽: 밝은 돌 + 가운데 세로 유리 띠(창 두 칸). 겹쳐 붙이지 않고 나눠서 칠한다
      for (const s of [1, -1]) { const zo = s * (hz + 1.6);
        box(b, -hw - 0.5, -1, s > 0 ? hz : zo, hw + 0.5, H, s > 0 ? zo : -hz, endc, { nb: 1, nt: 1, n0: s < 0, n1: s > 0 });
        pan(b, 'z', s, zo, -hw - 0.5, -ew, -1, H, endc); pan(b, 'z', s, zo, ew, hw + 0.5, -1, H, endc); if (!lod) pan(b, 'z', s, zo, -ew, ew, -1, ya, stone);
        cface(b, 'z', s, zo, -ew, ew, ya, 16, f1, tint, 1, rnd, g, lod); }
      if (!lod) {
        box(b, -hw, -1, -hz, hw, 1.2, hz, stone, { nb: 1, nt: 1, n0: 1, n1: 1 });
        for (const sx of [1, -1]) for (const z of [-11.4, -3.8, 3.8, 11.4]) box(b, sx > 0 ? hw : -hw - 0.6, 1.2, z - 0.25, sx > 0 ? hw + 0.6 : -hw, H, z + 0.25, frame, { nb: 1, nt: 1, nk: sx > 0, nf: sx < 0 });
        box(b, -4, H + 1.6, -8, 3, H + 4.4, 2, { side: stone, top: roof }, { nb: 1 });
      }
    }
    return b;
  }

  /* --- 9. N서울타워(남산): 콘크리트 기둥 + 여러 층 전망대 + 빨강·하양 철탑. 실제(236 m)의 절반쯤인 120 m 로 만든다 --- */
  function ntower(vr, lod) {
    const b = new Buf(), n = lod ? 8 : 16, con = hx('#dcd8cd'), con2 = hx('#b7b4aa'), gl = hx('#3d556c'), gl2 = hx('#57728a'), white = hx('#f3f3ef'), red = hx('#d8412f'), steel = hx('#9aa1a7'), roof = hx('#8f9498'), plaza = hx('#8497a6');
    const rib = k => k % 2 ? con : mul(con, 0.9), G = c => k => k % 2 ? c : mul(c, 1.18);                 // 기둥의 세로 골, 유리창 칸
    // [반지름, 높이, 그 위 띠의 색]
    const PF = lod ? [[14, -1, plaza], [14.6, 5.6, roof], [9.2, 5.6, gl2], [9.8, 10.6, roof], [4.3, 10.6, con], [3.4, 54, con2], [7.2, 57.4, gl], [8.8, 60.5, white], [9.4, 63.7, gl], [8.6, 67.2, roof], [3.2, 68.6, con], [3.4, 72.2, steel], [1.8, 74]]
      : [[14, -1, G(plaza)], [14, 4.4, white], [14.6, 4.4, white], [14.6, 5.6, roof], [9.2, 5.6, G(gl2)], [9.2, 9.6, white], [9.8, 9.6, white], [9.8, 10.6, roof], [4.3, 10.6, rib], [3.4, 54, con2],
        [7.2, 57, white], [7.2, 57.8, con2], [8.3, 57.8, G(gl)], [8.3, 60, white], [9.0, 60, white], [9.0, 60.9, roof], [8.6, 60.9, G(gl2)], [8.6, 63.2, white], [9.4, 63.2, white], [9.4, 64.2, roof], [8.2, 64.2, G(gl)], [8.2, 66.4, white], [8.7, 66.4, white], [8.7, 67.2, roof],
        [6.0, 68.6, roof], [3.2, 68.6, con], [3.2, 71.5, white], [3.6, 71.5, white], [3.6, 72.2, roof], [1.8, 72.2, steel], [1.8, 74]];
    loft(b, PF.map(p => circ(n, p[0], p[1], Math.PI / n)), PF.map(p => p[2]));
    const ns = lod ? 4 : 8, pts = [], rad = [], seg = [];                                                  // 철탑: 빨강·하양 띠
    for (let i = 0; i <= ns; i++) { const t = i / ns; pts.push([0, 74 + 39 * t, 0]); rad.push(2.3 - 1.6 * t); if (i < ns) seg.push((lod ? i : i >> 0) % 2 ? white : red); }
    tube(b, pts, rad, 4, red, { seg, flat: 1, rot: 0.7854, cap0: 1 });
    tube(b, [[0, 113, 0], [0, 117, 0], [0, 120, 0]], [0.5, 0.3, 0.12], 4, white, { seg: [white, red], flat: 1, cap: 1, rot: 0.7854 });
    if (!lod) { for (const [y, w] of [[74, 2.6], [86.2, 2.2], [98.4, 1.7], [113, 1.0]]) box(b, -w, y, -w, w, y + 0.4, w, { side: steel, top: mul(steel, 1.15), bottom: mul(steel, 0.7) });   // 철탑 중간 발판
      for (const sx of [1, -1]) for (const sz of [1, -1]) beam(b, [sx * 1.75, 74.4, sz * 1.75], [sx * 0.6, 113, sz * 0.6], 0.16, white); }
    return b;
  }

  /* --- 10. 팔각정(북악): 돌 기단과 계단 3단·소맷돌, 주춧돌 위 붉은 기둥 여덟과 난간, 처마가 들린 2층 팔각 기와지붕, 처마 밑 단청 띠(붉은 창방·금빛 띠·초록 파랑 공포) --- */
  // 팔각 고리 16점(모서리·변 가운데 번갈아, 한 변이 +X 를 본다). 모서리는 lf 만큼 들리고 ot 만큼 뻗는다. n8 이면 모서리 8점만
  const octR = (R, y, lf, ot, n8) => { const P = []; for (let i = 0; i < 16; i++) { const cor = i % 2 === 0; if (n8 && !cor) continue; const a = (i - 1) * 0.392699, r = cor ? R + (ot || 0) : R * 0.92388; P.push([Math.cos(a) * r, y + (cor ? lf || 0 : 0), -Math.sin(a) * r]); } return P; };
  function octRoof(b, R0, y0, R1, y1, P, lod, o) {
    const t = 0.26, E = octR(R0, y0, o.lift, o.out, lod), M = octR(R0 * 0.56 + R1 * 0.44, y0 + (y1 - y0) * 0.3, o.lift * 0.2, o.out * 0.15, lod), T = octR(R1, y1, 0, 0, lod), face = k => (lod ? k : k >> 1) % 2;
    loft(b, [E, M, T], [k => mul(mix(P.tile, P.tile2, 0.3), face(k) ? 1 : 0.92), k => mul(P.tile, face(k) ? 1 : 0.92)]);
    const Eb = E.map(p => [p[0], p[1] - t, p[2]]);
    if (!lod) loft(b, [Eb, E], [P.eave || P.tile2]);                                                     // 처마 끝
    loft(b, [octR(o.rin, y0 - (lod ? 0 : t), 0, 0, lod), lod ? E : Eb], [P.soffit]);                     // 처마 밑(단청 서까래)
    if (!lod) for (let k = 0; k < 16; k += 2) tube(b, [add(T[k], [0, 1, 0], 0.03), add(M[k], [0, 1, 0], 0.1), add(E[k], [0, 1, 0], 0.1)], [0.14, 0.14, 0.12], 3, P.ridge, { flat: 1, rot: 0.52 });   // 추녀마루
  }
  function pavilion(vr, lod) {
    // 처마 밑(기둥 위 띠·서까래·창호)은 늘 그늘이라 1 보다 밝게 잡는다
    const b = new Buf(), P = { tile: sf(hx('#444a52'), 'tile'), tile2: sf(hx('#697079'), 'tile'), eave: hx('#7b8087'), ridge: hx('#2a2e33'), soffit: sf(mul(hx('#3f9d8c'), 1.6), 'raft'), red: mul(hx('#b83a2b'), 1.35), red2: mul(hx('#a8342a'), 1.8), green: mul(hx('#2fa086'), 2.0), blue: mul(hx('#2f6cc0'), 2.0), gold: mul(hx('#e6bd4e'), 1.8),
      stone: sf(hx('#b9b4a8'), 'stone'), stone2: sf(hx('#d2cdc1'), 'conc'), cream: sf([1.95, 1.62, 1.22], 'lat'), wood: mul(hx('#7a4630'), 1.5), jar: sf(hx('#8d8b84'), 'conc') };
    const O = (R, y) => octR(R, y, 0, 0, true), col = (R, y0, y1, r, s) => { for (const p of O(R, 0)) tube(b, [[p[0], y0, p[2]], [p[0], y1, p[2]]], [r * 1.06, r], s, P.red); };
    const dan = k => k % 2 ? P.blue : P.green;                                                            // 공포 띠: 면마다 초록·파랑이 번갈아 온다
    // 기둥 위: 붉은 창방 → 금빛 띠 → 위로 벌어지는 단청 공포 띠. R 은 창방 바깥 반지름, y0 은 창방 밑, y1 은 처마 밑. 공포 띠 위 끝의 반지름을 돌려준다
    const bands = (R, y0, y1) => { const h = y1 - y0, Rt = R + 0.45;
      if (lod) loft(b, [O(R, y0), O(R, y0 + h * 0.4), O(Rt, y1)], [P.red2, dan]);
      else loft(b, [O(R - 0.55, y0), O(R, y0), O(R, y0 + h * 0.36), O(R + 0.07, y0 + h * 0.36), O(R + 0.07, y0 + h * 0.48), O(Rt, y1)], [P.red2, P.red2, P.gold, P.gold, dan]);
      return lod ? Rt : R + 0.07; };
    if (lod) { loft(b, [O(7.7, -1), O(7.4, 1.1)], [P.stone]); fan(b, [0, 1.1, 0], O(7.4, 1.1), P.stone2); }
    else {
      loft(b, [O(8.0, -1), O(8.0, 0.5), O(7.2, 0.5), O(7.2, 1.1)], [P.stone, P.stone2, P.stone]); fan(b, [0, 1.1, 0], O(7.2, 1.1), P.stone2);      // 기단 2단
      for (const [x0, x1, y] of [[6.5, 7.2, 0.83], [7.2, 7.85, 0.56], [7.85, 8.5, 0.29]]) box(b, x0, -1, -1.7, x1, y, 1.7, { side: P.stone, top: P.stone2 }, { nb: 1, nk: 1 });   // 계단 3단
      for (const s of [1, -1]) { const z0 = s > 0 ? 1.7 : -2.05, z1 = z0 + 0.35;                                                                    // 소맷돌(계단 옆 비스듬한 돌)
        hexa(b, [[6.5, -1, z0], [8.5, -1, z0], [8.5, 0.42, z0], [6.5, 1.22, z0], [6.5, -1, z1], [8.5, -1, z1], [8.5, 0.42, z1], [6.5, 1.22, z1]], { side: P.stone, top: P.stone2 }, { nb: 1, nk: 1 }); }
      for (const p of O(5.6, 0)) tube(b, [[p[0], 1.1, p[2]], [p[0], 1.34, p[2]]], [0.5, 0.44], 4, P.stone, { cap: 1, capc: P.stone2, flat: 1, rot: 0.7854 });   // 주춧돌
    }
    col(5.6, lod ? 1.1 : 1.34, 4.0, 0.31, lod ? 3 : 6);                                                   // 1층 기둥
    loft(b, lod ? [O(4.1, 1.1), O(4.1, 3.9)] : [O(4.1, 1.1), O(4.1, 1.85), O(4.1, 3.9)], lod ? [P.cream] : [P.wood, k => k % 2 ? P.cream : mul(P.cream, 0.9)]);   // 안쪽 벽(창호)
    const doors = (R, y0, y1, n) => { const C = O(R + 0.035, 0), e = 0.075, W = [0.36, 0.17, 0.1];      // 창호 문틀: 면마다 문짝 n 장, 아래는 궁판, 위에 가로대
      for (let k = 0; k < 8; k++) { const p = C[k], q = C[(k + 1) % 8], L = Math.hypot(q[0] - p[0], q[2] - p[2]), at = (d, y) => [p[0] + (q[0] - p[0]) * d / L, y, p[2] + (q[2] - p[2]) * d / L], w = k % 2 ? W : mul(W, 0.9), F = (a, c, u, v) => { const m = cross(sub(at(c, u), at(a, u)), sub(at(a, v), at(a, u))), o = m[0] * p[0] + m[2] * p[2] > 0; o ? b.quad(at(a, u), at(c, u), at(c, v), at(a, v), w) : b.quad(at(c, u), at(a, u), at(a, v), at(c, v), w); };
        for (let i = 0; i <= n; i++) { const d = i / n * L; F(Math.max(0, d - e), Math.min(L, d + e), y0, y1); } F(0, L, y1 - 0.16, y1); F(0, L, y0 + (y1 - y0) * 0.62, y0 + (y1 - y0) * 0.62 + 0.09); F(0, L, y0, y0 + 0.1); } };
    if (!lod) { doors(4.1, 1.85, 3.9, 4); doors(3.7, 6.75, 8.0, 3); }
    if (!lod) { const C = O(5.6, 0);                                                                      // 1층 난간: 계단 쪽(+X) 한 칸만 비운다
      for (let k = 1; k < 8; k++) { const p = C[k], q = C[(k + 1) % 8], P4 = [[p[0], 1.1, p[2]], [q[0], 1.1, q[2]], [q[0], 1.72, q[2]], [p[0], 1.72, p[2]]];
        b.quad(P4[0], P4[1], P4[2], P4[3], P.wood); b.quad(P4[3], P4[2], P4[1], P4[0], mul(P.wood, 0.8)); beam(b, [p[0], 1.86, p[2]], [q[0], 1.86, q[2]], 0.075, P.red); } }
    const r1 = bands(5.75, 3.85, 4.65);
    octRoof(b, 7.5, 4.65, 3.75, 6.5, P, lod, { lift: 0.55, out: 0.35, rin: r1 });
    loft(b, lod ? [O(3.7, 6.0), O(3.7, 8.0)] : [O(3.7, 6.0), O(3.7, 6.75), O(3.7, 8.0)], lod ? [P.cream] : [P.wood, k => k % 2 ? P.cream : mul(P.cream, 0.9)]);
    if (!lod) { col(4.3, 6.0, 8.0, 0.22, 5); loft(b, [O(4.95, 5.9), O(4.95, 6.52), O(5.03, 6.52), O(5.03, 6.74), O(4.9, 6.74)], [P.wood, P.red, P.red, P.red]); }
    else { loft(b, [O(4.95, 5.9), O(4.95, 6.74)], [P.wood]); loft(b, [O(5.6, 1.1), O(5.6, 1.8)], [k => k ? P.wood : P.stone2]); }                 // 멀리서: 난간은 띠 하나씩   // 2층 기둥 + 난간(널 + 붉은 두겁대)
    const r2 = bands(4.45, 7.85, 8.55);
    octRoof(b, 6.4, 8.55, 0.55, 11.5, P, lod, { lift: 0.6, out: 0.4, rin: r2 });
    if (lod) tube(b, [[0, 11.4, 0], [0, 12.2, 0], [0, 13, 0]], [0.6, 0.6, 0.05], 4, P.jar, { flat: 1 });
    else tube(b, [[0, 11.35, 0], [0, 11.9, 0], [0, 12.4, 0], [0, 12.75, 0], [0, 13, 0]], [0.62, 0.78, 0.42, 0.24, 0.04], 8, [P.tile2, P.jar, P.jar, P.jar, P.jar]);   // 절병통
    return b;
  }
  /* --- 11. 돌하르방: 구멍 숭숭한 밝은 회색 현무암. 버섯갓 같은 둥근 벙거지, 테 두른 퉁방울눈, 넓적한 주먹코, 꾹 다문 입, 긴 귀,
          으쓱한 어깨에서 내려온 굵은 팔과 배 위에 위아래로 얹은 두 손. 두 단 받침까지 2.6 m --- */
  function dolhareubang(vr, lod, rnd) {
    const b = new Buf(), n = lod ? 6 : 10, g0 = hx('#666a6e'), g1 = hx('#8b8e90'), g2 = hx('#adb0b0'), dk = hx('#4b4e53'), sc = () => mix(g0, g2, 0.42 + rnd() * 0.3), shade = () => mix(dk, g0, 0.45 + rnd() * 0.3);
    if (lod) box(b, -0.6, -0.6, -0.6, 0.6, 0.32, 0.6, { side: mix(g0, g1, 0.6), top: g1 }, { nb: 1 });
    else { box(b, -0.6, -0.6, -0.6, 0.6, 0.2, 0.6, { side: g1, top: mix(g1, g2, 0.6), z0: mix(g0, g1, 0.7), z1: mix(g0, g1, 0.7) }, { nb: 1 }); box(b, -0.5, 0.2, -0.5, 0.5, 0.32, 0.5, { side: mix(g1, g2, 0.3), top: mix(g1, g2, 0.4) }, { nb: 1 }); }
    // [옆(Z)으로 본 반지름, 높이, 그 위 띠의 색(없으면 돌 색)]. 앞뒤(X)로는 0.86 배로 납작하다
    const PF = lod ? [[0.42, 0.32], [0.5, 0.85], [0.46, 1.3], [0.34, 1.45, shade], [0.43, 1.66], [0.44, 1.92], [0.4, 2.12, shade], [0.57, 2.15], [0.45, 2.3], [0.3, 2.53], [0.12, 2.6]]
      : [[0.42, 0.32], [0.48, 0.6], [0.5, 0.88], [0.49, 1.14], [0.46, 1.3], [0.39, 1.4, shade], [0.34, 1.45, shade], [0.38, 1.52], [0.43, 1.67], [0.45, 1.87], [0.43, 2.03], [0.4, 2.12, shade], [0.57, 2.14], [0.57, 2.2], [0.46, 2.27], [0.42, 2.4], [0.31, 2.52], [0.15, 2.59]];
    const R = PF.map(p => circ(n, p[0] * 0.86, p[1], Math.PI / n, p[0]));
    loft(b, R, PF.map(p => p[2] || sc), { smooth: 1 }); fan(b, [0, 2.6, 0], R[R.length - 1], g1);
    const rad = y => { for (let i = 1; i < PF.length; i++) if (y <= PF[i][1]) { const a = PF[i - 1], c = PF[i]; return a[0] + (c[0] - a[0]) * (y - a[1]) / (c[1] - a[1]); } return 0.1; };
    const sp = (deg, y, off) => { const a = deg * 0.0174533, r = rad(y); return [(r * 0.86 + off) * Math.cos(a), y, (r + off) * Math.sin(a)]; };   // 몸 겉의 한 점(+X 에서 Z 쪽으로 deg 도), off 만큼 밖으로
    // 주먹코: 눈 사이에서 내려와 아래가 넓다
    hexa(b, [[0.24, 1.62, -0.15], [0.5, 1.62, -0.15], [0.41, 1.97, -0.06], [0.24, 1.97, -0.06], [0.24, 1.62, 0.15], [0.5, 1.62, 0.15], [0.41, 1.97, 0.06], [0.24, 1.97, 0.06]], { side: g1, front: g2, top: g2, bottom: dk }, { nk: 1 });
    for (const s of [1, -1]) {
      const eye = sp(s * 29, 1.9, 0);                                                                                                           // 퉁방울눈: 어두운 테 + 불거진 눈알
      if (lod) { const m = b.mark(); fan(b, [0.07, 0, 0], circ(4, 0.1, 0, 0, 0.13).map(p => [0, p[2], p[0]]), g2); b.xf(m, M4(eye[0] * 0.95, eye[1], eye[2] * 0.95, 0, -s * 0.5, 0)); }
      else {
        let m = b.mark(); fan(b, [0.035, 0, 0], circ(8, 0.135, 0, 0, 0.118).map(p => [0, p[2], p[0]]), dk); b.xf(m, M4(eye[0], eye[1], eye[2], 0, -s * 0.52, 0));
        blob(b, { c: [eye[0] * 0.99, eye[1], eye[2] * 0.99], r: [0.085, 0.082, 0.098], d: 0, rnd, fcol: () => g2 });
        blob(b, { c: [-0.02, 1.83, s * rad(1.83) * 0.99], r: [0.08, 0.18, 0.065], d: 0, rnd, flat: 0.4, fcol: fn => fn[1] < -0.3 ? shade() : g1 });               // 긴 귀
      }
      // 팔: 어깨에서 옆구리로 내려와 팔꿈치에서 꺾여 배로. 오른손(+Z)은 위(가슴 아래), 왼손은 그 아래
      const hy = s > 0 ? 1.13 : 0.84, ey = s > 0 ? 0.93 : 0.76, hand = sp(s * 7, hy, 0.03);
      if (lod) tube(b, [sp(s * 84, 1.3, -0.03), sp(s * 66, ey, -0.02), sp(s * 12, hy, 0.0)], [0.12, 0.115, 0.1], 3, [g1, mix(g0, g1, 0.7), g2], { rot: 0.5 });
      else {
        tube(b, [sp(s * 86, 1.34, -0.07), sp(s * 82, 1.12, -0.035), sp(s * 66, ey, -0.03), sp(s * 38, (ey + hy) / 2 - 0.02, -0.02), sp(s * 14, hy, 0)], [0.105, 0.13, 0.125, 0.115, 0.105], 5, [mix(g1, g2, 0.4), g1, mix(g0, g1, 0.6), g1, mix(g1, g2, 0.5)], { cap0: 1 });
        blob(b, { c: hand, r: [0.075, 0.105, 0.16], d: 0, rnd, fcol: fn => fn[1] < -0.4 ? mix(g0, g1, 0.5) : mix(g1, g2, 0.75) });                            // 손
      }
    }
    if (!lod) box(b, 0.2, 1.535, -0.16, 0.34, 1.578, 0.16, dk, { nk: 1 });                                                                         // 다문 입
    return b;
  }
  /* --- 12. 한강 다리 한 경간(Z 로 60 m). 상판 너비 22 m, 윗면 y = 14, 교각은 y = -6 까지. 이어 놓아도 겹치는 면이 없게 교각은 경간 안쪽에 둔다.
         변형 0: 교각(z = ±20) 사이 40 m 에 상판 위 아치, 변형 1: 교각(z = ±15) 위에서 깊어지는 강상판 거더 --- */
  function bridge(vr, lod) {
    const b = new Buf(), con = sf(hx('#c6c8c4'), 'conc'), con2 = sf(hx('#a5a7a3'), 'conc'), steel = hx(vr ? '#3f808c' : '#56707a'), arc = hx('#d95f38'), dk = 14, hw = 11, L = 30, un = c => tg([c[0] * 1.5, c[1] * 0.95, c[2] * 2.1], c);      // un: 아래를 보는 면은 풀빛을 되받아 초록으로 물든다 → 미리 반대색을 얹어 콘크리트로 보이게
    box(b, -hw, dk - 0.8, -L, hw, dk, L, { side: con, top: hx('#5f6369'), bottom: un(con2) }, { n0: 1, n1: 1 });                    // 상판
    for (const s of [1, -1]) {                                                                                                  // 연석 + 난간
      if (!lod) box(b, s > 0 ? hw - 0.5 : -hw, dk, -L, s > 0 ? hw : -hw + 0.5, dk + 0.45, L, con, { nb: 1, n0: 1, n1: 1 });
      if (!lod) box(b, s * (hw - 0.25) - 0.05, dk + 0.45, -L, s * (hw - 0.25) + 0.05, dk + 1.15, L, hx('#8f979c'), { nb: 1, n0: 1, n1: 1 });
      else pan(b, 'x', s, s * hw, -L, L, dk, dk + 1.1, hx('#a9aeae'));                                                         // 멀리서: 연석·난간을 판 한 장으로
    }
    const pier = (z, yt) => { const ring = (y, x, t) => [[x, y, z], [x - 1.3, y, z - t], [-x + 1.3, y, z - t], [-x, y, z], [-x + 1.3, y, z + t], [x - 1.3, y, z + t]];
      loft(b, lod ? [ring(-6, 7.5, 1.3), ring(yt, 7.5, 1.3)] : [ring(-6, 7.5, 1.3), ring(yt - 1.3, 7.5, 1.3), ring(yt, 8.8, 1.7)], [con, con2]); };
    if (vr === 0) {
      for (const z of [-20, 20]) pier(z, 11.4);
      for (const s of [1, -1]) {
        box(b, s * 9 - 0.8, 11.4, -L, s * 9 + 0.8, dk - 0.8, L, { side: steel, bottom: un(steel) }, { nt: 1, n0: 1, n1: 1, nk: lod && s > 0, nf: lod && s < 0 });   // 거더
        const N = 8, y = z => dk + 9.2 * (1 - z * z / 400), x = s * 9.6;                                                        // 아치: 포물선
        for (let i = 0; i < N; i++) { const z0 = -20 + 40 * i / N, z1 = z0 + 40 / N, a = y(z0), c = y(z1);
          if (lod) { const A = [x, a - 0.5, z0], B = [x, c - 0.5, z1], C = [x, c + 0.5, z1], E = [x, a + 0.5, z0]; b.tri2(A, B, C, arc); b.tri2(A, C, E, arc); continue; }   // 멀리서: 두께 없는 띠(양면)
          hexa(b, [[x - 0.42, a - 0.5, z0], [x + 0.42, a - 0.5, z0], [x + 0.42, a + 0.5, z0], [x - 0.42, a + 0.5, z0], [x - 0.42, c - 0.5, z1], [x + 0.42, c - 0.5, z1], [x + 0.42, c + 0.5, z1], [x - 0.42, c + 0.5, z1]], { side: arc, top: mul(arc, 1.12), bottom: mul(arc, 0.7) }, { n0: 1, n1: 1 });
          if (i > 0) beam(b, [x, dk + 0.4, z0], [x, a - 0.4, z0], 0.1, mul(arc, 0.9)); }                                // 수직재
      }
      if (!lod) for (const z of [-10, 0, 10]) { const yy = dk + 9.2 * (1 - z * z / 400); box(b, -9.2, yy - 0.22, z - 0.22, 9.2, yy + 0.22, z + 0.22, mul(arc, 0.85), { nf: 1, nk: 1 }); }   // 아치 사이 가로재
    } else {
      for (const z of [-15, 15]) pier(z, 9.9);
      const Z = lod ? [-30, -15, 0, 15, 30] : [-30, -22.5, -15, -7.5, 0, 7.5, 15, 22.5, 30], yb = z => 11.7 - 1.8 * Math.pow((1 - Math.cos(Math.PI * z / 15)) / 2, 1.3);
      for (const s of [1, -1]) for (let i = 0; i < Z.length - 1; i++) {
        const z0 = Z[i], z1 = Z[i + 1], a = yb(z0), c = yb(z1), xo = s * 9.8, xi = s * 8.0, yt = dk - 0.8;
        b.oq([xo, a, z0], [xo, c, z1], [xo, yt, z1], [xo, yt, z0], steel, [s, 0, 0]); b.oq([xo, a, z0], [xo, c, z1], [xi, c, z1], [xi, a, z0], un(mul(steel, 0.8)), [0, -1, 0]);
        if (!lod) b.oq([xi, a, z0], [xi, c, z1], [xi, yt, z1], [xi, yt, z0], mul(steel, 0.8), [-s, 0, 0]);
      }
    }
    if (!lod) for (const s of [1, -1]) for (const z of [-15, 15]) {                                                             // 가로등
      const x = s * (hw - 0.3), lc = hx('#7d858b'); beam(b, [x, dk + 0.4, z], [x, dk + 8.6, z], 0.13, lc); beam(b, [x, dk + 8.6, z], [x - s * 2.4, dk + 9.1, z], 0.11, lc);
    }
    return b;
  }

  /* --- 13. 송전탑 38 m: 격자 철탑을 가는 세모 대롱과 얇은 띠로. 팔 세 단은 Z 방향으로 뻗는다(길에서 볼 때 넓게 보인다) --- */
  function pylon(vr, lod) {
    const b = new Buf(), st = hx('#a3acb2'), st2 = hx('#868f95'), ins = hx('#4a3f38'), hw = y => y < 24 ? 3.6 - 2.6 * (y + 1) / 25 : 1.0 - 0.3 * (y - 24) / 12;
    const C = (y, sx, sz) => [sx * hw(y), y, sz * hw(y)];
    const rb = (p, q, w, n, c) => { const s = mul(nrm(cross(sub(q, p), n)), w / 2); b.tri2(add(p, s, 1), add(q, s, 1), add(q, s, -1), c || st2); b.tri2(add(p, s, 1), add(q, s, -1), add(p, s, -1), c || st2); };   // 면 안에 누운 띠(양면)
    const ARM = [[24.6, 8.6], [29.6, 7.4], [34.4, 6.2]];
    if (lod) {
      for (const sx of [1, -1]) for (const sz of [1, -1]) { const n = nrm([sx, 0, sz]); rb(C(-1, sx, sz), C(24, sx, sz), 0.42, n, st); rb(C(24, sx, sz), C(38, sx * 0.2, sz * 0.2), 0.34, n, st); }
      for (const [y0, y1] of [[-1, 11], [11, 24]]) { rb([0, y0, -hw(y0)], [0, y1, hw(y1)], 0.3, [1, 0, 0]); rb([0, y0, hw(y0)], [0, y1, -hw(y1)], 0.3, [1, 0, 0]); }
      for (const [ya, La] of ARM) for (const s of [1, -1]) b.tri2([0, ya + 1.4, s * 0.5], [0, ya - 0.1, s * 0.5], [0, ya, s * La], st);
      return b;
    }
    for (const sx of [1, -1]) for (const sz of [1, -1]) { beam(b, C(-1, sx, sz), C(24, sx, sz), 0.17, st); beam(b, C(24, sx, sz), C(36, sx, sz), 0.13, st); }
    for (const [ax, s] of [['x', 1], ['x', -1], ['z', 1], ['z', -1]]) {
      const A = y => ax === 'x' ? C(y, s, -1) : C(y, -1, s), B = y => ax === 'x' ? C(y, s, 1) : C(y, 1, s), n = ax === 'x' ? [1, 0, 0] : [0, 0, 1];
      for (const [y0, y1] of [[-1, 11], [11, 24]]) { rb(A(y0), B(y1), 0.2, n); rb(B(y0), A(y1), 0.2, n); rb(A(y1), B(y1), 0.2, n); }
      rb(A(24), B(30), 0.15, n); rb(B(30), A(36), 0.15, n);
    }
    for (const [ya, La] of ARM) for (const s of [1, -1]) { const tip = [0, ya, s * La];
      beam(b, [0, ya + 1.5, s * hw(ya) * 0.6], tip, 0.11, st); beam(b, [0, ya - 0.1, s * hw(ya)], tip, 0.11, st);
      rb(add(tip, [0, 0, -s], 0.3), add(tip, [0, -1.7, -s * 0.3], 1), 0.22, [1, 0, 0], ins); }                                       // 애자
    for (const sx of [1, -1]) for (const sz of [1, -1]) b.tri2(C(36, sx, sz), C(36, sx === sz ? -sx : sx, sx === sz ? sz : -sz), [0, 38.2, 0], st2);
    return b;
  }

  /* --- 14. 시골 교회: 붉은 벽돌, 앞에 종탑과 뾰족지붕, 흰 십자가. 종탑이 길을 본다 --- */
  function church(vr, lod) {
    const b = new Buf(), br = sf(hx('#a84a31'), 'brick'), br2 = sf(hx('#93402b'), 'brick'), trim = hx('#e4ddcc'), roofc = sf(hx('#4a5059'), 'shingle'), gl = sf(hx('#5a7fa6'), 'glass'), white = hx('#f6f6f2'), door = hx('#5a3a26');
    const hz = 3.7, xa = -7.6, xb = 3.6, yw = 5.2, yr = 8.3, tx0 = 3.0, tx1 = 6.4, tz = 1.75, th = 11.4;
    box(b, xa, lod ? -1 : 0.55, -hz, xb, yw, hz, br, { nb: 1, nt: 1 });
    if (!lod) box(b, xa - 0.1, -1, -hz - 0.1, xb + 0.1, 0.55, hz + 0.1, { side: trim, top: trim }, { nb: 1 });
    for (const [x, s] of [[xb, 1], [xa, -1]]) b.tri([x, yw, s * hz], [x, yw, -s * hz], [x, yr, 0], br);
    const m = b.mark(); gableRoof(b, hz, yw, yr, 0.5, (xb - xa) / 2 + 0.4, roofc, { thin: lod }); b.xf(m, M4((xa + xb) / 2, 0, 0, 0, Math.PI / 2, 0));
    box(b, tx0, -1, -tz, tx1, th, tz, { side: br2, front: br2 }, { nb: 1, nt: 1 });                                                  // 종탑
    const e = tz + 0.3, cx = (tx0 + tx1) / 2, hw = (tx1 - tx0) / 2 + 0.3, ap = [cx, 17, 0], Q = [[cx + hw, th, e], [cx + hw, th, -e], [cx - hw, th, -e], [cx - hw, th, e]];
    for (let k = 0; k < 4; k++) b.tri(Q[k], Q[(k + 1) % 4], ap, mul(roofc, k % 2 ? 0.9 : 1.05));                                     // 뾰족지붕
    b.quad(Q[3], Q[2], Q[1], Q[0], mul(roofc, 0.6));
    if (lod) { b.tri2([cx, 17, -0.13], [cx, 17, 0.13], [cx, 18.9, 0.13], white); b.tri2([cx, 17, -0.13], [cx, 18.9, 0.13], [cx, 18.9, -0.13], white); b.tri2([cx, 18.0, -0.62], [cx, 18.0, 0.62], [cx, 18.3, 0.62], white); b.tri2([cx, 18.0, -0.62], [cx, 18.3, 0.62], [cx, 18.3, -0.62], white); return b; }
    box(b, cx - 0.11, 16.6, -0.11, cx + 0.11, 18.9, 0.11, white, { nb: 1 }); box(b, cx - 0.1, 18.0, -0.62, cx + 0.1, 18.25, 0.62, white);   // 십자가
    box(b, tx0 - 0.12, 8.5, -tz - 0.12, tx1 + 0.12, 8.85, tz + 0.12, trim);                                                          // 종탑 돌 띠
    const arch = (ax, s, d, u0, u1, y0, y1, col) => { pan(b, ax, s, d + s * 0.05, u0, u1, y0, y1, col); const um = (u0 + u1) / 2, h = (u1 - u0) * 0.6, T = u => ax === 'x' ? [d + s * 0.05, u === um ? y1 + h : y1, u] : [u, u === um ? y1 + h : y1, d + s * 0.05];
      b.oq(T(u0), T(u1), T(um), T(um), col, ax === 'x' ? [s, 0, 0] : [0, 0, s]); };                                                   // 뾰족 아치 창·문
    arch('x', 1, tx1, -0.75, 0.75, 0.0, 2.5, door); pan(b, 'x', 1, tx1 + 0.03, -0.95, 0.95, 0, 2.6, trim);
    const rc = [tx1 + 0.05, 6.4, 0]; for (let k = 0; k < 8; k++) { const a0 = k * 0.7854, a1 = a0 + 0.7854; b.tri(rc, [rc[0], rc[1] + Math.sin(a0) * 0.85, -Math.cos(a0) * 0.85], [rc[0], rc[1] + Math.sin(a1) * 0.85, -Math.cos(a1) * 0.85], k % 2 ? hx('#e3c66a') : hx('#7fb0d6')); }   // 둥근 창
    for (const [ax, s, d] of [['x', 1, tx1], ['z', 1, tz], ['z', -1, -tz]]) arch(ax, s, d, ax === 'x' ? -0.55 : cx - 0.55, ax === 'x' ? 0.55 : cx + 0.55, 9.3, 10.4, hx('#2a2422'));     // 종루 창
    for (const s of [1, -1]) for (let i = 0; i < 4; i++) { const x = xa + 1.4 + i * 2.35; arch('z', s, s * hz, x, x + 0.9, 1.7, 3.6, gl); }                                              // 옆 창
    box(b, tx1, -1, -1.3, tx1 + 1.0, 0.0, 1.3, { side: trim, top: trim }, { nb: 1, nk: 1 });                                          // 계단
    return b.move(0.6, 0);
  }

  /* --- 15. 일주문: 돌 주춧돌 위의 굵은 붉은 기둥 둘, 붉은 창방과 초록·파랑·빨강 단청 공포 띠, 금테 두른 현판, 처마 양 끝이 들린 무거운 맞배 기와지붕.
          옆길(X 방향)이 문 아래로 지난다. 지붕 밑은 늘 그늘이라 단청 색은 1 보다 밝게 잡는다 --- */
  function gate(vr, lod) {
    const b = new Buf(), P = HAN(), red = mul(hx('#b5382a'), 1.3), red2 = mul(hx('#a8342a'), 1.7), green = mul(hx('#2fa086'), 1.9), blue = mul(hx('#2f6cc0'), 1.9), navy = mul(hx('#1b2646'), 1.4), gold = mul(hx('#e6bd4e'), 1.8), sof = sf(mul(hx('#3f9d8c'), 1.5), 'raft');
    const ex = 2.35, ez = 3.45, ye = 4.45, yr = 6.05, t = 0.22, L = 0.44;
    for (const z of [-2.1, 2.1]) { tube(b, [[0, -1, z], [0, 3.6, z]], [0.36, 0.32], lod ? 4 : 8, red); if (!lod) tube(b, [[0, -1, z], [0, 0.34, z]], [0.6, 0.5], 6, P.stone, { cap: 1, capc: P.stone2, rot: 0.5236 }); }   // 기둥과 주춧돌
    const BK = [blue, green, red2, green, red2, green, blue], nk = lod ? 3 : 7, bx = y => y >= ye ? 0.95 : lod ? 0.4 : 0.42;                       // 공포(단청) 띠: 위로 벌어지는 사다리꼴을 Z 로 나눠 번갈아 칠한다
    const y0 = lod ? 3.4 : 3.92;
    for (let i = 0; i < nk; i++) { const z0 = -3.1 + 6.2 * i / nk, z1 = z0 + 6.2 / nk, c = lod ? [green, red2, green][i] : BK[i];
      for (const s of [1, -1]) b.oq([s * bx(y0), y0, z0], [s * bx(y0), y0, z1], [s * bx(ye), ye, z1], [s * bx(ye), ye, z0], c, [s, 0, 0]); }
    for (const s of [1, -1]) b.oq([-bx(y0), y0, s * 3.1], [bx(y0), y0, s * 3.1], [bx(ye), ye, s * 3.1], [-bx(ye), ye, s * 3.1], red2, [0, 0, s]);
    if (lod) b.quad([-bx(y0), y0, -3.1], [bx(y0), y0, -3.1], [bx(y0), y0, 3.1], [-bx(y0), y0, 3.1], red);
    else { box(b, -0.26, 3.25, -3.0, 0.26, 3.72, 3.0, red); box(b, -0.36, 3.72, -3.06, 0.36, 3.92, 3.06, { side: gold, bottom: red2 }, { nt: 1 }); }   // 창방 + 평방(금빛 띠)
    for (const s of [1, -1]) {                                                                                                          // 현판: 금테 + 짙은 바탕 + 금 글씨 세 자, 위가 앞으로 숙었다
      const m = b.mark(); pan(b, 'x', s, 0, -1.15, 1.15, -0.45, 0.45, gold); pan(b, 'x', s, s * 0.03, -1.04, 1.04, -0.34, 0.34, navy);
      if (!lod) for (const z of [-0.66, 0, 0.66]) pan(b, 'x', s, s * 0.06, z - 0.2, z + 0.2, -0.2, 0.2, gold);
      b.xf(m, M4(s * 0.72, 3.7, 0, 0, 0, -s * 0.3));
    }
    // 지붕: X 로 휘어 내려오고(안으로 오목), Z 양 끝으로 갈수록 처마가 들린다
    const xs = lod ? [ex, 0] : [ex, ex * 0.48, 0], ys = lod ? [ye, yr] : [ye, ye + (yr - ye) * 0.36, yr], zs = (lod ? [-1, 0, 1] : [-1, -0.55, 0, 0.55, 1]).map(f => f * ez), lf = [L, L * 0.45, L * 0.2];
    const T = (i, j, s) => [s * xs[i], ys[i] + lf[lod && i ? 2 : i] * Math.pow(Math.abs(zs[j]) / ez, 2), zs[j]], U = (i, j, s) => { const p = T(i, j, s); return [p[0], p[1] - t, p[2]]; };
    for (const s of [1, -1]) for (let j = 0; j < zs.length - 1; j++) {
      for (let i = 0; i < xs.length - 1; i++) { b.oq(T(i, j, s), T(i, j + 1, s), T(i + 1, j + 1, s), T(i + 1, j, s), i ? P.tile : mix(P.tile, P.tile2, 0.35), [0, 1, 0]); b.oq(U(i, j, s), U(i, j + 1, s), U(i + 1, j + 1, s), U(i + 1, j, s), sof, [0, -1, 0]); }
      if (!lod) b.oq(U(0, j, s), U(0, j + 1, s), T(0, j + 1, s), T(0, j, s), P.eave, [s, 0, 0]);                                         // 처마 끝(막새)
    }
    if (!lod) for (const s of [1, -1]) for (const j of [0, zs.length - 1]) {
      for (let i = 0; i < xs.length - 1; i++) b.oq(U(i, j, s), U(i + 1, j, s), T(i + 1, j, s), T(i, j, s), P.tile2, [0, 0, zs[j]]);
      tube(b, [0, 1, 2].map(i => add(T(2 - i, j, s), [0, 1, 0], 0.07)).map(p => [p[0], p[1], p[2] * 0.975]), [0.12, 0.11, 0.1], 3, P.ridge, { flat: 1, rot: 0.52 });   // 내림마루
    }
    for (const s of [1, -1]) b.tri2([-1.5, ye - 0.05, s * 3.14], [1.5, ye - 0.05, s * 3.14], [0, yr - 0.4, s * 3.14], hx('#8f3327'));             // 풍판
    const S = (lod ? [-1, 1] : [-1, -0.55, 0, 0.55, 1]).map(f => [f * (ez - 0.12), 0.18 * f * f * (lod ? 0.6 : 1)]), rw = 0.2, rb = yr - 0.25, rt = yr + 0.34;   // 용마루: 양 끝으로 갈수록 두툼하게 휘어 오른다
    for (let i = 0; i < S.length - 1; i++) { const a = S[i], c = S[i + 1];
      hexa(b, [[-rw, rb, a[0]], [rw, rb, a[0]], [rw, rt + a[1], a[0]], [-rw, rt + a[1], a[0]], [-rw, rb, c[0]], [rw, rb, c[0]], [rw, rt + c[1], c[0]], [-rw, rt + c[1], c[0]]], { side: P.ridge, top: P.eave, z0: P.lime, z1: P.lime }, { nb: 1, n0: i > 0, n1: i < S.length - 2 }); }
    return b;
  }
  /* --- 16. 방파제 빨간 등대: 콘크리트 방파제 머리 위의 낮은 등대, 바다 쪽(뒤·옆)에 테트라포드 더미 --- */
  function tetrapod(b, x, y, z, s, rnd, lod) {
    const c = mul(hx('#a2a5a3'), 0.85 + rnd() * 0.3), m = b.mark();
    if (lod) { const V = [[0, 1.2, 0], [1.13, -0.4, 0], [-0.57, -0.4, 0.98], [-0.57, -0.4, -0.98]]; for (const f of [[0, 2, 1], [0, 3, 2], [0, 1, 3], [1, 2, 3]]) b.tri(V[f[0]], V[f[1]], V[f[2]], c); }
    else for (const d of [[0, 1, 0], [0.943, -0.333, 0], [-0.471, -0.333, 0.816], [-0.471, -0.333, -0.816]]) tube(b, [mul(d, 0.12), mul(d, 1.3)], [0.44, 0.3], 3, c, { cap: 1, flat: 1, capc: mul(c, 1.1) });
    b.xf(m, M4(x, y, z, rnd() * 6.28, rnd() * 6.28, rnd() * 6.28, s));
  }
  function lighthouse2(vr, lod, rnd) {
    const b = new Buf(), con = sf(hx('#bcbdb8'), 'conc'), con2 = sf(hx('#d2d3ce'), 'conc'), red = hx('#d8362c'), red2 = hx('#b82a22'), glass = hx('#cfeaf2'), white = hx('#f4f4f0'), n = lod ? 6 : 8;
    box(b, -4.6, -3, -4.6, 4.6, 1.2, 4.6, { side: con, top: con2 }, { nb: 1 });
    if (!lod) box(b, -4.6, 1.2, -4.6, -4.2, 1.9, 4.6, { side: con, top: con2 }, { nb: 1 });                                         // 파도막이 턱
    const PF = lod ? [[1.9, 1.2, con2], [1.5, 1.8, red], [1.12, 7.6, red2], [1.7, 7.9, glass], [0.85, 7.9, glass], [0.85, 9.0, red], [1.05, 9.1, red], [0.12, 10.1]]
      : [[2.0, 1.2, con2], [2.0, 1.75, con2], [1.55, 1.75, red], [1.4, 3.9, white], [1.3, 5.3, red], [1.15, 7.55, red2], [1.75, 7.6, red2], [1.75, 7.85, con2], [0.85, 7.85, k => k % 2 ? glass : mul(glass, 0.8)], [0.85, 9.0, red2], [1.08, 9.0, red], [1.08, 9.15, red], [0.14, 10.1, red2], [0.07, 10.6]];
    loft(b, PF.map(p => circ(n, p[0], p[1], Math.PI / n)), PF.map(p => p[2])); fan(b, [0, PF[PF.length - 1][1], 0], circ(n, PF[PF.length - 1][0], PF[PF.length - 1][1], Math.PI / n), red2);
    if (!lod) {
      for (let k = 0; k < 8; k++) { const a = k * 0.7854, x = Math.cos(a) * 1.66, z = Math.sin(a) * 1.66; beam(b, [x, 7.85, z], [x, 8.75, z], 0.04, white); }   // 난간
      loft(b, [circ(8, 1.7, 8.66, 0), circ(8, 1.7, 8.78, 0)], [white]);
      pan(b, 'x', 1, 1.62, -0.4, 0.4, 1.75, 3.5, hx('#4a3a30')); pan(b, 'x', 1, 1.46, -0.22, 0.22, 5.6, 6.3, hx('#33475a'));          // 문·창
    }
    const nt = lod ? 6 : 7;                                                                                                          // 테트라포드: 뒤(-X)와 양옆에 쌓는다
    for (let i = 0; i < nt; i++) { const a = 1.75 + 2.8 * (i + 0.5) / nt + (rnd() - 0.5) * 0.2, up = i % 3 === 1, d = (up ? 5.6 : 6.6) + rnd() * 0.5; tetrapod(b, Math.cos(a) * d, up ? 1.0 : -0.1 + rnd() * 0.3, Math.sin(a) * d * 0.95, 1.05, rnd, lod); }
    return b.move(1.6, 0.1);
  }

  /* --- 종류 표 --- */
  const D = (variants, size, o) => Object.assign({ unit: 'm', variants, lods: 2, shadow: true, rot: false, size }, o);
  // size: 변형들을 다 담는 크기 [x 너비, y 높이(땅 위), z 길이]. vsize: 변형마다의 크기(높이가 많이 다른 것만)
  const INFO = {
    hanok: D(3, [11.7, 5.7, 11.8]), farmhouse: D(3, [8.3, 7.5, 11.5], { vsize: [[7.4, 4.9, 9.5], [7.8, 7.4, 9], [8.3, 4.7, 11.4]] }), greenhouse: D(2, [6.1, 3.1, 20.2]), barn: D(2, [11.8, 6.4, 20.1]),
    chalet: D(2, [10.7, 7.7, 11.7]), jejuhouse: D(2, [10.4, 3.2, 11]),
    apt: D(3, [12.5, 78.6, 46.5], { vsize: [[12.5, 64, 40.5], [12.5, 78.5, 32.5], [12.5, 49.5, 46.5]] }), office: D(3, [27.3, 118.6, 41.2], { vsize: [[27, 99, 27], [27.2, 118.5, 27.2], [19.2, 68, 41.2]] }),
    ntower: D(1, [28.7, 120, 28.7]), pavilion: D(1, [16, 13, 15]), dolhareubang: D(1, [1.2, 2.6, 1.2]), bridge: D(2, [22, 23.8, 60], { len: 60 }),
    pylon: D(1, [7.5, 38.2, 17.2]), church: D(1, [15.4, 18.9, 8.4]), gate: D(1, [4.8, 6.6, 7]), lighthouse2: D(1, [12.8, 10.6, 14.1])
  };
  const BUILD = { hanok, farmhouse, greenhouse, barn, chalet, jejuhouse, apt, office, ntower, pavilion, dolhareubang, bridge, pylon, church, gate, lighthouse2 };
  /* --- 겉면 무늬 ---
     그림 한 장(4×3칸)에 기와·강판·돌·널·회벽·짚·콘크리트·너와·벽돌·서까래·유리창을 그려 두고, 물체의 실제 좌표(m)와 면의 방향으로 읽어 색에 곱한다(칸마다 평균이 1 이라 멀리서는 색이 그대로다).
     벽: 가로 = 벽을 따라, 세로 = 높이. 지붕: 가로 = 용마루를 따라, 세로 = 비탈 아래쪽으로 */
  function surfTex() {
    const px = typeof T3 !== 'undefined' && T3.mobile ? 128 : 256, c = document.createElement('canvas'); c.width = 4 * px; c.height = 3 * px; const g = c.getContext('2d', { willReadFrequently: true }), r = rng(5231), Z = 100; g.fillStyle = '#808080'; g.fillRect(0, 0, c.width, c.height);      // 빈 칸도 가운데 밝기(멀리서 이웃 칸과 섞인다)
    const cell = (k, base, fn) => { g.save(); g.setTransform(px / Z, 0, 0, px / Z, (k % 4) * px, Math.floor(k / 4) * px); g.beginPath(); g.rect(0, 0, Z, Z); g.clip(); g.fillStyle = base; g.fillRect(0, 0, Z, Z); fn(); g.restore(); };
    const G = (v, a) => 'rgba(' + v + ',' + v + ',' + v + ',' + a + ')', R = (v, a, x, y, w, h) => { g.fillStyle = G(v, a); g.fillRect(x, y, w, h); }, W = (x, y, w, h, st) => { const q = g.createLinearGradient(x, 0, x + w, 0); st.forEach((s, i) => q.addColorStop(i / (st.length - 1), G(s, 1))); g.fillStyle = q; g.fillRect(x, y, w, h); };
    const wrapY = (y, h, fn) => { fn(y); if (y + h > Z) fn(y - Z); }, blot = (n, lo, hi, a) => { for (let i = 0; i < n; i++) { const x = r() * Z, y = r() * Z, d = lo + r() * (hi - lo), v = r() < 0.5 ? 0 : 255; for (const dx of [-Z, 0, Z]) for (const dy of [-Z, 0, Z]) { if (x + dx < -d || x + dx > Z + d || y + dy < -d || y + dy > Z + d) continue; const q = g.createRadialGradient(x + dx, y + dy, 0, x + dx, y + dy, d); q.addColorStop(0, G(v, a)); q.addColorStop(1, G(v, 0)); g.fillStyle = q; g.fillRect(x + dx - d, y + dy - d, 2 * d, 2 * d); } } };
    cell(0, '#5a5a5a', () => { for (let i = 0; i < 4; i++) { const x = i * 25; W(x, 0, 12, Z, [40, 78, 52]); W(x + 12, 0, 13, Z, [120, 214, 236, 196, 88]);      // 기와: 골(암키와)과 둥근 등(수키와)
      for (let j = 0; j < 4; j++) { const y = j * 25 + (i % 2) * 3; R(0, 0.4, x + 12, y, 13, 2.2); R(255, 0.22, x + 13, y + 2.2, 10, 2); R(0, 0.34, x, y + 11, 12, 2.4); R(r() < 0.5 ? 0 : 255, 0.05 + r() * 0.13, x + 12, y, 13, 25); R(r() < 0.5 ? 0 : 255, 0.05 + r() * 0.1, x, y + 11, 12, 25); } } });
    cell(1, '#808080', () => { blot(9, 10, 34, 0.07); for (let i = 0; i < 4; i++) { const x = i * 25; R(0, 0.34, x, 0, 1.6, Z); R(255, 0.42, x + 1.6, 0, 2.2, Z); R(0, 0.10, x + 3.8, 0, 5, Z); for (let j = 0; j < 7; j++) R(0, 0.05 + r() * 0.07, x + 4 + r() * 19, r() * Z, 0.7 + r() * 1.4, 14 + r() * 50); } R(0, 0.2, 0, 98.4, Z, 1.6); });      // 골강판: 이음매와 빗물 자국
    cell(2, '#4c4c4c', () => { let y = 0; const H = [21, 17, 23, 19, 20]; H.forEach((h, j) => { let x = -r() * 16, f = 0; const x0 = x, L = []; while (x < Z + x0) { let w = 15 + r() * 20; if (Z + x0 - x - w < 10) w = Z + x0 - x; L.push([x, w]); x += w; } for (const [a, w] of L) { const v = 96 + r() * 84, e = 1.1, k = [r() * 2.4, r() * 2.4, r() * 2.4, r() * 2.4]; for (const dx of [0, Z]) { const u = a + dx; if (u > Z) continue; g.fillStyle = G(Math.round(v), 1); g.beginPath(); g.moveTo(u + e + k[0], y + e); g.lineTo(u + w - e - k[1], y + e + k[1] * 0.5); g.lineTo(u + w - e, y + h - e - k[2]); g.lineTo(u + w - e - k[3], y + h - e); g.lineTo(u + e, y + h - e - k[0] * 0.5); g.closePath(); g.fill(); R(255, 0.2, u + e + 2, y + e + 0.6, w - 6, 1.8); R(0, 0.2, u + e + 1, y + h - e - 3, w - 4, 2.2); } } y += h; }); blot(30, 3, 9, 0.12); });      // 돌쌓기
    cell(3, '#828282', () => { for (let j = 0; j < 6; j++) { const y = j * Z / 6, h = Z / 6, v = 104 + r() * 56; g.fillStyle = G(Math.round(v), 1); g.fillRect(0, y, Z, h); for (let i = 0; i < 9; i++) R(r() < 0.6 ? 0 : 255, 0.07 + r() * 0.1, 0, y + 1.6 + r() * (h - 3), Z, 0.35 + r() * 0.7); const e = r() * Z; R(0, 0.55, e, y, 0.9, h); R(0, 0.62, 0, y, Z, 1.3); R(255, 0.2, 0, y + 1.3, Z, 1); } });      // 널: 가로로 댄 판자
    cell(4, '#808080', () => { blot(26, 8, 30, 0.055); for (let i = 0; i < 16; i++) R(0, 0.025 + r() * 0.04, r() * Z, r() * Z * 0.7, 0.6 + r() * 2, 12 + r() * 40); for (let i = 0; i < 260; i++) R(r() < 0.5 ? 0 : 255, 0.06, r() * Z, r() * Z, 0.6, 0.6); });      // 회벽·칠한 벽: 얼룩과 빗물 자국
    cell(5, '#7c7c7c', () => { for (let i = 0; i < 900; i++) { const x = r() * Z, y = r() * Z, l = 9 + r() * 17; wrapY(y, l, v => { R(r() < 0.55 ? 0 : 255, 0.09 + r() * 0.2, x, v, 0.35 + r() * 0.6, l); }); } for (let j = 0; j < 3; j++) R(0, 0.16, 0, j * 33.3, Z, 3); });      // 초가: 비탈을 따라 흐르는 짚
    cell(6, '#808080', () => { blot(20, 6, 22, 0.07); for (const x of [0, 50]) R(0, 0.22, x, 0, 0.8, Z); for (const y of [0, 50]) R(0, 0.22, 0, y, Z, 0.8); for (let i = 0; i < 300; i++) R(r() < 0.5 ? 0 : 255, 0.08, r() * Z, r() * Z, 0.7, 0.7); });      // 콘크리트
    cell(7, '#787878', () => { for (let j = 0; j < 7; j++) { const y = j * Z / 7, h = Z / 7; for (let i = 0; i < 8; i++) { const x = (i + (j % 2) * 0.5) * 12.5, v = 92 + r() * 82; for (const dx of [0, -Z]) { g.fillStyle = G(Math.round(v), 1); g.fillRect(x + dx, y, 12.5, h); R(0, 0.42, x + dx, y, 0.7, h); } } R(0, 0.5, 0, y, Z, 1.6); R(255, 0.14, 0, y + 1.6, Z, 1.4); } });      // 너와
    cell(8, '#b4b4b4', () => { for (let j = 0; j < 12; j++) { const y = j * Z / 12, h = Z / 12; for (let i = 0; i < 6; i++) { const x = (i + (j % 2) * 0.5) * Z / 6, v = 92 + r() * 66; for (const dx of [0, -Z]) { g.fillStyle = G(Math.round(v), 1); g.fillRect(x + dx + 0.55, y + 0.55, Z / 6 - 1.1, h - 1.1); } } } });      // 벽돌
    cell(9, '#3c3c3c', () => { for (let i = 0; i < 4; i++) W(i * 25 + 5, 0, 15, Z, [70, 190, 236, 200, 90]); R(0, 0.35, 0, 0, Z, 3); });      // 처마 밑 서까래
    cell(10, '#5c5c5c', () => { blot(10, 12, 30, 0.12); g.save(); g.translate(50, 50); g.rotate(0.62); for (const [x, w, a] of [[-46, 15, 0.42], [-27, 5, 0.3], [6, 22, 0.5], [34, 4, 0.34]]) { const q = g.createLinearGradient(x, 0, x + w, 0); q.addColorStop(0, G(255, 0)); q.addColorStop(0.25, G(255, a)); q.addColorStop(0.8, G(255, a * 0.8)); q.addColorStop(1, G(255, 0)); g.fillStyle = q; g.fillRect(x, -90, w, 180); } g.restore(); });      // 유리창에 비친 하늘
    cell(11, '#d8d8d8', () => { blot(8, 10, 26, 0.06); for (let i = 0; i < 4; i++) { const x = i * 25 + 11; R(0, 0.12, x + 4.6, 0, 1.6, Z); R(38, 0.92, x, 0, 4.6, Z); } for (const y of [8, 24, 40]) { R(0, 0.12, 0, y + 4.4, Z, 1.5); R(38, 0.92, 0, y, Z, 4.4); } });      // 띠살문: 창호지에 촘촘한 세로 살, 가로 살 세 줄
    // 칸마다 평균을 128 로 맞춘다
    const im = g.getImageData(0, 0, c.width, c.height), d = im.data; for (let k = 0; k < 12; k++) { const x0 = (k % 4) * px, y0 = Math.floor(k / 4) * px; let m = 0; for (let y = 0; y < px; y++) for (let x = 0; x < px; x++) m += d[((y0 + y) * c.width + x0 + x) * 4]; m = 128 * px * px / m; for (let y = 0; y < px; y++) for (let x = 0; x < px; x++) { const o = ((y0 + y) * c.width + x0 + x) * 4; d[o] = d[o + 1] = d[o + 2] = Math.min(255, d[o] * m); } } g.putImageData(im, 0, 0);
    const t = new THREE.CanvasTexture(c); t.flipY = false; t.anisotropy = 8; return t;
  }
  let surfT = null;      // 셰이더가 다시 준비될 때마다(그림자·빛이 바뀔 때) 새로 그리지 않게
  function surfMat() {
    const m = new THREE.MeshLambertMaterial({ vertexColors: true }), ph = () => typeof T3City !== 'undefined' && T3City.on; m.customProgramCacheKey = () => ph() ? 't3surfP' : 't3surf';
    m.onBeforeCompile = sh => {
      if (ph()) return T3City.surf(sh, { value: surfT || (surfT = surfTex()) });      // 촬영한 재질(04c5-city.js)
      sh.uniforms.tSf = { value: surfT || (surfT = surfTex()) };
      sh.vertexShader = 'attribute float aS; varying float vSf; varying vec3 vSp, vSn;\n' + sh.vertexShader.replace('#include <begin_vertex>', '#include <begin_vertex>\n vSf = aS; vSp = position; vSn = normal;');
      sh.fragmentShader = 'varying float vSf; varying vec3 vSp, vSn; uniform sampler2D tSf;\n' + sh.fragmentShader.replace('#include <color_fragment>', `#include <color_fragment>
 { int k = max(0, int(vSf + 0.5) - 1); vec3 a = abs(vSn); bool rf = a.y > 0.34; vec2 h = normalize(sign(vSn.xz + 1e-6) * (a.x > a.z ? vec2(1.0, step(a.x * 0.414, a.z)) : vec2(step(a.z * 0.414, a.x), 1.0)));      // 면이 보는 쪽(45도 단위로 맞춰 이웃한 면의 무늬가 이어진다)
  float m = ${SFM.slice(0, -1).map((v, i) => 'k == ' + i + ' ? ' + v.toFixed(2) + ' : ').join('')}${SFM[SFM.length - 1].toFixed(2)}; vec2 u = vec2(dot(vSp.xz, vec2(h.y, -h.x)), rf ? dot(vSp.xz, h) * 1.15 : -vSp.y) / m, q = vec2(0.25, 1.0 / 3.0), gx = dFdx(u) * q, gy = dFdy(u) * q;
  if (vSf > 0.5 && vSf < 12.5) { float v = textureGrad(tSf, (vec2(float(k % 4), float(k / 4)) + clamp(fract(u), 0.004, 0.996)) * q, gx, gy).r; diffuseColor.rgb *= 1.0 + (v * 1.992 - 1.0) * (rf && a.y > 0.97 && k != 6 && k != 2 && k != 9 ? 0.4 : 1.0); } }`).replace('#include <lights_fragment_end>', '#include <lights_fragment_end>\n reflectedLight.directDiffuse *= min(vec3(1.0), 1.0 / max(vColor, vec3(0.001)));');      // 1 보다 밝은 색(처마 밑)은 그늘에서만 그렇게 밝다. 햇빛을 바로 받으면 보통 흰 벽만큼만
    };
    return m;
  }
  const GEO = {}, MAT = {};
  function geo(kind, variant, lod) {
    const I = INFO[kind]; if (!I) throw new Error('T3Places: 모르는 종류 ' + kind);
    const v = ((variant | 0) % I.variants + I.variants) % I.variants, l = Math.min(Math.max(lod | 0, 0), I.lods - 1), key = kind + '|' + v + '|' + l;
    return GEO[key] || (GEO[key] = finish(BUILD[kind](v, l, rng(hash(kind + '#' + v) + 23))));
  }
  // 재질은 둘뿐이다: 꼭짓점 색만 쓰는 것 하나, 아파트·사무실이 같이 쓰는 창문 그림 붙은 것 하나
  function mat(kind) {
    if (kind === 'apt' || kind === 'office') return MAT.city || (MAT.city = new THREE.MeshLambertMaterial({ vertexColors: true, map: cityTex() }));
    return MAT.std || (MAT.std = surfMat());
  }
  return {
    geo, mat,
    info: kind => INFO[kind] || null,
    kinds: Object.keys(INFO),
    tris: g => (g.index ? g.index.count : g.attributes.position.count) / 3
  };
})();
