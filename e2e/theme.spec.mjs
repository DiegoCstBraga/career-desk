import { expect, test } from '@playwright/test'

const DARK_CARD = 'rgb(26, 32, 29)'
const LIGHT_CARD = 'rgb(255, 255, 255)'

test('follows the system theme and persists an explicit choice', async ({ page }) => {
  const consoleErrors = []
  page.on('console', (message) => {
    if (message.type() === 'error') consoleErrors.push(message.text())
  })
  page.on('pageerror', (error) => consoleErrors.push(`PAGEERROR: ${error.message}`))

  const theme = page.getByLabel('Theme')
  const card = page.locator('.card').first()
  const background = () => card.evaluate((element) => getComputedStyle(element).backgroundColor)

  await page.emulateMedia({ colorScheme: 'dark' })
  await page.goto('/')

  // No stored choice: follow the OS and set the native color scheme.
  await expect(theme).toHaveValue('system')
  await expect(page.locator('html')).toHaveAttribute('data-theme', 'dark')
  await expect.poll(() => page.locator('html').evaluate((element) => getComputedStyle(element).colorScheme)).toBe('dark')
  await expect.poll(background).toBe(DARK_CARD)

  // Light overrides a dark OS and survives reload.
  await theme.selectOption('light')
  await expect(page.locator('html')).toHaveAttribute('data-theme', 'light')
  await expect.poll(background).toBe(LIGHT_CARD)
  await page.reload()
  await expect(theme).toHaveValue('light')
  await expect(page.locator('html')).toHaveAttribute('data-theme', 'light')
  await expect.poll(background).toBe(LIGHT_CARD)

  // System follows OS changes live.
  await theme.selectOption('system')
  await expect(page.locator('html')).toHaveAttribute('data-theme', 'dark')
  await page.emulateMedia({ colorScheme: 'light' })
  await expect(page.locator('html')).toHaveAttribute('data-theme', 'light')
  await expect(theme).toHaveValue('system')
  await expect.poll(background).toBe(LIGHT_CARD)

  // Dark overrides a light OS and survives reload.
  await theme.selectOption('dark')
  await expect(page.locator('html')).toHaveAttribute('data-theme', 'dark')
  await page.reload()
  await expect(theme).toHaveValue('dark')
  await expect(page.locator('html')).toHaveAttribute('data-theme', 'dark')
  await expect.poll(background).toBe(DARK_CARD)

  expect(consoleErrors).toEqual([])
})
