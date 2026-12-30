# 주행 중 퀘스트 검사: 종류별 성공·실패 판정, 연속 보상, 계기판, 결과 화면, 설정, 고급 3D 의 퀘스트 문
#   python tests/quest_check.py [free|race|week|off ...]
import asyncio, os, sys, pathlib, json
from playwright.async_api import async_playwright
ROOT = pathlib.Path(__file__).resolve().parent.parent
SHOTS = ROOT / 'tests' / 'shots'; SHOTS.mkdir(exist_ok=True)
fails = []
def check(name, ok, info=''):
    print(('PASS ' if ok else 'FAIL ') + name + ('' if ok else '  ' + str(info)[:500]))
    if not ok: fails.append(name)

async def group(b, part):
    ctx = await b.new_context(viewport={'width': 1280, 'height': 800}); pg = await ctx.new_page(); errs = []
    pg.on('console', lambda m: errs.append(m.text[:300]) if m.type == 'error' else None); pg.on('pageerror', lambda e: errs.append('PAGEERROR ' + str(e)))
    ev = pg.evaluate
    async def home(gfx='2d'):
        await pg.goto((ROOT / 'index.html').as_uri()); await pg.evaluate('localStorage.clear()'); await pg.reload(); await pg.wait_for_timeout(400)
        await ev("window.said = []; Voice.say = (t, p) => { said.push(t); return true; }; R.lock3d = true; Store.d.settings.gfx = 'GFX'; Store.d.settings.sound = false; Store.d.settings.amb = false; Store.d.settings.ftp = 200; Store.d.settings.ftpSet = true; 0".replace('GFX', gfx))
        if await ev("Sensors.src !== 'sim'"): await pg.click('#btnSim')
    async def start(mode, route, wo=None):
        await pg.click(f'[data-mode="{mode}"]'); await pg.evaluate("UI.allWo = UI.allRt = true; UI.renderHome()")
        if wo: await pg.click(f'[data-wo="{wo}"]')
        else: await pg.click(f'[data-route="{route}"]')
        await pg.click('#btnStart'); await pg.wait_for_selector('#ride:not(.hidden)', timeout=60000)
        await ev("Sensors.simAuto = false; Sensors.simTarget = 160; Game.timeScale = 8; 0"); await pg.wait_for_function("Game.ride.started && Game.ride.t > 6", timeout=20000)
    # 퀘스트 하나를 정해서 내고 끝날 때까지 돌린다. 예고 중·진행 중의 모습과 끝난 기록을 돌려준다
    async def run(kind, watts, scale=8, pre=''):
        n0 = await ev("Game.ride.q.log.length")
        await ev(f"{pre}Quest.force = '{kind}'; Sensors.simTarget = {watts}; Game.timeScale = {scale}; Game.ride.q.next = 0; 0")
        await pg.wait_for_function("Game.ride.q.cur && Game.ride.q.cur.state === 'lead'", timeout=15000)
        try: await pg.wait_for_selector('#questPanel:not(.hidden)', timeout=3000)      # 계기판은 조금 뒤에 갱신된다
        except Exception: pass
        lead = await ev("({ k: Game.ride.q.cur.k, text: Game.ride.q.cur.text, panel: !document.getElementById('questPanel').classList.contains('hidden') })")
        await pg.wait_for_function("Game.ride.q.cur && Game.ride.q.cur.state !== 'lead'", timeout=20000)
        mid = await ev("({ z: Game.ride.q.cur.z, dist: Game.ride.dist, name: document.getElementById('qName').textContent, val: document.getElementById('qVal').textContent })")
        await pg.wait_for_function(f"Game.ride.q.log.length > {n0}", timeout=60000)
        out = await ev("({ log: Game.ride.q.log[Game.ride.q.log.length - 1], combo: Game.ride.q.combo, xp: Game.ride.q.xp, n: Game.ride.q.n, ok: Game.ride.q.ok })")
        await ev("Quest.force = ''; Game.timeScale = 8; 0"); await pg.wait_for_function("!Game.ride.q.cur", timeout=15000)
        return lead, mid, out

    if part == 'free':
        # --- 자유 라이드: 시간·파워로 판정하는 퀘스트 ---
        await home(); await start('free', 'river')
        q0 = await ev("({ cur: Game.ride.q.cur, next: Game.ride.q.next, n: Game.ride.q.n })")
        check('출발 직후에는 퀘스트가 없고 75초 뒤로 잡혀 있음', q0['cur'] is None and q0['next'] == 75 and q0['n'] == 0, q0)
        xb0 = await ev("Game.ride.xpBonus")
        lead, mid, out = await run('sprint', 330)
        check('전력 질주: 예고(계기판·음성) 뒤 15초 평균이 목표(300 W)를 넘으면 성공, +25 XP', lead['k'] == 'sprint' and '300 W' in lead['text'] and lead['panel'] and out['log']['ok'] and out['log']['xp'] == 25 and out['combo'] == 1 and any('퀘스트. 15초 전력 질주' in t for t in await ev('said')) and any('퀘스트 성공' in t for t in await ev('said')), [lead, out])
        check('성공 보상이 이번 라이드 경험치에 더해짐', await ev("Game.ride.xpBonus") - xb0 == 25)
        lead, mid, out = await run('hold', 185)
        check('템포 지키기: 170–200 W 를 지키면 성공, 2연속이라 보상 1.25배(28)', out['log']['ok'] and out['log']['xp'] == 28 and out['combo'] == 2 and '170–200 W' in lead['text'], [lead, out])
        lead, mid, out = await run('smooth', 240)
        check('고르게 밟기: 범위를 벗어나면 일찍 실패하고 연속이 끊김', (not out['log']['ok']) and out['combo'] == 0 and out['log']['xp'] == 0 and out['n'] == 3 and out['ok'] == 2, out)
        await ev("Game.ride.sc.fill(85); 0"); lead, mid, out = await run('spin', 330)      # 목표는 지금까지의 평균 회전수(85)보다 18% 높게 → 100 rpm
        check('빠른 회전: 평균 회전수 100 rpm 이상이면 성공 (연속이 끊긴 뒤라 기본 보상 18)', out['log']['ok'] and out['log']['xp'] == 18 and '100 rpm' in lead['text'], [lead, out])
        lead, mid, out = await run('spin', 150)
        check('빠른 회전: 회전수가 모자라면 실패', not out['log']['ok'], out)
        # --- 거리로 판정하는 퀘스트: 문의 자리(z)가 정해진다 ---
        lead, mid, out = await run('dash', 300)
        check('대시: 500 m 를 제한 시간 안에 가면 성공, 진행 중에는 문의 자리가 500 m 앞', out['log']['ok'] and mid['z'] is not None and abs(mid['z'] - mid['dist'] - 500) < 30 and '500 m' in lead['text'], [lead, mid, out])
        lead, mid, out = await run('dash', 110)
        check('대시: 느리면 실패', not out['log']['ok'], out)
        lead, mid, out = await run('gate', 330)
        check('스피드 게이트: 문을 목표 속도 이상으로 지나면 성공', out['log']['ok'] and '시속' in lead['text'] and abs(mid['z'] - mid['dist'] - 300) < 30, [lead, mid, out])
        lead, mid, out = await run('gate', 120)
        check('스피드 게이트: 느리게 지나면 실패', not out['log']['ok'], out)
        # 저절로 나오는지: 정해 주지 않아도 시간이 되면 하나가 나온다 (바로 앞의 두 종류는 피한다)
        await ev("Sensors.simTarget = 170; Game.ride.q.next = Game.ride.t + 2; 0"); await pg.wait_for_function("Game.ride.q.cur", timeout=20000)
        k = await ev("Game.ride.q.cur.k"); last = await ev("[Game.ride.q.last, Game.ride.q.last2]")
        check('시간이 되면 저절로 나오고, 직전 두 종류와 다름', k in ['sprint', 'hold', 'smooth', 'spin', 'dash', 'gate', 'push'] and k not in last, [k, last])
        await pg.wait_for_function("!Game.ride.q.cur", timeout=90000)
        nxt = await ev("Game.ride.q.next - Game.ride.t")
        check('끝난 뒤 다음 퀘스트는 100~185초 뒤', 95 < nxt < 186, nxt)
        # --- 결과 화면 ---
        tot = await ev("({ n: Game.ride.q.n, ok: Game.ride.q.ok, xp: Game.ride.q.xp, best: Game.ride.q.best })")
        await pg.click('#btnMenu'); await pg.click('#btnEnd'); await pg.wait_for_selector('#summary:not(.hidden)')
        txt = await pg.inner_text('#summary'); h0 = await ev("Store.d.history[0]"); S = await ev("({ q: Store.d.quest, ach: Object.keys(Store.d.ach) })")
        check('결과 화면에 퀘스트 카드(성공 수·경험치·목록)', '주행 중 퀘스트' in txt and f"{tot['ok']} / {tot['n']} 성공" in txt and '전력 질주' in txt and f"+{tot['xp']} XP" in txt, txt[:300])
        check('기록에 퀘스트 요약만 남고(목록은 빼고) 누적 수와 업적이 저장됨', h0.get('quest') == tot and 'questLog' not in h0 and S['q']['ok'] == tot['ok'] and S['q']['n'] == tot['n'] and 'q1' in S['ach'] and 'q5' in S['ach'], [h0.get('quest'), S])
        await pg.screenshot(path=str(SHOTS / 'quest-summary.jpg'), type='jpeg', quality=80, full_page=True)
        await pg.click('[data-act="home"]')

    if part == 'race':
        # --- 레이스: 추격 ---
        await home(); await start('race', 'river')
        ahead = '(() => { const r = Game.ride, b = r.bots.find(x => x.fin == null); b.pos = r.dist + 25; b.v = r.v; })(); '      # 선수들은 곁에 붙어 달리므로 한 명을 25 m 앞에 세운다
        lead, mid, out = await run('chase', 520, 4, ahead)
        check('추격: 제한 시간 안에 앞 라이더를 따라잡으면 성공', out['log']['ok'] and '따라잡기' in lead['text'] and mid['z'] is None, [lead, mid, out])
        await ev("Sensors.simTarget = 140; 0"); await pg.wait_for_timeout(1500)
        lead, mid, out = await run('chase', 60, 4, ahead)      # 앞 라이더가 느린 봇일 수도 있으니 확실히 느리게
        check('추격: 못 따라잡으면 실패', not out['log']['ok'], out)
        await pg.click('#btnMenu'); await pg.click('#btnEnd'); await pg.wait_for_selector('#summary:not(.hidden)'); await pg.click('[data-act="home"]')

        # --- 레이스: 스프린트 대결 (옆 라이더와 400 m) ---
        await home(); await start('race', 'river')
        async def beside():
            await ev("(() => { const r = Game.ride, b = r.bots.find(x => x.fin == null); b.pos = r.dist + 3; b.v = r.v; })()")
            return await ev("Quest.ctx(Game.ride).di")
        check('곁에 라이더가 있으면 대결 상대로 잡힘', await beside() >= 0)
        lead, mid, out = await run('duel', 420, 4)
        check('스프린트 대결: 먼저 문을 통과하면 성공', out['log']['ok'] and '대결' in lead['text'] and mid['z'] is not None, [lead, mid, out])
        check('대결이 끝나면 상대가 제 속도로 돌아감', await ev("Game.ride.bots.every(b => !b.duel)"))
        await beside(); lead, mid, out = await run('duel', 150, 4)
        check('스프린트 대결: 상대가 먼저 통과하면 실패', not out['log']['ok'], out)
        await pg.click('#btnMenu'); await pg.click('#btnEnd'); await pg.wait_for_selector('#summary:not(.hidden)'); await pg.click('[data-act="home"]')

    if part == 'week':
        # --- 이번 주 챌린지 ---
        await home()
        st = await ev("chalStatus(Store.d)")
        check('이번 주 챌린지 세 개가 홈 화면에 뜸', len(st['list']) == 3 and len(set(x['c']['id'] for x in st['list'])) == 3 and await ev("document.querySelectorAll('#chalBox .chal-row').length") == 3, st)
        check('같은 주에는 같은 챌린지', json.dumps(await ev("chalStatus(Store.d).list.map(x => x.c.id)")) == json.dumps([x['c']['id'] for x in st['list']]))
        # 이번 주 기록을 넣어 하나를 거의 채워 두고, 짧게 타서 채운다
        c0 = st['list'][0]['c']
        await ev("""(() => { const now = Date.now(), mk = o => Object.assign({ date: Math.max(weekStart() + 1000, now - 3600e3), day: dayStr(), route: 'river', routeName: '강변', laps: 1, mode: 'free', dist: 1000, time: 300, climb: 0, kj: 10, avgP: 150, completed: false }, o);
          const big = mk({ dist: 59.9e3, climb: 399, time: 119.5 * 60, kj: 1199, newPr: 1, quest: { n: 9, ok: 9, xp: 0, best: 1 } });
          Store.d.history.unshift(big, mk({}), mk({ mode: 'workout', completed: true, woId: 'rec', newPr: 1 })); Store.save(); UI.renderHome(); })()""")
        st2 = await ev("chalStatus(Store.d)")
        check('이번 주 기록이 챌린지 진행에 더해짐', all(x['v'] > 0 for x in st2['list']), st2)
        xp0 = await ev("Store.d.xp || 0")
        await start('free', 'river'); await ev("Sensors.simTarget = 260; Game.timeScale = 30; 0"); await pg.wait_for_function("Game.ride.dist > 1500 && Game.ride.t > 120", timeout=60000)
        await pg.click('#btnMenu'); await pg.click('#btnEnd'); await pg.wait_for_selector('#summary:not(.hidden)')
        res = await ev("({ chal: Game.ride.res && Game.ride.res.chal, paid: Store.d.chal, txt: document.getElementById('summary').innerText.includes('이번 주 챌린지 완료') })")
        st3 = await ev("chalStatus(Store.d)")
        done = [x for x in st3['list'] if x['done']]
        check('챌린지를 채우면 결과 화면에 뜨고 보상이 한 번만 붙음', len(done) >= 1 and res['txt'] and all(x['paid'] for x in done), [res, st3])
        await pg.click('[data-act="home"]')
        check('홈 화면에 완료 표시', await ev("document.querySelectorAll('#chalBox .chal-row.done').length") == len(done))

        # --- 오르막 공략 (고갯길) ---
        await home(); await start('free', 'alpine')
        cl = await ev("climbsOf(Game.ride.rt)[0]")
        await ev(f"Game.ride.dist = {cl['s'] + 600}; Game.ride.v = 4; 0"); await pg.wait_for_timeout(300)
        c = await ev("Quest.ctx(Game.ride)")
        check('오르막 중에는 오르막 공략을 낼 수 있음', c['g'] >= 0.03 and c['climbLeft'] > 380 and await ev("Quest.KINDS.push.can(Game.ride, Quest.ctx(Game.ride))"), c)
        lead, mid, out = await run('push', 230)
        check('오르막 공략: 300 m 평균이 FTP 이상이면 성공', out['log']['ok'] and '200 W' in lead['text'], [lead, out])
        lead, mid, out = await run('push', 150)
        check('오르막 공략: 평균이 모자라면 실패', not out['log']['ok'], out)
        await pg.click('#btnMenu'); await pg.click('#btnEnd'); await pg.wait_for_selector('#summary:not(.hidden)'); await pg.click('[data-act="home"]')

    if part == 'off':
        # --- 나오지 않는 때: 설정을 껐을 때, 워크아웃 ---
        await home(); await ev("document.getElementById('optQuest').click()"); check('설정에서 끌 수 있음', await ev("Store.d.settings.quest") is False)
        await start('free', 'river'); await ev("Game.ride.q.next = 0; Sensors.simTarget = 170; Game.timeScale = 20; 0"); await pg.wait_for_timeout(2500)
        check('껐으면 나오지 않음', await ev("Game.ride.q.cur") is None and await ev("Game.ride.q.n") == 0)
        await pg.click('#btnMenu'); await pg.click('#btnEnd'); await pg.wait_for_selector('#summary:not(.hidden)')
        check('퀘스트가 없었으면 결과 화면에 카드가 없음', '주행 중 퀘스트' not in await pg.inner_text('#summary'))
        await pg.click('[data-act="home"]')
        await home(); await start('workout', '', 'tempo'); await ev("Game.ride.q.next = 0; Game.timeScale = 20; 0"); await pg.wait_for_timeout(2500)
        check('워크아웃 중에는 나오지 않음', await ev("Game.ride.q.cur") is None)
        await pg.click('#btnMenu'); await pg.click('#btnEnd'); await pg.wait_for_selector('#summary:not(.hidden)'); await pg.click('[data-act="home"]')

        # --- 고급 3D: 퀘스트 문 ---
        await home('3d'); await start('free', 'river')
        if await ev("R.t3"):
            await ev("Quest.force = 'dash'; Sensors.simTarget = 300; Game.timeScale = 1; Game.ride.q.next = 0; 0")
            await pg.wait_for_function("Game.ride.q.cur && Game.ride.q.cur.state === 'run'", timeout=20000); await pg.wait_for_timeout(1500)
            g = await ev("({ on: !!(T3.gateG && T3.gateG.visible), t3: R.t3 })"); await pg.screenshot(path=str(SHOTS / 'quest-gate.jpg'), type='jpeg', quality=84)
            check('고급 3D: 대시 중에 500 m 앞에 문이 서 있음', g['on'], g)
            await ev("Game.ride.dist = Game.ride.q.cur.z - 45; 0"); await pg.wait_for_timeout(900); await pg.screenshot(path=str(SHOTS / 'quest-gate-near.jpg'), type='jpeg', quality=84)
            await ev("Game.timeScale = 6; 0"); await pg.wait_for_function("!Game.ride.q.cur || Game.ride.q.cur.state === 'end'", timeout=30000); await pg.wait_for_timeout(600)
            await pg.screenshot(path=str(SHOTS / 'quest-ok.jpg'), type='jpeg', quality=84)
            check('고급 3D: 퀘스트가 끝나면 문이 사라짐', not await ev("T3.gateG.visible"))
        else: print('SKIP 고급 3D 가 켜지지 않아 문 검사를 건너뜀')

    check('콘솔 오류 없음 (' + part + ')', not errs, errs[:5]); await ctx.close()

async def main():
    parts = sys.argv[1:] or ['free', 'race', 'week', 'off']      # 묶음 네 개를 동시에 돌린다(하나만 돌리려면 이름을 적는다)
    async with async_playwright() as p:
        b = await p.chromium.launch(executable_path=os.environ.get('CHROME') or None, headless=True, args=['--no-sandbox', '--allow-file-access-from-files', '--ignore-gpu-blocklist', '--use-angle=d3d11', '--enable-gpu'])
        await asyncio.gather(*[group(b, x) for x in parts]); await b.close()
    print('\n' + ('모두 통과' if not fails else f'실패 {len(fails)}건: ' + ', '.join(fails)))
    sys.exit(1 if fails else 0)
asyncio.run(main())
