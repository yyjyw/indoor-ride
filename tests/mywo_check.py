# 내 워크아웃 만들기: 글 해석, 저장, 목록에 나오고 달려지는지, 지우기, 잘못 적었을 때 안내
import asyncio, os, sys, json, pathlib
from playwright.async_api import async_playwright
ROOT = pathlib.Path(__file__).resolve().parent.parent; URL = (ROOT / 'index.html').as_uri(); OUT = str(ROOT / 'tests' / 'shots'); fails = []
def check(name, ok, detail=''):
    print(('PASS  ' if ok else 'FAIL  ') + name + ('   -> ' + str(detail) if detail != '' else ''))
    if not ok: fails.append(name)
async def main():
    async with async_playwright() as p:
        b = await p.chromium.launch(executable_path=os.environ.get('CHROME') or None, headless=True, args=['--no-sandbox', '--ignore-gpu-blocklist', '--enable-unsafe-swiftshader'])
        pg = await b.new_page(viewport={'width': 400, 'height': 860}); errs = []
        pg.on('pageerror', lambda e: errs.append(str(e))); pg.on('console', lambda m: errs.append(m.text) if m.type == 'error' else None)
        await pg.goto(URL); ev = pg.evaluate
        P = lambda t: ev("t => JSON.stringify(MyWo.parse(t, 200))", t)
        r = json.loads(await P('10분 55%, 5x(3분 110%, 2분 50%), 10분 50%'))
        check('기본 꼴: 12단계 45분', len(r['steps']) == 12 and r['total'] == 2700 and r['steps'][0] == [600, 0.55, '워밍업'] and r['steps'][1] == [180, 1.1, 'VO2max'] and r['steps'][-1][2] == '쿨다운', r.get('total'))
        r = json.loads(await P('5분 100W\n3 x (1분 30초 300w; 90초 50%)\n20s 200%'))
        check('줄바꿈·와트·초·1분 30초', [s[:2] for s in r['steps']] == [[300, 0.5], [90, 1.5], [90, 0.5], [90, 1.5], [90, 0.5], [90, 1.5], [90, 0.5], [20, 2.0]], r)
        r = json.loads(await P('2x(10분 90%, 2x(1분 120%, 1분 50%))'))
        check('되풀이 안의 되풀이', len(r.get('steps', [])) == 10 and r['total'] == 1680, r.get('total'))
        bad = {'': '적어', '10분': '세기', '110%': '시간', '3분 500%': '250%', '2x(3분 100%': '괄호', '1분 100%': '2분', '3초 100%, 5분 60%': '5초', '50x(3분 100%, 3분 50%)': '40번', '아무 말': '시간'}
        for t, want in bad.items():
            r = json.loads(await P(t)); check('잘못 적음 → 안내: ' + repr(t), 'err' in r and want in r['err'], r.get('err', r))
        # 화면에서 만들기
        await pg.click('#btnSim'); await pg.click('[data-mode="workout"]'); n0 = await ev('WORKOUTS.length')
        await pg.click('#btnMyWo'); await pg.fill('#myWoName', '<b>내 인터벌</b>'); await pg.fill('#myWoText', '3분 55%, 3x(1분 120%, 1분 50%), 2분 50%')
        info = await pg.inner_text('#myWoInfo'); bars = await ev("document.querySelectorAll('#myWoBars i').length")
        check('적는 대로 미리 보기', '8단계' in info and '11:00' in info and bars == 8, [info, bars])
        await pg.screenshot(path=OUT + '/mywo-edit.jpg', type='jpeg', quality=75)
        await pg.fill('#myWoText', '3분'); check('잘못 적으면 저장 안 됨', '세기' in await pg.inner_text('#myWoInfo') and (await pg.click('#myWoSave') or True) and await ev('WORKOUTS.length') == n0)
        await pg.fill('#myWoText', '3분 55%, 3x(1분 120%, 1분 50%), 2분 50%'); await pg.click('#myWoSave')
        st = json.loads(await ev("JSON.stringify({n: WORKOUTS.length, sel: Store.d.settings.workout, saved: JSON.parse(localStorage.getItem('indoorRide.v1')).myWo.length, hidden: document.getElementById('myWoEdit').classList.contains('hidden'), tag: !!document.querySelector('.wo-card b b'), txt: document.querySelector('.wo-card.on').innerText, order: WORKOUTS.map(w => w.id).slice(-3).map(x => x.slice(0, 2))})"))
        check('저장하면 목록에 생기고 골라짐 (테스트 2종 앞)', st['n'] == n0 + 1 and st['sel'].startswith('my') and st['saved'] == 1 and st['hidden'] and st['order'] == ['my', 'ra', 'ft'], st)
        check('이름의 꺾쇠는 글자로 보임', not st['tag'] and '<b>내 인터벌</b>' in st['txt'] and '11분' in st['txt'], st['txt'])
        await pg.reload(); check('새로고침 뒤에도 남음', await ev("WORKOUTS.some(w => w.custom) && Store.d.settings.workout.startsWith('my')"))
        await pg.click('#btnSim'); label = await pg.inner_text('#btnStart'); await pg.click('#btnStart'); await ev('Sensors.simAuto = true; Game.timeScale = 40')
        await pg.wait_for_timeout(1500); await pg.screenshot(path=OUT + '/mywo-ride.jpg', type='jpeg', quality=75)
        await pg.wait_for_selector('#summary:not(.hidden)', timeout=60000)
        h = json.loads(await ev("JSON.stringify({t: Math.round(Store.d.history[0].time), id: Store.d.history[0].woId, score: Store.d.history[0].woScore, name: Store.d.history[0].woName, tag: !!document.querySelector('#summary .sum-sub b')})"))
        check('내 워크아웃을 끝까지 달림 (11분, 정확도 기록)', 655 <= h['t'] <= 665 and h['id'].startswith('my') and h['score'] > 50 and not h['tag'], [label, h])
        await pg.click('[data-act="home"]') if await pg.query_selector('[data-act="home"]') else await pg.reload()
        await pg.wait_for_selector('#home:not(.hidden)'); await pg.click('[data-mode="workout"]')
        pg.once('dialog', lambda d: asyncio.ensure_future(d.accept())); await pg.click('[data-wdel]'); await pg.wait_for_timeout(300)
        check('지우면 목록·저장에서 빠지고 기본 워크아웃으로', await ev("WORKOUTS.length") == n0 and await ev("Store.d.settings.workout === 'tempo' && JSON.parse(localStorage.getItem('indoorRide.v1')).myWo.length === 0"))
        for i in range(6): await ev(f"MyWo.add('w{i}', '5분 60%')")
        check('5개까지만', await ev('Store.d.myWo.length') == 5 and '5개까지' in (await ev("MyWo.add('x', '5분 60%').err")))
        await ev("(() => { const d = JSON.parse(localStorage.getItem('indoorRide.v1')); d.myWo = [{ id: 'myx', name: 'a', steps: [[60, 9, 'x']] }, { id: 'bad' }, null, d.myWo[0]]; d.settings.workout = 'gone'; localStorage.setItem('indoorRide.v1', JSON.stringify(d)); })()")
        await pg.reload(); check('깨진 저장 데이터는 버리고 열림', await ev("Store.d.myWo.length === 1 && Store.d.settings.workout === 'tempo'") and await pg.is_visible('#btnStart'))
        check('오류 없음', not errs, errs[:3]); await b.close()
    print('\n' + ('모두 통과' if not fails else '실패 ' + str(len(fails)) + '건')); sys.exit(1 if fails else 0)
asyncio.run(main())
