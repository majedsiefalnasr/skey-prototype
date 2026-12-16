import {test, expect} from '@playwright/test'
import {blockJsDelivr} from './support/browser.mjs'

// POS Return is a read-only list of the returns made at the POS points.
async function openReturns(page) {
  await blockJsDelivr(page)
  await page.addInitScript(() => {
    window.__printed = 0
    window.print = () => {
      window.__printed += 1
    }
  })
  await page.goto('/pos-system-management/pos-return')
  await expect(page.locator('.pos-return-view h1')).toContainText('POS Return')
  await expect(page.locator('.pos-return-view article[data-list-row-key]').first()).toBeVisible()
}

const view = page => page.locator('.pos-return-view')

test('the sample returns are listed with what was refunded', async ({page, isMobile}) => {
  await openReturns(page)
  await expect(view(page).locator('article[data-list-row-key]')).toHaveCount(2)
  await expect(view(page).locator('.crumbs [aria-current="page"]')).toHaveText('POS Return')
  // Statistics start collapsed on a phone, so the totals are only on screen on wider widths.
  if (!isMobile) {
    await expect(view(page)).toContainText('Refunded value')
    await expect(view(page)).toContainText('670.00 EGP')
  }
  const first = view(page).locator('article[data-order="1011"]')
  await expect(first).toContainText('Order #1003')
  await expect(first).toContainText('220.00 EGP')
  await expect(first).toContainText('Customer changed their mind')
})

test('Print return opens the print dialog with that return alone and then clears it', async ({page}) => {
  await openReturns(page)
  await page.evaluate(() => {
    window.__sheet = ''
    window.print = () => {
      window.__printed += 1
      window.__sheet = document.querySelector('.pos-print-sheet')?.textContent ?? ''
    }
  })
  await view(page).locator('article[data-order="1014"] [data-action="print-return"]').click()
  expect(await page.evaluate(() => window.__printed)).toBe(1)
  const sheet = await page.evaluate(() => window.__sheet)
  expect(sheet).toContain('Return #1014')
  expect(sheet).toContain('Order #1006')
  expect(sheet).not.toContain('Return #1011')
  await page.evaluate(() => window.dispatchEvent(new Event('afterprint')))
  await expect(page.locator('.pos-print-sheet')).toHaveCount(0)
  await expect(page.locator('body')).not.toHaveClass(/printing-pos/)
})

test('the list shows the same returns, each printed from its row menu', async ({page}, info) => {
  test.skip(info.project.name !== 'desktop', 'view switching is the same in every appearance')
  await openReturns(page)
  await view(page).locator('details:has([data-list-view]) > summary').click()
  await view(page).locator('[data-list-view="list"]').click()
  await expect(view(page).locator('tbody tr')).toHaveCount(2)
  await view(page).locator('tbody .data-row-menu > summary').first().click()
  await page.getByRole('menuitem', {name: 'Print return'}).click()
  expect(await page.evaluate(() => window.__printed)).toBe(1)
})

test('Arabic reads right to left', async ({page}) => {
  await openReturns(page)
  await page.locator('#rtl').evaluate(control => {
    control.checked = true
    control.dispatchEvent(new Event('change', {bubbles: true}))
  })
  await expect(view(page).locator('h1')).toContainText('مرتجع نقاط البيع')
  await expect(view(page).locator('[data-action="print-return"]').first()).toContainText('طباعة المرتجع')
  await expect(view(page).locator('[data-list-search]')).toHaveAttribute('placeholder', 'بحث المرتجعات')
  await view(page).locator('article[data-order="1011"] [data-action="details"]').click()
  const details = view(page).getByRole('dialog')
  await expect(details).toContainText('أسود · M')
  await page.evaluate(() => {
    window.print = () => {
      window.__sheet = document.querySelector('.pos-print-sheet')?.textContent ?? ''
    }
  })
  await details.locator('[data-action="print-return"]').click()
  expect(await page.evaluate(() => window.__sheet)).toContain('أسود · M')
})

test('an open details dialog closes when the language changes', async ({page}) => {
  await openReturns(page)
  await view(page).locator('article[data-order="1011"] [data-action="details"]').click()
  await expect(view(page).getByRole('dialog')).toBeVisible()
  await page.locator('#rtl').evaluate(control => {
    control.checked = true
    control.dispatchEvent(new Event('change', {bubbles: true}))
  })
  await expect(view(page).getByRole('dialog')).toHaveCount(0)
  await expect(view(page).locator('h1')).toContainText('مرتجع نقاط البيع')
})
