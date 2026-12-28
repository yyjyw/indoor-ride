# 다른 선수들의 세기와 무리: 화면 없이 실제 주행 코드(Game.step)로 레이스를 여러 번 돌려 순위·간격·겹침을 본다
# 사람은 「일정한 파워 + 조금씩 흔들림, 막판 300 m 는 1.5배」 로 흉내 낸다. 실제로 타면서 재미있는지는 알 수 없다.
# 사용법: python tests/pack_check.py [flat] [hill] [who]   (안 주면 전부. 크롬 지정: 환경변수 CHROME)
import asyncio, functools, http.server, sys, threading
from playwright.async_api import async_playwright
from ble_mock import FAKE, LAUNCH, ROOT

fails = []
def check(name, ok, detail=''):
    print(('PASS  ' if ok else 'FAIL  ') + name + (('   → ' + str(detail)) if detail != '' else ''))
    if not ok: fails.append(name)

RIDE = r'''
window.__race = (o) => {      // o: { set: 설정, hist: 평소 평균 파워들, w: 오늘 파워, fin: 막판 배수, laps, route, mode, sec: 여기까지만, rest: [언제, 몇 초 쉼] }
  const D = Store.d = Store.fix(Store.defaults()), S = D.settings; Object.assign(S, { sound: false, quest: false, mode: o.mode || 'race', route: o.route || 'river', laps: o.laps || 1 }, o.set || {}); if (!S.ftpSet) S.ftp = estFtp(S);
  for (const w of o.hist || []) D.history.push({ date: Date.now() - 864e5, day: '2026-01-01', mode: 'race', time: 1200, dist: 6000, avgP: w, pk: Sensors.k() });
  let W = 0, noise = 0, n = 0; const keep = [Sensors.src, Sensors.pConn, Sensors.update, Sensors.power, Sensors.cadence]; Sensors.src = 'ble'; Sensors.pConn = true; Sensors.update = () => { }; Sensors.power = () => W; Sensors.cadence = () => W > 5 ? 72 : 0;
  Game.start(true); const r = Game.ride, m = { near: 0, n: 0, hi: 0, lo: 0, pair: 0, hit: 0, bp: 0, mp: 0, pass: 0, side: 0 }; let lx = r.x; Game.toast = t => { if (/추월/.test(t)) m.pass++; };
  while (!r.done && n < 6e5 && !(o.sec && r.t > o.sec)) {
    noise += (Math.random() - 0.5) * 0.05 - noise * 0.02; const rest = o.rest && r.t > o.rest[0] && r.t < o.rest[0] + o.rest[1]; W = rest ? 0 : Math.max(0, o.w * (1 + noise) * (r.total && r.total - r.dist < 300 ? o.fin || 1.5 : 1)); Game.step(0.1); n++;
    if (n % 5 || r.done) continue; m.n++; m.mp += W; const g = r.bots.map(b => b.pos - r.dist); if (g.some(x => Math.abs(x) < 12)) m.near++; if (r.t > 60) { m.hi = Math.max(m.hi, ...g); m.lo = Math.min(m.lo, ...g); } m.bp += r.bots.reduce((a, b) => a + b.p, 0) / Math.max(1, r.bots.length);
    m.side = Math.max(m.side, Math.abs(r.x - lx) * ROAD_W / 0.5); lx = r.x; const L = [{ z: r.dist, x: r.x }, ...r.bots.map(b => ({ z: b.pos, x: b.x }))]; for (let i = 0; i < L.length; i++) for (let j = i + 1; j < L.length; j++) if (Math.abs(L[i].z - L[j].z) < 1.7) { m.pair++; if (Math.abs(L[i].x - L[j].x) * ROAD_W < 0.5) m.hit++; }
  }
  delete Game.toast; Game.toast = Game.__toast; const t = r.res && r.res.table; [Sensors.src, Sensors.pConn, Sensors.update, Sensors.power, Sensors.cadence] = keep; const my = t && t.find(x => x.me).t;
  return { place: r.res && r.res.place, min: r.t / 60, near: m.near / m.n, hi: m.hi, lo: m.lo, hit: m.pair ? m.hit / m.pair : 0, ratio: m.bp / m.mp, pass: m.pass, side: m.side, first: t ? my - t[0].t : 0, last: t ? t[t.length - 1].t - my : 0, spread: t ? t[t.length - 1].t - t[0].t : 0, ref: r.pace.ref, base: r.pace.base, hist: r.res && Store.d.history[0], key: r.segs[0] && r.segs[0].key };
};
Game.__toast = Game.toast; 0
'''

