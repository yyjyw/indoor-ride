# 레이스 전개(05-race.js): 어택이 나오고, 따라붙고, 잡히고, 끝나는지. 화면 없이 실제 주행 코드(Game.step)를 돌려 판정만 본다
# 실제로 타면서 재미있는지, 세기가 맞는지는 알 수 없다.
# 사용법: python tests/attack_check.py [flow] [play]   (안 주면 전부. 크롬 지정: 환경변수 CHROME)
import asyncio, functools, http.server, json, sys, threading
from playwright.async_api import async_playwright
from ble_mock import LAUNCH, ROOT

fails = []
def check(name, ok, detail=''):
    print(('PASS  ' if ok else 'FAIL  ') + name + (('   → ' + str(detail)[:600]) if detail != '' else ''))
    if not ok: fails.append(name)

JS = r'''
let W = 60, nz = 0; const T = [], rnd0 = Math.random.bind(Math);      // rnd0: Math.random 을 고정해 두는 검사에서도 파워의 흔들림은 그대로
window.__set = (o) => { const D = Store.d = Store.fix(Store.defaults()); Object.assign(D.settings, { sound: false, voice: false, ftp: 80, ftpSet: true, mode: 'race', route: 'river', laps: 1 }, o || {});
  for (let i = 0; i < 5; i++) D.history.push({ date: Date.now() - 864e5, day: '2026-01-01', mode: 'race', time: 1200, dist: 6000, avgP: 60, pk: 1 });
  Sensors.src = 'ble'; Sensors.pConn = true; Sensors.update = () => { }; Sensors.power = () => W * (1 + nz); Sensors.cadence = () => 80; Game.start(true); T.length = 0; Game.toast = (t, k) => T.push([Math.round(Game.ride.t), t, k || '']); W = 60; return Game.ride; };
window.__go = (until, f) => { const r = Game.ride; let n = 0; while (!r.done && n++ < 3e5) { nz += (rnd0() - 0.5) * 0.04 - nz * 0.02; if (f) W = f(r); Game.step(0.1); if (until && until(r)) return true; } return !until; };
window.__near = (lo, hi) => { const r = Game.ride; let k = -1, g = 99; r.bots.forEach((b, i) => { const d = b.pos - r.dist; if (d > lo && d < hi && Math.abs(d - 2) < g) { g = Math.abs(d - 2); k = i; } }); return k; };
window.__quiet = r => { r.q.cur = null; r.q.next = 1e9; r.atk.next = 1e9; r.atk.solN = 9; };
window.__T = T; window.__realToast = Game.toast; 0
'''

