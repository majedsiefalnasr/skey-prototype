import {test, expect} from '@playwright/test'
import {POS_PATH, pointCard, preparePos} from './support/pos.mjs'
import {blockJsDelivr} from './support/browser.mjs'
import {steadyFrameTimes} from './support/motion.mjs'

// Wide enough to show all five Kanban columns so dragTo reaches each column.
test.use({viewport: {width: 1920, height: 1080}})
test.beforeEach(async ({page}, info) => {
  test.skip(info.project.name !== 'desktop', 'drag and drop is pointer-only')
  await blockJsDelivr(page)
  await page.addInitScript(() => {
    window.__itemMotions = []
    window.__ringSeen = []
    const animate = Element.prototype.animate
    Element.prototype.animate = function (frames, options) {
      if (this.matches?.('[data-list-row-key], [data-card-id]')) {
        window.__itemMotions.push({
          key: this.dataset.listRowKey || this.dataset.cardId,
          duration: options?.duration,
          easing: options?.easing,
          props: [...new Set((frames || []).flatMap(frame => Object.keys(frame)))],
        })
      }
      return animate.call(this, frames, options)
    }
    const obs = new MutationObserver(mutations => {
      for (const m of mutations) {
        if (m.type === 'attributes' && m.attributeName === 'class') {
          if (m.target.classList?.contains('item-motion-ring')) {
            window.__ringSeen.push(m.target.dataset.listRowKey || m.target.dataset.cardId || 'unknown')
          }
        }
      }
    })
    document.addEventListener('DOMContentLoaded', () => {
      obs.observe(document.body, {attributes: true, attributeFilter: ['class'], subtree: true})
    })
  })
})

const boardCard = (page, number) => page.locator(`[data-data-list="posOrders"] [role="listitem"][data-list-row-key="${number}"]`)
const boardColumn = (page, status) => page.locator(`[data-data-list="posOrders"] [data-kanban-column="${status}"]`)
const drag = (page, number, status) => boardCard(page, number).dragTo(page.locator(`[data-data-list="posOrders"] [data-kanban-drop="${status}"]`))
const motions = page => page.evaluate(() => window.__itemMotions)
const rings = page => page.evaluate(() => window.__ringSeen)

async function openPosBoard(page, motion = 'full') {
  await preparePos(page)
  await page.addInitScript(mode => {
    try { localStorage.setItem('skey-motion', mode) } catch {}
  }, motion)
  if (motion === 'expressive') await steadyFrameTimes(page)
  await page.goto(POS_PATH)
  await pointCard(page, 'main-hall').click()
  await expect(page.locator('[data-pos-strip]')).toBeVisible()
  await page.locator('[data-pos-sections] [data-value="orders"]').click()
  await page.locator('[data-pos-orders] details:has([data-list-view]) > summary:visible').click()
  await page.locator('[data-pos-orders] [data-list-view="kanban"]:visible').click()
  await expect(boardCard(page, 1042)).toBeVisible()
}

test('full mode: initial render and cancelled move stay still; move settles and rejected drop shakes', async ({page}) => {
  await openPosBoard(page, 'full')
  expect(await motions(page)).toEqual([])

  // Cancelled move leaves the card where it was with no item motion.
  await drag(page, 1042, 'canceled')
  await page.getByRole('button', {name: /Keep order/}).click()
  await expect(boardColumn(page, 'open').locator('[data-list-row-key="1042"]')).toBeVisible()
  expect(await motions(page)).toEqual([])

  // Valid move runs Option B low-travel settle (200ms, opacity + transform).
  await drag(page, 1042, 'hold')
  await expect(boardColumn(page, 'hold').locator('[data-list-row-key="1042"]')).toBeVisible()
  await expect.poll(() => motions(page)).toEqual([
    expect.objectContaining({key: '1042', duration: 200, props: expect.arrayContaining(['opacity', 'transform'])}),
  ])

  // Rapid reverse move triggers a fresh settle cleanly.
  await drag(page, 1042, 'open')
  await expect(boardColumn(page, 'open').locator('[data-list-row-key="1042"]')).toBeVisible()
  await expect.poll(async () => (await motions(page)).length).toBe(2)

  // Rejected drop shakes horizontally (200ms, transform) and opens blocked dialog.
  await drag(page, 1040, 'open')
  await expect(page.getByRole('alertdialog')).toBeVisible()
  await expect.poll(() => motions(page)).toContainEqual(
    expect.objectContaining({key: '1040', duration: 200, props: ['transform']}),
  )
  await expect(boardColumn(page, 'open')).toHaveClass(/is-drop-refused/)
})

