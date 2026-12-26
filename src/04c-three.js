/* ===== 고급 3D 화면 (three.js, T3) =====
   길이 실제로 휘고 카메라가 따라 도는 진짜 3D. 지형은 길을 따라 100 m 덩이로 만들어 앞쪽 900 m 만 들고 있는다.
   - 길의 모양: 코스의 굽이값(rt.curve, 1/m)을 그대로 곡률로 보고 방위각을 쌓는다. 한 바퀴의 평균 곡률을 빼서
     한 바퀴 뒤에 같은 방향을 보게 한다 → 다음 바퀴는 같은 모양이 D 만큼 옮겨진 것.
   - 좌표: 길 기준 (칸 번호 i, 옆으로 om 미터) → 세계 좌표. 굽이 안쪽은 tanh 로 눌러서 지형이 접히지 않게 한다.
   - 큰 좌표에서 떨리지 않게 원점(origin)을 카메라 가까이로 옮겨 가며 그린다.
   모델은 T3Rider(04d-rider.js), T3Props(04e-props.js)가 있으면 쓰고, 없으면 단순한 도형으로 대신한다. */
const T3_NO = [4.42, 5.4, 7, 9.5, 13, 18, 25, 35, 48];                                             // 길 가까이: 2 m 마다 한 줄
const T3_FO = [48, 64, 84, 108, 136, 168, 205, 248, 298, 356, 424, 504, 600, 720], T3_FS = 5;       // 먼 곳: 10 m 마다 한 줄 (산이 뭉개지지 않게 옆으로 촘촘히)
const T3_CH = 50, T3_AHEAD = 9, T3_BACK = 1, T3_NEAR = 150;   // 덩이 = 50칸(100 m), 앞 9덩이·뒤 1덩이, 150 m 안쪽 사물만 자세한 모델·그림자
// 풍경별: A 먼 산 높이(왼·오), sc 산 크기, pw 뾰족함, wood 먼 숲 색, rock 바위 색, water {to 건너편까지 거리, wl 물이 길보다 낮은 정도},
// trees 먼 나무, dens 한 칸·한쪽에 심는 수, sun [방위(도, 진행 방향 기준 오른쪽 +), 높이(도)], fog [시작, 끝], ridge 먼 산 실루엣 높이
const T3_TH = {
  river:   { A: [32, 36], sc: 260, pw: 1.3, wood: '#3d8a4e', rock: '#857c6a', fields: ['#b0be5c', '#60964e', '#968458'], water: { to: 95, wl: 1.0 }, tuft: ['bush', 'bush', 'reed'], trees: ['tree', 'tree', 'tree2'], dens: 0.55, sun: [38, 46], sunC: '#fff2d8', sunI: 2.9, hemi: ['#cfe6ff', '#6f8f5a', 1.75], fog: [260, 860], ridge: [0.085, 0.045] },
  hills:   { A: [64, 64], sc: 230, pw: 1.3, wood: '#7f8f3c', rock: '#8c7a5c', fields: ['#c4aa54', '#80963e', '#a67a4c'], tuft: ['bushA', 'bushA', 'rock'], trees: ['treeA', 'treeB', 'tree'], dens: 0.5, sun: [-24, 13], sunC: '#ffc98a', sunI: 3.1, hemi: ['#ffd9b8', '#7a6a48', 1.55], fog: [220, 840], ridge: [0.11, 0.06] },
  alpine:  { A: [230, 230], sc: 380, pw: 1.7, wood: '#3f6f52', rock: '#7f8791', tuft: ['bush', 'rock', 'rock'], trees: ['pine', 'pine', 'pineS'], dens: 0.8, snow: true, sun: [-30, 50], sunC: '#fffaf0', sunI: 3.1, hemi: ['#cfe2ff', '#6c8470', 1.7], fog: [300, 880], ridge: [0.19, 0.10] },
  blossom: { A: [80, 80], sc: 220, pw: 1.3, wood: '#4f9455', rock: '#857c6a', tuft: ['bush'], trees: ['treeC', 'treeF', 'treeC2', 'treeF'], dens: 0.8, sun: [34, 44], sunC: '#fff3e2', sunI: 2.9, hemi: ['#e2ecff', '#7c9a68', 1.8], fog: [240, 840], ridge: [0.10, 0.05] },
  forest:  { A: [100, 100], sc: 240, pw: 1.3, wood: '#2f7242', rock: '#7b7466', tuft: ['bush', 'bush', 'rock'], trees: ['treeF', 'pine', 'treeF'], dens: 1.2, sun: [-36, 48], sunC: '#fff4dc', sunI: 2.9, hemi: ['#cfe6f4', '#587a50', 1.65], fog: [220, 800], ridge: [0.11, 0.06] },
  coast:   { A: [76, 0], sc: 320, pw: 1.4, wood: '#5f9255', rock: '#4a4c52', fields: ['#bac460', '#689e54', '#46484e'], water: { to: 1e9, wl: 2.2 }, tuft: ['bushA', 'bush', 'rockB'], trees: ['tree', 'treeP', 'bushA'], dens: 0.4, sun: [44, 40], sunC: '#fff6e0', sunI: 3.0, hemi: ['#cfe8ff', '#7a9468', 1.8], fog: [300, 900], ridge: [0.09, 0.0] },
  night:   { A: [0, 0], sc: 200, pw: 1, wood: '#18242c', rock: '#20242c', trees: null, dens: 0, sun: [30, 38], sunC: '#aab8ff', sunI: 1.5, hemi: ['#5560a8', '#3a3548', 2.6], fog: [140, 620], ridge: [0, 0], night: true }
};
const T3_SKY_VS = 'varying vec3 vDir; void main(){ vDir = position; gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0); }';
const T3_NOISE = 'float t3h(vec2 p){ p = fract(p * vec2(123.34, 456.21)); p += dot(p, p + 45.32); return fract(p.x * p.y); }\n' +
  'float t3n(vec2 p){ vec2 i = floor(p), f = fract(p); f = f * f * (3.0 - 2.0 * f); return mix(mix(t3h(i), t3h(i + vec2(1.0, 0.0)), f.x), mix(t3h(i + vec2(0.0, 1.0)), t3h(i + vec2(1.0, 1.0)), f.x), f.y); }\n';
const T3_SKY_FS = 'uniform vec3 uTop, uHor, uSun, uSunC, uCloud, uCloudSh; uniform float uTime, uNight, uCloudAmt; varying vec3 vDir;\n' + T3_NOISE +
  'float t3f(vec2 p){ float a = 0.5, s = 0.0; for (int k = 0; k < 4; k++){ s += a * t3n(p); p = p * 2.03 + vec2(17.1, 9.2); a *= 0.5; } return s; }\n' +
  'void main(){ vec3 d = normalize(vDir); float y = d.y;\n' +
  '  vec3 col = mix(uHor, uTop, pow(clamp(y, 0.0, 1.0), 0.5));\n' +
  '  float sd = max(dot(d, uSun), 0.0);\n' +
  '  col += uSunC * (pow(sd, 5.0) * 0.16 + pow(sd, 40.0) * 0.30) * (1.0 - uNight * 0.7);\n' +
  '  col = mix(col, uSunC * (3.2 - uNight * 1.6), smoothstep(0.99850, 0.99885, sd));\n' +
  '  if (uNight > 0.5 && y > 0.02) { vec2 g = floor(d.xz / (y + 0.35) * 150.0); float s = t3h(g); col += vec3(0.9, 0.92, 1.0) * step(0.9965, s) * (0.4 + 0.6 * t3h(g + 7.0)) * smoothstep(0.02, 0.2, y); }\n' +
  '#ifdef T3_CLOUDS\n' +
  '  if (y > 0.012) { vec2 p = d.xz / (y + 0.16) * 1.15 + uTime * vec2(0.0055, 0.0018); float c = t3f(p), c2 = t3f(p + uSun.xz * 0.2);\n' +
  '    float m = smoothstep(0.47, 0.66, c) * smoothstep(0.012, 0.17, y) * uCloudAmt; float lit = clamp(0.6 + (c - c2) * 3.4, 0.0, 1.0);\n' +
  '    vec3 cc = mix(uCloudSh, uCloud, lit) + uSunC * pow(sd, 8.0) * 0.22 * (1.0 - uNight);\n' +
  '    col = mix(col, cc, m); }\n' +
  '#endif\n' +
  '  gl_FragColor = vec4(col, 1.0);\n#include <tonemapping_fragment>\n#include <colorspace_fragment>\n}';
