/* ===== 고급 3D 화면 (three.js, T3) =====
   길이 실제로 휘고 카메라가 따라 도는 진짜 3D. 지형은 길을 따라 100 m 덩이로 만들어 앞쪽 900 m 만 들고 있는다.
   - 길의 모양: 코스의 굽이값(rt.curve, 1/m)을 그대로 곡률로 보고 방위각을 쌓는다. 한 바퀴의 평균 곡률을 빼서
     한 바퀴 뒤에 같은 방향을 보게 한다 → 다음 바퀴는 같은 모양이 D 만큼 옮겨진 것.
   - 좌표: 길 기준 (칸 번호 i, 옆으로 om 미터) → 세계 좌표. 굽이 안쪽은 tanh 로 눌러서 지형이 접히지 않게 한다.
   - 큰 좌표에서 떨리지 않게 원점(origin)을 카메라 가까이로 옮겨 가며 그린다.
   모델은 T3Rider(04d-rider.js), T3Props(04e-props.js)가 있으면 쓰고, 없으면 단순한 도형으로 대신한다. */
const T3_NO = [4.42, 5.4, 7, 9.5, 13, 18, 25, 35, 48];                                             // 길 가까이: 2 m 마다 한 줄
const T3_FO = [48, 64, 84, 108, 136, 168, 205, 248, 298, 356, 424, 504, 600, 720], T3_FS = 5;       // 먼 곳: 10 m 마다 한 줄 (산이 뭉개지지 않게 옆으로 촘촘히)
const T3_CH = 50, T3_AHEAD = 9, T3_BACK = 1, T3_REAR = 5, T3_NEAR = 105, T3_NG = 3600, T3_NF = 700, T3_NC = 28, T3_CN = 21;   // 덩이 = 50칸(100 m), 앞 9덩이·뒤 1덩이, 105 m 안쪽 사물만 자세한 모델·그림자
// 풍경별: A 먼 산 높이(왼·오), sc 산 크기, pw 뾰족함, wood 먼 숲 색, rock 바위 색, water {to 건너편까지 거리, wl 물이 길보다 낮은 정도},
// trees 먼 나무, dens 한 칸·한쪽에 심는 수, sun [방위(도, 진행 방향 기준 오른쪽 +), 높이(도)], fog [시작, 끝], ridge 먼 산 실루엣 높이
const T3_TH = {
  river:   { flowers: ['#ffffff', '#ffd84a', '#f3a0cc'], A: [32, 36], sc: 260, pw: 1.3, wood: '#50823f', rock: '#857c6a', fields: ['#b0be5c', '#60964e', '#968458'], water: { to: 95, wl: 1.0 }, tuft: ['bush', 'bush', 'reed'], trees: ['tree', 'tree', 'tree2'], dens: 0.55, sun: [38, 46], sunC: '#fff2d8', sunI: 2.9, hemi: ['#cfe6ff', '#6f8f5a', 1.75], fog: [260, 860], ridge: [0.085, 0.045] },
  hills:   { cover: 0.24, air: { n: 150, col: '#e58a2e', size: 0.13, fall: 1.0, wind: [0.9, 0.3] }, flowers: ['#f48fc0', '#ffffff', '#d95fa8', '#ffd84a'], A: [64, 64], sc: 230, pw: 1.3, gr: ['#a59b4e', '#dcb65c', '#77743a'], wood: '#978c42', rock: '#8c7a5c', fields: ['#dcb454', '#98983f', '#bd8a50'], tuft: ['bushA', 'bushA', 'rock'], trees: ['treeA', 'treeB', 'tree'], dens: 0.5, sun: [-24, 15], sunC: '#ffbe78', sunI: 5.6, hemi: ['#d4d0e4', '#8a7450', 1.75], fog: [220, 840], ridge: [0.11, 0.06] },
  alpine:  { cover: 0.34, air: { n: 420, col: '#ffffff', size: 0.07, fall: 1.7, wind: [1.2, 0.4], high: 0.5, lit: 2.2 }, flowers: ['#ffffff', '#ffd84a', '#8f84f5'], A: [230, 230], sc: 380, pw: 1.7, wood: '#4c6e48', rock: '#7f8791', tuft: ['bush', 'rock', 'rock'], trees: ['pine', 'pine', 'pineS'], dens: 0.8, snow: true, sun: [-30, 50], sunC: '#fffaf0', sunI: 3.1, hemi: ['#cfe2ff', '#6c8470', 1.7], fog: [300, 880], ridge: [0.19, 0.10] },
  blossom: { air: { n: 300, col: '#ffd3e2', size: 0.1, fall: 0.75, wind: [0.7, 0.5], lit: 1.9 }, flowers: ['#ffe14a', '#ffffff', '#ffe14a'], A: [80, 80], sc: 220, pw: 1.3, wood: '#5b8a45', rock: '#857c6a', tuft: ['bush'], trees: ['treeC', 'treeF', 'treeC2', 'treeF'], dens: 0.8, sun: [34, 44], sunC: '#fff3e2', sunI: 2.9, hemi: ['#e2ecff', '#7c9a68', 1.8], fog: [240, 840], ridge: [0.10, 0.05] },
  forest:  { cover: 0.36, air: { n: 90, col: '#d9d06a', size: 0.11, fall: 0.8, wind: [0.5, 0.2] }, flowers: ['#ffffff', '#c9a0ff'], A: [100, 100], sc: 240, pw: 1.3, wood: '#416d33', rock: '#7b7466', tuft: ['bush', 'bush', 'rock'], trees: ['treeF', 'pine', 'treeF'], dens: 1.2, sun: [-36, 48], sunC: '#fff4dc', sunI: 2.9, hemi: ['#cfe6f4', '#587a50', 1.65], fog: [220, 800], ridge: [0.11, 0.06] },
  coast:   { flowers: ['#ffd400', '#ffd400', '#ffe95a', '#ffffff'], A: [76, 0], sc: 320, pw: 1.4, wood: '#668c48', rock: '#4a4c52', fields: ['#bac460', '#689e54', '#46484e'], water: { to: 1e9, wl: 2.2 }, tuft: ['bushA', 'bush', 'rockB'], trees: ['tree', 'treeP', 'bushA'], dens: 0.4, sun: [44, 40], sunC: '#fff6e0', sunI: 3.0, hemi: ['#cfe8ff', '#7a9468', 1.8], fog: [300, 900], ridge: [0.09, 0.0] },
  night:   { A: [0, 0], sc: 200, pw: 1, wood: '#18242c', rock: '#20242c', trees: null, dens: 0, sun: [30, 38], sunC: '#c2c8ee', sunI: 1.35, hemi: ['#646b9c', '#4d4148', 2.5], fog: [140, 620], ridge: [0, 0], night: true }
};
// 무늬 그림은 CPU 로 그린다(04d-kit·04e-props·04f-places 도 같다). 그래픽 칩에 맡기면 그리기 준비와 화소 되읽기를 기다리느라 첫 출발이 1초쯤 늦어진다
const T3_RD = { willReadFrequently: true };
const T3_SKY_VS = 'varying vec3 vDir; void main(){ vDir = position; gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0); gl_Position.z = gl_Position.w; }';      // 가장 먼 깊이에 붙인다: 앞의 것을 다 그린 뒤 빈 화소에만 칠한다
function T3_FAR(m) { m.onBeforeCompile = sh => { sh.vertexShader = sh.vertexShader.replace('#include <project_vertex>', '#include <project_vertex>\n gl_Position.z = gl_Position.w;'); }; m.customProgramCacheKey = () => 't3far'; return m; }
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
const T3_WATER_VS = 'varying vec3 vW;\n#include <fog_pars_vertex>\nvoid main(){ vec4 w = modelMatrix * vec4(position, 1.0); vW = w.xyz; vec4 mvPosition = viewMatrix * w; gl_Position = projectionMatrix * mvPosition;\n#include <fog_vertex>\n#ifdef USE_FOG\n vFogDepth = - mvPosition.z;\n#endif\n}';
// 물결은 미리 만든 그림(waveTex: 빨강·초록 = 기울기, 파랑 = 높이) 한 장을 31 m·9.7 m·2.7 m 세 크기로 돌려 겹쳐 읽는다. 큰 무늬(410 m)는 바람이 스치는 자리와 잔잔한 자리. 멀어지면 그림의 축소본이 알아서 잔물결을 뭉갠다
const T3_WAVE = [[31, 0.45, 1.1], [9.7, -0.62, 0.85], [2.7, 1.25, 0.5], [410, 0.2, 2.5]];      // [되풀이 거리 m, 돌린 각도, 흐르는 속도 m/s]
const T3_WATER_FS = 'uniform vec3 uDeep, uSky, uTop, uSunC, uSun; uniform sampler2D tW; uniform vec2 uO0, uO1, uO2, uO3; varying vec3 vW;\n#include <fog_pars_fragment>\n' +
  T3_WAVE.map((w, k) => 'const vec3 W' + k + ' = vec3(' + Math.cos(w[1]).toFixed(5) + ', ' + Math.sin(w[1]).toFixed(5) + ', ' + (1 / w[0]).toFixed(6) + ');').join('\n') + '\n' +
  'vec2 wu(vec3 w, vec2 o){ return vec2(vW.x * w.x + vW.z * w.y, vW.z * w.x - vW.x * w.y) * w.z + o; }\nvec2 ws(vec3 w, vec2 o, float b){ vec2 s = texture2D(tW, wu(w, o), b).rg * 2.0 - 1.0; return vec2(s.x * w.x - s.y * w.y, s.x * w.y + s.y * w.x); }\n' +
  'void main(){ vec3 V = cameraPosition - vW; float dist = length(V); V /= dist;\n' +
  '  float g = smoothstep(0.34, 0.66, texture2D(tW, wu(W3, uO3)).b * 0.6 + texture2D(tW, wu(W3, uO3) * 3.1 + 0.37).b * 0.4), k = 0.55 + 0.75 * g;\n' +
  '  vec2 s = (ws(W0, uO0, -0.6) * 0.34 + ws(W1, uO1, -0.6) * 0.40 + ws(W2, uO2, -0.3) * 0.42) * k / (1.0 + dist * 0.004);\n' +
  '  vec3 N = normalize(vec3(-s.x, 1.0, -s.y)); float nv = max(dot(N, V), 0.0), fr = 0.04 + 0.96 * pow(1.0 - nv, 4.0); vec3 R = reflect(-V, N), H = normalize(V + uSun); float nh = max(dot(N, H), 0.0);\n' +
  '  vec3 sky = mix(uSky, uTop, 0.75 * smoothstep(0.05, 0.75, abs(R.y))), deep = uDeep * (1.06 - 0.16 * g) * (1.0 + 0.55 * clamp(dot(s, uSun.xz), -0.3, 0.6));      // 해를 향한 물결 옆구리는 빛이 비쳐 밝다\n' +
  '  vec3 col = mix(deep, sky, clamp(fr * 0.94 + 0.05 - (g - 0.5) * 0.14 * smoothstep(20.0, 160.0, dist), 0.0, 1.0));\n' +
  '  col += uSunC * min(pow(nh, 420.0) * 2.4, 1.6) + uSunC * pow(nh, 48.0) * 0.10;\n' +
  '  gl_FragColor = vec4(col, 1.0);\n#include <tonemapping_fragment>\n#include <colorspace_fragment>\n#include <fog_fragment>\n}';

// 후처리(품질 0 에서만): 밝은 곳 번짐(블룸) + 가장자리 어둡게 + 색 보정. 장면을 반정밀 실수 버퍼에 그린 뒤 화면에 옮긴다
const T3_FS_VS = 'varying vec2 vUv; void main(){ vUv = uv; gl_Position = vec4(position.xy, 0.0, 1.0); }';
const T3_BRIGHT_FS = 'uniform sampler2D tMap; uniform vec2 uPx, uTh; varying vec2 vUv; void main(){ vec3 c = (texture2D(tMap, vUv + uPx * vec2(-1.0, -1.0)).rgb + texture2D(tMap, vUv + uPx * vec2(1.0, -1.0)).rgb + texture2D(tMap, vUv + uPx * vec2(-1.0, 1.0)).rgb + texture2D(tMap, vUv + uPx * vec2(1.0, 1.0)).rgb) * 0.25;\n' +
  '  float l = max(c.r, max(c.g, c.b)); gl_FragColor = vec4(min(c, vec3(6.0)) * smoothstep(uTh.x, uTh.y, l), 1.0); }';
const T3_BLUR_FS = 'uniform sampler2D tMap; uniform vec2 uDir; varying vec2 vUv; void main(){ vec3 c = texture2D(tMap, vUv).rgb * 0.227;\n' +
  '  c += (texture2D(tMap, vUv + uDir * 1.385).rgb + texture2D(tMap, vUv - uDir * 1.385).rgb) * 0.316; c += (texture2D(tMap, vUv + uDir * 3.231).rgb + texture2D(tMap, vUv - uDir * 3.231).rgb) * 0.0703; gl_FragColor = vec4(c, 1.0); }';
// 색감: 그늘은 조금 차갑게, 밝은 곳은 조금 따뜻하게. 후처리가 없는 단계 1~3(태블릿)에서도 같은 색이 나게 모든 재질의 마지막 색 보정에 함께 넣는다(T3.init)
const T3_GRADE = ' { float t3l = dot(color, vec3(0.2126, 0.7152, 0.0722)); color = max(mix(vec3(t3l), color, 1.03), 0.0) * mix(vec3(0.95, 0.99, 1.06), vec3(1.04, 1.0, 0.95), smoothstep(0.02, 0.9, t3l)); }\n';
// 계단 지우기(FXAA): 밝기가 크게 바뀌는 가장자리를 따라 이웃 화소를 섞는다. 나뭇잎·풀처럼 오려 낸 그림의 가장자리에 듣는다. 밝은 하늘이 어두운 가지를 덮지 않게 0~1 로 눌러 놓은 값(tq)으로 섞고 되돌린다
const T3_FINAL_FS = 'uniform sampler2D tMap, tBloom; uniform float uBloom, uVig, uSharp; uniform vec2 uPx; varying vec2 vUv; vec3 tq(vec2 u) { vec3 c = texture2D(tMap, u).rgb * 2.2; return c / (1.0 + max(c.r, max(c.g, c.b))); } void main(){ const vec3 W = vec3(0.299, 0.587, 0.114);\n' +
  '  vec3 m = tq(vUv), a = tq(vUv - uPx), b = tq(vUv + vec2(uPx.x, -uPx.y)), c = tq(vUv + vec2(-uPx.x, uPx.y)), d = tq(vUv + uPx); vec4 l = sqrt(vec4(dot(a, W), dot(b, W), dot(c, W), dot(d, W))); float lm = sqrt(dot(m, W)), l0 = min(lm, min(min(l.x, l.y), min(l.z, l.w))), l1 = max(lm, max(max(l.x, l.y), max(l.z, l.w))), eg = smoothstep(0.05, 0.14, l1 - l0);\n' +
  '  vec3 q0 = m, nb = (a + b + c + d) * 0.25; if (eg > 0.0) { vec2 v = vec2(l.z + l.w - l.x - l.y, l.x + l.z - l.y - l.w); v = clamp(v / (min(abs(v.x), abs(v.y)) + max((l.x + l.y + l.z + l.w) * 0.03125, 0.0078)), -6.0, 6.0) * uPx; vec3 e = 0.5 * (tq(vUv - v * 0.1667) + tq(vUv + v * 0.1667)), f = 0.5 * e + 0.25 * (tq(vUv - v * 0.5) + tq(vUv + v * 0.5)); float lf = sqrt(dot(f, W)); m = mix(m, lf < l0 || lf > l1 ? e : f, eg); }\n' +
  '  m = clamp(m + clamp(q0 - nb, -0.12, 0.12) * uSharp * (1.0 - 0.75 * eg), 0.0, 0.992); vec3 col = m / (1.0 - max(m.r, max(m.g, m.b))) / 2.2 + texture2D(tBloom, vUv).rgb * uBloom;\n' +      // 살짝 선명하게(가장자리는 빼고)
  '  vec2 q = vUv - 0.5; col *= 1.0 - dot(q, q) * uVig; \n' +
  '  gl_FragColor = vec4(col, 1.0);\n#include <tonemapping_fragment>\n#include <colorspace_fragment>\n}';

// 땅 무늬를 거리별로 다른 크기로 읽는다: 가까이 9 m, 중간 52 m, 멀리 290 m 되풀이. 같은 무늬 한 장이지만 먼 산에 점박이 되풀이 무늬가 생기지 않고, 가까운 풀밭에도 큰 얼룩이 진다
// 나무 밑에 쌓인 것: a 꽃나무·단풍나무 밑, b 그 밖의 나무 밑(흙과 마른 잎). 뒤의 숫자는 [나무가 없는 곳에도 흩어진 정도, 밑바탕까지 덮는 정도], z 무늬 한 장의 크기(m, 260 의 약수), f 멀리서(36 m 밖) 얼룩으로 덮는 정도
const T3_LITTER = {
  blossom: { a: ['#ffc6d9', 0.60, 0.12], b: ['#75623c', 0.30, 0.45], z: 1.625, f: 0.2 }, hills: { a: ['#d2782c', 0.55, 0.34], b: ['#b08a3c', 0.45, 0.35], z: 3.25 },
  forest: { a: ['#8a683c', 0.70, 0.62], b: ['#80603a', 0.70, 0.64], z: 3.25 }, alpine: { a: ['#7a6242', 0, 0.5], b: ['#7a6242', 0.35, 0.5], z: 3.25 }, coast: { a: ['#8c7c4e', 0, 0.4], b: ['#8c7c4e', 0.40, 0.4], z: 3.25 }
};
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
  '  float m = smoothstep(uRk.y, uRk.y + 0.07, st + (n - 0.5) * 0.34); diffuseColor.rgb = mix(diffuseColor.rgb * (1.0 - 0.35 * smoothstep(uRk.y - 0.10, uRk.y, st + (n - 0.5) * 0.34)), uRkC * (0.36 + 1.3 * max(k, 0.14 + 0.3 * k)), m);\n' +
  '  if (uLt.z > 0.0) { bool la = vLit > (uLtA.w > uLtB.w ? -0.02 : 0.0); vec4 lt = la ? uLtA : uLtB; float lw = clamp(abs(vLit) + lt.w * smoothstep(0.47, 0.60, n), 0.0, 1.0) * (1.0 - m);\n#ifdef T3_RKL\n   float lf = 0.5, lk = lw * uLt.w;\n#else\n' +
  '   float lf = texture2D(tRk, wp / uLt.z).b, lk = mix(smoothstep(-0.05, 0.05, lf - 1.02 + lw * 0.92), lw * uLt.w, smoothstep(9.0, 36.0, t3d));\n#endif\n' +
  '   diffuseColor.rgb = mix(mix(diffuseColor.rgb, lt.rgb * (0.48 + 0.3 * k), lw * (la ? uLt.x : uLt.y)), lt.rgb * (0.62 + 0.55 * lf), lk); }\n' +      // 낙엽·꽃잎: 가까이는 한 장씩, 멀리는 얼룩으로
  '  if (uRk.w > 0.0) { float e = (y - uRk.z) / uRk.w, c = smoothstep(0.42, 1.25, e), t = mix(0.86, 0.16, c) + 0.55 * smoothstep(0.16, 0.42, st) + (k - 0.5) * 0.18 * m;\n' +
  // 바람에 쌓인 눈의 굴곡: 해 쪽으로 조금 옮겨 읽은 높이와 견줘, 해를 등진 쪽은 푸른 그늘로 칠한다(하얀 종이처럼 평평해 보이지 않게)
  '   vec2 sd = vec2(0.7);\n#if NUM_DIR_LIGHTS > 0\n   sd = normalize(inverseTransformDirection(directionalLights[0].direction, viewMatrix).xz + 0.0001);\n#endif\n   float fs = smoothstep(60.0, 260.0, t3d), rl = (texture2D(tRk, wp / 52.0).g - texture2D(tRk, (wp + sd * 2.6) / 52.0).g) * 2.2 * (1.0 - fs) + (texture2D(tRk, wp / 260.0).g - texture2D(tRk, (wp + sd * 13.0) / 260.0).g) * 1.5 * fs;\n#ifndef T3_RKL\n   rl += (texture2D(tRk, wp / 13.0).g - texture2D(tRk, (wp + sd * 0.65) / 13.0).g) * 1.3 * (1.0 - smoothstep(25.0, 90.0, t3d));\n#endif\n' +
  '   vec3 sn = mix(vec3(0.80, 0.85, 0.91), vec3(0.40, 0.52, 0.74), smoothstep(0.03, -0.30, rl)) * (1.0 + 0.35 * clamp(rl, 0.0, 0.4)) * (0.94 + 0.12 * k) * mix(vec3(1.0), t3a * 1.12, 0.35 * nr);\n' +
  '   diffuseColor.rgb = mix(diffuseColor.rgb, sn, smoothstep(t - 0.035, t + 0.035, n) * step(0.4, e)); } }\n#endif';
// 물가: 물 높이 바로 위의 땅은 젖어 어둡고, 물과 만나는 선에는 물거품이 오르내린다. uWl: 물 높이, 물결 세기(0 물 없음, 1 강·호수, 1.8 바다), 시간
const T3_SHORE = '\n#ifdef USE_MAP\n if (uWl.y > 0.0) { float hw = vT3w3 - uWl.x; if (hw < 1.2) { vec2 sp = vT3w + uRkO; float sn = t3a.g - 0.75;\n' +
  '  float wv = 0.5 + 0.5 * sin(uWl.z * 0.9 + 1.7 * sin(sp.x * 0.14500) + 1.7 * sin(sp.y * 0.12083) + sp.x * 0.24166), up = uWl.y * (0.03 + 0.07 * wv) * max(0.15, 0.7 + 3.0 * sn);\n' +
  '  diffuseColor.rgb *= 1.0 - vec3(0.52, 0.49, 0.44) * (1.0 - smoothstep(0.12, 0.46, (hw + sn * 0.9) / uWl.y));\n' +
  '  diffuseColor.rgb = mix(diffuseColor.rgb, vec3(0.72, 0.78, 0.80), (1.0 - smoothstep(up * 0.4, up, hw)) * (uWl.y > 1.1 ? 0.85 : 0.4) * (1.0 - smoothstep(70.0, 200.0, t3d))); } }\n#endif';
// 풀포기가 바람에 흔들린다 (끝으로 갈수록 크게). 포기마다 박자가 다르다
const T3_TREE_SWAY = '#include <begin_vertex>\n#ifdef USE_INSTANCING\n float t3h = max(0.0, transformed.y - 0.3);\n float t3w = sin(uT * 1.1 + instanceMatrix[3].x * 0.31 + instanceMatrix[3].z * 0.23) + 0.4 * sin(uT * 2.3 + instanceMatrix[3].z * 0.7 + transformed.x * 3.0);\n transformed.x += t3w * 0.03 * t3h; transformed.z += t3w * 0.017 * t3h;\n#endif';
// 나무마다 잎 색을 조금씩 다르게(누런 연두 ~ 짙은 초록, 밝기). 크기·돌린 각도로 정해서 자리가 옮겨져도 그대로다. 줄기(붉은 갈색)와 눈은 건드리지 않는다
const T3_TREE_TINT = '#include <color_vertex>\n#if defined(USE_INSTANCING) && defined(USE_COLOR)\n { float t3a = fract(sin(dot(instanceMatrix[0].xyz, vec3(12.9898, 78.233, 37.719))) * 43758.5453), t3b = fract(t3a * 57.31);\n  float t3g = smoothstep(0.0, 0.05, vColor.g - max(vColor.r, vColor.b) * 1.05);\n  vColor.rgb *= mix(vec3(0.94 + 0.14 * t3b), vec3(0.82 + 0.5 * t3a * t3a, 0.86 + 0.32 * t3b, 0.72 + 0.5 * (1.0 - t3a)), t3g); }\n#endif';
// 나뭇잎 덩어리·바위의 면이 밋밋하지 않게 결을 입힌다: 모델 좌표(크기를 곱한 값)로 읽어서 원점이 옮겨져도 무늬가 미끄러지지 않는다. 멀리서는 밉맵이 평균(1배)으로 만든다
const T3_MOT_VS = '#include <project_vertex>\n#ifdef USE_INSTANCING\n vT3p = position * length(instanceMatrix[1].xyz);\n#endif';
const T3_MOT_FS = '#include <color_fragment>\n#ifdef T3_MOT\n { vec3 a = abs(cross(dFdx(vT3p), dFdy(vT3p))); vec2 u = a.y > max(a.x, a.z) ? vT3p.xz : a.x > a.z ? vT3p.zy : vT3p.xy;\n  float t = texture2D(tT3m, u * uT3m.x).r + 0.5 * texture2D(tT3m, u * uT3m.x * 0.31 + 0.37).r; diffuseColor.rgb *= 1.0 + (t - 0.75) * uT3m.y * (1.0 - 0.7 * smoothstep(0.3, 0.7, min(diffuseColor.g, diffuseColor.b))); }\n#endif';
// 풀은 제 법선 대신 심긴 땅의 기울기로 빛을 받는다(행렬의 가로·세로축이 땅을 따라 기울어 있다): 비탈의 풀이 땅보다 허옇게 뜨지 않는다
const T3_GN = '#include <defaultnormal_vertex>\n#ifdef USE_INSTANCING\n transformedNormal = normalMatrix * normalize(cross(instanceMatrix[2].xyz, instanceMatrix[0].xyz));\n#endif';
// 길섶의 짧은 풀: 카메라에서 멀어질수록 낮아져 땅으로 스민다(uCR: 낮아지기 시작하는 거리, 사라지는 거리)
const T3_CARP = '#include <begin_vertex>\n#ifdef USE_INSTANCING\n { float cd = length((modelViewMatrix * vec4(instanceMatrix[3].xyz, 1.0)).xyz), hi = step(0.05, transformed.y); transformed.y *= 1.0 - smoothstep(uCR.x, uCR.y, cd); transformed.x += hi * 0.022 * (sin(uT * 1.8 + instanceMatrix[3].x * 0.7 + instanceMatrix[3].z * 0.5) + 0.6 * sin(uT * 3.6 + position.z * 9.0 + instanceMatrix[3].z)); }\n#endif';
const T3_SWAY = '#include <begin_vertex>\n#ifdef USE_INSTANCING\n float t3w = sin(uT * 1.8 + instanceMatrix[3].x * 0.7 + instanceMatrix[3].z * 0.5) + 0.5 * sin(uT * 3.3 + instanceMatrix[3].z * 1.3);\n transformed.x += t3w * 0.17 * transformed.y * transformed.y; transformed.z += t3w * 0.07 * transformed.y * transformed.y;\n#endif';
// 공중에 날리는 것(벚꽃잎·낙엽·눈): 카메라 둘레 38×14×38 m 상자 안에서 되풀이되는 점들. 자리는 셰이더가 시간으로 계산한다
const T3_AIR_VS = 'uniform vec3 uCam, uVel; uniform float uTime, uSize, uFall, uScale, uRain, uParty; uniform vec2 uWind; varying float vA, vPh, vW; varying vec2 vD;\nvoid main(){ vec3 B = vec3(38.0, 14.0, 38.0), s = position; float ph = fract(s.x * 13.7 + s.z * 7.1) * 6.283;\n' +
  ' vec3 w = s * B; w.y -= uTime * uFall * (0.6 + fract(s.x * 7.3 + s.y * 3.1) * 0.8); w.xz += uWind * uTime + vec2(sin(uTime * 0.9 + ph), cos(uTime * 0.7 + ph * 1.7)) * 0.9 * (1.0 - uRain);\n' +
  ' vec3 l = mod(w - uCam + B * 0.5, B) - B * 0.5; l.y += 4.0; vec4 mv = viewMatrix * vec4(uCam + l, 1.0); gl_Position = projectionMatrix * mv;\n' +
  ' vA = smoothstep(19.0, 11.0, length(l)) * smoothstep(mix(1.2, 0.8, uRain) + uParty * 1.8, mix(3.6, 2.5, uRain) + uParty * 3.4, -mv.z); vPh = ph; gl_PointSize = uSize * uScale / max(mix(4.0, 0.5, uRain) + uParty * 2.5, -mv.z) * (0.7 + fract(ph * 3.3) * 0.6);\n' +
  ' if (uRain > 0.5) { vec3 q = (viewMatrix * vec4(vec3(uWind.x, -uFall, uWind.y) - uVel, 0.0)).xyz; vec2 d = q.xy * -mv.z + mv.xy * q.z; vD = d / max(length(d), 1e-3); float px = 1.25 * uScale / 900.0 / gl_PointSize; vW = min(0.035, px); vA *= mix(0.62, 1.0, clamp(px / 0.035, 0.0, 1.0)); } }';      // 꽃잎·눈은 카메라 코앞에서도 4 m 앞의 크기까지만(커다란 흰 얼룩이 된다). 색종이는 완주 사진을 가리지 않게 더 멀리서부터 옅어진다
const T3_AIR_FS = 'uniform vec3 uCol; uniform float uTime, uAmt, uRain, uParty; varying float vA, vPh, vW; varying vec2 vD;\nvoid main(){ if (uRain > 0.5) { vec2 p = vec2(gl_PointCoord.x - 0.5, 0.5 - gl_PointCoord.y); float w = abs(p.x * vD.y - p.y * vD.x) / vW, l = abs(dot(p, vD)) * 2.0; if (w > 1.0 || l > 1.0) discard; gl_FragColor = vec4(uCol, vA * uAmt * 0.62 * (1.0 - l) * (1.0 - w * w * 0.7)); return; }\n float a = vPh + uTime * (1.0 + fract(vPh * 1.7)) * 1.6, c = cos(a), s = sin(a); vec2 q = mat2(c, -s, s, c) * (gl_PointCoord - 0.5); q.y *= 1.5 + 1.3 * abs(sin(uTime * 2.3 + vPh * 2.0));\n' +
  ' if (dot(q, q) > 0.25 || (uParty < 0.5 && abs(q.y) < (q.x - 0.3) * 0.9)) discard; vec3 pc = uParty > 0.5 ? (0.6 + 0.5 * cos(6.283 * (fract(vPh * 0.61) + vec3(0.0, 0.33, 0.67)))) * 1.7 : uCol * (0.85 + 0.3 * fract(vPh * 5.1)) * (0.94 + 0.3 * q.x); gl_FragColor = vec4(pc, vA * uAmt);\n#include <tonemapping_fragment>\n#include <colorspace_fragment>\n}';

// 젖은 길에 떨어지는 빗방울 하나가 그리는 동그라미. m = 길 위 자리(m), z = 방울 하나가 차지하는 칸(m, 24 를 나누어떨어지게)
const T3_DROP = 'float t3drop(vec2 m, float z){ vec2 p = m / z, c = floor(p), f = p - c - 0.5; c.y = mod(c.y, 24.0 / z); float h = fract(sin(dot(c, vec2(12.9898, 78.233)) + z * 7.0) * 43758.5453), q = uWT * (0.9 + 0.7 * h) + h * 9.0, n = floor(q), k = q - n;\n' +
  ' vec2 o = (fract(sin(vec2(h * 91.7 + n * 3.17, h * 47.3 + n * 5.71)) * 4375.85) - 0.5) * 0.52; float d = length(f - o) * z; return step(0.45, fract(h * 13.7 + n * 0.379)) * (1.0 - k) * (1.0 - k) * smoothstep(0.016, 0.003, abs(d - k * 0.1)); }\n';
// 카메라 시점: back = 내 라이더 뒤로 몇 m, h = 길 위 높이, ahead·ty = 바라보는 점(라이더 앞 몇 m, 길 위 높이), side = 옆으로 비킨 거리, hide = 이보다 뒤에 있는 라이더는 안 그림(카메라를 가리므로)
// 시간대(settings.tod): 코스의 빛과 하늘만 바꾼다. 밤 코스에는 쓰지 않는다. el = 해 높이(도)
const T3_TOD = {
  morning: { name: '아침', sky: ['#7fb0e8', '#ffe6d6'], haze: '#f4e2da', cloud: '#fff3ec', sun3: '#ffe9c8', el: 19, sunC: '#ffe0b8', sunI: 2.8, hemi: ['#e0e6ff', '#7f8a70', 1.7], fog: [0.62, 0.86] },
  noon:    { name: '한낮', sky: ['#3f8fe0', '#bfe2f8'], haze: '#cfe6f3', cloud: '#ffffff', sun3: '#fff7d6', el: 54, sunC: '#fff6e4', sunI: 3.0, hemi: ['#cfe6ff', '#74926a', 1.75], fog: [1, 1] },
  fog:     { name: '안개', sky: ['#aab6bf', '#dfe5e8'], haze: '#dde3e6', cloud: '#eef1f2', sun3: '#f4f1e6', el: 40, sunC: '#f2ead8', sunI: 0.75, hemi: ['#dfe6ec', '#7d8a76', 2.6], fog: [0.1, 0.24] },
  rain:    { name: '비', sky: ['#56636f', '#98a4ae'], haze: '#a3aeb7', cloud: '#7e8a95', sun3: '#c8d0d6', el: 48, sunC: '#c9d3dc', sunI: 0.6, hemi: ['#c2ccd6', '#5f6a5a', 2.45], fog: [0.36, 0.5], road: 0.72, air: { n: 1500, col: '#e6eef5', size: 0.55, fall: 15, wind: [2.2, 0.6], lit: 1.15, rain: 1 } },
  sunset:  { name: '노을', sky: ['#e8743f', '#ffdca3'], haze: '#ffdcb0', cloud: '#ffd9c2', sun3: '#fff1c4', el: 12, sunC: '#ffc98a', sunI: 3.1, hemi: ['#dcd2e6', '#7a6a48', 1.75], fog: [0.85, 0.96] }
};
// 봇의 한 덩이 모델(T3.bake·bot): 페달 한 바퀴를 T3_POSES 장으로 구워 두고, 이웃한 두 장 사이와 앉기 ↔ 일어서기 사이를 꼭짓점 셰이더에서 이어 준다. 바퀴는 구운 자세에 돌아간 각도를 더한다(축과 가운데는 자세마다 다르다)
const T3_POSES = 12;
// 출발선에서 기다리는 자세: foot 1 = 오른발을 땅에 딛는다(없으면 왼발), phase = 페달에 올린 발이 앞쪽 위에 오는 크랭크 각도, low -1 = 바 위쪽을 잡는다, look = 고개를 왼쪽으로 돌린 각도. 홀수 번은 오른발이다(05-pack.js 의 phase 와 맞춘다)
const T3_WAIT = [{ phase: -0.7, look: 0.35 }, { phase: 2.4416, foot: 1, low: -1, look: -0.3 }, { phase: -0.7, low: -1, look: -0.08 }, { phase: 2.4416, foot: 1, look: 0.12 }];
const T3_BOT_VS = { head: 'attribute vec3 aP2, aP3, aP4;\nattribute vec3 aWh;\nuniform float uMix, uSt, uWr, uOpt;\nuniform vec3 uC1, uC2, uAx;\nvarying float vRg;\nvec3 whR(vec3 v) { return v * cos(uWr) + cross(uAx, v) * sin(uWr) + uAx * dot(uAx, v) * (1. - cos(uWr)); }\n',
  nh: 'attribute vec3 aN2, aN3, aN4;\n', nor: '#include <beginnormal_vertex>\n objectNormal = mix(mix(normal, aN2, uMix), mix(aN3, aN4, uMix), uSt); if (aWh.x > .5) objectNormal = whR(objectNormal);\n',
  pos: '#include <begin_vertex>\n vRg = aWh.y; transformed = mix(mix(position, aP2, uMix), mix(aP3, aP4, uMix), uSt); if (aWh.x > .5) { vec3 wc = aWh.x > 1.5 ? uC2 : uC1; transformed = wc + whR(transformed - wc); }\n if (aWh.z > .5 && mod(floor(uOpt / aWh.z + .01), 2.) < .5) transformed = vec3(0., .5, 0.);\n' };      // aWh: 몇 번 바퀴인지, 거칠기(자세한 모델에서 옷·자전거·헬멧의 광택이 다르다), 골라 붙이는 부품의 번호(이 선수가 안 쓰면 한 점으로 접어 감춘다)
