# 7차 개선 검사: 무산소 배터리, 오늘의 추천, 워크아웃 33개·분류 탭·단계별 결과, 코스 12개, 이어 타기, 주변 소리
#   python tests/extra_check.py
import asyncio, os, sys, pathlib, json
from playwright.async_api import async_playwright
ROOT = pathlib.Path(__file__).resolve().parent.parent
fails = []
def check(name, ok, info=''):
    print(('PASS ' if ok else 'FAIL ') + name + ('' if ok else '  ' + str(info)[:400]))
    if not ok: fails.append(name)

async def main():
    async with async_playwright() as p:
        b = await p.chromium.launch(executable_path=os.environ.get('CHROME'), headless=True, args=['--no-sandbox', '--allow-file-access-from-files', '--autoplay-policy=no-user-gesture-required'])
        pg = await b.new_page(viewport={'width': 1100, 'height': 800}); errs = []
        pg.on('console', lambda m: errs.append(m.text[:200]) if m.type == 'error' else None); pg.on('pageerror', lambda e: errs.append('PAGEERROR ' + str(e)))
        ev = pg.evaluate
        await pg.goto((ROOT / 'index.html').as_uri()); await pg.wait_for_timeout(500)
        await ev("window.said = []; Voice.say = t => said.push(t); R.lock3d = true; Store.d.settings.gfx = '2d'; Store.d.settings.sound = false; Store.d.settings.ftp = 200; Store.d.settings.ftpSet = true; Store.d.settings.weight = 70; 0")

        # --- 무산소 배터리 ---
        w = await ev("(() => { let b = 17500; for (let i = 0; i < 60; i++) b = Train.wstep(b, 17500, 300, 200); const lo = b; for (let i = 0; i < 600; i++) b = Train.wstep(b, 17500, 100, 200); const mid = b; for (let i = 0; i < 6000; i++) b = Train.wstep(b, 17500, 0, 200); return [lo, mid, b]; })()")
        check('배터리: FTP 위 100 W 로 60초 → 6 kJ 줄어듦', abs(w[0] - 11500) < 1, w)
        check('배터리: 약하게 밟으면 차고, 용량을 넘지 않음', w[0] < w[1] < 17500 and abs(w[2] - 17500) < 5, w)
        c = await ev("(() => { const D = JSON.parse(JSON.stringify(Store.d)); D.best = {}; const a = Train.wcap(D); D.best = { 300: 290 }; const b2 = Train.wcap(D); D.best = { 120: 900 }; const c2 = Train.wcap(D); return [a, b2, c2]; })()")
        check('배터리 용량: 기본 17.5 kJ, 5분 290 W 기록이면 27 kJ, 위는 36 kJ 까지', c[0]['w'] == 17500 and c[0]['est'] and c[1]['w'] == 27000 and not c[1]['est'] and c[2]['w'] == 36000, c)
        await pg.click('[data-mode="free"]'); await pg.click('[data-route="river"]')
        if await ev("Sensors.src !== 'sim'"): await pg.click('#btnSim')
        await pg.click('#btnStart'); await pg.wait_for_selector('#ride:not(.hidden)', timeout=60000); await pg.wait_for_timeout(600)
        await ev("Sensors.simAuto = false; Sensors.simTarget = 330; Game.timeScale = 25; 0"); await pg.wait_for_function('Game.ride.t > 60', timeout=60000); await ev('Game.snap(); 0'); await pg.wait_for_function('Game.ride.t > 130', timeout=60000); await ev('Game.snap(); 0'); await pg.wait_for_timeout(300)
        h = await ev("({ pct: parseInt(document.getElementById('hBattPct').textContent), low: document.getElementById('battBox').classList.contains('low'), bal: Game.ride.wbal / Game.ride.wcap, matches: Game.ride.matches, said: said.slice() })")
        check('세게 밟으면 계기판 배터리가 줄고 빨갛게', h['pct'] <= 25 and h['low'] and h['matches'] >= 1, h)
        check('20% 아래에서 한 번 말해 줌', sum(1 for s in h['said'] if '배터리 20' in s) == 1, h['said'])
        await ev("Sensors.simTarget = 90; 0")
        try: await pg.wait_for_function("said.some(t => t.includes('다시 찼'))", timeout=40000)
        except Exception: pass
        h2 = await ev("({ pct: parseInt(document.getElementById('hBattPct').textContent), said: said.slice() })")
        check('쉬면 다시 차고 알려 줌', h2['pct'] > h['pct'] + 30 and any('다시 찼' in s for s in h2['said']), h2)

        # --- 이어 타기: 타는 중 상태 저장 → 새로고침 → 홈 화면 카드 → 이어 타기 ---
        await ev("Game.timeScale = 0; Game.snap(); 0")      # 시계를 세워 새로고침 직전의 값과 비교한다
        same = await ev("(() => { const o = JSON.parse(localStorage.getItem(Game.LIVE)), r = Game.ride; return { bad: Game.LONG.filter(k => JSON.stringify(o[k]) !== JSON.stringify(r[k])), n: r.sp.length, rest: o.dist === r.dist && o.t === r.t && o.bots.length === r.bots.length && !o.bots.some(b => 'kit' in b) && !('kit' in o) }; })()")
        check('여러 번 이어 붙여 저장한 기록이 실제 기록과 똑같다', not same['bad'] and same['n'] > 130 and same['rest'], same)
        st0 = await ev("({ t: Game.ride.t, dist: Game.ride.dist, n: Game.ride.sp.length, bal: Game.ride.wbal })")
        await pg.reload(); await pg.wait_for_timeout(500)
        check('새로고침하면 홈 화면에 「중단된 라이드」', await pg.is_visible('#cardLive') and '강변 순환' in await pg.inner_text('#cardLive'), await pg.inner_text('#cardLive') if await pg.is_visible('#cardLive') else None)
        await pg.click('[data-live="go"]'); await pg.wait_for_timeout(200)
        check('센서가 없으면 이어 타기 전에 안내', '파워미터' in await pg.inner_text('#liveMsg') and await pg.is_visible('#home'))
        await ev("R.lock3d = true; Store.d.settings.gfx = '2d'; Store.d.settings.sound = false; 0"); await pg.click('#btnSim'); await pg.click('[data-live="go"]'); await pg.wait_for_selector('#ride:not(.hidden)', timeout=60000)
        st1 = await ev("({ t: Game.ride.t, dist: Game.ride.dist, n: Game.ride.sp.length, bal: Game.ride.wbal, paused: Game.ride.paused, menu: !document.getElementById('pause').classList.contains('hidden'), mode: Game.ride.mode, rt: Game.ride.rt.id })")
        check('시간·거리·기록·배터리가 그대로 돌아오고 일시정지로 열림', abs(st1['t'] - st0['t']) < 0.3 and abs(st1['dist'] - st0['dist']) < 3 and st1['n'] == st0['n'] and abs(st1['bal'] - st0['bal']) < 1 and st1['paused'] and st1['menu'] and st1['mode'] == 'free', [st0, st1])
        await pg.click('#btnResume'); await ev("Sensors.simAuto = true; Game.timeScale = 30; 0"); await pg.wait_for_function(f"Game.ride.t > {st1['t']} + 60", timeout=60000)
        st2 = await ev("({ t: Game.ride.t, dist: Game.ride.dist, n: Game.ride.sp.length })")
        check('계속 타기 → 이어서 달림', st2['t'] > st1['t'] + 30 and st2['dist'] > st1['dist'] + 100 and st2['n'] > st1['n'] + 30, [st1, st2])
        await ev("Game.timeScale = 1; 0"); await pg.click('#btnMenu'); await pg.click('#btnEnd'); await pg.wait_for_selector('#summary:not(.hidden)'); await pg.wait_for_timeout(300)
        r = await ev("({ t: UI.lastRes.time, saved: UI.lastRes.saved, sim: UI.lastRes.sim, wmin: UI.lastRes.wmin, matches: UI.lastRes.matches, live: localStorage.getItem('indoorRide.live'), card: !!document.getElementById('battCard'), w: UI.lastRes.track.w.length, p: UI.lastRes.track.p.length })")
        check('끝내면 앞뒤가 합쳐진 한 기록으로 남고 저장해 둔 것은 지워짐', r['saved'] and r['t'] >= st2['t'] and r['live'] is None and r['sim'], r)
        check('결과 화면에 무산소 배터리 카드와 그래프용 기록', r['card'] and r['wmin'] <= 25 and r['matches'] >= 1 and r['w'] == r['p'], r)
        await pg.click('[data-act="home"]'); check('끝낸 뒤 홈에는 중단된 라이드가 없음', not await pg.is_visible('#cardLive'))
        # 여기까지 저장 / 버리기
        await pg.click('[data-mode="workout"]'); await pg.evaluate("UI.allWo = UI.allRt = true; UI.renderHome()"); await pg.click('[data-wo="cadpyr"]'); await pg.click('#btnStart'); await pg.wait_for_selector('#ride:not(.hidden)', timeout=60000)
        await ev("Sensors.simAuto = true; Game.timeScale = 60; 0"); await pg.wait_for_function("Game.ride.wo.i >= 2", timeout=30000); await ev("Game.timeScale = 1; Game.snap(); 0"); wi = await ev("Game.ride.wo.i")
        await pg.reload(); await pg.wait_for_timeout(400); await ev("R.lock3d = true; Store.d.settings.gfx = '2d'; Store.d.settings.sound = false; 0")
        pg.once('dialog', lambda d: asyncio.ensure_future(d.dismiss())); await pg.click('[data-live="drop"]'); await pg.wait_for_timeout(200)
        check('버리기를 취소하면 그대로', await pg.is_visible('#cardLive'))
        await pg.click('#btnSim'); await pg.click('[data-live="go"]'); await pg.wait_for_selector('#ride:not(.hidden)', timeout=60000)
        check('워크아웃도 하던 단계에서 이어짐', await ev("Game.ride.wo.i") == wi and wi >= 1 and await ev("Game.ride.wo.def.id") == 'cadpyr', wi)
        await pg.click('#btnResume'); await ev("Game.snap(); 0"); await pg.reload(); await pg.wait_for_timeout(400); await ev("R.lock3d = true; Store.d.settings.gfx = '2d'; Store.d.settings.sound = false; 0")
        n0 = await ev("Store.d.history.length"); await pg.click('[data-live="save"]'); await pg.wait_for_selector('#summary:not(.hidden)'); await pg.wait_for_timeout(300)
        check('「여기까지 기록으로 저장」 → 결과 화면, 기록 한 건 추가', await ev("Store.d.history.length") == n0 + 1 and await ev("localStorage.getItem('indoorRide.live')") is None and await ev("UI.lastRes.sim === true"))
        await pg.click('[data-act="home"]')
        await ev("localStorage.setItem('indoorRide.live', '{bad json'); UI.renderHome(); 0"); check('깨진 저장은 무시', not await pg.is_visible('#cardLive'))
        await ev("localStorage.setItem('indoorRide.live', JSON.stringify({ rtId: 'river', t: 500, dist: 3000, sp: [], at: Date.now() - 31 * 864e5 })); UI.renderHome(); 0"); check('30일 넘은 것은 보여 주지 않음', not await pg.is_visible('#cardLive'))
        await ev("localStorage.removeItem('indoorRide.live'); 0")

        # --- 오늘의 추천 ---
        async def rec(js, plan=''):
            return await ev("(m) => { const now = new Date(), log = {}; for (const k in m.d) log[dayStr(new Date(now.getFullYear(), now.getMonth(), now.getDate() - k))] = m.d[k]; const D = JSON.parse(JSON.stringify(Store.d)); D.tssLog = log; D.history = []; D.settings.plan = m.plan; const t = Train.today(D); return [t.pick.mode, t.pick.wo || t.pick.route, t.text, t.why]; }", {'d': {str(k): v for k, v in js.items()}, 'plan': plan})
        x = await rec({}); check('추천: 기록이 없으면 강변 자유 라이드', x[:2] == ['free', 'river'], x)
        x = await rec({0: 60}); check('추천: 오늘 이미 탔으면 그만', x[1] == 'rec' and '충분' in x[2], x)
        x = await rec({1: 95, 3: 40}); check('추천: 어제 세게 탔으면 편하게', x[1] in ('z2', 'rec') and '어제' in x[3], x)
        x = await rec({str(k): 110 for k in range(1, 8)}); check('추천: 과부하면 쉬기', x[1] == 'rec' and '쉬' in x[2], x)
        x = await rec({str(k * 2 + 2): 55 for k in range(40)}); check('추천: 균형 잡힌 상태면 FTP 훈련', x[1] in ('ss', 'ou', 'tempo'), x)
        x = await rec({str(k + 40): 60 for k in range(20)}); check('추천: 오래 쉬었으면 가볍게 다시 시작', x[1] in ('tempo', 'z2') and '쉬었' in x[3], x)
        x = await rec({str(k * 2 + 2): 55 for k in range(40)}, await ev('PLANS[0].id')); check('추천: 훈련 계획이 있으면 계획의 다음 훈련', '훈련 계획' in x[2], x)
        await ev("Store.d.tssLog = {}; Store.d.history = []; Store.d.settings.plan = ''; Store.d.settings.mode = 'race'; UI.renderHome(); 0")
        await pg.click('#todayRec [data-rec]'); await pg.wait_for_timeout(200)
        check('「이걸로」를 누르면 그 모드·코스가 골라짐', await ev("Store.d.settings.mode === 'free' && Store.d.settings.route === 'river'") and '골랐어요' in await pg.inner_text('#todayRec'))

        # --- 워크아웃 33개 · 분류 탭 · 단계별 결과 ---
        rows = await ev("WORKOUTS.map(w => { const t = w.steps.reduce((a, s) => a + s[0], 0), m = /(\\d+)분$/.exec(w.desc), fs = w.steps.map(s => s[1]); return [w.id, w.cat, Math.round(t / 60), m ? +m[1] : null, Math.min(...fs), Math.max(...fs), w.steps.every(s => s[0] >= 5 && typeof s[2] === 'string' && s[2])]; })")
        bad = [r for r in rows if (r[3] is not None and abs(r[2] - r[3]) > 1) or not r[6] or r[4] < 0.3 or r[5] > 2.5 or not r[1]]
        check('워크아웃 33개: id 가 겹치지 않고, 설명의 시간과 단계 합이 맞고, 세기가 30~250%', len(rows) == 33 and len({r[0] for r in rows}) == 33 and not bad, bad)
        check('단계 이름의 목표 회전수 읽기', await ev("JSON.stringify([woRpm('가벼운 기어 110 rpm 이상'), woRpm('무거운 기어 60–70 rpm'), woRpm('90 rpm'), woRpm('템포')])") == '[{"lo":110,"hi":250},{"lo":60,"hi":70},{"lo":85,"hi":95},null]')
        # 홈 화면 줄이기: 워크아웃 6개·코스 4개만 펼치고, 고른 것은 늘 보이고, 설정은 접혀 있다
        await pg.click('[data-mode="workout"]'); await ev("UI.allWo = UI.allRt = false; Store.d.settings.workout = WORKOUTS[20].id; Store.d.settings.route = 'jirisan'; UI.renderHome(); 0")
        check('홈: 워크아웃 6개·코스 4개만 펼침', await ev("document.querySelectorAll('#workouts [data-wo]').length + ',' + document.querySelectorAll('#routes [data-route]').length") == '6,4')
        check('홈: 고른 워크아웃과 코스는 접혀 있어도 보임', await ev("!!document.querySelector('#workouts .on[data-wo]') && !!document.querySelector('#routes .on[data-route=jirisan]')"))
        await pg.click('#rtMore'); await pg.click('#woMore'); check('홈: 「더 보기」로 모두 펼침', await ev("document.querySelectorAll('#workouts [data-wo]').length === WORKOUTS.length && document.querySelectorAll('#routes [data-route]').length === ROUTE_DEFS.length"))
        check('홈: 설정은 접혀 있고 지금 상태를 한 줄로 보여 줌', not await pg.is_visible('#optVoice') and '음성 켬' in await pg.inner_text('#setSum'))
        await pg.click('#cardSet > summary'); await pg.click('#optVoice'); check('홈: 펼쳐서 음성을 끄면 요약도 바뀜', await pg.is_visible('#optVoice') and '음성 끔' in await pg.inner_text('#setSum')); await pg.click('#optVoice')
        await pg.click('[data-mode="workout"]'); await pg.evaluate("UI.allWo = UI.allRt = true; UI.renderHome()"); await pg.click('[data-wcat="skill"]')
        check('분류 탭: 회전수·자세 4개만', await ev("[...document.querySelectorAll('[data-wo]')].map(b => b.dataset.wo).join()") == 'torq,cad,cadpyr,stand')
        await pg.click('[data-wcat="all"]'); check('분류 탭: 전체 33개', await ev("document.querySelectorAll('[data-wo]').length") == 33)
        if await ev("Sensors.src !== 'sim'"): await pg.click('#btnSim')
        await pg.click('[data-wo="cad"]'); await pg.click('#btnStart'); await pg.wait_for_selector('#ride:not(.hidden)', timeout=60000)
        await ev("Sensors.simAuto = true; Game.timeScale = 60; Game.ride.wo.i = 1; Game.ride.wo.ts = 0; Game.ride.cad = 85; HUD.update(Game.ride, 0); 0"); await pg.wait_for_timeout(300)
        check('회전수 훈련: 목표보다 느리면 「기어 가볍게」', '가볍게' in await pg.inner_text('#woHint'), await pg.inner_text('#woHint'))
        await pg.wait_for_selector('#summary:not(.hidden)', timeout=70000); await pg.wait_for_timeout(300)
        check('결과 화면: 내려가지 않아도 「홈으로·한 번 더」가 보이고, 저장 단추와 섞이지 않음', await ev("(() => { const s = document.querySelector('.sum-bar'), b = [...s.querySelectorAll('button')]; return document.getElementById('summary').scrollTop === 0 && b.length === 2 && b.every(x => { const r = x.getBoundingClientRect(); return r.top > 0 && r.bottom <= innerHeight; }) && !!document.querySelector('[data-act=card]') && !s.querySelector('[data-act=card]'); })()"))
        t = await pg.inner_text('#woStepCard') if await pg.query_selector('#woStepCard') else ''
        check('결과 화면에 단계별 목표·실제 표', '단계별 결과' in t and '110 rpm 이상' in t and '140 W' in t, t[:300])
        check('단계 표는 기록에 저장하지 않음(용량)', await ev("!('woSteps' in Store.d.history[0]) && !('track' in Store.d.history[0])"))
        await pg.click('[data-act="home"]')

        # --- 코스 12개 ---
        rt = await ev("ROUTE_DEFS.filter(d => !d.custom).map(d => { const r = ROUTES[d.id]; return [d.id, Math.round(r.len), Math.round(r.gain), d.timed.every(t => t.start + t.len <= r.len), Math.abs(r.elev[r.n] - r.elev[0]) < 0.01]; })")
        check('코스 12개: 구간이 코스 안에 있고 한 바퀴 돌면 같은 높이', len(rt) == 12 and all(r[3] and r[4] for r in rt), rt)
        check('새 코스 4개와 카드 사진', all((ROOT / 'thumbs' / (k + '.jpg')).exists() for k in ['gyeongju', 'saemangeum', 'dongbu', 'jirisan']) and {'gyeongju', 'saemangeum', 'dongbu', 'jirisan'} <= {r[0] for r in rt})
        check('홈 화면 카드 12장, 사진이 모두 뜸', await ev("document.querySelectorAll('[data-route]').length") == 12 and await ev("[...document.querySelectorAll('.r-shot')].every(e => { const m = /url\\(\"?([^\")]+)/.exec(getComputedStyle(e).backgroundImage); return !!m; })"))

        # --- 오르막 안내 · 진행 오토바이 ---
        cl = await ev("JSON.stringify(ROUTE_DEFS.filter(d => !d.custom).map(d => [d.id, climbsOf(ROUTES[d.id]).map(c => [Math.round(c.s), Math.round(c.e), Math.round(c.gain), +(c.avg * 100).toFixed(1)])]))"); cl = dict(json.loads(cl))
        check('오르막 찾기: 평지 코스는 없고, 고갯길은 긴 오르막 하나, 동부 5고개는 다섯', cl['river'] == [] and cl['saemangeum'] == [] and len(cl['alpine']) == 1 and cl['alpine'][0][2] > 200 and len(cl['dongbu']) == 5 and len(cl['jirisan']) == 1 and cl['jirisan'][0][1] - cl['jirisan'][0][0] > 5500, cl)
        await pg.click('[data-mode="race"]'); await pg.click('[data-route="alpine"]'); await pg.click('#btnStart'); await pg.wait_for_selector('#ride:not(.hidden)', timeout=60000)
        await ev("Sensors.simAuto = true; Game.timeScale = 4; 0"); await pg.wait_for_timeout(700); a0 = cl['alpine'][0]
        await ev(f"Game.ride.dist = {a0[0] - 120}; HUD.update(Game.ride, 0); 0"); t1 = await pg.inner_text('#hTop')
        await ev(f"Game.ride.dist = {a0[0] + 1000}; HUD.update(Game.ride, 0); 0"); t2 = await pg.inner_text('#hTop')
        await ev(f"Game.ride.dist = {a0[1] + 300}; HUD.update(Game.ride, 0); 0"); t3 = await pg.is_visible('#hTop')
        check('오르막 안내: 앞에서는 길이·평균 경사, 오르는 중에는 정상까지 남은 거리·높이, 넘으면 사라짐', '앞 오르막' in t1 and '평균' in t1 and '정상까지' in t2 and ' km' in t2 and '+' in t2 and not t3, [t1, t2, t3])
        await pg.wait_for_timeout(600)      # 방금 옮긴 자리로 오토바이가 따라오게 몇 프레임 기다린다
        mz = await ev("(() => { const r = Game.ride; let lead = r.dist; for (const b of r.bots) lead = Math.max(lead, b.pos); return [r.motoZ - lead, r.mode]; })()")
        check('레이스: 진행 오토바이가 선두 앞 28 m 쯤', 10 < mz[0] < 60, mz)
        await pg.click('#btnMenu'); await pg.click('#btnEnd'); await pg.wait_for_selector('#summary:not(.hidden)')
        # --- 결과 사진 ---
        async with pg.expect_download() as dl: await pg.click('[data-act="card"]')
        import tempfile; d = await dl.value; png = str(ROOT / 'tests' / 'shots' / 'card.png'); await d.save_as(png); head = open(png, 'rb').read(24)
        check('결과 사진 저장: 1200×1200 PNG', d.suggested_filename.endswith('-alpine.png') and head[:8] == b'\x89PNG\r\n\x1a\n' and int.from_bytes(head[16:20], 'big') == 1200 and int.from_bytes(head[20:24], 'big') == 1200 and os.path.getsize(png) > 20000 and '저장했어요' in await pg.inner_text('[data-act="card"]'), [d.suggested_filename, os.path.getsize(png)])
        await pg.click('[data-act="home"]')

        # --- 기록 백업 · 복원 ---
        import tempfile
        n_h = await ev("Store.d.history.length"); xp = await ev("Store.d.xp")
        async with pg.expect_download() as dl: await pg.click('#btnBackup')
        d = await dl.value; bak = os.path.join(tempfile.gettempdir(), 'ir_backup_test.json'); await d.save_as(bak); txt = open(bak, encoding='utf-8').read()
        check('백업 파일 저장: 이름과 내용', d.suggested_filename.startswith('indoor-ride-backup-') and '"app":"indoor-ride"' in txt and json.loads(txt)['data']['xp'] == xp and '저장했어요' in await pg.inner_text('#bakMsg'), d.suggested_filename)
        junk = os.path.join(tempfile.gettempdir(), 'ir_junk.json'); open(junk, 'w', encoding='utf-8').write('{"hello": 1}')
        await pg.set_input_files('#bakFile', junk); await pg.wait_for_timeout(300)
        check('다른 파일은 안내만 하고 기록은 그대로', '백업 파일이 아니에요' in await pg.inner_text('#bakMsg') and await ev("Store.d.history.length") == n_h, await pg.inner_text('#bakMsg'))
        await ev("Store.d.history = []; Store.d.xp = 0; Store.d.totals.rides = 0; Store.save(); 0")
        pg.once('dialog', lambda dg: asyncio.ensure_future(dg.dismiss())); await pg.set_input_files('#bakFile', bak); await pg.wait_for_timeout(400)
        check('불러오기를 취소하면 그대로', await ev("Store.d.history.length") == 0)
        pg.once('dialog', lambda dg: asyncio.ensure_future(dg.accept())); await pg.set_input_files('#bakFile', bak); await pg.wait_for_timeout(1200)
        check('백업을 불러오면 기록·경험치가 돌아옴', await ev("Store.d.history.length") == n_h and await ev("Store.d.xp") == xp and await pg.is_visible('#home'), [await ev("Store.d.history.length"), n_h])
        await ev("window.said = []; Voice.say = t => said.push(t); R.lock3d = true; Store.d.settings.gfx = '2d'; 0")
        if await ev("Sensors.src !== 'sim'"): await pg.click('#btnSim')

        # --- 주변 소리: 실제 소리를 그려 보고(오프라인) 크기를 잰다. 귀로 들어 본 것은 아니다 ---
        lv = await ev("JSON.stringify([Amb.levels(0, 0, 500, false), Amb.levels(10, 90, 500, true), Amb.levels(10, 0, 500, true), Amb.levels(8, 90, 10, true)])"); lv = json.loads(lv)
        check('소리 크기: 서 있으면 조용, 달리면 바람·바퀴, 페달을 멈추면 프리휠, 아치 앞에서 박수', lv[0]['wind'] == 0 and lv[0]['tyre'] == 0 and lv[1]['wind'] > 0.1 and lv[1]['hub'] == 0 and lv[2]['hub'] > 0 and lv[3]['clap'] > 0.2 and lv[1]['clap'] == 0, lv)
        a = await ev("""(async () => { const out = {}; for (const [name, L] of [['달릴 때', Amb.levels(11, 90, 500, true)], ['아치 앞', Amb.levels(9, 0, 5, true)], ['서 있을 때', Amb.levels(0, 0, 500, true)]]) {
            const c = new OfflineAudioContext(1, 44100 * 2, 44100), g = Amb.build(c); for (const k of ['wind', 'tyre', 'hub', 'clap']) g[k].g.gain.value = L[k];
            const d = (await c.startRendering()).getChannelData(0); let pk = 0, sq = 0; for (let i = 0; i < d.length; i++) { const v = Math.abs(d[i]); if (v > pk) pk = v; sq += v * v; } out[name] = [+pk.toFixed(3), +Math.sqrt(sq / d.length).toFixed(4)]; } return out; })()""")
        check('소리가 실제로 나고(무음 아님) 찢어지지 않음(최대 0.9 아래), 서 있으면 무음', 0.01 < a['달릴 때'][1] and a['달릴 때'][0] < 0.9 and 0.01 < a['아치 앞'][1] and a['아치 앞'][0] < 0.9 and a['서 있을 때'][0] == 0, a)
        await ev("Store.d.settings.sound = true; Store.d.settings.amb = true; Store.d.settings.voice = false; 0"); await pg.click('[data-mode="free"]'); await pg.click('#btnStart'); await pg.wait_for_selector('#ride:not(.hidden)', timeout=60000)
        await ev("Sensors.simAuto = true; Game.timeScale = 8; 0"); await pg.wait_for_function('Game.ride.t > 18', timeout=60000)
        s = await ev("({ made: !!Amb.g, state: Amb.g && Amb.g.ctx.state, wind: Amb.lv.wind, v: Game.ride.v })")
        check('달리는 동안 주변 소리가 켜짐', s['made'] and s['wind'] > 0.02, s)
        await pg.click('#btnMenu'); await pg.wait_for_timeout(150); check('일시정지하면 줄임', await ev("Amb.muted === true"))
        await pg.click('#btnSound'); await pg.click('#btnResume'); await pg.wait_for_timeout(300); check('소리를 끄면 주변 소리도 꺼짐', await ev("Amb.muted === true && !Amb.on()"))
        await pg.click('#btnMenu'); await pg.click('#btnEnd'); await pg.wait_for_selector('#summary:not(.hidden)')
        check('오류 없음', not errs, errs[:4]); await b.close()
    print('\n' + ('모두 통과' if not fails else '실패 ' + str(len(fails)) + '건')); sys.exit(1 if fails else 0)
asyncio.run(main())
