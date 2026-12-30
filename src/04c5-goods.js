/* ===== 길가의 물건: 차·오토바이·동물·시설물·배 (T3Goods, T3 에 덧붙인다) =====
   내려받은 실물 같은 모델을 tools/goods.py 가 묶은 자료로 그린다. 묶음 하나 = assets/goods/<묶음>.json(모양 목록) + .bin(꼭짓점) + .webp(그림 한 장): cars 차 · street 시설물 · cow · horse · sheep · heron 동물 · boats 배.
   T3Rocks 처럼 모델 묶음(T3.libs)의 하나다: buildProps 가 예전 이름(car …)을 swap() 이 돌려주는 새 이름(carP …)으로 바꾸고, 자료를 못 받은 묶음은 예전 모델(T3Life·T3Props)로 그린다.
   꼭짓점: 자리, 법선, 그림 자리, aC = (색의 제곱근 | 쇠붙이 정도), aM = (거칠기, 갈래, 바퀴 번호, 그늘). 갈래 0 보통 · 1 등불 · 2 유리 · 3 버스 안 불빛·광고판 · 4 전광판·자판기 · 5 햇빛이 비치는 천 · 6 안쪽에 불이 켜진 몸판(밤 버스) */
// 차의 칠: [반사율(선형) 셋, 거칠기, 쇠붙이 정도]
const T3_PT = { white: [.76, .77, .78, .10, 0], pearl: [.62, .61, .58, .12, .1], black: [.010, .010, .012, .06, 0], silver: [.44, .45, .46, .18, .55], grey: [.085, .09, .096, .13, .40], red: [.33, .012, .010, .08, 0], navy: [.012, .024, .066, .08, .2], porter: [.030, .095, .235, .14, 0], sky: [.16, .30, .42, .14, .25], bblue: [.022, .11, .36, .12, 0], bgreen: [.030, .22, .07, .12, 0], lime: [.30, .52, .07, .12, 0], vred: [.42, .035, .03, .3, 0], bay: [.31, .125, .050, .42, 0], chest: [.47, .19, .068, .42, 0], greyh: [.87, .85, .81, .5, 0], hair: [.045, .040, .037, .45, 0], chestm: [.62, .30, .12, .45, 0], greym: [1, .99, .95, .5, 0], swr: [.42, .022, .035, .12, 0] };
// 새 이름 → [묶음, 변형마다 [모양, 칠 1·2·3, 켤 조각(비트)], (info 를 담아 두는 자리), 크기]
const T3_GD = {
  carP: ['cars', [['sedan', 'white'], ['suv', 'grey'], ['sedan', 'black'], ['van', 'white'], ['hatch', 'red'], ['suv', 'white'], ['sedan', 'silver'], ['hatch', 'sky']]],
  truckP: ['cars', [['labo', 'porter'], ['box', 'white'], ['labo', 'white'], ['box', 'porter']]],
  busP: ['cars', [['bus', 'bblue', 'white', 'white', 11], ['coach', 'white'], ['bus', 'bblue', 'white', 'white', 13], ['bus', 'bgreen', 'lime', 'white', 13]]],
  motorbikeP: ['cars', [['moto', '', '', '', 31], ['moto', '', '', '', 7]]],
  lampP: ['street', [['lamp']]], lampNP: ['street', [['lampN']]], guardP: ['street', [['guard'], ['guardR']]], fenceP: ['street', [['fence'], ['fence2']]], postP: ['street', [['post'], ['postK']]], benchP: ['street', [['bench']]], coneP: ['street', [['cone']]], picnicP: ['street', [['picnic0'], ['picnic1'], ['picnic2'], ['picnic3']]], tentP: ['street', [['tent0'], ['tent1'], ['tent2']]], haybaleP: ['street', [['hay0'], ['hay1'], ['hay2']]],
  busstopP: ['street', [['stop']]], vendingP: ['street', [['vend', 'white'], ['vend', 'vred'], ['vend', 'bblue']]], mailboxP: ['street', [['mail']]], barrierP: ['street', [['bar']]], bannerP: ['street', [['flag0'], ['flag1'], ['flag2'], ['flag3']]], stageP: ['street', [['stage']]], bikerackP: ['street', [['rack']]],
  cowP: ['cow', [['han'], ['han2'], ['hol'], ['hol2']]], horseP: ['horse', [['horse', 'bay', 'hair'], ['horse2', 'chest', 'chestm'], ['horse', 'greyh', 'greym'], ['horse2', 'bay', 'hair']]], sheepP: ['sheep', [['sheep'], ['sheep2']]], heronP: ['heron', [['gr1'], ['wh2'], ['wh1'], ['gr2']]],
  boatP: ['boats', [['trawl'], ['skiff']], null, [2.9, 4.3, 9.6]], sailboatP: ['boats', [['yacht'], ['opti']], null, [2.4, 6.6, 7]], duckboatP: ['boats', [['swan', 'swr'], ['swan', 'bblue']], null, [1.7, 2.3, 3.8]]
};
const T3Goods = {
  S: {}, G: new Map(), M: {},
  FILES: s => ['goods/' + s + '.json', 'goods/' + s + '.bin', 'goods/' + s + '.webp'],
  // 이 코스에 필요한 묶음: 차와 시설물은 늘, 가축은 그 풍경의 것, 왜가리는 강과 호수에서만
  sets(def) { const w = def.t3 && def.t3.water || (T3_TH[def.theme] || {}).water, a = w && w.both ? '' : { hills: 'cow', coast: 'horse', alpine: 'sheep' }[def.theme]; return ['cars', 'street', ...(a ? [a] : []), ...(w ? ['boats'] : []), ...(w && w.to < 1e6 ? ['heron'] : [])]; },
  list(def) { return typeof T3Photo === 'undefined' ? [] : this.sets(def).flatMap(s => this.FILES(s)); },
  set(s) { if (this.S[s]) return this.S[s]; if (typeof T3Photo === 'undefined' || !T3Man.ready() || !this.FILES(s).every(n => T3Photo.has(n))) return null; return this.S[s] = T3Photo.im('goods/' + s + '.json'); },
  // 예전 이름 → 새 이름(없으면 빈 글)
  swap(k) { const n = /^barrier/.test(k) ? 'barrierP' : k + 'P', D = T3_GD[n]; return D && this.set(D[0]) ? n : ''; },
  // 새로 놓은 사물 e: 먼 것도 제 모양으로, 자세한 모형은 가까이서만
  place(e, k, h, i, om) {
    e.far1 = 1; e.near = T3_GDN[k] || 30; const j = i >> 1; if (/^(cow|horse|sheep)P/.test(k)) { const g = T3.rt.t3.graz || (T3.rt.t3.graz = {}); for (let d = -2; d < 2; d++) g[((i >> 3) + d) * 2 + (om > 0 ? 1 : 0)] = 1; }
    if (k === 'bikerackP') { const a = T3.pc.hd[i], s = om > 0 ? .8 : -.8; e.x += Math.cos(a) * s; e.z += Math.sin(a) * s; e.lat += s; }      // 앞바퀴가 방호벽을 뚫지 않게 뒤로
    if (!/^(boat|sailboat|duckboat|lamp|lampN|post|cone|heron|guard|fence|barrier|banner)P$/.test(k)) { const c = v => clamp(v, -.32, .32), L = c((T3.hAt(i, om + 1) - T3.hAt(i, om - 1)) / 2), n = T3.pc.n, F = c((T3.hAt((i + 1) % n, om) - T3.hAt((i + n - 1) % n, om)) / (2 * SEG)), a = T3.pc.hd[i], q = Math.cos(a), s = Math.sin(a); e.gx = L * q + F * s; e.gz = L * s - F * q; }      // 땅의 기울기: 비탈에 세운 차가 한쪽 바퀴로 떠 있지 않게
    if (k === 'stageP') e.yaw = om > 0 ? .5 : -.5;      // 시상대는 달려오는 쪽으로 조금 튼다
    if (k === 'guardP') e.v = j % 4 ? 0 : 1; else if (k === 'fenceP') e.v = j & 1; else if (k === 'postP') e.v = T3.P.night ? 1 : 0;      // 가드레일은 16 m 마다 반사판, 도심에는 주황 유도봉
    else if (k === 'cowP') e.v = (g3hash(i >> 8, 7) < .6 ? 0 : 2) + (g3hash(i, 5) < .62 ? 1 : 0); else if (k === 'horseP') e.v = (i >> 8 & 1) * 2 + (g3hash(i, 5) < .6 ? 1 : 0); else if (k === 'sheepP') e.v = g3hash(i, 5) < .6 ? 1 : 0; else if (k === 'boatP') e.v = this.vr(k, e.v);      // 한 무리는 한 가지 소(한우 · 젖소)와 두 가지 말. 셋에 둘은 풀을 뜯는다
  },
  // 가축의 자세한 모형을 쓰는 거리(칸): 길에서 떨어진 만큼 짧게 잡아 실제로 38 m 안에 있을 때만
  herd(k, om) { return this.swap(k) ? (Math.abs(om) < 37 ? Math.max(4, Math.round(Math.sqrt(1444 - om * om) / SEG)) : -9) : 28; },
  // 풀을 뜯는 자리(16 m 칸, 길 한쪽): 가축 둘레의 키 큰 풀은 드물고 짧다. 안 그러면 무리가 풀에 가려 안 보인다
  graze(i, side) { const g = T3.rt.t3.graz; return !!g && !!g[(i >> 3) * 2 + (side > 0 ? 1 : 0)]; },
  // 강과 호수에는 고깃배가 없다: 낚싯배만
  vr(k, v) { const w = T3.P.water; return k === 'boatP' && w && w.to < 1e6 ? 1 : v; },
  base(k) { k = k === 'barrierP' ? 'barrierR' : k.slice(0, -1); return T3Life.info(k) || T3Props.info(k) || {}; },
  info(k) { const D = T3_GD[k]; return D && this.set(D[0]) ? D[2] || (D[2] = Object.assign({}, this.base(k), { variants: D[1].length, lods: 2, shadow: true }, D[3] ? { size: D[3] } : null)) : null; },
  // 달리는 차의 치수(반폭·길이·등의 자리·바퀴): 모양마다 다르다
  dim(k, v) { const D = T3_GD[k], q = D && D[1][v % D[1].length], m = q && this.S[D[0]].m[q[0]]; return m && (m.D || (m.D = { hw: m.hw, len: m.len, ly: m.ly || .7, lx: m.lx || .6, lane: m.hw > 1.1 ? 2.0 : 1.72, wr: m.wr, ax: m.ax })); },
  // 묶음 파일의 꼭짓점(칠하기 전): 모양 하나를 여러 변형이 함께 쓴다
  raw(s, n, l) {
    const key = s + '|' + n + '|' + l; let R = this.G.get(key); if (R) return R; const e = this.S[s].g[n][l], b = T3Photo.im('goods/' + s + '.bin'), pad = o => o + 3 & ~3; let o = e.o; const q = new Int16Array(b, o, e.n * 3), P = new Float32Array(e.n * 3), k = e.q / 32767; for (let i = 0; i < P.length; i++) P[i] = q[i] * k; o = pad(o + e.n * 6);
    const N = new Int8Array(b, o, e.n * 3), N4 = new Int8Array(e.n * 4); for (let i = 0; i < e.n; i++) { N4[i * 4] = N[i * 3]; N4[i * 4 + 1] = N[i * 3 + 1]; N4[i * 4 + 2] = N[i * 3 + 2]; } o = pad(o + e.n * 3); const U = new Uint16Array(b, o, e.n * 2); o += e.n * 4; const C = new Uint8Array(b, o, e.n * 4); o += e.n * 4; const M = new Uint8Array(b.slice(o, o + e.n * 4)); o += e.n * 4; const I = new Uint16Array(b, o, e.t * 3), W = new Uint8Array(e.n); for (let i = 0; i < e.n; i++) { W[i] = M[i * 4 + 2] & 15; M[i * 4 + 2] >>= 4; }
    const at = (a, c, z) => new THREE.BufferAttribute(a, c, z); R = { e, p: at(P, 3), n: at(N4, 4, true), u: at(U, 2, true), m: at(M, 4), C, M, I, W }; this.G.set(key, R); return R;
  },
  geo(k, v, lod) {
    const D = T3_GD[k], q = D[1][v % D[1].length], l = lod ? 1 : 0, key = k + '|' + v % D[1].length + '|' + l; let g = this.G.get(key); if (g) return g; const R = this.raw(D[0], q[0], l), C = new Uint8Array(R.C), lit = k === 'busP' && q[4] & 4, on = lit && l ? q[4] & ~4 | 2 : q[4] || 1; let M = R.m, own = 0;
    for (let i = 0; i < R.W.length; i++) { const w = R.W[i], t = w && T3_PT[q[w]]; if (!t) continue; if (!own) { own = 1; M = new THREE.BufferAttribute(new Uint8Array(R.M), 4); } for (let c = 0; c < 3; c++) C[i * 4 + c] = Math.round(C[i * 4 + c] * Math.sqrt(t[c])); C[i * 4 + 3] = Math.round(t[4] * 255); M.array[i * 4] = Math.round(t[3] * 255); }
    if (lit) { if (!own) M = new THREE.BufferAttribute(new Uint8Array(R.M), 4); const m = M.array; for (let i = 0; i < R.W.length; i++) { const o = i * 4; if (!l) { if (!m[o + 1]) m[o + 1] = 6; } else if (m[o + 1] === 2) { m[o + 1] = 3; C[o] = C[o + 1] = 236; C[o + 2] = 226; m[o + 3] = 48 + 112 * clamp((R.p.getY(i) - 1) / 1.5, 0, 1); } } }      // 불 켜진 밤 버스: 가까이서는 안이 들여다보이고, 멀리서는 창이 빛난다
    g = new THREE.BufferGeometry(); g.setAttribute('position', R.p); g.setAttribute('normal', R.n); g.setAttribute('uv', R.u); g.setAttribute('aC', new THREE.BufferAttribute(C, 4, true)); g.setAttribute('aM', M);
    let I = R.I; if (R.e.s) { const A = []; let o = 0; R.e.s.forEach((c, i) => { if (on >> i & 1) A.push(...I.subarray(o, o + c * 3)); o += c * 3; }); I = new Uint16Array(A); } g.setIndex(new THREE.BufferAttribute(I, 1));
    const B = new THREE.Box3(), p = R.p.array, t = new THREE.Vector3(); for (const i of I) B.expandByPoint(t.set(p[i * 3], p[i * 3 + 1], p[i * 3 + 2])); g.boundingBox = B; g.boundingSphere = B.getBoundingSphere(new THREE.Sphere()); this.G.set(key, g); return g;
  },
  tex(s) { return T3Photo.tex('goods/' + s + '.webp', { srgb: 1, wrap: 0, an: T3.mobile || T3.lite ? 2 : 8 }); },
  // 차의 재질. U: { uSpin, uAx } 를 주면 바퀴가 도는 것(달리는 차 하나). L: 등을 켠 정도(uGl = 등불, 버스 안, 전광판)
  car(L, U, set = 'cars') {
    const m = new THREE.MeshStandardMaterial({ map: this.tex(set), roughness: 1, metalness: 0, side: THREE.DoubleSide, shadowSide: THREE.FrontSide }); if (U) m.defines = Object.assign({}, m.defines, { GD_SPIN: 1 });
    m.onBeforeCompile = s => { Object.assign(s.uniforms, T3_GE, { uGl: L, uGb: { value: set === 'cars' ? 0 : 1 } }, U || {});
      s.vertexShader = T3_GV.head + s.vertexShader.replace('#include <beginnormal_vertex>', T3_GV.nor).replace('#include <begin_vertex>', T3_GV.pos);
      s.fragmentShader = T3_GF.head + s.fragmentShader.replace('#include <map_fragment>', T3_GF.map).replace('#include <roughnessmap_fragment>', ' float roughnessFactor = gR;').replace('#include <metalnessmap_fragment>', ' float metalnessFactor = gT;').replace('#include <emissivemap_fragment>', T3_GF.lit).replace('#include <lights_fragment_maps>', T3_GF.env).replace('#include <aomap_fragment>', T3_GF.ao); };
    m.customProgramCacheKey = () => 'gdcar' + (U ? 's' : ''); return m;
  },
  // 묶음마다 재질 하나(차는 종류마다: 등을 켠 정도가 다르다). 셰이더는 모두 하나다
  mat(k) { const s = T3_GD[k][0], c = s === 'cars', q = c ? k : s; return this.M[q] || (this.M[q] = this.car(!c ? T3_GL.st : k === 'busP' ? T3_GL.bus : T3_GL.park, null, s)); }
};
// 자세한 모형을 쓰는 거리(칸 = 2 m)
const T3_GDN = { boatP: 45, sailboatP: 45, duckboatP: 38, carP: 26, truckP: 28, busP: 40, motorbikeP: 20, lampP: 15, lampNP: 15, guardP: 11, fenceP: 11, postP: 12, barrierP: 9, bannerP: 14, stageP: 20, benchP: 12, coneP: 12, heronP: 22, picnicP: 16, tentP: 26, busstopP: 24, mailboxP: 18, bikerackP: 14 };
// 등을 켠 정도: 세워 둔 차(꺼짐), 버스, 달리는 차, 달리는 버스, 시설물(가로등, 광고판, 자판기). T3.goodsLit 이 코스마다 정한다. 넷째 = 불 켜진 버스의 벽과 천장(몸판의 안쪽 면)
const T3_GL = { park: { value: null }, bus: { value: null }, go: { value: null }, gob: { value: null }, st: { value: null } };
// 겉면에 비치는 풍경: 라이더의 것(T3Man.env)과 같은 그림. 밤 도심에서는 가게 불빛과 가로등이 비친다
const T3_GE = { tEnv: { value: null }, uEaz: { value: 0 } };
const T3_GV = {
  head: 'attribute vec4 aC, aM;\n#ifdef GD_SPIN\n uniform float uSpin; uniform vec4 uAx;\n#endif\nvarying vec4 vGc; varying vec3 vGm;\n',
  nor: ' vec3 objectNormal = normal; vGc = vec4(aC.rgb * aC.rgb, aC.a); vGm = vec3(aM.x / 255.0, aM.y, aM.w / 255.0);\n#ifdef GD_SPIN\n float gdc = cos(uSpin), gds = sin(uSpin); if (aM.z > 0.5) objectNormal.yz = vec2(objectNormal.y * gdc - objectNormal.z * gds, objectNormal.y * gds + objectNormal.z * gdc);\n#endif\n',
  pos: ' vec3 transformed = position;\n#ifdef GD_SPIN\n if (aM.z > 0.5) { vec2 a = aM.z > 1.5 ? uAx.zw : uAx.xy, d = transformed.yz - a; transformed.yz = a + vec2(d.x * gdc - d.y * gds, d.x * gds + d.y * gdc); }\n#endif\n'
};
// 그림의 투명도 = 사진 속의 창유리(0 = 유리). 겉면에는 라이더의 자전거처럼 하늘과 땅이 비친다. 차의 뒷면은 새까맣게(uGb 0): 판과 판 사이의 가는 틈으로 바깥이 비치지 않고 문틈처럼 보인다
const T3_GF = {
  head: 'uniform sampler2D tEnv; uniform float uEaz; uniform vec4 uGl; uniform float uGb; varying vec4 vGc; varying vec3 vGm; float gK, gR, gT;\nvec3 envR( vec3 d, float r ) { return textureLod( tEnv, vec2( atan( d.x, - d.z ) * 0.15915494 + 0.5 - uEaz, acos( clamp( d.y, - 1.0, 1.0 ) ) * 0.31830989 ), clamp( 6.3 + 2.0 * log2( max( r, 0.05 ) ), 0.0, 6.0 ) ).rgb; }\n',
  map: ' { vec4 t = texture2D( map, vMapUv ); gK = floor( vGm.y + 0.5 ); diffuseColor.rgb = vGc.rgb * t.rgb; gR = mix( 0.04, vGm.x, t.a ); gT = vGc.a * t.a; if ( ! gl_FrontFacing && uGb < 0.5 ) { diffuseColor.rgb = vec3( 0.0 ); gR = 1.0; gT = 0.0; } }\n',
  lit: ' if ( gK > 5.5 ) { if ( ! gl_FrontFacing ) totalEmissiveRadiance += vec3( 0.84, 0.85, 0.78 ) * uGl.w * ( 0.25 + 0.75 * vGm.z ); } else if ( gK > 4.5 ) {\n#if NUM_DIR_LIGHTS > 0\n totalEmissiveRadiance += diffuseColor.rgb * directionalLights[ 0 ].color * max( 0.0, - dot( normal, directionalLights[ 0 ].direction ) ) * 0.13;\n#endif\n } else if ( gK > 0.5 ) totalEmissiveRadiance += diffuseColor.rgb * ( gK < 1.5 ? uGl.x : gK < 2.5 ? 0.0 : gK < 3.5 ? uGl.y * vGm.z : uGl.z );\n',
  env: '#include <lights_fragment_maps>\n if ( gl_FrontFacing || uGb > 0.5 ) radiance += envR( inverseTransformDirection( reflect( - geometryViewDir, geometryNormal ), viewMatrix ), material.roughness );\n',
  ao: ' reflectedLight.indirectDiffuse *= vGm.z; reflectedLight.indirectSpecular *= smoothstep( 0.1, 0.8, vGm.z ); reflectedLight.directSpecular = min( reflectedLight.directSpecular, vec3( 4.0 ) );\n'
};

