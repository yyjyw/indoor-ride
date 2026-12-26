/* ===== 코스 · 워크아웃 · 봇 · 저지 · 업적 정의 ===== */
const SEG = 2; // 도로 한 칸 길이(m)

const rep = (n, arr) => { const out = []; for (let i = 0; i < n; i++) out.push(...arr); return out; };

// sections: [길이 m, 경사 %, 굽이(×0.001)]
const ROUTE_DEFS = [
  {
    id: 'river', name: '강변 순환', tag: '평지', theme: 'river', desc: '바람 좋은 강변길. 거의 평지라 속도전이에요.',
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
    id: 'namsan', name: '남산 벚꽃 업힐', tag: '업힐', theme: 'blossom', desc: '서울 남산 업힐을 본뜬 벚꽃길. 2.1 km를 평균 6%쯤으로 올라요.',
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
    id: 'hangang', name: '한강 종주', tag: '장거리', theme: 'river', desc: '한강 자전거길을 본뜬 20 km 평지. 다리 진입로만 살짝 올라요.',
    sections: rep(5, [[1400, 0, 0.6], [300, 0.4, -1.2], [900, 0, 0], [250, 3, 0], [250, -3, 0], [900, 0, 1]]),
    timed: [{ type: 'sprint', name: '여의도 스프린트', start: 3200, len: 500 }, { type: 'sprint', name: '잠실 스프린트', start: 15200, len: 500 }]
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
function elevAt(rt, z) { z = ((z % rt.len) + rt.len) % rt.len; const i = Math.floor(z / SEG), t = z / SEG - i; return lerp(rt.elev[i], rt.elev[i + 1], t); }
function gradeAt(rt, z) { z = ((z % rt.len) + rt.len) % rt.len; return rt.grade[Math.min(rt.n - 1, Math.floor(z / SEG))]; }
function curveAt(rt, z) { z = ((z % rt.len) + rt.len) % rt.len; return rt.curve[Math.min(rt.n - 1, Math.floor(z / SEG))]; }

/* --- 물리: 파워 → 속도 --- */
function stepSpeed(v, power, grade, mass, cda, dt) {
  const th = Math.atan(grade);
  const F = mass * 9.81 * Math.sin(th) + mass * 9.81 * 0.005 * Math.cos(th) + 0.5 * 1.2 * cda * v * v;
  v += ((power * 0.975) / Math.max(v, 1.2) - F) / (mass * 1.02) * dt;
  return clamp(v, 0, 21);
}
const CDA = 0.35;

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
const WORKOUTS = [
  { id: 'tempo', name: '템포 20분', desc: '꾸준한 유산소 강도 · 30분', steps: [[300, .55, '워밍업'], [1200, .80, '템포'], [300, .50, '쿨다운']] },
  { id: '3030', name: '30/30 인터벌', desc: '짧고 강하게 8회 · 19분', steps: [[360, .55, '워밍업'], ...rep(8, [[30, 1.2, '강하게'], [30, .5, '회복']]), [300, .5, '쿨다운']] },
  { id: 'ss', name: '스윗스팟 2×8', desc: 'FTP를 올리는 정석 · 29분', steps: [[360, .6, '워밍업'], [480, .9, '스윗스팟'], [180, .55, '회복'], [480, .9, '스윗스팟'], [240, .5, '쿨다운']] },
  { id: 'z2', name: '지구력 45분', desc: '편하게 오래, 기초 체력 · 45분', steps: [[300, .5, '워밍업'], [2100, .68, '지구력'], [300, .5, '쿨다운']] },
  { id: 'ou', name: '오버언더 3세트', desc: '역치 바로 아래·위를 오가기 · 47분', steps: [[360, .55, '워밍업'], ...rep(3, [...rep(3, [[120, .95, '언더'], [60, 1.08, '오버']]), [180, .5, '회복']]), [300, .5, '쿨다운']] },
  { id: 'rec', name: '회복 라이드', desc: '다리 풀기 · 20분', steps: [[1200, .5, '가볍게']] },
  { id: 'thr', name: '역치 2×12분', desc: 'FTP 근처에서 버티기 · 41분', steps: [[480, .55, '워밍업'], [720, .98, '역치'], [300, .5, '회복'], [720, .98, '역치'], [240, .5, '쿨다운']] },
  { id: 'vo2', name: 'VO2max 5×3분', desc: '숨이 턱까지 · 42분', steps: [[480, .55, '워밍업'], ...rep(5, [[180, 1.15, 'VO2'], [180, .5, '회복']]), [240, .5, '쿨다운']] },
  { id: 'pyr', name: '피라미드', desc: '1·2·3·2·1분 강하게 · 29분', steps: [[420, .55, '워밍업'], [60, 1.15, '1분'], [60, .5, '회복'], [120, 1.1, '2분'], [120, .5, '회복'], [180, 1.05, '3분'], [180, .5, '회복'], [120, 1.1, '2분'], [120, .5, '회복'], [60, 1.15, '1분'], [300, .5, '쿨다운']] },
  { id: 'spr', name: '스프린트 8×15초', desc: '짧게 전력으로 · 24분', steps: [[480, .55, '워밍업'], ...rep(8, [[15, 1.7, '전력!'], [75, .45, '회복']]), [240, .5, '쿨다운']] },
  { id: 'torq', name: '무거운 기어 4×5분', desc: '낮은 회전수로 힘 기르기 · 44분', steps: [[420, .55, '워밍업'], ...rep(4, [[300, .85, '무거운 기어 60–70 rpm'], [180, .5, '가볍게 90 rpm 이상']]), [300, .5, '쿨다운']] },
  // 램프 테스트: 1분마다 FTP 의 6% 씩 올린다. 목표의 85% 를 10초 넘게 못 내면 거기서 끝나고, 최고 1분 파워의 75% 를 FTP 로 제안한다
  { id: 'ramp', name: '램프 테스트', desc: '1분마다 조금씩 올려 못 버틸 때까지 → FTP 자동 계산 · 보통 20분 안팎', ramp: true, steps: [[300, .5, '워밍업']].concat(Array.from({ length: 26 }, (x, i) => [60, +(0.56 + 0.06 * i).toFixed(2), (i + 1) + '단계'])) },
  { id: 'ftp', name: 'FTP 테스트', desc: '20분 전력 → FTP 자동 계산 · 35분', ftpTest: true, steps: [[600, .6, '워밍업'], [1200, 1.0, '20분 전력'], [300, .45, '쿨다운']] }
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

/* --- 봇 --- */
const BOTS = [
  { name: '느긋이', f: 0.52, c: '#8ecae6' }, { name: '산책러', f: 0.60, c: '#b8e986' }, { name: '꾸준이', f: 0.67, c: '#f6c453' }, { name: '바람돌이', f: 0.74, c: '#f28482' },
  { name: '언덕왕', f: 0.81, c: '#a78bfa' }, { name: '새벽반', f: 0.88, c: '#5eead4' }, { name: '다크호스', f: 0.96, c: '#e5e7eb' }, { name: '번개', f: 1.04, c: '#fb7185' }
];
const DIFFS = [{ name: '쉬움', d: -0.08 }, { name: '보통', d: 0 }, { name: '어려움', d: 0.08 }];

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
  { id: 'form', text: '오르막 폼 70% 이상 (오르막 2분 이상)', test: r => r.coachN >= 120 && r.coach >= 70 }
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
  { id: 'win', icon: '🥇', name: '우승', desc: '레이스 1위', test: (s, r) => r.mode === 'race' && r.place === 1 },
  { id: 'podium', icon: '🏅', name: '포디움', desc: '레이스 3위 이내', test: (s, r) => r.mode === 'race' && r.place > 0 && r.place <= 3 },
  { id: 'sprint', icon: '💥', name: '스프린터', desc: '5초 파워가 FTP의 2.5배', test: (s, r) => r.best[5] >= r.ftp * 2.5 },
  { id: 'ftp20', icon: '🔥', name: '역치 돌파', desc: '20분 파워가 FTP 이상', test: (s, r) => r.best[1200] >= r.ftp },
  { id: 'cad', icon: '🌀', name: '케이던스 장인', desc: '20분 이상, 평균 90 rpm', test: (s, r) => r.time >= 1200 && r.avgCad >= 90 },
  { id: 'streak3', icon: '📅', name: '3일 연속', desc: '3일 연속 라이드', test: s => s.streak >= 3 },
  { id: 'streak7', icon: '🗓️', name: '7일 연속', desc: '7일 연속 라이드', test: s => s.streak >= 7 },
  { id: 'all', icon: '🧭', name: '코스 수집가', desc: '모든 코스 완주', test: s => ROUTE_DEFS.every(d => d.custom || s.routesDone[d.id]) },
  { id: 'wo', icon: '🎯', name: '모범생', desc: '워크아웃 정확도 85% 이상', test: (s, r) => r.mode === 'workout' && r.woScore >= 85 },
  { id: 'form', icon: '🦵', name: '오르막 장인', desc: '오르막 3분 이상, 오르막 폼 80% 이상', test: (s, r) => r.coachN >= 180 && r.coach >= 80 }
];
