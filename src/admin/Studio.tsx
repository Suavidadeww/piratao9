import { useState, useEffect } from 'react'
import {
  LayoutDashboard,
  Film,
  Tv,
  Layers,
  ListVideo,
  MonitorPlay,
  Clapperboard,
  MousePointer2,
  Image,
  Megaphone,
  Building2,
  Settings,
  Flag,
  History,
  Mail,
  LogOut,
  Plus,
  Download,
  Search,
  Pencil,
  Trash2,
  Play,
} from 'lucide-react'
import type { Records } from '../types/database'
import type { Title } from '../types/title'
import { normalize } from '../modules/catalog'
import { database } from '../services/client'
import { allowed, cleared } from '../services/sources'
import { Engine } from '../components/Playback'
import Importer from '../components/Importer'
import {
  all,
  modules,
  keys,
  states,
  fields,
  initial,
  readForm,
  reasons,
  type Table,
  type Row,
  type Options,
  type Asset,
} from './schema'
import './studio.css'
const icons = [
  LayoutDashboard,
  Film,
  Tv,
  Layers,
  ListVideo,
  MonitorPlay,
  Clapperboard,
  MousePointer2,
  Image,
  Megaphone,
  Building2,
  Settings,
  Flag,
  History,
  Mail,
]
const pages = { dashboard: 'Dashboard', ...modules }
type Props = {
  titles: Title[]
  refresh: () => void
  edit: (t: Title | null, series: boolean) => void
}
const label = (map: Options, key: unknown) => map[String(key)] ?? String(key ?? '')
const date = (v: unknown) => new Date(String(v)).toLocaleString('pt-BR')
function Dashboard({ titles, edit }: Props) {
  const [metrics, set] = useState<{
    counts: number[]
    top: { id: string; views: number }[]
    logs: Row[]
  }>()
  const [error, fail] = useState(false)
  useEffect(() => {
    const db = database()
    const count = async (q: PromiseLike<{ count: number | null; error: unknown }>) => {
      const r = await q
      if (r.error) throw r.error
      return r.count ?? 0
    }
    const opts = { count: 'exact', head: true } as const
    void Promise.all([
      Promise.all([
        count(db.from('episodes').select('id', opts)),
        count(db.from('analytics_events').select('id', opts).eq('event', 'view')),
        count(
          db
            .from('content_reports')
            .select('id', opts)
            .not('player_id', 'is', null)
            .eq('resolved', false),
        ),
        count(db.from('analytics_events').select('id', opts).eq('event', 'click')),
      ]),
      db
        .from('top_titles')
        .select('*')
        .order('views', { ascending: false })
        .limit(5)
        .throwOnError(),
      db
        .from('admin_audit_logs')
        .select('*')
        .order('created_at', { ascending: false })
        .limit(5)
        .throwOnError(),
    ])
      .then(([counts, top, logs]) => set({ counts, top: top.data ?? [], logs: logs.data ?? [] }))
      .catch(() => fail(true))
  }, [])
  const nums = [
    titles.filter((t) => t.kind === 'filme').length,
    titles.filter((t) => t.kind === 'serie').length,
    ...(metrics?.counts ?? []),
  ]
  return (
    <>
      <div className="stats">
        {[
          'Filmes',
          'Séries',
          'Episódios',
          'Visualizações',
          'Players reportados',
          'Cliques em anúncios',
        ].map((s, i) => {
          const Icon = [Film, Tv, ListVideo, MonitorPlay, Flag, MousePointer2][i]
          return (
            <div key={s}>
              <Icon size={20} />
              <span>{s}</span>
              <strong>{nums[i]?.toLocaleString('pt-BR') ?? '—'}</strong>
            </div>
          )
        })}
      </div>
      {error && <p role="alert">Não foi possível carregar as métricas.</p>}
      <div className="dashgrid">
        <section>
          <h2>Mais acessados</h2>
          {!metrics?.top.length && <p className="muted">Sem visualizações registradas.</p>}
          {metrics?.top.map((r) => {
            const t = titles.find((x) => x.id === r.id)
            return (
              t && (
                <button className="line" key={r.id} onClick={() => edit(t, false)}>
                  {t.title}
                  <strong>{r.views}</strong>
                </button>
              )
            )
          })}
        </section>
        <section>
          <h2>Atividade recente</h2>
          {!metrics?.logs.length && <p className="muted">Nenhuma atividade registrada.</p>}
          {metrics?.logs.map((r) => (
            <div key={r.id} className="line">
              {label(modules, r.resource)} ·{' '}
              {label({ INSERT: 'Criação', UPDATE: 'Edição', DELETE: 'Exclusão' }, r.action)}
              <small>{date(r.created_at)}</small>
            </div>
          ))}
        </section>
      </div>
      <h2>Atalhos do catálogo</h2>
      {titles
        .slice()
        .reverse()
        .slice(0, 5)
        .map((t) => (
          <button className="line" key={t.id} onClick={() => edit(t, false)}>
            <img src={t.poster} width="36" alt="" />
            <span className="mr-auto">{t.title}</span>
            {label(states, t.status)}
            <Pencil size={16} />
          </button>
        ))}
    </>
  )
}
export default function Studio(props: Props) {
  const [page, go] = useState<keyof typeof pages>('dashboard')
  const [importing, show] = useState(false)
  const [error, fail] = useState('')
  const [version, bump] = useState(0)
  return (
    <div className="studio wrap page">
      <aside>
        <strong>Administração</strong>
        <nav>
          {(Object.keys(pages) as (keyof typeof pages)[]).map((key, i) => {
            const Icon = icons[i]
            return (
              <button
                key={key}
                aria-current={page === key ? 'page' : undefined}
                onClick={() => {
                  go(key)
                  show(false)
                  bump((x) => x + 1)
                }}
              >
                <Icon size={18} />
                {pages[key]}
              </button>
            )
          })}
        </nav>
        <button
          onClick={async () => {
            const { error } = await database().auth.signOut({ scope: 'local' })
            if (error) fail('Erro ao sair.')
          }}
        >
          <LogOut size={18} />
          Sair
        </button>
      </aside>
      <div className="work">
        <div className="bar">
          <h1 className="mr-auto">{pages[page]}</h1>
          {['dashboard', 'movies', 'series', 'trailers', 'site_settings'].includes(page) && (
            <button className="btn glass" onClick={() => show(!importing)}>
              <Download size={16} />
              {importing
                ? 'Fechar importador'
                : page === 'site_settings'
                  ? 'Sincronização TMDB'
                  : 'Importar do TMDB'}
            </button>
          )}
          {['dashboard', 'movies', 'series'].includes(page) && (
            <button className="btn primary" onClick={() => props.edit(null, page === 'series')}>
              <Plus size={18} />
              Novo título
            </button>
          )}
        </div>
        {error && <p role="alert">{error}</p>}
        {importing && <Importer refresh={props.refresh} />}
        {page === 'dashboard' ? (
          <Dashboard key={version} {...props} />
        ) : (
          <Manager key={page + version} {...props} table={page} />
        )}
      </div>
    </div>
  )
}
function Manager({ table, titles, refresh, edit }: Props & { table: Table }) {
  const [rows, set] = useState<Row[]>([])
  const [refs, options] = useState<Record<string, Options>>({})
  const [term, search] = useState('')
  const [filter, filterBy] = useState('')
  const [page, go] = useState(1)
  const [ids, pick] = useState<string[]>([])
  const [active, open] = useState<Row | null>()
  const [test, preview] = useState<Asset>()
  const [busy, wait] = useState(false)
  const [loading, load] = useState(true)
  const [rev, reload] = useState(0)
  const [msg, tell] = useState('')
  const [failure, fail] = useState('')
  const catalog = table === 'movies' || table === 'series'
  const reports = table === 'content_reports' || table === 'inquiries',
    audit = table === 'admin_audit_logs'
  const publishing = !reports && !audit && table !== 'advertisers'
  useEffect(() => {
    let live = true
    async function fetchRows() {
      const data: Row[] = catalog
        ? titles.filter((t) => t.kind === (table === 'movies' ? 'filme' : 'serie'))
        : await all(table)
      const refs: Record<string, Options> = {}
      if (
        ['players', 'trailers', 'episodes', 'custom_buttons', 'content_reports'].includes(table)
      ) {
        const seasons = await all('seasons')
        refs.seasons = Object.fromEntries(
          seasons.map((r) => [
            r.id,
            (titles.find((t) => t.id === r.series_id)?.title ?? 'Série') + ' · T' + r.number,
          ]),
        )
        if (table !== 'episodes')
          refs.episodes = Object.fromEntries(
            (await all('episodes')).map((r) => [
              r.id,
              refs.seasons[String(r.season_id)] + ' E' + r.number + ' · ' + r.title,
            ]),
          )
      }
      if (table === 'content_reports')
        refs.players = Object.fromEntries(
          (await all('players')).map((p) => [p.id, String(p.label || p.provider)]),
        )
      if (table === 'advertisements') {
        refs.advertisers = Object.fromEntries(
          (await all('advertisers')).map((r) => [r.id, String(r.label)]),
        )
        const stats: { ad_id: string; impressions: number; clicks: number; ctr: number }[] = []
        for (;;) {
          const { data: part } = await database()
            .from('campaign_results')
            .select('*')
            .order('ad_id')
            .range(stats.length, stats.length + 199)
            .throwOnError()
          stats.push(...part)
          if (part.length < 200) break
        }
        for (const r of data) {
          const m = stats.find((s) => s.ad_id === r.id)
          r.metrics =
            (m?.impressions ?? 0) +
            ' impressões · ' +
            (m?.clicks ?? 0) +
            ' cliques · CTR ' +
            Number(m?.ctr ?? 0).toLocaleString('pt-BR', { minimumFractionDigits: 2 }) +
            '%'
        }
      }
      if (live) {
        options(refs)
        set(data)
      }
    }
    fetchRows()
      .catch(() => {
        if (live) fail('Não foi possível consultar o Supabase.')
      })
      .finally(() => {
        if (live) load(false)
      })
    return () => {
      live = false
    }
  }, [table, titles, rev, catalog, reports])
  const spec = fields(table, titles, refs)
  function context(r: Row) {
    return [
      titles.find((t) => t.id === (r.movie_id ?? r.series_id))?.title,
      refs.episodes?.[String(r.episode_id)],
      refs.seasons?.[String(r.season_id)],
      refs.players?.[String(r.player_id)],
      r.metrics,
      table === 'advertisements' && !r.reviewed ? 'Aguardando revisão' : null,
      r.email,
      r.format,
      refs.advertisers?.[String(r.advertiser_id)] && 'Prioridade ' + r.priority,
      r.page_path || r.destination || r.slot,
      r.youtube_id,
      refs.advertisers?.[String(r.advertiser_id)],
      reports ? date(r.created_at) : null,
      r.value,
      r.provider,
      r.language,
      r.quality,
      r.sort_order != null ? 'Ordem ' + r.sort_order : null,
      r.record_id,
      r.actor_id,
      r.publish_at ? date(r.publish_at) : null,
    ]
      .filter(Boolean)
      .join(' · ')
  }
  const filtered = rows.filter(
    (r) =>
      (!filter || filter === r.status || filter === r.category || filter === String(r.resolved)) &&
      normalize(Object.values(r).join(' ') + ' ' + context(r)).includes(normalize(term)),
  )
  const pages = Math.max(1, Math.ceil(filtered.length / 12)),
    current = Math.min(page, pages),
    visible = filtered.slice((current - 1) * 12, current * 12)
  async function commit(fn: () => Promise<void>) {
    wait(true)
    tell('')
    fail('')
    try {
      await fn()
      open(undefined)
      preview(undefined)
      pick([])
      tell('Alterações salvas.')
      reload((x) => x + 1)
      refresh()
    } catch (e) {
      fail(
        e instanceof Error && e.name === 'Error'
          ? e.message
          : 'Erro ao salvar. Confira permissões, campos obrigatórios e registros relacionados.',
      )
    } finally {
      wait(false)
    }
  }
  function batch(list: string[], action: string) {
    if (
      !list.length ||
      !confirm(
        action === 'delete'
          ? 'Excluir ' + list.length + ' registro(s) e seus dados vinculados?'
          : 'Confirmar alteração de ' + list.length + ' registro(s)?',
      )
    )
      return
    void commit(async () => {
      const db = database().from(table)
      const q =
        action === 'delete'
          ? db.delete()
          : db.update(
              (reports ? { resolved: true } : { status: action, publish_at: null }) as Partial<
                Records[Table]
              >,
            )
      const { data } = await q.in('id', list).select('id').throwOnError()
      if (data.length !== list.length)
        throw Error('Nem todos os registros foram alterados. Atualize a página.')
    })
  }
  return (
    <>
      {failure && (
        <p className="error mb-4" role="alert">
          {failure}
        </p>
      )}
      {msg && (
        <p role="status" className="mb-4">
          {msg}
        </p>
      )}
      {test && (
        <section>
          <button className="btn glass" onClick={() => preview(undefined)}>
            Fechar prévia
          </button>
          <Engine
            key={test.id}
            source={test}
            item={titles.find((t) => t.id === test.movie_id) ?? titles[0]}
            preview
          />
        </section>
      )}
      {active !== undefined ? (
        <form
          className="form studioform"
          key={active?.id ?? 'new'}
          onSubmit={(e) => {
            e.preventDefault()
            const form = e.currentTarget
            void commit(async () => {
              const row = readForm(form, spec, table)
              if (
                table === 'players' &&
                (!allowed(String(row.provider), String(row.url)) ||
                  (row.subtitles && !allowed('vtt', String(row.subtitles))))
              )
                throw Error('URL não permitida para este provedor. Revise o formato e o domínio.')
              if (table === 'players' && row.status === 'publicado' && !row.authorized)
                throw Error('Confirme a autorização da fonte antes de publicar.')
              const db = database().from(table)
              await (
                active
                  ? db.update(row as Partial<Records[Table]>).eq('id', active.id)
                  : db.insert(row)
              )
                .select('id')
                .single()
                .throwOnError()
            })
          }}
        >
          <h2 className="col-span-full">
            {active ? 'Editar' : 'Cadastrar'} · {modules[table]}
          </h2>
          {reports && (
            <p className="col-span-full">
              {String(active?.message)}{' '}
              {active?.email ? (
                <a
                  className="underline"
                  href={'mailto:' + encodeURIComponent(String(active.email))}
                >
                  {String(active.email)}
                </a>
              ) : null}
            </p>
          )}
          {table === 'advertisements' && (
            <p className="col-span-full muted">
              Prioridade maior tem preferência. Deixe os limites em branco para não limitar. Use
              imagens próprias locais ou públicas do Supabase Storage. A peça precisa de revisão
              antes de aparecer. Banners de imagem podem ser exibidos sem link. O título público e a
              descrição aparecem na peça.
            </p>
          )}
          {table === 'players' && (
            <p className="col-span-full muted">
              MP4, M3U8 e VTT usam URLs HTTPS de arquivos públicos do Supabase Storage. Para
              incorporar, use YouTube, Vimeo ou Bunny Stream. Cadastre somente fontes licenciadas.
            </p>
          )}
          {spec.map(([key, name, type, optional]) => {
            const value = initial(active ?? undefined, key)
            const props = { name: key, defaultValue: String(value), required: !optional }
            return (
              <label key={key}>
                {name}
                {typeof type === 'object' ? (
                  <select {...props}>
                    <option value="">Selecione</option>
                    {Object.entries(type).map(([k, v]) => (
                      <option key={k} value={k}>
                        {v}
                      </option>
                    ))}
                  </select>
                ) : type === 'checkbox' ? (
                  <input type="checkbox" name={key} defaultChecked={!!value} />
                ) : type === 'textarea' ? (
                  <textarea {...props} />
                ) : (
                  <input
                    {...props}
                    type={type === 'asset' ? 'text' : (type ?? 'text')}
                    min={
                      type === 'number'
                        ? key === 'number' && table === 'episodes'
                          ? 1
                          : 0
                        : undefined
                    }
                  />
                )}
              </label>
            )
          })}
          <div className="bar col-span-full">
            <button disabled={busy} className="btn primary">
              Salvar
            </button>
            <button type="button" className="btn glass" onClick={() => open(undefined)}>
              Cancelar
            </button>
          </div>
        </form>
      ) : (
        <>
          <div className="bar form">
            <label className="relative grow">
              <Search className="absolute left-3 top-3.5" size={18} />
              <input
                className="pl-10!"
                aria-label="Pesquisar registros"
                placeholder="Pesquisar registros"
                value={term}
                onChange={(e) => {
                  search(e.target.value)
                  go(1)
                  pick([])
                }}
              />
            </label>
            {(publishing || reports) && (
              <select
                aria-label="Filtrar"
                value={filter}
                onChange={(e) => {
                  filterBy(e.target.value)
                  go(1)
                  pick([])
                }}
              >
                <option value="">Todos</option>
                {Object.entries(
                  reports ? { ...reasons, true: 'Resolvidos', false: 'Pendentes' } : states,
                ).map(([k, v]) => (
                  <option key={k} value={k}>
                    {v}
                  </option>
                ))}
              </select>
            )}
            {!catalog && !audit && !reports && (
              <button
                className="btn primary"
                onClick={() => {
                  open(null)
                  tell('')
                  fail('')
                }}
              >
                <Plus size={18} />
                Cadastrar
              </button>
            )}
          </div>
          {ids.length > 0 && (
            <div className="bar">
              {ids.length} selecionado(s)
              {publishing && (
                <>
                  <button disabled={busy} onClick={() => batch(ids, 'publicado')}>
                    Publicar
                  </button>
                  <button disabled={busy} onClick={() => batch(ids, 'arquivado')}>
                    Arquivar
                  </button>
                </>
              )}
              {reports ? (
                <button disabled={busy} onClick={() => batch(ids, 'resolve')}>
                  Resolver
                </button>
              ) : (
                <button disabled={busy} onClick={() => batch(ids, 'delete')}>
                  Excluir
                </button>
              )}
            </div>
          )}
          <div className="records">
            <div className="line muted">
              {!audit && (
                <input
                  type="checkbox"
                  aria-label="Selecionar página"
                  checked={!!visible.length && visible.every((r) => ids.includes(r.id))}
                  onChange={(e) => pick(e.target.checked ? visible.map((r) => r.id) : [])}
                />
              )}{' '}
              {filtered.length} registros
            </div>
            {loading ? <p>Carregando…</p> : !visible.length && <p>Nenhum registro encontrado.</p>}
            {visible.map((r) => {
              const name = String(
                r.title ||
                  r.label ||
                  r.message ||
                  r.youtube_id ||
                  label(keys, r.key) ||
                  r.resource ||
                  r.id,
              )
              return (
                <div className="line" key={r.id}>
                  {!audit && (
                    <input
                      type="checkbox"
                      aria-label={'Selecionar ' + name}
                      checked={ids.includes(r.id)}
                      onChange={(e) =>
                        pick(e.target.checked ? [...ids, r.id] : ids.filter((id) => id !== r.id))
                      }
                    />
                  )}
                  {catalog && <img src={String(r.poster)} width="40" alt="" />}
                  <div className="grow min-w-0 flex-1">
                    <strong>{name}</strong>
                    <small>{context(r)}</small>
                  </div>
                  <small>
                    {audit
                      ? String(r.action) + ' · ' + date(r.created_at)
                      : reports
                        ? label(reasons, r.category) + (r.resolved ? ' · Resolvido' : ' · Pendente')
                        : label(states, r.status)}
                    {['players', 'trailers'].includes(table) && r.position === 0
                      ? ' · Principal'
                      : ''}
                    {table === 'players' && (!r.authorized || !r.available) ? ' · Bloqueado' : ''}
                  </small>
                  {table === 'players' && cleared(r as Asset) && (
                    <button title="Testar fonte" onClick={() => preview(r as Asset)}>
                      <Play size={18} />
                    </button>
                  )}
                  {!audit && (
                    <button
                      title="Editar"
                      onClick={() => {
                        tell('')
                        fail('')
                        if (catalog)
                          edit(
                            titles.find((t) => t.id === r.id)!,
                            table === 'series',
                          )
                        else open(r)
                      }}
                    >
                      <Pencil size={18} />
                    </button>
                  )}
                  {!audit && (!reports || table === 'inquiries') && (
                    <button disabled={busy} title="Excluir" onClick={() => batch([r.id], 'delete')}>
                      <Trash2 size={18} />
                    </button>
                  )}
                </div>
              )
            })}
          </div>
          <div className="bar mt-5">
            <button className="btn glass" disabled={current === 1} onClick={() => go(current - 1)}>
              Anterior
            </button>
            {current} de {pages}
            <button
              className="btn glass"
              disabled={current === pages}
              onClick={() => go(current + 1)}
            >
              Próxima
            </button>
          </div>
        </>
      )}
    </>
  )
}
