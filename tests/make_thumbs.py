# 홈 화면 코스 카드에 넣을 사진을 만든다: 코스마다 고급 3D 화면을 계기판 없이 찍어 thumbs/<코스>.jpg (480×200) 로 줄여 저장.
# 풍경을 바꾼 뒤 다시 돌리면 된다.  python tests/make_thumbs.py [코스 ...]
import asyncio, io, os, pathlib, sys
from playwright.async_api import async_playwright
from PIL import Image

ROOT = pathlib.Path(__file__).resolve().parent.parent
OUT = ROOT / 'thumbs'; OUT.mkdir(exist_ok=True)
# 코스: (모드, 찍을 주행 시각(초)) — 그 코스다운 풍경이 보이는 곳
SPOTS = {'river': ('free', 90), 'hills': ('race', 70), 'alpine': ('free', 700), 'crit': ('race', 30), 'namsan': ('race', 40), 'bugak': ('free', 215), 'jeju': ('free', 60), 'hangang': ('free', 420)}

async def main():
    want = sys.argv[1:] or list(SPOTS)
    async with async_playwright() as p:
        b = await p.chromium.launch(executable_path=os.environ.get('CHROME'), headless=True, args=['--no-sandbox', '--ignore-gpu-blocklist', '--enable-unsafe-swiftshader'])
        for rid in want:
            mode, t = SPOTS[rid]
            pg = await b.new_page(viewport={'width': 1280, 'height': 800})
            await pg.goto((ROOT / 'index.html').as_uri()); await pg.wait_for_timeout(400)
            await pg.evaluate("Sensors.simAuto = true; R.lock3d = true; Store.d.settings.sound = false; Store.d.settings.gfx = '3d'; 0")
            await pg.click(f'[data-mode="{mode}"]'); await pg.click(f'[data-route="{rid}"]')
            if await pg.evaluate("Sensors.src !== 'sim'"): await pg.click('#btnSim')
            await pg.click('#btnStart'); await pg.wait_for_selector('#ride:not(.hidden)'); await pg.evaluate('Game.timeScale = 12; 0')
            await pg.wait_for_function(f'Game.ride && Game.ride.t >= {t}', timeout=110000)
            # 계기판과 이름표를 감추고 실시간 속도로 잠깐 돌려 화면을 가라앉힌다
            await pg.evaluate("Game.timeScale = 1; document.getElementById('hud').style.visibility = 'hidden'; if (R.cT) R.cT.style.visibility = 'hidden'; 0"); await pg.wait_for_timeout(900)
            if not await pg.evaluate('R.t3'): print('건너뜀(고급 3D 가 꺼져 있음):', rid); await pg.close(); continue
            im = Image.open(io.BytesIO(await pg.screenshot(type='png'))).convert('RGB')
            im = im.crop((64, 150, 1216, 630)).resize((480, 200), Image.LANCZOS)      # 가운데 2.4:1
            im.save(OUT / f'{rid}.jpg', quality=78, optimize=True, progressive=True)
            print(rid, (OUT / f'{rid}.jpg').stat().st_size // 1024, 'KB'); await pg.close()
        await b.close()
asyncio.run(main())
