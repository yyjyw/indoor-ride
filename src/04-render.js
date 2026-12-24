/* ===== 입체 도로 화면 ===== */
const ROAD_W = 3.4, DRAW_MAX = 320, CAM_H = 2.5, CAM_BACK = 6.2, DEPTH = 1.235;

const THEMES = {
  river: {
    sky: ['#3f93df', '#bfe4f8'], haze: '#cfe7f3', grass: ['#63b356', '#5aa94e'], road: ['#5b6068', '#565b63'], line: '#f3f3ee', center: '#f2c230',
    water: ['#3f8fc8', '#4697cf'], far: '#8fb0cb', near: '#4c8f63', sun: [0.76, 0.25, '#fff7d6'], cloud: '#ffffff', city: true
  },
  hills: {
    sky: ['#e8743f', '#ffdca3'], haze: '#ffdcb0', grass: ['#93a84c', '#8a9f45'], road: ['#5d5952', '#58544e'], line: '#f5efe2', center: '#f2c230',
    far: '#a4627c', near: '#6c7a3c', sun: [0.3, 0.72, '#fff1c4'], cloud: '#ffd9c2'
  },
  alpine: {
    sky: ['#2a66b8', '#b3d7f3'], haze: '#d7e7f3', grass: ['#5c9a58', '#559252'], road: ['#676b72', '#62666d'], line: '#f6f6f6', center: '#f2c230',
    far: '#8ea4c2', near: '#476a5a', sun: [0.2, 0.2, '#ffffff'], cloud: '#ffffff', snow: true
  },
  night: {
    sky: ['#070b1f', '#2a2f63'], haze: '#23284f', grass: ['#18242c', '#15202a'], road: ['#3b3e47', '#373a43'], line: '#e6e6e6', center: '#f2c230',
    far: '#151a3a', near: '#0f1430', sun: [0.72, 0.62, '#f3f1e4'], cloud: '#3b4170', city: true, night: true
  }
};

