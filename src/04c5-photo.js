/* ===== 사진 자료와 사진 같은 빛 (T3Photo, T3 에 덧붙인다) =====
   assets/ 폴더의 하늘 사진·촬영 질감을 내려받아 고급 3D 화면에 쓴다. 자료를 못 받으면(인터넷 없이 처음 열 때, 파일로 직접 열 때) 코드로 그린 예전 화면이 나온다.
   빛의 단위: 햇빛과 하늘빛을 함께 받는 평평한 흰 땅의 밝기 = 1. 재질의 색은 실제 반사율(마른 아스팔트 0.12, 풀 0.05~0.1)에 가깝게 둔다.
   하늘(T3_SKIES, tools/make_sky.py 가 만든다): el 해 높이(도), k 배경 그림의 가장 밝은 값, sun 해를 마주 본 면이 받는 빛, sh 하늘과 땅에서 오는 빛(구면 조화 9개), hz 지평선 둘레의 빛 32칸(가운데 = 해가 있는 쪽) */
const T3_AIRY = { morning: 1700, soft: 2900, coast: 3100, sunset: 2600, rain: 750, fog: 130 };      // 공기의 맑기: 이만큼 먼 것이 1/e 만 남는다(m, 없으면 3,300)
const T3_GLOW = 0.30;      // 해 쪽 지평선의 공기가 더 밝은 정도(지평선 평균 밝기에 대한 비율)
const T3_SKYSET = { river: 'day', hills: 'coast', alpine: 'day', blossom: 'day', forest: 'soft', coast: 'coast' };
const T3_AV = /*@@ASSETS@@*/{};      // 파일마다 내용의 해시(build.py 가 채운다). 주소 뒤에 붙여서, 한 번 받은 그림은 내용이 바뀌기 전까지 다시 받지 않는다(sw.js)
const T3Photo = {
  M: new Map(), dir: 'assets/',
  // 받을 자리: 폰·태블릿은 작게 만들어 둔 것(assets/s)이 있으면 그것
  path(n) { return this.lite() && T3_AV['s/' + n] ? 's/' + n : n; },
  url(n) { const p = this.path(n), v = T3_AV[p]; return this.dir + p + (v && /^http/.test(location.protocol) ? '?v=' + v : ''); },
  // 고른 코스의 그림을 미리 받아 둔다(풀지는 않는다: 메모리를 쓰지 않게). 홈 화면에서 한가할 때 부른다. 휴대폰 데이터나 데이터 절약이 켜져 있으면 받지 않는다
  async warm(def) {
    const c = navigator.connection || {}; if (!def || !/^http/.test(location.protocol) || !navigator.onLine || c.saveData || c.type === 'cellular' || typeof createImageBitmap === 'undefined') return; const W = this.W || (this.W = new Set()), my = this.wk = (this.wk || 0) + 1;
    for (const n of new Set(this.list(def))) { if (this.wk !== my || (typeof Game !== 'undefined' && Game.running)) return; const u = this.url(n); if (W.has(u) || this.M.has(n)) continue; try { const r = await fetch(u, { priority: 'low' }); if (r.ok) { await r.arrayBuffer(); W.add(u); } } catch (e) { return; } }
  },
  // 그림 하나를 받아 푼다(다른 스레드에서 풀리므로 화면이 멈추지 않는다). 꼭짓점 자료(.bin)는 눌러 둔 것(gzip)이면 푼다
  get(n) {
    let e = this.M.get(n); if (e && !e.off) return e.p;
    if (e) e.off = 0; else this.M.set(n, e = { im: null, tx: null, p: null, off: 0 });
    e.p = (async () => { const r = await this.grab(this.url(n)); if (!r.ok) throw new Error(n + ' ' + r.status); if (n.endsWith('.json')) return e.im = await r.json(); if (n.endsWith('.bin')) { const b = await r.arrayBuffer(), h = new Uint8Array(b, 0, 2); return e.im = h[0] === 31 && h[1] === 139 ? await new Response(new Blob([b]).stream().pipeThrough(new DecompressionStream('gzip'))).arrayBuffer() : b; } const im = await createImageBitmap(await r.blob(), { colorSpaceConversion: 'none', premultiplyAlpha: 'none' }); if (e.tx) { e.tx.image = im; e.tx.needsUpdate = true; } return e.im = im; })().catch(er => { if (e.tx) e.off = 1; else this.M.delete(n); this.err = String(er && er.message || er); return null; });
    return e.p;
  },
  // 와이파이가 잠깐 끊기거나 서버가 바쁘면 두 번까지 다시 청한다(없는 파일이면 바로 그만둔다)
  async grab(u, k = 0) { try { const r = await fetch(u); if (r.ok || r.status === 404 || k > 1) return r; } catch (er) { if (k > 1 || !navigator.onLine) throw er; } await new Promise(f => setTimeout(f, 500 * (k + 1))); return this.grab(u, k + 1); },
  has(n) { const e = this.M.get(n); return !!(e && (e.im || e.up)); },
  // 다른 코스로 옮기면 그 코스에 안 쓰는 그림은 메모리에서 내린다(여러 코스를 이어 달려도 태블릿의 메모리가 불어나지 않게). 재질이 들고 있는 텍스처는 그대로 두고, 다시 받으면 거기에 채운다
  rest(def) { const K = new Set(this.list(def)); for (const [n, e] of this.M) if (!K.has(n) && (e.up || (e.im && e.im.close))) { if (e.tx) { e.tx.dispose(); this.hold(e); } if (e.im) e.im.close(); e.im = null; e.up = 0; e.off = 1; } },
  // 그림이 없는 텍스처: 크기만 남기고, 다시 받을 때까지 three.js 가 칩에 올리려 들지 않게 한다(version 0)
  hold(e) { const t = e.tx, im = t.image; if (im && im.close) t.image = { width: im.width, height: im.height }; t.version = 0; },
  // 그래픽 칩과 끊기면 칩에 올려 둔 그림이 모두 사라진다: 다시 받게 한다
  lost() { for (const e of this.M.values()) if (e.up) { e.up = 0; e.off = 1; this.hold(e); } },
  // 받아 둔 그림 → 텍스처(한 번 만들면 함께 쓴다). 그래픽 칩에 올리고 나면 풀어 둔 그림은 메모리에서 내린다(e.up): 들고 있으면 같은 그림이 두 벌이라 메모리가 작은 태블릿에서 탭이 죽을 수 있다. keep: 꾸미기 미리 보기와 함께 쓰는 그림은 그대로 둔다
  tex(n, o) {
    o = o || {}; const e = this.M.get(n); if (!e || !(e.im || e.up)) return null; if (e.im && o.sm) { const c = e.sm = document.createElement('canvas'); c.width = 256; c.height = 69; c.getContext('2d', T3_RD).drawImage(e.im, 0, 0, 256, 68.27); } if (e.tx) return e.tx;
    const t = e.tx = new THREE.Texture(e.im); t.flipY = false; t.colorSpace = o.srgb ? THREE.SRGBColorSpace : THREE.NoColorSpace; if (o.wrap !== 0) t.wrapS = t.wrapT = THREE.RepeatWrapping; else if (o.wrapS) t.wrapS = THREE.RepeatWrapping;
    t.generateMipmaps = o.mip !== false; t.minFilter = o.mip === false ? THREE.LinearFilter : THREE.LinearMipmapLinearFilter; t.magFilter = THREE.LinearFilter; t.anisotropy = Math.min(o.an || 4, T3.rd ? T3.rd.capabilities.getMaxAnisotropy() : 4); t.needsUpdate = true;
    if (!o.keep) t.onUpdate = () => { const im = e.im; if (im && im.close) { t.image = { width: im.width, height: im.height }; im.close(); e.im = null; e.up = 1; } }; return t;      // 크기는 남겨 둔다(다음 코스를 만들 때 읽는다)
  },
  im(n) { const e = this.M.get(n); return e && e.im; },
  drop(n) { const e = this.M.get(n); if (!e) return; if (e.tx) e.tx.dispose(); if (e.im && e.im.close) e.im.close(); this.M.delete(n); },
  lite() { return typeof navigator !== 'undefined' && (navigator.maxTouchPoints || 0) > 0 && matchMedia('(pointer:coarse)').matches; },
  skyOf(def) { const s = typeof Store !== 'undefined' ? Store.d.settings.tod : ''; if (def.theme === 'night') return 'dusk'; return T3_SKIES[s] && T3_TOD[s] ? (s === def.sky ? 'day' : s) : def.sky || T3_SKYSET[def.theme] || 'spring'; },
  // 이 코스에 필요한 그림들
  list(def) { const L = [...T3Man.FILES, ...T3Crowd.FILES, ...T3Goods.list(def)], s = this.skyOf(def), G = T3_PG[def.theme]; if (s) { L.push('sky/' + s + '.jpg'); if (!(G && G.city) && T3.rngName(def)) L.push('range/' + T3.rngName(def) + '.webp'); if (G && G.city) { L.push('ground/asphalt.webp', 'ground/' + G.road + '.webp', ...T3Night.files()); for (const k of T3.tkNames(def)) L.push('trees/' + k + '.json', ...['', 'b', 'f', 'n'].map(q => 'trees/' + k + q + '.webp')); } else if (G) { for (const n of G.g) L.push('ground/' + n + '.webp'); L.push('ground/meadow.webp', 'ground/asphalt.webp', 'ground/' + G.road + '.webp', 'plants/grass.webp'); L.push('trees/grove.webp', 'trees/groven.webp'); for (const k of T3.tkNames(def)) L.push('trees/' + k + '.json', ...['', 'b', 'f', 'n'].map(q => 'trees/' + k + q + '.webp')); L.push(...T3Rocks.list(def)); } } L.push(...T3City.list(def)); return L; },
  // 다 받을 때까지 기다린다. ms 동안 새로 온 것이 하나도 없거나 90초가 지나면 받은 것만으로 간다. on(받은 수, 전체)
  ready(def, ms, on) {
    if (!def || typeof createImageBitmap === 'undefined') return Promise.resolve(false); const L = this.list(def); let n = 0, t = 0;
    return new Promise(ok => { const end = v => { clearTimeout(t); clearTimeout(t9); ok(v); }, wait = () => { clearTimeout(t); t = setTimeout(end, ms || 15000, false); }, t9 = setTimeout(end, 90000, false); wait(); Promise.all(L.map(a => this.get(a).then(x => { n++; wait(); if (on) on(n, L.length); return x; }))).then(a => end(a.every(x => x))); });
  },
  full(def) { return this.list(def).every(a => this.has(a) || a.startsWith('goods/')); }      // 길가의 물건(goods)은 못 받아도 된다: 그것만 예전 모델로 그린다
};

