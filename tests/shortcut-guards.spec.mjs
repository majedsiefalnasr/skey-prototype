import {test, expect} from '@playwright/test'
import {boot, openSurface, settle} from './support/browser.mjs'
import {preparePos, openTableOrder} from './support/pos.mjs'

// #215: real-browser proof for the guards, the POS F2/F12 routing and the Profile opt-in.
const BASE = process.env.PARITY_URL ?? 'http://127.0.0.1:4173'
const palette = page => page.locator('.spanel.open')
const cardButton = (page, id) => page.locator(`.pos-view article[data-list-row-key="${id}"] footer button`)

test.beforeEach(({}, info) => test.skip(info.project.name !== 'desktop', 'keyboard routes are checked once, on desktop'))

test.describe('commands stay out of editable fields', () => {
  test.beforeEach(async ({page}) => {
    await boot(page, BASE)
    await openSurface(page, 'record')
    await settle(page)
    await page.locator('#mode').selectOption('create', {force: true})
    await settle(page)
  })

  const editableField = async page => {
    const field = page.locator('input[id^="record-field"]:visible:not([readonly]):not([disabled])').first()
    await field.focus()
    await expect(field).toBeFocused()
    return field
  }

  test('Ctrl+K and F1 inside a text field leave the field alone', async ({page}) => {
    const field = await editableField(page)
    await page.keyboard.press('Control+k')
    await page.keyboard.press('F1')
    await expect(palette(page)).toHaveCount(0)
    await expect(field).toBeFocused()
  })

  test('Ctrl+S and Ctrl+N inside a text field do not save or start an invoice', async ({page}) => {
    await editableField(page)
    await page.keyboard.press('Control+s')
    await page.keyboard.press('Control+n')
    await expect(page.getByText('Nothing to save')).toHaveCount(0)
    await expect(page.getByText('New invoice started')).toHaveCount(0)
  })
})

test.describe('POS order: F2 and F12 run once, on the order screen only', () => {
  test.beforeEach(async ({page}) => {
    await preparePos(page)
    await page.goto('/pos-system-management/point-of-sale')
    await expect(cardButton(page, 'main-hall')).toBeVisible()
    await cardButton(page, 'main-hall').click()
  })

  test('on the tables screen F2 and F12 do nothing', async ({page}) => {
    await page.keyboard.press('F2')
    await page.keyboard.press('F12')
    await expect(page.locator('#pos-item-search')).toHaveCount(0)
    await expect(page.locator('.pos-view[data-screen="tables"]')).toHaveCount(1)
  })

  test('on the order screen F2 focuses the item search and F12 goes to payment, Ctrl+F12 does not', async ({page}) => {
    await openTableOrder(page, 'A3')
    await expect(page.locator('[data-fk="pay"]:visible')).toBeVisible()
    await page.locator('.pos-view h1, .pos-view [data-pos-strip]').first().click({trial: true}).catch(() => {})
    await page.keyboard.press('F2')
    await expect(page.locator('#pos-item-search')).toBeFocused()
    await page.locator('#pos-item-search').blur()
    await page.keyboard.press('Control+F12')
    await expect(page.locator('.pos-view[data-screen="order"]')).toHaveCount(1)
    await page.keyboard.press('F12')
    // One press, one step: the order did not run on to the done screen.
    await expect(page.locator('.pos-view[data-screen="payment"]')).toHaveCount(1)
  })
})

test('the letter shortcut preference is kept from Profile, across a reload', async ({page}) => {
  await boot(page, BASE)
  await page.goto('/system/profile')
  await settle(page)
  const toggle = page.locator('[data-shortcut-sequences]')
  if (!(await toggle.isVisible())) await page.locator('[data-profile-scroll-section="appearance"]').first().click()
  await expect(toggle).not.toBeChecked()
  await toggle.check()
  await page.reload()
  await settle(page)
  if (!(await toggle.isVisible())) await page.locator('[data-profile-scroll-section="appearance"]').first().click()
  await expect(toggle).toBeChecked()
  await page.locator('body').click({position: {x: 5, y: 5}})
  await page.keyboard.press('g')
  await page.keyboard.press('c')
  await expect(page.locator('.side .current').first()).toContainText(/Customers/)
})
