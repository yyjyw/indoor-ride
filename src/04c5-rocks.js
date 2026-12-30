/* ===== 스캔한 바위·돌담·테트라포드 (T3 에 덧붙인다) =====
   assets/rocks 의 자료(tools/rock.js 가 만든다)로 그린다. 한 벌마다 k.webp 색 × 틈의 그늘(평균 밝기 0.2), kn.webp 법선(물체 좌표), k.json 모형(모양마다 [가까운 것, 먼 것], 높이 = 1):
   rm 이끼 낀 바위 · ra 화강암 · rb 현무암 · wl 제주 돌담 4 m · tt 테트라포드. d?.webp 는 가까이서만 보이는 잔결(db 현무암, dg 바위, dc 콘크리트).
   사진 자료가 있을 때(T3.photo)만 쓴다: buildProps 가 rock·wall·tetra 를 swap() 이 돌려주는 이름으로 바꾸고, 도형과 재질은 모델 묶음(T3.libs)의 하나로서 내준다 */
// 풍경마다 [한 벌, 평균 반사율(선형), 윗면의 이끼, 이끼 빛깔]. 강변·벚꽃 길에는 바위가 없다
const T3_RK = {
  hills: ['rm', [.165, .145, .110], .12, [.080, .070, .024]], forest: ['rm', [.185, .172, .138], .50, [.066, .082, .026]],
  alpine: ['ra', [.205, .198, .186], .10, [.110, .100, .060]], coast: ['rb', [.094, .087, .079], .10, [.060, .064, .030]]
};
// 한 벌의 이름 → 잔결 그림, 잔결 1장의 크기(m), 짙기, 요철
// 풍화: 틈의 그늘을 짙게, 얼룩과 흘러내린 때, 지의류(돌이끼), 땅에 닿은 띠의 높이(m)
const T3_RKW = { rm: [.45, .55, .22, .28], ra: [.45, .60, .30, .28], rb: [.40, .50, .45, .24], wl: [.45, .40, .50, .13], tt: [.55, 1.0, 0, .36] };
const T3_RKD = { rm: ['dg', 1.1, .60, .010], ra: ['dg', 1.3, .75, .012], rb: ['db', .75, .50, .007], wl: ['db', .80, .38, .005], tt: ['dc', .90, .55, .004] };

const T3Rocks = {
  S: {}, K: { rockBm: 'rm', rockBa: 'ra', rockBb: 'rb', wallP: 'wl', tetraP: 'tt' },
  // 이 코스에 필요한 자료
  sets(def) { const R = T3_RK[def.theme], sea = def.scene === 'causeway', L = R ? [R[0]] : []; if (def.theme === 'coast') L.push(sea ? 'tt' : 'wl'); return L; },
  list(def) { const L = new Set(); for (const s of this.sets(def)) for (const n of [s + '.json', s + '.webp', s + 'n.webp', T3_RKD[s][0] + '.webp']) L.add('rocks/' + n); return [...L]; },
  // 예전 사물 이름 → 스캔한 것의 이름
  swap(k, def) { const R = T3_RK[def.theme], n = /^rock/.test(k) ? R && 'rockB' + R[0][1] : k === 'wall' ? 'wallP' : k === 'tetra' ? 'tetraP' : ''; return n && this.set(this.K[n]) ? n : ''; },
  // 새로 놓은 사물 e: 먼 것도 제 모양으로, 자세한 모형은 가까이서만(작을수록 짧게)
  place(e, k, h, i, om) { e.far1 = 1; if (/^wall/.test(k)) { e.near = 14; return; } e.near = Math.round(clamp(8 + h * 9, 9, 40)); if (!/^rock/.test(k)) { e.s = h * 1.2; return; } if (k === 'rockBm' && h > 1.5 && e.v === 3) e.v = 1 + i % 2;      // 납작하고 긴 모양은 크게 쓰지 않는다(그림이 늘어진다)
    const B = this.geo(k, e.v, 0).boundingBox, a = (B.max.x - B.min.x + B.max.z - B.min.z) * h * 0.2; if (h > 0.8) { const lo = Math.min(T3.hAt(i, om + a), T3.hAt(i, om - a), T3.hAt(i + Math.round(a / SEG), om), T3.hAt(i - Math.round(a / SEG), om)); e.y = Math.max(e.y - h * 0.5, Math.min(e.y, lo - h * 0.05)); } },      // 비탈에서는 가장 낮은 가장자리가 땅에 묻히게 내린다
  set(s) {
    if (this.S[s]) return this.S[s]; const J = T3Photo.im('rocks/' + s + '.json'); if (!J) return null; const D = (t, T) => { const b = atob(t), u = new Uint8Array(b.length); for (let i = 0; i < b.length; i++) u[i] = b.charCodeAt(i); return new T(u.buffer); };
    const G = J.v.map(v => v.map(o => { const g = new THREE.BufferGeometry(), p = Float32Array.from(D(o.pos, Int16Array), x => x / 32767 * 4); g.setAttribute('position', new THREE.BufferAttribute(p, 3)); g.setAttribute('normal', new THREE.BufferAttribute(D(o.nor, Int8Array), 4, true)); g.setAttribute('uv', new THREE.BufferAttribute(D(o.uv, Uint16Array), 2, true)); g.setIndex(new THREE.BufferAttribute(D(o.idx, Uint16Array), 1)); g.computeBoundingBox(); g.computeBoundingSphere(); return g; }));
    return this.S[s] = { s, G, u: { tRa: { value: null }, tRn: { value: null }, tRd: { value: null }, uRc: { value: new THREE.Vector3(1, 1, 1) }, uRm: { value: new THREE.Vector4() }, uRx: { value: new THREE.Vector4(1, .6, .01, 0) }, uRw: { value: new THREE.Vector4(0, 0, 0, .28) } }, m: null };
  },
  info(k) { const s = this.K[k], S = s && this.set(s); return S ? { unit: s === 'wl' ? 'm' : 'h', len: s === 'wl' ? 4 : 0, variants: S.G.length, lods: 2, shadow: true, rot: s !== 'wl' } : null; },
  geo(k, v, lod) { const S = this.set(this.K[k]); return S.G[v % S.G.length][lod ? 1 : 0]; },
  mat(k) { const S = this.set(this.K[k]); return S.m || (S.m = T3.rockP(S)); }
};

