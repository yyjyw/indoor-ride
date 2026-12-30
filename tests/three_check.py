# 고급 3D(three.js, T3) 화면 검사: 코스 8개에서 켜지는지, 모델이 들어왔는지, 느릴 때·끊겼을 때·three.min.js 가 없을 때 가벼운 화면으로 내려가는지,
# 한 바퀴를 넘어가도 이어지는지, 화면 크기를 바꿔도 되는지
# 사용법: python tests/three_check.py [slow routes1 routes2 lap models lower lost]   (안 주면 전부, 둘씩 나란히. 크롬 지정: 환경변수 CHROME. OLDGFX=1 이면 그림을 못 받았을 때의 예전 화면으로)
import asyncio, os, sys, pathlib
import gfx
from playwright.async_api import async_playwright
ROOT = pathlib.Path(__file__).resolve().parent.parent
SHOTS = ROOT / 'tests' / 'shots'; SHOTS.mkdir(exist_ok=True)
CHROME = os.environ.get('CHROME')
LAUNCH = dict(args=['--no-sandbox', '--allow-file-access-from-files', '--enable-unsafe-swiftshader', '--ignore-gpu-blocklist'], **({'executable_path': CHROME} if CHROME else {}))
URL = (ROOT / 'index.html').as_uri()
fails = []
SKY = """(() => { if (T3.photo) { const im = T3.skyPU.tSky.value.image, c = document.createElement('canvas'); c.width = 64; c.height = 16; const g = c.getContext('2d'); g.drawImage(T3Photo.M.get('sky/' + T3.skyN + '.jpg').sm, 0, 0, 64, 16); const D = g.getImageData(0, 0, 64, 13).data; const l = []; for (let i = 0; i < D.length; i += 4) l.push(D[i] * 0.21 + D[i + 1] * 0.72 + D[i + 2] * 0.07); l.sort((a, b) => a - b); return [im.width, Math.round(l[Math.floor(l.length * 0.97)] - l[Math.floor(l.length * 0.03)])]; }
 const t = T3.cloudT, w = t.width, h = t.height, a = new Uint8Array(w * h * 4); T3.rd.readRenderTargetPixels(t, 0, 0, w, h, a); let c = 0, n = 0; for (let i = 3; i < a.length; i += 64) { n++; if (a[i] > 100) c++; } return [0, Math.round(c / n * 100)]; })()"""      # 사진: [가로 화소, 밝은 곳과 어두운 곳의 차이(0 이면 빈 그림)] · 코드로 그린 하늘: [0, 구름이 덮은 넓이 %]
def check(name, ok, detail=''):
    print(('PASS  ' if ok else 'FAIL  ') + name + (('   -> ' + str(detail)) if detail != '' else ''))
    if not ok: fails.append(name)

async def start(pg, route, mode='free', ts=12):
    await pg.click(f'[data-mode="{mode}"]'); await pg.evaluate("UI.allWo = UI.allRt = true; UI.renderHome()"); await pg.click(f'[data-route="{route}"]')
    if await pg.evaluate("Sensors.src !== 'sim'"): await pg.click('#btnSim')
    await pg.click('#btnStart'); await pg.wait_for_selector('#ride:not(.hidden)', timeout=60000)      # PC 가 바쁘면 첫 출발의 셰이더 준비가 8초를 넘기도 한다
    assert await pg.evaluate(f"Game.ride.rt.id === '{route}' && !Game.ride.done"), '라이드가 시작되지 않음: ' + route
    await pg.evaluate(f'R.lock3d = true; Game.iniEnd(Game.ride); Sensors.simAuto = true; Game.timeScale = {ts}; 0')      # 출발 장면은 건너뛴다(그동안은 화질을 내리는 기준이 너그럽다)

# 실제로 달릴 때까지 기다린다(정해진 시간만 기다리면 PC 가 바쁠 때 거리가 모자란다)
async def ran(pg, m=20, ms=15000):
    try: await pg.wait_for_function(f'!!Game.ride && Game.ride.dist > {m}', timeout=ms); return True
    except Exception: return False

