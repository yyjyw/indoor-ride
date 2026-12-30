/* ===== 센서: 블루투스 파워미터 · 심박계 · 시뮬레이션 ===== */
const SVC_POWER = 0x1818, CHR_POWER = 0x2A63, CHR_CTRL = 0x2A66, SVC_BATT = 0x180F, CHR_BATT = 0x2A19, SVC_HR = 0x180D, CHR_HR = 0x2A37;
const Sensors = {
  src: 'none',            // 'ble' | 'sim' | 'none'
  bleOk: false, bleMsg: '',
  pDev: null, pConn: false, pName: '', pBatt: null, manual: false, retrying: false,
  hDev: null, hConn: false, hName: '', hManual: false, hRetry: false,
  wait: { p: null, h: null },      // 지난번에 쓴 센서가 신호를 보내기를 기다리는 중(recall)
  raw: 0, cad: 0, hrv: 0, tData: 0, tCrank: 0, tHr: 0, prevCrank: null, pkts: 0, cuts: 0,      // cuts: 저절로 끊긴 횟수
  simTarget: 0, simDef: 0, simAuto: false,      // simTarget 0: 출발할 때 내 기준 파워로 정한다
  simT: 0, err: '', none: false,      // none: 기기 목록에서 고르지 않고 닫았다(대개 목록에 안 나와서) → 확인할 것을 알려 준다
  logs: [], onChange() { },

  log(m) { const t = new Date().toLocaleTimeString('ko-KR', { hour12: false }); this.logs.push(t + '  ' + m); if (this.logs.length > 50) this.logs.shift(); this.onChange(); },

  async checkEnv() {
    if (!window.isSecureContext) { this.bleOk = false; this.bleMsg = '이 방식으로 열면 블루투스를 쓸 수 없어요. https 주소로 열어야 해요. (시뮬레이션은 가능)'; }
    else if (!navigator.bluetooth) { this.bleOk = false; this.bleMsg = '이 브라우저에서는 블루투스 연결이 안 돼요. 크롬(Chrome)으로 열어 주세요. (시뮬레이션은 가능)'; }
    else {
      this.bleOk = true; this.bleMsg = '';
      try { if (navigator.bluetooth.getAvailability && !(await navigator.bluetooth.getAvailability())) { this.bleOk = false; this.bleMsg = '이 기기에 블루투스가 없거나 꺼져 있어요. 있다면 켜 주세요. (시뮬레이션은 가능)'; } } catch (e) { }
      if (!this.watched && navigator.bluetooth.addEventListener) { this.watched = true; navigator.bluetooth.addEventListener('availabilitychanged', () => this.checkEnv()); }      // 블루투스를 켜거나 끄면 바로 다시 본다
    }
    this.onChange(); if (this.bleOk) this.recall(); return this.bleOk;
  },

  /* --- 지난번에 쓴 센서를 저절로 잇는다 ---
     크롬이 「전에 허락한 기기」(getDevices)를 알려 줄 때만 한다(안드로이드 크롬은 버전이나 설정에 따라 없을 수 있다. 없으면 예전처럼 단추로 고른다).
     기기가 신호를 내보내면(페달을 돌리면) 바로 연결한다 */
  async recall() {
    const bt = navigator.bluetooth, S = Store.d.settings; if (!bt || !bt.getDevices || !(S.pId || S.hId)) return;
    let L; try { L = await bt.getDevices(); } catch (e) { return; }
    const p = S.pId && L.find(d => d.id === S.pId), h = S.hId && L.find(d => d.id === S.hId);
    if (p && !this.pDev && !this.wait.p) this._wait('p', p, async () => { this._usePower(p); try { await this._openPower(); } catch (e) { p.removeEventListener('gattserverdisconnected', this._pLostB); if (this.pDev === p) this.pDev = null; try { p.gatt.disconnect(); } catch (er) { } throw e; } });
    if (h && !this.hDev && !this.wait.h) this._wait('h', h, async () => { this._useHR(h); try { await this._openHR(); } catch (e) { h.removeEventListener('gattserverdisconnected', this._hLostB); if (this.hDev === h) this.hDev = null; try { h.gatt.disconnect(); } catch (er) { } throw e; } });
  },
  async _wait(k, dev, open) {
    const w = this.wait[k] = { dev, ac: null }, live = () => this.wait[k] === w; this.log('지난번에 쓴 ' + (dev.name || '센서') + ' 의 신호를 기다립니다.');
    for (let n = 0; live() && n < 500; n++) {
      try {
        if (dev.watchAdvertisements) {
          const ac = w.ac = new AbortController(); let seen = false;
          await new Promise((ok, no) => { dev.addEventListener('advertisementreceived', () => { seen = true; ok(); }, { once: true, signal: ac.signal }); ac.signal.addEventListener('abort', ok); dev.watchAdvertisements({ signal: ac.signal }).catch(no); });
          if (!seen) continue;
          ac.abort(); if (!live()) return;
        }
        await open(); break;
      } catch (e) { if (live()) await sleep(dev.watchAdvertisements ? 3000 : 6000); }
    }
    if (live()) this.wait[k] = null; this.onChange();
  },
  unwait(k) { const w = this.wait[k]; this.wait[k] = null; if (w && w.ac) w.ac.abort(); },
  rewatch() { for (const w of [this.wait.p, this.wait.h]) if (w && w.ac) w.ac.abort(); },      // 화면이 가려지면 크롬이 신호 살피기를 멈춘다 → 돌아왔을 때 다시 시작한다

  // 응답이 없는 채로 멈춘 블루투스 요청을 ms 뒤에 포기한다 (안드로이드에서는 연결 요청이 끝없이 기다리는 일이 있다)
  _within(p, ms) { let t; return Promise.race([p, new Promise((_, no) => { t = setTimeout(() => no(new Error('응답이 없어요')), ms); })]).finally(() => clearTimeout(t)); },
  _link(dev, ms) { return this._within(dev.gatt.connect(), ms).catch(e => { try { dev.gatt.disconnect(); } catch (er) { } throw e; }); },
  // 이어진 뒤의 요청(서비스 찾기·알림 켜기)도 답이 없으면 포기한다. 그대로 기다리면 다시 잇기까지 함께 멈춘다. 끊는 일은 부른 쪽이 한다(직접 연결하다 실패한 것인지, 다시 잇는 중인지에 따라 다르다)
  OPS: 15000,
  _ask(p) { return this._within(p, this.OPS); },
  // 끊긴 센서를 다시 잇는다: 처음 30초는 2초마다, 그 뒤로는 5초마다, 길게는 20분. go() 가 false 면 그만둔다. 반쯤 이어지다 실패하면 끊어 놓고 처음부터 다시 한다
  async _again(dev, go, open) { const t0 = Date.now(); for (let i = 1; go() && Date.now() - t0 < 12e5; i++) { try { await open(); } catch (e) { if (go()) try { dev.gatt.disconnect(); } catch (er) { } } if (go()) await sleep(i <= 15 ? 2000 : 5000); } },      // 이어지자마자 다시 끊긴 경우도 go() 로 알아차린다

  /* --- 파워미터 --- */
  async connectPower() {
    if (this.pConn) { this.manual = true; if (this.pDev && this.pDev.gatt.connected) this.pDev.gatt.disconnect(); else this._pLost(); return; }
    this.err = ''; this.none = false; this.unwait('p'); let dev = null;      // dev 가 없는 채로 끝나면 목록에서 고르지 않은 것
    try {
      dev = await navigator.bluetooth.requestDevice({ filters: [{ services: [SVC_POWER] }, { namePrefix: 'ASSIOMA' }], optionalServices: [SVC_BATT] });
      this._usePower(dev); if (this.src === 'sim') this.src = 'none';
      try { await this._openPower(); } catch (e) { if (this.pConn) return; this.manual = true; try { dev.gatt.disconnect(); } catch (er) { } throw e; }      // 반쯤 이어진 채로 두면 페달이 다음 검색에 안 나타난다
    } catch (e) {
      if (e.name === 'NotFoundError' && !dev) { this.none = true; this.log('기기 선택을 취소했어요.'); this.recall(); }
      else { this.err = e.name === 'SecurityError' ? '이 화면에서는 블루투스 사용이 막혀 있어요. 크롬에서 https 주소로 직접 열어 주세요.' : '파워미터 연결 실패: ' + e.message + ' — 페달을 돌려 깨우고, Favero 앱이 켜져 있으면 끈 뒤 다시 시도해 주세요.'; this.log('파워미터 연결 실패: ' + e.name + ' – ' + e.message); }
    }
  },
  _usePower(dev) {
    this._pLostB = this._pLostB || (() => this._pLost());
    if (this.pDev) { this.pDev.removeEventListener('gattserverdisconnected', this._pLostB); if (this.pDev !== dev) try { this.pDev.gatt.disconnect(); } catch (e) { } }
    this.pDev = dev; this.manual = false; dev.addEventListener('gattserverdisconnected', this._pLostB);
  },
  _keep(k, dev) { const S = Store.d.settings; if (dev.id && S[k] !== dev.id) { S[k] = dev.id; Store.save(); } },      // 다음에 저절로 이을 수 있게 적어 둔다
  async _openPower() {
    const dev = this.pDev, server = await this._link(dev, 20000);
    const ch = await this._ask(server.getPrimaryService(SVC_POWER).then(s => s.getCharacteristic(CHR_POWER)));
    if (dev !== this.pDev) throw new Error('다른 기기로 바꿨어요');
    this._pData = this._pData || (ev => this._onPower(ev.target.value));
    if (this.pCh) this.pCh.removeEventListener('characteristicvaluechanged', this._pData);      // 다시 이었을 때 같은 값을 두 번 받지 않게
    this.pCh = ch; ch.addEventListener('characteristicvaluechanged', this._pData);
    await this._ask(ch.startNotifications());
    this.pConn = true; this.err = ''; this.prevCrank = null; this.pkts = 0; this.pName = dev.name || '파워미터'; if (this.src !== 'sim') this.src = 'ble';      // 다시 잇는 사이에 시뮬레이션으로 바꿨으면 그대로 둔다
    this._keep('pId', dev); this.log('파워미터 연결됨: ' + this.pName);
    this._bp = this._batt(server);      // 배터리는 기다리지 않는다(읽는 사이에 끊기면 다시 잇기가 막힌다)
  },
  async _batt(server) { try { const b = await (await (await server.getPrimaryService(SVC_BATT)).getCharacteristic(CHR_BATT)).readValue(); this.pBatt = b.getUint8(0); this.onChange(); } catch (e) { } },
  async _pLost() {
    this.pConn = false; this.raw = 0; this.cad = 0; this.zero.id++; this.zero.st = this.zero.msg = ''; this.onChange();
    if (this.manual || !this.pDev) { this.log('파워미터 연결을 끊었어요.'); if (this.src === 'ble') this.src = 'none'; this.onChange(); return; }
    if (this.retrying) return;
    this.cuts++; this.retrying = true; this.log('파워미터 연결이 끊겨 다시 연결합니다.');
    const dev = this.pDev; await this._again(dev, () => !this.manual && !this.pConn && this.pDev === dev, () => this._openPower());
    this.retrying = false; if (!this.pConn && this.pDev === dev && !this.manual) this.log('다시 연결하지 못했어요. 페달을 돌려 깨운 뒤 다시 연결해 주세요.'); else this.onChange();
  },
  /* --- 영점 조정 ---
     힘이 하나도 안 걸린 페달이 0 W 를 가리키게 맞춘다. 영점이 틀어진 만큼은 세기와 상관없이 더해지므로 약하게 밟을수록 크게 틀린다.
     표준 명령(제어 지점 0x2A66 에 0x0C = Start Offset Compensation 한 바이트)을 보내면 페달이 스스로 재고
     0x20 0x0C 결과(1 성공, 2 모르는 명령, 3·4 실패) [맞추기 전 값 s16, 0xFFFF 는 없음] 으로 답한다 */
  ZT: 30000, zero: { st: '', msg: '', log: '', id: 0 },      // st: '' | 'run' | 'ok' | 'no'
  async zeroSet() {
    const Z = this.zero, dev = this.pDev; if (!this.pConn || !dev || Z.st === 'run') return;
    const id = ++Z.id, done = (st, msg, log) => { if (Z.id !== id) return; Z.st = st; Z.msg = msg; Z.log = log; this.log('영점 조정: ' + log); };      // 그사이 끊겼으면 아무것도 바꾸지 않는다
    if (this.cadence() > 0) return done('no', '페달이 돌고 있어요. 멈춘 다음 다시 눌러 주세요.', '페달이 도는 중이라 하지 않음');
    const NO = '이 파워미터는 앱에서 영점을 맞출 수 없어요. 가민이나 페달 회사 앱에서 맞춰 주세요.'; let ch = null, on = null; Z.st = 'run'; Z.msg = ''; this.onChange();
    try {
      await this._within(this._bp || Promise.resolve(), 5000).catch(() => { });      // 안드로이드 크롬은 블루투스 요청을 한 번에 하나만 받는다: 배터리 읽기가 끝난 다음에
      ch = await this._ask(dev.gatt.getPrimaryService(SVC_POWER).then(s => s.getCharacteristic(CHR_CTRL)));
      const got = new Promise(ok => { on = ev => { const v = ev.target.value; if (v.byteLength > 2 && v.getUint8(0) === 0x20 && v.getUint8(1) === 0x0C) ok(v); }; }); ch.addEventListener('characteristicvaluechanged', on);
      await this._ask(ch.startNotifications());
      const cmd = new Uint8Array([0x0C]); await this._ask(ch.writeValueWithResponse ? ch.writeValueWithResponse(cmd) : ch.writeValue(cmd));
      const v = await this._within(got, this.ZT), r = v.getUint8(2), was = v.byteLength > 4 ? v.getInt16(3, true) : -1;
      if (r === 1) { if (Z.id === id) { Store.d.settings.zeroAt = Date.now(); Store.save(); } done('ok', '영점을 맞췄어요.', '성공' + (was !== -1 ? '(맞추기 전 값 ' + was + ')' : '')); }
      else done('no', r === 2 ? NO : '영점을 맞추지 못했어요. 페달에 아무것도 닿지 않게 하고 다시 눌러 주세요.', '실패(답 ' + r + ')');
    } catch (e) { done('no', /^(NotFound|NotSupported|Security)Error$/.test(e.name) ? NO : '페달이 답하지 않았어요. 한 바퀴 돌려 깨운 뒤 멈추고 다시 눌러 주세요.', '실패: ' + e.name + ' – ' + e.message); }
    finally { if (ch && on) ch.removeEventListener('characteristicvaluechanged', on); this.onChange(); }
  },
  zeroAgo() { const t = +Store.d.settings.zeroAt; if (!t) return ''; const d = Math.round((new Date().setHours(0, 0, 0, 0) - new Date(t).setHours(0, 0, 0, 0)) / 864e5); return d <= 0 ? '오늘' : d === 1 ? '어제' : d + '일 전'; },
  zeroTxt() { const Z = this.zero, a = this.zeroAgo(); return Z.st === 'run' ? '페달을 건드리지 말고 잠깐 기다려 주세요.' : Z.msg || '타기 전에 한 번, 자전거에서 내려 페달을 가만히 둔 채 누르세요.' + (a ? ' 마지막은 ' + a + '예요.' : ''); },
  _onPower(dv) {
    if (this.tap) { try { this.tap(dv); } catch (e) { } }      // 기기 점검(Diag)이 받은 그대로를 적어 둔다
    if (dv.byteLength < 4) return;
    if (!this.pkts++) this.log('첫 데이터 받음: ' + dv.byteLength + '바이트, flags 0x' + dv.getUint16(0, true).toString(16).padStart(4, '0') + ', ' + dv.getInt16(2, true) + ' W');
    const flags = dv.getUint16(0, true), power = dv.getInt16(2, true);
    let o = 4;
    if (flags & 0x01) o += 1;
    if (flags & 0x04) o += 2;
    if (flags & 0x10) o += 6;
    const now = Date.now();
    if (flags & 0x20 && dv.byteLength >= o + 4) {
      const revs = dv.getUint16(o, true), time = dv.getUint16(o + 2, true);
      if (this.prevCrank && now - this.prevCrank.at > 30000) this.prevCrank = null;      // 시각은 64초마다 0 으로 돌아간다 → 오래 멈췄다 밟으면 처음부터 다시 잰다(안 그러면 회전수가 한 번 튄다)
      if (this.prevCrank && time !== this.prevCrank.time) {
        const dRev = (revs - this.prevCrank.revs) & 0xFFFF, dT = ((time - this.prevCrank.time) & 0xFFFF) / 1024;
        const rpm = dT > 0 ? dRev / dT * 60 : 0;
        if (rpm >= 0 && rpm < 250) { this.cad = dT > 2.5 ? Math.max(rpm, 40) : rpm; this.tCrank = now; }      // 멈췄다 다시 밟은 첫 바퀴: 멈춰 있던 시간까지 나눠 5 rpm 처럼 나오지 않게
      }
      if (!this.prevCrank || time !== this.prevCrank.time) this.prevCrank = { revs, time, at: now };
    }
    this.raw = Math.max(0, power); this.tData = now;
  },

  /* --- 심박계 (선택) --- */
  async connectHR() {
    if (this.hConn) { this.hManual = true; if (this.hDev && this.hDev.gatt.connected) this.hDev.gatt.disconnect(); else this._hLost(); return; }
    this.unwait('h'); let dev = null;
    try {
      dev = await navigator.bluetooth.requestDevice({ filters: [{ services: [SVC_HR] }] });
      this._useHR(dev);
      try { await this._openHR(); } catch (e) { if (this.hConn) return; this.hManual = true; try { dev.gatt.disconnect(); } catch (er) { } throw e; }
    } catch (e) { if (dev) this.log('심박계 연결 실패: ' + e.message); else if (e.name !== 'NotFoundError') this.log('심박계를 찾지 못했어요: ' + e.message); else this.recall(); }
  },
  _useHR(dev) {
    this._hLostB = this._hLostB || (() => this._hLost());
    if (this.hDev) { this.hDev.removeEventListener('gattserverdisconnected', this._hLostB); if (this.hDev !== dev) try { this.hDev.gatt.disconnect(); } catch (e) { } }
    this.hDev = dev; this.hManual = false; dev.addEventListener('gattserverdisconnected', this._hLostB);
  },
  async _openHR() {
    const dev = this.hDev, server = await this._link(dev, 20000), ch = await this._ask(server.getPrimaryService(SVC_HR).then(s => s.getCharacteristic(CHR_HR)));
    if (dev !== this.hDev) throw new Error('다른 기기로 바꿨어요');
    this._hData = this._hData || (ev => this._onHR(ev.target.value));
    if (this.hCh) this.hCh.removeEventListener('characteristicvaluechanged', this._hData);
    this.hCh = ch; ch.addEventListener('characteristicvaluechanged', this._hData);
    await this._ask(ch.startNotifications());
    this.hConn = true; this.hName = dev.name || '심박계'; this._keep('hId', dev); this.log('심박계 연결됨: ' + this.hName);
  },
  async _hLost() {
    this.hConn = false; this.hrv = 0; this.onChange();
    if (this.hManual || !this.hDev) { this.log('심박계 연결을 끊었어요.'); return; }
    if (this.hRetry) return;
    this.hRetry = true; this.log('심박계 연결이 끊겨 다시 연결합니다.');
    const dev = this.hDev; await this._again(dev, () => !this.hManual && !this.hConn && this.hDev === dev, () => this._openHR());
    this.hRetry = false; this.onChange();
  },
  _onHR(v) {
    if (v.byteLength < 2) return; const wide = v.getUint8(0) & 1; if (wide && v.byteLength < 3) return;
    const h = wide ? v.getUint16(1, true) : v.getUint8(1); if (h > 250) return; this.hrv = h; this.tHr = Date.now();      // 피부에서 떨어지면 0 을 보내는 기기가 있다 → 0 은 「심박 없음」
  },

  /* --- 시뮬레이션 --- */
  useSim(on) { if (on) { this.src = 'sim'; } else if (this.src === 'sim') { this.src = this.pConn ? 'ble' : 'none'; this.raw = 0; this.cad = 0; } this.onChange(); },
  update(dt, ctx) {
    if (this.src !== 'sim') return;
    this.simT += dt;
    let target = this.simTarget;
    if (this.simAuto) {
      target = ctx.ftp * (0.80 + clamp(ctx.grade * 100, -4, 9) * 0.03) * (ctx.sprint ? 1.5 : 1);
      if (ctx.woTarget) target = ctx.woTarget;
      this.simTarget = target;
    }
    const noise = 0.035 * Math.sin(this.simT * 1.3) + 0.03 * Math.sin(this.simT * 0.41 + 1) + 0.015 * Math.sin(this.simT * 3.7);
    const want = Math.max(0, target * (1 + noise));
    this.raw += (want - this.raw) * Math.min(1, dt / 1.2);
    let cadWant = target > 5 ? clamp(70 + (target / Math.max(100, ctx.ftp)) * 20 + 3 * Math.sin(this.simT * 0.5), 50, 125) : 0;
    if (this.simAuto && ctx.cadT && cadWant) cadWant = ctx.cadT + 5 * Math.sin(this.simT * 0.37);      // 자동 시뮬레이션은 오르막 코치의 목표 회전수를 따라간다
    this.cad = this.cad > 5 && cadWant ? this.cad + (cadWant - this.cad) * Math.min(1, dt / 2.5) : cadWant;
    this.tData = this.tCrank = Date.now();
  },

  /* --- 현재 값 --- */
  ready() { return this.src === 'sim' || (this.src === 'ble' && this.pConn); },
  // 받은 값 → 전체 파워의 배율. 페달이 이미 두 배한 값을 보내면(기본) 왼발 값은 그 절반이고, 전체 = 왼발 값 ÷ 왼발 비율. 왼발 비율 50% 면 예전의 「×1 / ×2」와 같다
  k() { const S = Store.d.settings; return (S.double ? 1 : 0.5) / ((S.legL || 50) / 100); },
  // 페달을 멈추면 바로 0 이 되게: 페달은 멈춘 뒤에도 마지막 파워를 몇 초 더 보내기도 한다. 크랭크가 한 바퀴 반 돌 시간 동안 새 회전이 없으면 멈춘 것으로 본다
  stall() { const c = this.cad > 20 ? this.cad : 20; return clamp(60000 / c * 1.5 + 200, 1000, 2500); },
  still() { return this.tCrank > 0 && Date.now() - this.tCrank > this.stall(); },
  power() { if (this.src === 'sim') return this.raw; if (this.src !== 'ble' || Date.now() - this.tData > 2000 || this.still()) return 0; return this.raw * this.k(); },
  cadence() { if (this.src === 'sim') return this.cad; return !this.tCrank || this.still() ? 0 : this.cad; },
  hr() { return this.hConn && Date.now() - this.tHr < 5000 ? this.hrv : 0; }
};