const T3_RKP_VS = ' vRu = uv; vRn = normal; vRo = position * length(instanceMatrix[1].xyz); { vec2 q = instanceMatrix[0].xz; float h = fract(sin(dot(q, vec2(12.9898, 78.233))) * 43758.5453); q /= max(1e-5, length(q)); vRr = vec4(q.x, -q.y, h, position.y); } vRy = (instanceMatrix * vec4(transformed, 1.0)).y;\n';
const T3_RKP_FS = ' float t3d = length(vViewPosition); vec3 ra = 0.2 * pow(texture2D(tRa, vRu).rgb * 5.0, vec3(0.82)), rg = vec3(vRr.x * vRn.x + vRr.y * vRn.z, vRn.y, vRr.x * vRn.z - vRr.y * vRn.x); float rl = dot(ra, vec3(0.2126, 0.7152, 0.0722)) * 5.0, t3h = 0.0;\n' +
  '#ifdef T3_RN\n vec3 ro = texture2D(tRn, vRu).rgb * 2.0 - 1.0, rn = normalize(vec3(vRr.x * ro.x + vRr.y * ro.z, ro.y, vRr.x * ro.z - vRr.y * ro.x));\n#else\n vec3 ro = vRn, rn = normalize(rg);\n#endif\n' +
  ' vec3 rc = ra * uRc * mix((0.80 + 0.40 * vRr.z) * mix(vec3(1.04, 1.0, 0.95), vec3(0.96, 1.0, 1.05), fract(vRr.z * 7.3)), vec3(1.0), uRx.w);\n' +
  // 가까이서 보이는 잔결: 면이 보는 축 가운데 하나로 읽는다
  '#ifdef T3_RD\n { vec3 an = abs(ro), P = vRo * uRx.x, gx = dFdx(P), gy = dFdy(P); float k = 1.0 - smoothstep(12.0, 60.0, t3d); if (k > 0.01) { vec2 q = an.y > max(an.x, an.z) ? P.xz : an.x > an.z ? P.zy : P.xy, a = an.y > max(an.x, an.z) ? gx.xz : an.x > an.z ? gx.zy : gx.xy, b = an.y > max(an.x, an.z) ? gy.xz : an.x > an.z ? gy.zy : gy.xy; vec3 d = textureGrad(tRd, q * 0.31 + 0.37, a * 0.31, b * 0.31).rgb * 5.0, e = textureGrad(tRd, q, a, b).rgb * 5.0; rc *= mix(vec3(1.0), d * d * e, uRx.y * k); t3h = (d.g * 2.0 + e.g * 0.6) * k; } }\n#endif\n' +
  // 풍화: 패인 곳은 더 어둡게, 넓은 얼룩, 가파른 면을 타고 흘러내린 때, 볕 드는 윗면의 지의류
  '#ifdef T3_RD\n { vec3 P = vRo + vRr.z * 37.0; float n1 = t3rv(P.xz * 0.9 + P.y * vec2(0.61, -0.43)), n2 = t3rv(P.xz * 4.1 + P.y * vec2(-2.3, 1.9)), st = t3rv(vec2((P.x - P.z) * 4.6, P.y * 0.55));\n' +
  '  rc *= mix(1.0, clamp(pow(rl, 0.7), 0.3, 1.3), uRw.x) * (1.0 + (n1 - 0.5) * 0.55 * uRw.y) * (1.0 - uRw.y * 0.42 * smoothstep(0.50, 0.80, st) * smoothstep(0.80, 0.25, abs(rn.y)));\n' +
  '  rc = mix(rc, vec3(0.20, 0.21, 0.16) * (0.55 + 0.45 * rl), uRw.z * smoothstep(0.60, 0.72, n2 * 0.72 + n1 * 0.28 + 0.07 * rn.y) * smoothstep(0.75, 1.15, rl)); }\n#endif\n' +
  // 윗면의 이끼, 땅에 닿은 곳의 흙과 그늘
  ' { float n = 0.5 + 0.5 * sin(vRo.x * 3.1 + vRr.z * 40.0) * sin(vRo.z * 2.7 + vRr.z * 23.0), m = uRm.w * smoothstep(0.55, 0.95, rn.y * 0.7 + n * 0.45 + (rl - 1.0) * 0.15) ; rc = mix(rc, uRm.rgb * (0.45 + 0.55 * rl), m); }\n' +
  ' { float nb = 0.5 + 0.5 * sin(vRo.x * 5.3 + vRr.z * 19.0) * sin(vRo.z * 4.7 + vRr.z * 11.0), b = max(vRo.y / (uRw.w * (0.55 + 0.9 * nb)), vRr.w / 0.42); rc = mix(rc, uRm.rgb * (0.35 + 0.45 * rl), 0.75 * (1.0 - smoothstep(0.0, 1.0, b))); rc *= mix(0.50, 1.0, smoothstep(0.0, 0.45, b)) * mix(0.80, 1.0, smoothstep(-0.02, 0.22, vRr.w)); }\n' +
  // 볕 드는 면과 그늘진 면: 해를 등진 면과 아래를 보는 면은 둘레의 빛도 덜 받는다(흐린 날에는 약하게)
  '#if NUM_DIR_LIGHTS > 0\n { vec3 sw = directionalLights[ 0 ].direction * mat3(viewMatrix); float sk = clamp(dot(directionalLights[ 0 ].color, vec3(0.17)), 0.0, 1.0); rc *= mix(1.0, mix(0.64, 1.06, smoothstep(-0.55, 0.40, dot(rn, sw))), sk) * mix(0.72, 1.0, smoothstep(-0.7, 0.3, rn.y)); }\n#endif\n' +
  // 높은 곳의 눈: 땅의 눈(T3_PG_COL)과 같은 높이에서 얹힌다. 눈밭에서 튀어 오른 빛에 바위도 밝아진다
  ' float rs = 0.0; if (uRk.w > 0.0) { float e = (vRy - uRk.z) / uRk.w, c = smoothstep(0.50, 0.86, e); rc *= 1.0 + 0.45 * c; rs = smoothstep(-0.04, 0.10, rn.y * 0.80 + rg.y * 0.20 + (rl - 1.0) * 0.10 - mix(1.12, 0.52, c)) * step(0.4, e); rc = mix(rc, vec3(0.70, 0.74, 0.80) * (0.88 + 0.12 * rl), rs); }\n' +
  // 물가: 젖어서 어둡고, 바다에서는 그 언저리에 파래가 낀다
  ' if (uWl.y > 0.0) { float hw = (vRy - uWl.x + (rl - 1.0) * 0.12) / uWl.y, al = hw + 0.10 * sin(vRo.x * 4.3 + vRr.z * 31.0) * sin(vRo.z * 3.7 + vRr.z * 17.0); rc = mix(rc, vec3(0.050, 0.060, 0.020) * (0.4 + 0.6 * rl), step(1.5, uWl.y) * 0.72 * smoothstep(0.60, 0.30, al)); rc *= mix(vec3(0.42, 0.44, 0.48), vec3(1.0), smoothstep(0.10, 0.55, hw)); }\n' +
  ' diffuseColor.rgb = rc;\n';
