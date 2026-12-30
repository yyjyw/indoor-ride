/* ===== 코스 · 워크아웃 · 봇 · 저지 · 업적 정의 ===== */
const SEG = 2; // 도로 한 칸 길이(m)

const rep = (n, arr) => { const out = []; for (let i = 0; i < n; i++) out.push(...arr); return out; };

// sections: [길이 m, 경사 %, 굽이(×0.001)]
const ROUTE_DEFS = [
  {
    id: 'river', name: '강변 순환', tag: '평지', theme: 'river', sky: 'noon', desc: '바람 좋은 강변길. 거의 평지라 속도전이에요.',
    sections: [[500, 0, 0], [300, 0.5, 1.2], [400, 0, 0], [300, -0.5, -1.5], [400, 0, 0.8], [200, 1.2, 0], [200, -1.2, -1], [400, 0, 0], [300, 0, 0], [300, 0.3, 1.5], [300, 0, -1.2], [200, 1.5, 0], [250, -1.2, 0.8], [350, 0, 0], [300, -0.3, -1.5], [500, 0, 1]],
    timed: [{ type: 'sprint', name: '강변 스프린트', start: 2350, len: 300 }]
  },
  {
    id: 'hills', name: '노을 구릉', tag: '구릉', theme: 'hills', desc: '오르락내리락 리듬 타는 코스. 언덕 KOM과 스프린트.',
    sections: [[400, 0, 0], [500, 3, 1.5], [300, 5, -1], [400, -2, 2], [500, -4, -1.5], [300, 0, 0], [900, 4.5, 1], [300, 2, -2], [600, -5, 1.5], [400, -3, -1], [500, 0, 0], [400, 2.5, 2], [300, 6, -1.5], [500, -3, 1], [600, -2.5, -1.5], [500, 1, 0], [600, -1.5, 1]],
    timed: [{ type: 'kom', name: '노을 언덕 KOM', start: 2400, len: 900 }, { type: 'sprint', name: '구릉 스프린트', start: 4700, len: 300 }]
  },
  {
    id: 'alpine', name: '고갯길 정상', tag: '산악', theme: 'alpine', desc: '4.1 km 평균 6.5% 업힐 뒤 시원한 다운힐.',
    sections: [[500, 0, 0], [400, 3, 1], [600, 6, -2], [500, 8, 2.5], [300, 4, -2.5], [600, 7.5, 2], [400, 10, -3], [300, 5, 2.5], [500, 7, -2], [300, 9, 3], [200, 3, 0],
      [500, -9, -2.5], [400, -6, 2], [600, -8, -3], [500, -7, 2.5], [600, -6.5, -2], [500, -5, 1.5], [400, -3, 0], [400, -4, 1], [500, -4.8, 0]],
    timed: [{ type: 'kom', name: '고갯길 KOM', start: 500, len: 4100 }]
  },
  {
    id: 'crit', name: '도심 야간 크리테', tag: '짧은 순환', theme: 'night', desc: '2.4 km 도심 순환. 여러 바퀴 돌며 매 랩 스프린트.',
    sections: [[300, 0, 0], [150, 0, 4], [200, 0, 0], [150, 0.8, 4], [250, 0, 0], [120, -0.8, 4.5], [300, 0, 0], [150, 0, 4], [280, 0, 0], [100, 0, -3], [100, 0, 3], [300, 0, 0]],
    timed: [{ type: 'sprint', name: '결승 직선 스프린트', start: 2050, len: 250 }]
  },
  // --- 한국 지형을 본뜬 코스 (실제 길과 똑같지는 않다. 길이·경사는 분위기를 살린 근삿값) ---
  {
    id: 'namsan', name: '남산 벚꽃 업힐', tag: '업힐', theme: 'blossom', sky: 'breeze', desc: '서울 남산 업힐을 본뜬 벚꽃길. 2.1 km를 평균 6%쯤으로 올라요.',
    sections: [[400, 0, 0], [300, 2, 1], [350, 5.5, -2], [300, 7.5, 2.5], [250, 6, -2.5], [300, 8.5, 2], [250, 5, -2], [200, 7, 1.5], [150, 3, 0], [200, 0, 0],
      [400, -7, -2.5], [350, -8, 2.5], [400, -6.5, -2], [350, -5, 2], [300, -3, 0], [300, 0, 0]],
    timed: [{ type: 'kom', name: '남산 업힐 KOM', start: 400, len: 2100 }]
  },
  {
    id: 'bugak', name: '북악 숲길', tag: '오르내림', theme: 'forest', desc: '서울 북악 스카이웨이를 본뜬 숲길. 오르내리며 3.5 km를 올라요.',
    sections: [[300, 0, 0], [500, 3.5, 2], [400, 5.5, -2.5], [300, -2, 2], [500, 4.5, -2], [400, 6.5, 2.5], [300, 1, -1.5], [400, 5, 2], [300, -3, -2], [400, 4, 1.5], [200, 0, 0],
      [600, -5, -2.5], [500, -6, 2.5], [500, -4, -2], [500, -3.5, 1.5], [500, -2, 0]],
    timed: [{ type: 'kom', name: '북악 팔각정 KOM', start: 300, len: 3500 }]
  },
  {
    id: 'jeju', name: '제주 해안도로', tag: '바닷길', theme: 'coast', desc: '제주 해안도로를 본뜬 바닷길. 12 km 잔잔한 오르내림.',
    sections: [[600, 0, 0], [400, 1.5, 1.5], [500, -1, -1], [700, 0, 2], [300, 2.5, -1.5], [400, -2, 1], [800, 0, -1], [500, 1, 2], [400, 3, -2], [500, -2.5, 1.5], [900, 0, 0],
      [400, -1, -2], [600, 0.5, 1], [500, 2, -1], [300, -3, 2], [800, 0, -1.5], [400, 1.5, 1], [500, -1.5, -1], [700, 0, 0.5], [600, 0.8, -1], [400, -1.2, 1], [800, 0, 0]],
    timed: [{ type: 'sprint', name: '해안 스프린트', start: 3100, len: 400 }, { type: 'sprint', name: '등대 스프린트', start: 5400, len: 300 }]
  },
  {
    id: 'hangang', name: '한강 종주', tag: '장거리', theme: 'river', sky: 'clear', desc: '한강 자전거길을 본뜬 20 km 평지. 다리 진입로만 살짝 올라요.',
    sections: rep(5, [[1400, 0, 0.6], [300, 0.4, -1.2], [900, 0, 0], [250, 3, 0], [250, -3, 0], [900, 0, 1]]),
    timed: [{ type: 'sprint', name: '여의도 스프린트', start: 3200, len: 500 }, { type: 'sprint', name: '잠실 스프린트', start: 15200, len: 500 }]
  },
  {
    id: 'gyeongju', name: '경주 벚꽃 호반길', tag: '벚꽃 평지', theme: 'blossom', t3: { water: { to: 170, wl: 2.4 } }, desc: '경주 보문호 둘레를 본뜬 벚꽃길. 8 km 잔잔한 평지에 짧은 언덕 하나.',
    sections: [[500, 0, 0], [400, 0.5, 1.5], [500, 0, -1], [300, 1.5, 2], [300, -1.5, -1.5], [600, 0, 1], [400, 0.8, -2], [350, 4, 1.5], [350, -4, -1.5], [500, 0, 2], [400, -0.8, -1], [600, 0, 1.5], [400, 1, -2],
      [400, -1, 1], [500, 0, -1.5], [500, 0.5, 2], [500, -0.5, -1], [500, 0, 0]],
    timed: [{ type: 'sprint', name: '호반 스프린트', start: 1700, len: 400 }, { type: 'kom', name: '보문 언덕 KOM', start: 3000, len: 350 }]
  },
  {
    id: 'saemangeum', name: '새만금 방조제', tag: '타임트라이얼', theme: 'coast', sky: 'clear', scene: 'causeway', t3: { water: { to: 1e9, wl: 2.6, both: true }, dens: 0, tuft: ['rockB', 'bush'] }, desc: '바다를 가르는 방조제를 본뜬 16 km 직선. 숨을 곳 없는 평지 독주.',
    sections: rep(2, [[1800, 0, 0], [600, 0, 0.5], [1500, 0, 0], [400, 0.6, -0.4], [400, -0.6, 0], [1700, 0, 0], [500, 0, -0.5], [1100, 0, 0.3]]),
    timed: [{ type: 'sprint', name: '방조제 스프린트', start: 3900, len: 600 }, { type: 'sprint', name: '신시도 스프린트', start: 11900, len: 600 }]
  },
  {
    id: 'dongbu', name: '동부 5고개', tag: '고개 넘기', theme: 'hills', sky: 'clear', desc: '경기 동부의 고개 다섯을 잇달아 넘는 18 km. 오르막마다 KOM.',
    sections: [[600, 0, 0], [900, 5.5, 1.5], [400, 7.5, -2], [900, -6, 2], [500, -2, -1], [500, 0, 0], [1100, 4.5, -1.5], [500, 6.5, 2], [1000, -5.5, -2], [600, -3, 1], [600, 0, 0],
      [700, 6, 2], [600, 8.5, -2.5], [900, -7, 2], [700, -3.5, -1.5], [500, 0, 0], [1200, 4, 1.5], [400, 7, -2], [1100, -5, 2], [600, -2.5, -1], [500, 0, 0], [800, 5, -1.5], [500, 9, 2.5], [900, -6.5, -2], [600, -4, 1.5], [500, 0, 0]],
    timed: [{ type: 'kom', name: '첫 고개 KOM', start: 600, len: 1300 }, { type: 'kom', name: '셋째 고개 KOM', start: 7600, len: 1300 }, { type: 'kom', name: '마지막 고개 KOM', start: 14800, len: 1300 }]
  },
  {
    id: 'jirisan', name: '지리산 정령치', tag: '긴 업힐', theme: 'forest', sky: 'day', desc: '지리산 고갯길을 본뜬 숲길. 6.6 km를 평균 7%쯤으로 쉬지 않고 올라요.',
    sections: [[500, 0, 0], [400, 3, 1.5], [600, 6, -2.5], [500, 8, 2.5], [400, 6.5, -3], [600, 7.5, 2], [500, 9.5, -2.5], [400, 6, 3], [500, 8, -2], [600, 7, 2.5], [500, 9, -3], [400, 7.5, 2], [500, 5.5, -1.5], [200, 2, 0], [300, 0, 0],
      [700, -8, -3], [600, -7, 2.5], [700, -9, -2.5], [600, -7.5, 3], [700, -8, -2], [600, -6.5, 2], [600, -6, -1.5], [500, -4, 1], [500, -2, 0]],
    timed: [{ type: 'kom', name: '정령치 KOM', start: 500, len: 6100 }]
  }
];

