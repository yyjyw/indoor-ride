# 사진 자료(assets/) 받기 검사: 태블릿용 작은 그림, 미리 받기, 한 번만 받기, 인터넷을 끊고 달리기, 바뀐 그림만 다시 받기, 몇 개를 못 받았을 때도 멈추지 않고 달리는지
# 사용법: python tests/photo_check.py [cache | offline | miss1 | miss2]   (묶음을 안 주면 차례로 모두. 크롬 지정: 환경변수 CHROME)
import asyncio, hashlib, http.server, json, mimetypes, os, pathlib, re, sys, threading, time
from playwright.async_api import async_playwright
ROOT = pathlib.Path(__file__).resolve().parent.parent; CHROME = os.environ.get('CHROME'); fails = []
ARGS = ['--no-sandbox', '--ignore-gpu-blocklist', '--use-angle=d3d11', '--enable-gpu']
def check(name, ok, detail=''):
    print(('PASS  ' if ok else 'FAIL  ') + name + (('   → ' + str(detail)) if detail != '' else ''), flush=True)
    if not ok: fails.append(name)
mimetypes.add_type('text/javascript', '.js'); mimetypes.add_type('image/webp', '.webp')

class Hub:      # 깃허브 페이지처럼 10분 저장을 허락하는 서버. log = 받아 간 자료, miss = 없는 척할 파일, over = 내용을 바꾼 파일, slow = 한 개에 걸리는 시간(초), shaky = 처음 두 번은 503 으로 답할 파일
    def __init__(s):
        s.log, s.miss, s.over, s.slow, s.shaky, s.seen = [], set(), {}, 0, '', {}; o = s
        class H(http.server.BaseHTTPRequestHandler):
            protocol_version = 'HTTP/1.1'
            def do_GET(h):
                n = h.path.split('?')[0].lstrip('/') or 'index.html'; a = n.startswith('assets/')
                if a: o.log.append(h.path[8:]); time.sleep(o.slow)
                f = ROOT / n; b = b'' if a and any(re.fullmatch(m, n[7:]) for m in o.miss) else o.over.get(n) or (f.read_bytes() if f.is_file() else b'')
                if a and o.shaky and re.fullmatch(o.shaky, n[7:]) and o.seen.setdefault(n, 0) < 2: o.seen[n] += 1; h.send_response(503); h.send_header('Content-Length', '0'); h.end_headers(); return
                try:
                    h.send_response(200 if b else 404); h.send_header('Cache-Control', 'max-age=600'); h.send_header('Content-Type', mimetypes.guess_type(n)[0] or 'application/octet-stream'); h.send_header('Content-Length', str(len(b))); h.end_headers(); h.wfile.write(b)
                except OSError: pass
            def log_message(h, *a): pass
        s.srv = http.server.ThreadingHTTPServer(('127.0.0.1', 0), H); s.srv.daemon_threads = True; threading.Thread(target=s.srv.serve_forever, daemon=True).start(); s.url = f'http://127.0.0.1:{s.srv.server_address[1]}/'

async def opened(b, h, tab=True, route='river', wait=True):
    c = await b.new_context(viewport={'width': 1000, 'height': 640}, **({'has_touch': True, 'is_mobile': True, 'user_agent': 'Mozilla/5.0 (Linux; Android 13; SM-X200) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/129.0.0.0 Safari/537.36'} if tab else {})); pg = await page(c, h, route)
    if wait: await pg.evaluate("navigator.serviceWorker.ready.then(() => 1)"); await pg.wait_for_function('!!navigator.serviceWorker.controller', timeout=30000)
    return c, pg
async def page(c, h, route='river'):
    pg = await c.new_page(); pg.er = []; pg.on('pageerror', lambda e: pg.er.append(str(e)[:300])); pg.on('console', lambda m: pg.er.append(m.text[:300]) if m.type == 'error' and 'Failed to load resource' not in m.text else None)
    await pg.goto(h.url); await pg.wait_for_load_state('load'); await pg.evaluate(f"R.lock3d = true; Sensors.useSim(true); Sensors.simAuto = true; Object.assign(Store.d.settings, {{ sound: false, quest: false, gfx: '3d', view: '3d', fs: false, mode: 'race', route: '{route}' }}); UI.renderHome(); 0"); return pg
