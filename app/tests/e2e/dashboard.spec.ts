import AxeBuilder from '@axe-core/playwright'
import type { Page } from '@playwright/test'
import { readFileSync } from 'node:fs'
import { emptyDraft, toPayload, type Draft } from '../../src/lib/draft'
import { makeGoogle } from '../unit/google-stand-in'
import { expect, test } from './helpers'

// doGet adds these two lines when Google serves the page
const html = readFileSync(new URL('../../google/Admin.html', import.meta.url), 'utf8')
  .replace('<head>', '<head><title>Last Trees: to review</title><meta name="viewport" content="width=device-width, initial-scale=1">')
const photo = readFileSync(new URL('../../public/photos/MLE-0018-1.jpg', import.meta.url)).toString('base64')

/** Opens the real dashboard page on top of the real script, with Google and GitHub played by the stand-in. */
async function open(page: Page, ...records: Partial<Draft>[]) {
  const google = makeGoogle()
  google.asAdmin('setup')
  google.props.set('GITHUB_TOKEN', 'key')
  for (const from of records) {
    const draft = emptyDraft({ pin: { lat: 4.1735, lng: 73.5098 }, consent: true, people: true, ...from })
    expect(google.post({ ...toPayload({ ...draft, photos: [{}] as never }, 'en'), photos: [{ full: photo, thumb: photo }] })).toEqual({ ok: true })
  }
  await page.exposeFunction('callGoogle', (name: string, values: unknown[]) => {
    try {
      return { value: google.asAdmin(name, ...values) }
    } catch (err) {
      return { error: (err as Error).message }
    }
  })
  await page.addInitScript(() => {
    const runner = (done?: (v: unknown) => void, failed?: (e: Error) => void): object =>
      new Proxy({}, {
        get: (_, name: string) =>
          name === 'withSuccessHandler' ? (f: typeof done) => runner(f, failed)
          : name === 'withFailureHandler' ? (f: typeof failed) => runner(done, f)
          : (...values: unknown[]) => void (window as any).callGoogle(name, values).then((r: any) => (r.error ? failed?.(new Error(r.error)) : done?.(r.value))),
      })
    ;(window as any).google = { script: { run: runner() } }
  })
  await page.route('https://dashboard.test/', (route) => route.fulfill({ contentType: 'text/html', body: html }))
  await page.route('https://fonts.googleapis.com/**', (route) => route.fulfill({ contentType: 'text/css', body: '' }))
  await page.goto('https://dashboard.test/')
  await expect(page.getByRole('heading', { name: 'To review' })).toBeVisible()
  return google
}
const clean = async (page: Page) => {
  const { violations } = await new AxeBuilder({ page }).analyze()
  expect(violations.map((v) => `${v.id}: ${v.nodes.map((n) => n.target).join(' | ')}`)).toEqual([])
  expect(await page.evaluate(() => document.documentElement.scrollWidth - document.documentElement.clientWidth)).toBe(0)
}

for (const colorScheme of ['light', 'dark'] as const)
  test.describe(colorScheme, () => {
    test.use({ colorScheme })
    test('reviews, corrects and approves a record', async ({ page }) => {
      const google = await open(page, { place: 'Ameenee magu', status: 'lost', year: '2025', name: 'Aisha', email: 'a@example.com' })
      await expect(page.locator('img.pic')).toBeVisible()
      await clean(page)
      await page.getByRole('button', { name: /Ameenee magu/ }).click()
      await expect(page.getByRole('img', { name: 'Photograph 1 of 1' })).toBeVisible()
      await expect(page.getByText('a@example.com')).toBeVisible()
      await clean(page)
      await page.getByLabel('Street or landmark').fill('Ameenee Magu')
      await page.getByRole('combobox', { name: 'Species' }).selectOption('ficus-benghalensis')
      await page.getByRole('button', { name: 'Approve' }).click()
      await expect(page.getByText('MLE-0019 is on its way to the site.')).toBeVisible()
      expect(google.published().trees.at(-1)).toMatchObject({ id: 'MLE-0019', place: { en: 'Ameenee Magu' }, status: 'lost', species: 'ficus-benghalensis', credit: 'Aisha' })
      await page.getByRole('button', { name: /^Published/ }).click()
      await expect(page.getByText('MLE-0019, Ameenee Magu')).toBeVisible()
      await clean(page)
    })
  })

test('treats what strangers write as words, not as a page', async ({ page }) => {
  const nasty = '<img src=x onerror="window.hacked=1">'
  await open(page, { place: nasty, notes: nasty, name: nasty, speciesText: nasty })
  await page.getByRole('button', { name: /onerror/ }).click()
  await expect(page.getByRole('heading', { name: nasty })).toBeVisible()
  expect(await page.evaluate(() => (window as any).hacked)).toBeUndefined()
})

test('rejects a record', async ({ page }) => {
  const google = await open(page, { place: 'Spam' })
  await page.getByRole('button', { name: /Spam/ }).click()
  const [no, yes] = [await page.getByRole('button', { name: 'Reject' }).boundingBox(), await page.getByRole('button', { name: 'Approve' }).boundingBox()]
  expect(no!.width).toBeCloseTo(yes!.width, 1)
  await page.getByRole('button', { name: 'Reject' }).click()
  await expect(page.getByText('Nothing is waiting here.')).toBeVisible()
  expect(google.commits).toEqual([])
})

test('says when an approved tree has not reached the site, and sends it again', async ({ page }) => {
  const google = await open(page, { place: 'Sosun Magu' })
  google.state.github = 'badkey'
  await page.getByRole('button', { name: /Sosun/ }).click()
  await page.getByRole('button', { name: 'Approve' }).click()
  await expect(page.getByText('Approved, but not on the site yet.')).toBeVisible()
  await expect(page.getByText('GitHub did not accept the key', { exact: false })).toBeVisible()
  google.state.github = 'up'
  await page.getByRole('button', { name: 'Send to the site' }).click()
  await expect(page.getByText('Approved, but not on the site yet.')).toHaveCount(0)
  expect(google.published().trees).toHaveLength(2)
})

test('keeps the page open when a correction cannot be read', async ({ page }) => {
  await open(page, { place: 'Sosun Magu', status: 'lost' })
  await page.getByRole('button', { name: /Sosun/ }).click()
  await page.getByLabel('When it happened').fill('last July')
  await page.getByRole('button', { name: 'Approve' }).click()
  await expect(page.getByRole('alert')).toContainText('Write the date')
  await expect(page.getByLabel('When it happened')).toHaveValue('last July')
})
