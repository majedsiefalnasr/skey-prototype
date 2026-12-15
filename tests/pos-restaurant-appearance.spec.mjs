import {test, expect} from '@playwright/test'
import {isCutOff, openTableOrder, pointCard, preparePos, POS_PATH} from './support/pos.mjs'
import {contrastOf} from './support/contrast.mjs'
import {restaurantScreen} from './support/restaurant-screen.mjs'

// The Chef and Waiter details and the delivery failure dialog, in the
// appearances the other specs of these screens skip: a phone read right to
// left, dark, and high contrast. Their text assertions pass on a clipped or
// unreadable cell, so these also measure the boxes and the colours.
const CHEF = ['mobile-rtl', 'desktop-dark', 'desktop-high-contrast-light']
const WAITER = ['mobile-rtl', 'desktop-dark', 'desktop-high-contrast-dark']
const phone = info => info.project.name === 'mobile-rtl'
const contrast = info => (info.project.name.includes('high-contrast') ? 7 : 4.5)

// The phone has no sidebar to move by, so it moves inside the app the way the
// browser's own history does; the desktop uses the sidebar.
async function moveTo(page, info, name, path) {
  if (phone(info)) {
    await page.evaluate(to => {
      history.pushState({routeIdx: history.length}, '', to)
      dispatchEvent(new PopStateEvent('popstate', {state: history.state}))
    }, path)
  } else {
    await restaurantScreen(page, name)
  }
}

const rightToLeft = page => page.locator('#rtl').evaluate(control => {
  control.checked = true
  control.dispatchEvent(new Event('change', {bubbles: true}))
})

const noSidewaysPage = page => page.evaluate(() => document.documentElement.scrollWidth <= document.documentElement.clientWidth)

async function chooseView(page, scope, view) {
  const option = page.locator(`${scope} [data-list-view="${view}"]`)
  await option.locator('xpath=ancestor::details/summary').click()
  await option.click()
}

async function sendKoftaWithNote(page) {
  await preparePos(page)
  await page.goto(POS_PATH)
  await page.locator('.pos-view article[data-list-row-key="main-hall"] footer button').click()
  await openTableOrder(page, 'A3')
  await page.locator('.pos-view [data-action="item"]', {hasText: 'Kofta'}).click()
  await page.locator('#pos-item-note').fill(`No onions ${'extrasauce'.repeat(6)}`)
  await page.locator('[data-pos-dialog] [data-action="dialog-save"]').click()
  await page.locator('#pos-send-kitchen').click()
  await page.locator('.pos-view [data-pos-line] [data-action="remove"]').first().click()
  await page.locator('input[name="pos-void-reason"][value="changed-mind"]').check()
  await page.locator('#pos-void-confirm').click()
  await expect(page.locator('[data-pos-dialog] [role="dialog"]')).toHaveCount(0)
}

test('the Chef list and board keep kitchen notes and cancellations readable', async ({page}, info) => {
  test.skip(!CHEF.includes(info.project.name), 'the appearances the Chef display specs skip')
  await sendKoftaWithNote(page)
  await moveTo(page, info, 'Chef display', '/pos-system-management/kitchen')
  await expect(page.locator('.kitchen-view article').first()).toBeVisible()
  if (phone(info)) await rightToLeft(page)

  await chooseView(page, '.kitchen-view', 'list')
  const row = page.locator('.kitchen-view tr[data-list-row-key="1041"]')
  const cell = row.locator('td[data-col="itemsLabel"]')
  await expect(cell).toContainText('extrasauce')
  // Read right to left, the labels are Arabic: none of the English text is left.
  for (const english of ['Kitchen note', 'Cancelled:']) {
    if (phone(info)) await expect(cell).not.toContainText(english)
    else await expect(cell).toContainText(english)
  }
  await expect.poll(() => isCutOff(cell)).toBe(false)
  await expect(cell).toHaveCSS('white-space', 'normal')
  expect((await cell.boundingBox()).width).toBeGreaterThanOrEqual(200)
  expect(await contrastOf(cell)).toBeGreaterThanOrEqual(contrast(info))
  expect(await noSidewaysPage(page)).toBe(true)

  await chooseView(page, '.kitchen-view', 'kanban')
  const board = page.locator('.kitchen-view .data-kanban-card[data-list-row-key="1041"]')
  await expect(board).toContainText('extrasauce')
  if (phone(info)) await expect(board).not.toContainText('Kitchen note')
  else await expect(board).toContainText('Kitchen note')
  expect(await board.evaluate(el => el.scrollWidth <= el.clientWidth)).toBe(true)
  expect(await contrastOf(board)).toBeGreaterThanOrEqual(contrast(info))
  expect(await noSidewaysPage(page)).toBe(true)
})

