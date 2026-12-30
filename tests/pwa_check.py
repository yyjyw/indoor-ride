# 홈 화면 설치·오프라인 실행 검사: 서비스 워커가 등록되고, 네트워크를 끊어도 페이지가 다시 열리는지 본다.
# 새 버전이 올라왔을 때 검사: 깃허브 페이지처럼 「10분 동안은 저장분을 써도 된다」고 답하는 서버로, 바로 다시 열기·켜 둔 채 두기·느린 와이파이·서버 고장을 흉내 낸다.
# 사용법: python tests/pwa_check.py   (크롬 지정: 환경변수 CHROME)
import asyncio, hashlib, mimetypes, os, pathlib, re, sys, threading, time, functools, http.server, json
from playwright.async_api import async_playwright
ROOT = pathlib.Path(__file__).resolve().parent.parent
CHROME = os.environ.get('CHROME')
LAUNCH = dict(args=['--no-sandbox', '--allow-file-access-from-files'], **({'executable_path': CHROME} if CHROME else {}))
fails = []
def check(name, ok, detail=''):
    print(('PASS  ' if ok else 'FAIL  ') + name + (('   → ' + str(detail)) if detail != '' else ''))
    if not ok: fails.append(name)

class Hub:      # 깃허브 페이지처럼 답하는 서버. up() 하면 새 버전이 올라온 것이 된다. delay 는 느린 와이파이, down 은 서버 고장
    NEXT = '2099-01-01 abcdef0'
    def __init__(s):
        s.delay, s.down, s.over = 0, False, {}; o = s; mimetypes.add_type('text/javascript', '.js')
        class H(http.server.BaseHTTPRequestHandler):
            protocol_version = 'HTTP/1.1'
            def do_GET(h):
                n = h.path.split('?')[0].lstrip('/') or 'index.html'; time.sleep(o.delay); f = ROOT / n; b = b'' if o.down else o.over.get(n) or (f.read_bytes() if f.is_file() else b''); e = '"' + hashlib.sha1(b).hexdigest()[:16] + '"'; same = b and h.headers.get('If-None-Match') == e
                try:
                    h.send_response(503 if o.down else 304 if same else 200 if b else 404); h.send_header('Cache-Control', 'max-age=600'); h.send_header('ETag', e); h.send_header('Content-Type', mimetypes.guess_type(n)[0] or 'text/html')
                    if not same: h.send_header('Content-Length', str(len(b)))
                    h.end_headers()
                    if not same: h.wfile.write(b)
                except OSError: pass
            def log_message(h, *a): pass
        s.srv = http.server.ThreadingHTTPServer(('127.0.0.1', 0), H); s.srv.daemon_threads = True; threading.Thread(target=s.srv.serve_forever, daemon=True).start(); s.url = f'http://127.0.0.1:{s.srv.server_address[1]}/'
    def up(s):
        a = (ROOT / 'index.html').read_text(encoding='utf-8'); b = re.sub(r"const BUILD = '[^']+'", f"const BUILD = '{s.NEXT}'", a); assert a != b; s.over = {'index.html': b.encode('utf-8'), 'version.txt': (s.NEXT + '\n').encode()}

