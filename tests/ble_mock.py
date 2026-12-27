# 가짜 블루투스 파워미터로 02-sensors.js 의 연결·해석 로직을 검사한다.
# 실제 기기 검증이 아니다: navigator.bluetooth 를 가짜로 바꿔 끼우고, 표준(Cycling Power Measurement 0x2A63) 형식의
# 패킷을 직접 만들어 넣는다. 실제 아씨오마가 이 형식대로 보내는지는 기기를 붙여 봐야 안다.
# 사용법: python tests/ble_mock.py   (크롬 지정: 환경변수 CHROME)
import asyncio, os, pathlib, struct, sys, threading, functools, http.server
from playwright.async_api import async_playwright
ROOT = pathlib.Path(__file__).resolve().parent.parent
(ROOT / 'tests' / 'shots').mkdir(exist_ok=True)
CHROME = os.environ.get('CHROME')
LAUNCH = dict(args=['--no-sandbox'], **({'executable_path': CHROME} if CHROME else {}))

FAKE = r'''
(() => {
  class Ch extends EventTarget {
    constructor(uuid) { super(); this.uuid = uuid; this.value = null; this.notifying = false; }
    async startNotifications() { this.notifying = true; return this; }
    async readValue() { return new DataView(new Uint8Array([87]).buffer); }
    push(bytes) { this.value = new DataView(new Uint8Array(bytes).buffer); this.dispatchEvent(new Event('characteristicvaluechanged')); }
  }
  const S = window.__ble = { requestArgs: null, reject: null, failConnects: 0, connects: 0, power: null, dev: null };
  const dev = S.dev = new EventTarget(); dev.name = 'ASSIOMA12345U';
  dev.gatt = {
    connected: false,
    async connect() {
      if (S.failConnects > 0) { S.failConnects--; const e = new Error('GATT Server is disconnected.'); e.name = 'NetworkError'; throw e; }
      S.connects++; this.connected = true; S.power = new Ch(0x2A63); return this;
    },
    disconnect() { if (!this.connected) return; this.connected = false; dev.dispatchEvent(new Event('gattserverdisconnected')); },
    async getPrimaryService(u) {
      if (u !== 0x1818 && u !== 0x180F) { const e = new Error('No Services matching UUID'); e.name = 'NotFoundError'; throw e; }
      return { async getCharacteristic(c) { return c === 0x2A63 ? S.power : new Ch(c); } };
    }
  };
  S.drop = () => { dev.gatt.connected = false; dev.dispatchEvent(new Event('gattserverdisconnected')); };
  Object.defineProperty(navigator, 'bluetooth', { configurable: true, value: {
    async getAvailability() { return true; },
    async requestDevice(o) { S.requestArgs = o; if (S.reject) { const e = new Error('mock'); e.name = S.reject; S.reject = null; throw e; } return dev; }
  } });
})();
'''

def pkt(power, flags=0x20, revs=None, t1024=None):
    """Cycling Power Measurement: flags(u16) power(s16) [balance u8] [torque u16] [wheel u32+u16] [crank u16+u16]"""
    b = struct.pack('<Hh', flags, power)
    if flags & 0x01: b += bytes([100])
    if flags & 0x04: b += struct.pack('<H', 1234)
    if flags & 0x10: b += struct.pack('<IH', 99999, 4321)
    if flags & 0x20: b += struct.pack('<HH', revs & 0xFFFF, t1024 & 0xFFFF)
    return list(b)

fails = []
def check(name, ok, detail=''):
    print(('PASS  ' if ok else 'FAIL  ') + name + (('   → ' + str(detail)) if detail != '' else ''))
    if not ok: fails.append(name)