test('a station filter keeps each Chef list row and board card to that station\'s own details', async ({page}, info) => {
  test.skip(!CHEF.includes(info.project.name), 'the appearances the Chef display specs skip')
  await sendKoftaWithNote(page)
  await moveTo(page, info, 'Chef display', '/pos-system-management/kitchen')
  await expect(page.locator('.kitchen-view article').first()).toBeVisible()
  if (phone(info)) await rightToLeft(page)
  const station = id => page.locator(`.kitchen-view [data-kitchen-station] button[data-value="${id}"]`)
  const row = page.locator('.kitchen-view tr[data-list-row-key="1041"]')
  const card = page.locator('.kitchen-view .data-kanban-card[data-list-row-key="1041"]')

  for (const view of ['list', 'kanban']) {
    await chooseView(page, '.kitchen-view', view)
    const shown = view === 'list' ? row.locator('td[data-col="itemsLabel"]') : card

    // Grill: the Kofta with its note and its cancellation, and nothing of the other stations.
    await station('grill').click()
    await expect(shown).toContainText('extrasauce')
    await expect(shown).toContainText(phone(info) ? 'كفتة' : 'Kofta')
    await expect(shown).not.toContainText(phone(info) ? 'نعناع' : 'Lemon mint')
    await expect(shown).not.toContainText(phone(info) ? 'أرز' : 'Rice')
    if (view === 'list') await expect.poll(() => isCutOff(shown)).toBe(false)
    expect(await contrastOf(shown)).toBeGreaterThanOrEqual(contrast(info))

    // Drinks: the lemon mint only; the Kofta note and its cancellation stay at the grill.
    await station('drinks').click()
    await expect(shown).toContainText(phone(info) ? 'نعناع' : 'Lemon mint')
    await expect(shown).not.toContainText('extrasauce')
    await expect(shown).not.toContainText(phone(info) ? 'كفتة' : 'Kofta')
    expect(await contrastOf(shown)).toBeGreaterThanOrEqual(contrast(info))

    // A station with nothing of this order does not list it.
    await station('cold').click()
    await expect(view === 'list' ? row : card).toHaveCount(0)
    await station('all').click()
    expect(await noSidewaysPage(page)).toBe(true)
  }
})

test('a Chef list row and board card are marked ready by keyboard, for the right order only', async ({page}, info) => {
  test.skip(!CHEF.includes(info.project.name), 'the appearances the Chef display specs skip')
  await sendKoftaWithNote(page)
  await moveTo(page, info, 'Chef display', '/pos-system-management/kitchen')
  await expect(page.locator('.kitchen-view article').first()).toBeVisible()
  if (phone(info)) await rightToLeft(page)

  // List: the row menu opens with Enter, its action is reachable and works by keyboard.
  await chooseView(page, '.kitchen-view', 'list')
  const rows = page.locator('.kitchen-view tr[data-list-row-key]')
  const row = page.locator('.kitchen-view tr[data-list-row-key="1041"]')
  const menuItem = command => page.locator(`[role="menuitem"][data-list-row-action="page"][data-command="${command}"]:visible`)
  // The one action a row's menu offers, read by opening the menu with the keyboard.
  const actionOf = async target => {
    await target.locator('summary').focus()
    await page.keyboard.press('Enter')
    const item = page.locator('[role="menuitem"][data-list-row-action="page"]:visible')
    await expect(item).toHaveCount(1)
    const command = await item.getAttribute('data-command')
    await page.keyboard.press('Escape')
    await expect(item).toHaveCount(0)
    return command
  }
  const keys = await rows.evaluateAll(all => all.map(element => element.dataset.listRowKey))
  const before = {}
  for (const key of keys) before[key] = await actionOf(page.locator(`.kitchen-view tr[data-list-row-key="${key}"]`))
  expect(before['1041']).toBe('ready-order')
  expect(keys.length).toBeGreaterThan(1)

  await row.locator('summary').focus()
  await page.keyboard.press('Enter')
  const mark = menuItem('ready-order')
  await expect(mark).toBeVisible()
  await mark.focus()
  await expect(mark).toBeFocused()
  await page.keyboard.press('Enter')

  // The order that was chosen turns ready (its action becomes Reset); no other row changes.
  for (const key of keys) {
    const after = await actionOf(page.locator(`.kitchen-view tr[data-list-row-key="${key}"]`))
    expect(after, `order ${key}`).toBe(key === '1041' ? 'reset-order' : before[key])
  }

  // Board: the card's own button is reached and pressed by keyboard; it names its order.
  await chooseView(page, '.kitchen-view', 'kanban')
  const card = page.locator('.kitchen-view .data-kanban-card[data-list-row-key="1041"]')
  const button = card.locator('[data-action="reset-order"], [data-action="ready-order"]')
  await expect(button).toHaveAttribute('data-action', 'reset-order')
  await button.focus()
  await expect(button).toBeFocused()
  await page.keyboard.press('Enter')
  await expect(card.locator('[data-action="ready-order"]')).toHaveAttribute('data-order', '1041')
  expect(await noSidewaysPage(page)).toBe(true)
})

