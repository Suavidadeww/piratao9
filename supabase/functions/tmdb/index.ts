import { createClient } from 'npm:@supabase/supabase-js@2.121.0'
import { z } from 'npm:zod@4.6.7'
import { ApiError, client, feeds, metadata, search } from './api.ts'

const env = (name: string) => Deno.env.get(name) ?? ''
const url = env('SUPABASE_URL')
const options = { auth: { persistSession: false, autoRefreshToken: false } }
const db = createClient(url, env('SUPABASE_SERVICE_ROLE_KEY'), options)
const headers = {
  'Access-Control-Allow-Origin': '*',
  'Access-Control-Allow-Headers': 'authorization, x-client-info, apikey, content-type',
  'Access-Control-Allow-Methods': 'POST, OPTIONS',
}
const reply = (data: unknown, status = 200) => Response.json(data, { headers, status })
const feed = z.enum(Object.keys(feeds) as [keyof typeof feeds, ...(keyof typeof feeds)[]])
const kind = z.enum(['movie', 'tv'])
const target = z.object({ kind, id: z.int().positive() })
const page = z.int().min(1).max(500)
const settings = z.object({
  enabled: z.boolean(),
  auto_publish: z.boolean(),
  hour: z.int().min(0).max(23),
  pages: z.int().min(1).max(5),
  feeds: z.array(feed).max(10),
})
const job = z.union([target, z.object({ feed, page })])
const input = z.discriminatedUnion('action', [
  z.object({
    action: z.literal('search'),
    kind,
    q: z.string().trim().max(150),
    feed: feed.optional(),
    page,
  }),
  z.object({ action: z.literal('import'), item: target, publish: z.boolean() }),
  z.object({ action: z.literal('save'), settings }),
  z.object({ action: z.literal('history'), page: z.int().positive().max(1000000) }),
  z.object({ action: z.literal('sync') }),
])
async function reserve(scope: string) {
  const { data } = await db.rpc('tmdb_reserve', { scope }).throwOnError()
  if (!data) throw new ApiError('Limite de requisições atingido. Aguarde um minuto.')
}
async function connectTMDB() {
  let credential = env('TMDB_READ_TOKEN').trim() || env('TMDB_API_KEY').trim()
  let usage = env('TMDB_USAGE')
  if (!credential) {
    const { data } = await db.rpc('tmdb_credentials').throwOnError()
    credential = data?.tmdb_api_key ?? ''
    usage = data?.tmdb_usage ?? ''
  }
  if (!credential || !['noncommercial', 'commercial-licensed'].includes(usage))
    throw new ApiError('Configure a chave e a licença do TMDB no servidor.')
  return client(credential, {
    reserve: () => reserve('api'),
    async get(key) {
      const { data } = await db
        .from('tmdb_cache')
        .select('value')
        .eq('key', key)
        .gt('expires', new Date().toISOString())
        .maybeSingle()
        .throwOnError()
      return data?.value
    },
    async put(key, value, ttl) {
      await db
        .from('tmdb_cache')
        .upsert({ key, value, expires: new Date(Date.now() + ttl * 1000).toISOString() })
        .throwOnError()
    },
  })
}
const explain = (e: unknown) =>
  e instanceof ApiError
    ? e.message
    : 'Falha no processamento. Verifique a configuração e as migrations.'
