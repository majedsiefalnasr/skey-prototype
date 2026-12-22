import {test, expect} from '@playwright/test'
import {boot, settle} from './support/browser.mjs'
import {POS_PATH, openShift, preparePos} from './support/pos.mjs'

const baseURL = () => process.env.PARITY_URL ?? 'http://127.0.0.1:4173'
const localized = (en, ar) => (test.info().project.use.rtl ? ar : en)
const popover = page => page.locator('.driver-popover')
const title = page => page.locator('.driver-popover-title')

async function openPos(page, role = 'administrator') {
  await preparePos(page)
  await boot(page, baseURL())
  await page.goto(`${baseURL()}/`)
  await settle(page)
  await page.locator('#active-role').evaluate((control, value) => {
    control.value = value
    control.dispatchEvent(new Event('change', {bubbles: true}))
  }, role)
  await page.getByRole('button', {name: /POS System Management|إدارة نظام نقاط البيع/}).first().click()
  if (test.info().project.use.isMobile) await page.getByRole('button', {name: localized('Expand sidebar', 'توسيع الشريط الجانبي')}).click()
  await page.getByRole('link', {name: localized('Point of Sale', 'نقاط البيع'), exact: true}).or(page.getByRole('button', {name: localized('Point of Sale', 'نقاط البيع'), exact: true})).filter({visible: true}).first().click()
  await expect(page).toHaveURL(new RegExp(POS_PATH))
  await settle(page)
}

const banner = page => page.locator('.pos-view').getByRole('button', {name: localized('Take a tour', 'جولة تعريفية'), exact: true})
const more = page => page.locator('.pos-view').getByRole('button', {name: localized('More actions', 'إجراءات أخرى'), exact: true})

async function startMenuTour(page) {
  await more(page).click()
  await page.locator('.pos-view').getByRole('menuitem', {name: localized('Take a tour', 'جولة تعريفية'), exact: true}).click()
  await expect(popover(page)).toBeVisible()
}

async function next(page) {
  await popover(page).getByRole('button', {name: localized(/^(Next|Done)$/, /^(التالي|تم)$/)}).click()
}

async function finishTour(page) {
  while (await popover(page).count()) await next(page)
}

async function openShiftAndDismissHandover(page, point = 'main-hall', amount = '1500') {
  await openShift(page, point, amount)
  const close = page.locator('[data-pos-dialog] [data-action="dialog-close"]')
  if (await close.count()) await close.first().click()
}

async function addFirstItem(page) {
  await page.locator('[data-pos-items]').getByRole('button').first().click()
  const save = page.locator('[data-pos-dialog] [data-action="dialog-save"]')
  if (await save.isVisible()) await save.click()
}

for (const role of ['administrator', 'manager', 'user']) {
  test(`${role} follows the chooser, order and payment tours without acting`, async ({page}) => {
    await openPos(page, role)
    await banner(page).click()
    await expect(title(page)).toHaveText(localized('Find a point', 'اعثر على نقطة'))
    await next(page)
    await expect(title(page)).toHaveText(localized('Resume your shift', 'تابع ورديتك'))
    await next(page)
    await expect(title(page)).toHaveText(localized('Review and close', 'راجع وأقفل'))
    await page.keyboard.press('Escape')
    await expect(popover(page)).toHaveCount(0)
    await expect(banner(page)).toBeFocused()

    await openShiftAndDismissHandover(page)
    await page.locator('.pos-view [data-action="points"]').click()
    await page.locator('.pos-view').getByRole('button', {name: localized('Close shift', 'إقفال الوردية'), exact: true}).click()
    await expect(page.getByRole('dialog')).toBeVisible()
    await expect(page.locator('.pos-view')).toHaveAttribute('data-screen', 'points')
    await page.locator('[data-pos-dialog] [data-action="dialog-close"]').first().click()
    await page.locator('.pos-view').getByRole('button', {name: localized('Continue selling', 'متابعة البيع'), exact: true}).first().click()
    await startMenuTour(page)
    await expect(title(page)).toHaveText(localized('Choose a table', 'اختر طاولة'))
    await page.keyboard.press('Escape')
    await expect(more(page)).toBeFocused()

    await page.getByRole('button', {name: localized(/^A\d+, Free/, /^A\d+.*فارغة/)}).first().press('Enter')
    await addFirstItem(page)
    await startMenuTour(page)
    await expect(title(page)).toHaveText(localized('Add an item', 'أضف صنفًا'))
    await next(page)
    await next(page)
    await expect(title(page)).toHaveText(localized('Take payment', 'تحصيل الدفع'))
    await expect(page.locator('.driver-active-element')).toHaveCSS('pointer-events', 'none')
    await page.keyboard.press('F12')
    await expect(page.locator('.pos-view')).toHaveAttribute('data-screen', 'order')
    await page.keyboard.press('Escape')

    await page.getByRole('button', {name: localized(/^Pay(?: |$)/, /^دفع(?: |$)/)}).click()
    await startMenuTour(page)
    await expect(title(page)).toHaveText(localized('Choose how to pay', 'اختر طريقة الدفع'))
    await next(page)
    await expect(title(page)).toHaveText(localized('Confirm the payment', 'أكد الدفع'))
    await expect(page.locator('.driver-active-element')).toHaveCSS('pointer-events', 'none')
    await page.keyboard.press('Escape')
    await expect(page.getByRole('dialog')).toHaveCount(0)
    await page.locator('#pos-pay-take').click()
    await expect(page.locator('.pos-view')).toHaveAttribute('data-screen', 'done')
    await startMenuTour(page)
    await expect(title(page)).toHaveText(localized('Start the next order', 'ابدأ الطلب التالي'))
    await expect(popover(page)).toContainText(localized('payment is complete', 'اكتمل الدفع'))
  })
}

