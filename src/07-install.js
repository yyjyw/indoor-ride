/* ===== 앱으로 설치 버튼 =====
   크롬이 「설치할 수 있다」고 알려 주면(beforeinstallprompt) 홈 화면 맨 위에 버튼을 보여 준다. 누르면 크롬의 설치 창이 뜬다.
   이미 설치한 앱으로 열었거나 설치할 수 없는 브라우저에서는 아무것도 보이지 않는다. */
(() => {
  let ask = null, btn = null;
  const standalone = () => (window.matchMedia && (matchMedia('(display-mode: fullscreen)').matches || matchMedia('(display-mode: standalone)').matches)) || navigator.standalone === true;
  const show = () => {
    if (btn || standalone()) return;
    const top = document.querySelector('#home .top'); if (!top) return;
    btn = document.createElement('button'); btn.id = 'btnInstall'; btn.className = 'btn ghost'; btn.textContent = '📲 앱으로 설치';
    btn.style.cssText = 'min-height:40px;padding:8px 12px;font-size:14px;font-weight:700;border-color:var(--acc);color:var(--acc)';
    btn.addEventListener('click', async () => {
      if (!ask) return;
      const e = ask; ask = null;
      try { e.prompt(); const r = await e.userChoice; if (r && r.outcome === 'accepted') hide(); } catch (err) { }
    });
    top.insertBefore(btn, top.children[1] || null);
  };
  const hide = () => { if (btn) { btn.remove(); btn = null; } };
  window.addEventListener('beforeinstallprompt', e => { e.preventDefault(); ask = e; show(); });
  window.addEventListener('appinstalled', () => { ask = null; hide(); });
})();

/* ===== 앱 버전 =====
   지금 열린 버전(BUILD)을 홈 화면 맨 아래에 적는다. 서버의 version.txt 와 다르면 홈 화면 위에 한 줄로 알린다:
   앱을 켜 둔 사이 새 버전이 올라왔거나, 와이파이가 느려 저장해 둔 것으로 열렸을 때다. 저절로 다시 열지는 않는다(이어 둔 센서가 끊긴다) */
const Ver = {
  at: -1e9,
  async check() {
    if (!/^https?:$/.test(location.protocol) || !navigator.onLine || $('home').classList.contains('hidden') || performance.now() - this.at < 600000) return; this.at = performance.now();      // 10분에 한 번까지만
    try {
      const r = await fetch('version.txt', { cache: 'no-store' }), v = r.ok ? (await r.text()).trim() : ''; if (!/^\d{4}-\d\d-\d\d \w{7}$/.test(v)) return;
      $('newVerMsg').textContent = Sensors.pConn || Sensors.hConn ? '이어 둔 센서는 다시 연결해야 해요' : '기록과 설정은 그대로예요'; $('newVer').classList.toggle('hidden', v === BUILD);
    } catch (e) { this.at = -1e9; }      // 와이파이가 막 켜지는 중이면 다음 기회에 다시 묻는다
  }
};
window.addEventListener('load', () => { $('appVer').textContent = '버전 ' + BUILD; $('btnNewVer').addEventListener('click', () => location.reload()); Ver.check(); });
window.addEventListener('online', () => Ver.check());
document.addEventListener('visibilitychange', () => { if (document.visibilityState === 'visible') Ver.check(); });