// 색 변환: 필름처럼 밝은 곳이 부드럽게 눌리고 색이 탁해지지 않는 곡선(AgX) + 조금 진한 색과 대비
// 그 위에 사진 같은 보정(t3gr, 감마 값에서): 뿌연 검정을 걷고, 가운데 밝기를 축으로 대비를 키우고(S 곡선), 옅은 색일수록 조금 더 진하게, 보랏빛 도는 하늘은 하늘빛으로, 연두로 뜨는 잎은 풀빛으로
const T3_GRF = 'vec3 t3gr( vec3 v ) { const vec3 W = vec3( 0.2126, 0.7152, 0.0722 ); const float P = 0.47, K = 1.36; v = clamp( ( v - 0.024 ) / 0.976, 0.0, 1.0 ); float l0 = max( dot( v, W ), 1e-4 ); vec4 a = vec4( v, l0 ), c = mix( P * pow( a / P, vec4( K ) ), 1.0 - ( 1.0 - P ) * pow( ( 1.0 - a ) / ( 1.0 - P ), vec4( K ) ), step( P, a ) );\n' +
  ' vec3 q = 0.5 * c.rgb + 0.5 * v * ( c.a / l0 ); float l = dot( q, W ), mx = max( q.r, max( q.g, q.b ) ), mn = min( q.r, min( q.g, q.b ) ), s = ( mx - mn ) / max( mx, 1e-3 ); q = l + ( q - l ) * ( 1.06 + 0.26 * ( 1.0 - s ) * min( s * 4.0, 1.0 ) );\n' +
  ' float bl = clamp( q.b - max( q.r, q.g ), 0.0, 1.0 ) * clamp( 1.5 - 1.7 * s, 0.0, 1.0 ), yg = clamp( min( q.r, q.g ) - q.b, 0.0, 1.0 ) * smoothstep( - 0.01, 0.06, q.g - q.r ); q = q * ( 1.0 - 0.34 * yg ) + vec3( - 0.45 * bl - 0.09 * yg, 0.28 * bl - 0.10 * yg, 0.10 * yg );\n' +
  ' return clamp( q + vec3( 0.014, 0.004, - 0.014 ) * clamp( l * 2.0 - 1.0, 0.0, 1.0 ), 0.0, 1.0 ); }\n';
