import {test, expect} from '@playwright/test'
import {POS_PATH, pointCard, preparePos} from './support/pos.mjs'
import {contrastOf} from './support/contrast.mjs'

// The Orders board status badges and the Reservations screen in the
// appearances their other specs skip: a phone read right to left, dark, and
// high contrast.
const APPEARANCES = ['mobile-rtl', 'desktop-dark', 'desktop-high-contrast-light']
const phone = info => info.project.name === 'mobile-rtl'
const contrast = info => (info.project.name.includes('high-contrast') ? 7 : 4.5)
const noSidewaysPage = page => page.evaluate(() => document.documentElement.scrollWidth <= document.documentElement.clientWidth)
const rightToLeft = page => page.locator('#rtl').evaluate(control => {
  control.checked = true
  control.dispatchEvent(new Event('change', {bubbles: true}))
})

test.beforeEach(({}, info) => test.skip(!APPEARANCES.includes(info.project.name), 'the appearances the Orders and Reservations specs skip'))

test('every Orders board status badge is translated and readable', async ({page}, info) => {
  await preparePos(page)
  await page.goto(POS_PATH)
  await pointCard(page, 'main-hall').click()
  await expect(page.locator('[data-pos-strip]')).toBeVisible()
  await page.locator('[data-pos-sections] [data-value="orders"]').click()
  const view = page.locator('.pos-view [data-list-view="kanban"]:visible')
  await page.locator('.pos-view details:has([data-list-view]) > summary:visible').click()
  await view.click()
  const badges = page.locator('.pos-view .data-kanban-card [data-state-indicator]')
  await expect(badges.first()).toBeVisible()
  await rightToLeft(page)
  const texts = await badges.allInnerTexts()
  expect(texts.length).toBeGreaterThan(1)
  for (const text of texts) expect(text).not.toMatch(/[A-Za-z]/)
  expect(new Set(texts).size).toBeGreaterThan(1)
  expect(await contrastOf(badges.first())).toBeGreaterThanOrEqual(contrast(info))
  if (phone(info)) expect(await noSidewaysPage(page)).toBe(true)
})

test('Reservations keeps its cards, statistics and floor filter readable and keyboard-reachable', async ({page}, info) => {
  await preparePos(page)
  await page.goto('/pos-system-management/reservations')
  const bookings = page.locator('.reservations-view article[data-table]')
  await expect(bookings.first()).toBeVisible()
  await rightToLeft(page)
  const total = await bookings.count()
  expect(total).toBeGreaterThan(1)
  const first = bookings.first()
  expect(await first.evaluate(el => el.scrollWidth <= el.clientWidth)).toBe(true)
  expect(await contrastOf(first)).toBeGreaterThanOrEqual(contrast(info))
  expect(await noSidewaysPage(page)).toBe(true)
  expect(await page.locator('.reservations-view').innerText()).toMatch(/[؀-ۿ]/)

  const menu = page.locator('.reservations-view .canvas details:has([data-list-filter]) > summary').first()
  await menu.focus()
  await page.keyboard.press('Enter')
  const floors = page.locator('.reservations-view .canvas [data-list-filter]')
  await expect(floors.nth(1)).toBeVisible()
  await floors.nth(1).focus()
  await page.keyboard.press('Enter')
  await expect.poll(() => bookings.count()).toBeLessThan(total)
  expect(await noSidewaysPage(page)).toBe(true)
})
