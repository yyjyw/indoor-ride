# 구경꾼·걷는 사람의 원본(Microsoft Rocketbox, MIT)을 받는다: python -I -X utf8 get.py <일할 폴더>
#   fbx/ 사람 12명, anim/ 동작, tex/ 옷감 사진(1024 로 줄여 두고 원본 TGA 는 남기지 않는다). 이미 있는 것은 다시 받지 않는다
import sys, os, json, io, re, urllib.request, urllib.parse, concurrent.futures as cf
from PIL import Image
D = sys.argv[1]; RAW = 'https://raw.githubusercontent.com/microsoft/Microsoft-Rocketbox/master/'; API = 'https://api.github.com/repos/microsoft/Microsoft-Rocketbox/git/trees/master?recursive=1'
N = 'Female_Adult_03 Female_Adult_05 Female_Adult_08 Female_Adult_12 Male_Adult_01 Male_Adult_05 Male_Adult_09 Male_Adult_10 Male_Child_01 Female_Child_01 Sports_Female_02 Sports_Male_04'.split()
def web(u):
    for k in range(3):
        try: return urllib.request.urlopen(urllib.request.Request(u, headers={'User-Agent': 'asset-fetch/1.0'}), timeout=90).read()
        except Exception as e: err = e
    raise err
for k in ('fbx', 'anim', 'tex'): os.makedirs(os.path.join(D, k), exist_ok=True)
t = os.path.join(D, 'tree.json')
if not os.path.exists(t): open(t, 'wb').write(web(API))
P = [x['path'] for x in json.load(open(t, encoding='utf-8'))['tree']]; L = []
L += [(p, 'fbx/' + p.split('/')[-1]) for p in P if any(p.endswith(f'/Export/{n}.fbx') for n in N)]
L += [(p, 'anim/' + p.split('/')[-1]) for p in P if 'nimations' in p and re.search(r'/(f|m)_(cheer|claphands|wave|run|jog|walk_neutral|walk_stroll|idle_breathe|idle_look|idle_neutral_0[12]|idle_waiting)[^/]*\.fbx$', p) and ('cheer' in p or not re.search(r'to_|stop|start|waiting|0[3-9]\.max|look', p))]
L += [(p, 'tex/%s_%s.png' % (p.split('/')[-3], 'opacity' if 'opacity' in p else 'head' if 'head' in p else 'body')) for p in P if p.startswith('Assets/') and p.split('/')[-2] == 'Textures' and p.split('/')[-3] in N and p.endswith('_color.tga')]
def one(a):
    p, o = a; f = os.path.join(D, o)
    if os.path.exists(f) and os.path.getsize(f): return 0
    b = web(RAW + urllib.parse.quote(p))
    if o.startswith('tex/'): Image.open(io.BytesIO(b)).convert('RGBA' if 'opacity' in o else 'RGB').resize((1024, 1024), Image.LANCZOS).save(f, compress_level=3)
    else: open(f, 'wb').write(b)
    return len(b)
with cf.ThreadPoolExecutor(6) as x: print(len(L), '개, 새로 받은 것', round(sum(x.map(one, L)) / 1e6, 1), 'MB')
