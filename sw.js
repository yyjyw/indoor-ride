// 인도어 라이드: 오프라인에서도 열리게 하는 서비스 워커.
// 온라인이면 새 파일을 받아 오고(받은 것은 저장), 오프라인이면 저장해 둔 것을 쓴다.
// 깃허브 페이지는 「10분 동안은 크롬이 갖고 있는 것을 그냥 써도 된다」고 답한다. 그러면 새 버전을 올려도 방금 앱을 열었던 기기에서는 이전 버전이 뜬다
// → 앱 화면(index.html)과 설치할 때 받는 파일은 늘 서버에 새것이 있는지 묻는다(no-cache: 그대로면 「안 바뀜」 답만 와서 가볍다).
// 사진·모델 자료(assets/)는 따로 담는다. 주소 뒤에 내용의 해시(?v=)가 붙어 있어 한 번 받은 것은 묻지 않고 바로 쓰고, 해시가 바뀌면 새로 받은 뒤 옛것을 지운다.
const CACHE = 'indoor-ride-v1', ASSETS = 'indoor-ride-assets';
const FILES = ['./', 'manifest.webmanifest', 'icon-192.png', 'icon-512.png', 'three.min.js'];
const THUMBS = ['river', 'hills', 'alpine', 'crit', 'namsan', 'bugak', 'jeju', 'hangang', 'gyeongju', 'saemangeum', 'dongbu', 'jirisan'].flatMap(n => ['thumbs/' + n + '.jpg', 'thumbs/' + n + '-l.jpg']);      // 홈 화면 코스 사진(작은 것과 대문에 쓰는 큰 것). 못 받아도 설치는 계속한다
const fresh = u => new Request(u, { cache: 'no-cache' });
self.addEventListener('install', e => { e.waitUntil(caches.open(CACHE).then(c => c.addAll(FILES.map(fresh)).then(() => Promise.all(THUMBS.map(u => c.add(fresh(u)).catch(() => { }))))).then(() => self.skipWaiting())); });
self.addEventListener('activate', e => { e.waitUntil(caches.keys().then(ks => Promise.all(ks.filter(k => k !== CACHE && k !== ASSETS).map(k => caches.delete(k)))).then(() => self.clients.claim())); });
// 받은 자료의 해시가 주소의 것과 같은지 본다: 새 버전을 올리는 도중에는 새 주소에 옛 파일이 올 수 있다. 그런 것은 담아 두지 않는다
async function same(res, v) { const h = new Uint8Array(await crypto.subtle.digest('SHA-1', await res.arrayBuffer())); return [h[0], h[1], h[2]].map(b => b.toString(16).padStart(2, '0')).join('') === v; }
async function asset(e, req, url) {
  const c = await caches.open(ASSETS), hit = await c.match(req); if (hit) return hit; const v = url.searchParams.get('v');
  let res = await fetch(req); if (!res.ok || !v) return res;
  if (!await same(res.clone(), v)) { res = await fetch(req.url, { cache: 'reload' }); if (!res.ok || !await same(res.clone(), v)) return res; }
  const copy = res.clone(); e.waitUntil(c.put(req, copy).then(async () => { for (const k of await c.keys(req, { ignoreSearch: true })) if (k.url !== req.url) await c.delete(k); }).catch(() => { }));      // 저장 공간이 모자라면 담지 않고 쓰기만 한다
  return res;
}
self.addEventListener('fetch', e => {
  const req = e.request, url = new URL(req.url); if (req.method !== 'GET' || url.origin !== location.origin || url.pathname.endsWith('/version.txt')) return;      // 버전 확인은 저장해 둔 것으로 답하지 않는다
  if (url.pathname.includes('/video/')) return;      // 실사 영상은 크롬이 조금씩 나눠 받게 그대로 둔다
  if (url.pathname.includes('/assets/')) return e.respondWith(asset(e, req, url));
  const app = req.mode === 'navigate' && /\/(index\.html)?$/.test(url.pathname), key = app ? './' : req;      // 앱 화면은 주소 뒤에 무엇이 붙었든 한 벌만 저장한다
  const saved = () => caches.match(key, { ignoreSearch: !app }).then(r => r || (req.mode === 'navigate' ? caches.match('./') : undefined));
  const net = (app ? fetch(req.url, { cache: 'no-cache', redirect: 'manual' }) : fetch(req)).then(res => {      // 페이지 요청(navigate)에 옵션을 덧붙이면 오래된 크롬은 거절하므로 주소로 새로 청한다
    if (res.ok) { const copy = res.clone(); e.waitUntil(caches.open(CACHE).then(c => c.put(key, copy))); return res; }
    return res.type === 'opaqueredirect' ? res : saved().then(r => r || res);      // 서버가 잠깐 고장 났을 때(5xx)도 저장해 둔 것으로 연다
  });
  e.waitUntil(net.catch(() => { }));      // 아래에서 저장해 둔 것으로 먼저 열었더라도 새 파일을 끝까지 받아 저장한다
  // 와이파이가 끊긴 게 아니라 느리기만 할 때: 3초 안에 안 오면 저장해 둔 것으로 열고, 새 파일은 뒤에서 받아 다음에 쓴다
  const slow = new Promise(ok => setTimeout(ok, 3000)).then(saved).then(r => r || net);
  e.respondWith(Promise.race([net, slow]).catch(() => saved().then(r => r || Response.error())));
});
