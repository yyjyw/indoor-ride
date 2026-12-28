'use strict';
const BUILD = '@@BUILD@@';      // 앱 버전: build.py 가 「만든 날 + 내용의 해시 7자」로 바꿔 넣는다
/* ===== 공통 도구 ===== */
const $ = id => document.getElementById(id);
const clamp = (v, a, b) => v < a ? a : v > b ? b : v;
const lerp = (a, b, t) => a + (b - a) * t;
const sleep = ms => new Promise(r => setTimeout(r, ms));
function esc(s) { return String(s).replace(/[&<>"']/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c])); }
function rng(seed) {
  let s = seed >>> 0;
  return () => { s = (s + 0x6D2B79F5) >>> 0; let t = Math.imul(s ^ (s >>> 15), 1 | s); t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t; return ((t ^ (t >>> 14)) >>> 0) / 4294967296; };
}
function hashStr(s) { let h = 2166136261; for (let i = 0; i < s.length; i++) { h ^= s.charCodeAt(i); h = Math.imul(h, 16777619); } return h >>> 0; }
function fmtTime(s) {
  s = Math.max(0, Math.floor(s));
  const h = Math.floor(s / 3600), m = Math.floor(s % 3600 / 60), ss = String(s % 60).padStart(2, '0');
  return h ? h + ':' + String(m).padStart(2, '0') + ':' + ss : m + ':' + ss;
}
function fmtT1(s) { const m = Math.floor(s / 60), r = s - m * 60; return m + ':' + (r < 10 ? '0' : '') + r.toFixed(1); }
function dayStr(d) { d = d || new Date(); return d.getFullYear() + '-' + String(d.getMonth() + 1).padStart(2, '0') + '-' + String(d.getDate()).padStart(2, '0'); }
function hex2rgb(h) { const n = parseInt(h.slice(1), 16); return [n >> 16, (n >> 8) & 255, n & 255]; }
function mixToHex(a, b, t) { const x = hex2rgb(a), y = hex2rgb(b); return '#' + [0, 1, 2].map(k => Math.round(lerp(x[k], y[k], t)).toString(16).padStart(2, '0')).join(''); }
function mixHex(a, b, t) { const x = hex2rgb(a), y = hex2rgb(b); return 'rgb(' + Math.round(lerp(x[0], y[0], t)) + ',' + Math.round(lerp(x[1], y[1], t)) + ',' + Math.round(lerp(x[2], y[2], t)) + ')'; }

/* ===== 저장소 (이 기기의 브라우저에만 저장) ===== */
const Store = {
  key: 'indoorRide.v1', d: null,
  defaults() {
    return {
      v: 3,
      settings: { weight: 70, bike: 9, flat: 20, ftp: 80, ftpSet: false, ease: 40, hrMax: 0, double: false, legL: 50, sound: true, weeklyGoal: 50, jersey: 0, kit: 0, helmet: 0, bikeC: 0, nick: '', difficulty: 1, laps: 1, route: 'river', mode: 'race', workout: 'tempo', coach: true, voice: true, quest: true, plan: '', planDays: 3, planStart: 0, first: 0, eco: false, fs: true, pId: '', hId: '' },
      xp: 0, totals: { dist: 0, climb: 0, time: 0, rides: 0, kj: 0 },
      history: [], prs: {}, ghosts: {}, ach: {}, best: {}, streak: 0, lastDay: '', routesDone: {}, custom: [], tssLog: {}, myWo: [], quest: { n: 0, ok: 0, best: 0 }, tour: null, tours: []
    };
  },
  // 저장된 값의 꼴이 틀어져 있으면(깨진 백업, 옛 버전) 그 칸만 기본값으로 되돌린다. 하나가 깨져서 앱이 안 열리는 일이 없게
  fix(d) {
    const def = this.defaults(), obj = x => !!x && typeof x === 'object' && !Array.isArray(x);
    for (const k in def) { const a = def[k]; if (a === null) { if (d[k] != null && !obj(d[k])) d[k] = null; } else if (Array.isArray(a) ? !Array.isArray(d[k]) : typeof a === 'object' ? !obj(d[k]) : typeof a === 'number' ? !Number.isFinite(d[k]) : typeof d[k] !== typeof a) d[k] = a; }
    const S = d.settings = Object.assign({}, def.settings, d.settings), lim = { weight: [30, 150], bike: [5, 25], flat: [8, 50], ftp: [40, 500], legL: [10, 90], hrMax: [0, 230], weeklyGoal: [5, 1000], laps: [1, 20], difficulty: [0, 2], jersey: [0, 99], kit: [0, 99], helmet: [0, 99], bikeC: [0, 99], planDays: [3, 5], first: [0, 9] };
    for (const k in lim) S[k] = Number.isFinite(S[k]) ? clamp(S[k], lim[k][0], lim[k][1]) : def.settings[k];
    S.nick = typeof S.nick === 'string' ? S.nick.slice(0, 8) : '';
    if (!['race', 'free', 'workout'].includes(S.mode)) S.mode = 'race'; if (![40, 70, 100].includes(S.ease)) S.ease = def.settings.ease;
    d.totals = Object.assign({}, def.totals, d.totals); for (const k in def.totals) if (!Number.isFinite(d.totals[k])) d.totals[k] = 0;
    d.history = d.history.filter(h => obj(h) && Number.isFinite(h.date) && typeof h.day === 'string' && Number.isFinite(h.dist) && Number.isFinite(h.time)).slice(0, 300);
    for (const k of ['prs', 'ghosts']) for (const i in d[k]) if (!obj(d[k][i]) || !Number.isFinite(d[k][i].time)) delete d[k][i];
    if (d.tour && !Array.isArray(d.tour.st)) d.tour = null;
    if (!(d.v >= 2)) { for (const k of ['dongbu:1', 'dongbu:2', 'jirisan:0']) delete d.prs[k]; }      // 2: KOM 자리를 실제 오르막에 맞춰 옮긴 세 구간은 옛 기록과 견줄 수 없다
    if (!(d.v >= 3)) { S.ftpSet = S.ftp !== 200 || d.history.some(h => !h.sim && h.avgP >= 110); const q = S.ftp / (S.weight + S.bike); S.ease = !S.ftpSet || q < 1.5 ? 40 : q < 2 ? 70 : 100; d.v = 3; }      // 3: 손대지 않은 옛 기본값(200 W)은 평지 속도로 어림한 값으로 바꾼다. 직접 넣은 FTP 는 그대로 둔다
    if (!S.ftpSet) S.ftp = estFtp(S);
    return d;
  },
  load() {
    let d = null, raw = null;
    try { raw = localStorage.getItem(this.key); d = JSON.parse(raw); } catch (e) { }
    if (raw && (!d || typeof d !== 'object')) { try { localStorage.setItem(this.key + '.bad', raw); } catch (e) { } }      // 못 읽은 기록은 덮어쓰기 전에 따로 남겨 둔다
    const def = this.defaults();
    if (d && typeof d === 'object') {
      this.d = this.fix(d);
    } else this.d = this.fix(def);
  },
  save() { try { localStorage.setItem(this.key, JSON.stringify(this.d)); return true; } catch (e) { return false; } },
  // 백업 파일의 내용이 이 앱의 기록이 맞는지 본다. 맞으면 { d }, 아니면 { err }
  check(text) {
    let o = null; try { o = JSON.parse(text); } catch (e) { return { err: '백업 파일이 아니에요(읽을 수 없는 파일).' }; }
    if (!o || typeof o !== 'object' || o.app !== 'indoor-ride' || !o.data || typeof o.data !== 'object') return { err: '인도어 라이드 백업 파일이 아니에요.' };
    const d = o.data; if (!d.settings || typeof d.settings !== 'object' || !Array.isArray(d.history) || !d.totals || typeof d.totals !== 'object') return { err: '백업 파일의 내용이 맞지 않아요.' };
    if (!(d.settings.ftp >= 40 && d.settings.ftp <= 500) || !(d.settings.weight >= 30 && d.settings.weight <= 150)) return { err: '백업 파일의 설정 값이 이상해요.' };
    return { d, at: o.at || 0, rides: o.rides };
  }
};
const levelFor = xp => Math.floor(Math.sqrt(xp / 250)) + 1;
const xpForLevel = L => 250 * (L - 1) * (L - 1);

/* ===== 소리 ===== */
const Sound = {
  ctx: null,
  beep(freq, dur, when, vol) {
    if (!Store.d.settings.sound) return;
    try {
      if (!this.ctx) this.ctx = new (window.AudioContext || window.webkitAudioContext)();
      const t = this.ctx.currentTime + (when || 0), o = this.ctx.createOscillator(), g = this.ctx.createGain();
      o.type = 'sine'; o.frequency.value = freq;
      g.gain.setValueAtTime(0.0001, t); g.gain.exponentialRampToValueAtTime(vol || 0.15, t + 0.02); g.gain.exponentialRampToValueAtTime(0.0001, t + dur);
      o.connect(g); g.connect(this.ctx.destination); o.start(t); o.stop(t + dur + 0.05);
    } catch (e) { }
  },
  start() { this.beep(660, 0.15); this.beep(880, 0.25, 0.16); },
  good() { this.beep(660, 0.12); this.beep(880, 0.12, 0.13); this.beep(1175, 0.3, 0.26); },
  win() { [[523, 0], [659, 0.13], [784, 0.26], [1047, 0.42], [784, 0.6], [1047, 0.74]].forEach(([f, d], k) => this.beep(f, k === 5 ? 0.7 : 0.14, d)); },
  tick() { this.beep(520, 0.08); },
  go() { this.beep(1040, 0.35); },
  soft() { this.beep(440, 0.12, 0, 0.08); }
};
