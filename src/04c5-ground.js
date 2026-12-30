/* ===== 촬영한 질감으로 입힌 땅·길·풀 (T3 에 덧붙인다) =====
   assets/ground 의 그림(사방이 이어지는 촬영 질감: 색 = 반사율, 투명도 = 0.35 + 0.65 × 높낮이)을 겹쳐 칠한다. 사진 자료가 있을 때(T3.photo)만 쓰고, 없으면 예전의 코드 그림이 나온다.
   g [바탕 풀, 섞이는 풀, 나무 밑, 길섶·물가, 바위], A~E 그 반사율(선형), S 물가의 색, b 섞이는 풀이 퍼진 정도, lit 나무가 없는 곳에도 흩어진 나무 밑 땅, road 길 전체의 얼룩 사진,
   dry·dark 풀빛의 얼룩(1 = 그대로), gn 멀리서 본 풀밭의 밝기(가까이서는 풀 사이로 흙이 보이지만 멀리서는 풀끝만 보인다. 풀을 켜고 끈 그림을 견줘 맞춘 값), f 논밭 조각의 빛깔, gs 풀 그림판 칸 { lo 길섶, mid 풀밭, hi 키 큰 풀, fl 들꽃 } */
const T3_PG = {
  night: { city: 1, road: 'road1' },
  river: { g: ['grass', 'weeds', 'floor', 'gravel'], A: [.066, .096, .025], B: [.105, .112, .042], C: [.085, .064, .036], E: [.165, .142, .112], S: [.17, .145, .105], b: 0.52, lit: 0, gn: [1.36, 1.26, 1.0], road: 'road1', dry: [1.38, 1.14, .92], dark: [.74, .84, .80], f: [[1.25, 1.22, .72], [.82, .96, .80], [1.75, 1.25, 1.0]], gs: { lo: [0, 0, 1, 4], mid: [0, 1, 0, 4], hi: [2, 3, 7], fl: 5 } },
  blossom: { g: ['lawn', 'weeds', 'floor', 'gravel', 'cliff'], A: [.072, .100, .028], B: [.110, .108, .042], C: [.105, .078, .048], D: [.20, .18, .15], E: [.165, .142, .112], S: [.17, .145, .105], b: 0.5, lit: 0.1, gn: [1.2, 1.2, 1.1], road: 'road1', dry: [1.35, 1.12, .92], dark: [.74, .84, .80], gs: { lo: [0, 0, 4, 1], mid: [0, 4, 1, 0], hi: [2, 4, 6], fl: 5 } },
  hills: { g: ['weeds', 'grass', 'leaves', 'gravel', 'cliff'], A: [.150, .118, .044], B: [.110, .102, .034], C: [.150, .082, .032], D: [.22, .18, .13], E: [.175, .145, .108], S: [.17, .14, .10], b: 0.5, lit: 0.12, gn: [1.28, 1.55, 1.8], road: 'road1', dry: [1.38, 1.16, .86], dark: [.72, .80, .72], f: [[1.55, 1.12, .75], [.78, .86, .72], [1.25, .92, .82]], gs: { lo: [1, 1, 0, 3], mid: [1, 3, 1, 0], hi: [3, 7, 2], fl: 5 } },
  forest: { g: ['grass', 'floor', 'litter', 'gravel', 'cliff'], A: [.056, .078, .022], B: [.085, .066, .036], C: [.098, .064, .036], D: [.15, .135, .110], E: [.135, .115, .088], S: [.15, .13, .10], b: 0.42, lit: 0.25, gn: [1.12, 1.36, 1.1], road: 'road2', dry: [1.25, 1.08, .90], dark: [.70, .80, .74], gs: { lo: [0, 6, 4, 0], mid: [6, 4, 0, 6], hi: [6, 2, 4], fl: 6 } },
  alpine: { g: ['lawn', 'weeds', 'floor', 'gravel', 'rock'], A: [.066, .082, .032], B: [.106, .104, .054], C: [.080, .064, .042], D: [.24, .235, .225], E: [.21, .20, .185], S: [.18, .17, .15], b: 0.48, lit: 0.05, gn: [1.15, 1.15, 1.05], road: 'road2', dry: [1.24, 1.14, 1.0], dark: [.72, .82, .80], gs: { lo: [0, 0, 1, 4], mid: [0, 1, 0, 1], hi: [1, 3, 1], fl: 5 } },
  coast: { g: ['lawn', 'weeds', 'floor', 'gravel', 'rock'], A: [.074, .102, .030], B: [.118, .112, .044], C: [.085, .070, .042], D: [.052, .050, .050], E: [.110, .100, .088], S: [.115, .105, .092], b: 0.5, lit: 0, gn: [1.06, 1.05, 1.0], road: 'road2', dry: [1.38, 1.12, .88], dark: [.74, .84, .80], f: [[1.25, 1.22, .72], [.80, .95, .80], [.62, .52, .45]], gs: { lo: [0, 1, 0, 4], mid: [1, 0, 1, 5], hi: [3, 7, 2], fl: 5 } }
};
// 풀 그림판(assets/plants/grass.webp, 4×2 칸): [폭 m, 높이 m, 평균 반사율 r, g, b]
const T3_GC = [[.9, .45, .095, .115, .022], [.9, .45, .149, .156, .044], [.9, .9, .118, .137, .026], [.9, .9, .152, .145, .048], [.9, .45, .059, .081, .015], [.9, .45, .113, .120, .018], [1.4, .7, .068, .085, .018], [1.2, 2.4, .132, .129, .042]];
const T3_GPN = 5600;      // 한 번에 그리는 풀 묶음의 최대 수

const T3_PG_FN = 'float t3edge(float s, float n) { return 1.0 - smoothstep(0.30, 1.30, s + (n - 0.5) * 3.4); }\n' +      // 길섶 자갈이 끝나는 곳(포장 끝에서 잰 거리 s). 길과 땅의 셰이더가 같은 식을 써서 이음매가 없다
  'float t3bar(float x, float a, float b, float w) { return max(0.0, min(b, x + w * 0.5) - max(a, x - w * 0.5)) / w; }\n' +      // 띠(a~b)가 화소 폭 w 를 덮는 비율: 멀어져도 깜빡이지 않는다
  'vec3 t3bump(vec3 p, vec3 N, vec2 dH) { vec3 sx = dFdx(p), sy = dFdy(p), R1 = cross(sy, N), R2 = cross(N, sx); float det = dot(sx, R1); vec3 G = (dH.x * R1 + dH.y * R2) * (sign(det) / max(abs(det), 1e-9)); return normalize(N - G / sqrt(1.0 + dot(G, G) * 3.0)); }\n';
