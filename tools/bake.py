# 스캔한 식물·바위 모델 → 게임에 쓰는 그림판과 가벼운 모델 (assets/plants). tools/bake.html 을 크롬에서 열어 그린다
#   python tools/bake.py <원본 폴더(phm, acg 가 든 곳)> grass ...        환경변수 CHROME = 크롬 경로
import sys, os, base64, io, json
import numpy as np, cv2
from PIL import Image
HERE = os.path.dirname(os.path.dirname(os.path.abspath(__file__))); OUT = os.path.join(HERE, 'assets', 'plants')
def page(js):
    from playwright.sync_api import sync_playwright
    with sync_playwright() as p:
        b = p.chromium.launch(executable_path=os.environ.get('CHROME') or None, args=['--no-sandbox', '--allow-file-access-from-files', '--enable-gpu', '--use-angle=d3d11', '--ignore-gpu-blocklist']); pg = b.new_page()
        pg.on('console', lambda m: None if any(k in m.text for k in ('Canvas2D', 'deprecated', 'ERR_FILE_NOT_FOUND')) else print('>', m.text[:300])); pg.on('pageerror', lambda e: print('ERR', e))
        pg.goto('file:///' + HERE.replace('\\', '/') + '/tools/bake.html'); pg.evaluate('B.init()'); r = pg.evaluate(js); b.close(); return r
