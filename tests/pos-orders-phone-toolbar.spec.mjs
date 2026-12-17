import {test, expect} from '@playwright/test'
import {POS_PATH, preparePos, openShift, pointCard} from './support/pos.mjs'

// #201: on a phone the POS Orders toolbar keeps the status menu, search and New order. Filter,
// Columns, Group by and the view menu share the one "…" menu. Wider screens keep them inline,
// and no other list changes.
const PHONE = ['mobile-touch', 'mobile-rtl']
const phoneOnly = info => test.skip(!PHONE.includes(info.project.name), 'the phone layout')

const toolbarOf = page => page.locator('.pos-view #pos-orders-canvas .data-list-toolbar')
const overflowOf = page => toolbarOf(page).locator('.data-toolbar-overflow')

async function openOrders(page, info) {
  await preparePos(page)
  await page.goto(POS_PATH)
  await pointCard(page, 'main-hall').click()
  await openShift(page, 'main-hall', '1500')
  await page.keyboard.press('Escape')
  const rtl = Boolean(info.project.use.rtl)
  await page.locator('#rtl').evaluate((el, value) => {
    el.checked = value
    el.dispatchEvent(new Event('change', {bubbles: true}))
  }, rtl)
  await expect(page.locator('html')).toHaveAttribute('lang', rtl ? 'ar' : 'en')
  await page.locator('[data-pos-sections] [data-value="orders"]').click()
  await expect(toolbarOf(page)).toBeVisible()
}

const phoneWidth = {width: 390, height: 844}
const wideWidth = {width: 1280, height: 844}

