# 완주 장면: 결승선을 지나면 카메라가 앞으로 돌아와 나를 비추고, 팔을 들고, 순위를 크게 보여 준 뒤 결과로 넘어가는지
# 사용법: python tests/finish_check.py [scene] [skip] [other]   (안 주면 셋을 동시에, 약 40초. 크롬 지정: 환경변수 CHROME)
import asyncio, functools, http.server, sys, threading
from playwright.async_api import async_playwright
from ble_mock import LAUNCH, ROOT
import gfx as gfxlib

fails = []
def check(name, ok, detail=''):
    print(('PASS  ' if ok else 'FAIL  ') + name + (('   → ' + str(detail)[:500]) if detail != '' else ''))
    if not ok: fails.append(name)

# 결승선 60 m 앞에 옮겨 놓고 달린다. place 등으로 들어오게 선수들을 앞뒤로 세운다
NEAR = """place => { const r = Game.ride; r.dist = r.total - 60; r.v = 7.4; Sensors.simTarget = 160; r.t = 900; r.sp = Array(900).fill(62); r.atk.next = 1e9; r.atk.cur = null;
  r.bots.forEach((b, i) => { b.pos = i < place - 1 ? r.dist + 7 + i * 5 : r.dist - 5 - (i - place + 1) * 4.5; b.v = 7.2; b.x = b.xt = -0.3 + (i % 4) * 0.33; b.atk = null; }); }"""
# 완주하는 순간부터 화면 안에서 직접 잰다(PC 가 바쁘면 바깥의 시계는 몇 초씩 밀린다): 카메라 자리, 결과가 뜬 시각. taps 는 완주 뒤 화면을 누를 시각(ms)
ARM = """taps => { const f = Game.finish, sh = UI.showSummary, W = window; W.__t0 = null; W.__S = []; W.__sum = null; UI.showSummary = function (...a) { if (W.__sum == null) W.__sum = performance.now() - W.__t0; return sh.apply(this, a); };
  const look = () => { const r = Game.ride, F = r.fin3; if (!F || !T3.camWas || T3.camWas.fin == null) return; const c = T3.cam, me = (T3.manOn ? T3.riders[0].mn : T3.riders[0].wm).mesh.position, v = new THREE.Vector3(me.x, me.y + 1.1, me.z).project(c), g = T3.riders[0].obj.group; g.updateMatrixWorld(true); const gap = r.bots.filter(b => W.__behind.includes(b.name)).map(b => r.dist - b.pos);
    W.__S.push({ t: F.t, back: T3.camWas.back, x: v.x, y: v.y, z: v.z, far: Math.hypot(c.position.x - me.x, c.position.z - me.z), up: c.position.y - me.y, top: RM.span(T3.riders[0])[1], gap: Math.min(99, ...gap) }); };
  const loop = () => { if (W.__sum != null) return; look(); requestAnimationFrame(loop); };
  Game.finish = function (c) { const x = f.call(this, c); Game.finish = f; W.__t0 = performance.now(); W.__behind = this.ride.bots.filter(b => b.pos < this.ride.dist).map(b => b.name); for (const ms of taps) { const tap = () => { W.__at = W.__sum; document.getElementById('ride').click(); }; if (ms) setTimeout(tap, ms); else tap(); } requestAnimationFrame(loop); return x; }; }"""
SUM = "!document.getElementById('summary').classList.contains('hidden')"

