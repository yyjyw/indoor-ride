/* ===== 사진 같은 라이더 (T3Man, T3 에 덧붙인다) =====
   실제 사람의 비율로 빚은 선수·헬멧·로드 자전거 모델(assets/people, tools/rider.py 가 만든다)을 뼈 32개로 움직인다. 자세는 매 장 계산하고(발은 페달에, 손은 핸들에 붙인다) 꼭짓점은 셰이더가 옮긴다.
   모양 세 단계(가까이·중간·멀리)와 그림 두 장(살결·천의 색 배율, 주름의 요철과 그늘)을 모든 라이더가 함께 쓰고, 저마다 다른 것은 색과 저지 그림(T3Kit)뿐이다.
   T3Rider 와 같은 단추를 갖는다: make() → { group, update(자세), setColors, setMap, setOpt }. 좌표: 두 바퀴가 땅에 닿는 가운데가 원점, 앞 −Z, 위 +Y, 오른쪽 +X. 자료를 못 받았으면 예전 모델로 그린다 */
const T3Man = (() => {
  const FILES = ['people/rider.json', 'people/rider.bin', 'people/rider_c.webp', 'people/rider_n.webp'], D2R = Math.PI / 180, NB = 32, NP = 35;
  // 뼈 번호(+0 오른쪽, +1 왼쪽)
  const FR = 0, ST = 1, WF = 2, WR = 3, CK = 4, PD = 5, FT = 7, SN = 9, TG = 11, PV = 13, KN = 14, HP = 16, TO = 18, SP = 19, NK = 20, HD = 21, UA = 22, FA = 24, EB = 26, SH = 28, HA = 30;
  // 부위마다의 [거칠기, 갈래]. 갈래: 0 보통, 1 살, 2 천, 3 쇠, 4 거울 렌즈, 5 빛나는 것
  // 0 저지 1 소매 2 반바지 3 얼굴 4 아래팔 5 장갑 6 손가락 7 다리 | 8 양말 9 신발 10 밑창 11 신발 끈 12 머리카락 13 헬멧 끈 14 헬멧 15 안쪽 스펀지 | 16 렌즈 17 안경테 18 프레임 19 포인트 20 검은 카본 21 바테이프 22 안장 23 타이어 | 24 림 25 은색 쇠 26 물통 27 앞등 28 뒷등 29 체인 30 살·허브 31 페달 32 속도계 33 안장 가방 34 묶은 머리
  const MT = [[.62, 2], [.62, 2], [.46, 2], [.50, 1], [.47, 1], [.74, 2], [.52, 1], [.43, 1], [.86, 2], [.30, 0], [.62, 0], [.5, 0], [.5, 0], [.7, 0], [.19, 0], [.92, 0], [.07, 4], [.28, 0], [.13, 0], [.13, 0], [.32, 0], [.68, 0], [.5, 0], [.74, 2], [.24, 0], [.27, 3], [.4, 0], [.15, 5], [.2, 5], [.42, 3], [.36, 3], [.45, 0], [.1, 0], [.72, 2], [.55, 0]];
  const HIPF = 0.268, HIPY = 1.045, HIPX = 0.091, RAX = [-0.4866, 0.3419], FAX = [0.4863, 0.3418], BB = [-0.0924, 0.2722], CR = 0.1697, TH0 = -Math.atan2(0.139, 0.3795), FOOTX = 0.128, STANDX = 0.29, STANDF = 0.085, SOLE = -0.0105, PITB = 6.6 * D2R, ARMMAX = 0.975;
  let S = null;      // 한 번만 준비하는 것들(관절·도형·계산용 벡터)

  const im = n => typeof T3Photo !== 'undefined' && T3Photo.im(n);
  const ready = () => FILES.every(n => typeof T3Photo !== 'undefined' && T3Photo.has(n));

  function boot() {
    if (S) return S; const J = im(FILES[0]).joints, V = (x, y, z) => new THREE.Vector3(x, y, z), mir = a => [V(a[0], a[1], a[2]), V(-a[0], a[1], a[2])], one = a => V(a[0], a[1], a[2]);
    S = { geo: [], hip: mir(J.hip), knee: mir(J.knee), ank: mir(J.ank), ped: mir(J.ped), waist: one(J.waist), neck: one(J.neck), head: one(J.head), sh: mir(J.sh), elb: [one(J.elbR), one(J.elbL)], wr: [one(J.wrR), one(J.wrL)], hc: V(0, HIPY, HIPF), O: V(0, 0.843, -0.2815), AX: V(0, 0.954, 0.301).normalize(), Z: V(0, 0, 0), RA: V(0, RAX[1], -RAX[0]), FAx: V(0, FAX[1], -FAX[0]), BB: V(0, BB[1], -BB[0]),
      pc: [0, 1].map(k => { const g = k ? -1 : 1; return V(g * 0.118, BB[1] - g * CR * Math.sin(TH0), -(BB[0] + g * CR * Math.cos(TH0))); }), grip: [V(0.225, 0.93, -0.51), V(-0.225, 0.93, -0.51)], hood: [V(0.206, 0.903, -0.468), V(-0.206, 0.903, -0.468)], drop: [V(0.208, 0.79, -0.462), V(-0.208, 0.79, -0.462)], top: [V(0.128, 0.888, -0.392), V(-0.128, 0.888, -0.392)] };
    S.lth = S.hip[0].distanceTo(S.knee[0]); S.lsh = S.knee[0].distanceTo(S.ank[0]); S.lua = [0, 1].map(k => S.sh[k].distanceTo(S.elb[k])); S.lfa = [0, 1].map(k => S.elb[k].distanceTo(S.wr[k]));
    const fr = (a, b) => frame(new THREE.Quaternion(), a, b).invert(); S.bT = [0, 1].map(k => fr(S.hip[k], S.knee[k])); S.bS = [0, 1].map(k => fr(S.knee[k], S.ank[k])); S.bU = [0, 1].map(k => fr(S.sh[k], S.elb[k])); S.bF = [0, 1].map(k => fr(S.elb[k], S.wr[k]));
    S.fd = [0, 1].map(k => S.wr[k].clone().sub(S.elb[k]).normalize());
    return S;
  }
  // 마디의 방향틀: 세로축 = 아래 관절에서 위 관절로, 가로축은 되도록 좌우 그대로
  const bx = {}; function frame(q, a, b) { const x = bx.x || (bx.x = new THREE.Vector3()), y = bx.y || (bx.y = new THREE.Vector3()), z = bx.z || (bx.z = new THREE.Vector3()), m = bx.m || (bx.m = new THREE.Matrix4()); y.subVectors(a, b).normalize(); x.set(1, 0, 0).addScaledVector(y, -y.x).normalize(); z.crossVectors(x, y); return q.setFromRotationMatrix(m.makeBasis(x, y, z)); }

  // 모양 한 단계: 묶음 파일에서 그대로 읽는다(꼭짓점 하나 32바이트)
  function geo(L) {
    boot(); if (S.geo[L]) return S.geo[L]; const q = im(FILES[0]).lod[L], b = im(FILES[1]), g = new THREE.BufferGeometry(); let o = q.o;
    const at = (T, c, nm, nz) => { const a = new T(b, o, q.n * c); o += a.byteLength; g.setAttribute(nm, new THREE.BufferAttribute(a, c, nz)); return a; };
    at(Int16Array, 4, 'position', true); at(Int8Array, 4, 'normal', true); at(Uint16Array, 2, 'uv', true); at(Uint16Array, 2, 'aK', true); at(Uint8Array, 4, 'aBi', false); at(Uint8Array, 4, 'aBw', true); const P = at(Uint8Array, 4, 'aPt', false);
    for (let i = 0; i < P.length; i += 4) { const m = MT[P[i]] || MT[0]; P[i + 2] = Math.round(m[0] * 255); P[i + 3] = m[1]; }
    g.setIndex(new THREE.BufferAttribute(new (q.n < 65536 ? Uint16Array : Uint32Array)(b, o, q.t * 3), 1)); g.boundingSphere = new THREE.Sphere(new THREE.Vector3(0, 0.95, 0), 1.5); g.boundingBox = new THREE.Box3(new THREE.Vector3(-1, -0.1, -1.4), new THREE.Vector3(1, 2.4, 1.2)); return S.geo[L] = g;
  }

  const VS = {
    head: 'attribute vec4 aBi, aBw, aPt;\nattribute vec2 aK;\nuniform vec4 uB[ ' + NB * 3 + ' ];\nuniform vec3 uPc[ ' + NP + ' ];\nuniform float uOpt;\nvarying vec2 vKu;\nvarying vec3 vPc;\nvarying vec4 vMt;\nvec4 bR0, bR1, bR2;\n' +
      'void sk() { ivec4 b = ivec4( aBi + 0.5 ) * 3; bR0 = uB[ b.x ] * aBw.x + uB[ b.y ] * aBw.y + uB[ b.z ] * aBw.z + uB[ b.w ] * aBw.w; bR1 = uB[ b.x + 1 ] * aBw.x + uB[ b.y + 1 ] * aBw.y + uB[ b.z + 1 ] * aBw.z + uB[ b.w + 1 ] * aBw.w; bR2 = uB[ b.x + 2 ] * aBw.x + uB[ b.y + 2 ] * aBw.y + uB[ b.z + 2 ] * aBw.z + uB[ b.w + 2 ] * aBw.w; }\n',
    nor: 'sk(); vec3 objectNormal = vec3( dot( bR0.xyz, normal ), dot( bR1.xyz, normal ), dot( bR2.xyz, normal ) );\n vKu = aK; vPc = uPc[ int( aPt.x + 0.5 ) ]; vMt = vec4( aPt.z / 255.0, aPt.w, aPt.y / 255.0, aPt.x );\n',
    pos: 'sk(); vec4 p4 = vec4( position * 1.7, 1.0 ); vec3 transformed = vec3( dot( bR0, p4 ), dot( bR1, p4 ), dot( bR2, p4 ) );\n if ( aPt.x > 32.5 && mod( floor( uOpt / ( aPt.x > 33.5 ? 1.0 : 2.0 ) + 0.01 ), 2.0 ) < 0.5 ) transformed = vec3( 0.0, 0.5, 0.0 );\n#ifdef USE_ALPHAHASH\n vPosition = transformed;\n#endif\n'
  };
  // 살은 햇빛 경계가 붉게 번지고, 천은 옆에서 볼 때 결이 옅게 뜬다. 하늘과 땅이 겉면에 비친다(tEnv: 거친 겉면일수록 흐린 단계)
  const FS = {
    head: 'uniform sampler2D tKit, tEnv;\nuniform float uEaz, uLit;\nuniform vec2 uEav;\nvarying vec2 vKu;\nvarying vec3 vPc;\nvarying vec4 vMt;\nfloat mK, mAo;\nvec3 mIr;\nvec3 envR( vec3 d, float r ) { return textureLod( tEnv, vec2( atan( d.x, - d.z ) * 0.15915494 + 0.5 - uEaz, acos( clamp( d.y, - 1.0, 1.0 ) ) * 0.31830989 ), clamp( 6.3 + 2.0 * log2( max( r, 0.05 ) ), 0.0, 6.0 ) ).rgb; }\n',
    map: 'mK = floor( vMt.y + 0.5 ); mIr = vec3( 0.0 ); diffuseColor.rgb *= vPc * texture2D( tKit, vKu ).rgb * texture2D( map, vMapUv ).rgb * 2.0;\n',
    nrm: 'vec3 nq = texture2D( normalMap, vNormalMapUv ).xyz; mAo = nq.z * vMt.z; nq.xy = nq.xy * 2.0 - 1.0; normal = normalize( tbn * vec3( nq.xy, sqrt( max( 0.0, 1.0 - dot( nq.xy, nq.xy ) ) ) ) );\n',
    amb: '\n { vec3 ei = envR( inverseTransformDirection( geometryNormal, viewMatrix ), 0.76 ); float hl = dot( hemisphereLights[ 0 ].skyColor + hemisphereLights[ 0 ].groundColor, vec3( 0.1667 ) ); vec3 er = mix( vec3( dot( ei, vec3( 0.3333 ) ) ), ei, 0.4 ) * ( hl / ( uEav.x * max( dot( irradiance, vec3( 0.3333 ) ), 1e-4 ) ) ); irradiance *= mix( vec3( 1.0 ), min( er, vec3( 2.6 ) ), uEav.y ); mIr = irradiance; }\n',
    env: '#include <lights_fragment_maps>\n radiance += envR( inverseTransformDirection( reflect( - geometryViewDir, geometryNormal ), viewMatrix ), material.roughness );\n',
    ao: '{ float nv = saturate( dot( geometryNormal, geometryViewDir ) ); float fr = pow( 1.0 - nv, 3.0 ); if ( mK == 2.0 ) reflectedLight.indirectDiffuse += mIr * ( 0.045 * fr ); reflectedLight.indirectDiffuse *= mAo * ( 1.0 + ( mK == 2.0 ? 0.8 : 0.0 ) * fr ); reflectedLight.indirectSpecular *= saturate( pow( nv + mAo, exp2( - 16.0 * material.roughness - 1.0 ) ) - 1.0 + mAo ) * smoothstep( 0.0, 0.6, mAo ); reflectedLight.directDiffuse *= 0.6 + 0.4 * smoothstep( 0.0, 0.55, mAo ); reflectedLight.directSpecular = min( reflectedLight.directSpecular * smoothstep( 0.05, 0.6, mAo ), vec3( 2.0 ) ); }\n'
  };

  // 재질 하나. o: 덧붙일 설정, U: 이 라이더의 값, E: 하늘 비침
  function mat(o, U, E, key) {
    if (!E.uEav) E.uEav = eav(E);
    const m = new THREE.MeshStandardMaterial(Object.assign({ map: T3Photo.tex(FILES[2], { srgb: 1, wrap: 0, an: 4, keep: 1 }), normalMap: T3Photo.tex(FILES[3], { wrap: 0, an: 2, keep: 1 }), roughness: 1, metalness: 0 }, o));
    m.onBeforeCompile = s => {
      Object.assign(s.uniforms, U, E); s.vertexShader = VS.head + s.vertexShader.replace('#include <beginnormal_vertex>', VS.nor).replace('#include <begin_vertex>', VS.pos.replace('sk(); ', ''));
      const C = THREE.ShaderChunk.lights_physical_pars_fragment.replace('reflectedLight.directDiffuse += irradiance * BRDF_Lambert( material.diffuseColor );', '{ vec3 w = mK == 1.0 ? vec3( 0.34, 0.13, 0.09 ) : vec3( 0.0 ); float nl = dot( geometryNormal, directLight.direction ), fr = pow( 1.0 - saturate( dot( geometryNormal, geometryViewDir ) ), 3.0 ); reflectedLight.directDiffuse += pow( saturate( ( nl + w ) / ( 1.0 + w ) ), vec3( 1.0 ) + w ) * directLight.color * BRDF_Lambert( material.diffuseColor );' +
        ' if ( mK == 2.0 ) reflectedLight.directDiffuse += directLight.color * ( 0.05 * fr * saturate( nl * 0.6 + 0.4 ) ) * mix( vec3( 1.0 ), normalize( material.diffuseColor + 0.02 ) * 1.732, 0.35 ); else if ( mK == 1.0 ) reflectedLight.directDiffuse += directLight.color * material.diffuseColor * vec3( 0.30, 0.13, 0.08 ) * ( fr * saturate( 0.35 - nl ) ); }');
      s.fragmentShader = FS.head + s.fragmentShader.replace('#include <map_fragment>', FS.map).replace('#include <normal_fragment_maps>', FS.nrm).replace('#include <roughnessmap_fragment>', 'float roughnessFactor = vMt.x;').replace('#include <metalnessmap_fragment>', 'float metalnessFactor = mK == 3.0 || mK == 4.0 ? 1.0 : 0.0;')
        .replace('#include <emissivemap_fragment>', 'if ( mK == 5.0 ) totalEmissiveRadiance += vPc * uLit;').replace('#include <lights_physical_pars_fragment>', C).replace('#include <lights_fragment_maps>', FS.env).replace('#include <aomap_fragment>', FS.ao);
      T3_SKIN(s); { const k = 'irradiance = mix(irradiance, vec3(dot(irradiance, vec3(0.3333))), 0.55);'; s.fragmentShader = s.fragmentShader.replace(k, k + FS.amb); }
    };
    m.customProgramCacheKey = () => key; return m;
  }
  // 비칠 풍경의 평균 밝기(둘레 빛을 여기에 견준다). 풍경이 바뀌면 다시 잰다
  const eav = E => { const V = new THREE.Vector2(1, 0); let was = null; return { get value() { const t = E.tEnv.value; if (t !== was) { was = t; const m = t && t.mipmaps && t.mipmaps[t.mipmaps.length - 1]; let l = 0; if (m) { const n = m.width * m.height; for (let i = 0; i < n; i++) for (let q = 0; q < 3; q++) l += THREE.DataUtils.fromHalfFloat(m.data[i * 4 + q]) / (3 * n); } V.set(Math.max(l, 1e-4) * 0.89, l > 0 ? 0.72 : 0); } return V; } }; };
  const depth = U => { const m = new THREE.MeshDepthMaterial({ depthPacking: THREE.RGBADepthPacking }); m.onBeforeCompile = s => { Object.assign(s.uniforms, U); s.vertexShader = VS.head + s.vertexShader.replace('#include <begin_vertex>', VS.pos); }; m.customProgramCacheKey = () => 'mand'; return m; };
  const white = () => { if (!S.wh) { S.wh = new THREE.DataTexture(new Uint8Array([255, 255, 255, 255]), 1, 1); S.wh.needsUpdate = true; } return S.wh; };

  // 자세 → 뼈 32개의 (회전 | 옮김) 3×4 행렬. 자세의 값은 T3Rider.update 와 같다(04d-rider.js)
  let q, v; const lp = (a, b, t) => a + (b - a) * t;
  function pose(o, out) {
    if (!q) { q = Array.from({ length: 24 }, () => new THREE.Quaternion()); v = Array.from({ length: 24 }, () => new THREE.Vector3()); }
    const put = (b, Q, J, P) => {      // 뼈 b: 묶을 때 J 에 있던 관절이 지금 P 에 있고 Q 만큼 돌았다
      const x = Q.x, y = Q.y, z = Q.z, w = Q.w, m00 = 1 - 2 * (y * y + z * z), m01 = 2 * (x * y - w * z), m02 = 2 * (x * z + w * y), m10 = 2 * (x * y + w * z), m11 = 1 - 2 * (x * x + z * z), m12 = 2 * (y * z - w * x), m20 = 2 * (x * z - w * y), m21 = 2 * (y * z + w * x), m22 = 1 - 2 * (x * x + y * y), i = b * 12;
      out[i] = m00; out[i + 1] = m01; out[i + 2] = m02; out[i + 3] = P.x - m00 * J.x - m01 * J.y - m02 * J.z; out[i + 4] = m10; out[i + 5] = m11; out[i + 6] = m12; out[i + 7] = P.y - m10 * J.x - m11 * J.y - m12 * J.z; out[i + 8] = m20; out[i + 9] = m21; out[i + 10] = m22; out[i + 11] = P.z - m20 * J.x - m21 * J.y - m22 * J.z;
    };
    const rx = (Q, a) => Q.set(Math.sin(a / 2), 0, 0, Math.cos(a / 2)), rz = (Q, a) => Q.set(0, 0, Math.sin(a / 2), Math.cos(a / 2)), eu = (Q, x, y, z) => { rz(Q, z); const t = q[23]; t.set(0, Math.sin(y / 2), 0, Math.cos(y / 2)); Q.premultiply(t); return Q.premultiply(rx(t, x)); };      // Rx·Ry·Rz
    const go = (P, Q, J, X, A) => P.subVectors(X, J).applyQuaternion(Q).add(A);      // 묶을 때 X 에 있던 점이 뼈(Q, J → A)를 따라 옮겨 간 자리
    const ik = (A, T, l1, l2, pole, K) => { const D = v[22].subVectors(T, A); let d = D.length(); const mx = (l1 + l2) * 0.9985; if (d > mx) { D.multiplyScalar(mx / d); d = mx; T.addVectors(A, D); } D.multiplyScalar(1 / d); const a = (l1 * l1 - l2 * l2 + d * d) / (2 * d), h = Math.sqrt(Math.max(0, l1 * l1 - a * a)), E = v[23].copy(pole).addScaledVector(D, -pole.dot(D)).normalize(); K.copy(A).addScaledVector(D, a).addScaledVector(E, h); };

    const th = o.phase || 0, st = clamp(o.stand || 0, 0, 1), ef = o.effort === undefined ? 0.6 : o.effort, eh = ef > 1 ? ef - 1 : 0, sit = 1 - st, low = (o.low || 0) * sit, joy = o.cheer || 0, two = o.arms !== 1, w0 = clamp(o.wait || 0, 0, 1), wt = w0 * w0 * (3 - 2 * w0), wf = o.foot ? 0 : 1, wg = wf ? -1 : 1, rd = 1 - wt, tm = o.t || 0;
    const c1 = Math.cos(th), s1 = Math.sin(th), cP = Math.cos(th - 0.3), sQ = Math.sin(th - 0.3), c2 = Math.cos(2 * th - 0.4), breath = Math.sin(tm * (1.5 + 1.6 * ef)) * (0.0035 + 0.003 * ef);
    const rock = -(0.095 * st + 0.006 * ef * sit) * Math.sin(th + 0.2) * rd + wg * 0.075 * wt, sr = Math.sin(rock), cr = Math.cos(rock);
    // 자전거: 몸 밑에서 좌우로 기운다
    const B = rz(q[0], -rock), t = q[1], Sq = q[2], Sp = v[0]; put(FR, B, S.Z, S.Z);
    Sq.setFromAxisAngle(S.AX, -(o.steer || 0)).premultiply(B); Sp.copy(S.O).applyQuaternion(B); put(ST, Sq, S.O, Sp); rx(t, -(o.wheel || 0));
    put(WR, q[3].multiplyQuaternions(B, t), S.RA, v[1].copy(S.RA).applyQuaternion(B)); put(WF, q[3].multiplyQuaternions(Sq, t), S.FAx, go(v[1], Sq, S.O, S.FAx, Sp)); put(CK, q[3].multiplyQuaternions(B, rx(t, -(th - TH0))), S.BB, v[1].copy(S.BB).applyQuaternion(B));
    // 발은 페달 위에: 내리밟을 때는 뒤꿈치가 내려가고 올라올 때는 발끝을 숙인다. 기다릴 때는 한 발을 땅에 딛는다
    const pit0 = (15 + 10 * st + 2 * ef) * D2R, pitA = (6.5 + 3 * ef) * D2R, ank = [v[2], v[3]];
    for (let k = 0; k < 2; k++) {
      const g = k ? -1 : 1, dn = wt > 0 && k === wf; let pf = BB[0] + CR * c1 * g, py = BB[1] - CR * s1 * g, ax = g * FOOTX, pit = pit0 - pitA * cP * g;
      put(PD + k, q[3].multiplyQuaternions(B, rx(t, -pit * 0.9)), S.pc[k], v[1].set(g * 0.121, py, -pf).applyQuaternion(B));
      if (dn) { ax = lp(ax, g * STANDX * cr - SOLE * sr, wt); py = lp(py, g * STANDX * sr + (SOLE - 0.007) * cr, wt) + 0.06 * Math.sin(Math.PI * wt); pf = lp(pf, STANDF, wt); pit *= rd; }
      const Q = q[4 + k].copy(B); if (dn) Q.multiply(rz(t, rock * wt)); Q.multiply(rx(t, -(pit - PITB))); const P = v[4 + k].set(ax, py, -pf).applyQuaternion(B); put(FT + k, Q, S.ped[k], P); go(ank[k], Q, S.ped[k], S.ank[k], P);
    }
    // 몸통의 기울기
    let pitch = 0.05 + 0.22 * st - (ef - 0.6) * 0.07 * (1 - 0.6 * st) + (0.011 * ef + 0.012 * eh) * c2 - (low > 0 ? 0.27 : 0.20) * low + (two ? 0.62 : 0.26) * joy + breath; if (wt) pitch = lp(pitch, 0.44, wt) + breath * wt;
    const troll = (0.02 * ef + 0.03 * eh) * sit * Math.sin(th + 0.4) + 0.45 * rock * rd, tyaw = (0.021 * ef + 0.02 * eh) * c1 * rd;
    // 엉덩이: 안장 위. 일어서면 앞으로·위로. 다리가 다 펴지지 않게 높이를 누른다
    const tip = 0.005 * ef * sit * sQ * rd, hx = -rock * 0.32 * rd + 0.004 * ef * sit * sQ * rd + wg * 0.05 * wt, hz = HIPF - 0.185 * st * rd - 0.30 * wt, lim0 = (S.lth + S.lsh) * 0.985; let hy = HIPY + (0.043 - 0.012 * Math.cos(2 * th)) * st;
    for (let k = 0; k < 2; k++) { const g = k ? -1 : 1, dx = ank[k].x - (hx + g * HIPX), dz = ank[k].z - hz, l = lim0 * lim0 - dx * dx - dz * dz; if (l > 0) { const top = ank[k].y + Math.sqrt(l) + g * tip; if (hy > top) hy = top; } }
    const Pq = q[6], Pp = v[6].set(hx, hy, hz), Tq = q[7], Tp = v[7], Hq = q[8], N = v[8], hands = [v[9], v[10]], hQ = [q[9], q[10]];
    // 손 자리: 후드(보통) · 드롭(낮게) · 바 위쪽(세워서)
    for (let k = 0; k < 2; k++) {
      const g = k ? -1 : 1, a = Math.abs(low), G = v[11].copy(S.hood[k]).lerp((low > 0 ? S.drop : S.top)[k], a); q[11].identity(); if (low > 0) q[11].slerp(rx(t, 0.42), a); else if (low < 0) q[11].slerp(t.setFromAxisAngle(S.fd[k], -g * 0.75), a);
      hQ[k].multiplyQuaternions(Sq, q[11]); G.sub(S.O).applyQuaternion(Sq).add(Sp); go(hands[k], hQ[k], S.grip[k], S.wr[k], G);
    }
    const sh = [v[12], v[13]], body = () => {
      eu(Pq, pitch * 0.42, tyaw * 0.4, -troll * 0.35 - tip / HIPX); go(Tp, Pq, S.hc, S.waist, Pp); eu(Tq, pitch * 1.12, tyaw, -troll); for (let k = 0; k < 2; k++) go(sh[k], Tq, S.waist, S.sh[k], Tp);
      return Math.max(sh[0].distanceTo(hands[0]) / (S.lua[0] + S.lfa[0]), sh[1].distanceTo(hands[1]) / (S.lua[1] + S.lfa[1]));
    };
    for (let i = 0, far = body(); i < 3 && far > ARMMAX && !(joy && two); i++) { pitch -= (far - ARMMAX) * 1.35; far = body(); }      // 팔이 모자라면 그만큼 몸을 숙인다
    put(PV, Pq, S.hc, Pp); put(TO, Tq, S.waist, Tp); put(SP, q[3].slerpQuaternions(Pq, Tq, 0.5), S.waist, Tp);
    // 머리는 앞을 본다(몸이 흔들리고 자전거가 기울어도 수평을 지킨다)
    eu(Hq, pitch * 0.18 - (ef - 0.6) * 0.12 + (0.014 * ef + 0.02 * eh) * Math.cos(2 * th - 1.3) * rd - (low > 0 ? 0.03 * low : 0), tyaw * 0.2 + (o.look || 0), -troll * 0.2 + (o.lean || 0) * 0.55);
    go(N, Tq, S.waist, S.neck, Tp); put(NK, q[3].slerpQuaternions(Tq, Hq, 0.5), S.neck, N); put(HD, Hq, S.head, go(v[14], q[3], S.neck, S.head, N));
    // 팔: 어깨 → 팔꿈치 → 손목
    for (let k = 0; k < 2; k++) {
      const g = k ? -1 : 1, up = joy && (two || k === 1); if (up) { const pm = Math.sin((o.joyT || 0) * 7) * 0.05; v[15].set(g * (two ? 0.42 : 0.2), 0.86 + pm, -0.16 - pm).normalize().multiplyScalar((S.lua[k] + S.lfa[k]) * 0.95).add(sh[k]); hands[k].lerp(v[15], joy); }
      const E = v[16]; ik(sh[k], hands[k], S.lua[k], S.lfa[k], v[17].set(g * (0.55 + 0.2 * st + 0.5 * joy), -0.7 + 0.6 * joy, 0.35 + 0.25 * joy), E);
      const U = frame(q[12], sh[k], E).multiply(S.bU[k]), F = frame(q[13], E, hands[k]).multiply(S.bF[k]); put(UA + k, U, S.sh[k], sh[k]); put(SH + k, q[3].slerpQuaternions(Tq, U, 0.5), S.sh[k], sh[k]); put(FA + k, F, S.elb[k], E); put(EB + k, q[3].slerpQuaternions(U, F, 0.5), S.elb[k], E); if (up) hQ[k].slerp(F, joy); put(HA + k, hQ[k], S.wr[k], hands[k]);
    }
    // 다리: 엉덩이 → 무릎 → 발목
    for (let k = 0; k < 2; k++) {
      const g = k ? -1 : 1, H = go(v[18], Pq, S.hc, S.hip[k], Pp), K = v[19]; ik(H, ank[k], S.lth, S.lsh, v[17].set(g * (0.06 + 0.06 * st + (k === wf ? 0.3 * wt : 0)), 0.3, -1), K);
      const T = frame(q[12], H, K).multiply(S.bT[k]), F = frame(q[13], K, ank[k]).multiply(S.bS[k]); put(TG + k, T, S.hip[k], H); put(HP + k, q[3].slerpQuaternions(Pq, T, 0.5), S.hip[k], H); put(SN + k, F, S.knee[k], K); put(KN + k, q[3].slerpQuaternions(T, F, 0.5), S.knee[k], K);
    }
  }

  function make(opts) {
    opts = opts || {}; boot(); const U = { uB: { value: new Float32Array(NB * 12) }, uPc: { value: new Float32Array(NP * 3) }, uOpt: { value: 0 }, tKit: { value: white() } }, E = opts.env || env, A = mat({}, U, E, 'man'), mesh = new THREE.Mesh(geo(opts.lod || 0), A); let G = null, Fd = null, kit = 0;
    mesh.castShadow = mesh.receiveShadow = true; mesh.renderOrder = -60; mesh.rotation.order = 'YXZ'; mesh.customDepthMaterial = depth(U);
    const R = mesh.userData.man = {
      group: mesh, mesh, U, A, vs: VS, vn: 'm', lod: opts.lod || 0, fade: 1,
      setLod(L) { if (L !== R.lod) { R.lod = L; mesh.geometry = geo(L); } return R; },
      // 색(T3Kit.cols 와 같은 이름). 그림을 입는 자리는 그림이 색을 낸다
      setColors(c) {
        const P = U.uPc.value, C = new THREE.Color(), set = (i, h, k) => { C.set(h || '#888888'); const g = k || 1; P[i * 3] = C.r * g; P[i * 3 + 1] = C.g * g; P[i * 3 + 2] = C.b * g; }, art = c.kit ? 0.84 : 0; kit = art;
        const sk = c.skin || '#e2b08e', J = c.jersey || '#ff8a1f', cl = (i, h) => art ? set(i, '#ffffff', art) : set(i, h, 0.84); cl(0, J); cl(1, J); cl(2, c.shorts || '#16181d'); cl(8, c.sock || '#f1f1ee'); cl(14, c.helmet || '#f4f4f4');
        set(3, sk, 0.80); set(4, c.arm || sk, 0.80); set(5, c.glove || '#1b1d22', 0.8); set(6, sk, 0.80); set(7, c.leg || sk, 0.80); set(9, c.shoe || '#f3f3f1', 0.8); set(10, '#141518'); set(11, '#24272d'); set(12, c.hair || '#2b211b'); set(34, c.hair || '#2b211b'); set(13, '#191b1f'); set(15, '#0d0e10'); set(17, '#141619'); set(16, J, 0.30); C.set('#5d7488'); P[48] = P[48] * 0.6 + C.r * 0.6; P[49] = P[49] * 0.6 + C.g * 0.6; P[50] = P[50] * 0.6 + C.b * 0.6;
        set(18, c.bike || '#20242c', 0.86); set(19, c.bike2 || '#d5d9df', 0.8); set(20, '#0e0f11'); set(21, c.tape || '#15171a', 0.9); set(22, c.saddle || '#111215', 0.9); set(23, '#1d1e20'); set(24, c.rim || '#121316'); set(25, '#b4bac2'); set(26, c.bottle || '#dfe3e6', 0.8); set(27, '#e9eef2', 0.5); set(28, '#ff1a12', 1.2); set(29, '#4c5058'); set(30, '#33363c'); set(31, '#121316'); set(32, '#0a0b0d'); set(33, '#17191d');
        if (c.ghost) for (let i = 0; i < NP; i++) set(i, c.ghost); return R;
      },
      setMap(tx) { U.tKit.value = tx || white(); return R; }, setOpt(b) { U.uOpt.value = b | 0; return R; },
      // 1 보다 작으면 흩어지며 사라진다(가까이 스쳐 지나가는 선수). 고스트는 비친다
      setFade(a) { if (R.ghost) return R; if (a < 1 && !Fd) Fd = R.F = mat({ alphaHash: true }, U, E, 'manf'); R.fade = a; if (Fd) Fd.opacity = Math.max(0.02, a); mesh.material = a < 1 ? Fd : A; return R; },
      setGhost(on) { R.ghost = on; if (on && !G) G = mat({ transparent: true, opacity: 0.42, depthWrite: false }, U, E, 'man'); mesh.material = on ? G : A; mesh.castShadow = !on; return R; }, setOpacity(a) { return R.setGhost(a < 1); },
      update(o) { pose(o, U.uB.value); return R; },
      dispose() { if (mesh.parent) mesh.parent.remove(mesh); for (const m of [A, G, Fd, mesh.customDepthMaterial]) if (m) m.dispose(); }
    };
    R.setColors(opts); R.update({ phase: 0.6 }); return R;
  }

  /* 겉면에 비치는 둘레의 풍경: 하늘 사진(또는 하늘 색)과 땅을 256×128 한 장으로 줄이고, 거친 겉면이 읽을 흐린 단계를 함께 만든다.
     sky: 그림(위 96°)이나 [천정, 지평선] 색, k: 그림의 가장 밝은 값, gnd·far: 가까운 땅과 먼 수풀의 밝기 */
  const env = { tEnv: { value: null }, uEaz: { value: 0 }, uLit: { value: 0.35 } };
  function envTex(o) {
    let W = 256, H = 128, A = new Float32Array(W * H * 3); const lin = new Float32Array(256); for (let i = 0; i < 256; i++) lin[i] = Math.pow(i / 255, 2.2);
    const D = o.im ? o.im.getContext('2d').getImageData(0, 0, W, 69).data : null;
    for (let x = 0; x < W; x++) {
      const a = x / W * 6.2831853, hl = o.far ? 2.5 + 2.2 * Math.sin(a * 3 + 1) * Math.sin(a * 7) + 2.4 * Math.abs(Math.sin(a * 5 + 2)) : -1;      // 수풀의 높이(도)
      for (let y = 0; y < H; y++) {
        const el = 90 - (y + 0.5) / H * 180, i = (y * W + x) * 3, c = [0, 0, 0];
        if (el > -1) { if (D) { const j = (Math.min(67, y) * W + x) * 4; for (let q = 0; q < 3; q++) c[q] = lin[D[j + q]] * o.k; } else { const f = Math.pow(Math.max(0, Math.sin(el * D2R)), 0.55); for (let q = 0; q < 3; q++) c[q] = lp(o.sky[1][q], o.sky[0][q], f); } const l = c[0] * 0.2126 + c[1] * 0.7152 + c[2] * 0.0722; for (let q = 0; q < 3; q++) c[q] = lp(c[q], l, 0.25); }
        const g = clamp((-el + 0.5) / 1.4, 0, 1), f = o.far ? clamp((hl - el) / 1.2, 0, 1) * (1 - g) : 0, dn = clamp(-el / 40, 0, 1); for (let q = 0; q < 3; q++) A[i + q] = lp(lp(c[q], (o.far || o.gnd)[q], f * 0.9), lp((o.far2 || o.gnd)[q], o.gnd[q], dn), g); if (o.city) A.set(o.city(a, el, c), i);
      }
    }
    const mm = [], half = B => { const n = B.length / 3, O = new Uint16Array(n * 4); for (let i = 0; i < n; i++) { for (let q = 0; q < 3; q++) O[i * 4 + q] = THREE.DataUtils.toHalfFloat(Math.min(60, B[i * 3 + q])); O[i * 4 + 3] = 15360; } return O; };
    for (;;) {
      mm.push({ data: half(A), width: W, height: H }); if (W < 4 || H < 4) break; const w = W >> 1, h = H >> 1, B = new Float32Array(w * h * 3);      // 반으로 줄이며 넓게 흐린다(극에 가까운 줄은 좁으므로 가볍게)
      for (let y = 0; y < h; y++) for (let x = 0; x < w; x++) { let s = 0, r = 0, g = 0, b = 0; for (let j = -1; j < 3; j++) { const Y = clamp(y * 2 + j, 0, H - 1), wy = (j < 0 || j > 1 ? 1 : 3) * Math.sin((Y + 0.5) / H * Math.PI); for (let i = -1; i < 3; i++) { const X = (x * 2 + i + W) % W, k = (Y * W + X) * 3, q = wy * (i < 0 || i > 1 ? 1 : 3); s += q; r += A[k] * q; g += A[k + 1] * q; b += A[k + 2] * q; } } const k = (y * w + x) * 3; B[k] = r / s; B[k + 1] = g / s; B[k + 2] = b / s; }
      A = B; W = w; H = h;
    }
    const t = new THREE.DataTexture(mm[0].data, mm[0].width, mm[0].height, THREE.RGBAFormat, THREE.HalfFloatType); t.mipmaps = mm; t.generateMipmaps = false; t.minFilter = THREE.LinearMipmapLinearFilter; t.magFilter = THREE.LinearFilter; t.wrapS = THREE.RepeatWrapping; t.needsUpdate = true; return t;
  }
  return { FILES, ready, make, geo, env, envTex, VS, get S() { return S; } };
})();