# 길가 사물의 낮은 부분(길바닥에서 2.2 m 아래)이 갓길 안(4.42 m)으로 들어온 개수. 표지봉은 원래 갓길에 선다
EDGE = """id => { Store.d.settings.route = id; Store.d.settings.mode = 'free'; UI.renderHome(); UI.show('ride'); Game.start(); const rt = T3.rt, P = rt.t3.props, o = {}, q = {}, out = {}; let n = 0;
 for (let i = 0; i < P.length; i++) for (const e of P[i] || []) { if (e.rot == null || e.lat == null || e.k === 'post' || Math.abs(e.lat) > 14) continue; n++; const g = T3.geo(e.k, e.v, 0).attributes.position.array, y0 = e.y - rt.elev[i];
  T3.xz(i, 0, o); T3.xz(i, 1, q); const rx = q.x - o.x, rz = q.z - o.z, c = Math.cos(e.rot), s = Math.sin(e.rot), sg = e.lat < 0 ? -1 : 1; let m = 1e9;
  for (let k = 0; k < g.length; k += 3) { const y = g[k + 1] * e.s + y0; if (y > 2.2 || y < -0.1) continue; m = Math.min(m, (e.lat + ((g[k] * c + g[k + 2] * s) * rx + (g[k + 2] * c - g[k] * s) * rz) * e.s) * sg); }
  if (m < 4.42) { const t = out[e.k] || (out[e.k] = [0, 9]); t[0]++; t[1] = Math.min(t[1], +m.toFixed(2)); } }
 Game.running = false; UI.show('home'); return [n, out]; }"""

async def home(pg):
    await pg.evaluate('Game.timeScale = 1; 0')
    if not await pg.evaluate("Game.ride.done"): await pg.click('#btnMenu'); await pg.click('#btnEnd')
    for _ in range(40):
        if await pg.evaluate("!document.getElementById('home').classList.contains('hidden')"): return
        if await pg.evaluate("!document.getElementById('summary').classList.contains('hidden')"): await pg.click('[data-act="home"]'); return
        await pg.wait_for_timeout(100)

def real(errs): return [e for e in errs if 'context' not in e.lower() and 'VALIDATE_STATUS' not in e]

async def lag(pg, cond, ms=25):      # 느린 기기 흉내: 프레임 간격을 ms 로 못 박고 단계가 바뀔 때까지 기다린다(PC 가 바빠도 결과가 같게)
    await pg.evaluate("v => { Object.defineProperty(R, 'fint', { get: () => v, set() { }, configurable: true }); }", ms)
    try: await pg.wait_for_function(cond, timeout=30000)
    except Exception: pass
    await pg.evaluate("Object.defineProperty(R, 'fint', { value: 16, writable: true, configurable: true, enumerable: true }); 0"); await pg.wait_for_timeout(300)

# 아주 느린 기기: 여러 단계를 한 번에 내리고, 한 장에 0.45초가 걸려도 알아차리며, 가벼운 3D 까지 내려간 것은 다음에 켤 때도 기억한다
async def slowdev(b):
    cx = await b.new_context(viewport={'width': 960, 'height': 600}); errs = []
    async def page(js=''):
        q = await cx.new_page(); q.on('pageerror', lambda e: errs.append('PAGE ' + str(e)))
        await q.goto(URL); await q.wait_for_timeout(300); await gfx.ready(q); await q.evaluate(js + "; Store.d.settings.sound = false; Store.save(); 0"); await start(q, 'river', 'free', 1); return q
    q = await page(); lv = []
    for ms in (60, 120): await q.evaluate('R.lock3d = false; R.qH = 0; T3.level(0); R.resize(); 0'); await lag(q, 'R.qH > 0', ms); lv.append(await q.evaluate('R.qH'))
    check('많이 느리면 한 번에 두 단계, 아주 느리면 가장 낮은 단계로', lv == [2, 3], lv)
    await q.evaluate('''R.qH = 0; T3.level(0); R.resize(); window.T0 = performance.now(); { const d = T3.draw; T3.draw = function () { const t = performance.now(); while (performance.now() - t < 450); return d.apply(this, arguments); }; } 0''')
    try: await q.wait_for_function('!R.t3 && R.g3', timeout=60000)
    except Exception: pass
    st = await q.evaluate("[R.t3, R.g3, Store.d.settings.t3lv, Math.round((performance.now() - T0) / 100) / 10]"); check('한 장에 0.45초가 걸리는 기기도 15초 안에 가벼운 3D 로 내려가고 기억한다', not st[0] and st[1] and st[2] == 4 and st[3] < 15, st); await q.close()
    q = await page(); check('다음에 켜면 처음부터 가벼운 3D', await q.evaluate('!R.t3 && R.g3 && !R.cH')); await q.close()
    q = await page('Store.d.settings.t3try = Date.now() - 4 * 864e5'); check('사흘이 지나면 고급 3D 의 가장 낮은 단계를 다시 시험한다', await q.evaluate('R.t3 && R.qH === 3 && R.tryLv > 0'), await q.evaluate('[R.t3, R.qH, R.tryLv]')); await q.close()
    q = await page("Store.d.settings.t3try = Date.now(); Store.d.settings.gq = 'smooth'"); check('화질을 직접 고르면 고급 3D 로', await q.evaluate('R.t3 && R.qH === 2')); check('느린 기기 흉내: 페이지 오류 없음', not errs, errs[:3]); await cx.close()