test('expressive mode adds an arrival ring on moved card', async ({page}) => {
  await openPosBoard(page, 'expressive')
  await drag(page, 1042, 'hold')
  await expect(boardColumn(page, 'hold').locator('[data-list-row-key="1042"]')).toBeVisible()
  await expect.poll(() => rings(page)).toContain('1042')
})

test('expressive overrides device reduced-motion preference', async ({page}) => {
  await page.emulateMedia({reducedMotion: 'reduce'})
  await openPosBoard(page, 'expressive')
  await expect(page.locator('html')).toHaveAttribute('data-motion', 'full')
  await expect(page.locator('html')).toHaveAttribute('data-motion-level', 'expressive')
  await drag(page, 1042, 'hold')
  await expect(boardColumn(page, 'hold').locator('[data-list-row-key="1042"]')).toBeVisible()
  await expect.poll(() => rings(page)).toContain('1042')
})

test('reduced mode uses 100ms opacity-only motion and skips shake and ring', async ({page}) => {
  await openPosBoard(page, 'reduced')
  await drag(page, 1042, 'hold')
  await expect(boardColumn(page, 'hold').locator('[data-list-row-key="1042"]')).toBeVisible()
  await expect.poll(() => motions(page)).toEqual([
    {key: '1042', duration: 100, easing: 'ease-out', props: ['opacity']},
  ])
  expect(await rings(page)).toEqual([])

  // Rejected drop opens dialog without shaking the card in reduced mode.
  await drag(page, 1040, 'open')
  await expect(page.getByRole('alertdialog')).toBeVisible()
  expect(await motions(page)).toHaveLength(1)
})

test('invoice list: search and sort direction changes do not replay item motion', async ({page}) => {
  await page.addInitScript(() => {
    try { localStorage.setItem('skey-motion', 'full') } catch {}
  })
  await page.goto('/sales-systems-management/sales-invoices')
  await expect(page.locator('[data-data-list="invoice"] [data-list-row-key]').first()).toBeVisible()
  expect(await motions(page)).toEqual([])

  const search = page.getByRole('searchbox').first()
  await search.fill('145')
  await expect(page.locator('[data-data-list="invoice"] [data-list-row-key="145"]').first()).toBeVisible()
  expect(await motions(page)).toEqual([])

  await search.fill('')
  await expect(page.locator('[data-data-list="invoice"] [data-list-row-key]').nth(1)).toBeVisible()
  expect(await motions(page)).toEqual([])

  // Sorting toggles direction (listState.sortDirection) — must not replay row motion.
  await page.locator('[data-data-list="invoice"] th [data-list-sort]').first().click()
  expect(await motions(page)).toEqual([])
})

test('keyboard mode runs item motion immediately with zero animations', async ({page}) => {
  await page.addInitScript(() => {
    try { localStorage.setItem('skey-motion', 'full') } catch {}
  })
  await page.goto('/help-screens/notes')
  const firstMove = page.locator('select[data-move]').first()
  await expect(firstMove).toBeVisible()
  const cardId = await firstMove.getAttribute('data-move')
  const beforeCol = await firstMove.locator('xpath=ancestor::*[@data-column]').getAttribute('data-column')
  const targetCol = await firstMove.locator('option').evaluateAll((opts, current) => opts.find(o => o.value !== current)?.value, beforeCol)
  await firstMove.focus()
  await page.keyboard.press('Tab')
  await firstMove.focus()
  // Dispatch a real keydown so dialog.js sets <html data-keyboard> natively.
  await firstMove.dispatchEvent('keydown', {key: 'ArrowDown', bubbles: true})
  await firstMove.selectOption(targetCol)
  await expect(page.locator(`[data-column="${targetCol}"] [data-card-id="${cardId}"]`)).toBeVisible()
  expect(await page.locator('html').getAttribute('data-keyboard')).not.toBeNull()
  expect(await motions(page)).toEqual([])
})