test('empty order explains payment and order list is searchable', async ({page}) => {
  await openPos(page)
  await openShiftAndDismissHandover(page)
  await page.locator('.pos-view .pos-table.free').first().press('Enter')
  await startMenuTour(page)
  await expect(title(page)).toHaveText(localized('Add an item', 'أضف صنفًا'))
  await next(page)
  await expect(title(page)).toHaveText(localized('Check the order', 'راجع الطلب'))
  await finishTour(page)

  await page.locator('[data-pos-sections]').getByRole('tab', {name: localized('Orders', 'الطلبات'), exact: true}).click()
  await startMenuTour(page)
  await expect(title(page)).toHaveText(localized('Find an order', 'اعثر على طلب'))
  await next(page)
  await expect(title(page)).toHaveText(localized('Open an order', 'افتح طلبًا'))
  await finishTour(page)
})

test('retail tour teaches products rather than restaurant menu items', async ({page}) => {
  await openPos(page)
  await openShiftAndDismissHandover(page, 'clothing-store', '2000')
  await startMenuTour(page)
  await expect(title(page)).toHaveText(localized('Add a product', 'أضف منتجًا'))
})

test('moving an order has a distinct destination and cancel tour', async ({page}) => {
  await openPos(page)
  await openShiftAndDismissHandover(page)
  await page.locator('.pos-view [data-action="table"][data-id="A3"]').press('Enter')
  const tableDialog = page.getByRole('dialog')
  const move = tableDialog.getByRole('button', {name: localized('Move to another table', 'نقل إلى طاولة أخرى')})
  if (!(await move.isVisible())) await tableDialog.locator('.pos-dialog-more > summary').click()
  await move.click()
  await startMenuTour(page)
  await expect(title(page)).toHaveText(localized('Choose a free table', 'اختر طاولة فارغة'))
  await next(page)
  await expect(title(page)).toHaveText(localized('Cancel the move', 'ألغِ النقل'))
})

test('the no-shift tour has an enabled start target in list view', async ({page}) => {
  await openPos(page)
  await page.locator('#pos-end-shift').evaluate(control => control.click())
  await page.locator('[data-list-view-switcher] > summary').click()
  await page.locator('[data-list-view-switcher]').getByRole('menuitemradio', {name: localized('List view', 'عرض القائمة')}).click()
  await page.getByRole('button', {name: localized('Help', 'مساعدة'), exact: true}).last().click()
  await page.getByRole('menuitem', {name: localized('Take a tour', 'جولة تعريفية')}).click()
  await expect(title(page)).toHaveText(localized('Find a point', 'اعثر على نقطة'))
  await next(page)
  await expect(title(page)).toHaveText(localized('Open a shift', 'افتح وردية'))
  await expect.poll(() => page.locator('.driver-active-element').evaluate(element => element.closest('[data-list-row-key]')?.getAttribute('data-list-row-key'))).toBe('main-hall')
})

test('the Tour switch removes the chooser entry point', async ({page}) => {
  await openPos(page)
  await expect(banner(page)).toBeVisible()
  await page.locator('#tour-enabled').evaluate(control => {
    control.checked = false
    control.dispatchEvent(new Event('change', {bubbles: true}))
  })
  await expect(banner(page)).toHaveCount(0)
})
