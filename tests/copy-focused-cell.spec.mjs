import {test, expect} from '@playwright/test'
import {boot, openSurface, settle} from './support/browser.mjs'
import {POS_PATH, preparePos} from './support/pos.mjs'

const BASE = process.env.PARITY_URL ?? 'http://127.0.0.1:4173'
const focusedCell = page => page.getByRole('cell').and(page.locator(':focus'))
const toasts = page => page.getByRole('status')
const searchDialog = page => page.getByRole('dialog', {name: /Search|بحث/})
const copyShortcutOption = page => searchDialog(page).getByRole('option', {name: /Copy focused value|نسخ القيمة المحددة/})

// Tab until a table data cell has focus; the table is one Tab stop.
// The shell has about 80 stops before the table (sidebar, toolbar), hence the limit.
async function tabIntoList(page) {
  for (let i = 0; i < 200; i++) {
    const isDataCell = await page.evaluate(() => document.activeElement?.tagName === 'TD' && Boolean(document.activeElement.dataset.col))
    if (isDataCell) return
    await page.keyboard.press('Tab')
  }
  throw new Error('Tab never reached a data cell')
}

async function switchToArabic(page) {
  await page.locator('header').getByRole('button', {name: 'Account', exact: true}).click()
  const languageItem = page.getByRole('menuitem', {name: /Language/})
  const arabic = page.getByRole('radio', {name: /العربية/})
  for (let attempt = 0; attempt < 3; attempt++) {
    if (await arabic.isVisible()) break
    await languageItem.click()
    await settle(page)
  }
  await arabic.click({force: true})
  await expect(page.locator('html')).toHaveAttribute('dir', 'rtl')
  await settle(page)
}