const T3_AGX = T3_GRF + 'vec3 CustomToneMapping( vec3 color ) {\n const mat3 mi = mat3( 0.842479062253094, 0.0423282422610123, 0.0423756549057051, 0.0784335999999992, 0.878468636469772, 0.0784336, 0.0792237451477643, 0.0791661274605434, 0.879142973793104 );\n' +
  ' const mat3 mo = mat3( 1.19687900512017, -0.0528968517574562, -0.0529716355144438, -0.0980208811401368, 1.15190312990417, -0.0980434501171241, -0.0990297440797205, -0.0989611768448433, 1.15107367264116 );\n' +
  ' vec3 v = clamp( ( log2( max( mi * ( color * toneMappingExposure ), 1e-6 ) ) + 12.47393 ) / 16.5, 0.0, 1.0 ), v2 = v * v, v4 = v2 * v2;\n' +
  ' v = 15.5 * v4 * v2 - 40.14 * v4 * v + 31.96 * v4 - 6.868 * v2 * v + 0.4298 * v2 + 0.1191 * v - 0.00232;\n' +
  ' v = pow( max( v, 0.0 ), vec3( 1.32, 1.31, 1.30 ) ); float l = dot( v, vec3( 0.2126, 0.7152, 0.0722 ) ); v = mo * ( l + ( v - l ) * 1.30 );\n return pow( max( t3gr( v ) + ( fract( sin( dot( gl_FragCoord.xy, vec2( 12.9898, 78.233 ) ) ) * 43758.5453 ) - 0.5 ) / 255.0, 0.0 ), vec3( 2.2 ) );\n}';      // 끝에 아주 옅은 잡음: 먼 공기와 하늘의 고운 색 변화가 띠로 끊기지 않는다
