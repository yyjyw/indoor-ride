# 코스별 건물·랜드마크 3D 모델(src/04f-places.js) 검사: tests/places_demo.html 을 열어 종류별 줄 세운 화면과 길가에 놓은 화면을 찍고,
# 콘솔 오류가 없는지 보고, 종류·변형·LOD 별 삼각형 수와 실제 크기를 찍는다.
# 사용법: python tests/places_check.py [찍을 것 이름 일부 ...]   (예: python tests/places_check.py hanok ctx-city)
#         python tests/places_check.py close-hanok   변형 하나씩 크게 찍는다(places-close-hanok-0.jpg ...). close 는 이름을 줘야만 찍는다.
import os, sys, pathlib
from playwright.sync_api import sync_playwright

ROOT = pathlib.Path(__file__).resolve().parent
SHOTS = ROOT / 'shots'; SHOTS.mkdir(exist_ok=True)
URL = (ROOT / 'places_demo.html').as_uri()
WANT_KINDS = ['hanok', 'farmhouse', 'greenhouse', 'barn', 'chalet', 'jejuhouse', 'apt', 'office', 'ntower', 'pavilion', 'dolhareubang', 'bridge', 'pylon', 'church', 'gate', 'lighthouse2']
CTX = [('village', 0), ('village', 1), ('alpine', 0), ('alpine', 1), ('jeju', 0), ('jeju', 1), ('city', 0), ('city', 1), ('city', 2), ('namsan', 0), ('namsan', 1), ('bugak', 0), ('bugak', 1), ('misc', 0), ('misc', 1)]
want = sys.argv[1:]
errors = []
with sync_playwright() as p:
    kw = dict(headless=True, args=['--no-sandbox', '--allow-file-access-from-files', '--ignore-gpu-blocklist', '--enable-unsafe-swiftshader'])
    if os.environ.get('CHROME'): kw['executable_path'] = os.environ['CHROME']
    br = p.chromium.launch(**kw)
    pg = br.new_page(viewport={'width': 1280, 'height': 720})
    pg.on('console', lambda m: errors.append(m.text) if m.type == 'error' else None)
    pg.on('pageerror', lambda e: errors.append(str(e)))
    pg.goto(URL + '?mode=lineup&bare=1'); pg.wait_for_function('window.__ready === true', timeout=60000)
    kinds = pg.evaluate('T3Places.kinds')
    errors += ['종류 없음: ' + k for k in WANT_KINDS if k not in kinds]
    table = pg.evaluate('window.__tris()'); errors += ['규칙 어김: ' + x for x in pg.evaluate('window.__audit()')]
    views = [('lineup-' + k, f'?mode=lineup&kind={k}&bare=1') for k in kinds] + [(f'ctx-{s}' + ('' if not c else f'-{c + 1}'), f'?mode=ctx&scene={s}&cam={c}&bare=1') for s, c in CTX]
    views += [(f'close-{r["kind"]}-{v}', f'?mode=lineup&kind={r["kind"]}&v={v}&bare=1') for r in table for v in range(len(r['v'])) if any(w.startswith('close') for w in want)]
    for name, q in views:
        if want and not any(w in name for w in want): continue
        pg.goto(URL + q); pg.wait_for_function('window.__ready === true', timeout=60000)
        pg.screenshot(path=str(SHOTS / f'places-{name}.jpg'), type='jpeg', quality=88)
        print('찍음', name)
    br.close()
print('\n종류           변형별 삼각형 수 lod0/lod1              info.size [x, y, z]      실제 크기(변형별 x × y위 × z)')
for r in table:
    tr = '  '.join('/'.join(str(int(x)) for x in v) for v in r['v'])
    bb = '  '.join(f"{b[1] - b[0]:.1f}×{b[3]:.1f}×{b[5] - b[4]:.1f}" for b in r['bb'])
    print(f"{r['kind']:13s} {tr:38s} {str(r['size']):24s} {bb}")
if errors:
    print('\n오류:'); [print('  ', e) for e in errors]; sys.exit(1)
print('\n콘솔 오류 없음, 규칙 검사 통과 (NaN 없음 · 삼각형 한도 · lod 1 ≤ 35% · 가운데 원점 · info.size · 캐시)')
