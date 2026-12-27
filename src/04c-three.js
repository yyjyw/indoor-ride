/* ===== 고급 3D 화면 (three.js, T3) =====
   길이 실제로 휘고 카메라가 따라 도는 진짜 3D. 지형은 길을 따라 100 m 덩이로 만들어 앞쪽 900 m 만 들고 있는다.
   - 길의 모양: 코스의 굽이값(rt.curve, 1/m)을 그대로 곡률로 보고 방위각을 쌓는다. 한 바퀴의 평균 곡률을 빼서
     한 바퀴 뒤에 같은 방향을 보게 한다 → 다음 바퀴는 같은 모양이 D 만큼 옮겨진 것.
   - 좌표: 길 기준 (칸 번호 i, 옆으로 om 미터) → 세계 좌표. 굽이 안쪽은 tanh 로 눌러서 지형이 접히지 않게 한다.
   - 큰 좌표에서 떨리지 않게 원점(origin)을 카메라 가까이로 옮겨 가며 그린다.
   모델은 T3Rider(04d-rider.js), T3Props(04e-props.js)가 있으면 쓰고, 없으면 단순한 도형으로 대신한다. */
const T3_NO = [4.42, 5.4, 7, 9.5, 13, 18, 25, 35, 48];                                             // 길 가까이: 2 m 마다 한 줄
const T3_FO = [48, 64, 84, 108, 136, 168, 205, 248, 298, 356, 424, 504, 600, 720], T3_FS = 5;       // 먼 곳: 10 m 마다 한 줄 (산이 뭉개지지 않게 옆으로 촘촘히)
const T3_CH = 50, T3_AHEAD = 9, T3_BACK = 1, T3_NEAR = 105, T3_NG = 3600, T3_NF = 700;   // 덩이 = 50칸(100 m), 앞 9덩이·뒤 1덩이, 105 m 안쪽 사물만 자세한 모델·그림자
// 풍경별: A 먼 산 높이(왼·오), sc 산 크기, pw 뾰족함, wood 먼 숲 색, rock 바위 색, water {to 건너편까지 거리, wl 물이 길보다 낮은 정도},
// trees 먼 나무, dens 한 칸·한쪽에 심는 수, sun [방위(도, 진행 방향 기준 오른쪽 +), 높이(도)], fog [시작, 끝], ridge 먼 산 실루엣 높이
const T3_TH = {
  river:   { flowers: ['#ffffff', '#ffd84a', '#f3a0cc'], A: [32, 36], sc: 260, pw: 1.3, wood: '#3d8a4e', rock: '#857c6a', fields: ['#b0be5c', '#60964e', '#968458'], water: { to: 95, wl: 1.0 }, tuft: ['bush', 'bush', 'reed'], trees: ['tree', 'tree', 'tree2'], dens: 0.55, sun: [38, 46], sunC: '#fff2d8', sunI: 2.9, hemi: ['#cfe6ff', '#6f8f5a', 1.75], fog: [260, 860], ridge: [0.085, 0.045] },
  hills:   { cover: 0.24, air: { n: 150, col: '#e58a2e', size: 0.13, fall: 1.0, wind: [0.9, 0.3] }, flowers: ['#f48fc0', '#ffffff', '#d95fa8', '#ffd84a'], A: [64, 64], sc: 230, pw: 1.3, wood: '#7f8f3c', rock: '#8c7a5c', fields: ['#c4aa54', '#80963e', '#a67a4c'], tuft: ['bushA', 'bushA', 'rock'], trees: ['treeA', 'treeB', 'tree'], dens: 0.5, sun: [-24, 13], sunC: '#ffc98a', sunI: 3.1, hemi: ['#dcd2e6', '#7a6a48', 1.75], fog: [220, 840], ridge: [0.11, 0.06] },
  alpine:  { cover: 0.34, air: { n: 420, col: '#ffffff', size: 0.07, fall: 1.7, wind: [1.2, 0.4], high: 0.5, lit: 2.2 }, flowers: ['#ffffff', '#ffd84a', '#8f84f5'], A: [230, 230], sc: 380, pw: 1.7, wood: '#3f6f52', rock: '#7f8791', tuft: ['bush', 'rock', 'rock'], trees: ['pine', 'pine', 'pineS'], dens: 0.8, snow: true, sun: [-30, 50], sunC: '#fffaf0', sunI: 3.1, hemi: ['#cfe2ff', '#6c8470', 1.7], fog: [300, 880], ridge: [0.19, 0.10] },
  blossom: { air: { n: 300, col: '#ffd3e2', size: 0.1, fall: 0.75, wind: [0.7, 0.5], lit: 1.9 }, flowers: ['#ffe14a', '#ffffff', '#ffe14a'], A: [80, 80], sc: 220, pw: 1.3, wood: '#4f9455', rock: '#857c6a', tuft: ['bush'], trees: ['treeC', 'treeF', 'treeC2', 'treeF'], dens: 0.8, sun: [34, 44], sunC: '#fff3e2', sunI: 2.9, hemi: ['#e2ecff', '#7c9a68', 1.8], fog: [240, 840], ridge: [0.10, 0.05] },
  forest:  { cover: 0.36, air: { n: 90, col: '#d9d06a', size: 0.11, fall: 0.8, wind: [0.5, 0.2] }, flowers: ['#ffffff', '#c9a0ff'], A: [100, 100], sc: 240, pw: 1.3, wood: '#2f7242', rock: '#7b7466', tuft: ['bush', 'bush', 'rock'], trees: ['treeF', 'pine', 'treeF'], dens: 1.2, sun: [-36, 48], sunC: '#fff4dc', sunI: 2.9, hemi: ['#cfe6f4', '#587a50', 1.65], fog: [220, 800], ridge: [0.11, 0.06] },
  coast:   { flowers: ['#ffd400', '#ffd400', '#ffe95a', '#ffffff'], A: [76, 0], sc: 320, pw: 1.4, wood: '#5f9255', rock: '#4a4c52', fields: ['#bac460', '#689e54', '#46484e'], water: { to: 1e9, wl: 2.2 }, tuft: ['bushA', 'bush', 'rockB'], trees: ['tree', 'treeP', 'bushA'], dens: 0.4, sun: [44, 40], sunC: '#fff6e0', sunI: 3.0, hemi: ['#cfe8ff', '#7a9468', 1.8], fog: [300, 900], ridge: [0.09, 0.0] },
  night:   { A: [0, 0], sc: 200, pw: 1, wood: '#18242c', rock: '#20242c', trees: null, dens: 0, sun: [30, 38], sunC: '#c2c8ee', sunI: 1.35, hemi: ['#646b9c', '#4d4148', 2.5], fog: [140, 620], ridge: [0, 0], night: true }
};
const T3_SKY_VS = 'varying vec3 vDir; void main(){ vDir = position; gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0); }';
const T3_NOISE = 'float t3h(vec2 p){ p = fract(p * vec2(123.34, 456.21)); p += dot(p, p + 45.32); return fract(p.x * p.y); }\n' +
  'float t3n(vec2 p){ vec2 i = floor(p), f = fract(p); f = f * f * (3.0 - 2.0 * f); return mix(mix(t3h(i), t3h(i + vec2(1.0, 0.0)), f.x), mix(t3h(i + vec2(0.0, 1.0)), t3h(i + vec2(1.0, 1.0)), f.x), f.y); }\n';
const T3_SKY_FS = 'uniform sampler2D tCloud; uniform vec3 uTop, uHor, uSun, uSunC, uCloud, uCloudSh; uniform float uTime, uNight, uCloudAmt; varying vec3 vDir;\n' + T3_NOISE +
  'void main(){ vec3 d = normalize(vDir); float y = d.y;\n' +
  '  vec3 col = mix(uHor, uTop, pow(clamp(y, 0.0, 1.0), 0.5));\n' +
  '  float sd = max(dot(d, uSun), 0.0);\n' +
  '  col += uSunC * (pow(sd, 5.0) * 0.16 + pow(sd, 40.0) * 0.30 + pow(sd, 900.0) * 0.9) * (1.0 - uNight * 0.7);\n' +
  '  col = mix(col, uSunC * (3.2 - uNight * 1.6), smoothstep(0.99940, 0.99972, sd));\n' +
  '  if (uNight > 0.5 && y > 0.02) { vec2 q = d.xz / (y + 0.35) * 150.0, g = floor(q), o = vec2(t3h(g + 3.0), t3h(g + 5.0)) - 0.5; float m = t3h(g + 7.0); m *= m * m; col += mix(vec3(1.0, 0.86, 0.72), vec3(0.80, 0.88, 1.0), t3h(g + 9.0)) * step(0.9955, t3h(g)) * smoothstep(0.30 + 0.12 * m, 0.04, length(q - g - 0.5 - o * 0.4)) * (0.22 + 1.5 * m) * (0.86 + 0.14 * sin(uTime * 2.6 + m * 90.0)) * smoothstep(0.05, 0.42, y); }\n' +
  '  if (y > 0.004) { vec4 k = texture2D(tCloud, vec2(atan(d.x, -d.z) / 6.283185 + 0.5 + uTime * 0.00005, sqrt(min(y / 0.8, 1.0)))); float a = k.a * uCloudAmt;\n' +
  '    vec3 cc = mix(uCloudSh * 0.86, uCloud * 1.3, smoothstep(0.08, 0.8, k.r)) + uSunC * (pow(sd, 8.0) * 0.20 + pow(sd, 60.0) * 0.5 * (1.0 - k.a)) * (1.0 - uNight);\n' +
  '    col = mix(col, mix(cc, uHor, k.g), a); }\n' +
  '  gl_FragColor = vec4(col, 1.0);\n#include <tonemapping_fragment>\n#include <colorspace_fragment>\n}';
// 구름 하늘을 그림 한 장으로 굽는다(코스를 켤 때 한 번): 가로 = 방위 한 바퀴, 세로 = 높이(지평선 쪽이 촘촘). r = 밝기, g = 지평선 안개에 묻힌 정도, a = 짙기
// 먼 줄부터 가까운 줄까지 네 줄의 뭉게구름(밑은 평평하고 위는 몽글몽글) + 높은 새털구름. 해 쪽으로 몇 걸음 나가 보며 스스로 만드는 그늘을 넣는다
// 반복 횟수(uI: 겹 6, 이웃 1, 줄 4)를 유니폼으로 준다: 상수로 적으면 드라이버가 반복문을 모두 펼쳐 셰이더 준비에 3~4초가 걸린다
const T3_CLOUD_FS = 'uniform ivec3 uI; uniform vec4 uRow[4]; uniform vec4 uHz; uniform vec3 uSun; uniform float uSeed, uCover, uOver, uNq; varying vec2 vUv;\n' +
  'float h1(vec3 p){ p = fract(p * 0.1031); p += dot(p, p.zyx + 31.32); return fract((p.x + p.y) * p.z); }\n' +
  'float n3(vec3 p){ vec3 i = floor(p), f = fract(p); f = f * f * (3.0 - 2.0 * f);\n' +
  '  return mix(mix(mix(h1(i), h1(i + vec3(1,0,0)), f.x), mix(h1(i + vec3(0,1,0)), h1(i + vec3(1,1,0)), f.x), f.y), mix(mix(h1(i + vec3(0,0,1)), h1(i + vec3(1,0,1)), f.x), mix(h1(i + vec3(0,1,1)), h1(i + vec3(1,1,1)), f.x), f.y), f.z); }\n' +
  // 겹마다 방향을 돌린다(R3): 같은 방향으로만 겹치면 세로·가로 결이 바둑판처럼 비친다. bul = 둥근 덩이(가장 가까운 점까지의 거리), 뭉게구름의 몽글몽글한 겉모양
  'const mat3 R3 = mat3(0.0, 0.8, 0.6, -0.8, 0.36, -0.48, -0.6, -0.48, 0.64);\n' +
  'float bul(vec3 p){ vec3 i = floor(p), f = p - i; float m = 1.0; for (int a = -1; a <= uI.y; a++) for (int b = -1; b <= uI.y; b++) for (int c = -1; c <= uI.y; c++) { vec3 g = vec3(a, b, c), r = g + vec3(h1(i + g), h1(i + g + 17.3), h1(i + g + 41.7)) - f; m = min(m, dot(r, r)); } return 1.0 - m; }\n' +
  'float puff(vec3 p, float fr){ p = R3 * p * fr + uSeed; float s = 0.46 * bul(p); p = R3 * p * 2.17 + 11.3; s += 0.25 * bul(p); float a = 0.17; fr *= 4.7; for (int k = 2; k < uI.x; k++){ p = R3 * p * 2.17 + 11.3; s += a * n3(p) * (1.0 - smoothstep(110.0, 220.0, fr / uNq)); a *= 0.55; fr *= 2.17; } return s; }\n' +
  'float fb(vec3 p){ float a = 0.5, s = 0.0; for (int k = 0; k < uI.x; k++){ p = R3 * p; s += a * n3(p); p = p * 2.03 + 7.7; a *= 0.5; } return s; }\n' +
  'vec2 row(vec3 d, float k, float N, float base, float H, float fr){ float el = asin(clamp(d.y, -1.0, 1.0)), x = (atan(d.x, -d.z) / 6.283185 + 0.5) * N, i = floor(x), q = -9.0, hh = 0.0;\n' +      // (안쪽일수록 큰 값, 구름 안에서의 높이)
  '  for (int m = -1; m <= uI.y; m++){ float id = mod(i + float(m) + N, N); vec3 c = vec3(id, k * 17.0, uSeed); if (h1(c + 3.1) > uCover * (k > 2.5 ? 0.45 : 1.0)) continue;\n' +
  '    float w = 0.42 + 0.62 * h1(c + 5.7), t = H * (0.55 + 0.85 * h1(c + 9.2)) * (0.6 + 0.4 * w), dx = (i + float(m) + 0.5 + (h1(c + 1.3) - 0.5) * 0.7 - x) / w, dy = (el - base * (0.85 + 0.3 * h1(c + 12.4))) / t;\n' +
  '    float v = 1.0 - dx * dx - (dy > 0.0 ? dy * dy : dy * dy * mix(40.0, 7.0, k / 3.0)); if (v > q) { q = v; hh = dy; } }\n' +
  '  if (q < -1.2) return vec2(-1.0, 0.0); return vec2(q * 0.75 + (puff(d, fr) - 0.64) * 1.9, hh); }\n' +
  'void main(){ float az = (vUv.x - 0.5) * 6.283185, y = 0.8 * vUv.y * vUv.y, c = sqrt(max(0.0, 1.0 - y * y)); vec3 d = vec3(sin(az) * c, y, -cos(az) * c);\n' +
  '  vec3 t = normalize(uSun - d * dot(uSun, d) + vec3(0.0, 0.25, 0.0)); float L = 0.8, G = 0.0, A = 0.0;\n' +
  '  vec2 p = d.xz / (y + 0.13); p = mat2(0.86, 0.5, -0.5, 0.86) * p; float ci = fb(vec3(p.x * 0.55, p.y * 2.6, uSeed) + fb(vec3(p * 0.9, uSeed + 4.0)) * 1.4);\n' +
  '  A = smoothstep(0.50, 0.78, ci) * 0.42 * smoothstep(0.05, 0.3, y); L = 0.95;\n' +
  '  for (int k = 0; k < uI.z; k++){ vec4 q = uRow[k]; float hz = uHz[k], H = q.z, s = 0.0, v1 = 0.0, a = 0.0; vec2 v = vec2(0.0);\n' +
  '    for (int j = 0; j <= uI.z; j++) { vec2 r = row(normalize(d + t * H * 0.07 * float(j * j)), float(k), q.x, q.y, H, q.w);      // 0 = 보는 곳, 1~4 = 해 쪽으로 가며 가려진 정도\n' +
  '      if (j == 0) { v = r; a = smoothstep(0.10, 0.42, v.x) * (1.0 - 0.9 * smoothstep(0.965, 0.99, dot(d, uSun))); if (a <= 0.001) break; } else { if (j == 1) v1 = r.x; s += clamp(r.x, 0.0, 0.6); } }\n' +
  '    if (a <= 0.001) continue;\n' +
  '    float l = 0.10 + 0.62 * exp(-s * 1.15) + clamp((v.x - v1) * 1.5 + 0.12, -0.12, 0.42) * smoothstep(0.0, 0.3, v.y); l = clamp(l * (0.55 + 0.45 * smoothstep(-0.02, 0.5, v.y)), 0.0, 1.0); float o = a + A * (1.0 - a); L = (l * a + L * A * (1.0 - a)) / o; G = (hz * a + G * A * (1.0 - a)) / o; A = o; }\n' +
  '  if (uOver > 0.0) { float o = fb(vec3(d.xz / (y + 0.2) * 1.3, uSeed)), g = fb(vec3(d.xz / (y + 0.2) * 3.1, uSeed + 9.0)); L = mix(L, 0.15 + 0.8 * smoothstep(0.3, 0.68, o * 0.65 + g * 0.35), uOver); A = mix(A, 0.96, uOver); G = mix(G, 0.75 * exp(-y * 9.0), uOver); }\n' +      // 흐린 날: 하늘을 덮은 구름층
  '  A *= 1.0 - smoothstep(0.62, 0.79, y) * (1.0 - uOver); gl_FragColor = vec4(L, G, 0.0, A); }';
const T3_WATER_VS = 'varying vec3 vW;\n#include <fog_pars_vertex>\nvoid main(){ vec4 w = modelMatrix * vec4(position, 1.0); vW = w.xyz; vec4 mvPosition = viewMatrix * w; gl_Position = projectionMatrix * mvPosition;\n#include <fog_vertex>\n}';
const T3_WATER_FS = 'uniform vec3 uDeep, uSky, uSunC, uSun; uniform vec2 uOff, uOg; uniform float uTime; varying vec3 vW;\n#include <fog_pars_fragment>\n' + T3_NOISE +
  'float t3w(vec2 p){ return t3n(p * 0.55 + vec2(uTime * 0.55, uTime * 0.21)) * 0.6 + t3n(p * 1.7 - vec2(uTime * 0.4, uTime * 0.7)) * 0.4; }\n' +
  'void main(){ vec2 p = vW.xz + uOff; vec3 V = cameraPosition - vW; float dist = length(V); V /= dist;\n' +
  '  vec2 G = vW.xz + uOg; float g = t3n(vec2(G.x * 0.017 + G.y * 0.006, G.y * 0.011) + uTime * 0.02) * 0.62 + t3n(vec2(G.x * 0.052 - G.y * 0.03, G.y * 0.034) - uTime * 0.03) * 0.38; g = smoothstep(0.28, 0.72, g);      // 바람이 스치는 넓은 자리(1)와 잔잔한 자리(0)\n' +
  '  float amp = (0.45 + 0.85 * g) * 1.1 / (1.0 + dist * 0.012), e = 0.3; float h0 = t3w(p), hx = t3w(p + vec2(e, 0.0)), hz = t3w(p + vec2(0.0, e));\n' +
  '  float nr = 1.0 - smoothstep(25.0, 110.0, dist); vec2 q = p * 4.3 + vec2(uTime * 1.1, -uTime * 0.8); float r0 = t3n(q), rx = t3n(q + vec2(0.6, 0.0)), rz = t3n(q + vec2(0.0, 0.6));      // 가까운 곳의 잔물결\n' +
  '  vec3 N = normalize(vec3((h0 - hx) / e * amp + (r0 - rx) * 0.55 * nr, 1.0, (h0 - hz) / e * amp + (r0 - rz) * 0.55 * nr));\n' +
  '  float fres = pow(1.0 - max(dot(N, V), 0.0), 3.0);\n' +
  '  vec3 col = mix(uDeep * (1.08 - 0.20 * g), uSky, clamp(0.10 + fres * 0.85 - (g - 0.5) * 0.20 * smoothstep(20.0, 160.0, dist), 0.0, 1.0));\n' +
  '  col += uSky * 0.07 * smoothstep(0.62, 0.9, h0) * (1.0 - smoothstep(60.0, 260.0, dist));      // 물마루\n' +
  '  col += uSunC * pow(max(dot(N, normalize(V + uSun)), 0.0), 160.0) * 2.6;\n' +
  '  col += uSunC * pow(max(dot(reflect(-V, N), uSun), 0.0), 24.0) * 0.10;\n' +
  '  gl_FragColor = vec4(col, 1.0);\n#include <tonemapping_fragment>\n#include <colorspace_fragment>\n#include <fog_fragment>\n}';

// 후처리(품질 0 에서만): 밝은 곳 번짐(블룸) + 가장자리 어둡게 + 색 보정. 장면을 반정밀 실수 버퍼에 그린 뒤 화면에 옮긴다
const T3_FS_VS = 'varying vec2 vUv; void main(){ vUv = uv; gl_Position = vec4(position.xy, 0.0, 1.0); }';
const T3_BRIGHT_FS = 'uniform sampler2D tMap; uniform vec2 uPx; varying vec2 vUv; void main(){ vec3 c = (texture2D(tMap, vUv + uPx * vec2(-1.0, -1.0)).rgb + texture2D(tMap, vUv + uPx * vec2(1.0, -1.0)).rgb + texture2D(tMap, vUv + uPx * vec2(-1.0, 1.0)).rgb + texture2D(tMap, vUv + uPx * vec2(1.0, 1.0)).rgb) * 0.25;\n' +
  '  float l = max(c.r, max(c.g, c.b)); gl_FragColor = vec4(min(c, vec3(6.0)) * smoothstep(1.0, 1.8, l), 1.0); }';
const T3_BLUR_FS = 'uniform sampler2D tMap; uniform vec2 uDir; varying vec2 vUv; void main(){ vec3 c = texture2D(tMap, vUv).rgb * 0.227;\n' +
  '  c += (texture2D(tMap, vUv + uDir * 1.385).rgb + texture2D(tMap, vUv - uDir * 1.385).rgb) * 0.316; c += (texture2D(tMap, vUv + uDir * 3.231).rgb + texture2D(tMap, vUv - uDir * 3.231).rgb) * 0.0703; gl_FragColor = vec4(c, 1.0); }';
const T3_FINAL_FS = 'uniform sampler2D tMap, tBloom; uniform float uBloom, uVig, uSat, uSharp; uniform vec2 uPx; varying vec2 vUv; void main(){ vec3 c0 = texture2D(tMap, vUv).rgb;\n' +
  '  vec3 nb = (texture2D(tMap, vUv + vec2(uPx.x, 0.0)).rgb + texture2D(tMap, vUv - vec2(uPx.x, 0.0)).rgb + texture2D(tMap, vUv + vec2(0.0, uPx.y)).rgb + texture2D(tMap, vUv - vec2(0.0, uPx.y)).rgb) * 0.25;\n' +
  '  vec3 col = max(c0 + clamp(c0 - nb, -0.25, 0.25) * uSharp, 0.0) + texture2D(tBloom, vUv).rgb * uBloom;\n' +      // 살짝 선명하게(가장자리 대비)
  '  vec2 q = vUv - 0.5; col *= 1.0 - dot(q, q) * uVig; float g = dot(col, vec3(0.2126, 0.7152, 0.0722)); col = max(mix(vec3(g), col, uSat), 0.0);\n' +
  '  col *= mix(vec3(0.95, 0.99, 1.06), vec3(1.04, 1.0, 0.95), smoothstep(0.02, 0.9, g));\n' +      // 그늘은 조금 차갑게, 밝은 곳은 조금 따뜻하게
  '  gl_FragColor = vec4(col, 1.0);\n#include <tonemapping_fragment>\n#include <colorspace_fragment>\n}';

// 땅 무늬를 거리별로 다른 크기로 읽는다: 가까이 9 m, 중간 52 m, 멀리 290 m 되풀이. 같은 무늬 한 장이지만 먼 산에 점박이 되풀이 무늬가 생기지 않고, 가까운 풀밭에도 큰 얼룩이 진다
// 먼 비탈의 숲(그림판 한 장 = 숲 한 덩이). d 채우는 정도, c 나무 빛깔(뒤의 * 는 침엽수). 밤 도심에는 없다
const T3_GROVE = {
  forest: { d: 0.86, c: ['#5f8f3e', '#527f38', '#6f9a44', '#3f6d3c*', '#4a7a3a'] }, alpine: { d: 0.72, c: ['#3b5238*', '#465c3c*', '#334a33*'] },
  blossom: { d: 0.72, c: ['#639345', '#54853f', '#769f4c', '#dba9bb', '#45733f*'] }, hills: { d: 0.36, c: ['#b8702f', '#c4913a', '#93984a', '#ab4f30', '#7d8c40'] },
  river: { d: 0.42, c: ['#639345', '#578940', '#73a04a'] }, coast: { d: 0.34, c: ['#5c8c45', '#4f7f40', '#6d9649'] }
};
// 중간(52 m)·큰(260 m) 무늬는 세계 좌표로 읽는다: 길을 따라가는 좌표로 읽으면 굽은 길 바깥쪽 먼 비탈에서 무늬가 죽 늘어진다. uRk.x: 1 바위까지, 0.2 바위 없이, 0 밤 도심(보도블록이라 길 좌표 그대로)
const T3_GROUND_MAP = '#ifdef USE_MAP\n float t3d = length(vViewPosition);\n bool t3q = uRk.x > 0.1; vec2 t3w = vT3w + uRkO;\n vec3 t3a = texture2D(map, vMapUv).rgb, t3b = texture2D(map, (t3q ? t3w / 52.0 : vMapUv * 0.173) + vec2(0.37, 0.11)).rgb, t3c = texture2D(map, (t3q ? t3w / 260.0 : vMapUv * 0.031) + vec2(0.7, 0.2)).rgb;\n' +
  ' vec3 t3m = mix(mix(t3a, t3b, smoothstep(14.0, 60.0, t3d)), t3c, smoothstep(110.0, 360.0, t3d));\n diffuseColor.rgb *= t3m * mix(vec3(1.0), t3c * 1.32, 0.55) * mix(vec3(1.0), t3b * 1.2, 0.35 * smoothstep(8.0, 40.0, t3d));\n#endif';
// 가파른 곳은 갈라진 바위, 높은 곳은 눈 자국: 꼭짓점 색(10 m 간격)으로는 번져 보여서 화소마다 경사와 높이를 보고 입힌다. 세로로 읽는 무늬라 비탈에서 늘어지지 않는다
const T3_ROCK_MAP = '#include <color_fragment>\n#ifdef USE_MAP\n if (uRk.x > 0.5) { vec3 gn = normalize(vT3gn); vec2 wp = vT3w + uRkO; float st = 1.0 - gn.y, wx = smoothstep(0.35, 0.65, abs(gn.x) / (abs(gn.x) + abs(gn.z) + 1e-4));\n' +
  '  float y = vT3w3; vec2 wq = wx > 0.5 ? vec2(wp.y, y) : vec2(wp.x, y);\n#ifdef T3_RKL\n  float nr = 0.0, ra = texture2D(tRk, wq / 26.0).r, rb = 0.5 + (ra - 0.5) * 0.3; vec4 rn = vec4(0.5);\n#else\n' +      // 단계 2·3: 결을 한 번만 읽는다
  '  float nr = 1.0 - smoothstep(12.0, 45.0, t3d); vec4 rn = texture2D(tRk, wq / 6.5);\n' +
  '  float ra = mix(texture2D(tRk, vec2(wp.x, y) / 26.0).r, texture2D(tRk, vec2(wp.y, y) / 26.0).r, wx), rb = mix(texture2D(tRk, vec2(wp.x, y) / 130.0).r, texture2D(tRk, vec2(wp.y, y) / 130.0).r, wx);\n#endif\n' +
  '  float n = texture2D(tRk, wp / 130.0).g * 0.62 + texture2D(tRk, wp / 26.0).g * 0.38 + (rn.g - 0.5) * 0.30 * nr;\n' +
  '  float k = ra * mix(1.0, 0.45, smoothstep(50.0, 200.0, t3d)) + (rb - 0.5) * 1.1 + 0.5 * 0.55 * smoothstep(50.0, 200.0, t3d) + (rn.r - 0.5) * 0.55 * nr;\n' +
  '  float m = smoothstep(uRk.y, uRk.y + 0.07, st + (n - 0.5) * 0.34); diffuseColor.rgb = mix(diffuseColor.rgb * (1.0 - 0.35 * smoothstep(uRk.y - 0.10, uRk.y, st + (n - 0.5) * 0.34)), uRkC * (0.22 + 1.5 * k), m);\n' +
  '  if (uRk.w > 0.0) { float e = (y - uRk.z) / uRk.w, c = smoothstep(0.42, 1.25, e), t = mix(0.86, 0.16, c) + 0.55 * smoothstep(0.16, 0.42, st) + (k - 0.5) * 0.18 * m; diffuseColor.rgb = mix(diffuseColor.rgb, vec3(0.86, 0.90, 0.95) * (0.90 + 0.2 * k) * mix(vec3(1.0), t3a * 1.12, 0.6 * nr), smoothstep(t - 0.035, t + 0.035, n) * step(0.4, e)); } }\n#endif';
