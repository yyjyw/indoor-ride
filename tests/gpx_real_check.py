# 실제 기록처럼 만든 GPX(가민 형식: 이름공간·확장·시간·여러 trkseg, 좌표 ±3 m·고도 ±2.5 m 잡음, 2분 정지)로 Gpx.parse 를 돌려 본다
import asyncio, os, sys, json, pathlib, math, random
from playwright.async_api import async_playwright
URL = (pathlib.Path(__file__).resolve().parent.parent / 'index.html').as_uri(); fails = []
def check(name, ok, detail=''):
    print(('PASS  ' if ok else 'FAIL  ') + name + ('   -> ' + str(detail) if detail != '' else ''))
    if not ok: fails.append(name)
def make(seed, km, prof, noise_e=2.5, noise_p=3.0, stop_at=0.4):
    random.seed(seed); lat, lon, head = 37.55, 126.98, 0.3; pts = []; s = 0.0; true_gain = 0; pe = prof(0)
    n = int(km * 1000 / 7.5)
    for i in range(n):
        s = i * 7.5; head += 0.012 * math.sin(s / 400) + 0.02 * math.sin(s / 90)
        lat += 7.5 * math.cos(head) / 111320; lon += 7.5 * math.sin(head) / (111320 * math.cos(math.radians(lat)))
        e = prof(s); true_gain += max(0, e - pe); pe = e
        reps = 120 if abs(s - km * 1000 * stop_at) < 4 else 1      # 신호 대기 2분: 제자리에서 좌표만 떨린다
        for r in range(reps):
            pts.append((lat + random.gauss(0, noise_p) / 111320, lon + random.gauss(0, noise_p) / 88000, e + random.gauss(0, noise_e)))
    half = len(pts) // 2
    seg = lambda a: '<trkseg>' + ''.join(f'<trkpt lat="{p[0]:.7f}" lon="{p[1]:.7f}"><ele>{p[2]:.1f}</ele><time>2026-10-0{1 + k % 9}T01:00:00.000Z</time><extensions><ns3:TrackPointExtension><ns3:atemp>21.0</ns3:atemp><ns3:hr>141</ns3:hr><ns3:cad>85</ns3:cad></ns3:TrackPointExtension></extensions></trkpt>' for k, p in enumerate(a)) + '</trkseg>'
    x = '<?xml version="1.0" encoding="UTF-8"?><gpx creator="Garmin Connect" version="1.1" xmlns="http://www.topografix.com/GPX/1/1" xmlns:ns3="http://www.garmin.com/xmlschemas/TrackPointExtension/v1" xmlns:xsi="http://www.w3.org/2001/XMLSchema-instance"><metadata><time>2026-10-01T01:00:00.000Z</time></metadata><trk><name>주말 라이딩</name><type>road_biking</type>' + seg(pts[:half]) + seg(pts[half:]) + '</trk></gpx>'
    return x, true_gain, len(pts)
CASES = [
    ('평지 순환 20 km (실제 오르막 약 0)', 20, lambda s: 30 + 3 * math.sin(s / 20000 * 2 * math.pi)),
    ('고개 하나 12 km (5 km 6% 오르막)', 12, lambda s: 100 + (min(max(s - 1000, 0), 5000) * 0.06) - (min(max(s - 6000, 0), 5000) * 0.06)),
    ('구릉 30 km', 30, lambda s: 80 + 40 * math.sin(s / 1500) + 25 * math.sin(s / 520)),
]
async def main():
    async with async_playwright() as p:
        b = await p.chromium.launch(executable_path=os.environ['CHROME'], headless=True, args=['--no-sandbox', '--allow-file-access-from-files'])
        pg = await b.new_page(); errs = []; pg.on('pageerror', lambda e: errs.append(str(e))); await pg.goto(URL)
        for name, km, prof in CASES:
            x, tg, n = make(7, km, prof)
            r = await pg.evaluate("""x => { const t0 = performance.now(), o = Gpx.parse(x, 'a.gpx'); if (o.err) return { err: o.err }; const d = o.def, S = d.sections; let len = 0, gain = 0, mx = 0, flips = 0, pg = 0;
              for (const s of S) { len += s[0]; if (s[1] > 0) gain += s[1] / 100 * s[0]; mx = Math.max(mx, Math.abs(s[1])); if (pg * s[1] < 0) flips++; if (s[1]) pg = s[1]; }
              const rt = buildRoute(d); return { ms: Math.round(performance.now() - t0), name: d.name, n: S.length, km: +(len / 1000).toFixed(2), gain: Math.round(gain), maxGrade: mx, flips, tag: d.tag, theme: d.theme, timed: d.timed.map(t => t.type + ' ' + t.start + '+' + t.len), note: o.note, routeLen: rt.len, maxCurve: Math.max(...S.map(s => Math.abs(s[2] || 0))) }; }""", x)
            print(f'{name} | 점 {n}개, 실제 오르막 {round(tg)} m →', json.dumps(r, ensure_ascii=False))
            base = r['km'] - (0.77 if '돌아오는' in r.get('note', '') else 0)
            check(name + ': 거리가 실제와 3% 안', 'err' not in r and abs(base - km) / km < 0.03, r.get('km'))
            check(name + ': 오르막이 실제와 가까움 (차이 25 m 또는 8% 안)', abs(r['gain'] - tg) <= max(25, tg * 0.08), [r['gain'], round(tg)])
            check(name + ': 이름·구간·굽이', r['name'] == '주말 라이딩' and len(r['timed']) == 1 and r['n'] <= 300 and r['maxCurve'] <= 4.5, [r['name'], r['timed'], r['n']])
        check('오류 없음', not errs, errs[:3]); await b.close()
    print('\n' + ('모두 통과' if not fails else '실패 ' + str(len(fails)) + '건')); sys.exit(1 if fails else 0)
asyncio.run(main())