function buildRoute(def) {
  const total = def.sections.reduce((a, s) => a + s[0], 0), n = Math.round(total / SEG);
  const grade = new Float32Array(n), curve = new Float32Array(n);
  let i = 0;
  for (const [len, g, c] of def.sections) { const k = Math.round(len / SEG); for (let j = 0; j < k && i < n; j++, i++) { grade[i] = g / 100; curve[i] = (c || 0) / 1000; } }
  const smooth = (a, win, passes) => {
    for (let p = 0; p < passes; p++) {
      const b = new Float32Array(n); let sum = 0;
      for (let k = -win; k <= win; k++) sum += a[(k + n) % n];
      for (let k = 0; k < n; k++) { b[k] = sum / (2 * win + 1); sum += a[(k + win + 1) % n] - a[(k - win + n) % n]; }
      a.set(b);
    }
  };
  smooth(grade, 8, 2); smooth(curve, 12, 2);
  let sum = 0; for (let k = 0; k < n; k++) sum += grade[k];
  const corr = sum / n; for (let k = 0; k < n; k++) grade[k] -= corr;      // 한 바퀴 돌면 같은 높이로
  const elev = new Float32Array(n + 1); let gain = 0, minE = 0, maxE = 0;
  for (let k = 0; k < n; k++) { elev[k + 1] = elev[k] + grade[k] * SEG; if (grade[k] > 0) gain += grade[k] * SEG; minE = Math.min(minE, elev[k + 1]); maxE = Math.max(maxE, elev[k + 1]); }
  elev[n] = elev[0];
  return { def, id: def.id, n, len: n * SEG, grade, curve, elev, gain, minE, maxE };
}
const ROUTES = {}; ROUTE_DEFS.forEach(d => ROUTES[d.id] = buildRoute(d));
// 코스의 오르막 목록: 2% 넘게 오르기 시작해 꼭대기까지(150 m 넘게 안 오르거나 8 m 넘게 내려가면 끝). 300 m·15 m 넘는 것만. { s, e (m), gain (m), avg }
function climbsOf(rt) {
  if (rt.climbs) return rt.climbs; const out = [], n = rt.n; let i = 0;
  while (i < n) {
    if (rt.grade[i] <= 0.02) { i++; continue; }
    let j = i, top = i, hi = rt.elev[i], flat = 0;
    while (j < n) { if (rt.elev[j + 1] > hi) { hi = rt.elev[j + 1]; top = j + 1; flat = 0; } else if (++flat * SEG > 150 || rt.elev[j + 1] < hi - 8) break; j++; }
    const gain = hi - rt.elev[i], len = (top - i) * SEG; if (gain >= 15 && len >= 300) out.push({ s: i * SEG, e: top * SEG, gain, avg: gain / len });
    i = Math.max(top, i + 1);
  }
  return rt.climbs = out;
}
function elevAt(rt, z) { z = ((z % rt.len) + rt.len) % rt.len; const i = Math.floor(z / SEG), t = z / SEG - i; return lerp(rt.elev[i], rt.elev[i + 1], t); }
function gradeAt(rt, z) { z = ((z % rt.len) + rt.len) % rt.len; return rt.grade[Math.min(rt.n - 1, Math.floor(z / SEG))]; }
function curveAt(rt, z) { z = ((z % rt.len) + rt.len) % rt.len; return rt.curve[Math.min(rt.n - 1, Math.floor(z / SEG))]; }

