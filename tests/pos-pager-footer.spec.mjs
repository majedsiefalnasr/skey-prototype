import {test, expect} from '@playwright/test'
import {POS_PATH, openShift, preparePos} from './support/pos.mjs'
import {restaurantScreen} from './support/restaurant-screen.mjs'
import {blockJsDelivr} from './support/browser.mjs'

// A POS pager sits in the shell's footer slot, as the invoice pager does, and
// leaves it with its screen.
test.beforeEach(({}, info) => test.skip(info.project.name !== 'desktop', 'moves by the sidebar'))

const docked = page => page.locator('.page-footer .fnav:visible')

test('the pager spans the footer slot and follows the screen', async ({page}) => {
  await preparePos(page)
  await page.goto(POS_PATH)
  await expect(docked(page)).toHaveCount(1)
  await expect(docked(page)).toHaveAttribute('id', 'pos-list-fnav')
  const [slot, pager] = await Promise.all([page.locator('.page-footer').boundingBox(), docked(page).boundingBox()])
  expect([pager.x, pager.width]).toEqual([slot.x, slot.width])

  await openShift(page, 'clothing-store')
  await expect(docked(page)).toHaveCount(0)
  await page.locator('[data-pos-sections] [data-value="orders"]').click()
  await expect(docked(page)).toHaveCount(1)
  await expect(docked(page)).toHaveAttribute('id', 'pos-orders-fnav')
})

test('full screen keeps the pager with its screen', async ({page}) => {
  await blockJsDelivr(page)
  await page.goto('/pos-system-management/kitchen')
  await expect(docked(page)).toHaveCount(1)
  const full = page.locator('.kitchen-view [data-action="fullscreen"]')
  await full.click()
  await expect(page.locator('.kitchen-view .fnav')).toBeVisible()
  await expect(docked(page)).toHaveCount(0)
  await full.click()
  await expect(docked(page)).toHaveCount(1)

  await restaurantScreen(page, 'Waiter display')
  await expect(page.locator('.page-footer [data-kitchen-fnav]')).toHaveCount(0)
  await expect(docked(page)).toHaveCount(0)
})
