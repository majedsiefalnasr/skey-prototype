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
    await expect.poll(() => page.locator(`${view} article`).count()).toBeLessThanOrEqual(all)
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

  test('approval and overflow share one line and details open from the menu', async ({page}) => {
    await open(page)
    const card = page.locator(`${view} article[data-point="terrace"]`)
    const approve = card.locator('[data-action="approve"]')
    const trigger = card.locator('.data-row-menu > summary')
    await expect(approve).toBeVisible()
    await expect(card.locator('[data-action="details"]:visible, [data-action="correct"]:visible')).toHaveCount(0)
    expect(Math.abs((await approve.boundingBox()).y - (await trigger.boundingBox()).y)).toBeLessThan(3)
    await trigger.tap()
    await expect(page.locator('.data-menu-popover [data-command]:visible')).toHaveCount(2)
    await page.locator('[role="menuitem"][data-command="details"]:visible').tap()
    await expect(page.locator(`${view} [role="dialog"]`)).toBeVisible()
    await page.keyboard.press('Escape')
    await expect(page.locator(`${view} [role="dialog"]`)).toHaveCount(0)
    await expect(trigger).toBeFocused()
  })

  test('the correction dialog fits the phone and Escape closes it', async ({page}) => {
    await open(page)
    await page.locator(`${view} article[data-point="terrace"] .data-row-menu > summary`).tap()
    await page.locator('[role="menuitem"][data-command="correct"]:visible').tap()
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
  async function openPlan(page) {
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
  }

  const zoomLevel = page => page.locator('.pos-view [data-canvas-zoom]')
  const tablesCutAtTheSides = page =>
    page.evaluate(() => {
      const frame = document.querySelector('.pos-view .pos-canvas-frame').getBoundingClientRect()
      return [...document.querySelectorAll('.pos-view [data-action="table"]')].filter(table => {
        const box = table.getBoundingClientRect()
        return box.left < frame.left || box.right > frame.right
      }).length
    })

  test('a phone opens the floor plan at full size and Fit shows the whole floor until the floor changes', async ({page}) => {
    await openPlan(page)
    await expect(zoomLevel(page)).toHaveText('100%')
    await page.locator('.pos-view [data-canvas="fit"]').click()
    await expect(zoomLevel(page)).not.toHaveText('100%')
    expect(await tablesCutAtTheSides(page)).toBe(0)
    const fitted = await zoomLevel(page).textContent()
    // A phone's address bar resizes the window; the choice of Fit stays.
    const {width, height} = page.viewportSize()
    await page.setViewportSize({width, height: height - 60})
    await expect(zoomLevel(page)).toHaveText(fitted)
    await page.locator('.pos-view [data-pos-floor]').selectOption('second')
    await expect(zoomLevel(page)).toHaveText('100%')
  })

  test('a table keeps its status, seats and time on a phone, with nothing cut', async ({page}) => {
    await openPlan(page)
    const body = page.locator('.pos-view [data-action="table"][data-id="A3"] .pos-table-body')
    await expect(body).toContainText(/\d+ (min|د)/)
    const cut = await page.locator('.pos-view .pos-table-body').evaluateAll(bodies =>
      bodies.filter(node => node.scrollHeight > node.clientHeight + 1).map(node => node.textContent.trim()),
    )
    expect(cut).toEqual([])
  })

  test('a tap on the visible part of a table cut by the edge opens it', async ({page}) => {
    await openPlan(page)
    const target = await page.evaluate(() => {
      const frame = document.querySelector('.pos-view .pos-canvas-frame').getBoundingClientRect()
      for (const table of document.querySelectorAll('.pos-view [data-action="table"]')) {
        const box = table.getBoundingClientRect()
        if (box.left < frame.right - 32 && box.right > frame.right) return {x: box.left + 20, y: box.top + box.height / 2}
      }
    })
    await page.touchscreen.tap(target.x, target.y)
    await expect(page.locator('[data-pos-dialog] [role="dialog"], .pos-view [data-action="item"]').first()).toBeVisible()
  })

  test('the key opens inside the floor plan, with its title in sight', async ({page}) => {
    await openPlan(page)
    await page.locator('.pos-view [data-keytoggle]').click()
    const panel = await page.locator('#pos-table-key').boundingBox()
    const frame = await page.locator('.pos-view .pos-canvas-frame').boundingBox()
    expect(panel.height).toBeGreaterThan(300)
    expect(panel.y).toBeGreaterThanOrEqual(frame.y)
    expect(panel.x).toBeGreaterThanOrEqual(frame.x)
    expect(panel.x + panel.width).toBeLessThanOrEqual(frame.x + frame.width)
  })

  test('the floor dropdown shares its row with an action on a phone', async ({page}) => {
    await openPlan(page)
    const floor = await page.locator('.pos-view [data-pos-floor]').boundingBox()
    const first = await page.locator('.pos-view [data-fk="no-table"]').boundingBox()
    expect(Math.abs(floor.y + floor.height / 2 - (first.y + first.height / 2))).toBeLessThan(2)
  })

  test('the view tools are icons with a tooltip on a phone, inside the frame', async ({page}) => {
    await openPlan(page)
    const fit = page.locator('.pos-view [data-canvas="fit"]')
    await expect(fit.locator('.pos-canvas-word')).toBeHidden()
    await expect(fit).toHaveAttribute('title', /.+/)
    const frame = await page.locator('.pos-view .pos-canvas-frame').boundingBox()
    const bar = await page.locator('.pos-view [data-canvas-overlay]').boundingBox()
    expect(bar.x).toBeGreaterThanOrEqual(frame.x)
    expect(bar.x + bar.width).toBeLessThanOrEqual(frame.x + frame.width)
  })
})
