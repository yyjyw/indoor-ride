/* ===== 함께 달리는 선수들 (Pack) =====
   · 세기: FTP 가 아니라 「기준 파워」(r.pace.ref)에 대한 비율 b.f 로 달린다. 기준 파워 = 내가 평소 꾸준히 낸 파워(최근 실제 기록 6번의 평균 파워 가운데값),
     기록이 없으면 FTP 의 75%. 달리는 동안 오늘 실제로 내는 파워 쪽으로 천천히 옮겨 간다(기록이 쌓일수록 조금만 따라간다 → 평소보다 세게 타면 앞선다).
     내 값과 같은 자로 재기 때문에 FTP 를 모르거나 한쪽 다리만 재는 파워미터라도 선수들은 늘 나와 비슷하다.
   · 무리: 선수들도 앞사람 뒤에서 바람을 덜 받는다(나와 같은 식). 나와 평지에서 15 m(약 3초) 넘게 벌어지면 조금 늦추거나 서두르고, 바로 앞의 셋은 더 가까이 기다려서
     혼자 남지 않게 한다. 간격은 시간으로 잰다(느린 오르막에서는 짧은 거리도 멀다). 마지막 1 km 는 절반만, 300 m 는 봐주지 않는다.
   · 옆자리: 앞뒤로 가까운 사람과 겹치지 않는 빈 자리로 비켜 간다. x 는 길 가운데에서 옆으로 (1 = ROAD_W) */
