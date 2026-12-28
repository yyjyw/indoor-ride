/* ============================================================
   처음 타기 안내 (First) — 실제 파워미터로 처음 탈 때 할 일을 홈 화면 맨 위에 한 단계씩 보여 준다. 지금 할 단계만 펼친다.
   연결 → 숫자 확인(다른 기기의 숫자와 견주기) → 왼발 비율(선택) → 10분 라이드 → 점검 글 복사
   settings.first: 0 = 아직, 1 = 한 번 연결함, 2 = 숫자 확인함, 3 = 비율은 쟀거나 나중에, 9 = 끝남(또는 「그만 보기」)
   실제 기록이 이미 있는데 0 이면(예전 버전부터 타던 사람) 보여 주지 않는다.
   ============================================================ */
const First = {
  STEPS: ['파워미터 연결', '숫자 확인', '왼발 비율 재기', '10분 달려 보기', '점검 글 복사'],
  key: '', msg: '',
  f() { return Store.d.settings.first | 0; },
  real() { return Store.d.history.some(h => !h.sim); },
  on() { const f = this.f(); return f < 9 && (f > 0 || !this.real()); },
  at() {
    if (this.real()) return 4; if (Sensors.src !== 'ble' || !Sensors.pConn) return 0;
    const f = this.f(); return f < 2 ? 1 : f < 3 && (Store.d.settings.legL || 50) === 50 ? 2 : 3;
  },
  set(v) { const S = Store.d.settings; if (this.on() && v > this.f()) { S.first = v; Store.save(); } this.render(); },
  // 앱 주소의 QR(29칸, 한 줄이 36진수 하나). 실제로 탈 태블릿·폰의 카메라로 찍어 열게 한다. 주소가 바뀌면 다시 만들어야 한다
  URL: 'yyjyw.github.io/indoor-ride/',
  QR: '8tk48v 4imloh 6h2ul9 6gwva5 6hakil 4j0zsx 8tz2pr 13ym8 6ls96k 3e30c1 5ep4c0 rdnbe 8awass 7tn1f5 3jr6mk 7oyv2a 7uvv2k 6j02k5 6crdbo 63ytdu 7r48on 10oin 8tjhb0 4j1bf6 6hg5pw 6gznzj 6h53pa 4ii3ga 8u0bv0',
  qr() { let d = ''; this.QR.split(' ').forEach((s, y) => { const v = parseInt(s, 36); for (let x = 0; x < 29; x++) if (v >> (28 - x) & 1) d += 'M' + x + ' ' + y + 'h1v1h-1z'; }); return '<svg class="first-qr" viewBox="-3 -3 35 35" shape-rendering="crispEdges" role="img" aria-label="앱 주소 QR 코드"><path fill="#fff" d="M-3-3h35v35h-35z"/><path fill="#000" d="' + d + '"/></svg>'; },
  // 블루투스를 못 쓰는 화면: PC 에서는 QR, 안드로이드의 다른 브라우저에서는 크롬으로 여는 단추
  other() {
    if (/Android/i.test(navigator.userAgent)) return navigator.bluetooth ? '' : '<div class="row"><a class="btn" href="intent://' + this.URL + '#Intent;scheme=https;package=com.android.chrome;end">크롬으로 열기</a></div>';
    return matchMedia('(pointer: coarse)').matches ? '' : '<div class="first-pc">' + this.qr() + '<p>실제로 탈 때는 태블릿이나 폰의 크롬으로 여세요. 카메라로 이 그림을 찍으면 주소가 열려요.<br><b>' + this.URL + '</b></p></div>';
  },
  btn(a, t, ghost, off) { return '<button type="button" class="btn' + (ghost ? ' ghost' : '') + '" data-first="' + a + '"' + (off ? ' disabled' : '') + '>' + t + '</button>'; },
  body(i) {
    const Z = Sensors.zero, dbl = !!Store.d.settings.double, row = s => '<div class="row">' + s + '</div>';
    if (i === 0) return !Sensors.bleOk ? '<p>' + esc(Sensors.bleMsg || '블루투스를 확인하는 중이에요.') + '</p>' + this.other()
      : '<p>페달을 몇 바퀴 돌려 깨운 다음 누르고, 목록에서 「ASSIOMA…」를 고르세요. 크롬이 권한을 물으면 허용해 주세요.</p>' + (Sensors.err ? '<p class="bad">' + esc(Sensors.err) + '</p>' : '')
        + (Sensors.none ? '<ul><li>목록에 안 나왔다면 페달을 천천히 계속 돌리면서 다시 눌러 보세요. 몇 분 쉬면 잠들어요.</li><li>페달 회사 앱(Favero)이 열려 있으면 완전히 닫아 주세요.</li><li>안드로이드 12부터는 크롬에 「근처 기기」 권한이 있어야 하고, 11까지는 기기의 「위치」도 켜야 목록이 나와요.</li><li>가민은 ANT+로 이어 두면 함께 쓸 수 있어요.</li></ul>' : '')
        + row(this.btn('conn', Sensors.retrying ? '다시 연결 중…' : Sensors.none || Sensors.err ? '다시 찾기' : '파워미터 연결', false, Sensors.retrying));
    if (i === 1) return '<p>먼저 영점을 맞춰요. 자전거에서 내려 페달을 가만히 둔 채 누르세요.</p>' + row(this.btn('zero', Z.st === 'run' ? '맞추는 중…' : Z.st === 'ok' ? '한 번 더' : '영점 조정', true, Z.st === 'run') + (Z.msg ? '<span class="' + (Z.st === 'ok' ? 'ok' : 'bad') + '">' + esc(Z.msg) + '</span>' : ''))
      + '<p>그다음 페달을 돌리면서 가민에 뜬 파워와 견줘 보세요. 가민도 두 배로 계산한 값을 보여 줘요.</p><div class="first-num"><span><b id="fsW">–</b> W</span><span><b id="fsC">–</b> rpm</span><small id="fsT"></small></div>'
      + row(this.btn('same', '비슷해요') + this.btn('half', dbl ? '가민의 두 배예요' : '가민의 절반이에요', true) + this.btn('same', '가민이 없어요', true));
    if (i === 2) return '<p>왼쪽 페달만 재는 파워미터라서 두 발의 힘이 다르면 전체 파워가 틀리게 나와요. 2분이면 잴 수 있어요. <b>뒷바퀴를 고정하는 로라에서만</b> 재세요. 평로라에서 한 발로 타면 넘어져요.</p>' + row(this.btn('leg', '재 보기') + this.btn('later', '나중에 할게요', true));
    if (i === 3) return '<p>강변 코스를 동행 세 명과 10분쯤 편하게 달려 보세요. 화면이 끊기지 않는지, 소리가 나는지, 속도가 내 힘을 따라오는지 보면 돼요. 그만 탈 때는 일시정지 버튼을 누르고 「라이드 끝내기」를 누르세요.</p>' + row(this.btn('ride', '강변 자유 라이드 출발'));
    return '<p>' + (this.msg || '화면 속도와 연결 상태를 글 한 덩이로 모아 두었어요. 복사해서 채팅에 붙여 넣으면 이 기기에 맞게 고칠 수 있어요.') + '</p>' + row(this.msg ? this.btn('end', '닫기') : this.btn('copy', '점검 글 복사') + this.btn('end', '안 할래요', true));
  },
  render() {
    const el = $('cardFirst'); if (!el) return; const on = this.on(); el.classList.toggle('hidden', !on); if (!on) { this.key = ''; return; }
    if (this.f() === 0 && Sensors.src === 'ble' && Sensors.pConn) { Store.d.settings.first = 1; Store.save(); }
    const i = this.at(), key = [i, Sensors.bleOk, Sensors.bleMsg, Sensors.err, Sensors.none, Sensors.retrying, Sensors.zero.st, Sensors.zero.msg, Store.d.settings.double, this.msg].join('|'); if (key === this.key) return; this.key = key;      // 바뀐 것이 없으면 다시 그리지 않는다(누르는 중인 버튼이 사라지지 않게)
    el.innerHTML = '<div class="first-top"><h2>처음 타기</h2><small>' + (i + 1) + ' / ' + this.STEPS.length + '</small><button type="button" data-first="end">그만 보기</button></div><ol>' + this.STEPS.map((t, n) => '<li class="' + (n < i ? 'done' : n === i ? 'on' : '') + '"><i>' + (n < i ? '✓' : n + 1) + '</i><div><b>' + t + '</b>' + (n === i ? this.body(i) : '') + '</div></li>').join('') + '</ol>';
    this.live();
  },
  // 0.5초마다: 숫자만 바꾼다. 가민과 견줄 값이라 왼발 비율은 빼고 「왼발 × 2」를 보여 준다
  live() {
    const w = $('fsW'); if (!w) return; const ok = Sensors.pkts > 0 && Date.now() - Sensors.tData < 3000, c = Sensors.cadence();
    w.textContent = ok ? Math.round(Sensors.raw * (Store.d.settings.double ? 2 : 1)) : '–'; $('fsC').textContent = ok && c > 0 ? Math.round(c) : '–';
    $('fsT').textContent = ok ? '' : Sensors.pkts ? '페달을 멈추면 값이 안 들어와요. 다시 돌려 보세요.' : '아직 값이 안 왔어요. 페달을 돌려 보세요.';
  },
  copy(done) { Diag.copy(ok => { this.msg = ok ? '복사했어요. 채팅에 붙여 넣어 주세요.' : '저절로 복사되지 않았어요. 홈 화면 맨 아래 「기기 점검」을 열고 글을 길게 눌러 복사해 주세요.'; if (done) done(this.msg); this.render(); }); },
  // 실제 파워미터로 처음 탄 라이드의 결과 화면에 붙는 카드
  sumHtml(res) { return !res.sim && res.saved && this.on() ? '<div class="card" id="firstSum"><h2>첫 라이드를 마쳤어요</h2><p>화면이 끊기거나 숫자가 이상했다면 점검 글을 복사해 채팅에 붙여 넣어 주세요. 화면 속도와 연결 상태가 들어 있어요.</p><button class="btn ghost" data-act="diag">점검 글 복사</button></div>' : ''; },
  click(e) {
    const b = e.target.closest('[data-first]'); if (!b) return; const a = b.dataset.first, S = Store.d.settings;
    if (a === 'conn') Sensors.connectPower();
    else if (a === 'zero') Sensors.zeroSet();
    else if (a === 'same') this.set(2);
    else if (a === 'half') UI.setMeter({ double: !S.double });
    else if (a === 'leg') Leg.open();
    else if (a === 'later') this.set(3);
    else if (a === 'ride') { this.set(3); S.mode = 'free'; S.route = 'river'; Store.save(); UI.renderHome(); UI.startRide(); }
    else if (a === 'copy') this.copy();
    else if (a === 'end') { this.msg = ''; this.set(9); }
  }
};
