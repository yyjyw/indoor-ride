/* ===== 센서: 블루투스 파워미터 · 심박계 · 시뮬레이션 ===== */
const SVC_POWER = 0x1818, CHR_POWER = 0x2A63, SVC_BATT = 0x180F, CHR_BATT = 0x2A19, SVC_HR = 0x180D, CHR_HR = 0x2A37;
const Sensors = {
  src: 'none',            // 'ble' | 'sim' | 'none'
  bleOk: false, bleMsg: '',
  pDev: null, pConn: false, pName: '', pBatt: null, manual: false, retrying: false,
  hDev: null, hConn: false, hName: '', hManual: false, hRetry: false,
  raw: 0, cad: 0, hrv: 0, tData: 0, tCrank: 0, tHr: 0, prevCrank: null, pkts: 0,
  simTarget: 0, simDef: 0, simAuto: false,      // simTarget 0: 출발할 때 내 기준 파워로 정한다
  simT: 0, err: '',
  logs: [], onChange() { },

  log(m) { const t = new Date().toLocaleTimeString('ko-KR', { hour12: false }); this.logs.push(t + '  ' + m); if (this.logs.length > 50) this.logs.shift(); this.onChange(); },

  async checkEnv() {
    if (!window.isSecureContext) { this.bleOk = false; this.bleMsg = '이 방식으로 열면 블루투스를 쓸 수 없어요. https 주소로 열어야 해요. (시뮬레이션은 가능)'; }
    else if (!navigator.bluetooth) { this.bleOk = false; this.bleMsg = '이 브라우저에서는 블루투스 연결이 안 돼요. 크롬(Chrome)으로 열어 주세요. (시뮬레이션은 가능)'; }
    else {
      this.bleOk = true; this.bleMsg = '';
      try { if (navigator.bluetooth.getAvailability && !(await navigator.bluetooth.getAvailability())) { this.bleOk = false; this.bleMsg = '기기의 블루투스가 꺼져 있어요. 켜고 새로고침해 주세요.'; } } catch (e) { }
    }
    this.onChange(); return this.bleOk;
  },

  // 응답이 없는 채로 멈춘 블루투스 요청을 ms 뒤에 포기한다 (안드로이드에서는 연결 요청이 끝없이 기다리는 일이 있다)
  _within(p, ms) { let t; return Promise.race([p, new Promise((_, no) => { t = setTimeout(() => no(new Error('응답이 없어요')), ms); })]).finally(() => clearTimeout(t)); },
  _link(dev, ms) { return this._within(dev.gatt.connect(), ms).catch(e => { try { dev.gatt.disconnect(); } catch (er) { } throw e; }); },
  // 끊긴 센서를 다시 잇는다: 처음 30초는 2초마다, 그 뒤로는 5초마다, 길게는 20분. go() 가 false 면 그만둔다
  async _again(go, open) { const t0 = Date.now(); for (let i = 1; go() && Date.now() - t0 < 12e5; i++) { try { await open(); } catch (e) { } if (go()) await sleep(i <= 15 ? 2000 : 5000); } },      // 이어지자마자 다시 끊긴 경우도 go() 로 알아차린다

  /* --- 파워미터 --- */
  async connectPower() {
    if (this.pConn) { this.manual = true; if (this.pDev && this.pDev.gatt.connected) this.pDev.gatt.disconnect(); else this._pLost(); return; }
    this.err = '';
    try {
      const dev = await navigator.bluetooth.requestDevice({ filters: [{ services: [SVC_POWER] }, { namePrefix: 'ASSIOMA' }], optionalServices: [SVC_BATT] });
      if (this.pDev) { this.pDev.removeEventListener('gattserverdisconnected', this._pLostB); if (this.pDev !== dev) try { this.pDev.gatt.disconnect(); } catch (e) { } }
      this.pDev = dev; this.manual = false; if (this.src === 'sim') this.src = 'none';
      this._pLostB = this._pLostB || (() => this._pLost());
      dev.addEventListener('gattserverdisconnected', this._pLostB);
      try { await this._openPower(); } catch (e) { if (this.pConn) return; this.manual = true; try { dev.gatt.disconnect(); } catch (er) { } throw e; }      // 반쯤 이어진 채로 두면 페달이 다음 검색에 안 나타난다
    } catch (e) {
      if (e.name === 'NotFoundError' && !this.manual) this.log('기기 선택을 취소했어요.');
      else { this.err = e.name === 'SecurityError' ? '이 화면에서는 블루투스 사용이 막혀 있어요. 크롬에서 https 주소로 직접 열어 주세요.' : '파워미터 연결 실패: ' + e.message + ' — 페달을 돌려 깨우고, Favero 앱이 켜져 있으면 끈 뒤 다시 시도해 주세요.'; this.log('파워미터 연결 실패: ' + e.name + ' – ' + e.message); }
    }
  },
  async _openPower() {
    const dev = this.pDev, server = await this._link(dev, 20000);
    const svc = await server.getPrimaryService(SVC_POWER);
    const ch = await svc.getCharacteristic(CHR_POWER);
    if (dev !== this.pDev) throw new Error('다른 기기로 바꿨어요');
    this._pData = this._pData || (ev => this._onPower(ev.target.value));
    if (this.pCh) this.pCh.removeEventListener('characteristicvaluechanged', this._pData);      // 다시 이었을 때 같은 값을 두 번 받지 않게
    this.pCh = ch; ch.addEventListener('characteristicvaluechanged', this._pData);
    await ch.startNotifications();
    this.pConn = true; this.err = ''; this.prevCrank = null; this.pkts = 0; this.pName = dev.name || '파워미터'; if (this.src !== 'sim') this.src = 'ble';      // 다시 잇는 사이에 시뮬레이션으로 바꿨으면 그대로 둔다
    this.log('파워미터 연결됨: ' + this.pName);
    this._batt(server);      // 배터리는 기다리지 않는다(읽는 사이에 끊기면 다시 잇기가 막힌다)
  },
  async _batt(server) { try { const b = await (await (await server.getPrimaryService(SVC_BATT)).getCharacteristic(CHR_BATT)).readValue(); this.pBatt = b.getUint8(0); this.onChange(); } catch (e) { } },
  async _pLost() {
    this.pConn = false; this.raw = 0; this.cad = 0; this.onChange();
    if (this.manual || !this.pDev) { this.log('파워미터 연결을 끊었어요.'); if (this.src === 'ble') this.src = 'none'; this.onChange(); return; }
    if (this.retrying) return;
    this.retrying = true; this.log('파워미터 연결이 끊겨 다시 연결합니다.');
    const dev = this.pDev; await this._again(() => !this.manual && !this.pConn && this.pDev === dev, () => this._openPower());
    this.retrying = false; if (!this.pConn && this.pDev === dev && !this.manual) this.log('다시 연결하지 못했어요. 페달을 돌려 깨운 뒤 다시 연결해 주세요.'); else this.onChange();
  },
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
      if (this.prevCrank && time !== this.prevCrank.time) {
        const dRev = (revs - this.prevCrank.revs) & 0xFFFF, dT = ((time - this.prevCrank.time) & 0xFFFF) / 1024;
        const rpm = dT > 0 ? dRev / dT * 60 : 0;
        if (rpm >= 0 && rpm < 250) { this.cad = rpm; this.tCrank = now; }
      }
      if (!this.prevCrank || time !== this.prevCrank.time) this.prevCrank = { revs, time };
    }
    this.raw = Math.max(0, power); this.tData = now;
  },

  /* --- 심박계 (선택) --- */
  async connectHR() {
    if (this.hConn) { this.hManual = true; if (this.hDev && this.hDev.gatt.connected) this.hDev.gatt.disconnect(); else this._hLost(); return; }
    try {
      const dev = await navigator.bluetooth.requestDevice({ filters: [{ services: [SVC_HR] }] });
      if (this.hDev) { this.hDev.removeEventListener('gattserverdisconnected', this._hLostB); if (this.hDev !== dev) try { this.hDev.gatt.disconnect(); } catch (e) { } }
      this.hDev = dev; this.hManual = false; this._hLostB = this._hLostB || (() => this._hLost());
      dev.addEventListener('gattserverdisconnected', this._hLostB);
      await this._openHR();
    } catch (e) { if (e.name !== 'NotFoundError') this.log('심박계 연결 실패: ' + e.message); }
  },
  async _openHR() {
    const dev = this.hDev, ch = await (await (await this._link(dev, 20000)).getPrimaryService(SVC_HR)).getCharacteristic(CHR_HR);
    if (dev !== this.hDev) throw new Error('다른 기기로 바꿨어요');
    this._hData = this._hData || (ev => this._onHR(ev.target.value));
    if (this.hCh) this.hCh.removeEventListener('characteristicvaluechanged', this._hData);
    this.hCh = ch; ch.addEventListener('characteristicvaluechanged', this._hData);
    await ch.startNotifications();
    this.hConn = true; this.hName = dev.name || '심박계'; this.log('심박계 연결됨: ' + this.hName);
  },
  async _hLost() {
    this.hConn = false; this.hrv = 0; this.onChange();
    if (this.hManual || !this.hDev) { this.log('심박계 연결을 끊었어요.'); return; }
    if (this.hRetry) return;
    this.hRetry = true; this.log('심박계 연결이 끊겨 다시 연결합니다.');
    const dev = this.hDev; await this._again(() => !this.hManual && !this.hConn && this.hDev === dev, () => this._openHR());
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
  power() { if (this.src === 'sim') return this.raw; if (this.src !== 'ble' || Date.now() - this.tData > 3000) return 0; return this.raw * this.k(); },
  cadence() { if (this.src === 'sim') return this.cad; return Date.now() - this.tCrank > 2500 ? 0 : this.cad; },
  hr() { return this.hConn && Date.now() - this.tHr < 5000 ? this.hrv : 0; }
};
