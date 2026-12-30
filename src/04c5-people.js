/* ===== 구경꾼과 걷는 사람 (T3 에 덧붙인다) =====
   assets/people/crowd.* (tools/people 의 도구가 만든다): 사진 옷감을 입은 사람 12명과 응원·박수·손 흔들기·서 있기·걷기·뛰기 동작.
   꼭짓점·색인·뼈의 자세를 모두 그림(텍스처)에 담아 두고 꼭짓점 셰이더가 gl_VertexID 로 읽는다 → 누가 몇 명 서 있든 거리 단계마다 그리기 호출 하나다.
   인스턴스 행렬의 빈칸에 사람마다 다른 값을 넣는다: [0].y 동작의 첫 줄 · [0].w 초당 몇 번 되풀이 · [1].x 줄 수 · [1].w 옷 빛깔 번호 + 박자(0~1) · [2].w 몇 번째 사람 */
const T3_TOPC = ['', '#c8402f', '#2f6fb5', '#e2b43c', '#3d8f63', '#e8e4da', '#34435e', '#e07b3a', '#7fb7d6', '#b0567c'];      // 1 번부터 윗옷 빛깔(0 = 원래 옷)

const T3Crowd = {
  FILES: ['people/crowd.json', 'people/crowd.bin', 'people/crowd.webp'], M: null,
  ready() { return this.FILES.every(n => T3Photo.has(n)); },
  boot() {
    if (this.M) return this.M; const J = T3Photo.im(this.FILES[0]), b = T3Photo.im(this.FILES[1]), P = J.p, nb = J.nb, gb = nb - 1;
    const dt = (a, w, f, t, it) => { const h = Math.ceil(a.length / (f === THREE.RGBAIntegerFormat || f === THREE.RGBAFormat ? 4 : 1) / w), n = w * h * (f === THREE.RedIntegerFormat ? 1 : 4); let d = a; if (a.length !== n) { d = new a.constructor(n); d.set(a); } const x = new THREE.DataTexture(d, w, h, f, t); x.internalFormat = it; x.minFilter = x.magFilter = THREE.NearestFilter; x.generateMipmaps = false; x.needsUpdate = true; return x; };
    const tV = dt(new Uint16Array(b, 0, J.nv * 12), 768, THREE.RGBAIntegerFormat, THREE.UnsignedShortType, 'RGBA16UI'), tI = dt(new Uint16Array(b, J.nv * 24, J.ni), 512, THREE.RedIntegerFormat, THREE.UnsignedShortType, 'R16UI');
    // 뼈 자세표: 사람마다 쓸 동작만 골라 (뼈 22개 × 3칸) × 줄로 굽는다. 줄 사이는 그래픽 칩이 이어 준다(LINEAR)
    const A = new Int16Array(b, J.ao, J.rows * (nb * 4 + 4)), W = gb * 3 * 6, use = P.map((p, i) => { const C = J.clips.filter(c => c.g === p.g), k = q => C.filter(c => c.k === q), one = (q, n) => { const L = k(q); return L[n % L.length]; }; return { cheer: one('cheer', (i >> 1) + (i & 1)), clap: one('clap', i >> 1), wave: one('wave', 0), idle: one('idle', 0), go: one(p.run ? 'run' : 'walk', 0) }; }), H = [0, 0];
    use.forEach((u, i) => { const c = i < 6 ? 0 : 1; for (const k in u) { const e = u[k] = Object.assign({}, u[k]); e.y = H[c]; H[c] += e.n + 1; } }); use.forEach((u, i) => { if (i >= 6) for (const k in u) u[k].y += H[0]; });
    const hh = H[0] + H[1], D = new Uint16Array(W * hh * 4), hf = THREE.DataUtils.toHalfFloat, G = new Float32Array(nb * 12), O = new Float32Array(12);
    P.forEach((p, pi) => { const bt = p.bt, inv = p.inv, ks = p.hip / J.hip[p.g], x0 = (pi % 6) * gb * 3;
      for (const k in use[pi]) { const c = use[pi][k]; for (let f = 0; f <= c.n; f++) { const o = (c.off + f % c.n) * (nb * 4 + 4);
        for (let q = 0; q < nb; q++) { const w = o + q * 4, x = A[w] / 32767, y = A[w + 1] / 32767, z = A[w + 2] / 32767, v = A[w + 3] / 32767, g = q * 12; let tx = bt[q][0], ty = bt[q][1], tz = bt[q][2];
          const a0 = 1 - 2 * (y * y + z * z), a1 = 2 * (x * y - z * v), a2 = 2 * (x * z + y * v), b0 = 2 * (x * y + z * v), b1 = 1 - 2 * (x * x + z * z), b2 = 2 * (y * z - x * v), c0 = 2 * (x * z - y * v), c1 = 2 * (y * z + x * v), c2 = 1 - 2 * (x * x + y * y);
          if (!q) { const r = o + nb * 4; tx = A[r] / 8000 * ks; ty = A[r + 1] / 8000 * ks; tz = A[r + 2] / 8000 * ks; G[0] = a0; G[1] = a1; G[2] = a2; G[3] = tx; G[4] = b0; G[5] = b1; G[6] = b2; G[7] = ty; G[8] = c0; G[9] = c1; G[10] = c2; G[11] = tz; continue; }
          const h = J.par[q] * 12; for (let r = 0; r < 12; r += 4) { const m0 = G[h + r], m1 = G[h + r + 1], m2 = G[h + r + 2]; G[g + r] = m0 * a0 + m1 * b0 + m2 * c0; G[g + r + 1] = m0 * a1 + m1 * b1 + m2 * c1; G[g + r + 2] = m0 * a2 + m1 * b2 + m2 * c2; G[g + r + 3] = m0 * tx + m1 * ty + m2 * tz + G[h + r + 3]; }
          const n = q * 12, t = ((c.y + f) * W + x0 + (q - 1) * 3) * 4; for (let r = 0; r < 12; r += 4) { const m0 = G[g + r], m1 = G[g + r + 1], m2 = G[g + r + 2]; O[0] = m0 * inv[n] + m1 * inv[n + 4] + m2 * inv[n + 8]; O[1] = m0 * inv[n + 1] + m1 * inv[n + 5] + m2 * inv[n + 9]; O[2] = m0 * inv[n + 2] + m1 * inv[n + 6] + m2 * inv[n + 10]; O[3] = m0 * inv[n + 3] + m1 * inv[n + 7] + m2 * inv[n + 11] + G[g + r + 3]; D[t + r] = hf(O[0]); D[t + r + 1] = hf(O[1]); D[t + r + 2] = hf(O[2]); D[t + r + 3] = hf(O[3]); } } } } });
    const tB = dt(D, W, THREE.RGBAFormat, THREE.HalfFloatType, 'RGBA16F'); tB.minFilter = tB.magFilter = THREE.LinearFilter;
    this.uT = { value: 0 }; this.uS = { value: new THREE.Vector4(0, 1, 0, 0.4) }; const tc = T3_TOPC.map(c => c ? new THREE.Color(c) : new THREE.Color(0)).map(c => new THREE.Vector3(c.r, c.g, c.b));
    const U = l => ({ tPv: { value: tV }, tPi: { value: tI }, tPb: { value: tB }, tPm: { value: T3Photo.tex(this.FILES[2], { srgb: 1, wrap: 0, an: 2 }) }, uPt: this.uT, uPq: { value: new THREE.Vector4(J.io[l], J.tri[l] * 3, W, hh) }, uPo: { value: P.map(p => p.o[l]) }, uPl: { value: P.map(p => p.tint || 1) }, uPc: { value: tc }, uGy: { value: 1 }, uPs: this.uS });
    const geo = l => { const g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.BufferAttribute(new Uint8Array(J.tri[l] * 12 + 24), 4, true)); g.boundingSphere = new THREE.Sphere(new THREE.Vector3(), 1e5); return g; };
    const g3 = [0, 1, 2].map(geo), mk = (l, sh) => {
      const u = U(l), m = new THREE.MeshLambertMaterial({ side: THREE.DoubleSide, transparent: true, forceSinglePass: true }), cap = l === 2 ? 600 : 160; m.defines = { T3_SH4: 1 }; if (!l) m.defines.T3_HAIR = 1; m.shadowSide = THREE.BackSide; m.customProgramCacheKey = () => 't3crowd' + (l ? 1 : 0);
      m.onBeforeCompile = s => { Object.assign(s.uniforms, u); s.vertexShader = T3_CROWD.head + 'varying vec4 vPc, vPx; varying vec3 vPu;\n' + s.vertexShader.replace('#include <beginnormal_vertex>', T3_CROWD.pos + T3_CROWD.col + T3_CROWD.blob + ' vec3 objectNormal = pN;').replace('#include <defaultnormal_vertex>', 'vec3 transformedNormal = normalMatrix * objectNormal;').replace('#include <begin_vertex>', 'vec3 transformed = pW;').replace('#include <project_vertex>', 'vec4 mvPosition = modelViewMatrix * vec4(transformed, 1.0); if (vPx.w > 0.5) mvPosition.xyz -= normalize(mvPosition.xyz) * 0.06; gl_Position = projectionMatrix * mvPosition;').replace('#include <worldpos_vertex>', '#ifdef USE_SHADOWMAP\n vec4 worldPosition = modelMatrix * vec4(transformed, 1.0);\n#endif');
        s.fragmentShader = 'uniform sampler2D tPm; uniform vec4 uPs; varying vec4 vPc, vPx; varying vec3 vPu;\n' + s.fragmentShader.replace('#include <map_fragment>', T3_CROWD.map).replace('#include <lights_fragment_begin>', '#include <lights_fragment_begin>\n' + T3_CROWD.lit).replace('#include <opaque_fragment>', ' if (vPx.w > 0.5) outgoingLight = vec3(0.0);\n#include <opaque_fragment>'); T3_SKIN(s); };
      const M = new THREE.InstancedMesh(g3[l], m, cap); M.frustumCulled = M.matrixAutoUpdate = false; M.count = 0; M.visible = false; M.receiveShadow = l < 2; M.renderOrder = -52; const q = { m: M, a: M.instanceMatrix.array, n: 0, cap, w: 0 };
      if (sh) { const d = new THREE.MeshDepthMaterial({ depthPacking: THREE.RGBADepthPacking }); d.customProgramCacheKey = () => 't3crowdd'; d.onBeforeCompile = s => { Object.assign(s.uniforms, u); s.vertexShader = T3_CROWD.head + s.vertexShader.replace('#include <begin_vertex>', T3_CROWD.pos + ' if (gl_VertexID >= int(uPq.y)) pW = instanceMatrix[3].xyz;\n vec3 transformed = pW;').replace('#include <project_vertex>', 'vec4 mvPosition = modelViewMatrix * vec4(transformed, 1.0); gl_Position = projectionMatrix * mvPosition;'); };
        M.customDepthMaterial = d; M.castShadow = true; M.onBeforeShadow = () => { M.count = q.n + q.w; }; M.onBeforeRender = () => { M.count = 0; }; q.shadow = true; }      // 그림자만 드리우는 것: 화면에는 그리지 않는다
      return q; };
    return this.M = { J, use, L: [mk(0), mk(1), mk(2), mk(2, true)], nP: P.length };
  },
  // 인스턴스 하나를 적는다. q 통, k 자리, 사람 m = { p, c 동작, r 초당 되풀이, t 빛깔 번호, ph 박자 }
  put(q, k, m, X, Y, Z, c, s, sy) { const a = q.a, w = k * 16; a[w] = c; a[w + 1] = m.c.y; a[w + 2] = -s; a[w + 3] = m.r; a[w + 4] = m.c.n; a[w + 5] = sy; a[w + 6] = m.mr || 0; a[w + 7] = m.t + Math.min(0.9995, m.ph); a[w + 8] = s; a[w + 9] = 0; a[w + 10] = c; a[w + 11] = m.p; a[w + 12] = X; a[w + 13] = Y; a[w + 14] = Z; a[w + 15] = 1; }
};

