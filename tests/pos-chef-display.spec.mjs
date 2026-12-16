import {test, expect} from '@playwright/test'
import {CURRENT_USER} from '../concepts/app/prototype/fixtures/profile.js'
import {preparePos, openTableOrder, isCutOff} from './support/pos.mjs'
import {restaurantScreen} from './support/restaurant-screen.mjs'
import {blockJsDelivr} from './support/browser.mjs'

async function openKitchen(page) {
  await blockJsDelivr(page)
  await page.goto('/pos-system-management/kitchen')
  await expect(page.locator('.kitchen-view article').first()).toBeVisible()
}

async function openTable(page) {
  await preparePos(page)
  await page.goto('/pos-system-management/point-of-sale')
  await page.locator('.pos-view article[data-list-row-key="main-hall"] footer button').click()
  await openTableOrder(page, 'A3')
  await expect(page.locator('[data-fk="pay"]:visible')).toBeVisible()
}

const card = (page, number) => page.locator(`.kitchen-view article[data-order="${number}"]`)
// Each station tab ends with the count of its orders ("Grill1"), so allow trailing digits.
const station = (page, name) => page.getByRole('group', {name: 'Station'}).getByRole('button', {name: new RegExp(`^${name}\\d*$`)})
const lines = page => page.locator('.pos-view [data-pos-line]')
const dialog = page => page.locator('[data-pos-dialog] [role="dialog"]')

async function cancelSentLine(page) {
  await lines(page).first().locator('[data-action="remove"]').click()
  await expect(dialog(page)).toBeVisible()
  await page.locator('input[name="pos-void-reason"][value="changed-mind"]').check()
  await page.locator('#pos-void-confirm').click()
  await expect(dialog(page)).toHaveCount(0)
}

test.beforeEach(({}, info) => test.skip(!['desktop', 'mobile-touch'].includes(info.project.name), 'behaviour is the same in every appearance'))

test('full screen keeps the keyboard out of the covered app shell', async ({page}, info) => {
  test.skip(info.project.name !== 'desktop', 'a physical keyboard')
  await openKitchen(page)
  const full = page.locator('.kitchen-view [data-action="fullscreen"]')
  await full.press('Enter')
  await expect(page.locator('.gtop')).toHaveJSProperty('inert', true)
  await expect(page.locator('.side')).toHaveJSProperty('inert', true)
  await full.press('Enter')
  await expect(page.locator('.gtop')).toHaveJSProperty('inert', false)
  // The point chooser has no full screen: it is offered inside a point.
  await openTable(page)
  await page.locator('.pos-view [data-action="fullscreen"]:visible').press('Enter')
  await expect(page.locator('.side')).toHaveJSProperty('inert', true)
  await page.goBack()
  await expect(page.locator('.side')).toHaveJSProperty('inert', false)
})

test('a station sees only its own lines, and only the orders that have some', async ({page}) => {
  await openKitchen(page)
  await expect(card(page, 1041)).toBeVisible()
  await expect(card(page, 1042)).toBeVisible()
  await expect(station(page, 'All stations')).toHaveAttribute('aria-pressed', 'true')

  await station(page, 'Grill').click()
  await expect(station(page, 'Grill')).toHaveAttribute('aria-pressed', 'true')
  await expect(card(page, 1042)).toHaveCount(0)
  await expect(card(page, 1041).locator('li[data-line-key]')).toHaveCount(1)
  await expect(card(page, 1041)).toContainText('Kofta')
  await expect(card(page, 1041)).not.toContainText('Lemon mint')

  await station(page, 'Drinks').click()
  await expect(card(page, 1041).locator('li[data-line-key]')).toHaveCount(1)
  await expect(card(page, 1041)).toContainText('Lemon mint')
  await expect(card(page, 1042).locator('li[data-line-key]')).toHaveCount(1)
  await expect(card(page, 1042)).toContainText('Tea')
})

test('Mark ready at a station marks only the lines that station shows', async ({page}) => {
  await openKitchen(page)
  await station(page, 'Grill').click()
  await card(page, 1041).locator('[data-action="ready-order"]').click()
  await expect(card(page, 1041).locator('.badge').first()).toHaveText('Ready')
  await station(page, 'All stations').click()
  await expect(card(page, 1041).locator('li').nth(0).locator('.badge')).toHaveText('Ready')
  await expect(card(page, 1041).locator('li').nth(1).locator('.badge')).toHaveText('Pending')
  await expect(card(page, 1041).locator('header .badge').first()).toHaveText('Pending')
})

test('choosing a station from the keyboard keeps focus on it', async ({page}) => {
  await openKitchen(page)
  const drinks = station(page, 'Drinks')
  await drinks.focus()
  await page.keyboard.press('Enter')
  await expect(drinks).toHaveAttribute('aria-pressed', 'true')
  await expect(drinks).toBeFocused()
})

async function chooseView(page, view) {
  const option = page.locator(`.kitchen-view [data-list-view="${view}"]`)
  await option.locator('xpath=ancestor::details/summary').click()
  await option.click()
}

const listRow = (page, number) => page.locator(`.kitchen-view tr[data-list-row-key="${number}"]`)
const boardCard = (page, number) => page.locator(`.kitchen-view .data-kanban-card[data-list-row-key="${number}"]`)