async def fresh(b):
    pg = await b.new_page(viewport={'width': 1280, 'height': 800}); errs = []
    pg.on('pageerror', lambda e: errs.append('PAGE ' + str(e))); pg.on('console', lambda m: errs.append(m.text) if m.type == 'error' else None)
    await pg.goto(URL); await pg.wait_for_timeout(400); await gfx.ready(pg); return pg, errs

# 코스 12개를 둘로 나눠 연다
async def routes(b, half):
    pg, errs = await fresh(b)
    check('three.js 와 모델 모듈이 들어 있음', await pg.evaluate("typeof THREE !== 'undefined' && typeof T3 !== 'undefined' && typeof T3Rider !== 'undefined' && typeof T3Props !== 'undefined'"),
          await pg.evaluate("[typeof THREE, typeof T3, typeof T3Rider, typeof T3Props].join(' ')"))
    routes = (await pg.evaluate("ROUTE_DEFS.map(d => d.id)"))[half::2]; slow = []
    sky = {}
    for rid in routes:
        await start(pg, rid, 'race'); await pg.wait_for_timeout(1800); await ran(pg, 30)
        st = await pg.evaluate("({t3: R.t3, photo: !!T3.photo, tris: T3.tris, calls: T3.calls, fint: +R.fint.toFixed(1), ms: +R.ms.toFixed(1), d: Math.round(Game.ride.dist), chunks: T3.chunks.size, riders: T3.riders.length})")
        check(f'고급 3D 켜짐·주행: {rid}', st['t3'] and st['photo'] == (not gfx.OLD) and st['d'] > 30 and st['tris'] > 10000 and st['chunks'] >= 8 and st['riders'] >= 2, st)
        sky[rid] = await pg.evaluate(SKY)      # 하늘에서 구름이 덮은 넓이(%)
        if st['fint'] > 28: slow.append((rid, st['fint']))
        await pg.evaluate('Game.timeScale = 1; 0'); await pg.wait_for_timeout(250)
        await pg.screenshot(path=str(SHOTS / f'three-{rid}.jpg'), type='jpeg', quality=80)
        await home(pg)
    print('INFO  프레임 간격이 28 ms 를 넘은 코스:', slow or '없음')
    check('하늘: 코스마다 하늘 사진이 걸림' if not gfx.OLD else '하늘: 코스마다 구름이 있고 다 덮지는 않음', all(v[0] >= 2048 and v[1] > 25 for v in sky.values()) if not gfx.OLD else all(2 <= v[1] <= 75 for v in sky.values()), sky)
    check('콘솔 오류 없음(코스)', not real(errs), real(errs)[:4])

