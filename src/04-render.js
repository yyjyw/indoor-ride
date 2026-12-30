/* ===== 입체 도로 화면 ===== */
const ROAD_W = 3.4, DRAW_MAX = 320, CAM_H = 2.5, CAM_BACK = 6.2, DEPTH = 1.235;
const T_IN = 1.3, T_OUT = 13;   // 길옆 지형: 길 폭의 1.3배 지점부터 13배 지점까지 기울어진다 (그 바깥은 같은 높이)

const THEMES = {
  river: {
    sky: ['#3f93df', '#bfe4f8'], haze: '#cfe7f3', grass: ['#63b356', '#5aa94e'], road: ['#5b6068', '#565b63'], shoulder: ['#8f9a7a', '#8a9575'], line: '#f3f3ee', center: '#f2c230',
    water: ['#3f8fc8', '#4697cf'], far: '#8fb0cb', near: '#4c8f63', sun: [0.76, 0.25, '#fff7d6'], cloud: '#ffffff', city: true
  },
  hills: {
    sky: ['#e8743f', '#ffdca3'], haze: '#ffdcb0', grass: ['#93a84c', '#8a9f45'], road: ['#5d5952', '#58544e'], shoulder: ['#a8996b', '#a29365'], line: '#f5efe2', center: '#f2c230',
    far: '#8d6a80', near: '#6c7a3c', sun: [0.3, 0.72, '#fff1c4'], cloud: '#ffd9c2'
  },
  alpine: {
    sky: ['#2a66b8', '#b3d7f3'], haze: '#d7e7f3', grass: ['#5c9a58', '#559252'], road: ['#676b72', '#62666d'], shoulder: ['#8d9388', '#878d82'], line: '#f6f6f6', center: '#f2c230',
    far: '#8ea4c2', near: '#476a5a', sun: [0.2, 0.2, '#ffffff'], cloud: '#ffffff', snow: true
  },
  blossom: {
    sky: ['#6fb2e8', '#e6f1fb'], haze: '#e9eef5', grass: ['#7cba5a', '#73b152'], road: ['#5e6168', '#595c63'], shoulder: ['#a9a48e', '#a39e88'], line: '#f4f4f0', center: '#f2c230',
    far: '#9db7cf', near: '#6a9a6a', sun: [0.7, 0.3, '#fffbe6'], cloud: '#ffffff', city: true, petals: true
  },
  forest: {
    sky: ['#4f9bd9', '#cfe8f7'], haze: '#d6e6ee', grass: ['#4f9a4d', '#489246'], road: ['#5f636a', '#5a5e65'], shoulder: ['#7f8a72', '#79846c'], line: '#f4f4f0', center: '#f2c230',
    far: '#7fa0b9', near: '#3f7a52', sun: [0.25, 0.3, '#fffbe6'], cloud: '#ffffff', city: true
  },
  coast: {
    sky: ['#3aa0e8', '#cdeeff'], haze: '#d5ecf7', grass: ['#8cae5a', '#84a653'], road: ['#5a5d64', '#55585f'], shoulder: ['#44464c', '#3f4147'], line: '#f4f4f0', center: '#f2c230',
    water: ['#1f7fbf', '#2688c8'], waterW: 70, far: '#8fb4cf', near: '#5d8f6a', sun: [0.6, 0.25, '#fffbe6'], cloud: '#ffffff'
  },
  night: {
    sky: ['#070b1f', '#2a2f63'], haze: '#23284f', grass: ['#18242c', '#15202a'], road: ['#3b3e47', '#373a43'], shoulder: ['#2a2d36', '#272a33'], line: '#e6e6e6', center: '#f2c230',
    far: '#151a3a', near: '#0f1430', sun: [0.72, 0.62, '#f3f1e4'], cloud: '#3b4170', city: true, night: true
  }
};

