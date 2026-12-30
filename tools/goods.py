# 길가의 물건(차·동물·시설물·배): 내려받은 모델 → assets/goods     python tools/goods.py <원본 폴더(이름/m.glb)> cars|street|cow|sheep|horse|heron|boats
#   환경변수 MESHOPT = meshoptimizer 폴더(node 로 삼각형을 줄인다). 원본과 지은이는 README 의 목록에 있다
#   모델마다 재질 이름으로 할 일을 고른다: 쓸 그림(묶음 그림 한 장의 칸)·색·거칠기·쇠붙이 정도·갈래(1 등불 2 유리 3 버스 안 불빛 4 전광판)·칠할 자리(1~3)
import sys, os, json, struct, io, re, subprocess, tempfile, hashlib
import numpy as np
from PIL import Image, ImageDraw, ImageFont, ImageFilter
HERE = os.path.dirname(os.path.dirname(os.path.abspath(__file__))); OUT = os.path.join(HERE, 'assets', 'goods'); SRC = sys.argv[1] if len(sys.argv) > 1 else ''
CT = {5120: np.int8, 5121: np.uint8, 5122: np.int16, 5123: np.uint16, 5125: np.uint32, 5126: np.float32}; NC = {'SCALAR': 1, 'VEC2': 2, 'VEC3': 3, 'VEC4': 4, 'MAT4': 16}

def load(name):      # GLB → [{ name, mat, col, im(그림 번호), pos, nrm, uv, idx }] (세계 좌표), 그림 목록
    b = open(os.path.join(SRC, name, 'm.glb'), 'rb').read(); n = struct.unpack('<I', b[12:16])[0]; j = json.loads(b[20:20 + n]); B = memoryview(b)[20 + n + 8:]
    def acc(i):
        a = j['accessors'][i]; v = j['bufferViews'][a['bufferView']]; t = CT[a['componentType']]; c = NC[a['type']]; o = v.get('byteOffset', 0) + a.get('byteOffset', 0); st = v.get('byteStride', 0); w = np.dtype(t).itemsize * c
        r = np.lib.stride_tricks.as_strided(np.frombuffer(B, np.uint8, offset=o, count=st * (a['count'] - 1) + w), (a['count'], w), (st, 1)).copy().view(t).reshape(-1, c) if st and st != w else np.frombuffer(B, t, offset=o, count=a['count'] * c).reshape(-1, c)
        return r.astype(np.float64) / np.iinfo(t).max if a.get('normalized') else r.astype(np.float64) if t == np.float32 else r
    ims = lambda i: Image.open(io.BytesIO(B[j['bufferViews'][j['images'][i]['bufferView']].get('byteOffset', 0):][:j['bufferViews'][j['images'][i]['bufferView']]['byteLength']])); out = []
    def quat(q): x, y, z, w = q; return np.array([[1 - 2 * (y * y + z * z), 2 * (x * y - z * w), 2 * (x * z + y * w)], [2 * (x * y + z * w), 1 - 2 * (x * x + z * z), 2 * (y * z - x * w)], [2 * (x * z - y * w), 2 * (y * z + x * w), 1 - 2 * (x * x + y * y)]])
    skins = []; world = {}
    def walk(k, M):
        d = j['nodes'][k]; L = np.eye(4)
        if 'matrix' in d: L = np.array(d['matrix']).reshape(4, 4).T
        else: L[:3, :3] = quat(d.get('rotation', [0, 0, 0, 1])) * np.array(d.get('scale', [1, 1, 1])); L[:3, 3] = d.get('translation', [0, 0, 0])
        W = world[k] = M @ L
        for c in d.get('children', []): walk(c, W)
    for r in j['scenes'][j.get('scene', 0)]['nodes']: walk(r, np.eye(4))
    for k, W in world.items():
        d = j['nodes'][k]
        if 'mesh' not in d: continue
        for p in j['meshes'][d['mesh']]['primitives']:
            if p.get('mode', 4) not in (4, 5): continue
            A = p['attributes']; P = acc(A['POSITION']); N = acc(A['NORMAL']) if 'NORMAL' in A else None; m = j['materials'][p['material']] if 'material' in p else {}; g = m.get('pbrMetallicRoughness', {}); I = acc(p['indices']).reshape(-1).astype(np.int64) if 'indices' in p else np.arange(len(P))
            if p.get('mode', 4) == 5: I = np.array([[I[i], I[i + 1 + (i & 1)], I[i + 2 - (i & 1)]] for i in range(len(I) - 2)])
            I = I.reshape(-1, 3)
            if 'skin' in d and 'JOINTS_0' in A:      # 뼈가 든 모델은 처음 자세로 굳힌다
                s = j['skins'][d['skin']]; IB = acc(s['inverseBindMatrices']).reshape(-1, 4, 4).transpose(0, 2, 1); JM = np.stack([world[q] @ IB[i] for i, q in enumerate(s['joints'])]); J = acc(A['JOINTS_0']).astype(int); w = acc(A['WEIGHTS_0']).astype(np.float64); w /= np.maximum(1e-9, w.sum(1))[:, None]; T = np.einsum('nk,nkij->nij', w, JM[J])
                P = np.einsum('nij,nj->ni', T[:, :3, :3], P) + T[:, :3, 3]; N = np.einsum('nij,nj->ni', T[:, :3, :3], N) if N is not None else None; det = 1
            else: P = P @ W[:3, :3].T + W[:3, 3]; N = N @ np.linalg.inv(W[:3, :3]) if N is not None else None; det = np.linalg.det(W[:3, :3])
            if det < 0: I = I[:, ::-1]
            if N is None: F = np.cross(P[I[:, 1]] - P[I[:, 0]], P[I[:, 2]] - P[I[:, 0]]); N = np.zeros_like(P); [np.add.at(N, I[:, q], F) for q in range(3)]
            N = N / np.maximum(1e-12, np.linalg.norm(N, axis=1))[:, None]; t = g.get('baseColorTexture') or m.get('extensions', {}).get('KHR_materials_pbrSpecularGlossiness', {}).get('diffuseTexture')
            out.append(dict(name=d.get('name', '') + '/' + j['meshes'][d['mesh']].get('name', ''), mat=m.get('name', ''), col=g.get('baseColorFactor', [1, 1, 1, 1]), im=j['textures'][t['index']]['source'] if t else None, pos=P, nrm=N, uv=acc(A['TEXCOORD_%d' % t.get('texCoord', 0)]) if t else None, uv0=acc(A['TEXCOORD_0']) if 'TEXCOORD_0' in A else None, idx=I))
    return out, ims

class Mesh:      # 모으는 통: P 자리 N 법선 U 그림 자리 C 색(선형)+쇠붙이 M 거칠기·갈래·칠 자리·그늘 W 바퀴 번호
    def __init__(s): s.L = []
    def add(s, P, N, U, I, c=(1, 1, 1), r=0.5, m=0.0, k=0, p=0, ao=1.0, w=0):
        n = len(P); f = lambda x, d: np.broadcast_to(np.asarray(x, np.float64).reshape(-1, d) if np.ndim(x) > (d > 1) else np.asarray(x, np.float64), (n, d) if d > 1 else (n,)).astype(np.float64).copy() if d > 1 else np.broadcast_to(np.asarray(x, np.float64), (n,)).copy()
        s.L.append(dict(P=np.asarray(P, float), N=np.asarray(N, float), U=np.asarray(U, float), I=np.asarray(I, np.int64), c=f(c, 3), r=f(r, 1), m=f(m, 1), k=f(k, 1), p=f(p, 1), ao=f(ao, 1), w=f(w, 1)))
    def cat(s):
        o = 0; I = []
        for q in s.L: I.append(q['I'] + o); o += len(q['P'])
        R = {k: np.concatenate([q[k] for q in s.L]) for k in ('P', 'N', 'U', 'c', 'r', 'm', 'k', 'p', 'ao', 'w')}; R['I'] = np.concatenate(I); return R

def pack(R):      # 같은 꼭짓점을 합치고 양자화한다
    P = np.round(R['P'] / 5e-4).astype(np.int64); N = np.round(R['N'] * 24).astype(np.int64); U = np.round(R['U'] * 8191).astype(np.int64); X = np.concatenate([P, N, U, np.round(np.sqrt(np.clip(R['c'], 0, 1)) * 63).astype(np.int64), np.round(np.stack([R['r'] * 31, R['m'] * 31, R['k'], R['p'], R['ao'] * 15, R['w']], 1)).astype(np.int64)], 1)
    _, f, inv = np.unique(X, axis=0, return_index=True, return_inverse=True); I = inv.reshape(-1)[R['I']]; I = I[(I[:, 0] != I[:, 1]) & (I[:, 1] != I[:, 2]) & (I[:, 0] != I[:, 2])]; return {**{k: v[f] for k, v in R.items() if k != 'I'}, 'I': I}
def used(R, I): u, inv = np.unique(I.reshape(-1), return_inverse=True); return {**{k: v[u] for k, v in R.items() if k != 'I'}, 'I': inv.reshape(-1, 3)}
def simplify(jobs):      # [(R, [(삼각형 수, 오차, 깃발…)…], 속성 무게)] → 단계마다의 묶음
    T = tempfile.mkdtemp(); J = []; B = []
    for R, g, w in jobs:
        A = np.concatenate([R['N'], R['U'] * w.get('uv', 1), np.sqrt(np.clip(R['c'], 0, 1)), R['ao'][:, None], (R['k'] * 0.7 + R['p'] * 0.31)[:, None]], 1).astype(np.float32); W = [w.get('n', 0.4)] * 3 + [1.0] * 2 + [w.get('c', 0.6)] * 3 + [w.get('ao', 0.2)] + [w.get('id', 1.0)]
        J.append(dict(n=len(R['P']), m=int(R['I'].size), k=A.shape[1], w=W, g=[list(x) for x in g])); B += [R['P'].astype(np.float32).tobytes(), A.tobytes(), R['I'].astype(np.uint32).tobytes()]
    f = lambda n: os.path.join(T, n); json.dump(J, open(f('j.json'), 'w')); open(f('j.bin'), 'wb').write(b''.join(B))
    h = json.loads(subprocess.run(['node', os.path.join(HERE, 'tools', 'goods.mjs'), os.path.join(os.environ['MESHOPT'], 'meshopt_simplifier.js'), f('j.json'), f('j.bin'), f('o.bin')], capture_output=True, text=True, check=True).stdout); b = open(f('o.bin'), 'rb').read(); o = 0; out = []
    for (R, g, w), H in zip(jobs, h):
        L = []
        for n, er in H: L.append((used(R, np.frombuffer(b, np.uint32, n, o).astype(np.int64).reshape(-1, 3)), er)); o += n * 4
        out.append(L)
    for n in ('j.json', 'j.bin', 'o.bin'): os.remove(f(n))
    os.rmdir(T); return out

def cache(I):      # 그래픽 칩이 읽기 좋은 차례로(가까운 삼각형끼리)
    return I
def write(fn, sets, extra):      # sets: { 이름: [단계마다의 묶음] } → <fn>.json + <fn>.bin
    B = b''; J = {}
    for k, L in sets.items():
        J[k] = []
        for R in L:
            q = np.abs(R['P']).max() * 1.0001; n = len(R['P']); e = dict(o=len(B), n=n, t=len(R['I']), q=round(float(q), 5)); e.update(s=R['part']) if len(R.get('part', [])) > 1 else None; c8 = lambda x: np.clip(np.round(x * 255), 0, 255).astype(np.uint8)
            B += np.round(R['P'] / e['q'] * 32767).astype('<i2').tobytes(); B += b'\0' * (-len(B) % 4); B += np.round(R['N'] * 127).astype(np.int8).tobytes(); B += b'\0' * (-len(B) % 4); B += np.round(np.clip(R['U'], 0, 1) * 65535).astype('<u2').tobytes()
            B += np.concatenate([c8(np.sqrt(np.clip(R['c'], 0, 1))), c8(R['m'])[:, None]], 1).tobytes(); B += np.stack([c8(R['r']), R['k'].astype(np.uint8), (R['p'] + R['w'] * 16).astype(np.uint8), c8(R['ao'])], 1).tobytes(); B += R['I'].astype('<u2').tobytes(); B += b'\0' * (-len(B) % 4); assert n < 65536; J[k].append(e)
    os.makedirs(OUT, exist_ok=True); open(os.path.join(OUT, fn + '.bin'), 'wb').write(B); json.dump(dict(g=J, **extra), open(os.path.join(OUT, fn + '.json'), 'w'), separators=(',', ':')); print(fn, round(len(B) / 1e3), 'KB', {k: [e['t'] for e in v] for k, v in J.items()})
def tile(U, I, P, N):      # 0~1 밖으로 나간 그림 자리를 삼각형마다 옮겨 담는다(걸친 것은 잘라 맞춘다)
    T = U[I]; f = np.floor(T.min(1) + 1e-4); T = T - f[:, None]; bad = int((T.max(1) > 1.01).any(1).sum()); T = np.clip(T, 0, 1); K = np.arange(I.size).reshape(-1, 3); return P[I].reshape(-1, 3), N[I].reshape(-1, 3), T.reshape(-1, 2), K, bad

# ---------- 묶음 그림 ----------
class Atlas:
    def __init__(s, w, h): s.w, s.h = w, h; s.a = np.zeros((h, w, 4), np.float32); s.a[..., 3] = 1; s.c = {}
    def put(s, n, x, y, w, h, im, gl=None):      # im: 0~1 배열이나 그림, gl: 유리인 곳(1)
        a = np.asarray(im.convert('RGB').resize((w, h), Image.LANCZOS), np.float32) / 255 if isinstance(im, Image.Image) else np.asarray(im, np.float32); a = np.broadcast_to(a, (h, w, 3)) if a.ndim < 3 or a.shape[:2] != (h, w) else a
        s.a[y:y + h, x:x + w, :3] = a; s.c[n] = (x, y, w, h)
        if gl is not None: s.a[y:y + h, x:x + w, 3] = 1 - np.asarray(Image.fromarray((np.clip(gl, 0, 1) * 255).astype(np.uint8)).resize((w, h), Image.LANCZOS), np.float32) / 255
    def uv(s, n, u):      # 칸 안의 0~1 → 묶음 그림의 0~1 (가장자리 반 화소 안쪽)
        x, y, w, h = s.c[n]; u = np.clip(np.asarray(u, float), 0, 1); return np.stack([(x + 0.5 + u[:, 0] * (w - 1)) / s.w, (y + 0.5 + u[:, 1] * (h - 1)) / s.h], 1)
    def mid(s, n, k): x, y, w, h = s.c[n]; return np.tile([[(x + w / 2) / s.w, (y + h / 2) / s.h]], (k, 1))
    def save(s, fn, q=80, al=True): p = os.path.join(OUT, fn); im = Image.fromarray((np.clip(s.a, 0, 1) * 255 + 0.5).astype(np.uint8), 'RGBA'); (im if al else im.convert('RGB')).save(p, quality=q, method=6, exact=True, alpha_quality=70); print(fn, im.size, round(os.path.getsize(p) / 1e3), 'KB')
lin = lambda *c: tuple(((x / 255) / 12.92 if x / 255 <= 0.04045 else ((x / 255 + 0.055) / 1.055) ** 2.4) for x in c)
def smp(im, m, f=0.25):      # 그림에서 꼭짓점마다의 값(0~1). 조각 가장자리 색이 섞이지 않게 삼각형 안쪽으로 조금 들어가 읽는다
    a = np.asarray(im.convert('RGB').filter(ImageFilter.BoxBlur(1)), np.float32) / 255; h, w = a.shape[:2]; I = m['idx']; T = m['uv'][I]; T = T * (1 - f) + T.mean(1, keepdims=True) * f; T = T - np.floor(T); c = a[np.clip((T[..., 1] * h).astype(int), 0, h - 1), np.clip((T[..., 0] * w).astype(int), 0, w - 1)]
    o = np.zeros((len(m['pos']), 3)); n = np.zeros(len(o)); [np.add.at(o, I[:, k], c[:, k]) for k in range(3)]; [np.add.at(n, I[:, k], 1) for k in range(3)]; return o / np.maximum(n, 1)[:, None]
L2 = lambda c: np.where(c <= 0.04045, c / 12.92, ((c + 0.055) / 1.055) ** 2.4)      # sRGB 0~1 → 선형
def feed(G_, A, q_, T, cell=None, keep=None, **k):      # 원본 조각 하나를 통에 넣는다. T 자리 바꾸기, cell 그림 칸(없으면 흰 칸), keep(가운데 점, 그림 자리) 남길 삼각형. 색 등은 꼭짓점마다의 배열이어도 된다
    P, N, I = T(q_['pos'], 0), T(q_['nrm'], 1), q_['idx']
    if keep is not None: I = I[keep(P[I].mean(1), q_['uv'][I].mean(1) if q_['uv'] is not None else None)]
    if not len(I): return
    q = I.reshape(-1); k = {a: np.asarray(b)[q] if np.ndim(b) and len(b) == len(P) else b for a, b in k.items()}
    if cell: P, N, u, I, bad = tile(q_['uv'], I, P, N); U = A.uv(cell, u); bad and print('   걸친 삼각형', cell, q_['name'][:30], bad)
    else: P, N, I = P[q], N[q], np.arange(len(q)).reshape(-1, 3); U = A.mid('white', len(P))
    G_.add(P, N, U, I, **k)
def orient(m, ax, tol=1e-4):      # 앞뒤가 뒤섞인 면을 바깥으로 돌린다: 이웃끼리 같은 쪽으로 맞춘 뒤, 덩어리마다 축 ax(점 → 가장 가까운 축 위의 점)에서 멀어지는 쪽을 바깥으로 친다
    P, I = m['pos'], m['idx']; k = np.round(P / tol).astype(np.int64); _, inv = np.unique(k, axis=0, return_inverse=True); J = inv.reshape(-1)[I]; ok = (J[:, 0] != J[:, 1]) & (J[:, 1] != J[:, 2]) & (J[:, 0] != J[:, 2]); I, J = I[ok], J[ok]; n = len(I); D = {}
    for t in range(n):
        for c in range(3): a, b = J[t, c], J[t, (c + 1) % 3]; D.setdefault((min(a, b), max(a, b)), []).append((t, a < b))
    nb = [[] for _ in range(n)]; [(nb[v[0][0]].append((v[1][0], v[0][1] == v[1][1])), nb[v[1][0]].append((v[0][0], v[0][1] == v[1][1]))) for v in D.values() if len(v) == 2]
    F = np.zeros(n, bool); G = np.full(n, -1); g = 0
    for t in range(n):
        if G[t] >= 0: continue
        G[t] = g; Q = [t]
        while Q:
            q = Q.pop()
            for o, same in nb[q]:
                if G[o] < 0: G[o] = g; F[o] = F[q] ^ same; Q.append(o)
        g += 1
    T = P[I]; f = np.cross(T[:, 1] - T[:, 0], T[:, 2] - T[:, 0]) / 2; f[F] *= -1; c = T.mean(1); s = np.zeros(g); np.add.at(s, G, (f * (c - ax(c))).sum(1)); F ^= s[G] < 0; I = np.where(F[:, None], I[:, ::-1], I); T = P[I]; f = np.cross(T[:, 1] - T[:, 0], T[:, 2] - T[:, 0]); N = m['nrm'][I]; N = N * np.where((N.sum(1) * f).sum(1) < 0, -1, 1)[:, None, None]; print('   뒤집은 면', m['name'][:24], int(F.sum()), '/', n)
    return dict(m, pos=T.reshape(-1, 3), nrm=N.reshape(-1, 3), idx=np.arange(n * 3).reshape(-1, 3), uv=m['uv'][I].reshape(-1, 2) if m['uv'] is not None else None)
def turn(f, s, o=(0, 0, 0), z=(1, 1, 1)):      # 원본의 앞쪽(f = '-x' '+x' '+z' '-z')을 -Z 로 돌리고 s 배로, 그다음 o 만큼 옮긴다. z 는 가로·세로·길이마다 더 늘이는 배율
    R = {'-x': [[0, 0, -1], [0, 1, 0], [1, 0, 0]], '+x': [[0, 0, 1], [0, 1, 0], [-1, 0, 0]], '+z': [[-1, 0, 0], [0, 1, 0], [0, 0, -1]], '-z': np.eye(3)}[f]; R = np.array(R, float); z = np.array(z, float); return lambda v, n: (lambda q: q / np.maximum(1e-12, np.linalg.norm(q, axis=1))[:, None])(v @ R.T / z) if n else v @ R.T * s * z + np.array(o)
def shade(R, y0=0.12, y1=0.62):      # 밑으로 갈수록, 아래를 보는 면일수록 하늘빛이 덜 든다
    y = np.clip((R['P'][:, 1] - y0) / (y1 - y0), 0, 1); dn = np.clip(-R['N'][:, 1], 0, 1); R['ao'] = R['ao'] * (0.62 + 0.38 * y) * (1 - 0.6 * dn * (1 - 0.5 * y)); return R

