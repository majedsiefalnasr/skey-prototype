import {test, expect} from '@playwright/test'
import {POS_PATH, openShift, preparePos} from './support/pos.mjs'
import {restaurantScreen} from './support/restaurant-screen.mjs'

// Right-click on a POS record: "Copy value" for the clicked field, then the record's own actions.
test.beforeEach(({}, info) => test.skip(info.project.name !== 'desktop', 'right-click needs a pointer'))
test.use({permissions: ['clipboard-read', 'clipboard-write']})

const menu = page => page.locator('#data-list-context-menu')
const copied = page => page.evaluate(() => navigator.clipboard.readText())
const arabic = page =>
  page.locator('#rtl').evaluate(control => {
    control.checked = true
    control.dispatchEvent(new Event('change', {bubbles: true}))
  })

async function open(page, route) {
  await page.route('https://cdn.jsdelivr.net/**', request => request.abort())
  await page.goto(`/pos-system-management/${route}`)
  const view = page.locator(`.${route}-view`)
  await expect(view.locator('article[data-list-row-key]').first()).toBeVisible()
  return view
}

async function copyFrom(page, field) {
  await field.click({button: 'right'})
  await menu(page).getByRole('menuitem', {name: /Copy value|نسخ القيمة/}).click()
  await expect(menu(page)).toBeHidden()
}

test('a record offers its value above its actions, on the card and in the table', async ({page}) => {
  const view = await open(page, 'cash-receipts')
  await copyFrom(page, view.locator('article[data-list-row-key] dd').first())
  expect(await copied(page)).toBe('Clothing store')
  await view.locator('details:has([data-list-view]) > summary').click()
  await view.locator('[data-list-view="list"]').click()
  await view.locator('tbody td[data-col="reason"]').nth(1).click({button: 'right'})
  await expect(menu(page).getByRole('menuitem')).toHaveText(['Copy value', 'Details'])
  await menu(page).getByRole('menuitem', {name: 'Copy value'}).click()
  expect(await copied(page)).toBe('Change added to the drawer')
})

test('a record with actions lists them under Copy value', async ({page}) => {
  const view = await open(page, 'pos-return')
  await view.locator('article[data-order="1011"] dd').first().click({button: 'right'})
  await expect(menu(page).getByRole('menuitem')).toHaveText(['Copy value', 'Details', 'Print return'])
})

test('an amount copied in Arabic carries no direction marks', async ({page}) => {
  const view = await open(page, 'cash-receipts')
  await arabic(page)
  await copyFrom(page, view.locator('article[data-list-row-key] strong').first())
  expect(await copied(page)).toBe('350.00 EGP')
})

test('POS orders offer the value too', async ({page}) => {
  await preparePos(page)
  await page.goto(POS_PATH)
  await openShift(page, 'clothing-store')
  await page.locator('[data-pos-sections] [data-value="orders"]').click()
  await page.locator('.pos-view [data-data-list="posOrders"] [data-list-row-key] :is(dd, strong)').first().click({button: 'right'})
  await expect(menu(page).getByRole('menuitem', {name: 'Copy value'})).toBeVisible()
})

test('the Waiter display offers the value of a ready table', async ({page}) => {
  await page.route('https://cdn.jsdelivr.net/**', request => request.abort())
  await page.goto('/pos-system-management/kitchen')
  await page.locator('.kitchen-view article[data-order="1041"] [data-action="ready-order"]').click()
  await restaurantScreen(page, 'Waiter display')
  await page.locator('.waiter-display-view [data-waiter-table] h2').first().click({button: 'right'})
  await expect(menu(page).getByRole('menuitem', {name: 'Copy value'})).toBeVisible()
})

test('a Chef display card offers its value and its action', async ({page}) => {
  await page.route('https://cdn.jsdelivr.net/**', request => request.abort())
  await page.goto('/pos-system-management/kitchen')
  const card = page.locator('.kitchen-view article[data-order="1041"]')
  await card.locator('h3').click({button: 'right'})
  await expect(menu(page).getByRole('menuitem')).toHaveText(['Copy value', 'Mark ready'])
  await menu(page).getByRole('menuitem', {name: 'Mark ready'}).click()
  await expect(card.locator('[data-action="reset-order"]')).toBeVisible()
})
