import {test, expect} from '@playwright/test'
import {boot} from './support/browser.mjs'
import {POS_PATH, openShift, preparePos, startReturn} from './support/pos.mjs'

// #226: automatic keyboard-wedge barcode scanner handling on retail POS.
// Real scanner hardware is unavailable; input is emulated with CDP key events.
const BASE = process.env.PARITY_URL ?? 'http://127.0.0.1:4173'
const BELT = '6221005001000'
const TOTE = '6221005003000'
const BELT_AR = '٦٢٢١٠٠٥٠٠١٠٠٠'
const UNKNOWN = '6229999999999'
const RECEIPT = '290000000001'

const sendScan = async (page, code, {terminator = 'Enter'} = {}) => {
  const cdp = await page.context().newCDPSession(page)
  const tap = async (key, codeName = key, text = '') => {
    await cdp.send('Input.dispatchKeyEvent', {type: 'keyDown', key, code: codeName, text})
    await cdp.send('Input.dispatchKeyEvent', {type: 'keyUp', key, code: codeName})
  }
  // Simulate scanner-speed input independently of CDP round-trip latency.
  await page.clock.pauseAt(await page.evaluate(() => Date.now() + 1000))
  try {
    for (const ch of code) {
      const isAsciiDigit = ch >= '0' && ch <= '9'
      const isUpper = ch >= 'A' && ch <= 'Z'
      const keyCode = isAsciiDigit ? `Digit${ch}` : isUpper ? `Key${ch}` : `Key${ch.toUpperCase()}`
      await tap(ch, keyCode, ch)
      await page.clock.runFor(5)
    }
    if (terminator) await tap(terminator, terminator, terminator === 'Enter' ? '\r' : '')
  } finally {
    await page.clock.resume()
    await cdp.detach()
  }
}

const labelsFor = projectName => {
  const rtl = projectName === 'mobile-rtl'
  return {
    search: rtl ? 'ابحث في المنتجات أو امسح الباركود' : 'Search products or scan a barcode',
    payButton: rtl ? /^(دفع|ادفع|ردّ)/ : /^(Pay|Refund)/,
    paymentRegion: rtl ? /الدفع|ردّ المبلغ/ : /Payment|Refund/,
    cashReceived: rtl ? 'المبلغ المستلم' : 'Cash received',
    paymentScanError: rtl
      ? 'أكمل الدفع أو ارجع إلى الطلب قبل مسح الباركود.'
      : 'Finish payment or return to the order before scanning a barcode.',
    unknownError: rtl
      ? `لا يوجد منتج بالكود ${UNKNOWN}.`
      : `No product has the code ${UNKNOWN}.`,
  }
}

const openRetailOrder = async (page, projectName) => {
  const labels = labelsFor(projectName)
  await page.clock.install()
  await preparePos(page)
  await boot(page, BASE)
  await page.goto(POS_PATH)
  await openShift(page, 'clothing-store')
  await expect(page.getByRole('dialog')).toHaveCount(0)
  await expect(page.getByRole('heading', {name: 'Leather belt'})).toHaveCount(0)
  await expect(page.getByRole('searchbox', {name: labels.search})).toBeVisible()
}

const scanOnPayment = async (page, projectName) => {
  const labels = labelsFor(projectName)
  if (await page.getByRole('searchbox', {name: labels.search}).isVisible()) {
    await page.getByRole('button', {name: labels.payButton}).first().click()
  }
  await expect(page.getByRole('region', {name: labels.paymentRegion})).toBeVisible()
  const amountInput = page.getByRole('textbox', {name: labels.cashReceived})
  const amountSummary = page.locator('output[for="pos-pay-take"]')
  const usesSummary = projectName.startsWith('mobile-')
  const before = usesSummary ? await amountSummary.textContent() : await amountInput.inputValue()
  await sendScan(page, TOTE)
  await expect(page.getByRole('region', {name: labels.paymentRegion})).toBeVisible()
  if (usesSummary) await expect(amountSummary).toHaveText(before)
  else await expect(amountInput).toHaveValue(before)
  await expect(page.getByRole('alert')).toContainText(labels.paymentScanError)
}

