import {test, expect} from '@playwright/test'
import {blockJsDelivr} from './support/browser.mjs'

// Cash Receipt Pos and Cash Payment Pos list the sample cash in / out of the shifts, read only.
async function open(page, route) {
  await blockJsDelivr(page)
  await page.goto(`/pos-system-management/${route}`)
  await expect(page.locator(`.${route}-view article[data-list-row-key]`).first()).toBeVisible()
  return page.locator(`.${route}-view`)
}

test.beforeEach(({}, info) => test.skip(!['desktop', 'mobile-touch'].includes(info.project.name), 'behaviour is the same in every appearance'))

for (const [route, title, count, first] of [
  ['cash-receipts', 'Cash Receipt Pos', 2, 'Float from the branch office'],
  ['cash-payments', 'Cash Payment Pos', 3, 'Receipt paper rolls'],
]) {
  test(`${title} lists its own movements, newest first`, async ({page}) => {
    const view = await open(page, route)
    await expect(view.locator('h1')).toHaveText(title)
    await expect(view.locator('article[data-list-row-key]')).toHaveCount(count)
    await expect(view.locator('article[data-list-row-key]').first()).toContainText(first)
    await expect(view.locator('.data-page-manage > summary')).toBeVisible()
  })
}

test('Arabic translates the heading and the sample note', async ({page}) => {
  const view = await open(page, 'cash-receipts')
  await page.locator('#rtl').evaluate(control => {
    control.checked = true
    control.dispatchEvent(new Event('change', {bubbles: true}))
  })
  await expect(view.locator('h1')).toHaveText('سند قبض نقاط البيع')
  await expect(view).toContainText('فكة من مكتب الفرع')
})
