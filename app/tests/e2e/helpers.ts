import { test as base, expect, type Page } from '@playwright/test'
import { fileURLToPath } from 'node:url'

export const SCRIPT = 'https://script.google.com/macros/s/test/exec'
export const PHOTO = fileURLToPath(new URL('../../public/photos/MLE-0018-1.jpg', import.meta.url))

/** Every test fails if the page logs an error, whatever else it checks. */
export const test = base.extend<{ quiet: void }>({
  quiet: [
    async ({ context }, use) => {
      const errors: string[] = []
      context.on('weberror', (e) => errors.push(e.error().message))
      context.on('console', (m) => {
        if (m.type() === 'error' && !/ERR_INTERNET_DISCONNECTED|ERR_FAILED/.test(m.text())) errors.push(m.text())
      })
      await use()
      expect(errors).toEqual([])
    },
    { auto: true },
  ],
})
export { expect }

/** Stands in for the Google script and remembers what it was sent. */
export async function answer(page: Page, ...answers: object[]) {
  const sent: any[] = []
  await page.context().route(SCRIPT, async (route) => {
    sent.push(JSON.parse(route.request().postData()!))
    await route.fulfill({ json: answers[Math.min(sent.length, answers.length) - 1], headers: { 'Access-Control-Allow-Origin': '*' } })
  })
  return sent
}

export const next = (page: Page) => page.locator('button[type=submit]').click()

/** Picks from an open list. On a phone the list waits half a second for the keyboard before it shows itself. */
export async function choose(page: Page, name: string | RegExp) {
  await expect(page.locator('[data-trigger]').last()).toHaveCSS('opacity', '1')
  await page.getByRole('option', { name }).first().click()
}
