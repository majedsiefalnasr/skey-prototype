import {test, expect} from '@playwright/test'
import {CURRENT_USER} from '../concepts/app/prototype/fixtures/profile.js'

// #101: on a phone, the pay bar of a return counts what comes back, not
// only what is sold, so a return never reads "0 items".
test.beforeEach(({}, info) => test.skip(info.project.name !== 'mobile-touch', 'a phone layout; the wording is the same in every appearance'))

async function startReturn(page, number) {
  await page.route('https://cdn.jsdelivr.net/**', route => route.abort())
  await page.addInitScript(email => {
    if (!localStorage.getItem('skey-proto-accounts')) localStorage.setItem('skey-proto-accounts', JSON.stringify([{email, pinHash: 'set'}]))
  }, CURRENT_USER.email)
  await page.goto('/pos-system-management/point-of-sale')
  await page.locator('#pos-end-shift').evaluate(element => element.click())
  await page.locator('.pos-view article[data-list-row-key="clothing-store"] footer button').click()
  await expect(page.locator('[data-shift-amount]')).toBeFocused()
  await page.keyboard.type('2000')
  await page.locator('[data-pos-dialog] [data-action="shift-open-confirm"]').click()
  await page.locator('[data-pos-sections] [data-value="orders"]').click()
  await page.locator(`.pos-view [data-list-row-key="${number}"] [data-list-open-record]`).first().click()
  await page.locator('.pos-view [data-action="return-start"]').click()
  await page.locator('[data-pos-dialog] [data-action="return-qty"][data-delta="1"]:not([disabled])').first().click()
  const reason = page.locator('[data-pos-dialog] input[type="radio"]').first()
  if (await reason.count()) await reason.check({force: true})
  await page.locator('#pos-return-confirm').click()
}

const payBarCount = page => page.locator('[data-pos-paybar] [data-action="show-order"]')

test('a return counts the returned item, and an exchange counts both', async ({page}) => {
  await startReturn(page, 1031)
  await expect(payBarCount(page)).toHaveText(/^1 returned · −/)
  await page.locator('.pos-view [data-action="item"]:not([disabled])').first().click()
  const save = page.locator('[data-pos-dialog] [data-action="dialog-save"]')
  if (await save.isVisible()) {
    for (const group of await page.locator('[data-pos-dialog] fieldset').all()) await group.locator('input:not([disabled])').first().check({force: true})
    await save.click()
  }
  await expect(payBarCount(page)).toHaveText(/^1 returned · 1 item · /)
})
