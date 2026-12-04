import {test, expect} from '@playwright/test'
import {CURRENT_USER} from '../concepts/app/prototype/fixtures/profile.js'

async function prepare(page) {
  await page.route('https://cdn.jsdelivr.net/**', route => route.abort())
  // A user who already has a PIN is not offered one on opening a shift.
  await page.addInitScript(email => {
    if (!localStorage.getItem('skey-proto-accounts')) localStorage.setItem('skey-proto-accounts', JSON.stringify([{email, pinHash: 'set'}]))
  }, CURRENT_USER.email)
}

async function openMainHall(page) {
  await prepare(page)
  await page.goto('/pos-system-management/point-of-sale')
  await card(page, 'main-hall').click()
  await page.getByRole('button', {name: /^A3, Occupied/}).click()
  await expect(page.locator('[data-fk="pay"]:visible')).toBeVisible()
}

const card = (page, id) => page.locator(`.pos-view article[data-list-row-key="${id}"] footer button`)
const dialog = page => page.locator('[data-pos-dialog] [role="dialog"]')
const screen = (page, name) => page.getByRole('button', {name, exact: true}).click()
const toasts = page => page.locator('.toastwrap')
const control = (page, id, checked) =>
  page.locator(`#${id}`).evaluate((element, next) => {
    if (next === undefined) element.click()
    else {
      element.checked = next
      element.dispatchEvent(new Event('change', {bubbles: true}))
    }
  }, checked)

async function typeOnKeypad(page, action, text) {
  for (const key of text) await page.locator(`[data-pos-dialog] [data-action="${action}"][data-key="${key}"], .pos-view [data-action="${action}"][data-key="${key}"]`).first().click()
}

async function openCashDialog(page) {
  await page.locator('.pos-view [data-fk="more"]').click()
  await page.getByRole('menuitem', {name: 'Cash in / out'}).click()
  await expect(dialog(page)).toBeVisible()
}

// Opens the clothing store with the count that matches the last closing.
async function openClothingStore(page) {
  await prepare(page)
  await page.goto('/pos-system-management/point-of-sale')
  await control(page, 'pos-end-shift')
  await card(page, 'clothing-store').click()
  await expect(page.locator('[data-shift-amount]')).toBeFocused()
  await page.keyboard.type('2000')
  await page.locator('[data-pos-dialog] [data-action="shift-open-confirm"]').click()
  await expect(page.locator('[data-pos-strip]')).toContainText('Clothing store')
}

async function sellFirstItem(page) {
  await page.locator('.pos-view [data-action="item"]:not([disabled])').first().click()
  const save = page.locator('[data-pos-dialog] [data-action="dialog-save"]')
  if (await save.isVisible()) {
    for (const group of await page.locator('[data-pos-dialog] fieldset').all()) await group.locator('input:not([disabled])').first().check({force: true})
    await save.click()
  }
  await page.locator('[data-action="pay"]:visible').first().click()
  await expect(page.locator('#pos-pay-take')).toBeVisible()
}

async function returnOrder(page, number) {
  await page.locator('[data-pos-sections] [data-value="orders"]').click()
  await page.locator(`.pos-view [data-list-row-key="${number}"] [data-list-open-record]`).first().click()
  await page.locator('.pos-view [data-action="return-start"]').click()
  await page.locator('[data-pos-dialog] [data-action="return-qty"][data-delta="1"]:not([disabled])').first().click()
  const reason = page.locator('[data-pos-dialog] input[type="radio"]').first()
  if (await reason.count()) await reason.check({force: true})
  await page.locator('#pos-return-confirm').click()
  await page.locator('[data-action="pay"]:visible').first().click()
  await expect(page.locator('#pos-pay-take')).toBeVisible()
}

test.beforeEach(({}, info) => test.skip(!['desktop', 'mobile-touch'].includes(info.project.name), 'behaviour is the same in every appearance'))

test('cash in and out needs an amount and a reason, and says what it did', async ({page}, info) => {
  await openMainHall(page)
  await openCashDialog(page)
  const save = page.locator('#pos-cash-save')
  await expect(save).toBeDisabled()
  await page.locator('[data-pos-cash-type] [data-value="out"]').click()
  if (info.project.name === 'desktop') await page.locator('#pos-cash-amount').fill('250')
  else await typeOnKeypad(page, 'cash-key', '250')
  await expect(save).toBeDisabled()
  await page.locator('input[name="pos-cash-reason"][value="other"]').check()
  await expect(save).toBeDisabled()
  await page.locator('#pos-cash-note').fill('Taxi for the delivery')
  await expect(save).toBeEnabled()
  await save.click()
  await expect(dialog(page)).toHaveCount(0)
  await expect(toasts(page)).toContainText('Cash taken out of the drawer')
  await expect(toasts(page)).toContainText('Taxi for the delivery')
  await expect(page.locator('.pos-view [data-fk="more"]')).toBeFocused()
})

test('cash in and out is off for a cashier without permission', async ({page}) => {
  await openMainHall(page)
  await control(page, 'pos-cash-denied', true)
  await page.locator('.pos-view [data-fk="more"]').click()
  const item = page.getByRole('menuitem', {name: 'Cash in / out'})
  await expect(item).toHaveAttribute('aria-disabled', 'true')
  await expect(page.locator('#pos-cash-denied-reason')).toHaveText('Needs your branch manager’s permission')
  await item.click({force: true})
  await expect(dialog(page)).toHaveCount(0)
})

