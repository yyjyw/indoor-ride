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
