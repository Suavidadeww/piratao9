import { it, expect } from 'vitest'
import {
  client,
  metadata,
  search,
  feeds,
  ApiError,
  type Feed,
} from '../supabase/functions/tmdb/api'
it('envia a chave v3 apenas ao TMDB e mantém o cache sem credenciais', async () => {
  const secret = 'a'.repeat(32)
  const get = client(
    secret,
    {
      async get(key) {
        expect(key).not.toContain(secret)
      },
      async put(key) {
        expect(key).not.toContain(secret)
      },
      async reserve() {},
    },
    async (input, init) => {
      const url = new URL(String(input))
      expect(url.origin).toBe('https://api.themoviedb.org')
      expect(url.searchParams.get('api_key')).toBe(secret)
      expect(new Headers(init?.headers).has('authorization')).toBe(false)
      expect(init?.redirect).toBe('error')
      return Response.json({ id: 550 })
    },
  )
  expect(await get('movie/550')).toEqual({ id: 550 })
})

function mock(handle: (url: URL) => Response) {
  const cache = new Map<string, unknown>()
  const calls: URL[] = []
  const get = client(
    'test',
    {
      async get(k) {
        return cache.get(k)
      },
      async put(k, v) {
        cache.set(k, v)
      },
      async reserve() {},
    },
    async (input, init) => {
      expect(new Headers(init?.headers).get('authorization')).toBe('Bearer test')
      const url = new URL(String(input))
      calls.push(url)
      expect(url.hostname).toBe('api.themoviedb.org')
      return handle(url)
    },
  )
  return { get, calls }
}
it('respeita limites, cache, idiomas e filtros nos dez feeds', async () => {
  let retry = true
  const { get, calls } = mock(() => {
    if (retry) {
      retry = false
      return new Response('', { status: 429, headers: { 'retry-after': '0' } })
    }
    return Response.json({ results: [{ id: 1, name: 'Teste' }], total_pages: 700 })
  })
  for (const f of Object.keys(feeds) as Feed[]) {
    const r = await search(get, 'movie', '', 3, f)
    expect(r.pages).toBe(500)
    expect(r.items[0].kind).toBe(f.includes('movie') ? 'movie' : 'tv')
    await search(get, 'movie', '', 3, f)
  }
  expect(calls).toHaveLength(11)
  for (const u of calls) {
    expect(u.searchParams.get('page')).toBe('3')
    expect(u.searchParams.get('language')).toBe('pt-BR')
  }
})
it('consulta por ID e importa série com episódios, indicação BR e trailers oficiais', async () => {
  const { get } = mock((url) => {
    if (url.pathname.endsWith('/season/1'))
      return Response.json({
        id: 6,
        name: 'Um',
        episodes: [
          { id: 5, name: 'Piloto', episode_number: 1, crew: [{ name: 'Ana', job: 'Director' }] },
        ],
      })
    const video = { key: 'abcdefghijk', site: 'YouTube', type: 'Trailer', official: true }
    return Response.json({
      id: 1,
      name: 'Série',
      overview: 'Olá',
      first_air_date: '2025-01-01',
      genres: [{ name: 'Drama' }],
      seasons: [{ season_number: 1 }],
      aggregate_credits: { cast: [{ name: 'Lu' }], crew: [] },
      content_ratings: { results: [{ iso_3166_1: 'BR', rating: '14' }] },
      videos: { results: [video, { ...video, official: false, key: '12345678901' }] },
    })
  })
  expect((await search(get, 'tv', '1', 1)).items[0].title).toBe('Série')
  const r = await metadata(get, { id: 1, kind: 'tv' })
  expect(r).toMatchObject({
    directors: ['Ana'],
    cast_names: ['Lu'],
    age: '14',
    trailers: ['abcdefghijk'],
    seasons: [{ episodes: [{ title: 'Piloto' }] }],
  })
  expect(r).not.toHaveProperty('video')
})
it('filtra credenciais e falhas do provedor', async () => {
  const { get } = mock(() => new Response('secret', { status: 401 }))
  await expect(search(get, 'movie', 'Título', 1)).rejects.toThrow(ApiError)
})
