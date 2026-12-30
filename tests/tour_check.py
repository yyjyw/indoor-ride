# 스테이지 투어 검사: 고르기 → 스테이지 출발(코스·바퀴·봇 세기) → 완주 기록(시간·보너스·점수) → 종합 순위·저지 → 중도 포기 → 투어 완주·업적 → 그만두기
#   python tests/tour_check.py
import asyncio, os, sys, pathlib, json
from playwright.async_api import async_playwright
ROOT = pathlib.Path(__file__).resolve().parent.parent
SHOTS = ROOT / 'tests' / 'shots'; SHOTS.mkdir(exist_ok=True)
fails = []
def check(name, ok, info=''):
    print(('PASS ' if ok else 'FAIL ') + name + ('' if ok else '  ' + str(info)[:600]))
    if not ok: fails.append(name)

async def main():
    async with async_playwright() as p:
        b = await p.chromium.launch(executable_path=os.environ.get('CHROME') or None, headless=True, args=['--no-sandbox', '--allow-file-access-from-files', '--ignore-gpu-blocklist', '--use-angle=d3d11', '--enable-gpu'])
        pg = await b.new_page(viewport={'width': 1280, 'height': 800}); errs = []
        pg.on('console', lambda m: errs.append(m.text[:300]) if m.type == 'error' else None); pg.on('pageerror', lambda e: errs.append('PAGEERROR ' + str(e)))
        pg.on('dialog', lambda d: asyncio.ensure_future(d.accept()))
        ev = pg.evaluate
        await pg.goto((ROOT / 'index.html').as_uri()); await ev('localStorage.clear()'); await pg.reload(); await pg.wait_for_timeout(400)
        await ev("R.lock3d = true; Store.d.settings.gfx = '2d'; Store.d.settings.sound = false; Store.d.settings.amb = false; Store.d.settings.quest = false; Store.d.settings.ftp = 200; Store.d.settings.ftpSet = true; 0")
        await pg.click('[data-mode="free"]'); await pg.click('[data-route="river"]')
        if await ev("Sensors.src !== 'sim'"): await pg.click('#btnSim')
        check('투어가 없을 때 두 가지 투어를 고를 수 있음', await ev("document.querySelectorAll('#tourBox [data-tour]').length") == 2)
        await pg.click('#tourBox [data-tour="mini"]')
        check('미니 투어: 스테이지 4개와 출발 버튼', await ev("document.querySelectorAll('#tourBox .t-st').length") == 4 and '스테이지 1 출발' in await pg.inner_text('#btnTourGo') and await ev("Store.d.tour.id") == 'mini')

        async def go():
            await pg.click('#btnTourGo'); await pg.wait_for_selector('#ride:not(.hidden)', timeout=60000); await ev("Sensors.simAuto = false; 0")
        async def finish():
            await pg.wait_for_selector('#summary:not(.hidden)', timeout=120000); return await ev("Game.ride.res")
        async def last700(w): await pg.wait_for_function('Game.ride.total - Game.ride.dist < 700', timeout=120000); await ev(f'Sensors.simTarget = {w}; 0')      # 상대는 내 파워를 따라오므로 순위는 막판에 갈린다
        # --- 스테이지 1: 막판에 세게 밟아 우승 ---
        await go()
        r = await ev("({ rt: Game.ride.rt.id, laps: Game.ride.laps, mode: Game.ride.mode, tour: Game.ride.tour, f: Game.ride.bots.map(b => b.f), sm: Store.d.settings.mode, sr: Store.d.settings.route, jersey: Game.ride.jersey.c })")
        check('스테이지 1: 정해진 코스·바퀴 수의 레이스로 출발하고 내 설정은 그대로', r['rt'] == 'crit' and r['laps'] == 4 and r['mode'] == 'race' and r['tour']['i'] == 0 and r['sm'] == 'free' and r['sr'] == 'river', r)
        check('평지 스테이지: 스프린터(번개)는 세지고 클라이머(언덕왕)는 약해짐', 1.05 <= r['f'][7] <= 1.08 and 0.98 <= r['f'][4] <= 1.01, r['f'])
        await ev("Sensors.simTarget = 200; Game.timeScale = 40; 0"); await last700(420); res = await finish(); T = res.get('tour') or {}
        st = await ev("Store.d.tour.st")
        check('스테이지 1 우승: 순위·보너스 10초·포인트 25점 이상이 기록됨', T.get('place') == 1 and len(st) == 1 and abs(st[0]['tm'][8] - (res['time'] - 10)) < 0.2 and st[0]['pt'][8] >= 25 and T.get('gcPlace') == 1, [T, st, res['time']])
        check('봇 8명의 시간도 모두 기록됨', all(x > 0 for x in st[0]['tm']) and sum(st[0]['pt']) >= 25 + 20 + 16 + 13 + 10 + 8 + 6 + 4 + 2, st)
        check('결과 화면에 투어 카드', '스테이지 1 / 4' in await pg.inner_text('#summary') and '종합' in await pg.inner_text('#summary'))
        check('업적: 스테이지 우승', await ev("!!Store.d.ach.stage1"))
        await pg.screenshot(path=str(SHOTS / 'tour-summary.jpg'), type='jpeg', quality=84)
        await pg.click('[data-act="home"]')
        check('홈 화면: 1 스테이지 완료 표시와 종합 순위', await ev("document.querySelectorAll('#tourBox .t-st.done').length") == 1 and await ev("document.querySelectorAll('#tourBox .t-row').length") >= 3 and '스테이지 2 출발' in await pg.inner_text('#btnTourGo'))
        el = await pg.query_selector('#cardTour'); await el.scroll_into_view_if_needed(); await el.screenshot(path=str(SHOTS / 'tour-home.jpg'), type='jpeg', quality=86)

        # --- 스테이지 2: 중도 포기는 기록되지 않음 ---
        await go(); j = await ev("({ c: Game.ride.jersey.c, rt: Game.ride.rt.id })")
        check('종합 선두면 옐로 저지를 입고 출발', j['c'] == '#ffd60a' and j['rt'] == 'gyeongju', j)
        await ev("Sensors.simTarget = 150; Game.timeScale = 20; 0"); await pg.wait_for_function("Game.ride.dist > 600", timeout=30000)
        await ev("Game.snap(); 0"); live = await ev("JSON.parse(localStorage.getItem(Game.LIVE) || '{}').tour")
        check('이어 타기 저장에 스테이지 정보가 들어감', bool(live) and live.get('i') == 1, live)
        await pg.click('#btnMenu'); await pg.click('#btnEnd'); res = await finish()
        check('완주하지 않으면 스테이지가 기록되지 않음', (res.get('tour') or {}).get('fail') is True and await ev("Store.d.tour.st.length") == 1 and '완주해야' in await pg.inner_text('#summary'), res.get('tour'))
        await pg.click('[data-act="home"]')
        # --- 스테이지 2: 막판에 힘이 다해 꼴찌 ---
        await go(); await ev("Sensors.simTarget = 200; Game.timeScale = 40; 0"); await last700(25); res = await finish(); T = res.get('tour') or {}
        st = await ev("Store.d.tour.st")
        check('스테이지 2 꼴찌: 9위로 기록되고 구간 점수는 봇들이 나눠 가짐', T.get('place') == 9 and len(st) == 2 and st[1]['pt'][8] == 2 and (sum(st[1]['pt']) > 104 or sum(st[1]['km']) > 0), [T, st[1]])
        s = await ev("Tour.standings()")
        check('종합 순위는 시간 합으로', abs(s['rows'][8]['t'] - (st[0]['tm'][8] + st[1]['tm'][8])) < 0.2 and s['gc'][0]['t'] <= s['gc'][1]['t'], s['gc'][:3])
        await pg.click('[data-act="home"]')
        # --- 스테이지 3·4: 끝 가까이 옮겨서 빨리 끝낸다 ---
        for k in (3, 4):
            await go(); typ = await ev("Game.ride.tour.type")
            if k == 4: check('산악 스테이지: 클라이머(언덕왕)가 세짐', typ == 'mountain' and 1.02 <= await ev("Game.ride.bots[4].f") <= 1.05, [typ, await ev("Game.ride.bots[4].f")])
            await ev("Sensors.simTarget = 300; Game.timeScale = 30; 0"); await pg.wait_for_function("Game.ride.started && Game.ride.t > 5", timeout=20000)
            await ev("(() => { const r = Game.ride, z = r.total - 500; r.dist = z; r.bots.forEach((b, i) => { b.pos = z - 20 - i * 12; }); })()")
            res = await finish(); T = res.get('tour') or {}
            if k == 3: await pg.click('[data-act="home"]')
        check('마지막 스테이지 뒤 투어가 끝나고 기록에 남음', T.get('last') is True and bool(T.get('final')) and await ev("Store.d.tour") is None and await ev("Store.d.tours.length") == 1 and await ev("Store.d.tours[0].gc") == T['gcPlace'], T)
        check('결과 화면에 투어 완주', '미니 투어 완주' in await pg.inner_text('#summary'))
        check('업적: 완주자', await ev("!!Store.d.ach.tour1"))
        await pg.screenshot(path=str(SHOTS / 'tour-final.jpg'), type='jpeg', quality=84)
        await pg.click('[data-act="home"]')
        check('홈 화면: 지난 투어 결과와 새 투어 고르기', '지난 투어' in await pg.inner_text('#tourBox') and await ev("document.querySelectorAll('#tourBox [data-tour]').length") == 2)
        # --- 그만두기, 보통 레이스에는 영향 없음 ---
        await pg.click('#tourBox [data-tour="grand"]'); check('그랜드 투어: 스테이지 7개', await ev("document.querySelectorAll('#tourBox .t-st').length") == 7)
        await pg.click('[data-mode="race"]'); await pg.click('#btnStart'); await pg.wait_for_selector('#ride:not(.hidden)', timeout=60000)
        check('투어 중에도 보통 레이스는 투어와 무관', await ev("Game.ride.tour == null && Game.ride.rt.id === 'river'"))
        await pg.click('#btnMenu'); await pg.click('#btnEnd'); await finish(); await pg.click('[data-act="home"]')
        check('보통 레이스는 스테이지로 기록되지 않음', await ev("Store.d.tour.st.length") == 0)
        await pg.click('#btnTourQuit'); await pg.wait_for_timeout(300)
        check('투어 그만두기', await ev("Store.d.tour") is None and await ev("document.querySelectorAll('#tourBox [data-tour]').length") == 2)
        # --- 화질 직접 고르기 (고급 3D 의 시작 단계) ---
        await ev("Store.d.settings.gfx = '3d'; UI.renderHome(); 0"); await pg.click('[data-mode="free"]')
        got = {}
        for gq, lv in [('light', 3), ('smooth', 2), ('best', 0)]:
            await pg.evaluate("document.getElementById('cardSet').open = true"); await pg.click(f'#gqRow [data-gq="{gq}"]'); await pg.click('#btnStart'); await pg.wait_for_selector('#ride:not(.hidden)', timeout=60000); await pg.wait_for_timeout(1500)
            got[gq] = await ev("({ t3: R.t3, q: R.qH, set: Store.d.settings.gq })")
            await pg.click('#btnMenu'); await pg.click('#btnEnd'); await finish(); await pg.click('[data-act="home"]')
        if all(v['t3'] for v in got.values()): check('화질 설정: 가볍게 3 · 부드럽게 2 · 선명하게 0 단계로 시작', got['light']['q'] == 3 and got['smooth']['q'] == 2 and got['best']['q'] == 0, got)
        else: print('SKIP 고급 3D 가 켜지지 않아 화질 검사를 건너뜀', got)
        await pg.evaluate("document.getElementById('cardSet').open = true"); await pg.click('#gqRow [data-gq=""]'); check('화질 설정: 자동으로 되돌림', await ev("Store.d.settings.gq") == '')
        check('콘솔 오류 없음', not errs, errs[:5])
        await b.close()
    print('\n' + ('모두 통과' if not fails else f'실패 {len(fails)}건: ' + ', '.join(fails)))
    sys.exit(1 if fails else 0)
asyncio.run(main())