async def main(parts):
    class Quiet(http.server.SimpleHTTPRequestHandler):
        def log_message(self, *a): pass
    handler = functools.partial(Quiet, directory=str(ROOT))
    http.server.ThreadingHTTPServer.request_queue_size = 64      # 기본 5 로는 PC 가 바쁠 때 연결이 거절된다
    srv = http.server.ThreadingHTTPServer(('127.0.0.1', 0), handler); threading.Thread(target=srv.serve_forever, daemon=True).start()
    url = f'http://127.0.0.1:{srv.server_address[1]}/index.html'
    async with async_playwright() as p:
        b = await p.chromium.launch(**LAUNCH); errs = []
        async def page():
            pg = await b.new_page(viewport={'width': 900, 'height': 600}); pg.on('pageerror', lambda e: errs.append(str(e))); await pg.goto(url); await pg.wait_for_timeout(250); await pg.evaluate(RIDE); return pg
        async def races(o, n):      # 두 쪽에서 나눠 돌린다
            pgs = [await page() for _ in range(2)]; out = []
            async def go(pg, k):
                for _ in range(k): out.append(await pg.evaluate(f'__race({o})'))
                await pg.close()
            await asyncio.gather(go(pgs[0], (n + 1) // 2), go(pgs[1], n // 2)); return out
        avg = lambda R, k: sum(r[k] for r in R) / len(R)
        def show(R): return f"순위 {','.join(str(r['place']) for r in R)} · {avg(R, 'min'):.0f}분 · 가까이 {avg(R, 'near') * 100:.0f}% · 1위와 {avg(R, 'first'):.0f}초 · 봇/나 파워 {avg(R, 'ratio'):.2f} · 겹침 {avg(R, 'hit') * 100:.1f}% · 추월 알림 {avg(R, 'pass'):.0f}"
        H = '[58, 62, 60, 61]'

        if 'flat' in parts:
            R = await races('{ w: 60, hist: ' + H + ' }', 8); check('평소대로 타면 중간쯤(평균 2~7위)이고 순위가 바뀐다', 2 <= avg(R, 'place') <= 7 and len({r['place'] for r in R}) >= 2, show(R))
            check('거의 늘 12 m 안에 누가 있고, 1위와의 차이는 20초 안', avg(R, 'near') >= 0.8 and max(r['first'] for r in R) <= 20, show(R)); check('선수들이 내는 파워는 나와 비슷하다(±8%)', 0.92 <= avg(R, 'ratio') <= 1.08, round(avg(R, 'ratio'), 3))
            check('서로 겹쳐 그려지지 않는다(나란할 때 1% 아래)', avg(R, 'hit') < 0.01, avg(R, 'hit')); check('내 자리는 천천히 옮긴다(초속 0.5 m 아래)', max(r['side'] for r in R) < 0.5, max(r['side'] for r in R))
            check('기록에 파워 배율과 상대 기준 파워가 남는다', R[0]['hist'] and R[0]['hist']['pk'] == 1 and 50 < R[0]['hist']['rival'] < 70, (R[0]['hist'] or {}).get('rival'))
            pg = await page(); c = await pg.evaluate("(() => { __race({ w: 60, hist: [60], set: { ease: 40 } }); const S = Store.d.settings, tx = () => { UI.renderHome(); return document.querySelector('[data-route=river] .r-pr').textContent; }; const a = tx(), g = Object.keys(Store.d.ghosts); S.ease = 100; const b = tx(); S.ease = 40; Game.start(true); return [a, b, g, !!Game.ride.ghost]; })()"); await pg.close()
            check('완주한 기록이 그 「오르막 부담」의 코스 카드에만 보이고, 고스트로 나온다', c[0].startswith('최고 기록') and c[1] == '아직 기록 없음' and c[2] == ['river:1@40'] and c[3], c)
            R = await races('{ w: 60, set: { flat: 20 } }', 6); check('첫 라이드(기록 없음, 평지 시속 20 km): 어림한 값으로 비슷하게', 55 <= R[0]['base'] <= 65 and 2 <= avg(R, 'place') <= 8 and avg(R, 'near') >= 0.75, show(R))
            R = await races('{ w: 60, hist: ' + H + ", mode: 'free', sec: 900 }", 2); check('자유 라이드: 동행이 곁에 머문다(앞 30 m 안, 뒤 10 m 안)', max(r['hi'] for r in R) < 30 and min(r['lo'] for r in R) > -10 and avg(R, 'hit') < 0.01, (R[0]['hi'], R[0]['lo'], avg(R, 'hit')))
        if 'hill' in parts:
            for rt, n in [('hills', 4), ('namsan', 4), ('alpine', 2)]:
                R = await races('{ w: 60, hist: ' + H + f", route: '{rt}' }}", n); check(f'{rt}: 오르막에서도 같이 달린다(가까이 80% 넘게, 1위와 40초 안)', avg(R, 'near') >= 0.8 and max(r['first'] for r in R) <= 40, show(R))
            R = await races('{ w: 60, hist: ' + H + ", route: 'namsan', set: { ease: 100 } }", 2); R2 = await races('{ w: 60, hist: ' + H + ", route: 'namsan', set: { ease: 40 } }", 2)
            check('오르막 부담 「가볍게」는 「실제 그대로」보다 훨씬 덜 걸리고, 기록을 따로 남긴다', avg(R2, 'min') < avg(R, 'min') * 0.65 and R[0]['key'] == 'namsan:0' and R2[0]['key'] == 'namsan:0@40', (round(avg(R, 'min')), round(avg(R2, 'min')), R[0]['key'], R2[0]['key']))
        if 'who' in parts:
            R = await races('{ w: 28 }', 4); check('파워미터가 절반만 보내도(28 W) 달리면서 맞춰 온다', avg(R, 'place') < 9 and R[0]['ref'] < 34 and avg(R, 'near') >= 0.6, show(R))
            R = await races('{ w: 150, hist: [150, 148, 155, 151], set: { ftp: 200, ftpSet: true, ease: 100 } }', 6); check('150 W 로 타는 사람에게도 비슷하다', 2 <= avg(R, 'place') <= 7.5 and avg(R, 'near') >= 0.7, show(R))
            R = await races('{ w: 68, hist: ' + H + ' }', 6); check('평소보다 13% 세게 타면 앞쪽(평균 4위 안)', avg(R, 'place') <= 4, show(R))
            R = await races('{ w: 51, hist: ' + H + ' }', 6); check('힘든 날(15% 약하게)에도 1위와 40초 안, 혼자 남지 않는다', max(r['first'] for r in R) <= 40 and avg(R, 'near') >= 0.4, show(R))
            R = await races('{ w: 60, hist: ' + H + ', rest: [300, 60] }', 4); check('1분 쉬어도 따라잡을 수 있다', min(r['place'] for r in R) < 9 and max(r['first'] for r in R) <= 60, show(R))
            A = await races('{ w: 60, hist: ' + H + ', set: { difficulty: 0 } }', 6); B = await races('{ w: 60, hist: ' + H + ', set: { difficulty: 2 } }', 6); check('「조금 약하게」는 앞쪽, 「조금 세게」는 뒤쪽', avg(A, 'place') < avg(B, 'place') - 2, (show(A), show(B)))
        check('오류 없음', not errs, errs[:3]); await b.close()
    print(f'\n{len(fails)} fail' + (': ' + ', '.join(fails) if fails else '')); raise SystemExit(1 if fails else 0)

asyncio.run(main([a for a in sys.argv[1:] if a in ('flat', 'hill', 'who')] or ['flat', 'hill', 'who']))
