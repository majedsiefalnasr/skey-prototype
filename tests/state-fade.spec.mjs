import {test, expect} from '@playwright/test'
import {preparePos, pointCard, POS_PATH} from './support/pos.mjs'
import {blockJsDelivr} from './support/browser.mjs'

// A status indicator fades only when one record changes state. Every fade call is
// recorded, so "nothing animated" is checked against the real calls.
test.beforeEach(async ({page}) => {
  await blockJsDelivr(page)
  await page.addInitScript(() => {
    window.__fades = []
    const animate = Element.prototype.animate
    Element.prototype.animate = function (frames, options) {
      if (frames?.[0]?.opacity === 0.4 && frames?.[1]?.opacity === 1) {
        window.__fades.push({
          key: this.closest('.notif-row') ? 'bell-row' : this.matches('.stpill') ? 'record' : this.closest('[data-list-row-key]')?.dataset.listRowKey,
          visible: this.checkVisibility(),
          notificationTitle: this.matches('#notifications-list-canvas [data-list-open-record] > span:not(.sr-only), #notifications-list-canvas [data-list-open-record] strong'),
          duration: options.duration,
          properties: [...new Set(frames.flatMap(frame => Object.keys(frame)))],
        })
      }
      return animate.call(this, frames, options)
    }
  })
})

const fades = page => page.evaluate(() => window.__fades)
const faded = async page => (await fades(page)).map(fade => fade.key)

async function expectFades(page, keys) {
  await expect.poll(() => faded(page)).toEqual(keys)
  const duration = (await page.locator('html').getAttribute('data-motion')) === 'reduced' ? 100 : 150
  for (const fade of await fades(page)) expect(fade).toMatchObject({visible: true, duration, properties: ['opacity']})
}

async function setRtl(page, rtl) {
  await page.locator('#rtl').evaluate((element, checked) => {
    element.checked = checked
    element.dispatchEvent(new Event('change', {bubbles: true}))
  }, rtl)
  await expect(page.locator('html')).toHaveAttribute('dir', rtl ? 'rtl' : 'ltr')
}

async function open(page, info, path) {
  await page.goto(path)
  if (await page.locator('#kit-hide').isVisible()) await page.locator('#kit-hide').click()
  if (info.project.use.rtl) await setRtl(page, true)
  await expect(page.locator('.skeleton-overlay:visible')).toHaveCount(0)
}

/** Redraws the screen by changing the language there and back; `element` proves the redraw. */
async function redraw(page, info, element) {
  const before = await element.elementHandle()
  await setRtl(page, !info.project.use.rtl)
  await setRtl(page, Boolean(info.project.use.rtl))
  await expect.poll(() => before.evaluate(node => node.isConnected)).toBe(false)
}

test('the bell fades only the notification whose read state changes while the panel is open', async ({page}, info) => {
  await open(page, info, '/help-screens/email')
  const panel = page.locator('#notifications-popover')
  await page.locator('[aria-controls="notifications-popover"]').click()
  await expect(panel).toHaveClass(/\bopen\b/)
  const firstRow = panel.locator('#notif-body .notif-row').first()
  const wasUnread = await firstRow.evaluate(row => row.classList.contains('unread'))
  // A change from another write (the store event) while the panel is open.
  await page.evaluate(unread => {
    const saved = JSON.parse(localStorage.getItem('skey:notification-state') || '{}')
    saved['direct-0'] = {unread, pinned: false}
    localStorage.setItem('skey:notification-state', JSON.stringify(saved))
    document.dispatchEvent(new Event('notifications:changed'))
  }, !wasUnread)
  await expectFades(page, ['bell-row'])
  // Switching tabs, closing and reopening draw the same records again: nothing fades.
  await panel.locator('.notif-tabs button[data-tab="email"]').click()
  await panel.locator('.notif-tabs button[data-tab="direct"]').click()
  await page.keyboard.press('Escape')
  await expect(panel).not.toHaveClass(/\bopen\b/)
  await page.locator('[aria-controls="notifications-popover"]').click()
  await expect(panel).toHaveClass(/\bopen\b/)
  await expectFades(page, ['bell-row'])
})

const INVOICES = '/sales-systems-management/sales-invoices'
const invoiceRow = (page, no) => page.locator(`[data-list-row-key="${no}"]:visible`).first()

async function openRecordAction(page, act) {
  await page.locator(`.menu:has([data-act="${act}"]) > button:visible`).first().click()
  await page.locator(`[data-act="${act}"]:visible`).first().click()
}

async function chooseRowStatus(page, no, target) {
  await page.locator(`details.data-row-menu > summary[aria-label$=" ${no}"]:visible`).click()
  await page.locator('.data-manage-submenu >> visible=true >> summary').first().click()
  await page.locator(`[data-list-row-action="change-status"][data-status-target="${target}"]:visible`).click()
}

test('invoice list: only the confirmed change fades, not a redraw or a cancelled dialog', async ({page}, info) => {
  await open(page, info, INVOICES)
  await expect(invoiceRow(page, 145)).toBeVisible()
  await redraw(page, info, invoiceRow(page, 145))
  await expectFades(page, [])

  await chooseRowStatus(page, 145, 'Pending')
  await page.locator('#invoice-status-reason').fill('Waiting for approval')
  await page.keyboard.press('Escape')
  await expect(page.locator('#invoice-status-confirm')).toBeHidden()
  await expectFades(page, [])

  await chooseRowStatus(page, 145, 'Pending')
  await page.locator('#invoice-status-reason').fill('Waiting for approval')
  await page.locator('#invoice-status-confirm').press('Enter')
  await expectFades(page, ['145'])

  await redraw(page, info, invoiceRow(page, 145))
  await expectFades(page, ['145'])
})

