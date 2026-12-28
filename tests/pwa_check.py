# 홈 화면 설치·오프라인 실행 검사: 서비스 워커가 등록되고, 네트워크를 끊어도 페이지가 다시 열리는지 본다.
# 사용법: python tests/pwa_check.py   (크롬 지정: 환경변수 CHROME)
import asyncio, os, pathlib, sys, threading, functools, http.server, json
from playwright.async_api import async_playwright
ROOT = pathlib.Path(__file__).resolve().parent.parent
CHROME = os.environ.get('CHROME')
LAUNCH = dict(args=['--no-sandbox'], **({'executable_path': CHROME} if CHROME else {}))
fails = []
def check(name, ok, detail=''):
    print(('PASS  ' if ok else 'FAIL  ') + name + (('   → ' + str(detail)) if detail != '' else ''))
    if not ok: fails.append(name)
async def main():
    handler = functools.partial(http.server.SimpleHTTPRequestHandler, directory=str(ROOT))
    handler.log_message = lambda *a, **k: None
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
        await b.close()
    print('\n' + ('모두 통과' if not fails else '실패 ' + str(len(fails)) + '건'))
    sys.exit(1 if fails else 0)
asyncio.run(main())