// 안개(먼 공기의 빛): 보는 방향의 지평선 하늘빛(uHz 0~4)으로 물든다. 색 변환 전에 섞어야 먼 것이 하늘과 같은 색으로 녹는다. uHz[5] = (짙기 1/m, 곡선, 0). 짙기가 0 이면 예전처럼 시작·끝 거리로
const T3_HZ = 'vec3 t3hz( vec3 d ) { vec2 q = normalize( d.xz + vec2( 1e-5, 0.0 ) ); return uHz[ 0 ] - uHz[ 1 ] * q.y + uHz[ 2 ] * q.x + uHz[ 3 ] * ( q.y * q.y - q.x * q.x ) - uHz[ 4 ] * ( 2.0 * q.x * q.y ); }\n';
// 공기를 지나며 섞이는 정도(t3fg, 색마다): 맑은 날일수록 파란빛이 먼저 흩어져 먼 숲과 산이 푸르스름해진 뒤에 지평선 빛으로 녹는다. 짙은 안개·비는 색에 상관없이 고르게 가린다
const T3_FOGF = 'vec3 t3fg( float d ) { float s = clamp( 1.0 - uHz[ 5 ].x * 900.0, 0.0, 1.0 ); return 1.0 - exp( - pow( d * uHz[ 5 ].x * ( 1.0 + s * vec3( - 0.24, 0.0, 0.36 ) ), vec3( uHz[ 5 ].y ) ) ); }\n';
const T3_PSKY_FS = 'uniform sampler2D tSky; uniform float uK, uAz, uTime, uFg; uniform vec3 uSun, uSunC, uHz[ 6 ]; varying vec3 vDir;\n' + T3_HZ +
  'void main() { vec3 d = normalize( vDir ); float el = asin( clamp( d.y, -1.0, 1.0 ) ), sd = max( dot( d, uSun ), 0.0 );\n' +
  ' vec3 c = pow( texture2D( tSky, vec2( fract( atan( d.x, - d.z ) / 6.283185307 + 0.5 - uAz ), clamp( ( 1.570796327 - el ) / 1.675516082, 0.001, 0.999 ) ) ).rgb, vec3( 2.2 ) ) * uK;\n' +
  ' c = mix( c, t3hz( d ), max( 0.55 * exp( - max( d.y, 0.0 ) * 17.0 ), smoothstep( 0.03, -0.004, d.y ) ) ); c = mix( c, t3hz( d ), uFg * smoothstep( 0.9, 0.25, d.y ) );\n' +      // uFg: 짙은 안개는 하늘 아래쪽까지 덮는다
  ' c += uSunC * ( pow( sd, 26.0 ) * 0.05 + pow( sd, 380.0 ) * 0.35 + smoothstep( 0.99986, 0.99993, sd ) * 14.0 );\n' +
  ' gl_FragColor = vec4( c, 1.0 );\n#include <tonemapping_fragment>\n#include <colorspace_fragment>\n gl_FragColor.rgb += ( fract( sin( dot( gl_FragCoord.xy, vec2( 12.9898, 78.233 ) ) ) * 43758.5453 ) - 0.5 ) / 200.0;\n}';

// 밤 도심의 가로등(04c5-night.js 가 자리를 채운다, uHz[5].z = 등의 수): 꼭짓점마다 가까운 등의 빛을 방향과 함께 더해 두고(vLpR 나머지, vLpD 그림자를 드리우는 등), 화소에서 해 대신 쓴다. uLp = 카메라에서 등까지, uLp[13].x = 그림자의 진하기
const T3_LAMP_VP = '#ifndef T3_LPX\n varying vec3 vLpR, vLpD; uniform vec3 uLp[ 14 ];\n#endif\n';
const T3_LAMP_VS = '#ifndef T3_LPX\n vLpR = vLpD = vec3( 0.0 ); if ( uHz[ 5 ].z > 0.5 ) { vec3 pr = mvPosition.xyz * mat3( viewMatrix ), a = vec3( 0.0 ); int m = int( uHz[ 5 ].z ); for ( int i = 0; i < m; i ++ ) { vec3 l = uLp[ i ] - pr; float r2 = dot( l, l ) + 0.01, ir = inversesqrt( r2 ), c = l.y * ir; l *= ir * 51.84 / r2 * smoothstep( 0.08, 0.52, c ) * ( 1.3 - 0.3 * c ); if ( i == 0 ) vLpD = mat3( viewMatrix ) * l; else a += l; } vLpR = mat3( viewMatrix ) * a; }\n#endif\n';
const T3_LAMP_FA = '\n float t3sf = 1.0; vec3 t3lc = directLight.color, t3lr = vec3( 0.0 );\n#ifdef USE_FOG\n if ( uHz[ 5 ].z > 0.5 ) {\n#ifdef T3_LPX\n  t3lr = t3Lr; vec3 t3ld = t3Ld;\n#else\n  t3lr = vLpR; vec3 t3ld = vLpD;\n#endif\n  float l = length( t3ld ); directLight.direction = t3ld / max( l, 1e-4 ); directLight.color *= l; t3sf = uLp[ 13 ].x; }\n#endif\n';
const T3_LAMP_FB = '\n { float l = length( t3lr ); if ( l > 1e-4 ) { directLight.direction = t3lr / l; directLight.color = t3lc * l; RE_Direct( directLight, geometryPosition, geometryNormal, geometryViewDir, geometryClearcoatNormal, material, reflectedLight ); } }\n';

