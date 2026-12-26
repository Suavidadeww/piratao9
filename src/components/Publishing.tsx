import { useEffect, useState } from 'react'
import { useLocation } from 'react-router-dom'
import { configured, database } from '../services/public'
import type { Records } from '../types/database'
import type { Title } from '../types/title'

type Campaign = Records['advertisements']
type Banner = Records['banners']
function live(r: Campaign | Banner | Records['site_settings']) {
  const now = Date.now()
  return (
    (r.status === 'publicado' || r.status === 'agendado') &&
    (!r.publish_at || Date.parse(r.publish_at) <= now) &&
    (!('expires_at' in r) || !r.expires_at || Date.parse(r.expires_at) > now)
  )
}
export function useBanners(items: Title[]) {
  const [rows, set] = useState<Banner[]>([])
  useEffect(() => {
    if (!configured) return
    void database()
      .from('banners')
      .select('*')
      .order('position')
      .then(({ data }) => set(data ?? []))
  }, [])
  const banners = rows.filter(live).flatMap((b) => {
    const t = items.find((i) => i.id === (b.movie_id ?? b.series_id))
    return t
      ? [
          {
            ...t,
            logo: null,
            backdrop: b.image,
            title: b.title || t.title,
            synopsis: b.description || t.synopsis,
            banner: b,
          },
        ]
      : []
  })
  return banners
}
export function useSettings() {
  const { pathname } = useLocation()
  const [settings, set] = useState<Record<string, string>>({})
  useEffect(() => {
    if (!configured || pathname === '/admin') return
    let active = true
    void database()
      .from('site_settings')
      .select('*')
      .then(({ data }) => {
        if (active && data) set(Object.fromEntries(data.filter(live).map((s) => [s.key, s.value])))
      })
    return () => {
      active = false
    }
  }, [pathname])
  return settings
}
export function Branding({ settings }: { settings: Record<string, string> }) {
  const { pathname } = useLocation()
  useEffect(() => {
    const root = document.documentElement
    const undo: (() => void)[] = []
    function attr(selector: string, attribute: string, value?: string) {
      const el = document.querySelector(selector)
      if (!el || !value) return
      const before = el.getAttribute(attribute)
      el.setAttribute(attribute, value)
      undo.push(() => {
        if (before) el.setAttribute(attribute, before)
        else el.removeAttribute(attribute)
      })
    }
    if (pathname === '/admin') return
    for (const key of ['accent', 'action']) {
      if (!settings[key]) continue
      const [r, g, b] = [1, 3, 5]
        .map((i) => parseInt(settings[key].slice(i, i + 2), 16) / 255)
        .map((c) => (c <= 0.04045 ? c / 12.92 : ((c + 0.055) / 1.055) ** 2.4))
      const luminance = 0.2126 * r + 0.7152 * g + 0.0722 * b
      if ((key === 'action' && luminance > 0.183) || (key === 'accent' && luminance < 0.211))
        continue
      root.style.setProperty('--color-' + key, settings[key])
      undo.push(() => root.style.removeProperty('--color-' + key))
    }
    attr('.brand img', 'src', settings.logo)
    attr('.brand img', 'alt', settings.site_name)
    attr('.brand', 'aria-label', settings.site_name)
    attr('link[rel=icon]', 'href', settings.favicon)
    return () => undo.forEach((fn) => fn())
  }, [pathname, settings])
  if (pathname === '/admin') return null
  return (
    <>
      {Object.keys(settings).length > 0 && (
        <div className="wrap flex flex-wrap gap-5 text-sm my-4">
          {settings.site_name} {settings.contact}
          {['instagram', 'facebook', 'support_url'].map(
            (key) =>
              settings[key] && (
                <a
                  className="underline capitalize"
                  key={key}
                  href={settings[key]}
                  rel="noopener noreferrer"
                  target="_blank"
                >
                  {key === 'support_url' ? 'Suporte' : key}
                </a>
              ),
          )}
        </div>
      )}
    </>
  )
}
