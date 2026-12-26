# 3D 라이더 모델(src/04d-rider.js) 검사: tests/rider_demo.html 을 열어 여러 자세·시점으로 찍고(tests/shots/rider-*.jpg),
# 콘솔 오류·삼각형 수·update 1000번 시간·팔다리가 닿는지(자세를 두루 돌려 봄)를 본다.
# 사용법: python tests/rider_check.py [찍을 이름에 들어간 글자 ...]   (크롬 지정: 환경변수 CHROME)
import asyncio, os, sys, pathlib
from playwright.async_api import async_playwright
ROOT = pathlib.Path(__file__).resolve().parent.parent
SHOTS = ROOT / 'tests' / 'shots'; SHOTS.mkdir(exist_ok=True)
CHROME = os.environ.get('CHROME')
LAUNCH = dict(headless=True, args=['--no-sandbox', '--ignore-gpu-blocklist', '--enable-unsafe-swiftshader'], **({'executable_path': CHROME} if CHROME else {}))
URL = (ROOT / 'tests' / 'rider_demo.html').as_uri() + '?info=0'
ONLY = sys.argv[1:]
fails = []
def check(name, ok, detail=''):
    print(('PASS  ' if ok else 'FAIL  ') + name + (('   -> ' + str(detail)) if detail != '' else ''))
    if not ok: fails.append(name)

BASE = dict(view='behind', phase=35, stand=0, lean=0, effort=0.7, steer=0, lod=0, n=1, debug='')
SHOTLIST = [   # (이름, 바꿀 값, 잘라 낼 자리(없으면 전체))
    ('behind-0', dict(phase=0), None), ('behind-90', dict(phase=90), None), ('behind-180', dict(phase=180), None), ('behind-270', dict(phase=270), None),
    ('side-0', dict(view='side', phase=0), None), ('side-45', dict(view='side', phase=45), None), ('side-90', dict(view='side', phase=90), None), ('side-135', dict(view='side', phase=135), None),
    ('side-180', dict(view='side', phase=180), None), ('side-225', dict(view='side', phase=225), None), ('side-270', dict(view='side', phase=270), None), ('side-315', dict(view='side', phase=315), None),
    ('left-60', dict(view='left', phase=60), None),
    ('front34', dict(view='front34', phase=30), None), ('rear34', dict(view='rear34', phase=120), None), ('front', dict(view='front', phase=70), None),
    ('top', dict(view='top', phase=45), None), ('close', dict(view='close', phase=300), None), ('low', dict(view='low', phase=200), None),
    ('stand-behind-0', dict(stand=1, phase=0, effort=1.3), None), ('stand-behind-90', dict(stand=1, phase=90, effort=1.3), None), ('stand-behind-270', dict(stand=1, phase=270, effort=1.3), None),
    ('stand-side-90', dict(view='side', stand=1, phase=90, effort=1.3), None), ('stand-side-0', dict(view='side', stand=1, phase=0, effort=1.3), None), ('stand-front34', dict(view='front34', stand=1, phase=120, effort=1.3), None),
    ('lean-r', dict(lean=0.12, steer=0.06, phase=140), None), ('lean-l', dict(lean=-0.12, steer=-0.06, phase=320), None), ('lean-close', dict(view='close', lean=0.12, steer=0.1, phase=20), None),
    ('effort-hi-side', dict(view='side', effort=1.6, phase=20), None), ('effort-lo-side', dict(view='side', effort=0.2, phase=20), None),
    ('lod1-side', dict(view='side', lod=1, phase=45), None), ('lod1-behind', dict(lod=1, phase=120), None), ('lod1-rear34', dict(view='rear34', lod=1, phase=200), None),
    ('group3', dict(n=3, phase=50), None), ('group9-lod1', dict(n=9, lod=1, phase=50), None), ('group3-front34', dict(n=3, view='front34', phase=10), None),
    ('debug-back-side', dict(view='side', debug='back', phase=45), None), ('debug-back-rear34', dict(view='rear34', debug='back', phase=45), None), ('debug-back-front34', dict(view='front34', debug='back', phase=45), None),
]

async def shot(pg, name):      # 헤드리스 크롬이 가끔 한 번씩 캡처에 실패해서 다시 해 본다
    for k in range(4):
        try:
            await pg.wait_for_timeout(120 + 300 * k)
            await pg.screenshot(path=str(SHOTS / f'rider-{name}.jpg'), type='jpeg', quality=88); return
        except Exception as e:
            if k == 3: raise