# 길을 덮는 것, 한 바퀴 넘어가기, 바퀴와 그림자, 화면 크기
async def lap(b):
    pg, errs = await fresh(b)
    bad = {}; seen = 0
    for rid in await pg.evaluate('ROUTE_DEFS.map(d => d.id)'):
        n, over = await pg.evaluate(EDGE, rid); seen += n
        if over: bad[rid] = over
    check('바위·덤불·낮은 가지가 길을 덮지 않는다(코스 12개)', seen > 10000 and not bad, bad or seen)
    # 한 바퀴를 넘어가기 (도심 크리테리움 2.4 km): 다음 바퀴에서도 지형·사물이 이어진다
    await start(pg, 'crit', 'free', 40)
    await pg.wait_for_function("Game.ride.dist > Game.ride.rt.len + 300", timeout=60000)
    st = await pg.evaluate("({t3: R.t3, tris: T3.tris, chunks: T3.chunks.size, ox: Math.round(T3.ox), fin: isFinite(T3.cam.position.x + T3.cam.position.z)})")
    # 라이더가 길에 붙어 보이는지: 바퀴 바닥과 길 면의 차이, 바퀴 밑 접지 그림자(그림자를 끈 단계에서도)
    GR = '''(() => { const o = T3.riders[0], w = RM.of(o)[0].mesh, lo = w.position.y + RM.span(o)[0], rc = new THREE.Raycaster(new THREE.Vector3(w.position.x, w.position.y + 5, w.position.z), new THREE.Vector3(0, -1, 0)), h = rc.intersectObjects(T3.world.children, true)[0], A = T3.rdBlob.instanceMatrix.array;
      return { gap: +(lo - h.point.y).toFixed(3), blob: T3.rdBlob.count, off: +Math.hypot(A[12] - w.position.x, A[14] - w.position.z).toFixed(2), ...(() => {      // 그림자 지도(카메라 앞으로 원근처럼 눌러 담는다): 라이더와 40 m 앞 길이 들어 있고, 해 쪽의 40 m 높이 건물도 잘리지 않고, 보정과 칸의 크기가 라이더 자리에서 몇 cm 인지
          const M = T3.sun.shadow.matrix, v = (x, y, z) => { const q = new THREE.Vector4(x, y, z, 1).applyMatrix4(M); return [q.x / q.w, q.y / q.w, q.z / q.w]; }, L = T3.sunDir, P = w.position, a = T3.at(Game.ride.dist + 40, {}), k = 40 / L.y, inn = c => c.every(u => u > 0 && u < 1);
          const p0 = v(P.x, P.y, P.z), up = v(P.x + L.x * 0.1, P.y + L.y * 0.1, P.z + L.z * 0.1), sx = v(P.x + 0.1, P.y, P.z), sz = v(P.x, P.y, P.z + 0.1), n = T3.sun.shadow.mapSize.x, tx = c => Math.hypot(c[0] - p0[0], c[1] - p0[1]) * n * 10;
          return { me: inn(p0) && inn(v(P.x, P.y + 1.7, P.z)), inmap: inn(v(a.x - T3.ox, a.y, a.z - T3.oz)), far: inn(v(P.x + L.x * k, P.y + 40, P.z + L.z * k)), bias: +(-T3.sun.shadow.bias / Math.abs(up[2] - p0[2]) * 0.1).toFixed(3), cell: +(100 / Math.min(tx(sx), tx(sz))).toFixed(1) }; })() }; })()'''; gr = await pg.evaluate(GR)
    check('자전거 바퀴가 길에 닿아 있고 밑에 접지 그림자가 있음(그림자 보정 6 cm 안)', abs(gr['gap']) < 0.05 and gr['blob'] >= 1 and gr['off'] < 0.3 and 0.005 < gr['bias'] < 0.06, gr)      # 밤에는 가장 가까운 가로등의 자리에 따라 4~5 cm
    check('밤 도심의 그림자 지도(가장 가까운 가로등의 빛)에 라이더가 담기고 칸이 8 cm 보다 촘촘함', gr['me'] and gr['cell'] < 8, gr)
    check('한 바퀴를 넘어가도 계속 그림', st['t3'] and st['tris'] > 10000 and st['chunks'] >= 8 and st['fin'], st)
    await pg.evaluate('Game.timeScale = 1; 0'); await pg.wait_for_timeout(250); await pg.screenshot(path=str(SHOTS / 'three-lap2.jpg'), type='jpeg', quality=80)
    # 화면 크기 바꾸기
    for w, h in [(900, 500), (400, 860), (1280, 800)]:
        await pg.set_viewport_size({'width': w, 'height': h}); await pg.wait_for_timeout(500)
        sz = await pg.evaluate("({w: R.cH.width, h: R.cH.height, W: R.W, H: R.H, t3: R.t3})")
        check(f'화면 크기 {w}×{h} 에 맞춰짐', sz['t3'] and sz['w'] == sz['W'] and sz['h'] == sz['H'] and abs(sz['W'] / sz['H'] - w / h) < 0.02, sz)
        if h > w: await pg.screenshot(path=str(SHOTS / 'three-portrait.jpg'), type='jpeg', quality=80)
    await home(pg); await start(pg, 'hills', 'free', 1); await ran(pg, 4); gr = await pg.evaluate(GR)
    check('낮에는 그림자 지도에 라이더와 40 m 앞 길, 40 m 높이 건물이 담기고 라이더 자리의 칸이 8 cm 보다 촘촘함, 바퀴가 길에 닿음', gr['me'] and gr['inmap'] and gr['far'] and gr['cell'] < 8 and 0.005 < gr['bias'] < 0.04 and abs(gr['gap']) < 0.05, gr); await home(pg)
    check('콘솔 오류 없음(한 바퀴)', not real(errs), real(errs)[:4])

