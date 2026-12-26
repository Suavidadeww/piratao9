import './csp'
import { lazy, Suspense, StrictMode } from 'react'
import { createRoot } from 'react-dom/client'
import { BrowserRouter, Link, Route, Routes, useLocation } from 'react-router-dom'
import { LockKeyhole } from 'lucide-react'
import { Catalog, useCatalogState, useCatalog } from './hooks/useCatalog'
import { useNavigation } from './hooks/useNavigation'
import { Header } from './components/Header'
import { Loading, Notice } from './components/States'
import { configured } from './services/public'
import { sections } from './modules/catalog'
import { CustomLinks } from './components/CustomLinks'
import { Branding, useSettings } from './components/Publishing'
import { policies, metadata } from './modules/seo'
import { Device } from './components/Device'
import { useEffect } from 'react'
import { Ads } from './ads/Ads'
import { ConsentGuard } from './ads/Consent'
import Home from './pages/Home'
const Browse = lazy(() => import('./pages/Browse'))
const Details = lazy(() => import('./pages/Details'))
const Legal = lazy(() => import('./pages/Legal'))
import './styles.css'
import './discovery.css'
const Admin = lazy(() => import('./pages/Admin'))
function PublicRoutes() {
  const { status, titles, reload } = useCatalog()
  const { pathname } = useLocation()
  if (Object.hasOwn(policies, pathname)) return <Legal path={pathname as keyof typeof policies} />
  if (pathname === '/creditos')
    return (
      <div className="page wrap space-y-4">
        <h1>Créditos</h1>
        <p>
          Guia de episódios do catálogo de desenvolvimento adaptado de{' '}
          <a className="underline" href="https://www.tvmaze.com/">
            TVmaze
          </a>{' '}
          sob{' '}
          <a className="underline" href="https://creativecommons.org/licenses/by-sa/4.0/">
            CC BY-SA
          </a>
          .
        </p>
        <img src="/tmdb.svg" width="100" alt="TMDB" />
        <p lang="en">This product uses the TMDB API but is not endorsed or certified by TMDB.</p>
        <p>
          O uso comercial depende de{' '}
          <a href="https://developer.themoviedb.org/docs/faq" className="underline">
            licenciamento pelo TMDB
          </a>
          . Os metadados não concedem direitos de reprodução.
        </p>
        <p>
          As notas, os cartazes, as artes dos títulos e os dados do catálogo inicial têm como fonte{' '}
          <a href="https://www.themoviedb.org/" className="underline">
            The Movie Database (TMDB)
          </a>
          . Este produto não é endossado nem certificado pelo TMDB.
        </p>
        <p>
          A imagem de destaque de Duna vem de{' '}
          <a
            className="underline"
            href="https://hdqwalls.com/wallpaper/3440x1440/timothee-chalamet-as-paul-atreides-in-dune-2"
          >
            HDQWalls
          </a>
          . As datas previstas seguem o{' '}
          <a href="https://cineart.com.br/em-breve" className="underline">
            calendário da Cineart
          </a>{' '}
          e podem mudar. As imagens e os trailers pertencem aos respectivos titulares.
        </p>
      </div>
    )
  if (import.meta.env.PROD && !configured)
    return (
      <Notice
        title="Catálogo indisponível"
        description="O catálogo ainda não foi conectado ao Supabase."
      >
        <Link className="btn glass" to="/creditos">
          Créditos
        </Link>
      </Notice>
    )
  if (status === 'loading') return <Loading />
  if (status === 'error')
    return (
      <Notice
        title="Não foi possível carregar o catálogo"
        description="Verifique a conexão e tente de novo."
      >
        <button className="btn primary" onClick={reload}>
          Tentar novamente
        </button>
      </Notice>
    )
  if (!titles.length)
    return (
      <Notice title="Catálogo vazio" description="Ainda não há títulos publicados.">
        <button className="btn glass" onClick={reload}>
          Atualizar
        </button>
      </Notice>
    )
  return (
    <Routes>
      <Route path="/" element={<Home />} />
      {Object.keys(sections).map((p) => (
        <Route key={p} path={p} element={<Browse />} />
      ))}
      <Route path="/titulo/:id/:slug/assistir" element={<Details mode="assistir" />} />
      <Route path="/titulo/:id/:slug/trailer" element={<Details mode="trailer" />} />
      <Route path="/titulo/:id/:slug" element={<Details />} />
      <Route path="/titulo/:id" element={<Details />} />
      <Route path="/titulo/:id/trailer" element={<Details mode="trailer" />} />
      <Route path="/titulo/:id/assistir" element={<Details mode="assistir" />} />
      <Route path="*" element={<Notice title="Página não encontrada" />} />
    </Routes>
  )
}
function App() {
  const state = useCatalogState()
  const settings = useSettings()
  const location = useLocation()
  useNavigation()
  useEffect(() => {
    const path = location.pathname
    if (path.startsWith('/titulo/') && state.status === 'loading') return
    const item = path.startsWith('/titulo/')
      ? state.titles.find((t) => t.id === path.split('/')[2])
      : undefined
    const meta = metadata(
      import.meta.env.VITE_SITE_URL?.replace(/\/$/, '') || window.location.origin,
      path,
      item,
      settings,
    )
    function put(selector: string, tag: string, attrs: Record<string, string>) {
      const node =
        document.head.querySelector(selector) ??
        document.head.appendChild(document.createElement(tag))
      for (const [key, value] of Object.entries(attrs)) node.setAttribute(key, value)
    }
    document.title = meta.title
    put('meta[name="description"]', 'meta', { name: 'description', content: meta.description })
    put('meta[name=robots]', 'meta', {
      name: 'robots',
      content: meta.index && !location.search ? 'index,follow' : 'noindex,nofollow',
    })
    put('link[rel=canonical]', 'link', { rel: 'canonical', href: meta.canonical })
    for (const [key, value] of Object.entries(meta.tags))
      put('meta[property="' + key + '"]', 'meta', { property: key, content: value })
    document.getElementById('structured')?.remove()
    if (meta.structured) {
      const node = document.createElement('script')
      node.type = 'application/ld+json'
      node.id = 'structured'
      node.textContent = JSON.stringify(meta.structured)
      document.head.appendChild(node)
    }
  }, [settings, state.status, state.titles, location.pathname, location.search])
  return (
    <Catalog.Provider value={state}>
      <a href="#conteudo" className="skip">
        Pular para o conteúdo
      </a>
      <Header />
      <main id="conteudo" tabIndex={-1}>
        {location.pathname === '/admin' ? (
          <Suspense fallback={<Loading />}>
            <Admin />
          </Suspense>
        ) : (
          <Suspense fallback={<Loading />}>
            <PublicRoutes />
          </Suspense>
        )}
        {location.pathname !== '/admin' && !location.pathname.startsWith('/titulo/') && (
          <CustomLinks key={location.pathname} />
        )}
      </main>
      <ConsentGuard />
      {state.status === 'ready' &&
        state.titles.length > 0 &&
        (location.pathname === '/' ||
          Object.hasOwn(sections, location.pathname) ||
          location.pathname.startsWith('/titulo/')) && (
          <Ads key={location.pathname} slot="footer" />
        )}
      <Branding settings={settings} />
      <footer className="wrap flex flex-wrap justify-between items-center gap-5">
        <Link to="/" aria-label="Piratao9">
          <img src="/logo.svg" width="120" height="36" alt="Piratao9" />
        </Link>
        <Link to="/creditos">Créditos</Link>
        {Object.entries(policies).map(([path, name]) => (
          <Link key={path} to={path}>
            {name}
          </Link>
        ))}
        <Link reloadDocument className="inline-flex items-center gap-2" to="/admin">
          <LockKeyhole size={15} />
          Administração
        </Link>
        <Device />
      </footer>
      <div role="status" className={state.message ? 'toast' : 'sr-only'}>
        {state.message}
      </div>
    </Catalog.Provider>
  )
}
createRoot(document.getElementById('root')!).render(
  <StrictMode>
    <BrowserRouter>
      <App />
    </BrowserRouter>
  </StrictMode>,
)