const Pack = {
  // 성격: 오르막에서 더 내는 비율, 스프린트 구간, 마지막 300 m, 들쭉날쭉한 정도
  KIND: {
    all: { up: 0.03, seg: 1.25, fin: 1.45, wave: 0.045 }, climb: { up: 0.06, seg: 1.12, fin: 1.32, wave: 0.04 },
    sprint: { up: 0.00, seg: 1.45, fin: 1.75, wave: 0.05 }, wild: { up: 0.03, seg: 1.30, fin: 1.60, wave: 0.09 }
  },
  X0: -0.5, XR: 0.08, X1: 0.72, SIDE: 0.25,      // 달릴 수 있는 옆 범위(XR: 맞은편에서 차가 오는 자유 라이드에서는 오른쪽 차로만), 나란히 갈 때 벌리는 폭(0.85 m)

  // 평소 꾸준히 내는 파워 { w, n: 근거가 된 기록 수 }. 파워미터 설정(왼발 비율)을 바꿨으면 그때의 배율로 지금 값에 맞춰 견준다
  base(D, sim) {
    const S = D.settings, k = Sensors.k(), a = [];
    if (!sim) for (const h of D.history) { if (a.length >= 6) break; if (!h.sim && h.mode !== 'workout' && h.time >= 480 && h.avgP >= 15 && Date.now() - h.date < 120 * 864e5) a.push(h.avgP * k / (h.pk || k)); }
    const n = a.length; a.sort((x, y) => x - y);
    return { w: n ? (a[(n - 1) >> 1] + a[n >> 1]) / 2 : S.ftp * 0.75, n };
  },
  // 이 코스를 laps 바퀴 도는 데 걸릴 시간(초)의 어림값: 평소 파워로, 무리와 함께일 때는 절반쯤 바람을 피하며 달린다고 본다. 코스 카드·출발 단추·투어에 보여 준다
  _eta: new Map(),
  eta(rt, laps, alone) {
    const S = Store.d.settings, W = Math.max(15, this.base(Store.d, Sensors.src === 'sim').w), m = S.weight + S.bike, e = S.ease ? S.ease / 100 : 1, k = [rt.id, rt.len, Math.round(W), m, e, !!alone].join('|');
    let q = this._eta.get(k); if (q == null) { const c = CDA * (alone ? 1 : 1 - 0.27 * this.DR); let v = 0, d = 0; q = 0; while (d < rt.len && q < 5 * 3600) { const g = gradeAt(rt, d); v = stepSpeed(v, W, g > 0 ? g * e : g, m, c, 1); d += v; q++; } if (this._eta.size > 200) this._eta.clear(); this._eta.set(k, q); }
    return q * (laps || 1);
  },
  DR: 0.5,
  // 「약 22분」「약 1시간 5분」: 20분 아래는 1분, 그 위는 5분 단위로 (어림값이라 잘게 적지 않는다)
  etaTxt(sec) { let m = Math.max(1, Math.round(sec / 60)); if (m > 20) m = Math.round(m / 5) * 5; return '약 ' + (m >= 60 ? Math.floor(m / 60) + '시간' + (m % 60 ? ' ' + m % 60 + '분' : '') : m + '분'); },
  init(r) {
    const b = this.base(Store.d, Sensors.src === 'sim');
    r.pace = { base: b.w, n: b.n, ref: b.w, own: b.w, sec: 0, k: r.mode === 'free' ? 1 : [1, 0.7, 0.55][b.n] || 0.45 };
  },
  // 출발 자리: 4명씩 두 줄, 센 선수가 앞줄
  grid(r, list, buddy) {
    return list.map((b, i) => ({ name: b.name, f: b.f, k: b.k, c: b.c, off: buddy ? [3, 8, 13][i] : 0, pos: buddy ? 4 + i * 2.6 : 3.2 + (i > 3 ? 2.7 : 0) + (i % 4) * 0.35, x: buddy ? [0.12, 0.38, 0.64][i] : -0.42 + (i % 4) * 0.3, v: 0, p: 0, dr: 0, phase: i & 1 ? 2.4416 : -0.7, ph: i * 2.1, tw: 36 + (i * 17) % 23, fin: null, ahead: true, wv: i & 3, buddy: !!buddy }));
  },
  // 1초마다: 오늘 내는 파워(4분 평균)를 재고 기준 파워를 옮긴다. 막판 800 m 에서는 고정한다(끝까지 힘을 낸 만큼 순위가 오르게)
  tick(r) {
    const p = r.pace; if (!p) return;
    { let n = 0; for (const b of r.bots.filter(b => b.pos > r.dist && b.fin == null && !b.atk).sort((a, b) => a.pos - b.pos)) b.mate = n++ < 3; for (const b of r.bots) if (b.pos <= r.dist || b.atk) b.mate = false; }      // 바로 앞의 셋(치고 나간 선수는 빼고)
    try { Atk.tick(r); } catch (e) { if (r.atk) { r.atk.cur = null; r.atk.next = r.t + 60; } for (const b of r.bots) b.atk = null; }      // 어택·선두 그룹 (여기서 난 오류로 주행이 멈추지 않게)
    if (r.t < 20 || r.zeroT > 4) return;
    const hard = (r.q && r.q.cur && r.q.cur.state === 'run') || (r.atk && r.atk.cur && r.atk.cur.joined);      // 퀘스트나 어택에 힘을 낸 동안은 더 낸 만큼을 세지 않는다 → 도전했다고 상대가 세지지 않는다
    p.sec++; p.own += ((hard ? Math.min(r.power, p.own) : r.power) - p.own) / Math.min(240, p.sec);
    if (r.total && r.total - r.dist < 800) return;
    p.ref = Math.max(15, p.base + (p.own - p.base) * (p.own < p.base ? Math.max(p.k, 0.75) : p.k) * Math.min(1, p.sec / 90));      // 힘든 날에는 더 많이 맞춰 준다
  },
  // 봇 b 가 지금 내는 파워
  power(r, b, g) {
    const K = this.KIND[b.k] || this.KIND.all, W = r.pace.ref * b.f; if (b.fin != null) return W * 0.45;
    let P = W * (1 + K.up * Math.tanh(g * 25)) * (1 + K.wave * Math.sin(r.t / (b.tw || 45) + b.ph) + 0.025 * Math.sin(r.t / 11 + b.ph * 2.3)) * Math.min(1, 0.5 + r.t / 20);
    const left = r.total ? r.total - b.pos : 1e9, gap = (b.pos - r.dist) / clamp(r.v / 5.5, 0.35, 1.2), far = 15;      // gap: 평지 시속 20 km 로 달릴 때의 거리로 고친 간격
    if (b.buddy) { const d = (b.pos - r.dist - (b.off || 5)) / clamp(r.v / 5.5, 0.5, 1.2); return P * (d > 2 ? 1 - clamp((d - 2) / 20, 0, 0.6) : d < -2 ? 1 + clamp((-d - 2) / 25, 0, 0.5) : 1); }      // 동행: 저마다 제 자리(나보다 off 미터 앞)를 지킨다
    const tired = b.tired > r.t ? 0.94 : 1, c = r.atk && r.atk.cur;      // 방금 치고 나갔다 온 선수는 지쳐 있다 → 무리 뒤로 처지며 순서가 바뀐다
    if (left < 300) P *= K.fin * tired;
    else if (b.atk) P *= Atk.mul(r, b, gap);      // 치고 나간 선수(05-race.js)는 아래의 무리 규칙을 따르지 않는다
    else {
      P *= tired * (c ? Atk.rest(r, c, gap) : 1);
      const lp = b.pos % r.rt.len, soft = left < 1000 ? 0.5 : 1; for (const s of r.segs) if (s.d.type === 'sprint' && lp >= s.d.start && lp < s.d.start + s.d.len) P *= K.seg;
      if (gap > far || (b.mate && gap > 6)) P *= 1 - soft * (b.mate ? clamp((gap - 6) / 70, 0, g < -0.015 ? 0.8 : 0.35) : clamp((gap - far) / 200, 0, 0.35)); else if (gap < -far) P *= 1 + soft * clamp((-gap - far) / 250, 0, 0.2);
    }
    return b.duel ? Math.max(P, r.pace.ref * b.duel) : P;      // duel: 스프린트 대결 퀘스트 중인 상대
  },
  // 앞 0.8~9 m 에 누가 있으면 바람을 덜 받는다 (0~1)
  draftOf(r, z, me) { let d = 0; const f = g => { if (g > 0.8 && g < 9) d = Math.max(d, 1 - (g - 0.8) / 8.2); }; if (me !== r) f(r.dist - z); for (const b of r.bots) if (b !== me) f(b.pos - z); return d; },
  // 옆자리 고르기: 앞뒤로 가까운 사람과 SIDE 넘게 떨어지면서 지금 자리·가고 싶은 자리에서 가장 가까운 곳
  pick(me, L, want, stay, x0) {
    let best = me.x, low = 1e9;
    for (let c = x0; c <= this.X1 + 0.001; c += 0.061) {
      let q = Math.abs(c - want) * 0.5 + Math.abs(c - me.x) * stay;
      for (const o of L) {
        if (o === me) continue; const dz = o.z - me.z; if (dz > 9 || dz < -2.4) continue;
        let near = dz >= 0 ? 1 - clamp((dz - 1.9) / (1.6 + 2.5 * Math.max(0, me.v - o.v)), 0, 1) : 1 - clamp((-dz - 1.1) / 1.2, 0, 1); if (o.me && dz > 0 && dz < 6.5) near = Math.max(near, 0.7);      // 1 = 나란함. 내 바로 뒤(카메라와 나 사이)에서는 옆으로 비켜 서서 나를 가리지 않는다
        if (near <= 0) continue;
        const dx = Math.min(Math.abs(o.x - c), Math.abs(o.t - c)); if (dx < this.SIDE) q += (this.SIDE - dx) * 18 * near;
        if (Math.abs(dz) < 1.9 && (o.x - me.x) * (o.x - c) < 0) q += 3;      // 나란히 가는 사람을 뚫고 지나가지 않는다
      }
      if (q < low) { low = q; best = c; }
    }
    return best;
  },
  // 옆으로 움직이기: 자리는 1초에 네 번 새로 고르고(앞사람부터), 움직임은 매 걸음 부드럽게. 화면이 흔들리지 않게 나는 천천히, 주로 다른 선수가 비킨다
  lanes(r, h) {
    r.laneT = (r.laneT || 0) + h;
    if (r.laneT >= 0.25 || r.xt == null) {
      r.laneT = 0; if (r.xt == null) r.xt = r.x;
      const L = [{ z: r.dist, x: r.x, t: r.xt, v: r.v, me: true }]; for (const b of r.bots) if (!r.total || b.pos < r.total + 60) { if (b.xt == null) { b.xt = b.x; b.hx = b.x; } L.push({ z: b.pos, x: b.x, t: b.xt, v: b.v, b }); }
      L.sort((a, b) => b.z - a.z); const x0 = r.mode === 'race' ? this.X0 : this.XR;
      for (const m of L) {
        if (m.me) { let want = 0.4, ng = 10; for (const o of L) { const g = o.z - m.z; if (o !== m && g > 2.6 && g < ng) { ng = g; want = o.x; } } r.xt = m.t = this.pick(m, L, want, 1.2, x0); }
        else m.b.xt = m.t = this.pick(m, L, m.b.hx, 0.35, x0);
      }
      for (const m of L) if (m.b) { m.b.hold = 0; for (const o of L) { const dz = o.z - m.z; if (o !== m && dz > 0.2 && dz < 2.1 && Math.abs(o.x - m.x) < 0.17 && o.v < m.v) m.b.hold = Math.max(m.b.hold, o.v + 0.01); } }      // 비킬 자리가 없으면 앞사람 속도에 맞춘다
    }
    const go = (x, t, vm) => x + clamp((t - x) * Math.min(1, h * 1.5), -vm * h, vm * h);
    r.x = go(r.x, r.xt, 0.11); for (const b of r.bots) if (b.xt != null) b.x = go(b.x, b.xt, 0.2);
  }
};

// 오르막 부담(settings.ease, %): 경사 표시와 오른 높이는 그대로 두고, 오르막에서 느려지는 정도만 줄인다. 나와 다른 선수에게 똑같이 적용된다
function effGrade(r, g) { return g > 0 && r.ease ? g * r.ease : g; }
// 구간 기록·최고 기록은 오르막 부담마다 따로 남긴다 (서로 견줄 수 없으므로)
function easeTag(ease) { return ease >= 100 || !ease ? '' : '@' + ease; }
