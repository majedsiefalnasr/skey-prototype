import {test, expect} from '@playwright/test'
import {preparePos, openTableOrder} from './support/pos.mjs'
import {restaurantScreen} from './support/restaurant-screen.mjs'

async function openReservations(page) {
  await preparePos(page)
  await page.goto('/pos-system-management/reservations')
  await expect(page.locator('.reservations-view article[data-table]').first()).toBeVisible()
}

const screen = (page, name) => (['Reservations', 'Chef display'].includes(name) ? restaurantScreen(page, name) : page.getByRole('button', {name, exact: true}).click())
const booking = (page, table) => page.locator(`.reservations-view article[data-table="${table}"]`)
const chooseFloor = async (page, name) => {
  await page.locator('.reservations-view .canvas details:has([data-list-filter]) > summary').first().click()
  await page.locator('.reservations-view .canvas [data-list-filter]').filter({hasText: name}).click()
}
const floor = (page, name) => page.locator('.reservations-view .canvas [data-list-filter]').filter({hasText: name})
const currentFloor = page => page.locator('.reservations-view .canvas details:has([data-list-filter]) > summary')
const arrive = (page, table) => booking(page, table).locator('[data-action="arrive"]').click()
const tile = (page, name) => page.getByRole('button', {name})
const section = (page, name) => page.locator('[data-pos-sections] button').filter({hasText: name}).click()

async function openMainHall(page) {
  await screen(page, 'Point of Sale')
  await page.getByRole('button', {name: 'Continue selling'}).first().click()
}

test.beforeEach(({}, info) => test.skip(info.project.name !== 'desktop', 'moves between screens through the desktop sidebar'))

test('the page reads in English with every icon drawn', async ({page}) => {
  await openReservations(page)
  await expect(page.locator('.reservations-view .crumbs [aria-current="page"]')).toHaveText('Reservations')
  await expect(booking(page, 'A9').locator('[data-action="arrive"]')).toHaveText('Guests arrived')
  await expect(page.locator('.reservations-view [data-action="filter"]')).toHaveCount(0)
  await expect(page.locator('.reservations-view .badge')).toHaveCount(0)
  await expect(page.locator('.reservations-view')).toHaveText(/\S/, {useInnerText: true})
  await expect(page.locator('.reservations-view')).not.toHaveText(/[؀-ۿ]/, {useInnerText: true})
  const missing = await page.locator('.reservations-view use').evaluateAll(uses => uses.map(use => use.getAttribute('href')).filter(href => !document.querySelector(href)))
  expect(missing).toEqual([])
})

test('the floor filter narrows bookings and keeps the selection after returning', async ({page}) => {
  await openReservations(page)
  await expect(currentFloor(page)).toContainText('All floors')
  await chooseFloor(page, '1st floor')
  await expect(currentFloor(page)).toContainText('1st floor')
  await screen(page, 'Chef display')
  await screen(page, 'Reservations')
  await expect(currentFloor(page)).toContainText('1st floor')
  await chooseFloor(page, '2nd floor')
  await expect(currentFloor(page)).toContainText('2nd floor')
  await expect(page.locator('.reservations-view article[data-table]')).toHaveCount(1)
})

test('cancelling asks in the shell dialog and frees the table at the point of sale', async ({page}) => {
  await openReservations(page)
  await openMainHall(page)
  await expect(page.getByRole('button', {name: /^A9, Reserved/})).toBeVisible()
  await screen(page, 'Reservations')
  const dialog = page.locator('#collab-confirm')
  await booking(page, 'A9').locator('[data-action="cancel"]').click()
  await expect(dialog).toBeVisible()
  await dialog.getByRole('button', {name: 'Keep reservation'}).click()
  await expect(booking(page, 'A9')).toBeVisible()
  await booking(page, 'A9').locator('[data-action="cancel"]').click()
  await dialog.getByRole('button', {name: 'Cancel reservation'}).click()
  await expect(booking(page, 'A9')).toHaveCount(0)
  await screen(page, 'Point of Sale')
  await expect(page.getByRole('button', {name: /^A9, Free/})).toBeVisible()
})

test('keyboard focus lands on the tables screen and comes back after a redrawn dialog closes', async ({page}) => {
  await openReservations(page)
  await openMainHall(page)
  await expect(page.locator('.pos-view [data-action="reserve-new"]')).toBeFocused()
  await page.locator('.pos-view [data-pos-floor]').selectOption('first')
  const reserved = tile(page, /^A9, Reserved/)
  await reserved.focus()
  await page.keyboard.press('Enter')
  await page.locator('[data-action="reservation-cancel"]').press('Enter')
  await page.locator('[data-action="reservation-keep"]').press('Enter')
  await page.locator('[data-action="reservation-cancel"]').press('Enter')
  await page.keyboard.press('Escape')
  await expect(page.locator('[data-pos-dialog] [role="dialog"]')).toHaveCount(0)
  await expect(reserved).toBeFocused()
})

