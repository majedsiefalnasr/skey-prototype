import {test, expect} from '@playwright/test'
import {preparePos, openTableOrder} from './support/pos.mjs'

async function openPoints(page) {
  await preparePos(page)
  await page.goto('/pos-system-management/point-of-sale')
  await expect(cardButton(page, 'main-hall')).toBeVisible()
}

const cardButton = (page, id) => page.locator(`.pos-view article[data-list-row-key="${id}"] footer button`)
const act = (page, action) => page.locator(`.pos-view [data-action="${action}"]`)
const amount = page => page.locator('#pos-pay-amount')
const shownAmount = page => page.locator('.pos-view output[for="pos-pay-take"]')
const key = (page, name) => page.locator(`.pos-view [data-fk="key-${name}"]`)
const pageOverflow = page => page.locator('.page-content').evaluate(node => node.scrollHeight - node.clientHeight)

// Table A3 holds a seeded order of 638.40.
async function openOrder(page) {
  await openPoints(page)
  await cardButton(page, 'main-hall').click()
  await openTableOrder(page, 'A3')
  await expect(page.locator('[data-fk="pay"]:visible')).toBeVisible()
}

async function addItem(page, index) {
  await page.locator('.pos-view [data-action="item"]:not([disabled])').nth(index).click()
  const save = page.locator('[data-pos-dialog] [data-action="dialog-save"]')
  if (await save.isVisible()) await save.click()
}

test.beforeEach(({}, info) => test.skip(!['desktop', 'mobile-touch'].includes(info.project.name), 'behaviour is the same in every appearance'))

test('starting at a second point offers to close the open shift first', async ({page}) => {
  await openPoints(page)
  const confirm = page.locator('#collab-confirm')
  const dialog = page.locator('[data-pos-dialog] [role="dialog"]')
  await cardButton(page, 'terrace').click()
  await expect(confirm).toContainText('Close your shift at Main hall before you start another.')
  await confirm.getByRole('button', {name: 'Cancel'}).click()
  await expect(dialog).toHaveCount(0)
  await cardButton(page, 'terrace').click()
  await confirm.getByRole('button', {name: 'Close shift'}).click()
  await expect(dialog.getByRole('listitem')).toHaveCount(3)
})

test('the amount starts at what is due, the first digit replaces it and no extra message follows', async ({page}, info) => {
  await openOrder(page)
  await page.locator('[data-fk="pay"]:visible').click()
  if (info.project.name === 'desktop') {
    await expect(amount(page)).toHaveValue('638.40')
    await expect(amount(page)).toBeFocused()
    await page.keyboard.type('20')
    await expect(amount(page)).toHaveValue('20')
    await act(page, 'quick').filter({hasText: 'Full'}).click()
    await page.keyboard.press('Backspace')
    await expect(amount(page)).toHaveValue('')
    await act(page, 'quick').filter({hasText: 'Full'}).click()
    // A click puts the caret inside the amount; the digit still replaces it.
    await amount(page).click()
    await page.keyboard.press('7')
    await expect(amount(page)).toHaveValue('7')
    await page.locator('#pos-method-card').click()
    await expect(amount(page)).toHaveValue('638.40')
    await page.locator('#pos-method-cash').click()
  } else {
    await expect(shownAmount(page)).toContainText('638.40')
    await key(page, '2').click()
    await key(page, '0').click()
    await expect(shownAmount(page)).toContainText('20.00')
    await act(page, 'quick').filter({hasText: 'Full'}).click()
    await key(page, 'back').click()
    await expect(shownAmount(page)).toContainText('0.00')
    await act(page, 'quick').filter({hasText: 'Full'}).click()
  }
  await page.locator('#pos-pay-take').click()
  await expect(page.locator('#pos-new-order')).toBeVisible()
  await expect(page.locator('.toastwrap').getByText('Payment complete')).toHaveCount(0)
})

