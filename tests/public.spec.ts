import { test, expect } from '@playwright/test'
import items from '../src/modules/catalog.json' with { type: 'json' }
test.use({ baseURL: 'http://127.0.0.1:4200' })
test('publicidade direta só mede uma impressão visível e não carrega scripts do Google', async ({
  page,
}) => {
  const events: string[] = []
  const google: string[] = []
  page.on('request', (r) => {
    if (r.url().includes('googlesyndication')) google.push(r.url())
  })
  await page.route('https://project.supabase.co/**', (r) => {
    const req = r.request(),
      path = new URL(req.url()).pathname
    if (path.endsWith('/titles')) return r.fulfill({ json: items.slice(0, 3) })
    if (path.endsWith('/serve_ad'))
      return r.fulfill({
        json:
          req.postDataJSON().placement === 'home'
            ? {
                receipt: 'sample',
                headline: 'Plano cultural',
                sponsor: 'Anunciante',
                format: 'button',
                url: 'https://example.org/',
              }
            : null,
      })
    if (path.endsWith('/measure_ad')) {
      events.push(req.postDataJSON().action)
      return r.fulfill({ json: true })
    }
    return r.fulfill({ json: [] })
  })
  await page.goto('/')
  const ad = page.getByRole('complementary', { name: 'Publicidade' })
  await ad.scrollIntoViewIfNeeded()
  await expect(ad).toContainText('Patrocinado por Anunciante')
  await expect.poll(() => events.length).toBe(1)
  const link = ad.locator('a')
  await link.evaluate((el) => el.addEventListener('click', (e) => e.preventDefault()))
  await link.evaluate((el) => (el as HTMLAnchorElement).click())
  expect(events).toEqual(['impression'])
  await link.click()
  await expect.poll(() => events).toEqual(['impression', 'click'])
  await page.getByRole('link', { name: 'Privacidade', exact: true }).click()
  await expect(page.getByRole('heading', { name: 'Seus direitos' })).toBeVisible()
  expect(google).toEqual([])
})
test('pedido de direitos autorais gera protocolo sem login', async ({ page }) => {
  await page.route('https://project.supabase.co/**', (r) => {
    if (r.request().url().endsWith('/contact_site')) {
      expect(r.request().postDataJSON().topic).toBe('direitos')
      return r.fulfill({ json: 'ABC-123' })
    }
    return r.fulfill({ json: [] })
  })
  await page.goto('/direitos-autorais')
  await page.getByLabel('E-mail para resposta').fill('user@example.org')
  await page.getByLabel('Mensagem').fill('Solicito revisão do material.')
  await page.getByText('Enviar solicitação').click()
  await expect(page.getByText(/Protocolo ABC-123/)).toBeVisible()
})