# 잎 판, 봇 모델, 가장 낮은 단계의 풀
async def models(b):
    pg, errs = await fresh(b)
    # 잎 판(나무·풀)과 그림자에 그리는 나무 수
    await start(pg, 'bugak'); await pg.wait_for_timeout(700)
    leaf = await pg.evaluate("(() => { if (T3.photo) { const L = Object.values(T3.TS).filter(s => s.on), n = k => L.reduce((s, q) => s + q[k], 0); return { kinds: L.length, near: n('n'), shadow: n('ns'), far: n('f'), over: L.some(q => q.ns > q.n || q.nm.count !== q.n), tex: L.every(q => ['tL', 'tK', 'tF', 'tN'].every(k => q.u[k].value && q.u[k].value.image)), grass: T3.grassP.count }; } const a = [...T3.buckets].filter(([k, b]) => /^(tree(?!P)|bush|pine)/.test(k) && b.mesh.count > 0), n = a.filter(([k]) => /0$/.test(k)); return { kinds: a.length, near: n.reduce((s, [k, b]) => s + b.mesh.count, 0), shadow: n.reduce((s, [k, b]) => s + (b.ns || 0), 0), over: n.some(([k, b]) => b.ns > b.mesh.count), tex: T3Props.hasLeaf('tree') && !T3Props.hasLeaf('rock'), grass: T3.grassM.count }; })()")
    check('나무가 잎 판으로 그려지고, 그림자에는 그림자 범위 안의 나무만', (leaf['kinds'] > 3 if gfx.OLD else leaf['kinds'] >= 3 and leaf['far'] > 100) and leaf['tex'] and leaf['near'] > 0 and 0 < leaf['shadow'] <= leaf['near'] and not leaf['over'] and leaf['grass'] > 0, leaf)
    # 봇은 한 덩이로 그린다(그리기 호출 하나): 바닥이 길에 닿고, 페달을 돌리고, 단계 1 부터는 더 단순한 모양
    BOT = """(async () => { const a = T3.riders.slice(1).filter(o => RM.of(o).length), [lo, hi] = RM.span(a[0]);
      const k = () => a.map(o => RM.turn(o)), k0 = k(), n0 = Game.drawn; while (Game.drawn < n0 + 4) await new Promise(r => setTimeout(r, 40)); const k1 = k();      // 정해진 시간이 아니라 네 장이 그려질 때까지(PC 가 바쁘면 한 장도 안 그려지는 사이가 있다)
      return { n: a.length, one: a.every(o => RM.of(o).length === 1 && !o.obj.group.parent), nu: a.filter(o => RM.isNew(RM.of(o)[0])).length, tris: Math.round(a.reduce((s, o) => s + RM.tris(o), 0) / a.length), lo: +lo.toFixed(3), top: +hi.toFixed(2), turn: k0.filter((x, i) => x !== k1[i]).length, calls: T3.calls }; })()"""
    await home(pg); await start(pg, 'river', 'race', 1); await ran(pg, 2); await pg.wait_for_timeout(500); b0 = await pg.evaluate(BOT); await pg.evaluate("T3.level(1); R.resize(); 0"); await pg.wait_for_timeout(300); b1 = await pg.evaluate(BOT)
    check('봇은 한 명에 도형 하나로 그림(가까우면 자세한 모델, 단계 1 부터는 더 단순한 모델), 페달을 돌림', b0['n'] >= 6 and b0['one'] and b1['one'] and b1['tris'] < b0['tris'] * 0.8 and all(b['nu'] == (0 if gfx.OLD else b['n']) for b in (b0, b1)) and all(abs(b['lo']) < 0.02 and 1.4 < b['top'] < 1.9 and b['turn'] >= b['n'] - 1 for b in (b0, b1)) and b0['calls'] < 260, [b0, b1])
    await pg.evaluate("T3.level(3); R.resize(); 0"); await pg.wait_for_timeout(500)
    GR = '(T3.photo ? T3.grassP : T3.grassM).count'; check('가장 낮은 단계에도 길섶 풀이 있음', await pg.evaluate(GR) > 0, await pg.evaluate(GR))
    await pg.evaluate("T3.level(0); R.resize(); 0"); await home(pg)
    check('콘솔 오류 없음(모델)', not real(errs), real(errs)[:4])

