/* ===== 옷차림 (T3Kit) =====
   저지·소매·헬멧에 입힐 그림 한 장(512×256)을 캔버스로 그린다. 외부 그림 파일은 없다.
   그림의 자리(REG): 몸통 = 등뼈를 따라 펼친 것(가로 = 몸통 둘레 각도 0~360°, 90° 배 · 270° 등 / 세로 = 아래 밑단 → 위 깃), 소매(가로 = 둘레, 세로 = 어깨 → 소매 끝),
   헬멧(가로 = 왼쪽 → 오른쪽, 세로 = 앞 → 뒤), 흰 자리(옷이 아닌 곳은 모두 여기를 읽어 꼭짓점 색이 그대로 나온다).
   paint(옷차림) → 캔버스, tex(옷차림) → three 텍스처(같은 옷차림은 한 번만 그린다). THREE 는 함수 안에서만 쓴다. */
const T3Kit = {
  W: 512, H: 256,
  REG: { body: [8, 0, 320, 256], arm: [348, 8, 88, 112], head: [348, 136, 88, 112], white: [456, 136, 48, 112] },      // [x, y, w, h]
  T0: 0.215, T1: 1,      // 몸통 그림이 덮는 등뼈의 범위(t)
  // 텍스처 좌표: a 0~1 가로, b 0~1 세로(그림의 위 → 아래)
  uv(reg, a, b) { const r = this.REG[reg]; return [(r[0] + a * r[2]) / this.W, 1 - (r[1] + b * r[3]) / this.H]; },
  body(ang, t) { return this.uv('body', ang / 360, (this.T1 - t) / (this.T1 - this.T0)); },
  WHITE: [480 / 512, 1 - 192 / 256],

  DESIGNS: [      // 홈 화면에서 고르는 무늬 (lv: 열리는 레벨)
    { id: 'band', name: '가슴띠', lv: 1 }, { id: 'plain', name: '단색', lv: 1 }, { id: 'yoke', name: '투톤', lv: 1 }, { id: 'stripe', name: '세로줄', lv: 2 }, { id: 'hoops', name: '가로줄', lv: 3 },
    { id: 'sash', name: '사선', lv: 4 }, { id: 'dots', name: '물방울', lv: 5 }, { id: 'bolt', name: '번개', lv: 6 }, { id: 'fade', name: '노을', lv: 7 }, { id: 'check', name: '체크', lv: 8 }
  ],
  HELMETS: [{ name: '흰색', c: '#f4f4f4' }, { name: '검정', c: '#22262c' }, { name: '빨강', c: '#d9363e' }, { name: '파랑', c: '#2563c9' }, { name: '노랑', c: '#f0c02a' }, { name: '저지 색', c: '' }],
  BIKES: [{ name: '검정', c: '#20242c' }, { name: '은색', c: '#c3c9d2' }, { name: '빨강', c: '#b3222b' }, { name: '파랑', c: '#1d4fa3' }, { name: '청록', c: '#4fb9a5' }, { name: '흰색', c: '#eceff2' }, { name: '금색', c: '#c79a3a' }, { name: '저지 색', c: '' }],

  // 다른 선수들의 옷차림. pose: 0 보통, 1 낮게, 2 세워서 · size [키, 폭] · opt: 1 묶은 머리, 2 안장 가방 · arm·leg: 긴소매·긴바지 색(없으면 맨살)
  LOOKS: {
    '느긋이': { d: 'yoke', c2: '#f7f3e8', c3: '#2c5d8a', no: 12, helmet: '#f3efe4', bike: '#e9e2cf', rim: '#3a3d43', tape: '#a8703e', saddle: '#a8703e', shorts: '#1f2d44', sock: '#8ecae6', skin: '#e6b795', pose: 2, size: [1.02, 1.09], opt: 2 },
    '산책러': { d: 'fade', c2: '#3f8f5a', c3: '#ffffff', no: 24, helmet: '#d7f0c4', bike: '#f1f2ee', tape: '#f1f2ee', shorts: '#23332b', sock: '#ffffff', shoe: '#7bbf6a', arm: '#3f8f5a', skin: '#edc4a4', hair: '#4a2f22', pose: 2, size: [0.955, 0.95], opt: 3 },
    '꾸준이': { d: 'hoops', c2: '#23262d', c3: '#23262d', no: 31, helmet: '#22262c', bike: '#e8b21f', shorts: '#16181d', sock: '#f6c453', shoe: '#23262d', glove: '#f6c453', skin: '#d9a27d', pose: 0, size: [1, 1.02], opt: 0 },
    '바람돌이': { d: 'sash', c2: '#ffffff', c3: '#8f1d2c', no: 47, helmet: '#ffffff', aero: 1, bike: '#8f1d2c', rim: '#e9ebee', shorts: '#8f1d2c', sock: '#ffffff', skin: '#e2b08e', pose: 1, size: [0.99, 0.94], opt: 0 },
    '언덕왕': { d: 'dots', c2: '#ffffff', c3: '#4c3a8f', no: 58, helmet: '#a78bfa', bike: '#f3f3f6', shorts: '#2c2350', sock: '#ffffff', shoe: '#ffffff', skin: '#c98f66', pose: 0, size: [0.965, 0.9], opt: 0 },
    '새벽반': { d: 'band', c2: '#e8edf2', c3: '#0f4d49', no: 63, helmet: '#1d2f35', bike: '#2f7f78', shorts: '#14211f', sock: '#14211f', shoe: '#d7ff3e', glove: '#d7ff3e', arm: '#5eead4', leg: '#14211f', skin: '#e9bd9c', hair: '#201713', pose: 0, size: [0.97, 0.96], opt: 1 },
    '다크호스': { d: 'plain', c2: '#23262d', c3: '#23262d', no: 77, helmet: '#101216', aero: 1, bike: '#0f1114', bike2: '#d8b24a', shorts: '#0f1114', sock: '#0f1114', shoe: '#0f1114', glove: '#0f1114', skin: '#a9744f', pose: 1, size: [1.045, 1.03], opt: 0 },
    '번개': { d: 'bolt', c2: '#ffe14d', c3: '#7a1230', no: 88, helmet: '#fb7185', aero: 1, bike: '#ffe14d', rim: '#e9ebee', shorts: '#2a1020', sock: '#ffe14d', shoe: '#ffffff', skin: '#e2b08e', pose: 1, size: [1.01, 0.98], opt: 0 }
  },
  // 선두 저지(스테이지 투어): 옐로·그린은 단색에 가깝게, 산악왕은 흰 바탕에 빨간 물방울
  leader(c) { return c === '#ef4444' ? { d: 'dots', base: '#ffffff', c2: '#e5262f', c3: '#e5262f' } : { d: 'plain', c2: '#ffffff', c3: c === '#ffd60a' ? '#1d1f24' : '#ffffff' }; },
  // 봇 하나의 옷차림: 저지 색이 원래 색과 다르면(투어의 선두 저지) 무늬를 바꾼다
  bot(name, color, orig) { const k = this.LOOKS[name]; if (!k) return null; return Object.assign({ jersey: color, name }, k, orig && color !== orig ? this.leader(color) : null); },
  // 내 옷차림: 홈 화면에서 고른 무늬·헬멧·자전거·이름, 등 번호 = 몇 번째 라이드인지
  mine(S, color, rides, lead) {
    const d = this.DESIGNS[S.kit] || this.DESIGNS[0], h = this.HELMETS[S.helmet] || this.HELMETS[0], b = this.BIKES[S.bikeC] || this.BIKES[0], lum = this.lum(color);
    return Object.assign({ jersey: color, d: d.id, c2: d.id === 'check' || d.id === 'hoops' || d.id === 'yoke' ? (lum > 0.5 ? '#23262d' : '#ffffff') : lum > 0.55 ? '#23262d' : '#ffffff', c3: lum > 0.55 ? '#23262d' : '#ffffff', name: S.nick || '', no: (rides % 99) + 1, helmet: h.c || color, bike: b.c || color, pose: 0, size: [1, 1], opt: 0 }, lead ? this.leader(color) : null);
  },
  lum(c) { const n = parseInt(c.slice(1), 16), f = v => Math.pow(v / 255, 2.2); return 0.2126 * f(n >> 16) + 0.7152 * f(n >> 8 & 255) + 0.0722 * f(n & 255); },
  mix(a, b, t) { const x = parseInt(a.slice(1), 16), y = parseInt(b.slice(1), 16), m = s => Math.round((x >> s & 255) * (1 - t) + (y >> s & 255) * t); return 'rgb(' + m(16) + ',' + m(8) + ',' + m(0) + ')'; },

  // 주름·재봉선·그늘: 모든 저지가 함께 쓰는 반투명 그림 한 장
  _folds: null,
  folds() {
    if (this._folds) return this._folds;
    const c = document.createElement('canvas'); c.width = this.W; c.height = this.H; const g = c.getContext('2d'), [bx, by, bw, bh] = this.REG.body, X = a => bx + a / 360 * bw, Y = t => by + (this.T1 - t) / (this.T1 - this.T0) * bh; let s = 7;
    const rnd = () => (s = (s * 16807) % 2147483647) / 2147483647;
    // 주름은 따로 한 장에 굵게 그려 통째로 한 번만 흐린다(그리기마다 흐림 필터를 걸면 몹시 느리다)
    const lc = document.createElement('canvas'); lc.width = c.width; lc.height = c.height; const main = g, lg = lc.getContext('2d');
    const soft = (pts, w, col, a) => { lg.strokeStyle = 'rgba(' + col + ',' + a * 1.35 + ')'; lg.lineWidth = w * 1.25; lg.lineCap = 'round'; lg.beginPath(); lg.moveTo(pts[0], pts[1]); lg.quadraticCurveTo(pts[2], pts[3], pts[4], pts[5]); lg.stroke(); };
    // 옆구리와 겨드랑이는 그늘지고, 등 가운데는 조금 밝다
    for (const a of [0, 180, 360]) { const q = g.createLinearGradient(X(a - 38), 0, X(a + 38), 0); q.addColorStop(0, 'rgba(0,0,0,0)'); q.addColorStop(0.5, 'rgba(0,0,0,.20)'); q.addColorStop(1, 'rgba(0,0,0,0)'); g.fillStyle = q; g.fillRect(X(a - 38), by, X(38) - X(-38), bh); }
    { const q = g.createLinearGradient(X(205), 0, X(335), 0); q.addColorStop(0, 'rgba(255,255,255,0)'); q.addColorStop(0.35, 'rgba(255,255,255,.07)'); q.addColorStop(0.5, 'rgba(0,0,0,.07)'); q.addColorStop(0.65, 'rgba(255,255,255,.07)'); q.addColorStop(1, 'rgba(255,255,255,0)'); g.fillStyle = q; g.fillRect(X(205), Y(0.9), X(335) - X(205), Y(0.5) - Y(0.9)); }
    { const q = g.createLinearGradient(0, Y(0.42), 0, Y(0.25)); q.addColorStop(0, 'rgba(0,0,0,0)'); q.addColorStop(1, 'rgba(0,0,0,.16)'); g.fillStyle = q; g.fillRect(bx, Y(0.42), bw, Y(0.25) - Y(0.42)); }
    // 허리에서 등으로 당겨지는 주름(좌우), 겨드랑이에서 등으로 뻗는 주름, 배 쪽의 가로 주름
    for (const sd of [-1, 1]) {
      const A = q => X(270 + sd * q);
      for (let k = 0; k < 7; k++) { const t = 0.44 + k * 0.032 + rnd() * 0.02, l = 34 + rnd() * 34, dy = (rnd() * 0.05 + 0.02) * (k < 4 ? 1 : -1); soft([A(84), Y(t), A(84 - l * 0.5), Y(t + dy * 0.3), A(84 - l), Y(t + dy)], 5.5, '0,0,0', 0.20); soft([A(84), Y(t + 0.013), A(84 - l * 0.5), Y(t + dy * 0.3 + 0.013), A(84 - l), Y(t + dy + 0.01)], 3.5, '255,255,255', 0.13); }
      for (let k = 0; k < 4; k++) { const t = 0.80 + k * 0.026, l = 30 + rnd() * 22; soft([A(82), Y(t), A(62), Y(t - 0.03), A(82 - l), Y(t - 0.055 - rnd() * 0.03)], 5, '0,0,0', 0.18); }
      for (let k = 0; k < 5; k++) { const t = 0.4 + k * 0.05; soft([X(90 + sd * 78), Y(t), X(90 + sd * 45), Y(t - 0.03), X(90 + sd * 10), Y(t - 0.012)], 5, '0,0,0', 0.17); }
    }
    main.save(); main.beginPath(); main.rect(bx, by, bw, bh); main.clip(); main.filter = 'blur(3.2px)'; main.drawImage(lc, 0, 0); main.restore(); main.filter = 'none'; lg.clearRect(0, 0, lc.width, lc.height);
    // 재봉선과 주머니: 옆 솔기, 어깨 솔기, 뒷주머니 윗단·칸막이, 앞 지퍼
    g.strokeStyle = 'rgba(0,0,0,.28)'; g.lineWidth = 1.4; for (const a of [28, 152, 208, 332]) { g.beginPath(); g.moveTo(X(a), Y(0.26)); g.lineTo(X(a), Y(0.86)); g.stroke(); }
    g.fillStyle = 'rgba(0,0,0,.34)'; g.fillRect(X(216), Y(0.452), X(324) - X(216), 2.6); g.fillStyle = 'rgba(255,255,255,.20)'; g.fillRect(X(216), Y(0.452) + 2.6, X(324) - X(216), 1.6);
    g.fillStyle = 'rgba(0,0,0,.30)'; for (const a of [216, 252, 288, 324]) g.fillRect(X(a) - 0.8, Y(0.45), 1.7, Y(0.29) - Y(0.45));
    for (const a of [234, 270, 306]) { const q = g.createRadialGradient(X(a), Y(0.36), 1, X(a), Y(0.36), 17); q.addColorStop(0, 'rgba(255,255,255,.13)'); q.addColorStop(1, 'rgba(255,255,255,0)'); g.fillStyle = q; g.fillRect(X(a) - 17, Y(0.45), 34, Y(0.28) - Y(0.45)); }
    g.fillStyle = 'rgba(0,0,0,.4)'; g.fillRect(X(90) - 1, Y(0.97), 2, Y(0.28) - Y(0.97));
    // 소매: 접힌 자리와 솔기
    { const [ax, ay, aw, ah] = this.REG.arm; for (let k = 0; k < 6; k++) { const y = ay + 14 + k * 13, x = ax + rnd() * aw * 0.5; soft([x, y, x + 20, y + 5, x + 42, y - 2], 5, '0,0,0', 0.18); } g.fillStyle = 'rgba(0,0,0,.22)'; g.fillRect(ax + aw * 0.75, ay, 1.4, ah); const q = g.createLinearGradient(0, ay, 0, ay + 26); q.addColorStop(0, 'rgba(0,0,0,.14)'); q.addColorStop(1, 'rgba(0,0,0,0)'); g.fillStyle = q; g.fillRect(ax - 8, ay, aw + 16, 26); }
    { const [ax, ay, aw, ah] = this.REG.arm; main.save(); main.beginPath(); main.rect(ax, ay, aw, ah); main.clip(); main.filter = 'blur(2.6px)'; main.drawImage(lc, 0, 0); main.restore(); main.filter = 'none'; }
    return this._folds = c;
  },

  // 옷차림 한 벌을 그린다. K = { jersey, base, d, c2, c3, name, no, helmet, plain }
  paint(K, cv) {
    const c = cv || document.createElement('canvas'); c.width = this.W; c.height = this.H; const g = c.getContext('2d'), [bx, by, bw, bh] = this.REG.body, J = K.base || K.jersey, C2 = K.c2 || '#ffffff', C3 = K.c3 || C2;
    const X = a => bx + a / 360 * bw, Y = t => by + (this.T1 - t) / (this.T1 - this.T0) * bh, band = (t0, t1, col) => { g.fillStyle = col; g.fillRect(bx - 8, Y(t1), bw + 16, Y(t0) - Y(t1)); };
    g.fillStyle = '#ffffff'; g.fillRect(0, 0, c.width, c.height); g.save(); g.beginPath(); g.rect(bx - 8, by, bw + 16, bh); g.clip();
    g.fillStyle = J; g.fillRect(bx - 8, by, bw + 16, bh); const dark = this.mix(J, '#000000', 0.32), D = K.d;
    // 옆판
    const side = col => { g.fillStyle = col; g.fillRect(bx - 8, by, X(26) - bx + 8, bh); g.fillRect(X(154), by, X(206) - X(154), bh); g.fillRect(X(334), by, bw + 16, bh); };
    // 비스듬한 띠(등과 배를 따로): a0~a1 각도, t0 → t1 로 올라간다
    const sash = (a0, a1, t0, t1, w, col) => { g.fillStyle = col; g.beginPath(); g.moveTo(X(a0), Y(t0)); g.lineTo(X(a1), Y(t1)); g.lineTo(X(a1), Y(t1 + w)); g.lineTo(X(a0), Y(t0 + w)); g.fill(); };
    if (D === 'band') { side(dark); band(0.535, 0.65, C2); band(0.515, 0.526, C2); band(0.659, 0.67, C2); }
    else if (D === 'plain') { side(dark); band(0.84, 0.856, C3); }
    else if (D === 'yoke') { band(0.50, 1, C2); band(0.478, 0.50, C3); band(0.452, 0.467, C3); }
    else if (D === 'stripe') { side(dark); g.fillStyle = C2; for (const a of [90, 270]) { g.fillRect(X(a - 17), by, X(34) - X(0), bh); g.fillStyle = J; g.fillRect(X(a - 11), by, X(3) - X(0), bh); g.fillRect(X(a + 8), by, X(3) - X(0), bh); g.fillStyle = C2; } }
    else if (D === 'hoops') { for (let t = 0.29; t < 0.86; t += 0.142) band(t, t + 0.071, C2); }
    else if (D === 'sash') { side(this.mix(J, '#000000', 0.2)); sash(196, 344, 0.40, 0.74, 0.115, C2); sash(196, 344, 0.36, 0.70, 0.025, C3); sash(16, 164, 0.74, 0.40, 0.115, C2); sash(16, 164, 0.70, 0.36, 0.025, C3); }
    else if (D === 'dots') { g.fillStyle = C2; let r = 0; for (let y = by + 6; y < by + bh; y += 17, r++) for (let x = bx - 8 + (r % 2) * 11.4; x < bx + bw + 14; x += 22.85) { g.beginPath(); g.ellipse(x, y, 4.7, 6.2, 0, 0, 6.3); g.fill(); } }
    else if (D === 'bolt') {
      side(this.mix(J, '#000000', 0.25)); const z = [[-12, 0.97], [15, 0.97], [5, 0.80], [23, 0.80], [-13, 0.45], [-3, 0.70], [-21, 0.70]];
      for (const a of [90, 270]) for (const [ox, oy, col] of [[2.6, -0.02, C3], [0, 0, C2]]) { g.fillStyle = col; g.beginPath(); z.forEach((q, i) => g[i ? 'lineTo' : 'moveTo'](X(a + q[0] * 2 + ox), Y(q[1] + oy))); g.fill(); }
    } else if (D === 'fade') { const q = g.createLinearGradient(0, Y(0.92), 0, Y(0.34)); q.addColorStop(0, C2); q.addColorStop(1, J); g.fillStyle = q; g.fillRect(bx - 8, by, bw + 16, bh); band(0.61, 0.622, C3); }
    else if (D === 'check') { g.fillStyle = C2; const n = 20, w = bw / n, h = 18.5; for (let i = -1; i <= n; i++) for (let y = 0; y * h < bh; y++) if ((i + y) % 2 === 0) g.fillRect(bx + i * w, by + y * h, w, h); }
    band(0.27, 0.297, K.d === 'yoke' ? C3 : dark); band(0.945, 1, C3 === J ? dark : C3);      // 밑단, 깃
    // 등의 이름과 번호. 몸통 그림은 가로가 눌려 있고(등의 폭 1 m = 380칸, 등뼈 1 m = 512칸) 등은 앞으로 누워 있어서, 글자를 좁고 길게 그려야 뒤에서 볼 때 제 모양이 난다
    const F = 'system-ui, "Malgun Gothic", "Noto Sans KR", sans-serif', KX = 0.80, tx = (s, a, t, px, col, edge, ky) => { g.save(); g.translate(X(a), Y(t)); g.scale(KX, ky || 1); g.font = '800 ' + px + 'px ' + F; g.textAlign = 'center'; g.textBaseline = 'middle'; if (edge) { g.lineWidth = px * 0.24; g.lineJoin = 'round'; g.strokeStyle = edge; g.strokeText(s, 0, 0); } g.fillStyle = col; g.fillText(s, 0, 0); g.restore(); };
    const on = c => this.lum(c) > 0.4 ? '#16181d' : '#ffffff', nameOn = D === 'band' || D === 'yoke' ? C2 : J, ink = on(nameOn), edge = D === 'plain' || D === 'band' || D === 'yoke' || D === 'fade' ? null : ink === '#ffffff' ? '#16181d' : '#ffffff', nm = K.name ? String(K.name).slice(0, 8) : '';
    if (nm) { const px = Math.min(28, 124 / Math.max(2.6, nm.length)); tx(nm, 270, D === 'yoke' ? 0.58 : 0.592, px, ink, edge, 1.35); tx(nm, 90, D === 'yoke' ? 0.66 : 0.592, px * 0.8, ink, edge); }      // 등과 가슴
    if (K.no != null) {      // 등 번호판: 주머니 위에 핀으로 단 흰 번호표
      const w = 45, h = 41, x = X(270) - w / 2, y = Y(0.375) - h / 2 + 3; g.fillStyle = 'rgba(0,0,0,.25)'; g.fillRect(x + 1, y + 1.5, w, h); g.fillStyle = '#fbfbf8'; g.fillRect(x, y, w, h); g.fillStyle = K.c3 && this.lum(K.c3) < 0.4 ? K.c3 : '#c8202b'; g.fillRect(x, y, w, 6.5);
      g.save(); g.translate(x + w / 2, y + 25.5); g.scale(KX, 1); g.font = '900 33px ' + F; g.textAlign = 'center'; g.textBaseline = 'middle'; g.fillStyle = '#121317'; g.fillText(String(K.no), 0, 0); g.restore();
      g.fillStyle = '#8b9099'; for (const [px, py] of [[2.5, 9], [w - 4, 9], [2.5, h - 4], [w - 4, h - 4]]) g.fillRect(x + px, y + py, 1.6, 1.6);
    }
    g.restore();
    // 소매: 바탕 + 소매 끝 띠
    { const [ax, ay, aw, ah] = this.REG.arm; g.fillStyle = D === 'yoke' || D === 'fade' ? C2 : D === 'stripe' || D === 'bolt' ? this.mix(J, '#000000', 0.12) : J; g.fillRect(ax - 8, ay - 8, aw + 16, ah + 14);
      if (D === 'dots') { g.fillStyle = C2; for (let r = 0, y = ay + 4; y < ay + ah; y += 17, r++) for (let x = ax + (r % 2) * 11 - 4; x < ax + aw + 6; x += 22) { g.beginPath(); g.ellipse(x, y, 4.6, 5.6, 0, 0, 6.3); g.fill(); } }
      else if (D === 'hoops') { g.fillStyle = C2; for (let k = 0; k < 3; k++) g.fillRect(ax - 8, ay + 10 + k * 34, aw + 16, 17); }
      else if (D === 'check') { g.fillStyle = C2; for (let i = 0; i < 6; i++) for (let k = 0; k < 6; k++) if ((i + k) % 2) g.fillRect(ax - 8 + i * 18, ay + k * 18.5, 18, 18.5); }
      g.fillStyle = D === 'yoke' ? C3 : D === 'hoops' || D === 'dots' ? dark : C2; g.fillRect(ax - 8, ay + ah * 0.80, aw + 16, ah * 0.24); }
    // 헬멧: 바탕 + 가운데 줄 두 개 + 옆면 색 조각
    { const [hx, hy, hw, hh] = this.REG.head, H0 = K.helmet || '#f4f4f4', a2 = this.lum(H0) > 0.4 ? (K.jersey && Math.abs(this.lum(K.jersey) - this.lum(H0)) > 0.12 ? K.jersey : '#2b2f37') : K.jersey || '#ffffff'; g.fillStyle = H0; g.fillRect(hx - 8, hy - 8, hw + 16, hh + 16);
      g.fillStyle = a2; g.fillRect(hx + hw * 0.5 - 8, hy - 8, 3.4, hh + 16); g.fillRect(hx + hw * 0.5 + 4.6, hy - 8, 3.4, hh + 16);
      for (const sd of [0, 1]) { g.save(); if (sd) { g.translate(2 * hx + hw, 0); g.scale(-1, 1); } g.beginPath(); g.moveTo(hx - 8, hy + hh * 0.5); g.lineTo(hx + hw * 0.24, hy + hh * 0.82); g.lineTo(hx + hw * 0.2, hy + hh + 8); g.lineTo(hx - 8, hy + hh + 8); g.fill(); g.restore(); }
      const q = g.createLinearGradient(hx, 0, hx + hw, 0); q.addColorStop(0, 'rgba(0,0,0,.18)'); q.addColorStop(0.3, 'rgba(0,0,0,0)'); q.addColorStop(0.7, 'rgba(0,0,0,0)'); q.addColorStop(1, 'rgba(0,0,0,.18)'); g.fillStyle = q; g.fillRect(hx - 8, hy - 8, hw + 16, hh + 16); }
    if (!K.flat) g.drawImage(this.folds(), 0, 0);
    { const [wx, wy, ww, wh] = this.REG.white; g.fillStyle = '#ffffff'; g.fillRect(wx - 10, wy - 8, ww + 20, wh + 16); }
    return c;
  },
  // 무늬를 고르는 단추의 작은 저지 그림: 그린 옷차림의 등판과 소매를 저지 모양으로 오려 붙인다
  icon(K, px) {
    const s = this.paint(Object.assign({}, K, { name: '', no: null })), c = document.createElement('canvas'); c.width = c.height = px; const g = c.getContext('2d'), u = px / 100, [bx, by, bw, bh] = this.REG.body, [ax, ay, aw, ah] = this.REG.arm;
    const X = a => bx + a / 360 * bw, Y = t => by + (this.T1 - t) / (this.T1 - this.T0) * bh;
    for (const sd of [-1, 1]) { g.save(); g.translate(50 * u, 0); g.scale(sd, 1); g.beginPath(); g.moveTo(16 * u, 12 * u); g.lineTo(44 * u, 40 * u); g.lineTo(31 * u, 54 * u); g.lineTo(18 * u, 42 * u); g.closePath(); g.clip(); g.translate(12 * u, 12 * u); g.rotate(-0.8); g.drawImage(s, ax, ay, aw, ah, -14 * u, 0, 34 * u, 44 * u); g.restore(); }
    g.beginPath(); g.moveTo(36 * u, 10 * u); g.quadraticCurveTo(50 * u, 17 * u, 64 * u, 10 * u); g.lineTo(73 * u, 20 * u); g.lineTo(71 * u, 92 * u); g.lineTo(29 * u, 92 * u); g.lineTo(27 * u, 20 * u); g.closePath(); g.clip(); g.drawImage(s, X(200), Y(0.985), X(340) - X(200), Y(0.27) - Y(0.985), 26 * u, 9 * u, 48 * u, 84 * u);
    return c;
  },

  _tx: new Map(),
  // 라이더 모델에 줄 색(빠진 것은 기본값으로 되돌린다: 모델 하나를 여러 선수가 돌려 쓰기 때문에 앞 선수의 색이 남으면 안 된다)
  cols(K) { return Object.assign({ shorts: '#16181d', skin: '#e2b08e', bike: '#20242c', arm: '', leg: '', sock: '', shoe: '', glove: '', rim: '', tape: '', saddle: '', hair: '', bike2: '', bottle: '', aero: 0, ghost: null }, K, { kit: 1 }); },
  key(K) { return [K.jersey, K.base, K.d, K.c2, K.c3, K.name, K.no, K.helmet].join('|'); },
  tex(K, an) {
    const k = this.key(K); let t = this._tx.get(k); if (t) { this._tx.delete(k); this._tx.set(k, t); return t; }      // 쓴 것은 맨 뒤로: 오래 안 쓴 것부터 버린다
    t = new THREE.CanvasTexture(this.paint(K)); t.colorSpace = THREE.SRGBColorSpace; t.anisotropy = an || 4; t.wrapS = t.wrapT = THREE.ClampToEdgeWrapping;
    this._tx.set(k, t); if (this._tx.size > 12) { const o = this._tx.keys().next().value; this._tx.get(o).dispose(); this._tx.delete(o); }      // 한 번에 입는 것은 9벌이다(내 등 번호는 탈 때마다 바뀐다)
    return t;
  }
};

