/* 오사카 여행 플래너 · 오프라인 캐시
   index.html과 같은 폴더에 두세요. 한 번 온라인으로 열면 그다음부터 인터넷 없이도 일정이 열립니다.
   (지도 · 길찾기는 구글 서버를 쓰므로 온라인일 때만 동작) */
const CACHE = 'osaka-trip-v1';

self.addEventListener('install', e => {
  self.skipWaiting();
  e.waitUntil(caches.open(CACHE).then(c => c.add(new Request('./', { cache: 'reload' }))).catch(() => {}));
});

self.addEventListener('activate', e => {
  e.waitUntil(caches.keys()
    .then(keys => Promise.all(keys.filter(k => k !== CACHE).map(k => caches.delete(k))))
    .then(() => self.clients.claim()));
});

/* 페이지가 자기 주소를 알려주면 그 주소도 저장 (파일 이름이 index.html이 아닐 때 대비) */
self.addEventListener('message', e => {
  if (e.data && e.data.type === 'cache' && e.data.url) {
    e.waitUntil(caches.open(CACHE).then(c => c.add(new Request(e.data.url, { cache: 'reload' }))).catch(() => {}));
  }
});

const fromCache = req => caches.match(req, { ignoreSearch: true })
  .then(r => r || caches.match('./') || caches.match('./index.html'));

self.addEventListener('fetch', e => {
  const req = e.request;
  if (req.method !== 'GET') return;
  const url = new URL(req.url);
  if (url.origin !== self.location.origin) return; // 구글 지도 등 외부 요청은 건드리지 않음

  if (req.mode === 'navigate') {
    /* 네트워크 우선 (최신 일정), 3초 안에 응답이 없거나 오프라인이면 저장본 */
    e.respondWith(new Promise(resolve => {
      let settled = false;
      const done = r => { if (!settled && r) { settled = true; resolve(r); } };
      const timer = setTimeout(() => fromCache(req).then(done), 3000);
      fetch(req).then(res => {
        if (res && res.ok) { const copy = res.clone(); caches.open(CACHE).then(c => c.put(req, copy)); }
        clearTimeout(timer); done(res);
      }).catch(() => fromCache(req).then(r => { clearTimeout(timer); if (r) done(r); else if (!settled) { settled = true; resolve(Response.error()); } }));
    }));
    return;
  }
  e.respondWith(caches.match(req).then(hit => hit || fetch(req).then(res => {
    if (res && res.ok) { const copy = res.clone(); caches.open(CACHE).then(c => c.put(req, copy)); }
    return res;
  })));
});
