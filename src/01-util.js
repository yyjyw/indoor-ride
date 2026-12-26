'use strict';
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
      v: 1,
      settings: { weight: 70, bike: 9, ftp: 200, double: false, sound: true, weeklyGoal: 50, jersey: 0, difficulty: 1, laps: 1, route: 'river', mode: 'race', workout: 'tempo', coach: true, voice: true, plan: '', planDays: 3, planStart: 0 },
      xp: 0, totals: { dist: 0, climb: 0, time: 0, rides: 0, kj: 0 },
      history: [], prs: {}, ghosts: {}, ach: {}, best: {}, streak: 0, lastDay: '', routesDone: {}, custom: [], tssLog: {}, myWo: []
    };
  },
  load() {
    let d = null;
    try { d = JSON.parse(localStorage.getItem(this.key)); } catch (e) { }
    const def = this.defaults();
    if (d && typeof d === 'object') {
      this.d = Object.assign(def, d);
      this.d.settings = Object.assign(this.defaults().settings, d.settings || {});
      this.d.totals = Object.assign(this.defaults().totals, d.totals || {});
    } else this.d = def;
  },
  save() { try { localStorage.setItem(this.key, JSON.stringify(this.d)); return true; } catch (e) { return false; } }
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
  tick() { this.beep(520, 0.08); },
  go() { this.beep(1040, 0.35); },
  soft() { this.beep(440, 0.12, 0, 0.08); }
};
