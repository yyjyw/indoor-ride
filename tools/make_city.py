# 밤 도심의 자료: 가게·방 안 풍경(실제 실내 360° 사진, Poly Haven CC0)과 간판(구글 폰트의 공개 한글 글꼴)
#   python tools/make_city.py rooms <hdr 폴더>      → assets/city/rooms.webp (2048×2048, 512×256 짜리 32칸: 안쪽을 보는 반 바퀴, 방위 ±90도 · 위아래 ±75도)
#   python tools/make_city.py signs <글꼴 폴더>     → assets/city/signs.webp (2048×2048: 위 1536줄 = 가로 간판 24장 1024×128, 아래 512줄 = 세로 간판 16장 128×512)
# 방의 밝기는 평균(기하)을 0.3 으로 맞춘 뒤 x/(x+1) 로 눌러 감마 2.2 로 담는다(전등은 훨씬 밝게 되살아난다)
import json, sys, os, math
import numpy as np, cv2
from PIL import Image, ImageDraw, ImageFont, ImageFilter
HERE = os.path.dirname(os.path.dirname(os.path.abspath(__file__))); OUT = os.path.join(HERE, 'assets', 'city'); W3 = np.array([0.2126, 0.7152, 0.0722], np.float32)
# [사진, 안쪽 벽의 방위(도, 사진 왼쪽 끝 = 0), 채도, 밝은 곳 누르기]
ROOMS = [
  ['comfy_cafe', 45, 1.1, 6], ['comfy_cafe', 235, 1.1, 6], ['warm_bar', 255, .72, 8], ['cowboy_town_saloon', 282, .9, 3], ['warm_restaurant_night', 150, .66, 8], ['warm_restaurant_night', 290, .66, 8], ['phone_shop', 285, 1.2, 6], ['phone_shop', 350, 1.2, 6],
  ['decor_shop', 75, 1.1, 5], ['decor_shop', 262, 1.1, 5], ['witsand_woolshop', 275, 1.1, 3], ['gear_store', 250, .9, 5], ['colorful_studio', 305, 1.0, 8], ['colorful_studio', 135, 1.0, 8], ['gym_01', 250, .9, 6], ['gym_01', 110, .9, 6],
  ['newman_cafeteria', 95, .8, 6], ['newman_cafeteria', 262, .8, 6], ['empty_play_room', 55, 1.0, 3], ['autoshop_01', 240, 1.0, 5], ['garage', 300, .8, 5], ['yoga_room', 215, .9, 5], ['hospital_room', 175, 1.0, 5], ['reading_room', 135, 1.0, 3],
  ['hotel_room', 95, 1.0, 5], ['hotel_room', 300, 1.0, 3], ['lythwood_lounge', 45, .75, 6], ['anniversary_lounge', 292, .9, 4], ['small_empty_room_3', 72, 1.1, 5], ['cabin', 140, .8, 5], ['wooden_lounge', 325, .9, 4], ['school_hall', 272, .9, 4]
]
def rooms(src):
    A = np.zeros((2048, 2048, 3), np.uint8); w, h = 512, 256
    az = (np.arange(w * 2) + 0.5) / (w * 2) * math.pi - math.pi / 2; el = math.radians(75) - (np.arange(h * 2) + 0.5) / (h * 2) * math.radians(150)
    for k, (n, a0, sat, top) in enumerate(ROOMS):
        im = cv2.imread(os.path.join(src, n + '_2k.hdr'), cv2.IMREAD_UNCHANGED)[:, :, 2::-1].astype(np.float32); H, W = im.shape[:2]
        mx = np.repeat((((az + math.radians(a0)) / (2 * math.pi)) % 1 * W)[None], h * 2, 0).astype(np.float32); my = np.repeat(((0.5 - el / math.pi) * H)[:, None], w * 2, 1).astype(np.float32)
        q = cv2.remap(np.concatenate([im, im[:, :8]], 1), mx, my, cv2.INTER_LINEAR); q = cv2.resize(q, (w, h), interpolation=cv2.INTER_AREA); l = q @ W3; q *= 0.3 / math.exp(float(np.mean(np.log(l[40:216] + 1e-4)))); g = (q @ W3)[..., None]
        q = np.maximum(g + (q - g) * sat, 0); g = (q @ W3)[..., None]; q *= np.minimum(1, top / np.maximum(g, 1e-4)); q = (q / (q + 1)) ** (1 / 2.2)      # top: 창밖의 대낮 빛처럼 지나치게 밝은 곳
        A[(k // 4) * h:(k // 4 + 1) * h, (k % 4) * w:(k % 4 + 1) * w] = (np.clip(q, 0, 1) * 255 + 0.5).astype(np.uint8); print(k, n, a0, flush=True)
    p = os.path.join(OUT, 'rooms.webp'); Image.fromarray(A).save(p, quality=82, method=5); print('rooms', round(os.path.getsize(p) / 1e3), 'KB')
# ---- 간판 ----
FN = dict(han='BlackHanSans-Regular', jua='Jua-Regular', dh='DoHyeon-Regular', gugi='Gugi-Regular', ng='NanumGothic-ExtraBold', nm='NanumMyeongjo-ExtraBold', pen='NanumPenScript-Regular', br='NanumBrushScript-Regular', sea='EastSeaDokdo-Regular', yeon='YeonSung-Regular',
          sun='Sunflower-Bold', song='SongMyung-Regular', ga='GothicA1-Black', gm='GothicA1-Medium', gas='GasoekOne-Regular', bag='BagelFatOne-Regular', plex='IBMPlexSansKR-Bold', orb='Orbit-Regular', dok='Dokdo-Regular')
# 가로 간판 [큰 글자, 글꼴, 작은 글자, 꼴(box 속에 불 켜진 판 · chan 판에 붙인 입체 글자 · neon 네온관), 판 색, 글자 색, 띠·작은 글자 색, 그림]
HS = [
  ['커피 볶는 집', 'yeon', 'COFFEE ROASTERS', 'chan', 'wood', '#ffe2b0', '#ffd9a0', 'cup'], ['모퉁이 카페', 'gugi', 'cafe & dessert', 'chan', '#23272b', '#fff3dc', '#e9c98f', 'cup'], ['24시 편의점', 'ga', '생필품 · 택배 · 도시락', 'box', '#f4f7f4', '#0b7a3e', '#1b57b8', 'stripe'], ['옛날통닭', 'han', '생맥주 · 포장 · 배달', 'box', '#f6c21c', '#c3161c', '#7a1010', 'dot'],
  ['숯불갈비', 'nm', '생고기 전문', 'box', '#a3121a', '#fff4e2', '#ffd24a', ''], ['손칼국수', 'song', '만두 · 보쌈 · 콩국수', 'box', '#f7efe0', '#231815', '#b3231c', 'seal'], ['김밥 분식', 'jua', '떡볶이 · 순대 · 튀김', 'box', '#ff7a1a', '#fffdf5', '#fff0b8', ''], ['약  국', 'ga', '처방조제', 'box', '#f7fbf8', '#0a8a4a', '#0a8a4a', 'cross'],
  ['휴대폰', 'han', '개통 · 요금 상담 · 수리', 'box', '#1446b4', '#ffffff', '#ffe04a', 'dot'], ['헤어 살롱', 'gugi', 'cut · perm · color', 'neon', '#17151a', '#ff5fa8', '#7fe3ff', ''], ['꽃집', 'pen', '꽃다발 · 화분 · 화환', 'chan', '#e9efe2', '#3d7a46', '#c9577e', 'flower'], ['세탁소', 'dh', '드라이클리닝 · 옷 수선', 'box', '#eaf3fb', '#1550a8', '#2c8fd8', 'stripe'],
  ['부동산', 'ga', '아파트 · 상가 · 매매 · 전월세', 'box', '#0f5aa6', '#ffffff', '#ffe04a', ''], ['철물 건재', 'ng', '공구 · 전기 · 수도', 'box', '#f2d11a', '#151515', '#b01515', ''], ['동네 빵집', 'bag', 'fresh bakery', 'chan', 'wood2', '#fff0cf', '#ffdf9e', 'bread'], ['당구장', 'gas', '대대 · 중대 · 포켓', 'box', '#0c5b3a', '#fff6d8', '#ffd24a', 'ball'],
  ['노래연습장', 'han', '최신곡 완비', 'neon', '#14101f', '#c86bff', '#4fe0ff', 'note'], ['정육점', 'nm', '한우 · 한돈', 'box', '#fbeeee', '#c3161c', '#c3161c', ''], ['안경', 'plex', 'optical · 콘택트렌즈', 'chan', '#f1f1ee', '#1c3f8f', '#4a4a4a', 'glasses'], ['자전거', 'gas', '판매 · 정비 · 용품', 'chan', '#1d2a30', '#f4fbff', '#33d6c0', 'bike'],
  ['호프', 'sea', '생맥주 · 치킨 · 마른안주', 'neon', '#1c1310', '#ffb02e', '#ff4b2e', 'mug'], ['순대국', 'dok', '뼈해장국 · 머리고기', 'box', '#5a1710', '#fff1d0', '#ffcf5a', ''], ['떡집', 'song', '맞춤떡 · 이바지', 'chan', 'wood', '#fff6e6', '#f2c98a', 'seal'], ['헬스 필라테스', 'plex', 'FITNESS · PT', 'chan', '#101214', '#f5ff5a', '#ffffff', '']
]
# 세로(돌출) 간판 [글자, 글꼴, 판 색, 글자 색, 띠 색, 아래 글자, 네온]
VS = [
  ['치과', 'ga', '#f5fafc', '#1668b8', '#1668b8', '3F', 0], ['피부과', 'plex', '#f8f3f0', '#b0567a', '#d99ab3', '4F', 0], ['한의원', 'nm', '#f4eddc', '#5b3214', '#8a1c14', '2F', 0], ['내과', 'ga', '#0f7a5a', '#ffffff', '#bff2da', '2F', 0], ['노래방', 'han', '#1a1030', '#ff5fd0', '#5fe8ff', 'B1', 1], ['PC방', 'gas', '#0c1322', '#4fd8ff', '#ff4b6e', '3F', 1], ['당구장', 'han', '#0c5b3a', '#ffe9a0', '#ffffff', '4F', 0], ['태권도', 'dok', '#ffffff', '#c3161c', '#1446b4', '2F', 0],
  ['피아노', 'jua', '#fff2c9', '#5a3a8a', '#e06a9a', '3F', 0], ['수학', 'ga', '#1446b4', '#ffffff', '#ffe04a', '4F', 0], ['미술', 'bag', '#ff8f2e', '#ffffff', '#fff0b0', '5F', 0], ['호프', 'sea', '#e8a71a', '#5a1208', '#ffffff', '1F', 0], ['커피', 'gugi', '#2a1a12', '#ffdca8', '#c98a4a', '1F', 1], ['헤어', 'gugi', '#f6f6f6', '#d6246e', '#222222', '2F', 0], ['스터디', 'plex', '#12343c', '#eafcff', '#ffcf5a', '5F', 0], ['약국', 'ga', '#0a8a4a', '#ffffff', '#ffffff', '1F', 0]
]
def lin(h): return np.array([int(h[i:i + 2], 16) / 255 for i in (1, 3, 5)], np.float32) ** 2.2
def noise(w, h, n, rs):
    a = rs.rand(max(2, h // n + 2), max(2, w // n + 2)).astype(np.float32); return cv2.resize(a, (w, h), interpolation=cv2.INTER_CUBIC)
def gb(a, s): return cv2.GaussianBlur(a, (0, 0), s)
class Sign:
    def __init__(self, w, h, fonts, seed): self.w, self.h, self.fd, self.rs = w * 2, h * 2, fonts, np.random.RandomState(seed)
    def font(self, k, px): return ImageFont.truetype(os.path.join(self.fd, FN[k] + '.ttf'), int(px))
    def mask(self, fn): im = Image.new('L', (self.w, self.h), 0); fn(ImageDraw.Draw(im)); return np.asarray(im).astype(np.float32) / 255
    def text(self, t, k, px, x, y, anchor='mm', tw=None, sk=0):      # tw: 이 폭에 맞게 줄인다
        f = self.font(k, px)
        if tw:
            while f.getlength(t) > tw and px > 12: px *= 0.96; f = self.font(k, px)
        return self.mask(lambda d: d.text((x, y), t, font=f, fill=255, anchor=anchor, stroke_width=sk)), f.getlength(t)
    def light(self, step=140, v=0.07):      # 속에 켠 등: 고르지 않은 밝기, 가장자리는 어둡다
        x = np.arange(self.w, dtype=np.float32); y = (np.arange(self.h, dtype=np.float32) + 0.5) / self.h; p = 1 + v * np.cos(x / step * 2 * np.pi + self.rs.rand() * 6)[None] * (0.6 + 0.8 * noise(self.w, self.h, 200, self.rs)); e = np.minimum(np.minimum(x + 1, self.w - x) / 70, 1)[None]
        return p * (0.72 + 0.28 * np.sin(np.pi * y) ** 0.6)[:, None] * (0.75 + 0.25 * e) * (0.94 + 0.12 * noise(self.w, self.h, 90, self.rs))
    def panel(self, c):
        if c.startswith('wood'):
            n = noise(self.w, self.h, 260, self.rs) * 0.3 + cv2.resize(self.rs.rand(self.h // 2, 14).astype(np.float32), (self.w, self.h), interpolation=cv2.INTER_CUBIC) * 0.7; y = np.arange(self.h); seam = np.where((y % (self.h // 4)) < 3, 0.35, 1.0)[:, None]; return ((lin('#5a3a22') if c == 'wood' else lin('#8a6238'))[None, None] * (0.55 + 0.9 * n[..., None]) * seam[..., None]).astype(np.float32)
        x = np.arange(self.w); seam = np.where((x % (self.w // 4)) < 2, 0.6, 1.0)[None, :, None]; return (np.repeat(np.repeat(lin(c)[None, None], self.h, 0), self.w, 1) * seam * (0.92 + 0.16 * noise(self.w, self.h, 60, self.rs))[..., None]).astype(np.float32)
    def icon(self, k, cx, cy, r):
        def f(d):
            if k == 'cup': d.rounded_rectangle([cx - r * .62, cy - r * .30, cx + r * .38, cy + r * .62], r * .22, fill=255); d.arc([cx + r * .18, cy - r * .16, cx + r * .82, cy + r * .40], -100, 110, fill=255, width=int(r * .14)); [d.line([(cx - r * .38 + i * r * .28, cy - r * .48), (cx - r * .30 + i * r * .28, cy - r * .86)], fill=255, width=int(r * .10)) for i in range(3)]
            elif k == 'cross': d.rounded_rectangle([cx - r * .28, cy - r * .85, cx + r * .28, cy + r * .85], r * .06, fill=255); d.rounded_rectangle([cx - r * .85, cy - r * .28, cx + r * .85, cy + r * .28], r * .06, fill=255)
            elif k == 'flower': [d.ellipse([cx + math.cos(i * 1.2566) * r * .46 - r * .32, cy + math.sin(i * 1.2566) * r * .46 - r * .32, cx + math.cos(i * 1.2566) * r * .46 + r * .32, cy + math.sin(i * 1.2566) * r * .46 + r * .32], fill=255) for i in range(5)]; d.ellipse([cx - r * .18, cy - r * .18, cx + r * .18, cy + r * .18], fill=0)
            elif k == 'bread': d.ellipse([cx - r * .85, cy - r * .40, cx + r * .85, cy + r * .48], fill=255); [d.line([(cx - r * .42 + i * r * .38, cy - r * .24), (cx - r * .24 + i * r * .38, cy + r * .16)], fill=0, width=int(r * .09)) for i in range(3)]
            elif k == 'ball': d.ellipse([cx - r * .7, cy - r * .7, cx + r * .7, cy + r * .7], fill=255); d.ellipse([cx - r * .34, cy - r * .42, cx + r * .22, cy + r * .14], fill=0)
            elif k == 'note': d.ellipse([cx - r * .62, cy + r * .28, cx - r * .10, cy + r * .72], fill=255); d.line([(cx - r * .15, cy + r * .5), (cx - r * .15, cy - r * .8), (cx + r * .55, cy - r * .5)], fill=255, width=int(r * .13))
            elif k == 'glasses': [d.ellipse([cx + s * r * .52 - r * .40, cy - r * .34, cx + s * r * .52 + r * .40, cy + r * .42], outline=255, width=int(r * .11)) for s in (-1, 1)]; d.line([(cx - r * .14, cy - r * .05), (cx + r * .14, cy - r * .05)], fill=255, width=int(r * .11))
            elif k == 'bike': [d.ellipse([cx + s * r * .62 - r * .42, cy - r * .10, cx + s * r * .62 + r * .42, cy + r * .74], outline=255, width=int(r * .09)) for s in (-1, 1)]; d.line([(cx - r * .62, cy + r * .32), (cx - r * .26, cy - r * .34), (cx + r * .38, cy - r * .34), (cx - r * .04, cy + r * .34), (cx - r * .26, cy - r * .34)], fill=255, width=int(r * .09), joint='curve'); d.line([(cx + r * .62, cy + r * .32), (cx + r * .34, cy - r * .56), (cx + r * .60, cy - r * .58)], fill=255, width=int(r * .09), joint='curve'); d.line([(cx - r * .44, cy - r * .50), (cx - r * .14, cy - r * .50)], fill=255, width=int(r * .12))
            elif k == 'mug': d.rounded_rectangle([cx - r * .55, cy - r * .45, cx + r * .30, cy + r * .75], r * .10, outline=255, width=int(r * .10)); d.arc([cx + r * .05, cy - r * .20, cx + r * .72, cy + r * .48], -90, 90, fill=255, width=int(r * .10)); [d.ellipse([cx - r * .62 + i * r * .28, cy - r * .80, cx - r * .22 + i * r * .28, cy - r * .40], fill=255) for i in range(3)]
            elif k == 'seal': d.rounded_rectangle([cx - r * .55, cy - r * .62, cx + r * .55, cy + r * .62], r * .12, fill=255)
        return self.mask(f)
    def frame(self, im, c, t=9):      # 알루미늄 테
        y, x = np.mgrid[0:self.h, 0:self.w]; d = np.minimum(np.minimum(x, self.w - 1 - x), np.minimum(y, self.h - 1 - y)); m = d < t; im[m] = np.array(c, np.float32); im[(d >= t) & (d < t + 5)] *= 0.55; return im
    def dirt(self, im): return im * (1 - 0.16 * np.clip(noise(self.w, self.h, 34, self.rs) - 0.45, 0, 1) * np.linspace(1, 0.35, self.h)[:, None])[..., None] * (0.95 + 0.10 * noise(self.w, self.h, 12, self.rs))[..., None]
    def done(self, im):
        im = np.maximum(cv2.resize(im.astype(np.float32), (self.w // 2, self.h // 2), interpolation=cv2.INTER_AREA), 0); return ((im / (im + 1)) ** (1 / 2.2) * 255 + 0.5).astype(np.uint8)
def lay(im, m, c, k=1.0): m = np.clip(m * k, 0, 1)[..., None]; return im * (1 - m) + np.asarray(c, np.float32) * m
def tube(S, m, c, im, g=1.0):      # 네온관·입체 글자의 빛 번짐
    for s, a in ((7, .55), (22, .34), (70, .30)): im = im + gb(m, s)[..., None] * c * a * g
    return im
def hsign(S, d):
    t, f, sub, kind, pc, tc, ac, ic = d; w, h = S.w, S.h; T, A = lin(tc), lin(ac); cx = w / 2; ix = None; tw = w * 0.60
    if ic in ('cup', 'cross', 'flower', 'bread', 'ball', 'note', 'glasses', 'bike', 'mug', 'seal'): cx = w * 0.53
    big, L = S.text(t, f, h * (0.66 if f == 'pen' else 0.80 if f in ('sea', 'dok', 'br') else 0.62), cx, h * (0.42 if sub else 0.5), tw=tw, sk=2 if f in ('song', 'pen', 'yeon') else 0); sm, _ = S.text(sub, 'gm' if kind != 'neon' else 'orb', h * 0.155, cx, h * 0.845, tw=w * 0.7, sk=1)
    if cx > w / 2: ix = S.icon(ic, cx - L / 2 - h * 0.52, h * 0.46, h * 0.36)
    if kind == 'box':
        P = S.panel(pc); im = P * 1.25 * S.light()[..., None]
        if ic == 'stripe': y = np.arange(h) / h; b = ((y > .74) & (y < .80)) | ((y > .83) & (y < .95)); im[b] = A * 1.2; im[(y > .80) & (y < .83)] = lin('#ff9a1a') * 1.2; sm, _ = S.text(sub, 'gm', h * 0.13, w * 0.86, h * 0.40, tw=w * 0.2, sk=1)
        elif ic == 'dot': q = S.mask(lambda dr: dr.polygon([(0, 0), (w * .17, 0), (w * .12, h), (0, h)], fill=255) or dr.polygon([(w, 0), (w * .87, 0), (w * .82, h), (w, h)], fill=255)); im = lay(im, q, A * 0.9)
        im = im * (1 - 0.30 * np.clip(gb(np.roll(big, (5, 5), (0, 1)), 4) - big, 0, 1))[..., None]; k = 1.35 if T.mean() > 0.3 else 0.9; im = lay(im, big, T * k * (0.9 + 0.2 * noise(w, h, 160, S.rs))[..., None]); im = lay(im, sm, (A if A.mean() > 0.02 else T) * 1.1)
        if ix is not None: im = lay(im, ix, lin('#c3161c') * 1.1 if ic == 'seal' else A * 1.2)
        im = im + gb(im, 60) * 0.12; im = S.frame(S.dirt(im), (0.10, 0.105, 0.11))
    elif kind == 'chan':
        P = S.panel(pc); im = P * 0.30 * (0.6 + 0.8 * np.linspace(1, 0.4, h))[:, None, None]; q = np.maximum(big, ix) if ix is not None else big; light = T if T.mean() > 0.25 else lin('#fff1dc')
        for s, a in ((9, 1.6), (26, 1.0), (80, .8)): im = im + P * gb(q, s)[..., None] * light * a      # 글자 뒤로 새는 빛이 판을 비춘다
        for i in range(8, 0, -1): im = lay(im, np.roll(q, (i, i // 2), (0, 1)), light * 0.10 * (1 - i / 14))      # 옆면
        im = lay(im, q, T * 2.6 * (0.86 + 0.28 * noise(w, h, 120, S.rs))[..., None] + 0.02); im = lay(im, sm, A * 1.3); im = im + gb(sm, 6)[..., None] * A * 0.2; im = S.frame(S.dirt(im), P.mean((0, 1)) * 0.25, 6)
    else:
        P = S.panel(pc); q, _ = S.text(t, f, h * (0.80 if f == 'sea' else 0.62), cx, h * 0.42, tw=tw); core = np.clip(gb(q, 3.0) * 2 - 1.05, 0, 1); edge = np.clip(q - core * 0.75, 0, 1); im = P * 0.22 + 0.004; tubes = np.maximum(edge, ix) if ix is not None else edge
        im = tube(S, tubes, T, im, 1.1); im = lay(im, np.clip(edge * 1.1, 0, 1), T * 3.4 + 0.5); im = tube(S, sm, A, im, 0.4); im = lay(im, sm, A * 2.6 + 0.3)
        if ix is not None: im = lay(im, ix, A * 3.2 + 0.4); im = tube(S, ix, A, im, 0.5)
        br = S.mask(lambda dr: dr.rounded_rectangle([18, 16, w - 18, h - 16], 26, outline=255, width=6)); im = tube(S, br, A, im, 0.5); im = lay(im, br, A * 2.6 + 0.3); im = S.frame(im, (0.012, 0.012, 0.014), 6)
    return S.done(im)
def vsign(S, d):
    t, f, pc, tc, ac, fl, neon = d; w, h = S.w, S.h; T, A = lin(tc), lin(ac); n = len(t); lat = any(ord(c) < 128 for c in t); P = S.panel(pc); y0, y1 = h * 0.045, h * 0.80; cell = (y1 - y0) / (3 if n < 3 else n); y0 += (y1 - y0 - cell * n) / 2; big = np.zeros((h, w), np.float32); px = min(w * 0.88, cell * 0.98)
    if lat: big = np.maximum(S.text('PC', f, px * 0.72, w / 2, y0 + cell * 0.75, tw=w * .84)[0], S.text('방', f, px, w / 2, y0 + cell * 1.95)[0])
    else:
        for i, c in enumerate(t): big = np.maximum(big, S.text(c, f, px, w / 2, y0 + cell * (i + 0.5), sk=1)[0])
    tag, _ = S.text(fl, 'ga', w * 0.36, w / 2, h * 0.905); im = P * (0.25 if neon else 1.2) * (np.ones((h, w)) if neon else S.light(400, 0.05))[..., None]; b = np.zeros((h, w), np.float32); b[int(h * .835):int(h * .975)] = 1
    if neon: im = tube(S, big, T, im, 0.8); im = lay(im, big, T * 2.8 + 0.35); im = lay(im, tag, A * 2.4 + 0.2); br = S.mask(lambda dr: dr.rounded_rectangle([14, 14, w - 14, h - 14], 22, outline=255, width=6)); im = tube(S, br, A, im, 0.6); im = lay(im, br, A * 2.8 + 0.3)
    else: im = lay(im, b, A * 1.1); im = lay(im, big, T * (1.35 if T.mean() > .3 else .9)); im = lay(im, tag, P.mean((0, 1)) * 1.2); im = im + gb(im, 60) * 0.12
    return S.done(S.frame(S.dirt(im), (0.09, 0.095, 0.10), 8))
def signs(fonts):
    A = np.zeros((2048, 2048, 3), np.uint8)
    for k, d in enumerate(HS): A[(k // 2) * 128:(k // 2 + 1) * 128, (k % 2) * 1024:(k % 2 + 1) * 1024] = hsign(Sign(1024, 128, fonts, 40 + k), d)
    for k, d in enumerate(VS): A[1536:2048, k * 128:(k + 1) * 128] = vsign(Sign(128, 512, fonts, 90 + k), d)
    p = os.path.join(OUT, 'signs.webp'); Image.fromarray(A).save(p, quality=88, method=5); print('signs', round(os.path.getsize(p) / 1e3), 'KB')
def means():      # 방과 간판의 평균 빛(길바닥에 번지는 불빛을 계산할 때 쓴다) → assets/city/city.json
    dec = lambda p: (lambda e: e / np.maximum(1.02 - e, 0.02))((np.asarray(Image.open(os.path.join(OUT, p)).convert('RGB')).astype(np.float32) / 255) ** 2.2); R, G = dec('rooms.webp'), dec('signs.webp'); m = lambda a: [round(float(v), 3) for v in a.reshape(-1, 3).mean(0)]
    d = dict(rooms=[m(R[(k // 4) * 256 + 40:(k // 4) * 256 + 216, (k % 4) * 512 + 60:(k % 4) * 512 + 452]) for k in range(32)], signs=[m(G[(k // 2) * 128:(k // 2 + 1) * 128, (k % 2) * 1024:(k % 2 + 1) * 1024]) for k in range(24)] + [m(G[1536:2048, k * 128:(k + 1) * 128]) for k in range(16)])
    json.dump(d, open(os.path.join(OUT, 'city.json'), 'w'), separators=(',', ':')); print(d)
if __name__ == '__main__':
    os.makedirs(OUT, exist_ok=True)
    if sys.argv[1] == 'rooms': rooms(sys.argv[2])
    elif sys.argv[1] == 'signs': signs(sys.argv[2])
    means()
