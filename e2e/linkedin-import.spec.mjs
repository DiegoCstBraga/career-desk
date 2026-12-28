import { fileURLToPath } from 'node:url'
import { expect, test } from '@playwright/test'

const fixture = fileURLToPath(new URL('./fixtures/jane-linkedin.pdf', import.meta.url))

test('imports a LinkedIn PDF into the Profile draft and only saves on request', async ({ page }) => {
  const consoleErrors = []
  page.on('console', (message) => {
    if (message.type() === 'error') consoleErrors.push(message.text())
  })
  page.on('pageerror', (error) => consoleErrors.push(`PAGEERROR: ${error.message}`))

  await page.goto('/')
  await page.locator('a[href="#/profile"]').first().click()
  const fileInput = page.locator('input[type="file"]')

  // A non-PDF is rejected without touching the form.
  await fileInput.setInputFiles({ name: 'not-a-cv.pdf', mimeType: 'application/pdf', buffer: Buffer.from('hello') })
  await expect(page.getByRole('alert')).toContainText('That file is not a PDF.')

  await fileInput.setInputFiles(fixture)
  await expect(page.getByRole('status')).toContainText('Imported jane-linkedin.pdf', { timeout: 15_000 })
  await expect(page.getByRole('status')).toContainText(
    'filled 6 blank fields, added 3 links, added 3 skills, added 2 roles, added 2 education entries',
  )
  await expect(page.getByRole('status')).toContainText('Not imported: Languages, Certifications, Work descriptions.')

  await expect(page.getByPlaceholder('Jane Doe')).toHaveValue('Jane Doe')
  await expect(page.getByPlaceholder('Senior Backend Engineer')).toHaveValue(
    'Staff Engineer | Web & Mobile | React & React Native',
  )
  await expect(page.getByPlaceholder('jane@example.com')).toHaveValue('jane@example.com')
  await expect(page.getByPlaceholder('+1 555 010 2030')).toHaveValue('+1 555 010 2030')
  await expect(page.getByPlaceholder('Berlin, Germany').first()).toHaveValue('Berlin, Germany')
  await expect(page.getByPlaceholder(/Backend engineer with 6 years/)).toHaveValue(
    'Frontend-focused engineer building web and mobile applications with React, TypeScript, React Native, Node.js, and AWS.',
  )
  await expect(page.getByPlaceholder(/TypeScript, Go, PostgreSQL/)).toHaveValue('TypeScript, React, Node.js')

  await expect(page.locator('.repeat-row')).toHaveCount(3)
  await expect(page.locator('.repeat-row').nth(0).getByPlaceholder('LinkedIn', { exact: true })).toHaveValue('LinkedIn')
  await expect(page.locator('.repeat-row').nth(0).getByPlaceholder('https://linkedin.com/in/janedoe')).toHaveValue(
    'https://www.linkedin.com/in/janedoe',
  )
  await expect(page.locator('.repeat-row').nth(1).getByPlaceholder('LinkedIn', { exact: true })).toHaveValue('Portfolio')
  await expect(page.locator('.repeat-row').nth(1).getByPlaceholder('https://linkedin.com/in/janedoe')).toHaveValue(
    'https://github.com/janedoe',
  )
  await expect(page.locator('.repeat-row').nth(2).getByPlaceholder('LinkedIn', { exact: true })).toHaveValue('Personal')
  await expect(page.locator('.repeat-row').nth(2).getByPlaceholder('https://linkedin.com/in/janedoe')).toHaveValue(
    'https://janedoe.dev/port-folio',
  )

  const workCards = page.locator('.entry-list').first().locator('.entry-card')
  await expect(workCards).toHaveCount(2)
  await expect(workCards.nth(0).getByPlaceholder('Senior Software Engineer')).toHaveValue('Senior Engineer')
  await expect(workCards.nth(0).getByPlaceholder('Acme Corp')).toHaveValue('Acme Corp')
  await expect(workCards.nth(0).getByPlaceholder('Remote', { exact: true })).toHaveValue('Berlin, Germany')
  await expect(workCards.nth(0).getByPlaceholder('2022')).toHaveValue('May 2022')
  await expect(workCards.nth(0).getByPlaceholder('Present')).toHaveValue('Present')
  await expect(workCards.nth(1).getByPlaceholder('Senior Software Engineer')).toHaveValue('Engineer')
  await expect(workCards.nth(1).getByPlaceholder('Acme Corp')).toHaveValue('Globex')
  await expect(workCards.nth(1).getByPlaceholder('Remote', { exact: true })).toHaveValue('Remote')
  await expect(workCards.nth(1).getByPlaceholder('2022')).toHaveValue('September 2021')
  await expect(workCards.nth(1).getByPlaceholder('Present')).toHaveValue('April 2022')

  const educationCards = page.locator('.entry-list').nth(1).locator('.entry-card')
  await expect(educationCards).toHaveCount(2)
  await expect(educationCards.nth(0).getByPlaceholder('Technical University')).toHaveValue('Tech University')
  await expect(educationCards.nth(0).getByPlaceholder('BSc Computer Science')).toHaveValue('BSc Computer Science')
  await expect(educationCards.nth(0).getByPlaceholder('2016')).toHaveValue('2018')
  await expect(educationCards.nth(0).getByPlaceholder('2020')).toHaveValue('2020')
  await expect(educationCards.nth(1).getByPlaceholder('Technical University')).toHaveValue('Business School')
  await expect(educationCards.nth(1).getByPlaceholder('BSc Computer Science')).toHaveValue(
    'MSc Software Engineering, Mobile Applications',
  )
  await expect(educationCards.nth(1).getByPlaceholder('2016')).toHaveValue('April 2024')
  await expect(educationCards.nth(1).getByPlaceholder('2020')).toHaveValue('April 2025')

  // The import lives in the draft only until Save profile is clicked.
  await page.reload()
  await expect(page.getByPlaceholder('Jane Doe')).toHaveValue('')

  await fileInput.setInputFiles(fixture)
  await expect(page.getByRole('status')).toContainText('Imported jane-linkedin.pdf', { timeout: 15_000 })
  await page.getByRole('button', { name: 'Save profile' }).first().click()
  await expect(page.getByText('Profile saved.')).toBeVisible()

  await page.reload()
  await expect(page.getByPlaceholder('Jane Doe')).toHaveValue('Jane Doe')
  await expect(page.locator('.repeat-row')).toHaveCount(3)
  await expect(page.locator('.entry-list').first().locator('.entry-card')).toHaveCount(2)
  await expect(page.locator('.entry-list').nth(1).locator('.entry-card')).toHaveCount(2)

  // Re-importing the same PDF changes nothing and keeps Save disabled.
  await fileInput.setInputFiles(fixture)
  await expect(page.getByRole('status')).toContainText('Nothing new to add from jane-linkedin.pdf.', {
    timeout: 15_000,
  })
  await expect(page.getByRole('button', { name: 'Save profile' }).first()).toBeDisabled()

  expect(consoleErrors).toEqual([])
})
