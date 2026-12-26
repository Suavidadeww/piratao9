import { isMagnetPath } from './magnet'
import type { Records } from '../types/database'
import { database } from './public'
export type Source = Records['players']
export const providers = {
  mp4: 'MP4',
  hls: 'HLS',
  torrent: 'WebTorrent (magnet ou .torrent)',
  youtube: 'YouTube',
  vimeo: 'Vimeo',
  iframe: 'Bunny Stream',
  external: 'Plataforma oficial',
}
export function allowed(provider: string, raw: string) {
  if (provider === 'torrent' && isMagnetPath(raw)) return true
  if (!raw || /[\s\\<>"'@#]/.test(raw) || /%2e|%2f|%5c|\.\./i.test(raw)) return false
  try {
    const u = new URL(raw)
    if (u.protocol !== 'https:' || u.port || u.username || u.password) return false
    switch (provider) {
      case 'torrent':
        return /^https:\/\/[a-z0-9-]+\.supabase\.co\/storage\/v1\/object\/public\/[\w/-]+[\w.-]*\.torrent$/.test(
          raw,
        )
      case 'webm':
      case 'mp4':
      case 'hls':
      case 'vtt':
        return (
          /^https:\/\/[a-z0-9-]+\.supabase\.co\/storage\/v1\/object\/public\/[^?#]+$/.test(raw) &&
          raw.endsWith('.' + (provider === 'hls' ? 'm3u8' : provider))
        )
      case 'youtube':
        return /^https:\/\/(www\.youtube\.com\/watch\?v=|youtu\.be\/|www\.youtube-nocookie\.com\/embed\/)[\w-]{11}$/.test(
          raw,
        )
      case 'vimeo':
        return /^https:\/\/(vimeo\.com\/|player\.vimeo\.com\/video\/)\d+$/.test(raw)
      case 'iframe':
        return /^https:\/\/iframe\.mediadelivery\.net\/embed\/\d+\/[a-f0-9-]{36}$/.test(raw)
      case 'external':
        return [
          'www.netflix.com',
          'www.disneyplus.com',
          'www.primevideo.com',
          'tv.apple.com',
          'www.max.com',
          'play.hbomax.com',
          'globoplay.globo.com',
        ].includes(u.hostname)
      default:
        return false
    }
  } catch {
    return false
  }
}
export const cleared = (s: Source) =>
  s.authorized &&
  s.available &&
  !!s.rights &&
  allowed(s.provider, s.url) &&
  (!s.subtitles || allowed('vtt', s.subtitles))
export async function sources(owner: 'movie_id' | 'episode_id' | 'series_id', id: string) {
  const rows: Source[] = []
  for (;;) {
    const { data, error } = await database()
      .from('players')
      .select('*')
      .eq(owner, id)
      .order('sort_order')
      .order('id')
      .range(rows.length, rows.length + 199)
    if (error) throw error
    rows.push(...data)
    if (data.length < 200)
      return rows.filter(
        (s) =>
          cleared(s) &&
          (s.status === 'publicado' ||
            (s.status === 'agendado' && s.publish_at && Date.parse(s.publish_at) <= Date.now())),
      )
  }
}
