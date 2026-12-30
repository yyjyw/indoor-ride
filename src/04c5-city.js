/* ===== 사진 재질을 입힌 건물과 밤 도심 (T3City, T3 에 덧붙인다) =====
   assets/surf 의 그림(왼쪽 절반 = 색, 평균 밝기 0.2 · 오른쪽 절반 = 요철: 법선 x·y 와 높이)을 배열 텍스처로 묶어 한옥·농가 같은 집(04f-places.js)의 겉면에 입힌다.
   집의 면마다 적혀 있는 재료 번호(aS)로 층을 고르고, 물체의 실제 좌표(m)로 읽는다. 사진 자료가 없으면 예전의 그린 무늬를 쓴다. */
const T3City = (() => {
  const SURF = ['giwa', 'metal', 'stone', 'plank', 'plaster', 'straw', 'conc', 'shingle', 'brick'], SM = [3.9, 2.0, 2.6, 1.8, 4, 2, 3.4, 3.2, 1.8];      // 재료 번호 1~9 와 그림 한 장이 덮는 크기(m)
  const U = { tSA: { value: null }, tSB: { value: null }, uStn: { value: { x: 1, y: 1, z: 1 } } }; let on = false, key = '';
  // 그림 여러 장 → 배열 텍스처 둘(색, 요철)
  function arr(names) {
    const im0 = T3Photo.im('surf/' + names[0] + '.webp'), S = im0.height, n = names.length, A = new Uint8Array(S * S * 4 * n), B = new Uint8Array(S * S * 4 * n), c = document.createElement('canvas'); c.width = 2 * S; c.height = S; const g = c.getContext('2d', T3_RD), R = S * 4;
    names.forEach((nm, k) => { g.drawImage(T3Photo.im('surf/' + nm + '.webp'), 0, 0, 2 * S, S); const d = g.getImageData(0, 0, 2 * S, S).data, o = k * S * R; for (let y = 0; y < S; y++) { const s = y * 2 * R; A.set(d.subarray(s, s + R), o + y * R); B.set(d.subarray(s + R, s + 2 * R), o + y * R); } });
    return [A, B].map((D, q) => { const t = new THREE.DataArrayTexture(D, S, S, n); t.format = THREE.RGBAFormat; t.type = THREE.UnsignedByteType; t.colorSpace = q ? THREE.NoColorSpace : THREE.SRGBColorSpace; t.wrapS = t.wrapT = THREE.RepeatWrapping; t.generateMipmaps = true; t.minFilter = THREE.LinearMipmapLinearFilter; t.magFilter = THREE.LinearFilter; t.anisotropy = Math.min(T3.mobile || T3.lite ? 2 : 8, T3.rd.capabilities.getMaxAnisotropy()); t.needsUpdate = true; return t; });
  }
  const list = def => def.theme === 'night' ? [] : SURF.map(n => 'surf/' + n + '.webp');
  // 코스가 정해질 때(photoGround 가 부른다)
  function set(ph, def) {
    const was = on; on = !!ph && list(def).length > 0; if (on && key !== 'house') { const [a, b] = arr(SURF); U.tSA.value = a; U.tSB.value = b; key = 'house'; }
    if (on) Object.assign(U.uStn.value, def.theme === 'coast' ? { x: 0.50, y: 0.57, z: 0.74 } : { x: 1, y: 1, z: 1 }); if (was !== on && typeof T3Places !== 'undefined') T3Places.mat('hanok').needsUpdate = true;
  }
  const ENV = 'uniform sampler2D tEnv; uniform float uEaz;\nvec3 envR( vec3 d, float r ) { return textureLod( tEnv, vec2( atan( d.x, - d.z ) * 0.15915494 + 0.5 - uEaz, acos( clamp( d.y, - 1.0, 1.0 ) ) * 0.31830989 ), clamp( 6.3 + 2.0 * log2( max( r, 0.05 ) ), 0.0, 6.0 ) ).rgb; }\n';
  // 화면 미분으로 구한 접선(그림의 가로·세로 방향)으로 요철을 얹는다. g: 무늬 좌표(m)의 미분, r: 요철 그림의 법선(x 오른쪽, y 위)
  const REL = 'vec3 t3rel( vec3 p, vec3 N, vec4 g, vec3 r ) { vec3 a = dFdx( p ), b = dFdy( p ), P1 = cross( b, N ), P0 = cross( N, a ), T = P1 * g.x + P0 * g.z, B = P1 * g.y + P0 * g.w; float s = inversesqrt( max( max( dot( T, T ), dot( B, B ) ), 1e-14 ) ); return normalize( T * ( s * r.x ) - B * ( s * r.y ) + N * r.z ); }\n';
  // 집 겉면 셰이더(04f-places.js 의 surfMat 이 부른다). tSf: 그린 무늬(서까래·띠살문은 이것을 그대로 쓴다)
  function surf(sh, tSf) {
    Object.assign(sh.uniforms, U, { tSf, tEnv: T3Man.env.tEnv, uEaz: T3Man.env.uEaz });
    sh.vertexShader = 'attribute float aS; varying float vSf; varying vec3 vSp, vSn;\n' + sh.vertexShader.replace('#include <begin_vertex>', '#include <begin_vertex>\n vSf = aS; vSp = position; vSn = normal;');
    sh.fragmentShader = 'varying float vSf; varying vec3 vSp, vSn; uniform sampler2D tSf; uniform mediump sampler2DArray tSA, tSB; uniform vec3 uStn;\n' + ENV + REL + sh.fragmentShader.replace('#include <color_fragment>', `#include <color_fragment>
 int k = int(vSf + 0.5); vec3 sa = abs(vSn), rl = vec3(0.0, 0.0, 1.0); bool rf = sa.y > 0.34; vec2 sh2 = normalize(sign(vSn.xz + 1e-6) * (sa.x > sa.z ? vec2(1.0, step(sa.x * 0.414, sa.z)) : vec2(step(sa.z * 0.414, sa.x), 1.0)));      // 면이 보는 쪽(45도 단위)
 vec2 su = vec2(dot(vSp.xz, vec2(sh2.y, -sh2.x)), rf ? dot(vSp.xz, sh2) * 1.15 : -vSp.y); vec4 sg = vec4(dFdx(su), dFdy(su)); vec2 sf = vec2(0.0);      // sf: 비치는 정도, 거칠기
 vec3 sc = diffuseColor.rgb; float sx = max(sc.r, max(sc.g, sc.b)), sn = min(sc.r, min(sc.g, sc.b)), sk = mix(0.72, 0.25, (sx - sn) / max(sx, 0.001)); sc *= sk / max(sk, sx); sc = mix(vec3(dot(sc, vec3(0.2126, 0.7152, 0.0722))), sc, k == 7 ? 0.2 : k == 4 || k == 9 ? 0.42 : k == 3 || k == 6 || k == 8 ? 0.6 : 0.76);      // 칠한 색을 바랜 페인트의 반사율로(흰 칠 0.72, 진한 원색 0.25 까지). 사진에 제 빛깔이 있는 나무·벽돌은 덧칠하는 색을 옅게
 float sm = dot(texture(tSA, vec3(su / 17.0 + 0.31, 4.0)).rgb, vec3(1.6667));      // 넓은 얼룩
 if (k == 11) { float cu = texture(tSA, vec3(su.x / 11.0 + 0.13, 0.37, 4.0)).g * 5.0, fd = mix(0.5 + 0.5 * sin(su.x * 46.0 + 2.6 * sin(su.x * 11.0)), 0.5, clamp(fwidth(su.x) * 16.0, 0.0, 1.0)); sc = mix(vec3(0.022, 0.025, 0.028), vec3(0.23, 0.215, 0.185) * (0.45 + 0.55 * fd), 0.85 * smoothstep(0.97, 1.05, cu)); sf = vec2(2.4, 0.06); }      // 유리: 어두운 방 안과 군데군데 친 커튼, 그 위에 비치는 둘레
 else if (k == 10 || k == 12) { vec2 q = vec2(0.25, 1.0 / 3.0), u = su / ${'(k == 10 ? 1.24 : 0.9)'}; sc *= textureGrad(tSf, (vec2(float((k - 1) % 4), float((k - 1) / 4)) + clamp(fract(u), 0.004, 0.996)) * q, sg.xy * q, sg.zw * q).r * 1.99; }
 else if (k == 13) { float w = clamp(fwidth(su.x) * 26.0, 0.0, 1.0); sc = vec3(0.040, 0.075, 0.020) * (0.4 + 0.6 * texture(tSA, vec3(su / 0.9, 5.0)).g * 5.0); vec3 fm = vec3(0.26, 0.045, 0.07);
  for (int q = 0; q < 3; q ++) { float a = float(q) * 1.1 + 0.4; vec2 c = mat2(cos(a), sin(a), -sin(a), cos(a)) * su * (9.0 + 3.0 * float(q)) + float(q) * 5.3, e = floor(c), f = fract(c) - 0.5; vec3 h = fract(sin(vec3(dot(e, vec2(12.9898, 78.233)), dot(e, vec2(39.346, 11.135)), dot(e, vec2(73.156, 52.235)))) * 43758.5453); float r = length(f + (h.xy - 0.5) * 0.45) / (0.24 + 0.16 * h.z); vec3 fc = mix(vec3(0.34, 0.025, 0.04), h.x < 0.3 ? vec3(0.60, 0.50, 0.50) : vec3(0.46, 0.09, 0.15), step(0.5, h.y)); sc = mix(sc, fc * (1.1 - 0.5 * r * r), smoothstep(1.0, 0.8, r) * step(0.3, h.z)); }
  sc = mix(sc, mix(vec3(0.045, 0.075, 0.025), fm, 0.55), w); }      // 화분에 가득한 꽃(멀리서는 평균 빛깔로)
 else if (k > 0) { float m = ${SM.slice(0, -1).map((v, i) => 'k == ' + (i + 1) + ' ? ' + v.toFixed(2) + ' : ').join('')}${SM[SM.length - 1].toFixed(2)}; vec3 u = vec3(su / m, float(k - 1)); sc *= textureGrad(tSA, u, sg.xy / m, sg.zw / m).rgb * 5.0; rl.xy = (textureGrad(tSB, u, sg.xy / m, sg.zw / m).rg * 2.0 - 1.0) * (k == 5 || k == 7 ? 0.7 : 1.15); rl.z = sqrt(max(0.05, 1.0 - dot(rl.xy, rl.xy))); if (k == 3) sc *= uStn; if (k == 2) sf = vec2(0.55, 0.45); else if (k == 1) sf = vec2(0.35, 0.6); }
 else { vec3 u = vec3(su / 1.7, 4.0); sc *= mix(1.0, texture(tSA, u).g * 5.0, 0.7); rl.xy = (texture(tSB, u).rg * 2.0 - 1.0) * 0.5; rl.z = sqrt(max(0.05, 1.0 - dot(rl.xy, rl.xy))); }
 sc *= mix(1.0, sm, 0.55); if (!rf) sc *= mix(vec3(1.0), vec3(0.58, 0.52, 0.43), 0.55 * smoothstep(1.2, 0.0, vSp.y + (1.0 - sm) * 1.6));      // 벽 밑동은 흙물이 튀어 어둡다
 diffuseColor.rgb = sc;`).replace('#include <normal_fragment_maps>', '#include <normal_fragment_maps>\n normal = t3rel(-vViewPosition, normal, sg, rl);')
      .replace('#include <emissivemap_fragment>', '#include <emissivemap_fragment>\n if (sf.x > 0.0) { vec3 V = normalize(vViewPosition); float nv = max(dot(normal, V), 0.0); vec3 R = (vec4(reflect(-V, normal), 0.0) * viewMatrix).xyz; totalEmissiveRadiance += envR(R, sf.y) * sf.x * (0.045 + 0.955 * pow(1.0 - nv, 5.0) * (1.0 - 0.7 * sf.y)); }');
  }
  return { SURF, U, list, set, surf, arr, ENV, REL, get on() { return on; } };
})();