async def main(parts):
    class Quiet(http.server.SimpleHTTPRequestHandler):
        def log_message(self, *a): pass
    http.server.ThreadingHTTPServer.request_queue_size = 64
    srv = http.server.ThreadingHTTPServer(('127.0.0.1', 0), functools.partial(Quiet, directory=str(ROOT))); threading.Thread(target=srv.serve_forever, daemon=True).start()
    url = f'http://127.0.0.1:{srv.server_address[1]}/index.html'
    async with async_playwright() as p:
        b = await p.chromium.launch(**LAUNCH); errs = []
        async def page():
            pg = await b.new_page(viewport={'width': 1000, 'height': 700}); pg.on('pageerror', lambda e: errs.append(str(e))); await pg.goto(url); await pg.wait_for_timeout(250); await pg.evaluate(JS); return pg

        async def flow():
            pgs = [await page() for _ in range(3)]; out = []
            async def go(pg, k):
                for rt in k: out.append(await pg.evaluate(f"""(() => {{ __set({{ route: '{rt}' }}); let cur = null, mx = 0; const L = []; let solo = 0, seg = 0;
                  __go(null, r => {{ const c = r.atk.cur; if (c !== cur) {{ if (cur && !cur.mine) L.push([Math.round(mx), cur.t]); if (c && !c.mine) {{ if (r.total - r.dist < 1200) solo++; if (r.segs.some(s => s.on && s.d.type === 'sprint')) seg++; }} cur = c; mx = 0; }} if (c) mx = Math.max(mx, ...c.i.map(k => r.bots[k].pos - r.dist)); return r.total - r.dist < 300 ? 90 : 60; }});
                  const r = Game.ride; return {{ rt: '{rt}', n: r.atk.n, L, late: solo, seg, left: r.bots.filter(b => b.atk).length, cur: !!r.atk.cur, min: r.t / 60, place: r.res.place, ev: r.res.story ? r.res.story.ev.map(e => e.k) : [], rank: r.res.story ? r.res.story.rank.length : 0, toasts: __T.length / (r.t / 60), hist: 'story' in Store.d.history[0] }}; }})()"""))
            await asyncio.gather(go(pgs[0], ['river', 'river']), go(pgs[1], ['hills', 'crit']), go(pgs[2], ['namsan', 'river'])); [await pg.close() for pg in pgs]
            main_ = [o for o in out if o['rt'] != 'crit']; L = [x for o in main_ for x in o['L']]; show = [(o['rt'], o['n'], o['L']) for o in out]
            check('레이스마다 어택이 한 번 넘게, 10분에 다섯 번보다는 적게 나온다', all(1 <= o['n'] <= o['min'] / 2 + 1 for o in main_), show)
            check('어택은 실제로 무리에서 벗어난다(가장 멀 때 12 m 넘게, 다섯에 넷은)', sum(1 for x in L if x[0] >= 12) >= len(L) * 0.8, L)
            check('너무 멀리 달아나지 않고(170 m 안) 7분을 넘기지 않는다', all(x[0] < 170 and x[1] <= 430 for x in L), L)
            check('결승 1.2 km 안쪽과 스프린트 구간에서는 새로 나오지 않는다', all(o['late'] == 0 and o['seg'] == 0 for o in out), [(o['late'], o['seg']) for o in out])
            check('끝날 때 어택 상태가 남지 않는다', all(o['left'] == 0 and not o['cur'] for o in out))
            check('짧은 코스(2.4 km 아래)에는 나오지 않는다', all(o['n'] == 0 for o in out if o['rt'] == 'crit' and o['min'] < 8), [(o['rt'], o['n'], round(o['min'], 1)) for o in out if o['rt'] == 'crit'])
            check('레이스 흐름이 결과에만 남고 목록 기록에는 들어가지 않는다', all(o['rank'] >= 6 and not o['hist'] for o in out) and all('km' in o['ev'] and 'atk' in o['ev'] for o in main_), [o['ev'] for o in main_][:2])
            check('알림이 쏟아지지 않는다(1분에 3번 아래)', all(o['toasts'] < 3 for o in out), [round(o['toasts'], 1) for o in out])

        async def play():
            pg = await page()
            r = await pg.evaluate("""(() => { const r = __set(); __go(r => r.t > 70); __quiet(r); const k = __near(-3, 9); Atk.force = { i: [k] }; __go(r => r.atk.cur && r.atk.cur.t >= 1); const q = r.q.cur && { k: r.q.cur.k, text: r.q.cur.text, limit: r.q.cur.limit }, t0 = r.t, x0 = r.xpBonus;
              const ok = __go(r => r.atk.cur && r.atk.cur.joined && (!r.q.cur || r.q.cur.state === 'end'), r => r.t - t0 > 110 ? 60 : 104); const a = { ok, sec: Math.round(r.t - t0), xp: r.xpBonus - x0, line: Atk.line(r), n: r.q.n, qok: r.q.ok }; __go(r => r.atk.cur && r.atk.cur.sec > 15, () => 66); a.line2 = Atk.line(r);
              const d = r.dist - Math.max(...r.bots.filter(b => !b.atk).map(b => b.pos)); const x1 = r.xpBonus; const back = __go(r => !r.atk.cur, () => 56); return { q, a, d, back, xp2: r.xpBonus - x1, T: __T.map(x => x[1]), ev: r.story.map(e => e.k), tired: r.bots[k].tired > r.t, atk: r.bots[k].atk, own: r.pace.own }; })()""")
            check('어택이 나오면 따라붙기 도전이 함께 나온다', r['q'] and r['q']['k'] == 'bridge' and 30 <= r['q']['limit'] <= 80, r['q'])
            check('FTP 의 1.3배로 밟으면 따라붙어 선두 그룹이 된다(보상 30)', r['a']['ok'] and r['a']['sec'] <= 100 and r['a']['qok'] == 1 and r['a']['xp'] == 30, r['a'])
            check('순위표 위에 무리와의 간격이 나온다', r['a']['line2'] and r['a']['line2']['on'] and '선두 그룹' in r['a']['line2']['tx'] and r['d'] > 8, (r['a']['line2'], round(r['d'], 1)))
            check('살살 타면 무리가 따라잡고, 앞서 달린 만큼 보상을 준다', r['back'] and 'join' in r['ev'] and ('back' in r['ev']) and r['xp2'] >= 5 and any('무리가 따라붙었어요' in t for t in r['T']), (r['ev'], r['xp2'], r['T'][-3:]))
            check('치고 나갔던 선수는 지친 채 무리로 돌아온다', r['tired'] and r['atk'] is None, (r['tired'], r['atk'])); check('힘을 낸 만큼 상대가 세지지는 않는다', r['own'] < 63.5, round(r['own'], 1))
            r = await pg.evaluate("""(() => { const r = __set(); __go(r => r.t > 70); __quiet(r); Atk.force = { i: [__near(-3, 9)] }; __go(r => r.atk.cur && r.atk.cur.t >= 1); const t0 = r.t; __go(r => r.atk.cur && r.atk.cur.joined, r => r.t - t0 > 110 ? 60 : 104); __go(r => !r.atk.cur || !r.atk.cur.joined, () => 20); return { ev: r.story.map(e => e.k), T: __T.map(x => x[1]).slice(-3) }; })()""")
            check('선두 그룹에서 힘을 빼면 떨어졌다고 알려 준다', 'drop' in r['ev'] or 'back' in r['ev'], r)
            r = await pg.evaluate("""(() => { const r = __set(); __go(r => r.t > 70); __quiet(r); Atk.force = { i: [__near(-3, 9)] }; __go(r => r.atk.cur && r.atk.cur.t >= 1); const c0 = r.q.combo = 2; __go(r => !r.q.cur || r.q.cur.state === 'end', () => 55); const miss = { T: __T.map(x => x[1]).slice(-1)[0], n: r.q.n, combo: r.q.combo }; const end = __go(r => !r.atk.cur, () => 60); return { miss, end, ev: r.story.map(e => e.k) }; })()""")
            check('따라붙지 못해도 실패로 세지 않고 연속 성공이 이어진다', r['miss']['n'] == 0 and r['miss']['combo'] == 2 and '놓쳤어요' in r['miss']['T'], r['miss']); check('남으면 무리와 함께 따라잡는다', r['end'] and 'catch' in r['ev'], r['ev'])
            r = await pg.evaluate("""(() => { const r = __set({ quest: false }); __go(r => r.t > 70); __quiet(r); r.atk.solN = 0; const rnd = Math.random; Math.random = () => 0.3; const solo = __go(r => r.story.some(e => e.k === 'solo'), r => r.t > 200 ? 60 : 118), f = __go(r => r.atk.cur && r.atk.cur.mine, r => r.t > 260 ? 60 : 84), j = __go(r => r.atk.cur && r.atk.cur.joined || r.t > 400, () => 62); Math.random = rnd; return { solo, f, j: !!(r.atk.cur && r.atk.cur.joined), T: __T.map(x => x[1]), q: r.q.cur }; })()""")
            check('혼자 앞서 나가면 「단독 선두」를 알리고, 한 명이 따라 나와 둘이 달아난다', r['solo'] and r['f'] and r['j'] and any('단독 선두' in t for t in r['T']) and any('둘이 달아나요' in t for t in r['T']), r['T'][-4:]); check('퀘스트를 꺼 두면 따라붙기 도전 상자는 나오지 않는다', r['q'] is None)
            r = await pg.evaluate("""(() => { const r = __set(); __go(r => r.t > 70); Atk.force = { i: [__near(-3, 9)] }; __go(r => r.atk.cur && r.atk.cur.t >= 12); Game.snapAt = 0; const nm = r.bots[r.atk.cur.i[0]].name; Game.snap(); const n = r.story.length, rk = r.rankH.length; Game.ride = null; const ok = Game.resume(true), q = Game.ride; const s = { ok, nm: q.bots[q.atk.cur.i[0]].name === nm, st: q.atk.cur.t >= 12, story: q.story.length === n, rk: q.rankH.length === rk }; q.paused = false; q.started = true; const end = __go(null, r => r.total - r.dist < 300 ? 90 : 60);
              const o = JSON.parse(JSON.stringify(q.res.story)); return { s, end, done: q.done, ev: o.ev.length }; })()""")
            check('어택 도중에 끊겼다가 이어 타도 그대로 이어지고 끝까지 간다', all(r['s'].values()) and r['done'], r)
            r = await pg.evaluate("""(() => { const r = __set(); __go(r => r.t > 70); Game.snap(); const o = JSON.parse(localStorage.getItem(Game.LIVE)); delete o.atk; delete o.story; delete o.rankH; for (const b of o.bots) { delete b.atk; delete b.tired; } localStorage.setItem(Game.LIVE, JSON.stringify(o)); Game.ride = null; const ok = Game.resume(true); Game.ride.started = true; __go(null, () => 60); return ok && Game.ride.done; })()""")
            check('예전 버전이 저장한 라이드도 이어 탈 수 있다', r)
            r = await pg.evaluate("""(() => { const a = __set({ mode: 'free' }); __go(r => r.t > 400, () => 60); const f = a.atk.n, b = __set({ mode: 'workout', workout: 'rec' }); __go(r => r.t > 200, () => 60); return [f, b.atk.n]; })()""")
            check('자유 라이드와 워크아웃에는 어택이 없다', r == [0, 0], r)
            r = await pg.evaluate("""(async () => { const r = __set({ route: 'hills' }); __go(null, r => r.total - r.dist < 300 ? 90 : 60); UI.showSummary(r.res); const c = $('rkChart'), px = () => { const d = c.getContext('2d').getImageData(0, 0, c.width, c.height).data; let n = 0; for (let i = 0; i < d.length; i += 4) if (d[i] > 200 && d[i + 1] > 130 && d[i + 2] < 90) n++; return n; }; const a = px(), rows = document.querySelectorAll('#storyCard .ev-list div').length; await new Promise(f => setTimeout(f, 300)); const o = await Log.get(r.res.date); UI.showSummary(o || r.res, true); return { a, rows, again: !!o, b: (() => { const c = $('rkChart'), d = c.getContext('2d').getImageData(0, 0, c.width, c.height).data; let n = 0; for (let i = 0; i < d.length; i += 4) if (d[i] > 200 && d[i + 1] > 130 && d[i + 2] < 90) n++; return n; })() }; })()""")
            check('결과 화면에 순위 그래프와 하이라이트가 나오고, 기록장에서 다시 열어도 같다', r['a'] > 300 and r['rows'] >= 2 and r['again'] and r['a'] == r['b'], r); await pg.close()

        await asyncio.gather(*[f() for n, f in (('flow', flow), ('play', play)) if n in parts])
        check('오류 없음', not errs, errs[:3]); await b.close()
    print(f'\n{len(fails)} fail' + (': ' + ', '.join(fails) if fails else '')); raise SystemExit(1 if fails else 0)

asyncio.run(main([a for a in sys.argv[1:] if a in ('flow', 'play')] or ['flow', 'play']))
