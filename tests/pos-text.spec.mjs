import {test, expect} from '@playwright/test'
import {CURRENT_USER} from '../concepts/app/prototype/fixtures/profile.js'

test.beforeEach(({}, info) => test.skip(!['desktop', 'mobile-touch'].includes(info.project.name), 'behaviour is the same in every appearance'))

async function openOrder(page) {
  await page.route('https://cdn.jsdelivr.net/**', route => route.abort())
  await page.addInitScript(email => {
    if (!localStorage.getItem('skey-proto-accounts')) localStorage.setItem('skey-proto-accounts', JSON.stringify([{email, pinHash: 'set'}]))
  }, CURRENT_USER.email)
  await page.goto('/pos-system-management/point-of-sale')
  await page.locator('.pos-view article[data-list-row-key="main-hall"] footer button').click()
  await page.getByRole('button', {name: /^A3, Occupied/}).click()
  await expect(page.locator('[data-fk="pay"]:visible')).toBeVisible()
}

const rtl = page =>
  page.locator('#rtl').evaluate(control => {
    control.checked = true
    control.dispatchEvent(new Event('change', {bubbles: true}))
  })

test('the skip link and the search hint read correctly in Arabic', async ({page}) => {
  await openOrder(page)
  await rtl(page)
  await expect(page.locator('.skip-link')).toHaveText('تخطَّ إلى المحتوى الرئيسي')
  const hint = page.locator('.shell-search-hint bdi')
  await expect(hint).toHaveAttribute('dir', 'ltr')
  await expect(hint).toHaveCSS('direction', 'ltr')
})

test('the Edit item link is 32px tall with a pointer and 44px on touch', async ({page}, info) => {
  await openOrder(page)
  await page.locator('[data-action="item"]:not([disabled])').first().click()
  const link = page.locator('[data-action="edit-line"]').first()
  await expect(link).toBeVisible()
  await expect(link).toHaveCSS('font-size', '14px')
  await expect(link).toHaveCSS('min-height', info.project.name === 'desktop' ? '32px' : '44px')
})

test('the side navigation title is translated in Arabic', async ({page}) => {
  await openOrder(page)
  await rtl(page)
  await expect(page.locator('.nc3-panel .nc3-title')).toHaveText('إدارة نظام نقاط البيع')
})

test('the skip link is the first Tab stop and moves focus to the page content that holds the order', async ({page}) => {
  await openOrder(page)
  await page.evaluate(() => { document.body.tabIndex = -1; document.body.focus() })
  await page.keyboard.press('Tab')
  await expect(page.locator('.skip-link')).toBeFocused()
  await page.keyboard.press('Enter')
  await expect(page.locator('#app-main')).toBeFocused()
  await expect(page.locator('#app-main .pos-view')).toBeVisible()
})

test('the shift time reads in the 12-hour form in Arabic and stays 24-hour in English', async ({page}) => {
  await page.route('https://cdn.jsdelivr.net/**', route => route.abort())
  await page.addInitScript(email => {
    if (!localStorage.getItem('skey-proto-accounts')) localStorage.setItem('skey-proto-accounts', JSON.stringify([{email, pinHash: 'set'}]))
  }, CURRENT_USER.email)
  await page.goto('/pos-system-management/point-of-sale')
  const note = page.locator('#pos-continue-title + p')
  await expect(note).toContainText('Your shift since 08:30')
  await rtl(page)
  await expect(note).toContainText(/ورديتك منذ 08:30 ص/)
})
