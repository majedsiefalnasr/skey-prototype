import {test, expect} from '@playwright/test'
import {CURRENT_USER} from '../concepts/app/prototype/fixtures/profile.js'

// #96: on a phone one bar sticks to the bottom of a POS screen, and a
// control that takes focus scrolls clear of it (WCAG 2.4.11).
test.beforeEach(({}, info) => test.skip(!['mobile-touch', 'mobile-rtl'].includes(info.project.name), 'a phone layout'))

async function openOrder(page) {
  await page.route('https://cdn.jsdelivr.net/**', route => route.abort())
  await page.addInitScript(email => {
    if (!localStorage.getItem('skey-proto-accounts')) localStorage.setItem('skey-proto-accounts', JSON.stringify([{email, pinHash: 'set'}]))
  }, CURRENT_USER.email)
  await page.goto('/pos-system-management/point-of-sale')
  await page.locator('.pos-view article[data-list-row-key="main-hall"] footer button').click()
  await page.getByRole('button', {name: /A3/}).first().click()
  await expect(page.locator('[data-fk="pay"]:visible')).toBeVisible()
}

// Focuses each control in turn, as Tab does, and lists those the sticky bar
// covers at their centre.
const coveredControls = page =>
  page.evaluate(async selector => {
    const covered = []
    for (const control of document.querySelectorAll(selector)) {
      if (!control.getClientRects().length || control.disabled || control.closest('[data-pos-end-bar]')) continue
      control.focus()
      await new Promise(requestAnimationFrame)
      const box = control.getBoundingClientRect()
      const top = document.elementFromPoint(box.left + box.width / 2, box.top + box.height / 2)
      if (top?.closest('[data-pos-end-bar]')) covered.push(control.dataset.action || control.id || control.localName)
    }
    return covered
  }, '[data-pos-work] :is(button, select, input)')

test('the order screen has one Pay, in the bar, and no focused control hides under it', async ({page}) => {
  await openOrder(page)
  await expect(page.locator('.pos-view [data-action="pay"]:visible')).toHaveCount(1)
  await expect(page.locator('[data-pos-paybar] [data-action="pay"]')).toBeVisible()
  await expect(page.locator('#pos-order-panel > .grid').last()).toHaveCSS('position', 'static')
  expect(await coveredControls(page)).toEqual([])
})

test('payment keeps its sticky actions, and the methods scroll clear of them', async ({page}) => {
  await openOrder(page)
  await page.locator('[data-fk="pay"]:visible').click()
  await expect(page.locator('#pos-pay-take')).toBeVisible()
  await expect(page.locator('[data-pos-end-bar]:visible')).toHaveCSS('position', 'sticky')
  expect(await coveredControls(page)).toEqual([])
})
