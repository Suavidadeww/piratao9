import { chromium } from 'playwright'
import assert from 'node:assert/strict'
const base = process.argv[2] || 'http://127.0.0.1:4173'
if (!/^http:\/\/127\.0\.0\.1:\d+$/.test(base)) throw Error('Use um build local em 127.0.0.1.')
const context = await chromium.launchPersistentContext('', {
  channel: 'chromium',
  viewport: { width: 390, height: 844 },
})
try {
  const page = await context.newPage()
  page.on('pageerror', (err) => console.error(err.message))
  page.on('console', (msg) => {
    if (msg.type() === 'error') console.error(msg.text().slice(0, 170))
  })
  await page.addInitScript(() =>
    document.addEventListener('securitypolicyviolation', (e) =>
      console.error('CSP', e.blockedURI, e.sourceFile, e.lineNumber),
    ),
  )
  await page.goto(base)
  await page.waitForFunction(() => !!navigator.serviceWorker.controller, null, { timeout: 12000 })
  const cdp = await context.newCDPSession(page)
  await cdp.send('Page.enable')
  const { installabilityErrors } = await cdp.send('Page.getInstallabilityErrors')
  console.log('Instalação', installabilityErrors)
  assert.deepEqual(installabilityErrors, [])
  await page.reload()
  await page.waitForSelector('footer')
  await page.evaluate(() => localStorage.setItem('piratao9:list:v1', '["favorito"]'))
  const paths = await page.evaluate(async () => {
    const paths = []
    for (const k of await caches.keys())
      for (const r of await (await caches.open(k)).keys()) paths.push(new URL(r.url).pathname)
    return paths
  })
  assert(paths.includes('/offline.html'))
  assert(!paths.some((p) => /rest|api|admin|auth|mp4|m3u8/i.test(p)))
  await context.setOffline(true)
  await page.goto(base + '/admin')
  await page.getByText('Você está offline').waitFor({ timeout: 5000 })
  assert.equal(await page.evaluate(() => localStorage.getItem('piratao9:list:v1')), '["favorito"]')
  await context.setOffline(false)
  await page.goto(base)
  page.once('dialog', (d) => d.accept())
  await Promise.all([
    page.waitForNavigation(),
    page.getByText('Limpar dados do dispositivo').click(),
  ])
  assert.equal(await page.evaluate(() => localStorage.getItem('piratao9:list:v1')), null)
  console.log('Cache público, navegação offline e limpeza verificados.')
} finally {
  await context.close()
}
