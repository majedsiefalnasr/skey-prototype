import {test, expect} from '@playwright/test'
import {POS_PATH, preparePos} from './support/pos.mjs'

async function tableView(page, context) {
  const switcher = page.locator('[data-list-view-switcher] > summary:visible')
  const more = page.locator('.data-toolbar-overflow > summary:visible')
  await switcher.or(more).first().waitFor()
  // On a phone the Orders view menu sits behind the "…" menu (#201).
  if (!(await switcher.count())) await more.first().click()
  await switcher.first().click()
  await page.locator('[data-list-view="list"]:visible').first().click()
  return page.locator(`[data-data-list="${context}"] table`)
}

test('POS actions match the invoice column and stay available at the end of the table', async ({page}, info) => {
  await preparePos(page)
  await page.goto('/sales-systems-management/sales-invoices')
  if (info.project.use.rtl) {
    await page.locator('#rtl').evaluate(element => {
      element.checked = true
      element.dispatchEvent(new Event('change', {bubbles: true}))
    })
  }
  const invoices = await tableView(page, 'invoice')
  const invoiceCell = invoices.locator('td.data-row-actions-cell').first()
  await expect(invoiceCell).toBeVisible()
  const invoiceWidth = await invoiceCell.evaluate(cell => cell.getBoundingClientRect().width)

  await page.goto(POS_PATH)
  const points = await tableView(page, 'pos')
  const available = points.locator('tr[data-list-row-key="clothing-store"]')
  const closed = points.locator('tr[data-list-row-key="cafe-bar"]')
  const cell = available.locator('td.data-row-actions-cell')
  await expect(cell).toBeVisible()
  await expect(cell).toHaveCSS('direction', info.project.use.rtl ? 'rtl' : 'ltr')
  await expect(cell).toHaveCSS('position', 'sticky')
  await expect(cell).toHaveCSS('inset-inline-end', '0px')
  expect(await cell.evaluate(element => element.getBoundingClientRect().width)).toBe(invoiceWidth)
  if (info.project.use.hasTouch) {
    const {moved, drift} = await cell.evaluate(element => {
      const scroll = element.closest('.data-table-scroll')
      const left = element.getBoundingClientRect().left
      scroll.scrollLeft = getComputedStyle(element).direction === 'rtl' ? -120 : 120
      return {moved: Math.abs(scroll.scrollLeft), drift: Math.abs(element.getBoundingClientRect().left - left)}
    })
    expect(moved).toBeGreaterThan(0)
    expect(drift).toBeLessThan(1)
  }
  await expect(closed).toBeVisible()
  await expect(closed.locator('.data-row-menu')).toHaveCount(0)

  const pointMenu = cell.locator('summary')
  if (info.project.name === 'desktop') await pointMenu.press('Enter')
  else if (info.project.use.hasTouch) await pointMenu.tap()
  else await pointMenu.click()
  await expect(page.locator('[data-command="close-shift"]:visible')).toHaveCount(0)
  await expect(page.locator('[data-command="open"]:visible')).toBeVisible()
  await page.keyboard.press('Escape')
  await expect(page.locator('[data-command="open"]:visible')).toHaveCount(0)

  const mine = points.locator('tr[data-list-row-key="main-hall"]')
  await mine.locator('.data-row-menu > summary').click()
  await expect(page.locator('[data-command="close-shift"]:visible')).toBeVisible()
  await page.locator('[data-command="open"]:visible').click()
  await expect(page.locator('[data-pos-strip]')).toBeVisible()
  await page.locator('[data-pos-sections] [data-value="orders"]').click()
  const orders = await tableView(page, 'posOrders')
  const order = orders.locator('tbody tr[data-list-row-key]').first()
  await order.locator('.data-row-menu > summary').click()
  await expect(page.locator('[data-command="open"]:visible')).toBeVisible()
})
