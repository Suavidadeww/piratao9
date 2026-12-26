import { useLayoutEffect } from 'react'
import { useLocation, useNavigate } from 'react-router-dom'

function moveFocus(key: string) {
  const horizontal = key === 'ArrowRight' || key === 'ArrowLeft'
  const direction = key === 'ArrowLeft' || key === 'ArrowUp' ? -1 : 1
  const controls = Array.from(
    document.querySelectorAll<HTMLElement>(
      'a[href],button:enabled,input:enabled,select:enabled,textarea:enabled,video[controls],iframe',
    ),
  ).filter((el) => el.getClientRects().length)
  const active = document.activeElement
  if (!active || active === document.body || active.tagName === 'MAIN')
    return document.querySelector<HTMLElement>('main .primary,main article a') ?? controls[0]
  function center(el: Element) {
    const r = el.getBoundingClientRect()
    return horizontal
      ? [r.x + r.width / 2, r.y + r.height / 2]
      : [r.y + r.height / 2, r.x + r.width / 2]
  }
  const [start, cross] = center(active)
  let best: HTMLElement | undefined
  let distance = Infinity
  for (const el of controls) {
    const [a, b] = center(el)
    const forward = (a - start) * direction
    const offset = Math.abs(b - cross)
    if (forward < 4 || offset > forward * 1.6 + 30) continue
    const score = forward + offset * 3
    if (score < distance) {
      best = el
      distance = score
    }
  }
  return best
}
export function useNavigation() {
  const { pathname } = useLocation()
  const navigate = useNavigate()
  useLayoutEffect(() => {
    window.scrollTo(0, 0)
    if (!document.activeElement?.matches('input,textarea,select'))
      document.querySelector('main')?.focus({ preventScroll: true })
  }, [pathname])
  useLayoutEffect(() => {
    function onKey(e: KeyboardEvent) {
      if (document.querySelector('dialog[open]')) return
      if (e.defaultPrevented || e.altKey || e.ctrlKey || e.metaKey || e.shiftKey) return
      const el = document.activeElement
      if (
        el?.matches('select,video,textarea') ||
        (el?.matches('input') && e.key !== 'ArrowDown' && e.key !== 'Escape')
      )
        return
      if (e.key === 'Escape' || e.key === 'GoBack' || e.key === 'BrowserBack') {
        if (el?.matches('input')) {
          ;(el as HTMLElement).blur()
          return
        }
        if (window.location.pathname !== '/') {
          e.preventDefault()
          if (window.history.state?.idx > 0) navigate(-1)
          else navigate('/')
        }
      }
      if (e.key.startsWith('Arrow')) {
        const target = moveFocus(e.key)
        if (target) {
          e.preventDefault()
          target.focus()
        }
      }
    }
    window.addEventListener('keydown', onKey)
    return () => window.removeEventListener('keydown', onKey)
  }, [navigate, pathname])
}
