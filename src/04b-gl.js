/* ===== 3D 지형 화면 (WebGL) =====
   도로·지형·물·길가 사물을 GPU 로 그린다(깊이 버퍼, 빛, 안개). 하늘·먼 산은 아래쪽 2D 캔버스, 라이더·이름표는 위쪽 2D 캔버스에 R 이 그린다.
   투영은 R 과 똑같다: 화면 x = W/2 + f/z·X,  y = hy − f/z·Y   (X, Y, z 는 카메라 기준 m).
   WebGL 을 못 쓰거나 느리면 R 이 예전 2D 그리기로 돌아간다. */
const G3_OFF = [3.84, 4.42, 8, 14, 24, 44, 75, 120, 190, 300, 600, 1500];   // 길 가운데에서 지형 격자 줄까지 거리(m)
const G3_NC = G3_OFF.length, G3_M = G3_NC * 2, G3_COLS = G3_M + 2;
const G3_ROWS = (() => { const a = []; for (let n = 0; n <= DRAW_MAX; n += n < 60 ? 1 : n < 120 ? 2 : 4) a.push(n); return a; })();
// 풍경별 지형: A 먼 산 높이(왼쪽·오른쪽 m), sc 산 크기(m), pw 뾰족함, wood 먼 숲 색, rock 바위 색, fields 논밭 색, trees 먼 나무, dens 한 칸·한쪽에 심는 수, wto 물이 끝나는 거리(m)
const G3_TH = {
  river:   { A: [26, 30], sc: 260, pw: 1.3, wood: '#3d8a4e', rock: '#857c6a', fields: [[176, 190, 92], [96, 150, 78], [150, 132, 88]], trees: ['tree', 'tree', 'tree2'], dens: 0.30, wto: 30, wl: 1.0 },
  hills:   { A: [58, 58], sc: 230, pw: 1.3, wood: '#7f8f3c', rock: '#8c7a5c', fields: [[196, 170, 84], [128, 150, 62], [166, 122, 76]], trees: ['treeA', 'treeB', 'tree'], dens: 0.30 },
  alpine:  { A: [210, 210], sc: 380, pw: 1.7, wood: '#3f6f52', rock: '#7f8791', trees: ['pine', 'pine', 'pineS'], dens: 0.50, snow: true },
  blossom: { A: [75, 75], sc: 220, pw: 1.3, wood: '#4f9455', rock: '#857c6a', trees: ['treeC', 'treeF', 'treeC2', 'treeF'], dens: 0.50 },
  forest:  { A: [95, 95], sc: 240, pw: 1.3, wood: '#2f7242', rock: '#7b7466', trees: ['treeF', 'pine', 'treeF'], dens: 0.75 },
  coast:   { A: [70, 0], sc: 320, pw: 1.4, wood: '#5f9255', rock: '#4a4c52', fields: [[186, 196, 96], [104, 158, 84], [70, 72, 78]], trees: ['tree', 'treeP', 'bushA'], dens: 0.22, wto: 1e9, wl: 2.2 },
  night:   { A: [0, 0], sc: 200, pw: 1, wood: '#18242c', rock: '#20242c', trees: null, dens: 0 }
};
function g3hash(x, y) { let h = (Math.imul(x, 374761393) + Math.imul(y, 668265263)) | 0; h = Math.imul(h ^ (h >>> 13), 1274126177); return ((h ^ (h >>> 16)) >>> 0) / 4294967296; }
function g3noise(x, y) { const xi = Math.floor(x), yi = Math.floor(y), fx = x - xi, fy = y - yi, u = fx * fx * (3 - 2 * fx), w = fy * fy * (3 - 2 * fy); return lerp(lerp(g3hash(xi, yi), g3hash(xi + 1, yi), u), lerp(g3hash(xi, yi + 1), g3hash(xi + 1, yi + 1), u), w); }
function g3fbm(x, y) { return g3noise(x, y) * 0.55 + g3noise(x * 2.1 + 5.3, y * 2.1 + 1.7) * 0.3 + g3noise(x * 4.3 + 9.1, y * 4.3 + 3.3) * 0.15; }
function g3step(a, b, x) { const t = clamp((x - a) / (b - a), 0, 1); return t * t * (3 - 2 * t); }

