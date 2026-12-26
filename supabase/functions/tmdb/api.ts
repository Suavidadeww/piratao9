export const feeds = {
  'movie/now_playing': 'Filmes em lançamento',
  'discover/tv': 'Séries recém-lançadas',
  'movie/upcoming': 'Próximas estreias de filmes',
  'discover/future': 'Próximas estreias de séries',
  'movie/popular': 'Filmes populares',
  'tv/popular': 'Séries populares',
  'trending/movie/day': 'Filmes em alta hoje',
  'trending/tv/day': 'Séries em alta hoje',
  'trending/movie/week': 'Filmes em alta na semana',
  'trending/tv/week': 'Séries em alta na semana',
}
export type Feed = keyof typeof feeds
export type Kind = 'movie' | 'tv'
export type Target = { kind: Kind; id: number }
type Person = { name: string; job?: string; jobs?: { job: string }[] }
type Video = { site: string; type: string; official: boolean; key: string; iso_639_1: string }
type Episode = {
  still_path?: string
  id: number
  episode_number: number
  name: string
  overview?: string
  runtime?: number
  air_date?: string
  crew?: Person[]
}
type Entry = {
  original_name?: string
  original_title?: string
  status?: string
  id: number
  name?: string
  title?: string
  overview?: string
  poster_path?: string
  backdrop_path?: string
  release_date?: string
  first_air_date?: string
  vote_average?: number
  vote_count?: number
  runtime?: number
  episode_run_time?: number[]
  genres?: { name: string }[]
  seasons?: { season_number: number }[]
  credits?: { cast: Person[]; crew: Person[] }
  aggregate_credits?: { cast: Person[]; crew: Person[] }
  release_dates?: {
    results: {
      iso_3166_1: string
      release_dates: { certification: string; release_date: string; type: number }[]
    }[]
  }
  content_ratings?: { results: { iso_3166_1: string; rating: string }[] }
  videos?: { results: Video[] }
}
export type RequestTMDB = <T>(path: string, params?: Record<string, string>) => Promise<T>
export type Cache = {
  get: (key: string) => Promise<unknown>
  put: (key: string, value: unknown, ttl: number) => Promise<void>
  reserve: () => Promise<void>
}
export class ApiError extends Error {}
const wait = (ms: number) => new Promise((resolve) => setTimeout(resolve, ms))
export function client(token: string, cache: Cache, send = fetch): RequestTMDB {
  return async <T>(path: string, params: Record<string, string> = {}) => {
    const key = path + '?' + new URLSearchParams({ language: 'pt-BR', ...params })
    const cached = await cache.get(key)
    if (cached) return cached as T
    for (let attempt = 0; attempt < 3; attempt++) {
      await cache.reserve()
      let res: Response
      try {
        const url = new URL('https://api.themoviedb.org/3/' + key)
        const headers = new Headers()
        if (/^[a-f0-9]{32}$/i.test(token)) url.searchParams.set('api_key', token)
        else headers.set('Authorization', 'Bearer ' + token)
        res = await send(url, {
          headers,
          signal: AbortSignal.timeout(9000),
          redirect: 'error',
        })
      } catch {
        if (attempt === 2) throw new ApiError('Falha de conexão com o TMDB.')
        await wait(500 * (attempt + 1))
        continue
      }
      if (res.ok) {
        const body = await res.json()
        await cache.put(key, body, path.match(/^(movie|tv)\/\d/) ? 21600 : 900)
        return body as T
      }
      if (res.status === 404) throw new ApiError('Título ou temporada não encontrado no TMDB.')
      if (res.status === 401 || res.status === 403)
        throw new ApiError('O TMDB recusou a credencial do servidor.')
      if (res.status !== 429 && res.status < 500) throw new ApiError('Consulta inválida no TMDB.')
      const delay = Number(res.headers.get('retry-after') || 2 ** attempt)
      if (delay > 8 || !Number.isFinite(delay)) break
      await wait(Math.max(0, delay) * 1000)
    }
    throw new ApiError('TMDB indisponível ou limite atingido. Tente novamente em alguns minutos.')
  }
}
const clean = (text?: string, n = 240) =>
  (text ?? '').replace(/[<>]/g, '').replace(/\s+/g, ' ').trim().slice(0, n)
const unique = (values: string[]) => [...new Set(values.filter(Boolean))]
const image = (path?: string, size = 'w500') =>
  path && /^\/[\w.-]+$/.test(path) ? 'https://image.tmdb.org/t/p/' + size + path : null
const directors = (crew: Person[] = []) =>
  unique(
    crew
      .filter((p) => p.job === 'Director' || p.jobs?.some((j) => j.job === 'Director'))
      .map((p) => clean(p.name)),
  )
