# FIT 파일 내보내기(Fit)와 심박 활용(심박 존·지구력 지표·결과 화면 「심박」 카드) 검사
# 사용법: python tests/fit_check.py   (크롬 지정: 환경변수 CHROME)
# FIT 은 이 파일 안에 직접 쓴 해석기(parse_fit)로 다시 읽는다. fitparse·fitdecode 가 설치돼 있으면 그것으로도 한 번 더 읽는다(없으면 건너뛴다).
# 심박은 가짜다(Sensors.hr 를 바꿔 끼움). 실제 심박계·실제 가민 커넥트/스트라바 올리기는 이 검사로 알 수 없다.
import asyncio, os, json, math, struct, pathlib, importlib.util
from playwright.async_api import async_playwright
ROOT = pathlib.Path(__file__).resolve().parent.parent
PAGE = (ROOT / 'index.html').as_uri()
SHOTS = ROOT / 'tests' / 'shots'; SHOTS.mkdir(exist_ok=True)
CHROME = os.environ.get('CHROME')
LAUNCH = dict(args=['--no-sandbox', '--allow-file-access-from-files'], **({'executable_path': CHROME} if CHROME else {}))
fails = []
def check(name, ok, detail=''):
    print(('PASS  ' if ok else 'FAIL  ') + name + (('   -> ' + str(detail)) if detail != '' else ''))
    if not ok: fails.append(name)

# ---------- FIT 해석기 (페이지의 코드와 따로 쓴 것) ----------
CRC_T = [0x0000, 0xCC01, 0xD801, 0x1400, 0xF001, 0x3C00, 0x2800, 0xE401, 0xA001, 0x6C00, 0x7800, 0xB401, 0x5000, 0x9C01, 0x8801, 0x4400]
def fit_crc(data):
    crc = 0
    for b in data:
        t = CRC_T[crc & 0xF]; crc = (crc >> 4) & 0x0FFF; crc = crc ^ t ^ CRC_T[b & 0xF]
        t = CRC_T[crc & 0xF]; crc = (crc >> 4) & 0x0FFF; crc = crc ^ t ^ CRC_T[(b >> 4) & 0xF]
    return crc
# 기본형 번호 → (struct 글자, 바이트 수, 「값 없음」)
BASE = {0x00: ('B', 1, 0xFF), 0x01: ('b', 1, 0x7F), 0x02: ('B', 1, 0xFF), 0x83: ('h', 2, 0x7FFF), 0x84: ('H', 2, 0xFFFF), 0x85: ('i', 4, 0x7FFFFFFF), 0x86: ('I', 4, 0xFFFFFFFF),
        0x0A: ('B', 1, 0), 0x8B: ('H', 2, 0), 0x8C: ('I', 4, 0)}
def parse_fit(b):
    """→ (머리 정보, [(메시지 번호, {필드 번호: 값 또는 None})...]). 꼴이 틀리면 AssertionError."""
    assert len(b) >= 16, '파일이 너무 짧다'
    hs = b[0]; assert hs == 14, f'머리 크기 {hs}'
    proto, prof, dsize = b[1], struct.unpack_from('<H', b, 2)[0], struct.unpack_from('<I', b, 4)[0]
    assert b[8:12] == b'.FIT', b[8:12]
    hcrc = struct.unpack_from('<H', b, 12)[0]
    assert hcrc == fit_crc(b[:12]), f'머리 CRC {hcrc:#06x} != {fit_crc(b[:12]):#06x}'
    assert len(b) == hs + dsize + 2, f'파일 크기 {len(b)} != 머리 {hs} + 데이터 {dsize} + CRC 2'
    fcrc = struct.unpack_from('<H', b, hs + dsize)[0]
    assert fcrc == fit_crc(b[:hs + dsize]), f'파일 CRC {fcrc:#06x} != {fit_crc(b[:hs + dsize]):#06x}'
    o, end, defs, out = hs, hs + dsize, {}, []
    while o < end:
        h = b[o]; o += 1
        assert not (h & 0x80), '압축 시각 머리는 쓰지 않는다'
        loc = h & 0x0F
        if h & 0x40:      # 정의 메시지
            assert not (h & 0x20), '개발자 필드는 쓰지 않는다'
            assert b[o] == 0, '예약 바이트'; arch = b[o + 1]; assert arch == 0, '리틀 엔디언이어야 한다'
            g = struct.unpack_from('<H', b, o + 2)[0]; nf = b[o + 4]; o += 5; fs = []
            for _ in range(nf):
                num, size, bt = b[o], b[o + 1], b[o + 2]; o += 3
                assert bt in BASE, f'모르는 기본형 {bt:#04x}'; assert size == BASE[bt][1], f'필드 {num} 크기 {size}'
                fs.append((num, bt))
            defs[loc] = (g, fs)
        else:
            assert loc in defs, f'정의 없이 온 데이터(번호 {loc})'
            g, fs = defs[loc]; vals = {}
            for num, bt in fs:
                ch, size, inv = BASE[bt]; v = struct.unpack_from('<' + ch, b, o)[0]; o += size
                vals[num] = None if v == inv else v
            out.append((g, vals))
    assert o == end, f'데이터 끝이 안 맞는다 {o} != {end}'
    return dict(proto=proto, profile=prof, dsize=dsize), out

