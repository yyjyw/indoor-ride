/* ===== 사진 같은 밤 도심 (T3Night, T3 에 덧붙인다) =====
   길 양쪽에 상가를 이어 세우고, 유리 너머로는 실제 실내 사진(assets/city/rooms.webp)을 방 모양 상자에 비춰 깊이가 느껴지게 보여 준다. 간판은 assets/city/signs.webp.
   빛: 해 대신 가로등이 비춘다. 왼쪽 줄은 40 m 의 배수, 오른쪽 줄은 20 m 어긋난 자리(T3_LAMP). 길·보도·건물은 화소마다, 그 밖의 것(라이더·사람·나무·사물)은 꼭짓점마다 가까운 등의 빛을 더한다(04c5-photo.js 의 photoChunks).
   라이더에게 가장 가까운 등 하나가 그림자를 드리운다. 가게와 간판의 빛은 길을 따라 잰 띠 그림(tEm: 가로 = 거리, 세로 = 높이 0~16 m, 두 장 = 왼쪽·오른쪽)에 담아 보도에 번지는 빛과 길바닥·유리에 비치는 모습에 쓴다.
   좌표: 길을 기준으로 (옆 m, 앞으로 m, 위 m). 건물의 앞면은 길 가운데에서 10.2 m */
const T3_LAMP = { x: 3.8, h: 7.2, d: 40 };
const T3Night = (() => {
  const LAY = ['granite', 'tiles', 'beige', 'brick', 'brickd', 'tilew', 'conc', 'plaster', 'metal', 'siding', 'pave', 'pave2', 'tactile'], FR = 10.2, HG = 4.1, NC = 2048;
  const FILES = [...LAY.map(n => 'surf/' + n + '.webp'), 'city/rooms.webp', 'city/signs.webp', 'city/city.json'];
  // 간판(0~23)에 어울리는 가게 안 모습(rooms.webp 의 칸)
  const SHOP = [[0, 1], [1, 0], [8, 10], [2, 3], [4, 26], [5, 16], [16, 17], [22, 10], [6, 7], [13, 11], [9, 8], [28, 20], [23, 26], [20, 19], [0, 1], [30, 18], [12, 13], [16, 22], [11, 9], [11, 19], [2, 3], [5, 4], [8, 10], [14, 21]];
  // 벽: l 재료, c 반사율, f 층 높이, w [창 한 칸, 창 폭, 창 아래, 창 위, 창짝], p 불 켜진 비율, k 뽑힐 몫
  const STY = [
    { l: 2, c: [.33, .33, .33], f: 3.5, w: [2.1, 1.35, .72, 2.78, 1], p: .45, k: 3 }, { l: 3, c: [.135, .135, .135], f: 3.3, w: [3.2, 2.1, .95, 2.55, 2], p: .40, k: 3 },
    { l: 4, c: [.105, .105, .11], f: 3.4, w: [2.4, 1.45, .62, 2.75, 1], p: .45, k: 2 }, { l: 0, c: [.17, .168, .165], f: 3.6, w: [1.5, 1.42, .92, 2.88, 1], p: .50, k: 3 },
    { l: 0, c: [.045, .048, .055], f: 3.7, w: [1.3, 1.24, .42, 3.66, 1], p: .55, k: 2 }, { l: 5, c: [.46, .46, .44], f: 3.2, w: [3.6, 2.6, .95, 2.5, 3], p: .40, k: 2 },
    { l: 6, c: [.26, .255, .24], f: 3.6, w: [4.2, 3.1, .78, 2.82, 3], p: .50, k: 2 }, { l: 1, c: [.27, .24, .21], f: 3.3, w: [2.8, 1.8, .9, 2.6, 2], p: .42, k: 2 }];
  const APT = { l: 7, c: [.50, .49, .46], f: 2.85, w: [4.4, 3.3, .55, 2.35, 2], p: .52 }, OFF = { l: 0, c: [.06, .064, .072], f: 3.8, w: [1.5, 1.42, .62, 3.74, 1], p: .42 };
  const U = { tSA: { value: null }, tSB: { value: null }, tRm: { value: null }, tEm: { value: null }, uDm: { value: { x: 0, y: 0, z: 0, w: 0 } }, uHd: { value: { x: 0, y: 0, z: 0, w: 0 } }, uLen: { value: 2400 }, uPx: { value: 0.001 } }; let on = false, made = false;
  const F = (a, n) => a.map(v => v.toFixed(n == null ? 3 : n)).join(', ');

  /* --- 셰이더 --- */
  // 등 하나의 빛: l = 등까지의 벡터, 셋째 값이 위. 등갓이 위쪽으로는 빛을 막는다. 등 바로 밑 = 1
  const LAMP = `vec3 t3lv( vec3 l ) { float r2 = dot( l, l ), ir = inversesqrt( r2 ), c = l.z * ir; return l * ( ir * ${(T3_LAMP.h * T3_LAMP.h).toFixed(2)} / r2 * smoothstep( 0.08, 0.52, c ) * ( 1.3 - 0.3 * c ) ); }\n`;
  const RD = 'uniform mediump sampler2DArray tSA, tSB, tEm; uniform vec4 uDm; uniform float uLen; vec3 t3Lr, t3Ld;\n' + LAMP +
    `// 길 좌표 P 가 받는 등불(옆, 앞, 위): R 나머지 등, D 그림자를 드리우는 등
void t3lamps( vec3 P, out vec3 R, out vec3 D ) { const float d = ${T3_LAMP.d.toFixed(1)}, x = ${T3_LAMP.x.toFixed(2)}, h = ${T3_LAMP.h.toFixed(2)}; float a = floor( P.y / d ) * d - P.y, b = ( floor( P.y / d - 0.5 ) + 0.5 ) * d - P.y, z = h - P.z;
 R = t3lv( vec3( - x - P.x, a, z ) ) + t3lv( vec3( - x - P.x, a + d, z ) ) + t3lv( vec3( x - P.x, b, z ) ) + t3lv( vec3( x - P.x, b + d, z ) ); float y = mod( uDm.y - P.y + uLen * 0.5, uLen ) - uLen * 0.5; D = vec3( 0.0 ); if ( abs( y ) < d * 0.98 ) { D = t3lv( vec3( uDm.x - P.x, y, z ) ); R -= D; } }
vec4 t3em( float s, float y, float h, float l ) { vec4 e = textureLod( tEm, vec3( y / uLen, h / 16.0, s > 0.0 ? 1.0 : 0.0 ), l ); return vec4( e.rgb * e.rgb * 4.0, e.a ); }
float bx( float x, float a, float b, float w ) { return max( 0.0, min( b, x + w * 0.5 ) - max( a, x - w * 0.5 ) ) / w; }
float h1( vec3 p ) { p = fract( p * vec3( 0.1031, 0.1030, 0.0973 ) ); p += dot( p, p.yzx + 33.33 ); return fract( ( p.x + p.y ) * p.z ); }\n`;
  const EMI = '#include <emissivemap_fragment>\n totalEmissiveRadiance += t3Em;';

  // 바닥: 길(아스팔트·차선·측구·맨홀) + 화강석 경계석 + 보도블록
  const FLOOR_VS = 'attribute vec4 aRd; varying vec4 vRd; varying vec2 vHd, vT3w;\n';
  const FLOOR_MAP = `
 float t3d = length( vViewPosition ), ax = abs( vRd.x ), sd = vRd.x < 0.0 ? - 1.0 : 1.0, hz = vRd.z; vec2 rm = vRd.xy, wp = vT3w + uRkO, rr = vec2( rm.x * 0.6 - rm.y * 0.8, rm.x * 0.8 + rm.y * 0.6 ), g0 = dFdx( rm ), g1 = dFdy( rm ), r0 = vec2( g0.x * 0.6 - g0.y * 0.8, g0.x * 0.8 + g0.y * 0.6 ), r1 = vec2( g1.x * 0.6 - g1.y * 0.8, g1.x * 0.8 + g1.y * 0.6 );
 float fx = max( abs( g0.x ) + abs( g1.x ), 1e-4 ), fy = max( abs( g0.y ) + abs( g1.y ), 1e-4 ), gl = 0.0, t3h = 0.72; vec2 mt2 = vec2( 0.0 ); vec4 nz = texture2D( tRk, wp / 26.0 ), nb = texture2D( tRk, wp / 130.0 ), nf = texture2D( tRk, rr / 4.8 ); vec3 c, rl = vec3( 0.0, 0.0, 1.0 ); vec4 sg = vec4( g0.y, sd * g0.x, g1.y, sd * g1.x );
 float wet = smoothstep( 0.33, 0.52, nz.g * 0.50 + nb.g * 0.50 + 0.10 * ( nf.g - 0.5 ) ) * step( ax, 4.43 );      // 물기가 남은 자리
 if ( vRd.w > 0.5 || ( ax >= 4.42 && ax < 4.62 ) ) {      // 경계석
  vec2 u = vec2( rm.y, vRd.w > 0.5 ? hz : ax - 4.4 ); c = textureGrad( tSA, vec3( u, 0.0 ), sg.xy, sg.zw ).rgb * 5.0 * vec3( 0.33, 0.325, 0.315 ) * ( 0.8 + 0.4 * nz.g ) * ( 1.0 - 0.6 * bx( mod( rm.y, 1.0 ), 0.0, 0.012, fy ) ) * ( vRd.w > 0.5 ? 0.55 + 0.45 * smoothstep( 0.0, 0.12, hz ) : 1.0 );
 } else if ( ax < 4.42 ) {      // 차도
  vec4 d1 = textureGrad( tPA, rm / 1.84615385, g0 / 1.84615385, g1 / 1.84615385 ), d2 = textureGrad( tPA, rr / 2.4, r0 / 2.4, r1 / 2.4 ), d = mix( d1, d2, smoothstep( 0.40, 0.60, nf.g ) ); t3h = d.a; mt2 = vec2( d1.a, d2.a ) - 0.72;
  c = textureGrad( tMac, vec2( rm.x / 8.84 + 0.5, rm.y / 24.0 ), g0 / vec2( 8.84, 24.0 ), g1 / vec2( 8.84, 24.0 ) ).rgb * mix( vec3( 1.0 ), d.rgb * uPA, 0.65 ) * ( 0.80 + 0.40 * nz.g );
  float wr = smoothstep( 0.20, 0.36, nf.g * 0.7 + nz.g * 0.3 + ( t3h - 0.72 ) * 0.9 ); vec3 dd = mix( vec3( 1.0 ), d.rgb * uPA, 0.4 ) * ( 0.86 + 0.28 * nz.g );
  c = mix( c, vec3( 0.50, 0.49, 0.46 ) * dd, bx( ax, 3.30, 3.45, fx ) * wr ); c = mix( c, vec3( 0.50, 0.29, 0.05 ) * dd, bx( ax, 0.05, 0.17, fx ) * wr );
  float kg = bx( ax, 4.05, 4.6, fx ); if ( kg > 0.0 ) { vec3 q = textureGrad( tSA, vec3( rm.yx / 3.0, 6.0 ), g0.yx / 3.0, g1.yx / 3.0 ).rgb * 5.0 * vec3( 0.20, 0.198, 0.19 ) * ( 1.0 - 0.6 * bx( mod( rm.y, 1.0 ), 0.0, 0.015, fy ) ) * ( 0.7 + 0.5 * nf.g );      // 측구와 빗물받이
   float dy = mod( rm.y + 6.0, 20.0 ) - 0.3, dr = bx( dy, - 0.26, 0.26, fy ) * bx( ax, 4.09, 4.38, fx ); q = mix( q, vec3( 0.06, 0.058, 0.055 ) * ( 1.0 - 0.94 * bx( mod( dy, 0.065 ), 0.0, 0.036, fy ) ), dr ); c = mix( c * ( 1.0 - 0.35 * bx( ax, 4.03, 4.06, fx ) ), q, kg ); }
  { float mk = floor( rm.y / 30.0 ); vec2 q = rm - vec2( ( h1( vec3( mk, 1.0, 7.0 ) ) - 0.5 ) * 4.6, 30.0 * mk + 6.0 + 18.0 * h1( vec3( mk, 9.0, 3.0 ) ) ); float r = length( q ), fw = max( fx, fy ), k = smoothstep( 0.35 + fw, 0.35, r ); if ( k > 0.0 ) { vec2 e = mod( q, 0.09 ); float t = max( bx( e.x, 0.0, 0.03, fx ), bx( e.y, 0.0, 0.03, fy ) ) * step( r, 0.28 );
    c = mix( c, vec3( 0.075, 0.07, 0.065 ) * ( 0.7 + 0.8 * t ) * ( 1.0 - 0.75 * smoothstep( fw, 0.0, abs( r - 0.305 ) - 0.006 ) ), k ); gl = k * 0.6; } }
  c *= 0.84 - 0.40 * wet;
 } else {      // 보도: 가로수·가로등이 서는 띠, 걷는 길, 점자 유도 블록
  float kt = bx( ax, 7.5, 7.8333, fx ) * step( ax, 9.9 ), z1 = step( 6.0, ax ); vec2 u = vec2( rm.y, ax ); float m = z1 > 0.5 ? 2.4 : 1.6; vec3 uv = vec3( u / m, z1 > 0.5 ? 11.0 : 10.0 ); vec4 g = sg / m; vec3 tn = z1 > 0.5 ? vec3( 0.27, 0.262, 0.245 ) : vec3( 0.165, 0.16, 0.155 );
  if ( kt > 0.5 ) { m = 2.0; uv = vec3( vec2( rm.y, ax - 7.5 ) / m, 12.0 ); g = sg / m; tn = vec3( 0.52, 0.36, 0.075 ); }
  c = textureGrad( tSA, uv, g.xy, g.zw ).rgb * 5.0; c = kt > 0.5 ? vec3( dot( c, vec3( 0.3333 ) ) ) : 1.0 + ( c - 1.0 ) * 0.62; c *= tn; rl.xy = ( textureGrad( tSB, uv, g.xy, g.zw ).rg * 2.0 - 1.0 ) * 1.1; rl.z = sqrt( max( 0.05, 1.0 - dot( rl.xy, rl.xy ) ) );
  c = mix( c, textureGrad( tSA, vec3( u, 0.0 ), sg.xy, sg.zw ).rgb * vec3( 0.55, 0.54, 0.52 ), max( bx( ax, 5.96, 6.08, fx ), bx( ax, 9.98, 10.4, fx ) ) );      // 띠를 나누는 화강석 줄
  c *= ( 0.72 + 0.5 * nz.g ) * ( 0.82 + 0.36 * nf.g ) * ( 1.0 - 0.35 * smoothstep( 9.4, 10.2, ax ) ); if ( ax > 10.4 ) c = vec3( 0.07, 0.068, 0.065 ) * ( 0.6 + 0.8 * nz.g );
  gl = 0.05 + 0.12 * smoothstep( 0.45, 0.6, nz.g * 0.5 + nb.g * 0.5 );
 }
 diffuseColor.rgb = c;
`;
  const FLOOR_NOR = `#include <normal_fragment_maps>
 { vec3 n0 = normal; vec2 dh = vec2( dFdx( t3h ), dFdy( t3h ) ) * 0.012 * ( 1.0 - smoothstep( 6.0, 26.0, t3d ) ) * ( 1.0 - 0.6 * wet );
#ifndef T3_NOD
  normal = ax < 4.42 ? t3bump( - vViewPosition, normal, dh ) : t3rel( - vViewPosition, normal, sg, rl );
#endif
  vec3 lt = vec3( vHd.x, 0.0, vHd.y ), fw = vec3( vHd.y, 0.0, - vHd.x ), P = vec3( rm, hz ), A, B; t3lamps( P, A, B ); mat3 M = mat3( viewMatrix ) * mat3( lt, fw, vec3( 0.0, 1.0, 0.0 ) ); t3Lr = M * A; t3Ld = M * B;
  vec3 V = normalize( vViewPosition ) * M, N = normalize( ( ax < 4.42 ? n0 : mix( n0, normal, 0.5 ) ) * M + vec3( mt2 * 0.16 * ( 1.0 - 0.5 * wet ), 0.0 ) ), R = reflect( - V, N ); R.z = abs( R.z ) + 0.012; float nv = max( V.z, 0.02 ), fr = 0.03 + 0.97 * pow( 1.0 - nv, 5.0 );
  // 가게 앞에 번지는 빛: 세로로 선 밝은 면(높이 3.9 m)이 바닥을 비추는 몫
  float d1 = max( ${FR.toFixed(1)} - ax, 0.05 ), d2 = ${FR.toFixed(1)} + ax; vec3 E = t3em( sd, rm.y, 1.8, clamp( log2( d1 ) + 0.3, 0.0, 3.0 ) ).rgb * ( 0.5 - 0.5 * d1 / sqrt( d1 * d1 + 15.2 ) ) * step( ax, ${FR.toFixed(1)} ) + t3em( - sd, rm.y, 1.8, 3.0 ).rgb * ( 0.5 - 0.5 * d2 / sqrt( d2 * d2 + 15.2 ) );
  { vec2 q = vec2( rm.x - uHd.x, mod( rm.y - uHd.y + uLen * 0.5, uLen ) - uLen * 0.5 ); float w = 0.42 + 0.11 * max( q.y, 0.0 ); E += vec3( 1.0, 0.97, 0.90 ) * uHd.z * step( 0.6, q.y ) * exp( - q.x * q.x / ( w * w ) ) * exp( - pow( ( q.y - 5.2 ) / 3.4, 2.0 ) ); }      // 내 전조등
  { float el = dot( E, vec3( 0.3333 ) ); E = max( el + ( E - el ) * 1.35, 0.0 ) * ( ax < 4.42 ? 1.7 : 1.4 ); }
  t3Em = diffuseColor.rgb * E;
  // 길바닥에 비치는 것: 가게와 간판(위아래로 길게 번진다), 하늘, 가로등
  float k = ax < 4.42 ? mix( 0.32, 1.0, wet ) : gl; if ( gl > 0.3 ) k = gl; float ty = ( ( R.x < 0.0 ? - 1.0 : 1.0 ) * ${FR.toFixed(1)} - rm.x ) / ( abs( R.x ) < 0.01 ? ( R.x < 0.0 ? - 0.01 : 0.01 ) : R.x ), yh = rm.y + R.y * ty, hh = R.z * ty, fd = 1.0 - smoothstep( 90.0, 190.0, ty );
  float l0 = clamp( log2( ty * 0.05 ), 0.6, 3.0 ); vec4 e1 = t3em( R.x, yh, 1.6, l0 ), e2 = t3em( R.x, yh, 3.6, l0 ), e3 = t3em( R.x, yh, 9.0, 2.0 ); vec3 rf = e1.rgb * 0.42 + e2.rgb * 0.30 + e3.rgb * 0.28;
#ifndef T3_NOD
  if ( wet > 0.02 ) { vec4 w = t3em( R.x, yh, min( hh, 15.5 ), clamp( l0 - 0.8, 0.0, 2.0 ) ); rf = mix( rf, w.rgb + ( 1.0 - w.a ) * 0.06 * vec3( 0.55, 0.75, 1.15 ), wet * 0.75 ); }
#endif
  { float f2 = ax < 4.42 ? 0.05 + 0.95 * pow( 1.0 - nv, 2.6 ) : fr, rl2 = dot( rf, vec3( 0.3333 ) ); rf = max( rl2 + ( rf - rl2 ) * 1.25, 0.0 ); t3Em += rf * fd * f2 * k * 1.25 + vec3( 0.012, 0.014, 0.018 ) * fr * k; }
  { float al = ax < 4.42 ? mix( 0.36, 0.13, wet ) : 0.34, a2 = al * al, tq = ( ${T3_LAMP.h.toFixed(1)} - hz ) / R.z, yq = rm.y + R.y * tq, s = 0.0; for ( int i = 0; i < 2; i ++ ) { float ph = i == 0 ? 0.0 : ${(T3_LAMP.d / 2).toFixed(1)}; vec3 L = vec3( ( i == 0 ? - 1.0 : 1.0 ) * ${T3_LAMP.x.toFixed(2)} - rm.x, floor( ( yq - ph ) / ${T3_LAMP.d.toFixed(1)} + 0.5 ) * ${T3_LAMP.d.toFixed(1)} + ph - rm.y, ${T3_LAMP.h.toFixed(1)} - hz ), I = t3lv( L ); float i0 = length( I ); L = normalize( L ); vec3 H = normalize( L + V ); float nh = max( dot( N, H ), 0.0 ), nl = max( L.z, 0.01 ), q = nh * nh * ( a2 - 1.0 ) + 1.0;
    s += a2 / ( 3.1416 * q * q ) * 0.5 / mix( 2.0 * nl * nv, nl + nv, al ) * ( 0.03 + 0.97 * pow( 1.0 - max( dot( V, H ), 0.0 ), 5.0 ) ) * i0 * nl; }
   t3Em += uLmC * s * ( ax < 4.42 ? 1.0 : 0.35 ); } }`;

  // 건물: 상자 하나의 면마다 가게·창·벽을 계산한다. vQ (면에서 가로 m, 높이 m, 길에서 옆 m, 길 따라 m), vE 카메라에서 그 점까지(면의 오른쪽, 위, 안쪽)
  const BLD_VS = 'attribute vec4 iA, iW, iC, iB, iR; flat varying vec4 vA, vW, vC, vB, vF, vZv; varying vec4 vQ; varying vec3 vE;\n';
  const BLD_BEG = ` vec3 transformed = position; { vec3 s = vec3( length( instanceMatrix[ 0 ].xyz ), length( instanceMatrix[ 1 ].xyz ), length( instanceMatrix[ 2 ].xyz ) ), X = instanceMatrix[ 0 ].xyz / s.x, Z = instanceMatrix[ 2 ].xyz / s.z, w = ( modelMatrix * instanceMatrix * vec4( position, 1.0 ) ).xyz - cameraPosition, l = vec3( dot( w, X ), w.y, dot( w, Z ) ); float sd = iR.z;
  vA = iA; vW = iW; vC = iC; vB = iB; vZv = vec4( mat3( viewMatrix ) * Z, iR.w ); vQ = vec4( 0.0, position.y * s.y, iR.y - sd * position.z * s.z, iR.x - sd * ( position.x + 0.5 ) * s.x );
  if ( normal.z > 0.5 ) { vQ.x = ( position.x + 0.5 ) * s.x; vE = vec3( l.x, l.y, - l.z ); vF = vec4( 0.0, s.x, s.y, sd ); } else if ( normal.x > 0.5 ) { vQ.x = - position.z * s.z; vE = vec3( - l.z, l.y, - l.x ); vF = vec4( 1.0, s.z, s.y, sd ); }
  else if ( normal.x < - 0.5 ) { vQ.x = ( 1.0 + position.z ) * s.z; vE = vec3( l.z, l.y, l.x ); vF = vec4( 2.0, s.z, s.y, sd ); } else if ( normal.z < - 0.5 ) { vQ.x = ( 0.5 - position.x ) * s.x; vE = vec3( - l.x, l.y, l.z ); vF = vec4( 3.0, s.x, s.y, sd ); } else { vQ.x = position.x * s.x; vQ.y = position.z * s.z; vE = vec3( l.x, l.z, 1.0 ); vF = vec4( 4.0, s.x, s.y, sd ); } }`;
  const BLD_PARS = `flat varying vec4 vA, vW, vC, vB, vF, vZv; varying vec4 vQ; varying vec3 vE; uniform mediump sampler2DArray tRm; uniform sampler2D tRk; uniform float uPx; uniform vec3 uLmC; vec3 t3Em, t3Rl; vec4 t3Sg;
const float MT[ 13 ] = float[ 13 ]( 1.0, 1.2, 3.6, 1.8, 1.2, 1.5, 3.4, 4.0, 2.0, 2.4, 1.6, 2.4, 2.0 ); const float UP[ 12 ] = float[ 12 ]( 22.0, 14.0, 23.0, 31.0, 21.0, 28.0, 17.0, 24.0, 15.0, 27.0, 25.0, 22.0 );
// 방 안: 창의 점 p(방 가운데에서 가로, 바닥에서 높이)에서 d 쪽으로 본 상자(반폭, 높이, 깊이)의 벽을 찾아, 창 가운데 눈높이에서 찍은 반 바퀴 사진을 읽는다
vec3 t3room( float k, vec2 p, vec3 d, vec3 b, float cd ) { float tx = ( ( d.x > 0.0 ? b.x : - b.x ) - p.x ) / ( abs( d.x ) < 1e-3 ? 1e-3 : d.x ), ty = ( ( d.y > 0.0 ? b.y : 0.0 ) - p.y ) / ( abs( d.y ) < 1e-3 ? 1e-3 : d.y ), t = max( min( abs( tx ), min( abs( ty ), b.z / d.z ) ), 0.0 ); vec3 q = vec3( p.x + d.x * t, p.y + d.y * t - 1.55, d.z * t + 0.35 ); float r = length( q );
 vec2 u = vec2( atan( q.x, q.z ) * 0.31830989 + 0.5, 0.5 - atan( q.y, length( q.xz ) ) * 0.38197186 ); vec3 e = pow( textureLod( tRm, vec3( clamp( u, 0.004, 0.996 ), k ), log2( max( ( cd + t ) * uPx * 163.0 / r, 0.5 ) ) ).rgb, vec3( 2.2 ) ); return e / ( 1.02 - e ); }\n`;
  const BLD_MAP = `
 int fc = int( vF.x + 0.5 ), ly = int( vA.y + 0.5 ); float W = vF.y, sd = vF.w, u = vQ.x, v = vQ.y, sde = fract( vA.x ), nF = floor( vA.x ), fh = vA.z, cd = length( vE ), Hg = vA.w > 0.5 ? ${HG.toFixed(1)} : 0.0, vv = v - Hg, nS = fc == 0 ? vA.w : 0.0, front = step( abs( vQ.z ), 12.5 ); vec2 gx = dFdx( vQ.xy ), gy = dFdy( vQ.xy ); float wx = max( abs( gx.x ) + abs( gy.x ), 1e-4 ), wy = max( abs( gx.y ) + abs( gy.y ), 1e-4 );
 vec3 d = vE / cd; float ci = max( d.z, 0.0 ); d.z = max( d.z, 0.035 ); vec2 sl = d.xy / d.z; float mt = MT[ ly ]; t3Sg = vec4( gx.x, - gx.y, gy.x, - gy.y ) / mt; vec3 uv = vec3( u / mt + sde * 7.0, - v / mt, float( ly ) ); vec2 nw = vec2( u + sde * 61.0 + vQ.w * 0.1, v );
 vec3 al = textureGrad( tSA, uv, t3Sg.xy, t3Sg.zw ).rgb * 5.0 * vC.rgb; t3Rl.xy = ( textureGrad( tSB, uv, t3Sg.xy, t3Sg.zw ).rg * 2.0 - 1.0 ) * 1.1; vec4 n1 = texture2D( tRk, nw / 21.0 ), n2 = texture2D( tRk, nw * vec2( 0.55, 0.045 ) ); al *= ( 0.74 + 0.5 * n1.g ) * ( 0.78 + 0.44 * n2.g ); t3Em = vec3( 0.0 );
 if ( ly == 0 ) al *= 1.0 - 0.55 * max( bx( mod( u, 1.2 ), 0.0, 0.014, wx ), bx( mod( vv, fh * 0.5 ), 0.0, 0.014, wy ) );
 float cov = 0.0, fr = 0.0; vec3 ic = vec3( 0.0 ), fcol = vec3( 0.03, 0.031, 0.033 ); float bay = vW.x, ww = vW.y, y0 = vW.z, y1 = vW.w, pn = vC.w; if ( fc > 0 ) { bay = 4.6; ww = 1.1; y0 = 1.0; y1 = 2.2; pn = 1.0; }
 if ( fc == 4 ) { al = vec3( 0.10 ); t3Rl.xy = vec2( 0.0 ); }
 else if ( nS > 0.5 && v < Hg ) {      // 1층 가게
  float pw = 0.32, sw = ( W - 2.0 * pw ) / nS, s = ( u - pw ) / sw, si = clamp( floor( s ), 0.0, nS - 1.0 ), x = ( s - si ) * sw, cell = vB[ int( si ) ], hs = h1( vec3( si, sde * 91.0, 5.0 ) ), hc = fract( hs * 31.7 ); vec3 g = textureGrad( tSA, vec3( u, - v, 0.0 ), vec2( gx.x, - gx.y ), vec2( gy.x, - gy.y ) ).rgb * 5.0;
  al = g * mix( vec3( 0.055, 0.056, 0.06 ), vC.rgb, step( 0.55, sde ) ) * ( 1.0 - 0.5 * bx( mod( v, 0.7 ), 0.0, 0.012, wy ) ); if ( v > 2.92 ) al = mix( al, vec3( 0.035 ), 0.7 );
  fcol = hc < 0.45 ? vec3( 0.028, 0.029, 0.031 ) : hc < 0.75 ? vec3( 0.30, 0.31, 0.32 ) : vec3( 0.16, 0.085, 0.042 ); float a0 = 0.10, a1 = sw - 0.10; y1 = 2.88;
  if ( cell < - 0.5 ) { float k = bx( x, a0, a1, wx ) * bx( v, 0.0, y1, wy ), f = fract( v / 0.085 ), w = smoothstep( 0.12, 0.42, wy / 0.085 ); al = mix( al, vec3( 0.23, 0.235, 0.24 ) * ( 0.75 + 0.5 * n1.g ) * mix( 0.62 + 0.55 * f, 0.9, w ), k ); t3Rl = vec3( 0.0, mix( ( f - 0.5 ) * 0.9, 0.0, w ) * k, 1.0 ); }      // 내린 셔터
  else { cov = bx( x, a0, a1, wx ) * bx( v, 0.03, y1, wy ) * step( pw, u ) * step( u, W - pw ); if ( cov > 0.003 ) { float px = x + sl.x * 0.17, py = v + sl.y * 0.17, dw = sw > 4.6 ? 1.7 : 0.95, dx = hs < 0.4 ? a0 + 0.12 : hs < 0.75 ? a1 - 0.12 - dw : ( sw - dw ) * 0.5, idr = step( dx, px ) * step( px, dx + dw ), n = max( 1.0, floor( ( sw - 0.2 ) / 1.5 + 0.5 ) ), pl = ( sw - 0.2 ) / n;
    fr = 1.0 - bx( px, a0 + 0.055, a1 - 0.055, wx ) * bx( py, 0.05, y1 - 0.07, wy ); fr = max( fr, max( bx( px, dx - 0.045, dx + 0.02, wx ), bx( px, dx + dw - 0.02, dx + dw + 0.045, wx ) ) ); fr = max( fr, bx( py, 2.18, 2.25, wy ) * max( idr, step( 0.5, fract( hs * 7.3 ) ) ) );
    fr = max( fr, idr > 0.5 ? max( bx( py, 0.03, 0.16, wy ), dw > 1.2 ? bx( px, dx + dw * 0.5 - 0.035, dx + dw * 0.5 + 0.035, wx ) : 0.0 ) : max( bx( mod( px - a0 + 0.025, pl ), 0.0, 0.05, wx ), step( py, 0.42 ) * step( 0.35, fract( hs * 13.1 ) ) ) );
    float hd = idr * bx( py, 0.75, 1.45, wy ) * max( bx( px, dx + dw - 0.17, dx + dw - 0.135, wx ), dw > 1.2 ? bx( abs( px - dx - dw * 0.5 ), 0.09, 0.125, wx ) : 0.0 ); fcol = mix( fcol, vec3( 0.55 ), hd ); fr = max( fr, hd );
    ic = t3room( floor( cell ), vec2( px - sw * 0.5, py ), d, vec3( sw * 0.5 - 0.06, 2.95, 6.5 ), cd ) * ( 0.55 + 1.1 * fract( cell ) ); ic = mix( ic, vec3( dot( ic, vec3( 0.3333 ) ) ) * vec3( 0.92, 0.96, 1.0 ) + 0.05, 0.45 * bx( py, 0.95, 1.14, wy ) * step( 0.5, fract( hs * 23.9 ) ) ); ic *= 0.66; ic /= 1.0 + 0.24 * ic; } } }      // 유리에 붙인 불투명 띠
 else if ( vv > 0.0 && ww > 0.01 ) {      // 위층 창
  float fl = floor( vv / fh ), y = vv - fl * fh, nb = floor( ( W - 0.4 ) / bay ), x0 = ( W - nb * bay ) * 0.5, b = floor( ( u - x0 ) / bay ), x = u - x0 - b * bay, a0 = ( bay - ww ) * 0.5, a1 = a0 + ww; cov = bx( x, a0, a1, wx ) * bx( y, y0, y1, wy ) * step( - 0.5, b ) * step( b, nb - 0.5 ) * step( fl, nF - 0.5 );
  if ( cov > 0.003 ) { float rc = ww > bay * 0.9 ? 0.05 : 0.14, px = x + sl.x * rc, py = y + sl.y * rc, ft = 0.05, pl = ww / pn, nr = max( 1.0, floor( 5.0 / bay + 0.5 ) ), ri = floor( b / nr ), hr = h1( vec3( fl + 3.0, ri + float( fc ) * 17.0, sde * 97.0 ) ), hq = fract( hr * 57.3 ), hf = h1( vec3( fl, 3.3, sde * 31.0 ) );
   fr = 1.0 - bx( px, a0 + ft, a1 - ft, wx ) * bx( py, y0 + ft, y1 - ft, wy ); if ( pn > 1.5 ) fr = max( fr, bx( mod( px - a0 + ft * 0.5, pl ), 0.0, ft, wx ) ); if ( rc > 0.1 ) fcol = hf < 0.5 ? vec3( 0.42 ) : vec3( 0.05 );
   if ( hr < vZv.w * ( fc > 0 ? 0.6 : 0.5 + hf ) ) { vec3 tn = fract( hr * 173.0 ) < 0.55 ? vec3( 1.06, 0.95, 0.78 ) : vec3( 0.93, 1.0, 1.05 ); float gn = 0.35 + 0.9 * fract( hr * 391.0 ), cx = px + ( b - ri * nr - nr * 0.5 ) * bay;
    if ( hq < 0.38 || nS < 0.5 ) { float w = 0.62 + 0.38 * sin( px * 26.0 + 2.0 * sin( px * 7.0 ) ); ic = tn * vec3( 1.0, 0.90, 0.74 ) * ( hq < 0.2 ? 0.17 + 0.14 * w : 0.26 + 0.10 * step( 0.5, fract( py * 14.0 ) ) ) * gn; ic *= 0.75 + 0.5 * smoothstep( y0, y1, py ); }      // 커튼·블라인드
    else ic = t3room( UP[ int( fract( hr * 733.0 ) * 11.99 ) ], vec2( cx, py ), d, vec3( nr * bay * 0.5, fh - 0.3, 5.0 ), cd ) * tn * gn * 0.8; }
   else ic = vec3( 0.004, 0.005, 0.007 ); } }
 else if ( Hg == 0.0 && vv < 0.0 ) al *= 0.6;
 if ( v > vF.z - 0.16 && fc < 4 ) al = mix( al, vec3( 0.32, 0.32, 0.31 ), 0.6 );      // 옥상 난간의 갓
 if ( fc < 4 ) { if ( cov > 0.003 ) { float F0 = 0.045 + 0.955 * pow( 1.0 - ci, 5.0 ), tt = 20.4 / d.z, h2 = v + d.y * tt; vec3 X = cross( mat3( viewMatrix ) * vec3( 0.0, 1.0, 0.0 ), vZv.xyz ), Y = mat3( viewMatrix ) * vec3( 0.0, 1.0, 0.0 ), rw; vec3 ex = fc == 0 ? X : fc == 1 ? - vZv.xyz : fc == 2 ? vZv.xyz : - X, ez = fc == 0 ? vZv.xyz : fc == 1 ? X : fc == 2 ? - X : - vZv.xyz;
    vec3 rf = envR( ( vec4( ex * d.x + Y * d.y + ez * d.z, 0.0 ) * viewMatrix ).xyz, 0.12 ); if ( fc == 0 && front > 0.5 ) { vec4 o = t3em( - sd, vQ.w - sd * d.x * tt, min( h2, 15.5 ), clamp( log2( tt * 0.04 ), 0.0, 3.0 ) ); rf = mix( rf, o.rgb + 0.015, o.a * ( 1.0 - smoothstep( 13.0, 16.0, h2 ) ) * ( 1.0 - smoothstep( 120.0, 260.0, tt ) ) ); }
    t3Em += cov * ( 1.0 - fr ) * mix( ic, rf, min( F0, 0.72 ) ); al = mix( al, mix( vec3( 0.008 ), fcol, fr ), cov ); t3Rl = mix( t3Rl, vec3( 0.0, 0.0, 1.0 ), cov ); }
  if ( front > 0.5 ) { vec3 q = t3em( sd, vQ.w, 3.5, 1.2 ).rgb; t3Em += al * q * exp( - abs( v - 3.45 ) * 0.9 ) * 0.4; } }      // 간판이 벽을 비추는 빛
 t3Rl.z = sqrt( max( 0.05, 1.0 - dot( t3Rl.xy, t3Rl.xy ) ) ); diffuseColor.rgb = al;
`;
  const BLD_NOR = `#include <normal_fragment_maps>
#ifndef T3_NOD
 if ( vF.x < 3.5 ) normal = t3rel( - vViewPosition, normal, t3Sg, t3Rl );
#endif
 { vec3 A, B; t3lamps( vec3( vQ.z, vQ.w, vQ.y ), A, B ); vec3 Y = mat3( viewMatrix ) * vec3( 0.0, 1.0, 0.0 ), X = cross( Y, vZv.xyz ); t3Lr = - vF.w * ( vZv.xyz * A.x + X * A.y ) + Y * A.z; t3Ld = - vF.w * ( vZv.xyz * B.x + X * B.y ) + Y * B.z; if ( abs( vQ.z ) > 13.0 || vF.x > 3.5 ) t3Lr = t3Ld = vec3( 0.0 ); }`;

  /* --- 재질과 도형 (한 번만) --- */
  function make(T) {
    if (made) return; made = true; const P = T.pgU();
    { const f = T.matFl = new THREE.MeshLambertMaterial({ color: 0xffffff }); f.customProgramCacheKey = () => 't3nf' + (T.q > 1 ? 1 : 0); f.defines = { T3_LPX: 1 };
      f.onBeforeCompile = sh => { Object.assign(sh.uniforms, U, { tPA: P.tPA, uPA: P.uRA, tMac: U.tMac, tRk: T.rkT, uRkO: T.rkO, uLmC: U.uLmC }); sh.vertexShader = FLOOR_VS + sh.vertexShader.replace('#include <begin_vertex>', '#include <begin_vertex>\n vRd = vec4( aRd.xyz, normal.y < 0.5 ? 1.0 : 0.0 ); vHd = vec2( cos( aRd.w ), sin( aRd.w ) );').replace('#include <project_vertex>', '#include <project_vertex>\n vT3w = ( modelMatrix * vec4( transformed, 1.0 ) ).xz;');
        sh.fragmentShader = 'varying vec4 vRd; varying vec2 vHd, vT3w; uniform sampler2D tPA, tMac, tRk; uniform vec3 uPA, uLmC; uniform vec2 uRkO; uniform vec4 uHd; vec3 t3Em;\n' + RD + T3City.REL + T3_PG_FN + sh.fragmentShader.replace('#include <map_fragment>', FLOOR_MAP).replace('#include <normal_fragment_maps>', FLOOR_NOR).replace('#include <emissivemap_fragment>', EMI); }; }
    { const g = new THREE.BufferGeometry(), p = [], nr = [], ix = [], quad = (a, b, c, d, n) => { const k = p.length / 3; p.push(...a, ...b, ...c, ...d); for (let i = 0; i < 4; i++) nr.push(...n); ix.push(k, k + 1, k + 2, k, k + 2, k + 3); }, h = 0.5;
      quad([-h, 0, 0], [h, 0, 0], [h, 1, 0], [-h, 1, 0], [0, 0, 1]); quad([h, 0, 0], [h, 0, -1], [h, 1, -1], [h, 1, 0], [1, 0, 0]); quad([-h, 0, -1], [-h, 0, 0], [-h, 1, 0], [-h, 1, -1], [-1, 0, 0]); quad([h, 0, -1], [-h, 0, -1], [-h, 1, -1], [h, 1, -1], [0, 0, -1]); quad([-h, 1, 0], [h, 1, 0], [h, 1, -1], [-h, 1, -1], [0, 1, 0]);
      g.setAttribute('position', new THREE.Float32BufferAttribute(p, 3)); g.setAttribute('normal', new THREE.Float32BufferAttribute(nr, 3)); g.setIndex(ix); const N = 760, A = T.ntA = {}; for (const k of ['iA', 'iW', 'iC', 'iB', 'iR']) g.setAttribute(k, A[k] = new THREE.InstancedBufferAttribute(new Float32Array(N * 4), 4));
      const m = T.matBd = new THREE.MeshLambertMaterial(); m.defines = { T3_LPX: 1 }; m.customProgramCacheKey = () => 't3nb' + (T.q > 1 ? 1 : 0);
      m.onBeforeCompile = sh => { Object.assign(sh.uniforms, U, { tRk: T.rkT, tEnv: T3Man.env.tEnv, uEaz: T3Man.env.uEaz }); sh.vertexShader = BLD_VS + sh.vertexShader.replace('#include <begin_vertex>', BLD_BEG); sh.fragmentShader = BLD_PARS + RD + T3City.ENV + T3City.REL + sh.fragmentShader.replace('#include <map_fragment>', BLD_MAP).replace('#include <normal_fragment_maps>', BLD_NOR).replace('#include <emissivemap_fragment>', EMI).replace('#include <aomap_fragment>', ' reflectedLight.indirectDiffuse *= abs( vQ.z ) < 13.0 ? 0.42 + 0.33 * exp( - vQ.y * 0.22 ) : 0.45;'); };
      const M = T.bldM = new THREE.InstancedMesh(g, m, N); M.frustumCulled = M.matrixAutoUpdate = false; M.count = 0; M.renderOrder = -42; T.scene.add(M); }
    { const g = new THREE.BufferGeometry(), p = [], uv = [], ix = [], quad = (a, b, c, d, t) => { const k = p.length / 3; p.push(...a, ...b, ...c, ...d); uv.push(...(t ? [0, 1, 1, 1, 1, 0, 0, 0] : [-1, -1, -1, -1, -1, -1, -1, -1])); ix.push(k, k + 1, k + 2, k, k + 2, k + 3); }, h = 0.5;
      quad([-h, -h, h], [h, -h, h], [h, h, h], [-h, h, h], 1); quad([h, -h, -h], [-h, -h, -h], [-h, h, -h], [h, h, -h], 1); quad([h, -h, h], [h, -h, -h], [h, h, -h], [h, h, h]); quad([-h, -h, -h], [-h, -h, h], [-h, h, h], [-h, h, -h]); quad([-h, h, h], [h, h, h], [h, h, -h], [-h, h, -h]); quad([-h, -h, -h], [h, -h, -h], [h, -h, h], [-h, -h, h]);
      g.setAttribute('position', new THREE.Float32BufferAttribute(p, 3)); g.setAttribute('uv', new THREE.Float32BufferAttribute(uv, 2)); g.setIndex(ix); const N = 620; g.setAttribute('iS', T.ntS = new THREE.InstancedBufferAttribute(new Float32Array(N * 2), 2));
      const m = T.matSg = new THREE.MeshBasicMaterial(); m.customProgramCacheKey = () => 't3ns';
      m.onBeforeCompile = sh => { sh.uniforms.tSg = U.tSg; sh.vertexShader = 'attribute vec2 iS; varying vec4 vS;\n' + sh.vertexShader.replace('#include <begin_vertex>', '#include <begin_vertex>\n { float k = iS.x, w = step( 23.5, k ); k -= 24.0 * w; vec2 o = w > 0.5 ? vec2( k / 16.0, 0.75 ) : vec2( mod( k, 2.0 ) * 0.5, floor( k * 0.5 + 0.01 ) / 16.0 ), z = w > 0.5 ? vec2( 0.0625, 0.25 ) : vec2( 0.5, 0.0625 ); vS = vec4( o + ( 0.004 + 0.992 * uv ) * z, step( 0.0, uv.x ), iS.y ); }');
        sh.fragmentShader = 'uniform sampler2D tSg; varying vec4 vS;\n' + sh.fragmentShader.replace('#include <map_fragment>', ' { vec3 e = pow( texture2D( tSg, vS.xy ).rgb, vec3( 2.2 ) ); diffuseColor.rgb = vS.z > 0.99 ? e / ( 1.02 - e ) * vS.w : vec3( 0.016, 0.017, 0.02 ); }'); };
      const M = T.sgnM = new THREE.InstancedMesh(g, m, N); M.frustumCulled = M.matrixAutoUpdate = false; M.count = 0; M.renderOrder = -48; T.scene.add(M); }
  }
  // 방 사진 32칸 → 배열 텍스처
  function roomArr() {
    const im = T3Photo.im('city/rooms.webp'), w = im.width / 4, h = im.height / 8, c = document.createElement('canvas'); c.width = im.width; c.height = im.height; const g = c.getContext('2d', T3_RD); g.drawImage(im, 0, 0); const s = g.getImageData(0, 0, im.width, im.height).data, D = new Uint8Array(w * h * 4 * 32), R = im.width * 4;
    for (let k = 0; k < 32; k++) for (let y = 0; y < h; y++) { const a = ((k >> 2) * h + y) * R + (k & 3) * w * 4; D.set(s.subarray(a, a + w * 4), (k * h + y) * w * 4); }
    const t = new THREE.DataArrayTexture(D, w, h, 32); t.format = THREE.RGBAFormat; t.generateMipmaps = true; t.minFilter = THREE.LinearMipmapLinearFilter; t.magFilter = THREE.LinearFilter; t.needsUpdate = true; return t;
  }
  const files = () => FILES;
  // 코스가 정해질 때(photoGround 가 부른다)
  function set(T, rt, ph) {
    on = !!ph && rt.def.theme === 'night'; if (T.bldM) T.bldM.visible = T.sgnM.visible = on; if (!on) return;
    if (!U.uLmC) { U.uLmC = { value: { x: 1, y: 1, z: 1 } }; U.tMac = { value: null }; U.tSg = { value: null }; } make(T);
    if (!U.tSA.value) { const [a, b] = T3City.arr(LAY); U.tSA.value = a; U.tSB.value = b; U.tRm.value = roomArr(); U.tSg.value = T3Photo.tex('city/signs.webp', { wrap: 0, an: 8 }); }
    U.uLen.value = rt.n * SEG; T.pgU().tPA.value = T3Photo.tex('ground/asphalt.webp', { srgb: 1, an: T.mobile || T.lite ? 2 : 6 }); { const m = T3_GM.asphalt; T.pgU().uRA.value.set(1 / m[0], 1 / m[1], 1 / m[2]); } if (!T.rkT.value) T.rkT.value = T.rockTex();
  }
  // 단계가 바뀌면 정의를 다시 건다(quality → gdDef 가 부른다)
  function def(T) { if (!made) return; for (const m of [T.matFl, T.matBd]) { m.defines = Object.assign({ T3_LPX: 1 }, T.q > 1 ? { T3_NOD: 1 } : {}); m.needsUpdate = true; } }

  /* --- 건물과 간판의 자리 (코스마다 한 번) --- */
  function layout(T) {
    const rt = T.rt, pc = T.pc, n = pc.n, len = n * SEG, r = rng(hashStr(rt.id) + 401), J = T3Photo.im('city/city.json'), B = [], S = [], pt = { x: 0, y: 0, z: 0, h: 0, g: 0 }, o = { x: 0, z: 0 }, E = [new Float32Array(NC * 16 * 4), new Float32Array(NC * 16 * 4)], jit = () => 0.88 + 0.24 * r(), pick = a => a[Math.floor(r() * a.length)];
    const SW = STY.flatMap((s, i) => Array(s.k).fill(i));
    // 상자 하나: side 쪽, 길 따라 z, 앞면까지 lat, 폭 w, 깊이 d, 높이 h, 밑 y0
    const box = (side, z, lat, w, d, h, y0, P) => {
      const i = ((Math.floor(z / SEG) % n) + n) % n; T.at(((z % len) + len) % len, pt); const c = Math.cos(pt.h), s = Math.sin(pt.h), k = pc.ks[i], om = side * lat, x = pt.x + c * om, zz = pt.z + s * om, zx = -side * c, zz2 = -side * s, xx = zz2 * 1, xz = -zx, wx = Math.max(2, w * (1 - k * om)), y = pt.y + y0;      // 앞면이 보는 쪽(길 가운데) = (zx, zz2), 오른쪽 = (xx, xz)
      const b = { i, side, z: ((z % len) + len) % len, lat, x, y, zz, w: wx, h, m: [xx * wx, 0, xz * wx, 0, 0, h, 0, 0, zx * d, 0, zz2 * d, 0], X: [xx, xz], Z: [zx, zz2], iA: [P.nf + 0.02 + 0.95 * r(), P.l, P.f, P.ns || 0], iW: P.w ? P.w.slice(0, 4) : [1, 0, 0, 0], iC: [...P.c, P.w ? P.w[4] : 1], iB: P.b || [-1, -1, -1, -1], iR: [0, om, side, P.p || 0] };
      b.iR[0] = b.z + side * wx * 0.5; B.push(b); return b;
    };
    // 간판: 건물 b 의 앞면에서 가로 u(m, 가운데에서), 높이 v, 앞으로 q. up 이면 길 쪽으로 튀어나온 세로 간판
    const sign = (b, u, v, q, w, h, t, cell, g, up) => { const X = b.X, Z = b.Z, x = b.x + X[0] * u + Z[0] * q, z = b.zz + X[1] * u + Z[1] * q; S.push({ i: b.i, x, y: b.y + v, zz: z, m: up ? [-Z[0] * w, 0, -Z[1] * w, 0, 0, h, 0, 0, X[0] * t, 0, X[1] * t, 0] : [X[0] * w, 0, X[1] * w, 0, 0, h, 0, 0, Z[0] * t, 0, Z[1] * t, 0], s: [cell, g] }); };
    // 띠 그림: 길 따라 a~b m, 높이 h0~h1 m 에 빛 c
    const emit = (side, a, b, h0, h1, c, full) => { const e = E[side > 0 ? 1 : 0]; for (let q = Math.floor(a / len * NC); q <= Math.floor(b / len * NC); q++) { const i = ((q % NC) + NC) % NC, x0 = q * len / NC, x1 = x0 + len / NC, k = Math.max(0, Math.min(b, x1) - Math.max(a, x0)) / (x1 - x0); for (let y = Math.max(0, Math.floor(h0)); y < Math.min(16, Math.ceil(h1)); y++) { const f = k * Math.max(0, Math.min(h1, y + 1) - Math.max(h0, y)), w = (y * NC + i) * 4; for (let t = 0; t < 3; t++) e[w + t] += c[t] * f; if (full) e[w + 3] += f; } } };
    for (const side of [-1, 1]) {
      const L = []; let s = 0, last = -1; while (s < len - 9) { const w = 8 + Math.floor(r() * r() * 19) * 0.6, g = r() < 0.13 ? 3 + r() * 1.6 : 0; L.push([w, g]); s += w + g; } const k = len / s; let z = 0;
      for (const [w0, g0] of L) {
        const w = w0 * k, zc = z + w / 2, big = g3noise(zc / 260 + 3.1, side * 4.7), nf = Math.max(1, Math.min(8, Math.round(1.2 + big * 5.2 + r() * 2.2))), st = STY[pick(SW)], ns = w < 8.8 ? 1 : w < 14.2 ? 2 : 3, back = r() < 0.22 ? 0.35 + r() * 0.5 : 0, b4 = [-1, -1, -1, -1], q4 = [0, 0, 0, 0]; z += w + g0 * k;
        for (let q = 0; q < ns; q++) { let t = Math.floor(r() * 24); if (t === last) t = (t + 7) % 24; last = t; q4[q] = t; if (r() > 0.10) b4[q] = pick(SHOP[t]) + 0.12 + 0.76 * r(); }
        const h = HG + nf * st.f + 0.9 + r() * 0.5, b = box(side, zc, FR + back, w, 12 + r() * 4, h, 0, { nf, l: st.l, f: st.f, c: st.c.map(x => x * jit()), w: st.w, p: st.p, ns, b: b4 }), W = b.w, sw = (W - 0.64) / ns, ya = b.z - W / 2, yb = b.z + W / 2;
        emit(side, ya, yb, 0, h, [0, 0, 0], 1); emit(side, ya, yb, HG, h, [1, 0.92, 0.80].map(x => x * st.p * 0.26 * st.w[1] / st.w[0]));
        for (let q = 0; q < ns; q++) { const u = -W / 2 + 0.32 + sw * (q + 0.5), yc = b.z - side * u, cl = b4[q] < 0, g = 1.0 + 0.7 * r(), rc = cl ? null : J.rooms[Math.floor(b4[q])], sm = J.signs[q4[q]]; if (rc) emit(side, yc - sw / 2 + 0.15, yc + sw / 2 - 0.15, 0.1, 2.9, rc.map(x => x * 0.62 * (0.55 + 1.1 * (b4[q] % 1))));
          const wd = Math.min(sw - 0.24, 6.2), hd = Math.min(0.92, wd / 6.6); if (cl && r() < 0.6) sign(b, u, 3.42, 0.13, wd, hd, 0.24, q4[q], 0.05); else { sign(b, u, 3.42, 0.13, wd, hd, 0.24, q4[q], g); emit(side, yc - wd / 2, yc + wd / 2, 3.42 - hd / 2, 3.42 + hd / 2, sm.map(x => x * g)); } }
        for (let f = 1; f < Math.min(nf, 4); f++) if (r() < 0.34) { const t = Math.floor(r() * 24), wd = Math.min(W * 0.55, 3.4 + r() * 1.6), u = (r() - 0.5) * (W - wd - 0.6), y = HG + f * st.f + 0.18, g = 0.9 + 0.6 * r(); sign(b, u, y, 0.08, wd, wd / 8, 0.14, t, g); emit(side, b.z - side * u - wd / 2, b.z - side * u + wd / 2, y - 0.3, y + 0.3, J.signs[t].map(x => x * g)); }
        if (nf > 1) for (const e of [-1, 1]) if (r() < 0.42) { const m = Math.min(3, Math.max(1, Math.floor((nf * st.f - 0.6) / 2.9))); for (let q = 0; q < m; q++) if (r() < 0.75) sign(b, e * (W / 2 - 0.35), HG + 2.0 + q * 2.8, 0.60, 0.66, 2.64, 0.2, 24 + Math.floor(r() * 16), 0.8 + 0.6 * r(), 1); }      // 튀어나온 세로 간판
        if (r() < 0.45) box(side, zc + (r() - 0.5) * w * 0.4, FR + back + 3 + r() * 3, 3 + r() * 2.4, 3 + r() * 2, 2.6 + r() * 0.8, h - 0.4, { nf: 0, l: 6, f: 3, c: [.24, .235, .225] });      // 옥탑
      } }
    // 뒷줄 건물과 먼 고층 아파트·사무실: 어느 길에서도 충분히 떨어진 곳에만
    const clear = (x, z, d) => { for (let i = 0; i < n; i += 5) { const a = pc.px[i] - x, c = pc.pz[i] - z; if (a * a + c * c < d * d) return false; for (const s of [-1, 1]) { const e = a + s * pc.dx, f = c + s * pc.dz; if (e * e + f * f < d * d) return false; } } return true; };
    for (const side of [-1, 1]) for (const [l0, l1, st, w0, w1, f0, f1, q] of [[30, 38, 21, 13, 21, 5, 11, 0.8], [50, 74, 30, 16, 30, 8, 18, 0.7], [95, 170, 44, 22, 44, 14, 27, 0.75]]) for (let z = r() * st; z < len - st * 0.4; z += st * (0.8 + 0.4 * r())) { if (r() > q) continue; const lat = l0 + r() * (l1 - l0), i = Math.floor(z / SEG) % n; T.xz(i, side * (lat + 6), o); if (!clear(o.x, o.z, Math.min(lat - 1, 46))) continue;
      const w = w0 + r() * (w1 - w0), nf = Math.round(f0 + r() * (f1 - f0)), P = l0 > 40 && r() < 0.62 ? APT : r() < 0.5 ? OFF : STY[pick(SW)], c = P === APT ? pick([[.50, .49, .46], [.46, .42, .36], [.42, .44, .46], [.52, .50, .44]]) : P.c; T.xz(i, side * lat, o); const b = box(side, z, lat, w, P === APT ? 12 : 14 + r() * 8, nf * P.f + 1.4, 0, { nf, l: P.l, f: P.f, c: c.map(x => x * jit()), w: P.w, p: P.p }); b.x = o.x; b.zz = o.z; b.back = 1; }
    B.sort((a, b) => (a.back | 0) - (b.back | 0) || a.i - b.i); S.sort((a, b) => a.i - b.i); const D = new Uint8Array(NC * 16 * 4 * 2); for (let s = 0; s < 2; s++) for (let q = 0; q < NC * 16 * 4; q++) D[s * NC * 16 * 4 + q] = Math.round(255 * (q % 4 === 3 ? Math.min(1, E[s][q]) : Math.sqrt(Math.min(4, E[s][q]) / 4)));
    return { B, S, nf: B.findIndex(b => b.back), D };
  }
  const get = T => { const t = T.rt.t3; if (!t.city) t.city = layout(T); if (T.ntEm !== t.city) { T.ntEm = t.city; if (U.tEm.value) U.tEm.value.dispose(); const x = U.tEm.value = new THREE.DataArrayTexture(t.city.D, NC, 16, 2); x.format = THREE.RGBAFormat; x.wrapS = THREE.RepeatWrapping; x.generateMipmaps = true; x.minFilter = THREE.LinearMipmapLinearFilter; x.magFilter = THREE.LinearFilter; x.needsUpdate = true; } return t.city; };
  // 보이는 건물과 간판을 가까운 것부터 채운다(fill 이 10 m 마다 부른다)
  function fill(T, camSeg) {
    const C = get(T), pc = T.pc, n = pc.n, bw = T.finB | 0, lo = camSeg - (bw ? 170 : 12), M = T.bldM, a = M.instanceMatrix.array, A = T.ntA, G = T.sgnM, ga = G.instanceMatrix.array, gs = T.ntS.array; let w = 0, g = 0; const lap = Math.floor(lo / n);
    const run = (L, i0, i1, far, put) => { let s = i0; const b0 = lo - lap * n; while (s < i1 && L[s].i < b0) s++; for (let q = 0; q < i1 - i0; q++) { let k = s + q, l = lap; if (k >= i1) { k -= i1 - i0; l++; } const j = L[k].i + l * n; if (j > camSeg + far) break; put(L[k], l * pc.dx - T.ox, l * pc.dz - T.oz); } };
    const pb = (b, dx, dz) => { if (w >= 760) return; const u = w * 16, v = w * 4; for (let t = 0; t < 12; t++) a[u + t] = b.m[t]; a[u + 12] = b.x + dx; a[u + 13] = b.y; a[u + 14] = b.zz + dz; a[u + 15] = 1; for (const k in A) { const s = b[k], d = A[k].array; d[v] = s[0]; d[v + 1] = s[1]; d[v + 2] = s[2]; d[v + 3] = s[3]; } w++; };
    const far = bw === 2 ? 20 : 330; run(C.B, 0, C.nf, far, pb); run(C.B, C.nf, C.B.length, bw === 2 ? 40 : 460, pb);
    run(C.S, 0, C.S.length, bw === 2 ? 20 : 190, (s, dx, dz) => { if (g >= 620) return; const u = g * 16; for (let t = 0; t < 12; t++) ga[u + t] = s.m[t]; ga[u + 12] = s.x + dx; ga[u + 13] = s.y; ga[u + 14] = s.zz + dz; ga[u + 15] = 1; gs[g * 2] = s.s[0]; gs[g * 2 + 1] = s.s[1]; g++; });
    M.count = w; T.up(M.instanceMatrix, w); for (const k in A) T.up(A[k], w); G.count = g; T.up(G.instanceMatrix, g); T.up(T.ntS, g);
  }
  // 바닥 한 덩이(100 m)의 도형
  function floor(T, c) {
    const rt = T.rt, pc = T.pc, n = pc.n, j0 = c * T3_CH, lap0 = Math.floor(j0 / n), i0 = j0 - lap0 * n, ax = pc.px[i0] + lap0 * pc.dx, az = pc.pz[i0] + lap0 * pc.dz, R = T3_CH + 1, o = { x: 0, z: 0 };
    const V = [[-4.42, 0, 0], [4.42, 0, 0], [4.42, -0.03, 1], [4.42, 0.14, 1], [4.42, 0.14, 0], [10.6, 0.14, 0], [70, 0.10, 0], [-4.42, -0.03, 2], [-4.42, 0.14, 2], [-4.42, 0.14, 0], [-10.6, 0.14, 0], [-70, 0.10, 0]], K = V.length, p = new Float32Array(R * K * 3), nr = new Float32Array(R * K * 3), rd = new Float32Array(R * K * 4), ix = [];
    for (let r = 0; r < R; r++) { const j = j0 + r, lap = Math.floor(j / n), i = j - lap * n, h = pc.hd[i], y = rt.elev[i], g = rt.grade[i] || 0, il = 1 / Math.hypot(g, 1);
      for (let k = 0; k < K; k++) { const [om, dy, f] = V[k], w = r * K + k; T.xz(i, om, o); p[w * 3] = o.x + lap * pc.dx - ax; p[w * 3 + 1] = y + dy + (k < 2 ? 0.02 : 0); p[w * 3 + 2] = o.z + lap * pc.dz - az; if (f) { const s = f === 1 ? -1 : 1; nr[w * 3] = Math.cos(h) * s; nr[w * 3 + 2] = Math.sin(h) * s; } else { nr[w * 3] = -Math.sin(h) * g * il; nr[w * 3 + 1] = il; nr[w * 3 + 2] = Math.cos(h) * g * il; } rd[w * 4] = om; rd[w * 4 + 1] = (j - lap0 * n) * SEG; rd[w * 4 + 2] = Math.max(0, dy); rd[w * 4 + 3] = h; }
      if (r < R - 1) { const a = r * K, q = (x, y) => ix.push(a + x, a + y, a + x + K, a + y, a + y + K, a + x + K); q(0, 1); q(2, 3); q(4, 5); q(5, 6); q(8, 7); q(10, 9); q(11, 10); } }
    const g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.BufferAttribute(p, 3)); g.setAttribute('normal', new THREE.BufferAttribute(nr, 3)); g.setAttribute('aRd', new THREE.BufferAttribute(rd, 4)); g.setIndex(ix);
    const G = new THREE.Group(), m = new THREE.Mesh(g, T.matFl); m.receiveShadow = true; m.renderOrder = -45; m.frustumCulled = true; G.add(m); G.userData.ax = ax; G.userData.az = az; for (const q of [G, m]) q.matrixAutoUpdate = false; T.put(G); return G;
  }
  // 장마다: 가까운 가로등 열두 개의 자리(카메라 기준), 그림자를 드리우는 등, 내 전조등. 해의 방향이 곧 그 등의 방향이다
  const LN = 12, pt = { x: 0, y: 0, z: 0, h: 0, g: 0 };
  function tick(T, v) {
    const cam = T.cam.position, me = v.riders[0], L = T.lpU.value, st = T3_LAMP.d / 2, k0 = Math.round(me.z / st), dz = Math.abs(me.z - k0 * st), bk = T.finB === 2 ? -1 : 1, len = T.rt.n * SEG, lp = (k, q) => { const s = k & 1 ? 1 : -1; T.at(k * st, pt); q.set(pt.x + Math.cos(pt.h) * s * T3_LAMP.x - T.ox - cam.x, pt.y + T3_LAMP.h - cam.y, pt.z + Math.sin(pt.h) * s * T3_LAMP.x - T.oz - cam.z); return s; };
    let w = 0; const s0 = lp(k0, L[w++]); for (let q = -3; w < LN; q++) if (q) lp(k0 + q * bk, L[w++]); L[13].set(1 - g3step(st * 0.32, st * 0.5, dz), 0, 0);
    T.at(me.z, pt); const lx = me.x * ROAD_W, X = pt.x + Math.cos(pt.h) * lx - T.ox - cam.x, Y = pt.y + 0.9 - cam.y, Z = pt.z + Math.sin(pt.h) * lx - T.oz - cam.z; T.sunDir.set(L[0].x - X, L[0].y - Y, L[0].z - Z).normalize();
    Object.assign(U.uDm.value, { x: s0 * T3_LAMP.x, y: ((k0 * st) % len + len) % len }); Object.assign(U.uHd.value, { x: lx, y: me.z % len, z: 0.22 }); U.uPx.value = 2 * Math.tan(T.cam.fov * Math.PI / 360) / Math.max(200, T.rd.domElement.height); U.tMac.value = T.matR.map;
  }
  // 하늘 사진이 정한 빛을 거리의 빛으로 고친다(photoLight 의 끝): 하늘은 건물 사이로만 보이고, 옆은 가게의 불빛, 아래는 불빛을 받은 바닥
  function light(T, S, sky) {
    const H = T.hzU.value, sh = T.probe.sh.coefficients, N = 600, C = [1.0, 0.82, 0.60], e0 = 0.42 * Math.PI; for (const c of sh) c.set(0, 0, 0);
    for (let i = 0; i < N; i++) { const y = 1 - 2 * (i + 0.5) / N, r = Math.sqrt(1 - y * y), a = i * 2.39996323, x = Math.cos(a) * r, z = Math.sin(a) * r, k = sky(x, y, z).map(v => v * 0.16), L = y > 0.72 ? k.map(v => v * 1.6) : y > 0.26 ? [0.072, 0.066, 0.060].map((q, t) => q + 0.4 * k[t]) : y > -0.02 ? [0.27, 0.225, 0.18] : [0.060, 0.050, 0.040], Bs = [0.282095, 0.488603 * y, 0.488603 * z, 0.488603 * x, 1.092548 * x * y, 1.092548 * y * z, 0.315392 * (3 * z * z - 1), 1.092548 * x * z, 0.546274 * (x * x - y * y)]; for (let q = 0; q < 9; q++) { const w = Bs[q] * 4 * Math.PI / N; sh[q].x += L[0] * w; sh[q].y += L[1] * w; sh[q].z += L[2] * w; } }
    T.sun.color.setRGB(C[0] * e0, C[1] * e0, C[2] * e0); T.sun.intensity = 1; Object.assign(U.uLmC.value, { x: C[0] * e0, y: C[1] * e0, z: C[2] * e0 }); H[5].set(1 / 900, 1.15, LN); T.layA = 0.5; for (let k = 1; k < 5; k++) H[k].multiplyScalar(0.10); H[0].set(0.072, 0.052, 0.037); H[5].x = 1 / 400; T.skyPU.uK.value *= 0.085; T.fogL.setRGB(0.072, 0.052, 0.037); T.rd.toneMappingExposure = 2.25 * 1.72; T.mBright.uniforms.uTh.value.set(1.8, 6.0);
  }
  // 그림자: 가장 가까운 등에서 똑바로 내려다본 원근 그림(땅에서는 어디나 1.6 cm 간격, 둘레 16 m). 등에서 멀어질수록 그림자가 바깥으로 길어진다
  function shadow(T) {
    const S = T.sun.shadow, oc = S.camera, c = T.cam.position, L = T.lpU.value[0], n = 0.8, f = T3_LAMP.h + 1.6, k = 1 / 2.3;
    oc.matrixWorldInverse.set(1, 0, 0, -L.x - c.x, 0, 0, -1, L.z + c.z, 0, 1, 0, -L.y - c.y, 0, 0, 0, 1); oc.projectionMatrix.set(k, 0, 0, 0, 0, k, 0, 0, 0, 0, -(f + n) / (f - n), -2 * f * n / (f - n), 0, 0, -1, 0);
    const M = T.shM || (T.shM = new THREE.Matrix4()); M.multiplyMatrices(oc.projectionMatrix, oc.matrixWorldInverse); S._frustum.setFromProjectionMatrix(M); S.matrix.set(0.5, 0, 0, 0.5, 0, 0.5, 0, 0.5, 0, 0, 0.5, 0.5, 0, 0, 0, 1).multiply(M); S.bias = -0.0005;
  }
  // 가로등과 가로수: 10 m 마다 한 자리. 등의 자리(T3_LAMP)가 아니면 나무
  function props(T, add, singles, r) {
    const n = T.rt.n, N = T3_LAMP.d / SEG, ar = singles.filter(s => s.arch).map(s => s.i), near = i => ar.some(a => { const q = Math.abs(i - a); return Math.min(q, n - q) < 17; });
    for (let i = 0; i < n; i += 5) for (const side of [-1, 1]) { if ((i + (side < 0 ? 0 : N / 2)) % N === 0) { add(i, 'lampN', side * 5.24, 7.4); continue; } if (near(i) || r() < 0.12) continue; add(i, 'treeN', side * 5.4, 5.6 + r() * 1.6); }
  }
  // 겉면에 비치는 거리의 모습(라이더의 헬멧·고글·프레임, 건물 위층의 유리): 가게와 간판의 띠, 불 켜진 창, 그 위로 하늘
  function env() {
    const h = (a, b) => { const s = Math.sin(a * 127.1 + b * 311.7) * 43758.5453; return s - Math.floor(s); }, TN = [[1.0, 0.80, 0.55], [0.85, 0.95, 1.0], [1.0, 0.72, 0.42], [1.0, 0.35, 0.2], [0.4, 0.75, 1.0]];
    return (a, el, sky) => { const x = a * 57.29578, s = Math.floor(x / 9), top = 38 + 14 * h(Math.floor(x / 14), 3); if (el > top) return sky; if (el < -0.5) return [0.034, 0.027, 0.020]; if (el < 9) { const g = 0.08 + 0.42 * h(s, 1), t = TN[Math.floor(h(s, 2) * 3)]; return t.map(v => v * g); }
      if (el < 13) { const g = 0.25 + 0.9 * h(s, 5), t = TN[Math.floor(h(s, 6) * 5)]; return t.map(v => v * g); } const f = Math.floor(el / 5), w = h(Math.floor(x / 4), f + 9) < 0.34 && el % 5 > 1.6 && x % 4 > 1 ? 0.28 : 0.022; return [w, w * 0.88, w * 0.72]; };
  }
  return { LAY, U, files, set, def, fill, floor, tick, light, shadow, props, env, get on() { return on; } };
})();