test.describe('focused cell copy (#236)', () => {
  test.beforeEach(async ({page}) => {
    test.skip(page.viewportSize().width < 1024, 'Keyboard commands are a desktop route; phone checks run separately below')
    await page.context().grantPermissions(['clipboard-read', 'clipboard-write'], {origin: new URL(BASE).origin})
    await boot(page, BASE)
    await openSurface(page, 'list')
    await settle(page)
  })

  test('one Tab stop per table, arrow/Home/End navigation, remembered cell, pointer sync, and inset focus ring', async ({page}) => {
    await tabIntoList(page)
    await expect(focusedCell(page)).toHaveAttribute('data-col', 'seq')

    const ring = await focusedCell(page).evaluate(el => {
      const style = getComputedStyle(el)
      return {
        outlineStyle: style.outlineStyle,
        outlineWidth: style.outlineWidth,
        outlineOffset: style.outlineOffset,
        borderRadius: style.borderRadius,
      }
    })
    expect(ring.outlineStyle).toBe('solid')
    expect(ring.outlineWidth).toBe('2px')
    expect(ring.outlineOffset).toBe('-2px')
    expect(ring.borderRadius).toBe('0px')

    await page.keyboard.press('ArrowDown')
    await page.keyboard.press('ArrowRight')
    await expect(focusedCell(page)).toHaveAttribute('data-col', 'no')
    await expect(focusedCell(page)).toHaveText('142')

    // End and Home move to the last and first data cell of the row.
    await page.keyboard.press('End')
    const lastCol = await focusedCell(page).getAttribute('data-col')
    expect(lastCol).not.toBe('seq')
    await page.keyboard.press('Home')
    await expect(focusedCell(page)).toHaveAttribute('data-col', 'seq')
    await page.keyboard.press('ArrowRight')
    await expect(focusedCell(page)).toHaveText('142')

    // Tab leaves the data cell to the inner record-number link (its own Tab stop),
    // and Shift+Tab returns to the remembered cell.
    await page.keyboard.press('Tab')
    await expect(page.getByRole('button', {name: '142'})).toBeFocused()
    await page.keyboard.press('Shift+Tab')
    await expect(focusedCell(page)).toHaveText('142')

    // Pointer-focusing another data cell moves the single tabIndex=0 stop so no duplicate stops remain.
    const statusCell = page.getByRole('row').nth(1).getByRole('cell').nth(3)
    await statusCell.click()
    await page.keyboard.press('ArrowRight')
    const tabZeroCount = await page.getByRole('table').evaluate(table =>
      [...table.querySelectorAll('tbody tr td[data-col]')].filter(td => td.tabIndex === 0).length
    )
    expect(tabZeroCount).toBe(1)
  })

  test('Ctrl/⌘+C copies the focused cell, the record-number link, and customer numbers', {tag: '@quick'}, async ({page}) => {
    await tabIntoList(page)
    await page.keyboard.press('ArrowDown')
    await page.keyboard.press('ArrowRight')
    await page.keyboard.press('ControlOrMeta+KeyC')
    await expect(toasts(page)).toContainText('Copied "142"')
    expect(await page.evaluate(() => navigator.clipboard.readText())).toBe('142')

    // Focusing the record-number link inside the cell copies the parent cell value too.
    const recordLink = page.getByRole('button', {name: '142'})
    await recordLink.focus()
    await page.keyboard.press('ControlOrMeta+KeyC')
    expect(await page.evaluate(() => navigator.clipboard.readText())).toBe('142')

    // Customers list: customerNo is copyable.
    await page.getByRole('button', {name: 'Switch app'}).click()
    await settle(page)
    await openSurface(page, 'customers-list')
    await settle(page)
    const firstCustomerNo = page.getByRole('table').getByRole('cell', {name: /^Open customer \d+$/}).first()
    const expectedCustomerNo = (await firstCustomerNo.innerText()).trim()
    await firstCustomerNo.focus()
    await page.keyboard.press('ControlOrMeta+KeyC')
    await expect(toasts(page)).toContainText(`Copied "${expectedCustomerNo}"`)
    expect(await page.evaluate(() => navigator.clipboard.readText())).toBe(expectedCustomerNo)
  })

  test('clipboard refusal announces Could not copy warning Toast', async ({page}) => {
    await page.evaluate(() => {
      Object.defineProperty(navigator, 'clipboard', {
        configurable: true,
        value: {writeText: () => Promise.reject(new DOMException('Denied', 'NotAllowedError'))},
      })
    })
    await tabIntoList(page)
    await page.keyboard.press('ArrowDown')
    await page.keyboard.press('ArrowRight')
    await page.keyboard.press('ControlOrMeta+KeyC')
    await expect(toasts(page)).toContainText('Could not copy')
  })

  test('unsupported contexts preserve native copy and announce nothing', async ({page}) => {
    // 1. Non-copyable column (status).
    await tabIntoList(page)
    await page.keyboard.press('ArrowRight')
    await page.keyboard.press('ArrowRight')
    await expect(focusedCell(page)).toHaveAttribute('data-col', 'status')
    await page.keyboard.press('ControlOrMeta+KeyC')
    await expect(toasts(page)).not.toContainText(/Copied|Could not copy/)

    // 2. Active partial text selection inside a copyable cell lets browser copy write only the selection, unannounced.
    await page.keyboard.press('Home')
    await expect(focusedCell(page)).toHaveAttribute('data-col', 'seq')
    await page.evaluate(() => navigator.clipboard.writeText('sentinel'))
    const partialSelection = await focusedCell(page).evaluate(el => {
      const walker = document.createTreeWalker(el, NodeFilter.SHOW_TEXT)
      const textNode = walker.nextNode()
      const range = document.createRange()
      range.setStart(textNode, 0)
      range.setEnd(textNode, 6)
      const sel = window.getSelection()
      sel.removeAllRanges()
      sel.addRange(range)
      return sel.toString()
    })
    expect(partialSelection.length).toBe(6)
    await page.keyboard.press('ControlOrMeta+KeyC')
    await expect(toasts(page)).not.toContainText(/Copied|Could not copy/)
    expect(await page.evaluate(() => navigator.clipboard.readText())).toBe(partialSelection)

    // 3. Inside a search input field, native copy writes the input text and announces nothing.
    const searchBox = page.getByRole('searchbox', {name: /Search/})
    await searchBox.fill('custom-query')
    await searchBox.selectText()
    await page.keyboard.press('ControlOrMeta+KeyC')
    await expect(toasts(page)).not.toContainText(/Copied|Could not copy/)
    expect(await page.evaluate(() => navigator.clipboard.readText())).toBe('custom-query')
  })

  test('Enter opens the record on standard lists and on noRowActions lists (POS points table)', async ({page}) => {
    // Standard list: Sales Invoices.
    await tabIntoList(page)
    await page.keyboard.press('Enter')
    await expect(page.getByRole('button', {name: 'Print'})).toBeVisible()

    // noRowActions list: POS points in Table view.
    await preparePos(page)
    await page.goto(`${BASE}${POS_PATH}`)
    await settle(page)
    // In Cards view, F1 does not list Copy focused value.
    await page.keyboard.press('F1')
    await expect(copyShortcutOption(page)).toHaveCount(0)
    await page.keyboard.press('Escape')

    // Switch POS points to List view (table): F1 lists Copy focused value and Enter opens the point.
    await page.getByText('Cards', {exact: true}).click()
    await page.getByRole('menuitemradio', {name: 'List view'}).click()
    await settle(page)
    await page.keyboard.press('F1')
    await expect(copyShortcutOption(page)).toBeVisible()
    await page.keyboard.press('Escape')

    const posCell = page.getByRole('table').getByRole('row').nth(1).getByRole('cell').first()
    await posCell.focus()
    await page.keyboard.press('Enter')
    await expect(page.getByRole('button', {name: /A3/}).or(page.getByRole('searchbox', {name: /Search/})).first()).toBeVisible()
  })

  test('F1 lists Copy focused value only when a copyable data-list table is showing', async ({page}) => {
    // Table view: listed.
    await page.keyboard.press('F1')
    await expect(copyShortcutOption(page)).toBeVisible()
    await page.keyboard.press('Escape')

    // Cards view (no table): omitted.
    await page.getByText('List', {exact: true}).click()
    await page.getByRole('menuitemradio', {name: 'Cards view'}).click()
    await settle(page)
    await page.keyboard.press('F1')
    await expect(copyShortcutOption(page)).toHaveCount(0)
    await page.keyboard.press('Escape')

    // Back to List view, then navigate to Launchpad via topbar (underlying list stays in DOM): omitted.
    await page.getByText('Cards', {exact: true}).click()
    await page.getByRole('menuitemradio', {name: 'List view'}).click()
    await settle(page)
    await page.getByRole('button', {name: 'Switch app'}).click()
    await settle(page)
    await page.keyboard.press('F1')
    await expect(copyShortcutOption(page)).toHaveCount(0)
  })

  test('Arabic: mirrored arrows, physical KeyC copy with Arabic Toast and Latin digits, and Arabic F1 entry', async ({page}) => {
    await switchToArabic(page)
    await tabIntoList(page)
    await expect(focusedCell(page)).toHaveAttribute('data-col', 'seq')
    await page.keyboard.press('ArrowDown')
    await page.keyboard.press('ArrowLeft')
    await expect(focusedCell(page)).toHaveAttribute('data-col', 'no')
    await expect(focusedCell(page)).toHaveText('142')

    await page.keyboard.press('ControlOrMeta+KeyC')
    await expect(toasts(page)).toContainText('تم نسخ «142»')
    expect(await page.evaluate(() => navigator.clipboard.readText())).toBe('142')

    await page.keyboard.press('F1')
    await expect(copyShortcutOption(page)).toBeVisible()
    await expect(copyShortcutOption(page)).toContainText(/Ctrl\+C|⌘C/)
  })
})

test('phone 390px: data list and paired-keyboard F1 stay inside the viewport without overflow', async ({page}) => {
  test.skip(page.viewportSize().width >= 1024, 'phone only')
  await boot(page, BASE)
  await openSurface(page, 'list')
  await settle(page)
  const overflow = await page.evaluate(() => document.documentElement.scrollWidth - window.innerWidth)
  expect(overflow).toBeLessThanOrEqual(1)
  await page.keyboard.press('F1')
  await expect(searchDialog(page)).toBeVisible()
  const box = await searchDialog(page).boundingBox()
  expect(box.x).toBeGreaterThanOrEqual(0)
  expect(box.x + box.width).toBeLessThanOrEqual(390)
})
