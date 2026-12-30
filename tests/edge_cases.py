import asyncio, xml.dom.minidom, json
import os, pathlib
from playwright.async_api import async_playwright
ROOT=pathlib.Path(__file__).resolve().parent.parent
PAGE=(ROOT/'index.html').as_uri()
SHOTS=ROOT/'tests'/'shots'; SHOTS.mkdir(exist_ok=True)
CHROME=os.environ.get('CHROME')  # 비워 두면 playwright 기본 크로미움 사용
LAUNCH=dict(args=['--no-sandbox', '--allow-file-access-from-files'], **({'executable_path':CHROME} if CHROME else {}))
async def main():
    async with async_playwright() as p:
        b = await p.chromium.launch(**LAUNCH)
        ctx = await b.new_context(viewport={'width':1280,'height':800}, accept_downloads=True)
        pg = await ctx.new_page(); errs=[]
        pg.on('pageerror', lambda e: errs.append(str(e)))
        await pg.goto(PAGE); await pg.wait_for_timeout(300)
        # 1) start without sensor → message
        await pg.click('#btnStart'); print('no-sensor msg:', await pg.inner_text('#startMsg'))
        await pg.click('#btnSim')
        # 2) early end (<300 m)
        await pg.click('[data-mode="free"]'); await pg.click('#btnStart'); await pg.evaluate('Sensors.simAuto=true'); await pg.wait_for_timeout(2500)
        await pg.click('#btnMenu'); await pg.click('#btnEnd'); await pg.wait_for_timeout(300)
        print('early end:', (await pg.inner_text('#sumBody'))[:60].replace('\n',' | '), '| rides', await pg.evaluate('Store.d.totals.rides'))
        await pg.click('[data-act="home"]')
        # 3) FTP test workout full
        await pg.click('[data-mode="workout"]'); await pg.evaluate("UI.allWo = UI.allRt = true; UI.renderHome()"); await pg.click('[data-wo="ftp"]'); await pg.click('[data-route="river"]'); await pg.click('#btnStart')
        await pg.evaluate('Sensors.simAuto=true; Game.timeScale=80')
        for _ in range(900):
            if await pg.evaluate('!!(Game.ride.done)'): break
            await pg.wait_for_timeout(100)
        await pg.wait_for_timeout(4900)
        await pg.screenshot(path=str(SHOTS/'ftp-sum.jpg'),type='jpeg',quality=72,full_page=True)
        print('ftp:', await pg.evaluate('JSON.stringify({newFtp:UI.lastRes.newFtp,score:UI.lastRes.woScore,t:UI.lastRes.time,xp:UI.lastRes.xp,mission:UI.lastRes.mission||null,ach:UI.lastRes.newAch.map(a=>a.id)})'))
        await pg.click('[data-act="ftp"]'); print('ftp set:', await pg.evaluate('Store.d.settings.ftp'))
        # 4) TCX export
        await pg.evaluate('UI.lastRes.sim=false')
        async with pg.expect_download() as dl: await pg.evaluate('UI.exportTcx()')
        d = await dl.value; path=str(SHOTS)+'/'+d.suggested_filename; await d.save_as(path)
        doc = xml.dom.minidom.parse(path); tps = doc.getElementsByTagName('Trackpoint')
        print('tcx:', d.suggested_filename, 'trackpoints', len(tps), 'first', tps[0].toxml()[:230])
        # 5) reload persistence
        await pg.reload(); await pg.wait_for_timeout(400)
        print('after reload:', await pg.evaluate('JSON.stringify({rides:Store.d.totals.rides,xp:Store.d.xp,ftp:Store.d.settings.ftp,hist:Store.d.history.length,streak:Store.d.streak})'), '| history row:', (await pg.inner_text('#history'))[:80].replace('\n',' '))
        # 6) resize during ride
        await pg.click('#btnSim'); await pg.click('[data-mode="race"]'); await pg.click('[data-route="hills"]'); await pg.click('#btnStart'); await pg.evaluate('Sensors.simAuto=true; Game.timeScale=30'); await pg.wait_for_timeout(1500)
        await pg.set_viewport_size({'width':900,'height':500}); await pg.evaluate('Game.timeScale=1'); await pg.wait_for_timeout(900)
        await pg.screenshot(path=str(SHOTS/'resize.jpg'),type='jpeg',quality=72)
        print('errors:', errs[:6]); await b.close()
asyncio.run(main())