// 풀포기가 바람에 흔들린다 (끝으로 갈수록 크게). 포기마다 박자가 다르다
const T3_TREE_SWAY = '#include <begin_vertex>\n#ifdef USE_INSTANCING\n float t3h = max(0.0, transformed.y - 0.3);\n float t3w = sin(uT * 1.1 + instanceMatrix[3].x * 0.31 + instanceMatrix[3].z * 0.23) + 0.4 * sin(uT * 2.3 + instanceMatrix[3].z * 0.7 + transformed.x * 3.0);\n transformed.x += t3w * 0.03 * t3h; transformed.z += t3w * 0.017 * t3h;\n#endif';
// 나무마다 잎 색을 조금씩 다르게(누런 연두 ~ 짙은 초록, 밝기). 크기·돌린 각도로 정해서 자리가 옮겨져도 그대로다. 줄기(붉은 갈색)와 눈은 건드리지 않는다
const T3_TREE_TINT = '#include <color_vertex>\n#if defined(USE_INSTANCING) && defined(USE_COLOR)\n { float t3a = fract(sin(dot(instanceMatrix[0].xyz, vec3(12.9898, 78.233, 37.719))) * 43758.5453), t3b = fract(t3a * 57.31);\n  float t3g = smoothstep(0.0, 0.05, vColor.g - max(vColor.r, vColor.b) * 1.05);\n  vColor.rgb *= mix(vec3(0.94 + 0.14 * t3b), vec3(0.78 + 1.15 * t3a * t3a, 0.84 + 0.36 * t3b, 0.72 + 0.4 * (1.0 - t3a)), t3g); }\n#endif';
// 나뭇잎 덩어리·바위의 면이 밋밋하지 않게 결을 입힌다: 모델 좌표(크기를 곱한 값)로 읽어서 원점이 옮겨져도 무늬가 미끄러지지 않는다. 멀리서는 밉맵이 평균(1배)으로 만든다
const T3_MOT_VS = '#include <project_vertex>\n#ifdef USE_INSTANCING\n vT3p = position * length(instanceMatrix[1].xyz);\n#endif';
const T3_MOT_FS = '#include <color_fragment>\n#ifdef T3_MOT\n { vec3 a = abs(cross(dFdx(vT3p), dFdy(vT3p))); vec2 u = a.y > max(a.x, a.z) ? vT3p.xz : a.x > a.z ? vT3p.zy : vT3p.xy;\n  float t = texture2D(tT3m, u * uT3m.x).r + 0.5 * texture2D(tT3m, u * uT3m.x * 0.31 + 0.37).r; diffuseColor.rgb *= 1.0 + (t - 0.75) * uT3m.y * (1.0 - 0.7 * smoothstep(0.3, 0.7, min(diffuseColor.g, diffuseColor.b))); }\n#endif';
const T3_SWAY = '#include <begin_vertex>\n#ifdef USE_INSTANCING\n float t3w = sin(uT * 1.8 + instanceMatrix[3].x * 0.7 + instanceMatrix[3].z * 0.5) + 0.5 * sin(uT * 3.3 + instanceMatrix[3].z * 1.3);\n transformed.x += t3w * 0.17 * transformed.y * transformed.y; transformed.z += t3w * 0.07 * transformed.y * transformed.y;\n#endif';
// 공중에 날리는 것(벚꽃잎·낙엽·눈): 카메라 둘레 38×14×38 m 상자 안에서 되풀이되는 점들. 자리는 셰이더가 시간으로 계산한다
const T3_AIR_VS = 'uniform vec3 uCam; uniform float uTime, uSize, uFall, uScale, uRain; uniform vec2 uWind; varying float vA, vPh;\nvoid main(){ vec3 B = vec3(38.0, 14.0, 38.0), s = position; float ph = fract(s.x * 13.7 + s.z * 7.1) * 6.283;\n' +
  ' vec3 w = s * B; w.y -= uTime * uFall * (0.6 + fract(s.x * 7.3 + s.y * 3.1) * 0.8); w.xz += uWind * uTime + vec2(sin(uTime * 0.9 + ph), cos(uTime * 0.7 + ph * 1.7)) * 0.9 * (1.0 - uRain);\n' +
  ' vec3 l = mod(w - uCam + B * 0.5, B) - B * 0.5; l.y += 4.0; vec4 mv = viewMatrix * vec4(uCam + l, 1.0); gl_Position = projectionMatrix * mv;\n' +
  ' vA = smoothstep(19.0, 11.0, length(l)) * smoothstep(0.8, 2.5, -mv.z); vPh = ph; gl_PointSize = uSize * uScale / max(0.5, -mv.z) * (0.7 + fract(ph * 3.3) * 0.6); }';
const T3_AIR_FS = 'uniform vec3 uCol; uniform float uTime, uAmt, uRain, uParty; varying float vA, vPh;\nvoid main(){ if (uRain > 0.5) { vec2 p = gl_PointCoord - 0.5; if (abs(p.x + p.y * 0.12) > 0.035) discard; gl_FragColor = vec4(uCol, vA * uAmt * 0.5 * (1.0 - abs(p.y) * 1.9)); return; }\n float a = vPh + uTime * (1.0 + fract(vPh * 1.7)) * 1.6, c = cos(a), s = sin(a); vec2 q = mat2(c, -s, s, c) * (gl_PointCoord - 0.5); q.y *= 1.5 + 1.3 * abs(sin(uTime * 2.3 + vPh * 2.0));\n' +
  ' if (dot(q, q) > 0.25) discard; vec3 pc = uParty > 0.5 ? (0.6 + 0.5 * cos(6.283 * (fract(vPh * 0.61) + vec3(0.0, 0.33, 0.67)))) * 1.7 : uCol * (0.85 + 0.3 * fract(vPh * 5.1)); gl_FragColor = vec4(pc, vA * uAmt);\n#include <tonemapping_fragment>\n#include <colorspace_fragment>\n}';

// 카메라 시점: back = 내 라이더 뒤로 몇 m, h = 길 위 높이, ahead·ty = 바라보는 점(라이더 앞 몇 m, 길 위 높이), side = 옆으로 비킨 거리, hide = 이보다 뒤에 있는 라이더는 안 그림(카메라를 가리므로)
// 시간대(settings.tod): 코스의 빛과 하늘만 바꾼다. 밤 코스에는 쓰지 않는다. el = 해 높이(도)
const T3_TOD = {
  morning: { name: '아침', sky: ['#7fb0e8', '#ffe6d6'], haze: '#f4e2da', cloud: '#fff3ec', sun3: '#ffe9c8', el: 19, sunC: '#ffe0b8', sunI: 2.8, hemi: ['#e0e6ff', '#7f8a70', 1.7], fog: [0.62, 0.86] },
  noon:    { name: '한낮', sky: ['#3f8fe0', '#bfe2f8'], haze: '#cfe6f3', cloud: '#ffffff', sun3: '#fff7d6', el: 54, sunC: '#fff6e4', sunI: 3.0, hemi: ['#cfe6ff', '#74926a', 1.75], fog: [1, 1] },
  fog:     { name: '안개', sky: ['#aab6bf', '#dfe5e8'], haze: '#dde3e6', cloud: '#eef1f2', sun3: '#f4f1e6', el: 24, sunC: '#f2ead8', sunI: 1.5, hemi: ['#dfe6ec', '#7d8a76', 2.1], fog: [0.1, 0.24] },
  rain:    { name: '비', sky: ['#56636f', '#98a4ae'], haze: '#a3aeb7', cloud: '#7e8a95', sun3: '#c8d0d6', el: 48, sunC: '#c9d3dc', sunI: 1.2, hemi: ['#c2ccd6', '#5f6a5a', 2.1], fog: [0.36, 0.5], road: 0.72, air: { n: 1500, col: '#e6eef5', size: 0.55, fall: 15, wind: [2.2, 0.6], lit: 1.15, rain: 1 } },
  sunset:  { name: '노을', sky: ['#e8743f', '#ffdca3'], haze: '#ffdcb0', cloud: '#ffd9c2', sun3: '#fff1c4', el: 12, sunC: '#ffc98a', sunI: 3.1, hemi: ['#dcd2e6', '#7a6a48', 1.75], fog: [0.85, 0.96] }
};
// 봇의 한 덩이 모델(T3.bake·bot): 페달 한 바퀴를 T3_POSES 장으로 구워 두고, 이웃한 두 장 사이와 앉기 ↔ 일어서기 사이를 꼭짓점 셰이더에서 이어 준다. 바퀴는 구운 자세에 돌아간 각도를 더한다(축과 가운데는 자세마다 다르다)
const T3_POSES = 12;
const T3_BOT_VS = { head: 'attribute vec3 aP2, aP3, aP4;\nattribute vec2 aWh;\nuniform float uMix, uSt, uWr;\nuniform vec3 uC1, uC2, uAx;\nvarying float vRg;\nvec3 whR(vec3 v) { return v * cos(uWr) + cross(uAx, v) * sin(uWr) + uAx * dot(uAx, v) * (1. - cos(uWr)); }\n',
  nh: 'attribute vec3 aN2, aN3, aN4;\n', nor: '#include <beginnormal_vertex>\n objectNormal = mix(mix(normal, aN2, uMix), mix(aN3, aN4, uMix), uSt); if (aWh.x > .5) objectNormal = whR(objectNormal);\n',
  pos: '#include <begin_vertex>\n vRg = aWh.y; transformed = mix(mix(position, aP2, uMix), mix(aP3, aP4, uMix), uSt); if (aWh.x > .5) { vec3 wc = aWh.x > 1.5 ? uC2 : uC1; transformed = wc + whR(transformed - wc); }\n' };      // aWh: 몇 번 바퀴인지, 거칠기(자세한 모델에서 옷·자전거·헬멧의 광택이 다르다)
const T3_CAMS = [
  { name: '기본', back: CAM_BACK, h: CAM_H, ahead: 16, hide: 3.6 },
  { name: '가까이', back: 3.7, h: 1.75, ahead: 14, ty: 1.0, hide: 1.2 },
  { name: '높이', back: 15, h: 7.5, ahead: 10, ty: 0.6, hide: 11 },
  { name: '옆에서', back: 5.2, h: 1.45, ahead: 3.2, ty: 0.95, side: -3.4, hide: 12, zoom: 1.45 },
  { name: '자동', auto: [[0, 40], [3, 10], [0, 30], [2, 10], [0, 30], [1, 12]] }      // 중계처럼 돌아가며: [시점 번호, 초]
];
// 맞은편 차로의 차(자유 라이드·워크아웃): [나오는 간격 최소·최대(초), 속도 최소·최대(km/h), 차종 비율(c 승용차 · t 트럭 · b 버스)]. 코스 id 로 먼저 찾고 없으면 풍경으로 찾는다
const T3_TRAF = { night: [14, 32, 40, 55, 'cccccbt'], river: [20, 48, 50, 70, 'cccctb'], blossom: [22, 50, 45, 60, 'cccccb'], coast: [20, 48, 50, 70, 'cccctb'], hills: [24, 56, 50, 65, 'ccctt'], forest: [30, 64, 40, 55, 'ccccct'], alpine: [40, 80, 40, 55, 'cccctb'],
  hangang: [16, 36, 40, 55, 'ccccct'], namsan: [28, 60, 40, 50, 'ccccb'], jirisan: [40, 80, 40, 50, 'cccct'], saemangeum: [18, 44, 55, 70, 'cccctt'] };
// 차의 크기: hw 반폭(거울 포함), len 길이, ly·lx 전조등 높이·가운데에서 옆으로 떨어진 거리, lane 평소 달리는 자리(길 가운데에서 왼쪽으로 m)
const T3_CARS = { car: { hw: 1.03, len: 4.35, ly: 0.64, lx: 0.64, lane: 1.72, wr: 0.32 }, truck: { hw: 1.03, len: 5.15, ly: 0.79, lx: 0.63, lane: 1.72, wr: 0.38 }, bus: { hw: 1.37, len: 11.05, ly: 0.8, lx: 0.88, lane: 2.0, wr: 0.48 } };
// 길가를 걷거나 뛰는 사람: [한 번에 나와 있는 수, 뛰는 사람 비율]
const T3_WALK = { hangang: [6, 0.5], river: [5, 0.45], gyeongju: [5, 0.35], blossom: [4, 0.3], night: [4, 0.3], coast: [3, 0.35], saemangeum: [2, 0.6], bugak: [3, 0.4], forest: [2, 0.4], hills: [2, 0.3], alpine: [1, 0.2] };
const T3_TOPS = ['#c2403c', '#d67f3c', '#d9b44c', '#3d8f6c', '#3c6ca6', '#6f5f9c', '#c16a8c', '#ecebe5', '#4c97a3', '#d08a82', '#8fae4c', '#2f3a50', '#3f434b', '#b7bcc2'], T3_PANTS = ['#27324a', '#3a3f4a', '#5b6472', '#7a5a3c', '#1d2026', '#c9b891', '#3b5b8c'];
// 걷는 사람의 재질(T3Life 의 walker 모델용): 꼭짓점의 aLimb 에 적힌 대로 팔다리를 엉덩이·어깨에서 앞뒤로 흔들고 무릎·팔꿈치를 꺾는다. 사람마다 aGo = (걸음 박자, 보폭 0 걷기 ~ 1 뛰기, 반바지·반소매 0/1, 머리 색), aCa 윗옷 색, aCb 바지 색, aEx = (모자, 머리 모양 0 짧게 · 1 길게 · 2 묶음, 치마, 배낭)
const T3_WALK_PARS = 'attribute vec4 aLimb; attribute vec4 aGo; attribute vec3 aCa; attribute vec3 aCb; attribute vec4 aEx;\nvec2 t3r(vec2 p, float a){ float c = cos(a), s = sin(a); return vec2(p.x * c - p.y * s, p.x * s + p.y * c); }\n';
const T3_WALK_COL = '#include <color_vertex>\n { float t3m = aLimb.w - 10.0 * floor(aLimb.w * 0.1 + 0.01); vec3 t3c = abs(aLimb.x) > 1.5 ? aCa : aCb;\n  if (t3m > 4.5) vColor.rgb = color.rgb * (aCa.zxy * 0.6 + aCb.yzx * 0.3 + 0.08); else if (t3m > 3.5) vColor.rgb = mix(t3c, color.rgb, aGo.z); else if (t3m > 2.5) vColor.rgb = aGo.w > 0.8 ? vec3(0.21, 0.2, 0.19) : mix(vec3(0.012, 0.009, 0.007), vec3(0.15, 0.09, 0.045), aGo.w * 1.25); else if (t3m > 1.5) vColor.rgb = color.rgb * aCb; else if (t3m > 0.5) vColor.rgb = color.rgb * aCa; }';
const T3_WALK_NRM = '#include <beginnormal_vertex>\n float t3k = abs(aLimb.x), t3p = aGo.x + (aLimb.x < 0.0 ? 3.14159265 : 0.0), t3o = floor(aLimb.w * 0.1 + 0.01);\n' +
  ' float t3v = t3o < 0.5 ? 1.0 : t3o < 1.5 ? aEx.x : t3o < 2.5 ? (abs(aEx.y - 1.0) < 0.5 ? 1.0 : 0.0) : t3o < 3.5 ? aEx.z : t3o < 4.5 ? aEx.w : (aEx.y > 1.5 ? 1.0 : 0.0);\n' +      // 골라 입는 것(모자·머리·치마·배낭)을 이 사람이 입었는가
  ' float t3A = (t3k > 1.5 ? 0.22 + 0.5 * aGo.y : 0.3 + 0.45 * aGo.y) * sin(t3p);\n' +      // 엉덩이·어깨에서 흔드는 각
  ' float t3B = t3k > 1.5 ? 0.12 + 1.3 * aGo.y : -(0.25 + 0.95 * aGo.y) * max(0.0, cos(t3p));\n' +      // 팔꿈치는 앞으로 굽힌 채(뛸수록 많이), 무릎은 다리를 앞으로 가져올 때만 뒤로 접는다
  ' if (t3k > 0.5) { if (aLimb.z > 0.0) objectNormal.yz = t3r(objectNormal.yz, t3B); objectNormal.yz = t3r(objectNormal.yz, t3A); }';
const T3_WALK_POS = '#include <begin_vertex>\n transformed *= t3v;\n' +
  ' if (aLimb.y > 8.0) transformed = vec3(0.0, 1.46, 0.0) + (transformed - vec3(0.0, 1.46, 0.0)) * (1.0 + clamp((0.84 - length(instanceMatrix[1].xyz)) * 1.6, 0.0, 0.3)) * t3v;\n' +      // 아이는 머리가 크다
  ' if (t3k > 0.5) { if (aLimb.z > 0.0) transformed.yz = vec2(aLimb.z, 0.0) + t3r(transformed.yz - vec2(aLimb.z, 0.0), t3B); transformed.yz = vec2(aLimb.y, 0.0) + t3r(transformed.yz - vec2(aLimb.y, 0.0), t3A); }\n' +
  ' transformed.y -= 0.9 * (1.0 - cos((0.3 + 0.45 * aGo.y) * sin(aGo.x)));';      // 디딘 발이 땅에 닿게 몸을 그만큼 내린다(걸을 때마다 조금씩 오르내린다)
