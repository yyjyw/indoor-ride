/* ============================================================
   기기 점검 (Diag) — 실제 태블릿·폰과 파워미터로 처음 탈 때, 무엇이 되고 안 되는지를 글 한 덩이로 모아 복사할 수 있게 한다.
   · 환경: 브라우저, 화면, https, 블루투스·화면 켜 두기·음성, 설치 여부, 그래픽 칩
   · 마지막 주행의 화면 속도: 주행 화면이 떠 있는 동안 1초마다 그린 장수(Game.drawn)를 세어 평균·가장 느릴 때·느린 순간의 비율, 화면 종류와 단계, 화면 주사율(frames)
   · 파워미터: 받은 패킷 수·간격, 최근 패킷의 16진수와 해석 (Sensors.tap 으로 받는다)
   주행 코드에는 손대지 않고 밖에서 지켜보기만 한다. 저장: localStorage 'indoorRide.diag'
   ============================================================ */
const Diag = {
  KEY: 'indoorRide.diag', pk: [], n: 0, tLast: 0, t0: 0, ride: null, frames: 0, looping: false, gpu: null,
  init() {
    Sensors.tap = dv => this.onPkt(dv);
    setInterval(() => this.tick(), 1000);
    const box = $('cardDiag'); if (!box) return;
    box.addEventListener('toggle', () => { if (box.open) this.show(); });
    $('btnDiag').addEventListener('click', () => this.show());
    $('btnDiagCopy').addEventListener('click', () => this.copy());
  },
  onPkt(dv) {
    const now = performance.now(); let hex = ''; for (let i = 0; i < Math.min(dv.byteLength, 20); i++) hex += dv.getUint8(i).toString(16).padStart(2, '0');
    if (!this.n) this.t0 = now; this.n++;
    this.pk.push({ dt: this.tLast ? Math.round(now - this.tLast) : 0, len: dv.byteLength, hex, flags: dv.byteLength >= 2 ? dv.getUint16(0, true) : 0, w: dv.byteLength >= 4 ? dv.getInt16(2, true) : 0 });
    if (this.pk.length > 10) this.pk.shift(); this.tLast = now;
  },
  // 주행 화면이 떠 있고 달리는 중이면 1초마다 프레임 수를 적는다. 주행이 끝나면 요약을 저장한다
  tick() {
    const g = typeof Game !== 'undefined' ? Game.ride : null, on = !!g && g.started && !g.paused && !g.done && !$('ride').classList.contains('hidden') && !document.hidden;
    if (on) {
      if (!this.looping) { this.looping = true; this.frames = -1; this.d0 = Game.drawn; const loop = () => { if (!this.looping) return; this.frames++; requestAnimationFrame(loop); }; requestAnimationFrame(loop); return; }
      const hz = this.frames, f = Game.drawn - this.d0; this.frames = 0; this.d0 = Game.drawn; if (hz < 0) return;
      const mode = R.vid ? '실사 영상' : R.t3 ? '고급 3D' : R.g3 ? '가벼운 3D' : '2D', lv = R.t3 ? R.qH : -1, s = this.ride || (this.ride = { n: 0, sum: 0, min: 999, slow: 0, mode0: mode, lv0: lv, route: g.rt.def.name, tris: 0, calls: 0, b0: Batt.b ? Batt.b.level : null });
      if (s.n++ < 2) return;      // 처음 2초는 준비 중이라 뺀다
      if (Sensors.src === 'ble') {      // 파워미터: 끊긴 횟수와 시간, 이어져 있는데 값이 없던 시간, 회전수가 안 읽힌 시간
        const fresh = Date.now() - Sensors.tData < 3000, m = s.m || (s.m = { n: 0, c0: Sensors.cuts, cut: 0, out: 0, quiet: 0, nocad: 0, hr: 0 }); m.n++;
        m.cut = Sensors.cuts - m.c0; if (!Sensors.pConn) m.out++; else { if (!fresh) m.quiet++; else if (Sensors.raw > 15 && !Sensors.cadence()) m.nocad++; }
        if (Sensors.hr() > 0) m.hr++;
      }
      if (Batt.b) { s.b1 = Batt.b.level; if (Batt.b.charging) s.chg = 1; } if (Batt.slow()) s.eco = 1;
      s.hz = Math.max(s.hz || 0, hz); s.sum += f; if (f < s.min) s.min = f; if (f < 30) s.slow++; s.mode = mode; s.lv = lv;
      if (R.vid && Vid.el[Vid.cur].getVideoPlaybackQuality) { const v = Vid.el[Vid.cur], q = v.getVideoPlaybackQuality(); if (s.vk === v.dataset.k && q.totalVideoFrames >= s.vt) { s.vn = (s.vn || 0) + q.totalVideoFrames - s.vt; s.vd = (s.vd || 0) + q.droppedVideoFrames - s.vp; } s.vk = v.dataset.k; s.vt = q.totalVideoFrames; s.vp = q.droppedVideoFrames; if (v.readyState < 3) s.vw = (s.vw || 0) + 1; }      // 영상: 나온 장수, 버린 장수, 데이터를 기다린 시간
      if (R.t3 && typeof T3 !== 'undefined') { s.tris = Math.max(s.tris, T3.tris || 0); try { s.calls = Math.max(s.calls, T3.rd.info.render.calls || 0); } catch (e) { } }
    } else {
      this.looping = false;
      const s = this.ride; this.ride = null;
      if (s && s.n >= 12) { const m = s.n - 2; try { localStorage.setItem(this.KEY, JSON.stringify({ at: Date.now(), sec: m, fps: Math.round(s.sum / m), hz: s.hz, min: s.min, slow: Math.round(s.slow / m * 100), mode0: s.mode0, mode: s.mode, lv0: s.lv0, lv: s.lv, route: s.route, tris: s.tris, calls: s.calls, m: s.m, b0: s.b0, b1: s.b1, chg: s.chg, eco: s.eco, vn: s.vn, vd: s.vd, vw: s.vw })); } catch (e) { } }
    }
  },
  gpuName() {
    if (this.gpu != null) return this.gpu; let name = '알 수 없음';
    try { const c = document.createElement('canvas'), gl = c.getContext('webgl2') || c.getContext('webgl');
      if (!gl) name = 'WebGL 없음'; else { const x = gl.getExtension('WEBGL_debug_renderer_info'); name = (x ? gl.getParameter(x.UNMASKED_RENDERER_WEBGL) : gl.getParameter(gl.RENDERER)) + (c.getContext('webgl2') ? '' : ' (WebGL1)'); const l = gl.getExtension('WEBGL_lose_context'); if (l) l.loseContext(); } } catch (e) { }
    return this.gpu = String(name);
  },
  yn(v) { return v ? '예' : '아니오'; },
  pktLine(p) {
    const f = p.flags, parts = ['파워 ' + p.w + ' W']; if (f & 0x01) parts.push('좌우 균형 있음'); if (f & 0x04) parts.push('토크 있음'); if (f & 0x10) parts.push('바퀴 회전 있음'); parts.push(f & 0x20 ? '크랭크 회전 있음' : '크랭크 회전 없음(회전수 못 읽음)');
    return '  ' + String(p.dt).padStart(5) + ' ms · ' + p.len + '바이트 · ' + p.hex + ' → flags 0x' + f.toString(16).padStart(4, '0') + ' ' + parts.join(', ');
  },
  report() {
    if (this.ride) this.tick();      // 방금 끝난 주행이면 요약부터 저장한다(1초마다 도는 일이라 아직일 수 있다)
    const S = Store.d.settings, L = [], d = new Date(), p2 = n => String(n).padStart(2, '0');
    L.push('[인도어 라이드 기기 점검] ' + d.getFullYear() + '-' + p2(d.getMonth() + 1) + '-' + p2(d.getDate()) + ' ' + p2(d.getHours()) + ':' + p2(d.getMinutes()));
    L.push('앱 버전: ' + BUILD);
    L.push('브라우저: ' + navigator.userAgent);
    L.push('화면: ' + innerWidth + '×' + innerHeight + ' · 화소 배율 ' + (+(devicePixelRatio || 1).toFixed(2)) + ' · 터치 ' + this.yn(navigator.maxTouchPoints > 0) + (navigator.hardwareConcurrency ? ' · 코어 ' + navigator.hardwareConcurrency : '') + (navigator.deviceMemory ? ' · 메모리 ' + navigator.deviceMemory + ' GB' : ''));
    let voices = []; try { voices = (speechSynthesis.getVoices() || []).filter(v => /^ko/i.test(v.lang)).map(v => v.name); } catch (e) { }
    L.push('보안 연결(https): ' + this.yn(isSecureContext) + ' · 블루투스: ' + (navigator.bluetooth ? '쓸 수 있음(지난번 기기 저절로 잇기 ' + (navigator.bluetooth.getDevices ? '됨' : '안 됨') + ')' : '없음') + ' · 화면 켜 두기: ' + ('wakeLock' in navigator ? '쓸 수 있음' : '없음') + ' · 앱으로 설치해 실행: ' + this.yn(matchMedia('(display-mode: standalone)').matches || matchMedia('(display-mode: fullscreen)').matches) + ' · 오프라인 준비: ' + this.yn(!!(navigator.serviceWorker && navigator.serviceWorker.controller)));
    L.push('그래픽 칩: ' + this.gpuName());
    L.push('한국어 음성: ' + (voices.length ? voices.slice(0, 3).join(', ') + (voices.length > 3 ? ' 외 ' + (voices.length - 3) : '') : '없음(또는 아직 못 읽음 — 한 번 더 눌러 보세요)'));
    L.push('설정: 화면 ' + (S.gfx || '3d') + ' · 화질 ' + ({ best: '선명하게', smooth: '부드럽게', light: '가볍게' }[S.gq] || '자동') + ' · 기억된 단계 ' + (S.t3lv > 3 ? '가벼운 3D' : S.t3lv | 0) + ' · 외발 ×2 ' + this.yn(S.double) + ' · 왼발 비율 ' + (S.legL || 50) + '%(배율 ' + Sensors.k().toFixed(2) + ') · FTP ' + S.ftp + ' W' + (S.ftpSet ? '' : '(어림)'));
    let last = null; try { last = JSON.parse(localStorage.getItem(this.KEY) || 'null'); } catch (e) { }
    if (last && last.sec) { const t = new Date(last.at);
      L.push('마지막 주행의 화면: ' + last.mode0 + (last.lv0 >= 0 ? ' 단계 ' + last.lv0 : '') + (last.mode !== last.mode0 || last.lv !== last.lv0 ? ' → ' + last.mode + (last.lv >= 0 ? ' 단계 ' + last.lv : '') : '') + ' · 평균 초당 ' + last.fps + '장' + (last.hz > 70 ? '(화면은 초당 약 ' + last.hz + '번)' : '') + ' · 가장 느릴 때 ' + last.min + '장 · 초당 30장 아래였던 시간 ' + last.slow + '%' + (last.tris ? ' · 삼각형 ' + Math.round(last.tris / 1000) + '천 · 그리기 ' + last.calls + '번' : '') + ' · ' + last.route + ' ' + Math.floor(last.sec / 60) + '분 ' + (last.sec % 60) + '초 (' + (t.getMonth() + 1) + '/' + t.getDate() + ' ' + p2(t.getHours()) + ':' + p2(t.getMinutes()) + ')');
      if (last.vn) L.push('마지막 주행의 영상: ' + last.vn + '장 가운데 ' + (last.vd || 0) + '장을 건너뜀 · 와이파이를 기다린 시간 ' + (last.vw || 0) + '초');
      if (last.b1 != null) L.push('마지막 주행의 기기 배터리: ' + Math.round(last.b0 * 100) + '% → ' + Math.round(last.b1 * 100) + '%' + (last.chg ? ' (충전하면서)' : '') + (last.eco ? ' · 배터리 아끼기(초당 30장) 켜짐' : ''));
      if (last.m) L.push('마지막 주행의 파워미터: 끊김 ' + last.m.cut + '번' + (last.m.out ? '(모두 ' + last.m.out + '초)' : '') + ' · 이어져 있는데 3초 넘게 값이 없던 시간 ' + last.m.quiet + '초 · 파워는 있는데 회전수가 없던 시간 ' + last.m.nocad + '초 · 심박이 들어온 시간 ' + last.m.hr + '초 / ' + last.m.n + '초');
    } else L.push('마지막 주행의 화면: 아직 없음 (12초 넘게 달리면 생겨요)');
    const h = Store.d.history.find(x => !x.sim); if (h) L.push('마지막 라이드: ' + [h.routeName, { race: '레이스', free: '자유', workout: '워크아웃' }[h.mode], fmtTime(h.time), (h.dist / 1000).toFixed(2) + ' km', '평균 ' + h.avgP + ' W', h.avgCad ? h.avgCad + ' rpm' : '회전수 없음', h.avgHr ? h.avgHr + ' bpm' : '', h.place ? h.place + '위 / ' + h.field : ''].filter(Boolean).join(' · '));
    const src = Sensors.src === 'ble' ? '블루투스 파워미터' : Sensors.src === 'sim' ? '시뮬레이션' : '없음';
    L.push('입력: ' + src + (Sensors.pDev && Sensors.pDev.name ? ' 「' + Sensors.pDev.name + '」' : '') + ' · 지금 ' + Math.round(Sensors.raw || 0) + ' W · ' + Math.round(Sensors.cad || 0) + ' rpm');
    L.push('영점 조정: ' + (Sensors.zero.log || '이번에는 안 함') + (Sensors.zeroAgo() ? ' · 마지막 성공 ' + Sensors.zeroAgo() : ''));
    if (this.n) { const span = (this.tLast - this.t0) / 1000; L.push('파워미터 패킷: ' + this.n + '개' + (span > 2 ? ' · 초당 ' + (this.n / span).toFixed(1) + '개' : '') + ' · 최근 ' + this.pk.length + '개 (앞 패킷과의 간격 · 길이 · 16진수 → 해석)'); for (const p of this.pk) L.push(this.pktLine(p)); }
    else L.push('파워미터 패킷: 아직 받은 것 없음');
    L.push('기록장: ' + (Log.n < 0 ? '쓸 수 없음(지난 라이드는 숫자만 남아요)' : '그래프까지 저장된 라이드 ' + Log.n + '개 / 전체 ' + Store.d.history.length + '개'));
    const logs = (Sensors.logs || []).slice(-8); if (logs.length) { L.push('연결 기록:'); for (const m of logs) L.push('  ' + m); }
    return L.join('\n');
  },
  show() { const el = $('diagTxt'); if (el) el.textContent = this.report(); },
  copy(cb) {
    const txt = this.report(), msg = $('diagMsg'), say = ok => { msg.textContent = ok ? '복사했어요. 채팅에 붙여 넣어 주세요.' : '글을 길게 눌러 직접 복사해 주세요.'; if (cb) cb(ok); }; this.show();
    const no = () => { let ok = false; try { const a = document.createElement('textarea'); a.value = txt; a.style.cssText = 'position:fixed;top:0;opacity:0'; document.body.appendChild(a); a.select(); ok = document.execCommand('copy'); a.remove(); } catch (e) { } say(ok); };
    try { navigator.clipboard.writeText(txt).then(() => say(true), no); } catch (e) { no(); }
  }
};
if (document.readyState === 'loading') document.addEventListener('DOMContentLoaded', () => Diag.init()); else Diag.init();
