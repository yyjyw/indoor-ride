/* ===== 길바닥: 코스마다 다른 길 그림(roadTex)과 길 위에 그린 그림(paint: 자전거 표시·남은 거리·응원 글씨·횡단보도), 난간에 두른 현수막(board) ===== */
// base 바탕색, lane [왼쪽 m, 오른쪽 m, 색] 색 포장, mid 가운데선(dash 노란 점선 · two 노란 두 줄), blue 자전거길을 알리는 파란 선, slab 콘크리트 이음매 간격(m), side 길섶(gravel 자갈 · paver 보도블록 · curb 연석),
// drift 떨어진 꽃잎·낙엽 { c 색, n 길 위, e 길섶, r 크기 m }, snow 녹다 만 눈, moss 이끼와 축축한 자리, bike 자전거 그림 간격(m), limit 속도 표시 간격(m), cross 굽이 앞 횡단보도
const T3_ROAD = {
  river: { base: '#6b7078', blue: 1, bike: 170 },
  hangang: { base: '#74706d', lane: [-3.22, 3.22, '#7b5145'], side: 'paver', bike: 130, limit: 900 },
  gyeongju: { base: '#75757a', drift: { c: ['#ffd3e1', '#ffc0d6', '#fff0f5'], n: 700, e: 3200, r: 0.012 }, side: 'paver', bike: 260 },
  namsan: { base: '#62656c', mid: 'two', drift: { c: ['#ffd3e1', '#ffbdd4', '#fff0f5'], n: 1300, e: 5200, r: 0.012 } },
  jeju: { base: '#5c6067', blue: 1, bike: 240 },
  saemangeum: { base: '#8b8c87', slab: 6, mid: 'two' },
  hills: { base: '#7b7b7c', drift: { c: ['#c9642b', '#dd9c30', '#94401f', '#e4b843'], n: 190, e: 950, r: 0.026 } },
  dongbu: { base: '#717273', mid: 'two', drift: { c: ['#c9642b', '#dd9c30', '#94401f', '#b98a3a'], n: 130, e: 700, r: 0.026 } },
  bugak: { base: '#63676a', moss: 1, drift: { c: ['#7d8a3c', '#a5903f', '#6b5a30'], n: 90, e: 520, r: 0.022 } },
  jirisan: { base: '#696c6e', moss: 1, mid: 'two' },
  alpine: { base: '#7a7f87', snow: 1, mid: 'two' },
  night: { base: '#3c4048', side: 'curb', mid: 'two', cross: 1 },
  blossom: { base: '#66696f', drift: { c: ['#ffd3e1', '#ffbdd4', '#fff0f5'], n: 900, e: 4000, r: 0.012 } }, coast: { base: '#5c6067' }, forest: { base: '#65696b', moss: 1 }
};
// 길 위 그림 16칸(4×4): 색은 인스턴스가 정하고 그림에는 칠해진 정도(투명도)만 있다
const T3_PC = { bike: 0, go: 1, up: 2, lets: 3, heart: 4, GO: 5, more: 6, top500: 7, m300: 8, m200: 9, m100: 10, band: 11, cross: 12, slow: 13, limit: 14, name: 15 };
Object.assign(T3, {
  roadStyle(rt) { return T3_ROAD[rt.id] || T3_ROAD[rt.def.theme] || {}; },
  // 길 그림 (가로 8.84 m: 갓길 포함, 세로 24 m 마다 되풀이). 덧씌운 자리·바퀴 자국·얼룩·잔금·타르로 메운 줄·닳은 차선. 점은 실제 길에서 둥글게 그린다(가로·세로 1 m 의 점 수가 다르다)
  roadTex(th) {
    const K = this.roadStyle(this.rt), S = 1024, H = this.mobile ? 1024 : 2048, c = document.createElement('canvas'); c.width = S; c.height = H; const g = c.getContext('2d', T3_RD), r = rng(3), X = m => (m + 4.42) / 8.84 * S, M = S / 8.84, V = H / 24;
    const base = K.base || mixHex(th.road[0], '#8a8d92', th.night ? 0.05 : 0.2), on = K.lane ? K.lane[2] : base; g.fillStyle = base; g.fillRect(0, 0, S, H); const ph = this.photo; if (ph) this.roadBase(g, S, H, K, X);
    if (K.lane && !ph) { g.fillStyle = on; g.fillRect(X(K.lane[0]), 0, X(K.lane[1]) - X(K.lane[0]), H); }
    const wrapY = f => { f(0); f(-H); f(H); }, tone = (a0, a1) => (r() < 0.5 ? 'rgba(255,255,255,' : 'rgba(0,0,0,') + (a0 + r() * a1) + ')', dot = (x, y, m) => { g.beginPath(); g.ellipse(x, y, Math.max(0.6, m * M), Math.max(0.6, m * V), 0, 0, 6.3); g.fill(); };
    if (K.slab) for (let k = 0; k < 24 / K.slab; k++) for (const s of [0, 1]) { g.fillStyle = tone(0, 0.055); g.fillRect(X(s ? 0 : -3.72), k * K.slab * V, X(3.72) - X(0), K.slab * V); }      // 콘크리트 판마다 조금씩 다른 밝기
    for (let i = 0; i < (ph ? 0 : K.slab ? 2 : 5); i++) { const x = X(-3.3 + r() * 4.6), y = r() * H, w = (1.2 + r() * 2.2) * M, h = (2 + r() * 6) * V, dk = r() < 0.6; g.fillStyle = dk ? 'rgba(0,0,0,' + (0.03 + r() * 0.04) + ')' : 'rgba(255,255,255,' + (0.015 + r() * 0.025) + ')';      // 덧씌운 자리
      wrapY(o => { g.fillRect(x, y + o, w, h); if (dk && i < 2) { g.strokeStyle = 'rgba(0,0,0,.12)'; g.lineWidth = 1.5; g.strokeRect(x, y + o, w, h); } }); }
    if (!ph) for (const m of [-2.45, -0.95, 0.95, 2.45]) { const x0 = X(m - 0.38), x1 = X(m + 0.38), gr = g.createLinearGradient(x0, 0, x1, 0); gr.addColorStop(0, 'rgba(255,255,255,0)'); gr.addColorStop(0.5, 'rgba(255,255,255,' + (th.night ? 0.03 : 0.055) + ')'); gr.addColorStop(1, 'rgba(255,255,255,0)'); g.fillStyle = gr; g.fillRect(x0, 0, x1 - x0, H); }   // 바퀴가 지나는 자리
    for (let i = 0; i < (ph ? 8 : 30); i++) { const x = X(-3.4 + r() * 6.8), y = r() * H, rx = (0.2 + r() * 0.8) * M, ry = (0.5 + r() * 2.2) * V, k = r() < 0.55 ? '0,0,0' : '255,255,255', al = 0.03 + r() * 0.05;      // 빛바랜 자리와 때 탄 자리
      wrapY(o => { g.save(); g.translate(x, y + o); g.scale(rx, ry); const gr = g.createRadialGradient(0, 0, 0, 0, 0, 1); gr.addColorStop(0, 'rgba(' + k + ',' + al + ')'); gr.addColorStop(1, 'rgba(' + k + ',0)'); g.fillStyle = gr; g.fillRect(-1, -1, 2, 2); g.restore(); }); }
    if (K.moss) for (let i = 0; i < 9; i++) { const x = X((r() < 0.5 ? -1 : 1) * (1.6 + r() * 1.9)), y = r() * H, rx = (0.3 + r() * 0.7) * M, ry = (1 + r() * 2.6) * V;      // 숲 그늘의 축축한 자리
      wrapY(o => { g.save(); g.translate(x, y + o); g.scale(rx, ry); const gr = g.createRadialGradient(0, 0, 0, 0, 0, 1); gr.addColorStop(0, 'rgba(18,24,26,.2)'); gr.addColorStop(0.7, 'rgba(18,24,26,.13)'); gr.addColorStop(1, 'rgba(18,24,26,0)'); g.fillStyle = gr; g.fillRect(-1, -1, 2, 2); g.restore(); }); }
    for (let i = 0; i < (ph ? 0 : 9000); i++) { g.fillStyle = tone(0.03, 0.09); dot(r() * S, r() * H, 0.006 + r() * 0.014); }      // 굵은 골재(잔 알갱이는 stoneTex 가 맡는다)
    for (let i = 0; i < (ph ? 0 : K.lane ? 7 : 18); i++) { g.strokeStyle = 'rgba(0,0,0,' + (0.08 + r() * 0.12) + ')'; g.lineWidth = 0.8 + r() * 1.1; let x = -3.2 + r() * 6.4, y = r() * 24, dx = (r() - 0.5) * 0.09; const n = 12 + Math.floor(r() * 22); g.beginPath(); g.moveTo(X(x), y * V); for (let k = 0; k < n; k++) { dx += (r() - 0.5) * 0.05; x += dx * 0.6 + (r() - 0.5) * 0.05; y += 0.03 + r() * 0.09; g.lineTo(X(x), y * V); } g.stroke(); }   // 잔금
    // 타르로 메운 금: 길 전체로 이어지면 검은 줄이 끝없이 따라와 어색하다 → 4~9 m 짜리 몇 개만, 끝은 가늘게, 가끔 가지를 친다
    g.lineCap = 'round';
    for (let i = 0; i < (ph ? 0 : K.lane ? 1 : K.slab ? 2 : 4); i++) {
      const q = rng(41 + i * 7), x = X([-2.5, 1.9, -1.35, 2.75][i] + (q() - 0.5) * 0.5), y0 = (i * 0.27 + q() * 0.1) * H, L = (0.17 + q() * 0.2) * H, al = 0.13 + q() * 0.1, w = 1.6 + q() * 1.4, dr = (q() - 0.5) * 60, ph = q() * 6.3, n = 22, v = H / 1024;
      const at = t => x + dr * t + Math.sin(t * 5 + ph) * 9 + Math.sin(t * 17 + ph * 2) * 3;
      wrapY(o => { for (let k = 0; k < n; k++) { const t = k / n, t1 = (k + 1) / n; g.strokeStyle = 'rgba(12,12,14,' + al + ')'; g.lineWidth = w * Math.min(1, 0.35 + Math.min(t, 1 - t) * 5); g.beginPath(); g.moveTo(at(t), y0 + o + t * L); g.lineTo(at(t1), y0 + o + t1 * L); g.stroke(); }
        if (i % 2) { const t = 0.45, bx = at(t), by = y0 + o + t * L; g.lineWidth = w * 0.6; g.beginPath(); g.moveTo(bx, by); g.quadraticCurveTo(bx + 24, by + 22 * v, bx + 34, by + 74 * v); g.stroke(); } });
    }
    if (K.slab) {      // 콘크리트 이음매: 검게 메운 가로 금(6 m 마다)과 가운데 세로 금
      for (let k = 0; k < 24 / K.slab; k++) { const y = (k + 0.02) * K.slab * V; g.fillStyle = 'rgba(255,255,255,.10)'; g.fillRect(X(-3.72), y - 0.05 * V, X(3.72) - X(-3.72), 0.1 * V); g.strokeStyle = 'rgba(20,21,24,.62)'; g.lineWidth = Math.max(1.6, 0.024 * V); g.beginPath(); g.moveTo(X(-3.72), y); for (let q = 1; q <= 24; q++) g.lineTo(X(-3.72 + 7.44 * q / 24), y + (r() - 0.5) * 1.6); g.stroke(); }
      g.strokeStyle = 'rgba(20,21,24,.4)'; g.lineWidth = 2; g.beginPath(); g.moveTo(X(0), 0); g.lineTo(X(0), H); g.stroke(); }
    const gc = th.night || !this.tc ? null : '#' + this.tc.grass.clone().lerp(this.tc.dry, 0.45).multiplyScalar(0.62).getHexString(), side = K.side || 'gravel';
    if (!ph || side !== 'gravel') for (const sd of [-1, 1]) {      // 길섶. 바깥 끝은 풀이 들쭉날쭉 파고든다
      const x0 = X(sd < 0 ? -4.42 : 3.72), w = X(-3.72) - X(-4.42), e = sd < 0 ? x0 + w : x0; g.save(); g.beginPath(); g.rect(x0, 0, w, H); g.clip();
      if (side === 'gravel') { g.fillStyle = th.shoulder[0]; g.fillRect(x0, 0, w, H); for (let i = 0; i < 2600; i++) { g.fillStyle = tone(0.05, 0.13); dot(x0 + r() * w, r() * H, 0.008 + r() * 0.018); } }
      else if (side === 'paver') {      // 보도블록: 20×10 cm 벽돌을 어긋나게, 길 쪽에는 경계석
        g.fillStyle = '#6f6a62'; g.fillRect(x0, 0, w, H); const bw = 0.2 * M, bh = 0.1 * V, n = Math.round(H / bh), hh = H / n; for (let y = 0; y < n; y++) for (let x = -1; x < 4; x++) { const v = 0.86 + r() * 0.26; g.fillStyle = 'rgb(' + Math.round(158 * v) + ',' + Math.round(146 * v) + ',' + Math.round(132 * v) + ')'; g.fillRect(x0 + (x + (y % 2) / 2) * bw + 1, y * hh + 0.8, bw - 2, hh - 1.6); }
        const cx = sd < 0 ? e - 0.13 * M : e; for (let y = 0; y < 24; y++) { const v = 176 + Math.floor(r() * 20); g.fillStyle = 'rgb(' + v + ',' + v + ',' + (v - 5) + ')'; g.fillRect(cx, y * V + 1, 0.13 * M, V - 2); } }
      else {      // 연석: 빗물받이 콘크리트 + 1 m 짜리 화강석
        g.fillStyle = '#7f828a'; g.fillRect(x0, 0, w, H); for (let i = 0; i < 700; i++) { g.fillStyle = tone(0.03, 0.08); dot(x0 + r() * w, r() * H, 0.008 + r() * 0.016); }
        const cx = sd < 0 ? e - 0.52 * M : e + 0.32 * M; g.fillStyle = 'rgba(0,0,0,.4)'; g.fillRect(cx - 2, 0, 0.2 * M + 4, H); for (let y = 0; y < 24; y++) { const v = 172 + Math.floor(r() * 26); g.fillStyle = 'rgb(' + v + ',' + v + ',' + (v + 4) + ')'; g.fillRect(cx, y * V + 1, 0.2 * M, V - 2); } }
      if (gc && side !== 'curb') { g.fillStyle = gc; for (let i = 0; i < (side === 'gravel' ? 700 : 260); i++) { const t = r() * r() * r() * (side === 'gravel' ? 1 : 0.4); g.globalAlpha = 0.2 + 0.4 * (1 - t) * r(); dot(X(sd * (4.42 - t * 0.55)), (0.004 + r() * 0.992) * H, 0.02 + r() * 0.05); } g.globalAlpha = 1; }
      g.restore();
      const gr = g.createLinearGradient(e - 10, 0, e + 10, 0); gr.addColorStop(0, 'rgba(0,0,0,0)'); gr.addColorStop(0.5, 'rgba(0,0,0,.22)'); gr.addColorStop(1, 'rgba(0,0,0,0)'); g.fillStyle = gr; g.fillRect(e - 10, 0, 20, H);      // 포장 끝의 어두운 턱
      if (K.moss) for (let i = 0; i < 420; i++) { const t = r() * r(); g.fillStyle = 'rgba(' + (52 + Math.floor(r() * 30)) + ',' + (74 + Math.floor(r() * 30)) + ',38,' + (0.12 + r() * 0.3) + ')'; dot(X(sd * (3.8 - t * 0.5)), r() * H, 0.012 + r() * 0.045); }
    }
    if (!ph) { g.fillStyle = th.line; g.fillRect(X(-3.4), 0, X(-3.22) - X(-3.4), H); g.fillRect(X(3.22), 0, X(3.4) - X(3.22), H);
    const mid = K.mid === 'two' ? [[-0.16, -0.05, 0, H], [0.05, 0.16, 0, H]] : [[-0.075, 0.075, 0, H * 4 / 24], [-0.075, 0.075, H / 2, H * 4 / 24]]; g.fillStyle = th.center; for (const [a, b, y, h] of mid) g.fillRect(X(a), y, X(b) - X(a), h);
    if (K.blue) { g.fillStyle = '#2f7fd8'; g.fillRect(X(2.94), 0, 0.12 * M, H); }      // 자전거길 파란 선(오른쪽 흰 선 안쪽)
    g.fillStyle = on; for (let i = 0; i < 1900; i++) { const q = r(), x = q < 0.3 ? X(-3.4) + r() * (X(-3.22) - X(-3.4)) : q < 0.6 ? X(3.22) + r() * (X(3.4) - X(3.22)) : q < 0.72 && K.blue ? X(2.94) + r() * 0.12 * M : X(-0.17) + r() * (X(0.17) - X(-0.17)), y = r() * H; g.globalAlpha = 0.2 + r() * 0.45; if (i % 9) dot(x, y, 0.005 + r() * r() * 0.022); else g.fillRect(x, y, 1, (0.08 + r() * 0.3) * V); }      // 닳아서 까진 차선
    }
    g.globalAlpha = 1;
    if (K.drift) { const D = K.drift, bit = (x, y) => { g.fillStyle = D.c[Math.floor(r() * D.c.length)]; g.globalAlpha = (0.6 + r() * 0.4) * (ph ? 0.85 : 1); g.beginPath(); g.ellipse(X(x), y, Math.max(0.7, D.r * (0.55 + r() * 0.75) * M), Math.max(0.7, D.r * (0.55 + r() * 0.75) * V), 0, 0, 6.3); g.fill(); };      // 떨어진 꽃잎·낙엽: 바퀴가 지나는 자리에는 드물고 길 가장자리에 몰린다
      for (let i = 0; i < D.n; i++) { const x = -3.4 + r() * 6.8, tr = Math.min(Math.abs(Math.abs(x) - 0.95), Math.abs(Math.abs(x) - 2.45)); if (tr < 0.4 && r() < 0.65) continue; bit(x, r() * H); }
      for (let i = 0; i < D.e; i++) { const t = r() * r(), y = r() * H, w = 0.75 + 0.45 * Math.sin(y / H * 6.283 * 3 + (i & 1) * 2); bit((i & 1 ? 1 : -1) * (4.4 - t * 1.7 * w), y); } g.globalAlpha = 1; }
    if (K.snow) for (let i = 0; i < 1500; i++) { const t = r() * r() * r(); g.fillStyle = 'rgba(244,248,252,' + (0.25 + r() * 0.6) + ')'; dot(X((i & 1 ? 1 : -1) * (4.42 - t * 0.8)), r() * H, 0.008 + r() * 0.03); }
    const t = new THREE.CanvasTexture(c); t.colorSpace = THREE.SRGBColorSpace; t.wrapT = THREE.RepeatWrapping; t.anisotropy = Math.min(this.mobile || this.lite ? 4 : 8, this.rd.capabilities.getMaxAnisotropy());
    if (this.matR.map) this.matR.map.dispose(); this.matR.map = t; this.matR.needsUpdate = true; this.gvU.value = side === 'gravel' ? 1 : 0;
  },
  // 길 위 그림 묶음
  paintTex(nick) {
    const S = this.mobile ? 512 : 1024, c = document.createElement('canvas'); c.width = c.height = S; const g = c.getContext('2d', T3_RD), r = rng(19), F = '"Malgun Gothic", "Apple SD Gothic Neo", "Noto Sans KR", "Noto Sans CJK KR", sans-serif'; g.scale(S / 1024, S / 1024); g.lineCap = g.lineJoin = 'round'; g.textAlign = 'center'; g.textBaseline = 'middle'; g.fillStyle = g.strokeStyle = '#fff';
    const cell = (i, f, wear) => { g.save(); g.translate((i % 4) * 256, (i >> 2) * 256); g.beginPath(); g.rect(6, 6, 244, 244); g.clip(); f(); g.globalCompositeOperation = 'destination-out';
      for (let k = 0; k < 420 * wear; k++) { g.globalAlpha = 0.25 + r() * 0.6; g.beginPath(); g.arc(r() * 256, r() * 256, 0.6 + r() * r() * 3.4, 0, 6.3); g.fill(); } for (let k = 0; k < 26 * wear; k++) { g.globalAlpha = 0.15 + r() * 0.35; g.fillRect(r() * 256, r() * 256, 1 + r() * 2, 20 + r() * 70); } g.restore(); };      // 닳아서 까진 자리
    const text = (lines, hand) => { const n = lines.length; lines.forEach((s, i) => { let px = n > 1 ? 118 : 190; g.font = '800 ' + px + 'px ' + F; px = Math.min(px, px * 226 / g.measureText(s).width); g.font = '800 ' + px + 'px ' + F; const y = 256 * (i + 0.5) / n + (n > 1 ? (i ? -8 : 8) : 0), k = n > 1 ? 1 : Math.min(2.2, 190 / px); g.save(); g.translate(128, y); g.scale(1, k); if (hand) { g.rotate((r() - 0.5) * 0.12); g.lineWidth = 5; for (let q = 0; q < 3; q++) g.strokeText(s, (r() - 0.5) * 5, (r() - 0.5) * 5); } g.fillText(s, 0, 0); g.restore(); }); };
    cell(T3_PC.bike, () => { g.lineWidth = 11; for (const x of [70, 186]) { g.beginPath(); g.arc(x, 190, 40, 0, 6.3); g.stroke(); } g.beginPath(); g.moveTo(70, 190); g.lineTo(108, 124); g.lineTo(164, 124); g.lineTo(124, 190); g.lineTo(70, 190); g.moveTo(108, 124); g.lineTo(124, 190); g.moveTo(186, 190); g.lineTo(160, 104); g.lineTo(184, 100); g.moveTo(92, 112); g.lineTo(120, 112); g.stroke();
      g.beginPath(); g.moveTo(128, 10); g.lineTo(162, 46); g.lineTo(139, 46); g.lineTo(139, 82); g.lineTo(117, 82); g.lineTo(117, 46); g.lineTo(94, 46); g.fill(); }, 1);
    cell(T3_PC.go, () => text(['화이팅!'], 1), 0.8); cell(T3_PC.up, () => text(['힘내!'], 1), 0.8); cell(T3_PC.lets, () => text(['가자!'], 1), 0.8); cell(T3_PC.GO, () => text(['GO!'], 1), 0.8); cell(T3_PC.more, () => text(['조금만', '더!'], 1), 0.7);
    cell(T3_PC.heart, () => { g.beginPath(); g.moveTo(128, 224); g.bezierCurveTo(20, 140, 24, 40, 84, 40); g.bezierCurveTo(112, 40, 124, 62, 128, 80); g.bezierCurveTo(132, 62, 144, 40, 172, 40); g.bezierCurveTo(232, 40, 236, 140, 128, 224); g.fill(); }, 0.8);
    cell(T3_PC.top500, () => text(['정상', '500 m'], 0), 1); cell(T3_PC.m300, () => text(['300'], 0), 1); cell(T3_PC.m200, () => text(['200'], 0), 1); cell(T3_PC.m100, () => text(['100'], 0), 1); cell(T3_PC.slow, () => text(['천천히'], 0), 1);
    cell(T3_PC.band, () => { for (let k = 0; k < 5; k++) g.fillRect(6, 14 + k * 50, 244, 27); }, 1.6); cell(T3_PC.cross, () => { for (let k = 0; k < 7; k++) g.fillRect(12 + k * 34.6, 8, 19, 240); }, 1.6);
    cell(T3_PC.limit, () => { g.lineWidth = 22; g.beginPath(); g.arc(128, 128, 104, 0, 6.3); g.stroke(); g.font = '800 128px ' + F; g.fillText('20', 128, 136); }, 1);
    cell(T3_PC.name, () => text(nick ? [nick, '화이팅!'] : ['할 수', '있다!'], 1), 0.7);
    const t = new THREE.CanvasTexture(c); t.anisotropy = Math.min(8, this.rd.capabilities.getMaxAnisotropy()); return t;
  },
  // 내 자리(길 오른쪽 1.7 m)에 그리면 내 몸에 가려 안 보인다 → 가운데와 왼쪽에 둔다. 글씨는 낮은 눈높이에서 제 모양으로 보이게 길을 따라 길게 늘인다
  // 어디에 무엇을 그릴지: [칸 번호 i, 그림 k, 옆자리 om, 폭 w, 길이 l, 색, 비뚤어진 정도]
  paintList(rt) {
    const L = [], K = this.roadStyle(rt), n = rt.n, len = rt.len, r = rng(this.seed + 5), no = [[0, 14]], put = (m, k, om, w, l, c, yw) => { m = ((m % len) + len) % len; for (const [a, d] of no) if (Math.abs(m - a) < d || Math.abs(m - a) > len - d) return; L.push({ i: Math.round(m / SEG) % n, k, om, w, l, c: new THREE.Color(c || '#ffffff'), yw: yw || 0 }); };
    const T = rt.def.timed || []; for (const s of T) no.push([s.start, 12], [(s.start + s.len) % len, 12]);
    for (const [k, d] of [[T3_PC.m300, 300], [T3_PC.m200, 200], [T3_PC.m100, 100]]) { put(len - d, k, -1.6, 2.7, 5.2); for (const s of T) if (s.type === 'sprint' && s.len > d + 60) put(s.start + s.len - d, k, -1.6, 2.7, 5.2, '#9ff0bd'); }      // 결승선·스프린트까지 남은 거리
    const cols = ['#ffffff', '#ffffff', '#ffe04a', '#ffffff', '#ff9cb8', '#8fd3ff'], words = [T3_PC.go, T3_PC.up, T3_PC.lets, T3_PC.GO, T3_PC.heart, T3_PC.go, T3_PC.name, T3_PC.more];
    for (const s of T) if (s.type === 'kom') {      // 오르막의 응원 글씨: 정상이 가까울수록 촘촘하다
      let m = s.start + 70 + r() * 50, q = Math.floor(r() * 8); const end = s.start + s.len;
      while (m < end - 16) { const left = end - m, k = words[q++ % 8], c = cols[Math.floor(r() * cols.length)]; if (s.len > 900 && Math.abs(left - 500) < 12) { m += 14; continue; } const ht = k === T3_PC.heart, w = ht ? 1.8 : 2.3 + r() * 0.7; if (k !== T3_PC.more || left < 700) put(m, k, (r() - 0.6) * 3.2, w, w * (ht ? 2.2 : k === T3_PC.more || k === T3_PC.name ? 2.5 : 1.9 + r() * 0.3), c, (r() - 0.5) * 0.2); m += left < 400 ? 13 + r() * 16 : left < 1200 ? 30 + r() * 50 : 60 + r() * 120; }
      if (s.len > 900) put(end - 500, T3_PC.top500, -1.4, 2.9, 6.6, '#ffe04a'); }
    if (K.bike) for (let m = 60; m < len - 40; m += K.bike) put(m, T3_PC.bike, 0.86, 1.2, 3.1);
    if (K.limit) for (let m = 330; m < len - 60; m += K.limit) put(m, T3_PC.limit, 0.95, 1.4, 3.8);
    let last = -1e9; for (let i = 0; i < n; i++) { const m = i * SEG, a = Math.abs(rt.curve[i]), b = Math.abs(rt.curve[(i + n - 1) % n]);      // 굽이 앞: 도심은 횡단보도, 가파른 내리막은 미끄럼 방지 포장과 「천천히」
      if (K.cross && a >= 0.003 && b < 0.003 && m - last > 60) { last = m; put(m - 10, T3_PC.cross, 0, 6.2, 3.6); }
      else if (!K.cross && !K.lane && rt.grade[i] < -0.042 && a >= 0.0016 && b < 0.0016 && m - last > 260) { last = m; for (const d of [16, 25]) put(m - d, T3_PC.band, 0, 6.3, 6.2, '#74463c'); put(m - 42, T3_PC.slow, -1.4, 2.4, 4.8); } }
    return L;
  },
  paintInit() {
    const g = new THREE.PlaneGeometry(1, 1); g.rotateX(-Math.PI / 2); const N = 64, m = new THREE.MeshLambertMaterial({ map: this.pnT = this.paintTex(this.pnN = ''), transparent: true, depthWrite: false, polygonOffset: true, polygonOffsetFactor: -2, polygonOffsetUnits: -2 });
    m.customProgramCacheKey = () => 't3paint' + (this.photo ? 1 : 0); m.onBeforeCompile = sh => { sh.vertexShader = 'attribute float aCell;\n' + sh.vertexShader.replace('#include <uv_vertex>', '#include <uv_vertex>\n vMapUv = (vec2(mod(aCell, 4.0), 3.0 - floor(aCell / 4.0)) + uv) * 0.25;'); if (this.photo) T3Event.paint(sh, 0); else sh.fragmentShader = sh.fragmentShader.replace('#include <map_fragment>', ' diffuseColor.a *= texture2D(map, vMapUv).a * 0.86;'); };
    g.setAttribute('aCell', this.pnC = new THREE.InstancedBufferAttribute(new Float32Array(N), 1)); const M = this.paintM = new THREE.InstancedMesh(g, m, N); M.setColorAt(0, new THREE.Color(1, 1, 1)); M.frustumCulled = M.matrixAutoUpdate = false; M.receiveShadow = true; M.count = 0; M.renderOrder = 0.5; this.scene.add(M); this.compiled = false;
  },
  fillPaint(camSeg) {
    const rt = this.rt, pc = this.pc, n = pc.n, nick = String(Store.d.settings.nick || '').slice(0, 6); if (!this.paintM) this.paintInit(); if (this.pnP !== !!this.photo) { this.pnP = !!this.photo; this.paintM.material.needsUpdate = true; } if (this.pnN !== nick) { this.pnT.dispose(); this.pnT = this.paintM.material.map = this.paintTex(this.pnN = nick); }
    const L = rt.t3.paint || (rt.t3.paint = this.paintList(rt)), M = this.paintM, a = M.instanceMatrix.array, C = M.instanceColor.array, K = this.pnC.array, nl = !!this.P.night && !this.city, lo = camSeg - (this.finB ? 60 : 6), lap = Math.floor(lo / n); let w = 0;      // lo 부터 앞으로 센다: 카메라가 출발선을 막 넘었을 때 그 뒤(앞 바퀴)의 것도 보이게
    for (const p of L) { let j = p.i + lap * n; if (j < lo) j += n; if (j > camSeg + 120 || w >= 64) continue;
      const lp = Math.floor(j / n), i = j - lp * n, h = pc.hd[i], gr = rt.grade[i] || 0, il = 1 / Math.hypot(gr, 1), hy = h + p.yw, sx = Math.sin(hy), cx = Math.cos(hy), u = w * 16, ga = gr * Math.cos(p.yw), gx = -gr * Math.sin(p.yw);
      a[u] = cx * p.w; a[u + 1] = gx * p.w; a[u + 2] = sx * p.w; a[u + 3] = 0; a[u + 4] = -Math.sin(h) * gr * il; a[u + 5] = il; a[u + 6] = Math.cos(h) * gr * il; a[u + 7] = 0; a[u + 8] = -sx * p.l; a[u + 9] = -ga * p.l; a[u + 10] = cx * p.l; a[u + 11] = 0;
      a[u + 12] = pc.px[i] + Math.cos(h) * p.om + lp * pc.dx - this.ox; a[u + 13] = rt.elev[i] + 0.032; a[u + 14] = pc.pz[i] + Math.sin(h) * p.om + lp * pc.dz - this.oz; a[u + 15] = 1; K[w] = p.k;
      if (nl) { const l = this.lampLit(i, p.om * 0.6); C[w * 3] = p.c.r * (0.75 + l * 11.5); C[w * 3 + 1] = p.c.g * (0.75 + l * 8.3); C[w * 3 + 2] = p.c.b * (0.85 + l * 4.4); } else { C[w * 3] = p.c.r; C[w * 3 + 1] = p.c.g; C[w * 3 + 2] = p.c.b; } w++; }
    M.count = w; M.visible = w > 0; if (w) { this.up(M.instanceMatrix, w); this.up(M.instanceColor, w); this.up(this.pnC, w); }
  },

  /* --- 난간에 두른 행사 현수막 ---
     그림 한 장에 가로로 긴 여섯 칸이 들어 있고, 난간의 길 쪽 면에 한 장씩 건다. 서너 장은 같은 그림을 이어 붙인다. 오른쪽 난간의 화살표는 뒤집어 늘 달리는 쪽을 가리킨다 */
  boardTex(rt, nick) {
    const S = 1024, RH = S / 6, c = document.createElement('canvas'); c.width = c.height = S; const g = c.getContext('2d', T3_RD), r = rng(23), F = '"Malgun Gothic", "Apple SD Gothic Neo", "Noto Sans KR", "Noto Sans CJK KR", sans-serif'; g.textAlign = 'center'; g.textBaseline = 'middle'; g.lineCap = g.lineJoin = 'round';
    const cell = (i, bg, f) => { g.save(); g.translate(0, i * RH); g.beginPath(); g.rect(0, 0, S, RH + 1); g.clip(); g.fillStyle = bg; g.fillRect(0, 0, S, RH + 1); f();
      for (let k = 0; k < 15; k++) { const x = r() * S, w = 12 + r() * 44, a = 0.03 + r() * 0.05, q = g.createLinearGradient(x - w, 0, x + w, 0); q.addColorStop(0, 'rgba(0,0,0,0)'); q.addColorStop(0.42, 'rgba(0,0,0,' + a + ')'); q.addColorStop(0.58, 'rgba(255,255,255,' + a + ')'); q.addColorStop(1, 'rgba(255,255,255,0)'); g.fillStyle = q; g.fillRect(x - w, 0, w * 2, RH); }      // 천이 울어서 생긴 세로 주름
      const q = g.createLinearGradient(0, 0, 0, RH); q.addColorStop(0, 'rgba(255,255,255,.16)'); q.addColorStop(0.12, 'rgba(255,255,255,0)'); q.addColorStop(0.72, 'rgba(0,0,0,0)'); q.addColorStop(1, 'rgba(0,0,0,.26)'); g.fillStyle = q; g.fillRect(0, 0, S, RH + 1);
      for (const x of [13, 262, 512, 762, 1011]) for (const y of [11, RH - 11]) { g.fillStyle = 'rgba(210,214,220,.9)'; g.beginPath(); g.arc(x, y, 5.5, 0, 6.3); g.fill(); g.fillStyle = 'rgba(12,14,18,.9)'; g.beginPath(); g.arc(x, y, 2.6, 0, 6.3); g.fill(); }      // 끈을 꿰는 고리
      g.restore(); };
    const text = (s, col, x, w, px) => { g.font = '800 ' + px + 'px ' + F; const m = g.measureText(s).width; if (m > w) g.font = '800 ' + px * w / m + 'px ' + F; g.fillStyle = col; g.fillText(s, x, RH * 0.53); };
    const slant = (x, w, col) => { g.fillStyle = col; g.beginPath(); g.moveTo(x + 34, -2); g.lineTo(x + w + 34, -2); g.lineTo(x + w - 34, RH + 2); g.lineTo(x - 34, RH + 2); g.fill(); };
    const bike = (x, y, k, col) => { g.save(); g.translate(x, y); g.scale(k, k); g.strokeStyle = col; g.lineWidth = 7; g.beginPath(); g.arc(-34, 14, 24, 0, 6.3); g.moveTo(58, 14); g.arc(34, 14, 24, 0, 6.3); g.moveTo(-34, 14); g.lineTo(-12, -24); g.lineTo(22, -24); g.lineTo(0, 14); g.lineTo(-34, 14); g.moveTo(-12, -24); g.lineTo(0, 14); g.moveTo(34, 14); g.lineTo(19, -36); g.lineTo(33, -38); g.moveTo(-21, -32); g.lineTo(-5, -32); g.stroke(); g.restore(); };
    const lin = (a, b) => { const q = g.createLinearGradient(0, 0, S, 0); q.addColorStop(0, a); q.addColorStop(1, b); return q; };
    cell(0, lin('#0f2c66', '#1c57b8'), () => { slant(0, 150, '#ff8a1f'); slant(176, 16, '#ff8a1f'); slant(962, 90, '#ff8a1f'); slant(930, 14, '#ff8a1f'); bike(84, RH * 0.52, 0.98, '#ffffff'); text('인도어 라이드', '#ffffff', 566, 640, 112); });
    const acc = { river: '#1766c2', hills: '#b0521c', alpine: '#33608c', blossom: '#d2437e', forest: '#1f7a45', coast: '#0b7f9c', night: '#5a3cc4' }[rt.def.theme] || '#1766c2', km = (rt.len / 1000).toFixed(1).replace(/\.0$/, '') + ' km';
    cell(1, '#f3f5f7', () => { slant(-20, 62, acc); slant(66, 14, acc); slant(996, 62, acc); slant(964, 14, acc); g.font = '800 104px ' + F; const nm = String(rt.def.name || '').slice(0, 12); text(nm, '#14181f', 392, 540, 104); text(km, acc, 816, 236, 96); });
    cell(2, '#ffcf26', () => { for (let k = 0; k < 4; k++) { slant(6 + k * 40, 20, '#15171c'); slant(872 + k * 40, 20, '#15171c'); } text('끝까지 화이팅!', '#15171c', 512, 640, 112); });
    cell(3, lin('#c21f2d', '#e2402f'), () => { text(nick ? nick + ' 화이팅!' : '힘내라 힘!', '#ffffff', 512, 690, 114); for (const x of [78, 946]) { g.fillStyle = '#ffe7a3'; g.beginPath(); for (let k = 0; k < 10; k++) { const a = -1.5708 + k * 0.6283, q = k % 2 ? 21 : 50; g.lineTo(x + Math.cos(a) * q, RH * 0.53 + Math.sin(a) * q); } g.fill(); } });
    cell(4, lin('#0d7a48', '#16995c'), () => { bike(92, RH * 0.52, 0.98, '#d9ffe6'); bike(932, RH * 0.52, 0.98, '#d9ffe6'); text('달려라 달려!', '#ffffff', 512, 640, 114); });
    cell(5, '#171a20', () => { for (let k = -1; k < 13; k++) { const x = k * 84; g.fillStyle = k % 3 ? '#ffffff' : '#ff8a1f'; g.beginPath(); g.moveTo(x, 26); g.lineTo(x + 34, 26); g.lineTo(x + 78, RH / 2); g.lineTo(x + 34, RH - 26); g.lineTo(x, RH - 26); g.lineTo(x + 44, RH / 2); g.fill(); } });
    const t = new THREE.CanvasTexture(c); t.colorSpace = THREE.SRGBColorSpace; t.anisotropy = Math.min(8, this.rd.capabilities.getMaxAnisotropy()); return t;
  },
  // 어느 난간에 무엇을 걸지. 밤 도심은 난간이 길 전체에 있으므로 군데군데만(아치 둘레 90 m 는 모두)
  boardList(rt) {
    const L = [], pc = this.pc, n = rt.n, r = rng(this.seed + 11), night = !!this.P.night, ar = rt.t3.singles.filter(s => s.arch).map(s => s.i), near = i => ar.some(a => { const q = Math.abs(i - a); return Math.min(q, n - q) < 45; }), ORD = [0, 5, 2, 1, 4, 3];
    for (const side of [-1, 1]) { let run = 0, k = side < 0 ? 0 : 3, cell = 0;
      for (let i = 0; i < n; i++) for (const p of rt.t3.props[i] || []) { if (p.k.slice(0, 7) !== 'barrier') continue;
        const h = pc.hd[i], om = (p.x - pc.px[i]) * Math.cos(h) + (p.z - pc.pz[i]) * Math.sin(h); if (om * side <= 0) continue;
        if (night && !near(i) && g3hash(Math.floor(i / 24), side + 7) < 0.42) { run = 0; continue; }
        if (run-- <= 0) { run = 1 + Math.floor(r() * 3); cell = ORD[k++ % 6]; }
        const th = -h + (side > 0 ? Math.PI : 0); L.push({ i, x: p.x, y: p.y, z: p.z, cs: Math.cos(th), sn: Math.sin(th), ly: side * (rt.grade[i] || 0), k: cell === 5 && side > 0 ? 5.5 : cell, lit: night ? this.lampLit(i, om * 0.94) : 0 }); } }
    return L;
  },
  boardInit() {
    const g = new THREE.BufferGeometry(), N = 260, nx = 0.979, ny = 0.2015; g.setAttribute('position', new THREE.Float32BufferAttribute([0.278, 0.12, 1.95, 0.278, 0.12, -1.95, 0.1, 0.985, -1.95, 0.1, 0.985, 1.95], 3)); g.setAttribute('normal', new THREE.Float32BufferAttribute([nx, ny, 0, nx, ny, 0, nx, ny, 0, nx, ny, 0], 3)); g.setAttribute('uv', new THREE.Float32BufferAttribute([0, 0, 1, 0, 1, 1, 0, 1], 2)); g.setIndex([0, 1, 2, 0, 2, 3]);
    const m = new THREE.MeshLambertMaterial({ map: null, polygonOffset: true, polygonOffsetFactor: -1, polygonOffsetUnits: -1 }); m.map = this.bdT;
    m.onBeforeCompile = sh => { sh.vertexShader = 'attribute float aCell;\n' + sh.vertexShader.replace('#include <uv_vertex>', '#include <uv_vertex>\n { float rw = floor(aCell + 0.01); vMapUv = vec2(aCell - rw > 0.25 ? 1.0 - uv.x : uv.x, (5.0 - rw + 0.012 + uv.y * 0.976) / 6.0); }'); };
    g.setAttribute('aCell', this.bdC = new THREE.InstancedBufferAttribute(new Float32Array(N), 1)); const M = this.boardM = new THREE.InstancedMesh(g, m, N); M.setColorAt(0, new THREE.Color(1, 1, 1)); M.frustumCulled = M.matrixAutoUpdate = false; M.receiveShadow = true; M.count = 0; this.scene.add(M); this.compiled = false;
  },
  fillBoards(camSeg) {
    const rt = this.rt, pc = this.pc, n = pc.n, nick = String(Store.d.settings.nick || '').slice(0, 6), key = rt.id + '|' + rt.len + '|' + nick, L = rt.t3.boards || (rt.t3.boards = this.boardList(rt)); if (!L.length) { if (this.boardM) this.boardM.visible = false; return; }
    if (this.bdN !== key) { this.bdN = key; if (this.bdT) this.bdT.dispose(); this.bdT = this.boardTex(rt, nick); if (this.boardM) this.boardM.material.map = this.bdT; } if (!this.boardM) this.boardInit();
    const M = this.boardM, a = M.instanceMatrix.array, C = M.instanceColor.array, K = this.bdC.array, lo = camSeg - (this.finB ? 60 : 5), lap = Math.floor(lo / n), far = this.q || this.mobile ? 130 : 190, nl = !!this.P.night && !this.city; let w = 0;
    for (const p of L) { let j = p.i + lap * n; if (j < lo) j += n; if (j > camSeg + far || w >= 260) continue; const lp = Math.floor(j / n), u = w * 16;
      a[u] = p.cs; a[u + 1] = 0; a[u + 2] = -p.sn; a[u + 3] = 0; a[u + 4] = 0; a[u + 5] = 1; a[u + 6] = 0; a[u + 7] = 0; a[u + 8] = p.sn; a[u + 9] = p.ly; a[u + 10] = p.cs; a[u + 11] = 0; a[u + 12] = p.x + lp * pc.dx - this.ox; a[u + 13] = p.y; a[u + 14] = p.z + lp * pc.dz - this.oz; a[u + 15] = 1; K[w] = p.k;
      if (nl) { C[w * 3] = 0.9 + p.lit * 5.2; C[w * 3 + 1] = 0.9 + p.lit * 3.8; C[w * 3 + 2] = 0.95 + p.lit * 2.1; } else C[w * 3] = C[w * 3 + 1] = C[w * 3 + 2] = 1; w++; }
    M.count = w; M.visible = w > 0; if (w) { this.up(M.instanceMatrix, w); this.up(M.instanceColor, w); this.up(this.bdC, w); }
  }
});