const R = {
  c: null, g: null, W: 0, H: 0, f: 0, px: 1, draw: DRAW_MAX, sky: 0, pitch: 0, route: null, theme: null, layers: [], spr: {}, mix: new Map(),
  sx: new Float32Array(DRAW_MAX + 2), sy: new Float32Array(DRAW_MAX + 2), sw: new Float32Array(DRAW_MAX + 2), zc: new Float32Array(DRAW_MAX + 2), xw: new Float32Array(DRAW_MAX + 2),
  dyn: [], ms: 16, slow: 0,
  g3: false, c3: null, cT: null, gT: null, no3d: false, q3: 0, fint: 16, slow3: 0, slowN: 0, gaps: 0, at33: 0, cap30: false, lock3d: false,   // 가벼운 3D(WebGL) 화면: 04b-gl.js
  t3: false, cH: null, noT3: false, qH: 0,                                                          // 고급 3D(three.js) 화면: 04c-three.js

  init(canvas) { this.c = canvas; this.g = canvas.getContext('2d', { alpha: false }); for (let i = 0; i <= DRAW_MAX; i++) this.dyn.push([]); },

  resize() {
    const w = this.c.clientWidth, h = this.c.clientHeight; if (!w || !h) return;
    let s = Math.min(window.devicePixelRatio || 1, 2.7); if (w * s > 1920) s = 1920 / w;      // 폰의 촘촘한 화면에서 흐릿하지 않게(예전 1500). 느리면 화질 단계가 내려가며 0.75배·0.6배가 된다
    this.c.width = Math.round(w * s); this.c.height = Math.round(h * s);
    this.W = this.c.width; this.H = this.c.height; this.px = s;
    this.f = DEPTH * Math.max(Math.min(this.W, this.H * 1.7), this.H * 1.25) / 2;      // 가로로 아주 긴 화면(폰 가로)은 시야를 넓혀, 내 라이더가 아래 계기판에 가려지지 않게 한다
    if (this.cT) { this.cT.width = this.W; this.cT.height = this.H; }
    if (this.c3) { const q = this.q3 ? 0.6 : 1; this.c3.width = Math.round(this.W * q); this.c3.height = Math.round(this.H * q); }
    if (this.cH && T3.ok) { try { T3.resize(this.W, this.H); } catch (e) { console.warn('고급 3D 크기 바꾸기 오류: ' + e.message); if (this.t3 && this.route) this.fall3d(); else this.noT3 = true; } }
    if (this.theme) this.buildLayers();
  },

  // 3D 화면 켜기·끄기. 설정(gfx)이 'lite' 가 아니면 고급 3D(three.js)를 먼저 써 보고, 안 되면 가벼운 3D(G3), 그것도 안 되면 2D.
  // 겹쳐 놓는 캔버스(고급 3D, 가벼운 3D, 맨 위의 이름표·바람)는 처음 쓸 때 만든다. 3D 를 못 쓰면 false.
  use3d(on) {
    const mk = () => { const c = document.createElement('canvas'); c.style.cssText = 'position:absolute;inset:0;width:100%;height:100%;display:block;pointer-events:none'; return c; };
    const lite = Store.d.settings.gfx === 'lite' || this.rest();
    if (on && !this.cT) { const cT = this.cT = mk(); this.c.insertAdjacentElement('afterend', cT); this.gT = cT.getContext('2d'); cT.width = this.W; cT.height = this.H; }
    if (on && !lite && !this.cH && !this.noT3) {
      const cH = mk(); this.c.insertAdjacentElement('afterend', cH); let ok = false;
      try { ok = typeof T3 !== 'undefined' && T3.init(cH); } catch (e) { console.warn('고급 3D 를 켜지 못했습니다: ' + e.message); }
      if (ok) { this.cH = cH; cH.addEventListener('webglcontextlost', e => { e.preventDefault(); T3.ok = false; this.noT3 = this.gone = true; T3Photo.lost(); if (this.t3) this.fall3d(); });
        cH.addEventListener('webglcontextrestored', () => { if (!this.gone) return; this.gone = false; T3.ok = true; this.noT3 = false; for (const o of [...T3.riders, ...(T3.meetO || [])]) if (o) T3.unsnap(o); const go = Game.running && Game.ride; T3Photo.ready(go && go.rt.def).then(() => { if (!this.gone) this.back3d(); }); }); }      // 그래픽 칩이 돌아오면 사진을 다시 올리고 고급 3D 로 되돌아간다(그동안은 가벼운 3D 로 달린다)
      else { cH.remove(); this.noT3 = true; }
    }
    this.t3 = !!(on && !lite && this.cH && T3.ok && !this.noT3);
    if (on && !this.t3 && !this.c3 && !this.no3d) {
      const c3 = mk(); this.c.insertAdjacentElement('afterend', c3);
      if (G3.init(c3)) { this.c3 = c3; c3.width = this.W; c3.height = this.H; c3.addEventListener('webglcontextlost', e => { e.preventDefault(); G3.ok = false; this.no3d = true; this.use3d(false); });
        c3.addEventListener('webglcontextrestored', () => { if (G3.init(c3)) { this.no3d = false; this.back3d(); } }); }
      else { c3.remove(); this.no3d = true; }
    }
    this.g3 = !!(on && !this.t3 && this.c3 && G3.ok);
    if (this.cH) this.cH.style.display = this.t3 ? 'block' : 'none';
    if (this.c3) this.c3.style.display = this.g3 ? 'block' : 'none';
    if (this.cT) this.cT.style.display = this.t3 || this.g3 ? 'block' : 'none'; this.vig();
    return this.t3 || this.g3;
  },
  // 화면 가장자리를 살짝 어둡게: 단계 0 은 후처리가 하고, 후처리가 없는 단계 1~3 은 맨 위 캔버스의 바탕으로 한 겹 얹는다
  vig() { if (this.cT) { const b = this.t3 && !T3.fb ? 'radial-gradient(ellipse 72% 72% at 50% 50%, rgba(6,14,34,0) 58%, rgba(6,14,34,.14) 100%)' : ''; if (this._vg !== b) this.cT.style.background = this._vg = b; } },
  // 끊겼던 GPU 연결이 돌아왔을 때: 달리는 중이면 장면을 다시 만든다
  back3d() { if (typeof Game !== 'undefined' && Game.running && Game.ride && Store.d.settings.gfx !== '2d') { this.setRoute(Game.ride.rt); this.resize(); if (typeof UI !== 'undefined' && UI.gfxLabel) UI.gfxLabel(); } },
  // 지금 코스의 3D 장면을 만든다. 고급 3D 를 못 만들면 가벼운 3D 로, 그것도 안 되면 2D 로.
  build3d() {
    const rt = this.route; this.q3 = 0; this.fint = this.cap30 ? 33 : 16; this.slow3 = this.slowN = 0; this.goLv = null;
    if (this.t3) {
      try { const gq = Store.d.settings.gq; this.qH = gq === 'best' ? 0 : gq === 'smooth' ? 2 : gq === 'light' ? 3 : this.autoLv(); this.lv0 = this.qH; T3.level(this.qH);      // 화질을 직접 골랐으면 그 단계에서(선명하게 0 · 부드럽게 2 · 가볍게 3), 자동이면
        T3.camMode = Store.d.settings.cam | 0; T3.resize(this.W, this.H); T3.setRoute(rt, this.theme); }      // 지난번에 이 기기에서 내려간 단계에서 시작한다(폰·태블릿은 1 부터)
      catch (e) { console.warn('고급 3D 장면을 만들지 못해 가벼운 화면으로 그립니다: ' + e.message); this.noT3 = true; this.use3d(true); }
    }
    if (this.g3) {
      try { G3.setRoute(rt, this.theme); this.resize(); }
      catch (e) { console.warn('3D 지형을 만들지 못해 2D 로 그립니다: ' + e.message); this.no3d = true; this.use3d(false); }
    }
  },
  // 자동 화질의 시작 단계. 열·절전 때문에 하루 느렸던 기기가 낮은 단계에 굳지 않게, 사흘에 한 번은 한 단계 위에서 시작해 본다(1분을 버티면 그 단계로 올린다)
  autoLv() {
    const S = Store.d.settings, base = T3.mobile ? 1 : 0, lv = clamp(Math.max(base, S.t3lv | 0), 0, 4); this.tryLv = 0;
    if (lv > base && !this.lock3d && Date.now() - (S.t3try || 0) > 3 * 864e5) { S.t3try = Date.now(); this.tryLv = performance.now() + 60000; return lv - 1; }
    return Math.min(lv, 3);
  },
  // 가장 낮은 단계로도 느려서 가벼운 3D 까지 내려간 기기(t3lv 4)는 다음부터 처음부터 가벼운 3D 로 켠다. 사흘에 한 번은 고급 3D 를 다시 시험해 본다(autoLv). 화질을 직접 고르면 따르지 않는다
  rest() { const S = Store.d.settings; return !this.lock3d && !S.gq && (S.t3lv | 0) > 3 && Date.now() - (S.t3try || 0) < 3 * 864e5; },
  // 화면이 느린지 잰다: 프레임 간격(고르게 한 값 fint)이 lim ms 를 넘는 상태가 hold ms 넘게 이어지면 true. 장수로 세면 느린 기기일수록 오래 걸려서 시간으로 센다
  lag(lim, hold) {
    const tn = performance.now(), iv = tn - (this.lastT || tn); this.lastT = tn; this.gaps = iv >= 400 ? this.gaps + 1 : 0;
    const t = iv < 400 ? iv : this.gaps > 3 ? 400 : 0; if (t > 0) this.fint = this.fint * 0.96 + t * 0.04; if (this.cap30 && this.fint < 25) this.cap30 = false;      // 0.4초 넘는 간격 하나는 일시정지나 가려짐 뒤의 첫 장이다. 네 번 이어지면 정말 느린 기기다
    if (this.lock3d || !(this.fint > lim)) { this.slow3 = this.slowN = 0; return false; }
    this.slow3 += t; return ++this.slowN > 8 && this.slow3 > hold;
  },
  // 가장 가볍게 그려도 33 ms 그대로가 이어지면 기기가 느린 것이 아니라 화면이 초당 30장으로 묶인 것이다(기기의 절전 모드). 그러면 화질을 낮춘 것이 헛일이므로 되돌린다
  at30(on) { this.at33 = on && !this.cap30 && !Batt.slow() && this.fint > 32 && this.fint < 34.8 ? this.at33 + 1 : 0; return this.at33 > 120; },
  // 고급 3D 를 더 쓸 수 없을 때(느림·오류·GPU 끊김) 가벼운 화면으로 내려간다
  fall3d(msg) { this.noT3 = true; this.fell = true; this.use3d(true); this.build3d(); if (typeof UI !== 'undefined' && UI.gfxLabel) UI.gfxLabel(); if (msg && typeof Game !== 'undefined' && Game.toast) Game.toast(this.g3 ? '기기에 맞춰 가벼운 3D 화면으로 바꿨어요' : '기기에 맞춰 가벼운 2D 화면으로 바꿨어요'); },

  setRoute(rt) {
    this.route = rt; this.theme = THEMES[rt.def.theme]; this.mix.clear(); this.sky = 0; this.pitch = 0; this.bgY = null; this.draw = DRAW_MAX;
    if (!rt.spr) buildScenery(rt);
    this.buildLayers();
    this.vid = Vid.want() && Vid.open(rt); if (this.vid) { this.use3d(false); return; } Vid.close();      // 실사 영상 화면: 08-video.js
    if (this.use3d(Store.d.settings.gfx !== '2d')) this.build3d();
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
    if (this.vid) return Vid.frame(v);
    let g = this.g; const g0 = g, W = this.W, H = this.H, rt = this.route, th = this.theme, N = rt.n, L = rt.len, f = this.f, draw = this.g3 ? DRAW_MAX : this.draw;
    if (this.t3) {      // 고급 3D: 장면 전체를 three.js 가 그리고, 맨 위 캔버스에는 이름표·바람만
      {      // 초당 48장 아래가 이어지면 단계를 내린다: 후처리 끔 → 해상도 0.75 → 해상도 0.6·그림자 끔. 그래도 초당 25장이 안 되면 가벼운 3D 로
        const gq = Store.d.settings.gq, cap = this.cap30 || Batt.slow(), q = typeof Game !== 'undefined' && Game.ride, show = q && (q.ini || q.fin3), lim = this.qH > 2 ? (show ? 60 : 40) : gq === 'best' || cap || show ? 45 : 21, slow = this.lag(lim, 2200), tn = this.lastT;      // cap: 화면이 초당 30장으로 묶여 있다(절전 모드인 기기, 배터리 아끼기). 「선명하게」를 골랐으면 초당 22장 아래로 떨어질 때만 단계를 내린다. show: 출발·완주 장면은 다 모여서 가장 무겁지만 몇 초뿐이라, 그것 때문에 달리는 내내 화질이 내려가지 않게 너그럽게 본다
        if (this.tryLv && tn > this.tryLv && !this.slow3) { this.tryLv = 0; Store.d.settings.t3lv = this.qH; Store.d.settings.t3try = 0; Store.save(); }      // 한 단계 위에서 1분을 버텼다 → 그 단계로 올리고, 다음 라이드에 또 한 단계 올려 본다
        if (this.at30(!this.lock3d && !gq && this.qH === 3 && this.lv0 < 3)) { this.cap30 = true; this.fint = 33; this.qH = this.lv0; T3.level(this.qH); T3.resize(W, H); Store.d.settings.t3lv = this.qH; Store.save(); }
        if (slow && !this.goLv) { const far = this.fint / lim; this.goLv = { n: Math.min(4, this.qH + (this.qH > 2 ? 1 : far > 4 ? 3 : far > 1.7 ? 2 : 1)), t: this.qH > 2 || this.fint > 110 ? 0 : tn + 6000 }; if (this.qH < 3 && this.goLv.n > 3) this.goLv.n = 3; }      // 조금 느리면 한 단계, 많이 느리면 두세 단계를 한 번에 내린다(하나씩 내리면 느린 기기에서는 오래 끊긴다)
        if (this.goLv && (tn > this.goLv.t || T3.warmLv(this.goLv.n))) {      // 그 단계의 셰이더가 준비되면 바꾼다(아주 느린 기기는 기다리지 않고 바로, 길어도 6초)
          const end = this.goLv.n > 3; this.slow3 = this.slowN = 0; this.fint = cap ? 33 : 16; this.tryLv = 0;
          if (!end) { this.qH = this.goLv.n; T3.level(this.qH); T3.resize(W, H); } this.goLv = null;
          if (!gq) { Store.d.settings.t3lv = end ? 4 : this.qH; if (end) Store.d.settings.t3try = Date.now(); Store.save(); }
          if (end) { this.fall3d(true); return this.frame(v); }
        }
      }
      const hyF = H > W * 1.2 ? 0.5 : W > H * 1.9 ? 0.4 : 0.44;
      try { T3.draw(v, hyF, f); } catch (e) { console.warn('고급 3D 그리기 오류: ' + e.message); this.fall3d(true); return this.frame(v); }
      this.vig(); g = this.g = this.gT; g.clearRect(0, 0, W, H);
      const tg = T3.tags.sort((a, b) => a.rel - b.rel), boxes = [];      // 이름표는 가까운 순서로 3개까지, 서로 겹치는 것은 건너뛴다
      for (const d of tg) {
        if (boxes.length >= (d.ini ? 9 : 3)) break; if (!d.ini && (d.rel < 3 || d.rel > 90)) continue;      // 출발 장면에서는 선수들을 모두 소개한다
        const t = this.tagPic(d.r, d.sc), fs = t.fs, hw = t.w / 2 + 3 * this.px;
        if (boxes.some(b => Math.abs(b.x - d.x) < b.hw + hw && Math.abs(b.y - d.y) < fs * 1.7)) continue;
        boxes.push({ x: d.x, y: d.y, hw }); this.tag(d.x, d.y, d.r, d.sc);
      }
      if (!T3.finB) this.wind(v, H * hyF); if (th.petals && !T3.airOn) this.petals(v);      // 꽃잎은 3D 화면이 직접 날린다
      this.g = g0; return;
    }
    if (this.g3 && !this.lock3d) {      // 3D 가 느리면(초당 36장 아래가 몇 초 이어지면) 먼저 해상도를 낮추고, 그래도 초당 24장이 안 되면 2D 로 돌아간다
      const cap = this.cap30 || Batt.slow(); if (this.at30(this.q3)) { this.cap30 = true; this.fint = 33; this.q3 = 0; this.resize(); }
      if (this.lag(this.q3 || cap ? 42 : 28, 2500)) { this.slow3 = this.slowN = 0; this.fint = cap ? 33 : 16; if (!this.q3) { this.q3 = 1; this.resize(); } else { this.use3d(false); this.fell = true; if (typeof Game !== 'undefined' && Game.toast) Game.toast('기기에 맞춰 가벼운 2D 화면으로 바꿨어요'); } }
    }
    const camZ = ((v.camZ % L) + L) % L, base = Math.floor(camZ / SEG), frac = camZ - base * SEG;
    const camY = elevAt(rt, camZ) + CAM_H;
    this.pitch += (clamp(v.grade, -0.12, 0.12) * 0.5 - this.pitch) * 0.06;
    const hy = H * (H > W * 1.2 ? 0.5 : W > H * 1.9 ? 0.4 : 0.44) + this.pitch * f;      // 세로 화면은 계기판이 위에 쌓이므로 지평선을 조금 내린다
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
    {  // 카메라 바로 앞에서 잘리는 줄은 0.7 m 지점으로 보간한다 (맨 아래 차선이 비뚤어지지 않게)
      const k = zc[1] < 0.7 ? 1 : 0;
      if (zc[k] < 0.7) { const t = clamp((0.7 - zc[k]) / SEG, 0, 1), sc = f / 0.7, i = (base + k) % N; sx[k] = W / 2 + sc * (lerp(xw[k], xw[k + 1], t) - camX); sy[k] = Math.round(hy - sc * (lerp(rt.elev[i], rt.elev[i + 1], t) - camY)); }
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
    if (this.g3) { G3.draw(this, v, base, frac, camX, camY, hy); g = this.g = this.gT; g.clearRect(0, 0, W, H); }   // 지형·도로·사물은 GPU 가, 라이더는 맨 위 캔버스에

    // 움직이는 것들을 칸별로 배치
    for (let n = 0; n <= draw; n++) this.dyn[n].length = 0;
    const tagged = [];
    for (const r of v.riders) {
      let rel = (((r.z - v.camZ) % L) + L) % L; if (rel > L / 2) rel -= L;
      if (rel < 2.3 || rel > draw * SEG - 4) continue; const nr = clamp((rel - 2.3) / 0.9, 0, 1);      // 무리와 나란히 달리면 내 뒤 선수가 카메라 바로 앞에 와서 화면을 가린다 → 내 뒤 3 m 부터 옅어지다 사라진다
      const u = (rel + frac) / SEG, n = Math.floor(u), t = u - n, i = (base + n) % N;
      const X = lerp(xw[n], xw[n + 1], t) + r.x * ROAD_W, Y = lerp(rt.elev[i], rt.elev[i + 1], t) - camY, sc = f / rel;
      const d = { r, rel, px: W / 2 + sc * (X - camX), py: hy - sc * Y, sc, tag: false, nr };
      this.dyn[n].push(d); if (r.name && rel > 3 && rel < 90) tagged.push(d);
    }
    tagged.sort((a, b) => a.rel - b.rel);
    const boxes = [];      // 이름표는 가까운 순서로 3개까지, 서로 겹치는 것은 건너뛴다
    for (const d of tagged) {
      if (boxes.length >= 3) break;
      const t = this.tagPic(d.r, d.sc), fs = t.fs, y = d.py - 1.95 * d.sc, hw = t.w / 2 + 3 * this.px;
      if (boxes.some(b => Math.abs(b.x - d.px) < b.hw + hw && Math.abs(b.y - y) < fs * 1.7)) continue;
      boxes.push({ x: d.px, y, hw }); d.tag = true;
    }

    // 먼 곳부터 가까운 곳 순서로 그리기 (지형 → 도로 → 길가 사물 → 라이더)
    const lineMax = Math.min(draw, 170), slL = rt.sl, slR = rt.sr, TW = T_OUT - T_IN, wW = th.waterW || 9;
    let fb = draw;                                   // 아직 지형을 그리지 않은 가장 먼 줄
    if (this.g3) {
      // 3D: 라이더만 먼 순서로 그린다. 언덕 너머에 있는 라이더는 언덕 마루 선에서 잘라 낸다.
      const cy = this.cy || (this.cy = new Float32Array(DRAW_MAX + 2)); let crest = H;
      for (let n = 0; n <= draw; n++) { if (zc[n] >= 0.7 && sy[n] < crest) crest = sy[n]; cy[n] = crest; }
      for (let n = draw - 1; n >= 0; n--) {
        const dl = this.dyn[n]; if (!dl.length) continue;
        if (dl.length > 1) dl.sort((a, b) => b.rel - a.rel);
        for (const d of dl) {
          const cl = cy[n], hid = d.py > cl + 2; if (hid && d.py - 1.7 * d.sc > cl) continue;
          if (hid) { g.save(); g.beginPath(); g.rect(0, 0, W, cl); g.clip(); }
          drawRider(g, d.px, d.py, d.sc, d.r, d.nr);
          if (hid) g.restore();
          if (d.tag) this.tag(d.px, d.py - 1.95 * d.sc, d.r, d.sc);
        }
      }
    } else for (let nb = draw - 1; nb >= 0; nb--) {
      if (nb >= 48 && nb % 4) continue;              // 먼 곳은 4칸씩 묶어 지형을 그린다
      if (zc[nb + 1] < 0.7) break;
      // 길옆 지형 (왼쪽·오른쪽)
      {
        const i1 = (base + nb) % N, i2 = (base + fb) % N, q = Math.min(15, Math.round(15 * Math.pow(nb / draw, 2.4)));
        const xa = sx[nb], ya = sy[nb], wa = sw[nb], xb = sx[fb], yb = sy[fb], wb = sw[fb];
        if (Math.min(ya, yb) < H || slL[i1] > 0 || slR[i1] > 0) {
          for (let s = -1; s <= 1; s += 2) {
            const ha = (s < 0 ? slL[i1] : slR[i1]) * TW, hb = (s < 0 ? slL[i2] : slR[i2]) * TW;
            const cax = xa + s * T_OUT * wa, cay = ya - wa * ha, cbx = xb + s * T_OUT * wb, cby = yb - wb * hb;
            g.fillStyle = this.fog((s < 0 ? rt.gcolL : rt.gcolR)[i1], q);
            g.beginPath(); g.moveTo(xa + s * wa, ya); g.lineTo(xa + s * T_IN * wa, ya); g.lineTo(cax, cay);
            g.lineTo(s > 0 ? Math.max(W, cax) : Math.min(0, cax), cay); g.lineTo(s > 0 ? Math.max(W, cbx) : Math.min(0, cbx), cby);
            g.lineTo(cbx, cby); g.lineTo(xb + s * T_IN * wb, yb); g.lineTo(xb + s * wb, yb); g.fill();
          }
        }
      }
      for (let n = fb - 1; n >= nb; n--) {
        const i = (base + n) % N, y1 = sy[n], y2 = sy[n + 1], x1 = sx[n], x2 = sx[n + 1], w1 = sw[n], w2 = sw[n + 1];
        const q = Math.min(15, Math.round(15 * Math.pow(n / draw, 2.4))), band = ((i / 3) | 0) & 1;
        const top = Math.min(y1, y2), ht = Math.abs(y1 - y2);
        if (top < H && ht >= 1) {
          if (th.water) { g.fillStyle = this.fog(th.water[band], q); quad(g, x1 + w1 * 1.55, y1, x1 + w1 * wW, y1, x2 + w2 * wW, y2, x2 + w2 * 1.55, y2); }
          if (n < lineMax) { g.fillStyle = this.fog(th.shoulder[band], q); quad(g, x1 - w1 * 1.13, y1, x1 + w1 * 1.13, y1, x2 + w2 * 1.13, y2, x2 - w2 * 1.13, y2); }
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
          for (let k = 0; k < sp.length; k++) {
            const s = sp[k], im = getSprite(s.k === 'arch:finish' && n === -Math.floor(v.camZ / SEG) ? 'arch:start' : s.k), hpx = s.h * sc; if (hpx < 2.5) continue;
            const wpx = hpx * im.aspect, cx = x1 + s.o * w1;
            if (cx + wpx < 0 || cx - wpx > W) continue;
            const ao = Math.abs(s.o), yb = y1 - w1 * (s.o < 0 ? slL[i] : slR[i]) * clamp(ao - T_IN, 0, TW);   // 비탈 위에 세운다
            let al = fade; if (s.arch) al *= clamp((zc[n] - 9) / 12, 0, 1);                                  // 아치는 바로 앞에서 흐려져 시야를 가리지 않는다
            if (al <= 0.02) continue;
            if (al < 1) g.globalAlpha = al;
            if (s.sh && hpx > 16) { g.fillStyle = 'rgba(0,0,0,.17)'; g.beginPath(); g.ellipse(cx + wpx * 0.1, yb, wpx * 0.42, Math.max(1.5, hpx * 0.03), 0, 0, 6.3); g.fill(); }
            g.drawImage(im.img, cx - wpx / 2, yb - hpx, wpx, hpx);
            if (al < 1) g.globalAlpha = 1;
          }
        }
        const dl = this.dyn[n];
        if (dl.length) {
          if (dl.length > 1) dl.sort((a, b) => b.rel - a.rel);
          for (const d of dl) {
            drawRider(g, d.px, d.py, d.sc, d.r, d.nr);
            if (d.tag) this.tag(d.px, d.py - 1.95 * d.sc, d.r, d.sc);
          }
        }
      }
      fb = nb;
    }
    this.wind(v, hy);
    if (th.petals) this.petals(v);
    this.g = g0;
  },

  petals(v) {      // 벚꽃잎
    const g = this.g, W = this.W, H = this.H; g.fillStyle = '#ffdbe8';
    for (let k = 0; k < 28; k++) {
      const t = (v.now * (0.05 + (k % 5) * 0.012) + k * 0.137) % 1, x = ((k * 0.618 + Math.sin(v.now * 0.6 + k) * 0.03 + v.now * 0.02) % 1) * W;
      g.globalAlpha = 0.8 * Math.sin(t * 3.1416); g.beginPath(); g.ellipse(x, t * H * 0.92, 3.4 * this.px, 1.9 * this.px, k + v.now * 2, 0, 6.3); g.fill();
    }
    g.globalAlpha = 1;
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

  // 이름표 그림. 글자 크기가 거리에 따라 조금씩 달라져서 프레임마다 글자를 재고 그리면 느린 기기에서 한 장의 1/10 이 들었다 → 1픽셀 단위로 맞춰 한 번 그려 두고 옮겨 찍는다
  tagPic(r, sc) {
    const fs = Math.round(clamp(sc * 0.26, 11 * this.px, 17 * this.px)), txt = r.name + (r.sub ? '  ' + r.sub : ''), key = fs + (r.own ? 'm' : r.ghost ? 'g' : r.say ? 's' : '|') + txt, M = this.tagM || (this.tagM = new Map()); let t = M.get(key);
    if (!t) {
      if (M.size > 120) M.clear();
      const c = document.createElement('canvas'), g = c.getContext('2d'), F = '700 ' + fs + 'px system-ui, sans-serif'; g.font = F; const w = g.measureText(txt).width + fs, h = fs * 1.5; c.width = Math.ceil(w) + 2; c.height = Math.ceil(h) + 2;
      g.font = F; g.textAlign = 'center'; g.textBaseline = 'middle'; g.fillStyle = r.own ? '#ffb224' : r.say ? 'rgba(255,255,255,.92)' : 'rgba(10,14,19,.66)'; rr(g, 1, 1, w, h, h / 2); g.fill(); g.fillStyle = r.ghost ? '#cfe8ff' : r.say || r.own ? '#16181d' : '#fff'; g.fillText(txt, 1 + w / 2, 1 + h / 2 + 0.5);      // say: 맞은편에서 오는 사람이 건네는 말(흰 말풍선)
      M.set(key, t = { c, w, h, fs });
    }
    return t;
  },
  tag(x, y, r, sc) { const t = this.tagPic(r, sc), g = this.g; g.globalAlpha = r.alpha || 1; g.drawImage(t.c, Math.round(x - t.w / 2 - 1), Math.round(y - t.h - 1)); g.globalAlpha = 1; }
};

function quad(g, x1, y1, x2, y2, x3, y3, x4, y4) { g.beginPath(); g.moveTo(x1, y1); g.lineTo(x2, y2); g.lineTo(x3, y3); g.lineTo(x4, y4); g.fill(); }
function rr(g, x, y, w, h, r) { g.beginPath(); g.moveTo(x + r, y); g.lineTo(x + w - r, y); g.quadraticCurveTo(x + w, y, x + w, y + r); g.lineTo(x + w, y + h - r); g.quadraticCurveTo(x + w, y + h, x + w - r, y + h); g.lineTo(x + r, y + h); g.quadraticCurveTo(x, y + h, x, y + h - r); g.lineTo(x, y + r); g.quadraticCurveTo(x, y, x + r, y); g.closePath(); }

/* --- 라이더(뒷모습) : 단위 m, y는 위쪽 ---
   r.lean  굽잇길에서 기울이는 각도(rad, +면 오른쪽)   r.stand  0~1, 안장에서 일어선 정도(댄싱) */
function drawRider(g, x, y, s, r, nr) {
  const ph = r.phase || 0, a = (r.alpha || 1) * (nr == null ? 1 : nr), col = r.color || '#ff8a1f', gh = !!r.ghost, st = r.stand || 0, sn = Math.sin(ph);
  const skin = gh ? col : '#e2ad86', skinD = gh ? col : '#c58f69', bib = gh ? col : '#17191d', frame = gh ? col : '#22262c';
  const sway = sn * (0.012 * (r.effort || 0.5) + 0.055 * st), rise = 0.085 * st;
  g.save(); g.translate(x, y); g.scale(s, -s); if (a < 1) g.globalAlpha = a;
  // 그림자
  if (!gh) { g.fillStyle = 'rgba(0,0,0,.30)'; g.beginPath(); g.ellipse(0.07, 0, 0.47, 0.075, 0, 0, 6.3); g.fill(); }
  g.rotate(-(r.lean || 0) + sn * 0.045 * st);          // 자전거 전체가 기운다 (댄싱 때는 좌우로 흔들림)
  // 뒷바퀴 · 구동계
  g.fillStyle = gh ? col : '#0f1114'; rr(g, -0.034, 0, 0.068, 0.70, 0.034); g.fill();
  if (!gh) {
    g.fillStyle = '#4d545d'; g.fillRect(-0.012, 0.07, 0.024, 0.56); g.fillStyle = '#c3c9d1'; g.fillRect(-0.004, 0.09, 0.008, 0.52);
    g.fillStyle = '#9aa1ab'; g.fillRect(0.03, 0.30, 0.034, 0.09); g.fillStyle = '#2a2d33'; g.fillRect(0.044, 0.19, 0.02, 0.12);   // 스프라켓 · 뒷변속기
  }
  g.strokeStyle = frame; g.lineWidth = 0.022; g.lineCap = 'round';
  g.beginPath(); g.moveTo(-0.052, 0.35); g.lineTo(-0.018, 0.92); g.moveTo(0.052, 0.35); g.lineTo(0.018, 0.92); g.stroke();       // 시트 스테이
  g.fillStyle = frame; g.fillRect(-0.215, 1.0, 0.43, 0.032);                                                                       // 핸들바
  // 다리 (발은 위아래로, 무릎은 따라서)
  const hipY = 0.97 + rise;
  const leg = (sx, fy) => {
    const kn = fy + 0.37;
    g.fillStyle = skin; rr(g, sx - 0.052, fy + 0.03, 0.104, kn - fy, 0.048); g.fill();                                             // 종아리
    if (!gh) { g.fillStyle = skinD; rr(g, sx - 0.052 + (sx > 0 ? 0.062 : 0), fy + 0.06, 0.042, kn - fy - 0.08, 0.02); g.fill(); } // 종아리 음영
    g.fillStyle = bib; quad(g, sx - 0.068, kn - 0.05, sx + 0.068, kn - 0.05, sx * 0.9 + 0.09, hipY + 0.01, sx * 0.9 - 0.09, hipY + 0.01);  // 허벅지(빕)
    if (!gh) { g.fillStyle = '#f4f4f4'; g.fillRect(sx - 0.05, fy + 0.035, 0.1, 0.055); }                                           // 양말
    g.fillStyle = gh ? col : '#e9e9e9'; rr(g, sx - 0.058, fy - 0.04, 0.116, 0.085, 0.03); g.fill();                                // 신발
    if (!gh) { g.fillStyle = '#1a1c20'; g.fillRect(sx - 0.058, fy - 0.045, 0.116, 0.018); }                                        // 페달
  };
  leg(-0.118, 0.36 + 0.17 * sn); leg(0.118, 0.36 - 0.17 * sn);
  if (!gh) { g.fillStyle = '#0c0d10'; rr(g, -0.06, 0.9, 0.12, 0.05, 0.02); g.fill(); g.fillStyle = '#ff3b3b'; g.fillRect(-0.02, 0.86, 0.04, 0.035); }  // 안장 · 후미등
  g.translate(sway, rise);
  // 엉덩이
  g.fillStyle = bib; rr(g, -0.188, 0.86, 0.376, 0.225, 0.09); g.fill();
  // 팔
  g.fillStyle = skin;
  quad(g, -0.238, 1.30, -0.172, 1.32, -0.188, 1.02, -0.248, 1.02); quad(g, 0.238, 1.30, 0.172, 1.32, 0.188, 1.02, 0.248, 1.02);
  if (!gh) { g.fillStyle = '#17191d'; g.fillRect(-0.25, 1.0, 0.066, 0.05); g.fillRect(0.184, 1.0, 0.066, 0.05); }                  // 장갑
  // 상체(저지)
  const torso = () => { g.beginPath(); g.moveTo(-0.172, 1.0); g.lineTo(0.172, 1.0); g.lineTo(0.228, 1.33); g.quadraticCurveTo(0, 1.475, -0.228, 1.33); g.closePath(); };
  g.fillStyle = col; torso(); g.fill();
  if (!gh) {
    g.save(); torso(); g.clip();
    g.fillStyle = 'rgba(255,255,255,.16)'; g.fillRect(-0.25, 1.0, 0.13, 0.5);                    // 빛 받는 쪽
    g.fillStyle = 'rgba(0,0,0,.20)'; g.fillRect(0.04, 1.0, 0.25, 0.5);                           // 그늘
    g.fillStyle = 'rgba(0,0,0,.22)'; g.fillRect(-0.25, 1.0, 0.5, 0.035);                         // 밑단
    g.fillStyle = 'rgba(255,255,255,.85)'; g.fillRect(-0.25, 1.215, 0.5, 0.032);                 // 가슴띠
    g.fillStyle = 'rgba(255,255,255,.25)'; g.fillRect(-0.105, 1.05, 0.21, 0.012); g.fillRect(-0.036, 1.05, 0.008, 0.07); g.fillRect(0.028, 1.05, 0.008, 0.07);  // 뒷주머니
    g.restore();
  }
  // 소매
  g.fillStyle = col; quad(g, -0.253, 1.31, -0.16, 1.36, -0.165, 1.2, -0.248, 1.18); quad(g, 0.253, 1.31, 0.16, 1.36, 0.165, 1.2, 0.248, 1.18);
  if (!gh) { g.fillStyle = 'rgba(0,0,0,.20)'; quad(g, 0.253, 1.31, 0.16, 1.36, 0.165, 1.2, 0.248, 1.18); }
  // 머리 · 헬멧
  g.fillStyle = skin; g.fillRect(-0.042, 1.38, 0.084, 0.085);
  g.fillStyle = gh ? col : (r.helmet || '#f4f4f4'); g.beginPath(); g.ellipse(0, 1.535, 0.11, 0.118, 0, 0, 6.3); g.fill();
  if (!gh) {
    g.fillStyle = 'rgba(0,0,0,.30)'; g.fillRect(-0.088, 1.468, 0.176, 0.02);
    for (const vx of [-0.05, 0, 0.05]) { g.beginPath(); g.ellipse(vx, 1.56, 0.012, 0.055 - Math.abs(vx) * 0.3, 0, 0, 6.3); g.fill(); }  // 통풍구
    g.fillStyle = 'rgba(255,255,255,.28)'; g.beginPath(); g.ellipse(-0.05, 1.59, 0.035, 0.03, -0.5, 0, 6.3); g.fill();
  }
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
  else if (key === 'treeC') s = tree('#d97fa6', '#f2a8c4', '#fbd3e2');
  else if (key === 'treeC2') s = tree('#e6b2c8', '#f8d3e0', '#ffffff');
  else if (key === 'treeF') s = tree('#1d5f36', '#2a7a45', '#3f9858');
  else if (key === 'treeP') s = mk(220, 420, (g) => {
    g.strokeStyle = '#8a6a48'; g.lineWidth = 15; g.lineCap = 'round'; g.beginPath(); g.moveTo(104, 420); g.quadraticCurveTo(92, 260, 112, 112); g.stroke();
    g.lineWidth = 13; for (const [a, c] of [[-2.95, '#2f7d3f'], [-2.4, '#3f9a4d'], [-1.85, '#2f7d3f'], [-1.25, '#3f9a4d'], [-0.7, '#2f7d3f'], [-0.15, '#3f9a4d'], [0.35, '#2f7d3f'], [3.5, '#3f9a4d']]) { g.strokeStyle = c; g.beginPath(); g.moveTo(112, 112); g.quadraticCurveTo(112 + Math.cos(a) * 58, 112 + Math.sin(a) * 62 - 26, 112 + Math.cos(a) * 96, 112 + Math.sin(a) * 58 + 44); g.stroke(); }
  });
  else if (key === 'wall') s = mk(210, 56, (g) => { const r = rng(9); g.fillStyle = '#2f3136'; rr(g, 0, 8, 210, 48, 6); g.fill(); for (let k = 0; k < 46; k++) { g.fillStyle = mixHex('#2a2c31', '#5c6068', r()); g.beginPath(); g.ellipse(8 + r() * 194, 10 + r() * 40, 9 + r() * 7, 6 + r() * 5, 0, 0, 6.3); g.fill(); } });
  else if (key === 'rockB') s = mk(200, 130, (g) => { g.fillStyle = '#2f3237'; g.beginPath(); g.moveTo(8, 130); g.lineTo(40, 40); g.lineTo(100, 8); g.lineTo(165, 50); g.lineTo(194, 130); g.fill(); g.fillStyle = '#4a4e56'; g.beginPath(); g.moveTo(40, 40); g.lineTo(100, 8); g.lineTo(110, 70); g.lineTo(60, 90); g.fill(); });
  else if (key === 'turbine') s = mk(300, 600, (g) => {
    g.fillStyle = '#eef2f5'; g.beginPath(); g.moveTo(144, 170); g.lineTo(156, 170); g.lineTo(160, 600); g.lineTo(140, 600); g.fill();
    for (const a of [-1.5708, 0.5236, 2.618]) { g.save(); g.translate(150, 170); g.rotate(a + 0.25); g.beginPath(); g.moveTo(0, -7); g.lineTo(150, -2); g.lineTo(150, 2); g.lineTo(0, 7); g.fill(); g.restore(); }
    g.fillStyle = '#d5dbe1'; g.beginPath(); g.arc(150, 170, 11, 0, 6.3); g.fill();
  });
  else if (key === 'lighthouse') s = mk(140, 380, (g) => {
    g.fillStyle = '#f4f4f4'; g.beginPath(); g.moveTo(48, 90); g.lineTo(92, 90); g.lineTo(108, 380); g.lineTo(32, 380); g.fill();
    g.fillStyle = '#e5484d'; g.fillRect(44, 150, 52, 44); g.fillRect(38, 260, 64, 44); g.fillRect(40, 70, 60, 20); g.fillStyle = '#fff3c4'; g.fillRect(52, 36, 36, 34); g.fillStyle = '#e5484d'; g.beginPath(); g.moveTo(44, 36); g.lineTo(70, 6); g.lineTo(96, 36); g.fill();
  });
  else if (key === 'arch:finish') s = arch('FINISH', '#ffffff', '#111', true);
  else if (key === 'arch:start') s = arch('START', '#ffffff', '#111', true);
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
  const SH = /^(tree|pine|bush|rock)/;
  const add = (i, k, o, h) => { (spr[i] || (spr[i] = [])).push({ k, o, h, sh: SH.test(k), arch: k.startsWith('arch') }); };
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
    if (rt.def.scene === 'causeway') {      // 방조제: 양쪽 난간과 방파석, 바다 위 풍력발전기
      if (i % 2 === 0) { add(i, 'guard', -1.56, 0.85); add(i, 'guard', 1.56, 0.85); }
      if (r() < 0.10) add(i, 'rockB', -(1.8 + r() * 0.5), 0.8 + r() * 1.3);
      if (r() < 0.10) add(i, 'rockB', 1.8 + r() * 0.5, 0.8 + r() * 1.3);
      if (i % 170 === 85) add(i, 'turbine', -(15 + r() * 12), 40 + r() * 12);
      if (i % 420 === 300) add(i, 'turbine', 24 + r() * 14, 42 + r() * 10);
    } else if (th === 'river') {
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
    } else if (th === 'blossom' || th === 'forest') {
      const outer = rt.curve[i] >= 0 ? -1 : 1, bl = th === 'blossom';
      if (i % 2 === 0 && Math.abs(rt.grade[i]) > 0.025) add(i, 'guard', outer * 1.56, 0.85);
      if (bl && i % 36 === 18) add(i, 'lamp', -1.22, 5.6);
      for (const side of [-1, 1]) {
        if (r() < (bl ? 0.17 : 0.24)) add(i, bl ? (r() < 0.7 ? 'treeC' : 'treeC2') : (r() < 0.7 ? 'treeF' : 'pine'), side * (1.7 + r() * 3.6), 4.6 + r() * 3.2);
        if (r() < (bl ? 0.07 : 0.13)) add(i, r() < 0.6 ? 'treeF' : (bl ? 'treeC' : 'pine'), side * (6 + r() * 12), 6 + r() * 4.5);
        if (r() < 0.05) add(i, 'bush', side * (1.5 + r() * 2.5), 0.8 + r() * 0.7);
        if (!bl && r() < 0.02) add(i, 'rock', side * (1.8 + r() * 6), 0.8 + r() * 1.6);
      }
    } else if (th === 'coast') {
      if (i % 2 === 0 && (i % 300) < 190) add(i, 'wall', -1.52, 0.95);
      if (r() < 0.03) add(i, 'treeP', -(2.0 + r() * 2.2), 6.5 + r() * 2.5);
      if (r() < 0.06) add(i, 'bushA', -(1.7 + r() * 4), 0.8 + r() * 0.8);
      if (r() < 0.03) add(i, 'tree', -(6 + r() * 12), 4.5 + r() * 3);
      if (r() < 0.006) add(i, 'turbine', -(9 + r() * 12), 34 + r() * 12);
      if (r() < 0.11) add(i, 'rockB', 1.3 + r() * 0.35, 0.7 + r() * 1.3);
      if (r() < 0.012) add(i, 'rockB', 2.2 + r() * 3, 1.5 + r() * 2.5);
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
  if (rt.id === 'jeju') add(at(5760), 'lighthouse', 6.5, 24);
  // 길옆 지형의 기울기 (바깥으로 1 m 갈 때 오르내리는 높이). 산악은 굽이 안쪽이 산비탈, 바깥쪽이 낭떠러지.
  const sl = new Float32Array(n), sr = new Float32Array(n), p1 = r() * 6.283, p2 = r() * 6.283, p3 = r() * 6.283, p4 = r() * 6.283;
  for (let i = 0; i < n; i++) {
    const u = i / n * 6.283;
    if (th === 'alpine' || th === 'blossom' || th === 'forest') {
      const k = clamp(Math.abs(rt.grade[i]) / 0.035, 0.12, 1), outer = rt.curve[i] >= 0 ? -1 : 1, wob = 1 + 0.25 * Math.sin(u * 23 + p1), up = th === 'alpine' ? 0.78 : 0.5, dn = th === 'alpine' ? -0.42 : -0.3;
      sl[i] = (outer < 0 ? dn : up) * k * wob; sr[i] = (outer > 0 ? dn : up) * k * wob;
    } else if (th === 'hills') {
      sl[i] = 0.07 + 0.17 * Math.sin(u * 3 + p1) + 0.10 * Math.sin(u * 8 + p2); sr[i] = 0.07 + 0.17 * Math.sin(u * 4 + p3) + 0.10 * Math.sin(u * 9 + p4);
    } else if (th === 'river' || th === 'coast') { sl[i] = 0.07 + 0.05 * Math.sin(u * 5 + p1); sr[i] = 0; }
  }
  const smooth = (a, win) => { for (let p = 0; p < 2; p++) { const b = new Float32Array(n); let sum = 0; for (let k = -win; k <= win; k++) sum += a[(k + n) % n]; for (let k = 0; k < n; k++) { b[k] = sum / (2 * win + 1); sum += a[(k + win + 1) % n] - a[(k - win + n) % n]; } a.set(b); } };
  smooth(sl, 22); smooth(sr, 22);
  const tint = (c, sl) => sl > 0.02 ? mixToHex(c, '#10241a', Math.min(0.30, sl * 0.42)) : sl < -0.02 ? mixToHex(c, T.haze, Math.min(0.22, -sl * 0.5)) : c;
  const gcolL = new Array(n), gcolR = new Array(n), q8 = x => Math.round(x * 12) / 12;
  for (let i = 0; i < n; i++) { gcolL[i] = tint(gcol[i], q8(sl[i])); gcolR[i] = tint(gcol[i], q8(sr[i])); }
  rt.spr = spr; rt.gcol = gcol; rt.sl = sl; rt.sr = sr; rt.gcolL = gcolL; rt.gcolR = gcolR;
}