test('invoice record: opening, moving between records and cancelling do not fade; cancelling the document does', async ({page}, info) => {
  await open(page, info, INVOICES)
  await page.locator('[data-list-open-record="145"]:visible').first().click()
  await expect(page.locator('#canvas-root')).toBeVisible()
  await page.locator('.pg-n:visible').first().click()
  await page.locator('.pg-p:visible').first().click()
  await expectFades(page, [])

  const dialog = page.locator('#rscrim .dlg[data-dlg="cancel"]')
  await openRecordAction(page, 'Cancel Document')
  await dialog.locator('.r-close:visible').last().click()
  await expect(dialog).toBeHidden()
  await expectFades(page, [])

  await openRecordAction(page, 'Cancel Document')
  await page.locator('#cf-dsc').fill('Entered twice')
  await page.locator('#cf-save').press('Enter')
  await expectFades(page, ['record'])
})

test('invoice record: saving a new invoice does not fade', async ({page}, info) => {
  await open(page, info, INVOICES)
  await page.locator('[data-list-open-record="145"]:visible').first().click()
  await openRecordAction(page, 'New')
  await page.locator('#items-body .items-code').first().fill('Demo item')
  await page.locator('[data-act="Save"]:visible').first().click()
  await expect(page.locator('.pill-mount .stpill:visible').first()).toHaveAttribute('data-s', 'open')
  await expectFades(page, [])
})

test('delivery stage: the 30-second refresh does not fade; a changed stage does', async ({page}, info) => {
  await page.clock.install()
  await open(page, info, '/pos-system-management/follow-delivery-orders')
  const card = number => page.locator(`.delivery-orders-view article[data-order="${number}"]`)
  const refresh = async () => {
    const before = await card(1053).elementHandle()
    await page.clock.runFor(31_000)
    expect(await before.evaluate(node => node.isConnected)).toBe(false)
  }
  await expect(card(1053)).toBeVisible()
  await refresh()
  await card(1056).locator('[data-action="fail"]').click()
  await page.keyboard.press('Escape')
  await expect(page.locator('.delivery-orders-view [role="dialog"]')).toHaveCount(0)
  await card(1053).locator('select').selectOption('youssef')
  await expectFades(page, [])

  await card(1053).locator('[data-action="send-out"]').press('Enter')
  await expectFades(page, ['1053'])

  await page.locator('.delivery-orders-view h1').click()
  await refresh()
  await expectFades(page, ['1053'])
})

test.describe('POS order status', () => {
  // Wide enough to show all five columns: a drag cannot reach one scrolled away.
  test.use({viewport: {width: 1920, height: 1080}})

  test('a moved order fades; a kept order and a view switch do not', async ({page}, info) => {
    test.skip(Boolean(info.project.use.isMobile), 'orders move on the board by drag, which needs a pointer')
    await preparePos(page)
    await open(page, info, POS_PATH)
    await pointCard(page, 'main-hall').click()
    await page.locator('[data-pos-sections] [data-value="orders"]').click()
    const view = async name => {
      await page.locator('.pos-view details:has([data-list-view]) > summary:visible').click()
      await page.locator(`.pos-view [data-list-view="${name}"]:visible`).click()
    }
    const card = number => page.locator(`.pos-view .data-kanban-card[data-list-row-key="${number}"]`)
    const drag = (number, status) => card(number).dragTo(page.locator(`.pos-view [data-kanban-drop="${status}"]`))
    await view('kanban')
    await expect(card(1042)).toBeVisible()
    await expectFades(page, [])

    await drag(1042, 'canceled')
    await page.getByRole('button', {name: /Keep order|الإبقاء/}).click()
    await expectFades(page, [])

    await drag(1042, 'hold')
    await expectFades(page, ['1042'])

    await view('cards')
    await view('kanban')
    await expectFades(page, ['1042'])
  })
})

test('notifications: reading and marking unread fade that title only', async ({page}, info) => {
  await open(page, info, '/help-screens/notifications')
  const canvas = page.locator('#notifications-list-canvas')
  const subject = canvas.locator('[data-list-open-record]:visible').first()
  const id = await subject.getAttribute('data-list-open-record')
  const unreadOnly = canvas.locator('#notifications-page-unread-only')
  const before = await subject.elementHandle()
  await unreadOnly.check()
  await unreadOnly.uncheck()
  expect(await before.evaluate(node => node.isConnected)).toBe(false)
  await expectFades(page, [])

  await subject.press('Enter')
  await expectFades(page, [id])
  await page.locator('#notification-modal-actions [data-notification-action="read"]').click()
  await expectFades(page, [id, id])
  expect((await fades(page)).map(fade => fade.notificationTitle)).toEqual([true, true])
})

for (const [motion, duration] of [['full', 150], ['reduced', 100]]) {
  test(`${motion} motion fades for ${duration}ms on a device that asks for less motion`, async ({page}, info) => {
    test.skip(info.project.name !== 'desktop', 'behaviour is the same in every appearance')
    await page.emulateMedia({reducedMotion: 'reduce'})
    await open(page, info, '/system/profile?section=appearance')
    await page.locator(`[data-appearance-motion="${motion}"]`).click()
    await expect(page.locator('html')).toHaveAttribute('data-motion', motion)

    await open(page, info, '/pos-system-management/follow-delivery-orders')
    await page.locator('article[data-order="1055"] [data-action="deliver"]').click()
    await expect.poll(async () => (await fades(page)).map(fade => [fade.key, fade.duration])).toEqual([['1055', duration]])
  })
}