/* ===== 꾸미기 미리 보기 (KitView) =====
   홈 화면 「내 라이더 꾸미기」를 펼쳤을 때만 작은 3D 화면을 따로 켜고, 접거나 라이드를 시작하면 끈다(그래픽 메모리를 돌려준다). 손가락으로 돌려 볼 수 있다 */
const KitView = {
  on: false, ang: 2.5, spin: 0.35,
  open(box) {
    if (this.on) return; const no = m => { box.textContent = m; };
    if (typeof THREE === 'undefined') return no('인터넷에 한 번 연결하면 3D 미리 보기가 나와요');
    const cv = document.createElement('canvas'); box.textContent = ''; box.appendChild(cv); let rd;
    try { rd = new THREE.WebGLRenderer({ canvas: cv, antialias: true, alpha: true, powerPreference: 'low-power' }); } catch (e) { return no('이 기기에서는 미리 보기를 켤 수 없어요'); }
    rd.setPixelRatio(Math.min(2, window.devicePixelRatio || 1)); rd.toneMapping = THREE.ACESFilmicToneMapping; rd.toneMappingExposure = 1.05; rd.shadowMap.enabled = true; rd.shadowMap.type = THREE.PCFSoftShadowMap;
    const sc = this.sc = new THREE.Scene(), sun = new THREE.DirectionalLight('#fff1dc', 2.7), rim = new THREE.DirectionalLight('#9cc4ff', 1.2); sc.add(new THREE.HemisphereLight('#dbe8ff', '#4a4f58', 1.35)); sun.position.set(2.4, 4.6, 2.8); rim.position.set(-3, 2.4, -3); sun.castShadow = true; sun.shadow.mapSize.set(1024, 1024); Object.assign(sun.shadow.camera, { left: -1.6, right: 1.6, top: 1.8, bottom: -1.2, near: 0.5, far: 12 }); sun.shadow.bias = -0.0012; sun.shadow.normalBias = 0.01; sc.add(sun, rim);
    const fl = new THREE.Mesh(new THREE.CircleGeometry(1.25, 48), new THREE.MeshStandardMaterial({ color: '#39424f', roughness: 0.9 })); fl.rotation.x = -Math.PI / 2; fl.receiveShadow = true; sc.add(fl);
    this.R = T3Rider.make({ lod: 0 }); sc.add(this.R.group); this.cam = new THREE.PerspectiveCamera(30, 1, 0.1, 30); this.rd = rd; this.cv = cv; this.box = box; this.on = true; this.ph = 0; this.last = 0; if (this.K) this.set(this.K);
    let px = null; cv.addEventListener('pointerdown', e => { px = e.clientX; this.spin = 0; try { cv.setPointerCapture(e.pointerId); } catch (er) { } }); cv.addEventListener('pointermove', e => { if (px != null) { this.ang -= (e.clientX - px) * 0.011; px = e.clientX; } }); for (const n of ['pointerup', 'pointercancel']) cv.addEventListener(n, () => { px = null; });
    const loop = ts => { if (!this.on) return; requestAnimationFrame(loop); if (ts - this.last < 30) return; const dt = Math.min(0.1, (ts - this.last) / 1000 || 0); this.last = ts; const q = box.getBoundingClientRect(); if (document.hidden || q.bottom < 0 || q.top > innerHeight || !q.width) return; this.draw(dt, q); };
    requestAnimationFrame(loop);
  },
  draw(dt, q) {
    const c = this.cam, w = Math.round(q.width), h = Math.round(q.height); if (this.w !== w || this.h !== h) { this.w = w; this.h = h; this.rd.setSize(w, h, false); c.aspect = w / h; c.updateProjectionMatrix(); }
    this.ang += this.spin * dt; this.ph += dt * 7; const d = 4.15 * Math.max(1, 0.86 / c.aspect); c.position.set(Math.sin(this.ang) * d, 1.55, Math.cos(this.ang) * d); c.lookAt(0, 0.86, 0);
    this.R.update({ phase: this.ph, wheel: this.ph * 2.7, effort: 0.7, stand: 0, lean: 0, steer: 0 }); this.rd.render(this.sc, c);
  },
  set(K) { this.K = K; if (!this.on) return; const R = this.R; R.setColors(T3Kit.cols(K)); const o = this.tx, t = this.tx = new THREE.CanvasTexture(T3Kit.paint(K)); t.colorSpace = THREE.SRGBColorSpace; t.anisotropy = 4; R.setMap(t); R.setOpt(K.opt); if (o) o.dispose(); },      // 그림은 주행 화면과 나누어 쓰지 않는다(함께 쓰면 끈 미리 보기가 메모리에 남는다)
  close() {
    if (!this.on) return; this.on = false; this.w = 0; try { if (this.tx) this.tx.dispose(); this.tx = null; this.R.dispose(); this.sc.traverse(o => { if (o.isMesh) { o.geometry.dispose(); o.material.dispose(); } }); this.rd.dispose(); this.rd.forceContextLoss(); } catch (e) { }
    this.R = this.rd = this.sc = null; this.box.textContent = '';
  }
};
