import { titleSchema } from '../types/title'
import type { Title } from '../types/title'
import { configured, database } from './public'
export async function loadTitles(admin = false): Promise<Title[]> {
  if (import.meta.env.DEV && !configured && !admin) {
    const { default: catalog } = await import('../modules/catalog.json')
    return titleSchema
      .array()
      .parse(catalog)
      .filter((t) => t.published)
  }
  if (!configured) throw Error('Configure o Supabase.')
  if (admin && !(await checkAdmin())) throw Error('Acesso restrito.')
  const db = admin ? (await import('./client')).database() : null
  const rows: Title[] = []
  const size = 200
  while (true) {
    let query = (db ? db.from('titles') : database().from('titles'))
      .select('*')
      .order('position')
      .order('id')
      .range(rows.length, rows.length + size - 1)
    if (!admin) query = query.eq('published', true)
    const { data, error } = await query
    if (error) throw error
    rows.push(...titleSchema.array().parse(data))
    if (data.length < size) return rows
  }
}
export async function saveTitle(title: Title, editing: boolean) {
  title = titleSchema.parse(title)
  const table = (await import('./client')).database().from('titles')
  const query = editing ? table.update(title).eq('id', title.id) : table.insert(title)
  const { error } = await query.select('id').single()
  if (error) throw error
}
export async function checkAdmin() {
  const db = (await import('./client')).database()
  const {
    data: { user },
  } = await db.auth.getUser()
  if (!user) return false
  const { data, error } = await db
    .from('admins')
    .select('user_id')
    .eq('user_id', user.id)
    .maybeSingle()
  if (error) throw error
  return !!data
}
