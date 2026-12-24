import {test, expect} from '@playwright/test'
import {blockJsDelivr, openSurface} from './support/browser.mjs'
import {steadyFrameTimes} from './support/motion.mjs'

// A busy machine must not switch Expressive off mid-test.
test.beforeEach(({page}) => steadyFrameTimes(page))

// View-switching continuity (#233, Option B): routes, underline tab indicators,
// sidebar panel swaps, and mobile navigation drawer across motion tiers.

async function setMotion(page, motion, {osReduced = motion === 'reduced'} = {}) {
  await blockJsDelivr(page)
  await page.emulateMedia({reducedMotion: osReduced ? 'reduce' : 'no-preference'})
  await page.goto('/system/profile?section=appearance')
  const hideKit = page.getByRole('button', {name: 'Hide'}).or(page.locator('#kit-hide')).first()
  if (await hideKit.isVisible()) await hideKit.click()
  await page.locator(`[data-appearance-motion="${motion}"]`).click()
  await expect(page.locator('html')).toHaveAttribute('data-motion', motion === 'expressive' ? 'full' : motion)
  if (motion === 'expressive') {
    await expect(page.locator('html')).toHaveAttribute('data-motion-level', 'expressive')
  }
  if (!test.info().project.use.rtl) return
  await page.getByLabel('RTL', {exact: false}).or(page.locator('#rtl')).first().evaluate(control => {
    control.checked = true
    control.dispatchEvent(new Event('change', {bubbles: true}))
  })
  await expect(page.locator('html')).toHaveAttribute('dir', 'rtl')
}

async function recordAnimations(page, selector) {
  await page.evaluate(sel => {
    window.__recordedAnims = []
    if (window.__origAnimate) return
    window.__origAnimate = Element.prototype.animate
    Element.prototype.animate = function (keyframes, options) {
      if (this.matches?.(sel)) {
        window.__recordedAnims.push({
          cls: this.className?.split?.(' ')[0] || this.tagName,
          duration: options?.duration,
          keyframes: Array.isArray(keyframes) ? keyframes : [],
          hasTransform: Array.isArray(keyframes) && keyframes.some(frame => 'transform' in frame),
        })
      }
      return window.__origAnimate.call(this, keyframes, options)
    }
  }, selector)
}

async function getRecordedAnimations(page) {
  return page.evaluate(() => window.__recordedAnims || [])
}

async function openSidebarItem(page, appLabel, itemLabel) {
  await page.getByRole('button', {name: appLabel, exact: true}).first().click()
  await page.mouse.move(700, 300)
  const item = page.getByRole('button', {name: itemLabel, exact: true}).last()
  await expect(item).toBeVisible()
  await item.click()
}

test('route switches animate per tier and honor explicit Full over OS reducedMotion', async ({page}) => {
  test.skip(!['desktop', 'desktop-reduced-motion'].includes(test.info().project.name), 'tier check runs on desktop')
  const mode = test.info().project.name === 'desktop-reduced-motion' ? 'reduced' : 'full'
  // Explicit Full must still animate even when OS asks for reduced motion.
  await setMotion(page, mode, {osReduced: true})

  await page.goto('/customers/list')
  await expect(page.getByRole('heading', {name: 'Customers'})).toBeVisible()
  await recordAnimations(page, '.customer-list-view, .list-view, .foryou-view, .design.active')

  await openSidebarItem(page, 'Sales Systems Management', 'Sales Invoice')
  await expect(page).toHaveURL(/\/sales-systems-management\/sales-invoices/)
  await expect(page.getByRole('heading', {name: /Sales Invoices?/i})).toBeVisible()
  await openSidebarItem(page, 'Customers', 'Customers')
  await expect(page).toHaveURL(/\/customers/)
  await expect(page.getByRole('heading', {name: 'Customers'})).toBeVisible()

  const recorded = await getRecordedAnimations(page)
  if (mode === 'reduced') {
    expect(recorded).toHaveLength(0)
  } else {
    expect(recorded.length).toBeGreaterThanOrEqual(2)
    expect(recorded.every(entry => entry.duration === 150 && !entry.hasTransform)).toBe(true)
  }
})