const T3_PG_PARS = '#ifdef T3_PH\n varying float vWb; uniform sampler2D tPB, tPC, tPE, tPD, tPM; uniform vec3 uPA, uPB, uPC, uPE, uPD, uPM, uPS, uGn; uniform vec4 uPq, uFt; uniform vec2 uFar;\n' + T3_PG_FN + '#endif\n';
// 바탕 풀 + 섞이는 풀 + 넓은 얼룩. 무늬 크기는 모두 260 m 의 약수, 3-4-5 로 돌려 읽는 것은 52 m 의 약수라서 원점을 옮겨도 이어진다
const T3_PG_MAP = ' float t3d = length(vViewPosition); vec2 wp = vT3w + uRkO, wr = vec2(wp.x * 0.6 - wp.y * 0.8, wp.x * 0.8 + wp.y * 0.6), gx = dFdx(vT3w), gy = dFdy(vT3w); float hx = dFdx(vT3w3), hy = dFdy(vT3w3);\n' +
  ' vec4 nz = texture2D(tRk, wp / 26.0), nb = texture2D(tRk, wp / 130.0); float n = nb.g * 0.55 + nz.g * 0.45, far = smoothstep(16.0, 90.0, t3d);\n vec4 t3a = texture2D(map, wp / 2.6);\n' +
  ' vec3 gn = normalize(vT3gn); vec2 vq = vec2(0.0), vx = vq, vy = vq; float vs = uRk.x > 0.5 ? smoothstep(0.24, 0.36, 1.0 - gn.y) : 0.0; if (vs > 0.01) { bool ax = abs(gn.x) > abs(gn.z) * (0.75 + 0.5 * nz.g); vq = vec2(ax ? wp.y : wp.x, vT3w3); vx = vec2(ax ? gx.y : gx.x, hx); vy = vec2(ax ? gy.y : gy.x, hy); t3a = mix(t3a, textureGrad(map, vq / 2.6, vx / 2.6, vy / 2.6), vs); }\n' +      // 가파른 비탈의 풀은 세로로 읽는다(늘어지지 않게)
  '#ifndef T3_RKL\n t3a = mix(t3a, texture2D(map, wr / 3.25 + 0.37), smoothstep(0.42, 0.58, nz.g));\n#endif\n' +
  ' vec3 t3c = t3a.rgb * uPA; float t3h = t3a.a;\n { vec4 b = texture2D(tPB, wr / 3.25); if (vs > 0.01) b = mix(b, textureGrad(tPB, vq / 3.25 + 0.4, vx / 3.25, vy / 3.25), vs); float k = smoothstep(0.38, 0.62, vWb + (n - 0.5) * 0.9 + (b.a - t3h) * 0.5); t3c = mix(t3c, b.rgb * uPB, k); t3h = mix(t3h, b.a, k); }\n' +
  ' { vec3 m = texture2D(tPM, wr / 26.0).rgb * uPM, M = texture2D(tPM, wp / 130.0).rgb * uPM; t3c *= mix(vec3(1.0), m, 0.35 + 0.4 * far) * mix(vec3(1.0), M, 0.5) * mix(vec3(1.0), uGn, smoothstep(7.0, 38.0, t3d)); }\n diffuseColor.rgb = t3c; float t3sk = 0.0, t3sh = 0.0, t3rh = 0.0;\n';
