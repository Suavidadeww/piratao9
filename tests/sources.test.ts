import { it, expect } from 'vitest'
import { allowed } from '../src/services/sources'
it('confere domínios, protocolos e formatos antes de incorporar', () => {
  for (const raw of [
    'javascript:alert(1)',
    '<script>',
    'http://youtu.be/abcdefghijk',
    'https://youtu.be.example.org/abcdefghijk',
    'https://youtu.be/abcdefghijk?autoplay=1',
    'https://youtu.be@invalid.test/abcdefghijk',
  ])
    expect(allowed('youtube', raw)).toBe(false)
  expect(allowed('youtube', 'https://youtu.be/abcdefghijk')).toBe(true)
  const manifest = 'https://project.supabase.co/storage/v1/object/public/media/demo.torrent'
  expect(allowed('torrent', manifest)).toBe(true)
  expect(allowed('torrent', manifest + '?url=other')).toBe(false)
  expect(allowed('torrent', 'magnet:?xt=invalid')).toBe(false)
  expect(allowed('torrent', manifest.replace('supabase.co', 'supabase.co.example.org'))).toBe(false)
  expect(allowed('vimeo', 'https://vimeo.com/12345')).toBe(true)
  expect(allowed('iframe', 'https://example.org/embed/1')).toBe(false)
  expect(allowed('external', 'https://www.netflix.com.evil.test/1')).toBe(false)
  expect(allowed('hls', 'https://abc.supabase.co/storage/v1/object/public/video/index.m3u8')).toBe(
    true,
  )
  expect(allowed('mp4', 'https://abc.supabase.co/storage/v1/object/public/video/index.m3u8')).toBe(
    false,
  )
})