/* --- 물리: 파워 → 속도 --- */
function stepSpeed(v, power, grade, mass, cda, dt) {
  const th = Math.atan(grade);
  const F = mass * 9.81 * Math.sin(th) + mass * 9.81 * 0.005 * Math.cos(th) + 0.5 * 1.2 * cda * v * v;
  v += (Math.min(power * 0.975 / Math.max(v, 0.15), mass * 2.2) - F) / (mass * 1.02) * dt;      // 느릴 때 미는 힘은 체중에 비례한 값까지만(출발이 튀지 않게). 가파른 오르막에서 약하게 밟아도 천천히 나아간다
  return clamp(v, 0, 21);
}
const CDA = 0.35;
// 평지를 시속 kmh 로 꾸준히 달릴 때 드는 파워(W). stepSpeed 와 같은 식이라, 바람·신호·노면이 있는 실제 길에서는 이보다 더 든다
function flatPower(kmh, mass) { const v = kmh / 3.6; return (mass * 9.81 * 0.005 + 0.5 * 1.2 * CDA * v * v) * v / 0.975; }
// 거꾸로: 이 파워로 평지를 꾸준히 달릴 때의 속도(km/h)
function flatSpeed(W, mass) { let a = 3, b = 70; for (let i = 0; i < 24; i++) { const m = (a + b) / 2; if (flatPower(m, mass) < W) a = m; else b = m; } return (a + b) / 2; }
// FTP 를 모를 때: 평지 평균 속도를 내는 파워가 FTP 의 75% 쯤이라고 보고 어림한다
function estFtp(S) { return clamp(Math.round(flatPower(S.flat || 20, S.weight + S.bike) / 0.75 / 5) * 5, 40, 500); }

