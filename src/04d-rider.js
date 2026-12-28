/* ===== 3D 라이더와 로드바이크 (three.js r159, 전부 코드로 만든 모델) =====
   T3Rider.make(opts) → { group, update(o), setColors(c), setMap(tex), setOpt(bits), setOpacity(a), dispose(), reach, tris, meshes, wheels: [뒷바퀴, 앞바퀴] }
   group 원점 = 두 바퀴가 땅에 닿는 점의 가운데. 앞 = -Z, 위 = +Y, 오른쪽 = +X, 단위 m.
   - 모양(꼭짓점·법선)은 lod 별로 한 번만 만들어 모든 라이더가 함께 쓰고, 색만 라이더마다 꼭짓점 색으로 따로 둔다.
     그래서 재질은 lod 마다 3개(몸·광택·머리)뿐이고 색을 바꿔도 재질을 새로 만들지 않는다. 라이더 한 명 = 메시 17개(그리기 호출 17번).
   - 겉면은 「고리를 이어 붙이기」(loft)로 만든다. 색은 꼭짓점이 아니라 면마다 정하고(경계가 또렷하다), 법선은 부드럽게 잇는다.
     팔다리·신발은 오른쪽 것을 만들고 왼쪽은 뒤집어 쓴다(옆줄·다이얼·엄지가 바깥·안쪽에 제대로 온다).
   - 다리·팔은 두 마디 IK: 엉덩이·어깨는 몸에, 발·손은 페달·핸들에 붙어 있고 무릎·팔꿈치 자리를 매 프레임 푼다.
   - update() 는 새 객체를 만들지 않는다(60 fps 로 여러 명을 움직인다).
   - 메시는 모두 색인이 있는 보통 Mesh 다(04c-three.js 의 bake 가 한 덩이로 구울 때 그대로 읽는다).
   - 저지·소매·헬멧(부위 KIT·HKIT)과 다리·엉덩이·팔(ART)은 04d-kit.js 의 그림을 입는다. 나머지 꼭짓점은 그림의 흰 자리를 읽어 꼭짓점 색이 그대로 나온다. 그림이 없으면(고스트) 저지·헬멧 색 한 가지다.
   - 묶은 머리(1)·안장 가방(2)은 userData.opt 가 붙은 메시다: 부품 모델에서는 setOpt 로 켜고 끄고, 한 덩이 모델에서는 셰이더가 감춘다. */