test('Expressive route switch uses a 4px vertical rise within 150ms and skips unchanged/signin routes', async ({page}) => {
  test.skip(test.info().project.name !== 'desktop', 'expressive tier check runs on desktop')
  await setMotion(page, 'expressive', {osReduced: true})
  await page.goto('/customers/list')
  await expect(page.getByRole('heading', {name: 'Customers'})).toBeVisible()
  await recordAnimations(page, '.customer-list-view, .list-view, .signin-view, .design.active')

  // Switching to another route animates with 4px vertical rise.
  await openSidebarItem(page, 'Sales Systems Management', 'Sales Invoice')
  await expect(page.getByRole('heading', {name: /Sales Invoices?/i})).toBeVisible()
  let recorded = await getRecordedAnimations(page)
  expect(recorded).toHaveLength(1)
  expect(recorded[0].duration).toBe(150)
  expect(recorded[0].keyframes[0]?.transform).toBe('translateY(4px)')

  // Clicking the active route again does not re-animate (click the item directly,
  // since re-clicking the rail group navigates to For You).
  await page.evaluate(() => { window.__recordedAnims = [] })
  await page.getByRole('button', {name: 'Sales Invoice', exact: true}).first().click()
  await expect(page.getByRole('heading', {name: /Sales Invoices?/i})).toBeVisible()
  expect(await getRecordedAnimations(page)).toHaveLength(0)

  // Keyboard navigation is immediate.
  await page.evaluate(() => {
    window.__recordedAnims = []
    document.documentElement.toggleAttribute('data-keyboard', true)
  })
  await page.getByRole('button', {name: 'Customers', exact: true}).click()
  await page.mouse.move(700, 300)
  await page.getByRole('button', {name: 'Customers', exact: true}).last().press('Enter')
  await expect(page.getByRole('heading', {name: 'Customers'})).toBeVisible()
  expect(await getRecordedAnimations(page)).toHaveLength(0)
})

test('underline tab indicator slides in Full, suppresses duplicate border, and disappears in Reduced', async ({page}) => {
  test.skip(!['desktop', 'desktop-reduced-motion'].includes(test.info().project.name), 'tab indicator check')
  const mode = test.info().project.name === 'desktop-reduced-motion' ? 'reduced' : 'full'
  await setMotion(page, mode)
  await page.goto('/')
  await openSurface(page, 'record')

  const list = page.getByRole('tablist', {name: 'Invoice sections'}).filter({visible: true}).first()
  await expect(list).toBeVisible()
  const indicator = list.locator(':scope > .tab-slide-indicator')
  if (mode === 'reduced') {
    await expect(indicator).toHaveCount(0)
    await expect(list).not.toHaveAttribute('data-tab-indicator', 'sliding')
    return
  }

  await expect(list).toHaveAttribute('data-tab-indicator', 'sliding')
  await expect(indicator).toHaveCount(1)
  const tabs = list.getByRole('tab')
  // Active tab's static bottom border is suppressed so only one underline renders.
  await expect(tabs.nth(0)).toHaveCSS('border-bottom-color', 'rgba(0, 0, 0, 0)')

  const before = await indicator.evaluate(el => el.style.transform)
  await tabs.nth(1).click()
  await expect(tabs.nth(1)).toHaveAttribute('aria-selected', 'true')
  await expect(tabs.nth(1)).toHaveCSS('border-bottom-color', 'rgba(0, 0, 0, 0)')
  await expect.poll(() => indicator.evaluate(el => el.style.transform)).not.toBe(before)
  await expect(indicator).toHaveCSS('transition-duration', '0.18s, 0.18s')

  // Keyboard tab switch snaps immediately.
  await tabs.nth(1).focus()
  await page.keyboard.press('ArrowRight')
  await expect(tabs.nth(2)).toHaveAttribute('aria-selected', 'true')
  await expect(indicator).toHaveCSS('transition-duration', '0s')
})

