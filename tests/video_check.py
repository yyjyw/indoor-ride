# 실사 영상 화면(08-video.js): 폰 조건의 크롬에서 영상이 내 속도에 맞춰 흐르는지, 멈추면 서는지, 다음 영상으로 이어지는지, 못 받으면 3D 로 달리는지
# python tests/video_check.py [files|ride|fall|all]
import asyncio, functools, http.server, os, pathlib, re, sys, threading
from playwright.async_api import async_playwright
ROOT = pathlib.Path(__file__).resolve().parent.parent; what = sys.argv[1] if len(sys.argv) > 1 else 'all'; bad = []; n = 0
UA = 'Mozilla/5.0 (Linux; Android 13; SM-S911N) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/129.0.0.0 Mobile Safari/537.36'


class H(http.server.SimpleHTTPRequestHandler):      # 나눠 받기(Range)를 하는 서버: 깃허브 페이지와 같은 방식
    def log_message(self, *a): pass

    def do_GET(self):
        p = self.translate_path(self.path); r = self.headers.get('Range')
        try:
            if not (r and os.path.isfile(p)): return super().do_GET()
            size = os.path.getsize(p); a, b = re.match(r'bytes=(\d+)-(\d*)', r).groups(); a = int(a); b = min(int(b) if b else size - 1, size - 1)
            self.send_response(206); self.send_header('Content-Type', self.guess_type(p)); self.send_header('Accept-Ranges', 'bytes'); self.send_header('Content-Range', f'bytes {a}-{b}/{size}'); self.send_header('Content-Length', str(b - a + 1)); self.end_headers(); k = b - a + 1
            with open(p, 'rb') as f:
                f.seek(a)
                while k > 0: d = f.read(min(k, 1 << 18)); self.wfile.write(d); k -= len(d)
        except OSError: pass


def check(name, ok, info=''):
    global n; n += 1; print(('  OK   ' if ok else '  FAIL ') + name + ('' if ok else f'  {info}'), flush=True)
    if not ok: bad.append(name)


ST = "(() => { const v = Vid.el[Vid.cur]; return { vid: R.vid, k: v.dataset.k, t: v.currentTime, rate: v.playbackRate, off: v.paused, rs: v.readyState, d: Game.ride.dist, v: Game.ride.v }; })()"


