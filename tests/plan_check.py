# 코스·워크아웃 수, 주간 훈련 계획(고르기 → 훈련 맞추기 → 완료 표시 → 회복 주) 검사
# 사용법: python tests/plan_check.py   (크롬 지정: 환경변수 CHROME)
import asyncio, os, sys, pathlib
from playwright.async_api import async_playwright
ROOT = pathlib.Path(__file__).resolve().parent.parent
(ROOT / 'tests' / 'shots').mkdir(exist_ok=True)
CHROME = os.environ.get('CHROME')
LAUNCH = dict(args=['--no-sandbox', '--allow-file-access-from-files'], **({'executable_path': CHROME} if CHROME else {}))
fails=[]
def check(name, ok, detail=''):
    print(('PASS  ' if ok else 'FAIL  ')+name+(('   -> '+str(detail)) if detail!='' else ''))
    if not ok: fails.append(name)
async def finish(pg, scale=80):
    await pg.evaluate(f'Sensors.simAuto=true; Game.timeScale={scale}')
    for _ in range(900):
        if await pg.evaluate('!!Game.ride.done'): break
        await pg.wait_for_timeout(100)
    try: await pg.wait_for_selector('#summary:not(.hidden)', timeout=15000)      # 결과 화면은 완주 뒤 2.6초(고급 3D 는 색종이 때문에 4.2초)에 뜬다
    except Exception: pass
    await pg.wait_for_timeout(400)
async def main():
    async with async_playwright() as p:
        b=await p.chromium.launch(**LAUNCH)
        pg=await b.new_page(viewport={'width':1280,'height':800}); errs=[]
        pg.on('pageerror', lambda e: errs.append(str(e)))
        await pg.goto((ROOT/'index.html').as_uri()); await pg.wait_for_timeout(300)
        ev=pg.evaluate
        check('코스 12개, 워크아웃 33개', await ev("document.querySelectorAll('[data-route]').length")==12 and await ev('WORKOUTS.length')==33)
        check('제주 코스 12 km', await ev('ROUTES.jeju.len')==12000, await ev('ROUTES.jeju.len'))
        tot = await ev("JSON.stringify(WORKOUTS.map(w=>[w.id, w.steps.reduce((a,s)=>a+s[0],0)/60, w.desc]))")
        print('INFO  workouts(min):', tot)
        check('계획 없음일 때 목록 비어 있음', await ev("document.getElementById('planList').children.length")==0)
        await pg.click('[data-plan="climb"]'); await pg.click('[data-days="4"]')
        check('오르막 계획 주 4회 → 훈련 4개', await ev("document.getElementById('planList').children.length")==4, await pg.inner_text('#planList'))
        await pg.screenshot(path=str(ROOT/'tests'/'shots'/'plan-home.jpg'),type='jpeg',quality=72,full_page=True)
        # 첫 훈련(무거운 기어 워크아웃)을 눌러 그대로 시작
        await pg.click('[data-pi="0"]'); await pg.wait_for_timeout(200)
        check('훈련을 누르면 모드·워크아웃이 맞춰짐', await ev("Store.d.settings.mode==='workout' && Store.d.settings.workout==='torq'"), await pg.inner_text('#btnStart'))
        await pg.click('#btnSim'); await pg.click('#btnStart'); await pg.wait_for_function('!!Game.ride && !Game.ride.done && !UI.prep'); await finish(pg)
        st=await ev("JSON.stringify({done:planStatus(Store.d).done, score:UI.lastRes.woScore, t:Math.round(UI.lastRes.time), woId:UI.lastRes.woId})")
        check('무거운 기어 워크아웃 완료 → 계획 1/4', '"done":1' in st, st)
        check('결과 화면에 계획 진행 표시', '1 / 4 완료' in await pg.inner_text('#sumBody'))
        await pg.screenshot(path=str(ROOT/'tests'/'shots'/'plan-sum.jpg'),type='jpeg',quality=72,full_page=True)
        await pg.click('[data-act="home"]')
        # 둘째 훈련: 남산 자유 라이드 25분 이상
        await pg.click('[data-pi="1"]'); await pg.wait_for_timeout(200)
        check('둘째 훈련 → 자유 라이드·남산', await ev("Store.d.settings.mode==='free' && Store.d.settings.route==='namsan'"))
        await pg.click('#btnStart'); await pg.wait_for_function('!!Game.ride && !Game.ride.done && !UI.prep'); await ev('Sensors.simAuto=true; Game.timeScale=80')
        for _ in range(600):
            if await ev('Game.ride.t')>=1560: break
            await pg.wait_for_timeout(100)
        await ev('Game.timeScale=1'); await pg.click('#btnMenu'); await pg.click('#btnEnd'); await pg.wait_for_timeout(400)
        check('남산 26분 자유 라이드 → 계획 2/4', await ev('planStatus(Store.d).done')==2, await ev('Math.round(UI.lastRes.time)'))
        await pg.click('[data-act="home"]')
        # 스프린트 워크아웃
        await pg.click('[data-mode="workout"]'); await pg.evaluate("UI.allWo = UI.allRt = true; UI.renderHome()"); await pg.click('[data-wo="spr"]'); await pg.click('#btnStart'); await pg.wait_for_function('!!Game.ride && !Game.ride.done && !UI.prep'); await finish(pg)
        check('스프린트 워크아웃 완주', await ev("UI.lastRes.completed && UI.lastRes.woId==='spr'"), await ev('JSON.stringify({score:UI.lastRes.woScore,max:UI.lastRes.maxP,best5:UI.lastRes.best[5]})'))
        check('관계없는 워크아웃은 계획에 안 들어감', await ev('planStatus(Store.d).done')==2)
        await pg.click('[data-act="home"]')
        # 새로고침 후 유지, 회복 주
        await pg.reload(); await pg.wait_for_timeout(300)
        check('새로고침 후 계획 유지', '2 / 4 완료' in await pg.inner_text('#planTxt'), await pg.inner_text('#planTxt'))
        await ev('Store.d.settings.planStart = weekStart() - 3*7*864e5; UI.renderHome()')
        check('4주째는 회복 주', '회복 주' in await pg.inner_text('#planTxt') and await ev("planStatus(Store.d).items.length")==3, await pg.inner_text('#planTxt'))
        await pg.click('[data-plan=""]')
        check('없음을 고르면 계획 꺼짐', await ev("planStatus(Store.d)===null"))
        check('오류 없음', not errs, errs[:3])
        await b.close()
    print('\n'+('모두 통과' if not fails else '실패 %d건: %s' % (len(fails), ', '.join(fails))))
    sys.exit(1 if fails else 0)
asyncio.run(main())
