import {test, expect} from '@playwright/test'
import {restaurantScreen} from './support/restaurant-screen.mjs'
import {isCutOff, openShift, pointCard, preparePos, POS_PATH} from './support/pos.mjs'

// The Waiter display lists ready items by table with a Served button. Nothing
// is ready at the start, so each test marks an order ready on the Chef display
// and then moves to the Waiter display inside the app (a reload resets orders).
// The phone has no sidebar to move by, so the flows that need it run on the desktop.
async function readyOnChefDisplay(page, number, info) {
  test.skip(info.project.name !== 'desktop', 'moves by the sidebar')
  await page.route('https://cdn.jsdelivr.net/**', route => route.abort())
  await page.goto('/pos-system-management/kitchen')
  await page.locator(`.kitchen-view article[data-order="${number}"] [data-action="ready-order"]`).click()
  await restaurantScreen(page, 'Waiter display')
  await expect(page.locator('.waiter-display-view h1')).toBeVisible()
}

const tables = page => page.locator('.waiter-display-view [data-waiter-table]')

test('an open cashier shift does not idle-lock the Waiter display', async ({page}, info) => {
  test.skip(info.project.name === 'mobile-touch' || info.project.name === 'mobile-rtl', 'the mobile sidebar has no Restaurant operations navigation')
  await preparePos(page)
  await page.clock.install()
  await page.goto(POS_PATH)
  await pointCard(page, 'main-hall').click()
  await openShift(page, 'terrace', '1000')
  await restaurantScreen(page, 'Waiter display')
  await page.clock.runFor(6 * 60000)
  await expect(page.locator('[data-lock]')).toHaveCount(0)
  await expect(page.locator('.waiter-display-view h1')).toContainText('Waiter display')
})

test('the Waiter display starts empty when nothing is ready', async ({page}) => {
  await page.route('https://cdn.jsdelivr.net/**', route => route.abort())
  await page.goto('/pos-system-management/waiter-display')
  await expect(page.locator('.waiter-display-view h1')).toContainText('Waiter display')
  await expect(tables(page)).toHaveCount(0)
  await expect(page.locator('.waiter-display-view')).toContainText('Nothing is waiting to be served.')
})

test('a ready order appears under its table with the waiting time and a Served button', async ({page}, info) => {
  await readyOnChefDisplay(page, 1041, info)
  await expect(tables(page)).toHaveCount(1)
  await expect(tables(page).first()).toHaveAttribute('data-waiter-table', 'A3')
  await expect(tables(page).first().locator('[data-waiter-item]')).toHaveCount(2)
  await expect(tables(page).first().locator('[data-waiting]').first()).toContainText('Waiting')
  await expect(tables(page).first().getByRole('button', {name: 'Served'})).toHaveCount(2)
})

test('Served removes only that item, and the table goes when its last item is served', async ({page}, info) => {
  await readyOnChefDisplay(page, 1041, info)
  const items = tables(page).first().locator('[data-waiter-item]')
  await items.first().getByRole('button', {name: 'Served'}).click()
  await expect(items).toHaveCount(1)
  await items.first().getByRole('button', {name: 'Served'}).click()
  await expect(tables(page)).toHaveCount(0)
  await expect(page.locator('.waiter-display-view')).toContainText('Nothing is waiting to be served.')
})

test('each ready item is told apart by its options in the card, the list and the row action', async ({page}, info) => {
  await readyOnChefDisplay(page, 1041, info)
  const items = tables(page).first().locator('[data-waiter-item]')
  await expect(items.filter({hasText: 'Kofta'})).toContainText('Regular · Rice')
  await expect(items.filter({hasText: 'Lemon mint'})).toContainText('Large')
  await expect(items.filter({hasText: 'Kofta'}).getByRole('button')).toHaveAccessibleName('Mark Kofta · Regular · Rice as served')

  const view = page.locator('.waiter-display-view')
  const list = view.locator('[data-list-view="list"]')
  await list.locator('xpath=ancestor::details/summary').click()
  await list.click()
  const row = view.locator('tr[data-list-row-key="A3"]')
  await expect(row).toContainText('2× Kofta · Regular · Rice, 2× Lemon mint · Large')
  await row.locator('summary').click()
  await expect(page.getByRole('menuitem', {name: 'Mark Lemon mint · Large as served'})).toBeVisible()
  await page.keyboard.press('Escape')
  await page.setViewportSize({width: 390, height: 844})
  const itemsCell = row.locator('td[data-col="itemsLabel"]')
  await expect.poll(() => isCutOff(itemsCell)).toBe(false)
  await expect(itemsCell).toHaveCSS('white-space', 'normal')
  expect((await itemsCell.boundingBox()).width).toBeGreaterThanOrEqual(200)
  const table = itemsCell.locator('xpath=ancestor::table')
  expect(await table.evaluate(el => el.parentElement.scrollWidth > el.parentElement.clientWidth)).toBe(true)
})

test('Arabic reads right to left', async ({page}, info) => {
  await readyOnChefDisplay(page, 1041, info)
  await page.locator('#rtl').evaluate(control => {
    control.checked = true
    control.dispatchEvent(new Event('change', {bubbles: true}))
  })
  await expect(page.locator('.waiter-display-view h1')).toContainText('شاشة النادل')
  await expect(tables(page).first().locator('button', {hasText: 'تم التقديم'}).first()).toBeVisible()
  const served = tables(page).first().locator('[data-action="serve"]').first()
  await served.focus()
  await expect(served).toBeFocused()
  await page.keyboard.press('Enter')
  await expect(tables(page).first().locator('[data-waiter-item]')).toHaveCount(1)
})
