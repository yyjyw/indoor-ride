# 라이드 기록장: 지난 라이드를 다시 열면 그때의 결과 화면·그래프·FIT·TCX 가 그대로인지, 지난번과 비교, 그래프 짚기, 한 개 지우기, 백업·복원, IndexedDB 를 못 쓸 때
# 가짜 페달로 탄 기록이다. 사용법: python tests/log_check.py [ride|store ...]   (이름을 안 주면 둘 다 동시에. 크롬 지정: 환경변수 CHROME)
import asyncio, functools, http.server, json, os, pathlib, sys, threading
sys.path.insert(0, str(pathlib.Path(__file__).resolve().parent)); sys.dont_write_bytecode = True
from playwright.async_api import async_playwright
from ble_mock import FAKE, LAUNCH
from first_check import PEDAL
ROOT = pathlib.Path(__file__).resolve().parent.parent; fails = []; SHOTS = ROOT / 'tests/shots'
def check(name, ok, detail=''):
    print(('PASS  ' if ok else 'FAIL  ') + name + (('   → ' + str(detail)[:320]) if detail != '' else ''), flush=True)
    if not ok: fails.append(name)

KEEP = "Object.assign(Store.d.settings, { sound: false, voice: false, amb: false, quest: false, gfx: '2d', first: 9, fs: false }); Store.save(); UI.renderHome(); 0"
CARDS = "[...document.querySelectorAll('#sumBody .card')].map(c => c.innerText)"
GRAPH = "document.getElementById('anChart').toDataURL().length + ':' + [...document.getElementById('anChart').getContext('2d').getImageData(0, 0, document.getElementById('anChart').width, document.getElementById('anChart').height).data].reduce((a, v) => (a * 31 + v) | 0, 7)"

async def open_page(ctx, url, errs, init=''):
    pg = await ctx.new_page(); pg.on('pageerror', lambda e: errs.append(str(e))); pg.on('console', lambda m: errs.append('console:' + m.text) if m.type == 'error' and '404' not in m.text else None)
    await pg.add_init_script(FAKE)
    if init: await pg.add_init_script(init)
    await pg.goto(url); await pg.wait_for_timeout(300); return pg
async def ride(pg, watt, scale=60, end=None):      # 가짜 페달로 끝까지(또는 end 초까지) 달리고 결과 화면에서 멈춘다
    if not await pg.evaluate('Sensors.pConn'): await pg.click('#btnPower'); await pg.wait_for_function('Sensors.pConn'); await pg.evaluate(PEDAL)
    await pg.evaluate(f'window.__w = {watt}; 0'); await pg.click('#btnStart'); await pg.wait_for_function('!!Game.ride && !UI.prep && !Game.ride.done', timeout=60000); await pg.evaluate(f'Game.timeScale = {scale}; 0')
    if end: await pg.wait_for_function(f'Game.ride.t > {end}', timeout=60000); await pg.evaluate('Game.finish(false); 0')
    await pg.wait_for_function("!document.getElementById('summary').classList.contains('hidden')", timeout=90000); await pg.evaluate('Game.timeScale = 1; 0'); await pg.wait_for_timeout(150)
async def files(pg):
    out = []
    for q in ('#btnFit', '[data-act="tcx"]'):
        async with pg.expect_download() as d: await pg.click(q)
        out.append(pathlib.Path(await (await d.value).path()).read_bytes())
    return out
async def home(pg): await pg.click('.sum-bar [data-act="home"]'); await pg.wait_for_timeout(120)
async def reopen(pg, n=0): await pg.locator('#history [data-ride]').nth(n).click(); await pg.wait_for_function("!document.getElementById('summary').classList.contains('hidden')", timeout=5000); await pg.wait_for_timeout(150)

