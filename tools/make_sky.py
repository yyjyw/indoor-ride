# 하늘 사진(HDRI, 4K .hdr)을 게임용으로 바꾼다: 배경 그림(위쪽 절반, 해를 가운데로 돌림) + 해·하늘빛·안개색 수치
#   python tools/make_sky.py <원본 폴더> [이름 ...]   → assets/sky/<이름>.jpg, assets/sky/sky.json
# 밝기의 기준: 평평한 흰 땅이 받는 빛(햇빛 + 하늘빛)을 π 로 맞춘다 → 흰 땅의 밝기가 1. 배경 그림은 밝기를 k 로 나눠 감마 2.2 로 담는다.
import sys, os, json, math
import numpy as np, cv2
from PIL import Image
HERE = os.path.dirname(os.path.dirname(os.path.abspath(__file__))); OUT = os.path.join(HERE, 'assets', 'sky')
# 이름: [원본, 햇빛:하늘빛 비율(없으면 사진에서 잰 값), 하늘을 밝히는 배수, 채도, 해 높이(없으면 사진), {tint: 하늘에 곱하는 색, ex: 전체 밝기(해가 낮으면 볕을 받은 벽이 땅보다 훨씬 밝아서 줄인다), sun: 해의 색, cap: 배경 그림에서 이보다 밝은 곳을 부드럽게 누른다(해 둘레의 노을빛이 하얗게 날아가지 않게)}]
SKY = {
  'day':     ['kloofendal_48d_partly_cloudy', None, 1.0, 0.86, None],
  'spring':  ['farm_field', 2.4, 1.0, 1.05, None],
  'clear':   ['rocky_ridge', 3.0, 1.0, 0.95, 42],
  'coast':   ['table_mountain_1', 3.0, 1.0, 0.9, 40],
  'breeze':  ['wasteland_clouds', 2.9, 1.0, 1.0, 42, dict(tint=[1.0, 0.985, 1.06])],
  'soft':    ['kloofendal_38d_partly_cloudy', 2.2, 1.0, 1.1, None],
  'morning': ['kloppenheim_06', 1.6, 1.0, 1.0, 17],
  'noon':    ['sunflowers', 2.8, 1.0, 1.25, 56, dict(tint=[0.96, 1.0, 1.10])],
  'sunset':  ['belfast_sunset', 0.72, 1.0, 1.25, 10, dict(ex=0.70, sun=[1.0, 0.72, 0.50], cap=1.1)],
  'rain':    ['overcast_soil', 0.10, 1.0, 0.45, 50, dict(tint=[0.96, 1.0, 1.05], ex=0.80)],
  'fog':     ['kloofendal_misty_morning', 0.32, 1.0, 0.6, 34, dict(ex=0.92)],
  'dusk':    ['evening_road_01', 'night', 1.0, 1.5, 0.050],      # 해가 진 뒤: 햇빛이 없고, 하늘만으로 밝힌 흰 땅의 밝기가 마지막 값이다(가로등 바로 밑 = 0.4 안팎)
}
L = np.array([0.2126, 0.7152, 0.0722])
def load(p):
    im = cv2.imdecode(np.fromfile(p, np.uint8), cv2.IMREAD_UNCHANGED); return im[:, :, ::-1].astype(np.float32)
def grid(h, w):
    el = math.pi / 2 - (np.arange(h) + 0.5) / h * math.pi; az = (np.arange(w) + 0.5) / w * 2 * math.pi - math.pi      # 가운데 열 = 방위 0
    D = np.stack([np.cos(el)[:, None] * np.sin(az)[None], np.repeat(np.sin(el)[:, None], w, 1), -np.cos(el)[:, None] * np.cos(az)[None]], -1).astype(np.float32)      # 방위 0 = −z, 오른쪽 +
    return el, D, (np.cos(el) * (math.pi / h) * (2 * math.pi / w)).astype(np.float32)
def sh9(D, im, dw):      # three.js LightProbe 와 같은 순서의 구면 조화 계수(빛의 세기)
    x, y, z = D[..., 0], D[..., 1], D[..., 2]; B = [0.282095 * np.ones_like(x), 0.488603 * y, 0.488603 * z, 0.488603 * x, 1.092548 * x * y, 1.092548 * y * z, 0.315392 * (3 * z * z - 1), 1.092548 * x * z, 0.546274 * (x * x - y * y)]
    return [[float((im[..., c] * b * dw[:, None]).sum()) for c in range(3)] for b in B]