test('a new customer needs a name and a mobile number, and a used number is warned about', async ({page}) => {
  await openMainHall(page)
  await page.locator('.pos-view [data-action="customer-new"]:visible').click()
  await page.locator('#pos-customer-save').click()
  await expect(page.locator('#pos-customer-name')).toBeFocused()
  await page.locator('#pos-customer-name').fill('Sara Adel')
  await page.locator('#pos-customer-mobile').fill('0100 765 4321')
  await expect(dialog(page)).toContainText('Ahmed Samir already has this mobile number.')
  await expect(page.locator('#pos-customer-save')).toHaveText('Save anyway')
  await page.locator('#pos-customer-mobile').fill('0122 000 1111')
  await expect(dialog(page)).not.toContainText('already has this mobile number')
  await page.locator('#pos-customer-save').click()
  await expect(dialog(page)).toHaveCount(0)
  await expect(page.locator('#pos-customer option:checked')).toHaveText('Sara Adel')
  await expect(toasts(page)).toContainText('Customer added')
})

test('a credit receipt pays part of a sale at a shop', async ({page}, info) => {
  test.skip(info.project.name !== 'desktop', 'the keypad flow is the same')
  await openClothingStore(page)
  await sellFirstItem(page)
  await page.locator('#pos-method-credit').click()
  await page.locator('#pos-credit-code').fill('111111111111')
  await page.locator('#pos-pay-take').click()
  await expect(page.locator('[data-pos-pay-error]')).toContainText('No credit receipt has the code 111111111111.')
  await control(page, 'pos-scan-credit')
  const panel = page.locator('.pos-view [role="status"]').filter({hasText: 'Left on the receipt'})
  await expect(panel).toContainText('300.00 EGP')
  await page.locator('#pos-pay-take').click()
  await expect(page.locator('#pos-pay-take')).toBeVisible()
  await expect(page.locator('.pos-view')).toContainText('remaining')
  await page.locator('#pos-pay-take').click()
  await expect(page.locator('#pos-new-order')).toBeVisible()
  await expect(page.locator('.pos-view')).toContainText('Credit receipt')
})

test('a refund paid later is listed, paid once from an open shift and never offline', async ({page}, info) => {
  test.skip(info.project.name !== 'desktop', 'moves between screens through the desktop sidebar')
  await openClothingStore(page)
  await returnOrder(page, 1031)
  await page.locator('[data-pos-refund-cash] [data-value="later"]').click()
  await expect(page.locator('#pos-pay-take')).toBeDisabled()
  await page.locator('input[name="pos-defer-reason"][value="no-cash"]').check()
  await expect(page.locator('#pos-pay-take')).toHaveText('Pay cash later')
  await page.locator('#pos-pay-take').click()
  await expect(page.locator('#pos-new-order')).toBeVisible()
  await expect(toasts(page)).toContainText('Return saved')
  await screen(page, 'Cash payment for returns')
  const refunds = page.locator('.return-payments-view article')
  await expect(refunds.first()).toHaveAttribute('data-pos-status', 'due')
  await expect(refunds.filter({hasText: 'Heba Mostafa'})).toContainText('650.00 EGP')
  await control(page, 'pos-offline', true)
  await expect(page.locator('#pos-refunds-blocked')).toContainText('needs a connection')
  await expect(refunds.first().locator('[data-pos-pay-refund]')).toBeDisabled()
  await control(page, 'pos-offline', false)
  await refunds.filter({hasText: 'Heba Mostafa'}).locator('[data-pos-pay-refund]').click()
  const confirm = page.locator('#collab-confirm')
  await expect(confirm).toContainText('Give 650.00 EGP in cash to Heba Mostafa')
  await confirm.getByRole('button', {name: 'Pay in cash'}).click()
  await expect(refunds.filter({hasText: 'Heba Mostafa'})).toHaveAttribute('data-pos-status', 'paid')
  await expect(toasts(page)).toContainText('Refund paid')
  await expect(refunds.filter({hasText: 'Heba Mostafa'}).locator('[data-pos-pay-refund]')).toHaveCount(0)
})

test('a refund as a credit receipt gives a code, and nothing is paid without a shift', async ({page}, info) => {
  test.skip(info.project.name !== 'desktop', 'moves between screens through the desktop sidebar')
  await openClothingStore(page)
  await returnOrder(page, 1033)
  await page.locator('[data-pos-refund-as] [data-value="credit"]').click()
  await expect(page.locator('#pos-pay-take')).toHaveText('Give credit receipt')
  await page.locator('#pos-pay-take').click()
  await expect(page.locator('[data-pos-issued-code]')).toHaveText(/^\d{12}$/)
  await control(page, 'pos-end-shift')
  await screen(page, 'Cash payment for returns')
  await expect(page.locator('#pos-refunds-blocked')).toContainText('Start a shift to pay refunds.')
  await expect(page.locator('.return-payments-view [data-pos-pay-refund]').first()).toBeDisabled()
})