// 물: 물결마다 하늘 사진을 비추고, 낮은 각도에는 건너편 기슭의 어두운 숲이 비친다. 안개는 화소마다 계산한다(아주 큰 판이라 꼭짓점 값으로는 틀린다)
const T3_PWATER_FS = 'uniform sampler2D tSky, tW; uniform float uK, uAz, uBank, uChop; uniform vec3 uSun, uSunC, uDeep, uBankC, uHz[ 6 ]; uniform vec2 uO0, uO1, uO2, uO3; varying vec3 vW;\n' + T3_HZ + T3_FOGF +
  T3_WAVE.map((w, k) => 'const vec3 W' + k + ' = vec3(' + Math.cos(w[1]).toFixed(5) + ', ' + Math.sin(w[1]).toFixed(5) + ', ' + (1 / w[0]).toFixed(6) + ');').join('\n') + '\n' +
  'vec2 wu( vec3 w, vec2 o ) { return vec2( vW.x * w.x + vW.z * w.y, vW.z * w.x - vW.x * w.y ) * w.z + o; }\nvec2 ws( vec3 w, vec2 o, float b ) { vec2 s = texture2D( tW, wu( w, o ), b ).rg * 2.0 - 1.0; return vec2( s.x * w.x - s.y * w.y, s.x * w.y + s.y * w.x ); }\n' +
  'vec3 sky( vec3 d ) { float el = asin( clamp( d.y, 0.0, 1.0 ) ); return pow( texture2D( tSky, vec2( fract( atan( d.x, - d.z ) / 6.283185307 + 0.5 - uAz ), clamp( ( 1.570796327 - el ) / 1.675516082, 0.001, 0.999 ) ) ).rgb, vec3( 2.2 ) ) * uK; }\n' +
  'void main() { vec3 V = cameraPosition - vW; float dist = length( V ); V /= dist; if ( uBank > 0.5 && dist > 1050.0 ) discard;\n' +
  ' float g = smoothstep( 0.34, 0.66, texture2D( tW, wu( W3, uO3 ) ).b * 0.6 + texture2D( tW, wu( W3, uO3 ) * 3.1 + 0.37 ).b * 0.4 ), am = uChop * ( 0.4 + 0.9 * g ) * ( 1.0 - 0.5 * smoothstep( 30.0, 420.0, dist ) );\n' +
  ' vec2 s = ( ws( W0, uO0, -0.5 ) * 0.10 + ws( W1, uO1, -0.5 ) * 0.17 + ws( W2, uO2, 0.0 ) * 0.22 ) * am;\n' +
  ' vec3 N = normalize( vec3( - s.x, 1.0, - s.y ) ); float nv = max( dot( N, V ), 0.02 ); vec3 R = reflect( - V, N ); R.y = abs( R.y ) + 0.05 * am * smoothstep( 20.0, 220.0, dist ); R = normalize( R );\n' +      // 멀리서는 잔물결이 뭉개져 하늘의 조금 높은 곳이 비친다
  ' float fr = 0.02 + 0.98 * pow( 1.0 - nv, 5.0 ); fr = mix( fr, min( fr, 0.62 ), smoothstep( 30.0, 300.0, dist ) );\n' +
  ' vec3 rf = sky( R ); rf = mix( rf, t3hz( R ), exp( - R.y * 14.0 ) * 0.6 ); float bt = mix( 0.06, 0.20, smoothstep( 12.0, 170.0, dist ) ), bk = uBank * smoothstep( bt, bt * 0.3, R.y + ( texture2D( tW, vec2( atan( R.x, - R.z ) * 1.9, 0.31 ) ).b - 0.5 ) * 0.16 ); rf = mix( rf, uBankC, bk * 0.85 );\n' +
  ' vec3 H = normalize( V + uSun ); float nh = max( dot( N, H ), 0.0 ); vec3 c = mix( uDeep * ( 1.0 + 0.5 * clamp( dot( s, uSun.xz ) * 4.0, -0.5, 0.8 ) ), rf, fr ) + uSunC * ( pow( nh, 700.0 ) * 9.0 + pow( nh, 90.0 ) * 0.10 + pow( nh, 240.0 ) * 1.1 * smoothstep( 40.0, 320.0, dist ) ) * ( 0.3 + 0.7 * g );\n' +
  ' gl_FragColor = vec4( mix( c, t3hz( - V ), t3fg( dist ) ), 1.0 );\n#include <tonemapping_fragment>\n#include <colorspace_fragment>\n}';

