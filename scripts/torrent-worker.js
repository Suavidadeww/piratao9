// Only the requesting tab can provide the response. Never use the offline cache.
self.addEventListener('fetch', (event) => {
  const { request, clientId } = event
  const url = new URL(request.url)
  if (url.origin !== self.location.origin || !url.pathname.startsWith('/_p9_stream/')) return
  event.respondWith(
    (async () => {
      const match = /^\/_p9_stream\/([a-f0-9-]{36})\/(\d+)\.(mp4|webm)$/.exec(url.pathname)
      if (!match || !clientId || request.destination !== 'video' || request.method !== 'GET')
        return new Response(null, { status: 404 })
      const client = await self.clients.get(clientId)
      if (!client) return new Response(null, { status: 410 })
      const length = Number(match[2])
      const range = request.headers.get('range')
      const bytes = /^bytes=(\d+)-(\d*)$/.exec(range || '')
      const start = Number(bytes?.[1] || 0)
      const end = Math.min(Number(bytes?.[2] || length - 1), length - 1)
      if (!Number.isSafeInteger(length) || (range && !bytes) || start > end)
        return new Response(null, {
          status: 416,
          headers: { 'Content-Range': 'bytes */' + length },
        })
      const channel = new MessageChannel()
      const stream = await new Promise((resolve) => {
        const timeout = setTimeout(() => resolve(null), 5000)
        channel.port1.onmessage = (e) => {
          clearTimeout(timeout)
          resolve(e.data)
        }
        client.postMessage({ type: 'p9-stream', id: match[1], start, end }, [channel.port2])
      })
      channel.port1.close()
      if (!stream) return new Response(null, { status: 503 })
      const headers = new Headers({
        'Content-Type': 'video/' + match[3],
        'Cache-Control': 'no-store',
        'Accept-Ranges': 'bytes',
        'Content-Length': String(end - start + 1),
      })
      if (range) headers.set('Content-Range', 'bytes ' + start + '-' + end + '/' + length)
      return new Response(stream, { status: range ? 206 : 200, headers })
    })(),
  )
})