Object.assign(T3, {
  // 코스의 빛이 정해진 뒤: 겉면에 비칠 풍경을 만든다
  manEnv(rt, P, th) {
    this.manOn = T3Man.ready(); if (!this.manOn) return; const E = T3Man.env, name = this.photo ? T3Photo.skyOf(rt.def) : '', key = name || rt.id + '|' + th.sky.join(); if (this.manE === key) return; this.manE = key; if (E.tEnv.value) E.tEnv.value.dispose();
    const S = name && T3_SKIES[name], C = h => { const c = new THREE.Color(h); return [c.r, c.g, c.b]; };
    if (this.city && S) { E.uLit.value = 2.2; E.uEaz.value = this.skyPU.uAz.value; E.tEnv.value = T3Man.envTex({ im: T3Photo.M.get('sky/' + name + '.jpg').sm, k: S.k, gnd: [0.03, 0.025, 0.02], city: T3Night.env() }); return; }
    E.uLit.value = P.night ? 2.2 : 0.35;      // 자전거의 등: 낮에는 켠 듯 만 듯
    if (S) { const sd = this.sunDir, e = [0, 1, 2].map(k => (S.sun[k] * sd.y + S.sky[k]) / Math.PI), m = a => a.map((x, k) => x * e[k]); E.tEnv.value = T3Man.envTex({ im: T3Photo.M.get('sky/' + name + '.jpg').sm, k: S.k, gnd: m([0.115, 0.115, 0.11]), far2: m([0.085, 0.10, 0.045]), far: rt.def.theme === 'coast' ? null : m([0.035, 0.052, 0.022]) }); E.uEaz.value = this.skyPU.uAz.value; }
    else { const n = P.night, g = C(P.hemi[1]).map(x => x * (n ? 0.10 : 0.5)); E.tEnv.value = T3Man.envTex({ sky: [C(th.sky[0]), C(th.sky[1])].map(c => c.map(x => x * (n ? 0.5 : 1))), gnd: g, far2: g.map(x => x * 1.2), far: g.map(x => x * 0.55) }); E.uEaz.value = 0; }
  },
  // 한 사람을 그린다. L: 모양의 단계, fade: 흩어지는 정도, u: 자세
  man(o, L, fade, u) {
    let m = o.mn; if (!m) { m = o.mn = T3Man.make({ lod: L }); o.mkey = null; this.riderG.add(m.mesh); this.compiled = false; if (!this.manF) { const f = this.manF = T3Man.make({ lod: 2 }); f.setFade(0.5); f.mesh.visible = false; this.riderG.add(f.mesh); } }      // manF: 흩어지는 재질을 미리 준비시키는 안 보이는 도형
    if (o.mkey !== o.key) { o.mkey = o.key; let t = null; if (o.kit) try { t = T3Kit.tex(Object.assign({}, o.kit, { flat: 1 }), this.lite ? 2 : 4); } catch (e) { } m.setColors(Object.assign({}, o.colors, { kit: t ? 1 : 0 })); m.setMap(t); m.setOpt(o.kit ? o.kit.opt : 0); m.setGhost(!!o.colors.ghost); }
    m.setLod(L); if (!m.ghost && m.fade !== fade) m.setFade(fade); m.update(u); m.mesh.visible = true; return m.mesh;
  },
  // 카메라에서의 거리로 모양의 단계를 고른다(경계에서 깜빡이지 않게 조금 넉넉히 넘어가야 바뀐다)
  manL(was, k, d) { const N = this.q >= 1 ? [0, 4] : this.lite || this.mobile ? [k ? 3 : 3.5, 6] : [7.5, 16], f = i => N[i] * (was != null && was <= i ? 1.12 : 1); return d < f(0) ? 0 : d < f(1) || k === 0 ? 1 : 2; },
  // 그림자 지도를 그리는 동안에는 한 단계 이상 가벼운 모양을 쓴다(on: 바꾸기, 아니면 되돌리기). 가장 좋은 단계에서 가까운 라이더만 중간 모양
  manSh(on) { for (const m of this.riderG.children) { const M = m.userData.man; if (M && m.visible) m.geometry = T3Man.geo(on ? (M.lod || this.lite || this.mobile ? 2 : 1) : M.lod); } },
  // 선수마다의 자세: 출발선에서 기다리는 모습은 네 가지, 몸을 낮추거나 세우는 버릇은 옷차림이 정한다
  manPose(o, r, k, dt, F) {
    const u = o.mu || (o.mu = {}), me = k === 0 || r.ghost, w = me ? null : T3_WAIT[r.wv & 3], wt = r.wait || 0, ps = o.kit && !me ? o.kit.pose : 0, lw = r.low || 0;
    u.phase = r.phase || 0; u.stand = r.stand || 0; u.low = lp2(ps === 1 ? Math.max(lw, 0.8) : ps === 2 ? lp2(-1, 1, lw) : lw, w ? w.low || 0 : lw, wt); u.effort = r.effort || 0.6; u.wait = wt; u.foot = w ? w.foot : 0; u.look = (r.look || 0) + (w ? (w.look || 0) * wt : 0); u.cheer = r.cheer || 0; u.arms = r.arms; u.joyT = F ? F.t : 0; u.wheel = r.z / 0.34; u.lean = (r.lean || 0) * 1.5; u.steer = (r.lean || 0) * 0.5; u.t = this.time + k * 1.7; return u;
  }
});
function lp2(a, b, t) { return a + (b - a) * t; }
// 예전 모델의 자리를 비워 두는 빈 것(새 모델로 그릴 때는 만들지 않아 출발 준비가 빨라진다)
function T3_NOMAN() { return { no: 1, tris: 1, lod: 1, group: new THREE.Group(), update() { }, setColors() { }, setOpacity() { } }; }