def dusk(name, src):
    f, _, gain, sat, lv = SKY[name]; im = load(os.path.join(src, f + '_puresky_4k.hdr')); h, w = im.shape[:2]; lo = cv2.resize(im, (1024, 512), interpolation=cv2.INTER_AREA); el, D, dw = grid(512, 1024); up = np.maximum(np.sin(el), 0)[:, None] * dw[:, None]
    band = (np.degrees(el) > 1) & (np.degrees(el) < 10); ix = int(np.argmax(cv2.GaussianBlur(np.concatenate([(lo @ L)[band].mean(0)] * 3)[None].astype(np.float32), (0, 0), 40)[0][1024:2048])); im = np.roll(im, w // 2 - int((ix + 0.5) / 1024 * w), 1); lo = np.roll(lo, 512 - ix, 1)      # 노을이 남은 쪽을 가운데로
    # 도시의 불빛이 낮은 하늘에 번진 것: 지평선으로 갈수록 붉은 주황
    def glow(a, e): return a * np.array([0.78, 0.92, 1.30]) + np.exp(-np.maximum(e, 0) / math.radians(5.5))[:, None, None] * np.array([0.72, 0.34, 0.15]) * float(np.median(lo[:256] @ L)) * 1.0
    e4 = math.pi / 2 - (np.arange(h) + 0.5) / h * math.pi; im = glow(im, e4); lo = glow(lo, el); G = (lo @ L)[..., None]; sky = np.maximum(G + (lo - G) * sat, 0); es = (sky * up[..., None]).sum((0, 1)); N = lv * math.pi / float(es @ L); sky *= N; es = es * N
    gnd = np.array([0.030, 0.023, 0.016]); full = np.where((np.sin(el) > 0)[:, None, None], sky, gnd); sh = sh9(D, full, dw)      # 아래쪽: 불빛을 받은 길과 가게 앞
    b2 = (np.degrees(el) > 1.5) & (np.degrees(el) < 11); hz = sky[b2].mean(0); hz = np.concatenate([hz, hz, hz]); hz = cv2.GaussianBlur(hz[None].astype(np.float32), (0, 0), 46)[0][1024:2048]; hz = cv2.resize(hz[None], (32, 1), interpolation=cv2.INTER_AREA)[0]
    y1 = int(h * 96 / 180); G = (im @ L)[..., None]; big = (np.maximum(G + (im - G) * sat, 0) * N)[:y1]; top = float(np.percentile(sky[:256] @ L, 99.9)) * 1.5; rng = np.random.default_rng(1); u = np.clip(big / top, 0, 1) ** (1 / 2.2) * 255 + rng.random(big.shape[:2] + (1,)) - 0.5
    Image.fromarray(np.clip(u + 0.5, 0, 255).astype(np.uint8)).save(os.path.join(OUT, name + '.jpg'), quality=86, subsampling=0, optimize=True)
    d = dict(el=70, k=round(top, 5), sun=[0, 0, 0], sky=[round(float(v), 5) for v in es], sh=[[round(v, 5) for v in q] for q in sh], hz=[[round(float(v), 5) for v in q] for q in hz]); print(name, '밤', d['sky'], 'k', d['k'], 'hz', d['hz'][0], d['hz'][16], os.path.getsize(os.path.join(OUT, name + '.jpg')) // 1000, 'KB', flush=True); return d
def make(name, src):
    if SKY[name][1] == 'night': return dusk(name, src)
    f, ratio, gain, sat, sel = SKY[name][:5]; op = SKY[name][5] if len(SKY[name]) > 5 else {}; im = load(os.path.join(src, f + '_puresky_4k.hdr')) * np.array(op.get('tint', [1, 1, 1]), np.float32); h, w = im.shape[:2]
    lo = cv2.resize(im, (1024, 512), interpolation=cv2.INTER_AREA); lum = lo @ L; iy, ix = np.unravel_index(np.argmax(cv2.GaussianBlur(lum, (0, 0), 3)), lum.shape)
    im = np.roll(im, w // 2 - int((ix + 0.5) / 1024 * w), 1); lo = np.roll(lo, 512 - ix, 1); el, D, dw = grid(512, 1024); e0 = 90 - (iy + 0.5) / 512 * 180; ang = np.degrees(np.arccos(np.clip(D @ D[iy, 512], -1, 1))); up = np.maximum(np.sin(el), 0)[:, None] * dw[:, None]
    ring = lo[(ang > 6) & (ang < 9)]; base = np.median(ring, 0); near = ang <= 6; sun = (np.maximum(lo - base, 0) * (dw[:, None] * near)[..., None]).sum((0, 1)); sky = lo.copy(); sky[near] = np.minimum(sky[near], base * 1.5)      # 해를 떼어 낸 하늘
    g = (sky @ L)[..., None]; sky = np.maximum(g + (sky - g) * sat, 0) * gain; es = (sky * up[..., None]).sum((0, 1)); s1 = math.sin(math.radians(sel or e0)); meas = float(sun @ L) * math.sin(math.radians(max(e0, 1))) / float(es @ L)
    k = ratio if ratio is not None else meas; warm = np.array([1.0, 0.955, 0.885]) if (sel or e0) > 30 else np.array([1.0, 0.86, 0.68]); sc = sun / max(sun.max(), 1e-9) if ratio is None else warm; sc = np.array(op['sun']) if 'sun' in op else sc * 0.5 + warm * 0.5; E = sc / float(sc @ L) * (k * float(es @ L)) / s1      # 해를 마주 본 면이 받는 빛
    N = math.pi * op.get('ex', 1.0) / (float(E @ L) * s1 + float(es @ L)); E = E * N; sky *= N; es = es * N
    # 땅에서 되비치는 빛: 아래쪽 반구를 풀·흙의 평균 반사로 채운다
    gnd = (E * s1 + es) / math.pi * np.array([0.115, 0.125, 0.075]); full = np.where((np.sin(el) > 0)[:, None, None], sky, gnd); sh = sh9(D, full, dw)
    # 안개색(먼 공기의 빛): 방위마다 낮은 하늘(2~14도)의 평균을 넓게 흐린 것
    band = (np.degrees(el) > 2) & (np.degrees(el) < 14); hz = sky[band].mean(0); hz = np.concatenate([hz, hz, hz]); hz = cv2.GaussianBlur(hz[None].astype(np.float32), (0, 0), 46)[0][1024:2048]; hz = cv2.resize(hz[None], (32, 1), interpolation=cv2.INTER_AREA)[0]
    # 배경 그림: 위 90도 ~ 아래 6도
    big = im.astype(np.float32); G = (big @ L)[..., None]; big = np.maximum(G + (big - G) * sat, 0) * (gain * N); y1 = int(h * 96 / 180); big = big[:y1]; top = float(np.percentile(sky[:256] @ L, 99.8)) * 1.35
    if 'cap' in op: l = (big @ L)[..., None]; big = big / (1 + np.maximum(l - 0.35, 0) / op['cap']); top = float(np.percentile(big @ L, 99.8)) * 1.25; sky = sky / (1 + np.maximum((sky @ L)[..., None] - 0.35, 0) / op['cap'])
    rng = np.random.default_rng(1); u = np.clip(big / top, 0, 1) ** (1 / 2.2) * 255 + rng.random(big.shape[:2] + (1,)) - 0.5
    Image.fromarray(np.clip(u + 0.5, 0, 255).astype(np.uint8)).save(os.path.join(OUT, name + '.jpg'), quality=86, subsampling=0, optimize=True)
    d = dict(el=round(sel or e0, 2), k=round(top, 4), sun=[round(float(v), 4) for v in E], sky=[round(float(v), 4) for v in es], sh=[[round(v, 4) for v in r] for r in sh], hz=[[round(float(v), 4) for v in r] for r in hz]); print(f"{name:8s} 해 {d['el']:.0f}도(사진 {e0:.0f}) 햇빛:하늘 사진 {meas:.2f} → {k:.2f} · 해 {d['sun']} 하늘 {d['sky']} · k {top:.2f} · {os.path.getsize(os.path.join(OUT, name + '.jpg')) / 1e3:.0f} KB", flush=True); return d
if __name__ == '__main__':
    src = sys.argv[1]; J = os.path.join(HERE, 'tools', 'sky.json'); A = json.load(open(J, encoding='utf-8')) if os.path.exists(J) else {}
    for n in sys.argv[2:] or SKY: A[n] = make(n, src)
    json.dump(A, open(J, 'w', encoding='utf-8', newline='\n'), separators=(',', ':'))
