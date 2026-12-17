import {test, expect} from '@playwright/test'
import {boot, openSurface, settle} from './support/browser.mjs'

// On a phone the shared list keeps its primary action visible and moves the secondary
// actions into the existing "…" menu (#177, #198). Wider screens keep every button inline.
const BASE = process.env.PARITY_URL ?? 'http://127.0.0.1:4173'
const PHONE_PROJECTS = ['mobile-touch', 'mobile-rtl']

const rowSelect = (page, context, key) =>
  page.locator(`[data-data-list="${context}"] [data-list-row-key="${key}"] [data-list-row-select]`)

async function openList(page, surface) {
  await boot(page, BASE)
  await openSurface(page, surface)
  await settle(page)
}

test.describe('phone', () => {
  test.beforeEach(({}, info) => test.skip(!PHONE_PROJECTS.includes(info.project.name), 'phone layout only'))

  test('one selected customer: Modify stays, the rest sit in the menu', async ({page}) => {
    await openList(page, 'customers-list')
    await rowSelect(page, 'customer', '200001').check()
    const bar = page.locator('.data-selection-toolbar')
    await expect(bar).toBeVisible()
    expect((await bar.boundingBox()).height).toBeLessThan(64)
    await expect(bar.locator('[data-list-action="modify"]')).toBeVisible()
    await expect(bar.locator('[data-list-action="delete"]')).toBeHidden()
    const more = bar.locator('.data-selection-more > summary')
    await expect(more).toHaveAccessibleName(/\S/)
    expect((await more.boundingBox()).width).toBeGreaterThanOrEqual(44)
    await more.click()
    for (const command of ['display', 'activate', 'deactivate', 'delete'])
      await expect(bar.locator(`[data-list-action="${command}"]`)).toBeVisible()
    await page.keyboard.press('Escape')
    await expect(bar.locator('[data-list-action="delete"]')).toBeHidden()
    await expect(more).toBeFocused()
    const clear = bar.locator('[data-list-clear-selection]')
    await expect(clear).toBeVisible()
    await expect(clear).toHaveAccessibleName(/\S/)
    expect((await clear.boundingBox()).width).toBeGreaterThanOrEqual(44)
  })

  test('several selected customers: only the count, the menu and clear selection', async ({page}) => {
    await openList(page, 'customers-list')
    await rowSelect(page, 'customer', '200001').check()
    await rowSelect(page, 'customer', '200002').check()
    const bar = page.locator('.data-selection-toolbar')
    expect((await bar.boundingBox()).height).toBeLessThan(64)
    await expect(bar.locator('[data-list-action="modify"]')).toHaveCount(0)
    await expect(bar.locator('[data-list-action="delete"]')).toBeHidden()
    await bar.locator('.data-selection-more > summary').click()
    for (const command of ['activate', 'deactivate', 'delete'])
      await expect(bar.locator(`[data-list-action="${command}"]`)).toBeVisible()
    await page.keyboard.press('Escape')
    await bar.locator('[data-list-clear-selection]').click()
    await expect(bar).toHaveCount(0)
  })

  test('an action in the menu runs: delete removes the invoice', async ({page}) => {
    await openList(page, 'list')
    const row = page.locator('[data-data-list="invoice"] [data-list-row-key="145"]')
    await rowSelect(page, 'invoice', '145').check()
    await page.locator('.data-selection-more > summary').click()
    await page.locator('[data-list-action="delete"]').click()
    await expect(row).toHaveCount(0)
  })

  test('rows per page moves into a menu and still changes the page size', async ({page}) => {
    await openList(page, 'customers-list')
    const pager = page.locator('.data-list-pagination').first()
    const select = pager.locator('[data-list-page-size]')
    await expect(select).toBeHidden()
    const more = pager.locator('.data-pagination-more > summary')
    // The menu shares the row of the "Showing x–y of n" summary: it adds no row of its own.
    const summaryBox = await pager.locator('.data-pagination-summary').boundingBox()
    const moreBox = await more.boundingBox()
    expect(Math.abs(moreBox.y + moreBox.height / 2 - (summaryBox.y + summaryBox.height / 2))).toBeLessThan(moreBox.height / 2)
    await expect(more).toHaveAccessibleName(/\S/)
    await more.click()
    await select.selectOption('10')
    await expect(pager.locator('[data-list-page-size]')).toHaveValue('10')
  })

  test('browse toolbar: filter actions move into the menu and the bar stays on one row', async ({page}) => {
    await openList(page, 'customers-list')
    const toolbar = page.locator('.data-browse-toolbar:visible').first()
    const before = (await toolbar.boundingBox()).height
    await toolbar.locator('.data-menu > summary').first().click()
    await page.locator('.data-menu-popover:visible button').nth(1).click()
    await expect(toolbar.locator('[data-list-clear-filter]')).toBeHidden()
    expect((await toolbar.boundingBox()).height).toBeLessThanOrEqual(before + 1)
    await toolbar.locator('.data-toolbar-overflow > summary').click()
    await expect(toolbar.locator('.data-toolbar-overflow [data-list-clear-filter]')).toBeVisible()
    await toolbar.locator('.data-toolbar-overflow [data-list-clear-filter]').click()
    await expect(toolbar.locator('[data-list-clear-filter]')).toHaveCount(0)
  })

  test('widening the window puts every button back inline', async ({page}) => {
    await openList(page, 'customers-list')
    await rowSelect(page, 'customer', '200001').check()
    await expect(page.locator('.data-selection-more')).toHaveCount(1)
    await page.setViewportSize({width: 1280, height: 900})
    await expect(page.locator('.data-selection-more')).toHaveCount(0)
    await expect(page.locator('[data-list-action="delete"]')).toBeVisible()
    await expect(page.locator('.data-pagination-more')).toHaveCount(0)
    await expect(page.locator('[data-list-page-size]').first()).toBeVisible()
    await page.setViewportSize({width: 390, height: 844})
    await expect(page.locator('.data-selection-more')).toHaveCount(1)
    await expect(page.locator('[data-list-action="delete"]')).toBeHidden()
  })
})

test.describe('desktop', () => {
  test.beforeEach(({}, info) => test.skip(info.project.name !== 'desktop', 'wide layout only'))

  test('every selection action and the page size stay inline', async ({page}) => {
    await openList(page, 'customers-list')
    await rowSelect(page, 'customer', '200001').check()
    const bar = page.locator('.data-selection-toolbar')
    for (const command of ['display', 'modify', 'activate', 'deactivate', 'delete'])
      await expect(bar.locator(`[data-list-action="${command}"]`)).toBeVisible()
    await expect(bar.locator('.data-selection-more')).toHaveCount(0)
    await expect(page.locator('[data-list-page-size]').first()).toBeVisible()
    await expect(page.locator('.data-pagination-more')).toHaveCount(0)
  })
})
