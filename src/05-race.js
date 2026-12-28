/* ===== 레이스 전개 (Atk): 어택 · 선두 그룹 · 무리의 추격 =====
   레이스에서 2~4분에 한 번, 선수 한둘이 무리를 벗어나 치고 나간다. 따라붙어 무리에서 떨어져 나오면 「선두 그룹」이 되고, 함께 앞을 번갈아 끌며 달아난다. 남으면 무리와 함께 서서히 따라잡는다.
   막판(2.6 km 안쪽)에 나간 어택은 끝까지 버티기도 한다. 내가 혼자 앞서 나가면 무리에서 한 명이 따라붙는다.
   세기는 모두 기준 파워(r.pace.ref = 내가 내는 파워)에 대한 비율이라, 약하게 타는 사람도 잠깐 힘을 내면 따라붙을 수 있다.
   r.atk = { next: 다음 어택 시각, n: 지금까지 몇 번, last: 지난번 선수, cur }
     cur = { i: [봇 번호…], st, t: 지난 시간(초), go: 튀어 나가는 시간, away: 앞에서 버티는 시간, win: 끝까지 버틸까, seen: 가장 멀었던 간격, mine: 내가 먼저 나갔나, joined: 내가 선두 그룹에 있나, sec: 거기서 달린 시간, free: 무리가 아직 쫓지 않는 시간 }
     st: 'go' 튀어 나감 → 'away' 앞에서 버팀 → 'back' 지쳐서 처짐.  봇에는 b.atk = st, b.tired = 지친 상태가 끝나는 시각
   r.story = [{ t, d, k, tx }] 레이스 하이라이트, r.rankH = 10초마다 내 순위 → 결과 화면의 「레이스 흐름」(res.story) */
