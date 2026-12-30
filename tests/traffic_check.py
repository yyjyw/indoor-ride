# 움직이는 것들 검사(고급 3D): 맞은편 차로의 차(자유 라이드·워크아웃에서만, 라이더를 뚫지 않고 비켜 지나감, 밤에는 전조등. 한강 자전거길에는 없다), 맞은편에서 오는 자전거,
# 길가를 걷거나 뛰는 사람, 물 위를 오가는 배, 길을 가로지르는 새. 코스 12개에서 콘솔 오류가 없는지, 한 바퀴를 넘겨도 이어지는지,
# 일시정지하면 멈추는지, 품질 단계를 내리면 줄어드는지, 그리기 호출·삼각형이 얼마나 느는지 본다. 화면은 tests/shots/traffic-*.jpg
#   python tests/traffic_check.py [코스 ...]      (크롬 지정: 환경변수 CHROME. OLDGFX=1 이면 그림을 못 받았을 때의 예전 화면으로. 코스를 주면 그 코스만, motion 을 주면 코스별 검사를 빼고 뒷부분만, motion1·motion2 를 주면 그 뒷부분을 둘로 나눠 돌린다)
import asyncio, os, sys, pathlib, json
import gfx
from playwright.async_api import async_playwright
ROOT = pathlib.Path(__file__).resolve().parent.parent
SHOTS = ROOT / 'tests' / 'shots'; SHOTS.mkdir(exist_ok=True)
ONLY = sys.argv[1:]
fails = []
def check(name, ok, info=''):
    print(('PASS ' if ok else 'FAIL ') + name + ('   -> ' + str(info)[:600] if info != '' else ''), flush=True)
    if not ok: fails.append(name)

# 그릴 때마다 차와 라이더 사이의 틈(m), 걷는 사람과 길가 사물 사이의 거리(m)를 잰다
HOOK = """
window.TR = { cgap: 9, cpass: 0, both: 0, gap: 9, pass: 0, nan: 0, post: 9, sq: 0, prop: 9, propK: '', wn: 0, wp: [], P: [] };
// 걷는 사람들이 이번 장에 실제로 그려진 자리(화면 좌표 + 원점 = 세계 좌표). 새 사람은 manWalk 이 하나씩 놓고, 예전 사람은 wkM 에 적힌다
{ const m = T3.manWalk; T3.manWalk = function (w, X, Y, Z) { TR.wp.push([w, X + this.ox, Y, Z + this.oz]); return m.apply(this, arguments); }; }
{ const o = T3.liveDraw; T3.liveDraw = function (v, dt, camS, camSeg) { TR.wp = []; o.call(this, v, dt, camS, camSeg); const S = this.lv, T = window.TR; T.v = v; T.cam = camS;
  for (const c of S.cars) { if (!c.on || !c.mesh.visible) continue; if (!isFinite(c.mesh.position.x + c.mesh.position.y + c.mesh.position.z)) T.nan++; T.post = Math.min(T.post, c.lx - c.hw + 3.74);
    for (let k = 0; k < v.riders.length; k++) { const r = v.riders[k], ob = this.riders[k]; if (!ob || ob.lx == null) continue; if (ob.sq > T.sq) T.sq = ob.sq;
      if (Math.abs(r.z - c.z) < c.len / 2 + 1.1) { T.gap = Math.min(T.gap, (ob.lx - 0.3) - (c.lx + c.hw)); T.pass++; } } }
  if (S.cars.some(c => c.on && c.z > v.riders[0].z) && (S.cyc || []).some(c => c.on && c.z > v.riders[0].z)) T.both++;
  for (const c of S.cyc || []) { if (!c.on) continue; if (!isFinite(c.z + c.v + c.ph)) T.nan++; for (let k = 0; k < v.riders.length; k++) { const r = v.riders[k], ob = this.riders[k]; if (ob && ob.lx != null && Math.abs(r.z - c.z) < 1.9) { T.cgap = Math.min(T.cgap, (ob.lx - 0.26) - (c.lx + 0.26)); T.cpass++; } } }
  if (this.wkM) { const A = this.wkM.instanceMatrix.array, L = this.rt.t3.props, pc = this.pc, n = pc.n; if (!T.wp.length) { let q = 0; for (const w of S.walk) if (w.on && q < this.wkM.count) { T.wp.push([w, A[q * 16 + 12] + this.ox, A[q * 16 + 13], A[q * 16 + 14] + this.oz]); q++; } } T.P = T.wp.map(q => [q[1] - this.ox, q[2], q[3] - this.oz]); T.wn = Math.max(T.wn, T.wp.length);
    for (const [w, x, y, z] of T.wp) { if (!isFinite(x + y + z)) { T.nan++; continue; }
      const j = Math.floor(w.z / SEG), lap = Math.floor(j / n);
      for (let d = -3; d <= 3; d++) { const jj = j + d, lp = Math.floor(jj / n), P = L[jj - lp * n]; if (!P) continue;
        for (const e of P) { if (e.tuft || e.lin || e.y > y + 2.5) continue; const r = /^(tree|pine)/.test(e.k) ? 0.06 * e.s : /^(lamp|post)/.test(e.k) ? 0.1 : e.k === 'fan' ? 0.25 : 0.3, dd = Math.hypot(e.x + lp * pc.dx - x, e.z + lp * pc.dz - z) - r; if (dd < T.prop) { T.prop = dd; T.propK = e.k; } } } } } }; }
0"""

