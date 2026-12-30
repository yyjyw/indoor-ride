import asyncio, sys, json
import os, pathlib
from playwright.async_api import async_playwright
ROOT=pathlib.Path(__file__).resolve().parent.parent
PAGE=(ROOT/'index.html').as_uri()
SHOTS=ROOT/'tests'/'shots'; SHOTS.mkdir(exist_ok=True)
CHROME=os.environ.get('CHROME')  # 비워 두면 playwright 기본 크로미움 사용
LAUNCH=dict(args=['--no-sandbox', '--allow-file-access-from-files'], **({'executable_path':CHROME} if CHROME else {}))
# usage: run.py route mode laps shots(sim-seconds comma) [w h] [workout]
route=sys.argv[1]; mode=sys.argv[2]; laps=sys.argv[3]; marks=[float(x) for x in sys.argv[4].split(',')]
W=int(sys.argv[5]) if len(sys.argv)>5 else 1280; H=int(sys.argv[6]) if len(sys.argv)>6 else 800
wo=sys.argv[7] if len(sys.argv)>7 else ''
tag=f'{route}-{mode}-{W}'
async def main():
    async with async_playwright() as p:
        b = await p.chromium.launch(**LAUNCH)
        pg = await b.new_page(viewport={'width':W,'height':H})
        errs=[]
        pg.on('pageerror', lambda e: errs.append(str(e)))
        pg.on('console', lambda m: errs.append('console:'+m.text) if m.type=='error' else None)
        await pg.goto(PAGE)
        await pg.wait_for_timeout(300)
        await pg.click('#btnSim')
        await pg.click(f'[data-mode="{mode}"]'); await pg.evaluate("UI.allWo = UI.allRt = true; UI.renderHome()")
        await pg.click(f'[data-route="{route}"]')
        if mode=='race': await pg.click(f'[data-laps="{laps}"]')
        if wo: await pg.click(f'[data-wo="{wo}"]')
        if '--home' in sys.argv: await pg.screenshot(path=f'{SHOTS}/home-{W}.jpg',type='jpeg',quality=72,full_page=True)
        await pg.click('#btnStart')
        await pg.evaluate('Sensors.simAuto=true')
        await pg.wait_for_timeout(400)
        for i,m in enumerate(marks):
            # fast-forward to sim time m, then run 1.2s real time
            await pg.evaluate('Game.timeScale=40')
            for _ in range(600):
                st=await pg.evaluate('({t:Game.ride.t,done:Game.ride.done})')
                if st['t']>=m or st['done']: break
                await pg.wait_for_timeout(100)
            await pg.evaluate('Game.timeScale=1')
            await pg.wait_for_timeout(1300)
            await pg.screenshot(path=f'{SHOTS}/{tag}-{i}.jpg',type='jpeg',quality=72)
            st=await pg.evaluate('({t:Game.ride.t.toFixed(0),d:Game.ride.dist.toFixed(0),v:(Game.ride.v*3.6).toFixed(1),p:Game.ride.power.toFixed(0),ms:R.ms.toFixed(1),draw:R.draw,done:Game.ride.done})')
            print(tag,i,st)
            if st['done']: break
        if '--finish' in sys.argv:
            await pg.evaluate('Game.timeScale=60')
            for _ in range(900):
                if await pg.evaluate('Game.ride.done'): break
                await pg.wait_for_timeout(100)
            await pg.wait_for_timeout(4900)
            await pg.screenshot(path=f'{SHOTS}/{tag}-sum.jpg',type='jpeg',quality=72,full_page=True)
            print('store', await pg.evaluate('JSON.stringify({xp:Store.d.xp,tot:Store.d.totals,ach:Object.keys(Store.d.ach),prs:Store.d.prs,gh:Object.keys(Store.d.ghosts),hist:Store.d.history.length})'))
        if '--again' in sys.argv:
            await pg.click('[data-act="again"]'); await pg.evaluate('Sensors.simAuto=true; Sensors.simTarget=175'); await pg.wait_for_timeout(300)
            await pg.evaluate('Game.timeScale=40')
            for _ in range(300):
                if (await pg.evaluate('Game.ride.t'))>=100: break
                await pg.wait_for_timeout(100)
            await pg.evaluate('Game.timeScale=1'); await pg.wait_for_timeout(1200)
            await pg.screenshot(path=f'{SHOTS}/{tag}-again.jpg',type='jpeg',quality=72)
            print('ghost', await pg.evaluate('JSON.stringify({g:!!Game.ride.ghost,gp:Game.ghostPos(Game.ride.t),d:Game.ride.dist})'))
            await pg.click('#btnMenu'); await pg.wait_for_timeout(200); await pg.screenshot(path=f'{SHOTS}/{tag}-pause.jpg',type='jpeg',quality=72)
            await pg.click('#btnEnd'); await pg.wait_for_timeout(300)
            await pg.click('[data-act="home"]'); await pg.wait_for_timeout(300); await pg.screenshot(path=f'{SHOTS}/{tag}-home2.jpg',type='jpeg',quality=72,full_page=True)
        print('errors:',errs[:8])
        await b.close()
asyncio.run(main())