async def main():
    async with async_playwright() as p:
        b = await p.chromium.launch(**LAUNCH)
        pg = await b.new_page(viewport={'width': 1280, 'height': 800}); errs = []
        pg.on('pageerror', lambda e: errs.append(str(e)))
        pg.on('console', lambda m: errs.append(m.text) if m.type == 'error' else None)
        # index.html 에서는 three.min.js 가 defer 라 이 파일이 먼저 읽힌다. THREE 없이 읽혀도 오류가 없어야 한다(make 할 때 처음 쓴다)
        await pg.goto('about:blank'); await pg.add_script_tag(content=(ROOT / 'src' / '04d-rider.js').read_text(encoding='utf-8'))
        check('THREE 없이 읽어도 오류 없음', await pg.evaluate("typeof THREE === 'undefined' && typeof T3Rider.make === 'function' && T3Rider.WHEEL_R > 0.3") and not errs, errs[:3])
        await pg.goto(URL); await pg.wait_for_timeout(500)
        check('모델 불러오기', await pg.evaluate("typeof T3Rider === 'object' && typeof T3Rider.make === 'function' && Math.abs(T3Rider.WHEEL_R - 0.34) < 0.02"))
        st = await pg.evaluate('stats()')
        print('삼각형 수  lod0 =', st['tris'][0], '  lod1 =', st['tris'][1])
        check('삼각형 수 (lod0 ≤ 7000, lod1 ≤ 1500)', st['tris'][0] <= 7000 and st['tris'][1] <= 1500, st['tris'])
        for name, o, clip in SHOTLIST:
            if ONLY and not any(s in name for s in ONLY): continue
            await pg.evaluate('o => setScene(o)', {**BASE, **o})
            await shot(pg, name)
        # 가까이서 크게 (모양 확인용): 화면을 키우지 않고 카메라만 당긴다
        for name, o in [('zoom-side', dict(view='side', phase=45)), ('zoom-rear34', dict(view='rear34', phase=120)), ('zoom-behind', dict(view='behind', phase=100)), ('zoom-front34', dict(view='front34', phase=30)),
                        ('zoom-stand-side', dict(view='side', stand=1, phase=60, effort=1.3)), ('zoom-lod1-side', dict(view='side', lod=1, phase=45))]:
            if ONLY and not any(s in name for s in ONLY): continue
            await pg.evaluate('o => { setScene(o); cam.fov = o.view === "behind" ? 16 : 30; cam.updateProjectionMatrix(); const v = VIEWS[o.view]; cam.lookAt(0, 0.84, o.view === "behind" ? -0.3 : 0); renderer.render(scene, cam); cam.fov = 50; }', {**BASE, **o})
            await shot(pg, name)
        await pg.evaluate('o => setScene(o)', BASE)
        sw = await pg.evaluate('sweep()')
        print('자세 훑기', sw)
        check('행렬에 NaN 없음', sw['nan'] == 0, sw['nan'])
        check('다리가 다 펴지지 않음 (≤ 0.99)', max(sw['max'][:2]) <= 0.99, sw['max'][:2])
        check('손이 핸들에 닿음 (≤ 0.999)', max(sw['max'][2:]) <= 0.999, sw['max'][2:])
        ms = [await pg.evaluate('bench(0)') for _ in range(3)], [await pg.evaluate('bench(1)') for _ in range(3)]
        print('update 1000번(ms)  lod0 =', ms[0], '  lod1 =', ms[1])
        check('update 1000번 < 20 ms', min(ms[0]) < 20, ms[0])
        # 여러 명 만들었다 지워도 오류 없이 다시 그려지는지
        ok = await pg.evaluate("(() => { for (let k = 0; k < 3; k++) { setScene({ n: 9, lod: k % 2 }); setScene({ n: 1, lod: 0 }); } const r = riders[0]; r.setOpacity(0.4); frame(); r.setOpacity(1); r.setColors({ jersey: '#00aa88', ghost: null }); frame(); return renderer.info.render.calls > 10; })()")
        check('만들기·지우기·색 바꾸기·반투명', ok)
        check('콘솔 오류 없음', not errs, errs[:5])
        await b.close()
    print('\n실패 %d개' % len(fails) if fails else '\n모두 통과')
    sys.exit(1 if fails else 0)
asyncio.run(main())
