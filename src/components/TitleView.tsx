import { useRef, useState, useEffect } from 'react'
import { Link } from 'react-router-dom'
import {
  ArrowLeft,
  Bookmark,
  BookmarkCheck,
  ChevronLeft,
  ChevronRight,
  Info,
  Play,
  Pause,
  Star,
} from 'lucide-react'
import { images } from '../modules/seo'
import type { Records } from '../types/database'
import type { Title } from '../types/title'
import { titlePath, upcoming, releaseLabel } from '../modules/catalog'
import { playable, playbackPath } from '../hooks/useDevice'
import { useCatalog } from '../hooks/useCatalog'
export function Rating({ title }: { title: Title }) {
  if (!title.score) return <span className="muted">Sem nota</span>
  return (
    <span
      className="rating"
      aria-label={'Nota ' + title.score.toFixed(1).replace('.', ',') + ' de 10'}
    >
      <Star size={17} fill="currentColor" />
      {title.score.toFixed(1).replace('.', ',')}
    </span>
  )
}
export function Save({ item, compact = false }: { item: Title; compact?: boolean }) {
  const { list, toggle } = useCatalog()
  const saved = list.includes(item.id)
  const Icon = saved ? BookmarkCheck : Bookmark
  const label = saved
    ? 'Remover ' + item.title + ' da lista'
    : 'Adicionar ' + item.title + ' à lista'
  return (
    <button
      className={compact ? 'mark' : 'icon save'}
      onClick={() => toggle(item)}
      aria-label={label}
      title={label}
      aria-pressed={saved}
    >
      <Icon size={compact ? 18 : 22} />
    </button>
  )
}
export function TitleView({
  items,
  detail = false,
}: {
  items: (Title & { banner?: Records['banners'] })[]
  detail?: boolean
}) {
  const [index, setIndex] = useState(0)
  const start = useRef<[number, number] | null>(null)
  const item = items[index % items.length]
  const [failed, setFailed] = useState('')
  const path = '/titulo/' + item.id
  const { device, update } = useCatalog()
  const video = !!(
    item.main_source ||
    item.video ||
    item.playable_ids?.length ||
    item.episodes.length
  )
  const current =
    video &&
    device.history.find(
      (p) => p.id === item.id && p.mode === 'assistir' && !p.finished && playable(item, p),
    )
  const [visible, setVisible] = useState(true)
  const [reading, setReading] = useState(false)
  const [hover, setHover] = useState(false)
  const section = useRef<HTMLElement>(null)
  const rotate = device.rotation ?? !window.matchMedia('(prefers-reduced-motion: reduce)').matches
  const many = items.length > 1
  const running = many && rotate && !reading && visible && !hover
  useEffect(() => {
    if (!many || !section.current) return
    const observer = new IntersectionObserver(([entry]) => setVisible(entry.isIntersecting))
    observer.observe(section.current)
    const reset = () =>
      setVisible(
        !document.hidden && !!section.current && section.current.getBoundingClientRect().bottom > 0,
      )
    document.addEventListener('visibilitychange', reset)
    return () => {
      observer.disconnect()
      document.removeEventListener('visibilitychange', reset)
    }
  }, [many])
  useEffect(() => {
    if (!running) return
    const timer = setTimeout(() => {
      if (!document.hidden) setIndex((i) => (i + 1) % items.length)
    }, 9000)
    return () => window.clearTimeout(timer)
  }, [running, items.length, index])
  const change = (delta: number) => setIndex((i) => (i + delta + items.length) % items.length)
  return (
    <section
      ref={section}
      onFocus={(e) =>
        setReading(e.target.matches(':focus-visible') && !e.target.classList.contains('rotation'))
      }
      onBlur={(e) => {
        if (!e.currentTarget.contains(e.relatedTarget)) setReading(false)
      }}
      className={'stage' + (detail ? ' detail' : '')}
      aria-label={detail ? 'Ficha do título' : 'Banner rotativo'}
      onTouchStart={(e) => {
        const t = e.touches[0]
        start.current = [t.clientX, t.clientY]
      }}
      onTouchEnd={(e) => {
        if (!start.current || !many) return
        const t = e.changedTouches[0],
          dx = t.clientX - start.current[0],
          dy = t.clientY - start.current[1]
        if (Math.abs(dx) > 60 && Math.abs(dx) > Math.abs(dy) * 2) change(dx < 0 ? 1 : -1)
        start.current = null
      }}
    >
      <div
        key={item.id}
        className={'scenery' + (item.id === '693134-dune-part-two' ? ' desert' : '')}
      >
        <picture>
          {item.banner?.mobile_image && (
            <source media="(max-width: 720px)" srcSet={item.banner.mobile_image} />
          )}
          <img
            src={item.backdrop}
            srcSet={images(item.backdrop, true)}
            sizes="100vw"
            width="1440"
            height="810"
            fetchPriority="high"
            alt=""
            onError={(e) => {
              e.currentTarget.hidden = true
            }}
          />
        </picture>
      </div>
      <div className="wrap feature">
        <div
          className="copy"
          aria-live={running ? 'off' : 'polite'}
          onPointerEnter={(e) => {
            if (e.pointerType === 'mouse') setHover(true)
          }}
          onPointerLeave={() => setHover(false)}
        >
          {detail && (
            <Link className="backLink" to="/">
              <ArrowLeft size={17} /> Início
            </Link>
          )}
          <h1>
            {item.logo && failed !== item.logo ? (
              <img
                className="title-art"
                src={item.logo}
                srcSet={images(item.logo)}
                sizes="360px"
                width="360"
                height="84"
                onError={() => setFailed(item.logo ?? '')}
                alt={item.title}
              />
            ) : (
              item.title
            )}
          </h1>
          <div className="facts">
            <Rating title={item} />
            <span>{upcoming(item) ? 'Estreia em ' + releaseLabel(item) : item.year}</span>
            <span>{item.duration}</span>
            {item.age !== 'ND' && (
              <span className="age" aria-label={item.age === 'L' ? 'Livre' : item.age + ' anos'}>
                {item.age}
              </span>
            )}
            <span className="categories">{item.genres.join(', ')}</span>
          </div>
          <p className="synopsis">
            {detail || item.synopsis.length <= 170
              ? item.synopsis
              : item.synopsis.slice(0, 167).replace(/\s+\S*$/, '') + '…'}
          </p>
          <div className="actions">
            {(video || item.trailer) && (
              <Link
                to={current ? playbackPath(current) : path + (video ? '/assistir' : '/trailer')}
                className="btn primary"
              >
                <Play size={19} fill="currentColor" />
                {current ? 'Continuar' : video ? 'Assistir' : 'Assistir trailer'}
              </Link>
            )}
            {!detail && (
              <Link to={titlePath(item)} className="btn glass">
                <Info size={20} />
                Ver detalhes
              </Link>
            )}
            {detail && video && item.trailer && (
              <Link to={path + '/trailer'} className="btn glass">
                <Play size={18} />
                Trailer
              </Link>
            )}
            {item.banner?.cta && item.banner.destination && (
              <a
                className="btn glass"
                href={item.banner.destination}
                rel="noopener noreferrer"
                target="_blank"
              >
                {item.banner.cta}
              </a>
            )}
            <Save item={item} />
          </div>
        </div>
        {many && (
          <div className="switcher">
            <button
              className="rotation"
              aria-label={rotate ? 'Pausar rotação' : 'Ativar rotação'}
              onClick={() => {
                update({ rotation: !rotate })
                setReading(false)
              }}
            >
              {rotate ? (
                <Pause size={15} fill="currentColor" />
              ) : (
                <Play size={15} fill="currentColor" />
              )}
            </button>
            <div className="flex">
              {items.map((film, i) => (
                <button
                  key={film.id}
                  aria-label={'Destacar ' + film.title}
                  aria-pressed={index === i}
                  onClick={() => setIndex(i)}
                  className="dot"
                >
                  <span />
                </button>
              ))}
            </div>
            <div className="arrows flex gap-3">
              <button className="icon" aria-label="Destaque anterior" onClick={() => change(-1)}>
                <ChevronLeft />
              </button>
              <button className="icon" aria-label="Próximo destaque" onClick={() => change(1)}>
                <ChevronRight />
              </button>
            </div>
          </div>
        )}
      </div>
    </section>
  )
}
