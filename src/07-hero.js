/* ===== 홈 화면 맨 위의 대문 =====
   고른 코스의 큰 사진(thumbs/<코스>-l.jpg, 「python tests/make_thumbs.py big」 으로 게임 안에서 찍는다) 위에 이름·거리·고도(워크아웃이면 단계 막대)를 얹는다.
   화살표나 옆으로 밀기로 코스를 넘기고, 모드도 여기서 바로 고른다. 큰 사진을 받는 동안과 못 받았을 때는 작은 사진이, 그것도 없으면 하늘색 바탕이 보인다.
   출발 준비 덮개(#prep)에도 같은 사진을 깐다 */
Object.assign(UI, {
  // 코스 사진의 이름. 내 코스(GPX)는 풍경이 같은 코스의 사진을 쓴다
  shotId(d) { return d.custom ? ({ river: 'river', hills: 'hills', forest: 'bugak', alpine: 'alpine' }[d.theme] || 'hills') : d.id; },
  shotCss(d) { const k = this.shotId(d); return (Vid.want() ? 'url(' + Vid.shot(d, '') + '),' : '') + 'url(thumbs/' + k + '-l.jpg),url(thumbs/' + k + '.jpg),linear-gradient(#2a5f9e,#9fc6e4)'; },
  heroInit() {
    const H = $('hero'); let x0 = 0, y0 = 0, on = false;
    H.addEventListener('click', e => { const b = e.target.closest('button'); if (!b) return; if (b.dataset.hero) this.heroGo(+b.dataset.hero); if (b.dataset.hm) { Store.d.settings.mode = b.dataset.hm; Store.save(); this.renderHome(); } });
    H.addEventListener('pointerdown', e => { on = e.isPrimary; x0 = e.clientX; y0 = e.clientY; }); H.addEventListener('pointercancel', () => { on = false; });
    H.addEventListener('pointerup', e => { const dx = e.clientX - x0, dy = e.clientY - y0; if (on && Math.abs(dx) > 45 && Math.abs(dx) > 1.6 * Math.abs(dy)) this.heroGo(dx < 0 ? 1 : -1); on = false; });
  },
  // 앞뒤 코스로
  heroGo(s) { const S = Store.d.settings, n = ROUTE_DEFS.length, i = ROUTE_DEFS.findIndex(d => d.id === S.route); S.route = ROUTE_DEFS[(i + s + n) % n].id; Store.save(); this.renderHome(); },
  // 무엇을 탈지 다른 카드에서 골랐을 때: 위로 올려 고른 것을 보여 준다
  heroShow() { window.scrollTo({ top: 0, behavior: 'smooth' }); },
  renderHero() {
    const D = Store.d, S = D.settings, rt = ROUTES[S.route], d = rt.def, wo = S.mode === 'workout' ? WORKOUTS.find(w => w.id === S.workout) || WORKOUTS[0] : null, laps = S.mode === 'race' ? S.laps : 1, n = ROUTE_DEFS.length, i = ROUTE_DEFS.findIndex(x => x.id === d.id);
    for (const b of $('heroMode').children) b.classList.toggle('on', b.dataset.hm === S.mode);
    const gh = S.mode === 'race' && D.ghosts[d.id + ':' + S.laps + easeTag(S.ease)]; $('heroName').textContent = wo ? wo.name : d.name; $('heroPos').textContent = (i + 1) + ' / ' + n;
    $('heroNum').textContent = (wo ? ['전체 ' + Math.round(wo.steps.reduce((a, s) => a + s[0], 0) / 60) + '분', d.name + '에서'] : [(rt.len * laps / 1000).toFixed(1) + ' km' + (laps > 1 ? ' (' + laps + '바퀴)' : ''), '↑' + Math.round(rt.gain * laps) + ' m', Pack.etaTxt(Pack.eta(rt, laps))].concat(gh ? ['최고 기록 ' + fmtTime(gh.time)] : [])).join(' · ');
    $('heroProf').innerHTML = wo ? '<div class="wo-bars">' + wo.steps.map(s => '<i style="flex:' + s[0] + ';height:' + clamp(s[1] * 70, 18, 100) + '%;background:' + ZONES[zoneOf(s[1] * 100, 100)].c + '"></i>').join('') + '</div>' : this.miniProfile(rt, 1);
    if (this.heroK === d.id) return; const P = $('hero').querySelectorAll('.hero-pic'), a = this.heroN = this.heroK ? 1 - this.heroN : 0; this.heroK = d.id;      // 두 장을 번갈아 쓰며 서서히 바꾼다
    P[a].style.backgroundImage = this.shotCss(d); P[a].classList.add('on'); P[1 - a].classList.remove('on');
    clearTimeout(this.heroT); this.heroT = setTimeout(() => { if (!$('home').classList.contains('hidden')) for (const s of [1, n - 1]) { const d = ROUTE_DEFS[(i + s) % n]; new Image().src = Vid.want() ? Vid.shot(d, '') : 'thumbs/' + this.shotId(d) + '-l.jpg'; }; }, 900);      // 옆 코스의 사진은 미리 받아 둔다
  }
});
