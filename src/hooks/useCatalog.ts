import { createContext, useContext, useState, useEffect, useCallback } from 'react'
import type { Title } from '../types/title'
import { useDevice } from './useDevice'
import { loadTitles } from '../services/catalog'
const key = 'piratao9:list:v1'
function readList(): string[] {
  try {
    const parsed: unknown = JSON.parse(localStorage.getItem(key) ?? '[]')
    if (Array.isArray(parsed)) return parsed.filter((id): id is string => typeof id === 'string')
  } catch {
    return []
  }
  return []
}
export function useCatalogState() {
  const [titles, setTitles] = useState<Title[]>([])
  const [status, setStatus] = useState<'loading' | 'error' | 'ready'>('loading')
  const [revision, setRevision] = useState(0)
  const [list, setList] = useState(readList)
  const [message, setMessage] = useState('')
  const local = useDevice(setMessage)
  const reload = useCallback(() => setRevision((n) => n + 1), [])
  useEffect(() => {
    if (!('BroadcastChannel' in window)) return
    const channel = new BroadcastChannel('piratao9:catalog')
    channel.onmessage = () => {
      if (location.pathname === '/') reload()
    }
    return () => channel.close()
  }, [reload])
  useEffect(() => {
    let active = true
    setStatus('loading')
    loadTitles()
      .then((rows) => {
        if (active) {
          setTitles(rows)
          setStatus('ready')
        }
      })
      .catch(() => {
        if (active) setStatus('error')
      })
    return () => {
      active = false
    }
  }, [revision])
  useEffect(() => {
    const sync = () => setList(readList())
    window.addEventListener('storage', sync)
    return () => window.removeEventListener('storage', sync)
  }, [])
  useEffect(() => {
    if (!message) return
    const timer = setTimeout(() => setMessage(''), 2600)
    return () => clearTimeout(timer)
  }, [message])
  function toggle(item: Title) {
    const removing = list.includes(item.id)
    const next = removing ? list.filter((id) => id !== item.id) : [item.id, ...list]
    setList(next)
    try {
      localStorage.setItem(key, JSON.stringify(next))
      setMessage(item.title + (removing ? ' saiu da sua lista.' : ' entrou na sua lista.'))
    } catch {
      setMessage('O navegador bloqueou o armazenamento. A lista vale apenas para esta sessão.')
    }
  }
  return { titles, status, reload, list, toggle, message, ...local }
}
export const Catalog = createContext<ReturnType<typeof useCatalogState> | null>(null)
export function useCatalog() {
  const data = useContext(Catalog)
  if (!data) throw Error('Catálogo indisponível')
  return data
}
