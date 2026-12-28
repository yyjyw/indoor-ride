/* ===== 라이드 기록장 (Log) =====
   라이드의 그래프·구간·순위표까지 기기 안(IndexedDB 의 indoorRide)에 남겨서, 나중에 그때의 결과 화면을 다시 열고 FIT·TCX 파일도 다시 받을 수 있게 한다.
   한 시간에 100 KB 쯤이라 localStorage(약 5 MB)에는 넣지 않는다. 목록의 한 줄(Store.d.history)과는 끝난 시각(date)으로 짝을 맞춘다. IndexedDB 를 못 쓰면 숫자만 보여 준다 */
const Log = {
  MAX: 300, db: null, n: -1, more: false, from: null, busy: false,      // n: 그래프까지 저장된 라이드 수(-1 = 아직 모르거나 쓸 수 없음), from: 목록에서 연 줄이 화면의 어디에 있었는지

  /* --- 저장 --- */
  open() {
    if (!this.db) {
      const p = this.db = new Promise((ok, no) => {
        const q = indexedDB.open('indoorRide', 1);
        q.onupgradeneeded = () => q.result.createObjectStore('rides', { keyPath: 'date' });
        q.onsuccess = () => { const d = q.result; d.onclose = () => { this.db = null; }; d.onversionchange = () => { d.close(); this.db = null; }; ok(d); };
        q.onerror = q.onblocked = () => no(q.error || new Error('blocked'));
      });
      p.catch(() => { if (this.db === p) this.db = null; });
    }
    return this.db;
  },
  // 한 묶음으로 처리하고 기기에 다 쓰였을 때 끝난다. 기기가 대답하지 않아도 화면이 멈추지 않게 정한 시간까지만 기다린다
  run(mode, fn, ms) {
    const job = this.open().then(d => new Promise((ok, no) => { const t = d.transaction('rides', mode), q = fn(t.objectStore('rides')); t.oncomplete = () => ok(q ? q.result : undefined); t.onerror = t.onabort = () => no(t.error || new Error('abort')); }));
    return Promise.race([job, new Promise((ok, no) => setTimeout(() => no(new Error('시간 초과')), ms || 3000))]);
  },
  count() { return this.run('readonly', s => s.count()).then(n => { this.n = n; }, () => { this.n = -1; }); },
  // 결과(res)를 저장한다. 업적에 든 함수처럼 저장할 수 없는 것은 빼고, 오래된 것부터 지워 MAX 개를 지킨다
  put(res) {
    let o; try { o = JSON.parse(JSON.stringify(Object.assign({}, res, { track: null, prevBest: undefined, saveErr: undefined }))); o.track = Object.assign({}, res.track, { h: res.track.h.map(x => x || 0) }); } catch (e) { return Promise.resolve(false); }
    return this.run('readwrite', s => { s.put(o); const q = s.getAllKeys(); q.onsuccess = () => { for (const k of q.result.slice(0, Math.max(0, q.result.length - this.MAX))) s.delete(k); }; }).then(() => { this.count(); return true; }, () => false);
  },
  photo(res) { return this.run('readwrite', s => { const q = s.get(res.date); q.onsuccess = () => { if (q.result) { q.result.photo = res.photo; s.put(q.result); } }; }).catch(() => { }); },      // 완주 사진은 결과보다 몇 초 늦게 나온다
  get(date) { return this.run('readonly', s => s.get(date)); },
  del(date) { return this.run('readwrite', s => { s.delete(date); }).then(() => this.count(), () => { }); },
  clear() { return this.run('readwrite', s => { s.clear(); }).then(() => { this.n = 0; }, () => { }); },
  list() { return this.run('readonly', s => s.getAll(), 20000).then(a => a.map(o => { delete o.photo; return o; }), () => []); },      // 백업에 넣을 것. 사진은 뺀다(한 장에 100 KB 쯤이라 파일이 너무 커진다)
  // 백업 파일에서 온 것으로 통째로 바꾼다. 넣은 수를 돌려준다
  load(list) { const a = (Array.isArray(list) ? list : []).map(o => this.clean(o)).filter(Boolean).slice(-this.MAX); return this.run('readwrite', s => { s.clear(); for (const o of a) s.put(o); }, 20000).then(() => a.length, () => 0); },
  // 꼴을 맞춘다: 깨진 칸은 비우고, 글자에서는 꺾쇠와 따옴표를 뺀다(백업 파일의 글자가 화면 코드로 읽히지 않게)
  clean(o) {
    if (!o || typeof o !== 'object' || !Number.isFinite(o.date)) return null;
    const t = o.track, r = JSON.parse(JSON.stringify(Object.assign({}, o, { track: null })), (k, v) => typeof v === 'string' ? v.replace(/[<>"`]/g, '') : v), num = a => Array.isArray(a) && a.every(Number.isFinite), n = t && num(t.p) ? t.p.length : 0;
    for (const k of ['table', 'newAch', 'segs']) if (!Array.isArray(r[k])) r[k] = []; if (!r.best || typeof r.best !== 'object') r.best = {}; if (r.photo && !/^data:image\/jpeg;base64,[\w+/=]+$/.test(r.photo)) delete r.photo;
    r.track = n > 0 && Number.isFinite(t.t0) && ['c', 'h', 'd', 'e'].every(k => num(t[k]) && t[k].length === n) ? { t0: t.t0, p: t.p, c: t.c, h: t.h, d: t.d, e: t.e, w: num(t.w) ? t.w : [], gaps: Array.isArray(t.gaps) ? t.gaps.filter(g => num(g) && g.length > 1) : [] } : null;
    return r;
  },

  /* --- 다시 보기 --- */
  // 목록의 한 줄에 저장해 둔 나머지를 붙인다. 그래프를 저장하기 전의 기록이면 숫자만 있다
  async full(h) { const a = this.clean(h); let o = null; try { o = this.clean(await this.get(h.date)); } catch (e) { } return Object.assign(a, o || {}); },
  async show(date) {
    const h = Store.d.history.find(x => x.date === date); if (!h || this.busy) return; this.busy = true; const b = this.row(date), from = { date, top: b ? b.getBoundingClientRect().top : 0, y: window.scrollY };
    try { const res = await this.full(h); UI.setTrap(); UI.showSummary(res, true); this.from = from; } finally { this.busy = false; }
  },
  row(date) { return $('history').querySelector('[data-ride="' + date + '"]'); },
  // 목록으로 돌아왔을 때: 눌렀던 줄이 화면의 같은 높이에 오게(그사이 위쪽 칸의 높이가 달라질 수 있어서 스크롤 값으로 맞추지 않는다)
  restore(f) { const b = this.row(f.date); window.scrollTo(0, b ? window.scrollY + b.getBoundingClientRect().top - f.top : f.y); },
  when(h) { const d = new Date(h.date), H = d.getHours(); return (d.getFullYear() === new Date().getFullYear() ? '' : d.getFullYear() + '년 ') + (d.getMonth() + 1) + '월 ' + d.getDate() + '일 (' + '일월화수목금토'[d.getDay()] + ') ' + (H < 12 ? '오전 ' : '오후 ') + (H % 12 || 12) + ':' + String(d.getMinutes()).padStart(2, '0'); },
  mode(h) { return h.mode === 'race' ? '레이스' + (h.place && h.completed !== false ? ' ' + h.place + '위' : '') : h.mode === 'workout' ? (h.woName ? esc(h.woName) : '워크아웃') : '자유 라이드'; },
  // 홈 화면 「지난 라이드」. 펼치면 달마다 묶어서 합계와 함께 모두 보여 준다
  rows() {
    const H = Store.d.history; if (!H.length) return '<div class="dim">아직 기록이 없어요. 첫 라이드를 시작해 보세요.</div>';
    const list = this.more ? H : H.slice(0, 6); let ym = '', o = '';
    for (const h of list) {
      const m = h.day.slice(0, 7);
      if (this.more && m !== ym) { ym = m; const g = H.filter(x => x.day.slice(0, 7) === m), sum = f => g.reduce((a, x) => a + (f(x) || 0), 0); o += '<div class="h-month"><b>' + m.slice(0, 4) + '년 ' + +m.slice(5) + '월</b><span>' + g.length + '번 · ' + (sum(x => x.dist) / 1000).toFixed(1) + ' km · ' + fmtTime(sum(x => x.time)) + '</span></div>'; }
      o += '<button type="button" class="h-row" data-ride="' + h.date + '"><span class="h-name"><b>' + esc(h.routeName) + '</b><small>' + h.day.slice(5).replace('-', '/') + ' · ' + this.mode(h) + (h.sim ? ' · 시뮬레이션' : '') + '</small></span><span>' + (h.dist / 1000).toFixed(1) + ' km</span><span>' + fmtTime(h.time) + '</span><span>' + (h.avgP | 0) + ' W</span></button>';
    }
    return o + (H.length > 6 ? '<button type="button" class="more" id="hMore">' + (this.more ? '접기' : '지난 라이드 ' + (H.length - 6) + '개 더 보기') + '</button>' : '');
  },
  // 이 라이드만 지운다: 목록·누적·훈련 부하·최고 파워에서 뺀다. 레벨·업적·구간 기록은 그대로 둔다
  remove(date) {
    const D = Store.d, i = D.history.findIndex(x => x.date === date); if (i < 0) return Promise.resolve(); const h = D.history.splice(i, 1)[0], T = D.totals, less = (k, v) => { T[k] = Math.max(0, T[k] - (v || 0)); };
    less('rides', 1); less('dist', h.dist); less('climb', h.climb); less('time', h.time); less('kj', h.kj);
    if (D.tssLog[h.day] > 0) { D.tssLog[h.day] -= h.tss || 0; if (!(D.tssLog[h.day] > 0)) delete D.tssLog[h.day]; }
    for (const d in h.best || {}) if (h.best[d] > 0 && h.best[d] >= (D.best[d] || 0)) { const m = Math.max(0, ...D.history.map(x => (x.best && x.best[d]) || 0)); if (m) D.best[d] = m; else delete D.best[d]; }
    if (h.hrPk > 0 && h.hrPk >= (D.hrPeak || 0)) D.hrPeak = Math.max(0, ...D.history.map(x => x.hrPk || 0));
    Store.save(); return this.del(date);
  },

  /* --- 지난번과 비교 --- */
  // 먼저 탄 같은 코스(워크아웃이면 같은 워크아웃)의 기록, 최근 것부터. 견줄 수 있는 것끼리만: 끝까지 탄 것, 같은 랩 수·오르막 부담, 시뮬레이션은 시뮬레이션끼리
  same(res) {
    const wo = res.mode === 'workout', ok = h => h.mode === 'free' ? h.dist >= 1000 : h.completed !== false; if (!ok(res)) return [];
    return Store.d.history.filter(h => h.date < res.date && h.mode === res.mode && !h.sim === !res.sim && ok(h) && (wo ? h.woId === res.woId : h.route === res.route && (res.mode === 'free' || h.laps === res.laps) && (h.ease || 0) === (res.ease || 0)));
  },
  cmpHtml(res) {
    const L = this.same(res), a = L[0]; if (!a) return '';
    const race = res.mode === 'race', free = res.mode === 'free', q = h => h.pk > 0 && res.pk > 0 ? res.pk / h.pk : 1, spd = h => h.time > 0 ? h.dist / h.time * 3.6 : 0, day = h => +h.day.slice(5, 7) + '월 ' + +h.day.slice(8) + '일', span = s => { s = Math.round(Math.abs(s)); return s >= 60 ? Math.floor(s / 60) + '분' + (s % 60 ? ' ' + s % 60 + '초' : '') : s + '초'; };      // q: 왼발 비율을 바꿨으면 지난 파워를 지금의 자로 고친다
    // [이름, 이번, 지난번, 단위, 좋아졌는지(1·-1·0 = 색 없음), 차이]
    const cell = (nm, now, was, u, good, df) => '<div><small>' + nm + '</small><b>' + now + u + '</b><small class="' + (good > 0 ? 'ok' : '') + '">지난번 ' + was + u + (df ? ' · ' + df : '') + '</small></div>', num = (nm, x, y, u, dp, up) => { const d = +(x - y).toFixed(dp); return cell(nm, x.toFixed(dp), y.toFixed(dp), u, d * up, d ? (d > 0 ? '+' : '−') + Math.abs(d).toFixed(dp) : '같음'); };
    const dt = a.time - res.time, dv = spd(res) - spd(a), p0 = a.avgP * q(a), dp = p0 > 0 ? res.avgP / p0 - 1 : 0, ds = (res.woScore || 0) - (a.woScore || 0);
    const head = race ? (Math.abs(dt) < 1 ? '지난번과 같은 시간에 들어왔어요' : '지난번보다 ' + span(dt) + (dt > 0 ? ' 빨랐어요' : ' 늦었어요')) : free ? (Math.abs(dv) < 0.1 ? '지난번과 같은 빠르기였어요' : '지난번보다 시속 ' + Math.abs(dv).toFixed(1) + ' km ' + (dv > 0 ? '빨랐어요' : '느렸어요')) : ds ? '지난번보다 정확도가 ' + Math.abs(ds) + '%p ' + (ds > 0 ? '올랐어요' : '내렸어요') : '지난번과 정확도가 같아요';
    let c = race ? cell('시간', fmtTime(res.time), fmtTime(a.time), '', dt >= 1 ? 1 : 0, Math.abs(dt) < 1 ? '같음' : (dt > 0 ? '−' : '+') + span(dt)) : free ? num('평균 속도', spd(res), spd(a), ' km/h', 1, 1) : num('정확도', res.woScore || 0, a.woScore || 0, '%', 0, 1);
    c += num('평균 파워', res.avgP, p0, ' W', 0, 1); if (res.avgHr > 0 && a.avgHr > 0) c += num('평균 심박', res.avgHr, a.avgHr, ' bpm', 0, 0);
    let tx = ''; if (race) { const b = L.reduce((x, y) => y.time < x.time ? y : x); tx = L.length < 2 ? '' : res.time < b.time ? '이 코스를 ' + (L.length + 1) + '번 달린 가운데 가장 빨라요. ' : '가장 빠른 기록은 ' + fmtTime(b.time) + ' (' + day(b) + ')이에요. '; }
    if (res.avgHr > 0 && a.avgHr > 0 && Math.abs(dp) <= 0.04 && a.avgHr - res.avgHr >= 3) tx += '비슷한 힘인데 심박이 ' + (a.avgHr - res.avgHr) + ' 낮아졌어요. 체력이 붙고 있다는 신호일 수 있어요.';
    return '<div class="card" id="cmpCard"><h2>' + head + ' <small class="dim" style="font-weight:500">' + (a.day === res.day ? '같은 날 먼저 탄 라이드와 비교' : day(a) + ' 라이드와 비교') + '</small></h2><div class="totals">' + c + '</div>' + (tx ? '<p class="hint">' + tx + '</p>' : '') + '</div>';
  },

  /* --- 분석 그래프 짚기 --- */
  // 짚은 곳의 시각·거리·파워(그래프처럼 5초 평균)·회전수·심박·속도·경사
  at(k, i) {
    const n = k.p.length, mean = (A, a, b) => { let s = 0; for (let j = a; j <= b; j++) s += A[j]; return s / (b - a + 1); }, a = Math.max(0, i - 3), b = Math.min(n - 1, i + 2), c = Math.max(0, i - 8), d = Math.min(n - 1, i + 8), dd = k.d[d] - k.d[c];
    return { t: i + 1, km: k.d[i] / 1000, w: Math.round(mean(k.p, Math.max(0, i - 4), i)), rpm: k.c[i] | 0, hr: k.h[i] | 0, v: b > a ? (k.d[b] - k.d[a]) / (b - a) * 3.6 : 0, g: dd > 5 ? (k.e[d] - k.e[c]) / dd * 100 : 0 };
  },
  point(e) {
    const c = $('anChart'), k = UI.lastRes && UI.lastRes.track; if (!c || !k || e.target !== c) return;
    const b = c.getBoundingClientRect(), w = b.width - 42, x = clamp((e.clientX - b.left - 36) / w, 0, 1), o = this.at(k, Math.round(x * (k.p.length - 1)));      // 36·42: drawAnalysis 의 왼쪽·양쪽 여백
    $('anLine').style.cssText = 'display:block;left:' + (36 + x * w).toFixed(1) + 'px';
    $('anPt').innerHTML = '<b>' + fmtTime(o.t) + '</b><span>' + o.km.toFixed(2) + ' km</span><b>' + o.w + ' W</b><span>' + (o.rpm || '–') + ' rpm</span>' + (o.hr ? '<span>' + o.hr + ' bpm</span>' : '') + '<span>' + o.v.toFixed(1) + ' km/h</span><span>경사 ' + (o.g > 0.05 ? '+' : o.g < -0.05 ? '−' : '') + Math.abs(o.g).toFixed(1) + '%</span>';
  },

  click(e) {
    const b = e.target.closest('[data-ride]'); if (b) return this.show(+b.dataset.ride);
    if (e.target.closest('#hMore')) { this.more = !this.more; $('history').innerHTML = this.rows(); if (!this.more) $('cardHist').scrollIntoView({ block: 'nearest' }); }
  }
};
