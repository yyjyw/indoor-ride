# 계산 대조: 속도(물리), NP·IF·TSS, 파워 커브, CTL·ATL, 무산소 배터리, 코스 높이. 파이썬으로 따로 쓴 식과 앱의 값을 견준다
import asyncio, math, os, pathlib, random, json, datetime
from playwright.async_api import async_playwright
ROOT = pathlib.Path(__file__).resolve().parent.parent
bad = []
def check(name, ok, info=''):
    print(('PASS ' if ok else 'FAIL ') + name + ('' if ok else '   -> ' + str(info)[:500]), flush=True)
    if not ok: bad.append(name)

G, RHO, CRR, EFF = 9.81, 1.2, 0.005, 0.975
def steady(p, grade, m, cda):      # 힘의 균형을 이분법으로 푼 정상 속도 (m/s)
    th = math.atan(grade); f = lambda v: (m * G * (math.sin(th) + CRR * math.cos(th)) + 0.5 * RHO * cda * v * v) * v - p * EFF
    lo, hi = 0.0, 60.0
    if grade < 0:      # 내리막: 힘이 0 을 지나는 가장 큰 근
        lo = 0.05
        for k in range(1, 6000):
            if f(k * 0.01) > 0 and f((k - 1) * 0.01) <= 0: lo, hi = (k - 1) * 0.01, k * 0.01
    for _ in range(80):
        mid = (lo + hi) / 2
        if f(mid) > 0: hi = mid
        else: lo = mid
    return lo
def np_ref(sp):      # 30초 이동 평균 → 4제곱 평균의 4제곱근
    r = [sum(sp[i - 29:i + 1]) / 30 for i in range(29, len(sp))]; return (sum(x ** 4 for x in r) / len(r)) ** 0.25