const T3_PG_COL = '#include <color_fragment>\n { float st = 1.0 - gn.y, y = vT3w3, s = abs(vMapUv.x) * 9.0 - 3.72;\n' +
  '  float lw = clamp(abs(vLit) * 1.3 + uPq.x * smoothstep(0.50, 0.64, n), 0.0, 1.0);\n' +      // 나무 밑: 마른 잎과 흙
  '  if (lw > 0.02) { vec4 c = textureGrad(tPC, wp / 2.6, gx / 2.6, gy / 2.6); float k = smoothstep(0.30, 0.60, lw + (nz.g - 0.5) * 0.5 + (c.a - t3h) * 0.4); diffuseColor.rgb = mix(diffuseColor.rgb, c.rgb * uPC, k); t3h = mix(t3h, c.a, k); }\n' +
  '  if (uFt.w > 0.0 && t3d > uFar.x - 60.0) diffuseColor.rgb = mix(diffuseColor.rgb, uFt.rgb * (0.45 + 1.1 * nz.g), uFt.w * smoothstep(uFar.x - 60.0, uFar.y, t3d) * smoothstep(74.0, 130.0, abs(vMapUv.x) * 9.0) * (1.0 - smoothstep(0.26, 0.38, st)) * (uRk.w > 0.0 ? 1.0 - smoothstep(0.60, 0.76, (y - uRk.z) / uRk.w) : 1.0));\n' +      // 먼 숲이 작아져 사라지는 곳의 땅은 숲 빛깔로 물들인다
  '  { float ga = (1.0 - smoothstep(22.0, 46.0, t3d)) * smoothstep(0.1, 1.0, s) * (1.0 - 0.6 * lw); if (ga > 0.01) { float gb = texture2D(tRk, wr / 3.25 + 0.21).g; diffuseColor.rgb *= 1.0 - ga * (0.16 + 0.30 * smoothstep(0.38, 0.66, gb) + 0.22 * (1.0 - smoothstep(0.50, 0.85, t3h))); } }\n' +      // 풀이 우거진 곳의 그늘, 풀포기 사이의 어두운 틈
  '  float ke = t3edge(s, nz.g), ks = uWl.y > 0.0 ? 1.0 - smoothstep(0.30, 1.0, y - uWl.x + (nz.g - 0.5) * 1.8) : 0.0;\n' +      // 길섶의 자갈, 물가의 모래와 자갈
  '  if (max(ke, ks) > 0.01) { vec4 c = textureGrad(tPE, wp / 1.625, gx / 1.625, gy / 1.625); float k = smoothstep(0.35, 0.65, max(ke, ks) + (c.a - t3h) * 0.6); diffuseColor.rgb = mix(diffuseColor.rgb, c.rgb * mix(uPE, uPS, ks), k); t3h = mix(t3h, c.a, k); }\n' +
  '  float m = 0.0;\n  if (uRk.x > 0.5) { m = smoothstep(uRk.y, uRk.y + 0.10, st + (n - 0.5) * 0.36); if (m > 0.01) { float wx = smoothstep(0.35, 0.65, abs(gn.x) / (abs(gn.x) + abs(gn.z) + 1e-4));\n' +      // 가파른 곳은 바위(세로로 읽어 비탈에서 늘어지지 않는다)
  '#ifdef T3_RKL\n   vec4 c = wx > 0.5 ? textureGrad(tPD, vec2(wp.y, y) / 13.0, vec2(gx.y, hx) / 13.0, vec2(gy.y, hy) / 13.0) : textureGrad(tPD, vec2(wp.x, y) / 13.0, vec2(gx.x, hx) / 13.0, vec2(gy.x, hy) / 13.0);\n#else\n' +
  '   vec4 c = mix(textureGrad(tPD, vec2(wp.x, y) / 5.2, vec2(gx.x, hx) / 5.2, vec2(gy.x, hy) / 5.2), textureGrad(tPD, vec2(wp.y, y) / 5.2, vec2(gx.y, hx) / 5.2, vec2(gy.y, hy) / 5.2), wx), c2 = mix(textureGrad(tPD, vec2(wp.x, y) / 26.0, vec2(gx.x, hx) / 26.0, vec2(gy.x, hy) / 26.0), textureGrad(tPD, vec2(wp.y, y) / 26.0, vec2(gx.y, hx) / 26.0, vec2(gy.y, hy) / 26.0), wx); c.rgb *= mix(vec3(dot(c2.rgb, vec3(1.5))), c2.rgb * 4.5, 0.3) * 0.65 + 0.35;\n#endif\n' +
  // 먼 바위산: 같은 그림을 130 m 로 크게 읽어 절벽의 단과 골을 만든다(멀리서 매끈한 언덕으로 보이지 않게). 빛은 이 높낮이로 갈린다
  '   { float fk = smoothstep(45.0, 240.0, t3d); if (fk > 0.0) { vec2 q = (wx > 0.5 ? vec2(wp.y, y) : vec2(wp.x, y)) / 130.0 + 0.31, a = (wx > 0.5 ? vec2(gx.y, hx) : vec2(gx.x, hx)) / 130.0, b = (wx > 0.5 ? vec2(gy.y, hy) : vec2(gy.x, hy)) / 130.0; vec4 c3 = textureGrad(tPD, q, a, b); c.rgb = mix(c.rgb, vec3(dot(c.rgb, vec3(0.30, 0.45, 0.25))), 0.72 * fk) * mix(1.0, dot(c3.rgb, vec3(1.5)), 0.85 * fk); t3rh = c3.a * fk * m; } }\n' +
  '   float k = smoothstep(0.30, 0.70, m + (c.a - t3h) * 0.4 * step(m, 0.98)); diffuseColor.rgb = mix(diffuseColor.rgb, c.rgb * uPD * (0.72 + 0.56 * nb.r), k); t3h = mix(t3h, c.a, k); m = k; } }\n' +
  // 높은 곳의 눈: 바람에 쌓인 굴곡이 해를 등진 쪽은 푸르다
  '  if (uRk.w > 0.0) { float e = (y - uRk.z) / uRk.w, c = smoothstep(0.42, 1.25, e); vec2 wd = vec2(wp.x * 0.8 + wp.y * 0.6, wp.y * 0.8 - wp.x * 0.6), dx = vec2(gx.x * 0.8 + gx.y * 0.6, gx.y * 0.8 - gx.x * 0.6), dy = vec2(gy.x * 0.8 + gy.y * 0.6, gy.y * 0.8 - gy.x * 0.6); vec2 q1 = vec2(1.0 / 26.0, 1.0 / 6.5), q2 = vec2(1.0 / 5.2, 1.0 / 1.625); vec4 s1 = textureGrad(tRk, wd * q1, dx * q1, dy * q1), s2 = textureGrad(tRk, wd * q2 + 0.3, dx * q2, dy * q2);\n' +
  '   float t = mix(0.86, 0.16, c) + 0.55 * smoothstep(0.16, 0.42, st) - (t3h - 0.7) * 0.40 * (1.0 - 0.6 * far) - (s2.g - 0.5) * 0.16 - (s1.g - 0.5) * 0.12 + (t3rh > 0.0 ? (t3rh - 0.70) * 0.9 : 0.0), k = smoothstep(t - 0.05, t + 0.05, n) * step(0.4, e);\n' +      // 얇은 가장자리에는 풀끝이 비친다
  '   if (k > 0.0) { diffuseColor.rgb = mix(diffuseColor.rgb, vec3(0.585, 0.615, 0.665) * (0.90 + 0.20 * s1.r) * (0.95 + 0.10 * s2.r), k); t3h = mix(t3h, 0.5 + 0.4 * nz.g, k); t3sk = k; t3sh = nb.g * 2.8 + (nz.g - 0.5) * 0.60 * (1.0 - smoothstep(140.0, 420.0, t3d)) + (s1.g - 0.5) * 0.22 * (1.0 - smoothstep(50.0, 200.0, t3d)) + (s2.g - 0.5) * 0.035 * (1.0 - smoothstep(14.0, 60.0, t3d)); } }\n' +
  '  if (uWl.y > 0.0) { float hw = y - uWl.x; if (hw < 1.0) { float wv = 0.5 + 0.5 * sin(uWl.z * 0.9 + 1.7 * sin(wp.x * 0.145) + 1.7 * sin(wp.y * 0.12083) + wp.x * 0.24166), up = uWl.y * (0.02 + 0.05 * wv) * (0.6 + 0.8 * t3h);\n' +      // 젖은 물가와 잔물결의 거품
  '   diffuseColor.rgb *= 1.0 - vec3(0.55, 0.52, 0.47) * (1.0 - smoothstep(0.08, 0.40, (hw + (t3h - 0.7) * 0.3) / uWl.y)); diffuseColor.rgb = mix(diffuseColor.rgb, vec3(0.55, 0.60, 0.60), (1.0 - smoothstep(up * 0.4, up, hw)) * (uWl.y > 1.1 ? 0.8 : 0.22) * (1.0 - smoothstep(70.0, 200.0, t3d))); } } }\n';
