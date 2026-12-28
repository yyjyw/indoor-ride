/* ===== 기기 배터리 (Batt) =====
   충전기를 꽂지 않고 달리는 중에 태블릿·폰의 배터리가 20% 아래로 내려가면 화면을 초당 30장으로 낮춰 오래 버티게 하고 알린다. 8% 에서 한 번 더 알린다.
   처음부터 그렇게 달리려면 설정의 「배터리 아끼기」(settings.eco). 배터리 값은 크롬만 준다(navigator.getBattery) — 없으면 아무 일도 하지 않는다. */
const Batt = {
  b: null, low: false, said: 1,
  async init() { try { this.b = await navigator.getBattery(); for (const k of ['levelchange', 'chargingchange']) this.b.addEventListener(k, () => this.check()); } catch (e) { } },
  start() { this.low = false; this.said = 1; this.check(); },      // 출발하거나 이어 탈 때
  slow() { return this.low || !!Store.d.settings.eco; },      // 초당 30장으로 그릴 때
  check() {
    const b = this.b, r = Game.ride; if (!b || !r || r.done) return;
    if (b.charging) { this.low = false; this.said = 1; return; }
    this.low = b.level <= 0.2; const at = b.level <= 0.08 ? 0.08 : this.low ? 0.2 : 1; if (at >= this.said) return; this.said = at;
    const p = Math.round(b.level * 100); Game.toast('기기 배터리 ' + p + '% · ' + (at < 0.1 ? '곧 꺼질 수 있어요. 기록은 저장되고 있어요' : '충전기를 꽂아 주세요')); Voice.say('기기 배터리가 ' + p + '퍼센트 남았어요. 충전기를 꽂아 주세요', 2);
  }
};
if (document.readyState === 'loading') document.addEventListener('DOMContentLoaded', () => Batt.init()); else Batt.init();
