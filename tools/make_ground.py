# 땅 질감(촬영본) → assets/ground/<이름>.webp (빨강·초록·파랑 = 색, 투명도 = 0.35 + 0.65 × 높낮이). 사방이 이어진다
#   python tools/make_ground.py <원본 폴더(ph, acg 가 든 곳)> [이름 ...]
# 그늘(움푹한 곳)을 색에 구워 넣고, 한 장 안의 큰 얼룩은 덜어 내(되풀이가 눈에 띄지 않게) 평균 밝기를 M 으로 맞춘다. 앱이 1/M 을 곱하고 코스의 풀색을 입힌다
import sys, os, glob, json
import numpy as np, cv2
from PIL import Image
HERE = os.path.dirname(os.path.dirname(os.path.abspath(__file__))); OUT = os.path.join(HERE, 'assets', 'ground'); M = 0.22
# 이름: [원본, 큰 얼룩을 덜어 내는 정도, 그늘 세기, 채도, 저장 품질]
L = {
  'grass': ['acg/Grass004', 0.8, 1.0, 0.85, 80], 'lawn': ['acg/Grass001', 0.8, 1.0, 0.75, 80], 'weeds': ['acg/Ground037', 0.55, 1.0, 0.9, 80], 'floor': ['ph/forrest_ground_01', 0.6, 1.0, 1.0, 80],
  'leaves': ['ph/forest_leaves_02', 0.6, 1.0, 0.95, 80], 'litter': ['ph/forest_leaves_04', 0.6, 1.0, 0.8, 80], 'sand': ['ph/gravelly_sand', 0.7, 1.0, 0.7, 80], 'gravel': ['ph/rocks_ground_01', 0.7, 1.0, 0.7, 80],
  'asphalt': ['acg/Asphalt031', 0.9, 0.8, 0.25, 82], 'asphalt2': ['acg/Asphalt015', 0.9, 0.8, 0.12, 82], 'concrete': ['ph/asphalt_04', 0.7, 0.6, 0.35, 80],
  'rock': ['ph/rock_face_03', 0.55, 1.0, 0.45, 80], 'cliff': ['ph/aerial_rocks_02', 0.4, 1.0, 0.8, 80], 'snow': ['ph/snow_02', 0.8, 0.6, 0.6, 80], 'meadow': ['ph/aerial_grass_rock', 0.0, 0.5, 0.75, 80]
}
def rd(p, g=False):
    a = np.asarray(Image.open(p).convert('L' if g else 'RGB').resize((1024, 1024), Image.LANCZOS)).astype(np.float32) / 255; return a
def pick(d, *ks):
    for k in ks:
        for f in sorted(glob.glob(d + '/*')):
            if k in os.path.basename(f).lower(): return f
def blur(a, s): return cv2.GaussianBlur(np.concatenate([np.concatenate([a] * 3, 0)] * 3, 1), (0, 0), s)[1024:2048, 1024:2048]
def make(n, src):
    f, flat, dep, sat, q = L[n]; d = os.path.join(src, f); c = rd(pick(d, 'color', 'diffuse', 'diff_')) ** 2.2; ao = pick(d, 'ambientocclusion', 'ao'); ao = rd(ao, True) if ao else np.ones((1024, 1024), np.float32); h = rd(pick(d, 'displacement', 'disp'), True)
    lo, hi = np.percentile(h, [1, 99]); h = np.clip((h - lo) / max(1e-4, hi - lo), 0, 1); fine = np.clip(0.5 + (h - blur(h, 14)) * 1.6, 0, 1); lum = c @ np.array([0.2126, 0.7152, 0.0722], np.float32)
    b = np.stack([blur(c[..., k], 60) for k in range(3)], -1); mean = c.mean((0, 1)); c = c * (1 + flat * (mean / np.maximum(b, 1e-4) - 1)); g = (c @ np.array([0.2126, 0.7152, 0.0722], np.float32))[..., None]; c = np.maximum(g + (c - g) * sat, 0)
    c = c * ((ao ** 1.3) * (0.62 + 0.76 * fine) ** 1.0)[..., None] ** dep; c *= M / float((c @ np.array([0.2126, 0.7152, 0.0722], np.float32)).mean())
    im = np.dstack([np.clip(c, 0, 1) ** (1 / 2.2), 0.35 + 0.65 * h]); p = os.path.join(OUT, n + '.webp'); Image.fromarray((im * 255 + 0.5).astype(np.uint8), 'RGBA').save(p, quality=q, method=5, alpha_quality=70, exact=True)
    m = c.mean((0, 1)); json.dump([round(float(x), 4) for x in m], open(os.path.join(HERE, 'tools', 'means', n + '.json'), 'w')); print(f"{n:7s} {os.path.getsize(p) / 1e3:.0f} KB · 평균 색(반사율) {m[0]:.3f} {m[1]:.3f} {m[2]:.3f} · 1 을 넘는 화소 {(c.max(-1) > 1).mean() * 100:.2f}%", flush=True)
