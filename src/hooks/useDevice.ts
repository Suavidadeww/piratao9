import { useCallback, useEffect, useRef, useState } from 'react'
import { z } from 'zod'
import type { Title } from '../types/title'

const entry = z.object({
  id: z.string(),
  mode: z.enum(['trailer', 'assistir']),
  episode: z.int().nonnegative(),
  seconds: z.number().nonnegative(),
  duration: z.number().positive(),
  finished: z.boolean(),
})
export type Playback = z.infer<typeof entry>
const device = z.object({
  rotation: z.boolean().optional(),
  order: z.enum(['', 'nome', 'ano', 'nota']).default(''),
  watched: z.record(z.string(), z.boolean()).default({}),
  visits: z.record(z.string(), z.int().nonnegative()).default({}),
  history: z.array(entry).default([]),
})
export type Device = z.infer<typeof device>
const key = 'piratao9:device:v1'

function read() {
  try {
    return device.parse(JSON.parse(localStorage.getItem(key) ?? '{}'))
  } catch {
    return device.parse({})
  }
}

export function playable(t: Title, p: Playback) {
  return p.mode === 'trailer'
    ? !!t.trailer
    : !!(t.episodes[p.episode] || t.video || t.main_source || t.playable_ids?.length)
}
export function playbackPath(p: Playback) {
  return '/titulo/' + p.id + '/' + p.mode + (p.episode ? '?episodio=' + p.episode : '')
}
export function useDevice(notify: (message: string) => void) {
  const [data, setData] = useState(read)
  const current = useRef(data)
  const update = useCallback(
    (change: Partial<Device>) => {
      const next = { ...current.current, ...change }
      current.current = next
      setData(next)
      try {
        localStorage.setItem(key, JSON.stringify(next))
      } catch {
        notify('Armazenamento bloqueado. Os dados só ficam disponíveis nesta sessão.')
      }
    },
    [notify],
  )
  useEffect(() => {
    function sync(e: StorageEvent) {
      if (e.key === key || !e.key) {
        current.current = read()
        setData(current.current)
      }
    }
    window.addEventListener('storage', sync)
    return () => window.removeEventListener('storage', sync)
  }, [])
  const visit = useCallback(
    (id: string) => {
      const { visits } = current.current
      update({ visits: { ...visits, [id]: (visits[id] ?? 0) + 1 } })
    },
    [update],
  )
  const record = useCallback(
    (p: Playback) => {
      if (!entry.safeParse(p).success) return
      const rest = current.current.history.filter(
        (x) => x.id !== p.id || x.mode !== p.mode || x.episode !== p.episode,
      )
      update({
        history: [p, ...rest].slice(0, 200),
        ...(p.mode === 'assistir'
          ? { watched: { ...current.current.watched, [p.id + '/' + p.episode]: p.finished } }
          : {}),
      })
    },
    [update],
  )
  return { device: data, update, visit, record }
}
