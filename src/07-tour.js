/* ============================================================
   스테이지 투어 (Tour) — 며칠에 걸쳐 스테이지를 하나씩 달려 종합 순위를 겨룬다. 혼자 타도 이어 갈 긴 목표.
   · 상대는 레이스의 봇 8명 그대로(이름·세기). 여기서는 성격(스프린터·클라이머·올라운더)이 있어 스테이지 종류에 따라 세기가 달라지고, 날마다 컨디션이 조금 다르다.
   · 종합(옐로): 스테이지 시간의 합 − 보너스(1~3위 10·6·4초). 포인트(그린): 결승 순위 + 스프린트 구간. 산악(물방울): KOM 구간.
   · 스테이지는 완주해야 기록된다. 하루에 몇 개를 타도 되고, 며칠을 쉬어도 된다.
   저장: Store.d.tour = { id, at, seed, st: [{ tm: [9], pt: [9], km: [9], place }] }  (9 = 봇 8명 + 맨 끝이 나), 끝난 투어는 Store.d.tours
   ============================================================ */
const Tour = {
  DEFS: {
    mini: { name: '미니 투어', desc: '평지에서 시작해 남산에서 끝나요', stages: [
      { route: 'crit', laps: 4, type: 'flat', name: '도심 야간 크리테' }, { route: 'gyeongju', laps: 1, type: 'flat', name: '경주 벚꽃 호반길' },
      { route: 'hills', laps: 1, type: 'hilly', name: '노을 구릉' }, { route: 'namsan', laps: 1, type: 'mountain', name: '남산 업힐 결승' }] },
    grand: { name: '그랜드 투어', desc: '도심에서 지리산까지', stages: [
      { route: 'crit', laps: 3, type: 'flat', name: '프롤로그 · 도심 크리테' }, { route: 'river', laps: 2, type: 'flat', name: '강변 스프린트' },
      { route: 'hills', laps: 1, type: 'hilly', name: '노을 구릉' }, { route: 'jeju', laps: 1, type: 'hilly', name: '제주 해안도로' },
      { route: 'bugak', laps: 1, type: 'mountain', name: '북악 팔각정' }, { route: 'saemangeum', laps: 1, type: 'flat', name: '새만금 방조제' },
      { route: 'jirisan', laps: 1, type: 'mountain', name: '여왕 스테이지 · 지리산 정령치' }] }
  },
  TYPE: { flat: { icon: '➡️', name: '평지' }, hilly: { icon: '〰️', name: '구릉' }, mountain: { icon: '⛰️', name: '산악' } },
  // 스테이지 종류에 따라 달라지는 세기 (성격은 BOTS 의 k)
  MOD: { sprint: { flat: 0.015, hilly: -0.01, mountain: -0.025 }, climb: { flat: -0.015, hilly: 0.01, mountain: 0.025 }, all: { flat: 0, hilly: 0, mountain: 0 }, wild: { flat: 0, hilly: 0, mountain: 0 } },
  PTS: [25, 20, 16, 13, 10, 8, 6, 4, 2], SEG: [5, 3, 1], BONUS: [10, 6, 4],
  YELLOW: '#ffd60a', GREEN: '#22c55e', DOTS: '#ef4444',
  pending: false,

  cur() { const t = Store.d.tour; return t && this.DEFS[t.id] && Array.isArray(t.st) ? t : null; },
  def(t) { t = t || this.cur(); return t ? this.DEFS[t.id] : null; },
  begin(id) { if (!this.DEFS[id]) return; Store.d.tour = { id, at: Date.now(), seed: Math.floor(Math.random() * 1e6), st: [] }; Store.save(); },
  quit() { Store.d.tour = null; Store.save(); },
  next(t) { t = t || this.cur(); if (!t) return -1; return t.st.length < this.DEFS[t.id].stages.length ? t.st.length : -1; },
  // 홈 화면의 「스테이지 출발」이 pending 을 세우고, Game.start 가 take() 로 가져간다
  take() { if (!this.pending) return null; this.pending = false; const t = this.cur(), i = this.next(t); if (i < 0) return null; const s = this.DEFS[t.id].stages[i]; return ROUTES[s.route] ? Object.assign({ i }, s) : null; },

  // 봇의 세기를 스테이지 종류와 그날 컨디션으로 바꾸고, 저지를 입힌다
  apply(r, ts) {
    const t = this.cur(); if (!t) return; r.tour = { id: t.id, i: ts.i, type: ts.type };
    const rnd = rng(t.seed + ts.i * 131 + 7), diff = (DIFFS[Store.d.settings.difficulty] || DIFFS[1]).d;
    r.bots.forEach((b, i) => { const k = BOTS[i].k || 'all', form = (rnd() - 0.5) * (k === 'wild' ? 0.05 : 0.025); b.f = BOTS[i].f + diff + this.MOD[k][ts.type] + form; });
    this.dress(r);
    const s = t.st.length ? this.standings(t) : null, me = s ? s.gc.findIndex(x => x.me) + 1 : 0;
    setTimeout(() => { if (Game.ride === r) Game.toast('🚩 스테이지 ' + (ts.i + 1) + ' · ' + ts.name + (me ? ' — 종합 ' + me + '위' + (me > 1 ? ' (' + this.gapStr(s.gc[me - 1].t - s.gc[0].t) + ')' : '') : ''), 'go'); }, 800);
  },
  // 저지: 앞 스테이지까지의 선두가 입는다 (옐로 > 그린 > 물방울)
  dress(r) {
    const t = this.cur(); if (!t || !r.tour || !t.st.length) return; const s = this.standings(t), lead = { [s.gc[0].i]: this.YELLOW };
    if (lead[s.pts[0].i] == null && s.pts[0].pts > 0) lead[s.pts[0].i] = this.GREEN; if (lead[s.kom[0].i] == null && s.kom[0].kom > 0) lead[s.kom[0].i] = this.DOTS;
    r.bots.forEach((b, i) => { if (lead[i]) b.c = lead[i]; });
    if (lead[8]) r.jersey = { name: lead[8] === this.YELLOW ? '옐로 저지' : lead[8] === this.GREEN ? '그린 저지' : '산악왕 저지', c: lead[8], lead: true };
  },
  // 종합 순위: rows[i] = { i, name, me, c, t(시간 합 − 보너스), pts, kom }
  standings(t) {
    t = t || this.cur(); const rows = []; for (let i = 0; i < 9; i++) rows.push({ i, name: i < 8 ? BOTS[i].name : '나', me: i === 8, c: i < 8 ? BOTS[i].c : (JERSEYS[Store.d.settings.jersey] || JERSEYS[0]).c, t: 0, pts: 0, kom: 0 });
    if (t) for (const s of t.st) for (let i = 0; i < 9; i++) { rows[i].t += s.tm[i] || 0; rows[i].pts += s.pt[i] || 0; rows[i].kom += s.km[i] || 0; }
    const by = f => rows.slice().sort(f);
    return { rows, gc: by((a, b) => a.t - b.t), pts: by((a, b) => b.pts - a.pts || a.t - b.t), kom: by((a, b) => b.kom - a.kom || a.t - b.t) };
  },
  // 완주한 스테이지를 기록하고 결과 화면에 보일 내용을 res.tour 에 담는다. 더할 XP 를 돌려준다
  record(r, res, completed) {
    const t = this.cur(); if (!t || !r.tour || r.tour.id !== t.id || r.tour.i !== t.st.length) return 0;
    const D = this.DEFS[t.id], st = D.stages[r.tour.i];
    if (!completed || !res.table) { res.tour = { fail: true, i: r.tour.i, name: st.name }; return 0; }
    const idx = n => n === '나' ? 8 : BOTS.findIndex(b => b.name === n), tm = new Array(9).fill(0), pt = new Array(9).fill(0), km = new Array(9).fill(0);
    res.table.forEach((x, p) => { const i = x.me ? 8 : idx(x.name); if (i < 0) return; tm[i] = +(x.t - (this.BONUS[p] || 0)).toFixed(1); pt[i] += this.PTS[p] || 0; });
    // 구간 점수: 구간마다 각자의 가장 빠른 기록으로 1~3위
    r.segs.forEach(sg => { const best = {};
      (sg.board || []).forEach((v, k) => { const i = idx((sg.who || [])[k]); if (i >= 0 && (best[i] == null || v < best[i])) best[i] = v; });
      for (const m of r.segRes) if (m.key === sg.key && (best[8] == null || m.time < best[8])) best[8] = m.time;
      Object.keys(best).sort((a, b) => best[a] - best[b]).slice(0, 3).forEach((i, p) => { (sg.d.type === 'kom' ? km : pt)[i] += this.SEG[p]; }); });
    const place = res.place; t.st.push({ tm, pt, km, place, date: res.day });
    const s = this.standings(t), gcPlace = s.gc.findIndex(x => x.me) + 1, last = t.st.length >= D.stages.length;
    let xp = 60 + (place === 1 ? 60 : 0);
    res.tour = { i: r.tour.i, n: D.stages.length, tourName: D.name, name: st.name, place, pts: pt[8], kom: km[8], bonus: this.BONUS[place - 1] || 0, gcPlace, gap: s.gc[gcPlace - 1].t - s.gc[0].t, behind: gcPlace > 1 ? 0 : (s.gc[1].t - s.gc[0].t),
      gc: s.gc.slice(0, 9).map(x => ({ name: x.name, me: x.me, c: x.c, gap: x.t - s.gc[0].t })), yellow: s.gc[0].name, green: s.pts[0].pts > 0 ? s.pts[0].name : '', dots: s.kom[0].kom > 0 ? s.kom[0].name : '', last };
    if (last) {
      xp += 100 + ([0, 400, 250, 150][gcPlace] || 0);
      const done = { id: t.id, date: res.day, gc: gcPlace, pts: s.pts.findIndex(x => x.me) + 1, kom: s.kom.findIndex(x => x.me) + 1, wins: t.st.filter(x => x.place === 1).length, time: Math.round(s.rows[8].t) };
      (Store.d.tours || (Store.d.tours = [])).unshift(done); if (Store.d.tours.length > 20) Store.d.tours.length = 20; res.tour.final = done; Store.d.tour = null;
    }
    res.tour.xp = xp; return xp;
  },

  gapStr(g) { return g < 0.05 ? '선두' : '+' + (g >= 60 ? Math.floor(g / 60) + ':' + String(Math.floor(g % 60)).padStart(2, '0') : g.toFixed(0) + '초'); },
  dot(c) { return '<i class="t-dot" style="background:' + c + '"></i>'; },
  // 홈 화면 카드
  // 내 속도로 걸리는 시간(어림): 스테이지 하나, 투어 전체 설명
  eta(st) { return ROUTES[st.route] ? Pack.eta(ROUTES[st.route], st.laps) : 0; },
  info(D) { const a = D.stages.map(s => this.eta(s)), m = x => Math.round(x / 300) * 5; return D.stages.length + ' 스테이지 · 한 번에 ' + m(Math.min(...a)) + '~' + m(Math.max(...a)) + '분 · 모두 ' + Pack.etaTxt(a.reduce((x, y) => x + y, 0)); },
  homeHtml() {
    const t = this.cur(), past = Store.d.tours || [];
    if (!t) {
      let h = '<p class="t-lead">며칠에 걸쳐 스테이지를 하나씩 달려 종합 순위를 겨룹니다. 스프린터는 평지에서, 클라이머는 산에서 강해요.</p><div class="t-pick">';
      for (const id in this.DEFS) { const d = this.DEFS[id]; h += '<button class="btn" data-tour="' + id + '"><b>' + d.name + '</b><small>' + d.desc + '</small><small>' + this.info(d) + '</small></button>'; }
      h += '</div>'; if (past.length) { const p = past[0], d = this.DEFS[p.id]; h += '<p class="t-past">지난 투어: ' + (d ? d.name : '') + ' 종합 ' + p.gc + '위' + (p.wins ? ' · 스테이지 ' + p.wins + '승' : '') + ' (' + p.date + ')</p>'; }
      return h;
    }
    const D = this.DEFS[t.id], i = this.next(t), s = this.standings(t), me = s.gc.findIndex(x => x.me) + 1;
    let h = '<div class="t-stages">' + D.stages.map((st, k) => { const done = t.st[k]; return '<div class="t-st' + (done ? ' done' : k === i ? ' now' : '') + '"><span>' + this.TYPE[st.type].icon + '</span><div><b>' + (k + 1) + '. ' + st.name + '</b><em>' + (ROUTES[st.route] ? (ROUTES[st.route].len * st.laps / 1000).toFixed(1) + ' km' + (done ? '' : ' · ' + Pack.etaTxt(this.eta(st))) : '') + '</em></div>' + (done ? '<em>' + done.place + '위</em>' : '') + '</div>'; }).join('') + '</div>';
    if (t.st.length) {
      h += '<div class="t-gc"><small>종합 순위 (' + t.st.length + ' / ' + D.stages.length + ' 스테이지)</small>';
      const show = s.gc.slice(0, 3); if (me > 3) show.push(s.gc[me - 1]);
      for (const x of show) { const p = s.gc.indexOf(x) + 1; h += '<div class="t-row' + (x.me ? ' me' : '') + '"><span>' + p + '</span>' + this.dot(p === 1 ? this.YELLOW : x.c) + '<b>' + x.name + '</b><em>' + this.gapStr(x.t - s.gc[0].t) + '</em></div>'; }
      h += '<p class="t-jer">' + this.dot(this.YELLOW) + '옐로 ' + s.gc[0].name + (s.pts[0].pts > 0 ? ' · ' + this.dot(this.GREEN) + '그린 ' + s.pts[0].name + ' ' + s.pts[0].pts + '점' : '') + (s.kom[0].kom > 0 ? ' · ' + this.dot(this.DOTS) + '산악왕 ' + s.kom[0].name + ' ' + s.kom[0].kom + '점' : '') + '</p></div>';
    }
    const st = D.stages[i];
    h += '<div class="t-go"><button class="btn primary" id="btnTourGo">스테이지 ' + (i + 1) + ' 출발 — ' + this.TYPE[st.type].name + ' · ' + Pack.etaTxt(this.eta(st)) + '</button><button class="btn ghost" id="btnTourQuit">투어 그만두기</button></div>';
    return h;
  },
  // 결과 화면 카드
  sumHtml(res) {
    const T = res.tour; if (!T) return '';
    if (T.fail) return '<div class="card mission"><span>🚩</span><div><small>스테이지 투어</small><b>' + T.name + ' — 완주해야 기록돼요. 다시 도전할 수 있어요.</b></div></div>';
    let h = '<div class="card t-sum"><h3>' + (T.final ? '🏆 ' + T.tourName + ' 완주 — 종합 ' + T.gcPlace + '위' : '🚩 ' + T.tourName + ' · 스테이지 ' + (T.i + 1) + ' / ' + T.n) + ' <em>+' + T.xp + ' XP</em></h3>';
    h += '<p>' + T.name + ' <b>' + T.place + '위</b>' + (T.bonus ? ' (보너스 −' + T.bonus + '초)' : '') + (T.pts ? ' · 포인트 +' + T.pts : '') + (T.kom ? ' · 산악 +' + T.kom : '') + ' → 종합 <b>' + T.gcPlace + '위</b> ' + (T.gcPlace === 1 ? '(2위와 ' + this.gapStr(T.behind).replace('+', '') + ' 차)' : '(' + this.gapStr(T.gap) + ')') + '</p><div class="t-gc">';
    T.gc.slice(0, 5).concat(T.gcPlace > 5 ? [T.gc[T.gcPlace - 1]] : []).forEach(x => { const p = T.gc.indexOf(x) + 1; h += '<div class="t-row' + (x.me ? ' me' : '') + '"><span>' + p + '</span>' + this.dot(p === 1 ? this.YELLOW : x.c) + '<b>' + x.name + '</b><em>' + this.gapStr(x.gap) + '</em></div>'; });
    h += '<p class="t-jer">' + this.dot(this.YELLOW) + '옐로 ' + T.yellow + (T.green ? ' · ' + this.dot(this.GREEN) + '그린 ' + T.green : '') + (T.dots ? ' · ' + this.dot(this.DOTS) + '산악왕 ' + T.dots : '') + '</p></div>';
    if (T.final) h += '<p class="t-past">스테이지 ' + T.final.wins + '승 · 포인트 ' + T.final.pts + '위 · 산악 ' + T.final.kom + '위. 홈 화면에서 새 투어를 시작할 수 있어요.</p>';
    return h + '</div>';
  }
};
