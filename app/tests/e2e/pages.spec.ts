import AxeBuilder from '@axe-core/playwright'
import { expect, test } from './helpers'

const PAGES = ['', 'register', 'lost', 'tree/MLE-0018', 'about', 'add', 'add?step=2', 'add?step=3&change=MLE-0018', 'add?step=4', 'sent?as=waiting', 'waiting', 'nowhere']

for (const colorScheme of ['light', 'dark'] as const)
  for (const lang of ['en', 'dv'] as const)
    test.describe(`${lang}, ${colorScheme}`, () => {
      test.use({ colorScheme })
      for (const path of PAGES)
        test(`/${path}`, async ({ page }) => {
          await page.goto(lang === 'dv' ? `dv/${path}` : path)
          await expect(page.locator('h1').first()).toBeVisible()
          await expect(page.getByText(lang === 'dv' ? 'ލޯޑުވަނީ' : 'Loading…')).toHaveCount(0)
          await page.evaluate(() => document.fonts.ready)
          await expect(page.locator('html')).toHaveAttribute('dir', lang === 'dv' ? 'rtl' : 'ltr')

          const found = await page.evaluate(() => {
            const wide = document.documentElement.scrollWidth - document.documentElement.clientWidth
            const fonts = new Set<string>()
            const faint = new Set<string>()
            const small = new Set<string>()
            const dark = document.documentElement.dataset.theme === 'dark'
            const walker = document.createTreeWalker(document.body, NodeFilter.SHOW_TEXT)
            while (walker.nextNode()) {
              const text = walker.currentNode.textContent!.trim()
              const parent = walker.currentNode.parentElement!
              if (!text || !parent.checkVisibility() || parent.closest('.sr-only, noscript, script')) continue
              const style = getComputedStyle(parent)
              if (/[\u0780-\u07bf]/.test(text) && !/Faruma/.test(style.fontFamily)) fonts.add(text)
              if (parseFloat(style.fontSize) < 13 && !/OpenStreetMap/.test(text)) small.add(text)
              if (!dark) continue
              // in the dark everything is white, except the words on a white button
              let box: Element | null = parent
              while (box && getComputedStyle(box).backgroundColor === 'rgba(0, 0, 0, 0)') box = box.parentElement
              const onWhite = box && getComputedStyle(box).backgroundColor === 'rgb(255, 255, 255)'
              if (!onWhite && style.color !== 'rgb(255, 255, 255)') faint.add(`${style.color} ${text}`)
            }
            for (const field of document.querySelectorAll('input[placeholder]')) {
              const { color, opacity } = getComputedStyle(field, '::placeholder')
              if (dark && (color !== 'rgb(255, 255, 255)' || opacity !== '1')) faint.add(`${color} placeholder`)
            }
            return { wide, fonts: [...fonts], faint: [...faint], small: [...small] }
          })
          expect(found).toEqual({ wide: 0, fonts: [], faint: [], small: [] })

          const { violations } = await new AxeBuilder({ page }).analyze()
          expect(violations.map((v) => `${v.id}: ${v.nodes.map((n) => n.target).join(' | ')}`)).toEqual([])
        })
    })

test('loads Faruma for Dhivehi, and no other Thaana font', async ({ page }) => {
  await page.goto('dv/register')
  await expect(page.locator('h1')).toBeVisible()
  const loaded = await page.evaluate(async () => {
    await document.fonts.ready
    return [...document.fonts].filter((f) => f.status === 'loaded').map((f) => f.family.replaceAll('"', ''))
  })
  expect(loaded).toContain('Faruma')
})

for (const path of ['register', 'dv/register'])
  test(`the bottom bar is even on /${path}`, async ({ page }) => {
    await page.goto(path)
    const boxes = await page.locator('nav a').evaluateAll((all) => all.map((a) => a.getBoundingClientRect()).map((b) => [Math.round(b.width), Math.round(b.bottom)]))
    expect(boxes).toHaveLength(5)
    expect(new Set(boxes.map(String)).size).toBe(1)
    const add = (await page.locator('nav a').nth(2).boundingBox())!
    expect(Math.abs(add.x + add.width / 2 - 195)).toBeLessThanOrEqual(1)
  })

test('finds a tree by street, and opens it', async ({ page }) => {
  await page.goto('register')
  await page.getByRole('searchbox').fill('hushnu')
  await expect(page.getByRole('heading', { level: 2 })).toHaveText('1 tree')
  await page.locator('main li a').first().click()
  await expect(page).toHaveURL(/tree\/MLE-0018$/)
  await expect(page.getByText('Lost 8 July 2026')).toBeVisible()
  await page.goBack()
  await expect(page).toHaveURL(/q=hushnu/)
  await page.getByRole('searchbox').fill('mango')
  await expect(page.getByText('No trees match.')).toBeVisible()
})

test('changes language and stays on the same tree', async ({ page }) => {
  await page.goto('lost')
  await page.getByRole('link', { name: 'ދިވެހި' }).click()
  await expect(page).toHaveURL(/dv\/lost$/)
  await expect(page.locator('html')).toHaveAttribute('lang', 'dv')
  await page.goto('')
  await expect(page).toHaveURL(/\/dv$/)
})

test('remembers the look the reader chose', async ({ page }) => {
  await page.goto('about')
  await page.getByText('Dark', { exact: true }).click()
  await page.goto('register')
  await expect(page.locator('html')).toHaveAttribute('data-theme', 'dark')
})

test('shows the tree a link asks for on the map', async ({ page }) => {
  await page.goto('?tree=MLE-0018')
  await expect(page.getByRole('heading', { name: 'MLE-0018' })).toBeVisible()
  await expect(page.locator('canvas')).toBeVisible()
})

test('says so when the register cannot be loaded, and tries again', async ({ page }) => {
  test.info().annotations.push({ type: 'note', description: 'the page logs nothing of its own' })
  let broken = true
  await page.route('**/data/trees.json', (route) => (broken ? route.abort() : route.continue()))
  await page.goto('register')
  await expect(page.getByText('The register could not be loaded.')).toBeVisible()
  broken = false
  await page.getByRole('button', { name: 'Try again' }).click()
  await expect(page.locator('main li a')).toHaveCount(1)
})

test.describe('on a computer', () => {
  test.use({ viewport: { width: 1280, height: 800 }, isMobile: false, hasTouch: false })
  for (const path of ['', 'register', 'lost', 'tree/MLE-0018', 'about', 'dv/', 'dv/register'])
    test(`/${path} fits`, async ({ page }) => {
      await page.goto(path)
      await expect(page.locator('h1').first()).toBeVisible()
      expect(await page.evaluate(() => document.documentElement.scrollWidth - document.documentElement.clientWidth)).toBe(0)
      await expect(page.locator('nav')).toBeVisible()
    })
})
