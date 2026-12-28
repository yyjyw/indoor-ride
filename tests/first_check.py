# 처음 타기 안내: 연결(취소·목록에 안 나옴) → 숫자 확인(절반·두 배) → 왼발 비율 → 첫 라이드 → 점검 글 복사, 다시 안 나오는지, 화면 크기
# 가짜 블루투스로 본다. 실제 기기 검증이 아니다.
# 사용법: python tests/first_check.py   (크롬 지정: 환경변수 CHROME)
import asyncio, functools, http.server, json, threading
from playwright.async_api import async_playwright
from ble_mock import FAKE, LAUNCH, ROOT

fails = []
def check(name, ok, detail=''):
    print(('PASS  ' if ok else 'FAIL  ') + name + (('   → ' + str(detail)) if detail != '' else ''))
    if not ok: fails.append(name)

PEDAL = '''(() => { let revs = 100, t = 0; window.__w = 40; window.__on = true; setInterval(() => { if (!__on || !__ble.power || !Sensors.pConn) return; revs = (revs + 1) & 0xFFFF; t = (t + 1024) & 0xFFFF;
  const b = new DataView(new ArrayBuffer(8)); b.setUint16(0, 0x20, true); b.setInt16(2, __w, true); b.setUint16(4, revs, true); b.setUint16(6, t, true); __ble.power.push([...new Uint8Array(b.buffer)]); }, 250); })(); 0'''

