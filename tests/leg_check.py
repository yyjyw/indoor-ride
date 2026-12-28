# 왼발 비율: 배율 계산, 재기(고정 로라와 두 발의 힘을 흉내 낸 가짜 페달), 저장한 뒤 파워·최고 파워·FTP 안내, 화면 크기
# 실제 기기 검증이 아니다: 로라는 「전체 파워 = K × 회전수^n」, 사람은 「왼발 비율 s」 로 흉내 낸다. 시간은 시계를 바꿔 끼워 빨리 돌린다.
# 사용법: python tests/leg_check.py   (크롬 지정: 환경변수 CHROME)
import asyncio, functools, http.server, threading
from playwright.async_api import async_playwright
from ble_mock import FAKE, LAUNCH, ROOT, pkt

fails = []
def check(name, ok, detail=''):
    print(('PASS  ' if ok else 'FAIL  ') + name + (('   → ' + str(detail)) if detail != '' else ''))
    if not ok: fails.append(name)

# 가짜 시계와 가짜 라이더. run(o): 재기를 처음부터 끝까지 돌린다. o = { s: 왼발 비율, dbl: 페달이 두 배로 보내는지, n: 로라의 지수, c: 단계별 회전수, stay: 2단계에서 오른발을 안 뺌, warm: 재는 동안 로라가 가벼워지는 비율, k: 로라 세기 }
RIDER = r'''
(() => {
  const real = Date.now.bind(Date); let off = 0; Date.now = () => real() + off; window.__skip = ms => { off += ms; };
  let revs = 100, t1024 = 0, phase = 0;
  window.__pedal = (watts, rpm, ms) => {      // ms 동안 rpm 으로 돌린 패킷 하나
    phase += rpm / 60 * ms / 1000; const n = Math.floor(phase); phase -= n; revs = (revs + n) & 0xFFFF; if (n) t1024 = (t1024 + Math.round(n / rpm * 60 * 1024)) & 0xFFFF;
    const b = new DataView(new ArrayBuffer(8)); b.setUint16(0, 0x20, true); b.setInt16(2, Math.round(watts), true); b.setUint16(4, revs, true); b.setUint16(6, t1024, true); __ble.power.push([...new Uint8Array(b.buffer)]);
  };
  window.__run = o => {
    let T = 0, seen = []; const K = (o.k || 55) / Math.pow(60, o.n || 2), rnd = (() => { let a = 7; return () => { a = (a * 16807) % 2147483647; return a / 2147483647 - 0.5; }; })();
    while (Leg.s && Leg.s.i >= 0 && T < 400) {
      const i = Leg.s.i, c = (o.c ? o.c[i] : 60) + 1.5 * Math.sin(T * 0.7), P = K * Math.pow(c, o.n || 2) * (1 - (o.warm || 0) * T / 90) * (1 + 0.08 * rnd());
      const left = i === 1 && !o.stay && !(Leg.s.lead > 8) ? P : P * o.s;
      __skip(250); __pedal(left * (o.dbl === false ? 1 : 2), c, 250); Leg.tick(); T += 0.25; const h = document.getElementById('legHint'); if (h && seen[seen.length - 1] !== h.textContent.replace(/\d+초/, 'N초')) seen.push(h.textContent.replace(/\d+초/, 'N초'));
      if (o.until && o.until(T)) break;
    }
    return { T, seen, out: Leg.out, html: document.getElementById('leg').innerText };
  };
})();
'''

