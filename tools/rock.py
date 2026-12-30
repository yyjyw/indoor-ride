# 스캔한 바위 → 게임용 바위·돌담·야자수·테트라포드(assets/rocks, assets/trees/pa*). tools/rock.js 를 크롬에서 돌린다
#   python tools/rock.py <원본 폴더(phm 이 든 곳)> <glb 폴더> 명령 ...        환경변수 CHROME = 크롬 경로, MESHOPT = meshopt_simplifier.js(npm meshoptimizer, MIT)
import sys, os, base64, io, json
import numpy as np, cv2
from PIL import Image
sys.path.insert(0, os.path.dirname(os.path.abspath(__file__)))
import bake
HERE = os.path.dirname(os.path.dirname(os.path.abspath(__file__))); OUT = os.path.join(HERE, 'assets', 'rocks'); U = lambda p: 'file:///' + os.path.abspath(p).replace('\\', '/')
class Page:
    def __enter__(self):
        from playwright.sync_api import sync_playwright
        self.p = sync_playwright().start(); self.b = self.p.chromium.launch(executable_path=os.environ.get('CHROME') or None, args=['--no-sandbox', '--allow-file-access-from-files', '--enable-gpu', '--use-angle=d3d11', '--ignore-gpu-blocklist']); pg = self.pg = self.b.new_page(); pg.set_default_timeout(0)
        pg.on('console', lambda m: None if any(k in m.text for k in ('Canvas2D', 'deprecated', 'ERR_FILE_NOT_FOUND')) else print('>', m.text[:400], flush=True)); pg.on('pageerror', lambda e: print('ERR', e, flush=True))
        pg.goto(U(os.path.join(HERE, 'tools', 'bake.html'))); pg.add_script_tag(url=U(os.path.join(HERE, 'tools', 'rock.js'))); pg.evaluate('B.init()'); return pg
    def __exit__(self, *a): self.b.close(); self.p.stop()
