import {test, expect} from '@playwright/test'
import {blockJsDelivr} from './support/browser.mjs'

// An open dialog or side panel closes when the app language changes, the same on every screen (#180).
test.beforeEach(({}, info) => test.skip(!['desktop', 'mobile-touch'].includes(info.project.name), 'behaviour is the same in every appearance'))

async function switchToArabic(page) {
  await page.locator('#rtl').evaluate(control => {
    control.checked = true
    control.dispatchEvent(new Event('change', {bubbles: true}))
  })
}

const OPEN = /(^|\s)open(\s|$)/

for (const [route, heading] of [
  ['cash-receipts', 'سند قبض نقاط البيع'],
  ['cash-payments', 'سند صرف نقاط البيع'],
  ['return-payments', null],
]) {
  test(`${route}: the open details dialog closes on a language change`, async ({page}) => {
    await blockJsDelivr(page)
    await page.goto(`/pos-system-management/${route}`)
    const view = page.locator(`.${route}-view`)
    await view.locator('[data-action="details"]').first().click()
    await expect(view.getByRole('dialog')).toBeVisible()
    await switchToArabic(page)
    await expect(view.getByRole('dialog')).toHaveCount(0)
    if (heading) await expect(view.locator('h1')).toHaveText(heading)
  })
}

test('pos-invoice: the open details dialog closes on a language change', async ({page}) => {
  await blockJsDelivr(page)
  await page.goto('/pos-system-management/pos-invoice')
  const view = page.locator('.pos-invoice-view')
  await view.locator('[data-action="details"]').first().click()
  await expect(view.getByRole('dialog')).toBeVisible()
  await switchToArabic(page)
  await expect(view.getByRole('dialog')).toHaveCount(0)
})

test('delivery-orders: the open Not delivered dialog closes on a language change', async ({page}) => {
  await blockJsDelivr(page)
  await page.goto('/pos-system-management/follow-delivery-orders')
  const view = page.locator('.delivery-orders-view')
  await view.locator('article[data-order="1056"] [data-action="fail"]').click()
  await expect(page.locator('#delivery-failure-confirm')).toBeVisible()
  await switchToArabic(page)
  await expect(page.locator('#delivery-failure-confirm')).toHaveCount(0)
})

for (const screen of ['events', 'activities']) {
  test(`${screen}: the open New panel closes on a language change`, async ({page}) => {
    await blockJsDelivr(page)
    await page.goto(`/help-screens/${screen}`)
    if (await page.locator('#kit-hide').isVisible()) await page.locator('#kit-hide').click()
    await page.locator('[data-collab-new]').first().click()
    const panel = page.locator('#collab-panel')
    await expect(panel).toHaveClass(OPEN)
    await switchToArabic(page)
    await expect(panel).not.toHaveClass(OPEN)
  })
}
