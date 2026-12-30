/* ===== 라이드 진행 ===== */
const Game = {
  ride: null, timeScale: 1, last: 0, hudT: 0, toastQ: [], toastUntil: 0, running: false,
  minGap: 9.5, drawn: 0,      // minGap: 화면을 다시 그리는 가장 짧은 간격(ms). 초당 120번 바뀌는 태블릿에서는 하나 걸러 그린다(초당 60장이면 충분하고, 덜 뜨거워 오래 버틴다). 90번짜리는 그대로. drawn: 그린 장수

  // quiet: 화면을 만들지 않는다(중단된 라이드를 기록으로만 남길 때)
  start(quiet) {
    const s = Store.d.settings, ts = quiet ? null : Tour.take(), rt = ROUTES[ts ? ts.route : s.route] || ROUTES.river, mode = ts ? 'race' : s.mode, laps = mode === 'race' ? (ts ? ts.laps : s.laps) : 0;      // ts: 스테이지 투어의 이번 스테이지
    const r = this.ride = {
      rt, mode, laps, total: laps * rt.len, mass: s.weight + s.bike, weight: s.weight, ftp: s.ftp, ease: (s.ease || 100) / 100, jersey: JERSEYS[s.jersey] || JERSEYS[0],
      t: 0, started: false, dist: 0, v: 0, climbed: 0, lap: 1, lapT0: 0, power: 0, cad: 0, hr: 0, acc: 0,
      sp: [], sc: [], sh: [], sd: [], se: [], kj: 0, t0wall: Date.now(), res: null, bots: [], ghost: null, rec: [], segs: [], segRes: [], newPr: 0, xpBonus: 0,
      x: 0.4, phase: -0.7, draft: 0, stand: 0, psum: 0, pShow: 0, coachOn: s.coach !== false && mode !== 'workout', coachT: 0, coachN: 0, coachOk: 0, coachIn: false, coachAnn: -99, wcap: 1, wbal: 1, wlow: 1, wPk: 1, wBurn: false, wTr: 1, matches: 0, sw: [], wo: null, paused: false, done: false, finT: 0, flags: {}, moving: false
    };
    r.wcap = Train.wcap(Store.d).w; r.wbal = r.wlow = r.wPk = r.wTr = r.wcap; Quest.init(r); Pack.init(r); Atk.init(r);
    r.segs = rt.def.timed.map((d, i) => ({ d, key: rt.id + ':' + i + easeTag(s.ease), on: false, next: d.start, t0: 0, splits: [], ann: false, pr: null }));
    if (mode === 'race') {
      const diff = DIFFS[s.difficulty] || DIFFS[1];
      r.bots = Pack.grid(r, BOTS); for (const b of r.bots) b.f += diff.d + (Math.random() - 0.5) * 0.02;
      const gh = Store.d.ghosts[rt.id + ':' + laps + easeTag(s.ease)]; if (gh && gh.d && gh.d.length > 3) r.ghost = gh;
      if (ts) Tour.apply(r, ts);
    }
    if (mode === 'free') {       // 자유 라이드: 곁에서 같이 달리는 동행 라이더
      r.bots = Pack.grid(r, [BOTS[1], BOTS[3], BOTS[5]], true);
    }
    for (const b of r.bots) b.seg = r.segs.map(s => ({ next: s.d.start, t0: -1 }));
    if (mode === 'workout') { const def = WORKOUTS.find(w => w.id === s.workout) || WORKOUTS[0]; r.wo = { def, i: 0, ts: 0, ok: 0, work: 0, tsum: 0, tn: 0, done: false, total: def.steps.reduce((a, x) => a + x[0], 0), el: 0 }; }
    if (quiet) return;
    if (!Sensors.simTarget || Sensors.simTarget === Sensors.simDef) Sensors.simTarget = Sensors.simDef = Math.round(r.pace.ref / 5) * 5;
    R.setRoute(rt); R.resize(); Profile.build(rt);
    this.toastQ = []; this.toastUntil = 0; this.running = true; this.last = 0; this.warm = 3; this.warmN = 0; this.snapAt = Date.now();
    HUD.setup(r); if (R.t3 && !R.lock3d) { r.ini = { t: 0, go: -1, hold: 0 }; HUD.intro(r); } else this.toast('페달을 밟으면 출발해요');      // 출발 장면(고급 3D 에서만. 화면을 잠가 둔 검사에서는 건너뛴다)
    if (!this._loop) { this._loop = ts => { requestAnimationFrame(this._loop); if (!this.warm && this.last && ts > this.last && ts - this.last < (Batt.slow() ? 28 : this.minGap)) return; this.drawn++; this.frame(ts); };      // 배터리를 아낄 때는 초당 30장쯤만 그린다
      requestAnimationFrame(this._loop); }
  },

  /* --- 이어 타기: 타는 중에 15초마다 지금 상태를 따로 저장해 둔다. 브라우저가 닫히거나 새로고침돼도 홈 화면에서 이어 탈 수 있다 --- */
  LIVE: 'indoorRide.live',
  // 1초마다 한 줄씩 길어지는 기록은 지난번까지 쓴 글에 늘어난 만큼만 이어 붙인다. 통째로 다시 쓰면 두 시간째에는 느린 태블릿이 15초마다 0.08초쯤 멈칫한다
  LONG: ['sp', 'sc', 'sh', 'sd', 'se', 'sw', 'rec'], SKIP: ['rt', 'jersey', 'kit', 'ghost', 'res', 'wo', 'bots', 'ini'],
  longTxt(r) {
    const X = this.txt && this.txt.r === r ? this.txt : (this.txt = { r }); let s = '';
    for (const k of this.LONG) {
      const v = r[k]; if (!Array.isArray(v)) continue; let c = X[k]; if (!c || c.v !== v || c.n > v.length) c = X[k] = { v, n: 0, s: '' };
      if (v.length > c.n) { c.s += (c.n ? ',' : '') + JSON.stringify(v.slice(c.n)).slice(1, -1); c.n = v.length; }
      s += ',"' + k + '":[' + c.s + ']';
    }
    return s;
  },
  snap() {
    const r = this.ride; if (!r || r.done || !r.started || r.t < 30) return;
    try {
      const o = {}; for (const k in r) if (!this.SKIP.includes(k) && !this.LONG.includes(k)) o[k] = r[k];
      o.bots = r.bots.map(b => Object.assign({}, b, { kit: undefined }));      // 옷차림(그림이 딸려 있다)은 다시 만들면 된다
      o.rtId = r.rt.id; o.rtName = r.rt.def.name; o.at = Date.now(); o.sim = Sensors.src === 'sim'; if (r.wo) { o.woS = Object.assign({}, r.wo); o.woS.def = r.wo.def.id; }
      localStorage.setItem(this.LIVE, JSON.stringify(o).slice(0, -1) + this.longTxt(r) + '}'); this.snapAt = Date.now();
    } catch (e) { }
  },
  unsnap() { this.txt = null; try { localStorage.removeItem(this.LIVE); } catch (e) { } },
  // 저장해 둔 것이 쓸 만하면 돌려준다(1분 넘게 탄 것, 코스·워크아웃이 아직 있는 것). 이어 타기는 6시간 안(fresh), 기록으로 저장하기는 30일까지
  saved() {
    try {
      const o = JSON.parse(localStorage.getItem(this.LIVE) || 'null'); if (!o || !o.rtId || !(o.t >= 60) || !Array.isArray(o.sp) || !(Date.now() - o.at < 30 * 864e5) || !ROUTES[o.rtId]) return null;
      if (o.woS && !WORKOUTS.some(w => w.id === o.woS.def)) return null; o.fresh = Date.now() - o.at < 6 * 3600e3; return o;
    } catch (e) { return null; }
  },
  // 저장해 둔 상태로 다시 시작한다(일시정지 상태로 열린다). 못 하면 false
  resume(quiet) {
    const o = this.saved(); if (!o) return false; const s = Store.d.settings, was = { route: s.route, mode: s.mode, laps: s.laps, workout: s.workout }, endAt = quiet ? o.at : 0;
    s.route = o.rtId; s.mode = o.mode; if (o.mode === 'race' && o.laps) s.laps = o.laps; if (o.woS) s.workout = o.woS.def;
    this.start(quiet); this.iniEnd(this.ride); if (quiet || o.tour) Object.assign(s, was); const r = this.ride, keep = { rt: r.rt, jersey: r.jersey, ghost: r.ghost, wo: r.wo, res: null };
    const woS = o.woS, wasSim = !!o.sim; delete o.woS; delete o.rtId; delete o.rtName; delete o.at; delete o.sim; delete o.fresh; Object.assign(r, o, keep); r.endAt = endAt;
    if (!o.pace) { r.ease = 1; for (const b of r.bots) { const d = BOTS.find(x => x.name === b.name); if (d) { b.f = d.f; b.k = d.k; } } }      // 세기 기준을 바꾸기 전에 저장된 라이드
    if (keep.wo && woS) Object.assign(r.wo, woS, { def: keep.wo.def });
    r.power = 0; r.cad = 0; r.acc = 0; r.done = false; r.paused = false; r.battShown = -1; r.topTx = null; r.qShown = false; r.wasSim = wasSim; if (quiet) return true; if (r.tour) Tour.dress(r); this.toastQ = []; this.toast('이어서 타요 — ' + fmtTime(r.t) + ' · ' + (r.dist / 1000).toFixed(1) + ' km');
    return true;
  },
  // 중단된 라이드를 화면 없이 기록으로 저장한다. 저장한 결과를 돌려준다(없으면 null)
  bank() { try { if (!this.resume(true)) return null; this.finish(false, true); const res = this.ride.res; this.ride = null; return res; } catch (e) { this.ride = null; return null; } },
  toast(msg, kind) { if (this.toastQ.length < 4) this.toastQ.push({ msg, kind }); },

  frame(ts) {
    const r = this.ride; if (!r || !this.running || this.hidT) return;
    Amb.tick(r);
    const gap = this.last ? ts - this.last : 999; let dtReal = 0;
    // 출발 준비(warm): 처음 몇 장은 셰이더를 준비하느라 오래 걸리고, 그 멈춤이 몇 장째에 올지는 기기마다 다르다 → 화면이 고르게 세 장 나올 때까지 시간을 세지 않는다(많아야 15장)
    if (this.warm > 0) { this.warmN = (this.warmN || 0) + 1; if (gap < 120) this.warm--; if (this.warmN > 15) this.warm = 0; if (!this.warm) { this.warmN = 0; if (typeof UI !== 'undefined') UI.cover(false); } }
    else dtReal = this.last ? clamp((ts - this.last) / 1000, 0, 1.5) : 0.016; this.last = ts;      // 잠깐 멈칫해도 시간은 실제대로 간다(1.5초까지)
    let dt = 0;
    if (r.done && r.res) {      // 결승선을 지나면 모두 페달을 늦추고 미끄러진다. 앞뒤 선수들은 나와 거리를 벌린다(앞으로 돌아온 카메라를 가리지 않게)
      r.dist += r.v * dtReal; r.v *= (1 - 0.35 * dtReal); r.phase += 3 * dtReal; const L = r.bots.slice().sort((p, q) => q.pos - p.pos); let k = 0, m = L.filter(b => b.pos >= r.dist).length;
      for (const b of L) {
        const over = b.pos > r.total, d = r.dist - b.pos, q = Math.min(1, dtReal * 3); if (over) b.v *= 1 - 0.35 * dtReal;
        if (r.fin3) { if (d > 0) { const v = r.v + (d - 5.5 - 2.4 * k++) * 0.6; if (b.v > v) b.v = Math.max(1, b.v + (v - b.v) * q); } else { const v = r.v + Math.min(3, (6.5 + 2.4 * --m + d) * 0.9); if (b.v < v) b.v += (v - b.v) * q; } }
        b.pos += b.v * dtReal; b.phase += (over ? 3.5 : 8) * dtReal;
      }
    }
    if (dtReal > 0 && !r.paused && !r.done) dt = this.advance(r, dtReal);
    if (r.ini) this.iniStep(r, Math.min(dtReal, 0.1));      // 한 장이 늦어도(느린 기기, 바쁜 순간) 카메라는 건너뛰지 않고 멈춘 자리에서 이어 간다
    // 멈춰 서면 한 발을 땅에 딛고(ft 0 → 1), 밟으면 올린다. 선수들은 조금씩 엇갈려 출발한다
    const foot = (o, stop) => { o.ft = clamp((o.ft == null ? (r.started ? 0 : 1) : o.ft) + (stop ? 2.2 : -1.9) * dtReal, 0, 1); }; foot(r, !r.started || (!r.done && !r.paused && r.v < 0.3 && r.power < 3)); r.bots.forEach((b, i) => foot(b, !r.started || r.t < (i * 3 % 5) * 0.14 || (b.v < 0.3 && b.fin == null && !r.done)));
    const sway = i => r.started && r.v > 3 ? 0 : 0.028 * (1 - 0.6 * r.ft) * (1 - Math.min(1, r.v / 3)) * Math.sin(ts / 700 + i * 1.9);      // 서서 기다리는 동안 균형을 잡느라 조금씩 흔들린다
    // 라이더 자세: 굽잇길에서는 기울이고, 힘껏 밟거나 가파른 오르막에서는 안장에서 일어선다
    const leanAt = (z, v) => clamp(curveAt(r.rt, z) * v * 2.6, -0.13, 0.13), gNow = gradeAt(r.rt, r.dist);
    const wantStand = r.started && r.v > 0.5 && (r.power > r.ftp * 1.18 || (gNow > 0.065 && r.cad > 0 && r.cad < 74)) ? 1 : 0;
    r.stand += (wantStand - r.stand) * Math.min(1, dtReal * 3.5);
    r.low = (r.low || 0) + ((r.v > 6.5 && gNow < -0.025 && r.power < r.ftp * 0.9 ? 1 : 0) - (r.low || 0)) * Math.min(1, dtReal * 1.8);      // 내리막에서는 드롭을 잡고 엎드린다
    if (!r.kit) { r.kit = T3Kit.mine(Store.d.settings, r.jersey.c, Store.d.totals.rides, r.jersey.lead); for (const b of r.bots) b.kit = T3Kit.bot(b.name, b.c, (BOTS.find(x => x.name === b.name) || b).c); }      // 옷차림(고급 3D 에서만 보인다)
    const F = r.fin3, joy = F ? g3step(0.4, 1.5, F.t || 0) : 0;      // 완주한 뒤: 카메라가 앞으로 돌아오는 동안 팔을 든다
    const riders = [{ z: r.dist, x: r.x, phase: r.phase, color: r.jersey.c, kit: r.kit, effort: F ? 0.4 : clamp(r.power / r.ftp, 0.2, 1.6), lean: leanAt(r.dist, r.v) + sway(0), own: 1, name: r.ini ? Store.d.settings.nick || '나' : '', stand: r.stand * (1 - joy), low: r.low * (1 - joy), cheer: joy, arms: F ? F.arms : 2, wait: r.ft, look: r.ft > 0 ? r.ft * (r.ini ? T3.iniHead(r.ini) : 0.22 * Math.sin(ts / 2100)) : 0 }];
    for (const b of r.bots) {
      if (b.fin != null && b.pos > r.total + 80) continue;
      b.st = (b.st || 0) + (((b.p > r.pace.ref * b.f * 1.22 || (b.p > 1 && gradeAt(r.rt, b.pos) > 0.06 && Math.sin(r.t / 9 + b.ph) > 0.35)) && b.fin == null ? 1 : 0) - (b.st || 0)) * Math.min(1, dtReal * 3.5);
      b.lw = (b.lw || 0) + ((b.v > 6.5 && gradeAt(r.rt, b.pos) < -0.025 && b.fin == null ? 1 : 0) - (b.lw || 0)) * Math.min(1, dtReal * 1.8);
      riders.push({ z: b.pos, x: b.x, phase: b.phase, color: b.c, low: b.lw, kit: b.kit, helmet: b.hc || '#22262c', name: (b.atk && b.atk !== 'back' ? '🚀 ' : '') + b.name, sub: r.ini ? '' : Math.round(b.p) + ' W', effort: 0.6, lean: leanAt(b.pos, b.v) + sway(riders.length), stand: b.st, wait: b.ft, wv: b.wv });
    }
    const gp = this.ghostPos(r.t); if (gp != null && r.started && !F) riders.push({ z: gp, x: -0.25, phase: r.t * 9, color: '#9fd0ff', ghost: true, alpha: 0.5, name: '내 최고 기록' });
    let moto = null;      // 레이스: 선두보다 28 m 앞을 달리는 진행 오토바이 (고급 3D 에서만 그린다)
    if (r.mode === 'race') { let lead = r.dist; for (const b of r.bots) if (b.pos > lead) lead = b.pos; const want = lead + 28; r.motoZ = r.motoZ == null || Math.abs(want - r.motoZ) > 60 ? want : r.motoZ + (want - r.motoZ) * Math.min(1, dt * 4); moto = r.motoZ; }
    const t0 = performance.now();
    R.frame({ camZ: r.dist - CAM_BACK, playerX: r.x, grade: gradeAt(r.rt, r.dist), curve: curveAt(r.rt, r.dist), speed: r.v, dt, now: ts / 1000, riders, moto, quest: r.q && r.q.cur && r.q.cur.z != null ? { z: r.q.cur.z, ok: r.q.cur.good } : null });
    if (F && !F.shot && F.t > 2.6) { F.shot = 1; try { this.photo(r, F.then); } catch (e) { } if (F.then) return F.then(); }
    R.ms = R.ms * 0.95 + (performance.now() - t0) * 0.05;
    if (R.ms > 20 && R.draw > 170) { R.draw -= 2; }           // 느린 기기에서는 시야를 조금 줄임
    if (ts - this.hudT > 160) { this.hudT = ts; HUD.update(r, ts); }
  },

  // 출발 장면의 시간. 밟고 나서 계기판은 바로 켜고, 카메라는 1.5초쯤 더 비추다가 내 뒤로 온다. 끝나거나 화면을 누르면 평소 화면
  iniStep(r, dt) {
    const I = r.ini; if (!R.t3 || r.done) return this.iniEnd(r); if (r.paused) return; I.t += dt; if (!r.started) return;
    if (I.go < 0) { I.go = 0; I.hold = Math.max(0, 1.5 - I.t); $('ride').classList.remove('ini'); } else I.go += dt; if (I.go >= I.hold + T3_INI.len) this.iniEnd(r);
  },
  iniEnd(r) { if (r && r.ini) { r.ini = null; $('ride').classList.remove('ini'); } },

  // 완주 사진: 앞으로 돌아온 카메라에 비친 장면을 한 장 남긴다(3D 화면은 그린 바로 뒤에만 읽을 수 있다). 결과 화면과 「결과 사진」에 쓰고 기록장에도 넣는다. now: 바로 결과로 넘어갈 때(기다리지 않고 만든다)
  photo(r, now) {
    const s = R.cH, res = r.res; if (!R.t3 || !s || !res || !s.width) return; const tall = s.height > s.width, W = tall ? 720 : 1080, H = tall ? 900 : 608, c = document.createElement('canvas'); c.width = W; c.height = H;
    const k = Math.max(W / s.width, H / s.height), w = s.width * k, h = s.height * k; c.getContext('2d').drawImage(s, (W - w) / 2, (H - h) * 0.42, w, h);
    const put = u => { res.photo = u; if (res.saved) Log.photo(res); UI.photo(res); }; if (now) return put(c.toDataURL('image/jpeg', 0.82));
    c.toBlob(b => { if (!b) return; const f = new FileReader(); f.onload = () => put(f.result); f.readAsDataURL(b); }, 'image/jpeg', 0.82);
  },

  // 시간을 sec 초만큼 진행한다. 파워미터 연결이 끊긴 동안에는 레이스·테스트까지 모두 멈춘다(끊긴 탓에 지거나 FTP 가 낮게 나오지 않게)
  advance(r, sec) {
    const lost = Sensors.src === 'ble' && !Sensors.pConn && r.started;
    if (lost !== !!r.lost) { r.lost = lost; Voice.say(lost ? '파워미터 연결이 끊겨서 잠시 멈췄어요' : '다시 연결됐어요. 계속 가요', 2); if (!lost) this.toast('파워미터가 다시 연결됐어요', 'good'); }
    if (lost) { r.power = 0; r.cad = 0; return 0; }
    const dt = sec * this.timeScale, steps = Math.max(1, Math.ceil(dt / 0.1)), h = dt / steps;
    for (let k = 0; k < steps && !r.done; k++) this.step(h);
    return dt;
  },
  /* 다른 앱을 잠깐 보는 동안(화면이 가려진 동안)에는 그리기가 멈춘다 → 1초마다 도는 시계로 달리기만 이어 간다.
     브라우저가 그 시계마저 늦추면(한 번에 5초 넘게 비면) 그 시간은 멈춘 것으로 치고, 돌아왔을 때 알려 준다. */
  hide(on) {
    const r = this.ride;
    if (on) { if (this.hidT || !r || !this.running || r.done) return; let last = Date.now(); r.away = 0; this.hidT = setInterval(() => { const now = Date.now(), d = (now - last) / 1000; last = now; if (r.done || r.paused || Sensors.src === 'sim') return; if (d > 5) r.away += d - 1; this.advance(r, d > 5 ? 1 : d); Amb.tick(r); }, 1000); if (Sensors.src === 'sim') { Amb.mute(); Voice.stop(); } }      // 시뮬레이션은 가려지면 그냥 멈춘다
    else if (this.hidT) { clearInterval(this.hidT); this.hidT = 0; this.last = 0; if (r && !r.done && !r.paused && r.away >= 5) this.toast('화면이 가려진 동안 ' + Voice.dur(r.away) + '은 기록되지 않았어요'); }
  },

  ghostPos(t) {
    const g = this.ride.ghost; if (!g) return null;
    const u = t / 2, j = Math.floor(u); if (j >= g.d.length) return null;
    const a = j === 0 ? 0 : g.d[j - 1], b = g.d[j]; return lerp(a, b, u - j);
  },

  step(h) {
    const r = this.ride, rt = r.rt, grade = gradeAt(rt, r.dist), lapPos = r.dist % rt.len;
    const inSprint = r.segs.some(s => s.on && s.d.type === 'sprint');
    const woStep = r.wo && !r.wo.done ? r.wo.def.steps[r.wo.i] : null;
    r.coachT = r.coachOn ? coachCadence(grade * 100) : 0;
    Sensors.update(h, { grade, sprint: inSprint, ftp: r.ftp, woTarget: woStep ? woStep[1] * r.ftp : 0, cadT: r.coachT });
    r.power = Sensors.power(); r.cad = Sensors.cadence(); r.hr = Sensors.hr();
    r.phase += r.cad / 60 * 6.283 * h;

    if (!r.started) {
      if (r.power > 10) { r.started = true; r.t0wall = Date.now(); Sound.start(); if (!(r.ini && r.wo)) this.toast(r.mode === 'race' ? '출발! 레이스 시작' : '출발!', 'go'); Voice.say(r.wo ? Voice.step(r.wo.def.steps[r.wo.i], r.ftp, '출발. ') : '출발', 2); }
      else return;
    }
    // 드래프트
    r.draft += (Pack.draftOf(r, r.dist, r) - r.draft) * Math.min(1, h * 2);
    Pack.lanes(r, h);

    // 내 속도
    const e0 = elevAt(rt, r.dist);
    r.v = stepSpeed(r.v, r.power, effGrade(r, grade), r.mass, CDA * (1 - 0.27 * r.draft), h);
    if (Sensors.src === 'ble' && r.power <= 0 && !r.fin3) r.v = Math.max(0, r.v - 1.6 * h);      // 로라 위에서는 페달을 멈추면 바퀴가 몇 초 안에 선다: 길에서처럼 오래 굴러가지 않게
    r.dist += r.v * h;
    const de = elevAt(rt, r.dist) - e0; if (de > 0 && de < 5) r.climbed += de;
    r.zeroT = r.power > 10 ? 0 : (r.zeroT || 0) + h;
    const wasMoving = r.moving; r.moving = r.v > 0.3 || r.power > 10;
    // 워크아웃은 페달을 3초 멈추면 (자전거가 굴러가고 있어도) 바로 시간을 멈춘다. 물 마시는 동안 인터벌이 흘러가지 않게. FTP·램프 테스트는 빼 둔다
    if (r.wo && !r.wo.def.ramp && !r.wo.def.ftpTest && r.zeroT > 3) r.moving = false;
    if (r.wo && wasMoving !== r.moving && r.t > 5) Voice.say(r.moving ? '다시 시작' : '일시정지. 페달을 밟으면 이어서 해요', 2);
    if (!r.moving && r.mode !== 'race') return;      // 자유/워크아웃은 멈추면 시간도 멈춤
    r.t += h; r.kj += r.power * h / 1000;

    // 다른 선수들 (세기·무리·옆자리는 05-pack.js)
    for (const b of r.bots) {
      const g = gradeAt(rt, b.pos), P = Pack.power(r, b, g);
      b.dr = (b.dr || 0) + (Pack.draftOf(r, b.pos, b) - (b.dr || 0)) * Math.min(1, h * 2);
      for (let k = 0; k < r.segs.length; k++) {      // 봇의 구간 기록 (구간 순위용)
        const sg = b.seg[k], d = r.segs[k].d;
        if (sg.t0 < 0) { if (b.pos >= sg.next) sg.t0 = r.t; }
        else if (b.pos >= sg.next + d.len) { (r.segs[k].board || (r.segs[k].board = [])).push(r.t - sg.t0); (r.segs[k].who || (r.segs[k].who = [])).push(b.name); sg.t0 = -1; sg.next += rt.len; }
      }
      b.p = P; b.v = stepSpeed(b.v, P, effGrade(r, g), r.mass, CDA * (1 - 0.27 * b.dr), h); if (b.hold && b.v > b.hold) b.v = Math.max(b.hold, b.v - 2 * h); b.pos += b.v * h; b.phase += (66 + (b.tw || 45) % 19 - 90 * clamp(g, 0, 0.1)) / 60 * 6.283 * h;
      if (b.fin == null && r.total && b.pos >= r.total) b.fin = r.t - (b.pos - r.total) / Math.max(1, b.v);
      const ahead = b.pos > r.dist + (b.ahead ? -3 : 3);      // 나란히 가는 동안 엎치락뒤치락해도 알림이 쏟아지지 않게: 3 m 벌어져야 추월로 치고, 알림은 25초에 한 번까지
      if (ahead !== b.ahead) {
        b.ahead = ahead;
        if (r.t > 15 && b.fin == null && !b.buddy && r.t - (r.passT == null ? -99 : r.passT) > 25) { r.passT = r.t; if (ahead) { this.toast(b.name + '에게 추월당했어요'); Sound.soft(); } else { this.toast('🚴 ' + b.name + ' 추월!', 'good'); Sound.tick(); } }
      }
    }

    // 구간 기록
    for (const s of r.segs) {
      const d = s.d;
      if (!s.on) {
        if (!s.ann && r.dist >= s.next - 200 && r.dist < s.next) { s.ann = true; this.toast((d.type === 'kom' ? '⛰️ ' : '⚡ ') + '200 m 앞 ' + d.name); Sound.soft(); }
        if (r.dist >= s.next) { s.on = true; s.t0 = r.t - (r.dist - s.next) / Math.max(1, r.v); s.splits = []; s.pr = Store.d.prs[s.key] || null; this.toast(d.name + ' 시작!' + (s.pr ? ' (PR ' + fmtT1(s.pr.time) + ')' : ''), 'go'); Sound.start(); if (!r.wo) Voice.say(d.name + ' 시작', 2); }
      } else {
        const prog = (r.dist - s.next) / d.len;
        while (s.splits.length < 9 && prog >= (s.splits.length + 1) / 10) s.splits.push(+(r.t - s.t0).toFixed(1));
        if (prog >= 1) {
          const time = r.t - (r.dist - s.next - d.len) / Math.max(1, r.v) - s.t0, prev = s.pr ? s.pr.time : null, isPr = prev == null || time < prev;
          if (isPr) { Store.d.prs[s.key] = { time: +time.toFixed(2), splits: s.splits.slice(), date: dayStr() }; Store.save(); r.newPr++; r.xpBonus += 40; Sound.good(); this.toast('🏆 ' + (prev == null ? '첫 기록 ' : 'PR 갱신! ') + fmtT1(time) + (prev != null ? ' (−' + (prev - time).toFixed(1) + '초)' : ''), 'good'); }
          else { r.xpBonus += 15; this.toast(d.name + ' ' + fmtT1(time) + ' (PR +' + (time - prev).toFixed(1) + '초)'); Sound.tick(); }
          let rank = 0, of = 0; if (r.mode === 'race') { of = r.bots.length + 1; const bb = {}; (s.board || []).forEach((x, i) => { const k = s.who[i]; if (bb[k] == null || x < bb[k]) bb[k] = x; }); rank = 1 + Object.keys(bb).filter(k => bb[k] < time).length; this.toast((d.type === 'kom' ? '⛰️ ' : '⚡ ') + '구간 ' + rank + '위 / ' + of + '명', rank <= 3 ? 'good' : ''); if (rank === 1) r.xpBonus += 30; }
          if (!r.wo) Voice.say('구간 기록 ' + Voice.dur(time) + (isPr ? (prev == null ? ', 첫 기록' : ', 개인 최고 기록') : '') + (rank ? ', 구간 ' + rank + '위' : ''), 2);
          r.segRes.push({ key: s.key, name: d.name, type: d.type, time, prev, isPr, lap: r.lap, rank, of });
          s.on = false; s.ann = false; s.next += rt.len;
        }
      }
    }

    try { Quest.step(r, h); } catch (e) { if (r.q) { r.q.cur = null; r.q.next = r.t + 30; } for (const b of r.bots) delete b.duel; }      // 주행 중 퀘스트 (여기서 난 오류로 주행이 멈추지 않게)

    // 오르막 코치: 오르막에 들어설 때 한 번 알려 준다
    if (r.coachT && !r.coachIn) { r.coachIn = true; if (r.t - r.coachAnn > 40) { r.coachAnn = r.t; this.toast('⛰️ 오르막 — 기어를 무겁게, ' + r.coachT + ' rpm 안팎으로'); Sound.soft(); Voice.say('오르막이에요. 기어를 무겁게, 회전수 ' + r.coachT + ' 안팎으로'); } }
    else if (!r.coachT && r.coachIn && grade < 0.02) { r.coachIn = false; if (r.t - r.coachAnn > 8 && r.t - r.coachAnn < 3600) { this.toast('오르막 끝 — 기어를 가볍게 풀어요'); Voice.say('오르막 끝. 기어를 가볍게 풀어요'); } }

    // 랩 · 결승
    const lapNow = Math.floor(r.dist / rt.len) + 1;
    if (lapNow > r.lap) { const lt = r.t - r.lapT0; r.lapT0 = r.t; if (!r.laps || lapNow <= r.laps) { this.toast((lapNow - 1) + '랩 완료 · ' + fmtTime(lt)); Sound.tick(); } r.lap = lapNow; }
    if (r.total) {
      const left = r.total - r.dist;
      if (!r.flags.half && r.dist >= r.total / 2) { r.flags.half = true; this.toast('절반 지났어요! 💪'); }
      if (!r.flags.last && left <= 1000 && r.total > 2500) { r.flags.last = true; this.toast('마지막 1 km!', 'go'); Sound.soft(); Voice.say('마지막 1킬로미터'); }
      if (!r.flags.s300 && left <= 300 && left > 0) { r.flags.s300 = true; this.toast('결승까지 300 m — 전력 질주!', 'go'); Sound.start(); Voice.say('결승까지 300미터, 전력 질주'); }
      if (left <= 0) { r.finT = r.t - (-left) / Math.max(1, r.v); this.finish(true); return; }
    }

    // 1초마다 기록
    r.acc += h;
    while (r.acc >= 1) {
      r.acc -= 1; r.psum += r.power; Pack.tick(r);
      if (r.coachT && r.power > 20 && r.cad > 0) { r.coachN++; if (Math.abs(r.cad - r.coachT) <= COACH_BAND) r.coachOk++; }
      r.sp.push(Math.round(r.power)); r.sc.push(Math.round(r.cad)); r.sh.push(r.hr); r.sd.push(+r.dist.toFixed(1)); r.se.push(+elevAt(rt, r.dist).toFixed(1));
      if (r.sp.length % 2 === 0) r.rec.push(Math.round(r.dist));
      { const W = r.wcap; r.wbal = Train.wstep(r.wbal, W, r.power, r.ftp); if (r.wbal < r.wlow) r.wlow = r.wbal;      // 무산소 배터리와 「성냥」(배터리를 20% 넘게 한 번에 쓴 횟수)
        if (!r.wBurn) { if (r.wbal > r.wPk) r.wPk = r.wbal; if (r.wbal < r.wPk - 0.2 * W) { r.wBurn = true; r.matches++; r.wTr = r.wbal; } }
        else { if (r.wbal < r.wTr) r.wTr = r.wbal; if (r.wbal > r.wTr + 0.1 * W) { r.wBurn = false; r.wPk = r.wbal; } }
        r.sw.push(Math.round(clamp(r.wbal / W, 0, 1) * 100)); Voice.batt(r); }
      if (this.timeScale === 1) { const G = r.gaps || (r.gaps = []), off = Date.now() - r.t0wall - r.sp.length * 1000, was = G.length ? G[G.length - 1][1] : 0; if (off - was > 3000) G.push([r.sp.length - 1, Math.round(off / 1000) * 1000]); }      // 멈췄던 시간: 내보내는 파일의 시각을 실제 시계에 맞춘다
      Voice.coach(r);
      if (Date.now() - (this.snapAt || 0) > 15000) this.snap();
      if (r.wo && !r.wo.done) this.woTick();
    }
  },

  woTick() {
    const r = this.ride, w = r.wo, st = w.def.steps[w.i], target = st[1] * r.ftp;
    w.ts++; w.el++;
    { const L = w.log || (w.log = []); let e = L[L.length - 1]; if (!e || e.i !== w.i) L.push(e = { i: w.i, n: 0, s: 0, c: 0, cn: 0 }); e.n++; e.s += r.power; if (r.cad > 0) { e.c += r.cad; e.cn++; } }      // 단계별 실제 파워·회전수
    if (st[1] >= 0.75) { w.work++; if (w.def.ftpTest || w.def.ramp ? r.power >= target * 0.85 : Math.abs(r.power - target) <= woTol(target)) w.ok++; }
    if (w.def.ramp && w.i >= 1) {      // 램프 테스트: 목표의 85% 를 10초 넘게 못 내면 끝 (3단계까지는 봐준다)
      w.fail = r.power < target * 0.85 ? (w.fail || 0) + 1 : 0;
      if (w.fail === 5 && w.i >= 3) { this.toast('파워가 떨어졌어요 — 5초 안에 목표로 올리지 못하면 테스트가 끝나요'); Voice.say('파워가 떨어졌어요. 올리지 못하면 테스트가 끝나요', 2); }
      if (w.fail >= 10 && w.i >= 3) { w.done = true; w.rampEnd = w.i; Sound.good(); this.finish(true); return; }
    }
    if (w.def.ftpTest && st[1] >= 1) { w.tsum += r.power; w.tn++; }
    const left = st[0] - w.ts;
    if (left > 0 && left <= 3) Sound.tick();
    if (left === 10 && st[0] >= 60 && !(w.def.ramp && w.i >= 1) && w.def.steps[w.i + 1]) Voice.say('10초 뒤, ' + w.def.steps[w.i + 1][2]);      // 긴 단계가 끝나기 전에 미리 알려 준다
    if (left <= 0) {
      w.i++; w.ts = 0;
      if (w.i >= w.def.steps.length) { w.done = true; Sound.good(); this.finish(true); return; }
      const nx = w.def.steps[w.i]; Sound.go(); Voice.say(Voice.step(nx, r.ftp, '다음, '), 2); this.toast(nx[2] + ' · ' + Math.round(nx[1] * r.ftp) + ' W · ' + fmtTime(nx[0]), 'go');
    }
  },

  pause(on) { const r = this.ride; if (!r || r.done) return; r.paused = on; $('pause').classList.toggle('hidden', !on); $('btnRecon').classList.toggle('hidden', Sensors.src === 'sim' || Sensors.pConn); $('btnReconHr').classList.toggle('hidden', !Sensors.bleOk || Sensors.hConn); UI.hold(); },

  /* --- 종료 · 정산 --- */
  // quiet: 결과 화면을 띄우지 않는다. r.endAt: 중단된 라이드를 나중에 저장할 때 그 라이드가 끝난 때
  finish(completed, quiet) {
    const r = this.ride; if (!r || r.done) return; if (!quiet) this.snap(); r.done = true;      // 정산하다 오류가 나도 이어 타기 자료는 남는다(저장이 끝난 뒤에 지운다)
    const endAt = r.endAt || Date.now(), today = dayStr(new Date(endAt)), late = today !== dayStr();
    const S = Store.d, n = r.sp.length, sum = a => a.reduce((x, y) => x + y, 0);
    const time = completed && r.mode === 'race' ? r.finT : r.t;
    const cadOn = r.sc.filter(x => x > 0), hrOn = r.sh.filter(x => x > 0);
    const best = Train.curve(r.sp);      // 5초~60분 최고 평균 파워 (파워 커브)
    let np = 0; if (n >= 60) { let s = 0, q = 0, c = 0; for (let i = 0; i < n; i++) { s += r.sp[i]; if (i >= 30) s -= r.sp[i - 30]; if (i >= 29) { q += Math.pow(s / 30, 4); c++; } } np = Math.round(Math.pow(q / c, 0.25)); }
    const res = { date: endAt, day: today, route: r.rt.id, routeName: r.rt.def.name, laps: r.laps, mode: r.mode, completed, time, dist: r.dist, climb: r.climbed, ftp: r.ftp,
      avgP: n ? Math.round(sum(r.sp) / n) : 0, np, maxP: n ? Math.max(...r.sp) : 0, avgCad: cadOn.length ? Math.round(sum(cadOn) / cadOn.length) : 0, avgHr: hrOn.length ? Math.round(sum(hrOn) / hrOn.length) : 0,
      kj: Math.round(r.kj), best, segs: r.segRes, newPr: r.newPr, place: 0, field: 0, table: [], xp: 0, newAch: [], newFtp: 0, woScore: 0, woName: r.wo ? r.wo.def.name : '', woId: r.wo ? r.wo.def.id : '', levelUp: 0, ghostBeat: false, saved: false, sim: quiet ? !!r.wasSim : Sensors.src === 'sim' || !!r.wasSim, pk: +Sensors.k().toFixed(3), ease: Math.round((r.ease || 1) * 100), rival: Math.round(r.pace.ref),
      coachN: r.coachN, coach: r.coachN >= 30 ? Math.round(r.coachOk / r.coachN * 100) : 0,
      wcap: Math.round(r.wcap), wmin: Math.round(clamp(r.wlow / r.wcap, 0, 1) * 100), wover: r.wlow < 0 ? Math.round(-r.wlow) : 0, matches: r.matches, quest: Quest.result(r), story: Atk.result(r) };
    if (res.quest) res.questLog = r.q.log;
    if (r.mode === 'race') {
      const tb = r.bots.map(b => ({ name: b.name, c: b.c, t: b.fin != null ? b.fin : (completed ? r.t + (r.total - b.pos) / Math.max(2, b.v) : null), pos: b.pos }));
      tb.push({ name: '나', me: true, c: r.jersey.c, t: completed ? time : null, pos: r.dist });
      tb.sort((a, b) => (a.t != null && b.t != null) ? a.t - b.t : b.pos - a.pos);
      res.table = tb; res.field = tb.length; res.place = tb.findIndex(x => x.me) + 1;
    }
    if (r.wo) { res.woScore = r.wo.work ? Math.round(r.wo.ok / r.wo.work * 100) : 0; if (r.wo.def.ftpTest && r.wo.tn >= 1100) res.newFtp = Math.round(r.wo.tsum / r.wo.tn * 0.95);
      if (r.wo.def.ramp && r.wo.done && best[60] > 0) { res.newFtp = clamp(Math.round(best[60] * 0.75), 40, 500); res.ftpHow = '최고 1분 파워 ' + best[60] + ' W의 75%' + (r.wo.i < 6 ? '. 지금 FTP 설정이 실제보다 높아서 너무 일찍 끝났어요. 이 값으로 바꾸고 다른 날 한 번 더 재면 정확해요' : ''); } }

    if (r.wo && r.wo.log) res.woSteps = r.wo.log.filter(e => e.n >= 5).map(e => { const st = r.wo.def.steps[e.i]; return { name: st[2], f: st[1], rp: woRpm(st[2]), sec: e.n, tg: Math.round(st[1] * r.ftp), avg: Math.round(e.s / e.n), cad: e.cn ? Math.round(e.c / e.cn) : 0 }; });
    Train.score(res, r.sp);      // IF·TSS, 새 최고 파워, FTP 올리기 제안
    Train.heart(res, r.sp, r.sh);      // 최고 심박, 지구력 지표 (심박계를 쓴 라이드만)

    if (r.dist >= 300) {
      res.saved = true; Train.log(res);
      let xp = r.dist / 1000 * 30 + r.climbed * 1.0 + r.xpBonus + r.coachOk * 0.15;
      if (r.mode === 'race' && completed) xp += 80 + ([0, 60, 40, 20][res.place] || 0);
      if (r.wo && r.wo.done) xp += 100;
      if (r.tour) xp += Tour.record(r, res, completed);      // 스테이지 투어
      const ms = todayMission(); let mOk = false; try { mOk = !late && ms.test(res); } catch (e) { }
      if (S.missionDay !== dayStr() && mOk) { S.missionDay = dayStr(); res.mission = ms.text; xp += 100; }
      if (!late) { const st = chalStatus(S, res), cs = S.chal && S.chal.week === st.week ? S.chal : (S.chal = { week: st.week, done: {} }); res.chal = [];      // 이번 주 챌린지: 이번 라이드로 채웠으면 +150 XP
        for (const x of st.list) if (x.done && !cs.done[x.c.id]) { cs.done[x.c.id] = 1; xp += 150; res.chal.push(x.c.icon + ' ' + x.c.text); } }
      res.xp = Math.round(xp);
      const lv0 = levelFor(S.xp); S.xp += res.xp; const lv1 = levelFor(S.xp); if (lv1 > lv0) res.levelUp = lv1;
      if (res.quest) { const q = S.quest || (S.quest = { n: 0, ok: 0, best: 0 }); q.n += res.quest.n; q.ok += res.quest.ok; if (res.quest.best > q.best) q.best = res.quest.best; }
      S.totals.dist += r.dist; S.totals.climb += r.climbed; S.totals.time += r.t; S.totals.rides++; S.totals.kj += r.kj;
      const y = new Date(endAt); y.setDate(y.getDate() - 1);
      if (S.lastDay < today) { S.streak = S.lastDay === dayStr(y) ? S.streak + 1 : 1; S.lastDay = today; }
      if (r.dist >= r.rt.len) S.routesDone[r.rt.id] = 1;
      for (const d in best) if (best[d] > (S.best[d] || 0)) S.best[d] = best[d];
      if (r.mode === 'race' && completed) { const k = r.rt.id + ':' + r.laps + easeTag(Math.round((r.ease || 1) * 100)), g = S.ghosts[k]; if (!g || time < g.time) { res.ghostBeat = !!g; S.ghosts[k] = { time: +time.toFixed(1), d: r.rec.slice(), date: today }; } }
      for (const a of ACHS) { if (S.ach[a.id]) continue; let ok = false; try { ok = a.test(S, res); } catch (e) { } if (ok) { S.ach[a.id] = today; res.newAch.push(a); } }
      const h = Object.assign({}, res); delete h.table; delete h.newAch; delete h.segs; delete h.track; delete h.prevBest; delete h.woSteps; delete h.questLog; delete h.chal; delete h.story; if (h.tour) h.tour = { i: h.tour.i, place: h.tour.place, gcPlace: h.tour.gcPlace, final: !!h.tour.final }; S.history.unshift(h); if (late) S.history.sort((a, b) => b.date - a.date); if (S.history.length > Log.MAX) S.history.length = Log.MAX;
    }
    if (Store.save()) this.unsnap(); else res.saveErr = true;
    res.track = { t0: r.t0wall, p: r.sp, c: r.sc, h: r.sh, d: r.sd, e: r.se, w: r.sw, gaps: r.gaps || [] };
    if (res.saved) Log.put(res);      // 그래프·구간·순위표까지 남겨 나중에 다시 볼 수 있게
    r.res = res; if (quiet) return;
    if (completed && R.t3 && typeof T3 !== 'undefined') { try { T3.party(); } catch (e) { } r.fin3 = { t: 0, side: r.mode === 'race' ? -1 : 1, arms: r.mode === 'race' && res.place > 3 && !res.ghostBeat ? 1 : 2 }; }      // 완주 축하: 색종이, 앞으로 돌아오는 카메라(T3.finCam), 만세(포디움이거나 내 최고 기록이면 두 팔)
    const show = () => { clearTimeout(r.showT); if (this.ride === r && this.running) { this.running = false; UI.showSummary(res); } };
    r.skip = () => { const F = r.fin3; if (!F || F.shot || !R.t3) return show(); F.t = 2.8; F.t0 = performance.now() - 2800; F.tl = null; F.then = show; clearTimeout(r.showT); r.showT = setTimeout(show, 600); };      // 화면을 누르면 바로 결과로. 사진을 아직 안 찍었으면 마지막 구도로 한 장만 그려 찍고 넘어간다
    if (completed) { this.toastQ = []; this.toastUntil = 0; this.toast(r.mode === 'race' ? '🏁 완주! ' + res.place + '위' : '🎯 완료!', 'good'); if (r.mode !== 'race' || res.place <= 3) Sound.win(); else Sound.good(); Voice.say(r.mode === 'race' ? '완주! ' + res.place + '위' : r.wo ? '워크아웃 완료. 수고했어요' : '라이드 완료', 2); HUD.finale(r, res); r.showT = setTimeout(show, R.t3 ? 7000 : 3200); } else { Voice.stop(); show(); }
  }
};

