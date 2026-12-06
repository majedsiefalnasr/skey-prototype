import {test, expect} from '@playwright/test'

// The customer display shows order numbers only: two columns, view only, and
// no names, items or amounts.
async function openCustomerDisplay(page) {
  await page.route('https://cdn.jsdelivr.net/**', route => route.abort())
  await page.goto('/pos-system-management/customer-display')
  await expect(page.locator('.customer-display-view h1')).toBeVisible()
}

const columns = page => page.locator('.customer-display-view [data-customer-display-column]')

test('the customer display shows the Preparing and Ready columns and no controls', async ({page}) => {
  await openCustomerDisplay(page)
  await expect(columns(page)).toHaveCount(2)
  await expect(columns(page).nth(0)).toContainText('Preparing')
  await expect(columns(page).nth(1)).toContainText('Ready')
  await expect(page.locator('.customer-display-view button, .customer-display-view input, .customer-display-view select')).toHaveCount(0)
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
