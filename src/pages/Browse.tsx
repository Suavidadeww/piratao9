import { Ads } from '../ads/Ads'
import { useEffect } from 'react'
import { useLocation, useSearchParams, Link } from 'react-router-dom'
import { ChevronRight, ChevronLeft, SlidersHorizontal } from 'lucide-react'
import { useCatalog } from '../hooks/useCatalog'
import { getGenres, selectTitles, paginate, sections } from '../modules/catalog'
import { Poster } from '../components/Posters'
import { Notice } from '../components/States'
import type { Device } from '../hooks/useDevice'
export default function Browse() {
  const { pathname } = useLocation()
  const [query, set] = useSearchParams()
  const { titles, list, device, update } = useCatalog()
  const fixedKind = pathname === '/filmes' || pathname === '/series'
  const remembersOrder = ['/filmes', '/series', '/buscar', '/catalogo'].includes(pathname)
  const params = new URLSearchParams(query)
  if (remembersOrder && !params.has('ordem')) params.set('ordem', device.order)
  const results = selectTitles(titles, pathname, params, list, device)
  const { page, pages, items } = paginate(results, query.get('pagina'))
  const saved = pathname === '/minha-lista'
  const filter = (key: string, value: string) => {
    // A URL já reflete a última navegação mesmo durante a transição do React.
    const next = new URLSearchParams(window.location.search)
    next.delete('pagina')
    if (value) next.set(key, value)
    else next.delete(key)
    if (key === 'ordem' && remembersOrder) update({ order: value as Device['order'] })
    set(next)
  }
  useEffect(() => {
    window.scrollTo(0, 0)
  }, [page])
  function go(n: number) {
    const next = new URLSearchParams(window.location.search)
    if (n === 1) next.delete('pagina')
    else next.set('pagina', String(n))
    set(next)
    document.querySelector('main')?.focus({ preventScroll: true })
  }
  const reset = () => {
    if (remembersOrder) update({ order: '' })
    set({})
  }
  const years = [...new Set(titles.map((t) => t.year))].sort((a, b) => b - a)
  if (saved && !titles.some((t) => list.includes(t.id)))
    return (
      <Notice
        title="Sua lista está vazia"
        description="Use o marcador nos cartazes para salvar filmes e séries neste navegador."
      >
        <Link to="/catalogo" className="btn primary">
          Explorar catálogo
        </Link>
      </Notice>
    )
  return (
    <div className="page wrap">
      <div className="flex items-center flex-wrap justify-between gap-4 mb-6">
        <h1>{sections[pathname]}</h1>
        <span role="status" className="muted">
          {results.length === 1 ? '1 título' : results.length + ' títulos'}
        </span>
      </div>
      <div className="filters">
        <SlidersHorizontal className="accent" size={20} />
        {!fixedKind && (
          <select
            aria-label="Tipo de conteúdo"
            value={query.get('tipo') ?? ''}
            onChange={(e) => filter('tipo', e.target.value)}
          >
            <option value="">Filmes e séries</option>
            <option value="filme">Filmes</option>
            <option value="serie">Séries</option>
          </select>
        )}
        <select
          aria-label="Gênero"
          value={query.get('genero') ?? ''}
          onChange={(e) => filter('genero', e.target.value)}
        >
          <option value="">Gêneros</option>
          {getGenres(titles).map((g) => (
            <option key={g}>{g}</option>
          ))}
        </select>
        <select
          aria-label="Ano"
          value={query.get('ano') ?? ''}
          onChange={(e) => filter('ano', e.target.value)}
        >
          <option value="">Qualquer ano</option>
          {years.map((y) => (
            <option key={y}>{y}</option>
          ))}
        </select>
        <select
          aria-label="Avaliação mínima"
          value={query.get('nota') ?? ''}
          onChange={(e) => filter('nota', e.target.value)}
        >
          <option value="">Qualquer nota</option>
          {[9, 8, 7, 6, 5].map((n) => (
            <option key={n} value={n}>
              Nota {n} ou mais
            </option>
          ))}
        </select>
        <select
          aria-label="Ordenar por"
          value={params.get('ordem') ?? ''}
          onChange={(e) => filter('ordem', e.target.value)}
        >
          <option value="">Ordem padrão</option>
          <option value="ano">Mais recentes</option>
          <option value="nota">Melhor nota</option>
          <option value="nome">Nome de A a Z</option>
        </select>
        {results.length > 0 && (query.size > 0 || params.get('ordem')) && (
          <button className="reset" onClick={reset}>
            Limpar filtros
          </button>
        )}
      </div>
      {items.length ? (
        <div className="catalogueBody">
          <div className="posters">
            {items.map((t) => (
              <Poster key={t.id} item={t} resume={pathname === '/continuar'} />
            ))}
          </div>
          <Ads slot="sidebar" />
        </div>
      ) : (
        <Notice
          title="Nenhum título encontrado"
          description="Tente outro nome ou ajuste os filtros."
        >
          {query.size > 0 ? (
            <button className="btn glass" onClick={reset}>
              Limpar filtros
            </button>
          ) : (
            <Link to="/catalogo" className="btn primary">
              Explorar catálogo
            </Link>
          )}
        </Notice>
      )}
      {pathname === '/buscar' && items.length > 0 && <Ads slot="search" />}
      {pages > 1 && (
        <nav className="pagination" aria-label="Paginação">
          <button disabled={page <= 1} onClick={() => go(page - 1)} aria-label="Página anterior">
            <ChevronLeft />
          </button>
          {Array.from(
            { length: Math.min(pages, 5) },
            (_, i) => i + Math.max(1, Math.min(page - 2, pages - 4)),
          ).map((n) => (
            <button
              key={n}
              aria-label={'Página ' + n}
              aria-current={page === n ? 'page' : undefined}
              onClick={() => go(n)}
            >
              {n}
            </button>
          ))}
          <button disabled={page >= pages} onClick={() => go(page + 1)} aria-label="Próxima página">
            <ChevronRight />
          </button>
        </nav>
      )}
    </div>
  )
}
