# 내 워크아웃 만들기: 글 해석, 저장, 목록에 나오고 달려지는지, 지우기, 잘못 적었을 때 안내
import asyncio, os, sys, json, pathlib
from playwright.async_api import async_playwright
ROOT = pathlib.Path(__file__).resolve().parent.parent; URL = (ROOT / 'index.html').as_uri(); OUT = str(ROOT / 'tests' / 'shots'); fails = []
def check(name, ok, detail=''):
    print(('PASS  ' if ok else 'FAIL  ') + name + ('   -> ' + str(detail) if detail != '' else ''))
    if not ok: fails.append(name)
async def main():
    async with async_playwright() as p:
        b = await p.chromium.launch(executable_path=os.environ.get('CHROME') or None, headless=True, args=['--no-sandbox', '--allow-file-access-from-files', '--ignore-gpu-blocklist', '--enable-unsafe-swiftshader'])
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
        await pg.click('#btnSim'); await pg.click('[data-mode="workout"]'); await pg.evaluate("UI.allWo = UI.allRt = true; UI.renderHome()"); n0 = await ev('WORKOUTS.length')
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
        await pg.wait_for_selector('#home:not(.hidden)'); await pg.click('[data-mode="workout"]'); await pg.evaluate("UI.allWo = UI.allRt = true; UI.renderHome()")
        pg.once('dialog', lambda d: asyncio.ensure_future(d.accept())); await pg.click('[data-wdel]'); await pg.wait_for_timeout(300)
        check('지우면 목록·저장에서 빠지고 기본 워크아웃으로', await ev("WORKOUTS.length") == n0 and await ev("Store.d.settings.workout === 'tempo' && JSON.parse(localStorage.getItem('indoorRide.v1')).myWo.length === 0"))
        # 파일에서 가져오기: 즈위프트(.zwo), ERG(와트), MRC(%)
        ZWO = """<workout_file><author>t</author><name>Test SST</name><description>d</description><sportType>bike</sportType><workout>
          <Warmup Duration="600" PowerLow="0.45" PowerHigh="0.75"/><SteadyState Duration="480" Power="0.9"><textevent timeoffset="10" message="go"/></SteadyState>
          <IntervalsT Repeat="4" OnDuration="60" OffDuration="120" OnPower="1.2" OffPower="0.5"/><FreeRide Duration="120"/><Cooldown Duration="300" PowerLow="0.3" PowerHigh="0.6"/></workout></workout_file>"""
        z = await ev("(t => { const r = MyWo.fromFile(t, 'x.zwo'); return r.err ? r : { name: r.def.name, total: r.total, n: r.def.steps.length, steps: r.def.steps }; })", ZWO) if False else await pg.evaluate("t => { const r = MyWo.fromFile(t, 'x.zwo'); return r.err ? r : { name: r.def.name, total: r.total, n: r.def.steps.length, steps: r.def.steps }; }", ZWO)
        st = z.get('steps') or []
        check('zwo: 이름·전체 시간(10+8+12+2+5분)', z.get('name') == 'Test SST' and z.get('total') == 2220, z)
        check('zwo: 워밍업은 올라가고 쿨다운은 내려감', st and st[0][2] == '워밍업' and st[0][1] < [x for x in st if x[2] == '워밍업'][-1][1] and st[-1][2] == '쿨다운' and [x for x in st if x[2] == '쿨다운'][0][1] > st[-1][1], st[:3] + st[-3:])
        check('zwo: 되풀이 4번(120% 1분 ↔ 50% 2분), 스윗스팟 8분', sum(1 for x in st if x[0] == 60 and x[1] == 1.2) == 4 and sum(1 for x in st if x[0] == 120 and x[1] == 0.5) == 4 and any(x[0] == 480 and x[1] == 0.9 for x in st), st)
        ERG = "[COURSE HEADER]\nVERSION = 2\nUNITS = ENGLISH\nDESCRIPTION = erg test\nFILE NAME = e.erg\nFTP = 250\nMINUTES WATTS\n[END COURSE HEADER]\n[COURSE DATA]\n0.00\t125\n5.00\t125\n5.00\t250\n10.00\t250\n10.00\t125\n13.00\t125\n[END COURSE DATA]\n"
        e = await pg.evaluate("t => { const r = MyWo.fromFile(t, 'e.erg'); return r.err ? r : { total: r.total, steps: r.def.steps.map(x => [x[0], x[1]]) }; }", ERG)
        check('erg: 와트를 파일의 FTP 로 나눠 비율로', e.get('steps') == [[300, 0.5], [300, 1], [180, 0.5]], e)
        MRC = "[COURSE HEADER]\nMINUTES PERCENT\n[END COURSE HEADER]\n[COURSE DATA]\n0 50\n4 90\n4 105\n9 105\n9 50\n12 50\n[END COURSE DATA]"
        m = await pg.evaluate("t => { const r = MyWo.fromFile(t, 'm.mrc'); return r.err ? r : { total: r.total, steps: r.def.steps.map(x => [x[0], x[1]]) }; }", MRC)
        ms = m.get('steps') or []
        check('mrc: 올라가는 구간은 계단으로, 전체 12분', m.get('total') == 720 and len(ms) >= 6 and ms[0][1] < ms[3][1] < 0.9 and [300, 1.05] in ms, m)
        check('모르는 파일은 안내', '.zwo' in ((await pg.evaluate("MyWo.fromFile('hello world', 'a.txt')")).get('err') or ''))
        check('가져온 것은 목록·저장에 들어감', await ev("Store.d.myWo.length === 3 && JSON.parse(localStorage.getItem('indoorRide.v1')).myWo.length === 3 && WORKOUTS.some(w => w.name === 'Test SST')"))
        import tempfile, os as _os
        tf = _os.path.join(tempfile.gettempdir(), 'ir_test.zwo'); open(tf, 'w', encoding='utf-8').write(ZWO.replace('Test SST', 'From File'))
        await pg.set_input_files('#woFile', tf); await pg.wait_for_timeout(400)
        check('파일 고르기 버튼으로 가져오기', await ev("WORKOUTS.some(w => w.name === 'From File') && Store.d.settings.workout === Store.d.myWo[3].id") and '가져왔어요' in await pg.inner_text('#myWoMsg'), await pg.inner_text('#myWoMsg'))
        await ev("Store.d.myWo.slice().forEach(d => MyWo.remove(d.id)); 0")
        for i in range(13): await ev(f"MyWo.add('w{i}', '5분 60%')")
        check('12개까지만', await ev('Store.d.myWo.length') == 12 and '12개까지' in (await ev("MyWo.add('x', '5분 60%').err")))
        await ev("(() => { const d = JSON.parse(localStorage.getItem('indoorRide.v1')); d.myWo = [{ id: 'myx', name: 'a', steps: [[60, 9, 'x']] }, { id: 'bad' }, null, d.myWo[0]]; d.settings.workout = 'gone'; localStorage.setItem('indoorRide.v1', JSON.stringify(d)); })()")
        await pg.reload(); check('깨진 저장 데이터는 버리고 열림', await ev("Store.d.myWo.length === 1 && Store.d.settings.workout === 'tempo'") and await pg.is_visible('#btnStart'))
        check('오류 없음', not errs, errs[:3]); await b.close()
    print('\n' + ('모두 통과' if not fails else '실패 ' + str(len(fails)) + '건')); sys.exit(1 if fails else 0)
asyncio.run(main())