FIT_EPOCH = 631065600
def check_fit(tag, raw, res, want_hr):
    """raw = FIT 바이트, res = 페이지의 결과(track 포함). 해석한 값이 원본과 같은지 본다."""
    try: head, msgs = parse_fit(raw)
    except AssertionError as e: check(f'{tag}: FIT 꼴(머리 14바이트·.FIT·CRC 둘·메시지 전부 해석)', False, e); return None
    check(f'{tag}: FIT 꼴(머리 14바이트·.FIT·CRC 둘·메시지 전부 해석)', True, f'{len(raw)}바이트, 메시지 {len(msgs)}개, 프로토콜 {head["proto"]:#04x}, 프로필 {head["profile"]}')
    check(f'{tag}: 프로토콜 2.0', head['proto'] == 0x20)
    k = res['track']; n = len(k['p']); t0 = round(k['t0'] / 1000) - FIT_EPOCH
    order = [g for g, _ in msgs]
    check(f'{tag}: 메시지 순서 file_id → event → record×{n} → event → lap → session → activity', order == [0, 21] + [20] * n + [21, 19, 18, 34], order[:3] + ['…'] + order[-5:])
    fid = msgs[0][1]; check(f'{tag}: file_id (활동 4, development 255, 만든 시각 = 시작)', fid[0] == 4 and fid[1] == 255 and fid[4] == t0, fid)
    ev = [m for g, m in msgs if g == 21]
    check(f'{tag}: 타이머 시작·끝 event', len(ev) == 2 and ev[0][0] == 0 and ev[0][1] == 0 and ev[0][253] == t0 and ev[1][0] == 0 and ev[1][1] == 4 and ev[1][253] == t0 + n, ev)
    recs = [m for g, m in msgs if g == 20]
    check(f'{tag}: record 수 = 초 수', len(recs) == n, f'{len(recs)} / {n}')
    if len(recs) != n: return msgs
    bad = {x: 0 for x in ('ts', 'p', 'c', 'h', 'd', 'e', 'v')}; first = {}
    for i, r in enumerate(recs):
        d = k['d'][i]; v = (d - k['d'][i - 1]) if i else d; v = v if 0 < v < 40 else 0
        hw = k['h'][i] if k['h'][i] > 0 else None
        tests = dict(ts=r[253] == t0 + i + 1, p=r[7] == k['p'][i], c=r[4] == k['c'][i], h=r[3] == hw, d=r[5] is not None and abs(r[5] / 100 - d) <= 0.0051,
                     e=r[2] is not None and abs(r[2] / 5 - 500 - (k['e'][i] + 100)) <= 0.11, v=r[6] is not None and abs(r[6] / 1000 - v) <= 0.0006)
        for x, ok in tests.items():
            if not ok:
                bad[x] += 1; first.setdefault(x, (i, r))
    check(f'{tag}: record 시각이 1초씩 이어진다', bad['ts'] == 0, first.get('ts', ''))
    check(f'{tag}: record 파워 = 원본', bad['p'] == 0, first.get('p', ''))
    check(f'{tag}: record 회전수 = 원본', bad['c'] == 0, first.get('c', ''))
    check(f'{tag}: record 거리 = 원본(cm 까지)', bad['d'] == 0, first.get('d', ''))
    check(f'{tag}: record 고도 = 원본 + 100 m (0.2 m 눈금)', bad['e'] == 0, first.get('e', ''))
    check(f'{tag}: record 속도 = 1초에 간 거리', bad['v'] == 0, first.get('v', ''))
    hr_valid = sum(1 for r in recs if r[3] is not None)
    if want_hr: check(f'{tag}: record 심박 = 원본', bad['h'] == 0 and hr_valid > n * 0.9, f'틀림 {bad["h"]}, 심박 있는 줄 {hr_valid}/{n}')
    else: check(f'{tag}: 심박 없는 기록 → record 심박이 전부 「값 없음」(0xFF)', hr_valid == 0 and bad['h'] == 0, f'값 있는 줄 {hr_valid}')
    # 합계: 원본 배열에서 파이썬으로 다시 센 값과 견준다
    ps = k['p']; cs = [c for c in k['c'] if c > 0]; hs = [h for h in k['h'] if h > 0]
    exp = dict(time=res['time'] if abs(res['time'] - n) <= 2 else n, dist=k['d'][-1], avgP=round(sum(ps) / n), maxP=max(ps), avgCad=round(sum(cs) / len(cs)) if cs else None, maxCad=max(cs) if cs else None,
               avgHr=round(sum(hs) / len(hs)) if hs else None, maxHr=max(hs) if hs else None, climb=round(res['climb']), kcal=res['kj'], np=res['np'] or None, ftp=res['ftp'])
    def r5(x): return None if x is None else math.floor(x + 0.5)      # JS 의 Math.round 와 같게
    exp['avgP'] = r5(sum(ps) / n); exp['avgCad'] = r5(sum(cs) / len(cs)) if cs else None; exp['avgHr'] = r5(sum(hs) / len(hs)) if hs else None; exp['climb'] = r5(res['climb'])
    def totals(m, f):      # f = 이 메시지의 필드 번호들
        got = dict(time=m[f['timer']] / 1000, el=m[f['elapsed']] / 1000, dist=m[f['dist']] / 100, avgP=m[f['avgP']], maxP=m[f['maxP']], avgCad=m[f['avgCad']], maxCad=m[f['maxCad']], avgHr=m[f['avgHr']], maxHr=m[f['maxHr']],
                   climb=m[f['climb']], kcal=m[f['kcal']], np=m[f['np']], work=m[f['work']], start=m[2], ts=m[253], sport=m[f['sport']], sub=m[f['sub']])
        ok = (abs(got['time'] - exp['time']) <= 0.001 and got['el'] == got['time'] and abs(got['dist'] - exp['dist']) <= 0.0051 and got['start'] == t0 and got['ts'] == t0 + n and got['sport'] == 2 and got['sub'] == 6
              and all(got[x] == exp[x] for x in ('avgP', 'maxP', 'avgCad', 'maxCad', 'avgHr', 'maxHr', 'climb', 'kcal', 'np')) and got['work'] == res['kj'] * 1000)
        return ok, {x: (got[x], exp.get(x)) for x in got if got[x] != exp.get(x) and x in exp}
    ses = [m for g, m in msgs if g == 18]; lap = [m for g, m in msgs if g == 19]; act = [m for g, m in msgs if g == 34]
    S = dict(timer=8, elapsed=7, dist=9, kcal=11, avgHr=16, maxHr=17, avgCad=18, maxCad=19, avgP=20, maxP=21, climb=22, np=34, work=48, sport=5, sub=6)
    L = dict(timer=8, elapsed=7, dist=9, kcal=11, avgHr=15, maxHr=16, avgCad=17, maxCad=18, avgP=19, maxP=20, climb=21, np=33, work=41, sport=25, sub=39)
    ok, diff = totals(ses[0], S); check(f'{tag}: session 합계 = 원본(시간·거리·파워·회전수·심박·상승·kcal·NP, 사이클링·실내)', len(ses) == 1 and ok, diff)
    ok, diff = totals(lap[0], L); check(f'{tag}: lap 합계 = 원본', len(lap) == 1 and ok, diff)
    s = ses[0]
    check(f'{tag}: session 결과 화면 숫자와 같다(평균 파워·평균 심박·평균 회전수)', s[20] == res['avgP'] and s[16] == (res['avgHr'] or None) and s[18] == (res['avgCad'] or None), (s[20], res['avgP'], s[16], res['avgHr'], s[18], res['avgCad']))
    check(f'{tag}: session FTP·TSS·IF·속도·랩 수', s[45] == res['ftp'] and s[35] == r5(res['tss'] * 10) and s[36] == r5(res['ifv'] * 1000) and abs(s[14] / 1000 - exp['dist'] / exp['time']) <= 0.001 and s[26] == 1 and s[25] == 0 and s[254] == 0,
          dict(ftp=s[45], tss=s[35], ifv=s[36], spd=s[14], laps=s[26]))
    if not want_hr: check(f'{tag}: 심박 없는 기록 → session·lap 평균·최고 심박이 「값 없음」', s[16] is None and s[17] is None and lap[0][15] is None and lap[0][16] is None)
    a = act[0] if act else {}
    check(f'{tag}: activity (세션 1개, 끝 시각, 타이머 시간)', len(act) == 1 and a[1] == 1 and a[2] == 0 and a[3] == 26 and a[4] == 1 and a[253] == t0 + n and abs(a[0] / 1000 - exp['time']) <= 0.001 and a[5] is not None, a)
    return msgs

