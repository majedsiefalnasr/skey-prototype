import {test, expect} from '@playwright/test'
import {blockJsDelivr} from './support/browser.mjs'

// Every control with no visible text shows one styled tooltip with its name,
// app wide: on hover for a mouse, on keyboard focus, never as a native title.
async function open(page, path) {
  await blockJsDelivr(page)
  await page.goto(path)
  await expect(page.locator('main, .page').first()).toBeVisible()
}

// Visible controls that have an accessible name but no visible text, no styled
// tooltip of their own (`.tip`) and no tooltip from the module.
async function untipped(page) {
  return page.evaluate(() => {
    const hasText = node => {
      if (node.nodeType === Node.TEXT_NODE) return node.textContent.trim() !== ''
      if (node.nodeType !== Node.ELEMENT_NODE) return false
      if (node.matches('svg, [hidden], .sr-only, [aria-hidden="true"]')) return false
      return [...node.childNodes].some(hasText)
    }
    return [...document.querySelectorAll('button, a[href], [role="button"], [role="menuitem"]')]
      .filter(el => el.offsetParent !== null && !hasText(el) && !el.querySelector('.tip') && !el.dataset.tip)
      .map(el => el.getAttribute('aria-label') || el.outerHTML.slice(0, 80))
  })
}

test('icon only controls on the shell and the Customer display have a tooltip and no native title', async ({page}) => {
  await open(page, '/pos-system-management/customer-display')
  expect(await untipped(page)).toEqual([])
  const toggle = page.locator('.customer-display-view [data-action="fullscreen"]')
  await expect(toggle).toHaveAttribute('data-tip', 'Full screen')
  await expect(toggle).not.toHaveAttribute('title', /.*/)
})

test('hovering shows the tooltip under the control and leaving hides it', async ({page}, info) => {
  test.skip(info.project.name.startsWith('mobile'), 'touch has no hover')
  await open(page, '/pos-system-management/customer-display')
  const toggle = page.locator('.customer-display-view [data-action="fullscreen"]')
  await toggle.hover()
  const tip = page.locator('.app-tooltip[data-open]')
  await expect(tip).toHaveText('Full screen')
  const box = await toggle.boundingBox()
  const tipBox = await tip.boundingBox()
  expect(tipBox.y).toBeGreaterThanOrEqual(box.y + box.height)
  expect(tipBox.x).toBeGreaterThanOrEqual(0)
  expect(tipBox.x + tipBox.width).toBeLessThanOrEqual(page.viewportSize().width)
  await page.mouse.move(5, 400)
  await expect(page.locator('.app-tooltip[data-open]')).toHaveCount(0)
})

test('keyboard focus shows the tooltip and Escape dismisses it', async ({page}) => {
  await open(page, '/pos-system-management/customer-display')
  await page.locator('.customer-display-view [data-action="fullscreen"]').focus()
  await page.keyboard.press('Shift+Tab')
  await page.keyboard.press('Tab')
  await expect(page.locator('.app-tooltip[data-open]')).toHaveText('Full screen')
  await page.keyboard.press('Escape')
  await expect(page.locator('.app-tooltip[data-open]')).toHaveCount(0)
})

test('a title written on an icon only control becomes the tooltip and keeps the name', async ({page}) => {
  await open(page, '/pos-system-management/customer-display')
  const result = await page.evaluate(async () => {
    const button = document.createElement('button')
    button.title = 'Mine'
    document.body.append(button)
    await new Promise(resolve => setTimeout(resolve, 50))
    const out = {tip: button.dataset.tip, title: button.getAttribute('title'), name: button.getAttribute('aria-label')}
    button.remove()
    return out
  })
  expect(result).toEqual({tip: 'Mine', title: null, name: 'Mine'})
})

test('a control with text, or with its own .tip, gets no second tooltip', async ({page}) => {
  await open(page, '/pos-system-management/customer-display')
  const result = await page.evaluate(async () => {
    const withText = document.createElement('button')
    withText.setAttribute('aria-label', 'Name')
    withText.textContent = 'Visible'
    const withTip = document.createElement('button')
    withTip.setAttribute('aria-label', 'Own')
    withTip.innerHTML = '<span class="tip">Own</span>'
    document.body.append(withText, withTip)
    await new Promise(resolve => setTimeout(resolve, 50))
    const out = [withText.dataset.tip ?? null, withTip.dataset.tip ?? null]
    withText.remove()
    withTip.remove()
    return out
  })
  expect(result).toEqual([null, null])
})

test('a control added later gets its tooltip, and it follows the label', async ({page}) => {
  await open(page, '/pos-system-management/customer-display')
  const result = await page.evaluate(async () => {
    const button = document.createElement('button')
    button.setAttribute('aria-label', 'First')
    document.body.append(button)
    await new Promise(resolve => setTimeout(resolve, 50))
    const first = button.dataset.tip
    button.setAttribute('aria-label', 'Second')
    await new Promise(resolve => setTimeout(resolve, 50))
    const second = button.dataset.tip
    button.remove()
    return [first, second]
  })
  expect(result).toEqual(['First', 'Second'])
})