# 느려질 때 내려가는 단계, 카메라 시점, 시간대
async def lower(b):
    pg, errs = await fresh(b)
    # 느릴 때: 후처리 끔 → 해상도 0.75 → 그림자 끔 → 가벼운 3D
    await start(pg, 'river'); await pg.wait_for_timeout(500); w0 = await pg.evaluate('R.cH.width'); lv0 = await pg.evaluate('R.qH')
    await pg.evaluate('R.lock3d = false; 0'); await lag(pg, 'R.qH === 1')
    check('느리면 먼저 후처리를 끔(단계 1, 해상도 그대로)', lv0 == 0 and await pg.evaluate('R.qH === 1 && R.t3 && !T3.fb') and await pg.evaluate('R.cH.width') == w0, [lv0, await pg.evaluate('R.qH')])
    await lag(pg, 'R.qH === 2')
    check('더 느리면 해상도를 낮춤(단계 2, 0.75)', await pg.evaluate('R.qH === 2 && R.t3') and await pg.evaluate('R.cH.width') < w0, await pg.evaluate('R.cH.width'))
    await lag(pg, 'R.qH === 3')
    check('단계 3: 잎·바위 결은 끄고, 라이더 밑 접지 그림자는 남김', await pg.evaluate('R.qH === 3 && T3.rdBlob.count >= 1 && !(T3.matSw && T3.matSw.defines.T3_MOT)'))
    LAY = "(T3.riders || []).filter(o => RM.of(o).some(W => W.lay && W.lay.visible)).length"      # 햇빛 방향으로 길바닥에 눕힌 그림자
    n = await pg.evaluate(f"[{LAY}, RM.of(T3.riders[0])[0].lay.visible, Game.ride.bots.filter(b => Math.abs(b.pos - Game.ride.dist) < 11).length, T3.layA]"); check('단계 3: 나와 가까운 선수들은 제 모양의 그림자를 길에 눕힌다', n[1] and n[0] > n[2] * 0.6 and 0.2 < n[3] < 0.5, n)
    check('더 느리면 그림자를 끔(단계 3)', await pg.evaluate('R.qH === 3 && R.t3 && !T3.rd.shadowMap.enabled'))
    check('내려간 단계를 기억함', await pg.evaluate('Store.d.settings.t3lv') == 3)
    await lag(pg, '!R.t3', 45)
    check('그래도 느리면 가벼운 3D 로 내려가 계속 달림', await pg.evaluate("!R.t3 && R.g3 && R.cH.style.display === 'none' && Game.ride.dist > 0"))
    d1 = await pg.evaluate('Game.ride.dist'); await pg.wait_for_timeout(500)
    check('내려간 뒤에도 진행', await pg.evaluate('Game.ride.dist') > d1)
    await pg.evaluate('Game.timeScale = 1; 0'); await pg.click('#btnMenu'); lab = await pg.inner_text('#btnGfx')
    await pg.click('#btnGfx'); await pg.click('#btnGfx'); lab2 = await pg.inner_text('#btnGfx'); await pg.click('#btnResume'); await pg.wait_for_timeout(400)
    check('다시 가장 좋은 단계에서는 눕힌 그림자를 감춘다(해 그림자가 있다)', await pg.evaluate(LAY) == 0 and await pg.evaluate('T3.rd.shadowMap.enabled'))
    check('내려간 뒤 메뉴에서 다시 고급 3D 를 고를 수 있음(단계도 처음으로)', '가벼운 3D' in lab and '고급 3D' in lab2 and await pg.evaluate('R.t3 && R.qH === 0'), [lab, lab2])
    # 카메라 시점: C 키와 메뉴 버튼으로 여섯 가지를 돈다. 가벼운 3D·2D 에서는 버튼이 없다
    names = []
    for k in range(6):
        await pg.keyboard.press('c'); await pg.wait_for_timeout(500); d0 = await pg.evaluate('Game.ride.dist'); await pg.wait_for_timeout(500)
        names.append(await pg.evaluate("T3_CAMS[T3.camMode | 0].name + (R.t3 && Game.ride.dist > %f && T3.tris > 20000 ? '' : '(멈춤)')" % d0))
    check('C 키로 카메라 시점(가까이·높이·옆에서·앞에서·자동·기본)을 돌고 계속 그림', names == ['가까이', '높이', '옆에서', '앞에서', '자동', '기본'], names)
    await pg.click('#btnMenu'); camLab = await pg.inner_text('#btnCam'); await pg.click('#btnCam'); camLab2 = await pg.inner_text('#btnCam'); saved = await pg.evaluate('Store.d.settings.cam')
    await pg.click('#btnGfx'); hid = await pg.evaluate("document.getElementById('btnCam').classList.contains('hidden') && !R.t3")
    await pg.click('#btnGfx'); await pg.click('#btnGfx'); back = await pg.evaluate("R.t3 && !document.getElementById('btnCam').classList.contains('hidden')")
    await pg.evaluate("Store.d.settings.cam = 0; T3.camMode = 0; Store.save(); 0"); await pg.click('#btnResume'); await pg.wait_for_timeout(300)
    check('메뉴의 카메라 버튼: 이름이 바뀌고 저장되며, 고급 3D 가 아니면 숨는다', '기본' in camLab and '가까이' in camLab2 and saved == 1 and hid and back, [camLab, camLab2, saved, hid, back])
    await home(pg)
    # 시간대: 홈 화면에서 고르면 빛·하늘만 바뀐다. 밤 코스는 그대로
    await pg.click('[data-tod="sunset"]'); await start(pg, 'jeju'); await pg.wait_for_timeout(700)
    sun = await pg.evaluate("({tod: T3.tod, el: T3.P.sun[1], top: '#' + T3.skyU.uTop.value.getHexString(), ok: R.t3 && T3.tris > 20000, base: T3_TH.coast.sun[1]})")
    check('시간대 「노을」: 해가 낮아지고 하늘색이 바뀜(코스 설정 원본은 그대로)', sun['tod'] == 'sunset' and sun['el'] == 12 and sun['ok'] and sun['base'] == 40, sun)
    await home(pg); await start(pg, 'crit'); await pg.wait_for_timeout(500)
    check('밤 코스는 시간대를 따르지 않음', await pg.evaluate("T3.tod === '' && T3.P.night === true && R.t3"))
    await home(pg); await pg.click('[data-tod=""]')
    check('시간대를 「코스 기본」으로 되돌림', await pg.evaluate("(Store.d.settings.tod || '') === ''"))
    check('콘솔 오류 없음(단계)', not real(errs), real(errs)[:4])

