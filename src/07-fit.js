/* ===== FIT 파일 내보내기 (Fit) =====
   가민 커넥트·스트라바에 올리는 활동 파일(.fit)을 브라우저에서 직접 만든다. 외부 라이브러리 없음.
   파일 꼴: 머리 14바이트 → 메시지들(정의 한 번 + 데이터) → CRC 2바이트. 숫자는 모두 작은 자리부터(리틀 엔디언).
   메시지 순서: file_id → event(타이머 시작) → record × 초 수 → event(타이머 끝) → lap → session → activity.
   위치(위도·경도)는 넣지 않는다(가상 코스). */
const Fit = {
  EPOCH: 631065600,      // FIT 시각의 기준 1989-12-31 00:00:00 UTC (유닉스 초)
  CRC_T: [0x0000, 0xCC01, 0xD801, 0x1400, 0xF001, 0x3C00, 0x2800, 0xE401, 0xA001, 0x6C00, 0x7800, 0xB401, 0x5000, 0x9C01, 0x8801, 0x4400],
  // 기본형: [형 번호, 바이트 수, 「값 없음」 표시, 넣을 수 있는 가장 큰 값]
  T: { e: [0x00, 1, 0xFF, 0xFE], u8: [0x02, 1, 0xFF, 0xFE], u16: [0x84, 2, 0xFFFF, 0xFFFE], u32: [0x86, 4, 0xFFFFFFFF, 0xFFFFFFFE], z32: [0x8C, 4, 0, 0xFFFFFFFF] },
  // 메시지 틀: g = 메시지 번호, f = [필드 번호, 기본형] (FIT 프로필의 번호 그대로)
  M: {
    file_id: { g: 0, f: [[0, 'e'], [1, 'u16'], [2, 'u16'], [3, 'z32'], [4, 'u32']] },      // type, manufacturer, product, serial_number, time_created
    event: { g: 21, f: [[253, 'u32'], [0, 'e'], [1, 'e'], [3, 'u32'], [4, 'u8']] },      // timestamp, event, event_type, data, event_group
    record: { g: 20, f: [[253, 'u32'], [5, 'u32'], [2, 'u16'], [6, 'u16'], [7, 'u16'], [3, 'u8'], [4, 'u8']] },      // timestamp, distance, altitude, speed, power, heart_rate, cadence
    lap: { g: 19, f: [[254, 'u16'], [253, 'u32'], [0, 'e'], [1, 'e'], [2, 'u32'], [7, 'u32'], [8, 'u32'], [9, 'u32'], [11, 'u16'], [13, 'u16'], [14, 'u16'], [15, 'u8'], [16, 'u8'], [17, 'u8'], [18, 'u8'], [19, 'u16'], [20, 'u16'], [21, 'u16'], [24, 'e'], [25, 'e'], [33, 'u16'], [39, 'e'], [41, 'u32']] },
    session: { g: 18, f: [[254, 'u16'], [253, 'u32'], [0, 'e'], [1, 'e'], [2, 'u32'], [5, 'e'], [6, 'e'], [7, 'u32'], [8, 'u32'], [9, 'u32'], [11, 'u16'], [14, 'u16'], [15, 'u16'], [16, 'u8'], [17, 'u8'], [18, 'u8'], [19, 'u8'], [20, 'u16'], [21, 'u16'], [22, 'u16'], [25, 'u16'], [26, 'u16'], [28, 'e'], [34, 'u16'], [35, 'u16'], [36, 'u16'], [45, 'u16'], [48, 'u32']] },
    activity: { g: 34, f: [[253, 'u32'], [0, 'u32'], [1, 'u16'], [2, 'e'], [3, 'e'], [4, 'e'], [5, 'u32']] }      // timestamp, total_timer_time, num_sessions, type, event, event_type, local_timestamp
  },
  crc(crc, a, from, to) {
    const T = this.CRC_T;
    for (let i = from; i < to; i++) { const b = a[i]; let t = T[crc & 15]; crc = (crc >> 4) & 0x0FFF; crc ^= t ^ T[b & 15]; t = T[crc & 15]; crc = (crc >> 4) & 0x0FFF; crc ^= t ^ T[(b >> 4) & 15]; }
    return crc;
  },
  // 값 하나를 적는다. 없는 값(null·NaN·음수)은 그 형의 「값 없음」 표시로
  put(dv, o, t, v) {
    const k = this.T[t]; v = v == null || !(v >= 0) ? k[2] : Math.min(k[3], Math.round(v));
    if (k[1] === 1) dv.setUint8(o, v); else if (k[1] === 2) dv.setUint16(o, v, true); else dv.setUint32(o, v, true);
    return o + k[1];
  },
  def(dv, o, loc, m) {      // 정의 메시지: 이 번호(loc)로 오는 데이터가 어떤 필드들인지
    dv.setUint8(o, 0x40 | loc); dv.setUint8(o + 1, 0); dv.setUint8(o + 2, 0); dv.setUint16(o + 3, m.g, true); dv.setUint8(o + 5, m.f.length); o += 6;
    for (const f of m.f) { const k = this.T[f[1]]; dv.setUint8(o, f[0]); dv.setUint8(o + 1, k[1]); dv.setUint8(o + 2, k[0]); o += 3; }
    return o;
  },
  msg(dv, o, loc, m, vals) { dv.setUint8(o, loc); o++; for (let i = 0; i < m.f.length; i++) o = this.put(dv, o, m.f[i][1], vals[i]); return o; },
  size(m) { let s = 1; for (const f of m.f) s += this.T[f[1]][1]; return s; },

  // 결과(res, res.track 이 있어야 한다) → FIT 파일 바이트(Uint8Array). 만들 수 없으면 null
  encode(res) {
    const k = res && res.track; if (!k || !k.p || !k.p.length) return null;
    const M = this.M, n = k.p.length, H = k.h || [], C = k.c || [], D = k.d || [], E = k.e || [];
    const t0 = Math.round((k.t0 || (res.date || Date.now()) - n * 1000) / 1000) - this.EPOCH, t1 = n ? Math.max(t0 + n, Math.round(trackAt(k, n - 1) / 1000) - this.EPOCH) : t0;      // 시작·끝 (FIT 시각)
    const sec = res.time > 0 && Math.abs(res.time - n) <= 2 ? res.time : n, dist = D.length ? D[n - 1] : (res.dist || 0);
    // 합계: 기록에서 다시 센다 (평균 회전수·심박은 0 인 초를 뺀 평균 — 결과 화면과 같다)
    let pS = 0, pM = 0, cS = 0, cN = 0, cM = 0, hS = 0, hN = 0, hM = 0, vM = 0;
    for (let i = 0; i < n; i++) {
      const p = k.p[i] || 0, c = C[i] || 0, h = H[i] || 0, v = this.spd(D, i); pS += p; if (p > pM) pM = p;
      if (c > 0) { cS += c; cN++; if (c > cM) cM = c; } if (h > 0) { hS += h; hN++; if (h > hM) hM = h; } if (v > vM) vM = v;
    }
    const kj = res.kj != null ? res.kj : pS / 1000, ms = sec * 1000, dcm = dist * 100, vAvg = sec > 0 ? dist / sec * 1000 : 0;
    const sum = { avgP: pS / n, maxP: pM, avgCad: cN ? cS / cN : null, maxCad: cN ? cM : null, avgHr: hN ? hS / hN : null, maxHr: hN ? hM : null, np: res.np || null, climb: res.climb || 0 };
    const len = 14 + 6 * 6 + 3 * (M.file_id.f.length + M.event.f.length + M.record.f.length + M.lap.f.length + M.session.f.length + M.activity.f.length)
      + this.size(M.file_id) + 2 * this.size(M.event) + n * this.size(M.record) + this.size(M.lap) + this.size(M.session) + this.size(M.activity) + 2;
    const buf = new Uint8Array(len), dv = new DataView(buf.buffer); let o = 14;
    o = this.def(dv, o, 0, M.file_id); o = this.msg(dv, o, 0, M.file_id, [4, 255, 1, 1, t0]);      // 활동 파일, 만든 곳 = development(255)
    o = this.def(dv, o, 1, M.event); o = this.msg(dv, o, 1, M.event, [t0, 0, 0, 0, 0]);      // 타이머 시작
    o = this.def(dv, o, 2, M.record);
    for (let i = 0; i < n; i++)      // 1초에 한 줄. 고도는 (m + 500) × 5, 거리는 cm, 속도는 mm/s
      o = this.msg(dv, o, 2, M.record, [Math.round(trackAt(k, i) / 1000) - this.EPOCH, (D[i] || 0) * 100, ((E[i] || 0) + 100 + 500) * 5, this.spd(D, i) * 1000, k.p[i] || 0, H[i] > 0 ? H[i] : null, C[i] || 0]);
    o = this.msg(dv, o, 1, M.event, [t1, 0, 4, 0, 0]);      // 타이머 끝(stop_all)
    o = this.def(dv, o, 3, M.lap);
    o = this.msg(dv, o, 3, M.lap, [0, t1, 9, 1, t0, ms, ms, dcm, kj, vAvg, vM * 1000, sum.avgHr, sum.maxHr, sum.avgCad, sum.maxCad, sum.avgP, sum.maxP, sum.climb, 7, 2, sum.np, 6, kj * 1000]);
    o = this.def(dv, o, 4, M.session);      // 종목 = 사이클링(2) · 실내 사이클링(6)
    o = this.msg(dv, o, 4, M.session, [0, t1, 8, 1, t0, 2, 6, ms, ms, dcm, kj, vAvg, vM * 1000, sum.avgHr, sum.maxHr, sum.avgCad, sum.maxCad, sum.avgP, sum.maxP, sum.climb, 0, 1, 0, sum.np,
      res.tss != null ? res.tss * 10 : null, res.ifv != null ? res.ifv * 1000 : null, res.ftp || null, kj * 1000]);
    o = this.def(dv, o, 5, M.activity);
    o = this.msg(dv, o, 5, M.activity, [t1, ms, 1, 0, 26, 1, t1 - new Date((t1 + this.EPOCH) * 1000).getTimezoneOffset() * 60]);
    // 머리: 크기 14, 프로토콜 2.0, 프로필 21.94, 데이터 크기, '.FIT', 머리 CRC
    dv.setUint8(0, 14); dv.setUint8(1, 0x20); dv.setUint16(2, 2194, true); dv.setUint32(4, o - 14, true); buf[8] = 0x2E; buf[9] = 0x46; buf[10] = 0x49; buf[11] = 0x54;
    dv.setUint16(12, this.crc(0, buf, 0, 12), true);
    dv.setUint16(o, this.crc(0, buf, 0, o), true);      // 파일 끝 CRC: 머리부터 여기 앞까지 전부
    return buf;
  },
  // i 번째 초의 속도(m/s): 1초 동안 간 거리
  spd(D, i) { const v = i ? D[i] - D[i - 1] : (D[0] || 0); return v > 0 && v < 40 ? v : 0; },
  name(res) { const d = new Date((res.track && res.track.t0) || res.date || Date.now()); return 'indoor-ride-' + dayStr(d).replace(/-/g, '') + '-' + String(d.getHours()).padStart(2, '0') + String(d.getMinutes()).padStart(2, '0') + '.fit'; },
  save(res, btn) {
    const say = t => { if (btn) btn.textContent = t; };
    try {
      const b = this.encode(res); if (!b) return say('FIT 파일을 만들지 못했어요');
      const a = document.createElement('a'); a.href = URL.createObjectURL(new Blob([b], { type: 'application/octet-stream' })); a.download = this.name(res); document.body.appendChild(a); a.click(); a.remove(); setTimeout(() => URL.revokeObjectURL(a.href), 5000);
      say('FIT 저장했어요 ✓');
    } catch (e) { say('FIT 파일을 만들지 못했어요'); }
  },
  // 결과 화면: TCX 버튼 앞에 FIT 버튼을 놓는다 (TCX 와 같은 규칙 — 실제 센서로 타서 저장된 기록에서만)
  addBtn(res) {
    const box = $('sumBody'); if (!box || !res || !res.saved || res.sim || !res.track || (window.claude && typeof window.claude.use === 'function')) return;
    const b = document.createElement('button'); b.className = 'btn ghost'; b.id = 'btnFit'; b.textContent = 'FIT 파일 저장'; b.title = '가민 커넥트·스트라바에 올릴 수 있는 활동 파일'; b.addEventListener('click', () => this.save(res, b));
    const tcx = box.querySelector('[data-act="tcx"]'), rows = box.querySelectorAll('.row.end'), row = tcx ? tcx.parentNode : rows[rows.length - 1]; if (!row) return;
    row.insertBefore(b, tcx || row.firstChild);
  }
};