def png(u): return np.asarray(Image.open(io.BytesIO(base64.b64decode(u.split(',', 1)[1]))).convert('RGBA')).astype(np.float32) / 255
# 투명한 곳에 둘레의 색을 번지게 한다(축소본에서 잎 가장자리가 검어지지 않게). 칸끼리는 섞지 않는다
def bleed(a, cx=1, cy=1):
    H, W = a.shape[:2]; o = a.copy(); ch, cw = H // cy, W // cx
    for j in range(cy):
        for i in range(cx):
            c = a[j * ch:(j + 1) * ch, i * cw:(i + 1) * cw]; al = c[..., 3:4]; P = [(c[..., :3] ** 2.2 * al, al)]
            while min(P[-1][0].shape[:2]) > 2: x, y = P[-1]; s = (max(1, x.shape[1] // 2), max(1, x.shape[0] // 2)); P.append((cv2.resize(x, s, interpolation=cv2.INTER_AREA), cv2.resize(y, s, interpolation=cv2.INTER_AREA).reshape(s[1], s[0], 1)))
            f = P[-1][0] / np.maximum(P[-1][1], 1e-5)
            for x, y in reversed(P[:-1]): f = cv2.resize(f, (x.shape[1], x.shape[0]), interpolation=cv2.INTER_LINEAR); k = np.clip(y * 1.6, 0, 1); f = x / np.maximum(y, 1e-5) * k + f * (1 - k)
            o[j * ch:(j + 1) * ch, i * cw:(i + 1) * cw, :3] = np.clip(f, 0, 1) ** (1 / 2.2)
    return o
def save(n, a, q=80, aq=85): p = os.path.join(OUT, n + '.webp'); Image.fromarray((np.clip(a, 0, 1) * 255 + 0.5).astype(np.uint8), 'RGBA').save(p, quality=q, method=5, alpha_quality=aq, exact=True); print(n, a.shape, round(os.path.getsize(p) / 1e3), 'KB', flush=True)
def grass(D):
    a = bleed(png(page("B.grass('%s/phm/','%s/acg/',512)" % (D, D))), 4, 2); w = a.shape[1] // 4; h = a.shape[0] // 2
    x = (np.arange(w) + 0.5) / w; e = np.clip(np.minimum(x, 1 - x) / 0.05, 0, 1)
    for j in range(2):
        for i in range(4):
            c = a[j * h:(j + 1) * h, i * w:(i + 1) * w]; c[..., 3] *= e[None, :] ** 0.7      # 옆 끝은 서서히 비운다(칼로 자른 듯 보이지 않게)
            m = c[..., 3] > 0.5; l = (c[m][:, :3] ** 2.2); print('칸', i + j * 4, '평균 색', l.mean(0).round(3), '덮인 비율', round(float(m.mean()), 2))
    save('grass', a, 82)
# 나무: tools/tree.js 가 스캔 하나를 잎 뭉치 사진판·줄기·먼 모양으로 나눈다. 환경변수 MESHOPT = meshopt_simplifier.js 의 자리(npm meshoptimizer, MIT), RAW = 먼 모양의 원본을 둘 폴더
TREES = {      # 이름: (스캔, 물체, 설정, 줄기 그림)
    'ts': ('tree_small_02', None, "{leaf:/leaves/,trunk:/trunk/,thin:0.0012,K:440,M:16,tri:620,tri2:420,drop:0.16,soft:0.055,seed:3}", 'tree_small_02'),
    'it': ('island_tree_01', None, "{leaf:/leaves/,trunk:/^island_tree_01$/,thin:0.011,K:480,M:16,tri:950,drop:0.16,soft:0.055,seed:5}", 'island_tree_01'),
    'iu': ('island_tree_02', None, "{leaf:/leaves/,trunk:/^island_tree_02$/,thin:0.011,K:420,M:16,tri:900,drop:0.14,soft:0.055,seed:7}", 'island_tree_02'),
    'ja': ('jacaranda_tree', None, "{leaf:/leaves/,trunk:/trunk/,thin:0.03,K:560,M:16,tri:1200,tri2:200,drop:0.14,soft:0.045,seed:9}", 'jacaranda_tree_trunk'),
    'ch': ('jacaranda_tree', None, "{leaf:/leaves/,trunk:/trunk/,thin:0.03,K:580,M:16,tri:1200,tri2:200,drop:0.14,soft:0.05,seed:21,flower:1,flowers:150000,fsize:0.0054,ball:0.033}", 'jacaranda_tree_trunk'),
    'fa': ('fir_sapling_medium', '_a_', "{leaf:/twigs/,trunk:/branches$/,thin:0.0042,K:460,M:16,tri:620,drop:0.08,soft:0.04,seed:11}", 'fir_sapling_medium_branches'),
    'fb': ('fir_sapling_medium', '_b_', "{leaf:/twigs/,trunk:/branches$/,thin:0.0042,K:380,M:16,tri:520,drop:0.08,soft:0.04,seed:13}", 'fir_sapling_medium_branches'),
    'ba': ('searsia_lucida', '_a_', "{leaf:/leaves/,trunk:/./,thin:0.0045,K:110,M:16,px:192,tri:200,drop:0.1,soft:0.09,ip:256,seed:15}", 'searsia_lucida'),
    'bb': ('searsia_burchellii', '_large_', "{leaf:/leaves/,trunk:/./,thin:0.0045,K:110,M:16,px:192,tri:200,drop:0.1,soft:0.09,ip:256,seed:17}", 'searsia_burchellii'),
}
def raw(r, k, w, h): return np.frombuffer(base64.b64decode(r[k]), np.uint8).reshape(r[h], r[w], 4).astype(np.float32) / 255
# 멀리서 볼 때의 여덟 방향 사진(k + 'f') 과 하늘이 트인 쪽·정도(k + 'n', 가로세로 절반)
def far(k, out, R):
    z = np.load(os.path.join(R, k + '.npz')); a = bleed(z['imp'].astype(np.float32) / 255, 8, 1); n = z['nor'].astype(np.float32) / 255; ok = (n[..., 3] > 0).astype(np.float32); n[..., 3] = (n[..., 3] > 0.5) * 1.0; H, W = ok.shape; P = [(n * ok[..., None], ok[..., None])]
    while P[-1][0].shape[0] > 4: x, y = P[-1]; s = (x.shape[1] // 2, x.shape[0] // 2); P.append((cv2.resize(x, s, interpolation=cv2.INTER_AREA), cv2.resize(y, s, interpolation=cv2.INTER_AREA).reshape(s[1], s[0], 1)))
    f = P[-1][0] / np.maximum(P[-1][1], 1e-4); f = np.where(P[-1][1] > 0, f, np.array([.5, .7, .5, 1.]))
    for x, y in reversed(P[1:-1]): f = cv2.resize(f, (x.shape[1], x.shape[0]), interpolation=cv2.INTER_LINEAR); q = np.clip(y * 1.6, 0, 1); f = x / np.maximum(y, 1e-5) * q + f * (1 - q)
    for q, im, c in (('f', a, 84), ('n', f, 90)): p = os.path.join(out, k + q + '.webp'); Image.fromarray((np.clip(im, 0, 1) * 255 + 0.5).astype(np.uint8), 'RGBA').save(p, quality=c, method=5, alpha_quality=90, exact=True); print(k + q, im.shape, os.path.getsize(p) // 1000, 'KB')
def bark(k, out, n, bk):
    T = os.path.join(os.path.abspath(sys.argv[1]), 'phm', n, 'textures', bk); I = lambda e: np.asarray(Image.open(T + e).convert('RGB')).astype(np.float32) / 255; c = I('_diff_1k.jpg') ** 2.2 * (0.25 + 0.75 * I('_arm_1k.jpg')[..., :1] ** 1.3); c = cv2.resize(c, (512, 512), interpolation=cv2.INTER_AREA); p = os.path.join(out, k + 'b.webp'); Image.fromarray((np.clip(c, 0, 1) ** (1 / 2.2) * 255 + 0.5).astype(np.uint8)).save(p, quality=82, method=5); print(k + 'b', '평균', c.reshape(-1, 3).mean(0).round(3), os.path.getsize(p) // 1000, 'KB')
def tree(D, names):
    out = os.path.join(HERE, 'assets', 'trees'); os.makedirs(out, exist_ok=True); R = os.environ['RAW']; os.makedirs(R, exist_ok=True); mo = 'file:///' + os.environ['MESHOPT'].replace('\\', '/')
    for k in names:
        n, node, q, bk = TREES[k]; r = page("TR.build('%s/phm/','%s',%s,%s,'%s')" % (D, n, json.dumps(node), q, mo)); print('==', k, n, '\n' + r['log'], flush=True)
        a = bleed(raw(r, 'atlas', 'aw', 'ah'), 4, r['ah'] * 4 // r['aw']); c = r['aw'] // 4; e = (np.arange(c) + 0.5) / c; e = np.clip(np.minimum(e, 1 - e) / 0.035, 0, 1); a[..., 3] *= np.tile(e, r['ah'] // c)[:, None] * np.tile(e, 4)[None, :]; m = a[..., 3] > 0.5; print('잎 평균 색', (a[m][:, :3] ** 2.2).mean(0).round(4), '덮인 비율', round(float(m.mean()), 2))
        p = os.path.join(out, k + '.webp'); Image.fromarray((a * 255 + 0.5).astype(np.uint8), 'RGBA').save(p, quality=82, method=5, alpha_quality=88, exact=True)
        np.savez_compressed(os.path.join(R, k + '.npz'), imp=(raw(r, 'imp', 'iw', 'ih') * 255).astype(np.uint8), nor=(raw(r, 'nor', 'iw', 'ih') * 255).astype(np.uint8), side=r['side'], h=r['h'], w=r['w'], ox=r['ox'], oz=r['oz'])
        far(k, out, R); bark(k, out, n, bk); g = {x: r[x] for x in ('n', 'ni', 'nw', 'h', 'w', 'side', 'ox', 'oz', 'pos', 'uv', 'nb', 'fl', 'idx')}; g['mc'] = (a[m][:, :3] ** 2.2).mean(0).round(4).tolist(); j = os.path.join(out, k + '.json'); json.dump(g, open(j, 'w'), separators=(',', ':')); print(k, 'webp', os.path.getsize(p) // 1000, 'KB, json', os.path.getsize(j) // 1000, 'KB', flush=True)
# 먼 비탈의 숲 한 덩이(나무 열댓 그루)를 먼 나무 사진으로 짜 맞춘다: grove.webp 2×4 칸(0~3 활엽수, 4~7 전나무) = 잎의 평균을 0.35 로 맞춘 색, groven.webp = 하늘이 트인 쪽(RG)·정도(B)·나무마다 다른 빛깔 번호(A)
def grove(D, W=768, H=384):
    T = os.path.join(HERE, 'assets', 'trees'); I = lambda k, q: np.asarray(Image.open(os.path.join(T, k + q + '.webp')).convert('RGBA')).astype(np.float32) / 255; J = {k: json.load(open(os.path.join(T, k + '.json'))) for k in ('ts', 'it', 'iu', 'fa', 'fb', 'ba', 'bb')}; F = {k: (I(k, 'f'), I(k, 'n')) for k in J}
    A = np.zeros((H * 4, W * 2, 4), np.float32); N = np.zeros_like(A)
    for cell in range(8):
        r = np.random.default_rng(100 + cell); fir = cell > 3; C = np.zeros((H, W, 4), np.float32); M = np.zeros((H, W, 4), np.float32); L = []      # 색과 법선은 덮인 만큼 곱해 둔 값
        n = 84 if fir else 44
        for q in range(n): d = (q + .5) / n; x = .09 + .82 * ((q * .618 + r.random() * .10) % 1); e = 1 - abs(2 * x - 1) ** 2.4; L.append((d, x, -.02 + .60 * (1 - d) * e, (.35 if fir else .33) * (.72 + .56 * r.random()) * (.74 + .26 * e), str(r.choice(['fa', 'fb'] if fir else ['ts', 'it', 'iu', 'ts', 'it', 'iu']))))
        for q in range(26): L.append((1.1 + q * .001, r.random() * .92 + .04, .0 + .03 * r.random(), .07 + .08 * r.random(), str(r.choice(['ba', 'bb']))))      # 숲 가장자리의 덤불
        for d, x, y0, h, k in L:
            f, m = F[k]; j = J[k]; v = int(r.integers(8)); w = f.shape[0]; px = int(round(h * H * j['side'])); c = f[:, v * w:(v + 1) * w]; w2 = m.shape[0]; nn = m[:, v * w2:(v + 1) * w2]; mir = r.random() < .5
            a = cv2.resize(np.dstack([c[..., :3] ** 2.2 * c[..., 3:], c[..., 3:]]), (px, px), interpolation=cv2.INTER_AREA); b = cv2.resize(nn, (px, px), interpolation=cv2.INTER_AREA)
            if mir: a = a[:, ::-1]; b = b[:, ::-1].copy(); b[..., 0] = 1 - b[..., 0]
            al = np.clip(a[..., 3:] * 1.5, 0, 1); col = a[..., :3] / np.maximum(a[..., 3:], 1e-4); lm = np.array([.2126, .7152, .0722], np.float32); mc = np.array(j['mc'], np.float32); lf = np.clip((b[..., 3:] - .35) / .4, 0, 1); lu = (col @ lm / (mc @ lm))[..., None]; col = (lu * .55 + col / mc * .45) * lf + lu * .5 * (1 - lf); col = np.clip(.35 * (1 + 1.25 * (col - 1)), .03, 1) * (.86 + .28 * r.random()); vv = 1 - (np.arange(px) + .5) / px; low = np.clip((vv * j['side'] - .02) / (.75 if d < .85 else .5), 0, 1); low = low * low * (3 - 2 * low); sh = (.15 + .85 * low)[:, None, None]
            col = np.clip(col * (.45 + .55 * sh), 0, 1); nm = np.dstack([b[..., 0], b[..., 1], b[..., 2] * sh[..., 0], np.full((px, px), (r.random() * .9 + .05), np.float32)])
            X = int(round(x * W - px / 2)); Y = int(round(H * (1 - y0) - px * .99)); xa, xb, ya, yb = max(0, X), min(W, X + px), max(0, Y), min(H, Y + px)
            if xb <= xa or yb <= ya: continue
            s = np.s_[ya - Y:yb - Y, xa - X:xb - X]; t = np.s_[ya:yb, xa:xb]; f2 = (np.clip(cv2.GaussianBlur(al[..., 0], (0, 0), max(1.5, px * .022)) * 1.5 - .35, 0, 1) * .92)[..., None][s]; C[t] = C[t] * (1 - f2) + np.dstack([np.full(f2.shape[:2] + (3,), .085, np.float32) * f2, f2]); M[t] = M[t] * (1 - f2) + (nm * np.array([1, 1, .35, 1], np.float32))[s] * f2; al = al[s]; C[t] = C[t] * (1 - al) + np.dstack([col[s] * al, al]); M[t] = M[t] * (1 - al) + nm[s] * al
        a = np.dstack([np.clip(C[..., :3] / np.maximum(C[..., 3:], 1e-4), 0, 1) ** (1 / 2.2), C[..., 3:]]); a = bleed(a); nz = M / np.maximum(C[..., 3:], 1e-4); w = C[..., 3:]; g = cv2.GaussianBlur(M, (0, 0), 9) / np.maximum(cv2.GaussianBlur(w, (0, 0), 9)[..., None], 1e-3); nz = np.where(w > .02, nz, np.where(g.max(-1, keepdims=True) > .02, g, [.5, .7, .5, .5])); e = (np.arange(W) + .5) / W; a[..., 3] *= np.clip(np.minimum(e, 1 - e) / .03, 0, 1)[None]
        i, k = cell % 2, cell // 2; A[k * H:(k + 1) * H, i * W:(i + 1) * W] = a; N[k * H:(k + 1) * H, i * W:(i + 1) * W] = nz; z = a[..., 3] > .5; print('칸', cell, '덮인 비율', round(float(z.mean()), 2), '평균', (a[z][:, :3] ** 2.2).mean(0).round(3))
    N = cv2.resize(N, (W, H * 2), interpolation=cv2.INTER_AREA)
    for q, im, c in (('grove', A, 72), ('groven', N, 80)): p = os.path.join(T, q + '.webp'); Image.fromarray((np.clip(im, 0, 1) * 255 + 0.5).astype(np.uint8), 'RGBA').save(p, quality=c, method=5, alpha_quality=88, exact=True); print(q, im.shape, os.path.getsize(p) // 1000, 'KB')
if __name__ == '__main__':
    os.makedirs(OUT, exist_ok=True); D = 'file:///' + os.path.abspath(sys.argv[1]).replace('\\', '/')
    if sys.argv[2] == 'tree': tree(D, sys.argv[3:] or list(TREES))
    else:
        for k in sys.argv[2:]: globals()[k](D)