const Atk = {
  force: null,      // 검사에서 바로 내 보고 싶을 때: { i: [봇 번호], win }
  on(r) { return r.mode === 'race' && r.total > 2400 && r.bots.length > 3 && !!r.pace; },
  init(r) { r.atk = { next: 85 + Math.random() * 45, cur: null, n: 0, last: -1, solo: 0, s: 0 }; r.story = []; r.rankH = []; },
  names(r, c) { return c.i.map(k => r.bots[k].name).join('·'); },
  jo(w, a, b) { const c = w.charCodeAt(w.length - 1) - 0xAC00; return w + (c >= 0 && c < 11172 && c % 28 ? a : b); },      // 받침에 따라 을/를 · 이/가
  note(r, k, tx) { if (r.story && r.story.length < 40) r.story.push({ t: Math.round(r.t), d: Math.round(r.dist), k, tx }); },
  place(r) { let n = 1; for (const b of r.bots) if (b.fin != null || b.pos > r.dist) n++; return n; },

  // 누가 나설까: 오르막에서는 산을 잘 타는 선수, 평지에서는 스프린터. 내 둘레(뒤 back m ~ 앞 14 m)에 있고 지치지 않은 선수 가운데서
  who(r, not, back) {
    const up = gradeAt(r.rt, r.dist + 60) > 0.025, W = up ? { climb: 5, wild: 2, all: 1.2, sprint: 0.2 } : { climb: 0.7, wild: 2.4, all: 1.2, sprint: 2.4 }, L = [];
    r.bots.forEach((b, i) => { const g = b.pos - r.dist; if (b.fin == null && !b.duel && !(b.tired > r.t) && !not.includes(i) && g > -(back || 7) && g < 14) L.push([i, W[b.k] || 1]); });
    let u = Math.random() * L.reduce((a, x) => a + x[1], 0); for (const x of L) if ((u -= x[1]) <= 0) return x[0]; return -1;
  },
  // 치고 나간 선수가 내는 힘의 배율. gap = 평지 시속 20 km 로 고친, 나와의 간격(m)
  mul(r, b, gap) {
    const c = r.atk.cur; if (!c) return 1;
    if (c.joined) { const k = c.i.indexOf(r.bots.indexOf(b)), want = (Math.floor(c.sec / 25) % 2 ? -3.5 : 4.5) - k * 4; return clamp(1.02 - (gap - want) / 30, 0.75, 1.3); }      // 선두 그룹: 25초마다 앞을 바꿔 가며 끈다
    if (b.atk === 'go') return c.mine ? 1.8 : 1.6;
    return b.atk === 'away' ? (gap > 34 ? clamp(1.1 - (gap - 34) / 60, 0.7, 1.1) : 1.2) : 0.86;      // 혼자 앞서도 45 m(약 8초)보다 멀리는 못 간다
  },
  // 남은 무리의 배율: 누가 나가면 45초쯤은 서로 눈치를 본다(그사이 쫓아 나가면 무리에서 벗어날 수 있다). 그다음에는 힘을 모아 쫓는다
  rest(r, c, gap) { return c.joined ? (gap > 0 ? 1 : c.free > 0 ? 0.94 : 1.03) : c.t < 45 ? (gap < 8 ? 0.93 : 0.96) : 1.02; },
  // 파워 P 로 따라가면 몇 초 만에 뒤에 붙나 (상대가 튀어 나가는 것까지 함께 계산한다)
  reach(r, b, P, go) {
    const g = effGrade(r, gradeAt(r.rt, r.dist)), W = r.pace.ref * b.f, h = 0.5; let v = Math.max(1, r.v), u = Math.max(1, b.v), d = b.pos - r.dist, t = 0;
    while (t < 100 && (t < 8 || d > 4)) { v = stepSpeed(v, t < 3 ? r.pace.ref : P, g, r.mass, CDA * (d < 9 ? 0.87 : 1), h); u = stepSpeed(u, W * (t < go ? 1.6 : d > 34 ? 1 : 1.2), g, r.mass, CDA, h); d += (u - v) * h; t += h; }
    return t;
  },
  start(r, F) {
    const A = r.atk, first = F ? F.i[0] : this.who(r, [A.last]); if (first < 0) { A.next = r.t + 15; return; }
    const left = r.total - r.dist, i = F ? F.i.slice() : [first]; if (!F && Math.random() < 0.35) { const j = this.who(r, [first, A.last]); if (j >= 0 && Math.abs(r.bots[j].pos - r.bots[first].pos) < 8) i.push(j); }
    const c = A.cur = { i, st: 'go', t: 0, go: 16 + Math.random() * 5, away: 55 + Math.random() * 55, win: F ? !!F.win : left < 2600 && Math.random() < 0.45, seen: 0, mine: false, joined: false, free: 0, sec: 0 }; A.n++; A.last = first;
    for (const k of i) r.bots[k].atk = 'go'; const nm = this.names(r, c), b = r.bots[first]; this.note(r, 'atk', nm + ' 어택');
    Game.toast('🚀 ' + nm + ' 어택!', 'go'); Sound.go();
    const P = Quest.lv(r) * 1.3, t = this.reach(r, b, P, c.go), Q = r.q;      // 따라붙기 도전: 낼 만한 힘으로 붙을 수 있을 때만
    if (Q && Quest.on(r) && !Q.cur && t < 62) { const limit = clamp(Math.ceil((t * 1.2 + 8) / 5) * 5, 30, 80); Quest.open(r, 'bridge', { bi: first, limit, peak: 0, lead: 2, text: limit + '초 안에 ' + b.name + ' 뒤에 붙기', say: this.jo(b.name, '이', '가') + ' 치고 나갑니다. ' + limit + '초 안에 뒤에 붙으세요' }, true); }
    else Voice.say(nm + ', 어택', 2);
  },
  // 내가 혼자 앞서 나갔을 때: 무리에서 한 명이 따라 나온다
  follow(r) {
    const A = r.atk, k = this.who(r, [], 60); if (k < 0) return false; const c = A.cur = { i: [k], st: 'go', t: 0, go: 80, away: 60, win: false, seen: 0, mine: true, joined: false, free: 0, sec: 0 };
    A.last = k; r.bots[k].atk = 'go'; return true;
  },
  // 어택을 끝낸다. how: 'pack' 무리가 우리를 따라잡음 · 'catch' 무리가 그 선수를 따라잡음 · 'alone' 함께 가던 선수가 떨어져 나감 · '' 조용히
  stop(r, how) {
    const A = r.atk, c = A.cur, nm = this.names(r, c); for (const k of c.i) { const b = r.bots[k]; b.atk = null; b.tired = r.t + 70; } A.cur = null; A.next = r.t + 100 + Math.random() * 110 + Math.min(80, A.n * 12);
    if (c.sec > 9 && how) { const xp = clamp(Math.round(c.sec / 5), 5, 30); r.xpBonus += xp;
      if (how === 'pack') { this.note(r, 'back', '무리에 잡힘 (' + Voice.dur(c.sec) + ' 앞서 달림)'); Game.toast('무리가 따라붙었어요 — ' + fmtTime(c.sec) + ' 앞서 달렸어요 +' + xp + ' XP'); Voice.say('무리가 따라붙었어요'); return; } }
    if (how === 'alone') { A.solo = 99; this.note(r, 'solo', this.jo(nm, '을', '를') + ' 떼어 내고 단독 선두'); Game.toast('🔥 ' + this.jo(nm, '을', '를') + ' 떼어 냈어요 — 단독 선두!', 'good'); Sound.good(); Voice.say('단독 선두', 2); }
    else if (how === 'catch' && c.seen > 9) { this.note(r, 'catch', nm + ' 따라잡음'); Game.toast('무리가 ' + this.jo(nm, '을', '를') + ' 따라잡았어요', 'good'); Voice.say(this.jo(nm, '을', '를') + ' 따라잡았어요'); }
  },
  // 1초마다 (Pack.tick 에서 부른다)
  tick(r) {
    const A = r.atk; if (!A || r.mode !== 'race' || !r.started) return; const left = r.total - r.dist, c = A.cur;
    if (A.s++ % 10 === 0 && r.rankH.length < 3000) r.rankH.push(this.place(r)); if (!this.on(r)) return;
    if (left <= 1000 && !A.k1 && r.total > 2500) { A.k1 = 1; this.note(r, 'km', '마지막 1 km · ' + this.place(r) + '위'); }
    if (!c) {
      if (this.force) { const F = this.force; this.force = null; this.start(r, F); return; }
      this.alone(r, left); if (A.cur) return;
      if (r.t < A.next || left < 1300 || r.v < 1.2 || (r.zeroT || 0) > 2) return;
      if (A.solo > 0) { A.next = r.t + 10; return; }
      if (r.q && r.q.cur && r.q.cur.state !== 'end') { A.next = r.t + 6; return; }      // 퀘스트가 끝난 다음에
      if (r.bots.some(b => b.fin == null && b.pos > r.dist + 16)) { if ((A.wait = (A.wait || 0) + 1) < 9) { A.next = r.t + 8; return; } } A.wait = 0;      // 무리가 길게 늘어져 내가 뒤에 있으면 모일 때까지 조금 기다린다
      if (r.segs.some(s => (s.on && s.d.type === 'sprint') || (!s.on && s.next > r.dist && s.next - r.dist < 250))) { A.next = r.t + 10; return; }
      this.start(r); return;
    }
    c.t++; const L = c.i.map(k => r.bots[k]).filter(b => b.fin == null), P = L.map(b => b.pos); if (!L.length) { this.stop(r, ''); return; }
    const back = r.bots.reduce((a, b) => b.atk ? a : Math.max(a, b.fin != null ? -1e9 : b.pos), -1e9), top = Math.max(...P), low = Math.min(...P), near = P.reduce((a, x) => Math.abs(x - r.dist) < Math.abs(a - r.dist) ? x : a, 1e9) - r.dist;      // back: 남은 무리의 맨 앞, near: 가장 가까운 그 선수(앞 +)
    if (top - r.dist > c.seen) c.seen = top - r.dist;
    if (left <= 300) { if (!c.joined && c.seen > 9 && low - r.dist > 12) this.note(r, 'win', this.names(r, c) + ' 결승까지 버팀'); this.stop(r, ''); return; }
    if (c.joined) {
      c.sec++; if (c.free > 0) c.free--;
      if (near > 16) { c.joined = false; c.st = ''; this.set(r, c, 'away'); c.away = Math.max(c.away, c.t - c.go + 25); this.note(r, 'drop', '선두 그룹에서 떨어짐'); Game.toast('선두 그룹에서 떨어졌어요 — 무리와 함께 다시 잡아요'); Sound.soft(); }
      else if (c.sec > 8 && (r.dist - back < 5 || (back > top - 3 && r.dist - back < 11))) this.stop(r, 'pack');
      else if (near < -16 || (c.sec > 8 && back > top - 3)) this.stop(r, 'alone');
      else if (c.sec === 20 || (c.sec > 60 && c.sec % 75 === 0)) { const d = Math.round(Math.min(r.dist, low) - back); if (d > 8 && d < 400) Voice.say('뒤의 무리와 ' + d + '미터'); }
      return;
    }
    if (c.st === 'go' && c.t >= c.go && (c.mine || top - back > 11 || c.t > 42)) this.set(r, c, 'away'); else if (c.st === 'away' && !c.win && c.t >= c.go + c.away) this.set(r, c, 'back');
    if (c.st !== 'back' && c.t >= 6 && near <= 5 && near > -7 && Math.min(r.dist, low) - back >= 9) {      // 나란히 있고 무리는 뒤로 떨어졌다 → 선두 그룹
      c.joined = true; c.free = 45; this.set(r, c, 'away'); const nm = this.names(r, c); this.note(r, 'join', c.mine ? nm + '와(과) 둘이 앞서 나감'.replace('와(과)', this.jo(nm, '과', '와').slice(nm.length)) : '선두 그룹에 합류');
      if (c.mine) { Game.toast('🤝 ' + this.jo(nm, '이', '가') + ' 따라붙었어요 — 둘이 달아나요!', 'good'); Sound.tick(); Voice.say(this.jo(nm, '이', '가') + ' 따라붙었어요'); }
      else if (!(r.q && r.q.cur && r.q.cur.k === 'bridge')) { Game.toast('🤝 선두 그룹에 합류했어요!', 'good'); Sound.good(); Voice.say('선두 그룹에 합류했어요', 2); }
    } else if (c.mine ? c.t > 80 || r.dist - back < 6 : (c.st !== 'go' && c.t >= c.go + 6 && back > top - 3) || c.t > 420) this.stop(r, c.mine ? '' : 'catch');
  },
  // 순위표 위의 한 줄: 앞서 나간 선수와의 간격, 내가 낀 선두 그룹과 무리의 간격
  line(r) {
    const c = r.atk && r.atk.cur; if (!c || c.t < 4) return null; const L = c.i.map(k => r.bots[k]).filter(b => b.fin == null && b.atk); if (!L.length) return null;
    if (c.joined) { const back = r.bots.reduce((a, b) => b.atk || b.fin != null ? a : Math.max(a, b.pos), -1e9), d = Math.round(Math.min(r.dist, ...L.map(b => b.pos)) - back); return { on: true, tx: '🔥 선두 그룹 · 무리와 ' + Math.max(0, d) + ' m' }; }
    const g = Math.round(Math.max(...L.map(b => b.pos)) - r.dist); return g > 3 ? { on: false, tx: '🚀 ' + this.names(r, c) + ' · 앞 ' + g + ' m' } : null;
  },
  set(r, c, st) { c.st = st; for (const k of c.i) if (r.bots[k].atk) r.bots[k].atk = st; },
  // 어택이 없을 때 내가 혼자 앞서 나가면 알려 주고(레이스에 세 번까지), 두 번에 한 번쯤은 한 명이 따라 나온다
  alone(r, left) {
    const A = r.atk; if (left < 350 || r.t < 40) return; const back = r.bots.reduce((a, b) => Math.max(a, b.fin != null ? 1e9 : b.pos), -1e9), d = r.dist - back;
    if (d > 13) { if (++A.solo === 6 && (A.solN || 0) < 3) { A.solN = (A.solN || 0) + 1; r.xpBonus += 10; this.note(r, 'solo', '내가 단독 선두 (' + Math.round(d) + ' m)'); Game.toast('🔥 단독 선두! 뒤와 ' + Math.round(d) + ' m', 'good'); Sound.good(); Voice.say('단독 선두예요. 뒤와 ' + Math.round(d) + '미터', 2); }
      else if (A.solo === 14 && left > 900 && !(r.q && r.q.cur) && Math.random() < 0.6) this.follow(r); } else if (d < 5) A.solo = 0;
  },
  result(r) { return r.mode === 'race' && r.rankH && r.rankH.length >= 6 ? { dt: 10, of: r.bots.length + 1, rank: r.rankH.slice(), ev: (r.story || []).slice() } : null; },

  /* --- 결과 화면: 레이스 흐름 (순위 그래프 + 하이라이트) --- */
  ICON: { atk: '🚀', join: '🤝', drop: '↘️', catch: '🎣', back: '🌊', solo: '🔥', win: '🏁', km: '🚩' },
  sumHtml(res) {
    const S = res.story; if (!S || !S.rank || S.rank.length < 6) return '';
    const best = Math.min(...S.rank), led = S.rank.filter(x => x === 1).length * S.dt, ev = S.ev || [];
    return '<div class="card" id="storyCard"><h2>레이스 흐름</h2><canvas id="rkChart" class="an-chart rk-chart"></canvas><p class="hint">주황 선이 내 순위예요. 가장 앞섰을 때 ' + best + '위' + (led >= 20 ? ', 1위로 달린 시간 ' + fmtTime(led) : '') + '.</p>' +
      (ev.length ? '<div class="ev-list">' + ev.slice(0, 14).map(e => '<div><small>' + fmtTime(e.t) + ' · ' + (e.d / 1000).toFixed(1) + ' km</small><span>' + (this.ICON[e.k] || '·') + ' ' + esc(e.tx) + '</span></div>').join('') + '</div>' : '') + '</div>';
  },
  draw(res) {
    const c = $('rkChart'), S = res.story; if (!c || !S) return; const dpr = Math.min(2, window.devicePixelRatio || 1), W = c.width = Math.round(c.clientWidth * dpr), H = c.height = Math.round(c.clientHeight * dpr), g = c.getContext('2d'); if (!W || !H) return;
    const n = S.rank.length, T = Math.max(res.time || 0, (n - 1) * S.dt), px = 30 * dpr, py = 14 * dpr, x = t => px + t / T * (W - px - 10 * dpr), y = k => py + (k - 1) / Math.max(1, S.of - 1) * (H - py - 20 * dpr);
    g.font = '600 ' + 11 * dpr + 'px system-ui, sans-serif'; g.textBaseline = 'middle'; g.textAlign = 'right';
    for (const k of [1, Math.round((S.of + 1) / 2), S.of]) { g.strokeStyle = 'rgba(255,255,255,.13)'; g.lineWidth = dpr; g.beginPath(); g.moveTo(px, y(k)); g.lineTo(W - 10 * dpr, y(k)); g.stroke(); g.fillStyle = 'rgba(255,255,255,.62)'; g.fillText(k + '위', px - 5 * dpr, y(k)); }
    g.textAlign = 'center'; for (let m = 0, st = T > 5400 ? 1800 : T > 2400 ? 600 : T > 900 ? 300 : 120; m <= T; m += st) if (m) g.fillText(m / 60 + '분', x(m), H - 8 * dpr);
    for (const e of S.ev || []) if (e.k === 'atk' || e.k === 'join') { g.strokeStyle = e.k === 'atk' ? 'rgba(255,138,76,.55)' : 'rgba(61,220,132,.7)'; g.setLineDash([3 * dpr, 3 * dpr]); g.beginPath(); g.moveTo(x(e.t), py - 6 * dpr); g.lineTo(x(e.t), H - 18 * dpr); g.stroke(); g.setLineDash([]); }
    const R = S.rank.concat(res.completed && res.place ? [res.place] : []), at = i => i < n ? Math.min(T, i * S.dt) : T;
    g.lineJoin = 'round'; g.lineWidth = 2.6 * dpr; g.strokeStyle = '#ffb224'; g.beginPath(); R.forEach((k, i) => { if (!i) { g.moveTo(x(at(0)), y(k)); return; } const a = x(at(i - 1)), b = x(at(i)); g.bezierCurveTo((a + b) / 2, y(R[i - 1]), (a + b) / 2, y(k), b, y(k)); }); g.stroke();
    g.fillStyle = '#fff'; g.beginPath(); g.arc(x(at(R.length - 1)), y(R[R.length - 1]), 4 * dpr, 0, 6.3); g.fill();
  }
};