test('a second tap after a part payment does not take the rest', async ({page}, info) => {
  const touch = info.project.name === 'mobile-touch'
  // Side by side columns keep Take under the finger.
  if (touch) await page.setViewportSize({width: 1024, height: 768})
  await openOrder(page)
  await page.locator('[data-fk="pay"]:visible').click()
  if (touch) for (const digit of '100') await key(page, digit).click()
  else await amount(page).fill('100')
  const take = page.locator('#pos-pay-take')
  if (touch) {
    await take.scrollIntoViewIfNeeded()
    const box = await take.boundingBox()
    const point = [box.x + box.width / 2, box.y + box.height / 2]
    await page.touchscreen.tap(...point)
    await page.touchscreen.tap(...point)
  } else await take.dblclick()
  await expect(act(page, 'remove-payment')).toHaveCount(1)
  if (touch) await expect(shownAmount(page)).toContainText('538.40')
  else await expect(amount(page)).toHaveValue('538.40')
})

test('a wide screen holds the order screen, and the menu and the order scroll on their own', async ({page}, info) => {
  test.skip(info.project.name !== 'desktop', 'a wide window')
  await page.setViewportSize({width: 1440, height: 760})
  await openOrder(page)
  for (let index = 0; index < 9; index++) await addItem(page, index)
  expect(await pageOverflow(page)).toBe(0)
  await expect(page.locator('[data-fk="pay"]:visible')).toBeInViewport()
  await expect(page.locator('[data-pos-line]').last()).toBeInViewport()
  const items = page.locator('.pos-view [data-pos-items]')
  expect(await items.evaluate(node => node.scrollHeight - node.clientHeight)).toBeGreaterThan(0)
  await items.evaluate(node => (node.scrollTop = node.scrollHeight))
  await act(page, 'item').last().click()
  const save = page.locator('[data-pos-dialog] [data-action="dialog-save"]')
  if (await save.isVisible()) await save.click()
  expect(await items.evaluate(node => node.scrollTop)).toBeGreaterThan(0)
  await expect(page.locator('[data-pos-line]').last()).toBeInViewport()
  await page.setViewportSize({width: 1440, height: 500})
  expect(await pageOverflow(page)).toBeGreaterThan(0)
})

test('paying with a keyboard shows the customer’s contact details', async ({page}, info) => {
  test.skip(info.project.name !== 'desktop', 'the touch bill keeps to lines and totals')
  await openOrder(page)
  await page.locator('#pos-customer').fill('0100 765')
  await page.keyboard.press('Enter')
  await page.locator('[data-fk="pay"]:visible').click()
  await expect(page.locator('.pos-view')).toContainText('0100 765 4321')
  await expect(page.locator('.pos-view')).not.toContainText('El Nozha')
})

test('on a phone the Continue card stacks its text above its buttons', async ({page}, info) => {
  test.skip(info.project.name !== 'mobile-touch', 'a phone layout')
  await openPoints(page)
  const title = await page.locator('#pos-continue-title').boundingBox()
  const button = await page.locator('.pos-view [data-fk="continue"]').boundingBox()
  expect(button.y).toBeGreaterThan(title.y + title.height)
})

test('Enter on a link or a button does not take the payment, and Enter in the amount box does', async ({page}, info) => {
  test.skip(info.project.name !== 'desktop', 'a physical keyboard')
  await openOrder(page)
  await page.locator('[data-fk="pay"]:visible').click()
  await expect(amount(page)).toBeVisible()
  await page.locator('.skip-link').focus()
  await page.keyboard.press('Enter')
  await expect(page.locator('#pos-new-order')).toHaveCount(0)
  const method = page.locator('#pos-method-card')
  await method.focus()
  await page.keyboard.press('Enter')
  await expect(method).toHaveAttribute('aria-pressed', 'true')
  await expect(page.locator('#pos-new-order')).toHaveCount(0)
  await amount(page).focus()
  await page.keyboard.press('Enter')
  await expect(page.locator('#pos-new-order')).toBeVisible()
})

