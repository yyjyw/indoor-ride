# 기기 점검(Diag) 검사: 환경 줄, 파워미터 패킷 기록·해석, 주행 화면 속도 요약, 복사
#   python tests/diag_check.py
import asyncio, os, sys, pathlib, json
from playwright.async_api import async_playwright
ROOT = pathlib.Path(__file__).resolve().parent.parent
SHOTS = ROOT / 'tests' / 'shots'; SHOTS.mkdir(exist_ok=True)
fails = []
def check(name, ok, info=''):
    print(('PASS ' if ok else 'FAIL ') + name + ('' if ok else '  ' + str(info)[:700]))
    if not ok: fails.append(name)
async def main():
    async with async_playwright() as p:
        b = await p.chromium.launch(executable_path=os.environ.get('CHROME') or None, headless=True, args=['--no-sandbox', '--allow-file-access-from-files', '--ignore-gpu-blocklist', '--use-angle=d3d11', '--enable-gpu'])
        pg = await b.new_page(viewport={'width': 1280, 'height': 800}); errs = []
        pg.on('console', lambda m: errs.append(m.text[:300]) if m.type == 'error' else None); pg.on('pageerror', lambda e: errs.append('PAGEERROR ' + str(e)))
        ev = pg.evaluate
        await pg.goto((ROOT / 'index.html').as_uri()); await ev('localStorage.clear()'); await pg.reload(); await pg.wait_for_timeout(400)
        await ev("R.lock3d = true; Store.d.settings.sound = false; Store.d.settings.amb = false; 0")
        t = await ev("Diag.report()")
        check('환경 줄이 모두 나옴', all(k in t for k in ['브라우저:', '화면: 1280×800', '보안 연결', '블루투스:', '그래픽 칩:', '한국어 음성:', '설정:', '아직 받은 것 없음', '아직 없음']), t)
        # 가짜 패킷 3개: 크랭크만 있는 표준 형식(flags 0x0020), 균형 포함(0x0021), 크랭크 없음(0x0000)
        await ev("""(() => { const mk = a => new DataView(new Uint8Array(a).buffer);
          Sensors._onPower(mk([0x20, 0x00, 0xc8, 0x00, 0x10, 0x00, 0x00, 0x04])); Sensors._onPower(mk([0x21, 0x00, 0xd2, 0x00, 0x64, 0x11, 0x00, 0x00, 0x08])); Sensors._onPower(mk([0x00, 0x00, 0x2a, 0x00])); })()""")
        t = await ev("Diag.report()")
        check('받은 패킷이 16진수와 해석으로 나옴', '파워미터 패킷: 3개' in t and '2000c80010000004' in t and '파워 200 W' in t and '크랭크 회전 있음' in t and '좌우 균형 있음' in t and '파워 42 W' in t and '크랭크 회전 없음' in t, t)
        await ev("for (let i = 0; i < 30; i++) Sensors._onPower(new DataView(new Uint8Array([0x20, 0, i, 0, i, 0, 0, 4]).buffer)); 0")
        check('최근 10개만 들고 있음', await ev("Diag.pk.length") == 10 and await ev("Diag.n") == 33)
        # 주행 15초 → 화면 속도 요약이 저장됨
        if await ev("Sensors.src !== 'sim'"): await pg.click('#btnSim')
        await pg.click('[data-mode="free"]'); await pg.click('[data-route="river"]'); await pg.click('#btnStart'); await pg.wait_for_selector('#ride:not(.hidden)', timeout=60000)
        await ev("Sensors.simAuto = true; 0"); await pg.wait_for_timeout(17000)
        await pg.click('#btnMenu'); await pg.click('#btnEnd'); await pg.wait_for_selector('#summary:not(.hidden)'); await pg.wait_for_timeout(1500)
        last = await ev("JSON.parse(localStorage.getItem(Diag.KEY) || 'null')")
        check('주행이 끝나면 화면 속도 요약이 저장됨', bool(last) and last['sec'] >= 10 and 5 <= last['fps'] <= 400 and last['min'] <= last['fps'] and last['route'] == '강변 순환' and last['mode'] in ('고급 3D', '가벼운 3D', '2D'), last)
        await pg.click('[data-act="home"]')
        await ev("document.getElementById('cardDiag').open = true; 0"); await pg.wait_for_timeout(300)
        txt = await pg.inner_text('#diagTxt')
        check('홈 화면에서 펼치면 점검 글이 보이고 마지막 주행이 들어 있음', '마지막 주행의 화면: ' in txt and '평균 초당' in txt and '강변 순환' in txt, txt)
        await pg.click('#btnDiagCopy'); await pg.wait_for_timeout(500)
        check('복사 버튼을 누르면 안내가 뜸', len(await pg.inner_text('#diagMsg')) > 5, await pg.inner_text('#diagMsg'))
        el = await pg.query_selector('#cardDiag'); await el.scroll_into_view_if_needed(); await el.screenshot(path=str(SHOTS / 'diag.jpg'), type='jpeg', quality=88)
        check('콘솔 오류 없음', not errs, errs[:5])
        await b.close()
    print('\n' + ('모두 통과' if not fails else f'실패 {len(fails)}건: ' + ', '.join(fails)))
    sys.exit(1 if fails else 0)
asyncio.run(main())
