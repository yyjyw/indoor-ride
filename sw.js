// 인도어 라이드: 오프라인에서도 열리게 하는 서비스 워커.
// 온라인이면 항상 새 파일을 받아 오고(받은 것은 저장), 오프라인이면 저장해 둔 것을 쓴다.
const CACHE = 'indoor-ride-v1';
const FILES = ['./', 'manifest.webmanifest', 'icon-192.png', 'icon-512.png', 'three.min.js'];
const THUMBS = ['river', 'hills', 'alpine', 'crit', 'namsan', 'bugak', 'jeju', 'hangang', 'gyeongju', 'saemangeum', 'dongbu', 'jirisan'].flatMap(n => ['thumbs/' + n + '.jpg', 'thumbs/' + n + '-l.jpg']);      // 홈 화면 코스 사진(작은 것과 대문에 쓰는 큰 것). 못 받아도 설치는 계속한다
self.addEventListener('install', e => { e.waitUntil(caches.open(CACHE).then(c => c.addAll(FILES).then(() => Promise.all(THUMBS.map(u => c.add(u).catch(() => { }))))).then(() => self.skipWaiting())); });
self.addEventListener('activate', e => { e.waitUntil(caches.keys().then(ks => Promise.all(ks.filter(k => k !== CACHE).map(k => caches.delete(k)))).then(() => self.clients.claim())); });
self.addEventListener('fetch', e => {
  const req = e.request; if (req.method !== 'GET' || new URL(req.url).origin !== location.origin) return;
  const saved = () => caches.match(req, { ignoreSearch: true }).then(r => r || (req.mode === 'navigate' ? caches.match('./') : undefined));
  const net = fetch(req).then(res => { if (res.ok) { const copy = res.clone(); e.waitUntil(caches.open(CACHE).then(c => c.put(req, copy))); } return res; });
  // 와이파이가 끊긴 게 아니라 느리기만 할 때: 3초 안에 안 오면 저장해 둔 것으로 열고, 새 파일은 뒤에서 받아 다음에 쓴다
  const slow = new Promise(ok => setTimeout(ok, 3000)).then(saved).then(r => r || net);
  e.respondWith(Promise.race([net, slow]).catch(() => saved().then(r => r || Response.error())));
});
