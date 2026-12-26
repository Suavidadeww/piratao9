import { test, expect } from '@playwright/test'
test('dez seções, carrosséis, gêneros e preferências', async ({ page }) => {
  await page.goto('/')
  await expect(page.locator('main h2')).toHaveCount(10)
  const shelf = page.getByRole('region', { name: 'Destaques', exact: true })
  const row = shelf.locator('.strip')
  await shelf.getByLabel('Avançar em Destaques').click()
  await expect.poll(() => row.evaluate((e) => e.scrollLeft)).toBeGreaterThan(40)
  await shelf.getByLabel('Voltar em Destaques').click()
  await expect.poll(() => row.evaluate((e) => e.scrollLeft)).toBeLessThan(4)
  const links = row.getByRole('link')
  await links.first().focus()
  await page.keyboard.press('ArrowRight')
  await expect(links.nth(1)).toBeFocused()
  await page.keyboard.press('End')
  await expect(links.last()).toBeFocused()
  await page.getByRole('link', { name: 'Animação', exact: true }).click()
  await expect(page.getByLabel('Gênero', { exact: true })).toHaveValue('Animação')
  await page.getByLabel('Ordenar por').selectOption('nome')
  await page.goto('/filmes')
  await expect(page.getByLabel('Ordenar por')).toHaveValue('nome')
})
test('pesquisa com sugestões, seleção por teclado e acessos', async ({ page }) => {
  await page.goto('/')
  const input = page.getByLabel('Buscar filmes e séries')
  await input.fill('duna')
  await expect(page.getByRole('option', { name: /Duna:/ })).toHaveCount(2)
  await input.press('ArrowDown')
  await input.press('Enter')
  await expect(page).toHaveURL(/titulo\/693134/)
  await expect(page.locator('.detail')).toBeVisible()
  await page.goto('/')
  await expect(page.getByRole('region', { name: 'Mais acessados' }).locator('h3')).toHaveText(
    'Duna: Parte Dois',
  )
})
test('filtros combinados e paginação mantêm estado na URL', async ({ page }) => {
  await page.clock.setFixedTime(new Date('2026-12-22T12:00:00Z'))
  await page.goto('/buscar')
  await page.getByLabel('Próxima página').click()
  await expect(page).toHaveURL(/pagina=2/)
  await page.reload()
  await expect(page.getByLabel('Página 2')).toHaveAttribute('aria-current', 'page')
  await page.getByLabel('Tipo de conteúdo').selectOption('serie')
  await page.getByLabel('Ano', { exact: true }).selectOption('2026')
  await page.getByLabel('Avaliação mínima').selectOption('8')
  await expect(page).not.toHaveURL(/pagina=2/)
  await expect(page.getByLabel('Avaliação mínima')).toHaveValue('8')
  await expect(page.getByLabel('Tipo de conteúdo')).toHaveValue('serie')
  await expect(page.locator('article').first()).toBeVisible()
  for (const text of await page.locator('.caption').allTextContents()) {
    expect(text).toContain('2026Série')
    expect(Number(text[0])).toBeGreaterThanOrEqual(8)
  }
  await page.getByRole('link', { name: 'Próximas estreias' }).click()
  await expect(page.locator('article').first()).toContainText('01/01/2027')
  await page.getByRole('link', { name: 'Lançamentos' }).click()
  await expect(page.locator('article').first()).toContainText('Frisco King')
})
test('banner rotativo respeita pausa persistente', async ({ page }) => {
  await page.clock.install()
  await page.goto('/')
  await page.getByLabel('Ativar rotação').click()
  await page.clock.fastForward(9300)
  await expect(page.locator('h1 img')).toHaveAttribute('alt', 'The Last of Us')
  await page.getByLabel('Pausar rotação').click()
  await page.reload()
  await expect(page.getByLabel('Ativar rotação')).toBeVisible()
})
test('retoma trailer pausado via API do YouTube simulada', async ({ page }) => {
  await page.route('https://www.youtube-nocookie.com/**', (r) => r.fulfill({ body: '' }))
  await page.route('https://www.youtube.com/iframe_api', (r) =>
    r.fulfill({
      contentType: 'application/javascript',
      body: `
 window.YT={PlayerState:{PAUSED:2,ENDED:0,PLAYING:1},Player:class{
 constructor(frame,options){setTimeout(()=>options.events.onStateChange({data:2}),50)}
 getCurrentTime(){return 35}
 getDuration(){return 120}
 destroy(){}
 }}
 window.onYouTubeIframeAPIReady()
 `,
    }),
  )
  await page.goto('/titulo/693134-dune-part-two/trailer')
  await expect
    .poll(() => page.evaluate(() => localStorage.getItem('piratao9:device:v1')))
    .toContain('"seconds":35')
  await page.goto('/')
  const shelf = page.getByRole('region', { name: 'Continuar assistindo' })
  await shelf.locator('article a').click()
  await expect(page.locator('iframe')).toHaveAttribute('src', /start=35/)
})
