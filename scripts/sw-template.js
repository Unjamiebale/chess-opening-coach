// Offline cache. The build fills in VERSION and FILES (every file in dist/).
const CACHE = 'coach-__VERSION__'
const FILES = __FILES__

self.addEventListener('install', (event) => {
  event.waitUntil(caches.open(CACHE).then((cache) => cache.addAll(FILES)).then(() => self.skipWaiting()))
})

self.addEventListener('activate', (event) => {
  event.waitUntil(
    caches.keys()
      .then((keys) => Promise.all(keys.filter((key) => key.startsWith('coach-') && key !== CACHE).map((key) => caches.delete(key))))
      .then(() => self.clients.claim()),
  )
})

self.addEventListener('fetch', (event) => {
  const request = event.request
  // Lichess and Chess.com requests go straight to the network.
  if (request.method !== 'GET' || new URL(request.url).origin !== self.location.origin) return
  event.respondWith((async () => {
    // Any page address (including ?code= after signing in) opens the cached app.
    const cached = await caches.match(request.mode === 'navigate' ? './index.html' : request, { cacheName: CACHE, ignoreVary: true })
    return cached ?? fetch(request)
  })())
})
