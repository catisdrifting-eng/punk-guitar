/* 펑크 기타 서비스 워커: 한 번 열면 인터넷이 약해도 다시 열려요 */
const CACHE = 'punk-guitar-v1'
const CORE = ['/', '/index.html', '/manifest.webmanifest', '/icon.svg', '/icon-192.png', '/icon-512.png', '/apple-touch-icon.png']

self.addEventListener('install', (e) => {
  e.waitUntil(caches.open(CACHE).then((c) => c.addAll(CORE)).then(() => self.skipWaiting()))
})

self.addEventListener('activate', (e) => {
  e.waitUntil(
    caches
      .keys()
      .then((keys) => Promise.all(keys.filter((k) => k !== CACHE).map((k) => caches.delete(k))))
      .then(() => self.clients.claim()),
  )
})

self.addEventListener('fetch', (e) => {
  const req = e.request
  if (req.method !== 'GET') return
  const url = new URL(req.url)

  // 페이지: 인터넷 먼저, 안 되면 저장해 둔 것
  if (req.mode === 'navigate') {
    e.respondWith(
      fetch(req)
        .then((res) => {
          const copy = res.clone()
          caches.open(CACHE).then((c) => c.put('/index.html', copy))
          return res
        })
        .catch(() => caches.match('/index.html')),
    )
    return
  }

  // 빌드 파일(이름에 해시가 있어서 안 바뀜)과 글꼴: 저장해 둔 것 먼저
  const cacheFirst = (url.origin === location.origin && url.pathname.startsWith('/assets/')) || url.hostname === 'fonts.gstatic.com'
  const swr = url.hostname === 'fonts.googleapis.com' || (url.origin === location.origin && CORE.includes(url.pathname))
  if (cacheFirst) {
    e.respondWith(
      caches.match(req).then(
        (hit) =>
          hit ||
          fetch(req).then((res) => {
            const copy = res.clone()
            caches.open(CACHE).then((c) => c.put(req, copy))
            return res
          }),
      ),
    )
  } else if (swr) {
    e.respondWith(
      caches.match(req).then((hit) => {
        const net = fetch(req)
          .then((res) => {
            const copy = res.clone()
            caches.open(CACHE).then((c) => c.put(req, copy))
            return res
          })
          .catch(() => hit)
        return hit || net
      }),
    )
  }
})