async def main():
    class Quiet(http.server.SimpleHTTPRequestHandler):
        def log_message(self, *a): pass
    handler = functools.partial(Quiet, directory=str(ROOT))
    http.server.ThreadingHTTPServer.request_queue_size = 64      # 기본 5 로는 PC 가 바쁠 때 연결이 거절된다
    srv = http.server.ThreadingHTTPServer(('127.0.0.1', 0), handler); threading.Thread(target=srv.serve_forever, daemon=True).start()
    url = f'http://127.0.0.1:{srv.server_address[1]}/index.html'
    async with async_playwright() as p:
        b = await p.chromium.launch(**LAUNCH); errs = []
        pg = await b.new_page(viewport={'width': 1280, 'height': 800}); ev = pg.evaluate
        pg.on('pageerror', lambda e: errs.append(str(e))); pg.on('console', lambda m: errs.append('console:' + m.text) if m.type == 'error' and '404' not in m.text else None)
        await pg.add_init_script(FAKE); await pg.goto(url); await pg.wait_for_timeout(300); await ev("Store.d.settings.sound = false; 0"); await ev(RIDER)

        # 1) 배율: 왼발 비율 50% 는 예전의 ×1 / ×2 와 같고, 다르면 전체 = 왼발 ÷ 비율
        k = await ev("[[false,50],[true,50],[false,62],[true,62],[false,40]].map(([d,l]) => { Store.d.settings.double = d; Store.d.settings.legL = l; return Sensors.k(); })"); await ev("Store.d.settings.double = false; Store.d.settings.legL = 50; 0")
        check('배율: 50% 는 ×1·×2 그대로, 62% 는 왼발 ÷ 0.62', abs(k[0] - 1) < 1e-9 and abs(k[1] - 2) < 1e-9 and abs(k[2] - 0.5 / 0.62) < 1e-9 and abs(k[3] - 1 / 0.62) < 1e-9 and abs(k[4] - 1.25) < 1e-9, k)

        # 2) 연결 전에는 재기가 열리지 않는다
        await pg.click('#btnLeg'); check('연결 전: 재기를 열지 않고 알려 준다', await pg.is_hidden('#leg') and '연결' in await pg.inner_text('#legInfo'), await pg.inner_text('#legInfo'))
        await pg.click('#btnPower'); await pg.wait_for_function('Sensors.pConn')
        await pg.click('#btnLeg'); t = await pg.inner_text('#leg'); check('재기 안내: 고정 로라에서만, 평로라·통증 주의', await pg.is_visible('#leg') and '고정하는 로라에서만' in t and '평로라' in t and '아프면' in t)
        check('오늘 영점을 안 맞췄으면 먼저 하라고 하고, 맞췄으면 안 한다', '영점 조정' in t and await ev("(() => { const S = Store.d.settings, z = S.zeroAt; S.zeroAt = Date.now(); Leg.open(); const r = !document.getElementById('leg').innerText.includes('영점'); S.zeroAt = z; Leg.open(); return r; })()"))

        # 3) 재기: 로라 특성·비율·페달 설정을 바꿔 가며 실제 비율이 나오는지
        async def run(o): await ev("Leg.begin(); 0"); return await ev(f"__run({o})")
        r = await run("{ s: 0.62, n: 2 }"); a = r['out']; check('왼발 62%: ±3%p 안', abs(a['pct'] - 62) <= 3 and not a['bad'], (a, round(r['T'])))
        check('안내 순서: 이대로 → 그대로 → 준비 → …, 3분 안에 끝난다', r['T'] < 180 and any('그대로' in x for x in r['seen']) and any('준비하세요' in x for x in r['seen']), (r['seen'][:6], round(r['T'])))
        check('결과 화면: 비율과 배수, 저장 단추', f"왼발 {a['pct']}%" in r['html'] and '배로 계산' in r['html'] and await pg.is_visible('[data-leg="save"]'), r['html'].replace('\n', ' | ')[:160])
        check('전체 파워 어림: 로라에 든 55 W ±10%', abs(a['total'] - 55) <= 5.5, a['total'])
        for name, o, s in [('왼발 38%, 페달이 왼발 값만 보냄', "{ s: 0.38, dbl: false, n: 1.3 }", 38), ('왼발 30%, 바람 저항 로라(3제곱), 회전수가 2 rpm 어긋남', "{ s: 0.30, n: 3, c: [60, 62, 61] }", 30), ('왼발 75%, 재는 동안 로라가 8% 가벼워짐', "{ s: 0.75, n: 1.7, warm: 0.08 }", 75)]:
            if 'dbl: false' in o: await ev("Store.d.settings.double = true; 0")
            r = await run(o); a = r['out']; await ev("Store.d.settings.double = false; 0"); check(f'{name}: 오차 안', abs(a['pct'] - s) <= max(4, a['err']) and not a['bad'], a)
        check('페달이 왼발 값만 보내도 전체 파워 어림은 같다', True if (a := (await ev("Leg.calc([{p:20,c:60},{p:55,c:60},{p:20,c:60}], true)")))['total'] == 55 and (await ev("Leg.calc([{p:40,c:60},{p:110,c:60},{p:40,c:60}], false)"))['total'] == 55 else False, a)

        # 4) 잘못 잰 경우
        r = await run("{ s: 0.6, stay: true }"); check('오른발을 안 뺐으면 저장하지 못하게 한다', bool(r['out']['bad']) and await pg.locator('[data-leg="save"]').count() == 0, r['out']['bad'][:40])
        r = await run("{ s: 0.6, k: 8 }"); check('너무 약하면 기어를 무겁게 하라고 한다', '무겁게' in r['out']['bad'], r['out']['bad'][:40])
        await ev("Leg.begin(); 0"); r = await ev("__run({ s: 0.6, c: [48, 48, 48], until: t => t > 20 })"); check('회전수가 낮으면 「조금 빠르게」, 시간은 안 간다', '빠르게' in r['seen'][-1] and await ev("Leg.s.el === 0 && Leg.s.i === 0"), r['seen'])
        r = await ev("__run({ s: 0.6, until: t => t > 15 })"); e0 = await ev("Leg.s.el"); await ev("__ble.drop(); __skip(4000); Leg.tick(); 0"); h = await pg.inner_text('#legHint'); check('재는 중에 끊기면 멈추고 알린다', '끊겼' in h or '안 들어와' in h, h)
        await pg.wait_for_function('Sensors.pConn', timeout=9000); check('끊긴 동안 재는 시간이 안 늘고, 다시 이어진다', e0 > 5 and await ev("Leg.s.el") == e0, e0); await pg.click('[data-leg="close"]'); check('그만두기: 화면이 닫히고 비율은 그대로', await pg.is_hidden('#leg') and await ev("Store.d.settings.legL") == 50)

        # 5) 저장: 파워·최고 파워·FTP 안내
        await ev("Store.d.best[300] = 100; Store.d.best[1200] = 90; UI.setFtp(120); 0"); await pg.click('#btnLeg'); r = await run("{ s: 0.62, n: 2 }"); pct = r['out']['pct']; await pg.click('[data-leg="save"]')
        got = await ev("({ l: Store.d.settings.legL, b: Store.d.best[300], v: document.getElementById('inLeg').value, saved: JSON.parse(localStorage.getItem(Store.key)).settings.legL })"); check('저장: 설정·입력칸·저장소에 들어가고 최고 파워도 새 배율로', got['l'] == pct == int(got['v']) == got['saved'] and got['b'] == round(100 * 50 / pct), (pct, got))
        await ev("__pedal(124, 60, 1000); __pedal(124, 60, 1000); 0"); w = await ev("Sensors.power()"); await ev("UI.renderLive()"); live = (await pg.inner_text('#sensorLive')).replace('\n', ' | '); check('왼발×2 로 124 W 가 오면 전체는 124×50÷비율', abs(w - 124 * 50 / pct) < 0.01 and '124 W' in live and str(round(w)) in live and f'{pct}%' in live, (round(w, 1), live))
        want = round(120 * 50 / pct); check('FTP 를 바꿀지 물어본다', await pg.is_visible('#ftpFix') and f'{want} W' in await pg.inner_text('#ftpFix'), await pg.inner_text('#ftpFix')); await pg.click('#btnFtpFix'); check('누르면 FTP 가 바뀌고 안내가 사라진다', await ev("Store.d.settings.ftp") == want and await pg.is_hidden('#ftpFix'), want)
        await pg.fill('#inLeg', '50'); await pg.keyboard.press('Tab'); check('숫자로 직접 50% 로 되돌리면 최고 파워도 되돌아온다', await ev("Store.d.settings.legL === 50 && Math.abs(Store.d.best[300] - 100) <= 1 && Sensors.k() === 1"), await ev("Store.d.best[300]"))
        await pg.fill('#inLeg', '3'); await pg.keyboard.press('Tab'); check('터무니없는 값은 10~90% 로 막는다', await ev("Store.d.settings.legL") == 10); await ev("UI.setMeter({ legL: 50 }); 0")

        # 6) 화면 크기: 안내·재는 중·결과에서 단추가 화면 안에 있다
        for w_, h_ in [(1280, 800), (800, 1280), (780, 360), (390, 800)]:
            await pg.set_viewport_size({'width': w_, 'height': h_}); await pg.evaluate("Leg.open()"); await pg.wait_for_timeout(120); await pg.screenshot(path=str(ROOT / 'tests' / 'shots' / f'leg-a-{w_}.png'))
            over = await ev("(() => { const e = document.getElementById('leg'); return e.scrollWidth - e.clientWidth; })()")
            await ev("Leg.begin(); __run({ s: 0.6, until: t => t > 12 }); 0"); await pg.wait_for_timeout(80); await pg.screenshot(path=str(ROOT / 'tests' / 'shots' / f'leg-b-{w_}.png'))
            box = await ev("[...document.querySelectorAll('#leg [data-leg]:not(.hidden), #legCad, #legHint')].map(e => e.getBoundingClientRect()).every(r => r.top >= 0 && r.left >= 0 && r.right <= innerWidth && r.bottom <= innerHeight)")
            await ev("__run({ s: 0.6 }); 0"); await pg.wait_for_timeout(80); await pg.screenshot(path=str(ROOT / 'tests' / 'shots' / f'leg-c-{w_}.png')); await ev("Leg.close(); 0")
            check(f'{w_}×{h_}: 옆으로 안 넘치고, 재는 화면은 스크롤 없이 다 보인다', over <= 0 and box, (over, box))
        check('콘솔 오류 없음', not errs, errs[:3]); await b.close()
    print(f'\n{len(fails)} fail' + (': ' + ', '.join(fails) if fails else '')); raise SystemExit(1 if fails else 0)

asyncio.run(main())