/* --- 파워 존 (FTP 대비) --- */
const ZONES = [
  { max: 0.55, name: 'Z1 회복', c: '#9aa7b6' }, { max: 0.75, name: 'Z2 지구력', c: '#4aa3ff' }, { max: 0.90, name: 'Z3 템포', c: '#3ddc84' },
  { max: 1.05, name: 'Z4 역치', c: '#ffd23f' }, { max: 1.20, name: 'Z5 VO2', c: '#ff9838' }, { max: 1.50, name: 'Z6 무산소', c: '#ff5a5a' }, { max: 99, name: 'Z7 스프린트', c: '#c77dff' }
];
function zoneOf(p, ftp) { const r = p / Math.max(1, ftp); for (let i = 0; i < ZONES.length; i++) if (r <= ZONES[i].max) return i; return 6; }

/* --- 오르막 코치 (구형 로라용): 경사 3% 이상이면 기어를 무겁게 해서 맞출 목표 회전수. 0이면 안내 없음 --- */
const COACH_BAND = 7;
function coachCadence(gradePct) { return gradePct >= 3 ? Math.round(clamp(82 - (gradePct - 3) * 2.6, 62, 82)) : 0; }

/* --- 워크아웃: [초, FTP 비율, 이름] --- */
// 목표를 지켰다고 볼 폭: ±10%, 낮은 목표에서는 적어도 ±8 W (파워미터 값이 그만큼은 늘 흔들린다)
function woTol(w) { return Math.max(w * 0.1, 8); }
// 단계 이름에 적힌 목표 회전수: 「110 rpm 이상」→ 110~, 「60–70 rpm」→ 60~70, 「90 rpm」→ 85~95. 없으면 null
function woRpm(label) { const m = /(\d{2,3})\s*(?:[–~-]\s*(\d{2,3}))?\s*rpm(\s*이상)?/.exec(label || ''); if (!m) return null; const a = +m[1]; return m[2] ? { lo: a, hi: +m[2] } : m[3] ? { lo: a, hi: 250 } : { lo: a - 5, hi: a + 5 }; }
const WO_CATS = [['all', '전체'], ['base', '지구력·회복'], ['tempo', '템포·스윗스팟'], ['thr', '역치'], ['vo2', 'VO2·무산소'], ['skill', '회전수·자세'], ['test', '테스트'], ['my', '내 워크아웃']];
const WORKOUTS = [
  { id: 'tempo', cat: 'tempo', name: '템포 20분', desc: '꾸준한 유산소 강도 · 30분', steps: [[300, .55, '워밍업'], [1200, .80, '템포'], [300, .50, '쿨다운']] },
  { id: '3030', cat: 'vo2', name: '30/30 인터벌', desc: '짧고 강하게 8회 · 19분', steps: [[360, .55, '워밍업'], ...rep(8, [[30, 1.2, '강하게'], [30, .5, '회복']]), [300, .5, '쿨다운']] },
  { id: 'ss', cat: 'tempo', name: '스윗스팟 2×8', desc: 'FTP를 올리는 정석 · 29분', steps: [[360, .6, '워밍업'], [480, .9, '스윗스팟'], [180, .55, '회복'], [480, .9, '스윗스팟'], [240, .5, '쿨다운']] },
  { id: 'z2', cat: 'base', name: '지구력 45분', desc: '편하게 오래, 기초 체력 · 45분', steps: [[300, .5, '워밍업'], [2100, .68, '지구력'], [300, .5, '쿨다운']] },
  { id: 'ou', cat: 'thr', name: '오버언더 3세트', desc: '역치 바로 아래·위를 오가기 · 47분', steps: [[360, .55, '워밍업'], ...rep(3, [...rep(3, [[120, .95, '언더'], [60, 1.08, '오버']]), [180, .5, '회복']]), [300, .5, '쿨다운']] },
  { id: 'rec', cat: 'base', name: '회복 라이드', desc: '다리 풀기 · 20분', steps: [[1200, .5, '가볍게']] },
  { id: 'thr', cat: 'thr', name: '역치 2×12분', desc: 'FTP 근처에서 버티기 · 41분', steps: [[480, .55, '워밍업'], [720, .98, '역치'], [300, .5, '회복'], [720, .98, '역치'], [240, .5, '쿨다운']] },
  { id: 'vo2', cat: 'vo2', name: 'VO2max 5×3분', desc: '숨이 턱까지 · 42분', steps: [[480, .55, '워밍업'], ...rep(5, [[180, 1.15, 'VO2'], [180, .5, '회복']]), [240, .5, '쿨다운']] },
  { id: 'pyr', cat: 'vo2', name: '피라미드', desc: '1·2·3·2·1분 강하게 · 29분', steps: [[420, .55, '워밍업'], [60, 1.15, '1분'], [60, .5, '회복'], [120, 1.1, '2분'], [120, .5, '회복'], [180, 1.05, '3분'], [180, .5, '회복'], [120, 1.1, '2분'], [120, .5, '회복'], [60, 1.15, '1분'], [300, .5, '쿨다운']] },
  { id: 'spr', cat: 'vo2', name: '스프린트 8×15초', desc: '짧게 전력으로 · 24분', steps: [[480, .55, '워밍업'], ...rep(8, [[15, 1.7, '전력!'], [75, .45, '회복']]), [240, .5, '쿨다운']] },
  { id: 'torq', cat: 'skill', name: '무거운 기어 4×5분', desc: '낮은 회전수로 힘 기르기 · 44분', steps: [[420, .55, '워밍업'], ...rep(4, [[300, .85, '무거운 기어 60–70 rpm'], [180, .5, '가볍게 90 rpm 이상']]), [300, .5, '쿨다운']] },
  // --- 더 많은 워크아웃 (2026-12-26 밤). 구성은 흔히 쓰는 훈련 형식을 따른 것이고, 세기는 FTP 비율이라 FTP 가 맞아야 맞는다 ---
  { id: 'z2s', cat: 'base', name: '지구력 30분', desc: '시간이 없는 날의 유산소 · 30분', steps: [[300, .5, '워밍업'], [1200, .68, '지구력'], [300, .5, '쿨다운']] },
  { id: 'z2l', cat: 'base', name: '지구력 75분', desc: '기초 체력을 쌓는 긴 유산소 · 75분', steps: [[600, .55, '워밍업'], [3300, .68, '지구력'], [600, .5, '쿨다운']] },
  { id: 'z2x', cat: 'base', name: '지구력 100분', desc: '주말 장거리 대신 · 100분', steps: [[600, .55, '워밍업'], [4800, .66, '지구력'], [600, .5, '쿨다운']] },
  { id: 'z2sp', cat: 'base', name: '지구력 + 스프린트', desc: '편하게 타다가 10초 전력 3번 · 66분', steps: [[600, .55, '워밍업'], ...rep(3, [[840, .68, '지구력'], [10, 1.8, '전력!'], [170, .5, '회복']]), [300, .5, '쿨다운']] },
  { id: 'tempo2', cat: 'tempo', name: '템포 2×20분', desc: '오래 버티는 힘 · 60분', steps: [[600, .55, '워밍업'], [1200, .83, '템포'], [300, .5, '회복'], [1200, .83, '템포'], [300, .5, '쿨다운']] },
  { id: 'ss3', cat: 'tempo', name: '스윗스팟 3×12분', desc: 'FTP 훈련의 주력 · 63분', steps: [[600, .55, '워밍업'], ...rep(3, [[720, .9, '스윗스팟'], [240, .5, '회복']]), [300, .5, '쿨다운']] },
  { id: 'ss20', cat: 'tempo', name: '스윗스팟 2×20분', desc: '길게 버티는 스윗스팟 · 60분', steps: [[600, .55, '워밍업'], [1200, .88, '스윗스팟'], [300, .5, '회복'], [1200, .88, '스윗스팟'], [300, .5, '쿨다운']] },
  { id: 'criss', cat: 'tempo', name: '크리스크로스', desc: '템포로 달리다 2분마다 30초 치고 나가기 · 50분', steps: [[600, .55, '워밍업'], ...rep(2, [...rep(5, [[120, .85, '템포'], [30, 1.1, '치고 나가기']]), [300, .5, '회복']]), [300, .5, '쿨다운']] },
  { id: 'thr3', cat: 'thr', name: '역치 3×10분', desc: 'FTP 그대로 10분씩 · 60분', steps: [[600, .55, '워밍업'], ...rep(3, [[600, 1.0, '역치'], [300, .5, '회복']]), [300, .5, '쿨다운']] },
  { id: 'thr4', cat: 'thr', name: '역치 4×8분', desc: 'FTP 살짝 위에서 8분씩 · 63분', steps: [[600, .55, '워밍업'], ...rep(4, [[480, 1.02, '역치'], [240, .5, '회복']]), [300, .5, '쿨다운']] },
  { id: 'vo2s', cat: 'vo2', name: 'VO2max 6×2분', desc: '짧고 굵게 · 39분', steps: [[600, .55, '워밍업'], ...rep(6, [[120, 1.2, 'VO2'], [120, .5, '회복']]), [300, .5, '쿨다운']] },
  { id: 'vo2l', cat: 'vo2', name: 'VO2max 4×4분', desc: '산소 섭취량을 올리는 고전 · 47분', steps: [[600, .55, '워밍업'], ...rep(4, [[240, 1.1, 'VO2'], [240, .5, '회복']]), [300, .5, '쿨다운']] },
  { id: 'mic', cat: 'vo2', name: '40/20 마이크로 인터벌', desc: '40초 강하게·20초 쉬기 10번씩 2세트 · 45분', steps: [[600, .55, '워밍업'], ...rep(2, [...rep(10, [[40, 1.2, '강하게'], [20, .5, '쉬기']]), [300, .5, '회복']]), [300, .5, '쿨다운']] },
  { id: 'tab', cat: 'vo2', name: '타바타 3세트', desc: '20초 전력·10초 쉬기 8번씩 · 42분', steps: [[600, .55, '워밍업'], ...rep(3, [...rep(8, [[20, 1.7, '전력!'], [10, .4, '쉬기']]), [300, .5, '회복']]), [300, .5, '쿨다운']] },
  { id: 'ana', cat: 'vo2', name: '무산소 6×1분', desc: '1분 전력에 가깝게, 충분히 쉬고 다시 · 39분', steps: [[600, .55, '워밍업'], ...rep(6, [[60, 1.35, '무산소'], [180, .45, '회복']]), [300, .5, '쿨다운']] },
  { id: 'racesim', cat: 'vo2', name: '레이스 시뮬레이션', desc: '어택과 추격이 섞인 불규칙한 세기 · 51분', steps: [[600, .55, '워밍업'], [300, .85, '집단 주행'], [30, 1.5, '어택!'], [120, .6, '숨 고르기'], [240, .95, '추격'], [20, 1.7, '어택!'], [160, .55, '숨 고르기'], [180, 1.05, '오르막'], [60, .6, '숨 고르기'], [30, 1.5, '어택!'], [150, .6, '숨 고르기'], [300, .9, '집단 주행'], [45, 1.4, '어택!'], [300, .5, '회복'], [180, 1.1, '막판 스퍼트'], [20, 1.8, '결승 스프린트!'], [300, .5, '쿨다운']] },
  { id: 'opener', cat: 'vo2', name: '대회 전날 오프너', desc: '다리를 깨워 두는 짧은 자극 · 35분', steps: [[600, .55, '워밍업'], ...rep(3, [[60, 1.1, '깨우기'], [120, .5, '회복']]), ...rep(2, [[15, 1.6, '스프린트'], [165, .5, '회복']]), [600, .6, '가볍게']] },
  // 회전수·자세 훈련: 로라가 저항을 못 바꿔도 기어와 회전수로 할 수 있는 것들 (목표 회전수는 단계 이름에 적는다)
  { id: 'cad', cat: 'skill', name: '고회전 스핀업 6×1분', desc: '가벼운 기어로 110 rpm 넘기기 · 33분', steps: [[600, .55, '워밍업'], ...rep(6, [[60, .7, '가벼운 기어 110 rpm 이상'], [120, .55, '편한 회전수']]), [300, .5, '쿨다운']] },
  { id: 'cadpyr', cat: 'skill', name: '회전수 피라미드', desc: '같은 세기로 80→110→80 rpm · 30분', steps: [[300, .5, '워밍업'], [180, .65, '80 rpm'], [180, .65, '90 rpm'], [180, .65, '100 rpm'], [120, .65, '110 rpm'], [180, .65, '100 rpm'], [180, .65, '90 rpm'], [180, .65, '80 rpm'], [300, .5, '쿨다운']] },
  { id: 'stand', cat: 'skill', name: '댄싱 6×1분', desc: '무거운 기어로 서서 타기 연습 · 33분', steps: [[600, .55, '워밍업'], ...rep(6, [[60, .9, '서서 타기 · 무거운 기어'], [120, .55, '앉아서 회복']]), [300, .5, '쿨다운']] },
  // 램프 테스트: 1분마다 FTP 의 6% 씩 올린다. 목표의 85% 를 10초 넘게 못 내면 거기서 끝나고, 최고 1분 파워의 75% 를 FTP 로 제안한다
  { id: 'ramp', cat: 'test', name: '램프 테스트', desc: '1분마다 조금씩 올려 못 버틸 때까지 → FTP 자동 계산 · 보통 20분 안팎', ramp: true, steps: [[300, .5, '워밍업']].concat(Array.from({ length: 26 }, (x, i) => [60, +(0.56 + 0.06 * i).toFixed(2), (i + 1) + '단계'])) },
  { id: 'ftp', cat: 'test', name: 'FTP 테스트', desc: '20분 전력 → FTP 자동 계산 · 35분', ftpTest: true, steps: [[600, .6, '워밍업'], [1200, 1.0, '20분 전력'], [300, .45, '쿨다운']] }
];