// i 번째 초(0부터)가 끝난 실제 시각(ms). 멈췄던 시간만큼 뒤로 밀린다
function trackAt(k, i) { let off = 0; for (const g of k.gaps || []) { if (g[0] > i) break; off = g[1]; } return k.t0 + (i + 1) * 1000 + off; }

/* ===== 고도 프로필 띠 ===== */
const Profile = {
  base: null, w: 0, h: 0, rt: null,
  build(rt) {
    this.rt = rt; const c = $('profile'), dpr = Math.min(2, window.devicePixelRatio || 1);
    const w = c.clientWidth, h = c.clientHeight; if (!w || !h) return;
    c.width = Math.round(w * dpr); c.height = Math.round(h * dpr); this.w = c.width; this.h = c.height;
    const b = this.base = document.createElement('canvas'); b.width = this.w; b.height = this.h;
    const g = b.getContext('2d'), span = Math.max(12, rt.maxE - rt.minE), pad = 6 * dpr;
    this.yAt = e => this.h - pad - (e - rt.minE) / span * (this.h - pad * 2.2);
    const path = (from, to) => { g.beginPath(); g.moveTo(from / rt.len * this.w, this.h); for (let x = Math.floor(from / rt.len * this.w); x <= Math.ceil(to / rt.len * this.w); x++) g.lineTo(x, this.yAt(elevAt(rt, clamp(x / this.w * rt.len, 0, rt.len - 0.01)))); g.lineTo(to / rt.len * this.w, this.h); g.closePath(); };
    g.fillStyle = 'rgba(255,255,255,.22)'; path(0, rt.len); g.fill();
    for (const t of rt.def.timed) { g.fillStyle = t.type === 'kom' ? 'rgba(229,72,77,.75)' : 'rgba(34,176,125,.8)'; path(t.start, t.start + t.len); g.fill(); }
    g.strokeStyle = 'rgba(255,255,255,.85)'; g.lineWidth = 1.5 * dpr; g.beginPath();
    for (let x = 0; x <= this.w; x++) { const y = this.yAt(elevAt(rt, clamp(x / this.w * rt.len, 0, rt.len - 0.01))); x ? g.lineTo(x, y) : g.moveTo(x, y); } g.stroke();
    this.dpr = dpr;
  },
  draw(r, ghostPos) {
    if (!this.base) { this.build(r.rt); if (!this.base) return; }
    const c = $('profile'), g = c.getContext('2d'), rt = this.rt, d = this.dpr;
    g.clearRect(0, 0, this.w, this.h); g.drawImage(this.base, 0, 0);
    const dot = (pos, col, rad, ring) => { const z = ((pos % rt.len) + rt.len) % rt.len, x = z / rt.len * this.w, y = this.yAt(elevAt(rt, z)); g.beginPath(); g.arc(x, y, rad * d, 0, 6.3); if (ring) { g.strokeStyle = col; g.lineWidth = 1.5 * d; g.stroke(); } else { g.fillStyle = col; g.fill(); } return x; };
    for (const b of r.bots) if (b.fin == null) dot(b.pos, b.c, 2.6);
    if (ghostPos != null) dot(ghostPos, '#9fd0ff', 3.5, true);
    const x = dot(r.dist, r.jersey.c, 5.5); g.strokeStyle = '#fff'; g.lineWidth = 1.5 * d; g.beginPath(); g.arc(x, this.yAt(elevAt(rt, r.dist)), 5.5 * d, 0, 6.3); g.stroke();
    g.fillStyle = 'rgba(255,255,255,.5)'; g.fillRect(x - 0.5 * d, 0, d, this.h);
  }
};