async def g_ride(b, url):
    errs = []; ctx = await b.new_context(viewport={'width': 1180, 'height': 800}, accept_downloads=True); pg = await open_page(ctx, url, errs); ev = pg.evaluate; await ev(KEEP)
    check('기록이 없으면 안내만', '아직 기록이 없어요' in await pg.inner_text('#history') and await ev('Log.n') == 0)
    await ev("Object.assign(Store.d.settings, { mode: 'race', route: 'crit', laps: 1 }); Store.save(); UI.renderHome(); 0"); await ride(pg, 70)
    c0, g0, f0 = await ev(CARDS), await ev(GRAPH), await files(pg); r0 = await ev('({ time: UI.lastRes.time, n: UI.lastRes.track.p.length, avg: UI.lastRes.avgP, place: UI.lastRes.place })')
    check('첫 라이드: 결과 화면에 비교 카드가 없다', await pg.locator('#cmpCard').count() == 0 and r0['n'] > 60, r0); await pg.screenshot(path=str(SHOTS / 'log-new.png'), full_page=True)

    # 1) 그래프 짚기
    await ev("document.getElementById('anChart').scrollIntoView({ block: 'center' }); 0"); await pg.wait_for_timeout(80); box = await (await pg.query_selector('#anChart')).bounding_box(); bad = []
    for fx in (0.0, 0.31, 0.66, 1.0):
        x = box['x'] + 36 + fx * (box['width'] - 42); await pg.mouse.move(x, box['y'] + 60); tx = await pg.inner_text('#anPt'); k = await ev('UI.lastRes.track'); n = len(k['p']); i = round(fx * (n - 1)); w = k['p'][max(0, i - 4):i + 1]; w = round(sum(w) / len(w))
        o = await ev(f'Log.at(UI.lastRes.track, {i})'); left = await ev("parseFloat(document.getElementById('anLine').style.left)")
        if abs(o['w'] - w) > 1 or abs(o['km'] - k['d'][i] / 1000) > 1e-6 or f"{o['w']} W" not in tx or f"{k['d'][i] / 1000:.2f} km" not in tx or abs(left - (36 + fx * (box['width'] - 42))) > 1: bad.append((fx, i, w, o, tx, left))
    check('그래프를 짚으면 그 순간의 파워·거리가 나온다(기록과 같은 값)', not bad, bad or tx.replace('\n', ' '))
    await pg.mouse.move(box['x'] - 200, box['y'] + 60); check('그래프 밖에서는 바뀌지 않는다', await pg.inner_text('#anPt') == tx)

    # 2) 다시 열기: 카드 글자·그래프 화소·FIT·TCX 가 처음과 같은가
    await home(pg); await pg.wait_for_timeout(200); row = await pg.inner_text('#history'); check('홈 화면 「지난 라이드」에 한 줄이 생긴다', '도심' in row or '크리테' in row, row.replace('\n', ' | ')); TOP = "document.querySelector('#history [data-ride]').getBoundingClientRect().top"; await ev("document.getElementById('cardHist').scrollIntoView({ block: 'center' }); 0"); y0 = await ev(TOP)
    async def same(tag):
        c1, g1, f1 = await ev(CARDS), await ev(GRAPH), await files(pg); live = ('XP', '훈련 부하', '이번 주', '첫 라이드'); a = [t for t in c0 if not any(k in t.split('\n')[0] for k in live)]; z = [t for t in c1 if not any(k in t.split('\n')[0] for k in live)]
        check(tag + ': 구간·순위·분석·파워 커브 카드가 그때와 같다', a == z and len(a) >= 3, (len(a), len(z), [t[:30] for t in z]) if a != z else [t.split('\n')[0] for t in z]); check(tag + ': 그래프의 화소가 같다', g1 == g0, (g0, g1)); check(tag + ': FIT·TCX 파일이 바이트까지 같다', f1 == f0, [len(x) for x in f1])
    await reopen(pg); await same('다시 열기'); t = await pg.inner_text('#sumBody'); check('다시 볼 때는 그때의 결과만 보여 준다(레벨·FTP 제안·이번 주 계획 없음)', 'XP' not in t.split('구간')[0] and await pg.locator('.xp-card, #ftpUpCard, #firstSum, [data-act="again"]').count() == 0 and '목록으로' in t and '오전' in t or '오후' in t)
    await home(pg); y1 = await ev(TOP); check('목록으로 돌아오면 보던 자리 그대로', abs(y1 - y0) <= 2 and await ev('window.scrollY') > 200, (y0, y1)); await reopen(pg); await pg.go_back(); await pg.wait_for_timeout(200); check('뒤로 가기로도 목록으로 돌아온다', await pg.is_visible('#home') and abs(await ev(TOP) - y0) <= 2, (y0, await ev(TOP)))
    await pg.reload(); await pg.wait_for_timeout(500); check('새로고침 뒤에도 남아 있다', await ev('Log.n') == 1); await reopen(pg); await same('새로고침 뒤'); await home(pg)

    # 3) 같은 코스를 더 세게 → 지난번과 비교
    await ride(pg, 95); a, z = await ev('Store.d.history.map(h => ({ time: h.time, avg: h.avgP, ease: h.ease, pk: h.pk }))'); d = round(z['time'] - a['time']); m = f'{d // 60}분' + (f' {d % 60}초' if d % 60 else '') if d >= 60 else f'{d}초'; t = await pg.inner_text('#cmpCard')
    check('같은 코스를 다시 타면 지난번과 비교한다', f'지난번보다 {m} 빨랐어요' in t and f"지난번 {z['avg']} W" in t and f"+{a['avg'] - z['avg']}" in t, t.replace('\n', ' | ')); await pg.locator('#cmpCard').screenshot(path=str(SHOTS / 'log-cmp.png'))
    c = await ev("(() => { const r = UI.lastRes, H = Store.d.history, L = Log.same(r).length, f = o => { const s = Object.assign({}, H[1]); Object.assign(H[1], o); const n = Log.same(r).length; Object.assign(H[1], s); return n; }; return [L, f({ laps: 3 }), f({ ease: 100 }), f({ sim: true }), f({ completed: false }), f({ route: 'river' }), f({ mode: 'free' })]; })()"); check('랩 수·오르막 부담·시뮬레이션·중단·다른 코스는 견주지 않는다', c == [1, 0, 0, 0, 0, 0, 0], c)
    t = await ev("(() => { const h = Store.d.history[1], s = h.pk; h.pk = UI.lastRes.pk * 2; const o = Log.cmpHtml(UI.lastRes); h.pk = s; return o; })()"); check('왼발 비율을 바꿨으면 지난 파워를 지금의 자로 고쳐 견준다', f"지난번 {round(z['avg'] / 2)} W" in t, t[:200])
    hr = await ev("(() => { const r = Object.assign({}, UI.lastRes, { avgHr: 130, avgP: 71 }), h = Store.d.history[1], s = h.avgHr; h.avgHr = 137; const o = Log.cmpHtml(r); h.avgHr = s; return o; })()"); check('비슷한 힘에 심박이 낮아지면 알려 준다', '심박이 7 낮아졌어요' in hr and '지난번 137 bpm' in hr)
    await home(pg); await reopen(pg, 1); check('먼저 탄 라이드를 열면 나중 것과 견주지 않는다', await pg.locator('#cmpCard').count() == 0 and abs(await ev('UI.lastRes.time') - r0['time']) < 0.01)

    # 4) 이대로 다시 타기, 하나만 지우기
    await ev("Object.assign(Store.d.settings, { mode: 'free', route: 'jeju' }); 0"); await pg.click('[data-act="redo"]'); await pg.wait_for_timeout(100); check('「이대로 다시 타기」: 그때의 모드와 코스가 골라진다', await ev("Store.d.settings.mode + Store.d.settings.route + window.scrollY") == 'racecrit0', await pg.inner_text('#btnStart'))
    T = "({ n: Store.d.history.length, r: Store.d.totals.rides, d: Math.round(Store.d.totals.dist), t: Store.d.tssLog[Store.d.history[0].day], b: Store.d.best[60], log: Log.n })"; o0 = await ev(T); hs = await ev('Store.d.history.map(h => ({ dist: h.dist, tss: h.tss, b: h.best[60] }))'); pg.once('dialog', lambda d: asyncio.ensure_future(d.dismiss())); await reopen(pg, 0); await pg.click('[data-act="del"]'); await pg.wait_for_timeout(150); check('지우기를 취소하면 그대로', await ev(T) == o0)
    pg.once('dialog', lambda d: asyncio.ensure_future(d.accept())); await pg.click('[data-act="del"]'); await pg.wait_for_function("!document.getElementById('home').classList.contains('hidden')"); await pg.wait_for_timeout(250); o1 = await ev(T)
    check('하나만 지우면 목록·누적·훈련 부하·최고 파워에서 빠진다', o1 == {'n': 1, 'r': 1, 'd': round(hs[1]['dist']), 't': hs[1]['tss'], 'b': hs[1]['b'], 'log': 1}, (o0, o1)); await reopen(pg, 0); check('남은 라이드는 그대로 열린다', await ev(GRAPH) == g0); await home(pg)

    # 5) 백업에 그래프까지 → 다른 기기에서 복원
    async with pg.expect_download() as d: await pg.click('#btnBackup')
    raw = pathlib.Path(await (await d.value).path()).read_text(encoding='utf-8'); bk = json.loads(raw); check('백업 파일에 그래프까지 들어간다', len(bk['rides']) == 1 and len(bk['rides'][0]['track']['p']) == r0['n'], f'{len(raw) / 1024:.0f} KB')
    c2 = await b.new_context(viewport={'width': 1180, 'height': 800}, accept_downloads=True); p2 = await open_page(c2, url, errs); p2.on('dialog', lambda d: asyncio.ensure_future(d.accept()))
    async def restore(o):
        async with p2.expect_navigation(): await p2.set_input_files('#bakFile', {'name': 'b.json', 'mimeType': 'application/json', 'buffer': json.dumps(o, ensure_ascii=False).encode()})
        await p2.wait_for_timeout(500)
    await restore(bk); await reopen(p2); check('다른 기기에서 불러와도 그래프와 파일이 같다', await p2.evaluate(GRAPH) == g0 and await files(p2) == f0)
    evil = json.loads(raw); E = '"><img src=x onerror="window.__bad=1">'; q = evil['rides'][0]; q['routeName'] = E; q['mission'] = E; q['table'][0]['c'] = E; q['table'][0]['name'] = E; q['newAch'] = [{'icon': E, 'name': E, 'desc': E}]; q['woName'] = E; evil['data']['history'][0]['routeName'] = E; evil['data']['history'][0]['mission'] = E; evil['rides'].append({'date': 5, 'track': {'p': 'x'}}); evil['rides'].append(None)
    await restore(evil); await reopen(p2); await p2.wait_for_timeout(300); check('백업 파일의 글자가 화면 코드로 읽히지 않는다', not await p2.evaluate('window.__bad') and await p2.locator('#sumBody img, #history img').count() == 0 and await p2.evaluate('Log.n') == 2)
    del bk['rides']; await restore(bk); check('그래프가 없는 옛 백업을 불러오면 이 기기의 그래프는 남겨 둔다', await p2.evaluate('Log.n') == 2)
    p2.once('dialog', lambda d: None)
    async with p2.expect_navigation(): await p2.click('#btnWipe')
    await p2.wait_for_timeout(400); check('「기록 모두 지우기」는 그래프도 지운다', await p2.evaluate('Log.n') == 0 and await p2.evaluate('Store.d.history.length') == 0); check('오류 없음(ride)', not errs, errs); await ctx.close(); await c2.close()