/* --- 주간 훈련 계획: 목표마다 한 주에 할 훈련 목록. 주 3·4·5회면 앞에서부터 그만큼. 4주째는 회복 주 --- */
const PW = id => ({ wo: id }), PF = (route, min) => ({ route, min });
const PLANS = [
  { id: 'base', name: '기초 체력', desc: '편하게 오래 타는 힘부터', s: [PW('z2'), PF('river', 30), PW('tempo'), PF('hangang', 45), PW('rec')] },
  { id: 'ftp', name: 'FTP 올리기', desc: '스윗스팟·역치·VO2로 FTP를 끌어올려요', s: [PW('ss'), PW('thr'), PW('z2'), PW('vo2'), PW('rec')] },
  { id: 'climb', name: '오르막 강해지기', desc: '무거운 기어와 긴 오르막', s: [PW('torq'), PF('namsan', 25), PW('ss'), PF('alpine', 40), PW('rec')] }
];
const PLAN_REST = [PW('z2'), PW('rec'), PF('river', 30)];
function weekStart(d) { d = d || new Date(); return new Date(d.getFullYear(), d.getMonth(), d.getDate() - ((d.getDay() + 6) % 7)).getTime(); }
function planLabel(x) { if (x.wo) { const w = WORKOUTS.find(w => w.id === x.wo); return '워크아웃 · ' + (w ? w.name : x.wo); } return '자유 라이드 · ' + ROUTES[x.route].def.name + ' ' + x.min + '분 이상'; }
// 이번 주 계획과 한 것. 기록 하나는 훈련 하나만 채운다.
/* --- 이번 주 챌린지: 주마다(월요일 시작) 아래에서 세 개가 뽑힌다. 이번 주 기록을 더해서 채우면 하나에 +150 XP --- */
const CHALLENGES = [
  { id: 'rides3', icon: '🚴', text: '이번 주에 3번 타기', goal: 3, unit: '번', val: a => a.length },
  { id: 'km60', icon: '🛣️', text: '이번 주에 60 km 달리기', goal: 60, goalOf: S => Math.max(20, Math.round(flatSpeed(S.ftp * 0.75, S.weight + S.bike) * 2 / 5) * 5), unit: 'km',      // 평소 파워로 두 시간 달리는 거리. 힘에 맞춰 달라진다
    val: a => a.reduce((s, h) => s + h.dist / 1000, 0) },
  { id: 'climb400', icon: '⛰️', text: '이번 주에 400 m 오르기', goal: 400, unit: 'm', val: a => a.reduce((s, h) => s + (h.climb || 0), 0) },
  { id: 'time120', icon: '⏱️', text: '이번 주에 2시간 타기', goal: 120, unit: '분', val: a => a.reduce((s, h) => s + (h.time || 0) / 60, 0) },
  { id: 'quest10', icon: '🎯', text: '주행 중 퀘스트 10개 성공', goal: 10, unit: '개', val: a => a.reduce((s, h) => s + (h.quest ? h.quest.ok : 0), 0) },
  { id: 'wo2', icon: '📋', text: '워크아웃 2개 끝까지 하기', goal: 2, unit: '개', val: a => a.filter(h => h.mode === 'workout' && h.completed).length },
  { id: 'kj1200', icon: '🔥', text: '이번 주에 1200 kJ 쓰기', goal: 1200, goalOf: S => Math.max(200, Math.round(S.ftp * 6 / 50) * 50), unit: 'kJ',      // FTP 200 W 면 1200 kJ. 힘에 맞춰 달라진다
    val: a => a.reduce((s, h) => s + (h.kj || 0), 0) },
  { id: 'pr2', icon: '⚡', text: '구간 기록(PR) 2개 세우기', goal: 2, unit: '개', val: a => a.reduce((s, h) => s + (h.newPr || 0), 0) }
];
// extra: 아직 기록에 넣지 않은 이번 라이드(결과 계산 중일 때). { week, list: [{ c, v, done, paid }] }
function chalStatus(D, extra) {
  const wk = weekStart(), rides = D.history.filter(h => h.date >= wk); if (extra) rides.unshift(extra);
  const r = rng(Math.floor(wk / 864e5) + 17), pool = CHALLENGES.slice(), pick = []; while (pick.length < 3) pick.push(pool.splice(Math.floor(r() * pool.length), 1)[0]);
  const paid = D.chal && D.chal.week === wk ? D.chal.done : {};
  return { week: wk, list: pick.map(c => { if (c.goalOf) { const g = c.goalOf(D.settings); c = Object.assign({}, c, { goal: g, text: c.text.replace(String(c.goal), g) }); } const v = c.val(rides); return { c, v: Math.min(v, c.goal), done: v >= c.goal, paid: !!paid[c.id] }; }) };
}
function planStatus(D) {
  const S = D.settings, plan = PLANS.find(p => p.id === S.plan); if (!plan) return null;
  const mon = weekStart(), wk = S.planStart ? Math.max(0, Math.round((mon - S.planStart) / 6048e5)) : 0, rest = wk % 4 === 3, n = clamp(S.planDays || 3, 3, 5);
  const list = (rest ? PLAN_REST : plan.s).slice(0, n), used = new Set(), hist = D.history.filter(h => h.date >= mon);
  const items = list.map(x => {
    const k = hist.findIndex((h, i) => !used.has(i) && (x.wo ? h.mode === 'workout' && h.completed && (h.woId === x.wo || (!h.woId && h.woName === (WORKOUTS.find(w => w.id === x.wo) || {}).name)) : h.mode !== 'workout' && h.route === x.route && h.time >= x.min * 60));
    if (k >= 0) used.add(k); return { x, done: k >= 0, label: planLabel(x) };
  });
  return { plan, items, done: items.filter(i => i.done).length, week: wk + 1, rest };
}