test('adds the exact scanned variant regardless of focused button or leftover search text', async ({page}, info) => {
  test.skip(info.project.name !== 'desktop', 'focus matrix checked on desktop')
  await openRetailOrder(page, info.project.name)
  const lines = page.locator('[data-pos-line]')
  const search = page.getByRole('searchbox', {name: 'Search products or scan a barcode'})

  // Start from a button that previously retained focus after choosing an item.
  await page.getByRole('button', {name: /leather belt/i}).focus()
  await sendScan(page, BELT)
  await expect(lines).toHaveCount(1)
  await expect(lines.first()).toContainText(/leather belt/i)

  // A scan on the quantity button adds a different variant instead of changing quantity.
  await lines.first().getByRole('button', {name: /increase/i}).focus()
  await sendScan(page, TOTE)
  await expect(lines).toHaveCount(2)
  await expect(lines.first()).toContainText('1')
  await expect(lines.nth(1)).toContainText(/canvas tote bag/i)

  // A focused Pay button cannot navigate to payment as the scan starts.
  await page.getByRole('button', {name: /^(Pay|Refund)/}).first().focus()
  await sendScan(page, BELT)
  await expect(page.getByRole('searchbox', {name: 'Search products or scan a barcode'})).toBeVisible()
  await expect(lines).toHaveCount(2)

  // Leftover text in item search is replaced by a scan.
  await search.fill('shirt')
  await sendScan(page, TOTE)
  await expect(search).toHaveValue('')
  await expect(page.getByRole('searchbox', {name: 'Search products or scan a barcode'})).toBeVisible()
})

test('normalizes Arabic-Indic digits and handles Tab, F12, missing terminator and doubled Enter', async ({page}, info) => {
  test.skip(info.project.name !== 'desktop', 'terminator matrix checked on desktop')
  await openRetailOrder(page, info.project.name)
  const lines = page.locator('[data-pos-line]')
  const search = page.getByRole('searchbox', {name: 'Search products or scan a barcode'})

  await sendScan(page, BELT_AR)
  await expect(lines).toHaveCount(1)
  await expect(lines.first()).toContainText(/leather belt/i)
  await sendScan(page, TOTE, {terminator: 'Tab'})
  await expect(lines).toHaveCount(2)
  await expect(search).toBeFocused()
  await sendScan(page, BELT, {terminator: 'F12'})
  await expect(page.getByRole('searchbox', {name: 'Search products or scan a barcode'})).toBeVisible()
  await expect(search).toHaveValue('')
  await sendScan(page, TOTE, {terminator: null})
  await expect(search).toHaveValue('')
  await sendScan(page, BELT)
  await page.keyboard.press('Enter')
  await expect(page.getByRole('dialog')).toHaveCount(0)
})

test('ordinary typing in POS fields survives scan detection', async ({page}, info) => {
  test.skip(info.project.name !== 'desktop', 'keyboard replay checked on desktop')
  await openRetailOrder(page, info.project.name)
  const search = page.getByRole('searchbox', {name: 'Search products or scan a barcode'})
  await search.click()
  await search.pressSequentially('shi', {delay: 10})
  await expect(search).toHaveValue('shi')
  await expect(page.getByText('Oxford shirt')).toBeVisible()

  const customer = page.getByRole('combobox', {name: 'Customer'})
  await customer.click()
  await customer.pressSequentially('He', {delay: 10})
  await expect(customer).toHaveValue('He')
  await expect(page.getByRole('option').filter({hasText: 'Heba'})).toBeVisible()
})

test('unknown code shows an error with Latin digits and changes no lines', async ({page}, info) => {
  const labels = labelsFor(info.project.name)
  await openRetailOrder(page, info.project.name)
  await sendScan(page, info.project.name === 'mobile-rtl' ? '٦٢٢٩٩٩٩٩٩٩٩٩٩' : UNKNOWN)
  await expect(page.locator('[data-pos-line]')).toHaveCount(0)
  await expect(page.getByRole('alert')).toContainText(labels.unknownError)
})

test('a scan on the payment screen never changes the amount or completes the sale', async ({page}, info) => {
  await openRetailOrder(page, info.project.name)
  await sendScan(page, BELT)
  await expect(page.locator('[data-pos-line]')).toHaveCount(1)
  await scanOnPayment(page, info.project.name)
})

test('a scan while entering cash does not replace a newly typed amount', async ({page}, info) => {
  test.skip(!['desktop', 'desktop-dark', 'desktop-high-contrast-light', 'desktop-high-contrast-dark'].includes(info.project.name))
  await openRetailOrder(page, info.project.name)
  await sendScan(page, BELT)
  await page.getByRole('button', {name: /^(Pay|Refund)/}).first().click()
  const amount = page.getByRole('textbox', {name: 'Cash received'})
  await amount.fill('5000')
  await scanOnPayment(page, info.project.name)
  await expect(amount).toHaveValue('5000')
})

