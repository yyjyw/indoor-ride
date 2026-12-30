# 실제 지형 고도 자료로 먼 산줄기의 파노라마를 그린다 → assets/range/<이름>.webp, range.json
#   python tools/make_range.py <고도 자료를 둘 폴더> [이름 ...]
# 고도: AWS Terrain Tiles(terrarium, 로그인 없이 받는 공개 자료. SRTM·EU-DEM·data.gv.at 등을 모은 것). 자리마다 반지름 60 km 를 받는다.
# 자리(위도·경도·눈높이)에서 한 바퀴를 둘러보며 광선을 보내 산 하나하나의 능선·골·숲·바위·눈을 그 코스의 햇빛으로 칠한다. RGB = 빛(범위 k, sRGB), 투명도 = 공기를 뚫고 보이는 정도(하늘은 0)
import sys, os, json, math, re, time, urllib.request, concurrent.futures as cf
import numpy as np, cv2
from PIL import Image
HERE = os.path.dirname(os.path.dirname(os.path.abspath(__file__))); OUT = os.path.join(HERE, 'assets', 'range'); DEM = sys.argv[1]; os.makedirs(OUT, exist_ok=True)
SKY = json.loads(re.search(r'const T3_SKIES = (\{.*?\});\s*\nconst', open(os.path.join(HERE, 'src', '04c5-data.js'), encoding='utf-8').read(), re.S).group(1))
# rot: 게임의 앞쪽(-z)이 가리키는 실제 방위, eye: 눈높이(해발 m, 없으면 땅 + up), ex: 높이 과장, L: 공기의 맑기(m), pal: 산의 빛깔, az: 그 코스의 해 방위(게임 기준), sky: 하늘 사진
V = {
  'hangang': dict(lat=37.512, lon=126.995, eye=16, rot=332, ex=1.45, L=15000, pal='summer', az=38, sky='clear', city=1),
  'river': dict(lat=37.487, lon=127.49, eye=45, rot=42, ex=1.25, L=16000, pal='summer', az=38, sky='noon'),
  'hills': dict(lat=37.70, lon=128.72, up=20, rot=205, ex=1.5, L=17000, pal='autumn', az=-24, sky='coast'),
  'alpine': dict(lat=47.121, lon=12.828, up=10, rot=275, ex=1.2, L=30000, pal='alps', az=-30, sky='day', z=13),
  'namsan': dict(lat=37.545, lon=126.985, eye=120, rot=352, ex=1.5, L=15000, pal='spring', az=34, sky='breeze', city=1),
  'bugak': dict(lat=37.598, lon=126.985, eye=250, rot=340, ex=1.25, L=16000, pal='summer', az=-36, sky='soft', city=1),
  'jeju': dict(spk=1, lat=33.214, lon=126.283, eye=14, rot=72, ex=1.35, L=26000, pal='summer', az=44, sky='coast'),
  'gyeongju': dict(lat=35.845, lon=129.275, up=20, rot=125, ex=1.4, L=16000, pal='spring', az=34, sky='day'),
  'saemangeum': dict(lat=35.715, lon=126.525, eye=12, rot=350, ex=1.4, L=17000, pal='summer', az=44, sky='clear'),
  'dongbu': dict(lat=37.545, lon=127.46, up=40, rot=70, ex=1.2, L=16000, pal='autumn', az=-24, sky='clear'),
  'jirisan': dict(lat=35.392, lon=127.53, up=60, rot=172, ex=1.15, L=17000, pal='summer', az=-36, sky='day'),
}
PAL = {      # 숲의 빛깔(반사율)과 차지하는 몫, 바위가 드러나는 기울기, 들판
  'summer': dict(f=[((.030, .043, .021), .34), ((.044, .064, .024), .40), ((.062, .082, .030), .26)], rock=(46, 60), rc=(.23, .215, .195), field=(.115, .115, .055)),
  'spring': dict(f=[((.032, .043, .024), .40), ((.080, .068, .050), .22), ((.082, .096, .038), .30), ((.30, .24, .245), .08)], rock=(44, 58), rc=(.24, .225, .205), field=(.12, .115, .06)),
  'autumn': dict(f=[((.032, .042, .021), .34), ((.120, .058, .022), .28), ((.150, .100, .030), .20), ((.095, .036, .016), .18)], rock=(46, 60), rc=(.23, .21, .185), field=(.17, .13, .06)),
  'alps': dict(f=[((.024, .035, .020), .55), ((.036, .050, .024), .45)], rock=(38, 50), rc=(.17, .165, .16), field=(.085, .095, .035)),
}
R0, RE = 1200.0, 6371000.0; W, PXR, SS = 8192, 1400, 2
def tile(z, x, y):
    p = os.path.join(DEM, str(z), str(x), str(y) + '.png')
    if not os.path.exists(p):
        os.makedirs(os.path.dirname(p), exist_ok=True); rq = urllib.request.Request('https://s3.amazonaws.com/elevation-tiles-prod/terrarium/%d/%d/%d.png' % (z, x, y), headers={'User-Agent': 'asset-fetch/1.0'})
        for k in range(4):
            try: d = urllib.request.urlopen(rq, timeout=40).read(); break
            except Exception as e:
                if k == 3: raise
                time.sleep(1.5 * (k + 1))
        open(p, 'wb').write(d)
    a = np.asarray(Image.open(p).convert('RGB')).astype(np.float32); return a[..., 0] * 256 + a[..., 1] + a[..., 2] / 256 - 32768