test('a booking made at the point of sale is listed', async ({page}) => {
  await openReservations(page)
  await openMainHall(page)
  await page.getByRole('button', {name: 'New reservation'}).click()
  await page.locator('#pos-res-table').selectOption({index: 1})
  await page.locator('#pos-res-name').fill('Sara Adel')
  await page.getByRole('button', {name: 'Save reservation'}).click()
  await screen(page, 'Reservations')
  await expect(page.locator('.reservations-view article[data-table]').filter({hasText: 'Sara Adel'})).toBeVisible()
})

test('guests arrived seats them in an order at the point of sale and ends the booking', async ({page}) => {
  await openReservations(page)
  await arrive(page, 'A9')
  await expect(page).toHaveURL(/\/pos-system-management\/point-of-sale$/)
  await expect(page.locator('#pos-table')).toHaveValue('A9')
  await expect(page.locator('#pos-customer')).toHaveValue('Heba Mostafa')
  await expect(page.locator('#pos-guests')).toHaveValue('6')
  await screen(page, 'Reservations')
  await expect(booking(page, 'A9')).toHaveCount(0)
  await expect(booking(page, 'B2')).toBeVisible()
})

test('leaving the seated order without an item gives the booking back', async ({page}) => {
  await openReservations(page)
  await arrive(page, 'A9')
  await section(page, 'Tables')
  await expect(tile(page, /^A9, Reserved/)).toBeVisible()
  await screen(page, 'Reservations')
  await expect(booking(page, 'A9')).toBeVisible()
})

test('guests arriving while the shift is at a shop wait for a dine-in shift', async ({page}) => {
  await openReservations(page)
  await screen(page, 'Point of Sale')
  // A cashier holds one open shift, so the seeded one is closed first.
  await page.locator('[data-fk="close-mine"]').click()
  await page.locator('[data-action="shift-transfer"]').click()
  await expect(page.locator('[data-shift-amount]')).toBeFocused()
  await page.keyboard.type('1500')
  await page.locator('[data-action="shift-review"]').click()
  await page.locator('[data-action="shift-confirm-count"]').click()
  await page.locator('[data-action="shift-close"]').click()
  await page.locator('[data-list-open-record="clothing-store"]').filter({hasText: 'Start selling'}).click()
  await expect(page.locator('[data-shift-amount]')).toBeFocused()
  await page.keyboard.type('2000')
  await page.locator('[data-action="shift-open-confirm"]').click()
  await expect(page.locator('[data-pos-strip]')).toContainText('Clothing store')
  await screen(page, 'Reservations')
  await arrive(page, 'A9')
  await expect(page.getByText('No open shift at a dine-in point')).toBeVisible()
  await screen(page, 'Reservations')
  await expect(booking(page, 'A9')).toBeVisible()
})

test('a payment already taken keeps the cashier on it and keeps the booking', async ({page}) => {
  await openReservations(page)
  await openMainHall(page)
  await openTableOrder(page, 'A3')
  await page.locator('[data-fk="pay"]:visible').click()
  await page.keyboard.press('1')
  await page.locator('#pos-pay-take').click()
  await screen(page, 'Reservations')
  await arrive(page, 'A9')
  await expect(page.getByText('Payments were taken. Finish or remove them first.')).toBeVisible()
  await expect(page.locator('#pos-pay-take')).toBeVisible()
  await screen(page, 'Reservations')
  await expect(booking(page, 'A9')).toBeVisible()
})

test('a booked table with an open order cannot take its guests yet', async ({page}) => {
  await openReservations(page)
  await openMainHall(page)
  await tile(page, /^A9, Reserved/).click()
  await page.getByRole('button', {name: 'Seat other guests'}).click()
  await screen(page, 'Reservations')
  await expect(booking(page, 'A9').locator('.badge')).toHaveText('Occupied')
  await expect(booking(page, 'A9').locator('[data-action="arrive"]')).toBeDisabled()
  await expect(booking(page, 'B2').locator('[data-action="arrive"]')).toBeEnabled()
})

test('an order without a table does not pass to the arriving guests', async ({page}) => {
  await openReservations(page)
  await openMainHall(page)
  await section(page, 'Menu')
  await page.locator('[data-action="item"]').first().click()
  const save = page.locator('[data-action="dialog-save"]')
  if (await save.isVisible()) await save.click()
  await expect(page.locator('[data-fk="pay"]:visible')).toBeEnabled()
  await screen(page, 'Reservations')
  await arrive(page, 'A9')
  await expect(page.locator('#pos-table')).toHaveValue('A9')
  await expect(page.locator('[data-fk="pay"]:visible')).toBeDisabled()
})

test('reserve table on an empty floor goes to the tables of the point of sale', async ({page}) => {
  await openReservations(page)
  for (const name of ['1st floor', '2nd floor', 'Out area']) {
    await chooseFloor(page, name)
    await expect(currentFloor(page)).toContainText(name)
  }
  await page.locator('.reservations-view').getByRole('button', {name: 'Reserve table'}).click()
  await expect(page).toHaveURL(/\/pos-system-management\/point-of-sale$/)
  await expect(page.getByRole('button', {name: 'New reservation'})).toBeFocused()
})
