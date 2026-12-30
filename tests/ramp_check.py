# 램프 테스트: 못 버티면 거기서 끝나고 최고 1분 파워의 75% 를 FTP 로 제안하는지 (시뮬레이션 파워. FTP 200 W 로 두었을 때, 모를 때(0 → 어림), 너무 높게 두었을 때)
import asyncio, os, sys, json, pathlib
from playwright.async_api import async_playwright
ROOT = pathlib.Path(__file__).resolve().parent.parent; URL = (ROOT / 'index.html').as_uri(); OUT = str(ROOT / 'tests' / 'shots'); fails = []
def check(name, ok, detail=''):
    print(('PASS  ' if ok else 'FAIL  ') + name + ('   -> ' + str(detail) if detail != '' else ''))
    if not ok: fails.append(name)
async def run(b, hold, out, ftp=200):
    pg = await b.new_page(viewport={'width': 1280, 'height': 800}); errs = []
    pg.on('pageerror', lambda e: errs.append(str(e))); pg.on('console', lambda m: errs.append(m.text) if m.type == 'error' else None)
    await pg.goto(URL); await pg.evaluate(f'UI.setFtp({ftp})'); await pg.click('#btnSim'); await pg.click('[data-mode="workout"]'); await pg.evaluate("UI.allWo = UI.allRt = true; UI.renderHome()"); await pg.click('[data-wo="ramp"]')
    await pg.click('#btnStart')
    # hold: 버틸 수 있는 최대 파워(W). 목표가 그보다 높아지면 hold 로만 낸다
    await pg.evaluate("window.__said = []; const o = Voice.say.bind(Voice); Voice.say = (t, p) => { window.__said.push(t); return o(t, p); }")
    await pg.evaluate(f"Sensors.simAuto = false; Game.timeScale = 40; window.__h = setInterval(() => {{ const r = Game.ride; if (!r || r.done || !r.wo) return; const st = r.wo.def.steps[r.wo.i]; if (st) Sensors.simTarget = Math.min({hold}, Math.round(st[1] * r.ftp)); }}, 20)")
    await pg.wait_for_timeout(2500); await pg.screenshot(path=out + f'/ramp-ride-{hold}.jpg', type='jpeg', quality=75)
    await pg.wait_for_selector('#summary:not(.hidden)', timeout=90000)
    res = await pg.evaluate("JSON.stringify({t: Game.last ? Game.last.time : null, h: Store.d.history[0] && {time: Math.round(Store.d.history[0].time), best60: Store.d.history[0].best[60], newFtp: Store.d.history[0].newFtp, how: Store.d.history[0].ftpHow, wo: Store.d.history[0].woId, score: Store.d.history[0].woScore}})")
    card = await pg.evaluate("[...document.querySelectorAll('#summary .card')].map(c => c.innerText).filter(t => /FTP 테스트 결과/.test(t)).join('|')")
    said = await pg.evaluate("window.__said.slice(-4)")
    h = json.loads(res)['h']
    if ftp == 0:
        check('FTP 를 어림(80 W)으로 시작해 110 W 까지 버티면: 25분쯤, FTP 83 W', h['wo'] == 'ramp' and 1200 <= h['time'] <= 1560 and h['best60'] == 110 and h['newFtp'] == 83, h)
    elif hold == 100:
        check('FTP 설정(200 W)이 실제보다 훨씬 높아 일찍 끝나도 값이 나오고 다시 재라고 알려 준다', h['time'] < 720 and h['newFtp'] == 75 and '너무 일찍 끝났어요' in card and 'FTP를 75 W로 바꾸기' in card, [h['time'], h['newFtp'], card.replace('\n', ' ')])
    elif hold < 9999:
        check('260 W 까지만 버티면 18단계에서 끝남 (약 22분)', h['wo'] == 'ramp' and 1320 <= h['time'] <= 1345, h['time'])
        check('최고 1분 파워의 75% 를 FTP 로 제안', h['best60'] == 260 and h['newFtp'] == 195, [h['best60'], h['newFtp']])
        check('결과 화면에 계산 방법과 바꾸기 버튼', '최고 1분 파워 260 W의 75%' in card and 'FTP를 195 W로 바꾸기' in card, card.replace('\n', ' '))
        check('끝나기 전에 말로 경고', any('파워가 떨어졌어요' in t for t in said), said)
    else:
        check('끝까지 버티면 26단계 뒤에 끝남 (31분)', h['time'] == 1860 and h['newFtp'] == 309, [h['time'], h['newFtp']])
    check(f'오류 없음 ({hold}, FTP {ftp})', not errs, errs[:3])
    await pg.screenshot(path=out + f'/ramp-sum-{hold}.jpg', type='jpeg', quality=75, full_page=True); await pg.close()
async def main():
    async with async_playwright() as p:
        b = await p.chromium.launch(executable_path=os.environ['CHROME'], headless=True, args=['--no-sandbox', '--allow-file-access-from-files', '--ignore-gpu-blocklist', '--enable-unsafe-swiftshader'])
        await asyncio.gather(run(b, 260, OUT), run(b, 9999, OUT), run(b, 110, OUT, 0), run(b, 100, OUT))
        await b.close()
    print('\n' + ('모두 통과' if not fails else '실패 ' + str(len(fails)) + '건')); sys.exit(1 if fails else 0)
asyncio.run(main())
