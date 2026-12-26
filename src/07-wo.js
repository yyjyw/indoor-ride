/* ===== 내 워크아웃: 인터벌을 글로 적어 워크아웃으로 만든다 =====
   적는 법: 「10분 55%, 5x(3분 110%, 2분 50%), 10분 50%」 — 쉼표나 줄바꿈으로 단계를 나누고, 「횟수x( … )」로 되풀이한다.
   시간은 분·초(「1분 30초」, 「90초」), 세기는 FTP 의 % 또는 와트(「250W」, 그때의 FTP 로 바꿔 넣는다). */
const MyWo = {
  MAX: 12,
  label(f, i, n) { return i === 0 && f <= 0.65 ? '워밍업' : i === n - 1 && f <= 0.65 ? '쿨다운' : f <= 0.6 ? '쉬기' : f <= 0.75 ? '지구력' : f <= 0.9 ? '템포' : f <= 1.05 ? '역치' : f <= 1.2 ? 'VO2max' : '전력'; },
  // 글 → { steps, total } 또는 { err }
  parse(text, ftp) {
    try {
      let s = String(text || '').replace(/[（]/g, '(').replace(/[）]/g, ')').replace(/[×✕*]/g, 'x').replace(/，/g, ',').trim();
      if (!s) return { err: '단계를 적어 주세요. 예: 10분 55%, 5x(3분 110%, 2분 50%), 10분 50%' };
      const one = t => {      // 한 단계
        t = t.trim(); if (!t) return [];
        const hh = /(\d+(?:\.\d+)?)\s*(?:시간|h(?![a-z]))/i.exec(t), mm = /(\d+(?:\.\d+)?)\s*(?:분|min|m(?![a-z]))/i.exec(t), ss = /(\d+(?:\.\d+)?)\s*(?:초|sec|s(?![a-z]))/i.exec(t), pc = /(\d+(?:\.\d+)?)\s*%/.exec(t), w = /(\d+(?:\.\d+)?)\s*(?:w|와트)/i.exec(t);
        const sec = Math.round((hh ? +hh[1] * 3600 : 0) + (mm ? +mm[1] * 60 : 0) + (ss ? +ss[1] : 0)), f = pc ? +pc[1] / 100 : w ? +w[1] / Math.max(1, ftp || 200) : 0;
        if (/^\d+\s*(?:x|회|번)/i.test(t)) throw '「' + t + '」: 되풀이할 단계를 괄호로 묶어 주세요. 예: 3x(10분 90%)';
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
  def(d) { const tot = d.steps.reduce((a, x) => a + x[0], 0); return { id: d.id, name: d.name, desc: '내가 만든 워크아웃 · ' + Math.round(tot / 60) + '분', steps: d.steps, custom: true, cat: 'my' }; },
  register(d) { const w = this.def(d), i = WORKOUTS.findIndex(x => x.id === d.id); if (i >= 0) WORKOUTS[i] = w; else { const at = WORKOUTS.findIndex(x => x.ramp || x.ftpTest); WORKOUTS.splice(at < 0 ? WORKOUTS.length : at, 0, w); } },      // 테스트 2종 앞에 끼워 넣는다
  loadAll() {
    const D = Store.d; if (!Array.isArray(D.myWo)) D.myWo = [];
    D.myWo = D.myWo.filter(d => { try { if (!this.valid(d)) return false; this.register(d); return true; } catch (e) { return false; } }).slice(0, this.MAX);
    if (!WORKOUTS.some(w => w.id === D.settings.workout)) D.settings.workout = 'tempo';
  },
  add(name, text) {
    const D = Store.d; if (D.myWo.length >= this.MAX) return { err: '내 워크아웃은 ' + this.MAX + '개까지예요. 하나를 지우고 다시 해 주세요.' };
    const r = this.parse(text, D.settings.ftp); if (r.err) return r;
    const d = { id: 'my' + Date.now().toString(36) + (D.myWo.length), name: String(name || '').replace(/\s+/g, ' ').trim().slice(0, 20) || '내 워크아웃 ' + (D.myWo.length + 1), src: String(text).slice(0, 600), steps: r.steps };
    D.myWo.push(d); this.register(d); D.settings.workout = d.id; Store.save(); return { def: d, total: r.total };
  },
  /* --- 파일에서 가져오기: 즈위프트(.zwo), ERG·MRC(.erg/.mrc) ---
     구형 로라라 저항은 못 바꾸므로 목표 파워만 따라 한다. 점점 올리는 단계(ramp)는 계단 여러 개로 바꾼다. */
  fromFile(text, fname) {
    try {
      text = String(text || ''); const raw = []; let name = String(fname || '').replace(/\.[a-z0-9]+$/i, '').replace(/[_-]+/g, ' ').trim();
      const push = (sec, f, lb) => { sec = Math.round(sec); if (sec >= 1 && f > 0) raw.push([sec, clamp(f, 0.3, 2.5), lb || '']); };
      const ramp = (sec, a, b, lb) => { if (Math.abs(a - b) < 0.02 || sec < 40) return push(sec, (a + b) / 2, lb); const n = clamp(Math.round(Math.max(sec / 60, Math.abs(a - b) / 0.05)), 2, Math.min(12, Math.floor(sec / 20))); for (let k = 0; k < n; k++) push(sec / n, a + (b - a) * (k + 0.5) / n, lb); };
      if (/<workout_file[\s>]/i.test(text)) {      // 즈위프트 워크아웃
        const doc = new DOMParser().parseFromString(text, 'application/xml'); if (doc.querySelector('parsererror')) return { err: '워크아웃 파일(.zwo)이 깨져 있어요.' };
        const nm = doc.querySelector('workout_file > name'); if (nm && nm.textContent.trim()) name = nm.textContent.trim();
        const wk = doc.querySelector('workout_file > workout'); if (!wk) return { err: '워크아웃 파일에 단계가 없어요.' };
        const num = (el, k, d) => { const v = parseFloat(el.getAttribute(k)); return isFinite(v) ? v : d; };
        for (const el of wk.children) {
          const t = el.tagName.toLowerCase(), dur = num(el, 'Duration', 0);
          if (t === 'steadystate') push(dur, num(el, 'Power', num(el, 'PowerLow', 0.6)));
          else if (t === 'warmup') { const a = num(el, 'PowerLow', 0.4), b = num(el, 'PowerHigh', 0.7); ramp(dur, Math.min(a, b), Math.max(a, b), '워밍업'); }
          else if (t === 'cooldown') { const a = num(el, 'PowerLow', 0.7), b = num(el, 'PowerHigh', 0.4); ramp(dur, Math.max(a, b), Math.min(a, b), '쿨다운'); }      // 파일마다 Low·High 순서가 달라서 늘 내려가게 한다
          else if (t === 'ramp') ramp(dur, num(el, 'PowerLow', 0.5), num(el, 'PowerHigh', 0.8));
          else if (t === 'intervalst') { const n = clamp(Math.round(num(el, 'Repeat', 1)), 1, 60); for (let k = 0; k < n; k++) { push(num(el, 'OnDuration', 0), num(el, 'OnPower', num(el, 'PowerOnHigh', 1))); push(num(el, 'OffDuration', 0), num(el, 'OffPower', num(el, 'PowerOffHigh', 0.5))); } }
          else if (t === 'freeride') push(dur, 0.65, '자유롭게');
          else if (t === 'maxeffort') push(dur, 1.5, '전력!');
        }
      } else if (/\[COURSE DATA\]/i.test(text)) {      // ERG(와트)·MRC(FTP 의 %)
        const head = (/\[COURSE HEADER\]([\s\S]*?)\[END COURSE HEADER\]/i.exec(text) || [, ''])[1], body = (/\[COURSE DATA\]([\s\S]*?)(\[END COURSE DATA\]|$)/i.exec(text) || [, ''])[1];
        const pct = /MINUTES\s+PERCENT/i.test(head) || (!/MINUTES\s+WATTS/i.test(head) && /\.mrc$/i.test(fname || '')), fm = /^\s*FTP\s*=\s*(\d+(?:\.\d+)?)/im.exec(head), ftp = fm ? +fm[1] : (Store.d.settings.ftp || 200);
        const dm = /^\s*DESCRIPTION\s*=\s*(.+)$/im.exec(head); if (dm && dm[1].trim() && !name) name = dm[1].trim();
        const pts = body.split(/\r?\n/).map(l => l.trim().split(/[\s,;]+/).map(Number)).filter(a => a.length >= 2 && isFinite(a[0]) && isFinite(a[1])).map(a => [a[0] * 60, pct ? a[1] / 100 : a[1] / Math.max(1, ftp)]);
        for (let i = 1; i < pts.length; i++) { const dt = pts[i][0] - pts[i - 1][0]; if (dt > 0.5) ramp(dt, pts[i - 1][1], pts[i][1]); }
      } else return { err: '읽을 수 있는 워크아웃 파일이 아니에요. 즈위프트(.zwo)나 ERG·MRC(.erg, .mrc) 파일을 골라 주세요.' };
      const st = []; for (const x of raw) { const f = +x[1].toFixed(2), p = st[st.length - 1]; if (p && p[1] === f && p[2] === x[2] && p[0] + x[0] <= 7200) p[0] += x[0]; else st.push([x[0], f, x[2]]); }      // 세기가 같은 이웃 단계는 합친다
      const steps = st.filter(x => x[0] >= 5); if (!steps.length) return { err: '워크아웃 파일에 단계가 없어요.' };
      if (steps.length > 120) return { err: '단계가 너무 많아요(' + steps.length + '개). 120개까지예요.' };
      const total = steps.reduce((a, x) => a + x[0], 0); if (total < 120) return { err: '전체 시간이 2분은 넘어야 해요.' }; if (total > 4 * 3600) return { err: '전체 시간은 4시간까지예요.' };
      steps.forEach((x, i) => { if (!x[2]) x[2] = this.label(x[1], i, steps.length); });
      const D = Store.d; if (D.myWo.length >= this.MAX) return { err: '내 워크아웃은 ' + this.MAX + '개까지예요. 하나를 지우고 다시 해 주세요.' };
      const d = { id: 'my' + Date.now().toString(36) + (D.myWo.length), name: (name || '가져온 워크아웃').replace(/\s+/g, ' ').slice(0, 20), src: '', steps };
      if (!this.valid(d)) return { err: '워크아웃 파일을 읽지 못했어요.' };
      D.myWo.push(d); this.register(d); D.settings.workout = d.id; Store.save(); return { def: d, total };
    } catch (e) { return { err: '워크아웃 파일을 읽지 못했어요.' }; }
  },
  remove(id) {
    const D = Store.d, i = D.myWo.findIndex(d => d.id === id); if (i < 0) return false;
    D.myWo.splice(i, 1); const k = WORKOUTS.findIndex(w => w.id === id); if (k >= 0) WORKOUTS.splice(k, 1);
    if (D.settings.workout === id) D.settings.workout = 'tempo'; Store.save(); return true;
  }
};