def jpg(u, f): open(f, 'wb').write(base64.b64decode(u.split(',', 1)[1])); print(f, os.path.getsize(f) // 1000, 'KB')
def sheet(D, G, out, items, cell=420, cols=4, el=12):      # items: [이름, 'phm:rock_07' 또는 'glb:tetra', 물체 이름 거르기, 도는 각도]
    with Page() as pg: jpg(pg.evaluate('''async ([D, G, I, c, n, el]) => { const L = []; for (const [t, s, f, a] of I) { const [k, m] = s.split(':'); let l = k === 'phm' ? await B.load(D + '/phm/', m) : await RK.glb(G + '/' + m + '/m.glb', m); if (f) l = l.filter(p => new RegExp(f).test(p.name)); L.push([t, l, a]); } return RK.sheet(L, c, n, el); }''', [D, G, items, cell, cols, el]), out)
# 야자수: 받은 모형(CC BY)을 나무와 같은 꼴로. pa 대추야자(깃꼴 잎), pw 워싱턴야자(부채꼴 잎)
PALMS = {
    'pa': ('datepalm', """{ aw: 1024, ah: 1024, wrap: 1, seed: 3, bs: 1, nk: 0.8, soft: 0.05, S: [{ re: /Tree_0Mat/, bark: 1, tri: 170, wu: 0.05 }, { re: /Tree_1Mat/, cell: 0, tri: 2300, wu: 0.4 }, { re: /Tree_2Mat/, cell: 1, uv: (u, v) => [u, v + 1], tri: 620, wu: 0.05, flags: ['Permissive'] }, { re: /Tree_3Mat/, cell: 2, uv: (u, v) => [u, v + 1], tri: 240, wu: 0.05 }],
      cells: [[/Tree_1Mat/, 0, 0, 0.5, 1, [0, 0, 1, 1]], [/Tree_2Mat/, 0.5, 0, 0.5, 0.5, [0, 0, 1, 1]], [/Tree_3Mat/, 0.5, 0.5, 0.5, 0.5, [0, 0, 1, 1]]] }"""),
    'pw': ('plantpalm', """{ aw: 1024, ah: 512, seed: 5, bs: 1, nk: 0.8, soft: 0.05, S: [{ re: /PalmBark/, bark: 1, tri: 220, wu: 0.05 }, { re: /PalmLeaf/, cell: 0, mesh: 1, tri: 1800, wu: 0.4, dead: (y, r) => y < 0.66 + 0.03 * r }],
      cells: [[/PalmLeaf/, 0, 0, 0.5, 1, [0, 0.09, 1, 0.91]], [/PalmLeaf/, 0.5, 0, 0.5, 1, [0, 0.09, 1, 0.91], [1.0, 0.74, 0.45, 1.15]]] }"""),
}
def b64(r, k, w, h): return np.frombuffer(base64.b64decode(r[k]), np.uint8).reshape(r[h], r[w], 4).astype(np.float32) / 255
def pieces(g):      # 잎은 멀어지면 한 장씩 사라진다(fl). 이어진 조각 안에서는 값이 같아야 한다(다르면 사라지는 동안 길게 늘어난다)
    I = np.frombuffer(base64.b64decode(g['idx']), '<u2').reshape(-1, 3)[g['nw'] // 3:].astype(int); F = np.frombuffer(base64.b64decode(g['fl']), 'u1').copy(); P = list(range(len(F)))
    def r(a):
        while P[a] != a: P[a] = P[P[a]]; a = P[a]
        return a
    for t in I:
        a, b, c = (r(int(x)) for x in t); P[b] = a; P[r(c)] = a
    R = np.array([r(i) for i in range(len(F))]); u = np.unique(R[np.unique(I)]); n = 0
    for q in u: m = R == q; n += int(len(set(F[m])) > 1); F[m] = F[m][0]
    g['fl'] = base64.b64encode(F.tobytes()).decode(); print('잎 조각', len(u), '값이 섞여 있던 조각', n); return g
def palm(G, names):
    out = os.path.join(HERE, 'assets', 'trees'); os.makedirs(out, exist_ok=True); R = os.environ['RAW']; os.makedirs(R, exist_ok=True)
    for k in names or list(PALMS):
        n, q = PALMS[k]
        with Page() as pg: r = pg.evaluate("RK.palm('%s/%s/m.glb', '%s', %s, '%s')" % (G, n, n, q, U(os.environ['MESHOPT'])))
        print('==', k, n + chr(10) + r['log'], flush=True); a = b64(r, 'atlas', 'aw', 'ah'); a = bake.bleed(a, 2, 1); m = a[..., 3] > 0.5; m[:, a.shape[1] // 2:] = False; mc = (a[m][:, :3] ** 2.2).mean(0); print('잎 평균 색', mc.round(4), '덮인 비율', round(float(m.mean()) * 2, 2))
        p = os.path.join(out, k + '.webp'); Image.fromarray((np.clip(a, 0, 1) * 255 + 0.5).astype(np.uint8), 'RGBA').save(p, quality=82, method=5, alpha_quality=88, exact=True); print(k, a.shape, os.path.getsize(p) // 1000, 'KB')
        np.savez_compressed(os.path.join(R, k + '.npz'), imp=(b64(r, 'imp', 'iw', 'ih') * 255).astype(np.uint8), nor=(b64(r, 'nor', 'iw', 'ih') * 255).astype(np.uint8)); bake.far(k, out, R)
        c = cv2.resize(b64(r, 'bark', 'bw', 'bh')[..., :3] ** 2.2, (512, 512), interpolation=cv2.INTER_AREA); p = os.path.join(out, k + 'b.webp'); Image.fromarray((np.clip(c, 0, 1) ** (1 / 2.2) * 255 + 0.5).astype(np.uint8)).save(p, quality=80, method=5); print(k + 'b', '평균', c.reshape(-1, 3).mean(0).round(3), os.path.getsize(p) // 1000, 'KB')
        g = {x: r[x] for x in ('n', 'ni', 'nw', 'h', 'w', 'side', 'ox', 'oz', 'uk', 'pos', 'uv', 'nb', 'fl', 'idx')}; pieces(g); g['mc'] = mc.round(4).tolist(); g['wrap'] = 1 if 'wrap: 1' in q else 0; j = os.path.join(out, k + '.json'); json.dump(g, open(j, 'w'), separators=(',', ':')); print(k, 'json', os.path.getsize(j) // 1000, 'KB', flush=True)
# 바위: 한 벌에 네 가지. 1024² 한 장(가까운 것 512×440 네 칸, 아래 줄에 먼 것 256×144 네 칸)
C4 = [[0, 0, 512, 440], [512, 0, 512, 440], [0, 440, 512, 440], [512, 440, 512, 440]]; F4 = [[256 * i, 880, 256, 144] for i in range(4)]
SETS = {      # mean: 한 벌의 평균 색을 이 빛깔로(밝기 0.2), hue: 그 빛깔에 얼마나 맞추나
    'rm': dict(mean=[.210, .200, .168], hue=.6, gray=.22, moss=1, items=[dict(k='a', src='phm:rock_moss_set_01', re='rock04', cut=.22), dict(k='b', src='phm:rock_moss_set_02', re='rock11', cut=.42, sc=[1, 1.25, 1]), dict(k='c', src='phm:rock_moss_set_02', re='rock08', cut=.15, sc=[1, 1.15, 1]), dict(k='d', src='phm:rock_moss_set_01', re='rock05', cut=.38)]),
    'ra': dict(mean=[.206, .200, .190], hue=.85, gray=.45, items=[dict(k='a', src='phm:boulder_01', cut=.12, arm=1), dict(k='b', src='phm:namaqualand_boulder_05', cut=.35, sc=[1, 1.35, 1], arm=1), dict(k='c', src='phm:rock_moss_set_02', re='rock10', cut=.2, sc=[1, 1.5, 1]), dict(k='d', src='phm:namaqualand_boulder_02', cut=.1, sc=[1, 1.15, 1], arm=1, near=480)]),
    'rb': dict(mean=[.206, .199, .192], hue=.85, gray=.5, items=[dict(k='a', src='glb:vesic', re='Object_[1-7]', cut=.2, wrap=[0, .3, 0]), dict(k='b', src='glb:vesic2', re='Object_[1-3]', cut=.25, far=80, white=.34, wrap=[0, .2, 0]), dict(k='c', src='phm:rock_moss_set_02', re='rock12', cut=.2, sc=[1, 1.25, 1]), dict(k='d', src='phm:rock_09', cut=.15, sc=[1, 1.7, 1])]),
    'tt': dict(mean=[.204, .200, .190], hue=.6, conc=1, items=[dict(k=k, src='glb:tetra', re='Cyl', cut=c, tilt=t, roll=r, yaw=y, conc=1, near=230, far=52, sk=.12) for k, c, t, r, y in (('a', .04, -90, 0, 0), ('b', .10, -90, 38, 0), ('c', .14, -62, -30, 0), ('d', .08, -128, 14, 0))]),
}
def rocks(D, G, names, aoN):
    os.makedirs(OUT, exist_ok=True); R = os.environ['RAW']; os.makedirs(R, exist_ok=True)
    for k in names or list(SETS):
        Q = SETS[k]; q = dict(aw=1024, ah=1024, aoN=aoN, mean=Q['mean'], hue=Q['hue'], gray=Q.get('gray', 0), moss=Q.get('moss', 0), conc=U(os.path.join(HERE, 'assets', 'ground', 'concrete.webp')) if Q.get('conc') else None, items=[dict(dict(near=420, far=64, c=C4[i], f=F4[i]), **s) for i, s in enumerate(Q['items'])])
        with Page() as pg:
            r = pg.evaluate('async ([D, G, q, m]) => window.R0 = await RK.rocks(D, G, q, m)', [D, G, q, U(os.environ['MESHOPT'])]); print('==', k + chr(10) + r['log'], flush=True)
            if os.environ.get('SHOW'): jpg(pg.evaluate('RK.show(window.R0, 330, [20, 110, 200, 290])'), os.environ['SHOW'] + k + '.jpg')
        put(k, r)
WALL = dict(aw=1536, ah=1024, nv=3, ns=46, tri=36, h=.95, gap=-.004, seed=11, gray=.78, lich=.8, mean=[.208, .199, .188], hue=.8, c=[[0, 280 * i, 1536, 280] for i in range(3)], f=[[512 * i, 842, 512, 180] for i in range(3)],
    stones=[dict(src='glb:vesic', re='Object_[1-7]', wrap=1, cy=.4, p=2.2), dict(src='glb:vesic2', re='Object_[1-3]', wrap=1, cy=.4, p=1.6), dict(src='phm:rock_moss_set_02', re='rock12', p=1.6), dict(src='phm:rock_moss_set_02', re='rock10', p=1), dict(src='phm:rock_moss_set_02', re='rock08', p=.8), dict(src='phm:rock_09', p=1.2), dict(src='phm:boulder_01', p=1.4), dict(src='phm:namaqualand_boulder_02', p=.8)])
def wall(D, G, aoN):
    os.makedirs(OUT, exist_ok=True)
    with Page() as pg:
        r = pg.evaluate('async ([D, G, q, m]) => window.R0 = await RK.wall(D, G, q, m)', [D, G, dict(WALL, aoN=aoN), U(os.environ['MESHOPT'])]); print(r['log'], flush=True)
        if os.environ.get('SHOW'): jpg(pg.evaluate('RK.showW(window.R0)'), os.environ['SHOW'] + 'wl.jpg')
    put('wl', r)
def put(k, r):      # 구운 것 → k.webp(색 × 그늘, 평균 밝기 0.2), kn.webp(물체 좌표의 법선), k.json(모형)
    for c, n, q in (('col', k, 74 if k == 'wl' else 82), ('nor', k + 'n', 60 if k == 'wl' else 84)):
        a = np.frombuffer(base64.b64decode(r[c]), np.uint8).reshape(r['ah'], r['aw'], 4)[..., :3]; p = os.path.join(OUT, n + '.webp'); Image.fromarray(a).save(p, quality=q, method=6); print(n, a.shape, os.path.getsize(p) // 1000, 'KB')
    p = os.path.join(OUT, k + '.json'); json.dump(dict(v=[[{x: o[e][x] for x in ('pos', 'nor', 'uv', 'idx')} for e in 'nf'] for o in r['items']]), open(p, 'w'), separators=(',', ':')); print(k, 'json', os.path.getsize(p) // 1000, 'KB', flush=True)
def detail(D):      # 가까이서만 보이는 잔결(사방이 이어진다, 평균 0.45): db 현무암, dg 바위, dc 콘크리트
    import glob
    for k, f, q in (('db', os.path.join(D, 'ph', 'coral_fort_wall_03'), 74), ('dg', os.path.join(D, 'ph', 'rock_boulder_dry'), 80), ('dc', os.path.join(HERE, 'assets', 'ground', 'concrete.webp'), 78)):
        f = f if f.endswith('.webp') else glob.glob(os.path.join(f, '*diff*.jpg'))[0]; a = (np.asarray(Image.open(f).convert('RGB')).astype(np.float32) / 255) ** 2.2; a = cv2.resize(a, (512, 512), interpolation=cv2.INTER_AREA); low = cv2.GaussianBlur(np.tile(a, (3, 3, 1)), (0, 0), 90)[512:1024, 512:1024]; a = a / (low * 0.7 + a.mean((0, 1)) * 0.3); m = a.mean((0, 1)); a = a / m; l = a.mean(2, keepdims=True); a = l + (a - l) * 0.5; a = a * np.minimum(1, (1.9 + (l - 1.9) * 0.25) / np.maximum(l, 1e-3)); a = a / a.mean((0, 1)) * 0.2
        p = os.path.join(OUT, k + '.webp'); Image.fromarray((np.clip(a, 0, 1) ** (1 / 2.2) * 255 + 0.5).astype(np.uint8)).save(p, quality=q, method=6); print(k, '평균', np.clip(a, 0, 1).mean((0, 1)).round(3), '흩어짐', (a.mean(2).std() / 0.2).round(3), os.path.getsize(p) // 1000, 'KB')
if __name__ == '__main__':
    D, G = U(sys.argv[1]), U(sys.argv[2]); c = sys.argv[3]
    if c == 'sheet': sheet(D, G, sys.argv[4], json.loads(sys.argv[5]), *[int(x) for x in sys.argv[6:]])
    if c == 'palm': palm(G, sys.argv[4:])
    if c == 'detail': detail(sys.argv[1])
    if c == 'wall': wall(D, G, int(sys.argv[4]))
    if c == 'rocks': rocks(D, G, sys.argv[5:], int(sys.argv[4]))
