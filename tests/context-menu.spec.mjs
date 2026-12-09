import {test, expect} from '@playwright/test'
import {POS_PATH, preparePos, pointCard} from './support/pos.mjs'

// Right-click (or Shift+F10) on things outside the data lists: a shortcut to
// controls that are already on screen.
test.beforeEach(({}, info) => test.skip(info.project.name !== 'desktop', 'right-click needs a pointer'))

const menu = page => page.locator('body > [role="menu"]:not([hidden])')
const items = page => menu(page).getByRole('menuitem')

async function openTables(page) {
  await preparePos(page)
  await page.goto(POS_PATH)
  await pointCard(page, 'main-hall').click()
}

test('a table offers its order actions and Open order opens it', async ({page}) => {
  await openTables(page)
  const table = page.getByRole('button', {name: /^A3, (Occupied|مشغولة)/})
  await table.click({button: 'right'})
  await expect(items(page)).toHaveText(['Open order', 'Move to another table', 'Print bill'])
  await items(page).first().click()
  await expect(menu(page)).toHaveCount(0)
  await expect(page.locator('#pos-item-search')).toBeVisible()
})

test('Print bill from the menu keeps the tables screen and Escape closes the menu', async ({page}) => {
  await openTables(page)
  const table = page.getByRole('button', {name: /^A3, (Occupied|مشغولة)/})
  await table.click({button: 'right'})
  await page.keyboard.press('Escape')
  await expect(menu(page)).toHaveCount(0)
  await expect(table).toBeFocused()
  await table.click({button: 'right'})
  await items(page).filter({hasText: 'Print bill'}).click()
  await expect(page.locator('[data-pos-dialog] [role="dialog"]')).toHaveCount(0)
  await expect(page.locator('#pos-item-search')).toHaveCount(0)
})

test('a free table keeps the browser menu', async ({page}) => {
  await openTables(page)
  const free = page.locator('[data-action="table"].free').first()
  await free.click({button: 'right'})
  await expect(menu(page)).toHaveCount(0)
})

test('an order line offers edit, quantity and remove, and the keys reach the menu', async ({page}) => {
  await openTables(page)
  await page.getByRole('button', {name: /^A3, (Occupied|مشغولة)/}).press('Enter')
  await page.locator('[data-pos-dialog] [data-action="table-open"]').click()
  await page.locator('.pos-view [data-action="item"]:not([disabled])').first().click()
  const line = page.locator('[data-pos-line]').last()
  const quantity = line.locator('[data-action="qty"][data-delta="-1"] + span')
  await expect(quantity).toHaveText('1')
  await line.click({button: 'right'})
  await expect(items(page)).toHaveText(['Edit', 'Increase quantity', 'Decrease quantity', 'Remove'])
  await page.keyboard.press('ArrowDown')
  await page.keyboard.press('Enter')
  await expect(quantity).toHaveText('2')
  await line.click({button: 'right'})
  await items(page).filter({hasText: 'Remove'}).click()
  await expect(page.locator('[data-pos-line]')).toHaveCount(2)
})

test('a message offers its commands and Archive moves it', async ({page}) => {
  await page.goto('/help-screens/email')
  const rows = page.locator('.email-list-row')
  const before = await rows.count()
  await rows.first().click({button: 'right'})
  for (const name of ['Reply', 'Forward', 'Archive', 'Create activity', 'Delete']) await expect(items(page).filter({hasText: name})).toHaveCount(1)
  await items(page).filter({hasText: 'Archive'}).click()
  await expect(rows).toHaveCount(before - 1)
})

test('a point you sell from offers continue and close shift, and Close shift opens its dialog', async ({page}) => {
  await preparePos(page)
  await page.goto(POS_PATH)
  const card = page.locator('.pos-view article[data-list-row-key="main-hall"]')
  await card.click({button: 'right', position: {x: 20, y: 60}})
  await expect(items(page)).toHaveText(['Continue selling', 'Close shift'])
  await items(page).filter({hasText: 'Close shift'}).click()
  await expect(page.locator('[data-pos-dialog] [role="dialog"]')).toBeVisible()
})

test('a point you sell from continues from the menu', async ({page}) => {
  await preparePos(page)
  await page.goto(POS_PATH)
  await page.locator('.pos-view article[data-list-row-key="main-hall"]').click({button: 'right', position: {x: 20, y: 60}})
  await items(page).filter({hasText: 'Continue selling'}).click()
  await expect(page.locator('[data-pos-strip]')).toBeVisible()
})

test('an order offers to open it from the Orders list', async ({page}) => {
  await openTables(page)
  await page.locator('[data-value="orders"]').first().click()
  const card = page.locator('[data-data-list="posOrders"] article[data-list-row-key]').first()
  await card.click({button: 'right', position: {x: 20, y: 40}})
  const open = items(page).filter({hasText: /Open order|View bill|View order/})
  await expect(open).toHaveCount(1)
  await open.click()
  await expect(menu(page)).toHaveCount(0)
  await expect(page.locator('[data-pos-strip]')).toBeVisible()
})
