import {test, expect} from '@playwright/test'
import {POS_PATH, preparePos, openShift} from './support/pos.mjs'

const dialog = page => page.locator('[data-pos-dialog] [role="dialog"]')
const table = (page, id) => page.locator(`.pos-view [data-action="table"][data-id="${id}"]`)

test.beforeEach(async ({page}, info) => {
  test.skip(info.project.name !== 'desktop', 'one run covers the behaviour; the phone layout has its own spec')
  await preparePos(page)
  await page.goto(POS_PATH)
  await openShift(page, 'main-hall', '1500')
  await page.keyboard.press('Escape')
  await expect(dialog(page)).toHaveCount(0)
})

test('a table says in its tooltip what its name says', async ({page}) => {
  await expect(table(page, 'A3')).toHaveAttribute('title', await table(page, 'A3').getAttribute('aria-label'))
})

test('an occupied table shows its details before its order, and Escape returns to the table', async ({page}) => {
  await table(page, 'A3').focus()
  await page.keyboard.press('Enter')
  await expect(dialog(page)).toContainText('Table A3')
  await expect(dialog(page).getByRole('list', {name: 'Order items'}).getByRole('listitem').first()).toBeVisible()
  await page.keyboard.press('Escape')
  await expect(dialog(page)).toHaveCount(0)
  await expect(table(page, 'A3')).toBeFocused()
  await page.keyboard.press('Enter')
  await dialog(page).locator('[data-action="table-open"]').click()
  await expect(page.locator('[data-fk="pay"]:visible')).toBeEnabled()
})

test('the bill is printed from the table and the dialog stays', async ({page}) => {
  await table(page, 'A3').click()
  await dialog(page).locator('[data-action="table-print"]').click()
  await expect(dialog(page)).toContainText('Bill printed')
  await expect(dialog(page).locator('[data-action="table-print"]')).toBeFocused()
})

test('a move started on a table comes back to the tables when cancelled', async ({page}) => {
  await table(page, 'A3').click()
  await dialog(page).locator('[data-action="table-move"]').click()
  await page.locator('[data-fk="move-cancel"]').click()
  await expect(table(page, 'A3')).toBeFocused()
})

test('a move started on a table ends on the tables, on the new table', async ({page}) => {
  await table(page, 'A3').click()
  await dialog(page).locator('[data-action="table-move"]').click()
  await table(page, 'A1').click()
  await expect(table(page, 'A1')).toBeFocused()
  await expect(table(page, 'A1')).toHaveAttribute('aria-label', /^A1, Occupied/)
  await expect(table(page, 'A3')).toHaveAttribute('aria-label', /^A3, Free/)
})

test('a table open at another POS point is shown without actions', async ({page}) => {
  await openShift(page, 'terrace', '1000')
  await page.keyboard.press('Escape')
  await table(page, 'A3').click()
  await expect(dialog(page)).toContainText('This table is open at another POS point')
  await expect(dialog(page).locator('[data-action^="table-"]')).toHaveCount(0)
})

test('a table waiting to be cleaned is marked clean from its dialog', async ({page}) => {
  await table(page, 'A10').click()
  await dialog(page).locator('[data-action="table-clean"]').click()
  await expect(dialog(page)).toHaveCount(0)
  await expect(table(page, 'A10')).toHaveAttribute('aria-label', /^A10, Free/)
})

test('the floor is a dropdown in the row of the actions, and keeps focus', async ({page}) => {
  const floor = page.getByRole('combobox', {name: 'Floor'})
  await floor.selectOption('second')
  await expect(table(page, 'B1')).toBeVisible()
  await expect(floor).toBeFocused()
  const [select, reserve] = await Promise.all([floor.boundingBox(), page.locator('[data-fk="reserve-new"]').boundingBox()])
  expect(Math.abs(select.y + select.height / 2 - (reserve.y + reserve.height / 2))).toBeLessThan(2)
  expect(select.x + select.width).toBeLessThan(reserve.x)
})

test('the legend and its key sit on the bar of the plan, and the tools say their names', async ({page}) => {
  const bar = page.locator('.pos-view .pos-canvas-frame [data-canvas-overlay]')
  await expect(bar).toContainText('Free: ')
  await expect(bar.locator('[data-keytoggle]')).toBeVisible()
  for (const name of ['Fit', 'Center', 'Full screen']) await expect(bar.getByRole('button', {name}).getByText(name)).toBeVisible()
})

test('full screen keeps the floor dropdown, and the grid leaves full screen for good', async ({page}) => {
  const fullScreen = page.locator('.pos-view .pos-canvas.is-fullscreen')
  await page.locator('.pos-view [data-canvas="fs"]').click()
  await fullScreen.locator('[data-pos-floor]').selectOption('second')
  await expect(fullScreen).toHaveCount(1)
  await page.locator('.pos-view [data-pos-table-view] button[data-value="grid"]').click()
  await page.locator('.pos-view [data-pos-table-view] button[data-value="plan"]').click()
  await expect(page.locator('.pos-view [data-canvas="fs"]')).toHaveAttribute('aria-pressed', 'false')
  await expect(fullScreen).toHaveCount(0)
})

test('a free table opens the menu', async ({page}) => {
  await table(page, 'A1').click()
  await expect(dialog(page)).toHaveCount(0)
  await expect(page.locator('.pos-view [data-action="item"]').first()).toBeVisible()
})
