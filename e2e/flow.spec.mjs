import { readFile } from 'node:fs/promises'
import { expect, test } from '@playwright/test'

const SEED_MD = `# Achievements

## Acme Corp
- Led the migration to TypeScript
- Reduced checkout latency by 40%

## Globex
- Built the reporting pipeline
`

async function installBrowserDoubles(page) {
  await page.addInitScript((seed) => {
    class FakeLanguageModel {
      static async availability() {
        return 'available'
      }
      static async create() {
        return new FakeLanguageModel()
      }
      constructor() {
        this.contextWindow = 4096
      }
      async measureContextUsage() {
        return 200
      }
      addEventListener() {}
      removeEventListener() {}
      async prompt(input) {
        const text = typeof input === 'string' ? input : JSON.stringify(input)
        const workIds = [...new Set([...text.matchAll(/"workId":"([^"]+)"/g)].map((match) => match[1]))]
        const achievementIds = [...text.matchAll(/^\[(a\d+)\]/gm)].map((match) => match[1])
        const currentIds = [...text.matchAll(/^\[(c\d+)\]/gm)].map((match) => match[1])
        const isUpdate = text.includes('UPDATE the current CV')
        const experience = workIds.map((workId, index) => {
          if (index === 0) {
            return {
              workId,
              bullets: isUpdate
                ? [
                    {
                      text: 'Re-architected the checkout migration in TypeScript, cutting latency by 40%.',
                      sourceIds: currentIds[0] ? [currentIds[0], achievementIds[1]] : [achievementIds[1]],
                    },
                    { text: 'Built reliable payment tooling with PostgreSQL.', sourceIds: [achievementIds[0]] },
                  ]
                : [
                    {
                      text: 'Led the migration to TypeScript and reduced checkout latency by 40%.',
                      sourceIds: [achievementIds[0], achievementIds[1]],
                    },
                    { text: 'Built reliable payment tooling with PostgreSQL.', sourceIds: [achievementIds[0]] },
                  ],
            }
          }
          if (index === 1) {
            return {
              workId,
              bullets: [{ text: 'Built the reporting pipeline.', sourceIds: [achievementIds[2] ?? achievementIds[0]] }],
            }
          }
          return { workId, bullets: [{ text: 'Contributed to delivery.', sourceIds: [achievementIds[0]] }] }
        })

        return JSON.stringify({
          summary: isUpdate
            ? 'Updated backend engineer focused on reliable payment systems.'
            : 'Backend engineer with 6 years of experience building reliable payment systems.',
          skills: ['typescript', 'PostgreSQL', 'Go'],
          experience,
        })
      }
      destroy() {}
    }
    window.LanguageModel = FakeLanguageModel

    // Real OPFS handles: cloneable into IndexedDB, with real getFile/createWritable behavior.
    window.showOpenFilePicker = async () => {
      const root = await navigator.storage.getDirectory()
      const handle = await root.getFileHandle('achievements.md', { create: true })
      const writable = await handle.createWritable()
      await writable.write(seed)
      await writable.close()
      return [handle]
    }
    window.showSaveFilePicker = async () => {
      const root = await navigator.storage.getDirectory()
      return root.getFileHandle('new-achievements.md', { create: true })
    }
  }, SEED_MD)
}

test('profile → bucket list → job → generate → edit → update → preview → delete', async ({ page }) => {
  const consoleErrors = []
  page.on('console', (message) => {
    if (message.type() === 'error') consoleErrors.push(message.text())
  })
  page.on('pageerror', (error) => consoleErrors.push(`PAGEERROR: ${error.message}`))

  await installBrowserDoubles(page)
  await page.goto('/')

  // Empty job board onboarding
  await expect(page.getByRole('heading', { name: 'Job board' })).toBeVisible()
  await expect(page.getByText('Your next tailored CV starts with a job')).toBeVisible()
  await expect(page.locator('.ai-pill')).toHaveText('On-device AI ready')

  // Profile
  await page.locator('a[href="#/profile"]').first().click()
  await page.getByPlaceholder('Jane Doe').fill('Jane Doe')
  await page.getByPlaceholder('Senior Backend Engineer').fill('Senior Backend Engineer')
  await page.getByPlaceholder('jane@example.com').fill('jane@example.com')
  await page.getByPlaceholder('+1 555 010 2030').fill('+1 555 010 2030')
  await page.getByPlaceholder('Berlin, Germany').fill('Berlin, Germany')
  await page.getByRole('button', { name: 'Add link' }).click()
  await page.getByPlaceholder('LinkedIn', { exact: true }).fill('LinkedIn')
  await page.getByPlaceholder('https://linkedin.com/in/janedoe').fill('linkedin.com/in/janedoe')
  await page
    .getByPlaceholder(/Backend engineer with 6 years/)
    .fill('Backend engineer focused on reliable payment systems.')
  await page.getByPlaceholder(/TypeScript, Go, PostgreSQL/).fill('TypeScript, Go, PostgreSQL, Docker')

  await page.getByRole('button', { name: 'Add role' }).click()
  const workCards = page.locator('.entry-list').first().locator('.entry-card')
  await workCards.nth(0).getByPlaceholder('Senior Software Engineer').fill('Senior Backend Engineer')
  await workCards.nth(0).getByPlaceholder('Acme Corp').fill('Acme Corp')
  await workCards.nth(0).getByPlaceholder('Remote', { exact: true }).fill('Remote')
  await workCards.nth(0).getByPlaceholder('2022').fill('2022')
  await workCards.nth(0).getByPlaceholder('Present').fill('Present')

  await page.getByRole('button', { name: 'Add role' }).click()
  await workCards.nth(1).getByPlaceholder('Senior Software Engineer').fill('Software Engineer')
  await workCards.nth(1).getByPlaceholder('Acme Corp').fill('Globex')
  await workCards.nth(1).getByPlaceholder('Remote', { exact: true }).fill('New York')
  await workCards.nth(1).getByPlaceholder('2022').fill('2019')
  await workCards.nth(1).getByPlaceholder('Present').fill('2022')

  await page.getByRole('button', { name: 'Add education' }).click()
  const educationCard = page.locator('.entry-list').nth(1).locator('.entry-card').first()
  await educationCard.getByPlaceholder('BSc Computer Science').fill('BSc Computer Science')
  await educationCard.getByPlaceholder('Technical University').fill('TU Berlin')
  await educationCard.getByPlaceholder('2016').fill('2015')
  await educationCard.getByPlaceholder('2020').fill('2019')
  await educationCard.getByPlaceholder('Graduated with honours').fill('Graduated with honours')

  await page.getByRole('button', { name: 'Save profile' }).first().click()
  await expect(page.getByText('Profile saved.')).toBeVisible()

  // Bucket list: real OPFS-backed file handle, save, and conflict guard
  await page.locator('a[href="#/bucket"]').click()
  await page.getByRole('button', { name: 'Open .md file' }).click()
  await expect(page.getByText('Saved to disk')).toBeVisible()
  await expect(page.locator('.insight-card').first()).toContainText('2/2')

  // Switching theme restyles the live CodeMirror instance without losing its document.
  const markdownEditor = page.locator('.bucket-editor .cm-content')
  const editorBackground = () => page.locator('.bucket-editor .cm-editor').evaluate((element) => getComputedStyle(element).backgroundColor)
  expect(await editorBackground()).toBe('rgb(255, 255, 255)')
  await page.getByLabel('Theme').selectOption('dark')
  await expect(page.locator('html')).toHaveAttribute('data-theme', 'dark')
  await expect.poll(editorBackground).toBe('rgb(23, 29, 26)')
  await expect(markdownEditor).toContainText('Achievements')


  await markdownEditor.click()
  await page.keyboard.press('Control+End')
  await page.keyboard.type('\n## Initech\n- Unmatched item')
  await expect(page.getByText('Unsaved changes')).toBeVisible()
  await page.getByRole('button', { name: 'Save', exact: true }).click()
  await expect(page.getByText('Saved to achievements.md.')).toBeVisible()
  await expect(page.locator('.company-unmatched')).toContainText('Initech')

  // Simulate an external edit on disk, then try to save from the app.
  await page.evaluate(async () => {
    const root = await navigator.storage.getDirectory()
    const handle = await root.getFileHandle('achievements.md')
    const disk = await (await handle.getFile()).text()
    const writable = await handle.createWritable()
    await writable.write(`${disk}\n## External Co\n- Added outside the app\n`)
    await writable.close()
  })
  await markdownEditor.click()
  await page.keyboard.press('Control+End')
  await page.keyboard.type('\n# Local unsaved heading')
  await page.getByRole('button', { name: 'Save', exact: true }).click()
  await expect(page.getByText('The file changed on disk since it was loaded.')).toBeVisible()
  await page.getByRole('button', { name: 'Reload from disk' }).click()
  await expect(page.getByText('Reloaded from disk.')).toBeVisible()
  await expect(page.locator('.company-unmatched', { hasText: 'External Co' })).toBeVisible()
  await expect(page.locator('.company-row strong', { hasText: 'Local unsaved heading' })).toHaveCount(0)

  // Job board: add job with pasted JD, then generate through mocked on-device AI
  await page.locator('a[href="#/jobs"]').first().click()
  await page.getByRole('button', { name: 'Add job' }).click()
  await page.getByPlaceholder('Senior Backend Engineer').fill('Staff Backend Engineer')
  await page.getByPlaceholder('Acme Corp').fill('Hooli')
  await page.getByPlaceholder('https://jobs.example.com/backend-engineer').fill('jobs.hooli.example/staff-backend')
  await page
    .getByPlaceholder(/Paste the full vacancy/)
    .fill(
      'We are looking for a Staff Backend Engineer to build reliable payment systems with TypeScript and PostgreSQL. You will lead migrations and improve checkout reliability.',
    )
  await page.getByRole('button', { name: 'Add job', exact: true }).click()
  await expect(page.getByRole('heading', { name: 'Staff Backend Engineer' })).toBeVisible()
  await expect(page.getByText('No CV yet')).toBeVisible()
  await expect(page.locator('.external-link').first()).toHaveAttribute(
    'href',
    'https://jobs.hooli.example/staff-backend',
  )

  await page.getByRole('button', { name: 'Generate CV' }).click()
  const generateDialog = page.getByRole('dialog')
  await expect(generateDialog.getByRole('heading', { name: 'Review the generated CV' })).toBeVisible({
    timeout: 30_000,
  })
  await expect(generateDialog).toContainText('Built reliable payment tooling with PostgreSQL.')
  await generateDialog.getByRole('button', { name: 'Create CV' }).click()
  await expect(page.getByRole('heading', { name: 'LaTeX source' })).toBeVisible({ timeout: 30_000 })

  // Real WASM compile
  await expect(page.locator('.pdf-frame')).toBeVisible({ timeout: 120_000 })
  await expect(page.locator('.compile-error')).toHaveCount(0)
  await expect(page.getByText('Generated', { exact: true })).toBeVisible()
  // The PDF page stays print-white while the surrounding preview follows the dark theme.
  await expect
    .poll(() => page.locator('.pdf-frame').evaluate((element) => getComputedStyle(element).backgroundColor))
    .toBe('rgb(255, 255, 255)')

  // Downloads
  const [texDownload] = await Promise.all([
    page.waitForEvent('download'),
    page.getByRole('button', { name: 'Download .tex' }).click(),
  ])
  expect(texDownload.suggestedFilename()).toBe('jane-doe-hooli-cv.tex')
  const texContents = await readFile(await texDownload.path(), 'utf8')
  expect(texContents).toContain('\\documentclass[10pt,letterpaper]{article}')
  expect(texContents).toContain('\\textbf{Senior Backend Engineer}')

  const [pdfDownload] = await Promise.all([
    page.waitForEvent('download'),
    page.getByRole('button', { name: 'Download PDF' }).click(),
  ])
  expect(pdfDownload.suggestedFilename()).toBe('jane-doe-hooli-cv.pdf')
  const pdfBytes = await readFile(await pdfDownload.path())
  expect(pdfBytes.subarray(0, 4).toString()).toBe('%PDF')
  expect(pdfBytes.length).toBeGreaterThan(1000)

  // Manual LaTeX edit → dirty, stale preview, recompile
  const latexEditor = page.locator('.cv-code-editor .cm-content')
  await latexEditor.click()
  await page.keyboard.press('Control+Home')
  await page.keyboard.type('% manual edit by test\n')
  await expect(page.locator('.editor-pane .badge')).toHaveText('Manual edits')
  await expect(page.getByText(/Source changed since the last compile/)).toBeVisible()
  await expect(page.getByRole('button', { name: 'Download PDF' })).toBeDisabled()

  await page.getByRole('button', { name: 'Compile', exact: true }).click()
  await expect(page.getByText(/Source changed since the last compile/)).toBeHidden({ timeout: 120_000 })
  await expect(page.locator('.compile-error')).toHaveCount(0)
  await expect(page.getByRole('button', { name: 'Download PDF' })).toBeEnabled()

  // AI update: review diff, confirm overwrite of manual edits, regenerate and recompile
  await page.getByRole('button', { name: 'Update with AI' }).click()
  const updateDialog = page.getByRole('dialog')
  await expect(updateDialog.getByRole('heading', { name: 'Review proposed changes' })).toBeVisible({
    timeout: 30_000,
  })
  await expect(updateDialog).toContainText('This CV has hand-edited LaTeX.')
  await expect(updateDialog).toContainText('Re-architected the checkout migration')
  await expect(updateDialog.locator('.bullet-removed')).toContainText('Led the migration to TypeScript')
  await expect(updateDialog.locator('.bullet-added')).toContainText('Re-architected the checkout migration')
  await expect(updateDialog.locator('.badge', { hasText: 'Changed' }).first()).toBeVisible()

  page.once('dialog', (confirmDialog) => confirmDialog.accept())
  await updateDialog.getByRole('button', { name: 'Apply changes' }).click()
  await expect(updateDialog).toBeHidden({ timeout: 30_000 })
  await expect(page.locator('.editor-pane .badge')).toHaveText('Generated')
  await expect(page.locator('.preview-overlay')).toHaveCount(0, { timeout: 120_000 })
  await expect(page.locator('.compile-error')).toHaveCount(0)

  const updatedSource = await latexEditor.innerText()
  expect(updatedSource).toContain('Updated backend engineer focused on reliable payment systems.')
  expect(updatedSource).toContain('Re-architected the checkout migration in TypeScript')
  expect(updatedSource).not.toContain('% manual edit by test')

  // Reload: data and bucket handle persist
  await page.reload()
  await expect(page.getByRole('heading', { name: 'LaTeX source' })).toBeVisible({ timeout: 30_000 })
  await page.locator('a[href="#/bucket"]').click()
  await expect(page.locator('.company-row strong', { hasText: 'Acme Corp' })).toBeVisible()
  await expect(page.getByRole('button', { name: 'Allow file access' })).toHaveCount(0)

  // Delete cascades to CV
  await page.locator('a[href="#/jobs"]').first().click()
  await page.locator('.job-row-title a').first().click()
  await expect(page.getByRole('button', { name: 'Edit job' })).toBeVisible()
  await expect(page.getByText('CV ready')).toBeVisible()
  page.once('dialog', (confirmDialog) => confirmDialog.accept())
  await page.getByRole('button', { name: 'Delete', exact: true }).click()
  await expect(page.getByRole('heading', { name: 'Job board' })).toBeVisible()
  await expect(page.getByText('Your next tailored CV starts with a job')).toBeVisible()
  await page.locator('a[href="#/editor"]').click()
  await expect(page.getByText('No CV in the editor yet')).toBeVisible()

  expect(consoleErrors).toEqual([])
})

test('shows the honest unavailable-AI state without doubles', async ({ page }) => {
  await page.goto('/')
  await expect(page.getByRole('heading', { name: 'Job board' })).toBeVisible()
  await expect(page.locator('.ai-pill')).toContainText('On-device AI')
  // Without a Prompt API mock, headless Chrome has no built-in model: the UI must not pretend it works.
  await expect(page.locator('.ai-pill')).not.toHaveText('On-device AI ready')
})
