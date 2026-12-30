# 음성 안내, GPX 내 코스, 훈련 부하(IF·TSS·체력 추이), 파워 커브, FTP 올리기 제안 검사
# 사용법: python tests/feature_check.py   (크롬 지정: 환경변수 CHROME)
# 음성은 가짜 speechSynthesis 로 "무슨 말을 하려 했는지"만 본다. 실제 소리가 나는지는 이 검사로 알 수 없다.
import asyncio, os, sys, math, pathlib
from playwright.async_api import async_playwright
ROOT = pathlib.Path(__file__).resolve().parent.parent
SHOTS = ROOT / 'tests' / 'shots'; SHOTS.mkdir(exist_ok=True)
CHROME = os.environ.get('CHROME')
LAUNCH = dict(args=['--no-sandbox', '--allow-file-access-from-files'], **({'executable_path': CHROME} if CHROME else {}))
fails = []
def check(name, ok, detail=''):
    print(('PASS  ' if ok else 'FAIL  ') + name + (('   -> ' + str(detail)) if detail != '' else ''))
    if not ok: fails.append(name)

# --- 검사용 GPX: 둘레 6 km 원형 코스. 1~3 km 는 6% 오르막(120 m), 3~5.5 km 는 내리막 ---
def make_gpx(with_ele=True, name='검사용 고갯길', total=6000.0, step=15.0, loop=True, top=120.0):
    lat0, lon0, rad = 37.55, 127.0, total / (2 * math.pi); pts = []
    n = int(total / step)
    for i in range(n + 1):
        s = i * step; a = s / rad
        if loop: lat = lat0 + (rad * math.cos(a)) / 111320.0; lon = lon0 + (rad * math.sin(a)) / (111320.0 * math.cos(math.radians(lat0)))
        else: lat = lat0 + s / 111320.0; lon = lon0 + 0.0002 * math.sin(s / 300.0)
        if loop: e = 50 + (0 if s < 1000 else top * (s - 1000) / 2000 if s < 3000 else top * (1 - (s - 3000) / 2500) if s < 5500 else 0)
        else: e = 50 + top * s / total
        e += 0.8 * math.sin(i * 1.7)        # GPS 고도 잡음
        pts.append(f'<trkpt lat="{lat:.6f}" lon="{lon:.6f}">' + (f'<ele>{e:.1f}</ele>' if with_ele else '') + '<time>2026-12-01T00:00:00Z</time></trkpt>')
    return ('<?xml version="1.0" encoding="UTF-8"?>\n<gpx version="1.1" creator="feature_check" xmlns="http://www.topografix.com/GPX/1/1">\n'
            f'<metadata><name>{name}</name></metadata><trk><name>{name}</name><trkseg>\n' + '\n'.join(pts) + '\n</trkseg></trk></gpx>\n')

FAKE_SPEECH = '''
window.__spoken = []; window.__cancel = 0;
Object.defineProperty(window, 'speechSynthesis', { value: { speaking: false, pending: false, speak(u) { window.__spoken.push(u.text); }, cancel() { window.__cancel++; }, getVoices() { return []; } }, configurable: true });
window.SpeechSynthesisUtterance = function (t) { this.text = t; };
window.__wl = { req: 0, rel: 0 };
Object.defineProperty(navigator, 'wakeLock', { value: { request: async () => { window.__wl.req++; const o = { _l: [], addEventListener(t, f) { this._l.push(f); }, async release() { window.__wl.rel++; this._l.forEach(f => f()); } }; window.__wlLast = o; return o; } }, configurable: true });
'''
NO_SPEECH = "Object.defineProperty(window, 'speechSynthesis', { value: undefined, configurable: true }); window.SpeechSynthesisUtterance = undefined;"
BAD_SPEECH = "Object.defineProperty(window, 'speechSynthesis', { get() { throw new Error('speech broken'); }, configurable: true }); window.SpeechSynthesisUtterance = function () { throw new Error('utterance broken'); };"
NONBLANK = "(id => { const c = document.getElementById(id); if (!c || !c.width) return 0; const d = c.getContext('2d').getImageData(0, 0, c.width, c.height).data; let n = 0; for (let i = 3; i < d.length; i += 4) if (d[i]) n++; return n; })"

