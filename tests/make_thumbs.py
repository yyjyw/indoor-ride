# 홈 화면 코스 카드에 넣을 사진을 만든다: 코스마다 고급 3D 화면을 계기판 없이 찍어 thumbs/<코스>.jpg (480×200) 로 줄여 저장.
# 풍경을 바꾼 뒤 다시 돌리면 된다.  python tests/make_thumbs.py [코스 ...]
# 홈 화면 맨 위 대문에 쓰는 큰 사진(thumbs/<코스>-l.jpg, 1600×667)은 앞에서 뒤돌아 찍는다:  python tests/make_thumbs.py big [코스 ...]
import asyncio, io, os, pathlib, sys
from playwright.async_api import async_playwright
from PIL import Image

ROOT = pathlib.Path(__file__).resolve().parent.parent
OUT = ROOT / 'thumbs'; OUT.mkdir(exist_ok=True)
# 코스: (모드, 찍을 주행 시각(초)[, 옮겨 갈 거리(m)]) — 그 코스다운 풍경이 보이는 곳. 거리를 적으면 출발 뒤 그 지점으로 옮겨서 찍는다
SPOTS = {'river': ('free', 700), 'hills': ('free', 560), 'alpine': ('free', 0.0045), 'crit': ('race', 330), 'namsan': ('race', 420), 'bugak': ('free', 0.27), 'jeju': ('free', 560), 'hangang': ('free', 1290),
         'gyeongju': ('free', 3075), 'saemangeum': ('free', 2400), 'dongbu': ('free', 1500), 'jirisan': ('free', 0.45)}      # 찍을 자리(m, 1 보다 작으면 코스 길이의 비율). 한강: 다리 앞, 고갯길: 산장과 설산

# 대문 사진: 코스 길이에서의 자리[, 카메라 고치기]. 왼쪽 아래에 글씨가 놓이므로 라이더는 화면의 60% 쯤에 둔다
HERO = {'river': (0.13, {}), 'hills': (0.08, {}), 'alpine': (0.44, {}), 'crit': (0.32, {}), 'namsan': (0.6, {}), 'bugak': (0.66, {}), 'jeju': (0.4, {}), 'hangang': (0.13, {}),
        'gyeongju': (0.06, {}), 'saemangeum': (0.2, {}), 'dongbu': (0.7, {}), 'jirisan': (0.48, {})}