test('the Waiter card, list and Served action keep their options readable and reachable', async ({page}, info) => {
  test.skip(!WAITER.includes(info.project.name), 'the appearances the Waiter display specs skip')
  await page.route('https://cdn.jsdelivr.net/**', route => route.abort())
  await page.goto('/pos-system-management/kitchen')
  await page.locator('.kitchen-view article[data-order="1041"] [data-action="ready-order"]').click()
  await moveTo(page, info, 'Waiter display', '/pos-system-management/waiter-display')
  await expect(page.locator('.waiter-display-view h1')).toBeVisible()
  if (phone(info)) await rightToLeft(page)

  const items = page.locator('.waiter-display-view [data-waiter-table] [data-waiter-item]')
  await expect(items).toHaveCount(2)
  const first = items.first()
  if (phone(info)) {
    await expect(first).not.toContainText('Regular')
    await expect(first.getByRole('button')).not.toHaveAccessibleName(/Mark/)
  } else {
    await expect(first).toContainText('Regular · Rice')
  }
  const options = first.locator('.text-muted').first()
  await expect(options).toBeVisible()
  expect(await contrastOf(options)).toBeGreaterThanOrEqual(contrast(info))
  expect(await noSidewaysPage(page)).toBe(true)

  await chooseView(page, '.waiter-display-view', 'list')
  const row = page.locator('.waiter-display-view tr[data-list-row-key="A3"]')
  const cell = row.locator('td[data-col="itemsLabel"]')
  await expect.poll(() => isCutOff(cell)).toBe(false)
  const menu = row.locator('summary')
  await menu.focus()
  await page.keyboard.press('Enter')
  await expect(page.getByRole('menuitem').first()).toBeVisible()
  await page.keyboard.press('Escape')

  await chooseView(page, '.waiter-display-view', 'cards')
  const served = items.first().locator('[data-action="serve"]')
  await served.focus()
  await expect(served).toBeFocused()
  await page.keyboard.press('Enter')
  await expect(items).toHaveCount(1)
})

test('the delivery failure dialog keeps its note by keyboard and shows a readable required mark', async ({page}, info) => {
  test.skip(!CHEF.includes(info.project.name), 'the appearances the Delivery specs skip')
  await page.route('https://cdn.jsdelivr.net/**', route => route.abort())
  await page.goto('/pos-system-management/follow-delivery-orders')
  const view = page.locator('.delivery-orders-view')
  await expect(view.locator('article[data-list-row-key]').first()).toBeVisible()
  if (phone(info)) await rightToLeft(page)
  await view.locator('article[data-order="1056"] [data-action="fail"]').click()

  const radios = page.locator('input[name="delivery-failure-reason"]')
  const other = page.locator('input[value="other"]')
  const note = page.locator('#delivery-failure-note')
  const mark = page.locator('label[for="delivery-failure-note"] span[aria-hidden="true"]')
  await other.focus()
  await page.keyboard.press('Space')
  await expect(mark).toBeVisible()
  expect(await contrastOf(mark)).toBeGreaterThanOrEqual(contrast(info))
  await note.fill('Gate was locked')
  await radios.first().focus()
  await page.keyboard.press('Space')
  await expect(radios.first()).toBeFocused()
  await expect(mark).toBeHidden()
  await other.focus()
  await page.keyboard.press('Space')
  await expect(other).toBeFocused()
  await expect(note).toHaveValue('Gate was locked')
  expect(await noSidewaysPage(page)).toBe(true)
})
