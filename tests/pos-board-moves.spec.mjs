import {test, expect} from '@playwright/test'
import {POS_PATH, pointCard, preparePos} from './support/pos.mjs'

// Dragging an order to another status runs the step its button runs. A step
// that is cancelled, or refused, leaves the card where it was.
// Wide enough to show all five columns: a drag cannot reach one scrolled away.
test.use({viewport: {width: 1920, height: 1080}})
test.beforeEach(({}, info) => test.skip(info.project.name !== 'desktop', 'drag and drop is pointer-only'))

const card = (page, number) => page.locator(`.pos-view .data-kanban-card[data-list-row-key="${number}"]`)
const column = (page, status) => page.locator(`.pos-view [data-kanban-column="${status}"]`)

async function openBoard(page) {
  await preparePos(page)
  await page.goto(POS_PATH)
  // The point already has an open shift in the fixtures, so its card enters it.
  await pointCard(page, 'main-hall').click()
  await expect(page.locator('[data-pos-strip]')).toBeVisible()
  await page.locator('[data-pos-sections] [data-value="orders"]').click()
  await page.locator('.pos-view details:has([data-list-view]) > summary:visible').click()
  await page.locator('.pos-view [data-list-view="kanban"]:visible').click()
  await expect(card(page, 1043)).toBeVisible()
}

test('order cards translate their status in Arabic', async ({page}) => {
  await openBoard(page)
  await expect(card(page, 1042).locator('[data-state-indicator]')).toHaveText('In progress')
  await page.locator('#rtl').evaluate(control => {
    control.checked = true
    control.dispatchEvent(new Event('change', {bubbles: true}))
  })
  await expect(card(page, 1042).locator('[data-state-indicator]')).toHaveText('قيد التنفيذ')
})

async function drag(page, number, status) {
  await card(page, number).dragTo(page.locator(`.pos-view [data-kanban-drop="${status}"]`))
}

test('an order in progress is held, and a held one resumes, with no dialog', async ({page}) => {
  await openBoard(page)
  await drag(page, 1042, 'hold')
  await expect(column(page, 'hold').locator('[data-list-row-key="1042"]')).toBeVisible()
  await drag(page, 1042, 'open')
  await expect(column(page, 'open').locator('[data-list-row-key="1042"]')).toBeVisible()
  await drag(page, 1043, 'open')
  await expect(column(page, 'open').locator('[data-list-row-key="1043"]')).toBeVisible()
})

test('a refused move opens the blocked dialog and changes nothing', async ({page}) => {
  await openBoard(page)
  await drag(page, 1040, 'open')
  await expect(page.locator('#kanban-blocked-scrim')).toHaveClass(/open/)
  await expect(page.locator('#kanban-blocked-body')).toContainText('1040')
  await page.locator('#kanban-blocked-scrim .kanban-blocked-close').first().click()
  await expect(column(page, 'canceled').locator('[data-list-row-key="1040"]')).toBeVisible()
})

test('Keep order leaves the card in progress', async ({page}) => {
  await openBoard(page)
  await drag(page, 1041, 'canceled')
  await expect(page.getByRole('heading', {name: 'Cancel this order?'})).toBeVisible()
  await page.getByRole('button', {name: 'Keep order'}).click()
  await expect(column(page, 'open').locator('[data-list-row-key="1041"]')).toBeVisible()
})

test('confirming the cancel moves the order to Cancelled', async ({page}) => {
  await openBoard(page)
  await drag(page, 1041, 'canceled')
  await page.locator('input[name="pos-cancel-reason"]:not([value="other"])').first().check()
  await page.locator('#pos-cancel-confirm').click()
  await expect(column(page, 'canceled').locator('[data-list-row-key="1041"]')).toBeVisible()
})

test('paying from the board, then Back, leaves a held order held', async ({page}) => {
  await openBoard(page)
  await drag(page, 1043, 'paid')
  const next = page.getByRole('button', {name: 'Continue to payment'})
  if (await next.isVisible().catch(() => false)) await next.click()
  await expect(page.locator('#pos-pay-take')).toBeVisible()
  await page.getByRole('button', {name: 'Back to orders'}).click()
  await expect(column(page, 'hold').locator('[data-list-row-key="1043"]')).toBeVisible()
})