async def main():
    handler = functools.partial(http.server.SimpleHTTPRequestHandler, directory=str(ROOT))
    handler.log_message = lambda *a, **k: None
    srv = http.server.ThreadingHTTPServer(('127.0.0.1', 0), handler)
    threading.Thread(target=srv.serve_forever, daemon=True).start()
    url = f'http://127.0.0.1:{srv.server_address[1]}/index.html'
    async with async_playwright() as p:
        b = await p.chromium.launch(**LAUNCH)
        errs = []
        # --- 0) 파일을 바로 열었을 때(file://): 블루투스 불가 안내 ---
        pg = await b.new_page(viewport={'width': 1280, 'height': 800})
        await pg.goto((ROOT / 'index.html').as_uri()); await pg.wait_for_timeout(300)
        # 참고용(기기마다 다름): PC 크롬은 file:// 도 보안 컨텍스트로 쳐서, 블루투스 어댑터가 없으면 "꺼져 있어요"가 나온다.
        print('INFO  file:// 로 열었을 때: secure=' + str(await pg.evaluate('isSecureContext')) + ', 연결 버튼 ' + ('꺼짐' if await pg.is_disabled('#btnPower') else '켜짐') + ', 안내: ' + (await pg.inner_text('#envMsg') or '(없음)'))
        await pg.close()

        # --- localhost(보안 컨텍스트) + 가짜 블루투스 ---
        pg = await b.new_page(viewport={'width': 1280, 'height': 800})
        pg.on('pageerror', lambda e: errs.append(str(e)))
        pg.on('console', lambda m: errs.append('console:' + m.text) if m.type == 'error' else None)
        await pg.add_init_script(FAKE)
        await pg.goto(url); await pg.wait_for_timeout(300)
        ev = pg.evaluate
        push = lambda bytes_: ev('b => __ble.power.push(b)', bytes_)
        check('localhost 에서는 연결 버튼이 켜진다', await pg.is_enabled('#btnPower') and await pg.is_hidden('#envMsg'))

        # 1) 기기 선택 취소 / 보안 오류
        await ev("__ble.reject='NotFoundError'"); await pg.click('#btnPower'); await pg.wait_for_timeout(100)
        check('기기 선택 취소 → 오류 없이 기록만 남는다', await ev("!Sensors.pConn && !Sensors.err && Sensors.logs.some(l=>l.includes('취소'))"))
        await ev("__ble.reject='SecurityError'"); await pg.click('#btnPower'); await pg.wait_for_timeout(100)
        check('SecurityError → 안내 문구', 'https' in await pg.inner_text('#sensorState'), await pg.inner_text('#sensorState'))

        # 2) 연결
        await pg.click('#btnPower'); await pg.wait_for_timeout(200)
        args = await ev('JSON.stringify(__ble.requestArgs)')
        check('requestDevice 필터: 파워 서비스(0x1818) + 이름 ASSIOMA', '6168' in args and 'ASSIOMA' in args, args)
        st = await pg.inner_text('#sensorState')
        check('연결 상태·이름·배터리 표시', 'ASSIOMA12345U 연결됨' in st and '87%' in st, st)
        check('알림(notify) 켜짐', await ev('__ble.power.notifying'))
        await pg.wait_for_timeout(600)
        check('데이터 오기 전: "아직 데이터가 안 왔어요"', '아직 데이터가 안 왔어요' in await pg.inner_text('#sensorLive'))

        # 3) 패킷 해석
        await push(pkt(180, 0x20, 100, 10240)); await push(pkt(180, 0x20, 103, 10240 + 2048))
        r = await ev('({p:Sensors.power(),c:Sensors.cadence()})')
        check('크랭크만 있는 패킷: 180 W, 3회전/2초 = 90 rpm', r['p'] == 180 and abs(r['c'] - 90) < 0.01, r)
        check('첫 데이터가 연결 기록에 남는다', await ev("Sensors.logs.some(l=>l.includes('첫 데이터 받음') && l.includes('0x0020') && l.includes('180 W'))"), await ev('Sensors.logs.slice(-2).join(" / ")'))
        await pg.wait_for_timeout(600)
        live = await pg.inner_text('#sensorLive')
        check('홈 화면에 지금 받는 값 표시', '180' in live and '90' in live, live.replace('\n', ' | '))
        await push(pkt(250, 0x35, 105, 10240 + 2048 + 1536))
        r = await ev('({p:Sensors.power(),c:Sensors.cadence()})')
        check('밸런스·토크·바퀴·크랭크가 다 있는 패킷(17바이트): 250 W, 80 rpm', r['p'] == 250 and abs(r['c'] - 80) < 0.01, r)
        await push(pkt(200, 0x20, 65535, 65000)); await push(pkt(200, 0x20, 1, 65000 + 1536))
        r = await ev('({p:Sensors.power(),c:Sensors.cadence()})')
        check('크랭크 카운터가 65535 를 넘어 0으로 돌아가도 80 rpm', abs(r['c'] - 80) < 0.01, r)
        await push(pkt(210, 0x20, 1, 65000 + 1536))
        check('크랭크 값이 그대로인 패킷은 케이던스를 바꾸지 않는다', abs(await ev('Sensors.cadence()') - 80) < 0.01)
        await push(pkt(150, 0x00))
        check('크랭크 정보가 없는 패킷: 파워만 150 W', await ev('Sensors.power()') == 150)
        await push(pkt(-5, 0x00))
        check('음수 파워는 0 으로', await ev('Sensors.power()') == 0)
        await push([0x20, 0x00]); await push([0x20, 0x00, 100, 0, 1])
        check('잘린 패킷이 와도 오류가 없다', not errs, errs)

        # 4) 외발 ×2
        await push(pkt(120, 0x00)); await pg.click('#optDouble')
        check('외발 파워 ×2 켜면 120 → 240 W', await ev('Sensors.power()') == 240)
        await pg.wait_for_timeout(600)
        live = await pg.inner_text('#sensorLive')
        check('×2 일 때 원래 값도 같이 보여 준다', '240' in live and '120' in live, live.replace('\n', ' | '))
        await pg.click('#optDouble')

        # 5) 데이터가 끊기면 0
        await pg.wait_for_timeout(3200)
        check('3초 넘게 데이터가 없으면 파워 0', await ev('Sensors.power()') == 0)

        # 6) 실제 주행에 반영되는지 (200 W 를 4초간 4 Hz 로)
        await pg.click('[data-mode="free"]'); await pg.click('#btnStart'); await pg.wait_for_timeout(300)
        for i in range(16):
            await push(pkt(200, 0x20, 200 + i // 2, (i // 2) * 683)); await pg.wait_for_timeout(250)
        r = await ev('({p:Game.ride.power,v:Game.ride.v*3.6,c:Game.ride.cad,sim:Sensors.src})')
        check('주행 화면에 200 W 가 들어가고 속도가 붙는다', r['p'] == 200 and r['v'] > 5 and r['sim'] == 'ble', r)
        await pg.screenshot(path=str(ROOT / 'tests' / 'shots' / 'ble-mock-ride.jpg'), type='jpeg', quality=72)

        # 7) 주행 중 연결이 끊김 → 자동 재연결 (첫 시도 1번 실패 후 성공)
        await ev('__ble.failConnects=1; __ble.drop()'); await pg.wait_for_timeout(300)
        check('끊기면 "다시 연결 중" 상태', await ev('!Sensors.pConn && Sensors.retrying'))
        await pg.wait_for_timeout(2600)
        check('자동으로 다시 연결된다', await ev('Sensors.pConn && !Sensors.retrying && __ble.connects===2'), await ev('Sensors.logs.slice(-3).join(" / ")'))
        await push(pkt(222, 0x00)); await pg.wait_for_timeout(200)
        check('재연결 뒤 새 데이터가 들어온다', await ev('Game.ride.power') == 222)
        await pg.click('#btnMenu'); await pg.click('#btnEnd'); await pg.wait_for_timeout(300)
        await pg.click('[data-act="home"]'); await pg.wait_for_timeout(200)

        # 8) 직접 끊기
        await pg.click('#btnPower'); await pg.wait_for_timeout(300)
        check('연결 끊기 버튼 → 끊기고 재연결을 시도하지 않는다', await ev("!Sensors.pConn && !Sensors.retrying && Sensors.src==='none'"))
        check('끊은 뒤 지금 받는 값 표시가 사라진다', await pg.is_hidden('#sensorLive'))
        await pg.screenshot(path=str(ROOT / 'tests' / 'shots' / 'ble-mock-home.jpg'), type='jpeg', quality=72)

        check('콘솔 오류 없음', not errs, errs[:5])
        await b.close()
    srv.shutdown()
    print(f'\n{"모두 통과" if not fails else "실패 " + str(len(fails)) + "건: " + ", ".join(fails)}')
    sys.exit(1 if fails else 0)
if __name__ == '__main__': asyncio.run(main())      # 다른 검사가 FAKE·pkt 를 가져다 쓴다
