/* ===== 출발 장면의 카메라 (T3 에 덧붙인다) =====
   페달을 밟기 전에는 중계처럼 출발선의 선수들 → 나 → 앞으로 달릴 길을 돌아가며 비추고, 밟으면 선수들 옆을 지나 내 뒤로 와서 고른 시점에 그대로 이어진다.
   I = Game.ride.ini = { t: 지난 초, go: 페달을 밟은 뒤 지난 초(아직이면 -1), hold: 밟고도 그대로 더 비추는 초, p0: 움직이기 시작할 때의 구도 }
   구도는 내 라이더를 기준으로 적는다: a 앞으로 몇 m · x 길 가운데에서 옆으로 몇 m · h 높이, ta·tx·th 바라보는 점, z 당겨 보는 정도. 이 장면 동안에는 맞은편에서 차와 자전거가 오지 않으므로 늘 왼쪽 차로에서 본다 */
const T3_INI = { len: 3.8, shots: [9, 6, 8] };
Object.assign(T3, {
  iniShot(t, ride, meX) {
    const S = T3_INI.shots, rt = clamp(this.W / this.H - 1, 0, 0.8); let lead = 0, k = 0;      // rt: 가로로 넓은 화면에서는 왼쪽 아래의 이름표를 피해 조금 오른쪽에 담는다
    for (const b of ride.bots) lead = Math.max(lead, b.pos - ride.dist); lead = Math.min(lead, 16);
    t %= S[0] + S[1] + S[2]; while (t >= S[k]) t -= S[k++]; const u = t / S[k];
    if (k === 0) return { a: lead + lerp(9, 6.8, u), x: -lerp(3.2, 1.8, u), h: lerp(1.15, 1.6, u), ta: lead * 0.5, tx: meX * 0.4 + rt * 1.1, th: 1.05, z: 1 };
    if (k === 1) return { a: lerp(2.1, 2.7, u), x: meX - lerp(2.3, 1.7, u), h: lerp(1.05, 1.3, u), ta: rt * 0.42, tx: meX + rt * 0.5, th: 1.12, z: 1.05 };
    return { a: -lerp(13, 9.5, u), x: meX * 0.5, h: lerp(5.4, 3.8, u), ta: 12, tx: 0, th: 0.6, z: 1 };
  },
  iniHead(I) { const S = T3_INI.shots, u = (I.t % (S[0] + S[1] + S[2]) - S[0]) / S[1]; return u > 0 && u < 1 ? 0.6 * g3step(0.12, 0.3, u) * (1 - g3step(0.66, 0.84, u)) : 0.16 * Math.sin(I.t * 0.9); },      // 가까이서 비추는 동안 카메라를 한 번 돌아본다
  // B 고른 시점. fin 은 이 구도의 자리를 따르는 정도, k1·k2 는 눈길: 처음 보던 점 → 나(k1) → 고른 시점이 보는 곳(k2). 끝에서는 고른 시점과 똑같아져서 끊기지 않는다
  iniCam(I, B, ride, meX) {
    const go = I.go >= 0 && I.go >= I.hold, p = go ? I.p0 || (I.p0 = this.iniShot(I.t, ride, meX)) : this.iniShot(I.t, ride, meX); let { a, x, h, z } = p, w = 1, k1 = 0, k2 = 0;
    if (go) {
      const q = clamp((I.go - I.hold) / T3_INI.len, 0, 1), e = lerp(g3step(0, 1, q), q, 0.15);
      a = lerp(p.a, -B.back, e); h = lerp(p.h, B.h, e) + 0.35 * Math.sin(Math.PI * e); z = lerp(p.z, B.zoom || 1, e); w = 1 - g3step(0.6, 1, q); k1 = g3step(0, 0.35, q); k2 = g3step(0.55, 1, q);
      if (p.a > 0 && !B.front) x = lerp(p.x, -3.9, g3step(0, 0.3, q));      // 앞에서 뒤로 갈 때는 길 가장자리로 비켜 선수들 옆을 지난다
    }
    return { b: B, back: -a, h, ahead: B.ahead, cx: x, ta: p.ta, tx: p.tx, th: p.th, k1, k2, fin: w, hide: w > 0.25 ? 99 : B.hide, bd: Math.max(3.2, Math.hypot(a, x - meX)), zoom: z };
  },
  // 눈길의 방향 [좌우, 위아래]. 점이 아니라 각도를 이어야 고르게 돈다. yB·lB 는 이 자리에서 고른 시점이 보는 방향
  iniLook(C, yB, lB, meS, mX, px, py, pz) {
    const P2 = 2 * Math.PI, to = (a, x, h) => { const q = this.at(meS + a, this.ipt || (this.ipt = {})), dx = q.x + Math.cos(q.h) * x - this.ox - px, dz = q.z + Math.sin(q.h) * x - this.oz - pz; return [Math.atan2(dx, -dz), (q.y + h - py) / Math.max(1, Math.hypot(dx, dz))]; };
    const A = to(C.ta, C.tx, C.th), mix = (b, c, k) => { let d = (b - A[0]) % P2; if (d > Math.PI) d -= P2; if (d < -Math.PI) d += P2; A[0] += d * k; A[1] += (c - A[1]) * k; };
    if (C.k1 > 0) { const M = to(0, mX, 1.05); mix(M[0], M[1], C.k1); } if (C.k2 > 0) mix(yB, lB, C.k2); return A;
  }
});
