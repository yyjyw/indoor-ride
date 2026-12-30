# 옷차림(04d-kit.js): 선수마다 다른 모습, 내 라이더 꾸미기, 미리 보기를 켜고 끄기, 틀어진 설정, 이어 타기, 다른 화면에서도 달리기
# 사용법: python tests/kit_check.py   (크롬 지정: 환경변수 CHROME)
import asyncio, functools, http.server, threading
from playwright.async_api import async_playwright
from ble_mock import LAUNCH, ROOT
import gfx

fails = []
def check(name, ok, detail=''):
    print(('PASS  ' if ok else 'FAIL  ') + name + (('   → ' + str(detail)) if detail != '' else ''))
    if not ok: fails.append(name)

GO = "Sensors.useSim(true); Sensors.simTarget = 60; R.lock3d = true; Object.assign(Store.d.settings, { sound: false, quest: false, route: 'river', mode: 'race' }); UI.renderHome(); 0"

async def main():
    class Quiet(http.server.SimpleHTTPRequestHandler):
        def log_message(self, *a): pass
    http.server.ThreadingHTTPServer.request_queue_size = 64      # 기본 5 로는 PC 가 바쁠 때 연결이 거절된다
    srv = http.server.ThreadingHTTPServer(('127.0.0.1', 0), functools.partial(Quiet, directory=str(ROOT))); threading.Thread(target=srv.serve_forever, daemon=True).start()
    url = f'http://127.0.0.1:{srv.server_address[1]}/index.html'
    async with async_playwright() as p:
        b = await p.chromium.launch(**{**LAUNCH, 'args': ['--no-sandbox', '--allow-file-access-from-files', '--ignore-gpu-blocklist', '--use-angle=d3d11', '--enable-gpu']}); errs = []
        async def page(init=''):
            c = await b.new_context(viewport={'width': 1000, 'height': 700}); pg = await c.new_page(); pg.on('pageerror', lambda e: errs.append(str(e))); pg.on('console', lambda m: errs.append(m.text[:200]) if m.type == 'error' else None)
            if init: await pg.add_init_script(init)
            await pg.goto(url); await pg.wait_for_timeout(300); await gfx.ready(pg); return pg
        async def start(pg): await pg.evaluate(GO); await pg.click('#btnStart'); await pg.wait_for_function('!!Game.ride && !UI.prep', timeout=60000); await pg.wait_for_timeout(700)

        async def riders():
            pg = await page(); L = await pg.evaluate("BOTS.map(b => T3Kit.bot(b.name, b.c, b.c))"); n = len(L); u = lambda f: len({str(f(x)) for x in L})
            check('선수 8명의 저지 그림·이름·등 번호가 모두 다르다', n == 8 and u(lambda x: [x['d'], x['jersey'], x['c2']]) == n and u(lambda x: x['name']) == n and u(lambda x: x['no']) == n, [x['d'] for x in L])
            check('헬멧·자전거·체격·자세도 저마다 다르다', u(lambda x: x['bike']) >= 7 and u(lambda x: x['helmet']) >= 5 and u(lambda x: x['size']) >= 7 and {x['pose'] for x in L} == {0, 1, 2}, [u(lambda x: x['bike']), u(lambda x: x['helmet']), u(lambda x: x['size'])])
            await start(pg); c = await pg.evaluate("(() => { const L = T3.riders.slice(1).filter(o => o && o.kit), M = L.map(o => RM.of(o)).filter(a => a.length === 1).map(a => a[0]), t = W => RM.isNew(W) ? W.U.tKit.value : W.mesh.material.map; return { t3: !!R.t3, n: L.length, maps: new Set(M.map(W => t(W) && t(W).image.width > 8 && t(W).uuid)).size, vis: M.length, nu: M.filter(W => RM.isNew(W)).length, sizes: new Set(M.map(W => W.mesh.scale.y.toFixed(3))).size }; })()")
            check('주행 화면: 봇 하나가 그리기 한 번이고 저마다 제 그림을 입는다', c['t3'] and c['n'] == 8 and c['vis'] >= 4 and c['maps'] == c['vis'] and c['nu'] == (0 if gfx.OLD else c['vis']) and c['sizes'] >= 4, c)
            s = await pg.evaluate("(() => { Game.ride.started = true; Game.ride.t = 200; Game.ride.dist = 900; Game.snap(); const raw = localStorage.getItem(Game.LIVE); return [raw.length, /\"kit\"/.test(raw)]; })()"); check('이어 타기 자료에 옷차림을 넣지 않는다', not s[1], s)
            await pg.reload(); await pg.wait_for_timeout(400); await gfx.ready(pg); await pg.evaluate("Sensors.useSim(true); 0"); await pg.click('#cardLive [data-live="go"]' if await pg.locator('#cardLive [data-live="go"]').count() else '#cardLive button'); await pg.wait_for_function('!!Game.ride && !UI.prep', timeout=60000); await pg.wait_for_timeout(700)
            r = await pg.evaluate("[Math.round(Game.ride.dist), Game.ride.kit && Game.ride.kit.no, Game.ride.bots.filter(b => b.kit && b.kit.name === b.name).length]"); check('이어 타도 모두 제 옷을 입는다', r[0] >= 890 and r[1] == 1 and r[2] == 8, r); await pg.context.close()

        async def mine():
            pg = await page(); check('접혀 있으면 미리 보기를 켜지 않는다', not await pg.evaluate('KitView.on')); await pg.evaluate("cardKit.open = true; cardKit.scrollIntoView(); 0"); await pg.wait_for_timeout(900)
            a = await pg.evaluate("[KitView.on, KitView.rd.info.render.triangles, kits.children.length, [...kits.children].filter(x => x.disabled).length, kits.querySelectorAll('canvas').length]"); check('펼치면 3D 미리 보기와 무늬 10가지가 나오고, 레벨이 모자란 무늬는 잠겨 있다', a[0] and 5000 < a[1] < 16000 and a[2] == 10 and a[3] >= 5 and a[4] == 10, a)
            await pg.evaluate("Store.d.xp = 250 * 81; Store.d.totals.rides = 41; UI.renderHome(); 0"); await pg.click('#jerseys [data-j="2"]'); await pg.click('#kits [data-k="6"]'); await pg.click('#helmets [data-i="2"]'); await pg.click('#bikes [data-i="4"]'); await pg.fill('#inNick', '가나다라마바사아자차'); await pg.wait_for_timeout(500)
            s = await pg.evaluate("(() => { const q = JSON.parse(localStorage.getItem(Store.key)).settings; return [q.jersey, q.kit, q.helmet, q.bikeC, q.nick, kitSum.textContent]; })()"); check('고른 것이 저장되고 이름은 여덟 자까지', s[:4] == [2, 6, 2, 4] and s[4] == '가나다라마바사아' and '42' in s[5], s)
            await pg.evaluate("cardKit.open = false; 0"); await pg.wait_for_timeout(200); o1 = await pg.evaluate('[KitView.on, KitView.rd]'); await pg.evaluate("cardKit.open = true; 0"); await pg.wait_for_timeout(400); o2 = await pg.evaluate('KitView.on'); await start(pg)
            k = await pg.evaluate("(() => { const K = Game.ride.kit, o = T3.riders[0]; return { on: KitView.on, cv: kitView.children.length, d: K.d, no: K.no, name: K.name, helmet: K.helmet === T3Kit.HELMETS[2].c, bike: K.bike === T3Kit.BIKES[4].c, map: RM.isNew(RM.of(o)[0]) ? o.mn.U.tKit.value.image.width > 8 : !!o.tex }; })()"); check('접거나 출발하면 미리 보기가 꺼지고, 고른 모습으로 달린다', o1 == [False, None] and o2 and not k['on'] and k['cv'] == 0 and k['d'] == 'dots' and k['no'] == 42 and k['name'] == '가나다라마바사아' and k['helmet'] and k['bike'] and k['map'], k)
            w = await pg.evaluate("(() => { const S = Store.d.settings, a = T3Kit.mine(S, '#ffd60a', 3, true), b = T3Kit.mine(S, '#ff8a1f', 98), c = T3Kit.mine(S, '#ff8a1f', 99); return [a.jersey, a.d, b.no, c.no]; })()"); check('투어 선두 저지는 고른 무늬 대신 그 색으로, 등 번호는 99 다음 1', w[0] == '#ffd60a' and w[1] != 'dots' and w[2:] == [99, 1], w); await pg.context.close()

        async def other():
            bad = "localStorage.setItem('indoorRide.v1', JSON.stringify({ v: 3, settings: { kit: 'x', helmet: -4, bikeC: 77, nick: { a: 1 }, jersey: 55 }, xp: 100 }))"
            pg = await page(bad); s = await pg.evaluate("(() => { const S = Store.d.settings; cardKit.open = true; UI.renderKit(); return [S.kit, S.helmet, S.nick, !!UI.myKit().jersey, !!UI.myKit().bike, kitSum.textContent]; })()"); check('틀어진 설정으로도 열린다', s[0] == 0 and s[1] == 0 and s[2] == '' and s[3] and s[4], s); await start(pg); ok = await pg.evaluate('!!R.t3 && Game.ride.kit.jersey'); check('틀어진 설정으로도 달린다', bool(ok), ok); await pg.context.close()
            for g in ('lite', '2d'):
                pg = await page(); await pg.evaluate(f"Store.d.settings.gfx = '{g}'; 0"); await start(pg); d = await pg.evaluate('[!!R.t3, Game.ride.t]'); check(f'화면 「{g}」 에서도 달린다', not d[0], d); await pg.context.close()

        await asyncio.gather(riders(), mine(), other()); check('오류 없음', not errs, errs[:4]); await b.close()
    print(f'\n{len(fails)} fail' + (': ' + ', '.join(fails) if fails else '')); raise SystemExit(1 if fails else 0)

asyncio.run(main())