async def main():
    srv = http.server.ThreadingHTTPServer(('127.0.0.1', 0), functools.partial(H, directory=str(ROOT))); threading.Thread(target=srv.serve_forever, daemon=True).start(); url = f'http://127.0.0.1:{srv.server_address[1]}/index.html'
    async with async_playwright() as p:
        b = await p.chromium.launch(executable_path=os.environ.get('CHROME') or None, args=['--ignore-gpu-blocklist', '--use-angle=d3d11', '--enable-gpu']); errs = []

        async def page(phone=True, block=False, js='0'):
            c = await b.new_context(service_workers='block', **(dict(viewport={'width': 800, 'height': 360}, has_touch=True, is_mobile=True, device_scale_factor=2, user_agent=UA) if phone else dict(viewport={'width': 1000, 'height': 640})))
            if block: await c.route('**/video/*', lambda r: r.abort())
            pg = await c.new_page(); pg.on('pageerror', lambda e: errs.append(str(e)[:200])); await pg.goto(url); await pg.wait_for_timeout(500)
            await pg.evaluate("Sensors.useSim(true); Sensors.simAuto = false; Sensors.simTarget = 120; Object.assign(Store.d.settings, { sound: false, quest: false, fs: false, mode: 'free', route: 'river' }); " + js + "; UI.renderHome(); 0"); return c, pg

        async def go(pg): await pg.click('#btnStart'); await pg.wait_for_function('!!Game.ride && !UI.prep && !Game.warm', timeout=60000)

        async def files():
            c, pg = await page()
            r = await pg.evaluate("""async () => { const out = []; for (const k in VID.clips) { const x = VID.clips[k], v = document.createElement('video'); v.preload = 'metadata'; v.src = 'video/' + x.f; const ok = await new Promise(f => { v.onloadedmetadata = () => f(1); v.onerror = () => f(0); setTimeout(() => f(0), 9000); }); if (!ok || Math.abs(v.duration - x.s) > 1.5 || v.videoWidth < 1280) out.push([k, ok, v.duration, x.s, v.videoWidth]); v.removeAttribute('src'); v.load(); } return out; }""")
            check('영상이 모두 있고 길이가 표와 같다', not r, r)
            r = await pg.evaluate("ROUTE_DEFS.filter(d => !(VID.list[d.id] || []).length || VID.list[d.id].some(k => !VID.clips[k])).map(d => d.id)"); check('코스마다 틀 영상이 있다', not r, r)
            big = [f.name for f in (ROOT / 'video').glob('*.mp4') if f.stat().st_size > 95e6]; check('파일 하나가 95 MB 아래(깃허브의 한도는 100 MB)', not big, big)
            t = (ROOT / 'README.md').read_text(encoding='utf-8'); r = await pg.evaluate("Object.values(VID.clips).map(c => c.by.split(' (')[0])"); check('찍은 사람이 README 에 모두 적혀 있다', all(x in t for x in r), r); await c.close()

        async def ride():
            c, pg = await page(); check('폰은 실사 영상이 기본', await pg.evaluate("Vid.want() && document.querySelector('[data-view=video]').classList.contains('on')"))
            await go(pg); a = await pg.evaluate(ST); check('영상 화면으로 출발한다', a['vid'] and a['rs'] > 1, a)
            await pg.evaluate('Game.ride.v = 6; 0'); await pg.wait_for_timeout(1500); a = await pg.evaluate(ST); await pg.wait_for_timeout(5000); z = await pg.evaluate(ST); km = await pg.evaluate(f"VID.clips['{a['k']}'].kmh"); m = (z['t'] - a['t']) * km / 3.6; d = z['d'] - a['d']
            check('영상이 달린 거리만큼 흐른다', a['k'] == z['k'] and abs(m / d - 1) < 0.1, [round(m, 1), round(d, 1), a, z])
            check('계기판이 영상 위에 보인다', await pg.evaluate("getComputedStyle(document.getElementById('vid')).isolation === 'isolate' && !!(document.getElementById('vid').compareDocumentPosition(document.getElementById('hud')) & 4)"))
            await pg.evaluate('window.__pw = Sensors.power; Sensors.power = () => 0; Game.ride.v = 0; 0'); await pg.wait_for_timeout(600); a = await pg.evaluate(ST); await pg.wait_for_timeout(900); z = await pg.evaluate(ST); check('멈추면 영상도 선다', z['off'] and a['t'] == z['t'], [a, z])
            await pg.evaluate('Sensors.power = __pw; Game.ride.v = 7; 0'); k = z['k']
            await pg.evaluate("""async () => { const v = Vid.el[Vid.cur]; v.currentTime = v.duration - 8; await new Promise(f => v.addEventListener('seeked', f, { once: true })); await new Promise(f => setTimeout(f, 400)); window.__see = []; const f = () => { const a = Vid.el[Vid.cur], o = Vid.el[1 - Vid.cur]; __see.push([a.dataset.k, +getComputedStyle(a).opacity, a.readyState, +getComputedStyle(o).opacity]); requestAnimationFrame(f); }; f(); }""")
            await pg.wait_for_function(f"Vid.el[Vid.cur].dataset.k !== '{k}'", timeout=25000); await pg.wait_for_timeout(1500); s = await pg.evaluate('__see'); z = await pg.evaluate(ST)
            check('다음 영상으로 까만 화면 없이 넘어간다', all(x[1] == 1 and x[2] > 1 for x in s) and any(0 < x[3] < 1 for x in s) and not z['off'] and z['t'] > 0.5, [z, [x for x in s if x[1] < 1 or x[2] < 2][:4]])
            r = await pg.evaluate("(() => { const L = Vid.q.map(k => VID.clips[k].s * VID.clips[k].kmh / 3.6); return L[0]; })()"); await pg.evaluate(f"Game.ride.dist = {r + 100}; R.setRoute(Game.ride.rt); 0"); await pg.wait_for_timeout(1200); z = await pg.evaluate(ST); check('이어 탈 때는 달린 거리만큼 앞에서 시작한다', z['k'] == await pg.evaluate('Vid.q[1]') and z['t'] > 10, z)
            await pg.evaluate("$('btnGfx').click(); 0"); await pg.wait_for_function('R.t3 && !R.vid', timeout=60000); await pg.wait_for_timeout(500); check('달리다가 3D 로 바꿀 수 있다', await pg.evaluate("Vid.el.every(v => v.paused) && document.getElementById('vid').classList.contains('hidden') && Store.d.settings.view === '3d'")); await c.close()

        async def fall():
            c, pg = await page(phone=False); check('PC 는 3D 가 기본이고 영상을 고를 수 있다', await pg.evaluate("!Vid.want()") and await pg.is_visible('#viewRow')); await pg.click('[data-view=video]'); check('고르면 저장된다', await pg.evaluate("Vid.want() && JSON.parse(localStorage.getItem('indoorRide.v1')).settings.view === 'video'")); await c.close()
            c, pg = await page(block=True); await go(pg); check('영상을 못 받으면 3D 로 달린다', await pg.evaluate('!R.vid && (R.t3 || R.g3)')); await c.close()

        L = {'files': files, 'ride': ride, 'fall': fall}
        for k, f in L.items():
            if what in (k, 'all'): await f()
        check('오류 없음', not errs, errs[:3]); await b.close()
    print(f'{n - len(bad)}/{n} 통과'); sys.exit(1 if bad else 0)

asyncio.run(main())
