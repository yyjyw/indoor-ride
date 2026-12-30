/* ===== 실사 영상 화면 =====
   실제 도로를 달리며 찍은 영상을 틀고, 내 속도에 맞춰 빠르고 느리게 재생한다. 페달을 멈추면 영상도 선다.
   영상은 video/ 에 있다(출처와 라이선스는 README 「가져다 쓴 것」). 서비스 워커는 영상을 담아 두지 않는다: 크고, 조금씩 나눠 받아야 하기 때문이다.
   kmh: 원래 빠르기(1배)로 틀었을 때 자전거로 느껴지는 속도. 이 속도로 달리면 1배로 재생된다. */
const VID = {
  clips: {
    br1: { f: 'br1.mp4', s: 160, kmh: 20, name: '브라질 도세강 골짜기 1', by: 'Muito Além das Fronteiras (CC BY 4.0)' },
    br2: { f: 'br2.mp4', s: 160, kmh: 20, name: '브라질 도세강 골짜기 2', by: 'Muito Além das Fronteiras (CC BY 4.0)' },
    br3: { f: 'br3.mp4', s: 158, kmh: 20, name: '브라질 도세강 골짜기 3', by: 'Muito Além das Fronteiras (CC BY 4.0)' },
    hill1: { f: 'hill1.mp4', s: 152, kmh: 20, name: '브라질 대나무 언덕길 1', by: 'Muito Além das Fronteiras (CC BY 4.0)' },
    hill2: { f: 'hill2.mp4', s: 153, kmh: 20, name: '브라질 대나무 언덕길 2', by: 'Muito Além das Fronteiras (CC BY 4.0)' },
    hill3: { f: 'hill3.mp4', s: 148, kmh: 20, name: '브라질 대나무 언덕길 3', by: 'Muito Além das Fronteiras (CC BY 4.0)' },
    conor: { f: 'conor.mp4', s: 222, kmh: 18, name: '아일랜드 코너패스', by: 'Maoileann (CC BY-SA 4.0)' },
    coast1: { f: 'coast1.mp4', s: 49, kmh: 16, name: '크로아티아 바닷가 절벽길 1', by: 'Quahadi (CC BY-SA 4.0)' },
    coast2: { f: 'coast2.mp4', s: 114, kmh: 16, name: '크로아티아 바닷가 절벽길 2', by: 'Quahadi (CC BY-SA 4.0)' },
    dusk1: { f: 'dusk1.mp4', s: 80, kmh: 22, name: '해 질 녘 초원길 1', by: 'Liuxingy (CC BY-SA 4.0)' },
    dusk2: { f: 'dusk2.mp4', s: 80, kmh: 22, name: '해 질 녘 초원길 2', by: 'Liuxingy (CC BY-SA 4.0)' },
    krk1: { f: 'krk1.mp4', s: 57, kmh: 15, name: '폴란드 크라쿠프 시내 1', by: 'Relaxing Roads 4K (CC BY 3.0)' },
    krk2: { f: 'krk2.mp4', s: 44, kmh: 15, name: '폴란드 크라쿠프 시내 2', by: 'Relaxing Roads 4K (CC BY 3.0)' }
  },
  // 코스 → 이어서 트는 영상들(끝까지 가면 처음부터 다시)
  list: {
    river: ['br1', 'br2', 'br3', 'hill1', 'hill2', 'hill3'], hills: ['hill1', 'hill2', 'hill3', 'br2', 'br3', 'br1'], alpine: ['conor', 'coast1'], crit: ['krk1', 'krk2'],
    namsan: ['hill3', 'conor', 'hill2'], bugak: ['hill2', 'hill3', 'conor'], jeju: ['coast1', 'conor', 'coast2'], hangang: ['krk2', 'krk1', 'br3', 'br1', 'br2'],
    gyeongju: ['br3', 'hill3', 'br1', 'br2'], saemangeum: ['dusk1', 'dusk2', 'coast1', 'br1', 'br3'], dongbu: ['hill2', 'hill1', 'hill3', 'conor', 'br3'], jirisan: ['conor', 'hill1', 'hill2', 'hill3']
  }
};
const Vid = {
  el: [], cur: 0, box: null, q: [], k: 0, rate: 0, fading: 0, bad: 0, on: false,

  can() { return typeof HTMLVideoElement !== 'undefined' && Object.keys(VID.clips).length > 0 && !this.bad; },
  phone() { return navigator.maxTouchPoints > 0 && /Android|iPhone|iPad|Mobile/i.test(navigator.userAgent); },
  // 화면 고르기: 직접 고르지 않았으면 폰·태블릿은 실사 영상, PC 는 3D
  want() { const s = Store.d.settings.view; return this.can() && (s ? s === 'video' : this.phone()); },
  // 코스마다 트는 영상. 내 코스(GPX)는 풍경이 같은 코스의 것
  forRoute(def) { const L = VID.list; return (L[def.id] || L[{ river: 'river', hills: 'hills', alpine: 'alpine', forest: 'bugak' }[def.theme]] || L.river || Object.keys(VID.clips)).filter(k => VID.clips[k]); },

  // 홈 화면의 사진: 그 코스에서 틀 영상의 한 장면(큰 것 '', 카드용 '-s')
  shot(d, z) { return 'video/' + (VID.list[d.id] ? d.id : UI.shotId(d)) + z + '.jpg'; },

  make() {
    if (this.box) return;
    const b = this.box = document.createElement('div'); b.id = 'vid'; b.className = 'hidden';
    for (let i = 0; i < 2; i++) {
      const v = document.createElement('video'); v.muted = true; v.defaultMuted = true; v.playsInline = true; v.preload = 'auto'; v.disableRemotePlayback = true; v.setAttribute('playsinline', ''); v.tabIndex = -1;
      v.addEventListener('error', () => { if (v.dataset.k) this.fail(v); }); this.el.push(v); b.appendChild(v);
    }
    const c = this.cap = document.createElement('small'); b.appendChild(c); R.c.insertAdjacentElement('afterend', b);
  },
  load(v, k, at) { if (v.dataset.k === k && !v.error) { v.currentTime = at || 0; return; } v.dataset.k = k; v.src = 'video/' + VID.clips[k].f; if (at) v.currentTime = at; v.load(); },
  // 출발 전에: 첫 영상을 틀 수 있을 때까지(길어야 12초) 기다린다. 못 틀면 false → 3D 로 달린다
  ready(def) {
    this.make(); const q = this.forRoute(def); if (!q.length) return Promise.resolve(false);
    const v = this.el[this.cur]; this.load(v, q[0]);
    return new Promise(ok => { let t = 0; const end = r => { clearInterval(t); ok(r); }, t0 = performance.now(); t = setInterval(() => { if (v.error || this.bad) end(false); else if (v.readyState > 2) end(true); else if (performance.now() - t0 > 12000) { this.bad = 1; end(false); } }, 60); });
  },
  // 코스를 시작할 때(R.setRoute)
  open(rt) {
    this.make(); this.q = this.forRoute(rt.def); if (!this.q.length) return false;
    const r = typeof Game !== 'undefined' && Game.ride; let k = 0, at = 0, d = r && r.dist > 60 ? r.dist : 0;      // 이어 타기, 달리다가 화면을 바꿨을 때: 달린 거리만큼 앞에서 시작한다
    if (d) { const m = this.q.map(x => VID.clips[x].s * VID.clips[x].kmh / 3.6); d %= m.reduce((a, b) => a + b, 0); while (d > m[k]) d -= m[k++]; at = d / m[k] * VID.clips[this.q[k]].s; }
    this.k = k; const v = this.el[this.cur], o = this.el[1 - this.cur]; this.load(v, this.q[k], at); this.rate = 0; this.fading = 0; this.stall = 0; this.on = true;
    v.style.transition = o.style.transition = 'none'; v.style.opacity = 1; v.style.zIndex = 1; o.style.opacity = 0; o.style.zIndex = 0; o.pause(); this.box.classList.remove('hidden'); this.credit(this.q[k]); return true;
  },
  close() { if (!this.on) return; this.on = false; for (const v of this.el) v.pause(); this.box.classList.add('hidden'); },
  credit(k) { const c = VID.clips[k]; this.cap.textContent = c.name + ' · 영상 ' + c.by; this.cap.style.opacity = 1; clearTimeout(this.capT); this.capT = setTimeout(() => { this.cap.style.opacity = 0; }, 9000); },

  frame(o) {
    const now = performance.now(), v = this.el[this.cur], c = VID.clips[v.dataset.k]; if (!c) return;
    const r = Game.ride, go = r && !r.paused && o.speed > 0.35, want = go ? clamp(o.speed * 3.6 / c.kmh, 0.12, 4) : 0;
    this.set(v, want);
    const left = v.duration ? v.duration - v.currentTime : 1e9, nx = this.el[1 - this.cur], nk = this.q[(this.k + 1) % this.q.length];
    if (left < 45 && !this.fading && nx.dataset.k0 !== nk + '@' + this.k) { nx.dataset.k0 = nk + '@' + this.k; this.load(nx, nk); }      // 다음 영상을 미리 받아 둔다
    if (left < 0.9 * Math.max(want, 0.3) && !this.fading && nx.readyState > 2) {      // 다음 영상으로 서서히 바꾼다. 앞 영상은 그동안 위에서 옅어진다
      this.fading = now; this.cur = 1 - this.cur; this.k = (this.k + 1) % this.q.length; nx.dataset.k0 = ''; nx.style.transition = 'none'; nx.style.opacity = 1; nx.style.zIndex = 0; v.style.zIndex = 1; v.style.transition = 'opacity .8s linear'; v.style.opacity = 0; this.set(nx, want); if (this.q.length > 1) this.credit(nk);
    }
    if (this.fading && now - this.fading > 900) { this.fading = 0; v.style.zIndex = 1; nx.pause(); nx.style.zIndex = 0; }
    // 와이파이가 느려 영상이 밀리면: 잠깐은 멈춘 그림으로 기다리고, 오래 가면 3D 로 바꾼다
    if (go && v.readyState < 3) { if (!this.stall) this.stall = now; else if (now - this.stall > 15000) this.fail(v); } else this.stall = 0;
  },
  set(v, want) {
    if (want <= 0) { if (!v.paused) v.pause(); return; }
    if (Math.abs(v.playbackRate - want) > want * 0.025) v.playbackRate = want;
    if (v.paused && !v.ended) { const p = v.play(); if (p) p.catch(() => { }); }
  },
  // 영상을 못 받거나 못 트는 기기: 이번에는 3D 로 달린다(설정은 그대로 둔다)
  fail(v) {
    if (this.bad) return; this.bad = 1; console.warn('영상을 틀지 못해 3D 화면으로 바꿉니다: ' + (v && v.error ? v.error.message : '느린 연결')); if (!this.on) return;
    if (Game.running && Game.ride) { this.to3d(); if (Game.toast) Game.toast('영상을 받지 못해 3D 화면으로 바꿨어요'); }
  },
  // 달리는 중에 3D 로: 3D 에 쓰는 사진을 받는 동안은 영상(또는 멈춘 그림)을 그대로 둔다
  to3d() { const r = Game.ride, go = () => { if (Game.ride === r && r && !Vid.want()) { R.setRoute(r.rt); R.resize(); } UI.gfxLabel(); }; if (!r) return; $('btnGfx').textContent = '화면: 3D 준비 중…'; T3Photo.ready(Store.d.settings.gfx === '2d' || Store.d.settings.gfx === 'lite' ? null : r.rt.def).then(go, go); }
};