const T3_PG_NOR = '#include <normal_fragment_maps>\n#if defined(T3_PH) && !defined(T3_RKL)\n { vec2 dh = vec2(dFdx(t3h), dFdy(t3h)) * uPq.y * (1.0 - smoothstep(7.0, 34.0, t3d)) * (1.0 - t3sk); normal = t3bump(-vViewPosition, normal, dh); }\n#endif\n#ifdef T3_PH\n if (uRk.w > 0.0) normal = t3bump(-vViewPosition, normal, vec2(dFdx(t3sh), dFdy(t3sh)) * t3sk * uPq.z);\n if (uRk.x > 0.5) normal = t3bump(-vViewPosition, normal, vec2(dFdx(t3rh), dFdy(t3rh)) * 26.0 * (1.0 - 0.6 * t3sk));\n#endif';      // 눈: 바람이 깎은 굴곡(m)
// 길: 얼룩 사진(map, 8.84×24 m) × 가까이서 보이는 골재 + 닳은 차선 + 부서진 포장 끝에 흩어진 자갈. rm = 길 위 자리(m)
const T3_PR_PARS = '#ifdef T3_PH\n uniform sampler2D tPA, tPE, tPG, tRk; uniform vec3 uPA, uPE, uPG, uPw, uPy; uniform vec4 uMk; uniform vec2 uRkO;\n' + T3_PG_FN + '#endif\n';
const T3_PR_MAP = ' float t3d = length(vViewPosition); vec2 rm = vec2((vMapUv.x - 0.5) * 8.84, vMapUv.y * 24.0), wp = vT3w + uRkO, rr = vec2(rm.x * 0.6 - rm.y * 0.8, rm.x * 0.8 + rm.y * 0.6), gx = dFdx(vT3w), gy = dFdy(vT3w); float ax = abs(rm.x), fx = max(fwidth(rm.x), 1e-4), fy = max(fwidth(rm.y), 1e-4);\n' +
  ' vec4 nz = texture2D(tRk, wp / 26.0), nf = texture2D(tRk, rr / 4.8), d = texture2D(tPA, rm / 1.84615385);\n#ifndef T3_NOD\n d = mix(d, texture2D(tPA, rr / 2.4), smoothstep(0.40, 0.60, nf.g));\n#endif\n' +
  ' float t3h = d.a; vec3 t3c = texture2D(map, vMapUv).rgb * mix(vec3(1.0), d.rgb * uPA, 0.65) * (0.84 + 0.32 * nz.g);\n' +
  ' { float wr = smoothstep(uMk.z, uMk.z + 0.16, nf.g * 0.7 + nz.g * 0.3 + (t3h - 0.72) * 0.9), g = 0.86 + 0.28 * nz.g; vec3 dd = mix(vec3(1.0), d.rgb * uPA, 0.4) * g;\n' +
  '  t3c = mix(t3c, uPw * dd, t3bar(ax, 3.22, 3.40, fx) * wr); t3c = mix(t3c, uPy * dd, (uMk.x > 0.5 ? t3bar(ax, 0.05, 0.16, fx) : t3bar(rm.x, -0.075, 0.075, fx) * t3bar(mod(rm.y, 12.0), 0.0, 4.0, fy)) * wr); t3c = mix(t3c, vec3(0.045, 0.15, 0.36) * dd, uMk.y * t3bar(rm.x, 2.94, 3.06, fx) * wr); }\n' +
  ' if (uGv > 0.5) { float s = ax - 3.72 + (nf.g - 0.5) * 0.34 + (t3h - 0.72) * 0.10; if (s > -0.6) { vec4 e = textureGrad(tPE, wp / 1.625, gx / 1.625, gy / 1.625), q = textureGrad(tPG, wp / 2.6, gx / 2.6, gy / 2.6);\n' +
  '  vec3 ec = e.rgb * uPE; float eh = e.a, kg = smoothstep(0.35, 0.65, 1.0 - t3edge(ax - 3.72, nz.g) + (q.a - e.a) * 0.6); ec = mix(ec, q.rgb * uPG, kg); eh = mix(eh, q.a, kg);\n' +
  '  float k = max(smoothstep(-fx, fx, s), smoothstep(0.06, 0.16, e.a - 0.98 + (s + 0.55) * 0.34)); t3c = mix(t3c * (1.0 - 0.30 * exp(-max(-s, 0.0) * 16.0)), ec * (1.0 - 0.35 * exp(-max(s, 0.0) * 12.0)), k); t3h = mix(t3h, eh * 1.6, k); } }\n' +
  ' float t3pv = 1.0 - smoothstep(-0.10, 0.25, ax - mix(4.42, 3.72, uGv) + (nf.g - 0.5) * 0.3), t3pd = 0.0; vec2 t3tl = vec2(0.0);\n' +      // 비: 젖은 노면은 어둡고, 가장자리와 옴폭한 곳에는 물이 고인다
  ' if (uWet > 0.3) { t3tl = vec2(d.a, texture2D(tPA, rr / 2.4 + 0.3).a) - 0.72; t3pd = smoothstep(0.50, 0.60, nz.g * 0.55 + texture2D(tRk, wp / 130.0).g * 0.25 + nf.g * 0.20 + 0.07 * smoothstep(1.5, 3.4, ax)) * t3pv; float l = dot(t3c, vec3(0.2126, 0.7152, 0.0722)); t3c = max(vec3(0.0), mix(vec3(l), t3c, 1.25)) * mix(0.62, mix(0.50, 0.38, t3pd), t3pv); }\n diffuseColor.rgb = t3c;\n';
// 젖은 길에 비치는 것: 하늘, 길 양쪽의 숲(uWk.rgb, w = 그 몫), 고인 물에는 빗방울의 동그라미
const T3_PR_WET = ' vec3 V = (vec4(normalize(vViewPosition), 0.0) * viewMatrix).xyz, N = (vec4(normal, 0.0) * viewMatrix).xyz; float nr = 1.0 - smoothstep(5.0, 40.0, t3d); vec2 dr = vec2(0.0);\n' +
  ' { float k = smoothstep(19.0, 6.0, t3d); if (k > 0.0) dr = vec2(t3drop(rm, 0.5), t3drop(rm + 0.21, 0.375)) * k; }\n' +
  ' N = normalize(N + vec3(t3tl.x, 0.0, t3tl.y) * mix(0.30, 0.02, t3pd) * (0.35 + 0.65 * nr) + vec3(dr.x, 0.0, dr.y) * 0.05 * t3pv); vec3 R = reflect(-V, N); R.y = abs(R.y) + 0.012; R = normalize(R); float nv = clamp(dot(N, V), 0.02, 1.0), fr = 0.025 + 0.975 * pow(1.0 - nv, 5.0);\n' +
  ' vec3 rf = envR(R, mix(0.30, 0.06, t3pd)); rf = mix(rf, vFogC, exp(-R.y * 12.0) * 0.6); float sd = abs(dot(normalize(R.xz + 1e-5), vec2(viewMatrix[0][0], viewMatrix[2][0]))); rf = mix(rf, uWk.rgb, max(uWk.w, 0.0) * 0.85 * smoothstep(0.50, 0.12, R.y) * smoothstep(0.10, 0.55, sd));\n' +
  ' float k = t3pv * mix(0.62, 1.0, t3pd) + 0.10 * (1.0 - t3pv); outgoingLight = outgoingLight * (1.0 - fr * k) + rf * (fr * k + (dr.x + dr.y) * 0.10 * t3pv);\n';