Object.assign(T3, {
  // 코스의 빛이 정해진 뒤: 등을 켠 정도. (등불, 버스 안, 전광판)
  goodsLit() {
    const n = !!this.P.night, E = T3Man.env; if (!E.tEnv.value) return; T3_GE.uEaz.value = E.uEaz.value; T3_GE.tEnv.value = E.tEnv.value;
    const l = n || this.tod === 'rain' || this.tod === 'fog', V = (o, a, b, c, d = 0) => (o.value || (o.value = new THREE.Vector4())).set(a, b, c, d); V(T3_GL.park, 0, 0, .5); V(T3_GL.bus, n ? 1.2 : 0, n ? 1.5 : .62, n ? 1.6 : 1.3, n ? .42 : 0); V(T3_GL.go, n ? 4.5 : l ? 3.5 : .25, .62, n ? 1.6 : 1.3); V(T3_GL.gob, n ? 6 : l ? 4 : .25, n ? 1.5 : .62, n ? 1.6 : 1.3, n ? .42 : 0); V(T3_GL.st, n ? 4 : 0, n ? .62 : .2, n ? 1.5 : .3);
  },
  // 달리는 차·오토바이의 도형(가까이·멀리)과 굴대 자리를 건다. 재질의 uAx 는 차마다 하나
  goodsCar(c, k, v) { const G = c.geos = [0, 1].map(l => T3Goods.geo(k, v, l)), D = T3Goods.dim(k, v); c.ax.value.fromArray(D.ax); c.gl.value = (k === 'busP' ? T3_GL.gob : T3_GL.go).value; return G[0]; },
  goodsSpin(c) { c.ax = { value: new THREE.Vector4() }; c.gl = { value: T3_GL.go.value }; return T3Goods.car(c.gl, { uSpin: c.spin, uAx: c.ax }); }
});
