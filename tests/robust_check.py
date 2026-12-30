# 일부러 문제를 일으켜 보는 검사: 센서 끊김, 화면 가려짐, 앱이 도중에 닫힘, 저장 실패, 깨진 저장 데이터, 뒤로 가기, 그래픽 칩 끊김, 낮은 화면의 메뉴
# 가짜 블루투스로 하는 것이라 실제 기기 검증은 아니다. 묶음 5개를 한꺼번에 돌린다: python tests/robust_check.py [묶음 ...]
import asyncio, functools, http.server, json, os, pathlib, struct, sys, threading, time
from playwright.async_api import async_playwright
ROOT = pathlib.Path(__file__).resolve().parent.parent; bad = []
def check(name, ok, info=''):
    print(('PASS ' if ok else 'FAIL ') + name + ('' if ok else '   -> ' + str(info)[:500]), flush=True)
    if not ok: bad.append(name)
FAKE = r'''(() => {
  class Ch extends EventTarget { constructor(u) { super(); this.u = u; } async startNotifications() { return this; } async readValue() { if (S.battHang) return new Promise(() => { }); return new DataView(new Uint8Array([87]).buffer); } push(b) { this.value = new DataView(new Uint8Array(b).buffer); this.dispatchEvent(new Event('characteristicvaluechanged')); } }
  const mk = (name, svc, chr) => { const d = new EventTarget(); d.name = name; d.fail = 0; d.n = 0; d.svcFail = 0;
    d.gatt = { connected: false, async connect() { if (d.fail > 0) { d.fail--; const e = new Error('GATT Server is disconnected.'); e.name = 'NetworkError'; throw e; } d.n++; this.connected = true; d.old = d.ch; if (!d.same || !d.ch) d.ch = new Ch(chr); return this; },
      disconnect() { if (!this.connected) return; this.connected = false; d.dispatchEvent(new Event('gattserverdisconnected')); },
      async getPrimaryService(u) { if (d.svcFail > 0) { d.svcFail--; throw new Error('No Services'); } if (u !== svc && u !== 0x180F) throw new Error('No Services'); return { async getCharacteristic(c) { return c === chr ? d.ch : new Ch(c); } }; } };
    d.drop = () => { d.gatt.connected = false; d.dispatchEvent(new Event('gattserverdisconnected')); }; return d; };
  const S = window.__b = { p: mk('ASSIOMA1U', 0x1818, 0x2A63), h: mk('HRM', 0x180D, 0x2A37), battHang: false };
  Object.defineProperty(navigator, 'bluetooth', { configurable: true, value: { async getAvailability() { return true; }, async requestDevice(o) { return JSON.stringify(o).includes(String(0x180D)) ? S.h : S.p; } } });
  S.feed = w => { clearInterval(S.t); let n = 0; const f = () => { n++; const t = n * 256 & 0xFFFF, r = Math.floor(n * 0.375); if (S.p.gatt.connected) S.p.ch.push([0x20, 0, S.w & 255, S.w >> 8, r & 255, r >> 8, t & 255, t >> 8]); if (S.h.gatt.connected) S.h.ch.push([0, 142]); }; S.w = w; S.t = setInterval(f, 250); };
  window.__hide = h => { Object.defineProperty(document, 'visibilityState', { configurable: true, get: () => h ? 'hidden' : 'visible' }); document.dispatchEvent(new Event('visibilitychange')); };
})();'''

