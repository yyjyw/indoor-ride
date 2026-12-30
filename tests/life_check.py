# 살아 있는 것들 3D 모델(src/04g-life.js) 검사: tests/life_demo.html 을 열어 줄 세운 화면과 길가 장면을 찍고,
# 콘솔 오류·NaN·빠진 종류·삼각형 한도를 보고, 종류·변형·LOD 별 삼각형 수를 찍는다.
# 사용법: python tests/life_check.py [찍을 것 이름 일부 ...]   (예: python tests/life_check.py scene-finish lineup-people)
#         python tests/life_check.py "이름=?mode=close&items=fan/0/0,fan/1/1&d=5"   (그 화면만 life-이름.jpg 로 찍는다. life_demo.html 맨 위 설명 참고)
import os, sys, pathlib
from playwright.sync_api import sync_playwright

ROOT = pathlib.Path(__file__).resolve().parent
SHOTS = ROOT / 'shots'; SHOTS.mkdir(exist_ok=True)
URL = (ROOT / 'life_demo.html').as_uri()
KINDS = ['fan', 'flag', 'flag:cloth', 'banner', 'bunting', 'tent', 'stage', 'car', 'truck', 'bus', 'motorbike', 'boat', 'sailboat', 'duckboat',
         'bird', 'bird:wingL', 'bird:wingR', 'heron', 'cow', 'horse', 'sheep', 'dog', 'cone', 'haybale', 'busstop', 'mailbox', 'vending', 'bikerack',
         'scarecrow', 'signboard', 'picnic', 'streetclock', 'hotair', 'kite', 'paraglider']
VIEWS = [('lineup-' + p, f'?mode=lineup&page={p}&bare=1') for p in ['people', 'flags', 'vehicles', 'water', 'animals', 'small', 'sky']]
for s in ['finish', 'country', 'water', 'city']:
    VIEWS += [(f'scene-{s}', f'?mode=scene&scene={s}&bare=1'), (f'scene-{s}-2', f'?mode=scene&scene={s}&cam=1&bare=1'), (f'scene-{s}-3', f'?mode=scene&scene={s}&cam=2&bare=1')]
# 움직임을 건 화면 두 장(시각만 다르다): 사람이 들썩이고 깃발 천이 깃대에 붙은 채 흔들리는지, 날개·배가 제자리에서 도는지 본다
VIEWS += [('anim-finish-a', '?mode=scene&scene=finish&cam=1&anim=1&t=0.10&bare=1'), ('anim-finish-b', '?mode=scene&scene=finish&cam=1&anim=1&t=0.36&bare=1'),
          ('anim-flags-a', '?mode=lineup&page=flags&row=0&anim=1&t=0.2&bare=1'), ('anim-flags-b', '?mode=lineup&page=flags&row=0&anim=1&t=0.9&bare=1'),
          ('anim-birds-a', '?mode=lineup&page=water&row=2&anim=1&t=0.05&bare=1'), ('anim-birds-b', '?mode=lineup&page=water&row=2&anim=1&t=0.22&bare=1'),
          ('anim-boats-a', '?mode=lineup&page=water&row=0&anim=1&t=0.6&bare=1'), ('anim-boats-b', '?mode=lineup&page=water&row=0&anim=1&t=3.0&bare=1')]
want = [a for a in sys.argv[1:] if '=?' not in a]
adhoc = [tuple(a.split('=', 1)) for a in sys.argv[1:] if '=?' in a]
if adhoc: VIEWS = [(n, q + '&bare=1') for n, q in adhoc]; want = []
errors = []
with sync_playwright() as p:
    kw = dict(headless=True, args=['--no-sandbox', '--allow-file-access-from-files', '--ignore-gpu-blocklist', '--enable-unsafe-swiftshader'])
    if os.environ.get('CHROME'): kw['executable_path'] = os.environ['CHROME']
    br = p.chromium.launch(**kw)
    pg = br.new_page(viewport={'width': 1280, 'height': 720})
    pg.on('console', lambda m: errors.append(m.text) if m.type == 'error' else None)
    pg.on('pageerror', lambda e: errors.append(str(e)))
    table = sizes = None
    for name, q in VIEWS:
        if want and not any(w in name for w in want): continue
        pg.goto(URL + q); pg.wait_for_function('window.__ready === true', timeout=60000)
        pg.screenshot(path=str(SHOTS / f'life-{name}.jpg'), type='jpeg', quality=88)
        st = pg.evaluate('window.__stats || null')
        print(f'{name:20s}', '' if not st else f"사물 {st['inst']}개, 삼각형 {int(st['tris'])}개")
        if table is None:
            table = pg.evaluate('window.__tris()'); sizes = pg.evaluate('window.__sizes()')
            errors += ['규칙 어김: ' + x for x in pg.evaluate('window.__audit()')]
            have = pg.evaluate('T3Life.kinds')
            errors += [f'빠진 종류: {k}' for k in KINDS if k not in have]
    br.close()
print('\n종류            변형별 삼각형 수 [lod0/lod1]')
for r in table or []:
    print(f"{r['kind']:15s}", '  '.join('/'.join(str(int(x)) for x in v) for v in r['v']))
print('\n종류            실제 겉치수 [x, y, z]      info.size            가장 낮은 곳 y')
for r in sizes or []:
    print(f"{r['kind']:15s} {str(r['size']):24s} {str(r['info']):20s} {r['min'][1]}")
if errors:
    print('\n오류:'); [print('  ', e) for e in errors]; sys.exit(1)
print('\n콘솔 오류 없음, 규칙 검사 통과 (NaN 없음 · 빠진 종류 없음 · 삼각형 한도 · 크기 · 캐시)')
