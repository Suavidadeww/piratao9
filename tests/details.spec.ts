import { test, expect } from '@playwright/test'
test('fichas responsivas e progresso entre temporadas', async ({ page }) => {
  await page.route('https://static.tvmaze.com/**', (r) => r.abort())
  for (const id of ['1003596-avengers-doomsday', '100088-the-last-of-us']) {
    await page.goto('/titulo/' + id)
    await expect(page.locator('.oneSheet')).toBeVisible()
    for (const width of [320, 360, 390, 768, 1024, 1440, 1920]) {
      await page.setViewportSize({ width, height: 860 })
      expect(await page.evaluate(() => document.documentElement.scrollWidth)).toBeLessThanOrEqual(
        width,
      )
    }
    await page.getByRole('button', { name: 'Reportar problema' }).click()
    await expect(page.locator('dialog')).toBeVisible()
    await page.keyboard.press('Escape')
  }
  await page.setViewportSize({ width: 320, height: 720 })
  await page.getByLabel('Temporada', { exact: true }).selectOption('2')
  await page.locator('.episode button').first().click()
  await page.reload()
  await page.getByLabel('Temporada', { exact: true }).selectOption('2')
  await expect(page.locator('.episode button').first()).toHaveAttribute('aria-pressed', 'true')
  expect(await page.evaluate(() => document.documentElement.scrollWidth)).toBe(320)
})
