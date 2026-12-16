import {test, expect} from '@playwright/test'
import {CURRENT_USER} from '../concepts/app/prototype/fixtures/profile.js'
import {openTableOrder} from './support/pos.mjs'
import {blockJsDelivr} from './support/browser.mjs'

const lockScreen = page => page.locator('[data-lock]')
const pinDialog = page => page.locator('[data-lock-pin-host] [role="dialog"]')
const warning = page => page.locator('[data-lock-warning-host] [role="dialog"]')
const message = page => page.locator('#lock-message')
const press = locator => locator.evaluate(node => node.click())
const setOffline = (page, on) =>
  page.locator('#pos-offline').evaluate((control, checked) => {
    control.checked = checked
    control.dispatchEvent(new Event('change', {bubbles: true}))
  }, on)

async function boot(page, path = '/pos-system-management/point-of-sale') {
  await blockJsDelivr(page)
  await page.goto(path)
  if (test.info().project.use.rtl)
    await page.locator('#rtl').evaluate(control => {
      control.checked = true
      control.dispatchEvent(new Event('change', {bubbles: true}))
    })
}

async function openOrder(page) {
  await page.locator('.pos-view article[data-list-row-key="main-hall"] footer button').click()
  await openTableOrder(page, 'A3')
  await expect(page.locator('[data-fk="pay"]:visible')).toBeVisible()
}

const lockNow = page => press(page.locator('.lock-menu').first())

async function setPin(page, pin) {
  await page.locator('#lock-new-pin').fill(pin)
  // Six digits move on by themselves; a shorter PIN waits for Continue.
  if (pin.length < 6) await page.locator('[data-lock-next]').click()
  await page.locator('#lock-new-pin2').fill(pin)
  await page.locator('[data-lock-save]').click()
}

async function enterPin(page, pin) {
  if (await page.locator('[data-action="lock-key"]').first().isVisible()) {
    for (const key of pin) await page.locator(`[data-action="lock-key"][data-key="${key}"]`).click()
  } else await page.locator('#lock-pin').fill(pin)
  await page.locator('[data-lock] button[type="submit"]').click()
}

async function lockedOrder(page) {
  await boot(page)
  await openOrder(page)
  await lockNow(page)
  await setPin(page, '4821')
  await expect(lockScreen(page)).toBeVisible()
}

test.beforeEach(({}, info) => test.skip(!['desktop', 'mobile-touch', 'mobile-rtl'].includes(info.project.name), 'behaviour is the same in every appearance'))

test('locking asks for a PIN once, covers the app and keeps the order', async ({page}) => {
  await boot(page)
  await openOrder(page)
  await lockNow(page)
  await expect(pinDialog(page)).toBeVisible()
  // Too short to continue: the button waits for four digits.
  await page.locator('#lock-new-pin').fill('12')
  await expect(page.locator('[data-lock-next]')).toBeDisabled()
  await setPin(page, '4821')
  await expect(lockScreen(page)).toBeVisible()
  await expect(page.locator('#lock-pin')).toBeFocused()
  expect(await page.evaluate(() => Boolean(document.querySelector('.frame').closest('[inert]')))).toBe(true)
  const box = await lockScreen(page).boundingBox()
  expect(box).toMatchObject({x: 0, y: 0, ...page.viewportSize()})
  // Keys meant for the order behind do nothing, and Escape does not unlock.
  await page.keyboard.press('F12')
  await page.keyboard.press('Escape')
  for (let step = 0; step < 12; step++) {
    await page.keyboard.press('Tab')
    expect(await page.evaluate(() => Boolean(document.activeElement.closest('[data-lock], #kit, #kit-pill')))).toBe(true)
  }
  await enterPin(page, '4821')
  await expect(lockScreen(page)).toHaveCount(0)
  await expect(page.locator('[data-fk="pay"]:visible')).toBeVisible()
  await lockNow(page)
  await expect(pinDialog(page)).toHaveCount(0)
  await expect(lockScreen(page)).toBeVisible()
})

test('full screen covers the top bar, so its menu locks, and a reload stays locked', async ({page}, info) => {
  await boot(page)
  await openOrder(page)
  await expect(page.locator('.pos-view [data-action="lock"]')).toHaveCount(0)
  if (info.project.use.viewport?.width < 640) await press(page.locator('.pos-view [data-fk="more"]'))
  await press(page.locator('.pos-view [data-action="fullscreen"]:visible').first())
  await press(page.locator('.pos-view [data-fk="more"]'))
  await press(page.locator('.pos-view .mlist.open [data-action="lock"]'))
  await setPin(page, '4821')
  await page.reload()
  await expect(lockScreen(page)).toBeVisible()
  await enterPin(page, '4821')
  await expect(lockScreen(page)).toHaveCount(0)
})

