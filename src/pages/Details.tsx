import { images } from '../modules/seo'
import { useEffect, useRef, useState } from 'react'
import { Link, useParams, useSearchParams } from 'react-router-dom'
import {
  ArrowLeft,
  Bookmark,
  BookmarkCheck,
  CheckCircle,
  Clapperboard,
  ExternalLink,
  Flag,
  Play,
  Share2,
  SkipForward,
  X,
} from 'lucide-react'
import { useCatalog } from '../hooks/useCatalog'
import { Ads } from '../ads/Ads'
import { Playback } from '../components/Playback'
import { Player } from '../components/Player'
import { Rating } from '../components/TitleView'
import { Shelf } from '../components/Posters'
import { Loading, Notice } from '../components/States'
import { configured, database } from '../services/public'
import { guide, code } from '../services/guide'
import { titlePath, upcoming, releaseLabel } from '../modules/catalog'
import type { Title, Episode } from '../types/title'
import { CustomLinks } from '../components/CustomLinks'
import './details.css'

function Report({ item, player }: { item: Title; player?: string }) {
  const ref = useRef<HTMLDialogElement>(null)
  const [msg, set] = useState('')
  const [busy, wait] = useState(false)
  return (
    <>
      <button
        className="icon"
        title={player ? 'Reportar player' : 'Reportar problema'}
        aria-label={player ? 'Reportar player' : 'Reportar problema'}
        onClick={() => {
          set('')
          ref.current?.showModal()
        }}
      >
        <Flag size={19} />
      </button>
      <dialog
        className="report"
        ref={ref}
        aria-label={player ? 'Reportar player' : 'Reportar problema'}
      >
        <form
          className="form grid gap-4"
          onSubmit={async (e) => {
            e.preventDefault()
            const f = e.currentTarget
            const description = String(new FormData(f).get('description')).trim()
            if (description.length < 3) return set('Descreva o problema com mais detalhes.')
            if (!configured) return set('Envio indisponível neste ambiente sem Supabase.')
            wait(true)
            try {
              const { error } = await database().rpc('send_report', {
                source_id: player ?? null,
                reason: player ? 'reproducao' : String(new FormData(f).get('reason')),
                slug: item.id,
                description,
              })
              if (error) throw error
              f.reset()
              set('Relato enviado. Obrigado!')
            } catch {
              set('Falha no envio. Tente novamente mais tarde.')
            } finally {
              wait(false)
            }
          }}
        >
          <div className="flex justify-between items-center">
            <h2>Reportar problema</h2>
            <button
              type="button"
              aria-label="Fechar"
              className="icon"
              onClick={() => ref.current?.close()}
            >
              <X />
            </button>
          </div>
          <label>
            {item.title}
            {!player && (
              <select name="reason" aria-label="Motivo">
                <option value="reproducao">Problema de reprodução</option>
                <option value="indisponivel">Conteúdo indisponível</option>
                <option value="remocao">Solicitar remoção</option>
                <option value="outro">Outro</option>
              </select>
            )}
            <textarea
              name="description"
              required
              minLength={3}
              maxLength={2000}
              rows={4}
              placeholder="O que aconteceu?"
            />
          </label>
          <p role="status">{msg}</p>
          <button className="btn primary" disabled={busy}>
            Enviar relato
          </button>
        </form>
      </dialog>
    </>
  )
}
export default function Details({ mode }: { mode?: 'assistir' | 'trailer' }) {
  const { id } = useParams()
  const { titles } = useCatalog()
  const item = titles.find((t) => t.id === id)
  return item ? (
    <Sheet key={id} item={item} mode={mode} />
  ) : (
    <Notice title="Título não encontrado" />
  )
}
function Sheet({ item, mode }: { item: Title; mode?: 'assistir' | 'trailer' }) {
  const { titles, visit, device, update, list, toggle } = useCatalog()
  const [query] = useSearchParams()
  const [rows, setRows] = useState<Episode[]>([])
  const [failed, fail] = useState(false)
  const series = item.kind === 'serie'
  const [loading, load] = useState(series)
  const [selected, select] = useState<number>()
  const [msg, set] = useState('')
  const id = item.id,
    path = '/titulo/' + id
  const counted = useRef(false)
  useEffect(() => {
    if (!counted.current) {
      visit(id)
      if (configured)
        void database()
          .rpc('record_event', { target: id, action: 'view' })
          .then(() => {})
      counted.current = true
    }
    if (!series) return
    let live = true
    guide(item)
      .then((r) => {
        if (live) setRows(r)
      })
      .catch(() => {
        if (live) fail(true)
      })
      .finally(() => {
        if (live) load(false)
      })
    return () => {
      live = false
    }
  }, [item, id, visit, series])
  const playable = rows.filter((e) => e.url)
  const watched = (e: Episode) => !!device.watched[id + '/' + code(e)]
  const current = device.history.find(
    (p) =>
      p.id === id &&
      p.mode === 'assistir' &&
      !p.finished &&
      (!series || playable.some((e) => code(e) === p.episode)),
  )
  const first =
    playable.find((e) => code(e) === current?.episode) ??
    playable.find((e) => !watched(e)) ??
    playable[0]
  const season = selected ?? first?.season ?? rows[0]?.season
  const play = (ep?: Episode) => path + '/assistir' + (ep ? '?episodio=' + code(ep) : '')
  const saved = list.includes(id)
  const source = item.main_source ?? item.video
  if (mode) {
    if (mode === 'assistir' && loading) return <Loading />
    const trailer = mode === 'trailer'
    const ep = trailer
      ? undefined
      : query.has('episodio')
        ? playable.find((e) => code(e) === Number(query.get('episodio')))
        : first
    const src = trailer ? item.trailer : (ep?.url ?? (query.has('episodio') ? null : source))
    const next = ep ? playable[playable.indexOf(ep) + 1] : undefined
    return (
      <div className="page wrap">
        <Link className="backLink" to={titlePath(item)}>
          <ArrowLeft size={18} />
          Voltar aos detalhes
        </Link>
        <h1 className="my-4">
          {trailer ? 'Trailer de ' : ''}
          {item.title}
          {ep && ' — ' + ep.title}
        </h1>
        {!trailer && (!query.has('episodio') || ep) ? (
          <Playback
            key={ep?.id ?? id}
            item={item}
            ep={ep}
            report={(player) => <Report item={item} player={player} />}
          />
        ) : src ? (
          <Player
            key={mode + src + ep?.id}
            item={item}
            mode={mode}
            src={src}
            episode={ep ? code(ep) : 0}
          />
        ) : (
          <Notice title="Vídeo indisponível" />
        )}

        {next && (
          <Link className="btn primary mt-4 w-fit" to={play(next)}>
            <SkipForward />
            Próximo episódio · {next.title}
          </Link>
        )}
        {trailer && src && (
          <a
            className="backLink mt-4"
            target="_blank"
            rel="noopener"
            href={'https://www.youtube.com/watch?v=' + src}
          >
            Abrir no YouTube <ExternalLink size={17} />
          </a>
        )}
        <CustomLinks item={item} episode={ep?.id} />
        <Ads slot="player" />
      </div>
    )
  }
  const score = (t: Title) =>
    t.genres.filter((g) => item.genres.includes(g)).length * 10 +
    (t.kind === item.kind ? 2 : 0) +
    t.score / 10
  const related = titles
    .filter((t) => t.id !== id && score(t) >= 10)
    .sort((a, b) => score(b) - score(a))
    .slice(0, 16)
  const url = new URL(titlePath(item), location.origin).href
  async function share() {
    try {
      if (navigator.share) await navigator.share({ title: item.title, url })
      else {
        await navigator.clipboard.writeText(url)
        set('Link copiado!')
      }
    } catch (e) {
      if (!(e instanceof Error && e.name === 'AbortError')) window.prompt('Copie o link', url)
    }
  }
  return (
    <>
      <section className="cinema detail" aria-label="Ficha do título">
        <img
          className="panorama"
          src={item.backdrop}
          srcSet={images(item.backdrop, true)}
          sizes="100vw"
          fetchPriority="high"
          alt=""
        />
        <div className="wrap dossier">
          <img
            className="oneSheet"
            src={item.poster}
            srcSet={images(item.poster)}
            sizes="(max-width:760px) 28vw, 300px"
            width="500"
            height="750"
            alt={'Capa de ' + item.title}
            onError={(e) => {
              e.currentTarget.src = '/sem-imagem.svg'
            }}
          />
          <div className="identity">
            <div className="eyebrow">
              {series ? 'Série' : 'Filme'} <i />{' '}
              {upcoming(item)
                ? 'Estreia em ' + releaseLabel(item)
                : item.release_status || 'Lançado'}
            </div>
            <h1>{item.title}</h1>
            <p className="original" title="Título original">
              {item.original_title || item.title}
            </p>
            <div className="facts">
              <Rating title={item} />
              <span>{item.year}</span>
              <span className="age">{item.age === 'ND' ? 'Não classificado' : item.age}</span>
              {item.duration}
            </div>
          </div>
          <div className="movieCopy">
            <div className="chips">
              {item.genres.map((g) => (
                <Link key={g} to={'/catalogo?genero=' + encodeURIComponent(g)}>
                  {g}
                </Link>
              ))}
            </div>
            <p className="plot">{item.synopsis}</p>
            <div className="movieActions">
              {(first || source) && (
                <Link className="btn primary" to={play(first)}>
                  <Play fill="currentColor" size={18} />
                  {current
                    ? 'Continuar assistindo'
                    : first && playable[0] !== first
                      ? 'Próximo episódio'
                      : 'Assistir agora'}
                </Link>
              )}
              {item.trailer && (
                <Link
                  className={'btn ' + (first || source ? 'glass' : 'primary')}
                  to={path + '/trailer'}
                >
                  <Play fill="currentColor" size={18} />
                  Assistir trailer
                </Link>
              )}
              <button
                className="btn glass"
                onClick={() => toggle(item)}
                aria-pressed={saved}
                aria-label={saved ? 'Remover da minha lista' : 'Adicionar à minha lista'}
              >
                {saved ? <BookmarkCheck size={19} /> : <Bookmark size={19} />}Minha lista
              </button>
              <button
                className="icon"
                aria-label="Compartilhar"
                title="Compartilhar"
                onClick={share}
              >
                <Share2 size={19} />
              </button>
              <Report item={item} />
            </div>
            <div className="flex flex-wrap gap-4 mt-3 text-sm">
              <a
                href={'https://wa.me/?text=' + encodeURIComponent(item.title + ' ' + url)}
                target="_blank"
                rel="noopener noreferrer"
                className="backLink"
              >
                WhatsApp <ExternalLink size={14} />
              </a>
              <a
                href={'https://www.facebook.com/sharer/sharer.php?u=' + encodeURIComponent(url)}
                target="_blank"
                rel="noopener noreferrer"
                className="backLink"
              >
                Facebook <ExternalLink size={14} />
              </a>
            </div>
            {msg && <p role="status">{msg}</p>}
            <CustomLinks item={item} />
            <div className="byline">
              {!!item.directors?.length && (
                <p>
                  <strong>Direção</strong>
                  {item.directors.slice(0, 6).join(', ')}
                </p>
              )}
              {!!item.cast_names?.length && (
                <p>
                  <strong>Elenco</strong>
                  {item.cast_names.slice(0, 6).join(', ')}
                </p>
              )}
              {!!item.platforms?.length && (
                <p>
                  <strong>Onde assistir</strong>
                  {item.platforms.map((p) => (
                    <a
                      className="underline mr-4"
                      key={p.url}
                      href={p.url}
                      target="_blank"
                      rel="noopener noreferrer"
                    >
                      {p.name} ↗
                    </a>
                  ))}
                </p>
              )}
            </div>
          </div>
        </div>
      </section>
      {series && (
        <section className="wrap mb-10">
          <div className="flex items-center flex-wrap justify-between gap-3 mb-4">
            <h2>Episódios</h2>
            {!!rows.length && (
              <select
                aria-label="Temporada"
                value={season}
                onChange={(e) => select(Number(e.target.value))}
              >
                {[...new Set(rows.map((e) => e.season))].map((n) => (
                  <option key={n} value={n}>
                    {n ? 'Temporada ' + n : 'Especiais'}
                  </option>
                ))}
              </select>
            )}
          </div>
          {loading ? (
            <p>Carregando episódios…</p>
          ) : failed ? (
            <button className="btn glass" onClick={() => location.reload()}>
              Recarregar episódios
            </button>
          ) : (
            !rows.length && <p className="muted">Nenhum episódio publicado.</p>
          )}
          {rows
            .filter((e) => e.season === season)
            .map((e) => {
              const done = watched(e),
                key = id + '/' + code(e)
              const info = (
                <>
                  <img
                    loading="lazy"
                    src={e.still || item.backdrop}
                    onError={(ev) => {
                      if (ev.currentTarget.getAttribute('src') !== item.backdrop)
                        ev.currentTarget.src = item.backdrop
                    }}
                    alt=""
                  />
                  <div>
                    <small>
                      T{e.season} E{e.number}
                      {e.runtime ? ' · ' + e.runtime + ' min' : ''}
                      {e.air_date
                        ? ' · ' + new Date(e.air_date + 'T12:00').toLocaleDateString('pt-BR')
                        : ''}
                    </small>
                    <h3>{e.title}</h3>
                    <p>{e.synopsis}</p>
                    {e.url ? (
                      <span className="inline-flex items-center gap-2">
                        <Play size={15} />
                        {current?.episode === code(e) ? 'Continuar' : 'Assistir'}
                      </span>
                    ) : (
                      <small>Sem reprodução disponível</small>
                    )}
                  </div>
                </>
              )
              return (
                <div className="episode" key={e.id}>
                  {e.url ? <Link to={play(e)}>{info}</Link> : <div>{info}</div>}
                  <button
                    className="icon"
                    aria-pressed={done}
                    aria-label={(done ? 'Desmarcar' : 'Marcar') + ' como assistido · ' + e.title}
                    title={done ? 'Assistido' : 'Marcar como assistido'}
                    onClick={() =>
                      update({
                        watched: { ...device.watched, [key]: !done },
                        history: device.history.filter(
                          (p) => p.id !== id || p.mode !== 'assistir' || p.episode !== code(e),
                        ),
                      })
                    }
                  >
                    <CheckCircle size={21} />
                  </button>
                </div>
              )
            })}
        </section>
      )}
      <Ads slot="details" />
      <Shelf
        heading="Você também pode gostar"
        icon={Clapperboard}
        items={related}
        to={'/catalogo?genero=' + encodeURIComponent(item.genres[0])}
      />
    </>
  )
}