const T3Rider = (() => {
  const PI = Math.PI, D2R = PI / 180, WHEEL_R = 0.34, CRANK = 0.1725;
  // three.min.js 는 defer 로 늦게 온다. 이 파일이 읽힐 때는 THREE 가 아직 없으므로, 처음 make() 할 때 한꺼번에 준비한다
  let core = null;
  const boot = () => {
    // 부위 번호 = 팔레트 칸
    const JERSEY = 0, SHORTS = 1, HELMET = 2, SKIN = 3, FRAME = 4, BLACK = 5, DARK = 6, SILVER = 7, WHITE = 8, ACCENT = 9,
      GLOVE = 10, RED = 11, VENT = 12, HAIR = 13, TRIM = 14, HEM = 15, DECAL = 16, SPOKE = 17, TYRE = 18,
      JSIDE = 19, JLITE = 20, SOCK = 21, SHOE = 22, SHOE2 = 23, SOLE = 24, LENS = 25, STRAP = 26, TAPE = 27, SKIN2 = 28, HELM2 = 29,
      RIM = 30, CHAIN = 31, ROTOR = 32, SCREEN = 33, CLEAT = 34, BOTTLE = 35, SHORT2 = 36, KIT = 37, HKIT = 38, ARM = 39, LEG = 40, SADDLE = 41, BAG = 42, NPART = 50, ART = 43;      // ART 부터 일곱 칸: 그림을 입는 다리·엉덩이·팔(그림이 있으면 흰색, 없으면 원래 부위의 색)
    const KT = typeof T3Kit !== 'undefined' ? T3Kit : null, UW = KT ? KT.WHITE : [0, 0], ARTS = [SHORTS, SHORT2, TRIM, HEM, LEG, SOCK, ARM];
    const art = (B, reg) => { if (KT) for (let k = 0; k < B.c.length; k++) { const q = ARTS.indexOf(B.c[k]); if (q >= 0 && (B.t[k * 2] !== UW[0] || B.t[k * 2 + 1] !== UW[1])) B.c[k] = ART + q; } return B; };      // 그림에서 읽을 자리가 있는 꼭짓점만
    const auv = (reg, off) => (KT ? (part, a, r) => (ARTS.includes(part) ? KT.limb(reg, a, (off || 0) - r.p[1]) : null) : undefined);

    /* --- 치수: 옆에서 본 좌표 [f 앞쪽, y 위]. three 좌표로는 p3() 로 바꾼다 --- */
    const p3 = (a, x) => [x || 0, a[1], -a[0]];
    const along = (a, d, t) => [a[0] + d[0] * t, a[1] + d[1] * t];
    const lerp = (a, b, t) => a + (b - a) * t;
    const BB = [-0.09, 0.272], RA = [-0.495, WHEEL_R], FA = [0.495, WHEEL_R];              // 비비, 뒤·앞 바퀴 축 (휠베이스 0.99)
    const SD = [-Math.cos(73.5 * D2R), Math.sin(73.5 * D2R)], HD = [Math.cos(73 * D2R), -Math.sin(73 * D2R)];   // 시트 튜브 방향(위로), 헤드 튜브 방향(아래로)
    const ST = along(BB, SD, 0.50), SP = along(BB, SD, 0.685), SS = along(BB, SD, 0.40), TTr = along(BB, SD, 0.485);
    const HTt = [0.30, 0.84], HTb = along(HTt, HD, 0.13), TTf = along(HTt, HD, 0.022), DTf = along(HTt, HD, 0.105), CR = along(HTt, HD, 0.155);
    const STEM0 = along(HTt, HD, -0.03), BARC = [0.396, 0.882];                             // 스템 뒤끝, 핸들바 물림 자리
    const BARX = 0.20, GRIP = [0.493, 0.918];                                               // 핸들 폭의 반, 후드 잡는 자리
    const PEDAL_X = 0.118, ANK_B = 0.115, ANK_U = 0.10;                                     // 페달 가운데(좌우), 발목 = 페달 축에서 뒤로·위로
    const HIP = [-0.305, 1.045], HIP_X = 0.085, L_TH = 0.43, L_SH = 0.433;                  // 앉았을 때 엉덩이 관절, 허벅지·정강이 길이
    const L_UA = 0.31, L_FA = 0.325;                                                         // 위팔, 아래팔 + 손(쥐는 자리까지)
    // 등뼈(엉덩이 기준 3차 곡선). 골반은 서 있고 등은 둥글게 앞으로 넘어간다
    const SPINE = [[-0.045, -0.035], [0.03, 0.16], [0.225, 0.30], [0.46, 0.35]];
    const spine = (t) => {
      const a = (1 - t) ** 3, b = 3 * (1 - t) * (1 - t) * t, c = 3 * (1 - t) * t * t, d = t ** 3, S = SPINE;
      const f = a * S[0][0] + b * S[1][0] + c * S[2][0] + d * S[3][0], y = a * S[0][1] + b * S[1][1] + c * S[2][1] + d * S[3][1];
      let tf = 3 * ((1 - t) * (1 - t) * (S[1][0] - S[0][0]) + 2 * (1 - t) * t * (S[2][0] - S[1][0]) + t * t * (S[3][0] - S[2][0]));
      let ty = 3 * ((1 - t) * (1 - t) * (S[1][1] - S[0][1]) + 2 * (1 - t) * t * (S[2][1] - S[1][1]) + t * t * (S[3][1] - S[2][1]));
      const l = Math.hypot(tf, ty); tf /= l; ty /= l;
      return { f, y, tf, ty };
    };
    const SH_T = 0.90, SH_X = 0.176, SH_V = 0.03;                                           // 어깨 관절: 등뼈의 어디쯤, 좌우, 가슴 쪽으로

    /* --- 도형 모으기 --- */
    function Buf() { this.p = []; this.n = []; this.c = []; this.i = []; this.t = []; }
    // three 도형을 행렬 m 으로 옮겨 붙인다. part = 부위 번호 | 꼭짓점별 배열 | (x, y, z) => 번호 (옮기기 전 좌표)
    Buf.prototype.add = function (g, part, m) {
      const P = g.attributes.position, base = this.p.length / 3, fn = typeof part === 'function', ar = Array.isArray(part);
      for (let k = 0; k < P.count; k++) { this.c.push(fn ? part(P.getX(k), P.getY(k), P.getZ(k)) : ar ? part[k] : part); this.t.push(UW[0], UW[1]); }
      if (m) g.applyMatrix4(m);
      const N = g.attributes.normal, I = g.index;
      for (let k = 0; k < P.count; k++) { this.p.push(P.getX(k), P.getY(k), P.getZ(k)); this.n.push(N.getX(k), N.getY(k), N.getZ(k)); }
      if (I) for (let k = 0; k < I.count; k++) this.i.push(base + I.getX(k)); else for (let k = 0; k < P.count; k++) this.i.push(base + k);
      g.dispose(); return this;
    };
    // 좌우를 뒤집은 사본(왼쪽 팔다리·신발)
    Buf.prototype.mirror = function () {
      const M = new Buf();
      for (let k = 0; k < this.p.length; k += 3) { M.p.push(-this.p[k], this.p[k + 1], this.p[k + 2]); M.n.push(-this.n[k], this.n[k + 1], this.n[k + 2]); }
      for (let k = 0; k < this.i.length; k += 3) M.i.push(this.i[k], this.i[k + 2], this.i[k + 1]);
      M.c = this.c.slice(); M.t = this.t.slice(); return M;
    };
    Buf.prototype.done = function () {
      return { pos: new THREE.BufferAttribute(new Float32Array(this.p), 3), nrm: new THREE.BufferAttribute(new Float32Array(this.n), 3),
        idx: new THREE.BufferAttribute(new Uint16Array(this.i), 1), uv: new THREE.BufferAttribute(new Float32Array(this.t), 2), part: new Uint8Array(this.c), tris: this.i.length / 3 };
    };
    const YAX = new THREE.Vector3(0, 1, 0), XAX = new THREE.Vector3(1, 0, 0), U = undefined;
    const mat = (p, q, s) => new THREE.Matrix4().compose(new THREE.Vector3(p[0], p[1], p[2]), q || new THREE.Quaternion(), s ? new THREE.Vector3(s[0], s[1], s[2]) : new THREE.Vector3(1, 1, 1));
    const mul = (a, b) => new THREE.Matrix4().multiplyMatrices(a, b);
    const tp = (m, p) => new THREE.Vector3(p[0], p[1], p[2]).applyMatrix4(m).toArray();
    const qx = (a) => new THREE.Quaternion().setFromAxisAngle(XAX, a);
    const qe = (x, y, z) => new THREE.Quaternion().setFromEuler(new THREE.Euler(x, y, z));
    // a → b 로 가는 둥근 관(굵기 r1 → r2). o.sx·o.sz 로 단면을 납작하게(sx = 좌우), o.cap 끝 막기
    function tube(B, a, b, r1, r2, seg, part, o) {
      o = o || {};
      const d = new THREE.Vector3(b[0] - a[0], b[1] - a[1], b[2] - a[2]), len = d.length();
      const q = new THREE.Quaternion().setFromUnitVectors(YAX, d.normalize());
      B.add(new THREE.CylinderGeometry(r2, r1, len, seg, 1, !o.cap), part, mat([(a[0] + b[0]) / 2, (a[1] + b[1]) / 2, (a[2] + b[2]) / 2], q, [o.sx || 1, 1, o.sz || 1]));
    }
    const box = (B, w, h, d, part, m) => B.add(new THREE.BoxGeometry(w, h, d), part, m);
    /* 고리를 차례로 이어 겉면을 만든다. 고리 = { c, u, v, ru, rv, rv2, part, b, f }
         점 = c + u·ru·cos a + v·(sin a ≥ 0 ? rv : rv2)·sin a.  고리가 나아가는 방향이 u×v 여야 겉이 바깥을 본다.
         part = 이 고리에서 다음 고리까지의 띠 색.  b = [[각도, 너비(도), 볼록한 만큼 m], …] 근육·뼈 자리.  f(k, 각도) = 반지름에 곱하는 값(톱니 따위)
       o.ang = 기둥 각도(도) 목록(없으면 seg 등분, o.rot 만큼 돌려서) · o.open 이면 고리가 닫히지 않는 띠 · o.sq < 1 이면 단면이 네모에 가까워진다
       o.col(part, 면 가운데 각도, 고리 번호, 기둥 번호, 고리) → 그 면의 색 · o.hard 면 색이 다른 면끼리 법선을 잇지 않는다(기계 부품의 모서리)
       o.cap0·o.cap1 끝 막기 · o.under = 열린 띠의 아랫면 색(헬멧 안쪽) · o.m 옮길 행렬
       o.uv(part, 각도, 고리) → 그림에서 읽을 자리(없으면 흰 자리). 한 바퀴를 잇는 마지막 면은 첫 기둥의 각도를 +360° 로 준다 */
    function loft(B, rings, seg, o) {
      o = o || {};
      let A = o.ang;
      if (!A) { A = []; for (let k = 0; k < seg; k++) A.push((k + (o.rot || 0)) / seg * 360); }
      const nc = A.length, nq = o.open ? nc - 1 : nc, nr = rings.length, e0 = o.sq || 1, hard = o.hard ? 1 : 0, P = [], F = [];
      for (const r of rings) {
        const e = r.e || e0, c = r.c, u = r.u, v = r.v, rv = r.rv === U ? r.ru : r.rv, rv2 = r.rv2 === U ? rv : r.rv2;
        for (let k = 0; k < nc; k++) {
          const a = A[k] * D2R, ca0 = Math.cos(a), sa0 = Math.sin(a); let ca = ca0, sa = sa0;
          if (e !== 1) { ca = Math.sign(ca) * Math.pow(Math.abs(ca), e); sa = Math.sign(sa) * Math.pow(Math.abs(sa), e); }
          let x = r.ru * ca, y = (sa0 < 0 ? rv2 : rv) * sa;
          if (r.f) { const f = r.f(k, A[k]); x *= f; y *= f; }
          if (r.b) for (const q of r.b) { let d = Math.abs(A[k] - q[0]) % 360; if (d > 180) d = 360 - d; d /= q[1]; if (d < 2.6) { const g = q[2] * Math.exp(-d * d); x += ca0 * g; y += sa0 * g; } }
          P.push(c[0] + u[0] * x + v[0] * y, c[1] + u[1] * x + v[1] * y, c[2] + u[2] * x + v[2] * y);
        }
      }
      for (let j = 0; j < nr - 1; j++) for (let k = 0; k < nq; k++) {
        const k1 = (k + 1) % nc; let am = (A[k] + A[k1]) / 2; if (k1 < k) am += 180; am = ((am % 360) + 360) % 360;
        const part = o.col ? o.col(rings[j].part, am, j, k, rings[j]) : rings[j].part, a = j * nc + k, b = j * nc + k1, c = a + nc, d = b + nc;
        F.push(a, b, c, part, 0, b, d, c, part, 0);
      }
      const cap = (j, flip, part) => {
        const cv = P.length / 3, r = rings[j], b = j * nc; P.push(r.c[0], r.c[1], r.c[2]);
        for (let k = 0; k < nq; k++) { const k1 = (k + 1) % nc; if (flip) F.push(cv, b + k1, b + k, part, hard); else F.push(cv, b + k, b + k1, part, hard); }
      };
      if (o.cap0) cap(0, true, rings[0].part);
      if (o.cap1) cap(nr - 1, false, rings[nr - 1].part === U ? rings[nr - 2].part : rings[nr - 1].part);
      if (o.under !== U) for (let j = 0; j < nr - 1; j++) { const a = j * nc, b = a + nc - 1; F.push(a, a + nc, b, o.under, 1, b, a + nc, b + nc, o.under, 1); }
      // 법선: 같은 꼭짓점을 쓰는 면의 법선을 넓이만큼 더한다(hard 면 같은 색끼리만)
      const N = new Map(), nk = (v, part, g) => (hard ? (v * 64 + part) : v) * 2 + g;
      for (let f = 0; f < F.length; f += 5) {
        const a = F[f] * 3, b = F[f + 1] * 3, c = F[f + 2] * 3, ux = P[b] - P[a], uy = P[b + 1] - P[a + 1], uz = P[b + 2] - P[a + 2], vx = P[c] - P[a], vy = P[c + 1] - P[a + 1], vz = P[c + 2] - P[a + 2];
        const nx = uy * vz - uz * vy, ny = uz * vx - ux * vz, nz = ux * vy - uy * vx;
        for (let i = 0; i < 3; i++) { const key = nk(F[f + i], F[f + 3], F[f + 4]); let n = N.get(key); if (!n) N.set(key, n = [0, 0, 0]); n[0] += nx; n[1] += ny; n[2] += nz; }
      }
      const E = new Map(), base = B.p.length / 3, w = new THREE.Vector3(); let cnt = 0;
      for (let f = 0; f < F.length; f += 5) for (let i = 0; i < 3; i++) {
        const v = F[f + i], part = F[f + 3], g = F[f + 4], ring = v < nr * nc, wrap = o.uv && !o.open && ring && v % nc === 0 && [0, 1, 2].some(q => F[f + q] < nr * nc && F[f + q] % nc === nc - 1) ? 1 : 0, key = ((v * 64 + part) * 2 + g) * 2 + wrap; let id = E.get(key);
        if (id === U) {
          { const k = v % nc, w2 = o.uv && ring ? o.uv(part, A[k] + (wrap ? 360 : 0), rings[(v - k) / nc]) : null; B.t.push(w2 ? w2[0] : UW[0], w2 ? w2[1] : UW[1]); }
          id = cnt++; E.set(key, id);
          w.set(P[v * 3], P[v * 3 + 1], P[v * 3 + 2]); if (o.m) w.applyMatrix4(o.m); B.p.push(w.x, w.y, w.z);
          const n = N.get(nk(v, part, g)); w.set(n[0], n[1], n[2]); if (w.lengthSq() < 1e-20) w.set(0, 1, 0); w.normalize(); if (o.m) w.transformDirection(o.m); B.n.push(w.x, w.y, w.z);
          B.c.push(part);
        }
        B.i.push(base + id);
      }
    }
    // 길(점들)을 따라가는 겉면. P = [{ p, ru, rv, rv2, part, b }]. 단면의 u 는 o.up(기본 좌우)에서 시작해 꼬이지 않게 물려받는다
    function sweep(B, P, seg, o) {
      o = o || {};
      const rings = [], t = new THREE.Vector3(), u = new THREE.Vector3().fromArray(o.up || [1, 0, 0]), v = new THREE.Vector3();
      for (let k = 0; k < P.length; k++) {
        const a = P[Math.max(0, k - 1)].p, b = P[Math.min(P.length - 1, k + 1)].p;
        t.set(b[0] - a[0], b[1] - a[1], b[2] - a[2]).normalize();
        u.addScaledVector(t, -u.dot(t)).normalize(); v.crossVectors(t, u);
        rings.push(Object.assign({}, P[k], { c: P[k].p, u: u.toArray(), v: v.toArray() }));
      }
      loft(B, rings, seg, o);
    }
    // a → b 곧은 관. prof = [[t, ru(좌우), rv, part], …] 로 굵기와 색 띠를 정한다(t 는 0~1 밖으로 나가도 된다)
    function ftube(B, a, b, prof, seg, part, o) {
      sweep(B, prof.map(q => ({ p: [lerp(a[0], b[0], q[0]), lerp(a[1], b[1], q[0]), lerp(a[2], b[2], q[0])], ru: q[1], rv: q[2], part: q[3] === U ? part : q[3] })), seg, o);
    }
    // x 축 둘레로 돌린 겉면. prof = [[x, r, part, f], …]
    function rev(B, c, prof, seg, o) {
      loft(B, prof.map(q => ({ c: [c[0] + q[0], c[1], c[2]], u: [0, 1, 0], v: [0, 0, 1], ru: q[1], part: q[2], f: q[3] })), seg, o);
    }
    // 팔다리 한 마디(오른쪽): 위 관절이 원점, 아래 관절이 (0,-L,0). +z 가 굽히는 쪽(오금·종아리·손바닥), +x 가 바깥쪽
    //   st = [s(위 관절에서 내려온 거리), 좌우, 뒤(+z), 앞(-z), 가운데를 뒤로 민 만큼, part, hi(가까운 모델에만), b]
    function limb(st, seg, L, o) {
      const B = new Buf(), P = [];
      for (const q of st) if (!(q[6] && L)) P.push({ p: [0, -q[0], q[4] || 0], ru: q[1], rv: q[2], rv2: q[3], part: q[5], b: L ? U : q[7] });
      sweep(B, P, seg, Object.assign({ cap0: 1, cap1: 1, rot: 0.5 }, o));
      return B;
    }

    // 관절 쪽 끝을 공처럼 둥글게 마감하는 고리들: 이웃 마디의 끝도 같은 자리의 같은 크기 공이라 굽혀도 이음매가 안 보인다. d = -1 위 끝, 1 아래 끝
    const ball = (s0, ru, rv, rv2, part, d) => {
      const r = (ru + rv + rv2) / 3, out = [[80, 1], [52, 0], [26, 1]].map(q => { const c = Math.cos(q[0] * D2R), sn = Math.sin(q[0] * D2R); return [s0 + d * r * sn, ru * c, rv * c, rv2 * c, 0, part, q[1]]; });
      return d < 0 ? out : out.reverse();
    };

    /* --- 부품 (L = lod: 0 가까이, 1 멀리) --- */
    function buildFrame(L) {
      const B = new Buf(), n = L ? 4 : 8, O = { sq: 0.8, rot: 0.5 };
      const FT = (a, b, prof, part, o) => ftube(B, a, b, prof, n, part, Object.assign({}, O, o));
      const side = (p, am) => (p === DECAL && Math.abs(Math.cos(am * D2R)) < 0.9 ? FRAME : p);       // 글자 자리는 옆면에만
      const dd = [DTf[0] - BB[0], DTf[1] - BB[1]], dl = Math.hypot(dd[0], dd[1]); dd[0] /= dl; dd[1] /= dl;
      // 시트 튜브(색 띠), 탑 튜브, 다운 튜브(글자 자리), 헤드 튜브(위로 가늘어지고 앞에 배지)
      FT(p3(BB), p3(ST), L ? [[0, 0.021, 0.027], [0.54, 0.018, 0.0225, TRIM], [0.84, 0.017, 0.021], [1, 0.0165, 0.0205]]
        : [[0, 0.021, 0.027], [0.54, 0.018, 0.0225, TRIM], [0.67, 0.0176, 0.022, DECAL], [0.70, 0.0175, 0.0218, TRIM], [0.84, 0.017, 0.021], [1, 0.0165, 0.0205]], FRAME);
      FT(p3(TTr), p3(TTf), [[0, 0.0165, 0.0145], [0.7, 0.019, 0.017], [1, 0.0235, 0.022]], FRAME);
      const dt = (t, part) => [t, lerp(0.030, 0.026, t), lerp(0.027, 0.0305, t), part];
      FT(p3(BB), p3(DTf), L ? [dt(0), dt(0.78, TRIM), dt(0.9), dt(1)]
        : [dt(0), dt(0.26, DECAL), dt(0.32), dt(0.35, DECAL), dt(0.43), dt(0.46, DECAL), dt(0.50), dt(0.53, DECAL), dt(0.61), dt(0.78, TRIM), dt(0.9), dt(1)], FRAME, { col: side });
      FT(p3(HTb), p3(HTt), L ? [[0, 0.0305, 0.033], [1, 0.0245, 0.026]] : [[0, 0.0305, 0.033], [0.3, 0.0275, 0.03, DECAL], [0.7, 0.0255, 0.0275], [1, 0.0245, 0.026]], FRAME,
        { cap0: 1, cap1: 1, col: (p, am) => (p === DECAL && Math.abs(am - 90) > 30 ? FRAME : p) });
      for (const s of [-1, 1]) {
        FT(p3(BB, 0.034 * s), p3(RA, 0.066 * s), [[0, 0.011, 0.019], [0.5, 0.009, 0.014], [1, 0.008, 0.011]], FRAME);   // 체인 스테이
        FT(p3(RA, 0.066 * s), p3(SS, 0.024 * s), [[0, 0.007, 0.010], [1, 0.0085, 0.0115]], FRAME);                    // 시트 스테이(낮게 붙는 요즘 모양)
        if (!L) box(B, 0.008, 0.042, 0.04, FRAME, mat(p3([RA[0] + 0.004, RA[1] + 0.004], 0.066 * s)));               // 드롭아웃
      }
      if (!L) tube(B, p3(BB, -0.037), p3(BB, 0.037), 0.027, 0.027, 10, FRAME, { cap: 1 });                             // 비비 셸
      FT(p3(along(BB, SD, 0.49)), p3(SP), [[0, 0.0125, 0.0165], [1, 0.0125, 0.0165]], BLACK);                         // 시트포스트
      if (!L) FT(p3(along(BB, SD, 0.488)), p3(along(BB, SD, 0.506)), [[0, 0.0185, 0.0225], [1, 0.0175, 0.0215]], DARK, { cap1: 1 });   // 시트 클램프
      // 안장: 뒤에서 코 쪽으로 가는 고리. u = 좌우, v = 아래. [앞, 폭의 반, 위로, 아래로, 높이, hi]
      const sad = [[-0.452, 0.03, 0.006, 0.008, 0.973], [-0.442, 0.058, 0.010, 0.016, 0.973, 1], [-0.412, 0.071, 0.012, 0.022, 0.971], [-0.362, 0.07, 0.0125, 0.024, 0.968, 1], [-0.312, 0.052, 0.012, 0.022, 0.965],
        [-0.262, 0.032, 0.011, 0.018, 0.964, 1], [-0.212, 0.023, 0.010, 0.015, 0.964], [-0.18, 0.020, 0.009, 0.012, 0.963, 1], [-0.166, 0.012, 0.006, 0.007, 0.962]];
      loft(B, sad.filter(q => !(q[5] && L)).map(q => ({ c: [0, q[4], -q[0]], u: [1, 0, 0], v: [0, -1, 0], ru: q[1], rv: q[3], rv2: q[2], part: SADDLE })), L ? 4 : 10, { cap0: 1, cap1: 1, sq: 0.75, rot: L ? 0.5 : 0 });
      if (!L) {
        for (const s of [-1, 1]) tube(B, p3([-0.415, 0.953], 0.022 * s), p3([-0.24, 0.951], 0.02 * s), 0.0035, 0.0035, 4, SILVER);   // 안장 레일
        box(B, 0.036, 0.02, 0.05, DARK, mat(p3([SP[0] - 0.004, SP[1] + 0.006])));                                     // 안장 물림쇠
      }
      // 후미등
      const tl = along(along(BB, SD, 0.615), [-1, 0], 0.021);
      box(B, 0.026, 0.046, 0.012, RED, mat(p3(tl), qx(-0.28)));
      if (!L) box(B, 0.032, 0.052, 0.01, BLACK, mat(p3([tl[0] + 0.006, tl[1]]), qx(-0.28)));
      // 스프라켓(계단 모양) · 뒷변속기 · 체인 (오른쪽)
      if (L) tube(B, p3(RA, 0.036), p3(RA, 0.054), 0.056, 0.034, 6, SILVER, { cap: 1 });
      else rev(B, p3(RA), [[0.034, 0.060, SILVER], [0.041, 0.060, DARK], [0.041, 0.047, SILVER], [0.048, 0.047, DARK], [0.048, 0.034, SILVER], [0.056, 0.034, DARK]], 12, { hard: 1, cap0: 1, cap1: 1 });
      const cx = 0.049, ch = (a, b) => tube(B, p3(a, cx), p3(b, cx), 0.0055, 0.0055, L ? 3 : 4, CHAIN, { sx: 0.5 });
      ch([BB[0], BB[1] + 0.097], [RA[0], RA[1] + 0.046]); ch([RA[0] + 0.042, RA[1] - 0.189], [BB[0], BB[1] - 0.097]);
      if (L) box(B, 0.012, 0.11, 0.03, DARK, mat(p3([RA[0] + 0.022, RA[1] - 0.115], 0.06), qx(0.3)));
      else {
        const X = 0.061, j1 = [RA[0] + 0.012, RA[1] - 0.072], j2 = [RA[0] + 0.042, RA[1] - 0.168];
        box(B, 0.013, 0.034, 0.03, DARK, mat(p3([RA[0] + 0.004, RA[1] - 0.04], X), qx(0.25)));                        // 변속기 몸통
        tube(B, p3(j1, X), p3(j2, X), 0.008, 0.007, 4, BLACK, { sx: 0.45, sz: 1.7 });                                 // 케이지
        for (const j of [j1, j2]) tube(B, p3(j, X - 0.012), p3(j, X - 0.004), 0.021, 0.021, 7, DARK, { cap: 1 });     // 풀리
        box(B, 0.016, 0.034, 0.03, DARK, mat(p3(along(along(BB, SD, 0.128), [1, 0], 0.012), 0.044), qx(0.3)));        // 앞변속기
        box(B, 0.02, 0.03, 0.052, BLACK, mat(p3([RA[0] + 0.062, RA[1] + 0.05], -0.052), qx(-0.55)));                   // 뒤 브레이크 캘리퍼(왼쪽)
      }
      // 물통과 물통 거치대
      const bo = (t, x, off) => p3(along(along(BB, dd, t), [-dd[1], dd[0]], off === U ? 0.06 : off), x);
      const bt = [[0.165, 0.028, BOTTLE], [0.172, 0.0345, BOTTLE], [0.235, 0.0345, TRIM], [0.275, 0.0345, BOTTLE], [0.33, 0.0345, BOTTLE], [0.35, 0.021, DARK], [0.385, 0.018, DARK]];
      sweep(B, (L ? [bt[1], bt[4], bt[6]] : bt).map(q => ({ p: bo(q[0]), ru: q[1], part: q[2] })), L ? 5 : 10, { cap0: 1, cap1: 1 });
      if (!L) for (const s of [-1, 1]) { tube(B, bo(0.15, 0.037 * s, 0.03), bo(0.30, 0.037 * s, 0.062), 0.0035, 0.0035, 4, DARK); tube(B, bo(0.15, 0.037 * s, 0.03), bo(0.15, 0, 0.022), 0.0035, 0.0035, 4, DARK); }
      return B;
    }
    // 앞쪽(포크·스템·핸들바): 조향축을 따라 도는 부분. 좌표는 헤드 튜브 윗끝이 원점
    function buildFront(L) {
      const B = new Buf(), n = L ? 4 : 8, O = p3(HTt), q = (a, x) => { const v = p3(a, x); return [v[0] - O[0], v[1] - O[1], v[2] - O[2]]; };
      const FT = (a, b, prof, part, o) => ftube(B, a, b, prof, n, part, Object.assign({ sq: 0.8, rot: 0.5 }, o));
      if (!L) tube(B, q(HTt), q(along(HTt, HD, -0.048)), 0.0195, 0.0195, 8, BLACK, { cap: 1 });                       // 스페이서 · 스템 머리
      FT(q(STEM0), q(BARC), [[-0.12, 0.0185, 0.0185], [0.1, 0.019, 0.0175], [0.8, 0.0215, 0.015], [1.08, 0.022, 0.016]], BLACK, { cap0: 1, cap1: 1 });   // 스템
      FT(q(HTb), q(CR), [[0, 0.03, 0.033], [1, 0.052, 0.027]], FRAME, { cap1: 1 });                                   // 포크 크라운
      const fd = [CR[0] - FA[0], CR[1] - FA[1]];
      for (const s of [-1, 1]) {                                                                                     // 포크 다리: 앞뒤로 납작한 날개 모양
        FT(q(along(CR, fd, 0.06), 0.047 * s), q(FA, 0.054 * s), L ? [[0, 0.013, 0.023], [0.66, 0.0105, 0.016, TRIM], [0.86, 0.009, 0.013], [1.03, 0.008, 0.0105]]
          : [[0, 0.013, 0.023], [0.35, 0.0118, 0.0195], [0.66, 0.0105, 0.016, TRIM], [0.84, 0.0092, 0.0135, DECAL], [0.86, 0.009, 0.013], [1.03, 0.008, 0.0105]], FRAME, { cap1: 1 });
      }
      if (!L) {
        box(B, 0.022, 0.05, 0.03, BLACK, mat(q([FA[0] + fd[0] * 0.2 - 0.03, FA[1] + fd[1] * 0.2], -0.05), qx(-0.3)));  // 앞 브레이크 캘리퍼(왼쪽)
        // 속도계(앞으로 내민 거치대 위)
        const cp = q([BARC[0] + 0.075, BARC[1] + 0.012]), tilt = qx(0.12);
        box(B, 0.052, 0.015, 0.086, BLACK, mat(cp, tilt)); box(B, 0.043, 0.003, 0.064, SCREEN, mat([cp[0], cp[1] + 0.008, cp[2] + 0.004], tilt));
        tube(B, q([BARC[0] + 0.012, BARC[1] - 0.004]), q([BARC[0] + 0.07, BARC[1] + 0.003]), 0.006, 0.006, 4, DARK, { sx: 1.6 });
      }
      // 드롭 핸들바: [좌우, 앞, 위] 한쪽 길을 좌우로 이어 붙인다. 가운데는 맨 바, 바깥은 바테이프(조금 굵다)
      const cf = BARC[0], cy = BARC[1];
      const half = L ? [[0.19, cf + 0.012, cy], [BARX, cf + 0.07, cy - 0.006], [BARX, cf + 0.10, cy - 0.05], [BARX, cf + 0.07, cy - 0.115], [BARX, cf - 0.012, cy - 0.128]]
        : [[0.055, cf, cy], [0.07, cf, cy], [0.079, cf, cy], [0.165, cf + 0.002, cy], [0.19, cf + 0.014, cy], [BARX, cf + 0.04, cy - 0.001], [BARX, cf + 0.074, cy - 0.006], [BARX, cf + 0.094, cy - 0.022],
          [BARX, cf + 0.101, cy - 0.05], [BARX, cf + 0.093, cy - 0.085], [BARX, cf + 0.068, cy - 0.114], [BARX, cf + 0.03, cy - 0.127], [BARX, cf - 0.018, cy - 0.129]];
      const pt = (h, s) => ({ p: q([h[1], h[2]], h[0] * s), ru: L ? 0.0145 : h[0] < 0.06 ? 0.0122 : 0.0138, part: TAPE, x: h[0] });
      const path = half.slice().reverse().map(h => pt(h, -1)).concat(half.map(h => pt(h, 1)));
      if (!L) for (let k = 0; k < path.length - 1; k++) { const x = Math.min(path[k].x, path[k + 1].x); path[k].part = x < 0.06 ? BLACK : x < 0.074 ? TRIM : TAPE; }      // 스템 옆은 맨 바, 테이프 끝은 색 마감 띠
      sweep(B, path, L ? 3 : 7, { cap0: 1, cap1: 1, up: [0, 1, 0] });
      for (const s of [-1, 1]) {                                                                                     // 후드(뿔처럼 솟는 변속 레버 몸통)와 브레이크 레버
        const x = BARX * s, hp = (f, y, ru, rv, part, xx) => ({ p: q([cf + f, cy + y], xx === U ? x : xx), ru, rv, part: part === U ? BLACK : part });
        if (L) { sweep(B, [hp(0.058, -0.004, 0.015, 0.019), hp(0.128, 0.016, 0.0155, 0.021), hp(0.164, 0.066, 0.009, 0.01)], 4, { cap0: 1, cap1: 1, rot: 0.5 }); continue; }
        sweep(B, [hp(0.056, -0.006, 0.0145, 0.018), hp(0.09, 0.004, 0.0155, 0.0205), hp(0.124, 0.014, 0.0155, 0.0215), hp(0.148, 0.032, 0.0135, 0.0185), hp(0.160, 0.053, 0.0115, 0.0135), hp(0.165, 0.067, 0.0085, 0.0095)], 7, { cap0: 1, cap1: 1, rot: 0.5, sq: 0.85 });
        sweep(B, [hp(0.158, 0.03, 0.006, 0.009, DARK), hp(0.167, -0.012, 0.0065, 0.0065, DARK), hp(0.160, -0.06, 0.006, 0.005, DARK, x * 1.02), hp(0.140, -0.106, 0.005, 0.004, DARK, x * 1.04)], 4, { cap0: 1, cap1: 1, rot: 0.5 });
      }
      return B;
    }
    // 바퀴: 축이 x. 타이어 · 깊은 림(옆면에 글자 자리) · 허브 · 엇갈린 스포크 · 디스크 로터(왼쪽)
    function buildWheel(L) {
      const B = new Buf(), n = L ? 16 : 30, tr = 0.014, rc = WHEEL_R - tr, O = [0, 0, 0];
      if (L) rev(B, O, [[-0.005, 0.282, RIM], [-0.013, 0.318, TYRE], [0, WHEEL_R + 0.003, TYRE], [0.013, 0.318, RIM], [0.005, 0.282, RIM], [-0.005, 0.282, RIM]], n, { hard: 1 });
      else {
        const ty = []; for (let k = 0; k <= 5; k++) { const a = (-115 + k * 46) * D2R; ty.push([tr * Math.sin(a), rc + tr * Math.cos(a), TYRE]); }
        rev(B, O, ty, n);
        rev(B, O, [[0.0125, 0.3225, RIM], [0.013, 0.308, RIM], [0.0105, 0.289, RIM], [0.004, 0.2805, RIM], [-0.004, 0.2805, RIM], [-0.0105, 0.289, RIM], [-0.013, 0.308, RIM], [-0.0125, 0.3225, RIM]], n,
          { col: (p, am, j) => ((j === 1 || j === 5) && (am % 180) < 34 ? DECAL : p) });                              // 림 옆면의 글자 자리(돌아가는 게 보이게)
        rev(B, O, [[-0.05, 0.0095, SILVER], [-0.037, 0.012, DARK], [-0.034, 0.025, DARK], [-0.030, 0.025, DARK], [-0.027, 0.0125, DARK], [0.027, 0.0125, DARK], [0.030, 0.025, DARK], [0.034, 0.025, DARK], [0.037, 0.012, SILVER], [0.05, 0.0095, SILVER]], 8, { cap0: 1, cap1: 1 });
        rev(B, O, [[-0.0475, 0.05, ROTOR], [-0.0475, 0.078, ROTOR]], 15, { hard: 1 }); rev(B, O, [[-0.0455, 0.078, ROTOR], [-0.0455, 0.05, ROTOR]], 15, { hard: 1 });   // 로터(양면)
        const arm = (p, am) => (Math.floor(am / 24) % 3 === 0 ? DARK : SPOKE);                                       // 로터 거미발(양면)
        rev(B, O, [[-0.0468, 0.014, DARK], [-0.0468, 0.05, DARK]], 15, { hard: 1, col: arm }); rev(B, O, [[-0.0462, 0.05, DARK], [-0.0462, 0.014, DARK]], 15, { hard: 1, col: arm });
        box(B, 0.006, 0.03, 0.006, SILVER, mat([0, 0.268, 0]));                                                       // 밸브
      }
      const ns = L ? 5 : 20;
      for (let s = 0; s < ns; s++) {                                                                                 // 스포크: 허브 양쪽에서 번갈아, 앞뒤로 엇갈려서
        const a = s / ns * 2 * PI, sd = L ? 0 : s % 2 ? 1 : -1, h = a + (L ? 0 : ((s >> 1) % 2 ? 0.6 : -0.6));
        tube(B, [sd * 0.032, 0.023 * Math.cos(h), 0.023 * Math.sin(h)], [0, 0.281 * Math.cos(a), 0.281 * Math.sin(a)], L ? 0.0045 : 0.0023, L ? 0.0045 : 0.0023, 3, SPOKE);
      }
      return B;
    }
    // 크랭크: 원점 = 비비. 페이즈 0 에서 오른쪽 크랭크가 앞(-z). 톱니가 보이는 체인링 · 거미발 · 양쪽 크랭크 암
    function buildCrank(L) {
      const B = new Buf(), O = [0, 0, 0];
      if (L) tube(B, [0.044, 0, 0], [0.05, 0, 0], 0.098, 0.098, 8, DARK, { cap: 1 });
      else {
        tube(B, [-0.07, 0, 0], [0.07, 0, 0], 0.013, 0.013, 6, DARK, { cap: 1 });
        const NT = 22, tooth = (k) => (k % 2 ? 1.022 : 0.982);
        rev(B, O, [[0.0455, 0.083, DARK], [0.0455, 0.098, SILVER, tooth], [0.0495, 0.098, DARK, tooth], [0.0495, 0.083, DARK]], NT * 2, { hard: 1 });
        for (let k = 0; k < 4; k++) { const a = (k * 90 + 45) * D2R; box(B, 0.005, 0.068, 0.024, BLACK, mat([0.0475, 0.052 * Math.cos(a), 0.052 * Math.sin(a)], qx(a))); }   // 거미발
        tube(B, [0.049, 0, 0], [0.064, 0, 0], 0.031, 0.024, 10, DARK, { cap: 1 });
      }
      for (const s of [-1, 1]) {
        ftube(B, [0.068 * s, 0, 0], [0.076 * s, 0, -CRANK * s], L ? [[0, 0.009, 0.019], [1.05, 0.008, 0.012]] : [[-0.11, 0.008, 0.011], [0, 0.009, 0.02], [0.3, 0.0085, 0.016], [1, 0.008, 0.013], [1.09, 0.008, 0.007]],
          L ? 4 : 6, DARK, { cap0: 1, cap1: 1, sq: 0.8, rot: 0.5 });
        if (!L) tube(B, [0.076 * s, 0, -CRANK * s], [(PEDAL_X - 0.028) * s, 0, -CRANK * s], 0.0065, 0.0065, 5, SILVER);   // 페달 축
      }
      return B;
    }
    // 신발 + 페달 몸통(오른쪽): 원점 = 페달 축, 앞 = -z. 클릿 신발이라 페달도 발과 같이 기운다
    function buildShoe(L) {
      const B = new Buf();
      box(B, 0.062, 0.012, 0.07, DARK, mat([0, 0.001, 0]));                                                           // 페달
      if (!L) box(B, 0.044, 0.008, 0.056, CLEAT, mat([0, 0.011, -0.004]));                                            // 클릿
      // 뒤꿈치에서 발끝으로 가는 고리. u = 좌우, v = 아래. [뒤로, 가운데 높이, 폭의 반, 위로, 아래로, hi, 띠]
      const st = [[0.190, 0.05, 0.012, 0.02, 0.02, 0, 'heel'], [0.183, 0.052, 0.027, 0.036, 0.031, 1, 'heel'], [0.16, 0.055, 0.034, 0.05, 0.036, 0], [0.115, 0.056, 0.037, 0.054, 0.037, 1], [0.07, 0.056, 0.04, 0.052, 0.037, 0],
        [0.034, 0.05, 0.044, 0.041, 0.031, 1, 'strap'], [-0.008, 0.044, 0.047, 0.031, 0.025, 0], [-0.045, 0.04, 0.046, 0.024, 0.021, 1], [-0.07, 0.036, 0.038, 0.018, 0.017, 0], [-0.087, 0.034, 0.022, 0.012, 0.013, 0]];
      loft(B, st.filter(q => !(q[5] && L)).map(q => ({ c: [0, q[1], q[0]], u: [1, 0, 0], v: [0, -1, 0], ru: q[2], rv: q[4], rv2: q[3], part: SHOE, k: q[6] })), L ? 6 : 12,
        { cap0: 1, cap1: 1, sq: 0.82, rot: 0.5, col: (p, am, j, k, r) => (am > 50 && am < 130 ? SOLE : r.k === 'heel' && am > 240 && am < 300 ? TRIM : r.k === 'strap' && am > 195 && am < 345 ? SHOE2 : p) });
      if (!L) { tube(B, [0.026, 0.083, 0.052], [0.035, 0.094, 0.052], 0.0115, 0.0105, 7, BLACK, { cap: 1 }); }        // 조임 다이얼(바깥쪽 발등)
      return B;
    }
    const KNEE = [0.052, 0.053, 0.055], ELB = [0.0355, 0.0365, 0.0365], KN2 = KNEE.map(v => v * 0.93), EL2 = ELB.map(v => v * 0.93);   // 무릎·팔꿈치 공의 크기. 아래 마디 것은 조금 작아서 위 마디의 공 안에 들어간다(겹친 자국이 안 생긴다)
    const buildThigh = (L) => art(limb([...ball(0, 0.084, 0.090, 0.094, SHORTS, -1), [0, 0.084, 0.090, 0.094, 0.002, SHORTS], [0.07, 0.084, 0.088, 0.097, 0.002, SHORTS, 1, [[270, 50, 0.004]]],
      [0.14, 0.08, 0.083, 0.094, 0, SHORTS, 0, [[285, 45, 0.004], [80, 50, 0.003]]], [0.21, 0.073, 0.075, 0.085, 0, SHORTS, 1, [[290, 40, 0.004]]], [0.288, 0.0655, 0.067, 0.074, 0, TRIM], [0.322, 0.062, 0.0635, 0.0695, 0, HEM, 1], [0.331, 0.061, 0.0625, 0.068, 0, LEG],
      [0.385, 0.055, 0.056, 0.060, 0, LEG, 1, [[300, 35, 0.003]]], [L_TH, KNEE[0], KNEE[1], KNEE[2], 0, LEG, 0, [[270, 36, 0.007]]], ...ball(L_TH, KNEE[0], KNEE[1], KNEE[2], LEG, 1)],
      L ? 6 : 12, L, { uv: auv('thigh'), col: L || KT ? U : (p, am, j) => (p === SHORTS && j >= 3 && (am < 20 || am > 340) ? SHORT2 : p) }));      // 바깥 옆줄
    const buildShin = (L) => art(limb([...ball(0, KN2[0], KN2[1], KN2[2], LEG, -1), [0, KN2[0], KN2[1], KN2[2], 0, LEG], [0.025, 0.05, 0.054, 0.051, 0.002, LEG, 1, [[270, 34, 0.004]]],
      [0.07, 0.05, 0.058, 0.047, 0.007, LEG, 1, [[45, 34, 0.004], [135, 34, 0.006]]], [0.135, 0.051, 0.065, 0.043, 0.013, LEG, 0, [[42, 32, 0.006], [138, 32, 0.009]]], [0.195, 0.045, 0.058, 0.040, 0.012, LEG, 1, [[45, 32, 0.004], [135, 32, 0.006]]],
      [0.255, 0.037, 0.045, 0.036, 0.008, LEG], [0.31, 0.0305, 0.036, 0.032, 0.004, LEG, 1], [0.332, 0.03, 0.034, 0.031, 0.003, SOCK], [0.344, 0.0297, 0.0335, 0.0306, 0.002, TRIM, 1], [0.356, 0.0295, 0.033, 0.0304, 0.002, SOCK, 1],
      [0.40, 0.029, 0.034, 0.03, 0, SOCK, 1, [[0, 32, 0.0045], [180, 32, 0.004]]], [L_SH, 0.031, 0.036, 0.031, 0, SOCK], ...ball(L_SH, 0.031, 0.036, 0.031, SOCK, 1)], L ? 6 : 12, L, { uv: auv('shin') }));
    const S_CUFF = 0.162;      // 소매 길이
    const buildUArm = (L) => art(limb([...ball(0, 0.059, 0.062, 0.06, KIT, -1), [0, 0.059, 0.062, 0.06, 0, KIT, 0, [[0, 55, 0.006]]], [0.06, 0.054, 0.057, 0.055, 0.002, KIT, 1, [[0, 55, 0.004]]],
      [0.115, 0.0505, 0.053, 0.051, 0.002, KIT], [S_CUFF, 0.0475, 0.05, 0.048, 0.002, HEM, 1], [S_CUFF + 0.0015, 0.0445, 0.047, 0.045, 0.002, ARM], [0.21, 0.041, 0.044, 0.042, 0, ARM, 1, [[90, 45, 0.003], [270, 45, 0.003]]],
      [0.27, 0.0365, 0.038, 0.037, 0, ARM, 1], [L_UA, ELB[0], ELB[1], ELB[2], 0, ARM], ...ball(L_UA, ELB[0], ELB[1], ELB[2], ARM, 1)], L ? 5 : 10, L,
      { uv: KT ? (part, a, r) => (part === KIT ? KT.uv('arm', a / 360, Math.max(0, Math.min(1, -r.p[1] / S_CUFF))) : part === ARM ? KT.limb('fore', a, -r.p[1]) : null) : U }));
    // 아래팔 + 손(오른쪽): 원점 = 팔꿈치, 쥐는 자리가 (0,-L_FA,0). 손목을 TH 만큼 젖혀 손바닥이 후드 위에 얹히고, 손가락은 후드를 감아 내려간다
    function buildFArm(L) {
      const B = new Buf(), TH = 0.5, sn = Math.sin(TH), cs = Math.cos(TH), hx = 0.008, hz = 0.012;
      const Hp = (x, y, z) => [x, -L_FA + y * sn + (z + hz) * cs, -y * cs + (z + hz) * sn];                                        // 손 좌표(x 좌우, y 손등 쪽, z 손목 쪽) → 아래팔 좌표
      const W = Hp(hx, 0.012, 0.08), P = [];
      const fa = [...ball(0, EL2[0], EL2[1], EL2[2], ARM, -1).map(q => [q[0], q[1], q[2], q[3], ARM, q[6]]), [0, EL2[0], EL2[1], EL2[2], ARM], [0.05, 0.039, 0.042, 0.039, ARM, 1], [0.11, 0.036, 0.037, 0.035, ARM], [0.175, 0.03, 0.029, 0.028, ARM, 1], [0.215, 0.0265, 0.023, 0.023, GLOVE]];
      for (const q of fa) if (!(q[5] && L)) { const t = Math.max(0, Math.min(1, q[0] / -W[1])); P.push({ p: [W[0] * t, -q[0], W[2] * t], ru: q[1], rv: q[2], rv2: q[3], part: q[4] }); }
      const n0 = P.length;
      for (const q of [[0.08, 0.027, 0.0125, 0.0125], [0.045, 0.035, 0.0125, 0.014, 1], [0.008, 0.041, 0.012, 0.014], [-0.028, 0.042, 0.011, 0.012]]) if (!(q[4] && L)) P.push({ p: Hp(hx, 0.012, q[0]), ru: q[1], rv: q[2], rv2: q[3], part: GLOVE });
      if (L) { P[P.length - 1].part = SKIN; P.push({ p: Hp(hx, 0.004, -0.052), ru: 0.04, rv: 0.0105, part: SKIN }); P.push({ p: Hp(hx, -0.022, -0.06), ru: 0.038, rv: 0.009, part: SKIN }); }
      sweep(B, P, L ? 5 : 10, { cap0: 1, cap1: 1, rot: 0.5, uv: KT ? (part, a, r) => (part === ARM ? KT.limb('fore', a, L_UA - r.p[1]) : null) : U, col: L ? U : (p, am, j) => (j > n0 && Math.abs(am - 270) < 40 ? TRIM : p) }); art(B);      // 손등의 색 조각
      if (!L) {
        const fp = [[0.013, -0.02], [0.008, -0.048], [-0.014, -0.062], [-0.037, -0.053]], fr = [0.0098, 0.0095, 0.009, 0.0082];
        for (let i = 0; i < 4; i++) {                                                                                // 손가락(반장갑: 첫 마디까지 장갑)
          const x = hx - 0.0315 + 0.021 * i, k = i === 3 ? 0.82 : i === 0 ? 0.96 : 1.06;
          sweep(B, fp.map((q, m) => ({ p: Hp(x, fp[0][0] + (q[0] - fp[0][0]) * k, fp[0][1] + (q[1] - fp[0][1]) * k), ru: fr[m] * (i === 3 ? 0.9 : 1), part: m < 1 ? GLOVE : SKIN })), 4, { cap1: 1, rot: 0.5 });
        }
        const tb = [[-0.034, 0.01, 0.05], [-0.05, -0.002, 0.02], [-0.053, -0.022, -0.006], [-0.046, -0.04, -0.02]], trd = [0.0115, 0.011, 0.01, 0.0088];
        sweep(B, tb.map((q, m) => ({ p: Hp(hx + q[0], q[1], q[2]), ru: trd[m], part: m < 1 ? GLOVE : SKIN })), 4, { cap1: 1, rot: 0.5 });   // 엄지(안쪽)
      }
      return B;
    }
    // 몸통: 원점 = 엉덩이 관절 가운데. 등뼈를 따라 고리를 놓는다. u = 좌우, v = 배 쪽(90° = 배, 270° = 등)
    //   저지의 무늬·주머니·주름·번호는 그림(04d-kit.js)이 맡고, 여기서는 모양(뒷주머니의 볼록함, 어깨뼈, 뒤가 긴 밑단)만 만든다. 빕숏은 저지 밑으로
    function buildTorso(L) {
      const B = new Buf();
      // [t, 폭의 반, 배 쪽, 등 쪽, part, hi, 띠 종류, b]
      const st = [[0, 0.085, 0.05, 0.05, SHORTS], [0.06, 0.150, 0.095, 0.086, SHORTS, 1, U, [[240, 32, 0.008], [300, 32, 0.008]]], [0.15, 0.166, 0.104, 0.098, SHORTS, 0, U, [[238, 30, 0.006], [302, 30, 0.006]]],
        [0.215, 0.165, 0.107, 0.102, SHORTS, 1, 'tail'], [0.235, 0.164, 0.107, 0.103, SHORTS, 0, 'tail'], [0.28, 0.161, 0.108, 0.103, KIT], [0.297, 0.1595, 0.107, 0.102, KIT],
        [0.37, 0.153, 0.105, 0.100, KIT, 1, U, [[234, 17, 0.009], [270, 17, 0.011], [306, 17, 0.009]]], [0.44, 0.150, 0.104, 0.098, KIT, 1, U, [[270, 48, 0.006]]], [0.555, 0.158, 0.110, 0.099, KIT],
        [0.636, 0.166, 0.113, 0.100, KIT], [0.70, 0.175, 0.1135, 0.1005, KIT, 1, U, [[230, 24, 0.007], [310, 24, 0.007], [270, 13, -0.004]]], [0.76, 0.181, 0.112, 0.099, KIT, 0, U, [[230, 22, 0.011], [310, 22, 0.011], [270, 11, -0.005]]],
        [0.86, 0.187, 0.096, 0.087, KIT, 0, U, [[234, 24, 0.006], [306, 24, 0.006]]], [0.93, 0.150, 0.076, 0.074, KIT, 1], [0.972, 0.082, 0.060, 0.062, KIT], [1, 0.07, 0.055, 0.058, KIT]];
      const rings = [];
      for (const q of st) if (!(q[5] && L)) { const s = spine(q[0]); rings.push({ c: [0, s.y, -s.f], u: [1, 0, 0], v: [0, -s.tf, -s.ty], ru: q[1], rv: q[2], rv2: q[3], part: q[4], k: q[6], tt: q[0], b: L ? U : q[7] }); }
      loft(B, rings, 0, { ang: L ? [0, 27, 90, 153, 180, 207, 240, 270, 300, 333] : [0, 27, 48, 69, 90, 111, 132, 153, 180, 207, 228, 249, 270, 291, 312, 333], cap0: 1, cap1: 1, sq: 0.9,
        col: (p, am, j, k, r) => (r.k === 'tail' && am > 205 && am < 335 ? KIT : p), uv: KT ? (part, a, r) => (part === KIT ? KT.body(a, r.tt) : part === SHORTS ? KT.limb('hip', a, r.tt) : null) : U });
      return art(B);
    }
    // 묶은 머리: 헬멧 뒤에서 나와 등 위로 늘어진다(머리와 함께 움직인다). 안장 가방: 안장 뒤 밑에 매단다
    function buildPony(L) {
      const B = new Buf(), q = [[0, 0.056, 0.030, 0.012, 0.010, TRIM], [0, 0.060, 0.046, 0.021, 0.017, HAIR], [0, 0.066, 0.078, 0.026, 0.021, HAIR], [0, 0.058, 0.118, 0.025, 0.018, HAIR], [0, 0.041, 0.158, 0.019, 0.013, HAIR], [0, 0.026, 0.186, 0.007, 0.006, HAIR]];
      sweep(B, (L ? [q[0], q[2], q[3], q[5]] : q).map(r => ({ p: [r[0], r[1], r[2]], ru: r[3], rv: r[4], part: r[5] })), L ? 5 : 9, { cap0: 1, cap1: 1 });
      return B;
    }
    function buildBag(L) {
      const B = new Buf(), q = [[-0.487, 0.027, 0.018, 0.024, 0.913, BAG], [-0.478, 0.038, 0.027, 0.036, 0.913, BAG], [-0.455, 0.043, 0.031, 0.042, 0.912, WHITE], [-0.444, 0.043, 0.031, 0.042, 0.912, BAG], [-0.38, 0.037, 0.030, 0.036, 0.915, BAG], [-0.335, 0.02, 0.02, 0.018, 0.922, BAG]];
      loft(B, (L ? [q[1], q[2], q[3], q[5]] : q).map(r => ({ c: [0, r[4], -r[0]], u: [1, 0, 0], v: [0, -1, 0], ru: r[1], rv: r[3], rv2: r[2], part: r[5] })), L ? 6 : 12, { cap0: 1, cap1: 1, sq: 0.7, rot: 0.5 });
      return B;
    }
    // 머리: 원점 = 목 밑동(등뼈 끝). 얼굴(턱·코·귀)·머리카락·고글·통풍구가 패인 헬멧·턱끈
    function buildHead(L) {
      const B = new Buf(), hc = [0, 0.108, -0.082], hm = mat(hc, qx(-0.10)), HU = [1, 0, 0], HV = [0, 0, -1];
      tube(B, [0, -0.035, 0.03], [0, 0.085, -0.07], 0.054, 0.047, L ? 5 : 10, SKIN);                                  // 목
      // 머리통: 아래에서 위로 가는 고리. u = 좌우, v = 얼굴 쪽(90° = 얼굴, 270° = 뒤통수). [높이, 폭의 반, 앞, 뒤, 가운데를 뒤로, hi, 띠]
      const sk = [[-0.113, 0.03, 0.04, 0.02, -0.012, 0], [-0.094, 0.047, 0.074, 0.046, -0.004, 0], [-0.068, 0.063, 0.085, 0.07, 0, 1], [-0.036, 0.072, 0.088, 0.086, 0, 0, 'eye'], [0, 0.077, 0.089, 0.095, 0, 1, 'eye'], [0.03, 0.078, 0.09, 0.098, 0, 0], [0.066, 0.07, 0.08, 0.09, 0, 0]];
      loft(B, sk.filter(q => !(q[5] && L)).map(q => ({ c: [0, q[0], q[4]], u: HU, v: HV, ru: q[1], rv: q[2], rv2: q[3], part: SKIN, k: q[6], y: q[0] })), L ? 8 : 16,
        { cap0: 1, cap1: 1, m: hm, col: (p, am, j, k, r) => (r.y < -0.1 ? SKIN2 : am > 212 && am < 328 && r.y > -0.05 ? HAIR : L && r.k === 'eye' && am > 20 && am < 160 ? LENS : p) });
      if (!L) {
        tube(B, tp(hm, [0, -0.008, -0.087]), tp(hm, [0, -0.046, -0.1]), 0.006, 0.0125, 4, SKIN, { cap: 1 });         // 코
        for (const s of [-1, 1]) B.add(new THREE.SphereGeometry(1, 6, 4), SKIN2, mul(hm, mat([0.077 * s, -0.012, 0.012], qe(0, 0, -0.12 * s), [0.009, 0.024, 0.015])));   // 귀
        // 고글: 얼굴을 감싸는 한 장 렌즈와 윗테, 다리
        loft(B, [[-0.036, 0.075, 0.094, LENS], [-0.012, 0.0825, 0.1, LENS], [0.014, 0.083, 0.1, BLACK], [0.021, 0.0825, 0.0985, BLACK]].map(q => ({ c: [0, q[0], 0], u: HU, v: HV, ru: q[1], rv: q[2], part: q[3] })), 0,
          { ang: [8, 30, 50, 70, 90, 110, 130, 150, 172], open: 1, m: hm });
        for (const s of [-1, 1]) box(B, 0.004, 0.009, 0.06, BLACK, mul(hm, mat([0.0815 * s, 0.006, 0.012])));
      }
      // 헬멧: 앞에서 뒤로 가는 아치. u = 좌우, v = 위. 통풍구는 길이 방향으로 패인 골. [z, 폭의 반, 높이, 가운데 높이, 골 깊이, hi]
      const hl = mul(hm, mat([0, 0.047, 0.004], qx(-0.04)));
      const hz = [[-0.125, 0.03, 0.02, 0.014, 0, 0], [-0.109, 0.063, 0.046, 0.006, 0, 1], [-0.085, 0.083, 0.074, 0, 0.005, 0], [-0.03, 0.098, 0.099, -0.006, 0.008, 1], [-0.012, 0.1, 0.103, -0.008, 0.008, 0],
        [0.05, 0.099, 0.1, -0.019, 0.008, 1], [0.085, 0.09, 0.087, -0.031, 0.005, 0], [0.117, 0.07, 0.062, -0.04, 0, 1], [0.139, 0.04, 0.034, -0.034, 0, 0]];
      const ang = L ? [-20, 12, 24, 43, 57, 71, 84, 96, 109, 123, 137, 156, 168, 200] : [-20, 0, 12, 24, 34, 43, 57, 64, 71, 84, 90, 96, 109, 116, 123, 137, 146, 156, 168, 180, 200];
      const floor = (a) => a === 12 || a === 24 || a === 43 || a === 57 || a === 71 || a === 84 || a === 96 || a === 109 || a === 123 || a === 137 || a === 156 || a === 168;
      const vent = (am) => { const d = Math.abs(am - 90); return Math.abs(d - 12.5) < 2 ? 1 : Math.abs(d - 40) < 2 ? 2 : Math.abs(d - 72) < 2 ? 3 : 0; };      // 가운데 쌍 · 그 옆 쌍 · 옆통수 쌍
      loft(B, hz.filter(q => !(q[5] && L)).map((q, j) => ({ c: [0, q[3], q[0]], u: [1, 0, 0], v: [0, 1, 0], ru: q[1], rv: q[2], part: HKIT, z: q[0], f: L || !q[4] ? U : (k, a) => (floor(a) ? 1 - q[4] / 0.1 : 1) })), 0,
        { ang, open: 1, cap0: 1, cap1: 1, under: VENT, m: hl, col: (p, am, j, k, r) => {
          const vt = vent(am), z = r.z;
          if (vt && z > -0.09 && z < 0.08 && !(z > -0.04 && z < -0.02) && !(vt === 3 && (z < -0.02 || z > 0.04)) && !(vt === 2 && z > 0.04)) return VENT;
          if (!L && (am < 0 || am > 180)) return HELM2;                                                              // 아래 테두리
          return p;
        }, uv: KT ? (part, a, r) => (part === HKIT ? KT.uv('head', (a + 20) / 220, (r.z + 0.125) / 0.264) : null) : U });
      if (!L) {
        tube(B, tp(hm, [0, 0.0, 0.092]), tp(hm, [0, -0.004, 0.106]), 0.014, 0.012, 7, DARK, { cap: 1 });             // 뒤통수 조임 다이얼
        const strap = (a, b) => tube(B, tp(hm, a), tp(hm, b), 0.0065, 0.0065, 4, STRAP, { sx: 0.3 });
        for (const s of [-1, 1]) {                                                                                   // 턱끈: 귀 앞뒤에서 내려와 귀 밑에서 만나 턱 밑으로
          strap([0.08 * s, 0.022, -0.04], [0.079 * s, -0.05, 0.0]); strap([0.08 * s, 0.014, 0.05], [0.079 * s, -0.05, 0.0]); strap([0.079 * s, -0.05, 0.0], [0.046 * s, -0.104, -0.04]);
        }
        strap([-0.046, -0.104, -0.04], [0.046, -0.104, -0.04]);
      }
      return B;
    }

    /* --- 캐시: 도형은 lod 별로 한 번, 재질은 lod 별로 3개 --- */
    const GEO = [null, null], MAT = [null, null];
    function geos(L) {
      if (!GEO[L]) {
        const G = GEO[L] = { frame: buildFrame(L).done(), front: buildFront(L).done(), wheel: buildWheel(L).done(), crank: buildCrank(L).done(), torso: buildTorso(L).done(), head: buildHead(L).done(), pony: buildPony(L).done(), bag: buildBag(L).done() };
        const two = (name, b) => { G[name + '0'] = b.done(); G[name + '1'] = b.mirror().done(); };      // 0 = 오른쪽, 1 = 왼쪽
        two('shoe', buildShoe(L)); two('thigh', buildThigh(L)); two('shin', buildShin(L)); two('uarm', buildUArm(L)); two('farm', buildFArm(L));
      }
      return GEO[L];
    }
    function mats(L) {
      if (!MAT[L]) {
        if (L) { const m = new THREE.MeshLambertMaterial({ vertexColors: true }); MAT[L] = { body: m, gloss: m, head: m }; }
        else MAT[L] = { body: new THREE.MeshStandardMaterial({ vertexColors: true, roughness: 0.78, metalness: 0 }), gloss: new THREE.MeshStandardMaterial({ vertexColors: true, roughness: 0.34, metalness: 0 }),
          head: new THREE.MeshStandardMaterial({ vertexColors: true, roughness: 0.5, metalness: 0 }) };
      }
      return MAT[L];
    }
    const FIXED = { [BLACK]: '#131417', [DARK]: '#2b2e35', [SILVER]: '#c6ccd4', [WHITE]: '#eeeeee', [GLOVE]: '#1b1d22', [RED]: '#e5383b', [VENT]: '#15161a', [HAIR]: '#2b211b', [DECAL]: '#d5d9df', [SPOKE]: '#858c96', [TYRE]: '#0f1012',
      [SOCK]: '#f1f1ee', [SHOE]: '#f3f3f1', [SHOE2]: '#c3c8cf', [SOLE]: '#17181b', [STRAP]: '#1d1f24', [TAPE]: '#25272c', [RIM]: '#1a1c20', [CHAIN]: '#555a63', [ROTOR]: '#aab0b9', [SCREEN]: '#8fd6ea', [CLEAT]: '#e0b63a', [BOTTLE]: '#e8ecf0', [SADDLE]: '#131417', [BAG]: '#24272e' };
    const OWN = { sock: SOCK, shoe: SHOE, glove: GLOVE, rim: RIM, tape: TAPE, saddle: SADDLE, hair: HAIR, bike2: DECAL, bottle: BOTTLE };      // 라이더마다 바꿀 수 있는 색
    const DEF = { jersey: '#ff8a1f', shorts: '#16181d', helmet: '#f4f4f4', skin: '#e2b08e', bike: '#20242c' };
    const C_WHITE = new THREE.Color('#ffffff'), C_NAVY = new THREE.Color('#141c2c'), C_DARK = new THREE.Color('#23262d');

    // 계산용 (update 에서 새로 만들지 않으려고 한 번만 만든다. 라이더끼리 같이 써도 된다 — update 는 한 번에 하나씩 돈다)
    const _d = new THREE.Vector3(), _e = new THREE.Vector3(), _x = new THREE.Vector3(), _y = new THREE.Vector3(), _z = new THREE.Vector3();
    const _hip = new THREE.Vector3(), _knee = new THREE.Vector3(), _sh = new THREE.Vector3(), _hands = [new THREE.Vector3(), new THREE.Vector3()], _elb = new THREE.Vector3();
    const _ank = [new THREE.Vector3(), new THREE.Vector3()], _pole = new THREE.Vector3();
    const O3 = p3(HTt), AXIS = new THREE.Vector3(0, -HD[1], HD[0]).normalize();              // 조향축(위쪽)
    const grip = (x, f, y) => [1, -1].map(s => new THREE.Vector3(x * s - O3[0], y - O3[1], -f - O3[2]));
    const GRIPL = grip(BARX * 1.01, GRIP[0], GRIP[1]), GDROP = grip(BARX * 1.01, BARC[0] + 0.052, BARC[1] - 0.092), GTOP = grip(0.125, BARC[0] + 0.002, BARC[1] + 0.034);      // 손 자리: 후드, 드롭(낮게), 바 위쪽(세워서)
    const SHO = (() => { const s = spine(SH_T), f = s.f + s.ty * SH_V, y = s.y - s.tf * SH_V; return [1, -1].map(k => new THREE.Vector3(SH_X * k, y, -f)); })();
    const NECK = (() => { const s = spine(1); return new THREE.Vector3(0, s.y, -s.f); })();
    const LEGMAX = (L_TH + L_SH) * 0.985, ARMMAX = 0.97;
    const FOOT_X = 0.29, FOOT_F = 0.085;                                                     // 서서 기다릴 때 땅에 딛는 발의 자리(좌우, 앞)
    const soles = []; const soleY = (L) => { if (soles[L] === undefined) { const p = geos(L).shoe0.pos; let m = 0; for (let k = 0; k < p.count; k++) m = Math.min(m, p.getY(k)); soles[L] = -m; } return soles[L]; };      // 신발 바닥이 땅에 닿는 높이

    // 두 마디 IK: 뿌리 A, 끝 T, 길이 l1·l2, 굽는 쪽 pole → 가운데 관절 J. 닿지 않으면 끝을 당겨 온다(T 를 고친다). 반환 = 거리 / 다 편 길이
    function ik(A, T, l1, l2, pole, J) {
      _d.subVectors(T, A); let d = _d.length(); const r = d / (l1 + l2), mx = (l1 + l2) * 0.999;
      if (d > mx) { _d.multiplyScalar(mx / d); d = mx; T.addVectors(A, _d); }
      _d.multiplyScalar(1 / d);
      const a = (l1 * l1 - l2 * l2 + d * d) / (2 * d), h = Math.sqrt(Math.max(0, l1 * l1 - a * a));
      _e.copy(pole).addScaledVector(_d, -pole.dot(_d)).normalize();
      J.copy(A).addScaledVector(_d, a).addScaledVector(_e, h);
      return r;
    }
    // 마디 메시를 A(위 관절) → B(아래 관절) 로 놓는다. 좌우 축은 되도록 그대로 둔다
    function bone(m, A, B) {
      _y.subVectors(A, B).normalize(); _x.set(1, 0, 0).addScaledVector(_y, -_y.x).normalize(); _z.crossVectors(_x, _y);
      m.matrix.set(_x.x, _y.x, _z.x, A.x, _x.y, _y.y, _z.y, A.y, _x.z, _y.z, _z.z, A.z, 0, 0, 0, 1);
      m.matrixWorldNeedsUpdate = true;
    }

    function make(opts) {
      opts = opts || {};
      const L = opts.lod ? 1 : 0, G = geos(L), M = mats(L), pal = [], own = [], meshes = [];
      for (let k = 0; k < NPART; k++) pal.push(new THREE.Color(FIXED[k] || '#888888'));
      const col = Object.assign({}, DEF);
      // 이 라이더의 도형: 자리·법선·색인은 함께 쓰고 색만 따로
      const geo = (name) => {
        const s = G[name], g = new THREE.BufferGeometry();
        g.setAttribute('position', s.pos); g.setAttribute('normal', s.nrm); g.setAttribute('uv', s.uv); g.setIndex(s.idx);
        g.setAttribute('color', new THREE.BufferAttribute(new Float32Array(s.part.length * 3), 3));
        g.userData.part = s.part; own.push(g); return g;
      };
      const mesh = (g, mk, parent, fixed) => {
        const o = new THREE.Mesh(g, M[mk]); o.castShadow = true; o.userData.mk = mk;
        if (fixed) o.matrixAutoUpdate = false;
        parent.add(o); meshes.push(o); return o;
      };
      const pair = (name, mk, parent, fixed) => [mesh(geo(name + '0'), mk, parent, fixed), mesh(geo(name + '1'), mk, parent, fixed)];
      const group = new THREE.Group(), roll = new THREE.Group(), bike = new THREE.Group(), steer = new THREE.Group();
      group.add(roll); roll.add(bike); bike.add(steer);
      const gW = geo('wheel');
      mesh(geo('frame'), 'gloss', bike);
      const rear = mesh(gW, 'gloss', bike); rear.position.set(0, RA[1], -RA[0]);
      steer.position.set(O3[0], O3[1], O3[2]);
      mesh(geo('front'), 'gloss', steer);
      const front = mesh(gW, 'gloss', steer); front.position.set(0, FA[1] - O3[1], -FA[0] - O3[2]);
      const crank = mesh(geo('crank'), 'gloss', bike); crank.position.set(0, BB[1], -BB[0]);
      const shoe = pair('shoe', 'gloss', bike);
      const thigh = pair('thigh', 'body', roll, 1), shin = pair('shin', 'body', roll, 1), uarm = pair('uarm', 'body', roll, 1), farm = pair('farm', 'body', roll, 1);
      const torso = mesh(geo('torso'), 'body', roll);
      const head = mesh(geo('head'), 'head', torso); head.position.copy(NECK);
      let tris = 0; for (const o of meshes) tris += o.geometry.index.count / 3;
      const opts2 = [mesh(geo('pony'), 'body', head), mesh(geo('bag'), 'gloss', bike)]; opts2.forEach((o, k) => { o.userData.opt = 1 << k; o.visible = false; });      // 골라 붙이는 것들

      const R = {
        group, lod: L, tris, meshes: meshes.length - opts2.length, wheels: [rear, front], reach: [0, 0, 0, 0],            // reach = 다리(오·왼)·팔(오·왼)이 얼마나 펴졌나 (1 = 다 폄). 검사용
        setColors(c) {
          Object.assign(col, c || {});
          const j = pal[JERSEY].set(col.jersey), lum = 0.2126 * j.r + 0.7152 * j.g + 0.0722 * j.b;
          pal[SHORTS].set(col.shorts); pal[HELMET].set(col.helmet); pal[SKIN].set(col.skin); pal[FRAME].set(col.bike);
          for (const k in FIXED) pal[k].set(FIXED[k]);
          for (const k in OWN) if (col[k]) pal[OWN[k]].set(col[k]);
          if (col.shoe) pal[SHOE2].copy(pal[SHOE]).multiplyScalar(0.7);
          pal[KIT].copy(col.kit ? C_WHITE : j); pal[HKIT].copy(col.kit ? C_WHITE : pal[HELMET]);                            // 그림을 입으면 색은 그림이 낸다
          pal[ARM].set(col.arm || col.skin); pal[LEG].set(col.leg || col.skin);                                            // 긴소매·긴바지
          pal[TRIM].copy(j); pal[HEM].copy(j).multiplyScalar(0.62); pal[ACCENT].set(lum > 0.55 ? '#23262d' : '#f3f3f3');   // 밝은 저지에는 어두운 띠
          pal[JSIDE].copy(j).multiplyScalar(0.72); pal[JLITE].copy(j).lerp(C_WHITE, 0.3);                                   // 옆구리 판은 조금 어둡게, 가슴 띠는 조금 밝게
          pal[LENS].copy(j).multiplyScalar(0.3).lerp(C_NAVY, 0.55);                                                        // 고글 렌즈: 저지 색이 살짝 도는 어두운 색
          const h = pal[HELMET], hl = 0.2126 * h.r + 0.7152 * h.g + 0.0722 * h.b;
          pal[HELM2].copy(h).lerp(hl > 0.45 ? C_DARK : C_WHITE, hl > 0.45 ? 0.72 : 0.3);
          pal[SKIN2].copy(pal[SKIN]).multiplyScalar(0.84); pal[SHORT2].copy(pal[SHORTS]).lerp(C_WHITE, 0.09);
          if (col.aero) pal[VENT].copy(h).multiplyScalar(0.8);                                                             // 통풍구가 막힌 에어로 헬멧
          for (let k = 0; k < ARTS.length; k++) pal[ART + k].copy(col.kit ? C_WHITE : pal[ARTS[k]]);
          if (col.ghost) for (const p of pal) p.set(col.ghost);                                 // 고스트: 한 가지 색
          for (const g of own) {
            const a = g.attributes.color, arr = a.array, pt = g.userData.part;
            for (let k = 0, n = pt.length; k < n; k++) { const p = pal[pt[k]]; arr[k * 3] = p.r; arr[k * 3 + 1] = p.g; arr[k * 3 + 2] = p.b; }
            a.needsUpdate = true;
          }
          return R;
        },
        // 저지 그림을 입힌다(부품 모델로 그리는 라이더만). 그림이 다르면 재질도 따로여야 해서 이 라이더의 재질을 만든다
        setMap(tx) {
          if (!R._kit) { if (!tx) return R; R._kit = { body: M.body.clone() }; R._kit.gloss = M.gloss === M.body ? R._kit.body : M.gloss.clone(); R._kit.head = M.head === M.body ? R._kit.body : M.head.clone(); }
          for (const k in R._kit) { if (!R._kit[k].map !== !tx) R._kit[k].needsUpdate = true; R._kit[k].map = tx || null; }
          for (const o of meshes) o.material = R._kit[o.userData.mk];
          return R;
        },
        setOpt(bits) { for (const o of opts2) o.visible = !!((bits | 0) & o.userData.opt); return R; },
        // 반투명(고스트·가까이서 흐려지기). 함께 쓰는 재질을 건드리지 않게 이 라이더만의 재질로 바꾼다
        setOpacity(a) {
          if (a >= 1 && !R._own) return R;
          if (!R._own) { R._own = { body: M.body.clone() }; R._own.gloss = M.gloss === M.body ? R._own.body : M.gloss.clone(); R._own.head = M.head === M.body ? R._own.body : M.head.clone(); for (const k in R._own) { R._own[k].transparent = true; R._own[k].depthWrite = false; } }
          for (const o of meshes) { o.material = (a >= 1 ? R._kit || M : R._own)[o.userData.mk]; o.castShadow = a >= 1; }
          R._own.body.opacity = R._own.gloss.opacity = R._own.head.opacity = a;
          return R;
        },
        update(o) {
          const th = o.phase || 0, st = o.stand > 0 ? (o.stand < 1 ? o.stand : 1) : 0, ef = o.effort === undefined ? 0.6 : o.effort, eh = ef > 1 ? ef - 1 : 0, sit = 1 - st, low = (o.low || 0) * sit, joy = o.cheer || 0, two = o.arms !== 1, wt = o.wait > 0 ? (o.wait < 1 ? o.wait * o.wait * (3 - 2 * o.wait) : 1) : 0, wf = o.foot ? 0 : 1, wg = wf ? -1 : 1, rd = 1 - wt;      // wt: 멈춰 서서 한 발을 땅에 딛고 기다린다(0~1). wf: 딛는 발(0 오른발, 1 왼발). joy: 완주한 뒤의 만세(0~1). 두 팔을 들거나(two), 한 팔만 들고 다른 손은 핸들에 둔다
          const c1 = Math.cos(th), s1 = Math.sin(th), cP = Math.cos(th - 0.3), sQ = Math.sin(th - 0.3), c2 = Math.cos(2 * th - 0.4);
          // 일어서면 자전거가 내리밟는 발 반대쪽으로 넘어간다(오른발이 맨 아래일 때 왼쪽으로 가장 많이). rock: + = 오른쪽
          const rock = -(0.095 * st + 0.006 * ef * sit) * Math.sin(th + 0.2) * rd + wg * 0.075 * wt, sr = Math.sin(rock), cr = Math.cos(rock);
          roll.rotation.z = -(o.lean || 0);
          bike.rotation.z = -rock; bike.updateMatrix();
          steer.quaternion.setFromAxisAngle(AXIS, -(o.steer || 0)); steer.updateMatrix();
          rear.rotation.x = front.rotation.x = -(o.wheel || 0);
          crank.rotation.x = -th;
          // 발: 페달 위. 내리밟을 때는 뒤꿈치가 내려가고(발이 평평해지고), 올라올 때는 발끝을 숙인다. 힘을 줄수록 발목을 더 쓴다
          const pit0 = (16 + 10 * st + 2 * ef) * D2R, pitA = (6.5 + 3 * ef) * D2R;
          for (let k = 0; k < 2; k++) {
            const sg = k ? -1 : 1, dn = wt > 0 && k === wf; let pf = BB[0] + CRANK * c1 * sg, py = BB[1] - CRANK * s1 * sg, ax = sg * PEDAL_X, pit = pit0 - pitA * cP * sg;
            if (dn) { const gx = sg * FOOT_X, gy = soleY(L); ax = lerp(ax, gx * cr - gy * sr, wt); py = lerp(py, gx * sr + (gy - 0.007) * cr, wt) + 0.06 * Math.sin(Math.PI * wt); pf = lerp(pf, FOOT_F, wt); pit *= rd; }      // 페달과 땅 사이를 오간다(자전거가 기운 만큼 되돌려 놓는다)
            const cp = Math.cos(pit), sp = Math.sin(pit);
            shoe[k].position.set(ax, py, -pf); shoe[k].rotation.set(-pit, 0, dn ? rock * wt : 0);
            const af = pf - ANK_B * cp + ANK_U * sp, ay = py + ANK_B * sp + ANK_U * cp;
            _ank[k].set(ax * cr + ay * sr, -ax * sr + ay * cr, -af);                              // 자전거가 기운 만큼 발목도 옮긴다
          }
          // 엉덩이: 일어서면 앞으로·위로(크랭크가 수직일 때 가장 높다), 몸은 자전거와 반대쪽에 남는다. 다리가 다 펴지지 않게 높이를 누른다
          //   앉아서 밟을 때는 내리밟는 쪽 골반이 살짝 내려가고 그쪽으로 조금 실린다(힘을 줄수록)
          const tip = 0.005 * ef * sit * sQ * rd, hx = -rock * 0.32 * rd + 0.004 * ef * sit * sQ * rd + wg * 0.05 * wt, hz = -(HIP[0] + 0.175 * st * rd + 0.27 * wt); let hy = HIP[1] + (0.043 - 0.012 * Math.cos(2 * th)) * st;
          for (let k = 0; k < 2; k++) {
            const sg = k ? -1 : 1, dx = _ank[k].x - (hx + sg * HIP_X), dz = _ank[k].z - hz, lim = LEGMAX * LEGMAX - dx * dx - dz * dz;
            if (lim > 0) { const top = _ank[k].y + Math.sqrt(lim) + sg * tip; if (hy > top) hy = top; }
          }
          for (let k = 0; k < 2; k++) {
            const sg = k ? -1 : 1;
            _hip.set(hx + sg * HIP_X, hy - sg * tip, hz); _pole.set(sg * (0.1 + 0.05 * st), 0.3, -1);            // 무릎은 앞으로, 살짝 바깥으로
            R.reach[k] = ik(_hip, _ank[k], L_TH, L_SH, _pole, _knee);
            bone(thigh[k], _hip, _knee); bone(shin[k], _knee, _ank[k]);
          }
          // 몸통: 힘을 줄수록 낮게·더 흔들리고(페달 한 바퀴에 두 번 끄덕이고, 내리밟는 쪽 어깨가 내려간다), 일어서면 세운다
          let pitch = 0.24 * st - (ef - 0.6) * 0.07 * (1 - 0.6 * st) + (0.011 * ef + 0.012 * eh) * c2 - (low > 0 ? 0.23 : 0.24) * low + (two ? 0.62 : 0.26) * joy;
          if (wt) pitch = lerp(pitch, 0.46, wt);      // 탑튜브 앞에 서서 몸을 세우고 핸들을 짚는다
          const troll = (0.02 * ef + 0.03 * eh) * sit * Math.sin(th + 0.4) + 0.45 * rock * rd, tyaw = (0.021 * ef + 0.02 * eh) * c1 * rd;   // troll: + = 오른쪽 어깨가 내려간다
          torso.position.set(hx, hy, hz); torso.rotation.set(pitch, tyaw, -troll); torso.updateMatrix();
          for (let k = 0; k < 2; k++) _hands[k].copy(GRIPL[k]).lerp((low > 0 ? GDROP : GTOP)[k], Math.abs(low)).applyMatrix4(steer.matrix).applyMatrix4(bike.matrix);
          // 팔이 모자라면(손이 핸들에서 떨어진다) 그만큼 몸을 숙인다
          const far = Math.max(_sh.copy(SHO[0]).applyMatrix4(torso.matrix).distanceTo(_hands[0]), _sh.copy(SHO[1]).applyMatrix4(torso.matrix).distanceTo(_hands[1])) / (L_UA + L_FA);
          if (far > ARMMAX && !(joy && two)) { pitch -= (far - ARMMAX) * 1.35; torso.rotation.x = pitch; torso.updateMatrix(); }
          if (joy) for (let k = two ? 0 : 1; k < 2; k++) { const sg = k ? -1 : 1, pm = Math.sin((o.joyT || 0) * 7) * 0.05; _sh.copy(SHO[k]).applyMatrix4(torso.matrix); _hip.set(sg * (two ? 0.42 : 0.2), 0.86 + pm, -0.16 - pm).normalize().multiplyScalar((L_UA + L_FA) * 0.95).add(_sh); _hands[k].lerp(_hip, joy); }
          // 머리는 앞을 본다(몸이 흔들려도 수평을 지킨다). 힘들면 숙이고, 몸통보다 한 박자 늦게 끄덕인다
          head.rotation.set(-pitch * 0.8 - (ef - 0.6) * 0.14 + (0.014 * ef + 0.02 * eh) * Math.cos(2 * th - 1.3) * rd, -tyaw * 0.8 + (o.look || 0), troll * 0.8);      // look: 고개를 왼쪽으로 돌린 각도
          for (let k = 0; k < 2; k++) {
            const sg = k ? -1 : 1;
            _sh.copy(SHO[k]).applyMatrix4(torso.matrix);
            _pole.set(sg * (0.5 + 0.2 * st + 0.5 * joy), -0.7 + 0.6 * joy, 0.35 + 0.25 * joy);                                         // 팔꿈치는 아래로, 조금 바깥으로(일어서면 더 벌린다)
            R.reach[2 + k] = ik(_sh, _hands[k], L_UA, L_FA, _pole, _elb);
            bone(uarm[k], _sh, _elb); bone(farm[k], _elb, _hands[k]);
          }
          return R;
        },
        dispose() {
          if (group.parent) group.parent.remove(group);
          for (const g of own) { g.deleteAttribute('position'); g.deleteAttribute('normal'); g.deleteAttribute('uv'); g.setIndex(null); g.dispose(); }   // 함께 쓰는 버퍼는 남기고 색만 버린다
          for (const s of [R._own, R._kit]) if (s) { s.body.dispose(); s.gloss.dispose(); s.head.dispose(); }
        }
      };
      R.setColors(opts); if (opts.map) R.setMap(opts.map); if (opts.opt) R.setOpt(opts.opt);
      if (opts.opacity !== undefined && opts.opacity < 1) R.setOpacity(opts.opacity);
      R.update({ phase: 0.6 });
      return R;
    }
    return { make, mats };
  };
  const get = () => core || (core = boot());
  // materials(lod) → { body, gloss, head }: 모든 라이더가 함께 쓰는 재질(거칠기 따위를 손볼 때)
  return { WHEEL_R, CRANK, make: (opts) => get().make(opts), materials: (lod) => get().mats(lod ? 1 : 0) };
})();