async function lookup(
  get: ReturnType<typeof client>,
  type: z.infer<typeof kind>,
  q: string,
  n: number,
  list?: z.infer<typeof feed>,
) {
  const result = await search(get, type, q, n, list)
  const category = list?.split('/').pop()
  if (category && ['popular', 'day', 'week'].includes(category) && result.items.length) {
    const expires = new Date(Date.now() + (category === 'week' ? 168 : 30) * 3600000).toISOString()
    const rows = result.items.map((item, index) => ({
      kind: item.kind,
      tmdb_id: item.id,
      category,
      position: (n - 1) * 20 + index + 1,
      expires,
    }))
    await db.from('tmdb_ranks').upsert(rows).throwOnError()
  }
  return result
}
async function run(
  get: ReturnType<typeof client>,
  item: z.infer<typeof job>,
  publish: boolean,
  actor_id: string | null,
) {
  const source =
    'TMDB ' +
    ('feed' in item
      ? feeds[item.feed] + ' · pág. ' + item.page
      : (item.kind === 'movie' ? 'Filme' : 'Série') + ' #' + item.id)
  const { data: log } = await db
    .from('import_logs')
    .insert({ source, actor_id, result: 'running' })
    .select('id')
    .single()
    .throwOnError()
  try {
    let detail: string, total: number
    if ('feed' in item) {
      const { items } = await lookup(get, 'movie', '', item.page, item.feed)
      const jobs = items
        .map((x) => target.parse(x))
        .map((j) => ({ key: j.kind + '/' + j.id, job: j }))
      if (jobs.length)
        await db.from('tmdb_queue').upsert(jobs, { ignoreDuplicates: true }).throwOnError()
      total = 0
      detail = items.length + ' encontrados para sincronização'
    } else {
      const payload = await metadata(get, item)
      await db.rpc('tmdb_apply', { payload, auto_publish: publish }).throwOnError()
      detail = payload.title
      total = 1
    }
    await db
      .from('import_logs')
      .update({ result: 'success', detail, total })
      .eq('id', log.id)
      .throwOnError()
    return { detail }
  } catch (e) {
    await db
      .from('import_logs')
      .update({ result: 'error', detail: explain(e) })
      .eq('id', log.id)
      .throwOnError()
    throw e
  }
}
async function config() {
  const { data } = await db.from('tmdb_config').select('*').single().throwOnError()
  return data
}
Deno.serve(async (req) => {
  if (req.method === 'OPTIONS') return new Response(null, { headers })
  if (req.method !== 'POST') return reply({ error: 'Método inválido.' }, 405)
  try {
    const parsed = input.safeParse(await req.json().catch(() => null))
    if (!parsed.success) return reply({ error: 'Dados inválidos.' }, 400)
    const a = parsed.data
    let actor: string | null = null
    if (a.action === 'sync') {
      const secret = env('TMDB_CRON_SECRET')
      if (secret.length < 32 || req.headers.get('x-p9-cron') !== secret)
        return reply({ error: 'Acesso restrito.' }, 403)
    } else {
      const Authorization = req.headers.get('Authorization') ?? ''
      if (!Authorization.startsWith('Bearer ')) return reply({ error: 'Faça login.' }, 401)
      const userDb = createClient(url, env('SUPABASE_ANON_KEY'), {
        ...options,
        global: { headers: { Authorization } },
      })
      const {
        data: { user },
      } = await userDb.auth.getUser(Authorization.slice(7))
      if (!user) return reply({ error: 'Sessão inválida.' }, 401)
      const { data } = await userDb
        .from('admins')
        .select('user_id')
        .eq('user_id', user.id)
        .maybeSingle()
      if (!data) return reply({ error: 'Acesso restrito.' }, 403)
      actor = user.id
      await reserve(actor)
    }
    if (a.action === 'history') {
      const start = (a.page - 1) * 10
      const { data, count } = await db
        .from('import_logs')
        .select('id,source,result,detail,created_at,actor_id', { count: 'exact' })
        .like('source', 'TMDB %')
        .order('created_at', { ascending: false })
        .range(start, start + 9)
        .throwOnError()
      return reply({ settings: await config(), logs: data, pages: Math.ceil((count ?? 0) / 10) })
    }
    if (a.action === 'save') {
      await db
        .from('tmdb_config')
        .update({ ...a.settings, feeds: [...new Set(a.settings.feeds)] })
        .eq('id', true)
        .throwOnError()
      return reply({ saved: true })
    }
    const get = await connectTMDB()
    if (a.action === 'search') {
      if (!a.feed && !a.q) throw new ApiError('Informe um título ou ID.')
      return reply(await lookup(get, a.kind, a.q, a.page, a.feed))
    }
    if (a.action === 'import') return reply(await run(get, a.item, a.publish, actor))
    const cfg = await config()
    const start = Date.now()
    let done = 0
    while (cfg.enabled && done < 6 && Date.now() - start < 45000) {
      const { data } = await db.rpc('tmdb_take').throwOnError()
      const row = data[0]
      if (!row) break
      try {
        await run(get, job.parse(row.job), cfg.auto_publish, null)
        await db.from('tmdb_queue').delete().eq('key', row.key).throwOnError()
        done++
      } catch {
        break
      }
    }
    return reply({ done })
  } catch (e) {
    return reply({ error: explain(e) }, e instanceof ApiError ? 422 : 500)
  }
})
