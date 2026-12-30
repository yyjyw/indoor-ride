"""게임 안의 길가 사물을 가까이서 찍어 본다 (약한 모델을 찾는 용도이고 검사는 아니다. 고급 3D 화면)

  python tests/look.py list [코스 ...]                 사물 종류마다 길에서 가장 가까운 거리와 개수
  python tests/look.py river:bench:0:11 crit:bus:*:20   코스:종류:모양(* 는 아무거나):몇 m 앞에서 → tests/shots/look.jpg
"""
import os, pathlib, sys
from playwright.sync_api import sync_playwright

ROOT = pathlib.Path(__file__).resolve().parent.parent; OUT = ROOT / 'tests' / 'shots'; OUT.mkdir(exist_ok=True)
ALL = 'river hills alpine crit namsan bugak jeju hangang gyeongju saemangeum dongbu jirisan'.split()


def ride(pg, rt, first):
    if not first: pg.evaluate("Game.finish(false); UI.goHome(); 0"); pg.wait_for_timeout(300)
    pg.evaluate(f"Sensors.useSim(true); Sensors.simAuto = false; R.lock3d = true; T3.liveOff = true; Object.assign(Store.d.settings, {{ sound: false, gfx: '3d', quest: false, coach: false, fs: false, mode: 'free', route: '{rt}' }}); UI.renderHome(); 0")
    pg.click('#btnStart'); pg.wait_for_function('!!Game.ride && !UI.prep && !Game.warm', timeout=60000)


def main(args):
    with sync_playwright() as p:
        b = p.chromium.launch(executable_path=os.environ.get('CHROME'), args=['--no-sandbox', '--allow-file-access-from-files', '--ignore-gpu-blocklist', '--use-angle=d3d11', '--enable-gpu'])
        pg = b.new_page(viewport={'width': 1280, 'height': 800}); err = []; pg.on('pageerror', lambda e: err.append(str(e))); pg.on('console', lambda m: err.append(m.text) if m.type == 'error' else None)
        pg.goto((ROOT / 'index.html').as_uri()); pg.wait_for_timeout(200)
        if args[0] == 'list':
            seen = {}
            for n, rt in enumerate(args[1:] or ALL):
                ride(pg, rt, n == 0)
                for k, (c, o) in pg.evaluate("(() => { const m = {}; Game.ride.rt.t3.props.forEach(l => l.forEach(p => { const e = m[p.k] || (m[p.k] = [0, 999]); e[0]++; e[1] = Math.min(e[1], +Math.abs(p.lat == null ? 99 : p.lat).toFixed(1)); })); return m; })()").items(): seen.setdefault(k, []).append((o, rt, c))
            for k in sorted(seen, key=lambda k: min(seen[k])[0]): print(f'{k:14}', '  '.join(f'{rt} {o} m({c}개)' for o, rt, c in sorted(seen[k])[:3]))
        else:
            from PIL import Image
            shots, cur = [], None
            for a in args:
                rt, kind, v, back = a.split(':')
                if rt != cur: ride(pg, rt, cur is None); cur = rt
                at = pg.evaluate(f"(() => {{ let q = null; Game.ride.rt.t3.props.forEach((l, i) => l.forEach(p => {{ const o = Math.abs(p.lat == null ? 99 : p.lat); if (p.k === '{kind}' && ('{v}' === '*' || p.v === +'{v}') && i > 30 && (!q || o < q.o)) q = {{ i, o, p }}; }})); if (!q) return null; window.__p = q.p; Game.ride.dist = q.i * 2 - {back}; Game.ride.v = 0; return [q.i * 2, q.p.v]; }})()")
                if not at: print(a, '없음'); continue
                pg.wait_for_timeout(1800); x, y = pg.evaluate("(() => { const v = new THREE.Vector3(__p.x - T3.ox, __p.y + 0.8, __p.z - T3.oz).project(T3.cam); return [(v.x + 1) * 640, (1 - v.y) * 400]; })()"); x, y = min(max(x, 160), 1120), min(max(y, 130), 670)
                f = OUT / 'look.png'; pg.screenshot(path=str(f)); shots.append(Image.open(f).convert('RGB').crop((int(x - 160), int(y - 110), int(x + 160), int(y + 110))).resize((640, 440), Image.LANCZOS)); print(a, '→', at[0], 'm 지점, 모양', at[1])
            w = min(4, len(shots)); m = Image.new('RGB', (640 * w, 440 * ((len(shots) + w - 1) // w)))
            for n, im in enumerate(shots): m.paste(im, (640 * (n % w), 440 * (n // w)))
            m.save(OUT / 'look.jpg', quality=90); print('tests/shots/look.jpg', m.size)
        print('콘솔 오류', err[:3] or '없음'); b.close()


if __name__ == '__main__':
    if len(sys.argv) < 2: print(__doc__)
    else: main(sys.argv[1:])