const T3_PR_NOR = '#include <normal_fragment_maps>\n#if defined(T3_PH) && !defined(T3_NOD)\n { vec2 dh = vec2(dFdx(t3h), dFdy(t3h)) * uMk.w * (1.0 - smoothstep(6.0, 26.0, t3d)) * (uWet > 0.3 ? 0.4 - 0.4 * t3pd : 1.0); normal = t3bump(-vViewPosition, normal, dh); }\n#endif';

// 풀 묶음 하나 = 카메라 쪽으로 세운 그림판 세 장. 행렬 자리에 다른 값을 넣는다: [0] 폭, 높이, 칸, 난수 · [1] 땅의 기울기 x, z, 밑동 밝기 · [3] 자리
const T3_GP_VS = 'attribute vec3 aQ; uniform float uT; uniform vec2 uCR; varying float vH; varying vec2 vGu;\n';
const T3_GP_BEG = ' vec3 ip = instanceMatrix[3].xyz; vec4 I0 = instanceMatrix[0], I1 = instanceMatrix[1]; float sd = fract(I0.w * 7.13 + aQ.z * 0.371), sq = fract(sd * 13.7), an = (sd - 0.5) * 1.5, ca = I0.w * 6.2831853;\n' +
  ' vec2 rt = normalize(vec2(viewMatrix[0][0], viewMatrix[2][0])), ax = rt * cos(an) + vec2(-rt.y, rt.x) * sin(an), of = vec2(aQ.x * cos(ca) - aQ.y * sin(ca), aQ.x * sin(ca) + aQ.y * cos(ca)) * I0.x, hp = of + ax * position.x * I0.x * (0.85 + 0.3 * sq);\n' +
  ' float hh = I0.y * (0.78 + 0.44 * sq) * (1.0 - smoothstep(uCR.x, uCR.y, length((viewMatrix * vec4(ip, 1.0)).xz))), sw = (sin(uT * 1.7 + ip.x * 0.63 + ip.z * 0.47) + 0.5 * sin(uT * 3.4 + ip.z * 1.3 + sd * 6.0)) * position.y * position.y * hh * 0.085;\n' +
  ' vec3 transformed = vec3(hp.x + sw, hp.x * I1.x + hp.y * I1.y + position.y * hh - 0.025, hp.y + sw * 0.45); vH = position.y; { float c = I0.z, u = sq > 0.5 ? uv.x : 1.0 - uv.x; vGu = (vec2(mod(c, 4.0), floor(c * 0.25 + 0.01)) + vec2(clamp(u, 0.01, 0.99), clamp(1.0 - 0.17 - 0.83 * uv.y, 0.012, 0.99))) * vec2(0.25, 0.5); }\n';
// 풀이 받는 빛은 꼭짓점에서 한 번만 셈한다(묶음 하나의 방향이 하나라서 화소마다 다시 셀 까닭이 없다): vIa 하늘빛, vId 햇빛(그늘은 화소에서)
const T3_GP_VL = 'varying vec3 vIa, vId; uniform vec2 uLf; uniform vec3 ambientLightColor, lightProbe[ 9 ];\n#if NUM_DIR_LIGHTS > 0\n struct DirectionalLight { vec3 direction; vec3 color; }; uniform DirectionalLight directionalLights[ NUM_DIR_LIGHTS ];\n#endif\n';
const T3_GP_LIT = ' { vec3 n = normalize(vec3(-I1.x, 1.0, -I1.y)); vIa = (ambientLightColor + lightProbe[0] * 0.886227 + (lightProbe[1] * n.y + lightProbe[2] * n.z + lightProbe[3] * n.x) * 1.023328 + (lightProbe[4] * n.x * n.y + lightProbe[5] * n.y * n.z + lightProbe[7] * n.x * n.z) * 0.858086 + lightProbe[6] * (0.743125 * n.z * n.z - 0.247708) + lightProbe[8] * 0.429043 * (n.x * n.x - n.y * n.y)) * RECIPROCAL_PI; vId = vec3(0.0);\n' +
  '#if NUM_DIR_LIGHTS > 0\n vec3 l = directionalLights[0].direction; vId = directionalLights[0].color * RECIPROCAL_PI * (clamp((dot(transformedNormal, l) + uLf.x) / (1.0 + uLf.x), 0.0, 1.0) + uLf.y * pow(clamp(-dot(normalize(vViewPosition), l) * 0.6 + 0.4, 0.0, 1.0), 3.0));\n#endif\n }\n';
const T3_GP_SUM = ' float t3s = 1.0;\n#if defined( USE_SHADOWMAP ) && NUM_DIR_LIGHT_SHADOWS > 0\n if (receiveShadow) t3s = 0.30 + 0.70 * getShadow(directionalShadowMap[0], directionalLightShadows[0].shadowMapSize, directionalLightShadows[0].shadowBias, directionalLightShadows[0].shadowRadius, vDirectionalShadowCoord[0]);\n#endif\n reflectedLight.directDiffuse = diffuseColor.rgb * vId * t3s; reflectedLight.indirectDiffuse = diffuseColor.rgb * vIa;\n';
const T3_GP_FS = ' vec4 gt = texture2D(tG, vGu); float gl = dot(gt.rgb, vec3(0.2126, 0.7152, 0.0722)); gt.a *= smoothstep(0.0, 0.10, vH + (gt.g - 0.12) * 0.35) * mix(1.0, smoothstep(0.022, 0.085, gl), 0.75 * smoothstep(0.10, 0.45, vH)); gt.rgb *= clamp(sqrt(gl / 0.105), 0.50, 1.06); { vec2 q = vGu * uGs, a = dFdx(q), b = dFdy(q); float mp = max(0.0, 0.5 * log2(max(dot(a, a), dot(b, b)))), al = gt.a * (1.0 + 0.22 * mp); al = (al - 0.42) / max(fwidth(al), 0.02) + 0.5; if (al < 0.3) discard; diffuseColor.a = min(al, 1.0); }\n diffuseColor.rgb *= gt.rgb * mix(vSh * uGk.x, uGk.y, smoothstep(0.0, 0.62, vH) * (0.55 + 0.45 * vH));\n';

