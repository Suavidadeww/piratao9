// Only public app assets are eligible for offline use.
const version = 'piratao9-static-__VERSION__'
const shell = [
  '/offline.html',
  '/icon-192.png',
  '/icon-512.png',
  '/maskable-512.png',
  '/logo.svg',
  '/favicon.svg',
  '/manifest.webmanifest',
]
self.addEventListener('install', (event) => {
  event.waitUntil(caches.open(version).then((cache) => cache.addAll(shell)))
})
self.addEventListener('activate', (event) => {
  event.waitUntil(
    (async () => {
      for (const key of await caches.keys())
        if (key.startsWith('piratao9-static-') && key !== version) await caches.delete(key)
      await self.clients.claim()
    })(),
  )
})
self.addEventListener('message', (event) => {
  if (event.data === 'activate-version') event.waitUntil(self.skipWaiting())
})
self.addEventListener('fetch', (event) => {
  const request = event.request,
    url = new URL(request.url)
  if (
    url.pathname.startsWith('/_p9_stream/') ||
    request.method !== 'GET' ||
    url.origin !== self.location.origin ||
    request.headers.has('authorization') ||
    request.headers.has('range')
  )
    return
  if (request.mode === 'navigate') {
    event.respondWith(
      fetch(request).catch(
        async () =>
          (await caches.match('/offline.html')) || new Response('Sem conexão', { status: 503 }),
      ),
    )
    return
  }
  if (
    url.search ||
    !(
      shell.includes(url.pathname) ||
      /^\/assets\/(?!Admin-)[\w.-]+\.(js|css|woff2)$/.test(url.pathname)
    )
  )
    return
  event.respondWith(
    (async () => {
      const cache = await caches.open(version)
      const hit = await cache.match(request)
      if (hit) return hit
      const response = await fetch(request)
      if (
        response.ok &&
        !response.redirected &&
        response.type === 'basic' &&
        !/no-store|private/i.test(response.headers.get('cache-control') || '') &&
        /javascript|text\/css|font\/woff|image\/(png|svg)|application\/manifest/i.test(
          response.headers.get('content-type') || '',
        )
      ) {
        await cache.put(request, response.clone()).catch(() => {})
      }
      return response
    })(),
  )
})