async def g_store(b, url):
    errs = []
    # 1) IndexedDB 를 못 쓰는 브라우저
    ctx = await b.new_context(viewport={'width': 1180, 'height': 800}); pg = await open_page(ctx, url, errs, "Object.defineProperty(window, 'indexedDB', { get() { throw new DOMException('no', 'SecurityError'); } });"); ev = pg.evaluate; await ev(KEEP); await ev("Object.assign(Store.d.settings, { mode: 'free', route: 'river' }); Store.save(); UI.renderHome(); 0")
    await ride(pg, 80, end=300); check('IndexedDB 를 못 써도 결과 화면은 그대로 나온다', await pg.is_visible('#anChart') and await ev('Log.n') == -1); await home(pg); await reopen(pg); t = await pg.inner_text('#sumBody')
    check('그때는 다시 열어도 숫자만 보여 준다(파일 버튼은 숨김)', '숫자만 볼 수 있어요' in t and await pg.locator('#anChart, #btnFit, [data-act="tcx"]').count() == 0 and '평균 파워' in t); check('기기 점검 글에 적힌다', '기록장: 쓸 수 없음' in await ev('Diag.report()')); await ctx.close()
    # 2) 기기가 대답하지 않을 때: 3초 뒤 숫자만으로 연다
    ctx = await b.new_context(viewport={'width': 1180, 'height': 800}); pg = await open_page(ctx, url, errs, "Object.defineProperty(window, 'indexedDB', { value: { open: () => ({}) } });"); ev = pg.evaluate; await ev(KEEP)
    H = "(n => { const D = Store.d, now = new Date(2026, 11, 20, 19, 30); D.history = Array.from({ length: n }, (_, i) => { const d = new Date(now - i * 2 * 864e5); return { date: +d, day: dayStr(d), route: i % 3 ? 'river' : 'namsan', routeName: i % 3 ? '강변 순환' : '남산 벚꽃 업힐', laps: 1, mode: ['race', 'free', 'workout'][i % 3], woId: i % 3 === 2 ? 'tempo' : '', woName: i % 3 === 2 ? '템포 <3x10>' : '', completed: true, time: 900 + i * 61, dist: 5200 + i * 100, climb: 12, ftp: 80, avgP: 58, np: 60, maxP: 120, avgCad: 78, avgHr: 0, kj: 52, best: { 5: 110, 60: 80, 300: 65 }, newPr: 0, place: 1 + i % 9, field: 9, xp: 100, saved: true, tss: 20, ifv: 0.75, sim: false, ease: 40, pk: 1 }; }); D.totals.rides = n; Store.save(); UI.renderHome(); return 0; })"
    await ev(H + '(3)'); t0 = await ev('performance.now()'); await pg.locator('#history [data-ride]').first.click(); await pg.wait_for_function("!document.getElementById('summary').classList.contains('hidden')", timeout=8000); s = (await ev('performance.now()') - t0) / 1000; check('저장소가 대답하지 않으면 3초 뒤 숫자만으로 연다', 2.5 < s < 5 and '숫자만' in await pg.inner_text('#sumBody'), f'{s:.1f}초'); await ctx.close()
    # 3) 목록: 여섯 개까지, 펼치면 달마다 합계
    ctx = await b.new_context(viewport={'width': 1180, 'height': 800}); pg = await open_page(ctx, url, errs); ev = pg.evaluate; await ev(KEEP); await ev(H + '(40)'); check('목록은 여섯 개만 펼친다', await pg.locator('#history [data-ride]').count() == 6 and '34개 더 보기' in await pg.inner_text('#hMore'))
    await pg.click('#hMore'); L = await ev("Store.d.history.map(h => [h.day.slice(0, 7), h.dist, h.time])"); mons = sorted({x[0] for x in L}, reverse=True); hd = await pg.locator('.h-month').all_inner_texts(); want = [f"{m[:4]}년 {int(m[5:])}월\n{sum(1 for x in L if x[0] == m)}번 · {sum(x[1] for x in L if x[0] == m) / 1000:.1f} km" for m in mons]
    check('펼치면 모두 나오고 달마다 합계가 맞다', await pg.locator('#history [data-ride]').count() == 40 and len(hd) == len(mons) and all(a.startswith(w) for a, w in zip(hd, want)), hd)
    check('이름의 특수 글자가 그대로 보인다', '템포 <3x10>' in await pg.inner_text('#history')); await pg.click('#hMore'); check('다시 접힌다', await pg.locator('#history [data-ride]').count() == 6)
    # 4) 오래된 것부터 지워 300개를 지키고, 40개가 넘어도 잘리지 않는다
    n = await ev("(async () => { const T = { t0: 1, p: [1], c: [1], h: [undefined], d: [1], e: [1], w: [], gaps: [] }; Log.MAX = 5; for (let i = 1; i <= 7; i++) await Log.put({ date: i * 1000, track: T, newAch: [{ id: 'a', test() { } }] }); const L = await Log.list(); Log.MAX = 300; return [L.map(x => x.date), L[0].track.h, typeof L[0].newAch[0].test]; })()"); check('오래된 것부터 지워 정한 수를 지킨다(저장 못 하는 값은 뺀다)', n == [[3000, 4000, 5000, 6000, 7000], [0], 'undefined'], n)
    await ev(H + '(120)'); await pg.reload(); await pg.wait_for_timeout(400); check('40개가 넘는 목록도 다시 열 때 잘리지 않는다', await ev('Store.d.history.length') == 120)
    # 5) 긴 라이드 3시간: 저장하고 여는 시간과 크기
    m = await ev("(async () => { const N = 10800, A = f => Array.from({ length: N }, (_, i) => f(i)), T = { t0: Date.now(), p: A(i => 60 + (i * 7) % 40), c: A(i => 75 + i % 9), h: A(i => 120 + i % 30), d: A(i => +(i * 5.63).toFixed(1)), e: A(i => +(50 + 30 * Math.sin(i / 400)).toFixed(1)), w: A(i => 100 - i % 50), gaps: [] }, h = Store.d.history[0]; const a = performance.now(); const ok = await Log.put(Object.assign({}, h, { track: T })); const b = performance.now(); await Log.show(h.date); const c = performance.now(); return { ok, put: b - a, show: c - b, n: UI.lastRes.track.p.length }; })()"); check('3시간짜리도 1초 안에 저장하고 연다', m['ok'] and m['n'] == 10800 and m['put'] < 1000 and m['show'] < 1000, {k: round(v) if not isinstance(v, bool) else v for k, v in m.items()})
    # 6) 화면 크기: 목록과 결과 화면이 옆으로 넘치지 않는다
    wide = []
    for w, h in ((1180, 738), (800, 1180), (780, 360), (360, 740)):
        await pg.set_viewport_size({'width': w, 'height': h}); await ev("UI.goHome(); Log.more = false; UI.renderHome(); document.getElementById('cardHist').scrollIntoView(); 0"); await pg.wait_for_timeout(100); a = await ev("[document.documentElement.scrollWidth, Math.min(...[...document.querySelectorAll('.h-row')].map(r => r.offsetHeight)), [...document.querySelectorAll('.h-row > span')].some(s => s.scrollWidth > s.clientWidth + 1 && !s.classList.contains('h-name'))]"); await pg.locator('#cardHist').screenshot(path=str(SHOTS / f'log-list-{w}.png'))
        await ev('Log.show(Store.d.history[0].date)'); await pg.wait_for_timeout(150); s = await ev('document.documentElement.scrollWidth'); await pg.screenshot(path=str(SHOTS / f'log-old-{w}.png'), full_page=True)
        if a[0] > w or a[1] < 44 or a[2] or s > w: wide.append((w, a, s))
    check('네 가지 화면 크기에서 넘치지 않고 누르는 곳이 44 이상', not wide, wide); await ctx.close()
    # 7) 중단된 라이드(앱이 꺼짐)를 나중에 「여기까지 기록으로 저장」 해도 그래프가 남는다
    ctx = await b.new_context(viewport={'width': 1180, 'height': 800}); pg = await open_page(ctx, url, errs); ev = pg.evaluate; await ev(KEEP); await ev("Object.assign(Store.d.settings, { mode: 'free', route: 'river' }); Store.save(); UI.renderHome(); 0"); await pg.click('#btnPower'); await pg.wait_for_function('Sensors.pConn'); await ev(PEDAL)
    await ev('window.__w = 80; 0'); await pg.click('#btnStart'); await pg.wait_for_function('!!Game.ride && !UI.prep', timeout=60000); await ev('Game.timeScale = 60; 0'); await pg.wait_for_function('Game.ride.t > 200', timeout=60000); n = await ev('(() => { Game.pause(true); Game.snap(); return Game.ride.sp.length; })()'); await pg.reload(); await pg.wait_for_timeout(500)
    await pg.click('[data-live="save"]'); await pg.wait_for_selector('#anChart'); k0 = await ev('UI.lastRes.track.p.length'); g0 = await ev(GRAPH); await pg.wait_for_timeout(200); await home(pg); await reopen(pg); check('중단된 라이드를 나중에 저장해도 그래프까지 다시 열린다', k0 == n and await ev(GRAPH) == g0 and await ev('Log.n') == 1 and await pg.locator('#btnFit').count() == 1, (n, k0)); check('오류 없음(store)', not errs, errs); await ctx.close()

async def main():
    class Quiet(http.server.SimpleHTTPRequestHandler):
        def log_message(self, *a): pass
    http.server.ThreadingHTTPServer.request_queue_size = 64; SHOTS.mkdir(exist_ok=True)
    srv = http.server.ThreadingHTTPServer(('127.0.0.1', 0), functools.partial(Quiet, directory=str(ROOT))); threading.Thread(target=srv.serve_forever, daemon=True).start(); url = f'http://127.0.0.1:{srv.server_address[1]}/index.html'
    G = {'ride': g_ride, 'store': g_store}; names = sys.argv[1:] or list(G)
    async with async_playwright() as p:
        b = await p.chromium.launch(**LAUNCH); rs = await asyncio.gather(*[G[n](b, url) for n in names], return_exceptions=True); await b.close()
    for n, r in zip(names, rs):
        if isinstance(r, BaseException): check(n + ': 검사가 끝까지 돌았다', False, repr(r)[:600])
    print('\n' + ('모두 통과' if not fails else f'실패 {len(fails)}건: ' + ', '.join(fails))); return 1 if fails else 0
if __name__ == '__main__': sys.exit(asyncio.run(main()))
