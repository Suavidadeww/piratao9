import { metadata, images, indexable, titlePath, type PublicTitle } from '../src/modules/seo'
type Env = {
  VITE_SUPABASE_URL?: string
  VITE_SUPABASE_PUBLISHABLE_KEY?: string
  VITE_SITE_URL?: string
}
type Context = { request: Request; env: Env; next: () => Promise<Response> }
const esc = (s: string) =>
  s
    .replaceAll('&', '&amp;')
    .replaceAll('<', '&lt;')
    .replaceAll('>', '&gt;')
    .replaceAll('"', '&quot;')
const fields =
  'id,title,kind,year,poster,backdrop,synopsis,genres,directors,cast_names,trailer,trailer_date,release_date,published'
async function query<T>(env: Env, resource: string): Promise<T[]> {
  const key = env.VITE_SUPABASE_PUBLISHABLE_KEY
  if (!key?.startsWith('sb_publishable_') || !env.VITE_SUPABASE_URL?.startsWith('https://'))
    throw Error('Configuração ausente')
  const r = await fetch(env.VITE_SUPABASE_URL + '/rest/v1/' + resource, {
    headers: { apikey: key },
    signal: AbortSignal.timeout(3500),
  })
  if (!r.ok) throw Error('Consulta indisponível')
  return r.json()
}
export async function onRequest({ env, request, next }: Context) {
  const u = new URL(request.url),
    p = u.pathname
  const base = env.VITE_SITE_URL?.startsWith('https://')
    ? new URL(env.VITE_SITE_URL).origin
    : u.origin
  if (p === '/robots.txt')
    return new Response(
      'User-agent: *\nDisallow: /admin\nDisallow: /api/\nDisallow: /offline.html\nSitemap: ' +
        base +
        '/sitemap.xml\n',
      { headers: { 'Content-Type': 'text/plain; charset=utf-8' } },
    )
  if (p === '/sitemap.xml') {
    const paths = [...indexable]
    try {
      for (let offset = 0; ; offset += 500) {
        const data = await query<PublicTitle>(
          env,
          'titles?published=eq.true&select=id,title,kind,year,published&order=id&limit=500&offset=' +
            offset,
        )
        paths.push(...data.filter((t) => t.published).map(titlePath))
        if (data.length < 500) break
      }
    } catch {
      return new Response('Catálogo indisponível', {
        status: 503,
        headers: { 'Retry-After': '300' },
      })
    }
    return new Response(
      '<?xml version="1.0" encoding="UTF-8"?><urlset xmlns="http://www.sitemaps.org/schemas/sitemap/0.9">' +
        paths.map((path) => '<url><loc>' + esc(base + path) + '</loc></url>').join('') +
        '</urlset>',
      {
        headers: { 'Content-Type': 'application/xml; charset=utf-8', 'Cache-Control': 'no-store' },
      },
    )
  }
  const response = await next()
  if (!response.headers.get('content-type')?.includes('text/html') || !response.ok) return response
  const id = p.match(/^\/titulo\/([a-z0-9-]+)(?:\/[a-z0-9-]+)?$/)?.[1]
  const config = query<{ key: string; value: string }>(
    env,
    'site_settings?select=key,value&key=in.(site_name,seo_title,description)',
  ).catch(() => [])
  let entry: PublicTitle | undefined,
    hero: string | undefined,
    mobile: string | undefined,
    status = 200
  if (id && !p.endsWith('/assistir') && !p.endsWith('/trailer')) {
    try {
      const data = await query<PublicTitle>(
        env,
        'titles?published=eq.true&select=' + fields + '&id=eq.' + id + '&limit=1',
      )
      entry = data.find((t) => t.published && t.id === id)
      if (!entry) status = 404
      hero = entry?.backdrop
    } catch {
      status = 503
    }
  } else if (p === '/') {
    const [featured, banners] = await Promise.all([
      query<{ backdrop: string }>(
        env,
        'titles?published=eq.true&featured=gt.0&select=backdrop&order=featured,position,id&limit=1',
      ).catch(() => []),
      query<{ image: string; mobile_image?: string }>(
        env,
        'banners?select=image,mobile_image&order=position&limit=1',
      ).catch(() => []),
    ])
    hero = banners[0]?.image || featured[0]?.backdrop
    mobile = banners[0]?.mobile_image
  }
  const meta = metadata(
    base,
    p,
    entry,
    Object.fromEntries((await config).map((s) => [s.key, s.value])),
  )
  const headers = new Headers(response.headers)
  headers.set('Cache-Control', 'private, no-store')
  headers.set('X-Content-Type-Options', 'nosniff')
  headers.set('Referrer-Policy', 'strict-origin-when-cross-origin')
  headers.set('Permissions-Policy', 'camera=(), microphone=(), geolocation=()')
  headers.set(
    'Content-Security-Policy',
    "default-src 'self'; script-src 'self' https://www.youtube.com https://pagead2.googlesyndication.com https://*.googlesyndication.com https://*.doubleclick.net https://*.googleadservices.com; style-src 'self' 'unsafe-inline'; img-src 'self' https: data:; media-src 'self' blob: https://*.supabase.co; worker-src 'self' blob:; frame-src https://www.youtube-nocookie.com https://player.vimeo.com https://iframe.mediadelivery.net https://*.googlesyndication.com https://*.doubleclick.net; connect-src 'self' wss://tracker.openwebtorrent.com https://*.supabase.co https://*.googlesyndication.com https://*.doubleclick.net https://*.googleadservices.com; object-src 'none'; base-uri 'none'; frame-ancestors 'none'",
  )
  if (!meta.index || u.search) headers.set('X-Robots-Tag', 'noindex, nofollow')
  for (const k of ['content-length', 'etag', 'content-encoding']) headers.delete(k)
  const preload = (src: string, media: string) =>
    '<link rel="preload" as="image" href="' +
    esc(src) +
    '" fetchpriority="high" media="' +
    media +
    '" ' +
    (images(src, true) ? 'imagesrcset="' + esc(images(src, true)!) + '" imagesizes="100vw"' : '') +
    '>'
  const tags = [
    '<title>' + esc(meta.title) + '</title>',
    '<meta name="description" content="' + esc(meta.description) + '">',
    '<link rel="canonical" href="' + esc(meta.canonical) + '">',
    ...Object.entries(meta.tags).map(
      ([key, value]) => '<meta property="' + key + '" content="' + esc(value) + '">',
    ),
    meta.structured
      ? '<script id="structured" type="application/ld+json">' +
        JSON.stringify(meta.structured).replaceAll('<', '\\u003c') +
        '</script>'
      : '',
    hero ? preload(hero, mobile ? '(min-width:721px)' : 'all') : '',
    mobile ? preload(mobile, '(max-width:720px)') : '',
  ].join('')
  const html = (await response.text())
    .replace(/<title>.*?<\/title>/, '')
    .replace(/<meta\s+name="description"[^>]*>/, '')
    .replace('</head>', () => tags + '</head>')
  return new Response(html, { headers, status })
}
