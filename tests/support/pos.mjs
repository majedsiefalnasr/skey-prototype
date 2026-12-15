import {CURRENT_USER} from '../../concepts/app/prototype/fixtures/profile.js'

// Shared POS steps for specs and for the probes in scripts/. They wait with
// locators only, so they also run outside the Playwright test runner.

export const POS_PATH = '/pos-system-management/point-of-sale'

export const pointCard = (page, id) => page.locator(`.pos-view article[data-list-row-key="${id}"] footer button`)

// A signed-in user who already has a PIN, so opening a shift does not offer
// one. The chart library request is aborted.
export async function preparePos(page) {
  await page.route('https://cdn.jsdelivr.net/**', route => route.abort())
  await page.addInitScript(email => {
    if (!localStorage.getItem('skey-proto-accounts')) localStorage.setItem('skey-proto-accounts', JSON.stringify([{email, pinHash: 'set'}]))
  }, CURRENT_USER.email)
}

// Ends the open shifts, then opens the point with a counted float.
export async function openShift(page, id, amount = '2000') {
  await page.locator('#pos-end-shift').evaluate(element => element.click())
  await pointCard(page, id).click()
  await page.locator('[data-shift-amount]').waitFor()
  await page.keyboard.type(amount)
  await page.locator('[data-pos-dialog] [data-action="shift-open-confirm"]').click()
  await page.locator('[data-pos-strip]').waitFor()
}

// Opens the order of an occupied table: the table shows its details first. The
// table is pressed from the keyboard, as it can lie outside a phone's frame.
export async function openTableOrder(page, table) {
  await page.getByRole('button', {name: new RegExp(`^${table}, (Occupied|مشغولة)`)}).press('Enter')
  await page.locator('[data-pos-dialog] [data-action="table-open"]').click()
}

// Opens a paid order from the Orders section and returns one unit of its
// first returnable line with the first reason.
export async function startReturn(page, number) {
  await page.locator('[data-pos-sections] [data-value="orders"]').click()
  await page.locator(`.pos-view [data-list-row-key="${number}"] [data-list-open-record]`).first().click()
  await page.locator('.pos-view [data-action="return-start"]').click()
  await page.locator('[data-pos-dialog] [data-action="return-qty"][data-delta="1"]:not([disabled])').first().click()
  const reason = page.locator('[data-pos-dialog] input[type="radio"]').first()
  if (await reason.count()) await reason.check({force: true})
  await page.locator('#pos-return-confirm').click()
}

// A cell that cuts its text off still holds all of it, so a text assertion
// passes. Compare what the box shows with what it needs.
export const isCutOff = cell => cell.evaluate(el => el.scrollWidth > el.clientWidth || el.scrollHeight > el.clientHeight)
