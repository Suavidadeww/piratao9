import { test, expect } from '@playwright/test'
import { createHash } from 'node:crypto'
import codec from 'bencode'
import catalog from '../src/modules/catalog.json' with { type: 'json' }
test.use({ baseURL: 'http://127.0.0.1:4200' })
test('WebTorrent exige consentimento, lê vídeo autorizado e desconecta', async ({ page }) => {
  const item = catalog.find((t) => t.kind === 'filme')!
  const base = 'https://project.supabase.co/storage/v1/object/public/media/'
  const source = {
    id: 'p2p',
    provider: 'torrent',
    url: base + 'demo.torrent',
    position: 0,
    authorized: true,
    available: true,
    rights: 'Própria',
    status: 'publicado',
    quality: 'SD',
    language: 'pt-BR',
  }
  const video = Buffer.from(
    await page.evaluate(async () => {
      const canvas = document.createElement('canvas')
      const ctx = canvas.getContext('2d')!
      const stream = canvas.captureStream(15)
      const recorder = new MediaRecorder(stream, { mimeType: 'video/webm;codecs=vp8' })
      const done = new Promise<Blob>(
        (resolve) => (recorder.ondataavailable = (e) => resolve(e.data)),
      )
      recorder.start()
      for (let i = 0; i < 10; i++) {
        ctx.fillStyle = i % 2 ? 'black' : 'white'
        ctx.fillRect(0, 0, 300, 150)
        await new Promise((r) => setTimeout(r, 70))
      }
      recorder.stop()
      stream.getTracks().forEach((t) => t.stop())
      return Array.from(new Uint8Array(await (await done).arrayBuffer()))
    }),
  )
  const torrent = codec.encode({
    announce: 'wss://tracker.openwebtorrent.com',
    info: {
      name: 'demo.webm',
      length: video.length,
      'piece length': 1048576,
      pieces: createHash('sha1').update(video).digest(),
    },
    'url-list': [base + 'demo.webm'],
  })
  let downloads = 0
  type Peer = { send: (s: string) => void }
  const peers = new Map<string, Peer>()
  const hashes = new Set<string>()
  await page.context().routeWebSocket('wss://tracker.openwebtorrent.com/**', (socket) => {
    socket.onMessage((raw) => {
      const m = JSON.parse(String(raw))
      if (m.action !== 'announce' || m.event === 'stopped') return
      hashes.add(m.info_hash)
      peers.set(m.peer_id, socket)
      if (m.answer) peers.get(m.to_peer_id)?.send(JSON.stringify(m))
      else if (m.offers?.length) {
        for (const [id, peer] of peers) {
          if (id !== m.peer_id)
            peer.send(
              JSON.stringify({
                action: 'announce',
                info_hash: m.info_hash,
                peer_id: m.peer_id,
                ...m.offers[0],
              }),
            )
        }
      }
    })
  })
  await page.context().addInitScript(() => {
    const RTC = window.RTCPeerConnection
    window.RTCPeerConnection = class extends RTC {
      constructor(configuration?: RTCConfiguration) {
        super({ ...configuration, iceServers: [] })
      }
    }
  })
  await page.route('https://project.supabase.co/**', async (r) => {
    const path = new URL(r.request().url()).pathname
    if (path.endsWith('/titles')) return r.fulfill({ json: [{ ...item, main_source: source.url }] })
    if (path.endsWith('/players')) return r.fulfill({ json: [source] })
    if (path.endsWith('.torrent')) {
      downloads++
      return r.fulfill({ body: Buffer.from(torrent) })
    }
    if (path.endsWith('.webm'))
      return r.fulfill({
        status: 206,
        body: video,
        headers: { 'Content-Range': 'bytes 0-' + (video.length - 1) + '/' + video.length },
      })
    return r.fulfill({ json: [] })
  })
  await page.goto('/')
  await page.getByRole('link', { name: 'Assistir', exact: true }).first().click()
  await expect(page.getByText('Aceitar e reproduzir')).toBeVisible()
  expect(downloads).toBe(0)
  expect(peers.size).toBe(0)
  await page.getByText('Aceitar e reproduzir').click()
  await expect(page.getByText('WebTorrent conectado')).toBeVisible({ timeout: 12000 })
  expect(downloads).toBe(1)
  await page.locator('video').evaluate((v: HTMLVideoElement) => v.play())
  await expect
    .poll(() => page.locator('video').evaluate((v: HTMLVideoElement) => v.currentTime))
    .toBeGreaterThan(0)
  await expect.poll(() => peers.size).toBe(1)
  const hash = createHash('sha1')
    .update(codec.encode(codec.decode(torrent).info))
    .digest('hex')
  const viewer = await page.context().newPage()
  const errors: string[] = []
  viewer.on('pageerror', (e) => errors.push(e.message))
  await viewer.route('https://project.supabase.co/**', async (r) => {
    const path = new URL(r.request().url()).pathname
    const url = '/webtorrent/' + hash
    if (path.endsWith('/titles')) return r.fulfill({ json: [{ ...item, main_source: url }] })
    if (path.endsWith('/players')) return r.fulfill({ json: [{ ...source, url }] })
    return r.fulfill({ json: [] })
  })
  await viewer.goto('/titulo/' + item.id + '/assistir')
  await viewer.getByText('Aceitar e reproduzir').click()
  await expect.poll(() => peers.size, { timeout: 10000 }).toBe(2)
  expect(hashes.size).toBe(1)
  await expect(viewer.getByText('WebTorrent conectado')).toBeVisible({ timeout: 12000 })
  await expect
    .poll(() => viewer.locator('video').evaluate((v: HTMLVideoElement) => v.currentTime))
    .toBeGreaterThan(0)
  await viewer.getByText('Desconectar').click()
  expect(errors).toEqual([])
  await viewer.close()
  await page.getByText('Desconectar').click()
  await expect(page.locator('video')).toHaveCount(0)
  await expect(page.getByText('Aceitar e reproduzir')).toBeVisible()
})

test('magnet sem participantes informa a espera e permite sair', async ({ page }) => {
  const item = catalog.find((t) => t.kind === 'filme')!
  const url = '/webtorrent/' + 'a'.repeat(40)
  await page.route('https://project.supabase.co/**', (route) => {
    const path = new URL(route.request().url()).pathname
    const player = {
      id: 'offline',
      provider: 'torrent',
      url,
      position: 0,
      authorized: true,
      available: true,
      rights: 'Própria',
      status: 'publicado',
      quality: 'SD',
      language: 'pt-BR',
    }
    return route.fulfill({
      json: path.endsWith('/titles')
        ? [{ ...item, main_source: url }]
        : path.endsWith('/players')
          ? [player]
          : [],
    })
  })
  await page.routeWebSocket('wss://tracker.openwebtorrent.com/**', (socket) =>
    socket.onMessage((raw) => {
      const m = JSON.parse(String(raw))
      if (m.event !== 'stopped')
        socket.send(
          JSON.stringify({
            action: 'announce',
            info_hash: m.info_hash,
            complete: 0,
            incomplete: 1,
            interval: 120,
          }),
        )
    }),
  )
  await page.goto('/titulo/' + item.id + '/teste/assistir')
  await page.getByText('Aceitar e reproduzir').click()
  await expect(page.getByText(/A conexão pode levar/)).toBeVisible()
  await expect(page.locator('video')).toBeHidden()
  await expect(page.getByText(/Ainda não há participantes/)).toBeVisible({ timeout: 14000 })
  await page.getByText('Desconectar').click()
  await expect(page.getByText('Aceitar e reproduzir')).toBeVisible()
})