/* --- 다른 선수들 --- f: 내 기준 파워(05-pack.js 의 r.pace.ref)에 대한 비율. 나와 비슷하거나 아주 조금 세다. k: 성격(Pack.KIND) */
const BOTS = [
  { name: '느긋이', f: 0.97, k: 'all', c: '#8ecae6' }, { name: '산책러', f: 0.98, k: 'climb', c: '#b8e986' }, { name: '꾸준이', f: 0.99, k: 'all', c: '#f6c453' }, { name: '바람돌이', f: 1.00, k: 'sprint', c: '#f28482' },
  { name: '언덕왕', f: 1.01, k: 'climb', c: '#a78bfa' }, { name: '새벽반', f: 1.02, k: 'all', c: '#5eead4' }, { name: '다크호스', f: 1.035, k: 'wild', c: '#e5e7eb' }, { name: '번개', f: 1.05, k: 'sprint', c: '#fb7185' }
];
const DIFFS = [{ name: '쉬움', d: -0.06 }, { name: '보통', d: 0 }, { name: '어려움', d: 0.06 }];

/* --- 저지 --- */
const JERSEYS = [
  { name: '오렌지', c: '#ff8a1f', lv: 1 }, { name: '블루', c: '#2f80ed', lv: 1 }, { name: '그린', c: '#22b07d', lv: 2 }, { name: '레드', c: '#e5484d', lv: 3 },
  { name: '퍼플', c: '#8e5cf0', lv: 4 }, { name: '핑크', c: '#ff5fa2', lv: 5 }, { name: '화이트', c: '#f4f4f4', lv: 6 }, { name: '골드', c: '#f2c230', lv: 8 }
];