# 그래픽 칩 연결이 끊길 때, three.min.js 나 WebGL2 가 없을 때
async def lost(b):
    # GPU 연결이 끊겼을 때
    pg = await b.new_page(viewport={'width': 1280, 'height': 800}); errs3 = []
    pg.on('pageerror', lambda e: errs3.append('PAGE ' + str(e)))
    await pg.goto(URL); await pg.wait_for_timeout(400)
    await start(pg, 'hills'); await pg.wait_for_timeout(600); ok3 = await pg.evaluate('R.t3')
    await pg.evaluate("T3.rd.getContext().getExtension('WEBGL_lose_context').loseContext(); 0"); await pg.wait_for_timeout(900)
    d1 = await pg.evaluate('Game.ride.dist'); await pg.wait_for_timeout(400)
    check('고급 3D 가 끊기면 가벼운 3D 로 내려가 계속 달림', ok3 and await pg.evaluate('!R.t3 && R.g3 && R.noT3') and await pg.evaluate('Game.ride.dist') > d1, errs3[:3])
    check('끊긴 뒤 페이지 오류 없음', not errs3, errs3[:3])
    # 칩이 돌아오면 그림을 다시 올리고 끊기기 전과 같은 화면이 나온다(칩에 올린 그림은 메모리에서 내려 두었으므로 다시 받아야 한다)
    await pg.close(); pg = await b.new_page(viewport={'width': 1280, 'height': 800}); errs3 = []; pg.on('pageerror', lambda e: errs3.append('PAGE ' + str(e)))
    await pg.goto(URL); await pg.wait_for_timeout(400); await gfx.ready(pg); await start(pg, 'river', ts=1); await pg.wait_for_timeout(1500)
    await pg.evaluate("Game.ride.paused = true; window.LC = T3.rd.getContext().getExtension('WEBGL_lose_context'); { const f = R.frame; R.frame = function (v) { window.V = v; return f.call(this, v); }; } window.SEE = () => { R.frame(V); const c = document.createElement('canvas'); c.width = 320; c.height = 200; const g = c.getContext('2d'); g.drawImage(R.cH, 0, 0, 320, 200); const D = g.getImageData(0, 0, 320, 200).data, o = Array(480).fill(0); for (let y = 0; y < 200; y++) for (let x = 0; x < 320; x++) for (let q = 0; q < 3; q++) o[((y / 20 | 0) * 16 + (x / 20 | 0)) * 3 + q] += D[(y * 320 + x) * 4 + q] / 400; return o; }; 0")
    await pg.wait_for_function('!!window.V'); await pg.wait_for_timeout(500)
    p0 = await pg.evaluate("T3.photo"); a = await pg.evaluate('SEE()'); await pg.evaluate("LC.loseContext(); 0"); await pg.wait_for_timeout(1200); mid = await pg.evaluate('!R.t3 && R.g3'); await pg.evaluate("LC.restoreContext(); 0")
    try: await pg.wait_for_function('R.t3', timeout=30000)
    except Exception: pass
    await pg.wait_for_timeout(800); z = await pg.evaluate('[!!R.t3, T3.photo]'); c = await pg.evaluate('SEE()') if z[0] else [0] * 480; df = sum(abs(x - y) for x, y in zip(a, c)) / 480
    check('칩이 돌아오면 끊기기 전과 같은 고급 3D 화면으로', mid and z == [True, p0] and df < 6 and max(a[:3]) > 40 and not errs3, [mid, z, round(df, 2), errs3[:3]])
    await pg.close()
    # three.min.js 를 못 받았을 때 (오프라인 저장이 덜 된 경우 등)
    pg = await b.new_page(viewport={'width': 1280, 'height': 800}); errs4 = []
    pg.on('pageerror', lambda e: errs4.append('PAGE ' + str(e)))
    await pg.route('**/three.min.js', lambda r: r.abort())
    await pg.goto(URL); await pg.wait_for_timeout(400)
    no = await pg.evaluate("typeof THREE === 'undefined'")
    await start(pg, 'jeju'); far = await ran(pg)
    check('three.min.js 가 없으면 가벼운 3D 로 시작', no and far and await pg.evaluate('!R.t3 && R.g3 && R.noT3'), [no, errs4[:3]])
    check('three.min.js 가 없어도 페이지 오류 없음', not errs4, errs4[:3])
    # WebGL2 가 없는 오래된 기기: 셰이더가 깨진 채로 고급 3D 를 켜지 않는다
    pg = await b.new_page(viewport={'width': 1280, 'height': 800}); errs5 = []
    pg.on('pageerror', lambda e: errs5.append('PAGE ' + str(e))); pg.on('console', lambda m: errs5.append(m.text[:200]) if m.type == 'error' else None)
    await pg.add_init_script("{ const f = HTMLCanvasElement.prototype.getContext; HTMLCanvasElement.prototype.getContext = function (k, o) { return k === 'webgl2' ? null : f.call(this, k, o); }; }")
    await pg.goto(URL); await pg.wait_for_timeout(400); await start(pg, 'jeju'); far = await ran(pg)
    check('WebGL2 가 없으면 가벼운 3D 로 시작, 오류 없음', far and await pg.evaluate('!R.t3 && R.g3 && R.noT3') and not errs5, [await pg.evaluate('[R.t3, R.g3, R.noT3, Math.round(Game.ride.dist)]'), errs5[:3]])

PARTS = { 'slow': slowdev, 'routes1': lambda b: routes(b, 0), 'routes2': lambda b: routes(b, 1), 'lap': lap, 'models': models, 'lower': lower, 'lost': lost }
async def main():
    sem = asyncio.Semaphore(2)      # 크롬 두 개까지 나란히
    async with async_playwright() as p:
        async def one(k):
            async with sem: b = await p.chromium.launch(**LAUNCH); await PARTS[k](b); await b.close()
        await asyncio.gather(*[one(k) for k in (sys.argv[1:] or PARTS)])
    print('\n' + ('모두 통과' if not fails else '실패 %d건: %s' % (len(fails), ', '.join(fails))))
    sys.exit(1 if fails else 0)
asyncio.run(main())
