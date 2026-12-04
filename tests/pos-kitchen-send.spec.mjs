import {test, expect} from '@playwright/test'
import {CURRENT_USER} from '../concepts/app/prototype/fixtures/profile.js'
import {restaurantScreen} from './support/restaurant-screen.mjs'

async function openTable(page) {
  await page.route('https://cdn.jsdelivr.net/**', route => route.abort())
  await page.addInitScript(email => {
    if (!localStorage.getItem('skey-proto-accounts')) localStorage.setItem('skey-proto-accounts', JSON.stringify([{email, pinHash: 'set'}]))
  }, CURRENT_USER.email)
  await page.goto('/pos-system-management/point-of-sale')
  await page.locator('.pos-view article[data-list-row-key="main-hall"] footer button').click()
  await page.getByRole('button', {name: /^A3, Occupied/}).click()
  await expect(page.locator('[data-fk="pay"]:visible')).toBeVisible()
}

async function addFirstItem(page) {
  await page.locator('.pos-view [data-action="item"]:not([disabled])').first().click()
  const save = page.locator('[data-pos-dialog] [data-action="dialog-save"]')
  if (await save.isVisible()) {
    for (const group of await page.locator('[data-pos-dialog] fieldset').all()) await group.locator('input:not([disabled])').first().check({force: true})
    await save.click()
  }
}

const send = page => page.locator('#pos-send-kitchen')
const lines = page => page.locator('.pos-view [data-pos-line]')
const dialog = page => page.locator('[data-pos-dialog] [role="dialog"]')
const toasts = page => page.locator('.toastwrap')

test.beforeEach(({}, info) => test.skip(!['desktop', 'mobile-touch'].includes(info.project.name), 'behaviour is the same in every appearance'))

test('items already sent show their kitchen status, and there is nothing new to send', async ({page}) => {
  await openTable(page)
  await expect(send(page)).toBeDisabled()
  await expect(send(page)).toHaveText('All sent to the kitchen')
  await expect(lines(page).first()).toContainText('Sent')
  await expect(lines(page).first().locator('[data-action="edit-line"]')).toHaveCount(0)
})

test('a new item waits to be sent, and Send takes only that item', async ({page}) => {
  await openTable(page)
  const before = await lines(page).count()
  await addFirstItem(page)
  await expect(lines(page)).toHaveCount(before + 1)
  await expect(send(page)).toBeEnabled()
  await expect(send(page)).toHaveText('Send to kitchen · 1')
  await send(page).click()
  await expect(toasts(page)).toContainText('Sent to the kitchen')
  await expect(send(page)).toBeDisabled()
  await expect(send(page)).toHaveText('All sent to the kitchen')
})

test('removing an item that was not sent is not asked about', async ({page}) => {
  await openTable(page)
  const before = await lines(page).count()
  await addFirstItem(page)
  await lines(page).last().locator('[data-action="remove"]').click()
  await expect(dialog(page)).toHaveCount(0)
  await expect(lines(page)).toHaveCount(before)
  await expect(toasts(page)).toContainText('Item removed')
})

test('cancelling a sent item needs a reason, and the order screen and kitchen show it', async ({page}, info) => {
  await openTable(page)
  await lines(page).first().locator('[data-action="remove"]').click()
  await expect(dialog(page)).toBeVisible()
  const confirm = page.locator('#pos-void-confirm')
  await expect(confirm).toBeDisabled()
  await page.locator('input[name="pos-void-reason"][value="other"]').check()
  await expect(confirm).toBeDisabled()
  await page.locator('#pos-void-note').fill('Out of rice')
  await expect(confirm).toBeEnabled()
  await confirm.click()
  await expect(dialog(page)).toHaveCount(0)
  await expect(toasts(page)).toContainText('Item cancelled')
  await expect(lines(page)).toHaveCount(1)
  test.skip(info.project.name !== 'desktop', 'moves to the kitchen through the desktop sidebar')
  await restaurantScreen(page, 'Chef display')
  const card = page.locator('.kitchen-view article[data-order="1041"]')
  await expect(card).toContainText('Cancelled: 2× Kofta · Out of rice')
  await expect(card.locator('li[data-line-key]')).toHaveCount(1)
})

test('lowering a sent item below what was sent asks, and keeps what the kitchen has', async ({page}) => {
  await openTable(page)
  const first = lines(page).first()
  await first.locator('[data-action="qty"][data-delta="-1"]').click()
  await expect(dialog(page)).toBeVisible()
  await page.locator('input[name="pos-void-reason"][value="changed-mind"]').check()
  await page.locator('#pos-void-confirm').click()
  await expect(dialog(page)).toHaveCount(0)
  await expect(first).toContainText('1')
  await expect(send(page)).toHaveText('All sent to the kitchen')
})

test('the kitchen sees only what was sent', async ({page}, info) => {
  test.skip(info.project.name !== 'desktop', 'moves to the kitchen through the desktop sidebar')
  await openTable(page)
  await addFirstItem(page)
  await restaurantScreen(page, 'Chef display')
  const card = page.locator('.kitchen-view article[data-order="1041"]')
  await expect(card.locator('li[data-line-key]')).toHaveCount(2)
  await expect(card).not.toContainText('Total')
})

test('Pay sends what is left, so nothing is paid for and never cooked', async ({page}) => {
  await openTable(page)
  await addFirstItem(page)
  await expect(send(page)).toHaveText('Send to kitchen · 1')
  await page.locator('[data-action="pay"]:visible').first().click()
  await expect(page.locator('#pos-pay-take')).toBeVisible()
  await page.locator('[data-action="back-order"]').first().click()
  await expect(send(page)).toHaveText('All sent to the kitchen')
})