function brief(item: Entry, kind: Kind) {
  return {
    id: item.id,
    kind,
    title: clean(item.title || item.name),
    poster: image(item.poster_path, 'w185'),
    date: item.release_date || item.first_air_date || null,
  }
}
export type Suggestion = ReturnType<typeof brief>
export async function search(get: RequestTMDB, kind: Kind, q: string, page: number, feed?: Feed) {
  if (!feed && /^\d+$/.test(q)) {
    const found = await get<Entry>(kind + '/' + Number(q))
    return { page: 1, pages: 1, items: [brief(found, kind)] }
  }
  const params: Record<string, string> = { page: String(page) }
  if (feed) {
    kind = feed.includes('movie') ? 'movie' : 'tv'
    if (feed.startsWith('movie/')) params.region = 'BR'
    if (feed.startsWith('discover/')) {
      const date = (days: number) =>
        new Date(Date.now() + days * 86400000).toISOString().slice(0, 10)
      const future = feed === 'discover/future'
      params['first_air_date.gte'] = date(future ? 1 : -45)
      params['first_air_date.lte'] = date(future ? 180 : 0)
      params.sort_by = 'popularity.desc'
    }
  } else {
    params.query = q
    params.include_adult = 'false'
  }
  const result = await get<{ results: Entry[]; total_pages: number }>(
    feed === 'discover/future' ? 'discover/tv' : feed || 'search/' + kind,
    params,
  )
  return {
    page,
    pages: Math.max(1, Math.min(500, result.total_pages)),
    items: result.results.map((i) => brief(i, kind)),
  }
}
export async function metadata(get: RequestTMDB, { kind, id }: Target) {
  const path = kind + '/' + id
  const movie = kind === 'movie'
  const d = await get<Entry>(path, {
    append_to_response: movie
      ? 'credits,release_dates,videos'
      : 'aggregate_credits,content_ratings,videos',
  })
  const br = d.release_dates?.results.find((r) => r.iso_3166_1 === 'BR')?.release_dates ?? []
  const date =
    br.find((r) => r.type === 3)?.release_date?.slice(0, 10) || d.release_date || d.first_air_date
  const rating =
    br.find((r) => r.certification)?.certification ||
    d.content_ratings?.results.find((r) => r.iso_3166_1 === 'BR')?.rating
  const credits = d.aggregate_credits || d.credits
  const genres = unique((d.genres ?? []).map((g) => clean(g.name)))
  const title = clean(d.title || d.name)
  if (d.id !== id || !title || !date || !genres.length)
    throw new ApiError('Faltam título, data ou gêneros no TMDB.')
  const official = (videos: Video[]) =>
    videos
      .filter(
        (v) =>
          v.site === 'YouTube' && v.type === 'Trailer' && v.official && /^[\w-]{11}$/.test(v.key),
      )
      .map((v) => v.key)
  let trailers = official(d.videos?.results ?? [])
  if (!trailers.length)
    trailers = official(
      (await get<{ results: Video[] }>(path + '/videos', { language: 'en-US' })).results,
    )
  const seasons = []
  for (const part of d.seasons ?? []) {
    const season = await get<{ id: number; name: string; episodes: Episode[] }>(
      path + '/season/' + part.season_number,
    )
    seasons.push({
      number: part.season_number,
      id: season.id,
      title: clean(season.name) || 'Temporada ' + part.season_number,
      episodes: season.episodes.map((e) => ({
        id: e.id,
        number: e.episode_number,
        title: clean(e.name) || 'Episódio ' + e.episode_number,
        still: image(e.still_path, 'w500'),
        synopsis: clean(e.overview, 8000) || null,
        duration: e.runtime ?? null,
        date: e.air_date || null,
        directors: directors(e.crew),
      })),
    })
  }
  const runtime = d.runtime || d.episode_run_time?.[0]
  const poster = image(d.poster_path)
  return {
    kind,
    id,
    title,
    original_title: clean(d.original_title || d.original_name) || title,
    release_status:
      new Map([
        ['Returning Series', 'Em andamento'],
        ['Ended', 'Encerrada'],
        ['Canceled', 'Cancelada'],
        ['In Production', 'Em produção'],
        ['In Post Production', 'Em pós-produção'],
        ['Post Production', 'Em pós-produção'],
        ['Planned', 'Planejado'],
        ['Released', 'Lançado'],
        ['Pilot', 'Piloto'],
      ]).get(d.status ?? '') ?? null,
    release_date: date,
    year: Number(date.slice(0, 4)),
    genres,
    trailers: unique(trailers),
    seasons,
    age: rating && ['10', '12', '14', '16', '18', 'L'].includes(rating) ? rating : 'ND',
    synopsis: clean(d.overview, 8000) || 'Sinopse em português ainda não disponível.',
    poster: poster || '/sem-imagem.svg',
    backdrop: image(d.backdrop_path, 'w1280') || poster || '/sem-imagem.svg',
    score: Math.round((d.vote_average ?? 0) * 10) / 10,
    votes: d.vote_count ?? 0,
    duration: runtime ? runtime + ' min' : movie ? 'Filme' : seasons.length + ' temporada(s)',
    cast_names: unique((credits?.cast ?? []).map((p) => clean(p.name))),
    directors: unique([
      ...directors(credits?.crew),
      ...seasons.flatMap((s) => s.episodes.flatMap((e) => e.directors)),
    ]),
  }
}