# ---------- 손으로 빚는 모양(관·상자·돌림) ----------
def tri_(P, N, U, I): return np.asarray(P, float), np.asarray(N, float), np.asarray(U, float), np.asarray(I, np.int64)
def pipe(pts, rad, n=10, u=(0, 1, 0, 1), cap=(0, 0), rx=None, up=(0, 0, 1)):      # 휘는 관: 점마다의 반지름, u 그림 칸 안의 자리(둘레 u0~u1, 길이 v0~v1), cap 1 막기 2 둥글게. rx: 납작한 관의 가로 배율
    p = np.asarray(pts, float); R = np.broadcast_to(np.asarray(rad, float), (len(p),)); T = np.gradient(p, axis=0); T /= np.linalg.norm(T, axis=1)[:, None]; L = np.r_[0, np.cumsum(np.linalg.norm(np.diff(p, axis=0), axis=1))]; L = L / L[-1]; P, N, U, I = [], [], [], []; a = np.arange(n + 1) / n * 2 * np.pi
    sl = np.gradient(R, np.maximum(L, 1e-9) * np.linalg.norm(np.diff(p, axis=0), axis=1).sum()) if len(set(R.tolist())) > 1 else np.zeros(len(p))
    for k in range(len(p)):
        x = np.cross(up, T[k]) if abs(np.dot(up, T[k])) < 0.99 else np.array([1., 0, 0]); x /= np.linalg.norm(x); y = np.cross(T[k], x); d = np.cos(a)[:, None] * x * (rx or 1) + np.sin(a)[:, None] * y; P.append(p[k] + d * R[k]); q = np.cos(a)[:, None] * x / (rx or 1) + np.sin(a)[:, None] * y - T[k] * np.clip(sl[k], -3, 3); N.append(q / np.linalg.norm(q, axis=1)[:, None]); U.append(np.stack([u[0] + (u[1] - u[0]) * np.arange(n + 1) / n, np.full(n + 1, u[2] + (u[3] - u[2]) * L[k])], 1))
    for k in range(len(p) - 1):
        for i in range(n): b = k * (n + 1) + i; c = b + n + 1; I += [[b, b + 1, c], [b + 1, c + 1, c]]
    P, N, U = np.concatenate(P), np.concatenate(N), np.concatenate(U); I = np.array(I); F = np.cross(P[I[:, 1]] - P[I[:, 0]], P[I[:, 2]] - P[I[:, 0]]); I = np.where(((N[I[:, 0]] * F).sum(1) < 0)[:, None], I[:, ::-1], I)
    for e, k, s in ((cap[0], 0, -1), (cap[1], len(p) - 1, 1)):
        if not e: continue
        b = len(P); c = p[k] + T[k] * s * (R[k] * 0.45 if e == 2 else 0); rg = P[k * (n + 1):k * (n + 1) + n]; nr = np.tile(T[k] * s, (n, 1)) if e == 1 else N[k * (n + 1):k * (n + 1) + n] * 0.6 + T[k] * s * 0.8; P = np.concatenate([P, rg, [c]]); N = np.concatenate([N, nr / np.linalg.norm(nr, axis=1)[:, None], [T[k] * s]]); U = np.concatenate([U, np.tile([[(u[0] + u[1]) / 2, u[3] if s > 0 else u[2]]], (n + 1, 1))]); J = np.array([[b + i, b + (i + 1) % n, b + n] for i in range(n)]); f = np.cross(P[J[:, 1]] - P[J[:, 0]], P[J[:, 2]] - P[J[:, 0]]); I = np.concatenate([I, np.where(((f @ (T[k] * s)) < 0)[:, None], J[:, ::-1], J)])
    return tri_(P, N, U, I)
def box(lo, hi, u=None, skip=(), bev=0):      # 상자. u: 면(±x ±y ±z)마다의 그림 자리(없으면 0~1 을 크기에 맞춰), skip 뺄 면
    lo, hi = np.array(lo, float), np.array(hi, float); P, N, U, I = [], [], [], []
    for ax in range(3):
        for s in (1, -1):
            if (ax, s) in skip: continue
            a, b = (2, 1) if ax == 0 else (0, 2) if ax == 1 else (0, 1); c = [[lo[a], lo[b]], [hi[a], lo[b]], [hi[a], hi[b]], [lo[a], hi[b]]]; q = np.zeros((4, 3)); q[:, ax] = hi[ax] if s > 0 else lo[ax]; q[:, a] = [t[0] for t in c]; q[:, b] = [t[1] for t in c]; n = np.zeros(3); n[ax] = s; t = np.array([[0, 1], [1, 1], [1, 0], [0, 0]], float); t = u(ax, s, q, t) if u else t; i = np.array([[0, 1, 2], [0, 2, 3]]); i = i if np.dot(np.cross(q[1] - q[0], q[2] - q[0]), n) > 0 else i[:, ::-1]; I.append(i + 4 * len(P)); P.append(q); N.append(np.tile(n, (4, 1))); U.append(t)
    return tri_(np.concatenate(P), np.concatenate(N), np.concatenate(U), np.concatenate(I))
def move(m, M=None, o=(0, 0, 0)): P, N, U, I = m; M = np.eye(3) if M is None else np.asarray(M, float); return P @ M.T + np.asarray(o, float), N @ np.linalg.inv(M), U, I if np.linalg.det(M) > 0 else I[:, ::-1]
def quad(P, U, n=None): P = np.asarray(P, float); f = np.cross(P[1] - P[0], P[2] - P[0]); f /= np.linalg.norm(f); return tri_(P, np.tile(f, (4, 1)), U, [[0, 1, 2], [0, 2, 3]])
def putm(G_, A, q_, cell=None, **k):      # 빚은 모양을 통에 넣는다
    P, N, U, I = q_; G_.add(P, N, A.uv(cell, U) if cell else A.mid('white', len(P)), I, **k)
def isle(m, seed=1):      # 그림이 되풀이되는 판자들: 면(이어진 덩어리 × 바라보는 쪽)마다 그림 자리를 한 칸 안으로 옮긴다(넘치면 줄인다). 판자마다 다른 자리를 읽는다
    P, N, U, I = m['pos'], m['nrm'], m['uv'], m['idx']; k = np.round(P / (np.ptp(P, axis=0).max() * 1e-5)).astype(np.int64); _, inv = np.unique(k, axis=0, return_inverse=True); J = inv.reshape(-1)[I]; par = np.arange(J.max() + 1)
    def f(x):
        while par[x] != x: par[x] = par[par[x]]; x = par[x]
        return x
    for t in J: a = [f(x) for x in t]; par[a[0]] = par[a[1]] = par[a[2]] = min(a)
    g = np.array([f(x) for x in J[:, 0]]); F = np.cross(P[I[:, 1]] - P[I[:, 0]], P[I[:, 2]] - P[I[:, 0]]); ax = np.abs(F).argmax(1); sg = F[np.arange(len(F)), ax] > 0; key = g * 6 + ax * 2 + sg; T = U[I].copy(); G = np.random.default_rng(seed)
    for c in np.unique(key): q = key == c; lo = T[q].reshape(-1, 2).min(0); w = np.ptp(T[q].reshape(-1, 2), axis=0); z = np.minimum(1, .98 / np.maximum(w, 1e-6)); T[q] = (T[q] - lo) * z + (.99 - w * z) * G.random(2) * .98 + .005
    return dict(m, pos=P[I].reshape(-1, 3), nrm=N[I].reshape(-1, 3), uv=T.reshape(-1, 2), idx=np.arange(I.size).reshape(-1, 3))
def dec(L, n, T, e=0.05, uvw=1.0, nw=0.4, fl=('Prune',)):      # 원본 조각들을 미터로 옮기고 삼각형 n 개로 줄인다
    L = L if isinstance(L, list) else [L]; P = np.concatenate([T(m['pos'], 0)[m['idx'].reshape(-1)] for m in L]); N = np.concatenate([T(m['nrm'], 1)[m['idx'].reshape(-1)] for m in L]); U = np.concatenate([m['uv'][m['idx'].reshape(-1)] if m['uv'] is not None else np.zeros((m['idx'].size, 2)) for m in L]); k = len(P); o = np.ones(k); R = pack(dict(P=P, N=N, U=U, c=np.ones((k, 3)), r=o, m=o * 0, k=o * 0, p=o * 0, ao=o, w=o * 0, I=np.arange(k).reshape(-1, 3)))
    if len(R['I']) > n: R = simplify([(R, [[n, e, *fl]], dict(n=nw, uv=uvw))])[0][0][0]
    if os.environ.get('SAY'): print('     ', L[0]['name'][:28], sum(len(m['idx']) for m in L), '→', len(R['I']), '/', n)
    return dict(L[0], pos=R['P'], nrm=R['N'], uv=R['U'], idx=R['I'])
SAME = lambda v, n: v
def face(f, s, o=(0, 0, 0)):      # 원본의 앞쪽을 +X(길 쪽)로 돌린다
    R = {'+x': np.eye(3), '-x': [[-1, 0, 0], [0, 1, 0], [0, 0, -1]], '+z': [[0, 0, 1], [0, 1, 0], [-1, 0, 0]], '-z': [[0, 0, -1], [0, 1, 0], [1, 0, 0]]}[f]; R = np.array(R, float); return lambda v, n: (lambda q: q / np.maximum(1e-12, np.linalg.norm(q, axis=1))[:, None])(v @ R.T) if n else v @ R.T * s + np.array(o)
def noise(w, h, sc, seed, wrapx=True):      # 부드러운 얼룩 0~1 (가로로 이어진다)
    import cv2
    g = np.random.default_rng(seed); a = np.zeros((h, w), np.float32); t = 0
    for q in range(5): n = max(2, int(w / sc * 2 ** q)); m = max(2, int(np.ceil(h / sc * 2 ** q)) + 1); b = g.random((m, n)).astype(np.float32); b = np.concatenate([b, b[:, :3]], 1); k = 0.5 ** q; a += cv2.resize(b, None, fx=w / n, fy=w / n, interpolation=cv2.INTER_CUBIC)[:h, :w] * k if b.shape[0] * w / n >= h else cv2.resize(b, (int(b.shape[1] * w / n), h), interpolation=cv2.INTER_CUBIC)[:h, :w] * k; t += k
    a = a / t; return np.clip((a - a.min()) / (a.max() - a.min()), 0, 1)

# ---------- 차 ----------
GLASS = dict(c=(0.012, 0.014, 0.015), r=0.03, k=2); BLACK = dict(c=(0.018, 0.018, 0.019), r=0.5); RUB = dict(c=(0.02, 0.02, 0.021), r=0.85); CHROME = dict(c=(0.72, 0.73, 0.74), r=0.16, m=1); PAINT = dict(c=(1, 1, 1), r=0.2, p=1)
def canon(parts, out, tyre):      # 바퀴 하나를 축 +X(바깥쪽), 반지름 1 로 고친다
    R = np.array({'+z': [[0, 0, 1], [0, 1, 0], [-1, 0, 0]], '-z': [[0, 0, -1], [0, 1, 0], [1, 0, 0]]}[out], float); q = tyre['pos'][tyre['idx'].reshape(-1)] @ R.T; lo, hi = q.min(0), q.max(0); c = (lo + hi) / 2; r = (hi[1] - lo[1]) / 2; return [dict(m, pos=(m['pos'] @ R.T - c) / r, nrm=m['nrm'] @ R.T) for m in parts], (hi[0] - lo[0]) / 2 / r
def wheels(M, A, W, hw, pos, spec, wd=1.0):      # W 바퀴 조각들(canon), hw 반폭, pos [(바깥 면의 x, 축 높이, 축 z, 반지름, 축 번호)]
    for x, y, z, r, ax in pos:
        for s in (1, -1):
            for m, k in zip(W, spec): k = dict(k); c = k.pop('cell', None); feed(M, A, m, (lambda v, n: (v * [s, 1, s]) * ([1, 1, 1] if n else [r * wd, r, r]) + ([0, 0, 0] if n else [s * (x - hw * r * wd), y, z])), c, w=ax, **k)
def inr(*R): return lambda u: np.any([(u[:, 0] * 1024 >= a) & (u[:, 0] * 1024 <= c) & (u[:, 1] * 1024 >= b) & (u[:, 1] * 1024 <= d) for a, b, c, d in R], axis=0)      # 그림의 네모 칸 안(1024 기준)
def poly(sz, L, bl=1.5): im = Image.new('L', (sz, sz)); D = ImageDraw.Draw(im); [D.polygon([tuple(p) for p in q], fill=255) for q in L]; return np.asarray(im.filter(ImageFilter.GaussianBlur(bl)), np.float32) / 255
FONT = 'C:/Windows/Fonts/malgunbd.ttf'

