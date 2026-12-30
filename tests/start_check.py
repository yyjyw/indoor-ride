# 출발 장면(고급 3D): 기다리는 동안의 이름표와 구도, 밟으면 계기판이 켜지고 카메라가 내 뒤로 매끄럽게 이어지는지, 건너뛰기, 장면이 없어야 할 때
#   python tests/start_check.py [scene|cams|skip|other]   (크롬 지정: 환경변수 CHROME)
import asyncio, os, pathlib, sys
from playwright.async_api import async_playwright
ROOT = pathlib.Path(__file__).resolve().parent.parent; fails = []; errs = []

def check(name, ok, detail=''):
    print(('PASS  ' if ok else 'FAIL  ') + name + ('' if ok else '   → ' + str(detail)), flush=True)
    if not ok: fails.append(name)

# 카메라가 내 라이더에서 앞으로·옆으로·위로 몇 m 인지, 어느 쪽을 보는지(0 = 길 앞쪽, 180 = 뒤돌아봄)
POSE = """() => { const r = Game.ride, p = T3.at(r.dist, { }), c = T3.cam.position, dx = c.x + T3.ox - p.x, dz = c.z + T3.oz - p.z, fx = Math.sin(p.h), fz = -Math.cos(p.h), e = T3.cam.matrixWorld.elements, gx = -e[8], gz = -e[10];
  return { a: dx * fx + dz * fz, x: dx * Math.cos(p.h) + dz * Math.sin(p.h), h: c.y - p.y, yaw: Math.atan2(gx * fz - gz * fx, gx * fx + gz * fz) * -57.3, pitch: Math.asin(-e[9]) * 57.3, ini: !!r.ini, go: r.ini ? r.ini.go : -1 }; }"""

