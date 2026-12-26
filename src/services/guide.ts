import { configured, database } from './public'
import { episodeSchema, type Title, type Episode } from '../types/title'
export async function guide(item: Title): Promise<Episode[]> {
  if (import.meta.env.DEV && !configured) {
    const { default: rows } = await import('../modules/episodes.json')
    return episodeSchema.array().parse(rows[item.id as keyof typeof rows] ?? [])
  }
  if (!item.playable_ids)
    return item.episodes.map((e, i) => ({ ...e, id: String(i), number: i + 1, season: 1 }))
  const rows: Episode[] = []
  for (;;) {
    const { data, error } = await database()
      .from('episode_guide')
      .select('*')
      .eq('series_id', item.id)
      .order('season')
      .order('number')
      .range(rows.length, rows.length + 199)
    if (error) throw error
    rows.push(...episodeSchema.array().parse(data))
    if (data.length < 200)
      return rows.sort(
        (a, b) => (a.season || Infinity) - (b.season || Infinity) || a.number - b.number,
      )
  }
}
export const code = (e: Episode) =>
  e.season === 1 ? e.number - 1 : (e.season + 1) * 100000 + e.number
