import {test, expect} from '@playwright/test'
import {POS_PATH, openShift, preparePos, startReturn} from './support/pos.mjs'

// #101: on a phone, the pay bar of a return counts what comes back, not
// only what is sold, so a return never reads "0 items".
test.beforeEach(({}, info) => test.skip(info.project.name !== 'mobile-touch', 'a phone layout; the wording is the same in every appearance'))

const payBarCount = page => page.locator('[data-pos-paybar] [data-action="show-order"]')

test('a return counts the returned item, and an exchange counts both', async ({page}) => {
  await preparePos(page)
  await page.goto(POS_PATH)
  await openShift(page, 'clothing-store')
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
