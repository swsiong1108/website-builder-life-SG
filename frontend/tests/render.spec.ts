import { test, expect } from '@playwright/test'
import AxeBuilder from '@axe-core/playwright'

const FIXTURE = '/preview-fixture.html'

test('sample layout renders in a real browser with no console errors', async ({ page }) => {
  const errors: string[] = []
  page.on('console', (msg) => {
    if (msg.type() === 'error') errors.push(msg.text())
  })
  page.on('pageerror', (err) => errors.push(err.message))

  await page.goto(FIXTURE)

  // Content from across the tree must actually appear.
  await expect(page.getByText('Freshly roasted, locally loved')).toBeVisible() // Hero
  await expect(page.getByText('Single-origin beans')).toBeVisible() // Card in Grid
  await expect(page.getByText('Frequently asked questions')).toBeVisible() // Section + Accordion
  await expect(page.getByText('2026 BrewHaus Coffee')).toBeVisible() // Footer

  await page.screenshot({ path: 'test-results/sample-layout.png', fullPage: true })

  expect(errors, `Console/page errors:\n${errors.join('\n')}`).toEqual([])
})

test('sample layout has no critical accessibility violations', async ({ page }) => {
  await page.goto(FIXTURE)
  await expect(page.getByText('Why BrewHaus')).toBeVisible()

  const results = await new AxeBuilder({ page }).analyze()
  const critical = results.violations.filter((v) => v.impact === 'critical')

  // Log lesser issues for visibility without failing the build on them.
  const lesser = results.violations.filter((v) => v.impact !== 'critical')
  if (lesser.length) console.log('Non-critical a11y findings:', lesser.map((v) => `${v.impact}:${v.id}`))

  expect(critical, `Critical a11y violations: ${critical.map((v) => v.id).join(', ')}`).toEqual([])
})
