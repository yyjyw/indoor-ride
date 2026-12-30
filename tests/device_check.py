# 기기 배려: 배터리 아끼기(초당 30장)와 기기 배터리 경고, 태블릿에서 출발할 때 전체 화면, 페달 배터리 경고
# 배터리는 가짜 값, 전체 화면은 PC 크롬에 터치 조건을 준 것이라 실제 기기 검증이 아니다.
# 사용법: python tests/device_check.py   (크롬 지정: 환경변수 CHROME)
import asyncio, os, pathlib, sys
from playwright.async_api import async_playwright
ROOT = pathlib.Path(__file__).resolve().parent.parent; fails = []
def check(name, ok, info=''):
    print(('PASS  ' if ok else 'FAIL  ') + name + (('   → ' + str(info)[:300]) if info != '' else ''))
    if not ok: fails.append(name)

BATT = '''(() => { const b = window.__b = new EventTarget(); b.level = 0.5; b.charging = false; navigator.getBattery = async () => b; window.__set = (l, c) => { b.level = l; if (c !== undefined) b.charging = c; b.dispatchEvent(new Event('levelchange')); }; })();'''
COUNT = "(() => { window.__n = 0; const f = R.frame; R.frame = function (v) { __n++; return f.call(this, v); }; window.__fps = async s => { const a = __n, t = performance.now(), g = Game.ride.t; await new Promise(r => setTimeout(r, s * 1000)); const d = (performance.now() - t) / 1000; return [+((__n - a) / d).toFixed(1), +((Game.ride.t - g) / d).toFixed(3)]; }; })(); 0"

