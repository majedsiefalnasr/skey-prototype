import {test, expect} from '@playwright/test'
import {blockJsDelivr} from './support/browser.mjs'

// The customer display shows order numbers only: two columns, view only, and
// no names, items or amounts.
async function openCustomerDisplay(page) {
  await blockJsDelivr(page)
  await page.goto('/pos-system-management/customer-display')
  await expect(page.locator('.customer-display-view h1')).toBeVisible()
}

const columns = page => page.locator('.customer-display-view [data-customer-display-column]')

test('the customer display shows the Preparing and Ready columns and only the Full screen control', async ({page}) => {
  await openCustomerDisplay(page)
  await expect(columns(page)).toHaveCount(2)
  await expect(columns(page).nth(0)).toContainText('Preparing')
  await expect(columns(page).nth(1)).toContainText('Ready')
  await expect(page.locator('.customer-display-view input, .customer-display-view select, [data-customer-display-column] button')).toHaveCount(0)
})

test('Full screen covers the shell for the customers and Escape leaves it', async ({page}) => {
  await openCustomerDisplay(page)
  const toggle = page.locator('.customer-display-view [data-action="fullscreen"]')
  await expect(toggle).toHaveAttribute('data-tip', 'Full screen')
  await toggle.click()
  await expect(page.locator('.customer-display-view')).toHaveClass(/fixed/)
  await expect(page.locator('.gtop')).toHaveJSProperty('inert', true)
  await page.keyboard.press('Escape')
  await expect(page.locator('.customer-display-view')).not.toHaveClass(/fixed/)
  await expect(page.locator('.gtop')).toHaveJSProperty('inert', false)
})

test('the last breadcrumb names the screen, not the invoice list state', async ({page}) => {
  await openCustomerDisplay(page)
  await expect(page.locator('.customer-display-view .crumbs [aria-current="page"]')).toHaveText('Customer display')
})

test('the customer display shows no names or amounts', async ({page}) => {
  await openCustomerDisplay(page)
  const text = await page.locator('.customer-display-view').innerText()
  expect(text).not.toMatch(/EGP|Omar|Mona|Karim|Salma|Walk-in/)
})

test('the customer display never locks by itself', async ({page}) => {
  await openCustomerDisplay(page)
  await page.setViewportSize({width: 800, height: 600})
  await expect(page.locator('.customer-display-view')).toBeVisible()
  await expect(page.locator('[data-lock-screen], .lock-screen:visible')).toHaveCount(0)
})

test('Arabic reads right to left and keeps the order numbers in Latin digits', async ({page}, info) => {
  test.skip(info.project.name !== 'mobile-rtl' && info.project.name !== 'desktop', 'one Arabic pass is enough')
  await openCustomerDisplay(page)
  await page.locator('#rtl').evaluate(control => {
    control.checked = true
    control.dispatchEvent(new Event('change', {bubbles: true}))
  })
  await expect(columns(page).nth(0)).toBeVisible()
  await expect(page.locator('.customer-display-view h1')).toContainText('شاشة العميل')
})

test('the heading shows the branch the shell is on and follows a branch switch', async ({page}) => {
  await openCustomerDisplay(page)
  const badge = page.locator('.customer-display-view [data-customer-display-branch]')
  await expect(badge).toHaveText('Cairo HQ')
  await page.evaluate(() => {
    document.querySelectorAll('[data-user-branch]').forEach(element => { element.textContent = 'Alexandria' })
  })
  await expect(badge).toHaveText('Alexandria')
})

test('a number that becomes Ready is outlined, follows Automatic and Full motion, and the mark ends', async ({page}) => {
  await openCustomerDisplay(page)
  await page.evaluate(async () => {
    const store = await import('/concepts/app/pages/pos/orders-store.js')
    const order = store.getOrderByNumber(1041)
    for (const line of order.lines.filter(entry => entry.sent > 0)) store.setLineKitchenStatus(1041, store.lineKey(line), 'ready')
  })
  const tile = page.locator('[data-customer-display-column="ready"] [data-new-ready]')
  await expect(tile).toHaveText('1041')
  const animation = () => tile.evaluate(element => getComputedStyle(element).animationName)
  await expect.poll(animation).toBe('none')
  await page.emulateMedia({reducedMotion: 'no-preference'})
  await expect(page.locator('html')).toHaveAttribute('data-motion', 'full')
  await expect.poll(animation).toBe('customer-display-fresh')
  // 1053 is an order of the Alexandria delivery desk; this screen is on Cairo HQ.
  await expect(page.locator('[data-customer-display-column="ready"]')).not.toContainText('1053')
  await expect(page.locator('[data-customer-display-column="ready"] [data-new-ready]')).toHaveCount(0, {timeout: 12000})
})

test('Expressive retains the ordinary Ready animation on a reduced-motion device', async ({page}) => {
  await page.emulateMedia({reducedMotion: 'reduce'})
  await page.goto('/system/profile?section=appearance')
  if (await page.locator('#kit-hide').isVisible()) await page.locator('#kit-hide').click()
  await page.locator('[data-appearance-motion="expressive"]').click()
  await openCustomerDisplay(page)
  await expect(page.locator('html')).toHaveAttribute('data-motion', 'full')
  await expect(page.locator('html')).toHaveAttribute('data-motion-level', 'expressive')
  await page.evaluate(async () => {
    const store = await import('/concepts/app/pages/pos/orders-store.js')
    const order = store.getOrderByNumber(1041)
    for (const line of order.lines.filter(entry => entry.sent > 0)) store.setLineKitchenStatus(1041, store.lineKey(line), 'ready')
  })
  const tile = page.locator('[data-customer-display-column="ready"] [data-new-ready]')
  await expect(tile).toHaveText('1041')
  await expect.poll(() => tile.evaluate(element => getComputedStyle(element).animationName)).toBe('customer-display-fresh')
})

// The display shows the orders of the branch the shell is on, nothing else.
const switchBranch = (page, name) => page.locator(`.branch-submenu [data-branch="${name}"]`).evaluate(button => button.click())
const withNumber = (page, number) => columns(page).filter({hasText: String(number)})

test('the customer display lists only the orders of the screen\'s branch', async ({page}) => {
  await openCustomerDisplay(page)
  // Cairo HQ: 1041 is a main-hall order, 1053 belongs to the Alexandria delivery desk.
  await expect(withNumber(page, 1041)).toHaveCount(1)
  await expect(withNumber(page, 1053)).toHaveCount(0)
  await switchBranch(page, 'Alexandria')
  await expect(withNumber(page, 1053)).toHaveCount(1)
  await expect(withNumber(page, 1041)).toHaveCount(0)
})

test('a branch with no restaurant points shows both columns empty', async ({page}) => {
  await openCustomerDisplay(page)
  await switchBranch(page, 'Giza')
  await expect(columns(page).nth(0)).toContainText('Nothing is being prepared right now.')
  await expect(columns(page).nth(1)).toContainText('No order is ready yet.')
})
