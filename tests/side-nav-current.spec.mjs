// The current side navigation item and its keyboard focus follow the ADS side
// nav item (#97): a bar at the inline start, and a ring on focus.
import {expect, test} from '@playwright/test'
import {openSideNavigation, settle} from './support/browser.mjs'

const BASE_URL = process.env.PARITY_URL ?? 'http://127.0.0.1:4173'

async function boot(page, testInfo) {
  await page.route('https://cdn.jsdelivr.net/**', route => route.abort())
  await page.goto(`${BASE_URL}/customers/list`)
  await expect(page.locator('.skeleton-overlay')).toBeHidden()
  await page.locator('#rtl').evaluate((control, checked) => {
    if (control.checked === checked) return
    control.checked = checked
    control.dispatchEvent(new Event('change', {bubbles: true}))
  }, Boolean(testInfo.project.use.rtl))
  const minimize = page.locator('#kit-min')
  if (await minimize.isVisible()) await minimize.click()
  await openSideNavigation(page)
  await settle(page)
}

const look = item =>
  item.evaluate(element => {
    const style = getComputedStyle(element)
    const bar = getComputedStyle(element, '::before')
    return {
      outline: style.outlineStyle === 'none' ? 'none' : `${style.outlineStyle} ${style.outlineWidth} ${style.outlineOffset}`,
      bar: bar.content === 'none' ? 'none' : `${bar.borderInlineStartWidth} ${bar.height} ${bar.insetInlineStart}`,
    }
  })

async function focusByKeyboard(page, item) {
  await item.focus()
  await page.keyboard.press('Shift+Tab')
  await page.keyboard.press('Tab')
  await expect(item).toBeFocused()
}

// The rail ring is drawn inside the item, so its bar steps in on focus.
for (const [name, selector, offset, focusedStart] of [
  ['panel', '.nc1-item.current', '2px', '0px'],
  ['rail', '.nc2-icn.active', '-2px', '4px'],
]) {
  test(`the current ${name} item shows a bar, and focus adds a ring`, async ({page}, testInfo) => {
    await boot(page, testInfo)
    const item = page.locator(selector).filter({visible: true}).first()
    await page.locator('#app-main').evaluate(element => element.focus())
    expect(await look(item)).toEqual({outline: 'none', bar: '2px 12px 0px'})
    await focusByKeyboard(page, item)
    expect(await look(item)).toEqual({outline: `solid 2px ${offset}`, bar: `2px 12px ${focusedStart}`})
  })
}

test('another side navigation item takes the same ring without a bar', async ({page}, testInfo) => {
  await boot(page, testInfo)
  const item = page.locator('.nc1-item:not(.current)').filter({visible: true}).first()
  await focusByKeyboard(page, item)
  expect(await look(item)).toEqual({outline: 'solid 2px 2px', bar: 'none'})
})
