import {test, expect} from '@playwright/test'
import {boot, settle} from './support/browser.mjs'
import {POS_PATH, openShift, preparePos} from './support/pos.mjs'

const baseURL = () => process.env.PARITY_URL ?? 'http://127.0.0.1:4173'
const localized = (en, ar) => (test.info().project.use.rtl ? ar : en)
const popover = page => page.locator('.driver-popover')
const title = page => page.locator('.driver-popover-title')

async function openPos(page, role = 'administrator') {
  await preparePos(page)
  await boot(page, baseURL()) // applies the project's language
  await page.goto(`${baseURL()}/`)
  await settle(page)
  await page.locator('#active-role').evaluate((control, value) => {
    control.value = value
    control.dispatchEvent(new Event('change', {bubbles: true}))
  }, role)
  // Normal navigation, as each role would: Launchpad, the app, then the screen.
  await page.locator('.lp-tile', {hasText: 'POS System Management'}).or(page.locator('.lp-tile', {hasText: 'إدارة نظام نقاط البيع'})).first().click()
  // A phone keeps the app's screens in the collapsed sidebar.
  if (test.info().project.use.isMobile) await page.getByRole('button', {name: localized('Expand sidebar', 'توسيع الشريط الجانبي')}).click()
  await page.getByRole('link', {name: localized('Point of Sale', 'نقاط البيع'), exact: true}).or(page.getByRole('button', {name: localized('Point of Sale', 'نقاط البيع'), exact: true})).filter({visible: true}).first().click()
  await expect(page).toHaveURL(new RegExp(POS_PATH))
  await settle(page)
}

const banner = page => page.locator('.pos-view [data-pos-points-head] [data-action="tour"]')

async function menuTour(page) {
  const more = page.locator('.pos-view [data-pos-strip] [data-fk="more"]')
  await more.click()
  await page.locator('.pos-view [data-pos-strip] [data-action="tour"]').click()
  await expect(popover(page)).toBeVisible()
  return more
}

async function next(page) {
  await page.locator('.driver-popover-next-btn').click()
}

for (const role of ['administrator', 'manager', 'user']) {
  test(`${role} is taught the chooser, then a sale that is not paid`, async ({page}) => {
    await openPos(page, role)
    await banner(page).click()
    await expect(title(page)).toHaveText(localized('Find a point', 'اعثر على نقطة'))
    await next(page)
    await expect(title(page)).toHaveText(localized('Resume your shift', 'تابع ورديتك'))
    await next(page)
    await expect(title(page)).toHaveText(localized('Review and close', 'راجع وأقفل'))
    await next(page)
    await expect(popover(page)).toHaveCount(0)
    await expect(banner(page)).toBeFocused()

    await openShift(page, 'main-hall', '1500')
    // The ended shift hands its unpaid orders to this one.
    await page.locator('[data-pos-dialog] [data-action="dialog-close"]').first().click()
    const more = await menuTour(page)
    await expect(title(page)).toHaveText(localized('Choose a table', 'اختر طاولة'))
    await page.keyboard.press('Escape')
    await expect(popover(page)).toHaveCount(0)
    await expect(more).toBeFocused()

    await page.locator('.pos-view .pos-table.free').first().press('Enter')
    await page.locator('.pos-view [data-pos-items] [data-action="item"]:not(:disabled)').first().press('Enter')
    const options = page.locator('[data-pos-dialog] [data-action="dialog-save"]')
    if (await options.isVisible()) await options.click()
    await menuTour(page)
    await expect(title(page)).toHaveText(localized('Add an item', 'أضف صنفًا'))
    await next(page)
    await next(page)
    await expect(title(page)).toHaveText(localized('Take payment', 'تحصيل الدفع'))
    // The highlighted Pay cannot be pressed, and F12 is held while the tour runs.
    await expect(page.locator('.driver-active-element')).toHaveCSS('pointer-events', 'none')
    await page.keyboard.press('F12')
    await expect(page.locator('.pos-view')).toHaveAttribute('data-screen', 'order')
    await page.keyboard.press('Escape')
    await expect(popover(page)).toHaveCount(0)
  })
}

test('the tour items follow the Tour switch', async ({page}) => {
  await openPos(page)
  await expect(banner(page)).toBeVisible()
  await page.locator('#tour-enabled').evaluate(control => {
    control.checked = false
    control.dispatchEvent(new Event('change', {bubbles: true}))
  })
  await expect(banner(page)).toHaveCount(0)
})