const R = {
  c: null, g: null, W: 0, H: 0, f: 0, px: 1, draw: DRAW_MAX, sky: 0, pitch: 0, route: null, theme: null, layers: [], spr: {}, mix: new Map(),
  sx: new Float32Array(DRAW_MAX + 2), sy: new Float32Array(DRAW_MAX + 2), sw: new Float32Array(DRAW_MAX + 2), zc: new Float32Array(DRAW_MAX + 2), xw: new Float32Array(DRAW_MAX + 2),
  dyn: [], ms: 16, slow: 0,

  init(canvas) { this.c = canvas; this.g = canvas.getContext('2d', { alpha: false }); for (let i = 0; i <= DRAW_MAX; i++) this.dyn.push([]); },

  resize() {
    const w = this.c.clientWidth, h = this.c.clientHeight; if (!w || !h) return;
    let s = Math.min(window.devicePixelRatio || 1, 2); if (w * s > 1500) s = 1500 / w;
    this.c.width = Math.round(w * s); this.c.height = Math.round(h * s);
    this.W = this.c.width; this.H = this.c.height; this.px = s;
    this.f = DEPTH * Math.max(this.W, this.H * 1.25) / 2;
    if (this.theme) this.buildLayers();
  },

  setRoute(rt) {
    this.route = rt; this.theme = THEMES[rt.def.theme]; this.mix.clear(); this.sky = 0; this.pitch = 0; this.bgY = null; this.draw = DRAW_MAX;
    if (!rt.spr) buildScenery(rt);
    this.buildLayers();
  },

  fog(c, q) { const k = c + q; let v = this.mix.get(k); if (!v) { v = mixHex(c, this.theme.haze, q / 16); this.mix.set(k, v); } return v; },

  /* --- 먼 배경(산·도시·구름) --- */
  buildLayers() {
    const th = this.theme, H = this.H, Wt = 2048;
    const mk = (h, fn) => { const c = document.createElement('canvas'); c.width = Wt; c.height = Math.max(8, Math.round(h)); fn(c.getContext('2d'), c.width, c.height); return c; };
    const ridge = (g, w, h, seed, color, amp, base, snowAt) => {
      const r = rng(seed), ks = [1, 2, 3, 5, 8, 13, 21].map(k => ({ k, a: amp / Math.pow(k, 0.85) * (0.5 + r()), p: r() * 6.283 }));
      const yAt = x => { let y = 0; for (const s of ks) y += s.a * Math.sin(x / w * 6.283 * s.k + s.p); return h * (1 - base) - y * h; };
      g.fillStyle = color; g.beginPath(); g.moveTo(0, h);
      for (let x = 0; x <= w; x += 3) g.lineTo(x, yAt(x));
      g.lineTo(w, h); g.fill();
      if (snowAt) {
        g.globalCompositeOperation = 'source-atop'; g.fillStyle = '#f4f8fc'; g.beginPath(); g.moveTo(0, 0);
        for (let x = 0; x <= w; x += 14) g.lineTo(x, h * snowAt + ((x / 14) % 2 ? 9 : -6) + 10 * Math.sin(x / 60));
        g.lineTo(w, 0); g.fill(); g.globalCompositeOperation = 'source-over';
      }
    };
    this.layers = [];
    this.layers.push({ par: 0.05, drift: 0.004, y: -H * 0.13, img: mk(H * 0.26, (g, w, h) => {
      const r = rng(77);
      if (th.night) { g.fillStyle = '#fff'; for (let i = 0; i < 160; i++) { g.globalAlpha = 0.3 + r() * 0.7; g.fillRect(r() * w, r() * h, 1 + (r() < 0.2 ? 1 : 0), 1 + (r() < 0.2 ? 1 : 0)); } }
      for (let i = 0; i < (th.night ? 4 : 11); i++) {
        const cx = r() * w, cy = h * (0.2 + r() * 0.6), s = 30 + r() * 60;
        g.fillStyle = th.cloud; g.globalAlpha = th.night ? 0.35 : 0.55 + r() * 0.3;
        for (let k = 0; k < 5; k++) { g.beginPath(); g.ellipse(cx + (k - 2) * s * 0.55, cy + (k % 2 ? -s * 0.12 : 0), s * (0.55 + r() * 0.3), s * (0.22 + r() * 0.1), 0, 0, 6.3); g.fill(); }
      }
    }) });
    this.layers.push({ par: 0.18, y: 0, img: mk(H * 0.30, (g, w, h) => ridge(g, w, h, 11 + hashStr(this.route.id) % 50, th.far, 0.20, 0.42, th.snow ? 0.42 : 0)) });
    if (th.city) this.layers.push({ par: 0.26, y: 0, img: mk(H * (th.night ? 0.24 : 0.16), (g, w, h) => {
      const r = rng(5); let x = 0;
      while (x < w) {
        const bw = 12 + r() * 30, cluster = 0.5 + 0.5 * Math.sin(x / w * 6.283 * 3 + 1), bh = h * (0.12 + r() * 0.5 * cluster + 0.2 * cluster);
        g.fillStyle = th.night ? mixHex('#1b2146', '#2b3166', r()) : mixHex('#6f8fae', th.haze, 0.25 + r() * 0.25); g.fillRect(x, h - bh, bw, bh);
        if (th.night) { g.fillStyle = '#ffd98a'; for (let wy = h - bh + 4; wy < h - 4; wy += 7) for (let wx = x + 3; wx < x + bw - 3; wx += 6) if (r() < 0.3) g.fillRect(wx, wy, 2.5, 3); }
        x += bw + (r() < 0.25 ? r() * 30 : 1);
      }
    }) });
    this.layers.push({ par: 0.36, y: 0, img: mk(H * 0.13, (g, w, h) => ridge(g, w, h, 31, th.near, 0.16, 0.38, 0)) });
  },

  /* --- 한 프레임 그리기 --- */
  frame(v) {
    const g = this.g, W = this.W, H = this.H, rt = this.route, th = this.theme, N = rt.n, L = rt.len, f = this.f, draw = this.draw;
    const camZ = ((v.camZ % L) + L) % L, base = Math.floor(camZ / SEG), frac = camZ - base * SEG;
    const camY = elevAt(rt, camZ) + CAM_H;
    this.pitch += (clamp(v.grade, -0.12, 0.12) * 0.5 - this.pitch) * 0.06;
    const hy = H * 0.44 + this.pitch * f;
    this.sky += v.curve * v.speed * v.dt * 2.2;

    // 앞으로 훑으며 화면 좌표 계산
    const sx = this.sx, sy = this.sy, sw = this.sw, zc = this.zc, xw = this.xw;
    const camX = v.playerX * ROAD_W * 0.7;
    let x = 0, dx = -rt.curve[base] * SEG * SEG * (frac / SEG);
    for (let n = 0; n <= draw; n++) {
      const i = (base + n) % N, z = n * SEG - frac, zz = z < 0.7 ? 0.7 : z, sc = f / zz;
      sx[n] = W / 2 + sc * (x - camX); sy[n] = Math.round(hy - sc * (rt.elev[i] - camY)); sw[n] = sc * ROAD_W; zc[n] = z; xw[n] = x;
      x += dx; dx += rt.curve[i] * SEG * SEG;
    }
    // 하늘
    const farY = clamp(sy[draw], hy - H * 0.13, hy); this.bgY = this.bgY == null ? farY : this.bgY + (farY - this.bgY) * 0.08;
    const by = Math.round(this.bgY);
    const sg = g.createLinearGradient(0, 0, 0, Math.max(1, by));
    sg.addColorStop(0, th.sky[0]); sg.addColorStop(1, th.sky[1]);
    g.fillStyle = sg; g.fillRect(0, 0, W, Math.max(0, by) + 1);
    // 해
    const sxn = ((th.sun[0] - this.sky * 0.05) % 1 + 1) % 1, sunX = sxn * W * 1.6 - W * 0.3, sunY = by - H * 0.44 * th.sun[1] * 0.9 - H * 0.03, sr = H * 0.05;
    const rg = g.createRadialGradient(sunX, sunY, sr * 0.3, sunX, sunY, sr * 5);
    rg.addColorStop(0, 'rgba(255,255,240,.95)'); rg.addColorStop(0.2, th.night ? 'rgba(255,250,220,.12)' : 'rgba(255,250,220,.35)'); rg.addColorStop(1, 'rgba(255,250,220,0)');
    g.fillStyle = rg; g.fillRect(sunX - sr * 5, sunY - sr * 5, sr * 10, sr * 10);
    g.fillStyle = th.sun[2]; g.beginPath(); g.arc(sunX, sunY, sr, 0, 6.3); g.fill();
    // 먼 산
    for (const ly of this.layers) {
      const iw = ly.img.width, ih = ly.img.height;
      let off = ((this.sky * ly.par * W + (ly.drift ? v.now * ly.drift * W / 60 : 0)) % iw + iw) % iw;
      const y = by - ih + 1 + ly.y;
      for (let x = -off; x < W; x += iw) g.drawImage(ly.img, x, y, iw + 1, ih);
    }
    // 지평선 아래 바탕
    g.fillStyle = this.fog(th.grass[0], 15); g.fillRect(0, by, W, H - by);

    // 움직이는 것들을 칸별로 배치
    for (let n = 0; n <= draw; n++) this.dyn[n].length = 0;
    const tagged = [];
    for (const r of v.riders) {
      let rel = (((r.z - v.camZ) % L) + L) % L; if (rel > L / 2) rel -= L;
      if (rel < 1.2 || rel > draw * SEG - 4) continue;
      const u = (rel + frac) / SEG, n = Math.floor(u), t = u - n, i = (base + n) % N;
      const X = lerp(xw[n], xw[n + 1], t) + r.x * ROAD_W, Y = lerp(rt.elev[i], rt.elev[i + 1], t) - camY, sc = f / rel;
      const d = { r, rel, px: W / 2 + sc * (X - camX), py: hy - sc * Y, sc, tag: false };
      this.dyn[n].push(d); if (r.name && rel > 3 && rel < 90) tagged.push(d);
    }
    tagged.sort((a, b) => a.rel - b.rel); for (let k = 0; k < Math.min(3, tagged.length); k++) tagged[k].tag = true;

    // 먼 곳부터 가까운 곳 순서로 그리기
    const lineMax = Math.min(draw, 170);
    for (let n = draw - 1; n >= 0; n--) {
      if (zc[n + 1] < 0.7) break;
      const i = (base + n) % N, y1 = sy[n], y2 = sy[n + 1], x1 = sx[n], x2 = sx[n + 1], w1 = sw[n], w2 = sw[n + 1];
      const q = Math.min(15, Math.round(15 * Math.pow(n / draw, 2.4))), band = ((i / 3) | 0) & 1;
      const top = Math.min(y1, y2), ht = Math.abs(y1 - y2);
      if (top < H && ht >= 1) {
        g.fillStyle = this.fog(rt.gcol[i], q); g.fillRect(0, top, W, ht);
        if (th.water) { g.fillStyle = this.fog(th.water[band], q); quad(g, x1 + w1 * 1.55, y1, x1 + w1 * 9, y1, x2 + w2 * 9, y2, x2 + w2 * 1.55, y2); }
        g.fillStyle = this.fog(th.road[band], q); quad(g, x1 - w1, y1, x1 + w1, y1, x2 + w2, y2, x2 - w2, y2);
        if (n < lineMax) {
          g.fillStyle = this.fog(th.line, q);
          quad(g, x1 - w1 * 0.95, y1, x1 - w1 * 0.90, y1, x2 - w2 * 0.90, y2, x2 - w2 * 0.95, y2);
          quad(g, x1 + w1 * 0.90, y1, x1 + w1 * 0.95, y1, x2 + w2 * 0.95, y2, x2 + w2 * 0.90, y2);
          if (band) { g.fillStyle = this.fog(th.center, q); quad(g, x1 - w1 * 0.022, y1, x1 + w1 * 0.022, y1, x2 + w2 * 0.022, y2, x2 - w2 * 0.022, y2); }
        }
      }
      // 길가 사물
      const sp = rt.spr[i];
      if (sp && zc[n] > 1.5) {
        const sc = f / zc[n], fade = n > draw - 45 ? (draw - n) / 45 : 1;
        if (fade < 1) g.globalAlpha = fade;
        for (let k = 0; k < sp.length; k++) {
          const s = sp[k], im = getSprite(s.k), hpx = s.h * sc; if (hpx < 2.5) continue;
          const wpx = hpx * im.aspect, cx = x1 + s.o * w1;
          if (cx + wpx < 0 || cx - wpx > W) continue;
          g.drawImage(im.img, cx - wpx / 2, y1 - hpx, wpx, hpx);
        }
        if (fade < 1) g.globalAlpha = 1;
      }
      const dl = this.dyn[n];
      if (dl.length) {
        if (dl.length > 1) dl.sort((a, b) => b.rel - a.rel);
        for (const d of dl) {
          drawRider(g, d.px, d.py, d.sc, d.r);
          if (d.tag) this.tag(d.px, d.py - 1.95 * d.sc, d.r, d.sc);
        }
      }
    }
    this.wind(v, hy);
  },

  wind(v, hy) {
    const g = this.g, W = this.W, H = this.H, a = clamp((v.speed - 11.5) / 8, 0, 1) * 0.42; if (a <= 0.01) return;
    g.strokeStyle = '#fff'; g.lineCap = 'round'; const cx = W / 2, cy = hy, R0 = Math.hypot(W, H) * 0.62;
    for (let k = 0; k < 16; k++) {
      const ang = k * 2.399 + 0.5, t = (v.now * 1.4 + k * 0.137) % 1, r0 = R0 * (0.35 + t * 0.7), r1 = r0 * 1.1, dy = Math.sin(ang) * 0.75;
      if (dy > 0.5) continue;
      g.globalAlpha = a * Math.sin(t * 3.1416); g.lineWidth = (1 + t * 2) * this.px;
      g.beginPath(); g.moveTo(cx + Math.cos(ang) * r0, cy + dy * r0); g.lineTo(cx + Math.cos(ang) * r1, cy + dy * r1); g.stroke();
    }
    g.globalAlpha = 1;
  },

  tag(x, y, r, sc) {
    const g = this.g, fs = clamp(sc * 0.26, 11 * this.px, 17 * this.px);
    g.font = '700 ' + fs + 'px system-ui, sans-serif'; g.textAlign = 'center'; g.textBaseline = 'middle';
    const txt = r.name + (r.sub ? '  ' + r.sub : ''), tw = g.measureText(txt).width + fs, th = fs * 1.5;
    g.globalAlpha = (r.alpha || 1) * 0.85; g.fillStyle = 'rgba(10,14,19,.78)';
    rr(g, x - tw / 2, y - th, tw, th, th / 2); g.fill();
    g.globalAlpha = r.alpha || 1; g.fillStyle = r.ghost ? '#cfe8ff' : '#fff'; g.fillText(txt, x, y - th / 2 + 0.5);
    g.globalAlpha = 1;
  }
};

