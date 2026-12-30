# 그림판의 윤곽: 알파가 있는 곳만 사다리꼴 K 개로 덮는다(넓이가 가장 작게). 네모 판의 빈 곳까지 칠했다 버리는 낭비를 줄인다. make_data.py 가 부른다
import os, glob
import numpy as np
from PIL import Image


def ends(v, th=0.10, pad=0.012):      # 줄마다의 왼쪽 끝과 오른쪽 끝(0~1, 조금 넉넉히). v: H×W 알파
    H, W = v.shape; m = v > th; L = np.full(H, np.inf); R = np.full(H, -np.inf); py = max(1, round(pad * H))
    for y in range(H):
        x = np.where(m[y])[0]
        if len(x): L[y] = x[0] / W; R[y] = (x[-1] + 1) / W
    a = np.array([L[max(0, y - py):y + py + 1].min() for y in range(H)]); b = np.array([R[max(0, y - py):y + py + 1].max() for y in range(H)]); ok = np.isfinite(a)
    return np.where(ok, np.clip(a - pad, 0, 1), np.nan), np.where(ok, np.clip(b + pad, 0, 1), np.nan)


def edge(y, x, a, b):      # 점들을 모두 덮는 직선의 두 끝 값(높이 a 와 b 에서, 1 을 넘지 않게). 가운데 높이에서 가장 안쪽으로 붙는 것
    H = []; mid = (a + b) / 2
    for p in zip(y, x):
        while len(H) > 1 and (H[-1][0] - H[-2][0]) * (p[1] - H[-2][1]) - (H[-1][1] - H[-2][1]) * (p[0] - H[-2][0]) >= 0: H.pop()
        H.append(p)
    k, c = 0.0, max(p[1] for p in H)
    for p, q in zip(H, H[1:]):
        if p[0] <= mid <= q[0] and q[0] > p[0]: k = (q[1] - p[1]) / (q[0] - p[0]); c = p[1] - k * p[0]; break
    va, vb = k * a + c, k * b + c
    if va > 1 and vb > 1: return 1.0, 1.0
    if va > 1: return 1.0, max(1 + (r - 1) * (b - a) / (t - a) for t, r in zip(y, x) if t > a)
    if vb > 1: return max(1 + (r - 1) * (b - a) / (b - t) for t, r in zip(y, x) if t < b), 1.0
    return va, vb


def slabs(L, R, K, N=36):
    H = len(L); ok = np.isfinite(L); y0 = int(np.argmax(ok)); y1 = H - int(np.argmax(ok[::-1])); c = np.unique(np.round(np.linspace(y0, y1, N + 1)).astype(int)); n = len(c) - 1; C = {}
    for i in range(n):
        for j in range(i + 1, n + 1):
            a, b = c[i], c[j]; ys = np.concatenate([np.arange(a, b), np.arange(a + 1, b + 1)]) / H; o = np.argsort(ys, kind='stable'); ys = ys[o]; r = np.concatenate([R[a:b]] * 2)[o]; l = np.concatenate([L[a:b]] * 2)[o]; f = np.isfinite(r)
            if not f.any(): C[i, j] = (0, None); continue
            r0, r1 = edge(ys[f], r[f], a / H, b / H); l0, l1 = edge(ys[f], 1 - l[f], a / H, b / H); C[i, j] = ((r0 + r1 + l0 + l1 - 2) / 2 * (b - a) / H, (a / H, b / H, 1 - l0, r0, 1 - l1, r1))
    B = [[1e9] * (n + 1) for _ in range(K + 1)]; P = [[0] * (n + 1) for _ in range(K + 1)]; B[0][0] = 0
    for k in range(1, K + 1):
        for j in range(1, n + 1):
            for i in range(j):
                v = B[k - 1][i] + C[i, j][0]
                if v < B[k][j]: B[k][j] = v; P[k][j] = i
    j = n; out = []
    for k in range(K, 0, -1): i = P[k][j]; out.append(C[i, j][1]); j = i
    return B[K][n], out[::-1]


def trees(folder, K=2):
    out = {}
    for f in sorted(glob.glob(os.path.join(folder, '*f.webp'))):      # <이름>f.webp = 여덟 방향에서 찍은 나무가 옆으로 나란한 그림. 여덟 방향을 합친 윤곽을 쓴다
        a = np.asarray(Image.open(f).convert('RGBA'))[:, :, 3].astype(np.float32) / 255; H, W = a.shape
        if W != H * 8: continue
        w, s = slabs(*ends(a.reshape(H, 8, W // 8).max(1)), K); out[os.path.basename(f)[:-6]] = [[round(float(x), 3) for x in q] for q in s if q]; print('윤곽', os.path.basename(f), round(w, 2))
    return out