async def finish(pg, scale=80):
    await pg.evaluate(f'Sensors.simAuto=true; Game.timeScale={scale}')
    for _ in range(1200):
        if await pg.evaluate('!!Game.ride.done'): break
        await pg.wait_for_timeout(100)
    try: await pg.wait_for_selector('#summary:not(.hidden)', timeout=15000)      # 결과 화면은 완주 뒤 2.6초(고급 3D 는 색종이 때문에 4.2초)에 뜬다
    except Exception: pass
    await pg.wait_for_timeout(400)

async def main():
    tmp = SHOTS / 'gpx'; tmp.mkdir(exist_ok=True)
    files = {'climb.gpx': make_gpx(), 'flat.gpx': make_gpx(with_ele=False, name='고도 없는 길'), 'oneway.gpx': make_gpx(name='편도 오르막', total=5000, loop=False, top=300),
             'bad.gpx': '<gpx><trk><trkseg><trkpt lat="37.5" lon="127.0"><ele>10</ele>', 'empty.gpx': '<?xml version="1.0"?><gpx version="1.1"><metadata><name>x</name></metadata></gpx>',
             'short.gpx': make_gpx(total=400, name='짧은 길'), 'long.gpx': make_gpx(total=130000, step=60, loop=False, top=800, name='아주 긴 길'), 'junk.gpx': 'PK\x03\x04 this is not xml at all \x00\x01\x02', 'xss.gpx': make_gpx(with_ele=False, name='&lt;img src=x onerror=window.__xss=1&gt;')}
    for k, v in files.items(): (tmp / k).write_text(v, encoding='utf-8')
    F = lambda k: str(tmp / k)
    async with async_playwright() as p:
        b = await p.chromium.launch(**LAUNCH)
        ctx = await b.new_context(viewport={'width': 1280, 'height': 800})
        await ctx.add_init_script(FAKE_SPEECH)
        pg = await ctx.new_page(); errs = []
        pg.on('pageerror', lambda e: errs.append(str(e)))
        pg.on('console', lambda m: errs.append('console:' + m.text) if m.type == 'error' else None)
        pg.on('dialog', lambda d: asyncio.ensure_future(d.accept()))
        await pg.goto((ROOT / 'index.html').as_uri()); await pg.wait_for_timeout(300)
        ev = pg.evaluate
        ncards = lambda: ev("document.querySelectorAll('[data-route]').length")
        async def imp(k):
            await pg.set_input_files('#gpxFile', F(k)); await pg.wait_for_timeout(350)
            return await pg.inner_text('#gpxMsg'), await ev("document.getElementById('gpxMsg').className")

        # ---------- GPX ----------
        check('처음에는 코스 12개, 음성 안내 켜짐', await ncards() == 12 and await ev("document.getElementById('optVoice').checked && Store.d.settings.voice===true"))
        for k in ['bad.gpx', 'junk.gpx', 'empty.gpx', 'short.gpx']:
            msg, cls = await imp(k)
            check(f'잘못된 파일 {k} → 안내만 뜨고 코스는 그대로', 'bad' in cls and len(msg) > 5 and await ncards() == 12, msg)
        msg, cls = await imp('flat.gpx')
        st = await ev("(d => JSON.stringify({theme:d.theme, tag:d.tag, maxG:Math.max(...d.sections.map(s=>Math.abs(s[1]))), km:ROUTES[d.id].len/1000, timed:d.timed.map(t=>t.type)}))(ROUTE_DEFS[ROUTE_DEFS.length-1])")
        check('고도 없는 GPX → 평지 코스로 들어가고 그렇게 알려 줌', 'ok' in cls and '평지로' in msg and await ncards() == 13 and '"maxG":0' in st and '"theme":"river"' in st, msg + ' | ' + st)
        await pg.click('[data-del]'); await pg.wait_for_timeout(200)
        check('지우기 → 코스 12개, 저장소에서도 사라짐', await ncards() == 12 and await ev("Store.d.custom.length===0 && Store.d.settings.route==='river' && JSON.parse(localStorage.getItem('indoorRide.v1')).custom.length===0"), await pg.inner_text('#gpxMsg'))
        msg, cls = await imp('oneway.gpx')
        st = await ev("(d => JSON.stringify({theme:d.theme, km:+(ROUTES[d.id].len/1000).toFixed(2), gain:Math.round(ROUTES[d.id].gain), n:d.sections.length, kom:d.timed.filter(t=>t.type==='kom').length, close:+(ROUTES[d.id].elev[ROUTES[d.id].n]-ROUTES[d.id].elev[0]).toFixed(2)}))(ROUTE_DEFS[ROUTE_DEFS.length-1])")
        gain1 = await ev("Math.round(ROUTES[ROUTE_DEFS[ROUTE_DEFS.length-1].id].gain)")
        check('편도 오르막 GPX(5 km, +300 m) → 오르막이 살아 있고 돌아오는 내리막이 붙음', '내리막' in msg and 270 <= gain1 <= 320 and '"kom":1' in st, msg + ' | ' + st)
        await pg.click('[data-del]'); await pg.wait_for_timeout(200)
        msg, cls = await imp('long.gpx')
        st = await ev("(d => ({km:ROUTES[d.id].len/1000, n:d.sections.length, gain:Math.round(ROUTES[d.id].gain), theme:d.theme, bytes:JSON.stringify(d).length}))(ROUTE_DEFS[ROUTE_DEFS.length-1])")
        check('130 km GPX → 앞쪽 120 km 만 불러오고 그렇게 알려 줌, 구간 300개 이하', '120 km만' in msg and st['n'] <= 300 and 120 <= st['km'] <= 135, msg + ' | ' + str(st))
        await pg.click('#btnSim'); await pg.click('[data-mode="free"]'); await pg.click('#btnStart'); await pg.wait_for_function('!!Game.ride && !Game.ride.done && !UI.prep'); await pg.wait_for_selector('#ride:not(.hidden)', timeout=60000); await ev('Sensors.simAuto=true; Game.timeScale=40'); await pg.wait_for_function('Game.ride.dist > 450', timeout=60000)
        lt = await ev("({t:Math.round(Game.ride.t), km:+(Game.ride.dist/1000).toFixed(2), ms:+R.ms.toFixed(1)})")
        check('120 km 코스에서도 주행이 돌아감', lt['km'] > 0.3 and not errs, str(lt) + ' ' + str(errs[:2]))
        await ev('Game.timeScale=1'); await pg.click('#btnMenu'); await pg.click('#btnEnd'); await pg.wait_for_timeout(400); await pg.click('[data-act="home"]'); await pg.click('#btnSim')
        await pg.click('[data-del]'); await pg.wait_for_timeout(200)
        msg, cls = await imp('xss.gpx')
        check('이름에 태그가 든 GPX → 글자로만 보이고 실행되지 않음', await ev('window.__xss===undefined') and await ev("document.querySelector('[data-route]:last-child b').textContent.includes('<img')"), await ev("document.querySelector('[data-route]:last-child b').textContent"))
        await pg.click('[data-del]'); await pg.wait_for_timeout(200)

        msg, cls = await imp('climb.gpx')
        gid = await ev("Store.d.settings.route")
        st = await ev("(d => JSON.stringify({name:d.name, theme:d.theme, tag:d.tag, km:+(ROUTES[d.id].len/1000).toFixed(2), gain:Math.round(ROUTES[d.id].gain), n:d.sections.length, maxC:Math.max(...d.sections.map(s=>Math.abs(s[2]))), maxG:Math.max(...d.sections.map(s=>Math.abs(s[1]))), timed:d.timed}))(ROUTES[Store.d.settings.route].def)")
        print('INFO  climb.gpx →', st)
        d = await ev("(d => ({km:ROUTES[d.id].len/1000, gain:ROUTES[d.id].gain, n:d.sections.length, maxC:Math.max(...d.sections.map(s=>Math.abs(s[2]))), maxG:Math.max(...d.sections.map(s=>Math.abs(s[1]))), kom:d.timed.find(t=>t.type==='kom')||null, theme:d.theme, name:d.name}))(ROUTES[Store.d.settings.route].def)")
        check('6 km 고갯길 GPX → 카드가 생기고 선택됨', 'ok' in cls and await ncards() == 13 and gid.startswith('gpx') and d['name'] == '검사용 고갯길', msg)
        check('길이 6 km 안팎, 오르막 120 m 안팎', 5.7 <= d['km'] <= 6.1 and 105 <= d['gain'] <= 135, f"{d['km']:.2f} km, +{d['gain']:.0f} m")
        check('구간 300개 이하, 굽이 ±4.5 이내, 경사 ±15% 이내, 있는 풍경 이름', d['n'] <= 300 and d['maxC'] <= 4.5 and d['maxG'] <= 15 and d['theme'] in ['river', 'hills', 'alpine', 'night', 'blossom', 'forest', 'coast'], f"n={d['n']} maxC={d['maxC']} maxG={d['maxG']} theme={d['theme']}")
        check('원형 코스의 굽이가 한쪽으로 고르게 잡힘(오른쪽 +)', await ev("(d => { const c = d.sections.slice(2, -2).map(s => s[2]); return Math.min(...c) > 0 && Math.max(...c) - Math.min(...c) < 0.4; })(ROUTES[Store.d.settings.route].def)"), await ev("ROUTES[Store.d.settings.route].def.sections.slice(0,6).map(s=>s[2]).join(',')"))
        k = d['kom']
        check('가장 큰 오르막(1~3 km)에 KOM 구간이 자동으로 생김', bool(k) and 800 <= k['start'] <= 1200 and 1700 <= k['len'] <= 2300, k)
        await pg.screenshot(path=str(SHOTS / 'feat-home-1280.jpg'), type='jpeg', quality=72, full_page=True)

        # ---------- 내 코스로 레이스 완주 ----------
        req0 = await ev('__wl.req')
        await pg.click('#btnSim'); await pg.click('[data-mode="race"]'); await pg.click('[data-laps="1"]'); await pg.click('#btnStart'); await pg.wait_for_function('!!Game.ride && !Game.ride.done && !UI.prep'); await pg.wait_for_timeout(300)
        check('라이드를 시작하면 화면 꺼짐 방지를 요청', await ev('__wl.req') == req0 + 1 and await ev('!!UI.wake'), await ev('JSON.stringify(__wl)'))
        await ev('__wlLast._l.forEach(f => f())')            # 화면이 가려져 시스템이 잠금을 푼 상황
        await ev("document.dispatchEvent(new Event('visibilitychange'))"); await pg.wait_for_timeout(200)
        check('화면으로 돌아오면 꺼짐 방지를 다시 요청', await ev('__wl.req') == req0 + 2 and await ev('!!UI.wake'), await ev('JSON.stringify(__wl)'))
        await ev('Sensors.simAuto=true; Game.timeScale=40')
        for _ in range(300):
            if await ev('Game.ride.t') >= 200: break
            await pg.wait_for_timeout(100)
        await ev('Game.timeScale=1'); await pg.wait_for_timeout(1200)
        await pg.screenshot(path=str(SHOTS / 'feat-ride-gpx.jpg'), type='jpeg', quality=72)
        rel0 = await ev('__wl.rel')
        await finish(pg, 40)
        r = await ev("(r => ({completed:r.completed, route:r.route, name:r.routeName, km:r.dist/1000, segs:r.segs.map(s=>s.type+':'+Math.round(s.time)), place:r.place, tss:r.tss, ifv:r.ifv, np:r.np, avgP:r.avgP, ftp:r.ftp, time:r.time, best:r.best, newBest:r.newBest}))(UI.lastRes)")
        print('INFO  결과:', r)
        check('내 코스를 끝까지 달려 결과 화면이 뜸', r['completed'] and r['route'] == gid and not await ev("document.getElementById('summary').classList.contains('hidden')") and '검사용 고갯길' in await pg.inner_text('#sumBody'), f"{r['km']:.2f} km, {r['place']}위")
        check('KOM 구간 기록이 남고 고스트·PR 이 저장됨', any(s.startswith('kom') for s in r['segs']) and await ev(f"!!Store.d.ghosts['{gid}:1' + easeTag(Store.d.settings.ease)] && !!Store.d.prs['{gid}:0' + easeTag(Store.d.settings.ease)]"), r['segs'])
        check('결과 화면이 뜨면 화면 꺼짐 방지를 풂', await ev('__wl.rel') == rel0 + 1 and await ev('!UI.wake'), await ev('JSON.stringify(__wl)'))
        sp = await ev('__spoken'); print('INFO  말한 것:', sp)
        check('음성: 출발·오르막 기어·구간 시작과 기록·완주 순위', any(x == '출발' for x in sp) and any('오르막이에요' in x for x in sp) and any('KOM 시작' in x for x in sp) and any(x.startswith('구간 기록') for x in sp) and any(x.startswith('완주') and '위' in x for x in sp))
        check('음성이 밀려 쌓이지 않음(말한 횟수가 주행 시간에 견줘 적음)', len(sp) <= 3 + r['time'] / 15, f"{len(sp)}번 / {r['time']:.0f}초")

        # ---------- 훈련 부하 ----------
        exp_if = (r['np'] or r['avgP']) / r['ftp']; nsec = await ev('UI.lastRes.track.p.length'); exp_tss = nsec * (r['np'] or r['avgP']) * exp_if / (r['ftp'] * 3600) * 100
        check('IF·TSS 계산값이 공식과 같음', abs(r['ifv'] - exp_if) < 0.006 and abs(r['tss'] - exp_tss) <= 0.51 and r['tss'] > 0, f"IF {r['ifv']} (기대 {exp_if:.3f}), TSS {r['tss']} (기대 {exp_tss:.1f})")
        txt = await pg.inner_text('#loadCard')
        check('결과 화면에 IF·TSS 표시', f"{r['ifv']:.2f}" in txt and str(r['tss']) in txt and 'TSS' in txt, txt[:80].replace('\n', ' | '))
        check('기록에 TSS·IF 저장', await ev('Store.d.history[0].tss === UI.lastRes.tss && Store.d.history[0].ifv === UI.lastRes.ifv && Store.d.tssLog[dayStr()] === Store.d.history.reduce((a, h) => a + h.tss, 0)'), await ev('JSON.stringify(Store.d.tssLog)'))
        # ---------- 파워 커브 ----------
        check('이번 라이드의 5초~5분 최고 파워가 모두 잡힘(긴 것일수록 낮거나 같음)', all(r['best'][str(d)] > 0 for d in [5, 15, 30, 60, 120, 300]) and all(r['best'][str(a)] >= r['best'][str(b)] for a, b in [(5, 15), (15, 30), (30, 60), (60, 120), (120, 300)]), r['best'])
        check('결과 화면 파워 커브 그래프가 그려지고 새 최고 표시', await ev(NONBLANK + "('pcChart')") > 500 and '새 최고' in await pg.inner_text('#pcCard') and len(r['newBest']) >= 6, r['newBest'])
        check('결과 화면 라이드 분석 그래프도 그대로 그려짐', await ev(NONBLANK + "('anChart')") > 500)
        await pg.screenshot(path=str(SHOTS / 'feat-sum-1280.jpg'), type='jpeg', quality=72, full_page=True)
        await pg.click('[data-act="home"]'); await pg.wait_for_timeout(300)
        txt = await pg.inner_text('#cardFit')
        check('홈 화면 체력 추이: 숫자·해석·그래프', 'CTL' in txt and 'ATL' in txt and '2주쯤' in await pg.inner_text('#fitDesc') and await ev(NONBLANK + "('fitChart')") > 300 and await ev('Train.fitness(Store.d).ctl > 0 && Train.fitness(Store.d).atl > Train.fitness(Store.d).ctl'), (await pg.inner_text('#fitNums')).replace('\n', ' ') + ' | ' + await pg.inner_text('#fitDesc'))
        bt = (await pg.inner_text('#bests')).replace('\n', ' ')
        check('홈 화면 최고 파워 칸이 15초·30초·2분까지 늘어남', all(x in bt for x in ['최고 5초', '최고 15초', '최고 30초', '최고 2분', '최고 20분']), bt)
        await pg.screenshot(path=str(SHOTS / 'feat-home2-1280.jpg'), type='jpeg', quality=72, full_page=True)
        best0 = await ev('JSON.stringify(Store.d.best)')
        await pg.reload(); await pg.wait_for_timeout(400)
        check('새로고침 후에도 내 코스·최고 파워·TSS 기록이 남아 있음', await ncards() == 13 and await ev('JSON.stringify(Store.d.best)') == best0 and await ev(f"!!ROUTES['{gid}'] && Store.d.settings.route==='{gid}' && Store.d.tssLog[dayStr()] > 0") and await ev(NONBLANK + "('fitChart')") > 300)
        # 이 기능이 생기기 전 기록(TSS 없음)은 평균 파워·시간으로 어림
        y = await ev("(() => { const d = dayStr(new Date(Date.now() - 3 * 864e5)); Store.d.history.push({ date: Date.now() - 3 * 864e5, day: d, route: 'river', routeName: '강변 순환', mode: 'free', time: 3600, dist: 30000, avgP: 150, np: 0, ftp: 200, best: {} }); return Train.daily(Store.d)[d]; })()")
        check('TSS 가 없는 예전 기록은 평균 파워·시간으로 어림(150 W·1시간·FTP 200 → 56)', y == 56, y)
        check('체력 계산: 날마다 TSS 100 이면 CTL·ATL 이 100 으로 다가감', await ev("(() => { const D = { history: [], settings: { ftp: 200 }, tssLog: {} }; for (let i = 0; i < 200; i++) D.tssLog[dayStr(new Date(Date.now() - i * 864e5))] = 100; const F = Train.fitness(D); return F.ctl > 98 && F.ctl <= 100 && F.atl > 99.9 && Math.abs(F.form) < 2 && F.days.length === 56 && F.span === 199 && !Train.formText(F).includes('2주쯤'); })()"))

        # ---------- FTP 올리기 제안 ----------
        await ev("UI.setFtp(200); 0")
        u = await ev("(() => { const mk = (w, n) => { const sp = new Array(n).fill(w), r = { best: Train.curve(sp), np: w, avgP: w, ftp: Store.d.settings.ftp, newFtp: 0 }; Train.score(r, sp); return [r.ftpUp, r.ftpFrom]; }; const f = Store.d.settings.ftp; return JSON.stringify({ ftp: f, a: mk(250, 1300), b: mk(250, 600), c: mk(100, 1300), d: mk(Math.round((f + 2) / 0.95), 1300), e: mk(300, 400) }); })()")
        check('FTP 제안 규칙: 20분 250 W → 238, 8분 250 W → 225, 낮으면 제안 없음, +3 W 미만도 없음, 8분 미만도 없음', '"a":[238,1200]' in u and '"b":[225,480]' in u and '"c":[0,0]' in u and '"d":[0,0]' in u and '"e":[0,0]' in u, u)
        await ev("Store.d.settings.ftp = 150; Store.d.settings.ftpSet = true; Store.save(); UI.renderHome()")
        await pg.click('#btnSim'); await pg.click('[data-mode="free"]'); await pg.click('[data-route="river"]'); await pg.click('#btnStart'); await pg.wait_for_function('!!Game.ride && !Game.ride.done && !UI.prep')
        await ev('Sensors.simAuto=false; Sensors.simTarget=300; Game.timeScale=80')
        for _ in range(600):
            if await ev('Game.ride.t') >= 570: break
            await pg.wait_for_timeout(100)
        await ev('Game.timeScale=1'); await pg.click('#btnMenu'); await pg.click('#btnEnd'); await pg.wait_for_timeout(500)
        up = await ev('UI.lastRes.ftpUp'); n_card = await ev("document.querySelectorAll('#ftpUpCard').length")
        check('FTP 150 W 로 두고 300 W 로 9분 반 → 「FTP를 N W로 올릴까요?」 카드', n_card == 1 and 255 <= up <= 285 and f'FTP를 {up} W로 올릴까요?' in await pg.inner_text('#ftpUpCard'), (await pg.inner_text('#ftpUpCard')).replace('\n', ' | ') if n_card else up)
        check('FTP 보다 훨씬 세게 탄 라이드의 IF 는 1 을 넘음', await ev('UI.lastRes.ifv') > 1.5, await ev('UI.lastRes.ifv'))
        await pg.screenshot(path=str(SHOTS / 'feat-sum-ftp.jpg'), type='jpeg', quality=72, full_page=True)
        await pg.click('#ftpUpCard [data-act="ftp"]')
        check('버튼을 누르면 FTP 가 바뀌어 저장됨', await ev('Store.d.settings.ftp') == up and await ev("JSON.parse(localStorage.getItem('indoorRide.v1')).settings.ftp") == up and await ev("+document.getElementById('inFtp').value") == up, await ev('Store.d.settings.ftp'))
        await pg.click('[data-act="home"]')

        # ---------- 음성: 워크아웃 단계, 켜고 끄기 ----------
        await ev('__spoken.length = 0')
        await pg.click('[data-mode="workout"]'); await pg.evaluate("UI.allWo = UI.allRt = true; UI.renderHome()"); await pg.click('[data-wo="3030"]'); await pg.click('#btnStart'); await pg.wait_for_function('!!Game.ride && !Game.ride.done && !UI.prep'); await finish(pg, 40)
        sp = await ev('__spoken'); ftp = await ev('UI.lastRes.ftp'); print('INFO  워크아웃에서 말한 것:', sp[:6], '…', len(sp), '개')
        check('음성: 워크아웃 단계가 바뀔 때 이름·목표 와트·시간', f'다음, 강하게, {math.floor(1.2 * ftp + 0.5)}와트, 30초' in sp and f'다음, 회복, {math.floor(0.5 * ftp + 0.5)}와트, 30초' in sp and any(x.startswith('출발. 워밍업') and '6분' in x for x in sp) and any('워크아웃 완료' in x for x in sp), sp[:4])
        check('음성: 긴 단계가 끝나기 10초 전에 다음 단계를 미리 알림', '10초 뒤, 강하게' in sp and '10초 뒤, 쿨다운' not in sp, [x for x in sp if x.startswith('10초')])
        check('음성: 워크아웃 단계 안내 수 = 단계 수', len([x for x in sp if x.startswith('다음, ')]) == 17, len([x for x in sp if x.startswith('다음, ')]))
        await pg.click('[data-act="home"]'); await ev('__spoken.length = 0')
        await pg.evaluate("document.getElementById('cardSet').open = true"); await pg.click('#optVoice')
        check('음성 안내를 끄면 설정이 저장되고 말하지 않음', await ev("Store.d.settings.voice===false && Voice.say('검사')===false && __spoken.length===0 && JSON.parse(localStorage.getItem('indoorRide.v1')).settings.voice===false"))
        await pg.evaluate("document.getElementById('cardSet').open = true"); await pg.click('#optVoice')
        check('다시 켜면 켰다고 말해 줌', await ev("Store.d.settings.voice===true && __spoken.join('|')") == '음성 안내를 켰어요', await ev('__spoken'))
        check('일시정지 메뉴의 소리를 끄면 음성도 꺼짐', await ev("(() => { Store.d.settings.sound = false; const a = Voice.say('검사'); Store.d.settings.sound = true; const b = Voice.say('검사'); return a === false && b === true; })()"))
        check('말하는 중이면 보통 안내는 건너뛰고, 중요한 안내는 끊고 말함', await ev("(() => { speechSynthesis.speaking = true; Voice.last = Date.now(); const c0 = __cancel, a = Voice.say('보통'), b = Voice.say('중요', 2); speechSynthesis.speaking = false; return a === false && b === true && __cancel === c0 + 1; })()"))

        # ---------- 화면 크기 ----------
        for w, h in [(400, 860), (780, 360)]:
            await pg.set_viewport_size({'width': w, 'height': h}); await ev('UI.renderHome(); UI.show("home")'); await pg.wait_for_timeout(400)
            ow = await ev('document.documentElement.scrollWidth - window.innerWidth')
            await pg.screenshot(path=str(SHOTS / f'feat-home-{w}.jpg'), type='jpeg', quality=72, full_page=True)
            await ev('UI.showSummary(UI.lastRes)'); await pg.wait_for_timeout(400)
            ow2 = await ev('document.documentElement.scrollWidth - window.innerWidth')
            await pg.screenshot(path=str(SHOTS / f'feat-sum-{w}.jpg'), type='jpeg', quality=72, full_page=True)
            check(f'{w}×{h}: 홈·결과 화면이 옆으로 넘치지 않음', ow <= 0 and ow2 <= 0, (ow, ow2))
            await pg.click('[data-act="home"]')
        await pg.set_viewport_size({'width': 1280, 'height': 800}); await pg.wait_for_timeout(200)

        # ---------- 내 코스 지우기 ----------
        await pg.click(f'[data-route="{gid}"]'); await pg.click(f'[data-del="{gid}"]'); await pg.wait_for_timeout(200)
        check('내 코스를 지우면 카드·고스트·PR 이 지워지고 강변으로 돌아감', await ncards() == 12 and await ev(f"!ROUTES['{gid}'] && !Object.keys(Store.d.ghosts).concat(Object.keys(Store.d.prs)).some(k => k.startsWith('{gid}')) && Store.d.settings.route==='river'"))
        for i in range(5): await imp('flat.gpx')
        msg, cls = await imp('flat.gpx')
        check('내 코스는 5개까지 — 6번째는 안내만', await ncards() == 17 and 'bad' in cls and '5개' in msg, msg)
        await pg.reload(); await pg.wait_for_timeout(400); await ev('UI.allRt = true; UI.renderHome(); 0')      # 워크아웃 모드에서는 코스가 접혀 있다
        check('새로고침 후 내 코스 5개 유지, 지운 코스는 없음', await ncards() == 17 and await ev(f"!ROUTES['{gid}']"))

        check('오류 없음 (가짜 음성)', not errs, errs[:3])
        await ctx.close()

        # ---------- speechSynthesis 가 없거나 고장 난 브라우저 ----------
        for label, script in [('음성 기능이 없는 브라우저', NO_SPEECH), ('음성 기능이 오류를 내는 브라우저', BAD_SPEECH)]:
            ctx = await b.new_context(viewport={'width': 900, 'height': 500}); await ctx.add_init_script(script)
            pg = await ctx.new_page(); errs2 = []
            pg.on('pageerror', lambda e: errs2.append(str(e)))
            pg.on('console', lambda m: errs2.append('console:' + m.text) if m.type == 'error' else None)
            await pg.goto((ROOT / 'index.html').as_uri()); await pg.wait_for_timeout(300)
            await pg.evaluate("document.getElementById('cardSet').open = true"); await pg.click('#optVoice'); await pg.evaluate("document.getElementById('cardSet').open = true"); await pg.click('#optVoice')                  # 끄고 켜기 (켤 때 말하려고 시도)
            await pg.click('#btnSim'); await pg.click('[data-mode="race"]'); await pg.click('[data-route="crit"]'); await pg.click('#btnStart'); await pg.wait_for_function('!!Game.ride && !Game.ride.done && !UI.prep'); await finish(pg, 40)
            a = await pg.evaluate("JSON.stringify({done: UI.lastRes.completed, tried: Voice.log.length, said: Voice.say('검사'), can: Voice.can ? (() => { try { return Voice.can(); } catch (e) { return 'throw'; } })() : null})")
            check(f'{label}: 레이스가 끝까지 돌고 오류 없음, 말하기는 조용히 실패', '"done":true' in a and '"said":false' in a and not errs2, a + ' ' + str(errs2[:2]))
            await ctx.close()
        await b.close()
    print('\n' + ('모두 통과' if not fails else '실패 %d건: %s' % (len(fails), ', '.join(fails))))
    sys.exit(1 if fails else 0)
asyncio.run(main())