def merc(lat, lon, z): n = 256 * 2 ** z; s = np.sin(np.radians(lat)); return (lon + 180) / 360 * n, (0.5 - np.log((1 + s) / (1 - s)) / (4 * np.pi)) * n
def grid(v, half, step, z):      # 자리를 가운데로 하는 m 단위 격자. 행 = 북쪽으로, 열 = 동쪽으로
    n = int(2 * half / step) + 1; c = (np.arange(n) * step - half).astype(np.float64); lat = v['lat'] + np.degrees(c / RE); lon = v['lon'] + np.degrees(c / (RE * math.cos(math.radians(v['lat'])))); px, _ = merc(0.0, lon, z); _, py = merc(lat, 0.0, z)
    x0, x1, y0, y1 = int(px.min() // 256), int(px.max() // 256), int(py.min() // 256), int(py.max() // 256); J = [(x, y) for x in range(x0, x1 + 1) for y in range(y0, y1 + 1)]
    with cf.ThreadPoolExecutor(8) as ex: T = dict(zip(J, ex.map(lambda q: tile(z, *q), J)))
    M = np.vstack([np.hstack([T[(x, y)] for x in range(x0, x1 + 1)]) for y in range(y0, y1 + 1)]); X, Y = np.meshgrid((px - x0 * 256 - 0.5).astype(np.float32), (py - y0 * 256 - 0.5).astype(np.float32)); return cv2.remap(M, X, Y, cv2.INTER_CUBIC, borderMode=cv2.BORDER_REPLICATE)
class Grid:
    def __init__(s, a, half, step): s.a, s.h, s.s = a.astype(np.float32), half, step
    def __call__(s, X, Y, m=cv2.INTER_LINEAR): return cv2.remap(s.a, ((X + s.h) / s.s).astype(np.float32), ((Y + s.h) / s.s).astype(np.float32), m, borderMode=cv2.BORDER_REPLICATE)
def spike(a, q):      # 바닷가의 고도 자료에 섞인 바늘 같은 오류를 지운다: 둘레 400 m 의 가운데 값보다 90 m 넘게 솟은 곳
    H, W = a.shape; b = cv2.resize(a, (W // q, H // q), interpolation=cv2.INTER_AREA).astype(np.float32); m = cv2.medianBlur(cv2.medianBlur(b, 5), 5); m = cv2.resize(m, (W, H), interpolation=cv2.INTER_LINEAR); k = cv2.dilate((np.abs(a - m) > 90).astype(np.uint8), np.ones((2 * q + 1, 2 * q + 1), np.uint8)); k = cv2.GaussianBlur(k.astype(np.float32), (0, 0), q); print('  지운 가시', round(float((k > .5).mean()) * 100, 3), '%'); return a * (1 - k) + m * k
def spec(n, lo, hi, p, seed):      # 이어 붙는 잡음(파장 lo~hi 칸)
    g = np.random.default_rng(seed); f = np.fft.fftfreq(n); r = np.hypot(*np.meshgrid(f, f)); w = np.where((r > 1 / hi) & (r < 1 / lo), 1 / np.maximum(r, 1e-6) ** p, 0); a = np.fft.ifft2(np.fft.fft2(g.standard_normal((n, n))) * w).real; return ((a - a.mean()) / a.std()).astype(np.float32)
def wrap(a, X, Y, s): n = a.shape[0]; return cv2.remap(a, np.mod(X / s, n).astype(np.float32), np.mod(Y / s, n).astype(np.float32), cv2.INTER_LINEAR, borderMode=cv2.BORDER_WRAP)
def st(a, b, x): t = np.clip((x - a) / (b - a), 0, 1); return t * t * (3 - 2 * t)
CAN = np.maximum(spec(1024, 3.2, 9, 0.6, 1), -1.4); CAN = np.sign(CAN) * np.abs(CAN) ** 0.85; GUL = 1 - np.abs(spec(1024, 5, 40, 1.5, 2)); PAT = spec(1024, 6, 90, 1.1, 3); PA2 = spec(1024, 3, 24, 0.8, 4)
def towns(v, G):      # 도시: 평평한 땅에 아파트 단지와 낮은 집
    half, s = 14000, 6.0; n = int(2 * half / s); B = np.zeros((n, n), np.float32); C = np.zeros((n, n), np.uint8); r = np.random.default_rng(5); c = np.arange(n) * s - half; X, Y = np.meshgrid(c, c); g = G(X, Y); gb = cv2.GaussianBlur(g, (0, 0), 6); sl = np.hypot(np.gradient(gb, s, axis=0), np.gradient(gb, s, axis=1)); ok = (sl < 0.075) & (gb > 7.5) & (gb < 110)
    q = r.random((n // 3 + 1, n // 3 + 1)); k = np.kron(q, np.ones((3, 3)))[:n, :n]; low = ok & (k < 0.52); B[low] = (7 + 14 * (k[low] / 0.52) ** 3); C[low] = 1 + (k[low] * 97 % 5).astype(np.uint8)
    for _ in range(5200):
        x, y = r.uniform(-half * 0.97, half * 0.97, 2); i, j = int((y + half) / s), int((x + half) / s)
        if not ok[i, j]: continue
        a = r.choice([0, 0.2, 0.45, 0.8, 1.2]) + r.normal(0, 0.05); h = r.choice([42, 48, 60, 75, 75, 90, 105]) * r.uniform(0.9, 1.1); col = 6 + r.integers(0, 5); tw = r.random() < 0.3; ca, sa = math.cos(a), math.sin(a)
        for u in range(-2, 3):
            for w in range(-1, 2):
                if r.random() < 0.25: continue
                L, D = (13, 13) if tw else (r.uniform(24, 40), 6.5); cx, cy = x + ca * u * 62 - sa * w * 92, y + sa * u * 62 + ca * w * 92; ii, jj = int((cy + half) / s), int((cx + half) / s)
                if not (0 <= ii < n and 0 <= jj < n) or not ok[ii, jj]: continue
                P = [(cx + ca * e * L - sa * f * D, cy + sa * e * L + ca * f * D) for e, f in ((-1, -1), (1, -1), (1, 1), (-1, 1))]; P = np.array([[(px + half) / s, (py + half) / s] for px, py in P]); m = cv2.fillConvexPoly(np.zeros((40, 40), np.uint8), np.round(P - [jj - 20, ii - 20]).astype(np.int32), 1); y0, x0 = ii - 20, jj - 20
                if y0 < 0 or x0 < 0 or y0 + 40 > n or x0 + 40 > n: continue
                B[y0:y0 + 40, x0:x0 + 40][m > 0] = h * r.uniform(0.92, 1.04); C[y0:y0 + 40, x0:x0 + 40][m > 0] = col
    print('  도시: 건물이 덮은 비율', round(float((B > 0).mean()), 3)); return B, C, half, s
BC = np.array([[0, 0, 0], [.30, .28, .25], [.24, .17, .13], [.36, .34, .31], [.20, .20, .21], [.33, .27, .21], [.50, .48, .44], [.46, .42, .36], [.55, .54, .52], [.40, .40, .41], [.48, .43, .39]], np.float32)
def render(name):
    v = V[name]; t0 = time.time(); z = v.get('z', 12); F, K = grid(v, 15000, 20.0, z), grid(v, 60000, 90.0, 10)
    if v.get('spk'): F, K = spike(F, 3), spike(K, 1)
    F = Grid(F, 15000, 20.0); K = Grid(K, 60000, 90.0); S = SKY[v['sky']]; pal = PAL[v['pal']]
    gz = float(F(np.zeros((1, 1)), np.zeros((1, 1)))[0, 0]); eye = v.get('eye', gz + v.get('up', 15)); alp = v['pal'] == 'alps'; print(name, '땅', round(gz), 'm · 눈높이', round(eye), 'm', flush=True)
    A = [Grid(cv2.GaussianBlur(F.a, (0, 0), r / 20) - F.a, 15000, 20.0) for r in (60, 200, 700)]; town = towns(v, F) if v.get('city') else None
    def base(X, Y): R = np.maximum(np.abs(X), np.abs(Y)); k = st(12500, 14600, R); return F(X, Y) * (1 - k) + K(X, Y) * k
    slG = Grid(cv2.GaussianBlur(np.hypot(np.gradient(F.a, 20.0, axis=0), np.gradient(F.a, 20.0, axis=1)), (0, 0), 3), 15000, 20.0)
    def full(X, Y, R, bld=True):      # 땅 + 잔골 + 나무 높이(+ 건물), 과장한 높이
        h = base(X, Y); s = slG(X, Y); far = 1 - st(9000, 22000, R); h = h + wrap(GUL, X, Y, 14.0) * np.clip(s - 0.12, 0, 0.8) * (26 if alp else 17); wood = st(0.05, 0.14, s) * (st(2150, 1850, h) if alp else 1); h = h + wrap(CAN, X, Y, 3.6) * 3.0 * wood * far; b = None
        if town is not None and bld:
            B, C, hf, q = town; m = (np.abs(X) < hf - 10) & (np.abs(Y) < hf - 10); b = np.where(m, cv2.remap(B, ((X + hf) / q).astype(np.float32), ((Y + hf) / q).astype(np.float32), cv2.INTER_NEAREST), 0); h = h + b
        k = st(R0 * 0.9, 3600, R); return eye + np.where(h > eye, (h - eye) * v['ex'] * k, (h - eye) * v['ex']) - (1 - k) * R * 0.02, b      # 가까운 산은 게임의 땅이 맡는다: 자리에서 1.2 km 까지는 눈높이 아래로 눕혀 둔다
    n = W * SS; rr = R0 * np.exp(np.arange(0, math.log(58000 / R0), 0.0023)); br = (np.arange(n) + 0.5) / n * 2 * np.pi + math.radians(v['rot']); drop = rr / (2 * RE) * 0.87
    CH = 1024; Tm = []; hit = []
    for c in range(0, n, CH):
        b = br[c:c + CH, None]; X, Y = np.sin(b) * rr, np.cos(b) * rr; h, _ = full(X, Y, np.broadcast_to(rr, X.shape)); t = (h - eye) / rr - drop; t[h < 0.8 * v['ex']] = -1 if name in ('jeju', 'saemangeum') else t[h < 0.8 * v['ex']]; m = np.maximum.accumulate(t, axis=1); Tm.append(m[:, -1]); hit.append((m, None))
    top = max(0.035, float(np.max([q.max() for q in Tm])) * 1.02 + 0.002); y0 = -0.012; H = int(math.ceil((top - y0) * PXR / 16) * 16); ty = y0 + (np.arange(H * SS) + 0.5) / (H * SS) * (top - y0); print('  가장 높은 산', round(math.degrees(math.atan(top)), 1), '° · 그림', W, '×', H, flush=True)
    IM = np.zeros((H * SS, n, 3), np.float32); TR = np.zeros((H * SS, n), np.float32); LOW = np.zeros((H * SS, n), bool); el = math.radians(S['el']); sb = math.radians(v['az'] + v['rot']); sd = np.array([math.sin(sb) * math.cos(el), math.cos(sb) * math.cos(el), math.sin(el)]); Es, Ek = np.array(S['sun'], np.float32), np.array(S['sky'], np.float32); Ek = Ek * 0.55 + Ek.mean() * 0.45
    for ci, (m, _) in enumerate(hit):
        c = ci * CH; idx = np.stack([np.searchsorted(m[k], ty) for k in range(m.shape[0])]); sky = idx >= m.shape[1]; i1 = np.clip(idx, 0, m.shape[1] - 1); i0 = np.maximum(i1 - 1, 0); a0, a1 = np.take_along_axis(m, i0, 1), np.take_along_axis(m, i1, 1); f = np.where(i1 > i0, np.clip((ty - a0) / np.maximum(a1 - a0, 1e-9), 0, 1), 1); R = rr[i0] * (1 - f) + rr[i1] * f; b = br[c:c + CH, None]; X, Y = np.sin(b) * R, np.cos(b) * R
        if town is not None:      # 건물의 앞면: 두 자리 사이에서 솟았으면 뒤쪽(건물) 자리의 것으로 친다(땅과 섞이면 벽이 고드름처럼 갈라진다)
            B, _, hf, q = town; R1 = rr[i1]; X1, Y1 = np.sin(b) * R1, np.cos(b) * R1; bi = np.where((np.abs(X1) < hf - 10) & (np.abs(Y1) < hf - 10), cv2.remap(B, ((X1 + hf) / q).astype(np.float32), ((Y1 + hf) / q).astype(np.float32), cv2.INTER_NEAREST), 0); fr = (bi > 0) & (R1 * ty + eye > eye + (base(X1, Y1) - eye) * v['ex'] + 2); R = np.where(fr, R1, R); X, Y = np.sin(b) * R, np.cos(b) * R
        dl = np.clip(R * 0.00055, 4, 45); h, bl = full(X, Y, R); g0 = base(X, Y); hx, _ = full(X + dl, Y, R, False); hy, _ = full(X, Y + dl, R, False); hu, _ = full(X - dl, Y, R, False); hv, _ = full(X, Y - dl, R, False); nx, ny = -(hx - hu) / (2 * dl), -(hy - hv) / (2 * dl); l = np.sqrt(nx * nx + ny * ny + 1); nx, ny, nz = nx / l, ny / l, 1 / l
        slb = slG(X, Y); far = 1 - st(9000, 26000, R); can = wrap(CAN, X, Y, 3.6); p1, p2 = wrap(PAT, X, Y, 11.0), wrap(PA2, X, Y, 7.0); u = np.clip(0.5 + 0.5 * np.tanh((p1 * 0.75 + p2 * 0.75) * 0.9), 0, 0.9999); al = np.zeros(X.shape + (3,), np.float32); q = 0
        for col, w in pal['f']: k = np.clip(np.minimum(u - q, q + w - u) / 0.05 + 0.5, 0, 1); al += np.array(col, np.float32) * k[..., None]; q += w
        al *= (0.62 + 0.38 * np.clip(can * far + 0.6 * far, -0.6, 1.6) + 0.26 * (1 - far))[..., None]; deg = np.degrees(np.arctan(slb * 1.15)) + wrap(GUL, X, Y, 9.0) * 7 + p2 * 4; ao = 1 - 0.55 * np.clip(A[0](X, Y) / 14, -0.4, 1) - 0.45 * np.clip(A[1](X, Y) / 60, -0.4, 1) - 0.40 * np.clip(A[2](X, Y) / 240, -0.4, 1); ao = np.clip(ao, 0.22, 1.12)
        if alp:
            e = g0 + p1 * 90 + p2 * 50; k = st(1900, 2150, e); al = al * (1 - k[..., None]) + np.array(pal['field'], np.float32) * (0.8 + 0.25 * p2[..., None]) * k[..., None]; k = np.maximum(st(2350, 2700, e), st(*pal['rock'], deg)); rk = np.array(pal['rc'], np.float32) * (0.78 + 0.42 * wrap(GUL, X * 0.4, Y, 5.0) + 0.15 * p2)[..., None]; al = al * (1 - k[..., None]) + np.clip(rk, 0.03, 0.4) * k[..., None]
            k = st(2050, 2500, e + 260 * (A[1](X, Y) / 60)) * (1 - st(41, 50, deg - 3 * np.clip(ny if math.cos(sb) < 0 else -ny, -1, 1))); al = al * (1 - k[..., None]) + np.array((.80, .83, .88), np.float32) * k[..., None]
        else:
            k = st(*pal['rock'], deg)[..., None] * 0.9; al = al * (1 - k) + np.array(pal['rc'], np.float32) * (0.85 + 0.3 * p2[..., None]) * k; k = (1 - st(0.045, 0.085, slb))[..., None]; al = al * (1 - k) + np.array(pal['field'], np.float32) * (0.75 + 0.35 * p2[..., None]) * k
        bn = None
        if bl is not None:
            B, C, hf, q = town; on = (bl > 0) & ((h - eye) / v['ex'] + eye > g0 + 3)
            if on.any():
                gx = lambda dx, dy: cv2.remap(B, ((X + dx + hf) / q).astype(np.float32), ((Y + dy + hf) / q).astype(np.float32), cv2.INTER_NEAREST, borderMode=cv2.BORDER_REPLICATE); wx, wy = gx(-9, 0) - gx(9, 0), gx(0, -9) - gx(0, 9); wl = np.hypot(wx, wy) + 1e-3; zz = R * ty + eye; roof = zz > (h - 2.5); toV = np.stack([-np.sin(b) * np.ones_like(R), -np.cos(b) * np.ones_like(R)], -1); bad = (wl < 1) | (wx * toV[..., 0] + wy * toV[..., 1] < 0); wx = np.where(bad, toV[..., 0], wx / wl); wy = np.where(bad, toV[..., 1], wy / wl)
                cc = BC[np.minimum(cv2.remap(C, ((X + hf) / q).astype(np.float32), ((Y + hf) / q).astype(np.float32), cv2.INTER_NEAREST), 10)]; fl = 0.80 + 0.20 * (np.mod((zz - g0) / 3.0, 1) > 0.42); cc = cc * (fl + (1 - fl) * st(3500, 9000, R))[..., None]; o = on[..., None]; al = np.where(o, cc, al); nx, ny, nz = np.where(on, np.where(roof, 0, wx), nx), np.where(on, np.where(roof, 0, wy), ny), np.where(on, np.where(roof, 1, 0.05), nz); ao = np.where(on, np.clip(0.45 + (zz - g0) / 60, 0.45, 0.95), ao)
        nl = np.clip(nx * sd[0] + ny * sd[1] + nz * sd[2], 0, 1); sh = np.ones_like(R); zh = np.maximum(h, eye + R * ty)
        for k in range(18):
            s = 45 * 1.34 ** k; XX, YY = X + sd[0] / math.cos(el) * s, Y + sd[1] / math.cos(el) * s; q, _ = full(XX, YY, np.hypot(XX, YY), town is not None and s < 400); sh = np.minimum(sh, np.clip(0.5 + (zh + 3 + s * math.tan(el) - q) / (s * 0.05 + 8), 0, 1))
        lit = Es * (nl * (0.12 + 0.88 * sh))[..., None] + Ek * (ao * (0.55 + 0.45 * nz))[..., None] + np.array((.05, .06, .03), np.float32) * Es * 0.5 * ((1 - nz) * 0.5)[..., None]; L = al * lit / math.pi; o = ~sky; IM[:, c:c + CH][o.T] = L.transpose(1, 0, 2)[o.T]; TR[:, c:c + CH][o.T] = np.maximum(np.exp(-R / v['L']), 0.10).T[o.T]; LOW[:, c:c + CH] = (idx == 0).T
    f = LOW & (TR > 0)      # 가장 가까운 자리보다 아래(세로 줄무늬가 된다): 옆으로 넓게 고른 색으로
    if f.any(): w = f.astype(np.float32); q = cv2.blur(np.hstack([IM[:, -800:] * w[:, -800:, None], IM * w[..., None], IM[:, :800] * w[:, :800, None]]), (801, 1))[:, 800:-800] / np.maximum(cv2.blur(np.hstack([w[:, -800:], w, w[:, :800]]), (801, 1))[:, 800:-800], 1e-4)[..., None]; IM[f] = q[f]
    cov = (TR > 0).astype(np.float32); red = lambda a: a.reshape(H, SS, W, SS, -1).mean((1, 3)); C1 = red(cov)[..., 0]; I1 = red(IM * cov[..., None]) / np.maximum(C1, 1e-4)[..., None]; T1 = red(TR)[..., 0]
    for y in range(1, H): e = C1[y] < 0.004; I1[y][e] = cv2.GaussianBlur(I1[y - 1][None], (9, 1), 0)[0][e]      # 하늘 자리는 능선의 색을 위로 번지게 한다(줄어든 그림에서 가장자리가 검어지지 않게)
    k = float(np.percentile(I1[C1 > 0.5], 99.7)) * 1.05; x = np.clip(I1 / k, 0, 1); e = np.where(x < 0.0031308, x * 12.92, 1.055 * x ** (1 / 2.4) - 0.055); o = np.dstack([e, T1])[::-1]; p = os.path.join(OUT, name + '.webp'); Image.fromarray((o * 255 + 0.5).astype(np.uint8), 'RGBA').save(p, quality=80, method=6, alpha_quality=80, exact=True)
    print('  ', round(os.path.getsize(p) / 1e3), 'KB ·', round(time.time() - t0, 1), '초', flush=True); return dict(k=round(k, 4), y0=y0, y1=round(y0 + H / PXR, 5) if False else round(top, 5))
if __name__ == '__main__':
    for a in (sys.argv[2:] or V): json.dump(render(a), open(os.path.join(DEM, a + '.json'), 'w'))      # 여러 창에서 나눠 돌려도 되게 하나씩 적어 두고 모은다
    D = {a: json.load(open(os.path.join(DEM, a + '.json'))) for a in V if os.path.exists(os.path.join(DEM, a + '.json'))}; json.dump(D, open(os.path.join(OUT, 'range.json'), 'w'), separators=(',', ':'), sort_keys=True); print(D)
