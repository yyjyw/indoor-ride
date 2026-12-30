# 가짜 블루투스 파워미터로 02-sensors.js 의 연결·해석 로직을 검사한다.
# 실제 기기 검증이 아니다: navigator.bluetooth 를 가짜로 바꿔 끼우고, 표준(Cycling Power Measurement 0x2A63) 형식의
# 패킷을 직접 만들어 넣는다. 실제 아씨오마가 이 형식대로 보내는지는 기기를 붙여 봐야 안다.
# 사용법: python tests/ble_mock.py   (크롬 지정: 환경변수 CHROME)
import asyncio, os, pathlib, struct, sys, threading, functools, http.server
from playwright.async_api import async_playwright
ROOT = pathlib.Path(__file__).resolve().parent.parent
(ROOT / 'tests' / 'shots').mkdir(exist_ok=True)
CHROME = os.environ.get('CHROME')
LAUNCH = dict(args=['--no-sandbox', '--allow-file-access-from-files'], **({'executable_path': CHROME} if CHROME else {}))

FAKE = r'''
(() => {
  class Ch extends EventTarget {
    constructor(uuid) { super(); this.uuid = uuid; this.value = null; this.notifying = false; }
    async startNotifications() { this.notifying = true; return this; }
    async readValue() { S.busy = true; await new Promise(r => setTimeout(r, S.battMs)); S.busy = false; return new DataView(new Uint8Array([87]).buffer); }
    async writeValueWithResponse(b) { S.wrote.push([this.uuid, this.notifying, S.busy, ...new Uint8Array(b.buffer)]); if (S.refuse) { const e = new Error('GATT operation not permitted.'); e.name = 'NotSupportedError'; throw e; } if (S.answer) setTimeout(() => { this.push([0x20, 0x05, 1]); this.push(S.answer); }, 250); }
    push(bytes) { this.value = new DataView(new Uint8Array(bytes).buffer); this.dispatchEvent(new Event('characteristicvaluechanged')); }
  }
  const S = window.__ble = { requestArgs: null, reject: null, failConnects: 0, connects: 0, power: null, dev: null, wrote: [], answer: [0x20, 0x0C, 1, 12, 0], refuse: false, noCtrl: false, busy: false, battMs: 0 };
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
      return { async getCharacteristic(c) { if (c === 0x2A66 && S.noCtrl) { const e = new Error('No Characteristics matching UUID'); e.name = 'NotFoundError'; throw e; } return c === 0x2A63 ? S.power : new Ch(c); } };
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
    http.server.ThreadingHTTPServer.request_queue_size = 64      # 기본 5 로는 PC 가 바쁠 때 연결이 거절된다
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

        # 5-1) 영점 조정: 표준 명령 한 바이트(0x0C)를 보내고 페달의 답을 읽는다
        zt = lambda: pg.inner_text('#zeroInfo')
        check('연결돼 있으면 영점 조정 단추가 보인다', await pg.is_visible('#btnZero') and '가만히 둔 채' in await zt() and '마지막' not in await zt(), await zt())
        await push(pkt(60, 0x20, 300, 1000)); await push(pkt(60, 0x20, 301, 2024)); await ev("Sensors.tCrank = Date.now(); document.getElementById('btnZero').click(); 0"); await pg.wait_for_timeout(80)
        check('페달이 도는 중에는 보내지 않고 멈추라고 한다', '멈춘 다음' in await zt() and await ev('__ble.wrote.length') == 0, await zt()); await pg.wait_for_timeout(2700)
        await pg.click('#btnZero'); await pg.wait_for_timeout(120); mid = await pg.inner_text('#btnZero'); dis = await pg.is_disabled('#btnZero'); await pg.wait_for_function("Sensors.zero.st === 'ok'"); w = await ev('__ble.wrote')
        check('영점 조정: 알림을 켠 제어 지점(0x2A66)에 0x0C 하나만 보낸다', w == [[0x2A66, True, False, 0x0C]], w)
        check('기다리는 동안 단추가 잠기고, 다른 명령의 답은 무시하고, 성공하면 알려 준다', '맞추는 중' in mid and dis and '맞췄어요' in await zt() and await pg.is_enabled('#btnZero'), [mid, await zt()])
        check('맞춘 날과 맞추기 전 값을 적어 둔다', await ev("Date.now() - Store.d.settings.zeroAt < 5000 && Sensors.zeroAgo() === '오늘' && Sensors.logs.some(l => l.includes('영점 조정: 성공(맞추기 전 값 12)')) && Diag.report().includes('영점 조정: 성공')"))
        check('며칠 전에 맞췄는지 센다', await ev("(() => { const S = Store.d.settings, t = S.zeroAt, a = n => { const d = new Date(); d.setDate(d.getDate() - n); d.setHours(23, 50); S.zeroAt = +d; return Sensors.zeroAgo(); }, r = [a(1), a(5)]; S.zeroAt = 'x'; r.push(Sensors.zeroAgo()); S.zeroAt = t; return r.join(); })()") == '어제,5일 전,')
        t0 = await ev('Store.d.settings.zeroAt'); await ev('__ble.answer = [0x20, 0x0C, 4]; 0'); await pg.click('#btnZero'); await pg.wait_for_function("Sensors.zero.st === 'no'")
        check('페달이 실패라고 답하면 다시 하라고 한다(성공 날짜는 그대로)', '맞추지 못했어요' in await zt() and await ev('Store.d.settings.zeroAt') == t0, await zt())
        await ev('__ble.answer = null; Sensors.ZT = 400; 0'); await pg.click('#btnZero'); await pg.wait_for_function("Sensors.zero.st === 'no' && Sensors.zero.log.includes('응답')", timeout=4000)
        check('답이 없으면 끝없이 기다리지 않는다', '답하지 않았어요' in await zt() and await pg.is_enabled('#btnZero'), await zt())
        for k, nm in (('refuse', '받아 주지 않는'), ('noCtrl', '영점 기능이 없는')):
            await ev(f'__ble.{k} = true; 0'); await pg.click('#btnZero'); await pg.wait_for_function("Sensors.zero.msg.includes('맞출 수 없어요')", timeout=4000); check(f'{nm} 파워미터면 다른 곳에서 맞추라고 한다', '가민' in await zt(), await zt()); await ev(f"__ble.{k} = false; Sensors.zero.msg = ''; 0")
        await ev("__ble.answer = [0x20, 0x0C, 1, 255, 255]; Sensors.ZT = 30000; __ble.battMs = 400; Sensors._bp = Sensors._batt(Sensors.pDev.gatt); 0"); await pg.click('#btnZero'); await pg.wait_for_function("Sensors.zero.st === 'ok'")
        check('배터리를 읽는 중이면 끝난 다음에 보낸다(요청이 겹치지 않게), 값이 없다는 답도 성공', await ev('__ble.wrote[__ble.wrote.length - 1][2] === false && Sensors.zero.log === "성공"'), await ev('Sensors.zero.log')); await ev('__ble.battMs = 0; 0')

        # 6) 실제 주행에 반영되는지 (200 W 를 4초간 4 Hz 로)
        await pg.click('[data-mode="free"]'); await pg.click('#btnStart'); await pg.wait_for_timeout(300)
        for i in range(16):
            await push(pkt(200, 0x20, 200 + i // 2, (i // 2) * 683)); await pg.wait_for_timeout(250)
        r = await ev('({p:Game.ride.power,v:Game.ride.v*3.6,c:Game.ride.cad,sim:Sensors.src})')
        check('주행 화면에 200 W 가 들어가고 속도가 붙는다', r['p'] == 200 and r['v'] > 5 and r['sim'] == 'ble', r)
        await pg.screenshot(path=str(ROOT / 'tests' / 'shots' / 'ble-mock-ride.jpg'), type='jpeg', quality=72)

        # 7) 주행 중 연결이 끊김 → 자동 재연결 (첫 시도 1번 실패 후 성공)
        await ev('__ble.answer = null; Sensors.tCrank = 0; Sensors.zeroSet(); 0'); await pg.wait_for_timeout(100); zs = await ev('Sensors.zero.st')
        await ev('__ble.failConnects=1; __ble.drop()'); await pg.wait_for_timeout(300)
        check('영점을 맞추다가 끊기면 처음 상태로 돌아간다', zs == 'run' and await ev("Sensors.zero.st === ''"), zs)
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
        await ev("__ble.reject='NotFoundError'"); await pg.click('#btnPower'); await pg.wait_for_timeout(100)
        check('직접 끊은 뒤 다시 고르려다 목록을 닫아도 「연결 실패」라고 하지 않는다', await ev("!Sensors.err && Sensors.none && !Sensors.pConn"), await ev('Sensors.err'))
        await pg.screenshot(path=str(ROOT / 'tests' / 'shots' / 'ble-mock-home.jpg'), type='jpeg', quality=72)

        # 9) 지난번에 쓴 센서를 저절로 잇기(크롬이 getDevices 를 줄 때만)
        KNOWN = '''(() => { const S = window.__ble, dev = S.dev; dev.id = 'mock-1'; S.watching = 0; dev.watchAdvertisements = async o => { S.watching++; o.signal.addEventListener('abort', () => S.watching--); };
          navigator.bluetooth.getDevices = async () => [Object.assign(new EventTarget(), { id: 'other', name: 'Tacx' }), dev]; S.adv = () => dev.dispatchEvent(new Event('advertisementreceived')); })();'''
        ctx = await b.new_context(viewport={'width': 1280, 'height': 800})
        async def page(js=''):
            q = await ctx.new_page(); q.on('pageerror', lambda e: errs.append(str(e))); await q.add_init_script(FAKE); await q.add_init_script(KNOWN + js); await q.goto(url); await q.wait_for_timeout(300); return q
        q = await page(); check('처음에는 기다리지 않는다(아직 쓴 기기가 없다)', await q.evaluate('!Sensors.wait.p && __ble.watching === 0'))
        await q.click('#btnPower'); await q.wait_for_timeout(200); check('연결하면 그 기기를 적어 둔다', await q.evaluate("Sensors.pConn && Store.d.settings.pId === 'mock-1'")); await q.close()
        q = await page(); st = await q.inner_text('#sensorState'); check('다시 열면 지난번 기기를 기다린다고 알려 준다', '기다리고 있어요' in st and 'ASSIOMA12345U' in st and await q.evaluate('__ble.watching === 1 && !__ble.requestArgs'), st)
        await q.evaluate("document.dispatchEvent(new Event('visibilitychange')); 0"); await q.wait_for_timeout(100); check('화면이 돌아오면 다시 살핀다(한 번만)', await q.evaluate('__ble.watching') == 1)
        await q.evaluate('__ble.failConnects = 1; __ble.adv(); 0'); await q.wait_for_timeout(300); check('첫 연결이 실패하면 계속 기다린다', await q.evaluate('!Sensors.pConn && !!Sensors.wait.p'))
        await q.wait_for_timeout(3000); await q.evaluate('__ble.adv(); 0'); await q.wait_for_timeout(300); st = await q.inner_text('#sensorState'); check('페달을 돌리면(신호가 오면) 고르지 않아도 연결된다', await q.evaluate('Sensors.pConn && Sensors.ready() && !Sensors.wait.p && __ble.watching === 0 && !__ble.requestArgs') and '연결됨' in st, st)
        await q.evaluate('b => __ble.power.push(b)', pkt(140, 0x00)); check('값도 들어온다', await q.evaluate('Sensors.power()') == 140)
        await q.evaluate('__ble.drop(); 0'); await q.wait_for_function('Sensors.pConn', timeout=9000); check('그 뒤 끊겨도 예전처럼 다시 잇는다', await q.evaluate('__ble.connects') == 2); await q.close()
        q = await page(); await q.click('#btnPower'); await q.wait_for_timeout(300); check('기다리는 중에 단추로 골라도 된다(기다리기는 그만둔다)', await q.evaluate('Sensors.pConn && !Sensors.wait.p && __ble.watching === 0 && __ble.connects === 1'))
        await q.click('#btnPower'); await q.wait_for_timeout(300); check('직접 끊으면 저절로 다시 잇지 않는다', await q.evaluate('!Sensors.pConn && !Sensors.wait.p && !Sensors.retrying')); await q.close()
        q = await page('delete navigator.bluetooth.getDevices;'); check('크롬이 이 기능을 안 주면 예전과 같다', await q.evaluate('!Sensors.wait.p') and '연결된 센서가 없어요' in await q.inner_text('#sensorState')); await q.close()

        # 10) 이어진 뒤 답이 없는 기기: 포기하고 끊은 뒤 다시 잇는다(제한 시간을 0.4초로 줄여 본다)
        q = await page('''(() => { const S = window.__ble, g = S.dev.gatt, f = g.getPrimaryService; S.hang = 0; g.getPrimaryService = function (u) { if (S.hang > 0) { S.hang--; return new Promise(() => { }); } return f.call(this, u); }; })();''')
        await q.evaluate('Sensors.OPS = 400; __ble.hang = 1; 0'); await q.click('#btnPower'); await q.wait_for_timeout(900)
        check('연결은 됐는데 답이 없으면 끊고 알려 준다', await q.evaluate("!Sensors.pConn && !__ble.dev.gatt.connected && Sensors.err.includes('응답이 없어요')"), await q.evaluate('Sensors.err'))
        await q.click('#btnPower'); await q.wait_for_timeout(300); check('다시 누르면 연결된다', await q.evaluate('Sensors.pConn && !Sensors.err'))
        await q.evaluate('__ble.hang = 1; __ble.drop(); 0'); await q.wait_for_timeout(200); w = await q.evaluate('Sensors.pConn')
        await q.wait_for_function('Sensors.pConn', timeout=9000); check('다시 잇는 중에 답이 없어도 멈추지 않고 또 시도한다', not w and await q.evaluate('!Sensors.retrying || Sensors.pConn'))
        # 11) 오래 멈췄다 다시 밟을 때: 크랭크 시각은 64초마다 0 으로 돌아가므로 첫 값으로는 회전수를 정하지 않는다
        for v in ((300, 1000), (301, 1683)): await q.evaluate('b => __ble.power.push(b)', pkt(100, 0x20, *v))
        c0 = await q.evaluate('Sensors.cadence()'); await q.evaluate('Sensors.prevCrank.at -= 70000; Sensors.cad = 0; 0'); await q.evaluate('b => __ble.power.push(b)', pkt(100, 0x20, 302, 2083)); c1 = await q.evaluate('Sensors.cadence()')
        await q.evaluate('b => __ble.power.push(b)', pkt(100, 0x20, 303, 2766)); c2 = await q.evaluate('Sensors.cadence()'); check('1분 넘게 쉬었다 밟아도 회전수가 튀지 않는다', abs(c0 - 90) < 0.5 and c1 == 0 and abs(c2 - 90) < 0.5, [c0, c1, c2]); await q.close()

        check('콘솔 오류 없음', not errs, errs[:5])
        await b.close()
    srv.shutdown()
    print(f'\n{"모두 통과" if not fails else "실패 " + str(len(fails)) + "건: " + ", ".join(fails)}')
    sys.exit(1 if fails else 0)
if __name__ == '__main__': asyncio.run(main())      # 다른 검사가 FAKE·pkt 를 가져다 쓴다