async def main():
    async with async_playwright() as p:
        b = await p.chromium.launch(executable_path=os.environ.get('CHROME') or None, headless=True, args=['--no-sandbox', '--allow-file-access-from-files', '--ignore-gpu-blocklist', '--use-angle=d3d11', '--enable-gpu']); errs = []
        async def page(js, batt=True, init='', **kw):
            c = await b.new_context(viewport={'width': 1000, 'height': 640}, **kw); q = await c.new_page(); q.on('pageerror', lambda e: errs.append(str(e))); q.on('console', lambda m: errs.append(m.text[:200]) if m.type == 'error' else None)
            if batt: await q.add_init_script(BATT)
            if init: await q.add_init_script(init)
            await q.goto((ROOT / 'index.html').as_uri()); await q.wait_for_timeout(300); await q.evaluate("Sensors.useSim(true); Object.assign(Store.d.settings, { sound: false, quest: false, mode: 'free', route: 'river' }); " + js + "; UI.renderHome(); 0"); return c, q
        async def go(q): await q.click('#btnStart'); await q.wait_for_function('!!Game.ride && !UI.prep && !Game.warm && Game.ride.t > 0.5', timeout=60000)

        # 1) 배터리 아끼기: 2D 화면(가벼워서 PC 에서는 초당 60장이 나온다)으로 장수를 센다
        c, q = await page("Store.d.settings.gfx = '2d'"); await q.evaluate(COUNT); await go(q); a = await q.evaluate('__fps(2)')
        await q.evaluate("Store.d.settings.eco = true; 0"); e = await q.evaluate('__fps(2)'); check('배터리 아끼기: 초당 30장쯤으로 줄고 시간은 그대로 간다', a[0] > e[0] * 1.3 and 20 <= e[0] <= 33 and abs(e[1] - 1) < 0.08, (a, e)); await q.evaluate("Store.d.settings.eco = false; 0")
        # 1-2) 초당 120번 바뀌는 화면은 60장만, 90번짜리는 그대로(시간은 그대로 간다)
        HZ = '''{ const T0 = performance.now(), H = 1000 / %d; let q = [], n = 0; const c = new MessageChannel(), run = () => { const k = Math.floor((performance.now() - T0) / H); if (k > n) { n = k; window.__tk = (window.__tk || 0) + 1; const l = q; q = []; for (const f of l) f(T0 + k * H); } c.port2.postMessage(0); }; c.port1.onmessage = run; run(); window.requestAnimationFrame = f => { q.push(f); return 1; }; }'''
        async def hz(n):
            c, q = await page("Store.d.settings.gfx = '2d'", init=HZ % n); await q.evaluate(COUNT); await go(q); f = await q.evaluate('(async () => { const a = __tk, d = Game.drawn, f = await __fps(2.5); return [...f, +((Game.drawn - d) / (__tk - a)).toFixed(2)]; })()'); await c.close(); return f      # [초당 장수, 시간의 빠르기, 화면이 바뀐 횟수 가운데 그린 비율]
        h120, h90 = [await hz(n) for n in (120, 90)]; check('초당 120번 바뀌는 화면에서는 60장, 90번짜리는 다 그린다', h120[0] <= 63 and h120[2] < 0.75 and h90[2] > 0.95 and abs(h120[1] - 1) < 0.08, (h120, h90))
        # 1-3) 기기의 절전 모드: 화면이 초당 30장으로 묶인다. 느린 기기로 보고 해상도를 낮췄다가, 낮춰도 그대로면 되돌린다. 절전 모드가 풀리면 다시 보통 기준으로
        c3, q3 = await page("Store.d.settings.gfx = 'lite'", init=(HZ % 30).replace('H = 1000 / 30', "H = 1000 / 30, F = () => window.__fast ? 1000 / 60 : H").replace('/ H)', '/ F())').replace('k * H', 'k * F()').replace('if (k > n)', 'if (k !== n)'))
        await go(q3); await q3.wait_for_function('R.q3 === 1', timeout=15000); await q3.wait_for_function('R.cap30 && R.q3 === 0', timeout=15000); w = await q3.evaluate('[R.c3.width, R.W]'); await q3.wait_for_timeout(3500)
        check('초당 30장으로 묶인 화면: 가벼운 3D 의 해상도를 되돌리고 그대로 둔다', w[0] == w[1] and await q3.evaluate('R.g3 && R.cap30 && R.q3 === 0 && !R.fell'), (w, await q3.evaluate('+R.fint.toFixed(1)')))
        await q3.evaluate('window.__fast = true; 0'); await q3.wait_for_function('!R.cap30', timeout=9000); check('다시 빨라지면 묶임을 푼다', await q3.evaluate('R.g3 && R.q3 === 0'), await q3.evaluate('+R.fint.toFixed(1)')); await c3.close()

        # 2) 기기 배터리가 줄면
        T = "Game.toastQ.map(x => x.msg).concat(document.getElementById('toast') ? document.getElementById('toast').textContent : '').filter(x => /기기 배터리/.test(x))"
        check('50% 에서는 아무 말이 없다', not await q.evaluate('Batt.low') and await q.evaluate('Batt.said') == 1)
        await q.evaluate("window.__msg = []; { const f = Game.toast; Game.toast = function (m, k) { __msg.push(m); return f.call(this, m, k); }; } __set(0.19); 0"); m = await q.evaluate('__msg'); f = await q.evaluate('__fps(2)'); check('19%: 충전하라고 알리고 초당 30장으로', len(m) == 1 and '19%' in m[0] and '충전기' in m[0] and f[0] <= 33, (m, f))
        await q.evaluate("__set(0.18); __set(0.15); 0"); check('같은 단계에서는 다시 말하지 않는다', len(await q.evaluate('__msg')) == 1); await q.evaluate("__set(0.07); 0"); m = await q.evaluate('__msg'); check('7%: 한 번 더, 기록은 저장된다고 알린다', len(m) == 2 and '저장' in m[1], m[-1])
        f0 = f; await q.evaluate("__set(0.07, true); 0"); f = await q.evaluate('__fps(2)'); check('충전기를 꽂으면 원래대로', f[0] > f0[0] * 1.25 and not await q.evaluate('Batt.low'), f); await c.close()
        # 3) 고급 3D·가벼운 3D 에서 배터리 아끼기가 「느린 기기」로 오해받지 않는다
        async def keep(gfx, js):
            c, q = await page(f"Store.d.settings.gfx = '{gfx}'; Store.d.settings.eco = true"); await go(q); s0 = await q.evaluate(js); await q.wait_for_timeout(7000); s1 = await q.evaluate(js); f = await q.evaluate('+R.fint.toFixed(1)'); await c.close(); return s0, s1, f
        async def keep_ok(*a):      # PC 가 다른 일로 바빠 30장도 못 내면(간격 36 ms 넘음) 정말로 느린 것이라 내리는 게 맞다 → 다시 잰다
            for _ in range(4):
                r = await keep(*a)
                if r[0] == r[1] or r[2] < 36: break
            return r
        r3 = await keep_ok('3d', '[R.t3, R.qH, Store.d.settings.t3lv | 0]'); rl = await keep_ok('lite', '[R.g3, R.q3]'); check('고급 3D: 초당 30장이어도 화질 단계를 내리지 않는다', r3[0] == r3[1] and r3[0][0], r3); check('가벼운 3D: 해상도를 내리지 않는다', rl[0] == rl[1] and rl[0][0], rl)
        # 4) 배터리 값을 안 주는 브라우저
        c, q = await page("Store.d.settings.gfx = '2d'", batt=False); await q.evaluate("Batt.b = null; Batt.start(); Batt.check(); 0"); await go(q); check('배터리 값이 없어도 달린다', await q.evaluate('Game.ride.t') > 0.5)
        await q.evaluate("Object.assign(Sensors, { src: 'ble', pConn: true, pName: 'ASSIOMA', pBatt: 12 }); UI.renderSensors(); 0"); s = await q.evaluate("document.getElementById('sensorState').textContent"); await q.evaluate("Sensors.pBatt = 80; UI.renderSensors(); 0"); s2 = await q.evaluate("document.getElementById('sensorState').textContent"); check('페달 배터리 12% 면 충전하라고 한다(80% 는 조용)', '충전해' in s and '충전해' not in s2, s); await q.evaluate("Object.assign(Sensors, { src: 'sim', pConn: false }); 0"); check('PC 에서는 저절로 전체 화면이 되지 않고 설정도 안 보인다', await q.evaluate("!document.fullscreenElement && document.getElementById('fsRow').classList.contains('hidden')")); await c.close()
        # 5) 태블릿: 출발하면 전체 화면, 스스로 닫으면 다음부터는 안 켠다
        c, q = await page("Store.d.settings.gfx = '2d'; window.__or = []; ScreenOrientation.prototype.lock = function (t) { __or.push(t + (document.fullscreenElement ? '' : '(창)')); return Promise.resolve(); }; ScreenOrientation.prototype.unlock = function () { __or.push('풀기'); }", has_touch=True, is_mobile=True, device_scale_factor=1.5); await go(q); await q.wait_for_timeout(300)
        o = [await q.evaluate('__or[__or.length - 1]')]; await q.evaluate('Game.pause(true); 0'); o.append(await q.evaluate('__or[__or.length - 1]')); await q.evaluate('Game.pause(false); 0'); o.append(await q.evaluate('__or[__or.length - 1]')); check('달리는 동안 화면 방향을 붙잡고, 일시정지하면 푼다', o == ['landscape-primary', '풀기', 'landscape-primary'], o); check('태블릿: 출발하면 전체 화면', await q.evaluate('!!document.fullscreenElement'), await q.evaluate("matchMedia('(pointer: coarse)').matches"))
        await q.evaluate("document.exitFullscreen()"); await q.wait_for_timeout(300); await q.evaluate("Game.finish(false); 0"); await q.wait_for_selector('#summary:not(.hidden)', timeout=15000); check('끝나면 화면 방향을 푼다', await q.evaluate('__or[__or.length - 1]') == '풀기'); await q.click('[data-act="home"]')
        await q.evaluate("document.getElementById('cardSet').open = true; 0"); check('설정에 「출발할 때 전체 화면」이 보이고 켜져 있다', await q.is_visible('#fsRow') and await q.is_checked('#optFs')); await q.uncheck('#optFs')
        # 5-2) 달리다 화면을 닦아도 확대되거나 글자가 선택되지 않는다. 홈 화면의 확대, 일시정지 메뉴 밀기, 세기 막대 끌기는 그대로 된다
        d = await c.new_cdp_session(q)
        async def touch(kind, *pts): await d.send('Input.dispatchTouchEvent', {'type': kind, 'touchPoints': [{'x': x, 'y': y, 'id': n} for n, (x, y) in enumerate(pts)]})
        async def pinch(a, z, x=500, y=300):      # 두 손가락 사이를 2a → 2z 로
            await touch('touchStart', (x - a, y)); await touch('touchStart', (x - a, y), (x + a, y))
            for k in range(1, 13): m = a + (z - a) * k / 12; await touch('touchMove', (x - m, y), (x + m, y)); await q.wait_for_timeout(16)
            await touch('touchEnd', (x - z, y)); await touch('touchEnd'); await q.wait_for_timeout(250); return await q.evaluate('+visualViewport.scale.toFixed(2)')
        async def swipe(x, y0, y1):
            await touch('touchStart', (x, y0))
            for k in range(1, 11): await touch('touchMove', (x, y0 + (y1 - y0) * k / 10)); await q.wait_for_timeout(16)
            await touch('touchEnd'); await q.wait_for_timeout(300)
        h = await pinch(60, 220); await pinch(220, 40)
        await q.click('#btnStart'); await q.wait_for_function('Game.ride && !Game.ride.done && Game.ride.t > 0.5'); check('끄면 다음 출발에서는 켜지 않는다', not await q.evaluate('!!document.fullscreenElement')); z = await pinch(60, 220); await pinch(220, 40)
        await q.evaluate("window.__cm = null; document.addEventListener('contextmenu', e => { __cm = e.defaultPrevented; }); 0"); x, y = await q.evaluate("(() => { const r = document.createRange(); r.selectNodeContents(document.querySelector('.psub')); const b = r.getBoundingClientRect(); return [b.left + 10, b.top + b.height / 2]; })()"); await q.mouse.dblclick(x, y); sel = await q.evaluate('getSelection().toString()'); await q.mouse.click(x, y, button='right'); cm = await q.evaluate('__cm')
        x, y, w = await q.evaluate("(() => { const b = document.getElementById('simRange').getBoundingClientRect(); return [b.left, b.top + b.height / 2, b.width]; })()"); v0 = await q.evaluate('+simRange.value'); await touch('touchStart', (x + w * 0.2, y)); await touch('touchMove', (x + w * 0.5, y)); await touch('touchMove', (x + w * 0.8, y)); await touch('touchEnd'); await q.wait_for_timeout(150); v1 = await q.evaluate('+simRange.value')
        check('주행 화면은 두 손가락으로 벌려도 커지지 않고, 글자가 선택되거나 메뉴가 뜨지 않는다(홈 화면은 확대된다)', h > 1.5 and z == 1 and not sel and cm is True, (h, z, sel, cm)); check('세기 막대는 손가락으로 끌린다', v1 > v0, (v0, v1))
        await q.evaluate('Game.pause(true); 0'); await q.set_viewport_size({'width': 640, 'height': 190}); await q.wait_for_timeout(200); await swipe(320, 150, 60); check('낮은 화면의 일시정지 메뉴는 밀어서 내릴 수 있다', await q.evaluate("document.querySelector('.sheet').scrollTop") > 20, await q.evaluate("(s => [s.scrollTop, s.scrollHeight, s.clientHeight])(document.querySelector('.sheet'))"))
        await q.evaluate('Game.pause(false); 0'); await q.set_viewport_size({'width': 1000, 'height': 640}); await q.wait_for_timeout(200); await q.click('#btnFull'); await q.wait_for_timeout(300); check('주행 화면의 버튼으로는 켤 수 있다', await q.evaluate('!!document.fullscreenElement')); await c.close()
        check('오류 없음', not errs, errs[:3]); await b.close()
    print('\n' + ('모두 통과' if not fails else f'실패 {len(fails)}개: ' + ', '.join(fails))); sys.exit(1 if fails else 0)
asyncio.run(main())
