import type { Title } from '../types/title'
import { playable, type Device } from '../hooks/useDevice'
import { normalize } from './seo'
export { sections, titlePath, normalize } from './seo'
function dateKey(t: Title) {
  return t.release_date ?? t.year + '-01-01'
}
export function upcoming(t: Title, today = new Date()) {
  const date = [
    today.getFullYear(),
    String(today.getMonth() + 1).padStart(2, '0'),
    String(today.getDate()).padStart(2, '0'),
  ].join('-')
  return dateKey(t) > date
}
export function releaseLabel(t: Title) {
  return t.release_date
    ? new Date(t.release_date + 'T12:00:00').toLocaleDateString('pt-BR')
    : String(t.year)
}
export function selectTitles(
  titles: Title[],
  path: string,
  query: URLSearchParams,
  list: string[],
  device?: Device,
) {
  const genre = query.get('genero')
  const search = normalize(query.get('q') ?? '')
  const year = query.get('ano')
  const score = Number(query.get('nota'))
  const kind = path === '/filmes' ? 'filme' : path === '/series' ? 'serie' : query.get('tipo')
  const visits = device?.visits ?? {}
  const history = device?.history ?? []
  const now = new Date()
  const result = titles.filter((t) => {
    if (
      (kind && t.kind !== kind) ||
      (year && String(t.year) !== year) ||
      (score && t.score < score) ||
      (genre && !t.genres.includes(genre))
    )
      return false
    if (search && !normalize([t.title, t.year, ...t.genres].join(' ')).includes(search))
      return false
    switch (path) {
      case '/minha-lista':
        return list.includes(t.id)
      case '/mais-acessados':
        return !!visits[t.id]
      case '/continuar':
        return history.some((p) => p.id === t.id && !p.finished && playable(t, p))
      case '/proximas-estreias':
        return upcoming(t, now)
      case '/mais-populares':
      case '/em-alta':
      case '/lancamentos':
        return !upcoming(t, now)
      default:
        return true
    }
  })
  const rank = (t: Title, key: string) => {
    const r = t.rankings?.[key]
    return r && Date.parse(r.expires) > now.getTime() ? r.position : Infinity
  }
  const recent = (a: Title, b: Title) => dateKey(b).localeCompare(dateKey(a))
  const progress = (t: Title) =>
    history.findIndex((p) => p.id === t.id && !p.finished && playable(t, p))
  switch (path) {
    case '/destaques':
      result.sort(byHighlight)
      break
    case '/minha-lista':
      result.sort((a, b) => list.indexOf(a.id) - list.indexOf(b.id))
      break
    case '/mais-acessados':
      result.sort((a, b) => visits[b.id] - visits[a.id])
      break
    case '/mais-populares':
      result.sort((a, b) => rank(a, 'popular') - rank(b, 'popular') || b.votes - a.votes)
      break
    case '/em-alta':
      result.sort((a, b) => rank(a, 'day') - rank(b, 'day') || rank(a, 'week') - rank(b, 'week'))
      break
    case '/continuar':
      result.sort((a, b) => progress(a) - progress(b))
      break
    case '/proximas-estreias':
      result.sort((a, b) => recent(b, a))
      break
    case '/lancamentos':
      result.sort(recent)
      break
  }
  switch (query.get('ordem')) {
    case 'nota':
      result.sort((a, b) => b.score - a.score)
      break
    case 'ano':
      result.sort(recent)
      break
    case 'nome':
      result.sort((a, b) => a.title.localeCompare(b.title, 'pt-BR'))
      break
  }
  return result
}
function byHighlight(a: Title, b: Title) {
  return (
    (a.featured || Infinity) - (b.featured || Infinity) ||
    (a.featured && b.featured ? 0 : Date.parse(b.created_at ?? '') - Date.parse(a.created_at ?? ''))
  )
}
export function featured(titles: Title[]) {
  return [...titles].sort(byHighlight).slice(0, 5)
}
export function getGenres(titles: Title[]) {
  return [...new Set(titles.flatMap((t) => t.genres))].sort((a, b) => a.localeCompare(b, 'pt-BR'))
}
export function paginate<T>(results: T[], value: string | null, size = 12) {
  const pages = Math.max(1, Math.ceil(results.length / size))
  const page = Math.min(pages, Math.max(1, Math.trunc(Number(value)) || 1))
  return { pages, page, items: results.slice((page - 1) * size, page * size) }
}