// 내 라이더·고스트: 부품마다의 자리(행렬)를 받아 옮긴다. aBn = (몇 번 부품, 거칠기). %n 은 부품 수
const T3_WHOLE_VS = { head: 'attribute vec2 aBn;\nuniform mat4 uB[%n];\n', nor: '#include <beginnormal_vertex>\n objectNormal = mat3(uB[int(aBn.x + .5)]) * objectNormal;\n', pos: '#include <begin_vertex>\n transformed = (uB[int(aBn.x + .5)] * vec4(transformed, 1.)).xyz;\n' };
// 해 그림자 지도를 끈 단계(3)의 라이더 그림자(T3.lay): 같은 도형을 햇빛 방향으로 길바닥에 납작하게 눕힌다. uFp 바퀴 밑의 땅, uFn 땅의 위쪽, uFs 해가 있는 쪽, uFa 진하기. 몸에서 멀어질수록 옅다
const T3_LAY = { head: 'uniform vec3 uFp, uFn, uFs;\nvarying vec2 vLy;\n', pos: 'vec4 wq = modelMatrix * vec4(transformed, 1.0); wq.xyz -= uFs * (dot(wq.xyz - uFp, uFn) / dot(uFs, uFn)); vLy = wq.xz - uFp.xz;\n vec4 mvPosition = viewMatrix * wq; gl_Position = projectionMatrix * mvPosition;\n',
  fs: 'diffuseColor.a = uFa * (1.0 - 0.45 * smoothstep(0.4, 2.2, length(vLy)));\n' };