async def ride(pg, ms=1200):      # 출발하고 조금 달린다 → 사진 화면인지, 그린 도형, 오류
    await pg.click('#btnStart'); await pg.wait_for_function('!!Game.ride && !UI.prep && !Game.warm', timeout=100000); n = await pg.evaluate('Game.drawn'); await pg.wait_for_function(f'Game.drawn > {n + 20}', timeout=60000); await pg.wait_for_timeout(ms)
    return await pg.evaluate("({ t3: !!R.t3, photo: !!T3.photo, tris: T3.tris, bad: [...new Set(T3Photo.list(Game.ride.rt.def))].filter(n => !T3Photo.has(n)) })")
names = lambda L: [re.sub(r'\?.*', '', x) for x in L]

async def cache(b):
    h = Hub(); c, pg = await opened(b, h); need = await pg.evaluate("[...new Set(T3Photo.list(ROUTES.river.def))].map(n => T3Photo.path(n))"); small = [n for n in need if n.startswith('s/')]
    check('태블릿은 작게 만든 그림을 받음(하늘·라이더는 그대로)', len(small) > 20 and all((ROOT / 'assets' / n).is_file() for n in need) and not any(re.match(r's/(sky|people/rider)', n) for n in need), f'{len(small)}/{len(need)}개, {sum((ROOT / "assets" / n).stat().st_size for n in need) / 1e6:.1f} MB')
    t = time.time()
    while time.time() - t < 60 and len(set(names(h.log))) < len(need): await pg.wait_for_timeout(300)
    check('홈 화면에 머무는 동안 고른 코스의 그림을 미리 받음', set(names(h.log)) == set(need) and await pg.evaluate("T3Photo.M.size === 0"), f'{len(set(names(h.log)))}/{len(need)}개'); await pg.wait_for_timeout(1500)
    n0 = len(h.log); r = await ride(pg); check('출발하면 받아 둔 것을 쓰고 서버에 다시 묻지 않음, 사진 화면', r['photo'] and r['t3'] and not r['bad'] and len(h.log) == n0 and not pg.er, (r, len(h.log) - n0, pg.er[:2]))
    await pg.close(); pg = await page(c, h); r = await ride(pg); check('앱을 다시 열어도 그림을 다시 받지 않음', r['photo'] and len(h.log) == n0, len(h.log) - n0)
    await pg.close(); a = (ROOT / 'index.html').read_text(encoding='utf-8'); f = 's/ground/meadow.webp'; new = (ROOT / 'assets' / f).read_bytes() + b'\0\0'; v0 = hashlib.sha1((ROOT / 'assets' / f).read_bytes()).hexdigest()[:6]; v1 = hashlib.sha1(new).hexdigest()[:6]; assert a.count(f'"{f}":"{v0}"') == 1
    h.over['index.html'] = a.replace(f'"{f}":"{v0}"', f'"{f}":"{v1}"').encode('utf-8'); pg = await page(c, h); r = await ride(pg); kept = "caches.open('indoor-ride-assets').then(c => c.keys()).then(k => k.map(q => q.url).filter(u => u.includes('s/ground/meadow')))"; k = await pg.evaluate(kept)
    check('올리는 도중이라 새 주소에 옛 그림이 오면 쓰기만 하고 담아 두지 않음', r['photo'] and not any(v1 in x for x in k), k); await pg.close(); h.over['assets/' + f] = new; n1 = len(h.log); pg = await page(c, h); r = await ride(pg); await pg.wait_for_timeout(500); k = await pg.evaluate(kept)
    check('그림 하나가 바뀌면 그것만 다시 받고 옛것은 지움', r['photo'] and set(names(h.log[n1:])) == {f} and len(k) == 1 and k[0].endswith(v1), (h.log[n1:], k)); await c.close()