test('five wrong PINs lead to signing in again, a new PIN and the same order', async ({page}) => {
  await lockedOrder(page)
  await enterPin(page, '0000')
  await enterPin(page, '0000')
  await expect(message(page)).not.toContainText('3')
  await enterPin(page, '0000')
  await expect(message(page)).toContainText('2')
  await enterPin(page, '0000')
  await expect(message(page)).toContainText('1')
  await enterPin(page, '0000')
  await expect(page.locator('.signin-view')).toBeVisible()
  await expect(lockScreen(page)).toHaveCount(0)
  await expect(page.locator('#si-email')).toHaveValue(CURRENT_USER.email)
  await page.locator('#si-to2').click()
  await page.locator('#si-branch-go').click()
  await page.locator('#si-pass').fill('skey123')
  await page.locator('#si-signin').click()
  await expect(page.locator('[data-si-pane="savepin"]')).toBeVisible()
  await expect(page.locator('#si-save-back')).toBeHidden()
  await page.locator('#si-save-pin').fill('9753')
  await page.locator('#si-save-next').click()
  await page.locator('#si-save-pin2').fill('9753')
  await page.locator('#si-save-go').click()
  await expect(page.locator('.signin-view')).toBeHidden()
  await expect(page.locator('[data-fk="pay"]:visible')).toBeVisible()
  await lockNow(page)
  await enterPin(page, '9753')
  await expect(lockScreen(page)).toHaveCount(0)
})

test('offline, a forgotten PIN keeps the app locked and deletes nothing', async ({page}) => {
  await lockedOrder(page)
  await setOffline(page, true)
  for (const control of ['[data-lock-forgot]', '[data-lock-switch]']) {
    await page.locator(control).click()
    await expect(message(page)).not.toBeEmpty()
    await expect(lockScreen(page)).toBeVisible()
  }
  for (let attempt = 0; attempt < 5; attempt++) await enterPin(page, '0000')
  await expect(page.locator('#lock-pin')).toBeDisabled()
  await expect(lockScreen(page)).toBeVisible()
  expect(await page.evaluate(() => localStorage.getItem('skey-proto-accounts'))).toContain('pinHash')
  await setOffline(page, false)
  await page.locator('[data-lock-forgot]').click()
  await expect(page.locator('.signin-view')).toBeVisible()
})

test('signing in as another user opens an empty email step and keeps the PIN', async ({page}) => {
  await lockedOrder(page)
  await page.locator('[data-lock-switch]').click()
  await expect(page.locator('[data-si-pane="1"]')).toBeVisible()
  await expect(page.locator('#si-email')).toHaveValue('')
  expect(await page.evaluate(() => localStorage.getItem('skey-proto-accounts'))).toContain('pinHash')
})

test('opening a shift offers a PIN and goes on without one', async ({page}) => {
  await boot(page)
  // A cashier holds one open shift, so the seeded one is closed first.
  await press(page.locator('.pos-view [data-fk="close-mine"]'))
  await press(page.locator('.pos-view [data-action="shift-transfer"]'))
  await expect(page.locator('[data-shift-amount]')).toBeFocused()
  await page.keyboard.type('1500')
  await press(page.locator('.pos-view [data-action="shift-review"]'))
  await press(page.locator('.pos-view [data-action="shift-confirm-count"]'))
  await press(page.locator('.pos-view [data-action="shift-close"]'))
  await page.locator('.pos-view article[data-list-row-key="terrace"] footer button').click()
  await expect(pinDialog(page)).toBeVisible()
  await page.locator('[data-lock-skip]').click()
  await expect(page.locator('[data-pos-dialog] [data-shift-amount], [data-pos-dialog] [data-action="shift-key"]').first()).toBeVisible()
})

test('idle time warns, then locks', async ({page}) => {
  await page.clock.install()
  await boot(page)
  await openOrder(page)
  await lockNow(page)
  await setPin(page, '4821')
  await enterPin(page, '4821')
  await page.clock.runFor(4 * 60000 + 31000)
  await expect(warning(page)).toBeVisible()
  await warning(page).locator('[data-lock-stay]').click()
  await expect(warning(page)).toHaveCount(0)
  await press(page.locator('#pos-lock-warning'))
  await expect(warning(page)).toBeVisible()
  await page.keyboard.press('Escape')
  await expect(warning(page)).toHaveCount(0)
  await expect(page.locator('[data-fk="pay"]:visible')).toBeVisible()
  await page.clock.runFor(5 * 60000 + 2000)
  await expect(lockScreen(page)).toBeVisible()
})

test('idle time without a PIN signs out and comes back to the same screen', async ({page}) => {
  await page.clock.install()
  await boot(page)
  await openOrder(page)
  await page.clock.runFor(5 * 60000 + 2000)
  await expect(page.locator('.signin-view')).toBeVisible()
  await expect(lockScreen(page)).toHaveCount(0)
})

test('the kitchen display never locks itself', async ({page}) => {
  await page.clock.install()
  await boot(page, '/pos-system-management/kitchen')
  await expect(page.locator('.kitchen-view')).toBeVisible()
  await page.clock.runFor(6 * 60000)
  await expect(warning(page)).toHaveCount(0)
  await expect(page.locator('.signin-view')).toBeHidden()
})