async def big(b, rid):
    at, cam = HERO[rid]; pg = await b.new_page(viewport={'width': 1600, 'height': 1000}); await pg.goto((ROOT / 'index.html').as_uri()); await pg.wait_for_timeout(300)
    # 화면보다 두 배 촘촘하게 그려(3200 px) 줄인다. 고급 3D 의 가장 좋은 단계, 차·사람은 끈다
    await pg.evaluate("""rid => { R.lock3d = true; T3.liveOff = true; Object.defineProperty(window, 'devicePixelRatio', { get: () => 2 }); R.resize = eval('({' + R.resize.toString().replace(/1500/g, '3200') + '})').resize;
      Object.assign(Store.d.settings, { sound: false, voice: false, quest: false, laps: 3, gfx: '3d', gq: 'best', ftp: 80, ftpSet: true, mode: 'race', route: rid, t3lv: 0, cam: 5 }); Sensors.src = 'sim'; Sensors.simAuto = false; Sensors.simTarget = 80; UI.renderHome(); UI.startRide(); }""", rid)
    await pg.wait_for_function('!!Game.ride && !UI.prep && !Game.warm && Game.ride.t > 0.5', timeout=90000)
    await pg.evaluate("""([at, cam]) => { T3.level(0); R.resize(); const r = Game.ride, H = document.getElementById('hud'); H.style.visibility = 'hidden'; if (R.cT) R.cT.style.visibility = 'hidden'; r.atk && (r.atk.next = 1e9);
      const sh = cam.sh == null ? 0.1 : cam.sh, x = cam.x == null ? 0.25 : cam.x, z = [3.4, 5.2, 7.6, 9.4, 12, 14.5, 17, 20], X = [-0.32, 0.55, -0.05, 0.6, -0.4, 0.3, -0.1, 0.5]; Object.assign(T3_CAMS[5], { back: -4.3, h: 1.25, lat: 2.9, bd: 5.2 }, cam);
      const sv = T3.cam.setViewOffset.bind(T3.cam); T3.cam.setViewOffset = (W, H, a, b, w, h) => sv(W, H, a - sh * W, b, w, h);
      const f = Game.frame; Game.frame = function (ts) { r.dist = r.rt.len * (1 + at); r.v = 8; r.x = x; r.bots.forEach((b, i) => { b.pos = r.dist - z[i]; b.v = 8; b.x = b.xt = X[i]; }); f.call(this, ts); }; }""", [at, cam])
    await pg.wait_for_timeout(5000)
    im = Image.open(io.BytesIO(await pg.screenshot(type='png'))).convert('RGB').crop((0, 157, 1600, 824)); im.save(OUT / f'{rid}-l.jpg', quality=80, optimize=True, progressive=True)
    print(rid, 'big', (OUT / f'{rid}-l.jpg').stat().st_size // 1024, 'KB', await pg.evaluate('[R.t3, T3.q, R.cH.width]')); await pg.close()

async def main():
    if sys.argv[1:2] == ['big']:
        async with async_playwright() as p:
            b = await p.chromium.launch(executable_path=os.environ.get('CHROME'), headless=True, args=['--no-sandbox', '--allow-file-access-from-files', '--ignore-gpu-blocklist', '--enable-unsafe-swiftshader'])
            for rid in sys.argv[2:] or list(HERO): await big(b, rid)
            await b.close()
        return
    want = sys.argv[1:] or list(SPOTS)
    async with async_playwright() as p:
        b = await p.chromium.launch(executable_path=os.environ.get('CHROME'), headless=True, args=['--no-sandbox', '--allow-file-access-from-files', '--ignore-gpu-blocklist', '--enable-unsafe-swiftshader'])
        for rid in want:
            mode, at = SPOTS[rid]
            pg = await b.new_page(viewport={'width': 1280, 'height': 800})
            await pg.goto((ROOT / 'index.html').as_uri()); await pg.wait_for_timeout(400)
            await pg.evaluate("Sensors.simAuto = true; R.lock3d = true; T3.liveOff = true; Store.d.settings.sound = false; Store.d.settings.gfx = '3d'; 0")
            await pg.click(f'[data-mode="{mode}"]'); await pg.evaluate("UI.allWo = UI.allRt = true; UI.renderHome()"); await pg.click(f'[data-route="{rid}"]')
            if await pg.evaluate("Sensors.src !== 'sim'"): await pg.click('#btnSim')
            await pg.click('#btnStart'); await pg.wait_for_selector('#ride:not(.hidden)', timeout=60000); await pg.wait_for_function('Game.ride && Game.ride.t >= 3', timeout=60000)
            await pg.evaluate(f'(() => {{ const r = Game.ride, d = ({at} < 1 ? {at} * r.rt.len : {at}) - r.dist; r.dist += d; for (const b of r.bots) b.pos += d + 6; }})()'); await pg.wait_for_timeout(2200)      # 동행도 함께 옮긴다
            # 계기판과 이름표를 감추고 실시간 속도로 잠깐 돌려 화면을 가라앉힌다
            await pg.evaluate("Game.timeScale = 1; document.getElementById('hud').style.visibility = 'hidden'; if (R.cT) R.cT.style.visibility = 'hidden'; 0"); await pg.wait_for_timeout(900)
            if not await pg.evaluate('R.t3'): print('건너뜀(고급 3D 가 꺼져 있음):', rid); await pg.close(); continue
            im = Image.open(io.BytesIO(await pg.screenshot(type='png'))).convert('RGB')
            im = im.crop((64, 150, 1216, 630)).resize((480, 200), Image.LANCZOS)      # 가운데 2.4:1
            im.save(OUT / f'{rid}.jpg', quality=78, optimize=True, progressive=True)
            print(rid, (OUT / f'{rid}.jpg').stat().st_size // 1024, 'KB'); await pg.close()
        await b.close()
asyncio.run(main())
