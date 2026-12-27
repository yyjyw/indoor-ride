/* ===== 음성 안내 · GPX 내 코스 · 훈련 부하(TSS) · 파워 커브 · FTP 제안 ===== */

/* --- 음성 안내: 손을 대지 않고 귀로 듣는다. speechSynthesis 가 없거나 오류가 나면 조용히 넘어간다 --- */
const Voice = {
  last: 0, log: [], v: null,
  on() { const S = Store.d.settings; return S.voice !== false && S.sound !== false; },
  can() { return typeof speechSynthesis !== 'undefined' && typeof SpeechSynthesisUtterance !== 'undefined'; },
  // pri 2: 중요한 안내(말하던 것을 끊고 말한다) · 1: 보통(말하는 중이면 건너뛴다). 안내가 밀려 쌓이지 않게 한다
  say(text, pri) {
    if (!this.on()) return false;
    this.log.push(text); if (this.log.length > 40) this.log.shift();
    try {
      if (!this.can()) return false;
      const sy = speechSynthesis, now = Date.now(), busy = sy.speaking || sy.pending;
      if (busy && (pri || 1) < 2 && now - this.last < 8000) return false;
      const u = new SpeechSynthesisUtterance(text); u.lang = 'ko-KR'; u.rate = 1.05;
      if (!this.v && sy.getVoices) this.v = sy.getVoices().find(x => /^ko/i.test(x.lang)) || null;
      if (this.v) u.voice = this.v;
      this.last = now; clearTimeout(this.tm);
      if (busy) { sy.cancel(); this.tm = setTimeout(() => { try { sy.speak(u); } catch (e) { } }, 90); }      // 끊은 직후 바로 말하면 크롬이 삼키는 일이 있다
      else sy.speak(u);
      return true;
    } catch (e) { return false; }
  },
  stop() { try { clearTimeout(this.tm); if (this.can()) speechSynthesis.cancel(); } catch (e) { } },
  dur(s) { s = Math.round(s); const m = Math.floor(s / 60), r = s % 60; return (m ? m + '분' : '') + (m && r ? ' ' : '') + (r || !m ? r + '초' : ''); },
  step(st, ftp, lead) { return (lead || '') + st[2] + ', ' + Math.round(st[1] * ftp) + '와트, ' + this.dur(st[0]); },
  // 오르막 코치: 조언(무겁게/가볍게/유지)이 바뀌어 4초 넘게 이어지면 말해 준다. 1초마다 불린다
  // 무산소 배터리: 20% 아래로 떨어질 때와 다시 찼을 때 한 번씩 (워크아웃 중에는 단계 안내가 먼저라 말하지 않는다)
  batt(r) {
    const q = r.wbal / r.wcap; if (r.mode === 'workout') return;
    if (q < 0.2 && !r.bLow) { r.bLow = true; this.say('무산소 배터리 20퍼센트. 곧 바닥나요'); }
    else if (q >= 0.85 && r.bLow) { r.bLow = false; this.say('배터리가 다시 찼어요'); }
  },
  coach(r) {
    if (!r.coachT || r.cad <= 0 || r.power < 20) { r.cvS = ''; r.cvN = 0; if (!r.coachT) r.cvSaid = ''; return; }
    const d = r.cad - r.coachT, s = Math.abs(d) <= COACH_BAND ? 'ok' : d > 0 ? 'hv' : 'lt';
    if (s !== r.cvS) { r.cvS = s; r.cvN = 0; } r.cvN++;
    if (r.cvN >= 4 && s !== r.cvSaid && r.t - (r.cvT == null ? -99 : r.cvT) > 15 && r.t - r.coachAnn > 6) { r.cvSaid = s; if (s === 'ok') { if (r.t - (r.cvOk == null ? -999 : r.cvOk) < 120) return; r.cvOk = r.t; }      // 칭찬은 2분에 한 번만
      r.cvT = r.t; this.say(s === 'ok' ? '좋아요, 이 회전수 유지' : s === 'hv' ? '기어를 한 단 무겁게' : '기어를 한 단 가볍게'); }
  }
};