const T3_CROWD = {
  head: 'uniform highp usampler2D tPv, tPi;\nuniform highp sampler2D tPb;\nuniform float uPt, uGy;\nuniform vec4 uPq, uPs;\nuniform int uPo[12];\nuniform float uPl[12];\nuniform vec3 uPc[' + T3_TOPC.length + '];\n',
  // 꼭짓점 하나를 읽어 뼈로 움직인다: pW 자리(세계), pN 법선, pb.xy 그림 자리
  pos: ' int pp = int(instanceMatrix[2].w + 0.5), pi = int(uPq.x) + pp * int(uPq.y) + gl_VertexID, pv = int(texelFetch(tPi, ivec2(pi & 511, pi >> 9), 0).r) + uPo[pp]; ivec2 pt = ivec2((pv & 255) * 3, pv >> 8);\n' +
    ' uvec4 pa = texelFetch(tPv, pt, 0), pb = texelFetch(tPv, pt + ivec2(1, 0), 0), pc = texelFetch(tPv, pt + ivec2(2, 0), 0);\n' +
    ' vec4 pq = vec4((vec3(pa.xyz) / 65535.0 - vec3(0.5, 0.0, 0.5)) * 2.0, 1.0); vec3 pn = vec3(float(pa.w & 255u), float(pa.w >> 8), float(pb.z & 255u)) / 127.5 - 1.0;\n' +
    ' vec4 pk = vec4(float(pc.x & 255u), float(pc.x >> 8), float(pc.y & 255u), float(pc.y >> 8)) * 3.0 + float(pp % 6) * 66.0 + 0.5, pg = vec4(float(pc.z & 255u), float(pc.z >> 8), float(pc.w & 255u), float(pc.w >> 8)) / 255.0;\n' +
    ' float py = (instanceMatrix[0].y + 0.5 + fract(uPt * instanceMatrix[0].w + instanceMatrix[1].w) * instanceMatrix[1].x) / uPq.w; vec4 p0 = vec4(0.0), p1 = vec4(0.0), p2 = vec4(0.0);\n' +
    ' for (int k = 0; k < 4; k++) { float g = pg[k]; if (g <= 0.0) break; float x = pk[k]; p0 += g * textureLod(tPb, vec2(x / uPq.z, py), 0.0); p1 += g * textureLod(tPb, vec2((x + 1.0) / uPq.z, py), 0.0); p2 += g * textureLod(tPb, vec2((x + 2.0) / uPq.z, py), 0.0); }\n' +
    ' vec3 po = vec3(dot(p0, pq), dot(p1, pq), dot(p2, pq)), pN = vec3(dot(p0.xyz, pn), dot(p1.xyz, pn), dot(p2.xyz, pn)); float pm = 1.0 - 2.0 * instanceMatrix[1].z; po.x *= pm; pN.yz *= pm; pN = normalize(vec3(instanceMatrix[0].x * pN.x + instanceMatrix[2].x * pN.z, pN.y * instanceMatrix[1].y, instanceMatrix[0].z * pN.x + instanceMatrix[2].z * pN.z));\n' +
    ' vec3 pW = vec3(instanceMatrix[0].x * po.x + instanceMatrix[2].x * po.z, po.y * instanceMatrix[1].y, instanceMatrix[0].z * po.x + instanceMatrix[2].z * po.z) + instanceMatrix[3].xyz;\n',
  // 옷 빛깔과 발치의 그늘
  col: ' int pz = int(instanceMatrix[1].w); float pr = fract(instanceMatrix[1].w * 7.31 + float(pp) * 0.37); vPu = vec3(vec2(pb.xy) / 65535.0, mix(0.62, 1.0, smoothstep(0.0, 0.55, po.y)) * (0.86 + 0.20 * pr)); vPc = pz > 0 ? vec4(uPc[pz] / uPl[pp], float(pb.z >> 8) / 255.0) : vec4(0.0); vPx = vec4(0.0, 0.0, mix(0.66, 1.0, smoothstep(0.05, 1.45, po.y)), 0.0);\n',
  // 발밑 그늘: 사람마다 끝의 꼭짓점 6개는 땅에 깐 네모다(같은 그리기 호출). 해 그림자 지도가 없으면(uPs.z > 0) 해 반대쪽으로 길게 늘인다
  blob: ' if (gl_VertexID >= int(uPq.y)) { int bv = gl_VertexID - int(uPq.y), bc = bv < 3 ? bv : 5 - bv + (bv == 5 ? 3 : 0); vec2 bq = vec2(float(bc & 1), float(bc >> 1)) * 2.0 - 1.0; float bs = length(vec2(instanceMatrix[0].x, instanceMatrix[0].z)) * 0.60;\n' +
    '  vPx = vec4(bq, 1.0, 1.0); vPu = vec3(0.0); vPc = vec4(0.0); pN = vec3(0.0, 1.0, 0.0); pW = instanceMatrix[3].xyz + vec3(0.0, 0.035, 0.0) + bs * (vec3(-uPs.y, 0.0, uPs.x) * bq.x + vec3(uPs.x, 0.0, uPs.y) * (bq.y * (1.0 + uPs.z) + 0.22 + uPs.z * 0.9)); }\n',
  // 빛: 아래쪽과 아래를 보는 면은 하늘빛을 덜 받고(사람들 틈의 그늘), 해를 등진 윤곽에는 빛 테두리가 선다
  lit: '#if defined( RE_IndirectDiffuse )\n#if NUM_HEMI_LIGHTS > 0\n irradiance *= vPx.z * (0.80 + 0.20 * dot(normal, hemisphereLights[0].direction));\n#else\n irradiance *= vPx.z;\n#endif\n#endif\n' +
    '#if NUM_DIR_LIGHTS > 0\n { vec3 sl = directionalLights[0].direction; float fr = 1.0 - saturate(dot(normal, geometryViewDir)); reflectedLight.directDiffuse += directionalLights[0].color * (fr * fr * fr * saturate(dot(normal, sl) + 0.45) * saturate(0.5 - 0.7 * dot(sl, geometryViewDir)) * 0.55) * BRDF_Lambert(diffuseColor.rgb + 0.04); }\n#endif\n',
  map: ' { vec4 tx = texture2D(tPm, vPu.xy); if (vPx.w > 0.5) { float bd = 1.0 - min(1.0, length(vPx.xy)), ba = uPs.w * bd * bd * (3.0 - 2.0 * bd); if (ba < 0.006) discard; diffuseColor = vec4(0.0, 0.0, 0.0, ba); } else {\n#ifdef T3_HAIR\n if (tx.a < 0.42) discard;\n#endif\n vec3 dc = tx.rgb; dc = mix(dc, vPc.rgb * dot(dc, vec3(0.2126, 0.7152, 0.0722)), vPc.a * clamp(2.0 - 2.0 * tx.a, 0.0, 1.0)); diffuseColor.rgb = min(dc, vec3(0.86)) * vPu.z; } }\n'
};

