import { useEffect, useLayoutEffect, useRef, useState } from 'react'
import { Link, NavLink, useLocation, useNavigate } from 'react-router-dom'
import { Bookmark, ChevronDown, Film, House, Search, Tv, X } from 'lucide-react'
import { titlePath, selectTitles, normalize } from '../modules/catalog'
import { useCatalog } from '../hooks/useCatalog'

const routes = [
  { to: '/', label: 'Início', icon: House },
  { to: '/filmes', label: 'Filmes', icon: Film },
  { to: '/series', label: 'Séries', icon: Tv },
  { to: '/buscar', label: 'Buscar', icon: Search },
  { to: '/minha-lista', label: 'Minha lista', icon: Bookmark },
]
const discover = [
  { to: '/lancamentos', label: 'Lançamentos' },
  { to: '/proximas-estreias', label: 'Próximas estreias' },
]
function Explore() {
  const [open, setOpen] = useState(false)
  const ref = useRef<HTMLDivElement>(null)
  const location = useLocation()
  useEffect(() => {
    setOpen(false)
  }, [location])
  useEffect(() => {
    const close = (e: PointerEvent) => {
      if (!ref.current?.contains(e.target as Node)) setOpen(false)
    }
    document.addEventListener('pointerdown', close)
    return () => document.removeEventListener('pointerdown', close)
  }, [])
  return (
    <div
      className="genres mobile"
      ref={ref}
      onBlur={(e) => {
        if (!e.currentTarget.contains(e.relatedTarget)) setOpen(false)
      }}
      onKeyDown={(e) => {
        if (e.key === 'Escape' && open) {
          e.preventDefault()
          ref.current?.querySelector('button')?.focus()
          setOpen(false)
        }
      }}
    >
      <button
        className="inline-flex items-center gap-1.5"
        aria-expanded={open}
        onClick={() => setOpen(!open)}
      >
        Explorar <ChevronDown size={16} />
      </button>
      {open && (
        <div className="genre-options">
          {[
            ...discover,
            { to: '/catalogo', label: 'Catálogo e filtros' },
            { to: '/em-alta', label: 'Tendências' },
          ].map((r) => (
            <Link to={r.to} key={r.to}>
              {r.label}
            </Link>
          ))}
        </div>
      )}
    </div>
  )
}
function SearchBar() {
  const { pathname, search } = useLocation()
  const { titles } = useCatalog()
  const query = new URLSearchParams(search).get('q') ?? ''
  const [value, setValue] = useState(query)
  const [open, setOpen] = useState(false)
  const [index, setIndex] = useState(-1)
  const term = query
  const navigate = useNavigate()
  const input = useRef<HTMLInputElement>(null)
  const delay = useRef<number | undefined>(undefined)
  useLayoutEffect(() => {
    if (pathname !== '/buscar') {
      window.clearTimeout(delay.current)
      delay.current = undefined
      setOpen(false)
    }
    if (delay.current === undefined) {
      setValue(query)
      setIndex(-1)
    }
  }, [query, pathname])
  useEffect(() => () => window.clearTimeout(delay.current), [])
  useEffect(() => {
    if (pathname === '/buscar' && matchMedia('(max-width:979px)').matches) input.current?.focus()
  }, [pathname])
  const suggestions =
    term && value.trim() === term
      ? selectTitles(titles, '/buscar', new URLSearchParams({ q: term }), [])
          .sort(
            (a, b) =>
              Number(normalize(b.title).startsWith(normalize(term))) -
              Number(normalize(a.title).startsWith(normalize(term))),
          )
          .slice(0, 5)
      : []
  const visible = open && suggestions.length > 0
  function find(q: string) {
    const params = new URLSearchParams(pathname === '/buscar' ? search : '')
    params.delete('pagina')
    if (q) params.set('q', q)
    else params.delete('q')
    const location = '/buscar' + (params.size ? '?' + params : '')
    if (location !== pathname + search) navigate(location, { replace: pathname === '/buscar' })
    delay.current = undefined
  }
  function submit() {
    clearTimeout(delay.current)
    if (visible && suggestions[index]) {
      input.current?.blur()
      navigate(titlePath(suggestions[index]))
    } else find(value.trim())
    setOpen(false)
  }
  return (
    <form
      className="search"
      role="search"
      onBlur={(e) => {
        if (!e.currentTarget.contains(e.relatedTarget)) {
          setOpen(false)
          clearTimeout(delay.current)
          delay.current = undefined
        }
      }}
      onSubmit={(e) => {
        e.preventDefault()
        submit()
      }}
    >
      <button aria-label="Pesquisar">
        <Search size={20} />
      </button>
      <input
        ref={input}
        role="combobox"
        aria-autocomplete="list"
        aria-expanded={visible}
        aria-controls="suggestions"
        aria-activedescendant={visible && index >= 0 ? 'option-' + index : undefined}
        autoComplete="off"
        aria-label="Buscar filmes e séries"
        placeholder="Buscar filmes e séries"
        value={value}
        onFocus={() => setOpen(true)}
        onClick={() => setOpen(true)}
        onKeyDown={(e) => {
          if (e.key === 'Escape') {
            e.preventDefault()
            setOpen(false)
            input.current?.blur()
          }
          if (visible && ['ArrowDown', 'ArrowUp'].includes(e.key)) {
            e.preventDefault()
            const n = suggestions.length
            setIndex((i) => (e.key === 'ArrowDown' ? (i + 1) % n : i <= 0 ? n - 1 : i - 1))
          }
        }}
        onChange={(e) => {
          const next = e.target.value
          setValue(next)
          setIndex(-1)
          setOpen(true)
          clearTimeout(delay.current)
          delay.current = window.setTimeout(() => find(next.trim()), 300)
        }}
      />
      {value && (
        <button
          type="button"
          aria-label="Limpar busca"
          onClick={() => {
            clearTimeout(delay.current)
            setValue('')
            find('')
            input.current?.focus()
          }}
        >
          <X size={17} />
        </button>
      )}
      <ul id="suggestions" role="listbox" aria-label="Sugestões" hidden={!visible}>
        {suggestions.map((t, i) => (
          <li
            key={t.id}
            id={'option-' + i}
            role="option"
            aria-selected={index === i}
            onPointerDown={(e) => e.preventDefault()}
            onClick={() => {
              clearTimeout(delay.current)
              setOpen(false)
              input.current?.blur()
              navigate(titlePath(t))
            }}
          >
            <img src={t.poster} alt="" />
            <div>
              {t.title}
              <small>
                {t.kind === 'serie' ? 'Série' : 'Filme'}, {t.year}
              </small>
            </div>
          </li>
        ))}
      </ul>
    </form>
  )
}
export function Header() {
  const { pathname } = useLocation()
  const [solid, setSolid] = useState(window.scrollY > 24)
  useEffect(() => {
    function update() {
      setSolid(window.scrollY > 24)
    }
    window.addEventListener('scroll', update, { passive: true })
    return () => window.removeEventListener('scroll', update)
  }, [])
  const overlay = pathname === '/' || pathname.startsWith('/titulo/')
  return (
    <>
      <header
        className={
          (solid || !overlay ? 'solid ' : '') + (pathname === '/buscar' ? 'searching' : '')
        }
      >
        <div className="wrap top">
          <Link className="brand" to="/" aria-label="Piratao9, início">
            <img src="/logo.svg" width="132" height="40" alt="Piratao9" />
          </Link>
          <nav aria-label="Principal" className="desktop">
            {[...routes.slice(0, 3), ...discover].map(({ to, label }) => (
              <NavLink key={to} to={to}>
                {label}
              </NavLink>
            ))}
          </nav>
          <SearchBar />
          <NavLink to="/minha-lista" aria-label="Minha lista" className="saved">
            <Bookmark size={21} /> Minha lista
          </NavLink>
          <Explore />
        </div>
      </header>
      <nav aria-label="Navegação móvel" className="bottom mobile">
        {routes.map(({ to, label, icon: Icon }) => (
          <NavLink
            key={to}
            to={to}
            onClick={() => {
              if (to === '/buscar' && pathname === to)
                document.querySelector<HTMLInputElement>('.search input')?.focus()
            }}
          >
            <Icon size={21} />
            {label}
          </NavLink>
        ))}
      </nav>
    </>
  )
}
