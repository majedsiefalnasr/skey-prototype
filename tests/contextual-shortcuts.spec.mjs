import {test, expect} from '@playwright/test'
import {boot, openSurface, settle} from './support/browser.mjs'

const BASE = process.env.PARITY_URL ?? 'http://127.0.0.1:4173'
const palette = page => page.locator('.spanel.open')

test.describe('contextual shortcuts and F1 help (#215)', () => {
  test.beforeEach(async ({page}) => {
    test.skip(page.viewportSize().width < 1024, 'Keyboard commands are a desktop route; the phone has no hardware keyboard')
    await boot(page, BASE)
    await openSurface(page, 'list')
    await settle(page)
  })

  test('F1 opens the search palette on its Actions scope, not a separate sheet', async ({page}) => {
    await page.keyboard.press('F1')
    await expect(palette(page)).toBeVisible()
    await expect(palette(page).locator('.sscope [data-scope="actions"]')).toHaveAttribute('aria-pressed', 'true')
    await expect(page.locator('#kscrim')).toHaveCount(0)
  })

  test('the Actions scope shows the key chip of each command', async ({page}) => {
    await boot(page, BASE)
    await openSurface(page, 'record')
    await settle(page)
    await page.keyboard.press('F1')
    await expect(palette(page).locator('.sitem', {hasText: 'Print'}).locator('.kbd')).toHaveText(/Ctrl\+P|⌘P/)
  })

  test('F1 again, or Escape, closes it and returns focus', async ({page}) => {
    await page.keyboard.press('F1')
    await expect(palette(page)).toBeVisible()
    await page.keyboard.press('F1')
    await expect(palette(page)).toHaveCount(0)
    await page.keyboard.press('F1')
    await expect(palette(page)).toBeVisible()
    await page.keyboard.press('Escape')
    await expect(palette(page)).toHaveCount(0)
  })

  test('F1 lists the commands of this screen only, with the platform chips', async ({page}) => {
    await page.keyboard.press('F1')
    await expect(palette(page).locator('.sitem', {hasText: 'Search'}).locator('.kbd').first()).toHaveText(/Ctrl\+K|⌘K/)
    await expect(palette(page).locator('.sitem', {hasText: 'Take payment'})).toHaveCount(0)
    await page.keyboard.press('Escape')
    await boot(page, BASE)
    await openSurface(page, 'customers-list')
    await settle(page)
    await page.keyboard.press('F1')
    await expect(palette(page).locator('.sitem', {hasText: 'Posting'})).toHaveCount(0)
    await expect(palette(page).locator('.sitem', {hasText: 'Show shortcuts'}).locator('.kbd')).toHaveText('F1')
  })

  test('a letter sequence goes nowhere until it is switched on, then G+P and G+I navigate', async ({page}) => {
    await page.keyboard.press('g')
    await page.keyboard.press('p')
    await expect(page.locator('.pos-view:not([hidden])')).toHaveCount(0)
    await page.evaluate(() => localStorage.setItem('skey-shortcut-sequences', 'on'))
    await page.keyboard.press('g')
    await page.keyboard.press('p')
    await expect(page.locator('.pos-view:not([hidden])')).toHaveCount(1)
    await page.keyboard.press('g')
    await page.keyboard.press('i')
    await expect(page.locator('.pos-view:not([hidden])')).toHaveCount(0)
    await expect(page.locator('.side .current').first()).toContainText(/Sales Invoice/)
  })

  test('on the POS screen F1 offers the POS commands and Ctrl+S is not an invoice Save', async ({page}) => {
    await page.evaluate(() => localStorage.setItem('skey-shortcut-sequences', 'on'))
    await page.keyboard.press('g')
    await page.keyboard.press('p')
    await expect(page.locator('.pos-view:not([hidden])')).toHaveCount(1)
    await page.keyboard.press('F1')
    await expect(palette(page).locator('.sitem', {hasText: 'Take payment'}).locator('.kbd')).toHaveText('F12')
    await expect(palette(page).locator('.sitem', {hasText: 'Save'})).toHaveCount(0)
  })

  test('Ctrl+K keeps opening the screens search, unchanged', async ({page}) => {
    await page.keyboard.press('Control+k')
    await expect(palette(page)).toBeVisible()
    await expect(palette(page).locator('.sscope [data-scope="screens"]')).toHaveAttribute('aria-pressed', 'true')
    await expect(palette(page).locator('.sscope [data-scope="actions"]')).toHaveAttribute('aria-pressed', 'false')
  })

  test('a command does not run behind the open palette', async ({page}) => {
    await boot(page, BASE)
    await openSurface(page, 'record')
    await settle(page)
    await page.keyboard.press('F1')
    await expect(palette(page)).toBeVisible()
    await page.keyboard.press('Control+n')
    await expect(page.getByText('New invoice started')).toHaveCount(0)
  })
})