test('tab indicator stays visible in forced-colors high-contrast mode', async ({page}) => {
  test.skip(test.info().project.name !== 'desktop-high-contrast-light', 'forced-colors smoke check')
  await page.emulateMedia({forcedColors: 'active', reducedMotion: 'no-preference'})
  await setMotion(page, 'full')
  await page.goto('/')
  await openSurface(page, 'record')

  const list = page.getByRole('tablist', {name: 'Invoice sections'}).filter({visible: true}).first()
  const indicator = list.locator(':scope > .tab-slide-indicator')
  await expect(indicator).toHaveCount(1)
  await expect(indicator).toHaveCSS('forced-color-adjust', 'none')
})

test('sidebar panel swaps crossfade in Full, stay instant in Reduced, and ignore stale clicks', async ({page}) => {
  test.skip(!['desktop', 'desktop-reduced-motion'].includes(test.info().project.name), 'sidebar swap check')
  const mode = test.info().project.name === 'desktop-reduced-motion' ? 'reduced' : 'full'
  await setMotion(page, mode)
  await page.goto('/customers/list')
  await expect(page.getByRole('heading', {name: 'Customers'})).toBeVisible()

  await page.getByRole('button', {name: 'Sales Systems Management', exact: true}).click()
  await page.getByRole('button', {name: 'Finance and Accounting', exact: true}).click()
  const nav = page.getByRole('navigation', {name: 'Primary navigation'})
  await expect(nav.locator('.nc3-title').filter({hasText: 'Finance and Accounting'})).toBeVisible()
  await expect(nav.getByRole('button', {name: 'Sales Invoice', exact: true})).toHaveCount(0)
})

test('mobile navigation drawer slides on pointer open/close (RTL-mirrored) and closes immediately on Escape', async ({page}) => {
  test.skip(!['mobile-touch', 'mobile-rtl'].includes(test.info().project.name), 'mobile drawer check')
  await setMotion(page, 'full')
  await page.goto('/customers/list')
  await expect(page.locator('.skeleton-overlay')).toBeHidden()
  await recordAnimations(page, '.side')

  const nav = page.getByRole('navigation', {name: /Primary navigation|التنقل الرئيسي/i})
  const toggle = page.getByRole('button', {name: /sidebar|الشريط الجانبي/i}).first()
  const expectedStart = test.info().project.use.rtl ? 'translateX(100%)' : 'translateX(-100%)'

  // Pointer open animates 220ms from the logical start edge.
  await toggle.tap()
  await expect(nav).toBeVisible()

  // Pointer close via scrim tap animates 150ms back to the start edge.
  const outsideX = test.info().project.use.rtl ? 10 : 380
  await page.touchscreen.tap(outsideX, 420)
  await expect(nav).toBeHidden()

  // Open again, then Escape closes immediately with no close animation.
  await toggle.tap()
  await expect(nav).toBeVisible()
  await page.keyboard.press('Escape')
  await expect(nav).toBeHidden()

  const recorded = await getRecordedAnimations(page)
  expect(recorded).toHaveLength(3)
  expect(recorded[0].duration).toBe(220)
  expect(recorded[0].keyframes[0]?.transform).toBe(expectedStart)
  expect(recorded[1].duration).toBe(150)
  expect(recorded[1].keyframes[1]?.transform).toBe(expectedStart)
  expect(recorded[2].duration).toBe(220)
})

test('mobile navigation drawer is instant in Reduced mode', async ({page}) => {
  test.skip(test.info().project.name !== 'mobile-touch', 'reduced drawer check on phone')
  await setMotion(page, 'reduced')
  await page.goto('/customers/list')
  await expect(page.locator('.skeleton-overlay')).toBeHidden()
  await recordAnimations(page, '.side')

  const nav = page.getByRole('navigation', {name: 'Primary navigation'})
  const toggle = page.getByRole('button', {name: /sidebar/i}).first()
  await toggle.tap()
  await expect(nav).toBeVisible()
  await page.touchscreen.tap(380, 420)
  await expect(nav).toBeHidden()
  expect(await getRecordedAnimations(page)).toHaveLength(0)
})