/* --- 오늘의 미션 (날짜마다 하나) --- */
const MISSIONS = [
  { id: 'km8', text: '8 km 이상 달리기', test: r => r.dist >= 8000 },
  { id: 'climb80', text: '한 번에 80 m 이상 오르기', test: r => r.climb >= 80 },
  { id: 'seg', text: '구간(스프린트·KOM) 기록 남기기', test: r => r.segs.length >= 1 },
  { id: 'top5', text: '레이스 5위 안에 들기', test: r => r.mode === 'race' && r.completed && r.place <= 5 },
  { id: 'cad85', text: '10분 이상, 평균 케이던스 85 rpm 넘기기', test: r => r.time >= 600 && r.avgCad >= 85 },
  { id: 'z2', text: '15분 이상, 평균 파워를 FTP의 65% 위로', test: r => r.time >= 900 && r.avgP >= r.ftp * 0.65 },
  { id: 'wo', text: '워크아웃 하나 끝까지 하기', test: r => r.mode === 'workout' && r.completed },
  { id: 'form', text: '오르막 폼 70% 이상 (오르막 2분 이상)', test: r => r.coachN >= 120 && r.coach >= 70 },
  { id: 'quest3', text: '주행 중 퀘스트 3개 성공하기', test: r => !!r.quest && r.quest.ok >= 3 }
];
function todayMission() { return MISSIONS[hashStr(dayStr()) % MISSIONS.length]; }

