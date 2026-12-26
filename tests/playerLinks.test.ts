import { expect, it } from 'vitest'
import { detectLink, parseLinks } from '../src/admin/playerLinks'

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