const G3_VS = 'attribute vec3 p; attribute vec3 c; attribute vec3 e; uniform vec4 u; uniform vec2 dz; varying vec3 vc; varying vec3 ve; varying float vz;' +
  'void main(){ vc = c; ve = e; vz = p.z; gl_Position = vec4(u.x * p.x, u.y * p.y + u.z * p.z, dz.x * p.z + dz.y, p.z); }';
const G3_PREC = '#ifdef GL_FRAGMENT_PRECISION_HIGH\nprecision highp float;\n#else\nprecision mediump float;\n#endif\n';
const G3_FS = G3_PREC + 'uniform vec3 fog; uniform vec3 shc; uniform vec3 lnc; uniform vec3 cnc; uniform vec4 m; varying vec3 vc; varying vec3 ve; varying float vz;' +
  'float hash(vec2 q){ return fract(sin(dot(q, vec2(12.9898, 78.233))) * 43758.5453); }' +
  'float noise(vec2 q){ vec2 i = floor(q), f = fract(q); f = f * f * (3.0 - 2.0 * f); return mix(mix(hash(i), hash(i + vec2(1.0, 0.0)), f.x), mix(hash(i + vec2(0.0, 1.0)), hash(i + vec2(1.0, 1.0)), f.x), f.y); }' +
  'void main(){ vec3 col = vc; float k = ve.x, nr = clamp(1.0 - vz / 140.0, 0.0, 1.0);' +
  ' if (k > 1.5) {' +                                   // 도로: ve.y 가로(길 반폭 단위), ve.z 길 따라 거리(m)
  '  float a = abs(ve.y), w = max(vz * m.z, 0.0005), d = ve.z;' +
  '  col *= 0.96 + nr * (noise(vec2(ve.y * 14.0, d * 4.0)) * 0.10 - 0.05) + (noise(vec2(ve.y * 1.3 + 3.0, d * 0.21)) * 0.08 - 0.04);' +
  '  vec3 sh = shc * (0.92 + nr * 0.16 * noise(vec2(ve.y * 30.0, d * 6.0)));' +
  '  col = mix(col, sh, smoothstep(1.0 - w, 1.0 + w, a));' +
  '  float el = smoothstep(0.90 - w, 0.90 + w, a) * (1.0 - smoothstep(0.95 - w, 0.95 + w, a)) * clamp(0.025 / w, 0.0, 1.0);' +
  '  col = mix(col, lnc, el * 0.95);' +
  '  float dv = min(vz * vz * m.w / 12.0, 0.5), ph = fract(d / 12.0);' +
  '  float dash = smoothstep(0.0, dv + 0.002, ph) * (1.0 - smoothstep(0.5, 0.5 + dv + 0.002, ph)); dash = mix(dash, 0.5, clamp(dv * 2.0, 0.0, 1.0));' +
  '  col = mix(col, cnc, (1.0 - smoothstep(0.022 - w, 0.022 + w, a)) * clamp(0.022 / w, 0.0, 1.0) * dash);' +
  ' } else {' +
  '  if (k > 0.5) {' +                                  // 물: 잔물결과 물비늘
  '   float w1 = noise(vec2(ve.y * 0.30 + m.x * 0.5, ve.z * 0.10 - m.x * 0.22)), w2 = noise(vec2(ve.y * 1.1 - m.x * 0.35, ve.z * 0.45 + m.x * 0.6));' +
  '   col += w1 * 0.14 + w2 * 0.08 * nr - 0.09; col += vec3(1.0, 0.97, 0.85) * pow(w1 * w2, 3.0) * 0.9;' +
  '  } else { col *= 0.93 + nr * (noise(ve.yz * 1.7) * 0.14 - 0.07) + (noise(ve.yz * 0.13 + 7.0) * 0.14 - 0.07); }' +
  '  col = mix(col, vec3(0.95, 0.97, 0.98), smoothstep(0.34, 0.5, k) * (1.0 - smoothstep(0.5, 0.66, k)) * 0.55);' +   // 물가의 흰 띠
  ' }' +
  ' gl_FragColor = vec4(mix(col, fog, 0.94 * pow(clamp(vz / m.y, 0.0, 1.0), 2.2)), 1.0); }';
