import { useEffect, useRef, useState } from 'react'
import { ExternalLink } from 'lucide-react'
import { configured, database } from '../services/public'
import type { Creative } from '../types/database'
import { GoogleAd } from './Consent'
import './ads.css'
const session = globalThis.crypto?.randomUUID?.()
type Slot = 'home' | 'between' | 'sidebar' | 'details' | 'player' | 'search' | 'footer'
const measures = new Map<string, Promise<boolean>>()
async function measure(ad: Creative, action: 'impression' | 'click') {
  if (!session) return false
  const { data, error } = await database().rpc('measure_ad', {
    session_key: session,
    receipt: ad.receipt,
    action,
  })
  return !error && data === true
}
function Direct({ ad, slot }: { ad: Creative; slot: Slot }) {
  const ref = useRef<HTMLAnchorElement>(null)
  const [loaded, ready] = useState(ad.format === 'button')
  const [hidden, hide] = useState(false)
  useEffect(() => {
    const el = ref.current
    if (!el || !loaded || hidden || !('IntersectionObserver' in window)) return
    let timer: number | undefined,
      visible = false
    function check() {
      clearTimeout(timer)
      if (visible && !document.hidden && !measures.has(ad.receipt)) {
        timer = window.setTimeout(() => {
          if (!visible || document.hidden || measures.has(ad.receipt)) return
          const task = measure(ad, 'impression').catch(() => false)
          measures.set(ad.receipt, task)
          window.setTimeout(() => measures.delete(ad.receipt), 1800000)
        }, 1100)
      }
    }
    const observer = new IntersectionObserver(
      ([entry]) => {
        visible = entry.intersectionRatio >= 0.5
        check()
      },
      { threshold: [0, 0.5] },
    )
    observer.observe(el)
    document.addEventListener('visibilitychange', check)
    return () => {
      clearTimeout(timer)
      observer.disconnect()
      document.removeEventListener('visibilitychange', check)
    }
  }, [ad, loaded, hidden])
  if (hidden || (ad.url !== null && !/^https:\/\/[\w.-]+(\/|$)/.test(ad.url))) return null
  const headline = ad.headline || ad.sponsor
  return (
    <aside className={'p9promo promo-' + ad.format + ' at-' + slot} aria-label="Publicidade">
      <small>Publicidade · Patrocinado por {ad.sponsor}</small>
      <a
        ref={ref}
        href={ad.url ?? undefined}
        target="_blank"
        rel="sponsored noopener noreferrer"
        referrerPolicy="no-referrer"
        onClick={(e) => {
          if (!ad.url || !e.isTrusted || document.hidden) return
          const seen = measures.get(ad.receipt)
          if (!seen) return
          measures.set(ad.receipt, Promise.resolve(false))
          void seen.then((valid) => valid && measure(ad, 'click')).catch(() => {})
        }}
      >
        {ad.format !== 'button' && ad.image && (
          <picture>
            {ad.mobile_image && <source media="(max-width:680px)" srcSet={ad.mobile_image} />}
            <img
              src={ad.image}
              loading="lazy"
              decoding="async"
              referrerPolicy="no-referrer"
              onError={() => hide(true)}
              onLoad={() => ready(true)}
              alt={'Anúncio de ' + ad.sponsor}
            />
          </picture>
        )}
        <div>
          <strong>{headline}</strong>
          {ad.copy_text && <p>{ad.copy_text}</p>}
          {ad.url && (
            <span>
              {ad.format === 'linked' ? 'Visitar parceiro' : 'Conhecer anunciante'}{' '}
              <ExternalLink size={15} />
            </span>
          )}
        </div>
      </a>
    </aside>
  )
}
export function Ads({ slot }: { slot: Slot }) {
  const ref = useRef<HTMLDivElement>(null)
  const [ad, set] = useState<Creative | null>()
  useEffect(() => {
    const el = ref.current
    if (!el || !configured || !session || !('IntersectionObserver' in window)) return
    let active = true
    const observer = new IntersectionObserver(
      ([entry]) => {
        if (!entry.isIntersecting) return
        observer.disconnect()
        void database()
          .rpc('serve_ad', { placement: slot, session_key: session })
          .then(({ data, error }) => {
            if (active && !error) set(data)
          })
      },
      { rootMargin: '350px' },
    )
    observer.observe(el)
    return () => {
      active = false
      observer.disconnect()
    }
  }, [slot])
  useEffect(() => {
    if (!ad?.expires_at) return
    const end = Date.parse(ad.expires_at)
    const id = window.setInterval(() => {
      if (Date.now() >= end) set(null)
    }, 10000)
    return () => clearInterval(id)
  }, [ad])
  if (!configured) return null
  return (
    <div ref={ref} className={'adspace adspace-' + slot}>
      {ad ? (
        <Direct key={ad.receipt} ad={ad} slot={slot} />
      ) : ad === null && slot === 'between' ? (
        <GoogleAd />
      ) : null}
    </div>
  )
}