async def main():
    which = sys.argv[1:] or ['scene', 'cams', 'skip', 'other']
    async with async_playwright() as p:
        b = await p.chromium.launch(executable_path=os.environ.get('CHROME') or None, args=['--no-sandbox', '--allow-file-access-from-files', '--ignore-gpu-blocklist', '--use-angle=d3d11', '--enable-gpu'])

        async def page(set_='', w=1100, h=660, touch=False):
            c = await b.new_context(viewport={'width': w, 'height': h}, has_touch=touch); pg = await c.new_page(); pg.on('pageerror', lambda e: errs.append(str(e)))
            await pg.goto((ROOT / 'index.html').as_uri()); await pg.wait_for_function('!!document.getElementById("heroName").textContent')
            await pg.evaluate("() => { Object.assign(Store.d.settings, { sound: false, quest: false, gfx: '3d', gq: 'smooth', mode: 'race', route: 'river', ftp: 80, ftpSet: true }); Sensors.useSim(true); Sensors.simAuto = false; Sensors.simTarget = 0.4; " + set_ + "; UI.renderHome(); }"); return pg
        async def go(pg): await pg.click('#btnStart'); await pg.wait_for_function('!!Game.ride && !UI.prep && !Game.warm', timeout=90000); await pg.wait_for_timeout(150)
        vis = lambda pg, q: pg.evaluate("q => { const e = document.querySelector(q), s = getComputedStyle(e); return s.visibility !== 'hidden' && s.display !== 'none' && e.getBoundingClientRect().width > 0; }", q)

        async def scene():
            pg = await page("Store.d.settings.laps = 2; Store.d.ghosts['river:2' + easeTag(Store.d.settings.ease)] = { time: 1500, d: [1, 2, 3, 4, 5] }"); ev = pg.evaluate; await go(pg)
            t = await pg.inner_text('#iniBox'); check('기다리는 동안: 코스 이름표(바퀴 수를 곱한 거리, 선수 수, 최고 기록, 할 일)', all(s in t for s in ('레이스', '강변', '2바퀴', '선수 8명', '25:00', '페달을 밟으면')), t)
            check('계기판은 숨고 단추와 시뮬레이션 조절은 남는다', not await vis(pg, '.pbox') and not await vis(pg, '.pill') and not await vis(pg, '#riders') and not await vis(pg, '#toast') and await vis(pg, '#btnMenu') and await vis(pg, '#simRange'))
            o = await ev(POSE); n = await ev('T3.tags.length'); check('선수들 앞에서 뒤돌아본다', o['a'] > 10 and abs(abs(o['yaw']) - 180) < 25 and 0.8 < o['h'] < 2.2, o); check('선수들과 나의 이름이 보인다', n >= 6, n)
            await ev('Game.ride.ini.t = 11; 0'); await pg.wait_for_timeout(300); o = await ev(POSE); check('다음 구도: 가까이에서 나를 비춘다', 1.5 < o['a'] < 3.2 and abs(o['yaw']) > 90, o)
            await ev('Game.ride.ini.t = 17; 0'); await pg.wait_for_timeout(300); o = await ev(POSE); check('다음 구도: 뒤 높은 곳에서 달릴 길을 본다', o['a'] < -8 and abs(o['yaw']) < 12 and o['h'] > 3, o)
            check('기다리는 동안 시간과 거리는 가지 않는다', await ev('Game.ride.t === 0 && Game.ride.dist === 0'))
            # 밟는다: 장마다 카메라를 적어 두고 튀는 곳이 없는지 본다
            await ev("() => { Game.ride.ini.t = 5; window.__T = []; const f = R.frame; R.frame = function (v) { f.call(this, v); const o = (" + POSE + ")(); o.t = performance.now(); o.near = Math.min(...T3.riders.slice(1, 9).map((q, i) => { const b = Game.ride.bots[i]; return Math.hypot(b.pos - Game.ride.dist - o.a, b.x * ROAD_W - o.x); })); window.__T.push(o); }; Sensors.simTarget = 80; }")
            await pg.wait_for_function('Game.ride.started'); await pg.wait_for_timeout(700); check('밟으면 곧 계기판이 켜지고 이름표는 사라진다', await vis(pg, '.pbox') and await vis(pg, '.pill') and not await vis(pg, '#iniBox'))
            await pg.wait_for_function('!Game.ride.ini', timeout=20000); await pg.wait_for_timeout(500); T = await ev('__T'); T = [o for o in T if o['t'] > T[0]['t'] + 100]
            d = [(B['a'] - A['a'], B['x'] - A['x'], B['h'] - A['h'], ((B['yaw'] - A['yaw'] + 540) % 360) - 180, B['pitch'] - A['pitch'], B['go'] - A['go'] if A['go'] >= 0 and B['ini'] else 0, A['ini'], B['ini']) for A, B in zip(T, T[1:])]
            mv = [q for q in d if 0.004 < q[5]]; sp = max((q[0] ** 2 + q[1] ** 2 + q[2] ** 2) ** 0.5 / q[5] for q in mv); yr = max(abs(q[3]) / q[5] for q in mv);      # 빠르기는 장면의 시간으로 잰다(PC 가 바빠 한 장이 늦으면 벽시계로는 튄 것처럼 보인다)
            end = [q for q in d if q[6] and not q[7]][0]
            check('카메라가 선수들 옆을 지나 뒤로 간다(옆으로 3 m 넘게 비켜서)', min(o['x'] for o in T if -1 < o['a'] < 4) < -2.6 + 0 and T[0]['a'] > 9 and T[-1]['a'] < -6, [T[0]['a'], T[-1]['a'], min(o['x'] for o in T)])
            check('움직임이 튀지 않는다(초속 12 m, 초당 150° 아래)', len(mv) > 40 and sp < 12 and yr < 150, [len(mv), round(sp, 1), round(yr)]); check('선수를 뚫고 지나가지 않는다', min(o['near'] for o in T if o['ini']) > 1.2, min(o['near'] for o in T))
            check('평소 시점으로 이어질 때 끊기지 않는다', (end[0] ** 2 + end[1] ** 2 + end[2] ** 2) ** 0.5 < 0.12 and abs(end[3]) < 0.8 and abs(end[4]) < 0.6, [round(q, 3) for q in end[:6]])
            check('장면이 도는 동안에도 달린다', await ev('Game.ride.dist') > 4 and await ev('Game.ride.t') > 3, await ev('[Game.ride.dist, Game.ride.t]')); check('뒤를 보던 준비가 풀린다', await ev('T3.finB') == 0)

        async def cams():      # 고른 시점마다 이어지는 순간이 매끄러운가
            pg = await page(); out = []; await go(pg); await pg.evaluate("""() => { const f = R.frame; R.frame = function (v) { const was = window.__p, wi = !!(Game.ride && Game.ride.ini); f.call(this, v); const o = (""" + POSE + """)(); if (window.__was && !wi && was) window.__end = [o.a - was.a, o.x - was.x, o.h - was.h, ((o.yaw - was.yaw + 540) % 360) - 180, o.pitch - was.pitch]; window.__was = wi; window.__p = o;
                if (window.__hit) { const h = __hit; window.__hit = null; window.__late = [o.a - h.a, o.x - h.x, o.h - h.h, ((o.yaw - h.yaw + 540) % 360) - 180, o.ini]; } if (window.__stall && Game.ride.ini && Game.ride.ini.go - Game.ride.ini.hold > __stall) { window.__stall = 0; window.__hit = o; const e = performance.now() + 900; while (performance.now() < e); } }; }""")
            for route, mode in (('hills', 'race'), ('namsan', 'free')):
                for c in (0, 1, 2, 3, 5):
                    await pg.evaluate(f"() => {{ window.__end = null; Object.assign(Store.d.settings, {{ cam: {c}, route: '{route}', mode: '{mode}' }}); Game.running = false; Sensors.simTarget = 80; UI.show('home'); UI.startRide(); }}"); await pg.wait_for_function('Game.ride.ini && Game.ride.started && Game.ride.ini.go >= 0', timeout=60000)
                    await pg.evaluate('Game.ride.ini.t = 6; Game.ride.ini.hold = 0.1; 0'); await pg.wait_for_function('!!window.__end', timeout=20000); e = await pg.evaluate('__end')
                    if (e[0] ** 2 + e[1] ** 2 + e[2] ** 2) ** 0.5 > 0.2 or abs(e[3]) > 1.2 or abs(e[4]) > 1: out.append((route, c, [round(x, 2) for x in e]))
            check('시점 5가지 × 레이스·자유 라이드: 고른 시점에 매끄럽게 이어진다', not out, out)
            # 느린 기기에서는 한 장이 1초 가까이 늦기도 한다: 그래도 카메라가 건너뛰지 않고 멈춘 자리에서 이어 간다
            await pg.evaluate("() => { window.__end = window.__late = null; Object.assign(Store.d.settings, { cam: 0, route: 'river', mode: 'race' }); Game.running = false; Sensors.simTarget = 80; UI.show('home'); UI.startRide(); window.__stall = T3_INI.len * 0.5; }")
            await pg.wait_for_function('!!window.__late && !!window.__end', timeout=60000); l, e = await pg.evaluate('[__late, __end]'); far = lambda q: (q[0] ** 2 + q[1] ** 2 + q[2] ** 2) ** 0.5
            check('한 장이 0.9초 늦어도 카메라가 건너뛰지 않는다', far(l) < 1.3 and abs(l[3]) < 16 and l[4] and far(e) < 0.2 and abs(e[3]) < 1.2, [[round(x, 2) for x in l[:4]], l[4], [round(x, 2) for x in e]])

        async def skip():
            pg = await page(); ev = pg.evaluate; await go(pg)
            await pg.click('#btnMenu'); await pg.wait_for_timeout(200); await pg.click('#btnResume'); check('일시정지 단추를 눌러도 장면은 그대로', await ev('!!Game.ride.ini')); await pg.click('#simUp'); check('조절 단추를 눌러도 건너뛰지 않는다', await ev('!!Game.ride.ini || Game.ride.started')); await ev('Sensors.simTarget = 0.4; 0')
            pg = await page(); ev = pg.evaluate; await go(pg); await pg.mouse.click(700, 250); await pg.wait_for_timeout(500); o = await ev(POSE)
            check('기다리다 화면을 누르면 평소 화면과 안내 글', not o['ini'] and abs(o['a'] + 6.2) < 0.3 and await vis(pg, '.pbox') and '페달을 밟으면' in await pg.inner_text('#toast'), [o, await pg.inner_text('#toast')])
            pg = await page(); ev = pg.evaluate; await go(pg); await ev('Sensors.simTarget = 80; 0'); await pg.wait_for_function('Game.ride.started'); await pg.wait_for_timeout(500); await pg.keyboard.press('c'); await pg.wait_for_timeout(400); o = await ev(POSE)
            check('달리기 시작한 뒤 C 키: 장면을 끝내고 다음 시점으로', not o['ini'] and await ev('T3.camMode') == 1 and abs(o['a'] + 3.7) < 0.3, o)
            await ev("Game.ride.started = true; Game.ride.t = 200; Game.ride.dist = 900; Game.snap(); 0"); await pg.reload(); await pg.wait_for_function('!!document.getElementById("heroName").textContent'); await ev("Sensors.useSim(true); Sensors.simAuto = false; Sensors.simTarget = 80; UI.renderHome(); 0")
            await pg.click('#cardLive [data-live="go"]'); await pg.wait_for_function('!!Game.ride && !UI.prep && !Game.warm', timeout=90000); await pg.wait_for_timeout(300); check('이어 타기에는 출발 장면이 없다', await ev('!Game.ride.ini') and await vis(pg, '.pbox'))

        async def other():
            pg = await page("Store.d.settings.mode = 'workout'; Store.d.settings.workout = 'thr'"); await go(pg); t = await pg.inner_text('#iniBox'); o = await pg.evaluate(POSE); check('워크아웃: 이름과 처음 단계의 세기, 나 혼자 비춘다', '워크아웃' in t and await pg.evaluate("WORKOUTS.find(w => w.id === 'thr').name") in t and ' W' in t and 6 < o['a'] < 10 and o['x'] < 0, [t, o])
            pg = await page("Store.d.settings.mode = 'free'; Store.d.settings.route = 'hangang'"); await go(pg); t = await pg.inner_text('#iniBox'); check('자유 라이드: 동행 수', '자유 라이드' in t and '동행 3명' in t, t)
            pg = await page("Tour.begin('mini')"); await pg.click('#btnTourGo'); await pg.wait_for_function('!!Game.ride && !UI.prep && !Game.warm', timeout=90000); t = await pg.inner_text('#iniBox'); check('투어: 스테이지 번호', '미니 투어 · 스테이지 1' in t, t)
            pg = await page("Store.d.settings.gfx = 'lite'"); await go(pg); await pg.wait_for_timeout(400); check('가벼운 3D 에는 장면이 없고 안내 글이 나온다', await pg.evaluate('!Game.ride.ini && !R.t3') and await vis(pg, '.pbox') and '페달을 밟으면' in await pg.inner_text('#toast'))
            # 멈춰 서면 한 발을 땅에 딛고, 밟으면 올린다. 짧은 장면 동안에는 화질을 낮추는 기준을 너그럽게(초당 48장 → 22장) 잡는다
            pg = await page("Store.d.settings.gq = ''; Store.d.settings.t3lv = 1; { const f = R.lag; R.lag = function (lim, h) { window.__lim = lim; return f.call(this, lim, h); }; }"); await go(pg); ev = pg.evaluate
            o = await ev("[Game.ride.ft, ...Game.ride.bots.map(b => b.ft), window.__lim, R.qH > 2]"); check('기다리는 동안 모두 한 발을 딛고 있고, 화질 기준이 너그럽다', all(v == 1 for v in o[:-2]) and o[-2] == (60 if o[-1] else 45), o)
            await ev('Sensors.simTarget = 80; 0'); await pg.wait_for_function('Game.ride.started && Game.ride.ft === 0 && Game.ride.bots.every(b => b.ft === 0)', timeout=20000); await pg.wait_for_function('!Game.ride.ini', timeout=60000); await pg.wait_for_timeout(300)
            o = await ev('[window.__lim, R.qH, R.cap30]'); check('밟으면 발을 올리고, 장면이 끝나면 화질 기준이 돌아온다', o[0] == (40 if o[1] > 2 else 45 if o[2] else 21), o)
            await ev('Sensors.simTarget = 0; 0'); await pg.wait_for_function('Game.ride.power < 2', timeout=60000); await ev('Game.ride.v = 0.2; 0'); await pg.wait_for_function('Game.ride.ft === 1', timeout=60000); await ev('Sensors.simTarget = 90; 0'); await pg.wait_for_function('Game.ride.ft === 0 && Game.ride.v > 0.5', timeout=30000); check('달리다 멈추면 발을 딛고, 다시 밟으면 올린다', True)
            for w, h, ph in ((780, 360, True), (400, 860, True), (1280, 800, False)):
                pg = await page("Store.d.settings.route = 'gyeongju'; Store.d.settings.laps = 5; Store.d.ghosts['gyeongju:5' + easeTag(Store.d.settings.ease)] = { time: 7234, d: [1, 2, 3, 4, 5] }", w, h, ph); await go(pg)
                o = await pg.evaluate("""() => { const B = q => document.querySelector(q).getBoundingClientRect(), hit = (a, b) => a.left < b.right - 1 && b.left < a.right - 1 && a.top < b.bottom - 1 && b.top < a.bottom - 1, L = ['#iniTop', '#iniMain', '#iniSub', '#iniBox i', '#simCtl', '.btns'], out = [];
                  L.forEach((q, i) => { const r = B(q); if (r.left < -1 || r.right > innerWidth + 1 || r.bottom > innerHeight + 1 || r.top < -1) out.push(q + ' 화면 밖'); for (let j = 0; j < i; j++) if (hit(r, B(L[j]))) out.push(q + '×' + L[j]); }); if (B('#iniTop').top < innerHeight * 0.36) out.push('이름표가 너무 높다 ' + B('#iniTop').top); return out; }""")
                check(f'{w}×{h}: 이름표·조절·단추가 겹치거나 넘치지 않는다', not o, o)
                # 실제 파워미터일 때: 조절 막대 대신 지금 오는 값이 이름표에 나온다
                P = "document.getElementById('iniPow').textContent"; await pg.evaluate("() => { Sensors.src = 'ble'; Sensors.pConn = true; Sensors.raw = Sensors.cad = 0; Sensors.tData = Sensors.tCrank = 0; HUD.setup(Game.ride); HUD.intro(Game.ride); }"); await pg.wait_for_function(P + ".includes('쉬고 있어요')", timeout=9000)
                o = await pg.evaluate("() => { const B = q => document.querySelector(q).getBoundingClientRect(), a = B('#iniPow'), i = B('#iniBox i'), b = B('.btns'), out = []; if (a.width < 40 || a.left < -1 || a.right > innerWidth + 1 || a.bottom > innerHeight + 1 || a.top < i.bottom - 1) out.push('자리'); if (B('#iniTop').top < b.bottom && B('#iniMain').right > b.left && B('#iniTop').top < b.top) out.push('단추'); if (getComputedStyle(document.getElementById('simCtl')).display !== 'none') out.push('조절 막대'); return out.concat([[a.left, a.top, a.right, a.bottom].map(Math.round).join()]); }")
                if os.environ.get('SHOT'): await pg.wait_for_timeout(500); await pg.screenshot(path=str(ROOT / 'tests' / 'shots' / f'inip-{w}.jpg'), type='jpeg', quality=88)
                check(f'{w}×{h}: 파워미터가 조용하면 돌려 깨우라고 알리고, 글이 화면 안에 있다', len(o) == 1, o)
                if w == 1280:
                    await pg.evaluate("() => { Sensors.cad = 82; window.__k = setInterval(() => { Sensors.tData = Sensors.tCrank = Date.now(); }, 200); }"); await pg.wait_for_function(P + ".includes('0 W · 82 rpm')", timeout=9000); a1 = await pg.evaluate('!!HUD.dry && !Game.ride.started')
                    await pg.evaluate('HUD.dry -= 7000; 0'); await pg.wait_for_function(P + ".includes('영점 조정')", timeout=9000); await pg.evaluate('Sensors.raw = 60; 0'); await pg.wait_for_function('Game.ride.started', timeout=9000); await pg.wait_for_timeout(700)
                    check('페달은 도는데 파워가 안 오면 알려 주고, 파워가 오면 출발한다', a1 and not await vis(pg, '#iniBox') and await vis(pg, '.pbox')); await pg.evaluate('clearInterval(window.__k)')

        F = {'scene': scene, 'cams': cams, 'skip': skip, 'other': other}
        for i in range(0, len(which), 2): await asyncio.gather(*[F[k]() for k in which[i:i + 2]])
        check('오류 없음', not errs, errs[:3]); await b.close()
    print('모두 통과' if not fails else '실패: ' + ', '.join(fails))

asyncio.run(main()); sys.exit(1 if fails else 0)