async def main():
    H = functools.partial(http.server.SimpleHTTPRequestHandler, directory=str(ROOT)); http.server.SimpleHTTPRequestHandler.log_message = lambda *a, **k: None
    http.server.ThreadingHTTPServer.request_queue_size = 64      # 기본 5 로는 PC 가 바쁠 때 연결이 거절된다
    srv = http.server.ThreadingHTTPServer(('127.0.0.1', 0), H); threading.Thread(target=srv.serve_forever, daemon=True).start(); url = f'http://127.0.0.1:{srv.server_address[1]}/index.html'
    async with async_playwright() as p:
        b = await p.chromium.launch(executable_path=os.environ.get('CHROME') or None, headless=True, args=['--no-sandbox', '--allow-file-access-from-files', '--ignore-gpu-blocklist', '--use-angle=d3d11', '--enable-gpu', '--disable-background-timer-throttling', '--disable-renderer-backgrounding'])
        async def page(fake=True, gfx='2d', w=1000, h=640, **kw):
            c = await b.new_context(viewport={'width': w, 'height': h}, service_workers='block', **kw); pg = await c.new_page(); pg.errs = []
            pg.on('pageerror', lambda e: pg.errs.append(str(e))); pg.on('dialog', lambda d: asyncio.ensure_future(d.accept()))
            if fake: await pg.add_init_script(FAKE)
            await pg.goto(url); await pg.wait_for_timeout(250); await pg.evaluate(f"R.lock3d = true; Store.d.settings.gfx = '{gfx}'; Store.d.settings.sound = false; Store.d.settings.quest = false; Store.save(); 0"); return pg
        async def reload(pg): await pg.reload(); await pg.wait_for_timeout(300); await pg.evaluate("R.lock3d = true; 0")
        async def go(pg, mode, route='river', sim=True, scale=1):
            if sim and await pg.evaluate("Sensors.src !== 'sim'"): await pg.click('#btnSim')
            await pg.click(f'[data-mode="{mode}"]'); await pg.evaluate("UI.allWo = UI.allRt = true; UI.renderHome()"); await pg.click(f'[data-route="{route}"]'); await pg.click('#btnStart'); await pg.wait_for_selector('#ride:not(.hidden)', timeout=60000)
            if sim: await pg.evaluate(f"Sensors.simAuto = true; Game.timeScale = {scale}; 0")

        async def until(pg, js, ms=8000):      # 정해진 시간 대신 그렇게 될 때까지 기다린다(PC 가 바쁘면 1초로는 모자란다)
            try: await pg.wait_for_function(js, timeout=ms)
            except Exception: pass

        async def sensors():
            pg = await page(); ev = pg.evaluate
            await ev("__b.p.svcFail = 1; 0"); await pg.click('#btnPower'); await pg.wait_for_timeout(300)
            check('센서: 반쯤 이어지다 실패하면 연결을 끊어 두고 안내한다', await ev("!__b.p.gatt.connected && !Sensors.pConn && !Sensors.retrying && Sensors.err.includes('실패') && Sensors.src === 'none'"), await ev('[__b.p.gatt.connected, Sensors.src, Sensors.err]'))
            await ev("__b.battHang = true; 0"); await pg.click('#btnPower'); await pg.click('#btnHr'); await pg.wait_for_timeout(300)
            check('센서: 배터리 읽기가 멈춰도 연결은 끝난다, 심박계도 붙는다', await ev("Sensors.pConn && Sensors.hConn && Sensors.src === 'ble' && Sensors.err === ''"))
            await ev("__b.feed(210); 0"); await go(pg, 'race', sim=False); await pg.wait_for_timeout(2500)
            r = await ev("({ p: Game.ride.power, hr: Game.ride.hr, box: !document.getElementById('hrBox').classList.contains('hidden'), t0: Date.now() - Game.ride.t0wall, t: Game.ride.t })"); check('센서: 파워·심박이 주행에 들어간다, 시작 시각은 첫 페달부터', r['p'] == 210 and r['hr'] == 142 and r['box'] and abs(r['t0'] / 1000 - r['t']) < 0.6, r)
            check('센서: 이미 밟으며 출발해도 첫 화면을 준비한 시간은 세지 않는다', await ev("Game.warm === 0 && Game.ride.sp.length <= Math.ceil(Game.ride.t) + 1") and r['t'] <= r['t0'] / 1000 + 0.2, r)
            await ev("__b.p.fail = 1; __b.p.drop(); __b.h.fail = 1; __b.h.drop(); 0"); await pg.wait_for_timeout(700); a = await ev("[Game.ride.t, Game.ride.bots[0].pos, Game.ride.dist]"); await pg.wait_for_timeout(600); c = await ev("[Game.ride.t, Game.ride.bots[0].pos, Game.ride.dist]")
            check('센서: 레이스 중 끊기면 시간·봇·내가 함께 멈춘다', a == c and await ev("Sensors.retrying && Sensors.hRetry"), (a, c))
            await pg.wait_for_function("Sensors.pConn && Sensors.hConn", timeout=10000); await ev("__b.k0 = Sensors.pkts; __b.feed(230); 0"); await until(pg, f"Game.ride.power === 230 && Game.ride.t > {c[0]}"); r = await ev("({ p: Sensors.pConn, h: Sensors.hConn, t: Game.ride.t, hr: Game.ride.hr, w: Game.ride.power })")
            check('센서: 둘 다 다시 붙고 레이스가 이어진다', r['p'] and r['h'] and r['t'] > c[0] and r['hr'] == 142 and r['w'] == 230, r)
            await ev("__b.p.same = true; __b.p.drop(); 0"); await pg.wait_for_timeout(500); n = await ev("(() => { clearInterval(__b.t); const k = Sensors.pkts; __b.p.ch.push([0, 0, 100, 0]); return Sensors.pkts - k; })()"); check('센서: 다시 이은 뒤 같은 값을 두 번 받지 않는다', n == 1, n)
            await ev("(async () => { const o = Sensors._openPower; let k = 0; Sensors._openPower = async function () { await o.call(this); if (k++ === 0) __b.p.drop(); }; __b.p.drop(); })()"); await pg.wait_for_timeout(2700)
            check('센서: 이어지자마자 또 끊겨도 다시 잇는다', await ev("Sensors.pConn && !Sensors.retrying"), await ev("[Sensors.pConn, Sensors.retrying]"))
            r = await ev("(() => { const S = Sensors, v = a => new DataView(new Uint8Array(a).buffer), h = S.hrv; for (const a of [[], [1], [0], [1, 5], [0, 255]]) S._onHR(v(a)); for (const a of [[], [0x20], [0x3f, 0, 1, 0], [0xff, 0xff, 0xff, 0x7f, 1, 2]]) S._onPower(v(a)); return [S.hrv === h, S.raw]; })()"); check('센서: 잘린·엉뚱한 패킷에 오류가 나지 않는다', r[0], r)
            await pg.click('#btnMenu'); await pg.click('#btnEnd'); await pg.wait_for_selector('#summary:not(.hidden)'); check('센서: 오류 없음', not pg.errs, pg.errs[:3])
            # 램프 테스트 중 끊김
            await pg.click('[data-act="home"]'); await pg.click('[data-mode="workout"]'); await pg.evaluate("UI.allWo = UI.allRt = true; UI.renderHome()"); await pg.click('[data-wo="ramp"]'); await ev("__b.feed(200); 0"); await pg.click('#btnStart'); await pg.wait_for_function("!!Game.ride && !Game.ride.done && Game.ride.started && Game.ride.t > 0.5", timeout=60000)      # 달리기 시작한 뒤에 끊는다
            await ev("Game.ride.wo.i = 5; Game.ride.wo.ts = 5; __b.p.fail = 99; __b.p.drop(); Game.timeScale = 20; 0"); await until(pg, 'Game.ride.lost === true'); await pg.wait_for_timeout(1200); check('센서: 램프 테스트 중 끊겨도 테스트가 끝나 버리지 않는다', await ev("!Game.ride.done && Game.ride.lost === true"))
            await pg.context.close()

        async def storage():
            pg = await page(); ev = pg.evaluate; await go(pg, 'free', 'hills', scale=40); await pg.wait_for_function("Game.ride.t > 150"); await ev("Game.timeScale = 1; Game.snap(); 0")
            t = await ev("Game.ride.t"); await reload(pg); vis = await pg.is_visible('#cardLive'); await go(pg, 'race', 'crit'); r = await ev("({ h: Store.d.history.map(x => [x.route, x.mode, Math.round(x.time), x.sim]), s: [Store.d.settings.route, Store.d.settings.mode], ride: Game.ride.rt.id, live: localStorage.getItem(Game.LIVE) })")
            check('저장: 앱이 꺼진 뒤 새로 출발해도 중단된 라이드는 기록으로 남는다', vis and len(r['h']) == 1 and r['h'][0][0] == 'hills' and abs(r['h'][0][2] - t) < 3 and r['h'][0][3] is True and r['s'] == ['crit', 'race'] and r['ride'] == 'crit' and r['live'] is None, r)
            await pg.click('#btnMenu'); await pg.click('#btnEnd'); await pg.click('[data-act="home"]'); await go(pg, 'free', 'hills', scale=40); await pg.wait_for_function("Game.ride.t > 120")
            await ev("Game.timeScale = 1; Game.snap(); (() => { const o = JSON.parse(localStorage.getItem(Game.LIVE)); o.at -= 2 * 864e5; window.__old = JSON.stringify(o); Game.ride = null; })()"); await pg.evaluate("localStorage.setItem('x.old', __old); Game.running = false; 0"); await ev("Game.unsnap(); localStorage.setItem(Game.LIVE, localStorage.getItem('x.old')); 0"); await reload(pg)
            r = await ev("({ go: !!document.querySelector('[data-live=go]'), sv: !!document.querySelector('[data-live=save]'), tx: document.getElementById('cardLive').innerText })"); await pg.click('[data-live="save"]'); await pg.wait_for_selector('#summary:not(.hidden)'); d = await ev("[Store.d.history.map(h => h.day), dayStr(new Date(Date.now() - 2 * 864e5)), Object.keys(Store.d.tssLog)]")
            check('저장: 이틀 지난 중단 라이드는 이어 타기 없이 저장만, 날짜는 그날로', not r['go'] and r['sv'] and '2일 전' in r['tx'] and d[1] in d[0] and d[0] == sorted(d[0], reverse=True) and d[1] in d[2], (r, d))
            await pg.click('[data-act="home"]'); await go(pg, 'free', scale=40); await pg.wait_for_function("Game.ride.dist > 700"); await ev("Game.timeScale = 1; Store.save = () => false; 0"); await pg.click('#btnMenu'); await pg.click('#btnEnd'); await pg.wait_for_selector('#summary:not(.hidden)')
            check('저장: 공간이 모자라면 알려 주고 이어 타기 자료를 남긴다', '저장 공간이 모자라서' in await pg.inner_text('#summary') and await ev("!!localStorage.getItem(Game.LIVE)")); await ev("Game.unsnap(); 0"); await reload(pg)
            await go(pg, 'free', scale=40); await pg.wait_for_function("Game.ride.t > 90"); await ev("Game.timeScale = 1; Train.score = () => { throw new Error('일부러'); }; try { Game.finish(false); } catch (e) { } 0"); await reload(pg)
            check('저장: 정산하다 오류가 나도 다시 열면 이어 탈 수 있다', await pg.is_visible('[data-live="go"]')); await ev("Game.unsnap(); 0"); check('저장: 오류 없음', not pg.errs, pg.errs[:3])
            # 구간 기록은 세우는 즉시 저장된다
            await pg.click('[data-mode="free"]'); await go(pg, 'free', 'river', scale=40); await ev("Store.d.prs = {}; Store.save(); Game.ride.dist = Game.ride.segs[0].next - 5; 0"); await pg.wait_for_function("Object.keys(Store.d.prs).length > 0"); check('저장: 구간 신기록은 바로 저장된다', await ev("Object.keys(JSON.parse(localStorage.getItem(Store.key)).prs).length > 0"))
            await pg.context.close()

        async def broken():
            pg = await page(fake=False); ev = pg.evaluate; cases = ['{', 'null', '[]', '"x"', '{"v":1}', '{"settings":null,"history":{},"totals":[]}', '{"history":[null,3,{"date":1}],"prs":[],"ghosts":{"a:1":null},"best":null,"xp":"많음"}',
                '{"settings":{"ftp":null,"weight":"abc","mode":"zzz","laps":-3,"route":"없음","workout":5,"difficulty":9,"jersey":77}}', '{"tour":{"id":"x"},"tours":3,"custom":[{}],"myWo":[7],"tssLog":[],"quest":0,"chal":{"week":0}}', '{"tour":{"id":"mini","st":[],"seed":1},"streak":null,"totals":{"dist":"1","rides":null}}']
            for i, c in enumerate(cases):
                pg.errs.clear(); await ev("c => localStorage.setItem('indoorRide.v1', c)", c); await reload(pg); ok = await ev("!document.getElementById('home').classList.contains('hidden') && document.querySelectorAll('.route').length >= 12 && Number.isFinite(Store.d.xp) && Store.d.settings.ftp >= 60")
                check(f'깨진 저장 데이터 {i + 1}: 앱이 열린다', ok and not pg.errs, (c, pg.errs[:2]))
            check('못 읽은 기록은 따로 남겨 둔다', await ev("localStorage.getItem('indoorRide.v1.bad')") is not None)
            await ev("""localStorage.setItem('indoorRide.v1', JSON.stringify({ v: 1, xp: 5, settings: { ftp: 231 }, prs: { 'dongbu:1': { time: 9 }, 'dongbu:0': { time: 8 }, 'jirisan:0': { time: 7 }, 'hills:0': { time: 6 } } }))"""); await reload(pg); k = await ev("[Object.keys(Store.d.prs).sort(), Store.d.settings.ftp, Store.d.v]")
            check('옮긴 KOM 의 옛 기록만 지운다', k == [['dongbu:0', 'hills:0'], 231, 3], k)
            r = await ev("({ a: MyWo.parse('1시간 30분 70%', 200), b: MyWo.parse('3x10분 90%', 200), c: MyWo.parse('5분 50%, 3x(10분 90%, 2분 50%)', 200) })"); check('내 워크아웃: 「1시간 30분」을 읽고, 괄호 없는 되풀이는 알려 준다', r['a'].get('total') == 5400 and '괄호' in r['b'].get('err', '') and r['c'].get('total') == 300 + 36 * 60, r)
            await ev("Gpx.register({ id: 'gpxlong', name: '긴 코스', tag: '구릉', theme: 'hills', desc: '', sections: Array.from({ length: 60 }, (_, i) => [1000, i % 2 ? -0.02 : 0.02, 0]), timed: [] }); Store.d.settings.route = 'gpxlong'; Store.d.settings.gfx = '2d'; 0"); await pg.click('#btnSim'); await ev("UI.renderHome(); 0")
            tx = await ev("(() => { document.getElementById('btnStart').click(); const c = document.getElementById('prep'); return c.classList.contains('hidden') ? '' : c.textContent; })()"); await pg.wait_for_selector('#ride:not(.hidden)', timeout=60000); check('긴 코스(60 km)는 준비 중이라고 알린 뒤 시작한다', '준비 중' in tx and await ev("Game.ride.rt.len > 59000"), tx)
            await pg.context.close()

        async def flow():
            pg = await page(); ev = pg.evaluate; await pg.click('#btnPower'); await ev("__b.feed(200); 0"); await go(pg, 'free', sim=False); await pg.wait_for_timeout(1200); await ev("__hide(true); 0"); a = await ev("Game.ride.t"); await pg.wait_for_timeout(4300); c = await ev("Game.ride.t"); await ev("__hide(false); 0"); await pg.wait_for_timeout(300); d = await ev("Game.ride.t")
            check('가려진 동안에도 달리기가 이어진다(실제 센서)', 3 <= c - a <= 4.6 and d >= c and d - a < 5.2, (a, c, d))
            await pg.go_back(); await pg.wait_for_timeout(200); check('뒤로 가기: 나가지 않고 일시정지 메뉴', await pg.is_visible('#pause') and await ev("Game.ride.paused")); await pg.click('#btnResume'); await pg.wait_for_timeout(200); await pg.go_back(); await pg.wait_for_timeout(200); check('뒤로 가기: 계속 타기 뒤에도 또 막아 준다', await pg.is_visible('#pause'))
            t0 = await ev("Game.ride.t"); await pg.wait_for_timeout(4200); await pg.click('#btnResume'); await pg.wait_for_timeout(2300); g = await ev("Game.ride.gaps"); check('멈췄던 시간이 내보내기 시각에 반영된다', g and 4000 <= g[-1][1] <= 8000 and await ev("trackAt({ t0: 0, gaps: Game.ride.gaps }, Game.ride.sp.length - 1) > Game.ride.sp.length * 1000 + 3500"), g)
            await ev("Game.ride.dist += 400; 0"); await pg.click('#btnMenu'); await pg.click('#btnEnd'); await pg.wait_for_selector('#summary:not(.hidden)'); await pg.go_back(); await pg.wait_for_timeout(200); check('뒤로 가기: 결과 화면에서는 홈으로', await pg.is_visible('#home'))
            await pg.click('#btnSim'); await go(pg, 'race', 'crit', scale=1); await pg.wait_for_timeout(400); await ev("__hide(true); 0"); a = await ev("Game.ride.t"); await pg.wait_for_timeout(1500); c = await ev("Game.ride.t"); await ev("__hide(false); 0"); check('시뮬레이션은 가려지면 멈춘다', a == c, (a, c))
            await ev("Game.ride.dist = 500; for (const b of Game.ride.bots) b.pos = 300; 0"); await pg.click('#btnMenu'); await pg.click('#btnEnd'); await pg.wait_for_selector('#summary:not(.hidden)'); check('중도에 그만둔 레이스는 우승·포디움이 아니다', await ev("!Store.d.ach.win && !Store.d.ach.podium"), await ev("Store.d.ach")); await pg.click('[data-act="home"]')
            check('홈 기록에도 순위를 적지 않는다', '1위' not in await pg.inner_text('#history'))
            await pg.click('[data-laps="3"]'); await go(pg, 'race', 'crit', scale=40); await pg.wait_for_selector('#summary:not(.hidden)', timeout=60000); s = await ev("Game.ride.segRes.map(x => [x.rank, x.of])"); check('여러 바퀴 레이스의 구간 순위가 인원수를 넘지 않는다', len(s) >= 3 and all(1 <= x[0] <= x[1] for x in s), s); await pg.click('[data-act="home"]')
            await pg.click('[data-tour="mini"]'); await pg.click('[data-mode="free"]'); await pg.click('#btnTourGo'); await pg.wait_for_selector('#ride:not(.hidden)', timeout=60000); await ev("Sensors.simAuto = true; Game.timeScale = 40; 0"); await pg.wait_for_function("Game.ride.t > 100"); await ev("Game.timeScale = 1; Game.snap(); 0"); L = await ev("[Store.d.settings.laps, Store.d.settings.mode]"); await reload(pg); await pg.click('#btnSim'); await pg.click('[data-live="go"]'); await pg.click('#btnResume')
            check('투어를 이어 타도 내 설정은 그대로', await ev("[Store.d.settings.laps, Store.d.settings.mode]") == L and await ev("!!Game.ride.tour && Game.ride.rt.id === 'crit'"), L)
            await pg.click('#btnMenu'); await pg.click('#btnEnd'); await pg.wait_for_selector('#summary:not(.hidden)'); await pg.click('[data-act="again"]'); check('투어 결과의 「한 번 더」는 같은 스테이지', await ev("!!Game.ride.tour && Game.ride.tour.i === 0 && Game.ride.mode === 'race'")); check('흐름: 오류 없음', not pg.errs, pg.errs[:3]); await pg.context.close()

        async def first():      # 앱을 켜고 첫 출발(덮개가 뜨는 때)이 투어·이어 타기인 경우, 두 번 누른 경우
            pg = await page(fake=False, gfx='3d'); ev = pg.evaluate; await pg.click('#btnSim'); await pg.click('[data-tour="mini"]'); await pg.click('[data-mode="free"]'); await pg.click('#btnTourGo')
            check('첫 출발: 누르자마자 덮개가 뜬다', await ev("!document.getElementById('prep').classList.contains('hidden')")); await ev("document.getElementById('btnStart').click(); 0"); await pg.wait_for_selector('#ride:not(.hidden)', timeout=60000); await pg.wait_for_function("Game.warm === 0", timeout=20000)
            check('첫 화면이 나오면 덮개가 걷힌다', await ev("UI.warmed === true && document.getElementById('prep').classList.contains('hidden')")); check('첫 출발이 투어여도 투어 스테이지로 출발한다(두 번 눌러도 한 번만)', await ev("!!Game.ride.tour && Game.ride.mode === 'race' && Game.ride.rt.id === 'crit' && !Tour.pending && !UI.prep")); await ev("Sensors.simAuto = true; Game.timeScale = 40; 0"); await pg.wait_for_function("Game.ride.t > 100"); await ev("Game.timeScale = 1; Game.snap(); 0")
            await reload(pg); await pg.click('#btnSim'); await pg.click('[data-live="go"]'); a = await ev("!document.getElementById('prep').classList.contains('hidden')"); await pg.wait_for_selector('#ride:not(.hidden)', timeout=60000); await pg.wait_for_function("Game.warm === 0", timeout=20000)
            check('새로 연 앱에서 이어 타기: 덮개가 떴다 걷히고 일시정지로 열린다', a and await ev("Game.ride.paused && Game.ride.t > 100 && !!Game.ride.tour && document.getElementById('prep').classList.contains('hidden')")); await ev("Game.pause(false); 0"); await pg.click('#btnMenu'); await pg.click('#btnEnd'); await pg.wait_for_selector('#summary:not(.hidden)'); await pg.click('[data-act="home"]'); await pg.click('[data-mode="free"]'); await ev("UI.allRt = true; UI.renderHome(); 0"); await pg.click('[data-route="crit"]')      # 같은 코스로(다른 코스는 그 코스의 그림을 받는 동안 덮개가 뜬다)
            await pg.click('#btnStart'); check('두 번째 출발부터는 덮개 없이 바로 시작한다', await ev("document.getElementById('prep').classList.contains('hidden') && !!Game.ride && !Game.ride.done && !Game.ride.tour")); check('첫 출발: 오류 없음', not pg.errs, pg.errs[:3]); await pg.context.close()

        async def screen():
            pg = await page(fake=False, gfx='3d', w=780, h=360); ev = pg.evaluate; await go(pg, 'free', 'river'); await pg.wait_for_timeout(1200)
            for w, h in [(780, 360), (740, 290), (640, 320), (360, 740), (1280, 800)]:
                await pg.set_viewport_size({'width': w, 'height': h}); await ev("Game.pause(true); for (const i of ['btnRecon', 'btnReconHr', 'btnCam']) document.getElementById(i).classList.remove('hidden'); 0"); await pg.wait_for_timeout(150)
                r = await ev("(() => { const s = document.querySelector('.sheet'), a = s.getBoundingClientRect(); s.scrollTop = 1e4; const e = document.getElementById('btnEnd').getBoundingClientRect(); return { top: a.top, bot: a.bottom, e: e.bottom, h: innerHeight, min: Math.min(...[...s.querySelectorAll('button')].map(b => b.getBoundingClientRect().height)) }; })()")
                check(f'일시정지 메뉴 {w}×{h}: 끝내기 버튼까지 닿는다', r['top'] >= 0 and r['bot'] <= r['h'] and r['e'] <= r['h'] and r['min'] >= 44, r); await ev("Game.pause(false); 0")
            HUD = "(() => { const b = ['.h-left', '.h-top', '.h-right', '.h-bottom'].map(q => [...document.querySelector(q).children].filter(e => e.offsetParent && e.getBoundingClientRect().width > 2).map(e => e.getBoundingClientRect())), o = []; for (let i = 0; i < 4; i++) for (let j = i + 1; j < 4; j++) for (const x of b[i]) for (const y of b[j]) if (x.left < y.right - 1 && y.left < x.right - 1 && x.top < y.bottom - 1 && y.top < x.bottom - 1) o.push([i, j, Math.round(x.right - y.left), Math.round(x.bottom - y.top)]); return o; })()"
            await ev("Game.pause(true); for (const i of ['hrBox', 'hCoach', 'hTop', 'hDraft', 'segPanel', 'woPanel']) document.getElementById(i).classList.remove('hidden'); hHr.textContent = '188'; hCad.textContent = '105'; hAvg.textContent = '288'; hTop.textContent = '정상까지 6.0 km · +393 m'; coachTxt.textContent = '⛰️ 좋아요, 이 회전수 유지'; coachSub.textContent = '목표 75–89 rpm'; segName.textContent = '정령치 KOM'; woStep.textContent = '템포'; woNext.textContent = '다음: 회복 100 W'; pause.classList.add('hidden'); toast.classList.add('hidden'); document.querySelector('.sim').classList.add('hidden'); 0")
            for w, h in [(780, 360), (915, 412), (360, 740), (412, 915), (1280, 800), (1024, 768), (800, 1280)]:
                await pg.set_viewport_size({'width': w, 'height': h}); await pg.wait_for_timeout(120); o = await ev(HUD); check(f'계기판 {w}×{h}: 칸을 다 켜도 안 겹친다', not o, o)
            await ev("document.querySelector('.sim').classList.remove('hidden'); Game.pause(false); 0")
            await pg.set_viewport_size({'width': 780, 'height': 360}); await ev("window.LC = R.cH.getContext('webgl2').getExtension('WEBGL_lose_context'); LC.loseContext(); 0"); await pg.wait_for_timeout(1500); a = await ev("[R.t3, R.g3, Game.ride.dist]"); await ev("LC.restoreContext(); 0"); await pg.wait_for_timeout(2500); c = await ev("[R.t3, T3.tris, Game.ride.dist]")
            check('그래픽 칩이 끊기면 가벼운 3D, 돌아오면 고급 3D', not a[0] and a[1] and c[0] and c[1] > 20000 and c[2] > a[2], (a, c)); await pg.screenshot(path=str(ROOT / 'tests/shots/robust-restored.jpg'), type='jpeg', quality=80)
            sky = await ev("""(() => { if (T3.photo) return T3.skyPU.tSky.value.image.width >= 2048 && Object.values(T3.TS).some(s => s.on && s.n + s.f > 0) ? 50 : -1; const t = T3.cloudT, w = t.width, h = t.height, a = new Uint8Array(w * h * 4); T3.rd.readRenderTargetPixels(t, 0, 0, w, h, a); let c = 0, n = 0; for (let i = 3; i < a.length; i += 64) { n++; if (a[i] > 100) c++; } return Math.round(c / n * 100); })()"""); check('그래픽 칩이 돌아온 뒤 하늘(사진이나 구름)도 다시 그려짐', 2 <= sky <= 75, sky)
            r = await ev("(() => { const S = Store.d.settings, l = R.lock3d; R.lock3d = false; const f = (lv, tr) => { S.t3lv = lv; S.t3try = tr; return R.autoLv(); }; const o = [f(3, 0), f(3, Date.now()), f(0, 0), f(2, Date.now() - 4 * 864e5)]; S.t3lv = 0; S.t3try = 0; R.lock3d = l; return o; })()"); check('자동 화질: 사흘에 한 번 한 단계 위에서 시작해 본다', r == [2, 3, 0, 1], r)
            await ev("R.qH = 0; R.lv0 = 0; R.lock3d = false; R.tryLv = 0; Store.d.settings.t3lv = 1; R.tryLv = performance.now() - 1; R.fint = 10; R.slow3 = 0; 0"); await pg.wait_for_timeout(300); check('자동 화질: 1분을 버티면 그 단계를 기억한다', await ev("Store.d.settings.t3lv === R.qH && R.tryLv === 0"), await ev("[Store.d.settings.t3lv, R.qH]"))
            await ev("R.qH = 3; R.lv0 = 1; T3.level(3); Object.defineProperty(R, 'fint', { get: () => 33.3, set() { }, configurable: true }); 0"); await pg.wait_for_function("R.cap30 === true", timeout=15000); check('자동 화질: 초당 30장으로 묶인 화면이면 원래 단계로 되돌린다', await ev("R.qH === 1 && Store.d.settings.t3lv === 1 && R.t3"), await ev("[R.qH, Store.d.settings.t3lv]"))
            check('화면: 오류 없음', not pg.errs, pg.errs[:3]); await pg.context.close()

        G = {'sensors': sensors, 'storage': storage, 'broken': broken, 'flow': flow, 'first': first, 'screen': screen}; want = [a for a in sys.argv[1:] if a in G] or list(G)
        for n, r in zip(want, await asyncio.gather(*[G[k]() for k in want], return_exceptions=True)):
            if isinstance(r, Exception): check(n + ' 묶음이 끝까지 돌았다', False, repr(r))
        await b.close()
    srv.shutdown(); print('모두 통과' if not bad else f'실패 {len(bad)}건: ' + ', '.join(bad)); sys.exit(1 if bad else 0)
asyncio.run(main())
