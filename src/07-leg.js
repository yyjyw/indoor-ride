/* ===== 왼발 비율 재기 (Leg) =====
   한쪽 페달만 재는 파워미터는 그 발의 힘만 안다. 두 발의 힘이 같으면 ×2 가 전체 파워지만, 다르면 그 차이만큼 틀린다.
   뒷바퀴를 고정하는 로라에서는 기어와 회전수가 같으면 바퀴 속도가 같고, 바퀴 속도가 같으면 드는 전체 파워가 같다. 그래서
     ① 두 발로 → ② 같은 기어·같은 회전수로 왼발만(이때는 왼발 파워가 곧 전체 파워) → ③ 다시 두 발로(그사이 로라 저항이 달라졌는지 확인)
     왼발 비율 = (두 발로 탈 때 왼발 값) ÷ (왼발만으로 탈 때 값). 파워미터가 두 배로 보내든 아니든 같은 값이 나온다.
   회전수가 조금 어긋난 만큼은 파워 ∝ 회전수^1.7 로 고친다(로라마다 1~3 으로 달라서, 많이 어긋나면 그만큼 오차로 친다). */
const Leg = {
  STEPS: [
    { name: '두 발로', lead: 0, need: 25, tx: '두 발로 편하게 돌려 주세요. 지금부터 끝날 때까지 기어를 바꾸지 마세요.', say: '두 발로, 1분에 60회전으로 일정하게 돌려 주세요. 기어는 바꾸지 마세요' },
    { name: '왼발로만', lead: 15, need: 20, tx: '오른발을 페달에서 빼서 움직이지 않는 곳에 올려 두고, 왼발로만 같은 빠르기로 돌려 주세요.', say: '이제 왼발로만. 오른발은 페달에서 빼 주세요. 기어와 빠르기는 그대로' },
    { name: '다시 두 발로', lead: 12, need: 15, tx: '오른발을 다시 끼우고 두 발로, 같은 빠르기로 돌려 주세요.', say: '좋아요. 오른발을 다시 끼우고 두 발로, 같은 빠르기로' }
  ],
  N: 1.7,      // 파워가 회전수의 몇 제곱에 비례하는지 (고정 로라의 중간쯤)
  s: null, tm: 0,

  open() {
    if (!(Sensors.src === 'ble' && Sensors.pConn)) return false;
    this.s = { i: -1 }; $('leg').classList.remove('hidden');
    $('leg').innerHTML = '<div class="leg-box"><h2>왼발 비율 재기</h2><p>두 발의 힘이 다르면 왼발 값에 2를 곱해도 전체 파워가 맞지 않아요. 2분쯤이면 내 비율을 잴 수 있어요.</p>'
      + '<ol>' + (Sensors.zeroAgo() === '오늘' ? '' : '<li>영점이 조금만 틀어져도 비율이 달라져요. 이 창을 닫고 센서 칸의 <b>영점 조정</b>부터 하는 게 좋아요.</li>') + '<li>10분쯤 몸을 푼 다음에 재요. 로라가 데워져야 저항이 일정해요.</li><li>힘이 살짝 드는 가벼운 기어에 놓고, 끝날 때까지 <b>기어를 바꾸지 마세요</b>.</li><li>두 발 25초 → 왼발만 20초 → 두 발 15초. 화면에 나오는 회전수만 지키면 돼요.</li></ol>'
      + '<p class="leg-warn">⚠️ <b>뒷바퀴를 고정하는 로라에서만</b> 재세요. 통 위에서 균형을 잡는 평로라에서 한 발로 타면 넘어져요. 무릎이나 다리가 아프면 바로 멈추세요. 이럴 때는 재지 말고, 아는 비율을 숫자로 넣어 주세요.</p>'
      + '<div class="row end"><button class="btn ghost" data-leg="close">닫기</button><button class="btn" data-leg="go">고정 로라예요. 시작</button></div></div>';
    return true;
  },
  close() { clearInterval(this.tm); this.tm = 0; this.s = null; $('leg').classList.add('hidden'); Voice.stop(); UI.keepAwake(false); UI.renderHome(); },
  begin() {
    this.s = { i: 0, tg: 60, band: 6, lead: 0, ok: 0, out: 0, el: 0, w: 0, wp: 0, wc: 0, res: [], last: Date.now(), said: 0 }; UI.keepAwake(true); this.view(); Voice.say(this.STEPS[0].say, 2);
    clearInterval(this.tm); this.tm = setInterval(() => this.tick(), 250);
  },
  step(i) {
    const s = this.s, st = this.STEPS[i]; Object.assign(s, { i, lead: st.lead, ok: 0, out: 0, el: 0, w: 0, wp: 0, wc: 0, said: Date.now() });
    if (i === 1) { s.tg = Math.round(s.res[0].c); s.band = 4; }      // 이제부터는 방금 돌린 빠르기에 맞춘다
    Sound.good(); Voice.say(st.say, 2); this.view();
  },
  view() {
    const s = this.s, st = this.STEPS[s.i];
    $('leg').innerHTML = '<div class="leg-box run"><div class="leg-dots">' + this.STEPS.map((x, i) => '<i class="' + (i < s.i ? 'done' : i === s.i ? 'on' : '') + '"></i>').join('') + '</div><h2>' + st.name + '</h2><p>' + st.tx + '</p>'
      + '<div class="leg-num"><b id="legCad">–</b><small>rpm</small><span>목표 <b>' + s.tg + '</b></span></div><div id="legHint" class="leg-hint"></div><div class="bar"><i id="legBar"></i></div><small id="legSub" class="leg-sub"></small>'
      + '<div class="row end"><button class="btn ghost danger" data-leg="close">그만두기</button><button id="legReady" class="btn ghost" data-leg="ready">준비됐어요</button></div></div>';
    this.show();
  },
  show() {
    const s = this.s, st = this.STEPS[s.i], c = Sensors.cadence(), d = c - s.tg, el = $('legHint'), dead = !Sensors.pConn || Date.now() - Sensors.tData > 3000;
    $('legCad').textContent = c > 0 ? Math.round(c) : '–'; $('legReady').classList.toggle('hidden', !(s.lead > 0));
    const [cls, tx] = dead ? ['bad', Sensors.pConn ? '값이 안 들어와요. 페달을 돌려 주세요' : '파워미터 연결이 끊겼어요. 다시 잇는 중…'] : s.lead > 0 ? ['', '준비하세요 — ' + Math.ceil(s.lead) + '초 뒤부터 재요'] : c <= 0 ? ['bad', '페달을 돌려 주세요'] : d < -s.band ? ['bad', '▲ 조금 빠르게'] : d > s.band ? ['bad', '▼ 조금 느리게'] : ['ok', s.el > 0 ? '좋아요, 그대로!' : '좋아요, 이대로 조금만 더…'];
    el.className = 'leg-hint ' + cls; el.textContent = tx; $('legBar').style.width = Math.min(100, s.el / st.need * 100) + '%';
    $('legSub').textContent = '왼발 파워 ' + Math.round(Sensors.raw * (Store.d.settings.double ? 1 : 0.5)) + ' W · 남은 시간 ' + Math.max(0, Math.ceil(st.need - s.el)) + '초';
  },
  // 0.25초마다: 회전수가 목표 안에서 3초 넘게 고르게 이어질 때만 더한다(빨라지거나 느려지는 동안의 파워는 바퀴를 돌리는 힘이 아니라 속도를 바꾸는 힘이다)
  tick() {
    const s = this.s; if (!s || s.i < 0) return; const now = Date.now(), dt = Math.min(1, (now - s.last) / 1000), st = this.STEPS[s.i], c = Sensors.cadence(); s.last = now;
    const live = Sensors.pConn && now - Sensors.tData < 3000, inb = live && c > 0 && Math.abs(c - s.tg) <= s.band;
    if (s.lead > 0) { s.lead -= dt; if (s.lead <= 0) { s.lead = 0; Sound.tick(); Voice.say('지금부터 재요', 2); s.said = now; } }
    else if (!inb) { s.ok = 0; s.out += dt; if (live && c > 0 && s.out > 4 && now - s.said > 8000) { s.said = now; Voice.say(c < s.tg ? '조금 빠르게' : '조금 느리게', 2); } }
    else { s.out = 0; s.ok += dt; if (s.ok > 3) { s.el += dt; s.w += dt; s.wp += Sensors.raw * dt; s.wc += c * dt; } }
    if (s.el >= st.need) { s.res.push({ p: s.wp / s.w, c: s.wc / s.w }); if (s.i + 1 < this.STEPS.length) this.step(s.i + 1); else this.done(); return; }
    this.show();
  },
  // 세 단계의 평균 [두 발, 왼발만, 두 발] → { pct: 왼발 비율(%), err: ±, drift: 처음과 끝의 차이(%), total: 그때의 전체 파워, bad: 믿기 어려운 까닭 }
  calc(R, double) {
    const at = (x, c) => x.p * Math.pow(c / x.c, this.N), a = at(R[0], R[1].c), b = at(R[2], R[1].c), m = (a + b) / 2, q = m / Math.max(0.1, R[1].p), drift = Math.abs(a - b) / Math.max(0.1, m);
    const off = (Math.abs(Math.log(R[1].c / R[0].c)) + Math.abs(Math.log(R[1].c / R[2].c))) / 2 * 0.8, total = R[1].p * (double ? 1 : 0.5);
    const err = Math.max(2, Math.ceil(100 * q * Math.sqrt(0.02 * 0.02 + drift * drift / 4 + off * off + Math.pow(1 / Math.max(5, m), 2))));
    const bad = R[1].p < 12 || total < 12 ? '힘이 너무 약해서 정확히 잴 수 없어요. 기어를 한두 단 무겁게 하고 다시 재 주세요.' : q > 0.97 ? '왼발만 돌릴 때와 두 발로 돌릴 때가 거의 같게 나왔어요. 오른발을 뺐는지, 기어가 바뀌지 않았는지 보고 다시 재 주세요.' : q < 0.1 ? '왼발 값이 너무 작게 나왔어요. 다시 재 주세요.' : '';
    return { pct: clamp(Math.round(q * 100), 10, 90), err, drift: Math.round(drift * 100), total: Math.round(total), bad };
  },
  done() {
    clearInterval(this.tm); this.tm = 0; const S = Store.d.settings, r = this.out = this.calc(this.s.res, S.double), chg = Math.round((50 / r.pct - 1) * 100); this.s.i = -1; Sound.good(); Voice.say(r.bad ? '잘 안 재졌어요. 다시 재 주세요' : '다 됐어요. 왼발 ' + r.pct + '퍼센트', 2); UI.keepAwake(false);
    $('leg').innerHTML = '<div class="leg-box"><h2>' + (r.bad ? '다시 재 주세요' : '왼발 ' + r.pct + '% · 오른발 ' + (100 - r.pct) + '%') + '</h2>'
      + (r.bad ? '<p>' + r.bad + '</p>' : '<p>오차는 ±' + r.err + '%p쯤이에요. 저장하면 전체 파워를 왼발 값의 ' + (100 / r.pct).toFixed(2) + '배로 계산해요' + (chg ? ' (왼발×2보다 ' + Math.abs(chg) + '% ' + (chg > 0 ? '높게' : '낮게') + ')' : '') + '.</p><p class="hint">방금 같은 빠르기일 때 이 로라에 드는 전체 파워는 약 ' + r.total + ' W예요. 세게 밟을 때는 두 발의 비율이 달라질 수 있으니, 가끔 다시 재 보세요.</p>'
        + (r.drift > 12 ? '<p class="leg-warn">처음과 끝의 값이 ' + r.drift + '% 달라요. 로라가 덜 데워졌거나 기어가 바뀌었을 수 있어요. 한 번 더 재는 게 좋아요.</p>' : ''))
      + '<div class="row end"><button class="btn ghost" data-leg="close">닫기</button><button class="btn' + (r.bad ? '' : ' ghost') + '" data-leg="go">다시 재기</button>' + (r.bad ? '' : '<button class="btn" data-leg="save">' + r.pct + '%로 저장</button>') + '</div></div>';
  },
  click(e) {
    const b = e.target.closest('[data-leg]'); if (!b) return; const a = b.dataset.leg;
    if (a === 'close') this.close(); else if (a === 'go') this.begin(); else if (a === 'ready' && this.s) { this.s.lead = 0.01; } else if (a === 'save') { UI.setMeter({ legL: this.out.pct }); First.set(3); this.close(); }
  }
};