test('the list and the board show item options, kitchen notes and cancelled items', async ({page}, info) => {
  test.skip(info.project.name !== 'desktop', 'moves to the kitchen through the desktop sidebar')
  await openTable(page)
  await page.locator('.pos-view [data-action="item"]', {hasText: 'Kofta'}).click()
  // One unbroken word wider than the cell: wrapping at spaces alone would cut it.
  await page.locator('#pos-item-note').fill(`No onions ${'extrasauce'.repeat(6)}`)
  await page.locator('[data-pos-dialog] [data-action="dialog-save"]').click()
  await page.locator('#pos-send-kitchen').click()
  await cancelSentLine(page)
  await restaurantScreen(page, 'Chef display')

  await chooseView(page, 'list')
  const row = listRow(page, 1041)
  const background = () => row.evaluate(el => getComputedStyle(el).backgroundColor)
  const resting = await background()
  await row.hover()
  await expect.poll(background).not.toBe(resting)
  await expect(row).toContainText('2× Lemon mint · Large')
  await expect(row).toContainText('1× Kofta · Regular · Kitchen note: No onions')
  await expect(row).toContainText('Cancelled: 2× Kofta · Customer changed their mind')
  const itemsCell = row.locator('td[data-col="itemsLabel"]')
  for (const size of [{width: 1440, height: 900}, {width: 390, height: 844}]) {
    await page.setViewportSize(size)
    await expect.poll(() => isCutOff(itemsCell)).toBe(false)
    await expect(itemsCell).toHaveCSS('white-space', 'normal')
    // On a phone the table scrolls sideways instead of squeezing these details.
    expect((await itemsCell.boundingBox()).width).toBeGreaterThanOrEqual(200)
    if (size.width === 390) {
      const table = itemsCell.locator('xpath=ancestor::table')
      expect(await table.evaluate(el => el.parentElement.scrollWidth > el.parentElement.clientWidth)).toBe(true)
    }
  }
  await expect(row.locator('td[data-col="place"]')).toHaveCSS('white-space', 'nowrap')
  await page.setViewportSize({width: 1440, height: 900})

  await chooseView(page, 'kanban')
  const board = boardCard(page, 1041)
  await expect(board).toContainText('Lemon mint · Large')
  await expect(board).toContainText('Kofta · Regular')
  await expect(board).toContainText('Kitchen note: No onions')
  await expect(board).toContainText('Cancelled: 2× Kofta')
  await expect(board).toContainText('Customer changed their mind')
})

test('the list and the board say who cancelled a whole order and why', async ({page}, info) => {
  test.skip(info.project.name !== 'desktop', 'moves to the kitchen through the desktop sidebar')
  await openTable(page)
  await page.locator('[data-action="cancel-order"]:visible').first().click()
  await page.locator('input[name="pos-cancel-reason"][value="changed-mind"]').check()
  await page.locator('#pos-cancel-confirm').click()
  await restaurantScreen(page, 'Chef display')

  for (const [view, order] of [['list', listRow], ['kanban', boardCard]]) {
    await chooseView(page, view)
    await expect(order(page, 1041)).toContainText(`by ${CURRENT_USER.name} · Customer changed their mind`)
  }
})

test('a cancelled order shows a notice with who and why, and Got it removes it',async ({page}, info) => {
  test.skip(info.project.name !== 'desktop', 'moves to the kitchen through the desktop sidebar')
  await openTable(page)
  await page.locator('[data-action="cancel-order"]:visible').first().click()
  await page.locator('input[name="pos-cancel-reason"][value="changed-mind"]').check()
  await page.locator('#pos-cancel-confirm').click()
  await restaurantScreen(page, 'Chef display')

  const notice = card(page, 1041)
  await expect(notice).toHaveAttribute('data-cancelled', '')
  await expect(notice).toContainText('Cancelled')
  await expect(notice).toContainText(`by ${CURRENT_USER.name}`)
  await expect(notice).toContainText('Customer changed their mind')
  await expect(notice.locator('li[data-line-key]')).toHaveCount(2)
  await expect(notice.locator('li[data-line-key]').first()).toHaveClass(/line-through/)
  await expect(notice.locator('[data-action="advance-line"]')).toHaveCount(0)
  await expect(page.locator('.kitchen-view article').first()).toHaveAttribute('data-order', '1041')

  await notice.getByRole('button', {name: /Got it/}).click()
  await expect(notice).toHaveCount(0)
  await expect(page.locator('[data-kitchen-live]')).toHaveText('Cancellation of order #1041 acknowledged')
  await expect(card(page, 1042)).toBeVisible()
})

test('an order whose sent items were all cancelled is cancelled, and the kitchen is told', async ({page}, info) => {
  test.skip(info.project.name !== 'desktop', 'moves to the kitchen through the desktop sidebar')
  const errors = []
  page.on('pageerror', error => errors.push(error.message))
  await openTable(page)
  await cancelSentLine(page)
  await cancelSentLine(page)
  await expect(lines(page)).toHaveCount(0)
  await restaurantScreen(page, 'Chef display')

  const notice = card(page, 1041)
  await expect(notice).toHaveAttribute('data-cancelled', '')
  await expect(notice).toContainText('Cancelled: 2× Kofta · Customer changed their mind')
  await expect(notice).toContainText('Cancelled: 2× Lemon mint · Customer changed their mind')
  await expect(notice.locator('li[data-line-key]')).toHaveCount(0)

  await page.getByRole('button', {name: 'Point of Sale', exact: true}).click()
  await expect(page.locator('.pos-view')).toBeVisible()
  await expect(page.locator('.pos-view [data-pos-line]')).toHaveCount(0)
  expect(errors).toEqual([])
})