/* --- GPX 불러오기: 실제로 탄 길(스트라바·가민에서 내보낸 GPX)을 코스로 만든다 --- */
const Gpx = {
  MAX: 5, MAXLEN: 120000, MINLEN: 1000, THEMES: ['river', 'hills', 'alpine', 'night', 'blossom', 'forest', 'coast'],      // 풍경 이름은 여기 적어 둔다(그리는 쪽 코드에 기대지 않게)
  // GPX 글자 → { def, note } 또는 { err }. 예외를 밖으로 내보내지 않는다
  parse(text, fname) {
    try { return this._parse(text, fname); } catch (e) { return { err: 'GPX 파일을 읽지 못했어요. 파일이 깨졌거나 GPX 형식이 아니에요.' }; }
  },
  _parse(text, fname) {
    const doc = new DOMParser().parseFromString(String(text || ''), 'application/xml');
    if (!doc || !doc.documentElement || doc.getElementsByTagName('parsererror').length) return { err: 'GPX 파일을 읽지 못했어요. 파일이 깨졌거나 GPX 형식이 아니에요.' };
    const tags = (el, n) => el.getElementsByTagNameNS('*', n);
    let nodes = tags(doc, 'trkpt'); if (nodes.length < 2) nodes = tags(doc, 'rtept');
    if (nodes.length < 2) return { err: '이 파일에는 경로(trkpt)가 없어요. 스트라바·가민 커넥트에서 「GPX 내보내기」로 받은 파일인지 확인해 주세요.' };
    const stride = Math.ceil(nodes.length / 20000), P = []; let noEle = 0;
    for (let i = 0; i < nodes.length; i += stride) {
      const el = nodes[i], lat = parseFloat(el.getAttribute('lat')), lon = parseFloat(el.getAttribute('lon'));
      if (!isFinite(lat) || !isFinite(lon) || Math.abs(lat) > 90 || Math.abs(lon) > 180) continue;
      const e = tags(el, 'ele')[0], ev = e ? parseFloat(e.textContent) : NaN; if (!isFinite(ev)) noEle++;
      P.push([lat, lon, ev]);
    }
    if (P.length < 2) return { err: '이 파일의 좌표를 읽을 수 없어요.' };
    const rad = Math.PI / 180, ER = 6371000;
    const hav = (a, b) => { const dLat = (b[0] - a[0]) * rad, dLon = (b[1] - a[1]) * rad, s = Math.sin(dLat / 2) ** 2 + Math.cos(a[0] * rad) * Math.cos(b[0] * rad) * Math.sin(dLon / 2) ** 2; return 2 * ER * Math.asin(Math.min(1, Math.sqrt(s))); };
    const brg = (a, b) => { const dLon = (b[1] - a[1]) * rad, la = a[0] * rad, lb = b[0] * rad; return Math.atan2(Math.sin(dLon) * Math.cos(lb), Math.cos(la) * Math.sin(lb) - Math.sin(la) * Math.cos(lb) * Math.cos(dLon)); };
    const flat = noEle > P.length / 2, Q = [P[0]], D = [0]; let lastE = NaN;
    for (const p of P) if (isFinite(p[2])) { lastE = p[2]; break; }
    for (const p of P) { if (isFinite(p[2])) lastE = p[2]; else p[2] = isFinite(lastE) ? lastE : 0; }
    // GPS 잡음 줄이기: 점이 촘촘한 기록(평균 간격 25 m 아래)은 좌표와 고도를 앞뒤 3점씩 이동 평균한다. 안 그러면 지그재그만큼 거리가 늘고 평지에 가짜 오르막이 생긴다
    let raw = 0, rough = 0; for (let i = 1; i < P.length; i++) { raw += hav(P[i - 1], P[i]); if (i > 1) rough += Math.abs(P[i][2] - 2 * P[i - 1][2] + P[i - 2][2]); }
    const noisy = P.length > 20 && rough / (P.length - 2) > 0.8;      // 고도가 점마다 튀는 기록(기압계 없는 기기)은 더 세게 고른다
    if (P.length > 20 && raw / (P.length - 1) < 25) {
      const w = 3, S = P.map((p, i) => { let a = 0, b = 0, c = 0, n = 0; for (let j = Math.max(0, i - w); j <= Math.min(P.length - 1, i + w); j++) { a += P[j][0]; b += P[j][1]; c += P[j][2]; n++; } return [a / n, b / n, c / n]; });
      S[0] = [P[0][0], P[0][1], S[0][2]]; for (let i = 0; i < P.length; i++) P[i] = S[i];
    }
    // 4 m 넘게 움직인 점만 쓴다 (신호 대기처럼 제자리에서 떨리는 점은 버린다)
    for (let i = 1; i < P.length; i++) { const d = hav(Q[Q.length - 1], P[i]); if (d < 4) continue; Q.push(P[i]); D.push(D[D.length - 1] + d); }
    let total = D[D.length - 1]; const notes = [];
    if (!(total >= this.MINLEN)) return { err: '경로가 너무 짧아요(' + Math.round(total || 0) + ' m). 1 km 이상인 GPX를 불러와 주세요.' };
    if (total > this.MAXLEN) { notes.push('전체 ' + (total / 1000).toFixed(0) + ' km 가운데 앞쪽 ' + this.MAXLEN / 1000 + ' km만 불러왔어요.'); total = this.MAXLEN; }
    if (flat) notes.push('고도 정보가 없어서 평지로 만들었어요.');
    // 일정한 간격으로 다시 뽑기
    let qi = 0; const at = s => { while (qi < D.length - 2 && D[qi + 1] < s) qi++; const a = Q[qi], b = Q[qi + 1], t = clamp((s - D[qi]) / Math.max(0.01, D[qi + 1] - D[qi]), 0, 1); return [lerp(a[0], b[0], t), lerp(a[1], b[1], t), lerp(a[2], b[2], t)]; };
    const L = Math.max(50, Math.ceil(total / 280 / 10) * 10), nS = Math.max(2, Math.floor(total / L)), H = 10, per = L / H, nE = nS * per + 1;
    let E = new Float32Array(nE); const B = [];
    for (let k = 0; k < nE; k++) { const p = at(k * H); E[k] = flat ? 0 : p[2]; if (k % per === 0) B.push(p); }
    for (let pass = 0; pass < (noisy ? 3 : 2); pass++) { const w = noisy ? 10 : 6, F = new Float32Array(nE); for (let k = 0; k < nE; k++) { let s = 0, c = 0; for (let j = Math.max(0, k - w); j <= Math.min(nE - 1, k + w); j++) { s += E[j]; c++; } F[k] = s / c; } E = F; }      // 고도 고르기 (±60 m 이동 평균 두 번, 잡음이 심한 기록은 ±100 m 세 번)
    const bear = []; for (let i = 0; i < nS; i++) bear.push(brg(B[i], B[i + 1]));
    const wrap = a => { while (a > Math.PI) a -= 2 * Math.PI; while (a < -Math.PI) a += 2 * Math.PI; return a; };
    const sections = [], G = []; let net = 0, gain = 0, maxE = -1e9, minE = 1e9;
    for (let i = 0; i < nS; i++) {
      let g = +clamp((E[(i + 1) * per] - E[i * per]) / L * 100, -15, 15).toFixed(1); if (Math.abs(g) < 0.3) g = 0;      // 0.3% 아래는 잡음으로 본다
      const a = bear[Math.max(0, i - 1)], b = bear[Math.min(nS - 1, i + 1)], turn = wrap(b - a) / (i > 0 && i < nS - 1 ? 2 : 1);
      let c = +clamp(turn / L * 400, -4.5, 4.5).toFixed(1); if (Math.abs(c) < 0.3) c = 0;      // 굽이: 방위각 변화(오른쪽 +)를 기존 코스의 범위(±4.5)에 맞춘다
      sections.push([L, g, c]); G.push(g); net += g / 100 * L; if (g > 0) gain += g / 100 * L; maxE = Math.max(maxE, net); minE = Math.min(minE, net);
    }
    const gLen = nS * L;
    // 가장 큰 오르막 → KOM 구간
    let kom = null;
    for (let i = 0; i < nS;) {
      if (G[i] < 2) { i++; continue; }
      let j = i, up = 0, len = 0, dip = 0, eJ = i, eUp = 0, eLen = 0;
      for (; j < nS; j++) { if (G[j] >= 1) { up += G[j] / 100 * L; len += L; dip = 0; eJ = j + 1; eUp = up; eLen = len; } else { dip += L; if (dip > 150 || G[j] < -3) break; up += G[j] / 100 * L; len += L; } }
      if (eUp >= 30 && eLen >= 400 && eUp / eLen >= 0.03 && (!kom || eUp > kom.up)) kom = { start: i * L, len: eLen, up: eUp };
      i = Math.max(eJ, i + 1);
    }
    // 도착 높이가 출발과 다르면(편도 코스) 출발 높이로 돌아오는 길을 붙인다. 코스는 한 바퀴 도는 꼴이어야 해서다
    if (Math.abs(net) > 8) {
      const rLen = Math.max(200, Math.round(Math.abs(net) / 0.07 / 10) * 10), ch = Math.max(400, Math.ceil(rLen / 20 / 10) * 10), g = +(-net / rLen * 100).toFixed(1);
      for (let left = rLen, k = 0; left > 0; k++) { const l = Math.min(ch, left); sections.push([l, g, [1.5, -1.5, 0][k % 3]]); left -= l; }
      notes.push('도착 높이가 출발과 달라서, 출발 높이로 돌아오는 ' + (net > 0 ? '내리막 ' : '오르막 ') + (rLen / 1000).toFixed(1) + ' km를 뒤에 붙였어요.');
    }
    const km = gLen / 1000, gpk = gain / km, lvl = gpk >= 25 || maxE - minE >= 400 ? 3 : gpk >= 14 ? 2 : gpk >= 5 ? 1 : 0;
    let name = ''; for (const n of tags(doc, 'name')) { const pn = n.parentNode && n.parentNode.localName; if (pn === 'trk' || pn === 'rte' || pn === 'metadata') { name = (n.textContent || '').trim(); if (name) break; } }
    if (!name) name = String(fname || '').replace(/\.gpx$/i, '').trim() || '내 코스';
    name = name.replace(/\s+/g, ' ').slice(0, 24);
    const timed = [];
    if (kom) { const st = Math.max(100, kom.start), ln = kom.len - (st - kom.start); timed.push({ type: 'kom', name: name.slice(0, 14) + ' KOM', start: st, len: ln }); }
    else if (gLen >= 2000) timed.push({ type: 'sprint', name: name.slice(0, 14) + ' 스프린트', start: Math.round(gLen * 0.55 / 10) * 10, len: 300 });
    const def = { id: 'gpx' + Date.now().toString(36), name, tag: ['평지', '구릉', '오르내림', '산악'][lvl], theme: ['river', 'hills', 'forest', 'alpine'][lvl],
      desc: 'GPX에서 불러온 내 코스. ' + km.toFixed(1) + ' km · 오르막 ' + Math.round(gain) + ' m' + (kom ? ' · 가장 큰 오르막 ' + (kom.len / 1000).toFixed(1) + ' km 평균 ' + (kom.up / kom.len * 100).toFixed(1) + '%' : '') + '.' + (notes.length ? ' ' + notes.join(' ') : ''),
      sections, timed };
    return { def, note: notes.join(' ') };
  },
  valid(d) { return !!(d && typeof d.id === 'string' && /^gpx/.test(d.id) && Array.isArray(d.sections) && d.sections.length >= 2 && d.sections.length <= 400 && Array.isArray(d.timed) && this.THEMES.includes(d.theme) && d.sections.every(s => Array.isArray(s) && s[0] > 0 && isFinite(s[1]) && isFinite(s[2] || 0))); },
  register(def) { def.custom = true; const i = ROUTE_DEFS.findIndex(d => d.id === def.id); if (i >= 0) ROUTE_DEFS[i] = def; else ROUTE_DEFS.push(def); ROUTES[def.id] = buildRoute(def); },
  // 저장해 둔 내 코스를 코스 목록에 올린다 (앱을 켤 때 한 번)
  loadAll() {
    const D = Store.d; if (!Array.isArray(D.custom)) D.custom = [];
    D.custom = D.custom.filter(d => { try { if (!this.valid(d)) return false; this.register(d); return true; } catch (e) { return false; } }).slice(0, this.MAX);
    if (!ROUTES[D.settings.route]) D.settings.route = 'river';
  },
  // 파일 내용을 받아 코스로 추가. { def, note } 또는 { err }
  add(text, fname) {
    const D = Store.d; if (!Array.isArray(D.custom)) D.custom = [];
    if (D.custom.length >= this.MAX) return { err: '내 코스는 ' + this.MAX + '개까지 넣을 수 있어요. 하나를 지운 뒤 다시 불러와 주세요.' };
    const r = this.parse(text, fname); if (r.err) return r;
    try { this.register(r.def); } catch (e) { return { err: '이 GPX로는 코스를 만들지 못했어요.' }; }
    const keep = Object.assign({}, r.def); delete keep.custom; D.custom.push(keep);
    if (!Store.save()) { this.remove(r.def.id); return { err: '저장 공간이 모자라서 코스를 넣지 못했어요.' }; }
    return r;
  },
  remove(id) {
    const D = Store.d; D.custom = (D.custom || []).filter(d => d.id !== id);
    const i = ROUTE_DEFS.findIndex(d => d.id === id && d.custom); if (i >= 0) ROUTE_DEFS.splice(i, 1); else return false;
    delete ROUTES[id]; delete D.routesDone[id];
    for (const k of Object.keys(D.ghosts)) if (k.startsWith(id + ':')) delete D.ghosts[k];
    for (const k of Object.keys(D.prs)) if (k.startsWith(id + ':')) delete D.prs[k];
    if (D.settings.route === id) D.settings.route = 'river';
    Store.save(); return true;
  }
};