async def update(b):
    async def opened():      # 이미 한 번 열어 서비스 워커까지 준비된 기기
        h = Hub(); c = await b.new_context(viewport={'width': 1280, 'height': 800}); pg = await c.new_page(); await pg.goto(h.url); await pg.evaluate("navigator.serviceWorker.ready.then(() => 1)")
        await pg.wait_for_function('!!navigator.serviceWorker.controller', timeout=30000); return h, c, pg
    async def again(c, h, ms=20000): pg = await c.new_page(); await pg.goto(h.url, timeout=ms); await pg.wait_for_load_state('load'); return pg
    async def soon():
        h, c, pg = await opened(); v = await pg.evaluate('BUILD'); await pg.wait_for_timeout(400)
        check('지금 버전을 홈 화면 맨 아래와 기기 점검 글에 적음', re.fullmatch(r'\d{4}-\d\d-\d\d \w{7}', v) and v == (ROOT / 'version.txt').read_text(encoding='utf-8').strip() and await pg.inner_text('#appVer') == '버전 ' + v and '앱 버전: ' + v in await pg.evaluate('Diag.report()'), v)
        check('같은 버전이면 알림 없음', not await pg.is_visible('#newVer')); await pg.evaluate("Store.d.settings.route = 'jeju'; Store.save(); 0"); await pg.close(); h.up(); pg = await again(c, h)
        check('방금 열어 봤던 기기도 다시 열면 바로 새 버전', await pg.evaluate('BUILD') == Hub.NEXT and await pg.evaluate('Store.d.settings.route') == 'jeju' and not await pg.is_visible('#newVer'), await pg.evaluate('BUILD')); await pg.wait_for_timeout(500)
        await c.set_offline(True); await pg.close(); pg = await again(c, h); check('그다음 인터넷을 끊고 열어도 새 버전, 알림 없음', await pg.evaluate('BUILD') == Hub.NEXT and not await pg.is_visible('#newVer')); await c.close()
    async def left():
        h, c, pg = await opened(); h.up(); await pg.evaluate("Ver.at = -1e9; UI.show('ride'); Ver.check()"); await pg.wait_for_timeout(400); a = await pg.evaluate("newVer.classList.contains('hidden')"); await pg.evaluate("Sensors.pConn = true; UI.show('home'); 0")
        await pg.wait_for_selector('#newVer:not(.hidden)', timeout=8000); m = await pg.inner_text('#newVerMsg'); check('켜 둔 사이 새 버전이 나오면 홈 화면에서만 알림(달리는 중에는 안 물음)', a and '센서' in m, m)
        for w, hh in [(1280, 800), (780, 360), (400, 860)]:
            await pg.set_viewport_size({'width': w, 'height': hh}); r = await pg.evaluate("(() => { const a = newVer.getBoundingClientRect(), b = btnNewVer.getBoundingClientRect(), t = newVer.querySelector('span').getBoundingClientRect(), n = newVer.nextElementSibling; return { in: a.left >= 0 && a.right <= innerWidth + 1, gap: b.left - t.right, h: b.height, wide: document.documentElement.scrollWidth <= innerWidth + 1 }; })()"); check(f'알림의 자리와 단추 크기 {w}×{hh}', r['in'] and r['gap'] >= 0 and r['h'] >= 43 and r['wide'], r)
            if os.environ.get('SHOT'): await pg.screenshot(path=str(ROOT / 'tests' / 'shots' / f'newver-{w}.jpg'), type='jpeg', quality=88)
        async with pg.expect_navigation(): await pg.click('#btnNewVer')
        await pg.wait_for_load_state('load'); await pg.wait_for_timeout(400); check('알림을 누르면 새 버전으로 열리고 알림이 사라짐', await pg.evaluate('BUILD') == Hub.NEXT and not await pg.is_visible('#newVer')); await c.close()
    async def slow():
        h, c, pg = await opened(); old = await pg.evaluate('BUILD'); await pg.close(); h.up(); h.delay = 4.5; t0 = time.time(); pg = await again(c, h, 30000); s = round(time.time() - t0, 1); v = await pg.evaluate('BUILD'); check('와이파이가 느리면 저장해 둔 것으로 먼저 열림', v == old and s < 12, f'{s}초')
        await pg.wait_for_selector('#newVer:not(.hidden)', timeout=15000); check('느려서 이전 버전으로 열렸으면 알림이 뜸', True); await pg.wait_for_timeout(1500); await pg.close(); await c.set_offline(True); pg = await again(c, h); check('뒤에서 받아 둔 새 버전이 다음에 열림', await pg.evaluate('BUILD') == Hub.NEXT); await c.close()
    async def broken():
        h, c, pg = await opened(); v = await pg.evaluate('BUILD'); await pg.close(); h.down = True; pg = await again(c, h); check('서버가 고장 나도(503) 저장해 둔 것으로 열림', await pg.evaluate("typeof BUILD === 'string' ? BUILD : ''") == v and await pg.is_visible('#btnStart') and await pg.evaluate("typeof THREE === 'object'")); await c.close()
    await asyncio.gather(soon(), left(), slow(), broken())

