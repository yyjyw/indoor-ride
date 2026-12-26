/* ===== 주변 소리(Amb): 바람, 바퀴 구르는 소리, 페달을 멈췄을 때 프리휠 소리, 아치 근처의 박수 =====
   전부 잡음으로 만들어 내는 소리라 파일이 없다. 속도·회전수·아치까지의 거리에 따라 크기만 바꾼다.
   소리(settings.sound)를 끄거나 「주변 소리」(settings.amb)를 끄면 나지 않는다. */
const Amb = {
  g: null, lv: { wind: 0, tyre: 0, hub: 0, clap: 0 },
  // 소리 재료(잡음 버퍼) 만들기. ctx 는 AudioContext 나 OfflineAudioContext
  build(ctx) {
    const sr = ctx.sampleRate, mkBuf = (sec, fill) => { const b = ctx.createBuffer(1, Math.floor(sr * sec), sr); fill(b.getChannelData(0)); return b; };
    let seed = 12345; const rnd = () => { seed = (seed * 1103515245 + 12345) & 0x7fffffff; return seed / 0x7fffffff; };
    const brown = mkBuf(3, d => { let v = 0; for (let i = 0; i < d.length; i++) { v = (v + 0.03 * (rnd() * 2 - 1)) / 1.03; d[i] = v * 5; } for (let i = 0; i < 2000; i++) { const k = i / 2000; d[i] *= k; d[d.length - 1 - i] *= k; } });      // 끝과 처음을 줄여 되풀이할 때 툭 소리가 안 나게
    const hub = mkBuf(1, d => { for (let c = 0; c < 22; c++) { const at = Math.floor(c / 22 * d.length); for (let i = 0; i < 90; i++) d[at + i] = (rnd() * 2 - 1) * Math.exp(-i / 14) * 0.9; } });      // 1초에 22번 딸깍
    const clap = mkBuf(3, d => { for (let c = 0; c < 520; c++) { const at = Math.floor(rnd() * (d.length - 700)), a = 0.25 + rnd() * 0.5, len = 260 + Math.floor(rnd() * 380); let lp = 0; for (let i = 0; i < len; i++) { lp += ((rnd() * 2 - 1) - lp) * 0.55; d[at + i] += lp * a * Math.exp(-i / (len * 0.22)); } } });      // 손뼉 여러 개
    const out = ctx.createGain(); out.gain.value = 0.55; out.connect(ctx.destination);
    const mk = (buf, type, f, q) => { const s = ctx.createBufferSource(); s.buffer = buf; s.loop = true; const fl = ctx.createBiquadFilter(); fl.type = type; fl.frequency.value = f; fl.Q.value = q; const g = ctx.createGain(); g.gain.value = 0; s.connect(fl); fl.connect(g); g.connect(out); s.start(); return { s, fl, g }; };
    return { ctx, out, wind: mk(brown, 'lowpass', 500, 0.4), tyre: mk(brown, 'bandpass', 150, 1.2), hub: mk(hub, 'highpass', 2200, 0.7), clap: mk(clap, 'bandpass', 1700, 0.5) };
  },
  // 지금 상태에서 낼 크기 (0~1). v m/s, cad rpm, near = 가장 가까운 아치까지 m
  levels(v, cad, near, started) {
    const k = clamp(v / 14, 0, 1.4);
    return { wind: clamp(k * k * 0.5, 0, 0.6), tyre: clamp(v / 12, 0, 1) * 0.5, hub: started && cad < 1 && v > 2.5 ? 0.16 : 0, clap: started ? clamp(1 - near / 70, 0, 1) * 0.3 : near < 40 ? 0.12 : 0 };
  },
  near(r) { const L = r.rt.len, z = ((r.dist % L) + L) % L; let m = Math.min(z, L - z); for (const t of r.rt.def.timed) for (const p of [t.start, t.start + t.len]) { const d = Math.abs(z - p); if (d < m) m = d; } return m; },
  on() { const s = Store.d.settings; return s.sound && s.amb !== false; },
  // 매 프레임: 주행 상태에 맞춰 크기를 바꾼다
  tick(r) {
    try {
      if (!this.on() || !r || r.done || r.paused) { this.mute(); return; }
      if (!this.g) { if (!Sound.ctx) Sound.ctx = new (window.AudioContext || window.webkitAudioContext)(); this.g = this.build(Sound.ctx); }
      const G = this.g, c = G.ctx, t = c.currentTime; if (c.state === 'suspended') { c.resume(); return; }
      const L = this.lv = this.levels(r.v, r.cad, this.near(r), r.started);
      G.wind.g.gain.setTargetAtTime(L.wind, t, 0.4); G.wind.fl.frequency.setTargetAtTime(350 + r.v * 60, t, 0.5);
      G.tyre.g.gain.setTargetAtTime(L.tyre, t, 0.3); G.tyre.fl.frequency.setTargetAtTime(110 + r.v * 9, t, 0.4);
      G.hub.g.gain.setTargetAtTime(L.hub, t, 0.08); G.hub.s.playbackRate.setTargetAtTime(clamp(r.v / 9, 0.4, 2.2), t, 0.2);
      G.clap.g.gain.setTargetAtTime(L.clap, t, 0.5); this.muted = false;
    } catch (e) { }
  },
  mute() { if (!this.g || this.muted) return; this.muted = true; try { const t = this.g.ctx.currentTime; for (const k of ['wind', 'tyre', 'hub', 'clap']) this.g[k].g.gain.setTargetAtTime(0, t, 0.15); } catch (e) { } }
};