test.describe('phone', () => {
  test.beforeEach(({}, info) => phoneOnly(info))

  test('status, search and New order fit in two rows; the rest is behind one menu', async ({page}, info) => {
    await openOrders(page, info)
    const toolbar = toolbarOf(page)
    const search = toolbar.locator('[data-list-search]')
    const more = overflowOf(page).locator('> summary')
    const newOrder = toolbar.locator('[data-action="new-order"]')
    await expect(toolbar.locator('.data-list-view-controls > details > summary').first()).toBeVisible()
    for (const control of [search, more, newOrder]) await expect(control).toBeVisible()
    // Search, the menu and New order share one row.
    const [s, m, n] = await Promise.all([search, more, newOrder].map(control => control.boundingBox()))
    expect(Math.abs(s.y - m.y)).toBeLessThan(4)
    expect(Math.abs(s.y - n.y)).toBeLessThan(4)
    expect(n.x + n.width).toBeLessThanOrEqual(390)
    expect(m.width).toBeGreaterThanOrEqual(44)
    expect((await toolbar.boundingBox()).height).toBeLessThan(120)
    // Filter, Columns, Group by and the view menu are not in the bar.
    for (const mark of ['filter-menu', 'columns-menu', 'group-menu']) await expect(toolbar.locator(`[data-list-${mark}] > summary`)).toBeHidden()
    await expect(toolbar.locator('[data-list-view-switcher] > summary')).toBeHidden()
    await expect(more).toHaveAccessibleName(/\S/)
    await more.click()
    await expect(toolbar.locator('[data-list-filter-menu] > summary')).toBeVisible()
    await expect(toolbar.locator('[data-list-view-switcher] > summary')).toBeVisible()
    await page.keyboard.press('Escape')
    await expect(toolbar.locator('[data-list-filter-menu] > summary')).toBeHidden()
    await expect(more).toBeFocused()
  })

  test('the view menu in the "…" menu switches the view and keeps the keyboard on the menu', async ({page}, info) => {
    await openOrders(page, info)
    const toolbar = toolbarOf(page)
    const more = overflowOf(page).locator('> summary')
    await more.click()
    await toolbar.locator('[data-list-view-switcher] > summary').click()
    await toolbar.locator('[data-list-view="list"]').click()
    await expect(page.locator('.pos-view #pos-orders-canvas table')).toBeVisible()
    await expect(more).toBeFocused()
    // The list view adds Columns and Group by, still only behind the menu.
    await expect(toolbar.locator('[data-list-columns-menu] > summary')).toBeHidden()
    await expect(toolbar.locator('[data-list-group-menu] > summary')).toBeHidden()
    expect((await toolbar.boundingBox()).height).toBeLessThan(120)
    await more.click()
    await expect(toolbar.locator('[data-list-columns-menu] > summary')).toBeVisible()
    await expect(toolbar.locator('[data-list-group-menu] > summary')).toBeVisible()
    await toolbar.locator('[data-list-group-menu] > summary').click()
    await toolbar.locator('[data-list-group-add="typeLabel"]').click()
    await expect(page.locator('.pos-view #pos-orders-canvas .data-group-chip')).toHaveCount(1)
    await expect(more).toBeFocused()
  })

  test('a field filter added from the menu appears as a chip and works with the bar', async ({page}, info) => {
    await openOrders(page, info)
    const toolbar = toolbarOf(page)
    await overflowOf(page).locator('> summary').click()
    await toolbar.locator('[data-list-filter-menu] > summary').click()
    await toolbar.locator('[data-list-add-filter="cashier"]').click()
    await expect(toolbar.locator('[data-filter-editor-key="cashier"]')).toBeVisible()
    // New order and search stay usable beside the chip.
    await expect(toolbar.locator('[data-action="new-order"]')).toBeVisible()
    await toolbar.locator('[data-list-search]').fill('zzz-no-match')
    await expect(toolbar.locator('[data-list-search]')).toHaveValue('zzz-no-match')
  })

  test('widening the window moves the controls back to the bar and keeps the state and focus', async ({page}, info) => {
    await openOrders(page, info)
    const toolbar = toolbarOf(page)
    const more = overflowOf(page).locator('> summary')
    // The search redraws the list after a pause; let it settle before the focus is placed.
    await toolbar.locator('[data-list-search]').fill('abc')
    await expect(toolbar.locator('[data-list-search-clear]')).toBeVisible()
    await more.click()
    await toolbar.locator('[data-list-view-switcher] > summary').click()
    await toolbar.locator('[data-list-view="list"]').click()
    await expect(more).toBeFocused()
    await page.setViewportSize(wideWidth)
    await expect(toolbar.locator('[data-list-view-switcher] > summary')).toBeVisible()
    await expect(toolbar.locator('[data-list-columns-menu] > summary')).toBeVisible()
    await expect(toolbar.locator('[data-list-filter-menu] > summary')).toBeVisible()
    await expect(overflowOf(page)).toBeHidden()
    await expect(toolbar.locator('[data-list-search]')).toHaveValue('abc')
    await expect(page.locator('.pos-view #pos-orders-canvas table')).toBeVisible()
    // Focus was on "…", which is gone at this width: it lands on the view menu.
    await expect(toolbar.locator('[data-list-view-switcher] > summary')).toBeFocused()
    // And back: the focused view menu goes behind "…".
    await page.setViewportSize(phoneWidth)
    await expect(overflowOf(page)).toBeVisible()
    await expect(toolbar.locator('[data-list-view-switcher] > summary')).toBeHidden()
    await expect(more).toBeFocused()
    await expect(toolbar.locator('[data-list-search]')).toHaveValue('abc')
  })

  test('search focus survives crossing the phone width', async ({page}, info) => {
    await openOrders(page, info)
    const search = toolbarOf(page).locator('[data-list-search]')
    await search.fill('x')
    await search.focus()
    await page.setViewportSize(wideWidth)
    await expect(toolbarOf(page).locator('[data-list-search]')).toBeFocused()
    await expect(toolbarOf(page).locator('[data-list-search]')).toHaveValue('x')
  })
})

test.describe('wider than a phone', () => {
  test.beforeEach(({}, info) => test.skip(PHONE.includes(info.project.name), 'desktop layout'))

  test('every control stays inline and the "…" menu is hidden', async ({page}, info) => {
    await openOrders(page, info)
    const toolbar = toolbarOf(page)
    await expect(overflowOf(page)).toBeHidden()
    await expect(toolbar.locator('[data-list-filter-menu] > summary')).toBeVisible()
    await expect(toolbar.locator('[data-list-view-switcher] > summary')).toBeVisible()
    await expect(toolbar.locator('[data-action="new-order"]')).toBeVisible()
    await expect(toolbar.locator('[data-list-search]')).toBeVisible()
  })
})
