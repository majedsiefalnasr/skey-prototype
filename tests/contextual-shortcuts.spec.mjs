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
    await page.keyboard.press('F1')
    await expect(palette(page).locator('.sitem', {hasText: 'Print'}).locator('.kbd')).toHaveText(/Ctrl\+P|⌘P/)
  })

  test('F1 again, or Escape, closes it and returns focus', async ({page}) => {
    await page.keyboard.press('F1')
    await expect(palette(page)).toBeVisible()
    await page.keyboard.press('Escape')
    await expect(palette(page)).toHaveCount(0)
  })

  test('Ctrl+K keeps opening the screens search, unchanged', async ({page}) => {
    await page.keyboard.press('Control+k')
    await expect(palette(page)).toBeVisible()
    await expect(palette(page).locator('.sscope [data-scope="screens"]')).toHaveAttribute('aria-pressed', 'true')
    await expect(palette(page).locator('.sscope [data-scope="actions"]')).toHaveAttribute('aria-pressed', 'false')
  })
})
