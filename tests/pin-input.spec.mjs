import {test, expect} from '@playwright/test'
import {CURRENT_USER} from '../concepts/app/prototype/fixtures/profile.js'
import {blockJsDelivr} from './support/browser.mjs'

const slots = (page, id) => page.locator(`#${id} + [aria-hidden="true"] > span`)
const filled = (page, id) => slots(page, id).filter({hasText: '●'})
const press = locator => locator.evaluate(node => node.click())

async function boot(page, path = '/pos-system-management/point-of-sale') {
  await blockJsDelivr(page)
  await page.goto(path)
  if (test.info().project.use.rtl)
    await page.locator('#rtl').evaluate(control => {
      control.checked = true
      control.dispatchEvent(new Event('change', {bubbles: true}))
    })
}

async function openPinDialog(page) {
  await boot(page)
  await press(page.locator('.lock-menu').first())
  await expect(page.locator('#lock-new-pin')).toBeFocused()
}

test.beforeEach(({}, info) => test.skip(!['desktop', 'mobile-touch', 'mobile-rtl'].includes(info.project.name), 'behaviour is the same in every appearance'))

test('the boxes follow one field that takes only Latin digits, left to right', async ({page}) => {
  await openPinDialog(page)
  await expect(slots(page, 'lock-new-pin')).toHaveCount(6)
  await page.keyboard.insertText('١a٢')
  await expect(page.locator('#lock-new-pin')).toHaveValue('12')
  await expect(filled(page, 'lock-new-pin')).toHaveCount(2)
  await expect(slots(page, 'lock-new-pin').nth(2)).toHaveAttribute('data-active', '')
  const [first, last] = [await slots(page, 'lock-new-pin').first().boundingBox(), await slots(page, 'lock-new-pin').last().boundingBox()]
  expect(first.x).toBeLessThan(last.x)
  expect(first.height).toBeGreaterThanOrEqual(44)
  await page.keyboard.press('Backspace')
  await expect(filled(page, 'lock-new-pin')).toHaveCount(1)
})

test('creating a PIN moves on after six digits and flags a difference early', async ({page}) => {
  await openPinDialog(page)
  await page.keyboard.insertText('482193')
  await expect(page.locator('#lock-new-pin2')).toBeFocused()
  await page.keyboard.insertText('482190')
  await expect(page.locator('#lock-new-error')).not.toBeEmpty()
  await expect(page.locator('#lock-new-pin2')).toHaveAttribute('aria-invalid', 'true')
  await page.keyboard.press('Backspace')
  await expect(page.locator('#lock-new-error')).toBeEmpty()
  await page.keyboard.insertText('3')
  await page.keyboard.press('Enter')
  await expect(page.locator('[data-lock]')).toBeVisible()
  // The sixth digit unlocks without pressing Unlock.
  await page.keyboard.insertText('482193')
  await expect(page.locator('[data-lock]')).toHaveCount(0)
})

test('Enter on a four-digit PIN moves to the confirmation', async ({page}) => {
  await openPinDialog(page)
  await page.keyboard.insertText('4821')
  await page.keyboard.press('Enter')
  await expect(page.locator('#lock-new-pin2')).toBeFocused()
  await expect(page.locator('#lock-new-error')).toBeEmpty()
})

test('the keypad fills the field used last, only in touch mode', async ({page}) => {
  await openPinDialog(page)
  const keys = page.locator('[data-action="lock-new-key"]')
  if (!test.info().project.use.hasTouch) {
    await expect(keys).toHaveCount(0)
    await page.locator('#input-device').evaluate(control => {
      control.value = 'touch'
      control.dispatchEvent(new Event('change', {bubbles: true}))
    })
  }
  const key = digit => page.locator(`[data-action="lock-new-key"][data-key="${digit}"]`)
  for (const digit of '482193') await key(digit).click()
  await expect(page.locator('#lock-new-pin2')).toBeFocused()
  for (const digit of '48') await key(digit).click()
  await expect(filled(page, 'lock-new-pin')).toHaveCount(6)
  await expect(filled(page, 'lock-new-pin2')).toHaveCount(2)
})

test('the lock screen is laid out like sign in, with its own language menu', async ({page}) => {
  await openPinDialog(page)
  await page.keyboard.insertText('4821')
  await page.keyboard.press('Enter')
  await page.keyboard.insertText('4821')
  await page.keyboard.press('Enter')
  const lock = page.locator('[data-lock]')
  await expect(lock.locator('.lp-orbs')).toHaveCount(1)
  await expect(lock.getByRole('img', {name: 'Skey ERP'})).toBeVisible()
  const menu = lock.locator('.si-language')
  await menu.locator('summary').click()
  await menu.locator('[data-si-language="ar"]').click()
  await expect(page.locator('html')).toHaveAttribute('lang', 'ar')
  await expect(menu.locator('[data-si-language-current]')).toHaveText('العربية')
  await expect(menu).toHaveJSProperty('open', true)
  await page.keyboard.press('Escape')
  await expect(menu).toHaveJSProperty('open', false)
  await expect(menu.locator('summary')).toBeFocused()
  await menu.locator('summary').click()
  await menu.locator('[data-si-language="en"]').click()
  await expect(lock.getByRole('heading')).toHaveText('Screen locked')
  // Tab stays on the lock screen with the menu open.
  await menu.locator('input:checked').focus()
  await page.keyboard.press('Tab')
  await expect(page.locator('#lock-pin')).toBeFocused()
})

test('the profile dialog uses the same field', async ({page}) => {
  await boot(page, '/system/profile?section=security')
  await page.locator('[data-profile-open-set-pin]').click()
  await page.locator('#new-pin').fill('482193')
  await expect(page.locator('#confirm-pin')).toBeFocused()
  await page.keyboard.insertText('482190')
  await expect(page.locator('#confirm-pin')).toHaveAttribute('aria-invalid', 'true')
  await page.locator('#confirm-pin').fill('482193')
  await page.locator('#set-pin-form button[type="submit"]').click()
  await expect(page.locator('#set-pin-scrim')).not.toHaveClass(/open/)
  await page.locator('[data-profile-open-set-pin]').click()
  await expect(filled(page, 'new-pin')).toHaveCount(0)
  const stored = await page.evaluate(() => localStorage.getItem('skey-proto-accounts'))
  expect(stored).toContain(CURRENT_USER.email)
})