def lib_check(tag, path, n):
    """fitparse·fitdecode 가 이미 설치돼 있으면 그것으로도 읽어 본다. 설치하지는 않는다."""
    done = False
    if importlib.util.find_spec('fitparse'):
        import fitparse
        try: f = fitparse.FitFile(str(path)); recs = list(f.get_messages('record')); ses = list(f.get_messages('session')); check(f'{tag}: fitparse 로 읽기', len(recs) == n and len(ses) == 1, f'record {len(recs)}')
        except Exception as e: check(f'{tag}: fitparse 로 읽기', False, e)
        done = True
    if importlib.util.find_spec('fitdecode'):
        import fitdecode
        try:
            with fitdecode.FitReader(str(path)) as fr: c = sum(1 for x in fr if isinstance(x, fitdecode.FitDataMessage) and x.name == 'record')
            check(f'{tag}: fitdecode 로 읽기', c == n, f'record {c}')
        except Exception as e: check(f'{tag}: fitdecode 로 읽기', False, e)
        done = True
    if not done: print(f'SKIP  {tag}: fitparse·fitdecode 가 설치돼 있지 않아 다른 해석기로는 읽어 보지 못했다(설치하지 않음)')

# ---------- 심박: 페이지와 따로 다시 계산 ----------
def py_zones(h, mx):
    lim = [math.ceil(mx * p / 100) for p in (60, 70, 80, 90)]; z = [0] * 5
    for v in h:
        if v > 0: z[sum(1 for L in lim if v >= L)] += 1
    return z