async def main():
    async with async_playwright() as p:
        b = await p.chromium.launch(executable_path=os.environ.get('CHROME') or None, headless=True, args=['--no-sandbox', '--allow-file-access-from-files'])
        pg = await b.new_page(); errs = []; pg.on('pageerror', lambda e: errs.append(str(e)))
        await pg.goto((ROOT / 'index.html').as_uri()); await pg.evaluate('localStorage.clear()'); await pg.reload(); await pg.wait_for_timeout(300); ev = pg.evaluate

        # --- 속도 ---
        cases = [(P, g, m) for P in (60, 100, 150, 200, 250, 350) for g in (-0.04, 0, 0.02, 0.05, 0.08, 0.1, 0.15) for m in (59, 79, 109)]
        got = await ev("cs => cs.map(([P, g, m]) => { let v = 3; for (let i = 0; i < 12000; i++) v = stepSpeed(v, P, g, m, CDA, 0.1); return v; })", cases)
        worst = max(((abs(a - min(21, steady(P, g, m, 0.35))), (P, g, m), round(a, 3), round(steady(P, g, m, 0.35), 3)) for a, (P, g, m) in zip(got, cases)), key=lambda x: x[0])
        check('정상 속도가 힘의 균형식과 같다(126가지, 오차 0.02 m/s 안)', worst[0] < 0.02, worst)
        slow = await ev("[30, 40, 50, 60, 80].map(P => { let v = 0; for (let i = 0; i < 3000; i++) v = stepSpeed(v, P, 0.12, 79, CDA, 0.1); return +v.toFixed(3); })")
        check('12% 오르막에서 약하게(30~80 W) 밟아도 멈추지 않는다', min(slow) > 0.2, slow)
        frame = await ev("[1/120, 1/60, 1/30, 0.1].map(h => { let v = 0, d = 0; for (let t = 0; t < 60; t += h) { v = stepSpeed(v, 220, 0.01, 79, CDA, h); d += v * h; } return d; })")
        check('화면 속도(초당 10~120장)가 달라도 1분 거리가 1% 안', (max(frame) - min(frame)) / min(frame) < 0.01, frame)
        acc = await ev("(() => { let v = 0, t = 0; while (v < 25 / 3.6 && t < 60) { v = stepSpeed(v, 200, 0, 79, CDA, 0.02); t += 0.02; } return t; })()")
        check('200 W 로 시속 25 km 까지 6~20초', 6 < acc < 20, acc)
        coast = await ev("(() => { let v = 9, d = 0; for (let i = 0; i < 30000 && v > 0; i++) { v = stepSpeed(v, 0, 0, 79, CDA, 0.02); d += v * 0.02; } return { v, d }; })()")
        check('페달을 멈추면 굴러가다 선다(시속 32 km 에서 200~700 m)', coast['v'] == 0 and 200 < coast['d'] < 700, coast)

        # --- NP·IF·TSS·파워 커브 ---
        random.seed(7); rides = []
        for n in (60, 61, 300, 1200, 3600, 7200): rides.append([max(0, int(random.gauss(190, 60))) if (i // 120) % 2 else random.randint(80, 330) for i in range(n)])
        for sp in rides:
            r = await ev("([sp, np]) => ({ c: Train.curve(sp), L: Train.load(np, 0, sp.length, 210) })", [sp, round(np_ref(sp))])
            ref = {d: round(max(sum(sp[i:i + d]) for i in range(0, len(sp) - d + 1)) / d) if len(sp) >= d else 0 for d in (5, 60, 300, 1200, 3600)}
            check(f'파워 커브가 다시 계산한 값과 같다({len(sp)}초)', all(abs(r['c'][str(d)] - ref[d]) <= 1 for d in ref), (r['c'], ref))
            nr = round(np_ref(sp)); ifr = nr / 210; tss = len(sp) * nr * ifr / (210 * 3600) * 100
            check(f'IF·TSS({len(sp)}초)', abs(r['L']['ifv'] - ifr) < 0.006 and abs(r['L']['tss'] - tss) <= 1, (r['L'], ifr, tss))
        one = await ev("Train.load(200, 200, 3600, 200)"); check('FTP 로 한 시간 = IF 1.00, TSS 100', one == {'ifv': 1, 'tss': 100}, one)

        # 실제 주행 한 번을 돌려 앱이 만든 결과 전체를 다시 계산한다
        await ev("R.lock3d = true; Store.d.settings.sound = false; Store.d.settings.gfx = '2d'; Store.d.settings.quest = false; Store.d.settings.ftp = 210; Store.d.settings.ftpSet = true; 0")
        if await ev("Sensors.src !== 'sim'"): await pg.click('#btnSim')
        await pg.click('[data-mode="race"]'); await pg.click('[data-route="hills"]'); await pg.click('#btnStart'); await pg.wait_for_selector('#ride:not(.hidden)', timeout=60000)
        await ev("Sensors.simAuto = true; Game.timeScale = 40; 0"); await pg.wait_for_selector('#summary:not(.hidden)', timeout=110000)
        res = await ev("(() => { const r = Game.ride.res; return { p: r.track.p, d: r.track.d, e: r.track.e, w: r.track.w, np: r.np, avg: r.avgP, kj: r.kj, climb: r.climb, dist: r.dist, time: r.time, tss: r.tss, ifv: r.ifv, wcap: r.wcap, len: Game.ride.rt.len, gain: Game.ride.rt.gain, table: r.table.map(t => t.t), place: r.place }; })()")
        sp = res['p']; check('주행: NP', abs(res['np'] - np_ref(sp)) <= 1, (res['np'], np_ref(sp)))
        check('주행: 평균 파워', abs(res['avg'] - sum(sp) / len(sp)) <= 1); check('주행: 일(kJ) = 파워의 합', abs(res['kj'] - sum(sp) / 1000) <= max(2, 0.01 * res['kj']), (res['kj'], sum(sp) / 1000))
        check('주행: 거리 = 코스 한 바퀴, 오르막 = 코스의 오르막 합', abs(res['dist'] - res['len']) < 25 and abs(res['climb'] - res['gain']) < 0.02 * res['gain'] + 2, (res['dist'], res['len'], res['climb'], res['gain']))
        check('주행: 기록이 1초에 하나', abs(len(sp) - res['time']) <= 2, (len(sp), res['time']))
        w = cap = res['wcap']; ws = []
        for x in sp: w = w - (x - 210) if x > 210 else min(cap, w + (210 - x) * (cap - w) / cap); ws.append(round(max(0, min(1, w / cap)) * 100))
        check('주행: 무산소 배터리를 다시 계산해도 3% 안', max(abs(a - c) for a, c in zip(ws, res['w'])) <= 3, max(abs(a - c) for a, c in zip(ws, res['w'])))
        T = [t for t in res['table'] if t is not None]; check('주행: 순위표가 시간 순서', T == sorted(T) and T[res['place'] - 1] == res['time'], (T, res['place']))

        # --- CTL·ATL ---
        log = {}; today = datetime.date.today()
        for k in range(0, 120): log[(today - datetime.timedelta(days=k)).isoformat()] = 60 if k % 2 else 0
        f = await ev("log => Train.fitness({ tssLog: log, history: [], settings: { ftp: 200 } })", log); c = a = 0.0
        for k in range(199, -1, -1): t = log.get((today - datetime.timedelta(days=k)).isoformat(), 0); c += (t - c) * (1 - math.exp(-1 / 42)); a += (t - a) * (1 - math.exp(-1 / 7))
        check('CTL·ATL 이 지수 평균식과 같다', abs(f['ctl'] - c) < 0.01 and abs(f['atl'] - a) < 0.01, (f['ctl'], c, f['atl'], a))

        # --- 코스 ---
        R = await ev("Object.values(ROUTES).map(r => ({ id: r.id, len: r.len, decl: r.def.sections.reduce((a, s) => a + s[0], 0), e0: r.elev[0], e1: r.elev[r.n], jump: Math.max(...Array.from(r.elev).slice(1).map((e, i) => Math.abs(e - r.elev[i]) / 2)), gmax: Math.max(...r.grade), seg: r.def.timed.every(t => t.start >= 0 && t.start + t.len <= r.len), cl: climbsOf(r).map(c => [c.s, c.e, c.gain, elevAt(r, c.e - 0.01) - elevAt(r, c.s)]), koms: r.def.timed.filter(t => t.type === 'kom').map(t => (elevAt(r, t.start + t.len) - elevAt(r, t.start)) / t.len * 100), name: r.def.name, desc: r.def.desc }))")
        for r in R:
            check(f"코스 {r['id']}: 길이·높이 이어짐·구간 범위", abs(r['len'] - r['decl']) < 5 and abs(r['e0'] - r['e1']) < 0.01 and r['jump'] < 0.17 and r['seg'], r)
            check(f"코스 {r['id']}: KOM 이 실제로 오르막, 오르막 안내의 높이가 맞음", all(k > 2 for k in r['koms']) and all(abs(x[2] - x[3]) < 1 for x in r['cl']), (r['koms'], r['cl']))
        check('콘솔 오류 없음', not errs, errs[:3]); await b.close()
    print('모두 통과' if not bad else '실패: ' + str(bad))
asyncio.run(main())
