import type { Title } from '../types/title'
export const policies = {
  '/privacidade': 'Privacidade',
  '/cookies': 'Cookies',
  '/termos': 'Termos de uso',
  '/contato': 'Contato',
  '/direitos-autorais': 'Direitos autorais',
}
export const sections: Record<string, string> = {
  '/filmes': 'Filmes',
  '/series': 'Séries',
  '/lancamentos': 'Lançamentos',
  '/proximas-estreias': 'Próximas estreias',
  '/destaques': 'Destaques',
  '/em-alta': 'Tendências',
  '/mais-populares': 'Mais populares',
  '/mais-acessados': 'Mais acessados',
  '/continuar': 'Continuar assistindo',
  '/minha-lista': 'Minha lista',
  '/catalogo': 'Catálogo',
  '/buscar': 'Buscar',
}
export function titlePath(t: Pick<Title, 'id' | 'title' | 'year' | 'kind'>) {
  return (
    '/titulo/' +
    t.id +
    (/^(tmdb-|\d+$|[a-f0-9]{8}-[a-f0-9]{4}-)/.test(t.id)
      ? '/' +
        (normalize(t.title)
          .replace(/[^a-z0-9]+/g, '-')
          .replace(/^-|-$/g, '') || t.kind) +
        '-' +
        t.year
      : '')
  )
}
export function normalize(value: string) {
  return value.normalize('NFD').replace(/\p{M}/gu, '').toLowerCase().trim()
}

export const staticPaths: Record<string, string> = {
  '/': 'Filmes e séries',
  ...sections,
  ...policies,
  '/creditos': 'Créditos',
}
export const indexable = Object.keys(staticPaths).filter(
  (p) => !['/buscar', '/mais-acessados', '/minha-lista', '/continuar', '/cookies'].includes(p),
)
export function images(src: string, wide = false) {
  if (/^\/art\/[\w-]+\.webp$/.test(src))
    return (wide ? [680, 1024] : src.endsWith('-logo.webp') ? [360] : [220, 340])
      .map((w) => src.replace('/art/', '/art/r/' + w + '-') + ' ' + w + 'w')
      .concat(src + (wide ? ' 1440w' : src.endsWith('-logo.webp') ? ' 800w' : ' 500w'))
      .join(', ')
  if (/^https:\/\/image\.tmdb\.org\/t\/p\/w\d+\/[\w.-]+$/.test(src))
    return (wide ? [780, 1280] : [185, 342, 500])
      .map((w) => src.replace(/\/w\d+\//, '/w' + w + '/') + ' ' + w + 'w')
      .join(', ')
}
export type PublicTitle = Pick<
  Title,
  | 'id'
  | 'title'
  | 'kind'
  | 'year'
  | 'poster'
  | 'backdrop'
  | 'synopsis'
  | 'genres'
  | 'directors'
  | 'cast_names'
  | 'trailer'
  | 'release_date'
  | 'published'
> & { trailer_date?: string | null }
export function metadata(
  origin: string,
  path: string,
  entry?: PublicTitle,
  settings?: { site_name?: string; seo_title?: string; description?: string },
) {
  const t = entry?.published ? entry : undefined
  const name = settings?.site_name || 'Piratao9'
  const title = t
    ? t.title + ' (' + t.year + ') · ' + name
    : path === '/'
      ? settings?.seo_title || name + ' | Filmes e séries'
      : (staticPaths[path] || 'Acesso restrito') + ' · ' + name
  const canonical = origin + (t ? titlePath(t) : path)
  const description = t
    ? t.synopsis.slice(0, 158)
    : (path === '/' ? settings?.description : null) ||
      (staticPaths[path] || 'Catálogo') +
        ' no ' +
        name +
        '. Explore filmes e séries, assista a trailers e organize sua lista.'
  const image = new URL(t?.poster || '/icon-512.png', origin).href
  const index =
    (!!t && !path.endsWith('/assistir') && !path.endsWith('/trailer')) || indexable.includes(path)
  const people = (p?: string[]) => p?.slice(0, 15).map((name) => ({ '@type': 'Person', name }))
  const structured =
    t && index
      ? {
          '@context': 'https://schema.org',
          '@type': t.kind === 'filme' ? 'Movie' : 'TVSeries',
          name: t.title,
          url: canonical,
          image,
          description: t.synopsis,
          datePublished: t.release_date ?? undefined,
          genre: t.genres,
          director: people(t.directors),
          actor: people(t.cast_names),
          trailer:
            t.trailer && t.trailer_date
              ? {
                  '@type': 'VideoObject',
                  name: 'Trailer de ' + t.title,
                  thumbnailUrl: 'https://i.ytimg.com/vi/' + t.trailer + '/hqdefault.jpg',
                  embedUrl: 'https://www.youtube-nocookie.com/embed/' + t.trailer,
                  uploadDate: t.trailer_date,
                  description,
                }
              : undefined,
        }
      : undefined
  return {
    title,
    description,
    canonical,
    index,
    structured,
    tags: {
      'og:title': title,
      'og:description': description,
      'og:image': image,
      'og:url': canonical,
      'og:locale': 'pt_BR',
      'og:site_name': name,
      'og:type': t ? (t.kind === 'filme' ? 'video.movie' : 'video.tv_show') : 'website',
      'twitter:card': 'summary_large_image',
      'twitter:image': image,
    },
  }
}
