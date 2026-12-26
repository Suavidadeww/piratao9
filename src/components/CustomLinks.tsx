import { useEffect, useState } from 'react'
import { Link, Play, Ticket, Star, Globe, Info, Tv, Gift } from 'lucide-react'
import { useLocation } from 'react-router-dom'
import { configured, database } from '../services/public'
import type { Title } from '../types/title'
import type { Records } from '../types/database'

const icons = {
  link: Link,
  play: Play,
  ticket: Ticket,
  star: Star,
  globe: Globe,
  info: Info,
  tv: Tv,
  gift: Gift,
}
type Button = Records['custom_buttons']
function ink(hex: string) {
  const [r, g, b] = [1, 3, 5]
    .map((i) => parseInt(hex.slice(i, i + 2), 16) / 255)
    .map((c) => (c <= 0.04045 ? c / 12.92 : ((c + 0.055) / 1.055) ** 2.4))
  return 0.2126 * r + 0.7152 * g + 0.0722 * b > 0.179 ? 'black' : 'white'
}
export function CustomLinks({ item, episode }: { item?: Title; episode?: string }) {
  const { pathname } = useLocation()
  const [rows, set] = useState<Button[]>([])
  const [copied, copy] = useState('')
  useEffect(() => {
    if (
      !configured ||
      (!item && pathname.startsWith('/titulo/')) ||
      !/^\/[a-z0-9/-]*$/.test(pathname)
    )
      return
    let active = true
    const filters = ['page_path.eq.' + pathname]
    if (item) filters.push((item.kind === 'serie' ? 'series_id' : 'movie_id') + '.eq.' + item.id)
    if (episode && /^[a-f0-9-]{36}$/.test(episode)) filters.push('episode_id.eq.' + episode)
    void database()
      .from('custom_buttons')
      .select('*')
      .or(filters.join(','))
      .order('position')
      .then(({ data }) => {
        if (active)
          set(
            (data ?? []).filter(
              (b) =>
                b.status === 'publicado' ||
                (b.status === 'agendado' && b.publish_at && Date.parse(b.publish_at) <= Date.now()),
            ),
          )
      })
    return () => {
      active = false
    }
  }, [item, episode, pathname])
  if (!rows.length) return null
  return (
    <div className={(item ? '' : 'wrap ') + 'flex flex-wrap gap-3 my-4'}>
      {rows.map((b) => {
        const Icon = icons[b.icon as keyof typeof icons] ?? Link
        const props = {
          className: 'btn max-w-full wrap-anywhere',
          style: { backgroundColor: b.color, color: ink(b.color) },
        }
        const label = (
          <>
            <Icon size={18} />
            {b.label}
          </>
        )
        return b.behavior === 'copy' ? (
          <button
            key={b.id}
            {...props}
            onClick={async () => {
              try {
                await navigator.clipboard.writeText(b.url)
                copy(b.id)
              } catch {
                window.prompt('Copie o link', b.url)
              }
            }}
          >
            {copied === b.id ? 'Link copiado' : label}
          </button>
        ) : (
          <a
            key={b.id}
            {...props}
            href={b.url}
            target={b.behavior === 'new' ? '_blank' : '_self'}
            rel="noopener noreferrer"
          >
            {label}
          </a>
        )
      })}
    </div>
  )
}