/* --- 훈련 부하 · 파워 커브 --- */
const PC_DURS = [5, 15, 30, 60, 120, 300, 600, 1200, 1800, 3600];
const PC_LBL = { 5: '5초', 15: '15초', 30: '30초', 60: '1분', 120: '2분', 300: '5분', 600: '10분', 1200: '20분', 1800: '30분', 3600: '60분' };
const Train = {
  // 1초 간격 파워 기록에서 d초 최고 평균
  /* 무산소 배터리(W′): FTP 보다 세게 밟을 때 쓰고, 약하게 밟으면 다시 차는 에너지(J).
     용량은 몸무게 1 kg 에 250 J 로 잡고(70 kg → 17.5 kJ, FTP 가 낮으면 FTP × 110초까지만), 2·5·10분 최고 기록이 그보다 많이 썼으면 그 값으로 키운다. */
  wcap(D) { const b = D.best || {}, f = D.settings.ftp || 200; let w = 0; for (const d of [120, 300, 600]) if (b[d] > f) w = Math.max(w, (b[d] - f) * d); const base = clamp(Math.min((D.settings.weight || 70) * 250, f * 110), 6000, 24000); return { w: Math.round(clamp(Math.max(w, base), 6000, 36000)), est: w <= base }; },
  // 1초 지난 뒤의 배터리: FTP 위는 그대로 빠지고, 아래는 비어 있는 만큼 빨리 찬다 (Skiba 의 미분식)
  wstep(bal, cap, p, cp) { return p > cp ? bal - (p - cp) : Math.min(cap, bal + (cp - p) * (cap - bal) / cap); },
  bestOf(sp, d) { const n = sp.length; if (n < d) return 0; let s = 0, m = 0; for (let i = 0; i < n; i++) { s += sp[i]; if (i >= d) s -= sp[i - d]; if (i >= d - 1) m = Math.max(m, s / d); } return Math.round(m); },
  curve(sp) { const o = {}; for (const d of PC_DURS) o[d] = this.bestOf(sp, d); return o; },
  // IF = NP/FTP, TSS = 초 × NP × IF ÷ (FTP × 3600) × 100. NP 가 없으면(1분 미만) 평균 파워
  load(np, avgP, sec, ftp) { const p = np || avgP || 0, f = Math.max(1, ftp || 0), ifv = p / f; return { ifv: +ifv.toFixed(2), tss: Math.round(sec * p * ifv / (f * 3600) * 100) }; },
  // 라이드가 끝났을 때: 결과에 IF·TSS·새 최고 파워·FTP 제안을 붙인다 (저장 전에 부른다)
  score(res, sp) {
    const S = Store.d, L = this.load(res.np, res.avgP, sp.length, res.ftp); res.ifv = L.ifv; res.tss = L.tss;
    res.prevBest = Object.assign({}, S.best); res.newBest = PC_DURS.filter(d => res.best[d] > 0 && res.best[d] > (S.best[d] || 0));
    res.ftpUp = 0; res.ftpFrom = 0;
    if (!res.newFtp) {      // FTP 는 올리는 쪽만 제안한다. 20분 최고의 95%, 20분이 안 되면 8분 최고의 90%(보수적)
      const b20 = res.best[1200] || 0, b8 = b20 ? 0 : this.bestOf(sp, 480), est = Math.min(500, b20 ? Math.round(b20 * 0.95) : Math.round(b8 * 0.90));
      if (est >= S.settings.ftp + 3) { res.ftpUp = est; res.ftpFrom = b20 ? 1200 : 480; res.ftpBase = b20 || b8; }
    }
  },
  // 저장되는 라이드의 TSS 를 날짜별 기록에 더한다 (최근 기록 40개와 따로 둔다 — 42일 평균을 내려면 더 길게 필요)
  log(res) {
    const D = Store.d; if (!D.tssLog || typeof D.tssLog !== 'object') D.tssLog = {};
    D.tssLog[res.day] = (D.tssLog[res.day] || 0) + (res.tss || 0);
    if (res.hrPk > (+D.hrPeak || 0) && res.hrPk <= 230) D.hrPeak = res.hrPk;      // 지금까지 기록의 최고 심박 (최대 심박을 모를 때 존을 나누는 기준)
    const old = dayStr(new Date(Date.now() - 200 * 864e5)); for (const k of Object.keys(D.tssLog)) if (k < old) delete D.tssLog[k];
  },
  // 날짜 → 그날 TSS. 이 기능이 생기기 전 기록은 평균 파워·시간으로 어림한다
  daily(D) {
    const m = Object.assign({}, D.tssLog || {});
    for (const h of D.history) if (h.tss == null && h.day) { const p = h.np || h.avgP || 0, f = h.ftp || D.settings.ftp; if (p > 0 && h.time > 0 && f > 0) m[h.day] = (m[h.day] || 0) + Math.round(h.time * p * (p / f) / (f * 3600) * 100); }
    return m;
  },
  // 체력(CTL, 42일) · 피로(ATL, 7일) · 컨디션(CTL − ATL). days = 그래프에 보일 날 수
  fitness(D, days) {
    days = days || 56; const m = this.daily(D), out = [], now = new Date(), k42 = 1 - Math.exp(-1 / 42), k7 = 1 - Math.exp(-1 / 7); let ctl = 0, atl = 0, has = false, span = -1;
    for (let i = 199; i >= 0; i--) {
      const d = new Date(now.getFullYear(), now.getMonth(), now.getDate() - i), key = dayStr(d), t = m[key] || 0; if (t > 0) { has = true; if (span < 0) span = i; }
      ctl += (t - ctl) * k42; atl += (t - atl) * k7;
      if (i < days) out.push({ day: key, tss: t, ctl, atl });
    }
    let wk = 0; for (let i = out.length - 7; i < out.length; i++) wk += out[i].tss;
    return { days: out, ctl, atl, form: ctl - atl, has, wk, span };      // span = 첫 기록이 며칠 전인지
  },
  /* 오늘의 추천: 컨디션(CTL − ATL), 어제·그제 훈련량, 주간 계획을 보고 오늘 할 것 하나를 고른다.
     { icon, text, why, pick: { mode, wo | route } } — 숫자 기준은 일반적인 훈련 지침을 따른 초깃값이다. */
  today(D) {
    const F = this.fitness(D), m = this.daily(D), now = new Date(), tss = k => m[dayStr(new Date(now.getFullYear(), now.getMonth(), now.getDate() - k))] || 0;
    const t0 = tss(0), t1 = tss(1), t2 = tss(2), recent = D.history.slice(0, 2).map(h => h.woId), ps = planStatus(D), next = ps && ps.items.find(i => !i.done);
    const W = (...ids) => { const id = ids.find(i => !recent.includes(i)) || ids[0], w = WORKOUTS.find(x => x.id === id); return { mode: 'workout', wo: id, label: w.name }; };
    const f = this.sign(F.form), hardWo = id => ['vo2', 'thr', 'ou', '3030', 'pyr', 'spr', 'ramp', 'ftp'].includes(id);
    let last = 99; for (let k = 0; k < 60; k++) if (tss(k) > 0) { last = k; break; }
    if (!F.has) return { icon: '🚴', text: '강변 자유 라이드로 가볍게 시작', why: '기록이 쌓이면 컨디션을 보고 그날 할 훈련을 골라 드려요.', pick: { mode: 'free', route: 'river', label: '강변 자유 라이드' } };
    if (t0 >= 30) return { icon: '✅', text: '오늘 훈련은 충분해요', why: '오늘 쌓은 훈련 부하가 TSS ' + t0 + '예요. 더 타고 싶다면 회복 라이드만 가볍게.', pick: W('rec') };
    if (F.form < -30) return { icon: '🛌', text: '쉬거나 회복 라이드 20분', why: '컨디션 ' + f + ': 피로가 많이 쌓였어요. 오늘 쉬어야 다음 훈련이 먹혀요.', pick: W('rec') };
    if (t1 >= 80 || (t1 >= 50 && t2 >= 50)) return { icon: '🌿', text: '편하게 ' + W('z2', 'rec').label, why: (t1 >= 80 ? '어제 세게 탔어요(TSS ' + t1 + ').' : '이틀 연달아 훈련했어요.') + ' 오늘은 숨이 차지 않을 만큼만.', pick: W('z2', 'rec') };
    if (last >= 10) { const p = W('tempo', 'z2'); return { icon: '🚴', text: p.label, why: (last >= 60 ? '두 달 넘게' : last + '일') + ' 쉬었어요. 몸은 쌩쌩해도 체력(CTL)은 내려갔으니 무리하지 말고 다시 시작해요.', pick: p }; }
    if (next && !(F.form < -20 && next.x.wo && hardWo(next.x.wo))) return { icon: '📅', text: '훈련 계획: ' + next.label, why: '이번 주 ' + ps.done + ' / ' + ps.items.length + ' 완료' + (ps.rest ? ' · 회복 주' : '') + ' · 컨디션 ' + f, pick: next.x.wo ? { mode: 'workout', wo: next.x.wo, label: next.label } : { mode: 'free', route: next.x.route, label: next.label } };
    if (F.form < -10) { const p = W('z2', 'tempo'); return { icon: '🌿', text: p.label, why: '컨디션 ' + f + ': 훈련 피로가 남아 있어요. 강도는 낮추고 시간으로 채워요.', pick: p }; }
    if (F.form <= 5) { const p = W('ss', 'ou', 'tempo'); return { icon: '🎯', text: p.label, why: '컨디션 ' + f + ': 균형 잡힌 상태예요. FTP를 올리는 훈련을 하기 좋아요.', pick: p }; }
    if (F.form <= 20) { const p = W('vo2', 'thr', '3030', 'pyr'); return { icon: '🔥', text: p.label, why: '컨디션 ' + f + ': 몸이 가벼운 날이에요. 세게 가거나 레이스로 기록에 도전해요.', pick: p }; }
    const p = W('thr', 'vo2'); return { icon: '🔥', text: p.label, why: '컨디션 ' + f + ': 아주 쌩쌩해요. 기록에 도전하기 좋은 날이에요.', pick: p };
  },
  formText(F) {
    if (!F.has) return '아직 기록이 없어요. 라이드를 마치면 훈련 부하(TSS)가 쌓여요.';
    const f = F.form, young = F.span < 14 ? ' (기록이 2주쯤 쌓여야 이 숫자를 믿을 만해요.)' : '';
    if (f < -30) return '과부하예요. 피로가 많이 쌓였으니 하루 이틀 쉬거나 회복 라이드를 권해요.' + young;
    if (f < -10) return '훈련 효과가 쌓이는 중이에요(생산적인 피로). 이 흐름을 이어가되 잠은 충분히 자요.' + young;
    if (f <= 5) return '균형 잡힌 상태예요. 계획대로 훈련하면 돼요.' + young;
    if (f <= 20) return '몸이 가벼운 상태예요. 강한 훈련이나 기록 도전에 좋은 날이에요.' + young;
    return '아주 쌩쌩해요. 다만 오래 쉬면 체력(CTL)이 내려가요. 다시 꾸준히 타 봐요.';
  },
  sign(v) { const r = Math.round(v); return (r > 0 ? '+' : r < 0 ? '−' : '') + Math.abs(r); },
  cv(id) { const c = $(id); if (!c) return null; const dpr = Math.min(2, window.devicePixelRatio || 1), W = c.width = Math.round(c.clientWidth * dpr), H = c.height = Math.round(c.clientHeight * dpr); if (!W || !H) return null; const g = c.getContext('2d'); g.clearRect(0, 0, W, H); return { g, W, H, dpr }; },

  // 홈 화면 「체력 추이」: 최근 8주, 날마다 TSS 막대 + CTL·ATL 선
  renderFit() {
    const F = this.fitness(Store.d), el = $('fitNums'); if (!el) return;
    el.innerHTML = [['체력 (CTL)', Math.round(F.ctl)], ['피로 (ATL)', Math.round(F.atl)], ['컨디션', this.sign(F.form)], ['최근 7일 TSS', Math.round(F.wk)]].map(x => '<div><small>' + x[0] + '</small><b>' + x[1] + '</b></div>').join('');
    $('fitDesc').textContent = this.formText(F); this.F = F;
    requestAnimationFrame(() => this.drawFit());
  },
  drawFit() {
    const F = this.F, k = F && this.cv('fitChart'); if (!k) return;
    const { g, W, H, dpr } = k, a = F.days, n = a.length, padL = 30 * dpr, padB = 18 * dpr, padT = 8 * dpr, pw = W - padL - 6 * dpr, ph = H - padT - padB;
    let m = 50; for (const x of a) m = Math.max(m, x.tss, x.ctl, x.atl); m = Math.ceil(m / 50) * 50;
    const X = i => padL + (i + 0.5) / n * pw, Y = v => padT + ph - v / m * ph;
    g.font = (10.5 * dpr) + 'px system-ui, sans-serif'; g.fillStyle = '#8b9aad'; g.strokeStyle = 'rgba(255,255,255,.10)'; g.lineWidth = dpr; g.textAlign = 'right'; g.textBaseline = 'middle';
    for (const v of [0, m / 2, m]) { g.beginPath(); g.moveTo(padL, Y(v)); g.lineTo(padL + pw, Y(v)); g.stroke(); g.fillText(v, padL - 5 * dpr, Y(v)); }
    g.textAlign = 'center'; g.textBaseline = 'top';
    for (let i = n - 1; i >= 0; i -= 14) g.fillText(a[i].day.slice(5).replace('-', '/'), clamp(X(i), padL + 14 * dpr, W - 16 * dpr), padT + ph + 4 * dpr);
    g.fillStyle = 'rgba(255,178,36,.6)'; const bw = Math.max(1, pw / n * 0.6);
    for (let i = 0; i < n; i++) if (a[i].tss > 0) g.fillRect(X(i) - bw / 2, Y(a[i].tss), bw, padT + ph - Y(a[i].tss));
    const line = (key, col, w) => { g.strokeStyle = col; g.lineWidth = w * dpr; g.lineJoin = 'round'; g.beginPath(); for (let i = 0; i < n; i++) i ? g.lineTo(X(i), Y(a[i][key])) : g.moveTo(X(i), Y(a[i][key])); g.stroke(); };
    line('atl', '#ff7aa8', 1.5); line('ctl', '#4aa3ff', 2.5);
  },

  // 결과 화면 「파워 커브」: 이번 라이드와 역대 최고 (시간 축은 로그)
  drawCurve(res) {
    const k = this.cv('pcChart'); if (!k) return;
    const { g, W, H, dpr } = k, all = Store.d.best, durs = PC_DURS.filter(d => res.best[d] > 0 || all[d] > 0); if (!durs.length) return;
    const padL = 36 * dpr, padB = 18 * dpr, padT = 10 * dpr, pw = W - padL - 14 * dpr, ph = H - padT - padB, dMax = Math.max(300, durs[durs.length - 1]);
    let m = 100; for (const d of durs) m = Math.max(m, res.best[d] || 0, all[d] || 0); m = Math.ceil(m * 1.08 / 50) * 50;
    const X = d => padL + 10 * dpr + Math.log(d / 5) / Math.log(dMax / 5) * (pw - 10 * dpr), Y = p => padT + ph - p / m * ph;
    g.font = (10.5 * dpr) + 'px system-ui, sans-serif'; g.fillStyle = '#8b9aad'; g.strokeStyle = 'rgba(255,255,255,.10)'; g.lineWidth = dpr; g.textAlign = 'right'; g.textBaseline = 'middle';
    for (let p = 0; p <= m; p += m > 500 ? 200 : 100) { g.beginPath(); g.moveTo(padL, Y(p)); g.lineTo(padL + pw, Y(p)); g.stroke(); g.fillText(p, padL - 5 * dpr, Y(p)); }
    g.textAlign = 'center'; g.textBaseline = 'top'; const narrow = W / dpr < 460;
    for (const d of PC_DURS) { if (d > dMax || (narrow && (d === 15 || d === 120 || d === 600 || d === 1800))) continue; g.beginPath(); g.moveTo(X(d), padT); g.lineTo(X(d), padT + ph); g.stroke(); g.fillText(PC_LBL[d], X(d), padT + ph + 4 * dpr); }
    g.setLineDash([5 * dpr, 4 * dpr]); g.strokeStyle = 'rgba(255,255,255,.55)'; g.beginPath(); g.moveTo(padL, Y(res.ftp)); g.lineTo(padL + pw, Y(res.ftp)); g.stroke(); g.setLineDash([]);
    const line = (src, col, w, fill) => {
      const ds = durs.filter(d => src[d] > 0); if (!ds.length) return;
      if (fill && ds.length > 1) { g.fillStyle = fill; g.beginPath(); g.moveTo(X(ds[0]), padT + ph); for (const d of ds) g.lineTo(X(d), Y(src[d])); g.lineTo(X(ds[ds.length - 1]), padT + ph); g.fill(); }
      g.strokeStyle = col; g.lineWidth = w * dpr; g.lineJoin = 'round'; g.beginPath(); ds.forEach((d, i) => i ? g.lineTo(X(d), Y(src[d])) : g.moveTo(X(d), Y(src[d]))); g.stroke();
      g.fillStyle = col; for (const d of ds) { g.beginPath(); g.arc(X(d), Y(src[d]), w * 1.5 * dpr, 0, 6.3); g.fill(); }
    };
    line(all, 'rgba(255,255,255,.8)', 1.5); line(res.best, '#ffb224', 2.5, 'rgba(255,178,36,.16)');
    for (const d of (res.newBest || [])) { g.fillStyle = '#3ddc84'; g.strokeStyle = '#0a0e13'; g.lineWidth = 1.5 * dpr; g.beginPath(); g.arc(X(d), Y(res.best[d]), 5.5 * dpr, 0, 6.3); g.fill(); g.stroke(); }      // 새 역대 최고
  },

  /* --- 심박: 존, 최고 심박, 지구력 지표 --- */
  // 심박 존 5개. 최대 심박의 60·70·80·90% 가 경계다
  HRZ: [{ name: 'Z1 회복', c: '#9aa7b6' }, { name: 'Z2 지구력', c: '#4aa3ff' }, { name: 'Z3 템포', c: '#3ddc84' }, { name: 'Z4 역치', c: '#ffb224' }, { name: 'Z5 최대', c: '#ff5a5a' }],
  HR_COL: '#ff5fa2',
  hrLim(max) { return [60, 70, 80, 90].map(p => Math.ceil(Math.round(max) * p / 100)); },      // Z2~Z5 가 시작하는 심박
  hrZone(h, max, L) { L = L || this.hrLim(max); return h < L[0] ? 0 : h < L[1] ? 1 : h < L[2] ? 2 : h < L[3] ? 3 : 4; },
  // 존별 시간(초). 심박이 없는 초(0)는 세지 않는다
  hrZones(h, max) { const z = [0, 0, 0, 0, 0], L = this.hrLim(max); for (let i = 0; i < h.length; i++) if (h[i] > 0) z[this.hrZone(h[i], max, L)]++; return z; },
  // 5초 평균의 최고값. 심박계가 한두 번 튄 값을 최대 심박으로 잡지 않으려고 쓴다
  hrPeak(h) { let s = 0, c = 0, m = 0; for (let i = 0; i < h.length; i++) { if (h[i] > 0) { s += h[i]; c++; } if (i >= 5 && h[i - 5] > 0) { s -= h[i - 5]; c--; } if (c === 5 && s / 5 > m) m = s / 5; } return Math.round(m); },
  // 존을 나눌 최대 심박: 설정에 넣은 값, 없으면(0) 지금까지 기록의 최고 심박. 그것도 없으면 null
  hrMax(D, res) {
    const set = +(D.settings && D.settings.hrMax) || 0; if (set >= 100) return { max: set, set: true };
    const m = Math.max(+D.hrPeak || 0, (res && res.hrPk) || 0); return m >= 100 ? { max: m, set: false } : null;
  },
  /* 지구력 지표(디커플링): 워밍업 5분을 뺀 나머지를 반으로 나눠, (평균 파워 ÷ 평균 심박)이 뒤 절반에서 몇 % 떨어졌는지.
     20분 미만이면 null. 계산하지 않는 기록은 { why }: 'hr' = 심박이 빠진 곳이 많다, 'var' = 파워가 크게 출렁였다(인터벌)
     또는 앞뒤 절반의 세기가 20% 넘게 다르다(세기가 다르면 심박 비율을 견줄 수 없다). */
  decouple(p, h) {
    const n = Math.min(p.length, h.length), W = 300; if (n < 1200) return null;
    const mid = W + ((n - W) >> 1), half = (a, b) => { let sp = 0, sh = 0, c = 0; for (let i = a; i < b; i++) if (h[i] > 0) { sp += p[i]; sh += h[i]; c++; } return { p: c ? sp / c : 0, h: c ? sh / c : 0, c, n: b - a }; };
    const A = half(W, mid), B = half(mid, n);
    if (A.c < A.n * 0.9 || B.c < B.n * 0.9) return { why: 'hr' };
    let s = 0, q = 0, c = 0, acc = 0;      // 10초 평균 파워가 얼마나 출렁였는지 (표준편차 ÷ 평균)
    for (let i = W; i < n; i++) { acc += p[i]; if (i >= W + 10) acc -= p[i - 10]; if (i >= W + 9) { const v = acc / 10; s += v; q += v * v; c++; } }
    const mean = s / c, cv = mean > 0 ? Math.sqrt(Math.max(0, q / c - mean * mean)) / mean : 9;
    if (!(A.p >= 20) || !(B.p >= 20) || cv > 0.25 || Math.abs(B.p / A.p - 1) > 0.2) return { why: 'var', cv: +cv.toFixed(2) };
    const e1 = A.p / A.h, e2 = B.p / B.h;
    return { pct: +((1 - e2 / e1) * 100).toFixed(1), e1: +e1.toFixed(3), e2: +e2.toFixed(3), cv: +cv.toFixed(2) };
  },
  decText(pct) { return pct < 5 ? '유산소 지구력이 좋아요' : pct <= 10 ? '보통이에요' : '뒤로 갈수록 심박이 밀렸어요'; },
  // 라이드가 끝났을 때: 결과에 최고 심박과 지구력 지표를 붙인다 (심박이 없는 라이드는 아무것도 붙이지 않는다)
  heart(res, sp, sh) {
    let m = 0; for (let i = 0; i < sh.length; i++) if (sh[i] > m) m = sh[i]; if (!m) return;
    res.maxHr = m; res.hrPk = this.hrPeak(sh);
    const d = this.decouple(sp, sh); if (d && d.pct != null) res.dec = d.pct; else if (d) res.decNo = d.why;
  },
  // 결과 화면 「심박」 카드. 심박이 없거나 최대 심박을 알 수 없으면 ''
  heartCard(res) {
    const k = res && res.track, h = k && k.h, M = h && res.maxHr ? this.hrMax(Store.d, res) : null; if (!M) return '';
    const z = this.hrZones(h, M.max), n = z.reduce((a, b) => a + b, 0); if (n < 30) return '';
    const lim = [0].concat(this.hrLim(M.max)), nums = [['평균 심박', res.avgHr + ' bpm'], ['최고 심박', res.maxHr + ' bpm']];
    const dec = res.dec, decT = dec != null ? (dec >= 0 ? dec.toFixed(1) + '% 떨어졌어요' : '오히려 ' + (-dec).toFixed(1) + '% 올랐어요') : '';
    if (dec != null) nums.push(['지구력 지표', (dec < 0 ? '−' : '') + Math.abs(dec).toFixed(1) + '%']);
    let tip = M.set ? (res.hrPk > M.max ? '설정한 최대 심박(' + M.max + ')보다 높은 심박이 나왔어요. 홈 화면 「라이더」에서 최대 심박을 올려 보세요. ' : '')
      : '최대 심박을 몰라서 지금까지 기록의 최고 심박(' + M.max + ' bpm)으로 존을 나눴어요. 홈 화면 「라이더」에 실제 최대 심박을 넣으면 더 정확해요. ';
    if (dec != null) tip += '<b class="' + (dec < 5 ? 'ok' : dec <= 10 ? '' : 'warn') + '">' + this.decText(dec) + '.</b> 같은 심박으로 내는 파워가 뒤 절반에서 ' + decT + '(지구력 지표). 워밍업 5분을 뺀 나머지를 반으로 나눠 견준 값이고, 5% 아래면 그 세기를 오래 버틸 체력이 있다는 뜻이에요. 덥거나 물을 못 마셔도 커져요.';
    else if (res.decNo === 'var') tip += '파워가 크게 출렁인 라이드라 지구력 지표는 계산하지 않았어요(일정한 세기로 20분 넘게 탄 기록에서 나와요).';
    else if (res.decNo === 'hr') tip += '심박이 끊긴 곳이 많아 지구력 지표는 계산하지 않았어요.';
    else tip += '일정한 세기로 20분 넘게 타면 지구력 지표(뒤로 갈수록 심박이 얼마나 밀리는지)도 나와요.';
    return '<div class="card" id="hrCard"><h2>심박 <small>최대 심박 ' + M.max + ' bpm 기준</small></h2><div class="totals">' + nums.map(x => '<div><small>' + x[0] + '</small><b>' + x[1] + '</b></div>').join('') + '</div><div class="hr-z">' +
      this.HRZ.map((x, i) => '<div class="zrow hz"><b style="color:' + x.c + '">' + x.name + ' <small>' + (!i ? (lim[1] - 1) + ' 이하' : i < 4 ? lim[i] + '–' + (lim[i + 1] - 1) : lim[i] + ' 이상') + '</small></b><div class="zb"><i style="width:' + (z[i] / n * 100).toFixed(1) + '%;background:' + x.c + '"></i></div><span>' + fmtTime(z[i]) + ' · ' + Math.round(z[i] / n * 100) + '%</span></div>').join('') +
      '</div><p class="hint">' + tip + '</p></div>';
  },
  // 결과 화면에 심박 카드를 끼워 넣는다(「라이드 분석」 바로 아래, 없으면 파워 커브 위). 분석 그래프 설명에 심박 선도 적는다
  heartUI(res) {
    const html = this.heartCard(res); if (!html) return;
    const an = $('anChart'), card = an && an.closest('.card'), pc = $('pcCard');
    if (card) { card.insertAdjacentHTML('afterend', html); const lg = card.querySelector('.an-legend'); if (lg) lg.insertAdjacentHTML('beforeend', '<span id="hrLegend"><i style="background:' + this.HR_COL + ';height:2px;vertical-align:3px"></i>심박</span>'); }
    else if (pc) pc.insertAdjacentHTML('beforebegin', html);
  },
  // 분석 그래프 위에 심박 선을 긋는다(파워 막대 위에서도 보이게 어두운 테두리를 두른다). 세로 눈금은 파워와 따로다: 맨 위가 최대 심박, 맨 아래가 그 45%. 최고점에 숫자를 적는다
  hrLine(g, res, X, padT, ph, dpr) {
    const h = res.track && res.track.h, M = h && res.maxHr ? this.hrMax(Store.d, res) : null; if (!M) return;
    const hi = Math.max(M.max, res.maxHr), lo = hi * 0.45, Y = v => padT + ph * (1 - clamp((v - lo) / (hi - lo), 0, 1) * 0.98), n = h.length, st = Math.max(1, Math.floor(n / 600));
    g.save(); g.lineJoin = 'round'; g.beginPath(); let pen = false, bi = -1;
    for (let i = 0; i < n; i += st) { let s = 0, c = 0; for (let j = i; j < i + st && j < n; j++) if (h[j] > 0) { s += h[j]; c++; if (bi < 0 || h[j] > h[bi]) bi = j; } if (!c) { pen = false; continue; } pen ? g.lineTo(X(i), Y(s / c)) : g.moveTo(X(i), Y(s / c)); pen = true; }
    g.strokeStyle = 'rgba(10,14,19,.75)'; g.lineWidth = 3.6 * dpr; g.stroke(); g.strokeStyle = this.HR_COL; g.lineWidth = 1.8 * dpr; g.stroke();
    if (bi >= 0) {      // 최고 심박: 점과 숫자(어두운 바탕 위에)
      const x = X(bi), y = Y(h[bi]), t = h[bi] + ' bpm'; g.font = '700 ' + (10.5 * dpr) + 'px system-ui, sans-serif'; const tw = g.measureText(t).width + 10 * dpr, th = 16 * dpr, bx = clamp(x + 7 * dpr, X(0), X(n - 1) - tw), by = clamp(y - th / 2, padT, padT + ph - th);
      g.fillStyle = 'rgba(10,14,19,.82)'; g.fillRect(bx, by, tw, th); g.fillStyle = this.HR_COL; g.textAlign = 'left'; g.textBaseline = 'middle'; g.fillText(t, bx + 5 * dpr, by + th / 2 + 0.5 * dpr);
      g.strokeStyle = 'rgba(10,14,19,.9)'; g.lineWidth = 1.5 * dpr; g.beginPath(); g.arc(x, y, 3.5 * dpr, 0, 6.3); g.fill(); g.stroke();
    }
    g.restore();
  }
};
