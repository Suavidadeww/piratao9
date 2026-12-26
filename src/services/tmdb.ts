import { database } from './client'
import type { Feed, Kind, Suggestion, Target } from '../../supabase/functions/tmdb/api'
import type { Records } from '../types/database'
export type Settings = {
  enabled: boolean
  auto_publish: boolean
  hour: number
  pages: number
  feeds: Feed[]
  last_sync?: string
}
export type History = {
  logs: Pick<
    Records['import_logs'],
    'id' | 'source' | 'detail' | 'created_at' | 'result' | 'actor_id'
  >[]
  settings: Settings
  pages: number
}
export type Results = { items: Suggestion[]; pages: number; page: number }
type Actions = {
  search: [{ kind: Kind; q: string; page: number; feed?: Feed }, Results]
  import: [{ item: Target; publish: boolean }, { detail: string }]
  history: [{ page: number }, History]
  save: [{ settings: Settings }, { saved: boolean }]
}
export async function tmdb<K extends keyof Actions>(
  action: K,
  params: Actions[K][0],
): Promise<Actions[K][1]> {
  const { data, error } = await database().functions.invoke<Actions[K][1]>('tmdb', {
    body: { action, ...params },
  })
  if (error || !data) {
    const response = error?.context
    const reason = response instanceof Response ? await response.json().catch(() => null) : null
    throw Error(
      reason?.error || 'Não foi possível acessar o importador. Confira a conexão e a função TMDB.',
    )
  }
  return data
}
