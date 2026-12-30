# 홈 화면의 대문(고른 코스의 큰 사진): 모드·코스 넘기기·밀기·내 코스·사진을 못 받았을 때·출발 덮개
#   python tests/hero_check.py
import asyncio, os, pathlib, sys
from playwright.async_api import async_playwright
ROOT = pathlib.Path(__file__).resolve().parent.parent; bad = 0

def check(name, ok, extra=''):
    global bad; bad += 0 if ok else 1; print(('PASS  ' if ok else 'FAIL  ') + name + ('' if ok else '   → ' + str(extra)), flush=True)

GPX = '<?xml version="1.0"?><gpx><trk><name>동네 한 바퀴</name><trkseg>' + ''.join(f'<trkpt lat="{37.5 + i * 0.0002:.5f}" lon="127.0"><ele>{20 + (i % 40):.0f}</ele></trkpt>' for i in range(200)) + '</trkseg></trk></gpx>'

async def main():
    async with async_playwright() as p:
        b = await p.chromium.launch(args=['--allow-file-access-from-files'], executable_path=os.environ.get('CHROME') or None); errs = []

        async def page(w, h, touch=False, block=None):
            c = await b.new_context(viewport={'width': w, 'height': h}, has_touch=touch); pg = await c.new_page(); pg.on('pageerror', lambda e: errs.append(str(e)))
            if block: await pg.route(block, lambda r: r.abort())
            await pg.goto((ROOT / 'index.html').as_uri()); await pg.wait_for_function("document.getElementById('heroName').textContent"); return pg
        pg = await page(1280, 800); ev = pg.evaluate; txt = lambda i: ev(f"document.getElementById('{i}').textContent")
        pic = lambda q=None: ev("(document.querySelector('.hero-pic.on').style.backgroundImage.match(/thumbs\\/([\\w-]+)\\.jpg/g) || []).join(' ')")
        n = await ev('ROUTE_DEFS.length'); first = await ev('ROUTE_DEFS[0].name'); last = await ev(f'ROUTE_DEFS[{n - 1}].name')
        await ev("Store.d.settings.route = ROUTE_DEFS[0].id; UI.renderHome(); 0")
        check('고른 코스의 이름과 큰 사진', await txt('heroName') == first and await pic() == 'thumbs/river-l.jpg thumbs/river.jpg', [await txt('heroName'), await pic()])
        await pg.click('[data-hero="-1"]'); check('처음에서 앞으로 넘기면 마지막 코스, 아래 목록과 출발 단추도 같이 바뀐다', await txt('heroName') == last and last in await txt('btnStart') and await ev('Store.d.settings.route === ROUTE_DEFS[ROUTE_DEFS.length - 1].id') and last in await ev("document.querySelector('.route.on').textContent"), await txt('heroName'))
        await pg.click('[data-hero="1"]'); check('다시 뒤로 넘기면 처음 코스', await txt('heroName') == first and await txt('heroPos') == f'1 / {n}')
        await pg.click('[data-hm="workout"]'); check('워크아웃 모드: 워크아웃 이름과 단계 막대', await txt('heroName') == await ev('WORKOUTS.find(w => w.id === Store.d.settings.workout).name') and await ev("document.querySelectorAll('#heroProf .wo-bars i').length") > 1 and await ev("document.querySelector('#modeTabs .on').dataset.mode") == 'workout')
        await pg.click('[data-hm="race"]'); await ev("Store.d.settings.laps = 2; Store.d.ghosts[Store.d.settings.route + ':2' + easeTag(Store.d.settings.ease)] = { time: 1234, sp: [] }; UI.renderHome(); 0"); t = await txt('heroNum'); check('레이스: 바퀴 수를 곱한 거리와 최고 기록', '2바퀴' in t and '최고 기록 20:34' in t, t)
        r = await ev("(g => { const r = Gpx.add(g, 'a.gpx'); UI.renderHome(); return r.err || r.def.id; })(" + repr(GPX) + ")"); await ev(f"Store.d.settings.route = '{r}'; UI.renderHome(); 0"); q = await pic(); check('내 코스: 풍경이 같은 코스의 사진', q.count('thumbs/') == 2 and await txt('heroPos') == f'{n + 1} / {n + 1}', [r, q])
        check('코스 목록의 단추 수는 그대로(대문 단추는 따로 센다)', await ev("document.querySelectorAll('[data-route]').length") == n + 1)
        await ev("Store.d.settings.route = 'jeju'; UI.renderHome(); 0"); await ev("UI.cover(true, '제주', 'jeju'); 0"); check('출발 덮개에 그 코스의 사진', 'jeju-l.jpg' in await ev("document.getElementById('prep').style.backgroundImage") and await pg.is_visible('#prep')); await ev('UI.cover(false); 0')
        # 폰: 옆으로 밀어서 넘긴다. 아래위로 끄는 것은 화면 스크롤이다
        pg = await page(400, 860, True); ev = pg.evaluate; cdp = await pg.context.new_cdp_session(pg)
        async def drag(x0, y0, x1, y1):
            await cdp.send('Input.dispatchTouchEvent', {'type': 'touchStart', 'touchPoints': [{'x': x0, 'y': y0}]})
            for k in range(1, 9): await cdp.send('Input.dispatchTouchEvent', {'type': 'touchMove', 'touchPoints': [{'x': x0 + (x1 - x0) * k / 8, 'y': y0 + (y1 - y0) * k / 8}]}); await pg.wait_for_timeout(16)
            await cdp.send('Input.dispatchTouchEvent', {'type': 'touchEnd', 'touchPoints': []}); await pg.wait_for_timeout(120)
        a = await ev('Store.d.settings.route'); await drag(320, 180, 90, 190); c = await ev('Store.d.settings.route'); await drag(90, 180, 320, 175); d = await ev('Store.d.settings.route'); check('왼쪽으로 밀면 다음 코스, 오른쪽으로 밀면 앞 코스', c == await ev('ROUTE_DEFS[1].id') and a == d, [a, c, d])
        await drag(200, 300, 190, 80); await pg.wait_for_timeout(300); check('아래위로 끌면 코스는 그대로이고 화면이 움직인다', await ev('Store.d.settings.route') == d and await ev('scrollY') > 60, await ev('scrollY'))
        await ev('scrollTo(0, 0); 0')
        for w, h in ((400, 860), (360, 640), (780, 360), (800, 1280), (1280, 800)):
            await pg.set_viewport_size({'width': w, 'height': h}); bad_ = []
            for i in range(await ev('ROUTE_DEFS.length')):
                await ev(f"Store.d.settings.route = ROUTE_DEFS[{i}].id; Store.d.settings.laps = 4; Store.d.ghosts[ROUTE_DEFS[{i}].id + ':4' + easeTag(Store.d.settings.ease)] = {{ time: 7234, sp: [] }}; UI.renderHome(); 0")
                o = await ev("""() => { const B = q => document.querySelector(q).getBoundingClientRect(), hit = (a, b) => a.left < b.right - 1 && b.left < a.right - 1 && a.top < b.bottom - 1 && b.top < a.bottom - 1, H = B('#hero'), L = ['.hero-in .top', '.hero-txt', '.hero-ctl', '#heroProf'], out = [];
                  for (let i = 0; i < 4; i++) { const r = B(L[i]); if (r.top < H.top - 1 || r.bottom > H.bottom + 1 || r.right > innerWidth + 1) out.push(L[i] + ' 넘침'); for (let j = 0; j < i; j++) if (hit(r, B(L[j]))) out.push(L[i] + '×' + L[j]); } if (document.documentElement.scrollWidth > innerWidth) out.push('가로 넘침'); return out; }""")
                if o: bad_.append((i, o))
            check(f'{w}×{h}: 글자와 단추가 겹치거나 넘치지 않는다 (코스 전부, 긴 줄)', not bad_, bad_[:3])
        # 큰 사진을 못 받으면 작은 사진, 그것도 없으면 바탕색. 오류는 없다
        pg = await page(1280, 800, block='**/thumbs/*'); check('사진을 하나도 못 받아도 하늘색 바탕과 글자가 나온다', 'gradient' in await pg.evaluate("getComputedStyle(document.querySelector('.hero-pic.on')).backgroundImage") and await pg.is_visible('#heroName'))
        # 투어 스테이지로 처음 출발할 때도 그 코스의 사진이 깔린다
        await pg.evaluate("Tour.begin('mini'); Object.assign(Store.d.settings, { sound: false }); UI.renderHome(); 0"); s = await pg.evaluate("Tour.def(Tour.cur()).stages[Tour.next()].route")
        await pg.evaluate("Sensors.src !== 'sim' && document.getElementById('btnSim').click(); 0"); await pg.click('#btnTourGo'); g = await pg.evaluate("document.getElementById('prep').style.backgroundImage"); check('투어 첫 출발의 덮개도 그 스테이지의 사진', s + '-l.jpg' in g, [s, g[:120]])
        await pg.wait_for_function('!!Game.ride && !UI.prep', timeout=60000); check('출발한다', await pg.evaluate('Game.ride.rt.def.id') == s)
        check('오류 없음', not errs, errs[:3]); await b.close()

asyncio.run(main()); sys.exit(1 if bad else 0)
