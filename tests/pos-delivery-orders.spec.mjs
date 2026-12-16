import {test, expect} from '@playwright/test'
import {blockJsDelivr} from './support/browser.mjs'

// Follow delivery orders is the delivery coordinator's screen on the shared list.
// Each test opens it fresh, so the sample orders are back in their stages.
async function openDelivery(page) {
  await blockJsDelivr(page)
  await page.goto('/pos-system-management/follow-delivery-orders')
  await expect(page.locator('.delivery-orders-view h1')).toContainText('Follow delivery orders')
  await expect(page.locator('.delivery-orders-view article[data-list-row-key]').first()).toBeVisible()
}

const view = page => page.locator('.delivery-orders-view')
const card = (page, number) => view(page).locator(`article[data-order="${number}"]`)
const badge = (page, number) => card(page, number).locator('.badge').first()

test('every stage has its orders, and the breadcrumb names the screen', async ({page}) => {
  await openDelivery(page)
  await expect(view(page).locator('article[data-list-row-key]')).toHaveCount(8)
  await expect(view(page).locator('.crumbs [aria-current="page"]')).toHaveText('Follow delivery orders')
  await expect(badge(page, 1051)).toHaveText(/preparing/i)
  await expect(badge(page, 1053)).toHaveText(/ready/i)
  await expect(badge(page, 1055)).toHaveText(/out for delivery/i)
})

test('a ready order goes out only after a driver is chosen', async ({page}) => {
  await openDelivery(page)
  const send = card(page, 1053).locator('[data-action="send-out"]')
  await expect(send).toBeDisabled()
  await card(page, 1053).locator('select').selectOption('youssef')
  await expect(send).toBeEnabled()
  await send.click()
  await expect(badge(page, 1053)).toHaveText(/out for delivery/i)
})

test('an order out is delivered, or not delivered with a reason and sent again', async ({page}) => {
  await openDelivery(page)
  await card(page, 1055).locator('[data-action="deliver"]').click()
  await expect(badge(page, 1055)).toHaveText(/delivered/i)

  await card(page, 1056).locator('[data-action="fail"]').click()
  const confirm = page.locator('#delivery-failure-confirm')
  const note = page.locator('#delivery-failure-note')
  const mark = page.locator('label[for="delivery-failure-note"] span[aria-hidden="true"]')
  await expect(mark).toBeHidden()
  await expect(confirm).toBeDisabled()
  const other = page.locator('input[value="other"]')
  await other.check()
  await expect(mark).toHaveText('*')
  await expect(note).toHaveJSProperty('required', true)
  await expect(confirm).toBeDisabled()
  await page.locator('input[name="delivery-failure-reason"]').first().check()
  await expect(mark).toBeHidden()
  await expect(note).toHaveJSProperty('required', false)
  await expect(confirm).toBeEnabled()
  await other.check()
  await note.fill('Gate was locked')
  await expect(confirm).toBeEnabled()
  await confirm.click()
  await expect(page.locator('.delivery-orders-view [role="dialog"]')).toHaveCount(0)
  await expect(badge(page, 1056)).toHaveText(/not delivered/i)

  await card(page, 1056).locator('[data-action="again"]').click()
  await expect(badge(page, 1056)).toHaveText(/ready/i)
})

test('Cash to collect keeps a delivered order until the cashier has the cash, and drops one not delivered', async ({page}, info) => {
  test.skip(info.project.name !== 'desktop', 'the statistics start collapsed on a phone')
  await openDelivery(page)
  const cash = view(page).locator('.data-stat-card', {hasText: 'Cash to collect'})
  const amount = async () => Number(((await cash.innerText()).match(/(\d[\d,]*(?:\.\d+)?)\s*EGP/) || [])[1]?.replace(/,/g, ''))
  const total = async number => Number(((await card(page, number).innerText()).match(/(\d[\d,]*(?:\.\d+)?)\s*EGP/) || [])[1]?.replace(/,/g, ''))
  const start = await amount()
  const cod1055 = await total(1055)
  expect(start).toBeGreaterThan(cod1055)

  // Order 1055 is cash on delivery and out: delivering it leaves the cash with the driver.
  await card(page, 1055).locator('[data-action="deliver"]').click()
  await expect(badge(page, 1055)).toHaveText(/delivered/i)
  expect(await amount()).toBe(start)

  // Order 1058 was not delivered, so its cash is not expected: the total excludes it.
  await expect(badge(page, 1058)).toHaveText(/not delivered/i)
  const cod1058 = await total(1058)
  expect(cod1058).toBeGreaterThan(0)
  await card(page, 1058).locator('[data-action="again"]').click()
  await expect(badge(page, 1058)).toHaveText(/ready/i)
  expect(await amount()).toBe(start + cod1058)
})

test('the age refresh keeps the search focused', async ({page}, info) => {
  test.skip(info.project.name !== 'desktop', 'the age refresh is shared across projects')
  await page.clock.install()
  await openDelivery(page)
  const search = view(page).locator('[data-list-search]')
  await search.fill('1055')
  await expect(search).toBeFocused()
  const age = card(page, 1055).getByText(/^Out for \d+ min$/)
  const before = await age.innerText()
  await search.press('Home')
  await page.clock.fastForward(61_000)
  await expect(age).not.toHaveText(before)
  await expect(search).toBeFocused()
  await expect(search).toHaveValue('1055')
  await expect(search).toHaveJSProperty('selectionStart', 0)
})

test('the list and the board show the same orders as the cards', async ({page}, info) => {
  test.skip(info.project.name !== 'desktop', 'view switching is the same in every appearance')
  await openDelivery(page)
  const menu = view(page).locator('details:has([data-list-view]) > summary')
  await menu.click()
  await view(page).locator('[data-list-view="kanban"]').click()
  await expect(view(page).locator('[data-kanban-column]')).toHaveCount(5)
  await expect(view(page).locator('.data-kanban-card')).toHaveCount(8)
  await menu.click()
  await view(page).locator('[data-list-view="list"]').click()
  await expect(view(page).locator('tbody tr')).toHaveCount(8)
})

test('Arabic reads right to left', async ({page}, info) => {
  test.skip(info.project.name !== 'desktop', 'one Arabic pass is enough')
  await openDelivery(page)
  await page.locator('#rtl').evaluate(control => {
    control.checked = true
    control.dispatchEvent(new Event('change', {bubbles: true}))
  })
  await expect(view(page).locator('h1')).toContainText('متابعة طلبات التوصيل')
  await expect(badge(page, 1053)).toContainText('جاهز')
})
