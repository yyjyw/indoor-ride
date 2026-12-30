/* ===== 행사장: 출발·결승 문(알루미늄 골조에 건 현수막), 스프린트·산악 문(바람을 넣은 문), 펄럭이는 깃발과 만국기, 길 위의 페인트 — 사진 화면 (T3Event, T3 에 덧붙인다) =====
   T3Goods 처럼 모델 묶음(T3.libs)의 하나다. 사진 화면이 아니거나 시설물 자료(goods/street)를 못 받았으면 T3Props·T3Life 의 예전 모델이 나온다. */
// 문마다: 글자, 바탕, 글자색, 덧칠
const T3_EV = {
  finish: { t: 'FINISH', bg: '#17191e', fg: '#efeee9', ac: '#d3a226' }, start: { t: 'START', bg: '#17191e', fg: '#efeee9', ac: '#d3a226' }, end: { t: '끝', bg: '#565d68', fg: '#efeee9', ac: '#8b929c' },
  sprint: { t: 'SPRINT', bg: '#1b8757', fg: '#f0f1ec', ac: '#12623f', air: 1 }, kom: { t: 'KOM', bg: '#e9e7e1', fg: '#c8262c', ac: '#c8262c', air: 1 }
};
const T3Event = {
  M: {}, G: {}, X: {}, tm: { value: 0 },
  swap(k) { return k === 'bunting' ? 'buntingP' : ''; },
  info(k) { if (k === 'buntingP') return this.ib || (this.ib = Object.assign({}, T3Life.info('bunting'), { variants: 3, lods: 1 })); if (k === 'flag:clothP') return this.ic || (this.ic = Object.assign({}, T3Life.info('flag:cloth'), { variants: 6 })); return null; },
  geo(k, v) { const n = k + v; return this.G[n] || (this.G[n] = k === 'buntingP' ? this.bunt(v) : this.flag(v % 6)); },
  // 바람에 물결치는 천: 물결은 꼭짓점 셰이더가 만들고 그 기울기로 빛을 받는다. 해를 등지면 빛이 천을 뚫고 비친다
  mat(k) {
    const fl = k !== 'buntingP', n = fl ? 'flag' : 'bunt'; if (this.M[n]) return this.M[n]; const m = this.M[n] = new THREE.MeshLambertMaterial(fl ? { map: this.flagTex(), side: THREE.DoubleSide } : { vertexColors: true, side: THREE.DoubleSide });
    m.onBeforeCompile = s => { s.uniforms.uTm = this.tm; const ph = ' float p0 = instanceMatrix[3].x * 0.7 + instanceMatrix[3].z * 0.9;';
      s.vertexShader = 'uniform float uTm;\n' + (fl ? '' : 'attribute float aW;\n') + s.vertexShader.replace('#include <beginnormal_vertex>', ph + (fl
        ? ' float u = position.x, w = position.y, a = 5.6 * u + 1.3 * w - 6.5 * uTm + p0, b = 10.5 * u - 2.1 * w - 10.2 * uTm + 1.7 * p0, A = 0.15 * u * (1.6 - 0.6 * u), sa = sin(a), ca = cos(a), sb = sin(b), cb = cos(b);\n vec3 t3P = vec3(A * sa + 0.045 * u * sb, w - 0.5 - 0.10 * u * u + 0.02 * u * ca, 0.03 + 1.45 * u);\n vec3 objectNormal = normalize(vec3(1.0, -(A * 1.3 * ca - 0.0945 * u * cb), -(0.15 * (1.6 - 1.2 * u) * sa + A * 5.6 * ca + 0.045 * sb + 0.4725 * u * cb) / 1.45));\n'
        : ' float a = 3.1 * position.z - 5.2 * uTm + p0, b = 7.3 * position.z - 8.7 * uTm + 2.0 * p0, sa = sin(a), sb = sin(b); vec3 t3P = position + vec3(aW * aW * (0.15 * sa + 0.05 * sb), aW * aW * 0.03, aW * 0.03 * sb);\n vec3 objectNormal = normalize(vec3(1.0, aW * (0.30 * sa + 0.10 * sb) / 0.4, -aW * aW * (0.465 * cos(a) + 0.365 * cos(b))));\n')).replace('#include <begin_vertex>', ' vec3 transformed = t3P;');
      s.fragmentShader = s.fragmentShader.replace('#include <emissivemap_fragment>', '#if NUM_DIR_LIGHTS > 0\n totalEmissiveRadiance += diffuseColor.rgb * directionalLights[0].color * max(0.0, -dot(normal, directionalLights[0].direction)) * 0.15;\n#endif\n'); };
    m.customProgramCacheKey = () => 't3ev' + n; return m;
  },
  cv(w, h) { const c = document.createElement('canvas'); c.width = w; c.height = h; return [c, c.getContext('2d', T3_RD)]; },
  tx(c, an) { const t = new THREE.CanvasTexture(c); t.colorSpace = THREE.SRGBColorSpace; t.flipY = false; t.anisotropy = an || (T3.mobile || T3.lite ? 4 : 8); return t; },
  // 천의 주름: 고리(가장자리의 쇠고리)에서 뻗는 잔주름과 넓게 일렁이는 굴곡. ey: 고리 사이(px, 0 이면 없음), cr: 접었던 자국
  folds(g, W, H, seed, ey, k) {
    const r = rng(seed), [c, q] = this.cv(W, H), S = H / 340; for (let x = -60 * S; x < W;) { const w = (60 + r() * 190) * S, a = (0.05 + r() * 0.09) * k, l = q.createLinearGradient(x, 0, x + w, 0), d = r() < 0.5; l.addColorStop(0, 'rgba(0,0,0,0)'); l.addColorStop(0.35 + r() * 0.3, d ? 'rgba(0,0,12,' + a + ')' : 'rgba(255,255,250,' + a * 0.8 + ')'); l.addColorStop(1, 'rgba(0,0,0,0)'); q.fillStyle = l; q.save(); q.transform(1, 0, (r() - 0.5) * 0.3, 1, 0, 0); q.fillRect(x, 0, w, H); q.restore(); x += w * (0.35 + r() * 0.5); }
    if (ey) for (const e of [0, 1]) for (let x = ey / 2; x < W; x += ey) for (let i = 0; i < 4; i++) { const a = (r() - 0.5) * 1.9, L = H * (0.14 + r() * 0.36), y = e ? H - 14 * S : 14 * S, x1 = x + Math.sin(a) * L, y1 = y + (e ? -1 : 1) * Math.cos(a) * L; for (const [o, s, v] of [[0, '0,0,10', 0.26], [3 * S, '255,255,250', 0.20]]) { const l = q.createLinearGradient(x, y, x1, y1); l.addColorStop(0, 'rgba(' + s + ',' + v * k + ')'); l.addColorStop(1, 'rgba(' + s + ',0)'); q.strokeStyle = l; q.lineWidth = (2 + r() * 4) * S; q.beginPath(); q.moveTo(x + o, y); q.quadraticCurveTo((x + x1) / 2 + (r() - 0.5) * 24 * S + o, (y + y1) / 2, x1 + o, y1); q.stroke(); } }
    g.filter = 'blur(' + (2.2 * S).toFixed(1) + 'px)'; g.drawImage(c, 0, 0); g.filter = 'none';
    if (ey) for (const y of [13 * S, H - 13 * S]) { g.fillStyle = 'rgba(0,0,0,.20)'; g.fillRect(0, y + (y < H / 2 ? 12 : -14) * S, W, 2 * S); for (let x = ey / 2; x < W; x += ey) { g.fillStyle = '#9b9c9b'; g.beginPath(); g.arc(x, y, 6 * S, 0, 6.3); g.fill(); g.fillStyle = '#17181a'; g.beginPath(); g.arc(x, y, 3.2 * S, 0, 6.3); g.fill(); } }
  },
  font: (px, it) => (it ? 'italic ' : '') + '900 ' + px + 'px system-ui, "Segoe UI", "Malgun Gothic", "Noto Sans KR", sans-serif',
  dots(g, x0, y0, x1, y1, R, col) { g.fillStyle = col; for (let j = 0, y = y0 + R * 1.3; y < y1; y += R * 2.35, j++) for (let x = x0 + (j % 2 ? R * 2.5 : R * 1.1); x < x1; x += R * 2.8) { g.beginPath(); g.arc(x, y, R, 0, 6.3); g.fill(); } },
  chk(g, x, y, nx, ny, s) { for (let i = 0; i < nx; i++) for (let j = 0; j < ny; j++) { g.fillStyle = (i + j) % 2 ? '#e8e7e2' : '#17191e'; g.fillRect(x + i * s, y + j * s, s + 0.5, s + 0.5); } },
  // 결승·출발 현수막 9.9 × 1.55 m
  banner(key) {
    if (this.X['b' + key]) return this.X['b' + key]; const A = T3_EV[key], W = T3.mobile || T3.lite ? 1024 : 2048, H = Math.round(W * 0.1566), S = H / 320, [c, g] = this.cv(W, H); g.fillStyle = A.bg; g.fillRect(0, 0, W, H);
    if (key !== 'end') { const s = H / 5; this.chk(g, 0, 0, 7, 5, s); this.chk(g, W - 7 * s, 0, 7, 5, s); g.fillStyle = A.ac; for (const x of [7 * s, W - 7 * s - 12 * S]) g.fillRect(x, 0, 12 * S, H); }
    g.textAlign = 'center'; g.textBaseline = 'middle'; g.fillStyle = A.fg; g.font = this.font(218 * S, key !== 'end'); g.fillText(A.t, W / 2, H * 0.46, W * 0.5); g.font = this.font(38 * S); g.fillStyle = A.ac; try { g.letterSpacing = 9 * S + 'px'; } catch (e) { } g.fillText('INDOOR RIDE', W / 2, H * 0.85); try { g.letterSpacing = '0px'; } catch (e) { }
    this.folds(g, W, H, 31, W / 20, 1); return this.X['b' + key] = this.tx(c);
  },
  leg(key) {      // 골조 다리의 앞뒤에 건 세로 천 0.5 × 3.4 m
    if (this.X['l' + key]) return this.X['l' + key]; const A = T3_EV[key], W = 160, H = 1088, [c, g] = this.cv(W, H); g.fillStyle = key === 'end' ? A.bg : '#e6e5e0'; g.fillRect(0, 0, W, H); if (key !== 'end') { this.chk(g, 0, 0, 4, 4, 40); this.chk(g, 0, H - 80, 4, 2, 40); }
    g.save(); g.translate(W / 2 + 2, H / 2 + 20); g.rotate(-Math.PI / 2); g.fillStyle = key === 'end' ? A.fg : '#17191e'; g.font = this.font(82); g.textAlign = 'center'; g.textBaseline = 'middle'; g.fillText('INDOOR RIDE', 0, 0, H - 330); g.restore();
    g.save(); g.translate(W, 0); g.rotate(Math.PI / 2); this.folds(g, H, W, 57, 78, 1.1); g.restore(); return this.X['l' + key] = this.tx(c);
  },
  // 바람 넣은 문의 겉천: 가로 = 문을 따라 잰 길이(왼쪽 아래 → 오른쪽 아래), 세로 = 통 둘레(위 → 앞 → 아래 → 뒤)
  airTex(key, L, C) {
    if (this.X['a' + key]) return this.X['a' + key]; const A = T3_EV[key], W = T3.mobile || T3.lite ? 1024 : 2048, S = W / L, H = 256 * (W / 2048), K = H / C, r = rng(5), [c, g] = this.cv(W, H); g.fillStyle = A.bg; g.fillRect(0, 0, W, H); const kom = key === 'kom';
    if (kom) { this.dots(g, 0, 0, W * 0.36, H, 13 * W / 2048, A.ac); this.dots(g, W * 0.64, 0, W, H, 13 * W / 2048, A.ac); }
    for (const s of [0, 1]) { g.save(); if (s) { g.translate(W, H); g.rotate(Math.PI); }      // 앞쪽(둘레의 1/4)과 뒤쪽(3/4, 뒤집어서)
      g.textAlign = 'center'; g.textBaseline = 'middle'; g.fillStyle = A.fg; g.save(); g.translate(W / 2, H / 4); g.scale(S / K, 1); g.font = this.font(0.98 * K, !kom); g.fillText(A.t, 0, 0); g.restore();
      if (!kom) { g.fillStyle = A.fg; for (const d of [-1, 1]) for (let i = 0; i < 3; i++) { const x = W / 2 + d * (3.0 + i * 0.42) * S, w = 0.30 * S, h = 0.36 * K; g.beginPath(); g.moveTo(x - d * w * 0.5, H / 4 - h); g.lineTo(x + d * w * 0.5, H / 4); g.lineTo(x - d * w * 0.5, H / 4 + h); g.lineTo(x - d * w * 1.05, H / 4 + h); g.lineTo(x - d * w * 0.05, H / 4); g.lineTo(x - d * w * 1.05, H / 4 - h); g.fill(); } }
      for (const x of [2.7, L - 2.7]) { const w = 2.5 * S, h = 0.62 * K; if (kom) { g.fillStyle = A.bg; g.fillRect(x * S - w / 2 - 6, H / 4 - h / 2, w + 12, h); } g.save(); g.translate(x * S, H / 4); g.scale(S / K, 1); g.fillStyle = A.fg; g.font = this.font(0.40 * K); g.fillText('INDOOR RIDE', 0, 0, 2.5 * K); g.restore(); } g.restore(); }
    const [c2, q] = this.cv(W, H); for (let x = 0; x <= L + 0.01; x += L / 20) { const X = x * S; q.fillStyle = 'rgba(0,0,8,.34)'; q.fillRect(X - 1.2, 0, 2.4, H); for (let y = 0; y < H; y += 5 * W / 2048) for (const d of [-1, 1]) { const w = (8 + r() * 24) * W / 2048, a = 0.05 + r() * 0.13, l = q.createLinearGradient(X, 0, X + d * w, 0), b = r() < 0.55; l.addColorStop(0, b ? 'rgba(0,0,8,' + a + ')' : 'rgba(255,255,250,' + a + ')'); l.addColorStop(1, 'rgba(0,0,0,0)'); q.fillStyle = l; q.fillRect(Math.min(X, X + d * w), y, w, 3.5 * W / 2048); } }      // 꿰맨 이음매마다 잔주름
    g.filter = 'blur(' + (0.8 * W / 2048).toFixed(2) + 'px)'; g.drawImage(c2, 0, 0); g.filter = 'none'; return this.X['a' + key] = this.tx(c);
  },
  flagTex() {      // 깃발 여섯 가지(3 × 2 칸)
    const w = T3.mobile ? 256 : 384, h = Math.round(w * 0.68), [c, g] = this.cv(w * 3, h * 2), r = rng(9), F = [
      () => { g.fillStyle = '#cf6420'; g.fillRect(0, 0, w, h); g.fillStyle = '#e9e7e0'; g.fillRect(0, h * 0.70, w, h * 0.10); g.font = this.font(h * 0.25, 1); g.fillText('INDOOR', w * 0.5, h * 0.25, w * 0.84); g.fillText('RIDE', w * 0.5, h * 0.50, w * 0.8); },
      () => { g.fillStyle = '#1c4a96'; g.fillRect(0, 0, w, h); g.fillStyle = '#d9a92f'; g.beginPath(); g.moveTo(0, 0); g.lineTo(w * 0.42, h / 2); g.lineTo(0, h); g.fill(); g.fillStyle = '#e9e7e0'; g.font = this.font(h * 0.27); g.fillText('화이팅', w * 0.66, h * 0.5, w * 0.54); },
      () => { g.fillStyle = '#e7e5de'; g.fillRect(0, 0, w, h); g.fillStyle = '#5a3f97'; g.fillRect(0, 0, w, h * 0.16); g.fillRect(0, h * 0.84, w, h * 0.16); g.font = this.font(h * 0.26); g.fillText('인도어', w * 0.5, h * 0.36, w * 0.8); g.fillText('라이드', w * 0.5, h * 0.64, w * 0.8); },
      () => { g.fillStyle = '#ae2f62'; g.fillRect(0, 0, w, h); g.fillStyle = '#e9e7e0'; g.beginPath(); g.moveTo(w * 0.62, 0); g.lineTo(w * 0.80, 0); g.lineTo(w * 0.38, h); g.lineTo(w * 0.20, h); g.fill(); },
      () => this.chk(g, 0, 0, 6, 4, w / 6 + 0.2),
      () => { g.fillStyle = '#1b2d52'; g.fillRect(0, 0, w, h); g.fillStyle = '#1d8390'; g.fillRect(0, 0, w * 0.26, h); g.strokeStyle = '#e9e7e0'; g.lineWidth = h * 0.045; for (const x of [0.46, 0.80]) { g.beginPath(); g.arc(w * x, h * 0.60, h * 0.17, 0, 6.3); g.stroke(); } g.beginPath(); g.moveTo(w * 0.46, h * 0.60); g.lineTo(w * 0.56, h * 0.34); g.lineTo(w * 0.73, h * 0.34); g.lineTo(w * 0.62, h * 0.60); g.lineTo(w * 0.46, h * 0.60); g.moveTo(w * 0.80, h * 0.60); g.lineTo(w * 0.71, h * 0.24); g.lineTo(w * 0.79, h * 0.22); g.stroke(); }];
    g.textAlign = 'center'; g.textBaseline = 'middle'; F.forEach((f, i) => { g.save(); g.translate(i % 3 * w, (i / 3 | 0) * h); g.beginPath(); g.rect(0, 0, w, h); g.clip(); f(); g.fillStyle = 'rgba(0,0,0,.16)'; for (const [x, y, a, b] of [[0, 0, w, 5], [0, h - 5, w, 5], [w - 6, 0, 6, h], [0, 0, 16, h]]) g.fillRect(x, y, a, b); g.fillStyle = 'rgba(255,255,255,.07)'; g.fillRect(w * 0.5, 0, 2, h); g.fillRect(0, h * 0.5, w, 2); g.restore(); });      // 감친 가장자리와 접었던 자국
    for (let i = 0; i < 5200; i++) { g.fillStyle = r() < 0.5 ? 'rgba(0,0,0,.045)' : 'rgba(255,255,255,.045)'; if (r() < 0.5) g.fillRect(r() * w * 3, r() * h * 2, 10 + r() * 40, 1); else g.fillRect(r() * w * 3, r() * h * 2, 1, 10 + r() * 40); } return this.tx(c, 4);
  },
  set(g, P, N, U, I, B) { g.setAttribute('position', new THREE.Float32BufferAttribute(P, 3)); g.setAttribute('normal', new THREE.Float32BufferAttribute(N, 3)); if (U) g.setAttribute('uv', new THREE.Float32BufferAttribute(U, 2)); g.setIndex(I); if (B) g.boundingSphere = new THREE.Sphere(new THREE.Vector3(B[0], B[1], B[2]), B[3]); return g; },
  flag(v) {      // 천 1.5 × 1 m: 자리는 (깃대에서 끝으로, 아래에서 위로) 0~1 이고 실제 모양은 셰이더가 만든다
    const P = [], N = [], U = [], I = [], nu = 14, nw = 6, c = v % 3, r = v / 3 | 0; for (let i = 0; i <= nu; i++) for (let j = 0; j <= nw; j++) { P.push(i / nu, j / nw, 0); N.push(1, 0, 0); U.push((c + 0.004 + i / nu * 0.992) / 3, (r + 0.006 + (1 - j / nw) * 0.988) / 2); if (i < nu && j < nw) { const a = i * (nw + 1) + j, b = a + nw + 1; I.push(a, a + 1, b, a + 1, b + 1, b); } }
    return this.set(new THREE.BufferGeometry(), P, N, U, I, [0, 0, 0.8, 1.2]);
  },
  bunt(v) {      // 세모 깃발 줄 12 m(Z 방향): 흰 띠에 꿰맨 작은 깃발 28장, 양 끝의 쇠기둥
    const C = [['#b32b30', '#d3a02a', '#23509f', '#2b8158', '#dcdad2'], ['#a83a68', '#22818c', '#cf6a22', '#dcdad2'], ['#23509f', '#dcdad2', '#b32b30', '#dcdad2']][v].map(h => new THREE.Color(h)), wt = new THREE.Color('#d9d7cf'), st = new THREE.Color('#7f8489'), P = [], N = [], K = [], W = [], I = [], top = 2.75, y = z => top - 0.5 * (1 - (z / 5.97) * (z / 5.97));
    const V = (p, n, c, w) => { P.push(...p); N.push(...n); K.push(c.r, c.g, c.b); W.push(w); return W.length - 1; };
    for (const z of [-5.97, 5.97]) for (let k = 0; k < 6; k++) { const a = k / 6 * 6.2832, b = (k + 1) / 6 * 6.2832, q = [a, b].flatMap(t => [-0.3, top + 0.06].map(h => V([Math.cos(t) * 0.022, h, z + Math.sin(t) * 0.022], [Math.cos(t), 0, Math.sin(t)], st, 0))); I.push(q[0], q[1], q[2], q[1], q[3], q[2]); }
    for (let k = 0; k < 28; k++) { const z0 = -5.97 + k * 11.94 / 28, z1 = z0 + 11.94 / 28, zc = (z0 + z1) / 2, a = [[z0, -0.012], [z1, -0.012], [z1, 0.014], [z0, 0.014]].map(([z, d]) => V([0, y(z) + d, z], [1, 0, 0], wt, 0)); I.push(a[0], a[1], a[2], a[0], a[2], a[3]);
      const c = C[k % C.length], hw = 0.15, H = 0.40, R = 3; let pr = null; for (let i = 0; i <= R; i++) { const f = i / R, e = hw * (1 - f), Y = y(zc) - 0.012 - H * f, row = i < R ? [-1, 0, 1].map(s => V([0.012 * (1 - s * s) * Math.sin(k * 2.1), Y, zc + s * e], [1, 0, 0], c, f)) : [V([0, Y, zc], [1, 0, 0], c, 1)]; if (pr) { if (i < R) I.push(pr[0], row[0], pr[1], row[0], row[1], pr[1], pr[1], row[1], pr[2], row[1], row[2], pr[2]); else I.push(pr[0], row[0], pr[1], pr[1], row[0], pr[2]); } pr = row; } }
    const g = this.set(new THREE.BufferGeometry(), P, N, null, I, [0, 1.4, 0, 6.2]); g.setAttribute('color', new THREE.Float32BufferAttribute(K, 3)); g.setAttribute('aW', new THREE.Float32BufferAttribute(W, 1)); return g;
  },
  // 알루미늄 골조: 굵은 관 넷을 가는 관으로 지그재그 엮은 네모 기둥 두 개와 보. 재질은 길가 시설물(T3Goods)의 것을 쓴다
  frame() {
    if (this.G.fr) return this.G.fr; const P = [], N = [], C = [], M = [], I = [], al = [.56, .57, .58, .34, .9], cc = [.27, .26, .24, .9, 0], bk = [.018, .018, .020, .5, 0];
    const V = (x, y, z, a, b, c, m, ao) => { P.push(x, y, z); N.push(a, b, c); for (let i = 0; i < 3; i++) C.push(Math.round(Math.sqrt(m[i]) * 255)); C.push(Math.round(m[4] * 255)); M.push(Math.round(m[3] * 255), 0, 0, Math.round((ao || 1) * 255)); return P.length / 3 - 1; };
    const tube = (a, b, r, n, m) => { const d = [b[0] - a[0], b[1] - a[1], b[2] - a[2]], l = Math.hypot(...d), w = d.map(v => v / l), t = Math.abs(w[1]) > 0.9 ? [1, 0, 0] : [0, 1, 0], cr = (p, q) => [p[1] * q[2] - p[2] * q[1], p[2] * q[0] - p[0] * q[2], p[0] * q[1] - p[1] * q[0]], u0 = cr(t, w), ul = Math.hypot(...u0), u = u0.map(v => v / ul), v = cr(w, u); let p0 = 0; for (let k = 0; k <= n; k++) { const f = k / n * 6.28318, e = [0, 1, 2].map(i => Math.cos(f) * u[i] + Math.sin(f) * v[i]), i0 = V(a[0] + e[0] * r, a[1] + e[1] * r, a[2] + e[2] * r, ...e, m), i1 = V(b[0] + e[0] * r, b[1] + e[1] * r, b[2] + e[2] * r, ...e, m); if (k) I.push(p0, i0, p0 + 1, i0, i1, p0 + 1); p0 = i0; } };
    const box = (x0, y0, z0, x1, y1, z1, m) => { for (const [n, q] of [[[1, 0, 0], [[x1, y0, z1], [x1, y0, z0], [x1, y1, z0], [x1, y1, z1]]], [[-1, 0, 0], [[x0, y0, z0], [x0, y0, z1], [x0, y1, z1], [x0, y1, z0]]], [[0, 1, 0], [[x0, y1, z1], [x1, y1, z1], [x1, y1, z0], [x0, y1, z0]]], [[0, -1, 0], [[x0, y0, z0], [x1, y0, z0], [x1, y0, z1], [x0, y0, z1]]], [[0, 0, 1], [[x0, y0, z1], [x1, y0, z1], [x1, y1, z1], [x0, y1, z1]]], [[0, 0, -1], [[x1, y0, z0], [x0, y0, z0], [x0, y1, z0], [x1, y1, z0]]]]) { const a = q.map((p, i) => V(...p, ...n, m, n[1] === 0 && i < 2 ? 0.6 : 1)); I.push(a[0], a[1], a[2], a[0], a[2], a[3]); } };
    // 네모 골조 하나: ax 축(0 x, 1 y), 가운데 c, 처음·끝, 반폭 h
    const truss = (ax, c, s, e, h) => { const at = (t, a, b) => ax ? [c[0] + a * h, t, c[2] + b * h] : [t, c[1] + a * h, c[2] + b * h], Q = [[-1, -1], [1, -1], [1, 1], [-1, 1]], n = Math.round((e - s) / 0.42), d = (e - s) / n; for (const q of Q) tube(at(s, ...q), at(e, ...q), 0.025, 6, al); for (let f = 0; f < 4; f++) { const a = Q[f], b = Q[(f + 1) % 4]; for (let i = 0; i < n; i++) tube(at(s + i * d, ...((i + f) % 2 ? a : b)), at(s + (i + 1) * d, ...((i + f) % 2 ? b : a)), 0.011, 4, al); for (const t of [s, e]) tube(at(t, ...a), at(t, ...b), 0.016, 4, al); } };
    for (const s of [-1, 1]) { const x = s * 5.32; truss(1, [x, 0, 0], 0.03, 6.62, 0.18); box(x - 0.27, 5.92, -0.27, x + 0.27, 5.97, 0.27, al); box(x - 0.27, 6.45, -0.27, x + 0.27, 6.50, 0.27, al); box(Math.min(s * 5.06, s * 6.14), -0.5, -0.62, Math.max(s * 5.06, s * 6.14), 0.03, 0.62, al);      // 다리, 보를 끼운 틀, 받침판
      for (const z of [-0.60, 0.02]) for (const [y, o] of [[0.03, 0], [0.34, 0.03]]) box(Math.min(s * (5.62 + o), s * (6.12 - o)), y, z + o, Math.max(s * (5.62 + o), s * (6.12 - o)), y + 0.30, z + 0.58 - o, cc); tube([x, 6.6, 0], [x, 6.78, 0], 0.05, 6, bk); }      // 누름돌과 꼭대기 도르래
    truss(0, [0, 6.21, 0], -5.12, 5.12, 0.18); for (const z of [0.235, -0.235]) tube([-4.98, 4.86, z], [4.98, 4.86, z], 0.022, 6, al); for (const x of [-3.6, -1.2, 1.2, 3.6]) { box(x - 0.13, 6.42, 0.10, x + 0.13, 6.60, 0.34, bk); box(x - 0.13, 6.42, -0.34, x + 0.13, 6.60, -0.10, bk); }      // 보, 현수막 아래의 추, 비추는 등
    const g = this.set(new THREE.BufferGeometry(), P, N, null, I); g.setAttribute('uv', new THREE.Float32BufferAttribute(new Float32Array(P.length / 3 * 2).fill(0.5), 2)); g.setAttribute('aC', new THREE.BufferAttribute(new Uint8Array(C), 4, true)); g.setAttribute('aM', new THREE.BufferAttribute(new Uint8Array(M), 4)); g.computeBoundingSphere(); return this.G.fr = g;
  },
  sheet(w, h, nx, ny, amp, seed) {      // 살짝 일렁이는 천 한 장(XY 평면, +Z 를 본다)
    const P = [], U = [], I = []; for (let j = 0; j <= ny; j++) for (let i = 0; i <= nx; i++) { const u = i / nx, v = j / ny, x = (u - 0.5) * w; P.push(x, (0.5 - v) * h, amp * (Math.sin(x * 2.3 + seed) * 0.5 + Math.sin(x * 5.1 + v * 2 + seed * 2) * 0.35) * (0.35 + 0.65 * Math.sin(v * 3.14)) + amp * 1.4 * v * v * Math.sin(x * 0.9 + seed)); U.push(u, v); if (i < nx && j < ny) { const a = j * (nx + 1) + i, b = a + nx + 1; I.push(a, b, a + 1, a + 1, b, b + 1); } }
    const g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.Float32BufferAttribute(P, 3)); g.setAttribute('uv', new THREE.Float32BufferAttribute(U, 2)); g.setIndex(I); g.computeVertexNormals(); return g;
  },
  // 바람 넣은 문: 통을 문 모양으로 굽힌 것. 반지름은 다리가 0.52, 위가 0.64
  air() {
    if (this.G.air) return this.G.air; const X = 5.66, Y = 5.95, c = 1.5, K = [[-X, -0.35], [-X, 0], [-X, 1.1], [-X, 2.2], [-X, 3.3], [-X, Y - c], [-X + c * 0.13, Y - c * 0.5], [-X + c * 0.5, Y - c * 0.13], [-X + c, Y], [-3.1, Y], [-2, Y], [-1, Y], [0, Y]], Q = K.concat(K.slice(0, -1).reverse().map(p => [-p[0], p[1]])), n = 18, P = [], N = [], U = [], I = [], S = [0]; for (let i = 1; i < Q.length; i++) S.push(S[i - 1] + Math.hypot(Q[i][0] - Q[i - 1][0], Q[i][1] - Q[i - 1][1])); const L = S[S.length - 1];
    Q.forEach((p, i) => { const a = Q[Math.max(0, i - 1)], b = Q[Math.min(Q.length - 1, i + 1)], l = Math.hypot(b[0] - a[0], b[1] - a[1]), nx = -(b[1] - a[1]) / l, ny = (b[0] - a[0]) / l, R = p[1] <= 0 ? 0.58 : 0.52 + 0.12 * g3step(Y - c, Y, p[1]); for (let k = 0; k <= n; k++) { const t = k / n * 6.28318, C = Math.cos(t), Z = Math.sin(t); P.push(p[0] + nx * C * R, p[1] + ny * C * R, Z * R); N.push(nx * C, ny * C, Z); U.push(S[i] / L, k / n); if (i < Q.length - 1 && k < n) { const e = i * (n + 1) + k, f = e + n + 1; I.push(e, f, e + 1, e + 1, f, f + 1); } } });
    const g = this.set(new THREE.BufferGeometry(), P, N, U, I); g.computeBoundingSphere(); g.userData = { L, C: 3.8 }; return this.G.air = g;
  },
  cloth(key, tex) { const m = this.M[key] || (this.M[key] = new THREE.MeshLambertMaterial({ map: tex, side: THREE.DoubleSide, emissive: 0xffffff, emissiveMap: tex, emissiveIntensity: 0 })); m.emissiveIntensity = T3.P.night ? 0.16 : 0; return m; },      // 밤에는 등이 비춘다
  arch(type) {
    const key = T3_EV[type] ? type : 'end', o = new THREE.Group(), add = (g, m) => { const q = new THREE.Mesh(g, m); o.add(q); return q; };
    if (T3_EV[key].air) { const g = this.air(); add(g, this.cloth('a' + key, this.airTex(key, g.userData.L, g.userData.C))); o.userData = { type: key }; return o; }
    if (!T3Goods.set('street')) return null; const G = this.G; let m = this.M.al; if (!m) { m = this.M.al = T3Goods.car(T3_GL.st, null, 'street'); const t = new THREE.DataTexture(new Uint8Array([255, 255, 255, 255]), 1, 1); t.needsUpdate = true; m.map = t; }
    add(this.frame(), m); const bm = k => this.cloth('b' + k, this.banner(k)), lm = this.cloth('l' + key, this.leg(key)), B = G.bn || (G.bn = [1, 4].map(s => this.sheet(9.92, 1.50, 44, 5, 0.022, s))), L = G.lg || (G.lg = this.sheet(0.46, 3.3, 3, 14, 0.012, 2)), F = [];
    for (const s of [0, 1]) { const f = add(B[s], bm(key)); f.position.set(0, 5.61, s ? -0.225 : 0.225); f.rotation.y = s * Math.PI; F.push(f); for (const x of [-5.32, 5.32]) { const l = add(L, lm); l.position.set(x, 2.75, s ? -0.225 : 0.225); l.rotation.y = s * Math.PI; } }
    o.userData = { type: key }; if (key === 'finish') o.userData.start = on => { const m = bm(on ? 'start' : 'finish'); for (const f of F) f.material = m; }; return o;
  },
  /* --- 길 위의 페인트(응원 글씨·남은 거리·결승선): 아스팔트의 알갱이가 비치고, 바퀴가 지나는 자리는 벗겨진다 --- */
  paint(sh, own) {
    const U = T3.pgU(); Object.assign(sh.uniforms, { tPA: U.tPA, uPA: U.uRA, tRk: T3.rkT, uRkO: T3.rkO });
    sh.vertexShader = 'varying vec2 vPw;\n' + sh.vertexShader.replace('#include <project_vertex>', '#include <project_vertex>\n { vec4 w = vec4(transformed, 1.0);\n#ifdef USE_INSTANCING\n w = instanceMatrix * w;\n#endif\n vPw = (modelMatrix * w).xz; }');
    sh.fragmentShader = 'varying vec2 vPw; uniform sampler2D tPA, tRk; uniform vec3 uPA; uniform vec2 uRkO;\n' + sh.fragmentShader.replace('#include <map_fragment>', own ? ' vec4 pt = texture2D(map, vMapUv); diffuseColor.rgb *= pt.rgb;\n' : ' diffuseColor.a *= texture2D(map, vMapUv).a;\n').replace('#include <color_fragment>', '#include <color_fragment>\n { vec2 wp = vPw + uRkO; vec4 d = texture2D(tPA, wp / 1.84615385), nf = texture2D(tRk, vec2(wp.x * 0.6 - wp.y * 0.8, wp.x * 0.8 + wp.y * 0.6) / 4.8), nz = texture2D(tRk, wp / 26.0); float wr = smoothstep(0.17, 0.36, nf.g * 0.6 + nz.g * 0.4 + (d.a - 0.72) * 0.9); vec3 c = diffuseColor.rgb; c = mix(vec3(dot(c, vec3(0.2126, 0.7152, 0.0722))), c, 0.80) * 0.54 * mix(vec3(1.0), d.rgb * uPA, 0.45) * (0.86 + 0.28 * nz.g); diffuseColor.rgb = c; diffuseColor.a *= mix(0.12, 0.94, wr); }');
  }
};