test('payment scan state does not leak into a later sale', async ({page}, info) => {
  test.skip(info.project.name !== 'desktop', 'consecutive sale state checked on desktop')
  await openRetailOrder(page, info.project.name)
  await sendScan(page, BELT)
  await page.getByRole('button', {name: /^(Pay|Refund)/}).first().click()
  await page.getByRole('button', {name: /Complete sale/}).click()
  await expect(page.getByRole('heading', {name: 'Payment complete'})).toBeVisible()
  // A mouse click right after "Complete sale" counts as a double tap and is ignored (pos.js secondTap),
  // so the keyboard starts the next order.
  await page.getByRole('button', {name: 'New order'}).focus()
  await page.keyboard.press('Enter')
  await expect(page.getByRole('searchbox', {name: 'Search products or scan a barcode'})).toBeVisible()
  await expect(page.locator('[data-pos-line]')).toHaveCount(0)
  await sendScan(page, BELT)
  await sendScan(page, TOTE)
  await expect(page.locator('[data-pos-line]')).toHaveCount(2)
  await page.getByRole('button', {name: /^(Pay|Refund)/}).first().click()
  const amount = page.getByRole('textbox', {name: 'Cash received'})
  // The first sale was paid 350.00 (the belt); the second sale must not inherit that amount.
  const before = await amount.inputValue()
  expect(before).not.toBe('350.00')
  await scanOnPayment(page, info.project.name)
  await expect(amount).toHaveValue(before)
})

test('refund scan does not complete the refund', async ({page}, info) => {
  test.skip(info.project.name !== 'desktop', 'refund flow checked on desktop')
  await openRetailOrder(page, info.project.name)
  await startReturn(page, 1033)
  await page.getByRole('button', {name: /^(Pay|Refund)/}).first().click()
  await expect(page.locator('#pos-pay-take')).toBeVisible()
  await expect(page.locator('[aria-modal="true"]:visible')).toHaveCount(0)
  const message = 'Finish payment or return to the order before scanning a barcode.'
  await sendScan(page, BELT)
  await expect(page.getByRole('alert')).toContainText(message)
  await page.keyboard.press('Enter')
  await expect(page.getByRole('region', {name: /Payment|Refund/})).toBeVisible()
  await expect(page.getByRole('heading', {name: 'Payment complete'})).toHaveCount(0)
})

test('product scan with Credit selected is refused safely', async ({page}, info) => {
  test.skip(info.project.name !== 'desktop', 'credit focus checked on desktop')
  await openRetailOrder(page, info.project.name)
  await sendScan(page, BELT)
  await page.getByRole('button', {name: /^(Pay|Refund)/}).first().click()
  await page.getByRole('button', {name: /credit receipt/i}).click()
  await sendScan(page, TOTE)
  await expect(page.getByRole('textbox', {name: 'Receipt code'})).toHaveValue('')
  await expect(page.getByRole('alert')).toContainText('Finish payment or return to the order before scanning a barcode.')
})

test('credit receipt code scanned with the method button focused keeps the first digit', async ({page}, info) => {
  test.skip(info.project.name !== 'desktop', 'credit focus bug checked on desktop')
  await openRetailOrder(page, info.project.name)
  await sendScan(page, BELT)
  await page.getByRole('button', {name: /^(Pay|Refund)/}).first().click()
  const creditBtn = page.getByRole('button', {name: /credit receipt/i})
  await creditBtn.click()
  await creditBtn.focus()
  await sendScan(page, RECEIPT, {terminator: null})
  // A found receipt replaces the code field with its summary, so the full code shows there.
  await expect(page.getByRole('status').filter({hasText: RECEIPT})).toBeVisible()
})

test('a barcode starting with GC never triggers the go-customers sequence on POS', async ({page}, info) => {
  test.skip(info.project.name !== 'desktop', 'sequence conflict checked on desktop')
  await page.addInitScript(() => localStorage.setItem('skey-shortcut-sequences', 'on'))
  await openRetailOrder(page, info.project.name)
  await page.getByRole('button', {name: /leather belt/i}).focus()
  await sendScan(page, 'GC12345678')
  expect(new URL(page.url()).pathname).toBe(POS_PATH)
  await expect(page.getByRole('alert')).toContainText('No product has the code GC12345678.')
})