async def main():
    async with async_playwright() as p:
        b = await p.chromium.launch(executable_path=os.environ.get('CHROME') or None, headless=True, args=['--no-sandbox', '--allow-file-access-from-files', '--ignore-gpu-blocklist', '--use-angle=d3d11', '--enable-gpu'])
        pg = await b.new_page(viewport={'width': 1280, 'height': 800}); errs = []
        pg.on('console', lambda m: errs.append(m.text[:300]) if m.type == 'error' or (m.type == 'warning' and '3D' in m.text) else None); pg.on('pageerror', lambda e: errs.append('PAGEERROR ' + str(e)))
        ev = pg.evaluate
        async def shot(name): await pg.screenshot(path=str(SHOTS / f'traffic-{name}.jpg'), type='jpeg', quality=85)
        async def load():
            await pg.goto((ROOT / 'index.html').as_uri()); await ev('localStorage.clear()'); await pg.reload(); await pg.wait_for_timeout(400)
            await ev("R.lock3d = true; Store.d.settings.gfx = '3d'; Store.d.settings.sound = false; Store.d.settings.amb = false; Store.d.settings.quest = false; 0")
            if await ev("Sensors.src !== 'sim'"): await pg.click('#btnSim')
            await gfx.ready(pg); await ev(HOOK)
        async def start(route, mode='free', ts=4):
            await pg.click(f'[data-mode="{mode}"]'); await pg.evaluate("UI.allWo = UI.allRt = true; UI.renderHome()")
            if mode != 'workout': await pg.click(f'[data-route="{route}"]')
            await pg.click('#btnStart'); await pg.wait_for_selector('#ride:not(.hidden)', timeout=60000)
            await ev(f"R.lock3d = true; Sensors.simAuto = true; Game.timeScale = {ts}; TR.gap = TR.cgap = 9; TR.pass = TR.cpass = TR.both = 0; TR.post = 9; TR.sq = 0; TR.prop = 9; TR.wn = 0; 0")
            await pg.wait_for_function("Game.ride.started && R.t3 && T3.lv && T3.tris > 1000", timeout=60000)
        async def home():
            await ev('Game.timeScale = 1; 0')
            if not await ev("Game.ride.done"): await pg.click('#btnMenu'); await pg.click('#btnEnd')
            for _ in range(60):
                if await ev("!document.getElementById('home').classList.contains('hidden')"): return
                if await ev("!document.getElementById('summary').classList.contains('hidden')"): await pg.click('[data-act="home"]'); return
                await pg.wait_for_timeout(100)
        # (다니던 차를 치우고) 차 한 대를 불러 rel(m) 앞까지 오기를 기다린다. 돌려주는 값: 그 차의 상태
        async def car(rel=40, timeout=40000):
            await ev("for (const c of T3.lv.cars) if (c.on) { c.on = false; c.mesh.visible = false; } for (const c of T3.lv.cyc) c.on = false; T3.lv.ct = 1e9; T3.lv.t = 0; 0")      # 다니던 차와 자전거는 치우고 새로 한 대(자전거가 오는 동안에는 차가 나오지 않는다)
            await pg.wait_for_function("T3.lv.cars.some(c => c.on)", timeout=5000)
            await pg.wait_for_function(f"(() => {{ const c = T3.lv.cars.filter(c => c.on).sort((a, b) => a.z - b.z)[0]; return !c || c.z - Game.ride.dist < {rel}; }})()", timeout=timeout)
            return await ev("(() => { const c = window.CAR = T3.lv.cars.filter(c => c.on).sort((a, b) => a.z - b.z)[0]; return c ? { k: c.k, rel: +(c.z - Game.ride.dist).toFixed(1), lx: +c.lx.toFixed(2), vis: c.mesh.visible, kmh: +(c.sp * 3.6).toFixed(0) } : null; })()")
        # 맞은편 자전거 한 무리를 불러 60 m 앞에서부터 지나갈 때까지 달린다. 돌려주는 값: 몇 명, 처음과 1초 뒤 자리, 라이더와의 틈, 보였는지
        async def bikes(shotname=None):
            await ev("for (const c of T3.lv.cars) if (c.on) { c.on = false; c.mesh.visible = false; } T3.lv.t = 1e9; for (const c of T3.lv.cyc) c.on = false; T3.lv.ct = 0; TR.cgap = 9; TR.cpass = 0; 0")
            await pg.wait_for_function("T3.lv.cyc.some(c => c.on)", timeout=8000); await ev("T3.lv.ct = 1e9; { const z = Math.min(...T3.lv.cyc.filter(c => c.on).map(c => c.z)); for (const c of T3.lv.cyc) if (c.on) c.z += Game.ride.dist + 60 - z; } 0")
            o = await ev("(() => { const L = T3.lv.cyc.filter(c => c.on); return { n: L.length, z: L[0].z - Game.ride.dist, abs: L[0].z, lx: L.map(c => +c.lx.toFixed(2)), k: L[0].k, t: T3.time }; })()"); await pg.wait_for_timeout(450)
            o.update(await ev(f"({{ abs2: T3.lv.cyc.find(c => c.k === {o['k']}).z, drawn: T3.meetO.filter(q => RM.of(q).length === 1).length }})"))
            if shotname: await pg.wait_for_function("T3.lv.cyc.filter(c => c.on).every(c => c.z - Game.ride.dist < 14)", timeout=20000); await shot(shotname)
            await pg.wait_for_function("!T3.lv.cyc.some(c => c.on)", timeout=30000); o.update(await ev("({ cgap: +TR.cgap.toFixed(2), cpass: TR.cpass, both: TR.both, nan: TR.nan })")); return o
        STAT = "({ t3: R.t3, calls: T3.calls, tris: T3.tris, clash: T3.lv.clash, walk: TR.P.length, lanes: T3.rt.t3.walk.ok, L: T3.rt.t3.walk.L, ships: T3.rt.t3.ships.length, shipsVis: T3.rt.t3.ships.filter(s => s.vis).length, wake: T3.wakeM.count, lights: T3.carL.visible, gap: +TR.gap.toFixed(2), pass: TR.pass, post: +TR.post.toFixed(2), sq: +TR.sq.toFixed(2), nan: TR.nan, prop: +TR.prop.toFixed(2), propK: TR.propK, wn: TR.wn, night: !!T3.P.night, water: !!T3.P.water })"

        await load()
        check('모델·상태가 들어 있음', await ev("typeof T3 !== 'undefined' && typeof T3.liveDraw === 'function' && !!T3Life.info('walker') && !!T3Life.geo('walker', 0, 0).attributes.aLimb"))
        MOTION = bool(ONLY) and ONLY[0].startswith('motion'); routes = [] if MOTION else ONLY or await ev("ROUTE_DEFS.filter(d => !d.custom).map(d => d.id)")
        table = []
        # --- 1. 코스마다: 자유 라이드에서 차가 맞은편 차로로 지나가고, 라이더와 닿지 않고, 오류가 없다 ---
        for rid in routes:
            n0 = len(errs); await start(rid); await pg.wait_for_timeout(900)
            if rid == 'hangang':      # 자전거길: 차는 한 대도 나오지 않는다
                for _ in range(3): await ev('for (const c of T3.lv.cyc) c.on = false; T3.lv.ct = 1e9; T3.lv.t = 0; 0'); await pg.wait_for_timeout(350)
                c = None; nc = await ev('T3.lv.cars.filter(c => c.on).length'); check('hangang: 자전거길에는 차가 없다', nc == 0, nc)
            else:
                c = await car(34); await ev('Game.timeScale = 1; 0'); await pg.wait_for_timeout(120); await shot(rid)
                await ev('Game.timeScale = 4; 0'); await pg.wait_for_function("!CAR.on || CAR.z < Game.ride.dist - 8", timeout=20000)      # 지나갈 때까지
                st = await ev(STAT); table.append((rid, st, c))
                check(f'{rid}: 차가 맞은편 차로로 지나감, 닿지 않음, 오류 없음', st['t3'] and c and c['vis'] and c['lx'] < -1.5 and st['pass'] > 0 and st['gap'] > 0.5 and st['post'] > 0.05 and st['clash'] == 0 and st['nan'] == 0 and len(errs) == n0,
                      {'car': c, 'gap': st['gap'], 'post': st['post'], 'pass': st['pass'], 'clash': st['clash'], 'errs': errs[n0:n0 + 3]})
            m = await bikes(rid + '-bike'); st = await ev(STAT)
            check(f'{rid}: 맞은편 자전거가 왼쪽 차로로 다가와 닿지 않고 지나감, 차와 함께 오지 않음', m['n'] >= 1 and m['drawn'] == m['n'] and m['abs2'] < m['abs'] - 0.8 and max(m['lx']) < -1.4 and min(m['lx']) > -3.2 and m['cpass'] > 0 and m['cgap'] > 0.2 and m['both'] == 0 and m['nan'] == 0 and len(errs) == n0, {**m, 'errs': errs[n0:n0 + 3]}); c = c or {'k': '-', 'kmh': 0}
            if rid == 'hangang': table.append((rid, st, c))
            check(f'{rid}: 걷는 사람이 사물에 박히지 않음', st['prop'] > 0.3 and (st['wn'] > 0 or sum(st['lanes']) < 80), {'prop': st['prop'], 'k': st['propK'], 'walkers': st['wn'], 'lanes': st['lanes'], 'L': st['L']})
            if st['night']: check(f'{rid}: 밤에는 전조등이 켜짐', await ev("T3.lv.cars.some(c => c.on) ? T3.carL.visible : true") and st['lights'] is not None, st['lights'])
            await home()
        check('코스 12개 모두 걷는 사람이 다닐 자리가 있음(새만금은 난간 안쪽)', all(sum(st['lanes']) > 0 for _, st, _ in table), [(rid, st['lanes']) for rid, st, _ in table if sum(st['lanes']) == 0])
        print('\n코스          그리기  삼각형   걷는 사람(최대)  걸을 자리[왼,오]   배(보임)  물살  차(종류·km/h)  라이더와 틈  유도봉과 틈  사물과 틈')
        for rid, st, c in table: print(f"{rid:12s} {st['calls']:5d} {st['tris']:8d}   {st['wn']:3d}            {str(st['lanes']):16s} {st['ships']:3d}({st['shipsVis']})   {st['wake']}    {c['k']:5s} {c['kmh']:3.0f}     {st['gap']:5.2f}      {st['post']:5.2f}     {st['prop']:5.2f} {st['propK']}")
        if ONLY and not MOTION: await b.close(); print('\n실패:', fails or '없음'); sys.exit(1 if fails else 0)

        if ONLY != ['motion2']:
            # --- 2. 강변 자유 라이드: 움직임·비켜 주기·일시정지·품질 단계·시점 ---
            n0 = len(errs); await start('river', 'free', 1); await pg.wait_for_timeout(1500)
            c = await car(150); await shot('pass-a'); s0 = await ev("({ z: T3.lv.cars.find(c => c.on).z, d: Game.ride.dist, t: Game.ride.t })"); await pg.wait_for_timeout(1500); await shot('pass-b')
            s1 = await ev("({ z: T3.lv.cars.find(c => c.on).z, d: Game.ride.dist, t: Game.ride.t })")
            check('차가 반대 방향으로 시속 40~70 km 로 다가옴', 10.5 < (s0['z'] - s1['z']) / max(0.1, s1['t'] - s0['t']) < 20.5 and 39 <= c['kmh'] <= 71, {'moved': round(s0['z'] - s1['z'], 1), 'sec': round(s1['t'] - s0['t'], 2), 'kmh': c['kmh']})      # 기다린 시간이 아니라 주행 시계로 잰다(PC 가 바쁘면 더 오래 지난다)
            await pg.wait_for_function("T3.lv.cars.some(c => c.on && c.z - Game.ride.dist < 26)", timeout=20000); await shot('pass-c')
            sq = await ev("T3.riders.map(o => o ? [+o.sq.toFixed(2), +o.lx.toFixed(2)] : null)")
            check('차가 오면 왼쪽을 달리던 동행이 오른쪽 차로로 붙음', all(o and o[0] > 0.95 and o[1] > -0.2 for o in sq), sq)
            await pg.wait_for_function("!CAR.on", timeout=20000); await ev("T3.lv.t = 99; 0"); await pg.wait_for_timeout(3500); await shot('pass-d')
            sq2 = await ev("T3.riders.map((o, k) => o ? [+o.sq.toFixed(2), +o.lx.toFixed(2), +(Game.ride.bots[k - 1] ? Game.ride.bots[k - 1].x * ROAD_W : Game.ride.x * ROAD_W).toFixed(2)] : null)")
            check('지나간 뒤에는 제자리로 돌아감', all(o and o[0] < 0.05 and abs(o[1] - o[2]) < 0.05 for o in sq2), sq2)
            st = await ev(STAT); check('강변: 닿지 않음(틈 0.5 m 넘음), 감춘 적 없음', st['gap'] > 0.5 and st['clash'] == 0 and st['pass'] > 0, {'gap': st['gap'], 'pass': st['pass']})
            check('낮에는 전조등을 켜지 않음', not st['lights'])
            # 걷는 사람: 실제로 나아가고 걸음이 돈다
            WALK = "T3.lv.walk.map((w, k) => [w.z, w.ph, w.dir, w.sp, w.on ? k : -1, w.mv > 0.98])"
            w0 = await ev(WALK); await shot('walk-a'); await pg.wait_for_timeout(1200); w1 = await ev(WALK); cz = await ev("Game.ride.dist"); await shot('walk-b')
            await pg.wait_for_timeout(1300); w2 = await ev(WALK); still = [i for i, (a, b_, c) in enumerate(zip(w0, w1, w2)) if a[4] >= 0 and b_[4] >= 0 and c[4] >= 0 and max(abs(b_[0] - a[0]), abs(c[0] - b_[0])) < 0.3]
            check('제자리에 붙어 있는 사람이 없다(돌아서는 데는 1초가 안 걸린다)', not still, {'z': [[round(x[i][0], 2) for x in (w0, w1, w2)] for i in still]})
            # 카메라 뒤로 지나친 사람은 앞쪽 240~440 m 로 다시 내보낸다(화면 밖): 그 사이 자리를 옮긴 사람과, 돌아서는 중인 사람(a[5]·b_[5] 가 거짓)은 뺀다
            pr = [(a, b_) for a, b_ in zip(w0, w1) if a[4] >= 0 and b_[4] >= 0 and a[5] and b_[5] and not (abs(b_[0] - a[0]) > 100 and a[0] < cz)]; w0 = [x[0] for x in pr]; w1 = [x[1] for x in pr]
            mv = [round((b_[0] - a[0]) * a[2], 2) for a, b_ in zip(w0, w1)]
            check('걷는 사람이 나아감(1.2초에 걸음 속도만큼, 막힌 곳에서 돌아선 사람은 빼고), 걸음 박자가 돎', len(w0) >= 2 and all(b_[2] != a[2] or 0.6 * a[3] < m < 1.9 * a[3] for a, b_, m in zip(w0, w1, mv)) and sum(1 for a, b_ in zip(w0, w1) if b_[2] == a[2]) >= 2 and all(b_[1] > a[1] + 3 for a, b_ in zip(w0, w1)), {'n': len(w0), 'moved': mv, 'sp': [round(a[3], 1) for a in w0]})
            # 배: 실제로 나아간다
            sh0 = await ev("T3.rt.t3.ships.filter(s => s.vis).map(s => [s.k, s.x, s.z, s.sp])"); await pg.wait_for_timeout(2000); sh1 = await ev("T3.rt.t3.ships.filter(s => s.vis).map(s => [s.k, s.x, s.z, s.sp])")
            smv = [round(((b_[1] - a[1]) ** 2 + (b_[2] - a[2]) ** 2) ** 0.5, 1) for a, b_ in zip(sh0, sh1)]
            check('배가 물 위를 나아감(2초에 속도만큼, 뱃길 끝에서는 0.4배까지 느려진다), 물살이 붙음', len(sh0) >= 1 and all(0.6 * a[3] < m < 2.9 * a[3] for a, m in zip(sh0, smv)) and st['wake'] >= 1, {'ships': [(a[0], round(a[3], 1), m) for a, m in zip(sh0, smv)], 'wake': st['wake']})
            # 배가 뭍이나 다른 배와 겹치지 않는다(뱃길 한 바퀴를 훑어본다)
            bad = await ev("""(() => { const L = T3.rt.t3.ships, out = [], A = { x: 0, z: 0 }, B = { x: 0, z: 0 }; let shallow = 0, near = 9e9;
              for (const s of L) for (let d = 0; d < s.per; d += 4) { const a = s.a, b = s.b, q = Math.PI * b; let al, lt; if (d < 2 * a) { al = d - a; lt = -b; } else if (d < 2 * a + q) { const f = (d - 2 * a) / b; al = a + b * Math.sin(f); lt = -b * Math.cos(f); } else if (d < 4 * a + q) { al = a - (d - 2 * a - q); lt = b; } else { const f = (d - 4 * a - q) / b; al = -a - b * Math.sin(f); lt = b * Math.cos(f); }
                const i = Math.round(s.i0 + al / SEG), om = s.om + (s.om < 0 ? -1 : 1) * lt; if (T3.hAt(i, om) > T3.wl - 0.5) shallow++;
                T3.shipAt(s, d, 0, A); for (const P of [T3.rt.t3.props[i - 2], T3.rt.t3.props[i], T3.rt.t3.props[i + 2]]) if (P) for (const e of P) if (/^(boat|sailboat|duckboat|rock|lighthouse|turbine|bridge)/.test(e.k) && e.y < T3.wl + 3) near = Math.min(near, Math.hypot(e.x - A.x, e.z - A.z)); }
              return { n: L.length, shallow, near: Math.round(near) }; })()""")
            check('뱃길이 물 깊은 곳에만 있고 서 있는 배·바위와 떨어져 있음', bad['n'] >= 2 and bad['shallow'] == 0 and bad['near'] > 4, bad)
            # 일시정지: 차·사람·배가 멈춘다
            await car(120); await ev("Game.ride.paused = true; 0"); await pg.wait_for_timeout(200)
            f0 = await ev("JSON.stringify([T3.lv.cars.map(c => c.z), T3.lv.walk.map(w => [w.z, w.ph]), T3.rt.t3.ships.map(s => s.d)])"); await pg.wait_for_timeout(700)
            f1 = await ev("JSON.stringify([T3.lv.cars.map(c => c.z), T3.lv.walk.map(w => [w.z, w.ph]), T3.rt.t3.ships.map(s => s.d)])")
            check('일시정지하면 차·사람·배가 멈춤', f0 == f1)
            # 그리기 호출·삼각형: 같은 멈춘 화면에서 움직이는 것들을 켰을 때와 껐을 때 (차 한 대가 120 m 앞, 걷는 사람·배·물살 포함)
            on = await ev("({ calls: T3.calls, tris: T3.tris })"); await ev("T3.liveOff = true; 0"); await pg.wait_for_timeout(300); off = await ev("({ calls: T3.calls, tris: T3.tris })"); await ev("T3.liveOff = false; 0"); await pg.wait_for_timeout(200)
            print(f"INFO 강변(차 120 m 앞): 그리기 호출 {off['calls']} → {on['calls']} (+{on['calls'] - off['calls']}), 삼각형 {off['tris']} → {on['tris']} (+{on['tris'] - off['tris']})  ※ 끈 쪽에는 움직이는 배(예전에는 서 있던 배)도 빠져 있다")
            check('그리기 호출 +12 이하, 삼각형 +15,000 이하 (차가 멀 때)', on['calls'] - off['calls'] <= 12 and on['tris'] - off['tris'] <= 15000, [off, on])
            await ev("Game.ride.paused = false; Game.timeScale = 4; 0"); await car(70); await ev("Game.timeScale = 1; 0"); await pg.wait_for_function("CAR.on && CAR.z - Game.ride.dist < 14 && CAR.z - Game.ride.dist > 3", timeout=20000)      # (끄면 차가 없어지므로 다시 부른다)
            await ev("Game.ride.paused = true; 0"); await pg.wait_for_timeout(250); on = await ev("({ calls: T3.calls, tris: T3.tris })"); await ev("T3.liveOff = true; 0"); await pg.wait_for_timeout(300); off = await ev("({ calls: T3.calls, tris: T3.tris })"); await ev("T3.liveOff = false; Game.ride.paused = false; 0")
            print(f"INFO 강변(차가 바로 앞, 그림자 안): 그리기 호출 {off['calls']} → {on['calls']} (+{on['calls'] - off['calls']}), 삼각형 {off['tris']} → {on['tris']} (+{on['tris'] - off['tris']})")
            check('그리기 호출 +12 이하, 삼각형 +15,000 이하 (차가 그림자 범위 안)', on['calls'] - off['calls'] <= 12 and on['tris'] - off['tris'] <= 15000, [off, on])
            # 길을 가로지르는 새
            # 길을 가로지르는 새: 멈춘 화면에서 움직이는 것들을 껐다 켜서 새 통에 든 수의 차이로 센다(둘레를 도는 새 떼와 같은 통을 쓴다)
            BN = "T3._bk[0].b.mesh.count + T3._bk[1].b.mesh.count"
            await pg.wait_for_function("T3.lv.cars.filter(c => c.on).length < 2", timeout=40000)
            await ev("T3.lv.t = 99; T3.lv.xt = 0; Game.timeScale = 1; 0"); await pg.wait_for_function("!!T3.lv.xb && T3.lv.xb.s > -0.3", timeout=20000); await ev("Game.ride.paused = true; 0"); await pg.wait_for_timeout(250)
            xb = await ev("({ s: +T3.lv.xb.s.toFixed(2), birds: T3.lv.xb.n, ahead: Math.round(T3.lv.xb.z - Game.ride.dist), on: %s })" % BN); await shot('bird')
            await ev("T3.liveOff = true; 0"); await pg.wait_for_timeout(250); xb['off'] = await ev(BN); await ev("T3.liveOff = false; Game.ride.paused = false; Game.timeScale = 3; 0")
            await pg.wait_for_function("!T3.lv.xb", timeout=20000)
            check('새가 길을 가로질러 날아가고 사라짐', xb['birds'] >= 1 and xb['on'] - xb['off'] == xb['birds'] and -9 < xb['ahead'] < 110, xb)
            # 품질 단계를 내리면: 걷는 사람·물살은 끄고 차는 한 대까지
            await ev("for (const c of T3.lv.cars) if (c.on) { c.on = false; c.mesh.visible = false; } T3.level(3); T3.resize(R.W, R.H); T3.lv.t = 0; 0"); await pg.wait_for_timeout(500); await ev("T3.lv.t = 0; 0"); await pg.wait_for_timeout(500); await ev("T3.lv.t = 0; 0"); await pg.wait_for_timeout(500)
            lo = await ev("({ q: T3.q, walk: TR.P.length, wake: T3.wakeM.count, cars: T3.lv.cars.filter(c => c.on).length, blob: T3.mvBlob.count })")
            check('품질 단계 3(q = 2): 걷는 사람·물살 끔, 차는 한 대까지', lo['q'] == 2 and lo['walk'] == 0 and lo['wake'] == 0 and lo['cars'] <= 1, lo)
            await ev("T3.level(1); T3.resize(R.W, R.H); 0")
            try: await pg.wait_for_function("TR.P.length >= 3", timeout=30000)      # 앞쪽 멀리에서 하나씩 다시 나타난다
            except Exception: pass
            mid = await ev("({ walk: TR.P.length, lite: T3.lite })")
            check('품질 단계 1: 걷는 사람이 다시 나타남', mid['walk'] >= 3, mid)
            await ev("T3.level(R.qH); T3.resize(R.W, R.H); 0"); await pg.wait_for_timeout(300)
            # 「옆에서」 시점: 차가 다니는 모드에서는 카메라가 오른쪽 길섶으로 옮겨 가고 차는 그대로 다닌다
            await car(200); await ev("T3.camMode = 3; 0"); await pg.wait_for_timeout(500)
            sv = await ev("(() => { const c = T3.lv.cars.find(c => c.on), p = T3.at(Game.ride.dist - 5.2, { x: 0, y: 0, z: 0, h: 0, g: 0 }), dx = T3.cam.position.x + T3.ox - p.x, dz = T3.cam.position.z + T3.oz - p.z; return { cars: T3.lv.cars.filter(c => c.on && c.mesh.visible).length, lat: +(dx * Math.cos(p.h) + dz * Math.sin(p.h)).toFixed(2), clash: T3.lv.clash, spin: c ? c.spin.value : 0 }; })()")
            check('「옆에서」 시점에서도 차가 다님', sv['cars'] >= 1 and sv['clash'] == 0, sv)
            check('「옆에서」 카메라가 오른쪽 길섶에 있음(맞은편 차로 밖)', sv['lat'] > 2.2, sv)
            check('차 바퀴가 돎', sv['spin'] != 0, sv); await shot('sidecam'); await ev("T3.camMode = 0; 0")
            # 나란히 걷는 두 사람: 앞사람만 화면 밖으로 나가 다른 곳에 다시 나오는 순간을 40번 만든다. 짝이 옛 줄에 남아 따라가면 길 건너편에서 나무를 뚫고 걷는다. 이어서 그리지 않고 세 바퀴를 달려 사물과의 거리를 본다
            pr = await ev("""(() => { const v = TR.v, me = v.riders[0], z0 = me.z, off = TR.cam - z0, W = T3.lv.walk; const t0 = performance.now(); let c = TR.cam, pairs = 0, moved = 0, split = 0;
              const go = z => { c = z; me.z = c - off; T3.liveDraw(v, 0.02, c, Math.floor(c / SEG)); }, clear = () => { for (const w of W) { w.on = false; w.lead = null; w.wait = 0; } }, apart = m => m.on && m.lead && (m.lead.side !== m.side || Math.abs(Math.abs(m.om - m.lead.om) - 0.56) > 0.08);
              try { for (let k = 0; k < 40; k++) { let m, n = 0; clear(); while (!(m = W.find(w => w.on && w.lead)) && n++ < 400) { clear(); go(c + 0.5); } if (!m) break; const w = m.lead, a = w.z; pairs++; m.dz = 0.2; m.z = a + 0.2; go(a + 16.05); if (w.on && Math.abs(w.z - a) > 50) moved++; if (apart(m)) split++; }
                clear(); TR.prop = 9; for (const z1 = c + T3.pc.n * SEG * 3; c < z1;) { go(c + 0.12); for (const m of W) if (apart(m)) split++; } }
              finally { me.z = z0; clear(); } return { ms: Math.round(performance.now() - t0), pairs, moved, split, prop: +TR.prop.toFixed(2), k: TR.propK }; })()""")
            check('나란히 걷는 두 사람이 갈라지지 않고, 세 바퀴 동안 사물에 박히지 않는다', pr['pairs'] == 40 and pr['moved'] > 12 and pr['split'] == 0 and pr['prop'] > 0.3, pr)
            check('강변 자유 라이드: 콘솔 오류 없음', len(errs) == n0, errs[n0:n0 + 3]); await home()

        if ONLY != ['motion1']:
            # --- 3. 레이스에는 차가 없다(진행 오토바이는 그대로), 걷는 사람·배는 있다 ---
            n0 = len(errs); await start('river', 'race', 2); await pg.wait_for_timeout(1200)
            for _ in range(3): await ev("T3.lv.t = T3.lv.ct = 0; 0"); await pg.wait_for_timeout(400)
            rc = await ev("({ bikes: T3.lv.cyc.filter(c => c.on).length, cars: T3.lv.cars.filter(c => c.on || (c.mesh && c.mesh.visible)).length, moto: !!(T3.motoM && T3.motoM.visible), walk: TR.P.length, ships: T3.rt.t3.ships.filter(s => s.vis).length, sq: Math.max(...T3.riders.map(o => o ? o.sq || 0 : 0)) })")
            check('레이스: 차·맞은편 자전거 없음, 진행 오토바이 있음, 걷는 사람·배 있음, 라이더 자리는 그대로', rc['cars'] == 0 and rc['bikes'] == 0 and rc['moto'] and rc['walk'] >= 1 and rc['ships'] >= 1 and rc['sq'] == 0 and len(errs) == n0, rc); await shot('race'); await home()

            # --- 4. 워크아웃에도 차가 다닌다 ---
            n0 = len(errs); await start('', 'workout', 2); await pg.wait_for_timeout(800); c = await car(40); await ev('Game.timeScale = 1; 0'); await pg.wait_for_timeout(120); await shot('workout')
            await ev('Game.timeScale = 3; 0'); await pg.wait_for_function("!CAR.on || CAR.z < Game.ride.dist - 8", timeout=20000); st = await ev(STAT)
            check('워크아웃: 차가 지나감, 닿지 않음', c and c['vis'] and st['gap'] > 0.5 and st['clash'] == 0 and len(errs) == n0, {'car': c, 'gap': st['gap'], 'route': await ev('Game.ride.rt.id')}); await home()

            # --- 5. 한 바퀴를 넘기고 원점이 옮겨진 뒤에도 (밤 도심 2.4 km): 차·전조등·걷는 사람이 제자리에 ---
            n0 = len(errs); await start('crit', 'free', 40); await pg.wait_for_function("Game.ride.dist > Game.ride.rt.len + 300", timeout=90000); await ev('Game.timeScale = 3; 0')
            await pg.wait_for_function("TR.P.length > 0", timeout=60000)      # 밤 도심은 걸을 자리가 드물어 걷는 사람이 없는 때도 있다 → 나타날 때까지 달린다
            wd = await ev("TR.P.map(q => Math.round(Math.hypot(q[0] - T3.cam.position.x, q[2] - T3.cam.position.z)))")
            check('한 바퀴 넘긴 뒤: 걷는 사람이 카메라 앞 500 m 안에 나타남', len(wd) >= 1 and all(d < 500 for d in wd), wd)
            c = await car(60); await ev('Game.timeScale = 1; 0'); await pg.wait_for_timeout(150)
            lap = await ev("""(() => { const c = T3.lv.cars.filter(c => c.on).sort((a, b) => a.z - b.z)[0], cam = T3.cam.position, m = c.mesh.position, d = Math.hypot(m.x - cam.x, m.z - cam.z), q = T3.v1.copy(m).project(T3.cam);
              const wd = TR.P.map(q => Math.round(Math.hypot(q[0] - cam.x, q[2] - cam.z)));
              return { lap: Game.ride.lap, ox: Math.round(T3.ox), oz: Math.round(T3.oz), rel: Math.round(c.z - Game.ride.dist), camDist: Math.round(d), ndc: [+q.x.toFixed(2), +q.y.toFixed(2), +q.z.toFixed(3)], lights: T3.carL.visible, pool: T3.carP.count, walkers: wd, nan: TR.nan }; })()""")
            check('한 바퀴 넘긴 뒤(원점 옮김): 차가 카메라 앞 제자리에 있고 전조등이 켜짐', lap['lap'] >= 2 and (abs(lap['ox']) + abs(lap['oz'])) > 100 and abs(lap['camDist'] - (lap['rel'] + 6.2)) < 12 and abs(lap['ndc'][0]) < 1 and lap['ndc'][2] < 1 and lap['lights'] and lap['pool'] >= 1 and lap['nan'] == 0, lap)
            await shot('lap2-night')
            await ev('Game.timeScale = 3; 0'); await pg.wait_for_function("!CAR.on || CAR.z < Game.ride.dist - 8", timeout=20000); st = await ev(STAT)
            check('한 바퀴 넘긴 뒤: 닿지 않음, 오류 없음', st['gap'] > 0.5 and st['clash'] == 0 and len(errs) == n0, {'gap': st['gap'], 'errs': errs[n0:n0 + 3]}); await home()
            # 배도 한 바퀴 뒤에 이어진다 (강변 5.2 km)
            n0 = len(errs); await start('river', 'free', 40); await pg.wait_for_function("Game.ride.dist > Game.ride.rt.len + 250", timeout=120000); await ev('Game.timeScale = 1; 0'); await pg.wait_for_timeout(400)
            sh = await ev("(() => { const cam = T3.cam.position; return T3.rt.t3.ships.filter(s => s.vis).map(s => Math.round(Math.hypot(s.x - T3.ox - cam.x, s.z - T3.oz - cam.z))); })()")
            check('한 바퀴 넘긴 뒤: 배가 카메라 둘레 1.3 km 안에 보임', len(sh) >= 1 and all(d < 1300 for d in sh) and len(errs) == n0, sh); await shot('lap2-river'); await home()
        await b.close()
    print('\n실패:', fails or '없음'); sys.exit(1 if fails else 0)
asyncio.run(main())
