import { test, expect } from '@playwright/test'
import { AxeBuilder } from '@axe-core/playwright'
test('destaques, detalhes, trailer e lista persistente', async ({ page }) => {
  await page.route('https://www.youtube-nocookie.com/**', (route) => route.fulfill({ body: '' }))
  await page.route('https://www.youtube.com/iframe_api', (route) => route.abort())
  await page.goto('/')
  await page.getByLabel('Próximo destaque').click()
  await expect(page.locator('h1 img')).toHaveAttribute('alt', 'The Last of Us')
  await page.getByLabel('Destaque anterior').click()
  await page.locator('.save').click()
  await page.getByText('Ver detalhes').click()
  await page.getByText('Assistir trailer').click()
  await expect(page.locator('iframe')).toHaveAttribute('src', /embed\/4upWeOF30zI/)
  await page.getByText('Minha lista', { exact: true }).first().click()
  await page.reload()
  await expect(page.locator('article')).toHaveCount(1)
  await page.locator('.mark').click()
  await expect(page.getByText('Sua lista está vazia')).toBeVisible()
})
test('busca e filtros', async ({ page }) => {
  await page.goto('/')
  await page.getByRole('link', { name: 'Filtros do catálogo' }).click()
  await page.getByLabel('Gênero', { exact: true }).selectOption('Animação')
  await expect(page.getByLabel('Gênero', { exact: true })).toHaveValue('Animação')
  const input = page.getByRole('combobox', { name: 'Buscar filmes e séries' })
  await input.fill('invencivel')
  await expect(page.locator('article')).toHaveCount(1)
  await input.fill('titulo que nao existe')
  await expect(page.getByText('Nenhum título encontrado')).toBeVisible()
  await page.getByText('Limpar filtros').click()
  await expect(page.locator('article')).toHaveCount(12)
})
test('acessibilidade automática e navegação direcional', async ({ page }) => {
  await page.goto('/')
  await expect(page.getByText('Ver detalhes')).toBeVisible()
  const audit = await new AxeBuilder({ page })
    .withTags(['wcag2a', 'wcag2aa', 'wcag21a', 'wcag21aa'])
    .analyze()
  expect(audit.violations.map((v) => [v.id, v.nodes.map((n) => n.target).slice(0, 3)])).toEqual([])
  await page.locator('.primary').first().focus()
  await page.keyboard.press('ArrowRight')
  await expect(page.getByText('Ver detalhes')).toBeFocused()
  await page.keyboard.press('Enter')
  await expect(page.getByRole('region', { name: 'Ficha do título' })).toBeVisible()
  await page.keyboard.press('Escape')
  await expect(page).toHaveURL(/\/$/)
})
test('busca mobile', async ({ page }) => {
  await page.setViewportSize({ width: 375, height: 812 })
  await page.goto('/')
  await page.getByRole('link', { name: 'Buscar', exact: true }).click()
  const box = page.getByRole('combobox', { name: 'Buscar filmes e séries' })
  await expect(box).toBeFocused({ timeout: 2000 })
  await box.fill('Duna: Parte Dois')
  await expect(page.locator('article')).toHaveCount(1)
})
test('layout sem colisões de 320 a 2560 pixels', async ({ page }) => {
  await page.goto('/')
  await page.locator('.actions').waitFor()
  for (const width of [320, 360, 390, 640, 768, 820, 980, 1024, 1280, 1440, 1920, 2560]) {
    await page.setViewportSize({ width, height: 850 })
    const issues = await page.evaluate(() => {
      const rect = (s: string) => document.querySelector(s)!.getBoundingClientRect()
      const overlap = (a: DOMRect, b: DOMRect) =>
        a.left < b.right && a.right > b.left && a.top < b.bottom && a.bottom > b.top
      const errors: string[] = []
      if (overlap(rect('.save'), rect('.switcher'))) errors.push('ações')
      if (document.documentElement.scrollWidth > innerWidth) errors.push('rolagem')
      for (const e of document.querySelectorAll<HTMLElement>(
        '.actions,.top,.synopsis,.facts,h1,.wrap:not(.shelf)',
      ))
        if (e.scrollWidth > e.clientWidth + 2) errors.push(e.className)
      return errors
    })
    expect(issues, String(width)).toEqual([])
  }
})
