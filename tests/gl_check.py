# 가벼운 3D(WebGL, G3) 화면 검사 (고급 3D 는 three_check.py): 코스 8개에서 켜지는지, WebGL 이 없을 때·끊겼을 때·느릴 때·설정으로 껐을 때 2D 로 돌아가는지
# 사용법: python tests/gl_check.py   (크롬 지정: 환경변수 CHROME)
import asyncio, os, sys, pathlib
from playwright.async_api import async_playwright
ROOT = pathlib.Path(__file__).resolve().parent.parent
(ROOT / 'tests' / 'shots').mkdir(exist_ok=True)
CHROME = os.environ.get('CHROME')
LAUNCH = dict(args=['--no-sandbox', '--allow-file-access-from-files', '--enable-unsafe-swiftshader', '--ignore-gpu-blocklist'], **({'executable_path': CHROME} if CHROME else {}))
URL = (ROOT / 'index.html').as_uri()
fails = []
def check(name, ok, detail=''):
    print(('PASS  ' if ok else 'FAIL  ') + name + (('   -> ' + str(detail)) if detail != '' else ''))
    if not ok: fails.append(name)

async def start(pg, route, mode='free'):
    await pg.click(f'[data-mode="{mode}"]'); await pg.evaluate("UI.allWo = UI.allRt = true; UI.renderHome()"); await pg.click(f'[data-route="{route}"]')
    if await pg.evaluate("Sensors.src !== 'sim'"): await pg.click('#btnSim')
    await pg.click('#btnStart'); await pg.wait_for_selector('#ride:not(.hidden)', timeout=60000)
    assert await pg.evaluate(f"Game.ride.rt.id === '{route}' && !Game.ride.done"), '라이드가 시작되지 않음: ' + route
    await pg.evaluate('R.lock3d = true; Sensors.simAuto = true; Game.timeScale = 12')

async def home(pg):
    await pg.evaluate('Game.timeScale = 1')
    if not await pg.evaluate("Game.ride.done"): await pg.click('#btnMenu'); await pg.click('#btnEnd')
    for _ in range(40):      # 짧게 타고 끝내면 결과 화면 없이 바로 홈으로 간다
        if await pg.evaluate("!document.getElementById('home').classList.contains('hidden')"): return
        if await pg.evaluate("!document.getElementById('summary').classList.contains('hidden')"): await pg.click('[data-act="home"]'); return
        await pg.wait_for_timeout(100)