function quad(g, x1, y1, x2, y2, x3, y3, x4, y4) { g.beginPath(); g.moveTo(x1, y1); g.lineTo(x2, y2); g.lineTo(x3, y3); g.lineTo(x4, y4); g.fill(); }
function rr(g, x, y, w, h, r) { g.beginPath(); g.moveTo(x + r, y); g.lineTo(x + w - r, y); g.quadraticCurveTo(x + w, y, x + w, y + r); g.lineTo(x + w, y + h - r); g.quadraticCurveTo(x + w, y + h, x + w - r, y + h); g.lineTo(x + r, y + h); g.quadraticCurveTo(x, y + h, x, y + h - r); g.lineTo(x, y + r); g.quadraticCurveTo(x, y, x + r, y); g.closePath(); }

/* --- 라이더(뒷모습) : 단위 m, y는 위쪽 --- */
function drawRider(g, x, y, s, r) {
  const ph = r.phase || 0, a = r.alpha || 1, col = r.color || '#ff8a1f';
  const sway = Math.sin(ph) * 0.012 * (r.effort || 0.5);
  g.save(); g.translate(x, y); g.scale(s, -s); if (a < 1) g.globalAlpha = a;
  // 그림자
  g.fillStyle = 'rgba(0,0,0,.28)'; g.beginPath(); g.ellipse(0, 0, 0.42, 0.07, 0, 0, 6.3); g.fill();
  // 뒷바퀴
  g.fillStyle = '#15171a'; rr(g, -0.03, 0, 0.06, 0.70, 0.03); g.fill();
  g.fillStyle = '#3a3f46'; g.fillRect(-0.012, 0.08, 0.024, 0.54);
  // 핸들바 · 안장
  g.fillStyle = '#1b1d21'; g.fillRect(-0.22, 1.0, 0.44, 0.035);
  // 다리
  const fl = 0.36 + 0.17 * Math.sin(ph), fr = 0.36 - 0.17 * Math.sin(ph);
  const leg = (sx, fy) => {
    const kn = fy + 0.36;
    g.fillStyle = r.ghost ? col : '#e7b58f'; rr(g, sx - 0.05, fy + 0.03, 0.10, kn - fy, 0.045); g.fill();      // 종아리
    g.fillStyle = r.ghost ? col : '#16181c'; quad(g, sx - 0.065, kn - 0.04, sx + 0.065, kn - 0.04, sx * 0.9 + 0.085, 0.98, sx * 0.9 - 0.085, 0.98); // 허벅지(빕)
    g.fillStyle = r.ghost ? col : '#f2f2f2'; rr(g, sx - 0.055, fy - 0.035, 0.11, 0.085, 0.03); g.fill();        // 신발
  };
  leg(-0.115, fl); leg(0.115, fr);
  g.translate(sway, 0);
  // 엉덩이
  g.fillStyle = r.ghost ? col : '#16181c'; rr(g, -0.185, 0.86, 0.37, 0.22, 0.09); g.fill();
  // 팔
  g.fillStyle = r.ghost ? col : '#e7b58f';
  quad(g, -0.235, 1.30, -0.17, 1.32, -0.185, 1.02, -0.245, 1.02); quad(g, 0.235, 1.30, 0.17, 1.32, 0.185, 1.02, 0.245, 1.02);
  // 상체(저지)
  g.fillStyle = col; g.beginPath(); g.moveTo(-0.17, 1.0); g.lineTo(0.17, 1.0); g.lineTo(0.225, 1.33); g.quadraticCurveTo(0, 1.47, -0.225, 1.33); g.closePath(); g.fill();
  g.fillStyle = 'rgba(255,255,255,.22)'; g.fillRect(-0.1, 1.04, 0.2, 0.05);        // 뒷주머니
  g.fillStyle = 'rgba(0,0,0,.18)'; quad(g, 0, 1.0, 0.17, 1.0, 0.225, 1.33, 0.02, 1.42);
  // 소매
  g.fillStyle = col; quad(g, -0.25, 1.31, -0.16, 1.36, -0.165, 1.2, -0.245, 1.18); quad(g, 0.25, 1.31, 0.16, 1.36, 0.165, 1.2, 0.245, 1.18);
  // 머리 · 헬멧
  g.fillStyle = r.ghost ? col : '#e7b58f'; g.fillRect(-0.04, 1.38, 0.08, 0.08);
  g.fillStyle = r.ghost ? col : (r.helmet || '#f4f4f4'); g.beginPath(); g.ellipse(0, 1.53, 0.108, 0.115, 0, 0, 6.3); g.fill();
  if (!r.ghost) { g.fillStyle = 'rgba(0,0,0,.25)'; g.fillRect(-0.085, 1.47, 0.17, 0.02); g.fillRect(-0.016, 1.5, 0.032, 0.13); }
  g.restore();
}

