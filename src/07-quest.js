/* ===== 주행 중 퀘스트 =====
   레이스·자유 라이드에서 2~3분마다 하나씩 나오는 짧은 도전. 파워·회전수·속도만으로 판정하므로 구형 로라에서도 된다.
   r.q = { next: 다음 퀘스트가 나올 주행 시각, cur: 지금 퀘스트, n: 판정한 수, ok: 성공 수, combo: 연속 성공, best: 최고 연속, xp, log, last, last2 }
   퀘스트 하나(cur): state 'lead'(예고 5초) → 'run' → 'end'(결과를 3.5초 보여 줌). z 가 있으면 고급 3D 화면이 그 자리에 빛나는 문을 세운다 */
const Quest = {
  LEAD: 5, force: '',      // force: 검사에서 종류를 정해 줄 때
  on(r) { return Store.d.settings.quest !== false && r.mode !== 'workout'; },
  init(r) { r.q = { next: 75, cur: null, n: 0, ok: 0, combo: 0, best: 0, xp: 0, log: [], last: '', last2: '' }; },
  r5(x) { return x >= 130 ? Math.round(x / 5) * 5 : Math.max(6, Math.round(x / 2) * 2); },
  // 목표를 정하는 세기: FTP. 다만 설정한 FTP 가 실제로 내는 파워(Pack 의 기준 파워)와 크게 어긋나면 그쪽에 맞춘다 → FTP 를 몰라도 할 만한 목표가 나온다
  lv(r) { const p = r.pace ? r.pace.ref : r.ftp * 0.75; return clamp(r.ftp, p / 0.92, p / 0.62); },
  // 지켜야 할 파워 범위. 약하게 밟을수록 값이 비율로는 더 크게 흔들리므로 폭은 적어도 ±w 와트
  band(lo, hi, w) { const m = (lo + hi) / 2, d = Math.max((hi - lo) / 2, w); return [Math.round(m - d), Math.round(m + d)]; },
  // 지금 속도에서 파워 P 로 len m 를 달리면 걸리는 시간과 끝 속도 (앞길의 경사를 따라 계산한다)
  sim(r, P, len) { let v = Math.max(r.v, 1), d = 0, t = 0; const h = 0.5; while (d < len && t < 900) { v = stepSpeed(v, P, effGrade(r, gradeAt(r.rt, r.dist + d)), r.mass, CDA, h); d += v * h; t += h; } return { t, v }; },
  // 파워 P 로 달려서 gap m 앞을 vb 로 가는 사람을 따라잡는 데 걸리는 시간. 약한 파워에서는 속도가 천천히 올라서 거리만으로는 정할 수 없다
  reach(r, P, gap, vb) { let v = Math.max(r.v, 1), d = -gap, t = 0; const h = 0.5, g = effGrade(r, gradeAt(r.rt, r.dist)); while (d < 0 && t < 120) { v = stepSpeed(v, P, g, r.mass, CDA, h); d += (v - vb) * h; t += h; } return t; },
  // 지금 형편: 경사, 무산소 배터리, 결승까지 남은 거리, 오르막이 얼마나 남았나, 따라잡을 만한 앞 라이더
  ctx(r) {
    const L = r.rt.len, z = ((r.dist % L) + L) % L, cl = climbsOf(r.rt).find(c => z >= c.s && z < c.e);
    let bi = -1, gap = 0; if (r.mode === 'race') r.bots.forEach((b, i) => { const g = b.pos - r.dist; if (b.fin == null && g >= 10 && g <= 60 && (bi < 0 || g < gap)) { bi = i; gap = g; } });
    let di = -1, dg = 99; r.bots.forEach((b, i) => { const g = Math.abs(b.pos - r.dist); if (b.fin == null && g <= 15 && g < dg) { di = i; dg = g; } });      // 바로 곁의 라이더 (자유 라이드의 동행도 된다)
    return { g: gradeAt(r.rt, r.dist), batt: clamp(r.wbal / r.wcap, 0, 1), room: r.total ? r.total - r.dist : 1e9, climbLeft: cl ? cl.e - z : 0, bi, gap, di };
  },
  KINDS: {
    sprint: { icon: '💥', name: '전력 질주', xp: 25, w: 2, can: (r, c) => c.batt >= 0.6 && c.g > -0.025 && c.g < 0.06,
      make(r) { const goal = Quest.r5(Quest.lv(r) * 1.5); return { dur: 15, goal, text: '15초 동안 평균 ' + goal + ' W 이상', say: '15초 전력 질주. 평균 ' + goal + '와트 이상' }; } },
    hold: { icon: '🎯', name: '템포 지키기', xp: 22, w: 1.5, can: (r, c) => c.batt >= 0.3,
      make(r) { const F = Quest.lv(r), [lo, hi] = Quest.band(Quest.r5(F * 0.85), Quest.r5(F), 9); return { dur: 60, lo, hi, need: 0.8, text: '60초 동안 ' + lo + '–' + hi + ' W 지키기', say: '60초 동안 ' + lo + '에서 ' + hi + '와트 지키기' }; } },
    smooth: { icon: '🌊', name: '고르게 밟기', xp: 15, w: 1, can: () => true,
      make(r) { const mid = Quest.r5(Quest.lv(r) * 0.7), [lo, hi] = Quest.band(mid * 0.92, mid * 1.08, 8); return { dur: 45, lo, hi, need: 0.85, text: '45초 동안 ' + lo + '–' + hi + ' W 로 고르게', say: '45초 동안 ' + mid + '와트 안팎으로 고르게 밟기' }; } },
    spin: { icon: '🌀', name: '빠른 회전', xp: 18, w: 1.5, can: (r, c) => r.cad > 0 && c.g < 0.025,
      make(r) { const on = r.sc.filter(x => x > 0), avg = on.length ? on.reduce((a, b) => a + b, 0) / on.length : 85, goal = clamp(Math.round(avg * 1.18 / 5) * 5, 80, 110); return { dur: 40, goal, text: '40초 동안 평균 ' + goal + ' rpm 이상', say: '40초 동안 회전수 ' + goal + ' 이상. 기어를 가볍게' }; } },
    dash: { icon: '🚩', name: '대시', xp: 25, w: 2, can: (r, c) => c.batt >= 0.4 && c.room > 900,
      make(r, c) { const len = c.g > 0.04 ? 300 : 500, limit = Math.ceil(Quest.sim(r, Quest.lv(r) * 1.08, len).t); return { len, limit, text: len + ' m 앞 깃발까지 ' + limit + '초 안에', say: len + '미터 대시. ' + limit + '초 안에 통과' }; } },
    gate: { icon: '⚡', name: '스피드 게이트', xp: 18, w: 2, can: (r, c) => c.batt >= 0.35 && c.room > 700 && c.g > -0.03 && c.g < 0.04,
      make(r) { const len = 300, goal = Math.max(12, Math.floor(Quest.sim(r, Quest.lv(r) * 1.3, len).v * 3.6)); return { len, goal, text: '300 m 앞 문을 시속 ' + goal + ' km 이상으로 통과', say: '300미터 앞 스피드 게이트. 시속 ' + goal + '킬로미터 이상으로 통과' }; } },
    chase: { icon: '🏹', name: '추격', xp: 28, w: 3, can: (r, c) => c.bi >= 0 && c.batt >= 0.45,
      make(r, c) { if (c.bi < 0) return null; const b = r.bots[c.bi], t = Quest.reach(r, Quest.lv(r) * 1.25, c.gap, b.v); if (t > 75) return null; const limit = Math.max(20, Math.ceil(t * 1.15 / 5) * 5); return { bi: c.bi, gap0: c.gap, limit, text: limit + '초 안에 ' + b.name + ' 따라잡기', say: limit + '초 안에 ' + b.name + ' 따라잡기' }; } },
    duel: { icon: '🤼', name: '스프린트 대결', xp: 28, w: 2.5, can: (r, c) => c.di >= 0 && c.batt >= 0.5 && c.room > 800 && c.g > -0.03 && c.g < 0.05,
      make(r, c) { if (c.di < 0) return null; const b = r.bots[c.di]; return { bi: c.di, len: 400, text: '400 m 대결 — ' + b.name + '보다 먼저 문을 통과', say: b.name + '와 400미터 스프린트 대결. 먼저 문을 통과하세요' }; } },
    bridge: { icon: '🚀', name: '어택 따라붙기', xp: 30, w: 0, can: () => false, make: () => null },      // 누가 치고 나갔을 때 05-race.js 가 낸다
    push: { icon: '⛰️', name: '오르막 공략', xp: 25, w: 3, can: (r, c) => c.g >= 0.03 && c.climbLeft >= 380 && c.batt >= 0.4,
      make(r) { const F = Quest.lv(r), goal = Quest.r5(F), len = clamp(Math.floor(300 * 100 / Quest.sim(r, F, 300).t / 50) * 50, 100, 300); return { len, goal, text: '오르막 ' + len + ' m 를 평균 ' + goal + ' W 이상으로', say: '오르막 ' + len + '미터를 평균 ' + goal + '와트 이상으로' }; } }
  },
  wait(r, s) { r.q.next = r.t + s; return false; },
  // 지금 낼 만한 퀘스트를 하나 골라 예고한다
  offer(r) {
    const Q = r.q, c = this.ctx(r), K = this.KINDS;
    if (c.room < 600 || (r.zeroT || 0) > 2 || r.v < 1.2) return this.wait(r, 8);
    { const a = r.atk && r.atk.cur; if (a && (a.joined || (a.st !== 'back' && a.t < 60))) return this.wait(r, 6); }      // 어택을 쫓거나 선두 그룹에서 달리는 동안에는 내지 않는다
    for (const s of r.segs) if ((s.on && s.d.type === 'sprint') || (!s.on && s.next > r.dist && s.next - r.dist < 300)) return this.wait(r, 8);      // 스프린트 구간과 겹치지 않게
    let k = this.force && K[this.force] ? this.force : '';
    if (!k) {
      const list = Object.keys(K).filter(x => x !== Q.last && x !== Q.last2 && K[x].can(r, c)); if (!list.length) return this.wait(r, 15);
      let tot = 0; for (const x of list) tot += K[x].w; let u = Math.random() * tot; k = list[list.length - 1]; for (const x of list) { u -= K[x].w; if (u <= 0) { k = x; break; } }
    }
    const m = K[k].make(r, c); if (!m) return this.wait(r, 15);
    return this.open(r, k, m);
  },
  // 퀘스트 k 를 연다. quiet: 알림과 소리는 부른 쪽이 이미 냈다
  open(r, k, m, quiet) {
    const K = this.KINDS[k]; r.q.cur = Object.assign({ k, icon: K.icon, name: K.name, xp: K.xp, state: 'lead', lead: this.LEAD, el: 0, sp: 0, sc: 0, inb: 0, prog: 0, val: '', left: '', good: false, z: null, ok: false, got: 0 }, m);
    if (!quiet) { Game.toast(K.icon + ' 퀘스트! ' + K.name + ' — ' + m.text, 'go'); Sound.go(); } Voice.say((quiet ? '' : '퀘스트. ') + m.say, 2);
    return true;
  },
  // 주행 한 걸음(h 초)마다 부른다
  step(r, h) {
    const Q = r.q; if (!Q) return; const q = Q.cur;
    if (!q) { if (r.t >= Q.next && this.on(r)) this.offer(r); return; }
    if (q.state === 'end') { if (r.t >= q.endT) Q.cur = null; return; }
    if (q.state === 'lead') {
      q.lead -= h; if (q.lead > 0) return;
      q.state = 'run'; q.d0 = r.dist; if (q.len) q.z = r.dist + q.len;
      if (q.k === 'chase') { const b = r.bots[q.bi]; if (!b || b.fin != null || b.pos <= r.dist) { Q.cur = null; return void this.wait(r, 20); } q.gap0 = b.pos - r.dist; }
      if (q.k === 'duel') { const b = r.bots[q.bi]; if (!b || b.fin != null || Math.abs(b.pos - r.dist) > 30) { Q.cur = null; return void this.wait(r, 20); } b.duel = b.pos > r.dist + 4 ? 1.36 : 1.48; }      // 상대가 기준 파워의 1.48배(앞서 있으면 1.36배)로 달린다
      Sound.start(); return;
    }
    q.el += h; q.sp += r.power * h; q.sc += r.cad * h; q.pw = q.pw == null ? r.power : q.pw + (r.power - q.pw) * Math.min(1, h / 2.5);      // pw: 2~3초로 고른 파워
    const avg = q.sp / Math.max(0.001, q.el), done = r.dist - q.d0, sec = x => Math.max(0, Math.ceil(x)) + '초';
    switch (q.k) {
      case 'sprint': q.prog = q.el / q.dur; q.left = sec(q.dur - q.el); q.val = Math.round(avg) + ' W'; q.good = avg >= q.goal;
        if (q.el >= q.dur) this.end(r, q.good, '평균 ' + Math.round(avg) + ' W'); break;
      case 'hold': case 'smooth': { const inNow = q.pw >= q.lo && q.pw <= q.hi; if (inNow) q.inb += h;
        q.prog = q.el / q.dur; q.left = sec(q.dur - q.el); q.val = Math.round(q.pw) + ' W'; q.good = inNow;
        if (q.el - q.inb > q.dur * (1 - q.need)) this.end(r, false, '범위를 벗어난 시간이 길었어요'); else if (q.el >= q.dur) this.end(r, true); break; }
      case 'spin': { const ac = q.sc / Math.max(0.001, q.el); q.prog = q.el / q.dur; q.left = sec(q.dur - q.el); q.val = Math.round(ac) + ' rpm'; q.good = ac >= q.goal;
        if (q.el >= q.dur) this.end(r, q.good && avg >= Quest.lv(r) * 0.3, q.good ? '파워가 너무 낮았어요' : '평균 ' + Math.round(ac) + ' rpm'); break; }
      case 'dash': q.prog = done / q.len; q.left = Math.max(0, Math.round(q.len - done)) + ' m'; q.val = sec(q.limit - q.el); q.good = q.el + (q.len - done) / Math.max(1, r.v) <= q.limit;
        if (done >= q.len) this.end(r, true); else if (q.el > q.limit) this.end(r, false, Math.round(q.len - done) + ' m 모자랐어요'); break;
      case 'gate': { const kmh = r.v * 3.6; q.prog = done / q.len; q.left = Math.max(0, Math.round(q.len - done)) + ' m'; q.val = kmh.toFixed(0) + ' km/h'; q.good = kmh >= q.goal;
        if (done >= q.len) this.end(r, q.good, '시속 ' + kmh.toFixed(0) + ' km 로 통과'); else if (q.el > 150) this.end(r, false, '문에 닿지 못했어요'); break; }
      case 'chase': { const b = r.bots[q.bi], gap = b ? b.pos - r.dist : 0, left = q.limit - q.el; q.prog = 1 - gap / Math.max(1, q.gap0); q.left = sec(left); q.val = Math.max(0, Math.round(gap)) + ' m'; q.good = gap <= Math.max(0, r.v - (b ? b.v : 0)) * left;
        if (gap <= 0) this.end(r, true); else if (left <= 0 || !b || b.fin != null) this.end(r, false, Math.round(gap) + ' m 남았어요'); break; }
      case 'bridge': { const b = r.bots[q.bi], a = r.atk && r.atk.cur, gap = b ? b.pos - r.dist : 0, left = q.limit - q.el; if (gap > q.peak) q.peak = gap;
        q.prog = 1 - clamp((gap - 4) / Math.max(8, q.peak - 4), 0, 1); q.left = sec(left); q.val = Math.max(0, Math.round(gap)) + ' m'; q.good = gap <= 5 || gap < q.peak - 1.5;
        if (a ? a.joined || (a.t >= a.go && gap <= 5) : b && gap < 7) this.end(r, true, a ? (a.joined ? '선두 그룹에 합류' : '뒤에 붙었어요') : '어택을 막아 냈어요'); else if (left <= 0 || !a || !b || b.fin != null) this.end(r, false, Math.max(1, Math.round(gap)) + ' m 앞에 있어요'); break; }
      case 'duel': { const b = r.bots[q.bi], lead = b ? r.dist - b.pos : 0; q.prog = done / q.len; q.left = Math.max(0, Math.round(q.len - done)) + ' m'; q.val = (lead >= 0 ? '+' : '−') + Math.abs(lead).toFixed(0) + ' m'; q.good = lead >= 0;
        if (done >= q.len) this.end(r, !b || b.pos < q.z, '간발의 차이였어요'); else if (b && b.pos >= q.z) this.end(r, false, Math.round(q.len - done) + ' m 뒤졌어요'); else if (q.el > 200) this.end(r, false, '시간이 너무 걸렸어요'); break; }
      case 'push': q.prog = done / q.len; q.left = Math.max(0, Math.round(q.len - done)) + ' m'; q.val = Math.round(avg) + ' W'; q.good = avg >= q.goal;
        if (done >= q.len) this.end(r, q.good, '평균 ' + Math.round(avg) + ' W'); else if (q.el > 240) this.end(r, false, '시간이 너무 걸렸어요'); break;
    }
  },
  end(r, ok, why) {
    const Q = r.q, q = Q.cur, br = q.k === 'bridge'; if (ok || !br) Q.n++; q.state = 'end'; q.ok = ok; q.endT = r.t + 3.5; q.z = null; if (ok) q.prog = 1;
    if (q.k === 'duel' && r.bots[q.bi]) delete r.bots[q.bi].duel;
    if (ok) {
      Q.ok++; Q.combo++; if (Q.combo > Q.best) Q.best = Q.combo;
      q.got = Math.round(q.xp * (1 + 0.25 * Math.min(Q.combo - 1, 4))); Q.xp += q.got; r.xpBonus += q.got;      // 연속으로 성공하면 보상이 커진다(5연속부터 2배)
      Game.toast((br ? '🤝 ' + why + '! +' : '✅ 퀘스트 성공! +') + q.got + ' XP' + (Q.combo >= 2 ? ' · ' + Q.combo + '연속 🔥' : ''), 'good'); Sound.good(); Voice.say((br ? why : '퀘스트 성공') + (Q.combo >= 2 ? '. ' + Q.combo + '연속' : ''), 2);
      if (R.t3 && typeof T3 !== 'undefined') { try { T3.party(2.4); } catch (e) { } }
    } else if (br) { Game.toast('놓쳤어요 — ' + why + '. 무리와 함께 다시 잡아요'); Sound.soft(); }      // 내가 고른 도전이 아니라서 실패로 세지 않는다(연속 성공도 그대로)
    else { Q.combo = 0; Game.toast('퀘스트 실패' + (why ? ' — ' + why : '')); Sound.soft(); Voice.say('아쉬워요. 다음 퀘스트에서 만회해요'); }
    if (ok || !br) Q.log.push({ k: q.k, icon: q.icon, name: q.name, ok, xp: q.got }); Q.last2 = Q.last; Q.last = q.k; Q.next = r.t + 3.5 + 100 + Math.random() * 80;
  },
  // 결과 화면·기록용
  result(r) { const Q = r.q; return Q && Q.n ? { n: Q.n, ok: Q.ok, xp: Q.xp, best: Q.best } : null; }
};
