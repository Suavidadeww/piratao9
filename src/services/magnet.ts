// Only the v1 info hash survives normalization. Never forward supplied endpoints.
export const torrentTracker = 'wss://tracker.openwebtorrent.com'
export const isMagnetPath = (value: string) => /^\/webtorrent\/[0-9a-f]{40}$/.test(value)

export function magnetPath(value: string) {
  if (!/^magnet:\?/i.test(value) || value.length > 16384 || /[<>\r\n]/.test(value)) return
  const topics = new URLSearchParams(value.slice(8))
    .getAll('xt')
    .filter((t) => /^urn:btih:/i.test(t))
  if (topics.length !== 1) return
  const hash = topics[0].slice(9)
  if (/^[a-f0-9]{40}$/i.test(hash)) return '/webtorrent/' + hash.toLowerCase()
  if (!/^[a-z2-7]{32}$/i.test(hash)) return
  const bits = Array.from(hash.toUpperCase(), (c) =>
    'ABCDEFGHIJKLMNOPQRSTUVWXYZ234567'.indexOf(c).toString(2).padStart(5, '0'),
  ).join('')
  return '/webtorrent/' + bits.replace(/.{4}/g, (part) => parseInt(part, 2).toString(16))
}
export function magnetUri(path: string) {
  if (!isMagnetPath(path)) throw Error('Identificador de torrent inválido.')
  return 'magnet:?xt=urn:btih:' + path.slice(12) + '&tr=' + encodeURIComponent(torrentTracker)
}
