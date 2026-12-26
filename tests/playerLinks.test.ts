import { expect, it } from 'vitest'
import { magnetUri } from '../src/services/magnet'
import { detectLink, parseLinks } from '../src/admin/playerLinks'

it('aceita magnet v1 e ignora endpoints externos e informações privadas', () => {
  const hash = 'a'.repeat(40)
  const url = '/webtorrent/' + hash
  const input =
    'magnet:?xt=urn:btih:' +
    hash.toUpperCase() +
    '&dn=Movie&tr=https://example.org/private&xs=http://example.org/movie'
  expect(detectLink(input)).toEqual({ provider: 'torrent', url })
  expect(magnetUri(url)).toBe(
    'magnet:?xt=urn:btih:' + hash + '&tr=wss%3A%2F%2Ftracker.openwebtorrent.com',
  )
  expect(detectLink('magnet:?xt=urn:btih:' + 'A'.repeat(32))?.url).toBe(
    '/webtorrent/' + '0'.repeat(40),
  )
  expect(detectLink('magnet:?xt=urn:btih:invalid')).toBeUndefined()
  expect(detectLink(input + '&xt=urn:btih:' + hash)).toBeUndefined()
  expect(parseLinks(input, [url]).errors.length).toBe(1)
})
it('normaliza links compartilhados sem salvar parâmetros de rastreamento', () => {
  expect(detectLink(' https://m.youtube.com/shorts/abcdefghijk?si=abc ')).toEqual({
    provider: 'youtube',
    url: 'https://youtu.be/abcdefghijk',
  })
  expect(detectLink('https://player.vimeo.com/video/1234?autoplay=1')?.url).toBe(
    'https://vimeo.com/1234',
  )
  expect(
    detectLink('https://project.supabase.co/storage/v1/object/public/media/filme.m3u8')?.provider,
  ).toBe('hls')
  expect(detectLink('https://youtu.be.evil.example/abcdefghijk')).toBeUndefined()
  expect(detectLink('https://user@www.youtube.com/watch?v=abcdefghijk')).toBeUndefined()
})
it('localiza duplicatas e links inválidos preservando a numeração das linhas', () => {
  const result = parseLinks(
    'https://youtu.be/abcdefghijk\n\nhttps://vimeo.com/123\nhttps://vimeo.com/123\njavascript:alert(1)',
    ['https://www.youtube.com/watch?v=abcdefghijk'],
  )
  expect(result.links).toHaveLength(1)
  expect(result.errors.map((e) => e.split(' —')[0])).toEqual(['Linha 1', 'Linha 4', 'Linha 5'])
})
