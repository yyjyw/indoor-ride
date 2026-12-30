/* ===== 홈 · 결과 화면 ===== */
const UI = {
  wake: null,
  show(id) { for (const s of ['home', 'ride', 'summary']) $(s).classList.toggle('hidden', s !== id); window.scrollTo(0, 0); if (id !== 'home') KitView.close(); else { Ver.check(); if ($('cardKit').open) this.kitOpen(); } },
  // 내 라이더 꾸미기: 카드를 펼쳤을 때만 무늬 그림과 3D 미리 보기를 만든다
  kitOpen() { KitView.set(this.myKit()); KitView.open($('kitView')); this.renderKit(); },
  myKit() { const D = Store.d; return T3Kit.mine(D.settings, (JERSEYS[D.settings.jersey] || JERSEYS[0]).c, D.totals.rides); },
  renderKit() {
    const D = Store.d, S = D.settings, lv = levelFor(D.xp), K = this.myKit(), DS = T3Kit.DESIGNS, d = DS[S.kit] || DS[0]; $('kitSum').textContent = (JERSEYS[S.jersey] || JERSEYS[0]).name + ' ' + d.name + (S.nick ? ' · ' + S.nick : '') + ' · 등 번호 ' + K.no;
    if (!$('cardKit').open) return; KitView.set(K); const key = K.jersey + lv; $('kitHint').textContent = '등 번호는 몇 번째 라이드인지예요. 고급 3D 화면에서 보여요.';
    if (this.kitKey !== key) { this.kitKey = key; $('kits').innerHTML = DS.map((q, i) => '<button type="button" data-k="' + i + '" class="jersey"' + (lv < q.lv ? ' disabled' : '') + ' title="' + q.name + '"><small>' + (lv < q.lv ? 'Lv.' + q.lv : q.name) + '</small></button>').join(''); [...$('kits').children].forEach((b, i) => { try { b.prepend(T3Kit.icon(T3Kit.mine(Object.assign({}, S, { kit: i }), K.jersey, 0), 88)); } catch (e) { } }); }
    [...$('kits').children].forEach((b, i) => b.classList.toggle('on', i === S.kit));
    const sw = (id, L, cur) => { $(id).innerHTML = L.map((q, i) => '<button type="button" data-i="' + i + '" class="' + (i === cur ? 'on' : '') + '" style="background:' + (q.c || K.jersey) + '" title="' + q.name + '" aria-label="' + q.name + '"></button>').join(''); }; sw('helmets', T3Kit.HELMETS, S.helmet); sw('bikes', T3Kit.BIKES, S.bikeC);
    if (document.activeElement !== $('inNick')) $('inNick').value = S.nick;
  },


  init() {
    Store.load(); Gpx.loadAll(); MyWo.loadAll();      // 저장해 둔 GPX 내 코스를 코스 목록에 올린다
    try { if (localStorage.getItem('ride.double') === '1') { Store.d.settings.double = true; localStorage.removeItem('ride.double'); } } catch (e) { }
    R.init($('view'));
    Sensors.onChange = () => this.renderSensors();
    Sensors.checkEnv();
    const S = Store.d.settings;
    // 입력칸
    const bind = (id, key, min, max) => { const el = $(id); el.value = S[key]; el.addEventListener('change', () => { const v = clamp(parseFloat(el.value) || S[key], min, max); S[key] = v; el.value = v; if (!S.ftpSet) { S.ftp = estFtp(S); $('inFtp').value = S.ftp; } Store.save(); setTimeout(() => this.renderHome(), 350); }); };
    bind('inWeight', 'weight', 30, 150); bind('inBike', 'bike', 5, 25); bind('inFlat', 'flat', 8, 50); bind('inGoal', 'weeklyGoal', 5, 1000);
    { const el = $('inFtp'); el.value = S.ftp; el.addEventListener('change', () => { const v = Math.round(parseFloat(el.value) || 0); this.setFtp(v > 0 ? clamp(v, 40, 500) : 0); }); }      // 비우면 평지 평균 속도로 어림한 값으로 돌아간다
    { const el = $('inHrMax'); el.value = S.hrMax || ''; el.addEventListener('change', () => { const v = Math.round(parseFloat(el.value) || 0); S.hrMax = v >= 100 && v <= 230 ? v : 0; el.value = S.hrMax || ''; Store.save(); this.renderHome(); }); }      // 최대 심박: 비우면 0(모름) → 기록의 최고 심박을 쓴다
    $('optDouble').checked = S.double; $('optDouble').addEventListener('change', e => this.setMeter({ double: e.target.checked }));
    $('history').addEventListener('click', e => Log.click(e)); for (const t of ['pointerdown', 'pointermove']) $('sumBody').addEventListener(t, e => Log.point(e)); Log.count();
    $('btnZero').addEventListener('click', () => Sensors.zeroSet());
    $('inLeg').addEventListener('change', e => { const v = Math.round(parseFloat(e.target.value) || 50); this.setMeter({ legL: clamp(v, 10, 90) }); });
    $('btnLeg').addEventListener('click', () => { if (!Leg.open()) { $('legInfo').textContent = '먼저 위에서 파워미터를 연결해 주세요.'; $('legInfo').className = 'gpx-msg bad'; } }); $('leg').addEventListener('click', e => Leg.click(e)); $('cardFirst').addEventListener('click', e => First.click(e));
    $('btnFtpFix').addEventListener('click', () => this.setFtp(clamp(Math.round(S.ftp * (S.ftpQ || 1)), 40, 500)));
    $('easeRow').addEventListener('click', e => { const b = e.target.closest('[data-ease]'); if (!b) return; S.ease = +b.dataset.ease; Store.save(); this.renderHome(); });
    $('optCoach').checked = S.coach !== false; $('optCoach').addEventListener('change', e => { S.coach = e.target.checked; Store.save(); });
    $('optGfx').checked = S.gfx !== '2d'; $('optGfx').addEventListener('change', e => { S.gfx = e.target.checked ? '3d' : '2d'; Store.save(); this.renderHome(); });
    $('viewRow').addEventListener('click', e => { const b = e.target.closest('[data-view]'); if (!b) return; S.view = b.dataset.view; Store.save(); this.renderHome(); });
    $('btnCam').addEventListener('click', () => this.nextCam()); $('btnCamQ').addEventListener('click', () => this.nextCam());
    document.addEventListener('keydown', e => { if ((e.key === 'c' || e.key === 'C') && Game.ride && !Game.ride.done && !/INPUT|TEXTAREA|SELECT/.test((e.target && e.target.tagName) || '')) this.nextCam(); });      // C 키: 카메라 시점
    $('btnGfx').addEventListener('click', () => {      // 달리는 중에 화면 바꾸기: 고급 3D → 가벼운 3D → 2D → 고급 3D
      if (!R.vid && !R.t3 && !R.g3 && Vid.can() && (Vid.phone() || S.view)) { S.view = 'video'; Store.save(); if (Game.ride) { R.setRoute(Game.ride.rt); R.resize(); } this.gfxLabel(); return; }      // 2D 다음은 실사 영상
      if (R.vid) { S.view = '3d'; S.gfx = '3d'; Store.save(); $('optGfx').checked = true; Vid.to3d(); return; }
      const next = R.t3 ? 'lite' : R.g3 ? '2d' : '3d'; S.gfx = next; Store.save(); $('optGfx').checked = next !== '2d';
      if (next === '3d') S.t3lv = 0;      // 직접 고르면 화면 단계도 처음부터 다시 맞춘다
      if (next === '3d' && R.noT3 && typeof T3 !== 'undefined' && T3.ok) R.noT3 = false;      // 느려서 내려갔던 것은 직접 고르면 다시 켜 본다
      if (next !== '2d' && Game.ride) { R.setRoute(Game.ride.rt); R.resize(); } else R.use3d(false);
      this.gfxLabel();
    });
    // 기록 모두 지우기: 시뮬레이션으로 시험해 본 기록을 비우고 실제 기록을 새로 쌓을 때 쓴다. 설정(체중·FTP 등)과 내 코스는 남긴다
    $('btnBackup').addEventListener('click', async () => {      // 기록(그래프까지)·설정·내 코스·내 워크아웃을 파일 하나로
      const msg = $('bakMsg'); msg.textContent = '모으는 중…'; msg.className = 'gpx-msg'; const rides = await Log.list();
      try { const name = 'indoor-ride-backup-' + dayStr().replace(/-/g, '') + '.json', a = document.createElement('a'); a.href = URL.createObjectURL(new Blob([JSON.stringify({ app: 'indoor-ride', v: 1, at: Date.now(), data: Store.d, rides })], { type: 'application/json' })); a.download = name; document.body.appendChild(a); a.click(); a.remove(); setTimeout(() => URL.revokeObjectURL(a.href), 5000);
        msg.textContent = '「' + name + '」로 저장했어요 (라이드 ' + Store.d.totals.rides + '회).'; msg.className = 'gpx-msg ok'; } catch (er) { msg.textContent = '저장하지 못했어요.'; msg.className = 'gpx-msg bad'; }
    });
    $('bakFile').addEventListener('change', async e => {
      const f = e.target.files && e.target.files[0], msg = $('bakMsg'); if (!f) return;
      let r; try { r = f.size > 2e8 ? { err: '파일이 너무 커요.' } : Store.check(await f.text()); } catch (er) { r = { err: '백업 파일을 읽지 못했어요.' }; }
      try { e.target.value = ''; } catch (er) { }
      if (r.err) { msg.textContent = r.err; msg.className = 'gpx-msg bad'; return; }
      if (!confirm('백업 파일(라이드 ' + (r.d.totals.rides || 0) + '회' + (r.at ? ', ' + dayStr(new Date(r.at)) + ' 저장' : '') + ')의 기록으로 바꿀까요?\n지금 이 기기에 있는 기록(라이드 ' + Store.d.totals.rides + '회)은 사라져요.')) return;
      try { localStorage.setItem(Store.key, JSON.stringify(r.d)); Game.unsnap(); if (Array.isArray(r.rides)) await Log.load(r.rides); location.reload(); } catch (er) { msg.textContent = '불러오지 못했어요(저장 공간 부족).'; msg.className = 'gpx-msg bad'; }
    });
    $('btnWipe').addEventListener('click', () => {
      const D = Store.d;
      if (!confirm('라이드 기록 ' + D.history.length + '개, 레벨·업적, 구간 기록, 최고 파워, 체력 추이를 모두 지울까요?\n체중·FTP 같은 설정과 GPX 내 코스, 내 워크아웃은 남아요. 되돌릴 수 없어요.')) return;
      const keep = { settings: D.settings, custom: D.custom, myWo: D.myWo }; keep.settings.jersey = 0; keep.settings.planStart = 0;
      Store.d = Object.assign(Store.defaults(), keep); Store.save(); Game.unsnap(); Log.clear().then(() => location.reload());
    });
    $('optQuest').checked = S.quest !== false; $('optQuest').addEventListener('change', e => { S.quest = e.target.checked; Store.save(); });
    $('optEco').checked = !!S.eco; $('optEco').addEventListener('change', e => { S.eco = e.target.checked; Store.save(); this.renderHome(); });
    $('optFs').checked = S.fs !== false; $('optFs').addEventListener('change', e => { S.fs = e.target.checked; Store.save(); }); $('fsRow').classList.toggle('hidden', !this.canFull());
    $('optAmb').checked = S.amb !== false; $('optAmb').addEventListener('change', e => { S.amb = e.target.checked; Store.save(); });
    $('optVoice').checked = S.voice !== false; $('optVoice').addEventListener('change', e => { S.voice = e.target.checked; Store.save(); if (S.voice) Voice.say('음성 안내를 켰어요', 2); else Voice.stop(); });
    $('gpxFile').addEventListener('change', async e => {      // GPX 파일 → 내 코스
      const f = e.target.files && e.target.files[0], msg = $('gpxMsg'); if (!f) return;
      msg.className = 'gpx-msg'; msg.textContent = '읽는 중…';
      let r; try { r = f.size > 3e7 ? { err: '파일이 너무 커요(30 MB 넘음).' } : Gpx.add(await f.text(), f.name); } catch (er) { r = { err: 'GPX 파일을 읽지 못했어요.' }; }
      try { e.target.value = ''; } catch (er) { }
      if (r.err) { msg.textContent = r.err; msg.classList.add('bad'); return; }
      S.route = r.def.id; Store.save(); this.renderHome(); msg.textContent = '「' + r.def.name + '」 코스를 넣었어요. ' + r.note; msg.classList.add('ok');
    });
    $('btnPower').addEventListener('click', () => { if (!Sensors.bleOk) return; if (Sensors.src === 'sim') Sensors.useSim(false); Sensors.connectPower(); });
    $('btnHr').addEventListener('click', () => { if (Sensors.bleOk) Sensors.connectHR(); });
    $('btnSim').addEventListener('click', () => Sensors.useSim(Sensors.src !== 'sim'));
    $('btnStart').addEventListener('click', () => this.startRide());
    $('tourBox').addEventListener('click', e => {      // 스테이지 투어: 고르기·출발·그만두기
      const b = e.target.closest('button'); if (!b) return;
      if (b.dataset.tour) { Tour.begin(b.dataset.tour); this.renderHome(); }
      else if (b.id === 'btnTourQuit') { if (confirm('투어를 그만둘까요? 지금까지의 스테이지 기록이 사라져요.')) { Tour.quit(); this.renderHome(); } }
      else if (b.id === 'btnTourGo') { Tour.pending = true; this.startRide(); if ($('ride').classList.contains('hidden') && !this.prep) Tour.pending = false; }
    });
    $('cardLive').addEventListener('click', e => {      // 중단된 라이드: 이어 타기 · 여기까지 저장 · 버리기
      const b = e.target.closest('[data-live]'); if (!b) return; const a = b.dataset.live;
      if (a === 'drop') { if (confirm('중단된 라이드를 버릴까요? 되돌릴 수 없어요.')) { Game.unsnap(); this.renderHome(); } return; }
      if (a === 'go' && !Sensors.ready()) { $('liveMsg').textContent = '먼저 아래에서 파워미터를 연결하거나 시뮬레이션을 켜 주세요.'; $('liveMsg').className = 'gpx-msg bad'; return; }
      if (a === 'save') { const res = Game.bank(); if (res) this.showSummary(res); else { Game.unsnap(); this.renderHome(); } return; }
      this.autoFull(); const go = () => {
      this.setTrap(); $('btnSound').textContent = '소리 ' + (Store.d.settings.sound ? '켜짐' : '꺼짐'); this.show('ride'); $('pause').classList.add('hidden');
      if (!Game.resume()) { this.show('home'); Game.unsnap(); this.renderHome(); return; }
      this.gfxLabel();
      this.keepAwake(true); Game.pause(true); Batt.start();      // 이어 타기는 일시정지로 열린다 → 「계속 타기」
      };
      if ((this.warmed || Store.d.settings.gfx === '2d') && !Vid.want()) go(); else { const lv = Game.saved(); this.cover(true, lv && lv.rtName, lv && lv.rtId); setTimeout(() => (Vid.want() && lv && ROUTES[lv.rtId] ? Vid.ready(ROUTES[lv.rtId].def) : Promise.resolve(false)).then(v => v || T3Photo.ready(lv && ROUTES[lv.rtId] && ROUTES[lv.rtId].def, 0, this.prog)).then(() => { try { go(); this.warmed = true; } catch (e) { this.cover(false); throw e; } if (!Game.running) this.cover(false); }), 80); }
    });
    document.addEventListener('visibilitychange', () => { const h = document.visibilityState === 'hidden'; if (h) Game.snap(); Game.hide(h); });      // 가려진 동안에도 달리기는 이어 간다
    window.addEventListener('pagehide', () => Game.snap());
    $('ride').addEventListener('contextmenu', e => e.preventDefault());      // 길게 눌렀을 때 뜨는 메뉴
    $('ride').addEventListener('click', e => { if (Game.ride && Game.ride.ini && !e.target.closest('button,input,.sim,.overlay')) Game.iniEnd(Game.ride); });      // 출발 장면도 누르면 바로 평소 화면으로
    $('ride').addEventListener('click', () => { const r = Game.ride; if (r && r.done && r.skip && Date.now() - r.res.date > 1200) r.skip(); });      // 완주 장면은 눌러서 건너뛸 수 있다
    // 안드로이드 뒤로 가기: 달리는 중에 잘못 눌러도 앱을 나가지 않고 일시정지 메뉴가 뜬다. 결과 화면에서는 홈으로
    window.addEventListener('popstate', () => { this.trap = false; if (!$('summary').classList.contains('hidden')) this.goHome(); else if (!$('ride').classList.contains('hidden') && Game.ride) { if (!Game.ride.done) { this.gfxLabel(); Game.pause(true); } else if (Game.ride.skip) { this.setTrap(); Game.ride.skip(); } } });
    $('woCats').addEventListener('click', e => { const b = e.target.closest('[data-wcat]'); if (!b) return; this.woCat = b.dataset.wcat; this.renderHome(); });
    $('todayRec').addEventListener('click', e => {      // 추천대로 모드·워크아웃(또는 코스)을 고른다
      if (!e.target.closest('[data-rec]') || !this.rec) return; const p = this.rec.pick; S.mode = p.mode; if (p.wo && WORKOUTS.some(w => w.id === p.wo)) { S.workout = p.wo; this.woCat = ''; } if (p.route && ROUTES[p.route]) S.route = p.route;
      Store.save(); this.renderHome(); try { this.heroShow(); } catch (er) { }
    });
    this.heroInit();
    $('modeTabs').addEventListener('click', e => { const b = e.target.closest('[data-mode]'); if (!b) return; S.mode = b.dataset.mode; Store.save(); this.renderHome(); });
    $('routes').addEventListener('click', e => {
      const del = e.target.closest('[data-del]');      // 내 코스 지우기
      if (del) { const rt = ROUTES[del.dataset.del]; if (rt && confirm('「' + rt.def.name + '」 코스를 지울까요? 이 코스의 구간 기록과 최고 기록도 함께 지워져요.')) { Gpx.remove(del.dataset.del); this.renderHome(); $('gpxMsg').className = 'gpx-msg'; $('gpxMsg').textContent = '코스를 지웠어요.'; } return; }
      const b = e.target.closest('[data-route]'); if (!b) return; S.route = b.dataset.route; Store.save(); this.renderHome(); });
    $('lapRow').addEventListener('click', e => { const b = e.target.closest('[data-laps]'); if (!b) return; S.laps = +b.dataset.laps; Store.save(); this.renderHome(); });
    $('gqRow').addEventListener('click', e => { const b = e.target.closest('[data-gq]'); if (!b) return; S.gq = b.dataset.gq; if (!S.gq) S.t3lv = S.t3try = 0; if (R.noT3 && typeof T3 !== 'undefined' && T3.ok) R.noT3 = false; Store.save(); this.renderHome(); });      // 화질: 고급 3D 의 시작 단계를 직접 고른다
    $('todRow').addEventListener('click', e => { const b = e.target.closest('[data-tod]'); if (!b) return; S.tod = b.dataset.tod; Store.save(); this.renderHome(); });      // 시간대: 고급 3D 화면의 빛과 하늘
    $('diffRow').addEventListener('click', e => { const b = e.target.closest('[data-diff]'); if (!b) return; S.difficulty = +b.dataset.diff; Store.save(); this.renderHome(); });
    $('woMore').addEventListener('click', () => { this.allWo = !this.allWo; this.renderHome(); if (!this.allWo) $('woCats').scrollIntoView({ block: 'nearest' }); }); $('rtMore').addEventListener('click', () => { this.allRt = !this.allRt; this.renderHome(); });
    $('cardSet').addEventListener('change', () => this.renderHome());
    if (!Store.d.totals.rides) $('cardRider').open = true;      // 처음에는 체중·FTP 를 넣게 펼쳐 둔다
    $('workouts').addEventListener('click', e => {
      const del = e.target.closest('[data-wdel]');      // 내 워크아웃 지우기
      if (del) { e.stopPropagation(); const w = WORKOUTS.find(x => x.id === del.dataset.wdel); if (w && confirm('「' + w.name + '」 워크아웃을 지울까요?')) { MyWo.remove(w.id); this.renderHome(); } return; }
      const b = e.target.closest('[data-wo]'); if (!b) return; S.workout = b.dataset.wo; Store.save(); this.renderHome();
    });
    // 내 워크아웃 만들기: 적는 대로 아래에 막대와 전체 시간을 보여 준다
    const woBars = st => st.map(s => '<i style="flex:' + s[0] + ';height:' + clamp(s[1] * 70, 18, 100) + '%;background:' + ZONES[zoneOf(s[1] * 100, 100)].c + '"></i>').join('');
    const woPreview = () => { const r = MyWo.parse($('myWoText').value, S.ftp), info = $('myWoInfo'); $('myWoBars').innerHTML = r.err ? '' : woBars(r.steps); info.textContent = r.err ? ($('myWoText').value.trim() ? r.err : '') : r.steps.length + '단계 · ' + fmtTime(r.total); info.className = 'gpx-msg' + (r.err ? ' bad' : ' ok'); return r; };
    $('btnMyWo').addEventListener('click', () => { $('myWoEdit').classList.toggle('hidden'); if (!$('myWoEdit').classList.contains('hidden')) { woPreview(); $('myWoText').focus(); } });
    $('myWoText').addEventListener('input', woPreview);
    $('woFile').addEventListener('change', async e => {      // 워크아웃 파일(.zwo·.erg·.mrc) → 내 워크아웃
      const f = e.target.files && e.target.files[0], msg = $('myWoMsg'); if (!f) return;
      let r; try { r = f.size > 2e6 ? { err: '파일이 너무 커요.' } : MyWo.fromFile(await f.text(), f.name); } catch (er) { r = { err: '워크아웃 파일을 읽지 못했어요.' }; }
      try { e.target.value = ''; } catch (er) { }
      if (r.err) { msg.textContent = r.err; msg.className = 'gpx-msg bad'; return; }
      this.renderHome(); msg.textContent = '「' + r.def.name + '」 워크아웃을 가져왔어요 (' + r.def.steps.length + '단계 · ' + fmtTime(r.total) + '). 목표 파워만 따라 하면 돼요.'; msg.className = 'gpx-msg ok';
    });
    $('myWoCancel').addEventListener('click', () => $('myWoEdit').classList.add('hidden'));
    $('myWoSave').addEventListener('click', () => {
      const r = MyWo.add($('myWoName').value, $('myWoText').value), msg = $('myWoMsg');
      if (r.err) { const info = $('myWoInfo'); info.textContent = r.err; info.className = 'gpx-msg bad'; return; }
      $('myWoName').value = ''; $('myWoText').value = ''; $('myWoEdit').classList.add('hidden'); msg.textContent = '「' + r.def.name + '」 워크아웃을 만들었어요 (' + fmtTime(r.total) + ').'; msg.className = 'gpx-msg ok'; this.renderHome();
    });
    $('planRow').addEventListener('click', e => { const b = e.target.closest('[data-plan]'); if (!b) return; S.plan = b.dataset.plan; S.planStart = S.plan ? weekStart() : 0; Store.save(); this.renderHome(); });
    $('planDays').addEventListener('click', e => { const b = e.target.closest('[data-days]'); if (!b) return; S.planDays = +b.dataset.days; Store.save(); this.renderHome(); });
    $('planList').addEventListener('click', e => {      // 계획의 훈련을 누르면 그 훈련으로 맞춰 준다
      const b = e.target.closest('[data-pi]'), st = planStatus(Store.d); if (!b || !st) return; const x = st.items[+b.dataset.pi].x;
      if (x.wo) { S.mode = 'workout'; S.workout = x.wo; } else { S.mode = 'free'; S.route = x.route; }
      Store.save(); this.renderHome(); $('startMsg').textContent = ''; this.heroShow();
    });
    $('jerseys').addEventListener('click', e => { const b = e.target.closest('[data-j]'); if (!b || b.disabled) return; S.jersey = +b.dataset.j; Store.save(); this.renderHome(); });
    $('kits').addEventListener('click', e => { const b = e.target.closest('[data-k]'); if (!b || b.disabled) return; S.kit = +b.dataset.k; Store.save(); this.renderKit(); });
    for (const [id, key] of [['helmets', 'helmet'], ['bikes', 'bikeC']]) $(id).addEventListener('click', e => { const b = e.target.closest('[data-i]'); if (!b) return; S[key] = +b.dataset.i; Store.save(); this.renderKit(); });
    $('inNick').addEventListener('input', () => { S.nick = $('inNick').value.trim().slice(0, 8); Store.save(); clearTimeout(this.nickT); this.nickT = setTimeout(() => this.renderKit(), 250); });
    $('cardKit').addEventListener('toggle', () => { if ($('cardKit').open) this.kitOpen(); else KitView.close(); });
    // 주행 중 버튼
    $('btnMenu').addEventListener('click', () => { this.gfxLabel(); Game.pause(true); });
    $('btnResume').addEventListener('click', () => { this.setTrap(); Game.pause(false); });
    $('btnEnd').addEventListener('click', () => { $('pause').classList.add('hidden'); Game.finish(false); });
    $('btnSound').addEventListener('click', () => { S.sound = !S.sound; Store.save(); $('btnSound').textContent = '소리 ' + (S.sound ? '켜짐' : '꺼짐'); if (!S.sound) Voice.stop(); });
    $('btnFull').addEventListener('click', () => this.fullscreen());
    $('btnReconHr').addEventListener('click', () => { if (Sensors.bleOk && !Sensors.hConn) Sensors.connectHR(); });
    $('btnRecon').addEventListener('click', () => { if (Sensors.bleOk && !Sensors.pConn) Sensors.connectPower(); });
    const setSim = v => { Sensors.simTarget = clamp(v, 0, 800); Sensors.simAuto = false; $('simRange').value = Sensors.simTarget; $('simVal').textContent = Math.round(Sensors.simTarget); };
    $('simRange').addEventListener('input', e => setSim(+e.target.value));
    $('simDn').addEventListener('click', () => setSim(Sensors.simTarget - 25)); $('simUp').addEventListener('click', () => setSim(Sensors.simTarget + 25));
    window.addEventListener('keydown', e => { if ($('ride').classList.contains('hidden') || Sensors.src !== 'sim') return; if (e.key === 'ArrowUp') setSim(Sensors.simTarget + 10); if (e.key === 'ArrowDown') setSim(Sensors.simTarget - 10); });
    window.addEventListener('resize', () => { if (!$('ride').classList.contains('hidden')) { R.resize(); if (Game.ride) Profile.build(Game.ride.rt); } else { clearTimeout(this.rsT); this.rsT = setTimeout(() => { if (!$('summary').classList.contains('hidden')) { if (this.lastRes) { this.drawAnalysis(this.lastRes); Train.drawCurve(this.lastRes); } } else Train.drawFit(); }, 200); } });      // 화면을 돌리면 그래프도 새 크기로 다시 그린다
    document.addEventListener('visibilitychange', () => { if (document.visibilityState !== 'visible') return; Sensors.rewatch(); if (Game.running) this.keepAwake(true); });      // 화면이 가려지면 잠금이 풀리므로 돌아왔을 때 다시 건다
    $('sumBody').addEventListener('click', e => {
      const b = e.target.closest('[data-act]'); if (!b) return;
      if (b.dataset.act === 'home') this.goHome();
      if (b.dataset.act === 'redo') { const q = this.lastRes; S.mode = q.mode; if (ROUTES[q.route]) S.route = q.route; if (q.mode === 'race') S.laps = q.laps || 1; if (WORKOUTS.some(w => w.id === q.woId)) { S.workout = q.woId; this.woCat = ''; } Store.save(); Log.from = null; this.goHome(); }      // 지난 라이드와 같은 모드·코스를 골라 둔다
      if (b.dataset.act === 'del' && confirm('이 라이드를 지울까요?\n기록 목록과 누적 거리·훈련 부하·최고 파워에서 빠져요. 레벨·업적·구간 기록은 그대로예요. 되돌릴 수 없어요.')) Log.remove(this.lastRes.date).then(() => this.goHome());
      if (b.dataset.act === 'again') { if (this.lastRes && this.lastRes.tour && Tour.cur() && Tour.next() >= 0) Tour.pending = true; this.startRide(); if ($('ride').classList.contains('hidden') && !this.prep) Tour.pending = false; }
      if (b.dataset.act === 'tcx') this.exportTcx();
      if (b.dataset.act === 'card') this.saveCard(b);
      if (b.dataset.act === 'diag') First.copy(m => { b.textContent = m; b.disabled = true; });
      if (b.dataset.act === 'ftp') { this.setFtp(+b.dataset.v); b.textContent = 'FTP ' + S.ftp + ' W로 저장됨'; b.disabled = true; }
    });
    setInterval(() => this.renderLive(), 500);
    this.renderHome(); this.renderSensors(); this.show('home');
  },

  // FTP 를 정한다. 0 이면 모르는 것으로 보고 평지 평균 속도로 어림한다
  // 결과 화면에서 홈으로. 지난 라이드를 보던 중이면 목록의 그 자리로
  goHome() { const f = Log.from; Log.from = null; this.renderHome(); this.show('home'); this.renderLive(); if (f) Log.restore(f); },
  setFtp(v) { const S = Store.d.settings; S.ftpSet = v > 0; S.ftp = v > 0 ? v : estFtp(S); S.ftpQ = 1; $('inFtp').value = S.ftp; Store.save(); this.renderHome(); },
  // 파워미터 값을 읽는 방법(두 배·왼발 비율)을 바꾼다. 지금까지의 최고 파워는 새 배율로 고쳐 앞으로의 기록과 견줄 수 있게 하고, FTP 는 이 파워미터로 쟀는지 알 수 없으므로 물어본다(ftpQ)
  setMeter(o) {
    const D = Store.d, S = D.settings, k0 = Sensors.k(); Object.assign(S, o); const q = Sensors.k() / k0;
    if (Math.abs(q - 1) > 0.001) { for (const d in D.best) D.best[d] = Math.round(D.best[d] * q); if (S.ftpSet) S.ftpQ = +((S.ftpQ || 1) * q).toFixed(4); }
    Store.save(); this.renderHome(); this.renderLive();
  },
  renderMeter() {
    const S = Store.d.settings, p = S.legL || 50, q = S.ftpSet ? S.ftpQ || 1 : 1, off = Math.abs(q - 1) > 0.02; $('optDouble').checked = !!S.double; $('inLeg').value = p; $('legInfo').className = 'gpx-msg';
    $('legInfo').textContent = p === 50 ? '두 발의 힘이 같으면 50%. 차이가 크면 전체 파워가 틀리게 나오니 재서 맞추세요.' : '전체 파워 = 왼발 × ' + (100 / p).toFixed(2) + ' (왼발×2보다 ' + Math.abs(Math.round((50 / p - 1) * 100)) + '% ' + (p < 50 ? '높게' : '낮게') + ')';
    $('ftpFix').classList.toggle('hidden', !off); if (off) { const v = clamp(Math.round(S.ftp * q), 40, 500); $('ftpFixTxt').textContent = 'FTP ' + S.ftp + ' W를 이 파워미터로 쟀다면, 새 비율로는 ' + v + ' W예요.'; $('btnFtpFix').textContent = 'FTP도 ' + v + ' W로'; }
  },

  // 홈 화면: 파워미터에서 지금 들어오는 값 (가민 숫자와 비교해 연결·두 배 설정을 확인하는 용도)
  renderLive() {
    First.live(); const el = $('sensorLive'), on = Sensors.pConn && Sensors.src === 'ble' && !$('home').classList.contains('hidden');
    el.classList.toggle('hidden', !on); if (!on) return;
    if (!Sensors.pkts) { el.innerHTML = '연결은 됐는데 아직 데이터가 안 왔어요. 페달을 돌려 보세요.'; return; }
    const stale = Date.now() - Sensors.tData > 3000, dbl = Store.d.settings.double, leg = Store.d.settings.legL || 50, one = Sensors.raw * (dbl ? 1 : 0.5);      // one: 왼발이 낸 파워
    el.innerHTML = '지금 받는 값 <b>' + Math.round(Sensors.power()) + '</b> W · <b>' + Math.round(Sensors.cadence()) + '</b> rpm'
      + '<small>' + (stale ? '3초 넘게 새 데이터가 없어요. 페달을 돌려 보세요.' : leg !== 50 ? '왼발 ' + Math.round(one) + ' W가 전체의 ' + leg + '%라고 보고 계산한 값이에요. 가민에는 왼발×2인 ' + Math.round(one * 2) + ' W쯤으로 떠야 맞아요.' : (dbl ? '×2 적용 중 (파워미터가 보낸 값 ' + Math.round(Sensors.raw) + ' W). ' : '') + '가민 530의 파워 숫자와 비슷한지 비교해 보세요.') + '</small>';
  },

  // 화면 꺼짐 방지. 라이드를 시작할 때 걸고, 결과 화면에서 푼다. 요청이 늦게 끝났는데 그사이 라이드가 끝났으면 바로 푼다
  gfxLabel() { $('btnGfx').textContent = '화면: ' + (R.vid ? '실사 영상' : R.t3 ? '고급 3D' : R.g3 ? '가벼운 3D' : R.no3d ? '2D (이 기기는 3D를 쓸 수 없어요)' : '2D');
    $('btnCam').classList.toggle('hidden', !R.t3); $('btnCamQ').classList.toggle('hidden', !R.t3); if (R.t3) $('btnCam').textContent = '카메라: ' + (T3_CAMS[Store.d.settings.cam | 0] || T3_CAMS[0]).name; },      // 시점 바꾸기는 고급 3D 에서만
  nextCam() { if (!R.t3) return; Game.iniEnd(Game.ride); const S = Store.d.settings; S.cam = T3_CAMNEXT[S.cam | 0] | 0; T3.camMode = S.cam; Store.save(); this.gfxLabel(); if (Game.ride && !Game.ride.paused) { Game.toastQ.length = 0; Game.toast('카메라: ' + T3_CAMS[S.cam].name); } },

  async keepAwake(on) {
    this.wakeWant = on;
    try {
      if (on) { if ('wakeLock' in navigator && !this.wake && !this.wakeBusy) { this.wakeBusy = true; let w = null; try { w = await navigator.wakeLock.request('screen'); } finally { this.wakeBusy = false; } if (!this.wakeWant) { await w.release(); return; } this.wake = w; w.addEventListener('release', () => { if (this.wake === w) this.wake = null; }); } }
      else if (this.wake) { const w = this.wake; this.wake = null; await w.release(); }
    } catch (e) { }
  },
  fullscreen() { try { const el = document.documentElement; if (!document.fullscreenElement && el.requestFullscreen) el.requestFullscreen().then(() => { try { screen.orientation.lock('landscape').catch(() => { }); } catch (e) { } }).catch(() => { }); else if (document.exitFullscreen) document.exitFullscreen(); } catch (e) { } },

  // 태블릿·폰의 브라우저에서 출발하면 주소창이 화면을 차지하지 않게 전체 화면으로 (앱으로 설치해 열었으면 이미 전체 화면이다)
  canFull() { const m = q => matchMedia(q).matches; return !!document.documentElement.requestFullscreen && m('(pointer: coarse)') && !(document.fullscreenElement == null && (m('(display-mode: fullscreen)') || m('(display-mode: standalone)'))); },
  autoFull() { if (Store.d.settings.fs === false || document.fullscreenElement || !this.canFull()) return; try { document.documentElement.requestFullscreen({ navigationUI: 'hide' }).then(() => this.hold()).catch(() => { }); } catch (e) { } },
  // 달리는 동안 화면 방향을 지금대로 붙잡아 둔다: 거치대가 흔들리거나 태블릿이 눕혀져 있어도 화면이 홱 돌아가지 않게. 일시정지하거나 끝나면 풀린다(전체 화면이나 설치한 앱에서만 되고, 안 되는 기기에서는 그냥 넘어간다)
  hold() { try { const o = screen.orientation, r = Game.ride; if (!o || !o.lock) return; if (Game.running && r && !r.done && !r.paused) o.lock(o.type).catch(() => { }); else o.unlock(); } catch (e) { } },

  setTrap() { if (this.trap) return; try { history.scrollRestoration = 'manual'; history.pushState({ ride: 1 }, ''); this.trap = true; } catch (e) { } },      // 뒤로 가기를 한 번 받아 낼 자리. 스크롤 자리는 우리가 맞춘다(크롬에 맡기면 이 자리를 만들 때의 스크롤로 되돌려 놓는다)

  // 출발 준비 덮개: 켜 두면 Game.frame 이 화면이 고르게 나오기 시작할 때 끈다(혹시 못 끄면 20초 뒤에 저절로)
  // 사진 자료를 받는 동안의 진행률(덮개를 걷는 시각도 미룬다)
  prog(n, all) { $('prepMsg').textContent = n < all ? '그림 받는 중 ' + Math.round(n / all * 100) + '%' : '거의 다 됐어요'; clearTimeout(UI.covT); UI.covT = setTimeout(() => $('prep').classList.add('hidden'), 30000); },
  cover(on, name, id) { const c = $('prep'), rt = id && ROUTES[id]; clearTimeout(this.covT); if (on) $('prepMsg').textContent = '처음 한 번은 조금 더 걸려요'; c.classList.toggle('hidden', !on); if (on) { c.style.backgroundImage = rt ? 'linear-gradient(rgba(9,13,20,.2),rgba(9,13,20,.06) 40%,rgba(9,13,20,.62) 72%,rgba(9,13,20,.94)),' + this.shotCss(rt.def) : ''; $('prepName').textContent = name || ''; this.covT = setTimeout(() => c.classList.add('hidden'), 20000); } },

  // now: 덮개를 띄운 뒤 다시 부를 때. 준비하는 사이 또 누른 것은 무시한다(두 번 출발하지 않게)
  startRide(now) {
    if ((this.prep && !now) || (Game.running && !$('ride').classList.contains('hidden'))) return;      // 준비하는 사이나 이미 달리는 중에 늦게 들어온 누름
    if (!Sensors.ready()) { $('startMsg').textContent = '먼저 파워미터를 연결하거나 시뮬레이션을 켜 주세요.'; $('cardSensor').scrollIntoView({ behavior: 'smooth' }); return; }
    $('startMsg').textContent = ''; if (!now) this.autoFull();
    const rt0 = !Tour.pending && ROUTES[Store.d.settings.route];
    const vw = Vid.want(), dfP = rt0 ? rt0.def : (ROUTES[((Tour.def(Tour.cur()) || {}).stages || [])[Tour.next()]?.route] || {}).def;
    if (!this.prep && ((rt0 && rt0.len > 30000) || vw || (Store.d.settings.gfx !== '2d' && (!this.warmed || (dfP && !T3Photo.full(dfP)))))) {      // 앱을 켜고 처음 출발할 때(그래픽 준비)와 아주 긴 내 코스는 몇 초 걸린다 → 먼저 알리고 다음 화면에서 시작한다
      this.prep = true; const st = rt0 ? null : (Tour.def(Tour.cur()).stages || [])[Tour.next()]; this.cover(true, rt0 ? rt0.def.name : '스테이지 투어', rt0 ? rt0.def.id : st && st.route);
      const go = () => { try { this.startRide(true); this.warmed = true; } catch (e) { this.cover(false); throw e; } finally { this.prep = false; if ($('ride').classList.contains('hidden')) Tour.pending = false; } }; setTimeout(() => (Vid.want() && dfP ? Vid.ready(dfP) : Promise.resolve(false)).then(v => v || T3Photo.ready(Store.d.settings.gfx === '2d' || Store.d.settings.gfx === 'lite' ? null : dfP, 0, this.prog)).then(go), 80); return;      // 하늘·땅 사진을 다 받은 뒤에
    }
    $('btnSound').textContent = '소리 ' + (Store.d.settings.sound ? '켜짐' : '꺼짐'); this.gfxLabel();
    this.show('ride'); $('pause').classList.add('hidden');
    this.keepAwake(true); this.setTrap(); Sound.soft();
    if (navigator.storage && navigator.storage.persist) navigator.storage.persist().catch(() => { });      // 저장 공간이 모자랄 때 브라우저가 기록을 지우지 않게 부탁한다
    const left = Game.saved(), old = left && Game.bank();      // 중단된 라이드가 남아 있으면 덮어쓰기 전에 기록으로 저장한다
    Game.start(); this.hold(); Batt.start(); if (old && old.saved) Game.toast('중단됐던 라이드(' + old.routeName + ' ' + fmtTime(old.time) + ')는 기록으로 저장했어요'); this.gfxLabel();      // (어떤 화면으로 켜졌는지는 시작한 뒤에야 안다 → 카메라 버튼 보이기)
  },

  renderSensors() {
    const e = $('envMsg'); e.textContent = Sensors.bleMsg; e.classList.toggle('hidden', !Sensors.bleMsg);
    $('btnPower').disabled = !Sensors.bleOk; $('btnHr').disabled = !Sensors.bleOk;
    $('btnPower').textContent = Sensors.pConn ? '파워미터 연결 끊기' : '파워미터 연결';
    $('btnHr').textContent = Sensors.hConn ? '심박계 연결 끊기' : '심박계 연결 (선택)';
    $('btnSim').textContent = Sensors.src === 'sim' ? '시뮬레이션 끄기' : '시뮬레이션으로 타보기';
    let st = '';
    if (Sensors.pConn) st += '<span class="ok">● ' + esc(Sensors.pName) + ' 연결됨' + (Sensors.pBatt != null ? ' · 배터리 ' + Sensors.pBatt + '%' : '') + '</span>' + (Sensors.pBatt != null && Sensors.pBatt <= 15 ? '<span class="warn">● 페달 배터리가 얼마 남지 않았어요. 오래 타기 전에 충전해 주세요</span>' : '');
    else if (Sensors.retrying) st += '<span class="warn">● 파워미터 다시 연결 중…</span>';
    else if (Sensors.wait.p) st += '<span class="dim">○ 지난번에 쓴 ' + esc(Sensors.wait.p.dev.name || '파워미터') + ' 를 기다리고 있어요. 페달을 돌리면 저절로 연결돼요</span>';
    if (Sensors.hConn) st += '<span class="ok">● ' + esc(Sensors.hName) + ' 연결됨</span>'; else if (Sensors.wait.h) st += '<span class="dim">○ 지난번에 쓴 심박계(' + esc(Sensors.wait.h.dev.name || '이름 없음') + ')도 켜면 저절로 연결돼요</span>';
    if (Sensors.src === 'sim') st += '<span class="warn">● 시뮬레이션 — 실제 페달 값이 아니라 화면의 슬라이더로 파워를 넣어요</span>';
    if (Sensors.err && !Sensors.pConn) st += '<span class="bad">● ' + esc(Sensors.err) + '</span>';
    if (!st) st = '<span class="dim">' + (Sensors.none ? '목록에 파워미터가 안 나왔다면 페달을 천천히 계속 돌리면서 다시 연결해 보세요. Favero 앱이 열려 있으면 닫아 주세요.' : '연결된 센서가 없어요. 페달을 몇 바퀴 돌려 깨운 뒤 연결해 주세요.') + '</span>';
    $('sensorState').innerHTML = st;
    const zr = Sensors.pConn && Sensors.src === 'ble', zu = Sensors.zero.st; $('zeroRow').classList.toggle('hidden', !zr); $('btnZero').disabled = zu === 'run'; $('btnZero').textContent = zu === 'run' ? '맞추는 중…' : '영점 조정'; $('zeroInfo').textContent = Sensors.zeroTxt(); $('zeroInfo').classList.toggle('bad', zu === 'no'); $('zeroInfo').classList.toggle('ok', zu === 'ok');
    $('sensorLog').textContent = Sensors.logs.slice(-8).join('\n');
    $('simCtl').classList.toggle('hidden', Sensors.src !== 'sim');
    this.renderLive(); First.render();
  },

  miniProfile(rt, line) {      // line: 능선만 또렷하게 긋는다(대문)
    const W = 200, H = 46, span = Math.max(14, rt.maxE - rt.minE); let d = '';
    for (let i = 0; i <= 100; i++) { const z = Math.min(rt.len - 0.01, i / 100 * rt.len); d += ' L' + (i * 2) + ',' + (H - 4 - (elevAt(rt, z) - rt.minE) / span * (H - 10)).toFixed(1); }
    return '<svg viewBox="0 0 ' + W + ' ' + H + '" preserveAspectRatio="none" aria-hidden="true"><path d="M0,' + H + d + ' L' + W + ',' + H + ' Z"/>' + (line ? '<path class="ln" d="M' + d.slice(2) + '"/>' : '') + '</svg>';
  },

  // 고른 코스의 사진 자료를 한가할 때 미리 받아 둔다: 출발을 누르고 기다리는 시간이 줄어든다
  warmSoon() { clearTimeout(this.wmT); const S = Store.d.settings; if (S.gfx === '2d' || S.gfx === 'lite' || S.t3lv >= 4) return; this.wmT = setTimeout(() => { const r = ROUTES[Store.d.settings.route]; if (!Game.running && !this.prep) T3Photo.warm(r && r.def); }, 1500); },
  renderHome() {
    this.warmSoon();
    const D = Store.d, S = D.settings, lv = levelFor(D.xp), a = xpForLevel(lv), b = xpForLevel(lv + 1);
    $('lvNum').textContent = 'Lv.' + lv; $('xpFill').style.width = ((D.xp - a) / (b - a) * 100) + '%'; $('xpTxt').textContent = Math.round(D.xp - a) + ' / ' + (b - a) + ' XP';
    $('streak').textContent = D.streak > 1 && (D.lastDay === dayStr() || D.lastDay === dayStr(new Date(Date.now() - 864e5))) ? '🔥 ' + D.streak + '일 연속' : ''; $('streak').classList.toggle('hidden', !$('streak').textContent);
    { const t = Tour.cur(), d = Tour.def(t); $('tourTxt').textContent = t ? d.name + ' · ' + t.st.length + ' / ' + d.stages.length : ''; $('tourBox').innerHTML = Tour.homeHtml(); }      // 스테이지 투어
    { const st = chalStatus(D), f = v => v >= 100 ? Math.round(v) : +v.toFixed(1);      // 이번 주 챌린지
      $('chalBox').innerHTML = '<small>이번 주 챌린지 · 하나에 +150 XP</small>' + st.list.map(x => '<div class="chal-row' + (x.done ? ' done' : '') + '"><span>' + x.c.icon + '</span><span>' + x.c.text + '</span><em>' + (x.done ? '완료 ✓' : f(x.v) + ' / ' + x.c.goal + ' ' + x.c.unit) + '</em><div class="bar"><i style="width:' + Math.round(x.v / x.c.goal * 100) + '%"></i></div></div>').join(''); }
    const ms = todayMission(), mDone = D.missionDay === dayStr();
    $('mission').innerHTML = '<span>' + (mDone ? '✅' : '🎯') + '</span><div><small>오늘의 미션 · +100 XP</small><b>' + ms.text + '</b></div>' + (mDone ? '<em>완료</em>' : ''); $('mission').classList.toggle('done', mDone);
    { const lv = Game.saved(), c = $('cardLive'); c.classList.toggle('hidden', !lv);      // 중단된 라이드
      if (lv) c.innerHTML = '<h2>중단된 라이드가 있어요</h2><p><b>' + esc(lv.rtName || '') + '</b> · ' + fmtTime(lv.t) + ' · ' + (lv.dist / 1000).toFixed(1) + ' km' + (lv.sim ? ' · 시뮬레이션' : '') + ' <small class="dim">(' + (m => m < 60 ? m + '분' : m < 2880 ? Math.round(m / 60) + '시간' : Math.round(m / 1440) + '일')(Math.max(1, Math.round((Date.now() - lv.at) / 60000))) + ' 전)</small></p><div class="row">' + (lv.fresh ? '<button class="btn" data-live="go">이어 타기</button>' : '') + '<button class="btn' + (lv.fresh ? ' ghost' : '') + '" data-live="save">여기까지 기록으로 저장</button><button class="btn ghost danger" data-live="drop">버리기</button></div><small id="liveMsg" class="gpx-msg"></small>'; }
    { const rc = Train.today(D), on = rc.pick.mode === S.mode && (rc.pick.wo ? S.workout === rc.pick.wo : S.route === rc.pick.route); this.rec = rc;      // 오늘의 추천
      $('todayRec').innerHTML = '<span>' + rc.icon + '</span><div><small>오늘의 추천</small><b>' + esc(rc.text) + '</b><small>' + esc(rc.why) + '</small></div>' + (on ? '<em>골랐어요</em>' : '<button type="button" data-rec="1">이걸로</button>'); }
    // 주간 훈련 계획
    First.render();
    const ps = planStatus(D);
    $('planRow').innerHTML = '<span>목표</span>' + [{ id: '', name: '없음' }].concat(PLANS).map(p => '<button data-plan="' + p.id + '"' + ((S.plan || '') === p.id ? ' class="on"' : '') + '>' + p.name + '</button>').join('');
    $('planDays').classList.toggle('hidden', !ps); for (const el of $('planDays').querySelectorAll('[data-days]')) el.classList.toggle('on', +el.dataset.days === (S.planDays || 3));
    $('planTxt').textContent = ps ? ps.done + ' / ' + ps.items.length + ' 완료 · ' + ps.week + '주째' + (ps.rest ? ' (회복 주)' : '') : '';
    $('planDesc').textContent = ps ? ps.plan.desc + '. 요일은 자유예요. 훈련을 누르면 위의 「오늘의 라이드」가 그 훈련으로 맞춰져요.' + (ps.rest ? ' 4주마다 한 주는 가볍게 쉬어 가요.' : '') : '목표를 고르면 이번 주에 할 훈련을 정해 드려요.';
    const nx = ps ? ps.items.findIndex(i => !i.done) : -1;
    $('planList').innerHTML = ps ? ps.items.map((it, i) => '<button class="plan-item' + (it.done ? ' done' : i === nx ? ' next' : '') + '" data-pi="' + i + '"><span class="ck">' + (it.done ? '✓' : '') + '</span><b>' + esc(it.label) + '</b><em>' + (it.done ? '완료' : i === nx ? '다음 훈련' : '') + '</em></button>').join('') : '';
    for (const el of $('modeTabs').children) el.classList.toggle('on', el.dataset.mode === S.mode);
    $('modeDesc').textContent = { race: '실력이 비슷한 선수 8명과 결승선까지 경쟁해요. 이전 최고 기록은 고스트로 함께 달려요.', free: '시간·거리 제한 없이 마음껏. 동행 라이더 3명이 곁에서 같이 달리고, 구간 기록도 측정돼요.', workout: '화면이 알려 주는 목표 파워를 따라가는 구조화 훈련이에요.' }[S.mode];
    const few = S.mode === 'workout' && !this.allRt; let rtList = ROUTE_DEFS;
    if (few) { rtList = ROUTE_DEFS.slice(0, 4); if (!rtList.some(d => d.id === S.route)) rtList[3] = ROUTE_DEFS.find(d => d.id === S.route) || rtList[3]; }
    $('rtMore').textContent = few ? '코스 ' + (ROUTE_DEFS.length - 4) + '개 더 보기' : '접기'; $('rtMore').classList.toggle('hidden', S.mode !== 'workout');
    $('routes').innerHTML = rtList.map(d => {
      const rt = ROUTES[d.id], gh = D.ghosts[d.id + ':' + S.laps + easeTag(S.ease)];
      return '<button class="route' + (S.route === d.id ? ' on' : '') + ' th-' + d.theme + '" data-route="' + d.id + '"><div class="r-top"><b>' + esc(d.name) + '</b><span class="tag">' + d.tag + '</span></div><div class="r-shot" style="background-image:' + (Vid.want() ? 'url(' + Vid.shot(d, '-s') + '),' : '') + 'url(thumbs/' + this.shotId(d) + '.jpg),var(--g)"><i title="내 평소 파워로 한 바퀴 도는 데 걸리는 시간(어림)">' + Pack.etaTxt(Pack.eta(rt, 1)) + '</i>' + this.miniProfile(rt) + '</div>' +      // 코스 사진(못 받으면 풍경 색 바탕) 위에 고도 그림
        '<div class="r-num">' + (rt.len / 1000).toFixed(1) + ' km · ↑' + Math.round(rt.gain) + ' m</div><div class="r-desc">' + esc(d.desc) + '</div>' +
        '<div class="r-pr">' + (S.mode === 'race' ? (gh ? '최고 기록 ' + fmtTime(gh.time) : '아직 기록 없음') : (D.routesDone[d.id] ? '완주함 ✓' : '')) + '</div>' + (d.custom ? '<span class="r-del" data-del="' + d.id + '" role="button" aria-label="코스 지우기">지우기</span>' : '') + '</button>';
    }).join('');
    $('lapRow').classList.toggle('hidden', S.mode !== 'race'); $('diffRow').classList.toggle('hidden', S.mode !== 'race'); $('workouts').classList.toggle('hidden', S.mode !== 'workout'); $('myWoRow').classList.toggle('hidden', S.mode !== 'workout'); if (S.mode !== 'workout') $('myWoEdit').classList.add('hidden'); $('coachRow').classList.toggle('hidden', S.mode === 'workout');
    for (const el of $('lapRow').querySelectorAll('[data-laps]')) el.classList.toggle('on', +el.dataset.laps === S.laps);
    for (const el of $('diffRow').querySelectorAll('[data-diff]')) el.classList.toggle('on', +el.dataset.diff === S.difficulty);
    { const p = Pack.base(D, Sensors.src === 'sim'); $('diffTxt').textContent = '평소 파워 ' + Math.round(p.w) + ' W에 맞춰요 (' + (p.n ? '최근 라이드 ' + p.n + '번' : S.ftpSet ? 'FTP의 75%' : '평지 시속 ' + S.flat + ' km') + ' 기준). 달리는 동안에도 내 힘에 맞춰 조금씩 달라져요.'; }
    for (const el of $('easeRow').querySelectorAll('[data-ease]')) el.classList.toggle('on', +el.dataset.ease === S.ease); $('easeRow').classList.toggle('hidden', S.mode === 'workout');
    $('easeTxt').textContent = S.ease >= 100 ? '실제 자전거처럼 오르막에서 느려져요.' : '오르막에서 느려지는 정도를 실제의 ' + S.ease + '%로 줄여요. 다른 선수에게도 똑같이 적용되고, 기록은 따로 남아요.';
    for (const el of $('gqRow').querySelectorAll('[data-gq]')) el.classList.toggle('on', el.dataset.gq === (S.gq || '')); $('gqRow').classList.toggle('hidden', S.gfx === '2d' || S.gfx === 'lite');
    for (const el of $('todRow').querySelectorAll('[data-tod]')) el.classList.toggle('on', el.dataset.tod === (S.tod || '')); $('todRow').classList.toggle('hidden', S.gfx === '2d' || S.gfx === 'lite' || Vid.want());
    { const w = Vid.want(), rv = ROUTES[S.route]; $('viewRow').classList.toggle('hidden', !Vid.can()); for (const el of $('viewRow').querySelectorAll('[data-view]')) el.classList.toggle('on', (el.dataset.view === 'video') === w);      // 화면 고르기: 실사 영상 · 3D 게임
      $('viewMsg').textContent = w ? '실제 도로에서 찍은 영상이 내 속도에 맞춰 흘러가요: ' + Vid.forRoute(rv ? rv.def : {}).map(k => VID.clips[k].name.replace(/ \d$/, '')).filter((x, i, a) => a.indexOf(x) === i).join(' → ') : '컴퓨터가 그린 코스를 다른 선수들과 함께 달려요.'; }
    { if (!this.woCat || (this.woCat !== 'all' && !WORKOUTS.some(w => w.cat === this.woCat))) this.woCat = 'all';      // 워크아웃 분류 탭
      $('woCats').innerHTML = WO_CATS.filter(c => c[0] === 'all' || WORKOUTS.some(w => w.cat === c[0])).map(c => '<button type="button" data-wcat="' + c[0] + '"' + (this.woCat === c[0] ? ' class="on"' : '') + '>' + c[1] + (c[0] === 'all' ? ' ' + WORKOUTS.length : '') + '</button>').join(''); $('woCats').classList.toggle('hidden', S.mode !== 'workout'); }
    // 워크아웃은 6개만(고른 것은 늘 보이게) 펼치고 나머지는 「더 보기」로. 코스는 워크아웃 모드에서만 4개로 줄인다
    const pickN = (list, n, on) => { if (list.length <= n + 1) return list; const a = list.slice(0, n), k = list.findIndex(on); if (k >= n) a[n - 1] = list[k]; return a; };
    const woAll = WORKOUTS.filter(w => this.woCat === 'all' || w.cat === this.woCat), woList = this.allWo ? woAll : pickN(woAll, 6, w => w.id === S.workout);
    $('woMore').textContent = this.allWo ? '접기' : '워크아웃 ' + (woAll.length - woList.length) + '개 더 보기'; $('woMore').classList.toggle('hidden', S.mode !== 'workout' || (woAll.length <= 7));
    $('workouts').innerHTML = woList.map(w => {
      const tot = w.steps.reduce((x, y) => x + y[0], 0);
      const bars = w.steps.map(s => '<i style="flex:' + s[0] + ';height:' + clamp(s[1] * 70, 18, 100) + '%;background:' + ZONES[zoneOf(s[1] * 100, 100)].c + '"></i>').join('');
      return '<button class="wo-card' + (S.workout === w.id ? ' on' : '') + '" data-wo="' + w.id + '"><b>' + esc(w.name) + '</b><div class="wo-bars">' + bars + '</div><small>' + w.desc + '</small>' + (w.custom ? '<span class="r-del" data-wdel="' + w.id + '">지우기</span>' : '') + '</button>';
    }).join('');
    this.renderMeter();
    $('riderHint').textContent = S.ftpSet ? 'FTP는 1시간 버틸 수 있는 파워예요. 파워 존과 워크아웃의 목표가 여기에 맞춰져요. 칸을 비우면 평지 평균 속도로 어림한 값을 써요.' : 'FTP(1시간 버틸 수 있는 파워)는 평지 평균 속도로 어림한 값이에요. 파워 존과 워크아웃의 목표가 여기에 맞춰져요. 몸이 풀리면 워크아웃의 「램프 테스트」로 재 보세요.';
    $('riderSum').textContent = S.weight + ' kg · FTP ' + S.ftp + ' W' + (S.ftpSet ? '' : '(어림)') + (S.hrMax ? ' · 최대 심박 ' + S.hrMax : '');
    $('setSum').textContent = [S.gfx === '2d' ? '2D' : S.gfx === 'lite' ? '가벼운 3D' : '화질 ' + ({ best: '선명하게', smooth: '부드럽게', light: '가볍게' }[S.gq] || '자동'), S.voice === false ? '음성 끔' : '음성 켬', S.quest === false ? '퀘스트 끔' : '퀘스트 켬'].concat(S.eco ? '배터리 아끼기' : []).join(' · ');
    $('jerseys').innerHTML = JERSEYS.map((j, i) => '<button data-j="' + i + '" class="jersey' + (S.jersey === i ? ' on' : '') + '"' + (lv < j.lv ? ' disabled' : '') + ' title="' + j.name + '"><i style="background:' + j.c + '"></i><small>' + (lv < j.lv ? 'Lv.' + j.lv : j.name) + '</small></button>').join('');
    this.renderKit();
    this.renderHero(); const rt = ROUTES[S.route], est = S.mode === 'race' ? (rt.len * S.laps / 1000).toFixed(1) + ' km · ' + Pack.etaTxt(Pack.eta(rt, S.laps)) : S.mode === 'workout' ? (w => w.name + ' (전체 ' + Math.round(w.steps.reduce((a, s) => a + s[0], 0) / 60) + '분)')(WORKOUTS.find(w => w.id === S.workout) || WORKOUTS[0]) : '';
    $('btnStart').innerHTML = '라이드 시작 — ' + esc(rt.def.name) + (est ? ' <small>' + esc(est) + '</small>' : '');
    // 기록
    const now = new Date(), mon = new Date(now.getFullYear(), now.getMonth(), now.getDate() - ((now.getDay() + 6) % 7)).getTime();
    const wk = D.history.filter(h => h.date >= mon).reduce((x, h) => x + h.dist, 0) / 1000, pct = clamp(wk / S.weeklyGoal * 100, 0, 100);
    $('weekTxt').textContent = wk.toFixed(1) + ' / ' + S.weeklyGoal + ' km'; $('weekFill').style.width = pct + '%';
    $('totals').innerHTML = [['라이드', D.totals.rides + '회'], ['누적 거리', (D.totals.dist / 1000).toFixed(1) + ' km'], ['누적 상승', Math.round(D.totals.climb) + ' m'], ['누적 시간', fmtTime(D.totals.time)], ['에너지', Math.round(D.totals.kj) + ' kJ']].map(x => '<div><small>' + x[0] + '</small><b>' + x[1] + '</b></div>').join('');
    $('bests').innerHTML = PC_DURS.filter(d => D.best[d] || d === 5 || d === 60 || d === 300 || d === 1200).map(d => '<div><small>최고 ' + PC_LBL[d] + '</small><b>' + (D.best[d] ? D.best[d] + ' W' : '–') + '</b></div>').join('');      // 역대 최고 파워 (파워 커브)
    Train.renderFit();
    $('achs').innerHTML = ACHS.map(x => '<div class="ach' + (D.ach[x.id] ? ' got' : '') + '" title="' + x.desc + '"><span>' + x.icon + '</span><b>' + x.name + '</b><small>' + x.desc + '</small></div>').join('');
    $('achCount').textContent = Object.keys(D.ach).length + ' / ' + ACHS.length;
    $('history').innerHTML = Log.rows();
  },

  photoHtml(res) { return '<div class="sum-photo" id="sumPhoto"><img src="' + res.photo + '" alt="완주 사진"></div>'; },
  photo(res) { if (this.lastRes === res && !$('summary').classList.contains('hidden') && !$('sumPhoto')) $('sumBody').querySelector('.sum-head').insertAdjacentHTML('afterend', this.photoHtml(res)); },      // 결과를 먼저 열었으면 뒤늦게 끼워 넣는다

  // 결과 사진: 이번 라이드를 한 장으로 (1200×1200 PNG, 완주 사진 im 이 있으면 위에 얹어 1200×1670). 제목·숫자 6개·파워(존 색)와 고도 그래프
  drawCard(res, im) {
    const W = 1200, o = im ? 470 : 0, c = document.createElement('canvas'); c.width = W; c.height = W + o; const x = c.getContext('2d'), F = (px, w) => (w || 800) + ' ' + px + 'px system-ui, "Noto Sans KR", "Malgun Gothic", sans-serif';
    const g = x.createLinearGradient(0, 0, W, W); g.addColorStop(0, '#16202c'); g.addColorStop(1, '#0a0e13'); x.fillStyle = g; x.fillRect(0, 0, W, W + o);
    if (im) { const h = 700, k = Math.max(W / im.width, h / im.height), w = im.width * k, v = im.height * k; x.save(); x.beginPath(); x.rect(0, 0, W, h); x.clip(); x.drawImage(im, (W - w) / 2, (h - v) * 0.4, w, v); x.restore(); const f = x.createLinearGradient(0, 430, 0, h + 2); f.addColorStop(0, 'rgba(19,27,38,0)'); f.addColorStop(0.62, 'rgba(19,27,38,.82)'); f.addColorStop(1, '#131b26'); x.fillStyle = f; x.fillRect(0, 430, W, h - 428); x.fillStyle = '#131b26'; x.fillRect(0, h, W, W + o - h); }
    x.translate(0, o); x.fillStyle = '#ffb224'; x.fillRect(70, 84, 10, 118);
    x.textBaseline = 'alphabetic'; x.fillStyle = '#fff'; x.font = F(68, 900); x.fillText(res.routeName.slice(0, 16), 104, 142);
    const d = new Date(res.date), sub = dayStr(d) + ' · ' + (res.mode === 'race' ? (res.completed && res.place ? '레이스 ' + res.place + '위 / ' + res.field + '명' : '레이스') : res.mode === 'workout' ? (res.woName || '워크아웃') : '자유 라이드') + (res.laps > 1 ? ' · ' + res.laps + '랩' : '') + (res.sim ? ' · 시뮬레이션' : '');
    x.fillStyle = '#9fb0c2'; x.font = F(34, 600); x.fillText(sub.slice(0, 44), 104, 196);
    const st = [['시간', fmtTime(res.time), ''], ['거리', (res.dist / 1000).toFixed(1), 'km'], ['상승', Math.round(res.climb), 'm'], ['평균 파워', res.avgP, 'W'], [res.np ? 'NP' : '최대 파워', res.np || res.maxP, 'W'], [res.tss ? 'TSS' : '에너지', res.tss ? Math.round(res.tss) : res.kj, res.tss ? '' : 'kJ']];
    st.forEach((s, i) => { const cx = 70 + (i % 3) * 362, cy = 262 + Math.floor(i / 3) * 196; x.fillStyle = 'rgba(255,255,255,.06)'; x.beginPath(); x.roundRect(cx, cy, 336, 170, 22); x.fill();
      x.fillStyle = '#9fb0c2'; x.font = F(28, 700); x.fillText(s[0], cx + 26, cy + 50); x.fillStyle = '#fff'; x.font = F(74, 900); const v = String(s[1]); x.fillText(v, cx + 26, cy + 132);
      if (s[2]) { const w = x.measureText(v).width; x.fillStyle = '#9fb0c2'; x.font = F(30, 700); x.fillText(s[2], cx + 36 + w, cy + 132); } });
    const T = res.track, gx = 70, gy = 690, gw = W - 140, gh = 330; x.fillStyle = 'rgba(255,255,255,.04)'; x.beginPath(); x.roundRect(gx, gy, gw, gh, 22); x.fill();
    if (T && T.p && T.p.length > 4) {
      const n = T.p.length, bw = gw - 40, cols = Math.min(n, 380), pm = Math.max(res.ftp * 1.3, ...T.p) || 1;
      if (T.e && T.e.length === n) { let lo = Math.min(...T.e), hi = Math.max(...T.e); if (hi - lo < 20) hi = lo + 20; x.fillStyle = 'rgba(255,255,255,.10)'; x.beginPath(); x.moveTo(gx + 20, gy + gh - 20); for (let i = 0; i < cols; i++) { const k = Math.floor(i * n / cols); x.lineTo(gx + 20 + (i + 0.5) * bw / cols, gy + gh - 20 - (T.e[k] - lo) / (hi - lo) * (gh - 70)); } x.lineTo(gx + 20 + bw, gy + gh - 20); x.fill(); }
      for (let i = 0; i < cols; i++) { const a = Math.floor(i * n / cols), b = Math.max(a + 1, Math.floor((i + 1) * n / cols)); let s = 0; for (let k = a; k < b; k++) s += T.p[k]; const p = s / (b - a), hh = p / pm * (gh - 60); x.fillStyle = ZONES[zoneOf(p, res.ftp)].c; x.fillRect(gx + 20 + i * bw / cols, gy + gh - 20 - hh, Math.ceil(bw / cols) + 0.5, hh); }
      const fy = gy + gh - 20 - res.ftp / pm * (gh - 60); x.strokeStyle = 'rgba(255,255,255,.55)'; x.setLineDash([10, 8]); x.lineWidth = 2; x.beginPath(); x.moveTo(gx + 20, fy); x.lineTo(gx + 20 + bw, fy); x.stroke(); x.setLineDash([]);
      x.fillStyle = 'rgba(255,255,255,.8)'; x.font = F(24, 700); x.fillText('FTP ' + res.ftp + ' W', gx + 30, fy - 10);
    }
    const ex = []; if (res.avgCad) ex.push('회전수 ' + res.avgCad + ' rpm'); if (res.avgHr) ex.push('심박 ' + res.avgHr + ' bpm'); if (res.matches != null && res.wcap) ex.push('무산소 배터리 최저 ' + res.wmin + '%'); if (res.newPr && res.newPr.length) ex.push('구간 신기록 ' + res.newPr.length + '개');
    x.fillStyle = '#c9d4df'; x.font = F(30, 600); x.fillText(ex.join('   ·   ').slice(0, 60), 70, 1082);
    x.fillStyle = '#ffb224'; x.font = F(32, 900); x.fillText('인도어 라이드', 70, 1146); x.fillStyle = '#6f8195'; x.font = F(26, 600); x.textAlign = 'right'; x.fillText('파워미터로 달리는 실내 자전거', W - 70, 1146); x.textAlign = 'left';
    return c;
  },
  async saveCard(btn) {
    const res = this.lastRes, say = t => { if (btn) btn.textContent = t; }; if (!res) return; let im = null; if (res.photo) { try { im = new Image(); im.src = res.photo; await im.decode(); } catch (e) { im = null; } }
    try { const c = this.drawCard(res, im), d = new Date(res.date), name = 'indoor-ride-' + dayStr(d).replace(/-/g, '') + '-' + res.route + '.png';
      c.toBlob(b => { if (!b) return say('사진을 만들지 못했어요'); const a = document.createElement('a'); a.href = URL.createObjectURL(b); a.download = name; document.body.appendChild(a); a.click(); a.remove(); setTimeout(() => URL.revokeObjectURL(a.href), 5000); say('저장했어요 ✓'); }, 'image/png');
    } catch (e) { say('사진을 만들지 못했어요'); }
  },
  exportTcx() {
    const res = this.lastRes; if (!res || !res.track) return;
    const k = res.track, iso = ms => new Date(ms).toISOString().replace(/\.\d+Z$/, 'Z'), n = k.p.length;
    let x = '<?xml version="1.0" encoding="UTF-8"?>\n<TrainingCenterDatabase xmlns="http://www.garmin.com/xmlschemas/TrainingCenterDatabase/v2" xmlns:ns3="http://www.garmin.com/xmlschemas/ActivityExtension/v2">\n<Activities><Activity Sport="Biking"><Id>' + iso(k.t0) + '</Id>\n<Lap StartTime="' + iso(k.t0) + '"><TotalTimeSeconds>' + n + '</TotalTimeSeconds><DistanceMeters>' + res.dist.toFixed(1) + '</DistanceMeters><Calories>' + res.kj + '</Calories><Intensity>Active</Intensity><TriggerMethod>Manual</TriggerMethod>\n<Track>\n';
    for (let i = 0; i < n; i++) {
      const v = i ? k.d[i] - k.d[i - 1] : 0;
      x += '<Trackpoint><Time>' + iso(trackAt(k, i)) + '</Time><AltitudeMeters>' + (100 + k.e[i]).toFixed(1) + '</AltitudeMeters><DistanceMeters>' + k.d[i] + '</DistanceMeters>' + (k.h[i] ? '<HeartRateBpm><Value>' + k.h[i] + '</Value></HeartRateBpm>' : '') + '<Cadence>' + k.c[i] + '</Cadence><Extensions><ns3:TPX><ns3:Speed>' + v.toFixed(2) + '</ns3:Speed><ns3:Watts>' + k.p[i] + '</ns3:Watts></ns3:TPX></Extensions></Trackpoint>\n';
    }
    x += '</Track></Lap><Notes>' + esc(res.routeName) + ' (가상 코스)</Notes></Activity></Activities></TrainingCenterDatabase>\n';
    try {
      const d = new Date(k.t0), name = 'indoor-ride-' + dayStr(d).replace(/-/g, '') + '-' + String(d.getHours()).padStart(2, '0') + String(d.getMinutes()).padStart(2, '0') + '.tcx';
      const a = document.createElement('a'); a.href = URL.createObjectURL(new Blob([x], { type: 'application/vnd.garmin.tcx+xml' })); a.download = name; document.body.appendChild(a); a.click(); a.remove(); setTimeout(() => URL.revokeObjectURL(a.href), 5000);
    } catch (e) { }
  },

  // 결과 화면 그래프: 시간에 따른 파워(존 색)와 고도
  drawAnalysis(res) {
    const c = $('anChart'), k = res.track; if (!c || !k) return;
    const dpr = Math.min(2, window.devicePixelRatio || 1), W = c.width = Math.round(c.clientWidth * dpr), H = c.height = Math.round(c.clientHeight * dpr); if (!W || !H) return;
    const g = c.getContext('2d'), n = k.p.length, padL = 36 * dpr, padB = 18 * dpr, padT = 8 * dpr, pw = W - padL - 6 * dpr, ph = H - padB - padT;
    const sm = new Float32Array(n); let acc = 0; for (let i = 0; i < n; i++) { acc += k.p[i]; if (i >= 5) acc -= k.p[i - 5]; sm[i] = acc / Math.min(i + 1, 5); }     // 5초 평균
    let pMax = res.ftp * 1.25; for (let i = 0; i < n; i++) if (sm[i] > pMax) pMax = sm[i]; pMax = Math.ceil(pMax / 50) * 50;
    let e0 = Infinity, e1 = -Infinity; for (let i = 0; i < n; i++) { if (k.e[i] < e0) e0 = k.e[i]; if (k.e[i] > e1) e1 = k.e[i]; } const es = Math.max(10, e1 - e0);
    const X = i => padL + i / Math.max(1, n - 1) * pw, Y = p => padT + ph - p / pMax * ph;
    g.clearRect(0, 0, W, H);
    g.fillStyle = 'rgba(255,255,255,.16)'; g.beginPath(); g.moveTo(padL, padT + ph);                                   // 고도
    for (let i = 0; i < n; i++) g.lineTo(X(i), padT + ph - (0.08 + (k.e[i] - e0) / es * 0.5) * ph);
    g.lineTo(padL + pw, padT + ph); g.fill();
    for (let x = 0; x < pw; x++) {                                                                                      // 파워 막대
      const a = Math.floor(x / pw * n), b = Math.max(a + 1, Math.floor((x + 1) / pw * n)); let s = 0; for (let i = a; i < b && i < n; i++) s += sm[i]; const p = s / (Math.min(b, n) - a || 1);
      g.fillStyle = ZONES[zoneOf(p, res.ftp)].c; g.globalAlpha = 0.9; g.fillRect(padL + x, Y(p), 1.2, padT + ph - Y(p));
    }
    g.globalAlpha = 1; g.strokeStyle = 'rgba(255,255,255,.8)'; g.lineWidth = 1.5 * dpr; g.beginPath();                    // 고도 선 (막대 위에 다시)
    for (let i = 0; i < n; i++) { const y = padT + ph - (0.08 + (k.e[i] - e0) / es * 0.5) * ph; i ? g.lineTo(X(i), y) : g.moveTo(X(i), y); } g.stroke();
    if (k.w && k.w.length >= n - 2) { g.strokeStyle = '#5ad1ff'; g.lineWidth = 1.6 * dpr; g.beginPath(); for (let i = 0; i < k.w.length; i++) { const y = padT + ph * (1 - k.w[i] / 100 * 0.98); i ? g.lineTo(X(i), y) : g.moveTo(X(i), y); } g.stroke(); }      // 무산소 배터리 (위가 100%)
    Train.hrLine(g, res, X, padT, ph, dpr);      // 심박 선 (심박계를 쓴 라이드만)
    g.font = (10.5 * dpr) + 'px system-ui, sans-serif'; g.fillStyle = '#8b9aad'; g.strokeStyle = 'rgba(255,255,255,.10)'; g.lineWidth = dpr;
    g.textAlign = 'right'; g.textBaseline = 'middle';
    for (let p = 0; p <= pMax; p += pMax > 400 ? 200 : 100) { g.beginPath(); g.moveTo(padL, Y(p)); g.lineTo(padL + pw, Y(p)); g.stroke(); g.fillText(p, padL - 5 * dpr, Y(p)); }
    g.setLineDash([5 * dpr, 4 * dpr]); g.strokeStyle = 'rgba(255,255,255,.7)'; g.beginPath(); g.moveTo(padL, Y(res.ftp)); g.lineTo(padL + pw, Y(res.ftp)); g.stroke(); g.setLineDash([]);
    g.textAlign = 'center'; g.textBaseline = 'top'; const step = [60, 120, 300, 600, 900, 1800, 3600, 7200].find(s => n / s <= clamp(pw / dpr / 48, 3, 7)) || 7200;
    for (let t = 0, R = -1e9; t <= n; t += step) { const s = fmtTime(t), w = g.measureText(s).width / 2, x = clamp(X(t), padL + w, W - 2 * dpr - w); if (x - w < R + 6 * dpr) continue; g.fillText(s, x, padT + ph + 4 * dpr); R = x + w; }      // 좁은 화면에서 시각이 겹치지 않게
  },

  // old: 지난 라이드를 다시 볼 때. 지금 상태에 딸린 것(레벨·이번 주 계획·FTP 제안)은 빼고 그때의 결과만 보여 준다
  showSummary(res, old) {
    this.keepAwake(false); this.hold(); this.lastRes = res; Log.from = null;
    const D = Store.d, lv = levelFor(D.xp), a = xpForLevel(lv), b = xpForLevel(lv + 1);
    const stat = (k, v, u) => '<div class="s-stat"><small>' + k + '</small><b>' + v + '</b>' + (u ? '<i>' + u + '</i>' : '') + '</div>';
    let h = '<div class="sum-head"><div class="sum-title">' + (res.mode === 'race' ? (res.completed ? (res.place === 1 ? '🥇 우승!' : res.place <= 3 ? '🏅 ' + res.place + '위 포디움!' : res.place + '위로 완주') : '레이스 중단') : res.mode === 'workout' ? (res.completed ? '🎯 워크아웃 완료' : '워크아웃 중단') : '라이드 완료') + '</div>' +
      '<div class="sum-sub">' + (old ? Log.when(res) + ' · ' : '') + esc(res.routeName) + (res.laps > 1 ? ' · ' + res.laps + '랩' : '') + (res.woName ? ' · ' + esc(res.woName) : '') + (res.sim ? ' · 시뮬레이션' : '') + '</div></div>';
    if (res.photo) h += this.photoHtml(res);
    if (res.saveErr) h += '<div class="card warn">기기의 저장 공간이 모자라서 이 라이드를 저장하지 못했어요. 이 화면을 닫기 전에 아래의 파일 저장 버튼으로 내보내거나, 홈 화면 맨 아래에서 백업 파일을 저장해 주세요.</div>';
    if (!res.saved) h += '<div class="card dim">300 m 미만이라 기록에 남기지 않았어요.</div>';
    if (old && !res.track) h += '<div class="card dim">그래프를 남기기 전의 기록이라 숫자만 볼 수 있어요.</div>';
    if (!old) h += First.sumHtml(res);
    h += '<div class="s-grid">' + stat('시간', fmtTime(res.time)) + stat('거리', (res.dist / 1000).toFixed(2), 'km') + stat('평균 속도', res.time > 0 ? (res.dist / res.time * 3.6).toFixed(1) : '0', 'km/h') + stat('상승', Math.round(res.climb), 'm') +
      stat('평균 파워', res.avgP, 'W') + stat(res.np ? '표준화 파워(NP)' : '최대 파워', res.np || res.maxP, 'W') + stat('평균 케이던스', res.avgCad || '–', 'rpm') + stat(res.avgHr ? '평균 심박' : '에너지', res.avgHr || res.kj, res.avgHr ? 'bpm' : 'kJ') + '</div>';
    if (res.saved) h += Log.cmpHtml(res);
    if (res.saved && !old) {
      h += '<div class="card xp-card"><div class="xp-top"><b>+' + res.xp + ' XP</b><span>Lv.' + lv + (res.levelUp ? ' <em>레벨 업!</em>' : '') + '</span></div><div class="xpbar big"><i style="width:' + ((D.xp - a) / (b - a) * 100) + '%"></i></div><small class="dim">다음 레벨까지 ' + Math.round(b - D.xp) + ' XP' + (res.levelUp && JERSEYS.some(j => j.lv === res.levelUp) ? ' · 새 저지 「' + JERSEYS.find(j => j.lv === res.levelUp).name + '」 해금!' : '') + '</small></div>';
    }
    const pst = res.saved && !old ? planStatus(D) : null;
    if (pst) h += '<div class="card mission' + (pst.done >= pst.items.length ? ' done' : '') + '"><span>📅</span><div><small>이번 주 훈련 계획 · ' + pst.plan.name + '</small><b>' + pst.done + ' / ' + pst.items.length + ' 완료' + (pst.done >= pst.items.length ? ' — 이번 주 목표 달성!' : '') + '</b></div></div>';
    if (res.tour && (res.tour.fail || res.tour.gc)) h += Tour.sumHtml(res);
    if (res.quest) h += '<div class="card mission' + (res.quest.ok ? ' done' : '') + '"><span>🎯</span><div><small>주행 중 퀘스트 · +' + res.quest.xp + ' XP' + (res.quest.best >= 2 ? ' · 최고 ' + res.quest.best + '연속' : '') + '</small><b>' + res.quest.ok + ' / ' + res.quest.n + ' 성공</b>' +
      '<div class="q-list">' + (res.questLog || []).map(x => '<i class="' + (x.ok ? 'ok' : 'no') + '">' + x.icon + ' ' + x.name + (x.ok ? ' +' + x.xp : '') + '</i>').join('') + '</div></div></div>';
    for (const t of res.chal || []) h += '<div class="card mission done"><span>🏆</span><div><small>이번 주 챌린지 완료 · +150 XP</small><b>' + t + '</b></div></div>';
    if (res.mission) h += '<div class="card mission done"><span>✅</span><div><small>오늘의 미션 완료 · +100 XP</small><b>' + res.mission + '</b></div></div>';
    if (res.saved && res.tss != null) {      // 훈련 부하
      const F = Train.fitness(D);
      h += '<div class="card" id="loadCard"><h2>훈련 부하</h2><div class="totals">' + [['강도 (IF)', res.ifv.toFixed(2)], ['훈련 부하 (TSS)', res.tss]].concat(old ? [] : [['체력 (CTL)', Math.round(F.ctl)], ['컨디션', Train.sign(F.form)]]).map(x => '<div><small>' + x[0] + '</small><b>' + x[1] + '</b></div>').join('') +
        '</div><p class="hint">IF는 FTP에 견준 강도예요(1.00이면 FTP와 같은 세기). TSS는 강도와 시간을 합친 훈련량이고, FTP로 1시간을 타면 100이에요. ' + (old ? '' : Train.formText(F)) + '</p></div>';
    }
    if (res.saved && res.ftpUp && !old) h += '<div class="card" id="ftpUpCard"><h2>FTP를 ' + res.ftpUp + ' W로 올릴까요?</h2><p>이번 라이드의 ' + (res.ftpFrom === 1200 ? '최고 20분 파워 ' + res.ftpBase + ' W의 95%' : '최고 8분 파워 ' + res.ftpBase + ' W의 90%(20분을 못 채워서 낮춰 잡은 값)') + ' → <b class="hl">' + res.ftpUp + ' W</b> (현재 설정 ' + res.ftp + ' W)' + (res.sim ? ' · 시뮬레이션으로 낸 값이에요.' : '') + '</p><button class="btn" data-act="ftp" data-v="' + res.ftpUp + '">FTP를 ' + res.ftpUp + ' W로 올리기</button></div>';
    if (res.newFtp) h += '<div class="card"><h2>FTP 테스트 결과</h2><p>' + (res.ftpHow || '20분 평균의 95%') + ' → <b class="hl">' + res.newFtp + ' W</b> (' + (old ? '그때' : '현재') + ' 설정 ' + res.ftp + ' W)</p>' + (old ? '' : '<button class="btn" data-act="ftp" data-v="' + res.newFtp + '">FTP를 ' + res.newFtp + ' W로 바꾸기</button>') + '</div>';
    if (res.mode === 'workout' && res.woScore) h += '<div class="card"><h2>워크아웃 정확도</h2><p><b class="hl">' + res.woScore + '%</b> — 목표 파워 ±10% 안에 머문 시간 비율</p></div>';
    if (res.woSteps && res.woSteps.length >= 2) {      // 단계별 목표와 실제 (센 단계만, 단계가 적으면 전부)
      const all = res.woSteps, rows = (all.length <= 14 ? all : all.filter(x => x.f >= 0.75)).slice(0, 40);
      if (rows.length) h += '<div class="card" id="woStepCard"><h2>단계별 결과</h2><div class="st-tbl"><div class="st-row st-head"><span>단계</span><span>시간</span><span>목표</span><span>실제</span><span>회전수</span></div>' + rows.map(x => { const d = x.tg ? (x.avg - x.tg) / x.tg : 0, cls = x.f < 0.75 ? 'dim' : Math.abs(d) <= 0.05 ? 'ok' : Math.abs(d) <= 0.1 ? 'warn' : 'bad';
        return '<div class="st-row"><b>' + esc(x.name) + '</b><span>' + fmtTime(x.sec) + '</span><span>' + x.tg + ' W</span><span class="' + cls + '">' + x.avg + ' W' + (x.f >= 0.75 ? ' <small>' + (d >= 0 ? '+' : '−') + Math.abs(Math.round(d * 100)) + '%</small>' : '') + '</span><span' + (x.rp && x.cad ? ' class="' + (x.cad >= x.rp.lo && x.cad <= x.rp.hi ? 'ok' : 'bad') + '"' : '') + '>' + (x.cad || '–') + '</span></div>'; }).join('') + '</div>' + (rows.length < all.length ? '<p class="hint">센 단계만 보여 줘요(전체 ' + all.length + '단계).</p>' : '') + '</div>';
    }
    if (res.saved && res.wcap && res.time >= 120) {      // 무산소 배터리
      const tip = res.wover > 500 ? '배터리가 바닥난 뒤에도 ' + (res.wover / 1000).toFixed(1) + ' kJ를 더 냈어요. FTP가 실제보다 낮게 잡혀 있을 수 있어요 — 램프 테스트를 해 보세요.' : res.wmin <= 15 ? '배터리를 거의 다 썼어요. 한계까지 밀어붙인 라이드예요.' : res.wmin >= 85 ? '배터리를 거의 쓰지 않은 유산소 라이드예요.' : '성냥은 배터리를 한 번에 20% 넘게 쓴 횟수예요. 레이스에서는 성냥을 언제 긋느냐가 승부예요.';
      h += '<div class="card" id="battCard"><h2>무산소 배터리</h2><div class="totals">' + [['가장 낮았을 때', res.wmin + '%'], ['쓴 성냥', '🔥 ' + res.matches + '개'], ['배터리 용량', (res.wcap / 1000).toFixed(1) + ' kJ']].map(x => '<div><small>' + x[0] + '</small><b>' + x[1] + '</b></div>').join('') + '</div><p class="hint">FTP보다 세게 밟으면 줄고 약하게 밟으면 다시 차는 에너지예요. ' + tip + '</p></div>';
    }
    if (res.coachN >= 30) h += '<div class="card"><h2>오르막 폼</h2><p><b class="hl">' + res.coach + '%</b> — 오르막 ' + fmtTime(res.coachN) + ' 가운데 목표 회전수(무거운 기어)를 지킨 시간 비율</p></div>';
    const k = res.track, nS = k ? k.p.length : 0;
    if (nS >= 30) {
      const zt = ZONES.map(() => 0); for (let i = 0; i < nS; i++) zt[zoneOf(k.p[i], res.ftp)]++;
      h += '<div class="card"><h2>라이드 분석</h2><div class="an-box"><canvas id="anChart" class="an-chart"></canvas><i id="anLine"></i></div><div id="anPt" class="an-pt"><span>그래프를 짚으면 그때의 숫자가 나와요</span></div><div class="an-legend"><span><i style="background:#ffd23f"></i>파워 (색 = 파워 존)</span><span><i style="background:#fff;height:2px;vertical-align:3px"></i>고도</span>' + (k.w && k.w.length ? '<span><i style="background:#5ad1ff;height:2px;vertical-align:3px"></i>무산소 배터리</span>' : '') + '<span>┄ FTP ' + res.ftp + ' W</span></div>' +
        ZONES.map((z, i) => zt[i] ? '<div class="zrow"><b style="color:' + z.c + '">' + z.name + '</b><div class="zb"><i style="width:' + (zt[i] / nS * 100).toFixed(1) + '%;background:' + z.c + '"></i></div><span>' + fmtTime(zt[i]) + ' · ' + Math.round(zt[i] / nS * 100) + '%</span></div>' : '').join('') + '</div>';
    }
    if (res.newAch.length) h += '<div class="card"><h2>새 업적</h2><div class="achs">' + res.newAch.map(x => '<div class="ach got"><span>' + x.icon + '</span><b>' + x.name + '</b><small>' + x.desc + '</small></div>').join('') + '</div></div>';
    if (res.segs.length) h += '<div class="card"><h2>구간 기록</h2>' + res.segs.map(s => '<div class="hrow"><b>' + (s.type === 'kom' ? '⛰️ ' : '⚡ ') + esc(s.name) + (res.laps > 1 || res.mode !== 'race' ? ' <small>' + s.lap + '랩</small>' : '') + '</b><span>' + fmtT1(s.time) + '</span>' + (s.rank ? '<span class="' + (s.rank <= 3 ? 'warn' : 'dim') + '">' + s.rank + '위/' + s.of + '</span>' : '') + '<span class="' + (s.isPr ? 'ok' : 'dim') + '">' + (s.isPr ? (s.prev == null ? '첫 기록' : 'PR −' + (s.prev - s.time).toFixed(1) + '초') : 'PR +' + (s.time - s.prev).toFixed(1) + '초') + '</span></div>').join('') + '</div>';
    if (res.table.length) h += '<div class="card"><h2>레이스 결과' + (res.ghostBeat ? ' <small class="ok">· 내 최고 기록 경신!</small>' : '') + '</h2>' + res.table.map((x, i) => '<div class="hrow' + (x.me ? ' me' : '') + '"><span>' + (i + 1) + '</span><b><i class="dotc" style="background:' + x.c + '"></i>' + esc(x.name) + '</b><span>' + (x.t != null ? (i && res.table[0].t != null ? '<small class="gap">+' + (g => g < 60 ? g.toFixed(1) + '초' : fmtTime(g))(x.t - res.table[0].t) + '</small> ' : '') + fmtTime(x.t) : (x.pos / 1000).toFixed(2) + ' km') + '</span></div>').join('') + '</div>';
    h += Atk.sumHtml(res);      // 레이스 흐름: 순위 그래프와 하이라이트
    const nb = res.saved ? (res.newBest || []) : [], pcOn = PC_DURS.some(d => res.best[d] > 0);      // 파워 커브: 이번 라이드와 역대 최고
    h += '<div class="card" id="pcCard"><h2>파워 커브' + (nb.length ? ' <small class="ok">· 역대 최고 ' + nb.length + '개 경신</small>' : '') + '</h2>' + (pcOn ? '<canvas id="pcChart" class="an-chart pc-chart"></canvas><div class="an-legend"><span><i style="background:#ffb224"></i>이번 라이드</span><span><i style="background:#fff;height:2px;vertical-align:3px"></i>역대 최고</span><span><i style="background:#3ddc84;border-radius:50%"></i>새 역대 최고</span><span>┄ FTP</span></div>' : '') +
      '<div class="totals">' + PC_DURS.filter(d => res.best[d] > 0 || d === 5 || d === 60 || d === 300 || d === 1200).map(d => '<div' + (nb.includes(d) ? ' class="nb"' : '') + '><small>' + PC_LBL[d] + (nb.includes(d) ? ' · 새 최고' : '') + '</small><b>' + (res.best[d] ? res.best[d] + ' W' : '–') + '</b></div>').join('') + '</div></div>';
    if (res.saved) h += '<div class="row end" style="margin-top:12px">' + (old ? '<button class="btn ghost danger" data-act="del">이 기록 지우기</button>' : '') + (res.saved && !res.sim && k && !(window.claude && typeof window.claude.use === 'function') ? '<button class="btn ghost" data-act="tcx">TCX 파일 저장</button>' : '') + (res.saved ? '<button class="btn ghost" data-act="card">결과 사진 저장</button>' : '') + '</div>' + (!res.sim && k ? '<p class="hint" style="text-align:right">FIT 파일은 가민 커넥트나 스트라바의 가져오기(업로드)에서 고르면 돼요.</p>' : '');
    h += '<div class="row end sum-bar"><button class="btn ghost" data-act="home">' + (old ? '목록으로' : '홈으로') + '</button>' + (old ? (ROUTES[res.route] ? '<button class="btn" data-act="redo">이대로 다시 타기</button>' : '') : '<button class="btn" data-act="again">한 번 더</button>') + '</div>';
    $('sumBody').innerHTML = h; this.show('summary'); this.drawAnalysis(res); Train.drawCurve(res); Atk.draw(res);
    Train.heartUI(res); Fit.addBtn(res);      // 「심박」 카드(심박계를 쓴 라이드만), FIT 파일 저장 버튼(TCX 와 같은 규칙)
    if (!old && res.saved && (res.place === 1 || res.newAch.length || res.levelUp)) Sound.good();
  }
};
window.addEventListener('DOMContentLoaded', () => UI.init());
// 홈 화면에 설치해 앱처럼 쓰고, 인터넷이 없어도 열리게 한다 (https 주소에서만 동작)
if ('serviceWorker' in navigator && /^https?:$/.test(location.protocol)) window.addEventListener('load', () => { navigator.serviceWorker.register('sw.js').catch(() => { }); });
