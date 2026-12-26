/* ===== 내 워크아웃: 인터벌을 글로 적어 워크아웃으로 만든다 =====
   적는 법: 「10분 55%, 5x(3분 110%, 2분 50%), 10분 50%」 — 쉼표나 줄바꿈으로 단계를 나누고, 「횟수x( … )」로 되풀이한다.
   시간은 분·초(「1분 30초」, 「90초」), 세기는 FTP 의 % 또는 와트(「250W」, 그때의 FTP 로 바꿔 넣는다). */
const MyWo = {
  MAX: 5,
  label(f, i, n) { return i === 0 && f <= 0.65 ? '워밍업' : i === n - 1 && f <= 0.65 ? '쿨다운' : f <= 0.6 ? '쉬기' : f <= 0.75 ? '지구력' : f <= 0.9 ? '템포' : f <= 1.05 ? '역치' : f <= 1.2 ? 'VO2max' : '전력'; },
  // 글 → { steps, total } 또는 { err }
  parse(text, ftp) {
    try {
      let s = String(text || '').replace(/[（]/g, '(').replace(/[）]/g, ')').replace(/[×✕*]/g, 'x').replace(/，/g, ',').trim();
      if (!s) return { err: '단계를 적어 주세요. 예: 10분 55%, 5x(3분 110%, 2분 50%), 10분 50%' };
      const one = t => {      // 한 단계
        t = t.trim(); if (!t) return [];
        const mm = /(\d+(?:\.\d+)?)\s*(?:분|min|m(?![a-z]))/i.exec(t), ss = /(\d+(?:\.\d+)?)\s*(?:초|sec|s(?![a-z]))/i.exec(t), pc = /(\d+(?:\.\d+)?)\s*%/.exec(t), w = /(\d+(?:\.\d+)?)\s*(?:w|와트)/i.exec(t);
        const sec = Math.round((mm ? +mm[1] * 60 : 0) + (ss ? +ss[1] : 0)), f = pc ? +pc[1] / 100 : w ? +w[1] / Math.max(1, ftp || 200) : 0;
        if (!sec) throw '「' + t + '」에 시간이 없어요. 예: 3분, 90초, 1분 30초';
        if (!f) throw '「' + t + '」에 세기가 없어요. 예: 110% 또는 250W';
        if (sec < 5 || sec > 7200) throw '「' + t + '」: 한 단계는 5초에서 2시간까지예요.';
        if (f < 0.3 || f > 2.5) throw '「' + t + '」: 세기는 FTP 의 30%에서 250%까지예요.';
        return [[sec, +f.toFixed(2)]];
      };
      const list = t => {      // 쉼표·줄바꿈으로 나눈 단계들 (괄호 안은 건드리지 않는다)
        const out = []; let depth = 0, cur = '';
        const flush = () => { const c = cur.trim(); cur = ''; if (!c) return; const m = /^(\d+)\s*(?:x|회|번)\s*\(([\s\S]*)\)$/i.exec(c); if (m) { const n = +m[1]; if (n < 1 || n > 40) throw '되풀이는 1번에서 40번까지예요.'; const inner = list(m[2]); for (let k = 0; k < n; k++) out.push(...inner.map(x => x.slice())); } else if (/[()]/.test(c)) throw '「' + c + '」: 되풀이는 5x(3분 110%, 2분 50%) 처럼 적어 주세요.'; else out.push(...one(c)); };
        for (const ch of t) { if (ch === '(') depth++; if (ch === ')') depth--; if (depth < 0) throw '괄호가 맞지 않아요.'; if ((ch === ',' || ch === '\n' || ch === ';') && depth === 0) flush(); else cur += ch; }
        if (depth !== 0) throw '괄호가 맞지 않아요.'; flush(); return out;
      };
      const raw = list(s); if (!raw.length) return { err: '단계를 적어 주세요.' };
      if (raw.length > 120) return { err: '단계가 너무 많아요(' + raw.length + '개). 120개까지예요.' };
      const total = raw.reduce((a, x) => a + x[0], 0); if (total < 120) return { err: '전체 시간이 2분은 넘어야 해요.' }; if (total > 4 * 3600) return { err: '전체 시간은 4시간까지예요.' };
      return { steps: raw.map((x, i) => [x[0], x[1], this.label(x[1], i, raw.length)]), total };
    } catch (e) { return { err: typeof e === 'string' ? e : '읽지 못했어요. 예: 10분 55%, 5x(3분 110%, 2분 50%), 10분 50%' }; }
  },
  valid(d) { return !!(d && typeof d.id === 'string' && /^my/.test(d.id) && typeof d.name === 'string' && Array.isArray(d.steps) && d.steps.length >= 1 && d.steps.length <= 120 && d.steps.every(s => Array.isArray(s) && s[0] >= 5 && s[1] >= 0.3 && s[1] <= 2.5 && typeof s[2] === 'string')); },
  def(d) { const tot = d.steps.reduce((a, x) => a + x[0], 0); return { id: d.id, name: d.name, desc: '내가 만든 워크아웃 · ' + Math.round(tot / 60) + '분', steps: d.steps, custom: true }; },
  register(d) { const w = this.def(d), i = WORKOUTS.findIndex(x => x.id === d.id); if (i >= 0) WORKOUTS[i] = w; else { const at = WORKOUTS.findIndex(x => x.ramp || x.ftpTest); WORKOUTS.splice(at < 0 ? WORKOUTS.length : at, 0, w); } },      // 테스트 2종 앞에 끼워 넣는다
  loadAll() {
    const D = Store.d; if (!Array.isArray(D.myWo)) D.myWo = [];
    D.myWo = D.myWo.filter(d => { try { if (!this.valid(d)) return false; this.register(d); return true; } catch (e) { return false; } }).slice(0, this.MAX);
    if (!WORKOUTS.some(w => w.id === D.settings.workout)) D.settings.workout = 'tempo';
  },
  add(name, text) {
    const D = Store.d; if (D.myWo.length >= this.MAX) return { err: '내 워크아웃은 ' + this.MAX + '개까지예요. 하나를 지우고 다시 해 주세요.' };
    const r = this.parse(text, D.settings.ftp); if (r.err) return r;
    const d = { id: 'my' + Date.now().toString(36), name: String(name || '').replace(/\s+/g, ' ').trim().slice(0, 20) || '내 워크아웃 ' + (D.myWo.length + 1), src: String(text).slice(0, 600), steps: r.steps };
    D.myWo.push(d); this.register(d); D.settings.workout = d.id; Store.save(); return { def: d, total: r.total };
  },
  remove(id) {
    const D = Store.d, i = D.myWo.findIndex(d => d.id === id); if (i < 0) return false;
    D.myWo.splice(i, 1); const k = WORKOUTS.findIndex(w => w.id === id); if (k >= 0) WORKOUTS.splice(k, 1);
    if (D.settings.workout === id) D.settings.workout = 'tempo'; Store.save(); return true;
  }
};
