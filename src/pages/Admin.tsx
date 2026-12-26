import { useEffect, useState, useCallback } from 'react'
import type { FormEvent } from 'react'
import Studio from '../admin/Studio'
import { configured, database } from '../services/client'
import { checkAdmin, loadTitles, saveTitle } from '../services/catalog'
import { titleSchema } from '../types/title'
import type { Title } from '../types/title'
import { Loading, Notice } from '../components/States'
import { useCatalog } from '../hooks/useCatalog'

function Editor({
  item,
  close,
  series,
}: {
  series: boolean
  item: Title | null
  close: (saved: boolean) => void
}) {
  const [error, setError] = useState('')
  const [busy, setBusy] = useState(false)
  const [kind, setKind] = useState(item?.kind ?? (series ? 'serie' : 'filme'))
  const [publication, setPublication] = useState(
    item?.status ?? (item?.published ? 'publicado' : 'rascunho'),
  )
  const scheduled = item?.publish_at ? new Date(item.publish_at) : null
  const localTime = scheduled
    ? new Date(scheduled.getTime() - scheduled.getTimezoneOffset() * 60000)
        .toISOString()
        .slice(0, 16)
    : ''
  async function submit(e: FormEvent<HTMLFormElement>) {
    e.preventDefault()
    const data = new FormData(e.currentTarget)
    const read = (name: string) => String(data.get(name) ?? '').trim()
    const result = titleSchema.safeParse({
      id: item?.id ?? crypto.randomUUID(),
      kind,
      title: read('title'),
      original_title: read('original_title') || null,
      release_status: read('release_status') || null,
      platforms: read('platforms')
        .split('\n')
        .filter(Boolean)
        .map((line) => {
          const [name, ...rest] = line.split('|')
          return { name: name.trim(), url: rest.join('|').trim() }
        }),
      year: Number(read('release_date').slice(0, 4) || read('year')),
      release_date: read('release_date') || null,
      votes: Number(read('votes')),
      duration: read('duration'),
      age: read('age'),
      score: Number(read('score')),
      directors: read('directors').split('\n').filter(Boolean),
      cast_names: read('cast_names').split('\n').filter(Boolean),
      genres: read('genres')
        .split(',')
        .map((g) => g.trim())
        .filter(Boolean),
      synopsis: read('synopsis'),
      poster: read('poster'),
      backdrop: read('backdrop'),
      logo: read('logo') || null,
      trailer: read('trailer') || null,
      video: item?.video ?? null,
      episodes: item?.episodes ?? [],
      position: Number(read('position')),
      featured: Number(read('featured')),
      published: publication === 'publicado',
      status: publication,
      publish_at: publication === 'agendado' ? new Date(read('publish_at')).toISOString() : null,
    })
    if (!result.success) {
      const field = String(result.error.issues[0].path[0])
      const labels: Record<string, string> = {
        platforms: 'plataformas oficiais',
        poster: 'cartaz',
        backdrop: 'imagem de fundo',
        logo: 'arte do título',
        episodes: 'episódios',
        trailer: 'ID do trailer',
        video: 'vídeo',
        title: 'título',
        genres: 'gêneros',
        synopsis: 'sinopse',
        duration: 'duração',
        year: 'ano',
        score: 'nota',
        position: 'posição',
        featured: 'destaque',
      }
      setError('Revise o campo de ' + (labels[field] ?? field) + '.')
      e.currentTarget.querySelector<HTMLElement>('[name="' + field + '"]')?.focus()
      return
    }
    setBusy(true)
    try {
      await saveTitle(result.data, !!item)
      close(true)
    } catch {
      setError('Falha ao salvar. Confira sua permissão e os dados do título.')
      setBusy(false)
    }
  }
  return (
    <form className="form grid gap-5 md:grid-cols-2 max-w-4xl" onSubmit={submit}>
      <label>
        Título
        <input required name="title" defaultValue={item?.title} />
      </label>
      <label>
        Tipo
        <select
          disabled={!!item}
          value={kind}
          onChange={(e) => setKind(e.target.value === 'serie' ? 'serie' : 'filme')}
        >
          <option value="filme">Filme</option>
          <option value="serie">Série</option>
        </select>
      </label>
      <label>
        Ano
        <input type="number" required min="1888" max="2200" name="year" defaultValue={item?.year} />
      </label>
      <label>
        Data de estreia (define o ano)
        <input name="release_date" type="date" defaultValue={item?.release_date ?? ''} />
      </label>
      <label>
        Quantidade de avaliações
        <input
          name="votes"
          type="number"
          min="0"
          max="2147483647"
          defaultValue={item?.votes ?? 0}
        />
      </label>
      <label>
        Duração ou temporadas
        <input required name="duration" defaultValue={item?.duration} />
      </label>
      <label>
        Classificação indicativa
        <select name="age" defaultValue={item?.age}>
          {['L', '10', '12', '14', '16', '18', 'ND'].map((age) => (
            <option key={age}>{age}</option>
          ))}
        </select>
      </label>
      <label>
        Nota de 0 a 10 (0 se não houver nota)
        <input
          required
          name="score"
          min="0"
          max="10"
          step="0.1"
          type="number"
          defaultValue={item?.score}
        />
      </label>
      <label className="md:col-span-2">
        Título original
        <input name="original_title" defaultValue={item?.original_title ?? ''} />
      </label>
      <label>
        Status de lançamento
        <input
          name="release_status"
          placeholder="Automático pela data"
          defaultValue={item?.release_status ?? ''}
        />
      </label>
      <label>
        Plataformas oficiais autorizadas (Nome | URL HTTPS por linha)
        <textarea
          name="platforms"
          defaultValue={item?.platforms?.map((p) => p.name + ' | ' + p.url).join('\n')}
        />
      </label>
      <label className="md:col-span-2">
        Gêneros separados por vírgula
        <input required name="genres" defaultValue={item?.genres.join(', ')} />
      </label>
      <label>
        Elenco (um nome por linha)
        <textarea name="cast_names" defaultValue={item?.cast_names?.join('\n')} />
      </label>
      <label>
        Direção (um nome por linha)
        <textarea name="directors" defaultValue={item?.directors?.join('\n')} />
      </label>
      <label className="md:col-span-2">
        Sinopse
        <textarea required name="synopsis" rows={4} defaultValue={item?.synopsis} />
      </label>
      <p className="md:col-span-2 muted">
        Use endereços HTTPS ou caminhos locais iniciados por barra. Publique apenas conteúdo
        autorizado.
      </p>
      <label>
        Cartaz
        <input required name="poster" defaultValue={item?.poster} />
      </label>
      <label>
        Imagem de fundo
        <input required name="backdrop" defaultValue={item?.backdrop} />
      </label>
      <label>
        Arte do título (opcional)
        <input name="logo" defaultValue={item?.logo ?? ''} />
      </label>
      <label>
        ID do trailer no YouTube (11 caracteres)
        <input name="trailer" defaultValue={item?.trailer ?? ''} />
      </label>
      <label>
        Posição no catálogo
        <input name="position" type="number" min="0" defaultValue={item?.position ?? 0} />
      </label>
      <label>
        Ordem no destaque (0 para desativar)
        <input name="featured" type="number" min="0" defaultValue={item?.featured ?? 0} />
      </label>
      <label>
        Publicação
        <select
          value={publication}
          onChange={(e) => setPublication(e.target.value as typeof publication)}
        >
          <option value="rascunho">Rascunho</option>
          <option value="publicado">Publicado</option>
          <option value="agendado">Agendado</option>
          <option value="arquivado">Arquivado</option>
        </select>
      </label>
      {publication === 'agendado' && (
        <label>
          Publicar em (hora local)
          <input type="datetime-local" name="publish_at" defaultValue={localTime} required />
        </label>
      )}
      {error && (
        <p role="alert" className="error">
          {error}
        </p>
      )}
      <div className="flex flex-wrap gap-4 md:col-span-2">
        <button className="btn primary" disabled={busy}>
          {busy ? 'Salvando…' : 'Salvar título'}
        </button>
        <button type="button" className="btn glass" disabled={busy} onClick={() => close(false)}>
          Cancelar
        </button>
      </div>
    </form>
  )
}
export default function Admin() {
  const [series, choose] = useState(false)
  const [notice, notify] = useState('')
  const { reload } = useCatalog()
  const [status, setStatus] = useState<'loading' | 'login' | 'ready' | 'error'>('loading')
  const [busy, setBusy] = useState(false)
  const [rows, setRows] = useState<Title[]>([])
  const [editing, setEditing] = useState<Title | null | undefined>()
  const [error, setError] = useState('')
  const refresh = useCallback(async () => {
    try {
      if (!(await checkAdmin())) {
        setStatus('login')
        return
      }
      setRows(await loadTitles(true))
      setStatus('ready')
    } catch {
      setStatus('error')
    }
  }, [])
  useEffect(() => {
    if (!configured) return
    void refresh()
    const revalidate = async () => {
      try {
        if (await checkAdmin()) return
        setStatus('login')
      } catch {
        setStatus('error')
      }
      setRows([])
      setEditing(undefined)
    }
    const timer = setInterval(revalidate, 60000)
    window.addEventListener('focus', revalidate)
    try {
      const { data } = database().auth.onAuthStateChange((event) => {
        if (event === 'TOKEN_REFRESHED') window.setTimeout(revalidate, 0)
        if (event === 'SIGNED_OUT') {
          setRows([])
          setStatus('login')
          setEditing(undefined)
        }
      })
      return () => {
        data.subscription.unsubscribe()
        clearInterval(timer)
        window.removeEventListener('focus', revalidate)
      }
    } catch {
      clearInterval(timer)
      window.removeEventListener('focus', revalidate)
      setStatus('error')
    }
  }, [refresh])
  async function login(e: FormEvent<HTMLFormElement>) {
    e.preventDefault()
    const data = new FormData(e.currentTarget)
    setBusy(true)
    setError('')
    try {
      const db = database()
      const { error } = await db.auth.signInWithPassword({
        email: String(data.get('email')).trim(),
        password: String(data.get('password')),
      })
      if (error || !(await checkAdmin())) {
        if (!error) await db.auth.signOut({ scope: 'local' })
        setError('Credenciais inválidas ou acesso não autorizado.')
        return
      }
      await refresh()
    } catch {
      setError('Não foi possível validar o acesso. Tente novamente.')
    } finally {
      setBusy(false)
    }
  }
  if (!configured)
    return (
      <Notice
        title="Administração indisponível"
        description="Configure o Supabase para ativar a administração."
      />
    )
  if (status === 'loading') return <Loading />
  if (status === 'error')
    return (
      <Notice title="Falha ao conectar ao painel">
        <button className="btn primary" onClick={refresh}>
          Tentar novamente
        </button>
      </Notice>
    )
  if (status === 'login')
    return (
      <form className="wrap page form grid gap-5 max-w-md!" onSubmit={login}>
        <h1>Administração</h1>
        <label>
          E-mail
          <input name="email" autoComplete="username" type="email" required />
        </label>
        <label>
          Senha
          <input name="password" autoComplete="current-password" type="password" required />
        </label>
        {error && (
          <p role="alert" className="error">
            {error}
          </p>
        )}
        <button className="btn primary" disabled={busy}>
          {busy ? 'Entrando…' : 'Entrar'}
        </button>
      </form>
    )
  function sync() {
    if ('BroadcastChannel' in window) {
      const channel = new BroadcastChannel('piratao9:catalog')
      channel.postMessage('changed')
      channel.close()
    }
    reload()
    void refresh()
  }
  if (editing !== undefined)
    return (
      <div className="wrap page">
        <h1 className="mb-5">{editing ? 'Editar título' : 'Novo título'}</h1>
        <Editor
          item={editing}
          series={series}
          close={(saved) => {
            setEditing(undefined)
            window.scrollTo(0, 0)
            if (saved) {
              notify('Título salvo.')
              sync()
            }
          }}
        />
      </div>
    )
  return (
    <>
      {notice && (
        <button className="toast" onClick={() => notify('')}>
          {notice} ×
        </button>
      )}
      <Studio
        titles={rows}
        refresh={sync}
        edit={(item, serie) => {
          notify('')
          choose(serie)
          setEditing(item)
          window.scrollTo(0, 0)
        }}
      />
    </>
  )
}
