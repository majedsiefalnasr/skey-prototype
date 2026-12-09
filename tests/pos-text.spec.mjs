import {test, expect} from '@playwright/test'
import {preparePos, openTableOrder} from './support/pos.mjs'

test.beforeEach(({}, info) => test.skip(!['desktop', 'mobile-touch'].includes(info.project.name), 'behaviour is the same in every appearance'))

async function openOrder(page) {
  await preparePos(page)
  await page.goto('/pos-system-management/point-of-sale')
  await page.locator('.pos-view article[data-list-row-key="main-hall"] footer button').click()
  await openTableOrder(page, 'A3')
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

test('a line’s edit and remove buttons are icons, 32px with a pointer and 44px on touch, each with a name', async ({page}, info) => {
  await openOrder(page)
  await page.locator('[data-action="item"]:not([disabled])').first().click()
  const line = page.locator('[data-pos-line]').last()
  const size = info.project.name === 'desktop' ? 32 : 44
  for (const action of ['edit-line', 'remove']) {
    const button = line.locator(`[data-action="${action}"]`)
    await expect(button).toBeVisible()
    await expect(button).toHaveAttribute('aria-label', /\S/)
    const box = await button.boundingBox()
    expect(box.width).toBeGreaterThanOrEqual(size)
    expect(box.height).toBeGreaterThanOrEqual(size)
  }
  await expect(line.getByText('Edit item')).toHaveCount(0)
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
  await preparePos(page)
  await page.goto('/pos-system-management/point-of-sale')
  const note = page.locator('#pos-continue-title + p')
  await expect(note).toContainText('Your shift since 08:30')
  await rtl(page)
  await expect(note).toContainText(/ورديتك منذ 08:30 ص/)
})