Object.assign(T3, {
  // three.js 의 셰이더 조각을 고친다(재질을 만들기 전에 한 번)
  photoChunks() {
    const C = THREE.ShaderChunk, hz = this.hzU = { value: Array.from({ length: 6 }, () => new THREE.Vector3()) }, lp = this.lpU = { value: Array.from({ length: 14 }, () => new THREE.Vector3()) }, sd = this.shDU = { value: null };
    C.tonemapping_pars_fragment = C.tonemapping_pars_fragment.replace('vec3 ACESFilmicToneMapping( vec3 color ) {', 'vec3 ACESFilmicToneMapping( vec3 color ) {\n' + T3_GRADE).replace('vec3 CustomToneMapping( vec3 color ) { return color; }', T3_AGX);
    C.fog_pars_vertex = '#ifdef USE_FOG\n varying float vFogDepth; varying vec3 vFogC; uniform vec3 fogColor, uHz[ 6 ];\n' + T3_HZ + T3_LAMP_VP + '#endif';
    C.fog_vertex = '#ifdef USE_FOG\n vFogDepth = length( mvPosition.xyz ); vFogC = uHz[ 5 ].x > 0.0 ? t3hz( mvPosition.xyz * mat3( viewMatrix ) ) : fogColor;\n' + T3_LAMP_VS + '#endif';
    C.fog_pars_fragment = '#ifdef USE_FOG\n uniform vec3 uHz[ 6 ]; varying vec3 vFogC; varying float vFogDepth; uniform float fogNear, fogFar;\n#ifndef T3_LPX\n varying vec3 vLpR, vLpD;\n#endif\n uniform vec3 uLp[ 14 ];\n' + T3_FOGF + '#endif'; C.fog_fragment = '';
    { const s = C.lights_fragment_begin, a = 'getDirectionalLightInfo( directionalLight, directLight );', b = 'directLight.color *= ( directLight.visible && receiveShadow ) ? getShadow( directionalShadowMap[ i ]', c = 'RE_Direct( directLight, geometryPosition, geometryNormal, geometryViewDir, geometryClearcoatNormal, material, reflectedLight );', i = s.indexOf(a), j = s.indexOf(b, i), k = s.indexOf(c, j); if (i > 0 && j > i && k > j) C.lights_fragment_begin = s.slice(0, i) + a + T3_LAMP_FA + s.slice(i + a.length, j) + s.slice(j, k).replace('directLight.color *= ', 'float t3sw = ').replace(/#endif\s*$/, ' directLight.color *= mix( 1.0, t3sw, t3sf );\n#endif\n') + c + T3_LAMP_FB + s.slice(k + c.length); }
    C.tonemapping_fragment = '#ifdef USE_FOG\n gl_FragColor.rgb = mix( gl_FragColor.rgb, vFogC, uHz[ 5 ].x > 0.0 ? t3fg( vFogDepth ) : vec3( smoothstep( fogNear, fogFar, vFogDepth ) ) );\n#endif\n' + C.tonemapping_fragment;
    // 모든 재질이 안개색(uHz)을 함께 쓰게 한다: onBeforeCompile 에 무엇을 넣든 그 뒤에 덧붙인다
    const P = THREE.Material.prototype, add = sh => { sh.uniforms.uHz = hz; sh.uniforms.uLp = lp; sh.uniforms.tShD = sd; };
    Object.defineProperty(P, 'onBeforeCompile', { configurable: true, get() { return this._obc || add; }, set(f) { this._ob0 = f; this._obc = function (sh, rd) { f.call(this, sh, rd); add(sh); }; } });
    P.customProgramCacheKey = function () { return this._ob0 ? this._ob0.toString() : ''; };
  },
  // 방위 a 의 지평선 하늘빛(셰이더의 t3hz 와 같다)
  hzAt(a, out) { const H = this.hzU.value, x = Math.sin(a), y = -Math.cos(a), f = k => H[0][k] - H[1][k] * y + H[2][k] * x + H[3][k] * (y * y - x * x) - H[4][k] * 2 * x * y; return out.setRGB(f('x'), f('y'), f('z')); },
  // 하늘 사진이 정한 빛을 코스에 건다. az = 해가 있는 방위(라디안)
  photoLight(rt, P, tod, th) {
    const name = T3Photo.skyOf(rt.def), S = name && T3_SKIES[name], tx = S && T3Photo.full(rt.def) && T3Photo.tex('sky/' + name + '.jpg', { wrap: 0, wrapS: 1, mip: false, sm: 1 }); this.photo = !!tx; if (tx) T3Photo.rest(rt.def); this.photoGround(rt);
    if (!this.probe) { this.probe = new THREE.LightProbe(); this.scene.add(this.probe); }
    this.rd.toneMapping = tx ? THREE.CustomToneMapping : THREE.ACESFilmicToneMapping; this.rd.toneMappingExposure = tx ? 2.25 : 1; this.probe.visible = !!tx; this.hemi.visible = !tx; this.sky.material = tx ? this.skyP : this.sky0; const H = this.hzU.value;
    { const U = this.mBright.uniforms, F = this.mFinal.uniforms; U.uTh.value.set(tx ? 3 : 1, tx ? 8 : 1.8); F.uVig.value = tx ? 0.38 : 0.55; F.uSharp.value = tx ? 0.3 : 0.4; }
    if (!tx) { H[5].set(0, 1, 0); this.water.material = this.water0; if (this.wetK) this.wetK.value.w = -1; return false; }
    if (this.skyN && this.skyN !== name) T3Photo.drop('sky/' + this.skyN + '.jpg'); this.skyN = name;
    const az = P.sun[0] * Math.PI / 180, el = S.el * Math.PI / 180, sd = this.sunDir; sd.set(Math.sin(az) * Math.cos(el), Math.sin(el), -Math.cos(az) * Math.cos(el)); this.sun.position.copy(sd).multiplyScalar(200); this.sun.color.setRGB(S.sun[0] * 1.30, S.sun[1] * 1.22, S.sun[2] * 1.06);      // 카메라의 햇빛 색온도: 볕은 조금 따뜻하게, 그늘은 덜 파랗게
    this.sun.intensity = 1; { const k = clamp(sd.y * 1.7, 0.28, 1), G = this.pgU(); G.uPq.value.y = 0.075 * k; G.uPq.value.z = k * k; G.uMk.value.w = 0.013 * k; }      // 해가 낮으면 작은 요철도 크게 드러난다
    // 구면 조화 계수를 방위 az 만큼 돌린다: 고르게 뿌린 방향에서 읽어 다시 맞춘다
    { const Y = (x, y, z) => [0.282095, 0.488603 * y, 0.488603 * z, 0.488603 * x, 1.092548 * x * y, 1.092548 * y * z, 0.315392 * (3 * z * z - 1), 1.092548 * x * z, 0.546274 * (x * x - y * y)], N = 600, c = Math.cos(az), s = Math.sin(az), o = this.probe.sh.coefficients; for (const v of o) v.set(0, 0, 0);
      for (let i = 0; i < N; i++) { const y = 1 - 2 * (i + 0.5) / N, r = Math.sqrt(1 - y * y), a = i * 2.39996323, x = Math.cos(a) * r, z = Math.sin(a) * r, A = Y(x * c + z * s, y, z * c - x * s), B = Y(x, y, z), L = [0, 0, 0]; for (let k = 0; k < 9; k++) for (let q = 0; q < 3; q++) L[q] += S.sh[k][q] * A[k]; const lm = L[0] * 0.2126 + L[1] * 0.7152 + L[2] * 0.0722; for (let q = 0; q < 3; q++) L[q] = (L[q] + (lm - L[q]) * 0.30) * 0.94; for (let k = 0; k < 9; k++) { const w = B[k] * 4 * Math.PI / N; o[k].x += L[0] * w; o[k].y += L[1] * w; o[k].z += L[2] * w; } } }
    // 지평선 하늘빛을 방위의 삼각함수 다섯 개로 줄인다
    { const n = S.hz.length; for (let k = 0; k < 5; k++) H[k].set(0, 0, 0); S.hz.forEach((c, i) => { const f = (i + 0.5) / n * 2 * Math.PI - Math.PI + az, b = [1, 2 * Math.cos(f), 2 * Math.sin(f), 2 * Math.cos(2 * f), 2 * Math.sin(2 * f)]; for (let k = 0; k < 5; k++) { H[k].x += c[0] * b[k] / n; H[k].y += c[1] * b[k] / n; H[k].z += c[2] * b[k] / n; } }); }
    const wet = !!(tod && tod.road), mist = !!(tod && tod.fog[0] < 0.3);
    if (!wet && !mist && !this.city) { const l = H[0].x * 0.2126 + H[0].y * 0.7152 + H[0].z * 0.0722, m = Math.max(S.sun[0], S.sun[1], S.sun[2], 1e-3), g = T3_GLOW * l, c1 = Math.cos(az), s1 = Math.sin(az), c2 = Math.cos(2 * az), s2 = Math.sin(2 * az), B = [0.375, 0.5 * c1, 0.5 * s1, 0.125 * c2, 0.125 * s2]; for (let k = 0; k < 5; k++) { H[k].x += g * B[k] * S.sun[0] / m; H[k].y += g * B[k] * S.sun[1] / m; H[k].z += g * B[k] * S.sun[2] / m * 0.92; } }      // 해가 있는 쪽의 공기는 햇빛을 앞으로 흩어 더 밝고 따뜻하다
    const Eg = [0, 1, 2].map(k => (S.sun[k] * sd.y + S.sky[k]) / Math.PI);
    if (wet) { this.matR.specular.setScalar(0); this.matR.color.setScalar(1); const w = { river: 0.8, hills: 0.7, alpine: 0.35, blossom: 0.9, forest: 1, coast: 0.25 }[rt.def.theme] || 0; this.wetK.value.set(0.026 * Eg[0], 0.036 * Eg[1], 0.020 * Eg[2], rt.def.scene === 'causeway' ? 0 : w); } else this.wetK.value.w = -1;
    if (!wet) { this.matR.specular.setScalar(0.035); this.matR.shininess = 14; this.wetU.value = 0.07; this.wetC.value.setRGB(H[0].x, H[0].y, H[0].z); }      // 마른 아스팔트: 낮은 각도에서만 하늘빛이 옅게 돈다
    H[5].set(1 / (T3_AIRY[name] || 3300), 1.15, 0); const F = this.fogL; F.setRGB(H[0].x, H[0].y, H[0].z);
    const U = this.skyPU; U.tSky.value = tx; U.uK.value = S.k; U.uAz.value = az / (2 * Math.PI); U.uSun.value.copy(sd); U.uSunC.value.setRGB(S.sun[0] / 3, S.sun[1] / 3, S.sun[2] / 3); if (wet || mist) U.uSunC.value.setScalar(0); U.uFg.value = mist ? 1 : 0;
    if (P.water) {      // 물
      if (!this.waterP) { const v = () => ({ value: new THREE.Vector2() }), W = this.waterPU = { tSky: { value: null }, tW: { value: null }, uK: { value: 1 }, uAz: { value: 0 }, uBank: { value: 1 }, uChop: { value: 1 }, uSun: { value: sd }, uSunC: { value: new THREE.Color() }, uDeep: { value: new THREE.Color() }, uBankC: { value: new THREE.Color() } }; for (let k = 0; k < 4; k++) W['uO' + k] = this.waterU['uO' + k]; this.waterP = new THREE.ShaderMaterial({ uniforms: W, vertexShader: 'varying vec3 vW; void main() { vec4 w = modelMatrix * vec4( position, 1.0 ); vW = w.xyz; gl_Position = projectionMatrix * viewMatrix * w; }', fragmentShader: T3_PWATER_FS, fog: false }); }
      const W = this.waterPU, sea = rt.def.theme === 'coast', E = [0, 1, 2].map(k => (S.sun[k] * sd.y + S.sky[k]) / Math.PI); W.tSky.value = tx; W.tW.value = this.waveT || (this.waveT = this.waveTex()); W.uK.value = S.k; W.uAz.value = az / (2 * Math.PI); W.uSunC.value.setRGB(S.sun[0] / 3, S.sun[1] / 3, S.sun[2] / 3);
      const a = sea ? [0.010, 0.042, 0.055] : [0.030, 0.042, 0.032]; W.uDeep.value.setRGB(a[0] * E[0], a[1] * E[1], a[2] * E[2]); W.uBankC.value.setRGB(0.030 * E[0], 0.048 * E[1], 0.022 * E[2]); W.uBank.value = sea ? 0 : 1; W.uChop.value = sea ? 1.7 : 1; }
    this.water.material = P.water ? this.waterP : this.water0;
    { const l = c => c[0] * 0.2126 + c[1] * 0.7152 + c[2] * 0.0722, h = l(S.sky), s = l(S.sun) * sd.y; this.layA = 1 - Math.sqrt(h / (h + s)); } this.cshU.value *= 0.7;
    if (this.city) T3Night.light(this, S, (x, y, z) => { const A = [0.282095, 0.488603 * y, 0.488603 * (z * Math.cos(az) - x * Math.sin(az)), 0.488603 * (x * Math.cos(az) + z * Math.sin(az))], L = [0, 0, 0]; for (let k = 0; k < 4; k++) for (let q = 0; q < 3; q++) L[q] += S.sh[k][q] * A[k]; return L.map(v => Math.max(0, v)); });
    return true;
  }
});