async def main():
    class Quiet(http.server.SimpleHTTPRequestHandler):
        def log_message(s, *a): pass
    handler = functools.partial(Quiet, directory=str(ROOT))
    http.server.ThreadingHTTPServer.request_queue_size = 64      # 기본 5 로는 PC 가 바쁠 때 연결이 거절된다
    srv = http.server.ThreadingHTTPServer(('127.0.0.1', 0), handler)
    threading.Thread(target=srv.serve_forever, daemon=True).start()
    url = f'http://127.0.0.1:{srv.server_address[1]}/'
    man = json.loads((ROOT / 'manifest.webmanifest').read_text(encoding='utf-8'))
    check('매니페스트: 이름·시작 주소·아이콘 2개', man.get('name') and man.get('start_url') and len(man.get('icons', [])) == 2 and all((ROOT / i['src']).exists() for i in man['icons']))
    async with async_playwright() as p:
        b = await p.chromium.launch(**LAUNCH); ctx = await b.new_context(); pg = await ctx.new_page(); errs = []
        pg.on('pageerror', lambda e: errs.append(str(e)))
        await pg.goto(url)
        check('페이지에 매니페스트 연결', await pg.evaluate("!!document.querySelector('link[rel=manifest]')"))
        # 「앱으로 설치」 버튼: 크롬이 설치할 수 있다고 알려 주기 전에는 안 보이고, 알려 주면 보이고, 누르면 설치 창을 띄운 뒤 사라진다 (가짜 신호로 확인)
        check('설치 신호 전에는 설치 버튼 없음', await pg.evaluate("!document.getElementById('btnInstall')"))
        await pg.evaluate("(() => { const e = new Event('beforeinstallprompt', { cancelable: true }); e.prompt = () => { window.__asked = 1; }; e.userChoice = Promise.resolve({ outcome: 'accepted' }); window.dispatchEvent(e); })()")
        check('설치 신호가 오면 버튼이 보임', await pg.is_visible('#btnInstall'))
        await pg.click('#btnInstall'); await pg.wait_for_timeout(200)
        check('버튼을 누르면 설치 창을 부르고 사라짐', await pg.evaluate("window.__asked === 1 && !document.getElementById('btnInstall')"))
        ok = await pg.evaluate("navigator.serviceWorker.ready.then(r => !!r.active)")
        check('서비스 워커 등록·활성', ok)
        await pg.reload(); await pg.wait_for_timeout(500)
        check('서비스 워커가 페이지를 맡음', await pg.evaluate('!!navigator.serviceWorker.controller'))
        srv.shutdown(); srv.server_close(); await ctx.set_offline(True)          # 서버를 끄고 네트워크도 끊는다
        await pg.reload(); await pg.wait_for_timeout(500)
        check('오프라인에서 다시 열림', await pg.title() == '인도어 라이드' and await pg.is_visible('#btnStart'), await pg.title())
        await pg.click('#btnSim'); await pg.click('#btnStart'); await pg.wait_for_function('!!Game.ride && Game.warm === 0', timeout=60000); await pg.evaluate('Sensors.simAuto=true; Game.timeScale=20')
        try: await pg.wait_for_function('Game.ride.dist > 25', timeout=60000)
        except Exception: pass
        check('오프라인에서 주행 시작', await pg.evaluate('Game.ride.dist > 20'), await pg.evaluate('Math.round(Game.ride.dist)'))
        check('오류 없음', not errs, errs[:3])
        await ctx.close(); await update(b)
        await b.close()
    print('\n' + ('모두 통과' if not fails else '실패 ' + str(len(fails)) + '건'))
    sys.exit(1 if fails else 0)
asyncio.run(main())
