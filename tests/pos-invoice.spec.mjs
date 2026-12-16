import {test, expect} from '@playwright/test'
import {blockJsDelivr} from './support/browser.mjs'

// POS Invoice is a read-only list of the paid sales of the POS points.
async function openInvoices(page) {
  await blockJsDelivr(page)
  await page.addInitScript(() => {
    window.__printed = 0
    window.__sheet = ''
    window.print = () => {
      window.__printed += 1
      window.__sheet = document.querySelector('.pos-print-sheet')?.textContent ?? ''
    }
  })
  await page.goto('/pos-system-management/pos-invoice')
  await expect(page.locator('.pos-invoice-view h1')).toContainText('POS Invoice')
  await expect(page.locator('.pos-invoice-view article[data-list-row-key]').first()).toBeVisible()
}

const view = page => page.locator('.pos-invoice-view')
const card = (page, number) => view(page).locator(`article[data-order="${number}"]`)

test('the paid sales are listed, and a returned one says so', async ({page}) => {
  await openInvoices(page)
  await expect(view(page).locator('.crumbs [aria-current="page"]')).toHaveText('POS Invoice')
  await expect(view(page).locator('article[data-list-row-key]')).toHaveCount(9)
  await expect(card(page, 1003)).toContainText('Invoice #1003')
  await expect(card(page, 1003)).toContainText('Returned')
  await expect(card(page, 1020)).not.toContainText('Returned')
  // A return has its own screen: it is not an invoice here.
  await expect(card(page, 1011)).toHaveCount(0)
})

test('Details opens the invoice and Escape closes it', async ({page}) => {
  await openInvoices(page)
  await card(page, 1031).locator('[data-action="details"]').click()
  const dialog = view(page).locator('[role="dialog"]')
  await expect(dialog).toContainText('Invoice #1031')
  await expect(dialog).toContainText('VAT 14% included')
  await expect(dialog).toContainText('1,150.00 EGP')
  await page.keyboard.press('Escape')
  await expect(dialog).toHaveCount(0)
  await expect(card(page, 1031).locator('[data-action="details"]')).toBeFocused()
})

test('a double-click on an invoice row in List view opens its details', async ({page}, info) => {
  test.skip(info.project.name !== 'desktop', 'view switching is the same in every appearance')
  await openInvoices(page)
  await view(page).locator('details:has([data-list-view]) > summary').click()
  await view(page).locator('[data-list-view="list"]').click()
  await view(page).locator('tbody tr[data-list-row-key="1031"] td').nth(1).dblclick()
  await expect(view(page).locator('[role="dialog"]')).toContainText('Invoice #1031')
})

test('Print invoice prints that invoice alone and clears the sheet', async ({page}) => {
  await openInvoices(page)
  await card(page, 1033).locator('[data-action="print-invoice"]').click()
  expect(await page.evaluate(() => window.__printed)).toBe(1)
  const sheet = await page.evaluate(() => window.__sheet)
  expect(sheet).toContain('Invoice #1033')
  expect(sheet).not.toContain('Invoice #1031')
  await page.evaluate(() => window.dispatchEvent(new Event('afterprint')))
  await expect(page.locator('.pos-print-sheet')).toHaveCount(0)
})

test('the list shows the same invoices, with both actions in the row menu', async ({page}, info) => {
  test.skip(info.project.name !== 'desktop', 'view switching is the same in every appearance')
  await openInvoices(page)
  await view(page).locator('details:has([data-list-view]) > summary').click()
  await view(page).locator('[data-list-view="list"]').click()
  await expect(view(page).locator('tbody tr')).toHaveCount(9)
  await expect(view(page).locator('tbody .data-row-menu > summary')).toHaveCount(9)
  const row = view(page).locator('tbody tr[data-list-row-key="1031"]')
  const menu = row.locator('.data-row-menu > summary')
  await menu.click()
  await page.getByRole('menuitem', {name: 'Details'}).click()
  const dialog = view(page).locator('[role="dialog"]')
  await expect(dialog).toContainText('Invoice #1031')
  await page.keyboard.press('Escape')
  await expect(menu).toBeFocused()
  // A right-click offers the same actions, not the invoice screen's ones.
  await row.locator('td').nth(1).click({button: 'right'})
  await expect(page.getByRole('menuitem', {name: 'Delete'})).toHaveCount(0)
  await page.getByRole('menuitem', {name: 'Print invoice'}).click()
  expect(await page.evaluate(() => window.__printed)).toBe(1)
  expect(await page.evaluate(() => window.__sheet)).toContain('Invoice #1031')
})

test('Arabic reads right to left', async ({page}) => {
  await openInvoices(page)
  await page.locator('#rtl').evaluate(control => {
    control.checked = true
    control.dispatchEvent(new Event('change', {bubbles: true}))
  })
  await expect(view(page).locator('h1')).toContainText('فاتورة نقاط البيع')
  await expect(view(page).locator('[data-action="print-invoice"]').first()).toContainText('طباعة الفاتورة')
})

test('Arabic names the chosen colour and size in Details and on the print', async ({page}) => {
  await openInvoices(page)
  await page.locator('#rtl').evaluate(control => {
    control.checked = true
    control.dispatchEvent(new Event('change', {bubbles: true}))
  })
  await card(page, 1031).locator('[data-action="details"]').click()
  const dialog = view(page).locator('[role="dialog"]')
  await expect(dialog).toContainText('1 × قميص أكسفورد (أبيض · M)')
  await expect(dialog).toContainText('2 × تيشيرت أساسي (أسود · L)')
  await page.keyboard.press('Escape')
  await card(page, 1033).locator('[data-action="print-invoice"]').click()
  const sheet = await page.evaluate(() => window.__sheet)
  expect(sheet).toContain('1 × جينز سليم (أزرق جينز · 32)')
  expect(sheet).not.toContain('denim')
})
