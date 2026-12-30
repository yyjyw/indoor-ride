# 하늘 사진의 빛(tools/sky.json), 땅 질감의 평균 색(tools/means), 먼 산 그림의 범위(assets/range/range.json), 먼 나무 그림의 윤곽(outline.py) → src/04c5-data.js, 태블릿·폰용 반 크기 그림 → assets/s
#   python tools/make_data.py [small]
import sys, os, json, glob, gzip
import numpy as np, cv2
from PIL import Image
import outline
HERE = os.path.dirname(os.path.dirname(os.path.abspath(__file__))); J = lambda x: json.dumps(x, separators=(',', ':'))
sky = json.load(open(os.path.join(HERE, 'tools', 'sky.json'), encoding='utf-8')); gm = {os.path.basename(f)[:-5]: json.load(open(f)) for f in sorted(glob.glob(os.path.join(HERE, 'tools', 'means', '*.json')))}
rg = json.load(open(os.path.join(HERE, 'assets', 'range', 'range.json')))
open(os.path.join(HERE, 'src', '04c5-data.js'), 'w', encoding='utf-8', newline='\n').write('/* 하늘 사진에서 뽑은 빛의 수치, 땅 질감의 평균 색, 먼 산 그림의 [밝기, 아래, 위(각도의 탄젠트)], 먼 나무 그림의 윤곽 [위, 아래, 위 왼쪽, 위 오른쪽, 아래 왼쪽, 아래 오른쪽] (tools/make_data.py 가 만든다. 직접 고치지 말 것) */\nconst T3_SKIES = ' + J(sky).replace('},"', '},\n  "') + ';\nconst T3_GM = ' + J(gm) + ';\nconst T3_RANGE = ' + J({k: [v['k'], v['y0'], v['y1']] for k, v in rg.items()}) + ';\n' + 'const T3_OUT = ' + J(outline.trees(os.path.join(HERE, 'assets', 'trees'))) + ';\n')
# 꼭짓점 자료(.bin)는 눌러 둔다: 깃허브 페이지는 .bin 을 그대로 보내서 7 MB 가 된다(누르면 3 MB). 앱(T3Photo.get)이 첫 두 글자를 보고 푼다
for f in glob.glob(os.path.join(HERE, 'assets', '*', '*.bin')):
    b = open(f, 'rb').read()
    if b[:2] != b'\x1f\x8b': open(f, 'wb').write(gzip.compress(b, 9, mtime=0)); print('누름', os.path.basename(f), len(b) // 1024, '→', os.path.getsize(f) // 1024, 'KB')
# 태블릿·폰용(assets/s): 그래픽 메모리를 300 MB 안팎에서 100 MB 안팎으로 줄인다. 하늘·라이더·아스팔트는 화면에 크게 보이므로 그대로 쓴다(여기 없는 그림은 앱이 원래 것을 받는다)
KEEP = ('sky/', 'people/rider', 'ground/asphalt'); TQ = ('range/', 'plants/', 'city/signs')      # 그대로 · 3/4 크기. 나머지는 반
if 'small' in sys.argv:
    for f in glob.glob(os.path.join(HERE, 'assets', '*', '*.*')):
        d = os.path.basename(os.path.dirname(f)); b = os.path.basename(f); n = d + '/' + b; o = os.path.join(HERE, 'assets', 's', d, b)
        if d == 's' or not f.endswith(('.webp', '.jpg')): continue
        if n.startswith(KEEP):
            if os.path.exists(o): os.remove(o)
            continue
        if os.path.exists(o) and os.path.getmtime(o) > os.path.getmtime(f): continue
        k = .75 if n.startswith(TQ) or (d == 'trees' and b.endswith('f.webp')) else .5; data = d in ('trees', 'rocks') and b.endswith('n.webp')      # data: 색이 아니라 수치(방향·깊이·빛)
        os.makedirs(os.path.dirname(o), exist_ok=True); im = Image.open(f); a = np.asarray(im).astype(np.float32) / 255; h, w = a.shape[:2]; g = np.ones((1, w, 1), np.float32) * 2.2
        if data: g[:] = 1
        elif d == 'surf': g[:, w // 2:] = 1
        a[..., :3] = a[..., :3] ** g; a = cv2.resize(a, (round(w * k), round(h * k)), interpolation=cv2.INTER_AREA); g2 = cv2.resize(g[..., 0], (round(w * k), 1), interpolation=cv2.INTER_NEAREST)[..., None]; a[..., :3] = np.clip(a[..., :3], 0, 1) ** (1 / g2)
        Image.fromarray((np.clip(a, 0, 1) * 255 + 0.5).astype(np.uint8), im.mode).save(o, quality=90 if data or d == 'surf' else 84, **({} if f.endswith('.jpg') else dict(method=5, alpha_quality=88, exact=True)))
    t = lambda p: sum(os.path.getsize(x) for x in glob.glob(p, recursive=True) if os.path.isfile(x)) / 1e6; print('작은 묶음', round(t(os.path.join(HERE, 'assets', 's', '**', '*')), 1), 'MB / 전체', round(t(os.path.join(HERE, 'assets', '**', '*')), 1), 'MB')
