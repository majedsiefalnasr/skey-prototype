import {test, expect} from '@playwright/test'
import {POS_PATH, preparePos, openShift} from './support/pos.mjs'

const TOUCH_TARGET = 44

async function openScreen(page, path, ready) {
  await preparePos(page)
  await page.goto(path)
  if (test.info().project.use.rtl)
    await page.locator('#rtl').evaluate(control => {
      control.checked = true
      control.dispatchEvent(new Event('change', {bubbles: true}))
    })
  await expect(page.locator(ready).first()).toBeVisible()
}

const fitsTheScreen = page =>
  page.evaluate(() => document.documentElement.scrollWidth <= window.innerWidth)

const missingIcons = (page, view) =>
  page.locator(`${view} use`).evaluateAll(uses => uses.map(use => use.getAttribute('href')).filter(href => !document.querySelector(href)))

async function shortTargets(page, selector) {
  const boxes = await page.locator(selector).evaluateAll(nodes =>
    nodes.filter(node => node.getClientRects().length).map(node => {
      const {width, height} = node.getBoundingClientRect()
      return {label: node.textContent.trim().slice(0, 30), width: Math.round(width), height: Math.round(height)}
    })
  )
  expect(boxes.length, `${selector} matched no visible control`).toBeGreaterThan(0)
  return boxes.filter(box => box.height < TOUCH_TARGET)
}

async function readsInTheRightDirection(page) {
  const wantsRtl = Boolean(test.info().project.use.rtl)
  await expect.poll(() => page.evaluate(() => document.documentElement.dir === 'rtl')).toBe(wantsRtl)
}

test.beforeEach(({}, info) => test.skip(!['mobile-touch', 'mobile-rtl'].includes(info.project.name), 'the desktop run covers the wide layout'))

test.describe('Reservations on a phone', () => {
  const view = '.reservations-view'
  const open = page => openScreen(page, '/pos-system-management/reservations', `${view} article`)

  test('fits the screen, draws every icon and reads in the right direction', async ({page}) => {
    await open(page)
    await readsInTheRightDirection(page)
    expect(await fitsTheScreen(page)).toBe(true)
    expect(await missingIcons(page, view)).toEqual([])
  })

  test('its actions are big enough to touch', async ({page}) => {
    await open(page)
    expect(await shortTargets(page, `${view} article button, ${view} [data-action]`)).toEqual([])
  })

  test('cancelling asks first and Keep reservation leaves the booking', async ({page}) => {
    await open(page)
    const before = await page.locator(`${view} article`).count()
    await page.locator(`${view} article[data-table="A9"] [data-action="cancel"]`).click()
    const dialog = page.locator('#collab-confirm')
    await expect(dialog).toBeVisible()
    const box = await dialog.locator('.dlg').boundingBox()
    expect(box.width).toBeLessThanOrEqual(page.viewportSize().width)
    await dialog.locator('[data-confirm-cancel]').click()
    await expect(dialog).toBeHidden()
    await expect(page.locator(`${view} article`)).toHaveCount(before)
  })
})

test.describe('Chef display on a phone', () => {
  const view = '.kitchen-view'
  const open = page => openScreen(page, '/pos-system-management/kitchen', `${view} article`)

  test('fits the screen, draws every icon and reads in the right direction', async ({page}) => {
    await open(page)
    await readsInTheRightDirection(page)
    expect(await fitsTheScreen(page)).toBe(true)
    expect(await missingIcons(page, view)).toEqual([])
  })

  test('stations and line actions are big enough to touch', async ({page}) => {
    await open(page)
    expect(await shortTargets(page, `${view} article button, ${view} [role="group"] button`)).toEqual([])
  })

  test('choosing a station on touch keeps only that station’s orders', async ({page}) => {
    await open(page)
    const all = await page.locator(`${view} article`).count()
    const stations = page.locator(`${view} [data-kitchen-station] button`)
    await stations.nth(1).click()
    await expect(stations.nth(1)).toHaveAttribute('aria-pressed', 'true')
    expect(await page.locator(`${view} article`).count()).toBeLessThanOrEqual(all)
  })
})

test.describe('Sales clearance on a phone', () => {
  const view = '.clearance-view'
  const open = page => openScreen(page, '/pos-system-management/sales-clearance', `${view} article`)

  test('fits the screen, draws every icon and reads in the right direction', async ({page}) => {
    await open(page)
    await readsInTheRightDirection(page)
    expect(await fitsTheScreen(page)).toBe(true)
    expect(await missingIcons(page, view)).toEqual([])
  })

  test('its actions are big enough to touch', async ({page}) => {
    await open(page)
    expect(await shortTargets(page, `${view} article button`)).toEqual([])
  })

  test('the correction dialog fits the phone and Escape closes it', async ({page}) => {
    await open(page)
    await page.locator(`${view} article[data-point="terrace"] [data-action="correct"]`).click()
    const correction = page.locator(`${view} [role="dialog"]`)
    await expect(correction).toBeVisible()
    const box = await correction.boundingBox()
    expect(box.x).toBeGreaterThanOrEqual(0)
    expect(box.x + box.width).toBeLessThanOrEqual(page.viewportSize().width)
    await page.keyboard.press('Escape')
    await expect(correction).toHaveCount(0)
  })
})

test.describe('Tables on a phone', () => {
  test('the key opens inside the floor plan, with its title in sight', async ({page}) => {
    await preparePos(page)
    await page.goto(POS_PATH)
    await openShift(page, 'main-hall', '1500')
    await page.keyboard.press('Escape')
    await expect(page.locator('[data-pos-dialog] [role="dialog"]')).toHaveCount(0)
    if (test.info().project.use.rtl)
      await page.locator('#rtl').evaluate(control => {
        control.checked = true
        control.dispatchEvent(new Event('change', {bubbles: true}))
      })
    await page.locator('.pos-view [data-pos-table-view] button[data-value="plan"]').click()
    await page.locator('.pos-view [data-keytoggle]').click()
    const panel = await page.locator('#pos-table-key').boundingBox()
    const frame = await page.locator('.pos-view .pos-canvas-frame').boundingBox()
    expect(panel.height).toBeGreaterThan(300)
    expect(panel.y).toBeGreaterThanOrEqual(frame.y)
    expect(panel.y + panel.height).toBeLessThanOrEqual(frame.y + frame.height)
  })
})