async def main(parts):
    class Quiet(http.server.SimpleHTTPRequestHandler):
        def log_message(self, *a): pass
    http.server.ThreadingHTTPServer.request_queue_size = 64
    srv = http.server.ThreadingHTTPServer(('127.0.0.1', 0), functools.partial(Quiet, directory=str(ROOT))); threading.Thread(target=srv.serve_forever, daemon=True).start()
    url = f'http://127.0.0.1:{srv.server_address[1]}/index.html'
    async with async_playwright() as p:
        async def page(gfx=''):
            b = await p.chromium.launch(**LAUNCH); pg = await b.new_page(viewport={'width': 1000, 'height': 640}); pg.errs = []; pg.on('pageerror', lambda e: pg.errs.append(str(e)))
            await pg.goto(url); await pg.wait_for_timeout(300); await gfxlib.ready(pg)
            await pg.evaluate(f"(() => {{ const S = Store.d.settings; Object.assign(S, {{ sound: false, voice: false, ftp: 80, ftpSet: true, laps: 1, route: 'river', mode: 'race', gfx: '{gfx}' }}); Sensors.simAuto = false; Sensors.src = 'sim'; Sensors.simTarget = 100; R.lock3d = true; UI.renderHome(); }})()"); return pg
        async def ride(pg, place, mode='race', taps=[]):
            await pg.evaluate(f"Store.d.settings.mode = '{mode}'; Store.d.settings.workout = 'rec'; UI.startRide(); 0"); await pg.wait_for_function("!!Game.ride && !Game.ride.done && !UI.prep && Game.ride.t > 0.5", timeout=60000)
            await pg.evaluate(ARM, taps)
            if mode == 'race': await pg.evaluate(NEAR, place)
            else: await pg.evaluate("(() => { const r = Game.ride; r.v = 7; r.wo.i = r.wo.def.steps.length - 1; r.wo.ts = r.wo.def.steps[r.wo.i][0] - 3; })()")
            await pg.wait_for_function('Game.ride.done', timeout=60000); 
        async def box(pg): return await pg.evaluate("({ on: !document.getElementById('finBox').classList.contains('hidden') && document.getElementById('ride').classList.contains('fin'), tx: document.getElementById('finBox').innerText, hud: getComputedStyle(document.querySelector('.h-left')).visibility })")

        async def scene():
            pg = await page(); await ride(pg, 2); await pg.wait_for_timeout(500); a = await box(pg); n = 0
            while a['hud'] != 'hidden' and n < 20: await pg.wait_for_timeout(100); a = await box(pg); n += 1      # 걷히는 데 0.45초. PC 가 바쁘면 더 걸린다
            check('완주하면 계기판을 걷고 순위와 1위와의 차이를 크게 보여 준다', a['on'] and '2위' in a['tx'] and '1위와 +' in a['tx'] and a['hud'] == 'hidden', a)
            await pg.wait_for_function(SUM, timeout=40000); S = await pg.evaluate('__S'); ms = await pg.evaluate('__sum'); L = [S[int(i * (len(S) - 1) / 11)] for i in range(12)]
            check('카메라가 뒤에서 앞으로 돌아온다', S[0]['back'] > 0 and S[-1]['t'] > 4 and all(x['back'] < -3 for x in S if x['t'] > 2.9), [(round(x['t'], 1), round(x['back'], 1)) for x in L])
            check('도는 내내 내가 화면 안에 있고, 카메라는 땅 위에서 3~7 m 거리를 지킨다', all(abs(x['x']) < 0.8 and abs(x['y']) < 0.9 and 0 < x['z'] < 1 and 3 < x['far'] < 7 and 0.7 < x['up'] < 3.2 for x in S), [(round(x['x'], 2), round(x['y'], 2), round(x['far'], 1), round(x['up'], 1)) for x in L])
            check('포디움이면 두 팔을 머리 위로 든다', L[-1]['top'] > 2.0, round(L[-1]['top'], 2))
            check('뒤따라온 선수들이 카메라를 가리지 않게 내 뒤에 선다', all(x['gap'] > 1.5 for x in L), [round(x['gap'], 1) for x in L])
            check('가만히 두면 7초쯤 뒤에 결과가 나온다', 6900 < ms < 11000, round(ms))
            check('기록은 한 번만 남는다', await pg.evaluate("Store.d.history.length") == 1)
            ph = await pg.evaluate("""(async () => { const r = Game.ride.res, im = document.querySelector('#sumPhoto img'); if (!r.photo || !im) return null; await im.decode(); const c = document.createElement('canvas'); c.width = 96; c.height = 54; const x = c.getContext('2d'); x.drawImage(im, 0, 0, 96, 54); const d = x.getImageData(0, 0, 96, 54).data; let s = 0, lo = 255, hi = 0;
              for (let i = 0; i < d.length; i += 4) { const v = (d[i] + d[i + 1] + d[i + 2]) / 3; s += v; lo = Math.min(lo, v); hi = Math.max(hi, v); } const o = await Log.get(r.date), L = await Log.list(), k = UI.drawCard(r, im), k0 = UI.drawCard(r);
              return { w: im.naturalWidth, h: im.naturalHeight, mean: Math.round(s / (d.length / 4)), span: Math.round(hi - lo), kb: Math.round(r.photo.length / 1024), log: !!(o && o.photo === r.photo), bak: L.length === 1 && !L[0].photo, hist: Store.d.history.some(h => h.photo), card: [k.width, k.height, k0.height] }; })()""")
            check('완주 사진이 결과 화면에 나온다(까맣지 않고 250 KB 아래)', ph and ph['w'] == 1080 and 50 < ph['mean'] < 220 and ph['span'] > 120 and ph['kb'] < 250, ph)
            check('완주 사진은 기록장에만 남고 목록과 백업에는 넣지 않으며, 결과 사진 위에 얹힌다', ph and ph['log'] and ph['bak'] and not ph['hist'] and ph['card'] == [1200, 1670, 1200], ph)
            await pg.click('[data-act="home"]'); await pg.evaluate("Log.show(Store.d.history[0].date)"); await pg.wait_for_timeout(300); check('기록장에서 다시 열어도 완주 사진이 있다', await pg.evaluate(SUM) and await pg.is_visible('#sumPhoto img')); await pg.evaluate("UI.goHome(); UI.startRide(); 0")
            await pg.wait_for_function("!!Game.ride && !Game.ride.done && Game.ride.t > 0.5", timeout=30000); b = await box(pg)
            check('다시 출발하면 계기판과 뒤쪽 카메라로 돌아온다', not b['on'] and b['hud'] == 'visible' and await pg.evaluate("T3.camWas.back > 5 && !T3.finB && !Game.ride.fin3"), b); check('오류 없음(장면)', not pg.errs, pg.errs[:3])

        async def skip():
            pg = await page(); await pg.evaluate("Store.d.settings.gq = 'light'; 0"); await ride(pg, 5, taps=[0, 1900]); await pg.wait_for_function(SUM, timeout=20000); at, ms, top = await pg.evaluate('[__at, __sum, Math.max(...__S.map(x => x.top))]')
            check('결승선에서 잘못 누른 것은 무시하고, 1.2초 뒤부터는 눌러서 건너뛴다', at is None and 1850 < ms < 4500, (at, round(ms)))
            check('일찍 건너뛰어도 마지막 구도의 완주 사진이 남는다', await pg.evaluate("(async () => { const r = Game.ride, im = document.querySelector('#sumPhoto img'); if (!r.res.photo || !im) return false; await new Promise(o => setTimeout(o, 200)); const o = await Log.get(r.res.date); return r.fin3.t > 2.6 && o.photo === r.res.photo; })()"))
            check('4위 아래는 한 팔만 든다', 1.9 < top < 2.6, round(top, 2))
            await pg.click('[data-act="home"]'); await pg.wait_for_function('performance.now() - __t0 > 7600'); check('건너뛴 뒤 결과 화면이 다시 튀어나오지 않는다', not await pg.evaluate(SUM) and await pg.evaluate("Store.d.history.length") == 1)
            await ride(pg, 1); await pg.wait_for_timeout(300); await pg.go_back(); await pg.wait_for_timeout(250); check('완주 장면에서 뒤로 가기를 누르면 결과로 간다', await pg.evaluate(SUM)); check('오류 없음(건너뛰기)', not pg.errs, pg.errs[:3])

        async def other():
            pg = await page(); await ride(pg, 0, 'workout'); await pg.wait_for_timeout(500); a = await box(pg); check('워크아웃을 끝내도 장면이 나온다', a['on'] and '워크아웃 완료' in a['tx'] and 'W' in a['tx'] and await pg.evaluate("Game.ride.fin3.side") == 1, a)
            d = await pg.evaluate("async () => { const F = Game.ride.fin3, next = () => new Promise(o => requestAnimationFrame(o)); while (F.t < 1) await next(); const e = performance.now() + 900; while (performance.now() < e); for (let i = 0; i < 4; i++) await next(); return Math.max(...__S.slice(1).map((x, i) => x.t - __S[i].t)); }"); check('한 장이 0.9초 늦어도 카메라가 건너뛰지 않는다', d < 0.35, round(d, 2)); await pg.evaluate("Game.ride.skip(); 0"); await pg.context.browser.close()
            q = await page('2d'); await ride(q, 1); await q.wait_for_timeout(400); a = await box(q); check('2D 화면에서는 카메라 없이 순위만 보여 준다', a['on'] and '1위' in a['tx'] and '2위와 −' in a['tx'] and not await q.evaluate("!!Game.ride.fin3"), a)
            await q.wait_for_function(SUM, timeout=9000); ms = await q.evaluate('__sum'); check('2D 화면에서는 3초쯤 뒤에 결과가 나온다', 2900 < ms < 6000, round(ms)); check('오류 없음(워크아웃·2D)', not pg.errs + q.errs, (pg.errs + q.errs)[:3])

        await asyncio.gather(*[f() for f in (scene, skip, other) if not parts or f.__name__ in parts])
    print('\n실패:', fails or '없음'); return 1 if fails else 0

if __name__ == '__main__': sys.exit(asyncio.run(main(sys.argv[1:])))