/* --- 길가 사물 그림 --- */
const SPR = {};
function getSprite(key) {
  let s = SPR[key]; if (s) return s;
  const mk = (w, h, fn) => { const c = document.createElement('canvas'); c.width = w; c.height = h; fn(c.getContext('2d'), w, h); return { img: c, aspect: w / h }; };
  const blob = (g, cx, cy, r, c) => { g.fillStyle = c; g.beginPath(); g.arc(cx, cy, r, 0, 6.3); g.fill(); };
  const tree = (dark, mid, light) => mk(200, 260, (g, w, h) => {
    g.fillStyle = '#6b4a2f'; g.fillRect(90, 150, 20, 110);
    blob(g, 70, 120, 58, dark); blob(g, 135, 125, 55, dark); blob(g, 100, 80, 68, mid); blob(g, 78, 62, 40, light); blob(g, 130, 95, 34, mid);
  });
  const pine = (snow) => mk(160, 300, (g, w, h) => {
    g.fillStyle = '#5a3f2a'; g.fillRect(72, 240, 16, 60);
    for (let k = 0; k < 4; k++) {
      const y = 20 + k * 60, hw = 34 + k * 14;
      g.fillStyle = k % 2 ? '#2f6b4a' : '#2a6044'; g.beginPath(); g.moveTo(80, y - 20); g.lineTo(80 + hw, y + 78); g.lineTo(80 - hw, y + 78); g.fill();
      if (snow) { g.fillStyle = '#f2f7fb'; g.beginPath(); g.moveTo(80, y - 20); g.lineTo(80 + hw * 0.5, y + 28); g.lineTo(80 + hw * 0.2, y + 20); g.lineTo(80, y + 32); g.lineTo(80 - hw * 0.25, y + 20); g.lineTo(80 - hw * 0.5, y + 28); g.fill(); }
    }
  });
  const rock = (snow) => mk(200, 130, (g, w, h) => {
    g.fillStyle = '#7d8590'; g.beginPath(); g.moveTo(8, 130); g.lineTo(40, 40); g.lineTo(100, 8); g.lineTo(165, 50); g.lineTo(194, 130); g.fill();
    g.fillStyle = '#9aa2ad'; g.beginPath(); g.moveTo(40, 40); g.lineTo(100, 8); g.lineTo(110, 70); g.lineTo(60, 90); g.fill();
    if (snow) { g.fillStyle = '#f4f8fc'; g.beginPath(); g.moveTo(40, 40); g.lineTo(100, 8); g.lineTo(165, 50); g.lineTo(128, 44); g.lineTo(100, 58); g.lineTo(70, 40); g.fill(); }
  });
  const arch = (text, bg, fg, checker) => mk(640, 510, (g, w, h) => {
    g.fillStyle = '#e9edf2'; g.fillRect(30, 90, 26, 420); g.fillRect(584, 90, 26, 420);
    g.fillStyle = '#b9c1cc'; g.fillRect(50, 90, 6, 420); g.fillRect(604, 90, 6, 420);
    g.fillStyle = bg; rr(g, 14, 10, 612, 120, 16); g.fill();
    if (checker) { g.save(); rr(g, 14, 10, 612, 120, 16); g.clip(); for (let cx = 0; cx < 31; cx++) for (let cy = 0; cy < 6; cy++) if ((cx + cy) % 2) { g.fillStyle = '#111'; g.fillRect(14 + cx * 20, 10 + cy * 20, 20, 20); } g.restore(); g.fillStyle = bg; rr(g, 150, 32, 340, 76, 12); g.fill(); }
    g.fillStyle = fg; g.font = '900 64px system-ui, sans-serif'; g.textAlign = 'center'; g.textBaseline = 'middle'; g.fillText(text, 320, 73);
  });
  if (key === 'tree') s = tree('#2f7d43', '#3f9a52', '#62b96a');
  else if (key === 'tree2') s = mk(120, 300, (g) => { g.fillStyle = '#6b4a2f'; g.fillRect(54, 200, 12, 100); g.fillStyle = '#35894a'; g.beginPath(); g.ellipse(60, 120, 46, 118, 0, 0, 6.3); g.fill(); g.fillStyle = '#56ad62'; g.beginPath(); g.ellipse(48, 95, 24, 76, 0, 0, 6.3); g.fill(); });
  else if (key === 'treeA') s = tree('#b5532a', '#d9772b', '#f0a13a');
  else if (key === 'treeB') s = tree('#8a7a2a', '#c7a02e', '#e8c64a');
  else if (key === 'pine') s = pine(false);
  else if (key === 'pineS') s = pine(true);
  else if (key === 'rock') s = rock(false);
  else if (key === 'rockS') s = rock(true);
  else if (key === 'bush') s = mk(200, 110, (g) => { blob(g, 55, 70, 45, '#3c8c4a'); blob(g, 145, 72, 42, '#3c8c4a'); blob(g, 100, 55, 50, '#4fa65a'); });
  else if (key === 'bushA') s = mk(200, 110, (g) => { blob(g, 55, 70, 45, '#9a8a35'); blob(g, 145, 72, 42, '#8f7f30'); blob(g, 100, 55, 50, '#b7a33f'); });
  else if (key === 'reed') s = mk(120, 160, (g) => { g.strokeStyle = '#7fae5a'; g.lineWidth = 5; g.lineCap = 'round'; for (let k = 0; k < 9; k++) { g.beginPath(); g.moveTo(20 + k * 10, 160); g.quadraticCurveTo(20 + k * 10 + (k % 2 ? 12 : -10), 90, 14 + k * 11.5, 14 + (k * 37 % 50)); g.stroke(); } g.fillStyle = '#c9b27a'; for (let k = 1; k < 9; k += 2) { g.beginPath(); g.ellipse(14 + k * 11.5, 16 + (k * 37 % 50), 4, 13, 0, 0, 6.3); g.fill(); } });
  else if (key === 'lamp') s = mk(110, 520, (g) => { g.fillStyle = '#4b5563'; g.fillRect(14, 40, 10, 480); g.fillRect(14, 34, 80, 9); g.fillStyle = '#fff3c4'; rr(g, 66, 43, 34, 12, 5); g.fill(); g.fillStyle = '#374151'; g.fillRect(8, 500, 22, 20); });
  else if (key === 'post') s = mk(30, 110, (g) => { g.fillStyle = '#f5f5f5'; rr(g, 6, 0, 18, 110, 6); g.fill(); g.fillStyle = '#e5484d'; g.fillRect(6, 16, 18, 18); });
  else if (key === 'guard') s = mk(210, 60, (g) => { g.fillStyle = '#9aa2ad'; g.fillRect(10, 22, 12, 38); g.fillRect(188, 22, 12, 38); g.fillStyle = '#cdd3da'; g.fillRect(0, 12, 210, 20); g.fillStyle = '#aeb5bf'; g.fillRect(0, 20, 210, 4); });
  else if (key === 'fence') s = mk(210, 60, (g) => { g.fillStyle = '#8b6a45'; for (const x of [8, 190]) g.fillRect(x, 4, 12, 56); g.fillStyle = '#a07c52'; g.fillRect(0, 14, 210, 8); g.fillRect(0, 36, 210, 8); });
  else if (key === 'bench') s = mk(200, 100, (g) => { g.fillStyle = '#8b6a45'; g.fillRect(10, 20, 180, 14); g.fillRect(10, 44, 180, 14); g.fillStyle = '#4b5563'; g.fillRect(24, 58, 10, 42); g.fillRect(166, 58, 10, 42); });
  else if (key === 'lampN') s = mk(260, 560, (g) => { const rg = g.createRadialGradient(150, 70, 4, 150, 70, 110); rg.addColorStop(0, 'rgba(255,225,150,.75)'); rg.addColorStop(1, 'rgba(255,225,150,0)'); g.fillStyle = rg; g.fillRect(40, 0, 220, 190); g.fillStyle = '#2b3040'; g.fillRect(64, 70, 10, 490); g.fillRect(64, 64, 90, 9); g.fillStyle = '#fff1c4'; rr(g, 128, 72, 40, 12, 5); g.fill(); })
  else if (key.startsWith('bld')) s = mk(220, 520, (g, w, h) => { const r = rng(hashStr(key)), top = r() * 120; g.fillStyle = ['#1b2038', '#20253f', '#171c33'][key.charCodeAt(3) % 3]; g.fillRect(0, top, w, h - top); g.fillStyle = '#12162b'; g.fillRect(0, top, w, 8); for (let y = top + 22; y < h - 40; y += 30) for (let x = 14; x < w - 24; x += 32) { g.fillStyle = r() < 0.42 ? (r() < 0.7 ? '#ffd98a' : '#bfe3ff') : '#2a3052'; g.fillRect(x, y, 18, 16); } g.fillStyle = '#ff5a7a'; g.fillRect(20, h - 34, w - 40, 6); })
  else if (key.startsWith('barrier')) s = mk(240, 100, (g) => { g.fillStyle = { R: '#d9434a', W: '#d7dbe2', B: '#2563d9' }[key[7]]; rr(g, 2, 10, 236, 76, 8); g.fill(); g.fillStyle = 'rgba(255,255,255,.2)'; g.fillRect(2, 18, 236, 10); g.fillStyle = '#4b5563'; g.fillRect(14, 86, 14, 14); g.fillRect(212, 86, 14, 14); })
  else if (key === 'treeN') s = tree('#12392a', '#17463a', '#1f5a4a');
  else if (key === 'arch:finish') s = arch('FINISH', '#ffffff', '#111', true);
  else if (key === 'arch:sprint') s = arch('SPRINT', '#22b07d', '#fff');
  else if (key === 'arch:kom') s = arch('KOM', '#e5484d', '#fff');
  else if (key === 'arch:end') s = arch('구간 끝', '#ffffff', '#111', true);
  else if (key.startsWith('sign:')) s = mk(170, 230, (g) => { g.fillStyle = '#6b7280'; g.fillRect(80, 90, 10, 140); g.fillStyle = '#1f6feb'; rr(g, 4, 4, 162, 92, 12); g.fill(); g.fillStyle = '#fff'; g.font = '800 44px system-ui, sans-serif'; g.textAlign = 'center'; g.textBaseline = 'middle'; g.fillText(key.slice(5), 85, 52); });
  else s = mk(4, 4, () => { });
  SPR[key] = s; return s;
}

