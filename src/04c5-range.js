/* ===== 먼 산줄기 (T3 에 덧붙인다) =====
   assets/range/<이름>.webp: 실제 지형의 고도 자료로 그린 한 바퀴의 산(tools/make_range.py). RGB = 그 코스의 햇빛을 받은 산의 빛, 투명도 = 공기를 뚫고 보이는 정도(하늘은 0).
   카메라를 따라다니는 띠 하나라서 그리기 호출은 하나다. 안개는 하늘과 같은 지평선 빛(uHz)으로 화면에서 섞는다. */
const T3_RNG_OF = { river: 'river', hills: 'hills', forest: 'jirisan', alpine: 'alpine', blossom: 'gyeongju', coast: 'jeju' };      // GPX 로 불러온 코스는 풍경이 같은 곳의 산을 쓴다
const T3_RNG_FS = 'uniform sampler2D tR; uniform float uK, uVis, uDy, uV0; uniform vec3 uTint, uLo, uHz[ 6 ]; varying vec2 vU; varying vec3 vD;\n' + T3_HZ +
  'void main() { vec4 t = texture2D( tR, vec2( vU.x, min( vU.y, uV0 ) ), 4.0 * smoothstep( 0.004, 0.0, vD.y ) + 3.0 * smoothstep( 0.0, -0.03, vD.y ) ); float cv = smoothstep( 0.02, 0.085, t.a ); if ( cv < 0.01 ) discard;\n' +
  ' { float dy = max( uDy, fwidth( vU.y ) ) * 1.6; if ( texture2D( tR, vU - vec2( 0.0, dy ) ).a < 0.05 ) { vec4 b = texture2D( tR, vU + vec2( 0.0, dy ) ); if ( b.a > t.a ) { cv = clamp( t.a / b.a, 0.0, 1.0 ); t = b; } } }\n' +      // 하늘과 맞닿은 가장자리: 덜 덮인 화소를 뿌연 공기로 읽으면 산에 흰 테가 생긴다
  ' float T = pow( t.a, uVis ) * mix( uLo.z, 1.0, smoothstep( uLo.x, uLo.y, vD.y ) ); vec3 h = t3hz( vD ); h *= mix( vec3( 0.80, 0.89, 1.0 ), vec3( 1.0 ), smoothstep( 0.55, 0.10, T ) * 0.6 + smoothstep( 0.05, -0.002, vD.y ) * 0.4 );\n' +      // 그늘진 공기는 지평선보다 조금 어둡고 푸르다
  ' gl_FragColor = vec4( mix( h, t.rgb * uK * uTint, T ), cv );\n#include <tonemapping_fragment>\n#include <colorspace_fragment>\n}';
Object.assign(T3, {
  rngName(def) { return T3_RANGE[def.id] ? def.id : T3_RANGE[T3_RNG_OF[def.theme]] ? T3_RNG_OF[def.theme] : ''; },
  // 산의 띠를 backG 에 단다. 그림이 아직 없으면 false
  rangeP(rt, P) {
    const n = this.photo && !this.city ? this.rngName(rt.def) : '', tx = n && T3Photo.has('range/' + n + '.webp') && T3Photo.tex('range/' + n + '.webp', { srgb: 1, an: 1, wrap: 0, wrapS: 1 }); if (this.rngN && this.rngN !== n) T3Photo.drop('range/' + this.rngN + '.webp'); this.rngN = n; if (!tx) return false; if (this.tod === 'fog') return true;      // 짙은 안개 속에서는 산이 보이지 않는다
    // 산자락은 눈높이보다 한참 아래까지 이어 둔다: 높은 고개에서는 불러온 땅의 끝이 지평선보다 낮아서 그 사이로 하늘이 비친다
    const K = T3_RANGE[n], N = 72, R = 6000, pos = [], uv = [], idx = []; for (let i = 0; i <= N; i++) { const a = i / N * 6.28318531; for (let k = 0; k < 2; k++) { pos.push(Math.sin(a) * R, (k ? K[2] : -0.4) * R, -Math.cos(a) * R); uv.push(i / N, k ? 0 : 1 + (K[1] + 0.4) / (K[2] - K[1])); } if (i < N) { const q = i * 2; idx.push(q, q + 2, q + 1, q + 1, q + 2, q + 3); } }
    // 공기: 그림의 투명도는 아주 맑은 날(1/e 가 15~30 km)로 구워져 있어서, 가까운 땅이 뿌옇게 물드는 정도(T3_AIRY)에 견주면 산만 또렷한 그림처럼 떠 보인다 → 하늘마다 그만큼 더 뿌옇게. 산자락(uLo)은 낮게 깔린 안개에 녹아 불러온 땅의 끝과 이어진다
    // 빛: 그림은 그 코스의 기본 하늘로 구웠다. 시간대를 바꾸면 땅이 받는 빛(해 + 하늘)의 비율만큼 물들인다
    const sn = T3Photo.skyOf(rt.def), S1 = T3_SKIES[sn], S0 = T3_SKIES[rt.def.sky || T3_SKYSET[rt.def.theme]] || S1, E = (S, k) => S.sun[k] * Math.sin(S.el * Math.PI / 180) + S.sky[k], tn = [0, 1, 2].map(k => S1 && S0 ? clamp(E(S1, k) / E(S0, k), 0.3, 1.6) : 1), vis = this.tod === 'rain' ? 7 : clamp(1.35 * Math.pow(4200 / (T3_AIRY[sn] || 4200), 0.6), 1.35, 3.4);      // 비 오는 날에는 가까운 산만 어렴풋이
    const g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3)); g.setAttribute('uv', new THREE.Float32BufferAttribute(uv, 2)); g.setIndex(idx);
    const m = new THREE.ShaderMaterial({ uniforms: { tR: { value: tx }, uK: { value: K[0] }, uDy: { value: 1 / (tx.image.height || 200) }, uV0: { value: 1 - (0.002 - K[1]) / (K[2] - K[1]) }, uVis: { value: vis }, uTint: { value: new THREE.Vector3(...tn) }, uLo: { value: new THREE.Vector3(-0.012, Math.min(0.055, 0.42 * K[2]), 0.52) } }, vertexShader: 'varying vec2 vU; varying vec3 vD; void main() { vU = uv; vD = normalize( position ); gl_Position = projectionMatrix * modelViewMatrix * vec4( position, 1.0 ); gl_Position.z = gl_Position.w; }', fragmentShader: T3_RNG_FS, fog: false, depthWrite: false, side: THREE.DoubleSide, blending: THREE.CustomBlending, blendSrc: THREE.SrcAlphaFactor, blendDst: THREE.OneMinusSrcAlphaFactor });      // 불투명한 것들과 함께, 하늘 바로 다음에 그린다
    const o = new THREE.Mesh(g, m); o.renderOrder = 91; o.frustumCulled = false; this.backG.add(o); return true;
  }
});