def py_dec(p, h):
    n = min(len(p), len(h))
    if n < 1200: return None
    mid = 300 + (n - 300) // 2
    def half(a, b):
        idx = [i for i in range(a, b) if h[i] > 0]
        return sum(p[i] for i in idx) / len(idx), sum(h[i] for i in idx) / len(idx)
    (p1, h1), (p2, h2) = half(300, mid), half(mid, n)
    return (1 - (p2 / h2) / (p1 / h1)) * 100

# 가짜 심박: 파워를 따라가고(느리게), 시간이 갈수록 조금씩 밀린다
FAKE_HR = '''window.__hr = 0; window.__hrOn = true;
Sensors.hr = () => { const r = Game.ride; if (!r || !window.__hrOn) return 0; const want = 88 + r.power * 0.30 + r.t * (window.__drift || 0); window.__hr += (want - window.__hr) * 0.02; return Math.round(clamp(window.__hr, 50, 215)); };'''
OLD_SAVE = {'v': 1, 'settings': {'weight': 79, 'bike': 9, 'ftp': 210, 'route': 'river', 'mode': 'free', 'quest': False, 'coach': False, 'gfx': '2d'}, 'xp': 900,
            'totals': {'dist': 30000, 'climb': 100, 'time': 3600, 'rides': 2, 'kj': 600},
            'history': [{'date': 1798000000000, 'day': '2026-12-20', 'route': 'river', 'routeName': '강변 순환', 'laps': 1, 'mode': 'free', 'time': 1800, 'dist': 15000, 'climb': 50, 'ftp': 210, 'avgP': 150, 'np': 155, 'maxP': 300,
                         'avgCad': 85, 'avgHr': 141, 'kj': 270, 'best': {}, 'xp': 400, 'saved': True, 'sim': False}],
            'prs': {}, 'ghosts': {}, 'ach': {}, 'best': {}, 'streak': 1, 'lastDay': '2026-12-20', 'routesDone': {}}

async def ride(pg, sec, scale=40, route='hangang'):
    """자유 라이드를 sec 초(주행 시간) 타고 메뉴에서 끝낸다 → 결과 화면"""
    await pg.evaluate(f"Store.d.settings.mode='free'; Store.d.settings.route='{route}'; Store.save(); UI.renderHome()")
    if await pg.evaluate("Sensors.src !== 'sim'"): await pg.click('#btnSim')
    await pg.click('#btnStart')
    await pg.evaluate(f'Sensors.simAuto=true; Game.timeScale={scale}; window.__hr = 0')
    for _ in range(3000):
        if await pg.evaluate(f'Game.ride.t >= {sec} || Game.ride.done'): break
        await pg.wait_for_timeout(50)
    await pg.evaluate('Game.timeScale=1')
    await pg.click('#btnMenu'); await pg.click('#btnEnd')
    await pg.wait_for_selector('#summary:not(.hidden)', timeout=15000); await pg.wait_for_timeout(300)

RES = "JSON.stringify(Object.assign({}, UI.lastRes, {table: undefined, newAch: undefined}))"
async def fit_of(pg, tag):
    """결과를 실제 센서 기록으로 바꿔 다시 그리고, FIT 버튼을 눌러 내려받은 파일의 바이트를 돌려준다"""
    await pg.evaluate('UI.lastRes.sim = false; UI.showSummary(UI.lastRes)'); await pg.wait_for_timeout(200)
    pos = await pg.evaluate("(() => { const b = document.getElementById('btnFit'), t = document.querySelector('#sumBody [data-act=\"tcx\"]'); return { fit: !!b, tcx: !!t, before: !!(b && t && b.nextElementSibling === t), n: document.querySelectorAll('#btnFit').length }; })()")
    check(f'{tag}: 실제 센서 기록 → FIT 버튼이 TCX 버튼 바로 앞에 하나', pos['fit'] and pos['tcx'] and pos['before'] and pos['n'] == 1, pos)
    async with pg.expect_download() as dl: await pg.click('#btnFit')
    d = await dl.value; path = SHOTS / d.suggested_filename; await d.save_as(str(path)); raw = path.read_bytes()
    name_ok = await pg.evaluate("(n => { const d = new Date(UI.lastRes.track.t0), p = x => String(x).padStart(2, '0'); return n === 'indoor-ride-' + d.getFullYear() + p(d.getMonth() + 1) + p(d.getDate()) + '-' + p(d.getHours()) + p(d.getMinutes()) + '.fit'; })", d.suggested_filename)
    check(f'{tag}: 파일 이름이 TCX 와 같은 규칙(.fit)', name_ok, d.suggested_filename)
    same = await pg.evaluate('Array.from(Fit.encode(UI.lastRes))') == list(raw)
    check(f'{tag}: 내려받은 파일 = Fit.encode 가 만든 바이트', same, len(raw))
    check(f'{tag}: 버튼에 저장했다고 뜬다', '저장했어요' in await pg.inner_text('#btnFit'))
    return raw, path

