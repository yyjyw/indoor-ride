/* ===== 코스 · 워크아웃 · 봇 · 저지 · 업적 정의 ===== */
const SEG = 2; // 도로 한 칸 길이(m)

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
const rep = (n, arr) => { const out = []; for (let i = 0; i < n; i++) out.push(...arr); return out; };
const WORKOUTS = [
  { id: 'tempo', name: '템포 20분', desc: '꾸준한 유산소 강도 · 30분', steps: [[300, .55, '워밍업'], [1200, .80, '템포'], [300, .50, '쿨다운']] },
  { id: '3030', name: '30/30 인터벌', desc: '짧고 강하게 8회 · 19분', steps: [[360, .55, '워밍업'], ...rep(8, [[30, 1.2, '강하게'], [30, .5, '회복']]), [300, .5, '쿨다운']] },
  { id: 'ss', name: '스윗스팟 2×8', desc: 'FTP를 올리는 정석 · 29분', steps: [[360, .6, '워밍업'], [480, .9, '스윗스팟'], [180, .55, '회복'], [480, .9, '스윗스팟'], [240, .5, '쿨다운']] },
  { id: 'z2', name: '지구력 45분', desc: '편하게 오래, 기초 체력 · 45분', steps: [[300, .5, '워밍업'], [2100, .68, '지구력'], [300, .5, '쿨다운']] },
  { id: 'ou', name: '오버언더 3세트', desc: '역치 바로 아래·위를 오가기 · 44분', steps: [[360, .55, '워밍업'], ...rep(3, [...rep(3, [[120, .95, '언더'], [60, 1.08, '오버']]), [180, .5, '회복']]), [300, .5, '쿨다운']] },
  { id: 'ftp', name: 'FTP 테스트', desc: '20분 전력 → FTP 자동 계산 · 35분', ftpTest: true, steps: [[600, .6, '워밍업'], [1200, 1.0, '20분 전력'], [300, .45, '쿨다운']] }
];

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
  { id: 'all', icon: '🧭', name: '코스 수집가', desc: '모든 코스 완주', test: s => ROUTE_DEFS.every(d => s.routesDone[d.id]) },
  { id: 'wo', icon: '🎯', name: '모범생', desc: '워크아웃 정확도 85% 이상', test: (s, r) => r.mode === 'workout' && r.woScore >= 85 },
  { id: 'form', icon: '🦵', name: '오르막 장인', desc: '오르막 3분 이상, 오르막 폼 80% 이상', test: (s, r) => r.coachN >= 180 && r.coach >= 80 }
];