const T3 = {
  ok: false, rd: null, scene: null, cam: null, rt: null, th: null, P: null, pc: null, q: 0, chunks: new Map(), buckets: new Map(), singles: new Map(), riders: [], tags: [],
  ox: 0, oz: 0, fillAt: -1e9, time: 0, yaw: 0, look: 0, tris: 0, calls: 0, rotors: [],

  /* --- 준비 --- */
  init(canvas) {
    if (this.rd) return this.ok;
    if (typeof THREE === 'undefined') return false;
    // 그림자 가장자리: 기본 거르기(17번 읽기)는 가까운 그림자가 계단처럼 각진다. 16번 읽어 부드럽게 잇는 것으로 바꾼다(3×3 칸 평균을 칸 사이에서 고르게 이음)
    { const K = 'shadowmap_pars_fragment', s = THREE.ShaderChunk[K], a = s.indexOf('#if defined( SHADOWMAP_TYPE_PCF )'), b = s.indexOf('#elif defined( SHADOWMAP_TYPE_PCF_SOFT )'); if (a > 0 && b > a) THREE.ShaderChunk[K] = s.slice(0, a) + `#if defined( SHADOWMAP_TYPE_PCF )
      vec2 ts = 1.0 / shadowMapSize, sp = shadowCoord.xy * shadowMapSize - 0.5, sf = fract( sp ), sb = ( floor( sp ) + 0.5 ) * ts; vec4 sr;
      #define T3S( i, j ) texture2DCompare( shadowMap, sb + vec2( i, j ) * ts, shadowCoord.z )
      #define T3R( j ) ( ( 1.0 - sf.x ) * T3S( -1.0, j ) + T3S( 0.0, j ) + T3S( 1.0, j ) + sf.x * T3S( 2.0, j ) )
      sr = vec4( T3R( -1.0 ), T3R( 0.0 ), T3R( 1.0 ), T3R( 2.0 ) ); shadow = ( ( 1.0 - sf.y ) * sr.x + sr.y + sr.z + sf.y * sr.w ) / 9.0;
    ` + s.slice(b); }
    let rd; try { rd = new THREE.WebGLRenderer({ canvas, antialias: true, alpha: false, powerPreference: 'high-performance' }); } catch (e) { return false; }
    if (!rd || !rd.getContext()) return false;
    this.rd = rd; this.canvas = canvas;
    rd.shadowMap.enabled = true; rd.shadowMap.type = THREE.PCFShadowMap;      /* 부드러운 그림자(PCFSoft)는 내장 그래픽에서 프레임의 1/4 을 먹었다 */ rd.toneMapping = THREE.ACESFilmicToneMapping; rd.toneMappingExposure = 1.0;
    const sc = this.scene = new THREE.Scene(); sc.fog = new THREE.Fog(0xffffff, 200, 800);
    this.cam = new THREE.PerspectiveCamera(54, 1.6, 0.5, 12000);
    this.hemi = new THREE.HemisphereLight(0xffffff, 0x556644, 1.6); sc.add(this.hemi);
    const sun = this.sun = new THREE.DirectionalLight(0xffffff, 3); sun.castShadow = true; sc.add(sun); sc.add(sun.target);
    sun.shadow.mapSize.set(2048, 2048); sun.shadow.normalBias = 0.05;      // 보정(bias)과 깊이 범위는 해 높이에 맞춰 shFit 이 정한다
    const oc = sun.shadow.camera; oc.left = -46; oc.right = 46; oc.top = 46; oc.bottom = -46; oc.updateProjectionMatrix();
    // 하늘 (카메라를 따라다니는 큰 공)
    this.skyU = { uTop: { value: new THREE.Color() }, uHor: { value: new THREE.Color() }, uSun: { value: new THREE.Vector3(0, 1, 0) }, uSunC: { value: new THREE.Color() }, uCloud: { value: new THREE.Color() }, uCloudSh: { value: new THREE.Color() }, uTime: { value: 0 }, uNight: { value: 0 }, uCloudAmt: { value: 1 }, tCloud: { value: null } };
    this.sky = new THREE.Mesh(new THREE.SphereGeometry(9000, 32, 16), new THREE.ShaderMaterial({ uniforms: this.skyU, vertexShader: T3_SKY_VS, fragmentShader: T3_SKY_FS, side: THREE.BackSide, depthTest: false, depthWrite: false, fog: false }));
    this.sky.renderOrder = -10; this.sky.frustumCulled = false; sc.add(this.sky);
    // 물 (카메라를 따라다니는 큰 판)
    this.waterU = THREE.UniformsUtils.merge([THREE.UniformsLib.fog, { uDeep: { value: new THREE.Color() }, uSky: { value: new THREE.Color() }, uSunC: { value: new THREE.Color() }, uSun: { value: new THREE.Vector3(0, 1, 0) }, uOff: { value: new THREE.Vector2() }, uOg: { value: new THREE.Vector2() }, uTime: { value: 0 } }]);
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
      const c2 = document.createElement('canvas'); c2.width = c2.height = 128; { const q = c2.getContext('2d'), g2 = q.createRadialGradient(64, 64, 0, 64, 64, 64); for (let i = 0; i <= 12; i++) { const f = i / 12; g2.addColorStop(f, 'rgba(255,255,255,' + (Math.pow(1 - f, 3) * (0.16 + 0.84 * Math.exp(-f * f * 90))).toFixed(4) + ')'); } q.fillStyle = g2; q.fillRect(0, 0, 128, 128); }      // 가운데만 밝고 가장자리는 스르르 사라지는 빛무리
      this.glow = new THREE.Points(pg, new THREE.PointsMaterial({ map: new THREE.CanvasTexture(c2), size: 5.5, sizeAttenuation: true, transparent: true, blending: THREE.AdditiveBlending, depthWrite: false, color: new THREE.Color(0xffd9a0).multiplyScalar(2.2), fog: false })); this.glow.frustumCulled = false; this.glow.visible = false; sc.add(this.glow);
      const q = new THREE.PlaneGeometry(1, 1); q.rotateX(-Math.PI / 2);
      this.pool = new THREE.InstancedMesh(q, new THREE.MeshBasicMaterial({ map: tx, transparent: true, blending: THREE.AdditiveBlending, depthWrite: false, color: 0xffcf9a, opacity: 0.06, polygonOffset: true, polygonOffsetFactor: -4, polygonOffsetUnits: -4 }), N);
      this.pool.frustumCulled = false; this.pool.visible = false; this.pool.count = 0; sc.add(this.pool); this.nGlow = N; }
    // 먼 나무의 땅 그림자: 그림자 지도가 닿지 않는 곳(약 70 m 밖)의 나무·덤불 밑에 까만 얼룩을 깐다. 안개 속에서는 옅어진다
    { const c = document.createElement('canvas'); c.width = c.height = 64; const g = c.getContext('2d'), gr = g.createRadialGradient(32, 32, 2, 32, 32, 32); gr.addColorStop(0, 'rgba(0,0,0,1)'); gr.addColorStop(0.5, 'rgba(0,0,0,.8)'); gr.addColorStop(1, 'rgba(0,0,0,0)'); g.fillStyle = gr; g.fillRect(0, 0, 64, 64);
      const q = new THREE.PlaneGeometry(1, 1); q.rotateX(-Math.PI / 2);
      const m = new THREE.MeshBasicMaterial({ map: new THREE.CanvasTexture(c), transparent: true, depthWrite: false, opacity: 0.3, color: 0x000000, polygonOffset: true, polygonOffsetFactor: -2, polygonOffsetUnits: -2 });
      m.onBeforeCompile = sh => { sh.fragmentShader = sh.fragmentShader.replace('#include <fog_fragment>', '#ifdef USE_FOG\n gl_FragColor.a *= 1.0 - smoothstep(fogNear, fogFar, vFogDepth);\n#endif'); };
      this.blobM = new THREE.InstancedMesh(q, m, 1600); this.blobM.frustumCulled = false; this.blobM.count = 0; this.blobM.renderOrder = 1; sc.add(this.blobM); }
    // 먼 비탈의 숲: 늘 카메라를 보는 그림판(세로축으로만 돈다). 삼각형 2개로 숲 한 덩이
    { const m = new THREE.MeshLambertMaterial({ map: this.groveTex() }); m.customProgramCacheKey = () => 't3gv';
      m.onBeforeCompile = sh => {
        sh.vertexShader = sh.vertexShader.replace('#include <uv_vertex>', '#include <uv_vertex>\n { float k = instanceMatrix[0][3], f = step(3.5, k); k -= 4.0 * f; vMapUv = vec2(mix(uv.x, 1.0 - uv.x, f) * 0.5 + 0.5 * mod(k, 2.0), uv.y * 0.5 + 0.5 * floor(k * 0.5 + 0.01)); }')
          .replace('#include <defaultnormal_vertex>', '#include <defaultnormal_vertex>\n transformedNormal = normalize(mat3(viewMatrix) * vec3(instanceMatrix[0][1], 1.0, instanceMatrix[0][2]));')
          .replace('#include <project_vertex>', ' vec3 t3r = normalize(vec3(viewMatrix[0][0], 0.0, viewMatrix[2][0])); vec4 mvPosition = viewMatrix * vec4(instanceMatrix[3].xyz + (t3r * position.x + vec3(0.0, position.y, 0.0)) * instanceMatrix[1][1], 1.0); gl_Position = projectionMatrix * mvPosition;');
        sh.fragmentShader = sh.fragmentShader.replace('#include <map_fragment>', ' vec4 t3t = texture2D(map, vMapUv); if (t3t.g < 0.42) discard; diffuseColor.rgb *= t3t.r * 2.0;'); };
      const g = new THREE.PlaneGeometry(2, 1); g.translate(0, 0.5, 0); const M = this.groveM = new THREE.InstancedMesh(g, m, 2000); M.setColorAt(0, new THREE.Color(1, 1, 1)); M.frustumCulled = false; M.count = 0; sc.add(M); }
    // 구름 그림자: 땅과 길 위를 천천히 지나가는 옅은 그늘 (맑은 날만). 세계 좌표로 읽으므로 길을 따라 늘어지지 않는다
    { const c = document.createElement('canvas'), S = 128; c.width = c.height = S; const g = c.getContext('2d'), l = document.createElement('canvas'); l.width = l.height = S; const q = l.getContext('2d'), r = rng(31); g.fillStyle = '#000'; g.fillRect(0, 0, S, S); q.fillStyle = '#fff';
      for (let i = 0; i < 9; i++) { const x = r() * S, y = r() * S, rx = 10 + r() * 20, ry = 7 + r() * 12, ro = r() * 3; for (const dx of [-S, 0, S]) for (const dy of [-S, 0, S]) { q.beginPath(); q.ellipse(x + dx, y + dy, rx, ry, ro, 0, 6.3); q.fill(); } }
      g.filter = 'blur(7px)'; g.drawImage(l, 0, 0); g.filter = 'none';
      const t = new THREE.CanvasTexture(c); t.wrapS = t.wrapT = THREE.RepeatWrapping; this.cshT = { value: t }; this.cshO = { value: new THREE.Vector2() }; this.cshU = { value: 0 }; }
    this.rkT = { value: null }; this.rkU = { value: new THREE.Vector4() }; this.rkC = { value: new THREE.Color() }; this.rkO = { value: new THREE.Vector2() };
    const cloudSh = (sh, map) => { sh.uniforms.tT3c = this.cshT; sh.uniforms.uT3o = this.cshO; sh.uniforms.uT3c = this.cshU;
      sh.uniforms.tRk = this.rkT; sh.uniforms.uRk = this.rkU; sh.uniforms.uRkC = this.rkC; sh.uniforms.uRkO = this.rkO; const gd = map === T3_GROUND_MAP;
      sh.vertexShader = 'varying vec2 vT3w;\n' + (gd ? 'varying vec3 vT3gn; varying float vT3w3;\n' : '') + sh.vertexShader.replace('#include <project_vertex>', '#include <project_vertex>\n { vec4 w = modelMatrix * vec4(transformed, 1.0); vT3w = w.xz;' + (gd ? ' vT3w3 = w.y; vT3gn = objectNormal;' : '') + ' }');
      sh.fragmentShader = (gd ? 'varying vec3 vT3gn; varying float vT3w3; uniform sampler2D tRk; uniform vec4 uRk; uniform vec3 uRkC; uniform vec2 uRkO;\n' : '') + 'varying vec2 vT3w; uniform sampler2D tT3c; uniform vec2 uT3o; uniform float uT3c;\n' + sh.fragmentShader.replace('#include <normal_fragment_begin>', gd ? THREE.ShaderChunk.normal_fragment_begin.replace('gl_FrontFacing ? 1.0 : - 1.0', '1.0') : '#include <normal_fragment_begin>').replace('#include <map_fragment>', map).replace('#include <color_fragment>', (gd ? T3_ROCK_MAP : '#include <color_fragment>') + '\n diffuseColor.rgb *= 1.0 - uT3c * texture2D(tT3c, (vT3w + uT3o) / 620.0).r;'); };
    this.matT = new THREE.MeshLambertMaterial({ vertexColors: true, side: THREE.DoubleSide });      // 굽은 길에서는 땅의 줄이 서로 넘어가 뒤집힌 면이 생긴다: 양면으로 그려야 산에 구멍이 뚫리지 않는다(빛은 뒤집지 않는다)
    this.matT.onBeforeCompile = sh => cloudSh(sh, T3_GROUND_MAP);
    // 먼 땅(400 m 밖 덩이): 안개에 거의 묻힌 곳부터 투명해져 배경 산으로 스며든다(땅이 끝나는 가장자리가 판처럼 잘려 보이지 않게)
    this.matTf = new THREE.MeshLambertMaterial({ vertexColors: true, transparent: true, side: THREE.DoubleSide, forceSinglePass: true });
    this.matTf.onBeforeCompile = sh => { cloudSh(sh, T3_GROUND_MAP); sh.fragmentShader = sh.fragmentShader.replace('#include <fog_fragment>', '#include <fog_fragment>\n#ifdef USE_FOG\n gl_FragColor.a *= 1.0 - smoothstep(mix(fogNear, fogFar, 0.66), mix(fogNear, fogFar, 0.96), vFogDepth);\n#endif'); };
    // 불러온 땅의 맨 끝 두 덩이: 길을 따라 끝 100 m 가 서서히 투명해진다(굽은 길에서 산이 칼로 자른 듯 끊겨 보이지 않게)
    this.matTe = [0, 1].map(() => { const m = new THREE.MeshLambertMaterial({ vertexColors: true, transparent: true, side: THREE.DoubleSide, forceSinglePass: true }), u = m.userData.end = { value: 9 }; m.customProgramCacheKey = () => 't3te';
      m.onBeforeCompile = sh => { this.matTf.onBeforeCompile(sh); sh.uniforms.uE = u; sh.fragmentShader = 'uniform float uE;\n' + sh.fragmentShader.replace('#include <fog_fragment>', '#include <fog_fragment>\n#ifdef USE_MAP\n gl_FragColor.a *= 1.0 - smoothstep(-1.0, 0.0, uE + vMapUv.y * 0.09);\n#endif'); }; return m; });
    // 길섶의 풀포기·들꽃: 잎은 양면으로 그리되 빛은 땅처럼 받게 한다(뒷면이 검게 죽지 않게 법선을 뒤집지 않는다)
    this.grassU = { value: 0 };
    this.matG = new THREE.MeshLambertMaterial({ vertexColors: true, side: THREE.DoubleSide });
    this.matF = this.matG.clone();      // 들꽃: 꽃잎만 인스턴스 색을 받고 줄기는 초록
    for (const fw of [false, true]) { const mg = fw ? this.matF : this.matG; mg.customProgramCacheKey = () => 't3g' + fw; mg.onBeforeCompile = sh => { sh.uniforms.uT = this.grassU; sh.vertexShader = 'uniform float uT;\n' + sh.vertexShader.replace('#include <begin_vertex>', T3_SWAY);
      T3Props.leafy(sh, false, fw); }; }
    { const mk = (geo, cap, mt) => { const m = new THREE.InstancedMesh(geo, mt, cap); m.frustumCulled = false; m.receiveShadow = true; m.count = 0; m.setColorAt(0, new THREE.Color(1, 1, 1)); sc.add(m); return m; };
      this.grassM = mk(this.grassGeo(false), T3_NG, this.matG); this.flowerM = mk(this.grassGeo(true), T3_NF, this.matF); }
    // 길: 아스팔트 알갱이 요철(법선 지도)과 은은한 반사. 비 오는 날은 젖어서 하늘빛이 비친다(uWet)
    this.matR = new THREE.MeshPhongMaterial({ color: 0xffffff, specular: 0x1c1c1c, shininess: 24 });
    this.wetU = { value: 0 }; this.wetC = { value: new THREE.Color() };
    this.matR.onBeforeCompile = sh => { cloudSh(sh, '#include <map_fragment>'); sh.uniforms.uWet = this.wetU; sh.uniforms.uWetC = this.wetC;
      sh.fragmentShader = 'uniform float uWet; uniform vec3 uWetC;\n' + sh.fragmentShader.replace('#include <opaque_fragment>', ' outgoingLight += uWetC * uWet * pow(1.0 - max(dot(normalize(vViewPosition), normal), 0.0), 4.0);\n#include <opaque_fragment>'); };
    this.detailTex();
    { const N = 1500, a = new Float32Array(N * 3), r = rng(8); for (let i = 0; i < a.length; i++) a[i] = r(); const g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.BufferAttribute(a, 3));
      this.airU = { uCam: { value: new THREE.Vector3() }, uTime: { value: 0 }, uSize: { value: 0.1 }, uFall: { value: 1 }, uScale: { value: 500 }, uWind: { value: new THREE.Vector2() }, uCol: { value: new THREE.Color() }, uAmt: { value: 1 }, uRain: { value: 0 }, uParty: { value: 0 } };
      this.air = new THREE.Points(g, new THREE.ShaderMaterial({ uniforms: this.airU, vertexShader: T3_AIR_VS, fragmentShader: T3_AIR_FS, transparent: true, depthWrite: false, fog: false })); this.air.frustumCulled = false; this.air.visible = false; this.air.renderOrder = 5; sc.add(this.air); }
    this.matP = new THREE.MeshLambertMaterial({ vertexColors: true });
    this.cyc = [null, null]; this.fadeP = [null, null]; this.v1 = new THREE.Vector3(); this.v2 = new THREE.Vector3(); this.v3 = new THREE.Vector3(); this.pt = { x: 0, y: 0, z: 0, h: 0, g: 0 }; this.hq = { x: 0, z: 0 }; this.m4 = new THREE.Matrix4(); this.q4 = new THREE.Quaternion(); this.e3 = new THREE.Euler();
    this.fsCam = new THREE.OrthographicCamera(-1, 1, 1, -1, 0, 1); this.fsScene = new THREE.Scene();
    this.fsQuad = new THREE.Mesh(new THREE.PlaneGeometry(2, 2), null); this.fsQuad.frustumCulled = false; this.fsScene.add(this.fsQuad);
    const sm = (fs, u) => new THREE.ShaderMaterial({ uniforms: u, vertexShader: T3_FS_VS, fragmentShader: fs, depthTest: false, depthWrite: false, fog: false });
    this.mBright = sm(T3_BRIGHT_FS, { tMap: { value: null }, uPx: { value: new THREE.Vector2() } }); this.mBlur = sm(T3_BLUR_FS, { tMap: { value: null }, uDir: { value: new THREE.Vector2() } });
    this.mFinal = sm(T3_FINAL_FS, { tMap: { value: null }, tBloom: { value: null }, uBloom: { value: 0.55 }, uVig: { value: 0.55 }, uSat: { value: 1.03 }, uSharp: { value: 0.4 }, uPx: { value: new THREE.Vector2() } });
    this.hdr = rd.capabilities.isWebGL2 && (rd.extensions.has('EXT_color_buffer_float') || rd.extensions.has('EXT_color_buffer_half_float'));      // 없으면 후처리를 하지 않는다
    this.mobile = (navigator.maxTouchPoints || 0) > 0 && (/Android|iPhone|iPad|Mobile/i.test(navigator.userAgent || '') || (navigator.userAgentData && navigator.userAgentData.platform === 'Android') || matchMedia('(pointer:coarse)').matches);      // (큰 태블릿은 「데스크톱 사이트」로 열려 이름에 Android 가 없을 수 있다)
                       // 폰·태블릿은 후처리 없이, 그림자 지도를 작게
    this.ok = true; return true;
  },
  // 후처리용 버퍼 (화면 크기가 바뀌면 다시 만든다)
  targets(w, h) {
    for (const k of ['fb', 'fbA', 'fbB']) if (this[k]) { this[k].dispose(); this[k] = null; }
    if (!this.hdr || this.q > 0 || this.noPost || this.mobile || this.lite) return;
    const o = { type: THREE.HalfFloatType, minFilter: THREE.LinearFilter, magFilter: THREE.LinearFilter, depthBuffer: false }, bw = Math.max(8, w >> 2), bh = Math.max(8, h >> 2);
    this.fb = new THREE.WebGLRenderTarget(w, h, Object.assign({}, o, { depthBuffer: true, samples: 2 })); this.fbA = new THREE.WebGLRenderTarget(bw, bh, o); this.fbB = new THREE.WebGLRenderTarget(bw, bh, o);
  },
  pass(mat, src, dst) { mat.uniforms.tMap.value = src.texture; this.fsQuad.material = mat; this.rd.setRenderTarget(dst); this.rd.render(this.fsScene, this.fsCam); },
  // 품질: 0 가장 좋음 · 1 그림자 작게, 해상도 0.75 · 2 그림자 끔, 해상도 0.6 (구름은 코스마다 한 번 구워 둔 그림이라 어느 단계에서나 켜 둔다)
  // 화면 단계 0~3: 0 = 다 켬(후처리·그림자 2048), 1 = 후처리 끔·그림자 1024, 2 = 해상도 0.75, 3 = 해상도 0.6·그림자 끔
  level(n) { this.lite = n > 0; this.quality(Math.max(0, n - 1)); },
  quality(q) {
    this.q = q; if (!this.ok) return; this.compiled = false;
    this.rd.shadowMap.enabled = q < 2; this.sun.castShadow = q < 2;
    const ms = q === 0 && !this.mobile && !this.lite ? 2048 : 1024; if (this.sun.shadow.mapSize.x !== ms) { this.sun.shadow.mapSize.set(ms, ms); if (this.sun.shadow.map) { this.sun.shadow.map.dispose(); this.sun.shadow.map = null; } }
    { const oc = this.sun.shadow.camera, sr = this.shR = ms === 2048 ? 46 : 34; oc.left = oc.bottom = -sr; oc.right = oc.top = sr; this.shFit(); }      // 그림자 지도가 작으면 범위를 좁혀(±34 m) 내 라이더 그림자가 거칠어지지 않게
    { const fine = q === 0 && !this.mobile && !this.lite; this.matR.normalMap = fine ? this.grainN : null; this.matT.normalMap = fine && !(this.P && this.P.night) ? this.lumpN : null; }      // 잔 요철은 가장 좋은 단계에서만
    this.matT.needsUpdate = this.matR.needsUpdate = this.matP.needsUpdate = this.matG.needsUpdate = this.matF.needsUpdate = true; for (const m of [this.matT, this.matTf, this.matTe[0], this.matTe[1]]) { m.defines = q < 2 ? {} : { T3_RKL: 1 }; m.needsUpdate = true; } for (const m of [this.matSw, this.matRk]) if (m) { m.defines = q < 2 ? { T3_MOT: 1 } : {}; m.needsUpdate = true; } this.fillAt = -1e9;
  },
  resize(W, H) { if (!this.ok) return; const k = [1, 0.75, 0.6][this.q] || 1, w = Math.round(W * k), h = Math.round(H * k); this.rd.setPixelRatio(1); this.rd.setSize(w, h, false); this.W = W; this.H = H; this.targets(w, h); },

  /* --- 길의 모양과 지형 --- */
  path(rt) {
    if (rt.t3) return rt.t3;
    const n = rt.n, px = new Float64Array(n + 1), pz = new Float64Array(n + 1), hd = new Float32Array(n + 1), ks = new Float32Array(n), es = new Float32Array(n), em = new Float32Array(n);
    let mean = 0; for (let i = 0; i < n; i++) mean += rt.curve[i]; mean /= n;
    for (let i = 0; i < n; i++) { const k = rt.curve[i] - mean, hm = hd[i] + k * SEG / 2; hd[i + 1] = hd[i] + k * SEG; px[i + 1] = px[i] + Math.sin(hm) * SEG; pz[i + 1] = pz[i] - Math.cos(hm) * SEG; }
    hd[n] = hd[0];
    const box = (src, dst, win) => { let sum = 0; for (let k = -win; k <= win; k++) sum += src[(k + n * 8) % n]; for (let i = 0; i < n; i++) { dst[i] = sum / (2 * win + 1); sum += src[(i + win + 1) % n] - src[(i - win + n * 8) % n]; } };
    const kc = new Float32Array(n); for (let i = 0; i < n; i++) kc[i] = rt.curve[i] - mean;
    box(kc, ks, Math.min(18, (n >> 3) || 1)); box(rt.elev, es, Math.min(120, (n >> 2) || 1)); box(rt.elev, em, Math.min(500, (n >> 2) || 1));
    return rt.t3 = { n, px, pz, hd, ks, es, em, dx: px[n] - px[0], dz: pz[n] - pz[0] };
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
    // 옆으로 멀어지면 굽은 길에서 여러 줄의 땅이 겹친다: 줄에서 잰 거리(o) 대신 가장 가까운 길까지의 실제 거리(oe)와 둘레 길들의 높이(ew)를 써서 겹친 땅이 같은 높이가 되게 한다(뿔 같은 봉우리·떠 있는 조각이 생기지 않게)
    let oe = o, ew = pc.es[i]; const fw = g3step(24, 90, o);
    if (fw > 0) { let m = 1e12, sw = 0, se = 0; for (let q = -240; q <= 240; q += 8) { let j = i + q, lx = 0, lz = 0; if (j < 0) { j += n; lx = -pc.dx; lz = -pc.dz; } else if (j >= n) { j -= n; lx = pc.dx; lz = pc.dz; } const ex = pc.px[j] + lx - wx, ez = pc.pz[j] + lz - wz, d2 = ex * ex + ez * ez, g = 1 / (d2 + 900), g2 = g * g; if (d2 < m) m = d2; sw += g2; se += g2 * pc.es[j]; } oe = lerp(o, Math.min(o, Math.sqrt(m)), fw); ew = lerp(ew, se / sw, fw); }
    const mount = A => A <= 0 ? 0 : A * g3step(40, 330, oe) * (1 - 0.8 * g3step(480, 720, oe)) * (Math.pow(far(P.sc, 0), P.pw) * 1.7 + 0.24 * g3step(140, 420, oe) * (1 - Math.abs(2 * far(P.sc * 0.3, 9.7) - 1)));
    const bump = (far(21, 3.3) - 0.5) * 2.2 * g3step(7, 40, oe) + (far(70, 6.1) - 0.5) * 9 * g3step(30, 160, oe);
    if (P.water && (right || P.water.both)) {
      const wl = this.wl, drop = Math.max(7, (e - wl) * 2.4 + 4), bank = lerp(e - 0.12, wl - 3, g3step(5.2, 5.2 + drop, o));
      if (o > P.water.to) return Math.max(bank, wl - 3 + g3step(P.water.to, P.water.to + 34, o) * (5.5 + mount(P.A[1])) + bump * g3step(P.water.to + 10, P.water.to + 50, o));
      return bank;
    }
    const sl = right ? rt.sr[i] : rt.sl[i];
    const fr = g3step(220, 480, oe);      // 굽은 길에서는 먼 옆땅이 서로 겹친다: 높이를 넓게 고른 값으로 맞춰 여러 겹의 판으로 갈라져 보이지 않게
    return lerp(lerp(e, ew, Math.max(g3step(30, 220, oe), g3step(6, 50, o - oe))), pc.em[i], fr) + sl * 52 * (1 - Math.exp(-(oe - 4.42) / 46)) * (1 - fr) + mount(P.A[right ? 1 : 0]) + bump;
  },

  // 화면에 쓰는 것과 같은 색 보정(ACES)을 색 하나에 적용한다
  aces(c) {
    const k = this.rd.toneMappingExposure / 0.6, r = c.r * k, g = c.g * k, b = c.b * k, f = v => (v * (v + 0.0245786) - 0.000090537) / (v * (0.983729 * v + 0.4329510) + 0.238081);
    const x = f(0.59719 * r + 0.35458 * g + 0.04823 * b), y = f(0.07600 * r + 0.90834 * g + 0.01566 * b), z = f(0.02840 * r + 0.13383 * g + 0.83777 * b), q = v => clamp(v, 0, 1);
    c.r = q(1.60475 * x - 0.53108 * y - 0.07367 * z); c.g = q(-0.10208 * x + 1.10813 * y - 0.00605 * z); c.b = q(-0.00327 * x - 0.07276 * y + 1.07602 * z); return c;
  },

  /* --- 코스가 정해지면 --- */
  // 구름 하늘 굽기: 코스마다 다른 모양(씨앗), 흐린 날(비·안개)은 구름층으로 덮는다
  clouds(rt, P, sd, tod) {
    const w = this.lite ? 1024 : this.mobile ? 2048 : 4096, U = { uNq: { value: w / 2048 }, uSun: { value: sd }, uSeed: { value: hashStr(rt.id) % 97 + 1 }, uCover: { value: P.cover || 0.42 }, uOver: { value: tod && tod.road ? 1 : tod && tod.fog[0] < 0.3 ? 0.85 : 0 } };
    const m = this.cloudM || (this.cloudM = new THREE.ShaderMaterial({ uniforms: { uI: { value: new THREE.Vector3(6, 1, 4) }, uRow: { value: [[36, 0.030, 0.050, 26], [21, 0.080, 0.085, 15], [12, 0.175, 0.150, 9], [7, 0.36, 0.21, 6]].map(a => new THREE.Vector4(...a)) }, uHz: { value: new THREE.Vector4(0.62, 0.36, 0.14, 0) } }, vertexShader: T3_FS_VS, fragmentShader: T3_CLOUD_FS, depthTest: false, depthWrite: false })), old = this.fsQuad.material;      // 버리지 않고 두고 쓴다(코스마다 다시 준비하지 않게)
    Object.assign(m.uniforms, U);
    if (this.cloudT && this.cloudT.width !== w) { this.cloudT.dispose(); this.cloudT = null; }
    if (!this.cloudT) this.cloudT = new THREE.WebGLRenderTarget(w, w / 4, { minFilter: THREE.LinearFilter, magFilter: THREE.LinearFilter, wrapS: THREE.RepeatWrapping, depthBuffer: false });
    this.fsQuad.material = m; this.rd.setRenderTarget(this.cloudT); this.rd.render(this.fsScene, this.fsCam); this.rd.setRenderTarget(null); this.fsQuad.material = old; this.skyU.tCloud.value = this.cloudT.texture;
  },
  setRoute(rt, th) {
    if (!this.ok) return;
    let P = T3_TH[rt.def.theme] || T3_TH.hills; if (rt.def.t3) P = Object.assign({}, P, rt.def.t3);      // 코스가 테마의 일부를 바꿔 쓸 수 있다(방조제: 양쪽이 바다)
    const C = c => new THREE.Color(c), tod = !P.night && typeof Store !== 'undefined' && T3_TOD[Store.d.settings.tod];
    if (tod) {      // 시간대를 골랐으면 빛·하늘·안개만 바꾼 사본을 쓴다 (땅·나무 색은 코스 그대로)
      P = Object.assign({}, P, { sun: [P.sun[0], tod.el], sunC: tod.sunC, sunI: tod.sunI, hemi: [tod.hemi[0], '#' + C(P.hemi[1]).lerp(C(tod.hemi[1]), 0.5).getHexString(), tod.hemi[2]], fog: [P.fog[0] * tod.fog[0], P.fog[1] * tod.fog[1]] });
      th = Object.assign({}, th, { sky: tod.sky, haze: tod.haze, cloud: tod.cloud, sun: [th.sun[0], th.sun[1], tod.sun3] });
      if (tod.air) P.air = tod.air;      // 비
    }
    { const wet = !!(tod && tod.road); this.matR.color.setScalar(wet ? tod.road : 1); this.matR.specular.setScalar(wet ? 0.5 : th.night ? 0.2 : 0.11); this.matR.shininess = wet ? 90 : th.night ? 50 : 24;      // 비 오는 날은 젖은 길(어둡고 번들거린다)
      this.wetU.value = wet ? 0.55 : 0; this.wetC.value.set(th.sky[1]); this.cshU.value = th.night || P.night || (tod && (tod.road || tod.fog[0] < 0.3)) ? 0 : 0.24; }
    this.P = P; this.tod = tod ? Store.d.settings.tod : ''; this.compiled = false; T3Props.leafLit.value = P.night || th.night ? 0 : this.tod === 'rain' || this.tod === 'fog' ? 0.05 : 0.11;
    this.rt = rt; this.th = th; this.pc = this.path(rt); this.seed = hashStr(rt.id) % 977; this.wl = rt.minE - (P.water ? P.water.wl : 1);
    this.clear();
    { const hsl = {}, gr = C(th.grass[0]); gr.getHSL(hsl); gr.setHSL(hsl.h > 0.27 && hsl.h < 0.5 ? 0.27 + (hsl.h - 0.27) * 0.55 : hsl.h, hsl.s * 0.7, hsl.l);      // 풀색은 채도를 낮추고 청록보다 누런 초록 쪽으로 (형광빛이 돌지 않게)
      this.tc = { grass: gr, dry: gr.clone().lerp(C('#c9c06a'), 0.45), dark: gr.clone().lerp(C('#1f4d2c'), 0.5), wood: C(P.wood), rock: C(P.rock), sand: C('#cbbc8e'), snow: C('#f4f8fc'), rockHi: C('#9b9d96'), alp: C('#93a056'), bed: C('#5d7f8a'), fields: P.fields ? P.fields.map(C) : null, span: Math.max(30, rt.maxE - rt.minE) };
      if (P.night) { gr.set('#8d94b0'); this.tc.dry = C('#9da3bd'); this.tc.dark = C('#7b82a0'); }
      this.v2c = new THREE.Color(); }
    // 빛·하늘·안개
    const az = P.sun[0] * Math.PI / 180, el = P.sun[1] * Math.PI / 180, sd = this.sunDir = new THREE.Vector3(Math.sin(az) * Math.cos(el), Math.sin(el), -Math.cos(az) * Math.cos(el)); this.shFit();
    this.sun.color.set(P.sunC); this.sun.intensity = P.sunI; this.hemi.color.set(P.hemi[0]); this.hemi.groundColor.set(P.hemi[1]); this.hemi.intensity = P.hemi[2];
    const haze = C(th.haze); this.scene.fog.color.copy(haze); const thick = tod && (tod.road || tod.fog[0] < 0.3); if (!P.night && P.fog[0] > 80 && !thick) this.scene.fog.color.lerp(C(th.sky[0]), 0.2);      // 먼 것은 하늘빛이 섞여 푸르스름하게(멀리 있는 건물이 산보다 하얗게 빛나지 않게)
    if (!P.night && !thick) this.scene.fog.color.lerp(C(th.far), 0.12); else if (tod && tod.fog[0] < 0.3) this.scene.fog.color.multiplyScalar(1.22);      // 짙은 안개: 묻힌 건물이 하늘보다 어두운 판으로 보이지 않게 하늘 밝기에 맞춘다
     this.fogL = this.scene.fog.color.clone(); this.fogT = this.aces(this.fogL.clone());      // fogL: 후처리(단계 0)용 원래 색, fogT: 화면에 바로 그릴 때(단계 1~3) 쓸 색. three.js 의 안개는 색 보정을 거치지 않아 그대로 두면 먼 건물만 새파랗게 떠 보인다
    this.scene.fog.near = P.fog[0]; this.scene.fog.far = P.fog[1];
    const U = this.skyU; U.uTop.value.set(th.sky[0]); U.uHor.value.copy(haze).lerp(C(P.night ? '#5a4560' : th.sky[1]), P.night ? 0.55 : 0.35);      // 밤 도심은 지평선에 도시 불빛이 어린다
    U.uSun.value.copy(sd); U.uSunC.value.set(th.sun[2]); U.uNight.value = P.night ? 1 : 0;
    U.uCloud.value.set(th.cloud); U.uCloudSh.value.set(th.cloud).lerp(C(th.sky[0]), P.night ? 0.2 : 0.38); U.uCloudAmt.value = P.night ? 0.55 : 0.96; this.clouds(rt, P, sd, tod);
    this.water.visible = !!P.water;
    { const A = P.air, U = this.airU; this.partyEnd = 0; U.uParty.value = 0; this.air.visible = this.airOn = !!A; if (A) { this.air.geometry.setDrawRange(0, A.n); U.uCol.value.set(A.col).multiplyScalar(A.lit || 1.5); U.uSize.value = A.size; U.uFall.value = A.fall; U.uWind.value.set(A.wind[0], A.wind[1]); U.uRain.value = A.rain ? 1 : 0; } }
    if (P.water) { const W = this.waterU; W.uDeep.value.set((th.water || ['#3f7fae'])[0]).multiplyScalar(0.62); W.uSky.value.copy(C(th.sky[1])).lerp(C(th.sky[0]), 0.35); W.uSunC.value.set(th.sun[2]); W.uSun.value.copy(sd); }
    { const on = !P.night && rt.def.theme !== 'river' && !(P.water && P.water.both); if (on && !this.rkT.value) this.rkT.value = this.rockTex(); this.rkU.value.set(on ? 1 : P.night ? 0 : 0.2, P.snow ? 0.17 : 0.21, rt.minE, P.snow ? Math.max(30, rt.maxE - rt.minE) : 0); this.rkC.value.set(P.rock).lerp(C('#a8a49a'), 0.45); }
    this.roadTex(th); this.groundTex(); { const w = this.matR.normalMap && !P.night ? this.lumpN : null; if (this.matT.normalMap !== w) { this.matT.normalMap = w; this.matT.needsUpdate = true; } } this.backdrop(rt, th, P);
    if (this.matR.vertexColors !== !!P.night) { this.matR.vertexColors = !!P.night; this.matR.needsUpdate = true; } this.buildProps(rt, P); this.liveReset();
    const p0 = this.at(0, this.pt); this.ox = p0.x; this.oz = p0.z; this.yaw = null; this.fillAt = -1e9; this.time = 0;
  },
  clear() {
    for (const c of this.chunks.values()) { this.world.remove(c); c.traverse(o => { if (o.geometry) o.geometry.dispose(); }); } this.chunks.clear();
    for (const b of this.buckets.values()) { this.propG.remove(b.mesh); b.mesh.dispose(); } this.buckets.clear(); this._bk = null; this.dynB = []; if (this.anims) this.anims.length = 0;
    for (const s of this.singles.values()) { this.propG.remove(s); const d = s.userData.decal; if (d) { d.geometry.dispose(); d.material.map.dispose(); d.material.dispose(); } } this.singles.clear();
    while (this.backG.children.length) { const m = this.backG.children[0]; this.backG.remove(m); m.geometry.dispose(); if (m.material.map) m.material.map.dispose(); m.material.dispose(); }
  },
  // 도로 무늬: 아스팔트 + 갓길 + 흰 가장자리선 + 노란 점선. 가로 = 길 폭 8.84 m, 세로 = 12 m 되풀이
  // 높낮이 그림(밝을수록 높음)을 법선 지도로 바꾼다. 가장자리는 이어 붙는다
  normalFrom(c, k) {
    const S = c.width, H = c.height, src = c.getContext('2d').getImageData(0, 0, S, H).data, o = document.createElement('canvas'); o.width = S; o.height = H; const og = o.getContext('2d'), im = og.createImageData(S, H), d = im.data;
    const hg = (x, y) => src[(((y + H) % H) * S + ((x + S) % S)) * 4];
    for (let y = 0; y < H; y++) for (let x = 0; x < S; x++) { const dx = (hg(x + 1, y) - hg(x - 1, y)) / 255 * k, dy = (hg(x, y + 1) - hg(x, y - 1)) / 255 * k, il = 1 / Math.hypot(dx, dy, 1), q = (y * S + x) * 4; d[q] = (-dx * il * 0.5 + 0.5) * 255; d[q + 1] = (dy * il * 0.5 + 0.5) * 255; d[q + 2] = (il * 0.5 + 0.5) * 255; d[q + 3] = 255; }
    og.putImageData(im, 0, 0); const t = new THREE.CanvasTexture(o); t.wrapS = t.wrapT = THREE.RepeatWrapping; t.anisotropy = Math.min(4, this.rd.capabilities.getMaxAnisotropy()); return t;
  },
  // 잔 요철 두 장: 아스팔트 알갱이(grainN, 약 1.7 m 마다 되풀이)와 흙·풀밭의 올록볼록(lumpN, 1.8 m 마다)
  detailTex() {
    const mk = (S, f) => { const c = document.createElement('canvas'); c.width = c.height = S; const g = c.getContext('2d'); g.fillStyle = '#808080'; g.fillRect(0, 0, S, S); f(g, S); return c; };
    const r = rng(21), wrap = (g, S, x, y, rad, draw) => { for (const dx of [-S, 0, S]) for (const dy of [-S, 0, S]) { if (x + dx < -rad || x + dx > S + rad || y + dy < -rad || y + dy > S + rad) continue; draw(x + dx, y + dy); } };
    const a = mk(256, (g, S) => { for (let i = 0; i < 5200; i++) { const x = r() * S, y = r() * S, rad = 0.7 + r() * 1.9, v = Math.floor(70 + r() * 150); g.fillStyle = 'rgba(' + v + ',' + v + ',' + v + ',' + (0.35 + r() * 0.5) + ')'; wrap(g, S, x, y, rad, (px, py) => { g.beginPath(); g.arc(px, py, rad, 0, 6.3); g.fill(); }); } });
    this.grainN = this.normalFrom(a, 2.6); this.grainN.repeat.set(5, 14);
    const b = mk(256, (g, S) => {
      for (let i = 0; i < 260; i++) { const x = r() * S, y = r() * S, rad = 6 + r() * 16, v = r() < 0.5 ? 255 : 0; g.fillStyle = 'rgba(' + v + ',' + v + ',' + v + ',' + (0.06 + r() * 0.1) + ')'; wrap(g, S, x, y, rad, (px, py) => { g.beginPath(); g.arc(px, py, rad, 0, 6.3); g.fill(); }); }
      for (let i = 0; i < 2600; i++) { const x = r() * S, y = r() * S, an = r() * 6.283, l = 2 + r() * 5, v = r() < 0.6 ? 255 : 0; g.strokeStyle = 'rgba(' + v + ',' + v + ',' + v + ',' + (0.12 + r() * 0.2) + ')'; g.lineWidth = 0.8 + r() * 0.8; wrap(g, S, x, y, l, (px, py) => { g.beginPath(); g.moveTo(px, py); g.lineTo(px + Math.cos(an) * l, py + Math.sin(an) * l); g.stroke(); }); }
    });
    this.lumpN = this.normalFrom(b, 3.2); this.lumpN.repeat.set(5, 5);
    this.matR.normalScale.set(0.32, 0.32); this.matT.normalScale.set(0.55, 0.55);
  },
  // 길 그림 (가로 8.84 m: 갓길 포함, 세로 24 m 마다 되풀이). 덧씌운 자리·바퀴 자국·골재 알갱이·잔금·타르로 메운 줄·닳은 차선
  roadTex(th) {
    const c = document.createElement('canvas'), S = 1024; c.width = c.height = S; const g = c.getContext('2d'), r = rng(3), X = m => (m + 4.42) / 8.84 * S, M = S / 8.84;
    const base = mixHex(th.road[0], '#8a8d92', th.night ? 0.05 : 0.2); g.fillStyle = base; g.fillRect(0, 0, S, S);
    const wrapY = f => { f(0); f(-S); f(S); };
    for (let i = 0; i < 5; i++) { const x = X(-3.3 + r() * 4.6), y = r() * S, w = (1.2 + r() * 2.2) * M, h = (2 + r() * 6) * S / 24, dk = r() < 0.6; g.fillStyle = dk ? 'rgba(0,0,0,' + (0.03 + r() * 0.04) + ')' : 'rgba(255,255,255,' + (0.015 + r() * 0.025) + ')';      // 덧씌운 자리
      wrapY(o => { g.fillRect(x, y + o, w, h); if (dk && i < 2) { g.strokeStyle = 'rgba(0,0,0,.12)'; g.lineWidth = 1.5; g.strokeRect(x, y + o, w, h); } }); }
    for (const m of [-2.45, -0.95, 0.95, 2.45]) { const x0 = X(m - 0.38), x1 = X(m + 0.38), gr = g.createLinearGradient(x0, 0, x1, 0); gr.addColorStop(0, 'rgba(255,255,255,0)'); gr.addColorStop(0.5, 'rgba(255,255,255,' + (th.night ? 0.03 : 0.055) + ')'); gr.addColorStop(1, 'rgba(255,255,255,0)'); g.fillStyle = gr; g.fillRect(x0, 0, x1 - x0, S); }   // 바퀴가 지나는 자리
    for (let i = 0; i < 30000; i++) { const v = r(); g.fillStyle = v < 0.5 ? 'rgba(255,255,255,' + (0.025 + r() * 0.07) + ')' : 'rgba(0,0,0,' + (0.04 + r() * 0.1) + ')'; g.fillRect(r() * S, r() * S, 1 + r() * 2, 1 + r() * 2); }      // 골재 알갱이
    for (let i = 0; i < 30; i++) { g.strokeStyle = 'rgba(0,0,0,' + (0.05 + r() * 0.08) + ')'; g.lineWidth = 0.8 + r() * 1.4; g.beginPath(); let x = X(-3.3 + r() * 6.6), y = r() * S; g.moveTo(x, y); for (let k = 0; k < 7; k++) { x += (r() - 0.5) * 46; y += 10 + r() * 30; g.lineTo(x, y); } g.stroke(); }   // 잔금
    // 타르로 메운 금: 길 전체로 이어지면 검은 줄이 끝없이 따라와 어색하다 → 4~9 m 짜리 몇 개만, 끝은 가늘게, 가끔 가지를 친다
    g.lineCap = 'round';
    for (let i = 0; i < 4; i++) {
      const q = rng(41 + i * 7), x = X([-2.5, 1.9, -1.35, 2.75][i] + (q() - 0.5) * 0.5), y0 = (i * 0.27 + q() * 0.1) * S, L = (0.17 + q() * 0.2) * S, al = 0.13 + q() * 0.1, w = 1.6 + q() * 1.4, dr = (q() - 0.5) * 60, ph = q() * 6.3, n = 22;
      const at = t => x + dr * t + Math.sin(t * 5 + ph) * 9 + Math.sin(t * 17 + ph * 2) * 3;
      wrapY(o => { for (let k = 0; k < n; k++) { const t = k / n, t1 = (k + 1) / n; g.strokeStyle = 'rgba(12,12,14,' + al + ')'; g.lineWidth = w * Math.min(1, 0.35 + Math.min(t, 1 - t) * 5); g.beginPath(); g.moveTo(at(t), y0 + o + t * L); g.lineTo(at(t1), y0 + o + t1 * L); g.stroke(); }
        if (i % 2) { const t = 0.45, bx = at(t), by = y0 + o + t * L; g.lineWidth = w * 0.6; g.beginPath(); g.moveTo(bx, by); g.quadraticCurveTo(bx + 24, by + 22, bx + 34, by + 74); g.stroke(); } });
    }
    for (const side of [-1, 1]) {      // 갓길(자갈)
      const x0 = X(side < 0 ? -4.42 : 3.72), w = X(-3.72) - X(-4.42); g.fillStyle = th.shoulder[0]; g.fillRect(x0, 0, w, S);
      for (let i = 0; i < 5200; i++) { g.fillStyle = r() < 0.5 ? 'rgba(255,255,255,' + (0.05 + r() * 0.12) + ')' : 'rgba(0,0,0,' + (0.05 + r() * 0.14) + ')'; g.fillRect(x0 + r() * w, r() * S, 1 + r() * 3, 1 + r() * 3); }
      const e = side < 0 ? x0 + w : x0, gr = g.createLinearGradient(e - 10, 0, e + 10, 0); gr.addColorStop(0, 'rgba(0,0,0,0)'); gr.addColorStop(0.5, 'rgba(0,0,0,.22)'); gr.addColorStop(1, 'rgba(0,0,0,0)'); g.fillStyle = gr; g.fillRect(e - 10, 0, 20, S);      // 포장 끝의 어두운 턱
    }
    g.fillStyle = th.line; g.fillRect(X(-3.4), 0, X(-3.22) - X(-3.4), S); g.fillRect(X(3.22), 0, X(3.4) - X(3.22), S);
    g.fillStyle = th.center; g.fillRect(X(-0.075), 0, X(0.075) - X(-0.075), S * 4 / 24); g.fillRect(X(-0.075), S / 2, X(0.075) - X(-0.075), S * 4 / 24);
    g.fillStyle = base; for (let i = 0; i < 1500; i++) { const k = Math.floor(r() * 3), x = k === 0 ? X(-3.4) + r() * (X(-3.22) - X(-3.4)) : k === 1 ? X(3.22) + r() * (X(3.4) - X(3.22)) : X(-0.075) + r() * (X(0.075) - X(-0.075)), y = k === 2 ? r() * S * 4 / 24 + (r() < 0.5 ? S / 2 : 0) : r() * S; g.globalAlpha = 0.25 + r() * 0.45; g.fillRect(x, y, 1 + r() * 3, 1 + r() * 4); }      // 닳아서 까진 차선
    g.globalAlpha = 1;
    const t = new THREE.CanvasTexture(c); t.colorSpace = THREE.SRGBColorSpace; t.wrapT = THREE.RepeatWrapping; t.anisotropy = Math.min(8, this.rd.capabilities.getMaxAnisotropy());
    if (this.matR.map) this.matR.map.dispose(); this.matR.map = t; this.matR.needsUpdate = true;
  },
  // 땅 무늬: 밝기만 살짝 다른 부드러운 얼룩 (꼭짓점 색에 곱해진다). 9 m 마다 되풀이
  groundTex() {
    const nt = !!this.P.night; if (this.gTex && this.gNt === nt) return; this.gNt = nt; const old = nt ? this.pTex : this.gTexD; if (old) { this.gTex = this.matT.map = old; this.matT.needsUpdate = true; return; }
    if (nt) {      // 밤 도심: 보도블록(9 m 에 12장, 어긋나게 깐 판석)
      const S = 512, c = document.createElement('canvas'); c.width = c.height = S; const g = c.getContext('2d'), r = rng(5), n = 12, k = S / n; g.fillStyle = '#8e8e92'; g.fillRect(0, 0, S, S);
      for (let y = 0; y < n; y++) for (let x = -1; x < n; x++) { const v = 205 + Math.floor((x < 0 ? 0.5 : r()) * 34), ox = (y % 2) * k / 2; g.fillStyle = 'rgb(' + v + ',' + v + ',' + (v + 5) + ')'; g.fillRect(x * k + ox + 1.5, y * k + 1.5, k - 3, k - 3); }
      for (let i = 0; i < 5000; i++) { g.fillStyle = r() < 0.5 ? 'rgba(255,255,255,.12)' : 'rgba(0,0,0,.12)'; g.fillRect(r() * S, r() * S, 1.6, 1.6); }
      const t = new THREE.CanvasTexture(c); t.colorSpace = THREE.SRGBColorSpace; t.wrapS = t.wrapT = THREE.RepeatWrapping; t.anisotropy = Math.min(8, this.rd.capabilities.getMaxAnisotropy()); this.gTex = this.pTex = this.matT.map = t; this.matT.needsUpdate = true; return;
    }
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
    for (let i = 0; i < 9000; i++) { const x = r() * S, y = r() * S, a = r() * 6.283, l = 3 + r() * 8; g.strokeStyle = r() < 0.5 ? 'rgba(255,255,235,' + (0.05 + r() * 0.1) + ')' : 'rgba(30,55,22,' + (0.07 + r() * 0.14) + ')'; g.lineWidth = 0.7 + r(); g.beginPath(); g.moveTo(x, y); g.lineTo(x + Math.cos(a) * l, y + Math.sin(a) * l); g.stroke(); }      // 풀잎 결(가까이서 보이는 잔무늬)
    const t = new THREE.CanvasTexture(c); t.colorSpace = THREE.SRGBColorSpace; t.wrapS = t.wrapT = THREE.RepeatWrapping; t.anisotropy = Math.min(4, this.rd.capabilities.getMaxAnisotropy()); this.gTex = this.gTexD = this.matT.map = t; this.matT.needsUpdate = true;
  },
  // 바위 결(26 m·130 m 두 크기로 읽는다): 빨강 = 각진 바위 면마다 다른 밝기와 갈라진 틈, 초록 = 바위·눈 경계를 들쭉날쭉하게 하는 얼룩. 사방이 이어진다
  rockTex() {
    const S = this.mobile ? 256 : 512, d = new Uint8Array(S * S * 4), H = (x, y, p, q, s) => g3hash(((x % p) + p) % p + s * 31, ((y % q) + q) % q + s * 17);
    const N = (x, y, p, q, s) => { const X = Math.floor(x), Y = Math.floor(y), fx = x - X, fy = y - Y, u = fx * fx * (3 - 2 * fx), w = fy * fy * (3 - 2 * fy); return lerp(lerp(H(X, Y, p, q, s), H(X + 1, Y, p, q, s), u), lerp(H(X, Y + 1, p, q, s), H(X + 1, Y + 1, p, q, s), u), w); };
    // 깨진 면: 가장 가까운 점의 칸이 한 면이다. 면마다 기울기가 달라 밝기가 다르고, 두 칸의 경계는 틈(어둡게) → [밝기, 틈]
    const cell = (u, v, p, q, s, out) => { const x = u * p, y = v * q, X = Math.floor(x), Y = Math.floor(y); let a = 9, b = 9, ax = 0, ay = 0, dx = 0, dy = 0;
      for (let j = -1; j <= 1; j++) for (let i = -1; i <= 1; i++) { const ex = X + i + 0.12 + 0.76 * H(X + i, Y + j, p, q, s) - x, ey = Y + j + 0.12 + 0.76 * H(X + i, Y + j, p, q, s + 1) - y, e = ex * ex + ey * ey; if (e < a) { b = a; a = e; ax = X + i; ay = Y + j; dx = ex; dy = ey; } else if (e < b) b = e; }
      out[0] = (H(ax, ay, p, q, s + 2) - 0.5) + dy * 0.55 + dx * (H(ax, ay, p, q, s + 3) - 0.5) * 0.9; out[1] = Math.sqrt(b) - Math.sqrt(a); };
    const A = [0, 0], B = [0, 0], D = [0, 0];
    for (let y = 0; y < S; y++) for (let x = 0; x < S; x++) {
      const u = x / S, v = y / S, i = (y * S + x) * 4, wa = N(u * 9, v * 9, 9, 9, 1) - 0.5, wb = N(u * 9, v * 9, 9, 9, 2) - 0.5, U = u + wa * 0.05, V = v + wb * 0.04 + u / 3;      // V 의 u/3: 비스듬한 지층(세로 칸 수가 3의 배수라 이음매가 맞는다)
      cell(U, V, 4, 6, 20, A); cell(U + wb * 0.02, V, 9, 15, 30, B); cell(U, V, 24, 42, 40, D);
      const n = 0.5 * N(u * 4, v * 4, 4, 4, 8) + 0.28 * N(u * 11, v * 11, 11, 11, 9) + 0.15 * N(u * 29, v * 29, 29, 29, 10) + 0.07 * N(u * 80, v * 80, 80, 80, 11);
      const l = 0.52 + A[0] * 0.30 + B[0] * 0.26 + D[0] * 0.16 + (n - 0.5) * 0.4 - 0.16 * Math.max(0, 1 - A[1] / 0.05) - 0.14 * Math.max(0, 1 - B[1] / 0.08) - 0.06 * Math.max(0, 1 - D[1] / 0.12);
      d[i] = clamp(l, 0, 1) * 255; d[i + 1] = clamp((n - 0.5) * 1.7 + 0.5, 0, 1) * 255; d[i + 3] = 255;
    }
    const t = new THREE.DataTexture(d, S, S, THREE.RGBAFormat); t.wrapS = t.wrapT = THREE.RepeatWrapping; t.magFilter = THREE.LinearFilter; t.minFilter = THREE.LinearMipmapLinearFilter; t.generateMipmaps = true; t.anisotropy = Math.min(4, this.rd.capabilities.getMaxAnisotropy()); t.needsUpdate = true; return t;
  },
  // 먼 산 실루엣 두 겹 (카메라를 따라다닌다 = 아주 먼 곳). 밤 도시는 창에 불 켜진 건물 띠
  backdrop(rt, th, P) {
    const C = c => new THREE.Color(c), haze = this.fogL.clone(), seed = hashStr(rt.id) % 50;
    const ring = (R, amp, base, color, sd, snow, order) => {
      if (amp <= 0) return;
      const r = rng(sd), ks = [1, 2, 3, 5, 8, 13, 21, 34].map(k => ({ k, a: 1 / Math.pow(k, 0.9) * (0.5 + r()), p: r() * 6.283 })), N = 200, rows = [0, 0.45, 0.8, 1], pos = [], col = [], idx = [];
      const hAt = a => { let y = 0, s = 0; for (const q of ks) { y += q.a * Math.sin(a * q.k + q.p); s += q.a; } return base + amp * (0.5 + 0.5 * y / s * 2.2); };
      const cb = C(color), cs = C('#f4f8fc'); if (this.tod === 'rain' || this.tod === 'fog') cb.lerp(haze, 0.72);      // 비·안개에는 먼 산도 흐리게
      for (let i = 0; i <= N; i++) {
        const a = i / N * 6.2832, top = Math.max(0.01, hAt(a)) * R;
        for (let k = 0; k < rows.length; k++) {
          const f = rows[k], y = k === 0 ? -0.06 * R : top * f; pos.push(Math.sin(a) * R, y, -Math.cos(a) * R);
          const c = cb.clone().lerp(haze, 0.62 - 0.3 * f); if (snow && f > 0.5) c.lerp(cs, clamp((top * f / R - snow) / 0.035, 0, 1) * (this.tod === 'rain' || this.tod === 'fog' ? 0.12 : 0.9)); col.push(c.r, c.g, c.b);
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
    if (P.water && (right || P.water.both)) { cc.lerp(C.sand, clamp(1 - (y - wl - 0.2) / 1.6, 0, 1) * 0.85); if (y < wl) cc.lerp(C.bed, clamp((wl - y) / 1.5, 0, 1)); }
    const rk = P.night ? g3step(0.7, 1.3, steep) : 0; if (rk > 0) cc.lerp(C.rock, rk);      // 낮에는 바위와 눈 자국을 셰이더가 화소마다 입힌다(T3_GROUND_MAP)
    if (P.snow) { const e = (y - rt.minE) / C.span + (g3noise(i * 0.05, om * 0.02) - 0.5) * 0.12; cc.lerp(C.alp, g3step(0.22, 0.55, e) * 0.75).lerp(C.rockHi, g3step(0.58, 0.92, e) * 0.85); }
    if (P.night) { const h = g3hash(Math.floor(i * SEG / 13), right ? 5 : 3), k = g3step(5.5, 9, o) * (1 - g3step(14, 34, o)) * (0.45 + 1.25 * g3step(0.35, 0.65, g3noise(i * SEG / 6.5 + 3.1, right ? 9.7 : 2.3))); cc.r *= 0.72 + (h < 0.2 ? 0.3 : 0.66) * k; cc.g *= 0.72 + (h < 0.2 ? 0.6 : h > 0.8 ? 0.26 : 0.46) * k; cc.b *= 0.76 + (h < 0.2 ? 0.62 : h > 0.8 ? 0.42 : 0.18) * k; if (o < 24) { const l = this.lampLit(i, om); cc.r *= 1 + l * 8; cc.g *= 1 + l * 5.6; cc.b *= 1 + l * 2.6; } }      // 가게 앞 보도는 가게마다 밝기와 빛깔이 다르고(대개 노란빛, 가끔 푸른빛·분홍빛), 건물 뒤는 어둡다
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
  // 밤 가로등이 바닥을 비추는 세기(등 높이 7 m, 거리에 따라 잦아든다). 길·보도의 색에 곱해서 아스팔트 결이 불빛 아래에서 그대로 보이게 한다
  lampLit(i, om) {
    const rt = this.rt, n = rt.n; let L = rt.t3.lampJ;
    if (!L) { L = rt.t3.lampJ = new Array(n); for (let k = 0; k < n; k++) for (const s of (rt.spr && rt.spr[k]) || []) if (s.k === 'lampN') (L[k] || (L[k] = [])).push(s.o * ROAD_W - Math.sign(s.o) * s.h * 0.2); }
    let v = 0; for (let q = -16; q <= 16; q++) { const l = L[((i + q) % n + n) % n]; if (l) for (const x of l) v += Math.pow(46 / (46 + q * q * SEG * SEG + (om - x) * (om - x)), 1.8); } return v;
  },
  chunk(c) {
    const rt = this.rt, pc = this.pc, n = pc.n, j0 = c * T3_CH, lap0 = Math.floor(j0 / n), i0 = j0 - lap0 * n, ax = pc.px[i0] + lap0 * pc.dx, az = pc.pz[i0] + lap0 * pc.dz;
    const out = { pos: [], nor: [], col: [], uv: [], idx: [] };
    for (const side of [-1, 1]) { const seam = this.grid(out, j0, T3_FS, T3_FO, side, ax, az, null); this.grid(out, j0, 1, T3_NO, side, ax, az, seam); }
    const g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.Float32BufferAttribute(out.pos, 3)); g.setAttribute('normal', new THREE.Float32BufferAttribute(out.nor, 3)); g.setAttribute('color', new THREE.Float32BufferAttribute(out.col, 3)); g.setAttribute('uv', new THREE.Float32BufferAttribute(out.uv, 2)); g.setIndex(out.idx);
    const grp = new THREE.Group(), tm = new THREE.Mesh(g, this.matT); tm.receiveShadow = true; grp.add(tm);
    // 도로 띠
    const nr = T3_CH + 1, rp = new Float32Array(nr * 2 * 3), rn = new Float32Array(nr * 2 * 3), ru = new Float32Array(nr * 2 * 2), ri = [], v0 = Math.floor(j0 * SEG / 24), nl = this.P.night, rc = nl ? new Float32Array(nr * 2 * 3) : null;
    for (let r = 0; r < nr; r++) {
      const j = j0 + r, lap = Math.floor(j / n), i = j - lap * n, h = pc.hd[i], cx = pc.px[i] + lap * pc.dx - ax, cz = pc.pz[i] + lap * pc.dz - az, y = rt.elev[i], gr = rt.grade[i] || 0;
      for (let s = 0; s < 2; s++) {
        const w = r * 2 + s, o = s ? 4.42 : -4.42; rp[w * 3] = cx + Math.cos(h) * o; rp[w * 3 + 1] = y + 0.02; rp[w * 3 + 2] = cz + Math.sin(h) * o;
        const il = 1 / Math.hypot(gr, 1); rn[w * 3] = -Math.sin(h) * gr * il; rn[w * 3 + 1] = il; rn[w * 3 + 2] = Math.cos(h) * gr * il;
        ru[w * 2] = s; ru[w * 2 + 1] = j * SEG / 24 - v0;
        if (nl) { const l = this.lampLit(i, o * 0.6); rc[w * 3] = 0.75 + l * 11.5; rc[w * 3 + 1] = 0.75 + l * 8.3; rc[w * 3 + 2] = 0.85 + l * 4.4; }
      }
      if (r < nr - 1) ri.push(r * 2, r * 2 + 1, r * 2 + 2, r * 2 + 1, r * 2 + 3, r * 2 + 2);
    }
    const rg = new THREE.BufferGeometry(); rg.setAttribute('position', new THREE.BufferAttribute(rp, 3)); rg.setAttribute('normal', new THREE.BufferAttribute(rn, 3)); rg.setAttribute('uv', new THREE.BufferAttribute(ru, 2)); if (nl) rg.setAttribute('color', new THREE.BufferAttribute(rc, 3)); rg.setIndex(ri);
    const rm = new THREE.Mesh(rg, this.matR); rm.receiveShadow = true; grp.add(rm);
    grp.userData.ax = ax; grp.userData.az = az; grp.position.set(ax - this.ox, 0, az - this.oz);
    return grp;
  },

  /* --- 길가 사물 --- */
  // 모델 묶음들: 길가 사물(T3Props), 건물·명소(T3Places), 구경꾼·탈것·동물(T3Life). 없는 묶음은 건너뛴다
  libs() { if (!this._libs) { const a = this._libs = []; if (typeof T3Props !== 'undefined') a.push(T3Props); if (typeof T3Places !== 'undefined') a.push(T3Places); if (typeof T3Life !== 'undefined') a.push(T3Life); } return this._libs; },
  has(kind) { for (const L of this.libs()) { try { if (L.info(kind)) return true; } catch (e) { } } return false; },
  info(kind) {
    for (const L of this.libs()) { try { const f = L.info(kind); if (f) return f; } catch (e) { } }
    return { unit: /^(post|guard|wall|fence|barrier|bench)/.test(kind) ? 'm' : 'h', variants: 1, len: 4, shadow: true };
  },
  geo(kind, v, lod) {
    for (const L of this.libs()) { try { if (L.info(kind)) { const g = L.geo(kind, v, lod); if (g) return g; } } catch (e) { } }
    const key = '_' + kind; if (this[key]) return this[key];      // 대신 쓰는 단순한 도형
    let g; const paint = (geo, hex) => { const c = new THREE.Color(hex), a = new Float32Array(geo.attributes.position.count * 3); for (let i = 0; i < a.length; i += 3) { a[i] = c.r; a[i + 1] = c.g; a[i + 2] = c.b; } geo.setAttribute('color', new THREE.BufferAttribute(a, 3)); return geo; };
    if (/^(tree|pine)/.test(kind)) { g = paint(new THREE.ConeGeometry(0.28, 0.8, 7), /C/.test(kind) ? '#f3a9c4' : /A|B/.test(kind) ? '#d98a2b' : '#2f7d46'); g.translate(0, 0.6, 0); }
    else if (/^(post|guard|wall|fence|barrier|bench)/.test(kind)) { g = paint(new THREE.BoxGeometry(0.12, 0.9, kind === 'post' ? 0.12 : 4), '#d8dadd'); g.translate(0, 0.45, 0); }
    else { g = paint(new THREE.BoxGeometry(0.3, 1, 0.3), /^bld/.test(kind) ? '#20264a' : '#8a8f96'); g.translate(0, 0.5, 0); }
    return this[key] = g;
  },
  // 완주했을 때 색종이를 뿌린다
  party(sec) { if (!this.air || !this.airU) return; const U = this.airU; this.partyEnd = Math.max(this.partyEnd || 0, this.time + (sec || 9)); U.uParty.value = 1; U.uRain.value = 0; U.uSize.value = 0.2; U.uFall.value = 1.7; U.uWind.value.set(0.5, 0.3); this.air.geometry.setDrawRange(0, 1100); },
  // 나무·덤불·갈대는 바람에 흔들리는 재질을 쓴다(높이를 1 로 맞춘 모델이라 줄기 아래 30% 는 그대로 두고 위로 갈수록 크게)
  swayMat() {
    if (this.matSw) return this.matSw; const m = this.matSw = new THREE.MeshLambertMaterial({ vertexColors: true, side: THREE.DoubleSide }); m.extensions = { derivatives: true };
    m.onBeforeCompile = sh => { sh.uniforms.uT = this.grassU; sh.vertexShader = 'uniform float uT;\n' + sh.vertexShader.replace('#include <begin_vertex>', T3_TREE_SWAY).replace('#include <color_vertex>', T3_TREE_TINT); this.mottle(sh, [0.8, 0.85]); T3Props.leafy(sh); }; m.defines = this.q < 2 ? { T3_MOT: 1 } : {};
    return m;
  },
  // 그림자 깊이 범위: 해가 낮으면 길게(그림자 상자 안의 땅이 다 들어오게), 보정은 어느 때나 약 4 cm. 보정이 크면 바퀴 밑에서 그림자가 떨어져 자전거가 떠 보인다
  shFit() {
    const S = this.sun.shadow, oc = S.camera, sy = this.sunDir ? Math.max(0.15, this.sunDir.y) : 0.7, d = (this.shR || 46) * Math.sqrt(1 - sy * sy) / sy;
    oc.near = Math.max(5, 200 - d - 60 / sy); oc.far = 200 + d + 25; oc.updateProjectionMatrix(); S.bias = -0.044 / (oc.far - oc.near);      // 60: 그림자를 드리우는 건물 높이(m)
  },
  // 결을 읽는 셰이더를 붙인다: k = [1 m 에 되풀이되는 횟수, 세기]. 단계 2 부터는 끈다(quality)
  mottle(sh, k) {
    sh.uniforms.tT3m = { value: this.motT || (this.motT = this.mottleTex()) }; sh.uniforms.uT3m = { value: new THREE.Vector2(k[0], k[1]) };
    sh.vertexShader = 'varying vec3 vT3p;\n' + sh.vertexShader.replace('#include <project_vertex>', T3_MOT_VS);
    sh.fragmentShader = 'varying vec3 vT3p; uniform sampler2D tT3m; uniform vec2 uT3m;\n' + sh.fragmentShader.replace('#include <color_fragment>', T3_MOT_FS);
  },
  mottleTex() {      // 잎 조각·돌 알갱이로 함께 쓰는 얼룩(평균 회색 0.5, 가장자리가 이어진다)
    const S = 256, c = document.createElement('canvas'); c.width = c.height = S; const g = c.getContext('2d'), r = rng(77); g.fillStyle = '#808080'; g.fillRect(0, 0, S, S);
    for (let i = 0; i < 2600; i++) { const x = r() * S, y = r() * S, l = 4 + r() * 9, w = l * (0.35 + r() * 0.3), an = r() * 6.283, v = i % 2 ? 255 : 0; g.fillStyle = 'rgba(' + v + ',' + v + ',' + v + ',' + (0.10 + r() * 0.26) + ')';
      for (const dx of [-S, 0, S]) for (const dy of [-S, 0, S]) { if (x + dx < -l || x + dx > S + l || y + dy < -l || y + dy > S + l) continue; g.beginPath(); g.ellipse(x + dx, y + dy, l, w, an, 0, 6.3); g.fill(); } }
    const t = new THREE.CanvasTexture(c); t.wrapS = t.wrapT = THREE.RepeatWrapping; t.anisotropy = 2; return t;
  },
  rockMat() { if (this.matRk) return this.matRk; const m = this.matRk = new THREE.MeshLambertMaterial({ vertexColors: true }); m.defines = this.q < 2 ? { T3_MOT: 1 } : {}; m.onBeforeCompile = sh => this.mottle(sh, [0.55, 0.95]); m.customProgramCacheKey = () => 't3rock'; return m; },
  mat(kind) { if (kind === 'fan' && this.grassU) return this.fanMat(); if (/^(tree|pine|bush|reed)/.test(kind) && this.grassU) return this.swayMat(); if (/^(rock|tetra|wall)/.test(kind) && this.has(kind)) return this.rockMat(); for (const L of this.libs()) { try { if (L.info(kind)) { const m = L.mat(kind); if (m) return m; } } catch (e) { } } return this.matP; },
  // 숲 그림 네 칸(1024×512): 0·1 활엽수 숲, 2·3 침엽수 숲. 빨강 = 밝기(128 = 1배), 초록 = 채워진 곳
  groveTex() {
    const W = 512, H = 256, c = document.createElement('canvas'); c.width = W * 2; c.height = H * 2; const g = c.getContext('2d'), r = rng(77), col = v => 'rgb(' + Math.round(clamp(v, 0, 255)) + ',255,0)';
    g.fillStyle = 'rgb(96,0,0)'; g.fillRect(0, 0, W * 2, H * 2);
    for (let k = 0; k < 4; k++) {
      g.save(); g.beginPath(); g.rect((k % 2) * W, (1 - (k >> 1)) * H, W, H); g.clip(); g.translate((k % 2) * W, (1 - (k >> 1)) * H);      // 그림의 아래 줄이 uv 의 아래쪽(0·1번 칸)이다
      const pine = k > 1, T = [], N = pine ? 34 : 24;
      for (let q = 0; q < N; q++) { const d = (q + 0.5) / N, x = W * (0.09 + 0.82 * ((q * 0.618 + r() * 0.12) % 1)), e = 1 - Math.pow(Math.abs(x / W * 2 - 1), 2.4); T.push({ d, x, y: H * (1 - e * 0.52 * (1 - d) - 0.02), R: (pine ? 21 : 41) * (0.78 + r() * 0.44) * (0.75 + 0.25 * e), v: 0.86 + r() * 0.3 }); }      // 뒤(위)에서 앞(아래)으로
      for (const t of T) {
        if (pine) { const h = t.R * 4.6, n = 9; g.fillStyle = col(52); g.beginPath(); g.moveTo(t.x, t.y - h); g.lineTo(t.x + t.R * 0.95, t.y); g.lineTo(t.x - t.R * 0.95, t.y); g.fill();
          for (let i = n - 1; i >= 0; i--) { const f = (i + 0.7) / n, y = t.y - h + f * h * 0.93, w = t.R * f; for (let b = 0; b < 7; b++) { const u = b / 3 - 1; g.strokeStyle = col((66 + 92 * (1 - f * 0.55) - 26 * u + r() * 26) * t.v); g.lineCap = 'round'; g.lineWidth = 4.5 + f * 3; g.beginPath(); g.moveTo(t.x + u * w * 0.3, y - h * 0.03); g.lineTo(t.x + u * w * (0.9 + r() * 0.25), y + h * (0.015 + 0.03 * Math.abs(u))); g.stroke(); } } }
        else { const cy = t.y - t.R * 1.15; g.fillStyle = col(44); g.beginPath(); g.ellipse(t.x, cy + t.R * 0.35, t.R * 0.96, t.R * 1.0, 0, 0, 6.3); g.fill(); g.fillRect(t.x - t.R * 0.8, cy, t.R * 1.6, t.R * 1.3);
          for (let b = 0; b < 74; b++) { const f = b / 74, a = r() * 6.283, d = Math.sqrt(r()) * t.R, x = Math.cos(a) * d, y = (0.95 - 1.9 * f) * t.R + (r() - 0.5) * t.R * 0.5, w = Math.sqrt(Math.max(0, 1 - Math.pow(y / t.R / 1.06, 2))); g.fillStyle = col((60 + 92 * f - 24 * x / t.R + r() * 34) * t.v); g.beginPath(); g.ellipse(t.x + x * w, cy + y * 0.94, t.R * (0.13 + r() * 0.1), t.R * (0.1 + r() * 0.07), r() * 3, 0, 6.3); g.fill(); } }
      }
      const s = g.createLinearGradient(0, H * 0.5, 0, H); s.addColorStop(0, 'rgba(40,255,0,0)'); s.addColorStop(1, 'rgba(40,255,0,0.5)'); g.globalCompositeOperation = 'multiply'; g.fillStyle = s; g.fillRect(0, H * 0.5, W, H * 0.5); g.restore();
    }
    const t = new THREE.CanvasTexture(c); t.anisotropy = 2; return t;
  },
  // i 번째 칸 양옆 먼 비탈의 숲 자리: [x, z, y, 높이, 칸, 기운 정도 nx, nz, r, g, b] 를 이어 붙인 것. 달리면서 필요한 칸만 만들고 기억해 둔다
  groveAt(i) {
    const rt = this.rt, G = rt.t3.gv || (rt.t3.gv = new Array(rt.n)); if (G[i]) return G[i];
    const out = G[i] = [], K = T3_GROVE[rt.def.theme], P = this.P, pc = this.pc, n = rt.n; if (!K || P.night) return out;
    const C = this.gvC || (this.gvC = {}), cs = C[rt.def.theme] || (C[rt.def.theme] = K.c.map(h => { const c = new THREE.Color(h.slice(0, 7)); return [c.r, c.g, c.b, h.length > 7 ? 2 : 0]; })), r = rng((hashStr(rt.id) ^ Math.imul(i + 1, 40503)) >>> 0), w = { x: 0, z: 0 }, q0 = { x: 0, z: 0 }, span = Math.max(30, rt.maxE - rt.minE), snowY = rt.minE + span * 0.74;
    for (let side = -1; side <= 1; side += 2) {
      const wet = P.water && (side > 0 || P.water.both); if (wet && P.water.to > 1e6) continue;      // 바다 쪽
      for (let k = 0; k < 14; k++) {
        if (r() > 0.12) continue; const o = (wet ? P.water.to + 66 : 80) + (k + r()) * 20, om = side * o, u = r(), v = r(), t = r(), sz = r(); this.xz(i, om, w);
        if (g3noise(w.x / 95 + 3.3, w.z / 95 + 8.1) * 0.75 + v * 0.25 > 0.18 + K.d * 0.72) continue;      // 군데군데 풀밭
        let m = 1e12; for (let q = -240; q <= 240; q += 8) { let j = i + q, lx = 0, lz = 0; if (j < 0) { j += n; lx = -pc.dx; lz = -pc.dz; } else if (j >= n) { j -= n; lx = pc.dx; lz = pc.dz; } const ex = pc.px[j] + lx - w.x, ez = pc.pz[j] + lz - w.z; m = Math.min(m, ex * ex + ez * ez); }
        if (m < 4900) continue;      // 굽은 길의 다른 쪽 길가(70 m 안)에는 세우지 않는다
        const y = this.hAt(i, om), y2 = this.hAt(i, om + side * 9), g = (y2 - y) / 9; if (Math.abs(g) > 1.15 || (P.snow && y > snowY + 10) || (wet && y < this.wl + 1)) continue;
        this.xz(i, om + side * 9, q0); const c = cs[Math.floor(u * cs.length)], b = 0.86 + t * 0.28, s = 12.5 + sz * 6; out.push(w.x, w.z, Math.min(y, y2) - s * 0.10, s, c[3] + (t > 0.5 ? 1 : 0) + (v > 0.5 ? 4 : 0), -(q0.x - w.x) / 9 * g * 0.8, -(q0.z - w.z) / 9 * g * 0.8, c[0] * b, c[1] * b, c[2] * b);
      }
    }
    return out;
  },
  // 난간·돌담이 서 있는 자리인가 (풀·들꽃이 뚫고 나오지 않게). pad: 심을 것의 반폭
  isSolid(i, om, pad) { const a = this.rt.t3.solid && this.rt.t3.solid[i]; if (a) for (let q = 0; q < a.length; q += 2) if (om > a[q] - pad && om < a[q + 1] + pad) return true; return false; },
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
      const rot = f.rot === true && f.unit === 'm' && !f.len ? r() * 6.283 : f.unit === 'm' || f.rot === false ? null : r() * 6.283;
      if (rot != null && f.unit !== 'm' && /^(rock|tree|pine|bush|reed)/.test(k)) om = this.clearRoad(i, k, v, om, h, rot);
      const y = y0 != null ? y0 : Math.abs(om) <= 4.42 ? rt.elev[i] : this.hAt(i, om); this.xz(i, om, o2);
      const e = { k, x: o2.x, z: o2.z, y, s: f.unit === 'm' ? 1 : h, rot, v, lin: f.unit === 'm' && !!f.len, flip: om > 0, lods: f.lods || 1, lamp: /^lamp/.test(k) ? h : 0, lat: om, blob: /^(tree|pine)/.test(k) ? 0.42 : /^bush/.test(k) ? 0.8 : 0, glow: k === 'lampN' && has('lampN:glow'), hub: k === 'turbine' && f.hub && has('turbine:rotor') ? f.hub : null };
      const sw = /^barrier/.test(k) ? 0.3 : k === 'wall' ? 0.36 : 0; if (sw) for (const q of [(i + n - 1) % n, i]) (solid[q] || (solid[q] = [])).push(om - sw, om + sw);      // 난간·돌담이 차지한 자리(4 m 라 두 칸)
      (list[i] || (list[i] = [])).push(e); return e;
    }, solid = rt.t3.solid = new Array(n);
    const has = k => this.has(k), sea = rt.def.scene === 'causeway' && has('tetra');
    if (sea) for (let i = 0; i < n; i++) for (const side of [-1, 1]) for (const o of [7.4, 9.0, 10.6]) if (r() < 0.45) { const om = side * (o + r() * 0.9), h = 1.5 + r() * 0.5; add(i, 'tetra', om, h, 0, Math.max(this.hAt(i, om), this.wl - 0.7) - 0.35); const e = list[i][list[i].length - 1]; e.om = om; e.near = 36; e.far = o < 8 ? 260 : 130; }      // 테트라포드: 72 m 밖은 단순한 모양, 바깥 두 줄은 260 m 까지만
    for (let i = 0; i < n; i++) {
      const sp = rt.spr[i]; if (sp) for (const s of sp) {
        if (s.arch) singles.push({ i, type: s.k.slice(5), arch: true });
        else if (s.k.startsWith('sign:')) singles.push({ i, om: s.o * ROAD_W, text: s.k.slice(5) });
        else {
          let om = s.o * ROAD_W;
          if (P.water && om > 20 && P.water.to < 1e6) om += P.water.to - 18;                     // 2D 화면의 강 건너편(30 m 밖) → 이 화면의 강 건너편
          if (s.k === 'lighthouse') { add(i, 'rockB', om, 9); add(i, 'rockB', om + 5, 6); add(i, 'rockB', om - 4, 5); add(i, s.k, om, s.h, 0, this.wl + 1.6); continue; }
          if (P.water && (om > 6 || (P.water.both && om < -6)) && !/^(rock|turbine)/.test(s.k) && this.hAt(i, om) < this.wl + 0.25) continue;      // 물속에 서게 되는 것
          if (sea && s.k === 'rockB') continue; add(i, s.k, om, s.h).om = om;
        }
      }
    }
    const blk = this.extras(rt, P, add, singles, r);
    for (let i = 0; i < n; i++) if (solid[i] && list[i]) list[i] = list[i].filter(e => /^(fence|guard)/.test(e.k) ? !solid[i].some(o => o * e.lat > 0) : !/^(reed|bush|rock)/.test(e.k) || !this.isSolid(i, e.lat, 0.3 * e.s));      // 난간에 걸친 갈대·덤불, 난간 뒤 구경꾼 자리를 지나는 울타리
    for (const [i, a] of blk) if (list[i]) list[i] = list[i].filter(e => { if (e.om === undefined || !/^(tree|pine|bush|rockB)/.test(e.k)) return true; for (let q = 0; q < a.length; q += 2) if (e.om > a[q] && e.om < a[q + 1]) return false; return true; });      // 건물 자리에 먼저 서 있던 나무는 뺀다
    for (let i = 0; i < n; i++) {
      if (!P.trees) continue; const bl = blk.get(i);
      for (let side = -1; side <= 1; side += 2) {      // 길섶의 풀포기·작은 돌 (가까운 곳을 덜 휑하게)
        if (r() > 0.62) continue;
        const om = side * (4.75 + r() * r() * 17), y = this.hAt(i, om); if (P.water && (side > 0 || P.water.both) && y < this.wl + 0.2 || this.isSolid(i, om, 0.25)) continue;
        let k = P.tuft[Math.floor(r() * P.tuft.length)]; if (P.snow && k === 'bush' && this.hAt(i, om) > rt.minE + span * 0.5) k = 'rock'; add(i, k, om, /^rock/.test(k) ? 0.25 + r() * 0.4 : 0.28 + r() * 0.5); const t = list[i][list[i].length - 1]; t.tuft = 1; t.y -= 0.03;
      }
      for (let side = -1; side <= 1; side += 2) {
        if (P.water && P.water.to > 1e6 && (side > 0 || P.water.both)) continue;      // 바다 쪽
        let cnt = P.dens;
        while (cnt > 0) {
          if (r() < cnt) {
            const o = (P.water && side > 0 ? P.water.to + 22 : 24) + r() * r() * 300, om = side * o, y = this.hAt(i, om), y2 = this.hAt(i, om + 6);
            let free = true; if (bl) for (let q = 0; q < bl.length; q += 2) if (om > bl[q] && om < bl[q + 1]) free = false;      // 건물 자리
            if (free && Math.abs(y2 - y) < 7.5 && !(P.snow && y > snowY + 20) && !(P.water && side > 0 && y < this.wl + 0.6)) {
              let k = P.trees[Math.floor(r() * P.trees.length)]; if (P.snow) k = y + (g3hash(i, Math.round(om * 7)) - 0.5) * span * 0.3 > snowY - span * 0.2 ? 'pineS' : 'pine';
              add(i, k, om, k === 'bushA' ? 1.5 + r() * 1.5 : 7 + r() * 7);
            }
          }
          cnt -= 1;
        }
      }
    }
    this.walkLanes(rt, P, list, singles); this.shipTracks(rt, P, list, add, r);
    rt.t3.props = list; rt.t3.singles = singles;
  },
  // 풍경에 생기를 더하는 것들: 마을·명소(T3Places), 구경꾼·깃발·탈것·동물·배(T3Life). 모델 묶음이 없으면 아무것도 놓지 않는다.
  // 돌려주는 값: 칸 → 건물이 차지한 옆 범위 [부터, 까지, …] (나무가 건물에 박히지 않게)
  extras(rt, P, add, singles, r) {
    const n = rt.n, theme = rt.def.theme, id = rt.id, wl = this.wl, sd = this.seed, blk = new Map(), has = k => this.has(k), W = i => ((i % n) + n) % n;
    rt.t3.flocks = []; if (!has('fan') && !has('hanok')) return blk;
    const span = Math.max(30, rt.maxE - rt.minE), dry = (i, om) => !(P.water && (om > 0 || P.water.both) && this.hAt(i, om) < wl + 0.5);
    const ground = (i, om, w, d) => { let lo = 1e9, hi = -1e9; const k = Math.max(1, Math.round(d / 2 / SEG)); for (const a of [i - k, i, i + k]) for (const b of [om - w / 2, om, om + w / 2]) { const y = this.hAt(W(a), b); if (y < lo) lo = y; if (y > hi) hi = y; } return { lo, hi }; };
    const block = (i, om, w, d) => { const k = Math.ceil(d / 2 / SEG) + 2; for (let j = i - k; j <= i + k; j++) { const q = W(j); let a = blk.get(q); if (!a) blk.set(q, a = []); a.push(om - w / 2 - 4, om + w / 2 + 4); } };
    const put = (i, k, om, y0, set) => { if (!has(k)) return null; const e = add(W(i), k, om, 1, 0, y0); if (set) Object.assign(e, set); return e; };
    // 건물 하나: 땅이 너무 기울지 않은 곳에만, 낮은 쪽 땅에 맞춰 앉힌다(뜨지 않게). 못 놓으면 null
    const house = (i, k, om, tol, set) => {
      if (!has(k)) return null; const f = this.info(k), sz = f.size || [8, 6, 8], g = ground(i, om, sz[0], sz[2]);
      if (g.hi - g.lo > (tol || 1.6) || !dry(i, om) || (P.water && (om > 0 || P.water.both) && g.lo < wl + 0.4)) return null;
      block(i, om, sz[0], sz[2]); return put(i, k, om, g.lo + 0.15, set);
    };
    const zone = (i, sc, off, lim) => g3noise(i * SEG / sc + sd * 1.3, off) > lim;
    const pick = a => a[Math.floor(r() * a.length)];
    // --- 마을 ---
    const VIL = { river: ['farmhouse', 'farmhouse', 'hanok', 'greenhouse', 'barn'], hills: ['farmhouse', 'hanok', 'barn', 'greenhouse', 'farmhouse', 'hanok'], alpine: ['chalet'], blossom: ['hanok', 'hanok', 'farmhouse'], forest: ['hanok'], coast: ['jejuhouse', 'jejuhouse', 'jejuhouse', 'greenhouse'] }[id === 'hangang' ? '' : theme];
    if (VIL) { const last = { '-1': -99, '1': -99 }; let church = 0;
      for (let i = 20; i < n - 10; i++) { if (!zone(i, 380, 5.5, theme === 'forest' ? 0.66 : 0.56)) continue;
        for (let side = -1; side <= 1; side += 2) { if (i - last[side] < 9 || r() > 0.16 || (P.water && P.water.to > 1e6 && (side > 0 || P.water.both))) continue;
          const far = P.water && side > 0, om = side * ((far ? P.water.to + 40 : 24) + r() * (far ? 90 : 62)); if (P.snow && (this.hAt(i, om) - rt.minE) / span > 0.55) continue;
          let k = pick(VIL); if (!church && r() < 0.06 && has('church') && theme !== 'coast') { k = 'church'; church = 1; }
          const e = house(i, k, om, k === 'greenhouse' ? 1.1 : 1.8); if (!e) continue; last[side] = i;
          if (r() < 0.4 && Math.abs(om) > 34) put(i + 3, pick(['car', 'truck', 'car']), om - side * 9, null, { rot: r() * 6.283 });
          if ((k === 'barn' || k === 'greenhouse') && has('haybale')) for (let q = 0, m = 2 + Math.floor(r() * 4); q < m; q++) put(i + 4 + q, 'haybale', om + (r() - 0.5) * 14, null, { rot: r() * 6.283 });
        } } }
    // --- 강 건너·강변의 아파트 단지와 빌딩 (한강), 강변 순환은 건너편에 한 단지 ---
    if (theme === 'river' && has('apt')) { const city = id === 'hangang';
      for (let i = 30; i < n - 40; i += 28) { for (const side of city ? [1, -1] : [1]) { if (!zone(i, 520, side * 9.1, city ? 0.42 : 0.6)) continue;
        const off = side > 0 ? P.water.to + 75 : -150, tower = city && has('office') && zone(i, 900, 2.2 + side, 0.62), k = tower ? 'office' : 'apt', v = Math.floor(g3hash(Math.floor(i / 140), side + 3) * 3);
        if (tower) { if (r() < 0.8) { const lone = r() < 0.22; house(i + Math.floor(r() * 8), lone ? 'apt' : k, off + side * r() * 46, 14, { v: Math.floor(r() * 3), far1: 1, sy: lone ? 1 : 0.62 + r() * r() * 0.75 }); } if (r() < 0.6) house(i + 14, k, off + side * (95 + r() * 60), 14, { v: Math.floor(r() * 3), far1: 1, sy: 0.75 + r() * 0.6 }); }      // 빌딩숲: 높이·간격·모양이 제각각이고 뒷줄이 겹친다
        else for (let row = 0; row < 2; row++) house(i + row * 9, k, off + side * row * (70 + r() * 20) + (r() - 0.5) * 14, 14, { v, far1: 1 }); } } }
    // --- 송전탑 ---
    if (has('pylon') && (id === 'river' || theme === 'hills')) for (let i = 180; i < n - 100; i += 330 + Math.floor(r() * 80)) for (const side of [-1, 1]) { const om = side * (70 + r() * 60); if (dry(i, om)) house(i, 'pylon', om, 9); }
    // --- 명소 ---
    let top = 0; for (let i = 1; i < n; i++) if (rt.elev[i] > rt.elev[top]) top = i;
    if (id === 'namsan') { const side = this.hAt(top, -150) > this.hAt(top, 150) ? -1 : 1, om = side * 150, e = put(top + 30, 'ntower', om, this.hAt(W(top + 30), om) - 1.5); if (e) block(W(top + 30), om, 30, 30); }
    if (id === 'bugak') { for (const side of [1, -1]) if (house(top + 14, 'pavilion', side * 24, 3.2)) { block(W(top + 14), side * 16, 30, 70); break; } }      // 팔각정: 둘레의 나무를 비워 길에서 보이게
    if (theme === 'coast') { if (!P.water.both) { put(8, 'dolhareubang', -5.9); put(8, 'dolhareubang', 5.9); for (let i = 700; i < n - 50; i += 900) put(i, 'dolhareubang', -6.1); }
      for (const f of [0.3, 0.72]) { const i = Math.floor(n * f); put(i, 'lighthouse2', 30, wl - 0.4); } }
    if (theme === 'alpine' && has('cablecar')) house(Math.floor(n * 0.3), 'cablecar', -60, 12);
    if (id === 'hangang' && has('bridge')) { const f = this.info('bridge'), len = (f.size || [22, 20, 60])[2];      // 다리: 자전거길이 교각 사이로 그 아래를 지난다. 60 m 조각을 강 건너까지 잇는다
      for (let i0 = 620; i0 < n - 300; i0 += 1500) { let i = i0; for (let q = i0 - 200; q < i0 + 200; q += 5) if (rt.elev[W(q)] < rt.elev[i]) i = W(q);      // 길이 낮은 곳을 고른다(상판에 닿지 않게)
        if (rt.elev[i] - wl > 4.5) continue; const v = Math.floor(r() * (f.variants || 1)); for (let q = -1; q < 4; q++) put(i, 'bridge', q * len, wl + 0.2, { yaw: Math.PI / 2, v, flip: false }); } }
    // --- 아치 둘레: 울타리·구경꾼·깃발·천막 ---
    const flatNear = (i, om) => Math.abs(this.hAt(i, om) - rt.elev[i]) < 1.3 && dry(i, om), bars = ['barrierR', 'barrierW', 'barrierB'], nCloth = has('flag:cloth') ? (this.info('flag:cloth').variants || 1) : 0;
    if ((theme === 'forest' || theme === 'blossom') && has('gate')) for (const f of [0.2, 0.66]) { const i = Math.floor(n * f); for (const side of [-1, 1]) if (flatNear(i, side * 10)) { put(i, 'gate', side * 10); break; } }
    const fv = [0, 4]; const fan = (i, om, k) => { if (!flatNear(W(i), om)) return; put(i, 'fan', om, null, { v: fv[om > 0 ? 1 : 0]++ * 3 % 8 + (r() < 0.5 ? 8 : 0), near: 15, anim: 'bob', ph: r() * 6.283, amp: k * (0.4 + r() * 0.6) }); };
    for (const s of singles) { if (!s.arch || !has('fan')) continue; const T = { finish: [40, 14, 3], kom: [70, 8, 2], sprint: [24, 8, 2] }[s.type]; if (!T) continue;
      for (let d = -T[0]; d <= T[1]; d++) { const i = W(s.i + d), close = d > -16;
        for (const side of [-1, 1]) {
          if (theme !== 'night' && (s.type !== 'kom' || d > -12) && d % 2 === 0 && flatNear(i, side * 4.8)) put(i, bars[((d >> 1) % 3 + 3) % 3], side * 4.8);
          const cnt = close ? T[2] : s.type === 'kom' ? (r() < 0.5 ? 1 : 0) : 1 + (r() < 0.4 ? 1 : 0);
          for (let q = 0; q < cnt; q++) fan(i, side * (5.45 + r() * (close ? 2.4 : 1.2)), close ? 1 : 0.6);
          const m6 = ((d % 6) + 6) % 6;
          if (m6 === 0 && flatNear(i, side * 8.6)) put(i, 'flag', side * 8.6, null, nCloth ? { cloth: Math.floor(r() * nCloth), ph: r() * 6.283, rot: null, yaw: Math.PI / 2 } : null);      // 천이 길에서 넓게 보이도록 옆으로 편다
          if (m6 === 3 && close && s.type !== 'kom' && flatNear(i, side * 8.6)) put(i, 'bunting', side * 8.6);
          if (m6 === 2 && close && flatNear(i, side * 8.2)) put(i, 'banner', side * 8.2);      // 구경꾼 뒤에 세운다
        } }
      if (s.type === 'finish' && theme !== 'night') { for (const side of [-1, 1]) { if (flatNear(W(s.i + 9), side * 12)) put(s.i + 9, 'tent', side * 12); if (flatNear(W(s.i + 13), side * 17)) put(s.i + 13, pick(['car', 'car', 'truck']), side * 17); }
        if (flatNear(W(s.i + 16), -11)) put(s.i + 16, 'stage', -11); if (flatNear(W(s.i + 6), 9.4)) { put(s.i + 6, 'motorbike', 9.4); put(s.i + 4, 'cone', 9.0); put(s.i + 8, 'cone', 9.0); } }
    }
    // --- 길가 여기저기: 응원하는 사람 몇, 도시의 정류장·자판기, 들판의 소·말·건초, 물 위의 배와 새 ---
    if (has('fan')) for (let i = 30; i < n - 30; i++) if (r() < 0.012) { const side = r() < 0.5 ? -1 : 1, m = 1 + Math.floor(r() * 3); for (let q = 0; q < m; q++) fan(i, side * (5.4 + r() * 1.2), 0.7); }
    if (theme === 'night') for (const side of [-1, 1]) for (const [om0, om1, st, h0, h1, q] of [[25, 30, 8, 18, 30, 0.85], [44, 54, 11, 28, 46, 0.9], [74, 96, 14, 36, 64, 0.9]]) for (let i = Math.floor(r() * st); i < n - 4; i += st) { if (r() > q) continue; add(i, 'bld' + Math.floor(r() * 6), side * (om0 + r() * (om1 - om0)), h0 + r() * (h1 - h0)); }      // 뒷줄 건물: 길가 건물 사이로 빈 땅이 아니라 도시가 보이게
    if (theme === 'night') for (let i = 12; i < n - 8; i++) { if (r() > 0.05) continue; const side = r() < 0.5 ? -1 : 1, k = pick(['busstop', 'vending', 'mailbox', 'bikerack', 'car', 'car', 'bus', 'bench']); put(i, k, side * (k === 'bus' || k === 'car' ? 7.6 : 6.4)); }
    const HERD = { hills: 'cow', coast: 'horse', alpine: 'sheep' }[theme];
    if (HERD && has(HERD)) for (let i = 40; i < n - 20; i++) { if (!zone(i, 300, 17.3, 0.6) || r() > 0.13) continue; const side = r() < 0.5 ? -1 : 1, om = side * (16 + r() * 55); if (P.water && P.water.to > 1e6 && (side > 0 || P.water.both)) continue;
      const g = ground(i, om, 4, 4); if (g.hi - g.lo > 1.4 || !dry(i, om) || (P.snow && (g.lo - rt.minE) / span > 0.5)) continue; put(i, HERD, om, null, { rot: r() * 6.283, near: 28 }); }
    if (has('haybale') && (theme === 'hills' || id === 'river')) for (let i = 40; i < n - 20; i++) { if (!zone(i, 240, 31.7, 0.63) || r() > 0.1) continue; const om = (r() < 0.5 ? -1 : 1) * (14 + r() * 40), g = ground(i, om, 3, 3); if (g.hi - g.lo < 1 && dry(i, om)) put(i, 'haybale', om, null, { rot: r() * 6.283 }); }
    const shipC = rt.t3.shipC = []; let nb = 0;
    if (P.water) for (let i = 30; i < n - 20; i += 40 + Math.floor(r() * 70)) { const sea = P.water.to > 1e6, om = sea ? 45 + r() * r() * 380 : 28 + r() * (P.water.to - 44), k = sea ? pick(['boat', 'boat', 'sailboat']) : id === 'hangang' ? pick(['duckboat', 'sailboat', 'duckboat', 'boat']) : pick(['sailboat', 'boat', 'duckboat']);
      const bo = P.water.both && r() < 0.5 ? -om : om; if (this.hAt(i, bo) < wl - 0.8) { const set = { rot: r() * 6.283, anim: 'sway', ph: r() * 6.283 }; if (has(k) && nb++ % 3 === 1) { const f = this.info(k); r(); if ((f.rot === true && f.unit === 'm' && !f.len) || !(f.unit === 'm' || f.rot === false)) r(); shipC.push({ i, k, om: bo, set }); } else put(i, k, bo, wl, set); } }      // 셋에 하나는 물 위를 오가는 배(shipTracks 가 뱃길을 잡는다). 난수는 add() 가 쓰는 만큼 똑같이 써서, 뒤에 놓이는 사물이 예전과 같게 한다
    if (P.water && has('heron')) for (let i = 30; i < n - 20; i++) { if (r() > 0.02) continue; for (let om = 6; om < 34; om += 1.5) if (this.hAt(i, om) < wl - 0.08) { put(i, 'heron', om, wl - 0.14, { rot: r() * 6.283 }); break; } }
    if (theme === 'hills' && has('hotair')) for (const f of [0.14, 0.45, 0.8]) { const i = Math.floor(n * f), om = (r() < 0.5 ? -1 : 1) * (60 + r() * 110); put(i, 'hotair', om, Math.max(rt.elev[i], this.hAt(i, om)) + 50 + r() * 45, { rot: r() * 6.283, s: 1.5, anim: 'sway', ph: r() * 6.283 }); }      // 열기구: 300 m 쯤 앞에서부터 하늘에 보이게
    if (id === 'hangang' || id === 'river') for (let i = 60; i < n - 40; i += 90 + Math.floor(r() * 160)) { const om = -(9 + r() * 8); if (flatNear(i, om)) { put(i, 'picnic', om, null, { rot: r() * 6.283 }); if (r() < 0.5) put(i + 2, 'kite', om - 6, this.hAt(W(i + 2), om - 6) + 9 + r() * 8, { rot: r() * 6.283 }); } }
    if (theme === 'hills' && has('scarecrow')) for (let i = 120; i < n - 40; i += 300 + Math.floor(r() * 300)) { const om = (r() < 0.5 ? -1 : 1) * (12 + r() * 14); if (flatNear(i, om)) put(i, 'scarecrow', om); }
    if (theme === 'alpine' && has('paraglider')) for (const f of [0.22, 0.5, 0.78]) { const i = Math.floor(n * f), om = (r() < 0.5 ? -1 : 1) * (40 + r() * 80); put(i, 'paraglider', om, Math.max(rt.elev[i], this.hAt(i, om)) + 32 + r() * 35, { rot: r() * 6.283, s: 1.3 }); }
    // 새 떼: 몇 곳에 자리 잡고 맴돈다. 물가는 낮게 나는 갈매기·백로, 그 밖은 높이 도는 새 두어 마리
    const flocks = rt.t3.flocks = [];
    if (has('bird') && theme !== 'night') for (let i = 90; i < n - 60; i += (P.water ? 230 : 420) + Math.floor(r() * 200)) { const om = P.water ? 22 + r() * 26 : (r() < 0.5 ? -1 : 1) * (20 + r() * 60), c = { x: 0, z: 0 }; this.xz(i, om, c);
      flocks.push({ i, x: c.x, z: c.z, y: P.water ? wl + 7 + r() * 6 : Math.max(rt.elev[i], this.hAt(i, om)) + 28 + r() * 25, v: P.water ? (theme === 'coast' ? 0 : r() < 0.6 ? 1 : 0) : 0, n: P.water ? 4 + Math.floor(r() * 4) : 2 + Math.floor(r() * 2), R: P.water ? 13 + r() * 10 : 30 + r() * 20, ph: r() * 6.283, dir: r() < 0.5 ? -1 : 1 }); }
    return blk;
  },
  // 새 떼를 날린다: 몸통과 두 날개를 따로 그린다(날개는 어깨에서 위아래로)
  birds(camSeg, meZ, dt) {
    const fl = this.rt.t3.flocks; if (!fl || !fl.length) return; const pc = this.pc, n = pc.n, t = this.time, M = this.m4, Q = this.q4, E = this.e3, P1 = this.v1, S1 = this.v2, M2 = this.m5 || (this.m5 = new THREE.Matrix4()), M3 = this.m6 || (this.m6 = new THREE.Matrix4());
    const bk = this._bk || (this._bk = [0, 1].map(v => ({ b: this.bucket('bird', v, 0), l: this.bucket('bird:wingL', v, 0), r: this.bucket('bird:wingR', v, 0), pl: this.info('bird:wingL').pivot || [-0.06, 0.04, 0], pr: this.info('bird:wingR').pivot || [0.06, 0.04, 0] })));
    for (const k of bk) k.b.n = k.l.n = k.r.n = 0;
    if (this.q < 2) for (const f of fl) {
      let j = f.i + Math.floor(camSeg / n) * n; if (j < camSeg - 60) j += n; if (j > camSeg + 260) continue;
      const lap = Math.floor(j / n), cx = f.x + lap * pc.dx - this.ox, cz = f.z + lap * pc.dz - this.oz, k = bk[f.v] || bk[0], sc = 1.5;
      for (let q = 0; q < f.n; q++) {
        const ph = f.ph + q * 2.4, w = (0.42 - (q % 3) * 0.07) * f.dir * (13 / f.R + 0.35), a = t * w + ph, R = f.R * (0.65 + 0.5 * ((q * 0.37) % 1)), x = cx + Math.cos(a) * R, z = cz + Math.sin(a) * R, y = f.y + Math.sin(t * 0.5 + ph) * 2.2 + q * 0.8;
        const vx = -Math.sin(a) * f.dir, vz = Math.cos(a) * f.dir, glide = Math.sin(t * 0.33 + ph * 1.7) > 0.55, fa = glide ? 0.12 : 0.6 * Math.sin(t * 8.5 + ph * 3);
        E.set(0, Math.atan2(-vx, -vz), -0.35 * f.dir, 'YXZ'); Q.setFromEuler(E); M.compose(P1.set(x, y, z), Q, S1.set(sc, sc, sc)); if (k.b.n >= k.b.cap) break;
        M.toArray(k.b.a, k.b.n++ * 16);
        M3.makeRotationZ(-fa); M3.setPosition(k.pl[0], k.pl[1], k.pl[2]); M2.multiplyMatrices(M, M3).toArray(k.l.a, k.l.n++ * 16);
        M3.makeRotationZ(fa); M3.setPosition(k.pr[0], k.pr[1], k.pr[2]); M2.multiplyMatrices(M, M3).toArray(k.r.a, k.r.n++ * 16);
      }
    }
    if (this.q < 2 && this.lv && meZ != null && !this.liveOff) {      // 가끔 한두 마리가 길 앞을 낮게 가로질러 날아간다
      const S = this.lv, X = S.xb;
      if (!X) { if ((S.xt -= dt) <= 0) { S.xt = 20 + Math.random() * 28; let live = 0; for (const c of S.cars) if (c.on) live++; if (live < 2) S.xb = { z: meZ + 38 + Math.random() * 24, s: -1, dir: Math.random() < 0.5 ? -1 : 1, y: 3.2 + Math.random() * 2.8, n: 1 + Math.floor(Math.random() * 3), ph: Math.random() * 6.283 }; } }      // (차가 두 대 다닐 때는 쉰다: 그리기 호출을 아끼려고)
      else { X.s += dt * 9 / 55; X.z += dt * 5;      // 옆으로 초속 9 m, 앞으로 초속 5 m
        if (X.s > 1 || X.z < meZ - 9) S.xb = null;
        else { const p = this.at(X.z, this.pt), ch = Math.cos(p.h), sh = Math.sin(p.h), k = bk[1].b.n > bk[0].b.n ? bk[1] : bk[0], yaw = Math.atan2(-(9 * X.dir * ch + 5 * sh), -(9 * X.dir * sh - 5 * ch)), sc = 1.5;
          for (let q = 0; q < X.n && k.b.n < k.b.cap; q++) { const lat = X.dir * (X.s * 55 - q * 2.6), fw = -q * 1.7, fa = 0.6 * Math.sin(t * 9 + X.ph + q * 1.9);
            E.set(0, yaw, 0, 'YXZ'); Q.setFromEuler(E); M.compose(P1.set(p.x + ch * lat + sh * fw - this.ox, p.y + X.y + Math.sin((X.s + 1) * 1.5708) * 1.6 + q * 0.5, p.z + sh * lat - ch * fw - this.oz), Q, S1.set(sc, sc, sc));
            M.toArray(k.b.a, k.b.n++ * 16);
            M3.makeRotationZ(-fa); M3.setPosition(k.pl[0], k.pl[1], k.pl[2]); M2.multiplyMatrices(M, M3).toArray(k.l.a, k.l.n++ * 16);
            M3.makeRotationZ(fa); M3.setPosition(k.pr[0], k.pr[1], k.pr[2]); M2.multiplyMatrices(M, M3).toArray(k.r.a, k.r.n++ * 16); } } }
    }
    for (const k of bk) for (const b of [k.b, k.l, k.r]) { b.mesh.count = b.n; b.mesh.instanceMatrix.needsUpdate = true; }
  },
  bucket(kind, v, lod, tag) {      // tag 를 주면 fill() 이 건드리지 않는 따로 된 통(움직이는 배): 프레임마다 채운다
    const key = kind + '|' + v + '|' + lod + (tag ? '|' + tag : ''); let b = this.buckets.get(key);
    if (!b) {
      const cap = tag ? 6 : kind === 'turbine:rotor' ? 24 : lod ? 4096 : 640, m = new THREE.InstancedMesh(this.geo(kind, v, lod), this.mat(kind), cap), sh = !tag && !lod && this.info(kind).shadow !== false && !/:/.test(kind) && !/^(fan|flag|banner|bunting|cone|heron|kite|bird|mailbox)/.test(kind);      // 구경꾼·깃발 같은 잔것은 그림자를 드리우지 않는다(그리기 호출을 아낀다)
      m.frustumCulled = false; m.castShadow = sh; m.receiveShadow = sh; m.count = 0; this.propG.add(m); const lf = sh && T3Props.hasLeaf(kind);
      b = { mesh: m, n: 0, ns: lf ? 0 : -1, cap, a: m.instanceMatrix.array, dyn: !!tag }; this.buckets.set(key, b); if (tag) (this.dynB || (this.dynB = [])).push(b);
      if (lf) { const q = b; m.customDepthMaterial = T3Props.leafDepth(); m.onBeforeShadow = () => { m.count = q.ns; }; m.onAfterShadow = () => { m.count = q.n; }; }      // 나무는 그림자 상자 안의 것(앞쪽 ns 개)만 그림자 지도에 그린다
    }
    return b;
  },
  // 바위·덤불·낮은 가지가 길을 덮지 않게: 길바닥에서 2.3 m 아래 부분이 갓길(4.42 m) 밖에 오도록 바깥으로 민다. 큰 바위는 난간(5.2 m) 밖까지
  clearRoad(i, k, v, om, h, rot) {
    const g = this.geo(k, v, 0), a = g.attributes.position.array, bb = g.boundingBox || (g.computeBoundingBox(), g.boundingBox), sg = om < 0 ? -1 : 1, want = /^rock/.test(k) && h > 0.7 ? 5.5 : 4.6;
    if (Math.abs(om) - Math.hypot(Math.max(bb.max.x, -bb.min.x), Math.max(bb.max.z, -bb.min.z)) * h > want) return om;      // 어느 쪽으로 돌려도 안 닿는다
    const p = this.xz(i, 0, {}), q = this.xz(i, 1, {}), c = Math.cos(rot), s = Math.sin(rot), rx = (q.x - p.x) * sg, rz = (q.z - p.z) * sg, kx = (c * rx - s * rz) * h, kz = (s * rx + c * rz) * h;
    for (let t = 0; t < 4; t++) {      // 옮긴 자리의 땅 높이가 다르면 닿는 부분도 달라진다 → 더 안 옮겨질 때까지
      const top = (2.3 + Math.max(0, this.rt.elev[i] - this.hAt(i, om))) / h; let m = 0;
      for (let n = 0; n < a.length; n += 3) if (a[n + 1] < top) { const d = a[n] * kx + a[n + 2] * kz; if (d < m) m = d; }
      if (Math.abs(om) >= want - m) break; om = sg * (want - m + 0.02);
    }
    return om;
  },
  // 보이는 범위(뒤 100 m ~ 앞 900 m)의 사물을 인스턴스 버퍼에 다시 채운다. 가까운 것은 자세한 모델(그림자), 먼 것은 단순한 모델
  fill(camSeg) {
    const rt = this.rt, pc = this.pc, n = pc.n, props = rt.t3.props, j0 = camSeg - T3_BACK * T3_CH, j1 = camSeg + T3_AHEAD * T3_CH, nearSeg = (T3_NEAR - (this.q + (this.mobile ? 1 : 0)) * 20) / SEG;
    for (const b of this.buckets.values()) if (!b.dyn) { b.n = 0; if (b.ns > 0) b.ns = 0; }
    // 그림자 상자(해가 보는 화면)의 가운데와 가로·세로 방향: 라이더 22 m 앞 ± shR, 다음에 다시 채울 때까지 움직일 10 m 여유
    const S0 = this.sunDir, sl0 = Math.hypot(S0.x, S0.z) || 1, rX = S0.z / sl0, rZ = -S0.x / sl0, uX = S0.y * rZ, uY = S0.z * rX - S0.x * rZ, uZ = -S0.y * rX, c0 = this.at(camSeg * SEG + 28, { x: 0, y: 0, z: 0, h: 0, g: 0 }), lim = (this.shR || 46) + 12, scx = c0.x - this.ox, scz = c0.z - this.oz, scy = c0.y;
    const night = !!this.P.night, rotors = this.rotors, anims = this.anims || (this.anims = []); let ng = 0; rotors.length = 0; anims.length = 0;
    const BM = this.blobM, ba = BM.instanceMatrix.array, shOn = this.rd.shadowMap.enabled, sd = this.sunDir, sl = Math.min(1.6, Math.hypot(sd.x, sd.z) / Math.max(0.25, sd.y)); let bn = 0;      // 땅 그림자는 해 반대쪽으로 조금 밀린다
    for (let j = j0; j < j1; j++) {
      const lap = Math.floor(j / n), i = j - lap * n, L = props[i]; if (!L) continue;
      const ddx = lap * pc.dx - this.ox, ddz = lap * pc.dz - this.oz, lod = (j - camSeg) > nearSeg || (j - camSeg) < -20 ? 1 : 0, h = pc.hd[i], gr = rt.grade[i];
      for (const p of L) {
        if (p.tuft && (j - camSeg > 110 || this.q > 1)) continue;      // 풀포기는 220 m 안쪽만
        if (p.far && j - camSeg > p.far * (this.q || this.mobile ? 0.6 : 1)) continue;
        const dj = j - camSeg, ld = Math.min(p.near ? (dj > (p.k === 'fan' && (this.q || this.mobile) ? 9 : p.near) || dj < -5 ? 1 : 0) : p.tuft && dj > 30 ? 1 : lod, p.lods - 1), b = this.bucket(p.k, ld ? (p.lin || p.far1 ? p.v : p.near ? p.v % (p.k === 'fan' ? 8 : 4) : 0) : p.near && (this.q || this.mobile) ? p.v % 8 : p.v, ld); if (b.n >= b.cap) continue;      // 먼 것은 모양을 하나로 (그리기 호출을 줄인다)
        const a = b.a, w = b.n++ * 16, th = (p.rot == null ? -h + (p.flip ? Math.PI : 0) : p.rot) + (p.yaw || 0), c = Math.cos(th) * p.s, s = Math.sin(th) * p.s, X = p.x + ddx, Z = p.z + ddz;
        a[w] = c; a[w + 1] = 0; a[w + 2] = -s; a[w + 3] = 0; a[w + 4] = 0; a[w + 5] = p.sy ? p.s * p.sy : p.s; a[w + 6] = 0; a[w + 7] = 0;
        a[w + 8] = s; a[w + 9] = p.lin ? -Math.cos(th + h) * gr * p.s : 0; a[w + 10] = c; a[w + 11] = 0; a[w + 12] = X; a[w + 13] = p.y; a[w + 14] = Z; a[w + 15] = 1;      // 난간·담은 길의 기울기를 따라 눕힌다
        if (b.ns >= 0) { const qx = X - scx, qy = p.y + p.s * 0.5 - scy, qz = Z - scz, m = lim + p.s * 0.75;
          if (Math.abs(qx * rX + qz * rZ) < m && Math.abs(qx * uX + qy * uY + qz * uZ) < m) { const v = b.ns++ * 16; if (v !== w) for (let t = 0; t < 16; t++) { const e = a[v + t]; a[v + t] = a[w + t]; a[w + t] = e; } } }
        if (p.blob && !night && bn < 1600 && dj < 230 && (!shOn || dj > 34 || dj < -12)) { const u = bn++ * 16, d = p.blob * p.s * 2, off = p.s * 0.22 * sl; ba.fill(0, u, u + 16); ba[u] = ba[u + 10] = d * (1 + sl * 0.2); ba[u + 5] = 1; ba[u + 12] = X - sd.x * off; ba[u + 13] = p.y + 0.12; ba[u + 14] = Z - sd.z * off; ba[u + 15] = 1; }
        if (p.anim && dj < 75 && dj > -6 && anims.length < 500) anims.push({ t: p.anim, b, w, y: p.y, th, s: p.s, ph: p.ph || 0, amp: p.amp == null ? 1 : p.amp });
        if (p.cloth != null) {      // 깃발 천: 깃대 꼭대기에 달고, 가까우면 바람에 흔든다
          const cb = this.bucket('flag:cloth', p.cloth, 0); if (cb.n < cb.cap) { const u = cb.n++ * 16, pv = this.flagPiv || (this.flagPiv = this.info('flag').pivot || [0, 4.8, 0]), ca = cb.a;
            ca.set(a.subarray(w, w + 16), u); ca[u + 12] = X + c * pv[0] + s * pv[2]; ca[u + 13] = p.y + pv[1]; ca[u + 14] = Z - s * pv[0] + c * pv[2];
            if (dj < 90 && dj > -6) anims.push({ t: 'wave', b: cb, w: u, th, s: 1, ph: p.ph || 0, amp: 1 }); } }
        if (p.glow && night) { const g = this.bucket('lampN:glow', 0, 0); if (g.n < g.cap) g.a.set(a.subarray(w, w + 16), g.n++ * 16); }
        if (p.hub && j - camSeg < 400 && rotors.length < 24) rotors.push({ x: X + (c * p.hub[0] + s * p.hub[2]), y: p.y + p.hub[1] * p.s, z: Z + (-s * p.hub[0] + c * p.hub[2]), th, s: p.s, ph: (p.x * 0.37) % 6.283 });
        if (p.lamp && night && ng < this.nGlow && j - camSeg < 260) {      // 등갓(길 쪽으로 높이의 0.2배)에 빛무리, 길바닥에 빛 웅덩이
          const cx = pc.px[i], cz = pc.pz[i], dx = cx - p.x, dz = cz - p.z, gp = this.glow.geometry.attributes.position.array, pa = this.pool.instanceMatrix.array, u = ng * 16;
          gp[ng * 3] = X + c * 0.2; gp[ng * 3 + 1] = p.y + p.lamp * 0.95; gp[ng * 3 + 2] = Z - s * 0.2;
          pa.fill(0, u, u + 16); pa[u] = 17; pa[u + 5] = 1; pa[u + 10] = 17; pa[u + 15] = 1; pa[u + 12] = p.x + dx * 0.62 + ddx; pa[u + 13] = rt.elev[i] + 0.018; pa[u + 1] = 17 * gr * Math.sin(h); pa[u + 9] = -17 * gr * Math.cos(h); pa[u + 14] = p.z + dz * 0.62 + ddz; ng++;
        }
      }
    }
    { const M = this.groveM, a = M.instanceMatrix.array, cl = M.instanceColor.array, half = this.q > 1; let g = 0;      // 먼 비탈의 숲 (단계 2·3 은 하나 걸러 하나)
      for (let j = camSeg - 16; j < j1 && g < 1990; j++) { const lap = Math.floor(j / n), L = this.groveAt(j - lap * n), dx = lap * pc.dx - this.ox, dz = lap * pc.dz - this.oz;
        for (let q = 0; q < L.length && g < 2000; q += 10) { if (half && (j + q / 10) % 2) continue; const u = g * 16, s = L[q + 3] * (half ? 1.2 : 1); a[u] = s; a[u + 1] = L[q + 5]; a[u + 2] = L[q + 6]; a[u + 3] = L[q + 4]; a[u + 4] = 0; a[u + 5] = s; a[u + 6] = a[u + 7] = a[u + 8] = a[u + 9] = 0; a[u + 10] = s; a[u + 11] = 0; a[u + 12] = L[q] + dx; a[u + 13] = L[q + 2]; a[u + 14] = L[q + 1] + dz; a[u + 15] = 1; cl[g * 3] = L[q + 7]; cl[g * 3 + 1] = L[q + 8]; cl[g * 3 + 2] = L[q + 9]; g++; } }
      M.count = g; M.instanceMatrix.needsUpdate = true; M.instanceColor.needsUpdate = true; }
    for (const b of this.buckets.values()) if (!b.dyn) { b.mesh.count = b.n; b.mesh.instanceMatrix.needsUpdate = true; }
    BM.count = bn; BM.instanceMatrix.needsUpdate = true;
    this.glow.visible = this.pool.visible = ng > 0; this.glow.geometry.setDrawRange(0, ng); this.glow.geometry.attributes.position.needsUpdate = true; this.pool.count = ng; this.pool.instanceMatrix.needsUpdate = true;
    // 아치·표지판 (몇 개 안 되므로 따로 둔다)
    const seen = new Set();
    for (const s of rt.t3.singles) {
      let j = s.i + Math.floor(camSeg / n) * n; if (j < j0) j += n; if (j >= j1) continue;
      const key = (s.arch ? 'a' : 's') + s.i; seen.add(key); let o = this.singles.get(key);
      if (!o) { o = this.single(s); this.singles.set(key, o); this.propG.add(o); }
      const lap = Math.floor(j / n), i = j - lap * n, h = pc.hd[i], om = s.om || 0;
      o.position.set(pc.px[i] + Math.cos(h) * om + lap * pc.dx - this.ox, rt.elev[i], pc.pz[i] + Math.sin(h) * om + lap * pc.dz - this.oz); o.rotation.y = -h; o.visible = true; if (o.userData.decal) o.userData.decal.rotation.x = Math.atan(rt.grade[i] || 0);
    }
    for (const [k, o] of this.singles) if (!seen.has(k)) o.visible = false;
    this.fillGrass(camSeg);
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
    o.traverse(x => { if (x.isMesh) { x.castShadow = true; x.receiveShadow = true; } });
    if (s.arch) {      // 아치 아래 길바닥의 선: 결승선은 바둑판, KOM 은 빨강, 스프린트는 초록
      const c = document.createElement('canvas'); c.width = 256; c.height = 32; const g = c.getContext('2d'), col = { kom: '#e5484d', sprint: '#2fa66a' }[s.type];
      g.fillStyle = '#f2f2f2'; g.fillRect(0, 0, 256, 32);
      if (s.type === 'finish') { g.fillStyle = '#17191d'; for (let x = 0; x < 16; x++) for (let y = 0; y < 2; y++) if ((x + y) & 1) g.fillRect(x * 16, y * 16, 16, 16); }
      else if (col) { g.fillStyle = col; g.fillRect(0, 9, 256, 14); }
      const t = new THREE.CanvasTexture(c); t.colorSpace = THREE.SRGBColorSpace; const pg = new THREE.PlaneGeometry(6.44, s.type === 'finish' ? 0.8 : 0.5); pg.rotateX(-Math.PI / 2);
      const m = new THREE.Mesh(pg, new THREE.MeshLambertMaterial({ map: t, polygonOffset: true, polygonOffsetFactor: -3, polygonOffsetUnits: -3 })); m.position.y = 0.03; m.receiveShadow = true; o.add(m); o.userData.decal = m;
    }
    return o;
  },

  // 풀포기 한 개: 풀잎 무늬를 오려 낸 판 석 장을 엇갈려 세운 것(밑동은 어둡고 끝은 밝다). 들꽃은 꽃 무늬 두 장 + 풀 한 장 자리. 색은 인스턴스 색에 곱해진다
  grassGeo(flower) {
    const r = rng(flower ? 77 : 41), pos = [], nor = [], col = [], uv = [], N = flower ? 2 : 3, w = flower ? 0.27 : 0.36, h = flower ? 0.5 : 0.44, a0 = r() * 3;
    for (let k = 0; k < N; k++) {
      const a = a0 + k * Math.PI / N + (r() - 0.5) * 0.3, cx = Math.cos(a), cz = Math.sin(a), ox = (r() - 0.5) * 0.14, oz = (r() - 0.5) * 0.14, ln = (r() - 0.5) * 0.24, hh = h * (0.85 + r() * 0.3), cell = flower ? 6 : 4 + k % 2, l = 1 / Math.hypot(cz * 0.25, 1, cx * 0.25);
      const V = [[-1, 0], [1, 0], [1, 1], [-1, 1]].map(([u, v]) => ({ p: [ox + cx * w * u - cz * ln * v, -0.03 + hh * v, oz + cz * w * u + cx * ln * v], t: T3Props.card(cell, (u + 1) / 2, v), c: flower ? 1 : 0.72 + 0.4 * v }));
      for (const q of [0, 1, 2, 0, 2, 3]) { const e = V[q]; pos.push(...e.p); nor.push(-cz * 0.25 * l, l, cx * 0.25 * l); col.push(e.c, e.c, e.c); uv.push(...e.t); }
    }
    const g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3)); g.setAttribute('normal', new THREE.Float32BufferAttribute(nor, 3)); g.setAttribute('color', new THREE.Float32BufferAttribute(col, 3)); g.setAttribute('uv', new THREE.Float32BufferAttribute(uv, 2)); return g;
  },
  // 칸 i 의 풀포기 목록 [x, z, y, 크기, 돌림, r, g, b, 꽃(0/1)] — 처음 볼 때 한 번 만들어 둔다
  grassAt(i) {
    const rt = this.rt, G = rt.t3.grass || (rt.t3.grass = new Array(rt.n)); if (G[i]) return G[i];
    const P = this.P, pc = this.pc, r = rng(i * 7919 + this.seed), out = [], o2 = this.v3, cc = this.v2c, h = pc.hd[i], fl = P.flowers, span = this.tc.span;
    if (P.trees) for (let side = -1; side <= 1; side += 2) for (let k = 0; k < 15; k++) {
      const u = r(), om = side * (4.5 + u * u * 19), t = r(), sz = (0.75 + r() * 0.9) * (0.62 + 0.38 * Math.min(1, u * 4)), rot = r() * 6.283, br = 0.72 + r() * 0.3, y = this.hAt(i, om); if (this.isSolid(i, om, 0.22 * sz)) continue;
      if (P.water && side > 0 && y < this.wl + 0.25) continue; if (P.snow && (y - rt.minE) / span > 0.62 + r() * 0.35) continue;
      this.xz(i, om, o2); const x = o2.x + Math.sin(h) * t * SEG, z = o2.z - Math.cos(h) * t * SEG;
      if (fl && !(P.snow && (y - rt.minE) / span > 0.5) && g3noise(i * SEG / 26 + this.seed, side * 3.7 + om / 14) > 0.56 && r() < 0.55) { cc.set(fl[Math.floor(r() * fl.length)]); out.push(x, z, y, sz * 1.1, rot, cc.r, cc.g, cc.b, 1); if (r() < 0.5) continue; }
      this.tcol(i, om, y, 0, cc); out.push(x, z, y, sz, rot, cc.r * br * 0.94, cc.g * br * 0.94, cc.b * br * 0.76, 0);
    }
    return G[i] = new Float32Array(out);
  },
  fillGrass(camSeg) {
    const pc = this.pc, n = pc.n, gm = this.grassM, fm = this.flowerM, ga = gm.instanceMatrix.array, fa = fm.instanceMatrix.array, gc = gm.instanceColor.array, fc = fm.instanceColor.array;
    const reach = this.q > 1 ? 22 : (this.q || this.mobile) ? 40 : 70; let ng = 0, nf = 0;
    for (let j = camSeg - 5; j < camSeg + reach; j++) {
      const lap = Math.floor(j / n), i = j - lap * n, L = this.grassAt(i), ddx = lap * pc.dx - this.ox, ddz = lap * pc.dz - this.oz, far = j - camSeg > 38;
      for (let w = 0, k = 0; w < L.length; w += 9, k++) {
        if (far && (k & 1)) continue;      // 먼 곳은 절반만
        const fl = L[w + 8] > 0; if (fl ? nf >= T3_NF : ng >= T3_NG) continue;
        const a = fl ? fa : ga, c = fl ? fc : gc, q = fl ? nf++ : ng++, u = q * 16, s = L[w + 3], cs = Math.cos(L[w + 4]) * s, sn = Math.sin(L[w + 4]) * s;
        a[u] = cs; a[u + 1] = 0; a[u + 2] = -sn; a[u + 3] = 0; a[u + 4] = 0; a[u + 5] = s; a[u + 6] = 0; a[u + 7] = 0; a[u + 8] = sn; a[u + 9] = 0; a[u + 10] = cs; a[u + 11] = 0; a[u + 12] = L[w] + ddx; a[u + 13] = L[w + 2]; a[u + 14] = L[w + 1] + ddz; a[u + 15] = 1;
        c[q * 3] = L[w + 5]; c[q * 3 + 1] = L[w + 6]; c[q * 3 + 2] = L[w + 7];
      }
    }
    gm.count = ng; fm.count = nf; gm.instanceMatrix.needsUpdate = fm.instanceMatrix.needsUpdate = gm.instanceColor.needsUpdate = fm.instanceColor.needsUpdate = true;
  },

  /* --- 움직이는 것들: 맞은편 차로의 차, 길가를 걷거나 뛰는 사람, 물 위를 오가는 배 ---
     차와 사람은 코스에 박아 두지 않고 내 라이더 앞쪽에 그때그때 내보낸다(거리 z 와 옆 거리로만 자리를 정하므로 한 바퀴를 넘거나 원점을 옮겨도 그대로다).
     상태는 this.lv 에 있다: cars [{ on, k 종류, z, lx 옆(m, 왼쪽이 −), sp 속도 }], walk [{ on, z, om 옆, dir, sp }], t 다음 차까지 남은 초, clash 라이더를 피할 자리가 없어 차를 감춘 횟수(0 이어야 한다) */
  liveReset() {
    const S = this.lv || (this.lv = { cars: [], walk: [], t: 0, clash: 0, first: true, xb: null, xt: 0 });
    for (const c of S.cars) { c.on = false; if (c.mesh) c.mesh.visible = false; }
    for (const w of S.walk) w.on = false;
    S.t = 6 + Math.random() * 10; S.first = true; S.clash = 0; S.xb = null; S.xt = 12 + Math.random() * 14;
    for (const o of this.riders) if (o) { o.sq = 0; o.lx = null; }
    this.liveInit();
    this.wkM && (this.wkM.count = 0); this.mvBlob.count = 0; this.rdBlob.count = 0; this.carL.visible = false; this.carP.count = 0; this.wakeM.count = 0;
  },
  liveInit() {
    if (this.mvBlob) return; const sc = this.scene, tx = this.pool.material.map, off = { polygonOffset: true, polygonOffsetFactor: -4, polygonOffsetUnits: -4 };
    const im = (geo, mat, cap, ro) => { const m = new THREE.InstancedMesh(geo, mat, cap); m.frustumCulled = false; m.count = 0; if (ro) m.renderOrder = ro; sc.add(m); return m; };
    { const m = this.blobM.material.clone(); m.opacity = 0.62; this.rdBlob = im(this.blobM.geometry, m, 12, 1); }      // 라이더 밑의 접지 그림자(가늘고 진하게)
    this.mvBlob = im(this.blobM.geometry, this.blobM.material, 12, 1);      // 차·사람 밑의 땅 그림자(먼 나무 밑에 까는 얼룩과 같은 것)
    // 밤(과 비·안개)의 전조등: 빛나는 점 둘과 길바닥의 빛. 가로등처럼 더하기 섞기로만 그린다(진짜 광원이 아니다)
    { const pg = new THREE.BufferGeometry(); pg.setAttribute('position', new THREE.BufferAttribute(new Float32Array(18), 3)); pg.setAttribute('color', new THREE.BufferAttribute(new Float32Array(18), 3));
      this.carL = new THREE.Points(pg, new THREE.PointsMaterial({ map: this.glow.material.map, size: 2.6, sizeAttenuation: true, transparent: true, blending: THREE.AdditiveBlending, depthWrite: false, vertexColors: true, fog: false })); this.carL.frustumCulled = false; this.carL.visible = false; sc.add(this.carL);
      this.carP = im(this.pool.geometry, new THREE.MeshBasicMaterial(Object.assign({ map: tx, transparent: true, blending: THREE.AdditiveBlending, depthWrite: false, color: 0xffe6bc, opacity: 0.5, fog: false }, off)), 3); this.carP.setColorAt(0, new THREE.Color(1, 1, 1)); }
    // 배가 지나간 자리의 물살: 뱃머리 쪽이 좁고 뒤로 갈수록 퍼지며 옅어지는 흰 띠
    { const c = document.createElement('canvas'), l = document.createElement('canvas'); c.width = l.width = 64; c.height = l.height = 128; const g = c.getContext('2d'), q = l.getContext('2d'), gr = q.createLinearGradient(0, 0, 0, 128);
      gr.addColorStop(0, 'rgba(255,255,255,.95)'); gr.addColorStop(0.35, 'rgba(255,255,255,.8)'); gr.addColorStop(1, 'rgba(255,255,255,0)'); q.fillStyle = gr;
      q.beginPath(); q.moveTo(26, 4); q.lineTo(38, 4); q.lineTo(60, 124); q.lineTo(46, 124); q.lineTo(32, 30); q.lineTo(18, 124); q.lineTo(4, 124); q.closePath(); q.fill();
      q.globalAlpha = 0.7; q.fillRect(26, 4, 12, 96);
      g.filter = 'blur(2.5px)'; g.drawImage(l, 0, 0); g.filter = 'none';
      const t = new THREE.CanvasTexture(c); t.colorSpace = THREE.SRGBColorSpace;
      this.wakeM = im(this.pool.geometry, new THREE.MeshBasicMaterial(Object.assign({ map: t, transparent: true, depthWrite: false, opacity: 0.92 }, off)), 6, 2); }
    if (this.has('walker')) {      // 걷는 사람: 한 번에 그린다(사람마다 걸음 박자·옷 색은 인스턴스 속성으로)
      const g = this.geo('walker', 0, 0).clone(), cap = 8, at = (n, k) => { const a = new THREE.InstancedBufferAttribute(new Float32Array(cap * n), n); a.setUsage(THREE.DynamicDrawUsage); g.setAttribute(k, a); return a; };
      this.wkGo = at(4, 'aGo'); this.wkCa = at(3, 'aCa'); this.wkCb = at(3, 'aCb'); this.wkEx = at(4, 'aEx');
      const m = new THREE.MeshLambertMaterial({ vertexColors: true });
      m.onBeforeCompile = sh => { sh.vertexShader = T3_WALK_PARS + sh.vertexShader.replace('#include <color_vertex>', T3_WALK_COL).replace('#include <beginnormal_vertex>', T3_WALK_NRM).replace('#include <begin_vertex>', T3_WALK_POS); };
      this.wkM = im(g, m, cap); this.wkM.receiveShadow = true; this.wkC = new THREE.Color();
    }
    this.pt2 = { x: 0, y: 0, z: 0, h: 0, g: 0 }; this.sA = { x: 0, z: 0 }; this.sB = { x: 0, z: 0 };
  },
  // 구경꾼 재질: 팔 꼭짓점의 aArm = (흔드는 폭, 축 a, 축 b, 1 옆으로 흔들기 · 2 손뼉)을 보고 어깨나 팔꿈치에서 돌린다. 사람마다 선 자리로 박자를 어긋나게 한다
  fanMat() {
    if (this.fanMt) return this.fanMt; const m = this.fanMt = new THREE.MeshLambertMaterial({ vertexColors: true }), u = this.grassU;
    m.onBeforeCompile = sh => { sh.uniforms.uFanT = u; sh.vertexShader = 'attribute vec4 aArm; uniform float uFanT;\n' + sh.vertexShader
      .replace('#include <beginnormal_vertex>', '#include <beginnormal_vertex>\n float t3fp = 0.0;\n#ifdef USE_INSTANCING\n t3fp = fract(instanceMatrix[3].x * 0.37 + instanceMatrix[3].z * 0.73) * 6.283;\n#endif\n float t3fa = aArm.x * (sin(uFanT * (aArm.w > 1.5 ? 15.0 : 6.5 + sin(t3fp * 3.0) * 1.6) + t3fp) + 0.25 * sin(uFanT * 2.3 + t3fp * 2.0)), t3fc = cos(t3fa), t3fs = sin(t3fa);\n if (aArm.w > 1.5) objectNormal.xz = vec2(objectNormal.x * t3fc - objectNormal.z * t3fs, objectNormal.x * t3fs + objectNormal.z * t3fc); else objectNormal.yz = vec2(objectNormal.y * t3fc - objectNormal.z * t3fs, objectNormal.y * t3fs + objectNormal.z * t3fc);')
      .replace('#include <begin_vertex>', '#include <begin_vertex>\n if (aArm.w > 1.5) { vec2 q = transformed.xz - aArm.yz; transformed.xz = aArm.yz + vec2(q.x * t3fc - q.y * t3fs, q.x * t3fs + q.y * t3fc); } else { vec2 q = transformed.yz - aArm.yz; transformed.yz = aArm.yz + vec2(q.x * t3fc - q.y * t3fs, q.x * t3fs + q.y * t3fc); }'); };
    return m;
  },
  // 바퀴가 도는 재질: T3Life 의 탈것 모델은 바퀴 꼭짓점에 aWh(굴대의 y·z, 1)를 달고 있다. u = { value: 돈 각 }. 차마다 따로 만든다(속도가 달라서)
  spinMat(u) {
    const m = this.mat('car').clone();
    m.onBeforeCompile = sh => { sh.uniforms.uSpin = u; sh.vertexShader = 'attribute vec3 aWh; uniform float uSpin;\n' + sh.vertexShader
      .replace('#include <beginnormal_vertex>', '#include <beginnormal_vertex>\n float t3wc = cos(uSpin), t3ws = sin(uSpin);\n if (aWh.z > 0.5) objectNormal.yz = vec2(objectNormal.y * t3wc - objectNormal.z * t3ws, objectNormal.y * t3ws + objectNormal.z * t3wc);')
      .replace('#include <begin_vertex>', '#include <begin_vertex>\n if (aWh.z > 0.5) { vec2 t3wd = transformed.yz - aWh.xy; transformed.yz = aWh.xy + vec2(t3wd.x * t3wc - t3wd.y * t3ws, t3wd.x * t3ws + t3wd.y * t3wc); }'); };
    return m;
  },
  // 맞은편 차가 가까우면(k: 0 → 1) 길 가운데·왼쪽을 달리던 라이더를 오른쪽 차로 안으로 모은다. 옆 거리(m) → 옆 거리(m). 서로의 순서와 간격은 남긴다
  sqz(lx, k) { return k <= 0 || lx >= 0.6 ? lx : lx + (0.6 - lx) * 0.66 * k * k * (3 - 2 * k); },
  carNear(z) { const S = this.lv; if (S) for (const c of S.cars) if (c.on && c.z - z > -12 && c.z - z < 170) return true; return false; },
  // 맞은편 차: 자유 라이드·워크아웃에서만 다닌다(레이스는 길을 막고 치르는 것으로 본다). 「옆에서」 시점은 이때 오른쪽 길섶으로 옮겨 가므로 차가 그대로 다닌다
  carStep(v, dt, camS, CM) {
    const S = this.lv, ride = typeof Game !== 'undefined' ? Game.ride : null, me = v.riders[0];
    if (this.liveOff || !ride || (ride.mode !== 'free' && ride.mode !== 'workout') || !this.has('car')) { for (const c of S.cars) if (c.on) { c.on = false; c.mesh.visible = false; } return; }
    let live = 0;
    for (const c of S.cars) { if (!c.on) continue; c.z -= c.sp * dt; c.spin.value = (c.spin.value - Math.min(c.sp / c.D.wr, 13) * dt) % 6.2831853; if (c.z < camS - 45) { c.on = false; c.mesh.visible = false; } else live++; }
    for (const a of S.cars) if (a.on) for (const b of S.cars) { const gap = 16 + (a.len + b.len) / 2; if (b.on && b !== a && a.z >= b.z && a.z - b.z < gap) { a.z = b.z + gap; a.sp = Math.min(a.sp, b.sp); } }      // 앞차를 따라잡으면 속도를 맞춘다
    if ((S.t -= dt) > 0 || ride.done) return;
    const cfg = T3_TRAF[this.rt.id] || T3_TRAF[this.rt.def.theme] || T3_TRAF.hills, z = me.z + (this.P.night ? 420 : 560);
    S.t = lerp(cfg[0], cfg[1], Math.random());
    if (live >= (this.q >= 2 ? 1 : 2)) return; for (const o of S.cars) if (o.on && Math.abs(o.z - z) < 70) { S.t = 5; return; }
    let c = S.cars.find(x => !x.on); if (!c) { c = { on: false, mesh: null }; S.cars.push(c); }
    let left = 9; for (const r of v.riders) left = Math.min(left, r.x);
    let k = { c: 'car', t: 'truck', b: 'bus' }[cfg[4][Math.floor(Math.random() * cfg[4].length)]]; if ((k === 'bus' && left < -0.15) || !this.has(k)) k = 'car';      // 왼쪽 차로까지 나와 달리는 라이더가 있으면 폭이 넓은 버스는 내지 않는다
    const D = T3_CARS[k], vr = Math.floor(Math.random() * (this.info(k).variants || 1)), geo = this.geo(k, vr, 0);
    if (!c.mesh) { const m = c.mesh = new THREE.Mesh(geo, this.spinMat(c.spin = { value: 0 })); m.rotation.order = 'YXZ'; m.castShadow = m.receiveShadow = true; this.scene.add(m); } else c.mesh.geometry = geo;
    c.on = true; c.age = 0; c.k = k; c.v = vr; c.z = z; c.sp = lerp(cfg[2], cfg[3], Math.random()) / 3.6; c.hw = D.hw; c.len = D.len; c.D = D; c.lx = c.base = -(D.lane + Math.random() * 0.14);
  },
  // 땅 그림자 얼룩 하나를 n 번째 자리에 적고 다음 자리 번호를 돌려준다 (12개까지)
  blobPut(BA, n, X, Y, Z, h, g, sx, sz) { if (n >= 12) return n; const u = n * 16, c = Math.cos(-h), s = Math.sin(-h); BA.fill(0, u, u + 16); BA[u] = c * sx; BA[u + 2] = -s * sx; BA[u + 5] = 1; BA[u + 8] = s * sz; BA[u + 9] = -g * sz; BA[u + 10] = c * sz; BA[u + 12] = X; BA[u + 13] = Y; BA[u + 14] = Z; BA[u + 15] = 1; return n + 1; },
  liveDraw(v, dt, camS, camSeg) {
    const S = this.lv, pt = this.pt, me = v.riders[0], night = !!this.P.night, lit = night || this.tod === 'rain' || this.tod === 'fog', BA = this.mvBlob.instanceMatrix.array; let nb = 0, nl = 0, np = 0;
    // 라이더 밑의 접지 그림자: 바퀴가 길에 닿은 느낌을 준다. 해 그림자를 끈 단계(3)에서는 더 넓게
    { const off = !this.rd.shadowMap.enabled, RA = this.rdBlob.instanceMatrix.array; let rn = 0;
      for (let k = 0; k < v.riders.length; k++) { const q = v.riders[k], o = this.riders[k], rel = q.z - me.z; if (q.ghost || !o || o.fd <= 0 || rel > 60) continue;
        const c = this.at(q.z, pt), lx = o.lx == null ? q.x * ROAD_W : o.lx; rn = this.blobPut(RA, rn, c.x + Math.cos(c.h) * lx - this.ox, c.y + 0.03, c.z + Math.sin(c.h) * lx - this.oz, c.h, c.g, off ? 1.25 : 0.7, off ? 2.6 : 2.3); }
      this.rdBlob.count = rn; if (rn) this.rdBlob.instanceMatrix.needsUpdate = true; }
    if (this.liveOff) { this.carL.visible = false; this.carP.count = this.mvBlob.count = this.wakeM.count = 0; if (this.wkM) this.wkM.count = 0; if (this.dynB) for (const b of this.dynB) b.mesh.count = 0; return; }      // (검사용: T3.liveOff = true 로 움직이는 것들을 끄고 그리기 호출·삼각형 수를 견준다)
    // --- 차: 라이더와 0.85 m(아무리 좁아도 0.55 m) 떨어지도록 왼쪽으로 비켜 지나간다. 길가 시선 유도봉(3.74 m) 안쪽에 머문다 ---
    const LP = this.carL.geometry.attributes.position.array, LC = this.carL.geometry.attributes.color.array, PA = this.carP.instanceMatrix.array, fog = this.scene.fog;
    for (const c of S.cars) {
      if (!c.on) continue; let need = c.base, hard = 9;
      for (let k = 0; k < v.riders.length; k++) { const o = this.riders[k]; if (!o || o.lx == null) continue; const d = c.z - v.riders[k].z, lim = o.lx - 0.85 - c.hw; if (d > -c.len / 2 - 3 && d < 60 && lim - 0.3 < need) need = lim - 0.3; if (Math.abs(d) < c.len / 2 + 4 && lim < hard) hard = lim; }      // 아직 지나치지 않은 라이더만 본다(지나친 라이더가 제자리로 돌아가는 것에 끌려가지 않게)
      c.lx += (need - c.lx) * Math.min(1, dt * 2.5); if (c.lx > hard) c.lx = hard;
      const lo = -3.6 + c.hw, m = c.mesh; let vis = c.z - me.z < 640; if (c.lx < lo) { c.lx = lo; if (hard < lo - 0.01) { vis = false; S.clash++; } }      // 비킬 자리가 없으면 뚫고 지나가느니 그리지 않는다(생기지 않아야 하는 일)
      m.visible = vis; if (!vis) continue;
      const p = this.at(c.z, pt), ch = Math.cos(p.h), sh = Math.sin(p.h), X = p.x + ch * c.lx - this.ox, Z = p.z + sh * c.lx - this.oz;
      m.position.set(X, p.y + 0.02, Z); m.rotation.set(-Math.atan(p.g), Math.PI - p.h, 0);
      if (!night) nb = this.blobPut(BA, nb, X, p.y + 0.05, Z, p.h, p.g, c.hw * 2 + 0.7, c.len + 0.9);
      if (lit && nl < 6) {
        const dist = Math.abs(c.z - me.z), k = (night ? 2.6 : 1.5) * (1 - g3step(fog.far * 0.9, fog.far * 1.5, dist)) * Math.min(1, (c.age += dt) / 1.5), fz = c.len / 2 + 0.12;      // 차는 뒤(+z 쪽)를 보고 있다: 앞 = 길의 뒤쪽
        for (let sg = -1; sg <= 1; sg += 2) { const lx = c.lx + sg * c.D.lx, w = nl++ * 3; LP[w] = p.x + ch * lx - sh * fz - this.ox; LP[w + 1] = p.y + c.D.ly; LP[w + 2] = p.z + sh * lx + ch * fz - this.oz; LC[w] = k; LC[w + 1] = k * 0.93; LC[w + 2] = k * 0.78; }
        if (night && this.q < 2 && np < 3 && dist < 420) { const q = this.at(c.z - c.len / 2 - 8, this.pt2), u = np * 16, cs = Math.cos(-q.h), sn = Math.sin(-q.h), sx = 7.5, sz = 19; PA.fill(0, u, u + 16);
          PA[u] = cs * sx; PA[u + 2] = -sn * sx; PA[u + 5] = 1; PA[u + 8] = sn * sz; PA[u + 9] = -q.g * sz; PA[u + 10] = cs * sz; PA[u + 12] = q.x + Math.cos(q.h) * c.lx - this.ox; PA[u + 13] = q.y + 0.06; PA[u + 14] = q.z + Math.sin(q.h) * c.lx - this.oz; PA[u + 15] = 1;
          this.carP.setColorAt(np++, this.v2c.setScalar(1 - g3step(fog.far * 0.45, fog.far * 0.7, dist))); }
      }
    }
    this.carL.visible = nl > 0; if (nl) { this.carL.geometry.setDrawRange(0, nl); this.carL.geometry.attributes.position.needsUpdate = this.carL.geometry.attributes.color.needsUpdate = true; }
    this.carP.count = np; if (np) { this.carP.instanceMatrix.needsUpdate = true; this.carP.instanceColor.needsUpdate = true; }
    // --- 길가를 걷거나 뛰는 사람 ---
    if (this.wkM) {
      const rt = this.rt, n = this.pc.n, WK = rt.t3.walk, cfg = T3_WALK[rt.id] || T3_WALK[rt.def.theme] || [2, 0.3], N = !WK || this.q >= 2 ? 0 : Math.min(8, Math.ceil(cfg[0] * (this.q || this.mobile ? 0.5 : 1)));      // 품질 단계가 낮으면 절반, 더 낮으면 끈다
      const A = this.wkM.instanceMatrix.array, G = this.wkGo.array, Ca = this.wkCa.array, Cb = this.wkCb.array, Ex = this.wkEx.array; let cnt = 0;
      while (S.walk.length < N) S.walk.push({ on: false, wait: 0 });
      for (let k = 0; k < S.walk.length; k++) {
        const w = S.walk[k]; if (k >= N) { w.on = false; continue; }
        if (w.on && (w.z < camS - 16 || w.z > camS + 470 || (w.lead && !w.lead.on))) w.on = false;
        if (!w.on) { if ((w.wait -= dt) > 0 || !this.walkSpawn(w, k, camS, cfg, N)) { if (w.wait <= 0) w.wait = 0.4; continue; } }
        if (w.lead) { w.z = w.lead.z + w.dz; w.dir = w.lead.dir; }      // 둘이 나란히 걷는 사람
        else { w.z += w.dir * w.sp * dt * w.mv; const i = ((Math.floor((w.z + w.dir * 3) / SEG) % n) + n) % n;
          if (i !== w.ci) { w.ci = i; if (!WK.free[w.side][i] || !this.walkOk(i, w.om)) { w.dir = -w.dir; w.ci = -1; } } }      // 막힌 곳(사물·비탈·물가) 앞에서는 돌아선다
        { const tg = w.dir > 0 ? 0 : Math.PI, df = tg - w.ya, tr = dt * (w.st > 0.5 ? 5.5 : 3.6); w.ya += clamp(df, -tr, tr); w.mv = Math.max(0, Math.cos(df)); w.mv *= w.mv; if (w.lead) w.mv = w.lead.mv; w.ph += w.rate * dt * (0.25 + 0.75 * w.mv); }      // 돌아설 때는 제자리걸음으로 몸부터 돌린다(뒷걸음질하지 않게)
        const j = Math.floor(w.z / SEG), t = w.z / SEG - j; if (j !== w.jy) { w.y0 = j === w.jy + 1 ? w.y1 : this.hAt(j, w.om); w.y1 = this.hAt(j + 1, w.om); w.jy = j; }
        const p = this.at(w.z, pt), X = p.x + Math.cos(p.h) * w.om - this.ox, Y = lerp(w.y0, w.y1, t), Z = p.z + Math.sin(p.h) * w.om - this.oz, th = -p.h + w.ya, c = Math.cos(th) * w.sc, s = Math.sin(th) * w.sc, u = cnt * 16, u4 = cnt * 4, u3 = cnt * 3;
        A[u] = c * w.wd; A[u + 1] = 0; A[u + 2] = -s * w.wd; A[u + 3] = 0; A[u + 4] = 0; A[u + 5] = w.sc; A[u + 6] = 0; A[u + 7] = 0; A[u + 8] = s; A[u + 9] = 0; A[u + 10] = c; A[u + 11] = 0; A[u + 12] = X; A[u + 13] = Y; A[u + 14] = Z; A[u + 15] = 1;
        G[u4] = w.ph % 6.2831853; G[u4 + 1] = w.st; G[u4 + 2] = w.bare; G[u4 + 3] = w.hair; Ca[u3] = w.ca[0]; Ca[u3 + 1] = w.ca[1]; Ca[u3 + 2] = w.ca[2]; Cb[u3] = w.cb[0]; Cb[u3 + 1] = w.cb[1]; Cb[u3 + 2] = w.cb[2]; Ex[u4] = w.cap; Ex[u4 + 1] = w.hs; Ex[u4 + 2] = w.skirt; Ex[u4 + 3] = w.pack;
        if (!night) nb = this.blobPut(BA, nb, X, Y + 0.04, Z, 0, 0, 0.85, 0.85); cnt++;
      }
      S.first = false; this.wkM.count = cnt; if (cnt) { this.wkM.instanceMatrix.needsUpdate = this.wkGo.needsUpdate = this.wkCa.needsUpdate = this.wkCb.needsUpdate = this.wkEx.needsUpdate = true; }
    }
    this.mvBlob.count = nb; if (nb) this.mvBlob.instanceMatrix.needsUpdate = true;
    this.ships(dt, camSeg);
  },
  // 걷는 사람을 앞쪽 멀리(처음에는 가까이에도) 내보낸다. 앞뒤 24 m 가 트인 자리만 고른다. 걷는 사람은 가끔 둘이 나란히
  walkSpawn(w, k, camS, cfg, N) {
    const S = this.lv, rt = this.rt, n = this.pc.n, WK = rt.t3.walk, R = Math.random; if (!WK.ok[0] && !WK.ok[1]) return;
    for (let tr = 0; tr < 2; tr++) {
      const side = !WK.ok[0] ? 1 : !WK.ok[1] ? 0 : R() < 0.5 ? 0 : 1, sg = side ? 1 : -1, sp = WK.sp[side], om = sg * (WK.L[side] + R() * (WK.narrow ? 0.06 : 0.25)), j0 = Math.floor(camS / SEG) + (S.first ? 12 : 120), span = S.first ? 165 : 100, st = Math.floor(R() * span); let z = -1, i = 0;
      for (let d = 0; d < span && z < 0; d++) { const j = j0 + (st + d) % span; i = ((j % n) + n) % n; if (!sp[i] || !this.walkOk(i, om)) continue; z = (j + R()) * SEG; for (const o of S.walk) if (o.on && o !== w && o.side === side && Math.abs(o.z - z) < 14) z = -1; }      // 앞쪽 240~440 m(처음에는 24~350 m)에서 트인 자리를 찾는다
      if (z < 0) continue;
      const jog = R() < cfg[1], col = (a, out) => { const c = this.wkC.set(a[Math.floor(R() * a.length)]); out[0] = c.r; out[1] = c.g; out[2] = c.b; return out; };
      w.on = true; w.lead = null; w.z = z; w.side = side; w.om = om; w.dir = R() < 0.5 ? 1 : -1; w.ya = w.dir > 0 ? 0 : Math.PI; w.mv = 1; w.ci = -1; w.jy = -1e9; w.sc = 0.92 + R() * 0.14; w.wd = w.sc * (0.9 + R() * 0.22); w.ph = R() * 6.283;
      w.st = jog ? 0.62 + R() * 0.2 : 0.16 + R() * 0.16; w.sp = jog ? 2.5 + R() * 0.8 : 1.15 + R() * 0.35; w.rate = 6.2832 * w.sp / (3.6 * w.sc * Math.sin(0.3 + 0.45 * w.st) * (jog ? 1.3 : 1));      // 발이 미끄러지지 않게 걸음 수를 속도에 맞춘다(한 박자에 두 걸음)
      w.bare = R() < (jog ? 0.8 : 0.3) ? 1 : 0; w.hair = R(); w.ca = col(T3_TOPS, w.ca || [0, 0, 0]); w.cb = col(T3_PANTS, w.cb || [0, 0, 0]);
      // 차림새: 뛰는 사람은 모자·묶은 머리, 걷는 사람은 긴 머리·치마·배낭도
      w.cap = R() < (jog ? 0.4 : 0.22) ? 1 : 0; w.hs = jog ? (R() < 0.35 ? 2 : 0) : R() < 0.36 ? 1 : R() < 0.15 ? 2 : 0; w.skirt = !jog && R() < 0.24 ? 1 : 0; w.pack = !jog && R() < 0.3 ? 1 : 0;
      if (w.skirt) { w.bare = 1; w.cb = col(T3_TOPS, w.cb); if (!w.hs && R() < 0.7) w.hs = 1; }
      const m = S.walk[k + 1];
      if (!jog && !WK.narrow && k + 1 < N && m && !m.on && R() < 0.45 && this.walkOk(i, om + sg * 0.62)) {      // 함께 걷는 사람: 셋에 하나는 아이
        const kid = R() < 0.36, sc = kid ? 0.6 + R() * 0.14 : 0.9 + R() * 0.14;
        Object.assign(m, w, { lead: w, dz: (R() - 0.5) * 0.4, om: om + sg * (kid ? 0.5 : 0.62), sc, wd: sc * (0.92 + R() * 0.16), ph: w.ph + 1 + R() * 3, hair: R(), bare: R() < (kid ? 0.55 : 0.3) ? 1 : 0, jy: -1e9,
          cap: R() < (kid ? 0.4 : 0.2) ? 1 : 0, hs: R() < 0.4 ? 1 : R() < 0.2 ? 2 : 0, skirt: !kid && R() < 0.25 ? 1 : 0, pack: R() < (kid ? 0.5 : 0.2) ? 1 : 0 });
        m.ca = col(T3_TOPS, [0, 0, 0]); m.cb = col(m.skirt ? T3_TOPS : T3_PANTS, [0, 0, 0]); if (m.skirt) m.bare = 1; m.rate = 6.2832 * m.sp / (3.6 * m.sc * Math.sin(0.3 + 0.45 * m.st)); }
      return true;
    }
    return false;
  },
  // 걸을 만한 땅인가: 길과 높이 차이가 0.9 m 안이고, 옆으로 가파르지 않고(둑 비탈 제외), 물에 잠기지 않은 곳
  walkOk(i, om) { const rt = this.rt, P = this.P, n = rt.n; i = ((i % n) + n) % n; const y = this.hAt(i, om); return Math.abs(y - rt.elev[i]) < 0.9 && Math.abs(this.hAt(i, om + 0.8) - this.hAt(i, om - 0.8)) < 0.42 && !(P.water && (om > 0 || P.water.both) && y < this.wl + 0.35); },
  // 걷는 사람이 다닐 줄을 쪽마다 하나 고른다(길에서 5.9~7.7 m). 그 줄에 걸리는 사물(난간·나무·구경꾼·정류장 …)이 있는 칸은 막힌 칸으로 적어 둔다. 사람이 실제로 지나다니는 구간의 줄 위에 놓인 풀포기·작은 돌만 치운다
  walkLanes(rt, P, list, singles) {
    // 방조제는 난간(5.3 m) 밖이 바다 쪽 비탈이라, 길 가장자리와 난간 사이의 좁은 자리(4.8 m)로 한 줄로만 다닌다
    const cw = rt.def.scene === 'causeway', LS = cw ? [4.8] : [5.9, 6.5, 7.1, 7.7], bi = cw ? 0.3 : 0.5, bo = cw ? 0.18 : 1.15;
    const n = rt.n, obs = [[], []], out = rt.t3.walk = { L: [6.5, 6.5], free: [null, null], sp: [null, null], ok: [0, 0], narrow: cw };
    for (let i = 0; i < n; i++) { const A = list[i]; if (!A) continue;
      for (const e of A) { if (e.tuft || e.lat == null) continue; const a = Math.abs(e.lat), k = e.k, f = this.info(k); let rl, ra;
        if (k === 'bridge') { rl = 99; ra = 16; }
        else if (e.lin) { rl = 0.3; ra = (f.len || 4) / 2 / SEG + 0.5; }
        else if (f.unit === 'm') { const sz = f.size || [1, 1, 1]; rl = (e.rot != null || e.yaw ? Math.max(sz[0], sz[2]) : sz[0]) / 2; ra = Math.max(sz[0], sz[2]) / 2 / SEG + 0.5; }
        else { rl = /^(tree|pine)/.test(k) ? 0.12 * e.s : /^(lamp|post|sign)/.test(k) ? 0.2 : 0.5 * e.s; ra = rl / SEG + 0.5; }
        if (a + rl > (cw ? 4.3 : 5) && a - rl < 9.3) obs[e.lat < 0 || k === 'bridge' ? 0 : 1].push(i, a - rl, a + rl, Math.ceil(ra)); if (k === 'bridge') obs[1].push(i, a - rl, a + rl, Math.ceil(ra)); } }
    for (const s of singles) { if (s.arch) { obs[0].push(s.i, 4.5, 5.7, 1); obs[1].push(s.i, 4.5, 5.7, 1); } else if (s.om) obs[s.om < 0 ? 0 : 1].push(s.i, Math.abs(s.om) - 0.7, Math.abs(s.om) + 0.7, 1); }      // 아치 기둥·표지판
    for (let side = 0; side < 2; side++) { let best = -1;
      for (const L of LS) { const fr = new Uint8Array(n).fill(1), sp = new Uint8Array(n), O = obs[side]; let cnt = 0, run = 0;
        for (let q = 0; q < O.length; q += 4) if (O[q + 2] > L - bi && O[q + 1] < L + bo) for (let d = -O[q + 3]; d <= O[q + 3]; d++) fr[(O[q] + d + n) % n] = 0;      // 줄의 폭: 안쪽 0.5 m, 바깥쪽 1.15 m(나란히 걷는 사람 자리)
        for (let i = 0; i < n + 30; i++) { if (fr[i % n]) { if (++run >= 25 && !sp[(i - 12) % n]) { sp[(i - 12) % n] = 1; cnt++; } } else run = 0; }      // 내보낼 수 있는 자리(앞뒤 24 m 가 트인 칸)가 가장 많은 줄
        if (cnt > best) { best = cnt; out.L[side] = L; out.free[side] = fr; out.sp[side] = sp; out.ok[side] = cnt; } } }
    // 걸을 만한 땅이 한 칸도 없는 쪽(방조제의 바다 쪽 비탈 같은 곳)은 쓰지 않는다. 사람이 닿는 칸(rc) = 내보낼 자리가 있는 트인 구간
    const rc = [new Uint8Array(n), new Uint8Array(n)];
    for (let side = 0; side < 2; side++) { const fr = out.free[side], sp = out.sp[side], om = (side ? 1 : -1) * (out.L[side] + 0.1); let any = false;
      for (let i = 0; i < n && !any; i++) if (sp[i] && this.walkOk(i, om)) any = true;
      if (!any) { out.ok[side] = 0; continue; }
      let i0 = 0; while (i0 < n && fr[i0]) i0++; if (i0 === n) { rc[side].fill(1); continue; }
      for (let c = 0, i = i0, a = -1, got = false; c <= n; c++, i = (i + 1) % n) { if (fr[i] && c < n) { if (a < 0) { a = i; got = false; } if (sp[i]) got = true; } else if (a >= 0) { if (got) for (let j = a; j !== i; j = (j + 1) % n) rc[side][j] = 1; a = -1; } } }
    for (let i = 0; i < n; i++) { const A = list[i]; if (!A) continue; let hit = false; for (const e of A) if (e.tuft && e.lat != null) { const sd = e.lat < 0 ? 0 : 1, a = Math.abs(e.lat), L = out.L[sd]; if (rc[sd][i] && a + 0.4 > L - 0.35 && a - 0.4 < L + 0.95) { e.cut = hit = true; } } if (hit) list[i] = A.filter(e => !e.cut); }
  },
  // 물 위를 오가는 배: extras 가 골라 둔 배마다 길과 나란한 긴 뱃길(곧은 구간 둘 + 반원 둘)을 잡는다. 물이 얕아지거나 다른 배·다리·바위가 있는 곳 앞에서 끊고, 뱃길이 너무 짧으면 그 자리에 세워 둔다(예전처럼)
  shipTracks(rt, P, list, add, r) {
    const C = rt.t3.shipC || [], n = rt.n, wl = this.wl, ships = rt.t3.ships = [], obs = [], vk = {}; rt.t3.shipC = null; if (!C.length) return;      // (vk: 움직이는 배는 종류마다 한 가지 모양만 쓴다 — 그리기 호출을 줄이려고)
    for (let i = 0; i < n; i++) if (list[i]) for (const e of list[i]) if (e.lat != null && /^(boat|sailboat|duckboat|bridge|lighthouse|rock|turbine|heron)/.test(e.k) && e.y < wl + 3) obs.push(i, e.lat, e.k === 'bridge' ? 1 : 0);
    const sea = P.water.to > 1e6;
    for (const c of C) {
      const sg = c.om < 0 ? -1 : 1, b = c.k === 'duckboat' ? 3.5 : 5, om = sea && Math.abs(c.om) > 140 ? sg * (55 + Math.abs(c.om) % 90) : c.om;      // 먼바다의 배는 움직여도 안 보이므로 가까이 당긴다
      const ok = i => { if (i < 8 || i > n - 9 || this.hAt(i, om) > wl - 0.8 || this.hAt(i, om - sg * (b + 3)) > wl - 0.6 || this.hAt(i, om + sg * (b + 3)) > wl - 0.6) return false;
        for (let q = 0; q < obs.length; q += 3) { const d = Math.abs(obs[q] - i); if (obs[q + 2] ? d <= 10 : d <= 5 && Math.abs(obs[q + 1] - om) < b + 6) return false; }
        for (const s of ships) if (i >= s.iA - 8 && i <= s.iB + 8 && Math.abs(s.om - om) < s.b + b + 8) return false; return true; };
      let iA = c.i, iB = c.i, good = ok(c.i); if (good) { while (c.i - iA < 110 && ok(iA - 1)) iA--; while (iB - c.i < 110 && ok(iB + 1)) iB++; }
      const len = (iB - iA) * SEG, a = len / 2 - b - 3;
      if (!good || a < 14) { const e = add(c.i, c.k, c.om, 1, 0, wl); Object.assign(e, c.set); obs.push(c.i, c.om, 0); continue; }
      const sp = c.k === 'boat' ? 4.2 + r() * 1.8 : c.k === 'sailboat' ? 2.2 + r() * 0.9 : 1.0 + r() * 0.4, per = 4 * a + 2 * Math.PI * b;
      ships.push({ k: c.k, v: vk[c.k] != null ? vk[c.k] : (vk[c.k] = Math.floor(r() * (this.info(c.k).variants || 1))), i0: (iA + iB) / 2, iA, iB, om, a, b, per, sp, d: r() * per, ph: c.set.ph, x: 0, z: 0, vis: false });
    }
  },
  // 뱃길 위 d(m) 자리의 세계 좌표. 길 쪽 줄(−b)은 내 진행 방향으로, 바깥 줄(+b)은 반대로 간다
  shipAt(s, d, lap, out) {
    const a = s.a, b = s.b, q = Math.PI * b, pc = this.pc, sg = s.om < 0 ? -1 : 1; d = ((d % s.per) + s.per) % s.per; let al, lt;
    if (d < 2 * a) { al = d - a; lt = -b; } else if (d < 2 * a + q) { const f = (d - 2 * a) / b; al = a + b * Math.sin(f); lt = -b * Math.cos(f); }
    else if (d < 4 * a + q) { al = a - (d - 2 * a - q); lt = b; } else { const f = (d - 4 * a - q) / b; al = -a - b * Math.sin(f); lt = b * Math.cos(f); }
    const j = s.i0 + al / SEG, i = Math.floor(j), t = j - i, om = s.om + sg * lt, P0 = this.xz(i, om, this.hq), x0 = P0.x, z0 = P0.z, P1 = this.xz(i + 1, om, this.hq);
    out.x = lerp(x0, P1.x, t) + lap * pc.dx; out.z = lerp(z0, P1.z, t) + lap * pc.dz; return out;
  },
  ships(dt, camSeg) {
    const L = this.rt.t3.ships, D = this.dynB || (this.dynB = []), WA = this.wakeM.instanceMatrix.array; let nw = 0;
    for (const b of D) b.n = 0;
    if (L && L.length) { const pc = this.pc, n = pc.n, M = this.m4, Q = this.q4, E = this.e3, A = this.sA, B = this.sB, t = this.time;
      for (const s of L) {
        // 뱃길 끝의 반원에 가까워지면 속도를 줄이고(k: 1 곧은 길 → 0 도는 중) 물살도 짧아진다. 돌고 나면 다시 빨라진다
        const q2 = Math.PI * s.b, a2 = 2 * s.a, d0 = s.d, k = d0 < a2 ? Math.min(d0, a2 - d0) : d0 < a2 + q2 ? 0 : d0 < 2 * a2 + q2 ? Math.min(d0 - a2 - q2, 2 * a2 + q2 - d0) : 0, kk = g3step(0, 16, k), sp = s.sp * (0.4 + 0.6 * kk);
        s.d = (s.d + sp * dt) % s.per; s.vis = false;
        let j = s.i0 + Math.floor(camSeg / n) * n; if (j < camSeg - 260) j += n; if (j - camSeg > 560 || j - camSeg < -260) continue;
        const lap = Math.round((j - s.i0) / n), bk = this.bucket(s.k, s.v, 0, 'mv'); if (bk.n >= bk.cap) continue;
        this.shipAt(s, s.d, lap, A); this.shipAt(s, s.d + 0.8, lap, B);
        const vx = B.x - A.x, vz = B.z - A.z, il = 1 / (Math.hypot(vx, vz) || 1), yaw = Math.atan2(-vx, -vz), sz = this.info(s.k).size || [2, 3, 5];
        E.set(s.k === 'boat' ? 0.035 : 0, yaw, Math.sin(t * 1.3 + s.ph) * 0.05 + (s.k === 'sailboat' ? 0.09 : 0), 'YXZ'); Q.setFromEuler(E);
        M.compose(this.v1.set(A.x - this.ox, this.wl + Math.sin(t * 1.7 + s.ph) * 0.05, A.z - this.oz), Q, this.v2.set(1, 1, 1)); M.toArray(bk.a, bk.n++ * 16);
        s.x = A.x; s.z = A.z; s.vis = true;
        if (nw < 6 && this.q < 2) { const wl = clamp(s.sp * 3.2, 4, 17) * (0.22 + 0.78 * kk), ww = sz[0] * 1.7 + sp * 0.6, back = sz[2] * 0.3 + wl / 2;      // 물살
          E.set(0, yaw, 0, 'YXZ'); Q.setFromEuler(E); M.compose(this.v1.set(A.x - vx * il * back - this.ox, this.wl + 0.05, A.z - vz * il * back - this.oz), Q, this.v2.set(ww, 1, wl)); M.toArray(WA, nw++ * 16); }
      }
    }
    for (const b of D) { b.mesh.count = b.n; b.mesh.instanceMatrix.needsUpdate = true; }
    this.wakeM.count = nw; if (nw) this.wakeM.instanceMatrix.needsUpdate = true;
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
      o.colors = { jersey: r.color, helmet: r.helmet || '#22262c' }; if (o.fm) for (let L = 0; L < 2; L++) if (o.fm[L]) this.botColor(o, L);
    }
    return o;
  },
  // 봇은 한 덩이 모델로 그린다. 부품 17개를 따로 그리면 그리기 호출이 봇마다 34번인데(그림자까지), 무리는 끝까지 내 곁에서 달린다.
  // 앉아서·일어서서 페달을 돌리는 한 바퀴를 한 번만 구워 모든 봇이 함께 쓰고(모양이 같다) 색만 저마다 갖는다. L: 0 자세한 모델(가까이, 단계 0·PC 만), 1 단순한 모델
  bake(R, L) {
    const g = R.group, v = this.v1, nm = new THREE.Matrix3(), ms = [], W = R.wheels || [], keep = [g.position.clone(), g.rotation.clone(), g.parent]; g.traverse(m => { if (m.isMesh && m.geometry.attributes.normal) ms.push(m); });
    if (g.parent) g.parent.remove(g); g.position.set(0, 0, 0); g.rotation.set(0, 0, 0); let n = 0, ni = 0; for (const m of ms) { n += m.geometry.attributes.position.count; ni += m.geometry.index.count; }
    const ix = new (n > 65535 ? Uint32Array : Uint16Array)(ni), wh = new Float32Array(n * 2), C = { n, k: [[], []] };
    { let a = 0, b = 0; for (const m of ms) { const I = m.geometry.index, c = m.geometry.attributes.position.count, w = W.indexOf(m) + 1, ro = m.material.roughness == null ? 1 : m.material.roughness; for (let i = 0; i < I.count; i++) ix[b++] = I.getX(i) + a; for (let i = 0; i < c; i++, a++) { wh[a * 2] = w; wh[a * 2 + 1] = ro; } } }
    for (let st = 0; st < 2; st++) for (let k = 0; k < T3_POSES; k++) {
      R.update({ phase: k / T3_POSES * 6.2831853, lean: 0, stand: st, effort: 0.6, wheel: 0, steer: 0, dt: 0 }); g.updateMatrixWorld(true); const P = new Float32Array(n * 3), N = new Int8Array(n * 4); let a = 0;
      for (const m of ms) { const p = m.geometry.attributes.position, q = m.geometry.attributes.normal; nm.getNormalMatrix(m.matrixWorld);
        for (let i = 0; i < p.count; i++, a++) { v.fromBufferAttribute(p, i).applyMatrix4(m.matrixWorld); P[a * 3] = v.x; P[a * 3 + 1] = v.y; P[a * 3 + 2] = v.z; v.fromBufferAttribute(q, i).applyMatrix3(nm).normalize(); N[a * 4] = Math.round(v.x * 127); N[a * 4 + 1] = Math.round(v.y * 127); N[a * 4 + 2] = Math.round(v.z * 127); } }
      const c = i => new THREE.Vector3().setFromMatrixPosition((W[i] || g).matrixWorld);
      C.k[st].push({ p: new THREE.BufferAttribute(P, 3), n: new THREE.BufferAttribute(N, 4, true), c1: c(0), c2: c(1), ax: new THREE.Vector3().setFromMatrixColumn((W[0] || g).matrixWorld, 0).normalize() });
    }
    C.ix = new THREE.BufferAttribute(ix, 1); C.wh = new THREE.BufferAttribute(wh, 2); g.position.copy(keep[0]); g.rotation.copy(keep[1]); if (keep[2]) keep[2].add(g);
    return this.cyc[L] = C;
  },
  // 봇의 색을 한 덩이 모델에 옮긴다(부품을 구울 때와 같은 순서). 자세한 모델은 색을 입혀 볼 부품 모델 하나(donor)를 모두 함께 쓴다
  botColor(o, L) {
    const R = L ? o.obj : this.donor, c = o.fm[L].mesh.geometry.attributes.color; let a = 0; if (!L) R.setColors(o.colors);
    R.group.traverse(m => { if (!m.isMesh || !m.geometry.attributes.normal) return; const C = m.geometry.attributes.color, n = m.geometry.attributes.position.count; for (let i = 0; i < n; i++, a++) { if (C) c.setXYZ(a, C.getX(i), C.getY(i), C.getZ(i)); else c.setXYZ(a, 0.5, 0.5, 0.5); } }); c.needsUpdate = true;
  },
  bot(o, r, fade, L) {
    if (!L && !this.donor) this.donor = T3Rider.make({ lod: 0 }); const C = this.cyc[L] || this.bake(L ? o.obj : this.donor, L), N = T3_POSES, fm = o.fm || (o.fm = [null, null]); let F = fm[L];
    if (!F) {
      const ge = new THREE.BufferGeometry(), U = { uMix: { value: 0 }, uSt: { value: 0 }, uWr: { value: 0 }, uC1: { value: new THREE.Vector3() }, uC2: { value: new THREE.Vector3() }, uAx: { value: new THREE.Vector3(1, 0, 0) } };
      const mk = (m, dep) => { m.onBeforeCompile = s => { Object.assign(s.uniforms, U); s.vertexShader = T3_BOT_VS.head + (dep ? '' : T3_BOT_VS.nh) + s.vertexShader.replace('#include <begin_vertex>', T3_BOT_VS.pos); if (!dep) s.vertexShader = s.vertexShader.replace('#include <beginnormal_vertex>', T3_BOT_VS.nor); if (!dep && !L) s.fragmentShader = 'varying float vRg;\n' + s.fragmentShader.replace('#include <roughnessmap_fragment>', '#include <roughnessmap_fragment>\n roughnessFactor = vRg;'); }; m.customProgramCacheKey = () => dep ? 'botd' : 'bot' + L; return m; };
      const M = o => L ? new THREE.MeshLambertMaterial(o) : new THREE.MeshStandardMaterial(Object.assign({ metalness: 0 }, o));
      ge.setIndex(C.ix); ge.setAttribute('aWh', C.wh); ge.setAttribute('color', new THREE.BufferAttribute(new Float32Array(C.n * 3), 3)); ge.boundingSphere = new THREE.Sphere(new THREE.Vector3(0, 0.95, 0), 1.45);
      F = fm[L] = { U, ps: -1, A: mk(M({ vertexColors: true })), F: mk(M({ vertexColors: true, alphaHash: true })) }; const m = F.mesh = new THREE.Mesh(ge, F.A);
      m.customDepthMaterial = mk(new THREE.MeshDepthMaterial({ depthPacking: THREE.RGBADepthPacking }), 1); m.rotation.order = 'YXZ'; m.castShadow = true; this.riderG.add(m); this.botColor(o, L);
      if (!this.fadeP[L]) { const q = this.fadeP[L] = new THREE.Mesh(ge, F.F); q.visible = false; this.riderG.add(q); this.compiled = false; }      // 흩어지며 사라지는 재질을 미리 준비시키는 안 보이는 도형(달리는 중에 셰이더를 만들며 멈칫하지 않게)
    }
    const u = (((r.phase || 0) / 6.2831853) % 1 + 1) % 1 * N, i = Math.floor(u) % N, j = (i + 1) % N, f = u - Math.floor(u), s = r.stand > 0.99 ? 1 : r.stand > 0.01 ? r.stand : 0, A = C.k[s === 1 ? 1 : 0], B = C.k[s > 0 ? 1 : 0], U = F.U, ps = i + (s === 1 ? 200 : s > 0 ? 100 : 0);
    if (F.ps !== ps) { F.ps = ps; const g = F.mesh.geometry; g.setAttribute('position', A[i].p); g.setAttribute('aP2', A[j].p); g.setAttribute('aP3', B[i].p); g.setAttribute('aP4', B[j].p); g.setAttribute('normal', A[i].n); g.setAttribute('aN2', A[j].n); g.setAttribute('aN3', B[i].n); g.setAttribute('aN4', B[j].n); }
    const at = (t, c) => t.copy(A[i][c]).lerp(A[j][c], f).lerp(this.v2.copy(B[i][c]).lerp(B[j][c], f), U.uSt.value);
    U.uMix.value = f; U.uSt.value = s === 1 ? 0 : s; U.uWr.value = -((r.z / (T3Rider.WHEEL_R || 0.34)) % 6.2831853); at(U.uC1.value, 'c1'); at(U.uC2.value, 'c2'); at(U.uAx.value, 'ax').normalize();
    F.mesh.material = fade < 1 ? F.F : F.A; F.F.opacity = Math.max(0.02, fade); if (fm[1 - L]) fm[1 - L].mesh.visible = false; F.mesh.visible = true; return F.mesh;
  },
  botHide(o) { if (o.fm) for (const F of o.fm) if (F) F.mesh.visible = false; },
  unsnap(o) {      // 한 덩이 모델을 버린다. 함께 쓰는 모양은 남긴다
    if (o.fm) for (let L = 0; L < 2; L++) { const F = o.fm[L]; if (!F) continue; const m = F.mesh, g = m.geometry; this.riderG.remove(m); if (this.fadeP[L] && this.fadeP[L].geometry === g) { this.riderG.remove(this.fadeP[L]); this.fadeP[L] = null; } for (const a of Object.keys(g.attributes)) if (a !== 'color') g.deleteAttribute(a); g.setIndex(null); g.dispose(); F.A.dispose(); F.F.dispose(); m.customDepthMaterial.dispose(); }
    o.fm = null;
  },

  /* --- 한 프레임 --- */
  draw(v, hyFrac, f) {
    const rt = this.rt, pc = this.pc, n = pc.n, cam = this.cam, W = this.W, H = this.H, pt = this.pt, me = v.riders[0];
    this.time += Math.min(0.1, v.dt || 0.016) || 0.016;
    const ride = typeof Game !== 'undefined' ? Game.ride : null, ldt = v.dt > 0 ? Math.min(v.dt, 1.5) : !ride || ride.paused ? 0 : 0.016;      // 움직이는 것들의 시간: 주행 시간을 따르고 일시정지하면 멈춘다
    const pX = this.sqz(v.playerX * ROAD_W, this.riders[0] ? this.riders[0].sq || 0 : 0) / ROAD_W;      // 맞은편에서 차가 오면 라이더들이 오른쪽으로 붙는다(카메라도 함께)
    // 카메라: 내 라이더 6.2 m 뒤 2.5 m 위. 앞쪽 길을 바라보며 굽이를 따라 부드럽게 돈다
    // 다른 시점(T3_CAMS: 가까이·높이·옆에서)은 일시정지 메뉴의 「카메라」 버튼이나 C 키로 고른다
    let CM = T3_CAMS[this.camMode | 0] || T3_CAMS[0]; const meS = v.camZ + CAM_BACK;
    if (CM.auto) { let t = this.time % CM.auto.reduce((a, b) => a + b[1], 0), k = 0; while (t >= CM.auto[k][1]) t -= CM.auto[k++][1]; CM = T3_CAMS[CM.auto[k][0]]; } if (this.camWas !== CM) { this.camWas = CM; this.yaw = null; }
    const camS = meS - CM.back, c0 = this.at(camS, pt), cx0 = c0.x, cy0 = c0.y, cz0 = c0.z, ch = c0.h, sdX = !CM.side ? 0 : typeof Game !== 'undefined' && Game.ride && Game.ride.mode !== 'race' ? -CM.side : CM.side, camX = sdX ? clamp(pX * ROAD_W * 0.4 + sdX, -3.9, 3.9) : pX * ROAD_W * 0.7;      // 「옆에서」: 레이스는 왼쪽(맞은편 차로)에서, 차가 다니는 자유 라이드·워크아웃은 오른쪽 길섶에서 본다(차가 라이더 뒤로 지나간다)
    const a1 = this.at(meS + CM.ahead, pt), tgX = CM.side ? pX * ROAD_W * 0.85 : 0, tx = a1.x + Math.cos(a1.h) * tgX, tz = a1.z + Math.sin(a1.h) * tgX, ty = a1.y;      // 옆 시점은 내 라이더 쪽을 본다
    const camSeg = Math.floor(camS / SEG);
    if (Math.abs(cx0 - this.ox) + Math.abs(cz0 - this.oz) > 1500) this.rebase(cx0, cz0);
    const px = cx0 + Math.cos(ch) * camX - this.ox, pz = cz0 + Math.sin(ch) * camX - this.oz, py = cy0 + CM.h;
    let yaw = Math.atan2(tx - this.ox - px, -(tz - this.oz - pz));
    const lookTo = CM.ty === undefined ? (ty - cy0) / (CAM_BACK + 16) * 0.5 : (ty + CM.ty - py) / Math.max(1, Math.hypot(tx - this.ox - px, tz - this.oz - pz));      // 기본 시점은 수평 + 경사의 절반, 다른 시점은 라이더 앞의 한 점을 본다
    if (this.yaw == null) { this.yaw = yaw; this.look = CM.ty === undefined ? lookTo * 2 : lookTo; }
    let dy = yaw - this.yaw; while (dy > Math.PI) dy -= 2 * Math.PI; while (dy < -Math.PI) dy += 2 * Math.PI; this.yaw += dy * Math.min(1, (v.dt || 0.016) * 5);
    this.look += (lookTo - this.look) * 0.06;
    this.fovK = (this.fovK || 0) + (clamp(((v.speed || 0) - 8) / 9, 0, 1) - (this.fovK || 0)) * 0.03; this.roll = (this.roll || 0) + (clamp((me.lean || 0) * 0.3, -0.035, 0.035) - (this.roll || 0)) * 0.05;
    cam.position.set(px, py, pz); cam.fov = 2 * Math.atan(H / 2 / f / (CM.zoom || 1)) * 180 / Math.PI + this.fovK * 3.5; cam.aspect = W / H;      // 빠를수록 시야를 조금 넓힌다(속도감)
    cam.setViewOffset(W, H, 0, (0.5 - hyFrac) * H, W, H);      // 지평선을 화면의 hyFrac 높이에 둔다 (2D 화면과 같은 구도)
    cam.lookAt(px + Math.sin(this.yaw) * 30, py + this.look * 30, pz - Math.cos(this.yaw) * 30); cam.rotateZ(-this.roll); cam.updateProjectionMatrix();      // 굽이에서는 라이더와 함께 살짝 기운다
    // 지형 덩이: 필요한 것을 만들고(한 프레임에 2개까지), 벗어난 것은 버린다
    const cc = Math.floor(camSeg / T3_CH); let made = 0;
    for (let c = cc - T3_BACK; c <= cc + T3_AHEAD; c++) if (!this.chunks.has(c)) { if (made >= (this.chunks.size ? 2 : 99)) break; const g = this.chunk(c); this.chunks.set(c, g); this.world.add(g); made++; }
    for (const [c, g] of this.chunks) if (c < cc - T3_BACK - 1 || c > cc + T3_AHEAD + 1) { this.world.remove(g); g.traverse(o => { if (o.geometry) o.geometry.dispose(); }); this.chunks.delete(c); }
    for (const m of [this.matTf, this.matTe[0], this.matTe[1]]) if (m.map !== this.matT.map) { m.map = this.matT.map; m.needsUpdate = true; }
    for (const [c, g] of this.chunks) { const e = cc + T3_AHEAD - c; g.children[0].material = e < 2 ? this.matTe[Math.max(0, e)] : c > cc + 4 ? this.matTf : this.matT; } for (let e = 0; e < 2; e++) this.matTe[e].userData.end.value = -e - (v.camZ / (T3_CH * SEG) - cc);
    if (Math.abs(camSeg - this.fillAt) >= 5) this.fill(camSeg);
    this.carStep(v, ldt, camS, CM);
    // 라이더
    const tags = this.tags; tags.length = 0;
    for (let k = 0; k < v.riders.length; k++) {
      const r = v.riders[k], o = this.rider(k, r), g = o.obj.group, rel = r.z - me.z;
      { const want = this.carNear(r.z) ? 1 : 0, cur = o.sq || 0; o.sq = clamp(cur + clamp(want - cur, -0.45 * ldt, 0.9 * ldt), 0, 1); o.lx = this.sqz(r.x * ROAD_W, o.sq); }      // 차가 다가오면 1초쯤 걸려 오른쪽으로 붙고, 지나가면 천천히 제자리로
      // 카메라(6.2 m 뒤) 바로 앞을 가리는 라이더는 그리지 않는다. 무리와 나란히 달리면 그 경계에 오래 머물 수 있으므로, 0.3초쯤 흩어지듯 사라지고 0.7 m 더 앞으로 와야 다시 나타난다(깜빡이지 않게)
      const one = k > 0 && !r.ghost && !!o.obj.tris; if (o.obj.tris && one === !!g.parent) { if (one) this.riderG.remove(g); else this.riderG.add(g); }      // one: 한 덩이로 그리는 봇
      const hid = rel < -CM.hide + (o.hid ? 0.7 : 0); o.hid = hid; o.fd = o.fd == null || !one ? (hid ? 0 : 1) : clamp(o.fd + (hid ? -1 : 1) * Math.min(0.1, v.dt || 0.016) / 0.3, 0, 1); if (rel < -CM.hide - 1.4) o.fd = 0;
      if (o.fd <= 0 || rel > 450) { g.visible = false; this.botHide(o); continue; }
      const p = this.at(r.z, pt), lx = o.lx, X = p.x + Math.cos(p.h) * lx - this.ox, Y = p.y + 0.02, Z = p.z + Math.sin(p.h) * lx - this.oz;
      if (one) { o.hi = !this.lite && !this.mobile && rel < (o.hi ? 9.5 : 8); if (o.hi && !this.fadeP[1]) this.bot(o, r, 1, 1); const m = this.bot(o, r, o.fd, o.hi ? 0 : 1); m.position.set(X, Y, Z); m.rotation.set(Math.atan(p.g), -p.h, -(r.lean || 0) * 1.5); }
      else {
        g.visible = true; this.botHide(o);
        g.position.set(X, Y, Z); g.rotation.set(Math.atan(p.g), -p.h, 0);
        o.obj.update({ phase: r.phase, lean: (r.lean || 0) * 1.5, stand: r.stand || 0, effort: r.effort || 0.6, wheel: r.z / (typeof T3Rider !== 'undefined' && T3Rider.WHEEL_R || 0.34), steer: (r.lean || 0) * 0.5, dt: v.dt || 0.016 });
      }
      if (k > 0 && r.name && rel > -2 && rel < 150) {
        const q = this.v1.set(X, Y + 2.0, Z).project(cam);
        if (q.z < 1 && q.x > -1.1 && q.x < 1.1) tags.push({ r, rel, x: (q.x + 1) / 2 * W, y: (1 - q.y) / 2 * H, sc: f / Math.max(2, rel + CAM_BACK) });
      }
    }
    if (v.moto != null && this.has('motorbike')) {      // 레이스 선두 앞을 달리는 진행 오토바이
      if (!this.motoM) { this.motoM = new THREE.Mesh(this.geo('motorbike', 0, 0), this.spinMat(this.motoSp = { value: 0 })); this.motoM.castShadow = true; this.scene.add(this.motoM); }
      const rel = v.moto - me.z, m = this.motoM; m.visible = rel > -CM.hide && rel < 400;
      if (m.visible) { const p = this.at(v.moto, pt), lx = -0.1 * ROAD_W; m.position.set(p.x + Math.cos(p.h) * lx - this.ox, p.y + 0.02, p.z + Math.sin(p.h) * lx - this.oz); m.rotation.set(Math.atan(p.g), -p.h, 0); this.motoSp.value = (this.motoSp.value - 11 * ldt) % 6.2831853; }
    } else if (this.motoM) this.motoM.visible = false;
    if (v.quest) {      // 퀘스트 문: 대시·스피드 게이트·오르막 공략의 끝 지점에 서는 빛나는 문 (잘하고 있으면 초록)
      if (!this.gateG) {
        const g = this.gateG = new THREE.Group(), R0 = 4.3, c = document.createElement('canvas'); c.width = c.height = 128; const x = c.getContext('2d'), gr = x.createRadialGradient(64, 64, 8, 64, 64, 64);
        gr.addColorStop(0, 'rgba(255,255,255,0)'); gr.addColorStop(0.55, 'rgba(255,255,255,.05)'); gr.addColorStop(0.9, 'rgba(255,255,255,.4)'); gr.addColorStop(1, 'rgba(255,255,255,.95)'); x.fillStyle = gr; x.fillRect(0, 0, 128, 128);
        const tx = new THREE.CanvasTexture(c), mA = this.gateA = new THREE.MeshBasicMaterial({ map: tx, transparent: true, blending: THREE.AdditiveBlending, depthWrite: false, side: THREE.DoubleSide, fog: false }), mB = this.gateB = new THREE.MeshBasicMaterial({ fog: false });
        g.add(new THREE.Mesh(new THREE.CircleGeometry(R0, 40, 0, Math.PI), mA));
        g.add(new THREE.Mesh(new THREE.TorusGeometry(R0, 0.13, 8, 40, Math.PI), mB));
        const ln = new THREE.Mesh(new THREE.PlaneGeometry(R0 * 2, 0.7), mA); ln.rotation.x = -Math.PI / 2; ln.position.y = 0.05; g.add(ln);
        for (const sx of [-1, 1]) { const f = new THREE.Mesh(new THREE.ConeGeometry(0.28, 0.9, 6), mB); f.position.set(sx * R0, 0.45, 0); g.add(f); }
        g.traverse(o => { o.frustumCulled = false; }); this.scene.add(g);
      }
      const g = this.gateG, rel = v.quest.z - me.z; g.visible = rel > -8 && rel < 700;
      if (g.visible) { const p = this.at(v.quest.z, pt), k = 1 + 0.04 * Math.sin(this.time * 6), col = v.quest.ok ? 0x4dff9a : 0xffb428;
        g.position.set(p.x - this.ox, p.y, p.z - this.oz); g.rotation.set(0, -p.h, 0); g.scale.set(1, k, 1);
        this.gateA.color.set(col).multiplyScalar(1.6); this.gateB.color.set(col).multiplyScalar(2.4); }
    } else if (this.gateG) this.gateG.visible = false;
    for (let k = v.riders.length; k < this.riders.length; k++) if (this.riders[k]) { this.riders[k].obj.group.visible = false; this.botHide(this.riders[k]); }
    if (this.rotors.length) {      // 풍력발전기 날개
      const b = this.bucket('turbine:rotor', 0, 0), M = this.m4, Q = this.q4, E = this.e3; b.n = 0;
      for (const o of this.rotors) { E.set(0, o.th, this.time * 0.9 + o.ph, 'YXZ'); Q.setFromEuler(E); M.compose(this.v1.set(o.x, o.y, o.z), Q, this.v2.set(o.s, o.s, o.s)); M.toArray(b.a, b.n++ * 16); }
      b.mesh.count = b.n; b.mesh.instanceMatrix.needsUpdate = true;
    }
    if (this.anims && this.anims.length && this.q < 2) {      // 구경꾼은 뛰고, 깃발은 펄럭이고, 배는 흔들린다
      const t = this.time;
      for (const o of this.anims) { const a = o.b.a, w = o.w;
        if (o.t === 'bob') a[w + 13] = o.y + Math.max(0, Math.sin(t * 8.5 + o.ph)) * 0.1 * o.amp;
        else { const th = o.t === 'wave' ? o.th + Math.sin(t * 2.4 + o.ph) * 0.28 + Math.sin(t * 5.3 + o.ph * 2) * 0.07 : o.th, rl = o.t === 'sway' ? Math.sin(t * 1.3 + o.ph) * 0.05 : 0, c = Math.cos(th) * o.s, s = Math.sin(th) * o.s, cr = Math.cos(rl), sr = Math.sin(rl);
          a[w] = c * cr; a[w + 1] = sr * o.s; a[w + 2] = -s * cr; a[w + 4] = -c * sr; a[w + 5] = cr * o.s; a[w + 6] = s * sr; a[w + 8] = s; a[w + 9] = 0; a[w + 10] = c; if (o.t === 'sway') a[w + 13] = o.y + Math.sin(t * 1.7 + o.ph) * 0.05; }
        o.b.mesh.instanceMatrix.needsUpdate = true; }
    }
    this.liveDraw(v, ldt, camS, camSeg);
    this.birds(camSeg, me.z, ldt);
    // 따라다니는 것들: 하늘·먼 산·물·해(그림자)
    this.sky.position.copy(cam.position); this.backG.position.set(px, py - CAM_H, pz); this.skyU.uTime.value = this.time; this.grassU.value = this.time; this.rkO.value.set(this.ox % 260, this.oz % 260); this.cshO.value.set(this.ox + this.time * 3.2, this.oz + this.time * 1.3);
    if (this.partyEnd) {      // 완주 축하 색종이 (9초). 끝나면 코스의 공기 입자로 되돌린다
      const U = this.airU, left = this.partyEnd - this.time;
      if (left <= 0) { this.partyEnd = 0; U.uParty.value = 0; const A = this.P.air; this.air.visible = !!A; if (A) { this.air.geometry.setDrawRange(0, A.n); U.uCol.value.set(A.col).multiplyScalar(A.lit || 1.5); U.uSize.value = A.size; U.uFall.value = A.fall; U.uWind.value.set(A.wind[0], A.wind[1]); U.uRain.value = A.rain ? 1 : 0; } }
      else { U.uCam.value.copy(cam.position); U.uTime.value = this.time; U.uScale.value = f * ([1, 0.75, 0.6][this.q] || 1); U.uAmt.value = clamp(left / 2.5, 0, 1); this.air.visible = true; }
    } else
    if (this.airOn) { const U = this.airU, A = this.P.air; U.uCam.value.copy(cam.position); U.uTime.value = this.time; U.uScale.value = f * ([1, 0.75, 0.6][this.q] || 1); U.uAmt.value = A.high ? g3step(A.high, A.high + 0.22, (cy0 - rt.minE) / this.tc.span) : 1; this.air.visible = this.q < 2 && U.uAmt.value > 0.01; }
    if (this.water.visible) { this.water.position.set(Math.round(px / 64) * 64, this.wl, Math.round(pz / 64) * 64); this.waterU.uTime.value = this.time; this.waterU.uOff.value.set(this.ox % 1024, this.oz % 1024); this.waterU.uOg.value.set(this.ox, this.oz); }
    const mp = this.at(me.z, pt), sx = mp.x - this.ox, sz = mp.z - this.oz, sd = this.sunDir, fd = (this.shR || 46) - 24, fx = Math.sin(this.yaw) * fd, fz = -Math.cos(this.yaw) * fd;
    this.sun.target.position.set(sx + fx, mp.y, sz + fz); this.sun.position.set(sx + fx + sd.x * 200, mp.y + sd.y * 200, sz + fz + sd.z * 200); this.sun.target.updateMatrixWorld();
    const rd = this.rd;
    this.scene.fog.color.copy(this.fb && this.q === 0 ? this.fogL : this.fogT);
    if (!this.compiled) { this.compiled = true; rd.setRenderTarget(this.fb || null); rd.compile(this.scene, cam); }      // 쓸 셰이더를 한꺼번에 맡긴다: 그리면서 하나씩 준비하면 차례로 기다려야 한다
    if (this.fb) {      // 장면 → 밝은 곳만 1/4 크기로 → 가로·세로 흐림 두 번 → 합쳐서 화면에
      rd.setRenderTarget(this.fb); rd.render(this.scene, cam); this.tris = rd.info.render.triangles; this.calls = rd.info.render.calls;
      const A = this.fbA, B = this.fbB; this.mBright.uniforms.uPx.value.set(1 / this.fb.width, 1 / this.fb.height); this.pass(this.mBright, this.fb, A);
      for (let k = 0; k < 2; k++) { const s = k ? 2 : 1; this.mBlur.uniforms.uDir.value.set(s / A.width, 0); this.pass(this.mBlur, A, B); this.mBlur.uniforms.uDir.value.set(0, s / A.height); this.pass(this.mBlur, B, A); }
      this.mFinal.uniforms.tBloom.value = A.texture; this.mFinal.uniforms.uPx.value.set(1 / this.fb.width, 1 / this.fb.height); this.pass(this.mFinal, this.fb, null);
    } else { rd.setRenderTarget(null); rd.render(this.scene, cam); this.tris = rd.info.render.triangles; this.calls = rd.info.render.calls; }
  },
  // 원점을 카메라 근처로 옮긴다 (좌표가 커져 떨리는 것을 막는다)
  rebase(x, z) { this.ox = x; this.oz = z; for (const g of this.chunks.values()) g.position.set(g.userData.ax - x, 0, g.userData.az - z); this.fillAt = -1e9; }
};