async def main():
    async with async_playwright() as p:
        b = await p.chromium.launch(**LAUNCH)
        ctx = await b.new_context(viewport={'width': 1280, 'height': 800}, accept_downloads=True)
        pg = await ctx.new_page(); errs = []
        pg.on('pageerror', lambda e: errs.append('pageerror: ' + str(e)))
        pg.on('console', lambda m: errs.append('console: ' + m.text) if m.type == 'error' else None)
        await pg.goto(PAGE); await pg.wait_for_timeout(300)

        # ---- 1) 예전 기록(새 필드 없음)으로 열기 ----
        await pg.evaluate("d => localStorage.setItem('indoorRide.v1', JSON.stringify(d))", OLD_SAVE)
        await pg.reload(); await pg.wait_for_timeout(400)
        st = await pg.evaluate("({ hrMax: Store.d.settings.hrMax, inp: document.getElementById('inHrMax').value, hist: Store.d.history.length, row: document.getElementById('history').innerText.length, m: Train.hrMax(Store.d) })")
        check('예전 기록으로 열기: 오류 없이 열리고 최대 심박은 0(모름), 입력칸은 비어 있다', st['hrMax'] == 0 and st['inp'] == '' and st['hist'] == 1 and st['row'] > 0 and st['m'] is None and not errs, [st, errs[:2]])

        # ---- 2) 손으로 만든 배열로 계산 검사 ----
        u = json.loads(await pg.evaluate('''JSON.stringify((() => {
          const rep = (n, v) => Array(n).fill(v), o = {};
          o.lim185 = Train.hrLim(185); o.lim186 = Train.hrLim(186); o.lim190 = Train.hrLim(190);
          o.zone = [110, 111, 129, 130, 147, 148, 166, 167, 185, 200].map(h => Train.hrZone(h, 185));
          o.zones = Train.hrZones([].concat(rep(10, 100), rep(20, 120), rep(30, 140), rep(40, 160), rep(50, 180), rep(7, 0)), 185);
          o.peak = Train.hrPeak([].concat(rep(20, 150), [230], rep(20, 150), rep(5, 170), rep(4, 180), [0, 0]));
          const p = rep(2400, 200), h = [].concat(rep(300, 120), rep(1050, 140), rep(1050, 154)); o.dec = Train.decouple(p, h);          // 파워 같고 심박 140 → 154: 1 − 140/154 = 9.1%
          o.decFlat = Train.decouple(p, rep(2400, 140));
          o.decBetter = Train.decouple([].concat(rep(1350, 200), rep(1050, 210)), rep(2400, 140));                                       // 뒤에서 파워가 5% 올랐다 → −5.0
          o.decWarm = Train.decouple([].concat(rep(300, 50), rep(2100, 200)), [].concat(rep(300, 90), rep(1050, 150), rep(1050, 159)));  // 워밍업 5분은 빼고 센다: 1 − 150/159 = 5.7%
          o.decShort = Train.decouple(rep(1199, 200), rep(1199, 140));
          o.dec20 = Train.decouple(rep(1200, 200), [].concat(rep(750, 140), rep(450, 147)));
          const iv = []; for (let i = 0; i < 2400; i++) iv.push(i % 360 < 180 ? 230 : 100); o.decIv = Train.decouple(iv, rep(2400, 150));       // 3분 세게·3분 쉬기
          o.decStep = Train.decouple([].concat(rep(1350, 150), rep(1050, 200)), rep(2400, 140));                                        // 뒤 절반이 33% 세다
          const gap = rep(2400, 140); for (let i = 400; i < 700; i++) gap[i] = 0; o.decGap = Train.decouple(p, gap);
          o.decNoHr = Train.decouple(p, rep(2400, 0));
          o.txt = [-3, 0, 4.9, 5, 10, 10.1, 25].map(x => Train.decText(x));
          const D = v => ({ settings: { hrMax: v.set }, hrPeak: v.pk });
          o.max = [Train.hrMax(D({ set: 185, pk: 170 })), Train.hrMax(D({ set: 0, pk: 172 })), Train.hrMax(D({ set: 0, pk: 0 })), Train.hrMax(D({ set: 0, pk: 0 }), { hrPk: 166 }), Train.hrMax(D({ pk: 90 })), Train.hrMax({ settings: {} }), Train.hrMax(D({ set: 0, pk: 150 }), { hrPk: 166 })];
          const r1 = {}; Train.heart(r1, rep(100, 200), rep(100, 0)); o.heartNone = Object.keys(r1);
          const r2 = {}; Train.heart(r2, p, h); o.heart = r2;
          const r3 = {}; Train.heart(r3, iv, rep(2400, 150)); o.heartIv = r3;
          return o; })())'''))
        check('심박 존 경계: 최대 185 → 111·130·148·167 부터 Z2·Z3·Z4·Z5', u['lim185'] == [111, 130, 148, 167] and u['lim186'] == [112, 131, 149, 168] and u['lim190'] == [114, 133, 152, 171], [u['lim185'], u['lim186'], u['lim190']])
        check('심박 존: 경계 앞뒤 값', u['zone'] == [0, 1, 1, 2, 2, 3, 3, 4, 4, 4], u['zone'])
        check('존별 시간: 손으로 만든 배열(심박 0 은 세지 않는다)', u['zones'] == [10, 20, 30, 40, 50], u['zones'])
        check('기록의 최고 심박: 한 번 튄 값(230)은 무시하고 5초 평균의 최고', u['peak'] == 178, u['peak'])
        check('지구력 지표: 심박 140 → 154 (파워 같음) = 9.1%', u['dec'] and u['dec'].get('pct') == 9.1, u['dec'])
        check('지구력 지표: 심박이 그대로면 0%', u['decFlat'] and u['decFlat'].get('pct') == 0, u['decFlat'])
        check('지구력 지표: 뒤 절반 파워가 5% 오르면 −5.0%', u['decBetter'] and u['decBetter'].get('pct') == -5.0, u['decBetter'])
        check('지구력 지표: 워밍업 5분은 뺀다 (150 → 159 = 5.7%)', u['decWarm'] and u['decWarm'].get('pct') == 5.7, u['decWarm'])
        check('지구력 지표: 20분 미만이면 없음, 딱 20분이면 나온다(140 → 147 = 4.8%)', u['decShort'] is None and u['dec20'] and u['dec20'].get('pct') == 4.8, [u['decShort'], u['dec20']])
        check('지구력 지표: 인터벌(파워가 크게 출렁임)은 계산하지 않는다', u['decIv'] and u['decIv'].get('why') == 'var' and 'pct' not in u['decIv'], u['decIv'])
        check('지구력 지표: 앞뒤 절반의 세기가 크게 다르면 계산하지 않는다', u['decStep'] and u['decStep'].get('why') == 'var', u['decStep'])
        check('지구력 지표: 심박이 끊긴 곳이 많으면 계산하지 않는다', u['decGap'] and u['decGap'].get('why') == 'hr' and u['decNoHr'].get('why') == 'hr', [u['decGap'], u['decNoHr']])
        check('지구력 지표 문구: 5% 아래 좋아요 / 5~10% 보통 / 그 위 심박이 밀렸어요', [('좋아요' in t, '보통' in t, '밀렸' in t) for t in u['txt']] == [(True, False, False)] * 3 + [(False, True, False)] * 2 + [(False, False, True)] * 2, u['txt'])
        mx = u['max']
        check('최대 심박: 설정값 우선, 없으면 기록의 최고 심박, 둘 다 없으면 없음', mx[0] == {'max': 185, 'set': True} and mx[1] == {'max': 172, 'set': False} and mx[2] is None and mx[3] == {'max': 166, 'set': False} and mx[4] is None and mx[5] is None and mx[6] == {'max': 166, 'set': False}, mx)
        check('심박 없는 라이드에는 결과에 아무것도 붙이지 않는다', u['heartNone'] == [], u['heartNone'])
        check('결과에 최고 심박·지구력 지표를 붙인다', u['heart'].get('maxHr') == 154 and u['heart'].get('hrPk') == 154 and u['heart'].get('dec') == 9.1 and u['heartIv'].get('decNo') == 'var' and 'dec' not in u['heartIv'], [u['heart'], u['heartIv']])

        # ---- 3) 설정 입력 ----
        async def set_hr(v):
            await pg.evaluate("document.getElementById('cardRider').open = true"); await pg.fill('#inHrMax', v); await pg.dispatch_event('#inHrMax', 'change')
            return await pg.evaluate("[Store.d.settings.hrMax, document.getElementById('inHrMax').value, JSON.parse(localStorage.getItem('indoorRide.v1')).settings.hrMax]")
        a = await set_hr('185'); b2 = await set_hr('50'); c = await set_hr('185'); d2 = await set_hr('')
        check('설정 「최대 심박」: 185 저장, 말이 안 되는 값(50)·빈칸은 0(모름)', a == [185, '185', 185] and b2 == [0, '', 0] and c == [185, '185', 185] and d2 == [0, '', 0], [a, b2, c, d2])
        await set_hr('188'); await pg.reload(); await pg.wait_for_timeout(300)
        check('설정 「최대 심박」: 새로고침 뒤에도 남는다', await pg.evaluate("document.getElementById('inHrMax').value") == '188')
        await pg.screenshot(path=str(SHOTS / 'fit-home.jpg'), type='jpeg', quality=75)
        await set_hr('')
        await pg.evaluate(FAKE_HR)

        # ---- 4) 심박 없는 라이드: 카드 없음, FIT 의 심박은 「값 없음」 ----
        await pg.evaluate('window.__hrOn = false')
        await ride(pg, 150, route='river')
        res = json.loads(await pg.evaluate(RES))
        dom = await pg.evaluate("({ card: !!document.getElementById('hrCard'), lg: !!document.getElementById('hrLegend'), fit: !!document.getElementById('btnFit'), tcx: !!document.querySelector('#sumBody [data-act=\"tcx\"]'), an: !!document.getElementById('anChart') })")
        check('심박 없는 라이드: 「심박」 카드와 그래프 설명의 심박이 없다', not dom['card'] and not dom['lg'] and dom['an'] and 'maxHr' not in res and res['avgHr'] == 0, dom)
        check('시뮬레이션 기록: FIT 버튼이 없다(TCX 와 같은 규칙)', res['sim'] and not dom['fit'] and not dom['tcx'], dom)
        check('심박 없는 라이드: 저장된 기록에 심박 필드가 없다', await pg.evaluate("!('maxHr' in Store.d.history[0]) && !('hrPk' in Store.d.history[0]) && Store.d.hrPeak === undefined"))
        raw, path = await fit_of(pg, '심박 없음')
        res = json.loads(await pg.evaluate(RES))
        check_fit('심박 없음', raw, res, False); lib_check('심박 없음', path, len(res['track']['p']))
        await pg.click('[data-act="home"]')

        # ---- 5) 심박 있는 25분 라이드(가짜 심박): 카드·존·지구력 지표·FIT ----
        await pg.evaluate('window.__hrOn = true; window.__drift = 0.008')
        await ride(pg, 1512, scale=60)
        res = json.loads(await pg.evaluate(RES)); k = res['track']; hs = [h for h in k['h'] if h > 0]
        check('심박 있는 라이드: 초마다 심박이 기록되고 평균·최고가 맞다', len(hs) >= len(k['h']) - 2 and res['avgHr'] == math.floor(sum(hs) / len(hs) + 0.5) and res.get('maxHr') == max(hs), dict(n=len(k['h']), hr=len(hs), avg=res['avgHr'], max=res.get('maxHr')))
        pk = res.get('hrPk', 0)
        check('최대 심박을 모를 때: 이번 기록의 최고 심박(5초 평균)을 기록해 두고 그것으로 존을 나눈다', await pg.evaluate('Store.d.hrPeak') == pk and abs(pk - max(hs)) <= 2 and await pg.evaluate('JSON.stringify(Train.hrMax(Store.d, UI.lastRes))') == json.dumps({'max': pk, 'set': False}, separators=(',', ':')), pk)
        async def card():
            return await pg.evaluate("(() => { const c = document.getElementById('hrCard'); if (!c) return null; const an = document.getElementById('anChart').closest('.card'); return { text: c.innerText, h2: c.querySelector('h2').innerText, after: an.nextElementSibling === c, rows: [...c.querySelectorAll('.zrow')].map(r => ({ name: r.querySelector('b').innerText, w: parseFloat(r.querySelector('.zb i').style.width), t: r.querySelector('span').innerText })), nums: [...c.querySelectorAll('.totals div')].map(d => d.innerText.replace(/\\n/g, ' ')), lg: document.querySelectorAll('#hrLegend').length, n: document.querySelectorAll('#hrCard').length }; })()")
        def fmt(s): return f'{s // 60}:{s % 60:02d}'
        def rows_ok(c, mx):
            z = py_zones(k['h'], mx); n = sum(z)
            return [r['t'] for r in c['rows']] == [f'{fmt(z[i])} · {math.floor(z[i] / n * 100 + 0.5)}%' for i in range(5)] and all(abs(c['rows'][i]['w'] - z[i] / n * 100) < 0.06 for i in range(5)), z
        c = await card()
        ok, z = rows_ok(c, pk) if c else (False, None)
        check('「심박」 카드: 「라이드 분석」 바로 아래에 하나, 평균·최고 심박, 존 5줄의 시간이 다시 센 값과 같다', bool(c) and c['after'] and c['n'] == 1 and c['lg'] == 1 and len(c['rows']) == 5 and ok and f'{res["avgHr"]} bpm' in c['nums'][0] and f'{res["maxHr"]} bpm' in c['nums'][1], c and [c['rows'], z, c['nums']])
        check('「심박」 카드: 최대 심박을 몰라 기록의 최고 심박을 썼다고 알려 준다', bool(c) and f'최대 심박 {pk} bpm 기준' in c['h2'] and '기록의 최고 심박' in c['text'], c and c['h2'])
        dec = py_dec(k['p'], k['h'])
        check('지구력 지표: 25분 라이드에서 나오고, 파이썬으로 다시 계산한 값과 같다', res.get('dec') is not None and abs(res['dec'] - dec) <= 0.051 and 0.5 < dec < 20 and bool(c) and len(c['nums']) == 3 and f'{res["dec"]:.1f}%' in c['nums'][2] and ('유산소 지구력이 좋아요' if dec < 5 else '보통이에요' if dec <= 10 else '심박이 밀렸어요') in c['text'], dict(page=res.get('dec'), py=round(dec, 2), nums=c and c['nums']))
        check('저장된 기록에 최고 심박·지구력 지표가 들어간다(초 단위 기록은 넣지 않는다)', await pg.evaluate("(() => { const h = Store.d.history[0]; return h.maxHr === UI.lastRes.maxHr && h.dec === UI.lastRes.dec && !('track' in h) && JSON.parse(localStorage.getItem('indoorRide.v1')).hrPeak === UI.lastRes.hrPk; })()"))
        # 분석 그래프에 심박 선: 그 색의 화소가 있는지
        HRPIX = "(() => { const c = document.getElementById('anChart'), d = c.getContext('2d').getImageData(0, 0, c.width, c.height).data; const [R, G, B] = hex2rgb(Train.HR_COL); let n = 0; for (let i = 0; i < d.length; i += 4) if (Math.abs(d[i] - R) < 8 && Math.abs(d[i + 1] - G) < 8 && Math.abs(d[i + 2] - B) < 8) n++; return n; })()"
        px = await pg.evaluate(HRPIX)
        check('분석 그래프에 심박 선이 그려진다(선 색 화소)', px > 300, px)
        await pg.screenshot(path=str(SHOTS / 'fit-hr-sim.jpg'), type='jpeg', quality=78, full_page=True)
        check('시뮬레이션 기록(심박 있음): FIT 버튼이 없다', not await pg.evaluate("!!document.getElementById('btnFit')"))
        # 최대 심박을 설정하면 그 값으로 존을 나눈다
        await pg.evaluate("Store.d.settings.hrMax = 190; UI.showSummary(UI.lastRes)"); await pg.wait_for_timeout(150)
        c = await card(); ok, z = rows_ok(c, 190) if c else (False, None)
        check('최대 심박 190 설정: 카드가 그 값으로 존을 다시 나눈다(범위 114–132 …)', bool(c) and c['n'] == 1 and c['lg'] == 1 and ok and '최대 심박 190 bpm 기준' in c['h2'] and '114–132' in c['rows'][1]['name'] and '171 이상' in c['rows'][4]['name'] and '기록의 최고 심박' not in c['text'], c and [c['h2'], c['rows'], z])
        await pg.evaluate("Store.d.settings.hrMax = 120; UI.showSummary(UI.lastRes)"); await pg.wait_for_timeout(150); c = await card()
        check('설정한 최대 심박보다 높은 심박이 나오면 알려 준다', bool(c) and '보다 높은 심박' in c['text'], c and c['text'][-200:])
        await pg.evaluate("Store.d.settings.hrMax = 190")
        raw, path = await fit_of(pg, '심박 있음')
        res = json.loads(await pg.evaluate(RES))
        check_fit('심박 있음', raw, res, True); lib_check('심박 있음', path, len(res['track']['p']))
        await pg.wait_for_timeout(200)
        await pg.screenshot(path=str(SHOTS / 'fit-hr-real.jpg'), type='jpeg', quality=78, full_page=True)
        await pg.locator('#hrCard').screenshot(path=str(SHOTS / 'fit-hr-card.png'))
        await pg.locator('#anChart').screenshot(path=str(SHOTS / 'fit-an-chart.png'))
        await pg.locator('#btnFit').locator('..').screenshot(path=str(SHOTS / 'fit-buttons.png'))
        # TCX 도 그대로 내려받아진다
        async with pg.expect_download() as dl: await pg.click('#sumBody [data-act="tcx"]')
        check('TCX 버튼도 그대로 동작한다', (await dl.value).suggested_filename.endswith('.tcx'))
        # 좁은 화면
        await pg.set_viewport_size({'width': 400, 'height': 860}); await pg.evaluate('UI.showSummary(UI.lastRes)'); await pg.wait_for_timeout(250)
        ov = await pg.evaluate("(() => { const c = document.getElementById('hrCard'); return { sw: document.documentElement.scrollWidth, w: innerWidth, rows: [...c.querySelectorAll('.zrow')].every(r => r.scrollWidth <= r.clientWidth + 1 && r.getBoundingClientRect().height < 30) }; })()")
        check('좁은 화면(400px): 「심박」 카드가 옆으로 넘치지 않고 존 줄이 한 줄씩이다', ov['sw'] <= ov['w'] + 1 and ov['rows'], ov)
        await pg.locator('#hrCard').screenshot(path=str(SHOTS / 'fit-hr-card-400.png'))
        await pg.locator('#btnFit').locator('..').screenshot(path=str(SHOTS / 'fit-buttons-400.png'))
        await pg.set_viewport_size({'width': 1280, 'height': 800})

        # ---- 6) 꼴이 이상한 입력 ----
        odd = json.loads(await pg.evaluate('''JSON.stringify((() => {
          const o = {}; o.none = [Fit.encode(null), Fit.encode({}), Fit.encode({ track: { p: [] } })].map(x => x === null);
          const b = Fit.encode({ date: 1798000000000, time: 3, dist: 20, ftp: 200, track: { p: [100, 1e6, -5], c: [80, 300, 0], h: [0, 500, 140], d: [5, 12, 20], e: [0, -700, 1] } });   // 넘치는 값·음수·예전 기록처럼 빠진 필드(t0·kj·np·tss)
          o.bytes = b ? Array.from(b) : null; return o; })())'''))
        try: _, m = parse_fit(bytes(odd['bytes'])); r = [x for g, x in m if g == 20]; ok = odd['none'] == [True] * 3 and len(r) == 3 and r[1][7] == 0xFFFE and r[2][7] is None and r[1][4] == 0xFE and r[1][3] == 0xFE and r[1][2] is None; det = r
        except Exception as e: ok = False; det = e
        check('FIT: 기록이 없으면 null, 넘치는 값은 잘리고 음수는 「값 없음」으로(파일 꼴은 그대로)', ok, det)

        check('콘솔 오류 없음', not errs, errs[:5])
        await b.close()
    print()
    print(('실패 %d개: ' % len(fails) + ', '.join(fails)) if fails else '모두 통과')

asyncio.run(main())