def livery():      # 관광버스 옆면의 물결 무늬(옆에서 본 폭 12 m × 높이 3 m)
    w, h = 1024, 256; im = Image.new('RGB', (w * 2, h * 2), (255, 255, 255)); D = ImageDraw.Draw(im); f = lambda y0, y1, y2, t: [(x, (y0 * (1 - x / 2048) ** 2 + 2 * y1 * (x / 2048) * (1 - x / 2048) + y2 * (x / 2048) ** 2) + t) for x in range(0, 2049, 16)]
    for a, b, col in ((0, 512, (24, 74, 138)), (0, 22, (232, 236, 240)), (22, 46, (226, 160, 40)), (46, 58, (240, 242, 244))): D.polygon(f(560, 470, 90, a) + [(2048, 520), (0, 520)][:0] + f(560, 470, 90, b if b < 500 else 700)[::-1], fill=col)
    return np.asarray(im.resize((w // 2, h), Image.LANCZOS), np.float32) / 255
def led(t, w=512, h=64):      # 버스 앞의 행선지 전광판(주황 점)
    n = 4; im = Image.new('L', (w // n, h // n), 0); D = ImageDraw.Draw(im); f = ImageFont.truetype(FONT, 13); b = D.textbbox((0, 0), t, font=f); D.text(((w // n - b[2]) / 2, (h // n - b[3] - b[1]) / 2), t, fill=255, font=f); a = (np.asarray(im, np.float32) / 255 > 0.45).astype(np.float32); y, x = np.mgrid[0:h, 0:w]; d = np.hypot(x % n - 1.5, y % n - 1.5) < 1.7
    m = np.kron(a, np.ones((n, n))) * d; return np.stack([0.035 + m * 0.96, 0.03 + m * 0.50, 0.03 + m * 0.06], -1)

def swing(a, b):      # a 쪽을 b 쪽으로 돌리는 가장 짧은 회전
    a, b = a / np.linalg.norm(a), b / np.linalg.norm(b); v = np.cross(a, b); c = a @ b; K = np.array([[0, -v[2], v[1]], [v[2], 0, -v[0]], [-v[1], v[0], 0]]); return np.eye(3) + K + K @ K / (1 + c + 1e-9)
def rot(ax, d): d = np.radians(d); c, n = np.cos(d), np.sin(d); return np.array({'x': [[1, 0, 0], [0, c, -n], [0, n, c]], 'y': [[c, 0, n], [0, 1, 0], [-n, 0, c]], 'z': [[c, -n, 0], [n, c, 0], [0, 0, 1]]}[ax])
def ik(a, t, l1, l2, pole):      # 관절 두 개: a 에서 t 로, 가운데 관절은 pole 쪽으로 굽힌다
    d = t - a; L = min(np.linalg.norm(d), (l1 + l2) * 0.999); d = d / np.linalg.norm(d); x = (l1 * l1 - l2 * l2 + L * L) / 2 / L; h = np.sqrt(max(0, l1 * l1 - x * x)); q = pole - d * (pole @ d); return a + d * x + q / np.linalg.norm(q) * h, a + d * L
def seated(hip, grip, peg, lean=22):      # 구경꾼 3번을 오토바이에 앉힌다(앞 = +Z): hip 엉덩이 관절, grip·peg 오른쪽(+x) 손잡이와 발판. 처음 자세의 관절 자리는 사람 자료의 뼈대에서 잰 값
    R_ = os.path.join(HERE, 'assets', 'people', ''); J = json.load(open(R_ + 'crowd.json')); b = open(R_ + 'crowd.bin', 'rb').read(); V = np.frombuffer(b, np.uint16, J['nv'] * 12).reshape(-1, 12); T = np.frombuffer(b, np.uint16, J['ni'], J['nv'] * 24); i0 = J['io'][0] + 3 * J['tri'][0] * 3; I = T[i0:i0 + J['tri'][0] * 3].astype(int).reshape(-1, 3) + J['p'][3]['o'][0]
    u, inv = np.unique(I.reshape(-1), return_inverse=True); I = inv.reshape(-1, 3); q = V[u]; P = (q[:, :3] / 65535 - np.array([.5, 0, .5])) * 2; uv = np.stack([(q[:, 4] / 65535 * 2048 - 1536) / 512, q[:, 5] / 65535 * 2304 / 512], 1); by = lambda c: np.stack([q[:, c] & 255, q[:, c] >> 8, q[:, c + 1] & 255, q[:, c + 1] >> 8], 1); B, W = by(8), by(10) / 255.0
    sx = np.array([-1, 1, 1]); h = {0: (0, .923, 0), 1: (0, 1.03, 0), 2: (0, 1.15, -.01), 3: (0, 1.30, -.03), 4: (0, 1.454, -.072), 5: (0, 1.522, -.056), 6: (.03, 1.40, -.05), 7: (.172, 1.38, -.061), 8: (.359, 1.21, -.063), 9: (.524, 1.063, .031), 14: (.088, .923, 0), 15: (.104, .499, -.032), 16: (.118, .1, -.063), 17: (.13, .03, .06)}; h = {k: np.array(v, float) for k, v in h.items()}; [h.__setitem__(a + d, h[a] * sx) for a, d in ((6, 4), (7, 4), (8, 4), (9, 4), (14, 4), (15, 4), (16, 4), (17, 4))]
    G = {0: rot('x', -6), 1: rot('x', lean * .4), 2: rot('x', lean * .75), 3: rot('x', lean), 4: rot('x', lean * .6), 5: rot('x', 4)}; H = {0: np.array(hip, float)}; ch = lambda c, p: H.__setitem__(c, G[p] @ (h[c] - h[p]) + H[p]); [ch(c, c - 1) for c in range(1, 6)]
    for a, s_ in ((6, 1), (10, -1)):      # 팔: 어깨에서 손잡이로
        sg = np.array([s_, 1, 1]); G[a] = G[3] @ rot('y', -8 * s_); ch(a, 3); ch(a + 1, a); g = np.array(grip) * sg; e, w = ik(H[a + 1], g, np.linalg.norm(h[a + 2] - h[a + 1]), np.linalg.norm(h[a + 3] - h[a + 2]), np.array([.75 * s_, -.55, -.5])); G[a + 1] = swing(h[a + 2] - h[a + 1], e - H[a + 1]); H[a + 2] = e; G[a + 2] = swing(h[a + 3] - h[a + 2], w - e); H[a + 3] = w; G[a + 3] = G[a + 2]
    for a, s_ in ((14, 1), (18, -1)):      # 다리: 엉덩이에서 발판으로
        sg = np.array([s_, 1, 1]); ch(a, 0); f = np.array(peg) * sg; k_, w = ik(H[a], f, np.linalg.norm(h[a + 1] - h[a]), np.linalg.norm(h[a + 2] - h[a + 1]), np.array([.42 * s_, .3, 1.0])); G[a] = swing(h[a + 1] - h[a], k_ - H[a]); H[a + 1] = k_; G[a + 1] = swing(h[a + 2] - h[a + 1], w - k_); H[a + 2] = w; G[a + 2] = rot('y', 6 * s_) @ rot('x', 8); ch(a + 3, a + 2); G[a + 3] = G[a + 2]
    Q = np.zeros_like(P); [np.add(Q, W[:, [k]] * np.stack([G[int(i)] @ (P[n] - h[int(i)]) + H[int(i)] for n, i in enumerate(B[:, k])]), out=Q) for k in range(4)]; I = I[(I[:, 0] != I[:, 1]) & (I[:, 1] != I[:, 2]) & (I[:, 0] != I[:, 2])]; I = I[uv[I][..., 1].max(1) <= 1.001]; F = np.cross(Q[I[:, 1]] - Q[I[:, 0]], Q[I[:, 2]] - Q[I[:, 0]]); k = np.round(P / 1e-3).astype(int); _, g = np.unique(k, axis=0, return_inverse=True); g = g.reshape(-1); N = np.zeros((g.max() + 1, 3)); [np.add.at(N, g[I[:, c]], F) for c in range(3)]; N = N[g]; N /= np.maximum(1e-12, np.linalg.norm(N, axis=1))[:, None]
    return dict(name='rider', mat='', im=0, pos=Q, nrm=N, uv=uv, idx=I), H[5], G[5]
def moto(A, O, io_, S, meta, fin):      # 진행 오토바이: 색은 꼭짓점에 굽고 무늬(빨간 옆판)만 그림을 쓴다
    s = 0.00255; t0 = lambda v, n: v if n else v * s + np.array([0, 287.84 * s, 0]); t = turn('+z', s, (0, 287.84 * s, 0)); wh = {**{i: 1 for i in (0, 1, 6, 44, 45, 53)}, **{i: 2 for i in (30, 31, 51, 52, 54, 55, 57)}}
    Ma, Mw, Mb, B_, C_ = Mesh(), Mesh(), Mesh(), Mesh(), Mesh()      # 몸통, 바퀴, 짐 상자, 사람, 헬멧
    for i, m in enumerate(O):
        im = m['im']; M = Mw if i in wh else Mb if i in (73, 74, 79, 80) else Ma
        if im is None: feed(M, A, m, t, c=(0.62, 0.64, 0.66), r=0.08, m=0.2, k=1); continue
        c = L2(smp(io_(im), m)); o = smp(io_(im + 1), m); red = (c[:, 0] > 0.4) & (c[:, 1] < 0.12); lamp = red & (t0(m['pos'], 0)[:, 2] < -0.55); I = m['idx']; tl = lamp[I].sum(1) >= 2; cc = np.where(o[:, 2:3] > 0.5, np.clip(c, 0.05, 0.62), np.clip(c, 0.012, 0.6)); mm = np.where(o[:, 2] > 0.5, 0.75, 0.0); k = dict(r=np.clip(o[:, 1], 0.22, 0.9), m=mm, w=wh.get(i, 0))
        if im == 6: feed(M, A, dict(m, idx=I[~tl]), t, 'decal', r=0.28); continue
        feed(M, A, dict(m, idx=I[~tl]), t, c=cc, **k); feed(M, A, dict(m, idx=I[tl]), t, c=(0.5, 0.012, 0.01), r=0.12, k=1)
    q, hc, hr = seated((0, .872, -.135), (.365, 1.175, .235), (.235, .405, -.10), 15); r = turn('+z', 1); feed(B_, A, q, r, 'rider', r=0.75); H, ih = load('helmet'); hs = 0.36; hc2 = r((hc + hr @ np.array([0, .185, .062]))[None], 0)[0]; th = lambda v, n: v if n else v * hs + hc2
    for m in H:
        if m['name'].startswith('Pattern_'): continue
        g = m['name'].startswith('Glass'); st = 'trip' in m['name']; feed(C_, A, m, th, c=(0.004, 0.005, 0.006) if g else (0.60, 0.015, 0.012) if st else (0.62, 0.63, 0.64), r=0.05 if g else 0.18, k=2 if g else 0)
    fin('moto', Ma, Mw, Mb, B_, C_)

def decal(im):      # 옆판의 빨간 무늬에서 글자를 지운다: 빨간 곳을 메워 한 색으로, 글자가 튀어나온 자리는 검은 판으로
    import cv2
    a = np.asarray(im.convert('RGB').resize((512, 512), Image.LANCZOS)).copy(); r = ((a[..., 0] > 150) & (a[..., 1] < 110)).astype(np.uint8); K = cv2.getStructuringElement(cv2.MORPH_ELLIPSE, (31, 31)); r = cv2.morphologyEx(cv2.copyMakeBorder(r, 40, 40, 40, 40, cv2.BORDER_CONSTANT), cv2.MORPH_CLOSE, K); r = cv2.morphologyEx(r, cv2.MORPH_OPEN, cv2.getStructuringElement(cv2.MORPH_ELLIPSE, (9, 9)))[40:-40, 40:-40]
    w = (a.min(-1) > 110).astype(np.uint8); w = cv2.dilate(w, np.ones((9, 9), np.uint8)); b = np.where((w > 0)[..., None], np.uint8([34, 34, 35]), a).astype(np.float32); m = cv2.GaussianBlur(r.astype(np.float32), (0, 0), 0.8)[..., None]; return (b * (1 - m) + np.float32([196, 26, 28]) * m) / 255

def cars(prev=None):
    A = Atlas(2048, 2048); K, ik = load('kiri10'); U, iu = load('urban10'); H, ih = load('ace11'); T, it = load('lct07'); C, ic = load('minicab'); V, iv = load('damas'); B, ib = load('town'); E, ie = load('ecoline'); O, io_ = load('moto')
    # 그림 칸
    a = np.asarray(ih(0).convert('RGB'), np.float32) / 255; w = np.clip((a.min(-1) - 0.52) / 0.12, 0, 1)[..., None]; A.put('ace', 0, 0, 1024, 1024, a * (1 - w) + np.clip(a * 1.30, 0, 1) * w)
    a = np.asarray(ic(0).convert('RGB'), np.float32) / 255; a[180:212, 240:274] = a[180:212, 200:234]; a[592:612, 10:60] = a[592:612, 62:112]; a[584:612, 236:288] = a[584:612, 180:232]; a[534:568, 114:184] = np.clip(a[534:568, 114:184].mean() * 0 + 0.80, 0, 1); a[617:650, 340:400] = 0.03      # 상표·번호판·글자를 지운다
    g = poly(1024, [[(60, 330), (448, 330), (437, 480), (80, 480)], [(700, 408), (884, 418), (888, 538), (746, 534), (699, 452)], [(80, 706), (218, 706), (221, 744), (76, 744)]]); w = np.clip((a.min(-1) - 0.62) / 0.12, 0, 1)[..., None]; a = a * (1 - w) + np.clip(a * 1.10, 0, 1) * w; a = a * (1 - g[..., None]) + np.array([0.09, 0.10, 0.10]) * g[..., None]; A.put('mini', 1024, 0, 1024, 1024, a, g)
    A.put('parts', 0, 1024, 512, 512, ik(0)); A.put('lamps', 512, 1024, 512, 512, ik(1)); A.put('lct', 1024, 1024, 512, 512, it(1)); cr = Image.open(os.path.join(HERE, 'assets', 'people', 'crowd.webp')).convert('RGB'); A.put('rider', 1536, 1024, 512, 512, cr.crop((1536, 0, 2048, 512)))
    A.put('tyre', 0, 1536, 256, 256, ik(2)); A.put('ltyre', 256, 1536, 256, 256, it(8)); A.put('rim', 512, 1536, 512, 512, it(5)); A.put('decal', 1024, 1536, 512, 512, decal(io_(6))); A.put('white', 0, 1792, 128, 128, np.ones((128, 128, 3))); A.put('led', 0, 1920, 512, 64, led('7  호수공원 · 시청')); A.put('led2', 0, 1984, 512, 64, led('143  한강공원')); A.put('coach', 1536, 1536, 512, 256, livery()); A.put('plate', 128, 1792, 128, 64, np.full((64, 128, 3), 0.82))
    S = {}; meta = {}; L2t = lambda im, m: L2(smp(im, m))
    nm = lambda m: m['name'].split('/')[0]
    # 바퀴 원형: 트럭·버스 것(lct07), 작은 차의 사진 바퀴(minicab)
    lw = lambda i: [m for m in T if nm(m).startswith(f'wheel_{i}_')]; W1 = lw('004'); W2 = lw('003'); TS = lambda m: dict(cell='ltyre', c=(1, 1, 1), r=0.85) if 'TIRE' in m['name'] else dict(cell='rim', c=(0.55, 0.56, 0.58), r=0.38, m=0.5); W1, h1 = canon(W1, '-z', next(m for m in W1 if 'TIRE' in m['name'])); W2, h2 = canon(W2, '-z', next(m for m in W2 if 'TIRE' in m['name'])); w1, w2 = [TS(m) for m in W1], [TS(m) for m in W2]
    q = C[1]; c0 = q['pos'][q['idx']].mean(1); f = (c0[:, 0] < -2.55) & (c0[:, 0] > -4.2) & (c0[:, 1] < -0.9) & (np.abs(c0[:, 2]) > 1.45) & (np.hypot(c0[:, 0] + 3.37, c0[:, 1] + 1.725) < 0.80); fR = f & (c0[:, 2] < 0); mw = dict(q, idx=q['idx'][fR]); W3, h3 = canon([mw], '-z', mw); w3 = [dict(cell='mini', c=(1, 1, 1), r=0.6)]
    def fin(n, *Ms):      # Ms: 따로 켜고 끌 조각들(버스: 몸·유리·안, 오토바이: 차·사람·헬멧)
        Q = [shade(M.cat()) for M in Ms]; z = np.concatenate([q['P'][:, 2] for q in Q]); z = (z.max() + z.min()) / 2
        for q in Q: q['P'][:, 2] -= z; i = q['k'] == 3; q['ao'][i] = np.clip(0.30 + 0.70 * (q['P'][i, 1] - 0.8) / 1.9, 0.3, 1)      # 버스 안은 천장의 등에 가까울수록 밝다
        Q = [pack(q) for q in Q]; S[n] = Q; R = {k: np.concatenate([q[k] for q in Q]) for k in ('P', 'k', 'w')}; P = R['P']; fr = (R['k'] == 1) & (P[:, 2] < P[:, 2].min() * 0.72); e = dict(hw=round(float(np.abs(P[:, 0]).max()), 3), len=round(float(np.ptp(P[:, 2])), 3), h=round(float(P[:, 1].max()), 3)); fr &= P[:, 1] > P[fr, 1].min() * .5 + P[fr, 1].max() * .5 if fr.any() else fr; e.update(lx=round(float(np.abs(P[fr, 0]).mean()), 3), ly=round(float(P[fr, 1].mean()), 3)) if fr.any() else None
        ax = [P[R['w'] == i] for i in (1, 2)]; e['ax'] = [round(float((v[:, i].min() + v[:, i].max()) / 2), 4) for v in ax for i in (1, 2)] if len(ax[0]) else [0] * 4; e['wr'] = round(float(np.ptp(ax[0][:, 1]) / 2), 4) if len(ax[0]) else 0.3; meta[n] = e
    def dz(M, src, T, lampz):      # DZ 의 승용차 둘: 재질 이름으로 고른다
        for m in src:
            n, t = nm(m), m['mat']; z = T(m['pos'], 0)[:, 2]
            if 'interior' in n or 'void' in t: continue
            if 'wheels' in n: q = T(m['pos'], 0); ax = np.where(q[:, 2] < 0, 1, 2); feed(M, A, m, T, 'tyre', r=0.85, w=ax) if 'tier' in t else feed(M, A, m, T, 'parts', c=(0.85, 0.86, 0.88), r=0.28, m=0.75, w=ax); continue
            if 'body' in t: feed(M, A, m, T, **PAINT)
            elif 'headlights' in t: feed(M, A, m, T, 'lamps', r=0.12, k=1)
            elif 'glass_rim' in t: feed(M, A, m, T, c=(0.006, 0.006, 0.006), r=0.08)
            elif t.endswith('glass'):
                if not n.startswith('glass'): continue
                feed(M, A, m, T, keep=(lambda c, u: c[:, 1] > 0.86), **GLASS)
            elif 'bottom' in t: feed(M, A, m, T, 'parts', r=0.45)
            else: feed(M, A, m, T, **BLACK)
    M = Mesh(); dz(M, K, turn('-x', 0.0258, (0, 0.0003, 0), (1.075, 1, 1)), 0)
    xm = lambda M: (lambda X: [q['P'].__setitem__((slice(None), 0), q['P'][:, 0] - X) for q in M.L])((lambda v: (v.min() + v.max()) / 2)(np.concatenate([q['P'][:, 0] for q in M.L]))); xm(M); fin('sedan', M)
    M = Mesh(); dz(M, U, turn('-x', 0.0262, (0, -1.48 * 0.0262, 0)), 0); xm(M); fin('suv', M)
    # 해치백: 몸 그림(구석의 그늘·문틈)이 있다. 바퀴·유리·등은 따로
    M = Mesh(); t = turn('-x', 0.0256, (0, 57 * 0.0256, 0)); red = inr((26, 742, 100, 854)); hl = inr((186, 962, 332, 1024)); dk = inr((0, 0, 623, 552), (737, 350, 1024, 625), (737, 0, 748, 250)); wl = inr((694, 0, 1024, 226))
    for m in H:
        n = nm(m)
        if 'INTERIOR' in m['mat']: continue
        if m['mat'] == 'GLASS': (None if 'headlights' in n else feed(M, A, m, t, **GLASS)); continue
        if n.startswith('wheel'): feed(M, A, m, t, 'ace', r=0.45, m=0.15, w=1 if '_f' in n else 2); continue
        feed(M, A, m, t, 'ace', keep=lambda c, u: red(u), r=0.1, k=1); feed(M, A, m, t, 'ace', keep=lambda c, u: hl(u), c=(1, 1, 1), r=0.06, k=1); feed(M, A, m, t, 'ace', keep=lambda c, u: dk(u) & ~red(u) & ~hl(u), r=0.4); feed(M, A, m, t, 'ace', keep=lambda c, u: ~dk(u) & ~red(u) & ~hl(u), **PAINT)
    fin('hatch', M)
    # 작은 승합차(다마스): 안은 버리고 창은 짙게, 바퀴는 사진 바퀴로
    M = Mesh(); sc = 0.40; t = turn('-x', sc, (0, 0.68 * sc, 0)); fx, rx = -1.985, 2.655; near = lambda c: ((np.hypot(c[:, 2] - fx * sc, c[:, 1] - 0.28) < 0.285) | (np.hypot(c[:, 2] - rx * sc, c[:, 1] - 0.28) < 0.285)) & (np.abs(c[:, 0]) > 0.45)
    axv = lambda c: np.stack([np.clip(c[:, 0], -2.6, 3.2), np.full(len(c), 2.0), np.zeros(len(c))], 1)      # 원본 좌표의 차 가운데 축
    for i, m in enumerate(V):
        if i in (5, 9, 10, 12, 19): continue
        m = orient(m, axv)
        k = {1: dict(c=(0.42, 0.012, 0.012), r=0.12, k=1), 2: dict(c=(0.75, 0.16, 0.01), r=0.15), 3: dict(c=(0.6, 0.6, 0.6), r=0.1), 4: dict(c=(0.35, 0.01, 0.01), r=0.1), 6: PAINT, 7: PAINT, 0: PAINT, 11: GLASS, 15: dict(c=(0.62, 0.63, 0.65), r=0.12, m=0.6), 17: dict(c=(0.70, 0.71, 0.72), r=0.08, m=0.3, k=1)}.get(i, BLACK if i != 18 else RUB)
        if i == 17: feed(M, A, m, t, keep=lambda c, u: c[:, 2] < 0, **k); feed(M, A, m, t, keep=lambda c, u: c[:, 2] > 0, c=(0.38, 0.03, 0.02), r=0.1, k=1); continue
        if i == 11: feed(M, A, m, t, keep=lambda c, u: c[:, 1] > 1.0, **k); continue
        feed(M, A, m, t, keep=(lambda c, u: ~near(c)) if i >= 13 else None, **k)
    wheels(M, A, W3, h3, [(0.695, 0.28, fx * sc, 0.28, 1), (0.695, 0.28, rx * sc, 0.28, 2)], w3); fin('van', M)
    # 상자 트럭: 운전석만 색을 바꾸고 짐칸은 흰색
    M = Mesh(); s = 0.0232; t = turn('-x', s, (0, 0.07 * s, 0)); cab = lambda c, u: c[:, 2] < -52 * s
    for m in T:
        n, k = nm(m), m['mat']
        if n.startswith('wheel') or k == 'VOID': continue
        if k == 'BODY': feed(M, A, m, t, keep=cab, **PAINT); feed(M, A, m, t, keep=lambda c, u: ~cab(c, u), c=(0.66, 0.67, 0.68), r=0.42)
        elif k == 'BOTTOM': feed(M, A, m, t, 'lct', r=0.6)
        elif k == 'LIGHT': feed(M, A, m, t, 'lamps', r=0.12, k=1)
        elif k == 'LIGHTS_GLASS': continue
        elif k == 'GLASS': feed(M, A, m, t, **GLASS)
        elif k == 'METALL': feed(M, A, m, t, c=(0.34, 0.35, 0.36), r=0.45, m=0.6)
        else: feed(M, A, m, t, c=(0.022, 0.022, 0.023), r=0.55)
    tc = lambda m: T[[nm(x) for x in T].index(m)]['pos']; p1 = turn('-x', s, (0, 0.07 * s, 0))(tc('wheel_004_TIRE_0'), 0); p2 = turn('-x', s, (0, 0.07 * s, 0))(tc('wheel_003_TIRE_0'), 0); ce = lambda p: ((p[:, 1].min() + p[:, 1].max()) / 2, (p[:, 2].min() + p[:, 2].max()) / 2, np.ptp(p[:, 1]) / 2)
    y, z, r = ce(p1); x1 = np.abs(p1[:, 0]).max(); y2, z2, r2 = ce(p2); x2 = np.abs(p2[:, 0]).max(); wheels(M, A, W1, h1, [(x1, y, z, r, 1)], w1); wheels(M, A, W2, h2, [(x2, y2, z2, r2, 2)], w2); xm(M); fin('box', M)
    # 작은 짐차(라보): 사진 그림 한 장. 몸은 색을 바꿀 수 있게, 등·유리·바퀴는 그대로
    M = Mesh(); s = 0.385; t = turn('-x', s, (0, 2.5 * s, 0)); fx, rx = -3.37, 2.54; uvw = lambda u: u - np.floor(u); wz = lambda c: ((np.hypot(c[:, 2] - fx * s, c[:, 1] - 0.775 * s) < 0.80 * s) | (np.hypot(c[:, 2] - rx * s, c[:, 1] - 0.775 * s) < 0.80 * s)) & (np.abs(c[:, 0]) > 1.44 * s); hlr = inr((8, 164, 112, 232), (404, 164, 500, 232), (440, 572, 562, 640)); tlr = inr((10, 558, 80, 582), (222, 558, 292, 582)); bdy = inr((0, 233, 505, 505), (505, 95, 960, 640), (0, 583, 292, 645), (0, 646, 272, 780), (0, 910, 784, 1012), (0, 0, 520, 160), (800, 682, 1020, 852)); q = C[1]
    feed(M, A, q, t, 'mini', keep=lambda c, u: ~wz(c) & hlr(uvw(u)), r=0.12, k=1); feed(M, A, q, t, 'mini', keep=lambda c, u: ~wz(c) & tlr(uvw(u)), r=0.14, k=1); feed(M, A, q, t, 'mini', keep=lambda c, u: ~wz(c) & ~hlr(uvw(u)) & ~tlr(uvw(u)) & bdy(uvw(u)), **PAINT); feed(M, A, q, t, 'mini', keep=lambda c, u: ~wz(c) & ~hlr(uvw(u)) & ~tlr(uvw(u)) & ~bdy(uvw(u)), r=0.6)
    wheels(M, A, W3, h3, [(1.92 * s, 0.775 * s, fx * s, 0.775 * s, 1), (1.92 * s, 0.775 * s, rx * s, 0.775 * s, 2)], w3); fin('labo', M)
    # 시내버스(낮: 창이 짙은 유리 / 밤: 안이 들여다보인다)
    s = 0.0885; t = turn('+x', s, (0, 1.46 * s - 0.055, 0), (1, 1.12, 1)); wx = lambda c: ((np.hypot(c[:, 2] + 35.98 * s, c[:, 1] - 5.8 * s) < 6.0 * s) | (np.hypot(c[:, 2] - 24.6 * s, c[:, 1] - 5.8 * s) < 6.0 * s)) & (np.abs(c[:, 0]) > 8.9 * s)
    M, G, N, Q4 = Mesh(), Mesh(), Mesh(), Mesh(); axb = lambda c: np.stack([np.clip(c[:, 0], -52, 52), np.full(len(c), 15.0), np.zeros(len(c))], 1)
    for i, m in enumerate(B):
        k = m['mat']
        if i == 0 or 8 <= i <= 13 or i in (1, 3): continue      # 글자판·바퀴·전광판 유리
        m = orient(m, axb)
        if k == 'glass': hd = lambda c: (c[:, 2] < -5.2) & (c[:, 1] < 1.45); Pq, Iq = t(m['pos'], 0), m['idx']; bk = np.cross(Pq[Iq[:, 1]] - Pq[Iq[:, 0]], Pq[Iq[:, 2]] - Pq[Iq[:, 0]])[:, 2] > 0; m1 = dict(m, idx=np.where(bk[:, None], Iq[:, ::-1], Iq), nrm=np.where(t(m['nrm'], 1)[:, 2:] > 0, -m['nrm'], m['nrm'])); feed(M, A, m1, t, keep=lambda c, u: hd(c), c=(0.72, 0.73, 0.74), r=0.05, m=0.35, k=1); feed(G, A, m, t, keep=lambda c, u: ~hd(c), **GLASS); continue
        if k in ('seat', 'wood', 'light'): feed(N, A, m, t, c={'seat': (0.10, 0.17, 0.36), 'wood': (0.30, 0.31, 0.33), 'light': (1, 0.96, 0.88)}[k], r=0.8, k=3, ao=1); continue
        f = {'chrome': dict(c=(0.42, 0.43, 0.44), r=0.3, m=0.6), 'material_7': dict(c=(0.62, 0.63, 0.65), r=0.3), 'standard': dict(c=(1, 1, 1), r=0.22, p=1), 'standard21': dict(c=(1, 1, 1), r=0.22, p=2), 'standard2': dict(c=(1, 1, 1), r=0.22, p=3), 'standard111': dict(c=(0.55, 0.09, 0.01), r=0.12), 'standard1111': dict(c=(0.30, 0.012, 0.01), r=0.1, k=1), 'standard11111': dict(c=(0.6, 0.6, 0.6), r=0.12), 'standard11': dict(c=(0.75, 0.75, 0.75), r=0.4)}.get(k, dict(c=(0.016, 0.016, 0.017), r=0.45)); feed(M, A, m, t, keep=(lambda c, u: ~wx(c)) if k == 'chrome' else None, **f)
    P = t(B[3]['pos'], 0); lo, hi = P.min(0), P.max(0); z = lo[2] - 0.012; Q = np.array([[lo[0], hi[1], z], [hi[0], hi[1], z], [hi[0], lo[1], z], [lo[0], lo[1], z]])
    for q, n in ((G, 'led'), (N, 'led2')): q.add(Q, np.tile([[0, 0, -1.0]], (4, 1)), A.uv(n, [[1, 0], [0, 0], [0, 1], [1, 1]]), [[0, 1, 2], [0, 2, 3]], r=0.4, k=4)
    x, y0, y1, zf, zb = 12.4 * s, 0.78, 2.80, -57 * s, 57 * s; ym = 1.45; tb = [[[q - .09, 2.77, zf], [q + .09, 2.77, zf], [q + .09, 2.77, zb], [q - .09, 2.77, zb]] for q in (-.55, .55)]      # 안쪽 상자: 밝은 천장, 어두운 바닥, 허리 높이까지의 벽
    for V4, N4, c4 in (([[-x, y1, zf], [x, y1, zf], [x, y1, zb], [-x, y1, zb]], (0, -1, 0), (0.62, 0.61, 0.57)), (tb[0], (0, -1, 0), (1, .97, .9)), (tb[1], (0, -1, 0), (1, .97, .9)), ([[-x, y0, zb], [x, y0, zb], [x, y0, zf], [-x, y0, zf]], (0, 1, 0), (0.16, 0.16, 0.17)), ([[-x, y0, zf], [-x, ym, zf], [-x, ym, zb], [-x, y0, zb]], (1, 0, 0), (0.34, 0.34, 0.33)), ([[x, y0, zb], [x, ym, zb], [x, ym, zf], [x, y0, zf]], (-1, 0, 0), (0.34, 0.34, 0.33)), ([[-x, y0, zb], [-x, ym, zb], [x, ym, zb], [x, y0, zb]], (0, 0, -1), (0.34, 0.34, 0.33))):
        I4 = np.array([[0, 1, 2], [0, 2, 3]]); Q = np.array(V4, float); I4 = I4 if np.dot(np.cross(Q[1] - Q[0], Q[2] - Q[0]), N4) > 0 else I4[:, ::-1]; N.add(Q, np.tile([N4], (4, 1)), A.mid('white', 4), I4, c=c4, r=0.9, k=4 if c4[0] == 1 else 3)
    wheels(Q4, A, W1, h1, [(13.25 * s, 0.51, -35.98 * s, 0.51, 1)], w1); wheels(Q4, A, W2, h2, [(13.2 * s, 0.51, 24.6 * s, 0.51, 2)], w2); fin('bus', M, G, N, Q4)
    # 관광버스: 옆면에 물결 무늬
    M = Mesh(); t = turn('+z', 0.95, (0, 0.03 * 0.95, 0)); s = 0.95; fz, rz = -3.485 * s, 2.595 * s; wq = lambda c: ((np.hypot(c[:, 2] - fz, c[:, 1] - 0.53 * s) < 0.56 * s) | (np.hypot(c[:, 2] - rz, c[:, 1] - 0.53 * s) < 0.56 * s)) & (np.abs(c[:, 0]) > 0.5)
    for m in E:
        k = m['mat']
        if k == 'inter' or k == 'bodi': continue
        if k == 'kaca': feed(M, A, m, t, **GLASS); continue
        if k == 'Lamp.001': feed(M, A, m, t, keep=lambda c, u: c[:, 2] < -5, c=(0.75, 0.76, 0.78), r=0.1, m=0.3, k=1); feed(M, A, m, t, keep=lambda c, u: c[:, 2] > 5.4, c=(0.40, 0.012, 0.01), r=0.1, k=1); feed(M, A, m, t, keep=lambda c, u: np.abs(c[:, 2]) <= 5, c=(0.6, 0.18, 0.02), r=0.2); continue
        if k == 'putih' and np.ptp(m['pos'][:, 1]) < 0.7: continue      # 바퀴 살
        cut = lambda c, u: ~wq(c)
        if k == 'bodi3':
            P = t(m['pos'], 0); N = t(m['nrm'], 1); side = np.abs(N[:, 0]) > 0.55; u = np.stack([np.where(P[:, 0] > 0, 1, 1) * (P[:, 2] / s + 6.25) / 12.3, 1 - P[:, 1] / 3.3], 1); m2 = dict(m, uv=np.clip(u, 0.002, 0.998)); I = m['idx']; sd = side[I].sum(1) >= 2; feed(M, A, dict(m2, idx=I[sd]), t, 'coach', keep=cut, c=(1, 1, 1), r=0.2); feed(M, A, dict(m, idx=I[~sd]), t, keep=cut, **PAINT); continue
        feed(M, A, m, t, keep=cut, **(dict(c=(0.60, 0.61, 0.62), r=0.35) if k == 'putih' else dict(c=(0.014, 0.014, 0.015), r=0.35)))
    wheels(M, A, W1, h1, [(1.225 * s, 0.515 * s, fz, 0.515 * s, 1)], w1); wheels(M, A, W2, h2, [(1.225 * s, 0.515 * s, rz, 0.515 * s, 2)], w2); fin('coach', M)
    moto(A, O, io_, S, meta, fin)
    A.save('cars.webp', 82); return A, S, meta

# ---------- 시설물 ----------
def gsh(x): return np.clip(np.asarray(x, np.float32), 0, 1)
def steel(w=1024, h=96):      # 가드레일 철판(가로 4 m, 세로 = 물결을 편 폭): 아연 꽃무늬, 흘러내린 때, 볼트 둘레의 녹, 이음매
    import cv2
    g = np.random.default_rng(5); m = np.ones((h, w), np.uint8); n = 5200; m[g.integers(0, h, n), g.integers(0, w, n)] = 0; _, lb = cv2.distanceTransformWithLabels(m, cv2.DIST_L2, 5, labelType=cv2.DIST_LABEL_PIXEL); v = g.random(lb.max() + 1).astype(np.float32)[lb]; y = np.arange(h)[:, None] / h; x = np.arange(w)[None] / w * 4 - 2
    L = 0.70 * (1 + (v - .5) * .13) * (0.92 + .16 * noise(w, h, 260, 1)); a = np.stack([L * .975, L, L * 1.015], -1); dirt = np.clip(noise(w, h, 90, 2) * 1.5 - .55, 0, 1) * (0.25 + .75 * np.clip(np.exp(-((y - .60) / .07) ** 2) + np.exp(-((y - .10) / .05) ** 2) + np.clip((y - .86) / .14, 0, 1), 0, 1)); st = np.zeros((h, w), np.float32)
    for k in range(150): c = g.random() * w; l = .15 + g.random() * .7; y0 = g.choice([0, 0, .36, .52]); d = (np.arange(w) - c); d = np.minimum(np.abs(d), w - np.abs(d)); st += np.exp(-(d / (.6 + g.random() * 1.8)) ** 2)[None] * np.clip(1 - (y - y0) / l, 0, 1) * (y >= y0) * (.10 + .32 * g.random())
    rust = np.zeros((h, w), np.float32)
    for z in (-1, .9, 1, 1.1, 1.17):
        for q in ((.5,) if z in (-1, 1) else (.13, .38, .62, .87) if z < 1.15 else ()): dy = (y - q) * h; dx = (x - z) * w / 4; rust += np.exp(-(dx * dx + dy * dy) / 30) * .55 + np.exp(-(dx / 2.2) ** 2) * np.clip(1 - dy / 30, 0, 1) * (dy > 0) * .35
    rust *= .35 + 1.0 * noise(w, h, 40, 3); mx = lambda a, c, k: a * (1 - k[..., None]) + np.float32(c) * k[..., None]; a = mx(a, (.36, .32, .27), gsh(dirt * .62 + st * .55)); a = mx(a, (.42, .22, .11), gsh(rust)); lap = np.exp(-((x - 1.165) * w / 4 / 1.1) ** 2) * .75 + np.exp(-np.clip((x - 1.165) * w / 4, 0, 99) / 5) * (x > 1.165) * .28; return gsh(a * (1 - lap[..., None]))
def posttex(k, w=64, h=256):      # 시선 유도봉을 편 그림(위 → 아래, 0.9 m). 0 흰 몸에 빨간 반사 띠, 1 주황 몸에 흰 반사 띠 셋
    y = (1 - np.arange(h)[:, None] / h) * (.9 if k == 0 else .8); x = np.arange(w)[None] / w; n = noise(w, h, 40, 11 + k); a = np.ones((h, w, 1), np.float32) * np.float32([.90, .905, .89] if k == 0 else [.90, .33, .075]) * (0.94 + .10 * n[..., None]); hx_ = ((np.arange(w)[None] + (np.arange(h)[:, None] // 3 % 2) * 2) % 4 < 1) | (np.arange(h)[:, None] % 3 < 1)
    for lo, hi in (((.58, .76),) if k == 0 else ((.66, .73), (.51, .58), (.36, .43))): b = ((y > lo) & (y < hi)).astype(np.float32); c = np.float32([.80, .10, .115] if k == 0 else [.92, .925, .92]); c = c * (1 + .10 * hx_[..., None]); e = np.exp(-(np.minimum(np.abs(y - lo), np.abs(y - hi)) / .004) ** 2) * .3; a = a * (1 - b[..., None]) + c * b[..., None]; a = a * (1 - e[..., None])
    d = gsh(np.clip(1.15 - y / .20, 0, 1) * (.25 + .9 * n) + np.clip(noise(w, h, 24, 21 + k) * 2.4 - 1.65, 0, 1) * .35); a = a * (1 - d[..., None] * .75) + np.float32([.30, .26, .21]) * d[..., None] * .75; return gsh(a)
def poletex(w=64, h=256):      # 가로등 기둥(색은 꼭짓점이 준다): 빗물 자국, 긁힌 자리, 밑동의 흙먼지, 떼어 낸 전단 자국
    import cv2
    g = np.random.default_rng(8); y = np.arange(h)[:, None] / h; a = .93 + .07 * noise(w, h, 30, 31); st = cv2.GaussianBlur(np.repeat(g.random((1, w)).astype(np.float32), h, 0), (0, 0), 1); a = a * (1 - .16 * np.clip(st * 2 - .9, 0, 1) * (.4 + .6 * noise(w, h, 60, 32))); c = np.stack([a] * 3, -1); d = np.clip((y - .86) / .14, 0, 1) * (.3 + .7 * noise(w, h, 20, 33)); c = c * (1 - .6 * d[..., None]) + np.float32([.62, .55, .46]) * .6 * d[..., None]
    for k in range(5): x0, y0 = g.integers(4, w - 22), int(h * (.70 + .10 * g.random())); c[y0:y0 + g.integers(5, 11), x0:x0 + g.integers(8, 18)] *= np.float32([1.05, 1.04, 1.0]) * (.80 + .35 * g.random())
    return gsh(c)
def filmtex(w=256, h=128):      # 곤포를 감은 흰 비닐(가로 = 둘레, 세로 = 길이): 겹쳐 감긴 띠와 당겨진 주름, 비치는 풀빛
    import cv2
    x = np.arange(w)[None] / w; y = np.arange(h)[:, None] / h; g = np.random.default_rng(4); a = np.full((h, w), .84, np.float32)
    for k in range(9): c = (k + .3 + .5 * g.random()) / 9; q = c + .018 * np.sin(x * 6.2832 * (1 + k % 2) + g.random() * 6) + .010 * np.sin(x * 6.2832 * 3 + g.random() * 6); d = y - q; a = a + (.05 * np.exp(-np.clip(d, 0, 9) / .05) * (d > 0) - (.05 + .06 * g.random()) * np.exp(-(d / .010) ** 2)) * (.5 + .5 * noise(w, h, 90, 70 + k))
    f = cv2.GaussianBlur(np.concatenate([g.random((h, w)).astype(np.float32)] * 3, 1), (0, 0), sigmaX=16, sigmaY=.8)[:, w:2 * w]; f = (f - f.mean()) / f.std(); e = cv2.GaussianBlur(np.concatenate([g.random((h, w)).astype(np.float32)] * 3, 1), (0, 0), sigmaX=5, sigmaY=2.2)[:, w:2 * w]; e = (e - e.mean()) / e.std(); a = a * (1 + .030 * f + .022 * e); t = .10 * np.clip(noise(w, h, 70, 43) * 1.8 - .7, 0, 1); return gsh(np.stack([a * (.985 - t), a * (1 - t * .45), a * (.985 - t * 1.1)], -1))
def cardtex(n=64):      # 종이 상자 한 면: 테이프와 모서리
    y, x = np.mgrid[0:n, 0:n] / (n - 1); a = np.float32([.68, .50, .33]) * (.93 + .12 * noise(n, n, 30, 81))[..., None]; e = np.minimum(np.minimum(x, 1 - x), np.minimum(y, 1 - y)); a = a * (1 - .22 * np.exp(-(e / .03) ** 2))[..., None]; t = (np.abs(x - .5) < .055) & (y < .42); a = np.where(t[..., None], np.float32([.80, .66, .46]), a); a[int(n * .60):int(n * .80), int(n * .12):int(n * .42)] *= .55; return gsh(a)
def petttex(w=64, h=64):      # 생수 묶음 한 면: 병 여섯 줄, 파란 뚜껑과 상표
    x = np.arange(w)[None] / w * 6; y = np.arange(h)[:, None] / h; u = (x % 1) * 2 - 1; b = .55 + .32 * np.exp(-((u + .35) / .16) ** 2) - .28 * np.abs(u) ** 4; a = np.stack([b * .86, b * .95, b], -1) * np.ones((h, 1, 1)); lb = (y > .42) & (y < .66); a = np.where(lb[..., None], a * np.float32([.25, .55, 1.0]) * 1.1, a); cp = (y < .10) & (np.abs(u) < .42); a = np.where(((y < .16) & (np.abs(u) > .42))[..., None], a * .35, a); a = np.where(cp[..., None], np.float32([.10, .28, .62]), a); return gsh(a)
def filmcap(n=128):      # 비닐 끝면: 가운데로 모인 주름
    y, x = np.mgrid[0:n, 0:n] / (n - 1) * 2 - 1; r = np.hypot(x, y); t = np.arctan2(y, x); a = .84 + .05 * np.sin(t * 23 + 3 * r) * r + .05 * np.sin(t * 41 - 5 * r) * r - .10 * np.exp(-(r / .12) ** 2) - .05 * (np.sin(r * 26 + t) > .93); return gsh(np.stack([a * .985, a, a * .995], -1))
def clothtex(w=256, h=128):      # 천막·파라솔 천: 옅은 구김과 박음질한 아랫단
    y = np.arange(h)[:, None] / h; a = .93 + .10 * (noise(w, h, 120, 51) - .5) + .05 * (noise(w, h, 40, 52) - .5); a = a * (1 - .22 * np.exp(-((y - .93) / .008) ** 2)) * (1 - .10 * np.exp(-((y - .02) / .02) ** 2)); return gsh(np.stack([a] * 3, -1))
def label(t, w, h, bg, fg, size, f2=None):      # 글자판
    im = Image.new('RGB', (w * 3, h * 3), bg); D = ImageDraw.Draw(im); f = ImageFont.truetype(FONT, size * 3); b = D.textbbox((0, 0), t, font=f); D.text(((w * 3 - b[2] - b[0]) / 2, (h * 3 - b[3] - b[1]) / 2), t, fill=fg, font=f); return np.asarray(im.resize((w, h), Image.LANCZOS), np.float32) / 255
def poster(w=128, h=192):      # 버스 정류장의 광고판: 이 앱의 코스 사진
    im = Image.open(os.path.join(HERE, 'thumbs', 'jeju-l.jpg')).convert('RGB'); W, H = im.size; q = int(H * w / h); x0 = int(W * .40); im = im.crop((x0, 0, x0 + q, H)).resize((w * 3, h * 3), Image.LANCZOS); D = ImageDraw.Draw(im); D.rectangle([0, h * 3 - 120, w * 3, h * 3], fill=(250, 250, 248)); D.text((22, 26), '바람을', font=ImageFont.truetype(FONT, 64), fill='white'); D.text((22, 98), '달리다', font=ImageFont.truetype(FONT, 64), fill='white'); D.text((22, h * 3 - 98), '제주 해안도로 자전거길', font=ImageFont.truetype(FONT, 29), fill=(30, 60, 90)); D.text((22, h * 3 - 54), '걷고 달리는 주말', font=ImageFont.truetype(FONT, 22), fill=(110, 120, 130)); return im.resize((w, h), Image.LANCZOS)
def mailtex(w=128, h=192):      # 우체통 앞면
    im = Image.new('RGB', (w * 3, h * 3), (196, 24, 28)); D = ImageDraw.Draw(im); D.rectangle([54, 128, 330, 164], fill=(20, 12, 12)); D.rectangle([44, 108, 340, 130], fill=(168, 18, 22)); D.rectangle([44, 130, 340, 134], fill=(90, 8, 10)); f = lambda s_: ImageFont.truetype(FONT, s_); D.text((192, 222), '우 체 통', font=f(44), fill=(250, 246, 240), anchor='mm'); D.rectangle([70, 286, 314, 420], fill=(244, 242, 236)); [D.rectangle([92, 312 + 26 * k, 292 - (k % 3) * 34, 318 + 26 * k], fill=(120, 120, 124)) for k in range(4)]; D.rectangle([40, 452, 344, 560], outline=(120, 10, 14), width=5); D.ellipse([300, 494, 322, 516], fill=(60, 50, 44)); a = np.asarray(im.resize((w, h), Image.LANCZOS), np.float32) / 255; return gsh(a * (.86 + .2 * noise(w, h, 50, 61))[..., None])

def bikeicon(D, x, y, s, col, w):      # 자전거 그림(가운데 x, y, 바퀴 사이 s)
    r = s * .33; a, b = (x - s / 2, y), (x + s / 2, y); [D.ellipse([q[0] - r, q[1] - r, q[0] + r, q[1] + r], outline=col, width=w) for q in (a, b)]; bb, st, hd = (x - s * .06, y + s * .02), (x - s * .20, y - s * .46), (x + s * .30, y - s * .46)
    for L in ([a, bb, st, a], [bb, (x + s * .33, y - s * .36), st], [b, hd, (x + s * .27, y - s * .60), (x + s * .42, y - s * .60)], [st, (x - s * .23, y - s * .56)], [(x - s * .34, y - s * .57), (x - s * .13, y - s * .57)]): D.line(L, fill=col, width=w, joint='curve')
def featherart(i, w=64, h=288):      # 깃발 배너의 그림(폭 0.68 m × 높이 2.98 m). 위쪽은 휜 깃대에 가려진다
    k = 6; W, H = w * k, h * k; y, x = np.mgrid[0:H, 0:W].astype(np.float32); y /= H; x /= W; c0, c1, c2 = (((10, 52, 176), (22, 122, 226), (255, 150, 26)), ((255, 128, 10), (255, 178, 40), (16, 40, 120)), ((248, 249, 250), (232, 238, 246), (24, 92, 214)), ((6, 116, 88), (18, 164, 116), (250, 214, 60)))[i]; a = np.float32(c0) * (1 - y)[..., None] + np.float32(c1) * y[..., None]
    for d, s in ((.885, .05), (.955, .018)): a[np.abs(y - d - .035 * np.sin(x * 3.4 + 1.5 * i)) < s / 2] = c2
    im = Image.fromarray(np.uint8(np.clip(a, 0, 255))); D = ImageDraw.Draw(im); ink = (22, 52, 130) if i == 2 else (255, 255, 255); bikeicon(D, W * .5, H * .285, W * .42, ink, int(W * .035)); f = lambda s_: ImageFont.truetype(FONT, int(s_ * k))
    if i == 0: t = Image.new('L', (int(H * .46), W)); ImageDraw.Draw(t).text((t.width / 2, W / 2), 'INDOOR RIDE', font=f(18.5), fill=255, anchor='mm'); t = t.rotate(90, expand=True); im.paste(Image.new('RGB', t.size, ink), (0, int(H * .355)), t)
    else: T = ('', '힘내라힘!', '인도어라이드', '완주응원')[i]; st = min(.13, .46 / len(T)); y0 = .365 + (.46 - st * len(T)) / 2; [D.text((W / 2, H * (y0 + st * (j + .5))), ch, font=f(min(36, st * h * 1.02)), fill=ink, anchor='mm') for j, ch in enumerate(T)]
    a = np.asarray(im.resize((w, h), Image.LANCZOS), np.float32) / 255; return gsh(a * (.94 + .12 * (noise(w, h, 40, 71 + i) - .5) + .05 * (noise(w, 2, 9, 81 + i)[:1] - .5))[..., None])
def wallart(w=448, h=160):      # 시상대 뒤의 배경 벽(4.6 × 2.55 m)
    W, H = 1840, 1020; im = Image.new('RGB', (W, H), (246, 248, 250)); D = ImageDraw.Draw(im); B, N, O = (20, 88, 214), (14, 34, 96), (255, 146, 24); f = lambda s_: ImageFont.truetype(FONT, s_)
    D.polygon([(0, 0), (430, 0), (120, H), (0, H)], fill=B); D.polygon([(430, 0), (490, 0), (180, H), (120, H)], fill=O); D.polygon([(W, 0), (W, H), (W - 430, H), (W - 120, 0)], fill=N); D.polygon([(W - 120, 0), (W - 430, H), (W - 480, H), (W - 170, 0)], fill=O)
    bikeicon(D, W * .5, 300, 250, N, 17); D.text((W * .5, 520), 'INDOOR RIDE', font=f(150), fill=N, anchor='mm'); D.text((W * .5, 690), '인도어 라이드', font=f(96), fill=B, anchor='mm'); D.rectangle([0, 846, W, H], fill=N); [D.text((W * (j + .5) / 4, 930), 'INDOOR RIDE', font=f(56), fill=(255, 255, 255) if j % 2 else O, anchor='mm') for j in range(4)]
    a = np.asarray(im.resize((w, h), Image.LANCZOS), np.float32) / 255; return gsh(a * (.95 + .10 * (noise(w, h, 90, 91) - .5))[..., None])
def numart(n, col, w=64, h=64): return label(n, w, h, col, (255, 255, 255), 52)
def feather(i, A, G, k):      # 깃발 배너 3.4 m: 휜 깃대에 끼운 천. 천은 길 반대쪽(-X)으로, 면은 길 방향(±Z)을 본다. 앞뒤 천을 따로 두어 어느 쪽에서나 글씨가 바로 읽힌다
    T = 3.36; px = lambda y: -.50 * np.clip((y - 2.15) / (T - 2.15), 0, 1) ** 2.1; Y = np.r_[-.2, 1.2, 2.15, np.linspace(2.15, T, 6 if k else 3)[1:]]; pp = np.stack([px(Y), Y, Y * 0], 1); putm(G, A, pipe(pp, np.interp(Y, [0, T], [.020, .009]), 6 if k else 3, cap=(0, 1 if k else 0)), c=(.72, .73, .74), r=.3, m=.3)
    nu, nv = (4, 13) if k else (1, 5); v, u = np.mgrid[0:nv + 1, 0:nu + 1].astype(float); v = (v / nv) ** .92; u /= nu; yi, yo = .44 + v * (T - .02 - .44), .80 + v * (T - .02 - .80); e = np.clip((v - .84) / .16, 0, 1); xo = -.66 + .16 * e * e * (3 - 2 * e); y = yi + (yo - yi) * u; xi = px(yi) - .012; x = xi + (np.minimum(xo, xi - .001) - xi) * u
    z = u * (.050 * np.sin(4.6 * v + 1.7 * i + .6) + .030 * np.sin(8 * v + 4 * u + 2.3 * i)) * (1 - .6 * v) if k else u * .05 * np.sin(4.6 * v + 1.7 * i + .6) * (1 - .6 * v); I = np.array([q for r_ in range(nv) for j in range(nu) for b in [r_ * (nu + 1) + j] for q in ([b, b + 1, b + nu + 1], [b + 1, b + nu + 2, b + nu + 1])])
    for s in (1, -1):
        P = np.stack([x, y, z + s * .005], -1).reshape(-1, 3); f_ = np.cross(P[I[:, 1]] - P[I[:, 0]], P[I[:, 2]] - P[I[:, 0]]); J = np.where((f_[:, 2] * s < 0)[:, None], I[:, ::-1], I); N = np.zeros_like(P); [np.add.at(N, J[:, q], np.cross(P[J[:, 1]] - P[J[:, 0]], P[J[:, 2]] - P[J[:, 0]])) for q in range(3)]; N /= np.maximum(1e-9, np.linalg.norm(N, axis=1))[:, None]; un = -P[:, 0] / .68; putm(G, A, (P, N, np.stack([1 - un if s > 0 else un, (3.38 - P[:, 1]) / 2.98], 1), J), 'flag%d' % i, c=(.92, .92, .92), r=.7, k=5)
    putm(G, A, box((-.22, 0, -.22), (.22, .085, .22), skip=[(1, -1)]), c=(.022, .023, .025), r=.5); k and putm(G, A, pipe([(0, .08, 0), (0, .34, 0)], .032, 7, cap=(0, 1)), c=(.03, .03, .032), r=.45)
def stage(A, G, k):      # 시상대 5 m(길 쪽 = +X): 무대, 1·2·3위 단, 철골 기둥에 건 배경 벽, 스피커 하나(글씨를 가리지 않는 쪽)
    al = dict(c=(.62, .63, .64), r=.32, m=.6); putm(G, A, box((-1.25, .285, -2.5), (1.25, .30, 2.5), skip=[(1, -1)]), 'cloth', c=(.050, .052, .058), r=.95); putm(G, A, box((-1.24, 0, -2.49), (1.24, .285, 2.49), skip=[(1, 1), (1, -1)]), 'cloth', c=(.020, .062, .30), r=.8)
    for z0, h_, n in ((-.5, .56, 'n1'), (.5, .40, 'n2'), (-1.5, .27, 'n3')): putm(G, A, box((.05, .30, z0 + .005), (.75, .30 + h_, z0 + .995), skip=[(1, -1), (0, 1)]), c=(.80, .81, .81), r=.4); a = np.array([[.752, .30 + h_, z0 + .995], [.752, .30 + h_, z0 + .005], [.752, .30, z0 + .005], [.752, .30, z0 + .995]]); q = .5 / max(h_, .01) * .5; putm(G, A, quad(a, [[-.0 + .5 - q, 0], [.5 + q, 0], [.5 + q, 1], [.5 - q, 1]]) if q <= .5 else quad(a, [[0, .5 - .25 / q], [1, .5 - .25 / q], [1, .5 + .25 / q], [0, .5 + .25 / q]]), n, c=(1, 1, 1), r=.35)
    W = [[-1.08, 3.0, 2.3], [-1.08, 3.0, -2.3], [-1.08, .45, -2.3], [-1.08, .45, 2.3]]; putm(G, A, quad(W, [[0, 0], [1, 0], [1, 1], [0, 1]]), 'wall', c=(.95, .95, .95), r=.65); putm(G, A, quad([[-1.10, y, z] for _, y, z in (W[1], W[0], W[3], W[2])], [[0, 0], [1, 0], [1, 1], [0, 1]]), 'cloth', c=(.5, .5, .5), r=.8)
    d = .11
    if not k: [putm(G, A, box((-1.1 - d, .3, z - d), (-1.1 + d, 3.25, z + d), skip=[(1, -1)]), c=(.22, .225, .23), r=.4, m=.4) for z in (-2.44, 2.44)]; putm(G, A, box((-1.1 - d, 3.03, -2.33), (-1.1 + d, 3.25, 2.33), skip=[(2, 1), (2, -1)]), c=(.22, .225, .23), r=.4, m=.4); return
    rod = lambda a, b, r_=.0075, n=3: putm(G, A, pipe([a, b], r_, n), **al)
    for z in (-2.44, 2.44):
        for sx in (-1, 1):
            for sz in (-1, 1): rod((-1.1 + sx * d, .3, z + sz * d), (-1.1 + sx * d, 3.25, z + sz * d), .019, 5)
        for j in range(9): y0, y1 = .34 + .32 * j, .34 + .32 * (j + 1); s = 1 if j % 2 else -1; rod((-1.1 + d, y0, z - s * d), (-1.1 + d, y1, z + s * d)); rod((-1.1 - s * d, y0, z + (d if z < 0 else -d)), (-1.1 + s * d, y1, z + (d if z < 0 else -d)))
        putm(G, A, box((-1.1 - .2, .30, z - .2), (-1.1 + .2, .315, z + .2), skip=[(1, -1)]), c=(.3, .3, .31), r=.4, m=.5)
    for sx in (-1, 1):
        for y in (3.03, 3.25): rod((-1.1 + sx * d, y, -2.33), (-1.1 + sx * d, y, 2.33), .019, 5)
    for j in range(15): z0 = -2.33 + 4.66 / 15 * j; s = j % 2; rod((-1.1 + d, 3.03 + .22 * s, z0), (-1.1 + d, 3.25 - .22 * s, z0 + 4.66 / 15))
    for z in (-2.2,): putm(G, A, pipe([(.95, .3, z), (.95, 1.45, z)], .02, 6), c=(.03, .03, .03), r=.4); putm(G, A, box((.80, 1.42, z - .17), (1.10, 2.02, z + .17)), c=(.018, .018, .02), r=.55); [putm(G, A, pipe([(1.095, y, z), (1.108, y, z)], [r_, r_ * .94], 12, cap=(0, 1)), c=(.05, .05, .052), r=.35) for y, r_ in ((1.62, .135), (1.87, .075))]
def lamp(A, H, col, G, near):      # 가로등: 받침·기둥·굽은 팔 + 코브라 등(내려받은 모델). 등 유리의 가운데가 길 쪽으로 높이의 0.2 배
    k = H / 5.6; n = 12 if near else 5; pt = lambda y: 1 - y / (H * .86); b = dict(c=col, r=.42, m=.25)
    if near:
        putm(G, A, box((-.16, -.05, -.16), (.16, .022, .16), skip=[(1, -1)]), c=(.20, .20, .20), r=.8); [putm(G, A, pipe([(x, .02, z), (x, .06, z)], .015, 5, cap=(0, 1)), c=(.3, .3, .3), r=.5, m=.5) for x in (-.125, .125) for z in (-.125, .125)]
        putm(G, A, pipe([(0, .02, 0), (0, .26, 0), (0, .33, 0), (0, .36, 0)], [.112, .106, .098, .07 * k], n, u=(0, 1, .99, .93)), 'pole', **b); putm(G, A, box((-.078 * k, .72, -.042), (-.05, 1.14, .042), skip=[(0, 1)]), c=[x * .9 for x in col], r=.5, m=.2)
    putm(G, A, pipe([(0, -.05, 0), (0, H * .86, 0)] if not near else [(0, y * H * .86, 0) for y in (.06, .3, .6, .86, 1)], [.076 * k, .046 * k] if not near else [.072 * k, .066 * k, .058 * k, .050 * k, .046 * k], n, u=(0, 1, 1, 0)), 'pole', **b)
    L = [m for i, m in enumerate(load('lampb')[0]) if i == 0]; s = .0254 * (.82 if H < 6 else 1.0); xl = .2 * H; x0 = xl - 24.8 * s; yb = .962 * H; T = lambda v, q: (v * [-1, 1, -1] if q else np.stack([x0 + (85.3 - v[:, 0]) * s, yb + (v[:, 1] - 403.1) * s, -(v[:, 2] + 168.25) * s], 1)); hd = dec(L, 300 if near else 34, T, e=.08 if near else .5, fl=('Prune',) if near else ('Prune', 'Permissive')); feed(G, A, hd, SAME, c=[min(.5, x * 1.5 + .05) for x in col], r=.4, m=.2)
    y1, ye = H * .86, yb + 3.0 * s; q = [(0, y1 - .02, 0), (.012, y1 + (ye - y1) * .45, 0), (.07, y1 + (ye - y1) * .74, 0), (.20, y1 + (ye - y1) * .92, 0), (.38, ye - .008, 0), (x0 + .06, ye, 0)]; q = q if near else [q[0], q[2], q[5]]; putm(G, A, pipe(q, np.linspace(.040, .028, len(q)) * k, 8 if near else 4), c=col, r=.42, m=.25)
    e = pipe([(xl, yb - .004, 0), (xl, yb + .03, 0)], [.17 * k, .17 * k], 10 if near else 5, cap=(2 if near else 1, 0), rx=.72, up=(1, 0, 0)); putm(G, A, e, c=(.80, .80, .76), r=.12, k=1)
W_BEAM = [(-.004, .790), (0, .786), (.006, .772), (.036, .752), (.070, .738), (.078, .722), (.078, .690), (.070, .674), (.030, .655), (.008, .640), (.008, .620), (.030, .605), (.070, .586), (.078, .570), (.078, .538), (.070, .522), (.036, .508), (.006, .488), (0, .474), (-.004, .470)]
def guard(A, G, near, refl):      # 가드레일 4 m: 물결 철판 + 둥근 기둥 둘 + 받침쇠 + 볼트(이음매는 z = 1 의 기둥 자리)
    p = np.array(W_BEAM if near else [W_BEAM[i] for i in (1, 5, 6, 9, 10, 13, 14, 18)], float); L = np.r_[0, np.cumsum(np.linalg.norm(np.diff(np.array(W_BEAM, float), axis=0), axis=1))]; L /= L[-1]; v = L if near else L[[1, 5, 6, 9, 10, 13, 14, 18]]; d = np.gradient(p, axis=0); n = np.stack([-d[:, 1], d[:, 0]], 1); n /= np.linalg.norm(n, axis=1)[:, None]; k = len(p); P = np.concatenate([np.stack([p[:, 0], p[:, 1], np.full(k, z)], 1) for z in (-2.005, 2.005)]); N = np.tile(np.stack([n[:, 0], n[:, 1], np.zeros(k)], 1), (2, 1)); U = np.concatenate([np.stack([np.full(k, u), v], 1) for u in (0, 1)]); I = np.concatenate([[[i, i + 1, i + k], [i + 1, i + k + 1, i + k]] for i in range(k - 1)]); f = np.cross(P[I[:, 1]] - P[I[:, 0]], P[I[:, 2]] - P[I[:, 0]]); I = np.where(((N[I[:, 0]] * f).sum(1) < 0)[:, None], I[:, ::-1], I); st = dict(c=(1, 1, 1), r=.42, m=.35)
    putm(G, A, (P, N, U, I), 'beam', **st); pc = dict(c=(.80, .80, .80), r=.5, m=.3)
    for z in (-1, 1):
        putm(G, A, pipe([(-.145, -.3, z), (-.145, .80, z)], .058, 10 if near else 4, u=(.0, .09, 1, 0), cap=(0, 2 if near else 0)), 'beam', **pc)
        if near: putm(G, A, box((-.10, .545, z - .04), (.006, .715, z + .04), skip=[(0, 1)]), c=(.26, .265, .27), r=.5, m=.3)
    if near:
        xp = lambda y: float(np.interp(-y, [-q[1] for q in W_BEAM], [q[0] for q in W_BEAM])); [putm(G, A, pipe([(xp(y) - .004, y, z), (xp(y) + .012, y, z)], [.0165, .012], 5, cap=(0, 1), up=(0, 1, 0)), c=(.36, .34, .32), r=.45, m=.45) for y, z in [(y, z) for y in (.755, .664, .596, .505) for z in (.905, 1.095)] + [(.63, -1), (.63, 1)]]
    if refl:
        putm(G, A, box((-.004, .77, -1.012), (.004, .86, -.988)), c=(.3, .3, .3), r=.5, m=.4)
        for s, c in ((1, (.80, .36, .02)), (-1, (.78, .79, .78))): putm(G, A, pipe([(0, .905, -1), (0, .905, -1 + s * .014)], [.054, .050], 14 if near else 6, cap=(0, 1), up=(0, 1, 0)), c=c, r=.16)
def fence(A, G, near, flip):      # 통나무 울타리 4 m(내려받은 모델 두 마디). 가로대가 길 쪽
    m = load('fencew')[0][0]; P = m['pos']; s = .0148; c = P[m['idx']]; keep = ~((c[..., 0].max(1) < -60) & (np.ptp(c[..., 1], axis=1) >= 0) & (c[..., 0].min(1) > -70.5) & (c[..., 2].max(1) < 7) & (c[..., 2].min(1) > -1.5)); m = dict(m, idx=m['idx'][keep]); m = m if near else dec(m, 44, SAME, e=.5, uvw=.5, fl=('Prune', 'Permissive'))
    for q in (0, 1): f = 1 if (q ^ flip) else -1; xz = 61.2 if f > 0 else 61.2; T = (lambda f, z0: lambda v, n: np.stack([-v[:, 2] * f, v[:, 1], v[:, 0]], 1) if n else np.stack([-(v[:, 2] - 1.0) * f * s, v[:, 1] * s - .16, (v[:, 0] - 61.2) * s + z0], 1))(f, -1 + 2 * q); m2 = m if f > 0 else dict(m, idx=m['idx'][:, ::-1]); feed(G, A, m2, T, 'log', c=(.92, .84, .76), r=.9)
def post(A, G, near, k):
    n = 12 if near else 5
    if k == 0: putm(G, A, pipe([(0, -.3, 0), (0, 0, 0), (0, .45, 0), (0, .87, 0), (0, .895, 0)] if near else [(0, -.3, 0), (0, 0, 0), (0, .9, 0)], [.057, .056, .055, .054, .045] if near else [.057, .056, .053], n, u=(0, 1, 1, 0), cap=(0, 2 if near else 1)), 'postA', r=.5); G.L[-1]['U'] = A.uv('postA', np.stack([np.tile(np.arange(n + 1) / n, 5 if near else 3).tolist() + [.5] * (n + 1), (np.repeat([1, 1, .5, .033, .005] if near else [1, 1, 0], n + 1)).tolist() + [.005] * (n + 1)], 1)); return
    putm(G, A, pipe([(0, -.02, 0), (0, .022, 0), (0, .035, 0)], [.10, .10, .06], n, cap=(0, 1)), c=(.03, .03, .032), r=.8) if near else None; y = [.02, .4, .77, .80] if near else [.0, .8]; putm(G, A, pipe([(0, a, 0) for a in y], [.042, .040, .040, .030] if near else .041, n, cap=(0, 2 if near else 1)), 'postB', r=.45); G.L[-1]['U'] = A.uv('postB', np.stack([np.tile(np.arange(n + 1) / n, len(y)).tolist() + [.5] * (n + 1), np.repeat([1 - a / .8 for a in y], n + 1).tolist() + [.004] * (n + 1)], 1))
def Mesh_(q): m = Mesh(); m.L = [q]; return m.cat()
def bike(part, n, T, G, A, col):      # 라이더 자료에서 자전거만 꺼내 세워 둔 자전거로 쓴다
    R_ = os.path.join(HERE, 'assets', 'people', ''); q = json.load(open(R_ + 'rider.json'))['lod'][part]; b = open(R_ + 'rider.bin', 'rb').read(); o = q['o']; k = q['n']; P = np.frombuffer(b, np.int16, k * 4, o).reshape(-1, 4)[:, :3] / 32767 * 1.7; o += k * 8; N = np.frombuffer(b, np.int8, k * 4, o).reshape(-1, 4)[:, :3] / 127.0; o += k * 4 + k * 4 + k * 4 + k * 4 + k * 4; pt = np.frombuffer(b, np.uint8, k * 4, o).reshape(-1, 4)[:, 0]; o += k * 4; I = np.frombuffer(b, np.uint16 if k < 65536 else np.uint32, q['t'] * 3, o).reshape(-1, 3).astype(int)
    C = {18: (col, .15, 0), 19: ((.6, .6, .6), .2, 0), 20: ((.02, .02, .021), .3, 0), 21: ((.025, .025, .026), .7, 0), 22: ((.02, .02, .02), .5, 0), 23: ((.022, .022, .022), .85, 0), 24: ((.03, .03, .032), .25, 0), 25: ((.55, .56, .57), .25, .8), 29: ((.12, .12, .12), .4, .6), 30: ((.35, .35, .36), .35, .7), 31: ((.03, .03, .03), .5, 0)}; M = Mesh()
    if part == 2:      # 먼 모양: 바퀴는 고리 한 겹(살과 타이어를 줄이면 막힌 판이 된다)
        [C.pop(q) for q in (23, 24, 30, 29)]; a = np.arange(13) / 12 * 2 * np.pi; u = np.zeros((26, 2)); K_ = np.array([t for i in range(12) for t in ([i, i + 1, i + 13], [i + 1, i + 14, i + 13])]); [G.add(T(np.stack([np.zeros(26), .342 + np.outer([.337, .285], np.sin(a)).ravel(), z_ + np.outer([.337, .285], np.cos(a)).ravel()], 1), 0), T(np.tile([[1., 0, 0]], (26, 1)), 1), A.mid('white', 26), K_, c=(.022, .022, .022), r=.7) for z_ in (.4866, -.4863)]
    for p, (c, r_, m_) in C.items(): J = I[pt[I[:, 0]] == p]; len(J) and feed(M, A, dict(name='bike', pos=P, nrm=N, uv=None, idx=J), SAME, c=c, r=r_, m=m_)
    L = [pack(Mesh_(q)) for q in M.L]; ar = np.array([max(1e-4, area(q['P'], q['I']).sum()) ** .6 for q in L]); ar /= ar.sum(); L = [q[0][0] for q in simplify([(q, [[max(6, int(n * a)), .12 if n > 500 else .6, 'Prune', 'Permissive']], dict(n=.12, uv=0, c=.5)) for q, a in zip(L, ar)])]; R = join([q for q in L if len(q['I'])]); G.add(T(R['P'], 0), T(R['N'], 1), A.mid('white', len(R['P'])), R['I'], c=R['c'], r=R['r'], m=R['m'])

def vendclean(q):      # 자판기 앞면: 상표로 읽히는 글자와 딱지를 지우고 음료 그림은 살짝 흐린다
    import cv2
    a = np.asarray(q).copy(); H, W = a.shape[:2]; R = lambda x0, y0, x1, y1: (slice(int(y0 * H), int(y1 * H)), slice(int(x0 * W), int(x1 * W))); z = R(.075, .075, .845, .425); a[z] = cv2.GaussianBlur(a[z], (0, 0), W / 192 * .75); m = np.zeros((H, W), np.uint8)
    for r in ((.10, .53, .395, .655), (.015, .81, .10, .872), (.14, .045, .30, .076), (.275, .715, .535, .768)): m[R(*r)] = 255
    k = 512 / W; s = cv2.inpaint(cv2.resize(a, None, fx=k, fy=k, interpolation=cv2.INTER_AREA), cv2.resize(m, None, fx=k, fy=k, interpolation=cv2.INTER_NEAREST), 5, cv2.INPAINT_TELEA); s = cv2.resize(s, (W, H), interpolation=cv2.INTER_CUBIC); w = cv2.GaussianBlur((m > 0).astype(np.float32), (0, 0), W / 192 * .5)[..., None]; return Image.fromarray(np.uint8(np.clip(a * (1 - w) + s * w, 0, 255)))
def barrtex(m, im, nr, w=320, h=144):      # 플라스틱 방호벽의 옆면 둘(빨강 몸에 흰 띠, 흰 몸에 빨간 띠). 원본 그림을 옆에서 본 모습으로 옮기고, 파인 띠의 그늘을 그려 넣고, 글자는 지운다
    import cv2
    W, H = w * 2, h * 2; P, I = m['pos'], m['idx']; q = np.cross(P[I[:, 1]] - P[I[:, 0]], P[I[:, 2]] - P[I[:, 0]]); q /= np.linalg.norm(q, axis=1)[:, None] + 1e-9; I = I[(q[:, 0] > .3) & (P[I][..., 1].max(1) < 46.3)]; X = np.stack([(P[:, 2] / 97.65 + .5) * W, (1 - P[:, 1] / 46.2) * H], 1); M = np.zeros((H, W, 2), np.float32)
    for t in I:
        a, b, c = X[t]; d = (b[0] - a[0]) * (c[1] - a[1]) - (c[0] - a[0]) * (b[1] - a[1])
        if abs(d) < 1e-3: continue
        k = np.zeros((H, W), np.uint8); cv2.fillConvexPoly(k, np.round(X[t]).astype(np.int32), 1); y, x = np.nonzero(k); s = ((x - a[0]) * (c[1] - a[1]) - (c[0] - a[0]) * (y - a[1])) / d; r = ((b[0] - a[0]) * (y - a[1]) - (x - a[0]) * (b[1] - a[1])) / d; u = m['uv'][t]; M[y, x] = u[0] + s[:, None] * (u[1] - u[0]) + r[:, None] * (u[2] - u[0])
    f = lambda i: cv2.remap(np.asarray(i.convert('RGB').resize((1024, 1024)), np.float32) / 255, M[..., 0] * 1024 - .5, M[..., 1] * 1024 - .5, cv2.INTER_LINEAR); D, N = f(im), f(nr) * 2 - 1; bl = lambda a, s: cv2.GaussianBlur(a.astype(np.float32), (0, 0), s)
    sat = np.clip((D[..., 0] - D[..., 1]) / np.maximum(D[..., 0], .05) / .82, 0, 1); lum = D[..., 0] / np.maximum(bl(D[..., 0], 30), .05); x, y = np.meshgrid((np.arange(W) + .5) / W, 1 - (np.arange(H) + .5) / H); txt = (np.abs(x - .5) < .185) & (y > .38) & (y < .9); e = np.hypot(N[..., 0], N[..., 1]); sat[txt] = .97; lum[txt] = 1; e[txt] = 0
    bar = (bl(sat < .28, 3) > .5) & (y > .3) & ~txt; bar = cv2.dilate(bar.astype(np.uint8), np.ones((3, 3), np.uint8)); bar = bl(cv2.morphologyEx(bar, cv2.MORPH_OPEN, np.ones((17, 17), np.uint8)), 1.0); wear = np.clip((1 - sat) * 1.25, 0, 1) * (1 - np.clip(bl(bar, 3) * 3, 0, 1)); lum = np.clip(1 + (lum - 1) * .9, .6, 1.3)
    n1 = noise(W, H, 240, 3); n2 = noise(W, H, 60, 5); grime = np.clip((.30 - y) / .30, 0, 1) ** 1.4 * (.35 + .9 * n1) + np.clip((n1 - .58) * 2.2, 0, 1) * .25 + np.clip(y - .93, 0, 1) * 2 * n2; run = np.clip((noise(W, 4, 26, 9)[1:2] - .55) * 3, 0, 1) * np.clip(1.15 - y, 0, 1) * (y > .1) * .16; edge = np.clip(e * 1.5, 0, 1); lit = 1 - .42 * edge + .30 * np.clip(bl(np.roll(bar, 5, 0) - bar, 1.5), -1, 1) - .16 * np.clip(bl(bar, 6) - bar, 0, 1); O = []
    for body, sc, bc, sk in (((.62, .070, .030), (.72, .42, .36), (.80, .80, .78), .75), ((.72, .72, .69), (.30, .285, .26), (.58, .060, .028), .62)):
        b, s_, c = np.float32(body), np.float32(sc), np.float32(bc); a = b[None, None] * (.90 + .2 * n2[..., None]) * lum[..., None]; a = a * (1 - (wear * sk)[..., None]) + s_ * (wear * sk)[..., None]; a = a * (1 - bar[..., None]) + c * (.88 + .2 * n2[..., None]) * bar[..., None]; a = a * lit[..., None]; g_ = np.clip(grime * .62 + run, 0, .8)[..., None]; a = a * (1 - g_) + np.float32([.150, .135, .115]) * g_; O.append(cv2.resize(np.clip(a, 0, 1), (w, h), interpolation=cv2.INTER_AREA) ** (1 / 2.2))
    return O
def street():
    A = Atlas(1024, 1024); F, if_ = load('fencew'); B, ib = load('benchc'); Y, iy = load('hay'); V, iv = load('vend1'); C, ic = load('cones'); X, ix = load('shelter'); T_, it = load('picnicA'); K, ik = load('rackb'); f1 = lambda im: np.asarray(im.convert('RGB'), np.float32) / 255
    lv = lambda im, m, k=1.0: gsh((lambda a: a * (m / a.mean((0, 1))) ** k)(f1(im)))      # 평균 밝기를 맞춘다(그림마다 찍은 밝기가 다르다)
    A.put('beam', 0, 0, 1024, 96, steel()); A.put('log', 0, 96, 384, 256, Image.fromarray((lv(if_(0), np.float32([.50, .46, .41]), .8) * 255).astype(np.uint8))); h = Image.fromarray((lv(iy(0), np.float32([.70, .61, .44])) * 255).astype(np.uint8)); w = h.width; A.put('hayS', 384, 96, 128, 256, h.crop((int(.045 * w), 0, int(.355 * w), w))); A.put('hayE', 512, 96, 192, 192, h.crop((int(.385 * w), 0, int(.985 * w), int(.59 * w)))); A.put('plank', 704, 96, 192, 256, ib(3)); A.put('postA', 896, 96, 64, 256, posttex(0)); A.put('postB', 960, 96, 64, 256, posttex(1))
    q = iv(0).convert('RGB'); w = q.width; q = q.crop((int(.501 * w), int(.1935 * w), int(.866 * w), int(.805 * w))).transpose(Image.FLIP_TOP_BOTTOM); q = vendclean(q); A.put('vend', 0, 352, 192, 320, Image.fromarray((gsh(f1(q) ** .86 * 1.22) * 255).astype(np.uint8))); A.put('cone', 192, 352, 256, 256, ic(0)); A.put('pine', 448, 352, 512, 128, Image.fromarray((lv(it(0), np.float32([.66, .52, .37]), .8) * 255).astype(np.uint8))); A.put('film', 448, 480, 256, 128, filmtex()); A.put('cloth', 704, 480, 256, 128, clothtex()); A.put('poster', 192, 608, 128, 192, poster()); A.put('mail', 320, 608, 128, 192, mailtex()); A.put('filmE', 448, 608, 128, 128, filmcap()); A.put('pole', 960, 352, 64, 256, poletex())
    for i, (t, bg) in enumerate((('종 합 안 내', (30, 84, 160)), ('급 수 대', (200, 44, 40)), ('의 료 지 원', (28, 128, 84)))): A.put('val%d' % i, 576, 608 + 40 * i, 320, 40, label(t, 320, 40, bg, (255, 255, 255), 24))
    A.put('card', 64, 960, 64, 64, cardtex()); A.put('pet', 128, 960, 64, 64, petttex()); A.put('white', 0, 960, 64, 64, np.ones((64, 64, 3))); S = {}; far = {}; fin = lambda n, a, b: (S.__setitem__(n, [pack(shade(a.cat(), 0, .25))]), far.__setitem__(n, [pack(shade(b.cat(), 0, .25))]))
    def two(n, f):
        a, b = Mesh(), Mesh(); f(a, 1); f(b, 0); fin(n, a, b)
    sc = lambda f, H: (lambda G, near: (f(G, near), [q.update(P=q['P'] / H) for q in G.L]))
    two('lamp', sc(lambda G, k: lamp(A, 5.6, (.115, .12, .125), G, k), 5.6)); two('lampN', sc(lambda G, k: lamp(A, 7.0, (.035, .038, .042), G, k), 7.0)); two('guard', lambda G, k: guard(A, G, k, 0)); two('guardR', lambda G, k: guard(A, G, k, 1)); two('fence', lambda G, k: fence(A, G, k, 0)); two('fence2', lambda G, k: fence(A, G, k, 1)); two('post', lambda G, k: post(A, G, k, 0)); two('postK', lambda G, k: post(A, G, k, 1))
    # 행사장: 깃발 배너 넷, 시상대
    [A.put('flag%d' % i, 768 + 64 * i, 736, 64, 288, featherart(i)) for i in range(4)]; A.put('wall', 0, 800, 448, 160, wallart()); [A.put('n%d' % (i + 1), 64 * i, 672, 64, 64, numart(str(i + 1), q)) for i, q in enumerate(((226, 164, 32), (120, 130, 142), (168, 98, 52)))]
    [two('flag%d' % i, lambda G, k, i=i: feather(i, A, G, k)) for i in range(4)]; two('stage', lambda G, k: stage(A, G, k))
    # 플라스틱 방호벽 4 m: 2 m 짜리 빨강과 하양. 길 쪽(+X)이 현수막 판(04c2-road.js 의 boardInit) 안쪽에 있어야 한다
    J_, ij = load('barrA'); J = dict(J_[0], idx=J_[0]['idx'][J_[0]['pos'][J_[0]['idx']][..., 1].max(1) < 46.3]); [A.put('bar' + 'RW'[i], 448, 736 + 144 * i, 320, 144, a) for i, a in enumerate(barrtex(J_[0], ij(0), ij(2)))]
    pf = [(.259, 0), (.259, .156), (.138, .369), (.094, .985), (-.094, .985), (-.138, .369), (-.259, .156), (-.259, 0)]
    def bar(G, k):
        for i in (0, 1):
            o = i * 2 - 1; uv = lambda P: np.stack([np.clip((P[:, 2] - o) / 1.985 + .5, .004, .996), np.clip(1 - P[:, 1] / .985, .006, .994)], 1); c = 'barR' if i == 0 else 'barW'
            if k: m = dec(dict(J, uv=None), 400, lambda v, n: v * np.array([1 / .0192, 1 / .02132, 1 / .02033]) if n else v * np.array([.0192, .02132, .02033]) + np.array([0, 0, o]), e=.06, uvw=0, fl=('Prune', 'Permissive')); N = m['nrm']; feed(G, A, dict(m, nrm=N / np.linalg.norm(N, axis=1)[:, None], uv=uv(m['pos'])), SAME, c, c=(1, 1, 1), r=.42); continue
            for a, b in zip(pf[:-1], pf[1:]): P = np.array([(*a, o + .9925), (*a, o - .9925), (*b, o - .9925), (*b, o + .9925)]); putm(G, A, quad(P, uv(P)), c, c=(1, 1, 1), r=.42)
            for s in (-1, 1): P = np.array([(*q, o + s * .9925) for q in pf]); I = np.array([[0, 1, 6], [0, 6, 7], [1, 2, 5], [1, 5, 6], [2, 3, 4], [2, 4, 5]]); putm(G, A, tri_(P, np.tile([0., 0, s], (8, 1)), uv(P), I if s > 0 else I[:, ::-1]), c, c=(1, 1, 1), r=.42)
    two('bar', bar)
    # 벤치(앉는 쪽 +X), 고깔
    def bench(G, k): t = face('+z', .9, (0, .405, 0)); feed(G, A, dec([B[1]], 330 if k else 40, t, e=.05 if k else .3), SAME, 'plank', c=(.95, .92, .88), r=.45); feed(G, A, dec(B[2], 470 if k else 60, t, e=.06 if k else .5, uvw=0, fl=('Prune',) if k else ('Prune', 'Permissive')), SAME, c=(.022, .023, .025), r=.42)
    two('bench', bench)
    def cone(G, k): t = lambda v, n: v if n else (v - np.array([.565, 0, -1.095])) * .77; feed(G, A, dec(C[4], 420 if k else 60, t, e=.03 if k else .3), SAME, 'cone', c=(1, 1, 1), r=.5)
    two('cone', cone)
    # 나무 탁자와 파라솔
    PC = [((.62, .58, .48), (.62, .58, .48)), ((.05, .17, .10), (.05, .17, .10)), ((.55, .035, .03), (.72, .72, .70)), None]
    tb = isle(dict(T_[0], pos=T_[0]['pos'] * .373))
    def picnic(vr):
        def f(G, k):
            t = face('+z', 1, (0, .012, 0)); m = tb if k else dec(dict(T_[0], pos=T_[0]['pos'] * .373), 110, SAME, e=.4, uvw=.1, fl=('Prune', 'Permissive')); feed(G, A, m, t, 'pine' if k else None, c=(1, 1, 1) if k else (.33, .21, .12), r=.7); c = PC[vr]
            if not c: return
            n = 8; R_, y0, y1 = 1.36, 2.0, 2.44; ri = [0, .34, .67, 1] if k else [0, 1]; sub_ = 4 if k else 1; putm(G, A, pipe([(0, .03, 0), (0, 2.5, 0)], [.022, .019], 8 if k else 4, cap=(0, 2 if k else 0)), c=(.55, .56, .57), r=.35, m=.5); k and putm(G, A, pipe([(0, 0, 0), (0, .07, 0), (0, .10, 0)], [.24, .23, .05], 14, cap=(0, 1)), c=(.24, .24, .23), r=.9)
            for i in range(n):
                P, U = [], []
                for r_ in ri:
                    for j in range(sub_ + 1): w_ = j / sub_; a = (i + w_) * np.pi * 2 / n; e = np.cos(np.pi / n) / np.cos((w_ - .5) * 2 * np.pi / n); P.append([np.cos(a) * r_ * R_ * e, y1 - (y1 - y0) * r_ ** 1.12 - .035 * r_ * np.sin(np.pi * w_), np.sin(a) * r_ * R_ * e]); U.append([(i % 2 + .02 + .96 * w_) / 2, r_ * .88])
                if k:
                    for j in range(sub_ + 1): b_ = P[(len(ri) - 1) * (sub_ + 1) + j]; P.append([b_[0] * 1.005, b_[1] - .13 - .03 * np.sin(np.pi * j / sub_), b_[2] * 1.005]); U.append([(i % 2 + .02 + .96 * j / sub_) / 2, .995])
                P = np.array(P); rows = len(P) // (sub_ + 1); I = np.array([q for a_ in range(rows - 1) for b_ in range(sub_) for q in ([a_ * (sub_ + 1) + b_, a_ * (sub_ + 1) + b_ + 1, (a_ + 1) * (sub_ + 1) + b_], [a_ * (sub_ + 1) + b_ + 1, (a_ + 1) * (sub_ + 1) + b_ + 1, (a_ + 1) * (sub_ + 1) + b_])]); f_ = np.cross(P[I[:, 1]] - P[I[:, 0]], P[I[:, 2]] - P[I[:, 0]]); g_ = np.linalg.norm(f_, axis=1) > 1e-9; I, f_ = I[g_], f_[g_]; out = P[I].mean(1) * [1, 0, 1] + np.array([0, .8, 0]); I = np.where(((f_ * out).sum(1) < 0)[:, None], I[:, ::-1], I); N = np.zeros_like(P); [np.add.at(N, I[:, q], np.cross(P[I[:, 1]] - P[I[:, 0]], P[I[:, 2]] - P[I[:, 0]])) for q in range(3)]; N /= np.maximum(1e-9, np.linalg.norm(N, axis=1))[:, None]; putm(G, A, (P, N, np.array(U), I), 'cloth', c=c[i % 2], r=.8, k=5)
                if k: a = i * np.pi * 2 / n; e = np.array([np.cos(a), 0, np.sin(a)]); putm(G, A, pipe([e * .03 + [0, y1 - .05, 0], e * R_ * .98 + [0, y0 - .012, 0]], .006, 3), c=(.5, .5, .5), r=.4, m=.5)
        return f
    [two('picnic%d' % i, picnic(i)) for i in range(4)]
    # 행사 천막 3 × 3 m(길 쪽 +X 가 열려 있다), 접이 탁자와 상자
    def tent(i):
        def f(G, k):
            a, y0, y1, ya = 1.49, 2.02, 2.32, 3.05; al = dict(c=(.55, .56, .57), r=.35, m=.5); col = [(.80, .81, .80), (.80, .81, .80), (.80, .81, .80)][i]; ns = 6 if k else 1; nr = 4 if k else 1
            for sx in (-1, 1):
                for sz in (-1, 1): putm(G, A, box((sx * 1.46 - .02, -.03, sz * 1.46 - .02), (sx * 1.46 + .02, y1, sz * 1.46 + .02), skip=[(1, 1), (1, -1)]), **al); k and putm(G, A, box((sx * 1.46 - .05, 0, sz * 1.46 - .05), (sx * 1.46 + .05, .012, sz * 1.46 + .05), skip=[(1, -1)]), c=(.2, .2, .2), r=.6)
            for q in range(4):
                M_ = rot('y', 90 * q); P, U = [], []
                for r_ in range(nr + 1):
                    for j in range(ns + 1): t = r_ / nr; w_ = j / ns; h_ = y1 + (ya - y1) * (1 - t) ** 1.25 - .05 * np.sin(np.pi * w_) * np.sin(np.pi * min(1, t * .95)); P.append([a * t, h_, a * t * (1 - 2 * w_)]); U.append([w_ * .5 + .5 * (q % 2), .05 + t * .8])
                P = np.array(P); I = np.array([z for r_ in range(nr) for j in range(ns) for z in ([r_ * (ns + 1) + j, r_ * (ns + 1) + j + 1, (r_ + 1) * (ns + 1) + j], [r_ * (ns + 1) + j + 1, (r_ + 1) * (ns + 1) + j + 1, (r_ + 1) * (ns + 1) + j])]); f_ = np.cross(P[I[:, 1]] - P[I[:, 0]], P[I[:, 2]] - P[I[:, 0]]); g_ = np.linalg.norm(f_, axis=1) > 1e-9; I, f_ = I[g_], f_[g_]; I = np.where((f_[:, 1] < 0)[:, None], I[:, ::-1], I); N = np.zeros_like(P); [np.add.at(N, I[:, z], np.cross(P[I[:, 1]] - P[I[:, 0]], P[I[:, 2]] - P[I[:, 0]])) for z in range(3)]; N /= np.maximum(1e-9, np.linalg.norm(N, axis=1))[:, None]; putm(G, A, move((P, N, np.array(U), I), M_), 'cloth', c=col, r=.75, k=5); putm(G, A, move(quad([[a, y1, a], [a, y1, -a], [a + .006, y0, -a], [a + .006, y0, a]], [[0, 0], [1, 0], [1, 1], [0, 1]]), M_), 'val%d' % i, c=(1, 1, 1), r=.75); k and putm(G, A, move(quad([[a - .008, y1, a], [a - .008, y1, -a], [a - .002, y0, -a], [a - .002, y0, a]], [[.02, .5]] * 4), M_), 'val%d' % i, c=(.8, .8, .8), r=.8)
                if k: b_ = lambda p_, q_: putm(G, A, move(pipe([p_, q_], .011, 4), M_), **al); b_((1.46, 2.25, -1.46), (1.46, 1.93, 0)); b_((1.46, 1.93, -1.46), (1.46, 2.25, 0)); b_((1.46, 2.25, 0), (1.46, 1.93, 1.46)); b_((1.46, 1.93, 0), (1.46, 2.25, 1.46))
            putm(G, A, quad([[-1.45, y0, -1.45], [-1.45, y0, 1.45], [-1.44, .04, 1.45], [-1.44, .04, -1.45]], [[0, 0], [1, 0], [1, 1], [0, 1]]), 'cloth', c=(.72, .73, .73), r=.8, k=5)
            putm(G, A, box((.20, .70, -.95), (.85, .735, .95)), c=(.74, .74, .73), r=.5); putm(G, A, quad([[.853, .70, .95], [.853, .70, -.95], [.875, .06, -.95], [.875, .06, .95]], [[0, .1], [1, .1], [1, 1], [0, 1]]), 'cloth', c=[(.05, .13, .34), (.42, .03, .025), (.03, .22, .11)][i], r=.8)
            if k: [putm(G, A, move(box((-.17, 0, -.24), (.17, .26, .24), skip=[(1, -1)]), rot('y', d_), (x_, y_, z_)), t_, c=(1, 1, 1), r=.85 if t_ == 'card' else .15) for x_, y_, z_, d_, t_ in ((.5, .735, -.6, 6, 'card'), (.5, .995, -.58, -5, 'card'), (.55, .735, .05, 3, 'pet'), (.5, .735, .62, -8, 'card'), (-.7, 0, .5, 14, 'card'), (-.7, .26, .52, 4, 'pet'), (-.6, 0, -.55, -10, 'pet'))]
        return f
    [two('tent%d' % i, tent(i)) for i in range(3)]
    # 곤포: 0 흰 비닐, 1 볏짚, 2 흰 것 셋 더미
    def bale(G, k, straw, o, turn_, seed):
        g = np.random.default_rng(seed); n = 24 if k else 9; z = np.array([-.61, -.585, -.50, -.25, 0, .25, .50, .585, .61] if k else [-.6, .6]); R_ = np.array([.50, .595, .635, .648, .652, .646, .636, .595, .50] if k else [.63, .63]); a = np.arange(n + 1) / n * 2 * np.pi; P, N, U = [], [], []; bump = np.array([sum(np.sin(a * f_ + g.random() * 6) * h_ for f_, h_ in ((2, .012), (3, .010), (5, .007))) for _ in z]) * (1.6 if straw else 1.5); bump[:, -1] = bump[:, 0]; dz = np.gradient(R_, z)
        for i, zz in enumerate(z): r_ = R_[i] + bump[i]; P.append(np.stack([np.cos(a) * r_, np.sin(a) * r_, np.full(n + 1, zz)], 1)); q = np.stack([np.cos(a), np.sin(a), np.full(n + 1, -np.clip(dz[i], -4, 4))], 1); N.append(q / np.linalg.norm(q, axis=1)[:, None]); U.append(np.stack([np.full(n + 1, (zz + .61) / 1.22), a / 2 / np.pi], 1))
        P, N, U = np.concatenate(P), np.concatenate(N), np.concatenate(U); I = np.array([t for i in range(len(z) - 1) for j in range(n) for t in ([i * (n + 1) + j, i * (n + 1) + j + 1, (i + 1) * (n + 1) + j], [i * (n + 1) + j + 1, (i + 1) * (n + 1) + j + 1, (i + 1) * (n + 1) + j])]); f_ = np.cross(P[I[:, 1]] - P[I[:, 0]], P[I[:, 2]] - P[I[:, 0]]); I = np.where(((f_ * N[I[:, 0]]).sum(1) < 0)[:, None], I[:, ::-1], I); M_ = rot('z', turn_); fl = lambda q: np.concatenate([q[:, :1], np.maximum(q[:, 1:2], -.60 + .0 * q[:, 1:2]), q[:, 2:]], 1); P2 = fl(P @ M_.T) + o; N2 = N @ M_.T
        if straw: rep = 4; J = P2[I].reshape(-1, 3), N2[I].reshape(-1, 3), (U * [1, rep])[I].reshape(-1, 2); m = tile((U * [1, rep]), I, P2, N2); G.add(m[0], m[1], A.uv('hayS', m[2]), m[3], c=(1, 1, 1), r=.95)
        else: G.add(P2, N2, A.uv('film', U[:, ::-1]), I, c=(1, 1, 1), r=.30)
        for s_ in (0, -1): rg = P[s_ * (n + 1) if s_ == 0 else len(P) - n - 1:][:n]; c_ = np.array([[0, 0, z[s_] + (.012 if s_ else -.012)]]); Q = np.concatenate([rg, c_]); I2 = np.array([[j, (j + 1) % n, n] for j in range(n)]); I2 = I2 if s_ == -1 else I2[:, ::-1]; f_ = np.cross(Q[I2[0, 1]] - Q[I2[0, 0]], Q[I2[0, 2]] - Q[I2[0, 0]])[2]; I2 = I2 if f_ * (1 if s_ else -1) > 0 else I2[:, ::-1]; G.add(fl(Q @ M_.T) + o, np.tile([[0, 0, 1. if s_ else -1.]], (n + 1, 1)), A.uv('hayE' if straw else 'filmE', Q[:, :2] / 1.32 / (1 if straw else .94) + .5), I2, c=(1, 1, 1), r=.95 if straw else .32)
    two('hay0', lambda G, k: bale(G, k, 0, np.array([0, .60, 0]), 20, 1)); two('hay1', lambda G, k: bale(G, k, 1, np.array([0, .60, 0]), 0, 2)); two('hay2', lambda G, k: (bale(G, k, 0, np.array([-.655, .60, 0]), 70, 3), bale(G, k, 0, np.array([.655, .60, .05]), 200, 4), bale(G, k, 0, np.array([.02, 1.715, .02]), 130, 5)))
    # 버스 정류장(열린 쪽 +X): 유리는 비워 두고 틀과 지붕, 불 켜진 광고판
    def stop(G, k):
        t = face('+z', 2.05, (0, .397 * 2.05, 0)); feed(G, A, dec(X[2], 900 if k else 90, t, e=.03 if k else .4, uvw=0, fl=('Prune',) if k else ('Prune', 'Permissive')), SAME, c=(.05, .052, .056), r=.4, m=.2); putm(G, A, box((-.80, 2.36, -2.03), (.80, 2.385, 2.03)), c=(.035, .042, .045), r=.08, k=2)
        for z, s_ in ((1.90, -1), (2.056, 1)): q = [[-.60, 1.99, z], [.62, 1.99, z], [.62, .54, z], [-.60, .54, z]]; u = [[0, 0], [1, 0], [1, 1], [0, 1]] if s_ > 0 else [[1, 0], [0, 0], [0, 1], [1, 1]]; m = quad(q, u); m = m if m[1][0, 2] * s_ > 0 else (m[0], -m[1], m[2], m[3][:, ::-1]); putm(G, A, m, 'poster', c=(1, 1, 1), r=.1, k=3)
        k and [putm(G, A, box((-.62, .44, z0), (-.28, .475, z0 + .42)), c=(.30, .19, .11), r=.5) for z0 in (-1.4, -.92, -.44, .04, .52)]; k and [putm(G, A, box((-.70, .10, z0), (-.66, .45, z0 + .05)), c=(.05, .05, .05), r=.4) for z0 in (-1.3, .8)]; k and putm(G, A, box((-.70, .40, -1.42), (-.64, .44, .96)), c=(.05, .05, .05), r=.4)
    two('stop', stop)
    def vend(G, k):
        x, w_, h_ = .375, .555, 1.86; u0, u1, v0, v1 = .02, .845, .018, .47; f = lambda a, b, c, d, **q: putm(G, A, quad([[x, h_ - c * h_, w_ - a * 2 * w_], [x, h_ - c * h_, w_ - b * 2 * w_], [x, h_ - d * h_, w_ - b * 2 * w_], [x, h_ - d * h_, w_ - a * 2 * w_]], [[a, c], [b, c], [b, d], [a, d]]), 'vend', c=(1, 1, 1), **q); f(u0, u1, v0, v1, r=.08, k=4); [f(*q, r=.35, p=1) for q in ((0, 1, 0, v0), (0, 1, v1, 1), (0, u0, v0, v1), (u1, 1, v0, v1))]; putm(G, A, box((-.375, .03, -w_), (x, h_, w_), skip=[(0, 1), (1, -1)]), c=(.82, .82, .82), r=.35, p=1); putm(G, A, box((-.36, -.02, -w_ + .02), (x - .03, .03, w_ - .02), skip=[(1, 1), (1, -1)]), c=(.03, .03, .03), r=.8)
    two('vend', vend)
    def mail(G, k):      # 우체통: 위가 둥근 몸, 네 다리
        n = 12 if k else 4; z = .25; a = np.linspace(0, np.pi, n + 1); pr = [(z, .40)] + [(np.cos(t) * z, 1.14 + np.sin(t) * .20) for t in a] + [(-z, .40)]; pr = np.array(pr); L = np.r_[0, np.cumsum(np.linalg.norm(np.diff(pr, axis=0), axis=1))]; c = (.52, .012, .014); d = np.gradient(pr, axis=0); nn = np.stack([d[:, 1], -d[:, 0]], 1); nn = -nn if nn[0, 0] < 0 else nn; nn /= np.linalg.norm(nn, axis=1)[:, None]; m = len(pr); P = np.concatenate([np.stack([np.full(m, x), pr[:, 1], pr[:, 0]], 1) for x in (-.2, .2)]); N = np.tile(np.stack([np.zeros(m), nn[:, 1], nn[:, 0]], 1), (2, 1)); I = np.array([q for i in range(m - 1) for q in ([i, i + 1, i + m], [i + 1, i + m + 1, i + m])]); f = np.cross(P[I[:, 1]] - P[I[:, 0]], P[I[:, 2]] - P[I[:, 0]]); I = np.where(((f * N[I[:, 0]]).sum(1) < 0)[:, None], I[:, ::-1], I); putm(G, A, (P, N, np.zeros((2 * m, 2)), I), c=c, r=.35)
        for s_ in (1, -1): Q = np.concatenate([np.stack([np.full(m, .2 * s_), pr[:, 1], pr[:, 0]], 1), [[.2 * s_, .8, 0]]]); I2 = np.array([[i, (i + 1) % m, m] for i in range(m)]); f = np.cross(Q[I2[:, 1]] - Q[I2[:, 0]], Q[I2[:, 2]] - Q[I2[:, 0]])[:, 0]; I2 = np.where((f * s_ < 0)[:, None], I2[:, ::-1], I2); G.add(Q, np.tile([[s_, 0, 0]], (m + 1, 1)), A.uv('mail', np.stack([.5 - s_ * Q[:, 2] / .5, (1.34 - Q[:, 1]) / .94], 1)) if s_ > 0 else A.mid('white', m + 1), I2, c=(1, 1, 1) if s_ > 0 else c, r=.35)
        k and putm(G, A, box((.2, 1.085, -.20), (.235, 1.105, .20)), c=c, r=.35); [putm(G, A, box((sx * .16 - .018, -.05, sz * .20 - .018), (sx * .16 + .018, .40, sz * .20 + .018), skip=[(1, 1), (1, -1)]), c=(.05, .05, .055), r=.5) for sx in (-1, 1) for sz in (-1, 1)]
    two('mail', mail)
    def rack(G, k):
        t = face('+z', 1, (0, 0, .88)); feed(G, A, dec(K[0], 420 if k else 60, t, e=.04 if k else .5, uvw=0, fl=('Prune',) if k else ('Prune', 'Permissive')), SAME, c=(.34, .35, .36), r=.3, m=.7)
        for z, dg, c, s_, x_ in ((-.78, 4, (.42, .02, .02), 1, .12), (-.06, -5, (.02, .09, .28), -1, -.05), (.62, 5, (.55, .56, .56), 1, .2)): M_ = rot('y', 90 * s_ + dg) @ rot('z', dg); bike(1 if k else 2, 1250 if k else 100, (lambda M_, z, x_: lambda v, n: v @ M_.T if n else v @ M_.T + [x_, 0, z])(M_, z, x_), G, A, c)
    two('rack', rack)
    return A, S, far

# ---------- 동물 ----------
def curve(K, n=80):      # 점 몇 개(앞뒤 z, 높이 y)를 지나는 매끈한 선과 그 방향
    K = np.array(K, float); t = np.linspace(0, len(K) - 1, n); i = np.clip(t.astype(int), 0, len(K) - 2); f = (t - i)[:, None]; g = lambda j: K[np.clip(j, 0, len(K) - 1)]; a, b, c, d = g(i - 1), g(i), g(i + 1), g(i + 2); C = .5 * (2 * b + (c - a) * f + (2 * a - 5 * b + 4 * c - d) * f ** 2 + (3 * b - a - 3 * c + d) * f ** 3); T = np.gradient(C, axis=0); return C, np.unwrap(np.arctan2(T[:, 1], T[:, 0]))
def wire(P, N, A, B, s=.12):      # 목을 굽힌다: 등뼈를 따라 그은 선 A 를 선 B 로 옮긴다. 꼭짓점은 가까운 자리들의 움직임을 섞어 따라간다. 돌려주는 셋째 값 = 선 위의 자리(0~1)
    a, ta = curve(A); b, tb = curve(B); q = P[:, [2, 1]]; W = []; D = ((q[:, None] - a[None]) ** 2).sum(2); w = np.exp(-(D - D.min(1, keepdims=True)) / (s * s)); w /= w.sum(1, keepdims=True); th = tb - ta; c, k = np.cos(th), np.sin(th); o = q[:, None] - a[None]; nz = (w * (b[:, 0] + o[..., 0] * c - o[..., 1] * k)).sum(1); ny = (w * (b[:, 1] + o[..., 0] * k + o[..., 1] * c)).sum(1); t = w @ th; c, k = np.cos(t), np.sin(t)
    return np.stack([P[:, 0], ny, nz], 1), np.stack([N[:, 0], N[:, 2] * k + N[:, 1] * c, N[:, 2] * c - N[:, 1] * k], 1), w @ np.linspace(0, 1, len(a))
def body(name, q, front, h, n, **k):      # 몸 하나: 앞을 -Z 로 돌리고 키 h 로 맞춰 삼각형 n 개로 줄인다
    M, ims = load(name); m = M[q]; P = m['pos']; z = h / np.ptp(P[:, 1]); T = turn(front, z, (0, -P[:, 1].min() * z, 0)); a = T(P, 0); o = -(a[:, 2].min() + a[:, 2].max()) / 2; return dec(m, n, lambda v, nn: T(v, nn) if nn else T(v, 0) + [0, 0, o], **k), ims(m['im']).convert('RGB')
def blurm(a, w, r):      # w 로 무게를 준 흐림(가려진 곳은 셈에서 뺀다)
    import cv2
    b = lambda x: cv2.GaussianBlur(x.astype(np.float32), (0, 0), r); k = b(w); return b(a * w) / np.maximum(k, 1e-4), k
def coats(im, n=512):      # 소의 털빛 둘: 사진의 결은 살리고 (한우) 온몸을 누렇게, (젖소) 갈색 자리만 검게
    import cv2
    a = np.asarray(im.resize((n * 2, n * 2), Image.LANCZOS), np.float32) / 255; hs = a.max(2) - a.min(2); v = a.max(2); b = np.clip((hs / np.maximum(v, .02) - .30) / .22, 0, 1); b = np.maximum(b, np.clip((.16 - v) / .08, 0, 1)); b = cv2.GaussianBlur(b, (0, 0), 1.2); L = L2(a) @ np.float32([.30, .59, .11]); mb, kb = blurm(L, b, 26); mw, kw = blurm(L, 1 - b, 26); mb = np.where(kb > .02, mb, .05); mw = np.where(kw > .02, mw, .5); d = b * np.clip(L / np.maximum(mb, .01), 0, 2.2) + (1 - b) * np.clip(L / np.maximum(mw, .05), 0, 1.6); d = cv2.GaussianBlur(d, (0, 0), .8); hi = d / np.maximum(cv2.GaussianBlur(d, (0, 0), 30), .3); d = np.clip(.35 * d + .65 * hi, .12, 1.7); nz = noise(n * 2, n * 2, 260, 7)[..., None]
    kb = cv2.GaussianBlur(b, (0, 0), 13); e = np.clip(4 * kb * (1 - kb) * 1.25, 0, 1); fur = d / np.maximum(cv2.GaussianBlur(d, (0, 0), 9), .2); dh = np.clip(fur, .7, 1.35) * (1 - e) + e; dk = np.clip((.42 - d) / .15, 0, 1) * (kb > .45); dh = dh * (1 - dk) + .16 * dk      # 한우: 얼룩의 경계에서는 결을 지우고, 눈·콧구멍처럼 까만 곳만 남긴다
    fz = np.random.default_rng(8).random((n * 2, n * 2)).astype(np.float32); fz = cv2.GaussianBlur(fz, (0, 0), sigmaX=1.0, sigmaY=4.5); fz = np.clip(1 + .13 * (fz - fz.mean()) / fz.std(), .6, 1.4)[..., None]; tan = np.float32([.375, .196, .086]) * (1 + .42 * (nz - .5)) * (1 + .30 * (noise(n * 2, n * 2, 90, 6)[..., None] - .5)) * fz; han = tan / .72 * dh[..., None] ** np.float32([.9, 1.0, 1.08]); wt = np.float32([.70, .67, .60]) * d[..., None] * (1 - .20 * np.clip(noise(n * 2, n * 2, 180, 9) * 1.6 - .6, 0, 1))[..., None]; bl = np.float32([.018, .016, .015]) * np.clip(d, .3, 2)[..., None]; hol = wt * (1 - b[..., None]) + bl * b[..., None]
    pk = np.clip((a[..., 0] - a[..., 1] - .10) / .08, 0, 1) * np.clip((v - .62) / .1, 0, 1); pk = cv2.GaussianBlur(pk, (0, 0), 2)[..., None]; pc = np.float32([.42, .20, .13]) * np.clip(d, .6, 1.3)[..., None]; g = lambda x: np.asarray(Image.fromarray((np.clip(np.where(x <= .0031308, x * 12.92, 1.055 * np.maximum(x, 1e-6) ** (1 / 2.4) - .055), 0, 1) * 255).astype(np.uint8)).resize((n, n), Image.LANCZOS), np.float32) / 255; return g(han * (1 - pk * .6) + pc * pk * .6), g(hol * (1 - pk) + pc * pk)
def beast(S, far, n, A, L, nf, **sh):      # L: [(조각, 그림 칸, {색…})…] 을 모아 가까운 모양과 먼 모양을 만든다
    G = Mesh(); [feed(G, A, m, SAME, c_, **k) if isinstance(m, dict) else putm(G, A, m, c_, **k) for m, c_, k in L]; R = pack(shade(G.cat(), **sh)); S[n] = [R]; far[n] = [simplify([(R, [[nf, .5, 'Prune', 'Permissive']], dict(n=.15, uv=.8, c=.3))])[0][0][0]]
def bent(m, A_, B_, s=.12): P, N, t = wire(m['pos'], m['nrm'], A_, B_, s); return dict(m, pos=P, nrm=N, t=t)
COW_A = [(.6, 1.0), (.2, 1.0), (-.2, 1.0), (-.45, 1.01), (-.6, 1.03), (-.75, 1.08), (-.95, 1.14), (-1.1, 1.2), (-1.25, 1.07), (-1.42, .96)]; COW_B = COW_A[:5] + [(-.79, .95), (-.96, .78), (-1.07, .61), (-1.13, .41), (-1.16, .19)]      # 어깨까지는 그대로 두어야 앞다리가 따라 움직이지 않는다
def cow():
    m, im = body('cow', 0, '+z', 1.42, 3900, e=.01, uvw=1.2); A = Atlas(1024, 512); a, b = coats(im); A.put('han', 0, 0, 512, 512, a); A.put('hol', 512, 0, 512, 512, b); A.c['white'] = (2, 2, 4, 4); S = {}; far = {}; g = bent(m, COW_A, COW_B)
    P = m['pos']; y, z = P[:, 1], P[:, 2]; f = lambda a, b, x: np.clip((x - a) / (b - a), 0, 1)[:, None]; mz = np.linalg.norm(P - [0, .95, -1.43], axis=1); hoof = f(.10, .05, y); tuft = f(.72, .60, y) * f(1.15, 1.3, z); leg = f(.55, .25, y)      # 발굽, 꼬리 끝의 술, 주둥이 둘레의 옅은 빛
    ch = np.ones((len(P), 3)) * (1 - .22 * leg) * (1 + np.array([.35, .55, .95]) * f(.17, .08, mz)); ch = ch * (1 - tuft * .72) * (1 - hoof * .82); cb = np.ones((len(P), 3)) * (1 - hoof * .85)
    for n, q, c in (('han', m, 'han'), ('han2', g, 'han'), ('hol', m, 'hol'), ('hol2', g, 'hol')): beast(S, far, n, A, [(dict(q, pos=q['pos'] * .94), c, dict(c=np.clip(ch if c == 'han' else cb, 0, 1) if c != 'han' else np.clip(ch * .72, 0, 1), r=.72))], 460, y0=.1, y1=.9)
    return A, S, far
SHP_A = [(.3, .5), (0, .5), (-.15, .51), (-.25, .54), (-.34, .59), (-.44, .66), (-.52, .70), (-.62, .62)]; SHP_B = SHP_A[:4] + [(-.36, .50), (-.46, .40), (-.52, .28), (-.555, .13)]
def sheep():
    m, im = body('sheep', 0, '+z', .82, 3300, e=.01, uvw=1.2); A = Atlas(512, 512); a = np.asarray(im.resize((512, 512), Image.LANCZOS), np.float32) / 255; A.put('wool', 0, 0, 512, 512, gsh(np.where(a.max(2, keepdims=True) < .06, np.float32([.62, .58, .50]), a * np.float32([1.10, 1.09, 1.08])))); A.c['white'] = (2, 2, 4, 4); S = {}; far = {}
    beast(S, far, 'sheep', A, [(m, 'wool', dict(c=(1, 1, 1), r=.95))], 420, y0=.05, y1=.5); beast(S, far, 'sheep2', A, [(bent(m, SHP_A, SHP_B, .08), 'wool', dict(c=(1, 1, 1), r=.95))], 420, y0=.05, y1=.5); return A, S, far
HRS_A = [(.5, .95), (.1, .95), (-.18, .99), (-.29, 1.04), (-.36, 1.085), (-.52, 1.28), (-.66, 1.42), (-.78, 1.36), (-.9, 1.2)]; HRS_B = HRS_A[:5] + [(-.54, .94), (-.67, .74), (-.73, .57), (-.77, .32)]
def hairtex(w=128, h=128):      # 갈기·꼬리: 결이 세로로 흐르는 털
    import cv2
    g = np.random.default_rng(12); a = np.zeros((h, w), np.float32)
    for sx, k in ((.5, .5), (1.2, .7), (3.5, .6)): q = cv2.GaussianBlur(np.concatenate([g.random((h, w)).astype(np.float32)] * 3, 1), (0, 0), sigmaX=sx, sigmaY=26)[:, w:2 * w]; a += (q - q.mean()) / q.std() * k
    return gsh(np.stack([.62 * np.exp(.30 * a)] * 3, -1))
def horse():
    m, im = body('horsed', 0, '-z', 1.62, 3500, e=.01, uvw=.8); A = Atlas(640, 512); a = np.asarray(im.resize((512, 512), Image.LANCZOS), np.float32) / 255; hs = (a.max(2) - a.min(2)) / np.maximum(a.max(2), .02); L = L2(a) @ np.float32([.30, .59, .11]); w = np.clip((hs - .35) / .2, 0, 1); ref = np.median(L[w > .9]); d = np.clip(L / ref, .10, 1.7) ** .8 * w + (1 - w) * .32 * np.clip(L / .35, .5, 1.3); A.put('coat', 0, 0, 512, 512, gsh(np.stack([(d * .55) ** (1 / 2.2)] * 3, -1))); A.put('hair', 512, 0, 128, 256, hairtex(128, 256)); A.put('white', 512, 384, 64, 64, np.ones((64, 64, 3))); S = {}; far = {}; g = np.random.default_rng(3)
    top = curve([(-.735, 1.52), (-.66, 1.565), (-.54, 1.545), (-.40, 1.49), (-.28, 1.41), (-.16, 1.305), (-.05, 1.22), (.03, 1.185)], 25)[0]; hr = []
    for sd in (1, -1):      # 갈기: 목덜미에서 양쪽으로 흘러내린 두 겹(끝은 들쭉날쭉)
        for ly in (0, 1):
            P, U = [], []; k = len(top)
            for i, (z, y) in enumerate(top): u = i / (k - 1); l = (.20 if sd > 0 else .12) * (1 - .35 * ly) * (.55 + 1.2 * np.sin(np.pi * min(1, u * .86 + .12))) * (.72 + .5 * g.random()); th = .012 + .055 * np.sin(np.pi * min(1, u + .12)); P += [[0, y + .012 - .004 * ly, z], [sd * (th + .010 + .012 * ly), y - l * .22, z + .004], [sd * (th * 1.55 + .020 + .012 * ly), y - l * .62, z + .012], [sd * (th * 1.75 + .022 + .010 * ly), y - l, z + .02 + .03 * (g.random() - .5)]]; U += [[u * 3.2 % 1 * .98 + .01, v] for v in (.02, .3, .65, .98)]
            P = np.array(P); U = np.array(U); I = [];
            for i in range(k - 1):
                if U[(i + 1) * 4, 0] < U[i * 4, 0]: U[(i + 1) * 4:(i + 2) * 4, 0] = .99
                for j in range(3): b = i * 4 + j; I += [[b, b + 1, b + 4], [b + 1, b + 5, b + 4]]
            I = np.array(I); N = np.zeros_like(P); F = np.cross(P[I[:, 1]] - P[I[:, 0]], P[I[:, 2]] - P[I[:, 0]]); [np.add.at(N, I[:, q], F) for q in range(3)]; N /= np.maximum(1e-9, np.linalg.norm(N, axis=1))[:, None]; fl = np.sign((N * [sd, .3, 0]).sum(1)); fl[fl == 0] = 1; N = N * fl[:, None]; f = (F * N[I[:, 0]]).sum(1) < 0; I = np.where(f[:, None], I[:, ::-1], I); hr.append(dict(name='hair', mat='', pos=P, nrm=N, uv=U, idx=I))
    hr.append(dict(zip(('pos', 'nrm', 'uv', 'idx'), pipe([(0, 1.56, -.70), (.004, 1.545, -.765), (.008, 1.47, -.835), (.004, 1.38, -.865)], [.030, .034, .028, .006], 6, u=(0, .6, 0, 1), rx=1.25, cap=(0, 1))), name='hair', mat='')); tl = dict(zip(('pos', 'nrm', 'uv', 'idx'), pipe([(0, 1.16, .80), (0, 1.13, .89), (0, .98, .955), (.01, .74, .955), (.02, .50, .925), (.02, .33, .90)], [.034, .048, .066, .074, .060, .014], 9, u=(0, 1, 0, 1), rx=.85, cap=(0, 1))), name='hair', mat='')
    for n, up in (('horse', 1), ('horse2', 0)):
        fx = (lambda q: q) if up else (lambda q: bent(q, HRS_A, HRS_B)); z = .90; sz = lambda q: dict(q, pos=q['pos'] * z); bd = fx(m); y = m['pos'][:, 1]; hoof = np.clip((.085 - y) / .02, 0, 1)
        beast(S, far, n, A, [(sz(bd), 'coat', dict(c=(1, 1, 1), r=.42, p=1))] + [(sz(fx(q)), 'hair', dict(c=(1, 1, 1), r=.45, p=2)) for q in hr] + [(sz(tl), 'hair', dict(c=(1, 1, 1), r=.45, p=2))], 560, y0=.05, y1=.8)
    return A, S, far
def heron():      # 황새 두 마리의 청동상을 뜬 것 → 왜가리와 백로. 색은 자리마다 꼭짓점에 칠한다
    M, _ = load('storks'); P0 = np.concatenate([m['pos'] for m in M]); lo = P0.min(0); o = np.array([-P0[:, 0].mean(), -lo[1] - .158, -P0[:, 2].mean()]); T = lambda v, n: v if n else v + o; im = _(M[0]['im']).convert('RGB'); S = {}; far = {}; A = Atlas(64, 64); A.put('white', 0, 0, 64, 64, np.ones((64, 64, 3))); L = []
    for m in M: c = T(m['pos'], 0)[m['idx']]; L.append(dict(m, idx=m['idx'][c[..., 1].min(1) > .012]))
    J = dec(L, 60000, T, e=.004, uvw=.2, fl=()); P, N, I = J['pos'], J['nrm'], J['idx']; xm = -.012 - 0; x = P[I][..., 0].mean(1)
    for k, up in ((0, 1), (1, 0)):
        q = I[(x < xm) if up else (x >= xm)]; R = used(dict(P=P, N=N, U=J['uv'], I=I), q); p, nn = R['P'].copy(), R['N'].copy(); tx = smp(im, dict(pos=p, uv=R['U'], idx=R['I'])); l = L2(tx) @ np.array([.3, .59, .11]); y, z = p[:, 1].copy(), p[:, 2].copy(); y0 = y
        if up: leg = (y < .355) & (z > -.13); ln = [(0, .52), (.12, .56), (.19, .64), (.16, .76), (.10, .86), (.15, .96), (.22, 1.04)]; p, nn, t = wire(p, nn, ln, [(0, .52), (.12, .56), (.20, .64), (.165, .76), (.155, .87), (.265, .862), (.36, .845)], .045); hd = np.clip((t - .56) / .06, 0, 1); bl = np.clip((t - .775) / .02, 0, 1); nk = np.clip((t - .33) / .10, 0, 1)
        else: leg = (y < .30) & (z < .14); hx, hy = z, y; bl = ((y < .262) & (z > .30)).astype(float); hd = np.clip((z - .315) / .03, 0, 1); nk = np.clip((z - .20) / .06, 0, 1) * (y < .45)
        w = np.clip(l / np.maximum(1e-3, np.median(l)), .5, 1.6) ** .35; tail = np.clip((-.10 - z) / .10, 0, 1) * (1 - leg); under = np.clip(-nn[:, 1], 0, 1) * np.clip((z + .05) / .1, 0, 1); mx = lambda a, b, f: a * (1 - f[:, None]) + np.array(b) * f[:, None]
        for sp in ('gr', 'wh'):
            if sp == 'gr':
                c = np.tile([[.26, .295, .335]], (len(p), 1)); c = mx(c, (.050, .056, .066), np.clip(tail * 1.1, 0, 1)); c = mx(c, (.60, .61, .61), np.clip(under * 1.4, 0, 1) * .8); c = mx(c, (.56, .56, .55), nk); c = mx(c, (.72, .72, .70), hd); hy_ = p[:, 1] if up else -p[:, 2]
                st = hd * (1 - bl) * ((np.abs(nn[:, 0]) > .25) & (nn[:, 1] > .15) if up else (np.abs(nn[:, 0]) > .25) & (nn[:, 2] > .2)); c = mx(c, (.022, .022, .026), st.astype(float) * .95); c = mx(c, (.50, .27, .05), bl); c = np.where(leg[:, None], [[.13, .105, .065]], c)
            else: c = np.tile([[.78, .78, .76]], (len(p), 1)); c = mx(c, (.62, .40, .05) if up else (.035, .035, .038), bl); c = np.where(leg[:, None], [[.022, .022, .024]], c)
            R2 = dict(name='heron', pos=p, nrm=nn, uv=None, idx=R['I']); G = Mesh(); s_ = .98 if sp == 'gr' else .92; feed(G, A, dict(R2, pos=p * s_), lambda v, n_: v * [-1, 1, -1] + (0 if n_ else np.array([(-.145 if up else .125) * s_, 0, 0])), None, c=c * w[:, None], r=.7); R3 = pack(shade(G.cat(), y0=.25, y1=.7)); a, b = simplify([(R3, [[2300, .02, 'Prune'], [230, .5, 'Prune', 'Permissive']], dict(n=.25, uv=0, c=1.0))])[0]; S[sp + ('1' if up else '2')] = [a[0]]; far[sp + ('1' if up else '2')] = [b[0]]
    return A, S, far

# ---------- 배(앞 = -Z, y = 0 이 수면) ----------
def sitter(M, A, hip, grip, peg, o, n, lean=8, vest=None, back=0):      # 배에 앉은 사람: vest 구명조끼 색, back 1 = 뒤를 본다
    q, hj, hr = seated((0, hip, 0), grip, peg, lean); t = (lambda v, k: v if k else v + np.array(o, float)) if back else turn('+z', 1, o); em = lambda c, a, b, k, n: pipe([hj + hr @ (np.array(c) + [0, b * np.cos(x), 0]) for x in np.linspace(k[0], k[1], n)], [a * max(.02, np.sin(x)) for x in np.linspace(k[0], k[1], n)], 8, rx=.84); f = lambda m: (t(m[0], 0), t(m[1], 1), m[2], m[3]); cp = [(.62, .63, .62), (.03, .05, .12), (.35, .03, .03)][int(abs(o[0]) * 100 + n) % 3]
    putm(M, A, f(em((0, .085, .022), .092, .125, (3.0, .3), 6)), c=(.44, .25, .17), r=.6); putm(M, A, f(em((0, .115, .012), .105, .112, (1.72, .05), 4)), c=cp, r=.7); putm(M, A, f(tuple(x if i != 0 else x @ hr.T + hj for i, x in enumerate(box((-.07, .118, .09), (.07, .128, .185))))), c=cp, r=.7)      # 머리, 모자, 챙
    r = dec(q, n, t, e=.2, uvw=.3, fl=('Prune', 'Permissive')); c = r['pos'][r['idx']].mean(1) - np.array(o, float); z = c[:, 2] * (1 if back else -1); b = (np.abs(c[:, 0]) < .185) & (c[:, 1] > hip + .09) & (c[:, 1] < hip + .50) & (z < .16 + (c[:, 1] - hip) * np.sin(np.radians(lean)) * 1.2)
    if vest is None: feed(M, A, r, SAME, 'rider', r=.75); return
    feed(M, A, dict(r, idx=r['idx'][~b]), SAME, 'rider', r=.75); feed(M, A, dict(r, idx=r['idx'][b], pos=r['pos'] + r['nrm'] * .02), SAME, c=vest, r=.6)
def comp(P, I, tol=1e-4):      # 이어진 덩어리마다의 번호와 상자 {번호: (낮은 끝, 높은 끝)}
    k = np.round(P / tol).astype(np.int64); _, v = np.unique(k, axis=0, return_inverse=True); J = v.reshape(-1)[I]; L = np.arange(J.max() + 1)
    while 1:
        m = L[J].min(1); n = L.copy(); [np.minimum.at(n, J[:, c], m) for c in range(3)]; n = n[n]
        if (n == L).all(): break
        L = n
    g = L[J[:, 0]]; return g, {q: (P[I[g == q]].reshape(-1, 3).min(0), P[I[g == q]].reshape(-1, 3).max(0)) for q in np.unique(g)}
PR = ('Prune', 'Permissive')
def cutw(q, y=-.32): return dict(q, idx=q['idx'][q['pos'][q['idx']][..., 1].max(1) > y])      # 물에 잠겨 안 보이는 곳을 뺀다
def sail(M, A, cell, P0, U0, C, nu, nv, bel, side, **k):      # 돛 한 장: 원본의 납작한 돛(자리 P0 → 그림 자리 U0)을 바람을 안아 부푼 천으로 다시 짠다. C: 아래 앞, 아래 뒤, 꼭대기(높이, 앞뒤)와 뒤끝의 굽은 정도
    X = np.stack([P0[:, 1], P0[:, 2], np.ones(len(P0))], 1); W = np.linalg.lstsq(X, U0, rcond=None)[0]; print('   돛의 그림 자리 어긋남', np.abs(X @ W - U0).max().round(4)); (y0, z0), (y1, z1), (y2, z2), rch, x0 = C; P = []
    for j in range(nv + 1):
        f = j / nv; a = np.array([y0 + (y2 - y0) * f, z0 + (z2 - z0) * f]); b = np.array([y1 + (y2 - y1) * f, z1 + (z2 - z1) * f + rch * np.sin(np.pi * f) ** .9]); L = b[1] - a[1]
        for i in range(nu + 1): u = i / nu; y, z = a + (b - a) * u; P.append([x0 + side * L * (bel * np.sin(np.pi * u ** .75) * (.35 + .65 * np.sin(np.pi * min(1, f * .8 + .15))) + .10 * u * (1 + 1.2 * f)), y, z])
    P = np.array(P); w = nu + 1; I = np.array([[j * w + i, j * w + i + 1, (j + 1) * w + i + 1, (j + 1) * w + i] for j in range(nv) for i in range(nu)]); I = np.concatenate([I[:, [0, 1, 2]], I[:, [0, 2, 3]]]); N = np.zeros_like(P); F = np.cross(P[I[:, 1]] - P[I[:, 0]], P[I[:, 2]] - P[I[:, 0]]); [np.add.at(N, I[:, q], F) for q in range(3)]; N /= np.maximum(1e-9, np.linalg.norm(N, axis=1))[:, None]; U = np.stack([P[:, 1], P[:, 2], np.ones(len(P))], 1) @ W; feed(M, A, dict(name='sail', pos=P, nrm=N, uv=np.clip(U, .001, .999), idx=I), SAME, cell, **k)
def boats():
    A = Atlas(1024, 1024); S = {}; J, ij = load('trawl'); Y, iy = load('yacht'); O, _ = load('opti'); W, iw = load('swan'); K, _ = load('skiff'); h = lambda im: np.asarray(im.convert('RGB').resize((512, 512), Image.LANCZOS), np.float32) / 255; a = h(ij(J[0]['im'])); g = np.zeros((512, 512), np.float32); g[2:54] = np.clip((.26 - a[2:54].max(-1)) / .06, 0, 1); A.put('tr0', 0, 0, 512, 512, a, g); A.put('tr1', 512, 0, 512, 512, h(ij(J[1]['im'])))
    a = h(iy(0)); b = np.clip((a[..., 2] - np.maximum(a[..., 0], a[..., 1]) - .10) / .22, 0, 1)[..., None]; o = np.clip((a[..., 0] - a[..., 2] - .22) / .2, 0, 1)[..., None]; a = a * (1 - b) + np.float32([.10, .17, .34]) * b; a = a * (1 - o) + np.float32([.46, .13, .10]) * o; A.put('yac', 0, 512, 512, 512, a); A.put('swan', 512, 512, 256, 256, np.asarray(iw(W[-2]['im'] if W[-2]['im'] is not None else 0).convert('RGB').resize((256, 256), Image.LANCZOS), np.float32) / 255)
    q = Image.open(os.path.join(HERE, 'assets', 'people', 'crowd.webp')).convert('RGB'); A.put('rider', 768, 512, 128, 128, np.asarray(q.crop((1536, 0, 2048, 512)).resize((128, 128), Image.LANCZOS), np.float32) / 255); A.put('white', 1008, 1008, 16, 16, np.ones((16, 16, 3))); al = dict(c=(.42, .43, .44), r=.35, m=.6)
    # 고깃배 10 m: 뱃머리에 매달린 닻과 뒤의 갈고리는 뺀다
    P = np.concatenate([m['pos'] for m in J]); s = 11.2 / np.ptp(P[:, 0]); t0 = turn('+x', s); q = t0(P, 0); of = np.array([-(q[:, 0].min() + q[:, 0].max()) / 2, -q[:, 1].min() - 2.55 * .2995, -(q[:, 2].min() + q[:, 2].max()) / 2 + .35]); t = lambda v, n: t0(v, 1) if n else t0(v, 0) + of; G = Mesh()
    for m, n, e, cell in ((J[0], 1900, .02, 'tr0'), (J[1], 1000, .03, 'tr1')):
        P = t(m['pos'], 0); c = P[m['idx']].mean(1); g, B = comp(P, m['idx']); no = [q for q, (a, b) in B.items() if (b[2] < -4.3 and a[1] < 1.3) or b[2] > 5.6 and a[2] > 4.4 or b[1] < -.2]; print('   뺀 덩어리', len(no), '/', len(B)); m = dict(m, idx=m['idx'][~np.isin(g, no) & (c[:, 1] > -.35)]); feed(G, A, dec(m, n, t, e=e, uvw=1.5), SAME, cell, c=(.80, .81, .82), r=.45 if cell == 'tr1' else .5)
    S['trawl'] = [G]
    # 요트 8 m: 돛은 바람을 안은 모양으로 다시 짠다(왼쪽으로 부푼다)
    m = Y[0]; s = 8 / np.ptp(m['pos'][:, 0]); t0 = turn('+x', s); q = t0(m['pos'], 0); of = np.array([-(q[:, 0].min() + q[:, 0].max()) / 2, -q[:, 1].min() - .90, -(q[:, 2].min() + q[:, 2].max()) / 2]); t = lambda v, n: t0(v, 1) if n else t0(v, 0) + of; P = t(m['pos'], 0); I = m['idx']; c = P[I]; u = m['uv'][I].mean(1); im = iy(0).convert('RGB'); tn = np.abs(np.cross(c[:, 1] - c[:, 0], c[:, 2] - c[:, 0])[:, 0]) / np.maximum(1e-12, np.linalg.norm(np.cross(c[:, 1] - c[:, 0], c[:, 2] - c[:, 0]), axis=1)); fl = np.abs(c[..., 0]).max(1) < .03; z = c[..., 2]; mn = fl & (z.min(1) > -.845) & (c[..., 1].min(1) > 1.262); jb = fl & (z.max(1) < -.87) & (c[..., 1].min(1) > .7); print('   돛 삼각형', mn.sum(), jb.sum()); G = Mesh(); y = c[..., 1]; wire_ = (y.max(1) > 1.32) & (np.abs(c[..., 0]).max(1) < .06) & ((z.min(1) < -1.02) | (z.max(1) > -.70)); rest = dict(m, idx=I[~mn & ~jb & ~wire_]); sd = np.cross(c[:, 1] - c[:, 0], c[:, 2] - c[:, 0])[:, 0]; kp = lambda lo, hi: dict(rest, idx=rest['idx'][(lambda y: (y >= lo) & (y < hi))(P[rest['idx']][..., 1].mean(1))])
    feed(G, A, cutw(dec(kp(-9, .46), 620, t, e=.05, uvw=1.0)), SAME, 'yac', c=(.82, .82, .82), r=.18); feed(G, A, dec(kp(.46, 99), 1150, t, e=.02, uvw=.8), SAME, 'yac', c=(.80, .80, .80), r=.35); q = I[mn & (tn > .97) & (sd > 0)].reshape(-1); sail(G, A, 'yac', P[q], m['uv'][q], ((1.29, -.80), (1.29, 2.52), (6.56, -.78), .36, 0), 4, 7, .085, -1, c=(.86, .86, .84), r=.8, k=5); q = I[jb & (tn > .97) & (sd > 0)].reshape(-1); sail(G, A, 'yac', P[q], m['uv'][q], ((.76, -3.78), (.80, -.95), (6.32, -.90), 0, 0), 4, 7, .10, -1, c=(.86, .86, .84), r=.8, k=5); S['yacht'] = [G]
    # 돛단배(한 사람이 타는 작은 배)
    P = np.concatenate([m['pos'] for m in O]); s = 3.2 / np.ptp(P[:, 0]); t0 = turn('-x', s); q = t0(P, 0); of = np.array([-(q[:, 0].min() + q[:, 0].max()) / 2, -q[:, 1].min() - .72, -(q[:, 2].min() + q[:, 2].max()) / 2]); t = lambda v, n: t0(v, 1) if n else t0(v, 0) + of; G = Mesh(); bd = [m for m in O if m['mat'] == 'body']; feed(G, A, cutw(dec(bd, 620, t, e=.2, fl=PR)), SAME, c=(.70, .70, .69), r=.25); feed(G, A, dec([m for m in O if m['mat'] == 'aluminium'], 150, t, e=.4, fl=PR), SAME, **al); feed(G, A, dec([m for m in O if m['mat'] == 'sail'], 160, t, e=.1), SAME, c=(.80, .78, .74), r=.8, k=5); sitter(G, A, .30, (.20, .62, .30), (.12, .02, .45), (.25, 0, .55), 340, 6, (.80, .17, .02)); S['opti'] = [G]
    # 고니 배: 구명조끼를 입은 두 사람이 발로 저어 간다. 아랫배는 칠 자리 1
    P = np.concatenate([m['pos'] for m in W]); s = 3.8 / np.ptp(P[:, 2]); t0 = turn('+z', s); q = t0(P, 0); of = np.array([0, -q[:, 1].min() - .20, -(q[:, 2].min() + q[:, 2].max()) / 2]); t = lambda v, n: t0(v, 1) if n else t0(v, 0) + of; G = Mesh(); f = lambda k: [m for m in W if any(m['name'].startswith(x) for x in k)]; wh = (.74, .74, .73)
    for k, n, cell, d in ((('Cube.001_',), 260, None, dict(c=(1, 1, 1), r=.1, p=1)), (('Cylinder_',), 110, None, dict(c=(.02, .02, .022), r=.6)), (('Cube.002', 'Cube.004'), 220, None, dict(c=wh, r=.25)), (('Seat',), 120, None, dict(c=(.62, .27, .06), r=.4)), (('Torus',), 60, None, dict(c=(.02, .02, .022), r=.6)), (('Plane_',), 1000, None, dict(c=wh, r=.2)), (('Cylinder.002',), 24, None, al), (('Cube_Mat',), 520, 'swan', dict(c=wh, r=.2)), (('Crown',), 110, None, dict(c=(.72, .42, .05), r=.3, m=.4))): feed(G, A, dec(f(k), n, t, e=.05 if n > 200 else .4, uvw=1.0 if cell else 0, fl=('Prune',) if n > 400 else PR), SAME, cell, **d)
    for x in (.34, -.34): sitter(G, A, .40, (.15, .62, .34), (.10, .22, .55), (x, 0, .30), 300, 4, (.80, .17, .02))
    S['swan'] = [G]
    # 낚싯배
    L = [m for m in K if m['mat'] not in ('Sand', 'Water', 'Rock')]; t = turn('-z', 1.12, (.11, -.16, .55)); G = Mesh(); f = lambda k, x='': [m for m in L if m['mat'] == k and m['name'].startswith(x)]
    for k, x, n, d in (('Boat_White', '', 640, dict(c=(.70, .70, .68), r=.4)), ('Boat_Red', '', 148, dict(c=(.36, .05, .04), r=.4)), ('Boat_Gray', '', 14, dict(c=(.10, .10, .10), r=.8)), ('Metal', 'Boat', 240, al), ('Metal', 'Bucket', 60, al), ('Box_Blue', 'Box', 40, dict(c=(.04, .13, .30), r=.4)), ('Box_Grey', '', 50, dict(c=(.36, .36, .36), r=.4)), ('Floater_Red', '', 200, dict(c=(.62, .03, .02), r=.45)), ('Floater_White', '', 80, dict(c=(.70, .70, .70), r=.45)), ('Yellow', '', 50, dict(c=(.70, .34, .02), r=.4)), ('Box_Blue', 'Oar', 40, dict(c=(.05, .15, .33), r=.4))): feed(G, A, dec(f(k, x), n, t, e=.1), SAME, **d)
    sitter(G, A, .46, (.13, .66, .34), (.13, -.02, .42), (.02, 0, 1.30), 420, 10, (.80, .17, .02)); putm(G, A, pipe([(.10, .64, .98), (.16, 1.35, -.10), (.22, 1.75, -1.15)], [.018, .012, .005], 4), c=(.03, .03, .03), r=.4); S['skiff'] = [G]
    for k in S: S[k] = [shade(pack(S[k][0].cat()), y0=-.1, y1=1.0)]
    return A, S

# ---------- 명령 ----------
def area(P, I): return np.linalg.norm(np.cross(P[I[:, 1]] - P[I[:, 0]], P[I[:, 2]] - P[I[:, 0]]), axis=1) / 2
def groups(R, n):      # 먼 모양: 재질마다(칠·유리·검은 테·등·바퀴 하나하나) 따로 줄여야 색이 번지지 않는다. 넓이에 맞춰 삼각형 n 개를 나눈다
    v = R['c'].max(1); y = np.where(R['w'] > 0, 50 + R['w'] * 2 + (R['P'][:, 0] > 0), np.where(R['p'] > 0, 10 + R['p'], np.where(R['k'] > 0, 20 + R['k'], np.where(v < 0.1, 1, 0)))).astype(int)[R['I'][:, 0]]; a = area(R['P'], R['I']); L = [(g, used(R, R['I'][y == g]), a[y == g].sum()) for g in np.unique(y)]; w = np.array([x[2] ** 0.6 * (0.45 if x[0] in (1, 22) else 1.1 if x[0] < 20 else 1.0) for x in L]); q = np.maximum(8, w / w.sum() * n); q = q / q.sum() * n; return [(x[1], max(6, int(round(t)))) for x, t in zip(L, q)]
def join(L): o = np.cumsum([0] + [len(x['P']) for x in L]); return {**{c: np.concatenate([x[c] for x in L]) for c in L[0] if c != 'I'}, 'I': np.concatenate([x['I'] + o[i] for i, x in enumerate(L)])}
def lods(S, near, far, w=None, wf=None, en=0.03, ef=0.3, split=True):      # 이름마다 가까운 모양·먼 모양. near·far: { 이름: [조각마다의 삼각형 수] }. 작은 조각은 버린다(Prune). Permissive: 색이 바뀌는 금도 넘어 합친다
    w = w or {}; wf = wf or w; J = [(k, i, R) for k, Q in S.items() for i, R in enumerate(Q)]; sel = lambda T, k, i: T[k][i] if isinstance(T[k], (list, tuple)) else T[k]; f = lambda v, e, *fl: [v[0], v[1], *fl] if isinstance(v, tuple) else [v, e, *fl]
    a = simplify([(R, [f(sel(near, k, i), en, 'Prune', *(['Permissive'] if k in SOFT else []))], w) for k, i, R in J]); a = [x[0][0] for x in a]
    F = [(n, r, t) for n, (k, i, R) in enumerate(J) for r, t in (groups(R, sel(far, k, i)) if split else [(R, sel(far, k, i))])]; b = simplify([(r, [[t, ef, 'Prune', 'Permissive']], wf) for n, r, t in F]); b = [join([x[0][0] for x, y in zip(b, F) if y[0] == n and len(x[0][0]['I'])]) for n in range(len(J))]; out = {}
    for k, Q in S.items():
        L = []
        for r in (a, b): q = [r[n] for n, x in enumerate(J) if x[0] == k]; L.append({**join(q), 'part': [len(x['I']) for x in q]})
        out[k] = L; print('  ', k, [len(R['I']) for R in Q], '→', L[0]['part'], len(L[0]['P']), '/', L[1]['part'], len(L[1]['P']), meta_.get(k) or '')
    return out
SOFT = ()
meta_ = {}
if __name__ == '__main__' and len(sys.argv) > 2:
    if sys.argv[2] == 'cars':
        A, S, meta = cars(); meta_.update(meta); SOFT = ('van', 'coach', 'bus', 'moto')
        near = dict(sedan=5600, suv=5600, hatch=3600, van=6000, box=5600, labo=3600, bus=[5400, 360, 1400, 1300], coach=6200, moto=[(4200, 0.03), (2300, 0.03), (900, 0.03), (1200, 0.05), (480, 0.2)]); far = dict(sedan=840, suv=840, hatch=700, van=840, box=820, labo=620, bus=[560, 60, 130, 120], coach=800, moto=[250, 200, 70, 240, 80])
        near.update(json.loads(os.environ.get('NEAR', '{}'))); SOFT = tuple(k for k in SOFT if k not in os.environ.get('HARD', '').split(','))
        L = lods(S, near, far, dict(n=0.35, uv=1.2, c=0.5, ao=0.15, id=0.8), dict(n=0.2, uv=0.6, c=0.5, ao=0.1, id=0.6)); write('cars', L, dict(m=meta))
    if sys.argv[2] == 'street':
        A, S, far = street(); print({k: (len(S[k][0]['I']), len(far[k][0]['I'])) for k in S}); A.save('street.webp', 84, False); write('street', {k: [{**S[k][0], 'part': []}, {**far[k][0], 'part': []}] for k in S}, dict(m={}))
    if sys.argv[2] in ('cow', 'sheep', 'horse', 'heron'):
        n = sys.argv[2]; A, S, far = globals()[n](); print({k: (len(S[k][0]['I']), len(far[k][0]['I'])) for k in S}); A.save(n + '.webp', 84, False); write(n, {k: [{**S[k][0], 'part': []}, {**far[k][0], 'part': []}] for k in S}, dict(m={}))
    if sys.argv[2] == 'boats':
        A, S = boats(); L = lods(S, {k: len(S[k][0]['I']) for k in S}, dict(trawl=420, yacht=380, opti=260, swan=420, skiff=330), None, dict(n=0.2, uv=0.6, c=0.5, ao=0.1, id=0.6), en=1e-5); A.save('boats.webp', 82, True); write('boats', {k: [{**x, 'part': []} for x in L[k]] for k in L}, dict(m={}))
