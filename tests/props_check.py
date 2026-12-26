# 길가 사물 3D 모델(src/04e-props.js) 검사: tests/props_demo.html 을 열어 줄 세운 화면과 테마별 길가 화면을 찍고,
# 콘솔 오류가 없는지 보고, 종류·변형·LOD 별 삼각형 수를 찍는다.
# 사용법: python tests/props_check.py [찍을 것 이름 일부 ...]   (예: python tests/props_check.py road-night lineup-bld)
import os, sys, pathlib
from playwright.sync_api import sync_playwright

ROOT = pathlib.Path(__file__).resolve().parent
SHOTS = ROOT / 'shots'; SHOTS.mkdir(exist_ok=True)
URL = (ROOT / 'props_demo.html').as_uri()
VIEWS = [('lineup-' + p, f'?mode=lineup&page={p}&bare=1') for p in ['trees1', 'trees2', 'small', 'rails', 'big', 'bld', 'arch']]
VIEWS += [('lineup-arch-night', '?mode=lineup&page=arch&night=1&bare=1'), ('lineup-big-night', '?mode=lineup&page=big&night=1&bare=1')]
for t in ['river', 'hills', 'alpine', 'night', 'blossom', 'forest', 'coast']:
    VIEWS += [(f'road-{t}', f'?mode=road&theme={t}&bare=1'), (f'road-{t}-2', f'?mode=road&theme={t}&cam=1&bare=1')]
want = sys.argv[1:]
errors = []
with sync_playwright() as p:
    kw = dict(headless=True, args=['--no-sandbox', '--ignore-gpu-blocklist', '--enable-unsafe-swiftshader'])
    if os.environ.get('CHROME'): kw['executable_path'] = os.environ['CHROME']
    br = p.chromium.launch(**kw)
    pg = br.new_page(viewport={'width': 1280, 'height': 720})
    pg.on('console', lambda m: errors.append(m.text) if m.type == 'error' else None)
    pg.on('pageerror', lambda e: errors.append(str(e)))
    table = None
    for name, q in VIEWS:
        if want and not any(w in name for w in want): continue
        pg.goto(URL + q); pg.wait_for_function('window.__ready === true', timeout=60000)
        pg.screenshot(path=str(SHOTS / f'props-{name}.jpg'), type='jpeg', quality=88)
        st = pg.evaluate('window.__stats || null')
        print(f'{name:22s}', '' if not st else f"사물 {st['inst']}개, 삼각형 {int(st['tris'])}개, 묶음(draw call) {st['groups']}개")
        if table is None: table = pg.evaluate('window.__tris()'); errors += ['규칙 어김: ' + x for x in pg.evaluate('window.__audit()')]
    br.close()
print('\n종류            단위  변형별 삼각형 수 [lod0, lod1]')
for r in table or []:
    print(f"{r['kind']:15s} {r['unit']:4s} ", '  '.join('/'.join(str(int(x)) for x in v) for v in r['v']))
if errors:
    print('\n오류:'); [print('  ', e) for e in errors]; sys.exit(1)
print('\n콘솔 오류 없음, 규칙 검사 통과 (NaN 없음 · 높이 1 · 삼각형 한도 · 캐시)')