Object.assign(T3, {
  // 자료가 다 와 있으면 새 사람들을 쓴다(buildProps 앞에서 부른다)
  manInit() {
    this.crowdOn = T3Crowd.ready() && !this.noCrowd; if (!this.crowdOn) { if (T3Crowd.M) for (const q of T3Crowd.M.L) { q.n = q.w = 0; q.m.visible = false; } return; }
    const M = T3Crowd.boot(); if (!M.on) { M.on = true; for (const q of M.L) this.scene.add(q.m); this.compiled = false; }
  },
  // 놓인 구경꾼마다 사람·동작·옷 빛깔을 정한다. 길을 보되 달려오는 쪽으로 조금 돌아선다
  manDress(list) {
    if (!this.crowdOn) return; const M = T3Crowd.M, n = list.length, r = rng(4177), last = [[], []];
    for (let i = 0; i < n; i++) { const A = list[i]; if (!A) continue; for (const e of A) { if (e.k !== 'fan') continue; const sd = e.lat > 0 ? 1 : 0, L = last[sd]; let p = 0; for (let t = 0; t < 12; t++) { p = Math.floor(r() * M.nP); if (r() < (M.J.p[p].run ? 0.75 : M.J.p[p].kid ? 0.3 : 0)) continue; if (!L.includes(p)) break; } L.push(p); if (L.length > 5) L.shift();
      const a = e.amp == null ? 0.6 : e.amp, x = r(), k = a > 0.62 ? (x < 0.46 ? 'cheer' : x < 0.86 ? 'clap' : x < 0.92 ? 'wave' : 'idle') : x < 0.26 ? 'cheer' : x < 0.70 ? 'clap' : 'idle', c = M.use[p][k], h = this.pc.hd[i], sg = sd ? 1 : -1, al = 0.10 + r() * 0.65, dx = -sg * Math.cos(h) * Math.cos(al) - Math.sin(h) * Math.sin(al), dz = -sg * Math.sin(h) * Math.cos(al) + Math.cos(h) * Math.sin(al);
      e.man = { p, c, r: (0.85 + r() * 0.3) / c.d, t: M.J.p[p].tint && r() < 0.62 ? 1 + Math.floor(r() * (T3_TOPC.length - 1)) : 0, ph: r(), mr: r() < 0.5 ? 1 : 0 }; const th = Math.atan2(dx, dz), sy = 0.91 + r() * 0.16, s = sy * (0.95 + r() * 0.11); e.mc = Math.cos(th) * s; e.ms = Math.sin(th) * s; e.sy = sy; } }
  },
  manBegin() { if (this.crowdOn) for (const q of T3Crowd.M.L) q.n = 0; },
  // fill() 이 구경꾼 하나마다 부른다. dj = 카메라 앞으로 몇 칸(2 m)
  manPut(e, X, Y, Z, dj, sh) {
    const L = T3Crowd.M.L, lo = this.q || this.mobile || this.lite; if (dj < -3) return; const l = this.q > 1 ? (dj < 10 ? 1 : 2) : dj < (lo ? 5 : 8) ? 0 : dj < (lo ? 13 : 20) ? 1 : 2, q = L[l]; if (q.n < q.cap - 10) T3Crowd.put(q, q.n++, e.man, X, Y, Z, e.mc, e.ms, e.sy);
    if (sh && L[3].n < L[3].cap - 10) T3Crowd.put(L[3], L[3].n++, e.man, X, Y, Z, e.mc, e.ms, e.sy);
  },
  manEnd() { if (!this.crowdOn) return; for (const q of T3Crowd.M.L) { q.w = 0; q.m.count = q.n; q.m.visible = q.n > 0; if (q.shadow) q.m.castShadow = q.n > 0; this.up(q.m.instanceMatrix, q.n); } },
  // 걷는 사람의 차림: 뛰는 사람은 운동복, 아이는 아이. 발이 미끄러지지 않게 걸음을 보폭에 맞춘다
  manWalker(w, jog, kid) {
    if (!this.crowdOn) return; const M = T3Crowd.M, L = M.J.p.map((p, i) => i).filter(i => !!M.J.p[i].run === !!jog && !!M.J.p[i].kid === !!kid), used = this.lv.walk.filter(o => o.on && o !== w && o.man).map(o => o.man.p); let p = L[Math.floor(Math.random() * L.length)]; for (let t = 0; t < 6 && used.includes(p); t++) p = L[Math.floor(Math.random() * L.length)];
    const e = M.J.p[p], c = M.use[p].go, sc = 0.95 + Math.random() * 0.1; w.man = { p, c, r: 0, t: e.tint && Math.random() < 0.6 ? 1 + Math.floor(Math.random() * (T3_TOPC.length - 1)) : 0, ph: 0 }; w.sc = sc; w.rate = 6.2831853 * w.sp / (c.st * sc * e.hip / M.J.hip[e.g]);
  },
  manWalk(w, X, Y, Z, th, d) { const L = T3Crowd.M.L, lo = this.q || this.mobile || this.lite, q = L[d < (lo ? 10 : 16) && this.q < 2 ? 0 : d < 60 ? 1 : 2], c = -Math.cos(th) * w.sc, s = -Math.sin(th) * w.sc; w.man.ph = (w.ph / 6.2831853) % 1; T3Crowd.put(q, q.n + q.w++, w.man, X, Y, Z, c, s, w.sc); if (d < 34 && this.rd.shadowMap.enabled) T3Crowd.put(L[3], L[3].n + L[3].w++, w.man, X, Y, Z, c, s, w.sc); },
  // 발밑 그늘이 뻗는 쪽과 진하기. 해 그림자 지도가 있으면 발치에 둥글게만, 없으면(가장 낮은 단계) 그림자 삼아 길게
  manSun() {
    const v = T3Crowd.uS.value, S = this.sun, dx = S.position.x - S.target.position.x, dy = S.position.y - S.target.position.y, dz = S.position.z - S.target.position.z, h = Math.hypot(dx, dz) || 1, sh = this.rd.shadowMap.enabled && !this.P.night;
    v.x = -dx / h; v.y = -dz / h; v.z = sh || this.P.night ? 0 : Math.min(1.5, 0.55 * h / Math.max(0.2, dy)); v.w = this.P.night ? 0.34 : sh ? 0.40 : 0.30 + 0.25 * (this.layA || 0.4);
  },
  manTick(first) {      // 프레임마다: 걷는 사람은 통의 끝자락에만 다시 적는다
    if (!this.crowdOn) return; const L = T3Crowd.M.L; if (first) { T3Crowd.uT.value = this.time; this.manSun(); for (const q of L) q.w0 = q.w, q.w = 0; return; }
    for (const q of L) { if (!q.w && !q.w0) continue; q.m.count = q.n + q.w; q.m.visible = q.n + q.w > 0; if (q.shadow) q.m.castShadow = q.m.visible; if (q.w) { const A = q.m.instanceMatrix; A.addUpdateRange(q.n * 16, q.w * 16); A.needsUpdate = true; } }
  }
});
