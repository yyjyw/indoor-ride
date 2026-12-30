/* ===== 사진 같은 고층 건물 (T3Tower): 한강·강변의 아파트와 사무실 =====
   도형은 상자 몇 개뿐이고, 베란다 창·난간벽·커튼·벽면 번호·유리벽은 셰이더가 면마다 실제 크기(m)로 계산한다. 유리에는 둘레의 하늘(라이더와 같은 환경 그림)이 비친다.
   사진 자료가 있을 때만 쓴다(extras 가 apt·office 대신 aptP·officeP 를 놓는다). 꼭짓점 속성 aT = 면에서 가로 m, 높이 m, 면의 폭 m, 면의 종류 */
const T3Tower = (() => {
  const FT = { front: 0, back: 1, end: 2, core: 3, glass: 4, stone: 5, louv: 6, roof: 7, plain: 8 };
  const box = (o, x0, x1, y0, y1, z0, z1, px, nx, pz, nz) => {
    const q = (a, b, c, d, n, t) => { const k = o.p.length / 3; o.p.push(...a, ...b, ...c, ...d); for (let i = 0; i < 4; i++) o.n.push(...n); for (const v of t) o.t.push(...v); o.ix.push(k, k + 1, k + 2, k, k + 2, k + 3); };
    const f = (w, ty) => [[0, y0, w, ty], [w, y0, w, ty], [w, y1, w, ty], [0, y1, w, ty]], X = x1 - x0, Z = z1 - z0;
    q([x1, y0, z1], [x1, y0, z0], [x1, y1, z0], [x1, y1, z1], [1, 0, 0], f(Z, px)); q([x0, y0, z0], [x0, y0, z1], [x0, y1, z1], [x0, y1, z0], [-1, 0, 0], f(Z, nx));
    q([x0, y0, z1], [x1, y0, z1], [x1, y1, z1], [x0, y1, z1], [0, 0, 1], f(X, pz)); q([x1, y0, z0], [x0, y0, z0], [x0, y1, z0], [x1, y1, z0], [0, 0, -1], f(X, nz));
    const r = FT.roof; q([x0, y1, z1], [x1, y1, z1], [x1, y1, z0], [x0, y1, z0], [0, 1, 0], [[0, 0, X, r], [X, 0, X, r], [X, Z, X, r], [0, Z, X, r]]);
  };
  const A = FT, FH = 2.85;
  const MK = {
    aptP: [
      o => { const H = 22 * FH, L = 21; box(o, -6, 6, -3, H + 1.2, -L, L, A.front, A.back, A.end, A.end); for (const z of [-L / 2, L / 2]) { box(o, -7.3, -5.9, -3, H + 3.6, z - 2, z + 2, A.core, A.core, A.core, A.core); box(o, -5.9, -0.6, H + 1.2, H + 5.4, z - 3, z + 3, A.plain, A.plain, A.plain, A.plain); } for (const z of [-L, 0, L]) box(o, 5.9, 6.35, -3, H + 2.2, z - 0.28, z + 0.28, A.plain, A.plain, A.plain, A.plain); return H; },
      o => { const H = 27 * FH; box(o, -13, 0.5, -3, H + 1.2, -12.5, -1, A.back, A.end, A.back, A.front); box(o, -0.5, 13, -3, H - 2 * FH + 1.2, -1, 12.5, A.front, A.back, A.front, A.back); box(o, -11, 2, -3, H - 2 * FH + 1.2, 1, 12, A.back, A.front, A.front, A.back); box(o, 0, 12.4, -3, H + 1.2, -13, -1.6, A.front, A.back, A.back, A.front); box(o, -4, 4, -3, H + 6, -4, 4, A.core, A.core, A.core, A.core); box(o, -5.4, 5.4, H + 6, H + 6.7, -5.4, 5.4, A.plain, A.plain, A.plain, A.plain); return H; },
      o => { const H = 17 * FH, L = 24; box(o, -5.8, 5.8, -3, H + 1.1, -L, 8, A.front, A.back, A.end, A.end); box(o, -5.8, 5.8, -3, H - 2 * FH + 1.1, 8, L, A.front, A.back, A.end, A.end); for (const [z, h] of [[-16, H], [0, H], [16, H - 2 * FH]]) { box(o, -7, -5.7, -3, h + 3.2, z - 1.7, z + 1.7, A.core, A.core, A.core, A.core); box(o, -5.7, -1.2, h + 1.1, h + 4.6, z - 2.4, z + 2.4, A.plain, A.plain, A.plain, A.plain); } return H; }],
    officeP: [
      o => { const H = 24 * 3.9; box(o, -16, 16, -3, 9.5, -16, 16, A.stone, A.stone, A.stone, A.stone); box(o, -13, 13, 9.5, H, -13, 13, A.glass, A.glass, A.glass, A.glass); for (const x of [-13, 13]) for (const z of [-13, 13]) box(o, x - 0.9, x + 0.9, 9.5, H + 3, z - 0.9, z + 0.9, A.plain, A.plain, A.plain, A.plain); box(o, -11, 11, H, H + 6.5, -11, 11, A.louv, A.louv, A.louv, A.louv); box(o, -3, 3, H + 6.5, H + 10, -4, 4, A.plain, A.plain, A.plain, A.plain); return H; },
      o => { const H = 29 * 3.9; box(o, -13.5, 13.5, -3, H * 0.55, -13.5, 13.5, A.glass, A.glass, A.glass, A.glass); box(o, -11, 13.5, H * 0.55, H * 0.82, -13.5, 11, A.glass, A.glass, A.glass, A.glass); box(o, -8, 11, H * 0.82, H, -11, 8, A.glass, A.glass, A.glass, A.glass); box(o, -6, 9, H, H + 5, -9, 6, A.louv, A.louv, A.louv, A.louv); box(o, 1.3, 1.7, H + 5, H + 17, -1.7, -1.3, A.plain, A.plain, A.plain, A.plain); return H; },
      o => { const H = 17 * 3.9; box(o, -9.5, 9.5, -3, H + 1.2, -20.5, 20.5, A.stone, A.stone, A.plain, A.plain); box(o, 9.4, 10.6, -3, H + 3, -4, 4, A.glass, A.plain, A.plain, A.plain); box(o, -6, 6, H + 1.2, H + 5.6, -8, 8, A.louv, A.louv, A.louv, A.louv); return H; }]
  };
  const SZ = { aptP: [[14, 70, 42], [27, 84, 27], [13, 54, 48]], officeP: [[32, 104, 32], [27, 130, 27], [21, 73, 41]] }, G = {}; let M = null, numT = null;
  function geo(k, v) {
    const L = MK[k], q = ((v | 0) % L.length + L.length) % L.length, key = k + q; if (G[key]) return G[key]; const o = { p: [], n: [], t: [], ix: [] }, H = L[q](o), g = new THREE.BufferGeometry(), n = o.p.length / 3, s = new Float32Array(n * 2); for (let i = 0; i < n; i++) { s[i * 2] = H; s[i * 2 + 1] = q + (k === 'officeP' ? 3 : 0); }
    g.setAttribute('position', new THREE.Float32BufferAttribute(o.p, 3)); g.setAttribute('normal', new THREE.Float32BufferAttribute(o.n, 3)); g.setAttribute('aT', new THREE.Float32BufferAttribute(o.t, 4)); g.setAttribute('aH', new THREE.BufferAttribute(s, 2)); g.setIndex(o.ix); return G[key] = g;
  }
  // 벽면 번호에 쓰는 숫자 0~9
  function nums() {
    const c = document.createElement('canvas'); c.width = 1024; c.height = 128; const g = c.getContext('2d', T3_RD); g.fillStyle = '#000'; g.fillRect(0, 0, 1024, 128); g.fillStyle = '#fff'; g.font = 'bold 116px Arial, Helvetica, sans-serif'; g.textAlign = 'center'; g.textBaseline = 'middle'; for (let i = 0; i < 10; i++) g.fillText(String(i), (i + 0.5) * 102.4, 68);
    const t = new THREE.CanvasTexture(c); t.flipY = false; t.anisotropy = 8; return t;
  }
  const VS = 'attribute vec4 aT; attribute vec2 aH; varying vec2 vTu; flat varying vec4 vTf, vTg;\n';
  const BEG = '#include <begin_vertex>\n { float sy = length( instanceMatrix[ 1 ].xyz ); vec2 q = instanceMatrix[ 0 ].xz; vTu = vec2( aT.x, aT.w > 6.5 && aT.w < 7.5 ? aT.y : aT.y * sy ); vTf = vec4( aT.z, aT.w, aH.x * sy, aH.y ); vTg = vec4( fract( sin( dot( q, vec2( 12.9898, 78.233 ) ) ) * 43758.5453 ), sy, fract( sin( dot( q, vec2( 39.346, 11.135 ) ) ) * 24634.6345 ), 0.0 ); }';
  const PARS = `varying vec2 vTu; flat varying vec4 vTf, vTg; uniform sampler2D tRk, tNum; uniform vec3 uSnW; vec3 twE;
float bx( float x, float a, float b, float w ) { return max( 0.0, min( b, x + w * 0.5 ) - max( a, x - w * 0.5 ) ) / w; }
float h1( vec3 p ) { p = fract( p * vec3( 0.1031, 0.1030, 0.0973 ) ); p += dot( p, p.yzx + 33.33 ); return fract( ( p.x + p.y ) * p.z ); }
const vec3 CW[ 6 ] = vec3[ 6 ]( vec3( 0.66, 0.655, 0.63 ), vec3( 0.63, 0.585, 0.51 ), vec3( 0.60, 0.61, 0.615 ), vec3( 0.42, 0.41, 0.39 ), vec3( 0.34, 0.35, 0.36 ), vec3( 0.52, 0.48, 0.42 ) );
const vec3 CA[ 6 ] = vec3[ 6 ]( vec3( 0.13, 0.20, 0.31 ), vec3( 0.23, 0.145, 0.09 ), vec3( 0.36, 0.17, 0.10 ), vec3( 0.16, 0.165, 0.17 ), vec3( 0.11, 0.12, 0.13 ), vec3( 0.20, 0.185, 0.17 ) );
const vec3 CB[ 6 ] = vec3[ 6 ]( vec3( 0.47, 0.48, 0.48 ), vec3( 0.47, 0.40, 0.31 ), vec3( 0.40, 0.42, 0.44 ), vec3( 0.30 ), vec3( 0.25 ), vec3( 0.35 ) );
float num( vec2 p, float d ) { vec2 q = vec2( ( d + clamp( p.x, 0.02, 0.98 ) ) * 0.1, 1.0 - p.y ); return p.x > 0.0 && p.x < 1.0 && p.y > 0.0 && p.y < 1.0 ? textureLod( tNum, q, 1.0 ).r : 0.0; }\n`;
  const MAP = `
 int ty = int( vTf.y + 0.5 ), st = int( vTf.w + 0.5 ); float u = vTu.x, v = vTu.y, W = vTf.x, H = vTf.z, sd = vTg.x * 97.0, wx = max( fwidth( u ), 1e-4 ), wy = max( fwidth( v ), 1e-4 ), cd = length( vViewPosition ); vec3 wl = CW[ st ], ac = CA[ st ], w2 = CB[ st ], al = wl, ic = vec3( 0.03 ); float cov = 0.0, fr = 0.0, F0 = 0.07, rg = 0.10; vec2 jt = vec2( 0.0 ); vec3 fc = vec3( 0.62 ), gt = vec3( 1.0 ); twE = vec3( 0.0 );
 vec4 n1 = texture2D( tRk, vec2( u, v ) / 37.0 + sd ), n2 = texture2D( tRk, vec2( u * 0.35 + sd, v * 0.022 ) );
 if ( ty == 0 ) {      // 베란다 쪽: 층마다 난간벽과 긴 창
  float f = floor( v / ${FH} ), y = v - f * ${FH}, nu = max( 1.0, floor( W / 10.3 + 0.5 ) ), uw = W / nu, b = clamp( floor( u / uw ), 0.0, nu - 1.0 ), x = u - b * uw, m = step( 0.5, fract( ( b + 0.5 ) * 0.5 ) ); x = m > 0.5 ? uw - x : x; float hu = h1( vec3( f, b, sd ) );
  float e1 = 0.43 * uw, e2 = 0.71 * uw, o = x < e1 ? 0.0 : x < e2 ? 1.0 : 2.0, a0 = o < 0.5 ? 0.30 : o < 1.5 ? e1 + 0.12 : e2 + 0.12, a1 = o < 0.5 ? e1 - 0.12 : o < 1.5 ? e2 - 0.12 : uw - 0.30, y0 = st == 1 && o < 0.5 ? 0.42 : 1.02, hw = h1( vec3( f, b * 7.0 + o, sd + 3.0 ) );
  cov = bx( x, a0, a1, wx ) * bx( y, y0, 2.52, wy ) * step( 0.0, f ) * step( v, H ); float pw = ( a1 - a0 ) / ( o < 0.5 ? 4.0 : 2.0 ), px = mod( x - a0, pw );
  fr = max( 1.0 - bx( px, 0.045, pw - 0.045, wx ), 1.0 - bx( y, y0 + 0.05, 2.46, wy ) ); al = mix( wl, w2, bx( y, 0.0, y0 - 0.05, wy ) * ( st == 0 ? 0.55 : 0.9 ) ); if ( st == 2 ) al = mix( al, ac, 0.75 * step( e2, x ) * bx( y, 0.0, 1.0, wy ) );
  al *= 1.0 - 0.30 * bx( y, 2.52, 2.70, wy ); al = mix( al, vec3( 0.20 ), 0.8 * bx( x, uw - 1.35, uw - 0.45, wx ) * bx( y, 0.22, 0.88, wy ) * step( 0.35, hu ) );      // 실외기 자리
  ic = hw < 0.30 ? vec3( 0.50, 0.485, 0.45 ) * ( 0.72 + 0.28 * sin( x * 21.0 + hw * 40.0 ) * ( 1.0 - smoothstep( 0.05, 0.2, wx ) ) ) : hw < 0.46 ? vec3( 0.36, 0.33, 0.28 ) : mix( vec3( 0.055, 0.052, 0.048 ), vec3( 0.16, 0.15, 0.135 ), smoothstep( 1.9, 2.5, y ) * 0.7 + 0.3 * fract( hw * 77.0 ) ); if ( hw < 0.30 && fract( hw * 131.0 ) < 0.5 ) ic = mix( vec3( 0.06 ), ic, step( fract( hw * 61.0 ), abs( ( x - a0 ) / ( a1 - a0 ) * 2.0 - 1.0 ) ) );
  jt = vec2( h1( vec3( floor( ( x - a0 ) / pw ), f, b + o * 3.0 + sd ) ), fract( hw * 917.0 ) ) - 0.5; }
 else if ( ty == 1 ) {      // 뒤쪽: 부엌·작은방 창
  float f = floor( v / ${FH} ), y = v - f * ${FH}, nu = max( 1.0, floor( W / 5.1 + 0.5 ) ), uw = W / nu, b = floor( u / uw ), x = u - b * uw, hw = h1( vec3( f, b, sd + 11.0 ) ), bg = step( 0.5, fract( b * 0.5 + 0.25 ) ), hwd = mix( 0.55, 1.05, bg ), y0 = mix( 1.25, 0.95, bg );
  cov = bx( abs( x - uw * 0.5 ), - 1.0, hwd, wx ) * bx( y, y0, 2.35, wy ) * step( 0.0, f ) * step( v, H ); fr = max( 1.0 - bx( abs( x - uw * 0.5 ), 0.03, hwd - 0.05, wx ), 1.0 - bx( y, y0 + 0.05, 2.30, wy ) ); ic = hw < 0.4 ? vec3( 0.34, 0.33, 0.30 ) : vec3( 0.06 + 0.07 * fract( hw * 31.0 ) ); jt = vec2( fract( hw * 53.0 ), fract( hw * 97.0 ) ) - 0.5; al *= 1.0 - 0.10 * bx( y, 0.0, 0.10, wy ); }
 else if ( ty == 2 ) {      // 옆벽: 색 띠와 동 번호
  float t = u / W; if ( st == 0 ) al = mix( wl, ac, max( bx( u, 0.0, W * 0.30, wx ) * step( v, H + 9.0 ), bx( v, H - 7.5, H - 6.6, wy ) ) ); else if ( st == 1 ) al = mix( mix( wl, w2, bx( v, 0.0, H * 0.36, wy ) ), ac, bx( u, W * 0.42, W * 0.58, wx ) * step( v, H * 0.80 ) ); else al = mix( wl, ac, max( bx( u, W * 0.74, W, wx ), bx( v, - 3.0, 9.0, wy ) ) );
  float nh = 4.6, nw = 2.9, bs = H - 6.0, id = floor( vTg.z * 18.0 ) + 101.0; vec2 p = vec2( ( u - W * ( st == 0 ? 0.64 : st == 1 ? 0.5 : 0.38 ) ) / nw + 1.5, ( v - bs ) / nh ); float k = floor( p.x ), d = k < 0.5 ? 1.0 : k < 1.5 ? floor( mod( id / 10.0, 10.0 ) ) : mod( id, 10.0 ); if ( k >= 0.0 && k < 3.0 ) { float q = num( vec2( fract( p.x ), p.y ), d ); al = mix( al, st == 1 && v < H * 0.8 ? wl : ac, q ); } }
 else if ( ty == 3 ) {      // 계단실: 층계참의 작은 창
  float f = floor( v / ${FH} ), y = v - f * ${FH}, hw = h1( vec3( f, 5.0, sd ) ); al = mix( wl, ac, 0.55 ); float hwd = min( W * 0.32, 0.85 ); cov = bx( abs( u - W * 0.5 ), - 1.0, hwd, wx ) * bx( y, 0.5, 1.7, wy ) * step( 0.0, f ) * step( v, H ); fr = 1.0 - bx( abs( u - W * 0.5 ), 0.03, hwd - 0.05, wx ); ic = vec3( 0.10 + 0.08 * hw ); }
 else if ( ty == 4 ) {      // 유리벽
  float f = floor( v / 3.9 ), y = v - f * 3.9, n = max( 1.0, floor( W / 1.5 + 0.5 ) ), pw = W / n, b = floor( u / pw ), x = u - b * pw, hw = h1( vec3( f, b, sd ) ), hr = h1( vec3( f, floor( b / 4.0 ), sd + 2.0 ) ); cov = 1.0; float sp = bx( y, 0.0, 0.95, wy ); fr = max( 1.0 - bx( x, 0.035, pw - 0.035, wx ), max( bx( y, 0.92, 0.99, wy ), bx( y, 3.83, 3.9, wy ) ) ) * 0.8;
  gt = st == 3 ? vec3( 0.80, 0.93, 1.0 ) : vec3( 0.82, 0.97, 0.94 ); ic = mix( vec3( 0.022, 0.028, 0.032 ), vec3( 0.24, 0.235, 0.22 ), step( 0.42, hr ) * step( 3.9 - 2.7 * fract( hr * 13.0 ), y ) * 0.55 ); ic = mix( ic, vec3( 0.035, 0.042, 0.048 ), sp ); F0 = mix( 0.24, 0.16, sp ); rg = 0.08; fc = vec3( 0.26, 0.27, 0.28 ); jt = ( vec2( hw, fract( hw * 71.0 ) ) - 0.5 ) * 1.2; al = fc; }
 else if ( ty == 5 ) {      // 돌벽과 창
  float f = floor( v / 3.9 ), y = v - f * 3.9, n = max( 1.0, floor( W / 3.1 + 0.5 ) ), pw = W / n, b = floor( u / pw ), x = u - b * pw, hw = h1( vec3( f, b, sd ) ); cov = bx( x, 0.42, pw - 0.42, wx ) * bx( y, 0.85, 3.25, wy ) * step( v, H ); fr = max( 1.0 - bx( mod( x - 0.42, ( pw - 0.84 ) * 0.5 ), 0.04, ( pw - 0.84 ) * 0.5 - 0.04, wx ), 1.0 - bx( y, 0.92, 3.18, wy ) ); fc = vec3( 0.14 ); ic = hw < 0.35 ? vec3( 0.26, 0.25, 0.235 ) : vec3( 0.035, 0.038, 0.042 ); F0 = 0.13; gt = vec3( 0.86, 0.95, 1.0 ); jt = vec2( hw, fract( hw * 71.0 ) ) - 0.5;
  al *= 1.0 - 0.35 * max( bx( mod( u, pw * 0.5 ), 0.0, 0.02, wx ), bx( mod( y, 0.65 ), 0.0, 0.02, wy ) ); }
 else if ( ty == 6 ) al = vec3( 0.30, 0.305, 0.31 ) * ( 1.0 - 0.55 * bx( mod( v, 0.45 ), 0.0, 0.2, wy ) );
 else if ( ty == 7 ) al = vec3( 0.21, 0.22, 0.21 );
 else al = mix( wl, w2, 0.5 );
 al *= ( 0.86 + 0.28 * n1.g ) * ( ty < 4 || ty == 8 ? 0.80 + 0.40 * n2.g : 1.0 ) * mix( 0.72, 1.0, smoothstep( 0.0, 14.0, v ) ); if ( ty != 7 ) al *= 1.0 - 0.25 * bx( v, H + 0.9, H + 1.3, wy );
 al = mix( al, mix( ic * 0.72, fc, fr ), cov ); diffuseColor.rgb = al;
 if ( cov * ( 1.0 - fr ) > 0.004 ) { vec3 V = normalize( vViewPosition ), N = normalize( vNormal ), Y = mat3( viewMatrix ) * vec3( 0.0, 1.0, 0.0 ), X = normalize( cross( Y, N ) ), n = normalize( N + ( X * jt.x + Y * jt.y ) * 0.028 ), R = ( vec4( reflect( - V, n ), 0.0 ) * viewMatrix ).xyz; float nv = clamp( dot( N, V ), 0.0, 1.0 ), F = F0 + ( 1.0 - F0 ) * pow( 1.0 - nv, 5.0 );
  R.y = abs( R.y ); twE = gt * envR( R, rg ) * F * cov * ( 1.0 - fr ); float s = max( dot( R, uSnW ), 0.0 ); twE += vec3( 1.0, 0.94, 0.84 ) * ( smoothstep( 0.99985, 0.99996, s ) * 26.0 + pow( s, 900.0 ) * 0.5 ) * F * cov * ( 1.0 - fr ); diffuseColor.rgb *= 1.0 - F * cov * ( 1.0 - fr ); }
`;
  function mat() {
    if (M) return M; M = new THREE.MeshLambertMaterial({ color: 0xffffff }); M.customProgramCacheKey = () => 't3tw';
    M.onBeforeCompile = sh => { Object.assign(sh.uniforms, { tRk: T3.rkT, tNum: { value: numT || (numT = nums()) }, tEnv: T3Man.env.tEnv, uEaz: T3Man.env.uEaz, uSnW: { get value() { return T3.sunDir; } } }); sh.vertexShader = VS + sh.vertexShader.replace('#include <begin_vertex>', BEG); sh.fragmentShader = PARS + T3City.ENV + sh.fragmentShader.replace('#include <map_fragment>', MAP).replace('#include <emissivemap_fragment>', '#include <emissivemap_fragment>\n totalEmissiveRadiance += twE;'); }; return M;
  }
  const info = k => SZ[k] ? { unit: 'm', variants: 3, lods: 2, shadow: false, rot: false, size: SZ[k][0] } : null;
  return { FT, info, geo, mat, swap: k => T3City.on && SZ[k + 'P'] ? k + 'P' : k };
})();