async def main():
    class Quiet(http.server.SimpleHTTPRequestHandler):
        def log_message(self, *a): pass
    http.server.ThreadingHTTPServer.request_queue_size = 64      # 기본 5 로는 PC 가 바쁠 때 연결이 거절된다
    srv = http.server.ThreadingHTTPServer(('127.0.0.1', 0), functools.partial(Quiet, directory=str(ROOT))); threading.Thread(target=srv.serve_forever, daemon=True).start()
    url = f'http://127.0.0.1:{srv.server_address[1]}/index.html'; shots = ROOT / 'tests/shots'; shots.mkdir(exist_ok=True)
    async with async_playwright() as p:
        b = await p.chromium.launch(**LAUNCH); errs = []; ctx = await b.new_context(viewport={'width': 1280, 'height': 800}, permissions=['clipboard-read', 'clipboard-write'])
        pg = await ctx.new_page(); ev = pg.evaluate; pg.on('pageerror', lambda e: errs.append(str(e))); pg.on('console', lambda m: errs.append('console:' + m.text) if m.type == 'error' and '404' not in m.text else None)
        await pg.add_init_script(FAKE); await pg.goto(url); await pg.wait_for_timeout(400); await ev("Store.d.settings.sound = false; Store.save(); 0"); await ev(PEDAL)
        now = lambda: pg.inner_text('#cardFirst li.on b'); txt = lambda: pg.inner_text('#cardFirst')

        # 1) 연결
        check('처음 열면 첫 단계만 펼쳐져 있다', await pg.is_visible('#cardFirst') and await now() == '파워미터 연결' and await pg.locator('#cardFirst li p').count() == 1, (await txt()).replace('\n', ' | ')[:120])
        await pg.screenshot(path=str(shots / 'first-1.png')); await ev("__ble.reject = 'NotFoundError'; 0"); await pg.click('[data-first="conn"]'); await pg.wait_for_timeout(150); t = await txt()
        check('목록에서 못 고르고 닫으면 확인할 것을 알려 준다', '목록에 안 나왔다면' in t and 'Favero' in t and '위치' in t and '다시 찾기' in t); await pg.screenshot(path=str(shots / 'first-2.png'))
        await ev("__ble.reject = 'NetworkError'; 0"); await pg.click('[data-first="conn"]'); await pg.wait_for_timeout(150); check('연결에 실패하면 까닭을 보여 준다', '연결 실패' in await txt())
        await ev("__on = false; 0"); await pg.click('[data-first="conn"]'); await pg.wait_for_function('Sensors.pConn'); await pg.wait_for_timeout(100)

        # 2) 숫자 확인
        check('연결되면 숫자 확인으로 넘어간다', await now() == '숫자 확인' and await ev("Store.d.settings.first") == 1); await pg.wait_for_timeout(600); check('값이 아직 없으면 페달을 돌리라고 한다', '아직 값이' in await txt())
        await pg.click('[data-first="zero"]'); await pg.wait_for_function("Sensors.zero.st === 'ok'"); await pg.wait_for_timeout(60); t = await txt(); check('영점부터 맞추게 하고 결과를 그 자리에서 알려 준다', '먼저 영점' in t and '영점을 맞췄어요' in t and '한 번 더' in t and await now() == '숫자 확인')
        await ev("__on = true; 0"); await pg.wait_for_timeout(1300); w = await pg.inner_text('#fsW'), await pg.inner_text('#fsC'); check('들어온 파워와 회전수가 뜬다', w[0] == '40' and abs(int(w[1]) - 60) <= 3, w); await pg.screenshot(path=str(shots / 'first-3.png'))
        el = await pg.query_selector('[data-first="same"]'); await pg.wait_for_timeout(1200); check('숫자가 바뀌는 동안 버튼을 새로 그리지 않는다', await ev("e => e.isConnected", el))
        await pg.click('[data-first="half"]'); await pg.wait_for_timeout(600); w2 = await pg.inner_text('#fsW'), await pg.inner_text('[data-first="half"]'); check('「절반이에요」: 두 배로 바뀌고 다시 견줄 수 있다', w2[0] == '80' and '두 배' in w2[1] and await ev("Store.d.settings.double && document.getElementById('optDouble').checked"), w2)
        await pg.click('[data-first="half"]'); await pg.wait_for_timeout(600); check('다시 누르면 되돌아온다', await pg.inner_text('#fsW') == '40' and not await ev("Store.d.settings.double"))
        await ev("UI.setMeter({ legL: 62 }); 0"); await pg.wait_for_timeout(600); check('왼발 비율을 바꿔도 견주는 숫자는 가민과 같은 자(왼발×2)', await pg.inner_text('#fsW') == '40'); await ev("UI.setMeter({ legL: 50 }); 0")
        await pg.locator('[data-first="same"]').first.click()

        # 3) 왼발 비율 (선택)
        check('비슷하면 왼발 비율로', await now() == '왼발 비율 재기' and '고정하는 로라에서만' in await txt()); await pg.click('[data-first="leg"]'); check('「재 보기」가 재기 화면을 연다', await pg.is_visible('#leg')); await pg.click('[data-leg="close"]')
        await pg.click('[data-first="later"]'); check('나중에 하기로 하면 라이드로', await now() == '10분 달려 보기'); await pg.screenshot(path=str(shots / 'first-4.png'))
        await ev("__ble.failConnects = 1; __ble.drop(); 0"); await pg.wait_for_timeout(100); check('끊기면 연결 단계로 돌아가고 버튼은 잠긴다', await now() == '파워미터 연결' and await pg.is_disabled('[data-first="conn"]')); await pg.wait_for_function('Sensors.pConn', timeout=9000); check('다시 이어지면 하던 단계로', await now() == '10분 달려 보기')

        # 4) 첫 라이드 → 결과 화면
        await ev("Store.d.settings.gfx = '2d'; Store.d.settings.mode = 'race'; Store.d.settings.route = 'alpine'; 0"); await pg.click('[data-first="ride"]'); await pg.wait_for_function('!!Game.ride && !UI.prep'); check('강변 자유 라이드로 출발한다', await ev("Game.ride.mode === 'free' && Game.ride.rt.id === 'river'"))
        await ev("Game.timeScale = 12; 0"); await pg.wait_for_timeout(6000); await ev("__ble.drop(); 0"); await pg.wait_for_function('Sensors.pConn', timeout=9000); await pg.wait_for_timeout(9500); await ev("Game.pause(true); 0"); await pg.click('#btnEnd'); await pg.wait_for_selector('#summary:not(.hidden)', timeout=15000)
        check('첫 라이드의 결과 화면에 점검 글 안내가 붙는다', await pg.is_visible('#firstSum'), await ev("Store.d.history.length && Store.d.history[0].dist")); await pg.click('[data-act="diag"]'); await pg.wait_for_timeout(200); clip = await ev("navigator.clipboard.readText()")
        check('점검 글이 복사된다', '복사했어요' in await pg.inner_text('#firstSum') and '[인도어 라이드 기기 점검]' in clip); line = [x for x in clip.split('\n') if x.startswith('마지막')]; print('      ' + '\n      '.join(line))
        check('점검 글에 끊김·회전수·라이드 요약이 있다', any('끊김 1번' in x for x in line) and any('마지막 라이드: 강변' in x and 'rpm' in x for x in line))

        # 5) 끝
        await pg.click('[data-act="home"]'); check('홈에서는 다섯 번째 단계가 끝난 것으로 보인다', await now() == '점검 글 복사' and '복사했어요' in await txt()); await pg.click('#cardFirst li.on [data-first="end"]'); check('닫으면 사라진다', await pg.is_hidden('#cardFirst'))
        await pg.reload(); await pg.wait_for_timeout(300); check('새로 열어도 안 나온다', await pg.is_hidden('#cardFirst')); check('페이지 오류 없음', not errs, errs[:3])

        # 6) 누구에게 보이나
        async def fresh(js):
            c = await b.new_context(viewport={'width': 360, 'height': 740}); q = await c.new_page(); await q.add_init_script(FAKE); await q.goto(url); await q.wait_for_timeout(250); await q.evaluate(js); await q.evaluate("Store.save(); 0"); await q.reload(); await q.wait_for_timeout(300); return c, q
        ride = "{ date: Date.now(), day: dayStr(), route: 'river', routeName: '강변', mode: 'free', time: 700, dist: 4000, avgP: 60, sim: %s }"
        c, q = await fresh("Store.d.history = [" + ride % 'false' + "]; delete Store.d.settings.first; 0"); check('이미 실제로 타던 사람에게는 안 나온다', await q.is_hidden('#cardFirst')); await c.close()
        c, q = await fresh("Store.d.history = [" + ride % 'true' + "]; 0"); check('시뮬레이션 기록만 있으면 나온다', await q.is_visible('#cardFirst')); await q.click('.first-top [data-first="end"]'); await q.reload(); await q.wait_for_timeout(200); check('「그만 보기」를 누르면 다시 안 나온다', await q.is_hidden('#cardFirst')); await c.close()

        # 7) 화면 크기: 넘치지 않고, 누르는 곳이 44px 이상
        for w, h in [(360, 740), (780, 360), (800, 1280), (1280, 800)]:
            c, q = await fresh("0"); await q.set_viewport_size({'width': w, 'height': h}); await q.evaluate("Sensors.none = true; Store.d.settings.first = 1; First.render(); 0"); bad = []
            for step in range(4):
                await q.evaluate(f"First.key = ''; First.at = () => {step}; First.render(); 0"); r = await q.evaluate("(() => { const c = cardFirst.getBoundingClientRect(), B = [...cardFirst.querySelectorAll('button')].map(b => b.getBoundingClientRect()); return [document.documentElement.scrollWidth <= innerWidth, B.every(b => b.height >= 44 && b.right <= c.right && b.left >= c.left), Math.round(c.height)]; })()"); bad += [] if r[0] and r[1] else [(step, r)]
                if w == 360 and step == 1: await q.screenshot(path=str(shots / 'first-360.png'))
            check(f'{w}×{h}: 넘치는 것 없음, 누르는 곳 44px 이상', not bad, bad); await c.close()

        # 8) 블루투스를 못 쓰는 화면: PC 는 앱 주소 QR(찍은 그림을 다시 읽어 본다), 안드로이드의 다른 브라우저는 크롬으로 여는 단추
        async def noble(kind, **kw):
            c = await b.new_context(**kw); q = await c.new_page(); q.on('pageerror', lambda e: errs.append(str(e)))
            await q.add_init_script("Object.defineProperty(navigator, 'bluetooth', { configurable: true, value: " + kind + " });"); await q.goto(url); await q.wait_for_timeout(400); return c, q
        c, q = await noble("Object.assign(new EventTarget(), { on: false, getAvailability: async function () { return this.on; } })", viewport={'width': 1280, 'height': 800}); el = await q.query_selector('.first-qr'); await el.scroll_into_view_if_needed(); await el.screenshot(path=str(shots / 'first-qr.png'))
        try: import cv2; got = cv2.QRCodeDetector().detectAndDecode(cv2.imdecode(__import__('numpy').fromfile(str(shots / 'first-qr.png'), 'uint8'), 1))[0]
        except ImportError: got = None; print('      (cv2 가 없어 QR 을 읽어 보지는 못함)')
        check('PC: 블루투스가 없으면 앱 주소 QR 이 나오고 읽힌다', el is not None and (got is None or got == 'https://' + await q.evaluate('First.URL')), got); await (await q.query_selector('#cardFirst')).screenshot(path=str(shots / 'first-pc.png'))
        await q.evaluate("navigator.bluetooth.on = true; navigator.bluetooth.dispatchEvent(new Event('availabilitychanged')); 0"); await q.wait_for_timeout(300); check('블루투스를 켜면 새로고침 없이 연결 버튼이 나온다', await q.is_visible('#cardFirst [data-first="conn"]') and await q.query_selector('.first-qr') is None); await c.close()
        c, q = await noble('undefined', viewport={'width': 360, 'height': 740}, user_agent='Mozilla/5.0 (Linux; Android 14; SM-X200) AppleWebKit/537.36 (KHTML, like Gecko) Version/4.0 Chrome/140.0 Safari/537.36', is_mobile=True, has_touch=True); h = await q.evaluate("(document.querySelector('#cardFirst a') || {}).href"); check('안드로이드의 다른 브라우저: 크롬으로 여는 단추', h == 'intent://yyjyw.github.io/indoor-ride/#Intent;scheme=https;package=com.android.chrome;end' and await q.query_selector('.first-qr') is None, h); await q.screenshot(path=str(shots / 'first-chrome.png')); await c.close(); check('오류 없음(끝까지)', not errs, errs[:3])
        await b.close()
    print(f"\n{'실패 ' + str(len(fails)) + '개: ' + ', '.join(fails) if fails else '모두 통과'}"); raise SystemExit(1 if fails else 0)

if __name__ == '__main__': asyncio.run(main())
