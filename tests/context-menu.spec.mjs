import {test, expect} from '@playwright/test'
import {POS_PATH, preparePos, pointCard} from './support/pos.mjs'
import {boot, openSurface} from './support/browser.mjs'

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

test('an activity card offers the commands of its menu and Edit opens it', async ({page}) => {
  await page.goto('/help-screens/activities')
  const card = page.locator('[data-card-id]').first()
  await card.locator('[data-card-open]').click({button: 'right'})
  await expect(items(page).filter({hasText: /^Edit$/})).toHaveCount(1)
  await expect(items(page).filter({hasText: 'Delete'})).toHaveCount(1)
  await items(page).filter({hasText: /^Edit$/}).click()
  await expect(page.locator('#activity-notes')).toBeVisible()
})

test('a notification offers its row buttons and Pin pins it', async ({page}) => {
  await page.goto('/help-screens/notifications')
  const rows = page.locator('#notifications-list-canvas [data-list-row-key]')
  const row = rows.first()
  const key = await row.getAttribute('data-list-row-key')
  await row.click({button: 'right', position: {x: 200, y: 10}})
  await expect(items(page).filter({hasText: /Pin notification/})).toHaveCount(1)
  await items(page).filter({hasText: /Pin notification/}).click()
  await expect(page.locator(`#notifications-list-canvas [data-notification-id="${key}"][data-notification-action="pin"]`).first()).toHaveAttribute('aria-pressed', 'true')
})

test('a node of the geography flow offers its toolbar commands and Focus applies', async ({page}) => {
  await boot(page, process.env.PARITY_URL ?? 'http://127.0.0.1:4173')
  await openSurface(page, 'geo-record')
  if (!(await page.locator('[data-geo-view="flow"]').isVisible())) {
    await page.locator('[data-geo-tree-collapse]').click()
    await expect(page.locator('#geo-hierarchy-scrim')).toHaveClass(/open/)
  }
  await page.locator('[data-geo-view="flow"]').click()
  // The flow centres itself with a scroll animation, and a scroll closes the menu.
  const viewport = page.locator('.geo-flow-viewport').first()
  let before = -1
  await expect.poll(async () => {
    const now = await viewport.evaluate(element => element.scrollLeft + element.scrollTop)
    const settled = now === before
    before = now
    return settled
  }).toBe(true)
  const node = page.locator('#geo-flow-canvas .geo-flow-node-group').first()
  await node.locator('.geo-flow-node').click({button: 'right'})
  await expect(items(page)).toHaveText(['Modify', 'Focus this tree', 'New child location', 'Delete this tree'])
  await items(page).filter({hasText: 'Focus this tree'}).click()
  await expect(page.locator('[data-geo-flow-unfocus]').first()).toBeVisible()
})

test('an application session offers Revoke and it opens the reason dialog', async ({page}) => {
  await boot(page, process.env.PARITY_URL ?? 'http://127.0.0.1:4173')
  await page.locator('.avatar-btn').click()
  await page.locator('.organization-menu[data-organization-section="overview"]').click()
  await page.locator('[data-organization-section="application-sessions"]').click()
  const row = page.locator('#organization-app-sessions-canvas [data-list-row-key="app-2"]')
  await row.locator('td').first().click({button: 'right'})
  await expect(items(page).filter({hasText: /Revoke/})).toHaveCount(1)
  await items(page).filter({hasText: /Revoke/}).click()
  await expect(page.locator('#organization-session-dialog')).toHaveClass(/open/)
})
