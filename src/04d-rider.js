/* ===== 3D 라이더와 로드바이크 (three.js r159, 전부 코드로 만든 모델) =====
   T3Rider.make(opts) → { group, update(o), setColors(c), setOpacity(a), dispose(), reach, tris }
   group 원점 = 두 바퀴가 땅에 닿는 점의 가운데. 앞 = -Z, 위 = +Y, 오른쪽 = +X, 단위 m.
   - 모양(꼭짓점·법선)은 lod 별로 한 번만 만들어 모든 라이더가 함께 쓰고, 색만 라이더마다 꼭짓점 색으로 따로 둔다.
     그래서 재질은 lod 마다 2개(몸·자전거)뿐이고 색을 바꿔도 재질을 새로 만들지 않는다. 라이더 한 명 = 메시 17개(그리기 호출 17번).
   - 다리·팔은 두 마디 IK: 엉덩이·어깨는 몸에, 발·손은 페달·핸들에 붙어 있고 무릎·팔꿈치 자리를 매 프레임 푼다.
   - update() 는 새 객체를 만들지 않는다(60 fps 로 여러 명을 움직인다). */
const T3Rider = (() => {
  const PI = Math.PI, D2R = PI / 180, WHEEL_R = 0.34, CRANK = 0.1725;
  // three.min.js 는 defer 로 늦게 온다. 이 파일이 읽힐 때는 THREE 가 아직 없으므로, 처음 make() 할 때 한꺼번에 준비한다
  let core = null;
  const boot = () => {
    // 부위 번호 = 팔레트 칸
    const JERSEY = 0, SHORTS = 1, HELMET = 2, SKIN = 3, FRAME = 4, BLACK = 5, DARK = 6, SILVER = 7, WHITE = 8, ACCENT = 9,
      GLOVE = 10, RED = 11, VENT = 12, HAIR = 13, TRIM = 14, HEM = 15, DECAL = 16, SPOKE = 17, TYRE = 18, NPART = 19;

    /* --- 치수: 옆에서 본 좌표 [f 앞쪽, y 위]. three 좌표로는 p3() 로 바꾼다 --- */
    const p3 = (a, x) => [x || 0, a[1], -a[0]];
    const along = (a, d, t) => [a[0] + d[0] * t, a[1] + d[1] * t];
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
    function Buf() { this.p = []; this.n = []; this.c = []; this.i = []; }
    // three 도형을 행렬 m 으로 옮겨 붙인다. part = 부위 번호 | 꼭짓점별 배열 | (x, y, z) => 번호 (옮기기 전 좌표)
    Buf.prototype.add = function (g, part, m) {
      const P = g.attributes.position, base = this.p.length / 3, fn = typeof part === 'function', ar = Array.isArray(part);
      for (let k = 0; k < P.count; k++) this.c.push(fn ? part(P.getX(k), P.getY(k), P.getZ(k)) : ar ? part[k] : part);
      if (m) g.applyMatrix4(m);
      const N = g.attributes.normal, I = g.index;
      for (let k = 0; k < P.count; k++) { this.p.push(P.getX(k), P.getY(k), P.getZ(k)); this.n.push(N.getX(k), N.getY(k), N.getZ(k)); }
      if (I) for (let k = 0; k < I.count; k++) this.i.push(base + I.getX(k)); else for (let k = 0; k < P.count; k++) this.i.push(base + k);
      g.dispose(); return this;
    };
    Buf.prototype.done = function () {
      return { pos: new THREE.BufferAttribute(new Float32Array(this.p), 3), nrm: new THREE.BufferAttribute(new Float32Array(this.n), 3),
        idx: new THREE.BufferAttribute(new Uint16Array(this.i), 1), part: new Uint8Array(this.c), tris: this.i.length / 3 };
    };
    const YAX = new THREE.Vector3(0, 1, 0), XAX = new THREE.Vector3(1, 0, 0);
    const mat = (p, q, s) => new THREE.Matrix4().compose(new THREE.Vector3(p[0], p[1], p[2]), q || new THREE.Quaternion(), s ? new THREE.Vector3(s[0], s[1], s[2]) : new THREE.Vector3(1, 1, 1));
    const qx = (a) => new THREE.Quaternion().setFromAxisAngle(XAX, a);
    const qe = (x, y, z) => new THREE.Quaternion().setFromEuler(new THREE.Euler(x, y, z));
    // a → b 로 가는 관(굵기 r1 → r2). o.sx·o.sz 로 단면을 납작하게(sx = 좌우), o.cap 끝 막기
    function tube(B, a, b, r1, r2, seg, part, o) {
      o = o || {};
      const d = new THREE.Vector3(b[0] - a[0], b[1] - a[1], b[2] - a[2]), len = d.length();
      const q = new THREE.Quaternion().setFromUnitVectors(YAX, d.normalize());
      B.add(new THREE.CylinderGeometry(r2, r1, len, seg, 1, !o.cap), part, mat([(a[0] + b[0]) / 2, (a[1] + b[1]) / 2, (a[2] + b[2]) / 2], q, [o.sx || 1, 1, o.sz || 1]));
    }
    // 고리를 차례로 이어 겉면을 만든다. 고리 = { c, u, v, ru, rv, rv2, part, part2, pk }
    //   점 = c + u·ru·cos a + v·(sin a ≥ 0 ? rv : rv2)·sin a.  고리가 나아가는 방향이 u×v 여야 겉이 바깥을 본다.
    //   part2 가 있으면 같은 자리에 고리를 하나 더 둬서 색 경계가 번지지 않게 한다. o.sq < 1 이면 단면이 네모에 가까워진다.
    function loft(B, rings, seg, o) {
      o = o || {};
      const e = o.sq || 1, pos = [], prt = [], idx = [], dup = [];
      const put = (r, part) => {
        const b = pos.length / 3, c = r.c, u = r.u, v = r.v;
        for (let k = 0; k < seg; k++) {
          const a = (k + (o.rot || 0)) / seg * 2 * PI; let ca = Math.cos(a), sa = Math.sin(a);
          if (e !== 1) { ca = Math.sign(ca) * Math.pow(Math.abs(ca), e); sa = Math.sign(sa) * Math.pow(Math.abs(sa), e); }
          const x = r.ru * ca, y = (sa < 0 && r.rv2 !== undefined ? r.rv2 : r.rv) * sa;
          pos.push(c[0] + u[0] * x + v[0] * y, c[1] + u[1] * x + v[1] * y, c[2] + u[2] * x + v[2] * y);
          prt.push(r.pk ? r.pk(k, part) : part);
        }
        return b;
      };
      let prev = -1, first = 0;
      for (const r of rings) {
        let b = put(r, r.part);
        if (prev >= 0) for (let k = 0; k < seg; k++) { const k1 = (k + 1) % seg; idx.push(prev + k, prev + k1, b + k, prev + k1, b + k1, b + k); }
        else first = b;
        if (r.part2 !== undefined) { const b2 = put(r, r.part2); dup.push(b, b2); b = b2; }
        prev = b;
      }
      const cap = (r, b, flip, part) => {
        const cv = pos.length / 3; pos.push(r.c[0], r.c[1], r.c[2]); prt.push(part);
        for (let k = 0; k < seg; k++) { const k1 = (k + 1) % seg; if (flip) idx.push(cv, b + k1, b + k); else idx.push(cv, b + k, b + k1); }
      };
      if (o.cap0) cap(rings[0], first, true, rings[0].part);
      if (o.cap1) { const r = rings[rings.length - 1]; cap(r, prev, false, r.part2 !== undefined ? r.part2 : r.part); }
      const g = new THREE.BufferGeometry();
      g.setAttribute('position', new THREE.BufferAttribute(new Float32Array(pos), 3)); g.setIndex(idx); g.computeVertexNormals();
      const N = g.attributes.normal, v = new THREE.Vector3();
      for (let d = 0; d < dup.length; d += 2) for (let k = 0; k < seg; k++) {      // 색 경계에서 겹친 고리는 법선을 같게 (접힌 자국이 안 보이게)
        const a = dup[d] + k, b = dup[d + 1] + k;
        v.set(N.getX(a) + N.getX(b), N.getY(a) + N.getY(b), N.getZ(a) + N.getZ(b)).normalize(); N.setXYZ(a, v.x, v.y, v.z); N.setXYZ(b, v.x, v.y, v.z);
      }
      B.add(g, prt, o.m);
    }
    // 길(점들)을 따라가는 관
    function sweep(B, pts, r, seg, part, cap) {
      const rings = [], t = new THREE.Vector3(), u = new THREE.Vector3(1, 0.02, 0.01), v = new THREE.Vector3();
      for (let k = 0; k < pts.length; k++) {
        const a = pts[Math.max(0, k - 1)], b = pts[Math.min(pts.length - 1, k + 1)];
        t.set(b[0] - a[0], b[1] - a[1], b[2] - a[2]).normalize();
        u.addScaledVector(t, -u.dot(t)).normalize(); v.crossVectors(t, u);          // u 는 앞 고리의 것을 물려받아 꼬이지 않게
        rings.push({ c: pts[k], u: u.toArray(), v: v.toArray(), ru: r, rv: r, part });
      }
      loft(B, rings, seg, { cap0: cap, cap1: cap });
    }
    // 팔다리 한 마디: 위 관절이 원점, 아래 관절이 (0,-L,0), +z 가 굽히는 쪽(오금·종아리·손바닥)
    //   st = [s(위 관절에서 내려온 거리), rx, rz, cz, part, part2, hi(가까운 모델에만)]
    function limb(st, seg, L) {
      const B = new Buf(), rings = [];
      for (const q of st) if (!(q[6] && L)) rings.push({ c: [0, -q[0], q[3] || 0], u: [1, 0, 0], v: [0, 0, 1], ru: q[1], rv: q[2], part: q[4], part2: q[5] });
      loft(B, rings, seg, { cap0: 1, cap1: 1 });
      return B.done();
    }
    const U = undefined;

    /* --- 부품 (L = lod: 0 가까이, 1 멀리) --- */
    function buildFrame(L) {
      const B = new Buf(), n = L ? 4 : 8, T = (a, b, r1, r2, part, o) => tube(B, a, b, r1, r2, n, part, o);
      T(p3(BB), p3(ST), 0.020, 0.0175, FRAME, { sz: 1.3 });                                 // 시트 튜브
      T(p3(TTr), p3(TTf), 0.0165, 0.018, FRAME, { sz: 1.25 });                              // 탑 튜브
      T(p3(BB), p3(DTf), 0.025, 0.023, FRAME, { sz: 1.4 });                                 // 다운 튜브
      T(p3(HTb), p3(HTt), 0.027, 0.025, FRAME, { cap: !L });                                 // 헤드 튜브
      for (const s of [-1, 1]) {
        T(p3(BB, 0.034 * s), p3(RA, 0.066 * s), 0.013, 0.009, FRAME, { sz: 1.4 });          // 체인 스테이
        T(p3(RA, 0.066 * s), p3(SS, 0.022 * s), 0.008, 0.010, FRAME);                       // 시트 스테이 (낮게 붙는 요즘 모양)
      }
      if (!L) T(p3(BB, -0.036), p3(BB, 0.036), 0.024, 0.024, FRAME, { cap: 1 });                    // 비비 셸
      T(p3(along(BB, SD, 0.49)), p3(SP), 0.0135, 0.0135, BLACK);                            // 시트포스트
      // 안장: 뒤에서 코 쪽으로 가는 고리. u = 좌우, v = 아래
      const sad = [[-0.44, 0.03, 0.006, 0.008, 0.970], [-0.428, 0.066, 0.011, 0.014, 0.969], [-0.385, 0.073, 0.012, 0.02, 0.966, 1], [-0.33, 0.062, 0.012, 0.02, 0.963],
        [-0.27, 0.036, 0.011, 0.018, 0.962, 1], [-0.20, 0.023, 0.010, 0.016, 0.962], [-0.165, 0.015, 0.008, 0.010, 0.961]];
      loft(B, sad.filter(q => !(q[5] && L)).map(q => ({ c: [0, q[4], -q[0]], u: [1, 0, 0], v: [0, -1, 0], ru: q[1], rv: q[3], rv2: q[2], part: BLACK })), L ? 4 : 10, { cap0: 1, cap1: 1, sq: 0.7 });
      if (!L) B.add(new THREE.BoxGeometry(0.03, 0.022, 0.05), DARK, mat(p3([SP[0] - 0.005, SP[1] + 0.008])));              // 안장 물림쇠
      B.add(new THREE.BoxGeometry(0.03, 0.04, 0.018), RED, mat(p3(along(along(BB, SD, 0.62), [-1, 0], 0.02)), qx(-0.28)));   // 후미등
      // 스프라켓 · 뒷변속기 · 체인 (오른쪽)
      if (!L) T(p3(RA, 0.034), p3(RA, 0.062), 0.056, 0.026, SILVER, { cap: 1 });
      if (!L) {
        const dz = (f, y) => p3([RA[0] + f, RA[1] + y], 0.058);
        T(dz(0.004, -0.045), dz(0.03, -0.165), 0.007, 0.006, DARK, { sx: 0.6, sz: 1.8 });   // 변속기 케이지
        T(p3([RA[0] + 0.006, RA[1] - 0.07], 0.053), p3([RA[0] + 0.006, RA[1] - 0.07], 0.063), 0.022, 0.022, DARK, { cap: 1 });
        T(p3([RA[0] + 0.03, RA[1] - 0.165], 0.053), p3([RA[0] + 0.03, RA[1] - 0.165], 0.063), 0.022, 0.022, DARK, { cap: 1 });
        const cx = 0.049, ch = (a, b) => tube(B, p3(a, cx), p3(b, cx), 0.0045, 0.0045, 4, DARK, { sx: 0.6 });
        ch([BB[0], BB[1] + 0.098], [RA[0], RA[1] + 0.042]); ch([RA[0] + 0.03, RA[1] - 0.187], [BB[0], BB[1] - 0.098]);
        // 색 띠(저지 색)와 물통
        const dd = [DTf[0] - BB[0], DTf[1] - BB[1]], dl = Math.hypot(dd[0], dd[1]); dd[0] /= dl; dd[1] /= dl;
        T(p3(along(BB, SD, 0.27)), p3(along(BB, SD, 0.43)), 0.0202, 0.019, TRIM, { sz: 1.3 });
        T(p3(along(BB, dd, 0.46)), p3(along(BB, dd, 0.57)), 0.0246, 0.0242, TRIM, { sz: 1.4 });
        const bo = (t) => p3(along(along(BB, dd, t), [-dd[1], dd[0]], 0.058));
        T(bo(0.16), bo(0.33), 0.034, 0.034, DECAL, { cap: 1 }); T(bo(0.33), bo(0.355), 0.034, 0.02, DECAL); T(bo(0.355), bo(0.385), 0.02, 0.018, TRIM, { cap: 1 });
      }
      return B.done();
    }
    // 앞쪽(포크·스템·핸들바): 조향축을 따라 도는 부분. 좌표는 헤드 튜브 윗끝이 원점
    function buildFront(L) {
      const B = new Buf(), n = L ? 4 : 8, O = p3(HTt), q = (a, x) => { const v = p3(a, x); return [v[0] - O[0], v[1] - O[1], v[2] - O[2]]; };
      const T = (a, b, r1, r2, part, o) => tube(B, a, b, r1, r2, n, part, o);
      if (!L) T(q(HTt), q(along(HTt, HD, -0.05)), 0.0195, 0.0195, BLACK, { cap: 1 });       // 스페이서 · 스템 머리
      T(q(STEM0), q(BARC), 0.0175, 0.016, BLACK, { cap: !L, sz: 1.1 });                     // 스템
      T(q(HTb), q(CR), 0.027, 0.03, FRAME, { sx: 1.5 });                                    // 포크 크라운
      if (!L) T(q(CR, -0.05), q(CR, 0.05), 0.018, 0.018, FRAME, { cap: 1, sx: 1.25 });
      for (const s of [-1, 1]) {
        const mid = along(CR, [FA[0] - CR[0], FA[1] - CR[1]], 0.72);
        if (L) { T(q(CR, 0.045 * s), q(FA, 0.053 * s), 0.016, 0.011, FRAME, { sz: 1.5 }); continue; }
        T(q(CR, 0.05 * s), q(mid, 0.052 * s), 0.0155, 0.012, FRAME, { sz: 1.5 });           // 포크 다리
        T(q(mid, 0.052 * s), q(FA, 0.053 * s), 0.012, 0.0095, TRIM, { sz: 1.5, cap: 1 });
      }
      // 드롭 핸들바: [좌우, 앞, 위] 한쪽 길을 좌우로 이어 붙인다
      const cf = BARC[0], cy = BARC[1];
      const half = L ? [[0.19, cf + 0.012, cy], [BARX, cf + 0.07, cy - 0.006], [BARX, cf + 0.10, cy - 0.05], [BARX, cf + 0.07, cy - 0.115], [BARX, cf - 0.01, cy - 0.128]]
        : [[0.10, cf, cy], [0.165, cf + 0.002, cy], [0.19, cf + 0.014, cy], [BARX, cf + 0.04, cy - 0.001], [BARX, cf + 0.074, cy - 0.006], [BARX, cf + 0.094, cy - 0.022],
          [BARX, cf + 0.101, cy - 0.05], [BARX, cf + 0.093, cy - 0.085], [BARX, cf + 0.068, cy - 0.114], [BARX, cf + 0.03, cy - 0.127], [BARX, cf - 0.015, cy - 0.129]];
      const path = half.slice().reverse().map(h => q([h[1], h[2]], -h[0])).concat(half.map(h => q([h[1], h[2]], h[0])));
      sweep(B, path, L ? 0.014 : 0.0125, L ? 3 : 6, BLACK, 1);
      for (const s of [-1, 1]) {                                                            // 후드와 브레이크 레버
        const x = BARX * s;
        T(q([cf + 0.06, cy - 0.002], x), q([cf + 0.128, cy + 0.03], x), 0.019, 0.0165, BLACK, { sx: 0.85 });
        if (!L) {
          B.add(new THREE.SphereGeometry(0.0185, 7, 5), BLACK, mat(q([cf + 0.132, cy + 0.036], x), null, [0.85, 1.15, 1]));
          T(q([cf + 0.132, cy + 0.01], x), q([cf + 0.118, cy - 0.10], x * 1.02), 0.008, 0.005, DARK, { sx: 0.7, sz: 1.5, cap: 1 });
        }
      }
      return B.done();
    }
    // 바퀴: 축이 x. 고리 = 축 둘레의 원(단면 점마다 하나)
    function buildWheel(L) {
      const B = new Buf(), n = L ? 12 : 28, tr = 0.014, rc = WHEEL_R - tr;
      const ring = (x, r, part, part2, pk) => ({ c: [x, 0, 0], u: [0, 1, 0], v: [0, 0, 1], ru: r, rv: r, part, part2, pk });
      if (L) {
        loft(B, [ring(-0.005, 0.28, DARK), ring(-0.013, 0.316, DARK, TYRE), ring(0, WHEEL_R + 0.004, TYRE), ring(0.013, 0.316, TYRE, DARK), ring(0.005, 0.28, DARK), ring(-0.005, 0.28, DARK)], n);
      } else {
        const ty = []; for (let k = 0; k <= 5; k++) { const a = (-115 + k * 46) * D2R; ty.push(ring(tr * Math.sin(a), rc + tr * Math.cos(a), TYRE)); }
        loft(B, ty, n);
        const dec = (k, p) => ((k % 14) < 3 ? DECAL : p);                                    // 림 옆면의 글자 자리(돌아가는 게 보이게)
        loft(B, [ring(0.0118, 0.321, DARK), ring(0.0114, 0.312, DARK, U, dec), ring(0.0104, 0.292, DARK, U, dec), ring(0.0085, 0.2805, DARK), ring(0.004, 0.2765, DARK),
          ring(-0.004, 0.2765, DARK), ring(-0.0085, 0.2805, DARK), ring(-0.0104, 0.292, DARK, U, dec), ring(-0.0114, 0.312, DARK, U, dec), ring(-0.0118, 0.321, DARK)], n);
        tube(B, [-0.05, 0, 0], [0.05, 0, 0], 0.011, 0.011, 8, DARK, { cap: 1 });             // 허브
        for (const s of [-1, 1]) tube(B, [0.028 * s, 0, 0], [0.034 * s, 0, 0], 0.024, 0.024, 10, DARK, { cap: 1 });
        tube(B, [-0.047, 0, 0], [-0.044, 0, 0], 0.074, 0.074, 14, SILVER, { cap: 1 });       // 디스크 로터
      }
      const ns = L ? 5 : 20;
      for (let s = 0; s < ns; s++) {                                                         // 스포크: 허브 양쪽에서 번갈아, 살짝 비껴서
        const a = s / ns * 2 * PI, sd = L ? 0 : s % 2 ? 1 : -1, h = a + sd * 0.42;
        tube(B, [sd * 0.031, 0.022 * Math.cos(h), 0.022 * Math.sin(h)], [0, 0.279 * Math.cos(a), 0.279 * Math.sin(a)], L ? 0.005 : 0.0026, L ? 0.005 : 0.0026, 3, SPOKE);
      }
      return B.done();
    }
    // 크랭크: 원점 = 비비. 페이즈 0 에서 오른쪽 크랭크가 앞(-z)
    function buildCrank(L) {
      const B = new Buf(), n = L ? 4 : 6;
      if (!L) tube(B, [-0.072, 0, 0], [0.072, 0, 0], 0.014, 0.014, n, DARK, { cap: 1 });
      if (L) tube(B, [0.045, 0, 0], [0.05, 0, 0], 0.096, 0.096, 6, DARK, { cap: 1 });
      else {
        tube(B, [0.046, 0, 0], [0.050, 0, 0], 0.099, 0.099, 26, SILVER, { cap: 1 });         // 체인링 이
        tube(B, [0.043, 0, 0], [0.053, 0, 0], 0.088, 0.088, 26, BLACK, { cap: 1 });
        tube(B, [0.053, 0, 0], [0.06, 0, 0], 0.045, 0.035, 12, DARK, { cap: 1 });
      }
      for (const s of [-1, 1]) {
        tube(B, [0.066 * s, 0, 0], [0.074 * s, 0, -CRANK * s], 0.017, 0.012, n, DARK, { cap: !L, sx: 0.6 });  // 크랭크 암
        if (!L) tube(B, [0.07 * s, 0, -CRANK * s], [PEDAL_X * s, 0, -CRANK * s], 0.007, 0.007, 4, SILVER);    // 페달 축
      }
      return B.done();
    }
    // 신발 + 페달 몸통: 원점 = 페달 축, 앞 = -z. 클릿 신발이라 페달도 발과 같이 기운다
    function buildShoe(L) {
      const B = new Buf();
      B.add(new THREE.BoxGeometry(0.082, 0.014, 0.058), DARK, mat([0, 0.002, 0]));
      if (!L) B.add(new THREE.BoxGeometry(0.068, 0.01, 0.245), BLACK, mat([0, 0.019, 0.05]));                // 밑창
      // [앞, 가운데 높이, 폭의 반, 위로, 아래로]
      const st = [[-0.186, 0.058, 0.02, 0.025, 0.025], [-0.176, 0.06, 0.034, 0.05, 0.036, 1], [-0.14, 0.062, 0.041, 0.07, 0.04], [-0.095, 0.06, 0.044, 0.062, 0.038, 1],
        [-0.05, 0.054, 0.047, 0.044, 0.032], [0.005, 0.046, 0.05, 0.032, 0.025], [0.052, 0.04, 0.045, 0.024, 0.02, 1], [0.08, 0.036, 0.03, 0.016, 0.016]];
      loft(B, st.filter(q => !(q[5] && L)).map(q => ({ c: [0, q[1], -q[0]], u: [1, 0, 0], v: [0, -1, 0], ru: q[2], rv: q[4], rv2: q[3], part: WHITE })), L ? 5 : 10, { cap0: 1, cap1: 1, sq: 0.85 });
      return B.done();
    }
    const buildThigh = (L) => limb([[-0.082, 0.035, 0.04, 0, SHORTS], [-0.055, 0.072, 0.08, 0, SHORTS, U, 1], [0, 0.086, 0.098, 0.004, SHORTS], [0.11, 0.082, 0.092, 0.002, SHORTS, U, 1],
      [0.22, 0.07, 0.078, 0, SHORTS], [0.302, 0.0615, 0.068, 0, SHORTS, TRIM], [0.328, 0.059, 0.065, 0, TRIM, SKIN], [0.39, 0.052, 0.056, 0, SKIN, U, 1], [0.43, 0.05, 0.055, 0, SKIN], [0.468, 0.03, 0.034, 0, SKIN]], L ? 5 : 12, L);
    const buildShin = (L) => limb([[-0.045, 0.028, 0.03, 0, SKIN], [-0.015, 0.048, 0.052, 0, SKIN, U, 1], [0.02, 0.05, 0.055, 0.002, SKIN], [0.08, 0.047, 0.056, 0.012, SKIN, U, 1],
      [0.15, 0.047, 0.06, 0.02, SKIN], [0.24, 0.038, 0.045, 0.014, SKIN, U, 1], [0.33, 0.029, 0.033, 0.005, SKIN, U, 1], [0.375, 0.027, 0.031, 0.002, SKIN, WHITE], [0.433, 0.03, 0.035, 0, WHITE], [0.46, 0.02, 0.022, 0, WHITE]], L ? 5 : 12, L);
    const buildUArm = (L) => limb([[-0.056, 0.025, 0.028, 0, JERSEY], [-0.032, 0.05, 0.053, 0, JERSEY, U, 1], [0, 0.058, 0.061, 0, JERSEY], [0.08, 0.05, 0.054, 0.002, JERSEY, U, 1],
      [0.135, 0.046, 0.049, 0.002, JERSEY, ACCENT], [0.155, 0.045, 0.048, 0.002, ACCENT, SKIN], [0.24, 0.038, 0.04, 0, SKIN, U, 1], [0.31, 0.034, 0.036, 0, SKIN], [0.34, 0.02, 0.022, 0, SKIN]], L ? 5 : 10, L);
    const buildFArm = (L) => limb([[-0.03, 0.02, 0.022, 0, SKIN], [0, 0.035, 0.037, 0, SKIN], [0.06, 0.038, 0.04, 0.002, SKIN, U, 1], [0.16, 0.031, 0.033, 0, SKIN, U, 1],
      [0.24, 0.025, 0.027, 0, SKIN, GLOVE], [0.275, 0.04, 0.024, 0.004, GLOVE], [0.325, 0.045, 0.028, 0.008, GLOVE, U, 1], [0.36, 0.038, 0.025, 0.012, GLOVE], [0.38, 0.02, 0.014, 0.014, GLOVE]], L ? 5 : 10, L);
    // 몸통: 원점 = 엉덩이 관절 가운데. 등뼈를 따라 고리를 놓는다. u = 좌우, v = 배 쪽
    function buildTorso(L) {
      const B = new Buf();
      // [t, 폭의 반, 배 쪽, 등 쪽, part, part2, hi]
      const st = [[0, 0.09, 0.055, 0.05, SHORTS], [0.07, 0.158, 0.098, 0.085, SHORTS, U, 1], [0.17, 0.168, 0.105, 0.098, SHORTS], [0.265, 0.160, 0.106, 0.1, SHORTS, HEM],
        [0.295, 0.159, 0.107, 0.101, HEM, JERSEY], [0.42, 0.149, 0.104, 0.097, JERSEY], [0.55, 0.158, 0.11, 0.099, JERSEY, ACCENT], [0.615, 0.166, 0.113, 0.1, ACCENT, JERSEY],
        [0.75, 0.182, 0.112, 0.098, JERSEY], [0.87, 0.186, 0.094, 0.086, JERSEY], [0.95, 0.135, 0.072, 0.07, JERSEY, U, 1], [1, 0.07, 0.056, 0.056, JERSEY, ACCENT]];
      const rings = [];
      for (const q of st) if (!(q[6] && L)) { const s = spine(q[0]); rings.push({ c: [0, s.y, -s.f], u: [1, 0, 0], v: [0, -s.tf, -s.ty], ru: q[1], rv: q[2], rv2: q[3], part: q[4], part2: q[5] }); }
      loft(B, rings, L ? 8 : 16, { cap0: 1, cap1: 1, sq: 0.9 });
      return B.done();
    }
    // 머리: 원점 = 목 밑동(등뼈 끝)
    function buildHead(L) {
      const B = new Buf(), hc = [0, 0.108, -0.082], tilt = qx(-0.10);
      tube(B, [0, -0.035, 0.03], [0, 0.085, -0.07], 0.054, 0.046, L ? 5 : 10, SKIN);                         // 목
      B.add(new THREE.SphereGeometry(1, L ? 7 : 12, L ? 5 : 9), (x, y, z) => (z > 0.1 && y > -0.45 ? HAIR : SKIN), mat(hc, tilt, [0.079, 0.102, 0.094]));
      if (!L) B.add(new THREE.SphereGeometry(1, 8, 2, 1.5 * PI - 1.1, 2.2, PI / 2 - 0.32, 0.36), VENT, mat(hc, tilt, [0.082, 0.105, 0.098]));   // 고글
      // 헬멧: 위에서 아래로 내려가는 고리. u = 좌우, v = 뒤. [높이, 뒤로 밀기, 폭의 반, 뒤, 앞]
      const st = [[0.094, 0.01, 0.028, 0.042, 0.038], [0.08, 0.012, 0.062, 0.088, 0.078, 1], [0.054, 0.014, 0.086, 0.124, 0.104], [0.02, 0.016, 0.098, 0.14, 0.116],
        [-0.014, 0.016, 0.1, 0.138, 0.116, 0, HELMET, VENT], [-0.026, 0.014, 0.082, 0.108, 0.096, 0, VENT]];
      const hm = mat([hc[0], hc[1] + 0.03, hc[2]], qx(-0.14));
      loft(B, st.filter(q => !(q[5] && L)).map(q => ({ c: [0, q[0], q[1]], u: [1, 0, 0], v: [0, 0, 1], ru: q[2], rv: q[3], rv2: q[4], part: q[6] === U ? HELMET : q[6], part2: q[7] })), L ? 8 : 16, { cap0: 1, m: hm });
      if (!L) {                                                                                              // 통풍구: 겉에 살짝 박힌 어두운 타원
        const vent = (x, y, z, sx, sy, sz, rx, rz) => B.add(new THREE.SphereGeometry(1, 6, 4), VENT, new THREE.Matrix4().multiplyMatrices(hm, mat([x, y, z], qe(rx, 0, rz || 0), [sx, sy, sz])));
        vent(0, 0.088, 0.0, 0.011, 0.012, 0.062, -0.05); vent(0, 0.034, 0.139, 0.009, 0.034, 0.012, 0.35, 0);
        for (const s of [-1, 1]) {
          vent(0.04 * s, 0.076, 0.005, 0.011, 0.012, 0.058, -0.05, -0.5 * s);
          vent(0.072 * s, 0.045, 0.01, 0.01, 0.012, 0.05, -0.05, -1.0 * s);
          vent(0.05 * s, 0.03, 0.128, 0.009, 0.026, 0.012, 0.35, 0);                                         // 뒤통수 쪽
        }
      }
      return B.done();
    }

    /* --- 캐시: 도형은 lod 별로 한 번, 재질은 lod 별로 2개 --- */
    const GEO = [null, null], MAT = [null, null];
    function geos(L) {
      if (!GEO[L]) GEO[L] = { frame: buildFrame(L), front: buildFront(L), wheel: buildWheel(L), crank: buildCrank(L), shoe: buildShoe(L),
        thigh: buildThigh(L), shin: buildShin(L), uarm: buildUArm(L), farm: buildFArm(L), torso: buildTorso(L), head: buildHead(L) };
      return GEO[L];
    }
    function mats(L) {
      if (!MAT[L]) MAT[L] = L ? { body: new THREE.MeshLambertMaterial({ vertexColors: true }) }
        : { body: new THREE.MeshStandardMaterial({ vertexColors: true, roughness: 0.74, metalness: 0 }), gloss: new THREE.MeshStandardMaterial({ vertexColors: true, roughness: 0.36, metalness: 0 }) };
      if (L) MAT[L].gloss = MAT[L].body;
      return MAT[L];
    }
    const FIXED = { [BLACK]: '#131417', [DARK]: '#2b2e35', [SILVER]: '#c6ccd4', [WHITE]: '#eeeeee', [GLOVE]: '#1b1d22', [RED]: '#e5383b', [VENT]: '#15161a', [HAIR]: '#2b211b', [DECAL]: '#d5d9df', [SPOKE]: '#8f96a0', [TYRE]: '#0f1012' };
    const DEF = { jersey: '#ff8a1f', shorts: '#16181d', helmet: '#f4f4f4', skin: '#e2b08e', bike: '#20242c' };

    // 계산용 (update 에서 새로 만들지 않으려고 한 번만 만든다. 라이더끼리 같이 써도 된다 — update 는 한 번에 하나씩 돈다)
    const _d = new THREE.Vector3(), _e = new THREE.Vector3(), _x = new THREE.Vector3(), _y = new THREE.Vector3(), _z = new THREE.Vector3();
    const _hip = new THREE.Vector3(), _knee = new THREE.Vector3(), _sh = new THREE.Vector3(), _hands = [new THREE.Vector3(), new THREE.Vector3()], _elb = new THREE.Vector3();
    const _ank = [new THREE.Vector3(), new THREE.Vector3()], _pole = new THREE.Vector3();
    const O3 = p3(HTt), AXIS = new THREE.Vector3(0, -HD[1], HD[0]).normalize();              // 조향축(위쪽)
    const GRIPL = [1, -1].map(s => new THREE.Vector3(BARX * s * 1.01 - O3[0], GRIP[1] - O3[1], -GRIP[0] - O3[2]));
    const SHO = (() => { const s = spine(SH_T), f = s.f + s.ty * SH_V, y = s.y - s.tf * SH_V; return [1, -1].map(k => new THREE.Vector3(SH_X * k, y, -f)); })();
    const NECK = (() => { const s = spine(1); return new THREE.Vector3(0, s.y, -s.f); })();
    const LEGMAX = (L_TH + L_SH) * 0.985, ARMMAX = 0.97;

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
        g.setAttribute('position', s.pos); g.setAttribute('normal', s.nrm); g.setIndex(s.idx);
        g.setAttribute('color', new THREE.BufferAttribute(new Float32Array(s.part.length * 3), 3));
        g.userData.part = s.part; own.push(g); return g;
      };
      const mesh = (g, m, parent, fixed) => {
        const o = new THREE.Mesh(g, m); o.castShadow = true; o.userData.gloss = m === M.gloss;
        if (fixed) o.matrixAutoUpdate = false;
        parent.add(o); meshes.push(o); return o;
      };
      const group = new THREE.Group(), roll = new THREE.Group(), bike = new THREE.Group(), steer = new THREE.Group();
      group.add(roll); roll.add(bike); bike.add(steer);
      const gW = geo('wheel'), gS = geo('shoe'), gT = geo('thigh'), gN = geo('shin'), gU = geo('uarm'), gF = geo('farm');
      mesh(geo('frame'), M.gloss, bike);
      const rear = mesh(gW, M.gloss, bike); rear.position.set(0, RA[1], -RA[0]);
      steer.position.set(O3[0], O3[1], O3[2]);
      mesh(geo('front'), M.gloss, steer);
      const front = mesh(gW, M.gloss, steer); front.position.set(0, FA[1] - O3[1], -FA[0] - O3[2]);
      const crank = mesh(geo('crank'), M.gloss, bike); crank.position.set(0, BB[1], -BB[0]);
      const shoe = [mesh(gS, M.gloss, bike), mesh(gS, M.gloss, bike)];
      const thigh = [mesh(gT, M.body, roll, 1), mesh(gT, M.body, roll, 1)], shin = [mesh(gN, M.body, roll, 1), mesh(gN, M.body, roll, 1)];
      const uarm = [mesh(gU, M.body, roll, 1), mesh(gU, M.body, roll, 1)], farm = [mesh(gF, M.body, roll, 1), mesh(gF, M.body, roll, 1)];
      const torso = mesh(geo('torso'), M.body, roll);
      const head = mesh(geo('head'), M.gloss, torso); head.position.copy(NECK);
      let tris = 0; for (const o of meshes) tris += o.geometry.index.count / 3;

      const R = {
        group, lod: L, tris, reach: [0, 0, 0, 0],            // reach = 다리(오·왼)·팔(오·왼)이 얼마나 펴졌나 (1 = 다 폄). 검사용
        setColors(c) {
          Object.assign(col, c || {});
          const j = pal[JERSEY].set(col.jersey), lum = 0.2126 * j.r + 0.7152 * j.g + 0.0722 * j.b;
          pal[SHORTS].set(col.shorts); pal[HELMET].set(col.helmet); pal[SKIN].set(col.skin); pal[FRAME].set(col.bike);
          pal[TRIM].copy(j); pal[HEM].copy(j).multiplyScalar(0.62); pal[ACCENT].set(lum > 0.55 ? '#23262d' : '#f3f3f3');   // 밝은 저지에는 어두운 띠
          for (const k in FIXED) pal[k].set(FIXED[k]);
          if (col.ghost) for (const p of pal) p.set(col.ghost);                                 // 고스트: 한 가지 색
          for (const g of own) {
            const a = g.attributes.color, arr = a.array, pt = g.userData.part;
            for (let k = 0, n = pt.length; k < n; k++) { const p = pal[pt[k]]; arr[k * 3] = p.r; arr[k * 3 + 1] = p.g; arr[k * 3 + 2] = p.b; }
            a.needsUpdate = true;
          }
          return R;
        },
        // 반투명(고스트·가까이서 흐려지기). 함께 쓰는 재질을 건드리지 않게 이 라이더만의 재질로 바꾼다
        setOpacity(a) {
          if (a >= 1 && !R._own) return R;
          if (!R._own) { R._own = { body: M.body.clone(), gloss: M.gloss.clone() }; for (const k in R._own) { R._own[k].transparent = true; R._own[k].depthWrite = false; } }
          for (const o of meshes) { o.material = a >= 1 ? (o.userData.gloss ? M.gloss : M.body) : (o.userData.gloss ? R._own.gloss : R._own.body); o.castShadow = a >= 1; }
          R._own.body.opacity = R._own.gloss.opacity = a;
          return R;
        },
        update(o) {
          const th = o.phase || 0, st = o.stand > 0 ? (o.stand < 1 ? o.stand : 1) : 0, ef = o.effort === undefined ? 0.6 : o.effort;
          const c1 = Math.cos(th), s1 = Math.sin(th), cP = Math.cos(th - 0.35);
          // 일어서면 자전거가 내리밟는 발 반대쪽으로 넘어간다(오른발이 맨 아래일 때 왼쪽으로 가장 많이). rock: + = 오른쪽
          const rock = -(0.095 * st + 0.006 * ef * (1 - st)) * Math.sin(th + 0.2), sr = Math.sin(rock), cr = Math.cos(rock);
          roll.rotation.z = -(o.lean || 0);
          bike.rotation.z = -rock; bike.updateMatrix();
          steer.quaternion.setFromAxisAngle(AXIS, -(o.steer || 0)); steer.updateMatrix();
          rear.rotation.x = front.rotation.x = -(o.wheel || 0);
          crank.rotation.x = -th;
          // 발: 페달 위. 발끝은 살짝 아래로, 위로 올라올 때 더 숙인다
          for (let k = 0; k < 2; k++) {
            const sg = k ? -1 : 1, pf = BB[0] + CRANK * c1 * sg, py = BB[1] - CRANK * s1 * sg;
            const pit = (17 + 10 * st) * D2R - 8 * D2R * cP * sg, cp = Math.cos(pit), sp = Math.sin(pit), ax = sg * PEDAL_X;
            shoe[k].position.set(ax, py, -pf); shoe[k].rotation.x = -pit;
            const af = pf - ANK_B * cp + ANK_U * sp, ay = py + ANK_B * sp + ANK_U * cp;
            _ank[k].set(ax * cr + ay * sr, -ax * sr + ay * cr, -af);                              // 자전거가 기운 만큼 발목도 옮긴다
          }
          // 엉덩이: 일어서면 앞으로·위로(크랭크가 수직일 때 가장 높다), 몸은 자전거와 반대쪽에 남는다. 다리가 다 펴지지 않게 높이를 누른다
          const hx = -rock * 0.32, hz = -(HIP[0] + 0.175 * st); let hy = HIP[1] + (0.043 - 0.012 * Math.cos(2 * th)) * st;
          for (let k = 0; k < 2; k++) {
            const dx = _ank[k].x - (hx + (k ? -HIP_X : HIP_X)), dz = _ank[k].z - hz, lim = LEGMAX * LEGMAX - dx * dx - dz * dz;
            if (lim > 0) { const top = _ank[k].y + Math.sqrt(lim); if (hy > top) hy = top; }
          }
          for (let k = 0; k < 2; k++) {
            const sg = k ? -1 : 1;
            _hip.set(hx + sg * HIP_X, hy, hz); _pole.set(sg * 0.1, 0.3, -1);                      // 무릎은 앞으로, 살짝 바깥으로
            R.reach[k] = ik(_hip, _ank[k], L_TH, L_SH, _pole, _knee);
            bone(thigh[k], _hip, _knee); bone(shin[k], _knee, _ank[k]);
          }
          // 몸통: 힘을 줄수록 낮게·더 흔들리고, 일어서면 세운다
          let pitch = 0.24 * st - (ef - 0.6) * 0.07 * (1 - 0.6 * st) + 0.012 * ef * Math.cos(2 * th);
          const troll = 0.02 * ef * (1 - st) * Math.sin(th + 0.4) + 0.45 * rock;                  // + = 오른쪽 어깨가 내려간다
          torso.position.set(hx, hy, hz); torso.rotation.set(pitch, 0.02 * ef * c1, -troll); torso.updateMatrix();
          for (let k = 0; k < 2; k++) _hands[k].copy(GRIPL[k]).applyMatrix4(steer.matrix).applyMatrix4(bike.matrix);
          // 팔이 모자라면(손이 핸들에서 떨어진다) 그만큼 몸을 숙인다
          const far = Math.max(_sh.copy(SHO[0]).applyMatrix4(torso.matrix).distanceTo(_hands[0]), _sh.copy(SHO[1]).applyMatrix4(torso.matrix).distanceTo(_hands[1])) / (L_UA + L_FA);
          if (far > ARMMAX) { pitch -= (far - ARMMAX) * 1.35; torso.rotation.x = pitch; torso.updateMatrix(); }
          head.rotation.set(-pitch * 0.8 - (ef - 0.6) * 0.14, 0, troll * 0.8);                    // 머리는 앞을 본다. 힘들면 숙인다
          for (let k = 0; k < 2; k++) {
            const sg = k ? -1 : 1;
            _sh.copy(SHO[k]).applyMatrix4(torso.matrix);
            _pole.set(sg * 0.5, -0.7, 0.35);                                                      // 팔꿈치는 아래로, 조금 바깥으로
            R.reach[2 + k] = ik(_sh, _hands[k], L_UA, L_FA, _pole, _elb);
            bone(uarm[k], _sh, _elb); bone(farm[k], _elb, _hands[k]);
          }
          return R;
        },
        dispose() {
          if (group.parent) group.parent.remove(group);
          for (const g of own) { g.deleteAttribute('position'); g.deleteAttribute('normal'); g.setIndex(null); g.dispose(); }   // 함께 쓰는 버퍼는 남기고 색만 버린다
          if (R._own) { R._own.body.dispose(); R._own.gloss.dispose(); }
        }
      };
      R.setColors(opts);
      if (opts.opacity !== undefined && opts.opacity < 1) R.setOpacity(opts.opacity);
      R.update({ phase: 0.6 });
      return R;
    }
    return { make, mats };
  };
  const get = () => core || (core = boot());
  // materials(lod) → { body, gloss }: 모든 라이더가 함께 쓰는 재질(거칠기 따위를 손볼 때)
  return { WHEEL_R, CRANK, make: (opts) => get().make(opts), materials: (lod) => get().mats(lod ? 1 : 0) };
})();