async def main():
    async with async_playwright() as p:
        b = await p.chromium.launch(**LAUNCH)
        pg = await b.new_page(viewport={'width': 1280, 'height': 800}); errs = []
        pg.on('pageerror', lambda e: errs.append(str(e))); pg.on('console', lambda m: errs.append(m.text) if m.type == 'error' else None)
        await pg.goto(URL); await pg.wait_for_timeout(300)
        await pg.evaluate("Store.d.settings.gfx = 'lite'; Store.save()")      # 이 검사는 가벼운 3D 를 본다
        routes = await pg.evaluate("ROUTE_DEFS.map(d => d.id)")
        slow = []
        for rid in routes:
            await start(pg, rid)
            try: await pg.wait_for_function('Game.ride.dist > 35 && G3.quads > 0', timeout=60000)      # PC 가 바쁘면 1.5초로는 모자란다
            except Exception: pass
            await pg.wait_for_timeout(400)
            st = await pg.evaluate("({rt: Game.ride.rt.id, g3: R.g3, quads: G3.quads, fint: +R.fint.toFixed(1), ms: +R.ms.toFixed(1), d: Math.round(Game.ride.dist)})")
            check(f'3D 켜짐·주행: {rid}', st['g3'] and st['d'] > 30 and st['quads'] > 0, st)
            if st['fint'] > 34: slow.append((rid, st['fint']))
            await pg.screenshot(path=str(ROOT / 'tests' / 'shots' / f'gl-check-{rid}.jpg'), type='jpeg', quality=72)
            await home(pg)
        print('INFO  프레임 간격이 34 ms 를 넘은 코스:', slow or '없음')
        # 느릴 때: 해상도 낮춤 → 2D
        await start(pg, 'river'); await pg.wait_for_timeout(400)
        w0 = await pg.evaluate('R.c3.width')
        await pg.evaluate('R.lock3d = false; R.fint = 1e6'); await pg.wait_for_timeout(3500)
        check('느리면 먼저 3D 해상도를 낮춤', await pg.evaluate('R.q3 === 1 && R.g3 && R.c3.width < %d' % w0), await pg.evaluate('R.c3.width'))
        await pg.evaluate('R.fint = 1e6'); await pg.wait_for_timeout(3500)
        check('그래도 느리면 2D 로 돌아가 계속 달림', await pg.evaluate("!R.g3 && R.c3.style.display === 'none' && Game.ride.dist > 0"))
        d1 = await pg.evaluate('Game.ride.dist'); await pg.wait_for_timeout(500)
        check('2D 로 바뀐 뒤에도 진행', await pg.evaluate('Game.ride.dist') > d1)
        await home(pg)
        # 설정으로 2D
        await pg.evaluate("Store.d.settings.gfx = '2d'; Store.save()")
        await start(pg, 'alpine'); await pg.wait_for_timeout(600)
        check('설정이 2D 면 3D 를 켜지 않음', await pg.evaluate('!R.g3 && Game.ride.dist > 0'))
        await home(pg); await pg.evaluate("Store.d.settings.gfx = 'lite'; Store.save()")
        # 홈 화면 체크박스와 일시정지 메뉴의 전환 버튼
        await pg.evaluate("document.getElementById('cardSet').open = true"); await pg.uncheck('#optGfx'); check('홈 화면 「3D 그래픽」을 끄면 설정이 2D', await pg.evaluate("Store.d.settings.gfx === '2d'"))
        await start(pg, 'namsan'); await pg.wait_for_timeout(400)
        g0 = await pg.evaluate('R.g3 || R.t3'); await pg.evaluate('Game.timeScale = 1'); await pg.click('#btnMenu')
        lab0 = await pg.inner_text('#btnGfx'); await pg.click('#btnGfx'); lab1 = await pg.inner_text('#btnGfx'); await pg.click('#btnResume'); await pg.wait_for_timeout(500)
        d1 = await pg.evaluate('Game.ride.dist'); await pg.wait_for_timeout(500)
        check('달리는 중 메뉴에서 2D → 고급 3D 로 바꿔 계속 달림', (not g0) and '2D' in lab0 and '고급 3D' in lab1 and await pg.evaluate("R.t3 && !R.g3 && Store.d.settings.gfx === '3d'") and await pg.evaluate('Game.ride.dist') > d1, [lab0, lab1])
        await pg.click('#btnMenu'); await pg.click('#btnGfx'); lab2 = await pg.inner_text('#btnGfx'); await pg.click('#btnResume'); await pg.wait_for_timeout(500)
        d1 = await pg.evaluate('Game.ride.dist'); await pg.wait_for_timeout(500)
        check('다시 누르면 고급 3D → 가벼운 3D', '가벼운 3D' in lab2 and await pg.evaluate("R.g3 && !R.t3 && Store.d.settings.gfx === 'lite'") and await pg.evaluate('Game.ride.dist') > d1, lab2)
        await pg.click('#btnMenu'); await pg.click('#btnGfx'); lab3 = await pg.inner_text('#btnGfx'); await pg.click('#btnResume'); await pg.wait_for_timeout(300)
        check('한 번 더 누르면 2D', lab3.strip().endswith('2D') and await pg.evaluate("!R.g3 && !R.t3 && Store.d.settings.gfx === '2d'"), lab3)
        await home(pg); await pg.evaluate("document.getElementById('cardSet').open = true"); await pg.check('#optGfx'); check('홈 화면에서 다시 켜면 설정이 3D', await pg.evaluate("Store.d.settings.gfx === '3d'"))
        await pg.evaluate("Store.d.settings.gfx = 'lite'; Store.save()")
        # 컨텍스트가 끊겼을 때
        await start(pg, 'hills'); await pg.wait_for_timeout(500)
        ok3 = await pg.evaluate('R.g3')
        await pg.evaluate("G3.gl.getExtension('WEBGL_lose_context').loseContext()"); await pg.wait_for_timeout(600)
        d1 = await pg.evaluate('Game.ride.dist'); await pg.wait_for_timeout(400)
        check('WebGL 이 끊기면 2D 로 돌아가 계속 달림', ok3 and await pg.evaluate('!R.g3') and await pg.evaluate('Game.ride.dist') > d1)
        check('콘솔 오류 없음', not [e for e in errs if 'CONTEXT_LOST' not in e and 'context' not in e.lower()], errs[:4])
        await pg.close()
        # WebGL 을 아예 못 쓰는 브라우저
        pg = await b.new_page(viewport={'width': 1280, 'height': 800}); errs2 = []
        pg.on('pageerror', lambda e: errs2.append(str(e)))
        await pg.add_init_script("const gc = HTMLCanvasElement.prototype.getContext; HTMLCanvasElement.prototype.getContext = function (t, o) { return /webgl/.test(t) ? null : gc.call(this, t, o); };")
        await pg.goto(URL); await pg.wait_for_timeout(300)
        await start(pg, 'jeju')
        try: await pg.wait_for_function('Game.ride.dist > 30', timeout=30000)      # PC 가 바쁘면 1초로는 모자란다
        except Exception: pass
        v = await pg.evaluate('({ g3: !!R.g3, t3: !!R.t3, no3d: !!R.no3d, noT3: !!R.noT3, dist: Math.round(Game.ride.dist) })')
        check('WebGL 이 없으면 처음부터 2D 로 달림', not v['g3'] and not v['t3'] and v['no3d'] and v['noT3'] and v['dist'] > 20, (v, errs2[:3]))
        check('WebGL 없는 브라우저에서 오류 없음', not errs2, errs2[:3])
        await b.close()
    print('\n' + ('모두 통과' if not fails else '실패 %d건: %s' % (len(fails), ', '.join(fails))))
    sys.exit(1 if fails else 0)
asyncio.run(main())
