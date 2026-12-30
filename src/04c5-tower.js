/* ===== 사진 같은 고층 건물 (T3Tower): 한강·강변의 아파트와 사무실 =====
   도형은 상자 몇 개뿐이고, 베란다 창·난간벽·커튼·벽면 번호·유리벽은 셰이더가 면마다 실제 크기(m)로 계산한다. 유리에는 둘레의 하늘(라이더와 같은 환경 그림)이 비친다.
   사진 자료가 있을 때만 쓴다(extras 가 apt·office 대신 aptP·officeP 를 놓는다). 꼭짓점 속성 aT = 면에서 가로 m, 높이 m, 면의 폭 m, 면의 종류 */
const T3Tower = (() => {
  const FT = { front: 0, back: 1, end: 2, core: 3, glass: 4, stone: 5, louv: 6, roof: 7, plain: 8 };
  const box = (o, x0, x1, y0, y1, z0, z1, px, nx, pz, nz) => {
    const q = (a, b, c, d, n, t) => { if (t[0][3] < 0) return; const k = o.p.length / 3; o.p.push(...a, ...b, ...c, ...d); for (let i = 0; i < 4; i++) o.n.push(...n); for (const v of t) o.t.push(...v); o.ix.push(k, k + 1, k + 2, k, k + 2, k + 3); };
    const f = (w, ty) => [[0, y0, w, ty], [w, y0, w, ty], [w, y1, w, ty], [0, y1, w, ty]], X = x1 - x0, Z = z1 - z0;
    q([x1, y0, z1], [x1, y0, z0], [x1, y1, z0], [x1, y1, z1], [1, 0, 0], f(Z, px)); q([x0, y0, z0], [x0, y0, z1], [x0, y1, z1], [x0, y1, z0], [-1, 0, 0], f(Z, nx));
    q([x0, y0, z1], [x1, y0, z1], [x1, y1, z1], [x0, y1, z1], [0, 0, 1], f(X, pz)); q([x1, y0, z0], [x0, y0, z0], [x0, y1, z0], [x1, y1, z0], [0, 0, -1], f(X, nz));
    const r = FT.roof; q([x0, y1, z1], [x1, y1, z1], [x1, y1, z0], [x0, y1, z0], [0, 1, 0], [[0, 0, X, r], [X, 0, X, r], [X, Z, X, r], [0, Z, X, r]]);
  };
  const A = FT, FH = 2.85;
  // 거실마다 앞으로 0.7 m 나온 칸(+x 쪽). 칸 나누기는 셰이더의 ty == 0 과 같다: 둘씩 거울처럼 맞붙는다
  const bays = (o, x, z0, z1, y1) => { const W = z1 - z0, nu = Math.max(1, Math.floor(W / 10.3 + 0.5)), uw = W / nu; for (let b = 0; b < nu; b++) { const m = ((b + 0.5) * 0.5) % 1 >= 0.5, u0 = m ? (b + 0.57) * uw : b * uw, u1 = m ? (b + 1) * uw : (b + 0.43) * uw; box(o, x - 0.1, x + 0.7, -3, y1, z1 - u1 + 0.06, z1 - u0 - 0.06, A.front, -1, A.plain, A.plain); } };
  // 옥상: 테두리 갓돌, 물탱크·환풍기·실외기, 피뢰침과 안테나
  const cap = (o, x0, x1, z0, z1, y) => box(o, x0 - 0.22, x1 + 0.22, y - 0.45, y + 0.12, z0 - 0.22, z1 + 0.22, A.plain, A.plain, A.plain, A.plain);
  const junk = (o, y, L) => { for (const [k, x, z, w, d, h] of L) { const t = k ? A.louv : A.plain; box(o, x - w / 2, x + w / 2, y, y + h, z - d / 2, z + d / 2, t, t, t, t); } }, rod = (o, x, z, y, h, w) => { w = w || 0.09; box(o, x - w, x + w, y, y + h, z - w, z + w, A.louv, A.louv, A.louv, A.louv); };
  const MK = {
    aptP: [
      o => { const H = 22 * FH, L = 21; box(o, -6, 6, -3, H + 1.2, -L, L, A.front, A.back, A.end, A.end); for (const z of [-L / 2, L / 2]) { box(o, -7.3, -5.9, -3, H + 3.6, z - 2, z + 2, A.core, A.core, A.core, A.core); box(o, -5.9, -0.6, H + 1.2, H + 5.4, z - 3, z + 3, A.plain, A.plain, A.plain, A.plain); } cap(o, -6, 6, -L, L, H + 1.2); bays(o, 6, -L, L, H + 0.1); box(o, 5.9, 6.95, -3, H + 2.2, -0.24, 0.24, A.plain, -1, A.plain, A.plain); junk(o, H + 1.2, [[0, 2.6, -17, 2.6, 3.4, 2.6], [0, 1.5, 3, 2.2, 2.2, 2.1], [1, 3.4, 16.5, 1.4, 3.2, 1.7]]); rod(o, -3, -L / 2, H + 5.4, 4.5); rod(o, -2, L / 2 + 1.5, H + 5.4, 3); return H; },
      o => { const H = 27 * FH; box(o, -13, 0.5, -3, H + 1.2, -12.5, -1, A.back, A.end, A.back, A.front); box(o, -0.5, 13, -3, H - 2 * FH + 1.2, -1, 12.5, A.front, A.back, A.front, A.back); box(o, -11, 2, -3, H - 2 * FH + 1.2, 1, 12, A.back, A.front, A.front, A.back); box(o, 0, 12.4, -3, H + 1.2, -13, -1.6, A.front, A.back, A.back, A.front); box(o, -4, 4, -3, H + 6, -4, 4, A.core, A.core, A.core, A.core); box(o, -5.4, 5.4, H + 6, H + 6.7, -5.4, 5.4, A.plain, A.plain, A.plain, A.plain); cap(o, -13, 0.5, -12.5, -1, H + 1.2); cap(o, 0, 12.4, -13, -1.6, H + 1.2); cap(o, -0.5, 13, -1, 12.5, H - 2 * FH + 1.2); cap(o, -11, 2, 1, 12, H - 2 * FH + 1.2); junk(o, H + 1.2, [[0, -9, -8, 2.6, 2.6, 2.4], [1, 9, -9, 3, 1.4, 1.7]]); rod(o, 2, 2, H + 6.7, 5); rod(o, -3, -1, H + 6.7, 3); return H; },
      o => { const H = 17 * FH, L = 24; box(o, -5.8, 5.8, -3, H + 1.1, -L, 8, A.front, A.back, A.end, A.end); box(o, -5.8, 5.8, -3, H - 2 * FH + 1.1, 8, L, A.front, A.back, A.end, A.end); for (const [z, h] of [[-16, H], [0, H], [16, H - 2 * FH]]) { box(o, -7, -5.7, -3, h + 3.2, z - 1.7, z + 1.7, A.core, A.core, A.core, A.core); box(o, -5.7, -1.2, h + 1.1, h + 4.6, z - 2.4, z + 2.4, A.plain, A.plain, A.plain, A.plain); rod(o, -3.4, z, h + 4.6, 3.2); } cap(o, -5.8, 5.8, -L, 8, H + 1.1); cap(o, -5.8, 5.8, 8, L, H - 2 * FH + 1.1); bays(o, 5.8, -L, 8, H + 0.1); bays(o, 5.8, 8, L, H - 2 * FH + 0.1); junk(o, H + 1.1, [[0, 2, -8, 2.4, 3, 2.3], [1, 3, 3.5, 1.4, 2.8, 1.6]]); return H; }],
    officeP: [
      o => { const H = 24 * 3.9; box(o, -16, 16, -3, 9.5, -16, 16, A.stone, A.stone, A.stone, A.stone); box(o, -13, 13, 9.5, H, -13, 13, A.glass, A.glass, A.glass, A.glass); for (const x of [-13, 13]) for (const z of [-13, 13]) box(o, x - 0.9, x + 0.9, 9.5, H + 3, z - 0.9, z + 0.9, A.plain, A.plain, A.plain, A.plain); box(o, -11, 11, H, H + 6.5, -11, 11, A.louv, A.louv, A.louv, A.louv); box(o, -3, 3, H + 6.5, H + 10, -4, 4, A.plain, A.plain, A.plain, A.plain); junk(o, H + 6.5, [[1, -8, -7, 4, 4, 2.2], [1, 8, 6, 3.4, 5, 1.9], [0, 6, -8, 7, 0.7, 2.8]]); rod(o, 1, 2, H + 10, 7, 0.17); rod(o, -2, -3, H + 10, 4); return H; },
      o => { const H = 29 * 3.9; box(o, -13.5, 13.5, -3, H * 0.55, -13.5, 13.5, A.glass, A.glass, A.glass, A.glass); box(o, -11, 13.5, H * 0.55, H * 0.82, -13.5, 11, A.glass, A.glass, A.glass, A.glass); box(o, -8, 11, H * 0.82, H, -11, 8, A.glass, A.glass, A.glass, A.glass); box(o, -6, 9, H, H + 5, -9, 6, A.louv, A.louv, A.louv, A.louv); box(o, 1.3, 1.7, H + 5, H + 17, -1.7, -1.3, A.plain, A.plain, A.plain, A.plain); junk(o, H + 5, [[1, 5, 2, 3, 4, 1.8], [0, -3, -5, 2.6, 2.6, 2.4], [1, 5.5, -6, 2.4, 2.4, 1.6]]); junk(o, H * 0.82, [[1, 12.2, -8, 1.8, 5, 1.9], [0, -9.6, 5, 1.6, 7, 1.4]]); rod(o, 4.5, -4, H + 5, 6); return H; },
      o => { const H = 17 * 3.9; box(o, -9.5, 9.5, -3, H + 1.2, -20.5, 20.5, A.stone, A.stone, A.plain, A.plain); box(o, 9.4, 10.6, -3, H + 3, -4, 4, A.glass, A.plain, A.plain, A.plain); box(o, -6, 6, H + 1.2, H + 5.6, -8, 8, A.louv, A.louv, A.louv, A.louv); cap(o, -9.5, 9.5, -20.5, 20.5, H + 1.2); junk(o, H + 1.2, [[1, 4, 14, 3, 5, 2.1], [0, -4, -14, 3.4, 4, 2.8], [1, 5, -15.5, 2.4, 3.4, 1.7]]); rod(o, -2, 5, H + 5.6, 6); return H; }]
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
  // 동마다의 벽·강조·난간·창틀 색은 꼭짓점 셰이더에서 고른다(화소마다 배열을 뒤지면 몇 배 느리다)
  const VS = `attribute vec4 aT; attribute vec2 aH; varying vec2 vTu; flat varying vec4 vTf, vTg; flat varying vec3 vCw, vCa, vCb, vCf;
const vec3 CW[ 6 ] = vec3[ 6 ]( vec3( 0.62, 0.61, 0.575 ), vec3( 0.58, 0.53, 0.45 ), vec3( 0.55, 0.555, 0.55 ), vec3( 0.42, 0.41, 0.39 ), vec3( 0.34, 0.35, 0.36 ), vec3( 0.52, 0.48, 0.42 ) );
const vec3 CA[ 6 ] = vec3[ 6 ]( vec3( 0.14, 0.185, 0.24 ), vec3( 0.23, 0.145, 0.09 ), vec3( 0.29, 0.15, 0.10 ), vec3( 0.16, 0.165, 0.17 ), vec3( 0.11, 0.12, 0.13 ), vec3( 0.20, 0.185, 0.17 ) );
const vec3 CB[ 6 ] = vec3[ 6 ]( vec3( 0.40, 0.41, 0.41 ), vec3( 0.41, 0.34, 0.26 ), vec3( 0.33, 0.35, 0.37 ), vec3( 0.30 ), vec3( 0.25 ), vec3( 0.35 ) );
const vec3 CF[ 3 ] = vec3[ 3 ]( vec3( 0.50, 0.51, 0.51 ), vec3( 0.10, 0.085, 0.07 ), vec3( 0.15, 0.16, 0.17 ) );
`;
  const BEG = '#include <begin_vertex>\n { float sy = length( instanceMatrix[ 1 ].xyz ); vec2 q = instanceMatrix[ 0 ].xz; vTu = vec2( aT.x, aT.w > 6.5 && aT.w < 7.5 ? aT.y : aT.y * sy ); vTf = vec4( aT.z, aT.w, aH.x * sy, aH.y ); vTg = vec4( fract( sin( dot( q, vec2( 12.9898, 78.233 ) ) ) * 43758.5453 ), sy, fract( sin( dot( q, vec2( 39.346, 11.135 ) ) ) * 24634.6345 ), 0.0 ); int st = int( aH.y + 0.5 ); vCw = CW[ st ] * ( 0.94 + 0.10 * vTg.x ); vCa = CA[ st ]; vCb = CB[ st ]; vCf = CF[ min( st, 2 ) ]; }';
  // 창은 벽에서 dp m 들어가 있다: 비스듬히 보면 옆면·윗면이 드러나고(vo), 해가 드리운 그늘이 유리에 걸친다(so). 모두 화소 하나가 덮는 넓이로 계산해 멀리서도 자글거리지 않는다
  const PARS = `varying vec2 vTu; flat varying vec4 vTf, vTg; flat varying vec3 vCw, vCa, vCb, vCf; uniform sampler2D tRk, tNum; uniform vec3 uSnW; vec3 twE; float twS, twA;
float bx( float x, float a, float b, float w ) { return max( 0.0, min( b, x + w * 0.5 ) - max( a, x - w * 0.5 ) ) / w; }
float h1( vec3 p ) { p = fract( p * vec3( 0.1031, 0.1030, 0.0973 ) ); p += dot( p, p.yzx + 33.33 ); return fract( ( p.x + p.y ) * p.z ); }
float num( vec2 p, float d ) { vec2 q = vec2( ( d + clamp( p.x, 0.02, 0.98 ) ) * 0.1, 1.0 - p.y ); return p.x > 0.0 && p.x < 1.0 && p.y > 0.0 && p.y < 1.0 ? textureLod( tNum, q, 1.0 ).r : 0.0; }\n`;
  const MAP = `
 int ty = int( vTf.y + 0.5 ), st = int( vTf.w + 0.5 ); float u = vTu.x, v = vTu.y, W = vTf.x, H = vTf.z, sd = vTg.x * 97.0, wx = max( fwidth( u ), 1e-4 ), wy = max( fwidth( v ), 1e-4 ); vec3 wl = vCw, ac = vCa, w2 = vCb, al = wl, ic = vec3( 0.03 ); float F0 = 0.13, rg = 0.08, dp = 0.0, mx = 1.0, pw = 1.0, fw = 0.05, cv = 0.0, hr = 1.0, cm = 1.0, ov = 0.0, oy = 2.55; vec2 jt = vec2( 0.0 ), lp = vec2( 0.0 ); vec4 op = vec4( 0.0 ); vec3 fc = vec3( 0.55 ), gt = vec3( 1.0 ); twE = vec3( 0.0 ); twS = twA = 1.0;
 vec3 tV = normalize( vViewPosition ), tN = normalize( vNormal ), tY = mat3( viewMatrix ) * vec3( 0.0, 1.0, 0.0 ), tX = normalize( cross( tY, tN ) + 1e-5 ), tS = mat3( viewMatrix ) * uSnW; vec3 vd = vec3( dot( tV, tX ), dot( tV, tY ), max( dot( tV, tN ), 0.07 ) ), sn = vec3( dot( tS, tX ), dot( tS, tY ), max( dot( tS, tN ), 0.06 ) ); vec2 vk = vd.xy / vd.z, sk = sn.xy / sn.z;
 vec4 n1 = texture2D( tRk, vec2( u, v ) / 37.0 + sd ), n2 = texture2D( tRk, vec2( u * 0.21 + sd, v * 0.013 ) );
 if ( ty == 0 ) {      // 베란다 쪽: 층마다 난간벽과 긴 창, 튀어나온 바닥판. 폭이 좁은 면(W < 9)은 거실 하나가 앞으로 나온 것
  float f = floor( v / FH0 ), y = v - f * FH0, one = step( W, 9.0 ), nu = max( 1.0, floor( W / 10.3 + 0.5 ) ), uw = W / nu, b = clamp( floor( u / uw ), 0.0, nu - 1.0 ), x = u - b * uw, m = step( 0.5, fract( ( b + 0.5 ) * 0.5 ) ); x = m > 0.5 ? uw - x : x; mx = 1.0 - 2.0 * m; float hu = h1( vec3( f, b, sd ) );
  float e1 = one > 0.5 ? uw : 0.43 * uw, e2 = 0.71 * uw, o = x < e1 ? 0.0 : x < e2 ? 1.0 : 2.0, a0 = o < 0.5 ? 0.30 : o < 1.5 ? e1 + 0.16 : e2 + 0.16, a1 = o < 0.5 ? e1 - 0.16 : o < 1.5 ? e2 - 0.16 : uw - 0.30, y0 = st == 1 && o < 0.5 ? 0.42 : 1.02, hw = h1( vec3( f, b * 7.0 + o, sd + 3.0 ) );
  op = vec4( a0, a1, y0, 2.50 ); lp = vec2( x, y ); cv = step( 0.0, f ) * step( v, H ); pw = ( a1 - a0 ) / ( o < 0.5 && one < 0.5 ? 4.0 : one > 0.5 ? floor( uw / 1.1 ) : 2.0 ); dp = o < 0.5 ? 0.30 : hu < 0.22 ? 1.15 : 0.42; ov = 0.20; fc = vCf * ( hu < 0.18 ? 0.45 : 1.0 );      // 군데군데 새로 갈아 끼운 어두운 창틀
  al = mix( wl, w2, bx( y, 0.0, y0 - 0.05, wy ) * ( st == 0 ? 0.45 : 0.85 ) ); if ( st == 2 ) al = mix( al, ac, 0.70 * step( e2, x ) * ( 1.0 - one ) * bx( y, 0.0, 1.0, wy ) );
  al = mix( al, vec3( 0.13 ), 0.85 * bx( x, uw - 1.35, uw - 0.45, wx ) * bx( y, 0.22, 0.88, wy ) * step( 0.35, hu ) * ( 1.0 - one ) );      // 실외기 자리
  cm = hw < 0.34 ? 0.9 : hw < 0.48 ? 0.5 : 0.0; hr = hw; if ( hw < 0.34 && fract( hw * 131.0 ) < 0.6 ) cm *= step( fract( hw * 61.0 ), abs( ( x - a0 ) / ( a1 - a0 ) * 2.0 - 1.0 ) ); jt = vec2( h1( vec3( floor( ( x - a0 ) / pw ), f, b + o * 3.0 + sd ) ), fract( hw * 917.0 ) ) - 0.5; }
 else if ( ty == 1 ) {      // 뒤쪽: 부엌·작은방 창
  float f = floor( v / FH0 ), y = v - f * FH0, nu = max( 1.0, floor( W / 5.1 + 0.5 ) ), uw = W / nu, b = floor( u / uw ), x = u - b * uw, hw = h1( vec3( f, b, sd + 11.0 ) ), bg = step( 0.5, fract( b * 0.5 + 0.25 ) ), hwd = mix( 0.55, 1.05, bg );
  op = vec4( uw * 0.5 - hwd, uw * 0.5 + hwd, mix( 1.25, 0.95, bg ), 2.35 ); lp = vec2( x, y ); cv = step( 0.0, f ) * step( v, H ); pw = hwd; dp = 0.24; fc = vCf; hr = hw; cm = hw < 0.4 ? 0.8 : 0.0; jt = vec2( fract( hw * 53.0 ), fract( hw * 97.0 ) ) - 0.5; al *= 1.0 - 0.16 * bx( y, 0.0, 0.10, wy ); al = mix( al, vec3( 0.17 ), 0.8 * bx( x, uw * 0.5 + hwd + 0.35, uw * 0.5 + hwd + 1.15, wx ) * bx( y, 0.9, 1.5, wy ) * step( 0.62, hw ) * cv ); }      // 벽에 건 실외기
 else if ( ty == 2 ) {      // 옆벽: 색 띠와 동 번호
  if ( st == 0 ) al = mix( wl, ac, max( bx( u, 0.0, W * 0.30, wx ) * step( v, H + 9.0 ), bx( v, H - 7.5, H - 6.6, wy ) ) ); else if ( st == 1 ) al = mix( mix( wl, w2, bx( v, 0.0, H * 0.36, wy ) ), ac, bx( u, W * 0.42, W * 0.58, wx ) * step( v, H * 0.80 ) ); else al = mix( wl, ac, max( bx( u, W * 0.74, W, wx ), bx( v, - 3.0, 9.0, wy ) ) );
  float nh = 4.6, nw = 2.9, bs = H - 6.0, id = floor( vTg.z * 18.0 ) + 101.0; vec2 p = vec2( ( u - W * ( st == 0 ? 0.64 : st == 1 ? 0.5 : 0.38 ) ) / nw + 1.5, ( v - bs ) / nh ); float k = floor( p.x ), d = k < 0.5 ? 1.0 : k < 1.5 ? floor( mod( id / 10.0, 10.0 ) ) : mod( id, 10.0 ); if ( k >= 0.0 && k < 3.0 ) { float q = num( vec2( fract( p.x ), p.y ), d ); al = mix( al, st == 1 && v < H * 0.8 ? wl : ac, q ); }
  al *= 1.0 - 0.16 * bx( mod( v, FH0 ), 0.0, 0.05, wy ); }      // 층마다 이어 친 콘크리트의 이음매
 else if ( ty == 3 ) {      // 계단실: 층계참의 작은 창
  float f = floor( v / FH0 ), y = v - f * FH0, hw = h1( vec3( f, 5.0, sd ) ), hwd = min( W * 0.32, 0.85 ); al = mix( wl, ac, 0.55 ); op = vec4( W * 0.5 - hwd, W * 0.5 + hwd, 0.5, 1.7 ); lp = vec2( u, y ); cv = step( 0.0, f ) * step( v, H ); pw = hwd; dp = 0.22; fc = vCf; hr = hw; cm = 0.0; }
 else if ( ty == 4 ) {      // 유리벽: 앞으로 나온 세로 창살은 비스듬히 볼수록 넓게 보인다
  float f = floor( v / 3.9 ), y = v - f * 3.9, n = max( 1.0, floor( W / 1.5 + 0.5 ) ), qw = W / n, b = floor( u / qw ), x = u - b * qw, hw = h1( vec3( f, b, sd ) ), h2 = h1( vec3( f, floor( b / 4.0 ), sd + 2.0 ) ), sp = bx( y, 0.0, 0.95, wy ), fo = clamp( - vk.x * 0.16, - qw * 0.6, qw * 0.6 ), fy = clamp( - vk.y * 0.10, - 0.5, 0.5 );
  float mu = min( 1.0, bx( x, 0.0, 0.035 + max( fo, 0.0 ), wx ) + bx( x, qw - 0.035 + min( fo, 0.0 ), qw, wx ) ), tr = min( 1.0, bx( y, 0.90 + min( fy, 0.0 ), 0.99 + max( fy, 0.0 ), wy ) + bx( y, 3.82 + min( fy, 0.0 ), 3.9, wy ) + bx( y, 0.0, max( fy, 0.0 ), wy ) );
  gt = st == 3 ? vec3( 0.80, 0.93, 1.0 ) : vec3( 0.82, 0.97, 0.94 ); ic = mix( vec3( 0.018, 0.023, 0.027 ), vec3( 0.24, 0.235, 0.22 ), step( 0.42, h2 ) * step( 3.9 - 2.7 * fract( h2 * 13.0 ), y ) * 0.5 ); ic += vec3( 0.16, 0.16, 0.15 ) * exp( - max( 3.6 - y, 0.0 ) / max( - vk.y, 0.03 ) * 0.55 ) * ( 1.0 - sp );      // 올려다보면 방 천장이 보인다
  ic = mix( ic, vec3( 0.030, 0.037, 0.043 ), sp ); F0 = mix( 0.30, 0.15, sp ) * ( 0.88 + 0.24 * hw ); rg = 0.07 + 0.10 * sp; fc = vec3( 0.20, 0.21, 0.22 ); jt = ( vec2( hw, fract( hw * 71.0 ) ) - 0.5 ) * 0.9 + ( n1.rg - 0.5 ) * 1.6; float fr = max( mu * 0.85, tr * 0.7 ); al = mix( ic, fc, fr ); cv = 0.0; dp = - 1.0; op.x = 1.0 - fr; op.y = 1.0 - 0.6 * bx( x, qw - 0.30 * clamp( sk.x * 0.5, 0.0, 1.0 ), qw, wx ); }
 else if ( ty == 5 ) {      // 돌벽과 창
  float f = floor( v / 3.9 ), y = v - f * 3.9, n = max( 1.0, floor( W / 3.1 + 0.5 ) ), qw = W / n, b = floor( u / qw ), x = u - b * qw, hw = h1( vec3( f, b, sd ) ); op = vec4( 0.42, qw - 0.42, 0.85, 3.25 ); lp = vec2( x, y ); cv = step( v, H ); pw = ( qw - 0.84 ) * 0.5; fw = 0.045; dp = 0.45; fc = vec3( 0.10 ); hr = hw; cm = hw < 0.35 ? 0.6 : 0.0; F0 = 0.17; gt = vec3( 0.86, 0.95, 1.0 ); jt = vec2( hw, fract( hw * 71.0 ) ) - 0.5;
  al *= 1.0 - 0.35 * max( bx( mod( u, qw * 0.5 ), 0.0, 0.02, wx ), bx( mod( y, 0.65 ), 0.0, 0.02, wy ) ); al *= 0.94 + 0.12 * h1( vec3( floor( u / qw * 2.0 ), floor( v / 0.65 ), sd ) ); }
 else if ( ty == 6 ) { float q = clamp( vk.y * 0.12, - 0.2, 0.2 ); al = vec3( 0.30, 0.305, 0.31 ) * ( 1.0 - 0.70 * bx( mod( v, 0.45 ), 0.0, 0.2 - q, wy ) ) * ( 1.0 - 0.35 * bx( mod( u, 3.2 ), 0.0, 0.12, wx ) ); }
 else if ( ty == 7 ) al = vec3( 0.21, 0.22, 0.21 );
 else al = mix( wl, w2, 0.5 );
 // 풍화: 넓은 얼룩, 난간 꼭대기와 창 아래로 흘러내린 때, 땅에 가까운 곳의 어둠
 { float str = smoothstep( 0.42, 0.74, n2.g ), top = exp( - max( H + 1.2 - v, 0.0 ) * 0.16 ), sil = cv * bx( lp.x, op.x, op.y, wx ) * smoothstep( op.z - 1.1, op.z, lp.y ) * step( lp.y, op.z ); if ( ty != 7 && ty != 4 ) al *= ( 0.84 + 0.32 * n1.g ) * ( 1.0 - str * ( 0.13 + 0.30 * top + 0.16 * sil ) * ( ty == 6 ? 0.4 : 1.0 ) ) * mix( vec3( 1.0 ), vec3( 0.97, 0.95, 0.90 ), str );
  if ( ty != 7 ) { al *= 1.0 - 0.22 * bx( v, H + 0.9, H + 1.3, wy ); float gd = smoothstep( - 1.0, 16.0, v ); twA *= mix( 0.42, 1.0, gd ); twS *= mix( 0.55, 1.0, smoothstep( 0.0, 9.0, v ) ); } }
 float gl = 0.0; if ( dp < 0.0 ) { gl = op.x; twS *= op.y; }
 else {
  float us = ov * ( 1.0 - step( v, 0.0 ) ), sl = clamp( ov * sk.y, 0.0, 1.6 ), sh = bx( lp.y, oy - sl, oy, wy ) * step( 0.001, us ), se = clamp( - vk.y * ov, - 0.4, 0.4 ) * step( 0.001, us );      // 바닥판(0.2 m 나와 있다): 그 아래 그늘, 올려다보이는 밑면
  if ( us > 0.0 ) { float eg = bx( lp.y, oy + min( se, 0.0 ), 2.85, wy ), un = se < 0.0 ? bx( lp.y, oy + se, oy, wy ) : 0.0; al = mix( al, wl * 0.97, eg ); al *= 1.0 - 0.55 * un; twS *= 1.0 - 0.92 * sh; twA *= 1.0 - 0.28 * bx( lp.y, oy - 0.7, oy, wy ); }
  if ( cv > 0.0 ) {
   vec2 md = vec2( op.y - op.x, op.w - op.z ), vo = clamp( vk * dp, - md, md ), so = clamp( sk * dp, - md * 1.2, md * 1.2 ); vo.x *= mx; so.x *= mx; vec2 q = lp - vo;
   float cw = bx( lp.x, op.x, op.y, wx ) * bx( lp.y, op.z, op.w, wy ), li = bx( q.x + so.x, op.x, op.y, wx ) * bx( q.y + so.y, op.z, op.w, wy ); gl = bx( lp.x, max( op.x, op.x + vo.x ), min( op.y, op.y + vo.x ), wx ) * bx( lp.y, max( op.z, op.z + vo.y ), min( op.w, op.w + vo.y ), wy ); gl = min( gl, cw );
   float fr = max( 1.0 - bx( mod( q.x - op.x, pw ), fw, pw - fw, wx ), 1.0 - bx( q.y, op.z + fw, op.w - fw, wy ) ), up = max( - vk.y, 0.04 );
   ic = vec3( 0.022, 0.023, 0.024 ) + vec3( 0.20, 0.19, 0.17 ) * exp( - max( op.w - q.y, 0.0 ) / up * 0.7 ) * ( 0.4 + 0.6 * fract( hr * 77.0 ) );      // 어두운 방, 올려다보면 천장
   ic = mix( ic, mix( vec3( 0.40, 0.385, 0.35 ), vec3( 0.27, 0.24, 0.20 ), fract( hr * 17.0 ) ) * ( 0.80 + 0.20 * sin( q.x * 21.0 + hr * 40.0 ) * ( 1.0 - smoothstep( 0.05, 0.2, wx ) ) ), cm );
   al = mix( al, al * 0.62, cw - gl ); al = mix( al, mix( ic * 0.72, fc, fr ), gl ); twS *= mix( 1.0, li, cw ); twA *= mix( 1.0, 0.60, cw ); gl *= 1.0 - fr; } }
 diffuseColor.rgb = al;
 if ( gl > 0.004 ) { vec3 n = normalize( tN + ( tX * jt.x + tY * jt.y ) * ( cv > 0.0 ? 0.045 : 0.022 ) ), R = ( vec4( reflect( - tV, n ), 0.0 ) * viewMatrix ).xyz; float F = F0 + ( 1.0 - F0 ) * pow( 1.0 - clamp( dot( tN, tV ), 0.0, 1.0 ), 5.0 ); if ( cv > 0.0 ) F *= fract( hr * 41.0 + jt.x * 3.0 ) < 0.24 ? 0.30 : 0.85 + 0.3 * fract( hr * 23.0 );      // 열어 둔 창은 비치지 않고 어둡다
  R.y = abs( R.y ); vec3 ev = envR( R, rg ); { float az = atan( R.x, R.z ) * 9.0 + sd, k0 = floor( az ), sy0 = 0.035 + 0.17 * pow( h1( vec3( k0, 3.0, 9.0 ) ), 2.0 ); ev = mix( ev, ev * vec3( 0.40, 0.43, 0.47 ) + vec3( 0.010, 0.012, 0.013 ), smoothstep( sy0 + 0.012, sy0 - 0.012, R.y ) * 0.85 ); }      // 맞은편 건물과 나무의 윤곽이 낮은 곳에 비친다
  twE = gt * ev * F * gl; float s = max( dot( R, uSnW ), 0.0 ); twE += vec3( 1.0, 0.94, 0.84 ) * ( smoothstep( 0.99985, 0.99996, s ) * 26.0 + pow( s, 900.0 ) * 0.5 ) * F * gl; diffuseColor.rgb *= 1.0 - F * gl; }
`.replace(/FH0/g, String(FH));
  function mat() {
    if (M) return M; M = new THREE.MeshLambertMaterial({ color: 0xffffff }); M.customProgramCacheKey = () => 't3tw';
    M.onBeforeCompile = sh => { Object.assign(sh.uniforms, { tRk: T3.rkT, tNum: { value: numT || (numT = nums()) }, tEnv: T3Man.env.tEnv, uEaz: T3Man.env.uEaz, uSnW: { get value() { return T3.sunDir; } } }); sh.vertexShader = VS + sh.vertexShader.replace('#include <begin_vertex>', BEG); sh.fragmentShader = PARS + T3City.ENV + sh.fragmentShader.replace('#include <map_fragment>', MAP).replace('#include <emissivemap_fragment>', '#include <emissivemap_fragment>\n totalEmissiveRadiance += twE;').replace('#include <aomap_fragment>', ' reflectedLight.directDiffuse *= twS; reflectedLight.indirectDiffuse *= twA;'); }; return M;
  }
  const info = k => SZ[k] ? { unit: 'm', variants: 3, lods: 2, shadow: false, rot: false, size: SZ[k][0] } : null;
  return { FT, info, geo, mat, swap: k => T3City.on && SZ[k + 'P'] ? k + 'P' : k };
})();
