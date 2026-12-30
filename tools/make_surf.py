# 벽·지붕·보도의 촬영 재질(ambientCG, CC0) → assets/surf/<이름>.webp (1024×512: 왼쪽 = 색, 오른쪽 = 요철: 빨강·초록 = 법선 x·y, 파랑 = 높낮이)
#   python tools/make_surf.py <원본 폴더(acg 가 든 곳)> [이름 ...]
# 색은 평균 밝기를 0.2 로 맞추고 틈의 그늘을 구워 넣는다. 앱이 1/0.2 를 곱하고 건물마다의 칠 색을 입힌다. 사방이 이어진다
import sys, os, glob
import numpy as np, cv2
from PIL import Image
HERE = os.path.dirname(os.path.dirname(os.path.abspath(__file__))); OUT = os.path.join(HERE, 'assets', 'surf'); M = 0.2; PX = 512
# 이름: [원본, 큰 얼룩을 덜어 내는 정도, 틈의 그늘, 높낮이로 넣는 명암, 채도, 요철 세기]
L = {
  'giwa': ['RoofingTiles013A', .8, 1.6, .55, .3, 1.0], 'metal': ['CorrugatedSteel005', .5, .5, .30, .3, 1.0], 'stone': ['Bricks075A', .4, 1.2, .25, .8, 1.0], 'plank': ['Planks023A', .4, 1.4, .1, .8, 1.4],
  'siding': ['WoodSiding008', .5, 1.2, .35, .7, 1.0], 'plaster': ['PaintedPlaster017', .3, 1.0, .1, 1.0, 1.6], 'straw': ['ThatchedRoof001A', .4, 1.0, .35, .9, 1.0], 'conc': ['Concrete046', .35, 1.0, .1, .7, 1.2],
  'shingle': ['RoofingTiles003', .6, 1.0, .45, .5, 1.0], 'brick': ['Bricks101', .3, 1.0, .2, .9, 1.0], 'brickd': ['Bricks058', .3, .8, .1, 1.0, 1.0], 'tilew': ['Tiles133A', .5, 1.0, .05, .6, 1.0],
  'tiles': ['Tiles136A', .4, 1.0, .05, .9, 1.0], 'beige': ['Tiles143', .3, 1.0, .1, .8, 1.0], 'granite': ['Granite002A', .2, .3, 0, 1.0, .5], 'slab': ['Tiles138', .3, 1.0, .15, .8, 1.0],
  'pave': ['PavingStones146', .5, 1.2, .2, .6, 1.0], 'pave2': ['PavingStones128', .2, 1.0, .15, .8, 1.0], 'tactile': ['TactilePaving003', .6, 1.0, .25, .9, 1.0]
}
def rd(d, k, g=False):
    f = [x for x in sorted(glob.glob(d + '/*.jpg')) if k in os.path.basename(x).lower()]
    if not f: return None
    im = Image.open(f[0]).convert('L' if g else 'RGB'); w, h = im.size
    if w > h: im = im.resize((1024, 1024 * h // w), Image.LANCZOS); a = np.concatenate([np.asarray(im)] * (w // h), 0)      # 가로로 긴 것은 위아래로 되풀이해 정사각형으로
    else: a = np.asarray(im.resize((1024, 1024), Image.LANCZOS))
    return a.astype(np.float32) / 255
def blur(a, s): return cv2.GaussianBlur(np.concatenate([np.concatenate([a] * 3, 0)] * 3, 1), (0, 0), s)[1024:2048, 1024:2048]
def half(a): return cv2.resize(a, (PX, PX), interpolation=cv2.INTER_AREA)
def make(n, src):
    f, flat, dep, sh, sat, nk = L[n]; d = os.path.join(src, 'acg', f); c = rd(d, 'color') ** 2.2; ao = rd(d, 'ambientocclusion', True); h = rd(d, 'displacement', True); nr = rd(d, 'normalgl') * 2 - 1; W = np.array([0.2126, 0.7152, 0.0722], np.float32)
    ao = np.ones((1024, 1024), np.float32) if ao is None else ao; lo, hi = np.percentile(h, [1, 99]); h = np.clip((h - lo) / max(1e-4, hi - lo), 0, 1)
    b = np.stack([blur(c[..., k], 70) for k in range(3)], -1); mean = c.mean((0, 1)); c = c * (1 + flat * (mean / np.maximum(b, 1e-4) - 1)); g = (c @ W)[..., None]; c = np.maximum(g + (c - g) * sat, 0)
    c = c * (ao ** dep * (1 - sh + 2 * sh * h))[..., None]; c = half(c); c *= M / float((c @ W).mean()); nx = half(nr); nx[..., :2] *= nk; nx /= np.maximum(np.linalg.norm(nx, axis=-1, keepdims=True), 1e-4)
    im = np.concatenate([np.clip(c, 0, 1) ** (1 / 2.2), np.dstack([nx[..., 0] * 0.5 + 0.5, nx[..., 1] * 0.5 + 0.5, half(h)])], 1); p = os.path.join(OUT, n + '.webp'); Image.fromarray((im * 255 + 0.5).astype(np.uint8)).save(p, quality=84, method=5)
    m = c.mean((0, 1)); print(f"{n:8s} {os.path.getsize(p) / 1e3:.0f} KB · 색 비율 {m[0] / M:.2f} {m[1] / M:.2f} {m[2] / M:.2f} · 넘친 화소 {(c.max(-1) > 1).mean() * 100:.2f}%", flush=True)
if __name__ == '__main__':
    os.makedirs(OUT, exist_ok=True)
    for n in sys.argv[2:] or L: make(n, sys.argv[1])