const T3_RKP_NOR = ' vec3 normal = normalize(mat3(viewMatrix) * mix(rn, normalize(rg + vec3(0.0, 0.6, 0.0)), rs * 0.6));\n#ifdef T3_RD\n normal = t3bump(-vViewPosition, normal, vec2(dFdx(t3h), dFdy(t3h)) * uRx.z * (1.0 - rs));\n#endif\n vec3 nonPerturbedNormal = normal;';

Object.assign(T3, {
  // 스캔한 바위 재질. 한 벌마다 그림만 다르고 셰이더는 하나다
  rockP(S) {
    const m = new THREE.MeshLambertMaterial(); m.shadowSide = THREE.DoubleSide; m.defines = this.rkDef(); m.customProgramCacheKey = () => 't3rkp';
    m.onBeforeCompile = sh => { Object.assign(sh.uniforms, S.u, { uRk: this.rkU, uWl: this.wlU }); const v = 'varying vec2 vRu; varying vec3 vRo, vRn; varying vec4 vRr; varying float vRy;\n';
      sh.vertexShader = v + sh.vertexShader.replace('#include <begin_vertex>', '#include <begin_vertex>\n' + T3_RKP_VS);
      sh.fragmentShader = v + 'uniform sampler2D tRa, tRn, tRd; uniform vec3 uRc, uWl; uniform vec4 uRm, uRx, uRk, uRw;\nfloat t3rq(vec2 p) { return fract(sin(dot(p, vec2(127.1, 311.7))) * 43758.5453); }\nfloat t3rv(vec2 p) { vec2 i = floor(p), f = fract(p); f = f * f * (3.0 - 2.0 * f); return mix(mix(t3rq(i), t3rq(i + vec2(1.0, 0.0)), f.x), mix(t3rq(i + vec2(0.0, 1.0)), t3rq(i + vec2(1.0, 1.0)), f.x), f.y); }\n' + T3_PG_FN.slice(T3_PG_FN.indexOf('vec3 t3bump')) + sh.fragmentShader.replace('#include <map_fragment>', T3_RKP_FS).replace('#include <normal_fragment_begin>', T3_RKP_NOR); }; return m;
  },
  rkDef() { const d = {}; if (this.q < 2) { d.T3_RN = 1; d.T3_RD = 1; } return d; },
  // 화질 단계가 바뀌면(gdDef 가 부른다)
  rockQ() { for (const k in T3Rocks.S) { const m = T3Rocks.S[k].m; if (m) { m.defines = this.rkDef(); m.needsUpdate = true; } } },
  // 코스가 정해지면(treeInit 이 부른다): 그림과 빛깔을 건다
  rockInit(def) {
    if (!this.photo) return; const R = T3_RK[def.theme], an = this.mobile || this.lite ? 1 : 4;
    for (const s of T3Rocks.sets(def)) { const S = T3Rocks.set(s); if (!S) continue; const D = T3_RKD[s], t = (n, o) => T3Photo.tex('rocks/' + n + '.webp', o), c = s === 'tt' ? [.30, .29, .27] : s === 'wl' ? [.112, .105, .096] : R[1], u = S.u;
      u.tRa.value = t(s, { srgb: 1, an, wrap: 0 }); u.tRn.value = t(s + 'n', { an, wrap: 0 }); u.tRd.value = t(D[0], { srgb: 1, an }); u.uRc.value.set(c[0] * 5, c[1] * 5, c[2] * 5); u.uRm.value.set(R[3][0], R[3][1], R[3][2], s === 'tt' ? 0 : R[2]); u.uRx.value.set(1 / D[1], D[2], D[3], s === 'wl' ? 1 : 0); u.uRw.value.fromArray(T3_RKW[s]); }      // 돌담은 4 m 마다 밝기가 달라지지 않게
  }
});
{ const g = T3.gdDef; T3.gdDef = function () { g.call(this); this.rockQ(); }; }