# 길 전체의 얼룩(8.84×24 m, 1024×2048): 촬영한 노면 세 장을 이어 붙이고 덧씌운 자리·바퀴 자국을 넣는다. 평균은 가운데 회색(앱이 길 색 위에 overlay 로 얹는다)
def road(src, n, tiles, patch, crack):
    g = lambda k: rd(pick(os.path.join(src, 'acg/' + k), 'color')) ** 2.2; T = [g(k) for k in tiles]; H = 2048; out = np.zeros((H, 1024, 3), np.float32); wt = np.zeros((H, 1, 1), np.float32); L3 = H // 3 + 1; f = 90; rs = np.random.RandomState(7)
    for i, t in enumerate(T):
        t = np.roll(t / t.mean((0, 1)), (rs.randint(1024), rs.randint(1024)), (0, 1)); t = t[:, ::-1] if i & 1 else t; t = cv2.resize(t, (1024, 1024 * L3 // 1024 + 2 * f)) if False else np.concatenate([t, t], 0)[:L3 + 2 * f]
        w = np.minimum(1, np.minimum(np.arange(1, len(t) + 1), np.arange(len(t), 0, -1)) / (2.0 * f))[:, None, None].astype(np.float32); ix = (np.arange(len(t)) + i * L3 - f) % H; out[ix] += t * w; wt[ix] += w
    out /= wt; X = lambda m: int((m + 4.42) / 8.84 * 1024); V = H / 24
    if patch:      # 덧씌운 자리: 네모로 잘라 새로 깐 아스팔트, 가장자리는 검은 타르
        for k, (x, y, w, h, v) in enumerate(patch):
            x0, x1, y0, y1 = X(x), X(x + w), int(y * V), int((y + h) * V); q = g('Road015A'); q = q / q.mean((0, 1)); m = np.zeros((H, 1024), np.float32); m[y0:y1, x0:x1] = 1; nx = cv2.resize(rs.rand(H // 24, 1024 // 24).astype(np.float32), (1024, H), interpolation=cv2.INTER_CUBIC) - 0.5
            d = cv2.GaussianBlur(m, (0, 0), 3.5) + nx * 0.22; m2 = np.clip((d - 0.5) * 9 + 0.5, 0, 1)[..., None]; e = np.exp(-((d - 0.5) / 0.13) ** 2)[..., None]; out = out * (1 - m2) + np.concatenate([q, q], 0) * v * m2; out *= 1 - 0.55 * e * (cv2.resize(rs.rand(H // 40, 1024 // 40).astype(np.float32), (1024, H), interpolation=cv2.INTER_CUBIC)[..., None] * 0.7 + 0.45).clip(0, 1)
    for k in range(crack):      # 갈라진 금
        x, y, dx = rs.rand() * 6.4 - 3.2, rs.rand() * 24, (rs.rand() - 0.5) * 0.05; P = []
        for _ in range(rs.randint(20, 90)): dx += (rs.rand() - 0.5) * 0.045; dx *= 0.93; x += dx + (rs.rand() - 0.5) * 0.035; y += 0.05 + rs.rand() * 0.05; P.append((X(x), y * V))
        lay = np.zeros((H, 1024), np.uint8)
        for o in (0, -H): cv2.polylines(lay, [np.array([(a, b + o) for a, b in P], np.float32).round().astype(np.int32)], False, 255, 1 + (k % 3 == 0), cv2.LINE_AA)
        out *= 1 - 0.62 * (cv2.GaussianBlur(lay, (0, 0), 0.7) / 255.0)[..., None].astype(np.float32)
    xs = (np.arange(1024) + 0.5) / 1024 * 8.84 - 4.42; tr = sum(np.exp(-((xs - m) / 0.30) ** 2) for m in (-2.45, -0.95, 0.95, 2.45)); oil = sum(np.exp(-((xs - m) / 0.35) ** 2) for m in (-1.7, 1.7)); out *= (1 + 0.07 * tr - 0.06 * oil)[None, :, None].astype(np.float32)      # 바퀴가 다져 번들거리는 자리와 그 사이의 기름때
    big = cv2.resize(rs.rand(12, 4).astype(np.float32), (1024, H), interpolation=cv2.INTER_CUBIC); big = np.concatenate([big[H // 2:], big[:H // 2]]); out *= 1 + (big[..., None] - 0.5) * 0.10
    lum = out @ np.array([0.2126, 0.7152, 0.0722], np.float32); out = lum[..., None] + (out - lum[..., None]) * 0.6; out = np.clip(out / lum.mean() * 0.2159, 0, 1) ** (1 / 2.2); p = os.path.join(HERE, 'assets', 'ground', n + '.webp'); Image.fromarray((out * 255 + 0.5).astype(np.uint8)).save(p, quality=82, method=5); print(n, round(os.path.getsize(p) / 1e3), 'KB')
if __name__ == '__main__':
    os.makedirs(OUT, exist_ok=True); os.makedirs(os.path.join(HERE, 'tools', 'means'), exist_ok=True)
    for n in sys.argv[2:] or list(L) + ['road1', 'road2']:
        if n == 'road1': road(sys.argv[1], n, ['Road012A', 'Road015A', 'Road012A'], [(-3.3, 14.2, 1.5, 4.2, 0.86)], 5)
        elif n == 'road2': road(sys.argv[1], n, ['Road012B', 'Road015A', 'Road013A'], [(-3.4, 2.2, 2.6, 5.1, 0.80), (0.7, 11.5, 1.1, 7.6, 0.90), (-2.1, 18.4, 1.3, 1.9, 0.78)], 15)
        else: make(n, sys.argv[1])