Object.assign(T3, {
  // 사진 땅에 쓰는 유니폼(재질들이 함께 쓴다)
  pgU() {
    if (this._pg) return this._pg; const v3 = () => ({ value: new THREE.Vector3(1, 1, 1) }), t = () => ({ value: null });
    return this._pg = { tPB: t(), tPC: t(), tPE: t(), tPD: t(), tPM: t(), tPA: t(), tPG: t(), uPA: v3(), uPB: v3(), uPC: v3(), uPE: v3(), uPD: v3(), uPM: v3(), uPS: v3(), uGn: v3(), uPq: { value: new THREE.Vector4(0, 0.075, 0, 0) }, uFt: { value: new THREE.Vector4(0, 0, 0, 0) }, uFar: this.gvF, uPG: v3(), uRA: v3(), uPw: v3(), uPy: v3(), uMk: { value: new THREE.Vector4(0, 0, 0.3, 0.02) }, tG: t(), uGs: { value: new THREE.Vector2(2048, 1024) }, uLf: { value: new THREE.Vector2(0.45, 0.55) }, uGk: { value: new THREE.Vector2(0.62, 1.0) } };
  },
  // 재질마다의 정의(단계·사진)
  gdDef() { const g = {}, r = {}; if (this.q > 1) { g.T3_RKL = 1; r.T3_NOD = 1; } if (this.photo) g.T3_PH = r.T3_PH = 1; for (const m of [this.matT, this.matTf, ...this.matTe]) { m.defines = Object.assign({}, g); m.needsUpdate = true; } this.matR.defines = r; this.matR.needsUpdate = true; T3Night.def(this); },
  // 코스가 정해지면(photoLight 가 부른다): 질감과 반사율을 걸고, 풀을 사진 풀로 바꾼다
  photoGround(rt) {
    const K = this.PG = this.photo ? T3_PG[rt.def.theme] : null, U = this.pgU(); if (this.photo && !K) this.photo = false; const ph = this.photo; this.city = !!(ph && K.city); if (rt.t3.ph !== ph) { rt.t3.ph = ph; rt.t3.grass = rt.t3.gp = rt.t3.gv = rt.t3.props = null; }
    this.gdDef(); T3City.set(ph, rt.def); T3Night.set(this, rt, ph); this.treeInit(rt.def); this.grassP && (this.grassP.visible = ph && !this.city); if (!ph) { this.grassM.visible = this.flowerM.visible = this.carpM.visible = true; return; }
    if (this.city) { this.grassM.visible = this.flowerM.visible = this.carpM.visible = false; this.grassM.count = this.flowerM.count = this.carpM.count = 0; return; }
    const an = this.mobile || this.lite ? 2 : 6, G = n => T3Photo.tex('ground/' + n + '.webp', { srgb: 1, an }), set = (u, n, c) => { const m = T3_GM[n]; u.value.set(c[0] / m[0], c[1] / m[1], c[2] / m[2]); }, g = K.g;
    this.phA = G(g[0]); U.tPG.value = this.phA; U.tPB.value = G(g[1]); U.tPC.value = G(g[2]); U.tPE.value = G(g[3]); U.tPD.value = G(g[4] || g[3]); U.tPM.value = G('meadow'); U.tPA.value = G('asphalt');
    set(U.uPA, g[0], K.A); set(U.uPG, g[0], K.A); set(U.uPB, g[1], K.B); set(U.uPC, g[2], K.C); set(U.uPE, g[3], K.E); set(U.uPS, g[3], K.S); set(U.uPD, g[4] || g[3], K.D || K.E); set(U.uPM, 'meadow', [1, 1, 1]); set(U.uRA, 'asphalt', [1, 1, 1]); U.uPq.value.x = K.lit || 0; U.uGn.value.set(...(K.gn || [1, 1, 1]));
    { const V = T3_GVP[rt.def.theme], f = V ? V.fir : 0, a = [0, 1, 2].map(q => V ? (V.b.reduce((x, c) => x + c[q], 0) * (1 - f) + V.f.reduce((x, c) => x + c[q], 0) * f) / 4 * 0.62 : 0); U.uFt.value.set(a[0], a[1], a[2], V ? Math.min(0.92, V.d) : 0); }
    const R = this.roadStyle(rt); U.uPw.value.set(0.52, 0.51, 0.48); U.uPy.value.set(0.50, 0.29, 0.05); U.uMk.value.set(R.mid === 'two' ? 1 : 0, R.blue ? 1 : 0, K.road === 'road2' ? 0.20 : 0.13, 0.013);
    this.grassPInit(); U.tG.value = T3Photo.tex('plants/grass.webp', { srgb: 1, wrap: 0, an: this.mobile ? 1 : 3 }); { const im = U.tG.value.image; if (im) U.uGs.value.set(im.width, im.height); } this.grassM.visible = this.flowerM.visible = this.carpM.visible = false; this.grassM.count = this.flowerM.count = this.carpM.count = 0;
  },
  // 길 전체의 얼룩 그림(roadTex 가 부른다): 촬영한 노면에 코스의 빛깔을 입힌다. 차선과 길섶은 셰이더가 그린다
  roadBase(g, S, H, K, X) {
    const im = T3Photo.im('ground/' + this.PG.road + '.webp'); if (!im) return; g.drawImage(im, 0, 0, S, H);
    const L = c => c.r * 0.2126 + c.g * 0.7152 + c.b * 0.0722, tint = (hex, sat, k) => { const c = new THREE.Color(hex), l = L(c); return 'rgb(' + [c.r, c.g, c.b].map((v, i) => Math.round(255 * Math.min(1, Math.pow((l + (v - l) * sat) * k * [1.03, 1, 0.95][i] / 0.2159, 1 / 2.2)))).join(',') + ')'; };      // 사진의 평균(0.2159)을 이 반사율로
    g.globalCompositeOperation = 'multiply'; g.fillStyle = tint(this.city ? '#5c5e61' : K.base || '#6b7078', 0.12, K.slab ? 0.82 : 0.86); if (K.lane) { g.fillRect(0, 0, X(K.lane[0]), H); g.fillRect(X(K.lane[1]), 0, S - X(K.lane[1]), H); g.fillStyle = tint(K.lane[2], 0.9, 0.95); g.fillRect(X(K.lane[0]), 0, X(K.lane[1]) - X(K.lane[0]), H); } else g.fillRect(0, 0, S, H); g.globalCompositeOperation = 'source-over';
  },
  // 땅 색조(1 = 질감 그대로). this.wbV: 섞이는 풀의 몫
  tcolP(i, om, y, steep, cc) {
    const P = this.P, K = this.PG, rt = this.rt, o = Math.abs(om), v = g3fbm(i * SEG / 130 + 7.7, om / 130 + this.seed), w = g3fbm(i * SEG / 33 + 3.1, om / 21 + this.seed + 11), k = Math.min(1, Math.abs(v - 0.5) * 2.6), T = v > 0.5 ? K.dry : K.dark;
    this.wbV = g3step(0.98 - K.b, 1.10 - K.b, w + 0.02); let r = 1 + (T[0] - 1) * k, g = 1 + (T[1] - 1) * k, b = 1 + (T[2] - 1) * k; const fw = g3step(40, 190, o) * 0.55; r *= 1 - 0.42 * fw; g *= 1 - 0.30 * fw; b *= 1 - 0.34 * fw;      // 먼 비탈은 짙다(숲이 섞인다)
    if (K.f && o > 12 && steep < 0.22) { const h = g3hash(Math.floor(i * SEG / 84), Math.floor(om / 60) + this.seed); if (h > 0.25) { const F = K.f[Math.floor(h * 3.999) % 3], q = 0.75 * (1 - steep / 0.22) * g3step(12, 16, o); r *= 1 + (F[0] - 1) * q; g *= 1 + (F[1] - 1) * q; b *= 1 + (F[2] - 1) * q; } }
    if (P.water && (om > 0 || P.water.both) && y < this.wl) { const d = clamp((this.wl - y) / 1.2, 0, 1); r *= 1 - 0.65 * d; g *= 1 - 0.5 * d; b *= 1 - 0.5 * d; }
    if (P.snow) { const e = (y - rt.minE) / this.tc.span + (g3noise(i * 0.05, om * 0.02) - 0.5) * 0.12, a = g3step(0.22, 0.6, e) * 0.7; r *= 1 + 0.18 * a; g *= 1 + 0.08 * a; b *= 1 + 0.12 * a; }
    const z = 0.90 + 0.20 * g3noise(i * SEG / 9 + 1.7, om / 9 + this.seed); return cc.setRGB(r * z, g * z, b * z);
  },
  // 사진 풀 묶음의 도형과 재질
  grassPInit() {
    if (this.grassP) return; const U = this.pgU(), N = 3, pos = [], uv = [], q = [], idx = [], O = [[-0.18, 0.16], [0.24, 0.02], [-0.04, -0.24]];
    for (let k = 0; k < N; k++) { const b = pos.length / 3; for (const [u, v] of [[-0.5, 0], [0.5, 0], [0.5, 1], [-0.5, 1]]) { pos.push(u, v, 0); uv.push(u + 0.5, v); q.push(O[k][0], O[k][1], k); } idx.push(b, b + 1, b + 2, b, b + 2, b + 3); }
    const g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3)); g.setAttribute('normal', new THREE.Float32BufferAttribute(pos.map((_, i) => i % 3 === 1 ? 1 : 0), 3)); g.setAttribute('uv', new THREE.Float32BufferAttribute(uv, 2)); g.setAttribute('aQ', new THREE.Float32BufferAttribute(q, 3)); g.setIndex(idx);
    const m = this.matGP = new THREE.MeshLambertMaterial({ side: THREE.DoubleSide }); m.alphaToCoverage = true; m.defines = { T3_SH4: 1 }; m.customProgramCacheKey = () => 't3gp'; this.gpR = { value: new THREE.Vector2(120, 170) };
    m.onBeforeCompile = sh => { Object.assign(sh.uniforms, { uT: this.grassU, uCR: this.gpR, tG: U.tG, uGs: U.uGs, uLf: U.uLf, uGk: U.uGk });
      sh.vertexShader = T3_GP_VS + 'varying float vSh;\n' + T3_GP_VL + sh.vertexShader.replace('#include <begin_vertex>', T3_GP_BEG + ' vSh = instanceMatrix[1][2];').replace('#include <beginnormal_vertex>', 'vec3 objectNormal = normal;').replace('#include <defaultnormal_vertex>', ' vec3 transformedNormal = normalize(mat3(viewMatrix) * normalize(vec3(-instanceMatrix[1][0], 1.0, -instanceMatrix[1][1])));').replace('#include <fog_vertex>', '#include <fog_vertex>\n' + T3_GP_LIT)
        .replace('#include <project_vertex>', ' vec4 mvPosition = viewMatrix * vec4(ip + transformed, 1.0); gl_Position = projectionMatrix * mvPosition;').replace('#include <worldpos_vertex>', '#ifdef USE_SHADOWMAP\n vec4 worldPosition = vec4(ip + transformed, 1.0);\n#endif');
      sh.fragmentShader = 'uniform sampler2D tG; uniform vec2 uGs, uGk; varying float vH, vSh; varying vec2 vGu; varying vec3 vIa, vId;\n' + sh.fragmentShader.replace('#include <map_fragment>', T3_GP_FS).replace('#include <normal_fragment_begin>', '').replace('#include <normal_fragment_maps>', '').replace('#include <lights_lambert_fragment>', '').replace('#include <lights_fragment_maps>', '').replace('#include <lights_fragment_end>', '').replace('#include <lights_fragment_begin>', T3_GP_SUM).replace('#include <opaque_fragment>', ' gl_FragColor = vec4(outgoingLight, diffuseColor.a);'); };
    const M = this.grassP = new THREE.InstancedMesh(g, m, T3_GPN); M.renderOrder = -35; M.setColorAt(0, new THREE.Color(1, 1, 1)); M.frustumCulled = M.matrixAutoUpdate = false; M.receiveShadow = true; M.count = 0; this.scene.add(M);
  },
  // 칸 i 의 풀 묶음: [폭, 높이, 칸, 난수, 기울기 x, z, 밑동 밝기, 순번(0~1), x, y, z, r, g, b] × 개수. 순번이 작은 것부터 먼 곳까지 남는다
  gpAt(i) {
    const rt = this.rt, G = rt.t3.gp || (rt.t3.gp = new Array(rt.n)); if (G[i]) return G[i];
    const P = this.P, K = this.PG, pc = this.pc, r = rng(i * 7919 + this.seed), out = [], o2 = this.v3, cc = this.v2c, h = pc.hd[i], span = this.tc.span, U = this.rkU.value, GS = K.gs, A = K.A, B = K.B, tall = g3step(0.52, 0.70, g3fbm(i * SEG / 46 + 5.5, this.seed + 2.2)), mow = 0.55 + 0.45 * g3step(0.35, 0.6, g3noise(i * SEG / 60 + 9.1, this.seed));
    for (let side = -1; side <= 1; side += 2) { const wet = P.water && (side > 0 || P.water.both), fz = g3noise(i * SEG / 26 + this.seed, side * 3.7);
      for (let k = 0; k < 36; k++) {      // 길섶 12 · 가까운 풀밭 14 · 먼 풀밭 10
        const z = k < 12 ? 0 : k < 26 ? 1 : 2, u = r(), t = r(), c = r(), e = r(), rk = r(), sd = r(), o = z === 0 ? 4.12 + u * 1.5 : z === 1 ? 5.4 + u * 5.6 : 10.5 + u * u * 17, om = side * o, w = this.gnd(i, om, t), y = w.y;
        if (this.isSolid(i, om, 0.3)) continue; if (wet && y < this.wl + 0.12) continue; const st = 1 - 1 / Math.hypot(w.gx, 1, w.gz); if (U.x > 0.5 && st > U.y + 0.03) continue; const el = (y - rt.minE) / span; if (P.snow && el > 0.60 + e * 0.25) continue;
        const lw = Math.abs(this.litAt(i, om, 0)); if (lw > 0.35 && c < lw * 0.75) continue; this.tcol(i, om, y, 0, cc); const wb = this.wbV; let cl, s = 1, hk = 1;
        if (z === 0) { cl = GS.lo[Math.floor(c * GS.lo.length)]; s = (0.40 + 0.42 * e) * (0.72 + 0.5 * mow) * (o < 4.6 ? 0.68 : 1); hk = s * (1.12 + 0.42 * sd); s *= 1.0; }
        else if (z === 1) { cl = GS.mid[Math.floor(c * GS.mid.length)]; s = 0.80 + 0.5 * e; hk = s * (0.92 + 0.6 * tall + 0.28 * sd); s *= 1.2; if (tall > 0.4 && c > 0.72) cl = GS.hi[Math.floor(e * GS.hi.length)]; }
        else { cl = c < 0.55 ? GS.mid[Math.floor(e * GS.mid.length)] : GS.hi[Math.floor(e * GS.hi.length)]; s = 1.2 + 0.6 * e; hk = s * (0.62 + 0.3 * sd); }
        if (z && T3Goods.graze(i, side)) { cl = GS.lo[Math.floor(e * 3)]; s = 0.8 + 0.5 * e; hk = s * (0.62 + 0.3 * sd); }      // 가축이 풀을 뜯는 쪽은 풀이 짧다(04c5-goods.js)
        if (fz > 0.52 && c > 0.62 && z < 2) cl = GS.fl; if (wet && y < this.wl + 0.9 && e > 0.35) { cl = 7; s = 0.75 + 0.45 * c; hk = s * 0.8; } if (cl === 7 && !(wet && y < this.wl + 1.1)) hk *= 0.55;
        s /= 1 + 1.3 * Math.max(0, Math.hypot(w.gx, w.gz) - 0.3);      // 가파른 비탈에서는 폭을 줄인다(넓은 판이 비탈을 따라 기울면 누운 띠처럼 보인다)
        const C = T3_GC[cl], q = g3step(0.35, 0.65, wb + (e - 0.5) * 0.3), br = 0.80 + 0.36 * ((sd * 31.7) % 1), m = cl === 5 ? 0.55 : 0.82; this.xz(i, om, o2);
        out.push(C[0] * s, C[1] * hk, cl, sd, w.gx, w.gz, z === 0 ? 0.62 : 0.5, rk, o2.x + Math.sin(h) * t * SEG, y, o2.z - Math.cos(h) * t * SEG);
        const T = [cc.r, cc.g, cc.b].map((t, v) => (A[v] + (B[v] - A[v]) * q) * t); { const d = 0.55 * g3noise(o2.x / 2.3 + this.seed, o2.z / 2.3 + 4.4) + 0.45 * ((sd * 57.31) % 1), k = d > 0.6 ? (d - 0.6) / 0.4 : d < 0.4 ? (d - 0.4) / 0.4 : 0; if (k > 0) { T[0] *= 1 + 0.24 * k; T[1] *= 1 + 0.06 * k; T[2] *= 1 - 0.10 * k; } else { T[0] *= 1 + 0.30 * k; T[1] *= 1 + 0.14 * k; T[2] *= 1 + 0.20 * k; } }      // 묶음마다 빛깔이 다르다: 마른 것과 짙은 것이 두어 걸음 크기로 무리 진다
        T[0] = Math.min(T[0], T[1] * 1.06); T[2] = Math.min(T[2], T[1] * 0.42); for (let v = 0; v < 3; v++) out.push(Math.pow(T[v] / C[2 + v], m) * br);      // 마른 풀은 볏짚 빛까지만(더 붉으면 분홍으로 보인다)
      } }
    return G[i] = new Float32Array(out);
  },
  fillGrassP(camSeg) {
    if (this.city) return;
    const pc = this.pc, n = pc.n, M = this.grassP, a = M.instanceMatrix.array, c = M.instanceColor.array, hi = this.q === 0 && !this.mobile && !this.lite, low = this.q > 1, fr = low ? 26 : hi ? 95 : 56, bk = this.finB; let g = 0; this.gpR.value.set(fr * SEG * 0.74, fr * SEG * 0.93);
    for (let j = camSeg - (bk ? fr : 2), e = camSeg + (bk ? 6 : fr); j < e && g < T3_GPN; j++) {
      const lap = Math.floor(j / n), L = this.gpAt(j - lap * n), dx = lap * pc.dx - this.ox, dz = lap * pc.dz - this.oz, d = Math.abs(j - camSeg), keep = (hi ? 1 : low ? 0.4 : 0.62) * (d < 14 ? 1 : d < 30 ? 0.7 : 0.42), gw = d < 14 ? 1 : d < 30 ? 1.15 : 1.4;
      for (let q = 0; q < L.length && g < T3_GPN; q += 14) { if (L[q + 7] > keep) continue; const u = g * 16, v = g * 3; g++; a[u] = L[q] * gw; a[u + 1] = L[q + 1]; a[u + 2] = L[q + 2]; a[u + 3] = L[q + 3]; a[u + 4] = L[q + 4]; a[u + 5] = L[q + 5]; a[u + 6] = L[q + 6]; a[u + 7] = 0; a[u + 12] = L[q + 8] + dx; a[u + 13] = L[q + 9]; a[u + 14] = L[q + 10] + dz; a[u + 15] = 1; c[v] = L[q + 11]; c[v + 1] = L[q + 12]; c[v + 2] = L[q + 13]; }
    }
    M.count = g; M.visible = g > 0; this.up(M.instanceMatrix, g); this.up(M.instanceColor, g);
  }
});