/* --- 코스에 풍경 배치 --- */
function buildScenery(rt) {
  const r = rng(hashStr(rt.id) + 7), n = rt.n, th = rt.def.theme, T = THEMES[th], spr = new Array(n), gcol = new Array(n);
  const add = (i, k, o, h) => { (spr[i] || (spr[i] = [])).push({ k, o, h }); };
  const span = Math.max(1, rt.maxE - rt.minE);
  for (let i = 0; i < n; i++) {
    const band = ((i / 3) | 0) & 1, e = (rt.elev[i] - rt.minE) / span;
    if (th === 'alpine') {
      const base = T.grass[band], t = clamp((e - 0.4) / 0.35, 0, 1), u = clamp((e - 0.78) / 0.17, 0, 1);
      const a = hex2rgb(base), rock = band ? [121, 128, 120] : [128, 134, 126], snow = band ? [236, 242, 247] : [244, 248, 252];
      const m = a.map((c, k) => lerp(lerp(c, rock[k], t), snow[k], u));
      gcol[i] = '#' + m.map(c => Math.round(c).toString(16).padStart(2, '0')).join('');
    } else gcol[i] = T.grass[band];
    if (i % 10 === 0) { add(i, 'post', -1.1, 0.9); add(i, 'post', 1.1, 0.9); }
    if (th === 'river') {
      if (i % 30 === 15) add(i, 'lamp', -1.22, 5.6);
      if (r() < 0.085) add(i, r() < 0.65 ? 'tree' : 'tree2', -(1.9 + r() * 5), 5 + r() * 3.5);
      if (r() < 0.05) add(i, 'tree', -(7 + r() * 11), 6 + r() * 4);
      if (r() < 0.08) add(i, 'bush', -(1.4 + r() * 2.2), 0.8 + r() * 0.7);
      if (r() < 0.14) add(i, 'reed', 1.3 + r() * 0.22, 1.1 + r() * 0.7);
      if (r() < 0.06) add(i, r() < 0.5 ? 'tree2' : 'tree', 9.6 + r() * 7, 6 + r() * 4);
      if (i % 160 === 80) add(i, 'bench', -1.5, 0.95);
    } else if (th === 'night') {
      if (i % 2 === 0) { const k = 'barrier' + 'RWB'[(i / 2) % 3]; add(i, k, -1.44, 1.0); add(i, k, 1.44, 1.0); }
      if (i % 14 === 7) { add(i, 'lampN', -1.5, 7); add(i, 'lampN', 1.9, 7); }
      for (const side of [-1, 1]) {
        if (r() < 0.07) add(i, 'bld' + Math.floor(r() * 6), side * (3.2 + r() * 2.5), 14 + r() * 16);
        if (r() < 0.04) add(i, 'bld' + Math.floor(r() * 6), side * (7 + r() * 8), 22 + r() * 22);
        if (r() < 0.03) add(i, 'treeN', side * (2.3 + r() * 1), 4 + r() * 2);
      }
    } else if (th === 'hills') {
      if (i % 2 === 0) add(i, 'fence', -1.72, 1.15);
      for (const side of [-1, 1]) {
        if (r() < 0.07) add(i, r() < 0.55 ? 'treeA' : 'treeB', side * (1.8 + r() * 5), 4.5 + r() * 3.5);
        if (r() < 0.035) add(i, r() < 0.5 ? 'treeA' : 'tree', side * (7 + r() * 12), 6 + r() * 4);
        if (r() < 0.06) add(i, 'bushA', side * (1.5 + r() * 3), 0.8 + r() * 0.8);
        if (r() < 0.015) add(i, 'rock', side * (2 + r() * 6), 0.8 + r() * 1.2);
      }
    } else {
      const outer = rt.curve[i] >= 0 ? -1 : 1;
      if (i % 2 === 0 && Math.abs(rt.grade[i]) > 0.02) add(i, 'guard', outer * 1.56, 0.85);
      for (const side of [-1, 1]) {
        const dens = e < 0.45 ? 0.11 : e < 0.75 ? 0.05 : 0.012;
        if (r() < dens) add(i, e > 0.55 ? 'pineS' : 'pine', side * (1.9 + r() * 6), 5 + r() * 5);
        if (r() < dens * 0.5) add(i, e > 0.55 ? 'pineS' : 'pine', side * (8 + r() * 12), 7 + r() * 5);
        if (r() < 0.03 + e * 0.05) add(i, e > 0.7 ? 'rockS' : 'rock', side * (1.7 + r() * 7), 0.8 + r() * 2.2);
      }
    }
  }
  const at = m => Math.floor((((m % rt.len) + rt.len) % rt.len) / SEG) % n;
  const AH = 6.6;
  add(0, 'arch:finish', 0, AH);
  for (const t of rt.def.timed) { add(at(t.start), 'arch:' + t.type, 0, AH); add(at(t.start + t.len), 'arch:end', 0, AH); }
  for (let km = 1; km * 1000 < rt.len - 100; km++) add(at(km * 1000), 'sign:' + km + ' km', -1.32, 2.6);
  rt.spr = spr; rt.gcol = gcol;
}
