import {test, expect} from '@playwright/test'
import {boot, keyboardModifier, openSurface, settle} from './support/browser.mjs'
import {preparePos, openTableOrder, openShift} from './support/pos.mjs'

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

  test('Save on an invalid invoice reports validation and New inside a text field does not start an invoice', async ({page}) => {
    const item = page.getByRole('textbox', {name: 'Item'}).first()
    await item.fill('')
    await item.focus()
    const modifier = await keyboardModifier(page)
    await page.keyboard.press(`${modifier}+s`)
    await expect(item).toHaveAttribute('aria-invalid', 'true')
    await expect(page.getByText('Could not save the invoice', {exact: true})).toBeVisible()
    await page.keyboard.press(`${modifier}+n`)
    await expect(page.getByText('New invoice started')).toHaveCount(0)
  })
})

test.describe('POS order: F2 and F12 run once, on the order screen only', () => {
  const openOrder = async page => {
    await openTableOrder(page, 'A3')
    // The closing table dialog stays visible for its exit motion. Shortcuts
    // are deliberately guarded until it has finished closing.
    await expect(page.locator('[aria-modal="true"]:visible')).toHaveCount(0)
    await expect(page.locator('.pos-view[data-screen="order"]')).toBeVisible()
  }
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
    await openOrder(page)
    await expect(page.locator('[data-fk="pay"]:visible')).toBeVisible()
    const search = page.locator('#pos-item-search')
    await page.locator('#pos-guests').focus()
    await expect(page.locator('#pos-guests')).toBeFocused()
    await page.keyboard.press('F2')
    await expect(search).toBeFocused()
    await search.fill('x')
    await expect(search).toHaveValue('x')
    await search.press('Control+F12')
    await expect(page.locator('.pos-view[data-screen="order"]')).toHaveCount(1)
    await expect(search).toBeFocused()
    await search.press('F12')
    // One press, one step: the order did not run on to the done screen.
    await expect(page.locator('.pos-view[data-screen="payment"]')).toHaveCount(1)
  })

  for (const fieldId of ['pos-customer', 'pos-table', 'pos-guests']) {
    test(`F2 and F12 work from ${fieldId} without completing payment`, async ({page}) => {
      await openOrder(page)
      const field = page.locator(`#${fieldId}`)
      await field.focus()
      await expect(field).toBeFocused()
      await field.press('F2')
      await expect(page.locator('#pos-item-search')).toBeFocused()
      await field.press('F12')
      await expect(page.locator('.pos-view[data-screen="payment"]')).toHaveCount(1)
    })
  }

  test('F2 and F12 do not escape an item-edit dialog', async ({page}) => {
    await openOrder(page)
    await page.locator('.pos-view [data-action="item"]:not([disabled])').first().click()
    await page.locator('[data-action="edit-line"]').first().click()
    const dialog = page.locator('[data-pos-dialog] [role="dialog"]')
    await expect(dialog).toBeVisible()
    await page.keyboard.press('F2')
    await page.keyboard.press('F12')
    await expect(dialog).toBeVisible()
    await expect(page.locator('#pos-item-search')).not.toBeFocused()
    await expect(page.locator('.pos-view[data-screen="order"]')).toHaveCount(1)
  })

  test('F12 keeps an invalid dine-in order on the order screen and explains why', async ({page}) => {
    await openOrder(page)
    const table = page.locator('#pos-table')
    await table.selectOption('')
    await table.press('F12')
    await expect(page.locator('.pos-view[data-screen="order"]')).toHaveCount(1)
    await expect(page.getByText('Choose a table before payment.', {exact: true})).toBeVisible()
  })
})

test('a pending barcode in retail item search cannot trigger payment', async ({page}) => {
  await preparePos(page)
  await page.goto('/pos-system-management/point-of-sale')
  await openShift(page, 'clothing-store')
  await expect(page.locator('[aria-modal="true"]:visible')).toHaveCount(0)
  const search = page.locator('#pos-item-search')
  await search.press('F12')
  await expect(page.locator('.pos-view[data-screen="order"]')).toHaveCount(1)
  await expect(page.locator('.toast').filter({hasText: 'No items yet'})).toBeVisible()
  await search.fill('6221001001011')
  await search.press('Enter')
  await expect(page.locator('[data-pos-line]').first()).toBeVisible()
  await search.fill('62210010')
  await search.press('F12')
  await expect(page.locator('.pos-view[data-screen="order"]')).toHaveCount(1)
  await expect(search).toHaveValue('62210010')
  await expect(search).toBeFocused()
  await search.press('F2')
  await expect(search).toHaveValue('62210010')
  await search.fill('6221001001011')
  await search.press('Enter')
  await expect(search).toHaveValue('')
  await search.fill('3')
  await search.press('F12')
  await expect(page.locator('.pos-view[data-screen="payment"]')).toHaveCount(1)
})

test('holding F12 on an empty order shows one notice, not a stack', async ({page}) => {
  await preparePos(page)
  await page.goto('/pos-system-management/point-of-sale')
  await openShift(page, 'clothing-store')
  await expect(page.locator('[aria-modal="true"]:visible')).toHaveCount(0)
  const search = page.locator('#pos-item-search')
  await search.focus()
  for (let i = 0; i < 3; i++) await page.keyboard.down('F12')
  await page.keyboard.up('F12')
  await expect(page.locator('.toast').filter({hasText: 'No items yet'})).toHaveCount(1)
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