const T3_WATER_VS = 'varying vec3 vW;\n#include <fog_pars_vertex>\nvoid main(){ vec4 w = modelMatrix * vec4(position, 1.0); vW = w.xyz; vec4 mvPosition = viewMatrix * w; gl_Position = projectionMatrix * mvPosition;\n#include <fog_vertex>\n}';
const T3_WATER_FS = 'uniform vec3 uDeep, uSky, uSunC, uSun; uniform vec2 uOff; uniform float uTime; varying vec3 vW;\n#include <fog_pars_fragment>\n' + T3_NOISE +
  'float t3w(vec2 p){ return t3n(p * 0.55 + vec2(uTime * 0.55, uTime * 0.21)) * 0.6 + t3n(p * 1.7 - vec2(uTime * 0.4, uTime * 0.7)) * 0.4; }\n' +
  'void main(){ vec2 p = vW.xz + uOff; vec3 V = cameraPosition - vW; float dist = length(V); V /= dist;\n' +
  '  float amp = 1.1 / (1.0 + dist * 0.012), e = 0.3; float h0 = t3w(p), hx = t3w(p + vec2(e, 0.0)), hz = t3w(p + vec2(0.0, e));\n' +
  '  vec3 N = normalize(vec3((h0 - hx) / e * amp, 1.0, (h0 - hz) / e * amp));\n' +
  '  float fres = pow(1.0 - max(dot(N, V), 0.0), 3.0);\n' +
  '  vec3 col = mix(uDeep, uSky, clamp(0.10 + fres * 0.85, 0.0, 1.0));\n' +
  '  col += uSunC * pow(max(dot(N, normalize(V + uSun)), 0.0), 160.0) * 2.6;\n' +
  '  col += uSunC * pow(max(dot(reflect(-V, N), uSun), 0.0), 24.0) * 0.10;\n' +
  '  gl_FragColor = vec4(col, 1.0);\n#include <tonemapping_fragment>\n#include <colorspace_fragment>\n#include <fog_fragment>\n}';

// 후처리(품질 0 에서만): 밝은 곳 번짐(블룸) + 가장자리 어둡게 + 색 보정. 장면을 반정밀 실수 버퍼에 그린 뒤 화면에 옮긴다
const T3_FS_VS = 'varying vec2 vUv; void main(){ vUv = uv; gl_Position = vec4(position.xy, 0.0, 1.0); }';
const T3_BRIGHT_FS = 'uniform sampler2D tMap; uniform vec2 uPx; varying vec2 vUv; void main(){ vec3 c = (texture2D(tMap, vUv + uPx * vec2(-1.0, -1.0)).rgb + texture2D(tMap, vUv + uPx * vec2(1.0, -1.0)).rgb + texture2D(tMap, vUv + uPx * vec2(-1.0, 1.0)).rgb + texture2D(tMap, vUv + uPx * vec2(1.0, 1.0)).rgb) * 0.25;\n' +
  '  float l = max(c.r, max(c.g, c.b)); gl_FragColor = vec4(min(c, vec3(6.0)) * smoothstep(1.0, 1.8, l), 1.0); }';
const T3_BLUR_FS = 'uniform sampler2D tMap; uniform vec2 uDir; varying vec2 vUv; void main(){ vec3 c = texture2D(tMap, vUv).rgb * 0.227;\n' +
  '  c += (texture2D(tMap, vUv + uDir * 1.385).rgb + texture2D(tMap, vUv - uDir * 1.385).rgb) * 0.316; c += (texture2D(tMap, vUv + uDir * 3.231).rgb + texture2D(tMap, vUv - uDir * 3.231).rgb) * 0.0703; gl_FragColor = vec4(c, 1.0); }';
const T3_FINAL_FS = 'uniform sampler2D tMap, tBloom; uniform float uBloom, uVig, uSat; varying vec2 vUv; void main(){ vec3 col = texture2D(tMap, vUv).rgb + texture2D(tBloom, vUv).rgb * uBloom;\n' +
  '  vec2 q = vUv - 0.5; col *= 1.0 - dot(q, q) * uVig; float g = dot(col, vec3(0.2126, 0.7152, 0.0722)); col = max(mix(vec3(g), col, uSat), 0.0);\n' +
  '  gl_FragColor = vec4(col, 1.0);\n#include <tonemapping_fragment>\n#include <colorspace_fragment>\n}';

