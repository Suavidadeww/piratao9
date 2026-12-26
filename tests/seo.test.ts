import { it, expect, vi } from 'vitest'
import { onRequest } from '../functions/_middleware'
import { metadata, titlePath } from '../src/modules/seo'
import { titleSchema } from '../src/types/title'
import catalog from '../src/modules/catalog.json'
const t = titleSchema.parse(catalog[1])
const origin = 'https://piratao9.example'
const run = (p: string) =>
  onRequest({
    request: new Request(origin + p),
    env: {
      VITE_SUPABASE_URL: 'https://project.supabase.co',
      VITE_SUPABASE_PUBLISHABLE_KEY: 'sb_publishable_test',
    },
    next: async () =>
      new Response('<html><head><title>App</title></head><body></body></html>', {
        headers: { 'content-type': 'text/html' },
      }),
  })
it('renderiza tags públicas, exclui rascunhos e evita HTML arbitrário', async () => {
  vi.stubGlobal('fetch', async (input: string) =>
    Response.json(
      input.includes('site_settings')
        ? []
        : [
            { ...t, title: 'Teste </script><x>', trailer_date: '2025-01-02' },
            { ...t, id: 'oculto', published: false },
          ],
    ),
  )
  try {
    const html = await (await run(titlePath(t))).text()
    expect(html).toContain('TVSeries')
    expect(html).toContain('VideoObject')
    expect(html).toContain('og:image')
    expect(html).not.toContain('</script><x>')
    const xml = await (await run('/sitemap.xml')).text()
    expect(xml).not.toContain('oculto')
    expect(xml).not.toContain('/admin')
    expect((await run('/admin')).headers.get('X-Robots-Tag')).toContain('noindex')
    expect((await run('/titulo/oculto')).status).toBe(404)
    expect(metadata(origin, titlePath(t), { ...t, published: false }).index).toBe(false)
  } finally {
    vi.unstubAllGlobals()
  }
})
