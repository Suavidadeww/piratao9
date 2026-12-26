import { useEffect, useRef, useState } from 'react'
import { Link } from 'react-router-dom'
import { ChevronRight, ChevronLeft, Film, Play, SlidersHorizontal } from 'lucide-react'
import { images } from '../modules/seo'
import type { LucideIcon } from 'lucide-react'
import type { Title } from '../types/title'
import { Save, Rating } from './TitleView'
import { playable, playbackPath } from '../hooks/useDevice'
import { useCatalog } from '../hooks/useCatalog'
import { titlePath, releaseLabel, upcoming } from '../modules/catalog'

export function Poster({ item, resume = false }: { item: Title; resume?: boolean }) {
  const [broken, setBroken] = useState(false)
  const { device } = useCatalog()
  const current =
    resume && device.history.find((p) => p.id === item.id && !p.finished && playable(item, p))
  return (
    <article className="card">
      <Link to={current ? playbackPath(current) : titlePath(item)}>
        <div className="cover">
          {broken ? (
            <Film />
          ) : (
            <img
              loading="lazy"
              decoding="async"
              src={item.poster}
              srcSet={images(item.poster)}
              sizes="(max-width:600px) 42vw, (max-width:1024px) 24vw, 240px"
              width="500"
              height="750"
              fetchPriority="low"
              alt=""
              onError={() => setBroken(true)}
            />
          )}
          {current && (
            <>
              <Play className="play-overlay" fill="currentColor" />
              <progress value={current.seconds} max={current.duration} aria-label="Progresso" />
            </>
          )}
        </div>
        <h3>{item.title}</h3>
        {current && (
          <p className="muted text-sm">
            {current.mode === 'trailer'
              ? 'Trailer'
              : (item.episodes[current.episode]?.title ?? 'Filme')}{' '}
            • {Math.ceil((current.duration - current.seconds) / 60)} min restantes
          </p>
        )}
        <div className="caption flex flex-wrap items-center gap-x-3">
          <Rating title={item} />
          <span>{upcoming(item) ? releaseLabel(item) : item.year}</span>
          <span>{item.kind === 'serie' ? 'Série' : 'Filme'}</span>
        </div>
      </Link>
      <Save compact item={item} />
    </article>
  )
}
export function Shelf({
  heading,
  icon: Icon,
  to,
  items,
  empty,
  hint,
}: {
  heading: string
  icon: LucideIcon
  to: string
  items: Title[]
  empty?: string
  hint?: string
}) {
  const row = useRef<HTMLDivElement>(null)
  const [edges, setEdges] = useState({ start: true, end: true })
  useEffect(() => {
    const el = row.current
    if (!el) return
    const check = () =>
      setEdges({
        start: el.scrollLeft < 3,
        end: el.scrollLeft + el.clientWidth >= el.scrollWidth - 3,
      })
    const observer = new ResizeObserver(check)
    observer.observe(el)
    el.addEventListener('scroll', check, { passive: true })
    check()
    return () => {
      observer.disconnect()
      el.removeEventListener('scroll', check)
    }
  }, [items.length])
  function shift(direction: number) {
    const el = row.current
    if (!el) return
    const width =
      (el.firstElementChild?.getBoundingClientRect().width ?? 0) +
      parseFloat(getComputedStyle(el).columnGap)
    const page = Math.max(1, Math.floor(el.clientWidth / width))
    el.scrollBy({
      left: direction * width * page,
      behavior: matchMedia('(prefers-reduced-motion: reduce)').matches ? 'instant' : 'smooth',
    })
  }
  if (!items.length && !empty) return null
  return (
    <section className="shelf wrap" aria-label={heading}>
      <div className="shelf-heading">
        <h2 className="flex items-center gap-2.5">
          <Icon className="accent" strokeWidth={2.2} />
          {heading}
        </h2>
        <div className="tools">
          {to === '/destaques' && (
            <Link to="/catalogo" className="filter-link" aria-label="Filtros do catálogo">
              <SlidersHorizontal size={17} />
              <span>Filtros</span>
            </Link>
          )}
          {items.length > 0 && (
            <Link className="all" to={to}>
              {heading.startsWith('Séries') ||
              heading.startsWith('Próximas') ||
              heading === 'Tendências'
                ? 'Ver todas'
                : 'Ver todos'}
              <ChevronRight size={16} />
            </Link>
          )}
          {!(edges.start && edges.end) && (
            <div className="scroll-buttons">
              <button
                disabled={edges.start}
                aria-label={'Voltar em ' + heading}
                onClick={() => shift(-1)}
              >
                <ChevronLeft size={18} />
              </button>
              <button
                disabled={edges.end}
                aria-label={'Avançar em ' + heading}
                onClick={() => shift(1)}
              >
                <ChevronRight size={18} />
              </button>
            </div>
          )}
        </div>
      </div>
      {hint && items.length > 0 && <p className="hint muted">{hint}</p>}
      {items.length ? (
        <div
          className="posters strip"
          ref={row}
          onKeyDown={(e) => {
            if (
              e.altKey ||
              e.ctrlKey ||
              e.metaKey ||
              !['ArrowLeft', 'ArrowRight', 'Home', 'End'].includes(e.key)
            )
              return
            const active = (e.target as HTMLElement).closest('article')
            if (!active) return
            const next =
              e.key === 'Home'
                ? row.current?.firstElementChild
                : e.key === 'End'
                  ? row.current?.lastElementChild
                  : e.key === 'ArrowLeft'
                    ? active.previousElementSibling
                    : active.nextElementSibling
            e.preventDefault()
            next
              ?.querySelector<HTMLElement>(e.target instanceof HTMLButtonElement ? 'button' : 'a')
              ?.focus()
          }}
        >
          {items.slice(0, 12).map((item) => (
            <Poster key={item.id} item={item} resume={to === '/continuar'} />
          ))}
        </div>
      ) : (
        <p className="empty-row">
          {empty} <Link to="/catalogo">Explorar catálogo</Link>
        </p>
      )}
    </section>
  )
}
