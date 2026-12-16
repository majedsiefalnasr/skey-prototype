import {test, expect} from '@playwright/test'
import {blockJsDelivr} from './support/browser.mjs'

// POS records open read-only details from their card, and by a double-click in List view.
const SCREENS = [
  {route: 'cash-receipts', view: '.cash-receipts-view'},
  {route: 'cash-payments', view: '.cash-payments-view'},
  {route: 'return-payments', view: '.return-payments-view'},
  {route: 'pos-return', view: '.pos-return-view'},
  {route: 'sales-clearance', view: '.clearance-view'},
]

async function open(page, {route, view}, info) {
  await blockJsDelivr(page)
  await page.goto(`/pos-system-management/${route}`)
  const root = page.locator(view)
  await expect(root.locator('article[data-list-row-key]').first()).toBeVisible()
  if (info.project.use.rtl)
    await page.locator('#rtl').evaluate(control => {
      control.checked = true
      control.dispatchEvent(new Event('change', {bubbles: true}))
    })
  return root
}

const dialog = page => page.locator('[data-pos-dialog-scrim] [role="dialog"]')

async function expectReadOnly(page) {
  await expect(dialog(page)).toBeVisible()
  await expect(dialog(page).locator('input, select, textarea')).toHaveCount(0)
  await expect(dialog(page).locator('[data-action="approve"], [data-action="correct"], [data-pos-pay-refund]')).toHaveCount(0)
  const fits = await dialog(page).evaluate(box => {
    const {left, right} = box.getBoundingClientRect()
    return left >= 0 && right <= innerWidth && [...box.querySelectorAll('.dbody')].every(body => body.scrollWidth <= body.clientWidth)
  })
  expect(fits).toBe(true)
}

for (const screen of SCREENS) {
  test(`${screen.route}: the card opens read-only details and Escape returns to it`, async ({page}, info) => {
    const root = await open(page, screen, info)
    const button = root.locator('article[data-list-row-key] [data-action="details"]:visible').first()
    await button.focus()
    await page.keyboard.press('Enter')
    await expectReadOnly(page)
    await page.keyboard.press('Escape')
    await expect(dialog(page)).toHaveCount(0)
    await expect(button).toBeFocused()
  })

  test(`${screen.route}: a double-click in List view opens the same details`, async ({page, isMobile}, info) => {
    test.skip(isMobile, 'double-click needs a pointer')
    const root = await open(page, screen, info)
    await root.locator('details:has([data-list-view]) > summary').click()
    await root.locator('[data-list-view="list"]').click()
    await root.locator('tbody tr[data-list-row-key] td').nth(1).dblclick()
    await expectReadOnly(page)
    await expect(page.locator('#collab-confirm')).toBeHidden()
  })
}

test('printing from the details prints the receipt alone and leaves the dialog working', async ({page}, info) => {
  await page.addInitScript(() => {
    window.print = () => {
      window.__sheet = document.querySelector('.pos-print-sheet')?.textContent ?? ''
    }
  })
  const root = await open(page, {route: 'pos-return', view: '.pos-return-view'}, info)
  const button = root.locator('article[data-list-row-key] [data-action="details"]').first()
  await button.click()
  await dialog(page).locator('.dfoot [data-action="print-return"]').click()
  const sheet = await page.evaluate(() => window.__sheet)
  expect(sheet).not.toBe('')
  expect(sheet).not.toContain(await dialog(page).locator('.dfoot [data-action="dialog-close"]').textContent())
  await page.evaluate(() => window.dispatchEvent(new Event('afterprint')))
  await page.keyboard.press('Escape')
  await expect(dialog(page)).toHaveCount(0)
})

for (const [route, view, status] of [['return-payments', '.return-payments-view', 'Paid'], ['sales-clearance', '.clearance-view', 'Cleared']]) {
  test(`${route}: the row menu of a ${status.toLowerCase()} record opens its details`, async ({page}, info) => {
    test.skip(info.project.name !== 'desktop', 'the row menu is the same in every appearance')
    const root = await open(page, {route, view}, info)
    await root.locator('details:has([data-list-view]) > summary').click()
    await root.locator('[data-list-view="list"]').click()
    await root.locator('tbody tr').filter({hasText: status}).locator('.data-row-menu > summary').first().click()
    await page.getByRole('menuitem', {name: 'Details'}).click()
    await expectReadOnly(page)
  })
}