/* --- 업적 --- */
const ACHS = [
  { id: 'first', icon: '🚴', name: '첫 라이드', desc: '라이드 1회 완료', test: (s, r) => s.totals.rides >= 1 },
  { id: 'k20', icon: '🛣️', name: '롱 라이드', desc: '한 번에 20 km', test: (s, r) => r.dist >= 20000 },
  { id: 't100', icon: '💯', name: '누적 100 km', desc: '총 거리 100 km', test: s => s.totals.dist >= 100000 },
  { id: 't500', icon: '🌏', name: '누적 500 km', desc: '총 거리 500 km', test: s => s.totals.dist >= 500000 },
  { id: 'c1000', icon: '⛰️', name: '천 미터 클럽', desc: '누적 상승 1,000 m', test: s => s.totals.climb >= 1000 },
  { id: 'pr', icon: '⚡', name: '기록 갱신', desc: '구간 PR 세우기', test: (s, r) => r.newPr > 0 },
  { id: 'kom', icon: '👑', name: '정상 정복', desc: '고갯길 KOM 완주', test: (s, r) => r.segs.some(x => x.key.startsWith('alpine')) },
  { id: 'win', icon: '🥇', name: '우승', desc: '레이스 1위', test: (s, r) => r.mode === 'race' && r.completed && r.place === 1 },
  { id: 'podium', icon: '🏅', name: '포디움', desc: '레이스 3위 이내', test: (s, r) => r.mode === 'race' && r.completed && r.place > 0 && r.place <= 3 },
  { id: 'sprint', icon: '💥', name: '스프린터', desc: '5초 파워가 FTP의 2.5배', test: (s, r) => r.best[5] >= r.ftp * 2.5 },
  { id: 'ftp20', icon: '🔥', name: '역치 돌파', desc: '20분 파워가 FTP 이상', test: (s, r) => r.best[1200] >= r.ftp },
  { id: 'cad', icon: '🌀', name: '케이던스 장인', desc: '20분 이상, 평균 90 rpm', test: (s, r) => r.time >= 1200 && r.avgCad >= 90 },
  { id: 'streak3', icon: '📅', name: '3일 연속', desc: '3일 연속 라이드', test: s => s.streak >= 3 },
  { id: 'streak7', icon: '🗓️', name: '7일 연속', desc: '7일 연속 라이드', test: s => s.streak >= 7 },
  { id: 'all', icon: '🧭', name: '코스 수집가', desc: '모든 코스 완주', test: s => ROUTE_DEFS.every(d => d.custom || s.routesDone[d.id]) },
  { id: 'wo', icon: '🎯', name: '모범생', desc: '워크아웃 정확도 85% 이상', test: (s, r) => r.mode === 'workout' && r.woScore >= 85 },
  { id: 'q1', icon: '🎯', name: '첫 퀘스트', desc: '주행 중 퀘스트 1개 성공', test: (s, r) => !!r.quest && r.quest.ok >= 1 },
  { id: 'q5', icon: '🎪', name: '퀘스트 사냥꾼', desc: '한 번의 라이드에서 퀘스트 5개 성공', test: (s, r) => !!r.quest && r.quest.ok >= 5 },
  { id: 'qc4', icon: '🔥', name: '불붙었다', desc: '퀘스트 4연속 성공', test: (s, r) => !!r.quest && r.quest.best >= 4 },
  { id: 'stage1', icon: '🚩', name: '스테이지 우승', desc: '투어의 스테이지 하나에서 1위', test: (s, r) => !!r.tour && r.tour.place === 1 },
  { id: 'tour1', icon: '🗺️', name: '완주자', desc: '스테이지 투어를 끝까지 달리기', test: (s, r) => !!r.tour && !!r.tour.final },
  { id: 'tourWin', icon: '💛', name: '옐로 저지', desc: '스테이지 투어 종합 우승', test: (s, r) => !!r.tour && !!r.tour.final && r.tour.final.gc === 1 },
  { id: 'q50', icon: '🏵️', name: '퀘스트 50', desc: '퀘스트 누적 50개 성공', test: s => !!s.quest && s.quest.ok >= 50 },
  { id: 'form', icon: '🦵', name: '오르막 장인', desc: '오르막 3분 이상, 오르막 폼 80% 이상', test: (s, r) => r.coachN >= 180 && r.coach >= 80 }
];
