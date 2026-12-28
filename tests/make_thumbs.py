# 홈 화면 코스 카드에 넣을 사진을 만든다: 코스마다 고급 3D 화면을 계기판 없이 찍어 thumbs/<코스>.jpg (480×200) 로 줄여 저장.
# 풍경을 바꾼 뒤 다시 돌리면 된다.  python tests/make_thumbs.py [코스 ...]
import asyncio, io, os, pathlib, sys
from playwright.async_api import async_playwright
from PIL import Image

ROOT = pathlib.Path(__file__).resolve().parent.parent
OUT = ROOT / 'thumbs'; OUT.mkdir(exist_ok=True)
# 코스: (모드, 찍을 주행 시각(초)[, 옮겨 갈 거리(m)]) — 그 코스다운 풍경이 보이는 곳. 거리를 적으면 출발 뒤 그 지점으로 옮겨서 찍는다
SPOTS = {'river': ('free', 700), 'hills': ('free', 560), 'alpine': ('free', 0.0045), 'crit': ('race', 330), 'namsan': ('race', 420), 'bugak': ('free', 0.27), 'jeju': ('free', 560), 'hangang': ('free', 1290),
         'gyeongju': ('free', 3075), 'saemangeum': ('free', 2400), 'dongbu': ('free', 1500), 'jirisan': ('free', 0.45)}      # 찍을 자리(m, 1 보다 작으면 코스 길이의 비율). 한강: 다리 앞, 고갯길: 산장과 설산

async def main():
    want = sys.argv[1:] or list(SPOTS)
    async with async_playwright() as p:
        b = await p.chromium.launch(executable_path=os.environ.get('CHROME'), headless=True, args=['--no-sandbox', '--ignore-gpu-blocklist', '--enable-unsafe-swiftshader'])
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