async def offline(b):
    h = Hub(); c, pg = await opened(b, h, route='crit'); r = await ride(pg); check('처음 한 번 달림', r['photo'], r); await pg.wait_for_timeout(1500); await c.set_offline(True); await pg.close()
    pg = await page(c, h, 'crit'); r = await ride(pg); check('인터넷을 끊고 다시 열어 달려도 사진 화면', r['photo'] and not r['bad'] and not pg.er, (r, pg.er[:2])); await pg.close()
    pg = await page(c, h, 'jeju'); t = time.time(); r = await ride(pg); check('인터넷 없이 안 받아 둔 코스를 고르면 코드로 그린 풍경으로 바로 달림', r['t3'] and not r['photo'] and not pg.er and time.time() - t < 25, (round(time.time() - t, 1), pg.er[:2])); await c.close()
    h = Hub(); h.shaky = r'(s/)?(trees/pa.*|people/rider\.bin)'; c, pg = await opened(b, h, route='jeju', wait=False); await pg.evaluate('clearTimeout(UI.wmT)'); r = await ride(pg); check('와이파이가 잠깐 끊겨 두 번 실패한 그림은 다시 청해서 받음', r['photo'] and len(h.seen) >= 4 and not pg.er, (r['photo'], h.seen, pg.er[:2])); await c.close()
    h = Hub(); h.slow = 0.6; c, pg = await opened(b, h, route='alpine', wait=False); await pg.evaluate('clearTimeout(UI.wmT)'); await pg.click('#btnStart'); S = set(); t = time.time()      # 느린 인터넷: 받는 동안 얼마나 됐는지 보인다
    while time.time() - t < 60 and not await pg.evaluate('!!Game.ride && !UI.prep'): S.add(await pg.inner_text('#prepMsg')); await pg.wait_for_timeout(150)
    P = [int(m[1]) for s in S if (m := re.search(r'(\d+)%', s))]; check('느린 인터넷에서는 덮개에 받은 만큼을 %로 보여 줌', len(P) >= 4 and max(P) > min(P), sorted(P)[:12]); await c.close()

async def miss(b, L):      # 자료 몇 개를 못 받아도(404) 멈추지 않고, 오류 없이, 그 부분만 예전 그림으로 달린다
    for nm, rx, route, photo in L:
        h = Hub(); h.miss = {rx}; c, pg = await opened(b, h, route=route, wait=False); r = await ride(pg, 700); check(f'{nm}을(를) 못 받아도 달림', r['t3'] and r['bad'] and r['tris'] > 30000 and not pg.er and (photo is None or r['photo'] == photo), (route, '사진' if r['photo'] else '코드 그림', len(r['bad']), pg.er[:2])); await c.close()
M1 = [('하늘 사진', r'sky/.*', 'river', None), ('라이더 모형', r'people/rider\.bin', 'river', None), ('구경꾼 모형', r'people/crowd\.bin', 'river', None), ('차 자료', r'(s/)?goods/cars.*', 'river', True), ('풀 그림', r'(s/)?plants/.*', 'jeju', None), ('나무 하나', r'(s/)?trees/paf\.webp', 'jeju', None)]
M2 = [('바위', r'(s/)?rocks/.*', 'jeju', None), ('먼 산 그림', r'(s/)?range/.*', 'alpine', None), ('건물 겉면', r'(s/)?surf/.*', 'crit', None), ('방 그림', r'(s/)?city/rooms.*', 'crit', None), ('땅 그림', r'(s/)?ground/meadow.*', 'hills', None), ('숲 그림', r'(s/)?trees/grove.*', 'bugak', None)]

async def main():
    w = sys.argv[1:] or ['cache', 'offline', 'miss1', 'miss2']
    async with async_playwright() as p:
        b = await p.chromium.launch(args=ARGS, **({'executable_path': CHROME} if CHROME else {}))
        if 'cache' in w: await cache(b)
        if 'offline' in w: await offline(b)
        if 'miss1' in w: await miss(b, M1)
        if 'miss2' in w: await miss(b, M2)
        await b.close()
    print('실패 ' + str(len(fails)) + '개' if fails else '모두 통과'); sys.exit(1 if fails else 0)
if __name__ == "__main__":
    asyncio.run(main())
