import { useEffect, useState, useSyncExternalStore, useRef } from 'react'
import { Link } from 'react-router-dom'
const client = import.meta.env.VITE_ADSENSE_CLIENT ?? ''
const unit = import.meta.env.VITE_ADSENSE_SLOT ?? ''
export const enabled =
  import.meta.env.PROD &&
  import.meta.env.VITE_ADSENSE_APPROVED === 'true' &&
  /^ca-pub-\d{16}$/.test(client) &&
  /^\d{1,15}$/.test(unit)
const key = 'piratao9:ads:v1'
type Choice = 'yes' | 'no' | ''
let session: Choice = ''
function read(): Choice {
  try {
    const stored = JSON.parse(localStorage.getItem(key) ?? 'null')
    if (stored?.until > Date.now() && ['yes', 'no'].includes(stored.value)) return stored.value
  } catch {
    return session
  }
  return session
}
function listen(fn: () => void) {
  window.addEventListener('storage', fn)
  window.addEventListener('preferences', fn)
  return () => {
    window.removeEventListener('storage', fn)
    window.removeEventListener('preferences', fn)
  }
}
function choose(value: Choice) {
  session = value
  try {
    localStorage.setItem(key, JSON.stringify({ value, until: Date.now() + 180 * 86400000 }))
    session = ''
  } catch {
    /* sessão apenas */
  }
  window.dispatchEvent(new Event('preferences'))
}
export function Preferences({ inline = false }: { inline?: boolean }) {
  const choice = useSyncExternalStore(listen, read)
  if (inline && (!enabled || choice)) return null
  return (
    <section
      aria-label="Preferências de publicidade"
      className={inline ? 'wrap consent' : 'consent'}
    >
      <h2>Cookies de publicidade</h2>
      <p>
        As campanhas diretas funcionam sem cookies de publicidade.{' '}
        {enabled
          ? 'Com sua permissão, o Google AdSense poderá usar cookies, endereço IP e dados do navegador para exibir e medir anúncios.'
          : 'O Google AdSense está desativado nesta versão.'}{' '}
        Sua escolha fica neste navegador por até 180 dias. Recusar não limita o catálogo.
      </p>
      <Link className="underline" to="/privacidade">
        Como usamos seus dados
      </Link>
      {enabled && (
        <>
          <div className="flex flex-wrap gap-3 mt-4">
            <button
              className="btn glass"
              aria-pressed={choice === 'no'}
              onClick={() => choose('no')}
            >
              Recusar opcionais
            </button>
            <button
              className="btn glass"
              aria-pressed={choice === 'yes'}
              onClick={() => choose('yes')}
            >
              Permitir publicidade do Google
            </button>
          </div>
          <p role="status">
            {choice === 'yes'
              ? 'Permissão concedida.'
              : choice === 'no'
                ? 'Cookies opcionais recusados.'
                : 'O Google permanece bloqueado até você permitir.'}
          </p>
        </>
      )}
    </section>
  )
}
function GoogleBlock() {
  const el = useRef<HTMLModElement>(null)
  const [hidden, hide] = useState(false)
  useEffect(() => {
    const node = el.current
    if (!node || !('IntersectionObserver' in window)) return
    let active = true
    const observer = new IntersectionObserver(
      ([entry]) => {
        if (!entry.isIntersecting || !node.clientWidth) return
        observer.disconnect()
        void fetch('/api/ad-region', { credentials: 'omit', cache: 'no-store', redirect: 'error' })
          .then((r) => (r.ok ? r.json() : null))
          .then((data) => {
            if (!active || data?.eligible !== true || read() !== 'yes') {
              if (active) hide(true)
              return
            }
            if (!document.getElementById('p9-google-ads')) {
              const script = document.createElement('script')
              script.async = true
              script.id = 'p9-google-ads'
              script.crossOrigin = 'anonymous'
              script.src =
                'https://pagead2.googlesyndication.com/pagead/js/adsbygoogle.js?client=' + client
              script.onerror = () => {
                script.remove()
                if (active) hide(true)
              }
              document.head.append(script)
            }
            const global = window as Window & { adsbygoogle?: object[] }
            ;(global.adsbygoogle ??= []).push({})
          })
          .catch(() => {
            if (active) hide(true)
          })
      },
      { rootMargin: '180px' },
    )
    observer.observe(node)
    return () => {
      active = false
      observer.disconnect()
    }
  }, [])
  if (hidden) return null
  return (
    <section className="wrap p9google">
      <small>Publicidade</small>
      <ins
        ref={el}
        className="adsbygoogle"
        style={{ display: 'block' }}
        data-ad-client={client}
        data-ad-slot={unit}
        data-ad-format="auto"
        data-full-width-responsive="true"
      />
    </section>
  )
}
export function GoogleAd() {
  const choice = useSyncExternalStore(listen, read)
  return enabled && choice === 'yes' ? <GoogleBlock /> : null
}
export function ConsentGuard() {
  const choice = useSyncExternalStore(listen, read)
  useEffect(() => {
    if (enabled && choice !== 'yes' && document.getElementById('p9-google-ads')) location.reload()
  }, [choice])
  return null
}
