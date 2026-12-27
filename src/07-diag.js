/* ============================================================
   기기 점검 (Diag) — 실제 태블릿·폰과 파워미터로 처음 탈 때, 무엇이 되고 안 되는지를 글 한 덩이로 모아 복사할 수 있게 한다.
   · 환경: 브라우저, 화면, https, 블루투스·화면 켜 두기·음성, 설치 여부, 그래픽 칩
   · 마지막 주행의 화면 속도: 주행 화면이 떠 있는 동안 1초마다 프레임 수를 세어 평균·가장 느릴 때·느린 순간의 비율, 화면 종류와 단계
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
      if (!this.looping) { this.looping = true; this.frames = -1; const loop = () => { if (!this.looping) return; this.frames++; requestAnimationFrame(loop); }; requestAnimationFrame(loop); return; }
      const f = this.frames; this.frames = 0; if (f < 0) return;
      const mode = R.t3 ? '고급 3D' : R.g3 ? '가벼운 3D' : '2D', lv = R.t3 ? R.qH : -1, s = this.ride || (this.ride = { n: 0, sum: 0, min: 999, slow: 0, mode0: mode, lv0: lv, route: g.rt.def.name, tris: 0, calls: 0 });
      if (s.n++ < 2) return;      // 처음 2초는 준비 중이라 뺀다
      s.sum += f; if (f < s.min) s.min = f; if (f < 30) s.slow++; s.mode = mode; s.lv = lv;
      if (R.t3 && typeof T3 !== 'undefined') { s.tris = Math.max(s.tris, T3.tris || 0); try { s.calls = Math.max(s.calls, T3.rd.info.render.calls || 0); } catch (e) { } }
    } else {
      this.looping = false;
      const s = this.ride; this.ride = null;
      if (s && s.n >= 12) { const m = s.n - 2; try { localStorage.setItem(this.KEY, JSON.stringify({ at: Date.now(), sec: m, fps: Math.round(s.sum / m), min: s.min, slow: Math.round(s.slow / m * 100), mode0: s.mode0, mode: s.mode, lv0: s.lv0, lv: s.lv, route: s.route, tris: s.tris, calls: s.calls })); } catch (e) { } }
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
    const S = Store.d.settings, L = [], d = new Date(), p2 = n => String(n).padStart(2, '0');
    L.push('[인도어 라이드 기기 점검] ' + d.getFullYear() + '-' + p2(d.getMonth() + 1) + '-' + p2(d.getDate()) + ' ' + p2(d.getHours()) + ':' + p2(d.getMinutes()));
    L.push('브라우저: ' + navigator.userAgent);
    L.push('화면: ' + innerWidth + '×' + innerHeight + ' · 화소 배율 ' + (+(devicePixelRatio || 1).toFixed(2)) + ' · 터치 ' + this.yn(navigator.maxTouchPoints > 0) + (navigator.hardwareConcurrency ? ' · 코어 ' + navigator.hardwareConcurrency : '') + (navigator.deviceMemory ? ' · 메모리 ' + navigator.deviceMemory + ' GB' : ''));
    let voices = []; try { voices = (speechSynthesis.getVoices() || []).filter(v => /^ko/i.test(v.lang)).map(v => v.name); } catch (e) { }
    L.push('보안 연결(https): ' + this.yn(isSecureContext) + ' · 블루투스: ' + (navigator.bluetooth ? '쓸 수 있음' : '없음') + ' · 화면 켜 두기: ' + ('wakeLock' in navigator ? '쓸 수 있음' : '없음') + ' · 앱으로 설치해 실행: ' + this.yn(matchMedia('(display-mode: standalone)').matches || matchMedia('(display-mode: fullscreen)').matches) + ' · 오프라인 준비: ' + this.yn(!!(navigator.serviceWorker && navigator.serviceWorker.controller)));
    L.push('그래픽 칩: ' + this.gpuName());
    L.push('한국어 음성: ' + (voices.length ? voices.slice(0, 3).join(', ') + (voices.length > 3 ? ' 외 ' + (voices.length - 3) : '') : '없음(또는 아직 못 읽음 — 한 번 더 눌러 보세요)'));
    L.push('설정: 화면 ' + (S.gfx || '3d') + ' · 화질 ' + ({ best: '선명하게', smooth: '부드럽게', light: '가볍게' }[S.gq] || '자동') + ' · 기억된 단계 ' + (S.t3lv | 0) + ' · 외발 ×2 ' + this.yn(S.double) + ' · 왼발 비율 ' + (S.legL || 50) + '%(배율 ' + Sensors.k().toFixed(2) + ') · FTP ' + S.ftp + ' W' + (S.ftpSet ? '' : '(어림)'));
    let last = null; try { last = JSON.parse(localStorage.getItem(this.KEY) || 'null'); } catch (e) { }
    if (last && last.sec) { const t = new Date(last.at);
      L.push('마지막 주행의 화면: ' + last.mode0 + (last.lv0 >= 0 ? ' 단계 ' + last.lv0 : '') + (last.mode !== last.mode0 || last.lv !== last.lv0 ? ' → ' + last.mode + (last.lv >= 0 ? ' 단계 ' + last.lv : '') : '') + ' · 평균 초당 ' + last.fps + '장 · 가장 느릴 때 ' + last.min + '장 · 초당 30장 아래였던 시간 ' + last.slow + '%' + (last.tris ? ' · 삼각형 ' + Math.round(last.tris / 1000) + '천 · 그리기 ' + last.calls + '번' : '') + ' · ' + last.route + ' ' + Math.floor(last.sec / 60) + '분 ' + (last.sec % 60) + '초 (' + (t.getMonth() + 1) + '/' + t.getDate() + ' ' + p2(t.getHours()) + ':' + p2(t.getMinutes()) + ')');
    } else L.push('마지막 주행의 화면: 아직 없음 (12초 넘게 달리면 생겨요)');
    const src = Sensors.src === 'ble' ? '블루투스 파워미터' : Sensors.src === 'sim' ? '시뮬레이션' : '없음';
    L.push('입력: ' + src + (Sensors.pDev && Sensors.pDev.name ? ' 「' + Sensors.pDev.name + '」' : '') + ' · 지금 ' + Math.round(Sensors.raw || 0) + ' W · ' + Math.round(Sensors.cad || 0) + ' rpm');
    if (this.n) { const span = (this.tLast - this.t0) / 1000; L.push('파워미터 패킷: ' + this.n + '개' + (span > 2 ? ' · 초당 ' + (this.n / span).toFixed(1) + '개' : '') + ' · 최근 ' + this.pk.length + '개 (앞 패킷과의 간격 · 길이 · 16진수 → 해석)'); for (const p of this.pk) L.push(this.pktLine(p)); }
    else L.push('파워미터 패킷: 아직 받은 것 없음');
    const logs = (Sensors.logs || []).slice(-8); if (logs.length) { L.push('연결 기록:'); for (const m of logs) L.push('  ' + m); }
    return L.join('\n');
  },
  show() { const el = $('diagTxt'); if (el) el.textContent = this.report(); },
  copy() {
    const txt = this.report(), msg = $('diagMsg'); this.show();
    const ok = () => { msg.textContent = '복사했어요. 채팅에 붙여 넣어 주세요.'; }, no = () => { try { const r = document.createRange(); r.selectNodeContents($('diagTxt')); const s = getSelection(); s.removeAllRanges(); s.addRange(r); msg.textContent = document.execCommand('copy') ? '복사했어요. 채팅에 붙여 넣어 주세요.' : '글을 길게 눌러 직접 복사해 주세요.'; } catch (e) { msg.textContent = '글을 길게 눌러 직접 복사해 주세요.'; } };
    try { navigator.clipboard.writeText(txt).then(ok, no); } catch (e) { no(); }
  }
};
if (document.readyState === 'loading') document.addEventListener('DOMContentLoaded', () => Diag.init()); else Diag.init();