// 라이더의 빛: 풀밭에서 튀어 오르는 초록빛을 반으로 줄이고(살이 누렇게 뜬다), 몸의 가장자리에는 하늘빛이 옅게 스친다(어두운 옷도 길과 구분된다)
const T3_SKIN = s => { s.fragmentShader = s.fragmentShader.replace('#include <lights_fragment_begin>', '#include <lights_fragment_begin>\n#if defined( RE_IndirectDiffuse ) && NUM_HEMI_LIGHTS > 0\n irradiance = mix(irradiance, vec3(dot(irradiance, vec3(0.3333))), 0.55);\n { float rf = 1.0 - saturate(dot(geometryNormal, geometryViewDir)); rf *= rf; totalEmissiveRadiance += hemisphereLights[0].skyColor * rf * rf * (0.55 + 0.45 * dot(geometryNormal, hemisphereLights[0].direction)) * 0.07; }\n#endif'); };
const T3_CAMS = [
  { name: '기본', back: CAM_BACK, h: CAM_H, ahead: 16, hide: 3.6 },
  { name: '가까이', back: 3.7, h: 1.75, ahead: 14, ty: 1.0, hide: 1.2 },
  { name: '높이', back: 15, h: 7.5, ahead: 10, ty: 0.6, hide: 11 },
  { name: '옆에서', back: 5.2, h: 1.45, ahead: 3.2, ty: 0.95, side: -3.4, hide: 12, zoom: 1.45 },
  { name: '자동', auto: [[0, 40], [3, 10], [0, 30], [5, 10], [0, 30], [2, 10], [0, 30], [1, 12]] },      // 중계처럼 돌아가며: [시점 번호, 초]
  { name: '앞에서', front: 1, back: -4.7, h: 1.4, ahead: 0, ty: 1.12, lat: 2.7, bd: 5.4, hide: 99 }      // 4.7 m 앞에서 뒤돌아 나를 본다. bd = 카메라에서 나까지 거리(자동보다 뒤에 둔 것은 저장된 번호를 바꾸지 않으려고)
];
const T3_CAMNEXT = [1, 2, 3, 5, 0, 4];      // 카메라 단추로 넘어가는 순서: 기본 → 가까이 → 높이 → 옆에서 → 앞에서 → 자동
// 맞은편 차로의 차(자유 라이드·워크아웃): [나오는 간격 최소·최대(초), 속도 최소·최대(km/h), 차종 비율(c 승용차 · t 트럭 · b 버스)]. 코스 id 로 먼저 찾고 없으면 풍경으로 찾는다
const T3_TRAF = { night: [14, 32, 40, 55, 'cccccbt'], river: [20, 48, 50, 70, 'cccctb'], blossom: [22, 50, 45, 60, 'cccccb'], coast: [20, 48, 50, 70, 'cccctb'], hills: [24, 56, 50, 65, 'ccctt'], forest: [30, 64, 40, 55, 'ccccct'], alpine: [40, 80, 40, 55, 'cccctb'],
  hangang: 0, namsan: [28, 60, 40, 50, 'ccccb'], jirisan: [40, 80, 40, 50, 'cccct'], saemangeum: [18, 44, 55, 70, 'cccctt'] };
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
    // 그림자 가장자리: 기본 거르기(17번 읽기)는 가까운 그림자가 계단처럼 각진다. 3×3 칸 평균을 칸 사이에서 고르게 잇는 것으로 바꾼다. 그래픽 칩의 깊이 비교 읽기(sampler2DShadow, 한 번에 네 칸)를 써서 16칸을 네 번에 읽는다(shMap 이 만드는 깊이 그림 tShD)
    { const K = 'shadowmap_pars_fragment', s = THREE.ShaderChunk[K], a = s.indexOf('#if defined( SHADOWMAP_TYPE_PCF )'), b = s.indexOf('#elif defined( SHADOWMAP_TYPE_PCF_SOFT )'); if (a > 0 && b > a) THREE.ShaderChunk[K] = s.slice(0, a) + `#if defined( SHADOWMAP_TYPE_PCF )
      #define T3S( x, y ) textureLod( tShD, vec3( x, y, shadowCoord.z ), 0.0 )
      #ifdef T3_SH4
      shadow = T3S( shadowCoord.x, shadowCoord.y );
      #else
      vec2 ts = 1.0 / shadowMapSize, sp = shadowCoord.xy * shadowMapSize - 0.5, sb = floor( sp ), sf = sp - sb, wa = 2.0 - sf, wb = 1.0 + sf, ua = ( sb - 0.5 + 1.0 / wa ) * ts, ub = ( sb + 1.5 + sf / wb ) * ts;
      shadow = ( wa.y * ( wa.x * T3S( ua.x, ua.y ) + wb.x * T3S( ub.x, ua.y ) ) + wb.y * ( wa.x * T3S( ua.x, ub.y ) + wb.x * T3S( ub.x, ub.y ) ) ) / 9.0;
      #endif
      vec2 se = abs( shadowCoord.xy * 2.0 - 1.0 ); shadow = mix( shadow, 1.0, smoothstep( 0.92, 1.0, max( se.x, se.y ) ) );
    ` + s.slice(b); THREE.ShaderChunk[K] = '#if defined( USE_SHADOWMAP ) && defined( SHADOWMAP_TYPE_PCF )\n uniform highp sampler2DShadow tShD;\n#endif\n' + THREE.ShaderChunk[K]; }
    THREE.Object3D.prototype.onBeforeShadow = function (r, o, c, s, g, m) { if (r === T3.rd) m.colorWrite = false; };      // 그림자 지도에는 깊이만 쓴다
    this.photoChunks();      // 색 변환·안개(04c5-photo.js)
    { const K = 'shadowmap_pars_fragment', s = THREE.ShaderChunk[K]; if (!s.includes('shadowCoord.w > 0.0')) THREE.ShaderChunk[K] = s.replace('shadowCoord.x >= 0.0 &&', 'shadowCoord.w > 0.0 && shadowCoord.x >= 0.0 &&'); }
    let rd; try { rd = new THREE.WebGLRenderer({ canvas, antialias: true, alpha: false, powerPreference: 'high-performance' }); } catch (e) { return false; }
    if (!rd.capabilities.isWebGL2) { rd.dispose(); return false; }      // 셰이더가 WebGL2 문법을 쓴다 → 오래된 기기는 가벼운 3D 로
    if (!rd || !rd.getContext()) return false;
    this.rd = rd; this.canvas = canvas;
    { const f = rd.shadowMap.render; rd.shadowMap.render = (l, s, c) => { if (!rd.shadowMap.enabled || !l.length) return; if (this.manOn) this.manSh(1); f.call(rd.shadowMap, l, s, c); if (this.manOn) this.manSh(0); }; }
    rd.shadowMap.enabled = true; rd.shadowMap.type = THREE.PCFShadowMap;      /* 부드러운 그림자(PCFSoft)는 내장 그래픽에서 프레임의 1/4 을 먹었다 */ rd.toneMapping = THREE.ACESFilmicToneMapping; rd.toneMappingExposure = 1.0;
    const sc = this.scene = new THREE.Scene(); sc.fog = new THREE.Fog(0xffffff, 200, 800);
    this.cam = new THREE.PerspectiveCamera(54, 1.6, 0.5, 12000);
    this.hemi = new THREE.HemisphereLight(0xffffff, 0x556644, 1.6); sc.add(this.hemi);
    const sun = this.sun = new THREE.DirectionalLight(0xffffff, 3); sun.castShadow = true; sc.add(sun); sc.add(sun.target);
    sun.shadow.mapSize.set(2048, 2048); sun.shadow.normalBias = 0.02; sun.shadow.updateMatrices = sun.shadow.camera.updateProjectionMatrix = () => { };      // 그림자 지도의 눈은 프레임마다 shView 가 정한다
    // 하늘 (카메라를 따라다니는 큰 공)
    this.skyU = { uTop: { value: new THREE.Color() }, uHor: { value: new THREE.Color() }, uSun: { value: new THREE.Vector3(0, 1, 0) }, uSunC: { value: new THREE.Color() }, uCloud: { value: new THREE.Color() }, uCloudSh: { value: new THREE.Color() }, uTime: { value: 0 }, uNight: { value: 0 }, uCloudAmt: { value: 1 }, tCloud: { value: null } };
    this.sky = new THREE.Mesh(new THREE.SphereGeometry(9000, 32, 16), new THREE.ShaderMaterial({ uniforms: this.skyU, vertexShader: T3_SKY_VS, fragmentShader: T3_SKY_FS, side: THREE.BackSide, depthWrite: false, fog: false }));
    this.sky.renderOrder = 90; this.sky.frustumCulled = false; sc.add(this.sky); this.sky0 = this.sky.material;
    this.skyPU = { tSky: { value: null }, uFg: { value: 0 }, uK: { value: 1 }, uAz: { value: 0 }, uSun: { value: new THREE.Vector3(0, 1, 0) }, uSunC: { value: new THREE.Color() } }; this.skyP = new THREE.ShaderMaterial({ uniforms: this.skyPU, vertexShader: T3_SKY_VS, fragmentShader: T3_PSKY_FS, side: THREE.BackSide, depthWrite: false, fog: false });      // 하늘 사진
    // 물 (카메라를 따라다니는 큰 판)
    this.waterU = THREE.UniformsUtils.merge([THREE.UniformsLib.fog, { uDeep: { value: new THREE.Color() }, uSky: { value: new THREE.Color() }, uSunC: { value: new THREE.Color() }, uSun: { value: new THREE.Vector3(0, 1, 0) }, uTop: { value: new THREE.Color() }, tW: { value: null }, uO0: { value: new THREE.Vector2() }, uO1: { value: new THREE.Vector2() }, uO2: { value: new THREE.Vector2() }, uO3: { value: new THREE.Vector2() } }]);
    const wg = new THREE.PlaneGeometry(9000, 9000, 1, 1); wg.rotateX(-Math.PI / 2);
    this.water = new THREE.Mesh(wg, new THREE.ShaderMaterial({ uniforms: this.waterU, vertexShader: T3_WATER_VS, fragmentShader: T3_WATER_FS, fog: true })); this.water.frustumCulled = false; this.water.visible = false; sc.add(this.water); this.water0 = this.water.material;
    this.world = new THREE.Group(); sc.add(this.world);       // 지형 덩이
    this.propG = new THREE.Group(); sc.add(this.propG);       // 길가 사물
    this.riderG = new THREE.Group(); sc.add(this.riderG);
    this.backG = new THREE.Group(); sc.add(this.backG);       // 먼 산 실루엣
    // 밤 가로등: 등불(점)과 길바닥의 빛 웅덩이(납작한 판). 진짜 광원 대신 더하기 섞기로 그린다(가볍다)
    { const c = document.createElement('canvas'); c.width = c.height = 128; const g = c.getContext('2d', T3_RD), gr = g.createRadialGradient(64, 64, 0, 64, 64, 64);
      gr.addColorStop(0, 'rgba(255,255,255,1)'); gr.addColorStop(0.18, 'rgba(255,255,255,.55)'); gr.addColorStop(0.5, 'rgba(255,255,255,.14)'); gr.addColorStop(1, 'rgba(255,255,255,0)'); g.fillStyle = gr; g.fillRect(0, 0, 128, 128);
      const tx = new THREE.CanvasTexture(c), N = 160, pg = new THREE.BufferGeometry(); pg.setAttribute('position', new THREE.BufferAttribute(new Float32Array(N * 3), 3));
      const c2 = document.createElement('canvas'); c2.width = c2.height = 128; { const q = c2.getContext('2d', T3_RD), g2 = q.createRadialGradient(64, 64, 0, 64, 64, 64); for (let i = 0; i <= 12; i++) { const f = i / 12; g2.addColorStop(f, 'rgba(255,255,255,' + (Math.pow(1 - f, 3) * (0.16 + 0.84 * Math.exp(-f * f * 90))).toFixed(4) + ')'); } q.fillStyle = g2; q.fillRect(0, 0, 128, 128); }      // 가운데만 밝고 가장자리는 스르르 사라지는 빛무리
      this.glow = new THREE.Points(pg, new THREE.PointsMaterial({ map: new THREE.CanvasTexture(c2), size: 5.5, sizeAttenuation: true, transparent: true, blending: THREE.AdditiveBlending, depthWrite: false, color: new THREE.Color(0xffd9a0).multiplyScalar(2.2), fog: false })); this.glow.frustumCulled = false; this.glow.visible = false; sc.add(this.glow);
      const q = new THREE.PlaneGeometry(1, 1); q.rotateX(-Math.PI / 2);
      this.pool = new THREE.InstancedMesh(q, new THREE.MeshBasicMaterial({ map: tx, transparent: true, blending: THREE.AdditiveBlending, depthWrite: false, color: 0xffcf9a, opacity: 0.06, polygonOffset: true, polygonOffsetFactor: -4, polygonOffsetUnits: -4 }), N);
      this.pool.frustumCulled = false; this.pool.visible = false; this.pool.count = 0; sc.add(this.pool); this.nGlow = N; }
    // 먼 나무의 땅 그림자: 그림자 지도가 닿지 않는 곳(약 70 m 밖)의 나무·덤불 밑에 까만 얼룩을 깐다. 안개 속에서는 옅어진다
    { const c = document.createElement('canvas'); c.width = c.height = 64; const g = c.getContext('2d', T3_RD), gr = g.createRadialGradient(32, 32, 2, 32, 32, 32); gr.addColorStop(0, 'rgba(0,0,0,1)'); gr.addColorStop(0.5, 'rgba(0,0,0,.8)'); gr.addColorStop(1, 'rgba(0,0,0,0)'); g.fillStyle = gr; g.fillRect(0, 0, 64, 64);
      const q = new THREE.PlaneGeometry(1, 1); q.rotateX(-Math.PI / 2);
      const m = new THREE.MeshBasicMaterial({ map: new THREE.CanvasTexture(c), transparent: true, depthWrite: false, opacity: 0.3, color: 0x000000, polygonOffset: true, polygonOffsetFactor: -2, polygonOffsetUnits: -2 });
      const cv = (w, h, f) => { const e = document.createElement('canvas'); e.width = w; e.height = h; const x = e.getContext('2d', T3_RD), dot = (px, py, rx, ry, a) => { x.save(); x.translate(px, py); x.scale(rx, ry); const q = x.createRadialGradient(0, 0, 0, 0, 0, 1); q.addColorStop(0, 'rgba(255,255,255,' + a + ')'); q.addColorStop(0.55, 'rgba(255,255,255,' + a * 0.62 + ')'); q.addColorStop(1, 'rgba(255,255,255,0)'); x.fillStyle = q; x.fillRect(-1, -1, 2, 2); x.restore(); }; f(dot); return new THREE.CanvasTexture(e); };
      this.dapT = cv(128, 128, dot => { const r = rng(41); dot(64, 64, 54, 54, 0.55); for (let i = 0; i < 30; i++) { const a = r() * 6.283, d = Math.sqrt(r()) * 44, q = 8 + r() * 13; dot(64 + Math.cos(a) * d, 64 + Math.sin(a) * d, q, q * (0.7 + r() * 0.5), 0.36); } });      // 나무 그늘: 잎 뭉치마다 짙고 사이사이는 옅다
      this.rdbT = cv(32, 128, dot => { dot(16, 64, 9, 58, 0.34); dot(16, 33, 5.5, 13, 0.95); dot(16, 95, 5.5, 13, 0.95); });      // 라이더 밑: 길게 옅은 그늘 + 두 바퀴가 길에 닿은 자리만 진하게
      m.color.set(0x0b1322); m.toneMapped = false;      // 그늘에는 하늘빛이 남는다(새까맣지 않고 검푸르다)
      this.blN = { value: new THREE.Vector2(-1, 0) }; const fd = (m, u) => { m.onBeforeCompile = sh => { sh.fragmentShader = 'uniform vec2 uBn;\n' + sh.fragmentShader.replace('#include <fog_fragment>', '#ifdef USE_FOG\n gl_FragColor.a *= smoothstep(uBn.x, uBn.y, vFogDepth) * (1.0 - smoothstep(fogNear, fogFar, vFogDepth));\n#endif'); sh.uniforms.uBn = u; }; return m; };
      this.mvBm = fd(m.clone(), { value: new THREE.Vector2(-1, 0) }); fd(m, this.blN); m.map = this.dapT; m.polygonOffsetFactor = m.polygonOffsetUnits = -12;      // 먼 땅은 격자가 성겨서 실제 높이와 조금 다르다: 얼룩이 땅에 묻히지 않게 깊이를 넉넉히 당긴다      // 먼 나무의 얼룩은 그림자 지도가 옅어지는 만큼 짙어진다. 차·사람 밑의 얼룩은 가까이서도 그대로
      this.blobM = new THREE.InstancedMesh(q, m, 1600); this.blobM.frustumCulled = false; this.blobM.count = 0; this.blobM.renderOrder = 1; sc.add(this.blobM); }
    // 먼 비탈의 숲: 늘 카메라를 보는 그림판(세로축으로만 돈다). 삼각형 2개로 숲 한 덩이
    { const m = new THREE.MeshLambertMaterial({ map: this.groveTex() }); this.gvF = { value: new THREE.Vector2(600, 800) }; m.customProgramCacheKey = () => 't3gv';
      m.onBeforeCompile = sh => {
        sh.vertexShader = sh.vertexShader.replace('#include <uv_vertex>', '#include <uv_vertex>\n { float k = instanceMatrix[0][3], f = step(3.5, k); k -= 4.0 * f; vMapUv = vec2(mix(uv.x, 1.0 - uv.x, f) * 0.5 + 0.5 * mod(k, 2.0), uv.y * 0.5 + 0.5 * floor(k * 0.5 + 0.01)); }')
          .replace('#include <defaultnormal_vertex>', '#include <defaultnormal_vertex>\n transformedNormal = normalize(mat3(viewMatrix) * vec3(instanceMatrix[0][1], 1.0, instanceMatrix[0][2]));')
          .replace('#include <project_vertex>', ' vec3 t3r = normalize(vec3(viewMatrix[0][0], 0.0, viewMatrix[2][0])); vec3 t3o = instanceMatrix[3].xyz; t3o.y -= instanceMatrix[2][0] * max(smoothstep(uSk.x, uSk.y, instanceMatrix[2][1]), 1.0 - smoothstep(uSk.w, uSk.z, instanceMatrix[2][1])); vec4 mvPosition = viewMatrix * vec4(t3o + (t3r * position.x + vec3(0.0, position.y * t3l, 0.0)) * instanceMatrix[1][1], 1.0); gl_Position = projectionMatrix * mvPosition;');
        sh.uniforms.uFar = this.gvF; sh.uniforms.uSk = this.skU; sh.vertexShader = 'uniform vec2 uFar; uniform vec4 uSk; varying float vSn;\n' + sh.vertexShader.replace(' vec3 t3r = normalize(', ' vSn = instanceMatrix[1][3]; float t3l = (1.0 - smoothstep(uFar.x, uFar.y, -(viewMatrix * instanceMatrix[3]).z)) * smoothstep(uSk.w - 10.0, uSk.w + 80.0, instanceMatrix[2][1]); vec3 t3r = normalize(');      // 땅이 안개 속으로 투명해지는 거리에서는 숲도 함께 낮아져 사라진다(땅 없이 떠 있지 않게)
        sh.fragmentShader = 'varying float vSn;\n' + sh.fragmentShader.replace('#include <map_fragment>', ' vec4 t3t = texture2D(map, vMapUv); if (t3t.g < 0.42) discard; diffuseColor.rgb *= t3t.r * 2.0;')
          .replace('#include <color_fragment>', '#include <color_fragment>\n diffuseColor.rgb = mix(diffuseColor.rgb, vec3(0.56, 0.64, 0.72), vSn * smoothstep(0.36, 0.60, t3t.r) * 0.55);'); };      // 눈 쌓인 높이의 숲은 가지 위쪽이 하얗다
      const g = new THREE.PlaneGeometry(2, 1); g.translate(0, 0.5, 0); const M = this.groveM = new THREE.InstancedMesh(g, m, 2000); M.renderOrder = -20; M.setColorAt(0, new THREE.Color(1, 1, 1)); M.frustumCulled = false; M.count = 0; sc.add(M); }
    // 구름 그림자: 땅과 길 위를 천천히 지나가는 옅은 그늘 (맑은 날만). 세계 좌표로 읽으므로 길을 따라 늘어지지 않는다
    { const c = document.createElement('canvas'), S = 128; c.width = c.height = S; const g = c.getContext('2d', T3_RD), l = document.createElement('canvas'); l.width = l.height = S; const q = l.getContext('2d', T3_RD), r = rng(31); g.fillStyle = '#000'; g.fillRect(0, 0, S, S); q.fillStyle = '#fff';
      for (let i = 0; i < 9; i++) { const x = r() * S, y = r() * S, rx = 10 + r() * 20, ry = 7 + r() * 12, ro = r() * 3; for (const dx of [-S, 0, S]) for (const dy of [-S, 0, S]) { q.beginPath(); q.ellipse(x + dx, y + dy, rx, ry, ro, 0, 6.3); q.fill(); } }
      g.filter = 'blur(7px)'; g.drawImage(l, 0, 0); g.filter = 'none';
      const t = new THREE.CanvasTexture(c); t.wrapS = t.wrapT = THREE.RepeatWrapping; this.cshT = { value: t }; this.cshO = { value: new THREE.Vector2() }; this.cshU = { value: 0 }; }
    this.rkT = { value: null }; this.rkU = { value: new THREE.Vector4() }; this.rkC = { value: new THREE.Color() }; this.rkO = { value: new THREE.Vector2() }; this.wlU = { value: new THREE.Vector3() }; this.ltA = { value: new THREE.Vector4() }; this.ltB = { value: new THREE.Vector4() }; this.ltU = { value: new THREE.Vector4() };
    // 나무 그늘 지도: 그림자 지도에 담기지 않는 나무들의 그늘을 위에서 본 그림(512 m 마다 되풀이, 1 m 에 한 칸)에 찍어 두고 땅과 길이 제 자리에서 읽는다(fill). 얼룩 판을 땅 위에 띄우던 것은 비탈과 성긴 먼 땅에 묻혀 거의 안 보였다
    // 땅 셰이더는 텍스처를 이미 16장 가까이 쓴다(기기의 한도): 새 텍스처를 늘리지 않고 구름 그림자 그림의 G 칸에 함께 담는다(R = 구름)
    { const mk = () => { const e = document.createElement('canvas'); e.width = e.height = 512; return e; }, c = mk(), cr = mk(), sp = document.createElement('canvas'), sb = document.createElement('canvas'), x = cr.getContext('2d', T3_RD); x.drawImage(this.cshT.value.image, 0, 0, 512, 512); x.globalCompositeOperation = 'multiply'; x.fillStyle = '#f00'; x.fillRect(0, 0, 512, 512);
      for (const [e, col] of [[sp, '#0f0'], [sb, '#00f']]) { e.width = e.height = 128; const y = e.getContext('2d', T3_RD); y.drawImage(this.dapT.image, 0, 0); y.globalCompositeOperation = 'source-in'; y.fillStyle = col; y.fillRect(0, 0, 128, 128); }      // G = 그림자 지도에 안 담기는 나무, B = 담기는 나무(그림자 지도가 닿지 않는 땅에서만 읽는다)
      this.tshX = c.getContext('2d', T3_RD); this.tshX.drawImage(cr, 0, 0); this.tshR = cr; this.tshS = [sp, sb]; this.tshU = { value: new THREE.Vector4(0, 0, 0, 0) }; this.cshT.value.dispose(); const t = this.cshT.value = new THREE.CanvasTexture(c); t.wrapS = t.wrapT = THREE.RepeatWrapping; t.flipY = false; }
    const cloudSh = (sh, map) => { sh.uniforms.tT3c = this.cshT; sh.uniforms.uT3o = this.cshO; sh.uniforms.uT3c = this.cshU; sh.uniforms.uT3s = this.tshU;
      sh.uniforms.tRk = this.rkT; sh.uniforms.uRk = this.rkU; sh.uniforms.uRkC = this.rkC; sh.uniforms.uRkO = this.rkO; sh.uniforms.uWl = this.wlU; sh.uniforms.uLtA = this.ltA; sh.uniforms.uLtB = this.ltB; sh.uniforms.uLt = this.ltU; const gd = map === T3_GROUND_MAP;
      Object.assign(sh.uniforms, this.pgU()); if (!gd) sh.uniforms.uPA = this.pgU().uRA; sh.vertexShader = 'varying vec2 vT3w;\n' + (gd ? 'attribute vec4 aSk; varying vec3 vT3gn; varying float vT3w3, vLit;\n#ifdef T3_PH\n varying float vWb;\n#endif\n' : '') + sh.vertexShader.replace('#include <project_vertex>', '#include <project_vertex>\n { vec4 w = modelMatrix * vec4(transformed, 1.0); vT3w = w.xz;' + (gd ? ' vT3w3 = w.y; vT3gn = objectNormal; vLit = aSk.z;\n#ifdef T3_PH\n vWb = aSk.w;\n#endif\n' : '') + ' }');
      sh.fragmentShader = (gd ? 'varying vec3 vT3gn; varying float vT3w3, vLit; uniform sampler2D tRk; uniform vec4 uRk, uLtA, uLtB, uLt; uniform vec3 uRkC, uWl; uniform vec2 uRkO;\n' + T3_PG_PARS : T3_PR_PARS) + 'varying vec2 vT3w; uniform sampler2D tT3c; uniform vec2 uT3o; uniform float uT3c; uniform vec4 uT3s;\n' + sh.fragmentShader.replace('#include <normal_fragment_begin>', gd ? THREE.ShaderChunk.normal_fragment_begin.replace('gl_FrontFacing ? 1.0 : - 1.0', '1.0') : '#include <normal_fragment_begin>')
        .replace('#include <map_fragment>', '#ifdef T3_PH\n' + (gd ? T3_PG_MAP : T3_PR_MAP) + '#else\n' + map + '\n#endif').replace('#include <normal_fragment_maps>', gd ? T3_PG_NOR : T3_PR_NOR).replace('#include <color_fragment>', (gd ? '#ifdef T3_PH\n' + T3_PG_COL + '#else\n' + T3_ROCK_MAP + T3_SHORE + '\n#endif' : '#include <color_fragment>') + '\n diffuseColor.rgb *= 1.0 - uT3c * texture2D(tT3c, (vT3w + uT3o) / 620.0).r;\n { vec3 ts = texture2D(tT3c, (vT3w + uT3s.xy) / 512.0).rgb; float so = 1.0;\n#if defined(USE_SHADOWMAP) && NUM_DIR_LIGHT_SHADOWS > 0\n { vec4 sc = vDirectionalShadowCoord[0]; vec3 q = sc.xyz / sc.w; vec2 e = min(q.xy, 1.0 - q.xy); if (sc.w > 0.0 && q.z < 1.0) so = 1.0 - smoothstep(0.0, 0.05, min(e.x, e.y)); }\n#endif\n  diffuseColor.rgb *= mix(vec3(1.0), vec3(0.20, 0.25, 0.34), uT3s.z * max(ts.g, ts.b * so)); }'); };      // 그늘에는 햇빛이 빠지고 푸른 하늘빛만 남는다
    this.matT = new THREE.MeshLambertMaterial({ vertexColors: true, side: THREE.DoubleSide });      // 굽은 길에서는 땅의 줄이 서로 넘어가 뒤집힌 면이 생긴다: 양면으로 그려야 산에 구멍이 뚫리지 않는다(빛은 뒤집지 않는다)
    // 사진 화면에서는 카메라에서 멀수록(sdU) 산이 낮아진다: 옆으로 먼 산도 허공에서 끊기지 않는다
    this.sdU = { value: new THREE.Vector2(1e9, 2e9) }; const far1 = '#include <begin_vertex>\n float t3sk = aSk.x * smoothstep(uSd.x, uSd.y, distance((modelMatrix * vec4(position, 1.0)).xz, cameraPosition.xz)); transformed.y -= t3sk;';
    this.matT.onBeforeCompile = sh => { cloudSh(sh, T3_GROUND_MAP); sh.uniforms.uSd = this.sdU; sh.vertexShader = 'uniform vec2 uSd;\n' + sh.vertexShader.replace('#include <begin_vertex>', far1).replace('vT3w3 = w.y;', 'vT3w3 = w.y + t3sk;'); };
    // 먼 땅(400 m 밖 덩이): 안개에 거의 묻힌 곳부터 투명해져 배경 산으로 스며든다(땅이 끝나는 가장자리가 판처럼 잘려 보이지 않게)
    this.matTf = new THREE.MeshLambertMaterial({ vertexColors: true, transparent: true, side: THREE.DoubleSide, forceSinglePass: true });
    // 불러온 땅의 끝 300 m 에서는 산이 멀수록 낮아진다: 굽은 길에서 산허리가 칼로 자른 듯 끊기지 않고, 다가가는 동안 안개 속에서 서서히 솟는다
    this.skU = { value: new THREE.Vector4(1e9, 2e9, -1e9, -2e9) };      // 앞쪽 끝(시작, 끝)과 뒤쪽 끝(시작, 끝): 길을 따라 잰 거리
    this.matTf.onBeforeCompile = sh => { cloudSh(sh, T3_GROUND_MAP); sh.uniforms.uSk = this.skU; sh.uniforms.uSd = this.sdU; sh.vertexShader = 'uniform vec4 uSk; uniform vec2 uSd;\n' + sh.vertexShader.replace('#include <begin_vertex>', far1.replace('aSk.x * smoothstep(', 'aSk.x * max(max(smoothstep(uSk.x, uSk.y, aSk.y), 1.0 - smoothstep(uSk.w, uSk.z, aSk.y)), smoothstep(').replace('cameraPosition.xz));', 'cameraPosition.xz)));')).replace('vT3w3 = w.y;', 'vT3w3 = w.y + t3sk;'); sh.fragmentShader = sh.fragmentShader.replace('#include <fog_fragment>', '#include <fog_fragment>\n#ifdef USE_FOG\n gl_FragColor.a *= 1.0 - smoothstep(mix(fogNear, fogFar, 0.66), mix(fogNear, fogFar, 0.96), vFogDepth);\n#endif\n#ifdef USE_MAP\n gl_FragColor.a *= 1.0 - smoothstep(58.0, 79.0, abs(vMapUv.x));\n#endif'); };      // 옆 끝(720 m)에서도 서서히: 굽은 길에서는 거기가 산꼭대기일 수 있어 칼날처럼 잘려 보인다
    // 불러온 땅의 맨 끝 두 덩이(0·1 앞쪽, 2·3 뒤쪽): 길을 따라 끝 100 m 가 서서히 투명해진다(굽은 길에서 산이 칼로 자른 듯 끊겨 보이지 않게)
    this.matTe = [0, 1, 2, 3].map(() => { const m = new THREE.MeshLambertMaterial({ vertexColors: true, transparent: true, side: THREE.DoubleSide, forceSinglePass: true }), u = m.userData.end = { value: new THREE.Vector2(9, 1) }; m.customProgramCacheKey = () => 't3te';
      m.onBeforeCompile = sh => { this.matTf.onBeforeCompile(sh); sh.uniforms.uE = u; sh.fragmentShader = 'uniform vec2 uE;\n' + sh.fragmentShader.replace('#include <fog_fragment>', '#include <fog_fragment>\n#ifdef USE_MAP\n gl_FragColor.a *= 1.0 - smoothstep(-1.0, 0.0, uE.x + uE.y * vMapUv.y * 0.09);\n#endif'); }; return m; });
    // 길섶의 풀포기·들꽃: 잎은 양면으로 그리되 빛은 땅처럼 받게 한다(뒷면이 검게 죽지 않게 법선을 뒤집지 않는다)
    this.grassU = { value: 0 };
    this.matG = new THREE.MeshLambertMaterial({ vertexColors: true, side: THREE.DoubleSide });
    this.matF = this.matG.clone();      // 들꽃: 꽃잎만 인스턴스 색을 받고 줄기는 초록
    for (const fw of [false, true]) { const mg = fw ? this.matF : this.matG; mg.customProgramCacheKey = () => 't3g' + fw; mg.onBeforeCompile = sh => { sh.uniforms.uT = this.grassU; sh.vertexShader = 'uniform float uT;\n' + sh.vertexShader.replace('#include <begin_vertex>', T3_SWAY).replace('#include <defaultnormal_vertex>', T3_GN);
      T3Props.leafy(sh, false, fw); }; }
    this.carpU = { value: new THREE.Vector2(22, 40) }; this.matC = this.matG.clone(); this.matC.customProgramCacheKey = () => 't3gc';      // 짧은 풀
    this.matC.onBeforeCompile = sh => { sh.uniforms.uT = this.grassU; sh.uniforms.uCR = this.carpU; sh.vertexShader = 'uniform float uT; uniform vec2 uCR;\n' + sh.vertexShader.replace('#include <begin_vertex>', T3_CARP).replace('#include <defaultnormal_vertex>', T3_GN); T3Props.leafy(sh, false, false); };
    { const mk = (geo, cap, mt) => { const m = new THREE.InstancedMesh(geo, mt, cap); m.frustumCulled = false; m.receiveShadow = true; m.count = 0; m.setColorAt(0, new THREE.Color(1, 1, 1)); sc.add(m); return m; };
      this.grassM = mk(this.grassGeo(false), T3_NG, this.matG); this.flowerM = mk(this.grassGeo(true), T3_NF, this.matF); this.carpM = mk(this.carpGeo(), T3_NC * T3_CN * 2, this.matC); }
    // 길: 아스팔트 알갱이 요철(법선 지도)과 은은한 반사. 비 오는 날은 젖어서 하늘빛이 비친다(uWet)
    this.matR = new THREE.MeshPhongMaterial({ color: 0xffffff, specular: 0x1c1c1c, shininess: 24 });
    this.wetU = { value: 0 }; this.wetK = { value: new THREE.Vector4(0, 0, 0, -1) }; this.gvU = { value: 1 }; this.wetC = { value: new THREE.Color() };
    this.matR.onBeforeCompile = sh => { cloudSh(sh, '#include <map_fragment>\n#if defined(USE_MAP) && !defined(T3_NOD)\n { vec2 d = texture2D(tRd, vMapUv * vec2(5.0, 14.0)).rg - 0.5; diffuseColor.rgb *= 1.0 + mix(d.r * 0.85, d.g * 1.4, uGv * smoothstep(0.4188, 0.4226, abs(vMapUv.x - 0.5))); }\n#endif'); sh.uniforms.tRd = { value: this.stoneT || (this.stoneT = this.stoneTex()) }; sh.uniforms.uGv = this.gvU; sh.uniforms.uWet = this.wetU; sh.uniforms.uWetC = this.wetC; sh.uniforms.uWT = this.grassU; sh.uniforms.uWk = this.wetK; sh.uniforms.tEnv = T3Man.env.tEnv; sh.uniforms.uEaz = T3Man.env.uEaz;
      sh.fragmentShader = 'uniform float uWet, uGv, uWT; uniform vec3 uWetC; uniform vec4 uWk; uniform sampler2D tRd;\n' + T3_DROP + T3City.ENV + sh.fragmentShader.replace('#include <opaque_fragment>', '#ifdef T3_PH\n if (uWet > 0.3) {' + T3_PR_WET + '} else\n#endif\n {}\n if (uWet < 0.3 || uWk.w < - 0.5) outgoingLight += uWetC * uWet * pow(1.0 - max(dot(normalize(vViewPosition), normal), 0.0), 4.0);\n' +
        '#if defined(USE_MAP) && !defined(T3_NOD)\n if (uWet > 0.3 && uWk.w < - 0.5) { float dz = length(vViewPosition), k = smoothstep(19.0, 7.0, dz) * step(abs(vMapUv.x - 0.5), 0.46); if (k > 0.0) { vec2 m = vMapUv * vec2(8.84, 24.0); outgoingLight += uWetC * uWet * k * 0.6 * (t3drop(m, 0.5) + t3drop(m + 0.21, 0.375)); } }\n#endif\n#include <opaque_fragment>'); };
    { const N = 1500, a = new Float32Array(N * 3), r = rng(8); for (let i = 0; i < a.length; i++) a[i] = r(); const g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.BufferAttribute(a, 3));
      this.airU = { uCam: { value: new THREE.Vector3() }, uVel: { value: new THREE.Vector3() }, uTime: { value: 0 }, uSize: { value: 0.1 }, uFall: { value: 1 }, uScale: { value: 500 }, uWind: { value: new THREE.Vector2() }, uCol: { value: new THREE.Color() }, uAmt: { value: 1 }, uRain: { value: 0 }, uParty: { value: 0 } };
      this.air = new THREE.Points(g, new THREE.ShaderMaterial({ uniforms: this.airU, vertexShader: T3_AIR_VS, fragmentShader: T3_AIR_FS, transparent: true, depthWrite: false, fog: false })); this.air.frustumCulled = false; this.air.visible = false; this.air.renderOrder = 5; sc.add(this.air); }
    this.matP = new THREE.MeshLambertMaterial({ vertexColors: true });
    this.cyc = [null, null]; this.fadeP = [null, null]; this.v1 = new THREE.Vector3(); this.v2 = new THREE.Vector3(); this.v3 = new THREE.Vector3(); this.pt = { x: 0, y: 0, z: 0, h: 0, g: 0 }; this.hq = { x: 0, z: 0 }; this.m4 = new THREE.Matrix4(); this.q4 = new THREE.Quaternion(); this.e3 = new THREE.Euler();
    this.fsCam = new THREE.OrthographicCamera(-1, 1, 1, -1, 0, 1); this.fsScene = new THREE.Scene();
    this.fsQuad = new THREE.Mesh(new THREE.PlaneGeometry(2, 2), null); this.fsQuad.frustumCulled = false; this.fsScene.add(this.fsQuad);
    const sm = (fs, u) => new THREE.ShaderMaterial({ uniforms: u, vertexShader: T3_FS_VS, fragmentShader: fs, depthTest: false, depthWrite: false, fog: false });
    this.mBright = sm(T3_BRIGHT_FS, { tMap: { value: null }, uPx: { value: new THREE.Vector2() }, uTh: { value: new THREE.Vector2(1, 1.8) } }); this.mBlur = sm(T3_BLUR_FS, { tMap: { value: null }, uDir: { value: new THREE.Vector2() } });
    this.mFinal = sm(T3_FINAL_FS, { tMap: { value: null }, tBloom: { value: null }, uBloom: { value: 0.55 }, uVig: { value: 0.55 }, uSharp: { value: 0.4 }, uPx: { value: new THREE.Vector2() } });
    this.hdr = rd.capabilities.isWebGL2 && (rd.extensions.has('EXT_color_buffer_float') || rd.extensions.has('EXT_color_buffer_half_float'));      // 없으면 후처리를 하지 않는다
    this.mobile = (navigator.maxTouchPoints || 0) > 0 && (/Android|iPhone|iPad|Mobile/i.test(navigator.userAgent || '') || (navigator.userAgentData && navigator.userAgentData.platform === 'Android') || matchMedia('(pointer:coarse)').matches);      // (큰 태블릿은 「데스크톱 사이트」로 열려 이름에 Android 가 없을 수 있다)
                       // 폰·태블릿은 후처리 없이, 그림자 지도를 작게
    for (const o of [sc, this.world, this.propG, this.riderG, this.groveM, this.blobM, this.pool, this.glow, this.grassM, this.flowerM, this.carpM, this.air]) o.matrixAutoUpdate = false;      // 늘 원점에 있는 것들: 프레임마다 자리를 다시 계산하지 않는다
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
  // 그림자 지도: 깊이 그림을 함께 두어 셰이더가 비교 읽기로 읽는다
  shMap(ms) {
    const L = this.sun.shadow; if (L.map && L.map.width === ms) return; L.mapSize.set(ms, ms); if (L.map) L.map.dispose(); const F = THREE.NearestFilter, d = new THREE.DepthTexture(ms, ms, THREE.UnsignedIntType);
    d.minFilter = d.magFilter = THREE.LinearFilter; d.compareFunction = THREE.LessEqualCompare; L.map = new THREE.WebGLRenderTarget(ms, ms, { minFilter: F, magFilter: F, depthTexture: d }); this.shDU.value = d;
  },
  quality(q) {
    this.q = q; if (!this.ok) return; this.compiled = false;
    const ms = q === 0 && !this.mobile && !this.lite ? 2048 : 1024; this.shMap(ms);
    if (q < 2) this.blN.value.set(34, 52); else this.blN.value.set(-1, 0);
    this.shD = ms === 2048 ? 60 : 48;      // 그림자 지도에 담는 거리(카메라에서 m)
    this.lvDef(); if (this.mobile || this.lite) this.carpU.value.set(13, 25); else this.carpU.value.set(22, 40); this.fillAt = -1e9;
  },
  // 단계마다 셰이더가 달라지는 것들
  lvDef() {
    const q = this.q; this.rd.shadowMap.enabled = this.sun.castShadow = q < 2;
    { const fine = q === 0 && !this.mobile && !this.lite; if (fine && !this.grainN && !this.photo) this.detailTex(); const old = fine && !this.photo; this.fine = fine; this.matR.normalMap = old ? this.grainN : null; this.matT.normalMap = old && !(this.P && this.P.night) ? this.lumpN : null; }      // 잔 요철은 가장 좋은 단계에서만
    this.matT.needsUpdate = this.matR.needsUpdate = this.matP.needsUpdate = this.matG.needsUpdate = this.matF.needsUpdate = this.matC.needsUpdate = true; this.gdDef(); for (const m of [this.matSw, this.matRk]) if (m) { m.defines = q < 2 ? { T3_MOT: 1 } : {}; m.needsUpdate = true; }
  },
  // 달리는 중에 단계를 바꿔야 할 때: 그 단계의 셰이더를 두 장에 하나씩 미리 만들어 둔다(한꺼번에 만들면 이 PC 에서 0.6초, 느린 태블릿에서는 몇 초씩 화면이 멈춘다). 다 되면 true
  warmLv(n) {
    const rd = this.rd, q0 = this.q, l0 = this.lite, set = (q, l) => { this.q = q; this.lite = l; }, q = Math.max(0, n - 1); let W = this.warmW;
    if (!W || W.n !== n || W.rt !== this.rt) {      // 그 단계에서 재질마다 무엇이 달라지는지 적어 둔다. sc: 빛의 상태를 따로 세는 겉옷(진짜 장면으로 하면 모든 재질을 매번 다시 살핀다)
      W = this.warmW = { n, rt: this.rt, i: 0, f: 0, L: [], D: new Map(), sc: Object.create(this.scene) }; this.scene.traverse(o => { if (o.material && !Array.isArray(o.material)) { W.L.push(o); W.D.set(o.material, null); } });
      set(q, n > 0); this.lvDef(); for (const m of W.D.keys()) W.D.set(m, [m.defines, m.normalMap]); set(q0, l0); this.lvDef(); return false;
    }
    if (W.f++ & 1) return false;
    if (W.i < W.L.length) {
      const P = rd.info.programs, k0 = P.length, sh = rd.shadowMap.enabled; let o; const one = { traverse(f) { f(o); }, traverseVisible() { } }; set(q, n > 0); rd.shadowMap.enabled = this.sun.castShadow = q < 2; rd.setRenderTarget(n ? null : this.fb || null);
      for (let k = 0; k < 24 && W.i < W.L.length && P.length === k0; k++) { o = W.L[W.i++]; const m = o.material, d = W.D.get(m), a = m.defines, b = m.normalMap; if (!d) continue; m.defines = d[0]; m.normalMap = d[1]; m.needsUpdate = true; rd.compile(one, this.cam, W.sc); m.defines = a; m.normalMap = b; m.needsUpdate = true; }
      set(q0, l0); rd.shadowMap.enabled = this.sun.castShadow = sh; return false;
    }
    for (const m of W.D.keys()) { const p = rd.properties.get(m).programs; if (p) for (const x of p.values()) if (!x.isReady()) return false; }
    this.warmW = null; return true;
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
    // fl: 출발선·구간 아치 둘레는 땅을 길 높이로 고른다(구경꾼·울타리·천막이 비탈에 서지 않게). 1 = 평평, 앞뒤 20 m 는 서서히
    const fl = new Float32Array(n), flat = (m, a, b) => { const c = Math.floor((((m % rt.len) + rt.len) % rt.len) / SEG); for (let d = a - 10; d <= b + 10; d++) { const i = (((c + d) % n) + n) % n; fl[i] = Math.max(fl[i], g3step(a - 10, a, d) * (1 - g3step(b, b + 10, d))); } };
    flat(0, -42, 19); for (const s of rt.def.timed || []) flat(s.start, s.type === 'kom' ? -18 : -26, 10);
    return rt.t3 = { n, px, pz, hd, ks, es, em, fl, dx: px[n] - px[0], dz: pz[n] - pz[0] };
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
    const rt = this.rt, P = this.P, pc = this.pc, n = pc.n; i = ((i % n) + n) % n; this.hM = 0;      // hM: 이 높이 가운데 먼 산이 차지하는 몫(길에서 90 m 밖부터). 불러온 땅의 끝에서는 그만큼 낮아진다(uSk)
    const o = Math.abs(om), right = om > 0, e = rt.elev[i]; if (o <= 4.42) return e; if (this.city) return e + 0.14;      // 밤 도심의 보도
    const fl = pc.fl[i] && o < 24 ? pc.fl[i] * (1 - g3step(9.8, 24, o)) : 0; if (fl >= 1) return e;      // 아치 둘레의 평평한 자리
    const w = this.xz(i, om, this.hq), wx = w.x, wz = w.z, bl = Math.min(150, n >> 1), b = i - (n - bl), sd = this.seed;
    const far = (sc, ox) => { const f = g3fbm(wx / sc + ox, wz / sc + sd); return b > 0 ? lerp(f, g3fbm((wx - pc.dx) / sc + ox, (wz - pc.dz) / sc + sd), b / bl) : f; };
    // 옆으로 멀어지면 굽은 길에서 여러 줄의 땅이 겹친다: 줄에서 잰 거리(o) 대신 가장 가까운 길까지의 실제 거리(oe)와 둘레 길들의 높이(ew)를 써서 겹친 땅이 같은 높이가 되게 한다(뿔 같은 봉우리·떠 있는 조각이 생기지 않게)
    let oe = o, ew = pc.es[i]; const fw = g3step(24, 90, o);
    if (fw > 0) { let m = 1e12, sw = 0, se = 0; for (let q = -240; q <= 240; q += 8) { let j = i + q, lx = 0, lz = 0; if (j < 0) { j += n; lx = -pc.dx; lz = -pc.dz; } else if (j >= n) { j -= n; lx = pc.dx; lz = pc.dz; } const ex = pc.px[j] + lx - wx, ez = pc.pz[j] + lz - wz, d2 = ex * ex + ez * ez, g = 1 / (d2 + 900), g2 = g * g; if (d2 < m) m = d2; sw += g2; se += g2 * pc.es[j]; } oe = lerp(o, Math.min(o, Math.sqrt(m)), fw); ew = lerp(ew, se / sw, fw); }
    const mount = A => A <= 0 ? 0 : A * g3step(40, 330, oe) * (1 - 0.8 * g3step(480, 720, oe)) * (Math.pow(far(P.sc, 0), P.pw) * 1.7 + 0.24 * g3step(140, 420, oe) * (1 - Math.abs(2 * far(P.sc * 0.3, 9.7) - 1)));
    const bump = (far(21, 3.3) - 0.5) * 2.2 * g3step(7, 40, oe) + (far(70, 6.1) - 0.5) * 9 * g3step(30, 160, oe);
    if (P.water && (right || P.water.both)) {
      const wl = this.wl, drop = Math.max(7, (e - wl) * 2.4 + 4), al = (sc, y) => { const f = g3noise(i * SEG / sc, y); return b > 0 ? lerp(f, g3noise((i - n) * SEG / sc, y), b / bl) : f; };      // 물가 선은 들쭉날쭉하게
      const ob = o < 5.6 || o > 40 ? o : o + ((al(13, right ? 5.7 : 2.9) - 0.5) * 3.6 + (al(4.3, right ? 8.2 : 1.4) - 0.5) * 1.3) * g3step(5.6, 8.6, o), bank = lerp(e - 0.12, wl - 3, g3step(5.2, 5.2 + drop, ob));
      if (o > P.water.to) return Math.max(bank, wl - 3 + g3step(P.water.to, P.water.to + 34, o) * 5.5 + mount(P.A[1]) * g3step(P.water.to + 6, P.water.to + 210, o) + bump * g3step(P.water.to + 10, P.water.to + 50, o));
      return lerp(bank, e, fl);
    }
    const sl = right ? rt.sr[i] : rt.sl[i];
    const bm = P.snow && o < 9.5 ? 0.62 * g3step(0.66, 0.8, (e - rt.minE) / Math.max(30, rt.maxE - rt.minE)) * g3step(4.42, 5.4, o) * (1 - g3step(5.4, 9.5, o)) * (0.45 + 1.1 * g3noise(i * SEG / 14, right ? 3.3 : 8.1)) : 0;      // 눈길: 치운 눈이 길가에 둑처럼 쌓여 있다
    const fr = g3step(220, 480, oe);      // 굽은 길에서는 먼 옆땅이 서로 겹친다: 높이를 넓게 고른 값으로 맞춰 여러 겹의 판으로 갈라져 보이지 않게
    const cut = this.photo && sl > 0.34 && o < 58 ? g3step(0.34, 0.76, sl) * g3step(5.4, 9, o) * (1 - g3step(34, 58, o)) : 0, rel = cut > 0 ? cut * ((far(4.7, 12.3) - 0.5) * 2.6 + (far(11, 17.1) - 0.5) * 3.4) : 0;      // 길을 내느라 깎은 비탈: 매끈한 판이 아니라 울퉁불퉁한 바위
    const mt = mount(P.A[right ? 1 : 0]); this.hM = mt * g3step(90, 240, oe) * (1 - fl);
    return lerp(lerp(lerp(e, ew, Math.max(g3step(30, 220, oe), g3step(6, 50, o - oe))), pc.em[i], fr) + sl * 52 * (1 - Math.exp(-(oe - 4.42) / 46)) * (1 - fr) + mt + bump + bm + rel, e, fl);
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
    if (this.gndC) this.gndC.k = -1; if (this.cpR) for (const s of this.cpR) s.j = NaN;      // 앞 코스에서 구해 둔 땅 높이와 짧은 풀은 버린다
    if (!this.ok) return;
    let P = T3_TH[rt.def.theme] || T3_TH.hills; if (rt.def.t3) P = Object.assign({}, P, rt.def.t3);      // 코스가 테마의 일부를 바꿔 쓸 수 있다(방조제: 양쪽이 바다)
    const C = c => new THREE.Color(c), tod = !P.night && typeof Store !== 'undefined' && T3_TOD[Store.d.settings.tod];
    if (tod) {      // 시간대를 골랐으면 빛·하늘·안개만 바꾼 사본을 쓴다 (땅·나무 색은 코스 그대로)
      P = Object.assign({}, P, { sun: [P.sun[0], tod.el], sunC: tod.sunC, sunI: tod.sunI, hemi: [tod.hemi[0], '#' + C(P.hemi[1]).lerp(C(tod.hemi[1]), 0.5).getHexString(), tod.hemi[2]], fog0: P.fog, fog: [P.fog[0] * tod.fog[0], P.fog[1] * tod.fog[1]] });
      th = Object.assign({}, th, { sky: tod.sky, haze: tod.haze, cloud: tod.cloud, sun: [th.sun[0], th.sun[1], tod.sun3] });
      if (tod.air) P.air = tod.air;      // 비
    }
    { const wet = !!(tod && tod.road); this.matR.color.setScalar(wet ? tod.road : 1); this.matR.specular.setScalar(wet ? 0.5 : th.night ? 0.2 : 0.11); this.matR.shininess = wet ? 90 : th.night ? 50 : 24;      // 비 오는 날은 젖은 길(어둡고 번들거린다)
      this.wetU.value = wet ? 0.55 : 0; this.wetC.value.set(th.sky[1]); this.cshU.value = th.night || P.night || (tod && (tod.road || tod.fog[0] < 0.3)) ? 0 : 0.24; }
    this.P = P; this.tod = tod ? Store.d.settings.tod : ''; this.compiled = false; T3Props.leafLit.value = P.night || th.night ? 0 : this.tod === 'rain' || this.tod === 'fog' ? 0.05 : 0.11;
    this.rt = rt; this.th = th; this.pc = this.path(rt); this.seed = hashStr(rt.id) % 977; this.wl = rt.minE - (P.water ? P.water.wl : 1);
    this.clear();
    { const hsl = {}, gr = C(th.grass[0]); gr.getHSL(hsl); gr.setHSL(hsl.h > 0.24 && hsl.h < 0.5 ? 0.24 + (hsl.h - 0.24) * 0.45 : hsl.h, hsl.s * 0.68, hsl.l);      // 풀색은 채도를 낮추고 청록보다 누런 초록 쪽으로 (형광빛이 돌지 않게)
      this.tc = { grass: gr, dry: gr.clone().lerp(C('#c9c06a'), 0.45), dark: gr.clone().lerp(C('#2a4a22'), 0.5), wood: C(P.wood), rock: C(P.rock), sand: C('#cbbc8e'), snow: C('#f4f8fc'), rockHi: C('#9b9d96'), alp: C('#93a056'), bed: C('#5d7f8a'), fields: P.fields ? P.fields.map(C) : null, span: Math.max(30, rt.maxE - rt.minE) };
      if (P.gr) { gr.set(P.gr[0]); this.tc.dry = C(P.gr[1]); this.tc.dark = C(P.gr[2]); }      // 가을 들녘: 마른 풀빛
      if (P.night) { gr.set('#8d94b0'); this.tc.dry = C('#9da3bd'); this.tc.dark = C('#7b82a0'); }
      this.v2c = new THREE.Color(); }
    // 빛·하늘·안개
    const az = P.sun[0] * Math.PI / 180, el = P.sun[1] * Math.PI / 180, sd = this.sunDir = new THREE.Vector3(Math.sin(az) * Math.cos(el), Math.sin(el), -Math.cos(az) * Math.cos(el)); this.sun.position.copy(sd).multiplyScalar(200); this.sun.target.position.set(0, 0, 0);
    this.sun.color.set(P.sunC); this.sun.intensity = P.sunI; this.hemi.color.set(P.hemi[0]); this.hemi.groundColor.set(P.hemi[1]); this.hemi.intensity = P.hemi[2];
    { const L = c => c.r * 0.2126 + c.g * 0.7152 + c.b * 0.0722, h = L(this.hemi.color) * P.hemi[2], s = L(this.sun.color) * P.sunI * sd.y; this.layA = 1 - Math.sqrt(h / (h + s)); }      // 눕힌 그림자의 진하기: 그늘에서는 햇빛이 빠지고 하늘빛만 남는다
    const haze = C(th.haze); this.scene.fog.color.copy(haze); const thick = tod && (tod.road || tod.fog[0] < 0.3); if (!P.night && P.fog[0] > 80 && !thick) this.scene.fog.color.lerp(C(th.sky[0]), 0.2);      // 먼 것은 하늘빛이 섞여 푸르스름하게(멀리 있는 건물이 산보다 하얗게 빛나지 않게)
    if (!P.night && !thick) this.scene.fog.color.lerp(C(th.far), 0.12); else if (tod && tod.fog[0] < 0.3) this.scene.fog.color.multiplyScalar(1.22);      // 짙은 안개: 묻힌 건물이 하늘보다 어두운 판으로 보이지 않게 하늘 밝기에 맞춘다
    this.fogL = this.scene.fog.color.clone();
    this.scene.fog.near = P.fog[0]; this.scene.fog.far = P.fog[1]; this.photoLight(rt, P, tod, th); this.blobM.material.opacity = clamp(this.layA * 0.92, 0.16, 0.52); this.tshU.value.z = P.night || th.night ? 0 : clamp(this.layA * 1.9, 0.2, 1);      // 먼 나무 밑 그늘의 진하기: 햇빛이 셀수록 짙다(흐린 날은 옅게)
    { const f = this.photo && P.fog0 || P.fog, m = this.photo && tod && tod.fog[0] < 0.3 ? 520 : 1e9; this.skF = this.photo ? [470, 790] : [580, 880]; this.sdU.value.set(this.photo ? f[1] - 250 : 1e9, this.photo ? f[1] - 80 : 2e9); if (this.photo) { this.scene.fog.near = f[1] - 266; this.scene.fog.far = f[1]; this.gvF.value.set(Math.min(m * 0.8, f[1] - 240), Math.min(m, f[1] - 110)); } else this.gvF.value.set(Math.min(m * 0.8, lerp(f[0], f[1], 0.66)), Math.min(m, lerp(f[0], f[1], 0.94))); } this.manEnv(rt, P, th); this.goodsLit();      // 사진 하늘에서는 공기의 맑기(uHz[5])가 따로 있어서 먼 땅과 숲을 날씨 때문에 일찍 지우지 않는다. 먼저 산이 낮아지고(skF), 숲이 작아져 사라지고(gvF), 그 뒤에 땅이 투명해진다(fog 의 0.66~0.96 = 끝의 90 m). 순서가 바뀌면 숲이 하늘에 떠 보인다
    const U = this.skyU; U.uTop.value.set(th.sky[0]); U.uHor.value.copy(haze).lerp(C(P.night ? '#5a4560' : th.sky[1]), P.night ? 0.55 : 0.35);      // 밤 도심은 지평선에 도시 불빛이 어린다
    U.uSun.value.copy(sd); U.uSunC.value.set(th.sun[2]); U.uNight.value = P.night ? 1 : 0;
    U.uCloud.value.set(th.cloud); U.uCloudSh.value.set(th.cloud).lerp(C(th.sky[0]), P.night ? 0.2 : 0.38); U.uCloudAmt.value = P.night ? 0.55 : 0.96; if (!this.photo) this.clouds(rt, P, sd, tod);
    this.water.visible = !!P.water; this.wlU.value.set(this.wl, !P.water ? 0 : rt.def.theme === 'coast' ? 1.8 : 1, 0);
    { const A = P.air, U = this.airU; this.partyEnd = 0; U.uParty.value = 0; this.air.visible = this.airOn = !!A; if (A) { this.air.geometry.setDrawRange(0, A.n); U.uCol.value.set(A.col).multiplyScalar(this.photo ? 0.85 : A.lit || 1.5); U.uSize.value = A.size; U.uFall.value = A.fall; U.uWind.value.set(A.wind[0], A.wind[1]); U.uRain.value = A.rain ? 1 : 0; } }
    if (P.water) { const W = this.waterU; W.uDeep.value.set((th.water || ['#3f7fae'])[0]).multiplyScalar(0.62); if (tod && (tod.road || tod.fog[0] < 0.3)) W.uDeep.value.lerp(C(tod.road ? '#3c4a50' : '#66777b'), 0.78);      // 비·안개: 물도 하늘처럼 잿빛이다
      W.uSky.value.copy(C(th.sky[1])).lerp(C(th.sky[0]), 0.2); W.uTop.value.copy(C(th.sky[0])); W.tW.value = this.waveT || (this.waveT = this.waveTex()); W.uSunC.value.set(th.sun[2]); W.uSun.value.copy(sd); }
    { const on = !P.night && rt.def.theme !== 'river' && !(P.water && P.water.both); if ((on || this.photo) && !this.rkT.value) this.rkT.value = this.rockTex(); this.rkU.value.set(on ? 1 : P.night ? 0 : 0.2, P.snow ? 0.17 : 0.21, rt.minE, P.snow ? Math.max(30, rt.maxE - rt.minE) : 0); this.rkC.value.set(P.rock).lerp(C('#a8a49a'), 0.45); }
    { const L = this.rkU.value.x > 0.5 && T3_LITTER[rt.def.theme], set = (u, a) => { const c = C(a[0]); u.value.set(c.r, c.g, c.b, a[1]); }; if (L) { set(this.ltA, L.a); set(this.ltB, L.b); this.ltU.value.set(L.a[2], L.b[2], L.z, L.f || 0.55); } else this.ltU.value.set(0, 0, 0, 0); }
    this.roadTex(th); this.groundTex(); { const old = this.fine && !this.photo; if (old && !this.grainN) this.detailTex(); const g = old ? this.grainN : null, w = old && !P.night ? this.lumpN : null; if (this.matR.normalMap !== g) { this.matR.normalMap = g; this.matR.needsUpdate = true; } if (this.matT.normalMap !== w) { this.matT.normalMap = w; this.matT.needsUpdate = true; } } this.backdrop(rt, th, P);
    if (this.matR.vertexColors !== !!P.night) { this.matR.vertexColors = !!P.night; this.matR.needsUpdate = true; } this.manInit(); this.buildProps(rt, P); this.liveReset();
    const p0 = this.at(0, this.pt); this.ox = p0.x; this.oz = p0.z; this.yaw = null; this.fillAt = -1e9; this.time = 0;
  },
  clear() {
    for (const c of this.chunks.values()) { this.world.remove(c); c.traverse(o => { if (o.geometry) o.geometry.dispose(); }); } this.chunks.clear(); this.unahead();
    for (const b of this.buckets.values()) { this.propG.remove(b.mesh); b.mesh.dispose(); } this.buckets.clear(); this.bGen = (this.bGen || 0) + 1; this._bk = null; this.dynB = []; if (this.anims) this.anims.length = 0;
    for (const s of this.singles.values()) { this.propG.remove(s); const d = s.userData.decal; if (d) { d.geometry.dispose(); d.material.map.dispose(); d.material.dispose(); } } this.singles.clear();
    while (this.backG.children.length) { const m = this.backG.children[0]; this.backG.remove(m); m.geometry.dispose(); if (m.material.map) m.material.map.dispose(); m.material.dispose(); }
  },
  // 도로 무늬: 아스팔트 + 갓길 + 흰 가장자리선 + 노란 점선. 가로 = 길 폭 8.84 m, 세로 = 12 m 되풀이
  // 높낮이 그림(밝을수록 높음)을 법선 지도로 바꾼다. 가장자리는 이어 붙는다
  normalFrom(c, k) {
    const S = c.width, H = c.height, src = c.getContext('2d', T3_RD).getImageData(0, 0, S, H).data, o = document.createElement('canvas'); o.width = S; o.height = H; const og = o.getContext('2d', T3_RD), im = og.createImageData(S, H), d = im.data;
    const hg = (x, y) => src[(((y + H) % H) * S + ((x + S) % S)) * 4];
    for (let y = 0; y < H; y++) for (let x = 0; x < S; x++) { const dx = (hg(x + 1, y) - hg(x - 1, y)) / 255 * k, dy = (hg(x, y + 1) - hg(x, y - 1)) / 255 * k, il = 1 / Math.hypot(dx, dy, 1), q = (y * S + x) * 4; d[q] = (-dx * il * 0.5 + 0.5) * 255; d[q + 1] = (dy * il * 0.5 + 0.5) * 255; d[q + 2] = (il * 0.5 + 0.5) * 255; d[q + 3] = 255; }
    og.putImageData(im, 0, 0); const t = new THREE.CanvasTexture(o); t.wrapS = t.wrapT = THREE.RepeatWrapping; t.anisotropy = Math.min(4, this.rd.capabilities.getMaxAnisotropy()); return t;
  },
  // 물결 그림(256², 사방이 이어진다): 바람 쪽(+x)으로 치우친 물결 40개를 겹치고, 마루는 뾰족하고 골은 넓적하게 다듬는다
  waveTex() {
    const S = 256, n = S * S, r = rng(77), h = new Float32Array(n), hx = new Float32Array(n), hz = new Float32Array(n), d = new Uint8Array(n * 4); let vh = 0, vs = 0;
    for (let w = 0; w < 40; w++) {
      const k = 2 * Math.pow(17, w / 39), a = (r() - 0.5) * 2.5, kx = Math.round(Math.cos(a) * k), kz = Math.round(Math.sin(a) * k), K = Math.hypot(kx, kz); if (!K) continue;
      const am = Math.pow(K, -1.3) * (0.7 + 0.6 * r()), ph = r() * 6.283, dx = 6.2831853 * kx / S, cd = Math.cos(dx), sd = Math.sin(dx);
      for (let z = 0, q = 0; z < S; z++) { let c = Math.cos(ph + 6.2831853 * kz * z / S), s = Math.sin(ph + 6.2831853 * kz * z / S); for (let x = 0; x < S; x++, q++) { h[q] += am * c; hx[q] -= am * kx * s; hz[q] -= am * kz * s; const e = c * cd - s * sd; s = s * cd + c * sd; c = e; } }
    }
    for (let q = 0; q < n; q++) vh += h[q] * h[q]; vh = 1 / Math.sqrt(vh / n);
    for (let q = 0; q < n; q++) { const e = Math.exp(0.45 * h[q] * vh); hx[q] *= e; hz[q] *= e; vs += hx[q] * hx[q] + hz[q] * hz[q]; } vs = 1 / Math.sqrt(vs / n) / 2.2;
    for (let q = 0; q < n; q++) { d[q * 4] = clamp(127.5 + 127.5 * hx[q] * vs, 0, 255); d[q * 4 + 1] = clamp(127.5 + 127.5 * hz[q] * vs, 0, 255); d[q * 4 + 2] = clamp(127.5 + 48 * h[q] * vh, 0, 255); d[q * 4 + 3] = 255; }
    const t = new THREE.DataTexture(d, S, S); t.wrapS = t.wrapT = THREE.RepeatWrapping; t.magFilter = THREE.LinearFilter; t.minFilter = THREE.LinearMipmapLinearFilter; t.generateMipmaps = true; t.anisotropy = Math.min(this.mobile ? 2 : 4, this.rd.capabilities.getMaxAnisotropy()); t.needsUpdate = true; return t;
  },
  // 잔 요철 두 장: 아스팔트 알갱이(grainN, 약 1.7 m 마다 되풀이)와 흙·풀밭의 올록볼록(lumpN, 1.8 m 마다)
  detailTex() {
    const mk = (S, f) => { const c = document.createElement('canvas'); c.width = c.height = S; const g = c.getContext('2d', T3_RD); g.fillStyle = '#808080'; g.fillRect(0, 0, S, S); f(g, S); return c; };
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
  // 가까이서만 보이는 알갱이(1.77×1.71 m 마다 되풀이): 빨강 = 아스팔트 골재, 초록 = 갓길 자갈. 멀어지면 축소본에서 고르게 섞여 저절로 사라진다
  stoneTex() {
    const S = 512, n = S * S, r = rng(57), a = new Float32Array(n).fill(96), b = new Float32Array(n).fill(70), d = new Uint8Array(n * 4); let ma = 0, mb = 0;
    const el = (T, x, y, rx, ry, an, v, al) => { const c = Math.cos(an), s = Math.sin(an), R = Math.max(rx, ry) + 1, m = Math.min(rx, ry), y1 = y + R, x1 = x + R;      // 타원 하나(가장자리는 부드럽게, 그림 끝에서는 반대쪽으로 이어진다). 캔버스로 그리는 것보다 훨씬 빠르다
      for (let j = Math.floor(y - R); j <= y1; j++) for (let i = Math.floor(x - R); i <= x1; i++) { const dx = i - x, dy = j - y, u = (dx * c + dy * s) / rx, w = (dy * c - dx * s) / ry, k = clamp((1 - Math.sqrt(u * u + w * w)) * m + 0.5, 0, 1) * al; if (k > 0) { const q = ((j & 511) << 9) | (i & 511); T[q] += (v - T[q]) * k; } } };
    for (let i = 0; i < 10000; i++) { const R = 0.7 + r() * r() * 2.4; el(a, r() * S, r() * S, R, R, 0, 84 + r() * 120, 1); }
    for (let i = 0; i < 3800; i++) { const R = 1.6 + r() * r() * 7.5, sq = R * (0.6 + r() * 0.36), an = r() * 6.283, x = r() * S, y = r() * S; el(b, x + 1.1, y + 1.3, R, sq, an, 20, 0.5); el(b, x, y, R * 0.94, sq * 0.94, an, 84 + r() * 104, 1); el(b, x - R * 0.2, y - R * 0.22, R * 0.5, sq * 0.5, an, 255, 0.15); }
    for (let q = 0; q < n; q++) { ma += a[q]; mb += b[q]; } ma = 127.5 - ma / n; mb = 127.5 - mb / n;      // 평균을 가운데(0.5)로: 길의 밝기는 그대로 두고 알갱이만 얹는다
    for (let q = 0; q < n; q++) { d[q * 4] = clamp(a[q] + ma, 0, 255); d[q * 4 + 1] = clamp(b[q] + mb, 0, 255); d[q * 4 + 2] = 127; d[q * 4 + 3] = 255; }
    const t = new THREE.DataTexture(d, S, S); t.wrapS = t.wrapT = THREE.RepeatWrapping; t.magFilter = THREE.LinearFilter; t.minFilter = THREE.LinearMipmapLinearFilter; t.generateMipmaps = true; t.anisotropy = Math.min(this.mobile ? 1 : 2, this.rd.capabilities.getMaxAnisotropy()); t.needsUpdate = true; return t;
  },
  // 땅 무늬: 밝기만 살짝 다른 부드러운 얼룩 (꼭짓점 색에 곱해진다). 9 m 마다 되풀이
  groundTex() {
    if (this.photo) { this.gTex = null; this.gNt = 'p'; if (this.matT.map !== this.phA) { this.matT.map = this.phA; this.matT.needsUpdate = true; } return; }
    const nt = !!this.P.night; if (this.gTex && this.gNt === nt) return; this.gNt = nt; const old = nt ? this.pTex : this.gTexD; if (old) { this.gTex = this.matT.map = old; this.matT.needsUpdate = true; return; }
    if (nt) {      // 밤 도심: 보도블록(9 m 에 12장, 어긋나게 깐 판석)
      const S = 512, c = document.createElement('canvas'); c.width = c.height = S; const g = c.getContext('2d', T3_RD), r = rng(5), n = 12, k = S / n; g.fillStyle = '#8e8e92'; g.fillRect(0, 0, S, S);
      for (let y = 0; y < n; y++) for (let x = -1; x < n; x++) { const v = 205 + Math.floor((x < 0 ? 0.5 : r()) * 34), ox = (y % 2) * k / 2; g.fillStyle = 'rgb(' + v + ',' + v + ',' + (v + 5) + ')'; g.fillRect(x * k + ox + 1.5, y * k + 1.5, k - 3, k - 3); }
      for (let i = 0; i < 5000; i++) { g.fillStyle = r() < 0.5 ? 'rgba(255,255,255,.12)' : 'rgba(0,0,0,.12)'; g.fillRect(r() * S, r() * S, 1.6, 1.6); }
      const t = new THREE.CanvasTexture(c); t.colorSpace = THREE.SRGBColorSpace; t.wrapS = t.wrapT = THREE.RepeatWrapping; t.anisotropy = Math.min(8, this.rd.capabilities.getMaxAnisotropy()); this.gTex = this.pTex = this.matT.map = t; this.matT.needsUpdate = true; return;
    }
    const S = 512, mkc = () => { const c = document.createElement('canvas'); c.width = c.height = S; return c; }, c = mkc(), g = c.getContext('2d', T3_RD), r = rng(11);
    g.fillStyle = '#e2e2e2'; g.fillRect(0, 0, S, S);
    // 얼룩을 크기별로 따로 그린 뒤 한 장씩 통째로 흐려서 얹는다 (도형마다 흐리면 아주 느리다)
    const layer = (n, lo, hi, al, blur) => {
      const l = mkc(), q = l.getContext('2d', T3_RD);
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
    // 파란 칸: 흩어진 잎 조각(낙엽·꽃잎). 저마다 밝기가 달라 많이 쌓인 곳일수록 여러 장이 보인다
    { const c = document.createElement('canvas'), g = c.getContext('2d', T3_RD), r = rng(63), z = S / 512; c.width = c.height = S; g.fillStyle = '#000'; g.fillRect(0, 0, S, S);
      for (let k = 0; k < 3400; k++) { const x = r() * S, y = r() * S, a = r() * 6.283, l = (5 + r() * 5) * z, w = l * (0.42 + r() * 0.22), v = 60 + Math.floor(r() * 195); g.fillStyle = 'rgb(' + v + ',' + v + ',' + v + ')';
        for (const dx of [-S, 0, S]) for (const dy of [-S, 0, S]) { if (x + dx < -l || x + dx > S + l || y + dy < -l || y + dy > S + l) continue; const cx = Math.cos(a), sx = Math.sin(a), X = x + dx, Y = y + dy; g.beginPath(); g.moveTo(X - cx * l, Y - sx * l); g.quadraticCurveTo(X - sx * w * 1.5, Y + cx * w * 1.5, X + cx * l, Y + sx * l); g.quadraticCurveTo(X + sx * w * 1.5, Y - cx * w * 1.5, X - cx * l, Y - sx * l); g.fill(); } }
      const q = g.getImageData(0, 0, S, S).data; for (let k = 0; k < S * S * 4; k += 4) d[k + 2] = q[k]; }
    const t = new THREE.DataTexture(d, S, S, THREE.RGBAFormat); t.wrapS = t.wrapT = THREE.RepeatWrapping; t.magFilter = THREE.LinearFilter; t.minFilter = THREE.LinearMipmapLinearFilter; t.generateMipmaps = true; t.anisotropy = Math.min(4, this.rd.capabilities.getMaxAnisotropy()); t.needsUpdate = true; return t;
  },
  // 먼 산 실루엣 두 겹 (카메라를 따라다닌다 = 아주 먼 곳). 골짜기마다 옅은 음영이 지고 밑자락은 안개에 녹는다. 밤 도시는 창에 불 켜진 건물 띠
  backdrop(rt, th, P) {
    if (this.rangeP(rt, P)) return;
    const C = c => new THREE.Color(c), haze = this.fogL.clone(), seed = hashStr(rt.id) % 50;
    const ring = (R, amp, base, color, sd, snow, order, h0, h1) => {      // h0·h1: 밑과 꼭대기가 안개에 묻히는 몫
      if (amp <= 0) return;
      const r = rng(sd), ks = [1, 2, 3, 5, 8, 13, 21, 34, 55, 89, 144].map(k => ({ k, a: 1 / Math.pow(k, 0.9) * (0.5 + r()), p: r() * 6.283 })), N = 360, rows = [0, 0.22, 0.42, 0.6, 0.76, 0.9, 1], pos = [], col = [], idx = [];
      const fold = (a, f) => { const c = Math.cos(a), s = Math.sin(a); return (g3noise(c * 21 + f * 1.3 + sd, s * 21 - f * 0.9 + sd) - 0.5) * 1.1 + (g3noise(c * 58 - f * 2.1, s * 58 + f * 1.6 + sd) - 0.5) * 0.7; };      // 산줄기와 골의 음영(한 바퀴 이어지게 원 위에서 읽는다)
      const hzc = new THREE.Color(), ph = this.photo, day = ph ? (this.sun.color.g * this.sunDir.y + 0.9) / Math.PI : 0;
      const hAt = a => { let y = 0, s = 0; for (const q of ks) { y += q.a * Math.sin(a * q.k + q.p); s += q.a; } return base + amp * (0.5 + 0.5 * y / s * 2.2); };
      const cb = C(color), cs = C('#f4f8fc'); if (this.tod === 'rain' || this.tod === 'fog') cb.lerp(haze, 0.72);      // 비·안개에는 먼 산도 흐리게
      for (let i = 0; i <= N; i++) {
        const a = i / N * 6.2832, top = Math.max(0.01, hAt(a)) * R; if (ph) this.hzAt(a, haze);
        for (let k = 0; k < rows.length; k++) {
          const f = rows[k], y = k === 0 ? -0.06 * R : top * f; pos.push(Math.sin(a) * R, y, -Math.cos(a) * R);
          const c = (ph ? hzc.setRGB(0.034 * day, 0.046 * day, 0.026 * day) : cb).clone().multiplyScalar(1 + (ph ? 1 : 0.42) * fold(a, f)).lerp(haze, ph ? (h0 + (h1 - h0) * f) * 0.86 + 0.08 : h0 + (h1 - h0) * f); if (snow && f > 0.5) c.lerp(cs, clamp((top * f / R - snow) / 0.035, 0, 1) * (this.tod === 'rain' || this.tod === 'fog' ? 0.12 : 0.9)); col.push(c.r, c.g, c.b);
        }
        if (i < N) for (let k = 0; k < rows.length - 1; k++) { const a0 = i * rows.length + k, b0 = a0 + rows.length; idx.push(a0, b0, a0 + 1, a0 + 1, b0, b0 + 1); }
      }
      const g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3)); g.setAttribute('color', new THREE.Float32BufferAttribute(col, 3)); g.setIndex(idx);
      const m = new THREE.Mesh(g, T3_FAR(new THREE.MeshBasicMaterial({ vertexColors: true, fog: false, depthWrite: false, side: THREE.DoubleSide }))); m.renderOrder = 100 + order; m.frustumCulled = false; this.backG.add(m);
    };
    if (th.snow && this.rkT.value) this.snowRange(P.ridge[0], 35 + seed, th, P, haze); else ring(7000, P.ridge[0], 0.012, th.far, 11 + seed, th.snow ? P.ridge[0] * 0.62 : 0, -9, 0.9, 0.44);
    ring(5200, P.ridge[1], 0.004, th.near, 31 + seed, 0, -8, 0.86, 0.5);
    if (th.city && this.tod !== 'fog' && !this.photo) {      // 도시 실루엣 (밤에는 창에 불). 안개 낀 날에는 4 km 밖이 보이지 않는다(예전에는 앞의 땅에 가려져 건물 조각만 떠 보였다)
      const c = document.createElement('canvas'); c.width = 2048; c.height = 256; const g = c.getContext('2d', T3_RD), r = rng(5); let x = 0;
      while (x < c.width) {
        const bw = 14 + r() * 34, cl = 0.5 + 0.5 * Math.sin(x / c.width * 6.283 * 4 + 1), bh = c.height * (0.10 + r() * 0.5 * cl + 0.25 * cl);
        g.fillStyle = th.night ? mixHex('#141a3c', '#252b5c', r()) : mixHex('#6f8fae', th.haze, 0.55 + r() * 0.25); g.fillRect(x, c.height - bh, bw, bh);
        if (th.night) { for (let wy = c.height - bh + 5; wy < c.height - 4; wy += 8) for (let wx = x + 3; wx < x + bw - 3; wx += 6) if (r() < 0.32) { g.fillStyle = r() < 0.8 ? '#ffd98a' : '#bfe0ff'; g.fillRect(wx, wy, 3, 4); } }
        x += bw + (r() < 0.25 ? r() * 34 : 1);
      }
      const t = new THREE.CanvasTexture(c); t.colorSpace = THREE.SRGBColorSpace; t.wrapS = THREE.RepeatWrapping; t.repeat.set(3, 1);
      const R = 4200, hgt = R * (th.night ? 0.12 : 0.045), geo = new THREE.CylinderGeometry(R, R, hgt, 96, 1, true); geo.translate(0, hgt / 2 - R * 0.002, 0);
      const m = new THREE.Mesh(geo, T3_FAR(new THREE.MeshBasicMaterial({ map: t, alphaTest: 0.5, fog: false, depthWrite: false, side: THREE.BackSide }))); m.renderOrder = 93; m.frustumCulled = false; this.backG.add(m);
    }
  },

  // 눈 덮인 먼 산줄기(고갯길): 띠에 그린 실루엣이 아니라 높낮이가 있는 땅이다. 능선마다 해를 받는 쪽과 푸른 그늘이 갈리고, 가파른 곳에는 바위가 드러난다.
  // 카메라를 따라다니는 아주 먼 배경이라 깊이를 쓰지 않고 먼 줄부터 그린다
  snowRange(amp, sd, th, P, haze) {
    const C = c => new THREE.Color(c), N = this.mobile ? 360 : 512, M = this.mobile ? 17 : 24, K = M + 1, R0 = 2900, R1 = 6900, V = (N + 1) * K, pos = new Float32Array(V * 3), am = new Float32Array(V * 3), at = new Float32Array(V * 2), idx = [], sun = this.sunDir, thick = this.tod === 'rain' || this.tod === 'fog';
    const rid = (x, z) => { let s = 0, w = 1, q = 0.5; for (let o = 0; o < 5; o++) { const n = 1 - Math.abs(2 * g3noise(x + o * 17.3 + sd, z + o * 9.1) - 1), m = n * n * w; s += m * q; w = Math.min(1, m * 1.8); q *= 0.5; const t = x * 1.6 - z * 1.2; z = x * 1.2 + z * 1.6; x = t; } return s; };      // 능선이 살아 있는 잡음(0~1). 겹마다 방향을 돌린다
    for (let i = 0; i <= N; i++) { const a = i / N * 6.28318531, sn = Math.sin(a), cs = Math.cos(a);
      for (let k = 0; k < K; k++) { const r = lerp(R0, R1, k / M), v = i * K + k, x = sn * r, z = -cs * r, big = g3noise(sn * 2.1 + sd, cs * 2.1 + 5.5);
        pos[v * 3] = x; pos[v * 3 + 2] = z; pos[v * 3 + 1] = k ? amp * r * g3step(R0, R0 + 2500, r) * (0.10 + 1.25 * rid(x / 2300, z / 2300) * (0.6 + 0.85 * big)) : -0.06 * r; at[v * 2] = i / N * 26; at[v * 2 + 1] = pos[v * 3 + 1] / 1200; } }
    const p = (i, k, q) => pos[(((i % N) + N) % N * K + clamp(k, 0, M)) * 3 + q];
    for (let i = 0; i <= N; i++) for (let k = 0; k < K; k++) {
      const v = i * K + k, k0 = Math.max(1, k - 1), k1 = Math.min(M, k + 1), ux = p(i + 1, k, 0) - p(i - 1, k, 0), uy = p(i + 1, k, 1) - p(i - 1, k, 1), uz = p(i + 1, k, 2) - p(i - 1, k, 2), wx = p(i, k1, 0) - p(i, k0, 0), wy = p(i, k1, 1) - p(i, k0, 1), wz = p(i, k1, 2) - p(i, k0, 2);
      const nx = uy * wz - uz * wy, ny = uz * wx - ux * wz, nz = ux * wy - uy * wx, l = Math.hypot(nx, ny, nz) || 1, up = ny / l, r = lerp(R0, R1, k / M), e = pos[v * 3 + 1] / (amp * r);
      am[v * 3] = clamp((e - 0.30) * 1.7, -1, 0.75) - Math.min(0.85, Math.max(0, 0.86 - up) * 3) + 0.1; am[v * 3 + 1] = clamp(((nx * sun.x + ny * sun.y + nz * sun.z) / l - 0.12) / 0.84, 0, 1); const hz = lerp(0.95, 0.26, g3step(0.02, 0.8, e)); am[v * 3 + 2] = thick ? lerp(hz, 1, 0.86) : hz;
    }
    for (let k = M - 1; k >= 0; k--) for (let i = 0; i < N; i++) { const a0 = i * K + k, b0 = a0 + K; idx.push(a0, b0, a0 + 1, a0 + 1, b0, b0 + 1); }
    const g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.BufferAttribute(pos, 3)); g.setAttribute('aM', new THREE.BufferAttribute(am, 3)); g.setAttribute('aT', new THREE.BufferAttribute(at, 2)); g.setIndex(idx);
    const m = new THREE.MeshBasicMaterial({ fog: false, depthWrite: false }), U = { tRk: this.rkT, uRc: { value: C('#5d6672').lerp(C(th.far), 0.25) }, uSn: { value: C('#fbfcff').lerp(C(P.sunC), 0.3) }, uSh: { value: C('#8ba6cf').lerp(C(th.sky[0]), 0.25) }, uHaz: { value: haze } }; m.customProgramCacheKey = () => 't3rg';
    m.onBeforeCompile = sh => { Object.assign(sh.uniforms, U); sh.vertexShader = 'attribute vec3 aM; attribute vec2 aT; varying vec3 vM; varying vec2 vMt;\n' + sh.vertexShader.replace('#include <begin_vertex>', '#include <begin_vertex>\n vM = aM; vMt = aT;').replace('#include <project_vertex>', '#include <project_vertex>\n gl_Position.z = gl_Position.w;');
      sh.fragmentShader = 'varying vec3 vM; varying vec2 vMt; uniform sampler2D tRk; uniform vec3 uRc, uSn, uSh, uHaz;\n' + sh.fragmentShader.replace('#include <color_fragment>', ' float rk = texture2D(tRk, vMt).r, rn = texture2D(tRk, vMt * 2.0 + 0.31).g, gl = texture2D(tRk, vMt * vec2(4.0, 1.1) + vec2(0.17, 0.0)).g;\n float sw = smoothstep(-0.07, 0.07, vM.x + (rn - 0.5) * 0.6 + (rk - 0.5) * 0.5 + (gl - 0.5) * 0.8);\n vec3 rc = uRc * (0.35 + 1.1 * vM.y) * (0.15 + 1.7 * rk), sc = mix(uSh, uSn, smoothstep(0.10, 0.95, vM.y + (rk + gl - 1.0) * 0.35)); diffuseColor.rgb = mix(mix(rc, sc, sw), uHaz, vM.z);'); };
    const o = new THREE.Mesh(g, m); o.renderOrder = 91; o.frustumCulled = false; this.backG.add(o);
  },

  /* --- 지형 덩이 (100 m) --- */
  // 땅 색: 풀 → 먼 숲, 논밭 조각, 물가 모래, 가파른 곳 바위, 높은 곳 눈
  tcol(i, om, y, steep, cc) {
    if (this.photo) return this.tcolP(i, om, y, steep, cc);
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
  // 나무 밑인가: 0 밖 ~ 1 줄기 곁. 꽃나무·단풍나무 밑은 +, 그 밖의 나무 밑은 −. sp: 땅 격자의 간격이 넓은 곳에서는 그만큼 넓고 옅게 번지게 한다(격자 사이로 빠지지 않게)
  litAt(i, om, sp) {
    const rt = this.rt, n = rt.n; let L = rt.t3.shade;
    if (!L) { L = rt.t3.shade = new Array(n); const A = rt.t3.props || []; for (let k = 0; k < n; k++) for (const e of A[k] || []) if (/^(tree|pine)/.test(e.k) && Math.abs(e.lat) < 52) (L[k] || (L[k] = [])).push(e.lat, e.s * (/^pine/.test(e.k) ? 0.30 : 0.46), /^tree[ABC]/.test(e.k) ? 1 : -1); }
    const o = Math.abs(om); if (o > 46) return 0; let a = 0, b = 0;
    for (let q = -4; q <= 4; q++) { const l = L[((i + q) % n + n) % n]; if (l) for (let z = 0; z < l.length; z += 3) { const R = l[z + 1], r = Math.max(R, sp || 0), d = Math.hypot(q * SEG, om - l[z]); if (d < r) { const w = (1 - g3step(0.35 * r, r, d)) * Math.min(1, R / r); if (l[z + 2] > 0) a = a + w - a * w; else b = b + w - b * w; } } }
    return (a >= b ? a : -b) * (1 - g3step(5.2, 4.5, o)) * (1 - g3step(34, 46, o));
  },
  // 격자 한 장(한쪽): offs 옆 거리들, step 칸마다 한 줄. seam 이 있으면 바깥 끝 줄을 먼 격자에 맞춘다(틈이 안 벌어지게).
  *grid(out, j0, step, offs, side, ax, az, seam) {
    const pc = this.pc, n = pc.n, K = offs.length, R = T3_CH / step + 1, RR = R + 2, o2 = this.v3, cc = this.v2c;
    const X = new Float32Array(RR * K), Y = new Float32Array(RR * K), Z = new Float32Array(RR * K), H = new Float32Array(RR * K);
    for (let r = 0; r < RR; r++) {
      const j = j0 + (r - 1) * step, lap = Math.floor(j / n), i = j - lap * n;
      for (let k = 0; k < K; k++) { const q = r * K + k, om = side * offs[k]; this.xz(i, om, o2); X[q] = o2.x + lap * pc.dx - ax; Z[q] = o2.z + lap * pc.dz - az; Y[q] = this.hAt(i, om); H[q] = this.hM; }
      yield;
    }
    const base = out.pos.length / 3, v0 = Math.floor(j0 * SEG / 9), res = seam ? null : { p: new Float32Array(R * 3), n: new Float32Array(R * 3), c: new Float32Array(R * 3), h: new Float32Array(R), w: new Float32Array(R) };
    for (let r = 1; r <= R; r++) {
      const j = j0 + (r - 1) * step, i = ((j % n) + n) % n;
      for (let k = 0; k < K; k++) {
        const q = r * K + k, om = side * offs[k];
        const qa = k === 0 ? q : q - 1, qb = k === K - 1 ? q : q + 1, qu = q - K, qd = q + K;
        const ax_ = X[qb] - X[qa], ay_ = Y[qb] - Y[qa], az_ = Z[qb] - Z[qa], bx = X[qd] - X[qu], by = Y[qd] - Y[qu], bz = Z[qd] - Z[qu];
        let nx = ay_ * bz - az_ * by, ny = az_ * bx - ax_ * bz, nz = ax_ * by - ay_ * bx; if (ny < 0) { nx = -nx; ny = -ny; nz = -nz; } const il = 1 / (Math.hypot(nx, ny, nz) || 1); nx *= il; ny *= il; nz *= il;
        let x = X[q], y = Y[q], z = Z[q];
        this.tcol(i, om, y, Math.sqrt(Math.max(0, 1 - ny * ny)) / Math.max(0.05, ny), cc);
        let cr = cc.r, cg = cc.g, cb = cc.b, hm = H[q], wbv = this.wbV || 0; const lw = seam ? this.litAt(i, om, (offs[Math.min(K - 1, k + 1)] - offs[Math.max(0, k - 1)]) * 0.36) : 0; if (lw) { const d = 1 - 0.16 * Math.abs(lw); cr *= d; cg *= d; cb *= d; }      // 나무 밑은 조금 어둡다
        if (seam && k === K - 1) {      // 먼 격자의 안쪽 끝 줄(10 m 간격) 사이를 곧게 이은 값으로
          const u = (r - 1) / T3_FS, ra = Math.min(Math.floor(u), seam.p.length / 3 - 2), t = u - ra, A = ra * 3, B = A + 3, L = (a, m) => a[A + m] + (a[B + m] - a[A + m]) * t;
          x = L(seam.p, 0); y = L(seam.p, 1); z = L(seam.p, 2); nx = L(seam.n, 0); ny = L(seam.n, 1); nz = L(seam.n, 2); cr = L(seam.c, 0); cg = L(seam.c, 1); cb = L(seam.c, 2); hm = lerp(seam.h[ra], seam.h[ra + 1], t); wbv = lerp(seam.w[ra], seam.w[ra + 1], t);
        }
        if (res && k === 0) { const w = (r - 1) * 3; res.p[w] = x; res.p[w + 1] = y; res.p[w + 2] = z; res.n[w] = nx; res.n[w + 1] = ny; res.n[w + 2] = nz; res.c[w] = cr; res.c[w + 1] = cg; res.c[w + 2] = cb; res.h[r - 1] = hm; res.w[r - 1] = wbv; }
        out.pos.push(x, y, z); out.nor.push(nx, ny, nz); out.col.push(cr, cg, cb); out.uv.push(om / 9, j * SEG / 9 - v0); out.sk.push(hm, j * SEG, lw, wbv);
        if (r < R && k < K - 1) { const a = base + (r - 1) * K + k, b = a + 1, d = a + K, e = d + 1; if (side > 0) out.idx.push(a, b, d, b, e, d); else out.idx.push(a, d, b, b, d, e); }
      }
      if (r & 1) yield;
    }
    return res;
  },
  // 밤 가로등이 바닥을 비추는 세기(등 높이 7 m, 거리에 따라 잦아든다). 길·보도의 색에 곱해서 아스팔트 결이 불빛 아래에서 그대로 보이게 한다
  lampLit(i, om) {
    const rt = this.rt, n = rt.n; let L = rt.t3.lampJ;
    if (!L) { L = rt.t3.lampJ = new Array(n); for (let k = 0; k < n; k++) for (const s of (rt.spr && rt.spr[k]) || []) if (s.k === 'lampN') (L[k] || (L[k] = [])).push(s.o * ROAD_W - Math.sign(s.o) * s.h * 0.2); }
    let v = 0; for (let q = -16; q <= 16; q++) { const l = L[((i + q) % n + n) % n]; if (l) for (const x of l) v += Math.pow(46 / (46 + q * q * SEG * SEG + (om - x) * (om - x)), 1.8); } return v;
  },
  // 땅 한 덩이(100 m)를 만드는 일은 한꺼번에 하면 느린 기기에서 한참 멈춘다 → 다음에 쓸 덩이를 달리는 동안 조금씩(한 장에 ms 밀리초까지) 미리 만들어 둔다
  chunk(c) { let g = null; if (this.nx && this.nx.c === c) { g = this.nx.g; if (!g) { let s; do s = this.nx.it.next(); while (!s.done); g = s.value; } this.nx = null; this.put(g); return g; } const it = this.chunkGen(c); let s; do s = it.next(); while (!s.done); return s.value; },
  ahead(c, ms) {
    if (this.nx && this.nx.c !== c) this.unahead(); const N = this.nx || (this.nx = { c, it: this.chunkGen(c), g: null }), t = performance.now(); if (N.g) return;
    do { const s = N.it.next(); if (s.done) { N.g = s.value; return; } } while (performance.now() - t < ms);
  },
  unahead() { if (this.nx && this.nx.g) for (const m of this.nx.g.children) m.geometry.dispose(); this.nx = null; },
  *chunkGen(c) {
    if (this.city) return T3Night.floor(this, c);
    const rt = this.rt, pc = this.pc, n = pc.n, j0 = c * T3_CH, lap0 = Math.floor(j0 / n), i0 = j0 - lap0 * n, ax = pc.px[i0] + lap0 * pc.dx, az = pc.pz[i0] + lap0 * pc.dz;
    const out = { pos: [], nor: [], col: [], uv: [], sk: [], idx: [] };
    for (const side of [-1, 1]) { const seam = yield* this.grid(out, j0, T3_FS, T3_FO, side, ax, az, null); yield* this.grid(out, j0, 1, T3_NO, side, ax, az, seam); }
    const g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.Float32BufferAttribute(out.pos, 3)); g.setAttribute('normal', new THREE.Float32BufferAttribute(out.nor, 3)); g.setAttribute('color', new THREE.Float32BufferAttribute(out.col, 3)); g.setAttribute('uv', new THREE.Float32BufferAttribute(out.uv, 2)); g.setAttribute('aSk', new THREE.Float32BufferAttribute(out.sk, 4)); g.setIndex(out.idx);
    // 그리는 순서: 라이더 -60 · 사물 -50 · 길 -45 · 가까운 나무 -40 · 풀 -35 · 땅 -30 · 먼 나무 -25 · 숲 -20 · 물 0 · 하늘과 먼 산 90~. 앞의 것부터 그리면 가려질 화소를 칠하지 않는다
    const grp = new THREE.Group(), tm = new THREE.Mesh(g, this.matT); tm.receiveShadow = true; tm.renderOrder = -30; grp.add(tm);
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
    const rm = new THREE.Mesh(rg, this.matR); rm.receiveShadow = true; rm.renderOrder = -45; grp.add(rm);
    grp.userData.ax = ax; grp.userData.az = az; for (const m of [grp, ...grp.children]) m.matrixAutoUpdate = false; this.put(grp);
    return grp;
  },

  /* --- 길가 사물 --- */
  // 모델 묶음들: 길가 사물(T3Props), 건물·명소(T3Places), 구경꾼·탈것·동물(T3Life). 없는 묶음은 건너뛴다
  libs() { if (!this._libs) { const a = this._libs = []; if (typeof T3Event !== 'undefined') a.push(T3Event); if (typeof T3Goods !== 'undefined') a.push(T3Goods); if (typeof T3Rocks !== 'undefined') a.push(T3Rocks); if (typeof T3Tower !== 'undefined') a.push(T3Tower); if (typeof T3Props !== 'undefined') a.push(T3Props); if (typeof T3Places !== 'undefined') a.push(T3Places); if (typeof T3Life !== 'undefined') a.push(T3Life); } return this._libs; },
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
  shDst(CM) { return (this.city ? 26 : this.shD) + (CM.bd || CM.back) - CAM_BACK; },      // 그림자를 담는 거리(카메라에서 보는 쪽으로 m)
  shRoad(CM, D) { return D * (CM.bd ? CM.back / CM.bd : 1); },      // 그 끝이 길에서는 몇 m 앞인가(뒤를 돌아보면 -)
  // 그림자 지도의 눈(LiSPSM): 해가 보는 화면을 카메라 앞쪽으로 원근처럼 눌러, 가까운 라이더 둘레는 2 cm 간격으로 촘촘하고 먼 곳은 성기게 담는다. 곧은 선은 곧게 남고 그리는 비용은 그대로다.
  // 어디나 같은 간격(예전 6.6 cm)이면 팔다리와 바퀴가 뭉개져 얼룩으로 보인다. px·gy·pz 카메라가 선 땅, th 화면 반폭의 기울기, yD 담는 끝에서 길이 오르내린 높이
  shView(px, gy, pz, th, CM, yD) {
    const S = this.sun.shadow, oc = S.camera, L = this.sunDir, D = this.shDst(CM), dn = CM.h * 1.2, vx = Math.sin(this.yaw), vz = -Math.cos(this.yaw), vl = vx * L.x + vz * L.z, sg = Math.sqrt(Math.max(1e-4, 1 - vl * vl)), rl = vx * L.z - vz * L.x;
    const Ux = (vx - vl * L.x) / sg, Uy = -vl * L.y / sg, Uz = (vz - vl * L.z) / sg, Xx = Uy * L.z - Uz * L.y, Xy = Uz * L.x - Ux * L.z, Xz = Ux * L.y - Uy * L.x, rX = vx * Xz - vz * Xx, rU = -vl * rl / sg;      // 해가 보는 화면의 가로 X, 세로 U(카메라 앞쪽), 깊이 L
    const Q = this.shQ || (this.shQ = new Float64Array(36)), B = [dn, dn * th + 1.6, -0.8, 2.2, 9, 9 * th + 1.5, -1, 3, D, D * th * 1.06, yD - 2.5, yD + 5]; let k = 0, y0 = 1e9, y1 = -1e9;
    for (let i = 0; i < 12; i += 4) for (let s = -1; s < 2; s += 2) for (let h = 2; h < 4; h++) { const d = B[i], w = B[i + 1] * s, y = d * sg + w * rU + B[i + h] * Uy; Q[k++] = w * rX + B[i + h] * Xy; Q[k++] = y; Q[k++] = d * vl + w * rl + B[i + h] * L.y; if (y < y0) y0 = y; if (y > y1) y1 = y; }
    const R = y1 - y0, n = R * 0.16, f = n + R, up = 60 / Math.max(0.15, L.y); let a0 = 1e9, a1 = -1e9, c0 = 1e9, c1 = -1e9;      // up: 그림자를 드리우는 건물 높이 60 m 까지 담는다
    for (k = 0; k < 36; k += 3) { const w = 1 / (Q[k + 1] - y0 + n), a = Q[k] * w, c = Q[k + 2] * w, e = c + up * w; if (a < a0) a0 = a; if (a > a1) a1 = a; if (c < c0) c0 = c; if (e > c1) c1 = e; }
    c0 -= 8 / f; const ka = 2 / (a1 - a0), kc = 2 / (c1 - c0);
    oc.matrixWorldInverse.set(Xx, Xy, Xz, -(Xx * px + Xy * gy + Xz * pz), Ux, Uy, Uz, n - y0 - (Ux * px + Uy * gy + Uz * pz), L.x, L.y, L.z, -(L.x * px + L.y * gy + L.z * pz), 0, 0, 0, 1);
    oc.projectionMatrix.set(ka, -(a1 + a0) / (a1 - a0), 0, 0, 0, (f + n) / R, 0, -2 * n * f / R, 0, (c1 + c0) / (c1 - c0), -kc, 0, 0, 1, 0, 0);
    const M = this.shM || (this.shM = new THREE.Matrix4()); M.multiplyMatrices(oc.projectionMatrix, oc.matrixWorldInverse); S._frustum.setFromProjectionMatrix(M);
    S.matrix.set(0.5, 0, 0, 0.5, 0, 0.5, 0, 0.5, 0, 0, 0.5, 0.5, 0, 0, 0, 1).multiply(M); const Yr = ((CM.bd || CM.back) + 0.5) * sg - y0 + n; S.bias = -0.5 * kc * 0.025 / Yr;      // 보정: 라이더 자리에서 2.5 cm, 멀수록 칸이 커지는 만큼 저절로 커진다
  },
  // 결을 읽는 셰이더를 붙인다: k = [1 m 에 되풀이되는 횟수, 세기]. 단계 2 부터는 끈다(quality)
  mottle(sh, k) {
    sh.uniforms.tT3m = { value: this.motT || (this.motT = this.mottleTex()) }; sh.uniforms.uT3m = { value: new THREE.Vector2(k[0], k[1]) };
    sh.vertexShader = 'varying vec3 vT3p;\n' + sh.vertexShader.replace('#include <project_vertex>', T3_MOT_VS);
    sh.fragmentShader = 'varying vec3 vT3p; uniform sampler2D tT3m; uniform vec2 uT3m;\n' + sh.fragmentShader.replace('#include <color_fragment>', T3_MOT_FS);
  },
  mottleTex() {      // 잎 조각·돌 알갱이로 함께 쓰는 얼룩(평균 회색 0.5, 가장자리가 이어진다)
    const S = 256, c = document.createElement('canvas'); c.width = c.height = S; const g = c.getContext('2d', T3_RD), r = rng(77); g.fillStyle = '#808080'; g.fillRect(0, 0, S, S);
    for (let i = 0; i < 2600; i++) { const x = r() * S, y = r() * S, l = 4 + r() * 9, w = l * (0.35 + r() * 0.3), an = r() * 6.283, v = i % 2 ? 255 : 0; g.fillStyle = 'rgba(' + v + ',' + v + ',' + v + ',' + (0.10 + r() * 0.26) + ')';
      for (const dx of [-S, 0, S]) for (const dy of [-S, 0, S]) { if (x + dx < -l || x + dx > S + l || y + dy < -l || y + dy > S + l) continue; g.beginPath(); g.ellipse(x + dx, y + dy, l, w, an, 0, 6.3); g.fill(); } }
    const t = new THREE.CanvasTexture(c); t.wrapS = t.wrapT = THREE.RepeatWrapping; t.anisotropy = 2; return t;
  },
  rockMat() { if (this.matRk) return this.matRk; const m = this.matRk = new THREE.MeshLambertMaterial({ vertexColors: true }); m.defines = this.q < 2 ? { T3_MOT: 1 } : {}; m.onBeforeCompile = sh => this.mottle(sh, [0.55, 0.95]); m.customProgramCacheKey = () => 't3rock'; return m; },
  mat(kind) { if (T3Event.info(kind)) return T3Event.mat(kind); if (T3Goods.info(kind)) return T3Goods.mat(kind); if (T3Rocks.info(kind)) return T3Rocks.mat(kind); if (kind === 'fan' && this.grassU) return this.fanMat(); if (/^(tree|pine|bush|reed)/.test(kind) && this.grassU) return this.swayMat(); if (/^(rock|tetra|wall)/.test(kind) && this.has(kind)) return this.rockMat(); for (const L of this.libs()) { try { if (L.info(kind)) { const m = L.mat(kind); if (m) return m; } } catch (e) { } } return this.matP; },
  // 숲 그림 네 칸(1024×512): 0·1 활엽수 숲, 2·3 침엽수 숲. 빨강 = 밝기(128 = 1배), 초록 = 채워진 곳
  groveTex() {
    const W = 512, H = 256, c = document.createElement('canvas'); c.width = W * 2; c.height = H * 2; const g = c.getContext('2d', T3_RD), r = rng(77), col = v => 'rgb(' + Math.round(clamp(v, 0, 255)) + ',255,0)';
    g.fillStyle = 'rgb(96,0,0)'; g.fillRect(0, 0, W * 2, H * 2);
    for (let k = 0; k < 4; k++) {
      g.save(); g.beginPath(); g.rect((k % 2) * W, (1 - (k >> 1)) * H, W, H); g.clip(); g.translate((k % 2) * W, (1 - (k >> 1)) * H);      // 그림의 아래 줄이 uv 의 아래쪽(0·1번 칸)이다
      const pine = k > 1, T = [], N = pine ? 34 : 24;
      for (let q = 0; q < N; q++) { const d = (q + 0.5) / N, x = W * (0.09 + 0.82 * ((q * 0.618 + r() * 0.12) % 1)), e = 1 - Math.pow(Math.abs(x / W * 2 - 1), 2.4); T.push({ d, x, y: H * (1 - e * 0.52 * (1 - d) - 0.02), R: (pine ? 21 : 41) * (0.78 + r() * 0.44) * (0.75 + 0.25 * e), v: 0.86 + r() * 0.3 }); }      // 뒤(위)에서 앞(아래)으로
      for (const t of T) {
        if (pine) { const h = t.R * 4.6, n = 9; g.fillStyle = col(52); g.beginPath(); g.moveTo(t.x, t.y - h); g.lineTo(t.x + t.R * 0.95, t.y); g.lineTo(t.x - t.R * 0.95, t.y); g.fill();
          for (let i = n - 1; i >= 0; i--) { const f = (i + 0.7) / n, y = t.y - h + f * h * 0.93, w = t.R * f; for (let b = 0; b < 7; b++) { const u = b / 3 - 1; g.strokeStyle = col((66 + 92 * (1 - f * 0.55) - 26 * u + r() * 26) * t.v); g.lineCap = 'round'; g.lineWidth = 4.5 + f * 3; g.beginPath(); g.moveTo(t.x + u * w * 0.3, y - h * 0.03); g.lineTo(t.x + u * w * (0.9 + r() * 0.25), y + h * (0.015 + 0.03 * Math.abs(u))); g.stroke(); } } }
        else { const cy = t.y - t.R * 1.15; g.fillStyle = col(44); g.beginPath(); g.ellipse(t.x, cy + t.R * 0.35, t.R * 0.96, t.R * 1.0, 0, 0, 6.3); g.fill(); g.fillRect(t.x - t.R * 0.09, cy + t.R, t.R * 0.18, t.R * 0.4);
          for (let b = 0; b < 74; b++) { const f = b / 74, a = r() * 6.283, d = Math.sqrt(r()) * t.R, x = Math.cos(a) * d, y = (0.95 - 1.9 * f) * t.R + (r() - 0.5) * t.R * 0.5, w = Math.sqrt(Math.max(0, 1 - Math.pow(y / t.R / 1.06, 2))); g.fillStyle = col((60 + 92 * f - 24 * x / t.R + r() * 34) * t.v); g.beginPath(); g.ellipse(t.x + x * w, cy + y * 0.94, t.R * (0.13 + r() * 0.1), t.R * (0.1 + r() * 0.07), r() * 3, 0, 6.3); g.fill(); } }
      }
      const s = g.createLinearGradient(0, H * 0.5, 0, H); s.addColorStop(0, 'rgba(40,255,0,0)'); s.addColorStop(1, 'rgba(40,255,0,0.5)'); g.globalCompositeOperation = 'multiply'; g.fillStyle = s; g.fillRect(0, H * 0.5, W, H * 0.5); g.globalCompositeOperation = 'source-over';
      if (!pine) for (const t of T) if (t.d > 0.35) for (let b = 0; b < 16; b++) { const f = b / 16, x = t.x + (r() - 0.5) * t.R * 2.1, y = t.y + t.R * (0.02 + 0.2 * f - 0.12 * r()), w = t.R * (0.1 + r() * 0.13); g.fillStyle = col((58 + 46 * r() + 20 * f) * t.v); g.beginPath(); g.ellipse(x, y, w * 1.25, w, 0, 0, 6.3); g.fill(); }      // 숲 가장자리의 덤불
      g.restore();
    }
    const t = new THREE.CanvasTexture(c); t.anisotropy = 2; return t;
  },
  // i 번째 칸 양옆 먼 비탈의 숲 자리: [x, z, y, 높이, 칸, 기운 정도 nx, nz, r, g, b, 눈, 산의 몫] 을 이어 붙인 것. 달리면서 필요한 칸만 만들고 기억해 둔다
  groveAt(i) {
    const rt = this.rt, G = rt.t3.gv || (rt.t3.gv = new Array(rt.n)); if (G[i]) return G[i];
    const out = G[i] = [], K = T3_GROVE[rt.def.theme], P = this.P, pc = this.pc, n = rt.n; if (!K || P.night) return out; if (this.photo) return this.groveAtP(i, out);
    const C = this.gvC || (this.gvC = {}), cs = C[rt.def.theme] || (C[rt.def.theme] = K.c.map(h => { const c = new THREE.Color(h.slice(0, 7)); return [c.r, c.g, c.b, h.length > 7 ? 2 : 0]; })), r = rng((hashStr(rt.id) ^ Math.imul(i + 1, 40503)) >>> 0), w = { x: 0, z: 0 }, q0 = { x: 0, z: 0 }, span = Math.max(30, rt.maxE - rt.minE), snowY = rt.minE + span * 0.74;
    for (let side = -1; side <= 1; side += 2) {
      const wet = P.water && (side > 0 || P.water.both); if (wet && P.water.to > 1e6) continue;      // 바다 쪽
      for (let k = 0; k < 14; k++) {
        if (r() > 0.12) continue; const o = (wet ? P.water.to + 66 : 80) + (k + r()) * 20, om = side * o, u = r(), v = r(), t = r(), sz = r(); this.xz(i, om, w);
        if (g3noise(w.x / 95 + 3.3, w.z / 95 + 8.1) * 0.75 + v * 0.25 > 0.18 + K.d * 0.72) continue;      // 군데군데 풀밭
        let m = 1e12; for (let q = -240; q <= 240; q += 8) { let j = i + q, lx = 0, lz = 0; if (j < 0) { j += n; lx = -pc.dx; lz = -pc.dz; } else if (j >= n) { j -= n; lx = pc.dx; lz = pc.dz; } const ex = pc.px[j] + lx - w.x, ez = pc.pz[j] + lz - w.z; m = Math.min(m, ex * ex + ez * ez); }
        if (m < 4900) continue;      // 굽은 길의 다른 쪽 길가(70 m 안)에는 세우지 않는다
        const y = this.hAt(i, om), hm = this.hM, y2 = this.hAt(i, om + side * 9), g = (y2 - y) / 9; if (Math.abs(g) > 1.15 || (P.snow && y > snowY + 10) || (wet && y < this.wl + 1)) continue;
        this.xz(i, om + side * 9, q0); const c = cs[Math.floor(u * cs.length)], b = 0.86 + t * 0.28, s = 12.5 + sz * 6; out.push(w.x, w.z, Math.min(y, y2) - s * 0.10, s, c[3] + (t > 0.5 ? 1 : 0) + (v > 0.5 ? 4 : 0), -(q0.x - w.x) / 9 * g * 0.8, -(q0.z - w.z) / 9 * g * 0.8, c[0] * b, c[1] * b, c[2] * b, P.snow ? g3step(0.44, 0.74, (y - rt.minE) / span + (t - 0.5) * 0.16) : 0, hm);
      }
    }
    return out;
  },
  // 난간·돌담이 서 있는 자리인가 (풀·들꽃이 뚫고 나오지 않게). pad: 심을 것의 반폭
  isSolid(i, om, pad) { const a = this.rt.t3.solid && this.rt.t3.solid[i]; if (a) for (let q = 0; q < a.length; q += 2) if (om > a[q] - pad && om < a[q + 1] + pad) return true; return false; },
  // 코스 전체의 사물 목록을 한 번 만든다: 칸마다 [종류, 옆, 높이, 크기, 돌림, 모양번호]
  buildProps(rt, P) {
    if (rt.t3.props) return;
    const n = rt.n, list = new Array(n), singles = [], r = rng(hashStr(rt.id) + 53), rk = rng(hashStr(rt.id) + 91), span = Math.max(30, rt.maxE - rt.minE), snowY = rt.minE + span * 0.74, o2 = { x: 0, z: 0 };
    const add = (i, k, om, h, lin, y0) => {
      const tr = this.photo && /^(tree|pine|bush)/.test(k) ? this.treeAt(i, k, om, h, r) : null; if (tr) { om = tr.om; const y = y0 != null ? y0 : this.hAt(i, om), sk = Math.abs(om) > 90 ? this.hM : 0; this.xz(i, om, o2); const e = { k, tr, x: o2.x, z: o2.z, y: y - tr.s * (tr.bd || 0.010) - 0.04 * tr.s * Math.min(1, Math.abs(this.hAt(i, om + 1) - this.hAt(i, om - 1))), s: tr.s, th: tr.th, cs: Math.cos(tr.th) * tr.s, sn: Math.sin(tr.th) * tr.s, lat: om, sk, blob: tr.S.rad * 0.8 }; (list[i] || (list[i] = [])).push(e); return e; }      // 스캔한 나무
      const rp = this.photo && T3Rocks.swap(k, rt.def); if (rp) k = rp;      // 스캔한 바위·돌담·테트라포드(04c5-rocks.js)
      const gp = rp ? '' : T3Goods.swap(k, rt.def, i, om); if (gp) k = gp; else if (this.photo) k = T3Event.swap(k) || k;      // 실물 같은 차·동물·시설물(04c5-goods.js)
      const f = this.info(k); let v = Math.floor(r() * (f.variants || 1)); if (k === 'bus' || k === 'busP') v = v % 2 + (P.night ? 2 : 0);      // 밤에는 불 켜진 버스
      if (k.startsWith('bld')) {      // 건물: 높이에 맞는 모양을 고르고(층 높이가 비슷하게), 폭만큼 길에서 물린다
        v = Math.min((f.variants || 1) - 1, h < 21 ? 0 : h < 32 ? 1 : 2); const bb = this.geo(k, v, 0).boundingBox;
        if (bb) om = (om < 0 ? -1 : 1) * Math.max(Math.abs(om), 9.5 + Math.max(bb.max.x, -bb.min.x) * h);
      }
      const rot = f.rot === true && f.unit === 'm' && !f.len ? r() * 6.283 : f.unit === 'm' || f.rot === false ? null : r() * 6.283;
      if (rot != null && f.unit !== 'm' && /^(rock|tree|pine|bush|reed)/.test(k)) om = this.clearRoad(i, k, v, om, h, rot);
      let y = y0 != null ? y0 : Math.abs(om) <= 4.42 ? rt.elev[i] : this.hAt(i, om); let sk = 0; if (Math.abs(om) > 90) { this.hAt(i, om); sk = this.hM; } this.xz(i, om, o2);
      if (y0 == null && /^rock/.test(k)) y -= h * (0.06 + 0.3 * Math.min(1.2, Math.abs(this.hAt(i, om + 0.6 * h) - this.hAt(i, om - 0.6 * h)) / (1.2 * h)));      // 바위는 비탈일수록 깊이 묻는다(아래쪽이 땅에서 뜨지 않게)
      const e = { k, x: o2.x, z: o2.z, y, s: f.unit === 'm' ? 1 : h, rot, v, lin: f.unit === 'm' && !!f.len, flip: om > 0, lods: f.lods || 1, lamp: /^lamp/.test(k) ? h : 0, lat: om, sk, blob: /^(tree|pine)/.test(k) ? 0.42 : /^bush/.test(k) ? 0.8 : 0, glow: /^lampN/.test(k) && has('lampN:glow'), hub: k === 'turbine' && f.hub && has('turbine:rotor') ? f.hub : null };
      if (rp) T3Rocks.place(e, k, h, i, om); if (gp) T3Goods.place(e, k, h, i, om); const sw = /^barrier/.test(k) ? 0.3 : /^wall/.test(k) ? 0.36 : 0; if (sw) for (const q of [(i + n - 1) % n, i]) (solid[q] || (solid[q] = [])).push(om - sw, om + sw);      // 난간·돌담이 차지한 자리(4 m 라 두 칸)
      (list[i] || (list[i] = [])).push(e); return e;
    }, solid = rt.t3.solid = new Array(n);
    const has = k => this.has(k), sea = rt.def.scene === 'causeway' && has('tetra');
    if (sea) for (let i = 0; i < n; i++) for (const side of [-1, 1]) for (const o of [7.4, 9.0, 10.6]) if (r() < 0.45) { const om = side * (o + r() * 0.9 + 9 * this.pc.fl[i]), h = 1.5 + r() * 0.5; add(i, 'tetra', om, h, 0, Math.max(this.hAt(i, om), this.wl - 0.7) - 0.35); const e = list[i][list[i].length - 1]; e.om = om; if (!this.photo) e.near = 36; e.far = o < 8 ? 260 : 130; }      // 테트라포드: 72 m 밖은 단순한 모양, 바깥 두 줄은 260 m 까지만
    for (let i = 0; i < n; i++) {
      const sp = rt.spr[i]; if (sp) for (const s of sp) {
        if (this.photo && s.k === 'reed' || this.city && /^(lampN|treeN|bld)/.test(s.k)) continue;
        if (s.arch) singles.push({ i, type: s.k.slice(5), arch: true });
        else if (s.k.startsWith('sign:')) singles.push({ i, om: s.o * ROAD_W, text: s.k.slice(5) });
        else {
          let om = s.o * ROAD_W;
          if (P.water && om > 20 && P.water.to < 1e6) om += P.water.to - 18;                     // 2D 화면의 강 건너편(30 m 밖) → 이 화면의 강 건너편
          if (s.k === 'lighthouse') { add(i, 'rockB', om, 9); add(i, 'rockB', om + 5, 6); add(i, 'rockB', om - 4, 5); add(i, s.k, om, s.h, 0, this.wl + 1.6); continue; }
          if (P.water && (om > 6 || (P.water.both && om < -6)) && !/^(rock|turbine)/.test(s.k) && this.hAt(i, om) < this.wl + 0.25) continue;      // 물속에 서게 되는 것
          if (sea && s.k === 'rockB') continue; if (s.k === 'rockB') s.h3 = s.h3 || s.h * 0.72; const e0 = add(i, s.k, om, s.h3 || s.h); e0.om = om; if (/^rock/.test(s.k) && s.h > 0.6 && Math.abs(this.hAt(i, e0.lat + 1) - this.hAt(i, e0.lat - 1)) > 1.25) { list[i].pop(); continue; }      // 가파른 벽에는 큰 바위를 놓지 않는다(벽에 박힌 감자처럼 보인다)
          if (/^rock/.test(s.k) && s.h > 0.9) for (let q = 1 + Math.floor(rk() * 3); q > 0; q--) {      // 큰 바위 둘레에 굴러 내린 작은 돌
            const h = s.h3 || s.h, hs = h * (0.2 + 0.28 * rk()), k = ((i + Math.round((rk() < 0.5 ? -1 : 1) * (1.0 + rk() * 0.9) * h / SEG)) % n + n) % n, o = om + (om < 0 ? -1 : 1) * (rk() * 1.7 - 0.5) * h; add(k, s.k, o, hs).om = o; const e = list[k][list[k].length - 1]; e.near = 12; }
        }
      }
    }
    if (this.city) T3Night.props(this, add, singles, r);
    const blk = this.extras(rt, P, add, singles, r);
    for (let i = 0; i < n; i++) if (solid[i] && list[i]) list[i] = list[i].filter(e => (P.night ? /^(fence|guard)/ : /^(fence|guard|lamp|post)/).test(e.k) ? !solid[i].some(o => o * e.lat > 0) : !/^(reed|bush|rock)/.test(e.k) || !this.isSolid(i, e.lat, 0.3 * e.s));      // 난간에 걸친 갈대·덤불, 난간 뒤 구경꾼 자리를 지나는 울타리, 난간 앞에 서게 되는 가로등·표지봉
    for (const [i, a] of blk) if (list[i]) list[i] = list[i].filter(e => { if (e.om === undefined || !/^(tree|pine|bush|rockB)/.test(e.k)) return true; for (let q = 0; q < a.length; q += 2) if (e.om > a[q] && e.om < a[q + 1]) return false; return true; });      // 건물 자리에 먼저 서 있던 나무는 뺀다
    for (let i = 0; i < n; i++) {
      if (!P.trees) continue; const bl = blk.get(i);
      for (let side = -1; side <= 1; side += 2) {      // 길섶의 풀포기·작은 돌 (가까운 곳을 덜 휑하게)
        if (r() > 0.62) continue;
        const om = side * (4.75 + r() * r() * 17), y = this.hAt(i, om); if (P.water && (side > 0 || P.water.both) && y < this.wl + 0.2 || this.isSolid(i, om, 0.25)) continue;
        let k = P.tuft[Math.floor(r() * P.tuft.length)]; if (this.photo && !/^rock/.test(k)) { r(); r(); r(); r(); continue; } if (P.snow && k === 'bush' && this.hAt(i, om) > rt.minE + span * 0.5) k = 'rock'; if (P.snow && k === 'rock' && this.hAt(i, om) > rt.minE + span * 0.62) k = 'rockS'; if (/^rock/.test(k) && Math.abs(this.hAt(i, om + 0.7) - this.hAt(i, om - 0.7)) > 0.75) k = P.snow && this.hAt(i, om) > rt.minE + span * 0.5 ? null : 'bush'; if (!k) { r(); r(); r(); continue; } add(i, k, om, /^rock/.test(k) ? 0.25 + r() * 0.4 : 0.28 + r() * 0.5); const t = list[i][list[i].length - 1]; t.tuft = 1; t.y -= 0.03;
      }
      for (let side = -1; side <= 1; side += 2) {
        if (P.water && P.water.to > 1e6 && (side > 0 || P.water.both)) continue;      // 바다 쪽
        let cnt = P.dens * (this.photo ? (this.tk(rt.def) || {}).far || 1 : 1);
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
    for (let i = 0; i < n; i++) if (list[i] && list[i].some(e => e.k === 'fan')) list[i] = list[i].filter(e => e.k !== 'fan' || Math.abs(this.hAt(i, e.lat + 0.5) - this.hAt(i, e.lat - 0.5)) < 0.36);      // 비탈진 길가에는 사람을 세우지 않는다
    this.manDress(list); this.walkLanes(rt, P, list, singles); this.shipTracks(rt, P, list, add, r);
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
    const put = (i, k, om, y0, set) => { if (!has(k)) return null; if (this.photo) k = T3Tower.swap(k); const e = add(W(i), k, om, 1, 0, y0); if (set) Object.assign(e, set); return e; };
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
          if ((k === 'barn' || k === 'greenhouse') && has('haybale')) for (let q = 0, m = 2 + Math.floor(r() * 4); q < m; q++) put(i + 4 + q, 'haybale', om + (r() - 0.5) * 14, null, { rot: r() * 6.283, near: 24 });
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
    if ((theme === 'forest' || theme === 'blossom') && has('gate')) for (const f of [0.2, 0.66]) { const i = Math.floor(n * f); for (const side of [-1, 1]) if (flatNear(i, side * 10)) { put(i, 'gate', side * 10); block(W(i - 10), side * 13, 12, 44); break; } }      // 일주문: 다가가며 보이게 앞의 나무를 비운다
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
    if (theme === 'night' && !this.city) for (const side of [-1, 1]) for (const [om0, om1, st, h0, h1, q] of [[25, 30, 8, 18, 30, 0.85], [44, 54, 11, 28, 46, 0.9], [74, 96, 14, 36, 64, 0.9]]) for (let i = Math.floor(r() * st); i < n - 4; i += st) { if (r() > q) continue; add(i, 'bld' + Math.floor(r() * 6), side * (om0 + r() * (om1 - om0)), h0 + r() * (h1 - h0)); }      // 뒷줄 건물: 길가 건물 사이로 빈 땅이 아니라 도시가 보이게
    if (this.city) for (let i = 12; i < n - 8; i++) { if (i % 5 < 2 || i % 5 > 3 || r() > 0.11) continue; const k = pick(['busstop', 'vending', 'mailbox', 'bikerack', 'bench', 'bench', 'bikerack']); put(i, k, (r() < 0.5 ? -1 : 1) * (k === 'vending' ? 9.6 : k === 'busstop' ? 5.9 : 5.5)); }
    else if (theme === 'night') for (let i = 12; i < n - 8; i++) { if (r() > 0.05) continue; const side = r() < 0.5 ? -1 : 1, k = pick(['busstop', 'vending', 'mailbox', 'bikerack', 'car', 'car', 'bus', 'bench']); put(i, k, side * (k === 'bus' || k === 'car' ? 7.6 : 6.4)); }
    const HERD = { hills: 'cow', coast: 'horse', alpine: 'sheep' }[theme];
    if (HERD && has(HERD)) for (let i = 40; i < n - 20; i++) { if (!zone(i, 300, 17.3, 0.6) || r() > 0.13) continue; const side = r() < 0.5 ? -1 : 1, om = side * (16 + r() * 55); if (P.water && P.water.to > 1e6 && (side > 0 || P.water.both)) continue;
      const g = ground(i, om, 4, 4); if (g.hi - g.lo > 1.4 || !dry(i, om) || (P.snow && (g.lo - rt.minE) / span > 0.5)) continue; put(i, HERD, om, null, { rot: r() * 6.283, near: T3Goods.herd(HERD, om) }); }
    if (has('haybale') && (theme === 'hills' || id === 'river')) for (let i = 40; i < n - 20; i++) { if (!zone(i, 240, 31.7, 0.63) || r() > 0.1) continue; const om = (r() < 0.5 ? -1 : 1) * (14 + r() * 40), g = ground(i, om, 3, 3); if (g.hi - g.lo < 1 && dry(i, om)) put(i, 'haybale', om, null, { rot: r() * 6.283, near: 24 }); }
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
      const lo = camSeg - (this.finB === 2 ? 260 : 60); let j = f.i + Math.floor(lo / n) * n; if (j < lo) j += n; if (j > camSeg + (this.finB === 2 ? 60 : 260)) continue;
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
    for (const k of bk) for (const b of [k.b, k.l, k.r]) this.upB(b);
  },
  // 인스턴스 버퍼는 넉넉히 잡아 둔 것이라 그래픽 칩에는 쓰는 앞부분(n 개)만 보낸다. 통째로 보내면 사물 자리를 채울 때마다(10 m 에 한 번) 6~8 MB 가 되어 태블릿이 멈칫한다
  up(A, n) { if (n > 0) { A.clearUpdateRanges(); A.addUpdateRange(0, n * A.itemSize); A.needsUpdate = true; } },
  upB(b) { b.mesh.count = b.n; b.mesh.visible = b.n > 0; this.up(b.mesh.instanceMatrix, b.n); },      // 빈 통은 그리기 준비도 하지 않는다
  bucket(kind, v, lod, tag) {      // tag 를 주면 fill() 이 건드리지 않는 따로 된 통(움직이는 배): 프레임마다 채운다
    const key = kind + '|' + v + '|' + lod + (tag ? '|' + tag : ''); let b = this.buckets.get(key);
    if (!b) {
      const cap = tag ? 6 : kind === 'turbine:rotor' ? 24 : lod ? 4096 : 640, m = new THREE.InstancedMesh(this.geo(kind, v, lod), this.mat(kind), cap), sh = !tag && !lod && this.info(kind).shadow !== false && !/:/.test(kind) && (!!T3Goods.info(kind) || !/^(fan|flag|banner|bunting|cone|heron|kite|bird|mailbox)/.test(kind));      // 구경꾼·깃발 같은 잔것은 그림자를 드리우지 않는다(그리기 호출을 아낀다)
      m.frustumCulled = m.matrixAutoUpdate = false; m.castShadow = sh; m.receiveShadow = sh; m.count = 0; if (!m.material.transparent) m.renderOrder = -50; this.propG.add(m); const lf = sh && T3Props.hasLeaf(kind);
      const bs = sh ? m.geometry.boundingSphere || (m.geometry.computeBoundingSphere(), m.geometry.boundingSphere) : null;
      b = { mesh: m, n: 0, ns: sh ? 0 : -1, all: 0, fix: 0, r: bs ? bs.radius + Math.hypot(bs.center.x, bs.center.z) : 0, cy: bs ? bs.center.y : 0, cap, a: m.instanceMatrix.array, dyn: !!tag }; this.buckets.set(key, b); if (tag) (this.dynB || (this.dynB = [])).push(b);
      if (lf) m.customDepthMaterial = T3Props.leafDepth();
      if (sh) { const q = b; m.onBeforeShadow = () => { m.count = q.all ? q.n : q.ns; }; m.onAfterShadow = () => { m.count = q.n; }; }      // 그림자 상자 안의 것(앞쪽 ns 개)만 그림자 지도에 그린다. 하나도 없으면 그림자 단계에서 아예 뺀다(fill 의 끝)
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
  // 보이는 범위(뒤 100 m ~ 앞 900 m, 뒤를 돌아보는 시점에서는 뒤 400 m ~ 앞 100 m)의 사물을 인스턴스 버퍼에 다시 채운다. 가까운 것은 자세한 모델(그림자), 먼 것은 단순한 모델
  fill(camSeg) {
    const rt = this.rt, pc = this.pc, n = pc.n, props = rt.t3.props, bw = this.finB | 0, j0 = camSeg - (bw ? T3_REAR - 1 : T3_BACK) * T3_CH, j1 = camSeg + (bw === 2 ? 1 : T3_AHEAD) * T3_CH, nearSeg = (T3_NEAR - (this.q + (this.mobile ? 1 : 0)) * 20) / SEG;
    for (const b of this.buckets.values()) if (!b.dyn) { b.n = b.all = b.fix = 0; if (b.ns > 0) b.ns = 0; }
    // 그림자 지도에 담기는 땅(카메라 앞 사다리꼴)을 해가 보는 화면에 옮긴 네모: 지금, 5 m 뒤, 다음에 다시 채울 10 m 뒤. 그 안에 걸치는 사물만 그림자 지도에 그린다
    const S0 = this.sunDir, sl0 = Math.hypot(S0.x, S0.z) || 1, rX = S0.z / sl0, rZ = -S0.x / sl0, uX = S0.y * rZ, uY = S0.z * rX - S0.x * rZ, uZ = -S0.y * rX, c0 = this.at(camSeg * SEG, { x: 0, y: 0, z: 0, h: 0, g: 0 }), scx = c0.x - this.ox, scz = c0.z - this.oz, scy = c0.y, E = [], mg = 2 + 5 * uY;
    if (this.rd.shadowMap.enabled) { const o = { x: 0, y: 0, z: 0, h: 0, g: 0 }, th = this.shT || 0.8, CM = this.camWas || T3_CAMS[0], D = this.shDst(CM) + 2, hd = s => { const a = this.at(s, o), x = a.x, z = a.z, b = this.at(s + CAM_BACK + 16, o); return Math.atan2(b.x - x, -(b.z - z)); }, df = (this.yaw || 0) - hd(camSeg * SEG);
      for (let q = 0; q < 3; q++) { const s0 = camSeg * SEG + q * 5, y = hd(s0) + df, vx = Math.sin(y), vz = -Math.cos(y), a = this.at(s0, o), ax = a.x - this.ox - scx, az = a.z - this.oz - scz, ay = a.y - scy, dy = this.at(s0 + this.shRoad(CM, D), o).y - scy - ay, V = [];
        for (const [d, w] of [[-3, -4], [-3, 4], [D, D * th + 3], [D, -D * th - 3]]) { const x = ax + vx * d - vz * w, z = az + vz * d + vx * w; V.push(x * rX + z * rZ, x * uX + (ay + dy * Math.max(0, d) / D) * uY + z * uZ); }
        const sg = (V[2] - V[0]) * (V[7] - V[1]) - (V[6] - V[0]) * (V[3] - V[1]) > 0 ? 1 : -1; for (let k = 0; k < 8; k += 2) { const e = (k + 2) % 8, dx = V[e] - V[k], dz = V[e + 1] - V[k + 1], l = sg / (Math.hypot(dx, dz) || 1); E.push(dz * l, -dx * l, (dz * V[k] - dx * V[k + 1]) * l); } } }
    const fX = Math.sin(c0.h), fZ = -Math.cos(c0.h), inSh = this.city ? (x, y, z, r) => { x -= scx; z -= scz; const a = x * fX + z * fZ; return a > -22 - r && a < 40 + r && Math.abs(x * fZ - z * fX) < 15 + r; } : (x, y, z, r) => { x -= scx; y -= scy; z -= scz; r += mg; const a = x * rX + z * rZ, b = x * uX + y * uY + z * uZ; for (let q = 0; q < E.length; q += 12) if (a * E[q] + b * E[q + 1] < E[q + 2] + r && a * E[q + 3] + b * E[q + 4] < E[q + 5] + r && a * E[q + 6] + b * E[q + 7] < E[q + 8] + r && a * E[q + 9] + b * E[q + 10] < E[q + 11] + r) return true; return false; };
    const night = !!this.P.night, lw = this.q || this.mobile ? 1 : 0, gen = (this.bGen || 0) * 2 + lw, rotors = this.rotors, anims = this.anims || (this.anims = []); let ng = 0; rotors.length = 0; anims.length = 0;
    const BM = this.blobM, ba = BM.instanceMatrix.array, shOn = this.rd.shadowMap.enabled, sd = this.sunDir, sl = Math.min(1.6, Math.hypot(sd.x, sd.z) / Math.max(0.25, sd.y)); let bn = 0;      // 땅 그림자는 해 반대쪽으로 조금 밀린다
    { const f = shOn && this.q < 2 && !(this.photo && this.TS); this.blN.value.set(f ? 34 : -1, f ? 52 : 0); }      // 스캔한 나무는 그림자 지도에 담기지 않은 것마다 얼룩을 깐다(가까워도): 거리로 옅게 하지 않는다
    const tsx = this.tshX, tsOn = !night && !!(this.photo && this.TS), su = Math.hypot(sd.x, sd.z) || 1, sux = sd.x / su, suz = sd.z / su; if (tsOn || this.tshD) { tsx.setTransform(1, 0, 0, 1, 0, 0); tsx.globalCompositeOperation = 'copy'; tsx.drawImage(this.tshR, 0, 0); tsx.globalCompositeOperation = 'lighter'; this.cshT.value.needsUpdate = true; this.tshD = tsOn; }
    if (this.photo && this.TS) this.trBegin(); this.manBegin(); const cX = c0.x - this.ox, cZ = c0.z - this.oz, gF = this.gvF.value, sk0 = this.skF[0] / SEG, sk1 = this.skF[1] / SEG, sd0 = this.sdU.value.x, sd1 = this.sdU.value.y;
    for (let q = 0; q < j1 - j0; q++) {
      const j = bw === 2 ? j1 - 1 - q : j0 + q, lap = Math.floor(j / n), i = j - lap * n, L = props[i]; if (!L) continue;
      const dj = bw === 2 ? camSeg - j : bw ? Math.abs(j - camSeg) : j - camSeg;      // 카메라가 보는 쪽으로 몇 칸 앞인가(finB 2: 뒤를 돌아본다, 1: 돌아보는 중이라 앞뒤 모두)
      const ddx = lap * pc.dx - this.ox, ddz = lap * pc.dz - this.oz, lod = dj > nearSeg || dj < -20 ? 1 : 0, h = pc.hd[i], gr = rt.grade[i];
      for (const p of L) {
        if (p.tuft && (dj > 110 || this.q > 1)) continue;      // 풀포기는 220 m 안쪽만
        if (p.far && dj > p.far * (lw ? 0.6 : 1)) continue;
        if (p.tr) {      // 스캔한 나무(04c5-trees.js). 땅이 투명해지는 곳(800 m) 앞에서 작아지며 사라진다
          const X = p.x + ddx, Z = p.z + ddz, rb = camSeg - j, d = Math.hypot(X - cX, Z - cZ), py = p.sk ? p.y - p.sk * Math.max(rb > 0 ? g3step(115, 225, rb) : g3step(sk0, sk1, -rb), g3step(sd0, sd1, d)) : p.y, dk = (gF.y - d) / (gF.y - gF.x); if (dk < 0.05) continue; const cs = E.length > 0 && d < this.trN + 14 && inSh(X, p.y + 0.5 * p.s, Z, Math.max(0.55, p.tr.S.rad) * p.s); this.trPut(p, X, py, Z, d, dj > -12, cs, Math.min(1, dk, rb > 168 ? Math.max(0.02, (200 - rb) / 32) : rb < -350 ? Math.max(0.02, (400 + rb) / 50) : 1));
          if (tsOn && dj > -60) {      // 나무마다 그늘 지도에 얼룩덜룩한 그늘을 찍는다(해 반대쪽으로 밀고 그쪽으로 길게)
            const D = p.blob * p.s * 2.5, L = D + p.s * 0.5 * sl, off = p.s * 0.42 * sl, m = (D + L) * 0.5, lx = X - sux * off, lz = Z - suz * off;
            if (Math.abs(lx - cX) < 250 - m && Math.abs(lz - cZ) < 250 - m) { const ex = ((lx + this.ox) % 512 + 512) % 512, ez = ((lz + this.oz) % 512 + 512) % 512, f = (p.th * 7.3 % 2 + 2) % 2 < 1 ? -1 : 1, x1 = ex < m ? ex + 512 : ex > 512 - m ? ex - 512 : ex, z1 = ez < m ? ez + 512 : ez > 512 - m ? ez - 512 : ez;
              for (let k = 0; k < 4; k++) { if ((k & 1 && x1 === ex) || (k & 2 && z1 === ez)) continue; tsx.setTransform(suz * D * f, -sux * D * f, sux * L, suz * L, k & 1 ? x1 : ex, k & 2 ? z1 : ez); tsx.drawImage(this.tshS[cs && d < this.trN - 2 ? 1 : 0], -0.5, -0.5, 1, 1); } } }      // 모형으로 그리는 가까운 나무만 그림자 지도에 제대로 담긴다
          continue;
        }
        if (p.man) {      // 사진 옷감의 구경꾼(04c5-people.js)
          const X = p.x + ddx, Z = p.z + ddz; this.manPut(p, X, p.y, Z, dj, E.length > 0 && dj < 18 && inSh(X, p.y + 0.9, Z, 1.1));
          if (bn < 1600 && dj < 100 && dj > -4 && !night && (!shOn || dj > 15)) { const u = bn++ * 16; ba[u] = ba[u + 10] = 0.95; ba[u + 1] = ba[u + 2] = ba[u + 3] = ba[u + 4] = ba[u + 6] = ba[u + 7] = ba[u + 8] = ba[u + 9] = ba[u + 11] = 0; ba[u + 5] = 1; ba[u + 12] = X - sd.x * 0.2 * sl; ba[u + 13] = p.y + 0.08; ba[u + 14] = Z - sd.z * 0.2 * sl; ba[u + 15] = 1; }
          continue;
        }
        if (p.gen !== gen) {      // 방향과 들어갈 통은 코스(또는 화질 단계)가 바뀔 때 한 번만 정한다: 10 m 마다 수천 개를 다시 채우므로 삼각함수와 이름 찾기를 되풀이하면 느린 기기가 멈칫한다
          const th = (p.rot == null ? -h + (p.flip ? Math.PI : 0) : p.rot) + (p.yaw || 0); p.gen = gen; p.th = th; p.cs = Math.cos(th) * p.s; p.sn = Math.sin(th) * p.s; p.ly = p.lin ? -Math.cos(th + h) * gr * p.s : p.gx != null ? p.gx * p.sn + p.gz * p.cs : 0; p.lx = p.gx != null ? p.gx * p.cs - p.gz * p.sn : 0; p.nr = p.k === 'fan' && lw ? 9 : p.near; p.b0 = p.b1 = null;
        }
        const ld = Math.min(p.near ? (dj > p.nr || dj < -5 ? 1 : 0) : p.tuft && dj > 30 ? 1 : lod, p.lods - 1);
        const b = ld ? p.b1 || (p.b1 = this.bucket(p.k, p.lin || p.far1 ? p.v : p.near ? p.v % (p.k === 'fan' ? 8 : 4) : 0, 1)) : p.b0 || (p.b0 = this.bucket(p.k, p.near && lw ? p.v % 8 : p.v, 0)); if (b.n >= b.cap) continue;      // 먼 것은 모양을 하나로 (그리기 호출을 줄인다)
        const a = b.a, w = b.n++ * 16, th = p.th, c = p.cs, s = p.sn, X = p.x + ddx, Z = p.z + ddz, rb = camSeg - j, py = p.sk ? p.y - p.sk * Math.max(rb > 0 ? g3step(115, 225, rb) : g3step(sk0, sk1, -rb), g3step(sd0, sd1, Math.hypot(X - cX, Z - cZ))) : p.y, hk = rb > 168 ? Math.max(0.02, (200 - rb) / 32) : 1;      // 땅이 끝나는 곳에서는 먼 산과 함께 낮아진다. 뒤쪽 끝의 나무는 서서히 가라앉아 사라진다
        a[w] = c; a[w + 1] = p.lx; a[w + 2] = -s; a[w + 3] = 0; a[w + 4] = 0; a[w + 5] = (p.sy ? p.s * p.sy : p.s) * hk; a[w + 6] = 0; a[w + 7] = 0;
        a[w + 8] = s; a[w + 9] = p.ly; a[w + 10] = c; a[w + 11] = 0; a[w + 12] = X; a[w + 13] = py; a[w + 14] = Z; a[w + 15] = 1;      // 난간·담은 길의 기울기를, 차·짐승·천막은 땅의 기울기(gx, gz)를 따라 눕힌다
        if (p.blob && !night && bn < 1600 && dj < 230 && (!shOn || dj > (this.photo ? 24 : 15))) { this.blobSun(ba, bn++ * 16, X, p.y + 0.12, Z, p.blob * p.s * 2.2, p.s * 0.22 * sl, p.blob * p.s * 0.6 * sl); }
        if (p.anim && dj < 75 && dj > -6 && anims.length < 500) { b.fix = 1; anims.push({ t: p.anim, b, w, y: p.y, th, s: p.s, ph: p.ph || 0, amp: p.amp == null ? 1 : p.amp }); }
        if (p.cloth != null) {      // 깃발 천: 깃대 꼭대기에 달고, 가까우면 바람에 흔든다
          const cb = this.bucket(this.photo ? 'flag:clothP' : 'flag:cloth', p.cloth, 0); if (cb.n < cb.cap) { const u = cb.n++ * 16, pv = this.flagPiv || (this.flagPiv = this.info('flag').pivot || [0, 4.8, 0]), ca = cb.a;
            ca.set(a.subarray(w, w + 16), u); ca[u + 12] = X + c * pv[0] + s * pv[2]; ca[u + 13] = p.y + pv[1]; ca[u + 14] = Z - s * pv[0] + c * pv[2];
            if (!this.photo && dj < 90 && dj > -6) anims.push({ t: 'wave', b: cb, w: u, th, s: 1, ph: p.ph || 0, amp: 1 }); } }
        if (p.glow && night) { const g = this.bucket('lampN:glow', 0, 0); if (g.n < g.cap) g.a.set(a.subarray(w, w + 16), g.n++ * 16); }
        if (p.hub && j - camSeg < 400 && rotors.length < 24) rotors.push({ x: X + (c * p.hub[0] + s * p.hub[2]), y: py + p.hub[1] * p.s, z: Z + (-s * p.hub[0] + c * p.hub[2]), th, s: p.s, ph: (p.x * 0.37) % 6.283 });
        if (p.lamp && night && ng < this.nGlow && j - camSeg < 260) {      // 등갓(길 쪽으로 높이의 0.2배)에 빛무리, 길바닥에 빛 웅덩이
          const cx = pc.px[i], cz = pc.pz[i], dx = cx - p.x, dz = cz - p.z, gp = this.glow.geometry.attributes.position.array, pa = this.pool.instanceMatrix.array, u = ng * 16;
          gp[ng * 3] = X + c * 0.2; gp[ng * 3 + 1] = p.y + p.lamp * 0.95; gp[ng * 3 + 2] = Z - s * 0.2;
          pa.fill(0, u, u + 16); pa[u] = 17; pa[u + 5] = 1; pa[u + 10] = 17; pa[u + 15] = 1; pa[u + 12] = p.x + dx * 0.62 + ddx; pa[u + 13] = rt.elev[i] + 0.018; pa[u + 1] = 17 * gr * Math.sin(h); pa[u + 9] = -17 * gr * Math.cos(h); pa[u + 14] = p.z + dz * 0.62 + ddz; ng++;
        }
        if (b.ns >= 0 && inSh(X, p.y + b.cy * p.s, Z, b.r * p.s * (p.sy > 1 ? p.sy : 1))) {      // 그림자를 드리우는 것은 앞쪽으로 모은다. 움직이는 것이 든 통(anims 가 자리 번호를 기억한다)은 옮기지 않고 통째로
          if (b.fix) b.all = 1; else { const v = b.ns++ * 16; if (v !== w) for (let t = 0; t < 16; t++) { const e = a[v + t]; a[v + t] = a[w + t]; a[w + t] = e; } } }
      }
    }
    if (this.photo && this.TS) this.trEnd(); this.manEnd();
    for (const b of this.buckets.values()) if (!b.dyn) { this.upB(b); if (b.ns >= 0) b.mesh.castShadow = b.all > 0 || b.ns > 0; }
    BM.count = bn; BM.visible = bn > 0; this.up(BM.instanceMatrix, bn);
    if (this.city) T3Night.fill(this, camSeg); this.glow.visible = ng > 0 && !(this.city && this.fb); this.pool.visible = ng > 0 && !this.city; this.glow.geometry.setDrawRange(0, ng); this.up(this.glow.geometry.attributes.position, ng); this.pool.count = ng; this.up(this.pool.instanceMatrix, ng);
    // 아치·표지판 (몇 개 안 되므로 따로 둔다)
    const seen = new Set();
    for (const s of rt.t3.singles) {
      let j = s.i + Math.floor(j0 / n) * n; if (j < j0) j += n; if (j >= j1) continue;
      const key = (s.arch ? 'a' : 's') + s.i; seen.add(key); let o = this.singles.get(key);
      if (!o) { o = this.single(s); this.singles.set(key, o); this.propG.add(o); }
      const lap = Math.floor(j / n), i = j - lap * n, h = pc.hd[i], om = s.om || 0;
      if (o.userData.start) o.userData.start(!lap);      // 첫 바퀴의 문은 START, 그다음부터는 FINISH
      o.position.set(pc.px[i] + Math.cos(h) * om + lap * pc.dx - this.ox, rt.elev[i], pc.pz[i] + Math.sin(h) * om + lap * pc.dz - this.oz); o.rotation.y = -h; o.visible = true; if (o.userData.decal) o.userData.decal.rotation.x = Math.atan(rt.grade[i] || 0);
      const sh = inSh(o.position.x, o.position.y + 3, o.position.z, 8); if (o.userData.sh !== sh) { o.userData.sh = sh; o.traverse(x => { if (x.isMesh && x !== o.userData.decal) x.castShadow = sh; }); }
    }
    for (const [k, o] of this.singles) if (!seen.has(k)) o.visible = false;
    this.fillPaint(camSeg); this.fillBoards(camSeg);
    if (this.fillAt < -1e8) { this.fillGrove(camSeg); this.fillGrass(camSeg); this.fillCarp(camSeg); this.gvAt = camSeg - 3; this.cpAt = camSeg - 2; this.grAt = camSeg - 1; }      // 처음이거나 원점을 옮겼으면 한꺼번에
    this.fillAt = camSeg;
  },
  // 숲·풀은 사물과 다른 장에서 하나씩 채운다(한 장에 몰리면 느린 기기가 10 m 마다 멈칫한다)
  fillMore(camSeg) {
    if (Math.abs(camSeg - this.gvAt) >= 5) { this.fillGrove(camSeg); this.gvAt = camSeg; } else if (Math.abs(camSeg - this.cpAt) >= 5) { this.fillCarp(camSeg); this.cpAt = camSeg; } else if (Math.abs(camSeg - this.grAt) >= 5) { this.fillGrass(camSeg); this.grAt = camSeg; }
  },
  fillGrove(camSeg) {      // 먼 비탈의 숲 (단계 2·3 은 하나 걸러 하나)
    const pc = this.pc, n = pc.n, j1 = camSeg + (this.finB === 2 ? 30 : T3_AHEAD * T3_CH), M = this.groveM, a = M.instanceMatrix.array, cl = M.instanceColor.array, half = this.q > 1; let g = 0;
    for (let j = camSeg - (this.finB ? T3_REAR * T3_CH - 10 : 16); j < j1 && g < 1990; j++) { const lap = Math.floor(j / n), L = this.groveAt(j - lap * n), dx = lap * pc.dx - this.ox, dz = lap * pc.dz - this.oz;
      for (let q = 0; q < L.length && g < 2000; q += 12) { if (half && (j + q / 12) % 2) continue; const u = g * 16, s = L[q + 3] * (half ? 1.2 : 1); a[u] = s; a[u + 1] = L[q + 5]; a[u + 2] = L[q + 6]; a[u + 3] = L[q + 4]; a[u + 4] = 0; a[u + 5] = s; a[u + 7] = L[q + 10]; a[u + 6] = (L[q] * 0.013 + L[q + 1] * 0.017) % 1; a[u + 8] = L[q + 11]; a[u + 9] = j * SEG; a[u + 10] = s; a[u + 11] = 0; a[u + 12] = L[q] + dx; a[u + 13] = L[q + 2]; a[u + 14] = L[q + 1] + dz; a[u + 15] = 1; cl[g * 3] = L[q + 7]; cl[g * 3 + 1] = L[q + 8]; cl[g * 3 + 2] = L[q + 9]; g++; } }
    M.count = g; M.visible = g > 0; this.up(M.instanceMatrix, g); this.up(M.instanceColor, g);
  },
  // 하나씩 그리는 것들의 그림자 재질: 기본 재질을 인스턴스와 번갈아 쓰면 매 장 셰이더를 다시 고른다
  depOne() { return this.dep1 || (this.dep1 = new THREE.MeshDepthMaterial({ depthPacking: THREE.RGBADepthPacking })); },
  single(s) {
    let o = null;
    if (this.photo && s.arch) { try { o = T3Event.arch(s.type); } catch (e) { o = null; console.warn(e); } }
    if (!o && typeof T3Props !== 'undefined') { try { o = s.arch ? T3Props.arch(s.type) : T3Props.sign(s.text); } catch (e) { o = null; } }
    if (!o) {      // 대신 쓰는 단순한 도형
      o = new THREE.Group(); const col = { finish: '#22262c', kom: '#e5484d', sprint: '#2fa66a', end: '#8b929c' }[s.type] || '#1f6feb', m = new THREE.MeshLambertMaterial({ color: col });
      if (s.arch) { for (const x of [-5, 5]) { const p = new THREE.Mesh(new THREE.BoxGeometry(0.35, 6.6, 0.35), m); p.position.set(x, 3.3, 0); o.add(p); } const b = new THREE.Mesh(new THREE.BoxGeometry(10.4, 1.3, 0.4), m); b.position.set(0, 5.9, 0); o.add(b); }
      else { const p = new THREE.Mesh(new THREE.BoxGeometry(0.1, 2.6, 0.1), m); p.position.y = 1.3; o.add(p); const b = new THREE.Mesh(new THREE.BoxGeometry(1.1, 0.7, 0.06), m); b.position.y = 2.2; o.add(b); }
    }
    o.traverse(x => { if (x.isMesh) { x.castShadow = !x.userData.flat; x.receiveShadow = true; x.customDepthMaterial = this.depOne(); } });
    if (s.arch) {      // 아치 아래 길바닥의 선: 결승선은 바둑판, KOM 은 빨강, 스프린트는 초록
      const c = document.createElement('canvas'); c.width = 256; c.height = 32; const g = c.getContext('2d', T3_RD), col = { kom: '#e5484d', sprint: '#2fa66a' }[s.type];
      g.fillStyle = '#f2f2f2'; g.fillRect(0, 0, 256, 32);
      if (s.type === 'finish') { g.fillStyle = '#17191d'; for (let x = 0; x < 16; x++) for (let y = 0; y < 2; y++) if ((x + y) & 1) g.fillRect(x * 16, y * 16, 16, 16); }
      else if (col) { g.fillStyle = col; g.fillRect(0, 9, 256, 14); }
      const t = new THREE.CanvasTexture(c); t.colorSpace = THREE.SRGBColorSpace; const pg = new THREE.PlaneGeometry(6.44, s.type === 'finish' ? 0.8 : 0.5); pg.rotateX(-Math.PI / 2);
      const pm = new THREE.MeshLambertMaterial({ map: t, polygonOffset: true, polygonOffsetFactor: -3, polygonOffsetUnits: -3 }); if (this.photo) { pm.transparent = true; pm.depthWrite = false; pm.onBeforeCompile = sh => T3Event.paint(sh, 1); pm.customProgramCacheKey = () => 't3line'; }
      const m = new THREE.Mesh(pg, pm); m.position.y = 0.03; m.receiveShadow = true; o.add(m); o.userData.decal = m;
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
  // 길섶의 짧은 풀 한 장: 1 m 남짓한 자리에 낮은 잎 판 여섯 장
  carpGeo() {
    const r = rng(23), pos = [], nor = [], col = [], uv = [];
    for (let k = 0; k < 6; k++) {
      const a = k * 1.047 + (r() - 0.5) * 0.8, cx = Math.cos(a), cz = Math.sin(a), ox = (r() - 0.5) * 0.85, oz = (r() - 0.5) * 0.85, w = 0.27 + r() * 0.1, h = 0.14 + r() * 0.07, ln = (r() - 0.5) * 0.08;
      const V = [[-1, 0], [1, 0], [1, 1], [-1, 1]].map(([u, v]) => ({ p: [ox + cx * w * u - cz * ln * v, h * v - 0.012, oz + cz * w * u + cx * ln * v], t: T3Props.card(4 + k % 2, (u + 1) / 2, v), c: 0.55 + 0.35 * v }));
      for (const q of [0, 1, 2, 0, 2, 3]) { const e = V[q]; pos.push(...e.p); nor.push(0, 1, 0); col.push(e.c, e.c, e.c); uv.push(...e.t); }
    }
    const g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3)); g.setAttribute('normal', new THREE.Float32BufferAttribute(nor, 3)); g.setAttribute('color', new THREE.Float32BufferAttribute(col, 3)); g.setAttribute('uv', new THREE.Float32BufferAttribute(uv, 2)); return g;
  },
  // 땅 격자(2 m × T3_NO)를 그대로 이은 높이와 기울기: 칸 i 에서 길 방향으로 u(0~1), 옆으로 om → this.gw { y, gx, gz 세계 좌표 기울기, gl 옆 기울기 }. 풀이 땅에서 뜨거나 묻히지 않는다
  gnd(i, om, u) {
    const K = T3_NO.length, sd = om < 0 ? -1 : 1, o = Math.abs(om), G = this.gndC || (this.gndC = { k: -1, y: new Float32Array(K * 2) }), key = i * 2 + (sd > 0 ? 1 : 0), Y = G.y, w = this.gw || (this.gw = { y: 0, gx: 0, gz: 0, gl: 0 });
    if (G.k !== key) { G.k = key; for (let k = 0; k < K; k++) { Y[k] = this.hAt(i, sd * T3_NO[k]); Y[K + k] = this.hAt(i + 1, sd * T3_NO[k]); } }
    let k = 0; while (k < K - 2 && o > T3_NO[k + 1]) k++;
    const d = T3_NO[k + 1] - T3_NO[k], f = clamp((o - T3_NO[k]) / d, 0, 1), a = Y[k], b = Y[k + 1], c = Y[K + k], e = Y[K + k + 1], h = this.pc.hd[i], cs = Math.cos(h), sn = Math.sin(h); let gl, gf;
    if (f + u <= 1) { w.y = a + f * (b - a) + u * (c - a); gl = (b - a) / d; gf = (c - a) / SEG; } else { w.y = e + (1 - f) * (c - e) + (1 - u) * (b - e); gl = (e - c) / d; gf = (e - b) / SEG; }
    gl *= sd; w.gl = gl; w.gx = gl * cs + gf * sn; w.gz = gl * sn - gf * cs; return w;
  },
  // 칸 j(한 바퀴를 넘어도 이어지는 번호)의 짧은 풀: [가로축 x·y·z, 세로축 x·y·z, 높이, x, y, z, r, g, b] × 개수. 달리면서 가까운 64칸만 들고 있는다
  carpAt(j) {
    const R = this.cpR || (this.cpR = Array.from({ length: 64 }, () => ({ j: NaN, n: 0, a: new Float32Array(T3_CN * 2 * 13) }))), S = R[((j % 64) + 64) % 64]; if (S.j === j) return S; S.j = j; S.n = 0;
    const rt = this.rt, P = this.P, pc = this.pc, n = pc.n, i = ((j % n) + n) % n, r = rng(i * 6101 + this.seed), o2 = this.v3, cc = this.v2c, A = S.a, span = this.tc.span, h = pc.hd[i], lit = this.ltU.value.z > 0, C0 = this.cpC || (this.cpC = new Float32Array(12)), U = this.rkU.value; if (!P.trees) return S;
    for (let sd = -1; sd <= 1; sd += 2) { const wet = P.water && (sd > 0 || P.water.both);
      for (let q = 0; q < 2; q++) for (let k = 0; k < 2; k++) { const om = sd * (k ? 13 : 5), m = (q * 2 + k) * 3; this.tcol((i + q) % n, om, this.hAt(i + q, om), 0, cc); C0[m] = cc.r; C0[m + 1] = cc.g; C0[m + 2] = cc.b; }
      for (let m = 0; m < T3_CN; m++) {
        const f = (m + r()) / T3_CN, nr = m < 4 ? 0.6 : 1, o = m < 4 ? 4.66 + r() * 0.4 : 5 + Math.pow((f - 4 / T3_CN) * T3_CN / (T3_CN - 4), 1.25) * 8, om = sd * o, u = r(), rot = r() * 6.283, br = 0.88 + r() * 0.22, w = this.gnd(i, om, u); let hs = (0.72 + r() * 0.6) * (1 - 0.7 * g3step(9, 12.9, o));
        if (this.isSolid(i, om, 0.34)) continue; if (wet) { hs *= g3step(0.5, 1.7, w.y - this.wl); } if (P.snow) hs *= 1 - g3step(0.45, 0.66, (w.y - rt.minE) / span + (r() - 0.5) * 0.14);
        const st = 1 - 1 / Math.hypot(w.gx, 1, w.gz); if (U.x > 0.5) hs *= 1 - g3step(U.y - 0.1, U.y - 0.02, st); if (lit) hs *= 1 - 0.8 * Math.max(0, -this.litAt(i, om, 0)); if (hs < 0.25) continue;
        this.xz(i, om, o2); const z = S.n++ * 13, cs = Math.cos(rot), sn = Math.sin(rot), fx = clamp((o - 5) / 8, 0, 1);
        A[z] = cs * nr; A[z + 1] = (w.gx * cs - w.gz * sn) * nr; A[z + 2] = -sn * nr; A[z + 3] = sn * nr; A[z + 4] = (w.gx * sn + w.gz * cs) * nr; A[z + 5] = cs * nr; A[z + 6] = hs;      // nr: 자갈 옆은 좁은 포기(경사진 채 길 위로 떠 나오지 않게)
        A[z + 7] = o2.x + Math.sin(h) * u * SEG; A[z + 8] = w.y; A[z + 9] = o2.z - Math.cos(h) * u * SEG;
        for (let c = 0; c < 3; c++) A[z + 10 + c] = lerp(lerp(C0[c], C0[3 + c], fx), lerp(C0[6 + c], C0[9 + c], fx), u) * br * (c < 2 ? 0.94 : 0.8);
      }
    }
    return S;
  },
  // 칸 i 의 풀포기 목록 [x, z, y, 크기, 돌림, r, g, b, 꽃(0/1), 기울기 x, 기울기 z] — 처음 볼 때 한 번 만들어 둔다
  grassAt(i) {
    const rt = this.rt, G = rt.t3.grass || (rt.t3.grass = new Array(rt.n)); if (G[i]) return G[i];
    const P = this.P, pc = this.pc, r = rng(i * 7919 + this.seed), out = [], o2 = this.v3, cc = this.v2c, h = pc.hd[i], fl = P.flowers, span = this.tc.span, lit = this.ltU.value.z > 0 ? 0.85 : 0, put = (x, z, y, s, rot, cr, cg, cb, f, w) => { const c = Math.cos(rot) * s, e = Math.sin(rot) * s; out.push(x, z, y, s, c, e, w.gx * c - w.gz * e, w.gx * e + w.gz * c, cr, cg, cb, f); };
    if (P.trees) for (let side = -1; side <= 1; side += 2) for (let k = 0; k < 15; k++) {
      const u = r(), om = side * (4.5 + u * u * 19), t = r(), gz = T3Goods.graze(i, side), sz = (0.75 + r() * 0.9) * (0.62 + 0.38 * Math.min(1, u * 4)) * (gz ? 0.5 : 1), rot = r() * 6.283, br = 0.72 + r() * 0.3, w = this.gnd(i, om, t), y = w.y; if (this.isSolid(i, om, 0.22 * sz) || gz && r() < 0.35) continue;
      if (P.water && side > 0 && y < this.wl + 0.25) continue; if (P.snow && (y - rt.minE) / span > 0.62 + r() * 0.35) continue;
      if (Math.abs(y - rt.elev[i]) > 1 && Math.abs(w.gl) > 0.71 && r() < 0.8) continue;      // 갈라진 바위 벽에는 풀이 드문드문 난다
      this.xz(i, om, o2); const x = o2.x + Math.sin(h) * t * SEG, z = o2.z - Math.cos(h) * t * SEG; if (lit && r() < lit * -this.litAt(i, om, 0)) continue;
      if (fl && !(P.snow && (y - rt.minE) / span > 0.5) && g3noise(i * SEG / 26 + this.seed, side * 3.7 + om / 14) > 0.56 && r() < 0.55) { cc.set(fl[Math.floor(r() * fl.length)]); put(x, z, y, sz * 1.1, rot, cc.r, cc.g, cc.b, 1, w); if (r() < 0.5) continue; }
      this.tcol(i, om, y, 0, cc); put(x, z, y, sz, rot, cc.r * br * 0.94, cc.g * br * 0.94, cc.b * br * 0.76, 0, w);
    }
    return G[i] = new Float32Array(out);
  },
  fillGrass(camSeg) {
    if (this.photo) return this.fillGrassP(camSeg);
    const pc = this.pc, n = pc.n, gm = this.grassM, fm = this.flowerM, ga = gm.instanceMatrix.array, fa = fm.instanceMatrix.array, gc = gm.instanceColor.array, fc = fm.instanceColor.array;
    const reach = this.q > 1 ? 22 : (this.q || this.mobile) ? 40 : 70; let ng = 0, nf = 0;
    for (let j = camSeg - (this.finB ? 36 : 5), je = camSeg + (this.finB ? 6 : reach); j < je; j++) {
      const lap = Math.floor(j / n), i = j - lap * n, L = this.grassAt(i), ddx = lap * pc.dx - this.ox, ddz = lap * pc.dz - this.oz, far = j - camSeg > 38;
      for (let w = 0, k = 0; w < L.length; w += 12, k++) {
        if (far && (k & 1)) continue;      // 먼 곳은 절반만
        const fl = L[w + 11] > 0; if (fl ? nf >= T3_NF : ng >= T3_NG) continue;
        const a = fl ? fa : ga, c = fl ? fc : gc, q = fl ? nf++ : ng++, u = q * 16;
        a[u] = a[u + 10] = L[w + 4]; a[u + 1] = L[w + 6]; a[u + 2] = -L[w + 5]; a[u + 3] = 0; a[u + 4] = 0; a[u + 5] = L[w + 3]; a[u + 6] = 0; a[u + 7] = 0; a[u + 8] = L[w + 5]; a[u + 9] = L[w + 7]; a[u + 11] = 0; a[u + 12] = L[w] + ddx; a[u + 13] = L[w + 2]; a[u + 14] = L[w + 1] + ddz; a[u + 15] = 1;
        c[q * 3] = L[w + 8]; c[q * 3 + 1] = L[w + 9]; c[q * 3 + 2] = L[w + 10];
      }
    }
    for (const [m, k] of [[gm, ng], [fm, nf]]) { m.count = k; m.visible = k > 0; this.up(m.instanceMatrix, k); this.up(m.instanceColor, k); }
  },
  fillCarp(camSeg) {      // 짧은 풀(단계 0·1): 뒤 두 칸부터. 다섯 칸마다 다시 채우므로 사라지는 거리(carpU)보다 다섯 칸 더 앞까지
    if (this.photo) return; const pc = this.pc, n = pc.n, cm = this.carpM, ca = cm.instanceMatrix.array, cc = cm.instanceColor.array, cr = this.q > 1 || this.noCarp ? 0 : this.lite || this.mobile ? 18 : 26; let nc = 0;
    if (cr) for (let j = camSeg - (this.finB ? cr : 2), je = camSeg + (this.finB ? 4 : cr); j < je; j++) { const S = this.carpAt(j), A = S.a, lap = Math.floor(j / n), ddx = lap * pc.dx - this.ox, ddz = lap * pc.dz - this.oz;
      for (let k = 0, z = 0; k < S.n; k++, z += 13) { const u = nc * 16; ca[u] = A[z]; ca[u + 1] = A[z + 1]; ca[u + 2] = A[z + 2]; ca[u + 3] = 0; ca[u + 4] = 0; ca[u + 5] = A[z + 6]; ca[u + 6] = 0; ca[u + 7] = 0; ca[u + 8] = A[z + 3]; ca[u + 9] = A[z + 4]; ca[u + 10] = A[z + 5]; ca[u + 11] = 0; ca[u + 12] = A[z + 7] + ddx; ca[u + 13] = A[z + 8]; ca[u + 14] = A[z + 9] + ddz; ca[u + 15] = 1; const v = nc++ * 3; cc[v] = A[z + 10]; cc[v + 1] = A[z + 11]; cc[v + 2] = A[z + 12]; } }
    cm.count = nc; cm.visible = nc > 0; this.up(cm.instanceMatrix, nc); this.up(cm.instanceColor, nc);
  },

  /* --- 움직이는 것들: 맞은편 차로의 차, 길가를 걷거나 뛰는 사람, 물 위를 오가는 배 ---
     차와 사람은 코스에 박아 두지 않고 내 라이더 앞쪽에 그때그때 내보낸다(거리 z 와 옆 거리로만 자리를 정하므로 한 바퀴를 넘거나 원점을 옮겨도 그대로다).
     상태는 this.lv 에 있다: cars [{ on, k 종류, z, lx 옆(m, 왼쪽이 −), sp 속도 }], walk [{ on, z, om 옆, dir, sp }], t 다음 차까지 남은 초, clash 라이더를 피할 자리가 없어 차를 감춘 횟수(0 이어야 한다) */
  liveReset() {
    const S = this.lv || (this.lv = { cars: [], walk: [], t: 0, clash: 0, first: true, xb: null, xt: 0 });
    for (const c of S.cars) { c.on = false; if (c.mesh) c.mesh.visible = false; }
    for (const w of S.walk) w.on = false;
    this.meetReset(); S.t = 6 + Math.random() * 10; S.first = true; S.clash = 0; S.xb = null; S.xt = 12 + Math.random() * 14;
    for (const o of this.riders) if (o) { o.sq = 0; o.lx = null; }
    this.liveInit();
    this.wkM && (this.wkM.count = 0); this.mvBlob.count = 0; this.rdBlob.count = 0; this.bikL.visible = false; this.carL.visible = false; this.carP.count = 0; this.wakeM.count = 0;
  },
  liveInit() {
    if (this.mvBlob) return; const sc = this.scene, tx = this.pool.material.map, off = { polygonOffset: true, polygonOffsetFactor: -4, polygonOffsetUnits: -4 };
    const im = (geo, mat, cap, ro) => { const m = new THREE.InstancedMesh(geo, mat, cap); m.frustumCulled = m.matrixAutoUpdate = false; m.count = 0; if (ro) m.renderOrder = ro; sc.add(m); return m; };
    { const m = this.blobM.material.clone(); m.opacity = 0.6; m.map = this.rdbT; m.polygonOffsetFactor = m.polygonOffsetUnits = -2; this.rdBlob = im(this.blobM.geometry, m, 12, 1); }      // 라이더 밑의 접지 그림자(가늘고 진하게)
    this.mvBlob = im(this.blobM.geometry, this.mvBm, 12, 1);      // 차·사람 밑의 땅 그림자(먼 나무 밑에 까는 얼룩과 같은 것)
    // 밤(과 비·안개)의 전조등: 빛나는 점 둘과 길바닥의 빛. 가로등처럼 더하기 섞기로만 그린다(진짜 광원이 아니다)
    { const pg = new THREE.BufferGeometry(); pg.setAttribute('position', new THREE.BufferAttribute(new Float32Array(30), 3)); pg.setAttribute('color', new THREE.BufferAttribute(new Float32Array(30), 3));
      this.carL = new THREE.Points(pg, new THREE.PointsMaterial({ map: this.glow.material.map, size: 2.6, sizeAttenuation: true, transparent: true, blending: THREE.AdditiveBlending, depthWrite: false, vertexColors: true, fog: false })); this.carL.frustumCulled = false; this.carL.visible = false; sc.add(this.carL);
      this.carP = im(this.pool.geometry, new THREE.MeshBasicMaterial(Object.assign({ map: tx, transparent: true, blending: THREE.AdditiveBlending, depthWrite: false, color: 0xffe6bc, opacity: 0.5, fog: false }, off)), 14); this.carP.setColorAt(0, new THREE.Color(1, 1, 1)); }
    // 자전거의 빨간 후미등(저마다 다른 박자로 깜빡인다). 앞을 비추는 빛은 자동차 전조등의 길바닥 빛(carP)을 작게 함께 쓴다
    { const pg = new THREE.BufferGeometry(); pg.setAttribute('position', new THREE.BufferAttribute(new Float32Array(36), 3)); pg.setAttribute('color', new THREE.BufferAttribute(new Float32Array(36), 3));
      this.bikL = new THREE.Points(pg, new THREE.PointsMaterial({ map: this.glow.material.map, size: 0.62, sizeAttenuation: true, transparent: true, blending: THREE.AdditiveBlending, depthWrite: false, vertexColors: true, fog: false })); this.bikL.frustumCulled = false; this.bikL.visible = false; sc.add(this.bikL); }
    // 배가 지나간 자리의 물살: 뱃머리 쪽이 좁고 뒤로 갈수록 퍼지며 옅어지는 흰 띠
    { const c = document.createElement('canvas'), l = document.createElement('canvas'); c.width = l.width = 64; c.height = l.height = 128; const g = c.getContext('2d', T3_RD), q = l.getContext('2d', T3_RD), gr = q.createLinearGradient(0, 0, 0, 128);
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
  carNear(z) { const S = this.lv; if (S) for (const c of S.cars) if (c.on && c.z - z > -12 && c.z - z < 170) return true; if (S) for (const c of S.cyc || []) if (c.on && c.z - z > -5 && c.z - z < 48) return true; return false; },      // 자전거는 가까이 와서야 비킨다
  // 맞은편 차: 자유 라이드·워크아웃에서만 다닌다(레이스는 길을 막고 치르는 것으로 본다). 「옆에서」 시점은 이때 오른쪽 길섶으로 옮겨 가므로 차가 그대로 다닌다
  carStep(v, dt, camS, CM) {
    const S = this.lv, ride = typeof Game !== 'undefined' ? Game.ride : null, me = v.riders[0];
    if (this.liveOff || !ride || (ride.mode !== 'free' && ride.mode !== 'workout') || !this.has('car')) { for (const c of S.cars) if (c.on) { c.on = false; c.mesh.visible = false; } return; }
    let live = 0;
    for (const c of S.cars) { if (!c.on) continue; c.z -= c.sp * dt; c.spin.value = (c.spin.value - Math.min(c.sp / c.D.wr, 13) * dt) % 6.2831853; if (c.z < camS - (this.finB ? 330 : 45)) { c.on = false; c.mesh.visible = false; } else live++; }
    for (const a of S.cars) if (a.on) for (const b of S.cars) { const gap = 16 + (a.len + b.len) / 2; if (b.on && b !== a && a.z >= b.z && a.z - b.z < gap) { a.z = b.z + gap; a.sp = Math.min(a.sp, b.sp); } }      // 앞차를 따라잡으면 속도를 맞춘다
    if ((S.t -= dt) > 0 || ride.done || ride.ini) return;      // 출발 장면 동안에는 카메라가 맞은편 차로에 서 있다
    const own = T3_TRAF[this.rt.id], cfg = own === 0 ? null : own || T3_TRAF[this.rt.def.theme] || T3_TRAF.hills, z = me.z + (this.P.night ? 420 : 560); if (!cfg) { S.t = 60; return; }
    if (S.cyc && S.cyc.some(c => c.on && c.z > me.z - 8)) { S.t = 2; return; }      // 맞은편에서 자전거가 오는 동안은 기다린다
    S.t = lerp(cfg[0], cfg[1], Math.random());
    if (live >= (this.q >= 2 ? 1 : 2)) return; for (const o of S.cars) if (o.on && Math.abs(o.z - z) < 70) { S.t = 5; return; }
    let c = S.cars.find(x => !x.on); if (!c) { c = { on: false, mesh: null }; S.cars.push(c); }
    let left = 9; for (const r of v.riders) left = Math.min(left, r.x);
    let k = { c: 'car', t: 'truck', b: 'bus' }[cfg[4][Math.floor(Math.random() * cfg[4].length)]]; if ((k === 'bus' && left < -0.15) || !this.has(k)) k = 'car';      // 왼쪽 차로까지 나와 달리는 라이더가 있으면 폭이 넓은 버스는 내지 않는다
    const kn = T3Goods.swap(k), bus = k === 'bus'; if (kn) k = kn;      // 실물 같은 차(04c5-goods.js)
    const v0 = Math.floor(Math.random() * (this.info(k).variants || 1)), vr = bus ? v0 % 2 + (this.P.night ? 2 : 0) : v0, D = kn ? T3Goods.dim(k, vr) : T3_CARS[k]; if (c.mesh && !!c.ax !== !!kn) { this.scene.remove(c.mesh); c.mesh = null; c.ax = null; }
    if (!c.mesh) { c.spin = { value: 0 }; if (kn) c.gm = this.goodsSpin(c); } const geo = kn ? this.goodsCar(c, k, vr) : this.geo(k, vr, 0); if (!kn) c.geos = null;
    if (!c.mesh) { const m = c.mesh = new THREE.Mesh(geo, kn ? c.gm : this.spinMat(c.spin)); m.rotation.order = 'YXZ'; m.castShadow = m.receiveShadow = true; m.customDepthMaterial = this.depOne(); this.scene.add(m); } else c.mesh.geometry = geo;
    c.on = true; c.age = 0; c.k = k; c.v = vr; c.z = z; c.sp = lerp(cfg[2], cfg[3], Math.random()) / 3.6; c.hw = D.hw; c.len = D.len; c.D = D; c.lx = c.base = -(D.lane + Math.random() * 0.14);
  },
  // 땅 그림자 얼룩 하나를 n 번째 자리에 적고 다음 자리 번호를 돌려준다 (12개까지)
  // 나무 밑의 그늘 얼룩 하나: 해 반대쪽으로 off 만큼 밀고 그 방향으로 길게 늘인다(sl = 해가 낮은 정도)
  blobSun(ba, u, X, Y, Z, D, off, len, gx = 0, gz = 0) { const sd = this.sunDir, h = Math.hypot(sd.x, sd.z) || 1, ux = sd.x / h, uz = sd.z / h, L = D + len, gu = clamp(gx * ux + gz * uz, -0.7, 0.7), ga = clamp(gx * uz - gz * ux, -0.7, 0.7); ba[u] = uz * D; ba[u + 1] = ga * D; ba[u + 2] = -ux * D; ba[u + 8] = ux * L; ba[u + 9] = gu * L; ba[u + 10] = uz * L; ba[u + 3] = ba[u + 4] = ba[u + 6] = ba[u + 7] = ba[u + 11] = 0; ba[u + 5] = 1; ba[u + 12] = X - ux * off; ba[u + 13] = Y - gu * off; ba[u + 14] = Z - uz * off; ba[u + 15] = 1; },      // off = 해 반대쪽으로 미는 거리, len = 그쪽으로 늘이는 길이, gx·gz = 땅의 기울기(x·z 로 1 m 갈 때 높아지는 양)
  blobPut(BA, n, X, Y, Z, h, g, sx, sz) { if (n >= 12) return n; const u = n * 16, c = Math.cos(-h), s = Math.sin(-h); BA.fill(0, u, u + 16); BA[u] = c * sx; BA[u + 2] = -s * sx; BA[u + 5] = 1; BA[u + 8] = s * sz; BA[u + 9] = -g * sz; BA[u + 10] = c * sz; BA[u + 12] = X; BA[u + 13] = Y; BA[u + 14] = Z; BA[u + 15] = 1; return n + 1; },
  liveDraw(v, dt, camS, camSeg) {
    const S = this.lv, pt = this.pt, me = v.riders[0], night = !!this.P.night, lit = night || this.tod === 'rain' || this.tod === 'fog', BA = this.mvBlob.instanceMatrix.array, PA = this.carP.instanceMatrix.array, fog = this.scene.fog; let nb = 0, nl = 0, np = 0, nk = 0;
    const poolPut = (q, lx, sx, sz, k) => { const u = np * 16, cs = Math.cos(-q.h), sn = Math.sin(-q.h); PA.fill(0, u, u + 16); PA[u] = cs * sx; PA[u + 2] = -sn * sx; PA[u + 5] = 1; PA[u + 8] = sn * sz; PA[u + 9] = -q.g * sz; PA[u + 10] = cs * sz; PA[u + 12] = q.x + Math.cos(q.h) * lx - this.ox; PA[u + 13] = q.y + 0.06; PA[u + 14] = q.z + Math.sin(q.h) * lx - this.oz; PA[u + 15] = 1; this.carP.setColorAt(np++, this.v2c.setScalar(k)); };
    const KP = this.bikL.geometry.attributes.position.array, KC = this.bikL.geometry.attributes.color.array;
    // 라이더 밑의 접지 그림자: 바퀴가 길에 닿은 느낌을 준다. 해 그림자를 끈 단계(3)에서 눕힌 그림자(lay)가 없는 먼 라이더는 더 넓게
    { const off = !this.rd.shadowMap.enabled, RA = this.rdBlob.instanceMatrix.array; let rn = 0;
      for (let k = 0; k < v.riders.length; k++) { const q = v.riders[k], o = this.riders[k], rel = q.z - me.z; if (q.ghost || !o || o.fd <= 0 || rel > 60) continue;
        const c = this.at(q.z, pt), lx = o.lx == null ? q.x * ROAD_W : o.lx; rn = this.blobPut(RA, rn, c.x + Math.cos(c.h) * lx - this.ox, c.y + 0.03, c.z + Math.sin(c.h) * lx - this.oz, c.h, c.g, off ? lerp(0.95, 0.36, o.ly || 0) : 0.46, off ? 2.2 : 2.05);
        if (nk < 12) { const on = (this.time * (1.5 + (k % 4) * 0.13) + k * 0.37) % 1 < 0.45, z = o.kit ? o.kit.size[0] : 1, I = (night ? 1.9 : lit ? 1.5 : 0.75) * (on ? 1 : night ? 0.35 : 0.06) * o.fd, w = nk++ * 3, bk = 0.3 * z; KP[w] = c.x + Math.cos(c.h) * lx - Math.sin(c.h) * bk - this.ox; KP[w + 1] = c.y + 0.02 + 0.865 * z - c.g * bk; KP[w + 2] = c.z + Math.sin(c.h) * lx + Math.cos(c.h) * bk - this.oz; KC[w] = I; KC[w + 1] = I * 0.06; KC[w + 2] = I * 0.04; }
        if (night && !this.city && this.q < 2 && np < 11) poolPut(this.at(q.z + 6.5, this.pt2), lx, 2.3, 8.5, 0.34); }      // 밤에는 저마다 앞길을 비춘다
      for (const q of S.cyc || []) if (q.on && q.z - me.z < 60) { const c = this.at(q.z, pt); rn = this.blobPut(RA, rn, c.x + Math.cos(c.h) * q.lx - this.ox, c.y + 0.03, c.z + Math.sin(c.h) * q.lx - this.oz, c.h, c.g, off ? lerp(0.95, 0.36, q.ly || 0) : 0.46, off ? 2.2 : 2.05); }      // 맞은편에서 오는 자전거
      this.rdBlob.count = rn; if (rn) this.rdBlob.instanceMatrix.needsUpdate = true; }
    this.bikL.visible = nk > 0; if (nk) { this.bikL.geometry.setDrawRange(0, nk); this.bikL.geometry.attributes.position.needsUpdate = this.bikL.geometry.attributes.color.needsUpdate = true; }
    if (this.liveOff) { this.carL.visible = false; this.carP.count = this.mvBlob.count = this.wakeM.count = 0; if (this.wkM) this.wkM.count = 0; if (this.dynB) for (const b of this.dynB) b.mesh.count = 0; return; }      // (검사용: T3.liveOff = true 로 움직이는 것들을 끄고 그리기 호출·삼각형 수를 견준다)
    // --- 차: 라이더와 0.85 m(아무리 좁아도 0.55 m) 떨어지도록 왼쪽으로 비켜 지나간다. 길가 시선 유도봉(3.74 m) 안쪽에 머문다 ---
    const LP = this.carL.geometry.attributes.position.array, LC = this.carL.geometry.attributes.color.array;
    for (const c of S.cars) {
      if (!c.on) continue; let need = c.base, hard = 9;
      for (let k = 0; k < v.riders.length; k++) { const o = this.riders[k]; if (!o || o.lx == null) continue; const d = c.z - v.riders[k].z, lim = o.lx - 0.85 - c.hw; if (d > -c.len / 2 - 3 && d < 60 && lim - 0.3 < need) need = lim - 0.3; if (Math.abs(d) < c.len / 2 + 4 && lim < hard) hard = lim; }      // 아직 지나치지 않은 라이더만 본다(지나친 라이더가 제자리로 돌아가는 것에 끌려가지 않게)
      c.lx += (need - c.lx) * Math.min(1, dt * 2.5); if (c.lx > hard) c.lx = hard;
      const lo = -3.6 + c.hw, m = c.mesh; let vis = c.z - me.z < 640; if (c.lx < lo) { c.lx = lo; if (hard < lo - 0.01) { vis = false; S.clash++; } }      // 비킬 자리가 없으면 뚫고 지나가느니 그리지 않는다(생기지 않아야 하는 일)
      m.visible = vis; if (!vis) continue; if (c.geos) { const g = c.geos[Math.abs(c.z - me.z) > 62 ? 1 : 0]; if (m.geometry !== g) m.geometry = g; }
      const p = this.at(c.z, pt), ch = Math.cos(p.h), sh = Math.sin(p.h), X = p.x + ch * c.lx - this.ox, Z = p.z + sh * c.lx - this.oz;
      m.position.set(X, p.y + 0.02, Z); m.rotation.set(-Math.atan(p.g), Math.PI - p.h, 0);
      if (!night) nb = this.blobPut(BA, nb, X, p.y + 0.05, Z, p.h, p.g, c.hw * 2 + 0.7, c.len + 0.9);
      if (lit && nl < 6) {
        const dist = Math.abs(c.z - me.z), k = (night ? 2.6 : 1.5) * (1 - g3step(fog.far * 0.9, fog.far * 1.5, dist)) * Math.min(1, (c.age += dt) / 1.5), fz = c.len / 2 + 0.12;      // 차는 뒤(+z 쪽)를 보고 있다: 앞 = 길의 뒤쪽
        for (let sg = -1; sg <= 1; sg += 2) { const lx = c.lx + sg * c.D.lx, w = nl++ * 3; LP[w] = p.x + ch * lx - sh * fz - this.ox; LP[w + 1] = p.y + c.D.ly; LP[w + 2] = p.z + sh * lx + ch * fz - this.oz; LC[w] = k; LC[w + 1] = k * 0.93; LC[w + 2] = k * 0.78; }
        if (night && this.q < 2 && np < 14 && dist < 420) poolPut(this.at(c.z - c.len / 2 - 8, this.pt2), c.lx, 7.5, 19, (this.city ? 0.28 : 1) * (1 - g3step(fog.far * 0.45, fog.far * 0.7, dist)));
      }
    }
    if (lit) for (const q of S.cyc || []) { if (!q.on || nl > 9 || q.z - me.z > 260) continue; const c = this.at(q.z, pt), sn = Math.sin(c.h), cs = Math.cos(c.h), w = nl++ * 3, k = (night ? 2.4 : 1.5) * ((this.time * 1.7 + q.k * 0.31) % 1 < 0.6 ? 1 : 0.6) * (1 - g3step(fog.far * 0.8, fog.far * 1.3, q.z - me.z));      // 맞은편 자전거의 앞등(깜빡인다)
      LP[w] = c.x + cs * q.lx - sn * 0.5 - this.ox; LP[w + 1] = c.y + 0.93 - c.g * 0.5; LP[w + 2] = c.z + sn * q.lx + cs * 0.5 - this.oz; LC[w] = k; LC[w + 1] = k * 0.97; LC[w + 2] = k * 0.9; }
    this.carL.visible = nl > 0; if (nl) { this.carL.geometry.setDrawRange(0, nl); this.carL.geometry.attributes.position.needsUpdate = this.carL.geometry.attributes.color.needsUpdate = true; }
    this.carP.count = np; if (np) { this.carP.instanceMatrix.needsUpdate = true; this.carP.instanceColor.needsUpdate = true; }
    // --- 길가를 걷거나 뛰는 사람 ---
    if (this.wkM) {
      const rt = this.rt, n = this.pc.n, WK = rt.t3.walk, cfg = T3_WALK[rt.id] || T3_WALK[rt.def.theme] || [2, 0.3], N = !WK || this.q >= 2 ? 0 : Math.min(8, Math.ceil(cfg[0] * (this.q || this.mobile ? 0.5 : 1)));      // 품질 단계가 낮으면 절반, 더 낮으면 끈다
      this.manTick(true); const A = this.wkM.instanceMatrix.array, G = this.wkGo.array, Ca = this.wkCa.array, Cb = this.wkCb.array, Ex = this.wkEx.array; let cnt = 0;
      while (S.walk.length < N) S.walk.push({ on: false, wait: 0 });
      for (let k = 0; k < S.walk.length; k++) {
        const w = S.walk[k]; if (k >= N) { w.on = false; continue; }
        if (w.on && (w.z < camS - (this.finB ? 200 : 16) || w.z > camS + 470 || (w.lead && !w.lead.on))) w.on = false;
        if (!w.on) { if ((w.wait -= dt) > 0 || !this.walkSpawn(w, k, camS, cfg, N)) { if (w.wait <= 0) w.wait = 0.4; continue; } }
        if (w.lead) { w.z = w.lead.z + w.dz; w.dir = w.lead.dir; }      // 둘이 나란히 걷는 사람
        else { w.z += w.dir * w.sp * dt * w.mv; const i = ((Math.floor((w.z + w.dir * 3) / SEG) % n) + n) % n;
          if (i !== w.ci) { w.ci = i; if (!WK.free[w.side][i] || !this.walkOk(i, w.om)) { w.dir = -w.dir; w.ci = -1; } } }      // 막힌 곳(사물·비탈·물가) 앞에서는 돌아선다
        { const tg = w.dir > 0 ? 0 : Math.PI, df = tg - w.ya, tr = dt * (w.st > 0.5 ? 5.5 : 3.6); w.ya += clamp(df, -tr, tr); w.mv = Math.max(0, Math.cos(df)); w.mv *= w.mv; if (w.lead) w.mv = w.lead.mv; w.ph += w.rate * dt * (0.25 + 0.75 * w.mv); }      // 돌아설 때는 제자리걸음으로 몸부터 돌린다(뒷걸음질하지 않게)
        const j = Math.floor(w.z / SEG), t = w.z / SEG - j; if (j !== w.jy) { w.y0 = j === w.jy + 1 ? w.y1 : this.hAt(j, w.om); w.y1 = this.hAt(j + 1, w.om); w.jy = j; }
        const p = this.at(w.z, pt), X = p.x + Math.cos(p.h) * w.om - this.ox, Y = lerp(w.y0, w.y1, t), Z = p.z + Math.sin(p.h) * w.om - this.oz, th = -p.h + w.ya, c = Math.cos(th) * w.sc, s = Math.sin(th) * w.sc, u = cnt * 16, u4 = cnt * 4, u3 = cnt * 3;
        if (this.crowdOn && w.man) { this.manWalk(w, X, Y, Z, th, w.z - camS); if (!night) nb = this.blobPut(BA, nb, X, Y + 0.04, Z, 0, 0, 0.7, 0.7); continue; }
        A[u] = c * w.wd; A[u + 1] = 0; A[u + 2] = -s * w.wd; A[u + 3] = 0; A[u + 4] = 0; A[u + 5] = w.sc; A[u + 6] = 0; A[u + 7] = 0; A[u + 8] = s; A[u + 9] = 0; A[u + 10] = c; A[u + 11] = 0; A[u + 12] = X; A[u + 13] = Y; A[u + 14] = Z; A[u + 15] = 1;
        G[u4] = w.ph % 6.2831853; G[u4 + 1] = w.st; G[u4 + 2] = w.bare; G[u4 + 3] = w.hair; Ca[u3] = w.ca[0]; Ca[u3 + 1] = w.ca[1]; Ca[u3 + 2] = w.ca[2]; Cb[u3] = w.cb[0]; Cb[u3 + 1] = w.cb[1]; Cb[u3 + 2] = w.cb[2]; Ex[u4] = w.cap; Ex[u4 + 1] = w.hs; Ex[u4 + 2] = w.skirt; Ex[u4 + 3] = w.pack;
        if (!night) nb = this.blobPut(BA, nb, X, Y + 0.04, Z, 0, 0, 0.85, 0.85); cnt++;
      }
      S.first = false; this.manTick(); this.wkM.count = cnt; if (cnt) { this.wkM.instanceMatrix.needsUpdate = this.wkGo.needsUpdate = this.wkCa.needsUpdate = this.wkCb.needsUpdate = this.wkEx.needsUpdate = true; }
    }
    this.mvBlob.count = nb; if (nb) this.mvBlob.instanceMatrix.needsUpdate = true;
    this.ships(dt, camSeg);
  },
  // 걷는 사람을 앞쪽 멀리(처음에는 가까이에도) 내보낸다. 앞뒤 24 m 가 트인 자리만 고른다. 걷는 사람은 가끔 둘이 나란히.
  // 비탈·물가까지 보아 걸을 땅이 24 m 넘게 이어진 곳만 쓴다(짧은 섬 같은 땅에 나오면 앞뒤가 다 막혀 제자리에서 돌기만 한다)
  walkSpawn(w, k, camS, cfg, N) {
    const S = this.lv, rt = this.rt, n = this.pc.n, WK = rt.t3.walk, R = Math.random; if (!WK.ok[0] && !WK.ok[1]) return;
    for (let tr = 0; tr < 2; tr++) {
      const side = !WK.ok[0] ? 1 : !WK.ok[1] ? 0 : R() < 0.5 ? 0 : 1, sg = side ? 1 : -1, sp = WK.sp[side], om = sg * (WK.L[side] + R() * (WK.narrow ? 0.06 : 0.25)), j0 = Math.floor(camS / SEG) + (S.first ? 12 : 120), span = S.first ? 165 : 100, st = Math.floor(R() * span), run = (i, s) => { let c = 0; while (c < 12) { const q = (((i + s * (c + 1)) % n) + n) % n; if (!WK.free[side][q] || !this.walkOk(q, om)) break; c++; } return c; }; let z = -1, i = 0, go = 0, ck = 0;
      for (let d = 0; d < span && z < 0; d++) { const j = j0 + (st + d) % span; i = ((j % n) + n) % n; if (!sp[i] || !this.walkOk(i, om)) continue; if (++ck > 12) break; const a = run(i, 1), b = run(i, -1); if (a + b < 12) continue; go = a > b + 3 ? 1 : b > a + 3 ? -1 : R() < 0.5 ? 1 : -1; z = (j + R()) * SEG; for (const o of S.walk) if (o.on && o !== w && o.side === side && Math.abs(o.z - z) < 14) z = -1; }      // 앞쪽 240~440 m(처음에는 24~350 m)에서 트인 자리를 찾는다
      if (z < 0) continue;
      const jog = R() < cfg[1], col = (a, out) => { const c = this.wkC.set(a[Math.floor(R() * a.length)]); out[0] = c.r; out[1] = c.g; out[2] = c.b; return out; };
      const part = q => { for (const o of S.walk) if (o.lead === q) { o.on = false; o.lead = null; } }; part(w);      // 앞사람이 다른 곳에 다시 나올 때 남은 짝은 함께 보낸다(그대로 두면 옛 줄에서 앞사람만 따라가, 길 건너편이면 나무를 뚫고 걷는다)
      w.on = true; w.lead = null; w.z = z; w.side = side; w.om = om; w.dir = go; w.ya = w.dir > 0 ? 0 : Math.PI; w.mv = 1; w.ci = -1; w.jy = -1e9; w.sc = 0.92 + R() * 0.14; w.wd = w.sc * (0.9 + R() * 0.22); w.ph = R() * 6.283;
      w.st = jog ? 0.62 + R() * 0.2 : 0.16 + R() * 0.16; w.sp = jog ? 2.5 + R() * 0.8 : 1.15 + R() * 0.35; w.rate = 6.2832 * w.sp / (3.6 * w.sc * Math.sin(0.3 + 0.45 * w.st) * (jog ? 1.3 : 1));      // 발이 미끄러지지 않게 걸음 수를 속도에 맞춘다(한 박자에 두 걸음)
      w.bare = R() < (jog ? 0.8 : 0.3) ? 1 : 0; w.hair = R(); w.ca = col(T3_TOPS, w.ca || [0, 0, 0]); w.cb = col(T3_PANTS, w.cb || [0, 0, 0]);
      // 차림새: 뛰는 사람은 모자·묶은 머리, 걷는 사람은 긴 머리·치마·배낭도
      w.cap = R() < (jog ? 0.4 : 0.22) ? 1 : 0; w.hs = jog ? (R() < 0.35 ? 2 : 0) : R() < 0.36 ? 1 : R() < 0.15 ? 2 : 0; w.skirt = !jog && R() < 0.24 ? 1 : 0; w.pack = !jog && R() < 0.3 ? 1 : 0;
      if (w.skirt) { w.bare = 1; w.cb = col(T3_TOPS, w.cb); if (!w.hs && R() < 0.7) w.hs = 1; }
      w.man = null; this.manWalker(w, jog, 0);
      const m = S.walk[k + 1];
      if (!jog && !WK.narrow && k + 1 < N && m && !m.on && R() < 0.45 && this.walkOk(i, om + sg * 0.62)) {      // 함께 걷는 사람: 셋에 하나는 아이
        const kid = R() < 0.36, sc = kid ? 0.6 + R() * 0.14 : 0.9 + R() * 0.14; part(m);
        Object.assign(m, w, { lead: w, dz: (R() - 0.5) * 0.4, om: om + sg * (kid ? 0.5 : 0.62), sc, wd: sc * (0.92 + R() * 0.16), ph: w.ph + 1 + R() * 3, hair: R(), bare: R() < (kid ? 0.55 : 0.3) ? 1 : 0, jy: -1e9,
          cap: R() < (kid ? 0.4 : 0.2) ? 1 : 0, hs: R() < 0.4 ? 1 : R() < 0.2 ? 2 : 0, skirt: !kid && R() < 0.25 ? 1 : 0, pack: R() < (kid ? 0.5 : 0.2) ? 1 : 0 });
        m.ca = col(T3_TOPS, [0, 0, 0]); m.cb = col(m.skirt ? T3_TOPS : T3_PANTS, [0, 0, 0]); if (m.skirt) m.bare = 1; m.rate = 6.2832 * m.sp / (3.6 * m.sc * Math.sin(0.3 + 0.45 * m.st)); m.man = null; this.manWalker(m, 0, kid); }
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
      const sp = c.k === 'boat' ? 4.2 + r() * 1.8 : c.k === 'sailboat' ? 2.2 + r() * 0.9 : 1.0 + r() * 0.4, per = 4 * a + 2 * Math.PI * b, kn = T3Goods.swap(c.k) || c.k;
      ships.push({ k: kn, v: vk[c.k] != null ? vk[c.k] : (vk[c.k] = T3Goods.vr(kn, Math.floor(r() * (this.info(kn).variants || 1)))), i0: (iA + iB) / 2, iA, iB, om, a, b, per, sp, d: r() * per, ph: c.set.ph, x: 0, z: 0, vis: false });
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
        let j = s.i0 + Math.floor((camSeg - 260) / n) * n; if (j < camSeg - 260) j += n; if (j - camSeg > 560 || j - camSeg < -260) continue;
        const lap = Math.round((j - s.i0) / n), bk = this.bucket(s.k, s.v, 0, 'mv'); if (bk.n >= bk.cap) continue;
        this.shipAt(s, s.d, lap, A); this.shipAt(s, s.d + 0.8, lap, B);
        const vx = B.x - A.x, vz = B.z - A.z, il = 1 / (Math.hypot(vx, vz) || 1), yaw = Math.atan2(-vx, -vz), sz = this.info(s.k).size || [2, 3, 5];
        E.set(/^boat/.test(s.k) ? 0.035 : 0, yaw, Math.sin(t * 1.3 + s.ph) * 0.05 + (/^sail/.test(s.k) ? 0.09 : 0), 'YXZ'); Q.setFromEuler(E);
        M.compose(this.v1.set(A.x - this.ox, this.wl + Math.sin(t * 1.7 + s.ph) * 0.05, A.z - this.oz), Q, this.v2.set(1, 1, 1)); M.toArray(bk.a, bk.n++ * 16);
        s.x = A.x; s.z = A.z; s.vis = true;
        if (nw < 6 && this.q < 2) { const wl = clamp(s.sp * 3.2, 4, 17) * (0.22 + 0.78 * kk), ww = sz[0] * 1.7 + sp * 0.6, back = sz[2] * 0.3 + wl / 2;      // 물살
          E.set(0, yaw, 0, 'YXZ'); Q.setFromEuler(E); M.compose(this.v1.set(A.x - vx * il * back - this.ox, this.wl + 0.05, A.z - vz * il * back - this.oz), Q, this.v2.set(ww, 1, wl)); M.toArray(WA, nw++ * 16); }
      }
    }
    for (const b of D) this.upB(b);
    this.wakeM.count = nw; if (nw) this.wakeM.instanceMatrix.needsUpdate = true;
  },

  /* --- 라이더 --- */
  rider(k, r) {
    let o = this.riders[k];
    const K = r.ghost || typeof T3Kit === 'undefined' ? null : r.kit || null, want = K ? K : (r.color || '#ff8a1f') + '|' + (r.helmet || '') + '|' + (r.ghost ? 'g' : '');      // K: 옷차림(04d-kit.js). 선수마다 같은 객체를 계속 준다
    if (!o) {
      o = { key: '', obj: null };
      if (typeof T3Rider !== 'undefined') { try { o.obj = this.manOn ? T3_NOMAN() : T3Rider.make({ jersey: r.color, helmet: r.helmet || '#f4f4f4', lod: k === 0 ? 0 : 1 }); } catch (e) { console.warn('라이더 모델을 만들지 못했습니다: ' + e.message); o.obj = null; } }
      if (!o.obj) {      // 대신 쓰는 단순한 도형
        const g = new THREE.Group(), mj = new THREE.MeshLambertMaterial({ color: r.color }), mk = new THREE.MeshLambertMaterial({ color: '#16181d' });
        const body = new THREE.Mesh(new THREE.BoxGeometry(0.42, 0.62, 0.3), mj); body.position.set(0, 1.25, -0.1); body.rotation.x = -0.6; g.add(body);
        const head = new THREE.Mesh(new THREE.SphereGeometry(0.14, 10, 8), new THREE.MeshLambertMaterial({ color: '#f4f4f4' })); head.position.set(0, 1.62, -0.42); g.add(head);
        for (const z of [-0.5, 0.5]) { const w = new THREE.Mesh(new THREE.TorusGeometry(0.33, 0.03, 6, 20), mk); w.position.set(0, 0.34, z); w.rotation.y = Math.PI / 2; g.add(w); }
        const fr = new THREE.Mesh(new THREE.BoxGeometry(0.05, 0.5, 0.9), mk); fr.position.set(0, 0.75, 0); g.add(fr);
        g.traverse(x => { if (x.isMesh) x.castShadow = true; });
        o.obj = { group: g, jm: mj, update() { }, setColors(c) { if (c.jersey) this.jm.color.set(c.jersey); }, setOpacity(a) { this.jm.transparent = a < 1; this.jm.opacity = a; } };
      }
      o.obj.group.rotation.order = 'YXZ'; if (!o.obj.tris) this.riderG.add(o.obj.group); this.riders[k] = o;      // 부품 모델은 자세를 계산할 때만 쓰고, 그리는 것은 한 덩이로 합친 것이다(bot·whole)
    }
    if (o.key !== want) {      // 색이 바뀌었거나(순서가 당겨짐) 고스트 여부가 바뀜
      o.key = want;
      o.colors = K ? T3Kit.cols(K) : { jersey: r.color, helmet: r.helmet || (k === 0 ? '#f4f4f4' : '#22262c'), ghost: r.ghost ? '#bfe2ff' : null, kit: 0 }; o.kit = K; o.tex = null;
      if (K && !o.obj.no) { try { o.tex = T3Kit.tex(K, this.lite ? 2 : 4); } catch (e) { o.colors.kit = 0; } }
      try { o.obj.setColors(o.colors); if (o.obj.setMap) { o.obj.setMap(o.tex); o.obj.setOpt(K ? K.opt : 0); } o.obj.setOpacity(r.ghost ? 0.4 : 1); } catch (e) { }
      if (o.fm) for (let L = 0; L < 2; L++) if (o.fm[L]) this.botColor(o, L);
      if (o.wm) this.wholeCol(o);
    }
    return o;
  },
  // 봇은 한 덩이 모델로 그린다. 부품 17개를 따로 그리면 그리기 호출이 봇마다 34번인데(그림자까지), 무리는 끝까지 내 곁에서 달린다.
  // 페달 한 바퀴를 네 가지 자세(보통·일어서서·낮게·세워서)로 한 번만 구워 모든 봇이 함께 쓰고, 색과 저지 그림만 저마다 갖는다. L: 0 자세한 모델(가까이, 단계 0·PC 만), 1 단순한 모델
  bake(R, L) {
    const g = R.group, v = this.v1, nm = new THREE.Matrix3(), ms = [], W = R.wheels || [], keep = [g.position.clone(), g.rotation.clone(), g.parent]; g.traverse(m => { if (m.isMesh && m.geometry.attributes.normal) ms.push(m); });
    if (g.parent) g.parent.remove(g); g.position.set(0, 0, 0); g.rotation.set(0, 0, 0); let n = 0, ni = 0; for (const m of ms) { n += m.geometry.attributes.position.count; ni += m.geometry.index.count; }
    const ix = new (n > 65535 ? Uint32Array : Uint16Array)(ni), wh = new Float32Array(n * 3), uv = new Float32Array(n * 2), C = { n, k: [[], [], [], []] };
    { let a = 0, b = 0; for (const m of ms) { const I = m.geometry.index, c = m.geometry.attributes.position.count, w = W.indexOf(m) + 1, ro = m.material.roughness == null ? 1 : m.material.roughness; for (let i = 0; i < I.count; i++) ix[b++] = I.getX(i) + a; const T = m.geometry.attributes.uv, op = m.userData.opt || 0; for (let i = 0; i < c; i++, a++) { wh[a * 3] = w; wh[a * 3 + 1] = ro; wh[a * 3 + 2] = op; if (T) { uv[a * 2] = T.getX(i); uv[a * 2 + 1] = T.getY(i); } } } }
    const pose = u => {
      R.update(u); g.updateMatrixWorld(true); const P = new Float32Array(n * 3), N = new Int8Array(n * 4); let a = 0;
      for (const m of ms) { const p = m.geometry.attributes.position, q = m.geometry.attributes.normal; nm.getNormalMatrix(m.matrixWorld);
        for (let i = 0; i < p.count; i++, a++) { v.fromBufferAttribute(p, i).applyMatrix4(m.matrixWorld); P[a * 3] = v.x; P[a * 3 + 1] = v.y; P[a * 3 + 2] = v.z; v.fromBufferAttribute(q, i).applyMatrix3(nm).normalize(); N[a * 4] = Math.round(v.x * 127); N[a * 4 + 1] = Math.round(v.y * 127); N[a * 4 + 2] = Math.round(v.z * 127); } }
      const c = i => new THREE.Vector3().setFromMatrixPosition((W[i] || g).matrixWorld);
      return { p: new THREE.BufferAttribute(P, 3), n: new THREE.BufferAttribute(N, 4, true), c1: c(0), c2: c(1), ax: new THREE.Vector3().setFromMatrixColumn((W[0] || g).matrixWorld, 0).normalize() };
    };
    for (let st = 0; st < 4; st++) for (let k = 0; k < T3_POSES; k++) C.k[st].push(pose({ phase: k / T3_POSES * 6.2831853, stand: st === 1 ? 1 : 0, low: st === 2 ? 1 : st === 3 ? -1 : 0, effort: 0.6 }));
    C.w = T3_WAIT.map(w => Array(T3_POSES).fill(pose(Object.assign({ wait: 1, effort: 0.6 }, w))));      // 멈춰 서서 기다리는 자세 네 가지
    C.ix = new THREE.BufferAttribute(ix, 1); C.wh = new THREE.BufferAttribute(wh, 3); C.uv = new THREE.BufferAttribute(uv, 2); g.position.copy(keep[0]); g.rotation.copy(keep[1]); if (keep[2]) keep[2].add(g);
    return this.cyc[L] = C;
  },
  // 봇의 색을 한 덩이 모델에 옮긴다(부품을 구울 때와 같은 순서). 자세한 모델은 색을 입혀 볼 부품 모델 하나(donor)를 모두 함께 쓴다
  botColor(o, L) {
    const R = L ? o.obj : this.donor, F = o.fm[L], c = F.mesh.geometry.attributes.color; let a = 0; if (!L) R.setColors(o.colors);
    for (const m of [F.A, F.F]) { if (!m.map !== !o.tex) m.needsUpdate = true; m.map = o.tex; } F.U.uOpt.value = o.kit ? o.kit.opt | 0 : 0;
    R.group.traverse(m => { if (!m.isMesh || !m.geometry.attributes.normal) return; const C = m.geometry.attributes.color, n = m.geometry.attributes.position.count; for (let i = 0; i < n; i++, a++) { if (C) c.setXYZ(a, C.getX(i), C.getY(i), C.getZ(i)); else c.setXYZ(a, 0.5, 0.5, 0.5); } }); c.needsUpdate = true;
  },
  bot(o, r, fade, L) {
    if (!L && !this.donor) this.donor = T3Rider.make({ lod: 0 }); const C = this.cyc[L] || this.bake(L ? o.obj : this.donor, L), N = T3_POSES, fm = o.fm || (o.fm = [null, null]); let F = fm[L];
    if (!F) {
      const ge = new THREE.BufferGeometry(), U = { uMix: { value: 0 }, uSt: { value: 0 }, uWr: { value: 0 }, uOpt: { value: 0 }, uC1: { value: new THREE.Vector3() }, uC2: { value: new THREE.Vector3() }, uAx: { value: new THREE.Vector3(1, 0, 0) } };
      const mk = (m, dep) => { m.onBeforeCompile = s => { Object.assign(s.uniforms, U); s.vertexShader = T3_BOT_VS.head + (dep ? '' : T3_BOT_VS.nh) + s.vertexShader.replace('#include <begin_vertex>', T3_BOT_VS.pos); if (!dep) s.vertexShader = s.vertexShader.replace('#include <beginnormal_vertex>', T3_BOT_VS.nor); if (!dep) T3_SKIN(s); if (!dep && !L) s.fragmentShader = 'varying float vRg;\n' + s.fragmentShader.replace('#include <roughnessmap_fragment>', '#include <roughnessmap_fragment>\n roughnessFactor = vRg;'); }; m.customProgramCacheKey = () => dep ? 'botd' : 'bot' + L; return m; };
      const M = o => L ? new THREE.MeshLambertMaterial(o) : new THREE.MeshStandardMaterial(Object.assign({ metalness: 0 }, o));
      ge.setIndex(C.ix); ge.setAttribute('aWh', C.wh); ge.setAttribute('uv', C.uv); ge.setAttribute('color', new THREE.BufferAttribute(new Float32Array(C.n * 3), 3)); ge.boundingSphere = new THREE.Sphere(new THREE.Vector3(0, 0.95, 0), 1.45);
      F = fm[L] = { U, ps: -1, A: mk(M({ vertexColors: true })), F: mk(M({ vertexColors: true, alphaHash: true })) }; const m = F.mesh = new THREE.Mesh(ge, F.A);
      m.customDepthMaterial = mk(new THREE.MeshDepthMaterial({ depthPacking: THREE.RGBADepthPacking }), 1); m.rotation.order = 'YXZ'; m.castShadow = m.receiveShadow = true; this.riderG.add(m); this.botColor(o, L);
      if (!this.fadeP[L]) { const q = this.fadeP[L] = new THREE.Mesh(ge, F.F); q.visible = false; q.receiveShadow = true; this.riderG.add(q); this.compiled = false; }      // 흩어지며 사라지는 재질을 미리 준비시키는 안 보이는 도형(달리는 중에 셰이더를 만들며 멈칫하지 않게)
    }
    const u = (((r.phase || 0) / 6.2831853) % 1 + 1) % 1 * N, i = Math.floor(u) % N, j = (i + 1) % N, f = u - Math.floor(u), s = r.stand > 0.99 ? 1 : r.stand > 0.01 ? r.stand : 0, sit = o.kit ? [0, 2, 3][o.kit.pose] || 0 : 0, lw = s || sit > 1 ? 0 : r.low > 0.99 ? 1 : r.low > 0.01 ? r.low : 0;
    const wt = r.wait > 0.01 ? g3step(0, 1, r.wait) : 0, wv = r.wv & 3, ka = wt ? 4 + wv : s === 1 ? 1 : lw === 1 ? 2 : sit, kb = wt ? sit : s > 0 ? 1 : lw > 0 ? 2 : sit, A = wt ? C.w[wv] : C.k[ka], B = C.k[kb], U = F.U, ps = i + ka * 1000 + kb * 100;      // 두 자세를 섞는다: 앉아서 → 일어서서, 또는 앉아서 → 내리막에서 엎드려서
    if (F.ps !== ps) { F.ps = ps; const g = F.mesh.geometry; g.setAttribute('position', A[i].p); g.setAttribute('aP2', A[j].p); g.setAttribute('aP3', B[i].p); g.setAttribute('aP4', B[j].p); g.setAttribute('normal', A[i].n); g.setAttribute('aN2', A[j].n); g.setAttribute('aN3', B[i].n); g.setAttribute('aN4', B[j].n); }
    const at = (t, c) => t.copy(A[i][c]).lerp(A[j][c], f).lerp(this.v2.copy(B[i][c]).lerp(B[j][c], f), U.uSt.value);
    U.uMix.value = f; U.uSt.value = wt ? 1 - wt : ka === kb ? 0 : s || lw; U.uWr.value = -((r.z / (T3Rider.WHEEL_R || 0.34)) % 6.2831853); at(U.uC1.value, 'c1'); at(U.uC2.value, 'c2'); at(U.uAx.value, 'ax').normalize();
    F.mesh.material = fade < 1 ? F.F : F.A; F.F.opacity = Math.max(0.02, fade); if (fm[1 - L]) fm[1 - L].mesh.visible = false; if (o.wm) o.wm.mesh.visible = false; F.mesh.visible = true; return F.mesh;
  },
  botHide(o) { if (o.mn) o.mn.mesh.visible = false; if (o.fm) for (const F of o.fm) if (F) F.mesh.visible = false; if (o.wm) o.wm.mesh.visible = false; },
  // 나와 고스트도 그리기 호출 한 번으로 그린다: 부품 17개(+ 골라 붙이는 것 2개)를 한 덩이로 합치고, 부품마다의 자리를 셰이더에 넘긴다. 자세 계산·모양·색·광택은 부품 모델 그대로다.
  // 따로 그리면 그림자까지 34번이고, 느린 태블릿에서는 호출 수가 곧 한 장을 그리는 시간이다
  whole(o) {
    const R = o.obj, L = R.lod; let W = o.wm;
    if (!W) {
      const ms = []; R.group.traverse(m => { if (m.isMesh) ms.push(m); }); let n = 0, ni = 0, a = 0, b = 0; for (const m of ms) { n += m.geometry.attributes.position.count; ni += m.geometry.index.count; }
      const ge = new THREE.BufferGeometry(), P = new Float32Array(n * 3), N = new Float32Array(n * 3), T = new Float32Array(n * 2), B = new Float32Array(n * 2), ix = new (n > 65535 ? Uint32Array : Uint16Array)(ni), U = { uB: { value: [] } };
      ms.forEach((m, k) => { const G = m.geometry.attributes, c = G.position.count, I = m.geometry.index.array, ro = m.material.roughness == null ? 1 : m.material.roughness; P.set(G.position.array, a * 3); N.set(G.normal.array, a * 3); T.set(G.uv.array, a * 2); for (let i = a; i < a + c; i++) { B[i * 2] = k; B[i * 2 + 1] = ro; } for (let i = 0; i < I.length; i++) ix[b++] = I[i] + a; a += c; });
      const A = (d, s) => new THREE.BufferAttribute(d, s); ge.setIndex(A(ix, 1)); ge.setAttribute('position', A(P, 3)); ge.setAttribute('normal', A(N, 3)); ge.setAttribute('uv', A(T, 2)); ge.setAttribute('aBn', A(B, 2)); ge.setAttribute('color', A(new Float32Array(n * 3), 3)); ge.boundingSphere = new THREE.Sphere(new THREE.Vector3(0, 0.95, 0), 1.45);
      const mk = (m, dep) => { m.customProgramCacheKey = () => 'whole' + L + (dep ? 'd' : '') + ms.length;
        m.onBeforeCompile = s => { Object.assign(s.uniforms, U); const rg = !dep && !L; s.vertexShader = T3_WHOLE_VS.head.replace('%n', ms.length) + (rg ? 'varying float vRg;\n' : '') + s.vertexShader.replace('#include <begin_vertex>', T3_WHOLE_VS.pos + (rg ? ' vRg = aBn.y;\n' : '')); if (!dep) s.vertexShader = s.vertexShader.replace('#include <beginnormal_vertex>', T3_WHOLE_VS.nor);
          if (!dep) T3_SKIN(s); if (rg) s.fragmentShader = 'varying float vRg;\n' + s.fragmentShader.replace('#include <roughnessmap_fragment>', '#include <roughnessmap_fragment>\n roughnessFactor = vRg;'); }; return m; };
      W = o.wm = { ms, U, mat: mk(L ? new THREE.MeshLambertMaterial({ vertexColors: true }) : new THREE.MeshStandardMaterial({ vertexColors: true, metalness: 0 })) }; const m = W.mesh = new THREE.Mesh(ge, W.mat);
      m.customDepthMaterial = mk(new THREE.MeshDepthMaterial({ depthPacking: THREE.RGBADepthPacking }), 1); m.rotation.order = 'YXZ'; m.receiveShadow = true; this.riderG.add(m); this.wholeCol(o); this.compiled = false;
    }
    return W.mesh;
  },
  wholeCol(o) {      // 부품에 칠한 색을 옮긴다. 이 라이더가 안 붙인 것(묶은 머리·안장 가방)은 0 행렬로 접어 감춘다
    const W = o.wm, C = W.mesh.geometry.attributes.color, gh = !!o.colors.ghost, Z = this.m40 || (this.m40 = new THREE.Matrix4().multiplyScalar(0)); let a = 0;
    for (const m of W.ms) { const c = m.geometry.attributes.color.array; C.array.set(c, a); a += c.length; } C.needsUpdate = true; W.U.uB.value = W.ms.map(m => m.visible ? m.matrixWorld : Z);
    const M = W.mat; if (!M.map !== !o.tex || M.transparent !== gh) M.needsUpdate = true; M.map = o.tex; M.transparent = gh; M.depthWrite = !gh; M.opacity = gh ? 0.4 : 1; W.mesh.castShadow = !gh;
  },
  // 눕힌 그림자 하나(W = 라이더의 한 덩이 모델: 나는 o.wm, 봇은 o.fm[]). 모델에 매달아 자리·몸집을 따라가게 한다. 겹친 곳이 두 번 어두워지지 않게 스텐실로 화소마다 한 번만 칠한다. a 0 이면 감춘다
  lay(W, a, X, Y, Z, g, h) {
    let m = W.lay; if (!m) {
      if (!(a > 0)) return; const U = W.U, V = () => ({ value: new THREE.Vector3() }), S = W.vs || (W.ms ? T3_WHOLE_VS : T3_BOT_VS), n = W.vn || (W.ms ? W.ms.length : 0); Object.assign(U, { uFp: V(), uFn: V(), uFs: V(), uFa: { value: 0 } });
      const M = new THREE.MeshBasicMaterial({ color: 0, transparent: true, depthWrite: false, fog: false, polygonOffset: true, polygonOffsetFactor: -3, polygonOffsetUnits: -3, stencilWrite: true, stencilFunc: THREE.EqualStencilFunc, stencilZPass: THREE.IncrementStencilOp }); M.customProgramCacheKey = () => 'lay' + n;
      M.onBeforeCompile = s => { Object.assign(s.uniforms, U); s.vertexShader = S.head.replace('%n', n) + T3_LAY.head + s.vertexShader.replace('#include <begin_vertex>', S.pos).replace('#include <project_vertex>', T3_LAY.pos); s.fragmentShader = 'varying vec2 vLy;\nuniform float uFa;\n' + s.fragmentShader.replace('#include <opaque_fragment>', T3_LAY.fs + '#include <opaque_fragment>'); };
      m = W.lay = new THREE.Mesh(W.mesh.geometry, M); m.renderOrder = 2; m.matrixAutoUpdate = false; m.frustumCulled = false; W.mesh.add(m); this.compiled = false;
    }
    m.visible = a > 0; if (!m.visible) return; { const G = W.vn === 'm' ? T3Man.geo(2) : W.mesh.geometry; if (m.geometry !== G) m.geometry = G; } const U = W.U, sd = this.sunDir, k = Math.min(1.6, Math.hypot(sd.x, sd.z) / Math.max(0.05, sd.y)) / (Math.hypot(sd.x, sd.z) || 1);      // 해가 낮아도 키의 1.6배까지만 늘인다
    U.uFa.value = a * this.layA; U.uFp.value.set(X, Y + 0.01, Z); U.uFn.value.set(-g * Math.sin(h), 1, g * Math.cos(h)).normalize(); U.uFs.value.set(sd.x * k, 1, sd.z * k);
  },
  unsnap(o) {      // 한 덩이 모델을 버린다. 함께 쓰는 모양은 남긴다
    for (const W of [o.wm, o.mn, ...(o.fm || [])]) if (W && W.lay) { W.lay.material.dispose(); W.mesh.remove(W.lay); W.lay = null; }
    if (o.mn) { o.mn.dispose(); o.mn = null; }
    if (o.wm) { const m = o.wm.mesh; this.riderG.remove(m); m.geometry.dispose(); m.material.dispose(); m.customDepthMaterial.dispose(); o.wm = null; }
    if (o.fm) for (let L = 0; L < 2; L++) { const F = o.fm[L]; if (!F) continue; const m = F.mesh, g = m.geometry; this.riderG.remove(m); if (this.fadeP[L] && this.fadeP[L].geometry === g) { this.riderG.remove(this.fadeP[L]); this.fadeP[L] = null; } for (const a of Object.keys(g.attributes)) if (a !== 'color') g.deleteAttribute(a); g.setIndex(null); g.dispose(); F.A.dispose(); F.F.dispose(); m.customDepthMaterial.dispose(); }
    o.fm = null;
  },

  // 완주한 뒤: 카메라가 뒤에서 옆을 지나 앞으로 돌아와, 결승선 아치를 배경으로 내 라이더를 비춘다. F = r.fin3 = { t 지난 초, side 어느 쪽으로 도나(−1 왼쪽) }, B = 고른 시점
  finCam(F, B) {
    const now = performance.now(); if (F.t0 == null) F.t0 = now; else if (F.tl != null) F.t0 += Math.max(0, now - F.tl - 160); F.tl = now; F.t = (now - F.t0) / 1000;      // 한 장이 늦어도 건너뛰지 않고 멈춘 자리에서 이어 간다
    const u = clamp(F.t / 2.8, 0, 1), e = u * u * (3 - 2 * u), a0 = B.front ? Math.atan2(B.lat, B.back) : B.side ? Math.atan2(-B.side, B.back) : 0, A = lerp(a0, 2.6, e) + 0.045 * Math.max(0, F.t - 2.8), R = lerp(B.front ? B.bd : Math.hypot(B.back, B.side || 0), 4.6, e);
    return { b: B, bd: R, back: R * Math.cos(A), h: lerp(B.h, 1.3, e), ahead: lerp(B.ahead, 0, Math.min(1, e * 2)), hide: 99, zoom: lerp(B.zoom || 1, 1.06, e), ty: 1.12, fin: Math.min(1, e * 3), lat: F.side * R * Math.sin(A) };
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
    if (ride && ride.ini) this.autoT = this.time;      // 자동 시점은 출발 장면이 끝난 뒤 처음(기본 시점)부터 돈다
    if (CM.auto) { let t = (this.time - (this.autoT || 0)) % CM.auto.reduce((a, b) => a + b[1], 0), k = 0; while (t >= CM.auto[k][1]) t -= CM.auto[k++][1]; CM = T3_CAMS[CM.auto[k][0]]; if (CM.front && v.quest) CM = T3_CAMS[0]; }      // 퀘스트 문이 앞에 서 있을 때는 앞을 본다
    const F = ride && ride.fin3, I = !F && ride && ride.ini, B = CM; if (F) CM = this.finCam(F, CM); else if (I) CM = this.iniCam(I, CM, ride, pX * ROAD_W);      // 완주 장면 · 출발 장면. B 는 고른 시점
    { const bw = F ? (B.front || F.t > 2 ? 2 : F.t > 0.5 ? 1 : 0) : I ? (CM.back < -2 ? 2 : CM.back < 4 ? 1 : 0) : CM.front ? 2 : 0; if ((this.finB || 0) !== bw) { this.finB = bw; this.fillAt = this.gvAt = this.cpAt = this.grAt = F || (I && I.p0) ? -1e7 : -1e9; } }      // 뒤를 돌아보는 동안에는 지나온 쪽의 사물과 풀을 채운다(시점이 딱 바뀔 때는 한 장에 모두)
    if (I) { this.camWas = B; this.yaw = null; } else if (this.camWas !== CM) { this.camWas = CM; this.yaw = null; }
    const camS = meS - CM.back, c0 = this.at(camS, pt), cx0 = c0.x, cy0 = c0.y, cz0 = c0.z, ch = c0.h, mX = pX * ROAD_W, sgn = ride && ride.mode !== 'race' ? -1 : 1, bX = B.front ? clamp(mX - sgn * B.lat, -4, 3.5) : B.side ? clamp(mX * 0.4 + sgn * B.side, -3.9, 3.9) : mX * 0.7, camX = F ? clamp(lerp(bX, mX + CM.lat, CM.fin), -4, F.side > 0 ? 5.2 : 4) : I ? lerp(bX, CM.cx, CM.fin) : bX;      // 「옆에서」: 레이스는 왼쪽(맞은편 차로)에서, 차가 다니는 자유 라이드·워크아웃은 오른쪽 길섶에서 본다(차가 라이더 뒤로 지나간다)
    const a1 = this.at(meS + CM.ahead, pt), btX = B.front ? mX : B.side ? mX * 0.85 : 0, tgX = F ? lerp(btX, mX, CM.fin) : btX, tx = a1.x + Math.cos(a1.h) * tgX, tz = a1.z + Math.sin(a1.h) * tgX, ty = a1.y;      // 옆 시점은 내 라이더 쪽을 본다
    const camSeg = Math.floor(camS / SEG);
    if (Math.abs(cx0 - this.ox) + Math.abs(cz0 - this.oz) > 1500) this.rebase(cx0, cz0);
    const px = cx0 + Math.cos(ch) * camX - this.ox, pz = cz0 + Math.sin(ch) * camX - this.oz, py = cy0 + CM.h;
    let yaw = Math.atan2(tx - this.ox - px, -(tz - this.oz - pz));
    const lookD = Math.max(1, Math.hypot(tx - this.ox - px, tz - this.oz - pz)), lookB = B.ty === undefined ? (ty - cy0) / (CAM_BACK + 16) * 0.5 : (ty + B.ty - py) / lookD, lookTo = F ? lerp(lookB, (ty + CM.ty - py) / lookD, CM.fin) : lookB;      // 기본 시점은 수평 + 경사의 절반, 다른 시점은 라이더 앞의 한 점을 본다
    if (I) { const A = this.iniLook(CM, yaw, B.ty === undefined ? lookB * 2 : lookB, meS, mX, px, py, pz); this.yaw = yaw = A[0]; this.look = A[1]; } else if (this.yaw == null) { this.yaw = yaw; this.look = CM.ty === undefined ? lookTo * 2 : lookTo; }
    let dy = yaw - this.yaw; while (dy > Math.PI) dy -= 2 * Math.PI; while (dy < -Math.PI) dy += 2 * Math.PI; this.yaw += dy * Math.min(1, (v.dt || 0.016) * 5);
    if (!I) this.look += (lookTo - this.look) * 0.06;
    this.fovK = (this.fovK || 0) + (clamp(((v.speed || 0) - 8) / 9, 0, 1) - (this.fovK || 0)) * 0.03; this.roll = (this.roll || 0) + (clamp((me.lean || 0) * 0.3, -0.035, 0.035) - (this.roll || 0)) * 0.05;
    cam.position.set(px, py, pz); cam.fov = 2 * Math.atan(H / 2 / f / (CM.zoom || 1)) * 180 / Math.PI + this.fovK * 3.5; cam.aspect = W / H;      // 빠를수록 시야를 조금 넓힌다(속도감)
    cam.setViewOffset(W, H, 0, (0.5 - hyFrac) * H, W, H);      // 지평선을 화면의 hyFrac 높이에 둔다 (2D 화면과 같은 구도)
    cam.lookAt(px + Math.sin(this.yaw) * 30, py + this.look * 30, pz - Math.cos(this.yaw) * 30); cam.rotateZ(CM.front ? this.roll : -this.roll); cam.updateProjectionMatrix(); this.shT = Math.tan(cam.fov * Math.PI / 360) * cam.aspect;      // 굽이에서는 라이더와 함께 살짝 기운다
    if (this.city) T3Night.tick(this, v);
    // 지형 덩이: 필요한 것을 만들고(한 프레임에 2개까지), 벗어난 것은 버린다
    const cc = Math.floor(camSeg / T3_CH), cb = F || I || CM.front || (T3_CAMS[this.camMode | 0] || CM).auto || (ride && ride.mode === 'race' && ride.total - ride.dist < 520) ? T3_REAR : T3_BACK; let made = 0;      // 카메라가 뒤를 돌아볼 일이 있으면(앞에서·자동 시점, 결승선 근처) 지나온 땅을 버리지 않는다
    for (let c = cc - (F || I || CM.front ? cb : T3_BACK); c <= cc + T3_AHEAD; c++) if (!this.chunks.has(c)) { if (made >= (F ? 1 : this.chunks.size ? 2 : 99)) break; const g = this.chunk(c); this.chunks.set(c, g); this.world.add(g); made++; }
    if (!made) this.ahead(cc + T3_AHEAD + 1, 0.4);
    for (const [c, g] of this.chunks) if (c < cc - cb - 1 || c > cc + T3_AHEAD + 1) { this.world.remove(g); g.traverse(o => { if (o.geometry) o.geometry.dispose(); }); this.chunks.delete(c); }
    for (const m of [this.matTf, ...this.matTe]) if (m.map !== this.matT.map) { m.map = this.matT.map; m.needsUpdate = true; }
    for (const [c, g] of this.chunks) { const e = cc + T3_AHEAD - c, b = c - cc + T3_REAR; g.visible = b >= 0; if (!this.city) g.children[0].material = e < 2 ? this.matTe[Math.max(0, e)] : b < 2 ? this.matTe[2 + Math.max(0, b)] : c > cc + 4 || c < cc - 1 ? this.matTf : this.matT; }
    for (let e = 0; e < 2; e++) { this.matTe[e].userData.end.value.set(-e - (v.camZ / (T3_CH * SEG) - cc), 1); this.matTe[2 + e].userData.end.value.set(camS / (T3_CH * SEG) - cc - e, -1); } this.skU.value.set(v.camZ + this.skF[0], v.camZ + this.skF[1], camS - 230, camS - 450);
    if (Math.abs(camSeg - this.fillAt) >= 5) this.fill(camSeg); else this.fillMore(camSeg);
    this.carStep(v, ldt, camS, CM); this.meetStep(v, ldt, camS);
    // 라이더
    const tags = this.tags; tags.length = 0;
    for (let k = 0; k < v.riders.length; k++) {
      const r = v.riders[k], o = this.rider(k, r), g = o.obj.group, rel = r.z - me.z;
      { const want = this.carNear(r.z) ? 1 : 0, cur = o.sq || 0; o.sq = clamp(cur + clamp(want - cur, -0.45 * ldt, 0.9 * ldt), 0, 1); o.lx = this.sqz(r.x * ROAD_W, o.sq); }      // 차가 다가오면 1초쯤 걸려 오른쪽으로 붙고, 지나가면 천천히 제자리로
      // 카메라(6.2 m 뒤) 바로 앞을 가리는 라이더는 그리지 않는다. 무리와 나란히 달리면 그 경계에 오래 머물 수 있으므로, 0.3초쯤 흩어지듯 사라지고 0.7 m 더 앞으로 와야 다시 나타난다(깜빡이지 않게)
      const own = !!o.obj.tris, one = own && k > 0 && !r.ghost;      // one: 구워 둔 자세를 함께 쓰는 봇, 그 밖(나·고스트)은 whole
      let hid = rel < -CM.hide + (o.hid ? 0.7 : 0); if ((CM.front || (I && B.front && CM.fin < 0.6)) && k > 0) { const q = this.at(r.z, pt), c = Math.cos(q.h), s = Math.sin(q.h); hid = Math.hypot(q.x + c * o.lx - this.ox - px, q.z + s * o.lx - this.oz - pz) < (o.hid ? 2.8 : 2.3); } o.hid = hid;      // 앞에서 보는 카메라 곁을 지나는 선수도 감춘다
      o.fd = o.fd == null || !one ? (hid ? 0 : 1) : clamp(o.fd + (hid ? -1 : 1) * Math.min(0.1, v.dt || 0.016) / 0.3, 0, 1); if (rel < -CM.hide - 1.4) o.fd = 0;
      if (o.fd <= 0 || rel > 450) { g.visible = false; this.botHide(o); continue; }
      const p = this.at(r.z, pt), lx = o.lx, X = p.x + Math.cos(p.h) * lx - this.ox, Y = p.y + 0.02, Z = p.z + Math.sin(p.h) * lx - this.oz;
      if ((F || I) && k > 0 && Math.hypot(X - px, Z - pz) < (F ? 2.2 : 1.25)) { g.visible = false; this.botHide(o); continue; }      // 돌아 나온 카메라를 뚫고 지나가는 선수
      const mn = own && this.manOn; if (!mn && o.mn) o.mn.mesh.visible = false;
      if (mn) {      // 사진 같은 모델(04c5-riders.js): 나와 선수들을 같은 방식으로 그린다
        this.botHide(o); const L = o.mL = this.manL(o.mL, k, Math.hypot(X - px, Z - pz)), m = this.man(o, L, r.ghost ? 1 : o.fd, this.manPose(o, r, k, v.dt, F)), z = o.kit && k > 0 ? o.kit.size : null; m.position.set(X, Y, Z); m.rotation.set(Math.atan(p.g), -p.h, -(r.lean || 0) * 1.5); if (z) m.scale.set(z[0] * z[1], z[0], z[0]); else m.scale.set(1, 1, 1);
        if (k === 0) o.mn.A.color.setScalar(this.P.night && !this.city && (F || I || CM.front) ? 1 + 0.9 * (F || I ? CM.fin : 1) : 1);
      } else if (one) { o.hi = !this.lite && !this.mobile && Math.abs(rel) < (o.hi ? 9.5 : 8); if (o.hi && !this.fadeP[1]) this.bot(o, r, 1, 1); const m = this.bot(o, r, o.fd, o.hi ? 0 : 1); m.position.set(X, Y, Z); m.rotation.set(Math.atan(p.g), -p.h, -(r.lean || 0) * 1.5); const z = o.kit ? o.kit.size : null; if (z) m.scale.set(z[0] * z[1], z[0], z[0]); else m.scale.set(1, 1, 1); }      // 키와 체격이 저마다 조금 다르다
      else {
        this.botHide(o); const m = own ? this.whole(o) : g; if (own && k === 0) o.wm.mat.color.setScalar(this.P.night && (F || I || CM.front) ? 1 + 0.9 * (F || I ? CM.fin : 1) : 1);      // 밤에 앞에서 볼 때는 나를 밝게 비춘다
        m.visible = true; m.position.set(X, Y, Z); m.rotation.set(Math.atan(p.g), -p.h, 0);
        o.obj.update({ phase: r.phase, lean: (r.lean || 0) * 1.5, stand: r.stand || 0, low: r.low || 0, effort: r.effort || 0.6, wait: r.wait || 0, look: r.look || 0, cheer: r.cheer || 0, arms: r.arms, joyT: F ? F.t : 0, wheel: r.z / (typeof T3Rider !== 'undefined' && T3Rider.WHEEL_R || 0.34), steer: (r.lean || 0) * 0.5, dt: v.dt || 0.016 }); if (own) g.updateMatrixWorld(true);
      }
      { const W = mn ? o.mn : one ? o.fm[o.hi ? 0 : 1] : own ? o.wm : null; o.ly = W && !this.rd.shadowMap.enabled && !r.ghost ? clamp((15 - Math.abs(rel)) / 3, 0, 1) * o.fd : 0; if (W) this.lay(W, o.ly, X, Y, Z, p.g, p.h); }
      if (I ? r.name && CM.fin > 0.9 && (k > 0 || CM.bd > 4) : k > 0 && r.name && !F && (CM.front ? rel < -1 && rel > -45 : rel > -2 && rel < 150)) {
        const q = this.v1.set(X, Y + 2.0, Z).project(cam);
        if (q.z < 1 && q.x > -1.1 && q.x < 1.1) tags.push({ r, rel: Math.abs(rel), x: (q.x + 1) / 2 * W, y: (1 - q.y) / 2 * H, sc: f / Math.max(2, I ? Math.hypot(X - px, Z - pz) : CM.front ? -rel - CM.back : rel + CAM_BACK), ini: !!I });
      }
    }
    this.meetDraw(v);
    if (v.moto != null && this.has('motorbike')) {      // 레이스 선두 앞을 달리는 진행 오토바이
      if (!this.motoM) { const kn = T3Goods.swap('motorbike'), c = this.motoC = { spin: this.motoSp = { value: 0 } }, mt = kn ? this.goodsSpin(c) : this.spinMat(this.motoSp); this.motoM = new THREE.Mesh(kn ? this.goodsCar(c, kn, 0) : this.geo('motorbike', 0, 0), mt); this.motoM.castShadow = true; this.motoM.customDepthMaterial = this.depOne(); this.scene.add(this.motoM); }
      const rel = v.moto - me.z, m = this.motoM; m.visible = rel > -CM.hide && rel < 400;
      if (m.visible) { const p = this.at(v.moto, pt), lx = -0.1 * ROAD_W; m.position.set(p.x + Math.cos(p.h) * lx - this.ox, p.y + 0.02, p.z + Math.sin(p.h) * lx - this.oz); m.rotation.set(Math.atan(p.g), -p.h, 0); this.motoSp.value = (this.motoSp.value - 11 * ldt) % 6.2831853; }
    } else if (this.motoM) this.motoM.visible = false;
    if (v.quest) {      // 퀘스트 문: 대시·스피드 게이트·오르막 공략의 끝 지점에 서는 빛나는 문 (잘하고 있으면 초록)
      if (!this.gateG) {
        const g = this.gateG = new THREE.Group(), R0 = 4.3, c = document.createElement('canvas'); c.width = c.height = 128; const x = c.getContext('2d', T3_RD), gr = x.createRadialGradient(64, 64, 8, 64, 64, 64);
        gr.addColorStop(0, 'rgba(255,255,255,0)'); gr.addColorStop(0.55, 'rgba(255,255,255,.05)'); gr.addColorStop(0.9, 'rgba(255,255,255,.4)'); gr.addColorStop(1, 'rgba(255,255,255,.95)'); x.fillStyle = gr; x.fillRect(0, 0, 128, 128);
        const tx = new THREE.CanvasTexture(c), mA = this.gateA = new THREE.MeshBasicMaterial({ map: tx, transparent: true, blending: THREE.AdditiveBlending, depthWrite: false, side: THREE.DoubleSide, forceSinglePass: true, fog: false }), mB = this.gateB = new THREE.MeshBasicMaterial({ fog: false });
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
      this.upB(b);
    }
    T3Event.tm.value = this.time; if (this.anims && this.anims.length && this.q < 2) {      // 구경꾼은 뛰고, 깃발은 펄럭이고, 배는 흔들린다
      const t = this.time, seen = this.anB || (this.anB = new Set()); seen.clear();
      for (const o of this.anims) { const a = o.b.a, w = o.w; seen.add(o.b);
        if (o.t === 'bob') a[w + 13] = o.y + Math.max(0, Math.sin(t * 8.5 + o.ph)) * 0.1 * o.amp;
        else { const th = o.t === 'wave' ? o.th + Math.sin(t * 2.4 + o.ph) * 0.28 + Math.sin(t * 5.3 + o.ph * 2) * 0.07 : o.th, rl = o.t === 'sway' ? Math.sin(t * 1.3 + o.ph) * 0.05 : 0, c = Math.cos(th) * o.s, s = Math.sin(th) * o.s, cr = Math.cos(rl), sr = Math.sin(rl);
          a[w] = c * cr; a[w + 1] = sr * o.s; a[w + 2] = -s * cr; a[w + 4] = -c * sr; a[w + 5] = cr * o.s; a[w + 6] = s * sr; a[w + 8] = s; a[w + 9] = 0; a[w + 10] = c; if (o.t === 'sway') a[w + 13] = o.y + Math.sin(t * 1.7 + o.ph) * 0.05; }
      }
      for (const b of seen) this.up(b.mesh.instanceMatrix, b.n);
    }
    this.liveDraw(v, ldt, camS, camSeg);
    this.birds(camSeg, me.z, ldt);
    // 따라다니는 것들: 하늘·먼 산·물·해(그림자)
    this.sky.position.copy(cam.position); this.backG.position.set(px, py - CAM_H, pz); this.skyU.uTime.value = this.time; this.grassU.value = this.wlU.value.z = this.time; this.rkO.value.set(this.ox % 260, this.oz % 260); this.cshO.value.set(this.ox + this.time * 3.2, this.oz + this.time * 1.3); this.tshU.value.x = this.ox % 512; this.tshU.value.y = this.oz % 512;
    if (this.partyEnd) {      // 완주 축하 색종이 (9초). 끝나면 코스의 공기 입자로 되돌린다
      const U = this.airU, left = this.partyEnd - this.time;
      if (left <= 0) { this.partyEnd = 0; U.uParty.value = 0; const A = this.P.air; this.air.visible = !!A; if (A) { this.air.geometry.setDrawRange(0, A.n); U.uCol.value.set(A.col).multiplyScalar(this.photo ? 0.85 : A.lit || 1.5); U.uSize.value = A.size; U.uFall.value = A.fall; U.uWind.value.set(A.wind[0], A.wind[1]); U.uRain.value = A.rain ? 1 : 0; } }
      else { U.uCam.value.copy(cam.position); U.uTime.value = this.time; U.uScale.value = f * ([1, 0.75, 0.6][this.q] || 1); U.uAmt.value = clamp(left / 2.5, 0, 1); this.air.visible = true; }
    } else
    if (this.airOn) { const U = this.airU, A = this.P.air; U.uCam.value.copy(cam.position); U.uVel.value.set(Math.sin(ch) * (v.speed || 0), (v.grade || 0) * (v.speed || 0), -Math.cos(ch) * (v.speed || 0)); U.uTime.value = this.time; U.uScale.value = f * ([1, 0.75, 0.6][this.q] || 1); U.uAmt.value = A.high ? g3step(A.high, A.high + 0.22, (cy0 - rt.minE) / this.tc.span) : 1; this.air.visible = this.q < 2 && U.uAmt.value > 0.01; }
    if (this.water.visible) { this.water.position.set(Math.round(px / 64) * 64, this.wl, Math.round(pz / 64) * 64); 
      T3_WAVE.forEach((w, k) => { const c = Math.cos(w[1]), s = Math.sin(w[1]), a = (this.ox * c + this.oz * s - this.time * w[2]) / w[0], b = (this.oz * c - this.ox * s) / w[0]; this.waterU['uO' + k].value.set(a - Math.floor(a), b - Math.floor(b)); }); }      // 원점을 옮겨도 무늬가 튀지 않는다
    if (this.rd.shadowMap.enabled) if (this.city) T3Night.shadow(this); else this.shView(px, cy0, pz, this.shT, CM, this.at(camS + this.shRoad(CM, this.shDst(CM)), pt).y - cy0);
    const rd = this.rd;
    this.scene.fog.color.copy(this.fogL);
    if (!this.compiled) { this.compiled = true; rd.setRenderTarget(this.fb || null); rd.compile(this.scene, cam); }      // 쓸 셰이더를 한꺼번에 맡긴다: 그리면서 하나씩 준비하면 차례로 기다려야 한다
    if (this.fb) {      // 장면 → 밝은 곳만 1/4 크기로 → 가로·세로 흐림 두 번 → 합쳐서 화면에
      rd.setRenderTarget(this.fb); rd.render(this.scene, cam); this.tris = rd.info.render.triangles; this.calls = rd.info.render.calls;
      const A = this.fbA, B = this.fbB; this.mBright.uniforms.uPx.value.set(1 / this.fb.width, 1 / this.fb.height); this.pass(this.mBright, this.fb, A);
      for (let k = 0; k < 2; k++) { const s = k ? 2 : 1; this.mBlur.uniforms.uDir.value.set(s / A.width, 0); this.pass(this.mBlur, A, B); this.mBlur.uniforms.uDir.value.set(0, s / A.height); this.pass(this.mBlur, B, A); }
      this.mFinal.uniforms.tBloom.value = A.texture; this.mFinal.uniforms.uPx.value.set(1 / this.fb.width, 1 / this.fb.height); this.pass(this.mFinal, this.fb, null);
    } else { rd.setRenderTarget(null); rd.render(this.scene, cam); this.tris = rd.info.render.triangles; this.calls = rd.info.render.calls; }
  },
  // 원점을 카메라 근처로 옮긴다 (좌표가 커져 떨리는 것을 막는다)
  rebase(x, z) { this.ox = x; this.oz = z; for (const g of this.chunks.values()) this.put(g); this.fillAt = -1e9; },
  put(g) { g.position.set(g.userData.ax - this.ox, 0, g.userData.az - this.oz); g.updateMatrix(); g.matrixWorldNeedsUpdate = true; }
};