const T3 = {
  ok: false, rd: null, scene: null, cam: null, rt: null, th: null, P: null, pc: null, q: 0, chunks: new Map(), buckets: new Map(), singles: new Map(), riders: [], tags: [],
  ox: 0, oz: 0, fillAt: -1e9, time: 0, yaw: 0, look: 0, tris: 0, calls: 0, rotors: [],

  /* --- 준비 --- */
  init(canvas) {
    if (this.rd) return this.ok;
    if (typeof THREE === 'undefined') return false;
    let rd; try { rd = new THREE.WebGLRenderer({ canvas, antialias: true, alpha: false, powerPreference: 'high-performance' }); } catch (e) { return false; }
    if (!rd || !rd.getContext()) return false;
    this.rd = rd; this.canvas = canvas;
    rd.shadowMap.enabled = true; rd.shadowMap.type = THREE.PCFSoftShadowMap; rd.toneMapping = THREE.ACESFilmicToneMapping; rd.toneMappingExposure = 1.0;
    const sc = this.scene = new THREE.Scene(); sc.fog = new THREE.Fog(0xffffff, 200, 800);
    this.cam = new THREE.PerspectiveCamera(54, 1.6, 0.5, 12000);
    this.hemi = new THREE.HemisphereLight(0xffffff, 0x556644, 1.6); sc.add(this.hemi);
    const sun = this.sun = new THREE.DirectionalLight(0xffffff, 3); sun.castShadow = true; sc.add(sun); sc.add(sun.target);
    sun.shadow.mapSize.set(2048, 2048); sun.shadow.bias = -0.0004; sun.shadow.normalBias = 0.06;
    const oc = sun.shadow.camera; oc.left = -46; oc.right = 46; oc.top = 46; oc.bottom = -46; oc.near = 1; oc.far = 420; oc.updateProjectionMatrix();
    // 하늘 (카메라를 따라다니는 큰 공)
    this.skyU = { uTop: { value: new THREE.Color() }, uHor: { value: new THREE.Color() }, uSun: { value: new THREE.Vector3(0, 1, 0) }, uSunC: { value: new THREE.Color() }, uCloud: { value: new THREE.Color() }, uCloudSh: { value: new THREE.Color() }, uTime: { value: 0 }, uNight: { value: 0 }, uCloudAmt: { value: 1 } };
    this.sky = new THREE.Mesh(new THREE.SphereGeometry(9000, 32, 16), new THREE.ShaderMaterial({ uniforms: this.skyU, vertexShader: T3_SKY_VS, fragmentShader: T3_SKY_FS, side: THREE.BackSide, depthTest: false, depthWrite: false, fog: false, defines: { T3_CLOUDS: 1 } }));
    this.sky.renderOrder = -10; this.sky.frustumCulled = false; sc.add(this.sky);
    // 물 (카메라를 따라다니는 큰 판)
    this.waterU = THREE.UniformsUtils.merge([THREE.UniformsLib.fog, { uDeep: { value: new THREE.Color() }, uSky: { value: new THREE.Color() }, uSunC: { value: new THREE.Color() }, uSun: { value: new THREE.Vector3(0, 1, 0) }, uOff: { value: new THREE.Vector2() }, uTime: { value: 0 } }]);
    const wg = new THREE.PlaneGeometry(9000, 9000, 1, 1); wg.rotateX(-Math.PI / 2);
    this.water = new THREE.Mesh(wg, new THREE.ShaderMaterial({ uniforms: this.waterU, vertexShader: T3_WATER_VS, fragmentShader: T3_WATER_FS, fog: true })); this.water.frustumCulled = false; this.water.visible = false; sc.add(this.water);
    this.world = new THREE.Group(); sc.add(this.world);       // 지형 덩이
    this.propG = new THREE.Group(); sc.add(this.propG);       // 길가 사물
    this.riderG = new THREE.Group(); sc.add(this.riderG);
    this.backG = new THREE.Group(); sc.add(this.backG);       // 먼 산 실루엣
    // 밤 가로등: 등불(점)과 길바닥의 빛 웅덩이(납작한 판). 진짜 광원 대신 더하기 섞기로 그린다(가볍다)
    { const c = document.createElement('canvas'); c.width = c.height = 128; const g = c.getContext('2d'), gr = g.createRadialGradient(64, 64, 0, 64, 64, 64);
      gr.addColorStop(0, 'rgba(255,255,255,1)'); gr.addColorStop(0.18, 'rgba(255,255,255,.55)'); gr.addColorStop(0.5, 'rgba(255,255,255,.14)'); gr.addColorStop(1, 'rgba(255,255,255,0)'); g.fillStyle = gr; g.fillRect(0, 0, 128, 128);
      const tx = new THREE.CanvasTexture(c), N = 160, pg = new THREE.BufferGeometry(); pg.setAttribute('position', new THREE.BufferAttribute(new Float32Array(N * 3), 3));
      this.glow = new THREE.Points(pg, new THREE.PointsMaterial({ map: tx, size: 5.5, sizeAttenuation: true, transparent: true, blending: THREE.AdditiveBlending, depthWrite: false, color: new THREE.Color(0xffd9a0).multiplyScalar(2.2), fog: false })); this.glow.frustumCulled = false; this.glow.visible = false; sc.add(this.glow);
      const q = new THREE.PlaneGeometry(1, 1); q.rotateX(-Math.PI / 2);
      this.pool = new THREE.InstancedMesh(q, new THREE.MeshBasicMaterial({ map: tx, transparent: true, blending: THREE.AdditiveBlending, depthWrite: false, color: 0xffb060, opacity: 0.5, polygonOffset: true, polygonOffsetFactor: -4, polygonOffsetUnits: -4 }), N);
      this.pool.frustumCulled = false; this.pool.visible = false; this.pool.count = 0; sc.add(this.pool); this.nGlow = N; }
    this.matT = new THREE.MeshLambertMaterial({ vertexColors: true });
    this.matR = new THREE.MeshLambertMaterial({ color: 0xffffff });
    this.matP = new THREE.MeshLambertMaterial({ vertexColors: true });
    this.v1 = new THREE.Vector3(); this.v2 = new THREE.Vector3(); this.v3 = new THREE.Vector3(); this.pt = { x: 0, y: 0, z: 0, h: 0, g: 0 }; this.hq = { x: 0, z: 0 }; this.m4 = new THREE.Matrix4(); this.q4 = new THREE.Quaternion(); this.e3 = new THREE.Euler();
    this.fsCam = new THREE.OrthographicCamera(-1, 1, 1, -1, 0, 1); this.fsScene = new THREE.Scene();
    this.fsQuad = new THREE.Mesh(new THREE.PlaneGeometry(2, 2), null); this.fsQuad.frustumCulled = false; this.fsScene.add(this.fsQuad);
    const sm = (fs, u) => new THREE.ShaderMaterial({ uniforms: u, vertexShader: T3_FS_VS, fragmentShader: fs, depthTest: false, depthWrite: false, fog: false });
    this.mBright = sm(T3_BRIGHT_FS, { tMap: { value: null }, uPx: { value: new THREE.Vector2() } }); this.mBlur = sm(T3_BLUR_FS, { tMap: { value: null }, uDir: { value: new THREE.Vector2() } });
    this.mFinal = sm(T3_FINAL_FS, { tMap: { value: null }, tBloom: { value: null }, uBloom: { value: 0.55 }, uVig: { value: 0.55 }, uSat: { value: 1.1 } });
    this.hdr = rd.capabilities.isWebGL2 && (rd.extensions.has('EXT_color_buffer_float') || rd.extensions.has('EXT_color_buffer_half_float'));      // 없으면 후처리를 하지 않는다
    this.mobile = (navigator.maxTouchPoints || 0) > 0 && /Android|iPhone|iPad|Mobile/i.test(navigator.userAgent || '');                    // 폰·태블릿은 후처리 없이, 그림자 지도를 작게
    this.ok = true; return true;
  },
  // 후처리용 버퍼 (화면 크기가 바뀌면 다시 만든다)
  targets(w, h) {
    for (const k of ['fb', 'fbA', 'fbB']) if (this[k]) { this[k].dispose(); this[k] = null; }
    if (!this.hdr || this.q > 0 || this.noPost || this.mobile) return;
    const o = { type: THREE.HalfFloatType, minFilter: THREE.LinearFilter, magFilter: THREE.LinearFilter, depthBuffer: false }, bw = Math.max(8, w >> 2), bh = Math.max(8, h >> 2);
    this.fb = new THREE.WebGLRenderTarget(w, h, Object.assign({}, o, { depthBuffer: true, samples: 4 })); this.fbA = new THREE.WebGLRenderTarget(bw, bh, o); this.fbB = new THREE.WebGLRenderTarget(bw, bh, o);
  },
  pass(mat, src, dst) { mat.uniforms.tMap.value = src.texture; this.fsQuad.material = mat; this.rd.setRenderTarget(dst); this.rd.render(this.fsScene, this.fsCam); },
  // 품질: 0 가장 좋음 · 1 그림자 작게, 해상도 0.75 · 2 그림자·구름 끔, 해상도 0.6
  quality(q) {
    this.q = q; if (!this.ok) return;
    this.rd.shadowMap.enabled = q < 2; this.sun.castShadow = q < 2;
    const ms = q === 0 && !this.mobile ? 2048 : 1024; if (this.sun.shadow.mapSize.x !== ms) { this.sun.shadow.mapSize.set(ms, ms); if (this.sun.shadow.map) { this.sun.shadow.map.dispose(); this.sun.shadow.map = null; } }
    const want = q < 2 ? 1 : undefined, sm = this.sky.material; if (sm.defines.T3_CLOUDS !== want) { if (want) sm.defines.T3_CLOUDS = 1; else delete sm.defines.T3_CLOUDS; sm.needsUpdate = true; }
    this.matT.needsUpdate = this.matR.needsUpdate = this.matP.needsUpdate = true; this.fillAt = -1e9;
  },
  resize(W, H) { if (!this.ok) return; const k = [1, 0.75, 0.6][this.q] || 1, w = Math.round(W * k), h = Math.round(H * k); this.rd.setPixelRatio(1); this.rd.setSize(w, h, false); this.W = W; this.H = H; this.targets(w, h); },

  /* --- 길의 모양과 지형 --- */
  path(rt) {
    if (rt.t3) return rt.t3;
    const n = rt.n, px = new Float64Array(n + 1), pz = new Float64Array(n + 1), hd = new Float32Array(n + 1), ks = new Float32Array(n), es = new Float32Array(n);
    let mean = 0; for (let i = 0; i < n; i++) mean += rt.curve[i]; mean /= n;
    for (let i = 0; i < n; i++) { const k = rt.curve[i] - mean, hm = hd[i] + k * SEG / 2; hd[i + 1] = hd[i] + k * SEG; px[i + 1] = px[i] + Math.sin(hm) * SEG; pz[i + 1] = pz[i] - Math.cos(hm) * SEG; }
    hd[n] = hd[0];
    const box = (src, dst, win) => { let sum = 0; for (let k = -win; k <= win; k++) sum += src[(k + n * 8) % n]; for (let i = 0; i < n; i++) { dst[i] = sum / (2 * win + 1); sum += src[(i + win + 1) % n] - src[(i - win + n * 8) % n]; } };
    const kc = new Float32Array(n); for (let i = 0; i < n; i++) kc[i] = rt.curve[i] - mean;
    box(kc, ks, Math.min(18, (n >> 3) || 1)); box(rt.elev, es, Math.min(120, (n >> 2) || 1));
    return rt.t3 = { n, px, pz, hd, ks, es, dx: px[n] - px[0], dz: pz[n] - pz[0] };
  },
  // (칸 i, 옆 om) → 한 바퀴째 세계 좌표 (x, z). 굽이 안쪽은 눌러서 접히지 않게 한다
  xz(i, om, out) {
    const pc = this.pc, k = pc.ks[i === pc.n ? 0 : i], h = pc.hd[i];
    if (om * k > 0 && Math.abs(k) > 1e-4) { const lim = Math.max(60, 0.8 / Math.abs(k)); om = (om < 0 ? -1 : 1) * lim * Math.tanh(Math.abs(om) / lim); }
    out.x = pc.px[i] + Math.cos(h) * om; out.z = pc.pz[i] + Math.sin(h) * om; return out;
  },
  // 거리 z(m, 바퀴를 넘어 계속 커지는 값) → 길 가운데의 세계 좌표·방위각·경사
  at(z, out) {
    const pc = this.pc, rt = this.rt, n = pc.n, j = z / SEG, j0 = Math.floor(j), t = j - j0, lap = Math.floor(j0 / n), i = j0 - lap * n;
    out.x = lerp(pc.px[i], pc.px[i + 1], t) + lap * pc.dx; out.z = lerp(pc.pz[i], pc.pz[i + 1], t) + lap * pc.dz;
    out.y = lerp(rt.elev[i], rt.elev[i + 1], t); out.h = lerp(pc.hd[i], pc.hd[i + 1], t); out.g = rt.grade[i]; return out;
  },
  // 지형 높이 (칸 i, 옆 om). 길 폭 안쪽은 길 높이. 산의 모양은 세계 좌표의 잡음으로 정한다(길을 따라 늘어지지 않게).
  // 한 바퀴의 끝 300 m 는 다음 바퀴 첫머리의 잡음으로 서서히 바꿔 이음매가 없게 한다.
  hAt(i, om) {
    const rt = this.rt, P = this.P, pc = this.pc, n = pc.n; i = ((i % n) + n) % n;
    const o = Math.abs(om), right = om > 0, e = rt.elev[i]; if (o <= 4.42) return e;
    const w = this.xz(i, om, this.hq), wx = w.x, wz = w.z, bl = Math.min(150, n >> 1), b = i - (n - bl), sd = this.seed;
    const far = (sc, ox) => { const f = g3fbm(wx / sc + ox, wz / sc + sd); return b > 0 ? lerp(f, g3fbm((wx - pc.dx) / sc + ox, (wz - pc.dz) / sc + sd), b / bl) : f; };
    const mount = A => A <= 0 ? 0 : A * g3step(40, 330, o) * (Math.pow(far(P.sc, 0), P.pw) * 1.7 + 0.24 * g3step(140, 420, o) * (1 - Math.abs(2 * far(P.sc * 0.3, 9.7) - 1)));
    const bump = (far(21, 3.3) - 0.5) * 2.2 * g3step(7, 40, o) + (far(70, 6.1) - 0.5) * 9 * g3step(30, 160, o);
    if (P.water && right) {
      const wl = this.wl, drop = Math.max(7, (e - wl) * 2.4 + 4), bank = lerp(e - 0.12, wl - 3, g3step(5.2, 5.2 + drop, o));
      if (o > P.water.to) return Math.max(bank, wl - 3 + g3step(P.water.to, P.water.to + 34, o) * (5.5 + mount(P.A[1])) + bump * g3step(P.water.to + 10, P.water.to + 50, o));
      return bank;
    }
    const sl = right ? rt.sr[i] : rt.sl[i];
    return lerp(e, pc.es[i], g3step(30, 220, o)) + sl * 52 * (1 - Math.exp(-(o - 4.42) / 46)) + mount(P.A[right ? 1 : 0]) + bump;
  },

  /* --- 코스가 정해지면 --- */
  setRoute(rt, th) {
    if (!this.ok) return;
    const P = this.P = T3_TH[rt.def.theme] || T3_TH.hills, C = c => new THREE.Color(c);
    this.rt = rt; this.th = th; this.pc = this.path(rt); this.seed = hashStr(rt.id) % 977; this.wl = rt.minE - (P.water ? P.water.wl : 1);
    this.clear();
    { const hsl = {}, gr = C(th.grass[0]); gr.getHSL(hsl); gr.setHSL(hsl.h, hsl.s * 0.82, hsl.l);      // 풀색은 채도를 조금 낮춘다 (형광빛이 돌지 않게)
      this.tc = { grass: gr, dry: gr.clone().lerp(C('#c9c06a'), 0.45), dark: gr.clone().lerp(C('#1f4d2c'), 0.5), wood: C(P.wood), rock: C(P.rock), sand: C('#cbbc8e'), snow: C('#f4f8fc'), rockHi: C('#80868a'), bed: C('#5d7f8a'), fields: P.fields ? P.fields.map(C) : null, span: Math.max(30, rt.maxE - rt.minE) };
      if (P.night) { this.tc.dry = gr.clone(); this.tc.dark = gr.clone(); }
      this.v2c = new THREE.Color(); }
    // 빛·하늘·안개
    const az = P.sun[0] * Math.PI / 180, el = P.sun[1] * Math.PI / 180, sd = this.sunDir = new THREE.Vector3(Math.sin(az) * Math.cos(el), Math.sin(el), -Math.cos(az) * Math.cos(el));
    this.sun.color.set(P.sunC); this.sun.intensity = P.sunI; this.hemi.color.set(P.hemi[0]); this.hemi.groundColor.set(P.hemi[1]); this.hemi.intensity = P.hemi[2];
    const haze = C(th.haze); this.scene.fog.color.copy(haze); this.scene.fog.near = P.fog[0]; this.scene.fog.far = P.fog[1];
    const U = this.skyU; U.uTop.value.set(th.sky[0]); U.uHor.value.copy(haze).lerp(C(th.sky[1]), 0.35); U.uSun.value.copy(sd); U.uSunC.value.set(th.sun[2]); U.uNight.value = P.night ? 1 : 0;
    U.uCloud.value.set(th.cloud); U.uCloudSh.value.set(th.cloud).lerp(C(th.sky[0]), P.night ? 0.2 : 0.38); U.uCloudAmt.value = P.night ? 0.45 : 0.9;
    this.water.visible = !!P.water;
    if (P.water) { const W = this.waterU; W.uDeep.value.set(th.water[0]).multiplyScalar(0.62); W.uSky.value.copy(C(th.sky[1])).lerp(C(th.sky[0]), 0.35); W.uSunC.value.set(th.sun[2]); W.uSun.value.copy(sd); }
    this.roadTex(th); this.groundTex(); this.backdrop(rt, th, P);
    this.buildProps(rt, P);
    const p0 = this.at(0, this.pt); this.ox = p0.x; this.oz = p0.z; this.yaw = null; this.fillAt = -1e9; this.time = 0;
  },
  clear() {
    for (const c of this.chunks.values()) { this.world.remove(c); c.traverse(o => { if (o.geometry) o.geometry.dispose(); }); } this.chunks.clear();
    for (const b of this.buckets.values()) { this.propG.remove(b.mesh); b.mesh.dispose(); } this.buckets.clear();
    for (const s of this.singles.values()) this.propG.remove(s); this.singles.clear();
    while (this.backG.children.length) { const m = this.backG.children[0]; this.backG.remove(m); m.geometry.dispose(); if (m.material.map) m.material.map.dispose(); m.material.dispose(); }
  },
  // 도로 무늬: 아스팔트 + 갓길 + 흰 가장자리선 + 노란 점선. 가로 = 길 폭 8.84 m, 세로 = 12 m 되풀이
  roadTex(th) {
    const c = document.createElement('canvas'), S = 512; c.width = c.height = S; const g = c.getContext('2d'), r = rng(3), X = m => (m + 4.42) / 8.84 * S;
    g.fillStyle = mixHex(th.road[0], '#8a8d92', th.night ? 0.05 : 0.2); g.fillRect(0, 0, S, S);
    for (let i = 0; i < 9000; i++) { const v = r(); g.fillStyle = v < 0.5 ? 'rgba(255,255,255,' + (0.02 + r() * 0.05) + ')' : 'rgba(0,0,0,' + (0.03 + r() * 0.07) + ')'; g.fillRect(r() * S, r() * S, 1 + r() * 2, 1 + r() * 2); }
    for (let i = 0; i < 14; i++) { g.strokeStyle = 'rgba(0,0,0,' + (0.03 + r() * 0.04) + ')'; g.lineWidth = 1 + r() * 2; g.beginPath(); let x = X(-3.3 + r() * 6.6), y = r() * S; g.moveTo(x, y); for (let k = 0; k < 6; k++) { x += (r() - 0.5) * 26; y += 20 + r() * 40; g.lineTo(x, y); } g.stroke(); }   // 잔금
    for (const side of [-1, 1]) {      // 갓길(자갈)
      const x0 = X(side < 0 ? -4.42 : 3.72), w = X(-3.72) - X(-4.42); g.fillStyle = th.shoulder[0]; g.fillRect(x0, 0, w, S);
      for (let i = 0; i < 1500; i++) { g.fillStyle = r() < 0.5 ? 'rgba(255,255,255,' + (0.05 + r() * 0.10) + ')' : 'rgba(0,0,0,' + (0.05 + r() * 0.12) + ')'; g.fillRect(x0 + r() * w, r() * S, 1 + r() * 2.5, 1 + r() * 2.5); }
    }
    g.fillStyle = th.line; g.fillRect(X(-3.4), 0, X(-3.22) - X(-3.4), S); g.fillRect(X(3.22), 0, X(3.4) - X(3.22), S);
    g.fillStyle = th.center; g.fillRect(X(-0.075), 0, X(0.075) - X(-0.075), S * 4 / 12);
    const t = new THREE.CanvasTexture(c); t.colorSpace = THREE.SRGBColorSpace; t.wrapT = THREE.RepeatWrapping; t.anisotropy = Math.min(8, this.rd.capabilities.getMaxAnisotropy());
    if (this.matR.map) this.matR.map.dispose(); this.matR.map = t; this.matR.needsUpdate = true;
  },
  // 땅 무늬: 밝기만 살짝 다른 부드러운 얼룩 (꼭짓점 색에 곱해진다). 9 m 마다 되풀이
  groundTex() {
    if (this.matT.map) return;
    const S = 512, mkc = () => { const c = document.createElement('canvas'); c.width = c.height = S; return c; }, c = mkc(), g = c.getContext('2d'), r = rng(11);
    g.fillStyle = '#e2e2e2'; g.fillRect(0, 0, S, S);
    // 얼룩을 크기별로 따로 그린 뒤 한 장씩 통째로 흐려서 얹는다 (도형마다 흐리면 아주 느리다)
    const layer = (n, lo, hi, al, blur) => {
      const l = mkc(), q = l.getContext('2d');
      for (let i = 0; i < n; i++) { const x = r() * S, y = r() * S, rad = lo + r() * (hi - lo), lite = r() < 0.5, rot = r() * 3, ry = rad * (0.5 + r() * 0.5); q.fillStyle = 'rgba(' + (lite ? '255,255,240' : '40,62,30') + ',' + (al * (0.5 + r() * 0.5)) + ')';
        for (const dx of [-S, 0, S]) for (const dy of [-S, 0, S]) { if (x + dx < -hi || x + dx > S + hi || y + dy < -hi || y + dy > S + hi) continue; q.beginPath(); q.ellipse(x + dx, y + dy, rad, ry, rot, 0, 6.3); q.fill(); } }
      g.filter = blur ? 'blur(' + blur + 'px)' : 'none'; g.drawImage(l, 0, 0); g.filter = 'none';
    };
    layer(70, 20, 70, 0.22, 5); layer(500, 4, 12, 0.16, 1.5); layer(2600, 0.8, 2.4, 0.2, 0);
    const t = new THREE.CanvasTexture(c); t.colorSpace = THREE.SRGBColorSpace; t.wrapS = t.wrapT = THREE.RepeatWrapping; t.anisotropy = Math.min(4, this.rd.capabilities.getMaxAnisotropy()); this.matT.map = t; this.matT.needsUpdate = true;
  },
  // 먼 산 실루엣 두 겹 (카메라를 따라다닌다 = 아주 먼 곳). 밤 도시는 창에 불 켜진 건물 띠
  backdrop(rt, th, P) {
    const C = c => new THREE.Color(c), haze = C(th.haze), seed = hashStr(rt.id) % 50;
    const ring = (R, amp, base, color, sd, snow, order) => {
      if (amp <= 0) return;
      const r = rng(sd), ks = [1, 2, 3, 5, 8, 13, 21, 34].map(k => ({ k, a: 1 / Math.pow(k, 0.9) * (0.5 + r()), p: r() * 6.283 })), N = 200, rows = [0, 0.45, 0.8, 1], pos = [], col = [], idx = [];
      const hAt = a => { let y = 0, s = 0; for (const q of ks) { y += q.a * Math.sin(a * q.k + q.p); s += q.a; } return base + amp * (0.5 + 0.5 * y / s * 2.2); };
      const cb = C(color), cs = C('#f4f8fc');
      for (let i = 0; i <= N; i++) {
        const a = i / N * 6.2832, top = Math.max(0.01, hAt(a)) * R;
        for (let k = 0; k < rows.length; k++) {
          const f = rows[k], y = k === 0 ? -0.06 * R : top * f; pos.push(Math.sin(a) * R, y, -Math.cos(a) * R);
          const c = cb.clone().lerp(haze, 0.62 - 0.3 * f); if (snow && f > 0.5) c.lerp(cs, clamp((top * f / R - snow) / 0.035, 0, 1) * 0.9); col.push(c.r, c.g, c.b);
        }
        if (i < N) for (let k = 0; k < rows.length - 1; k++) { const a0 = i * rows.length + k, b0 = a0 + rows.length; idx.push(a0, b0, a0 + 1, a0 + 1, b0, b0 + 1); }
      }
      const g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3)); g.setAttribute('color', new THREE.Float32BufferAttribute(col, 3)); g.setIndex(idx);
      const m = new THREE.Mesh(g, new THREE.MeshBasicMaterial({ vertexColors: true, fog: false, depthTest: false, depthWrite: false, side: THREE.DoubleSide })); m.renderOrder = order; m.frustumCulled = false; this.backG.add(m);
    };
    ring(7000, P.ridge[0], 0.012, th.far, 11 + seed, th.snow ? P.ridge[0] * 0.62 : 0, -9);
    ring(5200, P.ridge[1], 0.004, th.near, 31 + seed, 0, -8);
    if (th.city) {      // 도시 실루엣 (밤에는 창에 불)
      const c = document.createElement('canvas'); c.width = 2048; c.height = 256; const g = c.getContext('2d'), r = rng(5); let x = 0;
      while (x < c.width) {
        const bw = 14 + r() * 34, cl = 0.5 + 0.5 * Math.sin(x / c.width * 6.283 * 4 + 1), bh = c.height * (0.10 + r() * 0.5 * cl + 0.25 * cl);
        g.fillStyle = th.night ? mixHex('#141a3c', '#252b5c', r()) : mixHex('#6f8fae', th.haze, 0.55 + r() * 0.25); g.fillRect(x, c.height - bh, bw, bh);
        if (th.night) { for (let wy = c.height - bh + 5; wy < c.height - 4; wy += 8) for (let wx = x + 3; wx < x + bw - 3; wx += 6) if (r() < 0.32) { g.fillStyle = r() < 0.8 ? '#ffd98a' : '#bfe0ff'; g.fillRect(wx, wy, 3, 4); } }
        x += bw + (r() < 0.25 ? r() * 34 : 1);
      }
      const t = new THREE.CanvasTexture(c); t.colorSpace = THREE.SRGBColorSpace; t.wrapS = THREE.RepeatWrapping; t.repeat.set(3, 1);
      const R = 4200, hgt = R * (th.night ? 0.12 : 0.045), geo = new THREE.CylinderGeometry(R, R, hgt, 96, 1, true); geo.translate(0, hgt / 2 - R * 0.002, 0);
      const m = new THREE.Mesh(geo, new THREE.MeshBasicMaterial({ map: t, alphaTest: 0.5, fog: false, depthTest: false, depthWrite: false, side: THREE.BackSide })); m.renderOrder = -7; m.frustumCulled = false; this.backG.add(m);
    }
  },

  /* --- 지형 덩이 (100 m) --- */
  // 땅 색: 풀 → 먼 숲, 논밭 조각, 물가 모래, 가파른 곳 바위, 높은 곳 눈
  tcol(i, om, y, steep, cc) {
    const P = this.P, rt = this.rt, C = this.tc, o = Math.abs(om), right = om > 0, wl = this.wl;
    const v = g3fbm(i * SEG / 130 + 7.7, om / 130 + this.seed);                                  // 풀밭의 얼룩 (밝고 마른 곳, 짙은 곳)
    cc.copy(C.grass).lerp(v > 0.5 ? C.dry : C.dark, Math.abs(v - 0.5) * 0.9).lerp(C.wood, g3step(25, 150, o) * 0.6);
    if (C.fields && o > 12 && steep < 0.22) { const h = g3hash(Math.floor(i * SEG / 84), Math.floor(om / 60) + this.seed); if (h > 0.25) cc.lerp(C.fields[Math.floor(h * 3.999) % 3], 0.5 * (1 - steep / 0.22)); }
    if (P.water && right) { cc.lerp(C.sand, clamp(1 - (y - wl - 0.2) / 1.6, 0, 1) * 0.85); if (y < wl) cc.lerp(C.bed, clamp((wl - y) / 1.5, 0, 1)); }
    const rk = g3step(0.7, 1.3, steep); if (rk > 0) cc.lerp(C.rock, rk);
    if (P.snow) { const e = (y - rt.minE) / C.span + (g3noise(i * 0.05, om * 0.02) - 0.5) * 0.12; cc.lerp(C.rockHi, g3step(0.50, 0.85, e)).lerp(C.snow, g3step(0.95, 1.25, e) * (1 - g3step(1.1, 1.9, steep) * 0.7)); }
    return cc.multiplyScalar(0.92 + 0.16 * g3noise(i * SEG / 9 + 1.7, om / 9 + this.seed));
  },
  // 격자 한 장(한쪽): offs 옆 거리들, step 칸마다 한 줄. seam 이 있으면 바깥 끝 줄을 먼 격자에 맞춘다(틈이 안 벌어지게).
  grid(out, j0, step, offs, side, ax, az, seam) {
    const pc = this.pc, n = pc.n, K = offs.length, R = T3_CH / step + 1, RR = R + 2, o2 = this.v3, cc = this.v2c;
    const X = new Float32Array(RR * K), Y = new Float32Array(RR * K), Z = new Float32Array(RR * K);
    for (let r = 0; r < RR; r++) {
      const j = j0 + (r - 1) * step, lap = Math.floor(j / n), i = j - lap * n;
      for (let k = 0; k < K; k++) { const q = r * K + k, om = side * offs[k]; this.xz(i, om, o2); X[q] = o2.x + lap * pc.dx - ax; Z[q] = o2.z + lap * pc.dz - az; Y[q] = this.hAt(i, om); }
    }
    const base = out.pos.length / 3, v0 = Math.floor(j0 * SEG / 9), res = seam ? null : { p: new Float32Array(R * 3), n: new Float32Array(R * 3), c: new Float32Array(R * 3) };
    for (let r = 1; r <= R; r++) {
      const j = j0 + (r - 1) * step, i = ((j % n) + n) % n;
      for (let k = 0; k < K; k++) {
        const q = r * K + k, om = side * offs[k];
        const qa = k === 0 ? q : q - 1, qb = k === K - 1 ? q : q + 1, qu = q - K, qd = q + K;
        const ax_ = X[qb] - X[qa], ay_ = Y[qb] - Y[qa], az_ = Z[qb] - Z[qa], bx = X[qd] - X[qu], by = Y[qd] - Y[qu], bz = Z[qd] - Z[qu];
        let nx = ay_ * bz - az_ * by, ny = az_ * bx - ax_ * bz, nz = ax_ * by - ay_ * bx; if (ny < 0) { nx = -nx; ny = -ny; nz = -nz; } const il = 1 / (Math.hypot(nx, ny, nz) || 1); nx *= il; ny *= il; nz *= il;
        let x = X[q], y = Y[q], z = Z[q];
        this.tcol(i, om, y, Math.sqrt(Math.max(0, 1 - ny * ny)) / Math.max(0.05, ny), cc);
        let cr = cc.r, cg = cc.g, cb = cc.b;
        if (seam && k === K - 1) {      // 먼 격자의 안쪽 끝 줄(10 m 간격) 사이를 곧게 이은 값으로
          const u = (r - 1) / T3_FS, ra = Math.min(Math.floor(u), seam.p.length / 3 - 2), t = u - ra, A = ra * 3, B = A + 3, L = (a, m) => a[A + m] + (a[B + m] - a[A + m]) * t;
          x = L(seam.p, 0); y = L(seam.p, 1); z = L(seam.p, 2); nx = L(seam.n, 0); ny = L(seam.n, 1); nz = L(seam.n, 2); cr = L(seam.c, 0); cg = L(seam.c, 1); cb = L(seam.c, 2);
        }
        if (res && k === 0) { const w = (r - 1) * 3; res.p[w] = x; res.p[w + 1] = y; res.p[w + 2] = z; res.n[w] = nx; res.n[w + 1] = ny; res.n[w + 2] = nz; res.c[w] = cr; res.c[w + 1] = cg; res.c[w + 2] = cb; }
        out.pos.push(x, y, z); out.nor.push(nx, ny, nz); out.col.push(cr, cg, cb); out.uv.push(om / 9, j * SEG / 9 - v0);
        if (r < R && k < K - 1) { const a = base + (r - 1) * K + k, b = a + 1, d = a + K, e = d + 1; if (side > 0) out.idx.push(a, b, d, b, e, d); else out.idx.push(a, d, b, b, d, e); }
      }
    }
    return res;
  },
  chunk(c) {
    const rt = this.rt, pc = this.pc, n = pc.n, j0 = c * T3_CH, lap0 = Math.floor(j0 / n), i0 = j0 - lap0 * n, ax = pc.px[i0] + lap0 * pc.dx, az = pc.pz[i0] + lap0 * pc.dz;
    const out = { pos: [], nor: [], col: [], uv: [], idx: [] };
    for (const side of [-1, 1]) { const seam = this.grid(out, j0, T3_FS, T3_FO, side, ax, az, null); this.grid(out, j0, 1, T3_NO, side, ax, az, seam); }
    const g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.Float32BufferAttribute(out.pos, 3)); g.setAttribute('normal', new THREE.Float32BufferAttribute(out.nor, 3)); g.setAttribute('color', new THREE.Float32BufferAttribute(out.col, 3)); g.setAttribute('uv', new THREE.Float32BufferAttribute(out.uv, 2)); g.setIndex(out.idx);
    const grp = new THREE.Group(), tm = new THREE.Mesh(g, this.matT); tm.receiveShadow = true; grp.add(tm);
    // 도로 띠
    const nr = T3_CH + 1, rp = new Float32Array(nr * 2 * 3), rn = new Float32Array(nr * 2 * 3), ru = new Float32Array(nr * 2 * 2), ri = [], v0 = Math.floor(j0 * SEG / 12);
    for (let r = 0; r < nr; r++) {
      const j = j0 + r, lap = Math.floor(j / n), i = j - lap * n, h = pc.hd[i], cx = pc.px[i] + lap * pc.dx - ax, cz = pc.pz[i] + lap * pc.dz - az, y = rt.elev[i], gr = rt.grade[i] || 0;
      for (let s = 0; s < 2; s++) {
        const w = r * 2 + s, o = s ? 4.42 : -4.42; rp[w * 3] = cx + Math.cos(h) * o; rp[w * 3 + 1] = y + 0.02; rp[w * 3 + 2] = cz + Math.sin(h) * o;
        const il = 1 / Math.hypot(gr, 1); rn[w * 3] = -Math.sin(h) * gr * il; rn[w * 3 + 1] = il; rn[w * 3 + 2] = Math.cos(h) * gr * il;
        ru[w * 2] = s; ru[w * 2 + 1] = j * SEG / 12 - v0;
      }
      if (r < nr - 1) ri.push(r * 2, r * 2 + 1, r * 2 + 2, r * 2 + 1, r * 2 + 3, r * 2 + 2);
    }
    const rg = new THREE.BufferGeometry(); rg.setAttribute('position', new THREE.BufferAttribute(rp, 3)); rg.setAttribute('normal', new THREE.BufferAttribute(rn, 3)); rg.setAttribute('uv', new THREE.BufferAttribute(ru, 2)); rg.setIndex(ri);
    const rm = new THREE.Mesh(rg, this.matR); rm.receiveShadow = true; grp.add(rm);
    grp.userData.ax = ax; grp.userData.az = az; grp.position.set(ax - this.ox, 0, az - this.oz);
    return grp;
  },

  /* --- 길가 사물 --- */
  info(kind) {
    if (typeof T3Props !== 'undefined') { try { const f = T3Props.info(kind); if (f) return f; } catch (e) { } }
    return { unit: /^(post|guard|wall|fence|barrier|bench)/.test(kind) ? 'm' : 'h', variants: 1, len: 4, shadow: true };
  },
  geo(kind, v, lod) {
    if (typeof T3Props !== 'undefined') { try { const g = T3Props.geo(kind, v, lod); if (g) return g; } catch (e) { } }
    const key = '_' + kind; if (this[key]) return this[key];      // 대신 쓰는 단순한 도형
    let g; const paint = (geo, hex) => { const c = new THREE.Color(hex), a = new Float32Array(geo.attributes.position.count * 3); for (let i = 0; i < a.length; i += 3) { a[i] = c.r; a[i + 1] = c.g; a[i + 2] = c.b; } geo.setAttribute('color', new THREE.BufferAttribute(a, 3)); return geo; };
    if (/^(tree|pine)/.test(kind)) { g = paint(new THREE.ConeGeometry(0.28, 0.8, 7), /C/.test(kind) ? '#f3a9c4' : /A|B/.test(kind) ? '#d98a2b' : '#2f7d46'); g.translate(0, 0.6, 0); }
    else if (/^(post|guard|wall|fence|barrier|bench)/.test(kind)) { g = paint(new THREE.BoxGeometry(0.12, 0.9, kind === 'post' ? 0.12 : 4), '#d8dadd'); g.translate(0, 0.45, 0); }
    else { g = paint(new THREE.BoxGeometry(0.3, 1, 0.3), /^bld/.test(kind) ? '#20264a' : '#8a8f96'); g.translate(0, 0.5, 0); }
    return this[key] = g;
  },
  mat(kind) { if (typeof T3Props !== 'undefined') { try { const m = T3Props.mat(kind); if (m) return m; } catch (e) { } } return this.matP; },
  // 코스 전체의 사물 목록을 한 번 만든다: 칸마다 [종류, 옆, 높이, 크기, 돌림, 모양번호]
  buildProps(rt, P) {
    if (rt.t3.props) return;
    const n = rt.n, list = new Array(n), singles = [], r = rng(hashStr(rt.id) + 53), span = Math.max(30, rt.maxE - rt.minE), snowY = rt.minE + span * 0.74, o2 = { x: 0, z: 0 };
    const add = (i, k, om, h, lin, y0) => {
      const f = this.info(k); let v = Math.floor(r() * (f.variants || 1));
      if (k.startsWith('bld')) {      // 건물: 높이에 맞는 모양을 고르고(층 높이가 비슷하게), 폭만큼 길에서 물린다
        v = Math.min((f.variants || 1) - 1, h < 21 ? 0 : h < 32 ? 1 : 2); const bb = this.geo(k, v, 0).boundingBox;
        if (bb) om = (om < 0 ? -1 : 1) * Math.max(Math.abs(om), 9.5 + Math.max(bb.max.x, -bb.min.x) * h);
      }
      const y = y0 != null ? y0 : Math.abs(om) <= 4.42 ? rt.elev[i] : this.hAt(i, om); this.xz(i, om, o2);
      (list[i] || (list[i] = [])).push({ k, x: o2.x, z: o2.z, y, s: f.unit === 'm' ? 1 : h, rot: f.unit === 'm' || f.rot === false ? null : r() * 6.283, v, lin: f.unit === 'm' && !!f.len, flip: om > 0, lods: f.lods || 1, lamp: /^lamp/.test(k) ? h : 0, glow: k === 'lampN' && has('lampN:glow'), hub: k === 'turbine' && f.hub && has('turbine:rotor') ? f.hub : null });
    };
    const has = k => typeof T3Props !== 'undefined' && !!T3Props.info(k);
    for (let i = 0; i < n; i++) {
      const sp = rt.spr[i]; if (sp) for (const s of sp) {
        if (s.arch) singles.push({ i, type: s.k.slice(5), arch: true });
        else if (s.k.startsWith('sign:')) singles.push({ i, om: s.o * ROAD_W, text: s.k.slice(5) });
        else {
          let om = s.o * ROAD_W;
          if (P.water && om > 20 && P.water.to < 1e6) om += P.water.to - 18;                     // 2D 화면의 강 건너편(30 m 밖) → 이 화면의 강 건너편
          if (s.k === 'lighthouse') { add(i, 'rockB', om, 9); add(i, 'rockB', om + 5, 6); add(i, 'rockB', om - 4, 5); add(i, s.k, om, s.h, 0, this.wl + 1.6); continue; }
          if (P.water && om > 6 && !/^rock/.test(s.k) && this.hAt(i, om) < this.wl + 0.25) continue;      // 물속에 서게 되는 것
          add(i, s.k, om, s.h);
        }
      }
      if (!P.trees) continue;
      for (let side = -1; side <= 1; side += 2) {      // 길섶의 풀포기·작은 돌 (가까운 곳을 덜 휑하게)
        if (r() > 0.62) continue;
        const om = side * (4.75 + r() * r() * 17), y = this.hAt(i, om); if (P.water && side > 0 && y < this.wl + 0.2) continue;
        const k = P.tuft[Math.floor(r() * P.tuft.length)]; add(i, k, om, /^rock/.test(k) ? 0.25 + r() * 0.4 : 0.28 + r() * 0.5); const t = list[i][list[i].length - 1]; t.tuft = 1; t.y -= 0.03;
      }
      for (let side = -1; side <= 1; side += 2) {
        if (P.water && P.water.to > 1e6 && side > 0) continue;      // 바다 쪽
        let cnt = P.dens;
        while (cnt > 0) {
          if (r() < cnt) {
            const o = (P.water && side > 0 ? P.water.to + 22 : 24) + r() * r() * 300, om = side * o, y = this.hAt(i, om), y2 = this.hAt(i, om + 6);
            if (Math.abs(y2 - y) < 7.5 && !(P.snow && y > snowY + 20) && !(P.water && side > 0 && y < this.wl + 0.6)) {
              let k = P.trees[Math.floor(r() * P.trees.length)]; if (P.snow) k = y > snowY - span * 0.25 ? 'pineS' : 'pine';
              add(i, k, om, k === 'bushA' ? 1.5 + r() * 1.5 : 7 + r() * 7);
            }
          }
          cnt -= 1;
        }
      }
    }
    rt.t3.props = list; rt.t3.singles = singles;
  },
  bucket(kind, v, lod) {
    const key = kind + '|' + v + '|' + lod; let b = this.buckets.get(key);
    if (!b) {
      const cap = kind === 'turbine:rotor' ? 24 : lod ? 2048 : 640, m = new THREE.InstancedMesh(this.geo(kind, v, lod), this.mat(kind), cap), sh = !lod && this.info(kind).shadow !== false && !/:/.test(kind);
      m.frustumCulled = false; m.castShadow = sh; m.receiveShadow = sh; m.count = 0; this.propG.add(m);
      b = { mesh: m, n: 0, cap, a: m.instanceMatrix.array }; this.buckets.set(key, b);
    }
    return b;
  },
  // 보이는 범위(뒤 100 m ~ 앞 900 m)의 사물을 인스턴스 버퍼에 다시 채운다. 가까운 것은 자세한 모델(그림자), 먼 것은 단순한 모델
  fill(camSeg) {
    const rt = this.rt, pc = this.pc, n = pc.n, props = rt.t3.props, j0 = camSeg - T3_BACK * T3_CH, j1 = camSeg + T3_AHEAD * T3_CH, nearSeg = (T3_NEAR - this.q * 40) / SEG;
    for (const b of this.buckets.values()) b.n = 0;
    const night = !!this.P.night, rotors = this.rotors; let ng = 0; rotors.length = 0;
    for (let j = j0; j < j1; j++) {
      const lap = Math.floor(j / n), i = j - lap * n, L = props[i]; if (!L) continue;
      const ddx = lap * pc.dx - this.ox, ddz = lap * pc.dz - this.oz, lod = (j - camSeg) > nearSeg || (j - camSeg) < -20 ? 1 : 0, h = pc.hd[i], gr = rt.grade[i];
      for (const p of L) {
        if (p.tuft && (j - camSeg > 110 || this.q > 1)) continue;      // 풀포기는 220 m 안쪽만
        const b = this.bucket(p.k, p.v, Math.min(p.tuft && j - camSeg > 30 ? 1 : lod, p.lods - 1)); if (b.n >= b.cap) continue;
        const a = b.a, w = b.n++ * 16, th = p.rot == null ? -h + (p.flip ? Math.PI : 0) : p.rot, c = Math.cos(th) * p.s, s = Math.sin(th) * p.s, X = p.x + ddx, Z = p.z + ddz;
        a[w] = c; a[w + 1] = 0; a[w + 2] = -s; a[w + 3] = 0; a[w + 4] = 0; a[w + 5] = p.s; a[w + 6] = 0; a[w + 7] = 0;
        a[w + 8] = s; a[w + 9] = p.lin ? -Math.cos(th + h) * gr * p.s : 0; a[w + 10] = c; a[w + 11] = 0; a[w + 12] = X; a[w + 13] = p.y; a[w + 14] = Z; a[w + 15] = 1;      // 난간·담은 길의 기울기를 따라 눕힌다
        if (p.glow && night) { const g = this.bucket('lampN:glow', 0, 0); if (g.n < g.cap) g.a.set(a.subarray(w, w + 16), g.n++ * 16); }
        if (p.hub && j - camSeg < 400 && rotors.length < 24) rotors.push({ x: X + (c * p.hub[0] + s * p.hub[2]), y: p.y + p.hub[1] * p.s, z: Z + (-s * p.hub[0] + c * p.hub[2]), th, s: p.s, ph: (p.x * 0.37) % 6.283 });
        if (p.lamp && night && ng < this.nGlow && j - camSeg < 260) {      // 등갓(길 쪽으로 높이의 0.2배)에 빛무리, 길바닥에 빛 웅덩이
          const cx = pc.px[i], cz = pc.pz[i], dx = cx - p.x, dz = cz - p.z, gp = this.glow.geometry.attributes.position.array, pa = this.pool.instanceMatrix.array, u = ng * 16;
          gp[ng * 3] = X + c * 0.2; gp[ng * 3 + 1] = p.y + p.lamp * 0.95; gp[ng * 3 + 2] = Z - s * 0.2;
          pa.fill(0, u, u + 16); pa[u] = 17; pa[u + 5] = 1; pa[u + 10] = 17; pa[u + 15] = 1; pa[u + 12] = p.x + dx * 0.62 + ddx; pa[u + 13] = rt.elev[i] + 0.05; pa[u + 14] = p.z + dz * 0.62 + ddz; ng++;
        }
      }
    }
    for (const b of this.buckets.values()) { b.mesh.count = b.n; b.mesh.instanceMatrix.needsUpdate = true; }
    this.glow.visible = this.pool.visible = ng > 0; this.glow.geometry.setDrawRange(0, ng); this.glow.geometry.attributes.position.needsUpdate = true; this.pool.count = ng; this.pool.instanceMatrix.needsUpdate = true;
    // 아치·표지판 (몇 개 안 되므로 따로 둔다)
    const seen = new Set();
    for (const s of rt.t3.singles) {
      let j = s.i + Math.floor(camSeg / n) * n; if (j < j0) j += n; if (j >= j1) continue;
      const key = (s.arch ? 'a' : 's') + s.i; seen.add(key); let o = this.singles.get(key);
      if (!o) { o = this.single(s); this.singles.set(key, o); this.propG.add(o); }
      const lap = Math.floor(j / n), i = j - lap * n, h = pc.hd[i], om = s.om || 0;
      o.position.set(pc.px[i] + Math.cos(h) * om + lap * pc.dx - this.ox, rt.elev[i], pc.pz[i] + Math.sin(h) * om + lap * pc.dz - this.oz); o.rotation.y = -h; o.visible = true;
    }
    for (const [k, o] of this.singles) if (!seen.has(k)) o.visible = false;
    this.fillAt = camSeg;
  },
  single(s) {
    let o = null;
    if (typeof T3Props !== 'undefined') { try { o = s.arch ? T3Props.arch(s.type) : T3Props.sign(s.text); } catch (e) { o = null; } }
    if (!o) {      // 대신 쓰는 단순한 도형
      o = new THREE.Group(); const col = { finish: '#22262c', kom: '#e5484d', sprint: '#2fa66a', end: '#8b929c' }[s.type] || '#1f6feb', m = new THREE.MeshLambertMaterial({ color: col });
      if (s.arch) { for (const x of [-5, 5]) { const p = new THREE.Mesh(new THREE.BoxGeometry(0.35, 6.6, 0.35), m); p.position.set(x, 3.3, 0); o.add(p); } const b = new THREE.Mesh(new THREE.BoxGeometry(10.4, 1.3, 0.4), m); b.position.set(0, 5.9, 0); o.add(b); }
      else { const p = new THREE.Mesh(new THREE.BoxGeometry(0.1, 2.6, 0.1), m); p.position.y = 1.3; o.add(p); const b = new THREE.Mesh(new THREE.BoxGeometry(1.1, 0.7, 0.06), m); b.position.y = 2.2; o.add(b); }
    }
    o.traverse(x => { if (x.isMesh) { x.castShadow = true; x.receiveShadow = true; } }); return o;
  },

  /* --- 라이더 --- */
  rider(k, r) {
    let o = this.riders[k];
    const want = (r.color || '#ff8a1f') + '|' + (r.helmet || '') + '|' + (r.ghost ? 'g' : '');
    if (!o) {
      o = { key: '', obj: null };
      if (typeof T3Rider !== 'undefined') { try { o.obj = T3Rider.make({ jersey: r.color, helmet: r.helmet || '#f4f4f4', lod: k === 0 ? 0 : 1 }); } catch (e) { console.warn('라이더 모델을 만들지 못했습니다: ' + e.message); o.obj = null; } }
      if (!o.obj) {      // 대신 쓰는 단순한 도형
        const g = new THREE.Group(), mj = new THREE.MeshLambertMaterial({ color: r.color }), mk = new THREE.MeshLambertMaterial({ color: '#16181d' });
        const body = new THREE.Mesh(new THREE.BoxGeometry(0.42, 0.62, 0.3), mj); body.position.set(0, 1.25, -0.1); body.rotation.x = -0.6; g.add(body);
        const head = new THREE.Mesh(new THREE.SphereGeometry(0.14, 10, 8), new THREE.MeshLambertMaterial({ color: '#f4f4f4' })); head.position.set(0, 1.62, -0.42); g.add(head);
        for (const z of [-0.5, 0.5]) { const w = new THREE.Mesh(new THREE.TorusGeometry(0.33, 0.03, 6, 20), mk); w.position.set(0, 0.34, z); w.rotation.y = Math.PI / 2; g.add(w); }
        const fr = new THREE.Mesh(new THREE.BoxGeometry(0.05, 0.5, 0.9), mk); fr.position.set(0, 0.75, 0); g.add(fr);
        g.traverse(x => { if (x.isMesh) x.castShadow = true; });
        o.obj = { group: g, jm: mj, update() { }, setColors(c) { if (c.jersey) this.jm.color.set(c.jersey); }, setOpacity(a) { this.jm.transparent = a < 1; this.jm.opacity = a; } };
      }
      o.obj.group.rotation.order = 'YXZ'; this.riderG.add(o.obj.group); this.riders[k] = o;
    }
    if (o.key !== want) {      // 색이 바뀌었거나(순서가 당겨짐) 고스트 여부가 바뀜
      o.key = want;
      try { o.obj.setColors({ jersey: r.color, helmet: r.helmet || (k === 0 ? '#f4f4f4' : '#22262c'), ghost: r.ghost ? '#bfe2ff' : null }); o.obj.setOpacity(r.ghost ? 0.4 : 1); } catch (e) { }
    }
    return o;
  },

  /* --- 한 프레임 --- */
  draw(v, hyFrac, f) {
    const rt = this.rt, pc = this.pc, n = pc.n, cam = this.cam, W = this.W, H = this.H, pt = this.pt, me = v.riders[0];
    this.time += Math.min(0.1, v.dt || 0.016) || 0.016;
    // 카메라: 내 라이더 6.2 m 뒤 2.5 m 위. 앞쪽 길을 바라보며 굽이를 따라 부드럽게 돈다
    const camS = v.camZ, c0 = this.at(camS, pt), cx0 = c0.x, cy0 = c0.y, cz0 = c0.z, ch = c0.h, camX = v.playerX * ROAD_W * 0.7;
    const a1 = this.at(camS + CAM_BACK + 16, pt), tx = a1.x, tz = a1.z, ty = a1.y;
    const camSeg = Math.floor(camS / SEG);
    if (Math.abs(cx0 - this.ox) + Math.abs(cz0 - this.oz) > 1500) this.rebase(cx0, cz0);
    const px = cx0 + Math.cos(ch) * camX - this.ox, pz = cz0 + Math.sin(ch) * camX - this.oz, py = cy0 + CAM_H;
    let yaw = Math.atan2(tx - this.ox - px, -(tz - this.oz - pz));
    if (this.yaw == null) { this.yaw = yaw; this.look = (ty - cy0) / (CAM_BACK + 16); }
    let dy = yaw - this.yaw; while (dy > Math.PI) dy -= 2 * Math.PI; while (dy < -Math.PI) dy += 2 * Math.PI; this.yaw += dy * Math.min(1, (v.dt || 0.016) * 5);
    this.look += ((ty - cy0) / (CAM_BACK + 16) * 0.5 - this.look) * 0.06;
    cam.position.set(px, py, pz); cam.fov = 2 * Math.atan(H / 2 / f) * 180 / Math.PI; cam.aspect = W / H;
    cam.setViewOffset(W, H, 0, (0.5 - hyFrac) * H, W, H);      // 지평선을 화면의 hyFrac 높이에 둔다 (2D 화면과 같은 구도)
    cam.lookAt(px + Math.sin(this.yaw) * 30, py + this.look * 30, pz - Math.cos(this.yaw) * 30); cam.updateProjectionMatrix();
    // 지형 덩이: 필요한 것을 만들고(한 프레임에 2개까지), 벗어난 것은 버린다
    const cc = Math.floor(camSeg / T3_CH); let made = 0;
    for (let c = cc - T3_BACK; c <= cc + T3_AHEAD; c++) if (!this.chunks.has(c)) { if (made >= (this.chunks.size ? 2 : 99)) break; const g = this.chunk(c); this.chunks.set(c, g); this.world.add(g); made++; }
    for (const [c, g] of this.chunks) if (c < cc - T3_BACK - 1 || c > cc + T3_AHEAD + 1) { this.world.remove(g); g.traverse(o => { if (o.geometry) o.geometry.dispose(); }); this.chunks.delete(c); }
    if (Math.abs(camSeg - this.fillAt) >= 5) this.fill(camSeg);
    // 라이더
    const tags = this.tags; tags.length = 0;
    for (let k = 0; k < v.riders.length; k++) {
      const r = v.riders[k], o = this.rider(k, r), g = o.obj.group, rel = r.z - me.z;
      if (rel < -3.6 || rel > 600) { g.visible = false; continue; }      // 카메라(6.2 m 뒤) 바로 앞을 가리는 라이더는 그리지 않는다
      const p = this.at(r.z, pt), lx = r.x * ROAD_W; g.visible = true;
      g.position.set(p.x + Math.cos(p.h) * lx - this.ox, p.y + 0.02, p.z + Math.sin(p.h) * lx - this.oz); g.rotation.set(Math.atan(p.g), -p.h, 0);
      o.obj.update({ phase: r.phase, lean: (r.lean || 0) * 1.5, stand: r.stand || 0, effort: r.effort || 0.6, wheel: r.z / (typeof T3Rider !== 'undefined' && T3Rider.WHEEL_R || 0.34), steer: (r.lean || 0) * 0.5, dt: v.dt || 0.016 });
      if (k > 0 && r.name && rel > -2 && rel < 150) {
        const q = this.v1.set(g.position.x, g.position.y + 2.0, g.position.z).project(cam);
        if (q.z < 1 && q.x > -1.1 && q.x < 1.1) tags.push({ r, rel, x: (q.x + 1) / 2 * W, y: (1 - q.y) / 2 * H, sc: f / Math.max(2, rel + CAM_BACK) });
      }
    }
    for (let k = v.riders.length; k < this.riders.length; k++) if (this.riders[k]) this.riders[k].obj.group.visible = false;
    if (this.rotors.length) {      // 풍력발전기 날개
      const b = this.bucket('turbine:rotor', 0, 0), M = this.m4, Q = this.q4, E = this.e3; b.n = 0;
      for (const o of this.rotors) { E.set(0, o.th, this.time * 0.9 + o.ph, 'YXZ'); Q.setFromEuler(E); M.compose(this.v1.set(o.x, o.y, o.z), Q, this.v2.set(o.s, o.s, o.s)); M.toArray(b.a, b.n++ * 16); }
      b.mesh.count = b.n; b.mesh.instanceMatrix.needsUpdate = true;
    }
    // 따라다니는 것들: 하늘·먼 산·물·해(그림자)
    this.sky.position.copy(cam.position); this.backG.position.set(px, py - CAM_H, pz); this.skyU.uTime.value = this.time;
    if (this.water.visible) { this.water.position.set(Math.round(px / 64) * 64, this.wl, Math.round(pz / 64) * 64); this.waterU.uTime.value = this.time; this.waterU.uOff.value.set(this.ox % 1024, this.oz % 1024); }
    const mp = this.at(me.z, pt), sx = mp.x - this.ox, sz = mp.z - this.oz, sd = this.sunDir, fx = Math.sin(this.yaw) * 22, fz = -Math.cos(this.yaw) * 22;
    this.sun.target.position.set(sx + fx, mp.y, sz + fz); this.sun.position.set(sx + fx + sd.x * 200, mp.y + sd.y * 200, sz + fz + sd.z * 200); this.sun.target.updateMatrixWorld();
    const rd = this.rd;
    if (this.fb) {      // 장면 → 밝은 곳만 1/4 크기로 → 가로·세로 흐림 두 번 → 합쳐서 화면에
      rd.setRenderTarget(this.fb); rd.render(this.scene, cam); this.tris = rd.info.render.triangles; this.calls = rd.info.render.calls;
      const A = this.fbA, B = this.fbB; this.mBright.uniforms.uPx.value.set(1 / this.fb.width, 1 / this.fb.height); this.pass(this.mBright, this.fb, A);
      for (let k = 0; k < 2; k++) { const s = k ? 2 : 1; this.mBlur.uniforms.uDir.value.set(s / A.width, 0); this.pass(this.mBlur, A, B); this.mBlur.uniforms.uDir.value.set(0, s / A.height); this.pass(this.mBlur, B, A); }
      this.mFinal.uniforms.tBloom.value = A.texture; this.pass(this.mFinal, this.fb, null);
    } else { rd.setRenderTarget(null); rd.render(this.scene, cam); this.tris = rd.info.render.triangles; this.calls = rd.info.render.calls; }
  },
  // 원점을 카메라 근처로 옮긴다 (좌표가 커져 떨리는 것을 막는다)
  rebase(x, z) { this.ox = x; this.oz = z; for (const g of this.chunks.values()) g.position.set(g.userData.ax - x, 0, g.userData.az - z); this.fillAt = -1e9; }
};
