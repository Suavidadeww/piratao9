import { allowed, providers, type Source } from '../services/sources'

const types = Object.keys(providers) as Source['provider'][]

export function detectLink(input: string) {
  const raw = input.trim()
  if (!/^https:\/\//i.test(raw) || /[\s<>"'\\]/.test(raw) || raw.length > 2048) return
  let link: URL
  try {
    link = new URL(raw)
  } catch {
    return
  }
  if (link.username || link.password || link.port) return
  const { hostname, pathname } = link
  if (
    [
      'youtube.com',
      'www.youtube.com',
      'm.youtube.com',
      'youtu.be',
      'www.youtube-nocookie.com',
    ].includes(hostname)
  ) {
    const id =
      hostname === 'youtu.be'
        ? pathname.slice(1)
        : pathname === '/watch'
          ? link.searchParams.get('v')
          : pathname.match(/^\/(?:embed|shorts|live)\/([\w-]{11})\/?$/)?.[1]
    if (!id || !/^[-\w]{11}$/.test(id)) return
    return { provider: 'youtube' as const, url: 'https://youtu.be/' + id }
  }
  if (['vimeo.com', 'www.vimeo.com', 'player.vimeo.com'].includes(hostname)) {
    const id = pathname.match(/^\/(?:video\/)?(\d+)\/?$/)?.[1]
    if (!id || link.searchParams.has('h')) return
    return { provider: 'vimeo' as const, url: 'https://vimeo.com/' + id }
  }
  const provider = types.find((p) => allowed(p, raw))
  if (provider) return { provider, url: provider === 'external' ? link.href : raw }
}

export function parseLinks(text: string, existing: string[]) {
  const seen = new Set(existing.map((url) => detectLink(url)?.url ?? url))
  const links: { provider: Source['provider']; url: string }[] = []
  const errors: string[] = []
  text.split(/\r?\n/).forEach((line, i) => {
    if (!line.trim()) return
    const link = detectLink(line)
    if (!link) errors.push('Linha ' + (i + 1) + ' — use um link HTTPS de um provedor aceito.')
    else if (seen.has(link.url)) errors.push('Linha ' + (i + 1) + ' — este link já foi adicionado.')
    else {
      links.push(link)
      seen.add(link.url)
    }
  })
  return { links, errors }
}
