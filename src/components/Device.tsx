import { useEffect, useState } from 'react'
import { Download, RefreshCw, Trash2 } from 'lucide-react'
interface Install extends Event {
  prompt: () => Promise<void>
  userChoice: Promise<{ outcome: string }>
}
let pending: Install | undefined
window.addEventListener('beforeinstallprompt', (e) => {
  e.preventDefault()
  pending = e as Install
  window.dispatchEvent(new Event('installavailable'))
})
export function Device() {
  const [install, offer] = useState(pending)
  const [update, set] = useState<ServiceWorker>()
  const [msg, tell] = useState('')
  useEffect(() => {
    const available = () => offer(pending)
    const installed = () => {
      pending = undefined
      offer(undefined)
      tell('Piratao9 instalado.')
    }
    window.addEventListener('installavailable', available)
    window.addEventListener('appinstalled', installed)
    let active = true
    const sw = navigator.serviceWorker
    let reg: ServiceWorkerRegistration | undefined
    const refresh = () => {
      if (!document.hidden) void reg?.update().catch(() => {})
    }
    if (import.meta.env.PROD && sw) {
      void sw
        .register('/sw.js', { updateViaCache: 'none' })
        .then((r) => {
          reg = r
          function check() {
            if (active && r.waiting && sw.controller) set(r.waiting)
          }
          check()
          function observe() {
            r.installing?.addEventListener('statechange', check)
          }
          observe()
          r.addEventListener('updatefound', observe)
        })
        .catch(() => tell('Modo offline indisponível neste navegador.'))
      document.addEventListener('visibilitychange', refresh)
    }
    return () => {
      active = false
      window.removeEventListener('installavailable', available)
      window.removeEventListener('appinstalled', installed)
      document.removeEventListener('visibilitychange', refresh)
    }
  }, [])
  function activate() {
    navigator.serviceWorker.addEventListener('controllerchange', () => location.reload(), {
      once: true,
    })
    update?.postMessage('activate-version')
  }
  async function clear() {
    if (
      !confirm(
        'Apagar favoritos, histórico, preferências, consentimento e arquivos offline do Piratao9 neste dispositivo? A sessão administrativa local será encerrada.',
      )
    )
      return
    try {
      const host = import.meta.env.VITE_SUPABASE_URL
      const prefix = host ? 'sb-' + new URL(host).hostname.split('.')[0] + '-auth-token' : ''
      for (const storage of [localStorage, sessionStorage])
        for (const k of Object.keys(storage))
          if (k.startsWith('piratao9:') || (prefix && k.startsWith(prefix))) storage.removeItem(k)
      if ('caches' in window)
        for (const name of await caches.keys())
          if (name.startsWith('piratao9-static-')) await caches.delete(name)
      if ('serviceWorker' in navigator) {
        const r = await navigator.serviceWorker.getRegistration()
        if (r?.active?.scriptURL === location.origin + '/sw.js') await r.unregister()
      }
      location.replace('/')
    } catch {
      tell('O navegador bloqueou a limpeza. Use as configurações de dados do site.')
    }
  }
  return (
    <div className="flex gap-4 items-center flex-wrap">
      {install && (
        <button
          className="backLink"
          onClick={async () => {
            try {
              await install.prompt()
              await install.userChoice
            } finally {
              pending = undefined
              offer(undefined)
            }
          }}
        >
          <Download size={16} />
          Instalar aplicativo
        </button>
      )}
      {update && (
        <button className="btn primary" onClick={activate}>
          <RefreshCw size={16} />
          Atualizar aplicativo
        </button>
      )}
      <button className="backLink" onClick={clear}>
        <Trash2 size={16} />
        Limpar dados do dispositivo
      </button>
      {msg && <span role="status">{msg}</span>}
    </div>
  )
}