/* ===== 주행 화면 계기판 ===== */
const HUD = {
  setup(r) {
    $('ride').classList.remove('fin', 'ini'); $('finBox').classList.add('hidden');
    $('riders').classList.toggle('hidden', r.mode !== 'race'); $('riders').innerHTML = ''; this.rk = ''; this.rkAt = -1e9;
    $('woPanel').classList.toggle('hidden', !r.wo);
    $('segPanel').classList.add('hidden'); $('toast').classList.add('hidden'); $('hDraft').classList.add('hidden'); $('hCoach').classList.add('hidden'); $('hTop').classList.add('hidden'); $('questPanel').classList.add('hidden'); $('questPanel').parentNode.classList.remove('q-on');
    $('simCtl').classList.toggle('hidden', Sensors.src !== 'sim');
    $('hrBox').classList.toggle('hidden', !Sensors.hConn);
    $('simRange').value = Sensors.simTarget; $('simVal').textContent = Math.round(Sensors.simTarget);
  },
  // 출발 장면: 계기판 대신 코스(워크아웃) 이름표를 보여 준다
  intro(r) {
    const d = r.rt.def, T = r.tour && Tour.def(), W = r.wo && r.wo.def, k = r.laps || 1, n = r.bots.length;
    $('iniTop').textContent = W ? '워크아웃 · 전체 ' + Math.round(r.wo.total / 60) + '분' : r.mode === 'race' ? (T ? T.name + ' · 스테이지 ' + (r.tour.i + 1) : '레이스') : '자유 라이드';
    $('iniMain').textContent = W ? W.name : d.name;
    $('iniSub').textContent = W ? d.name + '에서 · 처음 ' + Voice.dur(W.steps[0][0]) + '은 ' + Math.round(W.steps[0][1] * r.ftp) + ' W' : (r.rt.len * k / 1000).toFixed(1) + ' km' + (k > 1 ? ' (' + k + '바퀴)' : '') + ' · ↑' + Math.round(r.rt.gain * k) + ' m · ' + (r.mode === 'race' ? '선수 ' + n + '명과 함께' : '동행 ' + n + '명') + (r.ghost ? ' · 내 최고 기록 ' + fmtTime(r.ghost.time) : '');
    $('ride').classList.add('ini'); this.dry = 0;
  },
  // 출발을 기다리는 동안에는 계기판이 숨어 있으므로, 파워미터에서 실제로 오는 값을 이름표에 적는다: 신호가 없는지, 페달은 도는데 파워가 안 오는지 바로 알 수 있다
  iniPow() {
    const e = $('iniPow'), now = Date.now(); let t = '';
    if (Sensors.src === 'ble' && Sensors.pConn) {
      const P = Math.round(Sensors.power()), C = Math.round(Sensors.cadence()); if (C < 30 || P > 10) this.dry = 0; else if (!this.dry) this.dry = now;
      t = now - Sensors.tData > 3000 ? '파워미터가 쉬고 있어요 — 페달을 몇 바퀴 돌려 깨워 주세요' : this.dry && now - this.dry > 6000 ? '페달은 도는데 파워가 ' + P + ' W 예요 — 홈 화면에서 「영점 조정」을 해 보세요' : '파워미터에서 오는 값 ' + P + ' W · ' + C + ' rpm';
    }
    if (e.textContent !== t) { e.textContent = t; e.classList.toggle('hidden', !t); }
  },
  // 완주한 순간: 계기판을 걷고 순위를 크게 보여 준다
  finale(r, res) {
    const race = r.mode === 'race', T = res.table, gap = t => t < 60 ? t.toFixed(1) + '초' : fmtTime(t);
    $('finTop').textContent = race ? (r.tour ? '스테이지 완주' : '레이스 완주') + ' · ' + res.routeName : res.woName || res.routeName;
    $('finMain').textContent = race ? (['', '🥇 ', '🥈 ', '🥉 '][res.place] || '') + res.place + '위' : '🎯 워크아웃 완료';
    $('finSub').textContent = race ? fmtT1(res.time) + (res.place > 1 && T[0].t != null ? '  ·  1위와 +' + gap(res.time - T[0].t) : T[1] && T[1].t != null ? '  ·  2위와 −' + gap(T[1].t - res.time) : '') + (res.ghostBeat ? '  ·  내 최고 기록!' : '') : fmtTime(res.time) + '  ·  평균 ' + res.avgP + ' W';
    $('finBox').classList.remove('hidden'); $('ride').classList.add('fin');
  },
  update(r, ts) {
    r.pShow = r.power <= 0 ? 0 : r.pShow + (r.power - r.pShow) * 0.4;                                  // 화면 숫자는 살짝 부드럽게 (외발 파워미터는 값이 튄다)
    const p = Math.round(r.pShow), z = zoneOf(p, r.ftp), Z = ZONES[z];
    $('hPower').textContent = p; $('hPower').style.color = Z.c;
    $('hZone').style.transform = 'translateX(' + (clamp(p / (r.ftp * 1.5), 0, 1) * 100 - 100).toFixed(1) + '%)'; $('hZone').style.background = Z.c;
    $('hWkg').textContent = (p / r.weight).toFixed(1); $('hZoneName').textContent = Z.name;
    $('hCad').textContent = r.cad ? Math.round(r.cad) : '–'; $('hHr').textContent = r.hr || '–';
    $('hrBox').classList.toggle('hidden', !Sensors.hConn && !Sensors.hRetry);
    $('hAvg').textContent = r.sp.length ? Math.round(r.psum / r.sp.length) : '–';
    { const q = clamp(r.wbal / r.wcap, 0, 1), pc = Math.round(q * 100), bb = $('hBatt'); if (pc !== r.battShown) { r.battShown = pc; bb.style.transform = 'translateX(' + (pc - 100) + '%)'; bb.style.background = q > 0.5 ? '#3ddc84' : q > 0.25 ? '#ffd23f' : '#ff5d5d'; $('hBattPct').textContent = pc + '%'; $('battBox').classList.toggle('low', q <= 0.25); } }
    // 오르막 코치
    const co = $('hCoach'), showCo = r.coachT > 0 && r.started && r.cad > 0;
    co.classList.toggle('hidden', !showCo);
    if (showCo) {
      const d = r.cad - r.coachT, ok = Math.abs(d) <= COACH_BAND;
      co.className = 'coach ' + (ok ? 'ok' : 'adj');
      $('coachTxt').textContent = ok ? '⛰️ 좋아요, 이 회전수 유지' : d > 0 ? '⛰️ 기어 무겁게 ▲' : '⛰️ 기어 가볍게 ▼';
      $('coachSub').textContent = '목표 ' + (r.coachT - COACH_BAND) + '–' + (r.coachT + COACH_BAND) + ' rpm';
    }
    $('hSpeed').textContent = (r.v * 3.6).toFixed(1); $('hDist').textContent = (r.dist / 1000).toFixed(2);
    $('hClimb').textContent = Math.round(r.climbed); $('hTime').textContent = fmtTime(r.t);
    $('hLap').textContent = r.laps > 1 ? Math.min(r.lap, r.laps) + '/' + r.laps + '랩' : (r.laps === 1 ? '남은 ' + Math.max(0, (r.total - r.dist) / 1000).toFixed(1) + ' km' : r.lap + '랩');
    const gr = gradeAt(r.rt, r.dist) * 100, gb = $('gradeBox');
    $('hGrade').textContent = Math.abs(gr) < 0.05 ? '0.0' : (gr > 0 ? '+' : '') + gr.toFixed(1);
    gb.style.background = gr >= 8 ? '#c0262d' : gr >= 5 ? '#d9661f' : gr >= 2 ? '#b98a12' : gr <= -2 ? '#1f6fb5' : 'rgba(10,14,19,.72)';
    { const L = r.rt.len, z = ((r.dist % L) + L) % L, c = climbsOf(r.rt).find(c => z >= c.s - 200 && z < c.e - 20), el = $('hTop'); let tx = '';      // 오르막 안내: 앞에 오르막이 있거나 오르는 중이면 꼭대기까지 남은 거리·높이
      if (c && r.started) { const km = d => d >= 1000 ? (d / 1000).toFixed(1) + ' km' : Math.round(d / 10) * 10 + ' m';
        tx = z < c.s - 10 ? '⛰️ ' + km(c.s - z) + ' 앞 오르막 ' + km(c.e - c.s) + ' · 평균 ' + (c.avg * 100).toFixed(1) + '%' : '⛰️ 정상까지 ' + km(c.e - z) + ' · +' + Math.round(elevAt(r.rt, c.e - 1) - elevAt(r.rt, z)) + ' m'; }
      if (tx !== r.topTx) { r.topTx = tx; el.textContent = tx; el.classList.toggle('hidden', !tx); } }
    $('hDraft').classList.toggle('hidden', r.draft < 0.25);
    if (Sensors.src === 'sim') $('simVal').textContent = Math.round(Sensors.simTarget);

    // 구간
    const s = r.segs.find(x => x.on), sp = $('segPanel');
    sp.classList.toggle('hidden', !s);
    if (s) {
      const el = r.t - s.t0, prog = clamp((r.dist - s.next) / s.d.len, 0, 1);
      $('segName').textContent = (s.d.type === 'kom' ? '⛰️ ' : '⚡ ') + s.d.name; $('segTime').textContent = fmtT1(el); $('segBar').style.width = (prog * 100) + '%';
      let dl = s.pr ? 'PR ' + fmtT1(s.pr.time) : '첫 도전'; const k = s.splits.length;
      if (s.pr && k > 0 && s.pr.splits && s.pr.splits[k - 1] != null) { const d = s.splits[k - 1] - s.pr.splits[k - 1]; dl = 'PR 대비 ' + (d <= 0 ? '−' : '+') + Math.abs(d).toFixed(1) + '초'; $('segDelta').style.color = d <= 0 ? '#3ddc84' : '#ff8a8a'; } else $('segDelta').style.color = '';
      $('segDelta').textContent = dl; $('segLeft').textContent = Math.round((1 - prog) * s.d.len) + ' m';
    }
    // 퀘스트
    { const q = r.q && r.q.cur, qp = $('questPanel');
      if (!q) { if (r.qShown) { r.qShown = false; qp.classList.add('hidden'); qp.parentNode.classList.remove('q-on'); } }
      else { if (!r.qShown) qp.parentNode.classList.add('q-on'); r.qShown = true; const end = q.state === 'end', lead = q.state === 'lead';
        qp.className = 'quest ' + (end ? (q.ok ? 'ok' : 'fail') : lead ? 'lead' : q.good ? 'good' : '');
        $('qName').textContent = end ? (q.ok ? '✅ 퀘스트 성공! +' + q.got + ' XP' : '퀘스트 실패') : q.icon + ' ' + q.name;
        $('qLeft').textContent = end ? (q.ok && r.q.combo >= 2 ? r.q.combo + '연속 🔥' : '') : lead ? Math.ceil(q.lead) + '초 뒤 시작' : q.left;
        $('qText').textContent = q.text; $('qVal').textContent = lead || end ? '' : q.val; $('qBar').style.width = (clamp(q.prog, 0, 1) * 100) + '%'; } }
    // 워크아웃
    if (r.wo) {
      const w = r.wo, st = w.def.steps[Math.min(w.i, w.def.steps.length - 1)], tg = Math.round(st[1] * r.ftp), nx = w.def.steps[w.i + 1];
      $('woStep').textContent = st[2]; $('woTarget').textContent = tg; $('woLeft').textContent = fmtTime(st[0] - w.ts);
      $('woNext').textContent = nx ? '다음: ' + nx[2] + ' ' + Math.round(nx[1] * r.ftp) + ' W' : '마지막 단계';
      const diff = p - tg, ok = Math.abs(diff) <= woTol(tg);
      $('woMark').style.transform = 'translateX(' + clamp(50 + diff / woTol(tg) * 10, 2, 98).toFixed(1) + '%)';      // 초록 띠(가운데 ±10%)의 끝이 곧 허용 폭의 끝
      $('woMark').style.color = ok ? '#3ddc84' : diff < 0 ? '#4aa3ff' : '#ff8a8a';
      const rp = woRpm(st[2]), cadLo = rp && r.cad > 0 && r.cad < rp.lo, cadHi = rp && r.cad > rp.hi;      // 회전수 훈련: 구형 로라에서는 기어로 회전수를 맞춘다
      $('woHint').textContent = cadLo ? '기어 가볍게 · 회전수 ▲' : cadHi ? '기어 무겁게 · 회전수 ▼' : ok ? '좋아요, 유지!' : diff < 0 ? '조금 더 세게 ▲' : '조금 살살 ▼';
      $('woProg').style.width = (w.el / w.total * 100) + '%';
    }
    // 순위표: 줄을 통째로 새로 만들므로 0.5초에 한 번, 바뀌었을 때만
    if (r.mode === 'race' && Math.abs(ts - this.rkAt) > 450) {
      this.rkAt = ts;
      const list = r.bots.map(b => ({ name: b.name, atk: b.atk && b.atk !== 'back', c: b.c, pos: b.pos, wkg: (b.p / r.weight).toFixed(1), fin: b.fin != null }));
      list.push({ name: '나', me: true, c: r.jersey.c, pos: r.dist, wkg: (r.power / r.weight).toFixed(1) });
      list.sort((a, b) => b.pos - a.pos);
      const mi = list.findIndex(x => x.me), from = clamp(mi - 2, 0, Math.max(0, list.length - 5));
      let h = '<div class="rk-h">' + (mi + 1) + ' <small>/ ' + list.length + '위</small></div>'; const atk = Atk.line(r); if (atk) h += '<div class="rk-a' + (atk.on ? ' on' : '') + '">' + esc(atk.tx) + '</div>';
      const gapTx = m => { const s = Math.abs(m) / Math.max(4, r.v); return Math.abs(m) < 1.5 ? '나란히' : (m > 0 ? '앞 ' : '뒤 ') + (Math.abs(m) < 20 ? Math.abs(m).toFixed(0) + ' m' : s >= 60 ? fmtTime(s) : s.toFixed(0) + '초'); };      // 붙어 달릴 때는 미터로(초로는 다 0초가 된다)
      for (let i = from; i < Math.min(list.length, from + 5); i++) {
        const x = list[i];
        h += '<div class="rk' + (x.me ? ' me' : '') + '"><i style="background:' + x.c + '"></i><span class="n">' + (i + 1) + '. ' + esc(x.name) + (x.atk ? ' 🚀' : '') + '</span><span class="g">' + (x.me ? x.wkg + ' W/kg' : x.fin ? '완주' : gapTx(x.pos - r.dist)) + '</span></div>';
      }
      const gp = Game.ghostPos(r.t);
      if (gp != null) { h += '<div class="rk gh"><i style="background:#9fd0ff"></i><span class="n">내 최고 기록</span><span class="g">' + gapTx(gp - r.dist) + '</span></div>'; }
      if (h !== this.rk) { this.rk = h; $('riders').innerHTML = h; }
    }
    Profile.draw(r, r.started ? Game.ghostPos(r.t) : null);
    if (r.ini && !r.started) this.iniPow();
    // 알림
    const t = $('toast');
    if (r.done && !Game.toastQ.length) { /* 완주 알림 유지 */ } else if (ts > Game.toastUntil) {
      const nx = Game.toastQ.shift();
      if (nx) { t.textContent = nx.msg; t.className = 'toast ' + (nx.kind || ''); Game.toastUntil = ts + 2600; }
      else if (Sensors.src === 'ble' && !Sensors.pConn) { t.textContent = Sensors.retrying ? '파워미터 연결이 끊겨 멈췄어요 — 다시 연결 중… (페달을 돌려 깨워 주세요)' : '파워미터 연결이 끊겼어요 — Ⅱ 메뉴의 「파워미터 다시 연결」을 눌러 주세요'; t.className = 'toast'; }
      else if (r.ini && !r.started) t.classList.add('hidden');      // 이름표에 적혀 있다
      else if (!r.started) { t.textContent = '페달을 밟으면 출발해요'; t.className = 'toast'; }
      else if (!r.moving && r.mode !== 'race') { t.textContent = '일시정지 — 페달을 밟으면 계속돼요'; t.className = 'toast'; }
      else t.classList.add('hidden');
    }
  }
};
