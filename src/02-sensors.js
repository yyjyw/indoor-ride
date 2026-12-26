/* ===== 센서: 블루투스 파워미터 · 심박계 · 시뮬레이션 ===== */
const SVC_POWER = 0x1818, CHR_POWER = 0x2A63, SVC_BATT = 0x180F, CHR_BATT = 0x2A19, SVC_HR = 0x180D, CHR_HR = 0x2A37;
const Sensors = {
  src: 'none',            // 'ble' | 'sim' | 'none'
  bleOk: false, bleMsg: '',
  pDev: null, pConn: false, pName: '', pBatt: null, manual: false, retrying: false,
  hDev: null, hConn: false, hName: '',
  raw: 0, cad: 0, hrv: 0, tData: 0, tCrank: 0, tHr: 0, prevCrank: null, pkts: 0,
  simTarget: 150, simAuto: false, simT: 0, err: '',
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

  /* --- 파워미터 --- */
  async connectPower() {
    if (this.pConn) { this.manual = true; if (this.pDev && this.pDev.gatt.connected) this.pDev.gatt.disconnect(); else this._pLost(); return; }
    this.err = '';
    try {
      const dev = await navigator.bluetooth.requestDevice({ filters: [{ services: [SVC_POWER] }, { namePrefix: 'ASSIOMA' }], optionalServices: [SVC_BATT] });
      if (this.pDev) this.pDev.removeEventListener('gattserverdisconnected', this._pLostB);
      this.pDev = dev; this.manual = false;
      this._pLostB = this._pLostB || (() => this._pLost());
      dev.addEventListener('gattserverdisconnected', this._pLostB);
      await this._openPower();
    } catch (e) {
      if (e.name === 'NotFoundError') this.log('기기 선택을 취소했어요.');
      else { this.err = e.name === 'SecurityError' ? '이 화면에서는 블루투스 사용이 막혀 있어요. 크롬에서 https 주소로 직접 열어 주세요.' : '파워미터 연결 실패: ' + e.message + ' — 페달을 돌려 깨우고, Favero 앱이 켜져 있으면 끈 뒤 다시 시도해 주세요.'; this.log('파워미터 연결 실패: ' + e.name + ' – ' + e.message); }
    }
  },
  async _openPower() {
    const server = await this.pDev.gatt.connect();
    const svc = await server.getPrimaryService(SVC_POWER);
    const ch = await svc.getCharacteristic(CHR_POWER);
    ch.addEventListener('characteristicvaluechanged', ev => this._onPower(ev.target.value));
    await ch.startNotifications();
    this.pConn = true; this.src = 'ble'; this.prevCrank = null; this.pkts = 0; this.pName = this.pDev.name || '파워미터';
    this.log('파워미터 연결됨: ' + this.pName);
    try { const b = await (await (await server.getPrimaryService(SVC_BATT)).getCharacteristic(CHR_BATT)).readValue(); this.pBatt = b.getUint8(0); this.onChange(); } catch (e) { }
  },
  async _pLost() {
    this.pConn = false; this.onChange();
    if (this.manual || !this.pDev) { this.log('파워미터 연결을 끊었어요.'); if (this.src === 'ble') this.src = 'none'; return; }
    if (this.retrying) return;
    this.retrying = true; this.log('파워미터 연결이 끊겨 다시 연결합니다.');
    for (let i = 1; i <= 15 && !this.manual; i++) {
      try { await this._openPower(); this.retrying = false; return; }
      catch (e) { await sleep(2000); }
    }
    this.retrying = false; this.log('다시 연결하지 못했어요. 페달을 돌려 깨운 뒤 다시 연결해 주세요.');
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
    if (this.hConn) { if (this.hDev && this.hDev.gatt.connected) this.hDev.gatt.disconnect(); this.hConn = false; this.onChange(); return; }
    try {
      const dev = await navigator.bluetooth.requestDevice({ filters: [{ services: [SVC_HR] }] });
      this.hDev = dev;
      dev.addEventListener('gattserverdisconnected', () => { this.hConn = false; this.onChange(); });
      const ch = await (await (await dev.gatt.connect()).getPrimaryService(SVC_HR)).getCharacteristic(CHR_HR);
      ch.addEventListener('characteristicvaluechanged', ev => { const v = ev.target.value; this.hrv = (v.getUint8(0) & 1) ? v.getUint16(1, true) : v.getUint8(1); this.tHr = Date.now(); });
      await ch.startNotifications();
      this.hConn = true; this.hName = dev.name || '심박계'; this.log('심박계 연결됨: ' + this.hName);
    } catch (e) { if (e.name !== 'NotFoundError') this.log('심박계 연결 실패: ' + e.message); }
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
  power() { if (this.src === 'sim') return this.raw; if (this.src !== 'ble' || Date.now() - this.tData > 3000) return 0; return this.raw * (Store.d.settings.double ? 2 : 1); },
  cadence() { if (this.src === 'sim') return this.cad; return Date.now() - this.tCrank > 2500 ? 0 : this.cad; },
  hr() { return this.hConn && Date.now() - this.tHr < 5000 ? this.hrv : 0; }
};
