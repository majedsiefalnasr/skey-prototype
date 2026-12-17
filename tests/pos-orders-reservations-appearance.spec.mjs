import {test, expect} from '@playwright/test'
import {POS_PATH, openShift, pointCard, preparePos} from './support/pos.mjs'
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
  const switcher = page.locator('.pos-view [data-list-view-switcher] > summary:visible')
  const more = page.locator('.pos-view .data-toolbar-overflow > summary:visible')
  await switcher.or(more).first().waitFor()
  // On a phone the view menu sits behind the "…" menu (#201).
  if (!(await switcher.count())) await more.first().click()
  await switcher.first().click()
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
  await expect(page.locator('.reservations-view')).toHaveText(/[؀-ۿ]/, {useInnerText: true})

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

test('Reservations statistics cards are whole, translated and readable', async ({page}, info) => {
  await preparePos(page)
  await page.goto('/pos-system-management/reservations')
  await expect(page.locator('.reservations-view article[data-table]').first()).toBeVisible()
  await rightToLeft(page)
  const cards = page.locator('.reservations-view .data-stat-card')
  // On a phone the statistics start collapsed (DESIGN.md): open them from the Manage menu.
  if (phone(info)) await page.locator('[data-list-manage-action="statistics-status"]').first().evaluate(control => control.click())
  await expect(cards).toHaveCount(3)
  for (const card of await cards.all()) {
    expect(await card.evaluate(el => el.scrollWidth <= el.clientWidth && el.scrollHeight <= el.clientHeight)).toBe(true)
    await expect(card).toHaveText(/\S/, {useInnerText: true})
    await expect(card).not.toHaveText(/[A-Za-z]/, {useInnerText: true})
    expect(await contrastOf(card)).toBeGreaterThanOrEqual(contrast(info))
  }
  expect(await noSidewaysPage(page)).toBe(true)
})

test('the cart and the scanner name the chosen options in Arabic', async ({page}, info) => {
  await preparePos(page)
  await page.goto(POS_PATH)
  await openShift(page, 'clothing-store')
  await rightToLeft(page)
  const search = page.locator('#pos-item-search')
  const described = () => search.evaluate(el => el.getAttribute('aria-describedby')?.split(' ').map(id => document.getElementById(id)?.innerText).join(' ') ?? '')

  // White Oxford shirt, first size: in stock, so it joins the cart with its options.
  await search.fill('6221001001011')
  await search.press('Enter')
  const line = page.locator('[data-pos-line]').first()
  await expect(line).toBeVisible()
  const chips = line.locator('.badge')
  await expect.poll(() => chips.count()).toBeGreaterThanOrEqual(2)
  // Colours are translated; size codes stay Latin by design.
  for (const text of await chips.allInnerTexts()) expect(text.trim()).toMatch(/^(?:XS|S|M|L|XL|XXL)$|^[^A-Za-z]+$/)
  await expect(chips.first()).toHaveText(/\S/, {useInnerText: true})
  await expect(chips.first()).not.toHaveText(/[A-Za-z]/, {useInnerText: true})
  expect(await line.evaluate(el => el.scrollWidth <= el.clientWidth)).toBe(true)
  expect(await contrastOf(chips.first())).toBeGreaterThanOrEqual(contrast(info))

  // The same shirt in a size with no stock names its options in the refusal.
  await search.fill('6221001001014')
  await search.press('Enter')
  await expect.poll(described).toMatch(/[؀-ۿ]/)
  // Only the size code (XL) stays Latin.
  expect((await described()).replace(/\bXL\b/, '')).not.toMatch(/[A-Za-z]/)
  await expect(page.locator('[data-pos-line]')).toHaveCount(1)

  await search.fill('99999999')
  await search.press('Enter')
  await expect.poll(described).toContain('99999999')
  expect(await described()).not.toMatch(/[A-Za-z]/)
  expect(await noSidewaysPage(page)).toBe(true)
})
