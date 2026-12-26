import { useState, useEffect } from 'react'
import { Download, Search } from 'lucide-react'
import { feeds, type Kind, type Feed, type Suggestion } from '../../supabase/functions/tmdb/api'
import { tmdb, type History, type Settings, type Results } from '../services/tmdb'
const describe = (error: unknown) =>
  error instanceof Error ? error.message : 'Falha na importação.'
function Pages({ page, pages, go }: { page: number; pages: number; go: (n: number) => void }) {
  if (pages <= 1) return null
  return (
    <div className="flex flex-wrap items-center gap-3">
      <button className="btn glass" disabled={page <= 1} onClick={() => go(page - 1)}>
        Anterior
      </button>
      {page} de {pages}
      <button className="btn glass" disabled={page >= pages} onClick={() => go(page + 1)}>
        Próxima
      </button>
    </div>
  )
}
export default function Importer({ refresh }: { refresh: () => void }) {
  const [busy, setBusy] = useState(false)
  const [message, setMessage] = useState('')
  const [error, setError] = useState('')
  const [q, setQ] = useState('')
  const [kind, setKind] = useState<Kind>('movie')
  const [feed, setFeed] = useState<Feed | ''>('')
  const [publish, setPublish] = useState(true)
  const [results, setResults] = useState<Results>()
  const [selected, setSelected] = useState<number[]>([])
  const [settings, setSettings] = useState<Settings>()
  const [history, setHistory] = useState<History>()
  const [page, setPage] = useState(1)
  useEffect(() => {
    let active = true
    tmdb('history', { page: 1 })
      .then((data) => {
        if (active) {
          setHistory(data)
          setSettings(data.settings)
        }
      })
      .catch((e) => {
        if (active) setError(describe(e))
      })
    return () => {
      active = false
    }
  }, [])
  async function task(fn: () => Promise<void>) {
    setBusy(true)
    setError('')
    setMessage('')
    try {
      await fn()
    } catch (e) {
      setError(describe(e))
    } finally {
      setBusy(false)
    }
  }
  async function logs(n: number) {
    const data = await tmdb('history', { page: n })
    setPage(n)
    setHistory(data)
    setSettings((prev) => prev ?? data.settings)
  }
  function lookup(n: number) {
    void task(async () => {
      setSelected([])
      setResults(undefined)
      setResults(await tmdb('search', { kind, q, page: n, feed: feed || undefined }))
    })
  }
  function batch(items: Suggestion[]) {
    void task(async () => {
      let ok = 0
      const errors: string[] = []
      for (const item of items) {
        setMessage(
          'Importando ' + (ok + errors.length + 1) + ' de ' + items.length + ' · ' + item.title,
        )
        try {
          await tmdb('import', { item: { id: item.id, kind: item.kind }, publish })
          ok++
        } catch (e) {
          errors.push(item.title + ' — ' + describe(e))
        }
      }
      const visibility = publish
        ? 'Novos títulos publicados no site.'
        : 'Novos títulos salvos como rascunho.'
      setMessage(ok + ' de ' + items.length + ' concluídos.' + (ok ? ' ' + visibility : ''))
      setError(errors.join(' • '))
      setSelected([])
      if (ok) refresh()
      await logs(1)
    })
  }
  return (
    <section className="mb-10 rounded-2xl bg-[#15151B] p-4 md:p-7">
      <h2 className="mb-2">Importar do TMDB</h2>
      <p className="muted mb-5">
        Apenas metadados e trailers. A importação preserva edições e a publicação dos títulos
        existentes. Para reprodução, cadastre uma fonte autorizada.
      </p>
      <fieldset disabled={busy} className="form grid min-w-0 gap-5">
        <form
          className="grid gap-3 md:grid-cols-[auto_1fr_auto] items-end"
          onSubmit={(e) => {
            e.preventDefault()
            lookup(1)
          }}
        >
          <label>
            Origem
            <select
              className="max-w-full"
              value={feed || kind}
              onChange={(e) => {
                const v = e.target.value
                if (v === 'movie' || v === 'tv') {
                  setKind(v)
                  setFeed('')
                } else setFeed(v as Feed)
                setResults(undefined)
              }}
            >
              <option value="movie">Buscar filmes</option>
              <option value="tv">Buscar séries</option>
              {Object.entries(feeds).map(([v, label]) => (
                <option key={v} value={v}>
                  {label}
                </option>
              ))}
            </select>
          </label>
          {!feed ? (
            <label>
              Nome ou ID do TMDB
              <input
                required
                maxLength={150}
                value={q}
                onChange={(e) => {
                  setQ(e.target.value)
                  setResults(undefined)
                }}
              />
            </label>
          ) : (
            <span />
          )}
          <button className="btn primary">
            <Search size={18} />
            {feed ? 'Consultar' : 'Pesquisar'}
          </button>
        </form>
        <label className="flex! items-center gap-3!">
          <input type="checkbox" checked={publish} onChange={(e) => setPublish(e.target.checked)} />
          Publicar novos títulos na página inicial após importar
        </label>
        <div aria-live="polite">
          {busy && !message ? 'Carregando…' : message}
          {error && (
            <p role="alert" className="error">
              {error}
            </p>
          )}
        </div>
        {results &&
          (results.items.length ? (
            <>
              <div className="flex gap-4 flex-wrap items-center">
                <button
                  className="btn glass"
                  onClick={() =>
                    setSelected(
                      selected.length === results.items.length
                        ? []
                        : results.items.map((i) => i.id),
                    )
                  }
                >
                  {selected.length === results.items.length
                    ? 'Desmarcar página'
                    : 'Selecionar página'}
                </button>
                <button
                  className="btn primary"
                  disabled={!selected.length}
                  onClick={() => batch(results.items.filter((i) => selected.includes(i.id)))}
                >
                  Importar seleção ({selected.length})
                </button>
              </div>
              {results.items.map((i) => (
                <div
                  key={i.id}
                  className="flex items-center flex-wrap gap-3 border-b border-white/10 pb-3"
                >
                  <input
                    type="checkbox"
                    aria-label={'Selecionar ' + i.title}
                    checked={selected.includes(i.id)}
                    onChange={(e) =>
                      setSelected(
                        e.target.checked
                          ? [...selected, i.id]
                          : selected.filter((id) => id !== i.id),
                      )
                    }
                  />
                  <img
                    src={i.poster || '/sem-imagem.svg'}
                    alt=""
                    width="42"
                    height="63"
                    loading="lazy"
                    className="rounded"
                  />
                  <div className="flex-1 min-w-32">
                    <strong>{i.title}</strong>
                    <p className="muted">
                      {i.kind === 'movie' ? 'Filme' : 'Série'} · {i.date?.slice(0, 4) || 'Sem data'}{' '}
                      · #{i.id}
                    </p>
                  </div>
                  <button className="btn glass" onClick={() => batch([i])}>
                    <Download size={16} />
                    Importar
                  </button>
                </div>
              ))}
              <Pages page={results.page} pages={results.pages} go={lookup} />
            </>
          ) : (
            <p>Nenhum resultado encontrado.</p>
          ))}
        {settings && (
          <details>
            <summary className="cursor-pointer">
              Sincronização diária · {settings.enabled ? 'Ativa' : 'Desativada'}
            </summary>
            <form
              className="grid gap-4 mt-4"
              onSubmit={(e) => {
                e.preventDefault()
                void task(async () => {
                  await tmdb('save', { settings })
                  setMessage('Configurações salvas.')
                })
              }}
            >
              <label className="flex! gap-3!">
                <input
                  type="checkbox"
                  checked={settings.enabled}
                  onChange={(e) => setSettings({ ...settings, enabled: e.target.checked })}
                />
                Atualizar títulos importados e consultar as listas marcadas
              </label>
              <label className="flex! gap-3!">
                <input
                  type="checkbox"
                  checked={settings.auto_publish}
                  onChange={(e) => setSettings({ ...settings, auto_publish: e.target.checked })}
                />
                Publicar novos títulos automaticamente
              </label>
              <div className="grid sm:grid-cols-2 gap-4">
                <label>
                  Hora de início (UTC)
                  <select
                    value={settings.hour}
                    onChange={(e) => setSettings({ ...settings, hour: Number(e.target.value) })}
                  >
                    {Array.from({ length: 24 }, (_, i) => (
                      <option key={i} value={i}>
                        {i}h
                      </option>
                    ))}
                  </select>
                </label>
                <label>
                  Páginas por lista
                  <select
                    value={settings.pages}
                    onChange={(e) => setSettings({ ...settings, pages: Number(e.target.value) })}
                  >
                    {[1, 2, 3, 4, 5].map((i) => (
                      <option key={i}>{i}</option>
                    ))}
                  </select>
                </label>
                {(Object.keys(feeds) as Feed[]).map((f) => (
                  <label className="flex! gap-3!" key={f}>
                    <input
                      type="checkbox"
                      checked={settings.feeds.includes(f)}
                      onChange={(e) =>
                        setSettings({
                          ...settings,
                          feeds: e.target.checked
                            ? [...settings.feeds, f]
                            : settings.feeds.filter((v) => v !== f),
                        })
                      }
                    />
                    {feeds[f]}
                  </label>
                ))}
              </div>
              <button className="btn primary justify-self-start">Salvar agendamento</button>
            </form>
          </details>
        )}
        <details>
          <summary className="cursor-pointer">Histórico de importações</summary>
          <button className="btn glass my-4" onClick={() => void task(() => logs(1))}>
            Atualizar histórico
          </button>
          {history?.logs.length === 0 && <p>Nenhuma importação registrada.</p>}
          {history?.logs.map((l) => (
            <div key={l.id} className="mb-3">
              {l.source} ·{' '}
              {{ running: 'Em andamento', success: 'Concluído', error: 'Erro' }[l.result]}
              <p className="muted">
                {new Date(l.created_at).toLocaleString('pt-BR')} ·{' '}
                {l.actor_id ? 'Manual' : 'Automática'} · {l.detail}
              </p>
            </div>
          ))}
          <Pages page={page} pages={history?.pages ?? 0} go={(n) => void task(() => logs(n))} />
        </details>
      </fieldset>
    </section>
  )
}