test('menu items with a photo show it, as decoration, and the hover zoom does not take the click', async ({page}, info) => {
  await openOrder(page)
  const photos = page.locator('.pos-view [data-action="item"] img')
  await expect(photos).toHaveCount(5)
  expect(await photos.evaluateAll(list => list.every(image => image.getAttribute('alt') === ''))).toBe(true)
  const foul = page.locator('#pos-item-foul')
  await expect(foul).toContainText('Foul medames')
  if (!info.project.use.hasTouch) {
    await foul.locator('img').hover()
    await expect(page.locator('#customer-image-popover')).toBeVisible()
    await page.mouse.move(2, 2)
    await expect(page.locator('#customer-image-popover')).toBeHidden()
  }
  await foul.click()
  await expect(foul).toContainText('×1')
  await page.evaluate(() => localStorage.setItem('skey-pos-item-images', 'off'))
  await page.reload()
  await expect(page.locator('.pos-view [data-action="item"] img')).toHaveCount(0)
})

test('with a pointer the categories are a column beside the items and the arrow keys move through them; touch keeps the row', async ({page}, info) => {
  await openOrder(page)
  const nav = page.getByRole('navigation', {name: 'Categories'})
  const buttons = nav.locator('button')
  if (info.project.use.hasTouch) {
    await expect(nav).toHaveCSS('flex-direction', 'row')
    return
  }
  await expect(nav).toHaveCSS('flex-direction', 'column')
  const first = await buttons.nth(0).boundingBox()
  const second = await buttons.nth(1).boundingBox()
  expect(second.y).toBeGreaterThan(first.y)
  expect(second.x).toBeCloseTo(first.x, 0)
  const items = await page.locator('[data-pos-items]').boundingBox()
  expect(items.x).toBeGreaterThan(first.x + first.width)
  await buttons.nth(0).focus()
  await page.keyboard.press('ArrowDown')
  await expect(buttons.nth(1)).toBeFocused()
  await page.keyboard.press('Enter')
  await expect(buttons.nth(1)).toHaveAttribute('aria-pressed', 'true')
  // A row never runs past the list: the name and the price stay inside it.
  const overflow = await page.locator('[data-pos-items]').evaluate(node => node.scrollWidth - node.clientWidth)
  expect(overflow).toBeLessThanOrEqual(0)
})

test('the customer is found by typing a name or a mobile number; the table list follows the guests', async ({page}, info) => {
  test.skip(info.project.use.hasTouch, 'typing in the list is for a keyboard')
  await openOrder(page)
  const customer = page.locator('#pos-customer')
  await customer.click()
  await expect(page.getByRole('listbox')).toBeVisible()
  await customer.fill('zzz')
  await expect(page.getByText('No customer matches')).toBeVisible()
  await customer.fill('0100 765')
  await page.keyboard.press('Enter')
  await expect(customer).toHaveValue('Ahmed Samir')
  await expect(page.getByRole('listbox')).toBeHidden()
  // Escape puts the chosen name back.
  await customer.fill('abc')
  await page.keyboard.press('Escape')
  await expect(customer).toHaveValue('Ahmed Samir')
  // The seated table stays; free tables that seat fewer guests than 8 are not offered.
  const tables = page.locator('#pos-table')
  await expect(tables.locator('option[value="A3"]')).toHaveCount(1)
  await page.locator('#pos-guests').selectOption('8')
  const seats = await tables.locator('option').evaluateAll(list => list.map(option => option.textContent))
  expect(seats.filter(text => /· (2|4) seats/.test(text) && !text.startsWith('A3'))).toEqual([])
})

