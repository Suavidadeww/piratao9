import { test, expect } from '@playwright/test'
import data from '../src/modules/catalog.json' with { type: 'json' }
test.use({ baseURL: 'http://127.0.0.1:4200' })
test('erro, nova tentativa e catálogo vazio com API simulada', async ({ page }) => {
  let fail = true
  await page.route('https://project.supabase.co/rest/v1/titles**', (route) =>
    route.fulfill(fail ? { status: 403, json: { message: 'Denied' } } : { json: [] }),
  )
  await page.goto('/')
  await expect(page.getByText('Não foi possível carregar o catálogo')).toBeVisible()
  fail = false
  await page.getByText('Tentar novamente').click()
  await expect(page.getByText('Catálogo vazio')).toBeVisible()
})
test('login e edição administrativa com API simulada', async ({ page }) => {
  const user = {
    id: '11111111-1111-4111-8111-111111111111',
    email: 'admin@example.org',
    role: 'authenticated',
    aud: 'authenticated',
    app_metadata: {},
    user_metadata: {},
    created_at: new Date().toISOString(),
  }
  let current = { ...data[0] }
  const savedLinks: {
    url: string
    provider: string
    position: number
    status: string
    movie_id?: string
    series_id?: string
  }[] = []
  let allowed = false
  const publishing: boolean[] = []
  await page.route('https://project.supabase.co/**', (route) => {
    const req = route.request()
    const path = new URL(req.url()).pathname
    if (path.endsWith('/tmdb')) {
      const a = req.postDataJSON()
      if (a.action === 'history')
        return route.fulfill({
          json: {
            settings: { enabled: false, auto_publish: false, hour: 6, pages: 1, feeds: [] },
            logs: [],
            pages: 0,
          },
        })
      if (a.action === 'search')
        return route.fulfill({
          json: {
            page: 1,
            pages: 1,
            items: [1, 2].map((id) => ({ id, title: 'Teste ' + id, kind: 'movie' })),
          },
        })
      if (a.action === 'import') {
        publishing.push(a.publish)
        return route.fulfill({ json: { detail: 'Teste' } })
      }
    }
    if (path.endsWith('/players')) {
      if (req.method() === 'POST') savedLinks.push(...req.postDataJSON())
      return route.fulfill({ json: savedLinks.map((r, i) => ({ ...r, id: String(i) })) })
    }
    if (path.endsWith('/token'))
      return route.fulfill({
        json: {
          user,
          expires_in: 3600,
          access_token: 'test-token',
          token_type: 'bearer',
          refresh_token: 'test-refresh',
        },
      })
    if (path.endsWith('/user')) return route.fulfill({ json: user })
    if (path.endsWith('/admins'))
      return route.fulfill({ json: allowed ? [{ user_id: user.id }] : [] })
    if (path.endsWith('/titles')) {
      if (req.method() === 'PATCH') {
        current = req.postDataJSON()
        return route.fulfill({ json: { id: current.id } })
      }
      return route.fulfill({ json: [current] })
    }
    return route.fulfill({ status: 204 })
  })
  await page.goto('/admin')
  await page.getByLabel('E-mail').fill(user.email)
  await page.getByLabel('Senha').fill('example-password')
  await page.getByRole('button', { name: 'Entrar' }).click()
  await expect(page.getByRole('alert')).toContainText('acesso não autorizado')
  allowed = true
  await page.getByRole('button', { name: 'Entrar' }).click()
  await page.setViewportSize({ width: 375, height: 800 })
  await page.locator('.studio nav').getByText('Players', { exact: true }).click()
  await page.getByRole('button', { name: 'Cadastro completo', exact: true }).click()
  await expect(page.getByRole('combobox', { name: 'Tipo', exact: true })).toBeVisible()
  expect(await page.evaluate(() => document.documentElement.scrollWidth)).toBe(375)
  await page.locator('.studio nav').getByText('Dashboard').click()
  await page.setViewportSize({ width: 1280, height: 860 })
  await page
    .locator('.studio nav')
    .getByText(current.kind === 'filme' ? 'Filmes' : 'Séries', { exact: true })
    .click()
  await page.getByRole('button', { name: 'Players de ' + current.title }).click()
  await page.setViewportSize({ width: 320, height: 720 })
  const links = page.getByLabel('Link do player')
  await links.fill('https://youtu.be/abcdefghijk?si=test\nhttps://vimeo.com/12345')
  expect(await page.evaluate(() => document.documentElement.scrollWidth)).toBe(320)
  await page.getByLabel('Tenho autorização para usar estes links.').check()
  await page.getByRole('button', { name: 'Publicar 2 players' }).click()
  await expect(page.getByText(/Players publicados em/)).toBeVisible()
  expect(savedLinks.map((s) => [s.provider, s.position, s.status])).toEqual([
    ['youtube', 0, 'publicado'],
    ['vimeo', 1, 'publicado'],
  ])
  expect(savedLinks[0].movie_id ?? savedLinks[0].series_id).toBe(current.id)
  await links.fill('https://www.youtube.com/watch?v=abcdefghijk')
  await expect(page.getByText(/este link já foi adicionado/)).toBeVisible()
  await links.fill('https://vimeo.com/8888')
  await page.getByLabel('Tenho autorização para usar estes links.').check()
  await page.getByRole('button', { name: 'Publicar player', exact: true }).click()
  await expect(page.getByText(/Player publicado em/)).toBeVisible()
  expect(savedLinks[2].position).toBe(1)
  const hash = 'c'.repeat(40)
  await links.fill('magnet:?xt=urn:btih:' + hash + '&dn=Teste')
  await page.getByLabel('Tenho autorização para reprodução e distribuição P2P.').check()
  await page.getByRole('button', { name: 'Publicar player', exact: true }).click()
  await expect.poll(() => savedLinks[3]?.url).toBe('/webtorrent/' + hash)
  expect(savedLinks[3].provider).toBe('torrent')
  await expect(links).toHaveValue('')
  await page.setViewportSize({ width: 1280, height: 860 })
  await page.getByRole('button', { name: 'Cadastro completo', exact: true }).click()
  await expect(page.getByLabel('Destino')).toHaveValue(
    (current.kind === 'filme' ? 'movie_id:' : 'series_id:') + current.id,
  )
  await page.getByRole('combobox', { name: 'Tipo', exact: true }).selectOption('torrent')
  await expect(page.locator('input[name=manifest]')).toBeVisible()
  await page.locator('.studio nav').getByText('Dashboard').click()
  await page.getByText('Importar do TMDB').click()
  await page.getByLabel('Nome ou ID do TMDB').fill('Teste')
  await page.getByRole('button', { name: 'Pesquisar', exact: true }).last().click()
  await page.getByText('Selecionar página').click()
  await page.getByText('Importar seleção (2)').click()
  await expect(page.getByText(/Novos títulos publicados no site/)).toBeVisible()
  expect(publishing).toEqual([true, true])
  await page.getByLabel('Publicar novos títulos na página inicial após importar').uncheck()
  await page.getByText('Selecionar página').click()
  await page.getByText('Importar seleção (2)').click()
  await expect(page.getByText(/Novos títulos salvos como rascunho/)).toBeVisible()
  expect(publishing).toEqual([true, true, false, false])
  await page.getByText('Fechar importador').click()
  await page.getByText(current.title).click()
  await page.getByLabel('Título', { exact: true }).fill('Novo nome')
  await page.getByText('Salvar título').click()
  await expect(page.getByText('Novo nome')).toBeVisible()
  await page.getByText('Sair', { exact: true }).click()
  await expect(page.getByLabel('Senha')).toBeVisible()
})
test('player nativo retoma o episódio certo após recarregar e remove concluídos', async ({
  page,
}) => {
  const item = {
    ...data[1],
    episodes: [
      { title: 'Episódio 1', url: 'https://midia.example/1.wav' },
      { title: 'Episódio 2', url: 'https://midia.example/2.wav' },
    ],
  }
  await page.route('https://project.supabase.co/rest/v1/titles**', (r) =>
    r.fulfill({ json: [item] }),
  )
  await page.route('https://project.supabase.co/rest/v1/players**', (r) =>
    r.fulfill({
      json: [
        {
          id: '1',
          provider: 'mp4',
          label: 'Original',
          language: 'pt-BR',
          quality: 'HD',
          authorized: true,
          available: true,
          status: 'publicado',
          rights: 'Própria',
          position: 0,
          url: 'https://project.supabase.co/storage/v1/object/public/media/sample.mp4',
        },
        ...[true, false].map((available, i) => ({
          id: 'extra' + i,
          provider: 'external',
          language: 'pt-BR',
          quality: 'HD',
          label: available ? 'Oficial' : 'Indisponível',
          position: 2,
          status: 'publicado',
          url: 'https://www.netflix.com/title/1',
          rights: 'Autorizado',
          authorized: true,
          available,
        })),
      ],
    }),
  )
  // Faixa PCM sem som para exercitar os eventos nativos sem depender de rede.
  const size = 8000 * 30
  const sample = Buffer.alloc(44 + size, 128)
  sample.write('RIFF', 0)
  sample.writeUInt32LE(size + 36, 4)
  sample.write('WAVEfmt ', 8)
  sample.writeUInt32LE(16, 16)
  sample.writeUInt16LE(1, 20)
  sample.writeUInt16LE(1, 22)
  sample.writeUInt32LE(8000, 24)
  sample.writeUInt32LE(8000, 28)
  sample.writeUInt16LE(1, 32)
  sample.writeUInt16LE(8, 34)
  sample.write('data', 36)
  sample.writeUInt32LE(size, 40)
  await page.route('https://project.supabase.co/storage/**', (r) => {
    const first = Number(
      r
        .request()
        .headers()
        .range?.match(/bytes=(\d+)/)?.[1] ?? 0,
    )
    return r.fulfill({
      status: 206,
      headers: {
        'Accept-Ranges': 'bytes',
        'Content-Range': 'bytes ' + first + '-' + (sample.length - 1) + '/' + sample.length,
      },
      body: sample.subarray(first),
      contentType: 'audio/wav',
    })
  })
  await page.goto('/titulo/' + item.id)
  await page.getByText('Episódio 2', { exact: true }).click()
  await expect(page.getByRole('button', { name: /Indisponível/ })).toHaveCount(0)
  await page.getByRole('button', { name: /Oficial ·/ }).click()
  await expect(page.getByText('Abrir plataforma oficial')).toBeVisible()
  await page.getByRole('button', { name: /Original ·/ }).click()
  await page.getByRole('button', { name: 'Reportar player' }).click()
  await expect(page.locator('dialog')).toBeVisible()
  await page.keyboard.press('Escape')
  const video = page.locator('video')
  await expect.poll(() => video.evaluate((el: HTMLVideoElement) => el.duration)).toBe(30)
  await expect
    .poll(() =>
      video.evaluate((el: HTMLVideoElement) => (el.seekable.length ? el.seekable.end(0) : 0)),
    )
    .toBe(30)
  await video.evaluate((el: HTMLVideoElement) => {
    el.currentTime = 12
  })
  await expect
    .poll(() => page.evaluate(() => localStorage.getItem('piratao9:device:v1')))
    .toContain('"seconds":12')
  await page.goto('/')
  const shelf = page.getByRole('region', { name: 'Continuar assistindo' })
  await shelf.locator('article a').click()
  await expect(page).toHaveURL(/episodio=1/)
  await expect.poll(() => video.evaluate((el: HTMLVideoElement) => el.currentTime)).toBe(12)
  await video.evaluate((el: HTMLVideoElement) => {
    el.currentTime = 30
  })
  await expect
    .poll(() => page.evaluate(() => localStorage.getItem('piratao9:device:v1')))
    .toContain('"finished":true')
  await page.goto('/')
  await expect(shelf).toContainText('Comece um vídeo')
})