const G3_SVS = 'attribute vec3 p; attribute vec3 q; uniform vec4 u; uniform vec2 dz; varying vec3 vq; varying float vz;' +
  'void main(){ vq = q; vz = p.z; gl_Position = vec4(u.x * p.x, u.y * p.y + u.z * p.z, dz.x * p.z + dz.y, p.z); }';
const G3_SFS = G3_PREC + 'uniform sampler2D tx; uniform vec3 fog; uniform vec4 m; varying vec3 vq; varying float vz;' +
  'void main(){ vec4 c = texture2D(tx, vq.xy) * vq.z; if (c.a < 0.012) discard; gl_FragColor = vec4(mix(c.rgb, fog * c.a, 0.94 * pow(clamp(vz / m.y, 0.0, 1.0), 2.2)), c.a); }';

const G3 = {
  gl: null, ok: false, c: null, rt: null, P: null, HT: null, KD: null, CL: null, uv: null, quads: 0, MAXQ: 2600,

  init(canvas) {
    this.ok = false; this.c = canvas;
    let gl = null; const opt = { alpha: true, premultipliedAlpha: true, antialias: true, depth: true, stencil: false, powerPreference: 'high-performance' };
    try { gl = canvas.getContext('webgl', opt) || canvas.getContext('experimental-webgl', opt); } catch (e) { gl = null; }
    if (!gl) return false;
    this.gl = gl;
    const prog = (vs, fs) => {
      const mk = (t, s) => { const o = gl.createShader(t); gl.shaderSource(o, s); gl.compileShader(o); if (!gl.getShaderParameter(o, gl.COMPILE_STATUS)) throw new Error(gl.getShaderInfoLog(o) || 'shader'); return o; };
      const p = gl.createProgram(); gl.attachShader(p, mk(gl.VERTEX_SHADER, vs)); gl.attachShader(p, mk(gl.FRAGMENT_SHADER, fs)); gl.linkProgram(p);
      if (!gl.getProgramParameter(p, gl.LINK_STATUS)) throw new Error(gl.getProgramInfoLog(p) || 'link');
      const loc = n => gl.getUniformLocation(p, n), at = n => gl.getAttribLocation(p, n);
      return { p, loc, at };
    };
    try {
      const a = prog(G3_VS, G3_FS), b = prog(G3_SVS, G3_SFS);
      this.pt = { p: a.p, ap: a.at('p'), ac: a.at('c'), ae: a.at('e'), u: a.loc('u'), dz: a.loc('dz'), fog: a.loc('fog'), shc: a.loc('shc'), lnc: a.loc('lnc'), cnc: a.loc('cnc'), m: a.loc('m') };
      this.ps = { p: b.p, ap: b.at('p'), aq: b.at('q'), u: b.loc('u'), dz: b.loc('dz'), fog: b.loc('fog'), m: b.loc('m'), tx: b.loc('tx') };
    } catch (e) { console.warn('3D 화면을 쓸 수 없어 2D 로 그립니다: ' + e.message); this.gl = null; return false; }
    // 지형 격자 (줄 수·칸 수가 정해져 있어 색인은 한 번만 만든다)
    const NR = G3_ROWS.length, idx = new Uint16Array((NR - 1) * (G3_COLS - 1) * 6); let k = 0;
    for (let r = 0; r < NR - 1; r++) for (let c = 0; c < G3_COLS - 1; c++) { const a = r * G3_COLS + c, b = a + G3_COLS; idx[k++] = a; idx[k++] = a + 1; idx[k++] = b; idx[k++] = a + 1; idx[k++] = b + 1; idx[k++] = b; }
    this.tv = new Float32Array(NR * G3_COLS * 9); this.tn = idx.length;
    this.tvb = gl.createBuffer(); gl.bindBuffer(gl.ARRAY_BUFFER, this.tvb); gl.bufferData(gl.ARRAY_BUFFER, this.tv.byteLength, gl.DYNAMIC_DRAW);
    this.tib = gl.createBuffer(); gl.bindBuffer(gl.ELEMENT_ARRAY_BUFFER, this.tib); gl.bufferData(gl.ELEMENT_ARRAY_BUFFER, idx, gl.STATIC_DRAW);
    const qi = new Uint16Array(this.MAXQ * 6); for (let q = 0; q < this.MAXQ; q++) { const a = q * 4; qi.set([a, a + 1, a + 2, a, a + 2, a + 3], q * 6); }
    this.sv = new Float32Array(this.MAXQ * 4 * 6);
    this.svb = gl.createBuffer(); gl.bindBuffer(gl.ARRAY_BUFFER, this.svb); gl.bufferData(gl.ARRAY_BUFFER, this.sv.byteLength, gl.DYNAMIC_DRAW);
    this.sib = gl.createBuffer(); gl.bindBuffer(gl.ELEMENT_ARRAY_BUFFER, this.sib); gl.bufferData(gl.ELEMENT_ARRAY_BUFFER, qi, gl.STATIC_DRAW);
    this.tex = gl.createTexture(); this.maxT = gl.getParameter(gl.MAX_TEXTURE_SIZE) || 2048;
    this.ok = true; return true;
  },

  // 길 가운데에서 om(m, 왼쪽이 −) 떨어진 곳의 땅 높이
  hAt(i, om) {
    const a = Math.abs(om); if (a <= G3_OFF[0]) return this.rt.elev[i];
    let c = 1; while (c < G3_NC - 1 && G3_OFF[c] < a) c++;
    const t = clamp((a - G3_OFF[c - 1]) / (G3_OFF[c] - G3_OFF[c - 1]), 0, 1), b = i * G3_M;
    return om < 0 ? lerp(this.HT[b + G3_NC - c], this.HT[b + G3_NC - 1 - c], t) : lerp(this.HT[b + G3_NC + c - 1], this.HT[b + G3_NC + c], t);
  },

  /* --- 코스가 정해지면 지형(높이·색)과 먼 나무, 그림 모음(아틀라스)을 만든다 --- */
  setRoute(rt, th) {
    if (!this.ok) return;
    const P = G3_TH[rt.def.theme] || G3_TH.hills, N = rt.n, M = G3_M, seed = hashStr(rt.id) % 977, tname = rt.def.theme;
    this.rt = rt; this.P = P; this.th = th;
    if (rt.g3) { this.HT = rt.g3.HT; this.KD = rt.g3.KD; this.CL = rt.g3.CL; }
    else {
      const HT = this.HT = new Float32Array(N * M), KD = this.KD = new Uint8Array(N * M), CL = this.CL = new Uint8Array(N * M * 3);
      // 크게 고른 높이 (먼 지형이 도로의 잔굴곡을 따라 출렁이지 않게)
      const es = new Float32Array(N), win = Math.min(120, (N >> 2) || 1); { let sum = 0; for (let k = -win; k <= win; k++) sum += rt.elev[(k + N * 8) % N]; for (let i = 0; i < N; i++) { es[i] = sum / (2 * win + 1); sum += rt.elev[(i + win + 1) % N] - rt.elev[(i - win + N * 8) % N]; } }
      const wl = rt.minE - (P.wl || 1), span = Math.max(30, rt.maxE - rt.minE), XO = new Float32Array(M), bl = Math.min(150, N >> 1);
      for (let j = 0; j < M; j++) XO[j] = j < G3_NC ? -G3_OFF[G3_NC - 1 - j] : G3_OFF[j - G3_NC];
      const far = (i, w) => { let f = g3fbm(i * SEG / P.sc, w); const b = i - (N - bl); if (b > 0) f = lerp(f, g3fbm((i - N) * SEG / P.sc, w), b / bl); return f; };   // 한 바퀴 돌아오는 곳에서 이어지게
      for (let i = 0; i < N; i++) for (let j = 0; j < M; j++) {
        const o = Math.abs(XO[j]), right = XO[j] > 0, sl = right ? rt.sr[i] : rt.sl[i], A = P.A[right ? 1 : 0];
        let y;
        if (P.wto && right && o >= 8 && o <= P.wto) { y = wl; KD[i * M + j] = 1; }
        else if (P.wto && right && o < 8) y = rt.elev[i] - (o > 4 ? 0.2 : 0);
        else {
          const mount = A * g3step(40, 330, o) * Math.pow(far(i, XO[j] / P.sc + seed), P.pw) * 1.7;
          if (P.wto && right) y = wl + 1.5 + mount;                                                                    // 강 건너편
          else y = lerp(rt.elev[i], es[i], g3step(30, 220, o)) + sl * clamp(o - 4.42, 0, 39.8) + mount;
        }
        HT[i * M + j] = y;
      }
      // 빛과 색
      const grass = hex2rgb(th.grass[0]), wood = hex2rgb(P.wood), rock = hex2rgb(P.rock), water = hex2rgb((th.water || ['#3f8fc8'])[0]), sand = [203, 188, 142], snow = [244, 248, 252], rockHi = [128, 134, 130];
      let lx = (th.sun[0] - 0.5) * 1.6, ly = 0.8, lz = 0.45; { const l = Math.hypot(lx, ly, lz); lx /= l; ly /= l; lz /= l; }
      const night = !!th.night;
      for (let i = 0; i < N; i++) {
        const ip = (i + 1) % N, im = (i - 1 + N) % N;
        for (let j = 0; j < M; j++) {
          const q = i * M + j, y = HT[q], o = Math.abs(XO[j]);
          const ja = j === 0 || j === G3_NC ? j : j - 1, jb = j === M - 1 || j === G3_NC - 1 ? j : j + 1;
          const dyo = jb > ja ? (HT[i * M + jb] - HT[i * M + ja]) / (XO[jb] - XO[ja]) : 0, dyz = (HT[ip * M + j] - HT[im * M + j]) / (2 * SEG);
          let c;
          if (KD[q]) c = water;
          else {
            const sm = Math.hypot(dyo, dyz), il = 1 / Math.hypot(dyo, 1, dyz), dot = (-dyo * lx + ly - dyz * lz) * il;
            c = grass.map((v, k) => lerp(v, wood[k], g3step(25, 150, o) * 0.6));
            if (P.wto && XO[j] > 0 && o < 8.5) c = c.map((v, k) => lerp(v, sand[k], 0.75));
            if (P.wto && XO[j] > 0 && o > 30 && y < HT[q] + 1) c = c.map((v, k) => lerp(v, sand[k], clamp(1 - (o - 30) / 20, 0, 0.6)));
            if (P.fields && o > 12 && sm < 0.22) {                    // 완만한 땅은 논밭처럼 조각조각 색이 다르다
              const h = g3hash(Math.floor(i * SEG / 84), Math.floor(XO[j] / 60) + seed), fc = P.fields[Math.floor(h * 3.999) % 3];
              if (h > 0.25) c = c.map((v, k) => lerp(v, fc[k], 0.5 * (1 - sm / 0.22)));
            }
            const rk = g3step(0.75, 1.45, sm); if (rk > 0) c = c.map((v, k) => lerp(v, rock[k], rk));
            if (P.snow) {
              const e = (y - rt.minE) / span + (g3noise(i * 0.05, j * 1.7) - 0.5) * 0.12, t = g3step(0.42, 0.74, e), u = g3step(0.80, 0.97, e) * (1 - g3step(1.3, 2.1, sm) * 0.6);
              c = c.map((v, k) => lerp(lerp(v, rockHi[k], t), snow[k], u));
            }
            const sh = night ? 0.95 : clamp(0.66 + 0.52 * dot, 0.5, 1.14);
            c = c.map(v => v * sh);
          }
          CL[q * 3] = clamp(c[0], 0, 255); CL[q * 3 + 1] = clamp(c[1], 0, 255); CL[q * 3 + 2] = clamp(c[2], 0, 255);
        }
      }
      // 길가 사물이 설 높이, 그리고 먼 산의 나무
      const spr3 = new Array(N), r = rng(hashStr(rt.id) + 31), snowY = rt.minE + span * 0.74;
      for (let i = 0; i < N; i++) {
        const sp = rt.spr[i]; if (sp) for (const s of sp) { s.om = s.o * ROAD_W; s.y3 = this.hAt(i, s.om); }
        if (!P.trees) continue;
        for (let side = -1; side <= 1; side += 2) {
          if (P.wto > 1e6 && side > 0) continue;                       // 바다 쪽
          let cnt = P.dens;
          while (cnt > 0) {
            if (r() < cnt) {
              const o = (P.wto && side > 0 ? 46 : 26) + r() * r() * 250, om = side * o, y = this.hAt(i, om), y2 = this.hAt(i, om + 6);
              if (Math.abs(y2 - y) < 7.5 && !(P.snow && y > snowY + 20)) {
                let k = P.trees[Math.floor(r() * P.trees.length)]; if (P.snow) k = y > snowY - span * 0.25 ? 'pineS' : 'pine';
                (spr3[i] || (spr3[i] = [])).push({ k, om, y3: y - 0.3, h: k === 'bushA' ? 1.5 + r() * 1.5 : 7 + r() * 7, sh: o < 90 && k !== 'bushA' });
              }
            }
            cnt -= 1;
          }
        }
      }
      rt.spr3 = spr3; rt.g3 = { HT, KD, CL };
    }
    this.atlas(rt);
  },

  atlas(rt) {
    const gl = this.gl, keys = new Set();
    for (const list of [rt.spr, rt.spr3]) for (const sp of list) if (sp) for (const s of sp) keys.add(s.k); keys.add('arch:start');
    const items = [...keys].map(k => ({ k, im: getSprite(k) }));
    { const c = document.createElement('canvas'); c.width = c.height = 64; const x = c.getContext('2d'), rg = x.createRadialGradient(32, 32, 2, 32, 32, 31); rg.addColorStop(0, 'rgba(0,0,0,.42)'); rg.addColorStop(0.6, 'rgba(0,0,0,.26)'); rg.addColorStop(1, 'rgba(0,0,0,0)'); x.fillStyle = rg; x.fillRect(0, 0, 64, 64); items.push({ k: '_sh', im: { img: c, aspect: 1 } }); }   // 땅 그림자
    items.sort((a, b) => b.im.img.height - a.im.img.height);
    const AW = this.maxT >= 4096 && (navigator.deviceMemory || 4) >= 4 ? 4096 : 2048, AH = 2048, pad = 3;
    let sc = 1, pos = null;
    for (let tries = 0; tries < 30 && !pos; tries++) {
      pos = []; let x = pad, y = pad, rh = 0;
      for (const it of items) {
        const w = Math.max(2, Math.ceil(it.im.img.width * sc)), h = Math.max(2, Math.ceil(it.im.img.height * sc));
        if (x + w + pad > AW) { x = pad; y += rh + pad; rh = 0; }
        if (y + h + pad > AH) { pos = null; break; }
        pos.push([x, y, w, h]); x += w + pad; rh = Math.max(rh, h);
      }
      if (!pos) sc *= 0.86;
    }
    const cv = document.createElement('canvas'); cv.width = AW; cv.height = AH; const g = cv.getContext('2d');
    this.uv = {};
    if (pos) items.forEach((it, n) => { const [x, y, w, h] = pos[n]; g.drawImage(it.im.img, x, y, w, h); this.uv[it.k] = [(x + 0.5) / AW, (y + 0.5) / AH, (x + w - 0.5) / AW, (y + h - 0.5) / AH, it.im.aspect]; });
    gl.bindTexture(gl.TEXTURE_2D, this.tex);
    gl.pixelStorei(gl.UNPACK_PREMULTIPLY_ALPHA_WEBGL, true);
    gl.texImage2D(gl.TEXTURE_2D, 0, gl.RGBA, gl.RGBA, gl.UNSIGNED_BYTE, cv);
    gl.generateMipmap(gl.TEXTURE_2D);
    gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MIN_FILTER, gl.LINEAR_MIPMAP_LINEAR); gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MAG_FILTER, gl.LINEAR);
    gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_WRAP_S, gl.CLAMP_TO_EDGE); gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_WRAP_T, gl.CLAMP_TO_EDGE);
  },

  /* --- 한 프레임: xw 는 R 이 계산한 칸별 가로 위치(m), f·hy 는 R 의 초점 거리·지평선(화소) --- */
  draw(Rr, v, base, frac, camX, camY, hy) {
    const gl = this.gl, rt = this.rt, th = this.th, N = rt.n, M = G3_M, xw = Rr.xw, W = Rr.W, H = Rr.H, f = Rr.f, HT = this.HT, KD = this.KD, CL = this.CL;
    const zFar = DRAW_MAX * SEG, near = 0.5, far = 1400;
    gl.viewport(0, 0, this.c.width, this.c.height);
    gl.clearColor(0, 0, 0, 0); gl.clearDepth(1); gl.depthMask(true); gl.clear(gl.COLOR_BUFFER_BIT | gl.DEPTH_BUFFER_BIT);
    gl.enable(gl.DEPTH_TEST); gl.depthFunc(gl.LEQUAL); gl.disable(gl.CULL_FACE);
    const fog = hex2rgb(th.haze).map(x => x / 255), road = hex2rgb(th.road[0]), U = [2 * f / W, 2 * f / H, 1 - 2 * hy / H, 0], DZ = [(far + near) / (far - near), -2 * far * near / (far - near)];
    const q = this.c.width / W, mm = [v.now % 600, zFar, 1 / (f * q * ROAD_W), 1 / (f * q * CAM_H)];

    // 지형·도로 격자
    const tv = this.tv; let p = 0;
    for (let r = 0; r < G3_ROWS.length; r++) {
      const n = G3_ROWS[r], i = (base + n) % N, z = n * SEG - frac, X0 = xw[n] - camX, d = ((base + n) % 2048) * SEG, b = i * M, ey = rt.elev[i] - camY;
      for (let c = 0; c < G3_COLS; c++) {
        if (c === G3_NC || c === G3_NC + 1) {                            // 도로 양 끝
          const s = c === G3_NC ? -1.13 : 1.13;
          tv[p++] = X0 + s * ROAD_W; tv[p++] = ey; tv[p++] = z; tv[p++] = road[0] / 255; tv[p++] = road[1] / 255; tv[p++] = road[2] / 255; tv[p++] = 2; tv[p++] = s; tv[p++] = d;
        } else {
          const j = c < G3_NC ? c : c - 2, o = j < G3_NC ? -G3_OFF[G3_NC - 1 - j] : G3_OFF[j - G3_NC], k = b + j;
          tv[p++] = X0 + o; tv[p++] = HT[k] - camY; tv[p++] = z; tv[p++] = CL[k * 3] / 255; tv[p++] = CL[k * 3 + 1] / 255; tv[p++] = CL[k * 3 + 2] / 255; tv[p++] = KD[k]; tv[p++] = o; tv[p++] = d;
        }
      }
    }
    const pt = this.pt; gl.useProgram(pt.p); gl.disable(gl.BLEND);
    gl.bindBuffer(gl.ARRAY_BUFFER, this.tvb); gl.bufferSubData(gl.ARRAY_BUFFER, 0, tv); gl.bindBuffer(gl.ELEMENT_ARRAY_BUFFER, this.tib);
    gl.enableVertexAttribArray(pt.ap); gl.vertexAttribPointer(pt.ap, 3, gl.FLOAT, false, 36, 0);
    gl.enableVertexAttribArray(pt.ac); gl.vertexAttribPointer(pt.ac, 3, gl.FLOAT, false, 36, 12);
    gl.enableVertexAttribArray(pt.ae); gl.vertexAttribPointer(pt.ae, 3, gl.FLOAT, false, 36, 24);
    gl.uniform4fv(pt.u, U); gl.uniform2fv(pt.dz, DZ); gl.uniform3fv(pt.fog, fog); gl.uniform4fv(pt.m, mm);
    gl.uniform3fv(pt.shc, hex2rgb(th.shoulder[0]).map(x => x / 255)); gl.uniform3fv(pt.lnc, hex2rgb(th.line).map(x => x / 255)); gl.uniform3fv(pt.cnc, hex2rgb(th.center).map(x => x / 255));
    gl.drawElements(gl.TRIANGLES, this.tn, gl.UNSIGNED_SHORT, 0);
    gl.disableVertexAttribArray(pt.ac); gl.disableVertexAttribArray(pt.ae);

    // 길가 사물 (먼 것부터, 반투명 겹침)
    const sv = this.sv, uv = this.uv, half = W / 2, ts = uv._sh, night = !!th.night; let n4 = 0, s6 = 0; const n0 = -Math.floor(v.camZ / SEG);      // n0: 출발선이 있는 칸(첫 바퀴의 문은 START)
    for (let n = DRAW_MAX - 1; n >= 1 && n4 < this.MAXQ; n--) {
      const i = (base + n) % N, a = rt.spr[i], b = rt.spr3[i]; if (!a && !b) continue;
      const z = n * SEG - frac; if (z < 1.5) continue;
      const sc = f / z, X0 = xw[n] - camX, fade = n > DRAW_MAX - 45 ? (DRAW_MAX - n) / 45 : 1;
      for (let li = 0; li < 2; li++) {
        const list = li ? b : a; if (!list) continue;
        for (let k = 0; k < list.length && n4 < this.MAXQ; k++) {
          const s = list[k], t = uv[s.k === 'arch:finish' && n === n0 ? 'arch:start' : s.k]; if (!t) continue;
          const hpx = s.h * sc; if (hpx < 2.5) continue;
          const w = s.h * t[4], X = X0 + s.om, cx = X * sc; if (cx + w * sc < -half || cx - w * sc > half) continue;
          let al = fade; if (s.arch) al *= clamp((z - 9) / 12, 0, 1); if (al <= 0.02) continue;
          const yb = s.y3 - camY, x1 = X - w / 2, x2 = X + w / 2, y2 = yb + s.h;
          if (s.sh && hpx > 14 && ts && n4 < this.MAXQ - 1) {            // 땅에 눕힌 그림자
            const sw = w * 0.46, sd = Math.min(1.8, w * 0.3), ys = yb + (li ? 0.38 : 0.07), xs = X + w * 0.1, sa = al * (night ? 0.5 : 1);
            sv[s6++] = xs - sw; sv[s6++] = ys; sv[s6++] = z + sd; sv[s6++] = ts[0]; sv[s6++] = ts[1]; sv[s6++] = sa;
            sv[s6++] = xs + sw; sv[s6++] = ys; sv[s6++] = z + sd; sv[s6++] = ts[2]; sv[s6++] = ts[1]; sv[s6++] = sa;
            sv[s6++] = xs + sw; sv[s6++] = ys; sv[s6++] = z - sd; sv[s6++] = ts[2]; sv[s6++] = ts[3]; sv[s6++] = sa;
            sv[s6++] = xs - sw; sv[s6++] = ys; sv[s6++] = z - sd; sv[s6++] = ts[0]; sv[s6++] = ts[3]; sv[s6++] = sa;
            n4++;
          }
          sv[s6++] = x1; sv[s6++] = y2; sv[s6++] = z; sv[s6++] = t[0]; sv[s6++] = t[1]; sv[s6++] = al;
          sv[s6++] = x2; sv[s6++] = y2; sv[s6++] = z; sv[s6++] = t[2]; sv[s6++] = t[1]; sv[s6++] = al;
          sv[s6++] = x2; sv[s6++] = yb; sv[s6++] = z; sv[s6++] = t[2]; sv[s6++] = t[3]; sv[s6++] = al;
          sv[s6++] = x1; sv[s6++] = yb; sv[s6++] = z; sv[s6++] = t[0]; sv[s6++] = t[3]; sv[s6++] = al;
          n4++;
        }
      }
    }
    this.quads = n4;
    if (n4) {
      const ps = this.ps; gl.useProgram(ps.p); gl.enable(gl.BLEND); gl.blendFunc(gl.ONE, gl.ONE_MINUS_SRC_ALPHA); gl.depthMask(false);
      gl.bindBuffer(gl.ARRAY_BUFFER, this.svb); gl.bufferSubData(gl.ARRAY_BUFFER, 0, sv.subarray(0, s6)); gl.bindBuffer(gl.ELEMENT_ARRAY_BUFFER, this.sib);
      gl.enableVertexAttribArray(ps.ap); gl.vertexAttribPointer(ps.ap, 3, gl.FLOAT, false, 24, 0);
      gl.enableVertexAttribArray(ps.aq); gl.vertexAttribPointer(ps.aq, 3, gl.FLOAT, false, 24, 12);
      gl.uniform4fv(ps.u, U); gl.uniform2fv(ps.dz, DZ); gl.uniform3fv(ps.fog, fog); gl.uniform4fv(ps.m, mm);
      gl.activeTexture(gl.TEXTURE0); gl.bindTexture(gl.TEXTURE_2D, this.tex); gl.uniform1i(ps.tx, 0);
      gl.drawElements(gl.TRIANGLES, n4 * 6, gl.UNSIGNED_SHORT, 0);
      gl.disableVertexAttribArray(ps.aq); gl.depthMask(true);
    }
  }
};