test('with a keyboard the arrows cross the categories, the items and the lines, and E, Delete, + and - act on a line', async ({page}, info) => {
  test.skip(info.project.use.hasTouch, 'these are keyboard keys')
  await openOrder(page)
  await addItem(page, 0)
  const lines = page.locator('[data-pos-line]')
  const last = lines.last()
  const before = await lines.count()
  await page.getByRole('navigation', {name: 'Categories'}).locator('button').first().focus()
  await page.keyboard.press('ArrowRight')
  await expect(page.locator('[data-pos-roving="items"] button:focus')).toHaveCount(1)
  await page.keyboard.press('ArrowRight')
  await expect(lines.first()).toBeFocused()
  await page.keyboard.press('End')
  await expect(last).toBeFocused()
  await page.keyboard.press('ArrowLeft')
  await expect(page.locator('[data-pos-roving="items"] button:focus')).toHaveCount(1)
  await page.keyboard.press('ArrowLeft')
  await expect(page.getByRole('navigation', {name: 'Categories'}).locator('button:focus')).toHaveCount(1)
  // + and - change the quantity of the focused line and keep the focus on it.
  await page.locator('[data-pos-roving="items"] button').first().focus()
  await page.keyboard.press('ArrowRight')
  await page.keyboard.press('End')
  await page.keyboard.press('+')
  await expect(last.locator('[data-action="qty"][data-delta="-1"] + span')).toHaveText('2')
  await expect(last).toBeFocused()
  await page.keyboard.press('-')
  await expect(last.locator('[data-action="qty"][data-delta="-1"] + span')).toHaveText('1')
  // E opens the item dialog; Escape closes it.
  await page.keyboard.press('e')
  await expect(page.locator('[data-pos-dialog] [role="dialog"]')).toBeVisible()
  await page.keyboard.press('Escape')
  await expect(page.locator('[data-pos-dialog] [role="dialog"]')).toHaveCount(0)
  // Delete removes the line and puts the focus in the item search.
  await page.locator('[data-pos-line]').last().focus()
  await page.keyboard.press('Delete')
  await expect(lines).toHaveCount(before - 1)
  await expect(page.locator('#pos-item-search')).toBeFocused()
})

// A real touch drag over a line (the browser sends touch pointer events).
async function dragLine(page, line, dx) {
  await line.scrollIntoViewIfNeeded()
  const box = await line.boundingBox()
  const x = box.x + box.width / 2
  const y = box.y + box.height / 2
  const touch = await page.context().newCDPSession(page)
  await touch.send('Input.dispatchTouchEvent', {type: 'touchStart', touchPoints: [{x, y}]})
  for (let step = 1; step <= 8; step++) await touch.send('Input.dispatchTouchEvent', {type: 'touchMove', touchPoints: [{x: x + (dx * step) / 8, y}]})
  await touch.send('Input.dispatchTouchEvent', {type: 'touchEnd', touchPoints: []})
  await touch.detach()
}

test('on a touch screen swiping a line toward its end edits it and toward its start removes it, mirrored in right to left', async ({page}, info) => {
  test.skip(!info.project.use.hasTouch, 'swiping is for touch')
  await openOrder(page)
  await addItem(page, 0)
  const lines = page.locator('[data-pos-line]')
  const dialog = page.locator('[data-pos-dialog] [role="dialog"]')
  const before = await lines.count()
  const fresh = () => lines.nth(before - 1)
  // A short drag does nothing and the line comes back.
  await dragLine(page, fresh(), 30)
  await expect(dialog).toHaveCount(0)
  await expect(lines).toHaveCount(before)
  await expect(fresh().locator('[data-pos-swipe]')).toHaveCSS('transform', 'none')
  // Toward the end: the item dialog opens.
  await dragLine(page, fresh(), 150)
  await expect(dialog).toBeVisible()
  await page.keyboard.press('Escape')
  await expect(dialog).toHaveCount(0)
  // A line the kitchen has cannot be edited, but its removal asks why.
  const sent = lines.first()
  await dragLine(page, sent, 150)
  await expect(dialog).toHaveCount(0)
  await dragLine(page, sent, -150)
  await expect(dialog).toBeVisible()
  await expect(dialog).toContainText('Cancel this item?')
  await page.keyboard.press('Escape')
  await expect(dialog).toHaveCount(0)
  // Toward the start removes a line that was not sent.
  await dragLine(page, fresh(), -150)
  await expect(lines).toHaveCount(before - 1)
  // Right to left mirrors it: the same drag to the right now removes.
  await addItem(page, 0)
  await page.evaluate(() => (document.documentElement.dir = 'rtl'))
  await dragLine(page, fresh(), 150)
  await expect(lines).toHaveCount(before - 1)
})
